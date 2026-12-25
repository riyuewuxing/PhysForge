import type { PresetSpec } from '@physforge/sim-sdk';
import type { NuclearFissionFusionParams } from './engine.js';

export const nuclearFissionFusionPresets: readonly PresetSpec<NuclearFissionFusionParams>[] = [
  {
    id: 'binding-energy-curve-overview',
    name: '1. 比结合能曲线全景（A=56 近似峰 / ⁵⁶Fe参考 8.79 MeV）',
    description: '连续曲线采用 SEMF β稳定谷近似（A=56 约 8.89 MeV/核子）；特定核素 ⁵⁶Fe 实验参考值为 8.79 MeV/核子。轻核聚变与重核裂变均向铁峰聚拢释能。',
    params: {
      mode: 'binding-curve',
      probeMassA: 56,
      reactionProgress: 50,
      autoPlayReaction: true,
    },
  },
  {
    id: 'u235-nuclear-fission',
    name: '2. 铀-235 裂变反应（单次释放约 200.6 MeV）',
    description: '慢中子轰击 ²³⁵₉₂U 分裂为 ¹⁴¹₅₆Ba + ⁹²₃₆Kr + 3 个中子，质量数 235+1=141+92+3、电荷数 92=56+36 严格守恒。',
    params: {
      mode: 'fission',
      probeMassA: 235,
      reactionProgress: 60,
      autoPlayReaction: true,
    },
  },
  {
    id: 'dt-nuclear-fusion',
    name: '3. 氘氚核聚变反应（平均单核子释能远超裂变）',
    description: '²₁H + ³₁H → ⁴₂He + ¹₀n 释放 17.59 MeV，平均每核子释能约 3.52 MeV，是铀裂变（0.85 MeV/核子）的 4 倍以上！',
    params: {
      mode: 'fusion',
      probeMassA: 4,
      reactionProgress: 60,
      autoPlayReaction: true,
    },
  },
  {
    id: 'mass-defect-calculator',
    name: '4. 质量亏损与核能计算（ΔE = Δm c²）',
    description: '将比结合能曲线游标置于 ²³⁸U 并对比产物的比结合能跃升，由 Δm = 0.215 u 换算 1 u = 931.5 MeV 验证质能方程。',
    params: {
      mode: 'fission',
      probeMassA: 238,
      reactionProgress: 85,
      autoPlayReaction: false,
    },
  },
];
