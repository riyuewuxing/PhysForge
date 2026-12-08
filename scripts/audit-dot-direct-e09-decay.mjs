// Scoped E09 passive-RLC retry audit for only the two still-pending damped regimes.
// The underdamped Web/file row already passed and is reused, not rerun. This does not claim full E09/A–G acceptance,
// does not rerun the documented LC stocks, and never selects driven or excluded modes.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { execFileSync, spawnSync } from 'node:child_process';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const runMode = process.argv[2] || 'web';
if (!['web', 'offline', 'both'].includes(runMode)) {
  throw new Error('Usage: node scripts/audit-dot-direct-e09-decay.mjs [web|offline|both]');
}
const source = process.env.GITHUB_SHA || execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const createdAt = () => new Date().toISOString();
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const fixture = process.env.PF_E09_LC_OFFLINE_HTML || 'artifacts/direct-offline-html/lc.html';
const model = 'em-lc-rlc-oscillation';
const canvasId = runMode === 'offline' ? 'sf-canvas' : 'simulation-canvas';
const paramId = (offline, key) => (offline ? 'sf-param-' : 'param-slider-') + key;
const offline = runMode === 'offline';
const out = 'artifacts/dot-direct-e09-decay-' + (offline ? 'offline' : 'web');
const report = {
  source, createdAt: createdAt(), host: offline ? 'disconnected file:// fixture' : 'served public web build',
  fixture: offline ? fixture : null, status: 'RUNNING', scope: [],
  scopeNotes: {
    model: 'E09 passive idealized RLC decay only; classroom circuit representation, not equipment design',
    excluded: 'No isolated S03 or other excluded module was read or exercised.',
    geometry: 'NOT_APPLICABLE: schematic circuit; only actual SI scalars are edited, no fictitious component drag',
    skippedAndNotRepeated: ['rlc-damped-decay', 'lc-free-energy-exchange', 'lc-lossless-resonance', 'lc-lossless-detuned', 'lc-zero-excitation',
      'rlc-series-resonance-peak', 'rlc-detuned-driven'],
    formalAcceptance: 'Scoped browser receipt only; not full E09/A–G signoff and no hardware claim.'
  },
  reusedEvidence: [{
    preset: 'rlc-damped-decay', runId: 48071882354, artifactId: 16172162550,
    hosts: ['web', 'file'], originalImageCount: 22,
    status: 'parent-verified PASS; reused without replay'
  }],
  sourceContract: null, rows: [], images: [], errors: [], runtimeErrors: [], externalRequests: [], failedResponses: []
};
const directKeys = ['resistanceR', 'inductanceH', 'capacitanceF', 'initialChargeC'];
const hiddenNumericKeys = ['driveVoltAmpUm', 'driveOmega'];
const presets = [
  {
    id: 'rlc-damped-decay',
    stock: { mode: 'rlc-damped', inductanceH: .25, capacitanceF: .1, resistanceR: .8, initialChargeC: .5 },
    edits: [{ key: 'initialChargeC', value: .6 }, { key: 'resistanceR', value: 1.2 }],
    expectedRegime: 1,
    reason: 'R remains below the underdamped boundary after the edit'
  },
  {
    id: 'rlc-critical-decay',
    stock: { mode: 'rlc-damped', inductanceH: .25, capacitanceF: .25, resistanceR: 2, initialChargeC: .5 },
    edits: [{ key: 'initialChargeC', value: .6 }, { key: 'inductanceH', value: .2 }, { key: 'capacitanceF', value: .2 }],
    expectedRegime: 2,
    reason: 'L and C change together while R/(2L)=1/sqrt(LC)=5 s^-1 remains exactly critical'
  },
  {
    id: 'rlc-overdamped-decay',
    stock: { mode: 'rlc-damped', inductanceH: .25, capacitanceF: .25, resistanceR: 3, initialChargeC: .5 },
    edits: [{ key: 'initialChargeC', value: .6 }, { key: 'resistanceR', value: 3.4 }],
    expectedRegime: 3,
    reason: 'edited R remains above the overdamped boundary'
  }
];
const selectedPresets = presets.filter(preset => preset.expectedRegime >= 2);

