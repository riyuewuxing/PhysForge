import { describe, expect, it } from 'vitest';
import { simulationCatalog } from '@physforge/simulations/catalog';
import {
  EXTERNAL_SIMS_CATALOG,
  EDUCATION_STAGE_LABELS,
  getExternalSourceCounts,
  isNativeOverridden,
} from '../external/externalSimsCatalog.js';
import type { CustomSimEntry } from '../external/customSimStore.js';
import {
  DIFFICULTIES,
  STAGE_TABS,
  computeDomainCounts,
  computeStageCounts,
  countActiveFilters,
  filterCatalogRows,
  getActiveExternalSources,
  groupCatalogRows,
} from './catalogModel.js';

const sampleCustomSims: readonly CustomSimEntry[] = [
  {
    id: 'ext:custom:local-demo-1',
    title: '自定义摆动实验',
    kind: 'local-html',
    url: 'blob:demo-1',
    stage: 'textbook',
    domain: 'mechanics',
    addedAt: '2026-12-01T00:00:00.000Z',
    fileName: 'pendulum.html',
  },
  {
    id: 'ext:custom:url-demo-2',
    title: '自定义光学沙盒',
    kind: 'url',
    url: 'https://example.com/optics',
    stage: 'junior',
    domain: 'optics',
    addedAt: '2026-12-02T00:00:00.000Z',
  },
];

const defaultFilterBase = {
  nativeCatalog: simulationCatalog,
  externalCatalog: EXTERNAL_SIMS_CATALOG,
  customSims: [] as readonly CustomSimEntry[],
  search: '',
  trackFilter: 'all' as const,
  sourceFilter: 'all' as const,
  domainFilter: 'all' as const,
  textbookFilter: '全部教材',
  tagFilter: '全部素养' as const,
  diffFilter: '全部难度' as const,
  showOverridden: false,
  quickFilter: 'none' as const,
  favoriteIds: new Set<string>(),
  recentIds: [] as readonly string[],
};

