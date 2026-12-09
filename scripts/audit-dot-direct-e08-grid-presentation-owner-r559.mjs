#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const root = process.cwd();
const modelId = 'em-transformer-grid';
const baseCommit = '490b227fb46d8a6813340a0114b129457f6031ec'; // canonical R559
const out = path.join(root, 'artifacts/dot-direct-e08-grid-presentation-r559');
const htmlFile = path.join(out, 'singlefile', 'e08-grid-high-voltage-10x-vs-20x.html');
const canvasFor = host => host === 'offline' ? 'sf-canvas' : 'simulation-canvas';
const sizes = [
  { key: 'compact-390x844', width: 390, height: 844 },
  { key: 'standard-1280x720', width: 1280, height: 720 },
  { key: 'hd-1920x1080', width: 1920, height: 1080 },
  { key: 'uhd-3840x2160', width: 3840, height: 2160 }
];
const specialOnly=process.env.PF_E08_GRID_SPECIAL_ONLY==='1';
const allPresets = [
  {
    id: 'high-voltage-10x-vs-20x',
    params: { mode: 'long-distance-grid', sourceU0: 250, genPowerKw: 100, stepUpRatioK1: 20, lineResistanceR: 20 },
    kind: 'valid'
  },
  {
    id: 'grid-10x-reference',
    params: { mode: 'long-distance-grid', sourceU0: 250, genPowerKw: 100, stepUpRatioK1: 10, lineResistanceR: 20 },
    kind: 'valid'
  },
  {
    id: 'grid-infeasible-request',
    params: { mode: 'long-distance-grid', sourceU0: 100, genPowerKw: 200, stepUpRatioK1: 5, lineResistanceR: 50 },
    kind: 'invalid'
  },
  {
    id: 'grid-zero-power',
    params: { mode: 'long-distance-grid', sourceU0: 250, genPowerKw: 0, stepUpRatioK1: 20, lineResistanceR: 20 },
    kind: 'zero'
  }
];
const presets=specialOnly?allPresets.filter(x=>x.kind==='invalid'||x.kind==='zero'):allPresets;
const groups = [
  {
    id: 'e08-grid-generator',
    label: '发电机输入',
    position: { landscape: { x: -2.58, y: 0.66 }, portrait: { x: -3.72, y: 9.05 } },
    fields: {
      sourceU0: { label: '电源/发电机电压 U₀ (V)', min: 100, max: 500, step: 10 },
      genPowerKw: { label: '发电机总功率 P发 (kW)', min: 0, max: 200, step: 5 }
    }
  },
  {
    id: 'e08-grid-line-resistor',
    label: '输电线电阻',
    position: { landscape: { x: 0.66, y: 0.66 }, portrait: { x: -3.865, y: 5.30 } },
    fields: {
      lineResistanceR: { label: '输电线总电阻 R线 (Ω)', min: 0, max: 50, step: 2 }
    }
  }
];
const sourcePins = {
  'simulations/em-transformer-grid/plugin.ts': 'e41c568f86a8cbc322ca953cca3a1ca9bd955297',
  'simulations/em-transformer-grid/engine.ts': 'bbc7a082c64e241e9f6af63e47b51323abbf34ff',
  'simulations/em-transformer-grid/presets.ts': '757c491ad6af99a9d036cd39951ed88ebc363ba8',
  'simulations/em-transformer-grid/directScalarGroups.test.ts': '2c3eb9942df183b7ec0ade953b0432450b5acabd',
  'apps/web/src/components/SimulationStage.tsx': 'b01ecda1b2867e36848d2717266c0add165ea6d2',
  'apps/web/src/components/DirectScalarControls.tsx': '22abb8effd60bb1a3c5402c2be4dbeeed70a57d9',
  'apps/web/src/components/RightControlPanel.tsx': 'c5e93d85ab46b2ac8a8898e209e775639122d23e',
  'apps/web/src/index.css': 'a50d601152c5f906aef2a2725f907eb4f9eb9ac1',
  'apps/singlefile-exporter/src/SingleFileApp.tsx': 'c70e31658821766ade463269eca4c23b2eec9ac4',
  'apps/singlefile-exporter/export.mjs': '0e8099e5bec793ccf75c72a2d57f983a6eec17bc',
  'packages/sim-sdk/src/visualKit.ts': 'fd2964fd757e77b2473f167a4df79a81a3540832',
  'scripts/visual-audit.mjs': 'd16be8bfe52288d66dd30804c570b8ebee7d2c45'
};
const report = {
  task: 'E08 long-distance ideal classroom grid presentation-owner matrix only; no physical acceptance rerun.',
  status: 'RUNNING',
  baseCommit,
  candidateSource: null,
  createdAt: new Date().toISOString(),
  scope: {
    hosts: ['Web', 'disconnected file://'],
    presetIds: presets.map(item => item.id),
    viewports: sizes,
    owners: groups.map(group => ({
      id: group.id,
      label: group.label,
      fields: Object.keys(group.fields),
      requiredLayer: 'topology'
    })),
    checks: [
      'actual authored preset selection and t=0/frame parameter identity on both hosts',
      'two and only two visible model-local owner groups, labels, hit targets, non-overlap and anchor proximity',
      'actual native input value, range, step, required and validity for the three owner-local fields without submitting edits',
      'rendered model bounds inside the host canvas safe area at four CSS viewports',
      'canvas transcript for the invalid-request and zero-power presets: no measured outputs are drawn for the invalid case and no numeric efficiency is drawn for zero power'
    ],
    reusedPhysicalEvidence: [
      'Public E08 paired physical receipts: run 48198484765 / artifact 16234163891',
      'Public E08 boundary receipts: run 48196977249 / artifact 16233802805'
    ],
    noPhysicsReplay: 'No input is committed, no simulation time advances, and no physical oracle is recalculated in this script.',
    exclusions: 'No hardware, electrical construction, grid operations or engineering; no shared UI/product, workflow, ledger, or Actions changes.',
    overallModelAcceptance: 'NOT_RUN; this candidate can only support a scoped presentation-owner result.'
  },
  sourcePins: {},
  fixture: null,
  hosts: {},
  pageErrors: [],
  consoleErrors: [],
  externalRequests: [],
  failedResponses: [],
  failures: []
};
const sha256 = data => createHash('sha256').update(data).digest('hex');

