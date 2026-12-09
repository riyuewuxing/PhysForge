import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const root = process.cwd();
const dist = path.join(root, 'apps/web/dist');
const out = path.join(root, 'artifacts/dot-direct-m02-similar-triangle');
const exportsDir = path.join(out, 'singlefile');
const viewport = { width: 1440, height: 900 };
const modelId = 'mech-dynamic-equilibrium';
const preset = 'similar-triangle-support';
const desiredAngleDeg = 50;
const handleRadius = 1.48;
const classroomG = 9.8;
const report = {
  source: process.env.GITHUB_SHA || execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
  createdAt: new Date().toISOString(),
  scope: 'M02 single authored ideal smooth-incline / horizontal-pull free-body example; no hemisphere suspension, apparatus construction, real load-bearing advice, or dynamics claim',
  modelId,
  preset,
  hosts: {},
  parity: {},
  images: [],
  errors: [],
  externalRequests: [],
  failedResponses: [],
  status: 'RUNNING'
};
const hash = bytes => createHash('sha256').update(bytes).digest('hex');

const expectedSourceBlobs = {
  'simulations/mech-dynamic-equilibrium/presets.ts': '05a9a0d399732fc47b7b915aee114b8ca2be4c40',
  'simulations/mech-dynamic-equilibrium/plugin.ts': '87f1a31ff8b45b9187bf3bf74c08fbce2ae53f9e',
  'simulations/mech-dynamic-equilibrium/engine.ts': '1920d32059de8bbe4dbce4937f3d4d0d81aed3a2',
  'simulations/mech-dynamic-equilibrium/PHYSICS_SPEC.md': 'e39e06b7d43bd02f4e4c809f73b3dcd845c56411',
  'apps/web/src/components/SimulationStage.tsx': '394e9b84b79fdc47fc95dab4ef760d79180f1648',
  'apps/web/src/components/RightControlPanel.tsx': '6a77cc6b45bfec5e07f01f0f8d90fcad9baa3730',
  'apps/singlefile-exporter/src/SingleFileApp.tsx': '74f424e5365e6eb3122b1888dd2774070136852e',
  'apps/singlefile-exporter/export.mjs': '0e8099e5bec793ccf75c72a2d57f983a6eec17bc',
  'packages/sim-sdk/src/visualKit.ts': 'fd2964fd757e77b2473f167a4df79a81a3540832',
  'packages/sim-sdk/src/controlHandles.ts': '27fb029fe8df212b028ec4f9c239353bfa63d46b',
  'packages/physics-core/src/units/index.ts': '09ec52faa39161c005d74ece6d6f991b726c88fe',
  'scripts/visual-audit.mjs': 'd16be8bfe52288d66dd30804c570b8ebee7d2c45'
};
function assertSourcePins() {
  for (const [file, expected] of Object.entries(expectedSourceBlobs)) {
    const actual = execFileSync('git', ['rev-parse', report.source + ':' + file], { encoding: 'utf8' }).trim();
    assert.equal(actual, expected, 'source drift at ' + file);
  }
  report.sourceBlobs = expectedSourceBlobs;
}

