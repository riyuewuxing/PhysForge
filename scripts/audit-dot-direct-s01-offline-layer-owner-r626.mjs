import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import { launchBrowser } from './visual-audit.mjs';

const model = 'stse-tokamak-magnetic-mirror';
const preset = 'mirror-trapped-bounce';
const source = process.env.GITHUB_SHA;
assert.match(source ?? '', /^[a-f0-9]{40}$/);

const width = 390, height = 844, dpr = 2;
const out = path.resolve('artifacts/dot-direct-s01-offline-layer-owner-r626');
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const report = {
  source,
  status: 'HOLD',
  scope: 'Only actual disconnected-file hide/restore of the existing velocityComponents layer for the approved static mirror-trapped-bounce classroom snapshot at 390x844/DPR2. No angle edits/submits, parameter reads/changes, playback, stepping, other layers, presets, modes, apparatus, or operational claims.',
  viewport: { width, height, dpr },
  exported: null,
  events: [],
  errors: [],
  external: []
};
fs.mkdirSync(out, { recursive: true });

const readSafeState = page => page.getByTestId('sf-canvas').evaluate(canvas => {
  const state = JSON.parse(canvas.dataset.s01Rendered || 'null');
  return state ? {
    mode: state.mode,
    outerTime: state.outerTime,
    pitchAngleDeg: state.pitchAngleDeg
  } : null;
});

async function openLayerPanel(page) {
  const panel = page.getByTestId('sf-parameter-panel');
  if (!(await panel.isVisible())) {
    const toggle = page.getByTestId('sf-toggle-parameters');
    await toggle.click();
    await panel.waitFor({ state: 'visible' });
  }
  const checkbox = page.getByTestId('sf-layer-velocityComponents');
  await checkbox.waitFor({ state: 'visible' });
  const label = await checkbox.locator('xpath=..').innerText();
  assert.match(label, /速度及平行\/垂直分量/, 'use the existing named native layer control');
  return { panel, checkbox };
}

async function closeLayerPanel(page, panel) {
  if (await panel.isVisible()) {
    await page.getByTestId('sf-toggle-parameters').click();
    await panel.waitFor({ state: 'hidden' });
  }
}

