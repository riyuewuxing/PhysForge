import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// MIT. Opt-in classroom generation A04 only. The default historical gate
// scripts/audit-v4-p03-b4-cap.mjs is intentionally unchanged. Never accept
// either pin generation by disjunction. On a source mismatch, re-review required.
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MODEL = 'builder-mechanics-lab';
const PRESETS = Object.freeze(["inelastic-collision","ideal-spring-oscillator","elastic-equal-mass","atwood-udwadia-analytical","newtons-cradle-chain","incline-slide-impact"]);
const BYTE_LIMIT = 2_500_000;
const ADAPTER_PATH = 'apps/singlefile-exporter/src/SingleFileApp.tsx';
const EXPORTER_PATH = 'apps/singlefile-exporter/export.mjs';
const EXPECTED_ADAPTER_BLOB = '1748b86cba76a53284782cd84ca77709b7e44ed6';
const EXPECTED_EXPORTER_BLOB = '4bd56f007a2130fddc86f84c25bd67384a000368';
const LEGACY_AUDIT_BLOB = '2f373a5f7d41062c38dcf75fa902ebd877210812';
const REVIEWED_FILES = Object.freeze({
  "inelastic-collision": {
    "bytes": 2402042,
    "sha256": "c99002e55d37bd989e89f0b73ab88a8d16c377bf3f0acd084cb5086055ede6d3"
  },
  "ideal-spring-oscillator": {
    "bytes": 2402046,
    "sha256": "2ad2a17f0969a1d5de14dfefc9f5ffe1e87ef0f47ca4d9415d5a71d0c99bdc50"
  },
  "elastic-equal-mass": {
    "bytes": 2402041,
    "sha256": "d599969d715b4b13de923561720c8698b160ffc5c063bca20fcbc9ea6154d194"
  },
  "atwood-udwadia-analytical": {
    "bytes": 2402048,
    "sha256": "4338e0304af9fd085b61eaf5a3f24cb639baaf47619cf72f150f9c0e4752a787"
  },
  "newtons-cradle-chain": {
    "bytes": 2402043,
    "sha256": "0268a6d6d60e00d39cee6d09904fcc0867f917bbd2d5abfbf3e7f5620f8b1a46"
  },
  "incline-slide-impact": {
    "bytes": 2402043,
    "sha256": "ae8479be038f80e61d23efbe3b05dcff81ece17bdf9e0641586f748285140799"
  }
});
const EXPORTER = path.join(ROOT, EXPORTER_PATH);
const OUTPUT_DIR = path.join(ROOT, 'artifacts', 'b4-size-fixtures-a04');
const RECEIPT = path.join(ROOT, 'artifacts', 'premerge', 'b4-size-receipt-a04.json');

function gitBlob(pathInRepo) {
  return execFileSync('git', ['rev-parse', `HEAD:${pathInRepo}`], {
    cwd: ROOT,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit']
  }).trim();
}

assert.deepEqual(PRESETS,Object.keys(REVIEWED_FILES));
assert.equal(gitBlob('scripts/audit-v4-p03-b4-cap.mjs'), LEGACY_AUDIT_BLOB, 'legacy gate changed');
assert.equal(new Set(PRESETS).size, 6);
assert.equal(gitBlob(ADAPTER_PATH), EXPECTED_ADAPTER_BLOB, 'SingleFileApp adapter pin changed; stop and re-review');
assert.equal(gitBlob(EXPORTER_PATH), EXPECTED_EXPORTER_BLOB, 'single-file exporter pin changed; stop and re-review');
assert.ok(fs.existsSync(EXPORTER), 'pinned exporter must exist');

assert.ok(!fs.existsSync(OUTPUT_DIR), 'A04 evidence must be built in a new folder');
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
  scope: 'A04-classroom-v1: post review byte gate; physical and interaction receipts are separate',
  historicalDefault: 'UNCHANGED_NOT_PASSED',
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
  'output directory must contain exactly the six authorized B4 fixture HTML files');
for (const row of rows) {
  assert.equal(row.exportExitCode, 0, `${row.preset}: exporter must exit successfully`);
  assert.equal(row.exists, true, `${row.preset}: expected exported HTML`);
  assert.ok(row.bytes > 0, `${row.preset}: empty output is invalid`);
  assert.ok(row.bytes < BYTE_LIMIT,
    `${row.preset}: ${row.bytes} bytes must be under the hard ${BYTE_LIMIT}-byte cap`);
  assert.match(row.sha256, /^[a-f0-9]{64}$/);
  assert.equal(row.bytes, REVIEWED_FILES[row.preset].bytes, 'The A04 classroom size pin changed');
  assert.equal(row.sha256, REVIEWED_FILES[row.preset].sha256, 'The A04 classroom hash changed despite passing the size envelope');
}

console.log(JSON.stringify({ receipt: path.relative(ROOT, RECEIPT), ...receipt }, null, 2));
