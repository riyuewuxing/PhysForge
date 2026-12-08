import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const outRoot = 'artifacts/x01-x02-codex';
const htmlRoot = 'artifacts/direct-offline-html';
const screenshotRoot = path.join(outRoot, 'screenshots');
fs.mkdirSync(screenshotRoot, { recursive: true });

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const fileHash = file => {
  const bytes = fs.readFileSync(file);
  return { bytes: bytes.length, sha256: sha256(bytes) };
};
const treeHash = root => {
  const files = [];
  const walk = (dir, prefix = '') => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const rel = path.posix.join(prefix, entry.name);
      const abs = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(abs, rel);
      else if (entry.isFile()) files.push({ path: rel, ...fileHash(abs) });
    }
  };
  walk(root);
  const digestInput = files.map(file => `${file.path}\0${file.sha256}\n`).join('');
  return { fileCount: files.length, sha256: sha256(digestInput), files };
};
const closeTo = (actual, expected, tolerance, label) => {
  assert.ok(Number.isFinite(Number(actual)), `${label} must be finite; received ${actual}`);
  assert.ok(Math.abs(Number(actual) - expected) <= tolerance,
    `${label}: expected ${expected} ± ${tolerance}, received ${actual}`);
};
const parseCanvas = async (page, host, key) => {
  const testId = host === 'web' ? 'simulation-canvas' : 'sf-canvas';
  return page.getByTestId(testId).evaluate((canvas, dataKey) => {
    const encoded = canvas.dataset[dataKey];
    if (!encoded) throw new Error(`Canvas dataset ${dataKey} is missing`);
    return {
      data: JSON.parse(encoded),
      rect: canvas.getBoundingClientRect().toJSON(),
      width: canvas.width,
      height: canvas.height,
      cursor: getComputedStyle(canvas).cursor
    };
  }, key);
};
const canvasPoint = (info, point) => ({
  x: info.rect.x + point.x * info.rect.width / info.width,
  y: info.rect.y + point.y * info.rect.height / info.height
});
const localOrigin = port => `http://127.0.0.1:${port}`;

function startDistServer(distDir) {
  const resolvedDist = fs.realpathSync(distDir);
  const mime = {
    '.css': 'text/css; charset=utf-8', '.html': 'text/html; charset=utf-8', '.ico': 'image/x-icon',
    '.js': 'application/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
    '.png': 'image/png', '.svg': 'image/svg+xml', '.wasm': 'application/wasm',
    '.woff': 'font/woff', '.woff2': 'font/woff2'
  };
  const server = http.createServer((request, response) => {
    let pathname;
    try { pathname = decodeURIComponent(new URL(request.url ?? '/', 'http://127.0.0.1').pathname); }
    catch { response.writeHead(400).end('Bad request path'); return; }
    if (pathname === '/favicon.ico') { response.writeHead(204).end(); return; }
    const relative = pathname.startsWith('/PhysForge/') ? pathname.slice('/PhysForge/'.length) : pathname.replace(/^\/+/, '');
    const file = path.resolve(distDir, relative && !relative.endsWith('/') ? relative : `${relative}index.html`);
    const rel = path.relative(distDir, file);
    if (rel.startsWith('..') || path.isAbsolute(rel) || !fs.existsSync(file)) {
      response.writeHead(404).end('Not found'); return;
    }
    let real;
    try { real = fs.realpathSync(file); } catch { response.writeHead(404).end('Not found'); return; }
    const realRel = path.relative(resolvedDist, real);
    if (realRel.startsWith('..') || path.isAbsolute(realRel) || fs.statSync(real).isDirectory()) {
      response.writeHead(404).end('Not found'); return;
    }
    response.writeHead(200, { 'Content-Type': mime[path.extname(real).toLowerCase()] ?? 'application/octet-stream', 'X-Content-Type-Options': 'nosniff' });
    fs.createReadStream(real).pipe(response);
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      if (!address || typeof address === 'string') { server.close(); reject(new Error('Local web audit server did not bind')); return; }
      resolve({ server, origin: localOrigin(address.port) });
    });
  });
}

