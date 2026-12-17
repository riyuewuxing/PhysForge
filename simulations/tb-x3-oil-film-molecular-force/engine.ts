import type { InvariantReport, SimulationEngine, StepResult } from '@physforge/sim-sdk';

export type OilFilmMode = 'oil-film' | 'molecular-force';

export interface OilFilmMolecularParams extends Record<string, number | boolean | string> {
  mode: OilFilmMode;
  /** 油酸酒精溶液体积百分比浓度 c (%) */
  concentrationPct: number;
  /** 每毫升溶液滴数 N_drop (滴/mL) */
  dropsPerMl: number;
  /** 方格纸数出的油膜格数 n (格，每格 1 cm²) */
  gridCount: number;
  /** 分子间距比 r / r₀ */
  moleculeRatioR: number;
}

export interface OilFilmMolecularState {
  t: number;
  /** 一滴溶液体积 V_drop (m³) */
  dropVolumeM3: number;
  /** 一滴溶液中纯油酸体积 V_纯 (m³) */
  pureOilVolumeM3: number;
  /** 一滴溶液中纯油酸体积 V_纯 (10^-12 m³，便于观测) */
  pureOilVolumePicoliterM3: number;
  /** 油膜面积 S (cm²) */
  areaCm2: number;
  /** 油膜面积 S (m²) */
  areaM2: number;
  /** 测得分子直径 d = V_纯 / S (m) */
  diameterM: number;
  /** 测得分子直径 d (nm) */
  diameterNm: number;
  /** 归一化分子斥力 F_斥 (> 0) */
  repulsiveForce: number;
  /** 归一化分子引力 F_引 (< 0) */
  attractiveForce: number;
  /** 归一化分子合力 F = F_斥 + F_引 */
  netForce: number;
  /** 归一化分子势能 Ep(r) / ε（r = r₀ 时取最小值 -1） */
  potentialEnergyNorm: number;
  /** 分子力主导状态：-1=斥力主导, 0=平衡位置, 1=引力主导 */
  forceRegime: -1 | 0 | 1;
}

const GRID_AREA_CM2 = 1.0; // 每方格 1 cm × 1 cm = 1 cm² = 1e-4 m²
const ML_TO_M3 = 1e-6;

function evaluateMolecularSystem(t: number, params: OilFilmMolecularParams): OilFilmMolecularState {
  const cFrac = Math.max(1e-4, params.concentrationPct / 100);
  const drops = Math.max(1, params.dropsPerMl);
  const grids = Math.max(1, params.gridCount);

  const dropVolumeM3 = ML_TO_M3 / drops;
  const pureOilVolumeM3 = dropVolumeM3 * cFrac;
  const pureOilVolumePicoliterM3 = pureOilVolumeM3 * 1e12;
  const areaCm2 = grids * GRID_AREA_CM2;
  const areaM2 = areaCm2 * 1e-4;
  const diameterM = pureOilVolumeM3 / areaM2;
  const diameterNm = diameterM * 1e9;

  // 归一化 Lennard-Jones 势：Ep/ε = (r0/r)^12 - 2*(r0/r)^6，r = r0 处 F=0 且 Ep=-1 最小
  const r = Math.max(0.5, params.moleculeRatioR);
  const invR = 1 / r;
  const invR6 = invR ** 6;
  const invR12 = invR6 * invR6;
  const potentialEnergyNorm = invR12 - 2 * invR6;
  const repulsiveForce = 12 * invR12 * invR;
  const attractiveForce = -12 * invR6 * invR;
  const netForce = repulsiveForce + attractiveForce;

  const forceRegime: -1 | 0 | 1 =
    Math.abs(r - 1.0) < 0.025 ? 0 : r < 1.0 ? -1 : 1;

  return {
    t,
    dropVolumeM3,
    pureOilVolumeM3,
    pureOilVolumePicoliterM3,
    areaCm2,
    areaM2,
    diameterM,
    diameterNm,
    repulsiveForce,
    attractiveForce,
    netForce,
    potentialEnergyNorm,
    forceRegime,
  };
}

export const oilFilmMolecularEngine: SimulationEngine<OilFilmMolecularParams, OilFilmMolecularState> = {
  createInitialState(params) {
    return evaluateMolecularSystem(0, params);
  },

  step(state, params, dt): StepResult<OilFilmMolecularState> {
    if (dt <= 0) return { nextState: state, events: [] };
    return {
      nextState: evaluateMolecularSystem(state.t + dt, params),
      events: [],
    };
  },

  computeObservables(state) {
    return {
      diameterNm: state.diameterNm,
      areaCm2: state.areaCm2,
      pureOilVolumePicoliterM3: state.pureOilVolumePicoliterM3,
      netForce: state.netForce,
      repulsiveForce: state.repulsiveForce,
      attractiveForce: state.attractiveForce,
      potentialEnergyNorm: state.potentialEnergyNorm,
    };
  },

  checkInvariants(state, _initial, params): InvariantReport[] {
    const expectedV = (1e-6 / params.dropsPerMl) * (params.concentrationPct / 100);
    const expectedS = params.gridCount * 1e-4;
    const expectedD = expectedV / expectedS;
    const diameterErr = Math.abs(state.diameterM - expectedD);

    // 验证 r = 1.0 平衡位置的合力零点与势能最小点（通过数值微扰检查 Ep(1) < Ep(1±0.05)）
    const eqState = evaluateMolecularSystem(0, { ...params, moleculeRatioR: 1.0 });
    const leftState = evaluateMolecularSystem(0, { ...params, moleculeRatioR: 0.95 });
    const rightState = evaluateMolecularSystem(0, { ...params, moleculeRatioR: 1.05 });
    const eqOk =
      Math.abs(eqState.netForce) < 1e-9 &&
      Math.abs(eqState.potentialEnergyNorm + 1.0) < 1e-9 &&
      eqState.potentialEnergyNorm < leftState.potentialEnergyNorm &&
      eqState.potentialEnergyNorm < rightState.potentialEnergyNorm;

    const forceSumErr = Math.abs(state.netForce - (state.repulsiveForce + state.attractiveForce));

    return [
      {
        name: '油膜法单分子层直径公式 d = V_纯 / S',
        measuredError: diameterErr,
        tolerance: 1e-14,
        passed: diameterErr < 1e-14,
        unit: 'm',
      },
      {
        name: '分子平衡位置 r = r₀ 处 F = 0 且 Ep 取极小值（非零）',
        measuredError: eqOk ? 0 : 1,
        tolerance: 0,
        passed: eqOk,
      },
      {
        name: '分子合力等于斥力与引力代数和 F = F_斥 + F_引',
        measuredError: forceSumErr,
        tolerance: 1e-9,
        passed: forceSumErr < 1e-9,
      },
    ];
  },
};
