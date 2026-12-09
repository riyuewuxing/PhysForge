import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launchBrowser, selectPreset, startDistServer } from './visual-audit.mjs';

// One disclosure-only native-touch candidate: one approved visible-light stock,
// one local reference owner, Web + disconnected file, 390x844. Never edit/apply/step.
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MODEL = 'modern-photoelectric-compton';
const PRESET = 'photoelectric-same-frequency-bright';
const OWNER_ID = 'n01-photo-reference';
const OWNER_TEST_ID = 'direct-scalar-' + OWNER_ID;
const FIRST_FIELD_TEST_ID = 'direct-scalar-value-freezeRefEnabled';
const WIDTH = 390, HEIGHT = 844, DPR = 2;
const EXPORTER = path.resolve(ROOT, 'apps/singlefile-exporter/export.mjs');
const HTML = path.resolve(ROOT, 'artifacts/dot-direct-n01-reference-touch-r694', PRESET + '.html');
const OUT = path.resolve(ROOT, 'artifacts/dot-direct-n01-reference-touch-r694');
const REPORT_PATH = path.resolve(ROOT, 'artifacts/premerge/n01-reference-touch-r694.json');
const EXPECTED_BLOBS = {
  'simulations/modern-photoelectric-compton/plugin.ts': '961db3ec740f3281c4437c517de9df30f77b13ee',
  'apps/singlefile-exporter/src/SingleFileApp.tsx': '74c22781c93337dca066b22ae2c88192dfdc5e59',
  'apps/singlefile-exporter/export.mjs': '0e8099e5bec793ccf75c72a2d57f983a6eec17bc',
  'apps/web/src/components/SimulationStage.tsx': '93f8643189ac67289b023a465b6768d25eb6dd9b',
  'apps/web/src/components/DirectScalarControls.tsx': 'd945bda06657007561fe8df7c890d5403dbf86a3',
  'scripts/visual-audit.mjs': 'd16be8bfe52288d66dd30804c570b8ebee7d2c45'
};
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
function gitBlob(file) {
  return execFileSync('git', ['rev-parse', 'HEAD:' + file], {
    cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit']
  }).trim();
}
const source = process.env.GITHUB_SHA ?? execFileSync('git', ['rev-parse', 'HEAD'], {
  cwd: ROOT, encoding: 'utf8'
}).trim();
assert.match(source, /^[a-f0-9]{40}$/);
for (const [file, expected] of Object.entries(EXPECTED_BLOBS))
  assert.equal(gitBlob(file), expected, 'R694 source pin changed: ' + file);

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(path.dirname(REPORT_PATH), { recursive: true });
const report = {
  source,
  status: 'HOLD',
  scope: 'One approved visible-light stock; disclosure-only trusted native touch on one local owner; Web and disconnected file; no values, Apply, dynamics or physics replay.',
  fixture: { model: MODEL, preset: PRESET, ownerTestId: OWNER_TEST_ID },
  viewport: { width: WIDTH, height: HEIGHT, deviceScaleFactor: DPR, hasTouch: true },
  export: null,
  rows: [],
  errors: [],
  externalRequests: []
};

const generated = spawnSync(process.execPath, [
  EXPORTER, '--model', MODEL, '--preset', PRESET, '--out', HTML
], { cwd: ROOT, encoding: 'utf8', timeout: 180000, maxBuffer: 8 * 1024 * 1024 });
if (generated.stdout) process.stdout.write(generated.stdout);
if (generated.stderr) process.stderr.write(generated.stderr);
assert.ok(!generated.error && generated.status === 0,
  String(generated.error || generated.stderr || generated.stdout).slice(-2400));
const htmlBytes = fs.readFileSync(HTML);
assert.ok(htmlBytes.length > 0);
report.export = { file: path.relative(ROOT, HTML), bytes: htmlBytes.length, sha256: sha256(htmlBytes) };

