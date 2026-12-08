import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {pathToFileURL} from 'node:url';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

// Model-local browser acceptance for M06/M08 direct apparatus controls.
// Build the exact integrated checkout first. This script runs no Actions and
// changes neither product code nor the formal qualification ledger.
const SOURCE_BASE = '48c6cf57c3ef79d5e53da2b1464808d3c936fa79';
const OUTPUT = path.resolve(process.env.PHYSFORGE_AUDIT_OUT || 'artifacts/dot-direct-mech-pack2');
const cases = [
  {
    id: 'm06-outer-dome-angle',
    model: 'mech-vertical-circular',
    preset: 'smooth-dome-derail',
    key: 'vertical',
    param: 'startAngleDeg',
    target: 10,
    startWorld: [1.6 * Math.sin(0.5 * Math.PI / 180), 1.6 * Math.cos(0.5 * Math.PI / 180)],
    endWorld: [1.6 * Math.sin(10 * Math.PI / 180), 1.6 * Math.cos(10 * Math.PI / 180)]
  },
  {
    id: 'm08-incline-compression',
    model: 'mech-spring-separation',
    preset: 'incline-spring-sep',
    key: 'spring',
    param: 'initialComp',
    target: 0.8,
    startWorld: [-1.2464548032, -0.5810769515],
    endWorld: [-0.9000446417, -0.3810769515]
  }
];

