import type { PresetSpec } from '@physforge/sim-sdk';
import type { BulletBlockParams } from './engine.js';

export const bulletBlockPresets: readonly PresetSpec<BulletBlockParams>[] = [
  {
    id: 'embed-common-speed',
    name: '1. 共速嵌入不穿出（L > L_min，动量守恒+最大生热）',
    description: 'm = 1 kg 滑块以 10 m/s 冲上 M = 3 kg 光滑地面长木板，f = 15 N 时最小板长 L_min = 2.5 m；板长 3.2 m 保证最终共速 2.5 m/s 且 Q = 37.5 J。',
    params: {
      bulletMassKg: 1.0,
      blockMassKg: 3.0,
      v0Mps: 10,
      frictionN: 15,
      blockLengthM: 3.2,
    },
  },
  {
    id: 'critical-just-not-pierce',
    name: '2. 临界板长刚好不滑落（L = L_min = 2.5 m）',
    description: '高考核心临界条件：滑块滑至木板最右端瞬间速度恰减至与木板共速，相对位移严格等于板长 L！',
    params: {
      bulletMassKg: 1.0,
      blockMassKg: 3.0,
      v0Mps: 10,
      frictionN: 15,
      blockLengthM: 2.5,
    },
  },
  {
    id: 'pierce-through',
    name: '3. 子弹穿出木块（L < L_min，穿出后各自匀速）',
    description: '木块长度减短至 1.4 m < L_min，子弹穿出瞬间速度仍大于木块，全过程系统总动量依然守恒，生热 Q = f·L。',
    params: {
      bulletMassKg: 1.0,
      blockMassKg: 3.0,
      v0Mps: 10,
      frictionN: 15,
      blockLengthM: 1.4,
    },
  },
  {
    id: 'heavy-block-high-heat',
    name: '4. 木块质量极大（M ≫ m，动能几乎全部转化为热）',
    description: '当 M = 10 kg 远大于 m = 0.5 kg 时，共速极小，摩擦生热占比 M/(m+M) 超过 95%！',
    params: {
      bulletMassKg: 0.5,
      blockMassKg: 10.0,
      v0Mps: 12,
      frictionN: 20,
      blockLengthM: 2.4,
    },
  },
];
