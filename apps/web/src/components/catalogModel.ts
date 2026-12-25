import { matchLesson } from './classroomIndex.js';
import type { SimulationCatalogEntry } from '@physforge/simulations/catalog';
import { getModelTrackInfo } from '@physforge/simulations/model-tracks';
import type { CurriculumTag, DifficultyLevel } from '@physforge/sim-sdk';
import {
  EDUCATION_STAGE_LABELS,
  EXTERNAL_SOURCES,
  EXTERNAL_SOURCE_ORDER,
  PHYSICS_DOMAIN_LABELS,
  PHYSICS_DOMAIN_ORDER,
  TEXTBOOK_BOOKS,
  type EducationStage,
  type ExternalSimEntry,
  type ExternalSourceId,
  type PhysicsDomain,
} from '../external/types.js';
import {
  getNativePhysicsDomain,
  isNativeOverridden,
} from '../external/externalSimsCatalog.js';
import type { CustomSimEntry } from '../external/customSimStore.js';

export type CatalogStageFilter = 'all' | EducationStage;
export type CatalogSourceFilter = 'all' | 'native' | 'reference' | ExternalSourceId;
export type CatalogQuickFilter = 'none' | 'favorites' | 'recent';
export type CatalogDifficultyFilter = '全部难度' | DifficultyLevel | '启蒙探究' | '大学拓展';

export const STAGE_TABS: readonly { value: CatalogStageFilter; label: string; fullLabel: string }[] = [
  { value: 'all', label: '全部', fullLabel: '全部学段' },
  { value: 'junior', label: '初中', fullLabel: '初中物理' },
  { value: 'textbook', label: '高中', fullLabel: '高中同步（人教版6册）' },
  { value: 'gaokao', label: '高考', fullLabel: '高考专题' },
  { value: 'university', label: '竞赛', fullLabel: '大学·竞赛' },
];

export const STAGE_ORDER: readonly EducationStage[] = ['junior', 'textbook', 'gaokao', 'university'];

const STAGE_RANK: Readonly<Record<EducationStage, number>> = {
  junior: 0,
  textbook: 1,
  gaokao: 2,
  university: 3,
};

export const TEXTBOOKS = [
  '全部教材',
  '必修第一册',
  '必修第二册',
  '必修第三册',
  '选择性必修一',
  '选择性必修二',
  '选择性必修三',
] as const;

export const TAGS: readonly ('全部素养' | CurriculumTag)[] = [
  '全部素养',
  '物理观念',
  '科学思维',
  '科学探究',
  '科学态度与责任',
];

export const DIFFICULTIES: readonly CatalogDifficultyFilter[] = [
  '全部难度',
  '启蒙探究',
  '基础新授',
  '高三一轮',
  '压轴专题',
  '大学拓展',
];

export type NativeRow = {
  readonly kind: 'native';
  readonly key: string;
  readonly plugin: SimulationCatalogEntry;
  readonly preset?: string;
  readonly title?: string;
  readonly stage: EducationStage;
  readonly domain: PhysicsDomain;
  readonly bookOrder: number;
  readonly chapterOrder: number;
  readonly overridden: boolean;
};

export type ExternalRow = {
  readonly kind: 'external';
  readonly key: string;
  readonly entry: ExternalSimEntry;
  readonly stage: EducationStage;
  readonly domain: PhysicsDomain;
  readonly bookOrder: number;
  readonly chapterOrder: number;
};

export type CustomRow = {
  readonly kind: 'custom';
  readonly key: string;
  readonly entry: CustomSimEntry;
  readonly stage: EducationStage;
  readonly domain: PhysicsDomain;
  readonly bookOrder: number;
  readonly chapterOrder: number;
};

export type CatalogRow = NativeRow | ExternalRow | CustomRow;

export interface CatalogSection {
  readonly id: string;
  readonly label: string;
  readonly count: number;
  readonly rows: readonly CatalogRow[];
}