function pinSources() {
  for (const [file, expected] of Object.entries(sourcePins)) {
    const actual = execFileSync('git', ['rev-parse', 'HEAD:' + file], { cwd: root, encoding: 'utf8' }).trim();
    assert.equal(actual, expected, 'unreviewed E08 presentation dependency ' + file + ': ' + actual);
    report.sourcePins[file] = actual;
  }
  report.candidateSource = process.env.GITHUB_SHA ||
    execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
  assert.match(report.candidateSource, /^[a-f0-9]{40}$/i, 'exact full candidate source SHA is required');
}

function exportFixture() {
  fs.mkdirSync(path.dirname(htmlFile), { recursive: true });
  const result = spawnSync(process.execPath, [
    'apps/singlefile-exporter/export.mjs',
    '--model', modelId,
    '--preset', presets[0].id,
    '--out', htmlFile
  ], { cwd: root, encoding: 'utf8', timeout: 240000, maxBuffer: 8 * 1024 * 1024 });
  assert.ok(!result.error && result.status === 0,
    'exact E08 disconnected single-file export failed: ' +
      String(result.stderr || result.stdout || result.error || 'unknown').slice(-2200));
  const bytes = fs.readFileSync(htmlFile);
  assert.ok(bytes.length > 0 && bytes.length <= 2500000, 'standalone fixture is present and within the existing raw HTML cap');
  report.fixture = { path: path.relative(root, htmlFile), bytes: bytes.length, sha256: sha256(bytes) };
}

