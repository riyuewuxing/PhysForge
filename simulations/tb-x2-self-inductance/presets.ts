import type { PresetSpec } from '@physforge/sim-sdk';
import type { SelfInductanceParams } from './engine.js';

export const selfInductancePresets: readonly PresetSpec<SelfInductanceParams>[] = [
  {
    id: 'power-on-lag',
    name: '1. 通电自感（A₂ 立刻亮，串联电感的 A₁ 慢慢亮）',
    description: '闭合开关瞬间，纯电阻支路 A₂ 立即达到稳定亮度，而电感支路 A₁ 因自感电动势阻碍电流增大而按指数曲线缓慢变亮。',
    params: {
      mode: 'power-on',
      emfV: 6,
      inductanceH: 2.5,
      coilROhm: 5,
      bulbROhm: 10,
      switchOffTimeS: 1.0,
    },
  },
  {
    id: 'power-off-flash',
    name: '2. 断电自感强烈闪亮（R_L < R_A ⇒ I_L > I_A）',
    description: '高二核心必考实验！R_L = 4 Ω 远小于灯泡 R_A = 16 Ω，稳态时 I_L = 4 I_A；断开开关瞬间电流反向冲过灯泡，亮度瞬间暴增 16 倍（闪亮后渐灭）！',
    params: {
      mode: 'power-off',
      emfV: 6,
      inductanceH: 2.4,
      coilROhm: 4,
      bulbROhm: 16,
      switchOffTimeS: 0.8,
    },
  },
  {
    id: 'power-off-no-flash',
    name: '3. 断电自感不闪亮对照（R_L ≥ R_A ⇒ I_L ≤ I_A）',
    description: '破解误区“断电自感一定会闪亮”：当线圈直流电阻 R_L = 20 Ω 大于灯泡 R_A = 10 Ω 时，稳态 I_L < I_A，断电瞬间电流反向但幅值更小，灯泡直接逐渐熄灭！',
    params: {
      mode: 'power-off',
      emfV: 6,
      inductanceH: 2.4,
      coilROhm: 20,
      bulbROhm: 10,
      switchOffTimeS: 0.8,
    },
  },
  {
    id: 'large-inductance-slow-decay',
    name: '4. 增大电感 L（时间常数 τ 变大，闪亮熄灭更缓慢）',
    description: '将电感系数增至 4.0 H，直观观察时间常数 τ = L/(R_L + R_A) 变大后电流缓慢衰减的尾巴。',
    params: {
      mode: 'power-off',
      emfV: 6,
      inductanceH: 4.0,
      coilROhm: 5,
      bulbROhm: 15,
      switchOffTimeS: 0.8,
    },
  },
];