export interface StageCountsParams {
  nativeCatalog: readonly SimulationCatalogEntry[];
  externalCatalog: readonly ExternalSimEntry[];
  customSims: readonly CustomSimEntry[];
  /** @deprecated V6 keeps all native models visible by default. Retained for caller compatibility. */
  showOverridden?: boolean;
  includeExternal?: boolean;
}

export interface DomainCountsParams {
  nativeCatalog: readonly SimulationCatalogEntry[];
  externalCatalog: readonly ExternalSimEntry[];
  customSims: readonly CustomSimEntry[];
  trackFilter: CatalogStageFilter;
  sourceFilter: CatalogSourceFilter;
  /** @deprecated V6 keeps all native models visible by default. Retained for caller compatibility. */
  showOverridden?: boolean;
}

export interface FilterCatalogRowsParams {
  nativeCatalog: readonly SimulationCatalogEntry[];
  externalCatalog: readonly ExternalSimEntry[];
  customSims: readonly CustomSimEntry[];
  search: string;
  trackFilter: CatalogStageFilter;
  sourceFilter: CatalogSourceFilter;
  domainFilter: 'all' | PhysicsDomain;
  textbookFilter: string;
  tagFilter: '全部素养' | CurriculumTag;
  diffFilter: CatalogDifficultyFilter;
  /** @deprecated V6 keeps all native models visible by default. Retained for caller compatibility. */
  showOverridden?: boolean;
  quickFilter: CatalogQuickFilter;
  favoriteIds: ReadonlySet<string>;
  recentIds: readonly string[];
}

export interface GroupCatalogRowsParams {
  trackFilter: CatalogStageFilter;
  quickFilter: CatalogQuickFilter;
  search: string;
}

export interface ActiveFiltersParams {
  search: string;
  sourceFilter: CatalogSourceFilter;
  domainFilter: 'all' | PhysicsDomain;
  quickFilter: CatalogQuickFilter;
  textbookFilter: string;
  tagFilter: '全部素养' | CurriculumTag;
  diffFilter: CatalogDifficultyFilter;
}

function textbookAliases(stage: EducationStage): string {
  return stage === 'textbook' ? '高中 高中同步 课本' : '';
}

function getRowItemId(row: CatalogRow): string {
  return row.kind === 'native' ? row.plugin.meta.id : row.entry.id;
}

export function resolveNativeStage(meta: { readonly id: string; readonly textbookRef: string; readonly difficulty: string }): EducationStage {
  if (meta.id.startsWith('junior-')) return 'junior';
  return getModelTrackInfo(meta).track;
}

export function computeStageCounts({
  nativeCatalog,
  externalCatalog,
  customSims,
  includeExternal = false,
}: StageCountsParams): Record<CatalogStageFilter, number> {
  const counts: Record<CatalogStageFilter, number> = {
    all: 0,
    junior: 0,
    textbook: 0,
    gaokao: 0,
    university: 0,
  };
  for (const entry of nativeCatalog) {
    const stage = resolveNativeStage(entry.meta);
    counts.all += 1;
    counts[stage] += 1;
  }
  if (includeExternal) {
    for (const ext of externalCatalog) {
      counts.all += 1;
      counts[ext.stage] += 1;
    }
  }
  for (const custom of customSims) {
    counts.all += 1;
    counts[custom.stage] += 1;
  }
  return counts;
}

