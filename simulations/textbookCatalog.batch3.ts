import type { ParamRecord, SimulationMeta, SimulationPlugin } from '@physforge/sim-sdk';

export interface Batch3CatalogEntry {
  readonly meta: SimulationMeta;
}

type AnyPlugin = SimulationPlugin<ParamRecord, unknown>;

function erasePluginType<TParams extends ParamRecord, TState>(
  plugin: SimulationPlugin<TParams, TState>
): AnyPlugin {
  return plugin as unknown as AnyPlugin;
}

/**
 * Batch 3（人教版 选择性必修一 P20–P23 + 选择性必修三 P29–P32 · 收官 8 模型）独立子目录。
 */
export const batch3CatalogEntries: readonly Batch3CatalogEntry[] = [
  {
    meta: {
      id: 'tb-x1-impulse-momentum',
      title: '动量定理、冲量与缓冲减震实验',
      textbookRef: '人教版 选择性必修一 第一章 第2节',
      curriculumTags: ['物理观念', '科学思维', '科学探究'],
      difficulty: '基础新授',
      version: '1.0.0',
    },
  },
  {
    meta: {
      id: 'tb-x1-spring-oscillator',
      title: '简谐运动与弹簧振子全物理量演化',
      textbookRef: '人教版 选择性必修一 第二章 第1–2节',
      curriculumTags: ['物理观念', '科学思维', '科学探究'],
      difficulty: '基础新授',
      version: '1.0.0',
    },
  },
  {
    meta: {
      id: 'tb-x1-wave-formation',
      title: '横波形成机制（带动作用）与波动-振动对比',
      textbookRef: '人教版 选择性必修一 第三章 第1–3节',
      curriculumTags: ['物理观念', '科学思维', '科学探究'],
      difficulty: '基础新授',
      version: '1.0.0',
    },
  },
  {
    meta: {
      id: 'tb-x1-polarization-fiber',
      title: '光的偏振、马吕斯定律与光导纤维全反射',
      textbookRef: '人教版 选择性必修一 第四章 第2、5–6节',
      curriculumTags: ['物理观念', '科学思维', '科学探究'],
      difficulty: '基础新授',
      version: '1.0.0',
    },
  },
  // [BATCH3B-CATALOG-SLOT] 选必三 P29-P32 槽位
];

export const BATCH3_MODEL_LOADERS: Readonly<Record<string, () => Promise<AnyPlugin>>> = {
  'tb-x1-impulse-momentum': async () =>
    erasePluginType((await import('./tb-x1-impulse-momentum/plugin.js')).impulseMomentumPlugin),
  'tb-x1-spring-oscillator': async () =>
    erasePluginType((await import('./tb-x1-spring-oscillator/plugin.js')).springOscillatorPlugin),
  'tb-x1-wave-formation': async () =>
    erasePluginType((await import('./tb-x1-wave-formation/plugin.js')).waveFormationPlugin),
  'tb-x1-polarization-fiber': async () =>
    erasePluginType((await import('./tb-x1-polarization-fiber/plugin.js')).polarizationFiberPlugin),
  // [BATCH3B-LOADER-SLOT] 选必三 P29-P32 槽位
};
