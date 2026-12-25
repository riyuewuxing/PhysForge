import type { PresetSpec } from '@physforge/sim-sdk';
import type { KeplerSatellitesParams } from './engine.js';

export const keplerSatellitesPresets: readonly PresetSpec<KeplerSatellitesParams>[] = [
  {
    id: 'kepler-second-law',
    name: '1. 开普勒第二定律（近日点快 vs 远日点慢 · 面积相等）',
    description: '点质量中心天体教学假设下，高偏心率椭圆轨道（a=2.0 R_E, e=0.55, r_p=0.90 R_E）中行星在近日点速率显著高于远日点，但相同约化时间 Δt* 内扫过的两块着色扇形面积 S₁ ≡ S₂ 严格相等。',
    params: {
      mode: 'kepler-area',
      eccentricity: 0.55,
      semiMajorA: 2.0,
      customOrbitR: 3.5,
    },
  },
  {
    id: 'three-orbits-race',
    name: '2. 三轨卫星同屏竞速（近地 vs 中轨 vs 地球同步卫星）',
    description: '同屏对比近地卫星（1.05 R_E，T=90.8 min）、自定义中轨卫星（3.5 R_E，v=4.23 km/s，T=9.21 h）与地球同步卫星（6.62 R_E，T=24.0 h）。图表与读数严格跟踪自定义圆轨道。',
    params: {
      mode: 'multi-satellite',
      eccentricity: 0.0,
      semiMajorA: 2.0,
      customOrbitR: 3.5,
    },
  },
  {
    id: 'first-cosmic-leo',
    name: '3. 第一宇宙速度近地环绕（7.9 km/s）',
    description: '地表 r=1.00 R_E 理论基准为 v₁=7.91 km/s、T₁=84.4 min；自定义轨道取 r=1.1 R_E 时环绕线速度约 7.54 km/s、周期约 97.4 min。',
    params: {
      mode: 'multi-satellite',
      eccentricity: 0.0,
      semiMajorA: 1.4,
      customOrbitR: 1.1,
    },
  },
  {
    id: 'kepler-third-law',
    name: '4. 开普勒第三定律（增大半长轴 a 验证 a³/T² = k）',
    description: '将椭圆半长轴增大至 a = 2.8 R_E（e=0.40, r_p=1.68 R_E），对比椭圆轨道周期 T 与半长轴的三次方比值 a³/T² 保持恒定常量。',
    params: {
      mode: 'kepler-area',
      eccentricity: 0.4,
      semiMajorA: 2.8,
      customOrbitR: 3.5,
    },
  },
];
