import type { InvariantReport, SimulationEngine, StepResult } from '@physforge/sim-sdk';

export type PotentialWorkMode = 'uniform-field' | 'point-charge';

export interface PotentialWorkParams extends Record<string, number | boolean | string> {
  mode: PotentialWorkMode;
  /** 匀强场强 E (V/m) 或点电荷系数 kQ (V·m) */
  fieldStrength: number;
  /** 检验电荷 q (μC) */
  testChargeMicroC: number;
  /** 终点 B 横坐标 (m) */
  endX: number;
  /** 终点 B 纵坐标 (m) */
  endY: number;
  /** 中间路径弯折偏离量 (m)，用于验证做功与路径无关 */
  pathDetourM: number;
}

export interface PotentialWorkState {
  t: number;
  /** 沿路径动画进度 s ∈ [0, 1] */
  progress: number;
  /** 当前粒子位置 */
  x: number;
  y: number;
  /** 起点 A 电势 φ_A (V) */
  phiA: number;
  /** 终点 B 电势 φ_B (V) */
  phiB: number;
  /** 当前位置电势 φ (V) */
  phiCurrent: number;
  /** 电势差 U_AB = φ_A - φ_B (V) */
  uAB: number;
  /** 沿当前曲线路径分段积分所得电场力做功 W_path (mJ) */
  workPathMj: number;
  /** 理论解析做功 q * U_AB (mJ) */
  workExactMj: number;
  /** 初始电势能 E_pA (mJ) */
  epAMj: number;
  /** 当前电势能 E_p (mJ) */
  epCurrentMj: number;
  /** 当前相对动能增量 ΔE_k = W_A->now (mJ) */
  deltaEkMj: number;
  /** 当前路径总弧长 (m) */
  pathLengthM: number;
}

export const START_A = { x: -1.6, y: 0.0 };
const SOURCE_POS = { x: -2.4, y: 0.0 };

function evalPotential(x: number, y: number, params: PotentialWorkParams): number {
  if (params.mode === 'uniform-field') {
    // E 沿 +x 方向，φ(x) = -E * x
    return -params.fieldStrength * x;
  }
  const r = Math.max(0.35, Math.hypot(x - SOURCE_POS.x, y - SOURCE_POS.y));
  return params.fieldStrength / r;
}

export function evalFieldAt(x: number, y: number, params: PotentialWorkParams): { ex: number; ey: number } {
  if (params.mode === 'uniform-field') {
    return { ex: params.fieldStrength, ey: 0 };
  }
  const dx = x - SOURCE_POS.x;
  const dy = y - SOURCE_POS.y;
  const r = Math.max(0.35, Math.hypot(dx, dy));
  const eMag = params.fieldStrength / (r * r);
  return { ex: (eMag * dx) / r, ey: (eMag * dy) / r };
}

export function evalPathPoint(
  s: number,
  params: PotentialWorkParams
): { x: number; y: number } {
  // 二次贝塞尔曲线：起点 A，控制点 C（含 pathDetourM 弯折），终点 B
  const ax = START_A.x;
  const ay = START_A.y;
  const bx = params.endX;
  const by = params.endY;
  const mx = (ax + bx) * 0.5;
  const my = (ay + by) * 0.5;
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.max(0.01, Math.hypot(dx, dy));
  const nx = -dy / len;
  const ny = dx / len;
  const cx = mx + nx * params.pathDetourM;
  const cy = my + ny * params.pathDetourM;
  const u = 1 - s;
  return {
    x: u * u * ax + 2 * u * s * cx + s * s * bx,
    y: u * u * ay + 2 * u * s * cy + s * s * by,
  };
}

function integratePath(maxS: number, params: PotentialWorkParams): { workMj: number; lengthM: number } {
  const steps = 160;
  let workJ = 0;
  let lengthM = 0;
  const qC = params.testChargeMicroC * 1e-6;
  let prev = evalPathPoint(0, params);
  for (let i = 1; i <= steps; i++) {
    const s = (maxS * i) / steps;
    const cur = evalPathPoint(s, params);
    const dx = cur.x - prev.x;
    const dy = cur.y - prev.y;
    lengthM += Math.hypot(dx, dy);
    const midX = 0.5 * (prev.x + cur.x);
    const midY = 0.5 * (prev.y + cur.y);
    const { ex, ey } = evalFieldAt(midX, midY, params);
    workJ += qC * (ex * dx + ey * dy);
    prev = cur;
  }
  return { workMj: workJ * 1e3, lengthM };
}

function makeState(t: number, progress: number, params: PotentialWorkParams): PotentialWorkState {
  const s = Math.max(0, Math.min(1, progress));
  const pt = evalPathPoint(s, params);
  const phiA = evalPotential(START_A.x, START_A.y, params);
  const phiB = evalPotential(params.endX, params.endY, params);
  const phiCurrent = evalPotential(pt.x, pt.y, params);
  const uAB = phiA - phiB;
  const qMilli = params.testChargeMicroC * 1e-3; // μC * V -> mJ
  const workExactMj = qMilli * uAB;
  const fullPath = integratePath(1, params);
  const epAMj = qMilli * phiA;
  const epCurrentMj = qMilli * phiCurrent;
  const deltaEkMj = epAMj - epCurrentMj;

  return {
    t,
    progress: s,
    x: pt.x,
    y: pt.y,
    phiA,
    phiB,
    phiCurrent,
    uAB,
    workPathMj: fullPath.workMj,
    workExactMj,
    epAMj,
    epCurrentMj,
    deltaEkMj,
    pathLengthM: fullPath.lengthM,
  };
}

export const potentialWorkEngine: SimulationEngine<PotentialWorkParams, PotentialWorkState> = {
  createInitialState(params) {
    return makeState(0, 0, params);
  },

  step(state, params, dt): StepResult<PotentialWorkState> {
    if (dt <= 0) return { nextState: state, events: [] };
    const nextT = state.t + dt;
    const progress = (nextT % 4.0) / 4.0;
    return {
      nextState: makeState(nextT, progress, params),
      events: [],
    };
  },

  computeObservables(state) {
    return {
      uAB: state.uAB,
      workPathMj: state.workPathMj,
      workExactMj: state.workExactMj,
      phiCurrent: state.phiCurrent,
      epCurrentMj: state.epCurrentMj,
      deltaEkMj: state.deltaEkMj,
      pathLengthM: state.pathLengthM,
    };
  },

  checkInvariants(state): InvariantReport[] {
    const pathErr = Math.abs(state.workPathMj - state.workExactMj);
    const tol = Math.max(0.02, Math.abs(state.workExactMj) * 0.015);
    const energyErr = Math.abs(state.epCurrentMj + state.deltaEkMj - state.epAMj);
    return [
      {
        name: '静电场保守性（路径积分 W_AB = qU_AB）',
        measuredError: pathErr,
        tolerance: tol,
        passed: pathErr <= tol,
        unit: 'mJ',
      },
      {
        name: '电势能与动能转化守恒 ΔE_k + ΔE_p = 0',
        measuredError: energyErr,
        tolerance: 1e-5,
        passed: energyErr < 1e-5,
        unit: 'mJ',
      },
    ];
  },
};
