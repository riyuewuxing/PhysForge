import type { InvariantReport, SimulationEngine, StepResult } from '@physforge/sim-sdk';

export type SelfInductanceMode = 'power-on' | 'power-off';

export interface SelfInductanceParams extends Record<string, number | boolean | string> {
  mode: SelfInductanceMode;
  /** 电源电动势 E (V) */
  emfV: number;
  /** 铁芯电感线圈自感系数 L (H) */
  inductanceH: number;
  /** 线圈直流电阻 R_L (Ω) */
  coilROhm: number;
  /** 灯泡电阻 R_A (Ω) */
  bulbROhm: number;
  /** 断电自感模式下断开开关的时刻 t_off (s) */
  switchOffTimeS: number;
}

export interface SelfInductanceState {
  t: number;
  /** 线圈支路电流 I_L (A) */
  coilCurrentA: number;
  /** 主灯泡 A（通电时串联 L 的 A₁；断电时与 L 并联的 A）电流 I_A (A) */
  bulbACurrentA: number;
  /** 对照灯泡 A₂（仅通电模式：串联等阻纯电阻）电流 I_2 (A) */
  bulb2CurrentA: number;
  /** 线圈自感电动势 E_自 = -L dI_L/dt (V) */
  selfEmfV: number;
  /** 时间常数 τ (s) */
  tauS: number;
  /** 灯泡 A 相对稳态亮度的瞬时功率比（断电闪亮 > 1） */
  flashRatio: number;
  /** 断电模式是否已断开开关 */
  switchOpened: boolean;
}

function evaluateState(t: number, params: SelfInductanceParams): SelfInductanceState {
  const E = Math.max(1, params.emfV);
  const L = Math.max(0.1, params.inductanceH);
  const rL = Math.max(1, params.coilROhm);
  const rA = Math.max(2, params.bulbROhm);

  if (params.mode === 'power-on') {
    // 支路 1：灯泡 A1 + 线圈 L；支路 2：灯泡 A2 + 匹配纯电阻 R = R_L
    const rBranch = rA + rL;
    const iSteady = E / rBranch;
    const tauS = L / rBranch;
    const expTerm = Math.exp(-t / tauS);
    const coilCurrentA = iSteady * (1 - expTerm);
    const bulbACurrentA = coilCurrentA;
    const bulb2CurrentA = iSteady;
    const selfEmfV = -E * expTerm;
    return {
      t,
      coilCurrentA,
      bulbACurrentA,
      bulb2CurrentA,
      selfEmfV,
      tauS,
      flashRatio: (bulbACurrentA / iSteady) ** 2,
      switchOpened: false,
    };
  }

  // 断电自感：t < switchOffTimeS 开关闭合稳态；t >= switchOffTimeS 断开，线圈维持 I_L 反向流过灯泡 A
  const iL0 = E / rL;
  const iA0 = E / rA;
  const tauS = L / (rL + rA);
  if (t < params.switchOffTimeS) {
    return {
      t,
      coilCurrentA: iL0,
      bulbACurrentA: iA0,
      bulb2CurrentA: 0,
      selfEmfV: 0,
      tauS,
      flashRatio: 1,
      switchOpened: false,
    };
  }

  const dtOff = t - params.switchOffTimeS;
  const expTerm = Math.exp(-dtOff / tauS);
  const coilCurrentA = iL0 * expTerm;
  const bulbACurrentA = -coilCurrentA; // 反向流过灯泡 A
  const selfEmfV = coilCurrentA * (rL + rA);
  const flashRatio = (Math.abs(bulbACurrentA) / iA0) ** 2;

  return {
    t,
    coilCurrentA,
    bulbACurrentA,
    bulb2CurrentA: 0,
    selfEmfV,
    tauS,
    flashRatio,
    switchOpened: true,
  };
}

export const selfInductanceEngine: SimulationEngine<SelfInductanceParams, SelfInductanceState> = {
  createInitialState(params) {
    return evaluateState(0, params);
  },

  step(state, params, dt): StepResult<SelfInductanceState> {
    if (dt <= 0) return { nextState: state, events: [] };
    const nextT = (state.t + dt) % 4.5;
    return {
      nextState: evaluateState(nextT, params),
      events: [],
    };
  },

  computeObservables(state) {
    return {
      coilCurrentA: state.coilCurrentA,
      bulbACurrentA: state.bulbACurrentA,
      bulb2CurrentA: state.bulb2CurrentA,
      selfEmfV: state.selfEmfV,
      flashRatio: state.flashRatio,
      tauS: state.tauS,
    };
  },

  checkInvariants(state, _initial, params): InvariantReport[] {
    const rSum = params.coilROhm + params.bulbROhm;
    const tauErr = Math.abs(state.tauS - params.inductanceH / rSum);
    const kvlErr =
      params.mode === 'power-on'
        ? Math.abs(state.coilCurrentA * rSum - state.selfEmfV - params.emfV)
        : state.switchOpened
          ? Math.abs(state.selfEmfV - state.coilCurrentA * rSum)
          : Math.abs(state.coilCurrentA * params.coilROhm - params.emfV);
    return [
      {
        name: 'RL 回路时间常数 τ = L / (R_L + R_A)',
        measuredError: tauErr,
        tolerance: 1e-6,
        passed: tauErr < 1e-6,
        unit: 's',
      },
      {
        name: '自感回路基尔霍夫电压平衡',
        measuredError: kvlErr,
        tolerance: 1e-5,
        passed: kvlErr < 1e-5,
        unit: 'V',
      },
    ];
  },
};
