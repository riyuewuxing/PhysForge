import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const SOURCE = process.env.GITHUB_SHA;
assert.match(SOURCE ?? '', /^[a-f0-9]{40}$/, 'exact checkout SHA required');
const MODEL = 'stse-gravity-assist-rendezvous';
const PRESET = 'rendezvous-prograde-paradox';
const WIDTH = 390, HEIGHT = 844;
const OUT = path.resolve('artifacts/dot-direct-s04-static-owner-caption-r661');
const PINS = {
  'simulations/stse-gravity-assist-rendezvous/plugin.ts': '2b0aa7e16ed62d22537f90aea33daff434dfb725',
  'apps/web/src/components/SimulationStage.tsx': '93f8643189ac67289b023a465b6768d25eb6dd9b',
  'apps/web/src/components/DirectScalarControls.tsx': 'd945bda06657007561fe8df7c890d5403dbf86a3',
  'apps/web/src/index.css': 'a50d601152c5f906aef2a2725f907eb4f9eb9ac1'
};
const R602 = {
  source: 'cc123095f44d5ebb490bf8e7ac71f2771ff40315',
  run: 48207792430,
  artifact: 16238829150,
  artifactZipSha256: '5f605cdb936c9576b72b1eea4c57be418a4d4399cf8a52dcf54c0124e6ad499c',
  reportSha256: '22a1536a0e25e0d13e9c8a79e4044c840069d528b94d7f28f736cd351aceb761',
  webPngSha256: '9222d586c818a85d315eebd5008d399c8824e118441044212084571eb218e910',
  filePngSha256: '920aa49c30f8b627f6c30409002c02e9f363aae22caa7e9acbd381d47e5dba8a',
  webClosedOwnerRectCss: { x: 272, y: 400.5, width: 114, height: 42 }
};
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const report = {
  schema: 'physforge.dot-direct.s04-closed-owner-raw-canvas-ink-r652.v1',
  status: 'RUNNING',
  source: SOURCE,
  scope: 'Read-only raw Canvas pixel witness for the exact R602 static classroom phase preset at Web 390x844 only. Native local owner remains closed. No owner click/open, editor, numeric input, settings/parameter edits, physics, mode changes, time advance, or file-host replay.',
  reference: R602,
  sourcePins: {},
  route: { model: MODEL, preset: PRESET, mode: 'rendezvous', outerTime: 0, viewport: { width: WIDTH, height: HEIGHT } },
  owner: null,
  canvas: null,
  rawOverlap: null,
  screenshot: null,
  errors: [],
  externalRequests: []
};

