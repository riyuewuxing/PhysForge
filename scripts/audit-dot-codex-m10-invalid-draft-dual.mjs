// Supplemental M10 binary classroom native validation witness.
// Only q=0.41 is entered as an invalid draft; it is never applied to the model.
// No valid parameter edit, time advancement, orbit playback, or other preset.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const PRODUCT_BASE = '7c15d83a0d898798d590fa0aa914c2d84d22672d';
const MODEL = 'astro-orbital-mechanics';
const PRESET = 'binary-lagrange-roche';
const Q_STOCK = 0.03;
const Q_INVALID_DRAFT = 0.41;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'artifacts/dot-codex-m10-invalid-draft-dual');
const OFFLINE_HTML = process.env.PF_M10_OFFLINE_HTML || path.join(OUT, PRESET + '.html');
const PINS = [
  ['simulations/astro-orbital-mechanics/engine.ts', '1f97772b7ec172775f8606f0318a27069abfd284'],
  ['simulations/astro-orbital-mechanics/presets.ts', 'ce0270ea03c9c58549261fdb96695ab4a23cb7d5'],
  ['simulations/astro-orbital-mechanics/plugin.ts', '1a43a1385627f0cd04f4bfee53057b0c50c16501'],
  ['apps/web/src/components/SimulationStage.tsx', '93f8643189ac67289b023a465b6768d25eb6dd9b'],
  ['apps/web/src/components/RightControlPanel.tsx', 'c5e93d85ab46b2ac8a8898e209e775639122d23e'],
  ['apps/web/src/components/DirectScalarControls.tsx', 'd945bda06657007561fe8df7c890d5403dbf86a3'],
  ['apps/web/src/App.tsx', '474fb402dd40d8d87cb23c1f59dbfb0173e62480'],
  ['apps/web/src/store/useClassroomStore.ts', '4fd6cc3af64a23ca680c89a3ae60fd7134877d4b'],
  ['apps/singlefile-exporter/src/SingleFileApp.tsx', '3aad5d21327169aa22163fa3553b8f52c4a504d3'],
  ['apps/singlefile-exporter/export.mjs', '0e8099e5bec793ccf75c72a2d57f983a6eec17bc'],
  ['scripts/visual-audit.mjs', 'd16be8bfe52288d66dd30804c570b8ebee7d2c45']
];
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const report = {
  schema: 'physforge.dot-codex.m10.invalid-draft-dual.v1',
  candidateSource: process.env.GITHUB_SHA || null,
  productBaseline: PRODUCT_BASE,
  productBlobs: [],
  webDistSha256: process.env.PF_M10_WEB_DIST_SHA256 || null,
  testSourceSha256: sha(fs.readFileSync(fileURLToPath(import.meta.url))),
  model: MODEL,
  preset: PRESET,
  offlineFixture: path.resolve(OFFLINE_HTML),
  offlineFixtureSha256: null,
  scope: 'Supplemental native rejection and recovery check on the already-paired binary-lagrange-roche static classroom preset; no new acceptance count.',
  limits: [
    'Only an invalid draft q=0.41 is entered; no valid physical parameter is applied or changed.',
    'The authored q=0.03, r1Ratio=1, solar-au regime, binary-lagrange mode and t=0 are checked before and after rejection/recovery.',
    'No play, step, trajectory, orbit advancement, task design, other preset, or other model mode is exercised.'
  ],
  hosts: [],
  screenshots: [],
  errors: []
};

