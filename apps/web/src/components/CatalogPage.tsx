import { useMemo, useState } from 'react';
import { ChevronDown, Clock, Plus, Search, SlidersHorizontal, Star, Trash2, X } from 'lucide-react';
import { simulationCatalog } from '@physforge/simulations/catalog';
import type { CurriculumTrack } from '@physforge/simulations/model-tracks';
import type { CurriculumTag } from '@physforge/sim-sdk';
import {
  EDUCATION_STAGE_LABELS,
  EXTERNAL_SIMS_CATALOG,
  EXTERNAL_SOURCES,
  PHYSICS_DOMAIN_LABELS,
  PHYSICS_DOMAIN_ORDER,
  getExternalSourceCounts,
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
import { EXPERIMENT_CATALOG } from '../experiments/experimentCatalog.js';
import {
  DIFFICULTIES,
  STAGE_TABS,
  TAGS,
  TEXTBOOKS,
  computeDomainCounts,
  computeStageCounts,
  countActiveFilters,
  filterCatalogRows,
  getActiveExternalSources,
  groupCatalogRows,
  type CatalogDifficultyFilter,
  type CatalogQuickFilter,
  type CatalogRow,
  type CatalogSourceFilter,
  type CatalogStageFilter,
} from './catalogModel.js';
import './catalog-sidebar.css';

export type { CatalogStageFilter, CatalogSourceFilter, CatalogDifficultyFilter };

interface CatalogPageProps {
  selectedPluginId: string;
  activeExternalSimId: string | null;
  theme?: 'chalkboard' | 'projector';
  sourceFilter?: CatalogSourceFilter;
  onSourceFilterChange?: (value: CatalogSourceFilter) => void;
  onSelectPlugin(id: string, preset?: string): void;
  onSelectExperiment?(experimentId: string): void;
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
  diffFilter: CatalogDifficultyFilter;
  setDiffFilter(value: CatalogDifficultyFilter): void;
}

interface CatalogCardProps {
  row: CatalogRow;
  active: boolean;
  isFavorite: boolean;
  onOpenNative(id: string, preset?: string): void;
  onOpenExternal(id: string): void;
  onToggleFavorite(id: string, e: React.MouseEvent): void;
  onDeleteCustom(id: string, e: React.MouseEvent): void;
}

function CatalogCard({
  row,
  active,
  isFavorite,
  onOpenNative,
  onOpenExternal,
  onToggleFavorite,
  onDeleteCustom,
}: CatalogCardProps) {
  if (row.kind === 'native') {
    const { plugin, preset, title, stage, domain } = row;
    const id = plugin.meta.id;
    return (
      <div
        data-testid={`model-card-${id}`}
        aria-current={active ? 'true' : undefined}
        role="button"
        tabIndex={0}
        onClick={() => onOpenNative(id, preset)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onOpenNative(id, preset);
          }
        }}
        className="pf-cat-card"
      >
        <div className="pf-cat-card-head">
          <span className="pf-cat-card-title">{plugin.meta.title}</span>
          <div className="pf-cat-card-actions">
            <span className="pf-cat-source-badge is-native">原生</span>
            <button
              type="button"
              data-testid={`fav-btn-${id}`}
              aria-label={isFavorite ? '取消收藏' : '收藏'}
              onClick={(e) => onToggleFavorite(id, e)}
              className={`pf-cat-icon-btn ${isFavorite ? 'is-favorited' : ''}`}
            >
              <Star className={isFavorite ? 'fill-current' : ''} />
            </button>
          </div>
        </div>
        {title && (
          <div className="pf-cat-card-matched" data-testid="matched-lesson">
            直接打开：{title}
          </div>
        )}
        <div className="pf-cat-card-ref">{plugin.meta.textbookRef}</div>
        <div className="pf-cat-tags">
          <span className="pf-cat-tag">{EDUCATION_STAGE_LABELS[stage]}</span>
          <span className="pf-cat-tag">{PHYSICS_DOMAIN_LABELS[domain]}</span>
          <span className="pf-cat-tag">{plugin.meta.difficulty}</span>
        </div>
      </div>
    );
  }

  if (row.kind === 'custom') {
    const { entry, stage, domain } = row;
    return (
      <div
        data-testid={`external-card-${entry.id}`}
        aria-current={active ? 'true' : undefined}
        role="button"
        tabIndex={0}
        onClick={() => onOpenExternal(entry.id)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onOpenExternal(entry.id);
          }
        }}
        className="pf-cat-card"
      >
        <div className="pf-cat-card-head">
          <span className="pf-cat-card-title">{entry.title}</span>
          <div className="pf-cat-card-actions">
            <span className="pf-cat-source-badge is-custom">
              {entry.kind === 'local-html' ? '本地导入' : '自定义'}
            </span>
            <button
              type="button"
              data-testid={`fav-btn-${entry.id}`}
              aria-label={isFavorite ? '取消收藏' : '收藏'}
              onClick={(e) => onToggleFavorite(entry.id, e)}
              className={`pf-cat-icon-btn ${isFavorite ? 'is-favorited' : ''}`}
            >
              <Star className={isFavorite ? 'fill-current' : ''} />
            </button>
            <button
              type="button"
              aria-label={`删除 ${entry.title}`}
              onClick={(e) => onDeleteCustom(entry.id, e)}
              className="pf-cat-icon-btn is-danger"
            >
              <Trash2 />
            </button>
          </div>
        </div>
        <div className="pf-cat-tags">
          <span className="pf-cat-tag">{EDUCATION_STAGE_LABELS[stage]}</span>
          <span className="pf-cat-tag">{PHYSICS_DOMAIN_LABELS[domain]}</span>
        </div>
      </div>
    );
  }

  const { entry, stage, domain } = row;
  const sourceMeta = EXTERNAL_SOURCES[entry.source];
  return (
    <div
      data-testid={`external-card-${entry.id}`}
      aria-current={active ? 'true' : undefined}
      role="button"
      tabIndex={0}
      onClick={() => onOpenExternal(entry.id)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpenExternal(entry.id);
        }
      }}
      className="pf-cat-card"
    >
      <div className="pf-cat-card-head">
        <span className="pf-cat-card-title">{entry.titleZh}</span>
        <div className="pf-cat-card-actions">
          <span className="pf-cat-source-badge">{sourceMeta.shortName}</span>
          <button
            type="button"
            data-testid={`fav-btn-${entry.id}`}
            aria-label={isFavorite ? '取消收藏' : '收藏'}
            onClick={(e) => onToggleFavorite(entry.id, e)}
            className={`pf-cat-icon-btn ${isFavorite ? 'is-favorited' : ''}`}
          >
            <Star className={isFavorite ? 'fill-current' : ''} />
          </button>
        </div>
      </div>
      <div className="pf-cat-card-sub">{entry.titleEn}</div>
      <div className="pf-cat-card-ref">{entry.textbookRef}</div>
      <div className="pf-cat-tags">
        <span className="pf-cat-tag">{EDUCATION_STAGE_LABELS[stage]}</span>
        <span className="pf-cat-tag">{PHYSICS_DOMAIN_LABELS[domain]}</span>
        <span className="pf-cat-tag">{entry.language === 'zh-CN' ? '中文' : 'EN'}</span>
        <span className="pf-cat-tag">参考</span>
      </div>
    </div>
  );
}

