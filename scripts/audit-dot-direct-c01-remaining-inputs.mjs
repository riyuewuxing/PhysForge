import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const offline = process.argv[2] === 'offline';
const mode = offline ? 'standalone-file-touch' : 'web-mouse';
const model = 'comp-rigid-rolling-slip';
const canvasId = offline ? 'sf-canvas' : 'simulation-canvas';
const out = 'artifacts/dot-direct-c01-remaining-inputs-' + (offline ? 'offline' : 'web');
const shapes = [
  { id: 'solid-sphere', name: '实心球', c: 0.4 },
  { id: 'solid-cylinder', name: '实心圆柱', c: 0.5 },
  { id: 'hollow-sphere', name: '空心薄球壳', c: 2 / 3 },
  { id: 'thin-ring', name: '薄圆环', c: 1 }
];
const report = {
  source: process.env.GITHUB_SHA ?? process.env.GITHUB_COMMIT ?? null,
  workflowRunId: process.env.GITHUB_RUN_ID ?? null,
  model,
  mode,
  productBasis: '47a1fad2b00ea169d408b0b1e8907cfe8da06b22',
  reused: [{
    item: 'C01 R36 backspin + race',
    source: 'c3d72ab64ed508ff109415cc6bbde3377057bb35',
    run: '48022186689',
    evidence: ['16150169074', '16149348335'],
    scope: 'existing backspin geometry/scalar mapping, hybrid transition/reverse-roll, and race angle/scalar/dynamics/panels; not replayed here'
  }],
  parameterClassification: {
    bowlingBackspinReturn: {
      D: ['scenario=flat-bowling-slip', 'shape'],
      G: ['radiusM via true body-radius segment', 'v0Mps signed vector', 'omega0Radps signed rotational vector'],
      S: ['massKg', 'muK'],
      O: ['x, v, omegaR, contact slip, forces, energies, transition event, return trajectory'],
      inactive: ['inclineDeg is not exposed or used in flat mode']
    },
    fourRigidBodiesInclineRace: {
      D: ['scenario=incline-race', 'shape selects highlighted body/readout'],
      G: ['inclineDeg via actual selected track'],
      S: ['massKg', 'radiusM; race icon radius is schematic and is not a draggable physical-radius handle'],
      O: ['four body positions/speeds/accelerations, selected-body energy/inertia/traction, race extent, view bounds'],
      inactive: ['v0Mps, omega0Radps, muK are stored but hidden and not used by ideal race']
    }
  },
  rows: [],
  images: [],
  gestures: [],
  errors: []
};
fs.mkdirSync(out, { recursive: true });
const site = offline ? null : await startDistServer();
const browser = await launchBrowser();

