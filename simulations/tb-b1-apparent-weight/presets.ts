import type { PresetSpec } from '@physforge/sim-sdk';
import type { ApparentWeightParams } from './engine.js';

export const apparentWeightPresets: readonly PresetSpec<ApparentWeightParams>[] = [
  {
    id: 'elevator-up-accel-hyper',
    name: '1. 电梯加速上升（超重：a 向上，N > mg）',
    description: '60 kg 乘客乘电梯以 a = +2.5 m/s² 向上启动，台秤示数增至 738 N（视重 75.3 kg），重力本身并未改变。',
    params: {
      mode: 'constant-accel',
      massKg: 60,
      gravityG: 9.8,
      accelA: 2.5,
      v0: 0,
      stageDurationS: 2.5,
      showBottle: true,
    },
  },
  {
    id: 'elevator-up-decel-hypo',
    name: '2. 电梯减速上升（失重：v 向上但 a 向下）',
    description: '破解常见误区「上升=超重」：电梯以 v₀ = +8 m/s 向上运动但以 a = −3.0 m/s² 制动，台秤示数降至 408 N（失重）。',
    params: {
      mode: 'constant-accel',
      massKg: 60,
      gravityG: 9.8,
      accelA: -3.0,
      v0: 8,
      stageDurationS: 2.5,
      showBottle: true,
    },
  },
  {
    id: 'elevator-full-trip-up',
    name: '3. 电梯上行完整三阶段（超重 → 正常 → 失重）',
    description: '真实体验一次完整坐电梯上楼：启动加速超重 → 中段匀速正常 → 临近楼层减速失重 → 平稳停靠。',
    params: {
      mode: 'full-trip',
      massKg: 60,
      gravityG: 9.8,
      accelA: 2.0,
      v0: 0,
      stageDurationS: 2.0,
      showBottle: false,
    },
  },
  {
    id: 'free-fall-weightlessness',
    name: '4. 自由落体完全失重（N = 0 · 侧孔水瓶停喷）',
    description: '缆绳剪断（a = −g），台秤示数瞬间归零；人教版教材经典侧孔矿泉水瓶水柱立刻停止喷出。',
    params: {
      mode: 'free-fall',
      massKg: 60,
      gravityG: 9.8,
      accelA: -9.8,
      v0: 0,
      stageDurationS: 2.0,
      showBottle: true,
    },
  },
  {
    id: 'elevator-down-decel-hyper',
    name: '5. 电梯减速下降（超重：v 向下但 a 向上）',
    description: '破解误区「下降=失重」：电梯以 v₀ = −8 m/s 向下运行但以 a = +3.2 m/s² 刹车，加速度向上，依然处于超重状态！',
    params: {
      mode: 'constant-accel',
      massKg: 60,
      gravityG: 9.8,
      accelA: 3.2,
      v0: -8,
      stageDurationS: 2.5,
      showBottle: true,
    },
  },
];
