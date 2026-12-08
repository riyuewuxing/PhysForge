// Scoped real-browser audit for the classroom AC generator and CRT/equivalent-field scenes.
// Uses actual pointer/keyboard input and independent mechanics/electrical oracles; no product or workflow changes.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const runMode = process.argv[2] || 'web';
if (!['web', 'offline', 'both'].includes(runMode)) {
  throw new Error('Usage: node scripts/audit-dot-direct-generator.mjs [web|offline|both]');
}
if (runMode === 'both') {
  for (const phase of ['web', 'offline']) {
    execFileSync(process.execPath, [path.resolve(process.argv[1]), phase], {
      stdio: 'inherit',
      env: process.env
    });
  }
  const web = JSON.parse(fs.readFileSync('artifacts/dot-direct-generator-web/report.json', 'utf8'));
  const file = JSON.parse(fs.readFileSync('artifacts/dot-direct-generator-offline/report.json', 'utf8'));
  const comparable = report => report.rows.map(row => ({
    model: row.model,
    preset: row.preset,
    interaction: row.interaction,
    inputs: row.inputs,
    expected: row.expected,
    rendered: row.rendered
  }));
  assert.deepEqual(web.errors, []);
  assert.deepEqual(file.errors, []);
  assert.equal(web.rows.length, 3);
  assert.equal(file.rows.length, 3);
  assert.deepEqual(comparable(web), comparable(file),
    'E07 synthetic duty, E03 CRT readbacks and E03 exact initial equivalent-field mechanics must agree between web and file://');
  fs.mkdirSync('artifacts/dot-direct-generator', { recursive: true });
  fs.writeFileSync('artifacts/dot-direct-generator/summary.json', JSON.stringify({
    source: process.env.GITHUB_SHA || null,
    status: 'PASS_SCOPED',
    scope: ['em-ac-generator-rms duty-square', 'em-ac-field-oscilloscope CRT Lissajous', 'em-ac-field-oscilloscope equivalent-gravity rigid-rod'],
    comparison: 'actual user controls + independent formulas + rendered readbacks match between served web and offline file://',
    web: 'artifacts/dot-direct-generator-web/report.json',
    offline: 'artifacts/dot-direct-generator-offline/report.json',
    rows: web.rows.length,
    errors: []
  }, null, 2));
  console.log('E07 SYNTHETIC DUTY + E03 CRT/EQUIVALENT WEB/FILE PARITY: PASS');
  process.exit(0);
}

const offline = runMode === 'offline';
const out = 'artifacts/dot-direct-generator-' + (offline ? 'offline' : 'web');
const fixtures = {
  e07: process.env.PF_E07_DUTY_OFFLINE_HTML || 'artifacts/direct-offline-html/e07-duty.html',
  e03crt: process.env.PF_E03_CRT_OFFLINE_HTML || 'artifacts/direct-offline-html/e03-crt.html',
  e03equivalent: process.env.PF_E03_EQ_OFFLINE_HTML || 'artifacts/direct-offline-html/e03-equivalent.html'
};
fs.mkdirSync(out, { recursive: true });
const report = {
  source: process.env.GITHUB_SHA || null,
  host: offline ? 'file:// offline fixture' : 'served web dist',
  fixtures: offline ? fixtures : null,
  scope: ['em-ac-generator-rms duty-square', 'em-ac-field-oscilloscope CRT Lissajous', 'em-ac-field-oscilloscope equivalent-gravity rigid-rod'],
  rows: [],
  images: [],
  errors: []
};
const site = offline ? null : await startDistServer();
const browser = await launchBrowser();
const canvasId = offline ? 'sf-canvas' : 'simulation-canvas';
const paramId = key => (offline ? 'sf-param-' : 'param-slider-') + key;
const close = (a, b, tolerance = 1e-8) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= tolerance;
const datasetNames = {
  'em-ac-generator-rms': { rendered: 'generatorRendered', view: 'generatorView' },
  'em-ac-field-oscilloscope': { rendered: 'acRendered', view: 'acView' }
};

