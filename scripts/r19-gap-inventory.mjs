/**
 * Read-only inventory of remaining NOT_RUN cells in matrix-93x8.json (R19 Track D / R21 dynamic update).
 * Classifies each remaining dimension dynamically from actual batch JSON reports
 * WITHOUT hardcoded stale counts or lowering any acceptance threshold.
 */
import fs from 'node:fs';
import path from 'node:path';

const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const batch = arg('batch');
if (!batch || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(batch)) throw new Error('Missing --batch=<name>');

const batchDir = path.resolve('artifacts/v6', batch);
const uiDir = path.resolve('artifacts/ui-audit/v6', batch);
const matrix = JSON.parse(fs.readFileSync(path.join(batchDir, 'matrix-93x8.json'), 'utf8'));
const readJson = (p) => (fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : null);

const allModels = readJson(path.join(uiDir, 'all-models-report.json'));
const threeD = readJson(path.join(batchDir, 'r19-3d-models.json'));
const hwGpu = readJson(path.join(batchDir, 'hardware-gpu-60fps.json'));
const vitest = readJson(path.join(batchDir, 'vitest-results.json'));
const formulaData = readJson(path.join(batchDir, 'r20-formula-data.json'));
const interaction = readJson(path.join(batchDir, 'r20-interaction.json'));
const teaching = readJson(path.join(batchDir, 'r20-teaching.json'));
const classroom = readJson(path.join(batchDir, 'r22-classroom-presentation.json'));
const flagship = readJson(path.join(uiDir, 'flagship-4/manifest.json'));

const byDim = {};
for (const c of matrix.cells) {
  if (!byDim[c.dimension]) byDim[c.dimension] = { PASS: 0, FAIL: 0, NOT_RUN: 0, 'N/A': 0 };
  byDim[c.dimension][c.status]++;
}

const totalModels = matrix.models ?? 93;
const paramRoundTripSuite = (vitest?.testResults ?? []).find((t) =>
  String(t.name).replace(/\\/g, '/').endsWith('/simulations/paramRoundTrip.test.ts')
);

const notRunOf = (dim) => byDim[dim]?.NOT_RUN ?? 0;
const passOf = (dim) => byDim[dim]?.PASS ?? 0;

const threeDNotRun = notRunOf('三维适用性');
const teachingNotRun = notRunOf('教学');
const intNotRun = notRunOf('交互');
const formulaNotRun = notRunOf('公式与数据');
const showNotRun = notRunOf('课堂展示');

const notRunBreakdown = {
  '三维适用性': {
    notRunCount: threeDNotRun,
    passCount: passOf('三维适用性'),
    automatedNow: threeD
      ? `${threeD.passedModels}/${threeD.models} models passed headless SwiftShader 3D checks (lazy chunk, dual theme, orbit drag, param sync, 2D roundtrip, 10-cycle no WebGL/rAF leak)${hwGpu ? `; hardware GPU probe status=${hwGpu.status} (${hwGpu.rendererBackend})` : ''}`
      : 'not yet run',
    remainingForPass: threeDNotRun === 0
      ? '0 remaining (PASS)'
      : `Real-hardware GPU WebGL rendering & 60 fps 10s x 3 round sampling for ${threeDNotRun} 3D model(s) per ACCEPTANCE_AND_HANDOFF.md §5/§7`,
  },
  '教学': {
    notRunCount: teachingNotRun,
    passCount: passOf('教学'),
    automatedNow: teaching
      ? `verify-r20-teaching: ${teaching.passedModels}/${teaching.models} passed (${teaching.packQuestionsVerified ?? 0} pack questions verified + C02/C09 F-table + 4-tab 模型详解 browser checks)`
      : 'not yet run',
    remainingForPass: teachingNotRun === 0
      ? '0 remaining (PASS)'
      : `Per-model structured independent quantitative teaching packs/assertions for remaining ${teachingNotRun} model(s)`,
  },
  '交互': {
    notRunCount: intNotRun,
    passCount: passOf('交互'),
    automatedNow: interaction
      ? `verify-r20-interaction: ${interaction.passedModels}/${interaction.models} passed (${interaction.totalExpectedPresets ?? 0} preset sets, ${interaction.totalHandlesChecked ?? 0} SSR handles${interaction.browserDragTestedCount ? `, ${interaction.browserDragTestedCount} browser pointer-drag models` : ''}); paramRoundTrip.test.ts (${paramRoundTripSuite?.status ?? 'missing'}, ${paramRoundTripSuite?.assertionResults?.length ?? 0} assertions)`
      : `all-models covers ${allModels?.passedModels ?? 0}/${totalModels} models`,
    remainingForPass: intNotRun === 0
      ? '0 remaining (PASS)'
      : `Full interaction audit remaining for ${intNotRun} model(s)`,
  },
  '公式与数据': {
    notRunCount: formulaNotRun,
    passCount: passOf('公式与数据'),
    automatedNow: formulaData
      ? `verify-r20-formula-data: ${formulaData.passedModels}/${formulaData.models} passed (SSR/DOM ID 1:1, 0 KaTeX errors, same-snapshot numerics, SVG IR + ${formulaData.svgDownloadsPassed ?? 0}/${formulaData.svgDownloadsChecked ?? 0} browser SVG downloads)`
      : `all-models checks finite formula rendering across ${allModels?.modelReports?.length ?? 0} models`,
    remainingForPass: formulaNotRun === 0
      ? '0 remaining (PASS)'
      : `Complete formula ID set, units/precision alignment against same snapshot, and export/replay audit remaining for ${formulaNotRun} model(s)`,
  },
  '课堂展示': {
    notRunCount: showNotRun,
    passCount: passOf('课堂展示'),
    automatedNow: `${classroom ? `verify-r22-classroom-presentation: ${classroom.passedModels}/${classroom.models} passed (toolCycles=${classroom.toolCyclesPassed}/${classroom.toolCyclesRun}); ` : ''}verify-v6-fix-r4 checks 20 experiments / 120 viewports / 5 fullscreen speech scenes; all-models checks ${(allModels?.modelReports?.length ?? 0) * 6} layout rows${flagship ? `; flagship-4 pack captured (${flagship.sameConditionBoardPath ? 'default + same-condition boards' : 'default board'}, ${flagship.isSoftwareRenderer === false ? 'hardware GPU' : 'software'})` : ''}`,
    remainingForPass: showNotRun === 0
      ? '0 remaining (PASS)'
      : `Human/multimodal side-by-side 4-flagship golden benchmark sign-off across ${showNotRun} model(s) per ACCEPTANCE_AND_HANDOFF.md §7`,
  },
};

const out = {
  batch,
  generatedAtUtc: new Date().toISOString(),
  totals: matrix.counts,
  byDimension: byDim,
  notRunBreakdown,
};
const outPath = path.join(batchDir, 'matrix-gap-inventory.json');
fs.writeFileSync(outPath, JSON.stringify(out, null, 2) + '\n', 'utf8');
console.log(JSON.stringify(out, null, 2));
