import type { PresetSpec } from '@physforge/sim-sdk';
import type { AmpereForceParams } from './engine.js';

export const ampereForcePresets: readonly PresetSpec<AmpereForceParams>[] = [
  {
    id: 'rail-perpendicular-right',
    name: '1. 垂直磁场通电导体棒（左手定则向右加速）',
    description: '匀强磁场垂直纸面向里，通电导体棒垂直磁场放置（θ = 90°），按左手定则受向右安培力 F = BIL 加速运动。',
    params: {
      mode: 'wire-rail',
      bFieldT: 0.6,
      currentA: 4,
      wireLengthM: 0.4,
      angleDeg: 90,
      massKg: 0.2,
      turnsN: 150,
    },
  },
  {
    id: 'rail-reverse-current',
    name: '2. 反向电流对照（左手定则安培力反向）',
    description: '保持磁场方向不变、将电流 I 反向为 −4 A，左手掌心仍迎磁感线但四指反向，安培力立即变为向左。',
    params: {
      mode: 'wire-rail',
      bFieldT: 0.6,
      currentA: -4,
      wireLengthM: 0.4,
      angleDeg: 90,
      massKg: 0.2,
      turnsN: 150,
    },
  },
  {
    id: 'rail-parallel-zero',
    name: '3. 电流平行磁场方向（θ = 0° 时安培力为零）',
    description: '将夹角 θ 调至 0°（I ∥ B），尽管有电流也有磁场，但 sin0° = 0，导体棒不受安培力保持静止。',
    params: {
      mode: 'wire-rail',
      bFieldT: 0.8,
      currentA: 5,
      wireLengthM: 0.4,
      angleDeg: 0,
      massKg: 0.2,
      turnsN: 150,
    },
  },
  {
    id: 'galvanometer-radial-b',
    name: '4. 磁电式电流表原理（辐向磁场 → 刻度均匀）',
    description: '圆柱形铁芯与极靴构成辐向均匀磁场，线圈在任意偏角处均受恒定比例磁力矩 M = NBIS = kα，因而指针偏角 α 严格正比于电流 I。',
    params: {
      mode: 'galvanometer',
      bFieldT: 0.5,
      currentA: 4,
      wireLengthM: 0.4,
      angleDeg: 90,
      massKg: 0.2,
      turnsN: 200,
    },
  },
];
