import type { InvariantReport, SimulationEngine, StepResult } from '@physforge/sim-sdk';

export type OerstedFluxMode = 'oersted' | 'flux';

export interface OerstedFluxParams extends Record<string, number | boolean | string> {
  mode: OerstedFluxMode;
  /** 直导线电流 I (A)，向北（向上）为正 */
  currentA: number;
  /** 小磁针距直导线竖直距离 d (cm) */
  wireDistCm: number;
  /** 磁通量模式：匀强磁感应强度 B (T) */
  bFieldT: number;
  /** 磁通量模式：线圈面积 S (m²) */
  coilAreaM2: number;
  /** 磁通量模式：初始法线与磁场夹角 α₀ (deg) */
  coilAngleDeg: number;
  /** 磁通量模式：线圈匀速转动角速度 ω (rad/s) */
  omegaRadS: number;
}

export interface OerstedFluxState {
  t: number;
  /** 电流在磁针处产生的磁感应强度 B_I (μT)，带符号（向东为正） */
  wireFieldMicroT: number;
  /** 地磁场水平分量 B_地 (μT) */
  earthFieldMicroT: number;
  /** 小磁针当前平衡偏转角 θ (deg) */
  needleAngleDeg: number;
  /** 线圈当前法线与 B 夹角 α (deg) */
  currentAngleDeg: number;
  /** 初始磁通量 Φ₀ (Wb) */
  initialFluxWb: number;
  /** 当前磁通量 Φ = B S cosα (Wb) */
  fluxWb: number;
  /** 相对初始位置的磁通量变化量 ΔΦ = Φ - Φ₀ (Wb) */
  deltaFluxWb: number;
  /** 磁通量瞬时变化率 dΦ/dt = -B S ω sinα (Wb/s) */
  fluxRateWbS: number;
}

const MU_0 = 4 * Math.PI * 1e-7;
const EARTH_FIELD_MICRO_T = 30.0;

function evaluateState(t: number, params: OerstedFluxParams): OerstedFluxState {
  const distM = Math.max(0.015, params.wireDistCm * 0.01);
  // 安培定则：导线位于磁针正上方，向北通电时导线下方磁场向西（取负）或向东（符号明确且反向对称）
  const wireFieldT = (MU_0 * params.currentA) / (2 * Math.PI * distM);
  const wireFieldMicroT = wireFieldT * 1e6;
  const needleAngleDeg = (Math.atan2(wireFieldMicroT, EARTH_FIELD_MICRO_T) * 180) / Math.PI;

  const alpha0Rad = (params.coilAngleDeg * Math.PI) / 180;
  const alphaRad = alpha0Rad + params.omegaRadS * t;
  const currentAngleDeg = ((alphaRad * 180) / Math.PI) % 360;
  const initialFluxWb = params.bFieldT * params.coilAreaM2 * Math.cos(alpha0Rad);
  const fluxWb = params.bFieldT * params.coilAreaM2 * Math.cos(alphaRad);
  const deltaFluxWb = fluxWb - initialFluxWb;
  const fluxRateWbS = -params.bFieldT * params.coilAreaM2 * params.omegaRadS * Math.sin(alphaRad);

  return {
    t,
    wireFieldMicroT,
    earthFieldMicroT: EARTH_FIELD_MICRO_T,
    needleAngleDeg,
    currentAngleDeg,
    initialFluxWb,
    fluxWb,
    deltaFluxWb,
    fluxRateWbS,
  };
}

export const oerstedFluxEngine: SimulationEngine<OerstedFluxParams, OerstedFluxState> = {
  createInitialState(params) {
    return evaluateState(0, params);
  },

  step(state, params, dt): StepResult<OerstedFluxState> {
    if (dt <= 0) return { nextState: state, events: [] };
    return {
      nextState: evaluateState(state.t + dt, params),
      events: [],
    };
  },

  computeObservables(state) {
    return {
      wireFieldMicroT: state.wireFieldMicroT,
      needleAngleDeg: state.needleAngleDeg,
      fluxWb: state.fluxWb,
      deltaFluxWb: state.deltaFluxWb,
      fluxRateWbS: state.fluxRateWbS,
    };
  },

  checkInvariants(state, _initial, params): InvariantReport[] {
    const tanErr = Math.abs(
      Math.tan((state.needleAngleDeg * Math.PI) / 180) - state.wireFieldMicroT / state.earthFieldMicroT
    );
    const maxFlux = params.bFieldT * params.coilAreaM2;
    const boundViolation = Math.max(0, Math.abs(state.fluxWb) - maxFlux - 1e-9);
    return [
      {
        name: '奥斯特磁场矢量合成 tanθ = B_I / B_地',
        measuredError: tanErr,
        tolerance: 1e-5,
        passed: tanErr < 1e-5,
        unit: '',
      },
      {
        name: '磁通量标量界限 |Φ| ≤ BS',
        measuredError: boundViolation,
        tolerance: 1e-6,
        passed: boundViolation < 1e-6,
        unit: 'Wb',
      },
    ];
  },
};