const x01Cases = [
  { preset: 'af-over-compensated-a-intercept', scenario: 'over-compensated' },
  { preset: 'af-heavy-hanger-bend', scenario: 'heavy-hanger-bend' },
  { preset: 'af-ideal-compensated-origin', scenario: 'ideal-compensated' }
];
const x02Cases = [
  { preset: 'emf-voltmeter-across-source', mode: 'emf-inner-outer', kind: 'emf' },
  { preset: 'half-bias-rg-bias', mode: 'half-bias-rg', kind: 'half-bias' },
  { preset: 'caliper-micrometer-drill', mode: 'caliper-micrometer', kind: 'instruments' }
];
const cases = [
  ...x01Cases.map(row => ({ ...row, model: 'x01' })),
  ...x02Cases.map(row => ({ ...row, model: 'x02' }))
];
const modelIds = { x01: 'exp-mechanics-error-lab', x02: 'exp-electrical-error-lab' };
const datasetKeys = { x01: 'mechanicsErrorRendered', x02: 'electricalErrorRendered' };
const htmlFiles = new Map(cases.map(row => [row.preset, path.join(htmlRoot, `${row.model}-${row.preset}.html`)]));
const webDist = process.env.PF_WEB_DIST ?? 'apps/web/dist';
const sourceCommit = process.env.GITHUB_SHA ?? execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const runtimeFixture = JSON.parse(fs.readFileSync('artifacts/premerge/runtime-fixture.json', 'utf8'));
const report = {
  schema: 'physforge.x01-x02.codex.direct-audit.v1',
  sourceCommit,
  sourceRef: process.env.GITHUB_REF_NAME ?? null,
  sourceModelSha256: {
    x01: treeHash('simulations/exp-mechanics-error-lab'),
    x02: treeHash('simulations/exp-electrical-error-lab')
  },
  runtimeFixture,
  runner: { os: process.env.RUNNER_OS ?? process.platform, node: process.version, viewport: { width: 1440, height: 900 } },
  webBuild: null,
  standaloneHtml: {},
  rows: [],
  screenshots: [],
  errors: []
};

assert.equal(runtimeFixture.sourceCommit, sourceCommit, 'runtime fixture and browser audit must use the same source commit');
assert.deepEqual(runtimeFixture.includedModelDirectories, ['exp-electrical-error-lab', 'exp-mechanics-error-lab']);
assert.equal(runtimeFixture.excludedModelAbsent, true);
assert.ok(fs.existsSync(webDist), `Missing scoped web build at ${webDist}`);
report.webBuild = {
  basePath: '/PhysForge/',
  indexHtml: fileHash(path.join(webDist, 'index.html')),
  outputTree: treeHash(webDist)
};

for (const row of cases) {
  const file = htmlFiles.get(row.preset);
  assert.ok(fs.existsSync(file), `Missing standalone HTML for ${row.preset}: ${file}`);
  report.standaloneHtml[row.preset] = { model: row.model, path: file, ...fileHash(file) };
}

const distServer = await startDistServer(webDist);
const browser = await chromium.launch({ headless: true });