async function waitForSurface(page, host, preset) {
  await page.waitForFunction(({ id, params }) => {
    const canvas = document.querySelector('[data-testid="' + id + '"]');
    if (!canvas) return false;
    let view, frame;
    try {
      view = JSON.parse(canvas.dataset.transformerView || 'null');
      frame = JSON.parse(canvas.dataset.transformerRendered || 'null');
    } catch { return false; }
    return !!view && !!frame && frame.mode === params.mode && frame.t === 0 &&
      Math.abs(view.width - canvas.clientWidth) <= 1 &&
      Math.abs(view.height - canvas.clientHeight) <= 1 &&
      frame.sourceU0 === params.sourceU0 &&
      frame.genPowerKw === params.genPowerKw &&
      frame.stepUpRatioK1 === params.stepUpRatioK1 &&
      frame.lineResistanceR === params.lineResistanceR;
  }, { id: canvasFor(host), params: preset.params }, { timeout: 25000 });
  await page.evaluate(async () => { for (let i = 0; i < 5; i++) await new Promise(requestAnimationFrame); });
}

async function readSurface(page, host) {
  return page.getByTestId(canvasFor(host)).evaluate(canvas => ({
    canvas: {
      width: canvas.clientWidth,
      height: canvas.clientHeight,
      rect: (() => {
        const r = canvas.getBoundingClientRect();
        return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
      })()
    },
    frame: JSON.parse(canvas.dataset.transformerRendered || 'null'),
    view: JSON.parse(canvas.dataset.transformerView || 'null'),
    document: {
      innerWidth: window.innerWidth,
      innerHeight: window.innerHeight,
      scrollWidth: document.documentElement.scrollWidth,
      scrollHeight: document.documentElement.scrollHeight
    }
  }));
}

async function capture(page, host, preset, size, suffix) {
  const name = host + '-' + preset.id + '-' + size.key + (suffix ? '-' + suffix : '') + '.png';
  const file = path.join(out, name);
  const bytes = await page.screenshot({ path: file, animations: 'disabled' });
  return { file: path.relative(root, file), bytes: bytes.length, sha256: sha256(bytes) };
}

async function openHost(browser, site, host, preset) {
  const offline = host === 'offline';
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    locale: 'zh-CN',
    offline,
    serviceWorkers: 'block',
    deviceScaleFactor: 1
  });
  const page = await context.newPage();
  page.setDefaultTimeout(18000);
  await page.addInitScript(() => {
    window.__pfE08OwnerEvents = [];
    window.__pfE08CanvasText = [];
    for (const type of ['click', 'keydown']) {
      document.addEventListener(type, event => {
        const target = event.target instanceof Element ? event.target.closest('[data-testid]') : null;
        window.__pfE08OwnerEvents.push({
          type,
          trusted: event.isTrusted,
          testid: target ? target.getAttribute('data-testid') : null,
          key: event instanceof KeyboardEvent ? event.key : null
        });
      }, true);
    }
    const originalFillText = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function(text, ...args) {
      const testid = this.canvas && this.canvas.dataset ? this.canvas.dataset.testid : '';
      if (testid === 'simulation-canvas' || testid === 'sf-canvas') {
        window.__pfE08CanvasText.push(String(text));
      }
      return originalFillText.call(this, text, ...args);
    };
  });
  page.on('pageerror', error => report.pageErrors.push(host + ': ' + error.message));
  page.on('console', message => {
    if (message.type() === 'error') report.consoleErrors.push(host + ': ' + message.text());
  });
  page.on('request', request => {
    const url = request.url();
    if ((url.startsWith('http://') || url.startsWith('https://')) &&
        (offline || !url.startsWith(site.origin + '/'))) report.externalRequests.push(host + ': ' + url);
  });
  page.on('response', response => {
    if (response.status() >= 400) report.failedResponses.push(host + ': ' + response.status() + ' ' + response.url());
  });
  if (offline) {
    await page.goto(pathToFileURL(htmlFile).href, { waitUntil: 'domcontentloaded' });
    const shell = page.getByTestId('singlefile-shell');
    await shell.waitFor();
    assert.equal(await shell.getAttribute('data-model-id'), modelId);
    const choice = page.locator('[data-preset-id="' + preset.id + '"]');
    assert.equal(await choice.count(), 1, 'real file-origin preset choice exists: ' + preset.id);
    await choice.click();
  } else {
    await page.goto(site.origin + '/PhysForge/?model=' + modelId, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(id =>
      document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === id, modelId);
    await page.getByTestId('preset-select').selectOption(preset.id);
  }
  await waitForSurface(page, host, preset);
  return { host, page, context, offline, preset };
}