export function computeDomainCounts({
  nativeCatalog,
  externalCatalog,
  customSims,
  trackFilter,
  sourceFilter,
}: DomainCountsParams): Record<'all' | PhysicsDomain, number> {
  const counts: Record<'all' | PhysicsDomain, number> = {
    all: 0,
    mechanics: 0,
    electromagnetism: 0,
    circuits: 0,
    optics: 0,
    waves: 0,
    thermodynamics: 0,
    modern: 0,
    astrophysics: 0,
  };

  if (sourceFilter === 'all' || sourceFilter === 'native') {
    for (const entry of nativeCatalog) {
      const stage = resolveNativeStage(entry.meta);
      if (trackFilter !== 'all' && stage !== trackFilter) continue;
      const domain = getNativePhysicsDomain(entry.meta.id);
      counts.all += 1;
      counts[domain] += 1;
    }
  }

  if (sourceFilter === 'reference' || (sourceFilter !== 'all' && sourceFilter !== 'native')) {
    for (const ext of externalCatalog) {
      if (sourceFilter !== 'reference' && ext.source !== sourceFilter) continue;
      if (trackFilter !== 'all' && ext.stage !== trackFilter) continue;
      counts.all += 1;
      counts[ext.domain] += 1;
    }
  }

  if (sourceFilter === 'all') {
    for (const custom of customSims) {
      if (trackFilter !== 'all' && custom.stage !== trackFilter) continue;
      counts.all += 1;
      counts[custom.domain] += 1;
    }
  }

  return counts;
}

export function getActiveExternalSources(
  sourceCounts: Readonly<Record<ExternalSourceId, number>>
): ExternalSourceId[] {
  return EXTERNAL_SOURCE_ORDER.filter((src) => sourceCounts[src] > 0);
}

