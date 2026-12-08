#!/usr/bin/env node
/**
 * E04 standalone native-geometry-only acceptance probe.
 *
 * Scope: exact public single-file HTML, browser file:// with network disabled,
 * for the authored horizontal single-rod capacitor and battery presets only.
 * This does not replay the R99 battery transient or inspect energy history.
 * It verifies a real native pointer grab at the rendered rod-1 endpoint,
 * independent L1 reconstruction from pointer coordinates, visible-layer gating,
 * and the t>0/reset lifecycle. No product/build/workflow changes.
 *
 * Usage:
 *   node scripts/audit-dot-direct-e04-file-rail.mjs --offline-html=/abs/path/E04.html
 *   [--out=artifacts/direct-e04-file-rail]
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const MODEL = 'em-induction-double-rod';
const SOURCE_BASE = '9ba264acb0d31bb65334e5393ac9facae67731f4';
const PRESETS = [
  {
    id: 'single-rod-capacitor',
    targetWidthM: 1.4,
    expected: { circuitLoad: 'capacitor', rodMode: 'single', railWidth: 1, magneticB: 2, v1: 4 },
    oracle: { B: 2, L0: 1, v0: 4, q0C: 0, RtotalOhm: 1, initialCurrentA: 8, equation: 'I=(B L v-q/C)/R; q(0)=0' }
  },
  {
    id: 'single-rod-battery-drive',
    targetWidthM: 0.6,
    expected: { circuitLoad: 'battery', rodMode: 'single', railWidth: 1, magneticB: 1.5, v1: 0 },
    oracle: { B: 1.5, L0: 1, v0: 0, batteryEmfV: 6, RtotalOhm: 2, initialCurrentA: 3, equation: 'I=(E-B L v)/R' }
  }
];
const args = Object.fromEntries(process.argv.slice(2).filter(x => x.startsWith('--')).map(x => {
  const key = x.slice(2).split('=', 1)[0];
  return [key, x.includes('=') ? x.slice(x.indexOf('=') + 1) : 'true'];
}));
if (args.help === 'true') {
  console.log('Required: --offline-html=/path/to/E04.html. Optional: --out=artifacts/direct-e04-file-rail');
  process.exit(0);
}
if (!args['offline-html']) throw new Error('Required --offline-html is missing; file-origin behavior cannot be inferred.');
const html = path.resolve(args['offline-html']);
if (!fs.existsSync(html) || !fs.statSync(html).isFile()) throw new Error('Standalone HTML not found: ' + html);
const OUT = path.resolve(args.out ?? 'artifacts/direct-e04-file-rail');
fs.mkdirSync(OUT, { recursive: true });
const sha256File = file => createHash('sha256').update(fs.readFileSync(file)).digest('hex');
function gitHead() {
  try { return execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); }
  catch { return null; }
}
function must(ok, label, actual) {
  if (!ok) throw new Error(label + (actual === undefined ? '' : ': ' + JSON.stringify(actual)));
}
function close(a, b, tol = 1e-8) {
  return Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
}
function readRendered(page) {
  return page.locator('[data-testid="sf-canvas"]').getAttribute('data-induction-rendered').then(raw => {
    must(raw, 'inductionRendered missing from standalone canvas');
    return JSON.parse(raw);
  });
}
async function readView(page) {
  const raw = await page.locator('[data-testid="sf-canvas"]').getAttribute('data-induction-view');
  must(raw, 'inductionView missing from standalone canvas');
  const view = JSON.parse(raw);
  must([view.width, view.height, view.scale, view.offsetX, view.offsetY].every(Number.isFinite) &&
    view.width > 0 && view.height > 0 && view.scale > 0, 'invalid inductionView transform', view);
  return view;
}
async function canvasRect(page) {
  const rect = await page.locator('[data-testid="sf-canvas"]').boundingBox();
  must(rect && rect.width > 0 && rect.height > 0, 'standalone canvas CSS rect missing', rect);
  return rect;
}
function pixelsPerMeter(view) { return Math.max(1e-6, Math.min(view.width, view.height) * 0.24 * view.scale); }
function origin(view) { return { x: view.width * 0.45 + view.offsetX, y: view.height * 0.5 + view.offsetY }; }
function worldToCss(box, view, world) {
  const ppm = pixelsPerMeter(view), o = origin(view);
  const sx = box.width / view.width, sy = box.height / view.height;
  return {
    x: box.x + (o.x + world.x * ppm) * sx,
    y: box.y + (o.y - world.y * ppm) * sy
  };
}
/** Match the host's screenToWorld input: pointer coordinates are canvas-local CSS px. */
function pointerCssToWorld(box, view, client) {
  const ppm = pixelsPerMeter(view), o = origin(view);
  const localX = client.x - box.x, localY = client.y - box.y;
  return { x: (localX - o.x) / ppm, y: (o.y - localY) / ppm };
}
function rodDisplayX(x1) { return x1 - (1.2 + Math.max(0, x1 - 1.6)); }
function rodTipWorld(rendered, width = rendered.railWidth) {
  return { x: rodDisplayX(rendered.x1), y: width / 2 };
}
async function screenshot(page, caseId, name, record) {
  const file = path.join(OUT, caseId + '-' + name + '.png');
  await page.screenshot({ path: file, fullPage: true });
  record.screenshots ??= [];
  record.screenshots.push({ name, path: file, sha256: sha256File(file), bytes: fs.statSync(file).size });
}
async function openParameterPanel(page) {
  const toggle = page.getByTestId('sf-toggle-parameters');
  if (await toggle.getAttribute('aria-expanded') !== 'true') await toggle.click();
  await page.getByTestId('sf-parameter-panel').waitFor({ state: 'visible' });
}
async function selectPreset(page, preset) {
  await openParameterPanel(page);
  const button = page.locator('[data-testid="sf-preset-list"] button[data-preset-id="' + preset.id + '"]');
  await button.waitFor({ state: 'visible', timeout: 8000 });
  await button.click();
  await page.waitForFunction(({ preset }) => {
    const c = document.querySelector('[data-testid="sf-canvas"]');
    const r = JSON.parse(c?.getAttribute('data-induction-rendered') || 'null');
    return r && r.t === 0 && r.rodMode === preset.expected.rodMode &&
      r.railWidth === preset.expected.railWidth && r.magneticB === preset.expected.magneticB &&
      r.v1 === preset.expected.v1;
  }, { preset }, { timeout: 10000 });
  const rendered = await readRendered(page);
  const expectedCurrent = preset.oracle.initialCurrentA;
  must(rendered.rodMode === 'single' && rendered.railWidth === 1 &&
    close(rendered.current, expectedCurrent, 1e-9),
    'stock preset live render disagrees with its independent initial current oracle', { rendered, expectedCurrent, preset: preset.id });
  return rendered;
}
async function moveToRodTip(page, expectedPhase, record) {
  const r = await readRendered(page), v = await readView(page), box = await canvasRect(page);
  const tip = rodTipWorld(r);
  const screen = worldToCss(box, v, tip);
  must(screen.x >= box.x && screen.x <= box.x + box.width &&
    screen.y >= box.y && screen.y <= box.y + box.height,
    'actual rendered rod-1 endpoint lies outside canvas CSS rect', { screen, box, tip, v });
  await page.mouse.move(screen.x, screen.y);
  await page.waitForTimeout(60);
  const cursor = await page.locator('[data-testid="sf-canvas"]').evaluate(el => el.style.cursor);
  record.endpoint ??= { rendered: r, view: v, canvasCssRect: box, world: tip, screenCss: screen, cursor };
  must(cursor === expectedPhase, 'native rod-1 endpoint cursor phase mismatch', { expectedPhase, cursor, screen, tip, t: r.t, railWidth: r.railWidth });
  return { rendered: r, view: v, box, tip, screen, cursor };
}
async function runCase(browser, preset, offlinePath) {
  const caseId = preset.id;
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  const errors = { console: [], page: [], failedResponses: [], externalRequestsBlocked: [] };
  page.on('console', m => { if (m.type() === 'error') errors.console.push(m.text()); });
  page.on('pageerror', e => errors.page.push(e.message));
  page.on('response', r => { if (r.status() >= 400) errors.failedResponses.push(r.status() + ' ' + r.url()); });
  await ctx.route('**/*', route => {
    const url = new URL(route.request().url());
    if (/^https?:$/.test(url.protocol)) {
      errors.externalRequestsBlocked.push(url.href);
      return route.abort();
    }
    return route.continue();
  });
  await ctx.setOffline(true);
  const result = {
    presetId: caseId, status: 'RUNNING',
    authoredPresetConstraints: { ...preset.expected, externalForceN: 0, frictionMu: 0, inclineDeg: 0, scope: 'single-rod horizontal classroom stock preset' },
    independentInitialPhysicalOracle: preset.oracle,
    checks: {}, errors
  };
  try {
    await page.goto(offlinePath, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForFunction(() => {
      const c = document.querySelector('[data-testid="sf-canvas"]');
      return c?.getAttribute('data-induction-rendered') && c?.getAttribute('data-induction-view');
    }, null, { timeout: 30000 });
    const modelId = await page.getByTestId('singlefile-shell').getAttribute('data-model-id');
    must(modelId === MODEL, 'wrong standalone model HTML', { modelId, expected: MODEL });
    const initial = await selectPreset(page, preset);
    result.checks.initial = { rendered: initial, independentCurrentResidualA: initial.current - preset.oracle.initialCurrentA };
    await screenshot(page, caseId, 'initial', result.checks.initial);

    // Layers are tested through the real standalone UI. The product host patch
    // exposes this panel for the scoped E04 slice only.
    await openParameterPanel(page);
    const layerPanel = page.getByTestId('sf-e04-layers');
    await layerPanel.waitFor({ state: 'visible', timeout: 8000 });
    const rods = page.getByTestId('sf-layer-rods');
    await rods.waitFor({ state: 'visible', timeout: 8000 });
    must(await rods.isChecked(), 'stock preset did not start with the physical rods layer visible', preset.id);
    const initialEndpoint = await moveToRodTip(page, 'pointer', {});
    await screenshot(page, caseId, 'rod-tip-hover', result.checks.initial);

    await rods.click();
    await page.waitForFunction(() => !document.querySelector('[data-testid="sf-layer-rods"]')?.checked, null, { timeout: 5000 });
    const hidden = await moveToRodTip(page, 'default', {});
    const hiddenStart = await readRendered(page);
    const hiddenEndWorld = { x: hidden.tip.x, y: preset.targetWidthM / 2 };
    const hiddenEnd = worldToCss(hidden.box, hidden.view, hiddenEndWorld);
    await page.mouse.down();
    await page.mouse.move(hiddenEnd.x, hiddenEnd.y, { steps: 3 });
    await page.mouse.up();
    await page.waitForTimeout(80);
    const afterHiddenPointer = await readRendered(page);
    must(afterHiddenPointer.railWidth === hiddenStart.railWidth,
      'hidden rods layer accepted a geometry drag', { before: hiddenStart.railWidth, after: afterHiddenPointer.railWidth });
    result.checks.layerGate = {
      rodsLayerHidden: true,
      startCursor: hidden.cursor,
      beforeRailWidthM: hiddenStart.railWidth,
      afterAttemptRailWidthM: afterHiddenPointer.railWidth,
      unchanged: afterHiddenPointer.railWidth === hiddenStart.railWidth
    };
    await screenshot(page, caseId, 'rods-layer-hidden', result.checks.layerGate);
    await rods.click();
    await page.waitForFunction(() => Boolean(document.querySelector('[data-testid="sf-layer-rods"]')?.checked), null, { timeout: 5000 });
    await page.getByTestId('sf-toggle-parameters').click();
    await page.getByTestId('sf-parameter-panel').waitFor({ state: 'hidden' });
    const visible = await moveToRodTip(page, 'pointer', {});
    result.checks.layerGate.rodsLayerRestoredPointer = visible.cursor;
    result.checks.layerGate.restored = true;

    // Capture actual DOM pointer sequence, including browser capture ownership.
    await page.evaluate(() => {
      const c = document.querySelector('[data-testid="sf-canvas"]');
      window.__e04NativePointerLog = [];
      for (const type of ['pointerdown', 'gotpointercapture', 'pointermove', 'pointerup', 'lostpointercapture']) {
        c.addEventListener(type, e => window.__e04NativePointerLog.push({
          type: e.type, pointerId: e.pointerId, pointerType: e.pointerType,
          clientX: e.clientX, clientY: e.clientY, button: e.button,
          buttons: e.buttons, isTrusted: e.isTrusted
        }));
      }
    });
    const current = await readRendered(page), viewAtDrag = await readView(page), boxAtDrag = await canvasRect(page);
    const startWorld = rodTipWorld(current);
    const endWorld = { x: startWorld.x, y: preset.targetWidthM / 2 };
    const start = worldToCss(boxAtDrag, viewAtDrag, startWorld);
    const end = worldToCss(boxAtDrag, viewAtDrag, endWorld);
    must(close(startWorld.y, current.railWidth / 2) && close(endWorld.y * 2, preset.targetWidthM),
      'rod endpoint geometry / requested target width mismatch', { current, startWorld, endWorld, targetWidthM: preset.targetWidthM });
    await screenshot(page, caseId, 'pre-drag', result.checks.layerGate);
    await page.mouse.move(start.x, start.y);
    await page.waitForTimeout(60);
    const cursorAtStart = await page.locator('[data-testid="sf-canvas"]').evaluate(el => el.style.cursor);
    must(cursorAtStart === 'pointer', 'rod-1 actual rendered endpoint is not natively hittable before drag', { cursorAtStart, start, startWorld });
    await page.mouse.down();
    await page.waitForFunction(() => document.querySelector('[data-testid="sf-canvas"]')?.style.cursor === 'grabbing', null, { timeout: 3000 });
    await page.mouse.move(end.x, end.y, { steps: 4 });
    await page.mouse.up();
    await page.waitForFunction(({ target }) => {
      const r = JSON.parse(document.querySelector('[data-testid="sf-canvas"]')?.getAttribute('data-induction-rendered') || 'null');
      return r && r.t === 0 && r.railWidth === target;
    }, { target: preset.targetWidthM }, { timeout: 8000 });
    const afterDrag = await readRendered(page), viewAfterDrag = await readView(page), boxAfterDrag = await canvasRect(page);
    const eventLog = await page.evaluate(() => window.__e04NativePointerLog ?? []);
    const downIndex = eventLog.findIndex(e => e.type === 'pointerdown');
    const down = eventLog[downIndex];
    const captured = eventLog.find(e => e.type === 'gotpointercapture' && e.pointerId === down?.pointerId);
    const up = eventLog.find(e => e.type === 'pointerup' && e.pointerId === down?.pointerId);
    const postDownMoves = eventLog.slice(downIndex + 1).filter(e => e.type === 'pointermove' && e.pointerId === down?.pointerId);
    must(down?.isTrusted && captured && up?.isTrusted && postDownMoves.length > 0,
      'native pointer capture sequence was not observed', { eventLog });
    const finalMove = postDownMoves.at(-1);
    const pointerWorld = pointerCssToWorld(boxAtDrag, viewAtDrag, { x: finalMove.clientX, y: finalMove.clientY });
    const reconstructedWidth = Number((0.5 + Math.round((2 * Math.abs(pointerWorld.y) - 0.5) / 0.1) * 0.1).toFixed(1));
    must(close(reconstructedWidth, preset.targetWidthM, 1e-8) &&
      close(afterDrag.railWidth, reconstructedWidth, 1e-8),
      'L1 reconstructed independently from native pointer world coordinate differs from rendered parameter', {
        pointerWorld, reconstructedWidth, renderedRailWidthM: afterDrag.railWidth, targetWidthM: preset.targetWidthM
      });
    const paintedTip = rodTipWorld(afterDrag);
    const paintedTipPx = worldToCss(boxAfterDrag, viewAfterDrag, paintedTip);
    const reconstructedFromRenderedTipM = 2 * Math.abs(pointerCssToWorld(boxAfterDrag, viewAfterDrag, paintedTipPx).y);
    must(close(reconstructedFromRenderedTipM, afterDrag.railWidth, 1e-7),
      're-rendered rod endpoint does not independently reconstruct the updated L1', {
        paintedTip, paintedTipPx, reconstructedFromRenderedTipM, railWidthM: afterDrag.railWidth
      });
    const currentExpected = preset.id === 'single-rod-capacitor'
      ? preset.oracle.B * preset.targetWidthM * preset.oracle.v0 / preset.oracle.RtotalOhm
      : (preset.oracle.batteryEmfV - preset.oracle.B * preset.targetWidthM * preset.oracle.v0) / preset.oracle.RtotalOhm;
    must(close(afterDrag.current, currentExpected, 1e-8), 'initial electrical readback after L1 drag differs from independent circuit oracle', { afterDrag, currentExpected });
    result.checks.nativeDrag = {
      actualPointerEvents: eventLog,
      pointerCaptureObserved: true,
      startWorld, endWorld, pointerWorld,
      reconstructedL1FromPointerM: reconstructedWidth,
      reRenderedRodEndpointWorld: paintedTip,
      reRenderedEndpointL1M: reconstructedFromRenderedTipM,
      renderedRailWidthM: afterDrag.railWidth,
      viewAtDrag, viewAfterRelease: viewAfterDrag,
      canvasCssRectAtDrag: boxAtDrag, canvasCssRectAfterRelease: boxAfterDrag,
      cssScaleAtDrag: { x: boxAtDrag.width / viewAtDrag.width, y: boxAtDrag.height / viewAtDrag.height },
      currentAfterWidthEditA: afterDrag.current,
      independentCurrentExpectedA: currentExpected,
      physicalStateAfterEdit: afterDrag
    };
    await screenshot(page, caseId, 'native-rail-drag', result.checks.nativeDrag);

    // One single-step solely probes the initial-state lock. Do not evaluate
    // transient energy or rerun the already-owned battery transient suite.
    await page.getByRole('button', { name: '单步' }).click();
    await page.waitForFunction(() => {
      const r = JSON.parse(document.querySelector('[data-testid="sf-canvas"]')?.getAttribute('data-induction-rendered') || 'null');
      return r && r.t > 0;
    }, null, { timeout: 5000 });
    const stepped = await readRendered(page), steppedView = await readView(page), steppedBox = await canvasRect(page);
    const steppedTip = rodTipWorld(stepped);
    const steppedScreen = worldToCss(steppedBox, steppedView, steppedTip);
    await page.mouse.move(steppedScreen.x, steppedScreen.y);
    await page.waitForTimeout(60);
    const cursorAtPositiveTime = await page.locator('[data-testid="sf-canvas"]').evaluate(el => el.style.cursor);
    must(cursorAtPositiveTime !== 'pointer' && stepped.railWidth === preset.targetWidthM,
      'direct handle was available after positive physical time or changed L1', { stepped, cursorAtPositiveTime });
    result.checks.postTimeGate = {
      t: stepped.t, railWidthM: stepped.railWidth, cursorAtRenderedTip: cursorAtPositiveTime,
      handleUnavailable: cursorAtPositiveTime !== 'pointer', viewAfterStep: steppedView
    };
    await screenshot(page, caseId, 'post-time-locked', result.checks.postTimeGate);

    await page.getByRole('button', { name: '复位' }).click();
    await page.waitForFunction(({ target }) => {
      const r = JSON.parse(document.querySelector('[data-testid="sf-canvas"]')?.getAttribute('data-induction-rendered') || 'null');
      return r && r.t === 0 && r.railWidth === target;
    }, { target: preset.targetWidthM }, { timeout: 8000 });
    const reset = await readRendered(page);
    const resetHover = await moveToRodTip(page, 'pointer', {});
    result.checks.resetReenabled = { rendered: reset, cursorAtRodTip: resetHover.cursor, enabledAtT0: true };
    await screenshot(page, caseId, 'reset-reenabled', result.checks.resetReenabled);

    // Restore the authored stock preset itself after proving reset retains the
    // explicitly edited input. This is not another physics transient.
    const restored = await selectPreset(page, preset);
    must(restored.railWidth === preset.expected.railWidth && restored.t === 0,
      'selecting the stock preset failed to restore original L1 and t=0', restored);
    result.checks.stockPresetRestored = { rendered: restored, targetWidthM: preset.expected.railWidth };
    await screenshot(page, caseId, 'stock-preset-restored', result.checks.stockPresetRestored);

    must(errors.console.length === 0 && errors.page.length === 0 && errors.failedResponses.length === 0 &&
      errors.externalRequestsBlocked.length === 0,
      'browser errors, failed resources or attempted external network', errors);
    result.status = 'PASS';
    return result;
  } catch (error) {
    result.status = 'FAIL';
    result.failure = error instanceof Error ? error.stack ?? error.message : String(error);
    return result;
  } finally {
    await ctx.close();
  }
}
const report = {
  mission: 'E04 standalone native rod-1 geometry drag audit',
  sourceBase: SOURCE_BASE,
  model: MODEL,
  boundary: 'file:// only; two authored horizontal zero-external-force/zero-friction single-rod presets; no double-rod, constant-force, Actions, build or transient-energy audit',
  evidenceReused: { scope: 'R99 battery transient physical PASS is owned by direct_circuit; this audit does not replay transient energy' },
  input: {
    standaloneHtmlPath: html,
    standaloneHtmlSha256: sha256File(html),
    standaloneHtmlBytes: fs.statSync(html).size,
    sourceHead: gitHead(),
    browserVersion: null
  },
  cases: [],
  completedAt: null
};
let browser = null;
try {
  const launch = [];
  const executable = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?.trim();
  if (executable) launch.push({ executablePath: executable });
  launch.push({ channel: 'chrome' }, { channel: 'msedge' }, {});
  let lastError;
  for (const options of launch) {
    try { browser = await chromium.launch({ ...options, headless: true }); break; }
    catch (error) { lastError = error; }
  }
  if (!browser) throw new Error('Could not launch Chromium/Chrome/Edge: ' + String(lastError));
  report.input.browserVersion = browser.version();
  for (const preset of PRESETS) {
    report.cases.push(await runCase(browser, preset, pathToFileURL(html).href));
  }
  report.status = report.cases.every(x => x.status === 'PASS') ? 'PASS' : 'FAIL';
} catch (error) {
  report.status = 'FAIL';
  report.failure = error instanceof Error ? error.stack ?? error.message : String(error);
} finally {
  report.completedAt = new Date().toISOString();
  const receipt = path.join(OUT, 'e04-file-rail-direct-audit.json');
  fs.writeFileSync(receipt, JSON.stringify(report, null, 2));
  report.receipt = { path: receipt, sha256: sha256File(receipt), bytes: fs.statSync(receipt).size };
  console.log(JSON.stringify(report, null, 2));
  if (browser) await browser.close();
}
if (report.status !== 'PASS') process.exitCode = 1;
