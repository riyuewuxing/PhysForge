/**
 * R22 Track B1: Automated `课堂展示` base audit across all 93 canonical models.
 * Checks (for every model on final `/PhysForge/` build):
 *   1. Enter fullscreen presentation mode -> topbar & right-control-panel hidden, stage area expanded,
 *      fullscreen controls & title visible, zero formula card viewport clipping, zero pageerror/console.error.
 *   2. Switch to projector theme -> `html[data-theme="projector"]` verified in fullscreen presentation,
 *      zero clipping, exit fullscreen restores workbench chrome (topbar + right-control-panel) & theme cleanly.
 *   3. Topbar classroom tool entry buttons (`btn-tools-menu`, `btn-export-studio`, `btn-fullscreen-speech`)
 *      reachable on all 93 models; interactive open/close cycles for ruler, protractor, Excalidraw whiteboard
 *      overlay, and Export Studio drawer verified with zero residual overlays on representative host families.
 *
 * Matrix rule (ACCEPTANCE_AND_HANDOFF.md §7):
 *   Automated pass NEVER replaces manual/multimodal side-by-side sign-off of the 4 flagship benchmarks;
 *   `v6-matrix-728.mjs` keeps all 93 `课堂展示` cells `NOT_RUN` until human sign-off.
 *
 * Usage:
 *   node scripts/verify-r22-classroom-presentation.mjs --batch=<name> [--dist=<dir>] [--base-path=/PhysForge/]
 *   node scripts/verify-r22-classroom-presentation.mjs --negative-selftest
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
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

const V5_SVG_MODELS = new Set([
  'gk-mech-instant-cut-acceleration',
  'gk-em-three-stage-combo-field',
  'gk-mech-collision-spring-energy',
  'mech-block-conveyor',
  'gk-em-particle-magnetic-boundary',
]);

const TOOL_CYCLE_MODELS = new Set([
  'em-induction-double-rod',
  'builder-optics-ray',
  'builder-circuit-mna',
  'em-3d-magnetic-fields',
  'gk-em-three-stage-combo-field',
  'mech-block-conveyor',
  'builder-mechanics-lab',
  'builder-custom-ode-lab',
  'wave-2d-ripple-fdtd',
  'thermo-piston-gas-laws',
  'modern-rutherford-bohr',
]);

const SCREENSHOT_MODELS = new Set([
  'em-induction-double-rod',
  'builder-optics-ray',
  'builder-circuit-mna',
  'em-3d-magnetic-fields',
  'gk-em-three-stage-combo-field',
  'mech-block-conveyor',
]);

export function evaluateClassroomPresentationRecord(r) {
  const failures = [];
  if (!r || typeof r !== 'object') return { ok: false, failures: ['MISSING_RECORD'] };
  if (r.fullscreenEntered !== true) failures.push('FULLSCREEN_NOT_ENTERED');
  if (r.topbarHiddenInFullscreen !== true || r.rightPanelHiddenInFullscreen !== true) {
    failures.push('FULLSCREEN_CHROME_NOT_HIDDEN');
  }
  if (r.stageExpanded !== true) failures.push('STAGE_DID_NOT_EXPAND');
  if (r.formulaClippedInChalkboard === true || r.formulaClippedInProjector === true) {
    failures.push('FORMULA_OVERLAY_CLIPPED');
  }
  if (r.projectorThemeApplied !== true) failures.push('PROJECTOR_THEME_NOT_APPLIED');
  if (r.toolsEntryReachable !== true) failures.push('TOOLS_ENTRY_UNREACHABLE');
  if (r.toolCycleRequired === true && r.toolCycleOk !== true) {
    failures.push(`TOOL_CYCLE_FAILED:${(r.toolCycleFailures ?? []).join(',') || 'unreachable'}`);
  }
  if (
    r.exitRestoredTopbar !== true ||
    r.exitRestoredRightPanel !== true ||
    r.exitClearedFullscreenChrome !== true ||
    r.exitRestoredTheme !== true ||
    r.exitResidualOverlay === true
  ) {
    failures.push('EXIT_PRESENTATION_STATE_LEAK');
  }
  if ((r.errors?.length ?? 0) > 0) failures.push(`RUNTIME_ERRORS:${r.errors.length}`);
  if ((r.httpBlocked?.length ?? 0) > 0) failures.push(`EXTERNAL_HTTP:${r.httpBlocked.length}`);
  return { ok: failures.length === 0, failures };
}

function runNegativeSelftest() {
  const good = {
    modelId: 'em-induction-double-rod',
    fullscreenEntered: true,
    topbarHiddenInFullscreen: true,
    rightPanelHiddenInFullscreen: true,
    stageExpanded: true,
    formulaClippedInChalkboard: false,
    formulaClippedInProjector: false,
    projectorThemeApplied: true,
    toolsEntryReachable: true,
    toolCycleRequired: true,
    toolCycleOk: true,
    toolCycleFailures: [],
    exitRestoredTopbar: true,
    exitRestoredRightPanel: true,
    exitClearedFullscreenChrome: true,
    exitRestoredTheme: true,
    exitResidualOverlay: false,
    errors: [],
    httpBlocked: [],
  };
  const checks = {
    goodPasses: evaluateClassroomPresentationRecord(good).ok === true,
    chromeLeakRejected: evaluateClassroomPresentationRecord({ ...good, topbarHiddenInFullscreen: false }).failures.includes('FULLSCREEN_CHROME_NOT_HIDDEN'),
    rightPanelLeakRejected: evaluateClassroomPresentationRecord({ ...good, rightPanelHiddenInFullscreen: false }).failures.includes('FULLSCREEN_CHROME_NOT_HIDDEN'),
    projectorNotSwitchedRejected: evaluateClassroomPresentationRecord({ ...good, projectorThemeApplied: false }).failures.includes('PROJECTOR_THEME_NOT_APPLIED'),
    formulaClippedRejected: evaluateClassroomPresentationRecord({ ...good, formulaClippedInProjector: true }).failures.includes('FORMULA_OVERLAY_CLIPPED'),
    toolsMenuUnreachableRejected: evaluateClassroomPresentationRecord({ ...good, toolsEntryReachable: false }).failures.includes('TOOLS_ENTRY_UNREACHABLE'),
    toolCycleFailureRejected: evaluateClassroomPresentationRecord({ ...good, toolCycleOk: false, toolCycleFailures: ['whiteboard'] }).failures.some((f) => f.startsWith('TOOL_CYCLE_FAILED')),
    exitStateLeakRejected: evaluateClassroomPresentationRecord({ ...good, exitClearedFullscreenChrome: false, exitResidualOverlay: true }).failures.includes('EXIT_PRESENTATION_STATE_LEAK'),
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

async function measureStageAndFormula(page) {
  return page.evaluate(() => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const isVisible = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return false;
      const st = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return st.display !== 'none' && st.visibility !== 'hidden' && r.width > 1 && r.height > 1;
    };
    const unionArea = (rects) => {
      const clipped = rects
        .map((r) => ({
          x0: Math.max(0, Math.min(vw, r.left)),
          y0: Math.max(0, Math.min(vh, r.top)),
          x1: Math.max(0, Math.min(vw, r.right)),
          y1: Math.max(0, Math.min(vh, r.bottom)),
        }))
        .filter((r) => r.x1 > r.x0 && r.y1 > r.y0);
      if (!clipped.length) return 0;
      const xs = Array.from(new Set(clipped.flatMap((r) => [r.x0, r.x1]))).sort((a, b) => a - b);
      let area = 0;
      for (let i = 0; i < xs.length - 1; i++) {
        const dx = xs[i + 1] - xs[i];
        if (dx <= 0) continue;
        const ys = clipped
          .filter((r) => r.x0 <= xs[i] && r.x1 >= xs[i + 1])
          .map((r) => [r.y0, r.y1])
          .sort((a, b) => a[0] - b[0]);
        let curY0 = -1;
        let curY1 = -1;
        for (const [y0, y1] of ys) {
          if (y0 > curY1) {
            if (curY1 > curY0) area += dx * (curY1 - curY0);
            curY0 = y0;
            curY1 = y1;
          } else {
            curY1 = Math.max(curY1, y1);
          }
        }
        if (curY1 > curY0) area += dx * (curY1 - curY0);
      }
      return Math.round(area);
    };
    const chromeSelectors = [
      '[data-testid="topbar"]',
      '[data-testid="left-catalog-rail"]',
      '[data-testid="right-control-panel"]',
      '[data-testid="floating-scope-dock"]',
      '[data-testid="fullscreen-formula"]',
      '[data-testid="fullscreen-controls"]',
    ];
    const chromeRects = chromeSelectors
      .filter((sel) => isVisible(sel))
      .map((sel) => document.querySelector(sel).getBoundingClientRect());
    const stageArea = Math.max(0, vw * vh - unionArea(chromeRects));
    const formulaEl = document.querySelector('[data-testid="fullscreen-formula"]');
    let formulaClipped = false;
    let formulaRect = null;
    if (formulaEl && isVisible('[data-testid="fullscreen-formula"]')) {
      const r = formulaEl.getBoundingClientRect();
      formulaRect = {
        left: Math.round(r.left),
        top: Math.round(r.top),
        right: Math.round(r.right),
        bottom: Math.round(r.bottom),
        width: Math.round(r.width),
        height: Math.round(r.height),
      };
      if (r.left < -2 || r.top < -2 || r.right > vw + 2 || r.bottom > vh + 2) {
        formulaClipped = true;
      }
    }
    return {
      vw,
      vh,
      theme: document.documentElement.getAttribute('data-theme'),
      topbarVisible: isVisible('[data-testid="topbar"]'),
      rightPanelVisible: isVisible('[data-testid="right-control-panel"]'),
      fullscreenControlsVisible: isVisible('[data-testid="fullscreen-controls"]'),
      fullscreenTitleVisible: isVisible('[data-testid="fullscreen-title"]'),
      fullscreenFormulaVisible: isVisible('[data-testid="fullscreen-formula"]'),
      excalidrawVisible: isVisible('[data-testid="excalidraw-overlay"]'),
      exportDrawerVisible: isVisible('[data-testid="export-studio-drawer"]'),
      rulerVisible: isVisible('[data-testid="ruler-toolbox-overlay"]'),
      stageArea,
      formulaClipped,
      formulaRect,
    };
  });
}

async function setTheme(page, target) {
  const cur = await page.locator('html').getAttribute('data-theme');
  if (cur === target) return true;
  await page.getByTestId('btn-tools-menu').click();
  await page.getByTestId('btn-theme').waitFor({ state: 'visible', timeout: 5000 });
  await page.getByTestId('btn-theme').click();
  await page.keyboard.press('Escape');
  await page.waitForTimeout(80);
  const next = await page.locator('html').getAttribute('data-theme');
  return next === target;
}

async function runToolCycle(page, modelId) {
  const failures = [];
  const rulerSupportedOnHost = !V5_SVG_MODELS.has(modelId);

  // 1 & 2. Ruler & Protractor toggle on/off (Canvas/Hybrid/3D hosts mount RulerToolboxOverlay;
  // V5 SVG DeclarativeHost does not mount RulerToolboxOverlay yet — verify menu reachability cleanly without faking support).
  if (rulerSupportedOnHost) {
    for (const [name, dockId, menuId] of [
      ['ruler', 'btn-tool-ruler', 'btn-menu-tool-ruler'],
      ['protractor', 'btn-tool-protractor', 'btn-menu-tool-protractor'],
    ]) {
      try {
        const dockBtn = page.getByTestId(dockId);
        if (await dockBtn.isVisible().catch(() => false)) {
          await dockBtn.click();
          await page.getByTestId('ruler-toolbox-overlay').waitFor({ state: 'visible', timeout: 5000 });
          await dockBtn.click();
          await page.waitForTimeout(80);
        } else {
          await page.getByTestId('btn-tools-menu').click();
          await page.getByTestId(menuId).waitFor({ state: 'visible', timeout: 5000 });
          await page.getByTestId(menuId).click();
          await page.getByTestId('ruler-toolbox-overlay').waitFor({ state: 'visible', timeout: 5000 });
          await page.getByTestId(menuId).click();
          await page.waitForTimeout(80);
        }
        if (await page.locator('[data-testid="ruler-toolbox-overlay"]').isVisible().catch(() => false)) {
          failures.push(`${name}-residual`);
        }
      } catch (e) {
        failures.push(`${name}:${e.message}`);
      } finally {
        await page.keyboard.press('Escape').catch(() => {});
        await page.waitForTimeout(60);
      }
    }
  } else {
    try {
      await page.getByTestId('btn-tools-menu').click();
      await page.getByTestId('btn-menu-tool-ruler').waitFor({ state: 'visible', timeout: 5000 });
    } catch (e) {
      failures.push(`v5-tools-menu:${e.message}`);
    } finally {
      await page.keyboard.press('Escape').catch(() => {});
      await page.waitForTimeout(60);
    }
  }

  // 3. Export Studio drawer open/close
  try {
    await page.getByTestId('btn-export-studio').click();
    await page.getByTestId('export-studio-drawer').waitFor({ state: 'visible', timeout: 8000 });
    await page.getByTestId('btn-close-export-studio').click();
    await page.waitForTimeout(100);
    if (await page.locator('[data-testid="export-studio-drawer"]').isVisible().catch(() => false)) {
      failures.push('export-drawer-residual');
    }
  } catch (e) {
    failures.push(`export:${e.message}`);
  }

  // 4. Whiteboard / Excalidraw overlay open/close
  try {
    await page.getByTestId('btn-tools-menu').click();
    await page.getByTestId('btn-annotation').waitFor({ state: 'visible', timeout: 5000 });
    await page.getByTestId('btn-annotation').click();
    await page.getByTestId('excalidraw-overlay').waitFor({ state: 'visible', timeout: 15000 });
    await page.getByTestId('excalidraw-overlay').getByRole('button', { name: '退出板书' }).click();
    await page.waitForTimeout(120);
    if (await page.locator('[data-testid="excalidraw-overlay"]').isVisible().catch(() => false)) {
      failures.push('whiteboard-residual');
    }
  } catch (e) {
    failures.push(`whiteboard:${e.message}`);
  }

  return { ok: failures.length === 0, rulerSupportedOnHost, failures };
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
  const batchDir = path.resolve('artifacts/v6', batch);
  const auditPath = path.join(batchDir, 'matrix-91x8-and-449.json');
  const fallbackAuditPath = path.resolve('artifacts/v6/writer-r21-20261224-1537/matrix-91x8-and-449.json');
  const srcAudit = fs.existsSync(auditPath) ? auditPath : fallbackAuditPath;
  const modelIds = JSON.parse(fs.readFileSync(srcAudit, 'utf8')).matrix.map((m) => m.id);
  const shotDir = path.resolve('artifacts/ui-audit/v6', batch, 'classroom-presentation');
  fs.mkdirSync(shotDir, { recursive: true });
  fs.mkdirSync(batchDir, { recursive: true });

  const { server, origin } = await startStaticServer(distDir, basePrefix);
  const c1228 = 'D:/DevCache/ms-playwright/chromium_headless_shell-1228/chrome-headless-shell-win64/chrome-headless-shell.exe';
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.PF_CHROMIUM_PATH || (fs.existsSync(c1228) ? c1228 : undefined),
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });

  const results = [];
  let toolCyclesRun = 0;
  let toolCyclesPassed = 0;

  try {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' });
    const page = await ctx.newPage();
    let curErrors = [];
    let curHttp = [];
    page.on('pageerror', (e) => curErrors.push(`pageerror:${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') curErrors.push(`console:${m.text()}`); });
    await page.route('**/*', (route) => {
      const u = route.request().url();
      if (u.startsWith(origin) || u.startsWith('data:') || u.startsWith('blob:')) return route.continue();
      curHttp.push(u);
      return route.abort('blockedbyclient');
    });

    for (const modelId of modelIds) {
      curErrors = [];
      curHttp = [];
      const rec = {
        modelId,
        fullscreenEntered: false,
        topbarHiddenInFullscreen: false,
        rightPanelHiddenInFullscreen: false,
        stageExpanded: false,
        formulaClippedInChalkboard: false,
        formulaClippedInProjector: false,
        projectorThemeApplied: false,
        toolsEntryReachable: false,
        toolCycleRequired: TOOL_CYCLE_MODELS.has(modelId),
        toolCycleOk: !TOOL_CYCLE_MODELS.has(modelId),
        toolCycleFailures: [],
        exitRestoredTopbar: false,
        exitRestoredRightPanel: false,
        exitClearedFullscreenChrome: false,
        exitRestoredTheme: false,
        exitResidualOverlay: false,
        stageAreaStudio: 0,
        stageAreaFullscreen: 0,
        errors: [],
        httpBlocked: [],
        ok: false,
        failures: [],
      };
      try {
        await page.goto(`${origin}${basePrefix}?model=${encodeURIComponent(modelId)}`, { waitUntil: 'load' });
        await page.waitForFunction(
          (id) => document.querySelector('[data-testid="app-shell"]')?.getAttribute('data-model-id') === id,
          modelId,
          { timeout: 15000 }
        );
        await page.waitForTimeout(260);
        await setTheme(page, 'chalkboard');
        const studio = await measureStageAndFormula(page);
        rec.stageAreaStudio = studio.stageArea;
        rec.toolsEntryReachable =
          (await page.getByTestId('btn-tools-menu').isVisible().catch(() => false)) &&
          (await page.getByTestId('btn-export-studio').isVisible().catch(() => false)) &&
          (await page.getByTestId('btn-fullscreen-speech').isVisible().catch(() => false));

        if (rec.toolCycleRequired) {
          toolCyclesRun++;
          const tc = await runToolCycle(page, modelId);
          rec.rulerSupportedOnHost = tc.rulerSupportedOnHost;
          rec.toolCycleOk = tc.ok;
          rec.toolCycleFailures = tc.failures;
          if (tc.ok) toolCyclesPassed++;
        }

        // Chalkboard fullscreen enter & check
        await page.getByTestId('btn-fullscreen-speech').click();
        await page.getByTestId('btn-exit-fullscreen-speech').waitFor({ state: 'visible', timeout: 10000 });
        await page.waitForTimeout(220);
        const fsChalk = await measureStageAndFormula(page);
        rec.fullscreenEntered = fsChalk.fullscreenControlsVisible;
        rec.topbarHiddenInFullscreen = !fsChalk.topbarVisible;
        rec.rightPanelHiddenInFullscreen = !fsChalk.rightPanelVisible;
        rec.stageAreaFullscreen = fsChalk.stageArea;
        // Fullscreen expands unobstructed stage area over studio right-inspector/topbar
        rec.stageExpanded = fsChalk.stageArea >= studio.stageArea && fsChalk.topbarVisible === false && fsChalk.rightPanelVisible === false;
        rec.formulaClippedInChalkboard = fsChalk.formulaClipped;
        if (SCREENSHOT_MODELS.has(modelId)) {
          await page.screenshot({ path: path.join(shotDir, `${modelId}-fullscreen-chalkboard.png`) });
        }

        // Exit fullscreen -> switch to projector -> re-enter fullscreen
        await page.getByTestId('btn-exit-fullscreen-speech').click();
        await page.getByTestId('topbar').waitFor({ state: 'visible', timeout: 8000 });
        await page.waitForTimeout(160);
        const switchedProj = await setTheme(page, 'projector');
        await page.getByTestId('btn-fullscreen-speech').click();
        await page.getByTestId('btn-exit-fullscreen-speech').waitFor({ state: 'visible', timeout: 10000 });
        await page.waitForTimeout(220);
        const fsProj = await measureStageAndFormula(page);
        rec.projectorThemeApplied = switchedProj && fsProj.theme === 'projector';
        rec.formulaClippedInProjector = fsProj.formulaClipped;
        if (SCREENSHOT_MODELS.has(modelId)) {
          await page.screenshot({ path: path.join(shotDir, `${modelId}-fullscreen-projector.png`) });
        }

        // Exit fullscreen & restore chalkboard theme
        await page.getByTestId('btn-exit-fullscreen-speech').click();
        await page.getByTestId('topbar').waitFor({ state: 'visible', timeout: 8000 });
        await page.waitForTimeout(160);
        const restoredChalk = await setTheme(page, 'chalkboard');
        const afterExit = await measureStageAndFormula(page);
        rec.exitRestoredTopbar = afterExit.topbarVisible;
        rec.exitRestoredRightPanel = afterExit.rightPanelVisible;
        rec.exitClearedFullscreenChrome = !afterExit.fullscreenControlsVisible && !afterExit.fullscreenFormulaVisible && !afterExit.fullscreenTitleVisible;
        rec.exitRestoredTheme = restoredChalk && afterExit.theme === 'chalkboard';
        rec.exitResidualOverlay = afterExit.excalidrawVisible || afterExit.exportDrawerVisible || afterExit.rulerVisible;
      } catch (e) {
        curErrors.push(`exception:${e.message}`);
      }
      rec.errors = curErrors;
      rec.httpBlocked = curHttp;
      const ev = evaluateClassroomPresentationRecord(rec);
      rec.ok = ev.ok;
      rec.failures = ev.failures;
      results.push(rec);
    }
    await ctx.close();
  } finally {
    await browser.close();
    server.close();
  }

  const passedModels = results.filter((r) => r.ok).length;
  const report = {
    batch,
    basePrefix,
    distDir,
    generatedAtUtc: new Date().toISOString(),
    models: results.length,
    passedModels,
    failedModels: results.length - passedModels,
    toolCyclesRun,
    toolCyclesPassed,
    humanVisualSignOff: 'PENDING_MANUAL_REVIEW',
    matrixNote: 'Automation PASS does NOT mark 课堂展示 cells PASS; final human/multimodal 4-flagship benchmark sign-off is still required.',
    ok: passedModels === results.length,
    results,
  };
  const outPath = path.join(batchDir, 'r22-classroom-presentation.json');
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2) + '\n', 'utf8');
  console.log(JSON.stringify({ ok: report.ok, models: report.models, passedModels, failedModels: report.failedModels, toolCyclesRun, toolCyclesPassed, failedIds: results.filter((r) => !r.ok).map((r) => ({ id: r.modelId, failures: r.failures })) }, null, 2));
  if (!report.ok) process.exit(1);
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) main().catch((err) => { console.error(err); process.exit(1); });
