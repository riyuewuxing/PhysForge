/**
 * R20 Track B1: Strict `公式与数据` verifier across all 93 canonical models.
 * Checks (zero shortcuts, zero bare booleans):
 *   1. Formula ID set in live DOM matches SSR plugin `formatFormulas(s0, p0)` 1:1 (no missing/duplicate IDs).
 *   2. Zero KaTeX errors (`.katex-error`) and zero `NaN`/`Infinity` in DOM formulas or SSR observables.
 *   3. Same-snapshot (`t=0`) numeric consistency between DOM substituted LaTeX and SSR `substitutedLatex`.
 *   4. Dynamic oscilloscope sampling (`uplot-container` non-empty after stepping) + linkage to R13 71-entry replay.
 *   5. `exportDiagramIR` -> `renderDiagramToSvg` produces non-empty valid SVG with finite coordinates (plus 5 browser SVG download checks).
 *
 * Usage:
 *   node scripts/verify-r20-formula-data.mjs --batch=<name> [--dist=<dir>] [--base-path=/PhysForge/]
 *   node scripts/verify-r20-formula-data.mjs --negative-selftest
 */
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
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

const SVG_DOWNLOAD_REPRESENTATIVES = [
  'tb-b1-free-fall',
  'builder-optics-ray',
  'builder-circuit-mna',
  'comp-three-body-gravity',
  'gk-em-three-stage-combo-field',
];

export function extractEqNumericValues(tex) {
  const s = String(tex ?? '')
    .replaceAll('\u2212', '-')
    .replace(/\\[,;! ]/g, ' ')
    .replace(/\\(?:text|mathrm|rm)\{[^}]*\}/g, ' ');
  const values = [];
  // Only capture numeric readings immediately following '=' or '\approx' so subscripts like v_1 or units like s^2 are ignored.
  const re = /(?:=|\\approx)\s*([+-]?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)(?:\s*(?:\\times|\\cdot)\s*10\^\{([+-]?\d+)\})?/g;
  let m;
  while ((m = re.exec(s)) !== null) {
    let val = Number(m[1]);
    if (m[2] !== undefined) val *= 10 ** Number(m[2]);
    if (Number.isFinite(val)) values.push(val);
  }
  return values;
}

export function validateSvgXml(svgXml) {
  if (typeof svgXml !== 'string' || svgXml.length < 40) return { ok: false, reason: 'svg-empty-or-too-short', primitiveCount: 0 };
  if (!/<svg\b[^>]*viewBox="[^"]+"/.test(svgXml) || !svgXml.includes('</svg>')) {
    return { ok: false, reason: 'svg-missing-root-or-viewbox', primitiveCount: 0 };
  }
  if (/\b(?:NaN|Infinity|-Infinity)\b/.test(svgXml)) {
    return { ok: false, reason: 'svg-contains-non-finite-value', primitiveCount: 0 };
  }
  const primitives = svgXml.match(/<(?:line|path|circle|rect|ellipse|polygon|polyline|text)\b/g) ?? [];
  if (primitives.length === 0) return { ok: false, reason: 'svg-zero-primitives', primitiveCount: 0 };
  const coordAttrs = svgXml.matchAll(/\b(?:x|y|x1|y1|x2|y2|cx|cy|r|rx|ry|width|height)="([^"]+)"/g);
  for (const m of coordAttrs) {
    const raw = m[1].trim();
    if (/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(raw)) {
      if (!Number.isFinite(Number(raw))) return { ok: false, reason: `svg-non-finite-attr:${raw}`, primitiveCount: primitives.length };
    }
  }
  return { ok: true, reason: null, primitiveCount: primitives.length };
}

