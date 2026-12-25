import type { PresetSpec } from '@physforge/sim-sdk';
import type { OpticsComboParams } from './engine.js';

export const opticsComboPresets: readonly PresetSpec<OpticsComboParams>[] = [
  {
    id: 'water-spot-tir',
    name: '1. 水下点光源水面透光圆面积（R = H/√(n²−1)）',
    description: '高考高频压轴计算：水（n=1.33）深 H = 1.2 m 处点光源射向水面，全反射临界角 C ≈ 48.8°，透光圆半径 R ≈ 1.36 m，同时标注视深 h_视 = H/n。',
    params: {
      mode: 'water-tir-circle',
      refractiveIndexN: 1.33,
      sourceDepthM: 1.2,
      focalLengthCm: 20,
      objectDistCm: 35,
      screenDistCm: 60,
    },
  },
  {
    id: 'glass-high-index-spot',
    name: '2. 高折射率介质对比（n = 1.60，临界角变小、透光圆缩小）',
    description: '折射率越高临界角越小，能逸出介质的圆锥角越窄，透光圆面积与 1/(n²−1) 成正比迅速缩小。',
    params: {
      mode: 'water-tir-circle',
      refractiveIndexN: 1.6,
      sourceDepthM: 1.2,
      focalLengthCm: 20,
      objectDistCm: 35,
      screenDistCm: 60,
    },
  },
  {
    id: 'lens-real-magnified',
    name: '3. 凸透镜成倒立放大实像（f < u < 2f，投影仪原理）',
    description: 'f = 20 cm，物距 u = 30 cm 时像距 v = +60 cm（放大 2 倍倒立实像，M = −2），光屏置于 60 cm 处承接清晰像。',
    params: {
      mode: 'thin-lens-formula',
      refractiveIndexN: 1.33,
      sourceDepthM: 1.2,
      focalLengthCm: 20,
      objectDistCm: 30,
      screenDistCm: 60,
    },
  },
  {
    id: 'lens-virtual-magnifier',
    name: '4. 凸透镜成正立放大虚像（u < f，放大镜原理）',
    description: '物体移至焦点以内（u = 12 cm < f = 20 cm），折射光线发散，反向延长线在同侧 v = −30 cm 处会聚成 2.5 倍正立虚像（M = +2.5，光屏不可承接）。',
    params: {
      mode: 'thin-lens-formula',
      refractiveIndexN: 1.33,
      sourceDepthM: 1.2,
      focalLengthCm: 20,
      objectDistCm: 12,
      screenDistCm: 40,
    },
  },
];
