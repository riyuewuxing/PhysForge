import type { PresetSpec } from '@physforge/sim-sdk';
import type { ParticleMagneticBoundaryParams } from './engine.js';

export const particleMagneticBoundaryPresets: readonly PresetSpec<ParticleMagneticBoundaryParams>[] = [
  {
    id: 'scaling-critical-tangent',
    name: '1. 缩放圆相切临界（R(1+sinθ) = d 刚好不穿右界）',
    description: '高考压轴最高频母题：速度方向固定（θ = 30°），调节速率 v 使轨道半径缩放至 R = d/(1+sinθ)，圆弧恰好与右边界相切！',
    params: {
      mode: 'scaling-circle',
      bFieldT: 1.0,
      qOverM1e6: 1.0,
      speed1e6: 1.0,
      entryAngleDeg: 30,
      boundarySizeM: 1.5,
    },
  },
  {
    id: 'scaling-pierce-right',
    name: '2. 缩放圆穿出右边界（速率加大，偏转角急剧减小）',
    description: '将入射速率提升至 1.8×10⁶ m/s，粒子半径超过临界值直接穿出右边界，运动时间显著缩短。',
    params: {
      mode: 'scaling-circle',
      bFieldT: 1.0,
      qOverM1e6: 1.0,
      speed1e6: 1.8,
      entryAngleDeg: 30,
      boundarySizeM: 1.5,
    },
  },
  {
    id: 'rotating-circle-envelope',
    name: '3. 旋转圆包络（等速率多角度发射，最大射程 = 2R）',
    description: '粒子源以恒定速率向各方向射入磁场，所有轨道圆心共圆，形成半径为 2R 的动态圆包络，直击“最大弦长=直径 2R”几何本质。',
    params: {
      mode: 'rotating-circle',
      bFieldT: 1.0,
      qOverM1e6: 1.0,
      speed1e6: 0.85,
      entryAngleDeg: 25,
      boundarySizeM: 1.6,
    },
  },
  {
    id: 'magnetic-focusing-exact',
    name: '4. 磁聚焦与磁发散完美条件（R = R_B 平行射出）',
    description: '令轨道半径 R 严格等于圆形磁场半径 R_B = 1.1 m，无论入射角 θ 为何值，所有粒子离开圆形磁场时均严格水平平行射出！',
    params: {
      mode: 'magnetic-focusing',
      bFieldT: 1.0,
      qOverM1e6: 1.0,
      speed1e6: 1.1,
      entryAngleDeg: 25,
      boundarySizeM: 1.1,
    },
  },
];
