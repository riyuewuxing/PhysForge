import type { PresetSpec } from '@physforge/sim-sdk';
import type { EnergyConservationParams } from './engine.js';

export const energyConservationPresets: readonly PresetSpec<EnergyConservationParams>[] = [
  {
    id: 'smooth-track-conserve',
    name: '1. 光滑曲面滑行（E_k 与 E_p 严格互补 · 机械能守恒）',
    description: '光滑抛物线轨道上无摩擦阻力，小球在重力势能 E_p 与动能 E_k 之间无损来回转换，E_k + E_p 恒等于初始重力势能 mgh₀。',
    params: {
      mode: 'roller-track',
      releaseHeightM: 3.6,
      massKg: 2.0,
      frictionMu: 0,
      airDrag: 0,
    },
  },
  {
    id: 'rough-track-heat',
    name: '2. 粗糙轨道滑行（机械能减少量严格等于摩擦生热 Q）',
    description: '开启轨道动摩擦因数 μ = 0.08，小球往复高度逐次衰减，机械能减小量 ΔE_机 严格等于内能生热 Q，而总能量 E_总 依然守恒。',
    params: {
      mode: 'roller-track',
      releaseHeightM: 3.6,
      massKg: 2.0,
      frictionMu: 0.08,
      airDrag: 0,
    },
  },
  {
    id: 'drop-verify-ideal',
    name: '3. 重锤下落打点验证机械能守恒（理想无阻 ΔE_p = ΔE_k）',
    description: '人教版教材实验：重锤携带纸带自由下落，每 0.1 s 打出点迹，实测重力势能减少量 ΔE_p = mgh 与动能增加量 ΔE_k = ½mv² 严格相等。',
    params: {
      mode: 'drop-verify',
      releaseHeightM: 4.0,
      massKg: 1.5,
      frictionMu: 0,
      airDrag: 0,
    },
  },
  {
    id: 'drop-verify-drag',
    name: '4. 重锤下落真实阻力误差（实证 ΔE_p 略大于 ΔE_k）',
    description: '还原真实学生实验误差分析：存在纸带限位孔与空气阻力时，一部分势能克服阻力做功转化为内能，必然测得 ΔE_p 略大于 ΔE_k。',
    params: {
      mode: 'drop-verify',
      releaseHeightM: 4.0,
      massKg: 1.5,
      frictionMu: 0,
      airDrag: 0.06,
    },
  },
];
