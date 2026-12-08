import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer, selectPreset as selectWebPreset } from './visual-audit.mjs';

const MODEL = 'mech-shm-resonance';
const PRODUCT_BASE = '0b0ade3a577d6bac1da7ac2e28f4709d13ec59c8';
const PRESET = 'small-angle-pendulum-reference';
const WEB_CANVAS = 'simulation-canvas';
const FILE_CANVAS = 'sf-canvas';
const FRAME_DATASET = 'shmRendered';
const PANEL_BUTTON = { web: 'btn-tools-parameter-panel', file: 'sf-toggle-parameters' };
const GROUP_ID = 'pendulum-dynamic-inputs';
const WIDTH = 1440;
const HEIGHT = 900;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.resolve(ROOT, 'artifacts/dot-direct-m11-mode-contract');
const hash = bytes => createHash('sha256').update(bytes).digest('hex');

const MODES = [
  {
    value: 'pendulum-compare',
    label: '摆锤条件',
    keys: ['gravityG', 'massM'],
    absent: ['dampingGamma', 'driveAccelAmp', 'driveOmega']
  },
  {
    value: 'damped-free',
    label: '摆锤与阻尼条件',
    keys: ['gravityG', 'massM', 'dampingGamma'],
    absent: ['driveAccelAmp', 'driveOmega']
  },
  {
    value: 'forced-resonance',
    label: '摆锤与驱动条件',
    keys: ['gravityG', 'massM', 'dampingGamma', 'driveAccelAmp', 'driveOmega'],
    absent: []
  }
];

const SCHEMA = {
  gravityG: { label: '重力加速度 g', unit: 'm/s²', min: 1.6, max: 20, step: 0.2 },
  massM: { label: '摆球质量 m', unit: 'kg', min: 0.5, max: 5, step: 0.5 },
  dampingGamma: { label: '阻尼系数 γ', unit: 's⁻¹', min: 0, max: 1.2, step: 0.05 },
  driveAccelAmp: { label: '受迫驱动幅值 F₀/mL', unit: 's⁻²', min: 0, max: 3, step: 0.1 },
  driveOmega: { label: '驱动角频率 ωd', unit: 'rad/s', min: 0.5, max: 8, step: 0.005 }
};
const MODE_VALUES = MODES.map(row => row.value);

