// Scoped E07 sawtooth audit for real Web + disconnected file:// hosts.
// The sawtooth is an authored synthetic classroom load; the rotating-coil reference
// remains sinusoidal. This test uses only a real native parameter-panel range input,
// never claims an object-local canvas handle for this preset, and changes no product code.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const repo = 'riyuewuxing/PhysForge';
const canonicalBranch = 'cloud/v4-direct-manipulation-dot';
const baseline = '1c144fb69601b72afcae4bc68731c413665791c1';
const runMode = process.argv[2] || 'both';
function close(actual, expected, scale = 2e-7) {
  return Number.isFinite(actual) && Number.isFinite(expected) && Math.abs(actual - expected) <= Math.max(1e-9, scale * Math.max(1, Math.abs(expected)));
}
if (!['web', 'offline', 'both'].includes(runMode)) {
  throw new Error('Usage: node scripts/audit-dot-direct-e07-sawtooth.mjs [web|offline|both]');
}
if (runMode === 'both') {
  const scriptPath = path.resolve(process.argv[1]);
  for (const host of ['web', 'offline']) {
    execFileSync(process.execPath, [scriptPath, host], { stdio: 'inherit', env: process.env });
  }
  const web = JSON.parse(fs.readFileSync('artifacts/dot-direct-e07-sawtooth-web/report.json', 'utf8'));
  const file = JSON.parse(fs.readFileSync('artifacts/dot-direct-e07-sawtooth-offline/report.json', 'utf8'));
  assert.deepEqual(web.errors, [], 'Web browser errors must be empty');
  assert.deepEqual(file.errors, [], 'offline browser errors/network attempts must be empty');
  assert.equal(web.samples.length, file.samples.length, 'both real hosts must sample the same number of states');
  for (let i = 0; i < web.samples.length; i++) {
    const a = web.samples[i], b = file.samples[i];
    assert.equal(a.label, b.label);
    assert.ok(close(a.phase, b.phase, 2e-7), 'native measured phase parity');
    for (const key of ['t', 'uInstV', 'uRmsV', 'sourceEmfV', 'fluxWb', 'currentA', 'pInstW', 'pAvgW', 'jouleHeatJ']) {
      assert.ok(close(a.rendered[key], b.rendered[key], 2e-7),
        'Web/file E07 sawtooth parity for ' + key + ' at ' + a.label);
    }
  }
  const summary = {
    baseline,
    canonicalBranch,
    status: 'PASS_SCOPED_E07_SAWTOOTH_NATIVE_PARAMETER_INPUT',
    scope: 'one authored sawtooth-wave-rms educational preset only; real native magneticB slider input; one bounded actual UI-stepped period on Web and disconnected file://',
    distinction: 'synthetic sawtooth load is tested separately from reference-coil sinusoidal source emf and magnetic flux; this is not an actual generator waveform or hardware test',
    web: 'artifacts/dot-direct-e07-sawtooth-web/report.json',
    offline: 'artifacts/dot-direct-e07-sawtooth-offline/report.json',
    pairedSamples: web.samples.length,
    parity: 'same authored inputs and actual UI step phases; each host also independently checked against analytic formulas',
    errors: []
  };
  fs.mkdirSync('artifacts/dot-direct-e07-sawtooth', { recursive: true });
  fs.writeFileSync('artifacts/dot-direct-e07-sawtooth/summary.json', JSON.stringify(summary, null, 2) + '\n');
  console.log('E07 AUTHORED SAWTOOTH WEB + DISCONNECTED NATIVE INPUT / PHYSICS PARITY: PASS');
  process.exit(0);
}

