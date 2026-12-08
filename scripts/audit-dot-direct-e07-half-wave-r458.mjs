// Scoped real-browser audit for the unpaired ideal classroom E07 half-wave preset.
// This does not replay the completed square-wave or full-wave cases.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const BASE_SHA = '6c94e1747577198ddc722dc083593947ad21d0d6';
const MODEL = 'em-ac-generator-rms';
const PRESET = 'half-wave-rectifier-rms';
const RUN_MODE = process.argv[2] || 'both';
if (!['web', 'offline', 'both'].includes(RUN_MODE)) {
  throw new Error('Usage: node scripts/audit-dot-direct-e07-half-wave-r458.mjs [web|offline|both]');
}
const HOSTS = RUN_MODE === 'both' ? ['web', 'offline'] : [RUN_MODE];
const ROOT = process.cwd();
const OUT = path.resolve(ROOT, 'artifacts/dot-direct-e07-half-wave-r458');
const SHOTS = path.join(OUT, 'screenshots');
const FIXTURES = path.join(OUT, 'fixtures');
const EXPECTED_SOURCE_BLOBS = {
  'simulations/em-ac-generator-rms/plugin.ts': '9134c45cbdd0a3d96729d7372e03fd66fd4b578a',
  'simulations/em-ac-generator-rms/engine.ts': '2d6b0aa7978e2771bdfdfd907e221f897334e06c',
  'simulations/em-ac-generator-rms/presets.ts': 'c16231567d1f286e0eee37d9dfa9f8d10853b942',
  'apps/web/src/components/SimulationStage.tsx': '8f6f0c4ab4693862befe564236cf733295c02d83',
  'apps/web/src/components/DirectScalarControls.tsx': 'ecaa74fd710cc2bfd2ca9d33a8425302ed532eb8',
  'apps/singlefile-exporter/src/SingleFileApp.tsx': '61c3b962cc10f0b5bacf73eb25a4c34b05448349'
};
const report = {
  schema: 'physforge.dot-direct-e07-half-wave-r458.v1',
  baseSha: BASE_SHA,
  sourceHead: null,
  sourceBlobs: {},
  webDist: null,
  browserVersion: null,
  scope: {
    model: MODEL,
    preset: PRESET,
    hosts: HOSTS,
    directInput: 'actual local generator-source group magneticB 0.5 T -> 0.6 T, initial-only',
    waveform: 'ideal educational half-wave load u=max(0,e), with source coil sinusoid kept separately signed',
    excluded: [
      'full-wave-rectifier-rms exact R418/R458 paired frequency edit 2 -> 0.5 Hz',
      'duty-square-wave-rms actual D 0.25 -> 0.30 and synthetic-source/rectified-load separation',
      'sine-ac-neutral-plane, dc-ac-superposition, sawtooth-wave-rms and all other E07 rows',
      'real electrical devices/apparatus, hardware, all non-E07 models, camera or full-model A-G signoff'
    ],
    acceptanceLimit: 'Scoped half-wave local source input and signed-source/nonnegative-load waveform physics only. No full E07/model or strict qualification claim.'
  },
  rows: [],
  parity: null,
  startedAt: new Date().toISOString(),
  status: 'NOT_RUN'
};
fs.mkdirSync(SHOTS, { recursive: true });
fs.mkdirSync(FIXTURES, { recursive: true });

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const hashFile = file => fs.existsSync(file) ? sha256(fs.readFileSync(file)) : null;
const canvasId = host => host === 'web' ? 'simulation-canvas' : 'sf-canvas';
const paramId = (host, key) => (host === 'web' ? 'param-slider-' : 'sf-param-') + key;
const close = (a, b, tol = 1e-8) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= tol;
const canvasFrame = frame => ({ t: frame.t, waveform: frame.waveform, freqHz: frame.freqHz, loadR: frame.loadR, ...frame });

function persist() {
  report.updatedAt = new Date().toISOString();
  const file = path.join(OUT, 'report.json');
  const temp = file + '.tmp';
  fs.writeFileSync(temp, JSON.stringify(report, null, 2));
  fs.renameSync(temp, file);
}

