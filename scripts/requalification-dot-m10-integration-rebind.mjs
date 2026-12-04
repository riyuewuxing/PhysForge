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
    const dx1 = x - x1;
    const dx2 = x - x2;
    return x - (1 - q) * dx1 / Math.abs(dx1)**3 - q * dx2 / Math.abs(dx2)**3;
  };
  const bisect = (a, b) => {
    let lo = a, hi = b, flo = dPhi(lo);
    assert.ok(flo * dPhi(hi) < 0, "collinear oracle requires a bracket");
    for (let i = 0; i < 80; i++) {
      const mid = 0.5 * (lo + hi);
      const fm = dPhi(mid);
      if (flo * fm <= 0) hi = mid;
      else { lo = mid; flo = fm; }
    }
    const result = 0.5 * (lo + hi);
    assert.ok(Math.abs(dPhi(result)) < 2e-12, "collinear oracle residual");
    return result;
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

const out = path.join('artifacts/dot-m10-integration-rebind', target);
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
          frames.set(c, { satellites: [], texts: [], segments: [], lagrangeDots: [] });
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
        if (f && op === 'fill' && arcs.has(this) && ['#92400e', '#fbbf24'].includes(String(this.fillStyle).toLowerCase())) {
          f.lagrangeDots.push({ ...arcs.get(this), fill: String(this.fillStyle).toLowerCase() });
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
  task: 'PF-V4-DOT-M10-INTEGRATION-WITNESS',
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

  assert.notEqual(target,'story-deck','Preserve already verified old Story; rebind checks representative normal/compact paths only');
  const chart = {
    'kepler-ellipse-second-law': { t:1.36,width:1024,height:576,dpr:2, extra:[720,1280], spatial:true },
    'hohmann-geo-transfer': { t:Th+0.23,width:1024,height:576,dpr:2,extra:[720,1280],fbd:true },
    'solar-escape-velocity': { t:3.55,width:3840,height:2160,dpr:1 },
    'binary-lagrange-roche': { t:2.55,width:1024,height:768,dpr:1,projector:true }
  }[target];
  const anchored = (p) => ({time:p.state.tNorm, mode:p.state.mode, position:p.state.position, buildTheme:p.theme,
    labels:p.paint.texts, overlays:p.overlays, formula:p.formulaOverflow, formulaText:p.formulaText, satellite:p.satellite, expected:p.expected, image:p.file});
  await openPage({width:chart.width,height:chart.height,deviceScaleFactor:chart.dpr});
  await settle();
  if(chart.projector)await theme('projector');
  const wb=await snap('workbench-t0-rebind',{checkFormulaOverflow:false});
  assert.equal(wb.state.tNorm,0);
  if(chart.fbd){
    await page.getByTestId('btn-tools-menu').click();
    await page.getByTestId('btn-auto-fbd').click();
    await page.getByTestId('btn-tools-menu').click();
    await settle();
  }
  await enter();
  await visible('btn-play-pause').click();
  const started=Date.now(); let reached=false;
  while(Date.now()-started<30000){
    const p=await peek();if(p?.state.tNorm>=chart.t){reached=true;break}await page.waitForTimeout(42);
  }
  await visible('btn-play-pause').click();
  await settle();
  assert.ok(reached,'failed to reach selected native phase');
  const full=await snap('fullscreen-critical-rebind');
  assert.ok(full.state.tNorm>=chart.t);
  assert.ok(full.formulaOverflow?.vch>0,'test did not exercise native live values');
  assert.ok(report.formulaOverflows.length===0,'formula panel scrolls/clips critical values: '+JSON.stringify(report.formulaOverflows));
  await page.waitForTimeout(320);
  const hold=await peek();
  assert.equal(hold.state.tNorm,full.state.tNorm,'paused clock advanced');
  assert.deepEqual(hold.state.position,full.state.position,'paused orbital position changed');
  if(target==='binary-lagrange-roche') {
    const dots=full.paint.lagrangeDots.filter(x=>x.r>=3&&x.r<=9);
    const cs=full.css,v=full.view,w=0.24*Math.min(v.width,v.height)*v.scale;
    assert.equal(dots.length,5,'expected exactly five independent physical markers');
    const angle=full.state.corotating?0:full.state.tNorm;
    const result=computeLagrangePointsOracle(0.03).map(z=>{
      const X=z.x*Math.cos(angle)-z.y*Math.sin(angle),Y=z.x*Math.sin(angle)+z.y*Math.cos(angle);
      const px=(0.45*v.width+v.offsetX+w*X)*cs[0]/v.width,py=(0.5*v.height+v.offsetY-w*Y)*cs[1]/v.height;
      const match=dots.reduce((a,d)=>Math.hypot(d.x-px,d.y-py)<Math.hypot(a.x-px,a.y-py)?d:a,dots[0]);
      const distanceCss=Math.hypot(match.x-px,match.y-py);
      assert.ok(distanceCss<1.0,'actual marker displaced at '+z.id+' '+distanceCss);
      assert.ok(full.paint.texts.some(d=>d.t===z.id),'actual visible point label missing: '+z.id);
      return {id:z.id,oracle:[z.x,z.y],expectedCss:[px,py],actual:match,distanceCss};
    });
    assert.ok(new Set(result.map(y=>y.actual)).size===5,'marker matching was not one-to-one');
    report.lagrangeOracle={presetQ:0.03,rot:angle,markers:result};
  }
  report.keyframes=[anchored(wb),anchored(full)];
  if(chart.extra){
    await page.setViewportSize({width:chart.extra[0],height:chart.extra[1]});
    await settle();
    const p=await snap('portrait-same-state-rebind');
    assert.deepEqual(p.state.position,full.state.position);
    assert.ok(report.formulaOverflows.length===0,'portrait live values clipped');
    report.keyframes.push(anchored(p));
    await page.setViewportSize({width:chart.width,height:chart.height});
    await settle();
  }
  if(chart.spatial){
    await page.getByTestId('btn-view-3d-fullscreen').click();
    const c=page.getByTestId('three-stage-container');
    await c.waitFor({state:'visible',timeout:18000});
    await page.waitForFunction(()=>document.querySelector('[data-testid=three-stage-container]')?.getAttribute('data-morph-t')==='0',null,{timeout:18000});
    await settle();
    const p=JSON.parse(await c.getAttribute('data-m10-rendered'));
    near(p.tNorm,full.state.tNorm,1e-8,'3D paused time');
    near(p.position.x,full.state.position.x,1e-10,'3D paused x');
    near(p.position.y,full.state.position.y,1e-10,'3D paused y');
    assert.equal(p.actualTrailVertices,full.state.historyCount);
    const file='2d-to-3d-same-state-rebind.png';
    report.photos[file]=hash(await page.screenshot({path:path.join(out,file)}));
    await page.getByTestId('btn-view-3d-fullscreen').click();
    await c.waitFor({state:'detached',timeout:18000});
    await settle();
    const r=await peek();
    assert.equal(r.state.tNorm,full.state.tNorm);
    assert.deepEqual(r.state.position,full.state.position);
    report.spatial3d={t:p.tNorm,trail:p.actualTrailVertices,file};
  }
  await exit();
  const after=await snap('workbench-return-rebind',{checkFormulaOverflow:false});
  assert.equal(after.state.tNorm,full.state.tNorm);
  assert.deepEqual(after.state.position,full.state.position);
  report.keyframes.push(anchored(after));
  assert.deepEqual(report.errors,[]);
  assert.deepEqual(report.outside,[]);
  report.status='EXACT_SHARED_BUNDLE_REBIND_NATIVE_WITNESS_ONLY';
} finally {
  fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
  await context?.close();
  await browser?.close();
  await new Promise(resolve=>server.close(resolve));
}

