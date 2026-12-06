import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SOURCE_SHA = '45094922fad6835d3fa49b5b915e5a121c963d5c';
const MODEL_ID = 'stse-em-launch-regen-brake';
const ALLOWED_PRESETS = ['ev-pure-em-regen-brake', 'ev-blended-regen-mech'];
const BASE_PATH = process.env.PF_E2E_BASE_PATH;
const ORIGIN_VALUE = process.env.PF_E2E_ORIGIN;

const EXPECTED_MODEL_BLOBS = {
  'simulations/stse-em-launch-regen-brake/PHYSICS_SPEC.md': '97900fe2379c0a317cc299ce7623c8e54bf5dca3',
  'simulations/stse-em-launch-regen-brake/engine.test.ts': '2318edcac23c2e2cfcd6891eaa111b73d390628c',
  'simulations/stse-em-launch-regen-brake/engine.ts': '3ea15b15a5dda8ede60bc5ff9bd7dd8e699c517d',
  'simulations/stse-em-launch-regen-brake/plugin.ts': '6b4fdcc6cd49f3cf78f851f1f7af2ec9237ee117',
  'simulations/stse-em-launch-regen-brake/presets.ts': '874057c17c01dae8157654a894e256217a897364',
};

function git(args) {
  return execFileSync('git', args, { cwd: REPO_ROOT, encoding: 'utf8' }).trim();
}

function verifyScopedSource() {
  assert.ok(BASE_PATH === '/' || BASE_PATH === '/PhysForge/', 'base path must be exactly / or /PhysForge/');
  assert.ok(ORIGIN_VALUE, 'set PF_E2E_ORIGIN to an existing isolated web origin; this script never starts or builds the app');

  const originUrl = new URL(ORIGIN_VALUE);
  assert.ok(['http:', 'https:'].includes(originUrl.protocol), 'origin must use HTTP(S)');
  assert.equal(originUrl.pathname, '/', 'PF_E2E_ORIGIN must contain only the origin');
  assert.equal(originUrl.search, '', 'PF_E2E_ORIGIN must not contain a query');
  assert.equal(originUrl.hash, '', 'PF_E2E_ORIGIN must not contain a fragment');
  assert.equal(originUrl.username, '', 'credentials in the URL are not allowed');
  assert.equal(originUrl.password, '', 'credentials in the URL are not allowed');

  for (const [file, expectedBlob] of Object.entries(EXPECTED_MODEL_BLOBS)) {
    const actualBlob = git(['rev-parse', 'HEAD:' + file]);
    assert.equal(actualBlob, expectedBlob, 'scoped source differs from the archived civilian evidence: ' + file);
  }

  const changedScopedFiles = git(['status', '--porcelain', '--', ...Object.keys(EXPECTED_MODEL_BLOBS)]);
  assert.equal(changedScopedFiles, '', 'scoped model files must have no staged or unstaged edits');

  return { originUrl, branchHead: git(['rev-parse', 'HEAD']) };
}

async function main() {
  const { originUrl, branchHead } = verifyScopedSource();
  const externalRequests = [];
  const browserErrors = [];
  const rows = [];
  const evidenceDir = process.env.PF_E2E_EVIDENCE_DIR
    ? path.resolve(process.env.PF_E2E_EVIDENCE_DIR)
    : null;

  if (evidenceDir) await mkdir(evidenceDir, { recursive: true });

  const browser = await chromium.launch({ headless: true });
  try {
    for (const presetId of ALLOWED_PRESETS) {
      const context = await browser.newContext({
        serviceWorkers: 'block',
        viewport: { width: 1440, height: 900 },
      });
      const page = await context.newPage();
      page.setDefaultTimeout(10000);

      page.on('pageerror', (error) => browserErrors.push('page: ' + error.message));
      page.on('console', (message) => {
        if (message.type() === 'error') browserErrors.push('console: ' + message.text().slice(0, 240));
      });
      page.on('request', (request) => {
        const requestUrl = new URL(request.url());
        if (['http:', 'https:'].includes(requestUrl.protocol) && requestUrl.origin !== originUrl.origin) {
          externalRequests.push(request.url());
        }
      });
      page.on('response', (response) => {
        if (response.status() >= 400 && !response.url().endsWith('/favicon.ico')) {
          browserErrors.push('HTTP ' + response.status() + ': ' + response.url());
        }
      });
      await page.route('**/*', async (route) => {
        const requestUrl = new URL(route.request().url());
        if (['http:', 'https:'].includes(requestUrl.protocol) && requestUrl.origin !== originUrl.origin) {
          await route.abort('blockedbyclient');
          return;
        }
        await route.continue();
      });

      const appUrl = new URL(BASE_PATH, originUrl);
      appUrl.searchParams.set('model', MODEL_ID);
      await page.goto(appUrl.href, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(
        (expectedModelId) => document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === expectedModelId,
        MODEL_ID,
      );

      const presetSelect = page.getByTestId('preset-select');
      await presetSelect.waitFor({ state: 'visible' });
      await presetSelect.selectOption(presetId);
      assert.equal(await presetSelect.inputValue(), presetId, 'selected preset did not persist');

      if (evidenceDir) {
        await page.screenshot({
          path: path.join(evidenceDir, BASE_PATH === '/' ? 'root-' + presetId + '.png' : 'subpath-' + presetId + '.png'),
          fullPage: true,
        });
      }

      rows.push({
        basePath: BASE_PATH,
        modelId: MODEL_ID,
        presetId,
        appShellModelId: await page.locator('[data-testid="app-shell"]').getAttribute('data-model-id'),
      });
      await context.close();
    }
  } finally {
    await browser.close();
  }

  assert.deepEqual(externalRequests, [], 'external HTTP requests were attempted');
  assert.deepEqual(browserErrors, [], 'browser reported errors');
  assert.equal(rows.length, 2, 'the two authorized civilian presets must both be observed');

  console.log(JSON.stringify({
    status: 'PASS',
    sourceSha: SOURCE_SHA,
    branchHead,
    origin: originUrl.origin,
    basePath: BASE_PATH,
    scope: { modelId: MODEL_ID, presets: ALLOWED_PRESETS },
    cases: rows,
    assertions: 8,
    externalRequests: externalRequests.length,
    browserErrors: browserErrors.length,
  }, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
