import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync, execFileSync } from 'node:child_process';

const ROOT = process.cwd();
const MODELS = [
  { code: 'W01', dir: 'simulations/wave-vibration-coupling' },
  { code: 'W02', dir: 'simulations/wave-2d-ripple-fdtd' },
  { code: 'E07', dir: 'simulations/em-ac-generator-rms' },
  { code: 'E08', dir: 'simulations/em-transformer-grid' }
];
const subject = execFileSync('git', ['log', '-1', '--format=%s'], { encoding: 'utf8' }).trim();
const selection = subject.match(/\[CL2:(W01|W02|E07|E08|ALL|BASELINE)\]/)?.[1];
assert.ok(selection, 'commit subject must include [CL2:<model|ALL|BASELINE>]');
const selected = selection === 'ALL' || selection === 'BASELINE' ? MODELS : MODELS.filter((model) => model.code === selection);
assert.ok(selected.length, 'commit subject selected no assigned model');
function testFiles(dir) {
  return fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((entry) => {
    const child = path.join(dir, entry.name);
    if (entry.isDirectory()) return testFiles(child);
    return /\.(?:test|spec)\.[cm]?[jt]sx?$/.test(entry.name) ? [child.replaceAll('\\', '/')] : [];
  }).sort();
}
const files = selected.flatMap((model) => testFiles(model.dir));
assert.ok(files.length, 'no test files found for selected models');
const tag = 'run-' + (process.env.GITHUB_RUN_ID ?? 'local') + '-' + execFileSync('git', ['rev-parse', '--short=12', 'HEAD'], { encoding: 'utf8' }).trim();
const out = path.join(ROOT, 'artifacts/luna-cloud-2-tests', tag);
fs.mkdirSync(out, { recursive: true });
const reportPath = path.join(out, 'vitest.json');
console.log('CL2_TEST_SELECTION', JSON.stringify({ source: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(), selection, models: selected.map((model) => model.code), files }));
const result = spawnSync('pnpm', ['exec', 'vitest', 'run', ...files, '--reporter=json', '--outputFile=' + reportPath], {
  cwd: ROOT,
  stdio: 'inherit',
  env: process.env
});
if (result.error) throw result.error;
assert.equal(result.status, 0, 'Vitest returned a failing exit status: ' + result.status);
assert.ok(fs.existsSync(reportPath), 'Vitest did not produce its JSON report');
const report = JSON.parse(fs.readFileSync(reportPath, 'utf8'));
const normalized = (value) => value.replaceAll('\\', '/');
for (const expected of files) {
  const matches = report.testResults.filter((file) => normalized(file.name).endsWith('/' + expected));
  assert.equal(matches.length, 1, 'required test file was not discovered exactly once: ' + expected);
  const file = matches[0];
  assert.equal(file.status, 'passed', 'required test file failed: ' + expected);
  assert.ok(file.assertionResults.length > 0, 'required test file ran no assertions: ' + expected);
  assert.ok(file.assertionResults.every((test) => test.status === 'passed'), 'required test file contains a failed or skipped assertion: ' + expected);
}
assert.equal(report.testResults.length, files.length, 'Vitest discovered unexpected test files outside the selected model scope');
const summary = {
  source: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
  selection,
  models: selected.map((model) => model.code),
  files: files.map((file) => ({ path: file, assertions: report.testResults.find((test) => normalized(test.name).endsWith('/' + file)).assertionResults.length })),
  assertionCount: report.numPassedTests,
  failedTests: report.numFailedTests,
  status: 'PASS'
};
fs.writeFileSync(path.join(out, 'summary.json'), JSON.stringify(summary, null, 2) + '\n');
console.log('CL2_TEST_SUMMARY', JSON.stringify(summary));
