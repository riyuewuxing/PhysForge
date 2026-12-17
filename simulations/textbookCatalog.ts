import type { ParamRecord, SimulationMeta, SimulationPlugin } from '@physforge/sim-sdk';
import { BATCH2_MODEL_LOADERS, batch2CatalogEntries } from './textbookCatalog.batch2.js';
import { BATCH3_MODEL_LOADERS, batch3CatalogEntries } from './textbookCatalog.batch3.js';
import { GAOKAO_MODEL_LOADERS, gaokaoCatalogEntries } from './textbookCatalog.gaokao.js';

export interface TextbookCatalogEntry {
  readonly meta: SimulationMeta;
}

type AnyPlugin = SimulationPlugin<ParamRecord, unknown>;

function erasePluginType<TParams extends ParamRecord, TState>(
  plugin: SimulationPlugin<TParams, TState>
): AnyPlugin {
  return plugin as unknown as AnyPlugin;
}

/**
 * 人教版高中物理 6 册同步新课（及后续高考专题）专用轻量子目录。
 * 规则：
 * 1. 每新增一个同步新课模型，仅需在此处追加 `meta` 与懒加载器，严禁改动原有 43 个模型文件。
 * 2. 此处的 `meta` 必须与对应 `simulations/<id>/plugin.ts` 的 `plugin.meta` 逐字段完全一致。
 */
export const textbookCatalogEntries: readonly TextbookCatalogEntry[] = [
  {
    meta: {
      id: 'tb-b1-apparent-weight',
      title: '超重和失重（电梯台秤与侧孔水瓶）',
      textbookRef: '人教版 必修第一册 第四章 第6节',
      curriculumTags: ['物理观念', '科学思维', '科学探究'],
      difficulty: '基础新授',
      version: '1.0.0',
    },
  },
  // [HYDROGEN-BATCH1-CATALOG-SLOT] Batch 1 力学同步新课（必修一 + 必修二）
  {
    meta: {
      id: 'tb-b1-kinematics-graphs',
      title: '直线运动图像与打点纸带入门',
      textbookRef: '人教版 必修第一册 第1–2章',
      curriculumTags: ['物理观念', '科学思维', '科学探究'],
      difficulty: '基础新授',
      version: '1.0.0',
    },
  },
  {
    meta: {
      id: 'tb-b1-free-fall',
      title: '自由落体、牛顿管与竖直上抛',
      textbookRef: '人教版 必修第一册 第二章 第4节',
      curriculumTags: ['物理观念', '科学思维', '科学探究'],
      difficulty: '基础新授',
      version: '1.0.0',
    },
  },
  {
    meta: {
      id: 'tb-b1-hooke-spring',
      title: '弹力、胡克定律与弹簧串并联',
      textbookRef: '人教版 必修第一册 第三章 第1–2节',
      curriculumTags: ['物理观念', '科学思维', '科学探究'],
      difficulty: '基础新授',
      version: '1.0.0',
    },
  },
  {
    meta: {
      id: 'tb-b1-friction-transition',
      title: '静摩擦力与滑动摩擦力突变实验',
      textbookRef: '人教版 必修第一册 第三章 第2节',
      curriculumTags: ['物理观念', '科学思维', '科学探究'],
      difficulty: '基础新授',
      version: '1.0.0',
    },
  },
  {
    meta: {
      id: 'tb-b1-force-composition',
      title: '力的合成与分解（平行四边形定则）',
      textbookRef: '人教版 必修第一册 第三章 第4节',
      curriculumTags: ['物理观念', '科学思维', '科学探究'],
      difficulty: '基础新授',
      version: '1.0.0',
    },
  },
  {
    meta: {
      id: 'tb-b1-galileo-incline',
      title: '伽利略理想斜面与牛顿第一/三定律',
      textbookRef: '人教版 必修第一册 第四章 第1、3节',
      curriculumTags: ['物理观念', '科学思维', '科学探究'],
      difficulty: '基础新授',
      version: '1.0.0',
    },
  },
  {
    meta: {
      id: 'tb-b2-motion-composition',
      title: '曲线运动条件与蜡块运动合成',
      textbookRef: '人教版 必修第二册 第五章 第1–2节',
      curriculumTags: ['物理观念', '科学思维', '科学探究'],
      difficulty: '基础新授',
      version: '1.0.0',
    },
  },
  {
    meta: {
      id: 'tb-b2-projectile-basic',
      title: '平抛运动规律与双球对比实验',
      textbookRef: '人教版 必修第二册 第五章 第3–4节',
      curriculumTags: ['物理观念', '科学思维', '科学探究'],
      difficulty: '基础新授',
      version: '1.0.0',
    },
  },
  {
    meta: {
      id: 'tb-b2-circular-transmission',
      title: '圆周运动描述与三大传动装置',
      textbookRef: '人教版 必修第二册 第六章 第1节',
      curriculumTags: ['物理观念', '科学思维', '科学探究'],
      difficulty: '基础新授',
      version: '1.0.0',
    },
  },
  {
    meta: {
      id: 'tb-b2-centripetal-banking',
      title: '向心力演示器与生活中的圆周运动',
      textbookRef: '人教版 必修第二册 第六章 第2–4节',
      curriculumTags: ['物理观念', '科学思维', '科学探究'],
      difficulty: '基础新授',
      version: '1.0.0',
    },
  },
  {
    meta: {
      id: 'tb-b2-kepler-satellites',
      title: '开普勒三定律与多卫星轨道对比',
      textbookRef: '人教版 必修第二册 第七章 第1–4节',
      curriculumTags: ['物理观念', '科学思维', '科学探究'],
      difficulty: '基础新授',
      version: '1.0.0',
    },
  },
  {
    meta: {
      id: 'tb-b2-work-power-vehicle',
      title: '功、功率与机车两种启动方式',
      textbookRef: '人教版 必修第二册 第八章 第1–2节',
      curriculumTags: ['物理观念', '科学思维', '科学探究'],
      difficulty: '基础新授',
      version: '1.0.0',
    },
  },
  {
    meta: {
      id: 'tb-b2-energy-conservation',
      title: '动能定理与验证机械能守恒定律',
      textbookRef: '人教版 必修第二册 第八章 第3–5节',
      curriculumTags: ['物理观念', '科学思维', '科学探究'],
      difficulty: '基础新授',
      version: '1.0.0',
    },
  },
  // [GEMINI-BATCH2-CATALOG-SLOT] Batch 2 电磁学同步新课（必修三 + 选必二）
  ...batch2CatalogEntries,
  // [GEMINI-GAOKAO-CATALOG-SLOT] 第二阶段高考专题补缺 6 模型
  ...gaokaoCatalogEntries,
  // [BATCH3-CATALOG-SLOT] 选必一 + 选必三 槽位
  ...batch3CatalogEntries,
];

