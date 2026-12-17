import type { PresetSpec } from '@physforge/sim-sdk';
import type { KinematicsGraphsParams } from './engine.js';

export const kinematicsGraphsPresets: readonly PresetSpec<KinematicsGraphsParams>[] = [
  {
    id: 'uniform-motion',
    name: '1. 匀速直线运动（等距点迹 · a = 0）',
    description: '小车以 v₀ = 4.0 m/s 匀速前行，纸带上相邻计数点间距 Δx 严格相等，v-t 图像呈水平直线。',
    params: {
      v0: 4.0,
      accelA: 0,
      tickIntervalS: 0.1,
      brakeStop: false,
    },
  },
  {
    id: 'start-from-rest',
    name: '2. 静止匀加速启动（逐差法 Δx = aT²）',
    description: '从静止开始以 a = 2.0 m/s² 匀加速运动，纸带点距逐渐拉大，连续相等时间位移差 Δx 恒等于 aT²。',
    params: {
      v0: 0,
      accelA: 2.0,
      tickIntervalS: 0.1,
      brakeStop: false,
    },
  },
  {
    id: 'brake-to-stop',
    name: '3. 匀减速刹车停稳（零速锁止 · 谨防“过头”）',
    description: '汽车以 v₀ = 8.0 m/s 遇险刹车（a = −2.0 m/s²），t = 4.0 s 速度归零后锁止不再倒退，位移定格在 16 m。',
    params: {
      v0: 8.0,
      accelA: -2.0,
      tickIntervalS: 0.1,
      brakeStop: true,
    },
  },
  {
    id: 'reverse-turnaround',
    name: '4. 匀减速至零后反向加速折返',
    description: '关闭刹车锁止（v₀ = 6.0 m/s, a = −2.0 m/s²），v-t 图像穿过时间轴斜率不变，位移面积正负抵消而路程持续累加。',
    params: {
      v0: 6.0,
      accelA: -2.0,
      tickIntervalS: 0.1,
      brakeStop: false,
    },
  },
];
