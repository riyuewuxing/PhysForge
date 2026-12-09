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
const presetId = 'multi-tap-dual-secondary';
const baseCommit = '052e14c44397289dba96f104629982a251c5a77d'; // canonical R552; R546/R548 were superseded by verified paired receipts
const out = path.join(root, 'artifacts/dot-direct-e08-responsive-owner-r552');
const htmlFile = path.join(out, 'singlefile', 'e08-multi-tap-dual-secondary.html');
const compactOnly=process.env.PF_E08_COMPACT_ONLY==='1';
const allSizes = [
  { key: 'normal-1440x900', width: 1440, height: 900 },
  { key: 'compact-390x844', width: 390, height: 844 },
  { key: 'uhd-3840x2160', width: 3840, height: 2160 }
];
const sizes=compactOnly?allSizes.filter(x=>x.key==='compact-390x844'):allSizes;
const groupLabels = {
  'e08-primary-source': '交流电源',
  'e08-primary-resistor': '原边串联电阻',
  'e08-primary-coil': '原线圈匝比',
  'e08-secondary2-coil': '副线圈 2 匝比',
  'e08-secondary2-load': '副路 2 负载',
  'e08-secondary3-coil': '副线圈 3 匝比',
  'e08-secondary3-switch': '副路 3 开关',
  'e08-secondary3-load': '副路 3 负载'
};
const sourcePins = {
  'simulations/em-transformer-grid/plugin.ts': 'e41c568f86a8cbc322ca953cca3a1ca9bd955297',
  'simulations/em-transformer-grid/engine.ts': 'bbc7a082c64e241e9f6af63e47b51323abbf34ff',
  'simulations/em-transformer-grid/presets.ts': '757c491ad6af99a9d036cd39951ed88ebc363ba8',
  'simulations/em-transformer-grid/directScalarGroups.test.ts': '2c3eb9942df183b7ec0ade953b0432450b5acabd',
  'apps/web/src/components/SimulationStage.tsx': '43f77395234a3bdb571c3477398b4ff2d3c4c285',
  'apps/web/src/components/DirectScalarControls.tsx': '22abb8effd60bb1a3c5402c2be4dbeeed70a57d9',
  'apps/web/src/components/RightControlPanel.tsx': 'c5e93d85ab46b2ac8a8898e209e775639122d23e',
  'apps/web/src/index.css': 'a50d601152c5f906aef2a2725f907eb4f9eb9ac1',
  'apps/singlefile-exporter/src/SingleFileApp.tsx': '17ba8478d8d4fa1bd1b91c08e1475a0bc3332cbf',
  'apps/singlefile-exporter/export.mjs': '0e8099e5bec793ccf75c72a2d57f983a6eec17bc',
  'packages/sim-sdk/src/visualKit.ts': 'fd2964fd757e77b2473f167a4df79a81a3540832',
  'scripts/visual-audit.mjs': 'd16be8bfe52288d66dd30804c570b8ebee7d2c45'
};
const expectedStock = {
  mode: 'multi-tap-transformer',
  sourceU0: 220,
  primaryR0: 0,
  n1Ratio: 4,
  n2Ratio: 2,
  n3Ratio: 1,
  loadR2: 55,
  loadR3: 27.5,
  parallelUsersCount: 1,
  branch3Closed: true
};
const report = {
  task: 'E08 responsive model-owner presentation audit only; one already-paired benign ideal classroom multi-tap transformer stock.',
  status: 'RUNNING',
  baseCommit,
  candidateSource: null,
  createdAt: new Date().toISOString(),
  scope: {
    hosts: ['Web', 'disconnected file://'],
    sizes,
    preset: presetId,
    directGroups: Object.entries(groupLabels).map(([id, label]) => ({ id, label, requiredLayer: 'topology' })),
    checks: [
      'verify the exact authored preset remains at t=0 on both actual hosts',
      'verify responsive painted circuit bounds and all eight current object-local chips at normal, compact portrait and 4K CSS viewports',
      'independently project model-authored source/resistor/coil/load/switch anchor coordinates through the pinned worldToScreen contract and compare to real chip positions',
      'check hit testing, chip-chip overlap, button label clipping, actual native secondary-turns editor and authored topology-layer hide/restore',
      'capture SHA-256 screenshots for every host/viewport and the layer-off owner state'
    ],
    noPhysicsReplay: 'No parameter is edited and simulation time never advances; previously accepted R447/R548 physical and input results are reused, not replayed.',
    noGridWork: 'Grid-only high-voltage/line-input cases are excluded from this candidate and remain with the parent.',
    camera: 'Initial responsive fit is measured. E08-specific pan/wheel/pinch/reset action evidence was not found in the reviewed E08 receipts and is a separate NOT_RUN gate; this script does not claim camera gestures.',
    hardware: 'No physical transformer, electrical circuit, high-voltage equipment, grid operation, real device, or hardware is used.',
    overallModelAcceptance: 'NOT_RUN; this is not a full E08 acceptance result.'
  },
  sourcePins: {},
  fixture: null,
  hosts: {},
  screenshots: [],
  pageErrors: [],
  consoleErrors: [],
  externalRequests: [],
  failedResponses: [],
  failures: []
};
const sha256 = data => createHash('sha256').update(data).digest('hex');
const canvasId = host => host === 'offline' ? 'sf-canvas' : 'simulation-canvas';
const localGroupIds = Object.keys(groupLabels);
function pinSources() {
  for (const [file, expected] of Object.entries(sourcePins)) {
    const actual = execFileSync('git', ['rev-parse', 'HEAD:' + file], { cwd: root, encoding: 'utf8' }).trim();
    assert.equal(actual, expected, 'unreviewed E08 audit dependency ' + file + ': ' + actual);
    report.sourcePins[file] = actual;
  }
  report.candidateSource = process.env.GITHUB_SHA ||
    execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
  assert.match(report.candidateSource, /^[a-f0-9]{40}$/i, 'exact full candidate source SHA is required');
}
function exportFixture() {
  fs.mkdirSync(path.dirname(htmlFile), { recursive: true });
  const result = spawnSync(process.execPath, [
    'apps/singlefile-exporter/export.mjs', '--model', modelId, '--preset', presetId, '--out', htmlFile
  ], { cwd: root, encoding: 'utf8', timeout: 240000, maxBuffer: 8 * 1024 * 1024 });
  assert.ok(!result.error && result.status === 0,
    'exact E08 disconnected single-file export failed: ' +
      String(result.stderr || result.stdout || result.error || 'unknown').slice(-2200));
  const bytes = fs.readFileSync(htmlFile);
  assert.ok(bytes.length > 0 && bytes.length <= 2500000, 'standalone fixture is present and within the existing raw HTML cap');
  report.fixture = { path: path.relative(root, htmlFile), bytes: bytes.length, sha256: sha256(bytes) };
}
async function waitForSurface(page, host) {
  await page.waitForFunction(({ id, preset }) => {
    const canvas = document.querySelector('[data-testid="' + id + '"]');
    if (!canvas) return false;
    let view, frame;
    try {
      view = JSON.parse(canvas.dataset.transformerView || 'null');
      frame = JSON.parse(canvas.dataset.transformerRendered || 'null');
    } catch { return false; }
    return !!view && !!frame && frame.mode === 'multi-tap-transformer' &&
      frame.t === 0 && Math.abs(view.width - canvas.clientWidth) <= 1 &&
      Math.abs(view.height - canvas.clientHeight) <= 1 &&
      frame.sourceU0 === preset.sourceU0 && frame.n1Ratio === preset.n1Ratio &&
      frame.n2Ratio === preset.n2Ratio && frame.n3Ratio === preset.n3Ratio &&
      frame.loadR2 === preset.loadR2 && frame.loadR3 === preset.loadR3 &&
      frame.primaryR0 === preset.primaryR0 && frame.parallelUsersCount === preset.parallelUsersCount &&
      frame.branch3Closed === preset.branch3Closed;
  }, { id: canvasId(host), preset: expectedStock }, { timeout: 20000 });
  await page.evaluate(async () => { for (let i = 0; i < 5; i++) await new Promise(requestAnimationFrame); });
}
async function readSurface(page, host) {
  return page.getByTestId(canvasId(host)).evaluate(canvas => ({
    canvas: {
      width: canvas.clientWidth,
      height: canvas.clientHeight,
      rect: (() => { const r = canvas.getBoundingClientRect(); return { left:r.left, top:r.top, right:r.right, bottom:r.bottom, width:r.width, height:r.height }; })()
    },
    frame: JSON.parse(canvas.dataset.transformerRendered || 'null'),
    view: JSON.parse(canvas.dataset.transformerView || 'null'),
    doc: { innerWidth: window.innerWidth, innerHeight: window.innerHeight,
      scrollWidth: document.documentElement.scrollWidth, scrollHeight: document.documentElement.scrollHeight }
  }));
}
async function capture(page, host, sizeKey, suffix) {
  const name = host + '-' + sizeKey + (suffix ? '-' + suffix : '') + '.png';
  const file = path.join(out, name);
  const bytes = await page.screenshot({ path: file, animations: 'disabled' });
  const record = { file: path.relative(root, file), bytes: bytes.length, sha256: sha256(bytes) };
  report.screenshots.push(record);
  return record;
}
async function openHost(browser, site, host) {
  const offline = host === 'offline';
  const context = await browser.newContext({
    viewport: { width: allSizes[0].width, height: allSizes[0].height },
    locale: 'zh-CN',
    offline,
    serviceWorkers: 'block',
    deviceScaleFactor: 1
  });
  const page = await context.newPage();
  page.setDefaultTimeout(16000);
  await page.addInitScript(() => {
    window.__pfE08OwnerEvents = [];
    for (const type of ['pointerdown', 'click', 'keydown']) {
      document.addEventListener(type, event => {
        const target = event.target instanceof Element ? event.target.closest('[data-testid]') : null;
        window.__pfE08OwnerEvents.push({
          type, trusted: event.isTrusted,
          testid: target ? target.getAttribute('data-testid') : null,
          key: event instanceof KeyboardEvent ? event.key : null
        });
      }, true);
    }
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
    await page.locator('[data-preset-id="' + presetId + '"]').click();
  } else {
    await page.goto(site.origin + '/PhysForge/?model=' + modelId, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(id => document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === id, modelId);
    await page.getByTestId('preset-select').selectOption(presetId);
  }
  await waitForSurface(page, host);
  return { host, page, context, offline };
}
function isPortrait(width, height) {
  return width < 900 && (height > width * 1.15 || (width <= 500 && height >= 0.8 * width));
}
function coilMidpoint(x, top, bottom, turns, sign, amplitude) {
  const n = Math.max(1, Math.round(turns));
  const sample = n * 8;
  return {
    x: x + sign * amplitude * Math.abs(Math.sin(Math.PI * sample / 16)),
    y: top - (top - bottom) * sample / (n * 16)
  };
}
function expectedAnchors(frame, view) {
  const portrait = isPortrait(view.width, view.height);
  if (portrait) {
    const s3y = frame.branch3Closed ? 3.25 : 3.45;
    return {
      'e08-primary-source': { x:-5.3, y:8.36 },
      'e08-primary-resistor': { x:-4.475, y:9.10 },
      'e08-primary-coil': coilMidpoint(-3.16, 9.10, 7.65, frame.n1Ratio, -1, 0.12),
      'e08-secondary2-coil': coilMidpoint(-2.45, 6.40, 4.82, frame.n2Ratio, 1, 0.12),
      'e08-secondary2-load': { x:-1.18, y:5.60 },
      'e08-secondary3-coil': coilMidpoint(-2.45, 3.25, 2.14, frame.n3Ratio, 1, 0.12),
      'e08-secondary3-switch': { x:-1.61, y:s3y },
      'e08-secondary3-load': { x:-1.18, y:2.755 }
    };
  }
  const switchY = frame.branch3Closed ? -0.22 : -0.02;
  return {
    'e08-primary-source': { x:-2.8, y:0.15 },
    'e08-primary-resistor': { x:-1.96, y:1.10 },
    'e08-primary-coil': coilMidpoint(-0.66, 1.10, -1.06, frame.n1Ratio, -1, 0.14),
    'e08-secondary2-coil': coilMidpoint(0.10, 1.10, 0.05, frame.n2Ratio, 1, 0.14),
    'e08-secondary2-load': { x:2.75, y:0.575 },
    'e08-secondary3-coil': coilMidpoint(0.10, -0.22, -1.12, frame.n3Ratio, 1, 0.14),
    'e08-secondary3-switch': { x:1.66, y:switchY },
    'e08-secondary3-load': { x:2.75, y:-0.63 }
  };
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
  const topLeft = worldToViewport({ x:b.minX, y:b.maxY }, view);
  const bottomRight = worldToViewport({ x:b.maxX, y:b.minY }, view);
  return { left:topLeft.x, top:topLeft.y, right:bottomRight.x, bottom:bottomRight.y };
}
function assertStock(frame, host) {
  for (const [key, value] of Object.entries(expectedStock)) assert.equal(frame[key], value, host + ' exact authored stock ' + key);
  assert.equal(frame.t, 0, host + ' no simulation advancement during presentation audit');
}
function assertFits(view, canvas, host, sizeKey) {
  assert.ok(view && Number.isFinite(view.scale) && view.scale > 0, host + ' finite fitted camera');
  assert.ok(Math.abs(view.width - canvas.width) <= 1 && Math.abs(view.height - canvas.height) <= 1,
    host + ' actual viewport tracks the canvas size');
  const b = projectedBounds(view), safe = view.safe || { left:0, top:0, right:view.width, bottom:view.height };
  const mx = view.safe ? 18 : 4, my = view.safe ? 12 : 4;
  assert.ok(b.left >= safe.left + mx - 1 && b.right <= safe.right - mx + 1 &&
    b.top >= safe.top + my - 1 && b.bottom <= safe.bottom - my + 1,
    host + ' exact model-owned scene bounds fit inside actual ' + (view.safe ? 'Stage safe rect' : 'file canvas') +
      ' at ' + sizeKey + ': ' + JSON.stringify({ bounds:b, safe, canvas, view }));
}
async function measureOwnerButtons(page, host, surface, size) {
  const anchors = expectedAnchors(surface.frame, surface.view);
  const measured = {};
  for (const [id, label] of Object.entries(groupLabels)) {
    const button = page.getByTestId('direct-scalar-' + id);
    assert.ok(await button.isVisible(), host + ' visible exact local apparatus control ' + id + ' at ' + size.key);
    const point = worldToViewport(anchors[id], surface.view);
    const m = await button.evaluate((element, projected) => {
      const r = element.getBoundingClientRect();
      const canvas = document.querySelector('[data-testid="' +
        (document.querySelector('[data-testid="sf-canvas"]') ? 'sf-canvas' : 'simulation-canvas') + '"]');
      const c = canvas.getBoundingClientRect();
      const centerX = (r.left + r.right) / 2, centerY = (r.top + r.bottom) / 2;
      const hit = document.elementFromPoint(centerX, centerY);
      return {
        text: element.textContent?.trim(),
        rect: { left:r.left, top:r.top, right:r.right, bottom:r.bottom, width:r.width, height:r.height },
        canvas: { left:c.left, top:c.top, right:c.right, bottom:c.bottom },
        anchorClient: { x:c.left + projected.x, y:c.top + projected.y },
        center: { x:centerX, y:centerY },
        owner: element.closest('[data-scalar-group]')?.getAttribute('data-scalar-group'),
        ownerHidden: element.closest('[data-scalar-group]')?.hidden,
        centerHit: hit === element || element.contains(hit),
        actualHit: { testid:hit?.getAttribute('data-testid') ?? null, tag:hit?.tagName ?? null },
        minHeight: getComputedStyle(element).minHeight,
        scrollWidth: element.scrollWidth,
        clientWidth: element.clientWidth,
        scrollHeight: element.scrollHeight,
        clientHeight: element.clientHeight
      };
    }, point);
    measured[id] = m;
    assert.equal(m.owner, id, host + ' local DOM owner identity ' + id);
    assert.equal(m.ownerHidden, false, host + ' active topology layer owns ' + id);
    assert.equal(m.text, label, host + ' readable authored object label ' + id);
    assert.ok(m.rect.left >= m.canvas.left - 1 && m.rect.top >= m.canvas.top - 1 &&
      m.rect.right <= m.canvas.right + 1 && m.rect.bottom <= m.canvas.bottom + 1,
      host + ' local chip stays within canvas ' + id + ': ' + JSON.stringify(m.rect));
    assert.ok(m.rect.height >= 30 && m.rect.width > 40 && m.rect.width <= 114,
      host + ' measured native owner button dimensions ' + id + ': ' + JSON.stringify(m.rect));
    assert.equal(m.centerHit, true, host + ' real button center has no occluding overlay: ' + id);
    assert.ok(m.scrollWidth <= m.clientWidth + 1 && m.scrollHeight <= m.clientHeight + 1,
      host + ' actual object label has no clipping: ' + id);
    assert.ok(Math.abs(m.center.x - m.anchorClient.x) <= 140 && Math.abs(m.center.y - m.anchorClient.y) <= 78,
      host + ' local owner chip remains attached to its model-authored world anchor ' + id +
      ': anchor=' + JSON.stringify(m.anchorClient) + ', chip=' + JSON.stringify(m.center));
  }
  const pairs = Object.keys(measured);
  for (let i = 0; i < pairs.length; i++) for (let j = i + 1; j < pairs.length; j++) {
    const a = measured[pairs[i]].rect, b = measured[pairs[j]].rect;
    const overlapW = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
    const overlapH = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
    assert.ok(overlapW * overlapH <= 0.5,
      host + ' no overlap between real owner controls ' + pairs[i] + ' and ' + pairs[j] + ' at ' + size.key);
  }
  return measured;
}
async function inspectActualNativeEditor(page, host, surface, size) {
  const button = page.getByTestId('direct-scalar-e08-secondary2-coil');
  await button.click();
  const input = page.getByTestId('direct-scalar-value-n2Ratio');
  await input.waitFor({ state: 'visible' });
  const contract = await input.evaluate(element => {
    const r = element.getBoundingClientRect();
    const panel = element.parentElement?.parentElement?.getBoundingClientRect();
    const label = element.parentElement?.querySelector('label')?.textContent?.trim() ?? '';
    return {
      type: element.type,
      value: element.value,
      min: Number(element.min),
      max: Number(element.max),
      step: Number(element.step),
      required: element.required,
      valid: element.checkValidity(),
      label,
      rect: { left:r.left, top:r.top, right:r.right, bottom:r.bottom, width:r.width, height:r.height },
      editor: panel ? { left:panel.left, top:panel.top, right:panel.right, bottom:panel.bottom, width:panel.width, height:panel.height } : null,
      hit: (() => { const hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2); return hit===element||element.contains(hit); })()
    };
  });
  assert.equal(contract.type, 'number', host + ' true native number input for object-local n₂ control');
  assert.equal(contract.value, '2', host + ' editor displays exact authored n₂ value without changing it');
  assert.equal(contract.min, 1);
  assert.equal(contract.max, 10);
  assert.equal(contract.step, 1);
  assert.equal(contract.required, true);
  assert.equal(contract.valid, true);
  assert.ok(contract.rect.width >= 90 && contract.rect.height >= 16 && contract.hit,
    host + ' object-local native editor is actually readable/hit-testable: ' + JSON.stringify(contract));
  const canvas = await page.getByTestId(canvasId(host)).boundingBox();
  assert.ok(contract.editor && contract.editor.left >= canvas.x - 1 && contract.editor.top >= canvas.y - 1 &&
    contract.editor.right <= canvas.x + canvas.width + 1 && contract.editor.bottom <= canvas.y + canvas.height + 1,
    host + ' object-local editor stays in the actual canvas area at ' + size.key + ': ' + JSON.stringify(contract.editor));
  const frameAfterOpen = await readSurface(page, host);
  assert.deepEqual(frameAfterOpen.frame, surface.frame, host + ' opening editor did not alter circuit parameters, readouts, or time');
  await input.press('Escape');
  await input.waitFor({ state: 'hidden' });
  return contract;
}
async function actualTopologyToggle(page, host) {
  if (host === 'offline') return page.getByTestId('sf-layer-topology');
  const panel = page.getByTestId('right-control-panel');
  const summary = panel.locator('summary').filter({ hasText:'更多参数与图层' }).first();
  if (!(await summary.evaluate(el => el.parentElement?.open === true))) await summary.click();
  return panel.locator('label').filter({ hasText:'实际场景拓扑' }).locator('input[type="checkbox"]').first();
}
async function ownerLayerGate(run, normalSurface) {
  const { host, page } = run;
  const layer = await actualTopologyToggle(page, host);
  assert.ok(await layer.isVisible(), host + ' actual authored topology owner toggle is visible');
  assert.equal(await layer.isChecked(), true, host + ' topology owner starts enabled in the exact classroom preset');
  const before = await readSurface(page, host);
  for (const [key, value] of Object.entries(expectedStock)) assert.equal(before.frame[key], value, host + ' pre-gate stock ' + key);
  assert.equal(before.frame.t, 0);
  await layer.uncheck();
  await page.waitForFunction(ids => ids.every(id => {
    const button = document.querySelector('[data-testid="direct-scalar-' + id + '"]');
    return !!button && button.closest('[data-scalar-group]')?.hidden === true;
  }), localGroupIds);
  for (const id of localGroupIds) assert.equal(await page.getByTestId('direct-scalar-' + id).isVisible(), false,
    host + ' hidden topology owner removes local chip ' + id);
  const hiddenInput = page.getByTestId('direct-scalar-value-n2Ratio');
  assert.equal(await hiddenInput.isVisible(), false, host + ' disabled topology owner cannot leave an editable local editor visible');
  const hidden = await readSurface(page, host);
  assert.deepEqual(hidden.frame, before.frame, host + ' hiding layer changed no physical parameters, readings, or time');
  await capture(page, host, sizes[0].key, 'topology-owner-off');
  await layer.check();
  await page.waitForFunction(ids => ids.every(id => {
    const button = document.querySelector('[data-testid="direct-scalar-' + id + '"]');
    return !!button && button.closest('[data-scalar-group]')?.hidden !== true;
  }), localGroupIds);
  const restored = await readSurface(page, host);
  assert.deepEqual(restored.frame, before.frame, host + ' restoring layer changed no physical parameters, readings, or time');
  for (const id of localGroupIds) assert.ok(await page.getByTestId('direct-scalar-' + id).isVisible(),
    host + ' actual owner restore exposes ' + id);
  return {
    layer: 'topology',
    allEightHiddenOnActualDisable: true,
    allEightRestored: true,
    physicalFrameAndTimeUnchanged: true,
    screenshots: report.screenshots.filter(row => row.file.includes(host + '-' + sizes[0].key + '-topology-owner-off'))
  };
}
async function auditOneViewport(run, size) {
  const { host, page } = run;
  await page.setViewportSize({ width:size.width, height:size.height });
  await waitForSurface(page, host);
  const entry = { viewport:size, status:'RUNNING', drawerState:null };
  if (size.key === 'compact-390x844') {
    if (host === 'offline') {
      const toggle = page.getByTestId('sf-toggle-parameters');
      if ((await toggle.getAttribute('aria-expanded')) === 'true') await toggle.click();
      assert.equal(await toggle.getAttribute('aria-expanded'), 'false',
        'actual offline parameter/preset drawer is closed before compact model owner audit');
      entry.drawerState = 'closed through the actual file-host toggle';
    } else {
      const close = page.getByTestId('btn-close-parameter-panel');
      if (await close.isVisible().catch(() => false)) await close.click();
      await close.waitFor({ state:'hidden' });
      entry.drawerState = 'actual Web inspector hidden before compact Stage owner measurement';
    }
    await waitForSurface(page, host);
  }
  const surface = await readSurface(page, host);
  assertStock(surface.frame, host);
  assertFits(surface.view, surface.canvas, host, size.key);
  entry.beforeAssertions = await capture(page, host, size.key, 'painted-before-assertions');
  entry.model = {
    actualCanvas: surface.canvas,
    document: surface.doc,
    view: surface.view,
    rendered: surface.frame
  };
  entry.controls = await measureOwnerButtons(page, host, surface, size);
  entry.nativeEditor = await inspectActualNativeEditor(page, host, surface, size);
  const after = await readSurface(page, host);
  assert.deepEqual(after.frame, surface.frame, host + ' native-editor inspect made no change to circuit state');
  assert.equal(after.frame.t, 0);
  const events = await page.evaluate(() => window.__pfE08OwnerEvents);
  assert.ok(events.some(e => e.type === 'click' && e.trusted &&
    e.testid === 'direct-scalar-e08-secondary2-coil'),
    host + ' object-local editor opened through a real trusted control event');
  entry.trustedObjectLocalClick = events.filter(e => e.type === 'click' && e.trusted &&
    e.testid === 'direct-scalar-e08-secondary2-coil');
  entry.status = 'PASS_SCOPED_PRESENTATION_OWNER';
  return entry;
}
async function auditHost(browser, site, host) {
  const hostResult = { status:'RUNNING', viewports:{}, ownerGate:null, errors:[] };
  report.hosts[host] = hostResult;
  let run;
  try {
    run = await openHost(browser, site, host);
    for (const [key, value] of Object.entries(expectedStock)) {
      const base = await readSurface(run.page, host);
      assert.equal(base.frame[key], value, host + ' exact untouched authored stock ' + key);
    }
    assert.equal((await readSurface(run.page, host)).frame.t, 0, host + ' begins without playback');
    for (const size of sizes) {
      const entry = { viewport:size, status:'RUNNING' };
      hostResult.viewports[size.key] = entry;
      try {
        const result = await auditOneViewport(run, size);
        Object.assign(entry, result);
      } catch (error) {
        entry.status = 'HOLD';
        entry.error = String(error?.stack || error);
        hostResult.errors.push(size.key + ': ' + String(error?.message || error));
        report.failures.push({ host, scope:size.key, error:String(error?.message || error) });
      }
      if (!compactOnly && size.key === allSizes[0].key) {
        try {
          hostResult.ownerGate = { status:'RUNNING', ...await ownerLayerGate(run, await readSurface(run.page, host)) };
          hostResult.ownerGate.status = 'PASS_SCOPED_TOPOLOGY_OWNER';
        } catch (error) {
          hostResult.ownerGate = { status:'HOLD', error:String(error?.stack || error) };
          hostResult.errors.push('topology owner gate: ' + String(error?.message || error));
          report.failures.push({ host, scope:'topology-owner-hide-restore', error:String(error?.message || error) });
        }
      }
    }
    hostResult.status = hostResult.errors.length === 0 &&
      Object.keys(hostResult.viewports).length === sizes.length ? 'PASS_SCOPED_PRESENTATION_OWNER' : 'HOLD';
  } catch (error) {
    hostResult.status = 'HOLD';
    hostResult.errors.push('host startup: ' + String(error?.stack || error));
    report.failures.push({ host, scope:'startup', error:String(error?.message || error) });
  } finally {
    if (run?.context) await run.context.close();
  }
}
async function main() {
  fs.mkdirSync(out, { recursive:true });
  pinSources();
  exportFixture();
  const site = await startDistServer();
  let browser;
  try {
    browser = await launchBrowser();
    await auditHost(browser, site, 'web');
    await auditHost(browser, site, 'offline');
  } finally {
    if (browser) await browser.close();
    if (site?.server) await new Promise(resolve => site.server.close(resolve));
  }
  if (report.pageErrors.length) report.failures.push({ scope:'page-errors', items:report.pageErrors });
  if (report.consoleErrors.length) report.failures.push({ scope:'console-errors', items:report.consoleErrors });
  if (report.externalRequests.length) report.failures.push({ scope:'external-requests', items:report.externalRequests });
  if (report.failedResponses.length) report.failures.push({ scope:'failed-responses', items:report.failedResponses });
  const complete = Object.values(report.hosts).length === 2 &&
    Object.values(report.hosts).every(h => h.status === 'PASS_SCOPED_PRESENTATION_OWNER' &&
      (compactOnly || h.ownerGate?.status === 'PASS_SCOPED_TOPOLOGY_OWNER'));
  report.status = complete && report.failures.length === 0 ? 'PASS_SCOPED_PRESENTATION_OWNER' : 'HOLD';
  report.completedAt = new Date().toISOString();
  fs.writeFileSync(path.join(out, 'summary-e08-responsive-owner.json'), JSON.stringify(report, null, 2));
  process.stdout.write(JSON.stringify(report, null, 2) + '\n');
  if (report.status !== 'PASS_SCOPED_PRESENTATION_OWNER') process.exitCode = 1;
}
main().catch(error => {
  report.status = 'HOLD';
  report.failures.push({ scope:'fatal', error:String(error?.stack || error) });
  fs.mkdirSync(out, { recursive:true });
  fs.writeFileSync(path.join(out, 'summary-e08-responsive-owner.json'), JSON.stringify(report, null, 2));
  process.stderr.write(JSON.stringify(report, null, 2) + '\n');
  process.exitCode = 1;
});
