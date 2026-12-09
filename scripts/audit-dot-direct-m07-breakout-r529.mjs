import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer, selectPreset } from './visual-audit.mjs';

const MODEL = 'mech-conical-turntable';
const PRESET = 'turntable-breakout';
const BASE = '6d87808f01745bd931c906cb6ebe39badfb5df7a';
const GITHUB_SHA = process.env.GITHUB_SHA ?? '';
assert.match(GITHUB_SHA, /^[a-f0-9]{40}$/, 'run must identify the exact full checkout SHA');

const PINS = {
  'simulations/mech-conical-turntable/engine.ts': 'ad3ee9ea7f677aa238abfbea9b375034755ae83f',
  'simulations/mech-conical-turntable/plugin.ts': 'd7fcabfc4be4132660e06b0ee970d175da068ea2',
  'simulations/mech-conical-turntable/presets.ts': 'b36fb867aca047ac2641040b9cf430d0a16a912d',
  'packages/physics-core/src/units/index.ts': '09ec52faa39161c005d74ece6d6f991b726c88fe',
  'apps/web/src/components/DirectScalarControls.tsx': 'ecaa74fd710cc2bfd2ca9d33a8425302ed532eb8',
  'apps/web/src/components/SimulationStage.tsx': '43f77395234a3bdb571c3477398b4ff2d3c4c285',
  'apps/web/src/components/RightControlPanel.tsx': '6a77cc6b45bfec5e07f01f0f8d90fcad9baa3730',
  'apps/singlefile-exporter/src/SingleFileApp.tsx': 'de6afde3a90260d9d6d403c7b61e6f9c2735fc1e',
  'apps/singlefile-exporter/export.mjs': '0e8099e5bec793ccf75c72a2d57f983a6eec17bc',
  'scripts/visual-audit.mjs': 'd16be8bfe52288d66dd30804c570b8ebee7d2c45'
};
for (const [file, expected] of Object.entries(PINS)) {
  const got = spawnSync('git', ['rev-parse', 'HEAD:' + file], { encoding: 'utf8' });
  assert.equal(got.status, 0, 'cannot resolve source pin ' + file + ': ' + got.stderr);
  assert.equal(got.stdout.trim(), expected, 'source changed since scoped receipt: ' + file);
}

