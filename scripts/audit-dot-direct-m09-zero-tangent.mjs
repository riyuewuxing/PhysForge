import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const root = process.cwd();
const dist = path.join(root, 'apps/web/dist');
const modelId = 'mech-spring-separation';
const preset = 'spring-zero-tangent';
const outputDir = path.join(root, 'artifacts/dot-direct-m09-zero-tangent');
const exportDir = path.join(outputDir, 'singlefile');
const viewport = { width: 1440, height: 900 };
const targetCompression = 0.8;
const initialStockCompression = 0.98;
const blockWidth = 0.34;
const blockHeight = 0.24;
const classroomG = 9.8;

const report = {
  source: process.env.GITHUB_SHA || execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
  createdAt: new Date().toISOString(),
  scope: 'M09 single ideal classroom spring/block contact stock only: spring-zero-tangent native initial-compression edit from 0.98 m to 0.80 m; no free-flight, projectile, hard impact, construction or real-apparatus claim',
  modelId,
  preset,
  viewport,
  hosts: {},
  parity: {},
  screenshots: [],
  externalRequests: [],
  failedResponses: [],
  pageErrors: [],
  status: 'RUNNING'
};
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const expectedSourceBlobs = {
  'simulations/mech-spring-separation/presets.ts': 'f2f14ccf9fcbf4974bf932be92dbef5db16cfdfd',
  'simulations/mech-spring-separation/plugin.ts': 'dce6a200693178573f154d325f4333cd995d2066',
  'simulations/mech-spring-separation/engine.ts': 'fde1fa39b9b0813e693f34c1a458f575975b87ae',
  'simulations/mech-spring-separation/diagram.ts': 'ce32a3fcd70cf1c3603e84e13fe31d4156969889',
  'simulations/mech-spring-separation/PHYSICS_SPEC.md': 'af1bb32eec9cd4fbe0548fa1f126e9297864431a',
  'apps/web/src/components/SimulationStage.tsx': '7b0d5bb07ad07e215442df74c0522e872ac6247e',
  'apps/web/src/components/RightControlPanel.tsx': '6a77cc6b45bfec5e07f01f0f8d90fcad9baa3730',
  'apps/singlefile-exporter/src/SingleFileApp.tsx': '5481687e1e2fe51cbfd893a379a4e42cc34ba369',
  'apps/singlefile-exporter/export.mjs': '0e8099e5bec793ccf75c72a2d57f983a6eec17bc',
  'packages/sim-sdk/src/visualKit.ts': 'fd2964fd757e77b2473f167a4df79a81a3540832',
  'packages/sim-sdk/src/controlHandles.ts': '27fb029fe8df212b028ec4f9c239353bfa63d46b',
  'packages/physics-core/src/units/index.ts': '09ec52faa39161c005d74ece6d6f991b726c88fe',
  'scripts/visual-audit.mjs': 'd16be8bfe52288d66dd30804c570b8ebee7d2c45'
};

