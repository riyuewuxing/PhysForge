import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

// T01 safe classroom ideal-gas cylinder only. This audit performs the single
// already-established pin-volume edit solely to add the missing camera
// non-interference assertion; it does not repeat pan/pinch/wheel/reset or locks.
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = 'd8c6af3ec4716b16feb0831768dba4fd528275c9'; // R431
const MODEL = 'thermo-piston-gas-laws';
const PRESET = 'cylinder-pin-detach';
const TARGET_L = 5.5;
const VIEWPORT = { width: 1440, height: 900 };
const offlineOnly=process.argv.includes('--offline-only');
const passLabel=offlineOnly?'PASS_SCOPED_T01_PIN_CAMERA_OWNERSHIP_FILE_ONLY':'PASS_SCOPED_T01_PIN_CAMERA_OWNERSHIP_BOTH_HOSTS';
const OUT = path.resolve(ROOT, 'artifacts/dot-direct-t01-pin-camera-ownership');
const HTML = path.join(OUT, 't01-cylinder-pin-camera-ownership.html');
const SOURCE = (process.env.GITHUB_SHA || execFileSync('git', ['rev-parse', 'HEAD'], {
  cwd: ROOT, encoding: 'utf8'
})).trim();
const SHA = bytes => createHash('sha256').update(bytes).digest('hex');
const P_ATM = 101325, R = 8.31446261815324, G = 9.8;
const INPUT_KEYS = [
  'mode', 'molesN', 'initialTempK', 'targetTempK', 'heatingRateKPerS',
  'pistonAreaCm2', 'pistonMassKg', 'pinVolumeL'
];
const PINS = [
  ['simulations/thermo-piston-gas-laws/plugin.ts', '8b75a31dd24879522246d2e242daeac6f31da7f5'],
  ['simulations/thermo-piston-gas-laws/engine.ts', 'd58f6c4fa4d2bad579d7a0ceec5f25a1b0ed6a2d'],
  ['simulations/thermo-piston-gas-laws/presets.ts', '5ddd84c456f80da4a90e70c70d600f4d4a813756'],
  ['apps/web/src/components/SimulationStage.tsx', '8033019db7d1ec72382979e3f83303f9e10b43b1'],
  ['apps/singlefile-exporter/src/SingleFileApp.tsx', 'aa86241dcc7a2c46fa2d3a5ee7c6dfc217e6bb81'],
  ['apps/singlefile-exporter/export.mjs', '95ebdc93b3b0e132f4d81fb29feed30c2842331a'],
  ['scripts/visual-audit.mjs', 'd16be8bfe52288d66dd30804c570b8ebee7d2c45'],
  ['scripts/audit-dot-direct-t01-stock.mjs', '2c9d3e0e2d9c80d7312c360ae3928e3bba13695b'],
  ['scripts/audit-dot-direct-t01-touch-camera.mjs', '059957546d8ae29bd358e384d35922f262a1364b'],
  ['scripts/audit-dot-direct-t01-file-camera.mjs', '6e9211080a948903fd4745856a1f3a327e78a76f']
];
const report = {
  schema: 'physforge.dot-direct.t01.pin-camera-ownership.v1',
  base: BASE, source: SOURCE, model: MODEL, preset: PRESET, targetPinVolumeL: TARGET_L,
  viewport: VIEWPORT,
  scope: 'One safe ideal classroom cylinder preset. Repeat one native pin-volume handle drag only to prove it changes pinVolumeL but never pans/zooms/rescales the camera; assert unchanged viewport after every real pointer move on both Web and disconnected file hosts. No camera gestures, no temperature edit/lock, no layer toggle, no other T01 stock or full-model signoff.',
  reusedEvidence: {
    r221: { run: 48075025298, artifact: 16173662446,
      scope: 'disconnected pin-volume 5.0→5.5 and apparatus-hidden no-op; physical/layer evidence reused, not repeated as a separate gate' },
    r236: { run: 48078969594, artifact: 16177195386,
      scope: 'Web native camera + pin touch; report recorded cameraAfterTouch, but no equality assertion tied the direct handle drag to an invariant camera' },
    r242: { run: 48080679490, artifact: 16176047469,
      scope: 'Web apparatus-hidden former-handle no-op; reused' },
    r353: { run: 48139863384, artifact: 16204401740,
      scope: 'file-origin native camera gestures; reused, not replayed' },
    r356: { run: 48140426337, artifact: 16204527247,
      scope: 'Web native camera gestures; reused, not replayed' },
    r379: { run: 48145632592, artifact: 16205849630,
      scope: 'native cylinder initialTempK edit/lock/reset gate; reused, not repeated' }
  },
  pins: [], sourceGuards: null, standalone: null, hosts: [], externalRequests: [],
  pageErrors: [], completedAt: null, overall: 'HOLD'
};
fs.mkdirSync(OUT, { recursive: true });

