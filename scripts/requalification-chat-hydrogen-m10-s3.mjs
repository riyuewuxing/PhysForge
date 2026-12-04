import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { startDistServer, launchBrowser, selectPreset } from './visual-audit.mjs';

const out = 'artifacts/chat-hydrogen-m10-s3';
const dist = 'apps/web/dist';
fs.mkdirSync(out, { recursive: true });

const hash = (b) => createHash('sha256').update(b).digest('hex');
const source = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const build = JSON.parse(fs.readFileSync(dist + '/t02-build-provenance.json', 'utf8'));
assert.equal(build.source, source, 'dist provenance source SHA mismatch');

const report = {
  task: 'PF-V4-H-M10-S3-03',
  source,
  build,
  boundingProofs: [],
  fullscreenHandleDrag: null,
  timeSemantics: {},
  morphConsistency: [],
  photos: {},
  errors: [],
  outside: [],
  status: 'IN_PROGRESS'
};

const near = (a, b, tol, msg) =>
  assert.ok(Number.isFinite(a) && Math.abs(a - b) <= tol, `${msg} ${JSON.stringify({ a, b, tol })}`);
const overlap = (a, b) => Math.min(a.r, b.r) - Math.max(a.l, b.l) > 2 && Math.min(a.b, b.b) - Math.max(a.u, b.u) > 2;

const install = () => {
  const proto = CanvasRenderingContext2D.prototype;
  const frames = new WeakMap();
  const arcs = new WeakMap();
  for (const op of ['fillRect', 'clearRect', 'beginPath', 'arc', 'fill', 'fillText']) {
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
          frames.set(c, { satellites: [], texts: [] });
        }
        const f = frames.get(c);
        if (op === 'beginPath') arcs.delete(this);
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
  window.pfM10S3Peek = () => {
    const c = document.querySelector('[data-testid=simulation-canvas]');
    if (!c?.dataset.m10Rendered || !c.dataset.m10Viewport || !frames.has(c)) return null;
    const state = JSON.parse(c.dataset.m10Rendered);
    const v = JSON.parse(c.dataset.m10Viewport);
    const presentationFit = c.dataset.presentationFit ? JSON.parse(c.dataset.presentationFit) : null;
    const b = c.getBoundingClientRect();
    const ppm = 0.24 * Math.min(v.width, v.height) * v.scale;
    const toCss = (wx, wy) => ({
      x: (0.45 * v.width + v.offsetX + wx * ppm) * b.width / v.width,
      y: (0.5 * v.height + v.offsetY - wy * ppm) * b.height / v.height
    });
    const overlays = Array.from(document.querySelectorAll('[data-testid=fullscreen-title],[data-testid=fullscreen-formula],[data-testid=fullscreen-controls],[data-testid=right-control-panel],[data-testid=floating-scope-dock]'))
      .filter((n) => n.getClientRects().length)
      .map((n) => {
        const q = n.getBoundingClientRect();
        return { id: n.dataset.testid, l: q.left - b.left, r: q.right - b.left, u: q.top - b.top, b: q.bottom - b.top };
      });
    return {
      state,
      view: v,
      ppm,
      presentationFit,
      paint: frames.get(c),
      satExpected: toCss(state.position.x, state.position.y),
      css: [b.width, b.height],
      canvasRect: { left: b.left, top: b.top, width: b.width, height: b.height },
      overlays,
      topbarText: document.querySelector('[data-testid=topbar]')?.textContent?.trim() ?? '',
      formulaText: document.querySelector('[data-testid=fullscreen-formula]')?.textContent?.trim() ?? '',
      scopeHeaderText: document.querySelector('[data-testid=floating-scope-dock]')?.textContent?.trim() ?? '',
      zoomBadge: document.querySelector('[data-testid=viewport-zoom-badge]')?.textContent ?? null
    };
  };
};

