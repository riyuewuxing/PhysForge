import { describe, expect, it } from 'vitest';
import { simulationCatalog } from '@physforge/simulations/catalog';
import { MODEL_GUIDES, getModelGuide } from './modelGuides.js';

describe('MODEL_GUIDES coverage for all catalog models', () => {
  it('provides non-empty structured guidance for every catalog model', () => {
    expect(simulationCatalog.length).toBeGreaterThanOrEqual(43);
    const missing: string[] = [];
    for (const entry of simulationCatalog) {
      const guide = getModelGuide(entry.meta.id);
      if (!guide) {
        missing.push(entry.meta.id);
        continue;
      }
      expect(guide.what.trim().length, `${entry.meta.id}.what`).toBeGreaterThan(15);
      expect(guide.why.trim().length, `${entry.meta.id}.why`).toBeGreaterThan(15);
      expect(guide.observe.trim().length, `${entry.meta.id}.observe`).toBeGreaterThan(15);
      expect(guide.interact.trim().length, `${entry.meta.id}.interact`).toBeGreaterThan(10);
    }
    expect(missing).toEqual([]);
  });

  it('contains no orphan model IDs outside the catalog', () => {
    const validIds = new Set(simulationCatalog.map((entry) => entry.meta.id));
    const orphans = Object.keys(MODEL_GUIDES).filter((id) => !validIds.has(id));
    expect(orphans).toEqual([]);
  });
});
