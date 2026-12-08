import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const offline = process.argv[2] === 'offline';
const host = offline ? 'file' : 'web';
const model = 'builder-circuit-mna';
const root = process.cwd();
const out = path.join(root, 'artifacts/dot-direct-b2-r1-r2-' + host);
const canvasId = offline ? 'sf-canvas' : 'simulation-canvas';
const paramId = key => (offline ? 'sf-param-' : 'param-slider-') + key;
const cases = [
  {
    preset: 'series-parallel-branches', topology: 'series-parallel-dynamic',
    E: 12, r: 2, R1: 4, R2: 6, Rp: 3, C: null,
    edits: [{ key: 'r1', value: 5, group: 'circuit-r1', anchor: { x: -0.04, y: 1.12 } },
      { key: 'r2', value: 8, group: 'circuit-r2', anchor: { x: 0.32, y: 0 } }]
  },
  {
    preset: 'bridge-capacitor-polarity', topology: 'rc-bridge-charge',
    E: 12, r: 0.5, R1: 4, R2: 6, Rp: 2, C: 0.1,
    edits: [{ key: 'r1', value: 5, group: 'circuit-r1', anchor: { x: -0.22, y: 0.555 } },
      { key: 'r2', value: 8, group: 'circuit-r2', anchor: { x: 1.70, y: -0.555 },
        requiredLabel: /两支路联动|左右两臂|两侧.*相同|两臂.*相同/i }]
  }
];
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const report = {
  sourceRevision: process.env.GITHUB_SHA || 'UNKNOWN',
  exactBase: '7f0ae819ab4d1c27cc4f1490d347d27d84e8a085',
  model, host, status: 'HOLD',
  scope: {
    presets: cases.map(c => c.preset),
    only: ['R1/R2 object-local initial-only scalar controls on series-parallel and bridge'],
    reused: [
      { run: 48033527814, scope: 'series-parallel/bridge Rp rail, KCL and camera only; R1/R2 scalar groups were not exercised' },
      { run: 48030652216, scope: 'RC discharge R1/C group already exercised in web/file; intentionally not repeated' },
      { run: 48056462853, scope: 'offline UHD only; not repeated' },
      { receipt: 'RECEIPT_R158_B2_WEB_UHD_PENDING.md', scope: 'root-verified R158 web UHD PASS; presentation only, not repeated' }
    ],
    exactGroupIds: ['circuit-r1', 'circuit-r2'],
    anchorContract: 'world-space object anchors from pkg-circuit-b2-direct-controls.md; bridge R2 is one explicit linked left/right lower-arm parameter',
    reusedSeparate: ['existing source E/r controls', 'existing Rp geometry rail/touch/camera', 'preset topology/switch selectors'],
    hardware: 'NOT_RUN; browser CDP/native UI only, no physical device',
    strictFullModelAcceptance: 'NOT_RUN; two presets and two direct scalar roles only'
  },
  fileFixture: null, rows: [], pageErrors: [], consoleErrors: [],
  externalRequests: [], failedRequests: [], images: []
};
fs.mkdirSync(out, { recursive: true });
const site = offline ? null : await startDistServer();
const browser = await launchBrowser();
const close = (actual, expected, label, tolerance = 5e-7) => {
  assert.ok(Number.isFinite(actual) && Number.isFinite(expected) &&
    Math.abs(actual - expected) <= tolerance * Math.max(1, Math.abs(expected)),
    label + ': expected ' + expected + ', got ' + actual);
};
const press = async target => offline ? target.tap() : target.click();
async function screenshot(page, row, label) {
  const name = row.preset + '-' + host + '-' + label + '.png';
  const bytes = await page.screenshot({ path: path.join(out, name), animations: 'disabled' });
  const item = { name, sha256: sha(bytes), bytes: bytes.length,
    width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
  report.images.push(item);
  row.images.push(item);
}
function oracle(p, r1, r2) {
  if (p.topology === 'series-parallel-dynamic') {
    const Rp = p.Rp;
    const parallel = r2 * Rp / (r2 + Rp);
    const totalCurrent = p.E / (p.r + r1 + parallel);
    const terminalVoltage = p.E - p.r * totalCurrent;
    const parallelVoltage = totalCurrent * parallel;
    const branchCurrent1 = parallelVoltage / r2;
    const branchCurrent2 = parallelVoltage / Rp;
    return {
      totalCurrent, terminalVoltage, branchCurrent1, branchCurrent2,
      outputPower: terminalVoltage * totalCurrent,
      inferredNode2: terminalVoltage,
      inferredNode3: parallelVoltage,
      sourcePower: p.E * totalCurrent,
      resistorLoss: p.r * totalCurrent ** 2 + r1 * totalCurrent ** 2 +
        r2 * branchCurrent1 ** 2 + Rp * branchCurrent2 ** 2
    };
  }
  const Rp = p.Rp;
  const leftArm = r1 + r2, rightArm = Rp + r2;
  const parallel = leftArm * rightArm / (leftArm + rightArm);
  const totalCurrent = p.E / (p.r + parallel);
  const terminalVoltage = p.E - p.r * totalCurrent;
  const branchCurrent1 = terminalVoltage / leftArm;
  const branchCurrent2 = terminalVoltage / rightArm;
  const leftNode = branchCurrent1 * r2;
  const rightNode = branchCurrent2 * r2;
  const capVoltage = leftNode - rightNode;
  return {
    totalCurrent, terminalVoltage, branchCurrent1, branchCurrent2,
    outputPower: terminalVoltage * totalCurrent,
    inferredNode2: terminalVoltage, inferredNode3: leftNode, inferredNode4: rightNode,
    capVoltage, capCharge: p.C * capVoltage,
    capacitorEnergy: 0.5 * p.C * capVoltage ** 2,
    sourcePower: p.E * totalCurrent,
    resistorLoss: p.r * totalCurrent ** 2 + r1 * branchCurrent1 ** 2 +
      r2 * branchCurrent1 ** 2 + Rp * branchCurrent2 ** 2 + r2 * branchCurrent2 ** 2
  };
}
function assertPhysics(state, p, r1, r2, label) {
  assert.ok(state, label + ' actual canvas-exported state exists');
  assert.equal(state.topology, p.topology, label + ' exact selected topology');
  close(state.t, 0, label + ' remains at reset epoch', 1e-9);
  assert.equal(state.solutionDefined, 1, label + ' finite classroom solution');
  const expected = oracle(p, r1, r2);
  for (const key of ['totalCurrent', 'terminalVoltage', 'branchCurrent1', 'branchCurrent2', 'outputPower']) {
    close(state[key], expected[key], label + ' independent ' + key);
  }
  close(state.branchCurrent1 + state.branchCurrent2, state.totalCurrent, label + ' KCL');
  close(state.terminalVoltage + state.totalCurrent * p.r, p.E, label + ' source-loop KVL');
  close(expected.sourcePower, expected.resistorLoss, label + ' independent resistor power balance');
  if (p.topology === 'series-parallel-dynamic') {
    close(state.branchCurrent1 * r2, expected.inferredNode3, label + ' inferred lower parallel-node voltage via R2 branch');
    close(state.branchCurrent2 * p.Rp, expected.inferredNode3, label + ' same parallel-node voltage via Rp branch');
    close(state.terminalVoltage, expected.inferredNode2, label + ' source-side resistor node voltage');
  } else {
    close(state.branchCurrent1 * r2, expected.inferredNode3, label + ' inferred left lower-node voltage via R2');
    close(state.branchCurrent2 * r2, expected.inferredNode4, label + ' inferred right lower-node voltage via linked R2');
    close(state.capVoltage, expected.capVoltage, label + ' signed bridge capacitor voltage');
    close(state.capCharge, expected.capCharge, label + ' signed bridge capacitor charge');
    close(state.capacitorEnergy, expected.capacitorEnergy, label + ' nonnegative capacitor energy');
    close(state.capCurrent, 0, label + ' initial DC capacitor current');
  }
  return { params: { r1, r2 }, expected,
    rendered: Object.fromEntries(['topology','t','solutionDefined','totalCurrent','terminalVoltage','branchCurrent1','branchCurrent2','outputPower','capVoltage','capCharge','capacitorEnergy','capCurrent']
      .filter(k => k in state).map(k => [k, state[k]])),
    inferredNodeVoltages: p.topology === 'series-parallel-dynamic'
      ? { sourceSide: state.terminalVoltage, commonParallel: state.branchCurrent1 * r2 }
      : { sourceSide: state.terminalVoltage, leftLower: state.branchCurrent1 * r2, rightLower: state.branchCurrent2 * r2 }
  };
}
async function run(spec) {
  const row = { preset: spec.preset, topology: spec.topology, host, status: 'HOLD', images: [], edits: [] };
  const context = await browser.newContext({
    offline, hasTouch: true, locale: 'zh-CN', viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1, serviceWorkers: 'block'
  });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  page.on('pageerror', e => report.pageErrors.push(e.message));
  page.on('console', e => { if (e.type() === 'error') report.consoleErrors.push(e.text()); });
  page.on('request', req => {
    if (/^https?:/.test(req.url()) && (!site || !req.url().startsWith(site.origin + '/'))) {
      report.externalRequests.push(req.url());
    }
  });
  page.on('requestfailed', req => report.failedRequests.push({ url: req.url(), error: req.failure()?.errorText }));
  const canvas = page.getByTestId(canvasId);
  const frame = () => canvas.evaluate(el => ({
    state: JSON.parse(el.dataset.b2Rendered || 'null'),
    view: JSON.parse(el.dataset.b2View || 'null'),
    rect: el.getBoundingClientRect().toJSON()
  }));
  const read = async key => Number(await page.getByTestId(paramId(key)).inputValue());
  const groupButton = group => page.getByTestId('direct-scalar-' + group);
  async function checkAnchor(specEdit) {
    const button = groupButton(specEdit.group);
    await button.waitFor({ state: 'visible' });
    const current = await frame();
    const { view, rect } = current;
    assert.ok(view && rect.width > 0 && rect.height > 0, 'actual B2 view and canvas bounds exist');
    const ppm = Math.min(view.width, view.height) * 0.24 * view.scale;
    const expected = {
      x: rect.x + (0.45 * view.width + view.offsetX + specEdit.anchor.x * ppm) * rect.width / view.width,
      y: rect.y + (0.50 * view.height + view.offsetY - specEdit.anchor.y * ppm) * rect.height / view.height
    };
    const box = await button.boundingBox();
    assert.ok(box, specEdit.group + ' actual visible chip bounding box');
    const center = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    const distance = Math.hypot(center.x - expected.x, center.y - expected.y);
    assert.ok(distance <= 180, specEdit.group + ' remains physically local to its authored resistor anchor; distance=' + distance);
    const panel = page.locator('[data-testid="' + (offline ? 'sf-parameter-panel' : 'right-control-panel') + '"]');
    const panelBox = await panel.isVisible().catch(() => false) ? await panel.boundingBox() : null;
    const overlapsPanel = Boolean(panelBox && box.x < panelBox.x + panelBox.width && box.x + box.width > panelBox.x &&
      box.y < panelBox.y + panelBox.height && box.y + box.height > panelBox.y);
    assert.equal(overlapsPanel, false, specEdit.group + ' chip is not obscured by the real parameter panel');
    const hit = await page.evaluate(({ x, y, testid }) => {
      const el = document.elementFromPoint(x, y);
      const button = el?.closest('button[data-testid]');
      return { tag: el?.tagName || null, testid: button?.dataset.testid || el?.getAttribute('data-testid') || null };
    }, { x: center.x, y: center.y, testid: 'direct-scalar-' + specEdit.group });
    assert.equal(hit.testid, 'direct-scalar-' + specEdit.group, specEdit.group + ' real center hit-test reaches its own scalar button');
    return { group: specEdit.group, label: await button.innerText(), anchor: specEdit.anchor,
      projectedAnchor: expected, chipRect: box, parameterPanelRect: panelBox, overlapsPanel, actualCenterHit: hit,
      chipCenter: center, pixelDistance: distance };
  }
  async function edit(specEdit, p) {
    const placement = await checkAnchor(specEdit);
    if (specEdit.requiredLabel) assert.match(placement.label, specEdit.requiredLabel,
      'linked bridge R2 label must state its shared left/right physical meaning');
    const button = groupButton(specEdit.group);
    await press(button);
    const input = page.getByTestId('direct-scalar-value-' + specEdit.key);
    await input.waitFor({ state: 'visible' });
    const nativeConstraints = {
      type: await input.getAttribute('type'),
      min: await input.getAttribute('min'),
      max: await input.getAttribute('max'),
      step: await input.getAttribute('step')
    };
    assert.equal(nativeConstraints.type, 'number', specEdit.key + ' is an explicit numeric SI parameter');
    assert.equal(nativeConstraints.min, '1', specEdit.key + ' min follows native schema');
    assert.equal(nativeConstraints.max, '20', specEdit.key + ' dynamic classroom max');
    assert.equal(nativeConstraints.step, '1', specEdit.key + ' exact one-ohm lattice');
    const before = Number(await input.inputValue());
    assert.equal(before, specEdit.key === 'r1' ? (row.currentR1 ?? p.R1) : (row.currentR2 ?? p.R2),
      specEdit.key + ' editor starts at current actual value');
    await input.fill(String(specEdit.value));
    assert.equal(await input.evaluate(el => el.checkValidity()), true, specEdit.key + ' proposed value is native-valid');
    const apply = input.locator('xpath=..').getByRole('button', { name: '应用' });
    await press(apply);
    const inspectorKey = paramId(specEdit.key);
    await page.waitForFunction(({ id, value }) => Number(document.querySelector('[data-testid="' + id + '"]')?.value) === value,
      { id: inspectorKey, value: specEdit.value });
    const values = {
      r1: await read('r1'), r2: await read('r2'),
      emf: await read('emf'), internalR: await read('internalR'),
      sliderR: await read('sliderR'),
      ...(p.C ? { capacitance: await read('capacitance') } : {})
    };
    close(values.r1, specEdit.key === 'r1' ? specEdit.value : (row.currentR1 ?? p.R1), 'real inspector R1 readback');
    close(values.r2, specEdit.key === 'r2' ? specEdit.value : (row.currentR2 ?? p.R2), 'real inspector R2 readback');
    const state = (await frame()).state;
    const verified = assertPhysics(state, p, values.r1, values.r2, row.preset + ' after ' + specEdit.key + '=' + specEdit.value);
    row.currentR1 = values.r1;
    row.currentR2 = values.r2;
    const editRecord = { ...placement, key: specEdit.key, before, applied: specEdit.value,
      nativeConstraints,
      inspectorReadback: values, physics: verified };
    row.edits.push(editRecord);
    await screenshot(page, row, 'after-' + specEdit.key + '-' + specEdit.value);
  }
  try {
    if (offline) {
      const fixture = path.resolve('artifacts/direct-offline-html/' + spec.preset + '.html');
      const bytes = fs.readFileSync(fixture);
      report.fileFixture ||= {};
      report.fileFixture[spec.preset] = { path: path.relative(root, fixture), bytes: bytes.length, sha256: sha(bytes) };
      await page.goto(pathToFileURL(fixture).href, { waitUntil: 'domcontentloaded' });
      assert.equal(await page.locator('[data-preset-id="' + spec.preset + '"]').getAttribute('aria-pressed'), 'true',
        'exact standalone stock fixture selected');
    } else {
      await page.goto(site.origin + '/PhysForge/?model=' + encodeURIComponent(model), { waitUntil: 'domcontentloaded' });
      await page.getByTestId('preset-select').selectOption(spec.preset);
      assert.equal(await page.getByTestId('preset-select').inputValue(), spec.preset, 'exact web stock preset selected');
    }
    await page.waitForFunction(({ id, topology }) => {
      const el = document.querySelector('[data-testid="' + id + '"]');
      return el?.dataset.b2View && JSON.parse(el.dataset.b2Rendered || 'null')?.topology === topology;
    }, { id: canvasId, topology: spec.topology });
    for (const [key, want] of [['emf', spec.E], ['internalR', spec.r], ['r1', spec.R1], ['r2', spec.R2], ['sliderR', spec.Rp]]) {
      close(await read(key), want, 'exact stock schema ' + key);
    }
    if (spec.C) close(await read('capacitance'), spec.C, 'exact stock capacitance');
    const stock = assertPhysics((await frame()).state, spec, spec.R1, spec.R2, spec.preset + ' exact stock');
    close((await frame()).state.t, 0, 'stock initial epoch');
    row.stock = stock;
    await screenshot(page, row, 'exact-stock');
    for (const item of spec.edits) await edit(item, spec);
    const afterEdits = assertPhysics((await frame()).state, spec, row.currentR1, row.currentR2, spec.preset + ' after all direct edits');
    const beforePlay = await frame();
    await press(page.getByTestId(offline ? 'sf-play-pause' : 'btn-play-pause'));
    await page.waitForFunction(id => (JSON.parse(document.querySelector('[data-testid="' + id + '"]')?.dataset.b2Rendered || 'null')?.t || 0) > 0.12,
      canvasId);
    for (const item of spec.edits) {
      assert.equal(await groupButton(item.group).isVisible(), false, item.group + ' initial-only editor is hidden during real dynamics');
    }
    const played = (await frame()).state;
    assert.ok(played.t > 0.12, 'simulation genuinely advanced before initial-only lock check');
    await screenshot(page, row, 'initial-only-lock-dynamic');
    await press(page.getByTestId(offline ? 'sf-play-pause' : 'btn-play-pause'));
    await press((offline ? page.getByRole('button', { name: '复位', exact: true }) : page.getByTestId('btn-reset')));
    await page.waitForFunction(id => JSON.parse(document.querySelector('[data-testid="' + id + '"]')?.dataset.b2Rendered || 'null')?.t === 0,
      canvasId);
    const restored = (await frame()).state;
    const finalR1 = await read('r1'), finalR2 = await read('r2');
    close(finalR1, row.currentR1, 'reset retains directly edited R1');
    close(finalR2, row.currentR2, 'reset retains directly edited R2');
    const afterReset = assertPhysics(restored, spec, finalR1, finalR2, spec.preset + ' reset after dynamics');
    assert.ok(beforePlay.state.t === 0, 'all direct edits originate at the true initial epoch');
    await screenshot(page, row, 'reset-restores-editable-initial-state');
    row.status = 'PASS_SCOPED_B2_R1_R2';
    row.afterEdits = afterEdits;
    row.dynamicLock = { advancedTime: played.t, initialEditorsHidden: true };
    row.afterReset = afterReset;
    return row;
  } catch (error) {
    row.status = 'HOLD';
    row.error = String(error.stack || error);
    row.diagnostics = await frame().catch(() => null);
    await screenshot(page, row, 'HOLD').catch(() => {});
    return row;
  } finally {
    await context.close();
  }
}
try {
  for (const spec of cases) report.rows.push(await run(spec));
  if (report.pageErrors.length || report.consoleErrors.length || report.externalRequests.length ||
      report.failedRequests.length || report.rows.some(row => row.status !== 'PASS_SCOPED_B2_R1_R2')) {
    process.exitCode = 1;
  } else report.status = 'PASS_SCOPED_B2_R1_R2';
} finally {
  fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
  await browser.close();
  if (site) await new Promise(resolve => site.server.close(resolve));
}
