import type { PresetSpec } from '@physforge/sim-sdk';
import type { ProjectileBasicParams } from './engine.js';

export const projectileBasicPresets: readonly PresetSpec<ProjectileBasicParams>[] = [
  {
    id: 'three-balls-sync',
    name: '1. 三球同步对比（落地瞬间 A/B/C 严格交汇）',
    description: '教材经典演示：A 球平抛、B 球同时自由落体、C 球下方水平匀速运动，全程保持 y_A ≡ y_B、x_A ≡ x_C，落地瞬间三球严格交汇。',
    params: {
      v0: 8,
      heightM: 20,
      gravityG: 9.8,
      strobeDtS: 0.2,
      showReferenceBalls: true,
    },
  },
  {
    id: 'higher-speed-range',
    name: '2. 增大初速度 v₀（落地时间不变 · 射程翻倍）',
    description: '将初速度从 8 m/s 翻倍至 16 m/s，飞行时间 t = √(2h/g) 保持 2.02 s 不变，而水平射程 x = v₀t 成正比翻倍。',
    params: {
      v0: 16,
      heightM: 20,
      gravityG: 9.8,
      strobeDtS: 0.2,
      showReferenceBalls: true,
    },
  },
  {
    id: 'higher-drop-strobe',
    name: '3. 增高抛出点（频闪 1:3:5 竖直位移比）',
    description: '抬高抛出点至 H = 35 m，清晰展示等时间间隔 Δt = 0.3 s 内水平间距严格相等、竖直下落位移逐段满足 1:3:5。',
    params: {
      v0: 10,
      heightM: 35,
      gravityG: 9.8,
      strobeDtS: 0.3,
      showReferenceBalls: true,
    },
  },
  {
    id: 'angle-double-relation',
    name: '4. 速度偏角与位移偏角关系（tanα = 2 tanθ）',
    description: '观察任意时刻速度矢量反向延长线恰好交于水平位移中点，定量验证 tanα = gt/v₀ 严格等于 2 tanθ = 2·(½gt²)/(v₀t)。',
    params: {
      v0: 10,
      heightM: 20,
      gravityG: 9.8,
      strobeDtS: 0.25,
      showReferenceBalls: false,
    },
  },
];
