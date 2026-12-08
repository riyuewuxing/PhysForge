import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const root = process.cwd();
const dist = path.join(root, 'apps/web/dist');
const out = path.join(root, 'artifacts/dot-direct-e06-classroom-damping');
const exportsDir = path.join(out, 'singlefile');
const viewport = { width: 1440, height: 900 };
const preset = 'eddy-solid-vs-slotted-pendulum';
const presetSpec = {
  id: preset,
  pendulumLengthL: 1.0,
  solidDampingGamma: 2.4,
  slottedDampingGamma: 0.06,
  initialAngleDeg: 35
};
const selected = process.argv[2] || 'both';
assert.ok(['web', 'offline', 'both'].includes(selected), 'use web, offline, or both');
const runWeb = selected !== 'offline';
const runOffline = selected !== 'web';
const canvasId = variant => variant === 'offline' ? 'sf-canvas' : 'simulation-canvas';
const traceType = ['pointerdown','pointerup','click','keydown','input','change','submit'];

const report = {
  source: process.env.GITHUB_SHA || execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
  createdAt: new Date().toISOString(),
  scope: 'One ideal low-energy classroom equivalent eddy-damping comparison only; no physical apparatus or hardware. This is a scoped audit candidate, not full E06 acceptance.',
  selectedPreset: preset,
  sourceContract: {
    independentModelLaw: 'thetaDot=omega; omegaDot=-(g/L)sin(theta)-2 gamma f(theta) omega; heatDot=2 gamma f(theta) L^2 omega^2',
    overlapLaw: 'f=1 for |theta|<=0.35 rad; f=0.05 for |theta|>=0.45 rad; smoothstep transition between',
    controls: 'actual object-local solid-board gamma value input, constrained by the existing 0..4 s^-1 / 0.2 s^-1 schema; initial-only editing'
  },
  exports: {},
  runs: {},
  initialParity: {},
  screenshots: [],
  nativeEvents: {},
  errors: [],
  externalRequests: [],
  failedResponses: [],
  status: 'RUNNING'
};
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
function near(actual, expected, label, tolerance) {
  assert.ok(Number.isFinite(actual) && Math.abs(actual - expected) <= tolerance,
    label + ': expected ' + expected + ', got ' + actual + ' (tol ' + tolerance + ')');
}
function overlap(theta) {
  const a = Math.abs(theta);
  if (a <= 0.35) return 1;
  if (a >= 0.45) return 0.05;
  const u = (a - 0.35) / 0.1;
  return 1 - 0.95 * u * u * (3 - 2 * u);
}
function derivative(y, gamma, length) {
  const theta = y[0], omega = y[1], k = 2 * gamma * overlap(theta);
  return [omega,
    -(9.8 / length) * Math.sin(theta) - k * omega,
    k * length * length * omega * omega];
}
function rk4Step(y, h, gamma, length) {
  const add = (a, b, scale) => a.map((value, i) => value + scale * b[i]);
  const k1 = derivative(y, gamma, length);
  const k2 = derivative(add(y, k1, h / 2), gamma, length);
  const k3 = derivative(add(y, k2, h / 2), gamma, length);
  const k4 = derivative(add(y, k3, h), gamma, length);
  return y.map((value, i) => value + h * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]) / 6);
}
function integrate(gamma, length, angleDeg, time) {
  const steps = Math.max(1, Math.ceil(time / 0.00025));
  const h = time / steps;
  let y = [angleDeg * Math.PI / 180, 0, 0];
  for (let i = 0; i < steps; i++) y = rk4Step(y, h, gamma, length);
  return {
    angleDeg: y[0] * 180 / Math.PI,
    omega: y[1],
    heatSpecific: y[2],
    energySpecific: 0.5 * length * length * y[1] * y[1] + 9.8 * length * (1 - Math.cos(y[0]))
  };
}
function energyAtRest(length, angleDeg) {
  return 9.8 * length * (1 - Math.cos(angleDeg * Math.PI / 180));
}
async function capture(page, id, name) {
  const pageBytes = await page.screenshot({ path: path.join(out, name + '.png'), animations: 'disabled' });
  const canvasBytes = await page.getByTestId(id).screenshot({ path: path.join(out, name + '-canvas.png'), animations: 'disabled' });
  report.screenshots.push(
    { file: name + '.png', bytes: pageBytes.length, sha256: sha256(pageBytes) },
    { file: name + '-canvas.png', bytes: canvasBytes.length, sha256: sha256(canvasBytes) }
  );
}
async function readFrame(page, id) {
  return page.getByTestId(id).evaluate(el => JSON.parse(el.dataset.eddyRendered || 'null'));
}
async function openRun(browser, site, variant, htmlFile) {
  const offline = variant === 'offline';
  const id = canvasId(variant);
  const context = await browser.newContext({
    viewport, locale: 'zh-CN', hasTouch: false, offline, serviceWorkers: 'block'
  });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  await page.addInitScript(types => {
    window.__pfE06NativeEvents = [];
    for (const type of types) document.addEventListener(type, event => {
      const target = event.target instanceof Element ? event.target : null;
      const marked = target?.closest('[data-testid]');
      window.__pfE06NativeEvents.push({
        type: event.type,
        trusted: event.isTrusted,
        key: event.key || null,
        testid: marked?.getAttribute('data-testid') || null,
        targetTag: target?.tagName || null,
        value: target && 'value' in target ? target.value : null
      });
    }, true);
  }, traceType);
  page.on('pageerror', error => report.errors.push(variant + ': ' + error.message));
  page.on('console', message => {
    if (message.type() === 'error') report.errors.push(variant + ': ' + message.text());
  });
  page.on('request', request => {
    if (/^https?:/i.test(request.url()) &&
      (offline || !request.url().startsWith(site.origin + '/'))) {
      report.externalRequests.push(variant + ': ' + request.url());
    }
  });
  page.on('response', response => {
    if (response.status() >= 400) report.failedResponses.push(variant + ': ' + response.status() + ' ' + response.url());
  });
  try {
    const url = offline ? pathToFileURL(htmlFile).href : site.origin + '/PhysForge/?model=em-eddy-vortex-field';
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    if (offline) {
      await page.getByTestId('singlefile-shell').waitFor();
      assert.equal(await page.getByTestId('singlefile-shell').getAttribute('data-model-id'), 'em-eddy-vortex-field');
      await page.locator('[data-preset-id="' + preset + '"]').click();
    } else {
      await page.waitForFunction(() =>
        document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === 'em-eddy-vortex-field');
      await page.getByTestId('preset-select').selectOption(preset);
    }
    await page.waitForFunction(({ canvas, expected }) => {
      const el = document.querySelector('[data-testid="' + canvas + '"]');
      const frame = JSON.parse(el?.dataset.eddyRendered || 'null');
      return frame && frame.t === 0 && frame.mode === 'eddy-damping-compare' &&
        frame.pendulumLengthL === expected.pendulumLengthL &&
        frame.solidDampingGamma === expected.solidDampingGamma &&
        frame.slottedDampingGamma === expected.slottedDampingGamma &&
        frame.initialAngleDeg === expected.initialAngleDeg;
    }, { canvas: id, expected: presetSpec });
    return { context, page, canvasId: id, variant, offline };
  } catch (error) {
    await context.close();
    throw error;
  }
}
async function inspectHitTest(page, testid, canvasIdValue, label) {
  const button = page.getByTestId(testid);
  await button.waitFor({ state: 'visible' });
  const geometry = await button.evaluate((el, canvasTestId) => {
    const r = el.getBoundingClientRect();
    const c = document.querySelector('[data-testid="' + canvasTestId + '"]')?.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    const hit = document.elementFromPoint(x, y);
    return {
      text: (el.textContent || '').trim(),
      rect: { left: r.left, top: r.top, width: r.width, height: r.height, right: r.right, bottom: r.bottom },
      center: { x, y },
      insideCanvas: !!c && x >= c.left && x <= c.right && y >= c.top && y <= c.bottom,
      exactNativeHit: hit === el || el.contains(hit),
      hitTag: hit?.tagName || null,
      hitTestId: hit?.closest('[data-testid]')?.getAttribute('data-testid') || null,
      visible: !el.hidden && !!(r.width && r.height)
    };
  }, canvasIdValue);
  assert.ok(geometry.visible && geometry.insideCanvas && geometry.exactNativeHit,
    label + ' is a visible, unobstructed native button over the simulation canvas: ' + JSON.stringify(geometry));
  return geometry;
}
async function editSolidDamping(run) {
  const buttonId = 'direct-scalar-solid-board-damping';
  const button = run.page.getByTestId(buttonId);
  const solidBefore = await inspectHitTest(run.page, buttonId, run.canvasId, run.variant + ' solid-board local control');
  const slotBefore = await inspectHitTest(run.page, 'direct-scalar-slotted-board-damping', run.canvasId, run.variant + ' slotted-board local control');
  assert.match(solidBefore.text, /整块铜板/);
  assert.match(slotBefore.text, /开槽铜板/);
  await capture(run.page, run.canvasId, run.variant + '-stock-t0');
  await button.click();
  assert.equal(await button.getAttribute('aria-expanded'), 'true', 'object-local editor opens from its actual rendered button');
  const input = run.page.getByTestId('direct-scalar-value-solidDampingGamma');
  await input.waitFor({ state: 'visible' });
  const prior = await readFrame(run.page, run.canvasId);
  await input.click();
  await input.press('Control+A');
  await input.pressSequentially('4.2');
  assert.equal(await input.evaluate(el => el.validity.valid), false, 'out-of-schema gamma is rejected by native input validity');
  const invalidFrame = await readFrame(run.page, run.canvasId);
  assert.equal(invalidFrame.solidDampingGamma, prior.solidDampingGamma, 'invalid scalar cannot mutate the model');
  await input.press('Control+A');
  await input.pressSequentially('1.6');
  assert.equal(await input.evaluate(el => el.validity.valid), true, 'gamma 1.6 s^-1 is on the declared 0.2-step schema');
  const trustedTargetKey = await input.evaluate(el => el.dataset.testid);
  assert.equal(trustedTargetKey, 'direct-scalar-value-solidDampingGamma');
  await input.press('Enter');
  await run.page.waitForFunction(({ canvas, value }) => {
    const frame = JSON.parse(document.querySelector('[data-testid="' + canvas + '"]')?.dataset.eddyRendered || 'null');
    return frame && frame.t === 0 && frame.solidDampingGamma === value;
  }, { canvas: run.canvasId, value: 1.6 });
  const edited = await readFrame(run.page, run.canvasId);
  assert.equal(edited.slottedDampingGamma, presetSpec.slottedDampingGamma, 'unselected slotted-board coefficient remains unchanged');
  assert.equal(edited.pendulumLengthL, presetSpec.pendulumLengthL, 'pendulum length remains unchanged');
  assert.equal(edited.initialAngleDeg, presetSpec.initialAngleDeg, 'common initial release angle remains unchanged');
  near(edited.solidAngleDeg, prior.solidAngleDeg, run.variant + ' edit preserves solid initial angle', 1e-10);
  near(edited.slottedAngleDeg, prior.slottedAngleDeg, run.variant + ' edit preserves slotted initial angle', 1e-10);
  near(edited.solidOmega, 0, run.variant + ' solid starts from rest', 1e-12);
  near(edited.slottedOmega, 0, run.variant + ' slotted starts from rest', 1e-12);
  near(edited.solidHeatSpecific, 0, run.variant + ' solid initial dissipated heat', 1e-12);
  near(edited.slottedHeatSpecific, 0, run.variant + ' slotted initial dissipated heat', 1e-12);
  const slider = run.page.getByTestId(run.offline ? 'sf-param-solidDampingGamma' : 'param-slider-solidDampingGamma');
  assert.equal(await slider.inputValue(), '1.6', 'ordinary parameter inspector reads the object-local edit back');
  const initialEnergy = energyAtRest(presetSpec.pendulumLengthL, presetSpec.initialAngleDeg);
  near(edited.solidEnergySpecific, initialEnergy, run.variant + ' solid initial energy', 1e-10);
  near(edited.slottedEnergySpecific, initialEnergy, run.variant + ' slotted initial energy', 1e-10);
  assert.ok(Math.abs(edited.solidResidualSpecific) < 1e-8 && Math.abs(edited.slottedResidualSpecific) < 1e-8,
    run.variant + ' both one-kilogram specific-energy ledgers close at t=0');
  await capture(run.page, run.canvasId, run.variant + '-edited-t0');
  const events = await run.page.evaluate(() => window.__pfE06NativeEvents || []);
  const trusted = events.filter(event => event.trusted);
  assert.ok(trusted.some(event => event.type === 'pointerdown' && event.testid === buttonId),
    run.variant + ' trace records trusted native pointer input on the actual scalar button');
  assert.ok(trusted.some(event => event.type === 'keydown' && event.testid === 'direct-scalar-value-solidDampingGamma'),
    run.variant + ' trace records trusted native keyboard entry into the scalar input');
  assert.ok(trusted.some(event => event.type === 'submit'),
    run.variant + ' trace records actual native form submit');
  report.nativeEvents[run.variant] = trusted;
  return { initial: prior, edited, initialEnergy, solidButton: solidBefore, slottedButton: slotBefore };
}
async function verifyPlayback(run) {
  const play = run.page.getByTestId(run.offline ? 'sf-play-pause' : 'btn-play-pause').first();
  await play.click();
  await run.page.waitForFunction(canvas => {
    const frame = JSON.parse(document.querySelector('[data-testid="' + canvas + '"]')?.dataset.eddyRendered || 'null');
    return frame && frame.t >= 1.95;
  }, run.canvasId, { timeout: 15000 });
  const advanced = await readFrame(run.page, run.canvasId);
  assert.ok(advanced.t >= 1.95 && advanced.t <= 2.25,
    run.variant + ' ordinary-speed playback reached the planned short 2-second classroom window: ' + advanced.t);
  const solidButton = run.page.getByTestId('direct-scalar-solid-board-damping');
  const slottedButton = run.page.getByTestId('direct-scalar-slotted-board-damping');
  await solidButton.waitFor({ state: 'hidden' });
  assert.equal(await slottedButton.isVisible(), false, run.variant + ' advanced-history state hides both initial-only scalar editors');
  await play.click();
  await run.page.waitForTimeout(100);
  const paused = await readFrame(run.page, run.canvasId);
  await run.page.waitForTimeout(100);
  const stable = await readFrame(run.page, run.canvasId);
  near(stable.t, paused.t, run.variant + ' pause stops the physical clock', 1e-12);
  const expectedSolid = integrate(1.6, presetSpec.pendulumLengthL, presetSpec.initialAngleDeg, stable.t);
  const expectedSlotted = integrate(presetSpec.slottedDampingGamma, presetSpec.pendulumLengthL, presetSpec.initialAngleDeg, stable.t);
  near(stable.solidAngleDeg, expectedSolid.angleDeg, run.variant + ' solid angle against independent RK4', 0.003);
  near(stable.solidOmega, expectedSolid.omega, run.variant + ' solid angular speed against independent RK4', 0.00008);
  near(stable.solidHeatSpecific, expectedSolid.heatSpecific, run.variant + ' solid dissipated heat against independent RK4', 0.0001);
  near(stable.solidEnergySpecific, expectedSolid.energySpecific, run.variant + ' solid mechanical energy against independent RK4', 0.0001);
  near(stable.slottedAngleDeg, expectedSlotted.angleDeg, run.variant + ' slotted angle against independent RK4', 0.003);
  near(stable.slottedOmega, expectedSlotted.omega, run.variant + ' slotted angular speed against independent RK4', 0.00008);
  near(stable.slottedHeatSpecific, expectedSlotted.heatSpecific, run.variant + ' slotted dissipated heat against independent RK4', 0.0001);
  near(stable.slottedEnergySpecific, expectedSlotted.energySpecific, run.variant + ' slotted mechanical energy against independent RK4', 0.0001);
  const initialEnergy = energyAtRest(presetSpec.pendulumLengthL, presetSpec.initialAngleDeg);
  assert.ok(Math.abs(stable.solidResidualSpecific) < 1e-6 && Math.abs(stable.slottedResidualSpecific) < 1e-6,
    run.variant + ' both engine energy+heat residuals remain within the source invariant');
  assert.ok(stable.solidEnergySpecific < stable.slottedEnergySpecific &&
    stable.solidHeatSpecific > stable.slottedHeatSpecific,
    run.variant + ' lower-damping slotted board retains more mechanical energy and dissipates less heat');
  near(stable.solidEnergySpecific + stable.solidHeatSpecific, initialEnergy,
    run.variant + ' independent solid energy+heat balance', 1e-6);
  near(stable.slottedEnergySpecific + stable.slottedHeatSpecific, initialEnergy,
    run.variant + ' independent slotted energy+heat balance', 1e-6);
  await capture(run.page, run.canvasId, run.variant + '-paused-2s');
  if (run.offline) await run.page.getByRole('button', { name: '复位', exact: true }).click();
  else await run.page.getByTestId('btn-reset').first().click();
  await run.page.waitForFunction(canvas => {
    const frame = JSON.parse(document.querySelector('[data-testid="' + canvas + '"]')?.dataset.eddyRendered || 'null');
    return frame && frame.t === 0;
  }, run.canvasId);
  const reset = await readFrame(run.page, run.canvasId);
  assert.equal(reset.solidDampingGamma, 1.6, run.variant + ' reset preserves the edited model parameter');
  near(reset.solidAngleDeg, presetSpec.initialAngleDeg, run.variant + ' reset restores solid initial angle', 1e-10);
  near(reset.slottedAngleDeg, presetSpec.initialAngleDeg, run.variant + ' reset restores slotted initial angle', 1e-10);
  near(reset.solidHeatSpecific, 0, run.variant + ' reset clears solid dissipated history', 1e-12);
  near(reset.slottedHeatSpecific, 0, run.variant + ' reset clears slotted dissipated history', 1e-12);
  await solidButton.waitFor({ state: 'visible' });
  await slottedButton.waitFor({ state: 'visible' });
  await capture(run.page, run.canvasId, run.variant + '-reset-t0');
  report.runs[run.variant] = {
    editedGamma: [2.4, 1.6],
    pausedAt: stable.t,
    observed: {
      solid: { angleDeg: stable.solidAngleDeg, omega: stable.solidOmega, energySpecific: stable.solidEnergySpecific, heatSpecific: stable.solidHeatSpecific, residual: stable.solidResidualSpecific },
      slotted: { angleDeg: stable.slottedAngleDeg, omega: stable.slottedOmega, energySpecific: stable.slottedEnergySpecific, heatSpecific: stable.slottedHeatSpecific, residual: stable.slottedResidualSpecific }
    },
    independentRK4: { solid: expectedSolid, slotted: expectedSlotted },
    initialOnlyAndReset: 'PASS'
  };
  return stable;
}
async function exportFixture(file) {
  const result = spawnSync(process.execPath, [
    'apps/singlefile-exporter/export.mjs',
    '--model', 'em-eddy-vortex-field',
    '--preset', preset,
    '--out', file
  ], { cwd: root, encoding: 'utf8', timeout: 240000, maxBuffer: 8 * 1024 * 1024 });
  if (result.error || result.status !== 0) {
    throw new Error('single-file export failed: ' + String(result.stderr || result.stdout || result.error || 'unknown error').slice(-3000));
  }
  const bytes = fs.readFileSync(file);
  return { file: path.relative(root, file), bytes: bytes.length, sha256: sha256(bytes) };
}
async function runVariant(browser, site, variant, htmlFile) {
  const run = await openRun(browser, site, variant, htmlFile);
  try {
    const before = await readFrame(run.page, run.canvasId);
    assert.equal(before.t, 0);
    near(before.solidAngleDeg, presetSpec.initialAngleDeg, variant + ' authored solid starting angle', 1e-10);
    near(before.slottedAngleDeg, presetSpec.initialAngleDeg, variant + ' authored slotted starting angle', 1e-10);
    near(before.solidOmega, 0, variant + ' authored solid release from rest', 1e-12);
    near(before.slottedOmega, 0, variant + ' authored slotted release from rest', 1e-12);
    const edit = await editSolidDamping(run);
    const after = await verifyPlayback(run);
    report.runs[variant] = { ...report.runs[variant], initialEnergy: edit.initialEnergy, stock: edit.initial, editedT0: edit.edited };
    return { frame: after, edit };
  } finally {
    const errors = await run.page.evaluate(() => window.__pfE06NativeEvents || []);
    report.nativeEvents[variant] = errors.filter(event => event.trusted);
    await run.context.close();
  }
}
async function main() {
  assert.ok(fs.existsSync(path.join(dist, 'index.html')), 'apps/web/dist/index.html is required; build the approved public Web artifact first');
  fs.mkdirSync(out, { recursive: true });
  fs.mkdirSync(exportsDir, { recursive: true });
  let htmlFile = null;
  if (runOffline) {
    htmlFile = path.join(exportsDir, preset + '.html');
    report.exports[preset] = await exportFixture(htmlFile);
  }
  const site = runWeb ? await startDistServer() : null;
  const browser = await launchBrowser();
  try {
    const outputs = {};
    if (runWeb) outputs.web = await runVariant(browser, site, 'web', htmlFile);
    if (runOffline) outputs.offline = await runVariant(browser, site, 'offline', htmlFile);
    if (outputs.web && outputs.offline) {
      const a = outputs.web.edit.edited, b = outputs.offline.edit.edited;
      for (const key of ['t','solidDampingGamma','slottedDampingGamma','pendulumLengthL','initialAngleDeg',
        'solidAngleDeg','slottedAngleDeg','solidOmega','slottedOmega','solidEnergySpecific','slottedEnergySpecific',
        'solidHeatSpecific','slottedHeatSpecific','solidResidualSpecific','slottedResidualSpecific']) {
        near(a[key], b[key], 'Web/file edited t=0 parity.' + key, 1e-10);
      }
      report.initialParity[preset] = { scope: 'initial condition immediately after trusted native scalar edit only', matchedKeys: [
        't','solidDampingGamma','slottedDampingGamma','pendulumLengthL','initialAngleDeg','solidAngleDeg','slottedAngleDeg',
        'solidOmega','slottedOmega','solidEnergySpecific','slottedEnergySpecific','solidHeatSpecific','slottedHeatSpecific',
        'solidResidualSpecific','slottedResidualSpecific'
      ] };
    }
    assert.deepEqual(report.errors, []);
    assert.deepEqual(report.externalRequests, []);
    assert.deepEqual(report.failedResponses, []);
    report.status = 'PASS_SCOPED';
  } catch (error) {
    report.status = 'FAIL';
    report.error = String(error.stack || error);
    throw error;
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
