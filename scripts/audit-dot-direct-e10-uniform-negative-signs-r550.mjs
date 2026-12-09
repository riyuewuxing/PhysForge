#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer, selectPreset } from './visual-audit.mjs';

const BASE = '1943681dbb32c5f23c3408ec5fe677b7db8ca896';
const SOURCE = process.env.GITHUB_SHA || execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const MODEL = 'em-3d-magnetic-fields';
const webOnly=process.env.PF_E10_NEGATIVE_WEB_ONLY==='1', hostSet=webOnly?['web']:['web','file'];
const OUT = path.resolve(webOnly?'artifacts/dot-direct-e10-uniform-negative-web':'artifacts/dot-direct-e10-uniform-negative-signs');
const SHA = bytes => createHash('sha256').update(bytes).digest('hex');
const specs = [
  {
    preset: 'uniform-negative-charge',
    qOverM: -4,
    uniformBz: 4,
    editedKey: 'qOverM',
    editedValue: -3.8,
    editStep: 0.2,
    fieldId: 'qOverM',
    short: 'negative-charge'
  },
  {
    preset: 'uniform-negative-field',
    qOverM: 4,
    uniformBz: -4,
    editedKey: 'uniformBz',
    editedValue: -3.5,
    editStep: 0.5,
    fieldId: 'uniformBz',
    short: 'negative-field'
  }
];
const sourcePins = {
  'simulations/em-3d-magnetic-fields/plugin.ts': '4d62abe5f5688240508a17b34c02d1524214dc60',
  'simulations/em-3d-magnetic-fields/engine.ts': '63abd781e78423ba7d718c91cabe807105805ed5',
  'simulations/em-3d-magnetic-fields/presets.ts': '9a96f1632662e0e3310340f3448e90c4dbc53493',
  'apps/web/src/components/SimulationStage.tsx': 'b01ecda1b2867e36848d2717266c0add165ea6d2',
  'apps/singlefile-exporter/src/SingleFileApp.tsx': 'c70e31658821766ade463269eca4c23b2eec9ac4',
  'apps/singlefile-exporter/export.mjs': '0e8099e5bec793ccf75c72a2d57f983a6eec17bc',
  'apps/singlefile-exporter/package.json': 'fbd199d834391e0b58b32aa9d12ba30bb269bad9',
  'scripts/visual-audit.mjs': 'd16be8bfe52288d66dd30804c570b8ebee7d2c45',
  'package.json': '5a081f64af07ef1e07b9082db3aae743daece39e',
  'pnpm-lock.yaml': '6dddf59a57557fb66e040ae4a11099a5794f7b9b',
  'pnpm-workspace.yaml': '95979bd6743ecdc5de2dfc7b442eeb1dcf456741'
};
const report = {
  schema: 'physforge.dot-direct.e10.uniform-negative-sign-no-work.v1',
  base: BASE,
  source: SOURCE,
  model: MODEL,
  scope: 'Only the two ideal classroom uniform-field authored stocks uniform-negative-charge and uniform-negative-field. Exact Web 2D projection and disconnected file:// export; native q/m or Bz signed-slider change by one valid increment and restoration; independently verify actual rendered signed B and q/m(v×B), then two actual UI single-steps within a bounded t≤0.05 s classroom window with v·a≈0 and invariant kinetic energy. No 3D ray picking, long/optimized path, real apparatus, beam, equipment or operational application.',
  reuse: 'R506 already paired the ordinary single-loop current-reversal stock. Root owns static coil/wire cases; a separate agent owns zero/parallel scopes. This candidate does not repeat any of those cases.',
  hostPinsAtR550: {},
  offlineHtml: {},
  rows: [],
  crossHost: {},
  equivalentNegativeProduct: {},
  failures: [],
  externalRequests: [],
  failedResponses: [],
  status: 'HOLD'
};
fs.mkdirSync(OUT, { recursive: true });
assert.match(SOURCE, /^[a-f0-9]{40}$/);
assert.equal(execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(), SOURCE,
  'runner must audit the exact source checkout SHA');
for (const [file, expected] of Object.entries(sourcePins)) {
  const actual = execFileSync('git', ['rev-parse', 'HEAD:' + file], { encoding: 'utf8' }).trim();
  assert.equal(actual, expected, 'reviewed R550 source pin changed: ' + file);
  report.hostPinsAtR550[file] = actual;
}

