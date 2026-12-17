import type { PresetSpec } from '@physforge/sim-sdk';
import type { SpringOscillatorParams } from './engine.js';

export const springOscillatorPresets: readonly PresetSpec<SpringOscillatorParams>[] = [
  {
    id: 'standard-shm',
    name: '1. 标准简谐运动（m = 1 kg, k = 16 N/m, T = π/2）',
    description: '振子从右侧最大位移 A = 0.60 m 释放，ω = 4 rad/s，周期 T ≈ 1.571 s，直观观察 x、v、a 与能量周期转化。',
    params: {
      massKg: 1.0,
      springK: 16,
      amplitudeM: 0.6,
      phaseDeg: 0,
      showPhaseCircle: true,
    },
  },
  {
    id: 'isochronism-double-amplitude',
    name: '2. 等时性验证（振幅翻倍至 1.20 m，周期 T 不变）',
    description: '保持 m = 1 kg 与 k = 16 N/m 不变、振幅翻倍，能量变为 4 倍、最大速度翻倍，但周期 T 仍严格等于 1.571 s！',
    params: {
      massKg: 1.0,
      springK: 16,
      amplitudeM: 1.2,
      phaseDeg: 0,
      showPhaseCircle: true,
    },
  },
  {
    id: 'heavy-mass-period',
    name: '3. 增大振子质量（m = 4 kg，周期按 √m 翻倍）',
    description: '质量增至 4 倍（m = 4.0 kg），周期 T = 2π√(m/k) 精确增大为原来的 2 倍（T = π ≈ 3.142 s）。',
    params: {
      massKg: 4.0,
      springK: 16,
      amplitudeM: 0.8,
      phaseDeg: 0,
      showPhaseCircle: true,
    },
  },
  {
    id: 'extreme-vs-equilibrium',
    name: '4. 平衡位置与端点极值对照（φ₀ = 90° 过平衡点出发）',
    description: '从平衡位置 x = 0 出发，此时回复力与加速度为零，但速度与动能达最大值；到端点时恰好相反。',
    params: {
      massKg: 1.0,
      springK: 16,
      amplitudeM: 0.8,
      phaseDeg: 90,
      showPhaseCircle: true,
    },
  },
];
