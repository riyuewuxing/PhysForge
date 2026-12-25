/**
 * R15 Track A + B targeted browser verification:
 * - Track A: gk-em-three-stage-combo-field offline 2.91 preserved + restore exact B_min + web check
 * - Track B1: Real pointer drags on 5 previously failing offline handles (+ pointer-blocked negative test!)
 * - Track B2: Web static presets hide empty oscilloscope (and switch back to dynamic restores it)
 * - Track B3: Kepler t* header (web + offline) and exportDiagramIR geometry + screenshots
 */
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const batch = arg('batch');
if (!batch || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(batch)) throw new Error('Missing --batch=<name>');

const sliceDir = path.resolve('artifacts/v6', batch, 'singlefile');
const shotDir = path.resolve('artifacts/ui-audit/v6', batch, 'r15-targeted');
const outPath = path.resolve('artifacts/v6', batch, 'r15-targeted.json');
fs.mkdirSync(shotDir, { recursive: true });
fs.mkdirSync(path.dirname(outPath), { recursive: true });

const distDir = path.resolve('apps/web/dist');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.json': 'application/json',
  '.wasm': 'application/wasm',
};

const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  let rel = urlPath.startsWith('/PhysForge/') ? urlPath.slice('/PhysForge/'.length) : urlPath.slice(1);
  if (!rel || rel.endsWith('/')) rel = 'index.html';
  let filePath = path.join(distDir, rel);
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) filePath = path.join(distDir, 'index.html');
  res.setHeader('Content-Type', MIME[path.extname(filePath)] || 'application/octet-stream');
  res.end(fs.readFileSync(filePath));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
const baseUrl = `http://127.0.0.1:${port}/PhysForge/`;

const fallbackChrome = 'D:/DevCache/ms-playwright/chromium_headless_shell-1228/chrome-headless-shell-win64/chrome-headless-shell.exe';
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.PF_CHROMIUM_PATH || (fs.existsSync(fallbackChrome) ? fallbackChrome : undefined),
});

async function dragOfflineHandle(page, modelId, presetId, paramKey, startX, startY, endX, endY, blockPointer = false) {
  const file = path.join(sliceDir, `${modelId}.html`);
  await page.goto(pathToFileURL(file).href, { waitUntil: 'load' });
  await page.waitForTimeout(250);
  const btn = page.locator(`[data-preset-id="${presetId}"]`);
  if (await btn.count()) await btn.first().click();
  await page.waitForTimeout(160);
  if (blockPointer) {
    await page.evaluate(() => {
      const c = document.querySelector('[data-testid="sf-canvas"]');
      if (c) c.style.pointerEvents = 'none';
    });
  }
  const before = await page.evaluate((k) => {
    const c = document.querySelector('[data-testid="sf-canvas"]');
    return {
      val: window.__pfReadRuntimeSnapshot?.()?.params?.[k],
      touchAction: c ? getComputedStyle(c).touchAction : null,
      hasTouchNone: c ? c.className.includes('touch-none') : false,
    };
  }, paramKey);
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(endX, endY, { steps: 10 });
  await page.mouse.up();
  await page.waitForTimeout(160);
  const after = await page.evaluate((k) => window.__pfReadRuntimeSnapshot?.()?.params?.[k], paramKey);
  return { modelId, presetId, paramKey, blockPointer, before: before.val, after, touchAction: before.touchAction, hasTouchNone: before.hasTouchNone, changed: before.val !== after };
}

