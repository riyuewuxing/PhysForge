import { readFileSync } from 'node:fs';
const input = process.argv[2];
if (!input) throw new Error('usage: q06-diagnostics <vitest-json>');
const report = JSON.parse(readFileSync(input, 'utf8'));
const required = new Set([
  'simulations/comp-relativity-quantum-tunneling/engine.test.ts',
  'simulations/comp-rigid-rolling-slip/engine.test.ts',
  'simulations/comp-rigid-rolling-slip/geometry.test.ts',
  'simulations/modern-rutherford-bohr/engine.test.ts',
  'scripts/v4-final-20261206-q06-physics.test.ts'
]);
const results = report.testResults ?? [];
for (const item of results) {
  const normalized = item.name.replaceAll('\\\\', '/')
    .split('/').slice(-5).join('/');
  if (![...required].some(path => normalized.endsWith(path))) {
    console.error('Unexpected test result outside the Q06 allowlist:', item.name);
    process.exitCode = 1;
    continue;
  }
  for (const assertion of item.assertionResults ?? []) {
    if (assertion.status !== 'passed') {
      console.error(JSON.stringify({
        file: item.name,
        test: assertion.fullName ?? assertion.title,
        status: assertion.status,
        failure: assertion.failureMessages?.join('\\n') ?? 'no assertion message'
      }));
    }
  }
}
console.log(JSON.stringify({
  task_id: 'PF-Q06-LUNA-20261206',
  scoped_test_files: results.length,
  report_keys: Object.keys(report).sort(),
  passed_suites: report.numPassedTestSuites ?? null,
  failed_suites: report.numFailedTestSuites ?? null,
  passed_assertions: report.numPassedTests ?? null,
  failed_assertions: report.numFailedTests ?? null,
  per_file: results.map(item => ({
    path: item.name,
    status: item.status,
    assertions: item.assertionResults?.length ?? 0,
    message: item.message ?? null,
    failureMessages: item.failureMessages ?? [],
    failed: (item.assertionResults ?? []).filter(x => x.status !== 'passed').map(x => ({
      test: x.fullName ?? x.title, status: x.status, message: x.failureMessages?.join('\\n') ?? ''
    }))
  })),
  result: report.numFailedTests === 0 && (report.numFailedTestSuites ?? 0) === 0 ? 'PASS' : 'FAIL_PRESERVED_RED'
}));