function sourceRevision() {
  for (const value of [process.env.GITHUB_SHA, process.env.PHYSFORGE_AUDIT_SOURCE_SHA]) {
    if (value && /^[0-9a-f]{40}$/i.test(value.trim())) return value.trim();
  }
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
  } catch {
    return 'UNKNOWN';
  }
}
function canvasSelector(offline) {
  return '[data-testid="' + (offline ? FILE_CANVAS : WEB_CANVAS) + '"]';
}
function close(label, actual, expected, tolerance = 1e-10) {
  assert.ok(Number.isFinite(Number(actual)), label + ' is not finite: ' + String(actual));
  assert.ok(Math.abs(Number(actual) - expected) <= tolerance * Math.max(1, Math.abs(expected)),
    label + ' expected ' + expected + ' ± relative ' + tolerance + ', got ' + actual);
}
async function readFrame(page, offline) {
  return page.locator(canvasSelector(offline)).evaluate((canvas, frameName) => {
    let frame;
    try { frame = JSON.parse(canvas.dataset[frameName] || 'null'); } catch {}
    return frame;
  }, FRAME_DATASET);
}
async function waitForMode(page, offline, mode) {
  await page.waitForFunction(({ selector, frameName, mode }) => {
    const canvas = document.querySelector(selector);
    let frame;
    try { frame = JSON.parse(canvas?.dataset[frameName] || 'null'); } catch {}
    return frame && frame.mode === mode && Number.isFinite(frame.t) && frame.t === 0;
  }, { selector: canvasSelector(offline), frameName: FRAME_DATASET, mode }, { timeout: 15000 });
}
function assertFiniteInitialFrame(frame, mode, label) {
  assert.ok(frame && typeof frame === 'object', label + ' missing model-owned M11 frame');
  assert.equal(frame.mode, mode, label + ' exact discrete mode identity');
  close(label + ' remains at t=0; no motion/restart', frame.t, 0, 1e-12);
  for (const key of ['lengthL', 'gravityG', 'massM', 'initialAngleDeg', 'thetaRad', 'omega']) {
    assert.ok(Number.isFinite(Number(frame[key])), label + ' non-finite physical field ' + key);
  }
}
async function openParameterPanel(page, offline, label) {
  if (offline) {
    const panel = page.getByTestId('sf-parameter-panel');
    const panelCount = await panel.count();
    assert.ok(panelCount <= 1, label + ' duplicate standalone parameter panels');
    if (panelCount === 1 && await panel.isVisible()) return { action: 'reused-visible-panel' };

    const toggle = page.getByTestId(PANEL_BUTTON.file);
    assert.equal(await toggle.count(), 1, label + ' standalone parameter-panel toggle missing');
    assert.equal(await toggle.isVisible(), true, label + ' standalone parameter-panel toggle is not visible');
    const expanded = await toggle.getAttribute('aria-expanded');
    if (expanded !== 'true') await toggle.click();
    await panel.waitFor({ state: 'visible', timeout: 5000 });
    assert.equal(await toggle.getAttribute('aria-expanded'), 'true',
      label + ' standalone panel state did not report expanded after opening');
    return { action: 'opened-standalone-panel' };
  }

  // The web panel may already be open and mounted. Inspect the real panel
  // first; do not blindly click a toggle, which would close a valid panel.
  const panel = page.getByTestId('right-control-panel');
  const panelCount = await panel.count();
  assert.ok(panelCount <= 1, label + ' duplicate web parameter panels');
  if (panelCount === 1 && await panel.isVisible()) {
    return { action: 'reused-visible-panel' };
  }

  // The parameter toggle lives inside the visible tools menu. Open that menu
  // only when it is actually collapsed, then click the real menu control.
  const menu = page.getByTestId('tools-menu');
  const menuCount = await menu.count();
  assert.ok(menuCount <= 1, label + ' duplicate tools menus');
  if (menuCount !== 1 || !(await menu.isVisible())) {
    const menuToggle = page.getByTestId('btn-tools-menu');
    assert.equal(await menuToggle.count(), 1, label + ' tools-menu toggle missing');
    assert.equal(await menuToggle.isVisible(), true, label + ' tools-menu toggle is not visible');
    if (await menuToggle.getAttribute('aria-expanded') !== 'true') await menuToggle.click();
    await menu.waitFor({ state: 'visible', timeout: 5000 });
    assert.equal(await menuToggle.getAttribute('aria-expanded'), 'true',
      label + ' tools menu did not report expanded after opening');
  }

  const toggle = page.getByTestId(PANEL_BUTTON.web);
  assert.equal(await toggle.count(), 1, label + ' parameter-panel menu control missing');
  assert.equal(await toggle.isVisible(), true, label + ' parameter-panel menu control is not visible');
  const expanded = await toggle.getAttribute('aria-expanded');
  if (expanded !== 'true') await toggle.click();
  await panel.waitFor({ state: 'visible', timeout: 5000 });
  assert.equal(await toggle.getAttribute('aria-expanded'), 'true',
    label + ' web parameter panel did not report expanded after opening');
  return { action: 'opened-panel-from-visible-tools-menu' };
}
async function locateModeSelect(page, label) {
  const candidates = await page.locator('select').evaluateAll(nodes => nodes.map((element, index) => {
    const rect = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    const parentText = element.parentElement?.innerText || '';
    const labels = element.labels ? Array.from(element.labels).map(node => (node.innerText || '').trim()) : [];
    return {
      index,
      value: element.value,
      disabled: element.disabled,
      options: Array.from(element.options).map(option => ({ value: option.value, text: (option.textContent || '').trim() })),
      labels,
      parentText,
      visible: rect.width > 0 && rect.height > 0 && style.display !== 'none' && style.visibility !== 'hidden',
      rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height }
    };
  }));
  const matches = candidates.filter(row =>
    row.options.map(option => option.value).join('|') === MODE_VALUES.join('|'));
  assert.equal(matches.length, 1, label + ' must expose exactly one real discrete M11 mode <select>; candidates=' +
    JSON.stringify(candidates));
  const found = matches[0];
  assert.equal(found.disabled, false, label + ' discrete mode selector is disabled');
  assert.ok(found.visible, label + ' discrete mode selector is not visible: ' + JSON.stringify(found));
  assert.ok((found.labels.join(' ') + ' ' + found.parentText).includes('振动模式'),
    label + ' selector is not visibly identified as 振动模式: ' + JSON.stringify(found));
  return { locator: page.locator('select').nth(found.index), description: found };
}
async function selectActualMode(page, offline, mode, before, label) {
  const control = await locateModeSelect(page, label);
  const eventName = '__m11ModeContractChanges';
  const fromIndex = MODE_VALUES.indexOf(before.mode);
  const toIndex = MODE_VALUES.indexOf(mode);
  assert.ok(fromIndex >= 0 && toIndex === fromIndex + 1,
    label + ' expected the next discrete mode option, got ' + before.mode + ' → ' + mode);
  await control.locator.evaluate((element, name) => {
    window[name] = [];
    element.addEventListener('change', event => {
      window[name].push({ trusted: event.isTrusted, value: element.value, type: event.type });
    });
  }, eventName);
  await control.locator.scrollIntoViewIfNeeded();
  // Exercise the visible native select with a trusted browser click and
  // keyboard choice, not selectOption() or a page/model hook.
  await control.locator.click();
  for (let i = 0; i < toIndex - fromIndex; i++) await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await waitForMode(page, offline, mode);
  const events = await page.evaluate(name => window[name], eventName);
  const event = events.find(row => row.trusted === true && row.value === mode && row.type === 'change');
  assert.ok(event,
    label + ' mode transition needs a trusted native select change event; observed=' + JSON.stringify(events));
  const after = await readFrame(page, offline);
  assertFiniteInitialFrame(after, mode, label + ' changed mode');
  // These model inputs are common to all three discrete modes and must not be
  // replaced by a new preset or interpolated during a mode-only edit.
  for (const key of ['lengthL', 'gravityG', 'massM', 'initialAngleDeg']) {
    close(label + ' mode-only edit preserves ' + key, after[key], before[key]);
  }
  return { selector: control.description, events, chosenEvent: event, beforeMode: before.mode, afterMode: after.mode, frame: after };
}
async function scalarGroupSnapshot(page, mode, offline, label) {
  const trigger = page.getByTestId('direct-scalar-' + GROUP_ID);
  assert.equal(await trigger.count(), 1, label + ' object-local scalar group button missing');
  assert.equal(await trigger.isVisible(), true, label + ' scalar group button is hidden');
  assert.equal(await trigger.isDisabled(), false, label + ' scalar group button is disabled');
  const buttonText = (await trigger.innerText()).trim();
  assert.equal(buttonText, mode.label, label + ' wrong mode-specific direct group label');
  if (await trigger.getAttribute('aria-expanded') !== 'true') await trigger.click();

  const frameBeforeMetadata = await readFrame(page, offline);
  assertFiniteInitialFrame(frameBeforeMetadata, mode.value, label + ' before field inspection');

  const observedKeys = await page.locator('[data-testid^="direct-scalar-value-"]').evaluateAll(nodes =>
    nodes.map(element => element.getAttribute('data-testid').replace('direct-scalar-value-', '')));
  const expectedKeySet = [...mode.keys].sort();
  const actualKeySet = [...observedKeys].sort();
  assert.equal(new Set(observedKeys).size, observedKeys.length,
    label + ' duplicate active direct scalar input identity');
  assert.deepEqual(actualKeySet, expectedKeySet,
    label + ' active direct scalar input key set mismatch; rendered order is intentionally not prescribed');
  for (const key of mode.absent) {
    assert.equal(await page.getByTestId('direct-scalar-value-' + key).count(), 0,
      label + ' irrelevant key must be absent, not merely disabled: ' + key);
  }

  const fields = [];
  for (const key of mode.keys) {
    const expected = SCHEMA[key];
    const input = page.getByTestId('direct-scalar-value-' + key);
    assert.equal(await input.count(), 1, label + ' missing active scalar ' + key);
    assert.equal(await input.isVisible(), true, label + ' active scalar is not visible: ' + key);
    const meta = await input.evaluate(element => ({
      value: element.value,
      min: element.min,
      max: element.max,
      step: element.step,
      type: element.type,
      required: element.required,
      disabled: element.disabled,
      readOnly: element.readOnly,
      valid: element.checkValidity(),
      fieldText: element.parentElement?.innerText?.trim() || ''
    }));
    assert.equal(meta.type, 'number', label + ' wrong native input type for ' + key);
    assert.equal(meta.required, true, label + ' scalar input must be required: ' + key);
    assert.equal(meta.disabled, false, label + ' active scalar is unexpectedly disabled: ' + key);
    assert.equal(meta.readOnly, false, label + ' active scalar is unexpectedly read-only: ' + key);
    assert.equal(meta.valid, true, label + ' current scalar value violates native constraint validity: ' + key);
    close(label + ' min ' + key, meta.min, expected.min);
    close(label + ' max ' + key, meta.max, expected.max);
    close(label + ' step ' + key, meta.step, expected.step);
    assert.ok(meta.fieldText.includes(expected.label), label + ' visible field label mismatch for ' + key + ': ' + meta.fieldText);
    assert.ok(meta.fieldText.includes('(' + expected.unit + ')'), label + ' visible unit mismatch for ' + key + ': ' + meta.fieldText);
    close(label + ' direct field matches the model-owned frame for ' + key, meta.value, frameBeforeMetadata[key]);

    // Verify real browser min/max and step constraints without applying any
    // value; restore the untouched input immediately and assert physics stays frozen.
    const candidates = [
      { name: 'minimum', value: expected.min, valid: true },
      { name: 'maximum', value: expected.max, valid: true },
      { name: 'below-minimum', value: expected.min - expected.step, valid: false },
      { name: 'above-maximum', value: expected.max + expected.step, valid: false }
    ];
    const boundaryRows = [];
    for (const candidate of candidates) {
      await input.fill(String(candidate.value));
      const actualValid = await input.evaluate(element => element.checkValidity());
      assert.equal(actualValid, candidate.valid, label + ' browser constraint ' + candidate.name + ' for ' + key);
      boundaryRows.push({ ...candidate, actualValid });
    }
    await input.fill(String(meta.value));
    close(label + ' restored scalar field ' + key,
      await input.evaluate(element => Number(element.value)), Number(meta.value));
    const frameAfterProbe = await readFrame(page, offline);
    assert.deepEqual(frameAfterProbe, frameBeforeMetadata,
      label + ' constraint probes must not apply/alter model state or outputs: ' + key);
    fields.push({ key, ...meta, boundaryRows });
  }

  const afterMetadata = await readFrame(page, offline);
  assert.deepEqual(afterMetadata, frameBeforeMetadata,
    label + ' inspecting native field bounds must not change physical state');
  const screenshot = await page.screenshot({ animations: 'disabled' });
  const filename = (offline ? 'file' : 'web') + '/' + mode.value + '.png';
  fs.mkdirSync(path.dirname(path.join(OUT, filename)), { recursive: true });
  fs.writeFileSync(path.join(OUT, filename), screenshot);
  if (await trigger.getAttribute('aria-expanded') === 'true') await trigger.click();
  return {
    preset: PRESET,
    mode: mode.value,
    groupLabel: buttonText,
    activeKeys: mode.keys,
    absentKeys: mode.absent,
    fields,
    frame: afterMetadata,
    screenshot: { file: filename, sha256: hash(screenshot), bytes: screenshot.length }
  };
}
async function selectBaselinePreset(page, offline) {
  if (offline) {
    const item = page.locator('[data-testid="sf-preset-list"] [data-preset-id="' + PRESET + '"]');
    assert.equal(await item.count(), 1, 'standalone export lacks exact M11 baseline preset');
    await item.click();
  } else {
    const selector = page.getByTestId('preset-select');
    assert.equal(await selector.count(), 1, 'web M11 stock preset selector missing');
    await selectWebPreset(page, PRESET, true);
  }
  await waitForMode(page, offline, 'pendulum-compare');
}
async function watchPage(page, offline, origin, errors) {
  page.on('pageerror', error => errors.push('pageerror: ' + error.message));
  page.on('console', message => {
    if (message.type() === 'error') errors.push('console: ' + message.text());
  });
  page.on('request', request => {
    if (!/^https?:/i.test(request.url())) return;
    if (offline) errors.push('unexpected HTTP(S) from disconnected standalone file: ' + request.url());
    else if (new URL(request.url()).origin !== origin) errors.push('unexpected external web request: ' + request.url());
  });
}
async function openHost(browser, origin, file, offline, report) {
  const context = await browser.newContext({
    viewport: { width: WIDTH, height: HEIGHT },
    deviceScaleFactor: 1,
    locale: 'zh-CN',
    serviceWorkers: 'block',
    ...(offline ? { offline: true } : {})
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const errors = [];
  const hostName = offline ? 'file' : 'web';
  try {
    await watchPage(page, offline, origin, errors);
    if (offline) {
      await page.goto(pathToFileURL(file).href, { waitUntil: 'domcontentloaded' });
      await page.getByTestId('singlefile-shell').waitFor({ state: 'visible', timeout: 20000 });
      await page.getByTestId(FILE_CANVAS).waitFor({ state: 'visible', timeout: 15000 });
    } else {
      const url = new URL('/PhysForge/', origin);
      url.searchParams.set('model', MODEL);
      await page.goto(url.toString(), { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(model =>
        document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === model,
      MODEL, { timeout: 20000 });
    }

    await selectBaselinePreset(page, offline);
    const startFrame = await readFrame(page, offline);
    assertFiniteInitialFrame(startFrame, 'pendulum-compare', hostName + ' baseline');
    const beforePresetCommon = Object.fromEntries(['lengthL', 'gravityG', 'massM', 'initialAngleDeg'].map(key => [key, startFrame[key]]));
    await openParameterPanel(page, offline, hostName);

    const sequence = [];
    let currentFrame = startFrame;
    for (const mode of MODES) {
      if (mode.value !== 'pendulum-compare') {
        const transition = await selectActualMode(page, offline, mode.value, currentFrame, hostName + '/' + mode.value);
        sequence.push({ transition });
        currentFrame = transition.frame;
      } else {
        const found = await locateModeSelect(page, hostName + '/compare baseline');
        assert.equal(found.description.value, 'pendulum-compare');
        sequence.push({
          presetBaselineDiscreteValue: found.description.value,
          options: found.description.options,
          frameMode: currentFrame.mode,
          frameTime: currentFrame.t,
          commonInputs: beforePresetCommon
        });
      }
      const frameBeforeGroup = await readFrame(page, offline);
      assertFiniteInitialFrame(frameBeforeGroup, mode.value, hostName + '/' + mode.value);
      for (const key of ['lengthL', 'gravityG', 'massM', 'initialAngleDeg']) {
        close(hostName + '/' + mode.value + ' preserved common input ' + key,
          frameBeforeGroup[key], beforePresetCommon[key]);
      }
      const group = await scalarGroupSnapshot(page, mode, offline, hostName + '/' + mode.value);
      sequence[sequence.length - 1].group = group;
      const frameAfterGroup = await readFrame(page, offline);
      assert.deepEqual(frameAfterGroup, frameBeforeGroup,
        hostName + '/' + mode.value + ' direct group inspection changed physical frame');
      currentFrame = frameAfterGroup;
    }
    assert.deepEqual(errors, [], hostName + ' browser errors or forbidden network requests');
    report.hosts.push({
      host: hostName,
      status: 'PASS_SCOPED_M11_MODE_ENUM_AND_RUNTIME_SCHEMA',
      viewport: { width: WIDTH, height: HEIGHT, deviceScaleFactor: 1 },
      baselinePreset: PRESET,
      transitions: sequence,
      browserErrors: errors
    });
  } catch (error) {
    report.hosts.push({
      host: hostName,
      status: 'HOLD',
      viewport: { width: WIDTH, height: HEIGHT, deviceScaleFactor: 1 },
      baselinePreset: PRESET,
      error: String(error?.stack || error),
      browserErrors: errors
    });
  } finally {
    await context.close();
  }
}
function exportStandalone(report) {
  const file = path.join(OUT, 'm11-small-angle-mode-contract.html');
  fs.mkdirSync(OUT, { recursive: true });
  const stdout = execFileSync(process.execPath, [
    path.resolve(ROOT, 'apps/singlefile-exporter/export.mjs'),
    '--model', MODEL, '--preset', PRESET, '--out', file
  ], { cwd: ROOT, encoding: 'utf8', timeout: 240000, maxBuffer: 12 * 1024 * 1024 });
  assert.ok(fs.existsSync(file), 'M11 standalone exporter did not create HTML');
  const bytes = fs.readFileSync(file);
  report.standaloneExport = {
    file: path.relative(ROOT, file),
    bytes: bytes.length,
    sha256: hash(bytes),
    stdout: stdout.trim().slice(-1200)
  };
  return file;
}
async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const report = {
    mission: 'M11-only real discrete mode-enum transition and Web/file direct-scalar runtime schema audit; no repeated geometry, playback, camera, touch, layer, or view probes',
    sourceBase: PRODUCT_BASE,
    sourceRevision: sourceRevision(),
    model: MODEL,
    viewport: { width: WIDTH, height: HEIGHT, deviceScaleFactor: 1 },
    expectedModeValues: MODE_VALUES,
    scalarSchema: SCHEMA,
    reusedEvidence: {
      stockGeometryPhysics: [48030866641, 48035950820, 48019482518, 48020091359],
      sixStockAlternateViewsAndLayerPoe: [48039472226, 48041942376],
      forcedModeBoundsAndPhysics: { run: 48064424653, artifact: 16170245165 },
      nativeTouchCaptureAndCancellation: [48044117501, 48048411519, 48050715141, 48058842119, 48061028197],
      cameraParity: [48069642434, 48071882621]
    },
    notRun: [
      'No geometry, playback/dynamics, browser-camera gesture, native touch, layer/POE, compact/large-display, presentation, hardware, projector, BYOK, or formal A–G qualification replay.',
      'Compact/default/large view applicability is a model-family contract with representative stock evidence, not a claim of every stock multiplied by every viewport.',
      'Exact undamped-resonance native touch remains not applicable as a new geometry oracle: its scalar singularity is untouched; prior mouse/direct-geometry and physical proofs are reused.',
      'This focused audit does not change or sign the official qualification ledger.'
    ],
    hosts: [],
    startedAt: new Date().toISOString()
  };
  let browser, serverInfo, standalone;
  try {
    browser = await launchBrowser();
    serverInfo = await startDistServer();
    report.webOrigin = serverInfo.origin;
    standalone = exportStandalone(report);
    await openHost(browser, serverInfo.origin, standalone, false, report);
    await openHost(browser, serverInfo.origin, standalone, true, report);
  } finally {
    if (browser) await browser.close();
    if (serverInfo) await new Promise((resolve, reject) =>
      serverInfo.server.close(error => error ? reject(error) : resolve()));
    report.finishedAt = new Date().toISOString();
    fs.writeFileSync(path.join(OUT, 'summary.json'), JSON.stringify(report, null, 2));
  }
  console.log(JSON.stringify(report, null, 2));
  const holds = report.hosts.filter(host => host.status !== 'PASS_SCOPED_M11_MODE_ENUM_AND_RUNTIME_SCHEMA');
  if (holds.length) {
    console.error('DOT_DIRECT_M11_MODE_CONTRACT: HOLD (' + holds.length + '/' + report.hosts.length + ')');
    process.exitCode = 1;
  } else {
    console.log('DOT_DIRECT_M11_MODE_CONTRACT: PASS (' + report.hosts.length + '/' + report.hosts.length + ')');
  }
}
if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  main().catch(error => {
    console.error(error);
    process.exitCode = 1;
  });
}