function revision() {
  for (const value of [process.env.GITHUB_SHA, process.env.PHYSFORGE_AUDIT_SOURCE_SHA]) {
    if (value && /^[0-9a-f]{40}$/i.test(value.trim())) return value.trim();
  }
  return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
}
function blob(file) {
  return execFileSync('git', ['rev-parse', 'HEAD:' + file], { cwd: ROOT, encoding: 'utf8' }).trim();
}
function verifySource() {
  report.candidateSource = revision();
  execFileSync('git', ['merge-base', '--is-ancestor', PRODUCT_BASE, 'HEAD'], { cwd: ROOT });
  for (const [file, expected] of PINS) {
    const actual = blob(file);
    report.productBlobs.push({ file, expected, actual, pass: actual === expected });
    assert.equal(actual, expected, 'M10 source pin mismatch: ' + file);
  }
  const presetRows = fs.readFileSync(path.join(ROOT, 'docs/final-parallel/direct-manipulation-dot/PRESET_DIRECT_PROGRESS.tsv'), 'utf8').split(/\r?\n/);
  const presetRow = presetRows.find(line => line.startsWith(MODEL + '\t' + PRESET + '\t'));
  assert.ok(presetRow && presetRow.includes('\tSCOPED_PASS\tSCOPED_PASS\t'),
    'this audit supplements the existing paired static preset and must not create another acceptance row');
  const modelRows = fs.readFileSync(path.join(ROOT, 'docs/final-parallel/direct-manipulation-dot/MODEL_DIRECT_PROGRESS.tsv'), 'utf8').split(/\r?\n/);
  const modelRow = modelRows.find(line => line.startsWith(MODEL + '\t'));
  assert.ok(modelRow && modelRow.endsWith('\tOPEN'), 'M10 model ledger must remain OPEN; this witness does not promote it');
  report.ledgerGuard = { presetRow, modelRow, acceptanceCountChanged: false };
}

async function capture(page, host, name) {
  const file = host + '-' + name + '.png';
  const bytes = await page.screenshot({ path: path.join(OUT, file), animations: 'disabled' });
  report.screenshots.push({ file, sha256: sha(bytes), bytes: bytes.length });
}

async function readActiveState(page, host) {
  const canvasId = host === 'web' ? 'simulation-canvas' : 'sf-canvas';
  const qSelector = '[data-testid="' + (host === 'web' ? 'param-slider-massRatioQ' : 'sf-param-massRatioQ') + '"]';
  const r1Selector = '[data-testid="' + (host === 'web' ? 'param-slider-r1Ratio' : 'sf-param-r1Ratio') + '"]';
  const regimeSelector = host === 'web' ? '#param-scaleRegime' : '[data-testid="sf-param-scaleRegime"]';
  const result = await page.evaluate(({ canvasId, qId, r1Id, regimeId, host }) => {
    const canvas = document.querySelector('[data-testid="' + canvasId + '"]');
    const q = document.querySelector(qId);
    const r1 = document.querySelector(r1Id);
    const regime = document.querySelector(regimeId);
    if (!canvas || !q || !r1 || !regime) return null;
    const rendered = host === 'web' ? JSON.parse(canvas.dataset.m10Rendered || 'null') : null;
    const fileMode = host === 'file' ? document.querySelector('[data-testid="sf-param-mode"]')?.value : null;
    const time = host === 'web'
      ? rendered?.tNorm
      : Number(document.querySelector('[data-testid="sf-summary-clock"]')?.dataset.sampleTime);
    return {
      mode: host === 'web' ? rendered?.mode : fileMode,
      time,
      historyCount: host === 'web' ? rendered?.historyCount : null,
      q: Number(q.value),
      r1Ratio: Number(r1.value),
      scaleRegime: regime.value,
      canvasDataUrl: canvas.toDataURL()
    };
  }, { canvasId, qId: qSelector, r1Id: r1Selector, regimeId: regimeSelector, host });
  assert.ok(result, host + ' is missing the expected native readbacks');
  assert.equal(result.mode, 'binary-lagrange', host + ' must stay on the approved static binary mode');
  assert.equal(result.time, 0, host + ' must remain at t=0');
  if (host === 'web') assert.equal(result.historyCount, 1, 'the authored binary state must remain unadvanced');
  assert.equal(result.q, Q_STOCK, host + ' active mass-ratio value must remain q=0.03');
  assert.equal(result.r1Ratio, 1, host + ' active scale ratio must remain at its authored value');
  assert.equal(result.scaleRegime, 'solar-au', host + ' must remain in the normalized solar-AU regime');
  return {
    mode: result.mode,
    time: result.time,
    historyCount: result.historyCount,
    q: result.q,
    r1Ratio: result.r1Ratio,
    scaleRegime: result.scaleRegime,
    canvasSha256: sha(Buffer.from(result.canvasDataUrl))
  };
}