function isPortrait(width, height) {
  return width < 900 &&
    (height > width * 1.15 || (width <= 500 && height >= 0.8 * width));
}

function worldToViewport(point, view) {
  const ppm = Math.max(1e-6, Math.min(view.width, view.height) * 0.24 * view.scale);
  return {
    x: view.width * 0.45 + view.offsetX + point.x * ppm,
    y: view.height * 0.5 + view.offsetY - point.y * ppm
  };
}

function projectedBounds(view) {
  const b = view.bounds;
  const topLeft = worldToViewport({ x: b.minX, y: b.maxY }, view);
  const bottomRight = worldToViewport({ x: b.maxX, y: b.minY }, view);
  return { left: topLeft.x, top: topLeft.y, right: bottomRight.x, bottom: bottomRight.y };
}

function assertPreset(frame, preset, host) {
  for (const [key, value] of Object.entries(preset.params)) {
    assert.equal(frame[key], value, host + ' untouched authored preset ' + preset.id + ' ' + key);
  }
  assert.equal(frame.t, 0, host + ' time remains at t=0');
}

function assertModelFits(view, canvas, host, preset, size) {
  assert.ok(view && Number.isFinite(view.scale) && view.scale > 0, host + ' finite fitted model camera');
  assert.ok(view.bounds && ['minX', 'maxX', 'minY', 'maxY'].every(key => Number.isFinite(view.bounds[key])),
    host + ' actual model-authored visible bounds exist');
  assert.ok(Math.abs(view.width - canvas.width) <= 1 && Math.abs(view.height - canvas.height) <= 1,
    host + ' measured camera follows the actual canvas size');
  const b = projectedBounds(view);
  const safe = view.safe || { left: 0, top: 0, right: view.width, bottom: view.height };
  const mx = view.safe ? 18 : 4;
  const my = view.safe ? 12 : 4;
  assert.ok(b.left >= safe.left + mx - 1 && b.right <= safe.right - mx + 1 &&
    b.top >= safe.top + my - 1 && b.bottom <= safe.bottom - my + 1,
    host + ' complete authored model bounds fit the actual ' +
      (view.safe ? 'Stage safe rectangle' : 'standalone canvas') +
      ' at ' + size.key + ' for ' + preset.id + ': ' +
      JSON.stringify({ projected: b, safe, canvas, view }));
  return { projected: b, safe };
}

async function prepareViewport(run, size) {
  const { host, page } = run;
  await page.setViewportSize({ width: size.width, height: size.height });
  await waitForSurface(page, host, run.preset);
  let drawerState = 'unchanged';
  if (size.key === 'compact-390x844') {
    if (host === 'offline') {
      const toggle = page.getByTestId('sf-toggle-parameters');
      if ((await toggle.getAttribute('aria-expanded')) === 'true') await toggle.click();
      assert.equal(await toggle.getAttribute('aria-expanded'), 'false',
        'actual offline parameters/preset drawer is closed before compact owner measurement');
      drawerState = 'closed with the real file-host drawer toggle';
    } else {
      const close = page.getByTestId('btn-close-parameter-panel');
      if (await close.isVisible().catch(() => false)) await close.click();
      await close.waitFor({ state: 'hidden' });
      drawerState = 'actual Web parameter panel hidden before compact Stage measurement';
    }
    await waitForSurface(page, host, run.preset);
  }
  return drawerState;
}