export default function CatalogPage({
  selectedPluginId,
  activeExternalSimId,
  theme = 'chalkboard',
  sourceFilter: controlledSourceFilter,
  onSourceFilterChange,
  onSelectPlugin,
  onSelectExperiment,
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
  const [localSourceFilter, setLocalSourceFilter] = useState<CatalogSourceFilter>('all');
  const sourceFilter = controlledSourceFilter ?? localSourceFilter;
  const setSourceFilter = onSourceFilterChange ?? setLocalSourceFilter;
  const [domainFilter, setDomainFilter] = useState<'all' | PhysicsDomain>('all');
  const [quickFilter, setQuickFilter] = useState<CatalogQuickFilter>('none');
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>({});
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(() => getFavoriteSimIds());
  const [recentIds, setRecentIds] = useState<string[]>(() => getRecentSimIds());
  const [customSims, setCustomSims] = useState<CustomSimEntry[]>(() => listAllCustomSims());
  const [importOpen, setImportOpen] = useState(false);

  const activeAdvancedCount =
    (textbookFilter !== '全部教材' ? 1 : 0) +
    (tagFilter !== '全部素养' ? 1 : 0) +
    (diffFilter !== '全部难度' ? 1 : 0);

  const activeFilterCount = countActiveFilters({
    search,
    sourceFilter,
    domainFilter,
    quickFilter,
    textbookFilter,
    tagFilter,
    diffFilter,
  });

  const handleToggleFavorite = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setFavoriteIds(new Set(toggleFavoriteSimId(id)));
  };

  const handleDeleteCustom = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    removeCustomSim(id);
    setCustomSims(listAllCustomSims());
  };

  const handleOpenNative = (id: string, preset?: string) => {
    setRecentIds(recordRecentSimId(id));
    onSelectPlugin(id, preset);
  };

  const handleOpenExternal = (id: string) => {
    setRecentIds(recordRecentSimId(id));
    onSelectExternalSim(id);
  };

  const handleSelectTrack = (nextTrack: CatalogStageFilter) => {
    setTrackFilter(nextTrack);
    if ((nextTrack === 'junior' || nextTrack === 'university') && textbookFilter !== '全部教材') {
      setTextbookFilter('全部教材');
    }
  };

  const resetAllFilters = (includeTrack = false) => {
    setSearch('');
    setSourceFilter('all');
    setDomainFilter('all');
    setQuickFilter('none');
    setTextbookFilter('全部教材');
    setTagFilter('全部素养');
    setDiffFilter('全部难度');
    if (includeTrack) setTrackFilter('all');
  };

  const sourceCounts = useMemo(() => getExternalSourceCounts(), []);
  const activeExternalSources = useMemo(() => getActiveExternalSources(sourceCounts), [sourceCounts]);

  const includeExternalInCounts =
    sourceFilter === 'reference' || (sourceFilter !== 'all' && sourceFilter !== 'native');

  const stageCounts = useMemo(
    () =>
      computeStageCounts({
        nativeCatalog: simulationCatalog,
        externalCatalog: EXTERNAL_SIMS_CATALOG,
        customSims,
        includeExternal: includeExternalInCounts,
      }),
    [customSims, includeExternalInCounts]
  );

  const domainCounts = useMemo(
    () =>
      computeDomainCounts({
        nativeCatalog: simulationCatalog,
        externalCatalog: EXTERNAL_SIMS_CATALOG,
        customSims,
        trackFilter,
        sourceFilter,
      }),
    [customSims, trackFilter, sourceFilter]
  );

  const filtered = useMemo(
    () =>
      filterCatalogRows({
        nativeCatalog: simulationCatalog,
        externalCatalog: EXTERNAL_SIMS_CATALOG,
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
      }),
    [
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
    ]
  );

  const sections = useMemo(
    () => groupCatalogRows(filtered, { trackFilter, quickFilter, search }),
    [filtered, trackFilter, quickFilter, search]
  );

  const nativeShown = useMemo(() => filtered.filter((r) => r.kind === 'native').length, [filtered]);
  const externalShown = useMemo(() => filtered.filter((r) => r.kind === 'external').length, [filtered]);
  const customShown = useMemo(() => filtered.filter((r) => r.kind === 'custom').length, [filtered]);

  const matchingExperiments = useMemo(() => {
    if (sourceFilter !== 'all' && sourceFilter !== 'native') return [];
    const q = search.trim().toLowerCase();
    return EXPERIMENT_CATALOG.filter((exp) => {
      if (trackFilter === 'junior' && exp.track !== 'junior') return false;
      if (trackFilter === 'university' && exp.track !== 'competition') return false;
      if (trackFilter === 'textbook' || trackFilter === 'gaokao') return false;
      if (!q) return true;
      return `${exp.code} ${exp.id} ${exp.title} ${exp.question} ${exp.modelId}`.toLowerCase().includes(q);
    });
  }, [sourceFilter, trackFilter, search]);

  const toggleSection = (id: string) => {
    setCollapsedSections((prev) => ({ ...prev, [id]: !prev[id] }));
  };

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
        className={`pf-floating-glass pf-catalog-drawer fixed bottom-0 left-12 top-12 z-40 flex w-80 max-w-[calc(100vw-48px)] flex-col overflow-hidden border-r shadow-2xl backdrop-blur-xl ${
          isProj
            ? 'border-slate-300/80 bg-white/95 text-slate-900'
            : 'border-white/10 bg-slate-900/90 text-slate-100'
        }`}
      >
        <div className="pf-cat-header">
          <div>
            <div>{sourceFilter === 'reference' || (sourceFilter !== 'all' && sourceFilter !== 'native') ? '外部参考库' : '物理仿真目录'}</div>
            <div data-testid="catalog-summary-count">
              {sourceFilter === 'reference' || (sourceFilter !== 'all' && sourceFilter !== 'native')
                ? `参考资源 ${externalShown} 条`
                : `共 ${filtered.length} 项 · 原生 ${nativeShown}${externalShown > 0 ? ` · 扩展参考 ${externalShown}` : ''}${customShown > 0 ? ` · 自定义 ${customShown}` : ''}`}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="收起模型目录"
            className="pf-cat-close-btn"
          >
            <X />
          </button>
        </div>

        <div className="pf-cat-filters">
          <div
            data-testid="catalog-track-tabs"
            className="pf-cat-track-tabs"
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
                  onClick={() => handleSelectTrack(tab.value)}
                  className="pf-cat-track-tab"
                >
                  <span>{tab.label}</span>
                  <span className="pf-cat-track-count">{stageCounts[tab.value]}</span>
                </button>
              );
            })}
          </div>

          <div className="pf-cat-search-wrap">
            <Search className="pf-cat-search-icon" aria-hidden="true" />
            <input
              type="search"
              aria-label="搜索物理模型"
              placeholder="搜中英文名、章节、来源，如：单杆 PhET"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pf-cat-search-input"
            />
            {search.length > 0 && (
              <button
                type="button"
                aria-label="清空搜索"
                onClick={() => setSearch('')}
                className="pf-cat-search-clear"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>

          <div className="pf-cat-select-grid">
            <select
              data-testid="catalog-domain-filter"
              aria-label="按物理学科筛选"
              value={domainFilter}
              onChange={(e) => setDomainFilter(e.target.value as 'all' | PhysicsDomain)}
              className="pf-cat-select"
            >
              <option value="all">全部学科 ({domainCounts.all})</option>
              {PHYSICS_DOMAIN_ORDER.map((dom) => (
                <option key={dom} value={dom}>
                  {PHYSICS_DOMAIN_LABELS[dom]} ({domainCounts[dom]})
                </option>
              ))}
            </select>

            <select
              data-testid="catalog-source-filter"
              aria-label="按来源筛选"
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value as CatalogSourceFilter)}
              className="pf-cat-select"
            >
              <option value="all">原生主目录 ({simulationCatalog.length})</option>
              <option value="reference">外部参考库 ({EXTERNAL_SIMS_CATALOG.length})</option>
              {activeExternalSources.map((src) => (
                <option key={src} value={src}>
                  {EXTERNAL_SOURCES[src].shortName} ({sourceCounts[src]})
                </option>
              ))}
            </select>
          </div>

          <div className="pf-cat-quick-row">
            <button
              type="button"
              data-testid="catalog-filter-favorites"
              aria-pressed={quickFilter === 'favorites'}
              onClick={() => setQuickFilter((q) => (q === 'favorites' ? 'none' : 'favorites'))}
              className="pf-cat-quick-btn is-fav"
            >
              <Star className={quickFilter === 'favorites' ? 'fill-current' : ''} />
              <span>收藏 {favoriteIds.size}</span>
            </button>
            <button
              type="button"
              data-testid="catalog-filter-recent"
              aria-pressed={quickFilter === 'recent'}
              onClick={() => setQuickFilter((q) => (q === 'recent' ? 'none' : 'recent'))}
              className="pf-cat-quick-btn"
            >
              <Clock />
              <span>最近 {recentIds.length}</span>
            </button>
            <button
              type="button"
              data-testid="catalog-toggle-advanced"
              aria-expanded={advancedOpen}
              onClick={() => setAdvancedOpen((v) => !v)}
              className={`pf-cat-quick-btn ${advancedOpen || activeAdvancedCount > 0 ? 'is-active' : ''}`}
            >
              <SlidersHorizontal />
              <span>筛选{activeAdvancedCount > 0 ? `(${activeAdvancedCount})` : ''}</span>
              <ChevronDown className={`transition-transform ${advancedOpen ? 'rotate-180' : ''}`} />
            </button>
            {activeFilterCount > 0 && (
              <button
                type="button"
                data-testid="catalog-reset-filters"
                onClick={() => resetAllFilters(false)}
                className="pf-cat-quick-btn pf-cat-reset-btn"
              >
                重置
              </button>
            )}
          </div>

          {advancedOpen && (
            <div className="pf-cat-advanced">
              <select
                aria-label="按教材分册筛选"
                value={textbookFilter}
                onChange={(e) => setTextbookFilter(e.target.value)}
                className="pf-cat-select"
              >
                {TEXTBOOKS.map((textbook) => (
                  <option key={textbook} value={textbook}>
                    {textbook}
                  </option>
                ))}
              </select>

              <div className="pf-cat-select-grid">
                <select
                  aria-label="按教学难度筛选"
                  value={diffFilter}
                  onChange={(e) => setDiffFilter(e.target.value as CatalogDifficultyFilter)}
                  className="pf-cat-select"
                >
                  {DIFFICULTIES.map((difficulty) => (
                    <option key={difficulty} value={difficulty}>
                      {difficulty}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="按核心素养筛选"
                  value={tagFilter}
                  onChange={(e) => setTagFilter(e.target.value as '全部素养' | CurriculumTag)}
                  className="pf-cat-select"
                >
                  {TAGS.map((tag) => (
                    <option key={tag} value={tag}>
                      {tag === '全部素养' ? '全部素养（仅原生）' : tag}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}
        </div>

        <div className="pf-cat-list">
          {matchingExperiments.length > 0 && onSelectExperiment && (
            <section className="pf-cat-section" aria-label="V6 教学实验入口">
              <button
                type="button"
                aria-expanded={!collapsedSections['v6-experiments']}
                onClick={() => toggleSection('v6-experiments')}
                className="pf-cat-section-header"
              >
                <span className="pf-cat-section-title">
                  <ChevronDown
                    className={`pf-cat-section-chevron ${collapsedSections['v6-experiments'] ? 'is-collapsed' : ''}`}
                  />
                  <span>教学实验（初中 / 竞赛）</span>
                </span>
                <span className="pf-cat-section-count">{matchingExperiments.length}</span>
              </button>
              {!collapsedSections['v6-experiments'] && (
                <div className="pf-cat-section-body">
                  {matchingExperiments.map((exp) => (
                    <div
                      key={exp.id}
                      data-testid={`experiment-card-${exp.id}`}
                      role="button"
                      tabIndex={0}
                      onClick={() => onSelectExperiment(exp.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onSelectExperiment(exp.id);
                        }
                      }}
                      className="pf-cat-card"
                    >
                      <div className="pf-cat-card-head">
                        <span className="pf-cat-card-title">{exp.code} · {exp.title}</span>
                        <span className="pf-cat-source-badge is-native">{exp.track === 'junior' ? '初中实验' : '竞赛实验'}</span>
                      </div>
                      <div className="pf-cat-card-ref">{exp.question}</div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
          {sections.map((section) => {
            const collapsed = Boolean(collapsedSections[section.id]);
            return (
              <section key={section.id} className="pf-cat-section" aria-label={section.label}>
                <button
                  type="button"
                  aria-expanded={!collapsed}
                  onClick={() => toggleSection(section.id)}
                  className="pf-cat-section-header"
                >
                  <span className="pf-cat-section-title">
                    <ChevronDown
                      className={`pf-cat-section-chevron ${collapsed ? 'is-collapsed' : ''}`}
                    />
                    <span>{section.label}</span>
                  </span>
                  <span className="pf-cat-section-count">{section.count}</span>
                </button>
                {!collapsed && (
                  <div className="pf-cat-section-body">
                    {section.rows.map((row) => {
                      const itemId = row.kind === 'native' ? row.plugin.meta.id : row.entry.id;
                      const active =
                        row.kind === 'native'
                          ? !activeExternalSimId && itemId === selectedPluginId
                          : activeExternalSimId === itemId;
                      return (
                        <CatalogCard
                          key={row.key}
                          row={row}
                          active={active}
                          isFavorite={favoriteIds.has(itemId)}
                          onOpenNative={handleOpenNative}
                          onOpenExternal={handleOpenExternal}
                          onToggleFavorite={handleToggleFavorite}
                          onDeleteCustom={handleDeleteCustom}
                        />
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}

          {filtered.length === 0 && (
            <div className="pf-cat-empty">
              <p role="status">当前筛选条件下暂无匹配模型</p>
              <button
                type="button"
                className="pf-cat-empty-reset"
                onClick={() => resetAllFilters(true)}
              >
                清除筛选
              </button>
            </div>
          )}
        </div>

        <div className="pf-cat-footer">
          <button
            type="button"
            data-testid="btn-open-custom-import"
            onClick={() => setImportOpen(true)}
            className="pf-cat-import-btn"
          >
            <Plus />
            <span>导入本地仿真</span>
          </button>
          <button
            type="button"
            data-testid="catalog-toggle-reference-lib"
            onClick={() => setSourceFilter(sourceFilter === 'reference' ? 'all' : 'reference')}
            className="pf-cat-overridden-label cursor-pointer border-0 bg-transparent p-0 text-left"
          >
            <span>
              {sourceFilter === 'reference'
                ? `← 返回原生主目录 (${simulationCatalog.length})`
                : `查看外部参考库 (${EXTERNAL_SIMS_CATALOG.length} · 需联网)`}
            </span>
          </button>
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
