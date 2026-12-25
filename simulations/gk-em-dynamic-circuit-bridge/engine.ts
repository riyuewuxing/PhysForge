import type { InvariantReport, SimulationEngine, StepResult } from '@physforge/sim-sdk';

export type DynamicCircuitMode = 'rc-bridge' | 'wheatstone';

export interface DynamicCircuitBridgeParams extends Record<string, number | boolean | string> {
  mode: DynamicCircuitMode;
  /** 电源电动势 E (V) */
  emfV: number;
  /** 电源内阻 r (Ω) */
  internalROhm: number;
  /** 桥臂电阻 R1 (Ω) */
  r1Ohm: number;
  /** 桥臂电阻 R2 (Ω) */
  r2Ohm: number;
  /** 桥臂电阻 R3 (Ω) */
  r3Ohm: number;
  /** 可调桥臂电阻 R4 (Ω) */
  r4Ohm: number;
  /** 跨接电容器电容量 C (μF) */
  capUf: number;
}

export interface DynamicCircuitBridgeState {
  t: number;
  /** 左支路电流 I_left (A) */
  iLeftA: number;
  /** 右支路电流 I_right (A) */
  iRightA: number;
  /** 桥中点电势差 U_AB = φ_A - φ_B (V) */
  uBridgeV: number;
  /** 电容器极板电荷量 Q = C * U_AB (μC)，带正负极性符号 */
  capChargeUc: number;
  /** 桥路平衡差值 R1*R4 - R2*R3 (Ω²) */
  balanceDelta: number;
  /** 路端电压 U_ext (V) */
  terminalV: number;
}

function evaluateBridge(t: number, params: DynamicCircuitBridgeParams): DynamicCircuitBridgeState {
  const E = Math.max(1, params.emfV);
  const r = Math.max(0.1, params.internalROhm);
  const R1 = Math.max(1, params.r1Ohm);
  const R2 = Math.max(1, params.r2Ohm);
  const R3 = Math.max(1, params.r3Ohm);
  const R4 = Math.max(1, params.r4Ohm);

  // 稳态下电容支路断路（电桥平衡或高阻电压表测试）：左支路 R1+R2 与右支路 R3+R4 并联
  const rLeft = R1 + R2;
  const rRight = R3 + R4;
  const rPar = (rLeft * rRight) / (rLeft + rRight);
  const iTotal = E / (rPar + r);
  const terminalV = iTotal * rPar;

  const iLeftA = terminalV / rLeft;
  const iRightA = terminalV / rRight;

  // 设电源负极电势为 0，则 φ_A = I_left * R2，φ_B = I_right * R4
  const phiA = iLeftA * R2;
  const phiB = iRightA * R4;
  const uBridgeV = phiA - phiB;
  const capChargeUc = params.capUf * uBridgeV;
  const balanceDelta = R1 * R4 - R2 * R3;

  return {
    t,
    iLeftA,
    iRightA,
    uBridgeV,
    capChargeUc,
    balanceDelta,
    terminalV,
  };
}

export const dynamicCircuitBridgeEngine: SimulationEngine<
  DynamicCircuitBridgeParams,
  DynamicCircuitBridgeState
> = {
  createInitialState(params) {
    return evaluateBridge(0, params);
  },

  step(state, _params, dt): StepResult<DynamicCircuitBridgeState> {
    if (!Number.isFinite(dt) || dt < 0) throw new Error(`Invalid dt: ${dt}`);
    // Steady-state algebraic bridge: do not advance t to mimic an RC transient.
    return { nextState: state, events: [] };
  },

  computeObservables(state) {
    return {
      terminalV: state.terminalV,
      uBridgeV: state.uBridgeV,
      capChargeUc: state.capChargeUc,
      iLeftA: state.iLeftA,
      iRightA: state.iRightA,
      balanceDelta: state.balanceDelta,
    };
  },

  checkInvariants(state, _initial, params): InvariantReport[] {
    const qErr = Math.abs(state.capChargeUc - params.capUf * state.uBridgeV);
    const kvlErr = Math.abs(state.terminalV + (state.iLeftA + state.iRightA) * params.internalROhm - params.emfV);
    return [
      {
        name: '含容稳态电荷关系 Q = C·U_AB',
        measuredError: qErr,
        tolerance: 1e-5,
        passed: qErr < 1e-5,
        unit: 'μC',
      },
      {
        name: '闭合电桥电动势平衡 U_外 + I_总·r = E',
        measuredError: kvlErr,
        tolerance: 1e-5,
        passed: kvlErr < 1e-5,
        unit: 'V',
      },
    ];
  },
};
