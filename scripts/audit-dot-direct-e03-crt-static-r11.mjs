// Round 11 E03 CRT static-only candidate. No input edits, playback, stepping, or time advancement.
// This is a host/presentation observation candidate, not a direct-manipulation or event acceptance.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const mode = process.argv[2] || 'both';
if (!['web', 'offline', 'both'].includes(mode)) throw new Error('Usage: audit-dot-direct-e03-crt-static-r11.mjs [web|offline|both]');
if (mode === 'both') {
  for (const host of ['web', 'offline']) {
    execFileSync(process.execPath, [path.resolve(process.argv[1]), host], { stdio: 'inherit', env: process.env });
  }
  const web = JSON.parse(fs.readFileSync('artifacts/direct-e03-crt-static-r11-web/report.json', 'utf8'));
  const file = JSON.parse(fs.readFileSync('artifacts/direct-e03-crt-static-r11-offline/report.json', 'utf8'));
  assert.deepEqual(web.errors, []);
  assert.deepEqual(file.errors, []);
  assert.equal(web.rows.length, 3);
  assert.equal(file.rows.length, 3);
  const key = row => ({ preset: row.preset, t: row.rendered.t, mode: row.rendered.mode,
    beamStatus: row.rendered.beamStatus, beamOn: row.rendered.beamOn,
    screenXCm: row.rendered.screenXCm ?? null, screenYCm: row.rendered.screenYCm ?? null,
    inputs: row.inputs });
  assert.deepEqual(web.rows.map(key), file.rows.map(key), 'Web and true file:// must depict the same authored t=0 CRT stock.');
  fs.mkdirSync('artifacts/direct-e03-crt-static-r11', { recursive: true });
  fs.writeFileSync('artifacts/direct-e03-crt-static-r11/report.json', JSON.stringify({
    source: process.env.GITHUB_SHA || null,
    result: 'PASS_SCOPED_STATIC_HOST_PRESENCE_ONLY',
    directManipulation: 'NOT_ESTABLISHED: no input edit or object drag',
    rows: web.rows.length,
    web: 'artifacts/direct-e03-crt-static-r11-web/report.json',
    offline: 'artifacts/direct-e03-crt-static-r11-offline/report.json',
    screenMissEvent: 'NOT_RUN: crt-screen-miss is inspected only at authored t=0, where it is lit at screen center; no T/4 step',
    errors: []
  }, null, 2));
  console.log('E03 CRT STATIC T=0 WEB/FILE PRESENCE CANDIDATE: PASS (not direct/event acceptance)');
  process.exit(0);
}

const offline = mode === 'offline';
const output = 'artifacts/direct-e03-crt-static-r11-' + mode;
const fixture = process.env.PF_E03_CRT_OFFLINE_HTML || 'artifacts/direct-offline-html/e03-crt.html';
const model = 'em-ac-field-oscilloscope';
const canvasId = offline ? 'sf-canvas' : 'simulation-canvas';
const inputId = key => (offline ? 'sf-param-' : 'param-slider-') + key;
const definitions = [
  { preset: 'crt-plate-contact', title: '低加速电压 · 偏转触板断光',
    inputs: { periodT: 1.6, uAccelV: 400, uXMaxV: 110, uYMaxV: 200, freqRatioYOverX: 2, phaseDeltaDeg: 90 },
    status: 3, beamOn: 0, statusText: 'Y 板触板 · 断光', coords: null,
    scope: 'authored t=0 Y-plate contact only; no motion/time advancement' },
  { preset: 'crt-screen-miss', title: '两轴均出板 · 超出圆形屏幕',
    inputs: { periodT: 1.6, uAccelV: 1200, uXMaxV: 145, uYMaxV: 145, freqRatioYOverX: 1, phaseDeltaDeg: 0 },
    status: 0, beamOn: 1, statusText: '实际屏幕命中', coords: [0, 0],
    scope: 'authored t=0 center-lit depiction only; the advertised T/4 screen-miss event remains NOT_RUN' },
  { preset: 'crt-no-acceleration', title: '零加速电压 · 无电子束',
    inputs: { periodT: 1.6, uAccelV: 0, uXMaxV: 110, uYMaxV: 110, freqRatioYOverX: 2, phaseDeltaDeg: 90 },
    status: 1, beamOn: 0, statusText: '未加速 · 无电子束', coords: null,
    scope: 'authored t=0 no-acceleration boundary only; no fictitious spot or time advancement' }
];
fs.mkdirSync(output, { recursive: true });
const report = {
  source: process.env.GITHUB_SHA || null,
  host: offline ? 'true file:// fixture' : 'served public build',
  fixture: offline ? fixture : null,
  scope: 'E03 classroom CRT static depiction, authored preset selection/read-only inspection only',
  forbidden: ['no numeric control edits', 'no drag/tuning', 'no play/step/time advance',
    'no real CRT/electron-gun/deflection-plate hardware claims', 'no S03 or other model'],
  rows: [], images: [], errors: []
};
const site = offline ? null : await startDistServer();
const browser = await launchBrowser();
const close = (a, b, tol = 1e-9) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= tol;

