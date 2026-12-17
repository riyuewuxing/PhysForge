import type { PresetSpec } from '@physforge/sim-sdk';
import type { LenzLawParams } from './engine.js';

export const lenzLawPresets: readonly PresetSpec<LenzLawParams>[] = [
  {
    id: 'n-pole-approach',
    name: '1. N 极插入线圈（增反 · 来拒）',
    description: '条形磁铁 N 极向下靠近线圈，向下原磁通量增大，线圈产生向上感应磁场（上端等效 N 极）排斥磁铁靠近。',
    params: {
      polarity: 'N-down',
      motionSpeedMps: 1.4,
      coilTurns: 120,
      coilROhm: 4,
      magnetStrength: 1.5,
      autoOscillate: false,
    },
  },
  {
    id: 'n-pole-recede',
    name: '2. N 极拔出线圈（减同 · 去留）',
    description: 'N 极向上远离线圈，向下原磁通量减小，线圈产生向下感应磁场（上端等效 S 极）吸引挽留磁铁。',
    params: {
      polarity: 'N-down',
      motionSpeedMps: -1.4,
      coilTurns: 120,
      coilROhm: 4,
      magnetStrength: 1.5,
      autoOscillate: false,
    },
  },
  {
    id: 's-pole-approach',
    name: '3. S 极插入线圈（原磁场反向，依然来拒）',
    description: '将磁铁倒置为 S 极向下插入，原磁场向上且增强，线圈产生向下感应磁场（上端等效 S 极），依然排斥磁铁！',
    params: {
      polarity: 'S-down',
      motionSpeedMps: 1.4,
      coilTurns: 120,
      coilROhm: 4,
      magnetStrength: 1.5,
      autoOscillate: false,
    },
  },
  {
    id: 'auto-oscillate-lenz',
    name: '4. 自动往复插拔（灵敏电流计左右摆动）',
    description: '磁铁自动上下往复穿插线圈，同屏观察“增反减同”状态实时翻转与灵敏电流计指针左右对称偏转。',
    params: {
      polarity: 'N-down',
      motionSpeedMps: 1.2,
      coilTurns: 150,
      coilROhm: 3,
      magnetStrength: 1.8,
      autoOscillate: true,
    },
  },
];
