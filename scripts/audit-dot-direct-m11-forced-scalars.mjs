import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer, selectPreset as selectWebPreset } from './visual-audit.mjs';

// M11-only delta audit: the previous M11 stock runner edits driveOmega in a
// finite forced preset and driveAccelAmp in the undamped singular preset, but
// has no actual forced-mode edits for gravityG, massM, or dampingGamma.  The
// already-proven geometry, motion, capture, view, and layer cases are reused.
const PRODUCT_BASE = '99c140c82b6f5bf4cd9f770432442dcaee098a1a';
const MODEL = 'mech-shm-resonance';
const PRESET = 'forced-resonance-peak';
const WEB_CANVAS = 'simulation-canvas';
const FILE_CANVAS = 'sf-canvas';
const FRAME = 'shmRendered';
const VIEW = 'pendulumFraming';
const WIDTH = 1440;
const HEIGHT = 900;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.resolve(ROOT, 'artifacts/dot-direct-m11-forced-scalars');
const STOCK = Object.freeze({
  mode: 'forced-resonance', lengthL: 1, gravityG: 9.8, massM: 1,
  initialAngleDeg: 2, dampingGamma: 0.45, driveAccelAmp: 0.8, driveOmega: 3.065
});
const SCALAR_DELTAS = Object.freeze([
  { key: 'gravityG', value: 10.2, min: 1.6, max: 20, step: 0.2, unit: 'm/s²' },
  { key: 'massM', value: 1.5, min: 0.5, max: 5, step: 0.5, unit: 'kg' },
  { key: 'dampingGamma', value: 0.5, min: 0, max: 1.2, step: 0.05, unit: 's⁻¹' }
]);
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
function sourceRevision() {
  for (const value of [process.env.GITHUB_SHA, process.env.PHYSFORGE_AUDIT_SOURCE_SHA]) {
    if (value && /^[0-9a-f]{40}$/i.test(value.trim())) return value.trim();
  }
  try { return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim(); }
  catch { return 'UNKNOWN'; }
}
function close(label, actual, expected, tolerance = 2e-8) {
  assert.ok(Number.isFinite(Number(actual)), label + ' is non-finite: ' + String(actual));
  assert.ok(Math.abs(Number(actual) - expected) <= tolerance * Math.max(1, Math.abs(expected)),
    label + ' expected ' + expected + ' ± relative ' + tolerance + ', got ' + actual);
}
function canvasSelector(offline) {
  return '[data-testid="' + (offline ? FILE_CANVAS : WEB_CANVAS) + '"]';
}
async function readFrame(page, offline) {
  return page.locator(canvasSelector(offline)).evaluate((canvas, names) => {
    const parse = value => { try { return value ? JSON.parse(value) : null; } catch { return null; } };
    const rect = canvas.getBoundingClientRect();
    return {
      rendered: parse(canvas.dataset[names.frame]),
      viewport: parse(canvas.dataset[names.view]),
      rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height }
    };
  }, { frame: FRAME, view: VIEW });
}
async function waitFrame(page, offline, expected) {
  await page.waitForFunction(({ selector, frameName, expected }) => {
    const canvas = document.querySelector(selector);
    let frame;
    try { frame = JSON.parse(canvas?.dataset[frameName] || 'null'); } catch {}
    return frame && frame.t === 0 && frame.mode === expected.mode &&
      Object.entries(expected).every(([key, value]) =>
        typeof value === 'string' ? frame[key] === value :
          Number.isFinite(Number(frame[key])) && Math.abs(Number(frame[key]) - value) < 1e-8);
  }, { selector: canvasSelector(offline), frameName: FRAME, expected }, { timeout: 15000 });
}
async function selectStock(page, offline) {
  if (offline) {
    const item = page.locator('[data-testid="sf-preset-list"] [data-preset-id="' + PRESET + '"]');
    assert.equal(await item.count(), 1, 'file export lacks the exact forced-resonance-peak stock selector');
    await item.click();
  } else {
    const selector = page.getByTestId('preset-select');
    assert.equal(await selector.count(), 1, 'web M11 stock preset selector missing');
    await selectWebPreset(page, PRESET, true);
  }
  await waitFrame(page, offline, STOCK);
}
function assertStock(frame, label) {
  assert.ok(frame, label + ' missing model-owned M11 frame');
  for (const [key, expected] of Object.entries(STOCK)) {
    if (typeof expected === 'string') assert.equal(frame[key], expected, label + ' stock ' + key);
    else close(label + ' stock ' + key, frame[key], expected);
  }
  close(label + ' stock initial time', frame.t, 0, 1e-12);
}
function independentOracle(frame, params, label) {
  // Independent classroom formulas (not imports from the simulation engine).
  const theta = params.initialAngleDeg * Math.PI / 180;
  const w0 = Math.sqrt(params.gravityG / params.lengthL);
  const potential = params.massM * params.gravityG * params.lengthL * (1 - Math.cos(theta));
  const responseDenominator = Math.hypot(
    params.gravityG / params.lengthL - params.driveOmega * params.driveOmega,
    2 * params.dampingGamma * params.driveOmega
  );
  assert.ok(responseDenominator > 0 && Number.isFinite(responseDenominator), label + ' invalid finite forced-response denominator');
  const amplitude = Math.abs(params.driveAccelAmp) / responseDenominator;

  close(label + ' physical time remains at initial state', frame.t, 0, 1e-12);
  close(label + ' unchanged initial angle', frame.thetaDeg, params.initialAngleDeg, 1e-9);
  close(label + ' initial angular speed', frame.omega, 0, 1e-12);
  close(label + ' natural angular frequency sqrt(g/L)', frame.w0, w0);
  close(label + ' initial gravitational potential m g L (1-cos(theta))', frame.potentialEnergy, potential);
  close(label + ' initial mechanical energy', frame.mechanicalEnergy, potential);
  close(label + ' initial kinetic energy', frame.kineticEnergy, 0, 1e-12);
  close(label + ' initial tension m g cos(theta)', frame.tensionN,
    params.massM * params.gravityG * Math.cos(theta));
  assert.equal(frame.linearResponseDefined, 1, label + ' finite damped response must be defined');
  close(label + ' independent forced linear particular amplitude', frame.linearResponseAmplitude, amplitude);
  return { w0, potential, tensionN: params.massM * params.gravityG * Math.cos(theta),
    linearResponseAmplitude: amplitude, denominator: responseDenominator };
}
function watchPage(page, transport, origin, errors) {
  page.on('pageerror', error => errors.push('pageerror: ' + error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push('console: ' + message.text()); });
  page.on('request', request => {
    if (!/^https?:/i.test(request.url())) return;
    if (transport === 'file') errors.push('unexpected HTTP(S) from disconnected file: ' + request.url());
    else if (new URL(request.url()).origin !== origin) errors.push('unexpected external web request: ' + request.url());
  });
}
async function capture(page, transport, key, phase, report) {
  const bytes = await page.screenshot({ animations: 'disabled' });
  const name = transport + '/' + key + '-' + phase + '.png';
  const destination = path.join(OUT, name);
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.writeFileSync(destination, bytes);
  const entry = { file: path.relative(ROOT, destination), sha256: hash(bytes), bytes: bytes.length };
  report.images.push(entry);
  return entry;
}
async function openScalarGroup(page, offline, report, key) {
  const query = '[data-testid="direct-scalar-pendulum-dynamic-inputs"]';
  const candidates = await page.locator(query).evaluateAll((elements, isOffline) => elements.map((element, index) => {
    const rect = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    const x = rect.left + rect.width / 2, y = rect.top + rect.height / 2;
    const hit = rect.width > 0 && rect.height > 0 ? document.elementFromPoint(x, y) : null;
    const canvas = document.querySelector(isOffline ? '[data-testid="sf-canvas"]' : '[data-testid="simulation-canvas"]');
    const cr = canvas?.getBoundingClientRect();
    return {
      index, text: (element.textContent || '').trim(), ariaExpanded: element.getAttribute('aria-expanded'),
      rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
      visibleStyle: { display: style.display, visibility: style.visibility, pointerEvents: style.pointerEvents },
      centerHit: hit ? { tag: hit.tagName, testId: hit.getAttribute('data-testid') } : null,
      centerHitInTrigger: Boolean(hit && element.contains(hit)),
      canvasRect: cr ? { x: cr.x, y: cr.y, width: cr.width, height: cr.height } : null,
      canvasViewport: (() => { try { return JSON.parse(canvas?.dataset.pendulumFraming || 'null'); } catch { return null; } })()
    };
  }), offline);
  const trigger = page.locator(query + ':visible');
  assert.equal(await trigger.count(), 1, key + ' requires exactly one visible object-local M11 scalar group: ' +
    JSON.stringify(candidates));
  const evidence = candidates.find(candidate => candidate.index === 0);
  assert.ok(evidence && evidence.rect.width > 0 && evidence.rect.height > 0,
    key + ' scalar trigger has no measurable hit rectangle');
  assert.equal(evidence.centerHitInTrigger, true, key + ' scalar trigger center is occluded or misses its actual button: ' +
    JSON.stringify(evidence));
  report.trigger = evidence;
  if (await trigger.getAttribute('aria-expanded') !== 'true') await trigger.click();
  for (const scalar of ['gravityG', 'massM', 'dampingGamma', 'driveAccelAmp', 'driveOmega']) {
    assert.equal(await page.getByTestId('direct-scalar-value-' + scalar).count(), 1,
      key + ' forced-resonance group missing applicable input ' + scalar);
  }
  return trigger;
}
function assertSchema(actual, scalar, label) {
  for (const field of ['min', 'max', 'step']) {
    close(label + ' declared ' + field, Number(actual[field]), scalar[field], 1e-12);
  }
  assert.equal(actual.valid, true, label + ' value fails the actual native HTML input schema');
}
async function runCase(page, offline, transport, scalar, errors, report) {
  const key = scalar.key;
  const result = {
    id: MODEL + '/' + PRESET + '/' + key + '/' + transport,
    status: 'HOLD',
    reused: [
      'M11 stock geometry, animation, direct drag, reset and dynamic physics: R89/R71; not rerun',
      'M11 native touch capture and post-release viewport/locus: R141/R160/R164; not rerun',
      'M11 layer cancellation and 5-stock view/layout checks: R109/R119/R99/R134; not rerun'
    ]
  };
  try {
    await selectStock(page, offline);
    const before = (await readFrame(page, offline)).rendered;
    assertStock(before, result.id + ' actual selected stock');
    const stockParams = { ...STOCK };
    result.stockOracle = independentOracle(before, stockParams, result.id + ' stock');

    const readoutSelector = '[data-testid="' + (offline ? 'sf-shm-readouts' : 'shm-readouts') + '"]';
    const readout = page.locator(readoutSelector);
    assert.equal(await readout.count(), 1, result.id + ' actual model-owned readout missing');
    assert.ok(await readout.isVisible(), result.id + ' actual model-owned readout is hidden');
    result.stockReadout = (await readout.innerText()).trim();
    result.beforeImage = await capture(page, transport, key, 'before', report);

    const trigger = await openScalarGroup(page, offline, report, key);
    const input = page.getByTestId('direct-scalar-value-' + key);
    assert.equal(await input.count(), 1, result.id + ' missing selected native scalar input');
    const inputMeta = await input.evaluate(element => ({
      value: element.value, min: element.min, max: element.max, step: element.step,
      type: element.type, required: element.required, valid: element.checkValidity(),
      fieldText: element.parentElement?.innerText?.trim() || ''
    }));
    close(result.id + ' input starts at stock value', Number(inputMeta.value), stockParams[key]);
    assertSchema(inputMeta, scalar, result.id);
    result.inputBefore = inputMeta;
    result.groupExpanded = await trigger.getAttribute('aria-expanded');
    assert.equal(result.groupExpanded, 'true', result.id + ' group did not open through a real UI click');
    result.openImage = await capture(page, transport, key, 'group-open', report);

    await input.fill(String(scalar.value));
    const editedMeta = await input.evaluate(element => ({
      value: element.value, min: element.min, max: element.max, step: element.step,
      valid: element.checkValidity(), fieldText: element.parentElement?.innerText?.trim() || ''
    }));
    assertSchema(editedMeta, scalar, result.id + ' edited field');
    const apply = input.locator('xpath=..').getByRole('button', { name: '应用' });
    assert.equal(await apply.count(), 1, result.id + ' lacks the actual Apply control');
    await apply.click();

    const expected = { ...stockParams, [key]: scalar.value };
    await waitFrame(page, offline, expected);
    const after = (await readFrame(page, offline)).rendered;
    assert.equal(after.mode, STOCK.mode, result.id + ' mode changed unexpectedly');
    close(result.id + ' stays at t=0 after scalar commit', after.t, 0, 1e-12);
    for (const [param, value] of Object.entries(expected)) {
      if (typeof value === 'number') close(result.id + ' exact model parameter ' + param, after[param], value, 1e-10);
      else assert.equal(after[param], value, result.id + ' exact model parameter ' + param);
    }
    result.changedOracle = independentOracle(after, expected, result.id + ' after native ' + key + ' edit');
    if (key === 'massM') {
      close(result.id + ' mass must not alter the normalized angular response', after.linearResponseAmplitude,
        result.stockOracle.linearResponseAmplitude);
      close(result.id + ' mass must linearly scale gravitational energy',
        after.mechanicalEnergy / before.mechanicalEnergy, scalar.value / stockParams.massM, 2e-8);
    } else if (key === 'gravityG') {
      assert.notEqual(after.w0, before.w0, result.id + ' gravity edit did not affect natural frequency');
      assert.notEqual(after.linearResponseAmplitude, before.linearResponseAmplitude,
        result.id + ' gravity edit did not affect forced response');
    } else {
      close(result.id + ' damping edit must not alter natural frequency', after.w0, before.w0);
      assert.notEqual(after.linearResponseAmplitude, before.linearResponseAmplitude,
        result.id + ' damping edit did not affect forced response');
    }
    result.readoutAfter = (await readout.innerText()).trim();
    assert.ok(result.readoutAfter.length > 0, result.id + ' readout became empty after edit');
    assert.equal(await trigger.getAttribute('aria-expanded'), 'false',
      result.id + ' object-local editor should close on commit');
    result.afterImage = await capture(page, transport, key, 'after', report);
    result.status = 'PASS';
  } catch (error) {
    result.error = String(error?.stack || error);
    try { result.failureImage = await capture(page, transport, key, 'HOLD', report); } catch {}
  } finally {
    result.browserErrors = errors;
    report.rows.push(result);
  }
}
async function openWeb(browser, origin) {
  const context = await browser.newContext({
    viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1,
    locale: 'zh-CN', serviceWorkers: 'block'
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const errors = [];
  watchPage(page, 'web', origin, errors);
  const url = new URL('/PhysForge/', origin);
  url.searchParams.set('model', MODEL);
  await page.goto(url.toString(), { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(model =>
    document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === model,
    MODEL, { timeout: 20000 });
  return { context, page, errors };
}
async function openOffline(browser, file) {
  const context = await browser.newContext({
    viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1,
    locale: 'zh-CN', serviceWorkers: 'block', offline: true
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const errors = [];
  watchPage(page, 'file', null, errors);
  await page.goto(pathToFileURL(file).href, { waitUntil: 'domcontentloaded' });
  await page.getByTestId('singlefile-shell').waitFor({ state: 'visible', timeout: 20000 });
  await page.getByTestId(FILE_CANVAS).waitFor({ state: 'visible', timeout: 15000 });
  return { context, page, errors };
}
function exportStandalone(report) {
  const file = path.join(OUT, 'm11-forced-resonance-peak.html');
  const stdout = execFileSync(process.execPath, [
    path.resolve(ROOT, 'apps/singlefile-exporter/export.mjs'),
    '--model', MODEL, '--preset', PRESET, '--out', file
  ], { cwd: ROOT, encoding: 'utf8', timeout: 240000, maxBuffer: 12 * 1024 * 1024 });
  assert.ok(fs.existsSync(file), 'standalone exporter did not create M11 forced-resonance HTML');
  const bytes = fs.readFileSync(file);
  report.fileExport = { file: path.relative(ROOT, file), bytes: bytes.length,
    sha256: hash(bytes), stdout: stdout.trim().slice(-1200) };
  return file;
}
async function runHost(browser, transport, origin, file, scalar, report) {
  const opened = transport === 'web' ? await openWeb(browser, origin) : await openOffline(browser, file);
  try {
    await runCase(opened.page, transport === 'file', transport, scalar, opened.errors, report);
    assert.deepEqual(opened.errors, [], transport + ' M11 page errors or forbidden network requests');
    const last = report.rows.at(-1);
    last.browserErrors = [...opened.errors];
  } finally {
    await opened.context.close();
  }
}
async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const report = {
    mission: 'M11 forced-resonance mode-only missing scalar-role delta; not a full-model signoff',
    sourceBase: PRODUCT_BASE,
    sourceRevision: sourceRevision(),
    exactProductBaseR171: PRODUCT_BASE,
    freshScope: SCALAR_DELTAS.map(item => ({
      preset: PRESET, mode: STOCK.mode, key: item.key, value: item.value, unit: item.unit,
      independentReadbacks: ['sqrt(g/L)', 'm g L (1-cos(theta))', 'm g cos(theta)',
        'F0/sqrt((g/L-wd^2)^2+(2 gamma wd)^2)']
    })),
    reusedReceipts: [
      { runs: [48030866641, 48035950820], scope: 'six M11 stock/geometry/dynamics direct-input baseline and scalar edits driveOmega/driveAccelAmp' },
      { runs: [48041942376], scope: 'alternate-stock layer/POE/control view checks' },
      { runs: [48044117501, 48048411519, 48050715141], scope: 'hidden-layer, no-move cancellation, and forced-resonance native touch' },
      { runs: [48058842119, 48061028197], scope: 'four file and four remaining web native pose/capture/locus; no replay' },
      { runs: [48039472226, 48041942376], scope: 'large-angle presentation/standalone view plus alternate-stock view matrix and SHA-verified originals' }
    ],
    notRun: [
      'No bob geometry edits, motion, playback, reset, camera gesture, touch, layer toggle, view matrix, or strict A–G replay.',
      'No non-stock custom M11 states or unavailable hardware/projector/browser combinations.',
      'These scalar-only rows cannot close full M11/model acceptance by themselves.'
    ],
    viewport: { width: WIDTH, height: HEIGHT, deviceScaleFactor: 1 },
    rows: [], images: [], startedAt: new Date().toISOString()
  };
  let browser, serverInfo, standalone;
  try {
    browser = await launchBrowser();
    serverInfo = await startDistServer();
    report.webOrigin = serverInfo.origin;
    standalone = exportStandalone(report);
    for (const scalar of SCALAR_DELTAS) {
      await runHost(browser, 'web', serverInfo.origin, null, scalar, report);
      await runHost(browser, 'file', null, standalone, scalar, report);
    }
  } finally {
    if (browser) await browser.close();
    if (serverInfo) await new Promise((resolve, reject) =>
      serverInfo.server.close(error => error ? reject(error) : resolve()));
    report.finishedAt = new Date().toISOString();
    fs.writeFileSync(path.join(OUT, 'summary.json'), JSON.stringify(report, null, 2));
  }
  console.log(JSON.stringify(report, null, 2));
  const holds = report.rows.filter(row => row.status !== 'PASS');
  assert.equal(holds.length, 0, 'M11 forced-mode scalar delta has ' + holds.length + ' HOLD row(s)');
  console.log('DOT_DIRECT_M11_FORCED_SCALARS: PASS (' + report.rows.length + '/' + report.rows.length + ')');
}
if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  main().catch(error => {
    console.error(error);
    process.exitCode = 1;
  });
}
