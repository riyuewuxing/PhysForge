/**
 * R16 Track A + B targeted browser verification:
 * - A1: gk-em-three-stage-combo-field offline & web follow-through past plate endpoint (exact B_min, 2.91, -2.91, 4.8 T)
 * - A2: tb-x1-impulse-momentum offline elastic-rebound-compare stops cleanly at second contact without v->0 jump
 * - B1: Drag layout freeze on tb-b3-oersted-flux (flux-rotation) & tb-x3-nuclear-fission-fusion (fission/fusion)
 * - B2: Nuclear A=56 SEMF vs 56Fe reference & clean labels, Kepler empty axis hidden & footnote clear, textbook panel titles
 * - B3: Magnetic mirror liveFormulas speed0 step=0.1 & all 4 liveFormulas fields in delivered apps/web/dist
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
const shotDir = path.resolve('artifacts/ui-audit/v6', batch, 'r16-targeted');
const outPath = path.resolve('artifacts/v6', batch, 'r16-targeted.json');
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

const report = { batch, threeStage: null, impulse: null, dragLayoutFreeze: [], nuclear: null, keplerWeb: null, titlesShots: [], mirrorLiveFormulas: null, errors: [] };
try {
  // B1: Drag layout freeze test using exact coordinates from layout16.json
  const dragCases = [
    { id: 'tb-b3-oersted-flux', pid: 'flux-rotation', key: 'drag-coil-angle', x: 447.36, y: 214.69, dx: 45, dy: -35, param: 'coilAngleDeg', expectManual: 'omegaRadS', expectVal: 0 },
    { id: 'tb-b3-oersted-flux', pid: 'flux-rotation', key: 'drag-coil-plane', x: 369.71, y: 140.27, dx: 45, dy: -35, param: 'coilAngleDeg', expectManual: 'omegaRadS', expectVal: 0 },
    { id: 'tb-x3-nuclear-fission-fusion', pid: 'u235-nuclear-fission', key: 'drag-reaction-progress', x: 413.98, y: 179.33, dx: 45, dy: -35, param: 'reactionProgress', expectManual: 'autoPlayReaction', expectVal: false },
    { id: 'tb-x3-nuclear-fission-fusion', pid: 'dt-nuclear-fusion', key: 'drag-reaction-progress', x: 413.98, y: 179.33, dx: 45, dy: -35, param: 'reactionProgress', expectManual: 'autoPlayReaction', expectVal: false },
  ];
  for (const dc of dragCases) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => report.errors.push(`drag ${dc.id}/${dc.key}: ${e.message}`));
    await page.goto(pathToFileURL(path.join(sliceDir, `${dc.id}.html`)).href, { waitUntil: 'load' });
    await page.waitForTimeout(260);
    const btn = page.locator(`[data-preset-id="${dc.pid}"]`);
    if (await btn.count()) await btn.first().click();
    else await page.locator('select[aria-label="课堂预设"]').selectOption(dc.pid);
    await page.waitForTimeout(200);

    const rectInit = await page.locator('[data-testid="sf-canvas"]').boundingBox();
    const before = await page.evaluate(() => window.__pfReadRuntimeSnapshot?.()?.params ?? null);
    await page.mouse.move(dc.x, dc.y);
    await page.mouse.down();
    await page.mouse.move(dc.x + 15, dc.y - 12, { steps: 3 });
    await page.waitForTimeout(100);
    const rectMid = await page.locator('[data-testid="sf-canvas"]').boundingBox();
    await page.mouse.move(dc.x + dc.dx, dc.y + dc.dy, { steps: 8 });
    await page.waitForTimeout(100);
    const rectEndMove = await page.locator('[data-testid="sf-canvas"]').boundingBox();
    await page.mouse.up();
    await page.waitForTimeout(180);
    const rectAfterUp = await page.locator('[data-testid="sf-canvas"]').boundingBox();
    const after = await page.evaluate(() => window.__pfReadRuntimeSnapshot?.()?.params ?? null);
    const heightStableDuringDrag =
      rectInit !== null && rectMid !== null && rectEndMove !== null &&
      Math.abs(rectInit.height - rectMid.height) <= 1 &&
      Math.abs(rectInit.height - rectEndMove.height) <= 1;
    const scopeCollapsedAfterUp = rectAfterUp !== null && rectInit !== null && rectAfterUp.height > rectInit.height + 80;
    const manualModeActive = after?.[dc.expectManual] === dc.expectVal;
    const paramChanged = before?.[dc.param] !== after?.[dc.param];
    report.dragLayoutFreeze.push({
      ...dc,
      initH: rectInit?.height,
      midH: rectMid?.height,
      endMoveH: rectEndMove?.height,
      afterUpH: rectAfterUp?.height,
      beforeVal: before?.[dc.param],
      afterVal: after?.[dc.param],
      manualModeActive,
      heightStableDuringDrag,
      scopeCollapsedAfterUp,
      paramChanged,
      ok: heightStableDuringDrag && scopeCollapsedAfterUp && manualModeActive && paramChanged,
    });
    if (dc.key === 'drag-coil-angle' || dc.pid === 'u235-nuclear-fission') {
      await page.screenshot({ path: path.join(shotDir, `drag-after-${dc.id}-${dc.pid}.png`) });
    }
    await ctx.close();
  }

  // A1: Three-stage combo field offline (exact B_min, 2.91, 4.8 T + slider-reachable plate endpoints 3.24/3.25/3.26 & 4.16)
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => report.errors.push(`threeStage: ${e.message}`));
    await page.goto(pathToFileURL(path.join(sliceDir, 'gk-em-three-stage-combo-field.html')).href, { waitUntil: 'load' });
    await page.waitForTimeout(260);
    await page.locator('[data-testid="preset-select"]').selectOption('critical-tangent-bmin');
    await page.waitForTimeout(160);
    const val291 = Number(await page.locator('[data-testid="sf-param-bFieldT"]').inputValue());
    await page.locator('[data-testid="sf-btn-exact-bFieldT-restore-bmin"]').click();
    await page.waitForTimeout(160);
    const critExact = await page.locator('[data-testid="sf-param-critical-bFieldT"]').getAttribute('data-critical-kind');
    await page.locator('[data-testid="btn-play-pause"]').click();
    await page.waitForTimeout(2600);
    await page.screenshot({ path: path.join(shotDir, 'three-stage-exact-run-offline.png') });
    await page.locator('[data-testid="preset-select"]').selectOption('return-to-deflect-field');
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(shotDir, 'three-stage-48-offline.png') });

    // Run slider-reachable endpoint cases to terminal state in the real offline slice
    const setRange = async (id, val) => {
      await page.locator(`[data-testid="${id}"]`).evaluate((el, v) => {
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
        setter.call(el, String(v));
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      }, val);
      await page.waitForTimeout(40);
    };
    const runEndpointCase = async (cfg) => {
      await page.locator('[data-testid="preset-select"]').selectOption('standard-three-stage');
      await page.waitForTimeout(80);
      await setRange('sf-param-chargeC', cfg.q);
      await setRange('sf-param-massKg', cfg.m);
      await setRange('sf-param-bWidthM', cfg.wb);
      await setRange('sf-param-uAccelV', cfg.u1);
      await setRange('sf-param-uDeflectV', cfg.u2);
      await setRange('sf-param-bFieldT', cfg.b);
      await page.waitForTimeout(80);
      await page.locator('[data-testid="btn-play-pause"]').click();
      await page.waitForTimeout(2100);
      const readV5 = await page.evaluate(() => {
        const text = document.body.innerText;
        const m = text.match(/t\s*=\s*([0-9]+\.[0-9]+)\s*s/);
        const playLabel = document.querySelector('[data-testid="btn-play-pause"]')?.textContent?.trim() || '';
        return { simTime: m ? Number(m[1]) : null, playLabel, isPlaying: playLabel.includes('暂停') };
      });
      return { cfg, simTime: readV5.simTime, isPlaying: readV5.isPlaying, playLabel: readV5.playLabel };
    };
    const ep324 = await runEndpointCase({ q: 2, m: 0.5, wb: 2.8, u1: 8, u2: -1, b: 3.24 });
    const ep325 = await runEndpointCase({ q: 2, m: 0.5, wb: 2.8, u1: 8, u2: -1, b: 3.25 });
    const ep326 = await runEndpointCase({ q: 2, m: 0.5, wb: 2.8, u1: 8, u2: -1, b: 3.26 });
    const ep416 = await runEndpointCase({ q: 1, m: 0.5, wb: 2.8, u1: 16, u2: 18, b: 4.16 });
    const bodyText = await page.evaluate(() => document.body.innerText);
    const ep325Ok = ep325.simTime !== null && Math.abs(ep325.simTime - 0.93) <= 0.02;
    const ep324Ok = ep324.simTime !== null && ep324.simTime >= 1.4;
    const ep326Ok = ep326.simTime !== null && ep326.simTime >= 0.9 && ep326.simTime <= 1.0;
    const ep416Ok = ep416.simTime !== null && ep416.simTime >= 1.15 && ep416.simTime <= 1.25;
    report.threeStage = {
      val291,
      critExact,
      noFakePlateJumpText: !bodyText.includes('打到偏转极板'),
      endpointCases: { ep324, ep325, ep326, ep416 },
      ep324Ok,
      ep325Ok,
      ep326Ok,
      ep416Ok,
      ok: val291 === 2.91 && critExact === 'exact' && ep324Ok && ep325Ok && ep326Ok && ep416Ok,
    };
    await ctx.close();
  }

  // A2: Impulse momentum offline elastic-rebound-compare screenshot + verify halt state
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => report.errors.push(`impulse: ${e.message}`));
    await page.goto(pathToFileURL(path.join(sliceDir, 'tb-x1-impulse-momentum.html')).href, { waitUntil: 'load' });
    await page.waitForTimeout(250);
    await page.locator('[data-preset-id="elastic-rebound-compare"]').click();
    await page.waitForTimeout(150);
    await page.locator('[data-testid="sf-play-pause"]').click();
    await page.waitForTimeout(2200);
    const snap = await page.evaluate(() => window.__pfReadRuntimeSnapshot?.() ?? null);
    await page.screenshot({ path: path.join(shotDir, 'impulse-rebound-offline.png') });
    report.impulse = { simTime: snap?.simTime, isPlaying: snap?.isPlaying, ok: (snap?.simTime ?? 0) > 1.5 && snap?.isPlaying === false };
    await ctx.close();
  }

  // B2a: Nuclear A=56 curve offline (chalkboard + projector)
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await ctx.newPage();
    await page.goto(pathToFileURL(path.join(sliceDir, 'tb-x3-nuclear-fission-fusion.html')).href, { waitUntil: 'load' });
    await page.waitForTimeout(250);
    const body = await page.evaluate(() => document.body.innerText);
    const hasSemfAndRef = body.includes('8.89') && body.includes('8.79');
    await page.screenshot({ path: path.join(shotDir, 'nuclear-a56-chalkboard.png') });
    await page.locator('header button').filter({ hasText: /黑板深蓝|投影白底/ }).first().click();
    await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(shotDir, 'nuclear-a56-projector.png') });
    report.nuclear = { hasSemfAndRef, ok: hasSemfAndRef };
    await ctx.close();
  }

  // B2b: Kepler Web empty scope axis hidden + footnote safe
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => report.errors.push(`keplerWeb: ${e.message}`));
    await page.goto(`${baseUrl}?model=tb-b2-kepler-satellites&preset=kepler-second-law`, { waitUntil: 'load' });
    await page.waitForTimeout(450);
    const scopeCheck = await page.evaluate(() => {
      const u = document.querySelector('[data-testid="uplot-container"]');
      const e = document.querySelector('[data-testid="scope-empty"]');
      return {
        uplotVisibility: u ? getComputedStyle(u).visibility : null,
        emptyDisplay: e ? getComputedStyle(e).display : null,
      };
    });
    await page.screenshot({ path: path.join(shotDir, 'kepler-web-clean.png') });
    report.keplerWeb = {
      ...scopeCheck,
      ok: scopeCheck.uplotVisibility === 'hidden' && scopeCheck.emptyDisplay === 'grid',
    };
    await ctx.close();
  }

  // B2c: Textbook panel title screenshots (spring / wave / polarization)
  for (const id of ['tb-x1-spring-oscillator', 'tb-x1-wave-formation', 'tb-x1-polarization-fiber']) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await ctx.newPage();
    await page.goto(pathToFileURL(path.join(sliceDir, `${id}.html`)).href, { waitUntil: 'load' });
    await page.waitForTimeout(240);
    const p = path.join(shotDir, `title-${id}.png`);
    await page.screenshot({ path: p });
    report.titlesShots.push(path.relative(process.cwd(), p));
    await ctx.close();
  }

  // B3: Tokamak magnetic mirror liveFormulas: drag all 4 fields right 40 px & verify exact commits + viewport bounds
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => report.errors.push(`mirror: ${e.message}`));
    await page.goto(`${baseUrl}?model=stse-tokamak-magnetic-mirror&preset=mirror-trapped-bounce`, { waitUntil: 'load' });
    await page.getByTestId('preset-select').selectOption('mirror-trapped-bounce');
    const speedSlider = page.getByTestId('param-slider-speed0');
    const speedBefore = Number(await speedSlider.inputValue());
    await page.locator('[data-testid="btn-fullscreen-speech"]').click();
    await page.waitForTimeout(450);
    const fieldSpecs = [
      { key: 'coilHalfSpanM', expectBefore: 1.5, expectText: '1.80 m', expectAfter: 1.8 },
      { key: 'mirrorLengthM', expectBefore: 1.2, expectText: '1.50 m', expectAfter: 1.5 },
      { key: 'speed0', expectBefore: 2.0, expectText: '2.60 m/s', expectAfter: 2.6 },
      { key: 'pitchAngleDeg', expectBefore: 52, expectText: '65 °', expectAfter: 65 },
    ];
    const draggedFields = [];
    for (const fsSpec of fieldSpecs) {
      const token = page.locator(`[data-param="${fsSpec.key}"]`).first();
      const exists = (await token.count()) > 0;
      let hudText = '';
      let bounds = [];
      let inBounds = false;
      if (exists) {
        const box = await token.boundingBox();
        if (box) {
          await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
          await page.mouse.down();
          await page.mouse.move(box.x + box.width / 2 + 40, box.y + box.height / 2, { steps: 6 });
          await page.waitForTimeout(160);
          const hudInfo = await page.getByTestId('live-formula-hud').evaluateAll((els) =>
            els.map((el) => {
              const r = el.getBoundingClientRect();
              return { text: el.textContent || '', left: r.left, right: r.right, top: r.top, bottom: r.bottom, w: r.width, h: r.height };
            }).filter((x) => x.w > 0 && x.h > 0)
          );
          hudText = hudInfo.map((x) => x.text).join(' ');
          bounds = hudInfo.map(({ left, right, top, bottom }) => ({ left, right, top, bottom }));
          inBounds = hudInfo.length > 0 && hudInfo.every((x) => x.left >= 0 && x.right <= 1440 && x.top >= 0 && x.bottom <= 900);
          if (fsSpec.key === 'coilHalfSpanM' || fsSpec.key === 'speed0') {
            await page.screenshot({ path: path.join(shotDir, `mirror-hud-${fsSpec.key}-1440.png`) });
          }
          await page.mouse.up();
          await page.waitForTimeout(120);
        }
      }
      draggedFields.push({ key: fsSpec.key, exists, hudText, bounds, inBounds, matchesText: hudText.includes(fsSpec.expectText) });
    }
    const pluginAssetInfo = fs.readdirSync(path.join(distDir, 'assets'))
      .filter((f) => f.startsWith('plugin-') && f.endsWith('.js'))
      .map((f) => {
        const s = fs.readFileSync(path.join(distDir, 'assets', f), 'utf8');
        const matches = [...s.matchAll(/paramKey:"(coilHalfSpanM|mirrorLengthM|speed0|pitchAngleDeg|b0Tesla|majorRadiusM)"[^}]+/g)].map((m) => m[0]);
        return matches.length > 0 ? { file: f, matches } : null;
      })
      .filter(Boolean);
    await page.screenshot({ path: path.join(shotDir, 'mirror-fullscreen-1440.png') });
    await page.getByTestId('btn-exit-fullscreen-speech').click();
    const afterVals = {};
    for (const fsSpec of fieldSpecs) {
      afterVals[fsSpec.key] = Number(await page.getByTestId(`param-slider-${fsSpec.key}`).inputValue());
    }
    const speedAfter = afterVals.speed0;
    const speedField = draggedFields.find((f) => f.key === 'speed0');
    const mentions260 = Boolean(speedField?.matchesText);
    const hasSpeedToken = Boolean(speedField?.exists);
    const allFieldsCommitted = fieldSpecs.every((s) => afterVals[s.key] === s.expectAfter);
    const allHudsInBounds = draggedFields.every((f) => f.exists && f.matchesText && f.inBounds);
    const allSnippets = pluginAssetInfo.flatMap((x) => x.matches);
    const hasStepPoint1 = allSnippets.some((sn) => sn.includes('paramKey:"speed0"') && /step:\s*\.1\b|step:\s*0\.1\b/.test(sn));
    const formulaKeysPresent = ['coilHalfSpanM', 'mirrorLengthM', 'speed0', 'pitchAngleDeg', 'b0Tesla', 'majorRadiusM'].every((k) =>
      allSnippets.some((sn) => sn.includes(`paramKey:"${k}"`))
    );
    report.mirrorLiveFormulas = {
      hasSpeedToken,
      pluginAssetInfo,
      hasStepPoint1,
      formulaKeysPresent,
      mentions260,
      speedBefore,
      speedAfter,
      afterVals,
      draggedFields,
      allFieldsCommitted,
      allHudsInBounds,
      ok: hasStepPoint1 && formulaKeysPresent && hasSpeedToken && mentions260 && speedBefore === 2 && allFieldsCommitted && allHudsInBounds,
    };
    await ctx.close();
  }
} finally {
  await browser.close();
  server.close();
}

const ok =
  report.dragLayoutFreeze.every((d) => d.ok) &&
  Boolean(report.threeStage?.ok) &&
  Boolean(report.impulse?.ok) &&
  Boolean(report.nuclear?.ok) &&
  Boolean(report.keplerWeb?.ok) &&
  Boolean(report.mirrorLiveFormulas?.ok) &&
  report.errors.length === 0;
report.ok = ok;
fs.writeFileSync(outPath, JSON.stringify(report, null, 2));
console.log(JSON.stringify({
  ok,
  dragLayoutFreeze: report.dragLayoutFreeze.map((d) => ({ id: d.id, k: d.key, h: [d.initH, d.midH, d.endMoveH, d.afterUpH], v: [d.beforeVal, d.afterVal], ok: d.ok })),
  threeStage: report.threeStage,
  impulse: report.impulse,
  nuclear: report.nuclear,
  keplerWeb: report.keplerWeb,
  mirrorLiveFormulas: report.mirrorLiveFormulas,
  errors: report.errors,
}));
if (!ok) process.exit(1);
