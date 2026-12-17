import type { PresetSpec } from '@physforge/sim-sdk';
import type { MeterConversionParams } from './engine.js';

export const meterConversionPresets: readonly PresetSpec<MeterConversionParams>[] = [
  {
    id: 'ammeter-10ma',
    name: '1. 表头并联分流改装 10 mA 电流表',
    description: '将 I_g = 500 μA、R_g = 200 Ω 的表头并联约 10.53 Ω 小电阻改装为 10 mA 电流表，通入 6 mA 电流观察指针 60% 偏转与 95% 电流走分流支路。',
    params: {
      mode: 'ammeter',
      igMicroA: 500,
      rgOhm: 200,
      targetRange: 10,
      measuredInput: 6,
    },
  },
  {
    id: 'voltmeter-3v',
    name: '2. 表头串联分压改装 3 V 电压表',
    description: '将 I_g = 500 μA、R_g = 200 Ω 的表头串联 5800 Ω 大电阻改装为 3 V 电压表，接入 2.4 V 电压观察串联分压比例。',
    params: {
      mode: 'voltmeter',
      igMicroA: 500,
      rgOhm: 200,
      targetRange: 3,
      measuredInput: 2.4,
    },
  },
  {
    id: 'ohmmeter-midscale',
    name: '3. 欧姆表中值电阻半偏原理（R_x = R_中）',
    description: 'E = 1.5 V、I_g = 500 μA 对应中值电阻 R_中 = 3.0 kΩ；当待测电阻 R_x = 3.0 kΩ 时电流恰为满偏一半，指针稳稳指向表盘正中央。',
    params: {
      mode: 'ohmmeter',
      igMicroA: 500,
      rgOhm: 200,
      targetRange: 1.5,
      measuredInput: 3.0,
    },
  },
  {
    id: 'ohmmeter-nonlinear',
    name: '4. 欧姆表“左密右疏”非线性刻度演示',
    description: '把待测电阻调大至 12 kΩ（4 倍中值电阻），直观观察指针滑入左侧高阻密集区（仅偏转 20%），理解为何测电阻尽量使指针落于中值附近。',
    params: {
      mode: 'ohmmeter',
      igMicroA: 500,
      rgOhm: 200,
      targetRange: 1.5,
      measuredInput: 12.0,
    },
  },
];
