import type { PresetSpec } from '@physforge/sim-sdk';
import type { CentripetalBankingParams } from './engine.js';

export const centripetalBankingPresets: readonly PresetSpec<CentripetalBankingParams>[] = [
  {
    id: 'demo-omega-square',
    name: '1. 向心力演示器：验证 F ∝ ω²（转速 2:1 → 标尺 4:1）',
    description: '控制两球质量与转动半径相同（m = 1 kg），调节塔轮使右球角速度为左球 2 倍，标尺露出的格数比严格为 4:1，验证 F_n = mω²r。',
    params: {
      mode: 'demonstrator',
      massKg: 1.0,
      radiusM: 40,
      omegaRatio: 2.0,
      speedMps: 15,
      bankDeg: 10,
      bridgeType: 'convex',
    },
  },
  {
    id: 'train-ideal-speed',
    name: '2. 火车按设计速度平稳过弯（轮缘无侧压力）',
    description: '外轨垫高 θ = 14°、弯道半径 R = 40 m 时，当车速恰好等于设计速度 v₀ = √(gR tanθ) ≈ 9.9 m/s，重力与支持力合力恰好提供向心力，轮缘不受挤压。',
    params: {
      mode: 'train-bank',
      massKg: 2.0,
      radiusM: 40,
      omegaRatio: 2.0,
      speedMps: 10,
      bankDeg: 14,
      bridgeType: 'convex',
    },
  },
  {
    id: 'train-overspeed',
    name: '3. 火车超速过弯（外轨提供额外向内挤压力）',
    description: '车速提高至 20 m/s（远超设计速度 v₀），重力和支持力的合力不足以提供所需向心力，外轨轮缘向内挤压提供额外向心力。',
    params: {
      mode: 'train-bank',
      massKg: 2.0,
      radiusM: 40,
      omegaRatio: 2.0,
      speedMps: 20,
      bankDeg: 10,
      bridgeType: 'convex',
    },
  },
  {
    id: 'convex-bridge-liftoff',
    name: '4. 汽车过凸形拱桥临界飞离（v = √(gR) 时 N = 0）',
    description: '汽车以临界速度 v = √(9.8 × 25) ≈ 15.65 m/s 驶过凸形拱桥顶部时，重力全部充当向心力，桥面支持力 N 归零进入失重腾空状态。',
    params: {
      mode: 'bridge',
      massKg: 2.0,
      radiusM: 25,
      omegaRatio: 2.0,
      speedMps: 16,
      bankDeg: 10,
      bridgeType: 'convex',
    },
  },
];
