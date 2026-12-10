import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { launchBrowser, startDistServer } from '../../../../scripts/visual-audit.mjs';

// Web-only C02 witness: capture the real optional Auto-FBD arrowhead paint on
// the safe ideal classroom rotating-disk stock, then compare its signed screen
// displacement with the independent Coriolis/centrifugal component equations.
// This intentionally does not edit speed/radius inputs or repeat R455 magnitudes.
const MODEL = 'comp-chaos-normal-coriolis';
const PRESET = 'coriolis-rotating-disk';
const VIEWPORT = { width: 1440, height: 900 };
const OUT = path.resolve('artifacts/dot-direct-c02-signed-vectors-web');
const COLORS = {
  '#38bdf8': { name: 'coriolis-specific', ax: 'axC', ay: 'ayC' },
  '#f472b6': { name: 'centrifugal-specific', ax: 'axF', ay: 'ayF' }
};
const PRODUCT_PINS = {
  'simulations/comp-chaos-normal-coriolis/plugin.ts': '28f52949fa7ad2e4f1fdbf4607319353a358e662',
  'simulations/comp-chaos-normal-coriolis/engine.ts': '38ad992b73c310b19296a37abc0a0967a520d9ee',
  'simulations/comp-chaos-normal-coriolis/presets.ts': '092f44226fcf3f196a58602066b95b352492a174',
  'apps/web/src/App.tsx': '53ff479264c610e1f94747cceb271b72fed7f9f6',
  'apps/web/src/components/SimulationStage.tsx': 'b0179cf72dc6381f0424fa7209ec74849fd54d65',
  'apps/web/src/stage/AutoFbdOverlay.tsx': 'd72dfac5ef65a5fadad4fe27cb378e039beaadea',
  'apps/web/src/store/useClassroomStore.ts': '4fd6cc3af64a23ca680c89a3ae60fd7134877d4b',
  'scripts/visual-audit.mjs': 'd16be8bfe52288d66dd30804c570b8ebee7d2c45'
};
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const report = {
  source: null,
  productSourceParent: '246096deb5e1aaec71b9d4f9364ed4fcc54d33ad (R471)',
  model: MODEL,
  preset: PRESET,
  host: 'public local Web build only',
  viewport: VIEWPORT,
  status: 'HOLD',
  scope: 'Painted signed acceleration-vector direction only for the ideal classroom Coriolis disk; no scalar edits, radius checks, broad model acceptance, or offline-host claim.',
  productPins: PRODUCT_PINS,
  authoredParameters: { mode: 'coriolis-disk', diskOmegaRadps: 1.2, puckSpeedMps: 0.9 },
  evidence: [],
  blockedRequests: [],
  errors: [],
  screenshots: []
};
const near = (label, actual, expected, tolerance) => {
  assert.ok(Number.isFinite(actual), label + ' is non-finite: ' + actual);
  assert.ok(Math.abs(actual - expected) <= tolerance,
    label + ': expected ' + expected + ', received ' + actual + ' (tol ' + tolerance + ')');
};
const currentSource = () => {
  for (const value of [process.env.GITHUB_SHA, process.env.PHYSFORGE_AUDIT_SOURCE_SHA]) {
    if (value && /^[0-9a-f]{40}$/i.test(value.trim())) return value.trim();
  }
  return execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
};
const checkProductPins = () => {
  for (const [file, expected] of Object.entries(PRODUCT_PINS)) {
    const actual = execFileSync('git', ['rev-parse', 'HEAD:' + file], { encoding: 'utf8' }).trim();
    assert.equal(actual, expected, 'C02 sign witness source pin changed: ' + file);
  }
};
const readFrame = page => page.evaluate(() => {
  const canvas = document.querySelector('[data-testid="simulation-canvas"]');
  if (!canvas) return null;
  let rendered;
  try { rendered = JSON.parse(canvas.dataset.advancedMechanicsRendered || 'null'); }
  catch { return null; }
  if (!rendered) return null;
  return {
    modelId: document.querySelector('[data-testid="app-shell"]')?.getAttribute('data-model-id') || null,
    preset: document.querySelector('[data-testid="preset-select"]')?.value || null,
    canvas: { width: canvas.width, height: canvas.height, rect: canvas.getBoundingClientRect().toJSON() },
    t: rendered.t,
    mode: rendered.mode,
    params: rendered.params,
    q: rendered.q
  };
});
const setUpPaintObserver = async page => {
  await page.addInitScript(() => {
    const wanted = new Set(['#38bdf8', '#f472b6']);
    const contexts = new WeakMap();
    const rows = [];
    const normalized = value => {
      const s = String(value).toLowerCase().replace(/\s/g, '');
      if (s === '#38bdf8' || s === 'rgb(56,189,248)' || s === 'rgba(56,189,248,1)') return '#38bdf8';
      if (s === '#f472b6' || s === 'rgb(244,114,182)' || s === 'rgba(244,114,182,1)') return '#f472b6';
      return null;
    };
    const stateFor = ctx => {
      if (!ctx.canvas || ctx.canvas.getAttribute('data-testid') !== 'simulation-canvas') return null;
      let state = contexts.get(ctx);
      if (!state) {
        state = { points: [], closed: false, shaft: null };
        contexts.set(ctx, state);
      }
      return state;
    };
    const wrap = (name, before, after) => {
      const original = CanvasRenderingContext2D.prototype[name];
      Object.defineProperty(CanvasRenderingContext2D.prototype, name, {
        configurable: true,
        writable: true,
        value: function (...args) {
          const state = stateFor(this);
          if (state && before) before.call(this, state, args);
          const result = Reflect.apply(original, this, args);
          if (state && after) after.call(this, state, args);
          return result;
        }
      });
    };
    wrap('beginPath', function (state) { state.points = []; state.closed = false; }, null);
    wrap('moveTo', function (state, args) { state.points.push({ x: Number(args[0]), y: Number(args[1]) }); }, null);
    wrap('lineTo', function (state, args) { state.points.push({ x: Number(args[0]), y: Number(args[1]) }); }, null);
    wrap('closePath', function (state) { state.closed = true; }, null);
    wrap('stroke', null, function (state) {
      const color = normalized(this.strokeStyle);
      if (wanted.has(color) && state.points.length === 2) {
        state.shaft = {
          color,
          start: state.points[0],
          end: state.points[1],
          lineWidth: Number(this.lineWidth)
        };
      }
    });
    wrap('fill', null, function (state) {
      const color = normalized(this.fillStyle);
      if (!wanted.has(color) || !state.closed || state.points.length !== 3 || !state.shaft || state.shaft.color !== color) return;
      const tip = state.points[0];
      const distance = Math.hypot(state.shaft.end.x - tip.x, state.shaft.end.y - tip.y);
      if (distance > 0.02) return;
      const area = Math.abs((state.points[1].x - tip.x) * (state.points[2].y - tip.y) -
        (state.points[1].y - tip.y) * (state.points[2].x - tip.x)) / 2;
      if (area < 1) return;
      let frame = null;
      try { frame = JSON.parse(this.canvas.dataset.advancedMechanicsRendered || 'null'); } catch {}
      if (frame?.mode !== 'coriolis-disk' || !frame?.q || !frame?.params) return;
      rows.push({
        color,
        start: state.shaft.start,
        end: state.shaft.end,
        triangle: state.points.map(point => ({ ...point })),
        lineWidth: state.shaft.lineWidth,
        area,
        t: frame.t,
        params: {
          mode: frame.params.mode,
          diskOmegaRadps: frame.params.diskOmegaRadps,
          puckSpeedMps: frame.params.puckSpeedMps
        },
        q: { ...frame.q },
        canvas: { width: this.canvas.width, height: this.canvas.height }
      });
      if (rows.length > 512) rows.splice(0, rows.length - 512);
    });
    Object.defineProperty(window, '__pfC02SignedArrowTrace', { configurable: false, value: rows });
  });
};
const colorRGB = color => color === '#38bdf8' ? [56, 189, 248] : [244, 114, 182];
const samplePaintedPixels = (page, arrows) => page.evaluate(({ arrows }) => {
  const canvas = document.querySelector('[data-testid="simulation-canvas"]');
  const ctx = canvas?.getContext('2d');
  if (!canvas || !ctx) throw new Error('Cannot sample actual simulation canvas pixels');
  const rect = canvas.getBoundingClientRect();
  const rgb = color => color === '#38bdf8' ? [56, 189, 248] : [244, 114, 182];
  return arrows.map(arrow => {
    const target = rgb(arrow.color);
    const center = arrow.triangle.reduce((acc, p) => ({ x: acc.x + p.x / 3, y: acc.y + p.y / 3 }), { x: 0, y: 0 });
    const cx = Math.round(center.x * canvas.width / rect.width);
    const cy = Math.round(center.y * canvas.height / rect.height);
    let best = { diff: Infinity, rgba: null, x: null, y: null };
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
      const x = Math.max(0, Math.min(canvas.width - 1, cx + dx));
      const y = Math.max(0, Math.min(canvas.height - 1, cy + dy));
      const rgba = Array.from(ctx.getImageData(x, y, 1, 1).data);
      const diff = Math.abs(rgba[0] - target[0]) + Math.abs(rgba[1] - target[1]) + Math.abs(rgba[2] - target[2]);
      if (rgba[3] > 220 && diff < best.diff) best = { diff, rgba, x, y };
    }
    return { color: arrow.color, center, closestPixel: best };
  });
}, { arrows });

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  report.source = currentSource();
  assert.match(report.source, /^[0-9a-f]{40}$/i, 'missing exact audit source SHA');
  checkProductPins();

  const site = await startDistServer();
  const browser = await launchBrowser();
  const context = await browser.newContext({
    viewport: VIEWPORT,
    locale: 'zh-CN',
    serviceWorkers: 'block',
    offline: false
  });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  page.on('pageerror', error => report.errors.push({ kind: 'pageerror', message: error.message }));
  page.on('request', request => {
    const url = request.url();
    if (/^https?:/i.test(url) && !url.startsWith(site.origin + '/')) {
      report.blockedRequests.push(url);
    }
  });
  await context.route('**/*', async route => {
    const url = route.request().url();
    if (url === 'about:blank' || url.startsWith('data:') || url.startsWith('blob:') ||
        url === site.origin || url.startsWith(site.origin + '/')) {
      await route.continue();
    } else {
      report.blockedRequests.push(url);
      await route.abort();
    }
  });
  await setUpPaintObserver(page);

  const screenshot = async name => {
    const file = name + '.png';
    const bytes = await page.screenshot({ path: path.join(OUT, file), fullPage: true });
    report.screenshots.push({ file, sha256: hash(bytes), bytes: bytes.length });
  };
  const initialPage = site.origin + '/PhysForge/?model=' + MODEL;
  try {
    await page.goto(initialPage, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(model => {
      return document.querySelector('[data-testid="app-shell"]')?.getAttribute('data-model-id') === model &&
        Boolean(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.advancedMechanicsRendered);
    }, MODEL, { timeout: 20000 });

    const select = page.locator('[data-testid="preset-select"]');
    await select.waitFor({ state: 'visible' });
    if (await select.inputValue() !== PRESET) await select.selectOption(PRESET, { force: true });
    await page.waitForFunction(({ model, preset }) => {
      const shell = document.querySelector('[data-testid="app-shell"]');
      const canvas = document.querySelector('[data-testid="simulation-canvas"]');
      let d;
      try { d = JSON.parse(canvas?.dataset.advancedMechanicsRendered || 'null'); } catch { return false; }
      return shell?.getAttribute('data-model-id') === model &&
        document.querySelector('[data-testid="preset-select"]')?.value === preset &&
        d?.mode === 'coriolis-disk' && d?.t === 0 &&
        d?.params?.mode === 'coriolis-disk' && d?.params?.diskOmegaRadps === 1.2 &&
        d?.params?.puckSpeedMps === 0.9;
    }, { model: MODEL, preset: PRESET }, { timeout: 12000 });
    const authored = await readFrame(page);
    assert.equal(authored.modelId, MODEL);
    assert.equal(authored.preset, PRESET);
    assert.equal(authored.t, 0);
    assert.deepEqual({
      mode: authored.params.mode,
      diskOmegaRadps: authored.params.diskOmegaRadps,
      puckSpeedMps: authored.params.puckSpeedMps
    }, report.authoredParameters);

    const fbd = page.getByTestId('btn-auto-fbd');
    const tools = page.getByTestId('btn-tools-menu');
    if(!await fbd.isVisible()) await tools.click();
    await fbd.waitFor({ state: 'visible' });
    const active = async () => fbd.evaluate(button => {
      const style = getComputedStyle(button);
      return style.backgroundColor === 'rgba(244, 63, 94, 0.16)' ||
        style.borderColor === 'rgb(251, 113, 133)';
    });
    if (!await active()) await fbd.click();
    await page.waitForFunction(() => {
      const button = document.querySelector('[data-testid="btn-auto-fbd"]');
      if (!button) return false;
      const style = getComputedStyle(button);
      return style.backgroundColor === 'rgba(244, 63, 94, 0.16)' ||
        style.borderColor === 'rgb(251, 113, 133)';
    });
    report.evidence.push({ gate: 'real Auto-FBD control enabled', buttonText: (await fbd.innerText()).trim() });

    // Only advance the authored case enough to make both signed acceleration vectors nonzero.
    // No native numeric parameter, radius, or magnitude readout is edited or requalified here.
    const play = page.locator('[data-testid="topbar"] [data-testid="btn-play-pause"]');
    await play.waitFor({ state: 'visible' });
    await play.click();
    await page.waitForFunction(() => {
      const canvas = document.querySelector('[data-testid="simulation-canvas"]');
      try {
        const d = JSON.parse(canvas?.dataset.advancedMechanicsRendered || 'null');
        return d?.mode === 'coriolis-disk' && Number.isFinite(d.t) && d.t >= 0.35;
      } catch { return false; }
    }, null, { timeout: 10000 });
    await play.click();

    let previous = null;
    let stable = 0;
    let stopped = null;
    for (let i = 0; i < 24 && stable < 3; i++) {
      await page.waitForTimeout(50);
      const frame = await readFrame(page);
      assert.ok(frame && Number.isFinite(frame.t), 'missing real C02 render after pause');
      if (previous !== null && frame.t === previous) stable++;
      else stable = 0;
      previous = frame.t;
      stopped = frame;
    }
    assert.ok(stable >= 3, 'simulation did not reach a stable paused state before sampling the vector frame');
    assert.ok(stopped.t >= 0.35 && stopped.t < 0.70, 'paused frame outside the robust signed-direction window: ' + stopped.t);
    assert.equal(stopped.mode, 'coriolis-disk');
    assert.equal(stopped.params.diskOmegaRadps, 1.2);
    assert.equal(stopped.params.puckSpeedMps, 0.9);
    assert.equal(await active(), true);
    if(await tools.getAttribute('aria-expanded')==='true') await tools.click();

    const trace = await page.evaluate(() => (window.__pfC02SignedArrowTrace || []).slice(-128));
    const latestByColor = {};
    for (let i = trace.length - 1; i >= 0; i--) {
      const row = trace[i];
      if (!latestByColor[row.color] && row.t >= 0.35 && row.params?.mode === 'coriolis-disk') latestByColor[row.color] = row;
    }
    const pair = Object.values(COLORS).map(def => {
      const row = latestByColor[Object.keys(COLORS).find(color => COLORS[color] === def)];
      assert.ok(row, 'actual painted arrowhead missing for ' + def.name);
      return { ...row, id: def.name, axKey: def.ax, ayKey: def.ay };
    });
    assert.equal(pair.length, 2);
    assert.ok(Math.abs(pair[0].t - pair[1].t) < 1e-12, 'two painted arrows came from different render times');
    assert.deepEqual(pair[0].params, pair[1].params, 'two painted arrows came from different parameter states');
    assert.deepEqual(pair[0].q, pair[1].q, 'two painted arrows came from different physical states');
    assert.ok(Math.abs(pair[0].t - stopped.t) < 1e-12, 'painted vector frame does not match paused UI render');

    const q = pair[0].q;
    const omega = pair[0].params.diskOmegaRadps;
    const independent = {
      axC: 2 * omega * q.vy,
      ayC: -2 * omega * q.vx,
      axF: omega * omega * q.x,
      ayF: omega * omega * q.y
    };
    near('rendered Coriolis x component vs independent equation', q.axC, independent.axC, 1e-10);
    near('rendered Coriolis y component vs independent equation', q.ayC, independent.ayC, 1e-10);
    near('rendered centrifugal x component vs independent equation', q.axF, independent.axF, 1e-10);
    near('rendered centrifugal y component vs independent equation', q.ayF, independent.ayF, 1e-10);
    const maxMagnitude = Math.max(
      Math.hypot(independent.axC, independent.ayC),
      Math.hypot(independent.axF, independent.ayF)
    );
    assert.ok(maxMagnitude > 0, 'no nonzero classroom vector is available');
    const pxPerUnit = 78 / maxMagnitude;
    const thresholds = { axC: 0.15, ayC: 0.15, axF: 0.05, ayF: 0.05 };
    for (const key of Object.keys(thresholds)) {
      assert.ok(Math.abs(independent[key]) > thresholds[key], 'component too close to zero to sign-check: ' + key + '=' + independent[key]);
    }

    const checked = pair.map(row => {
      const spec = COLORS[row.color];
      assert.ok(spec, 'unmapped actual vector paint color: ' + row.color);
      assert.equal(row.id, spec.name);
      const expectedX = independent[spec.ax];
      const expectedY = independent[spec.ay];
      const dx = row.end.x - row.start.x;
      const dy = row.end.y - row.start.y;
      near(row.id + ' painted screen x', dx, expectedX * pxPerUnit, 0.08);
      near(row.id + ' painted screen y (canvas y is inverted)', dy, -expectedY * pxPerUnit, 0.08);
      assert.equal(Math.sign(dx), Math.sign(expectedX), row.id + ' horizontal sign');
      assert.equal(Math.sign(dy), Math.sign(-expectedY), row.id + ' vertical screen sign');
      const tip = row.triangle[0];
      const baseMid = {
        x: (row.triangle[1].x + row.triangle[2].x) / 2,
        y: (row.triangle[1].y + row.triangle[2].y) / 2
      };
      const arrowDot = (tip.x - baseMid.x) * dx + (tip.y - baseMid.y) * dy;
      assert.ok(arrowDot > 0, row.id + ' visible filled arrowhead points opposite its shaft');
      return {
        id: row.id,
        color: row.color,
        t: row.t,
        qComponentX: expectedX,
        qComponentY: expectedY,
        signedCanvasDisplacement: { dx, dy },
        expectedScalePxPerUnit: pxPerUnit,
        expectedCanvasDisplacement: { dx: expectedX * pxPerUnit, dy: -expectedY * pxPerUnit },
        shaft: { start: row.start, end: row.end },
        triangle: row.triangle,
        arrowArea: row.area,
        lineWidth: row.lineWidth
      };
    });
    const pixels = await samplePaintedPixels(page, pair);
    for (const pixel of pixels) {
      assert.ok(pixel.closestPixel.rgba && pixel.closestPixel.diff <= 75,
        pixel.color + ' arrowhead interior has no matching actual canvas pixel: ' + JSON.stringify(pixel.closestPixel));
    }
    report.evidence.push({
      gate: 'actual painted sign and arrowhead concordance',
      time: stopped.t,
      authoredParameters: pair[0].params,
      independentComponentsFromRenderedState: independent,
      maxVectorMagnitude: maxMagnitude,
      observedArrows: checked,
      actualCanvasPixelSamples: pixels,
      canvas: stopped.canvas
    });
    await screenshot('signed-coriolis-and-centrifugal-arrows');
    assert.deepEqual(report.errors, [], 'browser errors occurred');
    assert.deepEqual(report.blockedRequests, [], 'off-origin request attempts occurred');
    report.status = 'PASS_SCOPED_SIGNED_VECTOR_PAINT';
  } catch (error) {
    report.error = String(error?.stack || error);
    report.status = 'HOLD';
    try { await screenshot('hold'); } catch {}
    throw error;
  } finally {
    fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2) + '\n');
    await context.close();
    await browser.close();
    await new Promise(resolve => site.server.close(resolve));
    console.log(JSON.stringify({ status: report.status, source: report.source, preset: PRESET, error: report.error || null }));
  }
}

main().catch(error => {
  console.error(error?.stack || error);
  process.exitCode = 1;
});
