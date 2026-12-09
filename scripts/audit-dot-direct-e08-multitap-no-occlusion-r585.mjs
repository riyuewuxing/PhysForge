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
const baseCommit = '8d04683d838e7a89cae777d403f14bfd81ad9289'; // canonical R566
const out = path.join(root, 'artifacts/dot-direct-e08-multitap-no-occlusion-r585');
const htmlFile = path.join(out, 'singlefile', 'e08-primary-resistor-parallel-users.html');
const canvasId = host => host === 'offline' ? 'sf-canvas' : 'simulation-canvas';
const sizes = [{ key: 'compact-390x844', width: 390, height: 844 }];
const declaredStocks = [
  {
    id: 'primary-resistor-parallel-users',
    params: {
      mode: 'multi-tap-transformer',
      sourceU0: 220,
      primaryR0: 10,
      n1Ratio: 2,
      n2Ratio: 1,
      n3Ratio: 1,
      loadR2: 50,
      loadR3: 40,
      branch3Closed: true,
      baselineParallelUsers: 1,
      parallelUsersCount: 2
    },
    inspectGroup: 'e08-secondary2-load',
    inspectFields: {
      parallelUsersCount: {
        type: 'number',
        value: '2',
        min: 0,
        max: 6,
        step: 1,
        label: '当前并联用户数 (户)'
      },
      loadR2: {
        type: 'number',
        value: '50',
        min: 10,
        max: 100,
        step: 5,
        label: '单用户电阻 R₂ (Ω)'
      }
    }
  },
  {
    id: 'multi-tap-open-load',
    params: {
      mode: 'multi-tap-transformer',
      sourceU0: 220,
      primaryR0: 10,
      n1Ratio: 2,
      n2Ratio: 1,
      n3Ratio: 1,
      parallelUsersCount: 0,
      branch3Closed: false
    },
    inspectGroup: 'e08-secondary3-switch',
    inspectFields: {
      branch3Closed: {
        type: 'checkbox',
        checked: false,
        label: '闭合第 2 副路开关'
      }
    }
  }
];
const stocks = [...declaredStocks, {
  id:'multi-tap-dual-secondary',
  params:{mode:'multi-tap-transformer',sourceU0:220,primaryR0:0,n1Ratio:4,n2Ratio:2,n3Ratio:1,loadR2:55,loadR3:27.5,parallelUsersCount:1,baselineParallelUsers:1,branch3Closed:true},
  inspectGroup:'e08-secondary3-switch',
  inspectFields:{branch3Closed:{type:'checkbox',checked:true,label:'闭合第 2 副路开关'}}
}];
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
  'simulations/em-transformer-grid/engine.test.ts': 'db0a7f664f9d766f4620f016bddc82536db639d8',
  'simulations/em-transformer-grid/plugin.ts': 'b064e4598cbc1b538e8e5b988d3032a18031bcfb',
  'simulations/em-transformer-grid/engine.ts': 'bbc7a082c64e241e9f6af63e47b51323abbf34ff',
  'simulations/em-transformer-grid/presets.ts': '757c491ad6af99a9d036cd39951ed88ebc363ba8',
  'simulations/em-transformer-grid/directScalarGroups.test.ts': 'c21e8a0596bfc5044a0c71f7294a6dbdaecea1bf',
  'apps/web/src/components/SimulationStage.tsx': '43c34a5b73562a10deafb287bf4f6117ae073691',
  'apps/web/src/components/DirectScalarControls.tsx': 'b40263d01934b2bb817f322bb8284c83c569ff0f',
  'apps/web/src/components/RightControlPanel.tsx': 'c5e93d85ab46b2ac8a8898e209e775639122d23e',
  'apps/web/src/index.css': 'a50d601152c5f906aef2a2725f907eb4f9eb9ac1',
  'apps/singlefile-exporter/src/SingleFileApp.tsx': '77b153b8dd84af460af783a91ccbc023b0ebc46a',
  'apps/singlefile-exporter/export.mjs': '0e8099e5bec793ccf75c72a2d57f983a6eec17bc',
  'packages/sim-sdk/src/visualKit.ts': 'fd2964fd757e77b2473f167a4df79a81a3540832',
  'scripts/visual-audit.mjs': 'd16be8bfe52288d66dd30804c570b8ebee7d2c45',
  'scripts/audit-dot-direct-e08-responsive-owner-r552.mjs': '7840fd1030e2422e9d24fd66b234ad41ba76a75b',
  'docs/final-parallel/direct-manipulation-dot/PRESET_DIRECT_PROGRESS.tsv': 'a120837aa2d2b831a53fd404ce759588c4e16727',
  'docs/final-parallel/direct-manipulation-dot/R541_E08_THREE_PAIRED_AND_NATIVE_GRID_RETRY.md': '211595ce5d902b2380677f5d53069286a985ac44',
  'docs/final-parallel/direct-manipulation-dot/R556_E06_WHOLE_E08_COMPACT_LOCAL_LANES.md': '2a70f0a338a4a7496915b4e3a3fd1cba175368a3',
  'docs/final-parallel/direct-manipulation-dot/R559_E08_COMPACT_EXPANDED_EDITOR_AND_LEDGER_AUDIT.md': '641cbc6b85b54cffc557088e13e095263d630ade'
};
const groups = [
  { id: 'e08-primary-source', label: groupLabels['e08-primary-source'] },
  { id: 'e08-primary-resistor', label: groupLabels['e08-primary-resistor'] },
  { id: 'e08-primary-coil', label: groupLabels['e08-primary-coil'] },
  { id: 'e08-secondary2-coil', label: groupLabels['e08-secondary2-coil'] },
  { id: 'e08-secondary2-load', label: groupLabels['e08-secondary2-load'] },
  { id: 'e08-secondary3-coil', label: groupLabels['e08-secondary3-coil'] },
  { id: 'e08-secondary3-switch', label: groupLabels['e08-secondary3-switch'] },
  { id: 'e08-secondary3-load', label: groupLabels['e08-secondary3-load'] }
];
const report = {
  task: 'E08 actual compact buttons and expanded editors clear of the science diagram: responsive local-owner presentation only.',
  status: 'RUNNING',
  baseCommit,
  candidateSource: null,
  createdAt: new Date().toISOString(),
  scope: {
    hosts: ['Web', 'disconnected file://'],
    presetIds: stocks.map(stock => stock.id),
    viewports: sizes,
    applicableOwnerGroups: Object.entries(groupLabels).map(([id, label]) => ({ id, label, requiredLayer: 'topology' })),
    checks: [
      'select exact authored stock with the real Web or file-origin preset control and retain t=0',
      'verify all eight actual topology owner chips are visible, readable, hit-testable, non-overlapping and associated with their pinned model-source or compact packed anchors',
      'open only the contextual native local control for each target stock, read exact fields/range/validity without changing or submitting any value, and dismiss via trusted Escape',
      'project the source-authored model bounds into the actual Stage safe rectangle or standalone canvas at the exact compact CSS viewport',
      'record real screenshots and measured DOM/frame/view values for all six host-stock compact rows'
    ],
    evidenceReconciliation: [
      'R554 actual responsive E08 owner run 48200212137 tested only the stock multi-tap-dual-secondary; its pinned source script says so explicitly.',
      'R556/R559 compact owner retests and expanded-editor issue are likewise the eight owner groups on the already-tested dual-secondary stock; they do not establish these two distinct authored stocks.',
      'R541 and the R566 per-preset ledger prove paired physical/native scopes for multi-tap-open-load; the R566 ledger also records primary-resistor-parallel-users as paired. Those results are reused, not replayed, but neither is a four-viewport responsive-owner matrix.'
    ],
    noPhysicsReplay: 'No scalar is submitted, no checkbox is toggled, no simulation time advances, and no physical outputs/equations are recomputed.',
    exclusions: 'No hardware, actual transformer, electrical construction, grid operation, shared UI/product edits, workflows, ledger edits, Actions, or camera/gesture claims.',
    overallE08Acceptance: 'OPEN; this is only the missing responsive presentation evidence for this one stock. The open-load model already passed both hosts in R572.'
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
    assert.equal(actual, expected, 'unreviewed E08 responsive dependency ' + file + ': ' + actual);
    report.sourcePins[file] = actual;
  }
  report.candidateSource = process.env.GITHUB_SHA ||
    execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
  assert.match(report.candidateSource, /^[a-f0-9]{40}$/i, 'exact candidate SHA is required');
}

