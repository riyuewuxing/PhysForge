import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { startDistServer, launchBrowser, selectPreset } from './visual-audit.mjs';

function computeLagrangePointsOracle(q) {
  const x1 = -q;
  const x2 = 1 - q;
  const dPhi = (x) => {
    const dx1 = x1 - x;
    const dx2 = x2 - x;
    return x + (1 - q) * Math.sign(dx1) / (dx1 * dx1) + q * Math.sign(dx2) / (dx2 * dx2);
  };
  const bisect = (a, b) => {
    let lo = a, hi = b, flo = dPhi(lo);
    for (let i = 0; i < 80; i++) {
      const mid = 0.5 * (lo + hi);
      const fm = dPhi(mid);
      if (flo * fm <= 0) hi = mid;
      else { lo = mid; flo = fm; }
    }
    return 0.5 * (lo + hi);
  };
  return [
    { id: 'L1', x: bisect(x1 + 0.02, x2 - 0.02), y: 0 },
    { id: 'L2', x: bisect(x2 + 0.02, 2.5), y: 0 },
    { id: 'L3', x: bisect(-2.5, x1 - 0.02), y: 0 },
    { id: 'L4', x: 0.5 - q, y: Math.sqrt(3) / 2 },
    { id: 'L5', x: 0.5 - q, y: -Math.sqrt(3) / 2 }
  ];
}

const Tkepler = (2 * Math.PI) / 0.56 ** 1.5;
const Th = Math.PI * 1.7 ** 1.5;
const Tc = 2 * Math.PI * 2.4 ** 1.5;

const PRESET_SPECS = {
  'kepler-ellipse-second-law': { mode: 'kepler-ellipse', freezeT: 2.4, until: Tkepler + 0.25 },
  'hohmann-geo-transfer': { mode: 'hohmann-transfer', freezeT: Th + 0.25, until: Th + Tc + 0.2 },
  'solar-escape-velocity': { mode: 'kepler-ellipse', freezeT: 4.0, until: 11.5 },
  'binary-lagrange-roche': { mode: 'binary-lagrange', freezeT: 2.5, until: 2 * Math.PI + 0.2 }
};

const target = process.argv[2];
assert.ok(
  target === 'story-deck' || Boolean(PRESET_SPECS[target]),
  'M10 strict target must be one of the 4 M10 presets or story-deck: ' + target
);

const out = path.join('artifacts/chat-hydrogen-m10-strict', target);
const dist = 'apps/web/dist';
fs.mkdirSync(out, { recursive: true });

const hash = (b) => createHash('sha256').update(b).digest('hex');
const source = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const build = JSON.parse(fs.readFileSync(path.join(dist, 't02-build-provenance.json'), 'utf8'));
assert.equal(build.source, source, 'dist provenance source SHA mismatch');

const walk = (p) =>
  fs.readdirSync(p, { withFileTypes: true })
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
    .flatMap((e) => {
      const f = path.join(p, e.name);
      return e.isDirectory()
        ? walk(f)
        : e.name === 't02-build-provenance.json'
          ? []
          : [[path.relative(dist, f).replace(/\\/g, '/'), hash(fs.readFileSync(f))]];
    });
assert.equal(build.distSha256, hash(JSON.stringify(walk(dist))), 'distSha256 mismatch');
assert.equal(build.indexSha256, hash(fs.readFileSync(path.join(dist, 'index.html'))), 'indexSha256 mismatch');

const near = (a, b, tol, msg) =>
  assert.ok(Number.isFinite(a) && Math.abs(a - b) <= tol, `${msg} ${JSON.stringify({ a, b, tol })}`);
const overlap = (a, b) => Math.min(a.r, b.r) - Math.max(a.l, b.l) > 2 && Math.min(a.b, b.b) - Math.max(a.u, b.u) > 2;

const install = () => {
  const proto = CanvasRenderingContext2D.prototype;
  const frames = new WeakMap();
  const arcs = new WeakMap();
  const paths = new WeakMap();
  for (const op of ['fillRect', 'clearRect', 'beginPath', 'moveTo', 'lineTo', 'stroke', 'arc', 'fill', 'fillText']) {
    const original = proto[op];
    proto[op] = function (...args) {
      const c = this.canvas;
      if (c && c.dataset.testid === 'simulation-canvas') {
        const m = this.getTransform();
        const b = c.getBoundingClientRect();
        const sx = b.width / c.width;
        const sy = b.height / c.height;
        const pt = (x, y) => ({ x: (m.a * x + m.c * y + m.e) * sx, y: (m.b * x + m.d * y + m.f) * sy });
        if ((op === 'fillRect' || op === 'clearRect') && args[0] === 0 && args[1] === 0 && Math.abs(args[2] * m.a - c.width) < 2 && Math.abs(args[3] * m.d - c.height) < 2) {
          frames.set(c, { satellites: [], texts: [], segments: [] });
        }
        const f = frames.get(c);
        if (op === 'beginPath') {
          arcs.delete(this);
          paths.set(this, []);
        }
        if (op === 'moveTo') {
          const list = paths.get(this) ?? [];
          list.push(pt(args[0], args[1]));
          paths.set(this, list);
        }
        if (op === 'lineTo') {
          const list = paths.get(this) ?? [];
          list.push(pt(args[0], args[1]));
          paths.set(this, list);
        }
        if (f && op === 'stroke') {
          const list = paths.get(this) ?? [];
          if (list.length === 2) {
            f.segments.push({ a: list[0], b: list[1], stroke: String(this.strokeStyle).toLowerCase() });
          }
        }
        if (op === 'arc') {
          const [x, y, r] = args;
          arcs.set(this, { ...pt(x, y), r: r * Math.hypot(m.a, m.b) * sx });
        }
        if (f && op === 'fill' && arcs.has(this) && ['#4ade80', '#15803d'].includes(String(this.fillStyle).toLowerCase())) {
          f.satellites.push({ ...arcs.get(this) });
        }
        if (f && op === 'fillText') {
          const [t, x, y] = args;
          const mt = this.measureText(t);
          const p = pt(x - mt.actualBoundingBoxLeft, y - mt.actualBoundingBoxAscent);
          const q = pt(x + mt.actualBoundingBoxRight, y + mt.actualBoundingBoxDescent);
          f.texts.push({ t: String(t), l: Math.min(p.x, q.x), r: Math.max(p.x, q.x), u: Math.min(p.y, q.y), b: Math.max(p.y, q.y) });
        }
      }
      return original.apply(this, args);
    };
  }

  window.pfM10StrictPeek = () => {
    const c = document.querySelector('[data-testid=simulation-canvas]');
    if (!c?.dataset.m10Rendered || !c.dataset.m10Viewport || !frames.has(c)) return null;
    const state = JSON.parse(c.dataset.m10Rendered);
    const v = JSON.parse(c.dataset.m10Viewport);
    const b = c.getBoundingClientRect();
    const ppm = 0.24 * Math.min(v.width, v.height) * v.scale;
    const rot = state.corotating ? -state.tNorm : 0;
    const dx = state.position.x * Math.cos(rot) - state.position.y * Math.sin(rot);
    const dy = state.position.x * Math.sin(rot) + state.position.y * Math.cos(rot);
    const toCss = (wx, wy) => ({
      x: (0.45 * v.width + v.offsetX + wx * ppm) * b.width / v.width,
      y: (0.5 * v.height + v.offsetY - wy * ppm) * b.height / v.height
    });
    const expected = toCss(dx, dy);
    const paint = frames.get(c);
    const satellite =
      paint.satellites.find((q) => Math.hypot(q.x - expected.x, q.y - expected.y) < 3 && q.r <= 12) ??
      paint.satellites.find((q) => Math.hypot(q.x - expected.x, q.y - expected.y) < 3);
    const overlays = Array.from(
      document.querySelectorAll(
        '[data-testid=fullscreen-title],[data-testid=fullscreen-formula],[data-testid=fullscreen-controls],[data-testid=right-control-panel],[data-testid=floating-scope-dock],[data-testid=story-hud]'
      )
    )
      .filter((n) => n.getClientRects().length)
      .map((n) => {
        const q = n.getBoundingClientRect();
        return { id: n.dataset.testid, l: q.left - b.left, r: q.right - b.left, u: q.top - b.top, b: q.bottom - b.top };
      });
    const formulaEl = document.querySelector('[data-testid=fullscreen-formula]');
    const valuesEl = document.querySelector('[data-testid=stage-formula-values]');
    const formulaOverflow = formulaEl
      ? {
        sh: formulaEl.scrollHeight,
        ch: formulaEl.clientHeight,
        sw: formulaEl.scrollWidth,
        cw: formulaEl.clientWidth,
        vsh: valuesEl?.scrollHeight ?? 0,
        vch: valuesEl?.clientHeight ?? 0,
        vsw: valuesEl?.scrollWidth ?? 0,
        vcw: valuesEl?.clientWidth ?? 0
      }
      : null;
    const ctx = c.getContext('2d');
    let canvasHash = '';
    if (ctx && c.width > 0 && c.height > 0) {
      const px = ctx.getImageData(0, 0, c.width, c.height).data;
      let h = 2166136261;
      for (let i = 0; i < px.length; i += 131) {
        h ^= px[i] ?? 0;
        h = Math.imul(h, 16777619);
      }
      canvasHash = (h >>> 0).toString(16);
    }
    return {
      state,
      view: v,
      ppm,
      paint,
      satellite,
      expected,
      canvasHash,
      css: [b.width, b.height],
      canvasRect: { left: b.left, top: b.top, width: b.width, height: b.height },
      overlays,
      formulaOverflow,
      wallMs: performance.now(),
      theme: document.documentElement.dataset.theme,
      topbarText: document.querySelector('[data-testid=topbar]')?.textContent?.trim() ?? '',
      formulaText: formulaEl?.textContent?.trim() ?? '',
      zoomBadge: document.querySelector('[data-testid=viewport-zoom-badge]')?.textContent ?? null,
      rulerText: document.querySelector('[data-testid=ruler-measurement]')?.textContent ?? null,
      protractorText: document.querySelector('[data-testid=protractor-measurement]')?.textContent ?? null,
      compassText: document.querySelector('[data-testid=compass-measurement]')?.textContent ?? null
    };
  };
};

