import type { PresetSpec } from '@physforge/sim-sdk';
import type { DynamicCircuitBridgeParams } from './engine.js';

export const dynamicCircuitBridgePresets: readonly PresetSpec<DynamicCircuitBridgeParams>[] = [
  {
    id: 'bridge-exact-balance',
    name: '1. 惠斯通电桥精确平衡（R₁R₄ = R₂R₃ ⇒ U_AB = 0）',
    description: 'R₁ = 10 Ω, R₂ = 20 Ω, R₃ = 15 Ω, R₄ = 30 Ω 严格满足交叉乘积相等，A、B 等势，电容电荷为零且电桥电流为零！',
    params: {
      mode: 'wheatstone',
      emfV: 12,
      internalROhm: 1,
      r1Ohm: 10,
      r2Ohm: 20,
      r3Ohm: 15,
      r4Ohm: 30,
      capUf: 50,
    },
  },
  {
    id: 'rc-bridge-positive',
    name: '2. 含容桥式电路正向带电（φ_A > φ_B，左板正电）',
    description: '减小 R₄ 至 10 Ω，B 点电势大幅下降而 φ_A > φ_B，电容器 A 端带正电、B 端带负电。',
    params: {
      mode: 'rc-bridge',
      emfV: 12,
      internalROhm: 1,
      r1Ohm: 10,
      r2Ohm: 20,
      r3Ohm: 15,
      r4Ohm: 10,
      capUf: 50,
    },
  },
  {
    id: 'rc-bridge-polarity-flip',
    name: '3. 高考必考：调大 R₄ 使电容极性翻转（ΔQ = |Q₁| + |Q₂|）',
    description: '将 R₄ 从 10 Ω 调大至 50 Ω，φ_B 反超 φ_A，电容先放电再反向充电，流过桥路的电荷量为两次电量绝对值之和！',
    params: {
      mode: 'rc-bridge',
      emfV: 12,
      internalROhm: 1,
      r1Ohm: 10,
      r2Ohm: 20,
      r3Ohm: 15,
      r4Ohm: 50,
      capUf: 50,
    },
  },
  {
    id: 'high-internal-r-coupling',
    name: '4. 非理想大内阻电源耦合（调 R₄ 联动影响整桥路端电压）',
    description: '当电源内阻 r = 5 Ω 不可忽略时，改变右臂 R₄ 不仅改变 φ_B，还会通过路端电压 U_外 间接改变左臂 φ_A。',
    params: {
      mode: 'rc-bridge',
      emfV: 12,
      internalROhm: 5,
      r1Ohm: 10,
      r2Ohm: 20,
      r3Ohm: 15,
      r4Ohm: 45,
      capUf: 80,
    },
  },
];