const getCanvasTestId = host => host === 'web' ? 'simulation-canvas' : 'sf-canvas';
const waitForDataset = async (page, host, row) => {
  const testId = getCanvasTestId(host);
  const expectedModel = modelIds[row.model];
  await page.waitForFunction(({ testId, expectedModel, model, scenario, mode }) => {
    const canvas = document.querySelector(`[data-testid="${testId}"]`);
    const app = document.querySelector('[data-testid="app-shell"]');
    if (!canvas?.dataset.mechanicsErrorRendered && !canvas?.dataset.electricalErrorRendered) return false;
    if (model === 'x01' && !canvas?.dataset.mechanicsErrorRendered) return false;
    if (model === 'x02' && !canvas?.dataset.electricalErrorRendered) return false;
    if (app && app.dataset.modelId !== expectedModel) return false;
    const data = JSON.parse(canvas.dataset[model === 'x01' ? 'mechanicsErrorRendered' : 'electricalErrorRendered']);
    return model === 'x01' ? data.scenario === scenario : data.mode === mode;
  }, { testId, expectedModel, model: row.model, scenario: row.scenario, mode: row.mode }, { timeout: 20000 });
};
const readByDataKey = (data, key) => {
  if (key === 'emfVolts') return data.E;
  if (key === 'rInternalOhm') return data.r;
  if (key === 'halfBiasSupplyV') return data.halfSupply;
  if (key === 'rgTrueOhm') return data.half?.rgTrueOhm;
  throw new Error(`Unsupported direct scalar audit key: ${key}`);
};
const editDirectScalar = async (page, host, groupId, key) => {
  const before = await parseCanvas(page, host, datasetKeys.x02);
  const button = page.getByTestId(`direct-scalar-${groupId}`);
  await button.waitFor({ state: 'visible', timeout: 8000 });
  await button.click();
  const input = page.getByTestId(`direct-scalar-value-${key}`);
  await input.waitFor({ state: 'visible', timeout: 8000 });
  const original = Number(await input.inputValue());
  const min = Number(await input.getAttribute('min'));
  const max = Number(await input.getAttribute('max'));
  const stepRaw = await input.getAttribute('step');
  const step = stepRaw && stepRaw !== 'any' ? Number(stepRaw) : 0.1;
  const stepBase = Number.isFinite(min) ? min : 0;
  const stepIndex = (original - stepBase) / step;
  const candidates = [...new Set([
    stepBase + (Math.floor(stepIndex) - 1) * step,
    stepBase + Math.floor(stepIndex) * step,
    stepBase + Math.ceil(stepIndex) * step,
    stepBase + (Math.ceil(stepIndex) + 1) * step
  ])].filter(value => Number.isFinite(value) && value >= min - 1e-9 && value <= max + 1e-9 && Math.abs(value - original) > 1e-9)
    .sort((a, b) => Math.abs(a - original) - Math.abs(b - original));
  const target = candidates[0];
  assert.ok(Number.isFinite(target) && target >= min - 1e-9 && target <= max + 1e-9 && Math.abs(target - original) > 1e-12,
    `No valid adjacent direct-scalar value available for ${key}`);
  await input.fill(String(Number(target.toFixed(9))));
  await input.locator('xpath=ancestor::form').locator('button[type="submit"]').click();
  const canvasId = getCanvasTestId(host);
  await page.waitForFunction(({ canvasId, key, target }) => {
    const canvas = document.querySelector(`[data-testid="${canvasId}"]`);
    const d = JSON.parse(canvas?.dataset.electricalErrorRendered || 'null');
    if (!d) return false;
    const actual = key === 'emfVolts' ? d.E : key === 'rInternalOhm' ? d.r : key === 'halfBiasSupplyV' ? d.halfSupply : d.half?.rgTrueOhm;
    return Number.isFinite(actual) && Math.abs(actual - target) < 1e-8;
  }, { canvasId, key, target }, { timeout: 12000 });
  const after = await parseCanvas(page, host, datasetKeys.x02);
  closeTo(readByDataKey(after.data, key), target, 1e-8, `Direct scalar ${key} applied on ${host}`);
  return { key, before: original, after: target, groupId, control: 'model-local direct scalar form' };
};

