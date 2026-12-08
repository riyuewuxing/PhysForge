import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

// Scoped E08 evidence candidate: one benign classroom ideal multi-tap transformer stock.
// The model remains a quasistatic RMS abstraction; no physical electrical apparatus is used.
const offline = process.argv.includes('--offline');
const model = 'em-transformer-grid';
const preset = 'multi-tap-dual-secondary';
const viewport = { width: 1440, height: 900 };
const out = path.resolve('artifacts/dot-direct-e08-dual-secondary-' + (offline ? 'offline' : 'web'));
const offlineHtml = path.resolve(process.env.PF_E08_OFFLINE_HTML || 'artifacts/direct-offline-html/e08-dual-secondary.html');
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
const near = (label, actual, expected, tolerance = 0.015) => {
  assert.ok(Number.isFinite(actual), label + ' is not finite: ' + actual);
  assert.ok(Math.abs(actual - expected) <= tolerance,
    label + ': expected ' + expected + ' ± ' + tolerance + ', received ' + actual);
};
const readParam = async (page, host, key) => {
  const field = page.getByTestId((host === 'file' ? 'sf-param-' : 'param-slider-') + key);
  await field.waitFor({ state: 'attached' });
  const value = Number(await field.inputValue());
  assert.ok(Number.isFinite(value), key + ' is not a finite native parameter');
  return value;
};
const parseReadout = text => {
  const match = String(text ?? '').trim().match(/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/i);
  assert.ok(match, 'missing numeric transformer telemetry: ' + text);
  const value = Number(match[0]);
  assert.ok(Number.isFinite(value), 'non-finite transformer telemetry: ' + text);
  return value;
};
async function applyLocalScalar(page, host, groupId, key, value, expectedSchema) {
  const action = host === 'file' ? async locator => locator.tap() : async locator => locator.click();
  const group = page.getByTestId('direct-scalar-' + groupId);
  await group.waitFor({ state: 'visible' });
  const box = await group.boundingBox();
  assert.ok(box && box.width >= 28 && box.height >= 18, 'native apparatus scalar group is not visibly reachable: ' + groupId);
  await action(group);
  const editor = page.getByTestId('direct-scalar-value-' + key);
  await editor.waitFor({ state: 'visible' });
  const contract = await editor.evaluate(el => ({
    type: el.type,
    min: Number(el.min),
    max: Number(el.max),
    step: Number(el.step),
    required: el.required,
    validBefore: el.checkValidity()
  }));
  assert.equal(contract.type, 'number', key + ' must use a native numeric field');
  assert.equal(contract.min, expectedSchema.min);
  assert.equal(contract.max, expectedSchema.max);
  assert.equal(contract.step, expectedSchema.step);
  assert.equal(contract.required, true);
  assert.equal(contract.validBefore, true);
  await editor.fill(String(value));
  assert.equal(await editor.evaluate(el => el.checkValidity()), true, key + ' valid value rejected by native validity');
  const apply = editor.locator('xpath=..').getByRole('button', { name: '应用' });
  await action(apply);
  const inputId = (host === 'file' ? 'sf-param-' : 'param-slider-') + key;
  await page.waitForFunction(({ id, value }) =>
    Number(document.querySelector('[data-testid="' + id + '"]')?.value) === value, { id: inputId, value });
  near(key + ' committed native parameter', await readParam(page, host, key), value, 1e-12);
  return contract;
}
async function readActual(page, host) {
  const offline = host === 'file';
  const rootId = offline ? 'sf-transformer-readouts' : 'transformer-readouts';
  return page.evaluate(({ rootId, offline }) => {
    const root = document.querySelector('[data-testid="' + rootId + '"]');
    const canvas = document.querySelector('[data-testid="' + (offline?'sf-canvas':'simulation-canvas') + '"]');
    const frame=JSON.parse(canvas?.dataset.transformerRendered||'null');
    const prefix = offline ? 'sf-transformer-' : 'transformer-';
    const value = key => {
      const text = root?.querySelector('[data-testid="' + prefix + key + '"]')?.textContent || '';
      const match = text.trim().match(/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/i);
      return match ? Number(match[0]) : NaN;
    };
    return {
      frame,
      sampleTime: Number(root?.getAttribute('data-sample-time')),
      status: root?.querySelector('[data-testid="' + (offline ? 'sf-transformer-status' : 'transformer-status') + '"]')?.textContent?.trim() || '',
      uSourceV: value('uSourceV'),
      u1: value('u1'),
      i1: value('i1'),
      u2: value('u2'),
      i2: value('i2'),
      u3: value('u3'),
      i3: value('i3'),
      pInW: value('pInW'),
      pTransformerInW: value('pTransformerInW'),
      pLineLossW: value('pLineLossW'),
      pUserW: value('pUserW')
    };
  }, { rootId, offline });
}
function independentIdealLoadOracle(params) {
  assert.equal(params.primaryR0, 0, 'this independent relation is scoped to the stock zero-primary-loss circuit');
  assert.equal(params.branch3Closed, true, 'dual-secondary stock requires the second secondary load to be connected');
  const u1 = params.sourceU0;
  const u2 = u1 * params.n2Ratio / params.n1Ratio;
  const u3 = u1 * params.n3Ratio / params.n1Ratio;
  const i2 = u2 * params.parallelUsersCount / params.loadR2;
  const i3 = u3 / params.loadR3;
  const p2 = u2 * i2;
  const p3 = u3 * i3;
  return {
    u1,
    u2,
    u3,
    i1: (p2 + p3) / u1,
    i2,
    i3,
    p2,
    p3,
    pTotal: p2 + p3
  };
}
function assertMatchesIndependentModel(actual, expected, label) {
  near(label + ' ideal primary voltage', actual.u1, expected.u1);
  near(label + ' secondary-2 turns ratio', actual.u2 / actual.u1, expected.u2 / expected.u1, 2e-4);
  near(label + ' secondary-3 turns ratio', actual.u3 / actual.u1, expected.u3 / expected.u1, 2e-4);
  near(label + ' secondary-2 Ohm law', actual.i2, expected.i2);
  near(label + ' secondary-3 Ohm law', actual.i3, expected.i3);
  near(label + ' primary current from two load powers', actual.i1, expected.i1);
  near(label + ' source effective value', actual.uSourceV, expected.u1);
  near(label + ' primary input power', actual.pTransformerInW, expected.pTotal);
  near(label + ' displayed secondary total power', actual.pUserW, expected.p2 + expected.p3);
  // The human panel values are rounded independently; multiplied rounded amperes are not an exact power oracle.
  const f=actual.frame;
  assert.ok(f&&f.t===0,'exact rendered transformer sample');
  for(const key of ['u1','u2','u3','i1','i2','i3'])near(label+' exact sampled '+key,f[key],expected[key],1e-8);
  for(const key of ['pTransformerInW','pUserW'])near(label+' exact sampled '+key,f[key],expected.pTotal,1e-8);
  near(label+' exact primary-secondary power balance',f.pTransformerInW,f.u2*f.i2+f.u3*f.i3,1e-8);
  near(label + ' series-resistor loss', actual.pLineLossW, 0);
}
async function run() {
  await fs.promises.mkdir(out, { recursive: true });
  if (offline) {
    assert.ok(fs.existsSync(offlineHtml), 'missing disconnected E08 fixture: ' + offlineHtml);
    report.artifact.sha256 = fileHash(fs.readFileSync(offlineHtml));
  }
  const site = offline ? null : await startDistServer();
  const browser = await launchBrowser();
  const host = offline ? 'file' : 'web';
  const pageErrors = report.errors;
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
    page.on('pageerror', error => pageErrors.push({ kind: 'pageerror', message: error.message }));
    page.on('request', request => {
      const url = request.url();
      if (/^https?:/i.test(url) && (!site || !url.startsWith(site.origin + '/'))) {
        pageErrors.push({ kind: 'external-request', url });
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
    const readoutsId = offline ? 'sf-transformer-readouts' : 'transformer-readouts';
    await page.getByTestId(readoutsId).waitFor({ state: 'visible' });

    const stock = {
      sourceU0: await readParam(page, host, 'sourceU0'),
      primaryR0: await readParam(page, host, 'primaryR0'),
      n1Ratio: await readParam(page, host, 'n1Ratio'),
      n2Ratio: await readParam(page, host, 'n2Ratio'),
      n3Ratio: await readParam(page, host, 'n3Ratio'),
      loadR2: await readParam(page, host, 'loadR2'),
      loadR3: await readParam(page, host, 'loadR3'),
      parallelUsersCount: await readParam(page, host, 'parallelUsersCount'),
      branch3Closed: true
    };
    for (const [key, value] of Object.entries({
      sourceU0: 220, primaryR0: 0, n1Ratio: 4, n2Ratio: 2, n3Ratio: 1,
      loadR2: 55, loadR3: 27.5, parallelUsersCount: 1
    })) near('authored multi-tap-dual-secondary stock ' + key, stock[key], value, 1e-12);

    const initial = await readActual(page, host);
    near('authored stock initial time', initial.sampleTime, 0, 1e-12);
    assert.match(initial.status, /稳态有效值/, 'the stock must be reported as steady RMS, not a transient waveform');
    const stockOracle = independentIdealLoadOracle(stock);
    assertMatchesIndependentModel(initial, stockOracle, 'authored stock');
    const initialPng = await page.screenshot({ path: path.join(out, 'e08-dual-secondary-' + host + '-authored-stock.png') });
    report.images.push({
      path: path.basename(path.join(out, 'e08-dual-secondary-' + host + '-authored-stock.png')),
      sha256: fileHash(initialPng)
    });

    const sourceSchema = await applyLocalScalar(page, host, 'e08-primary-source', 'sourceU0', 100,
      { min: 100, max: 500, step: 10 });
    const safeSource = { ...stock, sourceU0: 100 };
    const lowVoltage = await readActual(page, host);
    near('low-voltage setup remains at initial time', lowVoltage.sampleTime, 0, 1e-12);
    assertMatchesIndependentModel(lowVoltage, independentIdealLoadOracle(safeSource), 'low-voltage setup');

    const nativeGroup = page.getByTestId('direct-scalar-e08-secondary2-coil');
    await nativeGroup.waitFor({ state: 'visible' });
    const nativeBounds = await nativeGroup.boundingBox();
    assert.ok(nativeBounds && nativeBounds.width >= 28 && nativeBounds.height >= 18,
      'secondary-2 ratio control is not visibly reachable on its actual coil group');
    const tapOrClick = host === 'file' ? async locator => locator.tap() : async locator => locator.click();
    await tapOrClick(nativeGroup);
    const editor = page.getByTestId('direct-scalar-value-n2Ratio');
    await editor.waitFor({ state: 'visible' });
    const ratioSchema = await editor.evaluate(el => ({
      type: el.type, min: Number(el.min), max: Number(el.max), step: Number(el.step),
      required: el.required, validBefore: el.checkValidity()
    }));
    assert.deepEqual(ratioSchema, {
      type: 'number', min: 1, max: 10, step: 1, required: true, validBefore: true
    });
    await editor.fill('11');
    const invalidRejected = await editor.evaluate(el => !el.checkValidity());
    assert.equal(invalidRejected, true, 'out-of-schema turns ratio must fail the native control lattice');
    await editor.press('Enter');
    await page.waitForTimeout(100);
    near('n2 remains original after rejected native value', await readParam(page, host, 'n2Ratio'), 2, 1e-12);
    const beforeValid = await readActual(page, host);
    assertMatchesIndependentModel(beforeValid, independentIdealLoadOracle(safeSource), 'rejected native edit');

    await editor.fill('3');
    assert.equal(await editor.evaluate(el => el.checkValidity()), true, 'legal n2 ratio must lie on the native step lattice');
    const apply = editor.locator('xpath=..').getByRole('button', { name: '应用' });
    await tapOrClick(apply);
    const ratioInputId = (host === 'file' ? 'sf-param-' : 'param-slider-') + 'n2Ratio';
    await page.waitForFunction(({ id, value }) =>
      Number(document.querySelector('[data-testid="' + id + '"]')?.value) === value, { id: ratioInputId, value: 3 });
    const edited = {
      ...safeSource,
      n2Ratio: await readParam(page, host, 'n2Ratio')
    };
    near('native-edited n2 ratio', edited.n2Ratio, 3, 1e-12);
    for (const key of ['n1Ratio', 'n3Ratio', 'primaryR0', 'loadR2', 'loadR3', 'parallelUsersCount']) {
      near('unmodified ' + key + ' after native ratio edit', await readParam(page, host, key), stock[key], 1e-12);
    }
    const final = await readActual(page, host);
    near('valid ratio edit remains at initial time', final.sampleTime, 0, 1e-12);
    assert.match(final.status, /稳态有效值/);
    assertMatchesIndependentModel(final, independentIdealLoadOracle(edited), 'n2=3 native edit');
    near('expected secondary-2 ratio n2/n1', final.u2 / final.u1, 3 / 4, 2e-4);
    near('unchanged secondary-3 ratio n3/n1', final.u3 / final.u1, 1 / 4, 2e-4);

    const finalPng = await page.screenshot({ path: path.join(out, 'e08-dual-secondary-' + host + '-n2-3-low-source.png') });
    report.images.push({
      path: path.basename(path.join(out, 'e08-dual-secondary-' + host + '-n2-3-low-source.png')),
      sha256: fileHash(finalPng)
    });
    assert.equal(pageErrors.length, 0, 'page error or external network request observed: ' + JSON.stringify(pageErrors));
    report.rows.push({
      status: 'PASS_SCOPED',
      preset,
      host: offline ? 'browser-native interaction on disconnected file origin' : 'real browser mouse interaction on public web build',
      stock: {
        sourceU0V: stock.sourceU0, primaryR0Ohm: stock.primaryR0, n1: stock.n1Ratio,
        n2: stock.n2Ratio, n3: stock.n3Ratio, R2Ohm: stock.loadR2, R3Ohm: stock.loadR3,
        parallelUsers: stock.parallelUsersCount, secondBranchClosed: stock.branch3Closed
      },
      lowVoltageSetup: {
        actualNativeScalar: 'sourceU0 220→100 V',
        nativeSchema: sourceSchema,
        timeS: lowVoltage.sampleTime
      },
      nativeRatioEdit: {
        group: 'e08-secondary2-coil',
        key: 'n2Ratio',
        before: 2,
        after: edited.n2Ratio,
        invalid11Rejected: invalidRejected,
        nativeSchema: ratioSchema
      },
      finalReadouts: final,
      independentOracle: independentIdealLoadOracle(edited),
      relationChecks: ['U2/U1=n2/n1', 'U3/U1=n3/n1', 'I2=U2·N/R2', 'I3=U3/R3', 'P1=U2I2+U3I3', 'P0=P1 because R0=0'],
      limitations: [
        'one stock and one viewport only; this does not close the full E08 model',
        'steady-state RMS classroom model; no AC transient/real electrical construction is represented',
        'screenshots are browser captures, not hardware evidence'
      ]
    });
    report.status = 'PASS_SCOPED';
  } catch (error) {
    report.status = 'HOLD';
    report.failure = { name: error?.name || 'Error', message: String(error?.message || error), stack: String(error?.stack || '').split('\n').slice(0, 5) };
    if (page) {
      try {
        const png = await page.screenshot({ path: path.join(out, 'e08-dual-secondary-' + host + '-HOLD.png') });
        report.images.push({
          path: path.basename(path.join(out, 'e08-dual-secondary-' + host + '-HOLD.png')),
          sha256: fileHash(png)
        });
      } catch {}
    }
  } finally {
    await browser.close();
    if (site?.server) await new Promise(resolve => { site.server.close(resolve); site.server.closeAllConnections?.(); });
  }
  await fs.promises.writeFile(path.join(out, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  process.stdout.write(JSON.stringify(report, null, 2) + '\n');
  if (report.status !== 'PASS_SCOPED') process.exitCode = 1;
}
await run();