function sourceRevision() {
  for (const value of [process.env.GITHUB_SHA, process.env.PHYSFORGE_AUDIT_SOURCE_SHA]) {
    if (value && /^[0-9a-f]{40}$/i.test(value.trim())) return value.trim();
  }
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  } catch {
    return 'UNKNOWN';
  }
}
function close(name, actual, expected, tolerance = 1e-5) {
  assert.ok(Number.isFinite(actual), name + ' is not finite: ' + String(actual));
  assert.ok(Math.abs(actual - expected) <= tolerance,
    name + ' expected ' + expected + ' ± ' + tolerance + ', got ' + actual);
}
function viewportPoint(snapshot, world) {
  const v = snapshot.viewport;
  const r = snapshot.rect;
  assert.ok(v && Number.isFinite(v.scale) && v.scale > 0, 'missing finite painted viewport');
  assert.ok(r && r.width > 0 && r.height > 0, 'simulation canvas has no browser rectangle');
  // Convert through the actual current model viewport and browser rectangle.
  // No fixed CSS coordinate is claimed as an observed handle location.
  const pixelsPerUnit = 0.24 * Math.min(v.width, v.height) * v.scale;
  const point = {
    x: r.x + (0.45 * v.width + v.offsetX + world[0] * pixelsPerUnit) * r.width / v.width,
    y: r.y + (0.5 * v.height + v.offsetY - world[1] * pixelsPerUnit) * r.height / v.height
  };
  assert.ok(point.x >= r.left && point.x <= r.right && point.y >= r.top && point.y <= r.bottom,
    'mapped handle is outside the actual canvas: ' + JSON.stringify(point));
  return point;
}
function targetUrl(target, model) {
  if(target.kind==='file')return pathToFileURL(path.resolve(target.dir,model+'.html')).href;
  const url = new URL(target.baseUrl);
  url.searchParams.set('model', model);
  return url.toString();
}
function buildTargets(site) {
  const targets = [];
  const webBase = process.env.PHYSFORGE_AUDIT_WEB_URL?.trim();
  targets.push({
    id: 'web',
    kind: 'web',
    baseUrl: webBase || ((site?.origin??'http://127.0.0.1') + '/PhysForge/'),
    origin: new URL(webBase || ((site?.origin??'http://127.0.0.1') + '/PhysForge/')).origin
  });
  const dir=process.env.PHYSFORGE_AUDIT_FILE_DIR?.trim();
  if(dir)targets.push({id:'file',kind:'file',dir,origin:null});
  return process.env.PF_MECH_AUDIT_TARGET==='offline'?targets.filter(x=>x.kind==='file'):targets;
}
async function readCanvas(canvas, key) {
  return canvas.evaluate((el, datasetKey) => {
    const viewport = el.dataset[datasetKey + 'Viewport'];
    const rendered = el.dataset[datasetKey + 'Rendered'];
    return {
      viewport: viewport ? JSON.parse(viewport) : null,
      rendered: rendered ? JSON.parse(rendered) : null,
      rect: el.getBoundingClientRect().toJSON()
    };
  }, key);
}
async function screenshot(page, target, name, report) {
  const file = target.id + '-' + name + '.png';
  const bytes = await page.screenshot({ path: path.join(OUTPUT, file), animations: 'disabled' });
  report.images.push({ target: target.id, file, sha256: createHash('sha256').update(bytes).digest('hex') });
}
async function runCase(browser, target, testCase, report) {
  const offline=target.kind==='file', canvasId=offline?'sf-canvas':'simulation-canvas',sliderId=(offline?'sf-param-':'param-slider-')+testCase.param;
  const context = await browser.newContext({
    offline,
    viewport: { width: 1440, height: 900 },
    locale: 'zh-CN',
    serviceWorkers: 'block'
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const caseErrors = [];
  page.on('pageerror', error => caseErrors.push('pageerror: ' + error.message));
  page.on('request', request => {
    if (!/^https?:/.test(request.url())) return;
    const requestOrigin = new URL(request.url()).origin;
    if (target.kind === 'file' || requestOrigin !== target.origin) {
      caseErrors.push('external request: ' + request.url());
    }
  });
  const row = {
    target: target.id,
    model: testCase.model,
    preset: testCase.preset,
    gesture: testCase.id,
    status: 'HOLD'
  };
  try {
    await page.goto(targetUrl(target, testCase.model), { waitUntil: 'domcontentloaded' });
    if(!offline)await page.waitForFunction(model =>
      document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === model,
      testCase.model
    );
    const canvas = page.getByTestId(canvasId);
    await canvas.waitFor({ state: 'visible' });
    if(!offline)await page.getByTestId('preset-select').selectOption(testCase.preset);
    await page.waitForFunction(({key,canvasId}) => {
      const el = document.querySelector('[data-testid="'+canvasId+'"]');
      if (!el?.dataset[key + 'Viewport'] || !el.dataset[key + 'Rendered']) return false;
      return JSON.parse(el.dataset[key + 'Rendered']).t === 0;
    }, {key:testCase.key,canvasId});
    const before = await readCanvas(canvas, testCase.key);
    assert.equal(before.rendered?.t, 0, 'apparatus geometry edit must begin at initial state');
    const slider = page.getByTestId(sliderId);
    await slider.waitFor({ state: 'attached' });
    close('preset parameter ' + testCase.param, Number(await slider.inputValue()),
      testCase.id === 'm06-outer-dome-angle' ? 0.5 : 1.2, 1e-6);
    const from = viewportPoint(before, testCase.startWorld);
    const to = viewportPoint(before, testCase.endWorld);
    const hit = await page.evaluate(({ x, y }) =>
      document.elementFromPoint(x, y)?.getAttribute('data-testid'), from);
    assert.equal(hit, canvasId, 'initial apparatus handle is blocked by an overlay');
    await screenshot(page, target, testCase.id + '-before', report);
    await page.mouse.move(from.x, from.y);
    await page.waitForFunction(id=>getComputedStyle(document.querySelector('[data-testid="'+id+'"]')).cursor==='pointer',canvasId);
    await page.mouse.down();
    try {
      await page.mouse.move(to.x, to.y, { steps: 10 });
    } finally {
      await page.mouse.up();
    }
    await page.waitForFunction(({sliderId,expected})=>Math.abs(Number(document.querySelector('[data-testid="'+sliderId+'"]')?.value)-expected)<1e-6,{sliderId,expected:testCase.target});
    await page.waitForFunction(({key,canvasId,obsKey,target}) => {
      const el = document.querySelector('[data-testid="'+canvasId+'"]');
      const rendered = JSON.parse(el?.dataset[key + 'Rendered'] || 'null');
      return rendered?.t===0&&Math.abs(rendered[obsKey]-target)<1e-6;
    },{key:testCase.key,canvasId,obsKey:testCase.key==='vertical'?'thetaDeg':testCase.param,target:testCase.target});
    const after = await readCanvas(canvas, testCase.key);
    const d = after.rendered;
    assert.ok(d, 'missing independent rendered physics state');
    close('rendered parameter ' + testCase.param, Number(d[testCase.key==='vertical'?'thetaDeg':testCase.param]), testCase.target, 1e-6);
    if (testCase.id === 'm06-outer-dome-angle') {
      const theta = testCase.target * Math.PI / 180;
      const x = 1.6 * Math.sin(theta);
      const y = 1.6 * Math.cos(theta);
      const n = 9.8 * Math.cos(theta) - 0.01 * 0.01 / 1.6;
      close('mass-point x (m)', Number(d.x), x);
      close('mass-point y (m)', Number(d.y), y);
      close('normal force N (N)', Number(d.normalForceN), n);
      close('speed (m/s)', Number(d.speed), 0.01);
      close('derailed flag', Number(d.derailed), 0);
      row.oracle = {
        angleDeg: 10, xM: x, yM: y, normalForceN: n,
        law: 'N=m(g cos(theta)-v0^2/R), m=1 kg, R=1.6 m, v0=0.01 m/s, g=9.8 m/s^2'
      };
    } else {
      const expectedN = (2 * 40 * 0.8) / 3;
      const expectedA = 40 * 0.8 / 3 - 9.8 * Math.sin(30 * Math.PI / 180);
      close('contact force N (N)', Number(d.normalForceN), expectedN);
      close('m1 constrained acceleration a1 (m/s^2)', Number(d.a1), expectedA);
      close('m2 constrained acceleration a2 (m/s^2)', Number(d.a2), expectedA);
      close('initial gap (m)', Number(d.gap), 0);
      close('separated flag', Number(d.separated), 0);
      row.oracle = {
        initialCompM: 0.8, contactForceN: expectedN,
        acceleration1Mps2: expectedA, acceleration2Mps2: expectedA,
        law: 'N=(m2*k*x0-m1*F)/(m1+m2); a=k*x0/(m1+m2)-g sin(theta), m1=1 kg, m2=2 kg, k=40 N/m, F=0, theta=30 deg'
      };
    }
    assert.deepEqual(caseErrors, [], 'browser errors or unexpected network requests');
    row.status = 'PASS_SCOPED';
    row.actual = d;
    row.pointer = { from, to, canvasRect: after.rect };
    await screenshot(page, target, testCase.id + '-after', report);
  } catch (error) {
    row.error = String(error?.stack || error);
    row.browserErrors = caseErrors;
    try { await screenshot(page, target, testCase.id + '-HOLD', report); } catch { /* preserve the original failure */ }
  } finally {
    report.rows.push(row);
    await context.close();
  }
}
let site = null;
let browser = null;
const report = {
  sourceBase: SOURCE_BASE,
  sourceRevision: sourceRevision(),
  createdAt: new Date().toISOString(),
  targets: [],
  rows: [],
  images: [],
  fileTarget: 'NOT_CONFIGURED',
  errors: []
};
let failure = null;
try {
  fs.mkdirSync(OUTPUT, { recursive: true });
  if(!process.env.PHYSFORGE_AUDIT_WEB_URL?.trim()&&process.env.PF_MECH_AUDIT_TARGET!=='offline')site=await startDistServer();
  const targets = buildTargets(site);
  assert.ok(targets.length>0,'at least one configured browser target');
  report.targets = targets.map(target => ({
    id: target.id,
    kind: target.kind,
    base: target.kind === 'file' ? 'file://[configured standalone HTML]' : target.baseUrl
  }));
  if (targets.some(target => target.kind === 'file')) report.fileTarget = 'CONFIGURED';
  browser = await launchBrowser();
  for (const target of targets) {
    for (const testCase of cases) await runCase(browser, target, testCase, report);
  }
  const expectedRows = cases.length * targets.length;
  assert.equal(report.rows.length, expectedRows, 'all configured model/target rows must be recorded');
  assert.ok(report.rows.every(row => row.status === 'PASS_SCOPED'),
    'one or more browser direct-manipulation audits did not pass');
  report.overall = 'PASS_SCOPED';
} catch (error) {
  failure = error;
  report.errors.push(String(error?.stack || error));
  report.overall = 'HOLD';
} finally {
  if (browser) await browser.close();
  if (site?.server) await new Promise(resolve => site.server.close(resolve));
  fs.mkdirSync(OUTPUT, { recursive: true });
  fs.writeFileSync(path.join(OUTPUT, 'report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
}
if (failure) throw failure;