const ols = (xs, ys) => {
  assert.ok(xs.length >= 2 && xs.length === ys.length, 'OLS requires matching sample arrays');
  const n = xs.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let sxx = 0, sxy = 0, sst = 0;
  for (let i = 0; i < n; i++) {
    sxx += (xs[i] - mx) ** 2;
    sxy += (xs[i] - mx) * (ys[i] - my);
    sst += (ys[i] - my) ** 2;
  }
  const slope = sxy / sxx;
  const intercept = my - slope * mx;
  let sse = 0;
  for (let i = 0; i < n; i++) sse += (ys[i] - (slope * xs[i] + intercept)) ** 2;
  return { slope, intercept, rSquared: sst > 1e-12 ? 1 - sse / sst : 1, sse, sst };
};
const x01TheoreticalAcceleration = data => {
  const g = 9.8;
  return (data.m * g + data.M * g * Math.sin(data.theta * Math.PI / 180) - data.f) / (data.M + data.m);
};
const x01ObservedTapeAcceleration = data => {
  assert.ok(Array.isArray(data.rawDots) && data.rawDots.length === 7, 'X01 needs seven observed ticker positions');
  const intervalsM = [];
  for (let i = 1; i < data.rawDots.length; i++) intervalsM.push((data.rawDots[i].posCm - data.rawDots[i - 1].posCm) * 0.01);
  const t = 0.1;
  return { intervalsM, accelerationMps2: ((intervalsM[3] + intervalsM[4] + intervalsM[5]) - (intervalsM[0] + intervalsM[1] + intervalsM[2])) / (9 * t * t) };
};
const x01IndependentFit = data => {
  assert.ok(Array.isArray(data.curve) && data.curve.length >= 3, 'X01 a-F curve samples are missing');
  const fit = ols(data.curve.map(point => point.fAppN), data.curve.map(point => point.aMeasured));
  return { sampleCount: data.curve.length, slopeMps2PerN: fit.slope, aInterceptMps2: fit.intercept, forceInterceptN: -fit.intercept / fit.slope, rSquared: fit.rSquared };
};
const dragMouse = async (page, host, start, finish) => {
  const testId = getCanvasTestId(host);
  const hit = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.getAttribute('data-testid') ?? null, start);
  assert.equal(hit, testId, 'Pointer start point must hit the native simulation canvas');
  await page.mouse.move(start.x, start.y);
  await page.waitForFunction(id => getComputedStyle(document.querySelector(`[data-testid="${id}"]`)).cursor === 'pointer', testId, { timeout: 6000 });
  await page.mouse.down();
  try { await page.mouse.move(finish.x, finish.y, { steps: 12 }); }
  finally { await page.mouse.up(); }
};
const x01TapeStartEnd = info => {
  const data = info.data;
  const bounds = data.screenBounds;
  assert.ok(Array.isArray(bounds) && bounds.length === 2, 'X01 screen transform is missing');
  const pixelsPerWorld = (bounds[1].x - bounds[0].x) / 3.5;
  const start = { x: bounds[0].x + (data.zeroX + 1.75) * pixelsPerWorld, y: bounds[0].y + (1.34 - 1.20) * pixelsPerWorld };
  const targetOffsetCm = 1.2;
  const finish = { x: start.x + targetOffsetCm * data.scale * pixelsPerWorld, y: start.y };
  return { start: canvasPoint(info, start), finish: canvasPoint(info, finish), targetOffsetCm };
};
const screenshot = async (page, host, row) => {
  const name = `${host}-${row.model}-${row.preset}.png`;
  const file = path.join(screenshotRoot, name);
  const bytes = await page.screenshot({ path: file, animations: 'disabled' });
  report.screenshots.push({ file, bytes: bytes.length, sha256: sha256(bytes) });
  return { file, bytes: bytes.length, sha256: sha256(bytes) };
};
const pageDiagnostics = async page => page.evaluate(() => ({
  url: location.href,
  title: document.title,
  readyState: document.readyState,
  appShell: document.querySelector('[data-testid="app-shell"]')?.outerHTML.slice(0, 1200) ?? null,
  canvasCount: document.querySelectorAll('[data-testid="simulation-canvas"],[data-testid="sf-canvas"]').length,
  rootText: document.querySelector('#root')?.innerText.slice(0, 1200) ?? null,
  rootHtml: document.querySelector('#root')?.innerHTML.slice(0, 2400) ?? null,
  scripts: [...document.scripts].map(script => script.src).filter(Boolean)
}));
const openPage = async (host, row) => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, locale: 'zh-CN', serviceWorkers: 'block' });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  page.on('pageerror', error => report.errors.push({ host, preset: row.preset, type: 'pageerror', message: error.message, stack: error.stack }));
  page.on('console', message => {
    if (message.type() === 'error') report.errors.push({ host, preset: row.preset, type: 'console-error', message: message.text() });
  });
  page.on('requestfailed', request => report.errors.push({ host, preset: row.preset, type: 'request-failed', url: request.url(), failure: request.failure()?.errorText ?? null }));
  page.on('request', request => {
    if (!/^https?:/.test(request.url())) return;
    if (host !== 'web' || !request.url().startsWith(`${distServer.origin}/`)) {
      report.errors.push({ host, preset: row.preset, type: 'external-request', url: request.url() });
    }
  });
  try {
    if (host === 'web') {
      const id = modelIds[row.model];
      await page.goto(`${distServer.origin}/PhysForge/?model=${id}`, { waitUntil: 'domcontentloaded' });
      try {
        await page.waitForFunction(expected => document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === expected, id, { timeout: 20000 });
      } catch (error) {
        const screenshotEvidence = await screenshot(page, host, row);
        const diagnostic = await pageDiagnostics(page);
        const events = report.errors.filter(item => item.host === host && item.preset === row.preset);
        const failureKind = diagnostic.appShell ? 'MODEL_SELECTION_MISMATCH' : 'ENTRYPOINT_NOT_RENDERED';
        throw new Error(`${failureKind}: ${error.message}; diagnostics=${JSON.stringify(diagnostic)}; events=${JSON.stringify(events)}; screenshot=${screenshotEvidence.sha256}`);
      }
      await page.getByTestId('preset-select').selectOption(row.preset);
    } else {
      const html = htmlFiles.get(row.preset);
      await page.goto(pathToFileURL(path.resolve(html)).href, { waitUntil: 'domcontentloaded' });
    }
    try {
      await waitForDataset(page, host, row);
    } catch (error) {
      const screenshotEvidence = await screenshot(page, host, row);
      const diagnostic = await pageDiagnostics(page);
      const events = report.errors.filter(item => item.host === host && item.preset === row.preset);
      const failureKind = diagnostic.canvasCount === 0 ? 'ENTRYPOINT_NOT_RENDERED' : 'RENDERED_DATA_MISMATCH';
      throw new Error(`${failureKind}: ${error.message}; diagnostics=${JSON.stringify(diagnostic)}; events=${JSON.stringify(events)}; screenshot=${screenshotEvidence.sha256}`);
    }
  } catch (error) {
    await context.close();
    throw error;
  }
  const layerId = row.model === 'x01' ? 'tape' : 'main';
  const layerTestId = host === 'web' ? `${row.model}-layer-${layerId}` : `sf-layer-${layerId}`;
  const layer = host === 'web' && row.model === 'x02'
    ? page.locator('details label').filter({ hasText: 'MNA 误差曲线 / 刻度尺视图' }).locator('input[type="checkbox"]')
    : page.getByTestId(layerTestId);
  if (await layer.count()) {
    if (!(await layer.isChecked())) {
      const details = layer.locator('xpath=ancestor::details');
      if (await details.count() && !(await details.evaluate(node => node.open))) await details.locator('summary').click();
      await layer.check();
    }
  } else if (host === 'offline' && row.model === 'x01') {
    const rendered = await parseCanvas(page, host, datasetKeys.x01);
    assert.ok(Array.isArray(rendered.data.layers) && rendered.data.layers.includes(layerId),
      `X01 standalone default layer ${layerId} must be visible when its UI exposes no layer checkbox`);
  } else {
    throw new Error(`Required visual layer checkbox ${layerTestId} is missing`);
  }
  return { context, page };
};

