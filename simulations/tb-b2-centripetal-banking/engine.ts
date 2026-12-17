import type { InvariantReport, SimulationEngine, StepResult } from '@physforge/sim-sdk';

export type CentripetalMode = 'demonstrator' | 'train-bank' | 'bridge';
export type BridgeType = 'convex' | 'concave';

export interface CentripetalBankingParams extends Record<string, number | boolean | string> {
  mode: CentripetalMode;
  /** 物体/测试球质量 m (kg) */
  massKg: number;
  /** 轨道/拱桥曲率半径 R (m) */
  radiusM: number;
  /** 演示器右轮相对左轮角速度比 ω₂ / ω₁ */
  omegaRatio: number;
  /** 火车/汽车行驶速率 v (m/s) */
  speedMps: number;
  /** 铁轨外轨垫高倾角 θ (°) */
  bankDeg: number;
  /** 拱桥类型（凸形拱桥 vs 凹形路面） */
  bridgeType: BridgeType;
}

export interface CentripetalBankingState {
  t: number;
  theta1: number;
  theta2: number;
  /** 演示器左/右向心力 (N) */
  fn1: number;
  fn2: number;
  /** 标尺格数比例 (fn2 / fn1) */
  scaleRatio: number;
  /** 火车设计理想过弯速度 v₀ = sqrt(g R tanθ) (m/s) */
  idealBankSpeed: number;
  /** 火车轮缘侧压力（>0 外轨向内挤，0 无侧压，<0 内轨向外挤） */
  railSideForceN: number;
  /** 拱桥路面对车的支持力 N (N) */
  bridgeNormalN: number;
  /** 凸形拱桥临界飞离速度 v_crit = sqrt(gR) (m/s) */
  bridgeCritSpeed: number;
  /** 汽车在桥面上的弧度角 */
  carPhase: number;
}

const G = 9.8;
const DEMO_OMEGA_BASE = 2.0;
const DEMO_ARM_R = 0.25;
const DEMO_BASE_MASS = 1.0;

function computeState(t: number, theta1: number, theta2: number, carPhase: number, params: CentripetalBankingParams): CentripetalBankingState {
  const m = Math.max(0.5, params.massKg);
  const r = Math.max(5, params.radiusM);
  const ratio = Math.max(0.2, params.omegaRatio);
  const v = Math.max(0, params.speedMps);
  const bankRad = (params.bankDeg * Math.PI) / 180;

  const fn1 = DEMO_BASE_MASS * DEMO_OMEGA_BASE * DEMO_OMEGA_BASE * DEMO_ARM_R;
  const omega2 = DEMO_OMEGA_BASE * ratio;
  const fn2 = m * omega2 * omega2 * DEMO_ARM_R;
  const scaleRatio = fn2 / Math.max(1e-9, fn1);

  const idealBankSpeed = Math.sqrt(G * r * Math.tan(bankRad));
  const railSideForceN = ((m * v * v) / r) * Math.cos(bankRad) - m * G * Math.sin(bankRad);

  const bridgeCritSpeed = Math.sqrt(G * r);
  const bridgeNormalN =
    params.bridgeType === 'concave'
      ? m * G + (m * v * v) / r
      : Math.max(0, m * G - (m * v * v) / r);

  return {
    t,
    theta1,
    theta2,
    fn1,
    fn2,
    scaleRatio,
    idealBankSpeed,
    railSideForceN,
    bridgeNormalN,
    bridgeCritSpeed,
    carPhase,
  };
}

export const centripetalBankingEngine: SimulationEngine<CentripetalBankingParams, CentripetalBankingState> = {
  createInitialState(params) {
    return computeState(0, 0, 0, -0.5, params);
  },

  step(state, params, dt): StepResult<CentripetalBankingState> {
    if (dt <= 0) return { nextState: state, events: [] };
    const ratio = Math.max(0.2, params.omegaRatio);
    const nextTheta1 = state.theta1 + DEMO_OMEGA_BASE * dt;
    const nextTheta2 = state.theta2 + DEMO_OMEGA_BASE * ratio * dt;
    const omegaCar = params.speedMps / Math.max(5, params.radiusM);
    let nextCarPhase = state.carPhase + omegaCar * dt;
    if (nextCarPhase > 0.55) nextCarPhase = -0.55;
    return {
      nextState: computeState(state.t + dt, nextTheta1, nextTheta2, nextCarPhase, params),
      events: [],
    };
  },

  computeObservables(state, params): Record<string, number> {
    const m = Math.max(0.5, params.massKg);
    const r = Math.max(5, params.radiusM);
    const centripetalReqN = (m * params.speedMps * params.speedMps) / r;
    return {
      fn1: state.fn1,
      fn2: state.fn2,
      scaleRatio: state.scaleRatio,
      idealBankSpeed: state.idealBankSpeed,
      railSideForceN: state.railSideForceN,
      bridgeNormalN: state.bridgeNormalN,
      bridgeCritSpeed: state.bridgeCritSpeed,
      centripetalReqN,
    };
  },

  checkInvariants(state, _initial, params): InvariantReport[] {
    if (params.mode === 'demonstrator') {
      const expectedRatio = (params.massKg / DEMO_BASE_MASS) * params.omegaRatio * params.omegaRatio;
      const err = Math.abs(state.scaleRatio - expectedRatio);
      return [
        {
          name: '向心力公式 F_n = m ω² r 标尺比例自洽',
          measuredError: err,
          tolerance: 1e-6,
          passed: err < 1e-6,
        },
      ];
    }

    if (params.mode === 'train-bank') {
      const bankRad = (params.bankDeg * Math.PI) / 180;
      const expectedSide =
        ((params.massKg * params.speedMps * params.speedMps) / params.radiusM) * Math.cos(bankRad) -
        params.massKg * G * Math.sin(bankRad);
      const err = Math.abs(state.railSideForceN - expectedSide);
      return [
        {
          name: '倾斜弯道轮缘侧压力平衡式',
          measuredError: err,
          tolerance: 1e-6,
          passed: err < 1e-6,
          unit: 'N',
        },
      ];
    }

    const mg = params.massKg * G;
    const contactOk = state.bridgeNormalN >= -1e-9;
    const weightDirOk =
      params.bridgeType === 'concave' ? state.bridgeNormalN >= mg - 1e-6 : state.bridgeNormalN <= mg + 1e-6;
    return [
      {
        name: params.bridgeType === 'concave' ? '凹形路面超重 N ≥ mg' : '凸形拱桥单向支持力 0 ≤ N ≤ mg',
        measuredError: contactOk && weightDirOk ? 0 : 1,
        tolerance: 1e-6,
        passed: contactOk && weightDirOk,
        unit: 'N',
      },
    ];
  },
};
