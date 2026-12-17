import type { PresetSpec } from '@physforge/sim-sdk';
import type { FrictionTransitionParams } from './engine.js';

export const frictionTransitionPresets: readonly PresetSpec<FrictionTransitionParams>[] = [
  {
    id: 'ramp-transition',
    name: '1. 静板拉木块（见证 f_max → f_k 突降峰）',
    description: '水平拉力从 0 开始按 3 N/s 均匀递增：木块在静止长木板上先保持静止（f = F_拉），突破最大静摩擦 f_max = 14.7 N 瞬间真实向右加速滑行，摩擦力突降至 f_k = 10.3 N。',
    params: {
      apparatusMode: 'pull-block',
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
      apparatusMode: 'pull-block',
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
      apparatusMode: 'pull-block',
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
      apparatusMode: 'pull-block',
      driveMode: 'ramp',
      pullForceN: 10,
      rampRateNS: 3.0,
      massKg: 3.0,
      muStatic: 0.25,
      muKinetic: 0.18,
    },
  },
  {
    id: 'pull-board-textbook',
    name: '5. 教材改进装置：定测力计 + 抽动长木板（读数稳态）',
    description: '人教版经典改进方案：弹簧测力计左端固定于墙桩、右端拉住木块，手向右抽出下方活动长木板；木块始终相对地面静止平衡，无论抽板快慢或变速，测力计读数始终稳定等于 f_k！',
    params: {
      apparatusMode: 'pull-board',
      driveMode: 'ramp',
      pullForceN: 18,
      rampRateNS: 3.0,
      massKg: 3.0,
      muStatic: 0.5,
      muKinetic: 0.35,
    },
  },
];
