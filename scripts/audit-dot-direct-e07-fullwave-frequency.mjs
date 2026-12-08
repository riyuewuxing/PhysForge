// Audit-only E07 full-wave source-frequency direct control.
// Uses trusted browser pointer/keyboard events on the real object-local control.
// Scope is one safe ideal classroom preset; it does not replay the accepted duty/sine/square cases.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const BASELINE = '8a6a13d83a57ccb05cf255389da9bfeca6fe236b';
const MODEL = 'em-ac-generator-rms';
const PRESET = 'full-wave-rectifier-rms';
const runMode = process.argv[2] || 'both';
if (!['web', 'offline', 'both'].includes(runMode)) {
  throw new Error('Usage: node scripts/audit-dot-direct-e07-fullwave-frequency.mjs [web|offline|both]');
}
if (runMode === 'both') {
  const errors=[];
  for (const phase of ['web', 'offline']) {
    try{execFileSync(process.execPath, [path.resolve(process.argv[1]), phase], {stdio:'inherit',env:process.env});}
    catch(e){errors.push({phase,status:e.status??null});}
  }
  assert.deepEqual(errors,[],'independent Web and offline execution before parity');
  const web = JSON.parse(fs.readFileSync('artifacts/dot-direct-e07-fullwave-web/report.json', 'utf8'));
  const file = JSON.parse(fs.readFileSync('artifacts/dot-direct-e07-fullwave-offline/report.json', 'utf8'));
  assert.deepEqual(web.errors, []);
  assert.deepEqual(file.errors, []);
  assert.equal(web.rows.length, 1);
  assert.equal(file.rows.length, 1);
  const comparable = row => ({
    model: row.model,
    preset: row.preset,
    params: row.params,
    initialExpected: row.initialExpected,
    initialRendered: row.initialRendered,
    waveformEquation: row.waveformEquation,
  });
  assert.deepEqual(comparable(web.rows[0]), comparable(file.rows[0]),
    'real Web and file-origin E07 full-wave input/readbacks must agree; sampled phase may differ slightly');
  assert.ok(Math.abs(web.rows[0].dynamicSigns.referencePhase - file.rows[0].dynamicSigns.referencePhase) <= 0.02,
    'independently paused Web/file runs must sample the same neighborhood of phase 3/4');
  fs.mkdirSync('artifacts/dot-direct-e07-fullwave', { recursive: true });
  fs.writeFileSync('artifacts/dot-direct-e07-fullwave/summary.json', JSON.stringify({
    source: process.env.GITHUB_SHA || null,
    baseline: BASELINE,
    status: 'PASS_SCOPED',
    scope: [MODEL + ' · ' + PRESET],
    comparison: 'native object-local generator-source frequency edit at t=0 and signed source/positive full-wave load at phase 3/4 agree on served Web and offline file://',
    web: 'artifacts/dot-direct-e07-fullwave-web/report.json',
    offline: 'artifacts/dot-direct-e07-fullwave-offline/report.json',
    rows: 1,
    errors: []
  }, null, 2));
  console.log('E07 FULL-WAVE OBJECT-LOCAL FREQUENCY + SIGNED SOURCE/LOAD WEB/FILE: PASS');
  process.exit(0);
}

const offline = runMode === 'offline';
const out = 'artifacts/dot-direct-e07-fullwave-' + (offline ? 'offline' : 'web');
const offlineFixture = process.env.PF_E07_FULLWAVE_OFFLINE_HTML ||
  'artifacts/direct-offline-html/e07-fullwave.html';
const canvasId = offline ? 'sf-canvas' : 'simulation-canvas';
const renderedName = 'generatorRendered';
const viewName = 'generatorView';
const groupId = 'direct-scalar-generator-source';
const fieldId = 'direct-scalar-value-freqHz';
const paramSliderId = (offline ? 'sf-param-' : 'param-slider-') + 'freqHz';
const report = {
  source: process.env.GITHUB_SHA || null,
  baseline: BASELINE,
  host: offline ? 'file:// disconnected SingleFile host' : 'served Web host',
  fixture: offline ? offlineFixture : null,
  scope: [MODEL + ' · ' + PRESET],
  controls: [],
  rows: [],
  images: [],
  errors: []
};
fs.mkdirSync(out, { recursive: true });
const site = offline ? null : await startDistServer();
const browser = await launchBrowser();
const close = (a, b, tol = 1e-8) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= tol;

