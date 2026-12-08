#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const MODEL = 'builder-circuit-mna';
const PRESET = 'rc-charging-curve';
const VIEWPORT = { width: 1440, height: 900 };
const EXPECTED_MODEL_BLOBS = {
  plugin: '741e940446632455919a89b538ff7ff3427ea6f9',
  engine: '1386eea4bdb51a5c7893c769b4f5f7f4a8bd6db5'
};
const OUT = path.resolve(process.env.PF_B2_ROUNDTRIP_OUT || 'artifacts/dot-direct-b2-rc-roundtrip');
const FILE = path.join(OUT, 'singlefile', 'b2-rc-charging.html');
const DIST = path.resolve('apps/web/dist');
const arg = process.argv[2] || 'both';
if (!['both', 'web', 'offline'].includes(arg)) {
  throw new Error('usage: node scripts/audit-dot-direct-b2-rc-roundtrip.mjs [web|offline|both]');
}
const HOSTS = arg === 'both' ? ['web', 'offline'] : [arg];
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const close = (actual, expected, label, tol = 2e-6) => {
  assert.ok(Number.isFinite(actual) && Number.isFinite(expected) &&
    Math.abs(actual - expected) <= tol * Math.max(1, Math.abs(expected)),
    label + ': expected ' + expected + ', observed ' + actual);
};
const testIds = file => ({
  canvas: file ? 'sf-canvas' : 'simulation-canvas',
  panel: file ? 'sf-parameter-panel' : 'right-control-panel',
  param: key => (file ? 'sf-param-' : 'param-slider-') + key,
  scalarGroup: key => 'direct-scalar-' + key
});
const caption = file => file
  ? '充电初态 / 二极管（取消：放电初态 / 灯泡）'
  : '充电初态（取消为放电；重置时间）';
const report = {
  task: 'B2-only RC native discrete switch charge→discharge→charge round-trip; no camera, layer, scalar edit, or whole-model claim.',
  model: MODEL,
  preset: PRESET,
  sourceRevision: process.env.GITHUB_SHA || 'UNKNOWN',
  exactModelBlobPins: EXPECTED_MODEL_BLOBS,
  viewport: { ...VIEWPORT, dpr: 1, hasTouch: true, isMobile: false },
  hardware: 'NOT_RUN; Chromium trusted browser touch only.',
  scope: {
    actualNativeRCCheckbox: true,
    cycle: ['source-connected charge at t=0', 'source-disconnected discharge at t=0', 'source-connected charge restored at t=0'],
    independentOracle: 'E=10 V, r=1 Ω, R1=9 Ω, C=0.05 F; exact RC initial states derived from the authored RC model',
    camera: 'NOT_RUN / explicitly excluded',
    layer: 'NOT_RUN / explicitly excluded',
    scalarEditsAndLocations: 'NOT_RUN / explicitly excluded',
    strictWholeModelAcceptance: 'NOT_RUN'
  },
  fixtures: {},
  rows: [],
  pageErrors: [],
  consoleErrors: [],
  externalRequests: [],
  failedRequests: [],
  failedResponses: [],
  status: 'HOLD'
};

fs.mkdirSync(path.dirname(FILE), { recursive: true });

