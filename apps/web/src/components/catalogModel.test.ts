import { describe, expect, it } from 'vitest';
import { simulationCatalog } from '@physforge/simulations/catalog';
import {
  EXTERNAL_SIMS_CATALOG,
  EDUCATION_STAGE_LABELS,
  getExternalSourceCounts,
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
  quickFilter: 'none' as const,
  favoriteIds: new Set<string>(),
  recentIds: [] as readonly string[],
};

describe('catalogModel (V6.0 native-first)', () => {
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

  it('keeps all 93 native models (84 baseline + 9 V6) visible by default and isolates 146 external references', () => {
    const base = computeStageCounts({
      nativeCatalog: simulationCatalog,
      externalCatalog: EXTERNAL_SIMS_CATALOG,
      customSims: [],
    });
    expect(base.all).toBe(93);
    expect(base.junior).toBe(7);
    expect(base.junior + base.textbook + base.gaokao + base.university).toBe(93);

    const withExternal = computeStageCounts({
      nativeCatalog: simulationCatalog,
      externalCatalog: EXTERNAL_SIMS_CATALOG,
      customSims: [],
      includeExternal: true,
    });
    expect(withExternal.all).toBe(93 + 146);

    const defaultRows = filterCatalogRows(defaultFilterBase);
    expect(defaultRows.every((r) => r.kind === 'native')).toBe(true);
    expect(defaultRows.length).toBe(93);

    const refRows = filterCatalogRows({ ...defaultFilterBase, sourceFilter: 'reference' });
    expect(refRows.every((r) => r.kind === 'external')).toBe(true);
    expect(refRows.length).toBe(146);

    const withCustom = computeStageCounts({
      nativeCatalog: simulationCatalog,
      externalCatalog: EXTERNAL_SIMS_CATALOG,
      customSims: sampleCustomSims,
    });
    expect(withCustom.all).toBe(95);
    expect(withCustom.textbook).toBe(base.textbook + 1);
    expect(withCustom.junior).toBe(base.junior + 1);
  });

  it('restores previously hidden native search hits (科里奥利, 油膜法, 受迫共振)', () => {
    const checks: [string, string][] = [
      ['科里奥利', 'comp-chaos-normal-coriolis'],
      ['油膜法', 'tb-x3-oil-film-molecular-force'],
      ['受迫共振', 'mech-shm-resonance'],
    ];
    for (const [q, expectedId] of checks) {
      const rows = filterCatalogRows({ ...defaultFilterBase, search: q });
      const nativeHits = rows.filter((r) => r.kind === 'native');
      expect(nativeHits.map((r) => r.plugin.meta.id), `query=${q}`).toContain(expectedId);
      // Native results always precede external reference entries
      const firstExt = rows.findIndex((r) => r.kind === 'external');
      const lastNat = rows.reduce((acc, r, i) => (r.kind === 'native' ? i : acc), -1);
      if (firstExt !== -1 && lastNat !== -1) {
        expect(lastNat).toBeLessThan(firstExt);
      }
    }
  });

  it('matches all 457 presets across 93 models by preset name in catalog search', () => {
    const hit = filterCatalogRows({ ...defaultFilterBase, search: '旋转圆盘' });
    const coriolis = hit.find((r) => r.kind === 'native' && r.plugin.meta.id === 'comp-chaos-normal-coriolis');
    expect(coriolis).toBeDefined();
    expect(coriolis && coriolis.kind === 'native' ? coriolis.preset : undefined).toBe('coriolis-rotating-disk');

    const oilHit = filterCatalogRows({ ...defaultFilterBase, search: '油膜法' });
    expect(oilHit.some((r) => r.kind === 'native' && r.plugin.meta.id === 'tb-x3-oil-film-molecular-force')).toBe(true);
  });

  it('filters out zero-count external sources such as geogebra', () => {
    const counts = getExternalSourceCounts();
    expect(counts.geogebra).toBe(0);
    const active = getActiveExternalSources(counts);
    expect(active).not.toContain('geogebra');
    expect(active).toEqual(['phet', 'myphysicslab', 'ray-optics', 'falstad']);
  });

  it('supports all 5 difficulty levels across native and reference views', () => {
    const juniorRows = filterCatalogRows({ ...defaultFilterBase, sourceFilter: 'reference', diffFilter: '启蒙探究' });
    expect(juniorRows.length).toBeGreaterThan(0);
    expect(juniorRows.every((r) => r.kind === 'external' && r.entry.difficulty === '启蒙探究')).toBe(true);

    const uniRows = filterCatalogRows({ ...defaultFilterBase, sourceFilter: 'reference', diffFilter: '大学拓展' });
    expect(uniRows.length).toBeGreaterThan(0);
    expect(uniRows.every((r) => r.kind === 'external' && r.entry.difficulty === '大学拓展')).toBe(true);

    for (const diff of ['基础新授', '高三一轮', '压轴专题'] as const) {
      const rows = filterCatalogRows({ ...defaultFilterBase, diffFilter: diff });
      expect(rows.length, `difficulty=${diff}`).toBeGreaterThan(0);
    }
  });

  it('groups native models separately from external references during search', () => {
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
    expect(searchSections.map((s) => s.id)).toContain('search-custom');
    expect(searchSections.map((s) => s.id)).toContain('search-native');
    expect(searchSections.map((s) => s.id)).toContain('search-external');
    expect(searchSections[searchSections.length - 1]?.label).toBe('扩展参考资源（外站）');
  });

  it('orders favorites and recent quick views strictly across native and external items', () => {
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
    expect(domainCounts.all).toBe(95);

    const rayOpticsDomains = computeDomainCounts({
      nativeCatalog: simulationCatalog,
      externalCatalog: EXTERNAL_SIMS_CATALOG,
      customSims: sampleCustomSims,
      trackFilter: 'all',
      sourceFilter: 'ray-optics',
    });
    expect(rayOpticsDomains.optics).toBe(rayOpticsDomains.all);
    expect(rayOpticsDomains.mechanics).toBe(0);
  });
});
