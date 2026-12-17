import type { PresetSpec } from '@physforge/sim-sdk';
import type { GalileoInclineParams } from './engine.js';

export const galileoInclinePresets: readonly PresetSpec<GalileoInclineParams>[] = [
  {
    id: 'ideal-equal-height',
    name: '1. 无摩擦理想双斜面（等高回归 h = h₀）',
    description: '伽利略理想实验核心：消除摩擦后，小球从左侧 h₀ = 2.5 m 滚下，无论右侧斜面倾角多缓（β = 25°），都能精确爬升回等高 h₀。',
    params: {
      mode: 'galileo-incline',
      rightAngleDeg: 25,
      frictionMu: 0,
      releaseHeightM: 2.5,
      massRatio: 2.0,
    },
  },
  {
    id: 'horizontal-extrapolation',
    name: '2. 放平右斜面外推（β = 0° 永远匀速直线）',
    description: '将右斜面完全放平至 0° 且无摩擦，小球滑过谷底后不需要任何外力维持，永远以恒定速度匀速直线运动（牛顿第一定律）。',
    params: {
      mode: 'galileo-incline',
      rightAngleDeg: 0,
      frictionMu: 0,
      releaseHeightM: 2.5,
      massRatio: 2.0,
    },
  },
  {
    id: 'real-friction-decay',
    name: '3. 真实有摩擦阻力（高度逐次衰减）',
    description: '开启表面动摩擦因数 μ = 0.12，机械能不断转化为内能，小球在右斜面爬升到的最高点明显低于初始释放高度 h₀。',
    params: {
      mode: 'galileo-incline',
      rightAngleDeg: 30,
      frictionMu: 0.12,
      releaseHeightM: 2.5,
      massRatio: 2.0,
    },
  },
  {
    id: 'newton-third-pair',
    name: '4. 牛顿第三定律大小车对拉（质量不等 F_AB = −F_BA）',
    description: '两辆质量比为 1:3 的小车通过力传感器互相推拉：尽管加速度大小相差 3 倍，但任意瞬间的 F_AB 与 F_BA 严格等大、反向、共线、同时变化。',
    params: {
      mode: 'action-reaction',
      rightAngleDeg: 30,
      frictionMu: 0,
      releaseHeightM: 2.5,
      massRatio: 3.0,
    },
  },
];
