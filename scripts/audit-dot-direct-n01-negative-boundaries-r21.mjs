import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync, spawnSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser, startDistServer} from './visual-audit.mjs';

const model = 'modern-photoelectric-compton';
const preset = 'photoelectric-same-frequency-bright';
const pluginPath = 'simulations/modern-photoelectric-compton/plugin.ts';
const productCommit = process.env.DOT_N01_PRODUCT_COMMIT;
const productBlob = process.env.DOT_N01_PRODUCT_BLOB;
const testCommit = process.env.GITHUB_SHA || execFileSync('git', ['rev-parse', 'HEAD'], {encoding: 'utf8'}).trim();
const filePreflightPath = process.env.DOT_N01_FILE_PREFLIGHT_PATH;
const filePreflight = filePreflightPath && fs.existsSync(filePreflightPath)
  ? JSON.parse(fs.readFileSync(filePreflightPath, 'utf8')) : null;
const out = path.resolve(process.env.DOT_N01_NEGATIVE_OUTPUT_DIR || 'artifacts/dot-direct-n01-negative-boundaries-r21');
const html = path.join(out, `${preset}.html`);
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const groups = {
  'n01-photo-source': {key: 'intensityRel', special: {web: {x: 100, y: 5}, file: {x: 100, y: 5}}},
  'n01-photo-cathode': {key: 'cathodeMetal', special: {web: {x: 17, y: 5}, file: {x: 17, y: 5}}},
  'n01-photo-reference': {key: 'refIntensityRel', special: {web: {x: 17, y: 295}, file: {x: 17, y: 350}}}
};
const expected = {
  mode: 'photoelectric', cathodeMetal: 'Na', wavelengthNm: 405, intensityRel: 3,
  anodeVoltageV: 2, freezeRefEnabled: true, refWavelengthNm: 405, refIntensityRel: 1
};
const cases = [
  {id: 'phone-390x844', viewport: {width: 390, height: 844}},
  {id: 'desktop-1440x900', viewport: {width: 1440, height: 900}}
];
const invariants = state => Object.fromEntries([
  'outerTime', 'mode', 'wavelengthNm', 'currentMa', 'cathodeMetal', 'intensityRel',
  'photonEnergyEv', 'maxKineticEv', 'stoppingVoltageV', 'refWavelengthNm', 'refIntensityRel'
].map(key => [key, state[key]]));

assert.match(productCommit ?? '', /^[a-f0-9]{40}$/);
assert.match(productBlob ?? '', /^[a-f0-9]{40}$/);
assert.match(testCommit, /^[a-f0-9]{40}$/);
assert.equal(execFileSync('git', ['rev-parse', `HEAD:${pluginPath}`], {encoding: 'utf8'}).trim(), productBlob,
  'the negative controls must execute the exact approved N01 plugin blob');
assert.equal(execFileSync('git', ['rev-parse', `${productCommit}:${pluginPath}`], {encoding: 'utf8'}).trim(), productBlob,
  'the pinned product commit must contain the exact approved N01 plugin blob');
execFileSync('git', ['cat-file', '-e', `${productCommit}^{commit}`]);
assert.equal(filePreflight?.status, 'NATIVE_FILE_URL_ALLOWED',
  'disconnected controls require a successful native file:// preflight; no policy or launch changes');
assert.deepEqual(execFileSync('git', ['sparse-checkout', 'list'], {encoding: 'utf8'}).trim().split(/\r?\n/),
  ['/*', '!/simulations/stse-em-launch-regen-brake/'], 'the strict non-cone S03 exclusion is mandatory');
assert.equal(execFileSync('git', ['config', '--get', 'core.sparseCheckoutCone'], {encoding: 'utf8'}).trim(), 'false');
assert.equal(fs.existsSync('simulations/stse-em-launch-regen-brake'), false, 'S03 must remain absent');
assert.doesNotMatch(fs.readFileSync('simulations/registry.ts', 'utf8'), /stseEmLaunchRegenBrakePlugin/);
assert.doesNotMatch(fs.readFileSync('simulations/catalog.ts', 'utf8'), /stse-em-launch-regen-brake/);
execFileSync('git', ['diff', '--quiet', 'HEAD', '--', pluginPath], {stdio: 'inherit'});

