import type { ParamRecord, SimulationMeta, SimulationPlugin } from '@physforge/sim-sdk';

export interface GaokaoCatalogEntry {
  readonly meta: SimulationMeta;
}

type AnyPlugin = SimulationPlugin<ParamRecord, unknown>;

function erasePluginType<TParams extends ParamRecord, TState>(
  plugin: SimulationPlugin<TParams, TState>
): AnyPlugin {
  return plugin as unknown as AnyPlugin;
}

/**
 * 第二阶段：高考专题高频补缺 6 个核心模型（独立子清单，与 Batch 3 新课分支 100% 物理隔离）。
 */
export const gaokaoCatalogEntries: readonly GaokaoCatalogEntry[] = [
  {
    meta: {
      id: 'gk-mech-incline-pulley-system',
      title: '连接体动力学（斜面滑轮与整体法/隔离法内力分配）',
      textbookRef: '人教版 必修第一册 第四章 高考核心专题',
      curriculumTags: ['物理观念', '科学思维', '科学探究'],
      difficulty: '高三一轮',
      version: '1.0.0',
    },
  },
  {
    meta: {
      id: 'gk-mech-bullet-block-momentum',
      title: '子弹打木块与滑块-木板动量守恒及生热临界',
      textbookRef: '人教版 选择性必修一 第一章 高考核心专题',
      curriculumTags: ['物理观念', '科学思维', '科学探究'],
      difficulty: '压轴专题',
      version: '1.0.0',
    },
  },
  {
    meta: {
      id: 'gk-em-dynamic-circuit-bridge',
      title: '含容直流桥式电路与惠斯通电桥平衡专题',
      textbookRef: '人教版 必修第三册 第十二章 高考核心专题',
      curriculumTags: ['物理观念', '科学思维', '科学探究'],
      difficulty: '高三一轮',
      version: '1.0.0',
    },
  },
  {
    meta: {
      id: 'gk-em-particle-magnetic-boundary',
      title: '带电粒子有界磁场动态圆（缩放圆/旋转圆/磁聚焦）',
      textbookRef: '人教版 选择性必修二 第一章 高考压轴专题',
      curriculumTags: ['物理观念', '科学思维', '科学探究'],
      difficulty: '压轴专题',
      version: '1.0.0',
    },
  },
  {
    meta: {
      id: 'gk-optics-thin-lens-mirror-combo',
      title: '全反射透光圆面积、视深与高斯薄透镜成像专题',
      textbookRef: '人教版 选择性必修一 第四章 高考核心专题',
      curriculumTags: ['物理观念', '科学思维', '科学探究'],
      difficulty: '高三一轮',
      version: '1.0.0',
    },
  },
  {
    meta: {
      id: 'gk-thermo-pv-cycle-work',
      title: '理想气体 P-V / P-T 三图互译与循环做功吸放热专题',
      textbookRef: '人教版 选择性必修三 第三章 高考核心专题',
      curriculumTags: ['物理观念', '科学思维', '科学探究'],
      difficulty: '压轴专题',
      version: '1.0.0',
    },
  },
  {
    meta: {
      id: 'gk-mech-instant-cut-acceleration',
      title: '轻绳/轻杆/轻弹簧剪断瞬间加速度突变对比',
      textbookRef: '人教版 必修第一册 第四章 高考压轴专题',
      curriculumTags: ['物理观念', '科学思维', '科学探究'],
      difficulty: '压轴专题',
      version: '1.0.0',
    },
  },
  {
    meta: {
      id: 'gk-em-three-stage-combo-field',
      title: '加速电场 + 偏转电场 + 有界磁场三段拼接综合',
      textbookRef: '人教版 选择性必修二 第一章 高考理综压轴专题',
      curriculumTags: ['物理观念', '科学思维', '科学探究'],
      difficulty: '压轴专题',
      version: '1.0.0',
    },
  },
  {
    meta: {
      id: 'gk-mech-collision-spring-energy',
      title: '碰撞 + 弹簧压缩最大弹性势能与动量能量综合',
      textbookRef: '人教版 选择性必修一 第一章 高考动量压轴专题',
      curriculumTags: ['物理观念', '科学思维', '科学探究'],
      difficulty: '压轴专题',
      version: '1.0.0',
    },
  },
];

export const GAOKAO_MODEL_LOADERS: Readonly<Record<string, () => Promise<AnyPlugin>>> = {
  'gk-mech-incline-pulley-system': async () =>
    erasePluginType((await import('./gk-mech-incline-pulley-system/plugin.js')).inclinePulleyPlugin),
  'gk-mech-bullet-block-momentum': async () =>
    erasePluginType((await import('./gk-mech-bullet-block-momentum/plugin.js')).bulletBlockPlugin),
  'gk-em-dynamic-circuit-bridge': async () =>
    erasePluginType((await import('./gk-em-dynamic-circuit-bridge/plugin.js')).dynamicCircuitBridgePlugin),
  'gk-em-particle-magnetic-boundary': async () =>
    erasePluginType((await import('./gk-em-particle-magnetic-boundary/plugin.js')).particleMagneticBoundaryPlugin),
  'gk-optics-thin-lens-mirror-combo': async () =>
    erasePluginType((await import('./gk-optics-thin-lens-mirror-combo/plugin.js')).opticsComboPlugin),
  'gk-thermo-pv-cycle-work': async () =>
    erasePluginType((await import('./gk-thermo-pv-cycle-work/plugin.js')).thermoPvCyclePlugin),
  'gk-mech-instant-cut-acceleration': async () =>
    erasePluginType((await import('./gk-mech-instant-cut-acceleration/plugin.js')).instantCutAccelerationPlugin),
  'gk-em-three-stage-combo-field': async () =>
    erasePluginType((await import('./gk-em-three-stage-combo-field/plugin.js')).threeStageComboFieldPlugin),
  'gk-mech-collision-spring-energy': async () =>
    erasePluginType((await import('./gk-mech-collision-spring-energy/plugin.js')).collisionSpringEnergyPlugin),
};
