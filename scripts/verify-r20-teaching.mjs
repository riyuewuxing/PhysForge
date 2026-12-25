/**
 * R20 Track B3: Strict `教学` verifier across all 93 canonical models.
 * Upgrades teaching coverage strictly with authentic independent quantitative assertions:
 *   - 48 teaching packs / 147 physics-verified variant questions (content/teaching-packs/*.json,
 *     mapped to canonical IDs via LEGACY_MODEL_ALIASES), including POE worksheets & misconceptions.
 *   - C02 (comp-chaos-normal-coriolis) & C09 (comp-three-body-gravity) full F-table quantitative checks
 *     (determinism, fine-step ref, perturbation divergence, 30s drift, RK4 30720 Hz ref, 2-3 hit idempotence).
 *   - Live browser verification of every covered model: preset loads, `模型详解` modal opens,
 *     all 4 tabs (`all`, `formulas`, `derivation`, `classroom`) render non-empty content without KaTeX errors or NaN.
 *   - Any model without a teaching pack OR structured quantitative F-table assertion stays honestly NOT_RUN!
 *
 * Usage:
 *   node scripts/verify-r20-teaching.mjs --batch=<name> [--dist=<dir>] [--base-path=/PhysForge/]
 *   node scripts/verify-r20-teaching.mjs --negative-selftest
 */
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

const MIME = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
  '.webmanifest': 'application/manifest+json',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};

const SIM_STEP_DT = 1 / 240;

export function evaluateTeachingModel(r) {
  if (!r || typeof r !== 'object') return { status: 'NOT_RUN', failures: ['MISSING_RECORD'] };
  if (r.coverageKind === 'none') {
    return { status: 'NOT_RUN', failures: [] };
  }
  const failures = [];
  if (r.hasPackOrExp !== true) failures.push('MISSING_PACK_OR_EXP');
  if (r.hasGuide4Tabs !== true) failures.push('MISSING_GUIDE_4TABS');
  if (r.presetMismatch === true) failures.push('PRESET_MISMATCH');
  if (!Array.isArray(r.quantAssertions) || r.quantAssertions.length === 0) {
    failures.push('EMPTY_QUANT_ASSERTIONS');
  } else {
    for (const a of r.quantAssertions) {
      if (typeof a.actual !== 'number' || typeof a.expected !== 'number' || !Number.isFinite(a.actual) || !Number.isFinite(a.expected)) {
        failures.push(`NON_FINITE:${a.key}`);
      } else {
        const op = a.op || 'approx';
        if (op === '>' && !(a.actual > a.expected)) failures.push(`OUT_OF_BOUND:${a.key}`);
        else if (op === '<' && !(a.actual < a.expected)) failures.push(`OUT_OF_BOUND:${a.key}`);
        else if (op === 'approx' && Math.abs(a.actual - a.expected) > a.absTol) {
          failures.push(`QUANT_DEVIATION:${a.key}(actual=${a.actual},expected=${a.expected},tol=${a.absTol})`);
        }
      }
    }
  }
  if (r.browserGuideChecked === true && r.browserGuideOk !== true) {
    failures.push(`BROWSER_GUIDE_FAIL:${r.browserGuideReason ?? 'failed'}`);
  }
  if ((r.errors?.length ?? 0) > 0) failures.push(`RUNTIME_ERRORS:${r.errors.length}`);
  if ((r.httpBlocked?.length ?? 0) > 0) failures.push(`EXTERNAL_HTTP:${r.httpBlocked.length}`);
  return { status: failures.length === 0 ? 'PASS' : 'FAIL', failures };
}