const out = path.resolve('artifacts/dot-direct-m07-breakout');
fs.mkdirSync(out, { recursive: true });
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const report = {
  task: 'M07 turntable-breakout only; classroom ideal initial slip and bounded early contact',
  base: BASE,
  source: GITHUB_SHA,
  model: MODEL,
  preset: PRESET,
  scope: 'Authentic object-local omega scalar 3.2→2.7 rad/s, independent empty common-tension interval, then three native single steps of early classroom disk contact, before any edge/slack. No flight, hardware, or other stock presets.',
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
  const mA=1,mB=2,rA=.6,rB=1.5,mu=.3,g=9.8, D=mB*rB-mA*rA;
  const QA=mA*rA*omega**2,QB=mB*rB*omega**2,capA=mu*mA*g,capB=mu*mB*g;
  const lower=Math.max(0,QA-capA,QB-capB),upper=Math.min(QA+capA,QB+capB);
  const limit=Math.sqrt((capA+capB)/D);
  const T=mA*mB/(mA+mB)*(rA+rB)*omega**2;
  assert.ok(lower>upper && omega>limit, 'common-tension interval must be empty');
  return {D,QA,QB,capA,capB,lower,upper,limit,T,earlySlipSlope:omega**2*D/(mA+mB)-mu*g};
}
function verifyState(s,omega,label){
  const o=oracle(omega);
  assert.equal(s.mode,'turntable-dual');assert.equal(s.slippingOut,1);assert.equal(s.terminal,0);
  near(s.t,0,label+' native initial time');near(s.rA,.6,label+' radius A');near(s.rB,1.5,label+' radius B');
  near(s.relativeSpeed,0,label+' zero initial relative velocity with positive initial slip acceleration');
  near(s.staticTMin,o.lower,label+' incompatible lower static bound');near(s.staticTMax,o.upper,label+' incompatible upper static bound');
  near(s.omega3,o.limit,label+' independent finite threshold');
  near(s.tensionN,o.T,label+' actual constrained kinetic tension');
  near(s.frictionAN,-o.capA,label+' signed outward A kinetic friction');near(s.frictionBN,o.capB,label+' signed inward B kinetic friction');
  return o;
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
assert.ok(htmlBytes.length<=2500000,'raw native HTML size cap');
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
        return value?.mode === 'turntable-dual' && value?.t === 0 && value?.slippingOut === 1;
      }, canvasId);
      const authored = await read();
      row.authored = authored;
      row.authoredOracle = verifyState(authored, 3.2, host + ' authored stock');
      const authoredParams = { omega: '3.2', massA: '1', massB: '2', radiusA: '0.6', radiusB: '1.5', mu: '0.3' };
      for (const [key, expected] of Object.entries(authoredParams)) {
        const locator = page.getByTestId((fileHost ? 'sf-param-' : 'param-slider-') + key);
        assert.equal(await locator.inputValue(), expected, host + ' authored inspector parameter ' + key);
      }
      const readout = async key => (await page.getByTestId(readoutPrefix + key).innerText()).trim();
      for (const [key, expected] of Object.entries({
        tensionN: row.authoredOracle.T, frictionAN: -row.authoredOracle.capA,
        frictionBN: row.authoredOracle.capB, staticTMin: row.authoredOracle.lower,
        staticTMax: row.authoredOracle.upper
      })) near(readNumber(await readout(key), host + ' authored readout ' + key), expected, host + ' authored visible ' + key, 0.00051);
      near(readNumber(await readout('omega3'),host+' visible finite threshold'),oracle(3.2).limit,host+' threshold readout',0.00055);
      assert.match(await page.getByTestId(fileHost ? 'sf-turntable-readouts' : 'turntable-readouts').innerText(), /滑移/);
      await snap('authored-t0');

      await page.evaluate(() => {
        window.__m07BreakoutEvents = [];
        for (const type of ['click', 'input', 'keydown', 'submit']) {
          document.addEventListener(type, event => {
            window.__m07BreakoutEvents.push({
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
      near(Number(await field.inputValue()), 3.2, host + ' local scalar actual authored omega');
      await field.fill('2.7');
      assert.equal(await field.evaluate(element => element.checkValidity()), true, host + ' omega violates native numeric bounds/step');
      await field.press('Enter');
      await field.waitFor({ state: 'hidden' });
      await page.waitForFunction(id => {
        const element = document.querySelector('[data-testid="' + id + '"]');
        const value = JSON.parse(element?.dataset.turntableRendered || 'null');
        return value?.mode === 'turntable-dual' && value?.t === 0 &&
          Math.abs(value?.staticTMin - 15.99) < 1e-7 &&
          Math.abs(value?.staticTMax - 7.314) < 1e-7;
      }, canvasId);
      const edited = await read();
      row.edited = edited;
      row.editedOracle = verifyState(edited, 2.7, host + ' edited stock');
      for (const key of ['xA', 'yA', 'xB', 'yB', 'ropeLength']) near(edited[key], authored[key], host + ' unchanged geometry ' + key);
      assert.equal(await page.getByTestId(sliderId).inputValue(), '2.7', host + ' inspector did not synchronize actual local scalar edit');
      const enteredEvents = await page.evaluate(() => window.__m07BreakoutEvents);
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
        tensionN: row.editedOracle.T, frictionAN: -row.editedOracle.capA,
        frictionBN: row.editedOracle.capB, staticTMin: row.editedOracle.lower,
        staticTMax: row.editedOracle.upper
      })) near(readNumber(await readout(key), host + ' edited readout ' + key), expected, host + ' edited visible ' + key, 0.00051);
      near(readNumber(await readout('omega3'),host+' visible finite threshold'),oracle(3.2).limit,host+' threshold readout',0.00055);
      assert.match(await page.getByTestId(fileHost ? 'sf-turntable-readouts' : 'turntable-readouts').innerText(), /滑移/);
      await snap('native-omega-2p7-t0');
      const step=fileHost?page.getByRole('button',{name:'单步',exact:true}):page.getByTestId('btn-step');
      row.steps=[];
      let prev=edited;
      for(let i=0;i<3;i++){
        await step.click();
        await page.waitForFunction(({id,last})=>JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.turntableRendered||'null')?.t>last,{id:canvasId,last:prev.t});
        const state=await read();assert.equal(state.terminal,0);assert.equal(state.slippingOut,1);
        assert.ok(state.t<=.051&&state.relativeSpeed>prev.relativeSpeed,'monotone observable early relative slide before edge');
        near(state.relativeSpeed/state.t,row.editedOracle.earlySlipSlope,'early independent radial acceleration scale',.25);
        near(state.actualSeparation,2.1,'unchanged real cord length',1e-7);
        assert.ok(state.heat>=prev.heat,'friction heat cannot decrease');
        near(state.energyResidual,0,'true disk work and heat accounting',2e-5);
        row.steps.push(state);prev=state;
      }
      await snap('actual-three-steps-early-sliding');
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