const offline = runMode === 'offline';
const hostName = offline ? 'offline' : 'web';
const out = 'artifacts/dot-direct-e07-sawtooth-' + hostName;
const fixture = process.env.PF_E07_SAWTOOTH_OFFLINE_HTML || 'artifacts/direct-offline-html/e07-sawtooth.html';
const modelId = 'em-ac-generator-rms';
const presetId = 'sawtooth-wave-rms';
const canvasId = offline ? 'sf-canvas' : 'simulation-canvas';
const paramTestId = key => (offline ? 'sf-param-' : 'param-slider-') + key;
const sourcePins = {
  'simulations/em-ac-generator-rms/plugin.ts': 'bfd7625869a3ee6ee49cc6ed77a0fea5baf62b38',
  'simulations/em-ac-generator-rms/engine.ts': '2d6b0aa7978e2771bdfdfd907e221f897334e06c',
  'simulations/em-ac-generator-rms/presets.ts': 'c16231567d1f286e0eee37d9dfa9f8d10853b942',
  'apps/web/src/App.tsx': '474fb402dd40d8d87cb23c1f59dbfb0173e62480',
  'apps/web/src/components/SimulationStage.tsx': '43f77395234a3bdb571c3477398b4ff2d3c4c285',
  'apps/web/src/components/RightControlPanel.tsx': 'c5e93d85ab46b2ac8a8898e209e775639122d23e',
  'apps/singlefile-exporter/src/SingleFileApp.tsx': 'b43cf71fe6dc4d9c624666b791a3cab1f9fadd8c'
};
for (const [file, expected] of Object.entries(sourcePins)) {
  const actual = execFileSync('git', ['rev-parse', 'HEAD:' + file], { encoding: 'utf8' }).trim();
  assert.equal(actual, expected, 'source drift requires reviewing this E07 audit: ' + file);
}
const sourceCommit = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
fs.mkdirSync(out, { recursive: true });
const errors = [];
const screenshots = [];
const report = {
  status: 'RUNNING',
  baseline,
  canonicalBranch,
  sourceCommit,
  host: offline ? 'disconnected file:// standalone export' : 'served Web dist',
  offlineFixture: offline ? fixture : null,
  offlineFixtureSha256: offline && fs.existsSync(fixture)
    ? createHash('sha256').update(fs.readFileSync(fixture)).digest('hex') : null,
  preset: { model: modelId, id: presetId },
  interactionKind: 'actual keyboard event to the real HTML range input magneticB; not an object-local canvas handle',
  physicsScope: 'synthetic sawtooth teaching-load waveform only; rotating-coil source emf and flux are independently checked as sine/cosine reference quantities',
  inputs: {},
  nativeEvents: [],
  samples: [],
  screenshots,
  errors
};
const site = offline ? null : await startDistServer();
const browser = await launchBrowser();
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  deviceScaleFactor: 1,
  locale: 'zh-CN',
  offline,
  serviceWorkers: 'block'
});
const page = await context.newPage();
page.setDefaultTimeout(15000);
page.on('pageerror', error => errors.push(error.message));
page.on('console', message => {
  if (message.type() === 'error') errors.push(message.text());
});
page.on('request', request => {
  if (offline && /^https?:/.test(request.url())) errors.push('unexpected offline network request: ' + request.url());
  if (!offline && site && /^https?:/.test(request.url()) && !request.url().startsWith(site.origin + '/')) {
    errors.push('unexpected non-local Web request: ' + request.url());
  }
});