function near(actual, expected, label, absTol = 1e-6, relTol = 2e-6) {
  assert.ok(Number.isFinite(actual) && Number.isFinite(expected) &&
    Math.abs(actual - expected) <= absTol + relTol * Math.abs(expected),
    label + ': expected ' + expected + ', observed ' + actual +
    ', tolerance ' + (absTol + relTol * Math.abs(expected)));
}
function sourceContract() {
  const paths = [
    'simulations/em-lc-rlc-oscillation/plugin.ts',
    'simulations/em-lc-rlc-oscillation/engine.ts',
    'simulations/em-lc-rlc-oscillation/presets.ts',
    'simulations/em-lc-rlc-oscillation/criticalClassroom.ts',
    'simulations/em-lc-rlc-oscillation/overdampedClassroom.ts'
  ];
  const src = Object.fromEntries(paths.map(file => [file, fs.readFileSync(path.join(process.cwd(), file), 'utf8')]));
  const plugin = src[paths[0]], engine = src[paths[1]], presetSource = src[paths[2]];
  const facts = {
    threeTargetStocks: presets.every(p => presetSource.includes("id: '" + p.id + "'") || presetSource.includes("id:'" + p.id + "'")),
    objectLocalGroupIsLayerScoped: plugin.includes("id:'lc-circuit',label:'电振荡参数',requiredLayer:'circuit'"),
    passiveModeExposesOnlyPhysicalNumbers: plugin.includes("p.mode==='rlc-damped'") &&
      plugin.includes("?['capacitanceF','inductanceH','resistanceR','initialChargeC']"),
    passiveModeHasNoInventedGeometryHandle: plugin.includes("getControlHandles:(s,p)=>p.mode==='rlc-ac-resonance'&&s.t===0"),
    engineUsesPassiveRLCInputs: engine.includes("R:p.mode==='lc-undamped'?0:Math.max(0,p.resistanceR)") &&
      engine.includes('alpha=R/(2*L)'),
    engineClassifiesCriticalAndOverdamped: engine.includes('Math.abs(alpha-w0)<=1e-12*Math.max(1,alpha,w0)') &&
      engine.includes('if(alpha>w0)return {naturalPeriod,dampingRegime:3}'),
    dampedCapacitanceStepIsScoped: plugin.includes("field.key==='capacitanceF'?{...field,step:.01}:field"),
    criticalStockIsDistinctlyGuarded: src[paths[3]].includes('p.inductanceH!==.25') &&
      src[paths[3]].includes('s.dampingRegime!==2'),
    overdampedStockIsDistinctlyGuarded: src[paths[4]].includes('discriminant>0') &&
      src[paths[4]].includes('Use the product of roots to avoid cancellation')
  };
  for (const [key, ok] of Object.entries(facts)) assert.ok(ok, 'E09 source contract: ' + key);
  return {
    facts,
    files: Object.fromEntries(paths.map(file => [file, { sha256: hash(Buffer.from(src[file])) }]))
  };
}
function classify(p) {
  const alpha = p.resistanceR / (2 * p.inductanceH);
  const omega0 = 1 / Math.sqrt(p.inductanceH * p.capacitanceF);
  if (p.resistanceR === 0) return { regime: 0, alpha, omega0 };
  if (Math.abs(alpha - omega0) <= 1e-12 * Math.max(1, alpha, omega0))
    return { regime: 2, alpha, omega0 };
  return { regime: alpha > omega0 ? 3 : 1, alpha, omega0 };
}
function response(p, t) {
  const { regime, alpha, omega0 } = classify(p);
  const q0 = p.initialChargeC;
  let q, i, dampedPeriod = null, roots = null;
  if (regime === 1) {
    const omegaD = Math.sqrt(omega0 * omega0 - alpha * alpha);
    const z = omegaD * t;
    const envelope = Math.exp(-alpha * t);
    q = q0 * envelope * (Math.cos(z) + alpha / omegaD * Math.sin(z));
    i = -q0 * omega0 * omega0 / omegaD * envelope * Math.sin(z);
    dampedPeriod = 2 * Math.PI / omegaD;
  } else if (regime === 2) {
    const envelope = Math.exp(-alpha * t);
    q = q0 * (1 + alpha * t) * envelope;
    i = -q0 * alpha * alpha * t * envelope;
  } else if (regime === 3) {
    const delta = Math.sqrt(alpha * alpha - omega0 * omega0);
    const slow = omega0 * omega0 / (alpha + delta);
    const fast = alpha + delta;
    const denom = fast - slow;
    const a = q0 * fast / denom;
    const b = -q0 * slow / denom;
    q = a * Math.exp(-slow * t) + b * Math.exp(-fast * t);
    i = -slow * a * Math.exp(-slow * t) - fast * b * Math.exp(-fast * t);
    roots = { slowPerS: slow, fastPerS: fast };
  } else throw new Error('This audit accepts only positive-resistance damped RLC states');
  return { t, q, i, energyElectricJ: q * q / (2 * p.capacitanceF),
    energyMagneticJ: .5 * p.inductanceH * i * i,
    dampedPeriod, roots, regime, alpha, omega0 };
}
function integrateJoule(p, t, steps = 4096) {
  assert.equal(steps % 2, 0);
  if (t === 0 || p.resistanceR === 0) return 0;
  const h = t / steps;
  let sum = 0;
  for (let n = 0; n <= steps; n++) {
    const current = response(p, n * h).i;
    const weight = n === 0 || n === steps ? 1 : n % 2 === 0 ? 2 : 4;
    sum += weight * p.resistanceR * current * current;
  }
  return sum * h / 3;
}
function assertRenderedParameters(s, p, label) {
  assert.equal(s.mode, p.mode, label + ' mode');
  for (const key of ['inductanceH', 'capacitanceF', 'resistanceR', 'initialChargeC']) {
    near(s[key], p[key], label + ' rendered ' + key, 1e-11, 1e-11);
  }
  near(s.uDriveV, 0, label + ' passive RLC has no applied source voltage');
}
function assertPhysicsSample(s, p, label) {
  assertRenderedParameters(s, p, label);
  const c = classify(p), expected = response(p, s.t), initialEnergy = p.initialChargeC ** 2 / (2 * p.capacitanceF);
  assert.equal(c.regime, s.dampingRegime, label + ' independently classified damping regime');
  near(s.dampingRegime, c.regime, label + ' damping class', 0, 0);
  near(s.chargeQ, expected.q, label + ' exact damped charge solution');
  near(s.currentI, expected.i, label + ' exact damped current solution');
  near(s.energyElectricJ, expected.energyElectricJ, label + ' electric-field energy');
  near(s.energyMagneticJ, expected.energyMagneticJ, label + ' magnetic-field energy');
  near(s.totalEmEnergyJ, expected.energyElectricJ + expected.energyMagneticJ, label + ' total stored EM energy');
  near(s.jouleHeatJ, integrateJoule(p, s.t), label + ' independently integrated Joule heat', 2e-6, 3e-6);
  near(s.sourceWorkJ, 0, label + ' passive circuit has zero source work');
  near(s.energyResidualJ, 0, label + ' stored energy + heat closes initial-energy ledger', 2e-6, 3e-6);
  near(s.uCapV, expected.q / p.capacitanceF, label + ' capacitor voltage');
  near(s.uResV, p.resistanceR * expected.i, label + ' resistor voltage');
  near(s.uIndV, -p.resistanceR * expected.i - expected.q / p.capacitanceF,
    label + ' inductor voltage from Kirchhoff loop law');
  near(s.uDriveV, 0, label + ' source voltage');
  near(s.lossPowerW, p.resistanceR * expected.i * expected.i, label + ' Joule heating power');
  near(s.drivePowerW, 0, label + ' source power');
  near(s.naturalPeriod, 2 * Math.PI / c.omega0, label + ' undamped natural time scale');
  if (c.regime === 1) {
    near(s.dampedPeriod, expected.dampedPeriod, label + ' true damped oscillation period');
    assert.ok(expected.dampedPeriod > 0, label + ' underdamped period is finite and positive');
  } else {
    assert.equal(Object.hasOwn(s, 'dampedPeriod'), false, label + ' non-oscillatory regimes do not claim a damped period');
  }
  if (s.t > 0) assert.ok(s.currentI < 0, label + ' passive release from positive q0 has negative current before its first current zero');
  if (c.regime >= 2) assert.ok(s.chargeQ > 0, label + ' critical/overdamped charge remains positive');
  return { t: s.t, q: s.chargeQ, i: s.currentI, totalEmEnergyJ: s.totalEmEnergyJ,
    jouleHeatJ: s.jouleHeatJ, energyResidualJ: s.energyResidualJ, dampingRegime: s.dampingRegime };
}
async function capture(page, row, out, label) {
  const file = row.preset + '-' + label + '.png';
  const bytes = await page.screenshot({ path: path.join(out, file), animations: 'disabled' });
  const item = { file, sha256: hash(bytes), bytes: bytes.length, capturedAt: createdAt(), preset: row.preset };
  row.images.push(item);
  report.images.push(item);
}
async function frame(page, offline) {
  return page.getByTestId(offline ? 'sf-canvas' : 'simulation-canvas').evaluate(el => ({
    state: JSON.parse(el.dataset.lcRendered || 'null'),
    view: JSON.parse(el.dataset.lcView || 'null'),
    rect: (() => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; })()
  }));
}
async function modeSelect(page, offline) {
  let select;
  if (offline) {
    const panel = page.getByTestId('sf-parameter-panel');
    const label = panel.getByText('振荡模式', { exact: true });
    await label.waitFor({ state: 'attached' });
    assert.equal(await label.count(), 1, 'offline E09 native mode selector label');
    select = label.locator('xpath=..').locator('select');
  } else select = page.getByLabel('振荡模式', { exact: true });
  await select.waitFor({ state: 'attached' });
  assert.equal(await select.count(), 1, 'E09 has one discrete mode selector');
  assert.equal(await select.evaluate(el => el.tagName), 'SELECT');
  return select;
}
async function input(page, offline, key) {
  if (key === 'mode') return (await modeSelect(page, offline)).inputValue();
  const el = page.getByTestId(paramId(offline, key));
  await el.waitFor({ state: 'attached' });
  return Number(await el.inputValue());
}
async function readParams(page, offline, expected) {
  const active = directKeys;
  for (const key of active) assert.equal(await page.getByTestId(paramId(offline, key)).count(), 1,
    'active passive-RLC native parameter ' + key);
  for (const key of hiddenNumericKeys) assert.equal(await page.getByTestId(paramId(offline, key)).count(), 0,
    'driven-only input ' + key + ' stays hidden in passive RLC mode');
  const result = {};
  for (const key of directKeys) {
    const el = page.getByTestId(paramId(offline, key));
    const meta = await el.evaluate(e => ({ value: Number(e.value), type: e.type, min: e.min, max: e.max, step: e.step, disabled: e.disabled }));
    assert.equal(meta.type, 'range', key + ' remains a native bounded input');
    assert.equal(meta.disabled, false, key + ' is available in the passive decay mode');
    result[key] = meta.value;
    if (expected && Object.hasOwn(expected, key)) near(meta.value, expected[key], 'native slider ' + key, 1e-9, 1e-9);
  }
  return result;
}
async function openGroup(page) {
  const trigger = page.getByTestId('direct-scalar-lc-circuit');
  await trigger.waitFor({ state: 'visible' });
  const anchor = page.getByTestId('direct-scalar-value-inductanceH');
  if (!(await anchor.isVisible().catch(() => false))) await trigger.click();
  await anchor.waitFor({ state: 'visible' });
  for (const key of directKeys) assert.equal(await page.getByTestId('direct-scalar-value-' + key).count(), 1,
    'object-local initial parameter editor ' + key);
  for (const key of hiddenNumericKeys) assert.equal(await page.getByTestId('direct-scalar-value-' + key).count(), 0,
    'no drive editor is offered in passive decay mode: ' + key);
  for (const key of ['chargeQ', 'currentI', 'energyElectricJ', 'energyMagneticJ', 'totalEmEnergyJ', 'jouleHeatJ'])
    assert.equal(await page.getByTestId('direct-scalar-value-' + key).count(), 0,
      'derived observation is never an editable direct scalar: ' + key);
  return trigger;
}
async function screenshotBeforeEdit(page, row, out, key) {
  await capture(page, row, out, 'before-' + key);
}
async function applyScalar(page, offline, row, out, item) {
  const trigger = page.getByTestId('direct-scalar-lc-circuit');
  const editor = page.getByTestId('direct-scalar-value-' + item.key);
  if (!(await editor.isVisible().catch(() => false))) {
    if (!(await trigger.isVisible().catch(() => false))) throw new Error('initial-only direct scalar group disappeared at t=0');
    await trigger.click();
    await editor.waitFor({ state: 'visible' });
  }
  const before = await editor.evaluate(e => ({ value: Number(e.value), min: Number(e.min), max: Number(e.max), step: e.step, type: e.type }));
  assert.equal(before.type, 'number', item.key + ' uses a numeric object-local editor');
  assert.ok(Number.isFinite(before.min) && Number.isFinite(before.max) && before.min <= before.max,
    item.key + ' has finite schema bounds');
  await editor.fill(String(item.value));
  assert.equal(await editor.evaluate(e => e.validity.valid), true, item.key + ' edit respects authored range/step');
  const apply = editor.locator('xpath=..').getByRole('button', { name: '应用', exact: true });
  await screenshotBeforeEdit(page, row, out, 'edit-' + item.key);
  const at = createdAt();
  await apply.click();
  await page.waitForFunction(({ canvas, key, value, file }) => {
    const c = document.querySelector('[data-testid="' + canvas + '"]');
    const s = JSON.parse(c?.dataset.lcRendered || 'null');
    const p = document.querySelector('[data-testid="' + (file ? 'sf-param-' : 'param-slider-') + key + '"]');
    return s && s.t === 0 && p && Math.abs(Number(p.value) - value) < 1e-9;
  }, { canvas: offline ? 'sf-canvas' : 'simulation-canvas', key: item.key, value: item.value, file: offline }, { timeout: 5000 });
  const actual = await readParams(page, offline);
  near(actual[item.key], item.value, 'post-apply native slider ' + item.key, 1e-9, 1e-9);
  const state = (await frame(page, offline)).state;
  assertPhysicsSample({ ...state, t: 0 }, currentParams(actual, row.mode), row.preset + ' post-edit t=0');
  row.interactions.push({ type: 'object-local numeric edit', key: item.key, previous: before.value,
    value: actual[item.key], timestamp: at, confirmedAt: createdAt(), timePolicy: 'initial-only, current t=0' });
  await capture(page, row, out, 'after-' + item.key);
}
function currentParams(values, mode) {
  return { mode, inductanceH: values.inductanceH, capacitanceF: values.capacitanceF,
    resistanceR: values.resistanceR, initialChargeC: values.initialChargeC, driveVoltAmpUm: 0 };
}
async function auditOne(browser, site, offline, spec, out) {
  const row = {
    preset: spec.id, mode: 'rlc-damped', expectedRegime: spec.expectedRegime,
    rationale: spec.reason, status: 'RUNNING', openedAt: createdAt(), images: [], interactions: [], timeline: {}
  };
  report.rows.push(row);
  let ctx = null;
  try {
    ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1,
      locale: 'zh-CN', offline, serviceWorkers: 'block' });
    const page = await ctx.newPage();
    page.setDefaultTimeout(15000);
    const errorStart = report.runtimeErrors.length, requestStart = report.externalRequests.length, responseStart = report.failedResponses.length;
    page.on('pageerror', error => report.runtimeErrors.push(offline ? 'file/' + spec.id + ': ' + error.message : 'web/' + spec.id + ': ' + error.message));
    page.on('console', message => { if (message.type() === 'error') report.runtimeErrors.push((offline ? 'file/' : 'web/') + spec.id + ': ' + message.text()); });
    page.on('request', request => {
      if (/^https?:/i.test(request.url()) && (!site || !request.url().startsWith(site.origin + '/')))
        report.externalRequests.push((offline ? 'file/' : 'web/') + spec.id + ': ' + request.url());
    });
    page.on('response', response => {
      if (response.status() >= 400) report.failedResponses.push((offline ? 'file/' : 'web/') +
        spec.id + ': ' + response.status() + ' ' + response.url());
    });
    if (offline) {
      await page.goto(pathToFileURL(path.resolve(fixture)).href, { waitUntil: 'domcontentloaded' });
      await page.locator('[data-preset-id="' + spec.id + '"]').click();
      assert.equal(await page.getByTestId('singlefile-shell').getAttribute('data-model-id'), model);
    } else {
      await page.goto(site.origin + '/PhysForge/?model=' + encodeURIComponent(model), { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(id => document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === id, model);
      await page.getByTestId('preset-select').selectOption(spec.id);
    }
    const canvas = offline ? 'sf-canvas' : 'simulation-canvas';
    await page.waitForFunction(id => {
      const s = JSON.parse(document.querySelector('[data-testid="' + id + '"]')?.dataset.lcRendered || 'null');
      return s && s.t === 0;
    }, canvas, { timeout: 15000 });
    const mode = await (await modeSelect(page, offline)).inputValue();
    assert.equal(mode, spec.stock.mode, spec.id + ' actual native mode selection');
    const stockInputs = await readParams(page, offline, spec.stock);
    let state = (await frame(page, offline)).state;
    assertPhysicsSample({ ...state, t: 0 }, currentParams(stockInputs, mode), spec.id + ' authored stock initial frame');
    assert.equal(classify(currentParams(stockInputs, mode)).regime, spec.expectedRegime, spec.id + ' stock regime');
    row.stock = { inputs: stockInputs, state: {
      t: state.t, chargeQ: state.chargeQ, currentI: state.currentI, dampingRegime: state.dampingRegime,
      energyElectricJ: state.energyElectricJ, energyMagneticJ: state.energyMagneticJ,
      initialEnergyJ: state.initialEnergyJ, sourceWorkJ: state.sourceWorkJ
    } };
    row.timeline.stockSelectedAt = createdAt();
    await capture(page, row, out, 'stock');
    await openGroup(page);
    row.directControlContract = { group: 'lc-circuit', layer: 'circuit',
      numericInputs: directKeys.slice(), noGeometryHandle: true, noEditableDerivedObservations: true };
    for (const edit of spec.edits) {
      await applyScalar(page, offline, row, out, edit);
    }
    const params = currentParams(await readParams(page, offline), mode);
    const independent = classify(params);
    assert.equal(independent.regime, spec.expectedRegime, spec.id + ' edited inputs preserve their intended distinct regime');
    assert.equal(await (await modeSelect(page, offline)).inputValue(), mode, 'passive mode selector remains discrete');
    state = (await frame(page, offline)).state;
    assertPhysicsSample({ ...state, t: 0 }, params, spec.id + ' edited t=0');
    row.editedParameters = params;
    row.regimeWitness = { expectedRegime: spec.expectedRegime, independentlyComputed: independent,
      renderedRegime: state.dampingRegime, classPreservedAfterEditing: true };
    row.initialAfterEdit = { t: 0, chargeQ: state.chargeQ, currentI: state.currentI,
      energyElectricJ: state.energyElectricJ, energyMagneticJ: state.energyMagneticJ,
      totalEmEnergyJ: state.totalEmEnergyJ, initialEnergyJ: state.initialEnergyJ,
      sourceWorkJ: state.sourceWorkJ, energyResidualJ: state.energyResidualJ };
    await capture(page, row, out, 'edited-t0');
    row.timeline.playStartedAt = createdAt();
    const play = page.getByTestId(offline ? 'sf-play-pause' : 'btn-play-pause').first();
    await play.waitFor({ state: 'visible' });
    await play.click();
    await page.waitForFunction(id => JSON.parse(document.querySelector('[data-testid="' + id + '"]')?.dataset.lcRendered || 'null')?.t > .03,
      canvas, { timeout: 8000 });
    const directGroup = page.getByTestId('direct-scalar-lc-circuit');
    await directGroup.waitFor({ state: 'hidden', timeout: 4000 });
    row.timeline.firstDynamicAt = createdAt();
    const samples = await page.evaluate(({ id }) => new Promise(resolve => {
      const seen = [], start = performance.now(); let last = -Infinity;
      const tick = () => {
        const s = JSON.parse(document.querySelector('[data-testid="' + id + '"]')?.dataset.lcRendered || 'null');
        if (s && Number.isFinite(s.t) && s.t > last + 1e-10) {
          seen.push({ capturedAtUnixMs: Date.now(), performanceMs: performance.now(), state: s });
          last = s.t;
        }
        if (seen.length >= 8 || performance.now() - start >= 2500) resolve(seen);
        else requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }), { id: canvas });
    assert.ok(samples.length >= 6, spec.id + ' records multiple distinct actual rendered states while playing: ' + samples.length);
    for (let i = 0; i < samples.length; i++) {
      if (i > 0) assert.ok(samples[i].state.t > samples[i - 1].state.t, spec.id + ' actual time increases through animation');
      row.dynamicChecks = row.dynamicChecks || [];
      row.dynamicChecks.push(assertPhysicsSample(samples[i].state, params, spec.id + ' actual rendered sample ' + i));
    }
    assert.ok(samples.at(-1).state.t >= .08 && samples.at(-1).state.t < .4,
      spec.id + ' sample window is real, short, and pre-first-crossing: ' + samples.at(-1).state.t);
    if (spec.expectedRegime >= 2) {
      assert.ok(samples.every(sample => sample.state.chargeQ > 0),
        spec.id + ' nonoscillatory teaching trace has no charge zero crossing in this interval');
    }
    row.dynamicSamples = samples;
    row.timeline.samplesFinishedAt = createdAt();
    await capture(page, row, out, 'playing-sample-window');
    await play.click();
    const paused = (await frame(page, offline)).state;
    const freezeBefore = paused.t;
    await page.waitForTimeout(140);
    const afterFreeze = (await frame(page, offline)).state;
    near(afterFreeze.t, freezeBefore, spec.id + ' native pause freezes actual simulation time', 1e-10, 0);
    assert.equal(await directGroup.isVisible().catch(() => false), false,
      spec.id + ' initial-only direct scalars remain unavailable while paused at t>0');
    row.timeline.pausedAt = createdAt();
    row.paused = assertPhysicsSample(afterFreeze, params, spec.id + ' paused actual frame');
    await capture(page, row, out, 'paused');
    row.timeline.resetAt = createdAt();
    if (offline) await page.getByRole('button', { name: '复位', exact: true }).click();
    else await page.getByTestId('btn-reset').first().click();
    await page.waitForFunction(id => JSON.parse(document.querySelector('[data-testid="' + id + '"]')?.dataset.lcRendered || 'null')?.t === 0,
      canvas, { timeout: 8000 });
    const resetMode = await (await modeSelect(page, offline)).inputValue();
    assert.equal(resetMode, 'rlc-damped', spec.id + ' reset preserves discrete mode');
    const resetParams = currentParams(await readParams(page, offline, params), resetMode);
    state = (await frame(page, offline)).state;
    assertPhysicsSample({ ...state, t: 0 }, resetParams, spec.id + ' reset initial-state oracle');
    near(state.chargeQ, params.initialChargeC, spec.id + ' reset restores edited q0');
    near(state.currentI, 0, spec.id + ' reset restores rest initial current');
    near(state.jouleHeatJ, 0, spec.id + ' reset clears accumulated heat');
    near(state.sourceWorkJ, 0, spec.id + ' reset source work');
    assert.equal(state.dampingRegime, spec.expectedRegime, spec.id + ' reset preserves intended damping regime');
    await directGroup.waitFor({ state: 'visible', timeout: 4000 });
    await openGroup(page);
    const restoredDirectValues = {};
    for (const key of directKeys) {
      const editor = page.getByTestId('direct-scalar-value-' + key);
      const value = Number(await editor.inputValue());
      near(value, params[key], spec.id + ' reset restores direct scalar ' + key, 1e-9, 1e-9);
      restoredDirectValues[key] = value;
    }
    row.reset = { at: createdAt(), mode: resetMode, inputs: resetParams, directScalarValues: restoredDirectValues,
      t: state.t, chargeQ: state.chargeQ, currentI: state.currentI,
      energyElectricJ: state.energyElectricJ, energyMagneticJ: state.energyMagneticJ,
      totalEmEnergyJ: state.totalEmEnergyJ, jouleHeatJ: state.jouleHeatJ,
      dampingRegime: state.dampingRegime, directControlsRestored: true, editedInputsRetained: true };
    row.status = 'PASS_SCOPED';
    row.finishedAt = createdAt();
    await capture(page, row, out, 'reset');
    assert.equal(report.runtimeErrors.length, errorStart, spec.id + ' no page or console errors');
    assert.equal(report.externalRequests.length, requestStart, spec.id + ' no external network requests');
    assert.equal(report.failedResponses.length, responseStart, spec.id + ' no failed page responses');
  } catch (error) {
    row.status = 'FAIL';
    row.finishedAt = createdAt();
    row.error = String(error?.stack || error);
    try {
      if (ctx) {
        const pages = ctx.pages();
        if (pages[0]) await capture(pages[0], row, out, 'failure');
      }
    } catch {}
    report.errors.push(spec.id + ': ' + String(error?.message || error));
  } finally {
    if (ctx) await ctx.close();
  }
}
async function main() {
  if (!offline) assert.ok(fs.existsSync('apps/web/dist/index.html'), 'public runner supplies built web dist; this script does not build');
  else {
    assert.ok(fs.existsSync(fixture), 'existing disconnected E09 file fixture must be supplied; this script does not export/build it');
    const bytes = fs.readFileSync(fixture);
    report.fixture = { path: fixture, bytes: bytes.length, sha256: hash(bytes) };
  }
  fs.mkdirSync(out, { recursive: true });
  report.sourceContract = sourceContract();
  const site = offline ? null : await startDistServer();
  const browser = await launchBrowser();
  report.scope = selectedPresets.map(spec => spec.id);
  try {
    for (const spec of selectedPresets) await auditOne(browser, site, offline, spec, out);
    report.status = report.rows.length === selectedPresets.length && report.rows.every(row => row.status === 'PASS_SCOPED') &&
      report.errors.length === 0 && report.runtimeErrors.length === 0 &&
      report.externalRequests.length === 0 && report.failedResponses.length === 0 ? 'PASS_SCOPED' : 'FAIL';
  } finally {
    report.finishedAt = createdAt();
    fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
    await browser.close();
    if (site) await new Promise(resolve => site.server.close(resolve));
  }
  if (report.status !== 'PASS_SCOPED') throw new Error('Scoped E09 RLC decay audit status: ' + report.status);
}
if (runMode === 'both') {
  const childResults = {};
  for (const phase of ['web', 'offline']) {
    const result = spawnSync(process.execPath, [path.resolve(process.argv[1]), phase], { stdio: 'inherit', env: process.env });
    childResults[phase] = { status: result.status, error: result.error ? String(result.error) : null };
  }
  const read = p => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return null; } };
  const web = read('artifacts/dot-direct-e09-decay-web/report.json');
  const file = read('artifacts/dot-direct-e09-decay-offline/report.json');
  const passed = r => Boolean(r && r.status === 'PASS_SCOPED' && r.rows?.length === selectedPresets.length &&
    r.rows.every(x => x.status === 'PASS_SCOPED') && r.errors?.length === 0);
  let parityError = null;
  if (passed(web) && passed(file)) {
    const comparable = r => r.rows.map(x => ({ preset: x.preset, mode: x.mode,
      editedParameters: x.editedParameters, expectedRegime: x.expectedRegime,
      initialAfterEdit: x.initialAfterEdit,
      reset: {
        mode: x.reset.mode, inputs: x.reset.inputs, directScalarValues: x.reset.directScalarValues,
        t: x.reset.t, chargeQ: x.reset.chargeQ, currentI: x.reset.currentI,
        energyElectricJ: x.reset.energyElectricJ, energyMagneticJ: x.reset.energyMagneticJ,
        totalEmEnergyJ: x.reset.totalEmEnergyJ, jouleHeatJ: x.reset.jouleHeatJ,
        dampingRegime: x.reset.dampingRegime, directControlsRestored: x.reset.directControlsRestored,
        editedInputsRetained: x.reset.editedInputsRetained
      } }));
    try { assert.deepEqual(comparable(web), comparable(file), 'Web and file direct inputs, t=0 physics, damping class and reset parity'); }
    catch (error) { parityError = String(error?.stack || error); }
  }
  const summary = {
    source, createdAt: createdAt(), scope: selectedPresets.map(x => x.id),
    status: Object.values(childResults).every(x => x.status === 0) && passed(web) && passed(file) && !parityError
      ? 'PASS_SCOPED' : 'FAIL',
    parity: parityError ? { status: 'FAIL', error: parityError } : passed(web) && passed(file)
      ? { status: 'PASS_SCOPED', basis: 'identical real native parameter readbacks, t=0 state, regime and reset; each host independently checked against analytic transient and Joule integral' }
      : { status: 'NOT_PASSED' },
    childResults, reusedEvidence: web?.reusedEvidence || file?.reusedEvidence || [],
    webReport: 'artifacts/dot-direct-e09-decay-web/report.json',
    offlineReport: 'artifacts/dot-direct-e09-decay-offline/report.json',
    webStatus: web?.status || 'NO_REPORT', offlineStatus: file?.status || 'NO_REPORT',
    webRows: web?.rows?.length || 0, offlineRows: file?.rows?.length || 0,
    constraints: 'No rebuild, Actions, excluded module, driven-mode case, hardware claim or formal A–G signoff.'
  };
  fs.mkdirSync('artifacts/dot-direct-e09-decay', { recursive: true });
  fs.writeFileSync('artifacts/dot-direct-e09-decay/summary.json', JSON.stringify(summary, null, 2));
  if (summary.status !== 'PASS_SCOPED') process.exitCode = 1;
  console.log('E09 passive RLC damped/critical/overdamped browser audit: ' + summary.status);
} else {
  try { await main(); }
  catch (error) {
    report.status = 'FAIL'; report.error = String(error?.stack || error); report.finishedAt = createdAt();
    fs.mkdirSync(out, { recursive: true });
    fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
    console.error(error); process.exitCode = 1;
  }
}