function exportFixture() {
  fs.mkdirSync(path.dirname(htmlFile), { recursive: true });
  const result = spawnSync(process.execPath, [
    'apps/singlefile-exporter/export.mjs',
    '--model', modelId,
    '--preset', stocks[0].id,
    '--out', htmlFile
  ], { cwd: root, encoding: 'utf8', timeout: 240000, maxBuffer: 8 * 1024 * 1024 });
  assert.ok(!result.error && result.status === 0,
    'exact E08 file-origin fixture export failed: ' +
      String(result.stderr || result.stdout || result.error || 'unknown').slice(-2200));
  const bytes = fs.readFileSync(htmlFile);
  assert.ok(bytes.length > 0 && bytes.length <= 2500000, 'standalone fixture is within the existing raw HTML size cap');
  report.fixture = {
    path: path.relative(root, htmlFile),
    bytes: bytes.length,
    sha256: sha256(bytes)
  };
}

async function waitForSurface(page, host, stock) {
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
      Object.entries(params).every(([key, value]) => frame[key] === value);
  }, { id: canvasId(host), params: stock.params }, { timeout: 25000 });
  await page.evaluate(async () => { for (let i = 0; i < 5; i++) await new Promise(requestAnimationFrame); });
}

async function readSurface(page, host) {
  return page.getByTestId(canvasId(host)).evaluate(canvas => ({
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
    document: { innerWidth: window.innerWidth, innerHeight: window.innerHeight,
      scrollWidth: document.documentElement.scrollWidth, scrollHeight: document.documentElement.scrollHeight }
  }));
}

