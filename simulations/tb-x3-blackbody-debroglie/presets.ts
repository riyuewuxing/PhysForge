import type { PresetSpec } from '@physforge/sim-sdk';
import type { BlackbodyDebroglieParams } from './engine.js';

export const blackbodyDebrogliePresets: readonly PresetSpec<BlackbodyDebroglieParams>[] = [
  {
    id: 'solar-blackbody-5800k',
    name: '1. 太阳表面黑体谱（T = 5800 K，峰值落入可见光区）',
    description: 'T = 5800 K 时维恩峰值波长 λ_max ≈ 500 nm，恰好落入可见光蓝绿—黄绿区，对比经典瑞利-金斯曲线在紫外波段发散。',
    params: {
      mode: 'blackbody',
      tempK: 5800,
      showClassicalRayleigh: true,
      particle: 'electron',
      kineticEv: 100,
    },
  },
  {
    id: 'furnace-heating-uv-catastrophe',
    name: '2. 炉火低温对照与紫外灾难（T = 3200 K）',
    description: '降低温度至 3200 K：全波段辐射大幅减弱，且峰值明显右移至红外区（约 906 nm），解释“低温红热、高温白炽”原因。',
    params: {
      mode: 'blackbody',
      tempK: 3200,
      showClassicalRayleigh: true,
      particle: 'electron',
      kineticEv: 100,
    },
  },
  {
    id: 'electron-matter-wave',
    name: '3. 电子德布罗意波（100 eV → λ ≈ 0.123 nm 可衍射）',
    description: '100 eV 电子物质波波长约 0.123 nm，与晶体原子间距（~0.1 nm）处于同一数量级，故能发生清晰的电子衍射！',
    params: {
      mode: 'de-broglie',
      tempK: 5800,
      showClassicalRayleigh: true,
      particle: 'electron',
      kineticEv: 100,
    },
  },
  {
    id: 'macro-basketball-matter-wave',
    name: '4. 宏观篮球物质波对照（质量极大 → 波长极短不可测）',
    description: '0.6 kg 篮球动能即便只有几十电子伏（或日常 10 J），其波长也在 10⁻²⁵ ~ 10⁻³⁴ m 量级，远小于原子核，波动性完全无法显现。',
    params: {
      mode: 'de-broglie',
      tempK: 5800,
      showClassicalRayleigh: true,
      particle: 'macro-ball',
      kineticEv: 100,
    },
  },
];
