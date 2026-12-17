import type { InvariantReport, SimulationEngine, StepResult } from '@physforge/sim-sdk';

export type ElectrostaticMode = 'conductor-induction' | 'electroscope' | 'shielding';

export interface ElectrostaticInductionParams extends Record<string, number | boolean | string> {
  mode: ElectrostaticMode;
  /** 带电棒电荷量 Q (μC) */
  rodChargeMicroC: number;
  /** 带电棒前端距导体/验电器/屏蔽罩距离 d (m) */
  rodDistanceM: number;
  /** 枕形导体 A/B 是否已分离 */
  separated: boolean;
  /** 枕形导体是否接地 */
  grounded: boolean;
  /** 静电屏蔽模式：是否罩上金属网罩 */
  shieldOn: boolean;
  /** 验电器初始预带电荷量 (μC) */
  electroscopeInitMicroC: number;
}

export interface ElectrostaticInductionState {
  t: number;
  /** 导体 A（近端）带电量 (μC) */
  chargeAMicroC: number;
  /** 导体 B（远端）带电量 (μC) */
  chargeBMicroC: number;
  /** 导体总净电荷 qA + qB (μC) */
  netChargeMicroC: number;
  /** 验电器金箔当前张角 (deg) */
  foilAngleDeg: number;
  /** 验电器金箔带电量 (μC) */
  foilChargeMicroC: number;
  /** 外部电场强度 E_ext (kV/m) */
  externalFieldKvM: number;
  /** 金属罩内感应反向场强 E_ind (kV/m) */
  inducedFieldKvM: number;
  /** 罩内/中心位置合场强 E_in (kV/m) */
  internalFieldKvM: number;
  /** 是否已在分离瞬间锁存电荷 */
  lockedChargeA: number;
  lockedChargeB: number;
  wasSeparated: boolean;
}

const K_COULOMB_MICRO_TO_KV = 8.98755; // k * 1e-6 / 1e3 = 8.98755 kV·m/μC

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function computeInducedMag(rodChargeMicroC: number, rodDistanceM: number): number {
  const d = clamp(rodDistanceM, 0.3, 3.0);
  const coupling = 1 / (1 + 1.35 * d * d);
  return rodChargeMicroC * 0.85 * coupling;
}

function evaluateState(
  t: number,
  params: ElectrostaticInductionParams,
  prev?: ElectrostaticInductionState
): ElectrostaticInductionState {
  const d = clamp(params.rodDistanceM, 0.3, 3.0);
  const qRod = params.rodChargeMicroC;
  const inducedBase = computeInducedMag(qRod, d);

  let lockedA = prev?.lockedChargeA ?? 0;
  let lockedB = prev?.lockedChargeB ?? 0;
  const wasSep = prev?.wasSeparated ?? false;

  let chargeA = 0;
  let chargeB = 0;

  if (params.mode === 'conductor-induction') {
    if (params.separated) {
      if (!wasSep) {
        // 刚分离时锁存当前感应电荷，随后即使移走带电棒也保持带电
        const prevA = prev ? prev.chargeAMicroC : -inducedBase;
        const prevB = prev ? prev.chargeBMicroC : params.grounded ? 0 : inducedBase;
        lockedA = prevA;
        lockedB = prevB;
      }
      chargeA = lockedA;
      chargeB = params.grounded ? 0 : lockedB;
    } else {
      chargeA = -inducedBase;
      chargeB = params.grounded ? 0 : inducedBase;
      lockedA = chargeA;
      lockedB = chargeB;
    }
  } else {
    chargeA = -inducedBase;
    chargeB = inducedBase;
  }

  // 验电器：金箔带电量 = 预带电量 + 近端感应推入远端电荷
  const foilCharge =
    params.mode === 'electroscope'
      ? params.electroscopeInitMicroC + inducedBase * 0.9
      : inducedBase * 0.5;
  const targetAngle = clamp(Math.pow(Math.abs(foilCharge), 0.72) * 14.5, 0, 72);
  const prevAngle = prev ? prev.foilAngleDeg : targetAngle;
  const foilAngleDeg = prev ? prevAngle + (targetAngle - prevAngle) * 0.28 : targetAngle;

  // 静电屏蔽：罩内外部场与感应附加场叠加
  const externalFieldKvM = (K_COULOMB_MICRO_TO_KV * qRod) / (d * d);
  const shieldEfficiency = params.shieldOn ? 0.996 : 0;
  const inducedFieldKvM = -externalFieldKvM * shieldEfficiency;
  const internalFieldKvM = externalFieldKvM + inducedFieldKvM;

  return {
    t,
    chargeAMicroC: chargeA,
    chargeBMicroC: chargeB,
    netChargeMicroC: chargeA + chargeB,
    foilAngleDeg,
    foilChargeMicroC: foilCharge,
    externalFieldKvM,
    inducedFieldKvM,
    internalFieldKvM,
    lockedChargeA: lockedA,
    lockedChargeB: lockedB,
    wasSeparated: params.separated,
  };
}

export const electrostaticInductionEngine: SimulationEngine<
  ElectrostaticInductionParams,
  ElectrostaticInductionState
> = {
  createInitialState(params) {
    return evaluateState(0, params);
  },

  step(state, params, dt): StepResult<ElectrostaticInductionState> {
    if (dt <= 0) return { nextState: state, events: [] };
    return {
      nextState: evaluateState(state.t + dt, params, state),
      events: [],
    };
  },

  computeObservables(state) {
    return {
      chargeAMicroC: state.chargeAMicroC,
      chargeBMicroC: state.chargeBMicroC,
      netChargeMicroC: state.netChargeMicroC,
      foilAngleDeg: state.foilAngleDeg,
      externalFieldKvM: state.externalFieldKvM,
      internalFieldKvM: state.internalFieldKvM,
    };
  },

  checkInvariants(state, _initial, params): InvariantReport[] {
    const reports: InvariantReport[] = [];
    if (params.mode === 'conductor-induction' && !params.grounded && !params.separated) {
      const err = Math.abs(state.chargeAMicroC + state.chargeBMicroC);
      reports.push({
        name: '孤立导体电荷守恒 q_A + q_B = 0',
        measuredError: err,
        tolerance: 1e-6,
        passed: err < 1e-6,
        unit: 'μC',
      });
    }
    const fieldSumErr = Math.abs(state.internalFieldKvM - (state.externalFieldKvM + state.inducedFieldKvM));
    reports.push({
      name: '电场叠加原理 E_内 = E_外 + E_感',
      measuredError: fieldSumErr,
      tolerance: 1e-5,
      passed: fieldSumErr < 1e-5,
      unit: 'kV/m',
    });
    return reports;
  },
};
