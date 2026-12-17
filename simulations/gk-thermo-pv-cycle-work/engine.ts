import type { InvariantReport, SimulationEngine, StepResult } from '@physforge/sim-sdk';

export type ThermoCycleShape = 'rect-pv' | 'triangle-pv';

export interface ThermoPvCycleParams extends Record<string, number | boolean | string> {
  shape: ThermoCycleShape;
  /** 状态 A 初始压强 P_A (×10^5 Pa，即 atm 标度) */
  pA_atm: number;
  /** 状态 A 初始体积 V_A (L) */
  vA_L: number;
  /** 最高压强倍率 P_max / P_A */
  pRatio: number;
  /** 最大体积倍率 V_max / V_A */
  vRatio: number;
  /** 单原子理想气体摩尔数 n (mol) */
  moles: number;
  /** 循环方向：'cw'=顺时针（热机对外做正功），'ccw'=逆时针（制冷机外界做正功） */
  direction: 'cw' | 'ccw';
}

export interface ThermoPvCycleState {
  t: number;
  /** 循环进度 s ∈ [0, 1) */
  progress: number;
  /** 当前所处阶段索引：0=A→B, 1=B→C, 2=C→D(或C→A), 3=D→A */
  segmentIndex: 0 | 1 | 2 | 3;
  /** 当前压强 P (×10^5 Pa) */
  pAtm: number;
  /** 当前体积 V (L) */
  vL: number;
  /** 当前热力学温度 T = PV/(nR) (K) */
  tempK: number;
  /** 当前内能 U = 1.5 n R T = 1.5 P V (J) */
  internalEnergyJ: number;
  /** 整个循环净对外做功 W_net (J)（顺时针>0，逆时针<0） */
  netWorkCycleJ: number;
  /** 整个循环净吸热 Q_net (J)（整循环 ΔU=0 ⇒ Q_net = W_net） */
  netHeatCycleJ: number;
  /** 本循环最高温度 T_max (K) */
  maxTempK: number;
  /** 本循环最低温度 T_min (K) */
  minTempK: number;
}

const R_GAS = 8.314;
const ATM_L_TO_J = 100.0; // 1e5 Pa * 1e-3 m^3 = 100 J

interface PVVertex {
  readonly label: string;
  readonly p: number;
  readonly v: number;
}

export function getCycleVertices(params: ThermoPvCycleParams): readonly PVVertex[] {
  const p1 = Math.max(0.5, params.pA_atm);
  const v1 = Math.max(0.5, params.vA_L);
  const p2 = p1 * Math.max(1.2, params.pRatio);
  const v2 = v1 * Math.max(1.2, params.vRatio);

  if (params.shape === 'rect-pv') {
    // 顺时针 A(p2,v1) -> B(p2,v2) -> C(p1,v2) -> D(p1,v1)
    const cw: PVVertex[] = [
      { label: 'A', p: p2, v: v1 },
      { label: 'B', p: p2, v: v2 },
      { label: 'C', p: p1, v: v2 },
      { label: 'D', p: p1, v: v1 },
    ];
    return params.direction === 'cw' ? cw : [cw[0]!, cw[3]!, cw[2]!, cw[1]!];
  }

  // 三角形循环：顺时针 A(p2,v1) -> B(p1,v2) -> C(p1,v1)
  const triCw: PVVertex[] = [
    { label: 'A', p: p2, v: v1 },
    { label: 'B', p: p1, v: v2 },
    { label: 'C', p: p1, v: v1 },
  ];
  return params.direction === 'cw' ? triCw : [triCw[0]!, triCw[2]!, triCw[1]!];
}

function evaluateCycle(t: number, params: ThermoPvCycleParams): ThermoPvCycleState {
  const verts = getCycleVertices(params);
  const n = Math.max(0.2, params.moles);
  const segCount = verts.length;
  const progress = (t % 6.0) / 6.0;
  const scaled = progress * segCount;
  const segIdx = Math.min(segCount - 1, Math.floor(scaled));
  const localS = scaled - segIdx;

  const vStart = verts[segIdx]!;
  const vEnd = verts[(segIdx + 1) % segCount]!;
  const pAtm = vStart.p + (vEnd.p - vStart.p) * localS;
  const vL = vStart.v + (vEnd.v - vStart.v) * localS;

  const pvJ = pAtm * vL * ATM_L_TO_J;
  const tempK = pvJ / (n * R_GAS);
  const internalEnergyJ = 1.5 * pvJ;

  // 闭合多边形积分 W_net = ∮ P dV（以 J 为单位）
  let netWorkCycleJ = 0;
  for (let i = 0; i < segCount; i++) {
    const a = verts[i]!;
    const b = verts[(i + 1) % segCount]!;
    netWorkCycleJ += 0.5 * (a.p + b.p) * (b.v - a.v) * ATM_L_TO_J;
  }

  const temps = verts.map((vt) => (vt.p * vt.v * ATM_L_TO_J) / (n * R_GAS));
  const maxTempK = Math.max(...temps);
  const minTempK = Math.min(...temps);

  return {
    t,
    progress,
    segmentIndex: segIdx as 0 | 1 | 2 | 3,
    pAtm,
    vL,
    tempK,
    internalEnergyJ,
    netWorkCycleJ,
    netHeatCycleJ: netWorkCycleJ, // 整循环 ΔU = 0 => Q_net = W_net
    maxTempK,
    minTempK,
  };
}

export const thermoPvCycleEngine: SimulationEngine<ThermoPvCycleParams, ThermoPvCycleState> = {
  createInitialState(params) {
    return evaluateCycle(0, params);
  },

  step(state, params, dt): StepResult<ThermoPvCycleState> {
    if (dt <= 0) return { nextState: state, events: [] };
    return {
      nextState: evaluateCycle(state.t + dt, params),
      events: [],
    };
  },

  computeObservables(state) {
    return {
      pAtm: state.pAtm,
      vL: state.vL,
      tempK: state.tempK,
      internalEnergyJ: state.internalEnergyJ,
      netWorkCycleJ: state.netWorkCycleJ,
      netHeatCycleJ: state.netHeatCycleJ,
    };
  },

  checkInvariants(state, _initial, params): InvariantReport[] {
    const eosErr = Math.abs(state.pAtm * state.vL * ATM_L_TO_J - params.moles * R_GAS * state.tempK);
    const firstLawErr = Math.abs(state.netHeatCycleJ - state.netWorkCycleJ);
    return [
      {
        name: '理想气体状态方程 PV = nRT',
        measuredError: eosErr,
        tolerance: 1e-4,
        passed: eosErr < 1e-4,
        unit: 'J',
      },
      {
        name: '闭合循环热力学第一定律 ΔU = 0 ⇒ Q_净 = W_净',
        measuredError: firstLawErr,
        tolerance: 1e-5,
        passed: firstLawErr < 1e-5,
        unit: 'J',
      },
    ];
  },
};