async function readFrame() {
  return page.getByTestId(canvasId).evaluate((el, id) => {
    const rect = el.getBoundingClientRect();
    return {
      frame: JSON.parse(el.dataset.generatorRendered || 'null'),
      rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height, right: rect.right, bottom: rect.bottom }
    };
  }, canvasId);
}
async function waitFrame(predicate) {
  await page.waitForFunction(({ id, text }) => {
    const el = document.querySelector('[data-testid="' + id + '"]');
    const frame = JSON.parse(el?.dataset.generatorRendered || 'null');
    if (!frame || frame.waveform !== 'sawtooth') return false;
    if (text === 'zero') return frame.t === 0 && frame.referencePhase === 0;
    if (text === 'advance') return Number.isFinite(frame.t) && frame.t > 0;
    return true;
  }, { id: canvasId, text: predicate });
  return readFrame();
}
function heatAt(t, amplitude, resistance, frequency) {
  const cyclesAndPhase = t * frequency;
  const completed = Math.floor(cyclesAndPhase + 1e-10);
  const phase = Math.max(0, Math.min(1, cyclesAndPhase - completed));
  const primitive = 4 * phase * phase * phase / 3 - 2 * phase * phase + phase;
  return amplitude * amplitude / (resistance * frequency) * (completed / 3 + primitive);
}
function verifyFrame(frame, inputs, label) {
  assert.ok(frame && typeof frame === 'object', label + ' must expose the actual rendered E07 frame');
  assert.equal(frame.waveform, 'sawtooth', label + ' must remain on the exact authored sawtooth preset');
  const t = Number(frame.t);
  const phase = Number(frame.referencePhase);
  const n = inputs.turnsN, B = inputs.magneticB, S = inputs.coilAreaS, f = inputs.freqHz, R = inputs.loadR;
  const amplitude = n * B * S * (2 * Math.PI * f);
  const phaseFromClock = t * f - Math.floor(t * f);
  const expectedLoad = amplitude * (2 * phase - 1);
  const expectedSource = amplitude * Math.sin(2 * Math.PI * phase);
  const expectedFlux = B * S * Math.cos(2 * Math.PI * phase);
  const expectedRms = Math.abs(amplitude) / Math.sqrt(3);
  const expectedCurrent = expectedLoad / R;
  const expectedPInstant = expectedLoad * expectedLoad / R;
  const expectedPAverage = expectedRms * expectedRms / R;
  const expectedHeat = heatAt(t, amplitude, R, f);
  for (const [key, actual, expected] of [
    ['time-derived phase', phase, phaseFromClock],
    ['NBSω load amplitude', frame.uPeakV, amplitude],
    ['synthetic sawtooth load u(φ)', frame.uInstV, expectedLoad],
    ['reference coil emf e(φ)', frame.sourceEmfV, expectedSource],
    ['reference coil flux Φ(φ)', frame.fluxWb, expectedFlux],
    ['independent RMS |Um|/√3', frame.uRmsV, expectedRms],
    ['load current u/R', frame.currentA, expectedCurrent],
    ['instantaneous heat u²/R', frame.pInstW, expectedPInstant],
    ['cycle-average heat Urms²/R', frame.pAvgW, expectedPAverage],
    ['cumulative analytic sawtooth heat', frame.jouleHeatJ, expectedHeat]
  ]) {
    assert.ok(close(Number(actual), expected), label + ' ' + key + ': got ' + actual + ', expected ' + expected);
  }
  return {
    t,
    phase,
    expected: { uPeakV: amplitude, uInstV: expectedLoad, sourceEmfV: expectedSource, fluxWb: expectedFlux,
      uRmsV: expectedRms, currentA: expectedCurrent, pInstW: expectedPInstant, pAvgW: expectedPAverage,
      jouleHeatJ: expectedHeat },
    rendered: {
      t,
      uInstV: Number(frame.uInstV),
      uRmsV: Number(frame.uRmsV),
      sourceEmfV: Number(frame.sourceEmfV),
      fluxWb: Number(frame.fluxWb),
      currentA: Number(frame.currentA),
      pInstW: Number(frame.pInstW),
      pAvgW: Number(frame.pAvgW),
      jouleHeatJ: Number(frame.jouleHeatJ)
    }
  };
}
async function screenshot(label) {
  const filename = hostName + '-' + label + '.png';
  const bytes = await page.screenshot({ path: path.join(out, filename) });
  screenshots.push({ file: filename, sha256: createHash('sha256').update(bytes).digest('hex') });
}
async function nativePanelInput() {
  if (offline) {
    const toggle = page.getByTestId('sf-toggle-parameters');
    if (await toggle.count()) {
      if (await toggle.getAttribute('aria-expanded') === 'false') await toggle.click();
    }
  }
  const slider = page.getByTestId(paramTestId('magneticB'));
  await slider.waitFor({ state: 'visible' });
  assert.equal(await slider.getAttribute('type'), 'range');
  const range = await slider.evaluate(el => ({ min: el.min, max: el.max, step: el.step, tag: el.tagName.toLowerCase() }));
  assert.deepEqual(range, { min: '0', max: '2', step: '0.1', tag: 'input' },
    'E07 magneticB must remain an actual bounded native range control at the authored 0.1 T step');
  const initial = Number(await slider.inputValue());
  assert.ok(close(initial, 0.5), 'authored sawtooth starts at B=0.5 T');
  await page.evaluate(() => {
    window.__pfE07SawtoothNativeEvents = [];
    document.addEventListener('input', e => {
      const el = e.target;
      if (el instanceof HTMLInputElement && el.dataset.testid === (location.protocol === 'file:' ? 'sf-param-magneticB' : 'param-slider-magneticB')) {
        window.__pfE07SawtoothNativeEvents.push({ type: 'input', trusted: e.isTrusted, value: el.value });
      }
    }, true);
    document.addEventListener('change', e => {
      const el = e.target;
      if (el instanceof HTMLInputElement && el.dataset.testid === (location.protocol === 'file:' ? 'sf-param-magneticB' : 'param-slider-magneticB')) {
        window.__pfE07SawtoothNativeEvents.push({ type: 'change', trusted: e.isTrusted, value: el.value });
      }
    }, true);
  });
  await slider.focus();
  await page.keyboard.press('ArrowRight');
  await page.waitForFunction(id => Number(document.querySelector('[data-testid="' + id + '"]')?.value) === 0.6, paramTestId('magneticB'));
  const events = await page.evaluate(() => window.__pfE07SawtoothNativeEvents || []);
  assert.ok(events.some(e => e.type === 'input' && e.trusted && Number(e.value) === 0.6),
    'the 0.5→0.6 T edit must be produced by a genuine trusted keyboard event on the native range input');
  assert.ok(close(Number(await slider.inputValue()), 0.6), 'native B edit must persist in the actual editor');
  return { initial, actual: 0.6, control: paramTestId('magneticB'), range, events };
}

