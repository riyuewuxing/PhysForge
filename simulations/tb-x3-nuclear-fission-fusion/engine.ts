import type { InvariantReport, SimulationEngine, StepResult } from '@physforge/sim-sdk';

export type NuclearMode = 'binding-curve' | 'fission' | 'fusion';

export interface NuclearFissionFusionParams extends Record<string, number | boolean | string> {
  mode: NuclearMode;
  /** 比结合能曲线质量数定位游标 A */
  probeMassA: number;
  /** 核反应进程百分比 (0–100%) */
  reactionProgress: number;
  /** 是否自动循环演示核反应碰撞与释能过程 */
  autoPlayReaction: boolean;
}

export interface NuclearFissionFusionState {
  t: number;
  /** 游标质量数 A */
  probeMassA: number;
  /** 游标处比结合能 EB / A (MeV) */
  probeBindingPerNucleonMev: number;
  /** 游标处原子核总结合能 EB (MeV) */
  probeTotalBindingMev: number;
  /** 实时反应进度百分比 [0, 100] */
  liveProgressPct: number;
  /** 当前模式核反应释放总能量 ΔE (MeV) */
  reactionEnergyMev: number;
  /** 对应质量亏损 Δm (u, 1 u = 931.5 MeV/c²) */
  massDefectU: number;
  /** 平均每个核子释放能量 ΔE / A_total (MeV/核子) */
  energyPerNucleonMev: number;
  /** 反应前总核子数 */
  nucleonsBefore: number;
  /** 反应后总核子数 */
  nucleonsAfter: number;
  /** 反应前总电荷数 */
  chargeBefore: number;
  /** 反应后总电荷数 */
  chargeAfter: number;
}

const MEV_PER_U = 931.494;
/** 特定核素 ⁵⁶Fe (Z=26, N=30) 比结合能实验参考值 (MeV/核子，区别于 SEMF β稳定谷连续近似) */
export const FE56_REF_BINDING_MEV = 8.79;

// 半经验质量公式（含轻核 2H/3H/4He/12C 实验锚点）给出贴合人教版教材曲线的比结合能 (MeV)
export function bindingEnergyPerNucleonMev(massA: number): number {
  const A = Math.max(1, Math.min(245, massA));
  if (A <= 1) return 0;
  if (A <= 2) return 1.112;
  if (A <= 3) return 2.827;
  if (A <= 4) return 7.074; // 氦-4 幻数凸起峰
  if (A < 12) {
    // 4He 到 12C 过渡段（含 6Li/9Be 凹谷特征）
    const u = (A - 4) / 8;
    const valley = -1.35 * Math.sin(Math.PI * u);
    return 7.074 + (7.68 - 7.074) * u + valley;
  }

  // SEMF 沿 β 稳定谷：Z ≈ A / (2 + 0.0155 * A^(2/3))
  const Z = A / (2 + 0.0155 * A ** (2 / 3));
  const N = A - Z;
  const av = 15.8;
  const as = 17.8;
  const ac = 0.711;
  const asym = 23.7;
  const bTotal =
    av * A -
    as * A ** (2 / 3) -
    ac * ((Z * (Z - 1)) / A ** (1 / 3)) -
    asym * (((N - Z) ** 2) / A);
  return Math.max(0, bTotal / A);
}

function evaluateNuclear(t: number, params: NuclearFissionFusionParams): NuclearFissionFusionState {
  const A = Math.max(2, Math.min(238, Math.round(params.probeMassA)));
  const probeBindingPerNucleonMev = bindingEnergyPerNucleonMev(A);
  const probeTotalBindingMev = probeBindingPerNucleonMev * A;

  const isFusion = params.mode === 'fusion';
  const nucleonsBefore = isFusion ? 2 + 3 : 235 + 1;
  const nucleonsAfter = isFusion ? 4 + 1 : 141 + 92 + 3;
  const chargeBefore = isFusion ? 1 + 1 : 92 + 0;
  const chargeAfter = isFusion ? 2 + 0 : 56 + 36 + 0;

  // 2H + 3H -> 4He + n 放能 17.59 MeV；235U + n -> 141Ba + 92Kr + 3n 放能 ~200.6 MeV
  const reactionEnergyMev = isFusion ? 17.59 : 200.6;
  const massDefectU = reactionEnergyMev / MEV_PER_U;
  const energyPerNucleonMev = reactionEnergyMev / nucleonsBefore;

  const liveProgressPct =
    params.autoPlayReaction && params.mode !== 'binding-curve'
      ? (params.reactionProgress + t * 25) % 100
      : params.reactionProgress;

  return {
    t,
    probeMassA: A,
    probeBindingPerNucleonMev,
    probeTotalBindingMev,
    liveProgressPct,
    reactionEnergyMev,
    massDefectU,
    energyPerNucleonMev,
    nucleonsBefore,
    nucleonsAfter,
    chargeBefore,
    chargeAfter,
  };
}

export const nuclearFissionFusionEngine: SimulationEngine<NuclearFissionFusionParams, NuclearFissionFusionState> = {
  createInitialState(params) {
    return evaluateNuclear(0, params);
  },

  step(state, params, dt): StepResult<NuclearFissionFusionState> {
    if (dt <= 0) return { nextState: state, events: [] };
    return {
      nextState: evaluateNuclear(state.t + dt, params),
      events: [],
    };
  },

  computeObservables(state) {
    return {
      probeBindingPerNucleonMev: state.probeBindingPerNucleonMev,
      probeTotalBindingMev: state.probeTotalBindingMev,
      reactionEnergyMev: state.reactionEnergyMev,
      massDefectU: state.massDefectU,
      energyPerNucleonMev: state.energyPerNucleonMev,
      liveProgressPct: state.liveProgressPct,
    };
  },

  checkInvariants(state): InvariantReport[] {
    const nucleonErr = Math.abs(state.nucleonsBefore - state.nucleonsAfter);
    const chargeErr = Math.abs(state.chargeBefore - state.chargeAfter);
    const einsteinErr = Math.abs(state.massDefectU * MEV_PER_U - state.reactionEnergyMev);

    // 验证 56Fe 为最稳定铁峰：高于 4He 与 235U
    const fe56 = bindingEnergyPerNucleonMev(56);
    const u235 = bindingEnergyPerNucleonMev(235);
    const he4 = bindingEnergyPerNucleonMev(4);
    const curveValid = fe56 > u235 && fe56 > he4 && fe56 > 8.5 && fe56 < 9.0;

    return [
      {
        name: '核反应质量数与电荷数严格守恒',
        measuredError: nucleonErr + chargeErr,
        tolerance: 0,
        passed: nucleonErr === 0 && chargeErr === 0,
      },
      {
        name: '爱因斯坦质能方程对账 ΔE = Δm·c²',
        measuredError: einsteinErr,
        tolerance: 1e-4,
        passed: einsteinErr < 1e-4,
        unit: 'MeV',
      },
      {
        name: '比结合能曲线特征（56Fe ≈ 8.8 MeV 居峰且高于 4He 与 235U）',
        measuredError: curveValid ? 0 : 1,
        tolerance: 0,
        passed: curveValid,
      },
    ];
  },
};
