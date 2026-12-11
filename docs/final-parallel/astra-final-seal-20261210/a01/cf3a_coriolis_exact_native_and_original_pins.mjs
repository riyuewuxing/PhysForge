import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer } from '../../../../scripts/visual-audit.mjs';

// One previously unpaired, benign authored C02 Coriolis classroom preset only.
// No double-pendulum or already-paired normal-mode stock is opened here.
const offline = process.argv.includes('--offline');
const model = 'comp-chaos-normal-coriolis';
const preset = 'coriolis-rotating-disk';
const viewport = { width: 1440, height: 900 };
const out = path.resolve('artifacts/dot-direct-c02-coriolis-' + (offline ? 'offline' : 'web'));
const offlineHtml = path.resolve(process.env.PF_C02_OFFLINE_HTML || 'artifacts/direct-offline-html/c02-coriolis.html');
const fileHash = bytes => createHash('sha256').update(bytes).digest('hex');
const PRODUCT_PINS = {
  'simulations/comp-chaos-normal-coriolis/plugin.ts': '28f52949fa7ad2e4f1fdbf4607319353a358e662',
  'simulations/comp-chaos-normal-coriolis/engine.ts': '38ad992b73c310b19296a37abc0a0967a520d9ee',
  'simulations/comp-chaos-normal-coriolis/presets.ts': '092f44226fcf3f196a58602066b95b352492a174',
  'simulations/comp-chaos-normal-coriolis/PHYSICS_SPEC.md': 'e8e878aedc6a64380ff64ce6693df0851c30770c',
  'apps/web/src/App.tsx': '53ff479264c610e1f94747cceb271b72fed7f9f6',
  'apps/web/src/components/SimulationStage.tsx': 'b0179cf72dc6381f0424fa7209ec74849fd54d65',
  'apps/web/src/components/DirectScalarControls.tsx': 'd79ea1dfd67a1b8e9b4aceb3c1e66b715a48b433',
  'apps/web/src/components/RightControlPanel.tsx': 'd524f55e23e97e8b0c8d89e1e53003efa361d535',
  'apps/singlefile-exporter/src/SingleFileApp.tsx': '84bea6359053ef0e4ecf8905c7230b3e5c7866ad',
  'apps/singlefile-exporter/export.mjs': '2dbf0a19a84c77e19d2662e74cd74eb03d4efc17',
  'scripts/visual-audit.mjs': 'd16be8bfe52288d66dd30804c570b8ebee7d2c45'
};
assert.equal(execFileSync('git',['rev-parse','475d3ddd6b8cb3df8a3aa36cf47c4133b7f63ba0:apps/singlefile-exporter/export.mjs'],{encoding:'utf8'}).trim(),'78e2b7acdfa281a611e3fafd844715ea9d43e7c6','retain independent historical pin');
assert.equal(execFileSync('git',['rev-parse','cf3a613aa2cf696c00306b7315b6c5a35aca7839:apps/singlefile-exporter/export.mjs'],{encoding:'utf8'}).trim(),'2dbf0a19a84c77e19d2662e74cd74eb03d4efc17','exact current exporter pin');
if(offline)assert.equal(fileHash(fs.readFileSync(offlineHtml)),'d7b82899d74d84ee608ebb96ea860963ba08acd4d3d861ff956c2d6c4acf84cb','exact shipped native pupil HTML, not an arbitrary equivalent build');
const sourceSha = () => {
  for (const value of [process.env.GITHUB_SHA, process.env.PHYSFORGE_AUDIT_SOURCE_SHA]) {
    if (value && /^[0-9a-f]{40}$/i.test(value.trim())) return value.trim();
  }
  try { return execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(); }
  catch { return 'UNKNOWN'; }
};
const report = {
  source: sourceSha(),
  sourceBase: 'cf3a613aa2cf696c00306b7315b6c5a35aca7839',
  earlierSourceBase: '475d3ddd6b8cb3df8a3aa36cf47c4133b7f63ba0',
  originalGuard: 'Previously failed on pre-short-shell exporter pin, genuine negative kept at run 48747861798',
  host: offline ? 'disconnected file://' : 'public local web build',
  model,
  preset,
  viewport,
  status: 'PENDING',
  artifact: offline ? { path: offlineHtml, sha256: null } : null,
  authoredStock: { mode: 'coriolis-disk', diskOmegaRadps: 1.2, puckSpeedMps: 0.9 },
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
  assert.ok(Number.isFinite(value), id + ' is not a finite native control');
  return value;
};
const parseTelemetry = text => {
  const match = String(text ?? '').trim().match(/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/i);
  assert.ok(match, 'missing numeric C02 telemetry: ' + text);
  const value = Number(match[0]);
  assert.ok(Number.isFinite(value), 'non-finite C02 telemetry: ' + text);
  return value;
};
const checkProductPins = () => {
  for (const [file, expected] of Object.entries(PRODUCT_PINS)) {
    const actual = execFileSync('git', ['rev-parse', 'HEAD:' + file], { encoding: 'utf8' }).trim();
    assert.equal(actual, expected, 'R449 product/UI source pin changed: ' + file);
  }
};
const timeAndReadouts = async (page, readoutId, prefix) => page.evaluate(({ readoutId, prefix }) => {
  const root = document.querySelector('[data-testid="' + readoutId + '"]');
  const value = key => {
    const raw = root?.querySelector('[data-testid="' + prefix + key + '"]')?.textContent || '';
    const match = raw.trim().match(/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/i);
    return match ? Number(match[0]) : NaN;
  };
  return {
    time: Number(root?.getAttribute('data-sample-time')),
    labRadius: value('labRadius'),
    rotRadius: value('rotRadius'),
    positionError: value('coriolisDeviation'),
    velocityError: value('coriolisVelocityError'),
    coriolisAccel: value('coriolisAccel'),
    centrifugalAccel: value('centrifugalAccel')
  };
}, { readoutId, prefix });

