import type { ParamRecord, SimulationMeta, SimulationPlugin } from '@physforge/sim-sdk';

export interface Batch2CatalogEntry {
  readonly meta: SimulationMeta;
}

type AnyPlugin = SimulationPlugin<ParamRecord, unknown>;

function erasePluginType<TParams extends ParamRecord, TState>(
  plugin: SimulationPlugin<TParams, TState>
): AnyPlugin {
  return plugin as unknown as AnyPlugin;
}

/**
 * Batch 2（人教版 必修第三册 + 选择性必修第二册 · 电磁学同步新课 10 个模型）独立子目录。
 * 独立成文件以与反重力（氢气）的 Batch 1 力学分支保持最大程度零冲突并行。
 */
export const batch2CatalogEntries: readonly Batch2CatalogEntry[] = [
  {
    meta: {
      id: 'tb-b3-electrostatic-induction',
      title: '静电感应、验电器与静电屏蔽',
      textbookRef: '人教版 必修第三册 第九章 第1–2、4节',
      curriculumTags: ['物理观念', '科学思维', '科学探究'],
      difficulty: '基础新授',
      version: '1.0.0',
    },
  },
  {
    meta: {
      id: 'tb-b3-potential-work',
      title: '电场力做功、电势能与等势面',
      textbookRef: '人教版 必修第三册 第十章 第1–3节',
      curriculumTags: ['物理观念', '科学思维', '科学探究'],
      difficulty: '基础新授',
      version: '1.0.0',
    },
  },
  {
    meta: {
      id: 'tb-b3-meter-conversion',
      title: '表头改装电流表、电压表与欧姆表',
      textbookRef: '人教版 必修第三册 第十一章 第4节',
      curriculumTags: ['物理观念', '科学思维', '科学探究'],
      difficulty: '基础新授',
      version: '1.0.0',
    },
  },
  {
    meta: {
      id: 'tb-b3-closed-circuit-ui',
      title: '闭合电路欧姆定律与路端电压 U-I 图像',
      textbookRef: '人教版 必修第三册 第十二章 第2节',
      curriculumTags: ['物理观念', '科学思维', '科学探究'],
      difficulty: '基础新授',
      version: '1.0.0',
    },
  },
  {
    meta: {
      id: 'tb-b3-oersted-flux',
      title: '奥斯特实验、安培定则与磁通量变化',
      textbookRef: '人教版 必修第三册 第十三章 第1–3节',
      curriculumTags: ['物理观念', '科学思维', '科学探究'],
      difficulty: '基础新授',
      version: '1.0.0',
    },
  },
  // [GEMINI-BATCH2B-CATALOG-SLOT] 选必二 P24-P28 槽位
  {
    meta: {
      id: 'tb-x2-ampere-force',
      title: '安培力、左手定则与磁电式电流表原理',
      textbookRef: '人教版 选择性必修二 第一章 第1节',
      curriculumTags: ['物理观念', '科学思维', '科学探究'],
      difficulty: '基础新授',
      version: '1.0.0',
    },
  },
  {
    meta: {
      id: 'tb-x2-lenz-law',
      title: '楞次定律与“增反减同 / 来拒去留”',
      textbookRef: '人教版 选择性必修二 第二章 第1–2节',
      curriculumTags: ['物理观念', '科学思维', '科学探究'],
      difficulty: '基础新授',
      version: '1.0.0',
    },
  },
  {
    meta: {
      id: 'tb-x2-self-inductance',
      title: '通电自感与断电自感闪亮实验',
      textbookRef: '人教版 选择性必修二 第二章 第4节',
      curriculumTags: ['物理观念', '科学思维', '科学探究'],
      difficulty: '基础新授',
      version: '1.0.0',
    },
  },
  {
    meta: {
      id: 'tb-x2-inductor-capacitor-ac',
      title: '电感器与电容器对交变电流的阻碍作用',
      textbookRef: '人教版 选择性必修二 第三章 第5节',
      curriculumTags: ['物理观念', '科学思维', '科学探究'],
      difficulty: '基础新授',
      version: '1.0.0',
    },
  },
  {
    meta: {
      id: 'tb-x2-sensors-lab',
      title: '常见传感器与自动控制电路（光控/温控/霍尔）',
      textbookRef: '人教版 选择性必修二 第五章 第1–2节',
      curriculumTags: ['物理观念', '科学思维', '科学探究'],
      difficulty: '基础新授',
      version: '1.0.0',
    },
  },
];

export const BATCH2_MODEL_LOADERS: Readonly<Record<string, () => Promise<AnyPlugin>>> = {
  'tb-b3-electrostatic-induction': async () =>
    erasePluginType((await import('./tb-b3-electrostatic-induction/plugin.js')).electrostaticInductionPlugin),
  'tb-b3-potential-work': async () =>
    erasePluginType((await import('./tb-b3-potential-work/plugin.js')).potentialWorkPlugin),
  'tb-b3-meter-conversion': async () =>
    erasePluginType((await import('./tb-b3-meter-conversion/plugin.js')).meterConversionPlugin),
  'tb-b3-closed-circuit-ui': async () =>
    erasePluginType((await import('./tb-b3-closed-circuit-ui/plugin.js')).closedCircuitPlugin),
  'tb-b3-oersted-flux': async () =>
    erasePluginType((await import('./tb-b3-oersted-flux/plugin.js')).oerstedFluxPlugin),
  // [GEMINI-BATCH2B-LOADER-SLOT] 选必二 P24-P28 槽位
  'tb-x2-ampere-force': async () =>
    erasePluginType((await import('./tb-x2-ampere-force/plugin.js')).ampereForcePlugin),
  'tb-x2-lenz-law': async () =>
    erasePluginType((await import('./tb-x2-lenz-law/plugin.js')).lenzLawPlugin),
  'tb-x2-self-inductance': async () =>
    erasePluginType((await import('./tb-x2-self-inductance/plugin.js')).selfInductancePlugin),
  'tb-x2-inductor-capacitor-ac': async () =>
    erasePluginType((await import('./tb-x2-inductor-capacitor-ac/plugin.js')).inductorCapacitorAcPlugin),
  'tb-x2-sensors-lab': async () =>
    erasePluginType((await import('./tb-x2-sensors-lab/plugin.js')).sensorsLabPlugin),
};