async function capture(page, host, stock, size, suffix) {
  const name = host + '-' + stock.id + '-' + size.key + (suffix ? '-' + suffix : '') + '.png';
  const file = path.join(out, name);
  const bytes = await page.screenshot({ path: file, animations: 'disabled' });
  return { file: path.relative(root, file), bytes: bytes.length, sha256: sha256(bytes) };
}

async function openHost(browser, site, host, stock) {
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
    for (const type of ['pointerdown', 'click', 'keydown']) {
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
    const choice = page.locator('[data-preset-id="' + stock.id + '"]');
    assert.equal(await choice.count(), 1, 'exact actual file-origin preset selector exists: ' + stock.id);
    await choice.click();
  } else {
    await page.goto(site.origin + '/PhysForge/?model=' + modelId, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(id =>
      document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === id, modelId);
    await page.getByTestId('preset-select').selectOption(stock.id);
  }
  await waitForSurface(page, host, stock);
  return { host, page, context, offline, stock };
}

function isPortrait(width, height) {
  return width < 900 &&
    (height > width * 1.15 || (width <= 500 && height >= 0.8 * width));
}

function coilMidpoint(x, top, bottom, turns, sign, amplitude) {
  const n = Math.max(1, Math.round(turns));
  const sample = n * 8;
  return {
    x: x + sign * amplitude * Math.abs(Math.sin(Math.PI * sample / 16)),
    y: top - (top - bottom) * sample / (n * 16)
  };
}

function authoredAnchors(frame, view) {
  const portrait = isPortrait(view.width, view.height);
  if (portrait) {
    return [
      { x: -5.3, y: 8.36 },
      { x: -4.475, y: 9.10 },
      coilMidpoint(-3.16, 9.10, 7.65, frame.n1Ratio, -1, 0.12),
      coilMidpoint(-2.45, 6.40, 4.82, frame.n2Ratio, 1, 0.12),
      { x: -1.18, y: 5.60 },
      coilMidpoint(-2.45, 3.25, 2.14, frame.n3Ratio, 1, 0.12),
      { x: -1.61, y: frame.branch3Closed ? 3.25 : 3.45 },
      { x: -1.18, y: 2.755 }
    ];
  }
  return [
    { x: -2.8, y: 0.15 },
    { x: -1.96, y: 1.10 },
    coilMidpoint(-0.66, 1.10, -1.06, frame.n1Ratio, -1, 0.14),
    coilMidpoint(0.10, 1.10, 0.05, frame.n2Ratio, 1, 0.14),
    { x: 2.75, y: 0.575 },
    coilMidpoint(0.10, -0.22, -1.12, frame.n3Ratio, 1, 0.14),
    { x: 1.66, y: frame.branch3Closed ? -0.22 : -0.02 },
    { x: 2.75, y: -0.63 }
  ];
}

function worldToViewport(point, view) {
  const ppm = Math.max(1e-6, Math.min(view.width, view.height) * 0.24 * view.scale);
  return {
    x: view.width * 0.45 + view.offsetX + point.x * ppm,
    y: view.height * 0.5 + view.offsetY - point.y * ppm
  };
}

function ownerAnchorScreens(frame, view) {
  const authored = authoredAnchors(frame, view);
  const compactPacked = isPortrait(view.width, view.height) &&
    view.width <= 500 && view.height >= 270 &&
    Number.isFinite(view.scale) && Number.isFinite(view.offsetX) &&
    Number.isFinite(view.offsetY) && view.scale > 0;
  if (!compactPacked) return authored.map(point => worldToViewport(point, view));
  const bounds=projectedBounds(view);
  const upper=Math.min(view.height-8,bounds.top-10), lower=Math.max(32,bounds.bottom+10);
  const shelf=upper-32>=146?{top:upper-146,bottom:upper}:
    view.height-82-lower>=146?{top:lower,bottom:lower+146}:null;
  assert.ok(shelf,'scope requires a real free compact scene lane');
  const columns=[12,Math.max(141,Math.round(view.width*.48)-12)];
  return authored.map((_point,i)=>({x:columns[i%2],y:shelf.top+16+36*Math.floor(i/2)}));
}

function projectedBounds(view) {
  const b = view.bounds;
  const topLeft = worldToViewport({ x: b.minX, y: b.maxY }, view);
  const bottomRight = worldToViewport({ x: b.maxX, y: b.minY }, view);
  return { left: topLeft.x, top: topLeft.y, right: bottomRight.x, bottom: bottomRight.y };
}

function assertStock(frame, stock, host) {
  for (const [key, value] of Object.entries(stock.params)) {
    assert.equal(frame[key], value, host + ' exact unchanged authored stock ' + stock.id + ' ' + key);
  }
  assert.equal(frame.t, 0, host + ' remains at t=0 without replay');
}

function assertModelFits(view, canvas, host, stock, size) {
  assert.ok(view && Number.isFinite(view.scale) && view.scale > 0, host + ' finite model fit');
  assert.ok(view.bounds && ['minX', 'maxX', 'minY', 'maxY'].every(key => Number.isFinite(view.bounds[key])),
    host + ' model-authored visible bounds exist');
  assert.ok(Math.abs(view.width - canvas.width) <= 1 && Math.abs(view.height - canvas.height) <= 1,
    host + ' camera dimensions follow actual canvas dimensions');
  const bounds = projectedBounds(view);
  const safe = view.safe || { left: 0, top: 0, right: view.width, bottom: view.height };
  const mx = view.safe ? 18 : 4;
  const my = view.safe ? 12 : 4;
  assert.ok(bounds.left >= safe.left + mx - 1 && bounds.right <= safe.right - mx + 1 &&
    bounds.top >= safe.top + my - 1 && bounds.bottom <= safe.bottom - my + 1,
    host + ' full model-owned bounds fit the actual ' + (view.safe ? 'Stage safe rectangle' : 'file canvas') +
      ' at ' + size.key + ' for ' + stock.id + ': ' + JSON.stringify({ bounds, safe, canvas, view }));
  return { bounds, safe };
}

async function measureOwners(page, host, surface, stock, size) {
  const expectedScreens = ownerAnchorScreens(surface.frame, surface.view);
  const measured = {};
  for (let i = 0; i < groups.length; i++) {
    const group = groups[i];
    const button = page.getByTestId('direct-scalar-' + group.id);
    assert.equal(await button.count(), 1, host + ' unique real local owner DOM node ' + group.id);
    assert.ok(await button.isVisible(), host + ' visible owner control ' + group.id + ' at ' + size.key);
    const location = expectedScreens[i];
    const measurement = await button.evaluate((element, anchor) => {
      const r = element.getBoundingClientRect();
      const canvas = document.querySelector('[data-testid="' +
        (document.querySelector('[data-testid="sf-canvas"]') ? 'sf-canvas' : 'simulation-canvas') + '"]');
      const cr = canvas.getBoundingClientRect();
      const cx = (r.left + r.right) / 2, cy = (r.top + r.bottom) / 2;
      const hit = document.elementFromPoint(cx, cy);
      const wrapper = element.closest('[data-scalar-group]');
      return {
        label: element.textContent?.trim(),
        rect: { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height },
        canvas: { left: cr.left, top: cr.top, right: cr.right, bottom: cr.bottom },
        expectedAnchor: { x: cr.left + anchor.x, y: cr.top + anchor.y },
        center: { x: cx, y: cy },
        ownerId: wrapper?.getAttribute('data-scalar-group') || null,
        ownerHidden: wrapper?.hidden,
        centerHit: hit === element || element.contains(hit),
        actualHitTestId: hit?.getAttribute('data-testid') || null,
        scrollWidth: element.scrollWidth,
        clientWidth: element.clientWidth,
        scrollHeight: element.scrollHeight,
        clientHeight: element.clientHeight
      };
    }, location);
    assert.equal(measurement.ownerId, group.id, host + ' exact owner group identity ' + group.id);
    assert.equal(measurement.ownerHidden, false, host + ' topology owner enabled ' + group.id);
    assert.equal(measurement.label, group.label, host + ' actual authored label ' + group.id);
    assert.ok(measurement.rect.left >= measurement.canvas.left - 1 &&
      measurement.rect.top >= measurement.canvas.top - 1 &&
      measurement.rect.right <= measurement.canvas.right + 1 &&
      measurement.rect.bottom <= measurement.canvas.bottom + 1,
      host + ' owner button is inside canvas ' + group.id + ': ' + JSON.stringify(measurement.rect));
    assert.ok(measurement.rect.width > 40 && measurement.rect.width <= 114 && measurement.rect.height >= 30,
      host + ' actual button geometry is readable/touchable ' + group.id + ': ' + JSON.stringify(measurement.rect));
    assert.equal(measurement.centerHit, true, host + ' center hit test reaches its actual control ' + group.id);
    assert.ok(measurement.scrollWidth <= measurement.clientWidth + 1 &&
      measurement.scrollHeight <= measurement.clientHeight + 1,
      host + ' label is not clipped ' + group.id);
    assert.ok(Math.abs(measurement.center.x - measurement.expectedAnchor.x) <= 140 &&
      Math.abs(measurement.center.y - measurement.expectedAnchor.y) <= 78,
      host + ' control remains close to the exact object/packed owner anchor ' + group.id +
        ': ' + JSON.stringify({ anchor: measurement.expectedAnchor, center: measurement.center }));
    measured[group.id] = measurement;
  }
  const visible = await page.locator('[data-scalar-group]').evaluateAll(elements =>
    elements.filter(element => !element.hidden).map(element => element.getAttribute('data-scalar-group')).sort());
  assert.deepEqual(visible, groups.map(group => group.id).sort(),
    host + ' multi-tap mode exposes the exact eight groups and no irrelevant grid groups');
  for (let i = 0; i < groups.length; i++) {
    for (let j = i + 1; j < groups.length; j++) {
      const a = measured[groups[i].id].rect, b = measured[groups[j].id].rect;
      const overlapW = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
      const overlapH = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
      assert.ok(overlapW * overlapH <= 0.5,
        host + ' real owner chips do not overlap: ' + groups[i].id + ' / ' + groups[j].id + ' at ' + size.key);
    }
  }
  return measured;
}

async function inspectContextualEditor(page, host, surface, stock, size) {
  const group = groups.find(item => item.id === stock.inspectGroup);
  assert.ok(group, 'contextual owner group is part of the actual E08 multi-tap mode');
  const button = page.getByTestId('direct-scalar-' + stock.inspectGroup);
  await button.click();
  const observed = {};
  for (const [key, expected] of Object.entries(stock.inspectFields)) {
    const input = page.getByTestId('direct-scalar-value-' + key);
    await input.waitFor({ state: 'visible' });
    const state = await input.evaluate(element => {
      const r = element.getBoundingClientRect();
      const panel = element.parentElement?.parentElement?.getBoundingClientRect();
      const label = Array.from(element.labels || []).map(item => item.textContent?.trim() || '').join(' ').trim();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return {
        type: element.type,
        value: element.value,
        checked: element.type === 'checkbox' ? element.checked : undefined,
        min: element.type === 'number' ? Number(element.min) : undefined,
        max: element.type === 'number' ? Number(element.max) : undefined,
        step: element.type === 'number' ? Number(element.step) : undefined,
        required: element.type === 'number' ? element.required : undefined,
        valid: element.type === 'number' ? element.checkValidity() : undefined,
        label,
        rect: { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height },
        panel: panel ? { left: panel.left, top: panel.top, right: panel.right, bottom: panel.bottom } : null,
        centerHit: hit === element || element.contains(hit)
      };
    });
    assert.equal(state.type, expected.type, host + ' exact actual native input kind ' + key);
    assert.equal(state.label, expected.label, host + ' actual form label ' + key);
    if (expected.type === 'number') {
      assert.equal(state.value, expected.value, host + ' untouched exact local number value ' + key);
      assert.equal(state.min, expected.min);
      assert.equal(state.max, expected.max);
      assert.equal(state.step, expected.step);
      assert.equal(state.required, true);
      assert.equal(state.valid, true);
    } else {
      assert.equal(state.checked, expected.checked, host + ' actual topology checkbox state remains unchanged');
    }
    assert.ok(state.rect.width >= 16 && state.rect.height >= 16 && state.centerHit,
      host + ' editor input center is reachable in this real responsive owner layout: ' + JSON.stringify(state));
    assert.ok(state.rect.left >= surface.canvas.rect.left - 1 &&
      state.rect.top >= surface.canvas.rect.top - 1 &&
      state.rect.right <= surface.canvas.rect.right + 1 &&
      state.rect.bottom <= surface.canvas.rect.bottom + 1,
      host + ' editor remains within the actual canvas at ' + size.key + ': ' + JSON.stringify(state.rect));
    observed[key] = state;
  }
  const current = await readSurface(page, host);
  assert.deepEqual(current.frame, surface.frame, host + ' read-only editor did not change params, measurements, or time');
  assert.deepEqual(current.view, surface.view, host + ' opening the editor did not move the camera');
  const trusted = await page.evaluate(id => window.__pfE08OwnerEvents.some(event =>
    event.type === 'click' && event.trusted && event.testid === 'direct-scalar-' + id), stock.inspectGroup);
  assert.equal(trusted, true, host + ' owner editor was opened with a real trusted pointer/click');
  const editorScreenshot = await capture(page, host, stock, size, 'editor-' + stock.inspectGroup);
  const firstKey = Object.keys(stock.inspectFields)[0];
  await page.getByTestId('direct-scalar-value-' + firstKey).press('Escape');
  await page.getByTestId('direct-scalar-value-' + firstKey).waitFor({ state: 'hidden' });
  const afterDismiss = await readSurface(page, host);
  assert.deepEqual(afterDismiss.frame, surface.frame, host + ' Escape dismissal did not alter stock or time');
  return { owner: stock.inspectGroup, fields: observed, trustedOwnerClick: true, editorScreenshot };
}

async function prepareViewport(run, size) {
  const { host, page, stock } = run;
  await page.setViewportSize({ width: size.width, height: size.height });
  await waitForSurface(page, host, stock);
  let drawerState = 'unchanged from actual initial layout';
  if (size.key === 'compact-390x844') {
    if (host === 'offline') {
      const toggle = page.getByTestId('sf-toggle-parameters');
      if ((await toggle.getAttribute('aria-expanded')) === 'true') await toggle.click();
      assert.equal(await toggle.getAttribute('aria-expanded'), 'false',
        'actual file-origin parameter drawer closed using its real toggle');
      drawerState = 'real file parameter drawer closed before owner measuring';
    } else {
      const close = page.getByTestId('btn-close-parameter-panel');
      if (await close.isVisible().catch(() => false)) await close.click();
      await close.waitFor({ state: 'hidden' });
      drawerState = 'real Web inspector closed before owner measuring';
    }
    await waitForSurface(page, host, stock);
  }
  return drawerState;
}

async function auditRow(run, size) {
  const { host, page, stock } = run;
  const drawerState = await prepareViewport(run, size);
  const surface = await readSurface(page, host);
  assertStock(surface.frame, stock, host);
  const fit = assertModelFits(surface.view, surface.canvas, host, stock, size);
  const owners = await measureOwners(page, host, surface, stock, size);
  const editor = await inspectContextualEditor(page, host, surface, stock, size);
  const local=projectedBounds(surface.view), cr=surface.canvas.rect;
  const diagram={left:cr.left+local.left,top:cr.top+local.top,right:cr.left+local.right,bottom:cr.top+local.bottom};
  const clear=rect=>rect.right<=diagram.left||rect.left>=diagram.right||rect.bottom<=diagram.top-7||rect.top>=diagram.bottom+7;
  for(const chip of Object.values(owners))assert.ok(clear(chip.rect),host+' actual owner button covers science diagram '+chip.ownerId+' '+JSON.stringify({button:chip.rect,diagram}));
  for(const field of Object.values(editor.fields))assert.ok(field.panel&&clear(field.panel),host+' actual editor panel covers science diagram '+JSON.stringify({editor:field.panel,diagram}));
  const after = await readSurface(page, host);
  assert.deepEqual(after.frame, surface.frame, host + ' no parameter/input/time edits occurred');
  assert.deepEqual(after.view, surface.view, host + ' no camera changes occurred');
  const screenshot = await capture(page, host, stock, size);
  return {
    status: 'PASS_SCOPED_MULTI_TAP_PRESENTATION_OWNER',
    viewport: size,
    drawerState,
    canvas: surface.canvas,
    document: surface.document,
    modelBounds: { source: surface.view.bounds, projected: fit.bounds, safe: fit.safe },
    view: surface.view,
    frameIdentity: {
      mode: surface.frame.mode,
      t: surface.frame.t,
      sourceU0: surface.frame.sourceU0,
      primaryR0: surface.frame.primaryR0,
      n1Ratio: surface.frame.n1Ratio,
      n2Ratio: surface.frame.n2Ratio,
      n3Ratio: surface.frame.n3Ratio,
      baselineParallelUsers: surface.frame.baselineParallelUsers,
      parallelUsersCount: surface.frame.parallelUsersCount,
      branch3Closed: surface.frame.branch3Closed
    },
    ownerChips: owners,
    contextualReadOnlyEditor: editor,
    screenshot
  };
}

async function auditHostStock(browser, site, host, stock) {
  const result = { status: 'RUNNING', stockId: stock.id, viewports: {}, errors: [] };
  let run;
  try {
    run = await openHost(browser, site, host, stock);
    const initial = await readSurface(run.page, host);
    assertStock(initial.frame, stock, host);
    for (const size of sizes) {
      try {
        result.viewports[size.key] = await auditRow(run, size);
      } catch (error) {
        result.viewports[size.key] = { status: 'HOLD', error: String(error?.stack || error) };
        result.errors.push(size.key + ': ' + String(error?.message || error));
      }
    }
    result.status = result.errors.length === 0 && Object.keys(result.viewports).length === sizes.length
      ? 'PASS_SCOPED_MULTI_TAP_PRESENTATION_OWNER'
      : 'HOLD';
  } catch (error) {
    result.status = 'HOLD';
    result.errors.push('host/stock startup: ' + String(error?.stack || error));
  } finally {
    if (run?.context) await run.context.close();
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
      report.hosts[host] = { status: 'RUNNING', stocks: {} };
      for (const stock of stocks) {
        const row = await auditHostStock(browser, site, host, stock);
        report.hosts[host].stocks[stock.id] = row;
        if (row.status !== 'PASS_SCOPED_MULTI_TAP_PRESENTATION_OWNER') report.hosts[host].status = 'HOLD';
      }
      if (report.hosts[host].status !== 'HOLD') report.hosts[host].status = 'PASS_SCOPED_MULTI_TAP_PRESENTATION_OWNER';
    }
  } finally {
    if (browser) await browser.close();
    if (site?.server) await new Promise(resolve => site.server.close(resolve));
  }
  if (report.pageErrors.length) report.failures.push({ scope: 'page-errors', items: report.pageErrors });
  if (report.consoleErrors.length) report.failures.push({ scope: 'console-errors', items: report.consoleErrors });
  if (report.externalRequests.length) report.failures.push({ scope: 'external-requests', items: report.externalRequests });
  if (report.failedResponses.length) report.failures.push({ scope: 'failed-responses', items: report.failedResponses });
  const complete = Object.keys(report.hosts).length === 2 &&
    Object.values(report.hosts).every(host => host.status === 'PASS_SCOPED_MULTI_TAP_PRESENTATION_OWNER') &&
    Object.values(report.hosts).every(host =>
      Object.keys(host.stocks || {}).length === stocks.length &&
      Object.values(host.stocks).every(stock =>
        stock.status === 'PASS_SCOPED_MULTI_TAP_PRESENTATION_OWNER' &&
        Object.keys(stock.viewports).length === sizes.length &&
        Object.values(stock.viewports).every(row => row.status === 'PASS_SCOPED_MULTI_TAP_PRESENTATION_OWNER')));
  report.status = complete && report.failures.length === 0 ? 'PASS_SCOPED_MULTI_TAP_PRESENTATION_OWNER' : 'HOLD';
  report.completedAt = new Date().toISOString();
  fs.writeFileSync(path.join(out, 'summary-e08-multitap-no-occlusion-r585.json'), JSON.stringify(report, null, 2));
  process.stdout.write(JSON.stringify(report, null, 2) + '\n');
  if (report.status === 'HOLD') process.exitCode = 1;
}

main().catch(error => {
  report.status = 'HOLD';
  report.failures.push({ scope: 'fatal', error: String(error?.stack || error) });
  report.completedAt = new Date().toISOString();
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'summary-e08-multitap-no-occlusion-r585.json'), JSON.stringify(report, null, 2));
  process.stderr.write(JSON.stringify(report, null, 2) + '\n');
  process.exitCode = 1;
});