const norm = v => Math.hypot(v.x, v.y, v.z);
const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const cross = (a, b) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
const scale = (v, k) => ({ x: v.x * k, y: v.y * k, z: v.z * k });
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
function near(actual, expected, tol, label) {
  assert.ok(Number.isFinite(actual) && Math.abs(actual - expected) <= tol,
    label + ': got ' + actual + ', expected ' + expected + ' ±' + tol);
}
function vec(x, y, z) { return { x: Number(x), y: Number(y), z: Number(z) }; }
function canvasId(host) { return host === 'file' ? 'sf-canvas' : 'simulation-canvas'; }
function inputId(host, key) { return (host === 'file' ? 'sf-param-' : 'param-slider-') + key; }
function outputPath(spec, host, suffix) {
  return path.join(OUT, host + '-' + spec.short + '-' + suffix + '.png');
}
async function capture(page, row, spec, suffix) {
  const file = outputPath(spec, row.host, suffix);
  const bytes = await page.screenshot({ path: file, animations: 'disabled' });
  row.screenshots.push({ path: path.relative(process.cwd(), file), bytes: bytes.length, sha256: SHA(bytes) });
}
async function exportFixture(spec) {
  const file = path.join(OUT, spec.preset + '.html');
  const result = spawnSync(process.execPath, [
    'apps/singlefile-exporter/export.mjs', '--model', MODEL, '--preset', spec.preset, '--out', file
  ], { encoding: 'utf8', timeout: 300000, maxBuffer: 8 * 1024 * 1024 });
  assert.ok(!result.error && result.status === 0,
    'exact classroom offline export failed for ' + spec.preset + ': ' +
    String(result.stderr || result.stdout || result.error || 'unknown').slice(-2500));
  const bytes = fs.readFileSync(file);
  report.offlineHtml[spec.preset] = {
    path: path.relative(process.cwd(), file),
    bytes: bytes.length,
    sha256: SHA(bytes),
    source: SOURCE,
    preset: spec.preset
  };
  return file;
}
async function readFrame(page, host) {
  return page.getByTestId(canvasId(host)).evaluate(canvas => {
    let rendered = null;
    try { rendered = JSON.parse(canvas.dataset.magneticRendered || 'null'); } catch {}
    return { rendered, rect: canvas.getBoundingClientRect().toJSON() };
  });
}
async function readInputs(page, host) {
  const values = {};
  for (const key of ['qOverM', 'uniformBz', 'vPerp', 'vParallel']) {
    const el = page.getByTestId(inputId(host, key));
    values[key] = await el.evaluate(input => ({
      value: input.value,
      valueAsNumber: input.valueAsNumber,
      type: input.type,
      min: input.min,
      max: input.max,
      step: input.step,
      stepMismatch: input.validity.stepMismatch,
      valid: input.checkValidity(),
      parentText: input.parentElement?.innerText || ''
    }));
  }
  return values;
}
function normalizePhysics(frame, inputs) {
  const p = frame.rendered;
  assert.ok(p, 'actual rendered magnetic field state is published');
  const nested=Boolean(p.position&&p.velocity&&p.B&&p.a);
  const position = nested ? vec(p.position.x,p.position.y,p.position.z) : vec(p.x,p.y,p.z);
  const velocity = nested ? vec(p.velocity.x,p.velocity.y,p.velocity.z) : vec(p.vx,p.vy,p.vz);
  const actualB = nested ? vec(p.B.x,p.B.y,p.B.z) : vec(p.bxT,p.byT,p.bzT);
  const actualA = nested ? vec(p.a.x,p.a.y,p.a.z) : vec(p.ax,p.ay,p.az);
  const qOverM = Number(inputs.qOverM.valueAsNumber);
  const uniformBz = Number(inputs.uniformBz.valueAsNumber);
  const expectedB = { x: 0, y: 0, z: uniformBz };
  const expectedA = scale(cross(velocity, expectedB), qOverM);
  const energyFromVelocity = 0.5 * dot(velocity, velocity);
  const magnitude = norm(expectedB);
  return {
    t: Number(p.t),
    geometryType: p.geometryType,
    position,
    velocity,
    qOverM,
    uniformBz,
    vPerp: Number(inputs.vPerp.valueAsNumber),
    vParallelInput: Number(inputs.vParallel.valueAsNumber),
    actualB,
    expectedB,
    actualA,
    expectedA,
    actualVdotA: nested ? dot(velocity,actualA) : Number(p.vDotF),
    ke: nested ? energyFromVelocity : Number(p.ke),
    energyFromVelocity,
    speed: nested ? norm(velocity) : Number(p.speed),
    measurementRepresentation:nested?'Web actual nested vectors; derived scalar work/energy/magnitude':'file actual flat renderer and native scalar metrics',
    speedFromVelocity: norm(velocity),
    actualBmagT: nested ? norm(actualB) : Number(p.bMagT),
    expectedBmagT: magnitude,
    fieldDefined: Number(p.fieldDefined),
    domainHalted: Number(p.domainHalted)
  };
}
function verifyRenderedPhysics(frame, inputs, label) {
  const p = frame.rendered;
  const s = normalizePhysics(frame, inputs);
  assert.equal(s.geometryType, 'uniform-helix', label + ' exact uniform-field mode');
  assert.equal(s.fieldDefined, 1, label + ' actual rendered field is defined');
  assert.equal(s.domainHalted, 0, label + ' ideal singularity/domain guard remains inactive');
  for (const x of [s.t, s.position.x, s.position.y, s.position.z, s.velocity.x, s.velocity.y, s.velocity.z,
    s.actualB.x, s.actualB.y, s.actualB.z, s.actualA.x, s.actualA.y, s.actualA.z,
    s.actualVdotA, s.ke, s.speed, s.actualBmagT]) assert.ok(Number.isFinite(x), label + ' finite actual rendered state');

  const bError = norm(sub(s.actualB, s.expectedB));
  const aError = norm(sub(s.actualA, s.expectedA));
  near(bError, 0, 1e-11, label + ' actual signed B equals uniform classroom Bz');
  near(aError, 0, 1e-9, label + ' actual signed acceleration equals independent q/m(v×B)');
  near(s.actualBmagT, s.expectedBmagT, 1e-11, label + ' field magnitude agrees with signed B vector');
  near(s.speed, s.speedFromVelocity, 1e-10, label + ' actual speed equals rendered velocity norm');
  near(s.ke, s.energyFromVelocity, 1e-10, label + ' actual kinetic energy equals 1/2 v² per unit mass');
  assert.ok(Math.abs(s.actualVdotA) <= 1e-10,
    label + ' actual magnetic acceleration does no work: v·a = ' + s.actualVdotA);
  assert.ok(s.qOverM * s.uniformBz < 0, label + ' signed q/m × Bz is genuinely negative');
  assert.ok(s.actualA.y > 0, label + ' signed Lorentz acceleration points toward +y for the authored v and qB signs');
  near(s.actualA.z, 0, 1e-10, label + ' field-parallel velocity contributes no magnetic acceleration');
  return s;
}
async function openParameterPanel(page, host) {
  if (host === 'file') {
    const toggle = page.getByTestId('sf-toggle-parameters');
    if (await toggle.getAttribute('aria-expanded') !== 'true') await toggle.click();
  } else {
    const panel = page.getByTestId('right-control-panel');
    if (!await panel.isVisible().catch(() => false)) {
      const menu = page.getByTestId('tools-menu');
      if (!await menu.isVisible().catch(() => false)) await page.getByTestId('btn-tools-menu').click();
      await page.getByTestId('btn-tools-parameter-panel').click();
    }
  }
}
async function preparePage(browser, site, spec, host, html) {
  const offline = host === 'file';
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
    locale: 'zh-CN',
    offline,
    serviceWorkers: 'block'
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const row = {
    host,
    preset: spec.preset,
    status: 'HOLD',
    screenshots: [],
    errors: [],
    scopes: {},
    formReadbacks: {},
    samples: []
  };
  rowHostMap(row);
  page.on('pageerror', error => row.errors.push(String(error)));
  page.on('console', message => { if (message.type() === 'error') row.errors.push(message.text()); });
  page.on('request', request => {
    const url = request.url();
    if (/^https?:/.test(url) && (offline || !url.startsWith(site.origin + '/'))) report.externalRequests.push(host + '/' + spec.preset + ': ' + url);
  });
  page.on('response', response => {
    if (response.status() >= 400) report.failedResponses.push(host + '/' + spec.preset + ': ' + response.status() + ' ' + response.url());
  });
  await page.addInitScript(() => {
    window.__e10UniformEvents = [];
    const record = (type, event) => {
      const target = event.target instanceof Element ? event.target : null;
      const button = target?.closest('button');
      window.__e10UniformEvents.push({
        type,
        trusted: event.isTrusted,
        key: event.key || null,
        value: target instanceof HTMLInputElement ? target.value : null,
        testId: target?.getAttribute('data-testid') || null,
        buttonText: button?.innerText?.trim() || null,
        buttonId:button?.getAttribute('data-testid')??null,
        buttonAria:button?.getAttribute('aria-label')??null
      });
    };
    for (const type of ['input', 'change', 'keydown', 'click']) document.addEventListener(type, event => record(type, event), true);
  });
  const filePath = html;
  if (offline) {
    await page.goto(pathToFileURL(filePath).href, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.getByTestId('singlefile-shell').waitFor({ state: 'visible' });
    assert.equal(await page.getByTestId('singlefile-shell').getAttribute('data-model-id'), MODEL);
  } else {
    await page.goto(site.origin + '/PhysForge/?model=' + MODEL, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(id => document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === id, MODEL);
    await selectPreset(page, spec.preset, true);
  }
  if (!offline) {
    const canvas = page.getByTestId('simulation-canvas');
    if (!await canvas.isVisible().catch(() => false)) {
      const button = page.getByTestId('btn-view-3d');
      if (!await button.isVisible().catch(() => false)) {
        const menu = page.getByTestId('tools-menu');
        if (!await menu.isVisible().catch(() => false)) await page.getByTestId('btn-tools-menu').click();
      }
      await button.waitFor({ state: 'visible' });
      assert.match(await button.innerText(), /切回 2D/);
      await button.click();
      if (await page.getByTestId('tools-menu').isVisible().catch(() => false)) await page.getByTestId('btn-tools-menu').click();
    }
  }
  await page.waitForFunction(id => {
    const canvas = document.querySelector('[data-testid="' + id + '"]');
    if (!canvas) return false;
    let p;
    try { p = JSON.parse(canvas.dataset.magneticRendered || 'null'); } catch { return false; }
    return p?.geometryType === 'uniform-helix' && p?.t === 0 && (p?.fieldDefined === 1 || p?.fieldDefined === true);
  }, canvasId(host), { timeout: 15000 });
  await openParameterPanel(page, host);
  if(host==='web'&&!await page.getByTestId('param-slider-vParallel').isVisible().catch(()=>false)){
    const summary=page.getByTestId('right-control-panel').locator('summary').filter({hasText:'更多参数与图层'}).first();
    await summary.waitFor({state:'visible'});
    if(!await summary.evaluate(e=>e.parentElement?.open))await summary.click();
  }
  for (const key of ['qOverM', 'uniformBz', 'vPerp', 'vParallel']) {
    await page.getByTestId(inputId(host, key)).waitFor({ state: 'visible' });
  }
  const inputs = await readInputs(page, host);
  const p = (await readFrame(page, host)).rendered;
  const physics = normalizePhysics({ rendered: p }, inputs);
  near(physics.t, 0, 1e-12, host + '/' + spec.preset + ' authored initial time');
  near(physics.position.x, 0.4, 1e-12, host + '/' + spec.preset + ' authored x₀');
  near(physics.position.y, 0, 1e-12, host + '/' + spec.preset + ' authored y₀');
  near(physics.position.z, -1.2, 1e-12, host + '/' + spec.preset + ' authored z₀');
  near(physics.velocity.x, 2.4, 1e-12, host + '/' + spec.preset + ' authored v⊥ x');
  near(physics.velocity.y, 0, 1e-12, host + '/' + spec.preset + ' authored transverse y');
  assert.ok(Number.isFinite(physics.velocity.z), host + '/' + spec.preset + ' actual rendered v∥ is finite; do not infer it from an off-grid slider thumb');
  near(physics.qOverM, spec.qOverM, 1e-12, host + '/' + spec.preset + ' authored signed q/m');
  near(physics.uniformBz, spec.uniformBz, 1e-12, host + '/' + spec.preset + ' authored signed Bz');
  near(physics.vPerp, 2.4, 1e-12, host + '/' + spec.preset + ' authored v⊥ control readback');
  assert.equal(Number(p.uniformBz), spec.uniformBz, host + '/' + spec.preset + ' exact state source Bz');
  assert.equal(Number(p.qOverM), spec.qOverM, host + '/' + spec.preset + ' exact state source q/m');
  const vp = inputs.vParallel;
  const vParallelGridHold = Number(vp.valueAsNumber) !== physics.velocity.z || vp.stepMismatch || !vp.valid;
  row.formReadbacks = inputs;
  row.ancillaryPresentationHold = vParallelGridHold ? {
    status: 'HOLD_OFF_GRID_NATIVE_VPARALLEL_READBACK',
    sourcePresetVParallel: physics.velocity.z,
    actualRange: vp,
    note: 'vParallel is not manipulated in this task. Compare actual slider value/step validity with real rendered vz; preserve the mismatch as a separate HOLD instead of inventing an aligned input value.'
  } : { status: 'PASS_NATIVE_VPARALLEL_READBACK', actualRange: vp };
  row.initial = normalizePhysics({ rendered: p }, inputs);
  row.presetParams = { qOverM: spec.qOverM, uniformBz: spec.uniformBz, vPerp: 2.4, vParallelRendered: physics.velocity.z };
  await capture(page, row, spec, 'authored-t0');
  return { context, page, row, initial: row.initial };
}
function rowHostMap(row) { report.rows.push(row); }
async function waitForParamState(page, host, key, expected) {
  const id = canvasId(host), slider = inputId(host, key);
  await page.waitForFunction(({ id, slider, expected, key }) => {
    const el = document.querySelector('[data-testid="' + slider + '"]');
    const canvas = document.querySelector('[data-testid="' + id + '"]');
    let p;
    try { p = JSON.parse(canvas?.dataset.magneticRendered || 'null'); } catch { return false; }
    return Number(el?.value) === expected && Number(p?.[key]) === expected && Number(p?.t) === 0;
  }, { id, slider, expected, key }, { timeout: 12000 });
}
async function auditOneStep(page, host, spec, baseline, inputs, row, index) {
  const button = host==='web' ? page.getByTestId('btn-step') : page.getByRole('button',{name:'单步',exact:true});
  await button.waitFor({ state: 'visible' });
  const before = await readFrame(page, host);
  near(Number(before.rendered.t), baseline.t, 1e-12, host + ' no time advancement before single-step ' + index);
  const startClicks = await page.evaluate(() => window.__e10UniformEvents.length);
  await button.click();
  await page.waitForFunction(({ id, previous }) => {
    const canvas = document.querySelector('[data-testid="' + id + '"]');
    let p;
    try { p = JSON.parse(canvas?.dataset.magneticRendered || 'null'); } catch { return false; }
    return Number(p?.t) > previous + 1e-12;
  }, { id: canvasId(host), previous: baseline.t }, { timeout: 8000 });
  const afterFrame = await readFrame(page, host);
  const afterInputs = await readInputs(page, host);
  const actual = verifyRenderedPhysics(afterFrame, afterInputs, host + '/' + spec.preset + '/single-step-' + index);
  const dt = actual.t - baseline.t;
  assert.ok(dt > 0 && dt <= 0.05, host + '/' + spec.preset + ' one real UI step stays inside the short classroom window: ' + dt);
  assert.ok(actual.t <= 0.05, host + '/' + spec.preset + ' bounded cumulative physical time ≤ 0.05 s: ' + actual.t);
  assert.ok(Math.abs(actual.ke - row.initial.ke) <= 1e-8 * Math.max(1, row.initial.ke),
    host + '/' + spec.preset + ' magnetic field did no net work over the actual step');
  assert.ok(Math.abs(actual.speed - row.initial.speed) <= 1e-8 * Math.max(1, row.initial.speed),
    host + '/' + spec.preset + ' speed is conserved in the short pure-magnetic interval');
  assert.ok(actual.actualA.y > 0, host + '/' + spec.preset + ' rendered signed curvature remains toward +y');
  assert.equal(afterInputs.qOverM.value, String(spec.qOverM), 'q/m native control is restored to exact stock');
  assert.equal(afterInputs.uniformBz.value, String(spec.uniformBz), 'Bz native control is restored to exact stock');
  const events = await page.evaluate(n => (window.__e10UniformEvents || []).slice(n), startClicks);
  assert.ok(events.some(e => e.type === 'click' && e.trusted && (e.buttonId==='btn-step'||e.buttonAria==='单步'||(e.buttonText||'').includes('单步'))),
    host + '/' + spec.preset + ' one-step advancement came from a trusted actual user-button click');
  row.samples.push({ index, dt, actual, nativeClick: events.find(e => e.type === 'click' && e.trusted && (e.buttonId==='btn-step'||e.buttonAria==='单步'||(e.buttonText||'').includes('单步'))) });
  await capture(page, row, spec, 'after-step-' + index);
  return actual;
}
async function exerciseSignedScalar(page, host, spec, initial, row) {
  const key = spec.fieldId;
  const id = inputId(host, key);
  const slider = page.getByTestId(id);
  const info = row.formReadbacks[key];
  assert.equal(info.type, 'range', host + '/' + spec.preset + ' actual existing native slider control');
  near(Number(info.min), -4, 1e-12, host + '/' + spec.preset + ' native signed range minimum');
  near(Number(info.max), 4, 1e-12, host + '/' + spec.preset + ' native signed range maximum');
  near(Number(info.step), spec.editStep, 1e-12, host + '/' + spec.preset + ' native signed range step');
  near(Number(info.valueAsNumber), key === 'qOverM' ? spec.qOverM : spec.uniformBz, 1e-12,
    host + '/' + spec.preset + ' true initial signed control value');
  if (key === 'qOverM') {
    assert.ok(info.parentText.includes('有向荷质比 q/m') && info.parentText.includes('C/kg'),
      host + '/' + spec.preset + ' actual q/m control has signed C/kg label');
  } else {
    assert.ok(info.parentText.includes('匀强模式磁感应强度 Bz') && info.parentText.includes('T'),
      host + '/' + spec.preset + ' actual Bz control has signed T label');
  }
  const traceStart = await page.evaluate(() => window.__e10UniformEvents.length);
  await slider.focus();
  await page.keyboard.press('ArrowRight');
  await waitForParamState(page, host, key, spec.editedValue);
  const changedFrame = await readFrame(page, host);
  const changedInputs = await readInputs(page, host);
  const changed = verifyRenderedPhysics(changedFrame, changedInputs, host + '/' + spec.preset + '/one-native-signed-scalar-edit');
  near(changed.t, 0, 1e-12, host + '/' + spec.preset + ' changing a signed field does not advance time');
  assert.deepEqual(changed.position, initial.position, host + '/' + spec.preset + ' signed edit preserves starting position');
  assert.deepEqual(changed.velocity, initial.velocity, host + '/' + spec.preset + ' signed edit preserves starting velocity');
  assert.ok(changed.qOverM * changed.uniformBz < 0, host + '/' + spec.preset + ' single edit keeps the authored negative qB product');
  const eventsAfterEdit = await page.evaluate(n => (window.__e10UniformEvents || []).slice(n), traceStart);
  const inputRecord = eventsAfterEdit.find(e => e.type === 'input' && e.trusted && e.testId === id && Number(e.value) === spec.editedValue);
  assert.ok(inputRecord, host + '/' + spec.preset + ' real keyboard edit emitted trusted input on the correct signed field');
  row.nativeSignedEdit = {
    key,
    initial: info,
    editedValue: spec.editedValue,
    restoredValue: key === 'qOverM' ? spec.qOverM : spec.uniformBz,
    trustedEvents: eventsAfterEdit,
    changedPhysics: changed,
    changedInputRecord: inputRecord
  };
  await capture(page, row, spec, 'after-native-signed-change');

  await page.keyboard.press('ArrowLeft');
  await waitForParamState(page, host, key, key === 'qOverM' ? spec.qOverM : spec.uniformBz);
  const restoredFrame = await readFrame(page, host);
  const restoredInputs = await readInputs(page, host);
  const restored = verifyRenderedPhysics(restoredFrame, restoredInputs, host + '/' + spec.preset + '/restored-signed-stock');
  assert.deepEqual(restored, initial, host + '/' + spec.preset + ' inverse native key restores exact t=0 physical sample');
  row.restored = restored;
  row.nativeSignedEdit.restoredTrusted = await page.evaluate(n => (window.__e10UniformEvents || []).slice(n), traceStart);
  await capture(page, row, spec, 'restored-authored-t0');
  return restored;
}
async function auditRow(browser, site, spec, host, html) {
  let run;
  try {
    run = await preparePage(browser, site, spec, host, html);
    const { page, row, initial } = run;
    const start = await readFrame(page, host);
    const inputs = await readInputs(page, host);
    const physical0 = verifyRenderedPhysics(start, inputs, host + '/' + spec.preset + '/authored-stock');
    assert.equal(physical0.geometryType, 'uniform-helix');
    near(physical0.qOverM, spec.qOverM, 1e-12, host + '/' + spec.preset + ' signed q/m stock');
    near(physical0.uniformBz, spec.uniformBz, 1e-12, host + '/' + spec.preset + ' signed field stock');
    assert.equal(physical0.qOverM * physical0.uniformBz, -16,
      host + '/' + spec.preset + ' exact authored negative qB product');
    row.status = 'RUNNING';
    const restored = await exerciseSignedScalar(page, host, spec, physical0, row);
    const play = page.getByRole('button', { name: '运行', exact: true });
    await play.waitFor({ state: 'visible' });
    assert.equal(await play.isDisabled(), false, host + '/' + spec.preset + ' real single-step path is enabled');
    const playLabel=(await play.getAttribute('aria-label'))??(await play.getAttribute('title'))??(await play.innerText());
    assert.ok(playLabel.trim()==='运行'||playLabel.trim().startsWith('运行 '),host+'/'+spec.preset+' native accessible Play action confirms paused mode');
    assert.equal((await readFrame(page, host)).rendered.t,0,host+' actual restored frame paused at t=0');
    const step1 = await auditOneStep(page, host, spec, restored, await readInputs(page, host), row, 1);
    const step2 = await auditOneStep(page, host, spec, step1, await readInputs(page, host), row, 2);
    assert.ok(step2.t <= 0.05, host + '/' + spec.preset + ' all actual dynamics are contained in the classroom window');
    row.physics = {
      status: 'PASS_SCOPED_SIGNED_UNIFORM_FIELD_NO_WORK',
      exactPreset: { qOverM: spec.qOverM, uniformBz: spec.uniformBz, vPerp: 2.4, vParallelFromRenderedVz: physical0.velocity.z },
      initial: physical0,
      afterNativeScalarEdit: row.nativeSignedEdit.changedPhysics,
      restoredT0: restored,
      shortWindowSamples: row.samples,
      windowEndSeconds: step2.t
    };
    row.status = row.ancillaryPresentationHold?.status === 'HOLD_OFF_GRID_NATIVE_VPARALLEL_READBACK'
      ? 'HOLD_ANCILLARY_VPARALLEL_GRID' : 'PASS_SCOPED';
    assert.deepEqual(row.errors, []);
  } catch (error) {
    const row = report.rows.find(item => item.host === host && item.preset === spec.preset) ||
      { host, preset: spec.preset, status: 'HOLD', screenshots: [], errors: [], scopes: {} };
    if (!report.rows.includes(row)) report.rows.push(row);
    row.status = 'HOLD';
    row.error = String(error?.stack || error);
    row.errors.push(String(error?.message || error));
    report.failures.push({ host, preset: spec.preset, error: String(error?.message || error) });
    if (run?.page) await capture(run.page, row, spec, 'hold').catch(() => {});
  } finally {
    if (run?.context) await run.context.close();
  }
}
function checkPair(a, b, label) {
  for (const key of ['t']) near(a[key], b[key], 1e-12, label + ' ' + key);
  for (const key of ['x', 'y', 'z']) near(a.position[key], b.position[key], 1e-12, label + ' position.' + key);
  for (const key of ['x', 'y', 'z']) near(a.velocity[key], b.velocity[key], 1e-12, label + ' velocity.' + key);
  for (const key of ['x', 'y']) near(a.actualB[key], b.actualB[key], 1e-12, label + ' B.' + key);
  for (const key of ['x', 'y', 'z']) near(a.actualA[key], b.actualA[key], 1e-9, label + ' a.' + key);
  near(a.ke, b.ke, 1e-10, label + ' kinetic energy');
  near(a.actualVdotA, b.actualVdotA, 1e-10, label + ' v·a');
}
async function main() {
  const fixtures = {};
  if(!webOnly)for (const spec of specs) fixtures[spec.preset] = await exportFixture(spec);
  const site = await startDistServer();
  let browser;
  try {
    browser = await launchBrowser();
    for (const spec of specs) {
      for(const host of hostSet)await auditRow(browser,site,spec,host,fixtures[spec.preset]);
    }
  } finally {
    if (browser) await browser.close();
    if (site) await new Promise(resolve => site.server.close(resolve));
  }
  for (const host of ['web', 'file']) {
    const a = report.rows.find(row => row.host === host && row.preset === 'uniform-negative-charge');
    const b = report.rows.find(row => row.host === host && row.preset === 'uniform-negative-field');
    if (a?.physics?.initial && b?.physics?.initial) {
      const p = a.physics.initial, q = b.physics.initial;
      const equivalence = {
        status: 'HOLD',
        sameInitialPosition: Object.keys(p.position).every(k => Math.abs(p.position[k] - q.position[k]) < 1e-12),
        sameInitialVelocity: Object.keys(p.velocity).every(k => Math.abs(p.velocity[k] - q.velocity[k]) < 1e-12),
        oppositeSignedB: p.actualB.z * q.actualB.z < 0,
        sameSignedAcceleration: norm(sub(p.actualA, q.actualA)) <= 1e-9,
        bothNoMagneticPower: Math.abs(p.actualVdotA) <= 1e-10 && Math.abs(q.actualVdotA) <= 1e-10
      };
      assert.ok(equivalence.sameInitialPosition && equivalence.sameInitialVelocity && equivalence.oppositeSignedB &&
        equivalence.sameSignedAcceleration && equivalence.bothNoMagneticPower,
      host + ' negative-charge and negative-field stocks have opposite B but identical q/m(v×B) curvature');
      equivalence.status = 'PASS_SCOPED_EQUIVALENT_NEGATIVE_PRODUCT';
      report.equivalentNegativeProduct[host] = equivalence;
      checkPair(p, q, host + ' exact authored stocks');
    }
  }
  for (const spec of specs) {
    const web = report.rows.find(row => row.host === 'web' && row.preset === spec.preset);
    const file = report.rows.find(row => row.host === 'file' && row.preset === spec.preset);
    if (web?.physics?.initial && file?.physics?.initial) {
      checkPair(web.physics.initial, file.physics.initial, spec.preset + ' Web/file actual rendered parity');
      report.crossHost[spec.preset] = { status: 'PASS_SCOPED_WEB_FILE_RENDERED_STATE', equalSignedPhysics: true };
    }
  }
  if (report.externalRequests.length) report.failures.push({ scope: 'external-network', items: report.externalRequests });
  if (report.failedResponses.length) report.failures.push({ scope: 'http-errors', items: report.failedResponses });
  const allPhysics = report.rows.length === specs.length*hostSet.length && report.rows.every(row => row.physics?.status === 'PASS_SCOPED_SIGNED_UNIFORM_FIELD_NO_WORK');
  const allPresentation = report.rows.length === specs.length*hostSet.length && report.rows.every(row => row.ancillaryPresentationHold?.status === 'PASS_NATIVE_VPARALLEL_READBACK');
  report.status = allPhysics && allPresentation && report.failures.length === 0
    ? 'PASS_SCOPED_E10_UNIFORM_NEGATIVE_SIGN_NO_WORK'
    : allPhysics && !allPresentation ? 'HOLD_ANCILLARY_VPARALLEL_GRID' : 'HOLD';
  report.completedAt = new Date().toISOString();
  fs.writeFileSync(path.join(OUT, 'summary.json'), JSON.stringify(report, null, 2) + '\n');
  process.stdout.write(JSON.stringify({
    status: report.status,
    rows: report.rows.map(row => ({ host: row.host, preset: row.preset, status: row.status,
      physics: row.physics?.status, ancillaryPresentation: row.ancillaryPresentationHold?.status || 'NOT_RECORDED',
      error: row.error || null })),
    equivalentNegativeProduct: report.equivalentNegativeProduct,
    crossHost: report.crossHost,
    failures: report.failures
  }, null, 2) + '\n');
  if (report.status !== 'PASS_SCOPED_E10_UNIFORM_NEGATIVE_SIGN_NO_WORK') process.exitCode = 1;
}
main().catch(error => {
  report.status = 'HOLD';
  report.failures.push({ scope: 'fatal', error: String(error?.stack || error) });
  fs.writeFileSync(path.join(OUT, 'summary.json'), JSON.stringify(report, null, 2) + '\n');
  process.stderr.write(JSON.stringify(report, null, 2) + '\n');
  process.exitCode = 1;
});