async function run() {
  fs.mkdirSync(out, { recursive: true });
  checkProductPins();
  if (offline) {
    assert.ok(fs.existsSync(offlineHtml), 'missing true disconnected C02 fixture: ' + offlineHtml);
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
  page.on('pageerror', error => report.errors.push({ kind: 'pageerror', message: error.message }));
  page.on('request', request => {
    const url = request.url();
    if (/^https?:/i.test(url) && (!site || !url.startsWith(site.origin + '/'))) {
      report.errors.push({ kind: 'external-request', url });
    }
  });
  try {
    if (offline) {
      await page.goto(pathToFileURL(offlineHtml).href);
      await page.locator('[data-preset-id="' + preset + '"]').click();
      assert.ok(page.url().startsWith('file:'), 'offline case did not remain on file origin');
    } else {
      await page.goto(site.origin + '/PhysForge/?model=' + model);
      await page.waitForFunction(id => document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === id, model);
      await page.getByTestId('preset-select').selectOption(preset);
    }

    const canvasId = offline ? 'sf-canvas' : 'simulation-canvas';
    await page.getByTestId(canvasId).waitFor({ state: 'visible' });
    const readoutId = offline ? 'sf-f11-readouts' : 'f11-readouts';
    await page.getByTestId(readoutId).waitFor({ state: 'visible' });
    const modeSelector = offline ? page.getByTestId('sf-param-mode') : page.locator('#param-mode');
    await modeSelector.waitFor({ state: 'visible' });
    assert.equal(await modeSelector.inputValue(), 'coriolis-disk', 'authored selector did not select Coriolis mode');

    const paramId = key => (offline ? 'sf-param-' : 'param-slider-') + key;
    const beforeOmega = await readNumber(page, paramId('diskOmegaRadps'));
    const beforeSpeed = await readNumber(page, paramId('puckSpeedMps'));
    near('authored Ω', beforeOmega, 1.2);
    near('authored inertial puck speed', beforeSpeed, 0.9);
    assert.equal(await page.getByTestId(paramId('m1Kg')).count(), 0,
      'pendulum mass control leaked into the mode-local Coriolis parameter set');

    const group = page.getByTestId('direct-scalar-coriolis-inputs');
    await group.waitFor({ state: 'visible' });
    const groupBox = await group.boundingBox();
    assert.ok(groupBox && groupBox.width >= 30 && groupBox.height >= 20,
      'model-local Coriolis input group is not visibly reachable');
    if (offline) await group.tap(); else await group.click();

    const speedInput = page.getByTestId('direct-scalar-value-puckSpeedMps');
    await speedInput.waitFor({ state: 'visible' });
    const contract = await speedInput.evaluate(element => ({
      type: element.type, min: Number(element.min), max: Number(element.max), step: Number(element.step),
      required: element.required, validBefore: element.checkValidity()
    }));
    assert.equal(contract.type, 'number');
    assert.equal(contract.min, 0);
    assert.equal(contract.max, 2);
    assert.equal(contract.step, 0.1);
    assert.equal(contract.required, true);
    assert.equal(contract.validBefore, true);

    // Native out-of-range rejection must not silently change the parameter.
    await speedInput.fill('2.1');
    const invalidRejected = await speedInput.evaluate(element => !element.checkValidity());
    assert.equal(invalidRejected, true, 'out-of-range native puck-speed edit was valid');
    await speedInput.press('Enter');
    await page.waitForTimeout(100);
    near('invalid speed edit preserved current stock', await readNumber(page, paramId('puckSpeedMps')), 0.9);

    await speedInput.fill('1.3');
    assert.equal(await speedInput.evaluate(element => element.checkValidity()), true,
      '1.3 m/s is not accepted by the declared native 0.1 m/s grid');
    const apply = speedInput.locator('xpath=..').getByRole('button', { name: '应用' });
    if (offline) await apply.tap(); else await apply.click();
    await page.waitForFunction(({ id, value }) =>
      Number(document.querySelector('[data-testid="' + id + '"]')?.value) === value,
      { id: paramId('puckSpeedMps'), value: 1.3 });
    const afterOmega = await readNumber(page, paramId('diskOmegaRadps'));
    const afterSpeed = await readNumber(page, paramId('puckSpeedMps'));
    near('Ω unchanged by speed edit', afterOmega, 1.2);
    near('native edited inertial speed', afterSpeed, 1.3);

    const prefix = offline ? 'sf-f11-' : 'f11-';
    const initial = await timeAndReadouts(page, readoutId, prefix);
    near('edited initial-state time', initial.time, 0, 1e-12);
    near('initial lab radius', initial.labRadius, 0, 0.001);
    near('initial rotating radius', initial.rotRadius, 0, 0.001);
    near('initial Coriolis magnitude 2|Ω|v', initial.coriolisAccel, 2 * Math.abs(afterOmega) * afterSpeed, 0.0015);
    near('initial centrifugal acceleration', initial.centrifugalAccel, 0, 0.001);
    near('initial independent-frame position error', initial.positionError, 0, 0.001);
    near('initial independent-frame velocity error', initial.velocityError, 0, 0.001);

    const initialPngPath = path.join(out, 'c02-coriolis-' + (offline ? 'file' : 'web') + '-v1p3-initial.png');
    const initialPng = await page.screenshot({ path: initialPngPath });
    report.images.push({ path: path.basename(initialPngPath), sha256: fileHash(initialPng) });

    const play = page.getByTestId(offline ? 'sf-play-pause' : 'btn-play-pause').first();
    if (offline) await play.tap(); else await play.click();
    await page.waitForFunction(id => Number(document.querySelector('[data-testid="' + id + '"]')?.getAttribute('data-sample-time')) >= 0.25,
      readoutId, { timeout: 18000 });
    const dynamic = await timeAndReadouts(page, readoutId, prefix);
    assert.ok(dynamic.time >= 0.25 && dynamic.time < 1,
      'unexpected Coriolis demo sample time: ' + dynamic.time);

    // Independent closed-form transform of inertial uniform motion into the
    // uniformly rotating frame. This does not import or reuse the app engine.
    const omega = afterOmega, speed = afterSpeed, t = dynamic.time;
    const angle = omega * t;
    const expected = {
      labRadius: speed * t,
      rotX: speed * t * Math.cos(angle),
      rotY: -speed * t * Math.sin(angle),
      rotVx: speed * Math.cos(angle) - omega * speed * t * Math.sin(angle),
      rotVy: -speed * Math.sin(angle) - omega * speed * t * Math.cos(angle)
    };
    expected.coriolisAccel = 2 * Math.abs(omega) * Math.hypot(expected.rotVx, expected.rotVy);
    expected.centrifugalAccel = omega * omega * expected.labRadius;
    near('independent inertial-frame radius v₀t', dynamic.labRadius, expected.labRadius, 0.0015);
    near('independent rotating-frame radius |R(-Ωt)r|=v₀t', dynamic.rotRadius, Math.hypot(expected.rotX, expected.rotY), 0.0015);
    near('independent Coriolis acceleration magnitude', dynamic.coriolisAccel, expected.coriolisAccel, 0.002);
    near('independent centrifugal acceleration magnitude', dynamic.centrifugalAccel, expected.centrifugalAccel, 0.002);
    assert.ok(dynamic.positionError <= 0.001, 'position mismatch exceeds visible 0.001 precision: ' + dynamic.positionError);
    assert.ok(dynamic.velocityError <= 0.001, 'velocity mismatch exceeds visible 0.001 precision: ' + dynamic.velocityError);

    if (offline) await play.tap(); else await play.click();
    const dynamicPngPath = path.join(out, 'c02-coriolis-' + (offline ? 'file' : 'web') + '-v1p3-dynamic.png');
    const dynamicPng = await page.screenshot({ path: dynamicPngPath });
    report.images.push({ path: path.basename(dynamicPngPath), sha256: fileHash(dynamicPng) });
    report.rows.push({
      status: 'PASS_SCOPED',
      modeLocalNativeInput: {
        group: '旋转系初始条件', key: 'puckSpeedMps', before: beforeSpeed, after: afterSpeed,
        nativeContract: contract, invalid2p1Rejected: invalidRejected, diskOmegaRadpsUnchanged: afterOmega
      },
      authoredInitialTimeS: initial.time,
      dynamicReadouts: dynamic,
      independentRotatingFrameOracle: expected,
      scopeLimit: 'One authored Coriolis stock and one object-local initial-speed edit only; not a Coriolis model-wide or whole-C02 signoff.'
    });
    assert.equal(report.errors.length, 0, 'page error or off-origin network request observed: ' + JSON.stringify(report.errors));
    report.status = 'PASS_SCOPED';
  } catch (error) {
    report.status = 'HOLD';
    report.failure = String(error && (error.stack || error));
    try {
      const pngPath = path.join(out, 'c02-coriolis-' + (offline ? 'file' : 'web') + '-HOLD.png');
      const png = await page.screenshot({ path: pngPath });
      report.images.push({ path: path.basename(pngPath), sha256: fileHash(png) });
    } catch {}
    throw error;
  } finally {
    fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2) + '\n');
    await context.close();
    await browser.close();
    if (site && site.server) await new Promise(resolve => {
      site.server.close(resolve);
      if (site.server.closeAllConnections) site.server.closeAllConnections();
    });
  }
}
await run();