async function measureOwnerButtons(page, host, surface, preset, size) {
  const portrait = isPortrait(size.width, size.height);
  const measured = {};
  for (const group of groups) {
    const button = page.getByTestId('direct-scalar-' + group.id);
    assert.equal(await button.count(), 1, host + ' exactly one rendered DOM button for ' + group.id);
    assert.ok(await button.isVisible(), host + ' visible model-local owner chip ' + group.id + ' at ' + size.key);
    const point = worldToViewport(group.position[portrait ? 'portrait' : 'landscape'], surface.view);
    const m = await button.evaluate((element, projected) => {
      const r = element.getBoundingClientRect();
      const canvasElement = document.querySelector('[data-testid="' +
        (document.querySelector('[data-testid="sf-canvas"]') ? 'sf-canvas' : 'simulation-canvas') + '"]');
      const c = canvasElement.getBoundingClientRect();
      const centerX = (r.left + r.right) / 2;
      const centerY = (r.top + r.bottom) / 2;
      const hit = document.elementFromPoint(centerX, centerY);
      const owner = element.closest('[data-scalar-group]');
      return {
        text: element.textContent?.trim(),
        rect: { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height },
        canvas: { left: c.left, top: c.top, right: c.right, bottom: c.bottom },
        anchorClient: { x: c.left + projected.x, y: c.top + projected.y },
        center: { x: centerX, y: centerY },
        owner: owner?.getAttribute('data-scalar-group') || null,
        ownerHidden: owner?.hidden,
        centerHit: hit === element || element.contains(hit),
        hitTestId: hit?.getAttribute('data-testid') || null,
        scrollWidth: element.scrollWidth,
        clientWidth: element.clientWidth,
        scrollHeight: element.scrollHeight,
        clientHeight: element.clientHeight,
        minHeight: getComputedStyle(element).minHeight
      };
    }, point);
    measured[group.id] = m;
    assert.equal(m.owner, group.id, host + ' actual owner group identity ' + group.id);
    assert.equal(m.ownerHidden, false, host + ' topology owner group is enabled ' + group.id);
    assert.equal(m.text, group.label, host + ' readable exact model-local label ' + group.id);
    assert.ok(m.rect.left >= m.canvas.left - 1 && m.rect.top >= m.canvas.top - 1 &&
      m.rect.right <= m.canvas.right + 1 && m.rect.bottom <= m.canvas.bottom + 1,
      host + ' owner chip remains within its real canvas ' + group.id + ': ' + JSON.stringify(m.rect));
    assert.ok(m.rect.height >= 30 && m.rect.width > 40 && m.rect.width <= 114,
      host + ' measured native chip dimensions ' + group.id + ': ' + JSON.stringify(m.rect));
    assert.equal(m.centerHit, true, host + ' button center is truly hit-testable ' + group.id);
    assert.ok(m.scrollWidth <= m.clientWidth + 1 && m.scrollHeight <= m.clientHeight + 1,
      host + ' visible owner label is not clipped ' + group.id);
    assert.ok(Math.abs(m.center.x - m.anchorClient.x) <= 140 &&
      Math.abs(m.center.y - m.anchorClient.y) <= 78,
      host + ' chip remains associated with its authored model anchor ' + group.id +
        ': ' + JSON.stringify({ anchor: m.anchorClient, center: m.center }));
  }
  const visibleGroups = await page.locator('[data-scalar-group]').evaluateAll(elements =>
    elements.filter(element => !element.hidden).map(element => element.getAttribute('data-scalar-group')).sort());
  assert.deepEqual(visibleGroups, groups.map(group => group.id).sort(),
    host + ' exactly the two applicable grid owners are visible, with no false mode-local owners');
  const ids = Object.keys(measured);
  const a = measured[ids[0]].rect;
  const b = measured[ids[1]].rect;
  const overlapW = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
  const overlapH = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
  assert.ok(overlapW * overlapH <= 0.5,
    host + ' actual generator and line-resistance owner chips do not overlap at ' + size.key);
  return measured;
}