function runNegativeSelftest() {
  const good = {
    coverageKind: 'teaching-pack',
    hasPackOrExp: true,
    hasGuide4Tabs: true,
    presetMismatch: false,
    quantAssertions: [{ key: 'yBall', unit: 'm', expected: 0.4, actual: 0.4, absTol: 0.001 }],
    browserGuideChecked: true,
    browserGuideOk: true,
    errors: [],
    httpBlocked: [],
  };
  const checks = {
    positiveAccepted: evaluateTeachingModel(good).status === 'PASS',
    missingPackRejected: evaluateTeachingModel({ ...good, hasPackOrExp: false }).status === 'FAIL',
    missingGuideRejected: evaluateTeachingModel({ ...good, hasGuide4Tabs: false }).status === 'FAIL',
    presetMismatchRejected: evaluateTeachingModel({ ...good, presetMismatch: true }).status === 'FAIL',
    quantDeviationRejected:
      evaluateTeachingModel({
        ...good,
        quantAssertions: [{ key: 'yBall', unit: 'm', expected: 0.4, actual: 0.9, absTol: 0.001 }],
      }).status === 'FAIL',
    emptyAssertionsRejected: evaluateTeachingModel({ ...good, quantAssertions: [] }).status === 'FAIL',
    uncoveredStaysNotRun: evaluateTeachingModel({ coverageKind: 'none' }).status === 'NOT_RUN',
  };
  const allOk = Object.values(checks).every(Boolean);
  console.log(JSON.stringify({ mode: 'negative-selftest', allOk, checks }, null, 2));
  process.exit(allOk ? 1 : 0);
}

function startStaticServer(distDir, basePrefix) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
      const pathname = decodeURIComponent(reqUrl.pathname);
      if (basePrefix !== '/' && !pathname.startsWith(basePrefix)) {
        res.writeHead(404);
        res.end('Cross-base rejected');
        return;
      }
      let rel = pathname.slice(basePrefix.length);
      if (!rel || rel.endsWith('/')) rel += 'index.html';
      const filePath = path.resolve(distDir, rel);
      if (!filePath.startsWith(distDir) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      res.setHeader('Content-Type', MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream');
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, origin: `http://127.0.0.1:${server.address().port}` }));
  });
}