async function clickMeasured(page, locator, label, allowDescendant = false) {
  const p = await locator.evaluate(el => {
    const r = el.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    const hit = el.ownerDocument.elementFromPoint(x, y);
    return {
      x, y, width: r.width, height: r.height,
      visible: !el.hidden && r.width > 0 && r.height > 0 &&
        getComputedStyle(el).visibility !== 'hidden' && getComputedStyle(el).display !== 'none',
      topHitIsTarget: hit === el,
      topHitWithinTarget: hit === el || el.contains(hit),
      targetTag: el.tagName,
      testId: el.getAttribute('data-testid'),
      text: (el.innerText || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 100)
    };
  });
  assert.ok(p.visible, label + ' must be visible with measurable bounds');
  assert.ok(allowDescendant ? p.topHitWithinTarget : p.topHitIsTarget,
    label + (allowDescendant ? ' center must resolve inside the intended control, not an overlay' : ' center must resolve to the exact native control, not an overlay'));
  await page.mouse.move(p.x, p.y);
  await page.mouse.click(p.x, p.y);
  return p;
}

async function readFrame(page) {
  return page.getByTestId(canvasId).evaluate((el, names) => {
    const r = el.getBoundingClientRect();
    return {
      frame: JSON.parse(el.dataset[names.rendered] || 'null'),
      view: JSON.parse(el.dataset[names.view] || 'null'),
      canvas: { x: r.x, y: r.y, width: r.width, height: r.height }
    };
  }, { rendered: renderedName, view: viewName });
}

async function capture(page, filename) {
  const bytes = await page.screenshot({ path: path.join(out, filename) });
  report.images.push({ file: filename, sha256: createHash('sha256').update(bytes).digest('hex') });
}

