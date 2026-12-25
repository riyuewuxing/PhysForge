import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  LEGACY_MODEL_ALIASES,
  resolveCanonicalModelId,
  simulationCatalog,
} from '../simulations/catalog.js';
import { simulationPlugins } from '../simulations/registry.js';
import { assertCatalogIntegrity, HISTORICAL_43_CORE_IDS } from './vaultIntegrity.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const baselinePath = path.resolve(__dirname, '../docs/v6/BASELINE_99786679d.json');
const baseline = JSON.parse(fs.readFileSync(baselinePath, 'utf8')) as {
  native: { id: string }[];
  legacyAliases: Record<string, string>;
};

const baseInput = () => ({
  catalog: simulationCatalog,
  registryIds: simulationPlugins.map((p) => p.meta.id),
  legacyAliases: LEGACY_MODEL_ALIASES,
  resolveCanonical: resolveCanonicalModelId,
  baselineNativeIds: baseline.native.map((n) => n.id),
  historicalCoreIds: HISTORICAL_43_CORE_IDS,
});

describe('verify-vault catalog integrity (Review 03)', () => {
  it('passes for live catalog, registry, aliases, historical 43 core, and 84 baseline subset', () => {
    const report = assertCatalogIntegrity(baseInput());
    expect(report.catalogCount).toBe(report.registryCount);
    expect(report.historical43Covered).toBe(43);
    expect(report.baselineCovered).toBe(84);
    expect(report.aliasCount).toBe(Object.keys(baseline.legacyAliases).length);
  });

  it('rejects duplicate IDs in catalog or registry', () => {
    const input = baseInput();
    expect(() =>
      assertCatalogIntegrity({
        ...input,
        catalog: [...input.catalog, input.catalog[0]!],
      })
    ).toThrow(/Duplicate canonical IDs in simulationCatalog/);

    expect(() =>
      assertCatalogIntegrity({
        ...input,
        registryIds: [...input.registryIds, input.registryIds[0]!],
      })
    ).toThrow(/Duplicate canonical IDs in simulationPlugins/);
  });

  it('rejects catalog/registry set mismatch', () => {
    const input = baseInput();
    expect(() =>
      assertCatalogIntegrity({
        ...input,
        registryIds: input.registryIds.slice(1),
      })
    ).toThrow(/set mismatch/);

    expect(() =>
      assertCatalogIntegrity({
        ...input,
        catalog: input.catalog.slice(1),
      })
    ).toThrow(/set mismatch/);
  });

  it('rejects missing historical 43 core ID or missing baseline 84 ID', () => {
    const input = baseInput();
    const droppedCore = input.catalog.filter((c) => c.meta.id !== 'comp-relativity-quantum-tunneling');
    const droppedCoreReg = input.registryIds.filter((id) => id !== 'comp-relativity-quantum-tunneling');
    expect(() =>
      assertCatalogIntegrity({
        ...input,
        catalog: droppedCore,
        registryIds: droppedCoreReg,
      })
    ).toThrow(/Missing historical 43-unit core models/);

    const droppedTb = input.catalog.filter((c) => c.meta.id !== 'tb-b1-hooke-spring');
    const droppedTbReg = input.registryIds.filter((id) => id !== 'tb-b1-hooke-spring');
    expect(() =>
      assertCatalogIntegrity({
        ...input,
        catalog: droppedTb,
        registryIds: droppedTbReg,
      })
    ).toThrow(/Missing baseline V6 canonical models/);
  });

  it('rejects broken alias resolution, alias collision, or empty textbookRef', () => {
    const input = baseInput();
    expect(() =>
      assertCatalogIntegrity({
        ...input,
        resolveCanonical: () => 'nonexistent-model',
      })
    ).toThrow(/Alias resolver mismatch/);

    expect(() =>
      assertCatalogIntegrity({
        ...input,
        legacyAliases: { 'builder-circuit-mna': 'builder-optics-ray' },
      })
    ).toThrow(/collides with canonical model ID/);

    const badRef = input.catalog.map((c, idx) =>
      idx === 0 ? { meta: { ...c.meta, textbookRef: '   ' } } : c
    );
    expect(() =>
      assertCatalogIntegrity({
        ...input,
        catalog: badRef,
      })
    ).toThrow(/empty textbookRef/);
  });
});