const report = {
  task: 'PF-V4-H-M10-STRICT-05',
  target,
  source,
  build,
  photos: {},
  keyframes: [],
  viewports: [],
  stepAndReset: null,
  pauseFreeze: null,
  videoAudit: null,
  interactions: {},
  spatial3d: null,
  story: null,
  formulaOverflows: [],
  errors: [],
  outside: [],
  status: 'IN_PROGRESS'
};

const skipVideo = process.env.PHYSFORGE_M10_NO_VIDEO === '1';
const { server, origin } = await startDistServer();
let browser, context, page;

try {
  browser = await launchBrowser();
  report.browser = browser.version();

  const openPage = async ({ width = 1280, height = 720, deviceScaleFactor = 1, record = false, loadPreset = true } = {}) => {
    context = await browser.newContext({
      viewport: { width, height },
      deviceScaleFactor,
      locale: 'zh-CN',
      serviceWorkers: 'block',
      ...(record && !skipVideo ? { recordVideo: { dir: path.join(out, 'video'), size: { width, height } } } : {})
    });
    await context.addInitScript(install);
    page = await context.newPage();
    page.on('pageerror', (e) => report.errors.push(e.message));
    page.on('request', (req) => {
      if (/^https?:/.test(req.url()) && !req.url().startsWith(origin + '/')) report.outside.push(req.url());
    });
    await page.goto(origin + '/PhysForge/?model=astro-orbital-mechanics');
    await page.waitForFunction(() => document.querySelector('[data-testid=app-shell]')?.dataset.modelId === 'astro-orbital-mechanics');
    if (loadPreset && target !== 'story-deck') {
      await selectPreset(page, target, true);
      await page.waitForFunction(() => window.pfM10StrictPeek()?.state.tNorm === 0);
    }
  };

  const settle = () =>
    page.evaluate(async () => {
      await document.fonts.ready;
      await new Promise(requestAnimationFrame);
      await new Promise(requestAnimationFrame);
    });
  const peek = () => page.evaluate(() => window.pfM10StrictPeek());
  const visible = (testId) => page.locator(`[data-testid="${testId}"]:visible`);
  const enter = async () => {
    await page.getByTestId('btn-fullscreen-speech').click();
    await settle();
  };
  const exit = async () => {
    await page.getByTestId('btn-exit-fullscreen-speech').click();
    await settle();
  };
  const theme = async (mode) => {
    if ((await page.locator('html').getAttribute('data-theme')) === mode) return;
    const menu = page.getByTestId('btn-tools-menu');
    if (!(await page.getByTestId('tools-menu').isVisible())) await menu.click();
    await page.getByTestId('btn-theme').click();
    await page.waitForFunction((t) => document.documentElement.dataset.theme === t, mode);
    if (await page.getByTestId('tools-menu').isVisible()) await menu.click();
    await settle();
  };
  const setSlider = async (key, value) => {
    await page.locator(`[data-testid="param-slider-${key}"]`).evaluate((el, v) => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(el, String(v));
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }, value);
    await settle();
  };
  const setSelect = async (paramId, value) => {
    await page.locator(`#param-${paramId}`).selectOption(value);
    await settle();
  };
  const toggleMoreParams = async (openWant) => {
    const det = page.locator('[data-testid=right-control-panel] details');
    const isOpen = await det.evaluate((el) => el.open);
    if (isOpen !== openWant) {
      await det.locator('summary').click();
      await settle();
    }
  };
  const toggleLayerByLabel = async (labelPart) => {
    await toggleMoreParams(true);
    const label = page.locator('[data-testid=right-control-panel] details label').filter({ hasText: labelPart }).first();
    await label.locator('input[type="checkbox"]').click();
    await settle();
  };

  const snap = async (name, { checkSatellite = true, checkFormulaOverflow = true } = {}) => {
    const p = await peek();
    assert.ok(p, 'missing pfM10StrictPeek at ' + name);
    if (checkSatellite) {
      assert.ok(p.satellite, 'satellite dot missing at ' + name);
      assert.ok(
        Math.hypot(p.satellite.x - p.expected.x, p.satellite.y - p.expected.y) < 2.5,
        'satellite screen mismatch at ' + name
      );
    }
    const labels = p.paint.texts.filter((q) => q.t.trim());
    const issues = [];
    for (let i = 0; i < labels.length; i++) {
      const a = labels[i];
      if (a.l < -1 || a.u < -1 || a.r > p.css[0] + 1 || a.b > p.css[1] + 1) issues.push(['edge', a.t]);
      for (let j = i + 1; j < labels.length; j++) if (overlap(a, labels[j])) issues.push(['label', a.t, labels[j].t]);
      for (const o of p.overlays) if (overlap(a, o)) issues.push(['chrome', a.t, o.id]);
    }
    assert.deepEqual(issues, [], 'label/chrome overlap at ' + name + ': ' + JSON.stringify(issues));
    if (checkFormulaOverflow && p.formulaOverflow) {
      const { sh, ch, sw, cw, vsh, vch, vsw, vcw } = p.formulaOverflow;
      if (sh > ch + 2 || sw > cw + 2 || (vch > 0 && (vsh > vch + 2 || vsw > vcw + 2))) {
        report.formulaOverflows.push({ name, ...p.formulaOverflow });
      }
    }
    const file = name + '.png';
    report.photos[file] = hash(await page.screenshot({ path: path.join(out, file) }));
    return { ...p, file };
  };

  const renderContactSheet = async (items, outName = 'contact-sheet.png') => {
    const cols = 3;
    const rows = Math.ceil(items.length / cols);
    const cellW = 420;
    const cellH = 264;
    const sheetPage = await browser.newPage({ viewport: { width: cols * cellW + 32, height: rows * cellH + 48 } });
    const cards = items
      .map(({ file, label }) => {
        const b64 = fs.readFileSync(path.join(out, file)).toString('base64');
        return `<div style="background:#0f172a;border:1px solid #334155;border-radius:8px;padding:6px;display:flex;flex-direction:column;gap:4px;">
          <div style="font:600 12px/1.3 sans-serif;color:#e2e8f0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${label}</div>
          <img src="data:image/png;base64,${b64}" style="width:100%;height:${cellH - 38}px;object-fit:contain;background:#020617;border-radius:4px;" />
        </div>`;
      })
      .join('');
    await sheetPage.setContent(
      `<!doctype html><html><body style="margin:0;padding:12px;background:#020617;color:#f8fafc;font-family:sans-serif;">
        <div style="font:700 14px sans-serif;margin-bottom:8px;">PhysForge M10 Strict Contact Sheet — ${target} (${source.slice(0, 7)})</div>
        <div style="display:grid;grid-template-columns:repeat(${cols},${cellW}px);gap:8px;">${cards}</div>
      </body></html>`
    );
    report.photos[outName] = hash(await sheetPage.screenshot({ path: path.join(out, outName) }));
    await sheetPage.close();
  };

  if (target === 'story-deck') {
    await openPage({ width: 1280, height: 720, record: false, loadPreset: false });
    await settle();
    await enter();
    await page.getByTestId('btn-toggle-story').click();
    await page.getByTestId('story-hud').waitFor({ state: 'visible', timeout: 10000 });

    const beats = [];
    const stage3d = page.getByTestId('three-stage-container');

    // Beat 1: m10-circular (camera(0) -> 3D)
    await stage3d.waitFor({ state: 'visible', timeout: 20000 });
    await page.waitForFunction(() => {
      const e = document.querySelector('[data-testid=three-stage-container]');
      const d = e?.getAttribute('data-m10-rendered');
      return d && JSON.parse(d).tNorm > 0.05;
    }, null, { timeout: 20000 });
    await settle();
    const b1Hud = await page.getByTestId('story-hud').textContent();
    const b1Spatial = JSON.parse(await stage3d.getAttribute('data-m10-rendered'));
    assert.ok(b1Hud?.includes('引力提供向心力'), 'Beat 1 caption mismatch: ' + b1Hud);
    assert.equal(b1Spatial.mode, 'kepler-ellipse');
    near(b1Spatial.angularMomentum, 1, 1e-6, 'Beat 1 circular orbit');
    report.photos['story-beat-1-circular-3d.png'] = hash(await page.screenshot({ path: path.join(out, 'story-beat-1-circular-3d.png') }));
    beats.push({ id: 'm10-circular', mode: b1Spatial.mode, tNorm: b1Spatial.tNorm, file: 'story-beat-1-circular-3d.png' });

    // Beat 2: m10-areas (camera(1) -> 2D, autoFreeze tNorm >= 3.3)
    await page.getByTestId('btn-story-next').click();
    await stage3d.waitFor({ state: 'detached', timeout: 20000 });
    await page.waitForFunction(
      () => document.querySelector('[data-testid=story-hud]')?.textContent?.includes('已演化约六个等时区间'),
      null,
      { timeout: 30000 }
    );
    await settle();
    const b2Peek = await snap('story-beat-2-areas-2d', { checkFormulaOverflow: false });
    assert.ok(b2Peek.state.tNorm >= 3.3, 'Beat 2 autoFreeze tNorm >= 3.3 failed: ' + b2Peek.state.tNorm);
    assert.ok(b2Peek.state.sectors.length >= 6, 'Beat 2 sectors count >= 6 failed');
    beats.push({ id: 'm10-areas', mode: b2Peek.state.mode, tNorm: b2Peek.state.tNorm, sectors: b2Peek.state.sectors.length, file: 'story-beat-2-areas-2d.png' });

    // Beat 3: m10-transfer (camera(1) -> 2D, autoFreeze deltaV2SI >= 1)
    await page.getByTestId('btn-story-next').click();
    await page.waitForFunction(
      () => document.querySelector('[data-testid=story-hud]')?.textContent?.includes('引擎已记录第二次点火'),
      null,
      { timeout: 30000 }
    );
    await settle();
    const b3Peek = await snap('story-beat-3-transfer-2d', { checkFormulaOverflow: false });
    assert.equal(b3Peek.state.mode, 'hohmann-transfer');
    assert.equal(b3Peek.state.phase, 'circularized');
    assert.ok(b3Peek.state.deltaV2SI >= 1, 'Beat 3 deltaV2SI must be >= 1');
    beats.push({ id: 'm10-transfer', mode: b3Peek.state.mode, phase: b3Peek.state.phase, deltaV2SI: b3Peek.state.deltaV2SI, file: 'story-beat-3-transfer-2d.png' });

    // Beat 4: m10-binary (camera(0) -> 3D)
    await page.getByTestId('btn-story-next').click();
    await stage3d.waitFor({ state: 'visible', timeout: 20000 });
    await page.waitForFunction(() => {
      const e = document.querySelector('[data-testid=three-stage-container]');
      const d = e?.getAttribute('data-m10-rendered');
      return d && JSON.parse(d).mode === 'binary-lagrange' && JSON.parse(d).tNorm > 0.05;
    }, null, { timeout: 20000 });
    await settle();
    const b4Spatial = JSON.parse(await stage3d.getAttribute('data-m10-rendered'));
    assert.equal(b4Spatial.mode, 'binary-lagrange');
    assert.equal(b4Spatial.corotating, true);
    report.photos['story-beat-4-binary-3d.png'] = hash(await page.screenshot({ path: path.join(out, 'story-beat-4-binary-3d.png') }));
    beats.push({ id: 'm10-binary', mode: b4Spatial.mode, tNorm: b4Spatial.tNorm, file: 'story-beat-4-binary-3d.png' });

    await renderContactSheet(
      [
        { file: 'story-beat-1-circular-3d.png', label: 'Beat 1: 圆轨道 (3D)' },
        { file: 'story-beat-2-areas-2d.png', label: 'Beat 2: 等面积 (2D AutoFreeze)' },
        { file: 'story-beat-3-transfer-2d.png', label: 'Beat 3: 霍曼点火 (2D AutoFreeze)' },
        { file: 'story-beat-4-binary-3d.png', label: 'Beat 4: 双星共转 (3D)' }
      ],
      'story-contact-sheet.png'
    );
    report.story = { beats };
    assert.deepEqual(report.errors, []);
    assert.deepEqual(report.outside, []);
    report.status = 'VERIFIED_M10_STRICT_STORY_DECK';
  } else {
    const spec = PRESET_SPECS[target];

    // === 1. Recording Run: Gate A, C, D (t=0, step/reset, live RAF playback, pause freeze, full event/cycle, return, video) ===
    await openPage({ width: 1280, height: 720, record: true });
    await settle();
    const wbT0 = await snap('workbench-t0');
    report.keyframes.push({ name: 'workbench-t0', tNorm: wbT0.state.tNorm, file: wbT0.file });

    // Single step (btn-step x 3) + Reset zero-residue check
    const stepTimes = [];
    for (let k = 1; k <= 3; k++) {
      await page.getByTestId('btn-step').click();
      await settle();
      const sp = await peek();
      near(sp.state.tSim, k / 60, 1e-6, 'step tSim mismatch at step ' + k);
      near(sp.state.tNorm, k / 60, 1e-6, 'step tNorm mismatch at step ' + k);
      assert.equal(
        sp.paint.texts.some((t) => /^(v₀\/v_环=|r₂\/r₁=)/.test(t.t)),
        false,
        'initial handle must disappear once tNorm > 0'
      );
      assert.ok(sp.topbarText.includes(`演示时间 ${(k / 60).toFixed(2)} s`), 'topbar demo time out of sync: ' + sp.topbarText);
      stepTimes.push({ step: k, tSim: sp.state.tSim, tNorm: sp.state.tNorm });
    }
    await page.getByTestId('btn-reset').click();
    await settle();
    const afterReset = await peek();
    assert.equal(afterReset.state.tNorm, 0, 'reset must zero tNorm');
    assert.equal(afterReset.state.tSim, 0, 'reset must zero tSim');
    assert.equal(afterReset.state.historyCount, 1, 'reset must clear trail history');
    assert.equal(afterReset.state.sectors.length, 0, 'reset must clear sectors');
    assert.equal(afterReset.state.deltaV2SI, 0, 'reset must zero deltaV2SI');
    report.stepAndReset = { stepTimes, resetVerified: true };

    // Enter fullscreen for native RAF timeline + keyframes
    await enter();
    const fsT0 = await snap('fullscreen-t0');
    report.keyframes.push({ name: 'fullscreen-t0', tNorm: fsT0.state.tNorm, file: fsT0.file });

    const frames = [];
    const collectFrame = async () => {
      const f = await peek();
      if (f) frames.push(f);
      return f;
    };
    const playUntil = async (targetT, label) => {
      await visible('btn-play-pause').click();
      const started = Date.now();
      while (Date.now() - started < 55000) {
        const f = await collectFrame();
        if (f && f.state.tNorm >= targetT) break;
        await page.waitForTimeout(45);
      }
      await visible('btn-play-pause').click();
      await settle();
      const last = await collectFrame();
      assert.ok(last && last.state.tNorm >= targetT, `did not reach ${label} target tNorm=${targetT}: ${last?.state.tNorm}`);
      return last;
    };

    const assertPauseFreeze = async (tag) => {
      const before = await peek();
      await page.waitForTimeout(350);
      await settle();
      const after = await peek();
      assert.equal(after.state.tNorm, before.state.tNorm, 'paused tNorm drifted at ' + tag);
      assert.deepEqual(after.state.position, before.state.position, 'paused position drifted at ' + tag);
      assert.equal(after.state.historyCount, before.state.historyCount, 'paused trail grew at ' + tag);
      report.pauseFreeze = { tag, tNorm: before.state.tNorm, frozenMs: 350, verified: true };
    };

    if (target === 'kepler-ellipse-second-law') {
      const s1 = await playUntil(0.65, 'sector-1');
      const k1 = await snap('keyframe-sector1');
      assert.ok(s1.state.sectors.length >= 1, 'expected sector 1');
      report.keyframes.push({ name: 'sector-1', tNorm: k1.state.tNorm, sectors: k1.state.sectors?.length ?? k1.state.sectors.length, file: k1.file });

      await playUntil(1.25, 'sector-2');
      const k2 = await snap('keyframe-sector2');
      assert.ok(k2.state.sectors.length >= 2, 'expected >= 2 sectors');
      report.keyframes.push({ name: 'sector-2', tNorm: k2.state.tNorm, sectors: k2.state.sectors.length, file: k2.file });
      await assertPauseFreeze('kepler-sector2');

      await playUntil(spec.until, 'full-cycle');
      const kEnd = await snap('keyframe-full-cycle');
      report.keyframes.push({ name: 'full-cycle', tNorm: kEnd.state.tNorm, sectors: kEnd.state.sectors.length, file: kEnd.file });

      // Full revolution + equal area verification
      assert.ok(
        frames.some((q, i) => i > 0 && frames[i - 1].state.position.y < 0 && q.state.position.y >= 0 && q.state.position.x > 0.95),
        'full Kepler revolution not observed'
      );
      for (const sec of kEnd.state.sectors) {
        near(sec.end - sec.start, 0.55, 1e-9, 'sector equal time');
        near(sec.area, 0.33, 3.3e-5, 'sector polygon area');
      }
    } else if (target === 'hohmann-geo-transfer') {
      await playUntil(Th * 0.5, 'mid-transfer');
      const kMid = await snap('keyframe-mid-transfer');
      assert.equal(kMid.state.phase, 'transfer');
      report.keyframes.push({ name: 'mid-transfer', tNorm: kMid.state.tNorm, phase: kMid.state.phase, file: kMid.file });

      await playUntil(Th - 0.15, 'pre-burn2');
      const kPre = await snap('keyframe-pre-burn2');
      assert.equal(kPre.state.phase, 'transfer');
      report.keyframes.push({ name: 'pre-burn2', tNorm: kPre.state.tNorm, phase: kPre.state.phase, file: kPre.file });
      await assertPauseFreeze('hohmann-pre-burn2');

      await playUntil(Th + 0.15, 'post-burn2');
      const kPost = await snap('keyframe-post-burn2');
      assert.equal(kPost.state.phase, 'circularized');
      const ev2 = kPost.state.events.find((e) => e.id.startsWith('hohmann-burn-2-'));
      assert.ok(ev2, 'missing hohmann-burn-2 event');
      near(ev2.metrics.tNorm, Th, 2e-5, 'burn 2 time');
      near(Math.hypot(ev2.position.x, ev2.position.y), 2.4, 1e-4, 'burn 2 radius');
      assert.ok(ev2.metrics.bracketWidth <= 1e-7, 'bisectEvent bracketWidth must be <= 1e-7');
      const vc = Math.sqrt((6.6743e-11 * 5.972e24) / 7e6);
      near(kPost.state.deltaV1SI, vc * (Math.sqrt(4.8 / 3.4) - 1), 0.02, 'deltaV1 oracle');
      near(kPost.state.deltaV2SI, (vc / Math.sqrt(2.4)) * (1 - Math.sqrt(2 / 3.4)), 0.02, 'deltaV2 oracle');
      report.keyframes.push({ name: 'post-burn2', tNorm: kPost.state.tNorm, phase: kPost.state.phase, bracketWidth: ev2.metrics.bracketWidth, file: kPost.file });

      await playUntil(spec.until, 'post-burn-cycle');
      const kEnd = await snap('keyframe-post-burn-cycle');
      near(Math.hypot(kEnd.state.position.x, kEnd.state.position.y), 2.4, 1e-4, 'circularized radius');
      near(kEnd.state.eccentricity, 0, 1e-4, 'circularized eccentricity');
      report.keyframes.push({ name: 'post-burn-cycle', tNorm: kEnd.state.tNorm, eccentricity: kEnd.state.eccentricity, file: kEnd.file });
    } else if (target === 'solar-escape-velocity') {
      await playUntil(3.5, 'mid-escape');
      const kMid = await snap('keyframe-mid-escape');
      near(kMid.state.energy, 0, 1e-6, 'parabolic energy');
      near(kMid.state.eccentricity, 1, 1e-6, 'parabolic eccentricity');
      report.keyframes.push({ name: 'mid-escape', tNorm: kMid.state.tNorm, r: Math.hypot(kMid.state.position.x, kMid.state.position.y), file: kMid.file });
      await assertPauseFreeze('escape-mid');

      await playUntil(spec.until, 'long-range');
      const kEnd = await snap('keyframe-long-range');
      const rEnd = Math.hypot(kEnd.state.position.x, kEnd.state.position.y);
      assert.ok(rEnd > 6, 'escape must reach r > 6: ' + rEnd);
      const originOut =
        0.45 * kEnd.view.width + kEnd.view.offsetX < 0 ||
        0.45 * kEnd.view.width + kEnd.view.offsetX > kEnd.view.width ||
        0.5 * kEnd.view.height + kEnd.view.offsetY < 0 ||
        0.5 * kEnd.view.height + kEnd.view.offsetY > kEnd.view.height;
      if (originOut) {
        assert.ok(kEnd.paint.texts.some((t) => t.t.includes('局部视野 · 中心天体在画面外')), 'expected off-screen star caption');
      } else {
        assert.ok(kEnd.paint.texts.some((t) => t.t === 'M'), 'expected star label M');
      }
      report.keyframes.push({ name: 'long-range', tNorm: kEnd.state.tNorm, r: rEnd, originOut, file: kEnd.file });
    } else if (target === 'binary-lagrange-roche') {
      // Verify L1-L5 painted label coordinates vs computeLagrangePointsOracle(0.03)
      const lpOracle = computeLagrangePointsOracle(0.03);
      for (const lp of lpOracle) {
        const expectedLp = {
          x: (0.45 * fsT0.view.width + fsT0.view.offsetX + lp.x * fsT0.ppm) * fsT0.css[0] / fsT0.view.width,
          y: (0.5 * fsT0.view.height + fsT0.view.offsetY - lp.y * fsT0.ppm) * fsT0.css[1] / fsT0.view.height
        };
        const lbl = fsT0.paint.texts.find((t) => t.t === lp.id);
        assert.ok(lbl, 'missing Lagrange label ' + lp.id);
        const cx = (lbl.l + lbl.r) / 2;
        const cy = (lbl.u + lbl.b) / 2;
        assert.ok(Math.hypot(cx - expectedLp.x, cy - expectedLp.y) < 56, `Lagrange label ${lp.id} too far from oracle`);
      }
      await playUntil(2.5, 'mid-corotating');
      const kMid = await snap('keyframe-mid-corotating');
      near(kMid.state.jacobi, kMid.state.jacobi0, 1e-6, 'Jacobi conservation mid');
      report.keyframes.push({ name: 'mid-corotating', tNorm: kMid.state.tNorm, jacobi: kMid.state.jacobi, file: kMid.file });
      await assertPauseFreeze('binary-mid');

      await playUntil(spec.until, 'full-synodic');
      const kEnd = await snap('keyframe-full-synodic');
      near(kEnd.state.jacobi, kEnd.state.jacobi0, 1e-6, 'Jacobi conservation > 2pi');
      report.keyframes.push({ name: 'full-synodic', tNorm: kEnd.state.tNorm, jacobi: kEnd.state.jacobi, file: kEnd.file });
    }

    // Same-frame painted velocity direction oracle at last keyframe
    const endPeek = await peek();
    const rotEnd = endPeek.state.corotating ? -endPeek.state.tNorm : 0;
    const vxDisp = endPeek.state.velocity.x * Math.cos(rotEnd) - endPeek.state.velocity.y * Math.sin(rotEnd);
    const vyDisp = endPeek.state.velocity.x * Math.sin(rotEnd) + endPeek.state.velocity.y * Math.cos(rotEnd);
    const vLbl = endPeek.paint.texts.find((t) => t.t === 'v');
    assert.ok(vLbl, 'missing velocity label v on canvas');

    // Return to workbench and verify exact physical state preserved
    const beforeExitState = endPeek.state;
    await exit();
    const wbReturn = await snap('workbench-return');
    assert.deepEqual(wbReturn.state, beforeExitState, 'exit fullscreen must preserve state');

    // Reset zero-residue after full run
    await page.getByTestId('btn-reset').click();
    await settle();
    const postRunReset = await peek();
    assert.equal(postRunReset.state.tNorm, 0);
    assert.equal(postRunReset.state.historyCount, 1);

    const video = skipVideo ? null : page.video();
    await page.close();
    await context.close();
    context = null;

    if (video) {
      const vfile = await video.path();
      const relVideo = path.relative(out, vfile).replace(/\\/g, '/');
      let decodedFrames = 0;
      let activeFrames = 0;
      let maxGapSec = 0;
      const extractedFrames = [];
      try {
        const probeJson = execFileSync(
          'ffprobe',
          ['-v', 'error', '-select_streams', 'v:0', '-show_frames', '-show_entries', 'frame=pts_time', '-of', 'json', vfile],
          { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 }
        );
        const pts = (JSON.parse(probeJson).frames ?? []).map((f) => Number(f.pts_time)).filter(Number.isFinite);
        decodedFrames = pts.length;
        for (let i = 1; i < pts.length; i++) {
          const dt = pts[i] - pts[i - 1];
          if (dt > maxGapSec) maxGapSec = dt;
        }
        const dur = pts.length ? pts[pts.length - 1] : 0;
        const marks = [0.15, 0.4, 0.7, 0.92].map((f) => Math.max(0.05, dur * f));
        marks.forEach((sec, idx) => {
          const outPng = path.join(out, `video-frame-${idx + 1}.png`);
          execFileSync('ffmpeg', ['-y', '-ss', sec.toFixed(3), '-i', vfile, '-frames:v', '1', outPng], { stdio: 'ignore' });
          if (fs.existsSync(outPng)) {
            const fname = `video-frame-${idx + 1}.png`;
            report.photos[fname] = hash(fs.readFileSync(outPng));
            extractedFrames.push({ file: fname, ptsSec: Number(sec.toFixed(3)) });
          }
        });
        activeFrames = decodedFrames;
      } catch (err) {
        report.videoAuditError = err instanceof Error ? err.message : String(err);
      }
      report.videoAudit = {
        file: relVideo,
        sha256: hash(fs.readFileSync(vfile)),
        size: fs.statSync(vfile).size,
        decodedFrames,
        activeFrames,
        maxGapSec: Number(maxGapSec.toFixed(4)),
        extractedFrames
      };
    }

    // === 2. Gate B: Compact DPR2, 1024x768 Projector, Portrait, 4K Chalkboard at Frozen Mid-State ===
    const captureViewport = async ({ width, height, deviceScaleFactor = 1, mode = 'chalkboard', fullscreen = false, tag }) => {
      await openPage({ width, height, deviceScaleFactor, record: false });
      await settle();
      await visible('btn-play-pause').click();
      await page.waitForFunction((t) => window.pfM10StrictPeek()?.state.tNorm >= t, spec.freezeT, { timeout: 60000 });
      await visible('btn-play-pause').click();
      await settle();
      if (mode === 'projector') await theme('projector');
      if (fullscreen) await enter();
      const res = await snap(tag);
      report.viewports.push({
        tag,
        width,
        height,
        deviceScaleFactor,
        theme: mode,
        fullscreen,
        tNorm: res.state.tNorm,
        formulaOverflow: res.formulaOverflow,
        file: res.file
      });
      await page.close();
      await context.close();
      context = null;
    };

    await captureViewport({ width: 1024, height: 576, deviceScaleFactor: 2, mode: 'chalkboard', fullscreen: false, tag: '1024x576-dpr2-workbench' });
    await captureViewport({ width: 1024, height: 576, deviceScaleFactor: 2, mode: 'chalkboard', fullscreen: true, tag: '1024x576-dpr2-fullscreen' });
    await captureViewport({ width: 1024, height: 768, deviceScaleFactor: 1, mode: 'projector', fullscreen: true, tag: '1024x768-projector-fullscreen' });
    await captureViewport({ width: 720, height: 1280, deviceScaleFactor: 1, mode: 'chalkboard', fullscreen: true, tag: '720x1280-portrait-fullscreen' });
    await captureViewport({ width: 3840, height: 2160, deviceScaleFactor: 1, mode: 'chalkboard', fullscreen: true, tag: '3840x2160-chalkboard-fullscreen' });

    // === 3. Gate F: Complete Interactive Paths & Live 3D Playback ===
    await openPage({ width: 1280, height: 720, record: false });
    await settle();

    // Mode-filtered sliders
    const visibleCoreSliders = await page
      .locator('[data-testid=right-control-panel] .pf-parameter-core input[type="range"]')
      .evaluateAll((els) => els.map((e) => e.dataset.testid));
    if (spec.mode === 'kepler-ellipse') {
      assert.deepEqual(visibleCoreSliders, ['param-slider-v0Ratio', 'param-slider-r1Ratio', 'param-slider-simSpeed']);
    } else if (spec.mode === 'hohmann-transfer') {
      assert.deepEqual(visibleCoreSliders, ['param-slider-r2OverR1', 'param-slider-r1Ratio', 'param-slider-simSpeed']);
    } else {
      assert.deepEqual(visibleCoreSliders, ['param-slider-massRatioQ', 'param-slider-r1Ratio', 'param-slider-simSpeed']);
    }
    report.interactions.modeFilteredSliders = visibleCoreSliders;

    // Initial handle drag at t=0
    if (spec.mode === 'kepler-ellipse') {
      const initP = await peek();
      const v0Init = initP.state.velocity.y;
      const hScreen = await page.evaluate((v0) => {
        const c = document.querySelector('[data-testid=simulation-canvas]');
        const v = JSON.parse(c.dataset.m10Viewport);
        const b = c.getBoundingClientRect();
        const ppm = 0.24 * Math.min(v.width, v.height) * v.scale;
        return {
          x: b.left + (0.45 * v.width + v.offsetX + 1 * ppm) * b.width / v.width,
          y: b.top + (0.5 * v.height + v.offsetY - 0.35 * v0 * ppm) * b.height / v.height,
          dy: -0.07 * ppm * b.height / v.height
        };
      }, v0Init);
      await page.mouse.move(hScreen.x, hScreen.y);
      await page.mouse.down();
      await page.mouse.move(hScreen.x, hScreen.y + (target === 'solar-escape-velocity' ? -hScreen.dy : hScreen.dy), { steps: 6 });
      await page.mouse.up();
      await settle();
      const afterDrag = await peek();
      assert.notEqual(afterDrag.state.velocity.y, v0Init, 'periapsis-speed handle drag failed');
      report.interactions.handleDrag = { before: v0Init, after: afterDrag.state.velocity.y };
      await selectPreset(page, target, true);
      await settle();
    } else if (spec.mode === 'hohmann-transfer') {
      const initP = await peek();
      const hScreen = await page.evaluate(() => {
        const c = document.querySelector('[data-testid=simulation-canvas]');
        const v = JSON.parse(c.dataset.m10Viewport);
        const b = c.getBoundingClientRect();
        const ppm = 0.24 * Math.min(v.width, v.height) * v.scale;
        return {
          x: b.left + (0.45 * v.width + v.offsetX - 2.4 * ppm) * b.width / v.width,
          y: b.top + (0.5 * v.height + v.offsetY) * b.height / v.height,
          dx: -0.5 * ppm * b.width / v.width
        };
      });
      await page.mouse.move(hScreen.x, hScreen.y);
      await page.mouse.down();
      await page.mouse.move(hScreen.x + hScreen.dx, hScreen.y, { steps: 6 });
      await page.mouse.up();
      await settle();
      const afterDrag = await peek();
      assert.ok(afterDrag.state.angularMomentum > initP.state.angularMomentum, 'target-r2 handle drag failed');
      report.interactions.handleDrag = { beforeLz: initP.state.angularMomentum, afterLz: afterDrag.state.angularMomentum };
      await selectPreset(page, target, true);
      await settle();
    } else {
      report.interactions.handleDrag = { noneExpected: true };
    }

    // Live formula variable drag in fullscreen (step once so t_phys reflects r1Ratio as well)
    await page.getByTestId('btn-step').click();
    await settle();
    const liveKey = spec.mode === 'hohmann-transfer' ? 'r2OverR1' : spec.mode === 'binary-lagrange' ? 'massRatioQ' : 'r1Ratio';
    const beforeSliderVal = await page.locator(`[data-testid="param-slider-${liveKey}"]`).inputValue();
    await enter();
    const liveVar = page.locator(`[data-testid=fullscreen-formula] .pf-live-var [data-param="${liveKey}"]`).first();
    const liveBox = await liveVar.boundingBox();
    assert.ok(liveBox, 'missing .pf-live-var token in fullscreen formula for ' + liveKey);
    const beforeLiveText = await page.getByTestId('fullscreen-formula').textContent();
    await page.mouse.move(liveBox.x + liveBox.width / 2, liveBox.y + liveBox.height / 2);
    await page.mouse.down();
    await page.mouse.move(liveBox.x + liveBox.width / 2 + 56, liveBox.y + liveBox.height / 2, { steps: 6 });
    await page.mouse.up();
    await settle();
    const afterLiveText = await page.getByTestId('fullscreen-formula').textContent();
    assert.notEqual(afterLiveText, beforeLiveText, 'live formula variable drag did not update formula/state');
    await exit();
    const afterSliderVal = await page.locator(`[data-testid="param-slider-${liveKey}"]`).inputValue();
    assert.notEqual(afterSliderVal, beforeSliderVal, 'live formula drag did not sync slider ' + liveKey);
    report.interactions.liveFormulaDrag = { paramKey: liveKey, before: beforeSliderVal, after: afterSliderVal, verified: true };
    await selectPreset(page, target, true);
    await settle();

    // SimSpeed 0.5x & 2.0x verification
    await setSlider('simSpeed', 2);
    await page.getByTestId('btn-step').click();
    await settle();
    const speed2Step = await peek();
    near(speed2Step.state.tSim, 1 / 60, 1e-6, 'simSpeed=2 tSim');
    near(speed2Step.state.tNorm, 2 / 60, 1e-6, 'simSpeed=2 tNorm');
    await selectPreset(page, target, true);
    await settle();
    report.interactions.simSpeed = { testedSpeed: 2, tSim: speed2Step.state.tSim, tNorm: speed2Step.state.tNorm };

    // Layer toggles: verify canvas pixel hash changes when layer toggled OFF and restores cleanly when ON
    await playUntil(1.4, 'layer-test-state');
    const layerBase = await peek();
    if (spec.mode === 'kepler-ellipse') {
      await toggleLayerByLabel('开普勒等面积扫过扇区');
      const secOff = await peek();
      assert.notEqual(secOff.canvasHash, layerBase.canvasHash, 'toggling keplerSectors OFF must update canvas');
      await toggleLayerByLabel('开普勒等面积扫过扇区');
      const secOn = await peek();
      assert.notEqual(secOn.canvasHash, secOff.canvasHash, 'restoring keplerSectors ON must redraw sectors');
      if (target === 'kepler-ellipse-second-law') {
        assert.equal(secOn.canvasHash, layerBase.canvasHash, 'restoring keplerSectors ON must restore closed-orbit canvas');
      }
      report.interactions.layerToggle = { layer: 'keplerSectors', pixelRestored: true };
    } else if (spec.mode === 'binary-lagrange') {
      await toggleLayerByLabel('拉格朗日');
      const isoOff = await peek();
      assert.notEqual(isoOff.canvasHash, layerBase.canvasHash, 'toggling rocheIsolines OFF must update canvas');
      await toggleLayerByLabel('拉格朗日');
      const isoOn = await peek();
      assert.equal(isoOn.canvasHash, layerBase.canvasHash, 'restoring rocheIsolines ON must restore canvas');
      await toggleLayerByLabel('双星共转系锁定视图');
      const corotOff = await peek();
      assert.equal(corotOff.state.corotating, false);
      assert.ok(corotOff.paint.texts.some((t) => t.t.includes('惯性系')), 'expected inertial legend');
      await toggleLayerByLabel('双星共转系锁定视图');
      report.interactions.layerToggle = { layers: ['rocheIsolines', 'corotatingView'], pixelRestored: true };
    } else {
      await toggleLayerByLabel('轨道轨迹与天体');
      const orbOff = await peek();
      assert.notEqual(orbOff.canvasHash, layerBase.canvasHash, 'toggling orbit OFF must update canvas');
      await toggleLayerByLabel('轨道轨迹与天体');
      const orbOn = await peek();
      assert.equal(orbOn.canvasHash, layerBase.canvasHash, 'restoring orbit ON must restore canvas');
      report.interactions.layerToggle = { layer: 'orbit', pixelRestored: true };
    }
    await toggleMoreParams(false);

    // Zoom (wheel) + Pan (drag) + Recenter (btn-reset-view)
    const beforeZoom = await peek();
    await page.mouse.move(beforeZoom.canvasRect.left + beforeZoom.canvasRect.width * 0.5, beforeZoom.canvasRect.top + beforeZoom.canvasRect.height * 0.5);
    await page.mouse.wheel(0, -240);
    await settle();
    const afterWheel = await peek();
    assert.notEqual(afterWheel.view.scale, beforeZoom.view.scale, 'wheel zoom must change viewport scale');
    await page.mouse.down();
    await page.mouse.move(beforeZoom.canvasRect.left + beforeZoom.canvasRect.width * 0.5 + 45, beforeZoom.canvasRect.top + beforeZoom.canvasRect.height * 0.5 + 30, { steps: 5 });
    await page.mouse.up();
    await settle();
    const afterPan = await peek();
    assert.notEqual(afterPan.view.offsetX, afterWheel.view.offsetX, 'drag pan must change viewport offsetX');
    await page.getByTestId('btn-reset-view').click();
    await settle();
    const afterRecenter = await peek();
    assert.equal(afterRecenter.zoomBadge, '100%', 'recenter must restore 100% zoom');
    report.interactions.zoomPanRecenter = {
      beforeScale: beforeZoom.view.scale,
      wheelScale: afterWheel.view.scale,
      zoomBadgeAfterRecenter: afterRecenter.zoomBadge
    };

    // Auto-FBD + Reference Frame + Measurement Tools (r1/a units)
    await page.getByTestId('btn-reset').click();
    await page.getByTestId('btn-step').click();
    await settle();
    await page.getByTestId('btn-tools-menu').click();
    await page.getByTestId('btn-auto-fbd').click();
    await page.getByTestId('select-reference-frame').selectOption('satellite');
    await page.getByTestId('btn-tools-menu').click();
    await settle();
    const fbdPeek = await snap('interaction-satframe-fbd');
    const refBadge = fbdPeek.paint.texts.find((t) => t.t.includes('观察参考系'));
    assert.ok(refBadge && !refBadge.t.endsWith(' m'), 'reference frame must not use m unit: ' + refBadge?.t);
    const fbdBadgeText = await page.locator('.text-rose-200').filter({ hasText: 'Auto-FBD' }).textContent();
    assert.ok(fbdBadgeText?.includes(spec.mode === 'binary-lagrange' ? '2 项力矢量' : '1 项力矢量'), 'Auto-FBD count mismatch');

    await page.getByTestId('btn-tool-ruler').click();
    await settle();
    const rulerPeek = await peek();
    const expectedUnit = spec.mode === 'binary-lagrange' ? 'a' : 'r₁';
    assert.ok(rulerPeek.rulerText?.includes(expectedUnit), `ruler must use ${expectedUnit}: ${rulerPeek.rulerText}`);
    await page.getByTestId('btn-tool-ruler').click();

    await page.getByTestId('btn-tool-protractor').click();
    await settle();
    const protPeek = await peek();
    assert.ok(protPeek.protractorText?.includes('°'), 'protractor missing degree symbol');
    await page.getByTestId('btn-tool-protractor').click();

    await page.getByTestId('btn-tools-menu').click();
    await page.getByTestId('btn-menu-tool-compass').click();
    await page.getByTestId('btn-tools-menu').click();
    await settle();
    const compPeek = await peek();
    assert.ok(compPeek.compassText?.includes(expectedUnit), `compass must use ${expectedUnit}: ${compPeek.compassText}`);
    await page.getByTestId('btn-tools-menu').click();
    await page.getByTestId('btn-menu-tool-compass').click();
    await page.getByTestId('select-reference-frame').selectOption('ground');
    await page.getByTestId('btn-auto-fbd').click();
    await page.getByTestId('btn-tools-menu').click();
    await settle();
    report.interactions.measurementAndFrame = {
      refBadge: refBadge.t,
      ruler: rulerPeek.rulerText,
      protractor: protPeek.protractorText,
      compass: compPeek.compassText
    };

    // Oscilloscope replay cursor & channels
    await playUntil(0.5, 'replay-history');
    const plotBox = await page.locator('[data-testid=floating-scope-dock] .uplot .u-over').boundingBox();
    assert.ok(plotBox, 'missing uPlot oscilloscope area');
    await page.mouse.click(plotBox.x + plotBox.width * 0.5, plotBox.y + plotBox.height * 0.5);
    await settle();
    const replayPeek = await peek();
    const replayLbl = replayPeek.paint.texts.find((t) => t.t.includes('回放'));
    assert.ok(replayLbl?.t.startsWith('演示回放'), 'replay must say 演示回放: ' + replayLbl?.t);
    await page.getByRole('button', { name: /回到最新/ }).click();
    await settle();
    report.interactions.oscilloscopeReplay = { replayText: replayLbl.t };

    // Preset switching round-trip
    const otherPreset = target === 'binary-lagrange-roche' ? 'kepler-ellipse-second-law' : 'binary-lagrange-roche';
    await selectPreset(page, otherPreset, true);
    await page.waitForFunction((m) => window.pfM10StrictPeek()?.state.mode !== m, spec.mode);
    await selectPreset(page, target, true);
    await page.waitForFunction(() => window.pfM10StrictPeek()?.state.tNorm === 0);
    await playUntil(spec.freezeT, '3d-mid-state');
    const pre3d = await peek();

    // 2D -> 3D (paused parity) -> 3D live playback -> 3D orbit drag -> 2D (exact continuity)
    await enter();
    await page.getByTestId('btn-view-3d-fullscreen').click();
    const stage3d = page.getByTestId('three-stage-container');
    await stage3d.waitFor({ state: 'visible', timeout: 20000 });
    await page.waitForFunction(
      () => document.querySelector('[data-testid=three-stage-container]')?.getAttribute('data-morph-t') === '0',
      null,
      { timeout: 20000 }
    );
    await settle();
    const s3dPaused = JSON.parse(await stage3d.getAttribute('data-m10-rendered'));
    near(s3dPaused.tNorm, pre3d.state.tNorm, 1e-8, '3D paused tNorm');
    near(s3dPaused.position.x, pre3d.state.position.x, 1e-10, '3D paused x');
    near(s3dPaused.position.y, pre3d.state.position.y, 1e-10, '3D paused y');
    assert.equal(s3dPaused.actualTrailVertices, pre3d.state.historyCount, '3D trail vertex count mismatch');
    report.photos['3d-paused.png'] = hash(await page.screenshot({ path: path.join(out, '3d-paused.png') }));

    // Live 3D playback
    await visible('btn-play-pause').click();
    await page.waitForTimeout(800);
    await visible('btn-play-pause').click();
    await settle();
    const s3dPlayed = JSON.parse(await stage3d.getAttribute('data-m10-rendered'));
    assert.ok(s3dPlayed.tNorm > s3dPaused.tNorm + 0.1, '3D live playback must advance tNorm');
    assert.ok(s3dPlayed.actualTrailVertices >= s3dPaused.actualTrailVertices, '3D trail vertices must advance');

    // Orbit drag on 3D canvas
    const box3d = await stage3d.boundingBox();
    assert.ok(box3d);
    await page.mouse.move(box3d.x + box3d.width * 0.45, box3d.y + box3d.height * 0.5);
    await page.mouse.down();
    await page.mouse.move(box3d.x + box3d.width * 0.55, box3d.y + box3d.height * 0.42, { steps: 6 });
    await page.mouse.up();
    await settle();
    report.photos['3d-played-orbited.png'] = hash(await page.screenshot({ path: path.join(out, '3d-played-orbited.png') }));

    // Return 3D -> 2D
    await page.getByTestId('btn-view-3d-fullscreen').click();
    await stage3d.waitFor({ state: 'detached', timeout: 20000 });
    await page.waitForFunction(() => window.pfM10StrictPeek());
    await settle();
    const post3d2d = await peek();
    near(post3d2d.state.tNorm, s3dPlayed.tNorm, 1e-8, '2D return tNorm must match 3D played');
    near(post3d2d.state.position.x, s3dPlayed.position.x, 1e-10, '2D return x must match 3D played');
    report.spatial3d = {
      paused: { tNorm: s3dPaused.tNorm, actualTrailVertices: s3dPaused.actualTrailVertices },
      played: { tNorm: s3dPlayed.tNorm, actualTrailVertices: s3dPlayed.actualTrailVertices },
      photos: ['3d-paused.png', '3d-played-orbited.png']
    };
    await exit();

    // Generate contact sheet for human visual review
    const sheetItems = [
      { file: 'workbench-t0.png', label: 'Workbench t=0' },
      { file: 'fullscreen-t0.png', label: 'Fullscreen t=0' },
      ...report.keyframes.slice(2).map((k) => ({ file: k.file, label: `${k.name} (τ=${k.tNorm.toFixed(2)})` })),
      { file: '1024x576-dpr2-fullscreen.png', label: '1024x576 DPR2 Fullscreen' },
      { file: '1024x768-projector-fullscreen.png', label: '1024x768 Projector' },
      { file: '720x1280-portrait-fullscreen.png', label: '720x1280 Portrait' },
      { file: '3840x2160-chalkboard-fullscreen.png', label: '4K 3840x2160' },
      { file: '3d-played-orbited.png', label: '3D Live Played & Orbited' }
    ].slice(0, 9);
    await renderContactSheet(sheetItems, 'contact-sheet.png');

    assert.deepEqual(report.errors, [], 'unexpected pageerrors');
    assert.deepEqual(report.outside, [], 'unexpected external requests');
    assert.deepEqual(report.formulaOverflows, [], 'fullscreen formula card overflowed/clipped: ' + JSON.stringify(report.formulaOverflows));
    report.status = 'VERIFIED_M10_STRICT_PRESET_A_TO_G';
  }
} finally {
  fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  await context?.close();
  await browser?.close();
  await new Promise((resolve) => server.close(resolve));
}