function blobSha(file) {
  return execFileSync('git', ['rev-parse', 'HEAD:' + file], { cwd: ROOT, encoding: 'utf8' }).trim();
}
function readSource(file) {
  return execFileSync('git', ['show', 'HEAD:' + file], {
    cwd: ROOT, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024
  });
}
function check(row, name, pass, detail) {
  row.checks.push({ name, pass: Boolean(pass), detail });
  assert.ok(pass, name + ': ' + JSON.stringify(detail));
}
function camera(v) {
  return {
    width: Number(v.width), height: Number(v.height), scale: Number(v.scale),
    offsetX: Number(v.offsetX), offsetY: Number(v.offsetY)
  };
}
function sameCamera(a, b) {
  const keys = Object.keys(a);
  return keys.every(key => Number.isFinite(a[key]) && Number.isFinite(b[key]) &&
    Math.abs(a[key] - b[key]) <= 1e-9);
}
function directViewport(handle, view) {
  const ppm = Math.min(view.width, view.height) * 0.24 * view.scale;
  return {
    x: view.width * 0.45 + view.offsetX + handle.x * ppm,
    y: view.height * 0.5 + view.offsetY - handle.y * ppm
  };
}
function pinWorldPosition(state, pinVolumeL) {
  const areaM2 = state.pistonAreaCm2 * 1e-4;
  const pEquilibrium = P_ATM + state.pistonMassKg * G / areaM2;
  const maxVolumeL = Math.max(10,
    state.molesN * R * Math.max(state.initialTempK, state.targetTempK) * 1000 / pEquilibrium) * 1.08;
  return { x: -0.65, y: -0.96 + pinVolumeL * (1.74 / maxVolumeL) };
}
function screenPoint(rect, view, world) {
  const ppm = Math.min(view.width, view.height) * 0.24 * view.scale;
  const sx = rect.width / view.width, sy = rect.height / view.height;
  return {
    x: rect.left + (view.width * 0.45 + view.offsetX + world.x * ppm) * sx,
    y: rect.top + (view.height * 0.5 + view.offsetY - world.y * ppm) * sy
  };
}
async function readJson(canvas, attr) {
  const raw = await canvas.getAttribute('data-' + attr);
  assert.ok(raw, 'actual canvas lacks data-' + attr);
  return JSON.parse(raw);
}
async function hitTests(page, canvasId, points) {
  return page.evaluate(({ id, points }) => {
    const canvas = document.querySelector('[data-testid="' + id + '"]');
    const rect = canvas?.getBoundingClientRect();
    return points.map(p => {
      const target = document.elementFromPoint(p.x, p.y);
      return {
        label: p.label, x: p.x, y: p.y,
        targetCanvas: target === canvas,
        insideCanvasRect: !!rect && p.x >= rect.left && p.x <= rect.right &&
          p.y >= rect.top && p.y <= rect.bottom,
        targetTag: target?.tagName ?? null,
        targetTestId: target?.getAttribute?.('data-testid') ?? null,
        rect: rect?.toJSON() ?? null
      };
    });
  }, { id: canvasId, points });
}
async function capture(page, host, label, row) {
  const bytes = await page.screenshot({ animations: 'disabled' });
  const file = host + '-' + label + '.png';
  fs.writeFileSync(path.join(OUT, file), bytes);
  const item = { file, bytes: bytes.length, sha256: SHA(bytes), viewport: page.viewportSize() };
  row.images.push(item);
  return item;
}
async function runHost(host, origin, fileUrl, contexts) {
  const canvasId = host === 'web' ? 'simulation-canvas' : 'sf-canvas';
  const row = {
    host, status: 'HOLD', checks: [], images: [], pointerTrace: [], cameraSamples: [],
    stateBefore: null, stateAfter: null, cameraBefore: null, cameraAfter: null,
    authoredInputsBefore: null, authoredInputsAfter: null, error: null
  };
  report.hosts.push(row);
  let page = null;
  try {
    const context = host === 'web' ? contexts.web : contexts.file;
    page = await context.newPage();
    page.setDefaultTimeout(15000);
    await page.addInitScript(id => {
      window.__t01PinCameraOwnershipTrace = [];
      const types = ['pointerdown', 'pointermove', 'pointerup', 'pointercancel',
        'gotpointercapture', 'lostpointercapture'];
      for (const type of types) document.addEventListener(type, event => {
        const canvas = document.querySelector('[data-testid="' + id + '"]');
        const target = event.target instanceof Element ? event.target : null;
        window.__t01PinCameraOwnershipTrace.push({
          type: event.type, trusted: event.isTrusted, pointerType: event.pointerType,
          pointerId: event.pointerId, x: event.clientX, y: event.clientY,
          targetCanvas: event.target === canvas,
          targetTestId: target?.getAttribute('data-testid') ?? null,
          hasPointerCapture: !!canvas?.hasPointerCapture?.(event.pointerId),
          time: performance.now()
        });
      }, true);
    }, canvasId);
    page.on('pageerror', error => report.pageErrors.push(host + ': ' + error.message));
    page.on('console', message => {
      if (message.type() === 'error') report.pageErrors.push(host + ': ' + message.text());
    });
    if (host === 'web') {
      await page.goto(origin + '/PhysForge/?model=' + encodeURIComponent(MODEL),
        { waitUntil: 'domcontentloaded', timeout: 30000 });
      await page.waitForFunction(id =>
        document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === id,
      MODEL, { timeout: 20000 });
      await page.getByTestId('preset-select').selectOption(PRESET);
    } else {
      await page.goto(fileUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
      const shell = page.getByTestId('singlefile-shell');
      await shell.waitFor({ state: 'visible', timeout: 15000 });
      assert.equal(await shell.getAttribute('data-model-id'), MODEL, 'standalone model identity');
      await page.getByTestId('sf-f01-presets').selectOption(PRESET);
    }

    const canvas = page.getByTestId(canvasId);
    await canvas.waitFor({ state: 'visible', timeout: 15000 });
    await page.waitForFunction(({ id, preset }) => {
      const c = document.querySelector('[data-testid="' + id + '"]');
      if (!c?.getAttribute('data-thermo-rendered')) return false;
      try {
        const s = JSON.parse(c.getAttribute('data-thermo-rendered'));
        return s?.mode === 'stop-pin-cylinder' && s?.pinVolumeL === 5 &&
          s?.initialTempK === 260 && s?.targetTempK === 420 &&
          s?.molesN === 0.25 && preset === 'cylinder-pin-detach';
      } catch { return false; }
    }, { id: canvasId, preset: PRESET }, { timeout: 15000 });

    const stateBefore = await readJson(canvas, 'thermo-rendered');
    const targetsBefore = await readJson(canvas, 'thermo-direct-targets');
    const viewBefore = camera(await readJson(canvas, 'thermo-direct-viewport'));
    const rect = await canvas.evaluate(el => el.getBoundingClientRect().toJSON());
    row.stateBefore = stateBefore;
    row.cameraBefore = viewBefore;
    check(row, 'exact safe authored cylinder stock is at its real editable initial frame',
      stateBefore.mode === 'stop-pin-cylinder' && stateBefore.pinVolumeL === 5 &&
      stateBefore.initialTempK === 260 && stateBefore.targetTempK === 420 &&
      stateBefore.molesN === 0.25 && targetsBefore.time === 0 &&
      !targetsBefore.playing && !targetsBefore.scrub && !targetsBefore.masked &&
      targetsBefore.layers?.includes('apparatus'),
      { state: stateBefore, targets: targetsBefore });
    check(row, 'camera contract is finite and model-owned pin handle is actually exposed',
      Object.values(viewBefore).every(Number.isFinite) && viewBefore.width > 0 &&
      viewBefore.height > 0 && viewBefore.scale > 0 &&
      targetsBefore.handles?.some(h => h.id === 'pin-volume'),
      { viewport: viewBefore, handles: targetsBefore.handles });
    check(row, 'canvas CSS rectangle is real and nonzero',
      rect.width > 0 && rect.height > 0 && Number.isFinite(rect.left) && Number.isFinite(rect.top),
      rect);

    const handle = targetsBefore.handles.find(h => h.id === 'pin-volume');
    const startPage = {
      x: rect.left + handle.screen.x * rect.width / viewBefore.width,
      y: rect.top + handle.screen.y * rect.height / viewBefore.height
    };
    const endWorld = pinWorldPosition(stateBefore, TARGET_L);
    const endPage = screenPoint(rect, viewBefore, endWorld);
    const path = Array.from({ length: 7 }, (_, i) => {
      const f = i / 6;
      return { x: startPage.x + (endPage.x - startPage.x) * f,
        y: startPage.y + (endPage.y - startPage.y) * f, label: 'pin-volume-step-' + i };
    });
    const hits = await hitTests(page, canvasId, path);
    row.handleGesture = { startPage, endPage, startWorld: handle.world, endWorld,
      targetPinVolumeL: TARGET_L, mapping: 'actual thermoDirectTargets + thermoDirectViewport + measured CSS rect',
      hitTests: hits };
    check(row, 'start/end and every interpolated direct-handle coordinate hit the actual canvas',
      hits.length === path.length && hits.every(h => h.targetCanvas && h.insideCanvasRect),
      hits);
    if (!hits.every(h => h.targetCanvas && h.insideCanvasRect))
      throw new Error('measured pin-volume drag does not remain on actual canvas');

    row.authoredInputsBefore = Object.fromEntries(INPUT_KEYS.map(key => [key, stateBefore[key]]));
    check(row, 'actual native handle cursor exposes the pin input before movement',
      true, { note: 'pointer cursor is asserted after hover' });
    await capture(page, host, 'before', row);
    await page.mouse.move(startPage.x, startPage.y);
    await page.waitForTimeout(40);
    const cursor = await canvas.evaluate(el => el.style.cursor);
    check(row, 'measured pin-volume target resolves to native direct-manipulation cursor',
      cursor === 'pointer', { cursor, target: handle });
    await page.evaluate(() => { window.__t01PinCameraOwnershipTrace = []; });

    await page.mouse.down();
    await page.waitForTimeout(30);
    const pointerDown = await page.evaluate(() =>
      (window.__t01PinCameraOwnershipTrace || []).find(e => e.type === 'pointerdown'));
    check(row, 'gesture starts as a trusted mouse pointer on the exact canvas',
      pointerDown?.trusted === true && pointerDown.pointerType === 'mouse' && pointerDown.targetCanvas,
      pointerDown);
    if (!pointerDown?.trusted || pointerDown.pointerType !== 'mouse' || !pointerDown.targetCanvas)
      throw new Error('real pointerdown did not target the actual native canvas');

    for (let index = 1; index < path.length; index += 1) {
      const point = path[index];
      const pointHit = (await hitTests(page, canvasId, [point]))[0];
      check(row, 'drag sample remains on the actual canvas before native pointer move ' + index,
        pointHit.targetCanvas && pointHit.insideCanvasRect, pointHit);
      await page.mouse.move(point.x, point.y, { steps: 1 });
      await page.waitForTimeout(40);
      const currentView = camera(await readJson(canvas, 'thermo-direct-viewport'));
      row.cameraSamples.push({ afterNativeMove: index, camera: currentView });
      check(row, 'camera is invariant during native pin-handle pointer move ' + index,
        sameCamera(viewBefore, currentView), { before: viewBefore, after: currentView, index });
    }
    await page.mouse.up();
    await page.waitForFunction(({ id, expected }) => {
      try { return Number(JSON.parse(document.querySelector('[data-testid="' + id + '"]')
        ?.getAttribute('data-thermo-rendered') || 'null')?.pinVolumeL) === expected; }
      catch { return false; }
    }, { id: canvasId, expected: TARGET_L }, { timeout: 12000 });

    const stateAfter = await readJson(canvas, 'thermo-rendered');
    const targetsAfter = await readJson(canvas, 'thermo-direct-targets');
    const viewAfter = camera(await readJson(canvas, 'thermo-direct-viewport'));
    row.stateAfter = stateAfter;
    row.cameraAfter = viewAfter;
    row.authoredInputsAfter = Object.fromEntries(INPUT_KEYS.map(key => [key, stateAfter[key]]));
    check(row, 'same native pin-handle gesture changes only the intended pinVolumeL input',
      stateAfter.pinVolumeL === TARGET_L &&
      Object.keys(row.authoredInputsBefore).filter(key =>
        row.authoredInputsBefore[key] !== row.authoredInputsAfter[key]).join(',') === 'pinVolumeL',
      { before: row.authoredInputsBefore, after: row.authoredInputsAfter });
    check(row, 'native input produces the matching actual cylinder volume without advancing time',
      Math.abs(stateAfter.volumeL - TARGET_L) <= 2e-8 &&
      Number(stateAfter.outerTime ?? stateAfter.t ?? targetsAfter.time) === 0 &&
      targetsAfter.time === 0 && !targetsAfter.playing,
      { volumeL: stateAfter.volumeL, targetL: TARGET_L,
        outerTime: stateAfter.outerTime, t: stateAfter.t, targets: targetsAfter });
    check(row, 'camera remains identical after the complete native pin edit',
      sameCamera(viewBefore, viewAfter), { before: viewBefore, after: viewAfter });
    const trace = await page.evaluate(() => window.__t01PinCameraOwnershipTrace || []);
    row.pointerTrace = trace;
    const samePointer = trace.filter(e => ['pointerdown', 'pointermove', 'pointerup'].includes(e.type) &&
      e.trusted && e.pointerType === 'mouse').every(e => e.pointerId === pointerDown.pointerId);
    const down = trace.filter(e => e.type === 'pointerdown' && e.trusted && e.pointerType === 'mouse');
    const moves = trace.filter(e => e.type === 'pointermove' && e.trusted && e.pointerType === 'mouse');
    const up = trace.find(e => e.type === 'pointerup' && e.trusted &&
      e.pointerType === 'mouse' && e.pointerId === pointerDown.pointerId);
    check(row, 'one trusted pointer identity performs the complete canvas edit and releases',
      down.length === 1 && moves.length >= path.length - 1 && samePointer &&
      down[0].targetCanvas && up?.targetCanvas,
      { down, moveCount: moves.length, pointerUp: up, samePointer });
    await capture(page, host, 'after-pin-edit-camera-unchanged', row);

    row.status = row.checks.every(item => item.pass) ? 'SCOPED_PASS' : 'HOLD';
  } catch (error) {
    row.status = 'HOLD';
    row.error = String(error?.stack || error);
    if (page) await capture(page, host, 'hold', row).catch(() => {});
  } finally {
    if (page) await page.close().catch(() => {});
  }
}

async function main() {
  assert.match(SOURCE, /^[0-9a-f]{40}$/i, 'source commit must be an exact Git SHA');
  report.pins = PINS.map(([file, expected]) => ({ path: file, expected, actual: blobSha(file) }));
  for (const pin of report.pins) assert.equal(pin.actual, pin.expected,
    'R431 exact source pin changed: ' + pin.path);
  const plugin = readSource('simulations/thermo-piston-gas-laws/plugin.ts');
  const presets = readSource('simulations/thermo-piston-gas-laws/presets.ts');
  report.sourceGuards = {
    approvedCylinderStock: presets.includes("id: 'cylinder-pin-detach'") &&
      presets.includes("pinVolumeL: 5") && presets.includes("initialTempK: 260"),
    onlyModelOwnedPinIsTargeted: plugin.includes("id:'pin-volume'") ||
      plugin.includes("id: 'pin-volume'")
  };
  for (const [name, passed] of Object.entries(report.sourceGuards))
    assert.ok(passed, 'T01 source contract changed: ' + name);

  const stdout = execFileSync(process.execPath, [
    path.join(ROOT, 'apps/singlefile-exporter/export.mjs'),
    '--model', MODEL, '--preset', PRESET, '--out', HTML
  ], { cwd: ROOT, encoding: 'utf8', timeout: 300000, maxBuffer: 8 * 1024 * 1024 });
  const html = fs.readFileSync(HTML);
  report.standalone = {
    path: path.relative(ROOT, HTML), bytes: html.length, sha256: SHA(html),
    source: SOURCE, model: MODEL, preset: PRESET, status: 'BUILT_FROM_EXACT_CANDIDATE',
    stdout: stdout.trim().slice(-1000)
  };

  let browser = null, server = null, web = null, file = null;
  try {
    browser = await launchBrowser();
    if(!offlineOnly){
    server = await startDistServer();
    web = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 1,
      locale: 'zh-CN', serviceWorkers: 'block' });
    await web.route('**/*', route => {
      let url;
      try { url = new URL(route.request().url()); } catch { return route.continue(); }
      if ((url.protocol === 'http:' || url.protocol === 'https:') && url.origin !== server.origin) {
        report.externalRequests.push({ host: 'web', url: url.href });
        return route.abort();
      }
      return route.continue();
    });
    }
    file = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 1,
      locale: 'zh-CN', serviceWorkers: 'block', offline: true });
    await file.route('**/*', route => {
      let url;
      try { url = new URL(route.request().url()); } catch { return route.continue(); }
      if (url.protocol === 'http:' || url.protocol === 'https:') {
        report.externalRequests.push({ host: 'file', url: url.href });
        return route.abort();
      }
      return route.continue();
    });
    if(!offlineOnly)await runHost('web', server.origin, null, { web, file });
    await runHost('file', server?.origin??null, pathToFileURL(HTML).href, { web, file });
    if (report.externalRequests.length) report.overall = 'HOLD_EXTERNAL_NETWORK';
    else if (report.pageErrors.length) report.overall = 'HOLD_BROWSER_ERRORS';
    else report.overall = report.hosts.length === (offlineOnly?1:2) &&
      report.hosts.every(row => row.status === 'SCOPED_PASS')
      ? passLabel
      : 'HOLD_T01_PIN_CAMERA_OWNERSHIP';
  } finally {
    if (file) await file.close().catch(() => {});
    if (web) await web.close().catch(() => {});
    if (browser) await browser.close().catch(() => {});
    if (server?.server) await new Promise(resolve => server.server.close(resolve));
  }
}

main().catch(error => {
  report.overall = 'HOLD';
  report.fatal = String(error?.stack || error);
}).finally(() => {
  report.completedAt = new Date().toISOString();
  const out = path.join(OUT, 'report.json');
  fs.writeFileSync(out, JSON.stringify(report, null, 2) + '\n');
  fs.writeFileSync(path.join(OUT, 'report.sha256'), SHA(fs.readFileSync(out)) + '  report.json\n');
  process.stdout.write(JSON.stringify(report, null, 2) + '\n');
  if (report.overall !== passLabel) process.exitCode = 1;
});
