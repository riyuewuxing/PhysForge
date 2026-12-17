import type { PresetSpec } from '@physforge/sim-sdk';
import type { ClosedCircuitParams } from './engine.js';

export const closedCircuitPresets: readonly PresetSpec<ClosedCircuitParams>[] = [
  {
    id: 'max-output-power',
    name: '1. 最大输出功率匹配点（R = r，效率恰为 50%）',
    description: 'E = 6 V、r = 2 Ω、R = 2 Ω 时电源输出功率达到极值 P_max = E²/(4r) = 4.5 W，而此时电源效率 η = 50%，并非最高效率！',
    params: {
      emfV: 6,
      internalROhm: 2,
      loadROhm: 2,
      autoSweep: false,
    },
  },
  {
    id: 'high-efficiency-load',
    name: '2. 增大外电阻 R（路端电压升、效率升、输出功率降）',
    description: '将 R 增至 10 Ω，路端电压升至 5.0 V、电源效率达 83.3%，但输出功率反而低于 R = r 时的最大输出功率。',
    params: {
      emfV: 6,
      internalROhm: 2,
      loadROhm: 10,
      autoSweep: false,
    },
  },
  {
    id: 'short-circuit-limit',
    name: '3. 近似短路工况（R → 0，U → 0，I → E/r）',
    description: '外电阻降至 0.1 Ω 时，路端电压几乎归零，电流逼近短路电流 I_短 = 3 A，绝大部分功率消耗在电源内阻上。',
    params: {
      emfV: 6,
      internalROhm: 2,
      loadROhm: 0.1,
      autoSweep: false,
    },
  },
  {
    id: 'auto-sweep-ui-curve',
    name: '4. 自动滑片扫频（动态描摹 U-I 直线与 P_出-R 峰）',
    description: '滑动变阻器滑片自动往复扫过 R ∈ [0.05, 18] Ω，同屏动态跟踪 U-I 直线工作点与 P_出-R 曲线极值跃迁。',
    params: {
      emfV: 6,
      internalROhm: 2,
      loadROhm: 2,
      autoSweep: true,
    },
  },
];
