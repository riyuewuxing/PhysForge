#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { spawnSync, execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const BASE = 'b4366ed3763a166b049afe0c9f8d2e25b3aac10b'; // R213
const MODEL = 'builder-circuit-mna';
const PRESET = 'rc-charging-curve';
const TOPOLOGY = 'rc-transient';
const VIEWPORT = { width: 560, height: 800 };
const OUT = path.resolve(process.env.PF_B2_COMPACT_OUT || 'artifacts/dot-direct-b2-compact-touch');
const FIXTURE = path.join(OUT, 'singlefile', 'b2-rc-charging.html');
const DIST = path.resolve('apps/web/dist');
const HOSTS = process.argv[2] === 'web' ? ['web'] : process.argv[2] === 'offline' ? ['offline'] : ['web', 'offline'];
if (process.argv[2] && !['web', 'offline', 'both'].includes(process.argv[2])) {
  throw new Error('usage: node scripts/audit-dot-direct-b2-current-visual-delta.mjs [web|offline|both]');
}

const GROUPS = [
  { id: 'circuit-r1', key: 'r1', label: 'R₁', world: { x: 0.125, y: 1.12 }, before: 9, value: 11, min: 1, max: 20, step: 1 },
  { id: 'circuit-capacitance', key: 'capacitance', label: 'C', world: { x: 1.70, y: 0 }, before: 0.05, value: 0.08, min: 0.01, max: 0.5, step: 0.01 }
];
const INITIAL = { emf: 10, internalR: 1, r1: 9, capacitance: 0.05, switchClosed: true };
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const report = {
  task: 'B2 compact-screen object-local scalar chip reachability and trusted touch editing only; no whole-model claim.',
  base: BASE,
  sourceRevision: process.env.GITHUB_SHA || (() => { try { return execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(); } catch { return 'UNKNOWN'; } })(),
  model: MODEL,
  preset: PRESET,
  viewport: { ...VIEWPORT, deviceScaleFactor: 1, isMobile: true, hasTouch: true },
  scope: {
    groups: GROUPS.map(({ id, key, label, world, before, value, min, max, step }) => ({ id, key, label, world, before, value, min, max, step })),
    hosts: HOSTS,
    sequence: [
      'open Web parameter panel only through the visible toolbar tools menu and its authored parameter toggle; open standalone panel through sf-toggle-parameters',
      'select Web RC-charging stock through its visible native preset selector; seed standalone exact stock through the public exporter --preset argument and verify it without clicking a hidden control',
      'while the inspector is open, measure actual chip/panel overlap and elementFromPoint occlusion separately; do not count open-panel hidden or covered chips as reachable',
      'close the actual panel using its authored close/toggle control, verify the t=0 model state is unchanged, then measure compact stage-only chip rectangles and chip-chip overlap',
      'tap each stage-only object-local chip with trusted browser-native touch; focus its native numeric editor by touch',
      'type through browser keyboard, tap the real Apply button, verify schema and exact inspector readback',
      'independently verify the changed t=0 RC current and energy state'
    ],
    reused: [
      { receipt: 'R99/R107/R110', scope: 'B2 compact stock and native rail/panel evidence; not repeated' },
      { receipt: 'R117/R127', scope: 'B2 rail native touch and offline rail evidence; not repeated' },
      { receipt: 'R150', scope: 'camera native pinch/reset; not repeated' },
      { receipt: 'R158', scope: 'all-nine-preset UHD presentation; not repeated' },
      { run: 48070332526, artifact: 16172925120, scope: 'R205 desktop Web RC/bridge charge-load proofs; nonlinear handled by later R213; no physics or desktop interaction replay' },
      { run: 48071741399, artifact: 16173097022, scope: 'R213 nonlinear Web native switch and independent IV proof; no replay' }
    ],
    priorSetupOnlyFailure: { run: 48073354696, artifact: 16172558049,
      classification: 'not chip-reachability evidence: mobile Web panel was not mounted and standalone preset buttons were behind the initially hidden panel; this revision uses the authored compact controls and records open-panel occlusion separately' },
    limitations: [
      'This proves only one B2 topology and two object-local initial-only controls at one compact browser viewport.',
      'Chromium CDP/Playwright touch is a trusted browser-emulated touch event, not a physical phone/tablet test.',
      'Physical device, mobile OS keyboard, hardware touch and whole-model/all-preset acceptance remain NOT_RUN.'
    ],
    fullModelAcceptance: 'NOT_RUN'
  },
  webDist: null,
  fileFixture: null,
  rows: [],
  pageErrors: [],
  consoleErrors: [],
  externalRequests: [],
  failedRequests: [],
  failedResponses: [],
  images: []
};
fs.mkdirSync(OUT, { recursive: true });
const close = (actual, expected, label, tolerance = 2e-6) => {
  assert.ok(Number.isFinite(actual) && Number.isFinite(expected) &&
    Math.abs(actual - expected) <= tolerance * Math.max(1, Math.abs(expected)),
  label + ': expected ' + expected + ', observed ' + actual);
};
const hostIds = file => ({
  canvas: file ? 'sf-canvas' : 'simulation-canvas',
  panel: file ? 'sf-parameter-panel' : 'right-control-panel',
  params: key => (file ? 'sf-param-' : 'param-slider-') + key,
  presetSelect: 'preset-select',
  directGroup: group => 'direct-scalar-' + group,
  directValue: key => 'direct-scalar-value-' + key
});
const targetId = el => {
  const node = el?.closest?.('[data-testid]');
  return node?.getAttribute('data-testid') || null;
};
const visibleBox = async locator => {
  const box = await locator.boundingBox();
  assert.ok(box && box.width > 0 && box.height > 0, 'visible target has a nonzero measured rectangle');
  return box;
};
function intersects(a, b) {
  const width = Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x));
  const height = Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
  return { width, height, area: width * height };
}
async function screenshot(page, host, phase, row) {
  const name = host + '-' + phase + '.png';
  const bytes = await page.screenshot({ path: path.join(OUT, name), animations: 'disabled' });
  const image = { name, bytes: bytes.length, sha256: sha256(bytes), width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
  assert.equal(image.width, VIEWPORT.width, host + ' screenshot width equals CSS viewport');
  assert.equal(image.height, VIEWPORT.height, host + ' screenshot height equals CSS viewport');
  report.images.push(image);
  row.images.push(image);
}
async function installTrace(page) {
  await page.evaluate(() => {
    window.__pfB2CompactTouchTrace = [];
    const types = ['pointerdown', 'pointerup', 'pointercancel', 'gotpointercapture', 'lostpointercapture',
      'touchstart', 'touchend', 'touchcancel', 'click', 'focusin', 'input', 'change'];
    for (const type of types) document.addEventListener(type, event => {
      const target = event.target;
      const ancestor = target?.closest?.('[data-testid]');
      const control = target?.closest?.('button,input,select,[role="button"]');
      const rect = target?.getBoundingClientRect?.();
      window.__pfB2CompactTouchTrace.push({
        type, trusted: Boolean(event.isTrusted),
        pointerType: event.pointerType || null, pointerId: Number.isFinite(event.pointerId) ? event.pointerId : null,
        clientX: Number.isFinite(event.clientX) ? event.clientX : null,
        clientY: Number.isFinite(event.clientY) ? event.clientY : null,
        targetTestId: ancestor?.getAttribute('data-testid') || target?.getAttribute?.('data-testid') || null,
        targetTag: target?.tagName || null, targetType: target?.type || null,
        controlTestId: control?.getAttribute('data-testid') || null,
        controlTag: control?.tagName || null, controlText: String(control?.innerText || control?.value || '').trim().slice(0, 120),
        text: String(target?.innerText || target?.value || '').trim().slice(0, 120),
        time: Number(event.timeStamp),
        activeTestId: document.activeElement?.getAttribute?.('data-testid') || null,
        targetRect: rect ? { x: rect.x, y: rect.y, width: rect.width, height: rect.height } : null
      });
    }, true);
  });
}
async function traceSince(page, index) {
  return page.evaluate(i => window.__pfB2CompactTouchTrace.slice(i), index);
}
async function readFrame(page, file) {
  const ids = hostIds(file);
  return page.getByTestId(ids.canvas).evaluate(el => ({
    state: JSON.parse(el.dataset.b2Rendered || 'null'),
    view: JSON.parse(el.dataset.b2View || 'null'),
    rect: el.getBoundingClientRect().toJSON(),
    cssTouchAction: getComputedStyle(el).touchAction
  }));
}
async function captureDiagnostics(page, file, phase) {
  const ids = hostIds(file);
  return page.evaluate(({ ids, phase }) => {
    const rect = el => {
      if (!el) return null;
      const r = el.getBoundingClientRect(), s = getComputedStyle(el);
      return { x: r.x, y: r.y, width: r.width, height: r.height, display: s.display, visibility: s.visibility };
    };
    const canvas = document.querySelector('[data-testid="' + ids.canvas + '"]');
    const panel = document.querySelector('[data-testid="' + ids.panel + '"]');
    const groups = ['circuit-r1', 'circuit-capacitance'].map(group => {
      const matches = Array.from(document.querySelectorAll('[data-testid="' + ids.directGroups[group] + '"]'));
      return { group, count: matches.length, nodes: matches.map(el => ({ rect: rect(el), text: String(el.innerText || '').trim(),
        disabled: el.disabled, ariaDisabled: el.getAttribute('aria-disabled') })) };
    });
    const editors = ['r1', 'capacitance'].map(key => {
      const el = document.querySelector('[data-testid="' + ids.directValues[key] + '"]');
      return { key, rect: rect(el), value: el?.value ?? null, type: el?.type ?? null };
    });
    const params = ['r1', 'capacitance'].map(key => {
      const el = document.querySelector('[data-testid="' + ids.params[key] + '"]');
      return { key, rect: rect(el), value: el?.value ?? null };
    });
    const view = value => { try { return value ? JSON.parse(value) : null; } catch { return { parseError: true }; } };
    return {
      phase, href: location.href, viewport: { width: innerWidth, height: innerHeight, dpr: devicePixelRatio },
      canvas: rect(canvas), panel: rect(panel),
      b2Rendered: view(canvas?.dataset.b2Rendered), b2View: view(canvas?.dataset.b2View),
      groups, editors, params, disclosure: Array.from(panel?.querySelectorAll('details') || []).map(el => ({
        open: el.open, summary: String(el.querySelector('summary')?.innerText || '').trim(), rect: rect(el)
      })),
      activeElement: document.activeElement?.getAttribute?.('data-testid') || document.activeElement?.tagName || null
    };
  }, { ids: { canvas: ids.canvas, panel: ids.panel,
    params: { r1: ids.params('r1'), capacitance: ids.params('capacitance') },
    directGroups: { r1: ids.directGroup('circuit-r1'), capacitance: ids.directGroup('circuit-capacitance') },
    directValues: { r1: ids.directValue('r1'), capacitance: ids.directValue('capacitance') }
  }, phase });
}
async function openInspector(page, file, row) {
  const ids = hostIds(file);
  const panel = page.getByTestId(ids.panel);
  const before = { count: await panel.count(), visible: await panel.isVisible().catch(() => false) };
  if (file) {
    const toggle = page.getByTestId('sf-toggle-parameters');
    await toggle.waitFor({ state: 'visible' });
    const expandedBefore = await toggle.getAttribute('aria-expanded');
    if (!before.visible) await tapMeasured(page, toggle, { testId: 'sf-toggle-parameters' }, row, 'offline compact open parameter pane');
    await panel.waitFor({ state: 'visible' });
    return { panelId: ids.panel, before, expandedBefore, visible: await panel.isVisible(),
      rect: await panel.boundingBox(), path: 'visible standalone header sf-toggle-parameters' };
  }
  if (!before.visible) {
    const menuToggle = page.getByTestId('btn-tools-menu');
    await menuToggle.waitFor({ state: 'visible' });
    await tapMeasured(page, menuToggle, { testId: 'btn-tools-menu' }, row, 'Web compact open authored tools menu');
    const menu = page.getByTestId('tools-menu');
    await menu.waitFor({ state: 'visible' });
    const parameterToggle = menu.getByTestId('btn-tools-parameter-panel');
    await parameterToggle.waitFor({ state: 'visible' });
    row.panelOpenControls ??= [];
    row.panelOpenControls.push(await tapMeasured(page, parameterToggle, { testId: 'btn-tools-parameter-panel' },
      row, 'Web compact open authored parameter panel'));
    await panel.waitFor({ state: 'visible' });
    return { panelId: ids.panel, before, visible: await panel.isVisible(),
      rect: await panel.boundingBox(), path: 'btn-tools-menu → tools-menu → btn-tools-parameter-panel' };
  }
  return { panelId: ids.panel, before, visible: true, rect: await panel.boundingBox(),
    path: 'panel was already mounted and visible' };
}
async function closeInspectorForStage(page, file, row) {
  const ids = hostIds(file), panel = page.getByTestId(ids.panel);
  const before = await readFrame(page, file);
  let control;
  if (file) {
    control = page.getByTestId('sf-toggle-parameters');
    await control.waitFor({ state: 'visible' });
    row.panelCloseControl = await tapMeasured(page, control, { testId: 'sf-toggle-parameters' },
      row, 'offline compact close parameter pane');
    await panel.waitFor({ state: 'hidden' });
  } else {
    control = page.getByTestId('btn-close-parameter-panel');
    await control.waitFor({ state: 'visible' });
    row.panelCloseControl = await tapMeasured(page, control, { testId: 'btn-close-parameter-panel' },
      row, 'Web compact close actual parameter drawer');
    await panel.waitFor({ state: 'detached' });
  }
  const after = await readFrame(page, file);
  assert.deepEqual(after.state, before.state, (file ? 'offline' : 'Web') + ' closing inspector does not change the physical rendered state');
  close(after.state.t, 0, (file ? 'offline' : 'Web') + ' panel close preserves initial epoch');
  return { beforePanelClose: before.state, afterPanelClose: after.state,
    panelCountAfter: await panel.count(), panelVisibleAfter: await panel.isVisible().catch(() => false) };
}
async function inspectOpenPanelOcclusion(page, file, frame, viewport, row) {
  const ids = hostIds(file), panel = page.getByTestId(ids.panel);
  const panelBox = await panel.boundingBox();
  assert.ok(panelBox && panelBox.width > 0 && panelBox.height > 0, 'actual compact inspector panel has measured open geometry');
  const groups = [];
  for (const group of GROUPS) {
    const button = page.getByTestId(ids.directGroup(group.id));
    const count = await button.count();
    const visible = count === 1 ? await button.isVisible().catch(() => false) : false;
    if (!visible) {
      groups.push({ id: group.id, count, visible, status: 'CHIP_NOT_RENDERED_WHILE_PANEL_OPEN' });
      continue;
    }
    const box = await button.boundingBox();
    const center = box ? { x: box.x + box.width / 2, y: box.y + box.height / 2 } : null;
    const collision = box ? overlap(box, panelBox) : null;
    const hit = center ? await page.evaluate(({ x, y }) => {
      const el = document.elementFromPoint(x, y);
      const control = el?.closest?.('button,input,select,[role="button"]') || el;
      return { testId: el?.closest?.('[data-testid]')?.getAttribute('data-testid') || el?.getAttribute?.('data-testid') || null,
        controlTestId: control?.getAttribute?.('data-testid') || null, tag: el?.tagName || null,
        controlTag: control?.tagName || null, text: String(control?.innerText || control?.value || '').trim() };
    }, center) : null;
    const withinViewport = Boolean(box && box.x >= 0 && box.y >= 0 &&
      box.x + box.width <= viewport.width + 0.5 && box.y + box.height <= viewport.height + 0.5);
    const hitOwnChip = Boolean(hit && (hit.testId === ids.directGroup(group.id) || hit.controlTestId === ids.directGroup(group.id)));
    const occluded = !withinViewport || (collision?.area || 0) > 0 || !hitOwnChip;
    groups.push({ id: group.id, count, visible, box, center, panelBox, overlap: collision,
      withinViewport, topmostHit: hit, hitOwnChip, occluded,
      status: occluded ? 'OCCLUDED_WHILE_PANEL_OPEN' : 'VISIBLE_UNOCCLUDED' });
  }
  const occluded = groups.some(item => item.status !== 'VISIBLE_UNOCCLUDED');
  row.openPanelAudit = { viewport, panelBox, groups,
    status: occluded ? 'OCCLUDED_OR_NOT_RENDERED_WHILE_PANEL_OPEN' : 'VISIBLE_UNOCCLUDED',
    meaning: 'Separate observation only: a covering inspector may intentionally hide stage-local chips. The audit does not tap through it; it verifies that the required chips recover after using the authored close control.' };
  return row.openPanelAudit;
}
async function openWebDisclosure(page, file, row) {
  if (file) return { openedByAudit: false, skipped: 'offline preset fields remain in authored panel' };
  const panel = page.getByTestId('right-control-panel');
  const details = panel.locator('details').filter({ hasText: '更多参数与图层' });
  assert.equal(await details.count(), 1, 'one actual authored Web 更多参数与图层 disclosure');
  const disclosure = details.first();
  const wasOpen = await disclosure.evaluate(el => el.open);
  if (!wasOpen) {
    await disclosure.locator('summary').tap();
    assert.equal(await disclosure.evaluate(el => el.open), true, 'actual Web parameter details opened with native touch');
  }
  row.parameterDisclosure = { originallyOpen: wasOpen, openedByAudit: !wasOpen,
    summary: (await disclosure.locator('summary').innerText()).trim() };
  return { openedByAudit: !wasOpen, disclosure };
}
async function readActualParam(page, key, file) {
  const ids = hostIds(file), input = page.getByTestId(ids.params(key));
  await input.waitFor({ state: 'attached' });
  if (!file && !await input.isVisible()) {
    const details = page.getByTestId('right-control-panel').locator('details').filter({ hasText: '更多参数与图层' });
    if (await details.count() && !await details.first().evaluate(el => el.open)) await details.first().locator('summary').tap();
  }
  await input.scrollIntoViewIfNeeded();
  await input.waitFor({ state: 'visible' });
  return Number(await input.inputValue());
}
async function ensureSchematicLayer(page, file, row) {
  if (file) {
    const layer = page.getByTestId('sf-layer-schematic');
    await layer.waitFor({ state: 'visible' });
    if (!await layer.isChecked()) await layer.check();
    row.schematicLayer = { source: 'actual standalone native checkbox', checked: await layer.isChecked() };
  } else {
    const layer = page.getByRole('checkbox', { name: '交互电路图与节点电势' });
    await layer.waitFor({ state: 'visible' });
    if (!await layer.isChecked()) await layer.check();
    row.schematicLayer = { source: 'actual Web native checkbox', checked: await layer.isChecked() };
  }
}
async function assertTouchTrace(page, startIndex, expected, label) {
  const events = await traceSince(page, startIndex);
  const matches = event => expected.testId
    ? event.targetTestId === expected.testId || event.controlTestId === expected.testId
    : event.controlTag === expected.tag && event.controlText === expected.text;
  const down = events.find(e => e.type === 'pointerdown' && e.trusted && e.pointerType === 'touch' && matches(e));
  const up = events.find(e => e.type === 'pointerup' && e.trusted && e.pointerType === 'touch' && matches(e));
  const click = events.find(e => e.type === 'click' && e.trusted && matches(e));
  assert.ok(down, label + ' includes a trusted touch pointerdown on the actual target: ' + JSON.stringify(events));
  assert.ok(up && up.pointerId === down.pointerId, label + ' trusted touch pointerup uses the same pointer id');
  assert.ok(click, label + ' produced a trusted click on the same actual target');
  const touchStart = events.find(e => e.type === 'touchstart' && e.trusted && matches(e));
  const touchEnd = events.find(e => e.type === 'touchend' && e.trusted && matches(e));
  assert.ok(touchStart && touchEnd, label + ' has trusted native TouchEvent start/end at the actual control');
  if (expected.tag) {
    assert.equal(down.controlTag, expected.tag, label + ' pointerdown reached the exact native control type');
    assert.equal(up.controlTag, expected.tag, label + ' pointerup remained on the exact native control type');
    assert.equal(click.controlTag, expected.tag, label + ' trusted click reached the exact native control type');
  }
  return { expected, down, up, click, touchStart, touchEnd, eventCount: events.length };
}
async function actualHitTest(page, point, expected) {
  const hit = await page.evaluate(({ x, y }) => {
    const el = document.elementFromPoint(x, y);
    const control = el?.closest?.('button,input,select,[role="button"]') || el;
    return { testId: el?.closest?.('[data-testid]')?.getAttribute('data-testid') || el?.getAttribute('data-testid') || null,
      controlTestId: control?.getAttribute?.('data-testid') || null, controlTag: control?.tagName || null,
      controlText: String(control?.innerText || control?.value || '').trim(), tag: el?.tagName || null };
  }, point);
  assert.ok(expected && typeof expected === 'object', 'native hit expectation is explicit');
  if (expected.testId) {
    assert.ok(hit.testId === expected.testId || hit.controlTestId === expected.testId,
      'actual viewport elementFromPoint reaches intended target, got ' + JSON.stringify(hit));
  }
  if (expected.tag) {
    assert.equal(hit.controlTag, expected.tag, 'actual hit is the intended native control type: ' + JSON.stringify(hit));
  }
  if (Object.hasOwn(expected, 'text')) {
    assert.equal(hit.controlText, expected.text, 'actual hit is the exact intended visible control: ' + JSON.stringify(hit));
  }
  return hit;
}
async function tapMeasured(page, locator, expected, row, phase) {
  const box = await visibleBox(locator);
  const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  assert.ok(point.x >= 0 && point.y >= 0 && point.x < VIEWPORT.width && point.y < VIEWPORT.height,
    phase + ' touch center is inside the actual compact viewport');
  const expectation = typeof expected === 'string' ? { testId: expected } : { ...expected };
  expectation.tag ??= await locator.evaluate(el => el.tagName);
  const hit = await actualHitTest(page, point, expectation);
  const traceStart = await page.evaluate(() => window.__pfB2CompactTouchTrace.length);
  await page.touchscreen.tap(point.x, point.y);
  const proof = await assertTouchTrace(page, traceStart, expectation, phase);
  row.touchProofs.push({ phase, box, point, hit, ...proof });
  return { box, point, proof };
}
function overlap(a, b) {
  const w = Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x));
  const h = Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
  return { width: w, height: h, area: w * h };
}
async function inspectGroup(page, group, file, frame, panelBox, viewport, row) {
  const ids = hostIds(file), button = page.getByTestId(ids.directGroup(group.id));
  assert.equal(await button.count(), 1, group.id + ' is a unique model-local chip');
  await button.waitFor({ state: 'visible' });
  assert.equal(await button.isEnabled(), true, group.id + ' chip is enabled at actual initial state');
  const box = await visibleBox(button);
  assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= viewport.width + 0.5 &&
    box.y + box.height <= viewport.height + 0.5, group.id + ' entire chip remains in the visible compact viewport: ' + JSON.stringify({ box, viewport }));
  assert.ok(button && (await button.innerText()).trim().length > 0, group.id + ' displays a visible parameter/value label');
  const ppm = Math.min(frame.view.width, frame.view.height) * 0.24 * frame.view.scale;
  const projected = {
    x: frame.rect.x + (0.45 * frame.view.width + frame.view.offsetX + group.world.x * ppm) * frame.rect.width / frame.view.width,
    y: frame.rect.y + (0.50 * frame.view.height + frame.view.offsetY - group.world.y * ppm) * frame.rect.height / frame.view.height
  };
  const center = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const distanceFromAnchor = Math.hypot(center.x - projected.x, center.y - projected.y);
  assert.ok(distanceFromAnchor <= 180, group.id + ' remains visually local to its exact authored world anchor, px=' + distanceFromAnchor);
  const panelOverlap = panelBox ? overlap(box, panelBox) : { width: 0, height: 0, area: 0 };
  assert.equal(panelOverlap.area, 0, group.id + ' actual native touch chip is not occluded by the open inspector');
  const hit = await actualHitTest(page, center, { testId: ids.directGroup(group.id), tag: 'BUTTON' });
  const textRect = await button.evaluate(el => {
    const r = document.createRange();
    r.selectNodeContents(el);
    const box = r.getBoundingClientRect(), container = el.getBoundingClientRect();
    return { text: String(el.innerText || '').trim(), rect: { x: box.x, y: box.y, width: box.width, height: box.height },
      inside: box.width > 0 && box.height > 0 && box.x >= container.x - 1 && box.y >= container.y - 1 &&
        box.x + box.width <= container.x + container.width + 1 && box.y + box.height <= container.y + container.height + 1 };
  });
  assert.ok(textRect.inside, group.id + ' label and value are not clipped inside the touch chip');
  const local = { id: group.id, key: group.key, label: group.label, box, center, projected, distanceFromAnchor,
    panelBox, panelOverlap, hit, textRect, minTouchWidthCssPx: box.width, minTouchHeightCssPx: box.height };
  row.chips.push(local);
  return { button, local };
}
function rcAtZero(state, r1, capacitance, label) {
  assert.ok(state && state.topology === TOPOLOGY, label + ' actual rendered state remains RC charging topology');
  close(state.t, 0, label + ' direct initial-state edit does not start simulation');
  const totalResistance = INITIAL.internalR + r1;
  const current = INITIAL.emf / totalResistance;
  const terminal = INITIAL.emf - current * INITIAL.internalR;
  close(state.totalCurrent, current, label + ' independent I(0)=E/(r+R1) oracle');
  close(state.branchCurrent1, current, label + ' independent R1 branch current');
  close(state.branchCurrent2, 0, label + ' unused branch remains zero');
  close(state.capVoltage, 0, label + ' uncharged capacitor V(0)=0');
  close(state.capCurrent, current, label + ' initial capacitor current');
  close(state.capCharge, 0, label + ' initial capacitor charge');
  close(state.capacitorEnergy, 0, label + ' initial capacitor field energy');
  close(state.sourceTerminalVoltage, terminal, label + ' source terminal voltage');
  close(state.outputPower, current * current * r1, label + ' independent R1 Joule power');
  const tau = totalResistance * capacitance;
  assert.ok(Number.isFinite(tau) && tau > 0, label + ' finite positive tau=(r+R1)C');
  return { r1, capacitance, tau, current, terminal, outputPower: current * current * r1 };
}
async function runHost(browser, site, file) {
  const host = file ? 'offline' : 'web', ids = hostIds(file);
  const row = { host, preset: PRESET, topology: TOPOLOGY, status: 'HOLD', phase: 'new-context', chips: [], touchProofs: [], editors: [], edits: [], images: [] };
  const context = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 1, isMobile: true,
    hasTouch: true, locale: 'zh-CN', offline: file, serviceWorkers: 'block' });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  page.on('pageerror', error => report.pageErrors.push({ host, error: error.message }));
  page.on('console', message => { if (message.type() === 'error') report.consoleErrors.push({ host, error: message.text() }); });
  page.on('request', request => {
    if (/^https?:/.test(request.url()) && (!site || !request.url().startsWith(site.origin + '/'))) {
      report.externalRequests.push({ host, url: request.url() });
    }
  });
  page.on('requestfailed', request => report.failedRequests.push({ host, url: request.url(), error: request.failure()?.errorText || 'unknown' }));
  page.on('response', response => { if (response.status() >= 400) report.failedResponses.push({ host, status: response.status(), url: response.url() }); });
  try {
    if (file) {
      const bytes = fs.readFileSync(FIXTURE);
      report.fileFixture = { path: path.relative(process.cwd(), FIXTURE), bytes: bytes.length, sha256: sha256(bytes),
        exportArgs: ['--model', MODEL, '--preset', PRESET, '--out', path.relative(process.cwd(), FIXTURE)] };
      await page.goto(pathToFileURL(FIXTURE).href, { waitUntil: 'domcontentloaded' });
    } else {
      await page.goto(site.origin + '/PhysForge/?model=' + encodeURIComponent(MODEL), { waitUntil: 'domcontentloaded' });
    }
    await installTrace(page);
    row.initialPanelState = { count: await page.getByTestId(ids.panel).count(),
      visible: await page.getByTestId(ids.panel).isVisible().catch(() => false),
      viewport: await page.evaluate(() => ({ width: innerWidth, height: innerHeight })) };
    row.phase = 'open-authored-compact-parameter-panel';
    row.inspector = await openInspector(page, file, row);
    row.phase = 'select-or-verify-exact-stock-preset';
    if (file) {
      const presetButton = page.locator('[data-preset-id="' + PRESET + '"]');
      await presetButton.waitFor({ state: 'visible' });
      row.presetSelection = { id: PRESET, ariaPressed: await presetButton.getAttribute('aria-pressed'),
        method: 'exporter --preset seeds the exact initial stock; verified from the visible active-preset button without clicking it' };
      assert.equal(row.presetSelection.ariaPressed, 'true', 'exact exporter-seeded offline RC-charging preset is selected; no duplicate selection');
    } else {
      const selector = page.getByTestId(ids.presetSelect);
      await selector.waitFor({ state: 'visible' });
      await selector.selectOption(PRESET);
      row.presetSelection = { id: await selector.inputValue(), method: 'authored visible native preset selector in the opened compact inspector' };
      assert.equal(row.presetSelection.id, PRESET, 'exact Web RC-charging preset is selected through the actual visible UI');
    }
    row.phase = 'await-exact-rendered-model';
    await page.waitForFunction(({ canvas, topology }) => {
      const element = document.querySelector('[data-testid="' + canvas + '"]');
      const state = JSON.parse(element?.dataset.b2Rendered || 'null');
      return state && state.topology === topology && state.t === 0;
    }, { canvas: ids.canvas, topology: TOPOLOGY }, { timeout: 15000 });
    await openWebDisclosure(page, file, row);
    await ensureSchematicLayer(page, file, row);
    row.stockInspector = {};
    row.stockInspector.emf = await readActualParam(page, 'emf', file);
    row.stockInspector.internalR = await readActualParam(page, 'internalR', file);
    close(row.stockInspector.emf, INITIAL.emf, host + ' exact source emf for independent RC oracle');
    close(row.stockInspector.internalR, INITIAL.internalR, host + ' exact source resistance for independent RC oracle');
    for (const group of GROUPS) {
      row.stockInspector[group.key] = await readActualParam(page, group.key, file);
      close(row.stockInspector[group.key], group.before, host + ' actual stock ' + group.key);
    }

    const viewport = await page.evaluate(() => ({ width: innerWidth, height: innerHeight, dpr: devicePixelRatio }));
    assert.deepEqual({ width: viewport.width, height: viewport.height, dpr: viewport.dpr },
      { width: VIEWPORT.width, height: VIEWPORT.height, dpr: 1 }, host + ' actual compact CSS viewport and DPR');
    const frame = await readFrame(page, file);
    assert.ok(frame.view && frame.rect.width > 0 && frame.rect.height > 0, host + ' actual measured B2 canvas/view exists');
    assert.equal(frame.state.topology, TOPOLOGY, host + ' actual renderer topology is exact');
    close(frame.state.t, 0, host + ' true initial epoch');
    row.frameWithInspectorOpen = { view: frame.view, canvasRect: frame.rect, cssTouchAction: frame.cssTouchAction, state: frame.state };
    const panel = page.getByTestId(ids.panel);
    const panelBox = await panel.isVisible().catch(() => false) ? await panel.boundingBox() : null;
    row.panelBoxOpen = panelBox;
    await screenshot(page, host, '00-stock-panel-open-compact', row);
    row.openPanelAudit = await inspectOpenPanelOcclusion(page, file, frame, viewport, row);
    row.phase = 'close-panel-to-test-stage-only-direct-controls';
    row.panelCloseState = await closeInspectorForStage(page, file, row);
    const panelAfterClose = page.getByTestId(ids.panel);
    const panelClosed = file ? !(await panelAfterClose.isVisible().catch(() => false)) : (await panelAfterClose.count() === 0);
    assert.equal(panelClosed, true, host + ' actual authored inspector is closed before stage-only touch test');
    const frameClosed = await readFrame(page, file);
    assert.deepEqual(frameClosed.state, frame.state, host + ' close/open panel never changes actual circuit state');
    close(frameClosed.state.t, 0, host + ' stage-only touch starts at exact t=0');
    const stagePanelBox = null;
    row.frameStageOnly = { view: frameClosed.view, canvasRect: frameClosed.rect, cssTouchAction: frameClosed.cssTouchAction,
      state: frameClosed.state, panelClosed };
    await screenshot(page, host, '01-stage-only-chips-compact', row);
    const measured = [];
    for (const group of GROUPS) measured.push(await inspectGroup(page, group, file, frameClosed, stagePanelBox, viewport, row));
    for (let i = 0; i < measured.length; i++) {
      for (let j = i + 1; j < measured.length; j++) {
        const common = overlap(measured[i].local.box, measured[j].local.box);
        row.chipPairOverlaps ??= [];
        row.chipPairOverlaps.push({ a: measured[i].local.id, b: measured[j].local.id, ...common });
        assert.equal(common.area, 0, host + ' independent direct chips do not overlap at compact stage-only size: ' + JSON.stringify(common));
      }
    }
    await screenshot(page, host, '02-stage-only-chips-measured', row);
    for (const group of GROUPS) {
      row.phase = 'touch-open-editor:' + group.key;
      const currentFrame = await readFrame(page, file);
      const currentPanelBox = await panel.isVisible().catch(() => false) ? await panel.boundingBox() : null;
      const item = await inspectGroup(page, group, file, currentFrame, currentPanelBox, viewport, row);
      const tap = await tapMeasured(page, item.button, { testId: ids.directGroup(group.id) }, row, host + ' touch chip ' + group.id);
      const editor = page.getByTestId(ids.directValue(group.key));
      await editor.waitFor({ state: 'visible' });
      const box = await visibleBox(editor);
      assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= VIEWPORT.width + 0.5 &&
        box.y + box.height <= VIEWPORT.height + 0.5,
      host + ' native ' + group.key + ' editor is wholly reachable within compact viewport: ' + JSON.stringify(box));
      const schema = {
        type: await editor.getAttribute('type'),
        min: Number(await editor.getAttribute('min')),
        max: Number(await editor.getAttribute('max')),
        step: Number(await editor.getAttribute('step')),
        value: Number(await editor.inputValue())
      };
      assert.equal(schema.type, 'number', host + ' ' + group.key + ' editor is native type=number');
      close(schema.min, group.min, host + ' exact schema min for ' + group.key, 1e-9);
      close(schema.max, group.max, host + ' exact schema max for ' + group.key, 1e-9);
      close(schema.step, group.step, host + ' exact schema step for ' + group.key, 1e-9);
      close(schema.value, group.before, host + ' editor opens with exact current ' + group.key);
      row.editors ??= [];
      row.editors.push({ group: group.id, key: group.key, box, schema, chipTap: tap });
      await screenshot(page, host, '02-' + group.key + '-editor-open', row);
      row.phase = 'touch-focus-and-keyboard-edit:' + group.key;
      const editTap = await tapMeasured(page, editor, { testId: ids.directValue(group.key) }, row, host + ' touch focus ' + group.key);
      assert.equal(await editor.evaluate(el => document.activeElement === el), true,
        host + ' a genuine touch focuses native numeric editor ' + group.key);
      await page.keyboard.press('Control+A');
      await page.keyboard.type(String(group.value));
      assert.equal(await editor.evaluate(el => el.checkValidity()), true,
        host + ' ' + group.key + ' typed value satisfies native browser range and step validity');
      const entered = Number(await editor.inputValue());
      close(entered, group.value, host + ' keyboard entered ' + group.key);
      const apply = editor.locator('xpath=..').getByRole('button', { name: '应用', exact: true });
      const applyBox = await visibleBox(apply);
      assert.ok(applyBox.x >= 0 && applyBox.y >= 0 &&
        applyBox.x + applyBox.width <= VIEWPORT.width + 0.5 &&
        applyBox.y + applyBox.height <= VIEWPORT.height + 0.5,
      host + ' native Apply control is wholly visible/reachable on compact viewport: ' + JSON.stringify(applyBox));
      row.phase = 'trusted-touch-apply:' + group.key;
      const applyMeta = await apply.evaluate(el => ({ testId: el.getAttribute('data-testid') || null,
        tag: el.tagName, text: String(el.innerText || '').trim() }));
      const applyExpected = applyMeta.testId ? { testId: applyMeta.testId } : { tag: 'BUTTON', text: '应用' };
      const applyTap = await tapMeasured(page, apply, applyExpected, row, host + ' touch apply ' + group.key);
      row.phase = 'reopen-authored-inspector-for-real-readback:' + group.key;
      row.postEditInspector = await openInspector(page, file, row);
      await openWebDisclosure(page, file, row);
      const paramInput = page.getByTestId(ids.params(group.key));
      await paramInput.waitFor({ state: 'visible' });
      const readback = await readActualParam(page, group.key, file);
      close(readback, group.value, host + ' actual reopened inspector two-way readback ' + group.key);
      const frameWithReadbackPanel = await readFrame(page, file);
      row.edits.push({ group: group.id, key: group.key, before: group.before, typed: entered, value: group.value,
        nativeInput: schema, focusedByTrustedTouch: editTap.proof, appliedByTrustedTouch: applyTap.proof,
        applyRect: applyBox, inspectorReadback: readback,
        inspectorWasActuallyMountedForReadback: true, readbackPanelFrame: frameWithReadbackPanel.state });
      assert.equal(frameWithReadbackPanel.state.topology, TOPOLOGY, host + ' opened readback pane still shows exact topology');
      close(frameWithReadbackPanel.state.t, 0, host + ' readback pane preserves t=0');
      row.phase = 'close-readback-panel-to-continue-stage-touch:' + group.key;
      row.panelCloseStates ??= [];
      row.panelCloseStates.push(await closeInspectorForStage(page, file, row));
      const frameAfter = await readFrame(page, file);
      row.finalRenderedState = frameAfter.state;
      close(frameAfter.state.t, 0, host + ' initial-only edit remains at reset epoch');
      await screenshot(page, host, '03-' + group.key + '-applied-stage-only', row);
    }
    const final = await readFrame(page, file);
    const oracle = rcAtZero(final.state, 11, 0.08, host + ' final compact direct-input physical readback');
    row.physics = { status: 'SCOPED_INITIAL_STATE_ONLY', ...oracle, note: 'No new dynamic waveform claim; R205 dynamic RC evidence is reused.' };
    assert.equal(report.pageErrors.filter(item => item.host === host).length, 0, host + ' no browser page errors');
    row.stageOnlyStatus = 'PASS_SCOPED_B2_COMPACT_DIRECT_TOUCH';
    row.status = 'PASS_SCOPED_B2_COMPACT_DIRECT_TOUCH';
    row.statusExplanation = row.openPanelAudit.status === 'VISIBLE_UNOCCLUDED'
      ? 'Both the open-inspector and closed-stage compact states were measured; both chips were directly reachable.'
      : 'Open-inspector coverage is reported separately as a pane-overlap/hidden state; after using the authored close control, both required chips were visibly recovered and trusted-touch editing passed. No touch was attempted through the overlay.';
    return row;
  } catch (error) {
    row.status = 'HOLD';
    row.error = String(error?.stack || error);
    row.diagnostics = await captureDiagnostics(page, file, row.phase || 'unknown').catch(diagnosticError => ({ error: String(diagnosticError) }));
    try { await screenshot(page, host, 'HOLD-partial', row); } catch {}
    return row;
  } finally {
    if (row.parameterDisclosure?.openedByAudit && !file) {
      try {
        const panel = page.getByTestId('right-control-panel');
        if (await panel.isVisible().catch(() => false)) {
          const details = panel.locator('details').filter({ hasText: '更多参数与图层' }).first();
          if (await details.count()) {
            if (await details.evaluate(el => el.open)) await details.locator('summary').tap();
            row.parameterDisclosure.restoredClosed = await details.evaluate(el => !el.open);
            assert.equal(row.parameterDisclosure.restoredClosed, true, 'restore Web details to its original collapsed state when panel is open');
          }
        } else {
          row.parameterDisclosure.restoredClosed = true;
          row.parameterDisclosure.restoration = 'drawer was closed through the authored close button; details component unmounted';
        }
      } catch (error) {
        row.parameterDisclosure.restoreError = String(error?.stack || error);
        row.status = 'HOLD';
      }
    }
    await context.close();
  }
}
async function main() {
  let site = null, browser = null;
  try {
    if (HOSTS.includes('web')) {
      const built = path.join(DIST, 'index.html');
      assert.ok(fs.existsSync(built), 'use existing public web dist; this audit does not invoke a build');
      const bytes = fs.readFileSync(built);
      report.webDist = { path: path.relative(process.cwd(), built), bytes: bytes.length, sha256: sha256(bytes) };
      site = await startDistServer();
      report.webOrigin = site.origin;
    }
    if (HOSTS.includes('offline')) {
      const exported = spawnSync(process.execPath, ['apps/singlefile-exporter/export.mjs', '--model', MODEL, '--preset', PRESET, '--out', FIXTURE],
        { encoding: 'utf8', timeout: 240000, maxBuffer: 8 * 1024 * 1024 });
      if (exported.error || exported.status !== 0) {
        throw new Error('existing public standalone exporter failed: ' +
          String(exported.stderr || exported.stdout || exported.error || 'unknown').slice(-3000));
      }
      const bytes = fs.readFileSync(FIXTURE);
      report.fileFixture = { path: path.relative(process.cwd(), FIXTURE), bytes: bytes.length, sha256: sha256(bytes),
        export: 'public standalone exporter; model=builder-circuit-mna; no network allowed after export' };
    }
    browser = await launchBrowser();
    for (const host of HOSTS) {
      const row = await runHost(browser, site, host === 'offline');
      report.rows.push(row);
    }
    const failures = [];
    for (const key of ['pageErrors', 'consoleErrors', 'externalRequests', 'failedRequests', 'failedResponses']) {
      if (report[key].length) failures.push({ key, values: report[key] });
    }
    report.globalFailures = failures;
    report.status = report.rows.length === HOSTS.length &&
      report.rows.every(row => row.status === 'PASS_SCOPED_B2_COMPACT_DIRECT_TOUCH') && failures.length === 0
      ? 'PASS_SCOPED_B2_COMPACT_DIRECT_TOUCH' : 'HOLD';
    if (report.status !== 'PASS_SCOPED_B2_COMPACT_DIRECT_TOUCH') process.exitCode = 1;
  } catch (error) {
    report.status = 'HOLD';
    report.error = String(error?.stack || error);
    process.exitCode = 1;
    for (const host of HOSTS) if (!report.rows.some(row => row.host === host)) {
      report.rows.push({ host, preset: PRESET, status: 'HOLD', error: 'shared setup failed: ' + String(error?.message || error) });
    }
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (site) await new Promise(resolve => site.server.close(resolve));
    report.finishedAt = new Date().toISOString();
    fs.mkdirSync(OUT, { recursive: true });
    fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2));
    process.stdout.write(JSON.stringify({ status: report.status, base: BASE, sourceRevision: report.sourceRevision,
      hosts: HOSTS, rows: report.rows.map(row => ({ host: row.host, status: row.status, phase: row.phase, error: row.error })),
      screenshots: report.images.length, report: path.relative(process.cwd(), path.join(OUT, 'report.json')) }, null, 2) + '\n');
  }
}
await main();