async function makeOfflineFixture() {
  const envName = 'PF_E07_HALF_WAVE_OFFLINE_HTML';
  const override = process.env[envName];
  const file = path.resolve(ROOT, override || path.join(FIXTURES, PRESET + '.html'));
  if (!override && !fs.existsSync(file)) {
    execFileSync(process.execPath, [
      path.resolve(ROOT, 'apps/singlefile-exporter/export.mjs'),
      '--model', MODEL, '--preset', PRESET, '--out', file
    ], { cwd: ROOT, stdio: 'inherit', timeout: 240000 });
  }
  if (!fs.existsSync(file)) throw new Error('Missing disconnected file-origin fixture: ' + file);
  const bytes = fs.readFileSync(file);
  return { file, bytes: bytes.length, sha256: sha256(bytes), url: pathToFileURL(file).href };
}

async function readStage(page, host) {
  return page.getByTestId(canvasId(host)).evaluate(el => {
    const r = el.getBoundingClientRect();
    return {
      frame: JSON.parse(el.dataset.generatorRendered || 'null'),
      view: JSON.parse(el.dataset.generatorView || 'null'),
      rect: { x: r.x, y: r.y, width: r.width, height: r.height },
      cssCanvas: { width: el.clientWidth, height: el.clientHeight },
      backing: { width: el.width, height: el.height }
    };
  });
}

async function readParam(page, host, key) {
  return Number(await page.getByTestId(paramId(host, key)).inputValue());
}

async function screenshot(page, host, phase, row) {
  const target = path.join(SHOTS, host + '-' + PRESET + '-' + phase + '.png');
  const bytes = await page.screenshot({ path: target, fullPage: false, animations: 'disabled' });
  const result = { path: path.relative(ROOT, target), bytes: bytes.length, sha256: sha256(bytes) };
  row.screenshots.push({ phase, ...result });
  persist();
  return result;
}

function peakEmf({ turnsN, magneticB, coilAreaS, freqHz }) {
  return turnsN * magneticB * coilAreaS * 2 * Math.PI * Math.max(0, freqHz);
}

function expectedAtPhase(params, phase, t, emfPeak) {
  const source = emfPeak * Math.sin(2 * Math.PI * phase);
  const load = Math.max(0, source);
  const rms = Math.abs(emfPeak) / 2;
  const resistance = Math.max(0.1, params.loadR);
  return {
    sourceEmfV: source,
    uInstV: load,
    uPeakV: emfPeak,
    loadPeakAbsV: Math.abs(emfPeak),
    uRmsV: rms,
    currentA: load / resistance,
    pInstW: load * load / resistance,
    pAvgW: rms * rms / resistance,
    fluxWb: params.magneticB * params.coilAreaS * Math.cos(2 * Math.PI * phase),
    fluxLinkageWbTurn: params.turnsN * params.magneticB * params.coilAreaS * Math.cos(2 * Math.PI * phase),
    jouleHeatJ: halfWaveHeat(emfPeak, params.freqHz, resistance, t)
  };
}

function halfWaveHeat(emfPeak, frequency, resistance, t) {
  if (!(frequency > 0) || !(t >= 0)) return 0;
  const period = 1 / frequency;
  const cycles = Math.floor(t / period);
  const remainder = t - cycles * period;
  const onDuration = Math.min(remainder, period / 2);
  const omega = 2 * Math.PI * frequency;
  const onePositiveSegment = (emfPeak * emfPeak / resistance) *
    (onDuration / 2 - Math.sin(2 * omega * onDuration) / (4 * omega));
  const oneCycle = emfPeak * emfPeak * period / (4 * resistance);
  return cycles * oneCycle + onePositiveSegment;
}

async function installNativeEventTrace(page, host) {
  await page.evaluate(({ id }) => {
    window.__dotE07HalfWaveEvents = [];
    const types = ['pointerdown', 'pointerup', 'click', 'focusin', 'keydown', 'input', 'change', 'submit'];
    for (const type of types) {
      document.addEventListener(type, e => {
        const target = e.target;
        const r = target?.getBoundingClientRect?.();
        window.__dotE07HalfWaveEvents.push({
          type,
          trusted: e.isTrusted,
          tag: target?.tagName || null,
          testId: target?.getAttribute?.('data-testid') || null,
          name: target?.getAttribute?.('name') || null,
          group: target?.closest?.('[data-scalar-group]')?.getAttribute('data-scalar-group') || null,
          pointerType: 'pointerType' in e ? e.pointerType : null,
          key: 'key' in e ? e.key : null,
          rect: r ? { x: r.x, y: r.y, width: r.width, height: r.height } : null,
          t: performance.now(),
          protocol: location.protocol,
          canvas: id
        });
      }, true);
    }
  }, { id: canvasId(host) });
}

