import type { PresetSpec } from '@physforge/sim-sdk';
import type { FreeFallParams } from './engine.js';

export const freeFallPresets: readonly PresetSpec<FreeFallParams>[] = [
  {
    id: 'newton-tube-vacuum',
    name: '1. 牛顿管抽真空（铁球与羽毛同步落地）',
    description: '抽真空消除空气阻力后，铁球与羽毛只受重力、加速度同为 g = 9.8 m/s²，下落过程严格同步并同时落地。',
    params: {
      mode: 'newton-tube',
      vacuumMode: true,
      dropHeightM: 20,
      v0: 20,
      gravityG: 9.8,
    },
  },
  {
    id: 'newton-tube-air',
    name: '2. 牛顿管充空气（阻力导致羽毛显著滞后）',
    description: '管内充满空气时，轻薄羽毛受空气阻力迅速趋近较低收尾速度，铁球先着地而羽毛明显滞后。',
    params: {
      mode: 'newton-tube',
      vacuumMode: false,
      dropHeightM: 20,
      v0: 20,
      gravityG: 9.8,
    },
  },
  {
    id: 'vertical-throw-sym',
    name: '3. 竖直上抛运动对称性（v₀ = 20 m/s）',
    description: '物体以 20 m/s 竖直上抛，在重力作用下先匀减速至最高点 H = v₀²/(2g) ≈ 20.4 m，再对称自由落回抛出点。',
    params: {
      mode: 'vertical-throw',
      vacuumMode: true,
      dropHeightM: 20,
      v0: 20,
      gravityG: 9.8,
    },
  },
  {
    id: 'moon-free-fall',
    name: '4. 月球表面自由落体对照（g = 1.6 m/s²）',
    description: '阿波罗宇航员月球落锤与落羽经典实验（g = 1.6 m/s²），月球无空气阻力且重力仅为地球约 1/6，下落明显变慢。',
    params: {
      mode: 'newton-tube',
      vacuumMode: true,
      dropHeightM: 20,
      v0: 20,
      gravityG: 1.6,
    },
  },
];
