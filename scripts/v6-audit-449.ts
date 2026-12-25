import fs from 'node:fs';
import path from 'node:path';
import { simulationCatalog, loadSimulationById, LEGACY_MODEL_ALIASES } from '../simulations/catalog.js';
import { resolvePluginParams, type ParamRecord, type SimulationPluginV2 } from '../packages/sim-sdk/src/index.js';

const CANONICAL_TO_DIR: Record<string, string> = Object.fromEntries(
  Object.entries(LEGACY_MODEL_ALIASES).map(([dir, canon]) => [canon, dir])
);

const repoRoot = process.cwd();

function resolveBatch(explicit?: string): string {
  const arg = process.argv.find((a) => a.startsWith('--batch='));
  const candidate = (explicit ?? process.env.PF_AUDIT_BATCH ?? (arg ? arg.slice('--batch='.length) : '')).trim();
  if (!candidate || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(candidate)) {
    throw new Error(`Missing or invalid --batch value: "${candidate}"`);
  }
  return candidate;
}

const NON_TIME_SERIES = new Set([
  'builder-optics-ray',
  'optics-wave-interference',
  'exp-electrical-error-lab',
  'em-transformer-grid',
  'gk-em-particle-magnetic-boundary',
  'gk-mech-instant-cut-acceleration',
  'junior-plane-mirror',
  'junior-pulley-system',
  'junior-liquid-pressure',
  'junior-series-parallel',
  'junior-ohms-law',
  'gk-optics-thin-lens-mirror-combo',
  'gk-em-dynamic-circuit-bridge',
]);

function classifyStatic(modelId: string, params: ParamRecord, plugin?: SimulationPluginV2<ParamRecord, { t?: number }>): boolean {
  const sem = typeof plugin?.timeSemantics === 'function' ? plugin.timeSemantics(params) : plugin?.timeSemantics;
  if (sem === 'static-analytic') return true;
  if (NON_TIME_SERIES.has(modelId)) return true;
  if (modelId === 'junior-buoyancy-archimedes') return params.mode !== 'free';
  if (modelId === 'exp-mechanics-error-lab') return params.scenario === 'synthetic-tape';
  if (modelId === 'thermo-piston-gas-laws') return params.mode !== 'stop-pin-cylinder';
  if (modelId === 'thermo-cycles-kinetic-md') return params.mode !== 'kinetic-md-box';
  if (modelId === 'modern-photoelectric-compton') return true;
  if (modelId === 'comp-relativity-quantum-tunneling') return params.mode === 'minkowski-relativity';
  if (modelId === 'modern-rutherford-bohr') return params.mode === 'bohr';
  if (modelId === 'circuit-dc-capacitor-mna' || modelId === 'builder-circuit-mna') {
    return !new Set(['rc-transient', 'rc-bridge-charge', 'series-parallel-dynamic']).has(String(params.topology ?? ''));
  }
  return false;
}

export async function runAudit449(options?: { batch?: string; allowOverwrite?: boolean }) {
  const batch = resolveBatch(options?.batch);
  const allowOverwrite = options?.allowOverwrite ?? (process.env.PF_AUDIT_ALLOW_OVERWRITE === '1' || process.argv.includes('--allow-overwrite'));
  const outDir = path.join(repoRoot, 'artifacts/v6', batch);
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, 'matrix-91x8-and-449.json');
  if (fs.existsSync(outPath) && !allowOverwrite) {
    throw new Error(`Refusing to overwrite existing audit report: ${path.relative(repoRoot, outPath)}`);
  }

  const matrix: Array<Record<string, unknown>> = [];
  const presets: Array<Record<string, unknown>> = [];
  let errors = 0;

function readStateTime(st: unknown): number {
  if (!st || typeof st !== 'object') return 0;
  const o = st as { t?: number; tSim?: number; tNorm?: number; stick?: { t?: number } };
  if (typeof o.t === 'number') return o.t;
  if (typeof o.tSim === 'number') return o.tSim;
  if (typeof o.tNorm === 'number') return o.tNorm;
  if (typeof o.stick?.t === 'number') return o.stick.t;
  return 0;
}