async function readStage(page, model) {
  const names = datasetNames[model];
  return page.getByTestId(canvasId).evaluate((el, props) => {
    const rect = el.getBoundingClientRect();
    return {
      rendered: JSON.parse(el.dataset[props.rendered] || 'null'),
      view: JSON.parse(el.dataset[props.view] || 'null'),
      rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
      cursor: getComputedStyle(el).cursor
    };
  }, names);
}
async function waitFrame(page, model, predicate) {
  const names = datasetNames[model];
  return page.waitForFunction(({ id, renderedName, predicateText }) => {
    const el = document.querySelector('[data-testid="' + id + '"]');
    const frame = JSON.parse(el?.dataset[renderedName] || 'null');
    if (!frame) return false;
    if (predicateText === 'generator-duty') {
      return frame.waveform === 'duty-square' && frame.t === 0 ? frame : false;
    }
    if (predicateText === 'crt') {
      return frame.mode === 'oscilloscope-lissajous' && frame.t === 0 &&
        Number.isFinite(frame.signalUyV) && Number.isFinite(frame.predictedYCm) ? frame : false;
    }
    if (predicateText === 'equivalent') {
      return frame.mode === 'equivalent-gravity' && frame.t === 0 &&
        Number.isFinite(frame.rodForceN) && Number.isFinite(frame.eqTotalEnergy) ? frame : false;
    }
    return false;
  }, { id: canvasId, renderedName: names.rendered, predicateText: predicate });
}
async function open(preset, model, html) {
  const ctx = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
    locale: 'zh-CN',
    offline,
    serviceWorkers: 'block'
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(12000);
  page.on('pageerror', error => report.errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error') report.errors.push(message.text());
  });
  page.on('request', request => {
    if (offline && /^https?:/.test(request.url())) report.errors.push('unexpected offline request: ' + request.url());
    if (!offline && site && /^https?:/.test(request.url()) && !request.url().startsWith(site.origin + '/')) {
      report.errors.push('non-local request: ' + request.url());
    }
  });
  try {
    const url = offline
      ? pathToFileURL(path.resolve(html)).href
      : site.origin + '/PhysForge/?model=' + encodeURIComponent(model);
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    if (offline) {
      await page.locator('[data-preset-id="' + preset + '"]').click();
    } else {
      await page.waitForFunction(id =>
        document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === id, model);
      await page.getByTestId('preset-select').selectOption(preset);
    }
    const kind = model === 'em-ac-generator-rms' ? 'generator-duty' :
      (preset === 'oscilloscope-lissajous-2to1' ? 'crt' : 'equivalent');
    await waitFrame(page, model, kind);
    return { ctx, page };
  } catch (error) {
    await ctx.close();
    throw error;
  }
}
async function readNumber(page, key) {
  const input = page.getByTestId(paramId(key));
  await input.waitFor({ state: 'attached' });
  return Number(await input.inputValue());
}
async function expectParam(page, key, expected) {
  await page.waitForFunction(({ id, value }) => {
    const input = document.querySelector('[data-testid="' + id + '"]');
    return input && Number.isFinite(Number(input.value)) && Math.abs(Number(input.value) - value) <= 1e-8;
  }, { id: paramId(key), value: expected });
  assert.ok(close(await readNumber(page, key), expected), key + ' inspector must reflect the actual model input');
}
async function takeScreenshot(page, filename) {
  const bytes = await page.screenshot({ path: path.join(out, filename) });
  report.images.push({ file: filename, sha256: createHash('sha256').update(bytes).digest('hex') });
}
function worldToClient(stage, x, y) {
  const v = stage.view;
  assert.ok(v && Number.isFinite(v.scale) && Number.isFinite(v.offsetX) && Number.isFinite(v.offsetY),
    'stage must publish its actual fitted camera before direct manipulation');
  const ppm = Math.min(v.width, v.height) * 0.24 * v.scale;
  return {
    x: stage.rect.x + v.width * 0.45 + v.offsetX + x * ppm,
    y: stage.rect.y + v.height * 0.5 + v.offsetY - y * ppm
  };
}
async function dragWorld(page, model, key, from, to, expected, frameKind, label) {
  const initial = await readStage(page, model);
  assert.ok(initial.view && initial.rendered, label + ' needs a live stage frame and camera');
  const a = worldToClient(initial, from[0], from[1]);
  const b = worldToClient(initial, to[0], to[1]);
  const top = await page.evaluate(({ x, y, id }) =>
    document.elementFromPoint(x, y)?.getAttribute('data-testid') === id,
  { x: a.x, y: a.y, id: canvasId });
  assert.ok(top, label + ' control point must be on the actual visible canvas, not under a panel');
  await page.mouse.move(a.x, a.y);
  await page.waitForFunction(id => {
    const el = document.querySelector('[data-testid="' + id + '"]');
    return el && getComputedStyle(el).cursor === 'pointer';
  }, canvasId);
  await takeScreenshot(page,label+'-before-mouse-down.png');
  await page.mouse.down();
  try {
    await page.mouse.move(b.x, b.y, { steps: 10 });
    const field=page.getByTestId(paramId(key));
    const diagnostic=(await readStage(page,model));
    report.lastDrag={model,key,expected,observable:diagnostic.rendered?.[key],editorPresent:!!(await field.count()),start:a,end:b,cameraBefore:initial.view,cameraAfter:diagnostic.view};
    if(model==='em-ac-generator-rms'&&key==='dutyCycleD'){
      await page.waitForFunction(({canvasId,expected})=>{
        const d=JSON.parse(document.querySelector('[data-testid="'+canvasId+'"]')?.dataset.generatorRendered||'null');
        return d?.waveform==='duty-square'&&d.t===0&&Math.abs(d.dutyCycleD-expected)<1e-8;
      },{canvasId,expected});
      if(await field.count())await expectParam(page,key,expected);
    }else await expectParam(page,key,expected);
    await waitFrame(page, model, frameKind);
    const held = await readStage(page, model);
    for (const field of ['scale', 'offsetX', 'offsetY']) {
      assert.ok(close(held.view[field], initial.view[field], 1e-6),
        label + ' must not move or rescale the camera while the object is dragged (' + field + ')');
    }
  } finally {
    await page.mouse.up();
  }
  await page.mouse.move(initial.rect.x + Math.min(40, initial.rect.width * 0.04),
    initial.rect.y + Math.min(40, initial.rect.height * 0.06));
  await takeScreenshot(page, label + '.png');
  return readStage(page, model);
}
async function readRendered(page, model, kind) {
  await waitFrame(page, model, kind);
  return (await readStage(page, model)).rendered;
}

