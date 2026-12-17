import type { PresetSpec } from '@physforge/sim-sdk';
import type { PolarizationFiberParams } from './engine.js';

export const polarizationFiberPresets: readonly PresetSpec<PolarizationFiberParams>[] = [
  {
    id: 'polarizers-parallel',
    name: '1. 双偏振片平行（θ = 0°，I₂ = I₁ 透光最强）',
    description: '自然光先经起偏器 P₁ 变成振动方向唯一的线偏振光（光强减半 I₁ = 0.5 I₀），检偏器 P₂ 平行放置时完全透过（I₂ = I₁）。',
    params: {
      mode: 'polarization',
      analyzerAngleDeg: 0,
      coreIndexN1: 1.52,
      cladIndexN2: 1.40,
      entryAngleDeg: 18,
    },
  },
  {
    id: 'polarizers-crossed-extinction',
    name: '2. 双偏振片正交消光（θ = 90°，证实光是横波）',
    description: '转动检偏器 P₂ 至与 P₁ 垂直（θ = 90°），由马吕斯定律 I₂ = I₁ cos²90° = 0，光束完全消光，这是光为横波的决定性实验证据。',
    params: {
      mode: 'polarization',
      analyzerAngleDeg: 90,
      coreIndexN1: 1.52,
      cladIndexN2: 1.40,
      entryAngleDeg: 18,
    },
  },
  {
    id: 'optical-fiber-tir-guided',
    name: '3. 光纤全反射稳定导光（θ_i ≥ C，无损耗传输）',
    description: '光密纤芯 n₁ = 1.52 包覆光疏包层 n₂ = 1.40（临界角 C ≈ 67.1°），入纤角 α_in = 18° 时芯-包界面入射角 θ_i ≈ 78.3° > C，实现连续全反射导光。',
    params: {
      mode: 'optical-fiber',
      analyzerAngleDeg: 30,
      coreIndexN1: 1.52,
      cladIndexN2: 1.40,
      entryAngleDeg: 18,
    },
  },
  {
    id: 'optical-fiber-cladding-leak',
    name: '4. 光纤入纤角过大折射漏光（超最大受光角）',
    description: '增大入纤角至 50° 且提高包层折射率至 1.44，导致芯-包界面入射角 θ_i 小于临界角 C，光线折入包层漏光而无法远距离传导！',
    params: {
      mode: 'optical-fiber',
      analyzerAngleDeg: 30,
      coreIndexN1: 1.52,
      cladIndexN2: 1.44,
      entryAngleDeg: 50,
    },
  },
];
