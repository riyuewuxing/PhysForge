import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const ROOT = process.cwd();
const OUT = path.join(ROOT, 'artifacts/dot-direct-n02-bohr-second-stock-compact-r608');
const MODEL = 'modern-rutherford-bohr';
const PRESET = 'bohr-photon-vs-electron-excitation';
const VIEWPORTS = [{ name:'1280x720',width:1280,height:720 }];
const SAFE_STOCK = { mode: 'bohr', probeEnergyEv: 12.5 };
const PINS = {
  'simulations/modern-rutherford-bohr/plugin.ts': '47a64d92f9deec3aaeadbe28e27a30d0a08d583f',
  'simulations/modern-rutherford-bohr/engine.ts': 'aa2c016ab74e964281b4caf1081c1df26076fe26',
  'simulations/modern-rutherford-bohr/presets.ts': '04170d8ab5952e7c70d4f5a4ca67b8c21fea7025',
  'packages/sim-sdk/src/controlHandles.ts': '27fb029fe8df212b028ec4f9c239353bfa63d46b',
  'apps/web/src/components/SimulationStage.tsx': '93f8643189ac67289b023a465b6768d25eb6dd9b',
  'apps/web/src/App.tsx': '474fb402dd40d8d87cb23c1f59dbfb0173e62480',
  'scripts/visual-audit.mjs': 'd16be8bfe52288d66dd30804c570b8ebee7d2c45'
};
const report = {
  status: 'RUNNING',
  baseCommit: '27c59c2e1baee8bae40e38e5b678c25e2ef0a4c4',
  sourceCommit: null,
  createdAt: new Date().toISOString(),
  scope: 'Read-only N02 Bohr teaching presentation only: actual Web app presentation only at 1280x720 on the second already-approved safe stock; this is the viewport where the scoped Bohr label placement changed. Reuses R539 disconnected-file Stage responsive evidence instead of repeating file runs. No field edit, drag, play, step, Rutherford/scattering mode, beam, source, apparatus or other model.',
  preset: PRESET,
  sourcePins: {},
  cases: {},
  screenshots: [],
  pageErrors: [],
  consoleErrors: [],
  externalRequests: [],
  failedResponses: [],
  failures: []
};
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
function pinSources() {
  for (const [file, expected] of Object.entries(PINS)) {
    const actual = execFileSync('git', ['rev-parse', 'HEAD:' + file], { cwd: ROOT, encoding: 'utf8' }).trim();
    assert.equal(actual, expected, 'unreviewed N02 Bohr presentation dependency ' + file + ': ' + actual);
    report.sourcePins[file] = actual;
  }
  report.sourceCommit = process.env.GITHUB_SHA ||
    execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
}
function close(actual, expected, name, tolerance = 1e-9) {
  assert.ok(Number.isFinite(actual) && Math.abs(actual - expected) <= tolerance,
    name + ': expected ' + expected + ', got ' + actual);
}
function worldToPage(view, rect, world) {
  assert.ok(view && [view.width, view.height, view.scale, view.offsetX, view.offsetY].every(Number.isFinite),
    'actual Bohr camera payload is missing or nonfinite');
  const ppm = Math.min(view.width, view.height) * 0.24 * view.scale;
  return {
    x: rect.x + (0.45 * view.width + view.offsetX + world.x * ppm) * rect.width / view.width,
    y: rect.y + (0.50 * view.height + view.offsetY - world.y * ppm) * rect.height / view.height
  };
}
async function capture(page, name) {
  const bytes = await page.screenshot({ path: path.join(OUT, name + '.png'), animations: 'disabled' });
  report.screenshots.push({ file: name + '.png', bytes: bytes.length, sha256: sha256(bytes) });
}
async function runViewport(browser, site, viewport) {
  const key = 'web-fullscreen-' + viewport.name;
  const context = await browser.newContext({
    viewport: { width: viewport.width, height: viewport.height }, deviceScaleFactor: 1,
    locale: 'zh-CN', hasTouch: false, serviceWorkers: 'block'
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  await page.addInitScript(() => {
    window.__pfN02BohrText = [];
    const original = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function(text, x, y, maxWidth) {
      const result = maxWidth === undefined
        ? original.call(this, text, x, y)
        : original.call(this, text, x, y, maxWidth);
      const canvas = this.canvas;
      if (canvas instanceof HTMLCanvasElement && canvas.dataset.testid === 'simulation-canvas' &&
          String(text) === 'E=12.50 eV') {
        const metrics = this.measureText(String(text)), transform = this.getTransform();
        const rect = canvas.getBoundingClientRect();
        const sx = canvas.width ? rect.width / canvas.width : 0;
        const sy = canvas.height ? rect.height / canvas.height : 0;
        const left = x - metrics.actualBoundingBoxLeft;
        const right = x + metrics.actualBoundingBoxRight;
        const top = y - metrics.actualBoundingBoxAscent;
        const bottom = y + metrics.actualBoundingBoxDescent;
        const points = [
          [left, top], [right, top], [left, bottom], [right, bottom]
        ].map(p => ({
          x: rect.left + (transform.a * p[0] + transform.c * p[1] + transform.e) * sx,
          y: rect.top + (transform.b * p[0] + transform.d * p[1] + transform.f) * sy
        }));
        const fontMatch = /([0-9]+(?:\.[0-9]+)?)px/.exec(this.font);
        const fontLocal = fontMatch ? Number(fontMatch[1]) : null;
        window.__pfN02BohrText.push({
          text: String(text), font: this.font, fontLocalPx: fontLocal,
          fontCssPx: fontLocal === null ? null :
            fontLocal * Math.sqrt(Math.max(0, Math.hypot(transform.a, transform.b) * sx *
              Math.hypot(transform.c, transform.d) * sy)),
          inkWidthCssPx: (metrics.actualBoundingBoxLeft + metrics.actualBoundingBoxRight) * sx,
          inkHeightCssPx: (metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent) * sy,
          bounds: {
            left: Math.min(...points.map(p => p.x)), right: Math.max(...points.map(p => p.x)),
            top: Math.min(...points.map(p => p.y)), bottom: Math.max(...points.map(p => p.y))
          }
        });
      }
      return result;
    };
  });
  page.on('pageerror', error => report.pageErrors.push(key + ': ' + error.message));
  page.on('console', message => { if (message.type() === 'error') report.consoleErrors.push(key + ': ' + message.text()); });
  page.on('request', request => {
    if (/^https?:/i.test(request.url()) && !request.url().startsWith(site.origin + '/')) {
      report.externalRequests.push(key + ': ' + request.url());
    }
  });
  page.on('response', response => {
    if (response.status() >= 400) report.failedResponses.push(key + ': ' + response.status() + ' ' + response.url());
  });
  await page.route('**/*', route => {
    const url = route.request().url();
    return /^https?:/i.test(url) && !url.startsWith(site.origin + '/') ? route.abort() : route.continue();
  });
  try {
    await page.goto(site.origin + '/PhysForge/?model=' + MODEL + '&preset=' + PRESET, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(id =>
      document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === id, MODEL);
    // Select only the safe, static Bohr teaching comparison before capturing
    // any evidence. No play/step or interaction with any other mode occurs.
    await page.getByTestId('preset-select').selectOption(PRESET);
    await page.waitForFunction(() => {
      const c = document.querySelector('[data-testid="simulation-canvas"]');
      const r = JSON.parse(c?.dataset.atomicRendered || 'null');
      return r && r.mode === 'bohr' && Number.isFinite(r.outerTime);
    });
    const canvas = page.getByTestId('simulation-canvas');
    const before = await canvas.evaluate(el => ({
      frame: JSON.parse(el.dataset.atomicRendered || 'null'),
      view: JSON.parse(el.dataset.atomicView || 'null'),
      handles: JSON.parse(el.dataset.atomicHandles || '[]'),
      rect: el.getBoundingClientRect().toJSON(),
      fit: el.dataset.atomicFit ? JSON.parse(el.dataset.atomicFit) : null
    }));
    assert.equal(before.frame.mode, SAFE_STOCK.mode, key + ' selected safe Bohr teaching mode');
    close(before.frame.outerTime, 0, key + ' begins on the authored static state', 1e-12);
    close(before.frame.probeEnergyEv, SAFE_STOCK.probeEnergyEv, key + ' authored probe energy readback', 1e-6);
    const handle = before.handles.find(item => item.id === 'probe-energy');
    assert.ok(handle?.position && Number.isFinite(handle.position.x) && Number.isFinite(handle.position.y),
      key + ' actual Bohr probe handle is exposed');
    const bob = worldToPage(before.view, before.rect, handle.position);
    assert.ok(bob.x >= before.rect.left && bob.x <= before.rect.right &&
      bob.y >= before.rect.top && bob.y <= before.rect.bottom,
      key + ' native handle remains in the visible Stage: ' + JSON.stringify({ bob, rect: before.rect }));
    const handleHit = await page.evaluate(({ x, y }) => {
      const canvas = document.querySelector('[data-testid="simulation-canvas"]');
      const top = document.elementFromPoint(x, y);
      return { exactCanvas: top === canvas, topTag: top?.tagName || null,
        topTestId: top?.closest('[data-testid]')?.getAttribute('data-testid') || null };
    }, bob);
    assert.ok(handleHit.exactCanvas, key + ' native Bohr handle point is not covered by the presentation UI');

    await page.getByTestId('btn-fullscreen-speech').click();
    await page.getByTestId('fullscreen-title').waitFor({ state: 'visible' });
    await page.getByTestId('fullscreen-controls').waitFor({ state: 'visible' });
    await page.getByTestId('btn-exit-fullscreen-speech').waitFor({ state: 'visible' });
    await page.waitForTimeout(40);
    const after = await canvas.evaluate(el => ({
      frame: JSON.parse(el.dataset.atomicRendered || 'null'),
      view: JSON.parse(el.dataset.atomicView || 'null'),
      handles: JSON.parse(el.dataset.atomicHandles || '[]'),
      rect: el.getBoundingClientRect().toJSON(),
      fit: el.dataset.atomicFit ? JSON.parse(el.dataset.atomicFit) : null
    }));
    assert.equal(after.frame.mode, SAFE_STOCK.mode, key + ' remains in Bohr presentation only');
    close(after.frame.outerTime, before.frame.outerTime, key + ' fullscreen did not advance model time', 1e-12);
    close(after.frame.probeEnergyEv, before.frame.probeEnergyEv, key + ' fullscreen did not change the safe Bohr input', 1e-12);
    close(after.frame.bohrLinesCount, before.frame.bohrLinesCount, key + ' fullscreen did not change the Bohr spectrum', 0);
    const title = await page.getByTestId('fullscreen-title').evaluate(el => {
      const text = el.firstElementChild || el, rect = text.getBoundingClientRect(), style = getComputedStyle(text);
      return {
        text: (el.innerText || '').trim(), fontSizePx: parseFloat(style.fontSize),
        left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom,
        scrollWidth: text.scrollWidth, clientWidth: text.clientWidth
      };
    });
    assert.ok(title.text.length > 0 && title.fontSizePx >= 16, key + ' actual fullscreen title is present and legible: ' + JSON.stringify(title));
    assert.ok(title.left >= 0 && title.right <= viewport.width + 1 && title.top >= 0 && title.bottom <= viewport.height + 1,
      key + ' fullscreen title is within viewport');
    assert.ok(title.scrollWidth <= title.clientWidth + 1, key + ' fullscreen title is not visually ellipsized');
    const controls = await page.getByTestId('fullscreen-controls').boundingBox();
    assert.ok(controls && controls.width > 0 && controls.height > 0 &&
      controls.x >= 0 && controls.y >= 0 && controls.x + controls.width <= viewport.width + 1 &&
      controls.y + controls.height <= viewport.height + 1, key + ' fullscreen controls are reachable inside the viewport');

    const stage = await canvas.boundingBox();
    assert.ok(stage && stage.width > 0 && stage.height > 0 &&
      stage.x >= 0 && stage.y >= 0 && stage.x + stage.width <= viewport.width + 1 &&
      stage.y + stage.height <= viewport.height + 1, key + ' actual Stage canvas is fully visible');
    const point = worldToPage(after.view, stage, handle.position);
    const stageHit = await page.evaluate(({ x, y }) => {
      const canvas = document.querySelector('[data-testid="simulation-canvas"]');
      const top = document.elementFromPoint(x, y);
      return { exactCanvas: top === canvas, topTag: top?.tagName || null,
        topTestId: top?.closest('[data-testid]')?.getAttribute('data-testid') || null };
    }, point);
    assert.ok(stageHit.exactCanvas, key + ' fullscreen handle remains directly visible and unobscured');

    const painted = await page.evaluate(() => window.__pfN02BohrText || []);
    const label = [...painted].reverse().find(item => item.text === 'E=12.50 eV');
    assert.ok(label, key + ' actual Bohr handle label is painted in the Web canvas');
    assert.ok(label.fontCssPx >= 10 && label.inkWidthCssPx >= 28 && label.inkHeightCssPx >= 8,
      key + ' Bohr handle label meets measured readable-size floor: ' + JSON.stringify(label));
    assert.ok(label.bounds.left >= stage.x && label.bounds.right <= stage.x + stage.width &&
      label.bounds.top >= stage.y && label.bounds.bottom <= stage.y + stage.height,
      key + ' Bohr handle label is not clipped by the Stage');
    const obstructed = await page.evaluate(bounds => {
      const points = [
        { x: (bounds.left + bounds.right) / 2, y: (bounds.top + bounds.bottom) / 2 },
        { x: bounds.left + 1, y: bounds.top + 1 },
        { x: bounds.right - 1, y: bounds.bottom - 1 }
      ];
      const canvas = document.querySelector('[data-testid="simulation-canvas"]');
      return points.map(p => { const el=document.elementFromPoint(p.x,p.y); return { ...p, exactCanvas: el===canvas,topTag:el?.tagName||null,topTestId:el?.closest('[data-testid]')?.getAttribute('data-testid')||null }; });
    }, label.bounds);
    assert.ok(obstructed.every(point => point.exactCanvas),
      key + ' actual painted label has no DOM control/title obstruction: ' + JSON.stringify(obstructed));
    await capture(page, key);
    report.cases[key] = {
      status: 'PASS_SCOPED_READ_ONLY_FULLSCREEN',
      viewport, preset: PRESET, initial: before.frame, afterFullscreen: after.frame,
      fullscreenTitle: title, controls, stage, beforeFit: before.fit, afterFit: after.fit,
      probeHandle: handle, fullscreenProbeHandleClientPoint: point, handleHit,
      fullscreenHandleHit: stageHit, paintedLabel: label, labelObstructionSamples: obstructed,
      screenshot: key + '.png'
    };
  } catch (error) {
    await capture(page,key+'-HOLD').catch(()=>{});
    report.failures.push({ case: key, error: String(error.stack || error) });
    report.cases[key] = { status: 'HOLD', error: String(error.stack || error) };
  } finally {
    await context.close();
  }
}
async function main() {
  assert.ok(fs.existsSync(path.join(ROOT, 'apps/web/dist/index.html')),
    'approved public Web dist required; this script never builds or dispatches Actions');
  pinSources();
  fs.mkdirSync(OUT, { recursive: true });
  const site = await startDistServer();
  const browser = await launchBrowser();
  try {
    for (const viewport of VIEWPORTS) await runViewport(browser, site, viewport);
    if (report.pageErrors.length || report.consoleErrors.length ||
        report.externalRequests.length || report.failedResponses.length) {
      report.failures.push({ case: 'browser-health', error: JSON.stringify({
        pageErrors: report.pageErrors, consoleErrors: report.consoleErrors,
        externalRequests: report.externalRequests, failedResponses: report.failedResponses
      }) });
    }
    report.summary = {
      expected: VIEWPORTS.length,
      passed: Object.values(report.cases).filter(item => item.status === 'PASS_SCOPED_READ_ONLY_FULLSCREEN').length,
      fullDirectAcceptanceClaimed: false,
      offlineStageEvidenceReused: 'R539 run 48196805334, four sizes across Web and disconnected file; no repeated offline run'
    };
    report.status = report.failures.length === 0 && report.summary.passed === VIEWPORTS.length
      ? 'PASS_SCOPED_N02_BOHR_WEB_FULLSCREEN_ONLY' : 'HOLD';
    report.notes = report.status === 'PASS_SCOPED_N02_BOHR_WEB_FULLSCREEN_ONLY'
      ? 'This scoped Web fullscreen view proof does not promote N02 or replace existing paired physics evidence.'
      : 'Preserve the exact per-viewport HOLD; do not expand to non-Bohr N02 presets.';
    if (report.status !== 'PASS_SCOPED_N02_BOHR_WEB_FULLSCREEN_ONLY') process.exitCode = 1;
  } finally {
    fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2));
    await browser.close();
    await new Promise((resolve, reject) => site.server.close(error => error ? reject(error) : resolve()));
  }
}
main().catch(error => {
  report.status = 'FAIL';
  report.error = String(error.stack || error);
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2));
  console.error(error);
  process.exitCode = 1;
});
