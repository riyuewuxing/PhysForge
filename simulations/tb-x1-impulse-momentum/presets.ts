import type { PresetSpec } from '@physforge/sim-sdk';
import type { ImpulseMomentumParams } from './engine.js';

export const impulseMomentumPresets: readonly PresetSpec<ImpulseMomentumParams>[] = [
  {
    id: 'hard-concrete-landing',
    name: '1. 水泥地硬着陆（Δt = 15 ms，冲击力极大）',
    description: '0.5 kg 物体从 2.0 m 处落到刚性水泥地，缓冲时间仅 15 ms，峰值和平均冲击力瞬间飙升，鸡蛋必碎。',
    params: {
      massKg: 0.5,
      dropHeightM: 2.0,
      impactTimeMs: 15,
      restitution: 0.0,
    },
  },
  {
    id: 'sponge-cushion-buffer',
    name: '2. 厚海绵垫缓冲（Δt = 180 ms，冲击力骤降）',
    description: '保持质量与下落高度不变，改用厚海绵垫将作用时间延长 12 倍至 180 ms；冲量 Δp 严格相等，但平均冲击力骤降逾 10 倍！',
    params: {
      massKg: 0.5,
      dropHeightM: 2.0,
      impactTimeMs: 180,
      restitution: 0.0,
    },
  },
  {
    id: 'elastic-rebound-compare',
    name: '3. 弹性反弹对照（e = 0.80，动量变化量近翻倍）',
    description: '橡胶球以恢复系数 e = 0.80 反弹，速度由 −v 变为 +0.8v，动量变化量 Δp = m(1+e)v 远大于不反弹停住情况。',
    params: {
      massKg: 0.5,
      dropHeightM: 2.0,
      impactTimeMs: 40,
      restitution: 0.8,
    },
  },
  {
    id: 'high-altitude-drop-alert',
    name: '4. 高空坠物警示（m = 1.5 kg, h = 4.5 m）',
    description: '增大下落高度与质量后触地动量急剧增加，若在硬地 20 ms 内刹停，冲击力可达近千牛，直观揭示高空抛物危害。',
    params: {
      massKg: 1.5,
      dropHeightM: 4.5,
      impactTimeMs: 20,
      restitution: 0.0,
    },
  },
];
