import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

// Narrow E09 direct-input candidate: one safe classroom forced-RLC stock, at t=0 only.
// This audits the native source-amplitude scalar; it reuses, rather than replays, prior frequency/phase and transient evidence.
const offline = process.argv.includes('--offline');
const model = 'em-lc-rlc-oscillation';
const preset = 'rlc-detuned-driven';
const viewport = { width: 1440, height: 900 };
const out = path.resolve('artifacts/dot-direct-e09-detuned-um-' + (offline ? 'offline' : 'web'));
const offlineHtml = path.resolve(process.env.PF_E09_UM_OFFLINE_HTML || 'artifacts/direct-offline-html/e09-detuned-driven.html');
const fileHash = bytes => createHash('sha256').update(bytes).digest('hex');
const sourceSha = () => {
  for (const value of [process.env.GITHUB_SHA, process.env.PHYSFORGE_AUDIT_SOURCE_SHA]) {
    if (value && /^[0-9a-f]{40}$/i.test(value.trim())) return value.trim();
  }
  try { return execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(); }
  catch { return 'UNKNOWN'; }
};
const report = {
  source: sourceSha(),
  host: offline ? 'disconnected file://' : 'public local web build',
  model,
  preset,
  viewport,
  status: 'PENDING',
  artifact: offline ? { path: offlineHtml, sha256: null } : null,
  reusedEvidence: [
    { run: 48030998120, scope: 'already verified LC-lossless-detuned direct frequency-rail interaction and authored 4 rad/s readback; not replayed' },
    { run: 48032819381, scope: 'already verified disconnected frequency rail, rendered omega and detuned equation; not replayed' },
    { run: 47469114447, scope: 'existing rlc-detuned-driven transient/media and reference-phase evidence; not replayed' },
    { run: 47469390812, scope: 'existing real 4→8 rad/s detuning and phase-change evidence; not replayed' }
  ],
  rows: [],
  images: [],
  errors: []
};
const near = (label, actual, expected, tolerance = 0.001) => {
  assert.ok(Number.isFinite(actual), label + ' is not finite: ' + actual);
  assert.ok(Math.abs(actual - expected) <= tolerance,
    label + ': expected ' + expected + ' ± ' + tolerance + ', received ' + actual);
};
const readParam = async (page, host, key) => {
  // Enum and inactive numeric inspector controls need not have test IDs or be mounted.
  // These are the parameter values attached by the product to the actually painted LC frame.
  const rendered = await readRendered(page, host);
  assert.ok(rendered && Object.hasOwn(rendered, key), 'missing rendered parameter ' + key);
  return rendered[key];
};
async function readRendered(page, host) {
  const canvasId = host === 'file' ? 'sf-canvas' : 'simulation-canvas';
  return page.evaluate(({ canvasId }) => {
    const canvas = document.querySelector('[data-testid="' + canvasId + '"]');
    const raw = canvas?.dataset.lcRendered;
    return raw ? JSON.parse(raw) : null;
  }, { canvasId });
}
async function captureReadout(page, host) {
  const offline = host === 'file';
  const rootId = offline ? 'sf-lc-readouts' : 'lc-readouts';
  return page.evaluate(({ rootId, offline }) => {
    const root = document.querySelector('[data-testid="' + rootId + '"]');
    const prefix = offline ? 'sf-lc-' : 'lc-';
    const value = key => {
      const text = root?.querySelector('[data-testid="' + prefix + key + '"]')?.textContent || '';
      const match = text.trim().match(/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/i);
      return match ? Number(match[0]) : NaN;
    };
    return {
      sampleTime: Number(root?.getAttribute('data-sample-time')),
      status: root?.querySelector('[data-testid="' + (offline ? 'sf-lc-status' : 'lc-status') + '"]')?.textContent?.trim() || '',
      chargeQ: value('chargeQ'),
      currentI: value('currentI'),
      uDriveV: value('uDriveV'),
      referenceCurrentPeak: value('referenceCurrentPeak'),
      impedanceMag: value('impedanceMag')
    };
  }, { rootId, offline });
}
function independentDrivenReference({ Um, omega, resistance, inductance, capacitance }) {
  const XL = omega * inductance;
  const XC = 1 / (omega * capacitance);
  const deltaX = XL - XC;
  const impedanceMag = Math.hypot(resistance, deltaX);
  return {
    XL,
    XC,
    deltaX,
    impedanceMag,
    referenceCurrentPeak: Um / impedanceMag,
    referencePhaseRad: Math.atan2(deltaX, resistance)
  };
}
async function run() {
  await fs.promises.mkdir(out, { recursive: true });
  if (offline) {
    assert.ok(fs.existsSync(offlineHtml), 'missing disconnected E09 fixture: ' + offlineHtml);
    report.artifact.sha256 = fileHash(fs.readFileSync(offlineHtml));
  }
  const site = offline ? null : await startDistServer();
  const browser = await launchBrowser();
  const host = offline ? 'file' : 'web';
  let page;
  try {
    const context = await browser.newContext({
      viewport,
      locale: 'zh-CN',
      hasTouch: offline,
      offline,
      serviceWorkers: 'block'
    });
    page = await context.newPage();
    page.setDefaultTimeout(12000);
    page.on('pageerror', error => report.errors.push({ kind: 'pageerror', message: error.message }));
    page.on('request', request => {
      const url = request.url();
      if (/^https?:/i.test(url) && (!site || !url.startsWith(site.origin + '/'))) {
        report.errors.push({ kind: 'external-request', url });
      }
    });
    if (offline) {
      await page.goto(pathToFileURL(offlineHtml).href);
      await page.locator('[data-preset-id="' + preset + '"]').click();
    } else {
      await page.goto(site.origin + '/PhysForge/?model=' + model);
      await page.waitForFunction(id =>
        document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === id, model);
      await page.getByTestId('preset-select').selectOption(preset);
    }

    const canvasId = offline ? 'sf-canvas' : 'simulation-canvas';
    await page.getByTestId(canvasId).waitFor({ state: 'visible' });
    const readoutsId = offline ? 'sf-lc-readouts' : 'lc-readouts';
    await page.getByTestId(readoutsId).waitFor({ state: 'visible' });
    await page.waitForFunction(id => {
      const canvas = document.querySelector('[data-testid="' + id + '"]');
      return Boolean(canvas?.dataset.lcRendered);
    }, canvasId);

    const stock = {
      mode: await readParam(page, host, 'mode'),
      inductanceH: Number(await readParam(page, host, 'inductanceH')),
      capacitanceF: Number(await readParam(page, host, 'capacitanceF')),
      resistanceR: Number(await readParam(page, host, 'resistanceR')),
      initialChargeC: Number(await readParam(page, host, 'initialChargeC')),
      driveVoltAmpUm: Number(await readParam(page, host, 'driveVoltAmpUm')),
      driveOmega: Number(await readParam(page, host, 'driveOmega'))
    };
    assert.equal(stock.mode, 'rlc-ac-resonance');
    near('authored stock L', stock.inductanceH, 0.25, 1e-12);
    near('authored stock C', stock.capacitanceF, 0.1, 1e-12);
    near('authored stock R', stock.resistanceR, 0.8, 1e-12);
    // This stock omits initialChargeC: the dormant schema default is 0.5 C, but driven mode constructs a zero-charge state.
    near('authored stock dormant charge setting', stock.initialChargeC, 0.5, 1e-12);
    near('authored stock source amplitude', stock.driveVoltAmpUm, 10, 1e-12);
    near('authored stock drive angular frequency', stock.driveOmega, 4, 1e-12);

    const initialRendered = await readRendered(page, host);
    const initialReadout = await captureReadout(page, host);
    assert.ok(initialRendered, 'missing actual rendered LC telemetry');
    near('stock epoch t', initialRendered.t, 0, 1e-12);
    near('stock initial charge q0', initialRendered.chargeQ, 0, 1e-12);
    near('stock initial current i0', initialRendered.currentI, 0, 1e-12);
    near('stock source voltage at zero phase', initialRendered.uDriveV, 10, 0.001);
    const stockOracle = independentDrivenReference({
      Um: 10, omega: 4, resistance: 0.8, inductance: 0.25, capacitance: 0.1
    });
    near('stock independent impedance', initialRendered.impedanceMag, stockOracle.impedanceMag);
    near('stock independent current reference', initialRendered.referenceCurrentPeak, stockOracle.referenceCurrentPeak);
    near('stock independent impedance phase convention', initialRendered.referencePhaseRad, stockOracle.referencePhaseRad);
    near('stock visible current reference', initialReadout.referenceCurrentPeak, stockOracle.referenceCurrentPeak);
    near('stock visible impedance', initialReadout.impedanceMag, stockOracle.impedanceMag);
    near('stock visible sample time', initialReadout.sampleTime, 0, 1e-12);

    const beforePng = await page.screenshot({ path: path.join(out, 'e09-detuned-driven-' + host + '-authored-stock-t0.png') });
    report.images.push({
      path: path.basename(path.join(out, 'e09-detuned-driven-' + host + '-authored-stock-t0.png')),
      sha256: fileHash(beforePng)
    });

    const group = page.getByTestId('direct-scalar-lc-circuit');
    await group.waitFor({ state: 'visible' });
    const groupBox = await group.boundingBox();
    assert.ok(groupBox && groupBox.width >= 28 && groupBox.height >= 18,
      'model-local LC/RLC scalar control group is not visibly reachable');
    if (offline) await group.tap(); else await group.click();

    const editor = page.getByTestId('direct-scalar-value-driveVoltAmpUm');
    await editor.waitFor({ state: 'visible' });
    const schema = await editor.evaluate(el => ({
      type: el.type, min: Number(el.min), max: Number(el.max), step: Number(el.step),
      required: el.required, validBefore: el.checkValidity()
    }));
    assert.deepEqual(schema, {
      type: 'number', min: 0, max: 20, step: 2, required: true, validBefore: true
    });
    await editor.fill('11');
    const invalidGridRejected = await editor.evaluate(el => !el.checkValidity());
    assert.equal(invalidGridRejected, true, 'odd source amplitude must fail the schema step of 2 V');
    await editor.press('Enter');
    await page.waitForTimeout(100);
    near('source amplitude unchanged after invalid step', Number(await readParam(page, host, 'driveVoltAmpUm')), 10, 1e-12);
    const invalidState = await readRendered(page, host);
    near('invalid input leaves t=0', invalidState.t, 0, 1e-12);
    near('invalid input leaves reference amplitude unchanged', invalidState.referenceCurrentPeak, stockOracle.referenceCurrentPeak);

    await editor.fill('12');
    assert.equal(await editor.evaluate(el => el.checkValidity()), true, '12 V must lie on the native 2 V lattice');
    const apply = editor.locator('xpath=..').getByRole('button', { name: '应用' });
    if (offline) await apply.tap(); else await apply.click();
    await page.waitForFunction(id => {
      const raw = document.querySelector('[data-testid="' + id + '"]')?.dataset.lcRendered;
      return Boolean(raw) && JSON.parse(raw).driveVoltAmpUm === 12;
    }, canvasId);

    const edited = {
      ...stock,
      driveVoltAmpUm: Number(await readParam(page, host, 'driveVoltAmpUm'))
    };
    near('native edited source amplitude', edited.driveVoltAmpUm, 12, 1e-12);
    for (const key of ['inductanceH', 'capacitanceF', 'resistanceR', 'driveOmega', 'initialChargeC']) {
      const value = Number(await readParam(page, host, key));
      near('unmodified ' + key, value, Number(stock[key]), 1e-12);
    }
    const finalRendered = await readRendered(page, host);
    const finalReadout = await captureReadout(page, host);
    const editedOracle = independentDrivenReference({
      Um: 12, omega: stock.driveOmega, resistance: stock.resistanceR,
      inductance: stock.inductanceH, capacitance: stock.capacitanceF
    });
    near('native edit stays at t=0', finalRendered.t, 0, 1e-12);
    near('initial charge remains zero', finalRendered.chargeQ, 0, 1e-12);
    near('initial current remains zero', finalRendered.currentI, 0, 1e-12);
    near('actual source voltage at zero drive phase', finalRendered.uDriveV, 12, 0.001);
    near('zero-state inductor voltage equals source at t=0', finalRendered.uIndV, 12, 0.001);
    near('edited independent impedance magnitude', finalRendered.impedanceMag, editedOracle.impedanceMag);
    near('edited independent current reference amplitude', finalRendered.referenceCurrentPeak, editedOracle.referenceCurrentPeak);
    near('edited independent impedance phase unchanged', finalRendered.referencePhaseRad, editedOracle.referencePhaseRad);
    near('reference current responds linearly to Um', finalRendered.referenceCurrentPeak / initialRendered.referenceCurrentPeak, 1.2, 0.001);
    near('visible edited current reference', finalReadout.referenceCurrentPeak, editedOracle.referenceCurrentPeak);
    near('visible edited impedance', finalReadout.impedanceMag, editedOracle.impedanceMag);
    near('visible edited sample time', finalReadout.sampleTime, 0, 1e-12);
    near('visible q remains zero', finalReadout.chargeQ, 0, 0.001);
    near('visible i remains zero', finalReadout.currentI, 0, 0.001);
    near('visible source voltage equals edited Um at t=0', finalReadout.uDriveV, 12, 0.001);
    assert.match(finalReadout.status, /有吸引的周期稳态参考/,
      'damped detuned mode should label its steady-state current as a reference, not as the current measured at t=0');

    const afterPng = await page.screenshot({ path: path.join(out, 'e09-detuned-driven-' + host + '-um12-t0.png') });
    report.images.push({
      path: path.basename(path.join(out, 'e09-detuned-driven-' + host + '-um12-t0.png')),
      sha256: fileHash(afterPng)
    });
    assert.equal(report.errors.length, 0, 'page error or external network request observed: ' + JSON.stringify(report.errors));
    report.rows.push({
      status: 'PASS_SCOPED',
      preset,
      host: offline ? 'browser-native tap and numeric input on disconnected file origin' : 'real browser mouse and numeric input on public web build',
      scope: 'One native U_m scalar edit at t=0 only; no frequency rail movement or time advancement.',
      stock,
      nativeEdit: {
        group: 'lc-circuit',
        key: 'driveVoltAmpUm',
        before: 10,
        after: 12,
        invalidOddValue11Rejected: invalidGridRejected,
        schema
      },
      before: { rendered: initialRendered, visible: initialReadout, independent: stockOracle },
      after: { rendered: finalRendered, visible: finalReadout, independent: editedOracle },
      reuseOnly: report.reusedEvidence,
      limitations: [
        'One stock and one viewport only; no E09 model-wide or A–G signoff.',
        'No simulation time was advanced. Existing time-domain, frequency-rail and phase proofs are cited and not replayed.',
        'This is an abstract idealized classroom RLC simulation, not construction guidance or physical-hardware evidence.'
      ]
    });
    report.status = 'PASS_SCOPED';
  } catch (error) {
    report.status = 'HOLD';
    report.failure = {
      name: error?.name || 'Error',
      message: String(error?.message || error),
      stack: String(error?.stack || '').split('\n').slice(0, 5)
    };
    if (page) {
      try {
        const png = await page.screenshot({ path: path.join(out, 'e09-detuned-driven-' + host + '-HOLD.png') });
        report.images.push({
          path: path.basename(path.join(out, 'e09-detuned-driven-' + host + '-HOLD.png')),
          sha256: fileHash(png)
        });
      } catch {}
    }
  } finally {
    await browser.close();
    if (site) await new Promise(resolve => site.server.close(resolve));
  }
  await fs.promises.writeFile(path.join(out, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  process.stdout.write(JSON.stringify(report, null, 2) + '\n');
  if (report.status !== 'PASS_SCOPED') process.exitCode = 1;
}
await run();
