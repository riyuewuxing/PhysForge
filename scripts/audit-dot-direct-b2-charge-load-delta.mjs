import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const offline = process.argv[2] === 'offline';
if (offline) throw new Error('This R205 follow-up is deliberately Web-only; preserve and reuse the existing file-host rows.');
const host = 'web';
const model = 'builder-circuit-mna';
const base = 'ce7a90467cc90e132ec5455601815437470aec41';
const root = process.cwd();
const out = path.join(root, 'artifacts/dot-direct-b2-charge-load-' + host);
const canvasId = offline ? 'sf-canvas' : 'simulation-canvas';
const paramId = key => (offline ? 'sf-param-' : 'param-slider-') + key;
const allCases = [
  {
    preset: 'rc-charging-curve', topology: 'rc-transient', mode: 'rc-charge',
    params: { emf: 10, internalR: 1, r1: 9, capacitance: 0.05, switchClosed: true },
    edits: [
      { key: 'r1', value: 11, group: 'circuit-r1', world: { x: 0.125, y: 1.12 },
        constraints: { min: 1, max: 20, step: 1 } },
      { key: 'capacitance', value: 0.08, group: 'circuit-capacitance', world: { x: 1.70, y: 0 },
        constraints: { min: 0.01, max: 0.5, step: 0.01 } }
    ]
  },
  {
    preset: 'bridge-capacitor-polarity', topology: 'rc-bridge-charge', mode: 'bridge-charge',
    params: { emf: 12, internalR: 0.5, r1: 4, r2: 6, sliderR: 2, capacitance: 0.1 },
    edits: [
      { key: 'capacitance', value: 0.2, group: 'circuit-capacitance', world: { x: 0.74, y: 0 },
        constraints: { min: 0.01, max: 0.5, step: 0.01 } }
    ]
  },
  {
    preset: 'nonlinear-lamp-iv', topology: 'nonlinear-lamp-diode', mode: 'nonlinear-lamp',
    params: { emf: 5, internalR: 0.5, sliderR: 10, switchClosed: false },
    edits: [
      { key: 'sliderR', value: 12, group: 'circuit-linear-load', world: { x: 0.125, y: 1.12 },
        constraints: { min: 0, max: 20, step: 0.5 } }
    ]
  }
 ];
