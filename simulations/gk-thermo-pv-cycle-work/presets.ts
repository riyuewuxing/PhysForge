import type { PresetSpec } from '@physforge/sim-sdk';
import type { ThermoPvCycleParams } from './engine.js';

export const thermoPvCyclePresets: readonly PresetSpec<ThermoPvCycleParams>[] = [
  {
    id: 'rect-cw-heat-engine',
    name: '1. 矩形顺时针热机循环（等压+等容，净对外做正功吸热）',
    description: '高考高频经典题：A→B 等压膨胀吸热做正功，B→C 等容降温放热，C→D 等压压缩外界做功，D→A 等容升温吸热；整循环净功等于矩形面积！',
    params: {
      shape: 'rect-pv',
      pA_atm: 1.0,
      vA_L: 2.0,
      pRatio: 2.5,
      vRatio: 2.5,
      moles: 1.0,
      direction: 'cw',
    },
  },
  {
    id: 'rect-ccw-refrigerator',
    name: '2. 矩形逆时针制冷循环（净功 < 0，整循环净放热）',
    description: '将循环方向反转为逆时针，P-V 图闭合面积不变但符号取负，表示外界对气体净做正功，气体整循环净放热。',
    params: {
      shape: 'rect-pv',
      pA_atm: 1.0,
      vA_L: 2.0,
      pRatio: 2.5,
      vRatio: 2.5,
      moles: 1.0,
      direction: 'ccw',
    },
  },
  {
    id: 'triangle-diagonal-max-t',
    name: '3. 三角形斜线循环（A→B 温度先升后降的经典陷阱！）',
    description: '全国卷压轴易错点：沿斜直线从高 P 低 V 变到低 P 高 V，中间点 PV 乘积先增大后减小，温度并非单调变化！',
    params: {
      shape: 'triangle-pv',
      pA_atm: 1.0,
      vA_L: 2.0,
      pRatio: 3.0,
      vRatio: 3.0,
      moles: 1.0,
      direction: 'cw',
    },
  },
  {
    id: 'high-compression-cycle',
    name: '4. 高压大膨胀比循环（同步对照 P-V 与 P-T 映射图）',
    description: '拉大压强比与体积比，同屏观察 P-V 图中的等容竖线如何映射为 P-T 图中过原点的倾斜射线！',
    params: {
      shape: 'rect-pv',
      pA_atm: 1.2,
      vA_L: 1.5,
      pRatio: 3.0,
      vRatio: 3.0,
      moles: 1.2,
      direction: 'cw',
    },
  },
];