async function auditE07Duty() {
  const preset = 'duty-square-wave-rms';
  const { ctx, page } = await open(preset, 'em-ac-generator-rms', fixtures.e07);
  try {
    const before = await readRendered(page, 'em-ac-generator-rms', 'generator-duty');
    assert.equal(before.dutyCycleD, 0.25, 'stock duty preset must start at D=0.25 and t=0');
    const stock={};
    for(const key of ['turnsN','magneticB','coilAreaS','freqHz','loadR']){
      stock[key]=await readNumber(page,key);
    }
    // The duty grip is the actual painted phase-rail control; graph bounds are
    // [-2.25,2.25] in this wide teaching viewport, rail y=-1.12 in world units.
    const moved = await dragWorld(page, 'em-ac-generator-rms', 'dutyCycleD',
      [-2.25 + 4.5 * 0.25, -1.12], [-2.25 + 4.5 * 0.30, -1.12], 0.30,
      'generator-duty', 'e07-duty-grip-D030');
    const p = {
      ...stock,
      dutyCycleD:moved.rendered.dutyCycleD
    };
    assert.equal(p.dutyCycleD, 0.30, 'the painted grip must commit the D=0.30 edit to the measured painted source');
    const peak = p.turnsN * p.magneticB * p.coilAreaS * 2 * Math.PI * p.freqHz;
    const expectedRms = Math.abs(peak) * Math.sqrt(p.dutyCycleD);
    const expectedAvgPower = expectedRms ** 2 / Math.max(0.1, p.loadR);
    const expectedInstantPower = peak ** 2 / Math.max(0.1, p.loadR);
    const frame = moved.rendered;
    assert.ok(close(frame.t, 0), 'the initial-only duty edit must be evaluated at t=0');
    assert.ok(close(frame.uPeakV, peak, 1e-8), 'generator peak must equal N B S 2πf');
    assert.ok(close(frame.uRmsV, expectedRms, 1e-8), 'synthetic duty-load RMS must equal |Um|√D');
    assert.ok(close(frame.uInstV, peak, 1e-8), 'at phase zero the synthetic duty load is on for D>0');
    assert.ok(close(frame.sourceEmfV, 0, 1e-8),
      'the reference generator sinusoid is zero at neutral phase and must not be conflated with the synthetic load pulse');
    assert.ok(close(frame.currentA, peak / p.loadR, 1e-8));
    assert.ok(close(frame.pInstW, expectedInstantPower, 1e-8));
    assert.ok(close(frame.pAvgW, expectedAvgPower, 1e-8),
      'average load heat must use the independent cycle RMS oracle, not source-coil instantaneous emf');
    report.rows.push({
      model: 'em-ac-generator-rms',
      preset,
      interaction: { type: 'real canvas pointer drag', control: 'duty-cycle', from: 0.25, to: p.dutyCycleD, initialOnly: true },
      physicsScope: 'synthetic educational duty-square load; reference coil remains a separate sinusoidal source and is not treated as the square-wave load',
      inputs: p,
      oracle: 'Um=NBS(2πf); Urms=|Um|√D; Pavg=Urms²/R; at φ=0, u=Um for D>0 while e=0',
      expected: { uPeakV: peak, uRmsV: expectedRms, uInstV: peak, sourceEmfV: 0, currentA: peak / p.loadR, pInstW: expectedInstantPower, pAvgW: expectedAvgPower },
      rendered: { t: frame.t, uPeakV: frame.uPeakV, uRmsV: frame.uRmsV, uInstV: frame.uInstV,
        sourceEmfV: frame.sourceEmfV, currentA: frame.currentA, pInstW: frame.pInstW, pAvgW: frame.pAvgW },
      exactInitialEpoch: true,
      parity: offline ? 'file:// offline fixture' : 'web fixture'
    });
  } finally {
    await ctx.close();
  }
}