describe('catalogModel', () => {
  it('uses unified Chinese education stage labels and 5 parallel stage tabs', () => {
    expect(EDUCATION_STAGE_LABELS).toEqual({
      junior: '初中物理',
      textbook: '高中同步',
      gaokao: '高考专题',
      university: '大学·竞赛',
    });
    expect(STAGE_TABS.map((t) => `${t.value}:${t.label}`)).toEqual([
      'all:全部',
      'junior:初中',
      'textbook:高中',
      'gaokao:高考',
      'university:竞赛',
    ]);
    expect(DIFFICULTIES).toEqual([
      '全部难度',
      '启蒙探究',
      '基础新授',
      '高三一轮',
      '压轴专题',
      '大学拓展',
    ]);
  });

  it('computes 5-track stage counts accurately with showOverridden and customSims', () => {
    const retainedNative = simulationCatalog.filter((e) => !isNativeOverridden(e.meta.id)).length;
    const base = computeStageCounts({
      nativeCatalog: simulationCatalog,
      externalCatalog: EXTERNAL_SIMS_CATALOG,
      customSims: [],
      showOverridden: false,
    });
    expect(base.all).toBe(retainedNative + EXTERNAL_SIMS_CATALOG.length);
    expect(base.junior + base.textbook + base.gaokao + base.university).toBe(base.all);

    const withOverridden = computeStageCounts({
      nativeCatalog: simulationCatalog,
      externalCatalog: EXTERNAL_SIMS_CATALOG,
      customSims: [],
      showOverridden: true,
    });
    expect(withOverridden.all).toBe(simulationCatalog.length + EXTERNAL_SIMS_CATALOG.length);
    expect(withOverridden.all - base.all).toBe(33);

    const withCustom = computeStageCounts({
      nativeCatalog: simulationCatalog,
      externalCatalog: EXTERNAL_SIMS_CATALOG,
      customSims: sampleCustomSims,
      showOverridden: false,
    });
    expect(withCustom.all).toBe(base.all + 2);
    expect(withCustom.textbook).toBe(base.textbook + 1);
    expect(withCustom.junior).toBe(base.junior + 1);
  });

  it('filters out zero-count external sources such as geogebra', () => {
    const counts = getExternalSourceCounts();
    expect(counts.geogebra).toBe(0);
    const active = getActiveExternalSources(counts);
    expect(active).not.toContain('geogebra');
    expect(active).toEqual(['phet', 'myphysicslab', 'ray-optics', 'falstad']);
  });

  it('supports all 5 difficulty levels including 启蒙探究 and 大学拓展', () => {
    const juniorRows = filterCatalogRows({ ...defaultFilterBase, diffFilter: '启蒙探究' });
    expect(juniorRows.length).toBeGreaterThan(0);
    expect(juniorRows.every((r) => r.kind === 'external' && r.entry.difficulty === '启蒙探究')).toBe(true);

    const uniRows = filterCatalogRows({ ...defaultFilterBase, diffFilter: '大学拓展' });
    expect(uniRows.length).toBeGreaterThan(0);
    expect(uniRows.every((r) => r.kind === 'external' && r.entry.difficulty === '大学拓展')).toBe(true);

    for (const diff of ['基础新授', '高三一轮', '压轴专题'] as const) {
      const rows = filterCatalogRows({ ...defaultFilterBase, diffFilter: diff });
      expect(rows.length, `difficulty=${diff}`).toBeGreaterThan(0);
    }
  });

  it('matches textbook track via synonym searches 课本, 高中, and 高中同步', () => {
    const textbookOnlyCount = filterCatalogRows({ ...defaultFilterBase, trackFilter: 'textbook' }).length;
    for (const q of ['课本', '高中', '高中同步']) {
      const rows = filterCatalogRows({ ...defaultFilterBase, search: q });
      const textbookHits = rows.filter((r) => r.stage === 'textbook').length;
      expect(textbookHits, `query=${q}`).toBe(textbookOnlyCount);
    }
  });

  it('groups rows correctly across all 5 browse views and custom sims', () => {
    const allRows = filterCatalogRows({ ...defaultFilterBase, customSims: sampleCustomSims });
    const allSections = groupCatalogRows(allRows, { trackFilter: 'all', quickFilter: 'none', search: '' });
    expect(allSections[0]?.id).toBe('custom');
    expect(allSections[0]?.label).toBe('自定义导入');
    expect(allSections.slice(1).map((s) => s.label)).toEqual([
      '初中物理',
      '高中同步',
      '高考专题',
      '大学·竞赛',
    ]);

    const textbookRows = filterCatalogRows({ ...defaultFilterBase, trackFilter: 'textbook' });
    const textbookSections = groupCatalogRows(textbookRows, {
      trackFilter: 'textbook',
      quickFilter: 'none',
      search: '',
    });
    expect(textbookSections.length).toBeGreaterThan(0);
    expect(textbookSections.every((s) => s.id.startsWith('book-'))).toBe(true);
    expect(textbookSections.some((s) => s.label === '必修第一册')).toBe(true);

    const gaokaoRows = filterCatalogRows({ ...defaultFilterBase, trackFilter: 'gaokao' });
    const gaokaoSections = groupCatalogRows(gaokaoRows, {
      trackFilter: 'gaokao',
      quickFilter: 'none',
      search: '',
    });
    expect(gaokaoSections.length).toBeGreaterThan(0);
    expect(gaokaoSections.every((s) => s.id.startsWith('book-'))).toBe(true);

    const juniorRows = filterCatalogRows({ ...defaultFilterBase, trackFilter: 'junior' });
    const juniorSections = groupCatalogRows(juniorRows, {
      trackFilter: 'junior',
      quickFilter: 'none',
      search: '',
    });
    expect(juniorSections.length).toBeGreaterThan(0);
    expect(juniorSections.every((s) => s.id.startsWith('domain-'))).toBe(true);

    const uniRows = filterCatalogRows({ ...defaultFilterBase, trackFilter: 'university' });
    const uniSections = groupCatalogRows(uniRows, {
      trackFilter: 'university',
      quickFilter: 'none',
      search: '',
    });
    expect(uniSections.length).toBeGreaterThan(0);
    expect(uniSections.every((s) => s.id.startsWith('domain-'))).toBe(true);

    const searchRows = filterCatalogRows({
      ...defaultFilterBase,
      customSims: sampleCustomSims,
      search: '光学',
    });
    const searchSections = groupCatalogRows(searchRows, {
      trackFilter: 'all',
      quickFilter: 'none',
      search: '光学',
    });
    expect(searchSections).toHaveLength(1);
    expect(searchSections[0]?.id).toBe('search');
    expect(searchSections[0]?.rows[0]?.kind).toBe('custom');
  });

  it('orders favorites and recent quick views strictly (recent most-recent-first)', () => {
    const id1 = 'ext:ray-optics:sandbox';
    const id2 = 'em-induction-double-rod';
    const id3 = 'ext:phet:faradays-electromagnetic-lab';

    const favRows = filterCatalogRows({
      ...defaultFilterBase,
      quickFilter: 'favorites',
      favoriteIds: new Set([id1, id2]),
    });
    expect(favRows).toHaveLength(2);
    const favSections = groupCatalogRows(favRows, {
      trackFilter: 'all',
      quickFilter: 'favorites',
      search: '',
    });
    expect(favSections).toHaveLength(1);
    expect(favSections[0]?.label).toBe('我的收藏');

    const recentRows = filterCatalogRows({
      ...defaultFilterBase,
      quickFilter: 'recent',
      recentIds: [id3, id1, id2],
    });
    expect(recentRows.map((r) => (r.kind === 'native' ? r.plugin.meta.id : r.entry.id))).toEqual([
      id3,
      id1,
      id2,
    ]);
    const recentSections = groupCatalogRows(recentRows, {
      trackFilter: 'all',
      quickFilter: 'recent',
      search: '',
    });
    expect(recentSections).toHaveLength(1);
    expect(recentSections[0]?.label).toBe('最近打开');
    expect(groupCatalogRows([], { trackFilter: 'all', quickFilter: 'recent', search: '' })).toEqual([]);
  });

  it('computes active filter counts and real-time domain counts', () => {
    expect(
      countActiveFilters({
        search: '',
        sourceFilter: 'all',
        domainFilter: 'all',
        quickFilter: 'none',
        textbookFilter: '全部教材',
        tagFilter: '全部素养',
        diffFilter: '全部难度',
      })
    ).toBe(0);

    expect(
      countActiveFilters({
        search: ' 牛顿 ',
        sourceFilter: 'phet',
        domainFilter: 'mechanics',
        quickFilter: 'favorites',
        textbookFilter: '必修第一册',
        tagFilter: '科学思维',
        diffFilter: '启蒙探究',
      })
    ).toBe(7);

    const domainCounts = computeDomainCounts({
      nativeCatalog: simulationCatalog,
      externalCatalog: EXTERNAL_SIMS_CATALOG,
      customSims: sampleCustomSims,
      trackFilter: 'all',
      sourceFilter: 'all',
      showOverridden: false,
    });
    const domainSum =
      domainCounts.mechanics +
      domainCounts.electromagnetism +
      domainCounts.circuits +
      domainCounts.optics +
      domainCounts.waves +
      domainCounts.thermodynamics +
      domainCounts.modern +
      domainCounts.astrophysics;
    expect(domainSum).toBe(domainCounts.all);
    expect(domainCounts.optics).toBeGreaterThan(0);

    const rayOpticsDomains = computeDomainCounts({
      nativeCatalog: simulationCatalog,
      externalCatalog: EXTERNAL_SIMS_CATALOG,
      customSims: sampleCustomSims,
      trackFilter: 'all',
      sourceFilter: 'ray-optics',
      showOverridden: false,
    });
    expect(rayOpticsDomains.optics).toBe(rayOpticsDomains.all);
    expect(rayOpticsDomains.mechanics).toBe(0);
  });
});