export function filterCatalogRows({
  nativeCatalog,
  externalCatalog,
  customSims,
  search,
  trackFilter,
  sourceFilter,
  domainFilter,
  textbookFilter,
  tagFilter,
  diffFilter,
  quickFilter,
  favoriteIds,
  recentIds,
}: FilterCatalogRowsParams): CatalogRow[] {
  const standardRows: CatalogRow[] = [];
  const customRows: CustomRow[] = [];
  const trimmedSearch = search.trim();
  const tokens = trimmedSearch.toLowerCase().split(/\s+/).filter(Boolean);
  const hasSearch = tokens.length > 0;
  const includeNative = sourceFilter === 'all' || sourceFilter === 'native';
  // V6 native-first: external references live in their own filter view (sourceFilter === 'reference' | <sourceId>)
  // and appear in a separate clearly labeled section during search or favorites/recent lookups.
  const includeExternal =
    sourceFilter === 'reference' ||
    (sourceFilter !== 'all' && sourceFilter !== 'native') ||
    (sourceFilter === 'all' && (hasSearch || quickFilter !== 'none'));

  // 1. Native PhysForge models (all 84 canonical models reachable by default)
  if (includeNative) {
    for (const plugin of nativeCatalog) {
      const m = plugin.meta;
      const overridden = isNativeOverridden(m.id);

      const trackInfo = getModelTrackInfo(m);
      const stage: EducationStage = resolveNativeStage(m);
      const domain = getNativePhysicsDomain(m.id);

      if (trackFilter !== 'all' && stage !== trackFilter) continue;
      if (domainFilter !== 'all' && domain !== domainFilter) continue;
      if (textbookFilter !== '全部教材' && !m.textbookRef.includes(textbookFilter)) continue;
      if (tagFilter !== '全部素养' && !m.curriculumTags.includes(tagFilter)) continue;
      if (diffFilter !== '全部难度' && m.difficulty !== diffFilter) continue;

      const result = matchLesson(
        m.id,
        [
          m.title,
          m.id,
          m.textbookRef,
          m.difficulty,
          EDUCATION_STAGE_LABELS[stage],
          textbookAliases(stage),
          PHYSICS_DOMAIN_LABELS[domain],
          'physforge',
          '原生',
          ...m.curriculumTags,
        ].join(' '),
        search
      );
      if (result.match) {
        standardRows.push({
          kind: 'native',
          key: `native:${m.id}`,
          plugin,
          preset: result.preset,
          title: result.title,
          stage,
          domain,
          bookOrder: trackInfo.bookOrder,
          chapterOrder: trackInfo.chapterOrder,
          overridden,
        });
      }
    }
  }

  // 2. External reference resources (isolated from default native catalog)
  if (includeExternal) {
    for (const entry of externalCatalog) {
      if (sourceFilter !== 'all' && sourceFilter !== 'reference' && entry.source !== sourceFilter) continue;
      if (trackFilter !== 'all' && entry.stage !== trackFilter) continue;
      if (domainFilter !== 'all' && entry.domain !== domainFilter) continue;
      if (textbookFilter !== '全部教材' && !entry.textbookRef.includes(textbookFilter)) continue;
      if (tagFilter !== '全部素养') continue;
      if (diffFilter !== '全部难度' && entry.difficulty !== diffFilter) continue;

      if (tokens.length > 0) {
        const sourceMeta = EXTERNAL_SOURCES[entry.source];
        const haystack = [
          entry.id,
          entry.titleZh,
          entry.titleEn,
          entry.textbookRef,
          entry.summary,
          entry.difficulty,
          entry.license,
          sourceMeta.name,
          sourceMeta.shortName,
          EDUCATION_STAGE_LABELS[entry.stage],
          textbookAliases(entry.stage),
          PHYSICS_DOMAIN_LABELS[entry.domain],
          entry.language === 'zh-CN' ? '中文' : 'english',
          '参考 外部',
          ...entry.keywords,
        ]
          .join(' ')
          .toLowerCase();
        if (!tokens.every((t) => haystack.includes(t))) continue;
      }

      standardRows.push({
        kind: 'external',
        key: entry.id,
        entry,
        stage: entry.stage,
        domain: entry.domain,
        bookOrder: entry.bookOrder,
        chapterOrder: entry.chapterOrder,
      });
    }
  }

  standardRows.sort(
    (a, b) =>
      (a.kind === 'native' && b.kind === 'external' ? -1 : a.kind === 'external' && b.kind === 'native' ? 1 : 0) ||
      STAGE_RANK[a.stage] - STAGE_RANK[b.stage] ||
      a.bookOrder - b.bookOrder ||
      a.chapterOrder - b.chapterOrder
  );

  // 3. Teacher custom imported local HTML / HTTPS sims
  const hasMetadataFilter =
    textbookFilter !== '全部教材' || tagFilter !== '全部素养' || diffFilter !== '全部难度';
  if (sourceFilter === 'all' && !hasMetadataFilter) {
    for (const custom of customSims) {
      if (trackFilter !== 'all' && custom.stage !== trackFilter) continue;
      if (domainFilter !== 'all' && custom.domain !== domainFilter) continue;
      if (tokens.length > 0) {
        const hay = [
          custom.title,
          custom.fileName ?? '',
          EDUCATION_STAGE_LABELS[custom.stage],
          textbookAliases(custom.stage),
          PHYSICS_DOMAIN_LABELS[custom.domain],
          '自定义 本地 导入',
        ]
          .join(' ')
          .toLowerCase();
        if (!tokens.every((t) => hay.includes(t))) continue;
      }
      customRows.push({
        kind: 'custom',
        key: custom.id,
        entry: custom,
        stage: custom.stage,
        domain: custom.domain,
        bookOrder: 0,
        chapterOrder: 0,
      });
    }
  }

  const combined: CatalogRow[] = [...customRows, ...standardRows];

  if (quickFilter === 'favorites') {
    return combined.filter((r) => favoriteIds.has(getRowItemId(r)));
  }

  if (quickFilter === 'recent') {
    const order = new Map(recentIds.map((id, idx) => [id, idx]));
    return combined
      .filter((r) => order.has(getRowItemId(r)))
      .sort((a, b) => (order.get(getRowItemId(a)) ?? 999) - (order.get(getRowItemId(b)) ?? 999));
  }

  return combined;
}