async function auditE03Crt() {
  const preset = 'oscilloscope-lissajous-2to1';
  const { ctx, page } = await open(preset, 'em-ac-field-oscilloscope', fixtures.e03crt);
  try {
    const before = await readRendered(page, 'em-ac-field-oscilloscope', 'crt');
    assert.equal(before.signalUyV, 110, 'named 2:1 CRT preset begins at 110 V Y amplitude');
    const input = page.getByTestId(paramId('uYMaxV'));
    await input.focus();
    await input.press('ArrowRight');
    await expectParam(page, 'uYMaxV', 115);
    const uAccel = await readNumber(page, 'uAccelV');
    const uY = await readNumber(page, 'uYMaxV');
    const frame = await readRendered(page, 'em-ac-field-oscilloscope', 'crt');
    // Independent constant-acceleration kinematics: v0=sqrt(2ηU1);
    // y at plate exit = 1/2(ηUy/d)(L1/v0)^2; screen Y also includes
    // the drift displacement vy*(L2/v0). Keep all units in SI until readback.
    const eta = 1.75882001076e11;
    const plateLength = 0.08;
    const plateGap = 0.02;
    const driftLength = 0.16;
    const screenRadius = 0.06;
    const v0 = Math.sqrt(2 * eta * uAccel);
    const ay = eta * uY / plateGap;
    const timeInPlates = plateLength / v0;
    const timeInDrift = driftLength / v0;
    const exitY = 0.5 * ay * timeInPlates ** 2;
    const expectedY = (exitY + ay * timeInPlates * timeInDrift) * 100;
    assert.ok(close(uY, 115));
    assert.ok(Math.abs(exitY) < plateGap / 2, 'the electron must clear both deflection plates in this analytic case');
    assert.ok(Math.abs(expectedY / 100) < screenRadius, 'the independent orbit must land inside the finite phosphor screen');
    assert.ok(close(frame.t, 0) && close(frame.signalUxV, 0) && close(frame.signalUyV, uY));
    assert.equal(frame.beamOn, 1, 'an unblocked trajectory that lands inside the screen must illuminate it');
    assert.equal(frame.beamStatus, 0, 'render status 0 is the lit/on-screen state');
    assert.ok(close(frame.predictedYCm, expectedY, 1e-7), 'rendered CRT analytic prediction must match independent flight kinematics');
    assert.ok(close(frame.screenYCm, expectedY, 1e-7), 'the actual t=0 fluorescent trace point must match the derived screen intercept');
    assert.ok(close(frame.predictedXCm, 0, 1e-8) && close(frame.screenXCm, 0, 1e-8));
    report.rows.push({
      model: 'em-ac-field-oscilloscope',
      preset,
      interaction: { type: 'native browser range-slider keyboard input', control: 'uYMaxV', from: 110, to: uY, step: 5, epoch: 0 },
      physicsScope: 'single exact quasi-static CRT ray at phase δ=90°; no time-averaged or multi-cycle trace claim',
      inputs: { uAccelV: uAccel, uXMaxV: await readNumber(page, 'uXMaxV'), uYMaxV: uY,
        periodT: await readNumber(page, 'periodT'), freqRatioYOverX: await readNumber(page, 'freqRatioYOverX'),
        phaseDeltaDeg: await readNumber(page, 'phaseDeltaDeg') },
      oracle: 'v0=√(2ηU1); ay=ηUy/d; Ycm=100[½ay(L1/v0)² + ay(L1/v0)(L2/v0)]',
      expected: { signalUxV: 0, signalUyV: uY, exitYMetres: exitY, screenYCm: expectedY, screenXCm: 0, beamOn: 1, beamStatus: 0 },
      rendered: { t: frame.t, signalUxV: frame.signalUxV, signalUyV: frame.signalUyV, predictedXCm: frame.predictedXCm,
        predictedYCm: frame.predictedYCm, screenXCm: frame.screenXCm, screenYCm: frame.screenYCm, beamOn: frame.beamOn, beamStatus: frame.beamStatus },
      clearance: { plateHalfGapM: plateGap / 2, actualExitAbsYMetres: Math.abs(exitY), screenRadiusM: screenRadius,
        actualScreenRadiusM: Math.hypot(frame.screenXCm / 100, frame.screenYCm / 100) },
      exactInitialEpoch: true,
      parity: offline ? 'file:// offline fixture' : 'web fixture'
    });
    await takeScreenshot(page, 'e03-crt-2to1-Y115-exact-hit.png');
  } finally {
    await ctx.close();
  }
}

