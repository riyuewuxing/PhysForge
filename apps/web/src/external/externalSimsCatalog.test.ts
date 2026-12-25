import { describe, expect, it } from 'vitest';
import { simulationCatalog } from '@physforge/simulations/catalog';
import {
  EXTERNAL_SIMS_CATALOG,
  EXTERNAL_SOURCES,
  NATIVE_OVERRIDE_MAP,
  NATIVE_OVERRIDE_RECORDS,
  getExternalSimById,
  getExternalSourceCounts,
  getNativePhysicsDomain,
  isNativeOverridden,
} from './externalSimsCatalog.js';

describe('V5 external simulations catalog & native override integrity', () => {
  it('contains >= 135 verified modern HTML5 external simulations across 4 active sources', () => {
    const counts = getExternalSourceCounts();
    expect(counts.phet).toBe(56);
    expect(counts.myphysicslab).toBe(50);
    expect(counts['ray-optics']).toBeGreaterThanOrEqual(12);
    expect(counts.falstad).toBeGreaterThanOrEqual(20);
    expect(EXTERNAL_SIMS_CATALOG.length).toBeGreaterThanOrEqual(135);
    expect(EXTERNAL_SIMS_CATALOG.length).toBe(
      counts.phet + counts.myphysicslab + counts['ray-optics'] + counts.falstad + counts.geogebra
    );
  });

  it('guarantees unique IDs, valid HTTPS URLs, Chinese metadata, and zero Java Applets', () => {
    const seen = new Set<string>();
    const forbiddenAppletPattern = /(-java\/|\.jar\b|\.class\b|\/e-[a-z0-9-]+\.html|\/java\/)/i;

    for (const entry of EXTERNAL_SIMS_CATALOG) {
      expect(seen.has(entry.id), `duplicate id ${entry.id}`).toBe(false);
      seen.add(entry.id);

      expect(entry.id.startsWith(`ext:${entry.source}:`), `${entry.id} prefix`).toBe(true);
      expect(entry.url.startsWith('https://'), `${entry.id} https`).toBe(true);
      expect(forbiddenAppletPattern.test(entry.url), `${entry.id} must not be Java Applet: ${entry.url}`).toBe(false);
      expect(entry.titleZh.trim().length, `${entry.id} titleZh`).toBeGreaterThan(2);
      expect(entry.titleEn.trim().length, `${entry.id} titleEn`).toBeGreaterThan(2);
      expect(entry.summary.trim().length, `${entry.id} summary`).toBeGreaterThan(10);
      expect(entry.license, `${entry.id} license`).toBe(EXTERNAL_SOURCES[entry.source].license);
      expect(entry.highlights.length, `${entry.id} highlights`).toBeGreaterThanOrEqual(2);
      expect(entry.teachingTips.length, `${entry.id} teachingTips`).toBeGreaterThanOrEqual(1);

      if (entry.source === 'phet') {
        expect(entry.url.endsWith('_zh_CN.html'), `${entry.id} must use zh_CN HTML5`).toBe(true);
        expect(entry.language).toBe('zh-CN');
      }
      if (entry.source === 'ray-optics') {
        expect(entry.url.includes('?zh-CN'), `${entry.id} must use zh-CN`).toBe(true);
        expect(entry.language).toBe('zh-CN');
      }
      if (entry.relatedExternalIds) {
        for (const rel of entry.relatedExternalIds) {
          expect(getExternalSimById(rel), `${entry.id} related ${rel}`).toBeDefined();
        }
      }
    }
  });

  it('enforces 33 overridden + 60 retained = 93 native models (84 baseline + 9 V6) with zero orphan IDs', () => {
    const nativeIds = new Set(simulationCatalog.map((entry) => entry.meta.id));
    expect(nativeIds.size).toBe(93);
    expect(NATIVE_OVERRIDE_RECORDS.length).toBe(33);

    const bySource = { phet: 0, falstad: 0, myphysicslab: 0, 'ray-optics': 0, geogebra: 0 };
    const seenNative = new Set<string>();

    for (const rec of NATIVE_OVERRIDE_RECORDS) {
      expect(seenNative.has(rec.nativeId), `duplicate native override ${rec.nativeId}`).toBe(false);
      seenNative.add(rec.nativeId);

      expect(nativeIds.has(rec.nativeId), `orphan nativeId ${rec.nativeId}`).toBe(true);
      const ext = getExternalSimById(rec.externalId);
      expect(ext, `missing target externalId ${rec.externalId}`).toBeDefined();
      expect(ext!.source, `source mismatch for ${rec.nativeId}`).toBe(rec.source);
      expect(ext!.replacesNativeIds ?? [], `${rec.externalId}.replacesNativeIds`).toContain(rec.nativeId);
      bySource[rec.source] += 1;
    }

    expect(bySource.phet).toBe(22);
    expect(bySource.falstad).toBe(5);
    expect(bySource.myphysicslab).toBe(4);
    expect(bySource['ray-optics']).toBe(2);

    // Reverse check: every replacesNativeIds claim on external sims matches NATIVE_OVERRIDE_MAP
    for (const ext of EXTERNAL_SIMS_CATALOG) {
      for (const nid of ext.replacesNativeIds ?? []) {
        expect(NATIVE_OVERRIDE_MAP[nid], `${ext.id} replaces ${nid}`).toBe(ext.id);
      }
    }

    const overriddenCount = simulationCatalog.filter((e) => isNativeOverridden(e.meta.id)).length;
    const retainedCount = simulationCatalog.filter((e) => !isNativeOverridden(e.meta.id)).length;
    expect(overriddenCount).toBe(33);
    expect(retainedCount).toBe(60);
    expect(overriddenCount + retainedCount).toBe(simulationCatalog.length);

    // Explicitly verify tb-x1-polarization-fiber is retained (polarization & Malus's law)
    expect(isNativeOverridden('tb-x1-polarization-fiber')).toBe(false);
  });

  it('assigns valid physics domains for all 84 native models', () => {
    const validDomains = new Set([
      'mechanics',
      'electromagnetism',
      'circuits',
      'optics',
      'waves',
      'thermodynamics',
      'modern',
      'astrophysics',
    ]);
    for (const entry of simulationCatalog) {
      expect(validDomains.has(getNativePhysicsDomain(entry.meta.id))).toBe(true);
    }
  });
});
