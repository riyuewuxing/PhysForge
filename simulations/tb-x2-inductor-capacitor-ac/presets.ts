import type { PresetSpec } from '@physforge/sim-sdk';
import type { InductorCapacitorAcParams } from './engine.js';

export const inductorCapacitorAcPresets: readonly PresetSpec<InductorCapacitorAcParams>[] = [
  {
    id: 'dc-pass-block',
    name: '1. 直流电源对照（电感通直流、电容隔直流）',
    description: '接入 12 V 直流电源：电感支路灯泡与纯电阻对照灯一样最亮（X_L = 0），而电容支路完全熄灭（隔直流）。',
    params: {
      sourceType: 'dc',
      freqHz: 50,
      voltageV: 12,
      inductanceMh: 80,
      capacitanceUf: 80,
      bulbROhm: 20,
    },
  },
  {
    id: 'ac-low-freq',
    name: '2. 低频交流 25 Hz（电感灯亮、电容灯暗）',
    description: '频率较低时感抗 X_L 较小而容抗 X_C 较大，电感支路更容易通过低频电流，电容支路阻碍明显。',
    params: {
      sourceType: 'ac',
      freqHz: 25,
      voltageV: 12,
      inductanceMh: 80,
      capacitanceUf: 80,
      bulbROhm: 20,
    },
  },
  {
    id: 'ac-high-freq',
    name: '3. 高频交流 250 Hz（电感阻高频变暗、电容通高频变亮）',
    description: '将频率提升至 250 Hz，感抗 X_L 飙升使电感支路明显变暗，而容抗 X_C 大幅下降使电容支路灯泡接近最亮！',
    params: {
      sourceType: 'ac',
      freqHz: 250,
      voltageV: 12,
      inductanceMh: 80,
      capacitanceUf: 80,
      bulbROhm: 20,
    },
  },
  {
    id: 'ac-crossover-match',
    name: '4. 感抗容抗相等交点（X_L = X_C，两灯等亮）',
    description: '在 f ≈ 63 Hz 附近感抗与容抗数值接近，电感支路与电容支路灯泡亮度恰巧相等，右侧曲线直观呈现交叉点。',
    params: {
      sourceType: 'ac',
      freqHz: 63,
      voltageV: 12,
      inductanceMh: 80,
      capacitanceUf: 80,
      bulbROhm: 20,
    },
  },
];
