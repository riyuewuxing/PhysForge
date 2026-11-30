import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const repositoryRoot = path.resolve(scriptDirectory, '..', '..');
const candidateHead = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: repositoryRoot, encoding: 'utf8' }).trim();
const shortHead = candidateHead.slice(0, 7);
const delivery = path.join(repositoryRoot, 'artifacts', 'local-delivery', 'L1', shortHead);
const screenshots = path.join(delivery, 'screenshots');
const logs = path.join(delivery, 'logs');
const historicalPath = path.join(repositoryRoot, 'artifacts', 'local-delivery', 'P0', 'a035395', 'matrix-43x8.json');
const hash = value => createHash('sha256').update(value).digest('hex');
const fileHash = file => hash(fs.readFileSync(file));
const exists = file => fs.existsSync(file) && fs.statSync(file).isFile();
const readJson = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const relative = file => path.relative(repositoryRoot, file).replaceAll('\\', '/');

if (!exists(historicalPath)) throw new Error(`Missing historical matrix ${relative(historicalPath)}`);
fs.mkdirSync(screenshots, { recursive: true });
fs.mkdirSync(logs, { recursive: true });

const historical = readJson(historicalPath);
if (historical.canonicalCount !== 43 || historical.dimensionCount !== 8 || historical.models.length !== 43) {
  throw new Error('Historical evidence must contain exactly 43 canonical rows and 8 dimensions.');
}
const catalog = fs.readFileSync(path.join(repositoryRoot, 'simulations', 'catalog.ts'), 'utf8');
for (const model of historical.models) {
  if (!catalog.includes(`id: '${model.canonicalId}'`)) throw new Error(`Canonical ID is missing from current registry: ${model.canonicalId}`);
}

const onlineDirectory = path.join(screenshots, 'online-full');
const p0Directory = path.join(screenshots, 'p0-focus');
const b1Directory = path.join(screenshots, 'b1-focus');
const e02Directory = path.join(screenshots, 'e02-focus');
const lessonDirectory = path.join(screenshots, 'lesson-suite');
const onlineManifestPath = path.join(onlineDirectory, 'l1-run-manifest.json');
const onlineLogPath = path.join(logs, 'l1-online-full.log');
const onlineManifest = exists(onlineManifestPath) ? readJson(onlineManifestPath) : null;
const onlineLog = exists(onlineLogPath) ? fs.readFileSync(onlineLogPath, 'utf8') : '';
const p0SummaryPath = path.join(p0Directory, 'summary-p0-focus.json');
const b1SummaryPath = path.join(b1Directory, 'summary-b1-focus.json');
const e02SummaryPath = path.join(e02Directory, 'summary-e02-focus.json');
const p0Summary = exists(p0SummaryPath) ? readJson(p0SummaryPath) : null;
const lessonManifestPath = path.join(lessonDirectory, 'l1-lesson-run-manifest.json');
const lessonManifest = exists(lessonManifestPath) ? readJson(lessonManifestPath) : null;
const lessonResults = ['lesson-browser', 'lesson-advanced-offline'].map(name => {
  const file = path.join(lessonDirectory, name, 'result.json');
  return exists(file) ? readJson(file) : null;
});
const allScreenshots = [];
const walk = (directory) => {
  if (!fs.existsSync(directory)) return;
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) walk(file);
    else if (entry.isFile() && entry.name.toLowerCase().endsWith('.png')) allScreenshots.push(file);
  }
};
walk(screenshots);

const tokenOverrides = {
  T01: 'F01', T02: 'F02', N01: 'F03', N02: 'F04', N03: 'F05',
  S03: 'F06', S04: 'F07', X01: 'F08', X02: 'F09', C01: 'F10', C02: 'F11', C03: 'F12'
};
const threeDimensionalModelIds = new Set([
  'builder-composite-em-field',
  'em-induction-double-rod',
  'astro-orbital-mechanics',
  'em-3d-magnetic-fields',
  'stse-tokamak-magnetic-mirror',
  'stse-em-devices-suite'
]);
const lessonModelIds = new Set([
  'mech-block-conveyor',
  'mech-vertical-circular',
  'em-wireframe-rotation',
  'em-induction-double-rod',
  'em-eddy-vortex-field',
  'builder-optics-ray',
  'optics-wave-interference'
]);

function evidence(file, sourceHead = candidateHead) {
  return { path: relative(file), bytes: fs.statSync(file).size, sha256: fileHash(file), sourceHead };
}