async function auditHost(browser, server, host) {
  const offline = host === 'file';
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
    locale: 'zh-CN',
    offline,
    serviceWorkers: 'block'
  });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  const row = { host, origin: offline ? 'file://' : 'web', status: 'HOLD', errors: [], network: [] };
  report.hosts.push(row);
  page.on('pageerror', error => row.errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') row.errors.push(message.text()); });
  page.on('request', request => {
    if (/^https?:/i.test(request.url()) && (offline || !request.url().startsWith(server.origin + '/')))
      row.network.push(request.url());
  });
  await page.route('**/*', route => {
    const url = route.request().url();
    return /^https?:/i.test(url) && (offline || !url.startsWith(server.origin + '/'))
      ? route.abort()
      : route.continue();
  });
  try {
    if (offline) {
      await page.goto(pathToFileURL(OFFLINE_HTML).href, { waitUntil: 'domcontentloaded' });
      assert.equal(new URL(page.url()).protocol, 'file:');
      await page.getByTestId('singlefile-shell').waitFor({ state: 'visible' });
    } else {
      const url = new URL('/PhysForge/', server.origin);
      url.searchParams.set('model', MODEL);
      url.searchParams.set('preset', PRESET);
      await page.goto(url.toString(), { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(model =>
        document.querySelector('[data-testid="app-shell"]')?.getAttribute('data-model-id') === model, MODEL);
      assert.equal(await page.getByTestId('preset-select').inputValue(), PRESET,
        'Web must open directly on the approved binary preset, with no mode/preset switch during audit');
    }
    const canvasId = offline ? 'sf-canvas' : 'simulation-canvas';
    await page.getByTestId(canvasId).waitFor({ state: 'visible' });
    if (!offline) {
      await page.waitForFunction(() => {
        const d = JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.m10Rendered || 'null');
        return d?.mode === 'binary-lagrange' && d.tNorm === 0 && d.historyCount === 1;
      });
    } else {
      await page.waitForFunction(() => Number(document.querySelector('[data-testid="sf-summary-clock"]')?.dataset.sampleTime) === 0);
    }
    const before = await readActiveState(page, host);
    row.before = before;
    await capture(page, host, 'initial');

    const owner = page.getByTestId('direct-scalar-binary-system-inputs');
    assert.equal(await owner.getAttribute('aria-expanded'), 'false', host + ' owner should start closed');
    await owner.click();
    assert.equal(await owner.getAttribute('aria-expanded'), 'true', host + ' real native owner should open');
    const input = page.getByTestId('direct-scalar-value-massRatioQ');
    await input.waitFor({ state: 'visible' });
    await input.scrollIntoViewIfNeeded();
    const range = await input.evaluate(el => ({ min: el.min, max: el.max, step: el.step, value: el.value, type: el.type }));
    assert.deepEqual(range, { min: '0.01', max: '0.4', step: '0.01', value: '0.03', type: 'number' });

    await page.evaluate(() => {
      window.__m10InvalidGuard = { invalid: 0, submit: 0 };
      document.addEventListener('invalid', event => {
        if (event.target?.getAttribute('data-testid') === 'direct-scalar-value-massRatioQ') window.__m10InvalidGuard.invalid++;
      }, true);
      document.addEventListener('submit', () => window.__m10InvalidGuard.submit++, true);
    });
    await input.fill(String(Q_INVALID_DRAFT));
    const draft = await input.evaluate(el => ({ value: el.value, rangeOverflow: el.validity.rangeOverflow, valid: el.validity.valid }));
    assert.deepEqual(draft, { value: '0.41', rangeOverflow: true, valid: false }, host + ' native q input must reject the out-of-range draft');
    const form = input.locator('xpath=ancestor::form');
    assert.equal(await form.count(), 1, host + ' draft must be in its real native apply form');
    await form.getByRole('button', { name: '应用' }).click();
    assert.equal(await owner.getAttribute('aria-expanded'), 'true', host + ' invalid apply must leave the editor open for recovery');
    const guard = await page.evaluate(() => window.__m10InvalidGuard);
    assert.ok(guard.invalid >= 1, host + ' browser must dispatch a native invalid event');
    assert.equal(guard.submit, 0, host + ' browser must block native form submission');
    const afterReject = await readActiveState(page, host);
    assert.deepEqual(afterReject, before, host + ' invalid draft must leave valid values, t=0 and rendered frame unchanged');
    row.range = range;
    row.draftRejected = draft;
    row.nativeGuard = guard;
    row.afterReject = afterReject;
    await capture(page, host, 'invalid-draft-rejected');

    await input.press('Escape');
    await input.waitFor({ state: 'hidden' });
    assert.equal(await owner.getAttribute('aria-expanded'), 'false', host + ' Escape must dismiss the uncommitted draft');
    const restoredByEscape = await readActiveState(page, host);
    assert.deepEqual(restoredByEscape, before, host + ' Escape recovery must preserve active values and static frame');
    await owner.click();
    const recoveredInput = page.getByTestId('direct-scalar-value-massRatioQ');
    await recoveredInput.waitFor({ state: 'visible' });
    assert.equal(await recoveredInput.inputValue(), '0.03', host + ' reopened editor must recover authored q=0.03');
    await recoveredInput.press('Escape');
    await recoveredInput.waitFor({ state: 'hidden' });
    assert.equal(await owner.getAttribute('aria-expanded'), 'false');
    const afterRecovery = await readActiveState(page, host);
    assert.deepEqual(afterRecovery, before, host + ' final recovery must retain q/r1/scale/t and identical canvas frame');
    row.afterRecovery = afterRecovery;
    row.ownerClosedAfterRecovery = true;
    row.errors.push(...row.network.map(url => 'unexpected request: ' + url));
    assert.deepEqual(row.errors, [], host + ' browser errors: ' + JSON.stringify(row.errors));
    assert.deepEqual(row.network, [], host + ' unexpected network: ' + JSON.stringify(row.network));
    await capture(page, host, 'recovered');
    row.status = 'PASS_SUPPLEMENTAL_INVALID_DRAFT_REJECTED_STATIC_T0';
  } catch (error) {
    row.error = String(error?.stack || error);
    report.errors.push(host + ': ' + row.error);
    try { await capture(page, host, 'HOLD'); } catch {}
  } finally {
    await context.close();
  }
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  verifySource();
  assert.ok(fs.existsSync(OFFLINE_HTML), 'the runner must export the exact offline M10 fixture first');
  report.offlineFixtureSha256 = sha(fs.readFileSync(OFFLINE_HTML));
  const server = await startDistServer();
  const browser = await launchBrowser();
  try {
    for (const host of ['web', 'file']) {
      try { await auditHost(browser, server, host); }
      catch (error) {
        report.errors.push(host + ': ' + String(error?.stack || error));
        report.hosts.push({ host, status: 'HOLD', error: String(error?.stack || error) });
      }
    }
  } finally {
    await browser.close();
    await new Promise(resolve => server.server.close(resolve));
  }
  report.status = report.hosts.length === 2 && report.hosts.every(row => row.status.startsWith('PASS')) && report.errors.length === 0
    ? 'PASS_SUPPLEMENTAL_STATIC_ONLY_NO_ACCEPTANCE_COUNT'
    : 'HOLD';
  const bytes = Buffer.from(JSON.stringify(report, null, 2) + '\n');
  fs.writeFileSync(path.join(OUT, 'report.json'), bytes);
  console.log('M10_INVALID_DRAFT_REPORT_SHA256 ' + sha(bytes));
  console.log('M10_INVALID_DRAFT_SCREENSHOT_SHA256 ' + JSON.stringify(report.screenshots));
  console.log('M10_INVALID_DRAFT_REPORT_JSON ' + bytes.toString('utf8'));
  if (report.status === 'HOLD') process.exitCode = 1;
}

main().catch(error => {
  console.error('M10_INVALID_DRAFT_FATAL ' + String(error?.stack || error));
  process.exitCode = 1;
});
