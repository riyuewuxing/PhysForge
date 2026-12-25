import type { ParamRecord, SimulationMeta, SimulationPlugin } from '@physforge/sim-sdk';

export interface V6ExperimentCatalogEntry {
  readonly meta: SimulationMeta;
}

type AnyPlugin = SimulationPlugin<ParamRecord, unknown>;

function erasePluginType<TParams extends ParamRecord, TState>(
  plugin: SimulationPlugin<TParams, TState>
): AnyPlugin {
  return plugin as unknown as AnyPlugin;
}

/**
 * V6.0 新增 7 个原生教学实验底座（5 个初中 + 2 个竞赛），
 * 补齐迁移矩阵 J01/J02/J03/J04/J09 与 C01/C09 的真实物理引擎与交互场景。
 */
export const v6ExperimentCatalogEntries: readonly V6ExperimentCatalogEntry[] = [
  {
    meta: {
      id: 'junior-lever-balance',
      title: '杠杆平衡条件与力臂探究',
      textbookRef: '人教版 八年级下册 第十二章 第1节',
      curriculumTags: ['物理观念', '科学思维', '科学探究'],
      difficulty: '基础新授',
      version: '1.0.0',
    },
  },
  {
    meta: {
      id: 'junior-pulley-system',
      title: '滑轮组省力与绳端位移关系',
      textbookRef: '人教版 八年级下册 第十二章 第2节',
      curriculumTags: ['物理观念', '科学思维', '科学探究'],
      difficulty: '基础新授',
      version: '1.0.0',
    },
  },
  {
    meta: {
      id: 'junior-buoyancy-archimedes',
      title: '阿基米德浮力与排水实验',
      textbookRef: '人教版 八年级下册 第十章 第2–3节',
      curriculumTags: ['物理观念', '科学思维', '科学探究'],
      difficulty: '基础新授',
      version: '1.0.0',
    },
  },
  {
    meta: {
      id: 'junior-liquid-pressure',
      title: '液体压强与连通器液位',
      textbookRef: '人教版 八年级下册 第九章 第2节',
      curriculumTags: ['物理观念', '科学思维', '科学探究'],
      difficulty: '基础新授',
      version: '1.0.0',
    },
  },
  {
    meta: {
      id: 'junior-plane-mirror',
      title: '平面镜成像与反射对称',
      textbookRef: '人教版 八年级上册 第四章 第2–3节',
      curriculumTags: ['物理观念', '科学思维', '科学探究'],
      difficulty: '基础新授',
      version: '1.0.0',
    },
  },
  {
    meta: {
      id: 'junior-series-parallel',
      title: '串并联电路电流与电压规律',
      textbookRef: '人教版 九年级物理 第十五章 第4–5节',
      curriculumTags: ['物理观念', '科学思维', '科学探究'],
      difficulty: '基础新授',
      version: '1.0.0',
    },
  },
  {
    meta: {
      id: 'junior-ohms-law',
      title: '欧姆定律与定值电阻 I–U 探究',
      textbookRef: '人教版 九年级物理 第十七章 第1–2节',
      curriculumTags: ['物理观念', '科学思维', '科学探究'],
      difficulty: '基础新授',
      version: '1.0.0',
    },
  },
  {
    meta: {
      id: 'comp-spring-dangle-stick',
      title: '弹簧悬挂刚性细棒耦合振动',
      textbookRef: '物理竞赛专题 · 刚体平面运动与耦合振动',
      curriculumTags: ['物理观念', '科学思维', '科学探究'],
      difficulty: '压轴专题',
      version: '1.0.0',
    },
  },
  {
    meta: {
      id: 'comp-three-body-gravity',
      title: '引力三体互相施力系统（非限制性）',
      textbookRef: '物理竞赛专题 · 天体力学与真实三体问题',
      curriculumTags: ['物理观念', '科学思维', '科学探究'],
      difficulty: '压轴专题',
      version: '1.0.0',
    },
  },
];

export const V6_EXPERIMENT_MODEL_LOADERS: Readonly<Record<string, () => Promise<AnyPlugin>>> = {
  'junior-lever-balance': async () =>
    erasePluginType((await import('./junior-lever-balance/plugin.js')).juniorLeverBalancePlugin),
  'junior-pulley-system': async () =>
    erasePluginType((await import('./junior-pulley-system/plugin.js')).juniorPulleySystemPlugin),
  'junior-buoyancy-archimedes': async () =>
    erasePluginType((await import('./junior-buoyancy-archimedes/plugin.js')).juniorBuoyancyPlugin),
  'junior-liquid-pressure': async () =>
    erasePluginType((await import('./junior-liquid-pressure/plugin.js')).juniorLiquidPressurePlugin),
  'junior-plane-mirror': async () =>
    erasePluginType((await import('./junior-plane-mirror/plugin.js')).juniorPlaneMirrorPlugin),
  'junior-series-parallel': async () =>
    erasePluginType((await import('./junior-series-parallel/plugin.js')).juniorSeriesParallelPlugin),
  'junior-ohms-law': async () =>
    erasePluginType((await import('./junior-ohms-law/plugin.js')).juniorOhmsLawPlugin),
  'comp-spring-dangle-stick': async () =>
    erasePluginType((await import('./comp-spring-dangle-stick/plugin.js')).compSpringDangleStickPlugin),
  'comp-three-body-gravity': async () =>
    erasePluginType((await import('./comp-three-body-gravity/plugin.js')).compThreeBodyGravityPlugin),
};
