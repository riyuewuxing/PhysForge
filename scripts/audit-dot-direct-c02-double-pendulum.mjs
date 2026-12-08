import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

// Scoped C02 browser audit only: one safe authored double-pendulum classroom stock.
// Does not open the normal-mode or Coriolis presets; does not change product code.
const offline = process.argv.includes('--offline');
const model = 'comp-chaos-normal-coriolis';
const preset = 'chaos-double-pendulum';
const viewport = { width: 1440, height: 900 };
const out = path.resolve('artifacts/dot-direct-c02-double-pendulum-' + (offline ? 'offline' : 'web'));
const offlineHtml = path.resolve(process.env.PF_C02_OFFLINE_HTML || 'artifacts/direct-offline-html/c02.html');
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
  rows: [],
  images: [],
  errors: []
};
const near = (label, actual, expected, tol = 1e-9) => {
  assert.ok(Number.isFinite(actual), label + ' is not finite: ' + actual);
  assert.ok(Math.abs(actual - expected) <= tol, label + ': expected ' + expected + ', received ' + actual);
};
const readNumber = async (page, id) => {
  const field = page.getByTestId(id);
  await field.waitFor({ state: 'attached' });
  const value = Number(await field.inputValue());
  assert.ok(Number.isFinite(value), id + ' is not a finite input');
  return value;
};
const parseReadout = text => {
  const match = String(text ?? '').trim().match(/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/i);
  assert.ok(match, 'missing numeric telemetry: ' + text);
  const value = Number(match[0]);
  assert.ok(Number.isFinite(value), 'non-finite telemetry: ' + text);
  return value;
};
const principal = angle => {
  let x = (angle + Math.PI) % (2 * Math.PI);
  if (x < 0) x += 2 * Math.PI;
  return x - Math.PI;
};

// Independent fixed-step RK4 oracle for the standard ideal double-pendulum
// Lagrange equations. This deliberately does not import the app engine.
function acceleration(y, p) {
  const th1 = y[0], th2 = y[1], w1 = y[2], w2 = y[3];
  const d = th1 - th2, sd = Math.sin(d), cd = Math.cos(d), g = 9.8;
  // Euler-Lagrange equations for T=(m1+m2)L1²w1²/2 +
  // m2 L2²w2²/2 + m2 L1 L2 w1 w2 cos(d), V=-(m1+m2)gL1cos(th1)-m2gL2cos(th2).
  // Solve the coupled 2x2 mass matrix rather than reusing the app's explicit acceleration expression.
  const M11 = (p.m1 + p.m2) * p.l1 * p.l1;
  const M12 = p.m2 * p.l1 * p.l2 * cd;
  const M22 = p.m2 * p.l2 * p.l2;
  const rhs1 = -p.m2 * p.l1 * p.l2 * sd * w2 * w2
    - (p.m1 + p.m2) * g * p.l1 * Math.sin(th1);
  const rhs2 = p.m2 * p.l1 * p.l2 * sd * w1 * w1
    - p.m2 * g * p.l2 * Math.sin(th2);
  const det = M11 * M22 - M12 * M12;
  const a1 = (rhs1 * M22 - rhs2 * M12) / det;
  const a2 = (M11 * rhs2 - M12 * rhs1) / det;
  return [w1, w2, a1, a2];
}
const plus = (y, k, factor) => y.map((v, i) => v + k[i] * factor);
function integrateRk4(t, p) {
  assert.ok(Number.isFinite(t) && t >= 0, 'invalid sample time');
  const initial = 135 * Math.PI / 180;
  const y = [initial, initial, 0, 0];
  const n = Math.max(1, Math.ceil(t / 0.0002));
  const h = t / n;
  for (let i = 0; i < n; i++) {
    const k1 = acceleration(y, p);
    const k2 = acceleration(plus(y, k1, h / 2), p);
    const k3 = acceleration(plus(y, k2, h / 2), p);
    const k4 = acceleration(plus(y, k3, h), p);
    for (let j = 0; j < y.length; j++) y[j] += h * (k1[j] + 2 * k2[j] + 2 * k3[j] + k4[j]) / 6;
  }
  return [principal(y[0]), principal(y[1])];
}
function rigidChainOracle(l1, l2, theta1, theta2) {
  const b1 = { x: l1 * Math.sin(theta1), y: -l1 * Math.cos(theta1) };
  const b2 = { x: b1.x + l2 * Math.sin(theta2), y: b1.y - l2 * Math.cos(theta2) };
  return {
    b1,
    b2,
    upperLengthM: Math.hypot(b1.x, b1.y),
    lowerLengthM: Math.hypot(b2.x - b1.x, b2.y - b1.y)
  };
}