function readExactSource(pathname) {
  const bytes = fs.readFileSync(pathname);
  const gitBlobSha = createHash('sha1').update(Buffer.concat([Buffer.from('blob ' + bytes.length + '\0'), bytes])).digest('hex');
  return { path: pathname, bytes: bytes.length, gitBlobSha, sha256: sha256(bytes) };
}
function checkModelSourcePins() {
  const plugin = readExactSource('simulations/circuit-dc-capacitor-mna/plugin.ts');
  const engine = readExactSource('simulations/circuit-dc-capacitor-mna/engine.ts');
  assert.equal(plugin.gitBlobSha, EXPECTED_MODEL_BLOBS.plugin, 'B2 authored plugin source pin');
  assert.equal(engine.gitBlobSha, EXPECTED_MODEL_BLOBS.engine, 'B2 authored engine source pin');
  report.modelSources = { plugin, engine };
}
async function installTrace(page) {
  await page.evaluate(() => {
    window.__pfB2RoundTripTrace = [];
    for (const type of ['pointerdown', 'pointerup', 'pointercancel', 'click', 'input', 'change']) {
      document.addEventListener(type, event => {
        const target = event.target;
        const label = target?.closest?.('label');
        window.__pfB2RoundTripTrace.push({
          type,
          trusted: Boolean(event.isTrusted),
          pointerType: event.pointerType || null,
          pointerId: Number.isFinite(event.pointerId) ? event.pointerId : null,
          targetTag: target?.tagName || null,
          targetType: target?.type || null,
          targetTestId: target?.getAttribute?.('data-testid') || null,
          labelText: String(label?.innerText || '').replace(/\s+/g, ' ').trim(),
          time: Number(event.timeStamp)
        });
      }, true);
    }
  });
}
async function traceSince(page, start) {
  return page.evaluate(index => window.__pfB2RoundTripTrace.slice(index), start);
}
async function visible(locator, label) {
  await locator.waitFor({ state: 'visible' });
  assert.equal(await locator.isVisible(), true, label + ' is visible');
  return locator;
}
async function trustedTap(page, locator, label, expectedTag) {
  const box = await locator.boundingBox();
  assert.ok(box && box.width > 0 && box.height > 0, label + ' has measured geometry');
  const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const hit = await page.evaluate(({ x, y }) => {
    const el = document.elementFromPoint(x, y);
    return { tag: el?.tagName || null, type: el?.type || null, testId: el?.getAttribute?.('data-testid') || null };
  }, point);
  assert.equal(hit.tag, expectedTag, label + ' exact native hit target: ' + JSON.stringify(hit));
  if (expectedTag === 'INPUT') assert.equal(hit.type, 'checkbox', label + ' is an actual checkbox');
  const start = await page.evaluate(() => window.__pfB2RoundTripTrace.length);
  await page.touchscreen.tap(point.x, point.y);
  const events = await traceSince(page, start);
  const down = events.find(e => e.type === 'pointerdown' && e.trusted && e.pointerType === 'touch');
  const up = events.find(e => e.type === 'pointerup' && e.trusted && e.pointerType === 'touch');
  const click = events.find(e => e.type === 'click' && e.trusted);
  assert.ok(down && up && down.pointerId === up.pointerId && click,
    label + ' created trusted touch down/up and click: ' + JSON.stringify(events));
  return { box, point, hit, events, pointerId: down.pointerId };
}
async function openPanel(page, file, row) {
  const panel = page.getByTestId(testIds(file).panel);
  if (await panel.isVisible().catch(() => false)) return;
  if (file) {
    const toggle = await visible(page.getByTestId('sf-toggle-parameters'), 'actual standalone parameter toggle');
    row.panelOpening = await trustedTap(page, toggle, 'open standalone parameter pane', 'BUTTON');
    await panel.waitFor({ state: 'visible' });
    return;
  }
  const tools = await visible(page.getByTestId('btn-tools-menu'), 'actual Web tools menu');
  row.panelOpening = await trustedTap(page, tools, 'open Web tools menu', 'BUTTON');
  await page.getByTestId('tools-menu').waitFor({ state: 'visible' });
  const open = await visible(page.getByTestId('btn-tools-parameter-panel'), 'actual Web parameter pane command');
  row.panelOpeningCommand = await trustedTap(page, open, 'open Web parameter pane', 'BUTTON');
  await panel.waitFor({ state: 'visible' });
}
async function openWebDisclosure(page, file, row) {
  const panel = page.getByTestId(testIds(file).panel);
  const disclosures = panel.locator('details').filter({ hasText: '更多参数与图层' });
  if (file) {
    assert.equal(await disclosures.count(), 0, 'standalone host has separate checkbox rows');
    row.disclosure = 'NOT_APPLICABLE';
    return;
  }
  assert.equal(await disclosures.count(), 1, 'one actual Web disclosure contains extra controls');
  const disclosure = disclosures.first();
  if (!await disclosure.evaluate(el => el.open)) {
    const summary = disclosure.locator('summary');
    row.disclosureTap = await trustedTap(page, summary, 'expand actual native details summary', 'SUMMARY');
    await page.waitForFunction(() => {
      const el = Array.from(document.querySelectorAll('[data-testid="right-control-panel"] details'))
        .find(item => String(item.innerText || '').includes('更多参数与图层'));
      return Boolean(el?.open);
    });
  }
  assert.equal(await disclosure.evaluate(el => el.open), true, 'actual extra-control details is open');
  row.disclosure = 'opened through actual summary tap';
}
async function chooseWebPreset(page, row) {
  const select = await visible(page.getByTestId('preset-select'), 'actual visible B2 preset selector');
  await select.selectOption(PRESET);
  assert.equal(await select.inputValue(), PRESET, 'the visible preset selector selected exact RC charging stock');
  row.presetSelection = { id: PRESET, control: 'actual visible preset-select' };
}
async function readState(page, file, phase) {
  const canvas = page.getByTestId(testIds(file).canvas);
  await page.waitForFunction(({ id }) => {
    const element = document.querySelector('[data-testid="' + id + '"]');
    const state = JSON.parse(element?.dataset.b2Rendered || 'null');
    return state && state.topology === 'rc-transient' && Number.isFinite(state.t) &&
      Number.isFinite(state.capVoltage) && Number.isFinite(state.capCurrent);
  }, { id: testIds(file).canvas }, { timeout: 12000 });
  return canvas.evaluate(el => JSON.parse(el.dataset.b2Rendered || 'null'));
}
function checkState(state, connected, label) {
  assert.equal(state.topology, 'rc-transient', label + ' is still the authored RC mode');
  assert.equal(state.solutionDefined, 1, label + ' has finite defined solution');
  close(state.t, 0, label + ' explicitly reset to t=0');
  if (connected) {
    close(state.capVoltage, 0, label + ' connected capacitor starts uncharged');
    close(state.capCurrent, 1, label + ' initial charging current E/(r+R1)');
    close(state.totalCurrent, 1, label + ' initial charging loop current');
    close(state.capCharge, 0, label + ' initial capacitor charge');
    close(state.capacitorEnergy, 0, label + ' initial capacitor energy');
    close(state.timeConstant, 0.5, label + ' charging time constant (r+R1)C');
    close(state.sourceTerminalVoltage, 9, label + ' loaded source terminal voltage E-Ir');
    close(state.sourceCurrent, 1, label + ' source current equals charging current');
  } else {
    close(state.capVoltage, 10, label + ' disconnected capacitor starts at E');
    close(state.capCurrent, -10 / 9, label + ' initial discharge current -E/R1');
    close(state.totalCurrent, -10 / 9, label + ' initial discharge loop current');
    close(state.capCharge, 0.5, label + ' initial capacitor charge CV');
    close(state.capacitorEnergy, 2.5, label + ' initial stored energy 1/2 CV^2');
    close(state.timeConstant, 0.45, label + ' discharge time constant R1 C (source r excluded)');
    close(state.sourceTerminalVoltage, 0, label + ' disconnected source has no terminal drive');
    close(state.sourceCurrent, 0, label + ' disconnected source carries no current');
  }
  return {
    topology: state.topology, t: state.t, solutionDefined: state.solutionDefined,
    capVoltage: state.capVoltage, capCurrent: state.capCurrent, capCharge: state.capCharge,
    capacitorEnergy: state.capacitorEnergy, timeConstant: state.timeConstant,
    sourceTerminalVoltage: state.sourceTerminalVoltage, sourceCurrent: state.sourceCurrent
  };
}
async function assertRenderedReadouts(page, state, label) {
  const expected = [
    ['capVoltage', state.capVoltage, 'V'],
    ['capCurrent', state.capCurrent, 'A'],
    ['capCharge', state.capCharge, 'C']
  ];
  const result = [];
  for (const [key, value, unit] of expected) {
    const locator = page.getByTestId((page.url().startsWith('file:')?'sf-b2-':'b2-') + key);
    await locator.waitFor({ state: 'visible' });
    const text = (await locator.innerText()).replace(/\s+/g, ' ').trim();
    const match = text.match(/^([-+]?\d+(?:\.\d+)?)/);
    assert.ok(match, label + ' rendered ' + key + ' has numeric text: ' + text);
    close(Number(match[1]), value, label + ' rendered ' + key + ' matches engine value', 1.1e-3);
    assert.ok(text.includes(unit), label + ' rendered ' + key + ' includes its SI unit');
    result.push({ key, text });
  }
  return result;
}
async function inspectInput(page, file, key) {
  const locator = page.getByTestId(testIds(file).param(key));
  const count = await locator.count();
  const entries = [];
  for (let i = 0; i < count; i++) {
    const input = locator.nth(i);
    const visibleBefore = await input.isVisible().catch(() => false);
    if (visibleBefore) await input.scrollIntoViewIfNeeded();
    const visibleNow = await input.isVisible().catch(() => false);
    const box = await input.boundingBox().catch(() => null);
    const enabled = await input.isEnabled().catch(() => false);
    const detail = await input.evaluate(el => {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      const label = el.id ? Array.from(document.querySelectorAll('label[for]')).find(n => n.htmlFor === el.id) : null;
      const node = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      return {
        tag: el.tagName, type: el.type || null, value: el.value || null,
        disabled: Boolean(el.disabled), readOnly: Boolean(el.readOnly),
        display: s.display, visibility: s.visibility, opacity: s.opacity, pointerEvents: s.pointerEvents,
        rect: { x: r.x, y: r.y, width: r.width, height: r.height },
        label: String(label?.innerText || '').replace(/\s+/g, ' ').trim(),
        centerHitIsInput: node === el
      };
    });
    const viewport = await page.evaluate(() => ({ width: innerWidth, height: innerHeight }));
    const inViewport = Boolean(box && box.x >= -1 && box.y >= -1 &&
      box.x + box.width <= viewport.width + 1 && box.y + box.height <= viewport.height + 1);
    const styleVisible = detail.display !== 'none' && detail.visibility !== 'hidden' &&
      Number(detail.opacity) > 0.02 && detail.rect.width > 0 && detail.rect.height > 0;
    const userFacing = visibleNow && styleVisible && inViewport && enabled && !detail.disabled &&
      !detail.readOnly && detail.pointerEvents !== 'none' && detail.centerHitIsInput;
    entries.push({ visibleBefore, visibleNow, enabled, inViewport, styleVisible, userFacing, detail });
  }
  return { key, domCount: count, userFacingCount: entries.filter(x => x.userFacing).length, entries };
}
async function groupVisible(page, groupId) {
  const locator = page.getByTestId(testIds(false).scalarGroup(groupId));
  const count = await locator.count();
  return { count, visible: count > 0 ? await locator.first().isVisible().catch(() => false) : false };
}
async function switchLocator(page, file) {
  const panel = page.getByTestId(testIds(file).panel);
  const matches = await panel.locator('input[type="checkbox"]').evaluateAll((inputs, text) => {
    const normalize = value => String(value || '').replace(/\s+/g, ' ').trim();
    return inputs.map((input, index) => ({ input, index, label: input.closest('label') }))
      .filter(item => normalize(item.label?.innerText) === text)
      .map(item => ({ index: item.index, label: normalize(item.label?.innerText), checked: item.input.checked }));
  }, caption(file));
  assert.equal(matches.length, 1, 'exact actual RC switch caption maps to one native checkbox: ' + JSON.stringify(matches));
  return { locator: panel.locator('input[type="checkbox"]').nth(matches[0].index), match: matches[0] };
}
async function takeShot(page, host, phase, row) {
  const file = path.join(OUT, host + '-' + phase + '.png');
  const bytes = await page.screenshot({ path: file, animations: 'disabled' });
  const item = { name: path.basename(file), bytes: bytes.length, sha256: sha256(bytes),
    width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
  assert.equal(item.width, VIEWPORT.width, 'real screenshot width');
  assert.equal(item.height, VIEWPORT.height, 'real screenshot height');
  row.screenshots.push(item);
  return item;
}
async function clickSwitch(page, file, row, expectedBefore, expectedAfter, phase) {
  const result = await switchLocator(page, file);
  const toggle = result.locator;
  assert.equal(await toggle.isChecked(), expectedBefore, phase + ' begins in exact expected switch state');
  await toggle.scrollIntoViewIfNeeded();
  const box = await toggle.boundingBox();
  assert.ok(box && box.width > 0 && box.height > 0, phase + ' native checkbox has measured visible geometry');
  const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const hit = await page.evaluate(({ x, y }) => {
    const el = document.elementFromPoint(x, y);
    return { tag: el?.tagName || null, type: el?.type || null, checked: el?.checked ?? null };
  }, point);
  assert.equal(hit.tag, 'INPUT', phase + ' center hits actual native checkbox');
  assert.equal(hit.type, 'checkbox', phase + ' center hits checkbox type');
  const traceStart = await page.evaluate(() => window.__pfB2RoundTripTrace.length);
  await page.touchscreen.tap(point.x, point.y);
  const events = await traceSince(page, traceStart);
  const down = events.find(e => e.type === 'pointerdown' && e.trusted && e.pointerType === 'touch' && e.targetType === 'checkbox');
  const up = events.find(e => e.type === 'pointerup' && e.trusted && e.pointerType === 'touch' && e.targetType === 'checkbox');
  const click = events.find(e => e.type === 'click' && e.trusted && e.targetType === 'checkbox');
  const change = events.find(e => e.type === 'change' && e.trusted && e.targetType === 'checkbox');
  assert.ok(down && up && down.pointerId === up.pointerId && click && change,
    phase + ' has trusted touch activation and native change: ' + JSON.stringify(events));
  assert.equal(await toggle.isChecked(), expectedAfter, phase + ' actual switch state changed as requested');
  const state = await readState(page, file, phase);
  checkState(state, expectedAfter, phase);
  const readouts = await assertRenderedReadouts(page, state, phase);
  const sourceGroup = await groupVisible(page, 'circuit-source');
  const capacitorGroup = await groupVisible(page, 'capacitor');
  if (expectedAfter) {
    assert.equal(sourceGroup.visible, true, phase + ' reconnect restores model-local source group');
    assert.equal(capacitorGroup.visible, false, phase + ' charging mode removes discharge-only parameter group');
  } else {
    assert.equal(sourceGroup.visible, false, phase + ' physically disconnected source has no editable local source group');
    assert.equal(capacitorGroup.visible, true, phase + ' discharge mode exposes only its local R1/C parameter group');
  }
  const emf = await inspectInput(page, file, 'emf');
  const internalR = await inspectInput(page, file, 'internalR');
  if (expectedAfter) {
    assert.equal(emf.userFacingCount, 1, phase + ' connected source E control is user-facing again');
    assert.equal(internalR.userFacingCount, 1, phase + ' connected source r control is user-facing again');
    close(Number(emf.entries[0].detail.value), 10, phase + ' restored source E matches stock');
    close(Number(internalR.entries[0].detail.value), 1, phase + ' restored source r matches stock');
  } else {
    assert.equal(emf.userFacingCount, 0, phase + ' disconnected source E control is not user-facing');
    assert.equal(internalR.userFacingCount, 0, phase + ' disconnected source r control is not user-facing');
  }
  const snapshot = checkState(state, expectedAfter, phase);
  row.phases.push({
    phase, caption:caption(file), switchBefore: expectedBefore, switchAfter: expectedAfter,
    native: { bounds: box, point, hit, pointerId: down.pointerId, events },
    state: snapshot, renderedReadouts: readouts,
    modelGroups: { circuitSource: sourceGroup, capacitorDischarge: capacitorGroup },
    sourceFieldExposure: { emf, internalR }
  });
  await takeShot(page, row.host, phase, row);
  return state;
}
async function runHost(browser, site, file) {
  const host = file ? 'offline' : 'web';
  const row = { host, status: 'HOLD', phases: [], screenshots: [], errors: [] };
  let context = null;
  let page = null;
  try {
    const contextOptions = { viewport: VIEWPORT, deviceScaleFactor: 1, hasTouch: true, isMobile: false,
      locale: 'zh-CN', offline: file, serviceWorkers: 'block' };
    context = await browser.newContext(contextOptions);
    page = await context.newPage();
    page.setDefaultTimeout(12000);
    page.on('pageerror', error => report.pageErrors.push({ host, error: error.message }));
    page.on('console', message => { if (message.type() === 'error') report.consoleErrors.push({ host, error: message.text() }); });
    page.on('request', request => {
      if (/^https?:/.test(request.url()) && (!site || !request.url().startsWith(site.origin + '/')))
        report.externalRequests.push({ host, url: request.url() });
    });
    page.on('requestfailed', request => report.failedRequests.push({ host, url: request.url(), error: request.failure()?.errorText || 'unknown' }));
    page.on('response', response => { if (response.status() >= 400) report.failedResponses.push({ host, status: response.status(), url: response.url() }); });
    if (file) await page.goto(pathToFileURL(FILE).href, { waitUntil: 'domcontentloaded' });
    else await page.goto(site.origin + '/PhysForge/?model=' + encodeURIComponent(MODEL), { waitUntil: 'domcontentloaded' });
    await installTrace(page);
    await page.getByTestId(testIds(file).canvas).waitFor({ state: 'visible' });
    if (!file) await chooseWebPreset(page, row);
    row.fixture = file ? report.fixtures.offline : { model: MODEL, preset: PRESET, source: 'current Web app after exact visible preset selection' };
    await openPanel(page, file, row);
    await openWebDisclosure(page, file, row);
    const initial = await readState(page, file, 'initial charge');
    row.initialCharge = checkState(initial, true, host + ' initial charge');
    row.initialReadouts = await assertRenderedReadouts(page, initial, host + ' initial charge');
    const initialSwitch = await switchLocator(page, file);
    assert.equal(initialSwitch.match.checked, true, host + ' initial actual RC switch begins source-connected');
    const sourceGroup = await groupVisible(page, 'circuit-source');
    const chargeCapacitorGroup = await groupVisible(page, 'circuit-capacitance');
    assert.equal(sourceGroup.visible, true, host + ' charge state has source group');
    assert.equal(chargeCapacitorGroup.visible, true, host + ' charge state has capacitor scalar group');
    await takeShot(page, host, 'initial-charge', row);
    await clickSwitch(page, file, row, true, false, 'charge-to-discharge');
    await clickSwitch(page, file, row, false, true, 'discharge-to-charge-restore');
    const final = await readState(page, file, 'charge restored');
    row.finalCharge = checkState(final, true, host + ' restored charge');
    close(final.capVoltage, initial.capVoltage, host + ' restored capacitor voltage equals original charge initial state');
    close(final.capCurrent, initial.capCurrent, host + ' restored capacitor current equals original charge initial state');
    close(final.timeConstant, initial.timeConstant, host + ' restored time constant equals original charge state');
    row.status = 'PASS_SCOPED_B2_RC_SWITCH_ROUNDTRIP';
    row.statusExplanation = 'Both trusted native RC switch directions restored the exact authored physical initial states and synchronized mode-local controls/readouts.';
  } catch (error) {
    row.errors.push(String(error?.stack || error));
    if (page) {
      try { await takeShot(page, host, 'HOLD-partial', row); } catch {}
    }
  } finally {
    if (context) await context.close().catch(() => {});
  }
  report.rows.push(row);
}
function exportOfflineFixture() {
  const result = spawnSync(process.execPath, ['apps/singlefile-exporter/export.mjs', '--model', MODEL, '--preset', PRESET, '--out', FILE],
    { encoding: 'utf8', timeout: 240000, maxBuffer: 8 * 1024 * 1024 });
  if (result.error || result.status !== 0)
    throw new Error('public standalone export failed: ' + String(result.stderr || result.stdout || result.error || 'unknown').slice(-2500));
  const bytes = fs.readFileSync(FILE);
  return { path: path.relative(process.cwd(), FILE), model: MODEL, preset: PRESET,
    bytes: bytes.length, sha256: sha256(bytes), exportArgs: ['--model', MODEL, '--preset', PRESET, '--out', path.relative(process.cwd(), FILE)] };
}
async function main() {
  let browser = null;
  let site = null;
  try {
    checkModelSourcePins();
    if (HOSTS.includes('web')) {
      const builtPath = path.join(DIST, 'index.html');
      assert.ok(fs.existsSync(builtPath), 'use prebuilt exact public Web dist; this audit never builds');
      const bytes = fs.readFileSync(builtPath);
      report.webDist = { path: path.relative(process.cwd(), builtPath), bytes: bytes.length, sha256: sha256(bytes) };
      site = await startDistServer();
      report.webOrigin = site.origin;
      report.fixtures.web = { model: MODEL, preset: PRESET, source: 'actual Web app after exact visible preset selection' };
    }
    if (HOSTS.includes('offline')) report.fixtures.offline = exportOfflineFixture();
    browser = await launchBrowser();
    for (const host of HOSTS) await runHost(browser, site, host === 'offline');
    const failures = [];
    for (const key of ['pageErrors', 'consoleErrors', 'externalRequests', 'failedRequests', 'failedResponses']) {
      if (report[key].length) failures.push({ key, values: report[key] });
    }
    report.globalFailures = failures;
    report.status = report.rows.length === HOSTS.length &&
      report.rows.every(row => row.status === 'PASS_SCOPED_B2_RC_SWITCH_ROUNDTRIP') && failures.length === 0
      ? 'PASS_SCOPED_B2_RC_SWITCH_ROUNDTRIP' : 'HOLD';
    if (report.status !== 'PASS_SCOPED_B2_RC_SWITCH_ROUNDTRIP') process.exitCode = 1;
  } catch (error) {
    report.status = 'HOLD';
    report.error = String(error?.stack || error);
    process.exitCode = 1;
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (site) await new Promise(resolve => site.server.close(resolve));
    report.finishedAt = new Date().toISOString();
    fs.mkdirSync(OUT, { recursive: true });
    fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2));
    process.stdout.write(JSON.stringify({
      status: report.status, hosts: HOSTS,
      rows: report.rows.map(row => ({ host: row.host, status: row.status, errors: row.errors })),
      screenshots: report.rows.reduce((sum, row) => sum + row.screenshots.length, 0),
      fixtures: report.fixtures, modelSources: report.modelSources || null,
      report: path.relative(process.cwd(), path.join(OUT, 'report.json'))
    }, null, 2) + '\n');
  }
}
await main();