// R205 passed two of its three Web rows; R192 and R176 independently passed the file rows. Never replay the two Web
// passes or any file-host scenario in this focused delta.
const cases = allCases.filter(item => item.preset === 'nonlinear-lamp-iv');
const reusedHostRows = [
  { preset: 'rc-charging-curve', host: 'web', status: 'REUSED_PASS_SCOPED_B2_CHARGE_LOAD', run: 48070332526, artifact: 16172925120 },
  { preset: 'bridge-capacitor-polarity', host: 'web', status: 'REUSED_PASS_SCOPED_B2_CHARGE_LOAD', run: 48070332526, artifact: 16172925120 },
  { preset: 'rc-charging-curve', host: 'file', status: 'REUSED_PASS_SCOPED_B2_CHARGE_LOAD_NOT_RUN', run: 48068349786, artifact: 16170074432 },
  { preset: 'bridge-capacitor-polarity', host: 'file', status: 'REUSED_PASS_SCOPED_B2_CHARGE_LOAD_NOT_RUN', run: 48063680117, artifact: 16169162488 },
  { preset: 'nonlinear-lamp-iv', host: 'file', status: 'REUSED_PASS_SCOPED_B2_CHARGE_LOAD_NOT_RUN', run: 48068349786, artifact: 16170074432 }
];

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const report = {
  sourceRevision: process.env.GITHUB_SHA || 'UNKNOWN',
  exactBase: base,
  model,
  host,
  status: 'HOLD',
  scope: {
    cases: cases.map(item => item.preset),
    hostMatrix: { web: { nonlinearLamp: 'RUN_THIS_DELTA', rcCharge: 'REUSED_PASS_R205', bridgeCharge: 'REUSED_PASS_R205' },
      file: { allThreeRows: 'REUSED_PASS_R192_AND_R176_NOT_RUN' } },
    reusedHostRows,
    directRoles: [
      'RC charging R1 and C object-local initial-only controls with independent exact RC transient oracle',
      'DC bridge C object-local initial-only control with independent bridge KCL/KVL/Q/energy oracle',
      'Nonlinear series Rp object-local control and actual inspector lamp/diode selector with independent bisection oracles'
    ],
    reused: [
      { run: 48030652216, scope: 'RC discharge R1/C host coverage; charge-state local R1/C delta is distinct and is tested here' },
      { run: 48033527814, scope: 'bridge Rp and camera evidence; no bridge C local group exercised' },
      { run: 48034793712, scope: 'nonlinear solver/source baseline; direct Rp and actual inspector selector delta only' },
      { run: 48056462853, scope: 'offline B2 UHD evidence; not repeated' },
      { receipt: 'RECEIPT_R158_B2_WEB_UHD_PENDING.md', scope: 'root-verified web UHD presentation evidence; not repeated' }
    ],
    exactGroups: [
      { id: 'circuit-r1', keys: ['r1'], preset: 'rc-charging-curve' },
      { id: 'circuit-capacitance', keys: ['capacitance'], presets: ['rc-charging-curve', 'bridge-capacitor-polarity'] },
      { id: 'circuit-linear-load', keys: ['sliderR'], preset: 'nonlinear-lamp-iv' }
    ],
    nativeSwitch: 'switchClosed is exercised only through the visible inspector checkbox labelled for diode/lamp; no direct switch handle is invented',
    hardware: 'NOT_RUN; browser-native Playwright interactions only',
    fullModelAcceptance: 'NOT_RUN; this is a scoped delta, not full B2 qualification'
  },
  fileFixtures: {},
  rows: [],
  pageErrors: [],
  consoleErrors: [],
  externalRequests: [],
  failedRequests: [],
  images: []
};
fs.mkdirSync(out, { recursive: true });
const site = offline ? null : await startDistServer();
const browser = await launchBrowser();
const close = (actual, expected, label, tolerance = 2e-6) => {
  assert.ok(Number.isFinite(actual) && Number.isFinite(expected) &&
    Math.abs(actual - expected) <= tolerance * Math.max(1, Math.abs(expected)),
    label + ': expected ' + expected + ', observed ' + actual);
};
const press = target => offline ? target.tap() : target.click();
async function screenshot(page, row, label) {
  const name = row.preset + '-' + host + '-' + label + '.png';
  const bytes = await page.screenshot({ path: path.join(out, name), animations: 'disabled' });
  const item = { name, sha256: sha(bytes), bytes: bytes.length,
    width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
  report.images.push(item);
  row.images.push(item);
}
async function ensureInspectorOpen(page) {
  const panelId = offline ? 'sf-parameter-panel' : 'right-control-panel';
  const panel = page.getByTestId(panelId);
  const wasVisible = await panel.isVisible().catch(() => false);
  if (offline && !wasVisible) {
    const toggle = page.getByTestId('sf-toggle-parameters');
    await toggle.waitFor({ state: 'visible' });
    const expanded = await toggle.getAttribute('aria-expanded');
    if (expanded !== 'true') await press(toggle);
    await panel.waitFor({ state: 'visible' });
  } else if (!offline) {
    // Use the authored visible pane; the current Web shell has no such tools-rail test ID.
    await panel.waitFor({ state: 'visible' });
  }
  return { host, panelId, wasVisible, visibleAfter: await panel.isVisible(),
    actualDisclosure: offline && !wasVisible,
    openMethod: offline ? 'sf-toggle-parameters' : 'waited for authored right-control-panel' };
}
async function ensureWebParameterDetails(page, row = null) {
  if (offline) return null;
  const panel = page.getByTestId('right-control-panel');
  await panel.waitFor({ state: 'visible' });
  const disclosures = panel.locator('details').filter({ hasText: '更多参数与图层' });
  assert.equal(await disclosures.count(), 1, 'one authored Web 更多参数与图层 details disclosure');
  const disclosure = disclosures.first();
  const summary = disclosure.locator('summary').first();
  const summaryText = await summary.innerText();
  assert.ok(summaryText.includes('更多参数与图层'), 'use the actual authored Web summary');
  const wasOpen = await disclosure.evaluate(el => el.open);
  if (row && !row.parameterDisclosure) {
    row.parameterDisclosure = { host: 'web', summary: summaryText.trim(),
      originallyOpen: wasOpen, openedByAudit: !wasOpen, openAfter: wasOpen, openCount: 0 };
  }
  if (!wasOpen) {
    await press(summary);
    assert.equal(await disclosure.evaluate(el => el.open), true, 'actual Web parameter details are open');
    if (row?.parameterDisclosure) {
      row.parameterDisclosure.openAfter = true;
      row.parameterDisclosure.openCount += 1;
    }
  }
  return disclosure;
}
async function captureCaseDiagnostics(page, phase) {
  return page.evaluate(({ canvasId, panelId, toggleId, phase }) => {
    const visible = el => {
      const r = el.getBoundingClientRect(), s = getComputedStyle(el);
      return { visible: s.display !== 'none' && s.visibility !== 'hidden' && r.width > 0 && r.height > 0,
        rect: { x: r.x, y: r.y, width: r.width, height: r.height }, display: s.display, visibility: s.visibility };
    };
    const normalize = value => String(value || '').replace(/\s+/g, ' ').trim();
    const parse = value => { try { return value ? JSON.parse(value) : null; } catch { return { parseError: true }; } };
    const canvas = document.querySelector('[data-testid="' + canvasId + '"]');
    const panel = document.querySelector('[data-testid="' + panelId + '"]');
    const toggle = document.querySelector('[data-testid="' + toggleId + '"]');
    const directButtons = Array.from(document.querySelectorAll('button[data-testid^="direct-scalar-"]')).map(el => ({
      id: el.getAttribute('data-testid'), text: el.innerText, expanded: el.getAttribute('aria-expanded'), ...visible(el)
    }));
    const parameters = Array.from(document.querySelectorAll('input[data-testid^="param-slider-"],input[data-testid^="sf-param-"]')).map(el => ({
      id: el.getAttribute('data-testid'), type: el.type, value: el.value, checked: el.type === 'checkbox' ? el.checked : undefined,
      labels: el.labels ? Array.from(el.labels).map(l => l.innerText).join(' | ') : '', ...visible(el)
    }));
    const checkboxes = Array.from(document.querySelectorAll('input[type="checkbox"]')).map(el => ({
      id: el.id || '', checked: el.checked, labels: el.labels ? Array.from(el.labels).map(l => l.innerText).join(' | ') : '',
      wrappedLabel: el.closest('label')?.innerText || '', parentText: el.parentElement?.innerText || '',
      ancestors: [el.parentElement, el.parentElement?.parentElement, el.parentElement?.parentElement?.parentElement]
        .filter(Boolean).map(node => ({ tag: node.tagName, className: String(node.className || '').slice(0,160),
          testId: node.getAttribute('data-testid'), text: normalize(node.innerText).slice(0,240),
          checkboxCount: node.querySelectorAll('input[type="checkbox"]').length, ...visible(node) })),
      ...visible(el)
    }));
    const details = Array.from(panel?.querySelectorAll('details') || []).map(el => ({
      open: el.open, summary: normalize(el.querySelector('summary')?.innerText), ...visible(el),
      scrollers: [el.parentElement, el.parentElement?.parentElement].filter(Boolean).map(node => ({
        tag: node.tagName, testId: node.getAttribute('data-testid'), scrollTop: node.scrollTop,
        scrollHeight: node.scrollHeight, clientHeight: node.clientHeight
      }))
    }));
    const targetCaptions = ['充电初态（取消为放电；重置时间）', '二极管（取消为灯泡）'].flatMap(caption =>
      Array.from(panel?.querySelectorAll('*') || []).filter(el => normalize(el.innerText) === caption).map(el => ({
        caption, tag: el.tagName, className: String(el.className || '').slice(0,160), ...visible(el),
        ancestors: [el.parentElement, el.parentElement?.parentElement, el.parentElement?.parentElement?.parentElement]
          .filter(Boolean).map(node => ({ tag: node.tagName, className: String(node.className || '').slice(0,160),
            text: normalize(node.innerText).slice(0,240), checkboxCount: node.querySelectorAll('input[type="checkbox"]').length }))
      })));
    return { phase, href: location.href, viewport: { width: innerWidth, height: innerHeight },
      canvas: canvas ? { ...visible(canvas), b2Rendered: parse(canvas.dataset.b2Rendered), b2View: parse(canvas.dataset.b2View) } : null,
      parameterPanel: panel ? visible(panel) : { missing: true },
      disclosure: toggle ? { ...visible(toggle), expanded: toggle.getAttribute('aria-expanded'), text: toggle.innerText } : { missing: true },
      directButtons, parameters, checkboxes, details, targetCaptions,
      bodyText: (document.body.innerText || '').slice(0, 1800) };
  }, { canvasId, panelId: offline ? 'sf-parameter-panel' : 'right-control-panel',
    toggleId: offline ? 'sf-toggle-parameters' : 'btn-tools-parameter-panel', phase });
}
function inputFor(page, key) {
  return page.getByTestId(paramId(key));
}
async function readParam(page, key, row = null) {
  const input = inputFor(page, key);
  await input.waitFor({ state: 'attached' });
  if (!offline && !(await input.isVisible())) await ensureWebParameterDetails(page, row);
  if (!offline) await input.scrollIntoViewIfNeeded();
  await input.waitFor({ state: 'visible' });
  const bounds = await input.boundingBox();
  if (!offline) {
    const viewport = await page.evaluate(() => ({ width: innerWidth, height: innerHeight }));
    assert.ok(bounds && bounds.width > 0 && bounds.height > 0 &&
      bounds.y >= -1 && bounds.y + bounds.height <= viewport.height + 1,
    'actual Web parameter ' + key + ' is scrolled into the visible viewport: ' + JSON.stringify({ bounds, viewport }));
    if (row) {
      row.parameterReadbacks ??= [];
      row.parameterReadbacks.push({ key, bounds, viewport, scrolledIntoView: true });
    }
  }
  const value = Number(await input.inputValue());
  assert.ok(Number.isFinite(value), 'actual inspector value for ' + key + ' is finite');
  return value;
}
function fields(state) {
  assert.ok(state && typeof state === 'object', 'canvas publishes actual B2 rendered state');
  return state;
}
function assertSolutionDefined(state, label) {
  assert.notEqual(state.idealShort, true, label + ' is not an ideal short');
  assert.equal(state.modelError ?? null, null, label + ' is inside the selected device model range');
  assert.ok(state.solutionDefined === 1 || (state.solutionDefined === undefined &&
    [state.totalCurrent, state.terminalVoltage, state.outputPower].every(Number.isFinite)),
  label + ' finite rendered solution is explicitly defined');
}
function assertRc(state, p, t, label) {
  assertSolutionDefined(state, label);
  assert.equal(state.topology, 'rc-transient', label + ' exact RC topology');
  close(state.t, t, label + ' same measured simulation time', 1e-7);
  const tau = (p.internalR + p.r1) * p.capacitance;
  const u = p.emf * (1 - Math.exp(-t / tau));
  const i = (p.emf - u) / (p.internalR + p.r1);
  close(state.capVoltage, u, label + ' exact one-state RC voltage');
  close(state.capCurrent, i, label + ' exact series capacitor current');
  close(state.totalCurrent, i, label + ' circuit current');
  close(state.branchCurrent1, i, label + ' R1 branch current');
  close(state.branchCurrent2, 0, label + ' unused branch current');
  close(state.terminalVoltage, u, label + ' capacitor terminal voltage');
  close(state.capCharge, p.capacitance * u, label + ' Q=CU');
  close(state.capacitorEnergy, 0.5 * p.capacitance * u * u, label + ' W=CU²/2');
  close(state.outputPower, i * i * p.r1, label + ' R1 Joule power');
  close(state.sourceTerminalVoltage, p.emf - i * p.internalR, label + ' source terminal voltage');
  close(state.sourceTerminalVoltage - i * p.r1 - u, 0, label + ' source-terminal-to-R1/capacitor KVL');
  close(p.emf * i, i * i * p.internalR + i * i * p.r1 + u * i, label + ' instantaneous source = resistor loss + capacitor storage power');
  return { tau, t, expected: { capVoltage: u, capCurrent: i, capCharge: p.capacitance * u, capacitorEnergy: 0.5 * p.capacitance * u * u } };
}
function bridgeOracle(p) {
  const leftResistance = p.r1 + p.r2;
  const rightResistance = p.sliderR + p.r2;
  const parallel = leftResistance * rightResistance / (leftResistance + rightResistance);
  const totalCurrent = p.emf / (p.internalR + parallel);
  const terminalVoltage = p.emf - totalCurrent * p.internalR;
  const branchCurrent1 = terminalVoltage / leftResistance;
  const branchCurrent2 = terminalVoltage / rightResistance;
  const leftPlate = branchCurrent1 * p.r2;
  const rightPlate = branchCurrent2 * p.r2;
  const capVoltage = leftPlate - rightPlate;
  const resistorLoss = totalCurrent ** 2 * p.internalR +
    branchCurrent1 ** 2 * (p.r1 + p.r2) + branchCurrent2 ** 2 * (p.sliderR + p.r2);
  return {
    leftResistance, rightResistance, totalCurrent, terminalVoltage, branchCurrent1, branchCurrent2,
    leftPlate, rightPlate, capVoltage, capCharge: p.capacitance * capVoltage,
    capEnergy: 0.5 * p.capacitance * capVoltage ** 2, resistorLoss
  };
}
function assertBridge(state, p, t, label) {
  assertSolutionDefined(state, label);
  assert.equal(state.topology, 'rc-bridge-charge', label + ' exact bridge topology');
  close(state.t, t, label + ' time');
  const e = bridgeOracle(p);
  for (const key of ['totalCurrent', 'terminalVoltage', 'branchCurrent1', 'branchCurrent2',
    'capVoltage', 'capCharge']) close(state[key], e[key], label + ' independent ' + key);
  close(state.branchCurrent1 + state.branchCurrent2, state.totalCurrent, label + ' DC KCL');
  close(state.terminalVoltage + state.totalCurrent * p.internalR, p.emf, label + ' source KVL');
  close(state.capVoltage, e.leftPlate - e.rightPlate, label + ' signed capacitor polarity');
  close(state.capCurrent, 0, label + ' DC-equilibrium capacitor current');
  close(state.capCharge, p.capacitance * state.capVoltage, label + ' Q=CU');
  close(state.capacitorEnergy, 0.5 * p.capacitance * state.capVoltage ** 2, label + ' W=CU²/2');
  close(p.emf * state.totalCurrent, e.resistorLoss, label + ' independent circuit power balance');
  return e;
}
function nonlinearCurrent(mode, u) {
  if (mode === 'lamp') return 0.25 * Math.pow(Math.abs(u) + 1e-6, -0.35) * u;
  return 1e-12 * Math.expm1(Math.min(u / 0.026, 40));
}
function nonlinearOracle(p, mode) {
  const seriesR = p.internalR + p.sliderR;
  const residual = u => u + seriesR * nonlinearCurrent(mode, u) - p.emf;
  let lo = 0, hi = p.emf;
  for (let n = 0; n < 100; n++) {
    const mid = (lo + hi) / 2;
    if (residual(mid) > 0) hi = mid;
    else lo = mid;
  }
  const voltage = (lo + hi) / 2;
  const current = nonlinearCurrent(mode, voltage);
  const sourcePower = p.emf * current;
  const loadPower = voltage * current;
  return { seriesR, voltage, current, sourcePower, loadPower,
    efficiency: sourcePower > 0 ? loadPower / sourcePower : 0,
    seriesLoss: current * current * seriesR };
}
function assertNonlinear(state, p, mode, label, expectedTime = 0) {
  assertSolutionDefined(state, label);
  assert.equal(state.topology, 'nonlinear-lamp-diode', label + ' exact nonlinear topology');
  close(state.t, expectedTime, label + ' expected simulation epoch', 1e-7);
  const e = nonlinearOracle(p, mode);
  close(state.totalCurrent, e.current, label + ' independently bisected load current');
  close(state.branchCurrent1, e.current, label + ' nonlinear load current');
  close(state.branchCurrent2, 0, label + ' unconnected branch');
  close(state.terminalVoltage, e.voltage, label + ' nonlinear load voltage');
  close(state.outputPower, e.loadPower, label + ' load power');
  close(state.sourceTerminalVoltage, p.emf - e.current * p.internalR, label + ' source terminal voltage');
  close(state.terminalVoltage + e.current * e.seriesR, p.emf, label + ' nonlinear series KVL');
  close(state.efficiency, e.efficiency, label + ' load/source efficiency');
  close(e.sourcePower, e.loadPower + e.seriesLoss, label + ' independent energy balance');
  return e;
}
async function recordPlacement(page, specEdit, offline) {
  const button = page.getByTestId('direct-scalar-' + specEdit.group);
  await button.waitFor({ state: 'visible' });
  const frame = await page.getByTestId(offline ? 'sf-canvas' : 'simulation-canvas').evaluate(el => ({
    view: JSON.parse(el.dataset.b2View || 'null'), rect: el.getBoundingClientRect().toJSON()
  }));
  assert.ok(frame.view && frame.rect.width > 0 && frame.rect.height > 0, 'actual viewport and canvas bounds');
  const ppm = Math.min(frame.view.width, frame.view.height) * 0.24 * frame.view.scale;
  const projected = {
    x: frame.rect.x + (0.45 * frame.view.width + frame.view.offsetX + specEdit.world.x * ppm) * frame.rect.width / frame.view.width,
    y: frame.rect.y + (0.50 * frame.view.height + frame.view.offsetY - specEdit.world.y * ppm) * frame.rect.height / frame.view.height
  };
  const box = await button.boundingBox();
  assert.ok(box, specEdit.group + ' visible chip box');
  const center = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const distance = Math.hypot(center.x - projected.x, center.y - projected.y);
  assert.ok(distance <= 180, specEdit.group + ' visually stays local to its authored component anchor; px=' + distance);
  const panel = page.locator('[data-testid="' + (offline ? 'sf-parameter-panel' : 'right-control-panel') + '"]');
  const panelBox = await panel.isVisible().catch(() => false) ? await panel.boundingBox() : null;
  const overlapsPanel = Boolean(panelBox && box.x < panelBox.x + panelBox.width && box.x + box.width > panelBox.x &&
    box.y < panelBox.y + panelBox.height && box.y + box.height > panelBox.y);
  assert.equal(overlapsPanel, false, specEdit.group + ' is not covered by the actual inspector');
  const hit = await page.evaluate(({ x, y }) => {
    const el = document.elementFromPoint(x, y);
    const button = el?.closest('button[data-testid]');
    return button?.dataset.testid || el?.getAttribute('data-testid') || null;
  }, center);
  assert.equal(hit, 'direct-scalar-' + specEdit.group, specEdit.group + ' chip-center hit test');
  return { group: specEdit.group, key: specEdit.key, world: specEdit.world, projected, box, center, distance,
    panelBox, overlapsPanel, hit, label: await button.innerText() };
}
async function applyDirectEdit(page, specEdit, expectedBefore, offline, row) {
  const placement = await recordPlacement(page, specEdit, offline);
  await press(page.getByTestId('direct-scalar-' + specEdit.group));
  const input = page.getByTestId('direct-scalar-value-' + specEdit.key);
  await input.waitFor({ state: 'visible' });
  const constraints = {
    type: await input.getAttribute('type'),
    min: Number(await input.getAttribute('min')),
    max: Number(await input.getAttribute('max')),
    step: Number(await input.getAttribute('step')),
    before: Number(await input.inputValue())
  };
  assert.equal(constraints.type, 'number', specEdit.key + ' visible native numeric editor');
  for (const key of ['min', 'max', 'step']) close(constraints[key], specEdit.constraints[key], specEdit.key + ' schema ' + key, 1e-9);
  close(constraints.before, expectedBefore, specEdit.key + ' editor opens at actual current value');
  await input.fill(String(specEdit.value));
  assert.equal(await input.evaluate(el => el.checkValidity()), true, specEdit.key + ' value conforms to native step and range');
  const native = { type: constraints.type, min: constraints.min, max: constraints.max, step: constraints.step };
  const apply = input.locator('xpath=..').getByRole('button', { name: '应用' });
  await press(apply);
  const inspectorId = paramId(specEdit.key);
  await page.waitForFunction(({ id, value }) => Number(document.querySelector('[data-testid="' + id + '"]')?.value) === value,
    { id: inspectorId, value: specEdit.value });
  const readback = await readParam(page, specEdit.key, row);
  close(readback, specEdit.value, 'post-apply persistent inspector readback for ' + specEdit.key);
  const record = { ...placement, valueBefore: constraints.before, applied: specEdit.value, native, inspectorReadback: readback };
  row.edits.push(record);
  await screenshot(page, row, 'after-' + specEdit.key);
  return record;
}
async function discoverSwitch(page, marker = /二极管|diode/i, row = null) {
  if (!offline) {
    const caption = /充电初态/.test(marker.source)
      ? '充电初态（取消为放电；重置时间）'
      : '二极管（取消为灯泡）';
    const panel = page.getByTestId('right-control-panel');
    await panel.waitFor({ state: 'visible' });
    // Resolve from the real native checkbox outward, not page.getByText().first():
    // the app can retain a duplicate hidden caption while a visible row owns the live switch.
    const locateAssociation = () => page.evaluate(({ caption }) => {
      const normalize = value => String(value || '').replace(/\s+/g, ' ').trim();
      const visible = el => {
        const r = el.getBoundingClientRect(), s = getComputedStyle(el);
        return s.display !== 'none' && s.visibility !== 'hidden' && r.width > 0 && r.height > 0;
      };
      const panel = document.querySelector('[data-testid="right-control-panel"]');
      if (!panel) return { panelMissing: true, disclosure: null, allCaptionCount: 0, renderedCaptionCount: 0, candidates: [] };
      const allCaptionNodes = Array.from(panel.querySelectorAll('*')).filter(el => normalize(el.textContent) === caption);
      const captionNodes = allCaptionNodes.filter(el => normalize(el.innerText) === caption && visible(el));
      const details = Array.from(panel.querySelectorAll('details')).find(el =>
        normalize(el.querySelector('summary')?.innerText).includes('更多参数与图层'));
      const allInputs = Array.from(panel.querySelectorAll('input[type="checkbox"]'));
      const candidates = [];
      for (const captionNode of captionNodes) {
        let scope = captionNode;
        while (scope && scope !== panel) {
          const inputs = Array.from(scope.querySelectorAll('input[type="checkbox"]'));
          if (inputs.length > 1) break;
          if (inputs.length === 1) {
            const input = inputs[0];
            const cr = captionNode.getBoundingClientRect(), ir = input.getBoundingClientRect(), fr = scope.getBoundingClientRect();
            candidates.push({
              index: allInputs.indexOf(input), type: input.type, checked: input.checked,
              caption, captionTag: captionNode.tagName,
              captionRect: { x: cr.x, y: cr.y, width: cr.width, height: cr.height },
              inputRect: { x: ir.x, y: ir.y, width: ir.width, height: ir.height },
              fieldRect: { x: fr.x, y: fr.y, width: fr.width, height: fr.height },
              fieldTag: scope.tagName, fieldClass: String(scope.className || '').slice(0,160),
              fieldText: normalize(scope.innerText).slice(0,240),
              fieldCheckboxCount: inputs.length, captionVisible: visible(captionNode), inputVisible: visible(input)
            });
            break;
          }
          scope = scope.parentElement;
        }
      }
      const unique = new Map();
      for (const candidate of candidates) if (candidate.index >= 0 && !unique.has(candidate.index)) unique.set(candidate.index, candidate);
      return { panelMissing: false,
        disclosure: details ? { open: details.open, summary: normalize(details.querySelector('summary')?.innerText) } : null,
        allCaptionCount: allCaptionNodes.length, renderedCaptionCount: captionNodes.length,
        candidates: Array.from(unique.values()) };
    }, { caption });
    let association = await locateAssociation();
    let disclosureRetry = null;
    if (!association.panelMissing && association.candidates.length === 0) {
      // If the actual field is inside the authored collapsed details, open only
      // that summary and retry the exact-caption/single-checkbox mapping.
      const wasOpen = association.disclosure?.open ?? null;
      await ensureWebParameterDetails(page, row);
      association = await locateAssociation();
      disclosureRetry = { reason: 'no visible exact-caption checkbox row before authored disclosure', wasOpen,
        nowOpen: association.disclosure?.open ?? null };
    }
    assert.equal(association.panelMissing, false, 'visible actual Web parameter pane exists');
    assert.equal(association.candidates.length, 1,
      'exact switch caption maps through its smallest visible single-checkbox field row to one native checkbox: ' +
      JSON.stringify({ ...association, disclosureRetry }));
    let match = association.candidates[0];
    assert.equal(match.type, 'checkbox', 'switch field uses a native checkbox');
    assert.ok(match.inputVisible && match.captionVisible, 'actual caption and associated native checkbox are rendered');
    const inputs = page.locator('[data-testid="right-control-panel"] input[type="checkbox"]');
    const locator = inputs.nth(match.index);
    await locator.scrollIntoViewIfNeeded();
    const bounds = await locator.boundingBox();
    const viewport = await page.evaluate(() => ({ width: innerWidth, height: innerHeight }));
    assert.ok(await locator.isVisible() && bounds && bounds.width > 0 && bounds.height > 0 &&
      bounds.y >= -1 && bounds.y + bounds.height <= viewport.height + 1,
    'actual native switch is scrolled into the visible viewport: ' + JSON.stringify({ caption, bounds, viewport }));
    association = await locateAssociation();
    assert.equal(association.candidates.length, 1, 'the same exact switch row remains unique after real scroll');
    match = association.candidates[0];
    assert.equal(match.index, Number(await locator.evaluate(el =>
      Array.from(document.querySelectorAll('[data-testid="right-control-panel"] input[type="checkbox"]')).indexOf(el))),
    'associated switch locator remains the same native input after scrolling');
    assert.ok(Math.abs((match.captionRect.y + match.captionRect.height / 2) -
      (match.inputRect.y + match.inputRect.height / 2)) <= 48,
    'exact caption and checkbox share the same rendered control row');
    if (row) {
      row.switchAssociations ??= [];
      row.switchAssociations.push({ caption, ...match, viewport, disclosureRetry,
        associatedBy: 'smallest parameter-pane descendant containing exact rendered caption and exactly one native checkbox' });
    }
    return { locator, label: null, labelVisible: match.captionVisible, inputVisible: true,
      nativeType: match.type, current: Boolean(match.checked), description: caption, bounds, association: match };
  }
  const inputs = page.locator('input[type="checkbox"]');
  const count = await inputs.count();
  const matches = [];
  for (let i = 0; i < count; i++) {
    const input = inputs.nth(i);
    const meta = await input.evaluate(el => {
      const labels = el.labels ? Array.from(el.labels).map(x => x.innerText).join(' ') : '';
      const wrappedLabel = el.closest('label')?.innerText || '';
      const parentText = el.parentElement?.innerText || '';
      return { id: el.id || '', labels, wrappedLabel, parentText, checked: el.checked, type: el.type };
    });
    if (new RegExp(marker.source, marker.flags).test(meta.labels + ' ' + meta.wrappedLabel + ' ' + meta.parentText)) matches.push({ input, meta, index: i });
  }
  assert.equal(matches.length, 1, 'one visible inspector checkbox is semantically labelled for the requested native switch');
  const found = matches[0];
  assert.equal(found.meta.type, 'checkbox', 'switch is an actual native checkbox');
  const inputVisible = await found.input.isVisible();
  const byId = found.meta.id ? page.locator('label[for="' + found.meta.id.replace(/"/g, '\\"') + '"]') : page.locator('label').filter({ hasText: marker }).first();
  const semanticLabel = page.locator('label').filter({ hasText: marker }).first();
  const label = await byId.count() && await byId.isVisible().catch(() => false) ? byId : semanticLabel;
  const labelVisible = await label.count() ? await label.isVisible().catch(() => false) : false;
  assert.ok(inputVisible || labelVisible, 'actual user-facing switch control or its associated label is visible');
  const bounds = inputVisible ? await found.input.boundingBox() : await label.boundingBox();
  assert.ok(bounds && bounds.width > 0 && bounds.height > 0, 'visible toggle hit target has real screen bounds');
  return { locator: found.input, label, labelVisible, inputVisible, nativeType: found.meta.type,
    current: Boolean(found.meta.checked), description: (found.meta.labels + ' ' + found.meta.wrappedLabel + ' ' + found.meta.parentText).trim(), bounds };
}
async function setSwitch(page, desired, record) {
  const checked = await record.locator.isChecked();
  if (checked !== desired) {
    if (record.inputVisible) {
      if (desired) await record.locator.check();
      else await record.locator.uncheck();
    } else {
      await record.label.click();
    }
  }
  assert.equal(await record.locator.isChecked(), desired, 'actual inspector checkbox now equals requested diode/lamp mode');
  return { label: record.description, bounds: record.bounds, nativeType: record.nativeType, checked: desired,
    interaction: record.inputVisible ? 'Playwright check/uncheck of native visible checkbox' : 'click associated rendered label for native checkbox' };
}
async function run(spec) {
  const row = { preset: spec.preset, topology: spec.topology, host, status: 'HOLD', phase: 'new-context', images: [], edits: [], parameterReadbacks: [], switchAssociations: [] };
  const context = await browser.newContext({
    offline, hasTouch: true, locale: 'zh-CN', viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1, serviceWorkers: 'block'
  });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  page.on('pageerror', error => report.pageErrors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') report.consoleErrors.push(message.text()); });
  page.on('request', request => {
    if (/^https?:/.test(request.url()) && (!site || !request.url().startsWith(site.origin + '/'))) report.externalRequests.push(request.url());
  });
  page.on('requestfailed', request => report.failedRequests.push({ url: request.url(), error: request.failure()?.errorText }));
  const canvas = page.getByTestId(canvasId);
  const frame = async () => canvas.evaluate(el => ({
    state: JSON.parse(el.dataset.b2Rendered || 'null'),
    view: JSON.parse(el.dataset.b2View || 'null'),
    rect: el.getBoundingClientRect().toJSON()
  }));
  try {
    if (offline) {
      const fixture = path.resolve('artifacts/direct-offline-html/' + spec.preset + '.html');
      const bytes = fs.readFileSync(fixture);
      report.fileFixtures[spec.preset] = { path: path.relative(root, fixture), bytes: bytes.length, sha256: sha(bytes) };
      await page.goto(pathToFileURL(fixture).href, { waitUntil: 'domcontentloaded' });
      row.phase = 'open-actual-parameter-disclosure';
      row.inspectorDisclosure = await ensureInspectorOpen(page);
      assert.equal(await page.locator('[data-preset-id="' + spec.preset + '"]').getAttribute('aria-pressed'), 'true',
        'exact offline stock fixture selected');
    } else {
      await page.goto(site.origin + '/PhysForge/?model=' + encodeURIComponent(model), { waitUntil: 'domcontentloaded' });
      row.phase = 'open-actual-parameter-disclosure';
      row.inspectorDisclosure = await ensureInspectorOpen(page);
      await page.getByTestId('preset-select').selectOption(spec.preset);
      assert.equal(await page.getByTestId('preset-select').inputValue(), spec.preset, 'exact web stock preset selected');
    }
    await page.waitForFunction(({ id, topology }) => {
      const el = document.querySelector('[data-testid="' + id + '"]');
      return el?.dataset.b2Rendered && JSON.parse(el.dataset.b2Rendered || 'null')?.topology === topology;
    }, { id: canvasId, topology: spec.topology });
    row.phase = 'verify-stock-parameters';
    for (const [key, expected] of Object.entries(spec.params)) {
      if (key === 'switchClosed') continue;
      close(await readParam(page, key, row), expected, 'exact stock parameter ' + key);
    }
    let stock = fields((await frame()).state);
    assert.equal(stock.topology, spec.topology, 'true canvas state matches preset topology');
    close(stock.t, 0, 'stock state begins at initial epoch');
    row.stockState = stock;
    if (spec.mode === 'rc-charge') {
      row.phase = 'verify-actual-rc-charge-switch';
      const chargeSwitch = await discoverSwitch(page, /充电初态/i, row);
      assert.equal(chargeSwitch.current, true, 'RC charging stock actually selects closed/charging initial mode');
      row.stockChargeSwitch = { label: chargeSwitch.description, bounds: chargeSwitch.bounds, nativeType: chargeSwitch.nativeType, checked: chargeSwitch.current };
    }
    await screenshot(page, row, 'stock');
    for (const item of spec.edits) {
      row.phase = 'read-stock-before-edit:' + item.key;
      const before = await readParam(page, item.key, row);
      close(before, item.key === 'r1' ? spec.params.r1 : item.key === 'capacitance' ? spec.params.capacitance : spec.params.sliderR,
        'selected stock value before direct edit');
      row.phase = 'direct-edit:' + item.key;
      await applyDirectEdit(page, item, before, offline, row);
    }
    const p = { ...spec.params };
    for (const item of spec.edits) p[item.key] = item.value;
    let state = fields((await frame()).state);
    if (spec.mode === 'rc-charge') {
      row.initialPhysics = assertRc(state, p, 0, 'RC after local R1/C edit at t=0');
    } else if (spec.mode === 'bridge-charge') {
      row.initialPhysics = assertBridge(state, p, 0, 'bridge after local C edit at t=0');
    } else {
      row.initialPhysics = assertNonlinear(state, p, 'lamp', 'lamp after local Rp edit at t=0');
    }
    await screenshot(page, row, 'after-all-direct-edits');
    if (spec.mode === 'nonlinear-lamp') {
      row.phase = 'discover-actual-inspector-switch';
      const toggle = await discoverSwitch(page, /二极管|diode/i, row);
      assert.equal(toggle.current, false, 'nonlinear lamp stock selector begins in lamp state');
      row.switchBefore = { label: toggle.description, bounds: toggle.bounds, nativeType: toggle.nativeType, checked: toggle.current };
      row.switchTransitions = [];
      for (const mode of ['diode', 'lamp']) {
        const desired = mode === 'diode';
        const interaction = await setSwitch(page, desired, toggle);
        const expected = nonlinearOracle(p, mode);
        await page.waitForFunction(({ id, current }) => {
          const state = JSON.parse(document.querySelector('[data-testid="' + id + '"]')?.dataset.b2Rendered || 'null');
          return state && Math.abs(state.totalCurrent - current) < 2e-5 * Math.max(1, Math.abs(current));
        }, { id: canvasId, current: expected.current }, { timeout: 10000 });
        state = fields((await frame()).state);
        row.switchTransitions.push({ mode, interaction, independent: assertNonlinear(state, p, mode, 'after actual inspector toggled to ' + mode) });
        await screenshot(page, row, 'actual-switch-' + mode);
      }
    }
    const play = page.getByTestId(offline ? 'sf-play-pause' : 'btn-play-pause');
    await press(play);
    await page.waitForFunction(({ id }) => {
      const state = JSON.parse(document.querySelector('[data-testid="' + id + '"]')?.dataset.b2Rendered || 'null');
      return state && state.t > 0.1;
    }, { id: canvasId }, { timeout: 10000 });
    const dynamic = fields((await frame()).state);
    if (spec.mode === 'rc-charge') row.dynamicPhysics = assertRc(dynamic, p, dynamic.t, 'actual RC charge after direct edits');
    else if (spec.mode === 'bridge-charge') row.dynamicPhysics = assertBridge(dynamic, p, dynamic.t, 'bridge remains at DC equilibrium after C edit');
    else {
      row.dynamicPhysics = assertNonlinear(dynamic, p, 'lamp', 'lamp mode remains physical while time advances', dynamic.t);
    }
    assert.ok(dynamic.t > 0.1 && dynamic.t < 2, 'actual animation time advanced over a bounded short observation');
    for (const item of spec.edits) assert.equal(await page.getByTestId('direct-scalar-' + item.group).isVisible(), false,
      item.group + ' initial-only direct editor is hidden during real dynamics');
    await screenshot(page, row, 'true-dynamics');
    await press(play);
    await press(offline ? page.getByRole('button', { name: '复位', exact: true }) : page.getByTestId('btn-reset'));
    await page.waitForFunction(({ id }) => JSON.parse(document.querySelector('[data-testid="' + id + '"]')?.dataset.b2Rendered || 'null')?.t === 0,
      { id: canvasId });
    const reset = fields((await frame()).state);
    for (const item of spec.edits) close(await readParam(page, item.key, row), item.value,
      'reset retains exact object-local ' + item.key);
    row.phase = 'actual-dynamics';
    for (const item of spec.edits) assert.equal(await page.getByTestId('direct-scalar-' + item.group).isVisible(), true,
      item.group + ' initial-only direct editor returns at reset');
    if (spec.mode === 'rc-charge') row.afterReset = assertRc(reset, p, 0, 'RC reset after dynamics preserves edited R1/C');
    else if (spec.mode === 'bridge-charge') row.afterReset = assertBridge(reset, p, 0, 'bridge reset after dynamics preserves edited C');
    else {
      assert.equal((await discoverSwitch(page, /二极管|diode/i, row)).current, false, 'reset preserves final actual lamp selector choice');
      row.afterReset = assertNonlinear(reset, p, 'lamp', 'nonlinear reset preserves Rp and lamp mode');
    }
    await screenshot(page, row, 'reset-with-edits-retained');
    row.status = 'PASS_SCOPED_B2_CHARGE_LOAD';
    return row;
  } catch (error) {
    row.status = 'HOLD';
    row.error = String(error.stack || error);
    row.diagnostics = await captureCaseDiagnostics(page, row.phase || 'unknown').catch(diagnosticError => ({ captureError: String(diagnosticError) }));
    row.partialFrame = await frame().catch(() => null);
    await screenshot(page, row, 'HOLD').catch(() => {});
    return row;
  } finally {
    if (row.inspectorDisclosure?.actualDisclosure) {
      try {
        const panel = page.getByTestId(row.inspectorDisclosure.panelId);
        const toggle = page.getByTestId(offline ? 'sf-toggle-parameters' : 'btn-tools-parameter-panel');
        if (await panel.isVisible().catch(() => false)) {
          if (await toggle.getAttribute('aria-expanded') === 'true') await press(toggle);
          await panel.waitFor({ state: 'hidden' });
        }
        row.inspectorRestored = { originalVisible: row.inspectorDisclosure.wasVisible, restoredVisible: await panel.isVisible().catch(() => false), actualDisclosureReversed: true };
      } catch (restoreError) {
        row.inspectorRestoreError = String(restoreError.stack || restoreError);
        row.status = 'HOLD';
      }
    } else if (row.inspectorDisclosure) {
      row.inspectorRestored = { originalVisible: true, restoredVisible: await page.getByTestId(row.inspectorDisclosure.panelId).isVisible().catch(() => false), actualDisclosureReversed: false };
    }
    if (!offline && row.parameterDisclosure?.openedByAudit) {
      try {
        const panel = page.getByTestId('right-control-panel');
        const disclosure = panel.locator('details').filter({ hasText: '更多参数与图层' }).first();
        if (await disclosure.count() && await disclosure.evaluate(el => el.open)) {
          await press(disclosure.locator('summary').first());
        }
        const restoredClosed = await disclosure.evaluate(el => !el.open);
        row.parameterDisclosure.restoredClosed = restoredClosed;
        assert.equal(restoredClosed, true, 'audit restores authored details to its original collapsed state');
      } catch (restoreError) {
        row.parameterDisclosure.restoreError = String(restoreError.stack || restoreError);
        row.status = 'HOLD';
      }
    }
    await context.close();
  }
}
try {
  for (const spec of cases) report.rows.push(await run(spec));
  if (report.pageErrors.length || report.consoleErrors.length || report.externalRequests.length ||
      report.failedRequests.length || report.rows.some(row => row.status !== 'PASS_SCOPED_B2_CHARGE_LOAD')) {
    process.exitCode = 1;
  } else report.status = 'PASS_SCOPED_B2_CHARGE_LOAD';
} finally {
  fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
  await browser.close();
  if (site) await new Promise(resolve => site.server.close(resolve));
}