export const TEXTBOOK_MODEL_LOADERS: Readonly<Record<string, () => Promise<AnyPlugin>>> = {
  'tb-b1-apparent-weight': async () =>
    erasePluginType((await import('./tb-b1-apparent-weight/plugin.js')).apparentWeightPlugin),
  // [HYDROGEN-BATCH1-LOADER-SLOT] Batch 1 力学动态 import 懒加载器
  'tb-b1-kinematics-graphs': async () =>
    erasePluginType((await import('./tb-b1-kinematics-graphs/plugin.js')).kinematicsGraphsPlugin),
  'tb-b1-free-fall': async () =>
    erasePluginType((await import('./tb-b1-free-fall/plugin.js')).freeFallPlugin),
  'tb-b1-hooke-spring': async () =>
    erasePluginType((await import('./tb-b1-hooke-spring/plugin.js')).hookeSpringPlugin),
  'tb-b1-friction-transition': async () =>
    erasePluginType((await import('./tb-b1-friction-transition/plugin.js')).frictionTransitionPlugin),
  'tb-b1-force-composition': async () =>
    erasePluginType((await import('./tb-b1-force-composition/plugin.js')).forceCompositionPlugin),
  'tb-b1-galileo-incline': async () =>
    erasePluginType((await import('./tb-b1-galileo-incline/plugin.js')).galileoInclinePlugin),
  'tb-b2-motion-composition': async () =>
    erasePluginType((await import('./tb-b2-motion-composition/plugin.js')).motionCompositionPlugin),
  'tb-b2-projectile-basic': async () =>
    erasePluginType((await import('./tb-b2-projectile-basic/plugin.js')).projectileBasicPlugin),
  'tb-b2-circular-transmission': async () =>
    erasePluginType((await import('./tb-b2-circular-transmission/plugin.js')).circularTransmissionPlugin),
  'tb-b2-centripetal-banking': async () =>
    erasePluginType((await import('./tb-b2-centripetal-banking/plugin.js')).centripetalBankingPlugin),
  'tb-b2-kepler-satellites': async () =>
    erasePluginType((await import('./tb-b2-kepler-satellites/plugin.js')).keplerSatellitesPlugin),
  'tb-b2-work-power-vehicle': async () =>
    erasePluginType((await import('./tb-b2-work-power-vehicle/plugin.js')).workPowerVehiclePlugin),
  'tb-b2-energy-conservation': async () =>
    erasePluginType((await import('./tb-b2-energy-conservation/plugin.js')).energyConservationPlugin),
  // [GEMINI-BATCH2-LOADER-SLOT] Batch 2 电磁学动态 import 懒加载器
  ...BATCH2_MODEL_LOADERS,
  // [GEMINI-GAOKAO-LOADER-SLOT] 第二阶段高考专题补缺动态 import 懒加载器
  ...GAOKAO_MODEL_LOADERS,
  // [BATCH3-LOADER-SLOT] 选必一 + 选必三 槽位
  ...BATCH3_MODEL_LOADERS,
};
