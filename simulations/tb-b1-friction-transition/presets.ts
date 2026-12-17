import type { PresetSpec } from '@physforge/sim-sdk';
import type { FrictionTransitionParams } from './engine.js';

export const frictionTransitionPresets: readonly PresetSpec<FrictionTransitionParams>[] = [
  {
    id: 'ramp-transition',
    name: '1. 拉力传感器自动拉动（见证 f_max → f_k 突降峰）',
    description: '水平拉力从 0 开始按 3 N/s 均匀递增：木块先保持静止（f = F_拉），在 F_拉 突破最大静摩擦 f_max = 14.7 N 瞬间启动，摩擦力突降至 f_k = 10.3 N。',
    params: {
      driveMode: 'ramp',
      pullForceN: 10,
      rampRateNS: 3.0,
      massKg: 3.0,
      muStatic: 0.5,
      muKinetic: 0.35,
    },
  },
  {
    id: 'static-equilibrium',
    name: '2. 静摩擦平衡态（F_拉 < f_max · 静止且 f = F_拉）',
    description: '手动施加 10 N 水平拉力（小于 f_max = 14.7 N），木块纹丝不动，静摩擦力大小严格等于外拉力 10 N，而与正压力无关。',
    params: {
      driveMode: 'manual',
      pullForceN: 10,
      rampRateNS: 3.0,
      massKg: 3.0,
      muStatic: 0.5,
      muKinetic: 0.35,
    },
  },
  {
    id: 'heavy-normal-force',
    name: '3. 增大正压力（加砝码使 f_max 与 f_k 同步增大）',
    description: '木块总质量增至 6 kg（加放砝码），正压力翻倍，最大静摩擦与滑动摩擦随之成正比倍增。',
    params: {
      driveMode: 'ramp',
      pullForceN: 10,
      rampRateNS: 4.0,
      massKg: 6.0,
      muStatic: 0.5,
      muKinetic: 0.35,
    },
  },
  {
    id: 'smooth-surface',
    name: '4. 较光滑接触面对比（μ_s = 0.25, μ_k = 0.18）',
    description: '减小接触面粗糙程度，最大静摩擦峰明显降低，较小拉力即可拉动木块。',
    params: {
      driveMode: 'ramp',
      pullForceN: 10,
      rampRateNS: 3.0,
      massKg: 3.0,
      muStatic: 0.25,
      muKinetic: 0.18,
    },
  },
];
