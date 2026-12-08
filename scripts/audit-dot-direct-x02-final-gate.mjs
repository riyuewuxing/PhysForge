import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const requested = process.argv[2] ?? 'both';
if (!['both', 'web', 'offline'].includes(requested)) throw new Error('Usage: node scripts/audit-dot-direct-x02-final-gate.mjs [both|web|offline]');
const hosts = requested === 'both' ? ['web', 'offline'] : [requested];
const outRoot = 'artifacts/dot-direct-x02-final-gate';
const offlineHtml = path.resolve(process.env.PF_X02_FINAL_GATE_HTML ?? 'artifacts/direct-offline-html/x02-emf-voltmeter-across-source.html');
fs.mkdirSync(outRoot, { recursive: true });
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const report = {
  schema: 'physforge.dot-direct-x02-final-gate.v1',
  source: process.env.GITHUB_SHA ?? null,
  branch: process.env.GITHUB_REF_NAME ?? null,
  requested,
  offlineHtml: null,
  rows: [],
  images: [],
  errors: []
};

if (hosts.includes('offline')) {
  assert.ok(fs.existsSync(offlineHtml), 'Missing same-candidate standalone X02 HTML: ' + offlineHtml);
  const bytes = fs.readFileSync(offlineHtml);
  report.offlineHtml = { path: offlineHtml, bytes: bytes.length, sha256: hash(bytes) };
}

let site = null;
let browser = null;
const canvasId = host => host === 'web' ? 'simulation-canvas' : 'sf-canvas';
const readRendered = async (page, host) => page.getByTestId(canvasId(host)).evaluate(el => {
  if (!el.dataset.electricalErrorRendered) throw new Error('Missing X02 rendered-state dataset');
  return { data: JSON.parse(el.dataset.electricalErrorRendered), rect: el.getBoundingClientRect().toJSON() };
});
const waitMode = async (page, host, wiring = 'voltmeter-across-source') => {
  await page.waitForFunction(({ id, wiring }) => {
    const c = document.querySelector('[data-testid="' + id + '"]');
    if (!c?.dataset.electricalErrorRendered) return false;
    const d = JSON.parse(c.dataset.electricalErrorRendered);
    return d.mode === 'emf-inner-outer' && d.emfWiring === wiring;
  }, { id: canvasId(host), wiring }, { timeout: 12000 });
};
const closeTo = (actual, expected, tol, label) => {
  assert.ok(Number.isFinite(actual), label + ' is not finite: ' + actual);
  assert.ok(Math.abs(actual - expected) <= tol, label + ' expected ' + expected + ' ± ' + tol + ', got ' + actual);
};
const physicalOracle = d => d.emfWiring === 'voltmeter-across-source'
  ? { eFittedV: d.E * d.rV / (d.rV + d.r), rFittedOhm: d.r * d.rV / (d.rV + d.r) }
  : { eFittedV: d.E, rFittedOhm: d.r + d.rA };