async function openHost(browser, site, host, fixture) {
  const row = {
    host,
    model: MODEL,
    preset: PRESET,
    status: 'RUNNING',
    sourceProtocol: null,
    fixture: fixture ? { path: path.relative(ROOT, fixture.file), bytes: fixture.bytes, sha256: fixture.sha256 } : null,
    loaded: null,
    directGroup: null,
    scalarEdit: null,
    samples: [],
    nativeEvents: [],
    screenshots: [],
    errors: [],
    failedRequests: [],
    externalHttpRequests: []
  };
  report.rows.push(row);
  persist();
  let context = null;
  let page = null;
  try {
    context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 1,
      locale: 'zh-CN',
      offline: host === 'offline',
      serviceWorkers: 'block'
    });
    page = await context.newPage();
    page.setDefaultTimeout(15000);
    page.on('pageerror', e => row.errors.push(String(e.message || e)));
    page.on('console', msg => { if (msg.type() === 'error') row.errors.push(msg.text()); });
    page.on('requestfailed', req => row.failedRequests.push({
      url: req.url(),
      failure: req.failure()?.errorText || null
    }));
    page.on('request', req => {
      const url = req.url();
      if (/^https?:/i.test(url) && !(site && url.startsWith(site.origin + '/'))) row.externalHttpRequests.push(url);
    });

    const url = host === 'web'
      ? site.origin + '/PhysForge/?model=' + encodeURIComponent(MODEL)
      : fixture.url;
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    if (host === 'web') {
      await page.waitForFunction(id =>
        document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === id,
        MODEL, { timeout: 20000 });
      await page.getByTestId('preset-select').selectOption(PRESET);
    } else {
      await page.locator('[data-preset-id="' + PRESET + '"]').click();
    }

    const id = canvasId(host);
    await page.waitForFunction(({ id }) => {
      const el = document.querySelector('[data-testid="' + id + '"]');
      const f = JSON.parse(el?.dataset.generatorRendered || 'null');
      return f && f.t === 0 && f.waveform === 'half-wave';
    }, { id }, { timeout: 20000 });
    row.sourceProtocol = await page.evaluate(() => location.protocol);
    const before = await readStage(page, host);
    const params = {
      waveform: before.frame.waveform,
      turnsN: await readParam(page, host, 'turnsN'),
      magneticB: await readParam(page, host, 'magneticB'),
      coilAreaS: await readParam(page, host, 'coilAreaS'),
      freqHz: await readParam(page, host, 'freqHz'),
      loadR: await readParam(page, host, 'loadR')
    };
    row.loaded = { ...before, params };
    await screenshot(page, host, 'stock-t0', row);

    const group = page.locator('[data-scalar-group="generator-source"]');
    const trigger = page.getByTestId('direct-scalar-generator-source');
    await trigger.waitFor({ state: 'visible', timeout: 12000 });
    row.directGroup = await trigger.evaluate(el => {
      const r = el.getBoundingClientRect();
      const canvasId = location.protocol === 'file:' ? 'sf-canvas' : 'simulation-canvas';
      const canvas = document.querySelector('[data-testid="' + canvasId + '"]');
      const cr = canvas?.getBoundingClientRect();
      const x = r.left + r.width / 2;
      const y = r.top + r.height / 2;
      const hit = document.elementFromPoint(x, y);
      const style = getComputedStyle(el);
      return {
        label: el.innerText.trim(),
        tag: el.tagName,
        testId: el.getAttribute('data-testid'),
        expanded: el.getAttribute('aria-expanded'),
        hidden: el.closest('[data-scalar-group]')?.hidden ?? null,
        rect: { x: r.x, y: r.y, width: r.width, height: r.height },
        center: { x, y },
        hit: { tag: hit?.tagName || null, testId: hit?.getAttribute?.('data-testid') || null, exactButton: hit === el },
        canvasRect: cr ? { x: cr.x, y: cr.y, width: cr.width, height: cr.height } : null,
        centerInsideCanvas: !!cr && x >= cr.left && x <= cr.right && y >= cr.top && y <= cr.bottom,
        css: { display: style.display, visibility: style.visibility, pointerEvents: style.pointerEvents },
        clientRects: el.getClientRects().length
      };
    });
    await screenshot(page, host, 'actual-source-control', row);
    await installNativeEventTrace(page, host);

    assert.equal(row.sourceProtocol, host === 'web' ? 'http:' : 'file:', host + ' exact served/disconnected host');
    assert.equal(params.waveform, 'half-wave', host + ' authentic half-wave preset');
    assert.equal(before.frame.t, 0, host + ' exact stock t=0');
    assert.equal(params.turnsN, 10, host + ' authored stock turns');
    assert.equal(params.magneticB, 0.5, host + ' authored stock B');
    assert.equal(params.coilAreaS, 0.2, host + ' authored stock area');
    assert.equal(params.freqHz, 2, host + ' authored stock frequency');
    assert.equal(params.loadR, 10, host + ' authored stock load');
    assert.equal(row.directGroup.label, '发电机输入', host + ' actual object-local group label');
    assert.equal(row.directGroup.tag, 'BUTTON', host + ' actual native trigger');
    assert.equal(row.directGroup.testId, 'direct-scalar-generator-source', host + ' source group trigger ID');
    assert.equal(row.directGroup.hidden, false, host + ' object-local group is painted');
    assert.ok(row.directGroup.clientRects > 0 && row.directGroup.rect.width > 0 && row.directGroup.rect.height >= 24,
      host + ' visible trigger has a measured usable rectangle');
    assert.equal(row.directGroup.hit.exactButton, true, host + ' measured center is hit-tested to exact native trigger');
    assert.equal(row.directGroup.centerInsideCanvas, true, host + ' trigger center remains within actual stage canvas');
    assert.equal(row.directGroup.css.visibility, 'visible', host + ' trigger is visible');
    assert.notEqual(row.directGroup.css.display, 'none', host + ' trigger display');
    assert.equal(row.directGroup.css.pointerEvents, 'auto', host + ' actual native input is enabled');

    await trigger.click();
    await page.waitForFunction(() =>
      document.querySelector('[data-testid="direct-scalar-generator-source"]')?.getAttribute('aria-expanded') === 'true',
      null, { timeout: 8000 });
    const input = group.locator('input[name="magneticB"]');
    await input.waitFor({ state: 'visible', timeout: 8000 });
    const field = await input.evaluate(el => ({
      tag: el.tagName, type: el.type, min: el.min, max: el.max, step: el.step,
      initialValue: el.value, validStock: el.validity.valid
    }));
    row.scalarEdit = { field };
    assert.equal(field.tag, 'INPUT', host + ' B is a real input');
    assert.equal(field.type, 'number', host + ' B input is numeric');
    assert.equal(Number(field.min), 0, host + ' B min contract');
    assert.equal(Number(field.max), 2, host + ' B max contract');
    assert.equal(Number(field.step), 0.1, host + ' B step contract');
    assert.equal(Number(field.initialValue), 0.5, host + ' direct group starts at stock B');
    assert.equal(field.validStock, true, host + ' stock B passes native browser validity');

    await input.fill('0.55');
    row.scalarEdit.invalidProbe = await input.evaluate(el => ({
      value: el.value, valid: el.checkValidity(), stepMismatch: el.validity.stepMismatch,
      rangeUnderflow: el.validity.rangeUnderflow, rangeOverflow: el.validity.rangeOverflow
    }));
    row.scalarEdit.modelAfterInvalidProbe = await readParam(page, host, 'magneticB');
    assert.equal(row.scalarEdit.invalidProbe.valid, false, host + ' native number validation rejects off-step B');
    assert.equal(row.scalarEdit.invalidProbe.stepMismatch, true, host + ' 0.55 T is not on 0.1 T steps');
    assert.equal(row.scalarEdit.modelAfterInvalidProbe, 0.5, host + ' invalid unsubmitted B draft does not mutate model');

    await input.fill('0.6');
    row.scalarEdit.request = await input.evaluate(el => ({
      value: el.value, valid: el.checkValidity(), stepMismatch: el.validity.stepMismatch,
      rangeUnderflow: el.validity.rangeUnderflow, rangeOverflow: el.validity.rangeOverflow
    }));
    assert.deepEqual(row.scalarEdit.request, {
      value: '0.6', valid: true, stepMismatch: false, rangeUnderflow: false, rangeOverflow: false
    }, host + ' requested 0.6 T is valid');
    await screenshot(page, host, 'editor-B-0-6-before-apply', row);
    const form = group.locator('form').filter({ has: input });
    await form.getByRole('button', { name: '应用', exact: true }).click();
    await page.waitForFunction(({ id }) => {
      const f = JSON.parse(document.querySelector('[data-testid="' + id + '"]')?.dataset.generatorRendered || 'null');
      return f && f.t === 0 && f.waveform === 'half-wave' && Math.abs(f.uPeakV - (10 * .6 * .2 * 4 * Math.PI)) < 1e-8;
    }, { id }, { timeout: 15000 });

    row.scalarEdit.after = {
      stage: await readStage(page, host),
      params: {
        waveform: (await readStage(page, host)).frame.waveform,
        turnsN: await readParam(page, host, 'turnsN'),
        magneticB: await readParam(page, host, 'magneticB'),
        coilAreaS: await readParam(page, host, 'coilAreaS'),
        freqHz: await readParam(page, host, 'freqHz'),
        loadR: await readParam(page, host, 'loadR')
      }
    };
    await screenshot(page, host, 'applied-B-0-6-t0', row);
    const p = row.scalarEdit.after.params;
    const frame = row.scalarEdit.after.stage.frame;
    const emf = peakEmf(p);
    const t0Expected = expectedAtPhase(p, 0, 0, emf);
    const staticChecks = [
      ['B direct input reflected in inspector', p.magneticB === 0.6],
      ['all other source inputs and the named waveform remain unchanged',
        p.waveform === 'half-wave' && p.turnsN === 10 && p.coilAreaS === 0.2 && p.freqHz === 2 && p.loadR === 10],
      ['direct edit reinitializes at actual t=0', frame.t === 0],
      ['exact half-wave preset remains selected', frame.waveform === 'half-wave'],
      ['independent N B S omega source peak', close(frame.uPeakV, emf, 1e-8)],
      ['half-wave effective value is Um/2', close(frame.uRmsV, emf / 2, 1e-8)],
      ['positive-half-only load starts with zero instantaneous voltage and current', close(frame.uInstV, 0) && close(frame.currentA, 0)],
      ['reference coil source is separately zero at neutral phase', close(frame.sourceEmfV, 0)],
      ['magnetic input changes actual initial flux', close(frame.fluxWb, p.magneticB * p.coilAreaS, 1e-10)],
      ['N-turn flux linkage remains N Phi', close(frame.fluxLinkageWbTurn, p.turnsN * p.magneticB * p.coilAreaS, 1e-10)],
      ['independent average load heat power', close(frame.pAvgW, emf * emf / (4 * p.loadR), 1e-8)],
      ['no source-history heat appears at reset', close(frame.jouleHeatJ, 0)]
    ];
    for (const [name, passed] of staticChecks) {
      row.scalarEdit.assertions = row.scalarEdit.assertions || [];
      row.scalarEdit.assertions.push({ name, passed: Boolean(passed) });
      assert.ok(passed, host + ' ' + name);
    }
    row.scalarEdit.initialOracle = { emfPeakV: emf, rmsLoadV: emf / 2, pAvgW: emf * emf / (4 * p.loadR), fluxWb: p.magneticB * p.coilAreaS };

    const speed = page.locator('select[aria-label="播放倍速"]:visible');
    await speed.waitFor({ state: 'visible', timeout: 10000 });
    await speed.selectOption('0.25');
    row.clock = { speed: await speed.inputValue(), fixedParameterDuringRun: true };

    const play = page.getByTestId(host === 'web' ? 'btn-play-pause' : 'sf-play-pause');
    const sampleNear = async (label, targetTime, targetPhase) => {
      const beforeRun = await readStage(page, host);
      assert.equal(beforeRun.frame.waveform, 'half-wave', host + ' waveform remains fixed during real-time samples');
      if (row.samples.length === 0) assert.equal(beforeRun.frame.t, 0, host + ' first physical sample begins at reset');
      assert.ok(beforeRun.frame.t < targetTime, host + ' each phase sample advances from the preceding paused frame');
      await play.click();
      await page.waitForFunction(({ id, targetTime }) => {
        const frame = JSON.parse(document.querySelector('[data-testid="' + id + '"]')?.dataset.generatorRendered || 'null');
        return frame && (frame.t >= targetTime || !Number.isFinite(frame.t));
      }, { id, targetTime }, { timeout: 25000 });
      await play.click();
      await page.waitForTimeout(120);
      const observed = await readStage(page, host);
      const f = observed.frame;
      const phase = f.referencePhase;
      const expected = expectedAtPhase(p, phase, f.t, emf);
      const errors = {
        t: Math.abs(f.t - targetTime),
        phase: Math.abs(phase - targetPhase),
        sourceEmfV: Math.abs(f.sourceEmfV - expected.sourceEmfV),
        uInstV: Math.abs(f.uInstV - expected.uInstV),
        uRmsV: Math.abs(f.uRmsV - expected.uRmsV),
        currentA: Math.abs(f.currentA - expected.currentA),
        pInstW: Math.abs(f.pInstW - expected.pInstW),
        pAvgW: Math.abs(f.pAvgW - expected.pAvgW),
        fluxWb: Math.abs(f.fluxWb - expected.fluxWb),
        fluxLinkageWbTurn: Math.abs(f.fluxLinkageWbTurn - expected.fluxLinkageWbTurn),
        jouleHeatJ: Math.abs(f.jouleHeatJ - expected.jouleHeatJ)
      };
      const sample = { label, targetTime, targetPhase, observed: { t: f.t, phase, ...canvasFrame(f) }, expected, errors };
      row.samples.push(sample);
      await screenshot(page, host, label, row);
      const passed = f.waveform === 'half-wave' &&
        Math.abs(f.t - targetTime) <= 0.025 &&
        Math.abs(phase - targetPhase) <= 0.05 &&
        close(f.sourceEmfV, expected.sourceEmfV, 1e-7) &&
        close(f.uInstV, expected.uInstV, 1e-7) &&
        close(f.uRmsV, expected.uRmsV, 1e-8) &&
        close(f.currentA, expected.currentA, 1e-8) &&
        close(f.pInstW, expected.pInstW, 1e-7) &&
        close(f.pAvgW, expected.pAvgW, 1e-8) &&
        close(f.fluxWb, expected.fluxWb, 1e-8) &&
        close(f.fluxLinkageWbTurn, expected.fluxLinkageWbTurn, 1e-8) &&
        close(f.jouleHeatJ, expected.jouleHeatJ, 2e-7);
      sample.passed = passed;
      assert.ok(passed, host + ' ' + label + ' actual source/load/heat against independent phase oracle');
      return sample;
    };

    const positive = await sampleNear('positive-conducting-quarter', 0.125, 0.25);
    assert.ok(positive.observed.sourceEmfV > 0 && positive.observed.uInstV > 0,
      host + ' positive source half-cycle conducts');
    const negative = await sampleNear('negative-blocked-quarter', 0.375, 0.75);
    assert.ok(negative.observed.sourceEmfV < 0,
      host + ' reference generator remains signed in negative half-cycle');
    assert.ok(close(negative.observed.uInstV, 0, 1e-7) && close(negative.observed.currentA, 0, 1e-8),
      host + ' half-wave load blocks negative half-cycle');

    row.nativeEvents = await page.evaluate(() => window.__dotE07HalfWaveEvents || []);
    const events = row.nativeEvents;
    assert.ok(events.some(e => e.type === 'pointerdown' && e.trusted && e.testId === 'direct-scalar-generator-source'),
      host + ' direct source trigger got actual trusted pointer input');
    assert.ok(events.some(e => e.type === 'click' && e.trusted && e.testId === 'direct-scalar-generator-source'),
      host + ' direct source trigger got actual trusted click');
    assert.ok(events.some(e => e.type === 'input' && e.trusted && e.name === 'magneticB'),
      host + ' direct B input got actual trusted native input');
    assert.ok(events.some(e => e.type === 'click' && e.trusted && e.tag === 'BUTTON' &&
      e.group === 'generator-source' && e.testId === null),
      host + ' Apply received actual trusted native click');
    assert.deepEqual(row.errors, [], host + ' browser errors');
    assert.deepEqual(row.failedRequests, [], host + ' failed browser requests');
    assert.deepEqual(row.externalHttpRequests, [], host + ' no external HTTP dependency');
    row.status = 'PASS_SCOPED_E07_HALF_WAVE_SOURCE_AND_LOAD';
  } catch (error) {
    row.status = 'HOLD';
    row.error = String(error.stack || error);
    try {
      if (page) {
        row.failureState = await readStage(page, host);
        row.nativeEvents = await page.evaluate(() => window.__dotE07HalfWaveEvents || []);
        await screenshot(page, host, 'HOLD', row);
      }
    } catch (captureError) {
      row.captureFailure = String(captureError.stack || captureError);
    }
    process.exitCode = 1;
  } finally {
    if (context) await context.close().catch(() => {});
    persist();
  }
}

