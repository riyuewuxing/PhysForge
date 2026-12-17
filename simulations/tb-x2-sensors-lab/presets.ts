import type { PresetSpec } from '@physforge/sim-sdk';
import type { SensorsLabParams } from './engine.js';

export const sensorsLabPresets: readonly PresetSpec<SensorsLabParams>[] = [
  {
    id: 'photo-streetlamp-night',
    name: '1. 光控自动路灯：天黑自动亮灯（光敏电阻）',
    description: '光照降至 15%（傍晚天黑），光敏电阻 R_G 阻值飙升，分压 U_out 超过 3.0 V 阈值自动触发继电器点亮路灯！',
    params: {
      mode: 'photoresistor',
      stimulus: 15,
      supplyV: 6,
      refKOhm: 8,
      thresholdV: 3.0,
      autoCycle: false,
    },
  },
  {
    id: 'photo-streetlamp-day',
    name: '2. 光控自动路灯：白天自动熄灭（灵敏度调节）',
    description: '白天强光照射（光照 75%）使光敏电阻 R_G 大幅减小，分压低于阈值自动灭灯；调大 R_ref 可让路灯在更暗时才亮。',
    params: {
      mode: 'photoresistor',
      stimulus: 75,
      supplyV: 6,
      refKOhm: 8,
      thresholdV: 3.0,
      autoCycle: false,
    },
  },
  {
    id: 'thermistor-fire-alarm',
    name: '3. 温控火警报警器（NTC 热敏电阻高温触发）',
    description: '温度升至 72°C 时，负温度系数热敏电阻 R_T 急剧减小，串联定值电阻 R_ref 两端分压升高越过阈值，立刻拉响火警警报。',
    params: {
      mode: 'thermistor',
      stimulus: 72,
      supplyV: 6,
      refKOhm: 4,
      thresholdV: 3.5,
      autoCycle: false,
    },
  },
  {
    id: 'hall-magnetic-switch',
    name: '4. 霍尔元件磁控门禁（非电学量 B → 线性电压 U_H）',
    description: '将磁铁靠近霍尔元件（B = 65 mT），霍尔电压 U_H 与磁感应强度呈严格线性关系，越过阈值触发自动控制开关。',
    params: {
      mode: 'hall',
      stimulus: 65,
      supplyV: 6,
      refKOhm: 5,
      thresholdV: 3.0,
      autoCycle: false,
    },
  },
];