function assertNear(actual, expected, label, tolerance = 1e-8) {
  assert.ok(Number.isFinite(actual) && Math.abs(actual - expected) <= tolerance,
    label + ': expected ' + expected + ', got ' + actual + ' (tol ' + tolerance + ')');
}
function calcWorldHandle(angleDeg) {
  const a = angleDeg * Math.PI / 180;
  // M02 mode hemisphere-similar uses actual support normal u=(-sin(theta), cos(theta)),
  // anchored at the contact point O=(0,0), with native pull-angle radius 1.48.
  return { x: -handleRadius * Math.sin(a), y: handleRadius * Math.cos(a) };
}
function pointToPage(canvasBox, view, world) {
  const ppm = Math.min(view.width, view.height) * 0.24 * view.scale;
  const local = {
    x: view.width * 0.45 + view.offsetX + world.x * ppm,
    y: view.height * 0.5 + view.offsetY - world.y * ppm
  };
  return {
    x: canvasBox.x + local.x * canvasBox.width / view.width,
    y: canvasBox.y + local.y * canvasBox.height / view.height
  };
}
function forceOracle(mass, thetaDeg) {
  const mg = mass * classroomG;
  const theta = thetaDeg * Math.PI / 180;
  const normalN = mg / Math.cos(theta);
  const horizontalPullN = mg * Math.tan(theta);
  const components = {
    normal: { x: -Math.sin(theta) * normalN, y: Math.cos(theta) * normalN },
    horizontalPull: { x: horizontalPullN, y: 0 },
    gravity: { x: 0, y: -mg }
  };
  const residual = Math.hypot(
    components.normal.x + components.horizontalPull.x + components.gravity.x,
    components.normal.y + components.horizontalPull.y + components.gravity.y
  );
  return { mg, normalN, horizontalPullN, components, residual };
}
function numberFromReadout(text) {
  const match = String(text ?? '').match(/-?(?:\d+\.?\d*|\.\d+)/);
  assert.ok(match, 'read a finite rendered number from the inspector');
  const value = Number(match[0]);
  assert.ok(Number.isFinite(value));
  return value;
}
async function capture(page, canvasId, name) {
  const pageBytes = await page.screenshot({ path: path.join(out, name + '.png'), animations: 'disabled' });
  const canvasBytes = await page.getByTestId(canvasId).screenshot({
    path: path.join(out, name + '-canvas.png'), animations: 'disabled'
  });
  report.images.push(
    { file: name + '.png', sha256: hash(pageBytes), bytes: pageBytes.length },
    { file: name + '-canvas.png', sha256: hash(canvasBytes), bytes: canvasBytes.length }
  );
}
async function exportFixture(file) {
  const result = spawnSync(process.execPath, [
    'apps/singlefile-exporter/export.mjs',
    '--model', modelId,
    '--preset', preset,
    '--out', file
  ], { cwd: root, encoding: 'utf8', timeout: 240000, maxBuffer: 8 * 1024 * 1024 });
  if (result.error || result.status !== 0) {
    throw new Error('SingleFile export failed: ' +
      String(result.stderr || result.stdout || result.error || 'unknown exporter failure').slice(-3000));
  }
  const bytes = fs.readFileSync(file);
  return { file: path.relative(root, file), bytes: bytes.length, sha256: hash(bytes) };
}
async function readState(page, canvasId) {
  return page.getByTestId(canvasId).evaluate(el => JSON.parse(el.dataset.equilibriumRendered || 'null'));
}
async function readView(page, canvasId) {
  return page.getByTestId(canvasId).evaluate(el => JSON.parse(el.dataset.equilibriumViewport || 'null'));
}
async function openHost(browser, site, variant, file) {
  const offline = variant === 'file';
  const canvasId = offline ? 'sf-canvas' : 'simulation-canvas';
  const context = await browser.newContext({
    viewport, locale: 'zh-CN', hasTouch: false, offline, serviceWorkers: 'block'
  });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  page.on('pageerror', error => report.errors.push(variant + '/' + preset + ': ' + error.message));
  page.on('console', message => {
    if (message.type() === 'error') report.errors.push(variant + '/' + preset + ': ' + message.text());
  });
  page.on('request', request => {
    if (/^https?:/i.test(request.url()) &&
      (offline || !request.url().startsWith(site.origin + '/'))) {
      report.externalRequests.push(variant + '/' + preset + ': ' + request.url());
    }
  });
  page.on('response', response => {
    if (response.status() >= 400) {
      report.failedResponses.push(variant + '/' + preset + ': ' + response.status() + ' ' + response.url());
    }
  });
  try {
    const url = offline ? pathToFileURL(file).href : site.origin + '/PhysForge/?model=' + modelId;
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    if (offline) {
      await page.getByTestId('singlefile-shell').waitFor();
      assert.equal(await page.getByTestId('singlefile-shell').getAttribute('data-model-id'), modelId);
      await page.locator('[data-preset-id="' + preset + '"]').click();
    } else {
      await page.waitForFunction(id =>
        document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === id, modelId);
      await page.getByTestId('preset-select').selectOption(preset);
    }
    await page.waitForFunction(({ canvas }) => {
      const node = document.querySelector('[data-testid="' + canvas + '"]');
      const state = JSON.parse(node?.dataset.equilibriumRendered || 'null');
      return state && state.t === 0 && state.solutionDefined === 1 &&
        Number.isFinite(state.angleDeg) && Number.isFinite(state.force1) && Number.isFinite(state.force2);
    }, { canvas: canvasId });
    return { context, page, canvasId, offline, variant };
  } catch (error) {
    await context.close();
    throw error;
  }
}
async function readControls(run) {
  const panel = run.offline ? run.page.getByTestId('sf-parameter-panel') : run.page;
  const modeControl = run.offline ? panel.locator('select').first() : run.page.locator('#param-mode');
  const mode = await modeControl.inputValue();
  const testId = key => run.offline ? 'sf-param-' + key : 'param-slider-' + key;
  const mass = Number(await run.page.getByTestId(testId('mass')).inputValue());
  const sweep = Number(await run.page.getByTestId(testId('sweepAngleDeg')).inputValue());
  const autoSweep = run.page.locator('label').filter({ hasText: '连续准静态扫描' }).locator('input[type="checkbox"]');
  return { mode, mass, sweepAngleDeg: sweep, autoSweep: await autoSweep.isChecked() };
}
async function traceNativeGesture(run, startPage, targetPage) {
  const canvas = run.page.getByTestId(run.canvasId);
  await canvas.evaluate(el => {
    const trace = [];
    for (const type of ['pointerdown', 'gotpointercapture', 'pointermove', 'pointerup', 'lostpointercapture', 'pointercancel']) {
      el.addEventListener(type, event => {
        trace.push({
          type, isTrusted: event.isTrusted, pointerId: event.pointerId,
          pointerType: event.pointerType, clientX: event.clientX, clientY: event.clientY,
          offsetX: event.offsetX, offsetY: event.offsetY,
          hasCapture: el.hasPointerCapture(event.pointerId)
        });
      }, true);
    }
    window.__m02PointerTrace = trace;
  });
  const startHit = await run.page.evaluate(({ x, y, testId }) => {
    const canvas = document.querySelector('[data-testid="' + testId + '"]');
    return { targetIsCanvas: document.elementFromPoint(x, y) === canvas, rect: canvas?.getBoundingClientRect().toJSON() };
  }, { ...startPage, testId: run.canvasId });
  assert.equal(startHit.targetIsCanvas, true, run.variant + ': computed native angle-handle point is not obscured by another element');
  await run.page.mouse.move(startPage.x, startPage.y);
  await run.page.waitForFunction(testId =>
    document.querySelector('[data-testid="' + testId + '"]')?.style.cursor === 'pointer', run.canvasId);
  await run.page.mouse.down();
  await run.page.waitForFunction(testId => {
    const el = document.querySelector('[data-testid="' + testId + '"]');
    const down = window.__m02PointerTrace?.find(item => item.type === 'pointerdown');
    return down && el?.hasPointerCapture(down.pointerId);
  }, run.canvasId);
  const downTrace = await run.page.evaluate(() => window.__m02PointerTrace || []);
  const down = downTrace.find(item => item.type === 'pointerdown');
  assert.ok(down?.isTrusted && down.pointerType === 'mouse',
    run.variant + ': actual browser mouse pointerdown is trusted');
  assertNear(down.clientX, startPage.x, run.variant + ' down x', 1.5);
  assertNear(down.clientY, startPage.y, run.variant + ' down y', 1.5);
  await run.page.mouse.move(targetPage.x, targetPage.y, { steps: 12 });
  await run.page.waitForFunction(({ canvas, angle }) => {
    const state = JSON.parse(document.querySelector('[data-testid="' + canvas + '"]')?.dataset.equilibriumRendered || 'null');
    return state && state.t === 0 && Math.abs(state.angleDeg - angle) < 1e-9;
  }, { canvas: run.canvasId, angle: desiredAngleDeg });
  await run.page.mouse.up();
  await run.page.waitForFunction(testId => {
    const trace = window.__m02PointerTrace || [];
    return trace.some(item => item.type === 'pointerup') && trace.some(item => item.type === 'lostpointercapture');
  }, run.canvasId);
  const trace = await run.page.evaluate(() => window.__m02PointerTrace || []);
  const got = trace.find(item => item.type === 'gotpointercapture' && item.pointerId === down.pointerId);
  assert.ok(got?.isTrusted, run.variant + ': canvas acquired actual pointer capture during the native gesture');
  const up = trace.find(item => item.type === 'pointerup' && item.pointerId === down.pointerId);
  const lost = trace.find(item => item.type === 'lostpointercapture' && item.pointerId === down.pointerId);
  assert.ok(up?.isTrusted && lost?.isTrusted, run.variant + ': trusted release cleanly ends the direct gesture');
  const stillCaptured = await canvas.evaluate((el, id) => el.hasPointerCapture(id), down.pointerId);
  assert.equal(stillCaptured, false, run.variant + ': pointer capture is released after actual pointerup');
  return { startHit, down, got, up, lost, eventCount: trace.length };
}
async function qualifyHost(browser, site, variant, file) {
  const run = await openHost(browser, site, variant, file);
  try {
    const canvas = run.page.getByTestId(run.canvasId);
    const presetValue = variant === 'file' ?
      await run.page.locator('[data-preset-id="' + preset + '"]').getAttribute('data-preset-id') :
      await run.page.getByTestId('preset-select').inputValue();
    assert.equal(presetValue, preset, variant + ': exact authored preset selected');
    const controlsBefore = await readControls(run);
    assert.deepEqual(controlsBefore, {
      mode: 'hemisphere-similar', mass: 2, sweepAngleDeg: 30, autoSweep: true
    }, variant + ': exact smooth-incline stock parameters');
    const before = await readState(run.page, run.canvasId);
    assert.equal(before.t, 0);
    assert.equal(before.angleDeg, 30);
    assert.equal(before.requestedInitialAngleDeg, 30);
    assert.equal(before.initialAngleDeg, 30);
    const initialOracle = forceOracle(controlsBefore.mass, before.angleDeg);
    assert.equal(before.solutionDefined, 1);
    assertNear(before.force1, initialOracle.normalN, variant + ' stock normal support N');
    assertNear(before.force2, initialOracle.horizontalPullN, variant + ' stock horizontal pull F');
    assert.ok(before.netResidualN < 1e-10 && initialOracle.residual < 1e-10);
    assert.equal(await canvas.evaluate(el => el.dataset.equilibriumView), 'triangle');
    await capture(run.page, run.canvasId, variant + '-m02-similar-triangle-authored');

    const view = await readView(run.page, run.canvasId);
    const box = await canvas.boundingBox();
    assert.ok(view && box && Number.isFinite(view.scale) && view.width > 0 && view.height > 0);
    assertNear(view.width, box.width, variant + ' logical and CSS canvas width', 2);
    assertNear(view.height, box.height, variant + ' logical and CSS canvas height', 2);
    const startWorld = calcWorldHandle(before.angleDeg);
    const targetWorld = calcWorldHandle(desiredAngleDeg);
    const startPage = pointToPage(box, view, startWorld);
    const targetPage = pointToPage(box, view, targetWorld);
    assert.ok(startPage.x >= box.x && startPage.x <= box.x + box.width &&
      startPage.y >= box.y && startPage.y <= box.y + box.height,
      variant + ': actual geometry handle is inside the canvas');
    const gesture = await traceNativeGesture(run, startPage, targetPage);

    const after = await readState(run.page, run.canvasId);
    const controlsAfter = await readControls(run);
    assert.equal(after.t, 0, variant + ': M02 remains a quasistatic parameter solve, not an evolving trajectory');
    assert.equal(after.angleDeg, desiredAngleDeg);
    assert.equal(after.requestedInitialAngleDeg, desiredAngleDeg);
    assert.equal(after.initialAngleDeg, desiredAngleDeg);
    assert.equal(controlsAfter.mode, 'hemisphere-similar');
    assert.equal(controlsAfter.mass, controlsBefore.mass);
    assert.equal(controlsAfter.sweepAngleDeg, desiredAngleDeg,
      variant + ': true canvas geometry drag synchronizes the native angle input');
    assert.equal(controlsAfter.autoSweep, false,
      variant + ': the actual manual geometry edit disables continuous angle sweep');
    const afterOracle = forceOracle(controlsAfter.mass, after.angleDeg);
    assert.equal(after.solutionDefined, 1);
    assertNear(after.force1, afterOracle.normalN, variant + ' edited normal N=mg/cos(theta)');
    assertNear(after.force2, afterOracle.horizontalPullN, variant + ' edited horizontal pull F=mg*tan(theta)');
    assert.ok(after.force1 > 0 && after.force2 > 0,
      variant + ': frictionless support normal and horizontal pulling force retain their proper positive senses');
    assert.ok(after.netResidualN < 1e-10 && afterOracle.residual < 1e-10,
      variant + ': native solve preserves the original same-engine vector-equilibrium gate');
    const viewAfter = await readView(run.page, run.canvasId);
    for (const key of ['width', 'height', 'scale', 'offsetX', 'offsetY']) {
      assertNear(viewAfter[key], view[key], variant + ' angle input leaves camera ' + key + ' unchanged', 1e-9);
    }
    const readoutPrefix=run.offline?'sf-equilibrium-':'equilibrium-';
    const inspectorAngle=numberFromReadout(await run.page.getByTestId(readoutPrefix+'angleDeg').textContent());
    const inspectorN=numberFromReadout(await run.page.getByTestId(readoutPrefix+'force1').textContent());
    const inspectorF=numberFromReadout(await run.page.getByTestId(readoutPrefix+'force2').textContent());
    assertNear(inspectorAngle, desiredAngleDeg, variant + ' right-panel angle readout', 0.0006);
    assertNear(inspectorN, afterOracle.normalN, variant + ' right-panel normal readout', 0.0006);
    assertNear(inspectorF, afterOracle.horizontalPullN, variant + ' right-panel horizontal-pull readout', 0.0006);
    const sampleTime = after.t;
    assert.equal(sampleTime, 0, variant + ': actual readout state is still the initial quasistatic frame');
    const webPanelSampleTime = run.offline ? null :
      Number(await run.page.getByTestId('equilibrium-readouts').getAttribute('data-sample-time'));
    if (!run.offline) assert.equal(webPanelSampleTime, sampleTime, variant + ': Web readout panel and actual rendered frame remain synchronized');
    await capture(run.page, run.canvasId, variant + '-m02-similar-triangle-edited');
    report.hosts[variant] = {
      preset,
      initialParams: controlsBefore,
      initialState: before,
      initialIndependentForceOracle: initialOracle,
      geometryHandle: { id: 'pull-angle', requiredLayer: 'ropes', origin: { x: 0, y: 0 }, radius: handleRadius,
        startWorld, targetWorld, startPage, targetPage, trustedGesture: gesture },
      editedParams: controlsAfter,
      editedState: after,
      editedIndependentForceOracle: afterOracle,
      displayedReadbacks: { angle: inspectorAngle, normalN: inspectorN, horizontalPullN: inspectorF,
        renderedFrameTime: sampleTime, webPanelSampleTime },
      cameraBefore: view,
      cameraAfter: viewAfter,
      status: 'PASS_SCOPED'
    };
    return { before, after, initialOracle, afterOracle, controlsBefore, controlsAfter };
  } finally {
    await run.context.close();
  }
}
function compareHostValues(left, right, label) {
  for (const key of ['t', 'angleDeg', 'initialAngleDeg', 'requestedInitialAngleDeg', 'solutionDefined', 'force1', 'force2', 'netResidualN']) {
    assertNear(left[key], right[key], label + '.' + key, 1e-9);
  }
}
async function main() {
  assertSourcePins();
  assert.ok(fs.existsSync(path.join(dist, 'index.html')),
    'apps/web/dist/index.html is required; build must come from the approved public runner');
  fs.mkdirSync(out, { recursive: true });
  fs.mkdirSync(exportsDir, { recursive: true });
  const file = path.join(exportsDir, preset + '.html');
  report.offlineFixture = await exportFixture(file);
  const site = await startDistServer();
  const browser = await launchBrowser();
  try {
    let web;
    if(process.env.PF_M02_REUSABLE_WEB_REPORT){
      const raw=fs.readFileSync(process.env.PF_M02_REUSABLE_WEB_REPORT);
      const expected='d07208db788e170b390b25917d65955a5d6f310e79466a509ae217ef01cfcb66';
      assert.equal(createHash('sha256').update(raw).digest('hex'),expected,'exact previously verified Web JSON');
      const prior=JSON.parse(raw);
      const record=prior.hosts.web;
      assert.equal(prior.source,'1c144fb69601b72afcae4bc68731c413665791c1');
      assert.equal(record?.status,'PASS_SCOPED');
      assert.equal(record.preset,preset);
      report.hosts.web={...record,reused:{run:48191968604,reportSha256:expected,source:prior.source}};
      web={before:record.initialState,after:record.editedState,afterOracle:record.editedIndependentForceOracle};
    } else web=await qualifyHost(browser,site,'web',file);
    const offline = await qualifyHost(browser, site, 'file', file);
    compareHostValues(web.before, offline.before, 'Web/file authored free-body parity');
    compareHostValues(web.after, offline.after, 'Web/file geometry-edited free-body parity');
    assertNear(web.afterOracle.normalN, offline.afterOracle.normalN, 'Web/file independently solved normal force', 1e-9);
    assertNear(web.afterOracle.horizontalPullN, offline.afterOracle.horizontalPullN, 'Web/file independently solved horizontal force', 1e-9);
    assert.deepEqual(report.errors, []);
    assert.deepEqual(report.externalRequests, []);
    assert.deepEqual(report.failedResponses, []);
    report.parity = {
      webAndDisconnectedFileBothUseTheSameAuthoredSmoothInclinePreset: true,
      editedAngleDeg: desiredAngleDeg,
      independentlyMatchedReadouts: ['actual angle', 'normal support force N', 'horizontal pulling force F', 'vector residual']
    };
    report.status = 'PASS_SCOPED';
  } catch (error) {
    report.status = 'FAIL';
    report.error = String(error.stack || error);
    throw error;
  } finally {
    fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
    await browser.close();
    await new Promise(resolve => site.server.close(resolve));
  }
}
main().catch(error => {
  if (report.status === 'RUNNING') report.status = 'FAIL';
  report.error = String(error.stack || error);
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
  console.error(error);
  process.exitCode = 1;
});