try {
  assert.ok(!offline || fs.existsSync(fixture), 'missing disconnected sawtooth HTML fixture: ' + fixture);
  const url = offline
    ? pathToFileURL(path.resolve(fixture)).href
    : site.origin + '/PhysForge/?model=' + encodeURIComponent(modelId);
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  if (offline) {
    await page.locator('[data-preset-id="' + presetId + '"]').click();
  } else {
    await page.waitForFunction(id =>
      document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === id, modelId);
    await page.getByTestId('preset-select').selectOption(presetId);
  }
  let loaded = await waitFrame('zero');
  assert.ok(loaded.rect.width > 100 && loaded.rect.height > 100,
    'the actual sawtooth drawing canvas must be visible and sized');
  const panel = await nativePanelInput();
  report.nativeEvents = panel.events;
  const values = {};
  for (const key of ['turnsN', 'magneticB', 'coilAreaS', 'freqHz', 'loadR']) {
    values[key] = Number(await page.getByTestId(paramTestId(key)).inputValue());
  }
  assert.deepEqual(values, { turnsN: 10, magneticB: 0.6, coilAreaS: 0.2, freqHz: 2, loadR: 10 });
  report.inputs = { authored: { turnsN: 10, magneticB: 0.5, coilAreaS: 0.2, freqHz: 2, loadR: 10 },
    afterGenuineNativeEdit: values, edit: panel };
  loaded = await waitFrame('zero');
  assert.ok(close(loaded.frame.t, 0), 'native initial-state input must leave the model at t=0');
  report.resetAtZeroAfterNativeInput = true;
  report.samples.push({ label: 'edited-initial-phase-zero', ...verifyFrame(loaded.frame, values, 'edited-initial-phase-zero') });
  await screenshot('native-input-initial');

  if (offline) {
    const note = await page.getByTestId('sf-generator-readouts').innerText();
    assert.ok(note.includes('独立教学波形') && note.includes('不是该线圈直接输出'),
      'disconnected UI must explicitly distinguish the synthetic teaching waveform from the physical coil output');
    report.visibleExplanation = { hostText: note };
  } else {
    report.visibleExplanation = {
      source: 'canvas screenshot retained for visual review; rendered readback and independent source/load equations are machine-checked',
      distinction: 'rendered sawtooth load and sinusoidal reference emf/flux are separately checked'
    };
  }

  const step = offline ? page.getByRole('button', { name: '单步' }) : page.getByTestId('btn-step');
  assert.ok(await step.isVisible(), 'actual native single-step control must be available for bounded phase sampling');
  let current = loaded.frame;
  let preWrap = null, postWrap = null;
  for (let i = 1; i <= 60; i++) {
    const beforeT = Number(current.t);
    await step.click();
    await page.waitForFunction(({ id, oldT }) => {
      const f = JSON.parse(document.querySelector('[data-testid="' + id + '"]')?.dataset.generatorRendered || 'null');
      return f && Number.isFinite(f.t) && f.t > oldT + 1e-10;
    }, { id: canvasId, oldT: beforeT });
    const next = (await readFrame()).frame;
    const checked = verifyFrame(next, values, 'step-' + String(i).padStart(2, '0'));
    report.samples.push({ label: 'step-' + String(i).padStart(2, '0'), ...checked });
    const previousPhase = Number(current.referencePhase);
    const nextPhase = Number(next.referencePhase);
    if (previousPhase > 0.9 && nextPhase < 0.1) {
      preWrap = current;
      postWrap = next;
      break;
    }
    current = next;
  }
  assert.ok(preWrap && postWrap,
    'actual fixed steps must reach and cross one sawtooth period boundary within the bounded 60-step observation window');
  assert.ok(preWrap.uInstV > 0 && postWrap.uInstV < 0,
    'the authored ideal endpoint jump must go from positive pre-wrap load voltage to negative post-wrap load voltage');
  const sawtoothAmplitude = values.turnsN * values.magneticB * values.coilAreaS * 2 * Math.PI * values.freqHz;
  const phaseDelta = (1-preWrap.referencePhase)+postWrap.referencePhase;
  assert.ok(close(preWrap.sourceEmfV,sawtoothAmplitude*Math.sin(2*Math.PI*preWrap.referencePhase))&&
    close(postWrap.sourceEmfV,sawtoothAmplitude*Math.sin(2*Math.PI*postWrap.referencePhase))&&
    Math.abs(postWrap.sourceEmfV-preWrap.sourceEmfV)<=2*Math.PI*sawtoothAmplitude*phaseDelta+1e-7,
    'actual coil samples obey one continuous sine across measured finite times; only the synthetic load jumps');
  const expectedPreWrap = sawtoothAmplitude * (2 * Number(preWrap.referencePhase) - 1);
  const expectedPostWrap = sawtoothAmplitude * (2 * Number(postWrap.referencePhase) - 1);
  assert.ok(close(preWrap.uInstV, expectedPreWrap) && close(postWrap.uInstV, expectedPostWrap),
    'actual samples immediately before and after the discontinuity must match independent one-sided phase values');
  assert.ok(Math.abs(preWrap.uInstV-sawtoothAmplitude)<=2*sawtoothAmplitude*phaseDelta+1e-7&&
    Math.abs(postWrap.uInstV+sawtoothAmplitude)<=2*sawtoothAmplitude*phaseDelta+1e-7,
    'distance from the ideal load endpoints is bounded by the actual measured phase increment');
  const signedSamples = report.samples.filter(s => s.label === 'step-08' || s.label === 'step-23');
  assert.equal(signedSamples.length, 2, 'sampled phase evidence must include both opposite-sign source/load states');
  assert.ok(signedSamples[0].rendered.sourceEmfV > 0 && signedSamples[0].rendered.uInstV < 0,
    'on the first quadrant sample, source emf and synthetic sawtooth load have distinct signs');
  assert.ok(signedSamples[1].rendered.sourceEmfV < 0 && signedSamples[1].rendered.uInstV > 0,
    'on the third quadrant sample, source emf and synthetic sawtooth load have distinct signs');
  const period = 1 / values.freqHz;
  const completedCycle = report.samples.map(s=>s.rendered).reduce((a,b)=>Math.abs(a.t-period)<=Math.abs(b.t-period)?a:b);
  assert.ok(close(completedCycle.t, period, 1e-6), 'the final bounded sample must be one complete authored period after reset');
  const expectedOneCycleHeat = (values.turnsN * values.magneticB * values.coilAreaS * 2 * Math.PI * values.freqHz) ** 2 /
    (3 * values.loadR * values.freqHz);
  assert.ok(close(completedCycle.jouleHeatJ, expectedOneCycleHeat),
    'over one complete period, measured analytic heat must equal Urms²/R × T with Urms=|Um|/√3');
  assert.ok(report.samples.length >= 25, 'the audit must retain actual bounded phase samples, not just the endpoints');
  await screenshot('one-period-endpoint-jump');
  assert.deepEqual(errors, [], 'no browser errors, console errors or unapproved network requests');
  report.errors = errors;
  report.status = 'PASS_SCOPED_E07_SAWTOOTH_NATIVE_PARAMETER_INPUT';
  report.phaseCoverage = {
    sampleCount: report.samples.length,
    firstQuadrantOppositeSigns: true,
    thirdQuadrantOppositeSigns: true,
    actualPreAndPostWrap: { pre: Number(preWrap.referencePhase), post: Number(postWrap.referencePhase), observedVoltageDelta: preWrap.uInstV - postWrap.uInstV, analyticOneSidedJump: 2 * sawtoothAmplitude },
    meanVoltageByExactSymmetricIntegral: 0,
    rmsByExactIntegral: 'abs(Um)/sqrt(3)',
    averagePower: 'Urms^2/R',
    onePeriodHeat: expectedOneCycleHeat
  };
  fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  console.log('E07 SAWTOOTH ' + hostName.toUpperCase() + ' REAL NATIVE INPUT + ONE-PERIOD PHYSICS: PASS');
} catch(error){
  report.status='HOLD';report.error=String(error.stack??error);
  fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
  throw error;
} finally {
  await context.close();
  if (typeof browser.close === 'function') await browser.close();
  if (site) await new Promise((resolve, reject) => site.server.close(error => error ? reject(error) : resolve()));
}