function assertSourcePins() {
  for (const [file, expected] of Object.entries(expectedSourceBlobs)) {
    const actual = execFileSync('git', ['rev-parse', report.source + ':' + file], { encoding: 'utf8' }).trim();
    assert.equal(actual, expected, 'exact product/helper source pin drift at ' + file);
  }
  report.sourceBlobs = expectedSourceBlobs;
}
function assertNear(actual, expected, label, tolerance = 1e-8) {
  assert.ok(Number.isFinite(actual) && Math.abs(actual - expected) <= tolerance,
    label + ': expected ' + expected + ', got ' + actual + ' (tol ' + tolerance + ')');
}
function energyContactOracle(mass1, mass2, springK, inclineDeg, initialComp, externalForce) {
  const theta = inclineDeg * Math.PI / 180;
  const total = mass1 + mass2;
  const sinG = classroomG * Math.sin(theta);
  const s0 = -initialComp;
  const normal = (-mass2 * springK * s0 - mass1 * externalForce) / total;
  const a1 = (-springK * s0 - normal) / mass1 - sinG;
  const a2 = (externalForce + normal) / mass2 - sinG;
  const kinetic = 0;
  const springEnergy = 0.5 * springK * s0 * s0;
  const gravityEnergy = sinG * (mass1 * s0 + mass2 * s0);
  const energy = kinetic + springEnergy + gravityEnergy;
  const equilibrium = (externalForce - total * sinG) / springK;
  const maximumS = 2 * equilibrium - s0;
  const minimumContact = (-mass2 * springK * maximumS - mass1 * externalForce) / total;
  const omega = Math.sqrt(springK / total);
  return {
    s0, normal, a1, a2, kinetic, springEnergy, gravityEnergy, energy, externalWork: 0,
    energyResidual: 0, equilibrium, maximumS, minimumContact, omega,
    firstTurningTime: Math.PI / omega
  };
}
function compressionHandleWorld(compression, inclineDeg) {
  const theta = inclineDeg * Math.PI / 180;
  const tangent = { x: Math.cos(theta), y: Math.sin(theta) };
  const normal = { x: -Math.sin(theta), y: Math.cos(theta) };
  const s = -compression - blockWidth / 2;
  const h = blockHeight / 2;
  return { x: s * tangent.x + h * normal.x, y: s * tangent.y + h * normal.y };
}
function pointToPage(rect, view, world) {
  const pixelsPerMeter = Math.min(view.width, view.height) * 0.24 * view.scale;
  const local = {
    x: view.width * 0.45 + view.offsetX + world.x * pixelsPerMeter,
    y: view.height * 0.5 + view.offsetY - world.y * pixelsPerMeter
  };
  return {
    x: rect.x + local.x * rect.width / view.width,
    y: rect.y + local.y * rect.height / view.height
  };
}
function numberFromReadout(text) {
  const match = String(text ?? '').match(/-?(?:\d+\.?\d*|\.\d+)/);
  assert.ok(match, 'read a finite classroom number from the visible readout');
  const value = Number(match[0]);
  assert.ok(Number.isFinite(value), 'visible readout number is finite');
  return value;
}
async function readState(page, canvasId) {
  return page.getByTestId(canvasId).evaluate(el => JSON.parse(el.dataset.springRendered || 'null'));
}
async function readViewport(page, canvasId) {
  return page.getByTestId(canvasId).evaluate(el => JSON.parse(el.dataset.springViewport || 'null'));
}
async function readControls(run) {
  const prefix = run.offline ? 'sf-param-' : 'param-slider-';
  const read = async key => Number(await run.page.getByTestId(prefix + key).inputValue());
  return {
    mass1: await read('mass1'),
    mass2: await read('mass2'),
    springK: await read('springK'),
    inclineDeg: await read('inclineDeg'),
    initialComp: await read('initialComp'),
    externalForce: await read('externalForce')
  };
}
async function capture(run, name) {
  const pageBytes = await run.page.screenshot({ path: path.join(outputDir, name + '.png'), animations: 'disabled' });
  const canvasBytes = await run.page.getByTestId(run.canvasId).screenshot({
    path: path.join(outputDir, name + '-canvas.png'), animations: 'disabled'
  });
  report.screenshots.push(
    { file: name + '.png', sha256: sha256(pageBytes), bytes: pageBytes.length },
    { file: name + '-canvas.png', sha256: sha256(canvasBytes), bytes: canvasBytes.length }
  );
}
function exportFixture(destination) {
  const result = spawnSync(process.execPath, [
    'apps/singlefile-exporter/export.mjs', '--model', modelId, '--preset', preset, '--out', destination
  ], { cwd: root, encoding: 'utf8', timeout: 240000, maxBuffer: 8 * 1024 * 1024 });
  if (result.error || result.status !== 0) {
    throw new Error('standalone export failed: ' +
      String(result.stderr || result.stdout || result.error || 'unknown exporter failure').slice(-3000));
  }
  const bytes = fs.readFileSync(destination);
  return { file: path.relative(root, destination), bytes: bytes.length, sha256: sha256(bytes) };
}
async function openHost(browser, site, variant, file) {
  const offline = variant === 'file';
  const canvasId = offline ? 'sf-canvas' : 'simulation-canvas';
  const context = await browser.newContext({
    viewport, locale: 'zh-CN', offline, serviceWorkers: 'block'
  });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  page.on('pageerror', error => report.pageErrors.push(variant + ': ' + error.message));
  page.on('console', message => {
    if (message.type() === 'error') report.pageErrors.push(variant + ': ' + message.text());
  });
  page.on('request', request => {
    if (/^https?:/i.test(request.url()) && (offline || !request.url().startsWith(site.origin + '/'))) {
      report.externalRequests.push(variant + ': ' + request.url());
    }
  });
  page.on('response', response => {
    if (response.status() >= 400) report.failedResponses.push(variant + ': ' + response.status() + ' ' + response.url());
  });
  try {
    const url = offline ? pathToFileURL(file).href : site.origin + '/PhysForge/?model=' + modelId;
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    if (offline) {
      const shell = page.getByTestId('singlefile-shell');
      await shell.waitFor({ state: 'attached' });
      assert.equal(await shell.getAttribute('data-model-id'), modelId, 'actual standalone file identifies the M09 model');
      await page.locator('[data-preset-id="' + preset + '"]').click();
    } else {
      await page.waitForFunction(id =>
        document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === id, modelId);
      await page.getByTestId('preset-select').selectOption(preset);
    }
    await page.waitForFunction(({ canvas }) => {
      const node = document.querySelector('[data-testid="' + canvas + '"]');
      const state = JSON.parse(node?.dataset.springRendered || 'null');
      const view = JSON.parse(node?.dataset.springViewport || 'null');
      return state && state.t === 0 && state.initialComp === 0.98 &&
        state.inclineDeg === 30 && state.externalForce === 0 &&
        view && Number.isFinite(view.scale) && view.scale > 0;
    }, { canvas: canvasId });
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    return { context, page, canvasId, offline, variant };
  } catch (error) {
    await context.close();
    throw error;
  }
}
async function traceCompressionDrag(run, startPage, targetPage) {
  const canvas = run.page.getByTestId(run.canvasId);
  await canvas.evaluate(el => {
    const events = [];
    for (const type of ['pointerdown', 'gotpointercapture', 'pointermove', 'pointerup', 'lostpointercapture', 'pointercancel']) {
      el.addEventListener(type, event => events.push({
        type, isTrusted: event.isTrusted, pointerId: event.pointerId, pointerType: event.pointerType,
        clientX: event.clientX, clientY: event.clientY, hasCapture: el.hasPointerCapture(event.pointerId)
      }), true);
    }
    window.__m09Trace = events;
  });
  const hit = await run.page.evaluate(({ x, y, id }) => {
    const canvas = document.querySelector('[data-testid="' + id + '"]');
    return { targetIsCanvas: document.elementFromPoint(x, y) === canvas, rect: canvas?.getBoundingClientRect().toJSON() };
  }, { ...startPage, id: run.canvasId });
  assert.equal(hit.targetIsCanvas, true, run.variant + ': calculated native compression-face handle lies on unobscured canvas');
  await run.page.mouse.move(startPage.x, startPage.y);
  await run.page.waitForFunction(id => {
    const canvas = document.querySelector('[data-testid="' + id + '"]');
    return canvas?.style.cursor === 'pointer';
  }, run.canvasId);
  await run.page.mouse.down();
  await run.page.waitForFunction(id => {
    const canvas = document.querySelector('[data-testid="' + id + '"]');
    const down = window.__m09Trace?.find(item => item.type === 'pointerdown');
    return down && canvas?.hasPointerCapture(down.pointerId);
  }, run.canvasId);
  const down = (await run.page.evaluate(() => window.__m09Trace || [])).find(item => item.type === 'pointerdown');
  assert.ok(down?.isTrusted && down.pointerType === 'mouse', run.variant + ': native browser pointerdown was trusted');
  assertNear(down.clientX, startPage.x, run.variant + ' pointerdown screen x', 1.5);
  assertNear(down.clientY, startPage.y, run.variant + ' pointerdown screen y', 1.5);
  const got = (await run.page.evaluate(() => window.__m09Trace || [])).find(item =>
    item.type === 'gotpointercapture' && item.pointerId === down.pointerId);
  assert.ok(got?.isTrusted, run.variant + ': app owns actual pointer capture');
  await run.page.mouse.move(targetPage.x, targetPage.y, { steps: 12 });
  await run.page.waitForFunction(({ id, comp }) => {
    const state = JSON.parse(document.querySelector('[data-testid="' + id + '"]')?.dataset.springRendered || 'null');
    return state && state.t === 0 && Math.abs(state.initialComp - comp) < 1e-9;
  }, { id: run.canvasId, comp: targetCompression });
  await run.page.mouse.up();
  await run.page.waitForFunction(id => {
    const events = window.__m09Trace || [];
    return events.some(item => item.type === 'pointerup') && events.some(item => item.type === 'lostpointercapture');
  }, run.canvasId);
  const events = await run.page.evaluate(() => window.__m09Trace || []);
  const up = events.find(item => item.type === 'pointerup' && item.pointerId === down.pointerId);
  const lost = events.find(item => item.type === 'lostpointercapture' && item.pointerId === down.pointerId);
  assert.ok(up?.isTrusted && lost?.isTrusted, run.variant + ': trusted pointer release is observed');
  assert.equal(await canvas.evaluate((el, id) => el.hasPointerCapture(id), down.pointerId), false,
    run.variant + ': app released the captured pointer');
  return { hit, down, got, up, lost, eventCount: events.length };
}
async function qualifyHost(browser, site, variant, file) {
  const run = await openHost(browser, site, variant, file);
  try {
    const canvas = run.page.getByTestId(run.canvasId);
    const selected = run.offline
      ? await run.page.locator('[data-preset-id="' + preset + '"]').getAttribute('data-preset-id')
      : await run.page.getByTestId('preset-select').inputValue();
    assert.equal(selected, preset, run.variant + ': exact authored spring-zero-tangent preset selected');
    const controlsBefore = await readControls(run);
    assert.deepEqual(controlsBefore, {
      mass1: 1, mass2: 2, springK: 30, inclineDeg: 30,
      initialComp: initialStockCompression, externalForce: 0
    }, run.variant + ': exact authored starting stock');
    const before = await readState(run.page, run.canvasId);
    assert.equal(before.t, 0);
    assert.equal(before.initialComp, initialStockCompression);
    assert.equal(before.inclineDeg, 30);
    assert.equal(before.externalForce, 0);
    assert.equal(before.separated, 0);
    assert.equal(before.terminal, 0);
    assertNear(before.s1, -initialStockCompression, run.variant + ' initial left-block coordinate');
    assertNear(before.s2, -initialStockCompression, run.variant + ' initial right-block coordinate');
    assertNear(before.gap, 0, run.variant + ' authored initial contact gap');
    const initialOracle = energyContactOracle(1, 2, 30, 30, initialStockCompression, 0);
    assertNear(before.normalForceN, initialOracle.normal, run.variant + ' authored initial contact');
    assertNear(before.energy, initialOracle.energy, run.variant + ' authored initial energy');
    const readouts = run.page.getByTestId(run.offline ? 'sf-spring-readouts' : 'spring-readouts');
    await readouts.waitFor({ state: 'visible' });
    assert.ok((await readouts.locator('div.font-semibold').first().innerText()).includes('共同运动 · 单边接触'),
      run.variant + ': visible inspector identifies constrained common-motion contact');
    await capture(run, run.variant + '-m09-authored-stock');

    const viewBefore = await readViewport(run.page, run.canvasId);
    const rect = await canvas.boundingBox();
    assert.ok(rect && viewBefore && Number.isFinite(viewBefore.scale) && viewBefore.scale > 0);
    assert.ok(rect.width > 0 && rect.height > 0);
    const startWorld = compressionHandleWorld(initialStockCompression, controlsBefore.inclineDeg);
    const targetWorld = compressionHandleWorld(targetCompression, controlsBefore.inclineDeg);
    const startPage = pointToPage(rect, viewBefore, startWorld);
    const targetPage = pointToPage(rect, viewBefore, targetWorld);
    assert.ok(startPage.x >= rect.x && startPage.x <= rect.x + rect.width &&
      startPage.y >= rect.y && startPage.y <= rect.y + rect.height,
      run.variant + ': authored block-face drag handle is inside current canvas');
    const gesture = await traceCompressionDrag(run, startPage, targetPage);

    const after = await readState(run.page, run.canvasId);
    const controlsAfter = await readControls(run);
    assert.equal(after.t, 0, run.variant + ': edit remains an initial-parameter change, not elapsed motion');
    assert.equal(after.initialComp, targetCompression);
    assert.deepEqual(controlsAfter, {
      mass1: 1, mass2: 2, springK: 30, inclineDeg: 30,
      initialComp: targetCompression, externalForce: 0
    }, run.variant + ': only the intended native compression input changed');
    const oracle = energyContactOracle(controlsAfter.mass1, controlsAfter.mass2, controlsAfter.springK,
      controlsAfter.inclineDeg, controlsAfter.initialComp, controlsAfter.externalForce);
    assert.equal(after.separated, 0);
    assert.equal(after.terminal, 0);
    assertNear(after.s1, oracle.s0, run.variant + ' edited left-block coordinate');
    assertNear(after.s2, oracle.s0, run.variant + ' edited right-block coordinate');
    assertNear(after.v1, 0, run.variant + ' edited initial left-block velocity');
    assertNear(after.v2, 0, run.variant + ' edited initial right-block velocity');
    assertNear(after.gap, 0, run.variant + ' edited initial contact gap');
    assertNear(after.normalForceN, oracle.normal, run.variant + ' independent one-sided contact force');
    assertNear(after.a1, oracle.a1, run.variant + ' independent constrained acceleration for m1');
    assertNear(after.a2, oracle.a2, run.variant + ' independent constrained acceleration for m2');
    assertNear(after.kineticEnergy, oracle.kinetic, run.variant + ' initial kinetic energy');
    assertNear(after.springEnergy, oracle.springEnergy, run.variant + ' initial spring energy');
    assertNear(after.gravityEnergy, oracle.gravityEnergy, run.variant + ' signed gravitational energy');
    assertNear(after.energy, oracle.energy, run.variant + ' initial mechanical energy');
    assertNear(after.externalWork, oracle.externalWork, run.variant + ' zero external work');
    assertNear(after.energyResidual, oracle.energyResidual, run.variant + ' initial energy ledger residual');
    assertNear(after.a1, after.a2, run.variant + ' both initially touching blocks share acceleration');
    assert.ok(oracle.maximumS < 0 && oracle.minimumContact > 0,
      run.variant + ': independent closed-form bound shows the edited ideal motion remains compressed/contacting (no release or free flight)');
    assertNear(oracle.maximumS, -0.18, run.variant + ' independent farthest spring extension from natural length');
    assertNear(oracle.minimumContact, 3.6, run.variant + ' independent minimum contact force across full edited motion');

    const readoutPrefix = run.offline ? 'sf-spring-' : 'spring-';
    const actualContact = numberFromReadout(await run.page.getByTestId(readoutPrefix + 'normalForceN').innerText());
    const actualEnergy = numberFromReadout(await run.page.getByTestId(readoutPrefix + 'energy').innerText());
    const actualGap = numberFromReadout(await run.page.getByTestId(readoutPrefix + 'gap').innerText());
    assertNear(actualContact, oracle.normal, run.variant + ' displayed contact force', 0.0006);
    assertNear(actualEnergy, oracle.energy, run.variant + ' displayed mechanical energy', 0.0006);
    assertNear(actualGap, 0, run.variant + ' displayed contact gap', 0.0006);
    const sampleTime = Number(await readouts.getAttribute('data-sample-time'));
    assert.equal(sampleTime, 0, run.variant + ': user-visible readouts remain synchronized to t=0');
    await capture(run, run.variant + '-m09-edited-contact');

    const viewAfter = await readViewport(run.page, run.canvasId);
    assert.ok(viewAfter && Number.isFinite(viewAfter.scale) && viewAfter.scale > 0,
      run.variant + ': post-gesture view is valid (host may apply its existing safe fit)');
    report.hosts[variant] = {
      preset, presetStillSelectedAfterEdit: run.offline
        ? await run.page.locator('[data-preset-id="' + preset + '"]').getAttribute('data-preset-id')
        : await run.page.getByTestId('preset-select').inputValue(),
      initialParams: controlsBefore, initialState: before, authoredIndependentOracle: initialOracle,
      geometryHandle: {
        id: 'initial-compression', handleDescription: 'actual m1 leading face segment',
        worldStart: startWorld, worldTarget: targetWorld, pageStart: startPage, pageTarget: targetPage,
        trustedGesture: gesture
      },
      editedParams: controlsAfter, editedState: after, editedIndependentContactEnergyOracle: oracle,
      displayedReadbacks: { contactN: actualContact, energyJ: actualEnergy, gapM: actualGap, sampleTime },
      viewportBefore: viewBefore, viewportAfter: viewAfter,
      status: 'PASS_SCOPED'
    };
    return { before, after, initialOracle, oracle, controlsBefore, controlsAfter };
  } finally {
    await run.context.close();
  }
}
function compareHost(left, right, label) {
  for (const key of ['t', 'initialComp', 'inclineDeg', 's1', 's2', 'v1', 'v2',
    'normalForceN', 'gap', 'a1', 'a2', 'kineticEnergy', 'springEnergy',
    'gravityEnergy', 'energy', 'externalWork', 'energyResidual', 'separated', 'terminal']) {
    assertNear(left[key], right[key], label + '.' + key, 1e-9);
  }
}
async function main() {
  assertSourcePins();
  const ledger = fs.readFileSync(path.join(root, 'docs/final-parallel/direct-manipulation-dot/PRESET_DIRECT_PROGRESS.tsv'), 'utf8');
  const baselineRow = ledger.split(/\r?\n/).find(line => line.startsWith(modelId + '\t' + preset + '\t'));
  assert.ok(baselineRow, 'exact M09 target row must still exist');
  const baselineColumns = baselineRow.split('\t');
  assert.equal(baselineColumns[5], 'NOT_RUN', 'do not repeat an already-run Web target');
  assert.equal(baselineColumns[6], 'NOT_RUN', 'do not repeat an already-run disconnected-file target');
  report.baselineTargetRow = baselineRow;
  assert.ok(fs.existsSync(path.join(dist, 'index.html')),
    'approved public Web build must be present; this script does not build or launch an Actions run');
  fs.mkdirSync(outputDir, { recursive: true });
  fs.mkdirSync(exportDir, { recursive: true });
  const file = path.join(exportDir, preset + '.html');
  report.standaloneFixture = exportFixture(file);
  const site = await startDistServer();
  let browser;
  try {
    browser = await launchBrowser();
    const web = await qualifyHost(browser, site, 'web', file);
    const offline = await qualifyHost(browser, site, 'file', file);
    compareHost(web.before, offline.before, 'Web and disconnected-file authored stock');
    compareHost(web.after, offline.after, 'Web and disconnected-file edited constrained state');
    assertNear(web.oracle.normal, offline.oracle.normal, 'independent contact-force parity', 1e-9);
    assertNear(web.oracle.energy, offline.oracle.energy, 'independent signed energy parity', 1e-9);
    assert.deepEqual(report.externalRequests, [], 'no cross-origin network dependency is used');
    assert.deepEqual(report.failedResponses, [], 'no failed web response occurred');
    assert.deepEqual(report.pageErrors, [], 'no browser error occurred');
    report.parity = {
      authoredPreset: preset,
      changedOnly: 'initialComp 0.98 m → 0.80 m by real block-face geometry drag',
      editedContactForceN: 16,
      editedMechanicalEnergyJ: -2.16,
      closestNaturalLengthCoordinateM: -0.18,
      minimumContactForceThroughoutTheEditedIdealContactCycleN: 3.6,
      hosts: ['public Web build', 'disconnected standalone file:// HTML']
    };
    report.status = 'PASS_SCOPED';
  } catch (error) {
    report.status = 'FAIL';
    report.error = String(error.stack || error);
    throw error;
  } finally {
    fs.writeFileSync(path.join(outputDir, 'report.json'), JSON.stringify(report, null, 2) + '\n');
    if (browser) await browser.close();
    await new Promise(resolve => site.server.close(resolve));
  }
}
main().catch(error => {
  if (report.status === 'RUNNING') report.status = 'FAIL';
  report.error = String(error.stack || error);
  fs.mkdirSync(outputDir, { recursive: true });
  fs.writeFileSync(path.join(outputDir, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  console.error(error);
  process.exitCode = 1;
});