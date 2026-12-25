import type { InvariantReport, SimulationEngine, StepResult } from '@physforge/sim-sdk';

export type SpringConfig = 'single' | 'series' | 'parallel';

export interface HookeSpringParams extends Record<string, number | boolean | string> {
  config: SpringConfig;
  /** 弹簧 1 劲度系数 k₁ (N/m) */
  k1: number;
  /** 弹簧 2 劲度系数 k₂ (N/m) */
  k2: number;
  /** 悬挂钩码个数（每个 0.5 kg） */
  hookCount: number;
  /** 可选独立标定拉力 (N)；0 时使用离散钩码，>0 时提供精确标定工况（如 2.0 N） */
  calibrationForceN: number;
  /** 是否开启空气/结构阻尼自然落稳 */
  damping: boolean;
}

export interface HookeSpringState {
  t: number;
  /** 弹簧伸长量 Δx (m)，向下为正 */
  x: number;
  /** 钩码竖直速度 v (m/s)，向下为正 */
  v: number;
  /** 瞬时加速度 a (m/s²) */
  a: number;
  /** 等效劲度系数 k_eff (N/m) */
  kEff: number;
  /** 弹力 F_spring = k_eff * x (N) */
  springForceN: number;
  /** 钩码总重力 F_load = m * g (N) */
  loadForceN: number;
  /** 平衡伸长量 x_eq = F_load / k_eff (m) */
  eqExtensionM: number;
  /** 系统总机械能（含重力势能与弹性势能） */
  totalEnergyJ: number;
  /** 初始总能量 */
  initialEnergyJ: number;
  /** True when the load exceeds the declared teaching linear range. */
  isOverRange: boolean;
}

const G = 9.8;
const HOOK_MASS_KG = 0.5;
/** Teaching-scale linear range used by the J05 spring scale. */
export const SPRING_SCALE_MAX_FORCE_N = 20;

export function computeEffectiveK(params: HookeSpringParams): number {
  const k1 = Math.max(1, params.k1);
  const k2 = Math.max(1, params.k2);
  if (params.config === 'series') {
    return (k1 * k2) / (k1 + k2);
  }
  if (params.config === 'parallel') {
    return k1 + k2;
  }
  return k1;
}

function getDynamicsCoeffs(params: HookeSpringParams): {
  kEff: number;
  mLoad: number;
  mDyn: number;
  fLoad: number;
  c: number;
  xEq: number;
} {
  const kEff = computeEffectiveK(params);
  const count = Math.max(0, Math.round(params.hookCount));
  const calForce =
    typeof params.calibrationForceN === 'number' && Number.isFinite(params.calibrationForceN) && params.calibrationForceN > 0
      ? params.calibrationForceN
      : 0;
  const fLoad = calForce > 0 ? calForce : count * HOOK_MASS_KG * G;
  const mLoad = fLoad / G;
  const mDyn = Math.max(0.25, mLoad);
  const c = params.damping ? 2 * 0.36 * Math.sqrt(kEff * mDyn) : 0;
  const xEq = fLoad / kEff;
  return { kEff, mLoad, mDyn, fLoad, c, xEq };
}

function computeEnergy(x: number, v: number, kEff: number, mDyn: number, fLoad: number): number {
  return 0.5 * mDyn * v * v + 0.5 * kEff * x * x - fLoad * x;
}

export const hookeSpringEngine: SimulationEngine<HookeSpringParams, HookeSpringState> = {
  createInitialState(params) {
    const { kEff, mDyn, fLoad, c, xEq } = getDynamicsCoeffs(params);
    const x0 = 0;
    const v0 = 0;
    const a0 = (fLoad - kEff * x0 - c * v0) / mDyn;
    const e0 = computeEnergy(x0, v0, kEff, mDyn, fLoad);
    return {
      t: 0,
      x: x0,
      v: v0,
      a: a0,
      kEff,
      springForceN: 0,
      loadForceN: fLoad,
      eqExtensionM: xEq,
      totalEnergyJ: e0,
      initialEnergyJ: e0,
      isOverRange: fLoad > SPRING_SCALE_MAX_FORCE_N,
    };
  },

  step(state, params, dt): StepResult<HookeSpringState> {
    if (dt <= 0) return { nextState: state, events: [] };

    const { kEff, mDyn, fLoad, c, xEq } = getDynamicsCoeffs(params);
    let t = state.t;
    let x = state.x;
    let v = state.v;
    let remaining = dt;

    const accelFn = (xx: number, vv: number) => (fLoad - kEff * xx - c * vv) / mDyn;

    while (remaining > 1e-10) {
      const subDt = Math.min(remaining, 0.002);
      const k1x = v;
      const k1v = accelFn(x, v);

      const k2x = v + 0.5 * subDt * k1v;
      const k2v = accelFn(x + 0.5 * subDt * k1x, k2x);

      const k3x = v + 0.5 * subDt * k2v;
      const k3v = accelFn(x + 0.5 * subDt * k2x, k3x);

      const k4x = v + subDt * k3v;
      const k4v = accelFn(x + subDt * k3x, k4x);

      x += (subDt / 6) * (k1x + 2 * k2x + 2 * k3x + k4x);
      v += (subDt / 6) * (k1v + 2 * k2v + 2 * k3v + k4v);
      t += subDt;
      remaining -= subDt;
    }

    const a = accelFn(x, v);
    const totalEnergyJ = computeEnergy(x, v, kEff, mDyn, fLoad);

    return {
      nextState: {
        t,
        x,
        v,
        a,
        kEff,
        springForceN: kEff * x,
        loadForceN: fLoad,
        eqExtensionM: xEq,
        totalEnergyJ,
        initialEnergyJ: state.initialEnergyJ,
        isOverRange: fLoad > SPRING_SCALE_MAX_FORCE_N,
      },
      events: [],
    };
  },

  computeObservables(state, params) {
    const count = Math.max(0, Math.round(params.hookCount));
    return {
      x: state.x,
      v: state.v,
      springForceN: state.springForceN,
      loadForceN: state.loadForceN,
      kEff: state.kEff,
      eqExtensionM: state.eqExtensionM,
      hookMassKg: count * HOOK_MASS_KG,
      totalEnergyJ: state.totalEnergyJ,
      isOverRange: state.isOverRange ? 1 : 0,
    };
  },

  checkInvariants(state, initial, params): InvariantReport[] {
    const expectedK = computeEffectiveK(params);
    const kErr = Math.abs(state.kEff - expectedK);
    const hookeErr = Math.abs(state.springForceN - expectedK * state.x);
    const energyDrift = params.damping
      ? Math.max(0, state.totalEnergyJ - initial.initialEnergyJ)
      : Math.abs(state.totalEnergyJ - initial.initialEnergyJ);

    return [
      {
        name: '胡克定律与串并联等效刚度 F = k_eff · Δx',
        measuredError: Math.max(kErr, hookeErr),
        tolerance: 1e-5,
        passed: kErr < 1e-5 && hookeErr < 1e-5,
        unit: 'N',
      },
      {
        name: params.damping ? '阻尼系统机械能单调不增' : '无阻尼振子机械能守恒',
        measuredError: energyDrift,
        tolerance: 1e-4,
        passed: energyDrift < 1e-4,
        unit: 'J',
      },
    ];
  },
};
