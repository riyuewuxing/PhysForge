import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer, selectPreset } from './visual-audit.mjs';

const MODEL = 'mech-conical-turntable';
const PRESET = 'turntable-balanced';
const BASE = '6d87808f01745bd931c906cb6ebe39badfb5df7a';
const GITHUB_SHA = process.env.GITHUB_SHA ?? '';
assert.match(GITHUB_SHA, /^[a-f0-9]{40}$/, 'run must identify the exact full checkout SHA');

const PINS = {
  'simulations/mech-conical-turntable/engine.ts': 'ad3ee9ea7f677aa238abfbea9b375034755ae83f',
  'simulations/mech-conical-turntable/plugin.ts': 'd7fcabfc4be4132660e06b0ee970d175da068ea2',
  'simulations/mech-conical-turntable/presets.ts': 'b36fb867aca047ac2641040b9cf430d0a16a912d',
  'packages/physics-core/src/units/index.ts': '09ec52faa39161c005d74ece6d6f991b726c88fe',
  'apps/web/src/components/DirectScalarControls.tsx': 'ecaa74fd710cc2bfd2ca9d33a8425302ed532eb8',
  'apps/web/src/components/SimulationStage.tsx': 'a4458f5507ebefcc59c9431e13f552b9f2972bbb',
  'apps/web/src/components/RightControlPanel.tsx': '6a77cc6b45bfec5e07f01f0f8d90fcad9baa3730',
  'apps/singlefile-exporter/src/SingleFileApp.tsx': 'a8d6c2cbb24f8426cd4c04c4c7a4058a746b5cd2',
  'apps/singlefile-exporter/export.mjs': '0e8099e5bec793ccf75c72a2d57f983a6eec17bc',
  'scripts/visual-audit.mjs': 'd16be8bfe52288d66dd30804c570b8ebee7d2c45'
};
for (const [file, expected] of Object.entries(PINS)) {
  const got = spawnSync('git', ['rev-parse', 'HEAD:' + file], { encoding: 'utf8' });
  assert.equal(got.status, 0, 'cannot resolve source pin ' + file + ': ' + got.stderr);
  assert.equal(got.stdout.trim(), expected, 'source changed since scoped receipt: ' + file);
}

const out = path.resolve('artifacts/dot-direct-m07-balanced-static');
fs.mkdirSync(out, { recursive: true });
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const report = {
  task: 'M07 turntable-balanced only; classroom ideal static co-rotation at t=0',
  base: BASE,
  source: GITHUB_SHA,
  model: MODEL,
  preset: PRESET,
  scope: 'Authentic object-local omega scalar 4.0→4.2 rad/s on both Web and disconnected file hosts; independent bilateral static-tension/friction interval and exact balanced D=0 contract. No timestep, run, breakout, release, flight, hardware, or other M07 preset.',
  sourcePins: PINS,
  status: 'PENDING',
  export: null,
  hosts: []
};
const near = (actual, expected, label, tolerance = 1e-8) => {
  assert.ok(Number.isFinite(actual), label + ' is not finite: ' + actual);
  assert.ok(Math.abs(actual - expected) <= tolerance, label + ': ' + actual + ' != ' + expected);
};
function oracle(omega) {
  const mA = 2.5, rA = 0.6, mB = 1, rB = 1.5, mu = 0.3, g = 9.8;
  const QA = mA * omega ** 2 * rA, QB = mB * omega ** 2 * rB;
  const capA = mu * mA * g, capB = mu * mB * g;
  const lower = Math.max(0, QA - capA, QB - capB);
  const upper = Math.min(QA + capA, QB + capB);
  assert.ok(lower <= upper, 'independent common-tension interval is empty');
  const T = lower;
  const inwardA = QA - T, inwardB = QB - T;
  assert.ok(inwardA >= -1e-9 && inwardB >= -1e-9);
  assert.ok(Math.abs(inwardA) <= capA + 1e-9 && Math.abs(inwardB) <= capB + 1e-9);
  return { D: mB * rB - mA * rA, QA, QB, capA, capB, lower, upper, T, inwardA, inwardB };
}
function verifyState(state, omega, label) {
  const expected = oracle(omega);
  near(expected.D, 0, label + ' balanced mass-radius product');
  near(state.t, 0, label + ' time stays at initial state');
  assert.equal(state.mode, 'turntable-dual', label + ' mode');
  assert.equal(state.slippingOut, 0, label + ' no static-slip loss');
  assert.equal(state.terminal, 0, label + ' no terminal event');
  near(state.rA, 0.6, label + ' actual radius A');
  near(state.rB, 1.5, label + ' actual radius B');
  near(state.relativeSpeed, 0, label + ' rigid co-rotation at rest in disk frame');
  near(state.staticTMin, expected.lower, label + ' actual lower common-tension bound');
  near(state.staticTMax, expected.upper, label + ' actual upper common-tension bound');
  near(state.tensionN, expected.T, label + ' selected actual tension');
  near(state.frictionAN, expected.inwardA, label + ' signed inward friction A');
  near(state.frictionBN, expected.inwardB, label + ' signed inward friction B');
  near(state.tensionN + state.frictionAN, expected.QA, label + ' A centripetal force balance');
  near(state.tensionN + state.frictionBN, expected.QB, label + ' B centripetal force balance');
  return expected;
}
function readNumber(text, label) {
  const value = Number(String(text).trim().split(/\s+/)[0]);
  assert.ok(Number.isFinite(value), label + ' displayed value is not numeric: ' + text);
  return value;
}
const exit = spawnSync(process.execPath, [
  'apps/singlefile-exporter/export.mjs', '--model', MODEL, '--preset', PRESET,
  '--out', path.join(out, PRESET + '.html')
], { encoding: 'utf8', timeout: 180000, maxBuffer: 8 * 1024 * 1024 });
assert.ok(!exit.error && exit.status === 0, 'standalone export failed: ' + String(exit.error || exit.stderr || exit.stdout).slice(-2400));
const html = path.join(out, PRESET + '.html');
const htmlBytes = fs.readFileSync(html);
report.export = { file: path.basename(html), bytes: htmlBytes.length, sha256: sha256(htmlBytes) };

