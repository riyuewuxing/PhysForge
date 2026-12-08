import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

// N02 only: safe Bohr teaching preset. This audit uses an actual native select
// and trusted keyboard events to switch electron -> photon at 12.5 eV.
// It never selects or computes any scattering scenario, or uses apparatus.
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUTPUT = path.resolve(ROOT, 'artifacts/dot-direct-n02-keyboard');
const MODEL = 'modern-rutherford-bohr';
const PRESET = 'bohr-photon-vs-electron-excitation';
const EXPECTED_BASE = '7975dbf141515f25762eabf163e10341c0d33474';
const RYDBERG_EV = 13.6;
const HC_EV_NM = 1239.8419843320026;
const hash = bytes => createHash('sha256').update(bytes).digest('hex');

function sourceRevision() {
  for (const value of [process.env.GITHUB_SHA, process.env.PF_DIRECT_N02_SOURCE_SHA]) {
    if (value && /^[0-9a-f]{40}$/i.test(value.trim())) return value.trim();
  }
  try { return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim(); }
  catch { return 'UNKNOWN'; }
}
function close(name, actual, expected, tolerance = 1e-8) {
  assert.ok(Number.isFinite(actual), name + ' is non-finite: ' + String(actual));
  assert.ok(Math.abs(actual - expected) <= tolerance,
    name + ' expected ' + expected + ' ± ' + tolerance + ', got ' + actual);
}
function transitionEv(upper, lower = 1) {
  return RYDBERG_EV * (1 / (lower * lower) - 1 / (upper * upper));
}
function expectedSpectrum(nMax, populationMode) {
  return populationMode === 'single-atom' ? nMax - 1 : nMax * (nMax - 1) / 2;
}
function atomicSnapshot(page, testId) {
  return page.getByTestId(testId).evaluate(el => ({
    rendered: el.dataset.atomicRendered ? JSON.parse(el.dataset.atomicRendered) : null,
    viewport: el.dataset.atomicDirectViewport ? JSON.parse(el.dataset.atomicDirectViewport) : null,
    rect: el.getBoundingClientRect().toJSON()
  }));
}
function reportImage(page, testId, name, report) {
  return page.getByTestId(testId).screenshot({ animations: 'disabled' }).then(bytes => {
    const file = name + '.png';
    fs.writeFileSync(path.join(OUTPUT, file), bytes);
    const item = { file, sha256: hash(bytes), bytes: bytes.length };
    report.images.push(item);
    return item.sha256;
  });
}
function addNetworkGuard(page, transport, allowedOrigin, errors) {
  page.on('pageerror', error => errors.push('pageerror: ' + error.message));
  page.on('request', request => {
    if (!/^https?:/.test(request.url())) return;
    let origin = '';
    try { origin = new URL(request.url()).origin; } catch {}
    if (transport === 'file' || origin !== allowedOrigin) {
      errors.push('unexpected external request: ' + request.url());
    }
  });
}
async function openWeb(browser, origin, errors) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1,
    locale: 'zh-CN', serviceWorkers: 'block'
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  addNetworkGuard(page, 'web', origin, errors);
  await page.goto(origin + '/PhysForge/?model=' + encodeURIComponent(MODEL),
    { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(id =>
    document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === id,
    MODEL, { timeout: 20000 });
  await page.getByTestId('preset-select').selectOption(PRESET);
  return { context, page };
}
async function exportBohr(report) {
  const output = path.join(OUTPUT, 'standalone-n02-bohr-photon-electron.html');
  try {
    const stdout = execFileSync('pnpm', [
      '--filter', '@physforge/singlefile-exporter', 'run', 'export',
      '--model=' + MODEL, '--preset=' + PRESET, '--out=' + output
    ], { cwd: ROOT, encoding: 'utf8', timeout: 240000, maxBuffer: 8 * 1024 * 1024 });
    if (!fs.existsSync(output)) throw new Error('exporter exited without the requested HTML file');
    const bytes = fs.readFileSync(output);
    const item = { model: MODEL, preset: PRESET, path: path.relative(ROOT, output),
      bytes: bytes.length, sha256: hash(bytes), stdout: stdout.trim().slice(-1000), status: 'BUILT' };
    report.fileExport = item;
    return { url: pathToFileURL(output).href, item };
  } catch (error) {
    report.fileExport = { model: MODEL, preset: PRESET, path: path.relative(ROOT, output),
      status: 'BUILD_HOLD', error: String(error?.stderr || error?.stack || error).slice(0, 3000) };
    return null;
  }
}
async function openFile(browser, exported, errors) {
  if (!exported) return null;
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1,
    locale: 'zh-CN', serviceWorkers: 'block', offline: true
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  addNetworkGuard(page, 'file', null, errors);
  await page.goto(exported.url, { waitUntil: 'domcontentloaded' });
  await page.getByTestId('singlefile-shell').waitFor({ state: 'visible' });
  await page.getByTestId('sf-canvas').waitFor({ state: 'visible' });
  return { context, page };
}
async function assertInitialElectron(page, canvasId, energyTestId) {
  await page.waitForFunction(({ id, energy }) => {
    const c = document.querySelector('[data-testid="' + id + '"]');
    const input = document.querySelector('[data-testid="' + energy + '"]');
    const r = c?.dataset.atomicRendered ? JSON.parse(c.dataset.atomicRendered) : null;
    return r?.mode === 'bohr' && r?.probeKind === 'electron' && input && Math.abs(Number(input.value) - 12.5) < 1e-6;
  }, { id: canvasId, energy: energyTestId }, { timeout: 20000 });
  const snapshot = await atomicSnapshot(page, canvasId);
  const r = snapshot.rendered;
  assert.ok(r, 'initial Bohr canvas has no native rendered-state readback');
  assert.equal(r.mode, 'bohr');
  assert.equal(r.probeKind, 'electron');
  assert.equal(r.populationMode, 'single-atom');
  assert.equal(r.excitedLevelN, 4);
  close('initial actual probe energy', r.probeEnergyEv, 12.5, 1e-6);
  close('electron actual excitation accepted', r.excitationAccepted, 1, 0);
  close('electron reaches n=3', r.reachedLevel, 3, 0);
  close('electron does not ionize', r.ionized, 0, 0);
  close('independent ground-to-n3 Bohr energy', r.absorbedEnergyEv, transitionEv(3), 1e-10);
  close('independent electron residual kinetic energy', r.residualElectronEv, 12.5 - transitionEv(3), 1e-10);
  close('single atom n=4 spectrum line count', r.bohrLinesCount, expectedSpectrum(4, 'single-atom'), 0);
  close('H-alpha independent 3-to-2 wavelength',
    r.hAlphaNm, HC_EV_NM / transitionEv(3, 2), 0.02);
  return snapshot;
}
async function keyboardSwitchToPhoton(page, transport, reportRow) {
  const group = page.getByTestId('direct-scalar-n02-bohr-probe-kind');
  await group.waitFor({ state: 'visible', timeout: 8000 });
  await group.click();
  const select = page.getByTestId('direct-scalar-value-probeKind');
  await select.waitFor({ state: 'visible', timeout: 5000 });
  const shape = await select.evaluate(el => ({
    tag: el.tagName, value: el.value,
    options: el.tagName === 'SELECT' ? Array.from(el.options, option => option.value) : []
  }));
  assert.equal(shape.tag, 'SELECT', 'mode control is not a native select widget');
  assert.deepEqual([...shape.options].sort(), ['electron', 'photon'],
    'mode control options differ from the two safe Bohr teaching probes');
  assert.equal(shape.value, 'electron', 'mode selector did not start in the authored electron state');

  await page.evaluate(() => {
    window.__n02KeyboardTrace = [];
    document.addEventListener('keydown', event => {
      const target = event.target;
      window.__n02KeyboardTrace.push({
        key: event.key, trusted: event.isTrusted,
        testId: target?.getAttribute?.('data-testid') || null,
        tag: target?.tagName || null
      });
    }, true);
  });
  const from = shape.options.indexOf(shape.value);
  const to = shape.options.indexOf('photon');
  const difference = to - from;
  if (difference === 1) await select.press('ArrowDown');
  else if (difference === -1) await select.press('ArrowUp');
  else {
    await select.press('Home');
    for (let i = 0; i < to; i += 1) await select.press('ArrowDown');
  }
  const keyboardValue = await select.inputValue();
  assert.equal(keyboardValue, 'photon', 'trusted keyboard did not select photon mode');
  reportRow.keyboardSelection = { from: shape.value, to: keyboardValue, keyPath:
    difference === 1 ? ['ArrowDown'] : difference === -1 ? ['ArrowUp'] : ['Home', 'ArrowDown*'] };

  const form = select.locator('xpath=ancestor::form');
  const submit = form.locator('button[type="submit"]');
  await submit.waitFor({ state: 'visible' });
  await page.keyboard.press('Tab');
  const focusOnSubmit = await submit.evaluate(el => el === document.activeElement);
  assert.equal(focusOnSubmit, true, 'Tab from the native mode selector did not reach its submit control');
  await page.keyboard.press('Enter');
  await page.waitForFunction(({ canvas }) => {
    const r = JSON.parse(document.querySelector('[data-testid="' + canvas + '"]')?.dataset.atomicRendered || 'null');
    return r?.mode === 'bohr' && r?.probeKind === 'photon';
  }, { canvas: transport === 'web' ? 'simulation-canvas' : 'sf-canvas' }, { timeout: 15000 });
  const keys = await page.evaluate(() => window.__n02KeyboardTrace || []);
  const required = ['ArrowDown', 'ArrowUp'].some(key => keys.some(item => item.key === key && item.trusted));
  assert.ok(required, 'no trusted ArrowUp/ArrowDown event was recorded');
  assert.ok(keys.some(item => item.key === 'Tab' && item.trusted), 'no trusted Tab event was recorded');
  assert.ok(keys.some(item => item.key === 'Enter' && item.trusted), 'no trusted Enter event was recorded');
  reportRow.keyboardTrace = keys;
}
async function assertPhotonState(page, canvasId, energyTestId, initial, row, transport) {
  const select = page.getByTestId('direct-scalar-value-probeKind');
  if(!await select.isVisible()){
    const group=page.getByTestId('direct-scalar-n02-bohr-probe-kind');
    await group.waitFor({state:'visible'});
    await group.click();
  }
  await select.waitFor({state:'visible'});
  assert.equal(await select.inputValue(), 'photon', 'native mode select readback differs after keyboard commit');
  const energy = Number(await page.getByTestId(energyTestId).inputValue());
  close('probe energy retained across native mode change', energy, 12.5, 1e-6);
  const after = await atomicSnapshot(page, canvasId);
  const r = after.rendered;
  assert.ok(r, 'photon canvas has no rendered-state readback');
  assert.equal(r.mode, 'bohr');
  assert.equal(r.probeKind, 'photon');
  assert.equal(r.populationMode, 'single-atom');
  assert.equal(r.excitedLevelN, 4);
  close('photon actual probe energy', r.probeEnergyEv, 12.5, 1e-6);
  close('off-resonant 12.5 eV photon is not absorbed', r.excitationAccepted, 0, 0);
  close('off-resonant 12.5 eV photon is not ionizing', r.ionized, 0, 0);
  close('off-resonant photon transmits unchanged', r.transmittedPhotonEv, 12.5, 1e-8);
  close('spectrum line count does not depend on probe particle', r.bohrLinesCount,
    expectedSpectrum(4, 'single-atom'), 0);
  close('H-alpha is unchanged by probe particle', r.hAlphaNm, initial.rendered.hAlphaNm, 0.02);
  row.after = {
    mode: r.mode, probeKind: r.probeKind, probeEnergyEv: r.probeEnergyEv,
    excitationAccepted: r.excitationAccepted, ionized: r.ionized,
    transmittedPhotonEv: r.transmittedPhotonEv, reachedLevel: r.reachedLevel,
    spectrumLines: r.bohrLinesCount, hAlphaNm: r.hAlphaNm
  };
}
async function runTransport(browser, transport, origin, exported, report) {
  const errors = [];
  const row = { id: MODEL + '/' + PRESET, transport, status: 'HOLD' };
  let context = null;
  try {
    const session = transport === 'web'
      ? await openWeb(browser, origin, errors)
      : await openFile(browser, exported, errors);
    assert.ok(session, transport + ' standalone file is unavailable');
    context = session.context;
    const page = session.page;
    const canvasId = transport === 'web' ? 'simulation-canvas' : 'sf-canvas';
    const energyTestId = transport === 'web' ? 'param-slider-probeEnergyEv' : 'sf-param-probeEnergyEv';
    const initial = await assertInitialElectron(page, canvasId, energyTestId);
    row.initial = {
      mode: initial.rendered.mode, probeKind: initial.rendered.probeKind,
      probeEnergyEv: initial.rendered.probeEnergyEv, reachedLevel: initial.rendered.reachedLevel,
      residualElectronEv: initial.rendered.residualElectronEv, spectrumLines: initial.rendered.bohrLinesCount
    };
    row.beforeImage = await reportImage(page, canvasId, 'n02-' + transport + '-electron-before', report);
    await keyboardSwitchToPhoton(page, transport, row);
    await assertPhotonState(page, canvasId, energyTestId, initial, row, transport);
    row.afterImage = await reportImage(page, canvasId, 'n02-' + transport + '-photon-after', report);
    assert.notEqual(row.afterImage, row.beforeImage, 'N02 canvas did not change after actual keyboard mode switch');
    assert.deepEqual(errors, [], transport + ' transport raised a page error or external request');
    row.errors = errors;
    row.status = 'PASS_SCOPED_N02_' + transport.toUpperCase() + '_BOHR_MODE_KEYBOARD';
  } catch (error) {
    row.error = String(error?.stack || error);
    row.errors = errors;
    row.status = 'HOLD';
  } finally {
    report.rows.push(row);
    if (context) await context.close();
  }
}
let server = null, browser = null;
const report = {
  scope: 'N02 only; one approved Bohr teaching preset, actual electron-to-photon native-select keyboard change at fixed 12.5 eV',
  candidateBase: EXPECTED_BASE,
  sourceRevision: sourceRevision(),
  createdAt: new Date().toISOString(),
  safetyExclusions: [
    'No scattering mode or scattering quantities inspected, selected, calculated, optimized, or tested.',
    'No radioactive source, apparatus, hardware, S03, deployment, private Actions, or user device.'
  ],
  independentPhysics: {
    transitionN1ToN3Ev: transitionEv(3),
    electronResidualAt12_5Ev: 12.5 - transitionEv(3),
    photonAt12_5Ev: 'not equal to an allowed n=1 transition; transmitted unchanged; no ionization',
    spectrumLinesN4SingleAtom: expectedSpectrum(4, 'single-atom'),
    hAlphaNm: HC_EV_NM / transitionEv(3, 2)
  },
  fileExport: null, rows: [], images: [], overall: 'HOLD'
};
try {
  fs.mkdirSync(OUTPUT, { recursive: true });
  server = await startDistServer();
  browser = await launchBrowser();
  const exported = await exportBohr(report);
  await runTransport(browser, 'web', server.origin, exported, report);
  await runTransport(browser, 'file', server.origin, exported, report);
  report.overall = report.fileExport?.status === 'BUILT' && report.rows.length === 2 &&
    report.rows.every(row => row.status.startsWith('PASS_SCOPED_N02_'))
    ? 'PASS_SCOPED_N02_BOHR_MODE_KEYBOARD_BOTH_HOSTS' : 'HOLD';
} catch (error) {
  report.error = String(error?.stack || error);
  report.overall = 'HOLD';
} finally {
  if (browser) await browser.close();
  if (server?.server) await new Promise(resolve => server.server.close(resolve));
  fs.mkdirSync(OUTPUT, { recursive: true });
  fs.writeFileSync(path.join(OUTPUT, 'report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  if (report.overall === 'HOLD') process.exitCode = 1;
}