async function main() {
  if (process.argv.includes('--negative-selftest')) {
    runNegativeSelftest();
    return;
  }
  const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
  const batch = arg('batch');
  if (!batch || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(batch)) throw new Error('Missing --batch=<name>');
  const distDir = path.resolve(arg('dist') || 'apps/web/dist');
  const basePrefix = arg('base-path') || '/PhysForge/';
  const expReportPath = path.resolve('artifacts/ui-audit/v6', batch, 'report.json');
  const c02c09Path = path.resolve('artifacts/v6', batch, 'r17-c02-c09.json');
  const outPath = path.resolve('artifacts/v6', batch, 'r20-teaching.json');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });

  const expReport = fs.existsSync(expReportPath) ? JSON.parse(fs.readFileSync(expReportPath, 'utf8')) : null;
  const c02c09 = fs.existsSync(c02c09Path) ? JSON.parse(fs.readFileSync(c02c09Path, 'utf8')) : null;

  const expByModel = new Map();
  for (const er of expReport?.experimentResults ?? []) {
    if (!expByModel.has(er.expectedModel)) expByModel.set(er.expectedModel, []);
    expByModel.get(er.expectedModel).push(er);
  }

  // Phase 1: SSR verification of ALL 48 teaching packs + C02/C09 F-table checks + 4-tab guide details
  const require = createRequire(path.join(repoRoot, 'apps/web/package.json'));
  const { createServer } = await import(pathToFileURL(require.resolve('vite')).href);
  const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-r20-teach-'));
  const viteSrv = await createServer({
    root: repoRoot,
    configFile: false,
    cacheDir,
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] },
    ssr: { optimizeDeps: { noDiscovery: true, include: [] } },
    appType: 'custom',
    logLevel: 'warn',
  });

  const modelEntries = [];
  let packQuestionsVerified = 0;
  try {
    const { simulationCatalog, loadSimulationById, LEGACY_MODEL_ALIASES } = await viteSrv.ssrLoadModule('/simulations/catalog.ts');
    const { resolvePluginParams } = await viteSrv.ssrLoadModule('/packages/sim-sdk/src/index.ts');
    const { parseTeachingPack } = await viteSrv.ssrLoadModule('/packages/pedagogy-schema/src/index.ts');
    const { MODEL_GUIDES } = await viteSrv.ssrLoadModule('/apps/web/src/components/modelGuides.ts');
    const { getModelGuideDetail } = await viteSrv.ssrLoadModule('/apps/web/src/components/modelGuideDetails.ts');

    const packsDir = path.join(repoRoot, 'content/teaching-packs');
    const packsByCanon = new Map();
    for (const file of fs.readdirSync(packsDir).filter((f) => f.endsWith('.json')).sort()) {
      const raw = JSON.parse(fs.readFileSync(path.join(packsDir, file), 'utf8'));
      const pack = parseTeachingPack(raw);
      const pluginCache = new Map();
      const qAssertions = [];
      let presetMismatch = false;
      const canonIds = new Set();

      for (const q of pack.variantQuestions) {
        const canon = LEGACY_MODEL_ALIASES[q.modelId] ?? q.modelId;
        canonIds.add(canon);
        let plugin = pluginCache.get(canon);
        if (!plugin) {
          plugin = await loadSimulationById(canon);
          pluginCache.set(canon, plugin);
        }
        const preset = plugin?.presets?.find((p) => p.id === q.presetId);
        if (!preset) {
          presetMismatch = true;
          continue;
        }
        const params = resolvePluginParams(plugin.paramSchema, preset.params);
        let state = plugin.engine.createInitialState(params);
        const events = [];
        const durationSec = q.verification.simDurationSec ?? 0;
        const tol = q.verification.tolerance ?? 1e-3;
        const totalSteps = Math.round(durationSec / SIM_STEP_DT);
        try {
          for (let i = 0; i < totalSteps; i++) {
            const res = plugin.engine.step(state, params, SIM_STEP_DT);
            state = res.nextState;
            if (res.events.length > 0) events.push(...res.events);
            if (res.advancedTime === 0 || (res.halt && (i < totalSteps - 1 || (res.advancedTime ?? SIM_STEP_DT) < SIM_STEP_DT - 1e-12))) {
              throw new Error(`Horizon aborted early for ${canon}/${q.presetId}`);
            }
          }
          const obs = plugin.engine.computeObservables(state, params);
          const bag = { ...obs, eventCount: events.length };
          if (events[0]) bag.firstEventTime = events[0].time;
          if (events.length > 0) bag.lastEventTime = events[events.length - 1].time;
          for (const [key, expected] of Object.entries(q.verification.expectedMetrics)) {
            const actual = bag[key];
            const scale = Math.max(1, Math.abs(expected));
            qAssertions.push({
              key: `${q.id}.${key}`,
              unit: 'SI',
              expected,
              actual: typeof actual === 'number' ? actual : NaN,
              absTol: tol * scale,
            });
          }
          packQuestionsVerified++;
        } finally {
          plugin.engine.disposeState?.(state);
        }
      }

      for (const canon of canonIds) {
        packsByCanon.set(canon, {
          packFile: file,
          packId: pack.id,
          textbook: pack.curriculum.textbook,
          poeCount: pack.poeWorksheets.length,
          misconceptionCount: pack.misconceptions.length,
          questionCount: pack.variantQuestions.length,
          primaryPresetId: pack.poeWorksheets[0]?.presetId ?? pack.variantQuestions[0]?.presetId ?? null,
          presetMismatch,
          quantAssertions: qAssertions,
        });
      }
    }

    for (const entry of simulationCatalog) {
      const id = entry.meta.id;
      const guide = MODEL_GUIDES[id];
      const detail = getModelGuideDetail(id);
      const hasGuide4Tabs = Boolean(
        guide &&
        detail &&
        detail.formulas.length > 0 &&
        detail.variables.length > 0 &&
        detail.derivation.length > 0 &&
        detail.demoSteps.length > 0
      );

      const packInfo = packsByCanon.get(id);
      const exps = expByModel.get(id) ?? [];

      if (packInfo) {
        modelEntries.push({
          modelId: id,
          coverageKind: 'teaching-pack',
          hasPackOrExp: true,
          hasGuide4Tabs,
          presetMismatch: packInfo.presetMismatch,
          primaryPresetId: packInfo.primaryPresetId,
          packFile: packInfo.packFile,
          packId: packInfo.packId,
          textbook: packInfo.textbook,
          poeCount: packInfo.poeCount,
          misconceptionCount: packInfo.misconceptionCount,
          questionCount: packInfo.questionCount,
          quantAssertions: packInfo.quantAssertions,
        });
      } else if (id === 'comp-chaos-normal-coriolis' && c02c09?.quantitative?.c02) {
        const q = c02c09.quantitative.c02;
        modelEntries.push({
          modelId: id,
          coverageKind: 'experiment-c02-ftable',
          hasPackOrExp: true,
          hasGuide4Tabs,
          presetMismatch: false,
          primaryPresetId: 'chaos-double-pendulum',
          textbook: '物理竞赛 / 混沌双摆（C02/C04/C05）',
          quantAssertions: [
            { key: 'c02.repeatDiff', unit: 'rad', expected: 0, actual: q.repeatDiff, absTol: 1e-12 },
            { key: 'c02.fineDiff1s', unit: 'rad', expected: 0, actual: q.fineDiff, absTol: 1e-9 },
            { key: 'c02.twinDivergence01deg', unit: 'rad', op: '>', expected: 1e-3, actual: q.twinDivergence, absTol: 0 },
            { key: 'c02.energyDrift30s', unit: '1', expected: 0, actual: q.drift30s, absTol: 1e-8 },
          ],
        });
      } else if (id === 'comp-three-body-gravity' && c02c09?.quantitative?.c09) {
        const q = c02c09.quantitative.c09;
        const p23 = q.pair23Rows ?? [];
        modelEntries.push({
          modelId: id,
          coverageKind: 'experiment-c09-ftable',
          hasPackOrExp: true,
          hasGuide4Tabs,
          presetMismatch: false,
          primaryPresetId: 'hierarchical-massive-m3',
          textbook: '物理竞赛 / 三体引力（C09）',
          quantAssertions: [
            { key: 'c09.rk4RefTimeErr', unit: '1', expected: 0, actual: q.timeErr, absTol: 1e-6 },
            { key: 'c09.contactGap', unit: '1', expected: 0.14, actual: q.gap, absTol: 1e-6 },
            ...p23.map((row) => ({
              key: `c09.pair23_${row.hz}Hz_haltAdv`,
              unit: '1',
              expected: 0,
              actual: row.advanceAfterHalt,
              absTol: 0,
            })),
          ],
        });
      } else if (exps.length > 0 && exps.every((e) => e.okIdentity !== false && Array.isArray(e.quantAssertions) && e.quantAssertions.length > 0 && e.quantCoverage !== 'partial')) {
        modelEntries.push({
          modelId: id,
          coverageKind: 'experiment-r4',
          hasPackOrExp: true,
          hasGuide4Tabs,
          presetMismatch: false,
          primaryPresetId: exps[0].expectedPreset ?? null,
          textbook: `V6 实验 ${exps.map((e) => e.code).join(',')}`,
          quantAssertions: exps.flatMap((e) => e.quantAssertions),
        });
      } else {
        modelEntries.push({
          modelId: id,
          coverageKind: 'none',
          hasPackOrExp: false,
          hasGuide4Tabs,
          presetMismatch: false,
          primaryPresetId: null,
          quantAssertions: [],
        });
      }
    }
  } finally {
    await viteSrv.close();
    fs.rmSync(cacheDir, { recursive: true, force: true });
  }

  // Phase 2: Real browser verification of preset load & 4-tab 模型详解 modal for ALL covered models
  const { server, origin } = await startStaticServer(distDir, basePrefix);
  const c1228 = 'D:/DevCache/ms-playwright/chromium_headless_shell-1228/chrome-headless-shell-win64/chrome-headless-shell.exe';
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.PF_CHROMIUM_PATH || (fs.existsSync(c1228) ? c1228 : undefined),
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });

  const results = [];
  try {
    let ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' });
    let page = await ctx.newPage();
    let curErrors = [];
    let curBlocked = [];
    const bindPage = async () => {
      await ctx.route('**/*', (route) => {
        const u = route.request().url();
        if (u.startsWith(origin) || u.startsWith('data:') || u.startsWith('blob:')) return route.continue();
        curBlocked.push(u);
        return route.abort('blockedbyclient');
      });
      page.on('pageerror', (e) => curErrors.push(`pageerror:${e.message}`));
      page.on('console', (m) => { if (m.type() === 'error') curErrors.push(`console:${m.text()}`); });
    };
    await bindPage();

    let visited = 0;
    for (const entry of modelEntries) {
      if (entry.coverageKind === 'none') {
        const ev = evaluateTeachingModel(entry);
        results.push({ ...entry, browserGuideChecked: false, browserGuideOk: null, status: ev.status, failures: ev.failures });
        continue;
      }
      if (visited > 0 && visited % 24 === 0) {
        await ctx.close();
        ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' });
        page = await ctx.newPage();
        await bindPage();
      }
      visited++;
      curErrors = [];
      curBlocked = [];

      const qPreset = entry.primaryPresetId ? `&preset=${encodeURIComponent(entry.primaryPresetId)}` : '';
      await page.goto(`${origin}${basePrefix}?model=${encodeURIComponent(entry.modelId)}${qPreset}`, { waitUntil: 'networkidle' });
      await page.waitForFunction(
        (id) => document.querySelector('[data-testid="app-shell"]')?.getAttribute('data-model-id') === id,
        entry.modelId,
        { timeout: 15000 }
      );
      await page.waitForTimeout(180);

      let browserGuideOk = false;
      let browserGuideReason = null;
      try {
        await page.getByTestId('btn-model-guide').click();
        await page.getByTestId('model-guide-modal').waitFor({ state: 'visible', timeout: 8000 });
        const tabCheck = [];
        for (const tabId of ['formulas', 'derivation', 'classroom', 'all']) {
          await page.getByTestId(`guide-tab-${tabId}`).click();
          await page.waitForTimeout(60);
          const stat = await page.evaluate(() => {
            const modal = document.querySelector('[data-testid="model-guide-modal"]');
            const text = modal?.textContent || '';
            const katexErr = modal?.querySelectorAll('.katex-error').length ?? 0;
            return { len: text.trim().length, katexErr, hasNan: /\b(NaN|Infinity)\b/.test(text) };
          });
          tabCheck.push({ tabId, ...stat });
        }
        await page.getByTestId('btn-close-model-guide').click();
        await page.getByTestId('model-guide-modal').waitFor({ state: 'detached', timeout: 5000 });
        const badTab = tabCheck.find((t) => t.len < 40 || t.katexErr > 0 || t.hasNan);
        browserGuideOk = !badTab;
        browserGuideReason = badTab ? `${badTab.tabId}(len=${badTab.len},katexErr=${badTab.katexErr},nan=${badTab.hasNan})` : null;
      } catch (err) {
        browserGuideOk = false;
        browserGuideReason = err.message;
      }

      const full = {
        ...entry,
        browserGuideChecked: true,
        browserGuideOk,
        browserGuideReason,
        httpBlocked: curBlocked,
        errors: curErrors,
      };
      const ev = evaluateTeachingModel(full);
      results.push({ ...full, status: ev.status, failures: ev.failures });
    }
    await ctx.close();
  } finally {
    await browser.close();
    server.close();
  }

  const passed = results.filter((r) => r.status === 'PASS').length;
  const failed = results.filter((r) => r.status === 'FAIL');
  const notRun = results.filter((r) => r.status === 'NOT_RUN');
  const report = {
    batch,
    basePrefix,
    distDir,
    generatedAtUtc: new Date().toISOString(),
    models: results.length,
    passedModels: passed,
    failedCount: failed.length,
    notRunCount: notRun.length,
    packQuestionsVerified,
    notRunModels: notRun.map((r) => r.modelId),
    ok: failed.length === 0 && results.length === 93,
    results,
  };
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2) + '\n', 'utf8');
  console.log(JSON.stringify({
    ok: report.ok,
    models: report.models,
    passedModels: report.passedModels,
    failedCount: report.failedCount,
    notRunCount: report.notRunCount,
    packQuestionsVerified,
    failedSample: failed.slice(0, 15).map((f) => ({ id: f.modelId, failures: f.failures })),
  }, null, 2));
  if (!report.ok) process.exit(1);
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) main().catch((err) => { console.error(err); process.exit(1); });
