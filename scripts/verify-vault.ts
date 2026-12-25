import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizeToSceneDsl } from '../packages/ai-copilot/src/index.js';
import {
  WorkspaceVaultStore,
  searchGlobalEntries,
  type BuiltinPresetAsset,
  type GlobalSearchEntry
} from '../packages/workspace-vault/src/index.js';
import {
  LEGACY_MODEL_ALIASES,
  resolveCanonicalModelId,
  simulationCatalog
} from '../simulations/catalog.js';
import { simulationPlugins } from '../simulations/registry.js';
import { assertCatalogIntegrity } from './vaultIntegrity.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const presetsRoot = path.resolve(__dirname, '../content/presets');
const baselinePath = path.resolve(__dirname, '../docs/v6/BASELINE_99786679d.json');

interface BaselineSnapshot {
  readonly native: readonly { readonly id: string }[];
  readonly legacyAliases: Readonly<Record<string, string>>;
}

async function main(): Promise<void> {
  const baseline = JSON.parse(fs.readFileSync(baselinePath, 'utf8')) as BaselineSnapshot;
  const baselineNativeIds = baseline.native.map((n) => n.id);

  // Check catalog/registry parity, duplicates, aliases, immutable 43-unit core, and 84-model baseline subset
  const report = assertCatalogIntegrity({
    catalog: simulationCatalog,
    registryIds: simulationPlugins.map((p) => p.meta.id),
    legacyAliases: LEGACY_MODEL_ALIASES,
    resolveCanonical: resolveCanonicalModelId,
    baselineNativeIds
  });

  // Ensure baseline legacy alias keys are all preserved
  for (const [alias, expectedTarget] of Object.entries(baseline.legacyAliases)) {
    const actualTarget = resolveCanonicalModelId(alias);
    if (actualTarget !== expectedTarget) {
      throw new Error(`Baseline alias regression for ${alias}: expected ${expectedTarget}, got ${actualTarget}`);
    }
  }

  const assets: BuiltinPresetAsset[] = [];
  if (fs.existsSync(presetsRoot)) {
    for (const file of fs.readdirSync(presetsRoot).filter((f) => f.endsWith('.json')).sort()) {
      const raw = JSON.parse(fs.readFileSync(path.join(presetsRoot, file), 'utf8')) as unknown;
      const dsl = normalizeToSceneDsl(raw);
      assets.push({
        id: dsl.presetId ?? file.replace(/\.json$/, ''),
        modelId: dsl.modelId,
        title: dsl.title ?? dsl.modelId,
        tags: ['V2-SceneDSL', dsl.modelId],
        params: dsl.params
      });
    }
  }

  const store = new WorkspaceVaultStore();
  const merged = await store.mergeBuiltinAssets(assets);
  const zipBytes = await store.exportZipBytes();
  const restored = await new WorkspaceVaultStore().importZipBytes(zipBytes);
  if (restored.length !== merged) {
    throw new Error(`Vault ZIP roundtrip mismatch: ${restored.length} vs ${merged}`);
  }
  const restoredIds = new Set(restored.map((r) => r.id));
  for (const asset of assets) {
    const expectedId = `builtin:${asset.modelId}:${asset.id}`;
    if (!restoredIds.has(expectedId)) {
      throw new Error(`Vault ZIP roundtrip missing preset asset: ${expectedId}`);
    }
  }

  const entries: GlobalSearchEntry[] = simulationCatalog.map((c) => ({
    kind: 'model',
    id: `model:${c.meta.id}`,
    modelId: c.meta.id,
    title: c.meta.title,
    subtitle: c.meta.textbookRef,
    keywords: [c.meta.id, ...c.meta.curriculumTags]
  }));
  const hits = searchGlobalEntries(entries, '量子隧穿');
  if (!hits.some((h) => h.entry.modelId === 'comp-relativity-quantum-tunneling')) {
    throw new Error('Global search smoke check failed to locate C03 tunneling model.');
  }

  console.log(
    `✓ Verified Vault + catalog integrity: catalog=${report.catalogCount}, registry=${report.registryCount}, historical43=${report.historical43Covered}/43, baseline84=${report.baselineCovered}/84, added=[${report.addedSinceBaseline.join(',')}], aliases=${report.aliasCount}, merged=${merged} builtin scenes, ZIP=${zipBytes.byteLength} B, search hits=${hits.length}`
  );
}

await main();