export function groupCatalogRows(
  rows: readonly CatalogRow[],
  { trackFilter, quickFilter, search }: GroupCatalogRowsParams
): CatalogSection[] {
  if (rows.length === 0) return [];

  if (quickFilter === 'favorites') {
    return [{ id: 'favorites', label: '我的收藏', count: rows.length, rows }];
  }

  if (quickFilter === 'recent') {
    return [{ id: 'recent', label: '最近打开', count: rows.length, rows }];
  }

  if (search.trim().length > 0) {
    const customHits = rows.filter((r) => r.kind === 'custom');
    const nativeHits = rows.filter((r) => r.kind === 'native');
    const externalHits = rows.filter((r) => r.kind === 'external');
    if (externalHits.length === 0 || (nativeHits.length === 0 && customHits.length === 0)) {
      return [{ id: 'search', label: externalHits.length > 0 ? '扩展参考资源（外站）' : '搜索结果', count: rows.length, rows }];
    }
    const grouped: CatalogSection[] = [];
    if (customHits.length > 0) {
      grouped.push({ id: 'search-custom', label: '自定义导入', count: customHits.length, rows: customHits });
    }
    if (nativeHits.length > 0) {
      grouped.push({ id: 'search-native', label: '原生模型与实验', count: nativeHits.length, rows: nativeHits });
    }
    grouped.push({ id: 'search-external', label: '扩展参考资源（外站）', count: externalHits.length, rows: externalHits });
    return grouped;
  }

  const sections: CatalogSection[] = [];
  const customRows: CatalogRow[] = [];
  const standardRows: CatalogRow[] = [];

  for (const row of rows) {
    if (row.kind === 'custom') customRows.push(row);
    else standardRows.push(row);
  }

  if (customRows.length > 0) {
    sections.push({
      id: 'custom',
      label: '自定义导入',
      count: customRows.length,
      rows: customRows,
    });
  }

  if (trackFilter === 'all') {
    const byStage = new Map<EducationStage, CatalogRow[]>();
    for (const stage of STAGE_ORDER) byStage.set(stage, []);
    for (const row of standardRows) {
      byStage.get(row.stage)?.push(row);
    }
    for (const stage of STAGE_ORDER) {
      const group = byStage.get(stage) ?? [];
      if (group.length > 0) {
        sections.push({
          id: `stage-${stage}`,
          label: EDUCATION_STAGE_LABELS[stage],
          count: group.length,
          rows: group,
        });
      }
    }
    return sections;
  }

  if (trackFilter === 'textbook' || trackFilter === 'gaokao') {
    const byBook = new Map<number, CatalogRow[]>();
    for (const book of TEXTBOOK_BOOKS) byBook.set(book.order, []);
    for (const row of standardRows) {
      const bucket = byBook.get(row.bookOrder) ?? byBook.get(9);
      bucket?.push(row);
    }
    for (const book of TEXTBOOK_BOOKS) {
      const group = byBook.get(book.order) ?? [];
      if (group.length > 0) {
        sections.push({
          id: `book-${book.order}`,
          label: book.label,
          count: group.length,
          rows: group,
        });
      }
    }
    return sections;
  }

  const byDomain = new Map<PhysicsDomain, CatalogRow[]>();
  for (const dom of PHYSICS_DOMAIN_ORDER) byDomain.set(dom, []);
  for (const row of standardRows) {
    byDomain.get(row.domain)?.push(row);
  }
  for (const dom of PHYSICS_DOMAIN_ORDER) {
    const group = byDomain.get(dom) ?? [];
    if (group.length > 0) {
      sections.push({
        id: `domain-${dom}`,
        label: PHYSICS_DOMAIN_LABELS[dom],
        count: group.length,
        rows: group,
      });
    }
  }
  return sections;
}

export function countActiveFilters({
  search,
  sourceFilter,
  domainFilter,
  quickFilter,
  textbookFilter,
  tagFilter,
  diffFilter,
}: ActiveFiltersParams): number {
  let count = 0;
  if (search.trim().length > 0) count += 1;
  if (sourceFilter !== 'all') count += 1;
  if (domainFilter !== 'all') count += 1;
  if (quickFilter !== 'none') count += 1;
  if (textbookFilter !== '全部教材') count += 1;
  if (tagFilter !== '全部素养') count += 1;
  if (diffFilter !== '全部难度') count += 1;
  return count;
}