try {
  for (const spec of definitions) {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, locale: 'zh-CN',
      offline, serviceWorkers: 'block'
    });
    const page = await context.newPage();
    page.setDefaultTimeout(12000);
    page.on('pageerror', error => report.errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') report.errors.push(message.text()); });
    page.on('request', request => {
      if (offline && /^https?:/.test(request.url())) report.errors.push('unexpected offline request: ' + request.url());
      if (!offline && site && /^https?:/.test(request.url()) && !request.url().startsWith(site.origin + '/')) {
        report.errors.push('non-local request: ' + request.url());
      }
    });
    try {
      const url = offline ? pathToFileURL(path.resolve(fixture)).href :
        site.origin + '/PhysForge/?model=' + encodeURIComponent(model);
      await page.goto(url, { waitUntil: 'domcontentloaded' });
      if (offline) {
        const button = page.locator('[data-preset-id="' + spec.preset + '"]');
        await button.waitFor({ state: 'visible' });
        assert.ok((await button.innerText()).includes(spec.title), 'the actual offline preset label must match the authored classroom stock');
        await button.click();
        await page.waitForFunction(id => document.querySelector('[data-preset-id="' + id + '"]')?.getAttribute('aria-pressed') === 'true', spec.preset);
      } else {
        await page.waitForFunction(id => document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === id, model);
        const select = page.getByTestId('preset-select');
        await select.selectOption(spec.preset);
        assert.equal(await select.inputValue(), spec.preset, 'the actual web preset selector must retain the authored stock ID');
        const optionText = await select.locator('option:checked').innerText();
        assert.ok(optionText.includes(spec.title), 'the actual web preset label must match the authored classroom stock');
      }

      const frameHandle = await page.waitForFunction(({ id }) => {
        const el = document.querySelector('[data-testid="' + id + '"]');
        if (!el) return false;
        try {
          const frame = JSON.parse(el.dataset.acRendered || 'null');
          return frame && frame.mode === 'oscilloscope-lissajous' && frame.t === 0 ? frame : false;
        } catch { return false; }
      }, { id: canvasId });
      const rendered = await frameHandle.jsonValue();
      const canvas = await page.getByTestId(canvasId).evaluate(el => {
        const r = el.getBoundingClientRect(), s = getComputedStyle(el);
        let view = null;
        try { view = JSON.parse(el.dataset.acView || 'null'); } catch {}
        return { rect: { x: r.x, y: r.y, width: r.width, height: r.height },
          visible: s.display !== 'none' && s.visibility !== 'hidden' && Number(s.opacity) > 0 && r.width > 0 && r.height > 0,
          view, tag: el.tagName };
      });
      assert.equal(rendered.t, 0, 'all observations must stay at the original t=0 state');
      assert.equal(rendered.mode, 'oscilloscope-lissajous');
      assert.equal(rendered.beamStatus, spec.status);
      assert.equal(rendered.beamOn, spec.beamOn);
      assert.ok(canvas.visible, 'actual canvas must be present in the host viewport');
      assert.ok(canvas.rect.x < 1440 && canvas.rect.y < 900 &&
        canvas.rect.x + canvas.rect.width > 0 && canvas.rect.y + canvas.rect.height > 0,
      'actual canvas rectangle must intersect the captured viewport');

      const inputs = {};
      for (const [key, expected] of Object.entries(spec.inputs)) {
        const field = page.getByTestId(inputId(key));
        await field.waitFor({ state: 'attached' });
        inputs[key] = Number(await field.inputValue());
        assert.ok(close(inputs[key], expected), key + ' must remain at the exact authored preset value; no tuning allowed');
      }
      if (spec.coords === null) {
        assert.equal(Object.hasOwn(rendered, 'screenXCm'), false, 'blocked/unaccelerated beam must not invent X screen coordinates');
        assert.equal(Object.hasOwn(rendered, 'screenYCm'), false, 'blocked/unaccelerated beam must not invent Y screen coordinates');
      } else {
        assert.ok(close(rendered.screenXCm, spec.coords[0]) && close(rendered.screenYCm, spec.coords[1]),
          'the t=0 screen miss preset is only center-lit at this epoch');
      }

      let readout = null;
      if (offline) {
        const section = page.getByTestId('sf-ac-readouts');
        await section.waitFor({ state: 'visible' });
        const text = await section.innerText();
        assert.ok(text.includes(spec.statusText), 'file-origin classroom status label must be visibly reachable');
        assert.ok(text.includes('准静态独立双轴；屏半径6cm，断光不产生假坐标。'),
          'file-origin explanatory classroom boundary must be reachable');
        assert.ok(close(Number(await section.getAttribute('data-sample-time')), 0));
        readout = { statusText: spec.statusText, sampleTime: 0, visible: true };
      }

      const filename = spec.preset + '-t0.png';
      const bytes = await page.screenshot({ path: path.join(output, filename) });
      report.images.push({ file: filename, sha256: createHash('sha256').update(bytes).digest('hex') });
      report.rows.push({
        model, preset: spec.preset, title: spec.title, host: report.host,
        interaction: 'select authored preset only; then read-only inspection (no direct drag/input/keyboard)',
        scope: spec.scope, inputs, rendered: {
          t: rendered.t, mode: rendered.mode, signalUxV: rendered.signalUxV, signalUyV: rendered.signalUyV,
          beamOn: rendered.beamOn, beamStatus: rendered.beamStatus,
          screenXCm: rendered.screenXCm ?? null, screenYCm: rendered.screenYCm ?? null,
          trailCount: rendered.trailCount
        },
        canvas: { ...canvas, view: canvas.view ? { width: canvas.view.width, height: canvas.view.height,
          scale: canvas.view.scale, offsetX: canvas.view.offsetX, offsetY: canvas.view.offsetY } : null },
        readout, exactEpoch: 't=0; no play/step',
        eventClaim: spec.preset === 'crt-screen-miss' ? 'NOT_RUN (T/4 event deliberately untested)' : 'not applicable'
      });
    } finally {
      await context.close();
    }
  }
  assert.deepEqual(report.errors, [], 'no browser errors or external requests');
  report.result = 'PASS_SCOPED_STATIC_HOST_PRESENCE_ONLY';
  fs.writeFileSync(path.join(output, 'report.json'), JSON.stringify(report, null, 2));
  console.log(report.result + ' ' + report.rows.length + ' rows; no direct manipulation or T/4 miss claim');
} finally {
  await browser.close();
  if (site?.server) await new Promise(resolve => site.server.close(resolve));
}
