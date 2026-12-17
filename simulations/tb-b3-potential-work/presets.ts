import type { PresetSpec } from '@physforge/sim-sdk';
import type { PotentialWorkParams } from './engine.js';

export const potentialWorkPresets: readonly PresetSpec<PotentialWorkParams>[] = [
  {
    id: 'uniform-curved-path',
    name: '1. 匀强电场绕行路径（做功与路径无关）',
    description: '正电荷 q = +4 μC 在 E = 500 V/m 匀强电场中沿大幅弯曲路径从 A 到 B，对比路径积分与 qEd，严格验证静电场力做功只与初末位置有关。',
    params: {
      mode: 'uniform-field',
      fieldStrength: 500,
      testChargeMicroC: 4,
      endX: 1.4,
      endY: 0.4,
      pathDetourM: 1.0,
    },
  },
  {
    id: 'uniform-equipotential',
    name: '2. 沿等势面垂直场强移动（W_AB = 0）',
    description: '令 B 与 A 横坐标相同（同处一条竖直等势线），无论中间怎么来回弯曲绕行，静电场力总功严格为零、电势能不变。',
    params: {
      mode: 'uniform-field',
      fieldStrength: 500,
      testChargeMicroC: 4,
      endX: -1.6,
      endY: 1.1,
      pathDetourM: 0.9,
    },
  },
  {
    id: 'negative-charge-ep',
    name: '3. 负电荷顺电场线移动（电势降但电势能升）',
    description: '高二核心易错点：负电荷沿电场线方向移动时电势 φ 降低，但电场力做负功，电势能 E_p = qφ 反而增大！',
    params: {
      mode: 'uniform-field',
      fieldStrength: 500,
      testChargeMicroC: -4,
      endX: 1.2,
      endY: 0.0,
      pathDetourM: 0.4,
    },
  },
  {
    id: 'point-charge-equipotential',
    name: '4. 点电荷同心圆等势面（内密外疏）',
    description: '源电荷周围等差等势面呈同心圆分布且近密远疏，演示电荷跨同心圆等势面移动时电势差 U_AB 与做功变化。',
    params: {
      mode: 'point-charge',
      fieldStrength: 800,
      testChargeMicroC: 3,
      endX: 1.0,
      endY: 0.7,
      pathDetourM: 0.75,
    },
  },
];