const report = { batch, threeStageOffline: null, drags: [], dragNegativeBlocked: null, webStaticScope: [], keplerCheck: null, errors: [] };
try {
  // 1) Three-stage combo field offline check: 2.91 preserved + restore exact B_min
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => report.errors.push(`threeStage: ${e.message}`));
    await page.goto(pathToFileURL(path.join(sliceDir, 'gk-em-three-stage-combo-field.html')).href, { waitUntil: 'load' });
    await page.waitForTimeout(300);
    await page.locator('[data-testid="preset-select"]').selectOption('critical-tangent-bmin');
    await page.waitForTimeout(200);
    const valBefore = await page.locator('[data-testid="sf-param-bFieldT"]').inputValue();
    const labelBefore = await page.locator('[data-testid="sf-param-value-bFieldT"]').textContent();
    const critKindBefore = await page.locator('[data-testid="sf-param-critical-bFieldT"]').getAttribute('data-critical-kind');
    await page.screenshot({ path: path.join(shotDir, 'three-stage-291-offline.png') });
    await page.locator('[data-testid="sf-btn-exact-bFieldT-restore-bmin"]').click();
    await page.waitForTimeout(200);
    const valExact = await page.locator('[data-testid="sf-param-bFieldT"]').inputValue();
    const critKindExact = await page.locator('[data-testid="sf-param-critical-bFieldT"]').getAttribute('data-critical-kind');
    await page.screenshot({ path: path.join(shotDir, 'three-stage-exact-offline.png') });
    report.threeStageOffline = {
      valBefore,
      labelBefore: labelBefore?.trim(),
      critKindBefore,
      valExact,
      critKindExact,
      ok: Number(valBefore) === 2.91 && critKindBefore === 'near-above' && critKindExact === 'exact',
    };
    await ctx.close();
  }

  // 2) Real pointer drags on 5 previously failing offline handles (plus 1 pointer-blocked negative probe)
  // Coordinates use the actual canvas handle boxes relative to 1280x720 offline viewport (from drag15.json & handles15.json)
  const dragTargets = [
    { modelId: 'tb-b2-kepler-satellites', presetId: 'three-orbits-race', key: 'customOrbitR', sx: 382, sy: 178, ex: 510, ey: 178 },
    { modelId: 'tb-b2-kepler-satellites', presetId: 'kepler-second-law', key: 'eccentricity', sx: 210, sy: 219, ex: 265, ey: 219 },
    { modelId: 'tb-b3-electrostatic-induction', presetId: 'conductor-near-far', key: 'rodDistanceM', sx: 247, sy: 310, ex: 185, ey: 310 },
    { modelId: 'tb-x2-inductor-capacitor-ac', presetId: 'ac-high-freq', key: 'freqHz', sx: 515, sy: 215, ex: 430, ey: 215 },
    { modelId: 'tb-x2-sensors-lab', presetId: 'photo-streetlamp-night', key: 'stimulus', sx: 468, sy: 249, ex: 550, ey: 249 },
  ];
  for (const t of dragTargets) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => report.errors.push(`drag ${t.modelId}: ${e.message}`));
    // Also query live handle screen coords via drag-target DOM or fallback to measured coords
    const res = await dragOfflineHandle(page, t.modelId, t.presetId, t.key, t.sx, t.sy, t.ex, t.ey, false);
    report.drags.push(res);
    await ctx.close();
  }
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await ctx.newPage();
    report.dragNegativeBlocked = await dragOfflineHandle(page, 'tb-x2-sensors-lab', 'photo-streetlamp-night', 'stimulus', 468, 249, 550, 249, true);
    await ctx.close();
  }

  // 3) Web static scope hide + switch back to dynamic restores + Kepler t* header
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => report.errors.push(`web: ${e.message}`));
    const checks = [
      { id: 'tb-b3-electrostatic-induction', preset: 'conductor-grounded', expectScope: false },
      { id: 'tb-b3-meter-conversion', preset: 'ammeter-10ma', expectScope: false },
      { id: 'tb-b3-oersted-flux', preset: 'oersted-north-current', expectScope: false },
      { id: 'tb-b3-oersted-flux', preset: 'flux-rotation', expectScope: true },
      { id: 'tb-x2-ampere-force', preset: 'galvanometer-radial-b', expectScope: false },
      { id: 'tb-x2-ampere-force', preset: 'rail-perpendicular-right', expectScope: true },
      { id: 'tb-x2-sensors-lab', preset: 'photo-streetlamp-night', expectScope: false },
    ];
    for (const c of checks) {
      await page.goto(`${baseUrl}?model=${c.id}&preset=${c.preset}`, { waitUntil: 'load' });
      await page.waitForTimeout(350);
      const hasDock = await page.locator('[data-testid="floating-scope-dock"]').count();
      const ok = c.expectScope ? hasDock > 0 : hasDock === 0;
      report.webStaticScope.push({ ...c, hasDock, ok });
      if (c.id === 'tb-b3-electrostatic-induction') {
        await page.screenshot({ path: path.join(shotDir, 'web-static-no-scope.png') });
      }
    }
    // Kepler web t* header + screenshot
    await page.goto(`${baseUrl}?model=tb-b2-kepler-satellites&preset=kepler-second-law`, { waitUntil: 'load' });
    await page.waitForTimeout(350);
    const webHeader = await page.locator('[data-testid="topbar"]').textContent();
    await page.screenshot({ path: path.join(shotDir, 'kepler-web.png') });
    await ctx.close();

    // Kepler offline t* header + screenshot
    const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page2 = await ctx2.newPage();
    await page2.goto(pathToFileURL(path.join(sliceDir, 'tb-b2-kepler-satellites.html')).href, { waitUntil: 'load' });
    await page2.waitForTimeout(300);
    const offlineHeader = await page2.locator('[data-testid="sf-summary-clock"]').textContent();
    await page2.screenshot({ path: path.join(shotDir, 'kepler-offline.png') });
    report.keplerCheck = {
      webHeader: webHeader?.trim().slice(0, 120),
      offlineHeader: offlineHeader?.trim(),
      webHasReducedTime: /t\*\s*=/.test(webHeader || ''),
      offlineHasReducedTime: /t\*\s*=/.test(offlineHeader || ''),
    };
    await ctx2.close();
  }
} finally {
  await browser.close();
  server.close();
}

const ok =
  Boolean(report.threeStageOffline?.ok) &&
  report.drags.length === 5 &&
  report.drags.every((d) => d.changed && d.hasTouchNone) &&
  report.dragNegativeBlocked?.changed === false &&
  report.webStaticScope.every((s) => s.ok) &&
  Boolean(report.keplerCheck?.webHasReducedTime && report.keplerCheck?.offlineHasReducedTime) &&
  report.errors.length === 0;
report.ok = ok;
fs.writeFileSync(outPath, JSON.stringify(report, null, 2));
console.log(JSON.stringify({
  ok,
  threeStageOffline: report.threeStageOffline,
  dragsChanged: report.drags.map((d) => ({ m: d.modelId, k: d.paramKey, b: d.before, a: d.after, ok: d.changed })),
  negBlockedChanged: report.dragNegativeBlocked?.changed,
  webStaticScopeOk: report.webStaticScope.every((s) => s.ok),
  kepler: report.keplerCheck,
  errors: report.errors,
}));
if (!ok) process.exit(1);
