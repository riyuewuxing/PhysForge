import type { InvariantReport, SimulationEngine, StepResult } from '@physforge/sim-sdk';

export type AcSourceType = 'ac' | 'dc';

export interface InductorCapacitorAcParams extends Record<string, number | boolean | string> {
  sourceType: AcSourceType;
  /** 交变电源频率 f (Hz) */
  freqHz: number;
  /** 电源电压有效值（直流时为直流电压）U (V) */
  voltageV: number;
  /** 电感量 L (mH) */
  inductanceMh: number;
  /** 电容量 C (μF) */
  capacitanceUf: number;
  /** 三支路完全相同灯泡的电阻 R (Ω) */
  bulbROhm: number;
}

export interface InductorCapacitorAcState {
  t: number;
  /** 感抗 X_L = 2πfL (Ω) */
  xlOhm: number;
  /** 容抗 X_C = 1 / (2πfC) (Ω)，直流时以大数 1e6 Ω 近似断路 */
  xcOhm: number;
  /** 纯电阻支路电流有效值 I_R (A) */
  currentRA: number;
  /** 电感支路电流有效值 I_L (A) */
  currentLA: number;
  /** 电容支路电流有效值 I_C (A) */
  currentCA: number;
  /** 电源瞬时电压 u(t) (V) */
  instantVoltageV: number;
  /** 电感支路瞬时电流 i_L(t) (A) */
  instantCurrentLA: number;
  /** 电容支路瞬时电流 i_C(t) (A) */
  instantCurrentCA: number;
}

const DC_CAP_REACTANCE_OHM = 1e6;

function evaluateAc(t: number, params: InductorCapacitorAcParams): InductorCapacitorAcState {
  const U = Math.max(1, params.voltageV);
  const R = Math.max(2, params.bulbROhm);
  const L = Math.max(1, params.inductanceMh) * 1e-3;
  const C = Math.max(1, params.capacitanceUf) * 1e-6;
  const f = Math.max(1, params.freqHz);

  if (params.sourceType === 'dc') {
    const iR = U / R;
    const iL = U / R; // 理想电感对直流感抗 X_L = 0
    const iC = 0; // 电容隔直流
    return {
      t,
      xlOhm: 0,
      xcOhm: DC_CAP_REACTANCE_OHM,
      currentRA: iR,
      currentLA: iL,
      currentCA: iC,
      instantVoltageV: U,
      instantCurrentLA: iL,
      instantCurrentCA: 0,
    };
  }

  const omega = 2 * Math.PI * f;
  const xlOhm = omega * L;
  const xcOhm = 1 / (omega * C);

  const zL = Math.hypot(R, xlOhm);
  const zC = Math.hypot(R, xcOhm);

  const currentRA = U / R;
  const currentLA = U / zL;
  const currentCA = U / zC;

  // 慢放视觉相位，方便观察超前/滞后波形
  const visOmega = 2 * Math.PI * (0.4 + Math.log10(f) * 0.45);
  const phiL = Math.atan2(xlOhm, R);
  const phiC = Math.atan2(xcOhm, R);
  const instantVoltageV = Math.SQRT2 * U * Math.sin(visOmega * t);
  const instantCurrentLA = Math.SQRT2 * currentLA * Math.sin(visOmega * t - phiL);
  const instantCurrentCA = Math.SQRT2 * currentCA * Math.sin(visOmega * t + phiC);

  return {
    t,
    xlOhm,
    xcOhm,
    currentRA,
    currentLA,
    currentCA,
    instantVoltageV,
    instantCurrentLA,
    instantCurrentCA,
  };
}

export const inductorCapacitorAcEngine: SimulationEngine<
  InductorCapacitorAcParams,
  InductorCapacitorAcState
> = {
  createInitialState(params) {
    return evaluateAc(0, params);
  },

  step(state, params, dt): StepResult<InductorCapacitorAcState> {
    if (dt <= 0) return { nextState: state, events: [] };
    return {
      nextState: evaluateAc(state.t + dt, params),
      events: [],
    };
  },

  computeObservables(state) {
    return {
      xlOhm: state.xlOhm,
      xcOhm: state.xcOhm,
      currentRA: state.currentRA,
      currentLA: state.currentLA,
      currentCA: state.currentCA,
      instantVoltageV: state.instantVoltageV,
    };
  },

  checkInvariants(state, _initial, params): InvariantReport[] {
    if (params.sourceType === 'dc') {
      const dcErr = Math.abs(state.currentLA - state.currentRA) + Math.abs(state.currentCA);
      return [
        {
          name: '直流条件：电感通直流(I_L=I_R)、电容隔直流(I_C=0)',
          measuredError: dcErr,
          tolerance: 1e-6,
          passed: dcErr < 1e-6,
          unit: 'A',
        },
      ];
    }
    const zL = Math.hypot(params.bulbROhm, state.xlOhm);
    const zC = Math.hypot(params.bulbROhm, state.xcOhm);
    const errL = Math.abs(state.currentLA - params.voltageV / zL);
    const errC = Math.abs(state.currentCA - params.voltageV / zC);
    return [
      {
        name: '电感支路阻抗欧姆定律 I_L = U / √(R² + X_L²)',
        measuredError: errL,
        tolerance: 1e-6,
        passed: errL < 1e-6,
        unit: 'A',
      },
      {
        name: '电容支路阻抗欧姆定律 I_C = U / √(R² + X_C²)',
        measuredError: errC,
        tolerance: 1e-6,
        passed: errC < 1e-6,
        unit: 'A',
      },
    ];
  },
};
