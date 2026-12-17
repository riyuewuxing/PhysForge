import type { PresetSpec } from '@physforge/sim-sdk';
import type { ForceCompositionParams } from './engine.js';

export const forceCompositionPresets: readonly PresetSpec<ForceCompositionParams>[] = [
  {
    id: 'parallelogram-60',
    name: '1. 两分力夹角 60° 平行四边形合成',
    description: '两分力 F₁ = 10 N、F₂ = 10 N 夹角 60° 共同作用于节点 O，以两分力为邻边作平行四边形，对角线合力 F = 10√3 ≈ 17.32 N。',
    params: {
      mode: 'composition',
      f1N: 10,
      f2N: 10,
      angleDeg: 60,
      inclineDeg: 30,
      massKg: 4,
    },
  },
  {
    id: 'equal-forces-120',
    name: '2. 等大分力夹角 120°（合力大小等于分力）',
    description: '当两等大分力夹角恰好为 120° 时，平行四边形与对角线构成两个等边三角形，合力大小恰好等于分力 F = F₁ = F₂。',
    params: {
      mode: 'composition',
      f1N: 12,
      f2N: 12,
      angleDeg: 120,
      inclineDeg: 30,
      massKg: 4,
    },
  },
  {
    id: 'obtuse-angle-150',
    name: '3. 钝角 150° 合成（合力小于分力）',
    description: '破除「合力一定比分力大」误区：两分力夹角增至 150° 时，合力降至 5.18 N，明显小于任意分力。',
    params: {
      mode: 'composition',
      f1N: 10,
      f2N: 10,
      angleDeg: 150,
      inclineDeg: 30,
      massKg: 4,
    },
  },
  {
    id: 'incline-gravity-30',
    name: '4. 斜面重力按效果正交分解（θ = 30°）',
    description: '将斜面木块的重力 mg 按「使物体下滑」与「压紧斜面」两个实际效果分解为 G₁ = mg sinθ 与 G₂ = mg cosθ。',
    params: {
      mode: 'incline-decompose',
      f1N: 10,
      f2N: 10,
      angleDeg: 60,
      inclineDeg: 30,
      massKg: 5,
    },
  },
];
