import type { PresetSpec } from '@physforge/sim-sdk';
import type { BoyleGasParams } from './engine.js';

export const boyleGasPresets: readonly PresetSpec<BoyleGasParams>[] = [
  {
    id: 'room-temp-isothermal',
    name: '1. 标准室温等温压缩（T = 300 K，P-1/V 严格过原点）',
    description: '1.2 mmol 理想气体在 300 K 下体积为 30 mL（压强 ≈ 99.8 kPa），向右推拉活塞对比 P-V 双曲线与 P-1/V 过原点直线。',
    params: {
      gasVolumeMl: 30,
      temperatureK: 300,
      molesMilli: 1.2,
      compareHotCurve: false,
      showSamplePoints: false,
    },
  },
  {
    id: 'two-temperature-isotherms',
    name: '2. 高低两温度等温线对照（T₂ > T₁ 离原点更远）',
    description: '开启高温对照线（T + 80 K）：同一体积下高温压强更大，故在 P-V 图中高温等温线更远离坐标原点，P-1/V 斜率更大。',
    params: {
      gasVolumeMl: 30,
      temperatureK: 280,
      molesMilli: 1.2,
      compareHotCurve: true,
      showSamplePoints: false,
    },
  },
  {
    id: 'isothermal-expansion-half-p',
    name: '3. 等温膨胀降压（V 翻倍至 60 mL → P 精确减半）',
    description: '将注射器体积拉大至 60 mL（30 mL 的 2 倍），等温条件下压强精确降至约 49.9 kPa（原压强的一半）。',
    params: {
      gasVolumeMl: 60,
      temperatureK: 300,
      molesMilli: 1.2,
      compareHotCurve: false,
      showSamplePoints: false,
    },
  },
  {
    id: 'syringe-six-point-sampling',
    name: '4. 注射器慢推验证采样（自动记录 6 组实验点）',
    description: '在 P-V 与 P-1/V 图像上叠加 15–50 mL 区间 6 组慢推等温采样数据点，验证数据点严格落在过原点的直线上。',
    params: {
      gasVolumeMl: 20,
      temperatureK: 300,
      molesMilli: 1.2,
      compareHotCurve: false,
      showSamplePoints: true,
    },
  },
];
