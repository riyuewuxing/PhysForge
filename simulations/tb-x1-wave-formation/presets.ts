import type { PresetSpec } from '@physforge/sim-sdk';
import type { WaveFormationParams } from './engine.js';

export const waveFormationPresets: readonly PresetSpec<WaveFormationParams>[] = [
  {
    id: 'rightward-causal-startup',
    name: '1. 向右传播横波初生（带动作用与波前推进）',
    description: '波源 x=0 从 t=0 开始简谐振动，依次带动右侧相邻质点滞后起振；波前未到达的质点严格静止在平衡位置，且所有质点绝不随波迁移！',
    params: {
      wavelengthM: 2.0,
      periodS: 2.0,
      amplitudeM: 0.5,
      probeIndex: 6,
      direction: 'right',
      causalStartup: true,
    },
  },
  {
    id: 'yt-vs-yx-dual-compare',
    name: '2. 振动图像 y-t 与波形图 y-x 同步对比',
    description: '同屏并排对比「整条波绳在当前时刻的波形 y-x」与「追踪红点质点随时间的振动曲线 y-t」，用上下坡法判定下一瞬间质点运动方向。',
    params: {
      wavelengthM: 2.0,
      periodS: 2.0,
      amplitudeM: 0.5,
      probeIndex: 7,
      direction: 'right',
      causalStartup: false,
    },
  },
  {
    id: 'leftward-direction-flip',
    name: '3. 向左传播（同一波形上下坡速度瞬间反向）',
    description: '将波传播方向切换为向左：对比同一波峰坡面位置，质点下一瞬间振动速度箭头的方向立即反转！',
    params: {
      wavelengthM: 2.0,
      periodS: 2.0,
      amplitudeM: 0.5,
      probeIndex: 7,
      direction: 'left',
      causalStartup: false,
    },
  },
  {
    id: 'doubled-wavelength',
    name: '4. 波长翻倍（λ = 4.0 m，波速 v = λ/T 同步翻倍）',
    description: '保持周期 T = 2.0 s 不变、将波长翻倍至 4.0 m，波形明显拉长，波速 v 由 1.0 m/s 翻倍为 2.0 m/s。',
    params: {
      wavelengthM: 4.0,
      periodS: 2.0,
      amplitudeM: 0.55,
      probeIndex: 8,
      direction: 'right',
      causalStartup: false,
    },
  },
];
