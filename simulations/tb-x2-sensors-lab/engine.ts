import type { InvariantReport, SimulationEngine, StepResult } from '@physforge/sim-sdk';

export type SensorMode = 'photoresistor' | 'thermistor' | 'hall';

export interface SensorsLabParams extends Record<string, number | boolean | string> {
  mode: SensorMode;
  /** 外部非电学激励量：光照强度 (0-100 lx标度) / 温度 (0-100 °C) / 磁感应强度 (0-100 mT) */
  stimulus: number;
  /** 控制电路供电电压 V_cc (V) */
  supplyV: number;
  /** 串联分压可调电阻 R_ref (kΩ)，用于调节触发灵敏度 */
  refKOhm: number;
  /** 斯密特触发器/继电器导通阈值电压 U_th (V) */
  thresholdV: number;
  /** 是否开启自动昼夜/冷热/磁场往复循环 */
  autoCycle: boolean;
}

export interface SensorsLabState {
  t: number;
  /** 当前有效非电学激励值 (0-100) */
  effectiveStimulus: number;
  /** 传感器等效电阻 R_sen (kΩ)（霍尔模式下为输出内阻标度 1 kΩ） */
  sensorKOhm: number;
  /** 分压采样输出电压 U_out (V) */
  outputVoltageV: number;
  /** 互补分压 U_comp = V_cc - U_out (V) */
  complementVoltageV: number;
  /** 霍尔电压 U_H (mV，仅霍尔模式有显著值) */
  hallVoltageMv: number;
  /** 执行器（路灯/报警器/门禁电磁锁）是否触发导通：1=触发，0=关闭 */
  actuatorOn: 0 | 1;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function evaluateSensor(t: number, params: SensorsLabParams): SensorsLabState {
  const vcc = Math.max(3, params.supplyV);
  const rRef = Math.max(0.5, params.refKOhm);
  const stim = params.autoCycle
    ? 50 + 48 * Math.sin(t * 0.9 - Math.PI / 2)
    : clamp(params.stimulus, 0, 100);

  let sensorKOhm = 1.0;
  let outputVoltageV = 0;
  let hallVoltageMv = 0;

  if (params.mode === 'photoresistor') {
    // 光敏电阻（半导体光导效应）：光照越强 R_G 越小；取 R_G 两端电压，天黑时 R_G 变大、U_out 升高触发路灯开启
    sensorKOhm = 0.6 + 32 * Math.exp(-0.055 * stim);
    outputVoltageV = (vcc * sensorKOhm) / (sensorKOhm + rRef);
  } else if (params.mode === 'thermistor') {
    // NTC 负温度系数热敏电阻：温度越高 R_T 越小；取定值电阻 R_ref 两端电压，高温火警时 U_out 升高触发报警
    sensorKOhm = 0.5 + 30 * Math.exp(-0.045 * stim);
    outputVoltageV = (vcc * rRef) / (sensorKOhm + rRef);
  } else {
    // 霍尔磁敏传感器：U_H = k_H * I * B 严格线性正比于磁感应强度 B，经放大器输出 U_out
    sensorKOhm = 1.0;
    hallVoltageMv = 0.18 * stim; // 0 ~ 18 mV
    outputVoltageV = clamp((stim / 100) * vcc, 0, vcc);
  }

  const complementVoltageV = vcc - outputVoltageV;
  const actuatorOn: 0 | 1 = outputVoltageV >= params.thresholdV ? 1 : 0;

  return {
    t,
    effectiveStimulus: stim,
    sensorKOhm,
    outputVoltageV,
    complementVoltageV,
    hallVoltageMv,
    actuatorOn,
  };
}

export const sensorsLabEngine: SimulationEngine<SensorsLabParams, SensorsLabState> = {
  createInitialState(params) {
    return evaluateSensor(0, params);
  },

  step(state, params, dt): StepResult<SensorsLabState> {
    if (dt <= 0) return { nextState: state, events: [] };
    return {
      nextState: evaluateSensor(state.t + dt, params),
      events: [],
    };
  },

  computeObservables(state) {
    return {
      effectiveStimulus: state.effectiveStimulus,
      sensorKOhm: state.sensorKOhm,
      outputVoltageV: state.outputVoltageV,
      hallVoltageMv: state.hallVoltageMv,
      actuatorOn: state.actuatorOn,
    };
  },

  checkInvariants(state, _initial, params): InvariantReport[] {
    const sumErr = Math.abs(state.outputVoltageV + state.complementVoltageV - params.supplyV);
    const logicOk = (state.outputVoltageV >= params.thresholdV ? 1 : 0) === state.actuatorOn;
    return [
      {
        name: '分压采样电路电压守恒 U_out + U_补 = V_cc',
        measuredError: sumErr,
        tolerance: 1e-6,
        passed: sumErr < 1e-6,
        unit: 'V',
      },
      {
        name: '阈值比较器触发逻辑自洽',
        measuredError: logicOk ? 0 : 1,
        tolerance: 0.1,
        passed: logicOk,
        unit: '',
      },
    ];
  },
};