const site = await startDistServer();
const browser = await launchBrowser();
try {
  for (const fileHost of [false, true]) {
    const host = fileHost ? 'file' : 'web';
    const canvasId = fileHost ? 'sf-canvas' : 'simulation-canvas';
    const readoutPrefix = fileHost ? 'sf-turntable-' : 'turntable-';
    const sliderId = fileHost ? 'sf-param-omega' : 'param-slider-omega';
    const row = { host, status: 'HOLD', screenshots: [], blockedHttp: [], pageErrors: [] };
    report.hosts.push(row);
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 1,
      locale: 'zh-CN',
      offline: fileHost,
      serviceWorkers: 'block'
    });
    await context.route('**/*', async route => {
      const url = route.request().url();
      if (/^https?:/i.test(url) && (fileHost || !url.startsWith(site.origin + '/'))) {
        row.blockedHttp.push(url);
        await route.abort();
      } else {
        await route.continue();
      }
    });
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    page.on('pageerror', error => row.pageErrors.push(String(error)));
    const canvas = page.getByTestId(canvasId);
    const read = async () => canvas.evaluate(element => JSON.parse(element.dataset.turntableRendered || 'null'));
    async function snap(name) {
      const filename = host + '-' + name + '.png';
      const bytes = await page.screenshot({ path: path.join(out, filename) });
      row.screenshots.push({ file: filename, bytes: bytes.length, sha256: sha256(bytes) });
    }
    try {
      await page.goto(fileHost ? pathToFileURL(html).href : site.origin + '/PhysForge/?model=' + MODEL);
      if (fileHost) {
        await page.getByTestId('sf-toggle-parameters').click();
      } else {
        await page.waitForFunction(model => document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === model, MODEL);
        await selectPreset(page, PRESET, true);
      }
      await page.waitForFunction(id => {
        const element = document.querySelector('[data-testid="' + id + '"]');
        const value = JSON.parse(element?.dataset.turntableRendered || 'null');
        return value?.mode === 'turntable-dual' && value?.t === 0 && value?.slippingOut === 0;
      }, canvasId);
      const authored = await read();
      row.authored = authored;
      row.authoredOracle = verifyState(authored, 4, host + ' authored stock');
      const authoredParams = { omega: '4', massA: '2.5', massB: '1', radiusA: '0.6', radiusB: '1.5', mu: '0.3' };
      for (const [key, expected] of Object.entries(authoredParams)) {
        const locator = page.getByTestId((fileHost ? 'sf-param-' : 'param-slider-') + key);
        assert.equal(await locator.inputValue(), expected, host + ' authored inspector parameter ' + key);
      }
      const readout = async key => (await page.getByTestId(readoutPrefix + key).innerText()).trim();
      for (const [key, expected] of Object.entries({
        tensionN: row.authoredOracle.T, frictionAN: row.authoredOracle.inwardA,
        frictionBN: row.authoredOracle.inwardB, staticTMin: row.authoredOracle.lower,
        staticTMax: row.authoredOracle.upper
      })) near(readNumber(await readout(key), host + ' authored readout ' + key), expected, host + ' authored visible ' + key, 0.00051);
      assert.match(await readout('omega2'), /不存在/);
      assert.match(await readout('omega3'), /不存在/);
      assert.match(await page.getByTestId(fileHost ? 'sf-turntable-readouts' : 'turntable-readouts').innerText(), /共转/);
      await snap('authored-t0');

      await page.evaluate(() => {
        window.__m07BalancedEvents = [];
        for (const type of ['click', 'input', 'keydown', 'submit']) {
          document.addEventListener(type, event => {
            window.__m07BalancedEvents.push({
              type, trusted: event.isTrusted, key: event.key ?? null,
              testId: event.target?.getAttribute?.('data-testid') ?? null,
              tag: event.target?.tagName ?? null
            });
          }, true);
        }
      });
      const trigger = page.getByTestId('direct-scalar-turntable-operating-conditions');
      await trigger.waitFor({ state: 'visible' });
      const hit = await trigger.evaluate((element, id) => {
        const rect = element.getBoundingClientRect();
        const x = rect.left + rect.width / 2, y = rect.top + rect.height / 2;
        const target = document.elementFromPoint(x, y);
        const canvas = document.querySelector('[data-testid="' + id + '"]');
        const bounds = canvas?.getBoundingClientRect();
        return {
          rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
          center: { x, y },
          centerHitsExactButton: target === element,
          centerWithinVisibleCanvas: Boolean(bounds && x >= bounds.left && x <= bounds.right && y >= bounds.top && y <= bounds.bottom),
          canvasBounds: bounds ? { x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height } : null,
          hitTag: target?.tagName ?? null,
          hitTestId: target?.getAttribute?.('data-testid') ?? null
        };
      }, canvasId);
      row.triggerHit = hit;
      assert.ok(hit.rect.width > 0 && hit.rect.height >= 30, host + ' local scalar trigger geometry');
      assert.equal(hit.centerHitsExactButton, true, host + ' scalar trigger center is not the visible native button');
      assert.equal(hit.centerWithinVisibleCanvas, true, host + ' scalar trigger is outside the visible drawing canvas');
      await trigger.click();
      assert.equal(await trigger.getAttribute('aria-expanded'), 'true', host + ' scalar group did not open');
      const field = page.getByTestId('direct-scalar-value-omega');
      await field.waitFor({ state: 'visible' });
      near(Number(await field.inputValue()), 4, host + ' local scalar actual authored omega');
      await field.fill('4.2');
      assert.equal(await field.evaluate(element => element.checkValidity()), true, host + ' omega violates native numeric bounds/step');
      await field.press('Enter');
      await field.waitFor({ state: 'hidden' });
      await page.waitForFunction(id => {
        const element = document.querySelector('[data-testid="' + id + '"]');
        const value = JSON.parse(element?.dataset.turntableRendered || 'null');
        return value?.mode === 'turntable-dual' && value?.t === 0 &&
          Math.abs(value?.staticTMin - 23.52) < 1e-7 &&
          Math.abs(value?.staticTMax - 29.4) < 1e-7;
      }, canvasId);
      const edited = await read();
      row.edited = edited;
      row.editedOracle = verifyState(edited, 4.2, host + ' edited stock');
      for (const key of ['xA', 'yA', 'xB', 'yB', 'ropeLength']) near(edited[key], authored[key], host + ' unchanged geometry ' + key);
      assert.equal(await page.getByTestId(sliderId).inputValue(), '4.2', host + ' inspector did not synchronize actual local scalar edit');
      const enteredEvents = await page.evaluate(() => window.__m07BalancedEvents);
      row.nativeEvents = enteredEvents;
      assert.ok(enteredEvents.some(event => event.type === 'input' && event.trusted && event.testId === 'direct-scalar-value-omega'), host + ' lacks real trusted local input event');
      assert.ok(enteredEvents.some(event => event.type === 'keydown' && event.trusted && event.key === 'Enter' && event.testId === 'direct-scalar-value-omega'), host + ' lacks real trusted keyboard commit');
      await page.waitForFunction(id => {
        const element = document.querySelector('[data-testid="' + id + '"]');
        return JSON.parse(element?.dataset.turntableRendered || 'null')?.t === 0;
      }, canvasId);
      assert.deepEqual(row.blockedHttp, [], host + ' attempted external HTTP');
      assert.deepEqual(row.pageErrors, [], host + ' page errors');
      for (const [key, expected] of Object.entries({
        tensionN: row.editedOracle.T, frictionAN: row.editedOracle.inwardA,
        frictionBN: row.editedOracle.inwardB, staticTMin: row.editedOracle.lower,
        staticTMax: row.editedOracle.upper
      })) near(readNumber(await readout(key), host + ' edited readout ' + key), expected, host + ' edited visible ' + key, 0.00051);
      assert.match(await readout('omega2'), /不存在/);
      assert.match(await readout('omega3'), /不存在/);
      assert.match(await page.getByTestId(fileHost ? 'sf-turntable-readouts' : 'turntable-readouts').innerText(), /共转/);
      await snap('native-omega-4p2-t0');
      row.status = 'PASS_SCOPED';
    } catch (error) {
      row.error = String(error?.stack ?? error);
      try { await snap('hold'); } catch {}
    } finally {
      await context.close();
    }
  }
  if (report.hosts.length === 2 && report.hosts.every(host => host.status === 'PASS_SCOPED')) report.status = 'PASS_SCOPED';
  else report.status = 'HOLD';
} finally {
  const bytes = Buffer.from(JSON.stringify(report, null, 2) + '\n');
  fs.writeFileSync(path.join(out, 'report.json'), bytes);
  fs.writeFileSync(path.join(out, 'report.json.sha256'), sha256(bytes) + '  report.json\n');
  await browser.close();
  await new Promise(resolve => site.server.close(resolve));
}
console.log(JSON.stringify({ status: report.status, hosts: report.hosts.map(host => ({ host: host.host, status: host.status, error: host.error ?? null })) }));
if (report.status !== 'PASS_SCOPED') process.exitCode = 1;
