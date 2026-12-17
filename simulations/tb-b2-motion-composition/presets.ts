import type { PresetSpec } from '@physforge/sim-sdk';
import type { MotionCompositionParams } from './engine.js';

export const motionCompositionPresets: readonly PresetSpec<MotionCompositionParams>[] = [
  {
    id: 'wax-uniform-line',
    name: '1. 蜡块双匀速合成（斜直线轨迹）',
    description: '玻璃管水平匀速（v_x = 2.0 m/s, a_x = 0）同时蜡块竖直匀速上升（v_y = 2.0 m/s），合运动为斜向上 45° 的匀速直线运动。',
    params: {
      mode: 'wax-block',
      vx: 2.0,
      ax: 0,
      vy: 2.0,
      boatHeadingDeg: 90,
      riverWidthM: 40,
    },
  },
  {
    id: 'wax-accel-curve',
    name: '2. 玻璃管匀加速 + 蜡块匀速（合外力与初速不共线 → 抛物线）',
    description: '玻璃管水平匀加速（a_x = 1.6 m/s²），合外力方向与初速度方向不在同一直线上，蜡块轨迹向合力（右侧）弯曲成抛物线。',
    params: {
      mode: 'wax-block',
      vx: 0.5,
      ax: 1.6,
      vy: 2.5,
      boatHeadingDeg: 90,
      riverWidthM: 40,
    },
  },
  {
    id: 'river-min-time',
    name: '3. 小船最短时间渡河（船头垂直河岸 θ = 90°）',
    description: '船头正对对岸（θ = 90°），过河分速度最大等于静水速 v_b，以最短时间 t_min = d/v_b = 10 s 到达对岸，但受水流冲刷向下游偏移 30 m。',
    params: {
      mode: 'river-boat',
      vx: 3.0,
      ax: 0,
      vy: 4.0,
      boatHeadingDeg: 90,
      riverWidthM: 40,
    },
  },
  {
    id: 'river-min-dist',
    name: '4. 小船最短位移垂直渡河（船头偏上游抵消水速）',
    description: '当静水速 v_b = 5 m/s 大于水速 v_w = 2.5 m/s 时，船头偏向上游 θ = 120°（cosθ = −0.5），水平分速度恰好抵消水流，小船垂直对岸直达正对面！',
    params: {
      mode: 'river-boat',
      vx: 2.5,
      ax: 0,
      vy: 5.0,
      boatHeadingDeg: 120,
      riverWidthM: 40,
    },
  },
];
