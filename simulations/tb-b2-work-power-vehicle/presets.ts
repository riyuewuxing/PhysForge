import type { PresetSpec } from '@physforge/sim-sdk';
import type { WorkPowerVehicleParams } from './engine.js';

export const workPowerVehiclePresets: readonly PresetSpec<WorkPowerVehicleParams>[] = [
  {
    id: 'const-power-launch',
    name: '1. 恒定功率启动（加速度不断减小的变加速至 v_m）',
    description: '机车以额定功率 80 kW 启动，随速度增大牵引力 F = P/v 不断减小，加速度逐渐趋零直至 F = f 达到最大速度 v_m = 40 m/s。',
    params: {
      mode: 'const-power',
      ratedPowerKw: 80,
      massKg: 2000,
      dragForceN: 2000,
      initAccel: 1.0,
    },
  },
  {
    id: 'const-accel-two-stage',
    name: '2. 恒定加速度启动（先匀加速至 v₁ 达额功，再变加速）',
    description: '机车以 a₀ = 1.0 m/s² 匀加速启动（F = 4000 N 恒定），在 t₁ = 20 s、v₁ = 20 m/s 时达到额定功率，随后转入恒功率变加速直至 v_m = 40 m/s！',
    params: {
      mode: 'const-accel',
      ratedPowerKw: 80,
      massKg: 2000,
      dragForceN: 2000,
      initAccel: 1.0,
    },
  },
  {
    id: 'high-drag-vm',
    name: '3. 增大阻力 f（最大速度 v_m = P/f 明显下降）',
    description: '阻力增倍至 4000 N（如上坡或泥泞路面），额定功率 80 kW 对应的极速减半为 v_m = 20 m/s，而 v₁ 也相应降低。',
    params: {
      mode: 'const-accel',
      ratedPowerKw: 80,
      massKg: 2000,
      dragForceN: 4000,
      initAccel: 1.0,
    },
  },
  {
    id: 'high-power-boost',
    name: '4. 增大额定功率（高功率快速加速对比）',
    description: '提高额定功率至 140 kW，最大速度跃升至 70 m/s，清晰体会功率 P = Fv 决定机车“冲刺上限”与加速快慢。',
    params: {
      mode: 'const-power',
      ratedPowerKw: 140,
      massKg: 2000,
      dragForceN: 2000,
      initAccel: 1.5,
    },
  },
];