async function inspectNativeGroup(page, host, surface, preset, size, group) {
  const button = page.getByTestId('direct-scalar-' + group.id);
  await button.click();
  const fields = {};
  for (const [key, expected] of Object.entries(group.fields)) {
    const input = page.getByTestId('direct-scalar-value-' + key);
    await input.waitFor({ state: 'visible' });
    const contract = await input.evaluate(element => {
      const r = element.getBoundingClientRect();
      const panel = element.parentElement?.parentElement?.getBoundingClientRect();
      const label = Array.from(element.labels || []).map(item => item.textContent?.trim() || '').join(' ').trim();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return {
        type: element.type,
        value: element.value,
        min: Number(element.min),
        max: Number(element.max),
        step: Number(element.step),
        required: element.required,
        valid: element.checkValidity(),
        label,
        rect: { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height },
        panel: panel ? { left: panel.left, top: panel.top, right: panel.right, bottom: panel.bottom } : null,
        centerHit: hit === element || element.contains(hit)
      };
    });
    const expectedValue = String(preset.params[key]);
    assert.equal(contract.type, 'number', host + ' owner field is a real native number input ' + key);
    assert.equal(contract.value, expectedValue, host + ' field remains at the authored value ' + key);
    assert.equal(contract.min, expected.min, host + ' exact input minimum ' + key);
    assert.equal(contract.max, expected.max, host + ' exact input maximum ' + key);
    assert.equal(contract.step, expected.step, host + ' exact native input step ' + key);
    assert.equal(contract.required, true, host + ' required constraint is present ' + key);
    assert.equal(contract.valid, true, host + ' exact authored value passes native validity ' + key);
    assert.equal(contract.label, expected.label, host + ' actual native field label ' + key);
    assert.ok(contract.rect.width >= 90 && contract.rect.height >= 16 && contract.centerHit,
      host + ' native input remains visible and hit-testable ' + key + ': ' + JSON.stringify(contract));
    assert.ok(contract.rect.left >= surface.canvas.rect.left - 1 &&
      contract.rect.top >= surface.canvas.rect.top - 1 &&
      contract.rect.right <= surface.canvas.rect.right + 1 &&
      contract.rect.bottom <= surface.canvas.rect.bottom + 1,
      host + ' native input remains within canvas bounds ' + key + ': ' + JSON.stringify(contract.rect));
    fields[key] = contract;
  }
  const current = await readSurface(page, host);
  assert.deepEqual(current.frame, surface.frame, host + ' opening read-only editor did not change model/readouts/time');
  assert.deepEqual(current.view, surface.view, host + ' opening editor did not transform the camera');
  const trustedClick = await page.evaluate(id => window.__pfE08OwnerEvents.some(event =>
    event.type === 'click' && event.trusted && event.testid === 'direct-scalar-' + id), group.id);
  assert.equal(trustedClick, true, host + ' real owner chip click is trusted: ' + group.id);
  const firstKey = Object.keys(group.fields)[0];
  const firstInput = page.getByTestId('direct-scalar-value-' + firstKey);
  await firstInput.press('Escape');
  await firstInput.waitFor({ state: 'hidden' });
  return { group: group.id, fields };
}

