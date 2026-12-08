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
  let layer;
  if (host === 'web') {
    const panel = page.getByTestId('right-control-panel');
    const disclosure = panel.locator('details').filter({ hasText: '更多参数与图层' }).first();
    await disclosure.waitFor({ state: 'attached' });
    if (!(await disclosure.evaluate(el => el.open))) await disclosure.locator('summary').click();
    layer = disclosure.getByRole('checkbox', { name: 'MNA 误差曲线 / 刻度尺视图', exact: true });
  } else {
    layer = page.getByTestId('sf-layer-main');
  }
  await layer.waitFor({ state: 'visible' });
  if (visible) { if (!(await layer.isChecked())) await layer.check(); }
  else if (await layer.isChecked()) await layer.uncheck();
  return { checked: await layer.isChecked(), control: host === 'web' ? 'RightControlPanel > 更多参数与图层' : 'sf-x02-layers/sf-layer-main' };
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
  const input = page.getByTestId('direct-scalar-value-' + key);
  if (!(await input.isVisible())) await groupButton(page, groupId).click();
  await input.waitFor({ state: 'visible' });
  for (const [name, expected] of Object.entries(expectedAttrs)) assert.equal(await input.getAttribute(name), String(expected), key + ' declared ' + name);
  await input.fill(String(next));
  const nativeValidity = await input.evaluate(el => ({ value: el.value, min: el.min, max: el.max, step: el.step,
    valid: el.checkValidity(), stepMismatch: el.validity.stepMismatch, rangeUnderflow: el.validity.rangeUnderflow,
    rangeOverflow: el.validity.rangeOverflow, badInput: el.validity.badInput }));
  assert.ok(nativeValidity.valid, key + ' rejected by native number-input constraints: ' + JSON.stringify(nativeValidity));
  await input.press('Enter');
  return nativeValidity;
};
const inspectDom = async (page, host) => page.evaluate(id => {
  const canvas = document.querySelector('[data-testid="' + id + '"]');
  const rect = el => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; };
  let rendered = null; try { rendered = JSON.parse(canvas?.dataset.electricalErrorRendered || 'null'); } catch {}
  return {
    url: location.href, title: document.title,
    canvas: canvas ? { rect: rect(canvas), modelId: canvas.dataset.modelId, rendered } : null,
    layerControls: [...document.querySelectorAll('input[type="checkbox"]')].map(el => ({ checked: el.checked,
      label: el.labels?.[0]?.textContent?.trim() || el.getAttribute('aria-label'), testId: el.getAttribute('data-testid'), rect: rect(el) })),
    groups: [...document.querySelectorAll('[data-scalar-group]')].map(el => ({ id: el.getAttribute('data-scalar-group'), hidden: el.hidden,
      display: getComputedStyle(el).display, visibility: getComputedStyle(el).visibility, rect: rect(el) })),
    inputs: [...document.querySelectorAll('input[data-testid^="direct-scalar-value-"]')].map(el => ({ testId: el.getAttribute('data-testid'), value: el.value,
      min: el.min, max: el.max, step: el.step, valid: el.checkValidity(), stepMismatch: el.validity.stepMismatch })),
    bodyText: document.body.innerText.slice(0, 1800)
  };
}, canvasId(host));
const exerciseScopes = [
  'main-layer hide/show suppresses and restores both meter-local editors',
  'meter edit: voltmeter-across-source / rAmmeterOhm',
  'meter edit: voltmeter-across-source / rVoltmeterOhm',
  'meter edit: ammeter-in-series / rAmmeterOhm',
  'meter edit: ammeter-in-series / rVoltmeterOhm',
  'initial-state lock and reset recovery'
];
const recordGate = async (page, host, viewport, scope, action) => {
  try { const details = await action(); report.rows.push({ host, viewport, scope, ...(details || {}), status: 'PASS_SCOPED' }); }
  catch (error) {
    let after = null;
    try { after = await inspectDom(page, host); } catch (snapshotError) { after = { snapshotError: String(snapshotError?.stack ?? snapshotError) }; }
    report.rows.push({ host, viewport, scope, status: 'HOLD', error: String(error?.stack ?? error), after });
  }
};
const addMissingHostGates = async (host, viewport, scopes, error, page) => {
  let after = null;
  if (page) try { after = await inspectDom(page, host); } catch (snapshotError) { after = { snapshotError: String(snapshotError?.stack ?? snapshotError) }; }
  for (const scope of scopes) if (!report.rows.some(row => row.host === host && row.viewport?.width === viewport.width && row.viewport?.height === viewport.height && row.scope === scope))
    report.rows.push({ host, viewport, scope, status: 'HOLD', error: String(error?.stack ?? error), after });
};
const runHost = async (host, viewport, exercise = false) => {
  let context = null, page = null;
  const viewScope = 'both meter-local controls visible and anchored inside the same-candidate X02 canvas';
  const requiredScopes = exercise ? exerciseScopes : [viewScope];
  try {
    const origin = host === 'web' ? site.origin : null;
    ({ context, page } = await openPage(host, viewport, origin));
    if (exercise) {
      await recordGate(page, host, viewport, exerciseScopes[0], async () => {
        await ensureMainLayer(page, host, true);
        await groupButton(page, 'emf-ammeter-resistance').waitFor({ state: 'visible' });
        await groupButton(page, 'emf-voltmeter-resistance').waitFor({ state: 'visible' });
        const hidden = await ensureMainLayer(page, host, false);
        await groupButton(page, 'emf-ammeter-resistance').waitFor({ state: 'hidden' });
        await groupButton(page, 'emf-voltmeter-resistance').waitFor({ state: 'hidden' });
        const restored = await ensureMainLayer(page, host, true);
        await groupButton(page, 'emf-ammeter-resistance').waitFor({ state: 'visible' });
        await groupButton(page, 'emf-voltmeter-resistance').waitFor({ state: 'visible' });
        return { hiddenLayer: hidden, restoredLayer: restored, bothEditorsHiddenAndRestored: true };
      });
      const wiringSelect = host === 'web' ? page.locator('#param-emfWiring') : page.getByTestId('sf-param-emfWiring');
      const changes = [
        { wiring: 'voltmeter-across-source', key: 'rAmmeterOhm', next: 0.85, group: 'emf-ammeter-resistance', attrs: { min: 0.05, max: 2, step: 0.05 } },
        { wiring: 'voltmeter-across-source', key: 'rVoltmeterOhm', next: 270, group: 'emf-voltmeter-resistance', attrs: { min: 20, max: 3000, step: 10 } },
        { wiring: 'ammeter-in-series', key: 'rAmmeterOhm', next: 1.15, group: 'emf-ammeter-resistance', attrs: { min: 0.05, max: 2, step: 0.05 } },
        { wiring: 'ammeter-in-series', key: 'rVoltmeterOhm', next: 320, group: 'emf-voltmeter-resistance', attrs: { min: 20, max: 3000, step: 10 } }
      ];
      for (const c of changes) {
        const scope = 'meter edit: ' + c.wiring + ' / ' + c.key;
        await recordGate(page, host, viewport, scope, async () => {
          const current = (await readRendered(page, host)).data;
          if (current.emfWiring !== c.wiring) { await wiringSelect.selectOption(c.wiring); await waitMode(page, host, c.wiring); }
          const layer = await ensureMainLayer(page, host, true);
          await assertGroupPlacedOverCanvas(page, host, c.group);
          const nativeValidity = await setLocalNumber(page, host, c.group, c.key, c.next, c.attrs);
          await page.waitForFunction(({ id, key, value }) => {
            const d = JSON.parse(document.querySelector('[data-testid="' + id + '"]')?.dataset.electricalErrorRendered || 'null');
            return d && Math.abs(Number(d[key]) - value) < 1e-9;
          }, { id: canvasId(host), key: c.key === 'rAmmeterOhm' ? 'rA' : 'rV', value: c.next }, { timeout: 10000 });
          const actual = (await readRendered(page, host)).data;
          const expected = checkPhysicalFit(actual, host + ' ' + c.wiring + ' ' + c.key);
          return { entered: c.next, nativeValidity, layer,
            actualInputs: { E: actual.E, r: actual.r, rA: actual.rA, rV: actual.rV, t: actual.t },
            expectedFit: expected, actualFit: { eFittedV: actual.emf.eFittedV, rFittedOhm: actual.emf.rFittedOhm } };
        });
      }
      await recordGate(page, host, viewport, exerciseScopes[5], async () => {
        const play = page.getByTestId(host === 'web' ? 'btn-play-pause' : 'sf-play-pause');
        await play.click();
        await page.waitForFunction(id => { const d = JSON.parse(document.querySelector('[data-testid="' + id + '"]')?.dataset.electricalErrorRendered || 'null'); return d && d.t > 0.05; }, canvasId(host), { timeout: 5000 });
        await groupButton(page, 'emf-ammeter-resistance').waitFor({ state: 'hidden' });
        await groupButton(page, 'emf-voltmeter-resistance').waitFor({ state: 'hidden' });
        await play.click();
        const reset = host === 'web' ? page.getByTestId('btn-reset') : page.getByRole('button', { name: '复位' }).first();
        await reset.click();
        await page.waitForFunction(id => { const d = JSON.parse(document.querySelector('[data-testid="' + id + '"]')?.dataset.electricalErrorRendered || 'null'); return d && Math.abs(d.t) < 1e-9; }, canvasId(host), { timeout: 10000 });
        await groupButton(page, 'emf-ammeter-resistance').waitFor({ state: 'visible' });
        await groupButton(page, 'emf-voltmeter-resistance').waitFor({ state: 'visible' });
        const actual = (await readRendered(page, host)).data;
        return { afterReset: { t: actual.t, wiring: actual.emfWiring, rA: actual.rA, rV: actual.rV }, hiddenDuringRun: true, editorsRestoredAtInitialState: true };
      });
      await screenshot(page, host, 'meters-both-topologies', report);
    } else {
      await recordGate(page, host, viewport, viewScope, async () => {
        const layer = await ensureMainLayer(page, host, true);
        await assertGroupPlacedOverCanvas(page, host, 'emf-ammeter-resistance');
        await assertGroupPlacedOverCanvas(page, host, 'emf-voltmeter-resistance');
        return { layer };
      });
      await screenshot(page, host, 'meter-controls-' + viewport.width + 'x' + viewport.height, report);
    }
  } catch (error) {
    report.errors.push({ host, type: 'host-harness', message: String(error?.stack ?? error) });
    await addMissingHostGates(host, viewport, requiredScopes, error, page);
    if (page) try { await screenshot(page, host, 'HOLD-' + viewport.width + 'x' + viewport.height, report); } catch {}
  } finally { if (context) await context.close(); }
};
try {
  site = hosts.includes('web') ? await startDistServer() : null;
  browser = await launchBrowser();
  for (const host of hosts) await runHost(host, { width: 1440, height: 900 }, true);
  if (hosts.includes('web')) await runHost('web', { width: 1024, height: 768 }, false);
  if (hosts.includes('offline')) report.rows.push({
    host: 'offline', viewport: { width: 3840, height: 2160 },
    scope: 'large offline local-editor visibility spot (reused; not rerun)', status: 'REUSED_PRIOR_SCOPED_PASS',
    evidence: { runId: 48074803594, runUrl: 'https://github.com/riyuewuxing/PhysForge/actions/runs/48074803594',
      sourceCommit: '0f956a9148b5c457b5b4748b61d418bc70b05e30', artifactId: 16174786396,
      artifactUrl: 'https://github.com/riyuewuxing/PhysForge/actions/runs/48074803594/artifacts/16174786396',
      archiveSha256: '6269a0764171a05b29f57282182742b1858678a16d7c1d356ad3c89de18a9233',
      reuseBasis: 'R221-R225 changed test/workflow/docs paths only; candidate changes X02 step metadata, not layout, anchors, visibility, or rendering.' }
  });
  const expectedRows = hosts.length * exerciseScopes.length + Number(hosts.includes('web')) + Number(hosts.includes('offline'));
  assert.equal(report.rows.length, expectedRows, 'Every host/viewport/subgate must leave a durable result row');
  assert.ok(report.rows.every(row => row.status === 'PASS_SCOPED' || row.status === 'REUSED_PRIOR_SCOPED_PASS'), 'One or more X02 meter-local subgates are held');
  assert.deepEqual(report.errors, [], 'Unexpected external network request, host setup failure, or browser exception');
  if (requested === 'both') report.parity = 'same candidate; both E/r topologies; Web and disconnected file://; large offline visibility reused from verified R220';
  report.result = 'PASS_SCOPED_ONLY_FOR_NEW_E_R_METER_SCALARS';
} catch (error) { report.result = 'HOLD'; report.fatal = String(error?.stack ?? error); throw error; }
finally {
  fs.writeFileSync(path.join(outRoot, 'report.json'), JSON.stringify(report, null, 2));
  if (browser) await browser.close();
  if (site) await new Promise(resolve => site.server.close(resolve));
}
