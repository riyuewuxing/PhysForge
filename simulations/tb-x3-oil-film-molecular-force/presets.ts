import type { PresetSpec } from '@physforge/sim-sdk';
import type { OilFilmMolecularParams } from './engine.js';

export const oilFilmMolecularPresets: readonly PresetSpec<OilFilmMolecularParams>[] = [
  {
    id: 'oil-film-standard',
    name: '1. 油膜法标准实验测量（d ≈ 0.8 nm ~ 10⁻¹⁰ m）',
    description: '0.10% 油酸酒精溶液每毫升 100 滴，滴入浅盘散开后数得 125 格（125 cm²），测得分子直径 d = 0.80 nm = 8.0×10⁻¹⁰ m。',
    params: {
      mode: 'oil-film',
      concentrationPct: 0.10,
      dropsPerMl: 100,
      gridCount: 125,
      moleculeRatioR: 1.0,
    },
  },
  {
    id: 'oil-film-incomplete-spread-error',
    name: '2. 误差分析：油膜未完全散开（S 偏小 → d 测量偏大）',
    description: '若油膜未充分散开或痱子粉撒得过多，方格数减半至 65 格，导致算出的分子直径偏大近一倍（1.54 nm）！',
    params: {
      mode: 'oil-film',
      concentrationPct: 0.10,
      dropsPerMl: 100,
      gridCount: 65,
      moleculeRatioR: 1.0,
    },
  },
  {
    id: 'molecular-equilibrium-r0',
    name: '3. 分子平衡位置 r = r₀（F_合 = 0，势能 Ep 最小而非零）',
    description: '在平衡距离 r = r₀ 处斥力与引力恰好抵消（F = 0），但分子势能 Ep 处于势阱最深处（最小值 −ε），这是高二最易错概念！',
    params: {
      mode: 'molecular-force',
      concentrationPct: 0.10,
      dropsPerMl: 100,
      gridCount: 125,
      moleculeRatioR: 1.0,
    },
  },
  {
    id: 'molecular-attraction-peak',
    name: '4. 分子拉伸至引力主导区（引力先增大后衰减）',
    description: '分子间距大于 r₀ 后引力大于斥力；拖动分子向右拉开，观察引力先在 r ≈ 1.11 r₀ 达到峰值再逐渐趋零，而 Ep 单调上升。',
    params: {
      mode: 'molecular-force',
      concentrationPct: 0.10,
      dropsPerMl: 100,
      gridCount: 125,
      moleculeRatioR: 1.35,
    },
  },
];
