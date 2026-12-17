import type { PresetSpec } from '@physforge/sim-sdk';
import type { OerstedFluxParams } from './engine.js';

export const oerstedFluxPresets: readonly PresetSpec<OerstedFluxParams>[] = [
  {
    id: 'oersted-north-current',
    name: '1. 奥斯特实验：南北直导线通电使小磁针偏转',
    description: '长直导线沿南北方向架设在小磁针正上方，通入 +6 A 电流后产生水平横向磁场，小磁针与地磁场合成后明显偏转。',
    params: {
      mode: 'oersted',
      currentA: 6,
      wireDistCm: 4,
      bFieldT: 0.6,
      coilAreaM2: 0.25,
      coilAngleDeg: 0,
      omegaRadS: 0,
    },
  },
  {
    id: 'oersted-reverse-current',
    name: '2. 反向通电对比（安培定则决定磁场反向）',
    description: '将导线电流反向为 -6 A，按安培定则周围同心磁感线反向，小磁针立即向相反一侧偏转相同角度。',
    params: {
      mode: 'oersted',
      currentA: -6,
      wireDistCm: 4,
      bFieldT: 0.6,
      coilAreaM2: 0.25,
      coilAngleDeg: 0,
      omegaRadS: 0,
    },
  },
  {
    id: 'flux-rotation',
    name: '3. 匀强磁场中线圈转动（Φ = BS cosα 周期变化）',
    description: '线圈在 B = 0.8 T 磁场中匀速转动，直观观察垂直磁场时 Φ 最大、平行磁场时 Φ = 0、翻转 180° 时磁通量反号且 |ΔΦ| = 2BS！',
    params: {
      mode: 'flux',
      currentA: 6,
      wireDistCm: 4,
      bFieldT: 0.8,
      coilAreaM2: 0.25,
      coilAngleDeg: 0,
      omegaRadS: 1.2,
    },
  },
  {
    id: 'flux-180-flip',
    name: '4. 易错点专攻：线圈翻转 180°（|ΔΦ| = 2BS ≠ 0）',
    description: '手动停在 α = 180° 反穿状态，尽管磁通量大小仍是 BS，但穿过方向由正变负，ΔΦ = −BS − BS = −2BS。',
    params: {
      mode: 'flux',
      currentA: 6,
      wireDistCm: 4,
      bFieldT: 0.8,
      coilAreaM2: 0.25,
      coilAngleDeg: 180,
      omegaRadS: 0,
    },
  },
];