async function auditE03EquivalentGravity() {
  const preset = 'equivalent-rod-compression';
  const { ctx, page } = await open(preset, 'em-ac-field-oscilloscope', fixtures.e03equivalent);
  try {
    const before = await readRendered(page, 'em-ac-field-oscilloscope', 'equivalent');
    assert.equal(before.eqFieldAccelX, 0);
    assert.equal(before.eqFieldAccelY, 12);
    assert.ok(close(await readNumber(page, 'pendulumLengthL'), 1.2));
    assert.ok(close(await readNumber(page, 'initialAngleDeg'), 0));
    const L = await readNumber(page, 'pendulumLengthL');
    const theta = 10 * Math.PI / 180;
    const to = [L * Math.sin(theta), -L * Math.cos(theta)];
    const moved = await dragWorld(page, 'em-ac-field-oscilloscope', 'initialAngleDeg',
      [0, -L], to, 10, 'equivalent', 'e03-equivalent-bob-theta10');
    const frame = moved.rendered;
    const actualL = await readNumber(page, 'pendulumLengthL');
    const actualAngle = await readNumber(page, 'initialAngleDeg');
    const gx = await readNumber(page, 'eqFieldAccelX');
    const gy = await readNumber(page, 'eqFieldAccelY') - 9.8;
    const actualTheta = actualAngle * Math.PI / 180;
    const expected = {
      gEffX: gx,
      gEffY: gy,
      gEffMag: Math.hypot(gx, gy),
      eqThetaDeg: actualAngle,
      eqOmega: 0,
      eqX: actualL * Math.sin(actualTheta),
      eqY: -actualL * Math.cos(actualTheta),
      rodForceN: gx * Math.sin(actualTheta) - gy * Math.cos(actualTheta),
      eqTotalEnergy: -actualL * (gx * Math.sin(actualTheta) - gy * Math.cos(actualTheta)),
      eqThetaDDot: (gx * Math.cos(actualTheta) + gy * Math.sin(actualTheta)) / actualL
    };
    assert.ok(close(actualL, 1.2) && close(actualAngle, 10), 'canvas bob drag must change the actual initial angle without changing the physical length');
    assert.ok(close(frame.t, 0) && close(frame.eqOmega, 0), 'initial-only edit must retain the exact zero-velocity state');
    for (const [key, value] of Object.entries(expected)) {
      assert.ok(close(frame[key], value, 1e-7), key + ' must match the independently derived initial-state rigid-rod equations');
    }
    assert.ok(frame.rodForceN < 0, 'upward equivalent gravity at the lower bob requires rod compression');
    report.rows.push({
      model: 'em-ac-field-oscilloscope',
      preset,
      interaction: { type: 'real canvas pointer drag', control: 'eq-bob', fromAngleDeg: 0, toAngleDeg: actualAngle, radiusM: actualL, initialOnly: true },
      physicsScope: 'exact t=0 initial state under a fixed uniform equivalent field; not a numerical-trajectory or sustained-equilibrium claim after moving the bob off vertical',
      inputs: { eqFieldAccelX: gx, eqFieldAccelY: gy + 9.8, effectiveGyMps2: gy,
        pendulumLengthL: actualL, initialAngleDeg: actualAngle, initialAngularVelocity: 0 },
      oracle: 'T=m(Lω²+gx sinθ−gy cosθ); E=½mL²ω²−mL(gx sinθ−gy cosθ); θ¨=(gx cosθ+gy sinθ)/L; x=Lsinθ, y=−Lcosθ',
      expected,
      rendered: { t: frame.t, gEffX: frame.gEffX, gEffY: frame.gEffY, gEffMag: frame.gEffMag,
        eqThetaDeg: frame.eqThetaDeg, eqOmega: frame.eqOmega, eqX: frame.eqX, eqY: frame.eqY,
        rodForceN: frame.rodForceN, eqTotalEnergy: frame.eqTotalEnergy, eqThetaDDot: frame.eqThetaDDot },
      exactInitialEpoch: true,
      parity: offline ? 'file:// offline fixture' : 'web fixture'
    });
  } finally {
    await ctx.close();
  }
}

try {
  report.caseFailures=[];
  for(const [scope,fn] of [['E07-duty',auditE07Duty],['E03-CRT',auditE03Crt],['E03-cone',auditE03EquivalentGravity]]){
    if(process.env.PF_DIRECT_GENERATOR_ONLY==='1'&&scope!=='E07-duty')continue;
    try{await fn();}catch(e){report.caseFailures.push({scope,error:String(e.stack??e)});}
  }
  assert.deepEqual(report.caseFailures,[]);
  assert.equal(report.rows.length,process.env.PF_DIRECT_GENERATOR_ONLY==='1'?1:3);
  assert.deepEqual(report.errors, []);
} catch (error) {
  report.error = String(error.stack ?? error);
  throw error;
} finally {
  fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
  await browser.close();
  if (site) await new Promise((resolve, reject) =>
    site.server.close(error => error ? reject(error) : resolve()));
}