async function main() {
  report.sourceHead = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
  for (const [file, expected] of Object.entries(EXPECTED_SOURCE_BLOBS)) {
    const actual = execFileSync('git', ['rev-parse', 'HEAD:' + file], { cwd: ROOT, encoding: 'utf8' }).trim();
    report.sourceBlobs[file] = { expectedAtR458: expected, actual, matchesR458: actual === expected };
    assert.equal(actual, expected, 'E07 runtime dependency changed from exact R458 source: ' + file);
  }

  let site = null;
  let browser = null;
  try {
    if (HOSTS.includes('web')) {
      const dist = path.resolve(ROOT, 'apps/web/dist/index.html');
      if (!fs.existsSync(dist)) throw new Error('Prebuilt public Web distribution is required; this audit does not build or invoke Actions.');
      report.webDist = { path: path.relative(ROOT, dist), bytes: fs.statSync(dist).size, sha256: hashFile(dist) };
      site = await startDistServer();
      report.webOrigin = site.origin;
    }
    browser = await launchBrowser();
    report.browserVersion = browser.version();
    persist();

    let fixture = null;
    if (HOSTS.includes('offline')) {
      fixture = await makeOfflineFixture();
      report.offlineFixture = {
        path: path.relative(ROOT, fixture.file),
        bytes: fixture.bytes,
        sha256: fixture.sha256,
        protocol: 'file:'
      };
      persist();
    }
    for (const host of HOSTS) {
      await openHost(browser, site, host, host === 'offline' ? fixture : null);
    }

    if (HOSTS.length === 2) {
      const web = report.rows.find(row => row.host === 'web');
      const offline = report.rows.find(row => row.host === 'offline');
      if (web?.status === 'PASS_SCOPED_E07_HALF_WAVE_SOURCE_AND_LOAD' &&
          offline?.status === 'PASS_SCOPED_E07_HALF_WAVE_SOURCE_AND_LOAD') {
        report.parity = {
          params: [web.scalarEdit.after.params, offline.scalarEdit.after.params],
          t0: [web.scalarEdit.after.stage.frame, offline.scalarEdit.after.stage.frame],
          positiveSourceLoad: [web.samples[0].observed, offline.samples[0].observed],
          negativeSourceLoad: [web.samples[1].observed, offline.samples[1].observed]
        };
        assert.deepEqual(web.scalarEdit.after.params, offline.scalarEdit.after.params, 'Web/file inputs match');
        for (const field of ['uPeakV', 'uRmsV', 'pAvgW', 'fluxWb']) {
          assert.ok(close(web.scalarEdit.after.stage.frame[field], offline.scalarEdit.after.stage.frame[field], 1e-8),
            'Web/file initial ' + field + ' parity');
        }
        for (let i = 0; i < 2; i++) {
          for (const field of ['sourceEmfV', 'uInstV', 'uRmsV', 'currentA', 'pInstW', 'pAvgW', 'jouleHeatJ']) {
            assert.ok(close(web.samples[i].observed[field], offline.samples[i].observed[field], 2e-7),
              'Web/file ' + web.samples[i].label + ' ' + field + ' parity');
          }
        }
      }
    }
    report.status = report.rows.length === HOSTS.length &&
      report.rows.every(row => row.status === 'PASS_SCOPED_E07_HALF_WAVE_SOURCE_AND_LOAD')
      ? 'PASS_SCOPED_E07_HALF_WAVE_ONLY'
      : 'HOLD';
  } catch (error) {
    report.status = 'HOLD';
    report.error = String(error.stack || error);
    process.exitCode = 1;
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (site) await new Promise(resolve => site.server.close(resolve));
    report.finishedAt = new Date().toISOString();
    persist();
    console.log('E07 half-wave scoped audit: ' + report.status + '; report: ' + path.join(OUT, 'report.json'));
  }
}
main().catch(error => {
  report.status = 'HOLD';
  report.error = String(error.stack || error);
  process.exitCode = 1;
  persist();
});