/**
 * N02 authorized Bohr classroom presentation only. Read-only diagnostic:
 * no application/edit, motion, model-layer switching, injected CSS, offline
 * change, or coverage promotion. A successful run records the visual HOLD.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const source = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const baseline = '7c15d83a0d898798d590fa0aa914c2d84d22672d';
const model = 'modern-rutherford-bohr';
const dir = 'artifacts/n02-short-stage-ownership';
const cases = [
  ['bohr-balmer-ensemble-vs-single', 6, 'ensemble', 'photon', 12.09],
  ['bohr-photon-vs-electron-excitation', 4, 'single-atom', 'electron', 12.5],
];
const groups = [
  ['n02-bohr-emission', ['excitedLevelN', 'populationMode'], 'Space'],
  ['n02-bohr-probe-kind', ['probeKind'], 'Enter'],
];
const report = {
  source, baseline, outOfScope: ['parameter changes', 'physics motion', 'File host', 'integrated Chat UI', 'hardware', 'new ledger coverage'],
  scope: 'Two existing approved static Bohr stocks, Web presentation 390×640 only. True keyboard open/Tab/Escape. No styling or product mutation. Read-only shelf scan measures candidate capacity, not product placement.',
  result: 'FAILED_TO_COMPLETE_DIAGNOSTIC', visualStatus: 'HOLD_PENDING_EVIDENCE', rows: [], errors: [],
};
assert.equal(source, process.env.GITHUB_SHA ?? source);
fs.mkdirSync(dir, { recursive: true });
const settle = async page => {
  await page.evaluate(async () => {
    await document.fonts.ready;
    for (let k = 0; k < 4; k++) await new Promise(requestAnimationFrame);
  });
};
const snapshot = canvas => canvas.evaluate(el => {
  const a = JSON.parse(el.dataset.atomicRendered ?? 'null');
  const view = JSON.parse(el.dataset.atomicView ?? 'null');
  if (a?.mode !== 'bohr' || a.outerTime !== 0 || view?.mode !== 'bohr') throw Error('Static Bohr guard');
  return { readback: {
    n: a.excitedLevelN, population: a.populationMode, probe: a.probeKind,
    E: a.probeEnergyEv, t: a.outerTime, lines: a.bohrLinesCount, absorbed: a.absorbedEnergyEv,
  }, camera: view, canvas: el.getBoundingClientRect().toJSON() };
});
async function tabTo(page, locator) {
  for (let i = 0; i < 80; i++) {
    if (await locator.evaluate(node => document.activeElement === node)) return i;
    await page.keyboard.press('Tab');
  }
  throw Error('Native sequential focus did not reach target');
}
async function hit(locator) {
  return locator.evaluate(node => {
    const b = node.getBoundingClientRect();
    const at = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
    return { rect: b.toJSON(), centerHit: at === node || !!at && node.contains(at) };
  });
}
async function image(page, row, suffix) {
  const file = row.preset + '-' + suffix + '.png';
  const bytes = await page.screenshot({ path: path.join(dir, file), animations: 'disabled' });
  row.images.push({ file, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') });
}

const site = await startDistServer();
const browser = await launchBrowser();
try {
  for (const [preset, n, population, probe, E] of cases) {
    const row = { preset, actions: [], images: [] };
    report.rows.push(row);
    const ctx = await browser.newContext({
      viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, locale: 'zh-CN', serviceWorkers: 'block',
    });
    try {
      const page = await ctx.newPage();
      page.setDefaultTimeout(10000);
      page.on('pageerror', e => report.errors.push(preset + ': ' + e.message));
      await page.route('**/*', route => {
        const url = route.request().url();
        if (/^https?:/i.test(url) && !url.startsWith(site.origin + '/')) {
          report.errors.push('unexpected external request: ' + url);
          return route.abort();
        }
        return route.continue();
      });
      await page.addInitScript(() => {
        window.__bohrScope = { texts: [], generation: 0, keys: [] };
        const canvasIsTarget = ctx => ctx.canvas?.dataset.testid === 'simulation-canvas';
        const proto = CanvasRenderingContext2D.prototype;
        for (const name of ['fillRect', 'clearRect']) {
          const previous = proto[name];
          proto[name] = function (x, y, w, h) {
            const t = this.getTransform(), c = this.canvas;
            if (canvasIsTarget(this) && x === 0 && y === 0 && t.b === 0 && t.c === 0 &&
                Math.abs(t.e) < 1 && Math.abs(t.f) < 1 &&
                w * t.a >= c.width - 1 && h * t.d >= c.height - 1) {
              window.__bohrScope.generation++;
              window.__bohrScope.texts.length = 0;
            }
            return previous.call(this, x, y, w, h);
          };
        }
        const previousText = proto.fillText;
        proto.fillText = function (text, x, y, ...rest) {
          if (canvasIsTarget(this)) {
            const c = this.canvas, r = c.getBoundingClientRect(), m = this.getTransform();
            if (m.b === 0 && m.c === 0 && m.a > 0 && m.d > 0) {
              const tm = this.measureText(String(text)), sx = r.width / c.width, sy = r.height / c.height;
              const px = q => r.left + (m.a * q + m.e) * sx, py = q => r.top + (m.d * q + m.f) * sy;
              window.__bohrScope.texts.push({
                text: String(text), left: px(x - tm.actualBoundingBoxLeft), right: px(x + tm.actualBoundingBoxRight),
                top: py(y - tm.actualBoundingBoxAscent), bottom: py(y + tm.actualBoundingBoxDescent),
              });
            }
          }
          return previousText.call(this, text, x, y, ...rest);
        };
        for (const type of ['keydown', 'keyup']) document.addEventListener(type, event => {
          if (event.target?.closest?.('[data-scalar-group]')) window.__bohrScope.keys.push({
            type, key: event.key, trusted: event.isTrusted, target: event.target.getAttribute('data-testid'),
          });
        }, true);
      });
      await page.goto(site.origin + '/PhysForge/?model=' + model + '&preset=' + preset, { waitUntil: 'domcontentloaded' });
      const select = page.getByTestId('preset-select');
      await select.waitFor({ state: 'attached' });
      assert.equal(await select.inputValue(), preset);
      const canvas = page.getByTestId('simulation-canvas');
      await page.waitForFunction(() => {
        const a = JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.atomicRendered ?? 'null');
        return a?.mode === 'bohr' && a.outerTime === 0;
      });
      await page.setViewportSize({ width: 390, height: 640 });
      const close = page.getByTestId('btn-close-parameter-panel');
      if (await close.isVisible()) await close.click();
      await page.getByTestId('btn-fullscreen-speech').click();
      const shell = page.getByTestId('app-shell');
      await page.waitForFunction(() => document.querySelector('[data-testid="app-shell"]')?.dataset.appMode === 'stage');
      assert.equal(await shell.getAttribute('data-app-mode'), 'stage');
      assert.deepEqual(await page.evaluate(() => [innerWidth, innerHeight, devicePixelRatio]), [390, 640, 1]);
      await settle(page);
      row.initial = await snapshot(canvas);
      const b = row.initial.readback;
      assert.deepEqual({ n: b.n, population: b.population, probe: b.probe, E: b.E, t: b.t }, { n, population, probe, E, t: 0 });

      row.readOnlyShelfScan = await canvas.evaluate(el => {
        // The test only reads current canvas pixels + actual DOM boxes; it
        // does not inject a popup, move anchors, restyle or hide real science.
        const w = innerWidth, h = innerHeight, cr = el.getBoundingClientRect();
        const ids = ['fullscreen-title', 'fullscreen-formula', 'fullscreen-controls',
          'direct-scalar-n02-bohr-emission', 'direct-scalar-n02-bohr-probe-kind'];
        const occupied = ids.map(id => {
          const e = document.querySelector('[data-testid="' + id + '"]'), r = e?.getBoundingClientRect();
          if (!r?.width || !r.height || getComputedStyle(e).visibility === 'hidden') throw Error('Missing live occupant: ' + id);
          return { id, ...r.toJSON() };
        });
        const { generation, texts } = window.__bohrScope;
        if (generation < 1 || texts.length < 5 || !texts.some(t => t.text === 'E/eV')) throw Error('No current-frame science text');
        const gray = new Uint8Array(w * h);
        const pixels = el.getContext('2d').getImageData(0, 0, el.width, el.height).data;
        let rawCount = 0, left = w, right = -1, top = h, bottom = -1;
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
          const px = Math.floor((x + 0.5 - cr.left) * el.width / cr.width);
          const py = Math.floor((y + 0.5 - cr.top) * el.height / cr.height);
          if (px < 0 || px >= el.width || py < 0 || py >= el.height) continue;
          const i = (py * el.width + px) * 4, R = pixels[i], G = pixels[i+1], B = pixels[i+2], hi = Math.max(R, G, B);
          if (hi >= 100 || hi >= 65 && hi - Math.min(R, G, B) >= 30) {
            gray[y * w + x] = 1;
            rawCount++;
            left = Math.min(left, x); top = Math.min(top, y);
            right = Math.max(right, x + 1); bottom = Math.max(bottom, y + 1);
          }
        }
        if (rawCount < 500) throw Error('Missing strong science pixels');
        for (const r of [...occupied, ...texts]) {
          if (![r.left, r.top, r.right, r.bottom].every(Number.isFinite)) throw Error('Bad measured occupant');
          for (let y = Math.max(0, Math.floor(r.top)); y < Math.min(h, Math.ceil(r.bottom)); y++) {
            for (let x = Math.max(0, Math.floor(r.left)); x < Math.min(w, Math.ceil(r.right)); x++) gray[y * w + x] = 1;
          }
        }
        const stride = w + 1, integrals = new Uint32Array(stride * (h + 1));
        for (let y = 1; y <= h; y++) {
          let row = 0;
          for (let x = 1; x <= w; x++) {
            row += gray[(y - 1) * w + x - 1];
            integrals[y * stride + x] = row + integrals[(y - 1) * stride + x];
          }
        }
        function count(l, t, r, b) {
          return integrals[b * stride + r] - integrals[t * stride + r] - integrals[b * stride + l] + integrals[t * stride + l];
        }
        // Match 75 CSS-px previously validated scrollable File shelf and the
        // natural 116 CSS-px Web two-field popup separately. Six-px minimum
        // guard on each side; no claims about a placed/hit popup at a candidate.
        const pad = 6, area = [];
        for (const width of [160, 170, 206]) for (const height of [66, 75, 90, 116]) {
          let best = null, bestScore = Infinity, viable = 0;
          for (let y = pad; y <= h - height - pad; y++) for (let x = pad; x <= w - width - pad; x++) {
            if (count(x - pad, y - pad, x + width + pad, y + height + pad) !== 0) continue;
            viable++;
            const target = occupied[3], dx = x + width / 2 - (target.left + target.right) / 2;
            const dy = y + height / 2 - (target.top + target.bottom) / 2;
            const score = dx * dx + dy * dy;
            if (score < bestScore) { bestScore = score; best = { x, y, width, height }; }
          }
          area.push({ width, height, viable, closestToEmissionTrigger: best });
        }
        return { pad, occupancy: occupied, rawInk: { rawCount, left, top, right, bottom }, currentFrameTextCount: texts.length, area };
      });
      await image(page, row, 'closed');
      for (const [id, keys, openKey] of groups) {
        const owner = page.getByTestId('direct-scalar-' + id);
        await owner.waitFor({ state: 'visible' });
        const trigger = await hit(owner);
        assert.ok(trigger.centerHit, id + ' native pointer center blocked');
        const initialTabs = await tabTo(page, owner);
        await page.keyboard.press(openKey);
        const editorId = await owner.getAttribute('aria-controls');
        const editor = page.locator('[id=' + JSON.stringify(editorId) + ']');
        await editor.waitFor({ state: 'visible' });
        assert.equal(await owner.getAttribute('aria-expanded'), 'true');
        const box = await editor.boundingBox();
        assert.ok(box && box.x >= 0 && box.y >= 0 && box.x+box.width <= 390 && box.y+box.height <= 640);
        const action = { id, openKey, trigger, initialTabs, editor: box, fields: [] };
        row.actions.push(action);
        action.covered = await canvas.evaluate((el, b) => {
          const r = el.getBoundingClientRect(), sx = el.width / r.width, sy = el.height / r.height;
          const l = Math.max(0, Math.floor((b.x - r.x) * sx)), t = Math.max(0, Math.floor((b.y - r.y) * sy));
          const rx = Math.min(el.width, Math.ceil((b.x + b.width - r.x) * sx)), by = Math.min(el.height, Math.ceil((b.y + b.height - r.y) * sy));
          if (rx <= l || by <= t) throw Error('Editor outside visible science surface');
          const a = el.getContext('2d').getImageData(l, t, rx - l, by - t).data;
          let strong = 0;
          for (let i = 0; i < a.length; i += 4) {
            const hi = Math.max(a[i], a[i+1], a[i+2]);
            if (hi >= 100 || hi >= 65 && hi - Math.min(a[i], a[i+1], a[i+2]) >= 30) strong++;
          }
          const currentText = window.__bohrScope.texts.filter(s =>
            s.left < b.x + b.width && s.right > b.x && s.top < b.y + b.height && s.bottom > b.y);
          return { strong, currentText };
        }, box);
        assert.ok(action.covered.strong > 0, 'Do not promote: baseline HOLD must reproduce');
        for (const key of keys) {
          const field = page.getByTestId('direct-scalar-value-' + key);
          const tabs = await tabTo(page, field);
          const center = await hit(field);
          assert.ok(center.centerHit, key + ' actively focused but center covered');
          action.fields.push({ key, tabs, value: await field.inputValue(), ...center });
        }
        await image(page, row, id + '-open');
        await page.keyboard.press('Escape');
        await editor.waitFor({ state: 'hidden' });
        assert.equal(await owner.evaluate(el => el === document.activeElement), true, 'Escape must restore trigger focus');
        assert.equal(await owner.getAttribute('aria-expanded'), 'false');
        assert.deepEqual(await snapshot(canvas), row.initial, 'Pure disclosure/dismiss cannot alter model or camera');
      }
      row.trustedKeys = await page.evaluate(() => window.__bohrScope.keys);
      for (const [id, keys, openKey] of groups) {
        const key = openKey === 'Space' ? ' ' : openKey;
        assert.ok(row.trustedKeys.some(k => k.type === 'keydown' && k.trusted && k.key === key && k.target === 'direct-scalar-' + id));
        assert.ok(row.trustedKeys.some(k => k.type === 'keydown' && k.trusted && k.key === 'Escape' && k.target === 'direct-scalar-value-' + keys.at(-1)));
      }
      row.result = 'VERIFIED_EXISTING_HOLD_WITH_READ_ONLY_SHELF_MEASUREMENT';
    } catch (err) {
      row.error = String(err.stack ?? err);
    } finally {
      await ctx.close();
    }
  }
  if (report.rows.length === cases.length && report.rows.every(r => r.result?.startsWith('VERIFIED_')) && !report.errors.length) {
    report.result = 'DIAGNOSTIC_COMPLETE';
    report.visualStatus = 'HOLD_ON_BOTH_STOCKS';
  }
} finally {
  fs.writeFileSync(path.join(dir, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  await browser.close();
  await new Promise(resolve => site.server.close(resolve));
}
console.log(JSON.stringify({ result: report.result, visualStatus: report.visualStatus,
  rows: report.rows.map(row => [row.preset, row.result, row.error]), errors: report.errors }, null, 2));
if (report.result !== 'DIAGNOSTIC_COMPLETE') process.exitCode = 1;
