import type { InvariantReport, SimulationEngine, StepResult } from '@physforge/sim-sdk';

export interface ClosedCircuitParams extends Record<string, number | boolean | string> {
  /** 电源电动势 E (V) */
  emfV: number;
  /** 电源内阻 r (Ω) */
  internalROhm: number;
  /** 外电路滑动变阻器阻值 R (Ω) */
  loadROhm: number;
  /** 是否开启滑片自动往返扫频，演示完整 U-I 直线与 P_出-R 曲线 */
  autoSweep: boolean;
}

export interface ClosedCircuitState {
  t: number;
  /** 当前有效外阻 R (Ω) */
  effectiveROhm: number;
  /** 干路电流 I = E / (R + r) (A) */
  currentA: number;
  /** 路端电压 U = E - I·r (V) */
  terminalVoltageV: number;
  /** 内电压 U_内 = I·r (V) */
  internalDropV: number;
  /** 短路电流 I_短 = E / r (A) */
  shortCircuitCurrentA: number;
  /** 电源总功率 P_总 = E·I (W) */
  totalPowerW: number;
  /** 电源输出功率 P_出 = I²·R (W) */
  outputPowerW: number;
  /** 内阻热功率 P_内 = I²·r (W) */
  internalPowerW: number;
  /** 理论最大输出功率 P_max = E² / (4r) (W) */
  maxOutputPowerW: number;
  /** 电源效率 η = R / (R + r) × 100 (%) */
  efficiencyPct: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function evaluateCircuit(t: number, params: ClosedCircuitParams): ClosedCircuitState {
  const E = Math.max(0.5, params.emfV);
  const r = Math.max(0.2, params.internalROhm);
  const R = params.autoSweep
    ? 0.05 + 18 * (0.5 - 0.5 * Math.cos(t * 0.9))
    : clamp(params.loadROhm, 0, 30);

  const I = E / (R + r);
  const U = I * R;
  const uInt = I * r;
  const iShort = E / r;
  const pTot = E * I;
  const pOut = U * I;
  const pInt = uInt * I;
  const pMax = (E * E) / (4 * r);
  const eff = (R / (R + r)) * 100;

  return {
    t,
    effectiveROhm: R,
    currentA: I,
    terminalVoltageV: U,
    internalDropV: uInt,
    shortCircuitCurrentA: iShort,
    totalPowerW: pTot,
    outputPowerW: pOut,
    internalPowerW: pInt,
    maxOutputPowerW: pMax,
    efficiencyPct: eff,
  };
}

export const closedCircuitEngine: SimulationEngine<ClosedCircuitParams, ClosedCircuitState> = {
  createInitialState(params) {
    return evaluateCircuit(0, params);
  },

  step(state, params, dt): StepResult<ClosedCircuitState> {
    if (dt <= 0) return { nextState: state, events: [] };
    return {
      nextState: evaluateCircuit(state.t + dt, params),
      events: [],
    };
  },

  computeObservables(state) {
    return {
      effectiveROhm: state.effectiveROhm,
      currentA: state.currentA,
      terminalVoltageV: state.terminalVoltageV,
      outputPowerW: state.outputPowerW,
      totalPowerW: state.totalPowerW,
      efficiencyPct: state.efficiencyPct,
    };
  },

  checkInvariants(state, _initial, params): InvariantReport[] {
    const kvlErr = Math.abs(state.terminalVoltageV + state.internalDropV - params.emfV);
    const powErr = Math.abs(state.outputPowerW + state.internalPowerW - state.totalPowerW);
    return [
      {
        name: '闭合电路电动势平衡 U_外 + U_内 = E',
        measuredError: kvlErr,
        tolerance: 1e-6,
        passed: kvlErr < 1e-6,
        unit: 'V',
      },
      {
        name: '电源功率守恒 P_总 = P_出 + P_内',
        measuredError: powErr,
        tolerance: 1e-5,
        passed: powErr < 1e-5,
        unit: 'W',
      },
    ];
  },
};
