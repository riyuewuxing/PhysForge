/**
 * Formal same-source batch exporter for all 93 canonical single-file slices.
 * Invokes apps/singlefile-exporter/export.mjs directly with --module-graph-out
 * (zero fragile source string-replacement hooks!) and enforces non-empty module graphs,
 * strict isolation, and SVG/general HTML byte budgets.
 *
 * Usage:
 *   node scripts/export-all-slices.mjs --batch=<name> [--origin=same-source-r19] [--only=id1,id2]
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { budgetForModel } from '../apps/singlefile-exporter/module-graph.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const batch = arg('batch');
if (!batch || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(batch)) {
  throw new Error('Missing or invalid --batch=<name>');
}
const origin = arg('origin') || 'same-source-r19';
const onlyRaw = arg('only');
const onlySet = onlyRaw ? new Set(onlyRaw.split(',').map((s) => s.trim()).filter(Boolean)) : null;

const batchDir = path.join(repoRoot, 'artifacts/v6', batch);
const outDir = path.join(batchDir, 'singlefile');
const graphTmpDir = path.join(batchDir, '.module-graphs-tmp');
fs.mkdirSync(outDir, { recursive: true });
fs.mkdirSync(graphTmpDir, { recursive: true });

const auditPath = path.join(batchDir, 'matrix-91x8-and-449.json');
if (!fs.existsSync(auditPath)) {
  throw new Error(`Missing ${auditPath}; run run-v6-audit-449.mjs --batch=${batch} first.`);
}
const audit = JSON.parse(fs.readFileSync(auditPath, 'utf8'));
const models = (audit.matrix ?? []).map((m) => m.id).sort();
if (models.length !== 93) {
  throw new Error(`Expected 93 canonical models, got ${models.length}`);
}

const exportScript = path.join(repoRoot, 'apps/singlefile-exporter/export.mjs');
const csvLines = ['"Path","Bytes","Hash","Origin"'];
const graphLines = [];
let totalBytes = 0;
let maxModel = '';
let maxBytes = 0;
const failures = [];

try {
  for (let i = 0; i < models.length; i++) {
    const id = models[i];
    if (onlySet && !onlySet.has(id)) continue;
    const dest = path.join(outDir, `${id}.html`);
    const relDest = `artifacts/v6/${batch}/singlefile/${id}.html`;
    const tmpGraph = path.join(graphTmpDir, `${id}.json`);
    try {
      execFileSync(
        process.execPath,
        [exportScript, `--model=${id}`, `--out=${dest}`, `--module-graph-out=${tmpGraph}`],
        { cwd: repoRoot, stdio: 'inherit' }
      );
      const raw = fs.readFileSync(dest);
      const bytes = raw.length;
      const hash = crypto.createHash('sha256').update(raw).digest('hex').toUpperCase();
      const budget = budgetForModel(id);
      const graph = JSON.parse(fs.readFileSync(tmpGraph, 'utf8'));

      if (!Number.isInteger(graph.moduleCount) || graph.moduleCount <= 0) {
        throw new Error(`Empty module graph captured for ${id}`);
      }
      if (Array.isArray(graph.leaks) && graph.leaks.length > 0) {
        throw new Error(`Module leaks detected for ${id}: ${graph.leaks.join(', ')}`);
      }
      if (bytes >= budget) {
        throw new Error(`Payload exceeds budget for ${id}: ${bytes} >= ${budget}`);
      }

      totalBytes += bytes;
      if (bytes > maxBytes) {
        maxBytes = bytes;
        maxModel = id;
      }
      csvLines.push(`"${relDest}","${bytes}","${hash}","${origin}"`);
      graphLines.push(
        JSON.stringify({
          id,
          bytes,
          budget,
          sha256: hash,
          moduleCount: graph.moduleCount,
          simDirs: graph.simDirs,
          dedicatedDeps: graph.dedicatedDeps,
          leaks: graph.leaks,
          origin,
          modules: graph.modules,
        })
      );
      console.log(`[${i + 1}/${models.length}] OK ${id} ${bytes} B modules=${graph.moduleCount} deps=${(graph.dedicatedDeps ?? []).join(',') || 'none'}`);
    } catch (err) {
      failures.push({ id, error: err instanceof Error ? err.message : String(err) });
      console.error(`[${i + 1}/${models.length}] FAIL ${id}:`, err);
    }
  }
} finally {
  fs.rmSync(graphTmpDir, { recursive: true, force: true });
}

if (!onlySet) {
  fs.writeFileSync(path.join(batchDir, 'slices.csv'), csvLines.join('\r\n') + '\r\n', 'utf8');
  fs.writeFileSync(path.join(batchDir, 'module-graphs.jsonl'), graphLines.join('\n') + '\n', 'utf8');
}
const summary = {
  batch,
  origin,
  exported: graphLines.length,
  expected: onlySet ? onlySet.size : models.length,
  nonEmptyGraphs: graphLines.filter((l) => JSON.parse(l).moduleCount > 0).length,
  totalBytes,
  maxModel,
  maxBytes,
  failureCount: failures.length,
  failures,
};
fs.writeFileSync(path.join(batchDir, onlySet ? 'export-partial-summary.json' : 'export-summary.json'), JSON.stringify(summary, null, 2) + '\n', 'utf8');
console.log('EXPORT_SUMMARY=' + JSON.stringify(summary));
if (failures.length > 0 || summary.exported !== summary.expected || summary.nonEmptyGraphs !== summary.expected) {
  process.exit(1);
}
