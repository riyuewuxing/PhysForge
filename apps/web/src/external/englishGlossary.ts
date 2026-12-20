import type { ExternalSourceId } from './types.js';

export interface GlossaryItem {
  readonly en: string;
  readonly zh: string;
  readonly note?: string;
}

export interface ExternalGlossary {
  readonly title: string;
  readonly items: readonly GlossaryItem[];
  readonly tips: readonly string[];
}

const FALSTAD_CIRCUIT_GLOSSARY: ExternalGlossary = {
  title: 'Falstad CircuitJS1 常用英文控件速查',
  items: [
    { en: 'Run / STOP', zh: '运行 / 暂停' },
    { en: 'Reset', zh: '重置电路状态' },
    { en: 'Circuits', zh: '内置典型电路预设', note: '按主题快速切换' },
    { en: 'Draw', zh: '添加/绘制元件', note: '导线、电阻、电容等' },
    { en: 'Add Resistor / Capacitor', zh: '添加电阻 / 电容' },
    { en: 'Add Wire', zh: '添加导线' },
    { en: 'View in Scope', zh: '在示波器中显示' },
    { en: 'View in New Scope', zh: '新建示波器通道' },
    { en: 'Edit', zh: '编辑元件参数', note: '右键元件也可打开' },
    { en: 'Duplicate / Delete', zh: '复制 / 删除元件' },
    { en: 'Simulation Speed', zh: '仿真演化倍速' },
    { en: 'Current Speed', zh: '电流点动画速度' },
    { en: 'Show Current / Voltage', zh: '显示电流动画 / 电势着色' },
    { en: 'Conventional Current', zh: '正电荷方向（传统电流）' },
    { en: 'Options', zh: '显示与配色设置' },
    { en: 'File → Export / Import', zh: '导出 / 导入电路文件' },
    { en: 'Sliders', zh: '右侧参数调节滑块' },
    { en: 'Undo / Redo', zh: '撤销 / 重做' },
  ],
  tips: [
    '右键任意元件选择「View in Scope」，即可在底部实时查看电压/电流波形。',
    '在画布上右键拖动或用「Edit」可随时修改电阻、电动势、频率与电容参数。',
  ],
};

const FALSTAD_PHYSICS_GLOSSARY: ExternalGlossary = {
  title: 'Falstad 波动 / 电磁 JS 常用控件速查',
  items: [
    { en: 'Clear Waves', zh: '清空当前波场' },
    { en: 'Setup', zh: '内置物理场景预设', note: '如单缝、双缝、多普勒' },
    { en: 'Mouse', zh: '鼠标交互模式', note: '拖动波源或画障碍物' },
    { en: 'Source Frequency', zh: '波源振动频率' },
    { en: 'Wave Speed', zh: '波速' },
    { en: 'Damping', zh: '阻尼衰减系数' },
    { en: 'Brightness', zh: '波形亮度对比' },
    { en: 'Resolution', zh: '网格计算精度' },
    { en: 'Simulation Speed', zh: '仿真时间倍速' },
    { en: 'Pause / Run', zh: '暂停 / 继续' },
    { en: '3D View / Color', zh: '3D 视角 / 颜色映射' },
    { en: 'Reset', zh: '重置初始状态' },
  ],
  tips: [
    '先在「Setup」下拉菜单切换教材对应场景（如 Double Slit 双缝干涉）。',
    '调高「Brightness」与暂停（Pause）可让学生更清晰观察波腹、波节分布。',
  ],
};

const MYPHYSICSLAB_GLOSSARY: ExternalGlossary = {
  title: 'MyPhysicsLab 通用物理控件速查',
  items: [
    { en: 'Reset / Clear', zh: '重置并清空轨迹' },
    { en: 'Play / Pause', zh: '运行 / 暂停' },
    { en: 'Step', zh: '单步积分推进' },
    { en: 'Gravity', zh: '重力加速度 g' },
    { en: 'Mass', zh: '质点 / 摆球质量 m' },
    { en: 'Length', zh: '摆长 / 杆长 L' },
    { en: 'Damping', zh: '空气/关节阻尼系数' },
    { en: 'Spring Stiffness', zh: '弹簧劲度系数 k' },
    { en: 'Rest Length', zh: '弹簧原长 L₀' },
    { en: 'Drive Amplitude', zh: '受迫驱动力振幅' },
    { en: 'Drive Frequency', zh: '受迫驱动频率' },
    { en: 'Time Graph', zh: '时间演化图像 (x-t / v-t)' },
    { en: 'Multi Graph', zh: '多变量相图 (v-x)' },
    { en: 'Show Clock', zh: '显示仿真时钟' },
    { en: 'Show Energy', zh: '显示能量柱状图' },
    { en: 'Time Rate', zh: '时间缩放倍速' },
    { en: 'Differential Equ.', zh: '微分方程求解器选项' },
    { en: 'Share', zh: '导出当前参数链接' },
  ],
  tips: [
    '勾选「Time Graph」或「Multi Graph」可一键同步观察简谐/混沌系统的相空间轨迹。',
    '拖动画面中的质点或摆球即可直接设定初始位置与初速度。',
  ],
};

export function getExternalGlossary(source: ExternalSourceId, id: string): ExternalGlossary | null {
  if (source === 'falstad') {
    if (id.includes('ripple') || id.includes('wave') || id.includes('emwave') || id.includes('quantum')) {
      return FALSTAD_PHYSICS_GLOSSARY;
    }
    return FALSTAD_CIRCUIT_GLOSSARY;
  }
  if (source === 'myphysicslab') {
    return MYPHYSICSLAB_GLOSSARY;
  }
  return null;
}
