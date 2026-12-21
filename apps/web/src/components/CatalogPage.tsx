import { matchLesson } from './classroomIndex.js';
import { useMemo, useState } from 'react';
import { ChevronDown, Clock, Plus, SlidersHorizontal, Star, Trash2, X } from 'lucide-react';
import { simulationCatalog, type SimulationCatalogEntry } from '@physforge/simulations/catalog';
import {
  getModelTrackInfo,
  type CurriculumTrack,
} from '@physforge/simulations/model-tracks';
import type { CurriculumTag, DifficultyLevel } from '@physforge/sim-sdk';
import {
  EDUCATION_STAGE_LABELS,
  EXTERNAL_SIMS_CATALOG,
  EXTERNAL_SOURCES,
  EXTERNAL_SOURCE_ORDER,
  OVERRIDDEN_NATIVE_COUNT,
  PHYSICS_DOMAIN_LABELS,
  PHYSICS_DOMAIN_ORDER,
  getExternalSourceCounts,
  getNativePhysicsDomain,
  isNativeOverridden,
  type EducationStage,
  type ExternalSimEntry,
  type ExternalSourceId,
  type PhysicsDomain,
} from '../external/externalSimsCatalog.js';
import {
  getFavoriteSimIds,
  getRecentSimIds,
  listAllCustomSims,
  recordRecentSimId,
  removeCustomSim,
  toggleFavoriteSimId,
  type CustomSimEntry,
} from '../external/customSimStore.js';
import { CustomSimImportModal } from '../external/CustomSimImportModal.js';

export type CatalogStageFilter = 'all' | EducationStage;
export type CatalogSourceFilter = 'all' | 'native' | ExternalSourceId;

const STAGE_TABS: readonly { value: CatalogStageFilter; label: string; fullLabel: string }[] = [
  { value: 'all', label: '全部', fullLabel: '全部学段' },
  { value: 'junior', label: '初中', fullLabel: '初中启蒙' },
  { value: 'textbook', label: '课本', fullLabel: '高中课本' },
  { value: 'gaokao', label: '高考', fullLabel: '高考专题' },
  { value: 'university', label: '竞赛', fullLabel: '大学·竞赛' },
];

const STAGE_RANK: Readonly<Record<EducationStage, number>> = {
  junior: 0,
  textbook: 1,
  gaokao: 2,
  university: 3,
};

const TEXTBOOKS = [
  '全部教材',
  '必修第一册',
  '必修第二册',
  '必修第三册',
  '选择性必修一',
  '选择性必修二',
  '选择性必修三',
] as const;

const TAGS: readonly ('全部素养' | CurriculumTag)[] = [
  '全部素养',
  '物理观念',
  '科学思维',
  '科学探究',
  '科学态度与责任',
];

const DIFFICULTIES: readonly ('全部难度' | DifficultyLevel)[] = [
  '全部难度',
  '基础新授',
  '高三一轮',
  '压轴专题',
];