async function main() {
  const site = await startDistServer();
  const browser = await launchBrowser();
  try {
    for (const offline of [false, true]) {
      const host = offline ? 'file' : 'web';
      const canvasId = offline ? 'sf-canvas' : 'simulation-canvas';
      const row = {
        host, status: 'HOLD', actualTap: null, ownerRect: null,
        opened: null, nativeField: null, editEvents: null,
        screenshots: [], errors: []
      };
      report.rows.push(row);
      const context = await browser.newContext({
        viewport: { width: WIDTH, height: HEIGHT },
        deviceScaleFactor: DPR,
        hasTouch: true,
        locale: 'zh-CN',
        offline,
        serviceWorkers: 'block'
      });
      const page = await context.newPage();
      page.setDefaultTimeout(12000);
      await page.addInitScript(() => {
        window.__n01TouchAudit = { pointers: [], edits: [], submits: 0 };
        const testId = target => {
          const el = target instanceof Element ? target.closest('[data-testid]') : null;
          return el?.getAttribute('data-testid') ?? null;
        };
        document.addEventListener('pointerdown', e => {
          window.__n01TouchAudit.pointers.push({
            pointerType: e.pointerType, isTrusted: e.isTrusted,
            targetTestId: testId(e.target), clientX: e.clientX, clientY: e.clientY
          });
        }, true);
        for (const type of ['input', 'change']) document.addEventListener(type, e => {
          window.__n01TouchAudit.edits.push({ type, targetTestId: testId(e.target) });
        }, true);
        document.addEventListener('submit', e => {
          window.__n01TouchAudit.submits++;
          e.preventDefault();
        }, true);
      });
      page.on('pageerror', error => row.errors.push(error.message));
      page.on('request', request => {
        if (/^https?:/.test(request.url()) &&
          (offline || !request.url().startsWith(site.origin + '/')))
          row.errors.push('unexpected request: ' + request.url());
      });
      const capture = async tag => {
        const file = PRESET + '-' + host + '-' + tag + '.png';
        const bytes = await page.screenshot({ path: path.join(OUT, file) });
        row.screenshots.push({ file, bytes: bytes.length, sha256: sha256(bytes) });
      };
      try {
        const url = offline
          ? pathToFileURL(HTML).href
          : site.origin + '/PhysForge/?model=' + MODEL + '&preset=' + PRESET;
        await page.goto(url);
        if (!offline) {
          await page.waitForFunction(id =>
            document.querySelector('[data-testid=app-shell]')?.dataset.modelId === id, MODEL);
          await page.locator('[data-testid="preset-select"] option[value="' + PRESET + '"]')
            .waitFor({ state: 'attached' });
          await selectPreset(page, PRESET, true);
          const close = page.getByTestId('btn-close-parameter-panel');
          if (await close.isVisible()) await close.click();
          await close.waitFor({ state: 'hidden' });
        }
        await page.getByTestId(canvasId).waitFor({ state: 'visible' });
        const touchCapability = await page.evaluate(() => navigator.maxTouchPoints);
        assert.ok(touchCapability > 0, host + ': browser context must expose touch capability');
        await page.evaluate(() => {
          window.__n01TouchAudit.pointers.length = 0;
          window.__n01TouchAudit.edits.length = 0;
          window.__n01TouchAudit.submits = 0;
        });
        const owner = page.getByTestId(OWNER_TEST_ID);
        await owner.waitFor({ state: 'visible' });
        const box = await owner.boundingBox();
        assert.ok(box && box.x >= 0 && box.y >= 0 &&
          box.x + box.width <= WIDTH + 1 && box.y + box.height <= HEIGHT + 1,
          host + ': owner must be on-screen: ' + JSON.stringify(box));
        const center = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
        const centerTarget = await page.evaluate(({ x, y }) =>
          document.elementFromPoint(x, y)?.closest('[data-testid]')?.getAttribute('data-testid'), center);
        assert.equal(centerTarget, OWNER_TEST_ID, host + ': owner center must receive exact hit');
        row.ownerRect = { x: box.x, y: box.y, width: box.width, height: box.height, center, centerTarget };
        await capture('closed');

        await page.touchscreen.tap(center.x, center.y);
        const tap = await page.evaluate(ownerId => window.__n01TouchAudit.pointers.find(e =>
          e.pointerType === 'touch' && e.isTrusted && e.targetTestId === ownerId), OWNER_TEST_ID);
        assert.ok(tap, host + ': trusted pointerType=touch must hit the revised owner');
        assert.ok(Math.abs(tap.clientX - center.x) <= 1 &&
          Math.abs(tap.clientY - center.y) <= 1,
          host + ': trusted touch coordinates must match measured owner center');
        row.actualTap = { ...tap, maxTouchPoints: touchCapability };

        const popupId = await owner.getAttribute('aria-controls');
        assert.ok(popupId, host + ': owner must identify its actual popup');
        const popup = page.locator('[id=' + JSON.stringify(popupId) + ']');
        await popup.waitFor({ state: 'visible' });
        const firstField = popup.getByTestId(FIRST_FIELD_TEST_ID);
        await firstField.waitFor({ state: 'visible' });
        const fieldBox = await firstField.boundingBox();
        assert.ok(fieldBox && fieldBox.x >= 0 && fieldBox.y >= 0 &&
          fieldBox.x + fieldBox.width <= WIDTH + 1 && fieldBox.y + fieldBox.height <= HEIGHT + 1,
          host + ': first native field must remain on-screen: ' + JSON.stringify(fieldBox));
        const fieldHit = await firstField.evaluate(el => {
          const r = el.getBoundingClientRect();
          return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === el;
        });
        assert.ok(fieldHit, host + ': first native field center must be reachable');
        row.opened = { popupId, visible: await popup.isVisible() };
        row.nativeField = {
          testId: FIRST_FIELD_TEST_ID,
          type: await firstField.getAttribute('type'),
          ariaLabel: await firstField.getAttribute('aria-label'),
          visible: await firstField.isVisible(),
          centerHit: fieldHit
        };
        await capture('opened');

        // Focus only; no typing, selection, range movement, Apply click, or submission.
        await firstField.focus();
        await firstField.press('Escape');
        await popup.waitFor({ state: 'hidden' });
        const events = await page.evaluate(() => window.__n01TouchAudit);
        assert.equal(events.edits.length, 0, host + ': no input/change event is allowed');
        assert.equal(events.submits, 0, host + ': no form submission/Apply is allowed');
        row.editEvents = { inputOrChange: events.edits.length, submit: events.submits };
        await capture('restored');
        row.status = 'PASS_SCOPED_DISCLOSURE_ONLY';
      } catch (error) {
        row.errors.push(String(error?.stack ?? error));
        report.errors.push(host + ': ' + String(error?.message ?? error));
        await capture('failed').catch(() => {});
      } finally {
        await context.close();
      }
    }
  } finally {
    await browser.close();
    await new Promise(resolve => site.server.close(resolve));
  }
  assert.equal(report.rows.length, 2);
  assert.ok(report.rows.every(row => row.status === 'PASS_SCOPED_DISCLOSURE_ONLY'),
    'both Web and file disclosure-only rows must pass');
  assert.equal(report.errors.length, 0);
  report.status = 'PASS_SCOPED_DISCLOSURE_ONLY';
  const reportPath = path.resolve(ROOT, 'artifacts/premerge/n01-reference-touch-r694.json');
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify({ report: path.relative(ROOT, reportPath), ...report }, null, 2));
}

main().catch(error => {
  report.errors.push(String(error?.stack ?? error));
  report.status = 'FAIL';
  const reportPath = path.resolve(ROOT, 'artifacts/premerge/n01-reference-touch-r694.json');
  fs.mkdirSync(path.dirname(reportPath), { recursive: true });
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2) + '\n');
  console.error(error);
  process.exitCode = 1;
});