async function auditFalseDrawing(page, host, preset, surface, size) {
  const result = { kind: preset.kind, checked: false, canvasText: [] };
  if (preset.kind === 'invalid') {
    assert.equal(surface.frame.operatingPointValid, 0, host + ' invalid stock is represented as no operating point');
    assert.equal(surface.frame.efficiencyDefined, 0);
    for (const key of ['u1', 'u2', 'u3', 'i1', 'i2', 'i3', 'pInW', 'pTransformerInW',
      'pOutW', 'p2W', 'p3W', 'pLineLossW', 'pUserW', 'lineVoltageV', 'lineCurrentA',
      'voltageDropV', 'efficiency', 'efficiencyPct']) {
      assert.equal(Object.hasOwn(surface.frame, key), false,
        host + ' invalid frame must omit fabricated measured output ' + key);
    }
  } else if (preset.kind === 'zero') {
    assert.equal(surface.frame.operatingPointValid, 1, host + ' zero-power topology has a valid zero-flow point');
    assert.equal(surface.frame.efficiencyDefined, 0);
    for (const key of ['pInW', 'pTransformerInW', 'pOutW', 'p2W', 'p3W',
      'pLineLossW', 'pUserW', 'lineCurrentA', 'voltageDropV']) {
      assert.ok(Object.hasOwn(surface.frame, key), host + ' valid zero frame includes actual zero quantity ' + key);
      assert.equal(surface.frame[key], 0, host + ' actual zero quantity ' + key);
    }
    assert.equal(Object.hasOwn(surface.frame, 'efficiency'), false,
      host + ' undefined zero-input efficiency is not emitted as a numeric measurement');
    assert.equal(Object.hasOwn(surface.frame, 'efficiencyPct'), false);
  } else {
    return result;
  }
  const trueViewport=page.viewportSize();
  await page.evaluate(()=>{window.__pfE08CanvasText.length=0;});
  // The ideal steady-state model may not repaint merely because we wait on rAF.
  // A real resize/return forces the same target viewport to paint without changing any physics/input.
  await page.setViewportSize({width:trueViewport.width,height:trueViewport.height+1});
  await page.evaluate(async()=>{for(let i=0;i<3;i++)await new Promise(requestAnimationFrame);});
  await page.evaluate(()=>{window.__pfE08CanvasText.length=0;});
  await page.setViewportSize(trueViewport);
  await page.evaluate(async()=>{for(let i=0;i<6;i++)await new Promise(requestAnimationFrame);});
  const canvasText = await page.evaluate(() => window.__pfE08CanvasText.slice());
  result.canvasText = canvasText;
  const joined = canvasText.join(' | ');
  if (preset.kind === 'invalid') {
    assert.ok(joined.includes('无无源受端工作点') || joined.includes('请求功率超过可行域'),
      host + ' invalid case paints the unavailable-workpoint state');
    assert.ok(joined.includes('P请求=') || joined.includes('请求 '),
      host + ' requested demand is identified as requested, not actual measured power');
    for (const falseLabel of ['P发=', 'I线=', '压降=', '线损=', 'U受=', 'P用户=']) {
      assert.equal(joined.includes(falseLabel), false,
        host + ' invalid case must not paint fabricated measured label ' + falseLabel);
    }
  } else {
    assert.ok(joined.includes('零输入功率') && joined.includes('效率未定义'),
      host + ' zero-power case explicitly discloses undefined efficiency');
    assert.equal(/(?:η|效率)\s*=\s*[-+]?\d/.test(joined), false,
      host + ' zero-power case does not paint numeric efficiency');
    assert.equal(joined.includes('效率=0%'), false);
  }
  result.checked = true;
  return result;
}

async function auditOneViewport(run, size) {
  const { host, page, preset } = run;
  const drawerState = await prepareViewport(run, size);
  const surface = await readSurface(page, host);
  assertPreset(surface.frame, preset, host);
  const bounds = assertModelFits(surface.view, surface.canvas, host, preset, size);
  const owners = await measureOwnerButtons(page, host, surface, preset, size);
  const nativeEditors = [];
  for (const group of groups) {
    nativeEditors.push(await inspectNativeGroup(page, host, surface, preset, size, group));
  }
  const after = await readSurface(page, host);
  assert.deepEqual(after.frame, surface.frame, host + ' owners did not edit the model ' + preset.id);
  assert.deepEqual(after.view, surface.view, host + ' owners did not change camera ' + preset.id);
  const falseDrawing = await auditFalseDrawing(page, host, preset, surface, size);
  const screenshot = await capture(page, host, preset, size, 'owner-presentation');
  return {
    status: 'PASS_SCOPED_E08_GRID_PRESENTATION_OWNER',
    viewport: size,
    drawerState,
    canvas: surface.canvas,
    document: surface.document,
    modelBounds: { source: surface.view.bounds, projection: bounds.projected, safe: bounds.safe },
    view: surface.view,
    frameIdentity: {
      mode: surface.frame.mode,
      t: surface.frame.t,
      sourceU0: surface.frame.sourceU0,
      genPowerKw: surface.frame.genPowerKw,
      stepUpRatioK1: surface.frame.stepUpRatioK1,
      lineResistanceR: surface.frame.lineResistanceR,
      operatingPointValid: surface.frame.operatingPointValid,
      efficiencyDefined: surface.frame.efficiencyDefined
    },
    ownerChips: owners,
    nativeEditors,
    falseDrawing,
    screenshot
  };
}