const checkPhysicalFit = (d, label) => {
  const expected = physicalOracle(d);
  closeTo(d.emf.eFittedV, expected.eFittedV, 1e-6, label + ' independent E fit');
  closeTo(d.emf.rFittedOhm, expected.rFittedOhm, 1e-6, label + ' independent r fit');
  return expected;
};
const screenshot = async (page, host, name, report) => {
  const file = path.join(outRoot, host + '-' + name + '.png');
  const bytes = await page.screenshot({ path: file });
  report.images.push({ file, bytes: bytes.length, sha256: hash(bytes) });
};
const groupButton = (page, id) => page.getByTestId('direct-scalar-' + id);
const openPage = async (host, viewport, origin) => {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1, locale: 'zh-CN', serviceWorkers: 'block' });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  page.on('pageerror', e => report.errors.push({ host, type: 'pageerror', message: e.message }));
  page.on('request', r => {
    if (!/^https?:/.test(r.url())) return;
    if (!origin || !r.url().startsWith(origin + '/')) report.errors.push({ host, type: 'external-request', url: r.url() });
  });
  if (host === 'web') {
    await page.goto(origin + '/PhysForge/?model=exp-electrical-error-lab');
    await page.waitForFunction(() => document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === 'exp-electrical-error-lab');
    await page.getByTestId('preset-select').selectOption('emf-voltmeter-across-source');
  } else {
    await page.goto(pathToFileURL(offlineHtml).href);
  }
  await waitMode(page, host);
  return { context, page };
};
const ensureMainLayer = async (page, host, visible) => {
  const layer = page.getByTestId(host === 'web' ? 'x02-layer-main' : 'sf-layer-main');
  if (visible) {
    if (!(await layer.isChecked())) await layer.check();
  } else if (await layer.isChecked()) await layer.uncheck();
};
const assertGroupPlacedOverCanvas = async (page, host, id) => {
  const button = groupButton(page, id);
  await button.waitFor({ state: 'visible' });
  const b = await button.boundingBox();
  const canvas = await page.getByTestId(canvasId(host)).boundingBox();
  assert.ok(b && canvas, id + ' has no visible local editor or canvas');
  assert.ok(b.x >= canvas.x - 2 && b.y >= canvas.y - 2 && b.x + b.width <= canvas.x + canvas.width + 2 && b.y + b.height <= canvas.y + canvas.height + 2,
    id + ' is not positioned within the rendered X02 canvas');
};
const setLocalNumber = async (page, host, groupId, key, next, expectedAttrs) => {
  await assertGroupPlacedOverCanvas(page, host, groupId);
  await groupButton(page, groupId).click();
  const input = page.getByTestId('direct-scalar-value-' + key);
  await input.waitFor({ state: 'visible' });
  for (const [name, expected] of Object.entries(expectedAttrs)) assert.equal(await input.getAttribute(name), String(expected), key + ' declared ' + name);
  await input.fill(String(next));
  await input.press('Enter');
};
const runHost = async (host, viewport, exercise = false) => {
  let context = null;
  let page = null;
  try {
    const origin = host === 'web' ? site.origin : null;
    ({ context, page } = await openPage(host, viewport, origin));
    await ensureMainLayer(page, host, true);
    await assertGroupPlacedOverCanvas(page, host, 'emf-ammeter-resistance');
    await assertGroupPlacedOverCanvas(page, host, 'emf-voltmeter-resistance');

    if (exercise) {
      await ensureMainLayer(page, host, false);
      assert.equal(await groupButton(page, 'emf-ammeter-resistance').isVisible(), false, 'Main-layer hide must hide object-local editor');
      assert.equal(await groupButton(page, 'emf-voltmeter-resistance').isVisible(), false, 'Main-layer hide must hide object-local editor');
      await ensureMainLayer(page, host, true);
      await assertGroupPlacedOverCanvas(page, host, 'emf-ammeter-resistance');

      const wiringSelect = host === 'web' ? page.locator('#param-emfWiring') : page.getByTestId('sf-param-emfWiring');
      const changes = [
        { wiring: 'voltmeter-across-source', key: 'rAmmeterOhm', next: 0.8, group: 'emf-ammeter-resistance', attrs: { min: 0.05, max: 2, step: 0.1 } },
        { wiring: 'voltmeter-across-source', key: 'rVoltmeterOhm', next: 250, group: 'emf-voltmeter-resistance', attrs: { min: 20, max: 3000, step: 50 } },
        { wiring: 'ammeter-in-series', key: 'rAmmeterOhm', next: 1.1, group: 'emf-ammeter-resistance', attrs: { min: 0.05, max: 2, step: 0.1 } },
        { wiring: 'ammeter-in-series', key: 'rVoltmeterOhm', next: 300, group: 'emf-voltmeter-resistance', attrs: { min: 20, max: 3000, step: 50 } }
      ];
      for (const c of changes) {
        const current = (await readRendered(page, host)).data;
        if (current.emfWiring !== c.wiring) {
          await wiringSelect.selectOption(c.wiring);
          await waitMode(page, host, c.wiring);
        }
        await assertGroupPlacedOverCanvas(page, host, c.group);
        await setLocalNumber(page, host, c.group, c.key, c.next, c.attrs);
        await page.waitForFunction(({ id, key, value }) => {
          const d = JSON.parse(document.querySelector('[data-testid="' + id + '"]')?.dataset.electricalErrorRendered || 'null');
          return d && Math.abs(Number(d[key]) - value) < 1e-9;
        }, { id: canvasId(host), key: c.key === 'rAmmeterOhm' ? 'rA' : 'rV', value: c.next }, { timeout: 10000 });
        const actual = (await readRendered(page, host)).data;
        const expected = checkPhysicalFit(actual, host + ' ' + c.wiring + ' ' + c.key);
        report.rows.push({
          host, viewport, wiring: c.wiring, input: c.key, entered: c.next,
          expectedFit: expected, actualFit: { eFittedV: actual.emf.eFittedV, rFittedOhm: actual.emf.rFittedOhm },
          actualInputs: { E: actual.E, r: actual.r, rA: actual.rA, rV: actual.rV, t: actual.t },
          status: 'PASS_SCOPED'
        });
      }
      await screenshot(page, host, 'meters-both-topologies', report);

      const play = page.getByTestId(host === 'web' ? 'btn-play-pause' : 'sf-play-pause');
      await play.click();
      await page.waitForFunction(id => {
        const d = JSON.parse(document.querySelector('[data-testid="' + id + '"]')?.dataset.electricalErrorRendered || 'null');
        return d && d.t > 0.05;
      }, canvasId(host), { timeout: 5000 });
      await play.click();
      await page.waitForFunction(() => {
        const g = document.querySelector('[data-scalar-group="emf-ammeter-resistance"]');
        return !g || g.hidden;
      }, null, { timeout: 5000 });
      const reset = host === 'web' ? page.getByTestId('btn-reset') : page.getByRole('button', { name: '复位' }).first();
      await reset.click();
      await page.waitForFunction(id => {
        const d = JSON.parse(document.querySelector('[data-testid="' + id + '"]')?.dataset.electricalErrorRendered || 'null');
        const g = document.querySelector('[data-scalar-group="emf-ammeter-resistance"]');
        return d && Math.abs(d.t) < 1e-9 && g && !g.hidden;
      }, canvasId(host), { timeout: 10000 });
      report.rows.push({ host, viewport, scope: 'initial-state lock and reset recovery', status: 'PASS_SCOPED' });
    } else {
      await screenshot(page, host, 'meter-controls-' + viewport.width + 'x' + viewport.height, report);
      report.rows.push({ host, viewport, scope: 'both meter controls visible inside same-candidate X02 canvas', status: 'PASS_SCOPED' });
    }
    await context.close();
    context = null;
  } catch (error) {
    report.rows.push({ host, viewport, status: 'HOLD', error: String(error?.stack ?? error) });
    if (page) try { await screenshot(page, host, 'HOLD-' + viewport.width + 'x' + viewport.height, report); } catch {}
    if (context) await context.close();
  }
};
try {
  site = hosts.includes('web') ? await startDistServer() : null;
  browser = await launchBrowser();
  for (const host of hosts) await runHost(host, { width: 1440, height: 900 }, true);
  if (hosts.includes('web')) await runHost('web', { width: 1024, height: 768 }, false);
  if (hosts.includes('offline')) await runHost('offline', { width: 3840, height: 2160 }, false);
  const expected = hosts.length * 5 + hosts.length;
  assert.equal(report.rows.length, expected, 'Each host/viewport/scalar/state gate must leave a durable result row');
  assert.ok(report.rows.every(row => row.status === 'PASS_SCOPED'), 'One or more X02 meter-local controls are held');
  assert.deepEqual(report.errors, [], 'Unexpected external network request or browser exception');
  if (requested === 'both') report.parity = 'same candidate; two E/r topologies; Web and disconnected file://';
  report.result = 'PASS_SCOPED_ONLY_FOR_NEW_E_R_METER_SCALARS';
} catch (error) {
  report.result = 'HOLD';
  report.fatal = String(error?.stack ?? error);
  throw error;
} finally {
  fs.writeFileSync(path.join(outRoot, 'report.json'), JSON.stringify(report, null, 2));
  if (browser) await browser.close();
  if (site) await new Promise(resolve => site.server.close(resolve));
}