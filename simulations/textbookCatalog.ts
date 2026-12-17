import type { ParamRecord, SimulationMeta, SimulationPlugin } from '@physforge/sim-sdk';
import { BATCH2_MODEL_LOADERS, batch2CatalogEntries } from './textbookCatalog.batch2.js';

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
  // [HYDROGEN-BATCH1-CATALOG-SLOT] 反重力（氢气）在此下方依次追加 Batch 1 模型元数据
  // [GEMINI-BATCH2-CATALOG-SLOT]
  ...batch2CatalogEntries,
];

export const TEXTBOOK_MODEL_LOADERS: Readonly<Record<string, () => Promise<AnyPlugin>>> = {
  'tb-b1-apparent-weight': async () =>
    erasePluginType((await import('./tb-b1-apparent-weight/plugin.js')).apparentWeightPlugin),
  // [HYDROGEN-BATCH1-LOADER-SLOT] 反重力（氢气）在此下方依次追加动态 import 懒加载器
  // [GEMINI-BATCH2-LOADER-SLOT]
  ...BATCH2_MODEL_LOADERS,
};
