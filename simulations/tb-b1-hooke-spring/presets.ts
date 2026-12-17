import type { PresetSpec } from '@physforge/sim-sdk';
import type { HookeSpringParams } from './engine.js';

export const hookeSpringPresets: readonly PresetSpec<HookeSpringParams>[] = [
  {
    id: 'single-hooke',
    name: '1. 单弹簧探究胡克定律（k = 40 N/m）',
    description: '单根弹簧悬挂 2 个 0.5 kg 钩码（mg = 9.8 N），平衡伸长量 Δx = 0.245 m，F-Δx 图像呈过原点直线。',
    params: {
      config: 'single',
      k1: 40,
      k2: 40,
      hookCount: 2,
      damping: true,
    },
  },
  {
    id: 'stiff-spring',
    name: '2. 高刚度弹簧对比（k = 80 N/m · 斜率翻倍）',
    description: '更换更硬的弹簧（k₁ = 80 N/m）悬挂相同 2 个钩码，F-Δx 直线斜率翻倍，平衡伸长量减半至 0.123 m。',
    params: {
      config: 'single',
      k1: 80,
      k2: 40,
      hookCount: 2,
      damping: true,
    },
  },
  {
    id: 'series-springs',
    name: '3. 两相同弹簧串联（等效 k_串 = k/2 · 伸长翻倍）',
    description: '两根 k = 40 N/m 弹簧首尾串联，每根均承担完整拉力 mg，总伸长量翻倍，等效劲度系数降至 20 N/m。',
    params: {
      config: 'series',
      k1: 40,
      k2: 40,
      hookCount: 2,
      damping: true,
    },
  },
  {
    id: 'parallel-springs',
    name: '4. 两相同弹簧并联（等效 k_并 = 2k · 伸长减半）',
    description: '两根 k = 40 N/m 弹簧并排悬挂同一横梁分担拉力，总伸长量减半，等效劲度系数翻倍至 80 N/m。',
    params: {
      config: 'parallel',
      k1: 40,
      k2: 40,
      hookCount: 4,
      damping: true,
    },
  },
];
