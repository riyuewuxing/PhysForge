import type { InvariantReport, SimulationEngine, StepResult } from '@physforge/sim-sdk';
import {
  computeThinLensGeometry,
  THIN_LENS_FOCUS_EPS_CM,
  type ScreenReceiveStatus,
} from './lensGeometry.js';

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
  /** 可移动光屏距透镜右侧距离 s (cm) */
  screenDistCm: number;
}

export interface OpticsComboState {
  t: number;
  mode: OpticsComboMode;
  /** 全反射临界角 C = arcsin(1/n) (deg) */
  criticalAngleDeg: number;
  /** 水面透光圆半径 R = H * tanC = H / sqrt(n^2 - 1) (m) */
  escapeRadiusM: number;
  /** 水面透光面积 S = π R^2 (m²) */
  escapeAreaM2: number;
  /** 垂直俯视视深 h_视 = H / n (m) */
  apparentDepthM: number;
  /** 薄透镜成像像距 v (cm)（正=实像，负=虚像；焦点无有限像或水下模式为 null） */
  imageDistCm: number | null;
  /** 兼容字段：横向放大率模 |M| = |v/u|（焦点无有限像或水下模式为 null） */
  magnification: number | null;
  /** 带符号横向放大率 M = -v/u（实像为负/倒立，虚像为正/正立；无有限像或水下模式为 null） */
  signedMagnification: number | null;
  /** 成像类型编码：1=实像，-1=虚像，0=无有限像（精确焦点或非薄透镜模式） */
  imageType: 1 | 0 | -1;
  /** 薄透镜模式下是否处于焦平面平行出射无有限像态 */
  imageAtInfinity: boolean;
  /** 光屏位置 s (cm) */
  screenDistCm: number;
  /** 光屏承接判定 */
  screenStatus: ScreenReceiveStatus;
  /** 光屏当前是否清晰承接实像 */
  screenSharp: boolean;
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

  const rawScreen =
    typeof params.screenDistCm === 'number' && Number.isFinite(params.screenDistCm)
      ? params.screenDistCm
      : 60;
  const screenDistCm = Math.max(5, rawScreen);

  if (params.mode !== 'thin-lens-formula') {
    return {
      t,
      mode: params.mode,
      criticalAngleDeg,
      escapeRadiusM,
      escapeAreaM2,
      apparentDepthM,
      imageDistCm: null,
      magnification: null,
      signedMagnification: null,
      imageType: 0,
      imageAtInfinity: false,
      screenDistCm,
      screenStatus: 'parallel-no-image',
      screenSharp: false,
    };
  }

  const geom = computeThinLensGeometry({
    focalLengthCm: params.focalLengthCm,
    objectDistCm: params.objectDistCm,
    screenDistCm,
  });

  return {
    t,
    mode: params.mode,
    criticalAngleDeg,
    escapeRadiusM,
    escapeAreaM2,
    apparentDepthM,
    imageDistCm: geom.imageDistCm,
    magnification: geom.magnificationAbs,
    signedMagnification: geom.signedMagnification,
    imageType: geom.imageType,
    imageAtInfinity: geom.imageType === 0,
    screenDistCm: geom.screenDistCm,
    screenStatus: geom.screenStatus,
    screenSharp: geom.screenStatus === 'real-sharp',
  };
}

export const opticsComboEngine: SimulationEngine<OpticsComboParams, OpticsComboState> = {
  createInitialState(params) {
    return evaluateOptics(0, params);
  },

  step(state, params, dt): StepResult<OpticsComboState> {
    if (dt <= 0) return { nextState: evaluateOptics(state.t, params), events: [] };
    return {
      nextState: evaluateOptics(state.t + dt, params),
      events: [],
    };
  },

  computeObservables(state, params) {
    if (params.mode !== 'thin-lens-formula') {
      return {
        criticalAngleDeg: state.criticalAngleDeg,
        escapeRadiusM: state.escapeRadiusM,
        escapeAreaM2: state.escapeAreaM2,
        apparentDepthM: state.apparentDepthM,
      };
    }

    const base: Record<string, number> = {
      imageType: state.imageType,
      imageAtInfinity: state.imageAtInfinity ? 1 : 0,
      screenDistCm: state.screenDistCm,
      screenSharp: state.screenSharp ? 1 : 0,
    };
    if (
      state.imageType !== 0 &&
      state.imageDistCm !== null &&
      state.magnification !== null &&
      state.signedMagnification !== null
    ) {
      base.imageDistCm = state.imageDistCm;
      base.magnification = state.magnification;
      base.signedMagnification = state.signedMagnification;
    }
    return base;
  },

  checkInvariants(state, _initial, params): InvariantReport[] {
    if (params.mode !== 'thin-lens-formula') {
      const sinErr = Math.abs(Math.sin((state.criticalAngleDeg * Math.PI) / 180) - 1 / Math.max(1.05, params.refractiveIndexN));
      return [
        {
          name: '全反射临界角定律 sinC = 1/n',
          measuredError: sinErr,
          tolerance: 1e-6,
          passed: sinErr < 1e-6,
          unit: '',
        },
      ];
    }

    const f = Math.max(5, params.focalLengthCm);
    const u = Math.max(2, params.objectDistCm);
    if (state.imageType === 0 || state.imageDistCm === null || state.signedMagnification === null) {
      const focusErr = Math.abs(u - f);
      return [
        {
          name: '焦平面平行出射判据 |u − f| ≤ ε_f（无有限像）',
          measuredError: focusErr,
          tolerance: THIN_LENS_FOCUS_EPS_CM,
          passed: focusErr <= THIN_LENS_FOCUS_EPS_CM && state.imageAtInfinity,
          unit: 'cm',
        },
      ];
    }

    const gaussErr = Math.abs(1 / u + 1 / state.imageDistCm - 1 / f);
    const magErr = Math.abs(state.signedMagnification + state.imageDistCm / u);
    return [
      {
        name: '高斯薄透镜成像公式 1/u + 1/v = 1/f',
        measuredError: gaussErr,
        tolerance: 1e-8,
        passed: gaussErr < 1e-8,
        unit: 'cm⁻¹',
      },
      {
        name: '带符号放大率公式 M = −v/u',
        measuredError: magErr,
        tolerance: 1e-10,
        passed: magErr < 1e-10,
        unit: '',
      },
    ];
  },
};