function computeClosedGuideCssBox(v0Ratio, view, css) {
  const v2 = v0Ratio * v0Ratio;
  const ex = v2 - 1;
  const e = Math.abs(ex);
  if (!(e < 1 && v2 / (1 - e) <= 6)) return null;
  const ppm = 0.24 * Math.min(view.width, view.height) * view.scale;
  const sx = css[0] / view.width;
  const sy = css[1] / view.height;
  let l = Infinity, r = -Infinity, u = Infinity, b = -Infinity;
  for (let i = 0; i < 128; i++) {
    const theta = (2 * Math.PI * i) / 128;
    const rad = v2 / (1 + ex * Math.cos(theta));
    const wx = rad * Math.cos(theta);
    const wy = rad * Math.sin(theta);
    const px = (0.45 * view.width + view.offsetX + wx * ppm) * sx;
    const py = (0.5 * view.height + view.offsetY - wy * ppm) * sy;
    l = Math.min(l, px);
    r = Math.max(r, px);
    u = Math.min(u, py);
    b = Math.max(b, py);
  }
  return { l, r, u, b };
}

const { server, origin } = await startDistServer();
let browser, context, page;

try {
  browser = await launchBrowser();
  report.browser = browser.version();
  context = await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: 'zh-CN', serviceWorkers: 'block' });
  await context.addInitScript(install);
  page = await context.newPage();
  page.on('pageerror', (e) => report.errors.push(e.message));
  page.on('request', (req) => {
    if (/^https?:/.test(req.url()) && !req.url().startsWith(origin + '/')) report.outside.push(req.url());
  });

  const settle = () => page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
  });
  const peek = () => page.evaluate(() => window.pfM10S3Peek());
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

  await page.goto(origin + '/PhysForge/?model=astro-orbital-mechanics');
  await page.waitForFunction(() => document.querySelector('[data-testid=app-shell]')?.dataset.modelId === 'astro-orbital-mechanics');
  await selectPreset(page, 'kepler-ellipse-second-law', true);
  await page.waitForFunction(() => window.pfM10S3Peek()?.state.tNorm === 0);
  await settle();

  // === 1. Closed Kepler Fullscreen Bounding Proof across v0Ratio & viewports ===
  for (const [vw, vh, tagPrefix] of [
    [1280, 720, '1280x720'],
    [1920, 1080, '1920x1080'],
    [3840, 2160, '3840x2160'],
    [720, 1280, '720x1280-portrait']
  ]) {
    await page.setViewportSize({ width: vw, height: vh });
    await settle();
    for (const v0 of [0.7, 1.0, 1.2, 1.3]) {
      await setSlider('v0Ratio', v0);
      const beforeFs = await peek();
      await page.getByTestId('btn-fullscreen-speech').click();
      await settle();
      const fs = await peek();
      assert.deepEqual(fs.state, beforeFs.state, `fullscreen entry must preserve physical state (${tagPrefix} v0=${v0})`);
      assert.ok(fs.presentationFit, `expected presentationFit for closed v0=${v0} at ${tagPrefix}`);
      assert.equal(fs.state.guideClosed, true);
      const box = computeClosedGuideCssBox(v0, fs.view, fs.css);
      assert.ok(box, `expected finite closed guide box for v0=${v0}`);
      assert.ok(box.l >= 16, `${tagPrefix} v0=${v0} left margin too small: ${box.l}`);
      assert.ok(box.r <= fs.css[0] - 16, `${tagPrefix} v0=${v0} right clipped: ${box.r} vs ${fs.css[0]}`);
      assert.ok(box.u >= 16, `${tagPrefix} v0=${v0} top clipped: ${box.u}`);
      assert.ok(box.b <= fs.css[1] - 16, `${tagPrefix} v0=${v0} bottom clipped: ${box.b} vs ${fs.css[1]}`);

      for (const ov of fs.overlays) {
        if (ov.id === 'fullscreen-title' || ov.id === 'fullscreen-formula' || ov.id === 'fullscreen-controls') {
          assert.equal(overlap(box, ov), false, `${tagPrefix} v0=${v0} closed orbit overlaps ${ov.id}: ${JSON.stringify({ box, ov })}`);
        }
      }

      // Check handle label & M label obstruction
      const labels = fs.paint.texts.filter((q) => /^(M$|v$|虚线：|实线：|v₀\/v_环=)/.test(q.t));
      const handleLabel = labels.find((q) => q.t.startsWith('v₀/v_环='));
      assert.ok(handleLabel, `${tagPrefix} v0=${v0} missing periapsis-speed handle label`);
      for (const q of labels) {
        assert.ok(q.l >= 0 && q.u >= 0 && q.r <= fs.css[0] && q.b <= fs.css[1], `${tagPrefix} v0=${v0} label clipped: ${JSON.stringify(q)}`);
        for (const ov of fs.overlays) {
          assert.equal(overlap(q, ov), false, `${tagPrefix} v0=${v0} label ${q.t} overlaps ${ov.id}`);
        }
      }
      for (let i = 0; i < labels.length; i++) {
        for (let j = i + 1; j < labels.length; j++) {
          assert.equal(overlap(labels[i], labels[j]), false, `${tagPrefix} v0=${v0} labels overlap: ${labels[i].t} vs ${labels[j].t}`);
        }
      }

      if (tagPrefix === '1280x720' || (tagPrefix === '720x1280-portrait' && v0 === 1.3) || (tagPrefix === '3840x2160' && v0 === 1.3)) {
        const fname = `fullscreen-kepler-${tagPrefix}-v0-${String(v0).replace('.', '')}.png`;
        report.photos[fname] = hash(await page.screenshot({ path: path.join(out, fname) }));
      }

      report.boundingProofs.push({
        viewport: tagPrefix,
        v0Ratio: v0,
        guideClosed: fs.state.guideClosed,
        css: fs.css,
        orbitScreenBox: box,
        leftMarginPx: Number(box.l.toFixed(2)),
        rightMarginPx: Number((fs.css[0] - box.r).toFixed(2)),
        topMarginPx: Number(box.u.toFixed(2)),
        bottomMarginPx: Number((fs.css[1] - box.b).toFixed(2)),
        overlaysChecked: fs.overlays.map((o) => o.id),
        handleLabel: handleLabel.t
      });

      await page.getByTestId('btn-exit-fullscreen-speech').click();
      await settle();
      const afterExit = await peek();
      assert.deepEqual(afterExit.state, beforeFs.state, `fullscreen exit must preserve physical state (${tagPrefix} v0=${v0})`);
    }
  }

  // Test clipped cutoff v0=1.31 (not treated as closed, uses open-orbit follow)
  await page.setViewportSize({ width: 1280, height: 720 });
  await setSlider('v0Ratio', 1.31);
  await page.getByTestId('btn-fullscreen-speech').click();
  await settle();
  const v131 = await peek();
  assert.equal(v131.state.guideClosed, false, 'v0=1.31 must NOT be treated as closed orbit');
  assert.equal(v131.presentationFit, null, 'v0=1.31 must NOT populate presentationFit');
  assert.equal(v131.view.openAutomatic, true, 'v0=1.31 must keep open-orbit live follow');
  report.photos['fullscreen-kepler-1280x720-v0-131-clipped.png'] = hash(
    await page.screenshot({ path: path.join(out, 'fullscreen-kepler-1280x720-v0-131-clipped.png') })
  );
  await page.getByTestId('btn-exit-fullscreen-speech').click();
  await settle();

  // Test handle dragability INSIDE fullscreen at v0=1.30
  await setSlider('v0Ratio', 1.3);
  await page.getByTestId('btn-fullscreen-speech').click();
  await settle();
  const fsBeforeDrag = await peek();
  const dragPt = await page.evaluate(() => {
    const c = document.querySelector('[data-testid=simulation-canvas]');
    const v = JSON.parse(c.dataset.m10Viewport);
    const b = c.getBoundingClientRect();
    const ppm = 0.24 * Math.min(v.width, v.height) * v.scale;
    return {
      x: b.left + (0.45 * v.width + v.offsetX + 1 * ppm) * b.width / v.width,
      y: b.top + (0.5 * v.height + v.offsetY - 0.35 * 1.3 * ppm) * b.height / v.height,
      dy: 0.035 * ppm * b.height / v.height
    };
  });
  await page.mouse.move(dragPt.x, dragPt.y);
  await page.mouse.down();
  await page.mouse.move(dragPt.x, dragPt.y + dragPt.dy, { steps: 6 });
  await page.mouse.up();
  await settle();
  const fsAfterDrag = await peek();
  assert.equal(fsAfterDrag.state.tNorm, 0, 'fullscreen handle drag must keep tNorm=0');
  assert.notEqual(fsAfterDrag.state.velocity.y, fsBeforeDrag.state.velocity.y, 'fullscreen handle drag on v0=1.30 must change v0Ratio');
  report.fullscreenHandleDrag = {
    beforeV0: fsBeforeDrag.state.velocity.y,
    afterV0: fsAfterDrag.state.velocity.y
  };
  await page.getByTestId('btn-exit-fullscreen-speech').click();
  await settle();

  // === 2. Time Semantics Verification (tSim vs tNorm vs tPhysicalS across 2D, 3D, Replay, Scope) ===
  await selectPreset(page, 'kepler-ellipse-second-law', true);
  await setSlider('simSpeed', 2);
  await settle();
  await page.getByTestId('btn-play-pause').click();
  await page.waitForFunction(() => (window.pfM10S3Peek()?.state.tSim ?? 0) >= 1.2, null, { timeout: 20000 });
  await page.getByTestId('btn-play-pause').click();
  await settle();

  const wbRun = await peek();
  assert.ok(wbRun.topbarText.includes('演示时间'), 'Topbar must label demo clock as 演示时间: ' + wbRun.topbarText);
  assert.ok(wbRun.topbarText.includes('τ ='), 'Topbar must include dimensionless τ: ' + wbRun.topbarText);
  assert.ok(wbRun.topbarText.includes('物理'), 'Topbar must include physical seconds: ' + wbRun.topbarText);
  assert.ok(!/(?:^|\s)t\s*=\s*\d/.test(wbRun.topbarText), 'Topbar must not display bare t = ... s for M10: ' + wbRun.topbarText);
  near(wbRun.state.tNorm, wbRun.state.tSim * 2, 1e-9, 'tNorm must equal 2 * tSim at simSpeed=2');
  assert.ok(wbRun.state.tPhysicalS > 2000, 'tPhysicalS must reflect SI orbital time scale');
  assert.ok(wbRun.scopeHeaderText.includes('示波器 · 演示'), 'Scope header must clarify demo clock: ' + wbRun.scopeHeaderText);
  report.photos['workbench-kepler-time-semantics.png'] = hash(
    await page.screenshot({ path: path.join(out, 'workbench-kepler-time-semantics.png') })
  );

  // Check replay cursor text when scrubbing uPlot
  const plotWrap = page.locator('[data-testid=floating-scope-dock] .uplot .u-over');
  const plotBox = await plotWrap.boundingBox();
  if (plotBox) {
    await page.mouse.click(plotBox.x + plotBox.width * 0.5, plotBox.y + plotBox.height * 0.5);
    await settle();
    const replayPeek = await peek();
    const replayText = replayPeek.paint.texts.find((q) => q.t.includes('回放'));
    assert.ok(replayText?.t.startsWith('演示回放'), 'Replay cursor must say 演示回放: ' + JSON.stringify(replayText));
    report.timeSemantics.replayText = replayText.t;
    await page.getByRole('button', { name: /回到最新/ }).click();
    await settle();
  }

  // Check fullscreen 2D and 3D formula cards show τ and t_phys consistently
  await page.getByTestId('btn-fullscreen-speech').click();
  await settle();
  const fs2d = await peek();
  assert.ok(fs2d.formulaText.includes('τ') && fs2d.formulaText.includes('phys'), 'Fullscreen 2D formula must include τ and t_phys: ' + fs2d.formulaText);

  const toggle3d = page.getByTestId('btn-view-3d-fullscreen');
  await toggle3d.click();
  const stage3d = page.getByTestId('three-stage-container');
  await stage3d.waitFor({ state: 'visible', timeout: 20000 });
  await page.waitForFunction(() => {
    const e = document.querySelector('[data-testid=three-stage-container]');
    return e?.getAttribute('data-morph-t') === '0' && e.getAttribute('data-m10-rendered');
  }, null, { timeout: 20000 });
  await settle();
  const spatial3d = JSON.parse(await stage3d.getAttribute('data-m10-rendered'));
  const formula3d = await page.getByTestId('fullscreen-formula').textContent();
  near(spatial3d.tNorm, fs2d.state.tNorm, 1e-8, '3D tNorm matches 2D');
  near(spatial3d.tPhysicalS, fs2d.state.tPhysicalS, 1e-4, '3D tPhysicalS matches 2D');
  assert.ok(formula3d?.includes('τ') && formula3d.includes('phys'), 'Fullscreen 3D formula must include τ and t_phys');
  report.photos['fullscreen-kepler-3d-time.png'] = hash(
    await page.screenshot({ path: path.join(out, 'fullscreen-kepler-3d-time.png') })
  );

  // Morph back to 2D and check solar-au and binary-lagrange presets
  await toggle3d.click();
  await stage3d.waitFor({ state: 'detached', timeout: 20000 });
  await page.getByTestId('btn-exit-fullscreen-speech').click();
  await settle();

  await selectPreset(page, 'solar-escape-velocity', true);
  await page.getByTestId('btn-step').click();
  await settle();
  const solarStep = await peek();
  assert.ok(solarStep.topbarText.includes('演示时间') && solarStep.topbarText.includes('e+'), 'solar-au topbar must show SI physical seconds: ' + solarStep.topbarText);

  await selectPreset(page, 'binary-lagrange-roche', true);
  await setSlider('simSpeed', 3);
  await page.getByTestId('btn-step').click();
  await settle();
  const binaryStep = await peek();
  assert.ok(binaryStep.topbarText.includes('演示时间') && binaryStep.topbarText.includes('τ =') && binaryStep.topbarText.includes('物理'), 'binary topbar time semantics: ' + binaryStep.topbarText);
  near(binaryStep.state.tNorm, binaryStep.state.tSim * 3, 1e-9, 'binary tNorm must equal 3 * tSim at simSpeed=3');
  await page.getByTestId('btn-fullscreen-speech').click();
  await settle();
  const binary2dFormula = await page.getByTestId('fullscreen-formula').textContent();
  assert.ok(binary2dFormula?.includes('τ') && binary2dFormula.includes('phys'), 'binary 2D formula must include τ and t_phys');
  await page.getByTestId('btn-view-3d-fullscreen').click();
  await stage3d.waitFor({ state: 'visible', timeout: 20000 });
  await page.waitForFunction(() => {
    const e = document.querySelector('[data-testid=three-stage-container]');
    return e?.getAttribute('data-morph-t') === '0' && e.getAttribute('data-m10-rendered');
  }, null, { timeout: 20000 });
  await settle();
  const binary3dFormula = await page.getByTestId('fullscreen-formula').textContent();
  assert.ok(binary3dFormula?.includes('τ') && binary3dFormula.includes('phys'), 'binary 3D formula must include τ and t_phys');
  await page.getByTestId('btn-view-3d-fullscreen').click();
  await stage3d.waitFor({ state: 'detached', timeout: 20000 });
  await page.getByTestId('btn-exit-fullscreen-speech').click();
  await settle();

  report.timeSemantics = {
    ...report.timeSemantics,
    keplerWorkbenchTopbar: wbRun.topbarText,
    keplerFullscreen2dFormula: fs2d.formulaText.slice(0, 160),
    kepler3dRendered: { tSim: spatial3d.tSim, tNorm: spatial3d.tNorm, tPhysicalS: spatial3d.tPhysicalS },
    solarEscapeTopbar: solarStep.topbarText,
    binaryWorkbenchTopbar: binaryStep.topbarText
  };

  assert.deepEqual(report.errors, []);
  assert.deepEqual(report.outside, []);
  report.status = 'VERIFIED_M10_S3_CLOSED_FRAMING_AND_TIME_SEMANTICS';
} finally {
  fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  await context?.close();
  await browser?.close();
  await new Promise((resolve) => server.close(resolve));
}
