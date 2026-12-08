import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

// M01 only, exact classroom brake-safe-margin stock.
// The audit checks the existing initial-condition lock after a real step/pause;
// it does not alter product files or replay the model's previously verified run.
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.resolve(ROOT, 'artifacts/dot-direct-m01-paused-guard');
const MODEL = 'mech-kinematics-chase';
const PRESET = 'brake-safe-margin';
const SOURCE_BASE = 'a649785af98b3403a051def9f9fc07d0a6ba870e';
const hash = bytes => createHash('sha256').update(bytes).digest('hex');

function revision() {
  for (const value of [process.env.GITHUB_SHA, process.env.PF_DIRECT_M01_SOURCE_SHA]) {
    if (value && /^[0-9a-f]{40}$/i.test(value.trim())) return value.trim();
  }
  try { return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim(); }
  catch { return 'UNKNOWN'; }
}
function close(label, actual, expected, tolerance = 1e-8) {
  assert.ok(Number.isFinite(actual), label + ' is not finite: ' + String(actual));
  assert.ok(Math.abs(actual - expected) <= tolerance,
    label + ' expected ' + expected + ' ± ' + tolerance + ', got ' + actual);
}
function physicsSignature(q) {
  const keys = ['t','xA','vA','aACurrent','aLockedZero','xB','vB','aBCurrent','bLockedZero',
    'deltaX','minGap','events','firstMeetingTime','equalVelocityTime'];
  const out = {};
  for (const key of keys) if (Object.hasOwn(q, key)) out[key] = q[key];
  return out;
}
async function readRendered(page, canvasId) {
  return page.getByTestId(canvasId).evaluate(el => ({
    rendered: el.dataset.chaseRendered ? JSON.parse(el.dataset.chaseRendered) : null,
    viewport: el.dataset.chaseViewport ? JSON.parse(el.dataset.chaseViewport) : null,
    rect: el.getBoundingClientRect().toJSON()
  }));
}
async function waitRendered(page, canvasId, predicate) {
  await page.waitForFunction(({ id, code }) => {
    const e = document.querySelector('[data-testid="' + id + '"]');
    if (!e?.dataset.chaseRendered) return false;
    const q = JSON.parse(e.dataset.chaseRendered);
    return code === 'ready' ? Number.isFinite(q.t) : q.t > 0;
  }, { id: canvasId, code: predicate }, { timeout: 20000 });
}
function screenshot(page, canvasId, name, report) {
  return page.getByTestId(canvasId).screenshot({ animations: 'disabled' }).then(bytes => {
    const file = name + '.png';
    fs.writeFileSync(path.join(OUT, file), bytes);
    const image = { file, sha256: hash(bytes), bytes: bytes.length };
    report.images.push(image);
    return image.sha256;
  });
}
function watchRequests(page, transport, allowedOrigin, errors) {
  page.on('pageerror', error => errors.push('pageerror: ' + error.message));
  page.on('request', request => {
    if (!/^https?:/.test(request.url())) return;
    let origin = '';
    try { origin = new URL(request.url()).origin; } catch {}
    if (transport === 'file' || origin !== allowedOrigin) errors.push('external request: ' + request.url());
  });
}
async function openWeb(browser, origin, errors) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, locale: 'zh-CN',
    serviceWorkers: 'block'
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  watchRequests(page, 'web', origin, errors);
  await page.goto(origin + '/PhysForge/?model=' + encodeURIComponent(MODEL), { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(id =>
    document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === id, MODEL, { timeout: 20000 });
  await page.getByTestId('preset-select').selectOption(PRESET);
  return { context, page };
}
function exportStandalone(report) {
  const output = path.join(OUT, 'standalone-m01-brake-safe-margin.html');
  try {
    const stdout = execFileSync(process.execPath, [
      path.resolve(ROOT, 'apps/singlefile-exporter/export.mjs'),
      '--model', MODEL, '--preset', PRESET, '--out', output
    ], { cwd: ROOT, encoding: 'utf8', timeout: 240000, maxBuffer: 8 * 1024 * 1024 });
    assert.ok(fs.existsSync(output), 'single-file exporter produced no HTML');
    const bytes = fs.readFileSync(output);
    report.fileExport = { model: MODEL, preset: PRESET, path: path.relative(ROOT, output),
      bytes: bytes.length, sha256: hash(bytes), stdout: stdout.trim().slice(-1200), status: 'BUILT' };
    return pathToFileURL(output).href;
  } catch (error) {
    report.fileExport = { model: MODEL, preset: PRESET, path: path.relative(ROOT, output),
      status: 'BUILD_HOLD', error: String(error?.stderr || error?.stack || error).slice(0, 4000) };
    return null;
  }
}
async function openFile(browser, fileUrl, errors) {
  if (!fileUrl) return null;
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, locale: 'zh-CN',
    serviceWorkers: 'block', offline: true
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  watchRequests(page, 'file', null, errors);
  await page.goto(fileUrl, { waitUntil: 'domcontentloaded' });
  await page.getByTestId('singlefile-shell').waitFor({ state: 'visible' });
  await page.getByTestId('sf-canvas').waitFor({ state: 'visible' });
  return { context, page };
}
async function checkStock(page, transport, canvasId) {
  const sliders = transport === 'web' ? 'param-slider-' : 'sf-param-';
  await waitRendered(page, canvasId, 'ready');
  if(transport==='web'){
    const more=page.getByTestId('right-control-panel').locator('summary').filter({hasText:'更多参数与图层'});
    if(await more.count()===1&&await more.locator('xpath=..').getAttribute('open')===null)await more.click();
  }
  const values = {};
  for (const [key, expected] of Object.entries({
    vA0: 20, aA: -4, reactionTime: 0.4, xB0: 42, vB0: 6, aB: 0
  })) {
    const input = page.getByTestId(sliders + key);
    await input.waitFor({ state: 'visible' });
    const actual = Number(await input.inputValue());
    close('authored brake-safe-margin ' + key, actual, expected, 1e-6);
    values[key] = actual;
  }
  const initial = await readRendered(page, canvasId);
  assert.ok(initial.rendered, 'missing M01 chase rendered-state dataset');
  close('authored M01 initial time', initial.rendered.t, 0, 1e-9);
  return { initial, values };
}
async function advanceAndPause(page, transport, canvasId) {
  const playId = transport === 'web' ? 'btn-play-pause' : 'sf-play-pause';
  const control = page.getByTestId(playId).first();
  await control.waitFor({ state: 'visible' });
  const initial = await readRendered(page, canvasId);
  await control.click();
  try {
    await page.waitForFunction(id => {
      const e = document.querySelector('[data-testid="' + id + '"]');
      const q = e?.dataset.chaseRendered ? JSON.parse(e.dataset.chaseRendered) : null;
      return q && Number.isFinite(q.t) && q.t > 0;
    }, canvasId, { timeout: 8000 });
  } finally {
    await control.click();
  }
  await page.waitForTimeout(100);
  const paused = await readRendered(page, canvasId);
  await page.waitForTimeout(100);
  const stable = await readRendered(page, canvasId);
  assert.ok(paused.rendered.t > 0, 'actual Play did not advance M01 beyond initial state');
  close('M01 paused time remains stable', stable.rendered.t, paused.rendered.t, 0);
  assert.notEqual(paused.rendered.t, initial.rendered.t, 'M01 time did not advance');
  return paused;
}
async function attemptInitialEditAfterPause(page, transport, canvasId, row, report, initialPoint) {
  const baseline = 20, attempted = 21;
  const sliders = transport === 'web' ? 'param-slider-' : 'sf-param-';
  const parameter = page.getByTestId(sliders + 'vA0');
  const before = await readRendered(page, canvasId);
  assert.ok(before.rendered.t > 0, 'guard attempt must occur at a paused non-zero model time');
  const group = page.getByTestId('direct-scalar-chase-a-initial-inputs');
  if(!await group.isVisible()){
    const target=await page.evaluate(pt=>document.elementFromPoint(pt.x,pt.y)?.dataset.testid||null,initialPoint);
    assert.equal(target,canvasId,'after actual pause the former initial-only trigger point is exposed as canvas');
    const edit=page.getByTestId('direct-scalar-value-vA0');assert.equal(await edit.isVisible(),false,'nonzero paused state does not expose the initial-only editor');
    await page.mouse.click(initialPoint.x,initialPoint.y);
    const after=await readRendered(page,canvasId),value=await parameter.inputValue();
    assert.deepEqual(physicsSignature(after.rendered),physicsSignature(before.rendered),'native tap at hidden initial-only trigger cannot alter paused state');
    assert.equal(Number(value),baseline);
    assert.equal(await group.isVisible(),false);assert.equal(await edit.isVisible(),false);
    row.attempt={field:'vA0',baseline,appliedParameter:Number(value),hiddenAfterTimeAdvance:true,oldTriggerPoint:initialPoint,actualCanvasTarget:target,physicsPreserved:true};
    return;
  }
  const field = page.getByTestId('direct-scalar-value-vA0');
  await field.waitFor({ state: 'visible', timeout: 5000 });
  assert.equal(await field.inputValue(), String(baseline), 'local group did not start from the authored vA0');
  const shape = await field.evaluate(el => ({
    tag: el.tagName, type: el.type, min: el.min, max: el.max, step: el.step,
    valid: el.checkValidity(), testId: el.getAttribute('data-testid')
  }));
  assert.equal(shape.tag, 'INPUT');
  assert.equal(shape.type, 'number');
  assert.equal(shape.valid, true);
  assert.equal(Number(shape.min), 0);
  assert.equal(Number(shape.max), 35);
  assert.equal(Number(shape.step), 1);

  await page.evaluate(() => {
    window.__m01Keys = [];
    document.addEventListener('keydown', event => {
      const target = event.target;
      window.__m01Keys.push({ key: event.key, trusted: event.isTrusted,
        testId: target?.getAttribute?.('data-testid') || null });
    }, true);
  });
  await field.click();
  await field.press('Control+A');
  await page.keyboard.type(String(attempted));
  assert.equal(await field.inputValue(), String(attempted), 'native direct-group input did not accept the valid typed value');
  const form = field.locator('xpath=ancestor::form');
  const submit = form.locator('button[type="submit"]');
  await submit.waitFor({ state: 'visible' });
  await page.keyboard.press('Tab');
  assert.equal(await submit.evaluate(el => el === document.activeElement), true,
    'Tab did not move from direct scalar input to its Apply button');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(100);

  const after = await readRendered(page, canvasId);
  close('paused non-zero frame did not move during no-op attempt', after.rendered.t, before.rendered.t, 0);
  close('paused A initial velocity remains locked', Number(await parameter.inputValue()), baseline, 1e-6);
  assert.deepEqual(physicsSignature(after.rendered), physicsSignature(before.rendered),
    'M01 physical state changed after the disallowed paused initial-condition edit');
  const actualCanvas = await screenshot(page, canvasId, 'm01-' + transport + '-paused-after-rejected-edit', report);
  assert.equal(actualCanvas, row.pausedImage,
    'M01 canvas changed even though the non-zero-time initial-condition edit should be a no-op');
  const keyboard = await page.evaluate(() => window.__m01Keys || []);
  assert.ok(keyboard.some(e => e.key === 'Control' && e.trusted) || keyboard.some(e => e.key === 'a' && e.trusted),
    'no trusted select-all keyboard input recorded');
  assert.ok(keyboard.some(e => e.key === 'Tab' && e.trusted), 'no trusted Tab recorded');
  assert.ok(keyboard.some(e => e.key === 'Enter' && e.trusted), 'no trusted Enter recorded');
  row.rejectedEdit = {
    field: 'vA0', baseline, attempted, appliedParameter: Number(await parameter.inputValue()),
    pausedPhysicsBefore: physicsSignature(before.rendered), pausedPhysicsAfter: physicsSignature(after.rendered),
    trustedKeys: keyboard, canvasSha256Unchanged: actualCanvas
  };
}
async function runTransport(browser, transport, origin, fileUrl, report) {
  const errors = [];
  const row = { model: MODEL, preset: PRESET, transport, status: 'HOLD' };
  let context = null;
  try {
    const session = transport === 'web'
      ? await openWeb(browser, origin, errors)
      : await openFile(browser, fileUrl, errors);
    assert.ok(session, transport + ' file fixture unavailable');
    context = session.context;
    const page = session.page;
    const canvasId = transport === 'web' ? 'simulation-canvas' : 'sf-canvas';
    const stock = await checkStock(page, transport, canvasId);
    row.stock = stock.values;
    row.initialPhysics = physicsSignature(stock.initial.rendered);
    row.stockImage = await screenshot(page, canvasId, 'm01-' + transport + '-initial-stock', report);
    const loc=page.getByTestId('direct-scalar-chase-a-initial-inputs');
    await loc.waitFor({state:'visible'});
    const initialPoint=await loc.evaluate(el=>{const b=el.getBoundingClientRect();return {x:Math.round(b.x+b.width/2),y:Math.round(b.y+b.height/2)};});
    assert.equal(await page.evaluate(pt=>document.elementFromPoint(pt.x,pt.y)?.closest('button')?.dataset.testid,initialPoint),'direct-scalar-chase-a-initial-inputs');
    const paused = await advanceAndPause(page, transport, canvasId);
    row.pausedTime = paused.rendered.t;
    row.pausedPhysics = physicsSignature(paused.rendered);
    row.pausedImage = await screenshot(page, canvasId, 'm01-' + transport + '-paused-nonzero', report);
    await attemptInitialEditAfterPause(page, transport, canvasId, row, report, initialPoint);
    assert.deepEqual(errors, [], transport + ' raised a page error or requested a network resource outside its allowed origin');
    row.errors = errors;
    row.status = 'PASS_SCOPED_M01_' + transport.toUpperCase() + '_PAUSED_INITIAL_GUARD';
  } catch (error) {
    row.error = String(error?.stack || error);
    row.errors = errors;
  } finally {
    report.rows.push(row);
    if (context) await context.close();
  }
}
let server = null, browser = null;
const report = {
  scope: 'M01 mech-kinematics-chase only; brake-safe-margin stock; real Play/Pause followed by a valid native vA0 edit attempt at paused t>0',
  sourceBase: SOURCE_BASE, sourceRevision: revision(), createdAt: new Date().toISOString(),
  safetyExclusions: [
    'Only the ordinary one-dimensional classroom chase/braking stock is selected.',
    'No other model, excluded safety scenario, hardware/road advice, user device, deployment or GitHub Actions is used.'
  ],
  gate: 'At t=0, initial conditions may be edited. At paused non-zero t, direct initial-condition controls must not commit; native input and model/rendered state remain unchanged.',
  fileExport: null, rows: [], images: [], overall: 'HOLD'
};
try {
  fs.mkdirSync(OUT, { recursive: true });
  server = await startDistServer();
  browser = await launchBrowser();
  const fileUrl = exportStandalone(report);
  await runTransport(browser, 'web', server.origin, fileUrl, report);
  await runTransport(browser, 'file', server.origin, fileUrl, report);
  report.overall = report.fileExport?.status === 'BUILT' && report.rows.length === 2 &&
    report.rows.every(row => row.status.startsWith('PASS_SCOPED_M01_'))
    ? 'PASS_SCOPED_M01_PAUSED_INITIAL_GUARD_WEB_AND_FILE' : 'HOLD';
} catch (error) {
  report.error = String(error?.stack || error);
  report.overall = 'HOLD';
} finally {
  if (browser) await browser.close();
  if (server?.server) await new Promise(resolve => server.server.close(resolve));
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  if (report.overall === 'HOLD') process.exitCode = 1;
}