async function run() {
  fs.mkdirSync(out, { recursive: true });
  if (offline) {
    assert.ok(fs.existsSync(offlineHtml), 'missing disconnected C02 fixture: ' + offlineHtml);
    report.artifact.sha256 = fileHash(fs.readFileSync(offlineHtml));
  }
  const site = offline ? null : await startDistServer();
  const browser = await launchBrowser();
  const context = await browser.newContext({
    viewport,
    locale: 'zh-CN',
    hasTouch: offline,
    offline,
    serviceWorkers: 'block'
  });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  const errors = report.errors;
  page.on('pageerror', e => errors.push({ kind: 'pageerror', message: e.message }));
  page.on('request', request => {
    const url = request.url();
    if (/^https?:/i.test(url) && (!site || !url.startsWith(site.origin + '/'))) {
      errors.push({ kind: 'external-request', url });
    }
  });
  try {
    if (offline) {
      await page.goto(pathToFileURL(offlineHtml).href);
      await page.locator('[data-preset-id="' + preset + '"]').click();
    } else {
      await page.goto(site.origin + '/PhysForge/?model=' + model);
      await page.waitForFunction(id => document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === id, model);
      await page.getByTestId('preset-select').selectOption(preset);
    }

    const canvasId = offline ? 'sf-canvas' : 'simulation-canvas';
    await page.getByTestId(canvasId).waitFor({ state: 'visible' });
    const readoutId = offline ? 'sf-f11-readouts' : 'f11-readouts';
    const readout = page.getByTestId(readoutId);
    await readout.waitFor({ state: 'visible' });

    const paramId = key => (offline ? 'sf-param-' : 'param-slider-') + key;
    const before = {
      m1: await readNumber(page, paramId('m1Kg')),
      m2: await readNumber(page, paramId('m2Kg')),
      l1: await readNumber(page, paramId('l1M')),
      l2: await readNumber(page, paramId('l2M')),
      theta1Deg: await readNumber(page, paramId('theta1Deg')),
      theta2Deg: await readNumber(page, paramId('theta2Deg'))
    };
    for (const [key, value] of Object.entries({ m1: 1, m2: 1, l1: 1, l2: 1, theta1Deg: 135, theta2Deg: 135 })) {
      near('authored stock ' + key, before[key], value);
    }

    const group = page.getByTestId('direct-scalar-pendulum-masses');
    await group.waitFor({ state: 'visible' });
    const groupBox = await group.boundingBox();
    assert.ok(groupBox && groupBox.width >= 30 && groupBox.height >= 20, 'local mass group is not visibly reachable');
    if (offline) await group.tap(); else await group.click();

    const massEditor = page.getByTestId('direct-scalar-value-m1Kg');
    await massEditor.waitFor({ state: 'visible' });
    const nativeContract = await massEditor.evaluate(el => ({
      type: el.type, min: Number(el.min), max: Number(el.max), step: Number(el.step),
      required: el.required, validBefore: el.checkValidity()
    }));
    assert.equal(nativeContract.type, 'number');
    assert.equal(nativeContract.min, 0.5);
    assert.equal(nativeContract.max, 3);
    assert.equal(nativeContract.step, 0.1);
    assert.equal(nativeContract.required, true);
    assert.equal(nativeContract.validBefore, true);

    await massEditor.fill('4');
    const invalidRejected = await massEditor.evaluate(el => !el.checkValidity());
    assert.equal(invalidRejected, true, 'out-of-range native mass edit was accepted');
    await massEditor.press('Enter');
    await page.waitForTimeout(120);
    near('mass unchanged after invalid edit', await readNumber(page, paramId('m1Kg')), 1);

    await massEditor.fill('1.5');
    const apply = massEditor.locator('xpath=..').getByRole('button', { name: '应用' });
    if (offline) await apply.tap(); else await apply.click();
    await page.waitForFunction(({ id, value }) => Number(document.querySelector('[data-testid="' + id + '"]')?.value) === value,
      { id: paramId('m1Kg'), value: 1.5 });
    const after = {
      m1: await readNumber(page, paramId('m1Kg')),
      m2: await readNumber(page, paramId('m2Kg')),
      l1: await readNumber(page, paramId('l1M')),
      l2: await readNumber(page, paramId('l2M')),
      theta1Deg: await readNumber(page, paramId('theta1Deg')),
      theta2Deg: await readNumber(page, paramId('theta2Deg'))
    };
    near('edited m1', after.m1, 1.5);
    near('unmodified m2', after.m2, 1);
    near('unmodified upper rod', after.l1, 1);
    near('unmodified lower rod', after.l2, 1);
    near('unmodified theta1', after.theta1Deg, 135);
    near('unmodified theta2', after.theta2Deg, 135);

    const initialAngles = await page.evaluate(({ readoutId, offline }) => {
      const root = document.querySelector('[data-testid="' + readoutId + '"]');
      const key = offline ? 'sf-f11-' : 'f11-';
      const val = id => {
        const text = root?.querySelector('[data-testid="' + key + id + '"]')?.textContent || '';
        const match = text.trim().match(/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/i);
        return match ? Number(match[0]) : NaN;
      };
      return {
        time: Number(root?.getAttribute('data-sample-time')),
        theta1: val('dpTheta1'),
        theta2: val('dpTheta2'),
        energyJ: JSON.parse(document.querySelector('[data-testid="'+(offline?'sf-canvas':'simulation-canvas')+'"]')?.dataset.advancedMechanicsRendered||'null')?.obs?.dpEnergyJ??NaN
      };
    }, { readoutId, offline });
    near('edited initial state t', initialAngles.time, 0, 1e-12);
    near('initial theta1 readout', initialAngles.theta1, 135 * Math.PI / 180, 0.001);
    near('initial theta2 readout', initialAngles.theta2, 135 * Math.PI / 180, 0.001);
    const expectedInitialEnergy = -(after.m1 + after.m2) * 9.8 * after.l1 * Math.cos(after.theta1Deg * Math.PI / 180)
      - after.m2 * 9.8 * after.l2 * Math.cos(after.theta2Deg * Math.PI / 180);
    near('independent initial potential-energy readout (J)', initialAngles.energyJ, expectedInitialEnergy, 0.001);

    const initialGeometry = rigidChainOracle(after.l1, after.l2, initialAngles.theta1, initialAngles.theta2);
    near('initial upper rigid-link length', initialGeometry.upperLengthM, after.l1);
    near('initial lower rigid-link length', initialGeometry.lowerLengthM, after.l2);

    const initialPng = await page.screenshot({ path: path.join(out, 'c02-double-pendulum-' + (offline ? 'file' : 'web') + '-m1-1p5-initial.png') });
    report.images.push({
      path: path.basename(path.join(out, 'c02-double-pendulum-' + (offline ? 'file' : 'web') + '-m1-1p5-initial.png')),
      sha256: fileHash(initialPng)
    });

    const play = page.getByTestId(offline ? 'sf-play-pause' : 'btn-play-pause').first();
    if (offline) await play.tap(); else await play.click();
    await page.waitForFunction(({ id, min }) => {
      const el = document.querySelector('[data-testid="' + id + '"]');
      return Number(el?.getAttribute('data-sample-time')) >= min;
    }, { id: readoutId, min: 0.2 }, { timeout: 18000 });

    const dynamic = await page.evaluate(({ readoutId, offline }) => {
      const root = document.querySelector('[data-testid="' + readoutId + '"]');
      const key = offline ? 'sf-f11-' : 'f11-';
      const value = name => {
        const text = root?.querySelector('[data-testid="' + key + name + '"]')?.textContent || '';
        const match = text.trim().match(/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/i);
        return match ? Number(match[0]) : NaN;
      };
      return {
        time: Number(root?.getAttribute('data-sample-time')),
        theta1: value('dpTheta1'),
        theta2: value('dpTheta2'),
        energyDriftDisplayed: value('dpEnergyDriftRel')
      };
    }, { readoutId, offline });
    assert.ok(dynamic.time >= 0.2 && dynamic.time < 1, 'unexpected simulation time: ' + dynamic.time);
    const params = { m1: after.m1, m2: after.m2, l1: after.l1, l2: after.l2 };
    const expected = integrateRk4(dynamic.time, params);
    near('independent RK4 theta1 (rad)', dynamic.theta1, expected[0], 0.0011);
    near('independent RK4 theta2 (rad)', dynamic.theta2, expected[1], 0.0011);
    const geometry = rigidChainOracle(after.l1, after.l2, dynamic.theta1, dynamic.theta2);
    near('sampled upper rigid-link length', geometry.upperLengthM, after.l1);
    near('sampled lower rigid-link length', geometry.lowerLengthM, after.l2);

    const dynamicPng = await page.screenshot({ path: path.join(out, 'c02-double-pendulum-' + (offline ? 'file' : 'web') + '-m1-1p5-dynamic.png') });
    report.images.push({
      path: path.basename(path.join(out, 'c02-double-pendulum-' + (offline ? 'file' : 'web') + '-m1-1p5-dynamic.png')),
      sha256: fileHash(dynamicPng)
    });
    if (offline) await play.tap(); else await play.click();

    report.rows.push({
      status: 'PASS_SCOPED',
      nativeLocalMassEdit: { key: 'm1Kg', before: 1, after: after.m1, invalid4Rejected: invalidRejected, schema: nativeContract },
      unchangedInputs: { m2Kg: after.m2, l1M: after.l1, l2M: after.l2, theta1Deg: after.theta1Deg, theta2Deg: after.theta2Deg },
      initialEnergy: { readoutJ: initialAngles.energyJ, independentJ: expectedInitialEnergy },
      dynamicReadout: {
        timeS: dynamic.time,
        theta1Rad: dynamic.theta1,
        theta1Rk4Rad: expected[0],
        theta2Rad: dynamic.theta2,
        theta2Rk4Rad: expected[1],
        displayedEnergyDrift: dynamic.energyDriftDisplayed
      },
      rigidLengthOracle: {
        initial: { upperLengthM: initialGeometry.upperLengthM, lowerLengthM: initialGeometry.lowerLengthM },
        sampled: { upperLengthM: geometry.upperLengthM, lowerLengthM: geometry.lowerLengthM },
        note: 'Analytic rigid-chain coordinates computed independently from visible live parameters and angle readouts; not a pixel-derived rod-length measurement.'
      },
      interaction: offline ? 'browser-native tap + numeric editor on disconnected file origin' : 'real browser mouse + model-local numeric editor'
    });
    assert.equal(errors.length, 0, 'browser error or external network request observed: ' + JSON.stringify(errors));
    report.status = 'PASS_SCOPED';
  } catch (error) {
    report.status = 'HOLD';
    report.failure = String(error && (error.stack || error));
    try {
      const png = await page.screenshot({ path: path.join(out, 'c02-double-pendulum-' + (offline ? 'file' : 'web') + '-HOLD.png') });
      report.images.push({ path: 'HOLD.png', sha256: fileHash(png) });
    } catch {}
    throw error;
  } finally {
    report.errors = errors;
    fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2) + '\n');
    await context.close();
    await browser.close();
    if (site?.server) await new Promise(resolve => { site.server.close(resolve); site.server.closeAllConnections?.(); });
  }
}
await run();
