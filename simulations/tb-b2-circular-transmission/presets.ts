import type { PresetSpec } from '@physforge/sim-sdk';
import type { CircularTransmissionParams } from './engine.js';

export const circularTransmissionPresets: readonly PresetSpec<CircularTransmissionParams>[] = [
  {
    id: 'belt-2-to-1',
    name: '1. 皮带传动（r_A : r_B = 2:1 · 小轮角速度翻倍）',
    description: '皮带不打滑时，A、B 两轮边缘线速度严格相等（v_A = v_B），因此角速度与半径成反比（ω_B = 2ω_A），小轮转得更快。',
    params: {
      mode: 'belt',
      radiusA: 1.2,
      radiusB: 0.6,
      omegaA: 2.0,
    },
  },
  {
    id: 'gear-reverse',
    name: '2. 齿轮啮合传动（转向相反 · 边缘线速度相等）',
    description: '两齿轮外啮合接触点线速度大小相等（v_A = v_B）但转动方向相反，齿数比等于半径比，转速反比于半径。',
    params: {
      mode: 'gear',
      radiusA: 1.2,
      radiusB: 0.8,
      omegaA: 2.0,
    },
  },
  {
    id: 'coaxial-same-omega',
    name: '3. 同轴双轮（角速度相等 · v 与 a_n 正比于半径）',
    description: 'A、B 固定在同一转轴上，角速度 ω_A = ω_B、周期 T_A = T_B 严格相等，外缘线速度 v = ωr 与向心加速度 a_n = ω²r 与半径成正比。',
    params: {
      mode: 'coaxial',
      radiusA: 1.4,
      radiusB: 0.7,
      omegaA: 2.5,
    },
  },
  {
    id: 'bicycle-chain-ratio',
    name: '4. 自行车牙盘带飞轮高转速比（r_A : r_B = 3:1）',
    description: '模拟自行车前大牙盘（r_A = 1.5）通过链条带动后小飞轮（r_B = 0.5），后轮飞轮角速度与向心加速度均增至牙盘 3 倍！',
    params: {
      mode: 'belt',
      radiusA: 1.5,
      radiusB: 0.5,
      omegaA: 2.0,
    },
  },
];
