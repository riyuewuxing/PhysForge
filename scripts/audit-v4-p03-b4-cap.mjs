import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Evidence-only size envelope: exactly two previously approved B4 classroom fixtures.
// No browser, time advancement, parameter edits, or other model exports.
// Dec 10 re-review: new adapter only measures manual, nominal E02 geometry in the E02 single-file slice.
// B4 does not receive the E02 layout or scroll effect. Preserve the fixture list, exact pins and hard limit.
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MODEL = 'builder-mechanics-lab';
const PRESETS = Object.freeze(['elastic-equal-mass', 'inelastic-collision']);
const BYTE_LIMIT = 2_500_000;
const ADAPTER_PATH = 'apps/singlefile-exporter/src/SingleFileApp.tsx';
const EXPORTER_PATH = 'apps/singlefile-exporter/export.mjs';
const EXPECTED_ADAPTER_BLOB = '8d6993265cd12b9a198a5f7744425c46029b023e';
const EXPECTED_EXPORTER_BLOB = '78e2b7acdfa281a611e3fafd844715ea9d43e7c6';
const EXPORTER = path.join(ROOT, EXPORTER_PATH);
const OUTPUT_DIR = path.join(ROOT, 'artifacts', 'b4-size-fixtures-r678');
const RECEIPT = path.join(ROOT, 'artifacts', 'premerge', 'b4-size-receipt-r678.json');

function gitBlob(pathInRepo) {
  return execFileSync('git', ['rev-parse', `HEAD:${pathInRepo}`], {
    cwd: ROOT,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit']
  }).trim();
}

assert.deepEqual(PRESETS, ['elastic-equal-mass', 'inelastic-collision']);
assert.equal(new Set(PRESETS).size, 2);
assert.equal(gitBlob(ADAPTER_PATH), EXPECTED_ADAPTER_BLOB, 'SingleFileApp adapter pin changed; stop and re-review');
assert.equal(gitBlob(EXPORTER_PATH), EXPECTED_EXPORTER_BLOB, 'single-file exporter pin changed; stop and re-review');
assert.ok(fs.existsSync(EXPORTER), 'pinned exporter must exist');

fs.rmSync(OUTPUT_DIR, { recursive: true, force: true });
fs.mkdirSync(OUTPUT_DIR, { recursive: true });
fs.mkdirSync(path.dirname(RECEIPT), { recursive: true });

const sourceCommit = execFileSync('git', ['rev-parse', 'HEAD'], {
  cwd: ROOT,
  encoding: 'utf8'
}).trim();
const rows = [];

for (const preset of PRESETS) {
  const outputPath = path.join(OUTPUT_DIR, `${preset}.html`);
  const child = spawnSync(process.execPath, [
    EXPORTER,
    '--model', MODEL,
    '--preset', preset,
    '--out', outputPath
  ], { cwd: ROOT, encoding: 'utf8' });

  if (child.stdout) process.stdout.write(child.stdout);
  if (child.stderr) process.stderr.write(child.stderr);

  const exists = fs.existsSync(outputPath) && fs.statSync(outputPath).isFile();
  const bytes = exists ? fs.statSync(outputPath).size : null;
  const sha256 = exists
    ? createHash('sha256').update(fs.readFileSync(outputPath)).digest('hex')
    : null;
  rows.push({
    model: MODEL,
    preset,
    exportExitCode: child.status,
    exportSignal: child.signal,
    exportError: child.error?.message ?? null,
    exists,
    bytes,
    byteLimit: BYTE_LIMIT,
    withinLimit: exists && bytes < BYTE_LIMIT,
    sha256
  });
}

const actualFiles = fs.readdirSync(OUTPUT_DIR).sort();
const expectedFiles = PRESETS.map(preset => `${preset}.html`).sort();

const receipt = {
  scope: 'size-only single-file export; no browser or physics execution',
  sourceCommit,
  model: MODEL,
  presets: PRESETS,
  byteLimit: BYTE_LIMIT,
  adapter: { path: ADAPTER_PATH, expectedBlob: EXPECTED_ADAPTER_BLOB },
  exporter: { path: EXPORTER_PATH, expectedBlob: EXPECTED_EXPORTER_BLOB },
  observedOutputFiles: actualFiles,
  results: rows
};
fs.writeFileSync(RECEIPT, `${JSON.stringify(receipt, null, 2)}\n`);

assert.deepEqual(actualFiles, expectedFiles,
  'output directory must contain exactly the two authorized B4 fixture HTML files');
for (const row of rows) {
  assert.equal(row.exportExitCode, 0, `${row.preset}: exporter must exit successfully`);
  assert.equal(row.exists, true, `${row.preset}: expected exported HTML`);
  assert.ok(row.bytes > 0, `${row.preset}: empty output is invalid`);
  assert.ok(row.bytes < BYTE_LIMIT,
    `${row.preset}: ${row.bytes} bytes must be under the hard ${BYTE_LIMIT}-byte cap`);
  assert.match(row.sha256, /^[a-f0-9]{64}$/);
}

console.log(JSON.stringify({ receipt: path.relative(ROOT, RECEIPT), ...receipt }, null, 2));