async function openFixture() {
  const ctx = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
    locale: 'zh-CN',
    offline,
    serviceWorkers: 'block'
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(15000);
  page.on('pageerror', e => report.errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') report.errors.push(m.text()); });
  page.on('request', req => {
    if (offline && /^https?:/.test(req.url())) report.errors.push('offline fixture made network request: ' + req.url());
    if (!offline && site && /^https?:/.test(req.url()) && !req.url().startsWith(site.origin + '/')) {
      report.errors.push('non-local Web request: ' + req.url());
    }
  });
  try {
    const url = offline
      ? pathToFileURL(path.resolve(offlineFixture)).href
      : site.origin + '/PhysForge/?model=' + encodeURIComponent(MODEL);
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    if (offline) {
      const card = page.locator('[data-preset-id="' + PRESET + '"]');
      await card.waitFor({ state: 'visible' });
      await clickMeasured(page, card, 'full-wave stock preset card', true);
    } else {
      await page.waitForFunction(id =>
        document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === id, MODEL);
      await page.getByTestId('preset-select').selectOption(PRESET);
    }
    await page.waitForFunction(({ id, name }) => {
      const el = document.querySelector('[data-testid="' + id + '"]');
      const d = JSON.parse(el?.dataset[name] || 'null');
      return d && d.waveform === 'full-wave' && d.t === 0 && d.freqHz === 2;
    }, { id: canvasId, name: renderedName });
    return { ctx, page };
  } catch (e) {
    await ctx.close();
    throw e;
  }
}

try {
  const { ctx, page } = await openFixture();
  try {
    await page.evaluate(() => {
      window.__e07DirectEvents = [];
      for (const type of ['click', 'keydown', 'input', 'change', 'submit']) {
        document.addEventListener(type, ev => {
          const t = ev.target;
          window.__e07DirectEvents.push({
            type,
            trusted: ev.isTrusted,
            tag: t?.tagName || null,
            testId: t?.getAttribute?.('data-testid') || t?.closest?.('[data-testid]')?.getAttribute('data-testid') || null,
            name: t?.getAttribute?.('name') || null,
            key: ev.type === 'keydown' ? ev.key : null,
            value: 'value' in (t || {}) ? String(t.value) : null
          });
        }, true);
      }
    });

    const initial = await readFrame(page);
    const stock = initial.frame;
    assert.equal(stock.waveform, 'full-wave');
    assert.ok(close(stock.t, 0));
    assert.equal(stock.freqHz, 2);
    assert.equal(stock.loadR, 10);
    assert.equal(stock.uPeakV, 10 * 0.5 * 0.2 * 2 * Math.PI * 2,
      'stock full-wave source amplitude must follow NBSω');
    const group = page.getByTestId(groupId);
    await group.waitFor({ state: 'visible' });
    const groupGeometry = await clickMeasured(page, group, 'visible coil3d-local generator-source control');
    await group.waitFor({ state: 'visible' });
    const input = page.getByTestId(fieldId);
    await input.waitFor({ state: 'visible' });
    assert.equal(Number(await input.inputValue()), 2);
    async function tabTo(locator,label){
      for(let i=0;i<12;i++){
        if(await locator.evaluate(el=>el===document.activeElement))return {trustedRoute:'native tab navigation',geometry:await locator.boundingBox()};
        await page.keyboard.press('Tab');
      }
      throw Error('Actual Tab navigation did not reach '+label);
    }
    const inputGeometry = await tabTo(input,'native frequency number editor');
    await page.keyboard.press('Control+A');
    await page.keyboard.type('0.5');
    const typed = Number(await input.inputValue());
    assert.ok(close(typed, 0.5), 'trusted native keyboard edit must hold 0.5 Hz before apply');
    const form = input.locator('xpath=ancestor::form[1]');
    const apply = form.getByRole('button', { name: '应用' });
    const applyGeometry = await tabTo(apply,'native Apply button');
    await page.keyboard.press('Enter');
    await page.waitForFunction(({ id, name, freq }) => {
      const el = document.querySelector('[data-testid="' + id + '"]');
      const d = JSON.parse(el?.dataset[name] || 'null');
      return d && d.waveform === 'full-wave' && d.t === 0 && d.freqHz === freq;
    }, { id: canvasId, name: renderedName, freq: 0.5 });
    const paramSlider = page.getByTestId(paramSliderId);
    await paramSlider.waitFor({ state: 'attached' });
    const paramReadback = Number(await paramSlider.evaluate(el => el.value));
    assert.ok(close(paramReadback, 0.5), 'the ordinary parameter inspector must report the same committed source frequency');
    const edited = (await readFrame(page)).frame;
    const peak = 10 * 0.5 * 0.2 * 2 * Math.PI * 0.5;
    const rms = peak / Math.SQRT2;
    const avg = rms * rms / 10;
    assert.ok(close(edited.t, 0));
    assert.equal(edited.waveform, 'full-wave');
    assert.ok(close(edited.freqHz, 0.5));
    assert.ok(close(edited.uPeakV, peak));
    assert.ok(close(edited.uRmsV, rms, 1e-7));
    assert.ok(close(edited.uInstV, 0));
    assert.ok(close(edited.sourceEmfV, 0));
    assert.ok(close(edited.currentA, 0));
    assert.ok(close(edited.pInstW, 0));
    assert.ok(close(edited.pAvgW, avg, 1e-7));
    assert.ok(close(edited.fluxWb, 0.5 * 0.2));
    await capture(page, 'fullwave-f05-before-run.png');

    const play = offline
      ? page.getByTestId('sf-play-pause')
      : page.locator('[data-testid="topbar-transport"] [data-testid="btn-play-pause"]');
    await play.waitFor({ state: 'visible' });
    await clickMeasured(page, play, 'native run button at standard 1x', true);
    await page.waitForFunction(({ id, name }) => {
      const el = document.querySelector('[data-testid="' + id + '"]');
      const d = JSON.parse(el?.dataset[name] || 'null');
      return d && d.waveform === 'full-wave' && d.t >= 1.4 &&
        d.referencePhase >= 0.74 && d.referencePhase <= 0.76;
    }, { id: canvasId, name: renderedName }, { timeout: 30000 });
    await clickMeasured(page, play, 'native pause button at measured phase 3/4', true);
    await page.waitForFunction(({ id, name, offline }) => {
      const el = document.querySelector('[data-testid="' + id + '"]');
      const d = JSON.parse(el?.dataset[name] || 'null');
      const btn = offline ? document.querySelector('[data-testid="sf-play-pause"]') :
        document.querySelector('[data-testid="topbar-transport"] [data-testid="btn-play-pause"]');
      return d && d.t > 1.4 && btn && (offline ? btn.innerText.includes('运行') : btn.getAttribute('aria-label') === '运行');
    }, { id: canvasId, name: renderedName, offline });
    const beforePauseCheck = (await readFrame(page)).frame;
    await page.waitForTimeout(250);
    const atThreeQuarter = (await readFrame(page)).frame;
    assert.ok(close(atThreeQuarter.t, beforePauseCheck.t, 1e-9), 'paused simulation time must remain stable');
    const phi = atThreeQuarter.referencePhase;
    assert.ok(phi >= 0.72 && phi <= 0.79, 'pause must retain the measured neighborhood of phase 3/4');
    const sourceExpected = peak * Math.sin(2 * Math.PI * phi);
    const loadExpected = peak * Math.abs(Math.sin(2 * Math.PI * phi));
    assert.ok(sourceExpected < 0 && loadExpected > 0);
    assert.ok(close(atThreeQuarter.sourceEmfV, sourceExpected, 1e-7),
      'the generator remains a signed sinusoidal source at the measured negative quarter phase');
    assert.ok(close(atThreeQuarter.uInstV, loadExpected, 1e-7),
      'full-wave load is the nonnegative rectified magnitude, not the signed source');
    assert.ok(atThreeQuarter.sourceEmfV < 0 && atThreeQuarter.uInstV > 0);
    assert.ok(close(atThreeQuarter.currentA, loadExpected / 10, 1e-7));
    assert.ok(close(atThreeQuarter.pInstW, loadExpected * loadExpected / 10, 1e-7));
    assert.ok(close(atThreeQuarter.uRmsV, rms, 1e-7));
    assert.ok(close(atThreeQuarter.pAvgW, avg, 1e-7));
    assert.equal(await group.count(), 1,
      'the native object-local group must remain mounted so hidden state is a real editability gate, not a missing selector');
    const locked = await group.isVisible().catch(() => false);
    assert.ok(!locked, 'object-local initial parameter group must be unavailable after physical time advances');
    await capture(page, 'fullwave-f05-source-negative-load-positive-phase.png');

    const events = await page.evaluate(() => window.__e07DirectEvents);
    assert.ok(events.some(e => e.type === 'click' && e.trusted && e.testId === 'direct-scalar-generator-source'),
      'visible local scalar trigger must receive a real trusted pointer click');
    assert.ok(events.some(e => e.type === 'keydown' && e.trusted && e.testId === 'direct-scalar-value-freqHz'),
      'frequency input must receive real trusted keyboard events');
    assert.ok(events.some(e => e.type === 'input' && e.trusted && e.testId === 'direct-scalar-value-freqHz' && Number(e.value) === 0.5),
      'native text entry must produce the actual 0.5 Hz input event');
    assert.ok(events.some(e => e.type === 'submit' && e.trusted && e.tag === 'FORM'),
      'frequency change must be applied through the real native form submit');
    const playTestId = offline ? 'sf-play-pause' : 'btn-play-pause';
    assert.ok(events.filter(e => e.type === 'click' && e.trusted && e.testId === playTestId).length >= 2,
      'standard-speed playback and pause must use actual trusted controls');
    report.controls.push({
      group: { testId: groupId, label: '发电机输入', requiredLayer: 'coil3d', centerHit: true, box: { width: groupGeometry.width, height: groupGeometry.height } },
      input: { testId: fieldId, nativeType: 'number', fromHz: 2, typedHz: typed,
        box: { width: inputGeometry.width, height: inputGeometry.height } },
      apply: { nativeButton: true, box: { width: applyGeometry.width, height: applyGeometry.height } },
      committedInspectorFrequencyHz: paramReadback,
      trustedEvents: events.filter(e => e.trusted && (
        e.testId === groupId || e.testId === fieldId || e.tag === 'FORM' ||
        e.testId === 'sf-play-pause' || e.testId === 'btn-play-pause'
      ))
    });
    report.rows.push({
      model: MODEL,
      preset: PRESET,
      params: { turnsN: 10, magneticB: 0.5, coilAreaS: 0.2, freqHz: 0.5, loadR: 10, waveform: 'full-wave' },
      interaction: 'visible layer-bound object-local group -> trusted keyboard frequency 2 to 0.5 Hz -> native apply -> standard-speed play/pause',
      waveformEquation: 'Um=NBS(2πf); e=Um sin(2πφ); full-wave load u=Um |sin(2πφ)|; Urms=Um/√2; Pavg=Urms²/R',
      initialExpected: { t: 0, uPeakV: peak, uRmsV: rms, sourceEmfV: 0, uInstV: 0, currentA: 0, pInstW: 0, pAvgW: avg, fluxWb: 0.1 },
      initialRendered: { t: edited.t, uPeakV: edited.uPeakV, uRmsV: edited.uRmsV, sourceEmfV: edited.sourceEmfV,
        uInstV: edited.uInstV, currentA: edited.currentA, pInstW: edited.pInstW, pAvgW: edited.pAvgW, fluxWb: edited.fluxWb },
      dynamicSigns: { t: atThreeQuarter.t, referencePhase: phi, sourceEmfV: atThreeQuarter.sourceEmfV,
        fullWaveLoadVoltageV: atThreeQuarter.uInstV, loadCurrentA: atThreeQuarter.currentA,
        instantaneousPowerW: atThreeQuarter.pInstW, uRmsV: atThreeQuarter.uRmsV, averagePowerW: atThreeQuarter.pAvgW },
      layerAndTimeGate: { groupVisibleAtInitialEpoch: true, requiredLayer: 'coil3d', directControlHiddenAfterTimeAdvance: !locked },
      screenshotHashes: report.images.slice()
    });
    assert.deepEqual(report.errors, []);
  } finally {
    await ctx.close();
  }
} catch (e) {
  report.error = String(e.stack || e);
  throw e;
} finally {
  fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
  await browser.close();
  if (site) await new Promise((resolve, reject) =>
    site.server.close(error => error ? reject(error) : resolve()));
}
