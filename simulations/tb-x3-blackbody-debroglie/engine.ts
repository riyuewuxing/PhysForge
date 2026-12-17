import type { InvariantReport, SimulationEngine, StepResult } from '@physforge/sim-sdk';

export type BlackbodyDebroglieMode = 'blackbody' | 'de-broglie';
export type MatterParticleKind = 'electron' | 'proton' | 'macro-ball';

export interface BlackbodyDebroglieParams extends Record<string, number | boolean | string> {
  mode: BlackbodyDebroglieMode;
  /** 黑体绝对温度 T (K) */
  tempK: number;
  /** 是否叠加经典瑞利-金斯公式（短波紫外灾难） */
  showClassicalRayleigh: boolean;
  /** 物质波对比粒子类型 */
  particle: MatterParticleKind;
  /** 粒子动能 Ek (eV) */
  kineticEv: number;
}

export interface BlackbodyDebroglieState {
  t: number;
  /** 维恩位移峰值波长 λ_max (nm) */
  wienPeakNm: number;
  /** 维恩常数校验值 λ_max · T (mm·K，理论值 2.898) */
  wienProductMmK: number;
  /** 相对于太阳 (5800 K) 的总辐射功率比 (T / 5800)^4 */
  relativeStefanPower: number;
  /** 峰值单色辐射出射度（相对 5800 K 峰值归一化） */
  relativePeakIntensity: number;
  /** 所选粒子质量 m (kg) */
  particleMassKg: number;
  /** 粒子动量 p = √(2mEk) (kg·m/s) */
  momentumKgMs: number;
  /** 德布罗意波长 λ = h/p (m) */
  deBroglieLambdaM: number;
  /** 德布罗意波长对数 log₁₀(λ / 1 m) */
  deBroglieLog10M: number;
  /** 电子在同动能下的参考波长 (nm) */
  electronLambdaNm: number;
}

const PLANCK_H = 6.62607015e-34; // J·s
const SPEED_C = 2.99792458e8; // m/s
const BOLTZMANN_K = 1.380649e-23; // J/K
const EV_TO_J = 1.602176634e-19;
const ELECTRON_MASS = 9.1093837e-31;
const PROTON_MASS = 1.67262192e-27;
const MACRO_BALL_MASS = 0.6; // 0.6 kg 篮球
const WIEN_B = 2.897771955e-3; // m·K

export function planckSpectralRadiance(lambdaNm: number, tempK: number): number {
  const lam = Math.max(20, lambdaNm) * 1e-9;
  const T = Math.max(200, tempK);
  const exponent = (PLANCK_H * SPEED_C) / (lam * BOLTZMANN_K * T);
  if (exponent > 700) return 0;
  return (2 * PLANCK_H * SPEED_C * SPEED_C) / (lam ** 5 * (Math.exp(exponent) - 1));
}

export function rayleighJeansRadiance(lambdaNm: number, tempK: number): number {
  const lam = Math.max(20, lambdaNm) * 1e-9;
  const T = Math.max(200, tempK);
  return (2 * SPEED_C * BOLTZMANN_K * T) / (lam ** 4);
}

function particleMass(kind: MatterParticleKind): number {
  if (kind === 'electron') return ELECTRON_MASS;
  if (kind === 'proton') return PROTON_MASS;
  return MACRO_BALL_MASS;
}

function evaluateQuantum(t: number, params: BlackbodyDebroglieParams): BlackbodyDebroglieState {
  const T = Math.max(500, params.tempK);
  const wienPeakNm = (WIEN_B / T) * 1e9;
  const wienProductMmK = (wienPeakNm * 1e-6) * T;
  const relativeStefanPower = (T / 5800) ** 4;
  const peakRef = planckSpectralRadiance((WIEN_B / 5800) * 1e9, 5800);
  const relativePeakIntensity = planckSpectralRadiance(wienPeakNm, T) / peakRef;

  const ekJ = Math.max(0.1, params.kineticEv) * EV_TO_J;
  const m = particleMass(params.particle);
  const momentumKgMs = Math.sqrt(2 * m * ekJ);
  const deBroglieLambdaM = PLANCK_H / momentumKgMs;
  const deBroglieLog10M = Math.log10(deBroglieLambdaM);
  const electronLambdaNm = (PLANCK_H / Math.sqrt(2 * ELECTRON_MASS * ekJ)) * 1e9;

  return {
    t,
    wienPeakNm,
    wienProductMmK,
    relativeStefanPower,
    relativePeakIntensity,
    particleMassKg: m,
    momentumKgMs,
    deBroglieLambdaM,
    deBroglieLog10M,
    electronLambdaNm,
  };
}

export const blackbodyDebroglieEngine: SimulationEngine<BlackbodyDebroglieParams, BlackbodyDebroglieState> = {
  createInitialState(params) {
    return evaluateQuantum(0, params);
  },

  step(state, params, dt): StepResult<BlackbodyDebroglieState> {
    if (dt <= 0) return { nextState: state, events: [] };
    return {
      nextState: evaluateQuantum(state.t + dt, params),
      events: [],
    };
  },

  computeObservables(state) {
    return {
      wienPeakNm: state.wienPeakNm,
      relativeStefanPower: state.relativeStefanPower,
      relativePeakIntensity: state.relativePeakIntensity,
      deBroglieLambdaM: state.deBroglieLambdaM,
      deBroglieLog10M: state.deBroglieLog10M,
      electronLambdaNm: state.electronLambdaNm,
    };
  },

  checkInvariants(state, _initial, params): InvariantReport[] {
    const wienErr = Math.abs(state.wienProductMmK - WIEN_B * 1e3);
    const ekJ = Math.max(0.1, params.kineticEv) * EV_TO_J;
    const expectedLambda = PLANCK_H / Math.sqrt(2 * state.particleMassKg * ekJ);
    const debroglieErr = Math.abs(state.deBroglieLambdaM - expectedLambda) / expectedLambda;

    // 数值检查普朗克曲线在短波 100 nm 远小于峰值，绝无紫外灾难发散
    const uvVal = planckSpectralRadiance(100, params.tempK);
    const peakVal = planckSpectralRadiance(state.wienPeakNm, params.tempK);
    const uvConverges = Number.isFinite(uvVal) && uvVal < peakVal;

    return [
      {
        name: '维恩位移定律守恒 λ_max · T = 2.898 mm·K',
        measuredError: wienErr,
        tolerance: 1e-6,
        passed: wienErr < 1e-6,
        unit: 'mm·K',
      },
      {
        name: '普朗克量子辐射谱短波收敛（消除紫外灾难）',
        measuredError: uvConverges ? 0 : 1,
        tolerance: 0,
        passed: uvConverges,
      },
      {
        name: '德布罗意波长公式 λ = h / √(2mEk)',
        measuredError: debroglieErr,
        tolerance: 1e-9,
        passed: debroglieErr < 1e-9,
      },
    ];
  },
};