async function main() {
  const html = path.join(out, preset + '.html');
  const generated = spawnSync(process.execPath, [
    'apps/singlefile-exporter/export.mjs', '--model', model, '--preset', preset, '--out', html
  ], { encoding: 'utf8', timeout: 180000, maxBuffer: 8 * 1024 * 1024 });
  assert.ok(!generated.error && generated.status === 0,
    String(generated.error || generated.stderr || generated.stdout).slice(-2400));
  const htmlBytes = fs.readFileSync(html);
  report.exported = { file: path.basename(html), bytes: htmlBytes.length, sha256: sha256(htmlBytes) };

  const row = {
    preset,
    host: 'file',
    viewport: { width, height, dpr },
    status: 'HOLD',
    errors: []
  };

  const browser = await launchBrowser();
  try {
    const context = await browser.newContext({
      viewport: { width, height },
      deviceScaleFactor: dpr,
      locale: 'zh-CN',
      offline: true,
      serviceWorkers: 'block'
    });
    const page = await context.newPage();
    page.setDefaultTimeout(12000);
    page.on('pageerror', error => row.errors.push('pageerror: ' + error.message));
    page.on('console', message => {
      if (message.type() === 'error') row.errors.push('console: ' + message.text());
    });
    page.on('request', request => {
      if (/^https?:/i.test(request.url())) {
        row.errors.push('unexpected-network: ' + request.url());
        report.external.push(request.url());
      }
    });
    await page.addInitScript(() => {
      window.__s01VelocityLayerEvents = [];
      document.addEventListener('change', event => {
        const target = event.target;
        if (target instanceof HTMLInputElement &&
            target.getAttribute('data-testid') === 'sf-layer-velocityComponents') {
          window.__s01VelocityLayerEvents.push({
            checked: target.checked,
            trusted: event.isTrusted
          });
        }
      }, true);
    });

    try {
      await page.goto(pathToFileURL(html).href);
      assert.equal(new URL(page.url()).protocol, 'file:');
      const canvas = page.getByTestId('sf-canvas');
      await page.waitForFunction(() => {
        const state = JSON.parse(document.querySelector('[data-testid="sf-canvas"]')?.dataset.s01Rendered || 'null');
        return state?.mode === 'magnetic-mirror' && state.outerTime === 0 && state.pitchAngleDeg === 52;
      });
      const bigScreen = page.getByRole('button', { name: '大屏模式', exact: true });
      await bigScreen.click();
      await page.waitForFunction(() =>
        document.querySelector('[data-testid="singlefile-shell"]')?.classList.contains('big-screen-mode'));
      await page.evaluate(async () => {
        await document.fonts.ready;
        for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
      });

      const before = await readSafeState(page);
      assert.deepEqual(before, { mode: 'magnetic-mirror', outerTime: 0, pitchAngleDeg: 52 },
        'only the approved snapshot mode/time/angle keys are read');
      const ownerId = 'direct-scalar-mirror-classroom-angle';
      const owner = page.getByTestId(ownerId);
      await owner.waitFor({ state: 'visible' });
      const beforeOwnerBox = await owner.boundingBox();
      assert.ok(beforeOwnerBox && beforeOwnerBox.width > 0 && beforeOwnerBox.height > 0);

      let { panel, checkbox } = await openLayerPanel(page);
      assert.equal(await checkbox.isChecked(), true, 'authored velocity-components layer starts visible');

      await checkbox.uncheck();
      assert.equal(await checkbox.isChecked(), false, 'actual native layer checkbox hides the existing layer');
      await owner.waitFor({ state: 'hidden' });
      const hidden = await readSafeState(page);
      assert.deepEqual(hidden, before, 'hiding the layer does not edit the static state');
      row.hidden = {
        layerChecked: await checkbox.isChecked(),
        ownerVisible: await owner.isVisible(),
        safeState: hidden
      };
      await closeLayerPanel(page, panel);
      await owner.waitFor({ state: 'hidden' });
      const hiddenPng = await page.screenshot({
        path: path.join(out, 'mirror-trapped-bounce-file-390x844-dpr2-layer-hidden.png'),
        animations: 'disabled'
      });

      ({ panel, checkbox } = await openLayerPanel(page));
      assert.equal(await checkbox.isChecked(), false, 'layer remains hidden until explicitly restored');
      await checkbox.check();
      assert.equal(await checkbox.isChecked(), true, 'actual native layer checkbox restores the existing layer');
      await owner.waitFor({ state: 'visible' });
      const restored = await readSafeState(page);
      assert.deepEqual(restored, before, 'restoring the layer leaves the static state unchanged');
      await closeLayerPanel(page, panel);
      await owner.waitFor({ state: 'visible' });

      const canvasBox = await canvas.boundingBox();
      const ownerBox = await owner.boundingBox();
      assert.ok(canvasBox && ownerBox &&
        ownerBox.x >= canvasBox.x && ownerBox.y >= canvasBox.y &&
        ownerBox.x + ownerBox.width <= canvasBox.x + canvasBox.width + 1 &&
        ownerBox.y + ownerBox.height <= canvasBox.y + canvasBox.height + 1,
        'restored native owner is on the actual visible teaching canvas');
      const hit = await page.evaluate(({ x, y }) => {
        const target = document.elementFromPoint(x, y)?.closest('[data-testid]');
        return target?.getAttribute('data-testid') ?? null;
      }, { x: ownerBox.x + ownerBox.width / 2, y: ownerBox.y + ownerBox.height / 2 });
      assert.equal(hit, ownerId, 'restored owner is a real topmost pointer hit target');

      await owner.click();
      const value = page.getByTestId('direct-scalar-value-pitchAngleDeg');
      await value.waitFor({ state: 'visible' });
      const nativeValue = await value.inputValue();
      assert.equal(Number(nativeValue), 52, 'restored owner shows the existing 52° value without editing');
      await value.press('Escape');
      await value.waitFor({ state: 'hidden' });
      const after = await readSafeState(page);
      assert.deepEqual(after, before, 'owner access and Escape leave mode/time/angle unchanged');

      const nativeEvents = await page.evaluate(() => window.__s01VelocityLayerEvents);
      assert.deepEqual(nativeEvents, [
        { checked: false, trusted: true },
        { checked: true, trusted: true }
      ], 'both layer transitions came from trusted native browser input');
      assert.deepEqual(row.errors, []);
      assert.deepEqual(report.external, []);

      const restoredPng = await page.screenshot({
        path: path.join(out, 'mirror-trapped-bounce-file-390x844-dpr2-layer-restored-owner.png'),
        animations: 'disabled'
      });
      row.owner = { id: ownerId, box: ownerBox, centerHit: hit, nativeValue };
      row.nativeLayerEvents = nativeEvents;
      row.safeStateBefore = before;
      row.safeStateHidden = hidden;
      row.safeStateRestored = restored;
      row.safeStateAfterOwnerEscape = after;
      row.screenshots = [
        {
          file: 'mirror-trapped-bounce-file-390x844-dpr2-layer-hidden.png',
          bytes: hiddenPng.length,
          sha256: sha256(hiddenPng)
        },
        {
          file: 'mirror-trapped-bounce-file-390x844-dpr2-layer-restored-owner.png',
          bytes: restoredPng.length,
          sha256: sha256(restoredPng)
        }
      ];
      row.status = 'PASS_SCOPED_LAYER_HIDE_RESTORE_OWNER';
      report.events = nativeEvents;
      report.rows = [row];
      report.status = row.status;
    } catch (error) {
      row.error = String(error.stack ?? error);
      report.rows = [row];
      await page.screenshot({
        path: path.join(out, 'mirror-trapped-bounce-layer-owner-HOLD.png')
      }).catch(() => {});
    } finally {
      await context.close();
      fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2) + '\n');
    }
  } finally {
    await browser.close();
  }

  fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify({
    status: report.status,
    preset,
    events: report.events,
    row: report.rows[0] ?? null
  }));
  if (report.status === 'HOLD') process.exitCode = 1;
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
