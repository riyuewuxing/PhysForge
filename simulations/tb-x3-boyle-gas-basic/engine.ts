import type { InvariantReport, SimulationEngine, StepResult } from '@physforge/sim-sdk';

export interface BoyleGasParams extends Record<string, number | boolean | string> {
  /** 注射器封闭气体体积 V (mL) */
  gasVolumeMl: number;
  /** 等温环境温度 T (K) */
  temperatureK: number;
  /** 封闭气体物质的量 n (mmol) */
  molesMilli: number;
  /** 是否叠加高温对照等温线 (T + 80 K) */
  compareHotCurve: boolean;
  /** 是否显示 6 组注射器实验采样数据点 */
  showSamplePoints: boolean;
}

export interface BoyleGasSample {
  readonly volumeMl: number;
  readonly invVolumePerL: number;
  readonly pressureKpa: number;
}

export interface BoyleGasState {
  t: number;
  /** 当前气体压强 P (kPa) */
  pressureKpa: number;
  /** 体积倒数 1/V (1/L = 1000/V_mL) */
  invVolumePerL: number;
  /** 等温常量 C = P·V = nRT (kPa·mL = 10⁻³ J) */
  pvConstantKpaMl: number;
  /** 高温对照线压强 P_hot (kPa，同体积 V 下 T_hot = T + 80 K) */
  hotPressureKpa: number;
  /** 分子平均平动动能比例指标 (T / 300) */
  thermalSpeedScale: number;
  /** 6 组等温实验标准采样点 */
  samples: readonly BoyleGasSample[];
}

const GAS_CONSTANT_R = 8.3144626; // J/(mol·K)
const SAMPLE_VOLUMES_ML = [15, 20, 25, 30, 40, 50] as const;

function evaluateBoyle(t: number, params: BoyleGasParams): BoyleGasState {
  const Vml = Math.max(5, params.gasVolumeMl);
  const T = Math.max(100, params.temperatureK);
  const nMol = Math.max(1e-4, params.molesMilli * 1e-3);

  // PV = nRT -> P(kPa) * V(mL) = (nMol * R * T) * 1000 [kPa·mL]
  const pvConstantKpaMl = nMol * GAS_CONSTANT_R * T * 1000;
  const pressureKpa = pvConstantKpaMl / Vml;
  const invVolumePerL = 1000 / Vml;

  const hotT = T + 80;
  const hotPressureKpa = (nMol * GAS_CONSTANT_R * hotT * 1000) / Vml;
  const thermalSpeedScale = Math.sqrt(T / 300);

  const samples: BoyleGasSample[] = SAMPLE_VOLUMES_ML.map((v) => ({
    volumeMl: v,
    invVolumePerL: 1000 / v,
    pressureKpa: pvConstantKpaMl / v,
  }));

  return {
    t,
    pressureKpa,
    invVolumePerL,
    pvConstantKpaMl,
    hotPressureKpa,
    thermalSpeedScale,
    samples,
  };
}

export const boyleGasEngine: SimulationEngine<BoyleGasParams, BoyleGasState> = {
  createInitialState(params) {
    return evaluateBoyle(0, params);
  },

  step(state, params, dt): StepResult<BoyleGasState> {
    if (dt <= 0) return { nextState: state, events: [] };
    return {
      nextState: evaluateBoyle(state.t + dt, params),
      events: [],
    };
  },

  computeObservables(state, params) {
    return {
      pressureKpa: state.pressureKpa,
      gasVolumeMl: params.gasVolumeMl,
      invVolumePerL: state.invVolumePerL,
      pvConstantKpaMl: state.pvConstantKpaMl,
      hotPressureKpa: state.hotPressureKpa,
    };
  },

  checkInvariants(state, _initial, params): InvariantReport[] {
    const expectedC = params.molesMilli * 1e-3 * GAS_CONSTANT_R * params.temperatureK * 1000;
    const pvErr = Math.abs(state.pressureKpa * params.gasVolumeMl - expectedC);

    // 验证 P-(1/V) 过原点线性关系：P / (1/V) === const
    const slope = state.pressureKpa / state.invVolumePerL; // kPa · L = PV (J)
    const expectedSlopeJ = params.molesMilli * 1e-3 * GAS_CONSTANT_R * params.temperatureK;
    const lineErr = Math.abs(slope - expectedSlopeJ);

    // 验证高温等温线严格高于低温线
    const hotHigher = state.hotPressureKpa > state.pressureKpa;

    return [
      {
        name: '玻意耳定律乘积守恒 P·V = nRT',
        measuredError: pvErr,
        tolerance: 1e-5,
        passed: pvErr < 1e-5,
        unit: 'kPa·mL',
      },
      {
        name: 'P − 1/V 图像过原点直线斜率一致性',
        measuredError: lineErr,
        tolerance: 1e-6,
        passed: lineErr < 1e-6,
        unit: 'J',
      },
      {
        name: '同体积下高温等温线位于低温等温线上方',
        measuredError: hotHigher ? 0 : 1,
        tolerance: 0,
        passed: hotHigher,
      },
    ];
  },
};