async function auditHostPreset(browser, site, host, preset) {
  const result = { status: 'RUNNING', presetId: preset.id, kind: preset.kind, viewports: {}, errors: [] };
  let run;
  try {
    run = await openHost(browser, site, host, preset);
    for (const [key, value] of Object.entries(preset.params)) {
      const surface = await readSurface(run.page, host);
      assert.equal(surface.frame[key], value, host + ' initial exact stock ' + preset.id + ' ' + key);
    }
    assert.equal((await readSurface(run.page, host)).frame.t, 0);
    for (const size of sizes) {
      try {
        result.viewports[size.key] = await auditOneViewport(run, size);
      } catch (error) {
        result.viewports[size.key] = { status: 'HOLD', error: String(error?.stack || error) };
        result.status = 'HOLD';
      }
    }
    if (result.status !== 'HOLD') result.status = 'PASS_SCOPED_E08_GRID_PRESENTATION_OWNER';
  } catch (error) {
    result.status = 'HOLD';
    result.errors.push(String(error?.stack || error));
  } finally {
    if (run) await run.context.close().catch(() => {});
  }
  return result;
}

async function main() {
  fs.mkdirSync(out, { recursive: true });
  pinSources();
  exportFixture();
  const site = await startDistServer();
  let browser;
  try {
    browser = await launchBrowser();
    for (const host of ['web', 'offline']) {
      const hostResult = { status: 'RUNNING', presets: {} };
      report.hosts[host] = hostResult;
      for (const preset of presets) {
        const result = await auditHostPreset(browser, site, host, preset);
        hostResult.presets[preset.id] = result;
        if (result.status !== 'PASS_SCOPED_E08_GRID_PRESENTATION_OWNER') hostResult.status = 'HOLD';
      }
      if (hostResult.status !== 'HOLD') hostResult.status = 'PASS_SCOPED_E08_GRID_PRESENTATION_OWNER';
    }
  } finally {
    if (browser) await browser.close();
    if (site?.server) await new Promise(resolve => site.server.close(resolve));
  }
  if (report.pageErrors.length) report.failures.push({ scope: 'page-errors', items: report.pageErrors });
  if (report.consoleErrors.length) report.failures.push({ scope: 'console-errors', items: report.consoleErrors });
  if (report.externalRequests.length) report.failures.push({ scope: 'external-requests', items: report.externalRequests });
  if (report.failedResponses.length) report.failures.push({ scope: 'failed-responses', items: report.failedResponses });
  const totalRows = Object.values(report.hosts).reduce((sum, host) => sum + Object.keys(host.presets || {}).length, 0);
  const complete = Object.keys(report.hosts).length === 2 && totalRows === presets.length * 2 &&
    Object.values(report.hosts).every(host => host.status === 'PASS_SCOPED_E08_GRID_PRESENTATION_OWNER') &&
    Object.values(report.hosts).every(host =>
      Object.values(host.presets).every(preset =>
        preset.status === 'PASS_SCOPED_E08_GRID_PRESENTATION_OWNER' &&
        Object.keys(preset.viewports).length === sizes.length &&
        Object.values(preset.viewports).every(row => row.status === 'PASS_SCOPED_E08_GRID_PRESENTATION_OWNER')));
  report.status = complete && report.failures.length === 0
    ? 'PASS_SCOPED_E08_GRID_PRESENTATION_OWNER'
    : 'HOLD';
  report.completedAt = new Date().toISOString();
  fs.writeFileSync(path.join(out, 'summary-e08-grid-presentation-owner.json'), JSON.stringify(report, null, 2));
  process.stdout.write(JSON.stringify(report, null, 2) + '\n');
  if (report.status === 'HOLD') process.exitCode = 1;
}

main().catch(error => {
  report.status = 'HOLD';
  report.failures.push({ scope: 'fatal', error: String(error?.stack || error) });
  report.completedAt = new Date().toISOString();
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'summary-e08-grid-presentation-owner.json'), JSON.stringify(report, null, 2));
  process.stderr.write(JSON.stringify(report, null, 2) + '\n');
  process.exitCode = 1;
});
