import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';

const allowedModels = ['exp-electrical-error-lab', 'exp-mechanics-error-lab'];
const simulationsRoot = path.resolve('simulations');
const excludedModel = path.join(simulationsRoot, 'stse-em-launch-regen-brake');
assert.ok(!fs.existsSync(excludedModel), 'the excluded S03 simulation must be absent from the sparse checkout');
const presentModelDirs = fs.readdirSync(simulationsRoot, { withFileTypes: true })
  .filter(entry => entry.isDirectory() && entry.name !== 'node_modules')
  .map(entry => entry.name)
  .sort();
assert.deepEqual(presentModelDirs, [...allowedModels].sort(), 'the runtime checkout must contain only X01 and X02 model directories');

const catalogPath = path.join(simulationsRoot, 'catalog.ts');
const registryPath = path.join(simulationsRoot, 'registry.ts');
assert.ok(fs.existsSync(catalogPath) && fs.existsSync(registryPath), 'central catalog and registry sources are required');
const exporterPath = path.resolve('apps/singlefile-exporter/export.mjs');
const exporterSource = fs.readFileSync(exporterPath, 'utf8');
const viteImport = "import { build } from 'vite';";
const pluginImport = "import { createX01X02ImportStubPlugin } from '../../scripts/codex-x01-x02-module-stubs.mjs';";
const pluginList = "plugins: [\n      ...(pluginDirName === \"mech-free-sandbox\" ? [b4CompressionPlugin()] : []),";
assert.equal(exporterSource.split(viteImport).length - 1, 1, 'expected one Vite import in the single-file exporter');
assert.ok(exporterSource.includes(pluginList), 'expected the single-file exporter build plugin list');
assert.ok(!exporterSource.includes('createX01X02ImportStubPlugin'), 'single-file runner shim must not already be applied');
const patchedExporter = exporterSource
  .replace(viteImport, `${viteImport}\n${pluginImport}`)
  .replace(pluginList, `plugins: [\n      createX01X02ImportStubPlugin(),\n      ...(pluginDirName === \"mech-free-sandbox\" ? [b4CompressionPlugin()] : []),`);
fs.writeFileSync(exporterPath, patchedExporter, 'utf8');

const catalog = `import type { ParamRecord, SimulationMeta, SimulationPlugin } from '@physforge/sim-sdk';

export type AnySimulationPlugin = SimulationPlugin<ParamRecord, unknown>;

export interface SimulationCatalogEntry {
  readonly meta: SimulationMeta;
}

function erasePluginType<TParams extends ParamRecord, TState>(plugin: SimulationPlugin<TParams, TState>): AnySimulationPlugin {
  return plugin as unknown as AnySimulationPlugin;
}

export const LEGACY_MODEL_ALIASES: Readonly<Record<string, string>> = {};

export function resolveCanonicalModelId(id: string): string {
  return LEGACY_MODEL_ALIASES[id] ?? id;
}

export const simulationCatalog: readonly SimulationCatalogEntry[] = [
  {
    meta: {
      id: 'exp-mechanics-error-lab',
      title: '力学实验真误差与纸带逐差仿真台 (X01)',
      textbookRef: '人教版 必修第一册 第四章 · 探究 a-F 异常图线溯源',
      curriculumTags: ['科学探究', '科学思维', '物理观念'],
      difficulty: '高三一轮',
      version: '2.0.0'
    }
  },
  {
    meta: {
      id: 'exp-electrical-error-lab',
      title: '电学核心实验真误差与精密读数台 (X02)',
      textbookRef: '人教版 必修第三册 第十一、十二章 · 非理想电表误差与读数',
      curriculumTags: ['科学探究', '科学思维', '物理观念'],
      difficulty: '高三一轮',
      version: '2.0.0'
    }
  }
];

const MODEL_LOADERS: Readonly<Record<string, () => Promise<AnySimulationPlugin>>> = {
  'exp-mechanics-error-lab': async () =>
    erasePluginType((await import('./exp-mechanics-error-lab/plugin.js')).expMechanicsErrorLabPlugin),
  'exp-electrical-error-lab': async () =>
    erasePluginType((await import('./exp-electrical-error-lab/plugin.js')).expElectricalErrorLabPlugin)
};

export async function loadSimulationById(id: string): Promise<AnySimulationPlugin | undefined> {
  const canonical = resolveCanonicalModelId(id);
  const loader = MODEL_LOADERS[canonical];
  return loader ? loader() : undefined;
}
`;

const registry = `import type { ParamRecord, SimulationPlugin } from '@physforge/sim-sdk';
import { expMechanicsErrorLabPlugin } from './exp-mechanics-error-lab/plugin.js';
import { expElectricalErrorLabPlugin } from './exp-electrical-error-lab/plugin.js';
import { resolveCanonicalModelId, type AnySimulationPlugin } from './catalog.js';

export type { AnySimulationPlugin } from './catalog.js';

function erasePluginType<TParams extends ParamRecord, TState>(plugin: SimulationPlugin<TParams, TState>): AnySimulationPlugin {
  return plugin as unknown as AnySimulationPlugin;
}

export const simulationPlugins: readonly AnySimulationPlugin[] = [
  erasePluginType(expMechanicsErrorLabPlugin),
  erasePluginType(expElectricalErrorLabPlugin)
];

export function getSimulationById(id: string): AnySimulationPlugin | undefined {
  const canonical = resolveCanonicalModelId(id);
  return simulationPlugins.find(plugin => plugin.meta.id === canonical);
}

export { expMechanicsErrorLabPlugin, expElectricalErrorLabPlugin };
`;

fs.writeFileSync(catalogPath, catalog, 'utf8');
fs.writeFileSync(registryPath, registry, 'utf8');

const sha256 = value => createHash('sha256').update(value).digest('hex');
const runtimeFiles = [catalogPath, registryPath].map(file => ({
  path: path.relative(process.cwd(), file).replaceAll(path.sep, '/'),
  bytes: fs.statSync(file).size,
  sha256: sha256(fs.readFileSync(file))
}));
const report = {
  schema: 'physforge.x01-x02.codex.runtime-fixture.v1',
  sourceCommit: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
  includedModelDirectories: presentModelDirs,
  excludedModelAbsent: true,
  trimmedRuntimeRegistry: true,
  targetOnlyWebBuildConfig: {
    path: 'scripts/vite-codex-x01-x02.config.mjs',
    sha256: sha256(fs.readFileSync('scripts/vite-codex-x01-x02.config.mjs'))
  },
  webRuntimeMode: 'The public-runner Vite config stubs unrelated shared-store and 3D model imports; the real PhysForge web route and X01/X02 UI source stay intact.',
  standaloneRuntimeMode: 'A runner-only Vite resolver stubs unrelated shared model imports for the existing SingleFileApp export code; the X01/X02 plugin and standalone UI source stay intact.',
  exporterRunnerShim: {
    path: 'apps/singlefile-exporter/export.mjs',
    sha256: sha256(fs.readFileSync(exporterPath))
  },
  runtimeFiles
};
fs.mkdirSync('artifacts/premerge', { recursive: true });
fs.writeFileSync('artifacts/premerge/runtime-fixture.json', `${JSON.stringify(report, null, 2)}\n`);
console.log(JSON.stringify(report));