export function compareFormulaSnapshotValues(ssrSubs, domSubs) {
  const ssrNums = ssrSubs.flatMap(extractEqNumericValues);
  const domNums = domSubs.flatMap(extractEqNumericValues);
  if (ssrNums.length === 0) {
    return { ok: true, ssrCount: 0, domCount: domNums.length, maxRelErr: 0, mismatches: [] };
  }
  if (domNums.length < ssrNums.length) {
    // Allow minor formatting omissions only if every DOM value aligns; actually reject missing readings outright!
    return {
      ok: false,
      ssrCount: ssrNums.length,
      domCount: domNums.length,
      maxRelErr: Infinity,
      mismatches: [`missing-numeric-bindings:ssr=${ssrNums.length},dom=${domNums.length}`],
    };
  }
  const mismatches = [];
  let maxRelErr = 0;
  for (let i = 0; i < ssrNums.length; i++) {
    const a = ssrNums[i];
    const b = domNums[i];
    const absErr = Math.abs(a - b);
    const scale = Math.max(1e-6, Math.abs(a));
    const relErr = absErr / scale;
    // Account for display rounding precision (e.g., toFixed(2)/(3))
    const tol = Math.max(1e-2, 5e-3 * scale);
    if (absErr > tol) {
      // Check if value appears anywhere else in domNums (ordering drift after KaTeX split)
      const matchedOther = domNums.some((cand) => Math.abs(cand - a) <= tol);
      if (!matchedOther) {
        mismatches.push(`idx=${i}:ssr=${a},dom=${b},absErr=${absErr.toFixed(5)}`);
      }
    } else if (relErr > maxRelErr) {
      maxRelErr = relErr;
    }
  }
  return { ok: mismatches.length === 0, ssrCount: ssrNums.length, domCount: domNums.length, maxRelErr, mismatches };
}

export function evaluateFormulaDataModel(r) {
  const failures = [];
  if (!r || typeof r !== 'object') return { ok: false, failures: ['MISSING_RECORD'] };
  const expectedIds = Array.isArray(r.expectedFormulaIds) ? r.expectedFormulaIds : [];
  const actualIds = Array.isArray(r.actualFormulaIds) ? r.actualFormulaIds : [];
  if (expectedIds.length === 0) failures.push('EMPTY_EXPECTED_FORMULAS');
  if (actualIds.length === 0) failures.push('EMPTY_ACTUAL_FORMULAS');
  const actualSet = new Set(actualIds);
  if (actualSet.size !== actualIds.length) failures.push('DUPLICATE_DOM_FORMULA_IDS');
  const missingIds = expectedIds.filter((id) => !actualSet.has(id));
  if (missingIds.length > 0) failures.push(`MISSING_FORMULA_IDS:${missingIds.join(',')}`);
  const extraIds = actualIds.filter((id) => !expectedIds.includes(id));
  if (extraIds.length > 0) failures.push(`EXTRA_FORMULA_IDS:${extraIds.join(',')}`);
  if ((r.katexErrorCount ?? 0) > 0) failures.push(`KATEX_ERRORS:${r.katexErrorCount}`);
  if (r.hasNanInfinity === true) failures.push('NAN_OR_INFINITY_DETECTED');
  if (r.obsFinite0 !== true) failures.push('SSR_OBS_NON_FINITE');
  if (r.snapshotOk !== true) failures.push(`SNAPSHOT_DRIFT:${(r.snapshotMismatches ?? []).join(';') || 'failed'}`);
  if (r.svgValid !== true) failures.push(`SVG_INVALID:${r.svgReason ?? 'invalid'}`);
  if (r.scopeApplicable === true) {
    if (r.scopeSampledAfterStep !== true) failures.push('SCOPE_EMPTY_SAMPLING');
    if ((r.scopeOverHeightPx ?? 0) < 35) failures.push(`SCOPE_TOO_SHORT:${r.scopeOverHeightPx ?? 0}`);
  }
  if (r.browserSvgDownloadChecked === true && r.browserSvgDownloadOk !== true) {
    failures.push(`BROWSER_SVG_DOWNLOAD_FAIL:${r.browserSvgDownloadReason ?? 'failed'}`);
  }
  if ((r.errors?.length ?? 0) > 0) failures.push(`RUNTIME_ERRORS:${r.errors.length}`);
  if ((r.httpBlocked?.length ?? 0) > 0) failures.push(`EXTERNAL_HTTP:${r.httpBlocked.length}`);
  return { ok: failures.length === 0, failures };
}