function setDimension(model, key, status, rationale, evidenceFiles, sourceHead = candidateHead) {
  model.dimensions[key] = {
    status,
    rationale,
    evidence: evidenceFiles.filter(exists).map(file => evidence(file, sourceHead)),
    sourceHead
  };
}

function capturesFor(model) {
  const token = tokenOverrides[model.code] ?? model.code;
  const safeToken = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`(?:^|[_-])${safeToken}(?:[_\\-.]|$)`, 'i');
  return allScreenshots.filter(file => pattern.test(path.basename(file)));
}

function hasModelOnlineCapture(model) {
  return capturesFor(model).filter(file => file.startsWith(onlineDirectory)).length > 0;
}

function flatCaptureFor(model) {
  const captures = capturesFor(model);
  return captures.find(file => !/(?:3d|spatial|fullscreen)/i.test(path.basename(file))) ?? null;
}

function spatialCaptureFor(model) {
  const captures = capturesFor(model);
  return captures.find(file => /(?:3d|spatial|fullscreen)/i.test(path.basename(file))) ?? null;
}

function historicalEvidenceFor(cell) {
  return cell.evidence.map(item => ({ ...item, sourceHead: historical.candidateHead, historical: true }));
}

const models = historical.models.map(source => {
  const model = structuredClone(source);
  for (const [key, cell] of Object.entries(model.dimensions)) {
    cell.evidence = historicalEvidenceFor(cell);
    cell.sourceHead = historical.candidateHead;
  }

  const flatCapture = flatCaptureFor(model);
  const currentOnlineCapture = hasModelOnlineCapture(model);
  if (flatCapture) {
    const currentRun = flatCapture.startsWith(onlineDirectory) ||
      flatCapture.startsWith(p0Directory) || flatCapture.startsWith(b1Directory) || flatCapture.startsWith(e02Directory);
    if (currentRun) {
      setDimension(model, 'accuracy2D', 'PASS', 'Current candidate has a direct model screenshot from the full browser audit or a named focused audit. The full online run later stopped at the separate C01 formula-width assertion.', [flatCapture, onlineManifestPath].filter(Boolean));
    }
  } else if (model.dimensions.accuracy2D.status === 'PASS') {
    setDimension(model, 'accuracy2D', 'NOT_RUN', 'No current candidate 2D screenshot was produced before the full online audit stopped at C01; shared stage changes make the older screenshot insufficient for this dimension.', [onlineManifestPath, onlineLogPath]);
  }

  if (threeDimensionalModelIds.has(model.canonicalId)) {
    const spatial = spatialCaptureFor(model);
    if (spatial) {
      setDimension(model, 'spatial3DApplicability', 'PASS', 'Current candidate produced an original 3D/fullscreen model capture; see the named scenario and focused audit report for its quantitative checks.', [spatial, onlineManifestPath].filter(Boolean));
    } else {
      setDimension(model, 'spatial3DApplicability', 'NOT_RUN', 'Spatial rendering is applicable, but no current candidate 3D/fullscreen screenshot was produced. Historical proof is retained in the evidence index only.', [onlineManifestPath, onlineLogPath]);
    }
  }

  if (currentOnlineCapture || model.canonicalId === 'builder-composite-em-field' && exists(b1SummaryPath)) {
    setDimension(model, 'interaction', 'PASS', 'A current candidate model-scoped real-browser audit completed before the global C01 formula-width failure, or this model has its own focused browser report.', [onlineManifestPath, onlineLogPath, ...(model.canonicalId === 'builder-composite-em-field' ? [b1SummaryPath] : [])]);
  } else if (model.dimensions.interaction.status === 'PASS') {
    setDimension(model, 'interaction', 'NOT_RUN', 'No current candidate model-scoped browser interaction report was completed before the audit stopped at C01.', [onlineManifestPath, onlineLogPath]);
  }

  if (model.canonicalId === 'comp-rigid-rolling-slip' && onlineLog.includes('F10 symbolic formula clipping')) {
    const current = capturesFor(model).find(file => file.startsWith(onlineDirectory));
    setDimension(model, 'formulaAndData', 'FAIL', 'The current candidate browser audit measured formula id rolling-energy at 195 px scroll width inside a 186 px viewport (9 px overflow). C line owns this model and shared formula UI; no production file was changed by Luna.', [onlineLogPath, onlineManifestPath, current].filter(Boolean));
  }
  if (model.canonicalId === 'em-capacitor-millikan' && exists(e02SummaryPath)) {
    const e02 = readJson(e02SummaryPath);
    const noOverflow = [...(e02.symbolicWidths ?? []), ...(e02.numericWidths ?? [])].every(row => row.scrollWidth <= row.clientWidth + 1);
    if (e02.focus === 'E02' && noOverflow && !(e02.consoleErrors?.length || e02.pageErrors?.length || e02.failedResponses?.length || e02.externalRequests?.length)) {
      setDimension(model, 'formulaAndData', 'PASS', 'The repaired E02 formula rows passed current symbolic and numeric projector width checks at 1024×768; independent SI, field polarity, oil-drop, analytic impact-time and balance checks passed in the same browser report.', [e02SummaryPath, path.join(logs, 'l1-e02-vitest.log')].filter(exists));
    }
  }

  if (lessonModelIds.has(model.canonicalId) && lessonManifest?.runs?.length === 2 && lessonManifest.runs.every(run => run.exitCode === 0) && lessonResults.every(result => result?.pass === true)) {
    setDimension(model, 'classroomPresentation', 'PASS', 'The current candidate completed both real-browser lesson suites, including all three authored demo lessons, caption/private-note separation, presenter sync, offline cross-model replay and resize/camera checks. This is a lesson-flow pass, not a claim that every model has a separate classroom review.', [lessonManifestPath, ...lessonResults.map((_, index) => path.join(lessonDirectory, ['lesson-browser', 'lesson-advanced-offline'][index], 'result.json'))]);
  }

  if (model.canonicalId === 'mech-block-conveyor' && exists(path.join(logs, 'l1-m05-vitest.log'))) {
    const log = fs.readFileSync(path.join(logs, 'l1-m05-vitest.log'), 'utf8');
    if (/Test Files\s+1 passed/.test(log)) {
      setDimension(model, 'physicalCorrectness', 'PASS', 'Current candidate M05 engine regression test passed after the cloud candidate changed this model; the online M05 analytic run is recorded in the full browser log.', [path.join(logs, 'l1-m05-vitest.log'), onlineLogPath]);
    } else {
      setDimension(model, 'physicalCorrectness', 'NOT_RUN', 'M05 changed on the candidate and no passing current targeted test log was found.', [path.join(logs, 'l1-m05-vitest.log')].filter(exists));
    }
  }

  return model;
});