const runX01 = async (host, row) => {
  const { context, page } = await openPage(host, row);
  try {
    const before = await parseCanvas(page, host, datasetKeys.x01);
    assert.equal(before.data.scenario, row.scenario);
    const theory = x01TheoreticalAcceleration(before.data);
    const observed = x01ObservedTapeAcceleration(before.data);
    const fit = x01IndependentFit(before.data);
    closeTo(before.data.aTrue, theory, 1e-9, 'X01 Newton-theory acceleration');
    closeTo(before.data.aDiff, observed.accelerationMps2, 1e-9, 'X01 six-interval observed tape acceleration');
    closeTo(before.data.fitA, fit.aInterceptMps2, 1e-9, 'X01 independent OLS a intercept');
    closeTo(before.data.fitF, fit.forceInterceptN, 1e-9, 'X01 independent OLS F intercept');
    closeTo(before.data.rSquared, fit.rSquared, 1e-10, 'X01 independent OLS R squared');
    closeTo(before.data.analyticA, (before.data.M * 9.8 * Math.sin(before.data.theta * Math.PI / 180) - before.data.f) / before.data.M,
      1e-9, 'X01 analytic linearized a intercept');
    closeTo(before.data.analyticF, before.data.f - before.data.M * 9.8 * Math.sin(before.data.theta * Math.PI / 180),
      1e-9, 'X01 analytic linearized F intercept');
    const drag = x01TapeStartEnd(before);
    await dragMouse(page, host, drag.start, drag.finish);
    const canvasId = getCanvasTestId(host);
    await page.waitForFunction(({ canvasId, expected }) => {
      const d = JSON.parse(document.querySelector(`[data-testid="${canvasId}"]`)?.dataset.mechanicsErrorRendered || 'null');
      return d && Math.abs(d.offset - expected) < 1e-9;
    }, { canvasId, expected: drag.targetOffsetCm }, { timeout: 12000 });
    const after = await parseCanvas(page, host, datasetKeys.x01);
    closeTo(after.data.offset, drag.targetOffsetCm, 1e-9, 'X01 directly moved ruler origin');
    closeTo(after.data.aTrue, theory, 1e-9, 'X01 theory remains independent of ruler origin');
    closeTo(after.data.aDiff, observed.accelerationMps2, 1e-9, 'X01 observed tape acceleration remains tied to fixed marks');
    assert.deepEqual(after.data.rawDots, before.data.rawDots, 'X01 ruler-zero drag must leave the observed source marks fixed');
    assert.deepEqual(after.data.curve, before.data.curve, 'X01 ruler-zero drag must leave the a-F samples fixed');
    assert.equal(after.data.dots.length, before.data.dots.length);
    for (let i = 0; i < after.data.dots.length; i++) {
      closeTo(after.data.dots[i].reading, before.data.dots[i].reading - drag.targetOffsetCm, 1e-9, `X01 moved ruler reading ${i}`);
      closeTo(after.data.dots[i].x, before.data.dots[i].x, 1e-9, `X01 physical mark ${i}`);
    }
    const image = await screenshot(page, host, row);
    report.rows.push({
      host, model: row.model, preset: row.preset, status: 'PASS_SCOPED',
      interaction: { type: 'native mouse/pointer drag', object: 'physical tape ruler zero', fromOffsetCm: before.data.offset, toOffsetCm: after.data.offset },
      theory: { formula: 'a=(m*g+M*g*sin(theta)-f)/(M+m)', gMps2: 9.8, inputs: { cartMassKg: before.data.M, hangerMassKg: before.data.m, trackTiltDeg: before.data.theta, frictionForceN: before.data.f }, accelerationMps2: theory },
      observedTape: { label: 'rendered seven-position ticker sample; six-interval estimate from those positions', positionsCm: before.data.rawDots.map(point => point.posCm), intervalsM: observed.intervalsM, accelerationMps2: observed.accelerationMps2, displayedAccelerationMps2: before.data.aDiff },
      independentFit: { label: 'OLS recomputed from rendered a-F samples', sampleCount: fit.sampleCount, slopeMps2PerN: fit.slopeMps2PerN, aInterceptMps2: fit.aInterceptMps2, forceInterceptN: fit.forceInterceptN, rSquared: fit.rSquared, displayed: { aInterceptMps2: before.data.fitA, forceInterceptN: before.data.fitF, rSquared: before.data.rSquared } },
      rulerInvariant: { fixedPhysicalMarks: true, fixedAFSamples: true, readingShiftCm: -drag.targetOffsetCm },
      screenshot: image
    });
  } finally { await context.close(); }
};

