import type { PresetSpec } from '@physforge/sim-sdk';
import type { InclinePulleyParams } from './engine.js';

export const inclinePulleyPresets: readonly PresetSpec<InclinePulleyParams>[] = [
  {
    id: 'incline-pulley-up',
    name: '1. 斜面+定滑轮（B 牵引 A 沿斜面加速上滑）',
    description: 'm_A = 2 kg 置于 30° 粗糙斜面，悬挂 m_B = 3 kg，整体法求加速度 a，隔离 B 秒算绳子张力 T = m_B(g - a) < m_B g！',
    params: {
      mode: 'incline-pulley',
      massAKg: 2,
      massBKg: 3,
      inclineDeg: 30,
      frictionMu: 0.2,
      externalForceN: 40,
    },
  },
  {
    id: 'incline-pulley-static',
    name: '2. 斜面连接体静摩擦自锁平衡（a = 0，T = m_B g）',
    description: '当 |m_B g - m_A g sinθ| ≤ μ m_A g cosθ 时系统保持静止，此时绳子张力恰好等于悬挂物重力。',
    params: {
      mode: 'incline-pulley',
      massAKg: 3,
      massBKg: 1.5,
      inclineDeg: 30,
      frictionMu: 0.35,
      externalForceN: 40,
    },
  },
  {
    id: 'push-blocks-smooth',
    name: '3. 整体法+隔离法内力分配（光滑面 N_AB = m_B/(m_A+m_B)·F）',
    description: 'F = 40 N 推 m_A = 2 kg 与 m_B = 6 kg，内力 N_AB 严格按质量比分配为 30 N！',
    params: {
      mode: 'two-blocks-push',
      massAKg: 2,
      massBKg: 6,
      inclineDeg: 30,
      frictionMu: 0,
      externalForceN: 40,
    },
  },
  {
    id: 'push-blocks-rough-invariant',
    name: '4. 易错杀招：加粗糙摩擦 μ=0.3，内力 N_AB 仍严格为 30 N！',
    description: '高考高频陷阱题：把动摩擦因数从 0 调到 0.3，加速度变小，但两物块间相互作用弹力 N_AB = [m_B/(m_A+m_B)]F 纹丝不动！',
    params: {
      mode: 'two-blocks-push',
      massAKg: 2,
      massBKg: 6,
      inclineDeg: 30,
      frictionMu: 0.3,
      externalForceN: 40,
    },
  },
];