const report = {
  status: 'HOLD', source: productCommit, productBlob, testCommit, model, preset,
  scope: 'Negative-size controls only: one approved 405 nm visible preset in genuine Web and disconnected file:// Chromium at 390x844 and 1440x900. The already-green 390x640 case is not replayed. No parameter apply, physics edit, mode change, play, step, or time advance.',
  viewportCases: cases.map(row => row.viewport),
  fileHostPreflight: filePreflight,
  special390x640ChipOrigins: {
    webCanvas390x350: Object.fromEntries(Object.entries(groups).map(([id, g]) => [id, g.special.web])),
    fileCanvas370x395: Object.fromEntries(Object.entries(groups).map(([id, g]) => [id, g.special.file]))
  },
  export: null, rows: [], errors: []
};
fs.mkdirSync(out, {recursive: true});

async function main() {
  const generated = spawnSync(process.execPath, [
    'apps/singlefile-exporter/export.mjs', '--model', model, '--preset', preset, '--out', html
  ], {encoding: 'utf8', timeout: 180000, maxBuffer: 8 * 1024 * 1024});
  assert.ok(!generated.error && generated.status === 0,
    String(generated.error || generated.stderr || generated.stdout).slice(-2400));
  const bytes = fs.readFileSync(html);
  assert.ok(bytes.length > 0 && bytes.length <= 2_500_000, `N01 standalone export cap: ${bytes.length}`);
  report.export = {file: path.basename(html), bytes: bytes.length, sha256: sha256(bytes)};

  const site = await startDistServer();
  let browser;
  try {
    browser = await launchBrowser();
    report.browser = {engine: 'Chromium', version: browser.version()};
    for (const host of ['web', 'file']) {
      for (const testCase of cases) {
        const offline = host === 'file';
        const canvasId = offline ? 'sf-canvas' : 'simulation-canvas';
        const row = {
          host, case: testCase.id, viewport: testCase.viewport, status: 'HOLD',
          groups: {}, errors: [], screenshots: []
        };
        report.rows.push(row);
        const context = await browser.newContext({
          viewport: testCase.viewport, deviceScaleFactor: 2, locale: 'zh-CN',
          offline, serviceWorkers: 'block'
        });
        const page = await context.newPage();
        page.setDefaultTimeout(12000);
        page.on('pageerror', error => row.errors.push(error.message));
        page.on('request', request => {
          if (/^https?:/.test(request.url()) && (offline || !request.url().startsWith(site.origin + '/')))
            row.errors.push(`unexpected external request: ${request.url()}`);
        });
        const capture = async tag => {
          const file = `${host}-${testCase.id}-${tag}.png`;
          const shot = await page.screenshot({path: path.join(out, file)});
          row.screenshots.push({file, bytes: shot.length, sha256: sha256(shot)});
        };
        try {
          await page.goto(offline ? pathToFileURL(html).href
            : `${site.origin}/PhysForge/?model=${model}&preset=${preset}`);
          if (offline) {
            await page.waitForFunction(id =>
              document.querySelector('[data-testid="singlefile-shell"]')?.dataset.modelId === id, model);
          } else {
            await page.waitForFunction(id =>
              document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === id, model);
          }
          const canvas = page.getByTestId(canvasId);
          const read = () => canvas.evaluate(element => JSON.parse(element.dataset.quantumRendered || 'null'));
          await page.waitForFunction(id => {
            const state = JSON.parse(document.querySelector(`[data-testid="${id}"]`)?.dataset.quantumRendered || 'null');
            return state?.mode === 'photoelectric' && state.outerTime === 0 &&
              state.wavelengthNm >= 380 && state.wavelengthNm <= 780;
          }, canvasId);
          const before = await read();
          for (const [key, value] of Object.entries(expected))
            assert.equal(before[key], value, `exact visible preset parameter ${key}`);
          assert.equal(await page.getByTestId('direct-scalar-n01-compton-input').count(), 0,
            'the visible preset must not mount the Compton owner');

          if (offline) {
            await page.getByRole('button', {name: '大屏模式', exact: true}).click();
            await page.waitForFunction(() =>
              document.querySelector('[data-testid="singlefile-shell"]')?.classList.contains('big-screen-mode'));
          } else {
            const closePanel = page.getByTestId('btn-close-parameter-panel');
            if (await closePanel.isVisible()) await closePanel.click();
            await closePanel.waitFor({state: 'hidden'});
            await page.getByTestId('btn-fullscreen-speech').click();
            await page.getByTestId('btn-exit-fullscreen-speech').waitFor({state: 'visible'});
            await page.waitForFunction(() =>
              document.querySelector('[data-testid="app-shell"]')?.dataset.appMode === 'stage');
          }
          await page.evaluate(async () => {
            await document.fonts.ready;
            await new Promise(requestAnimationFrame);
            await new Promise(requestAnimationFrame);
          });

          const canvasBox = await canvas.boundingBox();
          assert.ok(canvasBox && canvasBox.width > 200 && canvasBox.height > 250,
            `genuine visible canvas required: ${JSON.stringify(canvasBox)}`);
          assert.ok(canvasBox.x >= 0 && canvasBox.y >= 0 &&
            canvasBox.x + canvasBox.width <= testCase.viewport.width + 1 &&
            canvasBox.y + canvasBox.height <= testCase.viewport.height + 1,
          `canvas must fit ${testCase.id}: ${JSON.stringify(canvasBox)}`);
          row.canvasBox = canvasBox;
          const targetCanvas = offline ? {width: 370, height: 395} : {width: 390, height: 350};
          row.matchesExact390x640CanvasBox = Math.abs(canvasBox.width - targetCanvas.width) <= 1 &&
            Math.abs(canvasBox.height - targetCanvas.height) <= 1;
          assert.equal(row.matchesExact390x640CanvasBox, false,
            `${testCase.id} must exercise a canvas outside the measured 390x640 host box`);

          await capture('negative-size-stage');
          for (const [groupId, spec] of Object.entries(groups)) {
            const testId = `direct-scalar-${groupId}`;
            const group = page.getByTestId(testId);
            await group.waitFor({state: 'visible'});
            const box = await group.boundingBox();
            assert.ok(box && box.x >= 0 && box.y >= 0 &&
              box.x + box.width <= testCase.viewport.width + 1 &&
              box.y + box.height <= testCase.viewport.height + 1,
            `${testId} must be visible within ${testCase.id}: ${JSON.stringify(box)}`);
            const relative = {x: Math.round(box.x - canvasBox.x), y: Math.round(box.y - canvasBox.y)};
            const hit = await page.evaluate(({x, y}) =>
              document.elementFromPoint(x, y)?.closest('[data-testid]')?.getAttribute('data-testid'),
            {x: box.x + box.width / 2, y: box.y + box.height / 2});
            assert.equal(hit, testId, `${testId} browser center hit must reach its actual owner`);

            await group.click();
            const field = page.getByTestId(`direct-scalar-value-${spec.key}`);
            await field.waitFor({state: 'visible'});
            const value = await field.inputValue();
            assert.ok(value.trim() !== '', `${spec.key} native control must expose a value`);
            if (spec.key === 'cathodeMetal') assert.equal(value, before.cathodeMetal);
            else assert.equal(Number(value), expected[spec.key]);
            const popupId = await group.getAttribute('aria-controls');
            assert.ok(popupId, `${groupId} must retain its owner-local editor`);
            const popupBox = await page.locator(`[id=${JSON.stringify(popupId)}]`).boundingBox();
            const fieldBox = await field.boundingBox();
            assert.ok(popupBox && fieldBox, `${groupId} popup and value control must be measurable`);
            assert.ok(fieldBox.x >= 0 && fieldBox.y >= 0 &&
              fieldBox.x + fieldBox.width <= testCase.viewport.width + 1 &&
              fieldBox.y + fieldBox.height <= testCase.viewport.height + 1,
            `${spec.key} value control must fit ${testCase.id}: ${JSON.stringify(fieldBox)}`);
            row.groups[groupId] = {box, relative, hit, value, popupBox, fieldBox};
            await field.press('Escape');
            await field.waitFor({state: 'hidden'});
            assert.deepEqual(invariants(await read()), invariants(before),
              `${groupId} negative-size hit/open/close is read-only`);
          }

          const matchesTarget = Object.entries(groups).every(([groupId, spec]) => {
            const actual = row.groups[groupId].relative;
            const target = spec.special[host];
            return Math.abs(actual.x - target.x) <= 1 && Math.abs(actual.y - target.y) <= 1;
          });
          row.matches390x640SpecialPlacement = matchesTarget;
          assert.equal(matchesTarget, false,
            `${testCase.id} must not use the exact 390x640 owner-lane signature: ${JSON.stringify(row.groups)}`);
          row.targetPlacementCoordinateMatches = Object.fromEntries(Object.entries(groups).map(([groupId, spec]) => {
            const actual = row.groups[groupId].relative;
            const target = spec.special[host];
            return [groupId, Math.abs(actual.x - target.x) <= 1 && Math.abs(actual.y - target.y) <= 1];
          }));

          if (offline) {
            await page.getByRole('button', {name: '大屏模式', exact: true}).click();
            await page.waitForFunction(() =>
              !document.querySelector('[data-testid="singlefile-shell"]')?.classList.contains('big-screen-mode'));
          } else {
            await page.getByTestId('btn-exit-fullscreen-speech').click();
            await page.waitForFunction(() =>
              document.querySelector('[data-testid="app-shell"]')?.dataset.appMode === 'studio');
          }
          assert.deepEqual(invariants(await read()), invariants(before), 'presentation exit preserves t=0 and preset');
          assert.deepEqual(row.errors, []);
          row.status = 'PASS_N01_NEGATIVE_SIZE_CONTROL';
        } catch (error) {
          row.error = String(error.stack ?? error);
          await capture('HOLD').catch(() => {});
        } finally {
          await context.close();
          report.errors.push(...row.errors.map(message => ({host, case: testCase.id, message})));
          fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2) + '\n');
        }
      }
    }
  } finally {
    await browser?.close();
    await new Promise(resolve => site.server.close(resolve));
  }

  const allPass = report.rows.length === 4 && report.rows.every(row => row.status === 'PASS_N01_NEGATIVE_SIZE_CONTROL') &&
    report.errors.length === 0;
  report.status = allPass ? 'PASS_N01_NEGATIVE_SIZE_CONTROLS_WEB_AND_DISCONNECTED_390x844_AND_DESKTOP'
    : 'HOLD_N01_NEGATIVE_SIZE_CONTROLS';
  fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  const reportBytes = fs.readFileSync(path.join(out, 'report.json'));
  console.log(JSON.stringify({
    status: report.status, productCommit, productBlob, testCommit, filePreflight,
    browser: report.browser, export: report.export, reportSha256: sha256(reportBytes),
    rows: report.rows.map(row => ({
      host: row.host, case: row.case, viewport: row.viewport, status: row.status,
      canvasBox: row.canvasBox, matchesExact390x640CanvasBox: row.matchesExact390x640CanvasBox,
      matches390x640SpecialPlacement: row.matches390x640SpecialPlacement,
      targetPlacementCoordinateMatches: row.targetPlacementCoordinateMatches,
      groups: row.groups, screenshots: row.screenshots, error: row.error
    }))
  }));
  if (!allPass) process.exitCode = 1;
}

main().catch(error => { console.error(error); process.exitCode = 1; });