for (const entry of simulationCatalog) {
  const modelId = entry.meta.id;
  const dirId = CANONICAL_TO_DIR[modelId] ?? modelId;
  const plugin = (await loadSimulationById(modelId)) as unknown as SimulationPluginV2<ParamRecord, { t?: number }> | undefined;
  if (!plugin) {
    errors++;
    matrix.push({ id: modelId, loadOk: false });
    continue;
  }
  const p0 = resolvePluginParams(plugin.paramSchema, plugin.presets[0]?.params);
  const s0 = plugin.engine.createInitialState(p0);
  const hasSpec = fs.existsSync(path.join(repoRoot, 'simulations', dirId, 'PHYSICS_SPEC.md'));
  const hasTest = fs.existsSync(path.join(repoRoot, 'simulations', dirId, 'engine.test.ts'));
  const ir = plugin.exportDiagramIR ? plugin.exportDiagramIR(s0, p0) : null;
  const handles = plugin.getControlHandles ? plugin.getControlHandles(s0, p0) : null;
  const vectors = plugin.getForceVectors ? plugin.getForceVectors(s0, p0) : null;
  const formulas = plugin.formatFormulas ? plugin.formatFormulas(s0, p0) : null;
  const obs0 = plugin.engine.computeObservables(s0, p0);
  const obsFinite = Object.values(obs0).every((v) => typeof v === 'number' && Number.isFinite(v));

  matrix.push({
    id: modelId,
    presetCount: plugin.presets.length,
    dim1_spec: hasSpec,
    dim2_test: hasTest,
    dim3_presets_ge_3: plugin.presets.length >= 3,
    dim4_obs_finite: obsFinite,
    dim5_handles: Array.isArray(handles),
    dim6_vectors: Array.isArray(vectors),
    dim7_frames: Array.isArray(plugin.referenceFrames) && plugin.referenceFrames.length > 0,
    dim8_diagram_ir: Boolean(ir && Array.isArray(ir.primitives) && ir.primitives.length > 0),
    hasFormulas: Array.isArray(formulas) && formulas.length > 0,
    hasDefaultView: Boolean(plugin.defaultView),
  });

  for (const preset of plugin.presets) {
    try {
      const params = resolvePluginParams(plugin.paramSchema, preset.params);
      let state = plugin.engine.createInitialState(params);
      const t0 = readStateTime(state);
      let halted = false;
      let zeroAdv = 0;
      for (let i = 0; i < 24; i++) {
        const res = plugin.engine.step(state, params, 1 / 240);
        state = res.nextState;
        if (res.advancedTime === 0) zeroAdv++;
        if (res.halt) {
          halted = true;
          break;
        }
      }
      const t1 = readStateTime(state);
      const obs = plugin.engine.computeObservables(state, params);
      const finite = Object.values(obs).every((v) => typeof v === 'number' && Number.isFinite(v));
      const isStatic = classifyStatic(modelId, params, plugin);
      const classification = halted
        ? 'halted-event-or-static'
        : t1 > t0
          ? 'dynamic-advanced'
          : isStatic
            ? 'static-solve-no-halt'
            : modelId === 'builder-mechanics-lab'
              ? 'wasm-async-pending'
              : 'unexpected-zero-advance';
      if (!finite || classification === 'unexpected-zero-advance') errors++;
      presets.push({ id: modelId, preset: preset.id, t0, t1, halted, zeroAdv, finite, isStatic, classification });
    } catch (err) {
      errors++;
      presets.push({
        id: modelId,
        preset: preset.id,
        error: err instanceof Error ? err.message : String(err),
        classification: 'throw',
      });
    }
  }
}

const counts: Record<string, number> = {};
for (const r of presets) {
  const k = String(r.classification);
  counts[k] = (counts[k] ?? 0) + 1;
}
  const matrixTotals = {
    models: matrix.length,
    presets: presets.length,
    spec: matrix.filter((m) => m.dim1_spec).length,
    test: matrix.filter((m) => m.dim2_test).length,
    presetsGe3: matrix.filter((m) => m.dim3_presets_ge_3).length,
    obsFinite: matrix.filter((m) => m.dim4_obs_finite).length,
    handles: matrix.filter((m) => m.dim5_handles).length,
    vectors: matrix.filter((m) => m.dim6_vectors).length,
    frames: matrix.filter((m) => m.dim7_frames).length,
    diagramIR: matrix.filter((m) => m.dim8_diagram_ir).length,
    formulas: matrix.filter((m) => m.hasFormulas).length,
    defaultView: matrix.filter((m) => m.hasDefaultView).length,
    presetClassification: counts,
    errors,
  };
  const out = {
    schemaVersion: 2,
    batch,
    generatedAtUtc: new Date().toISOString(),
    scopeNote: 'Headless contract & 24-step behavior audit only; NOT a substitute for browser visual checks or GPU checks.',
    matrixTotals,
    matrix,
    presets,
  };
  fs.writeFileSync(outPath, JSON.stringify(out, null, 2) + '\n', 'utf8');
  console.log(JSON.stringify({ batch, outPath: path.relative(repoRoot, outPath), ...matrixTotals }, null, 2));
  if (errors > 0) process.exitCode = 1;
}