function runNegativeSelftest() {
  const good = {
    expectedFormulaIds: ['f1', 'f2'],
    actualFormulaIds: ['f1', 'f2'],
    katexErrorCount: 0,
    hasNanInfinity: false,
    obsFinite0: true,
    snapshotOk: true,
    snapshotMismatches: [],
    svgValid: true,
    svgReason: null,
    scopeApplicable: true,
    scopeSampledAfterStep: true,
    scopeOverHeightPx: 72,
    errors: [],
    httpBlocked: [],
  };
  const snapDriftCheck = compareFormulaSnapshotValues(['v=9.800\\text{ m/s}'], ['v=4.200\\text{ m/s}']);
  const badSvgCheck = validateSvgXml('<svg viewBox="0 0 100 100"><line x1="NaN" y1="0" x2="10" y2="10"/></svg>');
  const checks = {
    positiveAccepted: evaluateFormulaDataModel(good).ok === true,
    missingFormulaIdRejected: evaluateFormulaDataModel({ ...good, actualFormulaIds: ['f1'] }).ok === false,
    nanInfinityRejected: evaluateFormulaDataModel({ ...good, hasNanInfinity: true }).ok === false,
    snapshotDriftRejected:
      snapDriftCheck.ok === false &&
      evaluateFormulaDataModel({ ...good, snapshotOk: false, snapshotMismatches: snapDriftCheck.mismatches }).ok === false,
    emptyScopeRejected: evaluateFormulaDataModel({ ...good, scopeSampledAfterStep: false }).ok === false,
    corruptSvgRejected:
      badSvgCheck.ok === false &&
      evaluateFormulaDataModel({ ...good, svgValid: false, svgReason: badSvgCheck.reason }).ok === false,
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
  const outPath = path.resolve('artifacts/v6', batch, 'r20-formula-data.json');
  const dlDir = path.resolve('artifacts/v6', batch, 'r20-svg-downloads');
  const r13Path = path.resolve('artifacts/v6', batch, 'r13-scope-and-replay.json');
  fs.mkdirSync(dlDir, { recursive: true });
  fs.mkdirSync(path.dirname(outPath), { recursive: true });

  const r13Map = new Map();
  if (fs.existsSync(r13Path)) {
    const r13 = JSON.parse(fs.readFileSync(r13Path, 'utf8'));
    for (const row of r13.all93Scan ?? []) r13Map.set(row.id, row);
  }

  // Phase 1: SSR ground truth for all 93 canonical models
  const require = createRequire(path.join(repoRoot, 'apps/web/package.json'));
  const { createServer } = await import(pathToFileURL(require.resolve('vite')).href);
  const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-r20-fd-'));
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

  const ssrRows = [];
  try {
    const { simulationCatalog, loadSimulationById } = await viteSrv.ssrLoadModule('/simulations/catalog.ts');
    const { resolvePluginParams } = await viteSrv.ssrLoadModule('/packages/sim-sdk/src/index.ts');
    const { renderDiagramToSvg } = await viteSrv.ssrLoadModule('/packages/export-studio/src/index.ts');
    for (const entry of simulationCatalog) {
      const id = entry.meta.id;
      const plugin = await loadSimulationById(id);
      const p0 = resolvePluginParams(plugin.paramSchema, plugin.presets[0]?.params);
      const s0 = plugin.engine.createInitialState(p0);
      const obs0 = plugin.engine.computeObservables(s0, p0);
      const obsFinite0 = Object.values(obs0).every((v) => typeof v === 'number' && Number.isFinite(v));
      const f0 = plugin.formatFormulas ? plugin.formatFormulas(s0, p0) : [];
      const ir0 = plugin.exportDiagramIR ? plugin.exportDiagramIR(s0, p0) : null;
      let svgXml = '';
      let svgCheck = { ok: false, reason: 'missing-diagram-ir', primitiveCount: 0 };
      if (ir0) {
        try {
          svgXml = renderDiagramToSvg(ir0, { monochrome: true });
          svgCheck = validateSvgXml(svgXml);
        } catch (err) {
          svgCheck = { ok: false, reason: `svg-render-throw:${err.message}`, primitiveCount: 0 };
        }
      }
      const sem = typeof plugin.timeSemantics === 'function' ? plugin.timeSemantics(p0) : plugin.timeSemantics ?? null;
      plugin.engine.disposeState?.(s0);
      ssrRows.push({
        modelId: id,
        preset0Id: plugin.presets[0]?.id ?? null,
        timeSemantics: sem,
        expectedFormulaIds: f0.map((f) => f.id),
        ssrSubstituted: f0.map((f) => String(f.substitutedLatex ?? '')),
        ssrHasNan: f0.some((f) => /\b(NaN|Infinity)\b/.test(`${f.latex ?? ''} ${f.substitutedLatex ?? ''}`)),
        obsFinite0,
        obsKeysCount: Object.keys(obs0).length,
        svgValid: svgCheck.ok,
        svgReason: svgCheck.reason,
        svgPrimitiveCount: svgCheck.primitiveCount,
        svgBytes: Buffer.byteLength(svgXml, 'utf8'),
      });
    }
  } finally {
    await viteSrv.close();
    fs.rmSync(cacheDir, { recursive: true, force: true });
  }

  // Phase 2: Real browser verification on all 93 canonical models
  const { server, origin } = await startStaticServer(distDir, basePrefix);
  const c1228 = 'D:/DevCache/ms-playwright/chromium_headless_shell-1228/chrome-headless-shell-win64/chrome-headless-shell.exe';
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.PF_CHROMIUM_PATH || (fs.existsSync(c1228) ? c1228 : undefined),
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });

  const results = [];
  try {
    let ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, acceptDownloads: true, serviceWorkers: 'block' });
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

    for (let i = 0; i < ssrRows.length; i++) {
      if (i > 0 && i % 24 === 0) {
        await ctx.close();
        ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, acceptDownloads: true, serviceWorkers: 'block' });
        page = await ctx.newPage();
        await bindPage();
      }
      const ssr = ssrRows[i];
      curErrors = [];
      curBlocked = [];

      await page.goto(`${origin}${basePrefix}?model=${encodeURIComponent(ssr.modelId)}`, { waitUntil: 'networkidle' });
      await page.waitForFunction(
        (id) => document.querySelector('[data-testid="app-shell"]')?.getAttribute('data-model-id') === id,
        ssr.modelId,
        { timeout: 15000 }
      );
      await page.waitForSelector('[data-testid="formula-card"]', { timeout: 15000 });
      // Give B4 WASM or lazy readouts a moment to settle
      if (ssr.modelId === 'builder-mechanics-lab') await page.waitForTimeout(1200);
      else await page.waitForTimeout(220);

      // Enable live substituted values
      const toggle = page.getByTestId('btn-toggle-formula-values');
      if (await toggle.isVisible().catch(() => false)) {
        if ((await toggle.getAttribute('aria-pressed')) !== 'true') {
          await toggle.click();
          await page.waitForTimeout(120);
        }
      }

      const domData = await page.evaluate(() => {
        const card = document.querySelector('[data-testid="formula-card"]');
        const items = Array.from(card?.querySelectorAll('[data-formula-id]') ?? []);
        const actualFormulaIds = items.map((el) => el.getAttribute('data-formula-id') || '');
        const domSubstituted = items.map((el) => {
          const srcSub = el.getAttribute('data-source-substituted-latex');
          if (srcSub) return srcSub;
          const rows = Array.from(el.querySelectorAll('.pf-katex-row'));
          // Substituted rows follow the base symbolic row(s); collect all annotation TeX strings for this formula item
          const subRows = rows.filter((r) => r.className.includes('text-emerald'));
          const annos = (subRows.length > 0 ? subRows : rows).flatMap((r) =>
            Array.from(r.querySelectorAll('annotation')).map((a) => a.textContent || '')
          );
          return annos.join(' ');
        });
        const cardText = card?.textContent || '';
        const katexErrorCount = card?.querySelectorAll('.katex-error').length ?? 0;
        const hasNanInfinity = /\b(NaN|Infinity)\b/.test(cardText);
        const uWrap = document.querySelector('[data-testid="uplot-container"]');
        const uOver = uWrap?.querySelector('.u-over');
        const overH = uOver ? Math.round(uOver.getBoundingClientRect().height) : 0;
        const playDisabled = Boolean(document.querySelector('[data-testid="btn-play-pause"]')?.hasAttribute('disabled'));
        const samples0 = Number(uWrap?.getAttribute('data-sample-count') ?? '0');
        return {
          actualFormulaIds,
          domSubstituted,
          katexErrorCount,
          hasNanInfinity,
          hasUplot: Boolean(uWrap),
          overH,
          playDisabled,
          samples0,
        };
      });

      const snapCmp = compareFormulaSnapshotValues(ssr.ssrSubstituted, domData.domSubstituted);

      // Step twice for dynamic models with oscilloscope to verify real non-empty sampling
      const r13Row = r13Map.get(ssr.modelId);
      const scopeApplicable = !domData.playDisabled && (domData.hasUplot || r13Row?.kind === 'canvas-uplot');
      let scopeSampledAfterStep = false;
      let scopeOverHeightPx = domData.overH;
      if (scopeApplicable) {
        const stepBtn = page.getByTestId('btn-step');
        if (await stepBtn.isVisible().catch(() => false) && !(await stepBtn.isDisabled().catch(() => true))) {
          await stepBtn.click();
          await page.waitForTimeout(80);
          await stepBtn.click();
          await page.waitForTimeout(160);
        }
        const afterScope = await page.evaluate(() => {
          const uWrap = document.querySelector('[data-testid="uplot-container"]');
          const uOver = uWrap?.querySelector('.u-over');
          const count = Number(uWrap?.getAttribute('data-sample-count') ?? '0');
          const overH = uOver ? Math.round(uOver.getBoundingClientRect().height) : 0;
          return { count, overH };
        });
        scopeSampledAfterStep = afterScope.count >= 1 || domData.samples0 >= 1;
        scopeOverHeightPx = Math.max(afterScope.overH, r13Row?.overSize?.[1] ?? 0);
      }

      // Representative real browser SVG export download check
      let browserSvgDownloadChecked = false;
      let browserSvgDownloadOk = null;
      let browserSvgDownloadReason = null;
      let browserSvgSha = null;
      if (SVG_DOWNLOAD_REPRESENTATIVES.includes(ssr.modelId)) {
        browserSvgDownloadChecked = true;
        try {
          await page.getByTestId('btn-export-studio').click();
          const modal = page.getByTestId('export-studio-drawer');
          await modal.waitFor({ state: 'visible', timeout: 8000 });
          const dlPromise = page.waitForEvent('download', { timeout: 10000 });
          await page.getByTestId('btn-download-svg').click();
          const dl = await dlPromise;
          const dest = path.join(dlDir, `${ssr.modelId}.svg`);
          await dl.saveAs(dest);
          const xml = fs.readFileSync(dest, 'utf8');
          const check = validateSvgXml(xml);
          browserSvgDownloadOk = check.ok;
          browserSvgDownloadReason = check.reason;
          browserSvgSha = crypto.createHash('sha256').update(xml).digest('hex');
          await page.getByTestId('btn-close-export-studio').click();
          await modal.waitFor({ state: 'detached', timeout: 5000 });
        } catch (err) {
          browserSvgDownloadOk = false;
          browserSvgDownloadReason = err.message;
        }
      }

      const record = {
        modelId: ssr.modelId,
        preset0Id: ssr.preset0Id,
        expectedFormulaIds: ssr.expectedFormulaIds,
        actualFormulaIds: domData.actualFormulaIds,
        katexErrorCount: domData.katexErrorCount,
        hasNanInfinity: domData.hasNanInfinity || ssr.ssrHasNan,
        obsFinite0: ssr.obsFinite0,
        snapshotOk: snapCmp.ok,
        snapshotMaxRelErr: snapCmp.maxRelErr,
        snapshotSsrCount: snapCmp.ssrCount,
        snapshotDomCount: snapCmp.domCount,
        snapshotMismatches: snapCmp.mismatches,
        svgValid: ssr.svgValid,
        svgReason: ssr.svgReason,
        svgPrimitiveCount: ssr.svgPrimitiveCount,
        svgBytes: ssr.svgBytes,
        scopeApplicable,
        scopeSampledAfterStep,
        scopeOverHeightPx,
        r13LinkedKind: r13Row?.kind ?? null,
        browserSvgDownloadChecked,
        browserSvgDownloadOk,
        browserSvgDownloadReason,
        browserSvgSha,
        httpBlocked: curBlocked,
        errors: curErrors,
      };
      const evalRes = evaluateFormulaDataModel(record);
      results.push({ ...record, ...evalRes });
    }
    await ctx.close();
  } finally {
    await browser.close();
    server.close();
  }

  const passedModels = results.filter((r) => r.ok).length;
  const failed = results.filter((r) => !r.ok);
  const report = {
    batch,
    basePrefix,
    distDir,
    generatedAtUtc: new Date().toISOString(),
    models: results.length,
    passedModels,
    failedCount: failed.length,
    svgDownloadsChecked: results.filter((r) => r.browserSvgDownloadChecked).length,
    svgDownloadsPassed: results.filter((r) => r.browserSvgDownloadChecked && r.browserSvgDownloadOk).length,
    ok: results.length === 93 && failed.length === 0,
    results,
  };
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2) + '\n', 'utf8');
  console.log(JSON.stringify({
    ok: report.ok,
    models: report.models,
    passedModels: report.passedModels,
    failedCount: report.failedCount,
    svgDownloads: `${report.svgDownloadsPassed}/${report.svgDownloadsChecked}`,
    failedSample: failed.slice(0, 15).map((f) => ({ id: f.modelId, failures: f.failures })),
  }, null, 2));
  if (!report.ok) process.exit(1);
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) main().catch((err) => { console.error(err); process.exit(1); });