function close(actual, expected, tolerance, label) {
  assert.ok(Number.isFinite(actual), label + ' is non-finite: ' + actual);
  assert.ok(Math.abs(actual - expected) <= tolerance,
    label + ' mismatch: actual=' + actual + ' expected=' + expected + ' tolerance=' + tolerance);
}
function equalJSON(actual, expected, label) {
  assert.deepEqual(JSON.parse(JSON.stringify(actual)), JSON.parse(JSON.stringify(expected)), label);
}
function frameSignature(frame) {
  const p = frame.mechanics.physics;
  assert.ok(p,'actual per-frame physics observables must be available');
  const r = frame.rolling;
  return {
    params: {
      scenario: r.scenario, shape: r.shape, massKg: r.m, radiusM: r.R,
      v0Mps: r.v0, omega0Radps: r.omega0, muK: r.mu, inclineDeg: r.incline
    },
    physics: Object.fromEntries([
      't', 'x', 'v', 'omegaR', 'slipSpeed', 'accelerationMps2',
      'requiredStaticMu', 'frictionN', 'currentEnergyJ'
    ].filter(key => Number.isFinite(p[key])).map(key => [key, p[key]])),
    bodies: r.bodies.map(body => ({
      shape: body.shape, center: body.center, contact: body.contact,
      radius: body.radius, trackStart: body.trackStart, trackEnd: body.trackEnd,
      distance: body.distance, velocity: body.velocity
    })),
    selected: r.selected.shape,
    q: r.q
  };
}
async function readFrame(page) {
  return await page.getByTestId(canvasId).evaluate(element => {
    const mechanics = element.dataset.measuredMechanics;
    const rolling = element.dataset.rigidRollingRendered;
    return {
      mechanics: mechanics ? JSON.parse(mechanics) : null,
      rolling: rolling ? JSON.parse(rolling) : null
    };
  });
}
async function waitFrame(page, predicate, label, timeout = 9000) {
  const end = Date.now() + timeout;
  let latest = null;
  while (Date.now() < end) {
    latest = await readFrame(page);
    if (latest.mechanics?.model === model && latest.rolling && predicate(latest)) return latest;
    await page.waitForTimeout(25);
  }
  throw new Error('timed out waiting for ' + label + '; last=' + JSON.stringify(latest));
}
function mainParamId(key) {
  return offline ? 'sf-param-' + key : 'param-slider-' + key;
}
function mainParam(page, key) {
  if (offline) return page.getByTestId('sf-param-' + key);
  if (key === 'scenario' || key === 'shape') return page.locator('#param-' + key);
  return page.getByTestId('param-slider-' + key);
}
async function readMain(page, key) {
  const field = mainParam(page, key);
  assert.equal(await field.count(), 1, 'expected one main-inspector input ' + key);
  return await field.inputValue();
}
async function waitMain(page, key, expected) {
  const end = Date.now() + 6000;
  while (Date.now() < end) {
    const value = await readMain(page, key);
    if (key === 'scenario' || key === 'shape') {
      if (value === String(expected)) return;
    } else if (Math.abs(Number(value) - Number(expected)) < 1e-8) return;
    await page.waitForTimeout(20);
  }
  throw new Error('main inspector did not synchronize ' + key + '=' + expected);
}
async function clickControl(page, locator) {
  if (offline) await locator.tap();
  else await locator.click();
}
async function openGroup(page, groupId, keys) {
  const trigger = page.getByTestId('direct-scalar-' + groupId);
  assert.equal(await trigger.count(), 1, 'missing local object control group ' + groupId);
  await trigger.waitFor({ state: 'visible' });
  if (await trigger.getAttribute('aria-expanded') !== 'true') await clickControl(page, trigger);
  const values = {};
  for (const key of keys) {
    const field = page.getByTestId('direct-scalar-value-' + key);
    assert.equal(await field.count(), 1, 'missing local scalar ' + key);
    await field.waitFor({ state: 'visible' });
    values[key] = await field.inputValue();
  }
  return { trigger, values };
}
async function closeGroup(page, trigger) {
  if (await trigger.getAttribute('aria-expanded') === 'true') await clickControl(page, trigger);
}
async function setLocal(page, groupId, key, value, select = false) {
  const opened = await openGroup(page, groupId, [key]);
  const field = page.getByTestId('direct-scalar-value-' + key);
  if (select) await field.selectOption(String(value));
  else await field.fill(String(value));
  const apply = field.locator('xpath=..').getByRole('button', { name: '应用' });
  await clickControl(page, apply);
  await waitMain(page, key, value);
  const current = await waitFrame(page, frame => select
    ? frame.rolling[key === 'shape' ? 'shape' : key] === value
    : Math.abs(Number(frame.rolling[key === 'massKg' ? 'm' : key === 'radiusM' ? 'R' : key === 'inclineDeg' ? 'incline' : key]) - Number(value)) < 1e-8,
    'local edit reflected in model output: ' + key);
  await openGroup(page, groupId, [key]);
  const observed = await page.getByTestId('direct-scalar-value-' + key).inputValue();
  assert.equal(observed, String(value), 'local scalar failed to persist: ' + key);
  await closeGroup(page, opened.trigger);
  return { ...current, key, value: String(value), model: current.rolling[key === 'massKg' ? 'm' : key === 'radiusM' ? 'R' : key] };
}
async function setMainSelect(page, key, value) {
  const field = mainParam(page, key);
  await field.selectOption(String(value));
  await waitMain(page, key, value);
  return await waitFrame(page, frame => frame.rolling[key] === value, 'main selector reflected in model: ' + key);
}
async function stepMainRange(page, key, target) {
  const field = mainParam(page, key);
  const before = Number(await field.inputValue());
  const step = Number(await field.getAttribute('step'));
  assert.ok(Number.isFinite(step) && step > 0, 'main numeric inspector has a real step for ' + key);
  const n = Math.round((target - before) / step);
  close(before + n * step, target, 1e-8, 'target is on the model parameter lattice for ' + key);
  await field.focus();
  for (let i = 0; i < Math.abs(n); i++) await field.press(n > 0 ? 'ArrowRight' : 'ArrowLeft');
  await waitMain(page, key, target);
  return await waitFrame(page, frame => Math.abs(Number(frame.rolling[key === 'massKg' ? 'm' : key === 'radiusM' ? 'R' : key === 'inclineDeg' ? 'incline' : key]) - target) < 1e-8,
    'main numeric inspector reflected in model: ' + key);
}
async function screenshot(page, label) {
  const file = label + '.png';
  const bytes = await page.screenshot({ path: out + '/' + file, fullPage: false });
  report.images.push({ file, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') });
}
async function appContext(preset) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
    locale: 'zh-CN',
    hasTouch: offline,
    offline,
    serviceWorkers: 'block'
  });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  await page.addInitScript(({ canvasId }) => {
    Object.defineProperty(window, '__pfAuditText', { value: [], writable: true, configurable: true });
    Object.defineProperty(window, '__pfAuditCircles', { value: [], writable: true, configurable: true });
    Object.defineProperty(window, '__pfAuditPointers', { value: [], writable: true, configurable: true });
    document.addEventListener('pointerdown', event => {
      window.__pfAuditPointers.push({
        pointerId: event.pointerId, pointerType: event.pointerType,
        target: event.target?.dataset?.testid ?? null, time: performance.now()
      });
    }, true);
    const proto = CanvasRenderingContext2D.prototype;
    const states = new WeakMap();
    const original = { beginPath: proto.beginPath, arc: proto.arc, moveTo: proto.moveTo,
      lineTo: proto.lineTo, rect: proto.rect, closePath: proto.closePath,
      fill: proto.fill, stroke: proto.stroke, fillText: proto.fillText };
    const state = ctx => states.get(ctx) || { arcs: [], other: false, filled: false };
    proto.beginPath = function (...args) {
      states.set(this, { arcs: [], other: false, filled: false });
      return original.beginPath.apply(this, args);
    };
    proto.arc = function (x, y, radius, ...args) {
      const current = state(this);
      current.arcs.push({ x, y, radius });
      states.set(this, current);
      return original.arc.call(this, x, y, radius, ...args);
    };
    for (const name of ['moveTo', 'lineTo', 'rect', 'closePath']) {
      proto[name] = function (...args) {
        const current = state(this);
        if (current.arcs.length) current.other = true;
        states.set(this, current);
        return original[name].apply(this, args);
      };
    }
    proto.fill = function (...args) {
      const current = state(this);
      current.filled = true;
      states.set(this, current);
      return original.fill.apply(this, args);
    };
    proto.stroke = function (...args) {
      const current = state(this);
      if (this.canvas?.dataset?.testid === canvasId && current.arcs.length === 1 && !current.other) {
        window.__pfAuditCircles.push({
          x: current.arcs[0].x, y: current.arcs[0].y, radius: current.arcs[0].radius,
          fillCalled: current.filled, fill: String(this.fillStyle).toLowerCase(),
          stroke: String(this.strokeStyle).toLowerCase(), lineWidth: this.lineWidth,
          alpha: this.globalAlpha, time: performance.now()
        });
        if (window.__pfAuditCircles.length > 12000) window.__pfAuditCircles.splice(0, 6000);
      }
      return original.stroke.apply(this, args);
    };
    proto.fillText = function (text, x, y, ...rest) {
      if (this.canvas?.dataset?.testid === canvasId) {
        const measure = this.measureText(String(text));
        window.__pfAuditText.push({
          text: String(text), x, y, fill: String(this.fillStyle).toLowerCase(),
          align: this.textAlign, baseline: this.textBaseline, font: this.font,
          width: measure.width, ascent: measure.actualBoundingBoxAscent,
          descent: measure.actualBoundingBoxDescent, time: performance.now()
        });
        if (window.__pfAuditText.length > 20000) window.__pfAuditText.splice(0, 10000);
      }
      return original.fillText.call(this, text, x, y, ...rest);
    };
  }, { canvasId });
  page.on('pageerror', error => report.errors.push({ preset, kind: 'pageerror', message: error.message }));
  page.on('request', request => {
    if (/^https?:/.test(request.url()) && (!site || !request.url().startsWith(site.origin + '/'))) {
      report.errors.push({ preset, kind: 'external-request', url: request.url() });
    }
  });
  const exactOffline = 'artifacts/direct-offline-html/' + model + '-' + preset + '.html';
  const genericOffline = 'artifacts/direct-offline-html/' + model + '.html';
  let offlineFile = null;
  if (offline) {
    if (fs.existsSync(exactOffline)) offlineFile = exactOffline;
    else if (fs.existsSync(genericOffline)) offlineFile = genericOffline;
    else throw new Error('standalone HTML fixture missing for ' + preset);
    await page.goto(pathToFileURL(process.cwd() + '/' + offlineFile).href);
  } else {
    await page.goto(site.origin + '/PhysForge/?model=' + model);
    await page.waitForFunction(id => document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === id, model);
  }
  const selector = page.getByTestId('preset-select');
  if (await selector.count()) await selector.selectOption(preset);
  else if (offline) {
    const row = page.locator('[data-preset-id="' + preset + '"]');
    if (await row.count()) await clickControl(page, row);
    else assert.equal(offlineFile, exactOffline, 'generic standalone without a real preset selector cannot establish exact stock identity');
  } else throw new Error('web preset selector missing');
  await page.getByTestId(canvasId).waitFor({ state: 'visible' });
  await waitFrame(page, frame => frame.rolling?.scenario !== undefined, 'model canvas and rendered params');
  return { context, page, canvas: page.getByTestId(canvasId), offlineFile };
}
async function contractForBackspin(setup) {
  const { page } = setup;
  const f = await waitFrame(page, frame => frame.rolling.t === 0, 'backspin initial state');
  const r = f.rolling;
  assert.equal(r.scenario, 'flat-bowling-slip');
  assert.equal(r.shape, 'solid-sphere');
  close(r.m, 2, 1e-9, 'backspin stock mass');
  close(r.R, 0.12, 1e-9, 'backspin stock physical radius');
  close(r.v0, 4, 1e-9, 'backspin stock signed COM speed');
  close(r.omega0, -120, 1e-9, 'backspin stock signed angular speed');
  close(r.mu, 0.30, 1e-9, 'backspin stock kinetic friction');
  close(r.incline, 20, 1e-9, 'backspin stored irrelevant incline');
  close(f.mechanics.physics.slipSpeed, r.v0 - r.omega0 * r.R, 1e-8, 'backspin observed signed contact slip');
  close(r.q.I, 0.4 * r.m * r.R * r.R, 1e-9, 'backspin actual selected inertia');
  assert.equal((await readMain(page, 'scenario')), 'flat-bowling-slip');
  assert.equal((await readMain(page, 'shape')), 'solid-sphere');
  const group = await openGroup(page, 'slip-properties', ['shape', 'massKg', 'muK']);
  assert.deepEqual(group.values, { shape: 'solid-sphere', massKg: '2', muK: '0.3' });
  assert.equal(await page.getByTestId('direct-scalar-value-radiusM').count(), 0,
    'backspin radius has one geometry role and must not be duplicated by a scalar editor');
  assert.equal(await page.getByTestId(offline ? 'sf-param-inclineDeg' : 'param-slider-inclineDeg').count(), 0,
    'flat backspin must not expose the inactive incline as a live field');
  const schema = await page.getByTestId('direct-scalar-value-muK').evaluate(node => ({
    min: node.min, max: node.max, step: node.step, type: node.type
  }));
  assert.deepEqual(schema, { min: '0', max: '0.8', step: '0.05', type: 'number' });
  await closeGroup(page, group.trigger);
  return {
    status: 'BASELINE_SCHEMA_AND_READBACK_PASS_R36_MUTATIONS_REUSED',
    stock: { scenario: r.scenario, shape: r.shape, massKg: r.m, radiusM: r.R, v0Mps: r.v0, omega0Radps: r.omega0, muK: r.mu },
    observed: { slipSpeed: f.mechanics.physics.slipSpeed, inertiaKgM2: r.q.I },
    reusedR36: 'R36 covers true v0/omega0/radius gestures; shape/mass/muK scalar edits; pre/post transition and reverse return in web and file.'
  };
}
function projected(point, mechanics) {
  const ppm = Math.max(1, Math.min(mechanics.width, mechanics.height)) * 0.24 * mechanics.scale;
  return {
    x: mechanics.width * 0.45 + mechanics.offsetX + point.x * ppm,
    y: mechanics.height * 0.5 + mechanics.offsetY - point.y * ppm
  };
}
function assertRaceBounds(frame, label) {
  const m = frame.mechanics, r = frame.rolling;
  assert.ok(m.width > 0 && m.height > 0 && m.scale > 0, label + ': real canvas viewport');
  const b = r.viewBounds;
  for (const key of ['left', 'right', 'top', 'bottom']) assert.ok(Number.isFinite(b[key]), label + ': finite viewBounds.' + key);
  assert.ok(b.left >= -2 && b.top >= -2 && b.right <= m.width + 2 && b.bottom <= m.height + 2,
    label + ': declared model bounds are within the actual Canvas viewport: ' + JSON.stringify({ b, width: m.width, height: m.height }));
  assert.deepEqual(r.bodies.map(body => body.shape), shapes.map(shape => shape.id), label + ': all four actual body geometries exist in stable order');
  close(r.raceExtent, Math.max(8, ...r.bodies.map(body => body.distance)), 1e-8, label + ': actual shared distance extent');
  for (const body of r.bodies) {
    for (const point of [body.trackStart, body.trackEnd]) {
      const p = projected(point, m);
      assert.ok(p.x >= b.left - 1 && p.x <= b.right + 1 && p.y >= b.top - 1 && p.y <= b.bottom + 1,
        label + ': true track endpoint inside rendered bounds: ' + body.shape + ' ' + JSON.stringify(p));
      assert.ok(p.x >= 0 && p.x <= m.width && p.y >= 0 && p.y <= m.height,
        label + ': true track endpoint inside Canvas: ' + body.shape + ' ' + JSON.stringify(p));
    }
    const center = projected(body.center, m);
    const radius = body.radius * Math.max(1, Math.min(m.width, m.height)) * 0.24 * m.scale;
    assert.ok(center.x - radius >= b.left - 1 && center.x + radius <= b.right + 1 &&
      center.y - radius >= b.top - 1 && center.y + radius <= b.bottom + 1,
      label + ': rendered body circle fits plugin view bounds: ' + body.shape);
    assert.ok(center.x - radius >= 0 && center.x + radius <= m.width &&
      center.y - radius >= 0 && center.y + radius <= m.height,
      label + ': rendered body circle fits visible Canvas: ' + body.shape);
  }
  return { canvas: { width: m.width, height: m.height, dpr: m.dpr, scale: m.scale, offsetX: m.offsetX, offsetY: m.offsetY }, viewBounds: b };
}
async function assertLabelsAndHighlight(page, frame, label) {
  const expectedNames = shapes.map(shape => shape.name);
  const c=page.getByTestId(canvasId);
  const viewport=page.viewportSize();
  const width=await c.evaluate(el=>el.width);
  await page.setViewportSize({width:viewport.width+36,height:viewport.height});
  await page.waitForFunction(({id,w})=>document.querySelector('[data-testid="'+id+'"]')?.width!==w,{id:canvasId,w:width});
  await page.evaluate(() => { window.__pfAuditText = []; window.__pfAuditCircles = []; });
  await page.setViewportSize(viewport);
  await page.waitForFunction(({id,w})=>document.querySelector('[data-testid="'+id+'"]')?.width===w,{id:canvasId,w:width});
  await page.waitForFunction(names => {
    const entries = window.__pfAuditText || [];
    return names.every(name => entries.some(entry => entry.text === name));
  }, expectedNames, { timeout: 5000 });
  const r = frame.rolling, m = frame.mechanics;
  const entries = await page.evaluate(() => window.__pfAuditText.slice(-400));
  const latest = new Map();
  for (const name of expectedNames) {
    const item = [...entries].reverse().find(entry => entry.text === name);
    assert.ok(item, label + ': actual Canvas name label painted for ' + name);
    latest.set(name, item);
    const left = item.x - (item.align === 'center' ? item.width / 2 : item.align === 'right' || item.align === 'end' ? item.width : 0);
    const right = left + item.width;
    assert.ok(left >= -1 && right <= m.width + 1, label + ': body text extent inside Canvas: ' + name);
    assert.ok(item.y - item.ascent >= -1 && item.y + item.descent <= m.height + 1,
      label + ': body text height inside Canvas: ' + name);
  }
  const selectedName = shapes.find(shape => shape.id === r.shape)?.name;
  assert.ok(selectedName, label + ': actual selected shape identity');
  const selectedLabel = latest.get(selectedName);
  const selectedColors = ['#38bdf8', '#0369a1'];
  assert.ok(selectedColors.includes(selectedLabel.fill),
    label + ': selected body label is rendered with the selected/highlight role: ' + selectedLabel.fill);
  for (const shape of shapes.filter(item => item.id !== r.shape)) {
    assert.notEqual(latest.get(shape.name).fill, selectedLabel.fill,
      label + ': nonselected body label must not look selected: ' + shape.id);
  }
  const ppm = Math.max(1, Math.min(m.width, m.height)) * 0.24 * m.scale;
  const visual = await page.evaluate(({ canvasId, bodies, ppm, m }) => {
    const items = window.__pfAuditCircles || [];
    return bodies.map(body => {
      const x = m.width * 0.45 + m.offsetX + body.center.x * ppm;
      const y = m.height * 0.5 + m.offsetY - body.center.y * ppm;
      const radius = body.radius * ppm;
      const match = items.filter(item => Math.hypot(item.x - x, item.y - y) <= 1.5 && Math.abs(item.radius - radius) <= 1.5);
      return { shape: body.shape, x, y, radius, match: match.slice(-1)[0] ?? null };
    });
  }, { canvasId, bodies: r.bodies, ppm, m });
  assert.equal(visual.length, 4);
  for (const body of visual) {
    assert.ok(body.match, label + ': true painted outer-body arc matches rendered geometry for ' + body.shape);
    assert.equal(body.match.fillCalled, body.shape === r.shape,
      label + ': only the parameter-selected body gets the distinct translucent fill: ' + body.shape);
    if (body.shape === r.shape) assert.ok(selectedColors.includes(body.match.stroke),
      label + ': selected body outer arc has selected role color');
  }
  return { selectedShape: r.shape, selectedName, selectedLabelColor: selectedLabel.fill, textExtents:[...latest.values()], visualBodies: visual.map(body => ({
    shape: body.shape, screenCenter: { x: body.x, y: body.y }, screenRadius: body.radius,
    fillCalled: body.match.fillCalled, stroke: body.match.stroke
  })) };
}
async function assertLocalAnchor(page, canvas, frame, label) {
  const group = page.getByTestId('direct-scalar-race-properties');
  await group.waitFor({ state: 'visible' });
  const canvasBox = await canvas.boundingBox();
  const box=await group.boundingBox();
  assert.ok(box && canvasBox, label + ': visible local trigger and actual Canvas bounds');
  const r=frame.rolling,m=frame.mechanics;
  const body=projected(r.selected.center,m);
  const selectedName=shapes.find(x=>x.id===r.shape).name;
  const text=await page.evaluate(name=>[...window.__pfAuditText].reverse().find(x=>x.text===name),selectedName);
  assert.ok(text, label + ': visible selected shape name captured independently');
  const canvasX=canvasBox.x,canvasY=canvasBox.y;
  const minX=canvasX+text.x-text.width/2,maxX=canvasX+text.x+text.width/2;
  const minY=canvasY+text.y-text.ascent,maxY=canvasY+text.y+text.descent;
  const gap=Math.max(minX-(box.x+box.width),box.x-maxX,minY-(box.y+box.height),box.y-maxY);
  assert.ok(gap>=2, label+': local trigger cannot occlude selected name; measured CSS gap='+gap);
  assert.ok(box.x>=canvasX-1&&box.y>=canvasY-1&&box.x+box.width<=canvasX+canvasBox.width+1&&box.y+box.height<=canvasY+canvasBox.height+1,
    label+': local trigger remains within the visible drawing area');
  const distance=Math.hypot(box.x+box.width/2-canvasX-body.x,box.y+box.height/2-canvasY-body.y);
  assert.ok(distance<150, label+': trigger remains attached to selected body; distance='+distance);
  return {body,selectedName,chip:box,labelBox:{minX,maxX,minY,maxY},gap,distance};

}
async function canvasTarget(page, point) {
  return await page.evaluate(({ x, y }) => {
    const element = document.elementFromPoint(x, y);
    return element?.dataset?.testid ?? null;
  }, point);
}
async function assertCanvasPoint(page, point, label) {
  const found = await canvasTarget(page, point);
  assert.equal(found, canvasId, label + ': native gesture must hit the real model Canvas, found ' + found);
}
async function dragPointer(context, page, start, end, label) {
  await assertCanvasPoint(page, start, label + ' start');
  await assertCanvasPoint(page, end, label + ' end');
  const before = await page.evaluate(() => window.__pfAuditPointers.length);
  if (offline) {
    const session = await context.newCDPSession(page);
    let started = false;
    try {
      await session.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [{ x: start.x, y: start.y, id: 71, radiusX: 4, radiusY: 4, force: 1 }]
      });
      started = true;
      await page.waitForTimeout(35);
      for (let step = 1; step <= 8; step++) {
        const ratio = step / 8;
        await session.send('Input.dispatchTouchEvent', {
          type: 'touchMove',
          touchPoints: [{ x: start.x + (end.x - start.x) * ratio, y: start.y + (end.y - start.y) * ratio,
            id: 71, radiusX: 4, radiusY: 4, force: 1 }]
        });
        await page.waitForTimeout(25);
      }
      await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      started = false;
    } finally {
      if (started) await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }).catch(() => {});
      await session.detach();
    }
  } else {
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    try {
      for (let step = 1; step <= 8; step++) {
        const ratio = step / 8;
        await page.mouse.move(start.x + (end.x - start.x) * ratio, start.y + (end.y - start.y) * ratio, { steps: 1 });
        await page.waitForTimeout(25);
      }
    } finally {
      await page.mouse.up();
    }
  }
  const event = await page.evaluate(({ index, canvasId }) =>
    window.__pfAuditPointers.slice(index).find(item => item.target === canvasId) ?? null,
  { index: before, canvasId });
  assert.ok(event, label + ': pointerdown on Canvas was observed');
  assert.equal(event.pointerType, offline ? 'touch' : 'mouse', label + ': genuine host pointer type');
  report.gestures.push({ label, pointerType: event.pointerType, start, end, target: event.target });
  return event;
}
async function panAndCheckModel(setup, label, startFrame) {
  const { page, canvas, context } = setup;
  const before = await readFrame(page);
  assert.equal(before.rolling.t, 0, label + ': schematic-body gesture starts only at t=0');
  const body = startFrame.rolling.bodies.find(item => item.shape === 'thin-ring');
  assert.ok(body, label + ': the unselected schematic ring body is in the rendered model');
  const vectors = [
    startFrame.rolling.tangent,
    { x: -startFrame.rolling.tangent.x, y: -startFrame.rolling.tangent.y },
    startFrame.rolling.normal,
    { x: -startFrame.rolling.normal.x, y: -startFrame.rolling.normal.y }
  ];
  const canvasBox = await canvas.boundingBox();
  let start = null;
  for (const vector of vectors) {
    const world = { x: body.center.x + body.radius * vector.x, y: body.center.y + body.radius * vector.y };
    const local = projected(world, before.mechanics);
    const candidate = { x: canvasBox.x + local.x, y: canvasBox.y + local.y };
    if (await canvasTarget(page, candidate) === canvasId) { start = candidate; break; }
  }
  assert.ok(start, label + ': a real nonselected diagram-only rim point is available outside DOM controls');
  const end = { x: start.x + 34, y: start.y + 22 };
  const prior = frameSignature(before);
  const priorOffset = { x: before.mechanics.offsetX, y: before.mechanics.offsetY };
  await dragPointer(context, page, start, end, label);
  const after = await waitFrame(page, frame =>
    Math.abs(frame.mechanics.offsetX - priorOffset.x) > 8 || Math.abs(frame.mechanics.offsetY - priorOffset.y) > 8,
    label + ': real camera pan readback');
  equalJSON(frameSignature(after), prior, label + ': dragging schematic radius cannot alter physical model or any parameter');
  close(after.mechanics.offsetX - priorOffset.x, 34, 2.5, label + ': actual camera horizontal pan');
  close(after.mechanics.offsetY - priorOffset.y, 22, 2.5, label + ': actual camera vertical pan');
  close(after.rolling.R, before.rolling.R, 1e-9, label + ': schematic body rim is not a physical-radius drag');
  const afterButton = await page.getByTestId('direct-scalar-race-properties').boundingBox();
  assert.ok(afterButton, label + ': object-local inspector remains available after camera pan');
  assert.ok(startFrame.rolling.scenario === after.rolling.scenario);
  await screenshot(page, label.replaceAll(' ', '-') + '-after-pan');
  return {
    gestureStart: start,
    deltaPx: { x: after.mechanics.offsetX - priorOffset.x, y: after.mechanics.offsetY - priorOffset.y },
    paramsAndPhysicsUnchanged: true,
    physicalRadiusUnchanged: before.rolling.R,
    renderedRadiusRole: 'schematic body rim initiates camera pan, not a physical-radius input',
    model: after.mechanics.model,
    worldBodiesUnchanged: true
  };
}
async function waitPlayFrame(page, targetTime) {
  const end = Date.now() + 9000;
  let last = null;
  while (Date.now() < end) {
    last = await readFrame(page);
    if (last.mechanics?.model === model && last.mechanics.physics.t >= targetTime) return last;
    await page.waitForTimeout(20);
  }
  throw new Error('simulation did not reach play time ' + targetTime + '; last=' + JSON.stringify(last));
}
async function playButton(page) {
  const id = offline ? 'sf-play-pause' : 'btn-play-pause';
  const button = page.getByTestId(id).first();
  assert.equal(await button.count(), 1, 'play/pause control exists');
  return button;
}
async function runBackspinBaseline() {
  const preset = 'bowling-backspin-return';
  let setup;
  try {
    setup = await appContext(preset);
    const result = await contractForBackspin(setup);
    await screenshot(setup.page, 'backspin-stock-contract');
    report.rows.push({ preset, status: 'PASS_BASELINE_SCHEMA_WITH_R36_REUSE', result, offlineFixture: setup.offlineFile });
  } catch (error) {
    report.rows.push({ preset, status: 'HOLD', error: String(error?.stack ?? error) });
    report.errors.push({ preset, message: String(error?.stack ?? error) });
    if (setup) await screenshot(setup.page, 'backspin-HOLD').catch(() => {});
  } finally {
    if (setup) await setup.context.close();
  }
}
async function runRace() {
  const preset = 'four-rigid-bodies-incline-race';
  let setup;
  try {
    setup = await appContext(preset);
    const { page, canvas, context } = setup;
    let f = await waitFrame(page, frame => frame.rolling.t === 0, 'race exact stock initial state');
    let r = f.rolling;
    assert.equal(r.scenario, 'incline-race');
    assert.equal(r.shape, 'solid-sphere');
    close(r.m, 1.5, 1e-9, 'race stock common mass');
    close(r.R, 0.12, 1e-9, 'race stock physical radius');
    close(r.incline, 25, 1e-9, 'race stock track angle');
    close(r.v0, 0, 1e-9, 'race stored initial velocity');
    close(r.omega0, 0, 1e-9, 'race stored initial angular speed');
    close(r.mu, 0.3, 1e-9, 'race stored kinetic friction');
    assert.equal(await page.getByTestId(mainParamId('v0Mps')).count(), 0, 'race hides irrelevant v0');
    assert.equal(await page.getByTestId(mainParamId('omega0Radps')).count(), 0, 'race hides irrelevant omega0');
    assert.equal(await page.getByTestId(mainParamId('muK')).count(), 0, 'race hides irrelevant kinetic friction');
    const fields = await openGroup(page, 'race-properties', ['shape', 'massKg', 'radiusM']);
    assert.deepEqual(fields.values, { shape: 'solid-sphere', massKg: '1.5', radiusM: '0.12' });
    const options = await page.getByTestId('direct-scalar-value-shape').locator('option').evaluateAll(nodes => nodes.map(node => node.value));
    assert.deepEqual(options, shapes.map(shape => shape.id), 'model-local shape selector uses the four actual inertia models');
    const massSchema = await page.getByTestId('direct-scalar-value-massKg').evaluate(node => ({ min: node.min, max: node.max, step: node.step, type: node.type }));
    const radiusSchema = await page.getByTestId('direct-scalar-value-radiusM').evaluate(node => ({ min: node.min, max: node.max, step: node.step, type: node.type }));
    assert.deepEqual(massSchema, { min: '0.5', max: '10', step: '0.5', type: 'number' });
    assert.deepEqual(radiusSchema, { min: '0.06', max: '0.3', step: '0.02', type: 'number' });
    assert.equal(await page.getByTestId('direct-scalar-value-muK').count(), 0, 'race must not duplicate the flat-mode friction scalar');
    await closeGroup(page, fields.trigger);
    const bounds0 = assertRaceBounds(f, 'race stock');
    const highlight0 = await assertLabelsAndHighlight(page, f, 'race stock');
    const anchor0 = await assertLocalAnchor(page, canvas, f, 'race stock');
    await screenshot(page, 'race-stock-four-body');

    const edits = [];
    f = await setLocal(page, 'race-properties', 'shape', 'thin-ring', true);
    r = f.rolling;
    close(r.q.I, 1 * r.m * r.R * r.R, 1e-8, 'local shape edit reaches real thin-ring inertia');
    close(f.mechanics.physics.accelerationMps2,
      9.8 * Math.sin(25 * Math.PI / 180) / (1 + 1), 1e-7,
      'pre-angle thin-ring acceleration at the unchanged 25-degree race angle');
    edits.push({ from: 'local object selector', field: 'shape', value: 'thin-ring' });
    const boundsRing = assertRaceBounds(f, 'race local shape edit');
    const highlightRing = await assertLabelsAndHighlight(page, f, 'race selected thin ring');
    const anchorRing = await assertLocalAnchor(page, canvas, f, 'race selected thin ring');
    assert.ok(Math.abs(anchorRing.body.y - anchor0.body.y) > 50,
      'object-local selector moves to the newly selected body row');
    await screenshot(page, 'race-local-selected-thin-ring');

    f = await setMainSelect(page, 'shape', 'solid-cylinder');
    r = f.rolling;
    assert.equal(r.shape, 'solid-cylinder');
    const groupAfterPanelShape = await openGroup(page, 'race-properties', ['shape']);
    assert.equal(groupAfterPanelShape.values.shape, 'solid-cylinder',
      'right panel shape change must flow back to the local object inspector');
    await closeGroup(page, groupAfterPanelShape.trigger);
    close(r.q.I, 0.5 * r.m * r.R * r.R, 1e-8, 'right panel shape edit changes live inertia coefficient');
    edits.push({ from: 'main inspector', field: 'shape', value: 'solid-cylinder' });
    const highlightCylinder = await assertLabelsAndHighlight(page, f, 'race selected cylinder');
    await assertLocalAnchor(page, canvas, f, 'race selected cylinder');
    await screenshot(page, 'race-main-selected-cylinder');

    const localMass = await setLocal(page, 'race-properties', 'massKg', 2.0, false);
    f = await readFrame(page);
    r = f.rolling;
    close(r.q.I, 0.5 * 2.0 * r.R * r.R, 1e-8, 'local mass edit updates inertia readout');
    assert.equal(await readMain(page, 'massKg'), '2');
    edits.push({ from: 'local object inspector', field: 'massKg', value: '2.0' });
    const mainMass = await stepMainRange(page, 'massKg', 2.5);
    f = mainMass;
    r = f.rolling;
    close(r.q.I, 0.5 * 2.5 * r.R * r.R, 1e-8, 'main mass control updates model-local derived inertia');
    const groupAfterMainMass = await openGroup(page, 'race-properties', ['massKg']);
    assert.equal(groupAfterMainMass.values.massKg, '2.5', 'main mass field synchronizes to local scalar editor');
    await closeGroup(page, groupAfterMainMass.trigger);
    edits.push({ from: 'main inspector', field: 'massKg', value: '2.5' });

    const localRadius = await setLocal(page, 'race-properties', 'radiusM', 0.16, false);
    f = await readFrame(page);
    r = f.rolling;
    close(r.q.I, 0.5 * r.m * 0.16 * 0.16, 1e-8, 'local physical radius edits actual inertia');
    assert.ok(r.selected.radius !== r.R, 'diagram icon radius is explicitly not the numerical physical radius');
    assert.ok(r.bodies.every(body => Math.abs(body.radius - r.selected.radius) < 1e-8),
      'four shape glyphs use the same schematic icon radius');
    edits.push({ from: 'local object inspector', field: 'radiusM', value: '0.16', physicalRadiusM: r.R, schematicIconRadiusWorld: r.selected.radius });
    const mainRadius = await stepMainRange(page, 'radiusM', 0.18);
    f = mainRadius;
    r = f.rolling;
    close(r.q.I, 0.5 * r.m * 0.18 * 0.18, 1e-8, 'main radius control updates local actual inertia');
    assert.ok(r.selected.radius !== r.R, 'main radius control preserves schematic-versus-physical distinction');
    const groupAfterMainRadius = await openGroup(page, 'race-properties', ['radiusM']);
    assert.equal(groupAfterMainRadius.values.radiusM, '0.18', 'main radius control synchronizes to local scalar editor');
    await closeGroup(page, groupAfterMainRadius.trigger);
    edits.push({ from: 'main inspector', field: 'radiusM', value: '0.18', physicalRadiusM: r.R, schematicIconRadiusWorld: r.selected.radius });

    const panelAngle = await stepMainRange(page, 'inclineDeg', 30);
    f = panelAngle;
    r = f.rolling;
    for (const body of r.bodies) {
      close(body.trackEnd.x - body.trackStart.x, 1.56 * Math.cos(Math.PI / 6), 1e-8, 'panel angle updates real track horizontal projection');
      close(body.trackEnd.y - body.trackStart.y, -1.56 * Math.sin(Math.PI / 6), 1e-8, 'panel angle updates real track slope');
    }
    close(f.mechanics.physics.accelerationMps2, 9.8 * Math.sin(Math.PI / 6) / (1 + 0.5), 1e-7,
      'panel angle updates actual cylinder acceleration');
    close(f.mechanics.physics.requiredStaticMu, (0.5 / 1.5) * Math.tan(Math.PI / 6), 1e-7,
      'panel angle updates actual static-traction threshold');
    edits.push({ from: 'main inspector', field: 'inclineDeg', value: '30', observedTrackProjection: 'all four track endpoints', observedAcceleration: f.mechanics.physics.accelerationMps2 });

    const boundsEdited = assertRaceBounds(f, 'race after two-way inspector edits');
    const highlightEdited = await assertLabelsAndHighlight(page, f, 'race after two-way inspector edits');
    const anchorEdited = await assertLocalAnchor(page, canvas, f, 'race after two-way inspector edits');
    await screenshot(page, 'race-main-angle-and-all-edits');

    const panResult = await panAndCheckModel(setup, 'race idle camera pan', f);
    const panned = await readFrame(page);
    const localTrigger = page.getByTestId('direct-scalar-race-properties');
    await localTrigger.waitFor({ state: 'visible' });

    const prePlay = await readFrame(page);
    const oldAngleStartRect = await canvas.boundingBox();
    const oldHandle = projected(prePlay.rolling.selected.trackEnd, prePlay.mechanics);
    const staleStart = { x: oldAngleStartRect.x + oldHandle.x, y: oldAngleStartRect.y + oldHandle.y };
    const staleTarget = { x: staleStart.x + 24, y: staleStart.y - 18 };
    const paramsBeforePlay = {
      shape: await readMain(page, 'shape'), massKg: await readMain(page, 'massKg'),
      radiusM: await readMain(page, 'radiusM'), inclineDeg: await readMain(page, 'inclineDeg')
    };
    const play = await playButton(page);
    await clickControl(page, play);
    const playing = await waitPlayFrame(page, 0.22);
    const afterStartLocal = page.getByTestId('direct-scalar-race-properties');
    if (await afterStartLocal.count()) assert.equal(await afterStartLocal.isVisible(), false,
      'local editable object controls must not appear while simulation time is advancing');
    assert.ok(playing.rolling.t > 0 && playing.mechanics.physics.t > 0,
      'real simulation clock advanced before stale direct-control test');
    await assertCanvasPoint(page, staleStart, 'stale race angle marker during play');
    await assertCanvasPoint(page, staleTarget, 'stale race angle target during play');
    await dragPointer(context, page, staleStart, staleTarget, 'stale-race-angle-drag-while-playing');
    const afterStale = await readFrame(page);
    for (const key of ['shape', 'massKg', 'radiusM', 'inclineDeg']) {
      const expected = paramsBeforePlay[key];
      if (key === 'shape') assert.equal(await readMain(page, key), expected, 'playing stale pointer cannot alter race shape');
      else close(Number(await readMain(page, key)), Number(expected), 1e-8, 'playing stale pointer cannot alter ' + key);
    }
    assert.equal(afterStale.rolling.shape, paramsBeforePlay.shape);
    close(afterStale.rolling.R, Number(paramsBeforePlay.radiusM), 1e-8, 'playing stale pointer cannot alter physical radius');
    close(afterStale.rolling.incline, Number(paramsBeforePlay.inclineDeg), 1e-8, 'playing stale pointer cannot alter race angle');
    const pause = await playButton(page);
    await clickControl(page, pause);
    const paused = await waitFrame(page, frame => frame.rolling.t >= playing.rolling.t, 'race pause after stale gesture');
    close(paused.rolling.incline, Number(paramsBeforePlay.inclineDeg), 1e-8,
      'racing geometry direct handle remains blocked after play started');
    const boundsPlaying = assertRaceBounds(paused, 'race playback after stale control');
    await screenshot(page, 'race-playing-stale-control-blocked');
    report.rows.push({
      preset,
      status: 'PASS_SCOPED',
      mode,
      stock: { scenario: 'incline-race', shape: 'solid-sphere', massKg: 1.5, radiusM: 0.12, inclineDeg: 25 },
      edits,
      twoWayInspector: {
        localToMainShape: 'PASS thin-ring',
        mainToLocalShape: 'PASS solid-cylinder',
        localToMainMass: 'PASS 2.0 kg',
        mainToLocalMass: 'PASS 2.5 kg',
        localToMainRadius: 'PASS 0.16 m',
        mainToLocalRadius: 'PASS 0.18 m',
        mainAngleToActualTracksAndPhysics: 'PASS 30 degrees'
      },
      actual: {
        stockBounds: bounds0,
        selectedBodies: [highlight0, highlightRing, highlightCylinder, highlightEdited],
        localObjectAnchorMovesWithSelection: [anchor0, anchorRing, anchorEdited],
        editedBounds: boundsEdited,
        pan: panResult,
        playingGate: {
          simulationTime: paused.rolling.t,
          localControlsHidden: true,
          staleAngleGestureDidNotEdit: true,
          inputsBefore: paramsBeforePlay,
          finalAngle: paused.rolling.incline,
          postplayBounds: boundsPlaying
        }
      },
      offlineFixture: setup.offlineFile
    });
  } catch (error) {
    report.rows.push({ preset, status: 'HOLD', mode, error: String(error?.stack ?? error) });
    report.errors.push({ preset, message: String(error?.stack ?? error) });
    if (setup) await screenshot(setup.page, 'race-HOLD').catch(() => {});
  } finally {
    if (setup) await setup.context.close();
  }
}
try {
  await runBackspinBaseline();
  await runRace();
  assert.equal(report.rows.length, 2, 'expected only backspin baseline plus one race qualification row');
  assert.ok(report.rows.every(row => row.status.startsWith('PASS')), JSON.stringify(report.rows));
  assert.deepEqual(report.errors, [], 'unexpected browser errors, external requests, or held checks');
} finally {
  fs.writeFileSync(out + '/report.json', JSON.stringify(report, null, 2));
  await browser.close();
  if (site) await new Promise(resolve => site.server.close(resolve));
}