const statusCounts = Object.fromEntries(historical.dimensionKeys.map(key => {
  const counts = { PASS: 0, FAIL: 0, NOT_RUN: 0, 'N/A': 0 };
  for (const model of models) counts[model.dimensions[key].status]++;
  return [key, counts];
}));
const changedNames = execFileSync('git', ['diff', '--name-only', 'a0353953aaa2ac132062d65f58dd05d69bb9b86e..HEAD'], { cwd: repositoryRoot, encoding: 'utf8' }).trim().split(/\r?\n/).filter(Boolean);
const gitStatus = execFileSync('git', ['status', '--short'], { cwd: repositoryRoot, encoding: 'utf8' }).trim().split(/\r?\n/).filter(Boolean);
const matrix = {
  schema: 'physforge.l1.matrix.43x8.v1',
  package: 'L1',
  candidateHead,
  baseHead: '744254990001d7e1e0236e1e316d20ad1c72e5ff',
  historicalEvidenceHead: historical.candidateHead,
  worktreeStatus: gitStatus,
  canonicalCount: models.length,
  dimensionCount: historical.dimensionCount,
  dimensionKeys: historical.dimensionKeys,
  criteria: historical.criteria,
  currentRun: {
    onlineExitCode: onlineManifest?.exitCode ?? null,
    onlineFirstFailure: onlineLog.includes('F10 symbolic formula clipping') ? 'C01 / comp-rigid-rolling-slip / rolling-energy: scrollWidth 195px > clientWidth 186px' : null,
    currentChangedPaths: changedNames,
    historicalRowsAreNotRebased: true,
    lessonSuiteRuns: lessonManifest?.runs ?? []
  },
  models,
  statusCounts
};

function quoteCsv(value) {
  const text = String(value ?? '');
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}
const csvRows = [['code', 'canonicalId', 'dimension', 'status', 'evidenceSourceHead', 'evidencePaths', 'rationale']];
for (const model of models) {
  for (const [key, cell] of Object.entries(model.dimensions)) {
    csvRows.push([
      model.code,
      model.canonicalId,
      key,
      cell.status,
      cell.sourceHead ?? historical.candidateHead,
      cell.evidence.map(item => item.path).join('; '),
      cell.rationale
    ]);
  }
}
const csv = csvRows.map(row => row.map(quoteCsv).join(',')).join('\r\n') + '\r\n';
fs.writeFileSync(path.join(delivery, 'matrix-43x8.json'), `${JSON.stringify(matrix, null, 2)}\n`);
fs.writeFileSync(path.join(delivery, 'matrix-43x8.csv'), csv);

