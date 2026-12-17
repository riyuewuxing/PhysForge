import type { InvariantReport, SimulationEngine, StepResult } from '@physforge/sim-sdk';

export type PolarizationFiberMode = 'polarization' | 'optical-fiber';

export interface PolarizationFiberParams extends Record<string, number | boolean | string> {
  mode: PolarizationFiberMode;
  /** 检偏器与起偏器透振方向夹角 θ (deg) */
  analyzerAngleDeg: number;
  /** 光纤纤芯折射率 n₁ */
  coreIndexN1: number;
  /** 光纤包层折射率 n₂ */
  cladIndexN2: number;
  /** 光线从空气射入光纤端面的入射角 α_in (deg) */
  entryAngleDeg: number;
}

export interface PolarizationFiberState {
  t: number;
  /** 起偏器出射光强比 I₁ / I₀ (自然光经起偏器减半为 0.5) */
  polarizerRatio: number;
  /** 检偏器出射光强比 I₂ / I₀ = 0.5 cos²θ */
  analyzerRatio: number;
  /** 纤芯内与轴线夹角 α_core (deg) */
  coreAngleDeg: number;
  /** 纤芯-包层界面入射角 θ_i (deg) */
  claddingIncidenceDeg: number;
  /** 临界角 C = arcsin(n₂ / n₁) (deg) */
  criticalAngleDeg: number;
  /** 光纤数值孔径 NA = √(max(0, n₁² - n₂²)) */
  numericalAperture: number;
  /** 最大受光入射角 α_max (deg) */
  maxAcceptanceDeg: number;
  /** 是否在纤芯内发生全反射 */
  isTotalInternalReflection: boolean;
  /** 包层折射角 θ_t (deg，仅漏光时有效) */
  refractedAngleDeg: number;
}

const RAD_TO_DEG = 180 / Math.PI;
const DEG_TO_RAD = Math.PI / 180;

function evaluateOptics(t: number, params: PolarizationFiberParams): PolarizationFiberState {
  const thetaRad = params.analyzerAngleDeg * DEG_TO_RAD;
  const polarizerRatio = 0.5;
  const analyzerRatio = polarizerRatio * Math.cos(thetaRad) ** 2;

  const n1 = Math.max(1.0, params.coreIndexN1);
  const n2 = Math.max(1.0, params.cladIndexN2);
  const alphaInRad = Math.max(0, Math.min(89, params.entryAngleDeg)) * DEG_TO_RAD;

  // 端面斯涅尔定律：1 * sin(α_in) = n1 * sin(α_core)
  const sinCore = Math.min(0.999999, Math.sin(alphaInRad) / n1);
  const coreAngleRad = Math.asin(sinCore);
  const coreAngleDeg = coreAngleRad * RAD_TO_DEG;
  const claddingIncidenceDeg = 90 - coreAngleDeg;
  const claddingIncidenceRad = claddingIncidenceDeg * DEG_TO_RAD;

  const sinC = Math.min(1, n2 / n1);
  const criticalAngleDeg = Math.asin(sinC) * RAD_TO_DEG;
  const numericalAperture = Math.sqrt(Math.max(0, n1 * n1 - n2 * n2));
  const maxAcceptanceDeg = Math.asin(Math.min(1, numericalAperture)) * RAD_TO_DEG;

  const sinRefract = (n1 / n2) * Math.sin(claddingIncidenceRad);
  const isTotalInternalReflection = n1 > n2 && claddingIncidenceDeg >= criticalAngleDeg - 1e-6 && sinRefract >= 1 - 1e-9;
  const refractedAngleDeg = isTotalInternalReflection ? 90 : Math.asin(Math.min(1, sinRefract)) * RAD_TO_DEG;

  return {
    t,
    polarizerRatio,
    analyzerRatio,
    coreAngleDeg,
    claddingIncidenceDeg,
    criticalAngleDeg,
    numericalAperture,
    maxAcceptanceDeg,
    isTotalInternalReflection,
    refractedAngleDeg,
  };
}

export const polarizationFiberEngine: SimulationEngine<PolarizationFiberParams, PolarizationFiberState> = {
  createInitialState(params) {
    return evaluateOptics(0, params);
  },

  step(state, params, dt): StepResult<PolarizationFiberState> {
    if (dt <= 0) return { nextState: state, events: [] };
    return {
      nextState: evaluateOptics(state.t + dt, params),
      events: [],
    };
  },

  computeObservables(state) {
    return {
      polarizerRatio: state.polarizerRatio,
      analyzerRatio: state.analyzerRatio,
      claddingIncidenceDeg: state.claddingIncidenceDeg,
      criticalAngleDeg: state.criticalAngleDeg,
      maxAcceptanceDeg: state.maxAcceptanceDeg,
      numericalAperture: state.numericalAperture,
      isTotalInternalReflection: state.isTotalInternalReflection ? 1 : 0,
    };
  },

  checkInvariants(state, _initial, params): InvariantReport[] {
    const thetaRad = params.analyzerAngleDeg * DEG_TO_RAD;
    const expectedMalus = 0.5 * Math.cos(thetaRad) ** 2;
    const malusErr = Math.abs(state.analyzerRatio - expectedMalus);

    // 校验端面折射与全反射受光角判据等价性：sin(α_in) <= NA <=> θ_i >= C
    const sinIn = Math.sin(params.entryAngleDeg * DEG_TO_RAD);
    const naCondition = params.coreIndexN1 > params.cladIndexN2 && sinIn <= state.numericalAperture + 1e-6;
    const tirConsistent = state.isTotalInternalReflection === naCondition;

    // 校验斯涅尔定律 n1 * sin(α_core) = sin(α_in)
    const snellErr = Math.abs(params.coreIndexN1 * Math.sin(state.coreAngleDeg * DEG_TO_RAD) - sinIn);

    return [
      {
        name: '马吕斯定律精确成立 I₂ = ½ I₀ cos²θ',
        measuredError: malusErr,
        tolerance: 1e-7,
        passed: malusErr < 1e-7 && state.analyzerRatio >= 0 && state.analyzerRatio <= 0.5 + 1e-9,
      },
      {
        name: '光纤端面折射定律 sin(α_in) = n₁ sin(α_core)',
        measuredError: snellErr,
        tolerance: 1e-6,
        passed: snellErr < 1e-6,
      },
      {
        name: '全反射判据与数值孔径一致 (θ_i ≥ C ⇔ sin α_in ≤ √(n₁²−n₂²))',
        measuredError: tirConsistent ? 0 : 1,
        tolerance: 0,
        passed: tirConsistent,
      },
    ];
  },
};