function pinSources() {
  for (const [file, expected] of Object.entries(PINS)) {
    const actual = execFileSync('git', ['rev-parse', 'HEAD:' + file], { encoding: 'utf8' }).trim();
    assert.equal(actual, expected, 'unreviewed source pin: ' + file + ': ' + actual);
    report.sourcePins[file] = actual;
  }
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  pinSources();
  const { server, origin } = await startDistServer();
  const browser = await launchBrowser();
  try {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 1,
      locale: 'zh-CN',
      serviceWorkers: 'block'
    });
    const page = await context.newPage();
    page.setDefaultTimeout(13000);
    page.on('pageerror', error => report.errors.push(error.message));
    page.on('request', request => {
      if (/^https?:/.test(request.url()) && !request.url().startsWith(origin + '/'))
        report.externalRequests.push(request.url());
    });

    // Match R602's exact approved route. Do not open or actuate its local owner.
    await page.goto(origin + '/PhysForge/?model=' + MODEL + '&preset=' + PRESET, { waitUntil: 'domcontentloaded' });
    const option = page.locator('[data-testid="preset-select"] option[value="' + PRESET + '"]');
    await option.waitFor({ state: 'attached' });
    assert.equal(await page.getByTestId('preset-select').inputValue(), PRESET, 'exact pre-existing authorized preset selected by route');
    await page.setViewportSize({ width: WIDTH, height: HEIGHT });
    const closePanel = page.getByTestId('btn-close-parameter-panel');
    if (await closePanel.isVisible()) await closePanel.click();

    const canvas = page.getByTestId('simulation-canvas');
    await page.waitForFunction(() => {
      const element = document.querySelector('[data-testid="simulation-canvas"]');
      const frame = JSON.parse(element?.dataset.orbitCompareRendered || 'null');
      return frame?.mode === 'rendezvous' && frame.outerTime === 0;
    });

    const before = await canvas.evaluate(element => ({
      frame: JSON.parse(element.dataset.orbitCompareRendered || 'null'),
      view: JSON.parse(element.dataset.orbitCompareViewport || 'null'),
      rect: element.getBoundingClientRect().toJSON(),
      backing: { width: element.width, height: element.height }
    }));
    assert.equal(before.frame.mode, 'rendezvous');
    assert.equal(before.frame.outerTime, 0);
    assert.ok(before.view && before.rect.width > 0 && before.rect.height > 0);
    report.canvas = {
      mode: before.frame.mode,
      outerTime: before.frame.outerTime,
      view: before.view,
      rect: before.rect,
      backing: before.backing,
      readOnlySnapshotSha256: sha(Buffer.from(JSON.stringify(before)))
    };

    // Read only the closed native owner; no click or text-entry event is sent.
    const owner = page.getByTestId('direct-scalar-rendezvous-burn-choice');
    await owner.waitFor({ state: 'visible' });
    assert.equal(await owner.getAttribute('aria-expanded'), 'false');
    const ownerRect = await owner.boundingBox();
    assert.ok(ownerRect && ownerRect.width >= 40 && ownerRect.height >= 28);
    const center = { x: ownerRect.x + ownerRect.width / 2, y: ownerRect.y + ownerRect.height / 2 };
    const ownerHit = await page.evaluate(({ x, y }) => {
      const element = document.elementFromPoint(x, y);
      return {
        tag: element?.tagName ?? null,
        testId: element?.closest('[data-testid]')?.getAttribute('data-testid') ?? null
      };
    }, center);
    assert.equal(ownerHit.testId, 'direct-scalar-rendezvous-burn-choice',
      'closed local owner must remain the native center hit target');
    const matchesR602MeasuredRect = Math.abs(ownerRect.x - R602.webClosedOwnerRectCss.x) <= 1 &&
      Math.abs(ownerRect.y - R602.webClosedOwnerRectCss.y) <= 1 &&
      Math.abs(ownerRect.width - R602.webClosedOwnerRectCss.width) <= 1 &&
      Math.abs(ownerRect.height - R602.webClosedOwnerRectCss.height) <= 1;
    report.owner = {
      label: (await owner.innerText()).trim(),
      rect: ownerRect,
      center,
      hit: ownerHit,
      matchesR602MeasuredRect
    };

    // Sample only the underlying Canvas 2D pixels beneath the closed native owner.
    const sample = await canvas.evaluate((element, ownerBox) => {
      const ctx = element.getContext('2d');
      if (!ctx) return { unavailable: 'CanvasRenderingContext2D unavailable' };
      const c = element.getBoundingClientRect();
      const left = Math.max(c.left, ownerBox.x);
      const top = Math.max(c.top, ownerBox.y);
      const right = Math.min(c.right, ownerBox.x + ownerBox.width);
      const bottom = Math.min(c.bottom, ownerBox.y + ownerBox.height);
      const sx = element.width / c.width, sy = element.height / c.height;
      const x0 = Math.max(0, Math.floor((left - c.left) * sx));
      const y0 = Math.max(0, Math.floor((top - c.top) * sy));
      const x1 = Math.min(element.width, Math.ceil((right - c.left) * sx));
      const y1 = Math.min(element.height, Math.ceil((bottom - c.top) * sy));
      if (!(x1 > x0 && y1 > y0)) return { unavailable: 'owner and canvas have no actual overlap' };
      const image = ctx.getImageData(x0, y0, x1 - x0, y1 - y0);
      let strongPaintCount = 0, saturatedBlueCount = 0, minX = Infinity, minY = Infinity, maxX = -1, maxY = -1;
      for (let y = 0; y < image.height; y++) for (let x = 0; x < image.width; x++) {
        const i = (y * image.width + x) * 4;
        const r = image.data[i], g = image.data[i + 1], b = image.data[i + 2], a = image.data[i + 3];
        if(a>=32&&Math.max(r,g,b)>=70) strongPaintCount++;
        // Conservative blue-ink signature from underlying Canvas RGBA, excluding DOM pixels.
        if (a >= 200 && r <= 150 && g >= 85 && b >= 160 && b - r >= 50 && b - g >= 10) {
          saturatedBlueCount++;
          minX = Math.min(minX, x); minY = Math.min(minY, y);
          maxX = Math.max(maxX, x); maxY = Math.max(maxY, y);
        }
      }
      return {
        canvasRect: c.toJSON(),
        canvasBacking: { width: element.width, height: element.height },
        backingScale: { x: sx, y: sy },
        overlapCss: { x: left, y: top, width: right - left, height: bottom - top },
        sampledBackingRect: { x: x0, y: y0, width: x1 - x0, height: y1 - y0 },
        rgba: Array.from(image.data),
        saturatedBlueThreshold: 'a>=200 && r<=150 && g>=85 && b>=160 && b-r>=50 && b-g>=10',
        saturatedBlueCount, strongPaintCount,
        saturatedBlueBoundsBacking: saturatedBlueCount
          ? { left: minX, top: minY, right: maxX, bottom: maxY }
          : null,
        cssPixelsSampled: (x1 - x0) * (y1 - y0)
      };
    }, ownerRect);
    assert.ok(!sample.unavailable, sample.unavailable || 'raw Canvas readback unavailable');
    const rgba = Buffer.from(sample.rgba);
    fs.writeFileSync(path.join(OUT, 'web-owner-overlap-canvas.rgba'), rgba);
    report.rawOverlap = { ...sample, rgba: undefined, rgbaBytes: rgba.length, rgbaSha256: sha(rgba) };
    report.rawOverlap.interpretation = sample.saturatedBlueCount > 0
      ? 'SATURATED_BLUE_CANVAS_PIXELS_PRESENT_INSIDE_CLOSED_OWNER_RECT'
      : 'NO_MATCHING_SATURATED_BLUE_CANVAS_PIXELS_INSIDE_CLOSED_OWNER_RECT';

    await page.waitForTimeout(130);
    const after = await canvas.evaluate(element => ({
      frame: JSON.parse(element.dataset.orbitCompareRendered || 'null'),
      view: JSON.parse(element.dataset.orbitCompareViewport || 'null'),
      rect: element.getBoundingClientRect().toJSON(),
      backing: { width: element.width, height: element.height }
    }));
    assert.deepEqual(after, before, 'passive wait must preserve the initial static frame and viewport');
    assert.deepEqual(report.errors, []);
    assert.deepEqual(report.externalRequests, []);

    const png = await page.screenshot({
      path: path.join(OUT, 'web-r602-static-closed-owner-raw-canvas.png'),
      animations: 'disabled'
    });
    report.screenshot = {
      file: 'web-r602-static-closed-owner-raw-canvas.png',
      bytes: png.length,
      sha256: sha(png)
    };
    const shiftY=ownerRect.y-R602.webClosedOwnerRectCss.y;
    report.shiftY=shiftY;
    const stillLocal=Math.abs(ownerRect.x-R602.webClosedOwnerRectCss.x)<=2&&shiftY>=56&&shiftY<=100;
    report.status = stillLocal&&sample.saturatedBlueCount===0&&sample.strongPaintCount===0
      ? 'PASS_SCOPED_WEB_CLOSED_OWNER_CLEAR_OF_PRIOR_INK'
      : 'HOLD_SCOPED_WEB_CLOSED_OWNER_CLEARANCE';
    report.limit = 'This records whether threshold-matching raw canvas ink exists inside the closed owner rectangle. It does not identify glyph semantics or imply full S04 acceptance.';
    if (report.status.startsWith('HOLD')) process.exitCode = 1;
    await context.close();
  } finally {
    await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
}

main().catch(error => {
  report.status = 'HOLD';
  report.error = String(error.stack || error);
  process.exitCode = 1;
}).finally(() => {
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2));
});
