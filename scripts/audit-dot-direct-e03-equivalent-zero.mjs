import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const root = process.cwd();
const dist = path.join(root, 'apps/web/dist');
const out = path.join(root, 'artifacts/dot-direct-e03-eq-zero-static');
const exportDir = path.join(out, 'singlefile');
const viewport = { width: 1440, height: 900 };
const modelId = 'em-ac-field-oscilloscope';
const presetId = 'equivalent-gravity-zero';
const fieldBefore = { x: 0, y: 9.8 };
const fieldAfter = { x: 0, y: 9.7 };
const L = 1.2;
const angleDeg = 35;
const g = 9.8;
const drawScale = 0.1;
const baseCommit = '93e311dc631276d7460ae642dafea01745a3c282';
const zeroCopy = 'g_eff=0 无唯一等效高低点。';
const nonzeroCopy = '合场加速度方向对应等效最低点。';
const sourcePins = {
  'simulations/em-ac-field-oscilloscope/plugin.ts': ['2dcf4439ee7c7f976bdb4154aad414e3d77bf999'],
  'simulations/em-ac-field-oscilloscope/engine.ts': ['5265987e9a0f1d51e138502e885f01e991d407d0'],
  'simulations/em-ac-field-oscilloscope/presets.ts': ['b1fe169f3fc8e9373c69798a60bc2773f11f9f86'],
  'packages/physics-core/src/units/index.ts': ['09ec52faa39161c005d74ece6d6f991b726c88fe'],
  'packages/sim-sdk/src/controlHandles.ts': ['27fb029fe8df212b028ec4f9c239353bfa63d46b'],
  'apps/web/src/components/SimulationStage.tsx': ['43f77395234a3bdb571c3477398b4ff2d3c4c285'],
  'apps/web/src/components/RightControlPanel.tsx': [
    '6a77cc6b45bfec5e07f01f0f8d90fcad9baa3730',
    'c5e93d85ab46b2ac8a8898e209e775639122d23e'
  ],
  'apps/web/src/components/KatexFormulaCard.tsx': ['542c32a70ceb10300e4606b834beef349c880855'],
  'apps/singlefile-exporter/src/SingleFileApp.tsx': [
    'de6afde3a90260d9d6d403c7b61e6f9c2735fc1e',
    'b43cf71fe6dc4d9c624666b791a3cab1f9fadd8c'
  ],
  'apps/singlefile-exporter/export.mjs': ['0e8099e5bec793ccf75c72a2d57f983a6eec17bc'],
  'scripts/visual-audit.mjs': ['d16be8bfe52288d66dd30804c570b8ebee7d2c45']
};
const selected = process.argv[2] || 'both';
assert.ok(['web', 'offline', 'both'].includes(selected), 'use web, offline, or both');
const doWeb = selected !== 'offline';
const doOffline = selected !== 'web';
const canvasId = host => host === 'offline' ? 'sf-canvas' : 'simulation-canvas';
const readoutsId = host => host === 'offline' ? 'sf-ac-readouts' : 'ac-readouts';
const lowPointId = host => host === 'offline' ? 'sf-ac-eqLowestAngleDeg' : 'ac-eqLowestAngleDeg';
const magnitudeId = host => host === 'offline' ? 'sf-ac-gEffMag' : 'ac-gEffMag';
const fieldSliderId = host => host === 'offline' ? 'sf-param-eqFieldAccelY' : 'param-slider-eqFieldAccelY';
const report = {
  status: 'RUNNING', sourceCommit: null, baseCommit, createdAt: new Date().toISOString(),
  scope: 'Only E03 equivalent-gravity-zero, ideal classroom field plus rigid-rod model. No CRT, beam, equipment, high-voltage procedure, or other preset.',
  selectedPreset: presetId, testedHosts: [], sourcePins: {},
  nativeEdit: { key: 'eqFieldAccelY', from: fieldBefore.y, to: fieldAfter.y, step: 0.1, requiredLayer: 'mainStage', onlyAt: 't === 0' },
  copyGate: { visibleLocators: ['[data-testid="ac-readouts"]', '[data-testid="sf-ac-readouts"]'],
    valueLocators: ['[data-testid="ac-eqLowestAngleDeg"]', '[data-testid="sf-ac-eqLowestAngleDeg"]'],
    zeroBranchText: zeroCopy, nonzeroBranchText: nonzeroCopy },
  exports: {}, runs: {}, parity: {}, screenshots: [], nativeEvents: {},
  errors: [], externalRequests: [], failedResponses: []
};
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
function near(actual, expected, label, tolerance = 1e-8) {
  assert.ok(Number.isFinite(actual) && Math.abs(actual - expected) <= tolerance,
    label + ': expected ' + expected + ', got ' + actual + ' (tol ' + tolerance + ')');
}
function rad(deg) { return deg * Math.PI / 180; }
function worldToPage(view, rect, world) {
  const ppm = Math.min(view.width, view.height) * 0.24 * view.scale;
  const point = {
    x: rect.x + (0.45 * view.width + view.offsetX + world.x * ppm) * rect.width / view.width,
    y: rect.y + (0.50 * view.height + view.offsetY - world.y * ppm) * rect.height / view.height
  };
  assert.ok(Number.isFinite(point.x) && Number.isFinite(point.y), 'vector endpoint maps to finite browser coordinates');
  return point;
}
function physical(angle, fieldY) {
  const t = rad(angle);
  const gx = fieldBefore.x;
  const gy = fieldY - g;
  const x = L * Math.sin(t);
  const y = -L * Math.cos(t);
  const mag = Math.hypot(gx, gy);
  return {
    x, y, gx, gy, mag,
    alpha: (gx * Math.cos(t) + gy * Math.sin(t)) / L,
    rod: gx * Math.sin(t) + gy * (-Math.cos(t)),
    energy: -(gx * x + gy * y),
    lowest: mag === 0 ? null : Math.atan2(gx, -gy) * 180 / Math.PI
  };
}
function pinSources() {
  for (const [file, accepted] of Object.entries(sourcePins)) {
    const actual = execFileSync('git', ['rev-parse', 'HEAD:' + file], { cwd: root, encoding: 'utf8' }).trim();
    assert.ok(accepted.includes(actual), 'unreviewed source dependency ' + file + ': ' + actual);
    report.sourcePins[file] = actual;
  }
  report.sourceCommit = process.env.GITHUB_SHA ||
    execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
}
async function readFrame(page, testid) {
  return page.getByTestId(testid).evaluate(el => JSON.parse(el.dataset.acRendered || 'null'));
}
async function readView(page, testid) {
  return page.getByTestId(testid).evaluate(el => JSON.parse(el.dataset.acView || 'null'));
}
async function capture(page, testid, name) {
  const full = await page.screenshot({ path: path.join(out, name + '.png'), animations: 'disabled' });
  const canvas = await page.getByTestId(testid).screenshot({ path: path.join(out, name + '-canvas.png'), animations: 'disabled' });
  report.screenshots.push(
    { file: name + '.png', bytes: full.length, sha256: sha256(full) },
    { file: name + '-canvas.png', bytes: canvas.length, sha256: sha256(canvas) }
  );
}
async function exportFixture(file) {
  const r = spawnSync(process.execPath, [
    'apps/singlefile-exporter/export.mjs', '--model', modelId, '--preset', presetId, '--out', file
  ], { cwd: root, encoding: 'utf8', timeout: 240000, maxBuffer: 8 * 1024 * 1024 });
  if (r.error || r.status !== 0) throw new Error('exact file:// fixture export failed: ' +
    String(r.stderr || r.stdout || r.error || 'unknown').slice(-3000));
  const bytes = fs.readFileSync(file);
  return { file: path.relative(root, file), bytes: bytes.length, sha256: sha256(bytes) };
}
async function openRun(browser, site, host, htmlFile) {
  const offline = host === 'offline';
  const id = canvasId(host);
  const context = await browser.newContext({ viewport, locale: 'zh-CN', hasTouch: false, offline, serviceWorkers: 'block' });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  await page.addInitScript(() => {
    window.__pfE03EqZeroPointer = [];
    for (const type of ['pointerdown', 'pointermove', 'pointerup', 'gotpointercapture', 'lostpointercapture', 'pointercancel']) {
      document.addEventListener(type, event => {
        const node = event.target instanceof Element ? event.target.closest('[data-testid]') : null;
        window.__pfE03EqZeroPointer.push({
          type: event.type, trusted: event.isTrusted, pointerId: event.pointerId, pointerType: event.pointerType,
          testid: node ? node.getAttribute('data-testid') : null, x: event.clientX, y: event.clientY
        });
      }, true);
    }
  });
  page.on('pageerror', e => report.errors.push(host + ': ' + e.message));
  page.on('console', m => { if (m.type() === 'error') report.errors.push(host + ': ' + m.text()); });
  page.on('request', req => {
    const url = req.url();
    if ((url.startsWith('http://') || url.startsWith('https://')) &&
        (offline || !url.startsWith(site.origin + '/'))) report.externalRequests.push(host + ': ' + url);
  });
  page.on('response', res => {
    if (res.status() >= 400) report.failedResponses.push(host + ': ' + res.status() + ' ' + res.url());
  });
  try {
    if (offline) {
      await page.goto(pathToFileURL(htmlFile).href, { waitUntil: 'domcontentloaded' });
      await page.getByTestId('singlefile-shell').waitFor();
      assert.equal(await page.getByTestId('singlefile-shell').getAttribute('data-model-id'), modelId);
      await page.locator('[data-preset-id="' + presetId + '"]').click();
    } else {
      await page.goto(site.origin + '/PhysForge/?model=' + modelId, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(idValue =>
        document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === idValue, modelId);
      await page.getByTestId('preset-select').selectOption(presetId);
    }
    await page.waitForFunction(({ testid, mode }) => {
      const el = document.querySelector('[data-testid="' + testid + '"]');
      const frame = JSON.parse(el?.dataset.acRendered || 'null');
      return frame && frame.mode === mode && frame.t === 0;
    }, { testid: id, mode: 'equivalent-gravity' });
    return { context, page, id, host, offline };
  } catch (error) {
    await context.close();
    throw error;
  }
}
async function assertFieldFormula(page, host, value) {
  const selector = host === 'offline' ? '[data-formula-id="eq-field"]' :
    '[data-testid="formula-card"] [data-formula-id="eq-field"]';
  const formula = page.locator(selector);
  assert.ok(await formula.count() > 0, host + ' E03 formula row is present');
  const text = await formula.first().textContent();
  assert.ok(typeof text === 'string' && text.includes(value),
    host + ' actual substituted-field formula includes ' + value + ': ' + String(text));
}
async function inspectEdit(run) {
  const { page, id, host } = run;
  const before = await readFrame(page, id);
  const view = await readView(page, id);
  const rect = await page.getByTestId(id).boundingBox();
  assert.ok(before && view && rect, host + ' actual model frame, camera and canvas are available');
  assert.equal(before.mode, 'equivalent-gravity');
  assert.equal(before.t, 0, host + ' correct initial-state gate');
  near(before.eqFieldAccelX, 0, host + ' stock qE/m x', 1e-12);
  near(before.eqFieldAccelY, 9.8, host + ' stock qE/m y', 1e-12);
  near(before.eqThetaDeg, angleDeg, host + ' stock rigid-rod angle', 1e-8);
  near(before.eqOmega, 0, host + ' stock rest state', 1e-12);
  const b = physical(angleDeg, 9.8);
  for (const [key, val] of Object.entries({
    gEffX: b.gx, gEffY: b.gy, gEffMag: b.mag, eqX: b.x, eqY: b.y,
    eqThetaDDot: b.alpha, rodForceN: b.rod, eqTotalEnergy: b.energy
  })) near(before[key], val, host + ' zero-resultant independent oracle ' + key, 1e-9);
  assert.equal(Object.hasOwn(before, 'eqLowestAngleDeg'), false, host + ' zero resultant has no direction field');
  assert.equal(await page.getByTestId(lowPointId(host)).count(), 0, host + ' no fabricated low-point row at zero');
  const readout = page.getByTestId(readoutsId(host));
  const copyBefore = await readout.innerText();
  assert.ok(copyBefore.includes(zeroCopy), host + ' visible zero branch explains undefined equivalent low point');
  assert.ok((await page.getByTestId(magnitudeId(host)).innerText()).includes('0.000'),
    host + ' visible resultant magnitude is zero');
  if (!run.offline) await page.getByTestId('btn-toggle-formula-values').click();
  await assertFieldFormula(page, host, '0.000');
  await capture(page, id, host + '-equivalent-gravity-zero-stock');

  const source = worldToPage(view, rect, { x: 0, y: fieldBefore.y * drawScale });
  const target = worldToPage(view, rect, { x: 0, y: fieldAfter.y * drawScale });
  const hit = await page.evaluate(({ x, y, tx, ty, testid }) => {
    const canvas = document.querySelector('[data-testid="' + testid + '"]');
    const at = document.elementFromPoint(x, y);
    const inside = (el, px, py) => {
      const r = el.getBoundingClientRect();
      return px >= r.left && px <= r.right && py >= r.top && py <= r.bottom;
    };
    return {
      sourceExactCanvas: at === canvas,
      sourceTag: at?.tagName || null,
      sourceTestId: at?.closest('[data-testid]')?.getAttribute('data-testid') || null,
      sourceInsideCanvas: !!canvas && inside(canvas, x, y),
      targetInsideCanvas: !!canvas && inside(canvas, tx, ty)
    };
  }, { x: source.x, y: source.y, tx: target.x, ty: target.y, testid: id });
  assert.ok(hit.sourceExactCanvas && hit.sourceInsideCanvas && hit.targetInsideCanvas,
    host + ' vector endpoint is unobstructed in the actual canvas: ' + JSON.stringify(hit));

  await page.mouse.move(source.x, source.y);
  await page.mouse.down();
  try { await page.mouse.move(target.x, target.y, { steps: 6 }); }
  finally { await page.mouse.up(); }
  await page.waitForFunction(({ testid, y }) => {
    const el = document.querySelector('[data-testid="' + testid + '"]');
    const frame = JSON.parse(el?.dataset.acRendered || 'null');
    return frame && frame.t === 0 && Math.abs(frame.eqFieldAccelY - y) < 1e-10;
  }, { testid: id, y: 9.7 });

  const after = await readFrame(page, id);
  const expected = physical(angleDeg, 9.7);
  near(after.eqFieldAccelX, 0, host + ' qE/m x is unchanged', 1e-12);
  near(after.eqFieldAccelY, 9.7, host + ' qE/m y native edit', 1e-12);
  near(after.eqThetaDeg, angleDeg, host + ' field edit preserves rod angle at t=0', 1e-8);
  near(after.eqOmega, 0, host + ' field edit does not advance motion', 1e-12);
  for (const [key, val] of Object.entries({
    gEffX: expected.gx, gEffY: expected.gy, gEffMag: expected.mag, eqX: expected.x, eqY: expected.y,
    eqThetaDDot: expected.alpha, rodForceN: expected.rod, eqTotalEnergy: expected.energy,
    eqLowestAngleDeg: expected.lowest
  })) near(after[key], val, host + ' nonzero-resultant independent oracle ' + key, 1e-9);
  assert.equal(after.t, 0, host + ' initial-only edit did not advance the clock');
  const slider = Number(await page.getByTestId(fieldSliderId(host)).inputValue());
  near(slider, 9.7, host + ' exact right-panel parameter synchronization', 1e-10);
  const lowText = await page.getByTestId(lowPointId(host)).innerText();
  assert.ok(lowText.includes('0.000'), host + ' actual 0° equivalent low point is visible');
  const magnitudeText = await page.getByTestId(magnitudeId(host)).innerText();
  assert.ok(magnitudeText.includes('0.100'), host + ' visible g_eff magnitude updates');
  await assertFieldFormula(page, host, '0.100');
  const copyAfter = await readout.innerText();
  const copyChecks = {
    locator: '[data-testid="' + readoutsId(host) + '"]',
    zeroBranchVisibleBeforeEdit: copyBefore.includes(zeroCopy),
    nonzeroBranchVisibleAfterEdit: copyAfter.includes(nonzeroCopy),
    staleZeroBranchStillVisibleAfterEdit: copyAfter.includes(zeroCopy),
    lowPointValueLocator: '[data-testid="' + lowPointId(host) + '"]',
    lowPointValueText: lowText,
    expectedAtNonzero: nonzeroCopy
  };

  const allEvents = await page.evaluate(() => window.__pfE03EqZeroPointer || []);
  const trusted = allEvents.filter(e => e.trusted);
  const down = trusted.find(e => e.type === 'pointerdown' && e.testid === id);
  const index = down ? trusted.indexOf(down) : -1;
  const seq = index >= 0 ? trusted.slice(index) : [];
  const captured = seq.find(e => e.type === 'gotpointercapture' && e.pointerId === down.pointerId);
  const move = seq.find(e => e.type === 'pointermove' && e.testid === id && e.pointerId === down.pointerId);
  const up = seq.find(e => e.type === 'pointerup' && e.testid === id && e.pointerId === down.pointerId);
  const lost = seq.find(e => e.type === 'lostpointercapture' && e.pointerId === down.pointerId);
  assert.ok(down && captured && move && up && lost, host + ' native trusted pointer/capture lifecycle is present');
  await capture(page, id, host + '-equivalent-gravity-edited');

  report.nativeEvents[host] = trusted;
  report.runs[host] = {
    status: 'PASS_SCOPED_NATIVE_PHYSICS',
    host, modelId, presetId,
    nativeEdit: 'painted qE/m vector endpoint (0,0.98) to (0,0.97); schema-sized 0.1 m/s² edit',
    before: { frame: before, oracle: b, camera: view, canvas: rect, clientPoint: source, readoutText: copyBefore },
    hit, after: { frame: after, oracle: expected, camera: await readView(page, id), slider, magnitudeText, lowText, copyChecks },
    nativeCapture: { pointerId: down.pointerId, down, captured, move, up, lost }
  };
  return { after, copyChecks };
}
async function runHost(browser, site, host, html) {
  const run = await openRun(browser, site, host, html);
  try { return await inspectEdit(run); }
  finally { await run.context.close(); }
}
async function main() {
  pinSources();
  assert.ok(fs.existsSync(path.join(dist, 'index.html')), 'approved Web dist is required; this script does not dispatch Actions');
  fs.mkdirSync(out, { recursive: true });
  fs.mkdirSync(exportDir, { recursive: true });
  let html = null;
  if (doOffline) {
    html = path.join(exportDir, presetId + '.html');
    report.exports[presetId] = await exportFixture(html);
  }
  const site = doWeb ? await startDistServer() : null;
  const browser = await launchBrowser();
  try {
    const results = {};
    if (doWeb) { report.testedHosts.push('web'); results.web = await runHost(browser, site, 'web', html); }
    if (doOffline) { report.testedHosts.push('offline-file'); results.offline = await runHost(browser, site, 'offline', html); }
    if (results.web && results.offline) {
      const keys = ['eqFieldAccelX','eqFieldAccelY','gEffX','gEffY','gEffMag','eqX','eqY','eqThetaDeg',
        'eqLowestAngleDeg','eqOmega','eqThetaDDot','rodForceN','eqTotalEnergy'];
      for (const key of keys) near(results.web.after[key], results.offline.after[key], 'Web/file parity ' + key, 1e-9);
      report.parity[presetId] = { editedStateParity: true, matchedKeys: keys };
    }
    assert.deepEqual(report.errors, []);
    assert.deepEqual(report.externalRequests, []);
    assert.deepEqual(report.failedResponses, []);
    const copyOK = Object.values(report.runs).every(r =>
      r.after.copyChecks.zeroBranchVisibleBeforeEdit &&
      r.after.copyChecks.nonzeroBranchVisibleAfterEdit &&
      !r.after.copyChecks.staleZeroBranchStillVisibleAfterEdit);
    report.status = copyOK ? 'PASS_SCOPED' : 'HOLD_STATE_DEPENDENT_COPY';
    report.reviewNotes = copyOK
      ? 'Real native edit, independent scalar mechanics, formula/readout sync, and both state-dependent explanation branches passed.'
      : 'Native input and physics gates ran, but at least one visible explanation does not follow zero versus nonzero resultant. This is HOLD, not acceptance.';
    if (!copyOK) process.exitCode = 1;
  } finally {
    fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
    await browser.close();
    if (site) await new Promise(resolve => site.server.close(resolve));
  }
}
main().catch(error => {
  report.status = 'FAIL';
  report.error = String(error.stack || error);
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
  console.error(error);
  process.exitCode = 1;
});