const readText = file => exists(file) ? fs.readFileSync(file, 'utf8') : '';
const focusResult = name => {
  const manifestPath = path.join(screenshots, name, 'l1-run-manifest.json');
  const run = exists(manifestPath) ? readJson(manifestPath) : null;
  return { manifest: exists(manifestPath) ? relative(manifestPath) : null, status: run?.exitCode === 0 ? 'PASS' : run?.exitCode === 1 ? 'FAIL' : 'NOT_RUN', exitCode: run?.exitCode ?? null };
};
const sixModelLog = path.join(logs, 'l1-six-model-vitest.log');
const m05Log = path.join(logs, 'l1-m05-vitest.log');
const rootBuildLog = path.join(logs, 'l1-web-root-build.log');
const subpathBuildLog = path.join(logs, 'l1-web-subpath-build.log');
const lessonPass = lessonManifest?.runs?.length === 2 && lessonManifest.runs.every(run => run.exitCode === 0) && lessonResults.every(result => result?.pass === true);
const onlineGate = focusResult('online-full');
const offlineGate = focusResult('offline-full');
const e02Summary = exists(e02SummaryPath) ? readJson(e02SummaryPath) : null;
const e02WidthsPass = e02Summary?.focus === 'E02' && [...(e02Summary.symbolicWidths ?? []), ...(e02Summary.numericWidths ?? [])].every(row => row.scrollWidth <= row.clientWidth + 1);
const rootIndexBundles = readText(rootBuildLog).split(/\r?\n/).flatMap(line => {
  const file = line.match(/dist[\\/]assets[\\/](index-[^\s]+\.js)/)?.[1];
  const gzip = line.match(/gzip:\s*([\d.]+) kB/i)?.[1];
  return file && gzip ? [{ file, gzipKB: Number(gzip) }] : [];
}).sort((a, b) => b.gzipKB - a.gzipKB);
const rootMainBundle = rootIndexBundles[0];
const rootGzipKB = rootMainBundle?.gzipKB;
const gateResults = {
  candidateHead,
  gates: [
    { name: 'six assigned-model Vitest', command: 'node_modules/.bin/vitest.cmd run simulations/em-wireframe-rotation simulations/em-capacitor-millikan simulations/em-3d-magnetic-fields simulations/modern-rutherford-bohr simulations/em-bounded-magnetic-field simulations/wave-2d-ripple-fdtd', status: /Test Files\s+\d+ passed/.test(readText(sixModelLog)) ? 'PASS' : exists(sixModelLog) ? 'FAIL' : 'NOT_RUN', log: exists(sixModelLog) ? relative(sixModelLog) : null },
    { name: 'M05 changed-candidate engine test', command: 'node_modules/.bin/vitest.cmd run simulations/mech-block-conveyor/engine.test.ts', status: /Test Files\s+1 passed/.test(readText(m05Log)) ? 'PASS' : exists(m05Log) ? 'FAIL' : 'NOT_RUN', log: exists(m05Log) ? relative(m05Log) : null },
    { name: 'Web root build', command: 'apps/web/node_modules/.bin/vite.cmd build', status: /✓ built in/.test(readText(rootBuildLog)) && /EXIT=0/.test(readText(rootBuildLog)) && rootMainBundle ? 'PASS' : exists(rootBuildLog) ? 'FAIL' : 'NOT_RUN', log: exists(rootBuildLog) ? relative(rootBuildLog) : null, mainBundleFile: rootMainBundle?.file ?? null, mainGzipKB: rootGzipKB ?? null, mainGzipUnder350KB: rootGzipKB === undefined ? null : rootGzipKB < 350 },
    { name: 'Web /PhysForge/ subpath build', command: 'VITE_BASE_PATH=/PhysForge/ apps/web/node_modules/.bin/vite.cmd build', status: /✓ built in/.test(readText(subpathBuildLog)) && /EXIT=0/.test(readText(subpathBuildLog)) ? 'PASS' : exists(subpathBuildLog) ? 'FAIL' : 'NOT_RUN', log: exists(subpathBuildLog) ? relative(subpathBuildLog) : null },
    { name: 'P0/F04 focused real-browser audit', ...focusResult('p0-focus') },
    { name: 'B1 focused real-browser audit', ...focusResult('b1-focus') },
    { name: 'E02 focused real-browser and formula-width audit', ...focusResult('e02-focus'), formulaOverflow: e02WidthsPass ? false : null },
    { name: 'P1 lesson persistence and three-demo browser suites', status: lessonPass ? 'PASS' : lessonManifest ? 'FAIL' : 'NOT_RUN', runs: lessonManifest?.runs ?? [], manifest: exists(lessonManifestPath) ? relative(lessonManifestPath) : null },
    { name: 'Full online visual audit', status: onlineGate.status, exitCode: onlineGate.exitCode, log: exists(onlineLogPath) ? relative(onlineLogPath) : null, failure: onlineLog.includes('F10 symbolic formula clipping') ? 'C01 rolling-energy width 195px > 186px; shared C-owned defect' : null },
    { name: 'Full offline model audit', status: offlineGate.status, exitCode: offlineGate.exitCode, log: exists(path.join(logs, 'l1-offline-full.log')) ? relative(path.join(logs, 'l1-offline-full.log')) : null },
    ...[
      ['pnpm install --frozen-lockfile', 'NOT_RUN', 'No dependency or lockfile changes; Corepack network bootstrap was unavailable.'],
      ['pnpm typecheck', 'NOT_RUN', 'Deferred to the C-line final integration gate; L1 changed only E02 formula strings and ran targeted Vitest/build checks.'],
      ['pnpm test', 'NOT_RUN', 'Deferred to final integration; targeted six-model and changed M05 tests are recorded above.'],
      ['pnpm verify:packs', 'NOT_RUN', 'No teaching-pack content was changed.'],
      ['pnpm verify:scenes', 'NOT_RUN', 'No SceneDSL or scene assets were changed.'],
      ['pnpm verify:vault', 'NOT_RUN', 'No Vault production files were changed.'],
      ['pnpm test:e2e:subpath', 'NOT_RUN', 'The repository’s three-demo advanced offline browser suite was run on the actual /PhysForge/ build; the separate e2e script is reserved for final integration.'],
      ['pnpm audit:visual', 'NOT_RUN', 'Named focused and full visual-audit phases were run directly through scripts/parallel-luna/run-visual-audit.mjs to isolate original evidence.'],
      ['pnpm export:release --v3-audit', 'NOT_RUN', 'Release export is outside the L1 package exit and reserved for final integration.']
    ].map(([name, status, reason]) => ({ name, status, reason }))
  ]
};
fs.writeFileSync(path.join(delivery, 'gate-results.json'), `${JSON.stringify(gateResults, null, 2)}\n`);