type NativeRow = {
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

type ExternalRow = {
  readonly kind: 'external';
  readonly key: string;
  readonly entry: ExternalSimEntry;
  readonly stage: EducationStage;
  readonly domain: PhysicsDomain;
  readonly bookOrder: number;
  readonly chapterOrder: number;
};

type CustomRow = {
  readonly kind: 'custom';
  readonly key: string;
  readonly entry: CustomSimEntry;
  readonly stage: EducationStage;
  readonly domain: PhysicsDomain;
  readonly bookOrder: number;
  readonly chapterOrder: number;
};

type CatalogRow = NativeRow | ExternalRow | CustomRow;

interface CatalogPageProps {
  selectedPluginId: string;
  activeExternalSimId: string | null;
  theme?: 'chalkboard' | 'projector';
  onSelectPlugin(id: string, preset?: string): void;
  onSelectExternalSim(id: string): void;
  onClose(): void;
  search: string;
  setSearch(value: string): void;
  trackFilter: 'all' | CurriculumTrack | 'junior';
  setTrackFilter(value: 'all' | CurriculumTrack | 'junior'): void;
  textbookFilter: string;
  setTextbookFilter(value: string): void;
  tagFilter: '全部素养' | CurriculumTag;
  setTagFilter(value: '全部素养' | CurriculumTag): void;
  diffFilter: '全部难度' | DifficultyLevel;
  setDiffFilter(value: '全部难度' | DifficultyLevel): void;
}

export default function CatalogPage({
  selectedPluginId,
  activeExternalSimId,
  theme = 'chalkboard',
  onSelectPlugin,
  onSelectExternalSim,
  onClose,
  search,
  setSearch,
  trackFilter,
  setTrackFilter,
  textbookFilter,
  setTextbookFilter,
  tagFilter,
  setTagFilter,
  diffFilter,
  setDiffFilter,
}: CatalogPageProps) {
  const isProj = theme === 'projector';
  const [sourceFilter, setSourceFilter] = useState<CatalogSourceFilter>('all');
  const [domainFilter, setDomainFilter] = useState<'all' | PhysicsDomain>('all');
  const [showOverridden, setShowOverridden] = useState(false);
  const [quickFilter, setQuickFilter] = useState<'none' | 'favorites' | 'recent'>('none');
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(() => getFavoriteSimIds());
  const [recentIds, setRecentIds] = useState<string[]>(() => getRecentSimIds());
  const [customSims, setCustomSims] = useState<CustomSimEntry[]>(() => listAllCustomSims());
  const [importOpen, setImportOpen] = useState(false);
  const activeAdvancedCount =
    (textbookFilter !== '全部教材' ? 1 : 0) +
    (tagFilter !== '全部素养' ? 1 : 0) +
    (diffFilter !== '全部难度' ? 1 : 0);

  const handleToggleFavorite = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setFavoriteIds(new Set(toggleFavoriteSimId(id)));
  };

  const handleOpenNative = (id: string, preset?: string) => {
    setRecentIds(recordRecentSimId(id));
    onSelectPlugin(id, preset);
  };

  const handleOpenExternal = (id: string) => {
    setRecentIds(recordRecentSimId(id));
    onSelectExternalSim(id);
  };

  const sourceCounts = useMemo(() => getExternalSourceCounts(), []);
  const retainedNativeCount = useMemo(
    () => simulationCatalog.filter((entry) => !isNativeOverridden(entry.meta.id)).length,
    []
  );

  const stageCounts = useMemo(() => {
    const counts: Record<CatalogStageFilter, number> = {
      all: 0,
      junior: 0,
      textbook: 0,
      gaokao: 0,
      university: 0,
    };
    for (const entry of simulationCatalog) {
      if (!showOverridden && isNativeOverridden(entry.meta.id)) continue;
      const stage = getModelTrackInfo(entry.meta).track;
      counts.all += 1;
      counts[stage] += 1;
    }
    for (const ext of EXTERNAL_SIMS_CATALOG) {
      counts.all += 1;
      counts[ext.stage] += 1;
    }
    return counts;
  }, [showOverridden]);

  const filtered = useMemo<CatalogRow[]>(() => {
    const rows: CatalogRow[] = [];
    const tokens = search.trim().toLowerCase().split(/\s+/).filter(Boolean);

    // 1. Native PhysForge models (default: hide the 33 superseded legacy entries)
    if (sourceFilter === 'all' || sourceFilter === 'native') {
      for (const plugin of simulationCatalog) {
        const m = plugin.meta;
        const overridden = isNativeOverridden(m.id);
        if (overridden && !showOverridden) continue;

        const trackInfo = getModelTrackInfo(m);
        const stage: EducationStage = trackInfo.track;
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
            PHYSICS_DOMAIN_LABELS[domain],
            'physforge',
            '原生',
            ...m.curriculumTags,
          ].join(' '),
          search
        );
        if (result.match) {
          rows.push({
            kind: 'native',
            key: `native:${m.id}`,
            plugin,
            ...result,
            stage,
            domain,
            bookOrder: trackInfo.bookOrder,
            chapterOrder: trackInfo.chapterOrder,
            overridden,
          });
        }
      }
    }

    // 2. External mature open-source HTML5 simulations
    if (sourceFilter !== 'native') {
      for (const entry of EXTERNAL_SIMS_CATALOG) {
        if (sourceFilter !== 'all' && entry.source !== sourceFilter) continue;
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
            PHYSICS_DOMAIN_LABELS[entry.domain],
            entry.language === 'zh-CN' ? '中文' : 'english',
            ...entry.keywords,
          ]
            .join(' ')
            .toLowerCase();
          if (!tokens.every((t) => haystack.includes(t))) continue;
        }

        rows.push({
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

    rows.sort(
      (a, b) =>
        STAGE_RANK[a.stage] - STAGE_RANK[b.stage] ||
        a.bookOrder - b.bookOrder ||
        a.chapterOrder - b.chapterOrder ||
        (a.kind === 'native' && b.kind === 'external' ? -1 : a.kind === 'external' && b.kind === 'native' ? 1 : 0)
    );

    // 3. Teacher custom imported local HTML / HTTPS sims
    if (sourceFilter === 'all') {
      for (const custom of customSims) {
        if (trackFilter !== 'all' && custom.stage !== trackFilter) continue;
        if (domainFilter !== 'all' && custom.domain !== domainFilter) continue;
        if (tokens.length > 0) {
          const hay = `${custom.title} ${custom.fileName ?? ''} 自定义 本地 导入`.toLowerCase();
          if (!tokens.every((t) => hay.includes(t))) continue;
        }
        rows.unshift({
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

    if (quickFilter === 'favorites') {
      return rows.filter((r) => {
        const id = r.kind === 'native' ? r.plugin.meta.id : r.entry.id;
        return favoriteIds.has(id);
      });
    }
    if (quickFilter === 'recent') {
      const order = new Map(recentIds.map((id, idx) => [id, idx]));
      return rows
        .filter((r) => {
          const id = r.kind === 'native' ? r.plugin.meta.id : r.entry.id;
          return order.has(id);
        })
        .sort((a, b) => {
          const ia = order.get(a.kind === 'native' ? a.plugin.meta.id : a.entry.id) ?? 999;
          const ib = order.get(b.kind === 'native' ? b.plugin.meta.id : b.entry.id) ?? 999;
          return ia - ib;
        });
    }

    return rows;
  }, [search, trackFilter, textbookFilter, tagFilter, diffFilter, sourceFilter, domainFilter, showOverridden, quickFilter, favoriteIds, recentIds, customSims]);

  const nativeShown = useMemo(() => filtered.filter((r) => r.kind === 'native').length, [filtered]);
  const externalShown = useMemo(() => filtered.filter((r) => r.kind === 'external').length, [filtered]);

  return (
    <>
      <button
        type="button"
        data-testid="catalog-backdrop"
        aria-label="关闭模型目录"
        onClick={onClose}
        className="fixed inset-0 z-30 bg-slate-950/25"
      />
      <aside
        data-testid="left-catalog-sidebar"
        className={`pf-floating-glass fixed bottom-0 left-12 top-12 z-40 flex w-80 max-w-[calc(100vw-48px)] flex-col overflow-hidden border-r shadow-2xl backdrop-blur-xl ${
          isProj
            ? 'border-slate-300/80 bg-white/95 text-slate-900'
            : 'border-white/10 bg-slate-900/90 text-slate-100'
        }`}
      >
        <div
          className={`flex h-9 shrink-0 items-center justify-between border-b px-3 ${
            isProj ? 'border-slate-200' : 'border-white/10'
          }`}
        >
          <div className="min-w-0">
            <div className={`text-[13px] font-semibold leading-tight ${isProj ? 'text-slate-900' : 'text-slate-100'}`}>
              全学段物理仿真目录
            </div>
            <div data-testid="catalog-summary-count" className={`text-[10px] ${isProj ? 'text-slate-600' : 'text-slate-400'}`}>
              共 {filtered.length} 台 · 原生独家 {nativeShown} + 开源聚合 {externalShown}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="收起模型目录"
            className={`grid h-7 w-7 place-items-center rounded-lg cursor-pointer ${
              isProj ? 'text-slate-500 hover:bg-slate-200/70 hover:text-slate-900' : 'text-slate-400 hover:bg-white/10 hover:text-white'
            }`}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className={`shrink-0 space-y-1 border-b px-2.5 py-1.5 ${isProj ? 'border-slate-200 bg-slate-50/70' : 'border-white/10'}`}>
          {/* 5-level education stage tabs */}
          <div
            data-testid="catalog-track-tabs"
            className="grid grid-cols-5 gap-1"
            role="tablist"
            aria-label="按教学阶段分轨筛选"
          >
            {STAGE_TABS.map((tab) => {
              const active = trackFilter === tab.value;
              return (
                <button
                  key={tab.value}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-label={`${tab.fullLabel} (${stageCounts[tab.value]})`}
                  title={tab.fullLabel}
                  data-testid={`catalog-track-${tab.value}`}
                  onClick={() => setTrackFilter(tab.value)}
                  className={`flex items-baseline justify-center gap-0.5 rounded-lg border px-0.5 py-1 text-[10.5px] font-medium leading-none transition cursor-pointer ${
                    active
                      ? isProj
                        ? 'border-sky-600 bg-sky-100 text-sky-900'
                        : 'border-sky-400/70 bg-sky-400/20 text-sky-200'
                      : isProj
                        ? 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-100'
                        : 'border-white/10 bg-slate-950/35 text-slate-300 hover:border-white/20 hover:bg-white/10'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span className="font-mono text-[9px] opacity-75">{stageCounts[tab.value]}</span>
                </button>
              );
            })}
          </div>

          <input
            type="search"
            aria-label="搜索物理模型"
            placeholder="搜中英文名、章节、来源，如：单杆 PhET"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className={`h-7 w-full rounded-lg border px-2.5 text-xs outline-none focus:border-sky-500 ${
              isProj
                ? 'border-slate-300 bg-white text-slate-900 placeholder:text-slate-400'
                : 'border-white/10 bg-slate-950/55 text-slate-100 placeholder:text-slate-500'
            }`}
          />

          <div className="grid grid-cols-2 gap-1">
            <select
              data-testid="catalog-source-filter"
              aria-label="按来源筛选"
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value as CatalogSourceFilter)}
              className={`h-7 min-w-0 rounded-lg border px-1.5 text-[11px] ${
                isProj ? 'border-slate-300 bg-white text-slate-800' : 'border-white/10 bg-slate-950/45 text-slate-200'
              }`}
            >
              <option value="all">全部来源</option>
              <option value="native">
                PhysForge 原生 ({showOverridden ? simulationCatalog.length : retainedNativeCount})
              </option>
              {EXTERNAL_SOURCE_ORDER.map((src) => (
                <option key={src} value={src}>
                  {EXTERNAL_SOURCES[src].shortName} ({sourceCounts[src]})
                </option>
              ))}
            </select>

            <select
              data-testid="catalog-domain-filter"
              aria-label="按物理学科筛选"
              value={domainFilter}
              onChange={(e) => setDomainFilter(e.target.value as 'all' | PhysicsDomain)}
              className={`h-7 min-w-0 rounded-lg border px-1.5 text-[11px] ${
                isProj ? 'border-slate-300 bg-white text-slate-800' : 'border-white/10 bg-slate-950/45 text-slate-200'
              }`}
            >
              <option value="all">全部学科 (8)</option>
              {PHYSICS_DOMAIN_ORDER.map((dom) => (
                <option key={dom} value={dom}>
                  {PHYSICS_DOMAIN_LABELS[dom]}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-3 gap-1">
            <button
              type="button"
              data-testid="catalog-filter-favorites"
              aria-pressed={quickFilter === 'favorites'}
              onClick={() => setQuickFilter((q) => (q === 'favorites' ? 'none' : 'favorites'))}
              className={`inline-flex h-6.5 items-center justify-center gap-1 rounded-lg border text-[10.5px] font-medium transition cursor-pointer ${
                quickFilter === 'favorites'
                  ? isProj
                    ? 'border-amber-500 bg-amber-100 text-amber-900'
                    : 'border-amber-400/70 bg-amber-400/20 text-amber-200'
                  : isProj
                    ? 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                    : 'border-white/10 bg-slate-950/35 text-slate-300 hover:bg-white/10'
              }`}
            >
              <Star className={`h-3 w-3 ${quickFilter === 'favorites' ? 'fill-amber-400 text-amber-500' : ''}`} />
              <span>收藏 {favoriteIds.size}</span>
            </button>
            <button
              type="button"
              data-testid="catalog-filter-recent"
              aria-pressed={quickFilter === 'recent'}
              onClick={() => setQuickFilter((q) => (q === 'recent' ? 'none' : 'recent'))}
              className={`inline-flex h-6.5 items-center justify-center gap-1 rounded-lg border text-[10.5px] font-medium transition cursor-pointer ${
                quickFilter === 'recent'
                  ? isProj
                    ? 'border-sky-600 bg-sky-100 text-sky-900'
                    : 'border-sky-400/70 bg-sky-400/20 text-sky-200'
                  : isProj
                    ? 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                    : 'border-white/10 bg-slate-950/35 text-slate-300 hover:bg-white/10'
              }`}
            >
              <Clock className="h-3 w-3" />
              <span>最近 {recentIds.length}</span>
            </button>
            <button
              type="button"
              data-testid="catalog-toggle-advanced"
              aria-expanded={advancedOpen}
              onClick={() => setAdvancedOpen((v) => !v)}
              className={`inline-flex h-6.5 items-center justify-center gap-1 rounded-lg border text-[10.5px] font-medium transition cursor-pointer ${
                advancedOpen || activeAdvancedCount > 0
                  ? isProj
                    ? 'border-sky-600 bg-sky-50 text-sky-900'
                    : 'border-sky-400/60 bg-sky-500/15 text-sky-200'
                  : isProj
                    ? 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                    : 'border-white/10 bg-slate-950/35 text-slate-300 hover:bg-white/10'
              }`}
            >
              <SlidersHorizontal className="h-2.5 w-2.5" />
              <span>筛选{activeAdvancedCount > 0 ? `(${activeAdvancedCount})` : ''}</span>
              <ChevronDown className={`h-2.5 w-2.5 transition ${advancedOpen ? 'rotate-180' : ''}`} />
            </button>
          </div>

          {advancedOpen && (
            <div className="space-y-1 pt-0.5">
              <select
                aria-label="按教材分册筛选"
                value={textbookFilter}
                onChange={(e) => setTextbookFilter(e.target.value)}
                className={`h-7 w-full rounded-lg border px-2 text-[11px] ${
                  isProj ? 'border-slate-300 bg-white text-slate-800' : 'border-white/10 bg-slate-950/45 text-slate-200'
                }`}
              >
                {TEXTBOOKS.map((textbook) => (
                  <option key={textbook}>{textbook}</option>
                ))}
              </select>

              <div className="grid grid-cols-2 gap-1">
                <select
                  aria-label="按核心素养筛选"
                  value={tagFilter}
                  onChange={(e) => setTagFilter(e.target.value as '全部素养' | CurriculumTag)}
                  className={`h-7 min-w-0 rounded-lg border px-1.5 text-[11px] ${
                    isProj ? 'border-slate-300 bg-white text-slate-800' : 'border-white/10 bg-slate-950/45 text-slate-200'
                  }`}
                >
                  {TAGS.map((tag) => (
                    <option key={tag}>{tag}</option>
                  ))}
                </select>
                <select
                  aria-label="按教学难度筛选"
                  value={diffFilter}
                  onChange={(e) => setDiffFilter(e.target.value as '全部难度' | DifficultyLevel)}
                  className={`h-7 min-w-0 rounded-lg border px-1.5 text-[11px] ${
                    isProj ? 'border-slate-300 bg-white text-slate-800' : 'border-white/10 bg-slate-950/45 text-slate-200'
                  }`}
                >
                  {DIFFICULTIES.map((difficulty) => (
                    <option key={difficulty}>{difficulty}</option>
                  ))}
                </select>
              </div>
            </div>
          )}
        </div>

        <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto p-2">
          {filtered.map((row) => {
            if (row.kind === 'native') {
              const { plugin, preset, title, stage, domain, overridden } = row;
              const active = !activeExternalSimId && plugin.meta.id === selectedPluginId;
              const stageBadgeCls =
                stage === 'textbook'
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : stage === 'university'
                    ? 'bg-amber-400/20 text-amber-200'
                    : 'bg-sky-400/15 text-sky-200';
              const isFav = favoriteIds.has(plugin.meta.id);
              return (
                <div
                  key={row.key}
                  data-testid={`model-card-${plugin.meta.id}`}
                  aria-current={active ? 'true' : undefined}
                  role="button"
                  tabIndex={0}
                  onClick={() => handleOpenNative(plugin.meta.id, preset)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleOpenNative(plugin.meta.id, preset);
                    }
                  }}
                  className={`w-full rounded-xl border p-2 text-left transition cursor-pointer ${
                    active
                      ? isProj
                        ? 'border-sky-500 bg-sky-50'
                        : 'border-sky-400/70 bg-sky-400/10'
                      : isProj
                        ? 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                        : 'border-white/10 bg-slate-950/30 hover:border-white/25 hover:bg-white/5'
                  }`}
                >
                  <div className="mb-1 flex items-start justify-between gap-2">
                    <span className={`text-[12.5px] font-semibold leading-snug ${isProj ? 'text-slate-900' : 'text-slate-100'}`}>
                      {plugin.meta.title}
                    </span>
                    <div className="flex shrink-0 items-center gap-1">
                      <span
                        className={`rounded px-1.5 py-0.5 text-[9px] font-semibold ${
                          overridden
                            ? isProj
                              ? 'bg-slate-200 text-slate-700'
                              : 'bg-slate-600/30 text-slate-300'
                            : isProj
                              ? 'border border-cyan-600/30 bg-cyan-50 text-cyan-800'
                              : 'border border-cyan-400/25 bg-cyan-500/15 text-cyan-200'
                        }`}
                      >
                        {overridden ? '旧版离线' : '原生独家'}
                      </span>
                      <button
                        type="button"
                        data-testid={`fav-btn-${plugin.meta.id}`}
                        aria-label={isFav ? '取消收藏' : '收藏'}
                        onClick={(e) => handleToggleFavorite(plugin.meta.id, e)}
                        className={`rounded p-0.5 cursor-pointer ${
                          isProj ? 'text-slate-400 hover:bg-slate-200/70 hover:text-amber-500' : 'text-slate-400 hover:bg-white/10 hover:text-amber-300'
                        }`}
                      >
                        <Star className={`h-3.5 w-3.5 ${isFav ? 'fill-amber-400 text-amber-400' : ''}`} />
                      </button>
                    </div>
                  </div>
                  {title && (
                    <div className={`mb-1 text-[10.5px] leading-relaxed ${isProj ? 'text-sky-700' : 'text-sky-300'}`} data-testid="matched-lesson">
                      直接打开：{title}
                    </div>
                  )}
                  <div className={`mb-1 text-[10px] ${isProj ? 'text-slate-600' : 'text-slate-400'}`}>{plugin.meta.textbookRef}</div>
                  <div className="flex flex-wrap gap-1">
                    <span className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${isProj ? 'bg-slate-100 text-slate-700' : stageBadgeCls}`}>
                      {EDUCATION_STAGE_LABELS[stage]}
                    </span>
                    <span className={`rounded px-1.5 py-0.5 text-[10px] ${isProj ? 'bg-slate-100 text-slate-600' : 'bg-white/5 text-slate-300'}`}>
                      {PHYSICS_DOMAIN_LABELS[domain]}
                    </span>
                    <span className={`rounded px-1.5 py-0.5 text-[10px] ${isProj ? 'bg-sky-50 text-sky-800' : 'bg-sky-400/10 text-sky-200'}`}>
                      {plugin.meta.difficulty}
                    </span>
                  </div>
                </div>
              );
            }

            if (row.kind === 'custom') {
              const { entry, stage, domain } = row;
              const active = activeExternalSimId === entry.id;
              const isFav = favoriteIds.has(entry.id);
              return (
                <div
                  key={row.key}
                  data-testid={`external-card-${entry.id}`}
                  aria-current={active ? 'true' : undefined}
                  role="button"
                  tabIndex={0}
                  onClick={() => handleOpenExternal(entry.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleOpenExternal(entry.id);
                    }
                  }}
                  className={`w-full rounded-xl border p-2.5 text-left transition cursor-pointer ${
                    active ? 'border-emerald-400/80 bg-emerald-400/10' : 'border-emerald-400/20 bg-emerald-950/20 hover:border-emerald-400/50'
                  }`}
                >
                  <div className="mb-1 flex items-start justify-between gap-2">
                    <span className="text-[13px] font-semibold leading-snug text-slate-100">{entry.title}</span>
                    <div className="flex shrink-0 items-center gap-1">
                      <span className="rounded border border-emerald-400/30 bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-200">
                        {entry.kind === 'local-html' ? '本地导入' : '自定义'}
                      </span>
                      <button
                        type="button"
                        aria-label={isFav ? '取消收藏' : '收藏'}
                        onClick={(e) => handleToggleFavorite(entry.id, e)}
                        className="rounded p-0.5 text-slate-400 hover:bg-white/10 hover:text-amber-300 cursor-pointer"
                      >
                        <Star className={`h-3.5 w-3.5 ${isFav ? 'fill-amber-400 text-amber-400' : ''}`} />
                      </button>
                      <button
                        type="button"
                        aria-label={`删除 ${entry.title}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          removeCustomSim(entry.id);
                          setCustomSims(listAllCustomSims());
                        }}
                        className="rounded p-0.5 text-slate-400 hover:bg-rose-500/20 hover:text-rose-300 cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-slate-200">{EDUCATION_STAGE_LABELS[stage]}</span>
                    <span className="rounded bg-white/5 px-1.5 py-0.5 text-[10px] text-slate-300">{PHYSICS_DOMAIN_LABELS[domain]}</span>
                  </div>
                </div>
              );
            }

            const { entry, stage, domain } = row;
            const sourceMeta = EXTERNAL_SOURCES[entry.source];
            const active = activeExternalSimId === entry.id;
            const isReplacement = Boolean(entry.replacesNativeIds?.length);
            const isFav = favoriteIds.has(entry.id);
            return (
              <div
                key={row.key}
                data-testid={`external-card-${entry.id}`}
                aria-current={active ? 'true' : undefined}
                role="button"
                tabIndex={0}
                onClick={() => handleOpenExternal(entry.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleOpenExternal(entry.id);
                  }
                }}
                className={`w-full rounded-xl border p-2 text-left transition cursor-pointer ${
                  active
                    ? isProj
                      ? 'border-sky-500 bg-sky-50'
                      : 'border-sky-400/80 bg-sky-400/15'
                    : isProj
                      ? 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                      : 'border-white/10 bg-slate-950/25 hover:border-white/25 hover:bg-white/5'
                }`}
              >
                <div className="mb-1 flex items-start justify-between gap-2">
                  <span className={`text-[12.5px] font-semibold leading-snug ${isProj ? 'text-slate-900' : 'text-slate-100'}`}>
                    {entry.titleZh}
                  </span>
                  <div className="flex shrink-0 items-center gap-1">
                    <span
                      className={`rounded px-1.5 py-0.5 text-[9px] font-semibold ${
                        isProj ? 'border border-sky-600/25 bg-sky-50 text-sky-800' : sourceMeta.badgeClass
                      }`}
                    >
                      {sourceMeta.shortName}
                    </span>
                    <button
                      type="button"
                      data-testid={`fav-btn-${entry.id}`}
                      aria-label={isFav ? '取消收藏' : '收藏'}
                      onClick={(e) => handleToggleFavorite(entry.id, e)}
                      className={`rounded p-0.5 cursor-pointer ${
                        isProj ? 'text-slate-400 hover:bg-slate-200/70 hover:text-amber-500' : 'text-slate-400 hover:bg-white/10 hover:text-amber-300'
                      }`}
                    >
                      <Star className={`h-3.5 w-3.5 ${isFav ? 'fill-amber-400 text-amber-400' : ''}`} />
                    </button>
                  </div>
                </div>
                <div className={`mb-0.5 truncate text-[10px] ${isProj ? 'text-slate-500' : 'text-slate-500'}`}>{entry.titleEn}</div>
                <div className={`mb-1 text-[10px] ${isProj ? 'text-slate-600' : 'text-slate-400'}`}>{entry.textbookRef}</div>
                <div className="flex flex-wrap gap-1">
                  <span className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${isProj ? 'bg-slate-100 text-slate-700' : 'bg-white/10 text-slate-200'}`}>
                    {EDUCATION_STAGE_LABELS[stage]}
                  </span>
                  <span className={`rounded px-1.5 py-0.5 text-[10px] ${isProj ? 'bg-slate-100 text-slate-600' : 'bg-white/5 text-slate-300'}`}>
                    {PHYSICS_DOMAIN_LABELS[domain]}
                  </span>
                  <span className={`rounded px-1.5 py-0.5 text-[10px] ${isProj ? 'bg-slate-100 text-slate-600' : 'bg-white/5 text-slate-300'}`}>
                    {entry.language === 'zh-CN' ? '中文' : 'EN'}
                  </span>
                  {isReplacement && (
                    <span
                      className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${
                        isProj ? 'border-emerald-600/30 bg-emerald-50 text-emerald-800' : 'border-emerald-400/30 bg-emerald-500/15 text-emerald-300'
                      }`}
                    >
                      已升级替换
                    </span>
                  )}
                </div>
              </div>
            );
          })}

          {filtered.length === 0 && (
            <div className="p-4 text-center text-xs text-slate-300">
              <p role="status">当前筛选条件下暂无匹配模型</p>
              <button
                type="button"
                style={{ minHeight: 40 }}
                className="mt-3 rounded-xl border border-white/20 px-4 font-medium hover:bg-white/10 cursor-pointer"
                onClick={() => {
                  setSearch('');
                  setTrackFilter('all');
                  setSourceFilter('all');
                  setDomainFilter('all');
                  setTagFilter('全部素养');
                  setTextbookFilter('全部教材');
                  setDiffFilter('全部难度');
                }}
              >
                清除筛选
              </button>
            </div>
          )}
        </div>

        {/* Bottom actions: local import + overridden toggle */}
        <div
          className={`shrink-0 space-y-1 border-t px-2.5 py-1.5 ${
            isProj ? 'border-slate-200 bg-slate-50/90' : 'border-white/10 bg-slate-950/50'
          }`}
        >
          <button
            type="button"
            data-testid="btn-open-custom-import"
            onClick={() => setImportOpen(true)}
            className={`flex h-7 w-full items-center justify-center gap-1.5 rounded-lg border text-[11.5px] font-medium cursor-pointer ${
              isProj
                ? 'border-sky-600/40 bg-sky-50 text-sky-800 hover:bg-sky-100'
                : 'border-sky-400/40 bg-sky-500/15 text-sky-200 hover:bg-sky-500/25'
            }`}
          >
            <Plus className="h-3.5 w-3.5" />
            <span>导入本地仿真</span>
          </button>
          <label
            className={`flex cursor-pointer items-center gap-1.5 text-[10.5px] ${
              isProj ? 'text-slate-700 hover:text-slate-950' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <input
              type="checkbox"
              data-testid="catalog-show-overridden"
              checked={showOverridden}
              onChange={(e) => setShowOverridden(e.target.checked)}
              className="h-3.5 w-3.5 accent-sky-600"
            />
            <span>显示已替换的 {OVERRIDDEN_NATIVE_COUNT} 台旧版原生引擎</span>
          </label>
        </div>
      </aside>
      {importOpen && (
        <CustomSimImportModal
          theme={theme}
          onClose={() => setImportOpen(false)}
          onChanged={() => setCustomSims(listAllCustomSims())}
          onImported={(entry) => {
            setCustomSims(listAllCustomSims());
            setImportOpen(false);
            handleOpenExternal(entry.id);
          }}
        />
      )}
    </>
  );
}
