import type { InvariantReport, SimulationEngine, StepResult } from '@physforge/sim-sdk';

export interface SpringOscillatorParams extends Record<string, number | boolean | string> {
  /** 振子质量 m (kg) */
  massKg: number;
  /** 弹簧劲度系数 k (N/m) */
  springK: number;
  /** 简谐运动振幅 A (m) */
  amplitudeM: number;
  /** 初相位 φ₀ (deg) */
  phaseDeg: number;
  /** 是否显示参考圆投影 */
  showPhaseCircle: boolean;
}

export interface SpringOscillatorState {
  t: number;
  /** 当前总相位 ωt + φ₀ (rad) */
  phaseRad: number;
  /** 位移 x (m) */
  xM: number;
  /** 速度 v (m/s) */
  vMs: number;
  /** 加速度 a (m/s²) */
  aMs2: number;
  /** 回复力 F = -kx (N) */
  forceN: number;
  /** 角频率 ω (rad/s) */
  omegaRadS: number;
  /** 周期 T = 2π√(m/k) (s) */
  periodS: number;
  /** 动能 Ek (J) */
  kineticEnergyJ: number;
  /** 弹性势能 Ep (J) */
  potentialEnergyJ: number;
  /** 总机械能 E = ½kA² (J) */
  totalEnergyJ: number;
}

function evaluateSHM(t: number, params: SpringOscillatorParams): SpringOscillatorState {
  const m = Math.max(0.05, params.massKg);
  const k = Math.max(0.5, params.springK);
  const A = Math.max(0.05, params.amplitudeM);
  const phi0 = (params.phaseDeg * Math.PI) / 180;

  const omegaRadS = Math.sqrt(k / m);
  const periodS = (2 * Math.PI) / omegaRadS;
  const phaseRad = omegaRadS * t + phi0;

  const xM = A * Math.cos(phaseRad);
  const vMs = -A * omegaRadS * Math.sin(phaseRad);
  const aMs2 = -omegaRadS * omegaRadS * xM;
  const forceN = -k * xM;

  const kineticEnergyJ = 0.5 * m * vMs * vMs;
  const potentialEnergyJ = 0.5 * k * xM * xM;
  const totalEnergyJ = 0.5 * k * A * A;

  return {
    t,
    phaseRad,
    xM,
    vMs,
    aMs2,
    forceN,
    omegaRadS,
    periodS,
    kineticEnergyJ,
    potentialEnergyJ,
    totalEnergyJ,
  };
}

export const springOscillatorEngine: SimulationEngine<SpringOscillatorParams, SpringOscillatorState> = {
  createInitialState(params) {
    return evaluateSHM(0, params);
  },

  step(state, params, dt): StepResult<SpringOscillatorState> {
    if (dt <= 0) return { nextState: state, events: [] };
    return {
      nextState: evaluateSHM(state.t + dt, params),
      events: [],
    };
  },

  computeObservables(state) {
    return {
      xM: state.xM,
      vMs: state.vMs,
      aMs2: state.aMs2,
      forceN: state.forceN,
      kineticEnergyJ: state.kineticEnergyJ,
      potentialEnergyJ: state.potentialEnergyJ,
      totalEnergyJ: state.totalEnergyJ,
      periodS: state.periodS,
    };
  },

  checkInvariants(state, _initial, params): InvariantReport[] {
    const m = Math.max(0.05, params.massKg);
    const k = Math.max(0.5, params.springK);
    const A = Math.max(0.05, params.amplitudeM);
    const expectedTotal = 0.5 * k * A * A;
    const energyErr = Math.abs(state.kineticEnergyJ + state.potentialEnergyJ - expectedTotal);
    const hookeErr = Math.abs(state.forceN + k * state.xM);
    const newtonErr = Math.abs(m * state.aMs2 - state.forceN);
    const expectedT = 2 * Math.PI * Math.sqrt(m / k);
    const periodErr = Math.abs(state.periodS - expectedT);

    return [
      {
        name: '简谐振动机械能守恒 Ek + Ep = ½kA²',
        measuredError: energyErr,
        tolerance: 1e-6,
        passed: energyErr < 1e-6,
        unit: 'J',
      },
      {
        name: '回复力定律与动力学自洽 F = −kx = ma',
        measuredError: Math.max(hookeErr, newtonErr),
        tolerance: 1e-6,
        passed: hookeErr < 1e-6 && newtonErr < 1e-6,
        unit: 'N',
      },
      {
        name: '等时性周期公式 T = 2π√(m/k)（与振幅 A 无关）',
        measuredError: periodErr,
        tolerance: 1e-7,
        passed: periodErr < 1e-7,
        unit: 's',
      },
    ];
  },
};