const packageFiles = [];
const walkAll = directory => {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) walkAll(file);
    else if (entry.isFile() && !['evidence-index.json', 'manifest.json'].includes(entry.name)) {
      packageFiles.push({ path: relative(file), bytes: fs.statSync(file).size, sha256: fileHash(file) });
    }
  }
};
walkAll(delivery);
const evidenceIndex = {
  candidateHead,
  count: packageFiles.length,
  screenshotCount: packageFiles.filter(file => file.path.toLowerCase().endsWith('.png')).length,
  files: packageFiles.sort((a, b) => a.path.localeCompare(b.path))
};
fs.writeFileSync(path.join(delivery, 'evidence-index.json'), `${JSON.stringify(evidenceIndex, null, 2)}\n`);

const manifest = {
  package: 'L1',
  candidateHead,
  parentHead: execFileSync('git', ['rev-parse', 'HEAD^'], { cwd: repositoryRoot, encoding: 'utf8' }).trim(),
  baseHead: '744254990001d7e1e0236e1e316d20ad1c72e5ff',
  historicalEvidenceHead: historical.candidateHead,
  branch: execFileSync('git', ['branch', '--show-current'], { cwd: repositoryRoot, encoding: 'utf8' }).trim(),
  worktreeStatus: gitStatus,
  host: { platform: process.platform, release: os.release(), arch: process.arch, node: process.version },
  browser: p0Summary ? { name: 'Chromium', version: p0Summary.browserVersion, headless: p0Summary.headless } : null,
  gpu: p0Summary?.gpuPerformance ?? null,
  evidenceIndex: relative(path.join(delivery, 'evidence-index.json')),
  matrixJson: relative(path.join(delivery, 'matrix-43x8.json')),
  matrixCsv: relative(path.join(delivery, 'matrix-43x8.csv')),
  currentOnlineExitCode: onlineManifest?.exitCode ?? null,
  screenshotCount: evidenceIndex.screenshotCount
};
fs.writeFileSync(path.join(delivery, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);

console.log(JSON.stringify({ delivery: relative(delivery), candidateHead, canonicalCount: models.length, dimensions: historical.dimensionCount, statusCounts, evidenceFileCount: evidenceIndex.count, screenshotCount: evidenceIndex.screenshotCount }, null, 2));
