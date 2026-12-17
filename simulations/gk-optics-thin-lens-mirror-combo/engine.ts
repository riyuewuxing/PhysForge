import type { InvariantReport, SimulationEngine, StepResult } from '@physforge/sim-sdk';

export type OpticsComboMode = 'water-tir-circle' | 'thin-lens-formula';

export interface OpticsComboParams extends Record<string, number | boolean | string> {
  mode: OpticsComboMode;
  /** 介质折射率 n（水 1.33 / 玻璃 1.50 / 金刚石 2.42） */
  refractiveIndexN: number;
  /** 水下点光源深度 H (m) */
  sourceDepthM: number;
  /** 凸透镜焦距 f (cm) */
  focalLengthCm: number;
  /** 物距 u (cm) */
  objectDistCm: number;
}

export interface OpticsComboState {
  t: number;
  /** 全反射临界角 C = arcsin(1/n) (deg) */
  criticalAngleDeg: number;
  /** 水面透光圆半径 R = H * tanC = H / sqrt(n^2 - 1) (m) */
  escapeRadiusM: number;
  /** 水面透光面积 S = π R^2 (m²) */
  escapeAreaM2: number;
  /** 垂直俯视视深 h_视 = H / n (m) */
  apparentDepthM: number;
  /** 薄透镜成像像距 v (cm)（正=实像，负=虚像，极大值截断） */
  imageDistCm: number;
  /** 横向放大率 |v/u| */
  magnification: number;
  /** 成像类型编码：1=实像，-1=虚像，0=焦点平行光不成像 */
  imageType: 1 | 0 | -1;
}

function evaluateOptics(t: number, params: OpticsComboParams): OpticsComboState {
  const n = Math.max(1.05, params.refractiveIndexN);
  const H = Math.max(0.2, params.sourceDepthM);
  const sinC = 1 / n;
  const criticalAngleRad = Math.asin(sinC);
  const criticalAngleDeg = (criticalAngleRad * 180) / Math.PI;
  const escapeRadiusM = H / Math.sqrt(n * n - 1);
  const escapeAreaM2 = Math.PI * escapeRadiusM * escapeRadiusM;
  const apparentDepthM = H / n;

  const f = Math.max(5, params.focalLengthCm);
  const u = Math.max(2, params.objectDistCm);
  const denom = u - f;
  let imageDistCm = 0;
  let magnification = 0;
  let imageType: 1 | 0 | -1 = 0;

  if (Math.abs(denom) < 0.25) {
    imageDistCm = 999;
    magnification = 99;
    imageType = 0;
  } else {
    imageDistCm = (u * f) / denom;
    magnification = Math.abs(imageDistCm / u);
    imageType = imageDistCm > 0 ? 1 : -1;
  }

  return {
    t,
    criticalAngleDeg,
    escapeRadiusM,
    escapeAreaM2,
    apparentDepthM,
    imageDistCm,
    magnification,
    imageType,
  };
}

export const opticsComboEngine: SimulationEngine<OpticsComboParams, OpticsComboState> = {
  createInitialState(params) {
    return evaluateOptics(0, params);
  },

  step(state, params, dt): StepResult<OpticsComboState> {
    if (dt <= 0) return { nextState: state, events: [] };
    return {
      nextState: evaluateOptics(state.t + dt, params),
      events: [],
    };
  },

  computeObservables(state) {
    return {
      criticalAngleDeg: state.criticalAngleDeg,
      escapeRadiusM: state.escapeRadiusM,
      escapeAreaM2: state.escapeAreaM2,
      apparentDepthM: state.apparentDepthM,
      imageDistCm: state.imageDistCm,
      magnification: state.magnification,
    };
  },

  checkInvariants(state, _initial, params): InvariantReport[] {
    const sinErr = Math.abs(Math.sin((state.criticalAngleDeg * Math.PI) / 180) - 1 / params.refractiveIndexN);
    const reports: InvariantReport[] = [
      {
        name: '全反射临界角定律 sinC = 1/n',
        measuredError: sinErr,
        tolerance: 1e-6,
        passed: sinErr < 1e-6,
        unit: '',
      },
    ];
    if (state.imageType !== 0) {
      const gaussErr = Math.abs(1 / params.objectDistCm + 1 / state.imageDistCm - 1 / params.focalLengthCm);
      reports.push({
        name: '高斯薄透镜成像公式 1/u + 1/v = 1/f',
        measuredError: gaussErr,
        tolerance: 1e-5,
        passed: gaussErr < 1e-5,
        unit: 'cm⁻¹',
      });
    }
    return reports;
  },
};