const runEmf = async (host, row, page) => {
  const initial = (await parseCanvas(page, host, datasetKeys.x02)).data;
  const edits = [];
  edits.push(await editDirectScalar(page, host, 'emf-source-parameters', 'emfVolts'));
  edits.push(await editDirectScalar(page, host, 'emf-source-parameters', 'rInternalOhm'));
  const data = (await parseCanvas(page, host, datasetKeys.x02)).data;
  assert.equal(data.mode, row.mode);
  const uiCurve = data.emf.uiCurve;
  assert.ok(Array.isArray(uiCurve) && uiCurve.length === 5, 'X02 E/r audit needs the five rendered load samples');
  const fit = ols(uiCurve.map(point => point.currentA), uiCurve.map(point => point.voltageV));
  const expected = {
    eMeasuredV: data.emfWiring === 'voltmeter-across-source' ? data.E * data.rV / (data.rV + data.r) : data.E,
    rMeasuredOhm: data.emfWiring === 'voltmeter-across-source' ? data.r * data.rV / (data.rV + data.r) : data.r + data.rA
  };
  closeTo(data.emf.eAnalyticV, expected.eMeasuredV, 1e-9, 'X02 independently derived voltmeter-loading emf');
  closeTo(data.emf.rAnalyticOhm, expected.rMeasuredOhm, 1e-9, 'X02 independently derived voltmeter-loading internal resistance');
  closeTo(data.emf.eFittedV, fit.intercept, 1e-8, 'X02 OLS emf fit from rendered U-I samples');
  closeTo(data.emf.rFittedOhm, -fit.slope, 1e-8, 'X02 OLS internal-resistance fit from rendered U-I samples');
  closeTo(data.emf.eFittedV, expected.eMeasuredV, 1e-6, 'X02 fit agrees with circuit theory');
  closeTo(data.emf.rFittedOhm, expected.rMeasuredOhm, 1e-6, 'X02 fit agrees with circuit theory');
  const image = await screenshot(page, host, row);
  report.rows.push({
    host, model: row.model, preset: row.preset, status: 'PASS_SCOPED',
    interaction: { type: 'direct scalar source controls', edits, wiring: data.emfWiring },
    theory: { label: 'non-ideal source plus voltmeter loading', inputs: { E: data.E, r: data.r, rA: data.rA, rV: data.rV }, eMeasuredV: expected.eMeasuredV, rMeasuredOhm: expected.rMeasuredOhm },
    observedSequence: { label: 'five rendered MNA load samples, not external laboratory measurements', points: uiCurve },
    independentFit: { label: 'OLS recomputed from rendered currentA/voltageV pairs', sampleCount: uiCurve.length, slopeVPerA: fit.slope, interceptV: fit.intercept, eFittedV: fit.intercept, rFittedOhm: -fit.slope, rSquared: fit.rSquared, displayed: { eFittedV: data.emf.eFittedV, rFittedOhm: data.emf.rFittedOhm } },
    initialStockValues: { E: initial.E, r: initial.r },
    screenshot: image
  });
};

