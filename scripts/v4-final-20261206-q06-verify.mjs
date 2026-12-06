import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';

const [inputPath, outputPath] = process.argv.slice(2);
if (!inputPath || !outputPath) throw new Error('usage: q06-verify <vitest-json> <receipt-json>');
const report = JSON.parse(readFileSync(inputPath, 'utf8'));
const required = [
  'simulations/comp-relativity-quantum-tunneling/engine.test.ts',
  'simulations/comp-rigid-rolling-slip/engine.test.ts',
  'simulations/comp-rigid-rolling-slip/geometry.test.ts',
  'simulations/modern-rutherford-bohr/engine.test.ts',
  'scripts/v4-final-20261206-q06-physics.test.ts'
];
const results = report.testResults ?? [];
const byPath = new Map();
for (const item of results) {
  const file = item.name.replaceAll('\\', '/');
  const normalized = file.includes('/simulations/')
    ? 'simulations/' + file.split('/simulations/').pop()
    : file.includes('/scripts/')
      ? 'scripts/' + file.split('/scripts/').pop()
      : file;
  if (!required.includes(normalized)) {
    throw new Error('Unexpected test file outside the Q06 allowlist: ' + item.name);
  }
  byPath.set(normalized, item);
}
for (const path of required) {
  const item = byPath.get(path);
  if (!item || !item.assertionResults?.length) {
    throw new Error('Missing or empty exact Q06 test file: ' + path);
  }
}
if (results.length !== required.length || report.numPassedTests + report.numFailedTests <= 0) {
  throw new Error('Q06 test discovery/result count is incomplete: ' + JSON.stringify({
    files: results.length, passed: report.numPassedTests, failed: report.numFailedTests
  }));
}
const sourceSha = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const receipt = {
  task_id: 'PF-Q06-LUNA-20261206',
  source_sha: sourceSha,
  scope: required,
  result: report.numFailedTests === 0 ? 'PASS_DIRECT_TEST_FILES_ONLY' : 'FAIL_PRESERVED_RED',
  test_file_count: results.length,
  assertion_count: report.numPassedTests,
  failed_assertions: report.numFailedTests,
  failed_details: results.flatMap(item => item.assertionResults
    .filter(assertion => assertion.status !== 'passed')
    .map(assertion => ({
      file: item.name,
      test: assertion.fullName ?? assertion.title,
      message: assertion.failureMessages?.join('\n') ?? ''
    }))),
  per_file: required.map(path => {
    const item = byPath.get(path);
    return { path, status: item.status, assertions: item.assertionResults.length };
  }),
  note: 'No shared host, engine, presets, mixed-mode EV source, or magnetic-demo source was tested or modified by this workflow.'
};
mkdirSync(resolve(outputPath, '..'), { recursive: true });
writeFileSync(outputPath, JSON.stringify(receipt, null, 2) + '\n');
console.log(JSON.stringify(receipt, null, 2));