const runHalfBias = async (host, row, page) => {
  const initial = (await parseCanvas(page, host, datasetKeys.x02)).data;
  const edits = [];
  edits.push(await editDirectScalar(page, host, 'half-bias-source', 'halfBiasSupplyV'));
  edits.push(await editDirectScalar(page, host, 'half-bias-galvanometer', 'rgTrueOhm'));
  const data = (await parseCanvas(page, host, datasetKeys.x02)).data;
  assert.equal(data.mode, row.mode);
  const fullScaleCurrentA = 0.001;
  const r1Ohm = Math.max(10, data.halfSupply / fullScaleCurrentA - data.half.rgTrueOhm);
  const rgMeasuredOhm = r1Ohm * data.half.rgTrueOhm / (r1Ohm + data.half.rgTrueOhm);
  const relativeBias = Math.abs(data.half.rgTrueOhm - rgMeasuredOhm) / data.half.rgTrueOhm;
  closeTo(data.half.rSeriesR1Ohm, r1Ohm, 1e-8, 'X02 half-bias selected series resistance');
  closeTo(data.half.rgMeasuredOhm, rgMeasuredOhm, 1e-8, 'X02 independently computed half-bias reading');
  closeTo(data.half.biasRelativeErr, relativeBias, 1e-10, 'X02 half-bias relative error');
  assert.ok(rgMeasuredOhm < data.half.rgTrueOhm, 'X02 half-bias measurement must be below true galvanometer resistance');
  const image = await screenshot(page, host, row);
  report.rows.push({
    host, model: row.model, preset: row.preset, status: 'PASS_SCOPED',
    interaction: { type: 'direct scalar circuit controls', edits },
    theory: { formula: 'R1=max(10,E/I_full-Rg), Rg_measured=R1*Rg/(R1+Rg)', inputs: { supplyV: data.halfSupply, rgTrueOhm: data.half.rgTrueOhm, fullScaleCurrentA }, r1Ohm, rgMeasuredOhm, relativeBias },
    observedSequence: { applicable: false, reason: 'The half-bias row is an algebraic DC circuit operating point, not a time sequence.' },
    independentFit: { applicable: false, reason: 'There is no sweep curve in the half-bias mode.' },
    displayed: { r1Ohm: data.half.rSeriesR1Ohm, rgMeasuredOhm: data.half.rgMeasuredOhm, relativeBias: data.half.biasRelativeErr },
    initialStockValues: { supplyV: initial.halfSupply, rgTrueOhm: initial.half?.rgTrueOhm },
    screenshot: image
  });
};

const dragInstrument = async (page, host, handleName, scaleName, startData, desiredTarget) => {
  const current = handleName === 'caliperHandle' ? startData.targetV : startData.targetM;
  const handle = startData[handleName];
  const pixelsPerMm = startData[scaleName];
  assert.ok(handle && Number.isFinite(handle.x) && Number.isFinite(handle.y), `${handleName} is missing from rendered audit data`);
  assert.ok(Number.isFinite(pixelsPerMm) && pixelsPerMm > 0, `${scaleName} must be a positive rendered calibration`);
  const beforeInfo = await parseCanvas(page, host, datasetKeys.x02);
  const start = canvasPoint(beforeInfo, handle);
  const finish = canvasPoint(beforeInfo, { x: handle.x + (desiredTarget - current) * pixelsPerMm, y: handle.y });
  await dragMouse(page, host, start, finish);
};
const runInstruments = async (host, row, page) => {
  const initial = (await parseCanvas(page, host, datasetKeys.x02)).data;
  assert.equal(initial.mode, row.mode);
  const nextV = initial.targetV <= 49.5 ? initial.targetV + 0.37 : initial.targetV - 0.37;
  await dragInstrument(page, host, 'caliperHandle', 'pxPerCaliperMm', initial, nextV);
  let current = await parseCanvas(page, host, datasetKeys.x02);
  const canvasId = getCanvasTestId(host);
  await page.waitForFunction(({ canvasId, target }) => {
    const d = JSON.parse(document.querySelector(`[data-testid="${canvasId}"]`)?.dataset.electricalErrorRendered || 'null');
    return d && Math.abs(d.targetV - target) < 0.003;
  }, { canvasId, target: nextV }, { timeout: 12000 });
  current = await parseCanvas(page, host, datasetKeys.x02);
  const actualV = current.data.targetV;
  closeTo(actualV, nextV, 0.003, 'X02 physical vernier-jaw movement');
  const nextM = current.data.targetM <= 19.5 ? current.data.targetM + 0.37 : current.data.targetM - 0.37;
  await dragInstrument(page, host, 'microHandle', 'pxPerMicroMm', current.data, nextM);
  await page.waitForFunction(({ canvasId, target }) => {
    const d = JSON.parse(document.querySelector(`[data-testid="${canvasId}"]`)?.dataset.electricalErrorRendered || 'null');
    return d && Math.abs(d.targetM - target) < 0.003;
  }, { canvasId, target: nextM }, { timeout: 12000 });
  current = await parseCanvas(page, host, datasetKeys.x02);
  const data = current.data;
  closeTo(data.targetM, nextM, 0.003, 'X02 physical micrometer-thimble movement');
  const vernierExpected = Math.round(data.targetV * data.N) / data.N;
  const microExpected = Math.round(data.targetM / 0.01) * 0.01;
  closeTo(data.instrument.vernierReadoutMm, vernierExpected, 1e-8, 'X02 independently quantized vernier reading');
  closeTo(data.instrument.microReadoutMm, microExpected, 1e-8, 'X02 independently quantized micrometer reading');
  const image = await screenshot(page, host, row);
  report.rows.push({
    host, model: row.model, preset: row.preset, status: 'PASS_SCOPED',
    interaction: { type: 'native mouse/pointer drag', handles: [
      { id: 'vernier-jaw', fromMm: initial.targetV, toMm: data.targetV },
      { id: 'micrometer-thimble', fromMm: initial.targetM, toMm: data.targetM }
    ] },
    theory: { label: 'independent instrument quantization', vernierDivisions: data.N, vernierStepMm: 1 / data.N, micrometerStepMm: 0.01 },
    observedSequence: { applicable: false, reason: 'Caliper and micrometer are static direct readings, not time series.' },
    independentFit: { applicable: false, reason: 'A fitted curve is not part of the instrument mode.' },
    independentReadout: { vernierReadoutMm: vernierExpected, micrometerReadoutMm: microExpected, displayed: { vernierReadoutMm: data.instrument.vernierReadoutMm, micrometerReadoutMm: data.instrument.microReadoutMm }, errorsMm: { vernier: Math.abs(data.targetV - vernierExpected), micrometer: Math.abs(data.targetM - microExpected) } },
    initialStockValues: { targetVernierMm: initial.targetV, targetMicrometerMm: initial.targetM },
    screenshot: image
  });
};

const runX02 = async (host, row) => {
  const { context, page } = await openPage(host, row);
  try {
    if (row.kind === 'emf') await runEmf(host, row, page);
    else if (row.kind === 'half-bias') await runHalfBias(host, row, page);
    else await runInstruments(host, row, page);
  } finally { await context.close(); }
};

try {
  const failedEntrypoints = new Set();
  for (const host of ['web', 'offline']) {
    for (const row of cases) {
      if (failedEntrypoints.has(host)) {
        report.rows.push({ host, model: row.model, preset: row.preset, status: 'HOLD', error: 'Skipped after this entry point failed to render its first row.' });
        continue;
      }
      try {
        if (row.model === 'x01') await runX01(host, row);
        else await runX02(host, row);
      } catch (error) {
        report.rows.push({ host, model: row.model, preset: row.preset, status: 'HOLD', error: String(error?.stack ?? error) });
        if (String(error?.message ?? error).includes('ENTRYPOINT_NOT_RENDERED')) failedEntrypoints.add(host);
      }
    }
  }
} finally {
  await browser.close();
  await new Promise(resolve => distServer.server.close(resolve));
}

report.errors = report.errors;
report.status = report.rows.length === cases.length * 2 && report.rows.every(row => row.status === 'PASS_SCOPED') && report.errors.length === 0 ? 'PASS_SCOPED' : 'HOLD';
report.summary = {
  newStockRows: cases.length,
  hosts: ['web', 'offline'],
  expectedRows: cases.length * 2,
  passedRows: report.rows.filter(row => row.status === 'PASS_SCOPED').length,
  holdRows: report.rows.filter(row => row.status !== 'PASS_SCOPED').length,
  screenshotCount: report.screenshots.length,
  excludedModelAbsent: runtimeFixture.excludedModelAbsent
};
fs.writeFileSync(path.join(outRoot, 'audit.json'), `${JSON.stringify(report, null, 2)}\n`);
const concise = {
  schema: report.schema, status: report.status, sourceCommit: report.sourceCommit,
  webIndexHtml: report.webBuild.indexHtml, webOutputTreeSha256: report.webBuild.outputTree.sha256,
  standaloneHtml: Object.fromEntries(Object.entries(report.standaloneHtml).map(([id, record]) => [id, { bytes: record.bytes, sha256: record.sha256 }])),
  rows: report.rows.map(row => ({ host: row.host, model: row.model, preset: row.preset, status: row.status, screenshot: row.screenshot?.sha256 ?? null, error: row.error ?? null })),
  errors: report.errors
};
fs.writeFileSync(path.join(outRoot, 'summary.json'), `${JSON.stringify(concise, null, 2)}\n`);
console.log(JSON.stringify(concise));
assert.equal(report.status, 'PASS_SCOPED', 'One or more model-local interaction and numerical audits are held');
