import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { startDistServer, launchBrowser, selectPreset } from './visual-audit.mjs';

const installPaint = () => {
  const proto = CanvasRenderingContext2D.prototype;
  const paints = new WeakMap(),paths=new WeakMap();
  const isCanvas = c => c?.dataset?.testid === 'simulation-canvas';
  for (const op of ['beginPath','moveTo','lineTo','fillRect', 'stroke', 'fill', 'fillText']) {
    const original = proto[op];
    proto[op] = function (...a) {
      if (isCanvas(this.canvas)) {
        const c = this.canvas;
        const m = this.getTransform();
        const b = c.getBoundingClientRect();
        const sx = b.width / c.width;
        const sy = b.height / c.height;
        const point = (x, y) => [(m.a * x + m.c * y + m.e) * sx, (m.b * x + m.d * y + m.f) * sy];
        const box = ps => ({
          l: Math.min(...ps.map(p => p[0])),
          r: Math.max(...ps.map(p => p[0])),
          u: Math.min(...ps.map(p => p[1])),
          b: Math.max(...ps.map(p => p[1]))
        });
        if (op === 'fillRect' && a[0] === 0 && a[1] === 0 && Math.abs(a[2] * m.a - c.width) < 2 && Math.abs(a[3] * m.d - c.height) < 2) {
          paints.set(c, { texts: [], leaders: [], strokeCount: 0, fillCount: 0 });
        }
        const p = paints.get(c);
        if(op==='beginPath')paths.set(this,[]);
        if(op==='moveTo'||op==='lineTo')paths.get(this)?.push(point(a[0],a[1]));
        if (p) {
          if(op==='stroke'){
            p.strokeCount += 1;
            const col=String(this.strokeStyle).replace(/\s/g,'');
            const q=paths.get(this);
            if(q?.length===2&&['rgba(100,116,139,0.64)','rgba(148,163,184,0.64)'].includes(col)&&this.getLineDash().length===2)p.leaders.push({points:q.slice(),dash:this.getLineDash()});
          }
          if (op === 'fill') p.fillCount += 1;
          if (op === 'fillText') {
            const [t, x, y] = a;
            const mt = this.measureText(t);
            const leftOff = this.textAlign === 'center' ? mt.actualBoundingBoxLeft || mt.width / 2 : this.textAlign === 'right' ? mt.width : mt.actualBoundingBoxLeft;
            const rightOff = this.textAlign === 'center' ? mt.actualBoundingBoxRight || mt.width / 2 : this.textAlign === 'right' ? 0 : mt.actualBoundingBoxRight || mt.width;
            const asc = mt.actualBoundingBoxAscent || 10;
            const desc = mt.actualBoundingBoxDescent || 4;
            p.texts.push({
              t: String(t),
              font: this.font,center:point(x,y),
              ...box([
                point(x - leftOff, y - asc),
                point(x + rightOff, y - asc),
                point(x - leftOff, y + desc),
                point(x + rightOff, y + desc)
              ])
            });
          }
        }
      }
      return original.apply(this, a);
    };
  }
  window.pfM07Peek = () => {
    const c = document.querySelector('[data-testid=simulation-canvas]');
    if (!c || !c.dataset.turntableRendered || !paints.has(c)) return null;
    const b = c.getBoundingClientRect();
    const p = paints.get(c);
    const overlays = Array.from(
      document.querySelectorAll('[data-testid=fullscreen-title],[data-testid=fullscreen-formula],[data-testid=fullscreen-controls],[data-testid=right-control-panel],[data-testid=floating-scope-dock],[data-testid=story-hud]')
    )
      .filter(n => n.getClientRects().length)
      .map(n => {
        const q = n.getBoundingClientRect();
        return { id: n.dataset.testid, l: q.left - b.left, r: q.right - b.left, u: q.top - b.top, b: q.bottom - b.top };
      });
    return {
      state: JSON.parse(c.dataset.turntableRendered),
      view: JSON.parse(c.dataset.turntableViewport),
      auto: c.dataset.turntableAutoFit,
      paint: p,
      overlays,
      css: [b.width, b.height],
      viewport: [innerWidth, innerHeight],
      theme: document.documentElement.dataset.theme,
      wallMs: performance.now()
    };
  };
};

const G = 9.8;
const near = (a, b, tol, msg) => assert.ok(Number.isFinite(a) && Math.abs(a - b) <= tol, `${msg}: ${JSON.stringify({ a, b, tol })}`);
const relNear = (a, b, rel = 2e-7, msg = 'relNear') => near(a, b, rel * Math.max(1, Math.abs(b)), msg);

const expectedStatic = (w, mu, m) => {
  const f = [mu * G * m.A, mu * G * m.B];
  const k = [m.A * m.a * w * w, m.B * m.b * w * w];
  const lo = Math.max(0, k[0] - f[0], k[1] - f[1]);
  const hi = Math.min(k[0] + f[0], k[1] + f[1]);
  const D = m.B * m.b - m.A * m.a;
  return { lo, hi, D, f, k, ok: lo <= hi };
};

const checkCone = (s, omega, L = 1.5) => {
  const rotating = omega > Math.sqrt(G / L);
  const c = rotating ? G / (L * omega * omega) : 1;
  const r = L * Math.sqrt(1 - c * c);
  const phi = rotating ? omega * s.t : 0;
  near(s.xA, r * Math.cos(phi), 1e-8, 'cone xA');
  near(s.yA, 1.1 - L * c, 1e-8, 'cone yA');
  near(s.vxA, -r * omega * Math.sin(phi), 1e-8, 'cone vxA');
  near(s.vyA, 0, 1e-8, 'cone vyA');
  near(s.rA, r, 1e-8, 'cone rA');
  near(s.ropeLength, L, 1e-8, 'cone L');
  near(s.phaseRad, phi, 1e-8, 'cone phi');
  near(s.coneTensionY, G, 1e-8, 'cone Ty');
  near(s.tensionN, rotating ? L * omega * omega : G, 1e-8, 'cone T');
  near(s.kineticEnergy, 0.5 * (omega * r) ** 2, 1e-8, 'cone KE');
  near(s.energyResidual, 0, 1e-9, 'cone residual');
  assert.equal(s.rotatingCone, Number(rotating));
  if (rotating) {
    near(s.period, (2 * Math.PI) / omega, 1e-8, 'cone period');
    near((s.tensionN * r) / L, omega * omega * r, 1e-8, 'cone centripetal');
  } else {
    assert.ok(!('period' in s));
  }
};

const cases = {
  'turntable-friction-flip': { mode: 'turntable-dual', m: { A: 1, B: 2, a: 0.6, b: 1.5 }, omega: 1.7, sweep: [1.3, 1.5, 1.6, 1.9, 2.0] },
  'turntable-breakout': { mode: 'turntable-dual', m: { A: 1, B: 2, a: 0.6, b: 1.5 }, omega: 3.2, breakout: true },
  'conical-pendulum-steady': { mode: 'conical-pendulum', omega: 3.6, L: 1.5, steadyCone: true },
  'turntable-a-dominant': { mode: 'turntable-dual', m: { A: 5, B: 0.5, a: 1.2, b: 1.5 }, omega: 1.72, sweep: [1.3, 1.6, 1.7, 1.8] },
  'turntable-balanced': { mode: 'turntable-dual', m: { A: 2.5, B: 1, a: 0.6, b: 1.5 }, omega: 4.0, sweep: [0, 2, 4, 6] },
  'conical-pendulum-rest': { mode: 'conical-pendulum', omega: 1.0, L: 1.5, restCone: true }
};

const id = process.argv[2];
const spec = cases[id];
assert.ok(spec, `Unknown M07 preset: ${id}`);

const dist = 'apps/web/dist';
const out = `artifacts/chat-m07-strict/${id}`;
fs.mkdirSync(out, { recursive: true });
const hash = b => createHash('sha256').update(b).digest('hex');
const source = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const build = JSON.parse(fs.readFileSync(`${dist}/t02-build-provenance.json`, 'utf8'));
assert.equal(build.source, '988cefccfd86c8456f0ef1db09c98e33935450c5');
const changed=execFileSync('git',['diff','--name-only',build.source,source],{encoding:'utf8'}).trim().split('\n').filter(Boolean);
assert.ok(changed.every(p=>p.startsWith('docs/')||['CHAT_SESSION_HANDOFF.md','scripts/requalification-chat-m06.mjs','.github/workflows/v4-chat-m06-exact-matrix.yml','.github/workflows/v4-chat-t02-m06.yml','scripts/requalification-chat-m07-strict.mjs','.github/workflows/v4-chat-m07-strict.yml'].includes(p)),'runtime source differs '+changed);
const walk = p =>
  fs
    .readdirSync(p, { withFileTypes: true })
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
    .flatMap(e => {
      const f = path.join(p, e.name);
      return e.isDirectory() ? walk(f) : e.name === 't02-build-provenance.json' ? [] : [[path.relative(dist, f), hash(fs.readFileSync(f))]];
    });
assert.equal(build.distSha256, hash(JSON.stringify(walk(dist))));
assert.equal(build.indexSha256, hash(fs.readFileSync(`${dist}/index.html`)));

const report = { source, build, id, mode: spec.mode, frames: [], photos: {}, matrix: [], errors: [], outside: [], status: 'NOT_SIGNED' };
const { server, origin } = await startDistServer();
let browser, context, page;

try {
  browser = await launchBrowser();
  report.browser = browser.version();
  context = await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: 'zh-CN', serviceWorkers: 'block', recordVideo: { dir: `${out}/video`, size: { width: 1280, height: 720 } } });
  page = await context.newPage();
  await page.addInitScript(installPaint);
  page.on('pageerror', e => report.errors.push(e.message));
  page.on('request', req => {
    if (/^https?:/.test(req.url()) && !req.url().startsWith(`${origin}/`)) report.outside.push(req.url());
  });

  const settle = () =>
    page.evaluate(async () => {
      await document.fonts.ready;
      await new Promise(requestAnimationFrame);
      await new Promise(requestAnimationFrame);
    });
  const peek = () => page.evaluate(() => window.pfM07Peek());
  const visible = testid => page.locator(`[data-testid="${testid}"]:visible`);
  const enter = async () => {
    await page.getByTestId('btn-fullscreen-speech').click();
    await settle();
  };
  const exit = async () => {
    await page.getByTestId('btn-exit-fullscreen-speech').click();
    await settle();
  };
  const snap = async tag => {
    const p = await peek();
    assert.ok(p && p.paint.strokeCount > 0 && p.paint.texts.length >= 3, `${tag} missing actual canvas paint`);
    const f = `${tag}.png`;
    report.photos[f] = hash(await page.screenshot({ path: `${out}/${f}` }));
    const overlaps = (a, b) => Math.min(a.r, b.r) - Math.max(a.l, b.l) > 2 && Math.min(a.b, b.b) - Math.max(a.u, b.u) > 2;
    const issues = [];
    for (const q of p.paint.texts) {
      if (q.l < 0 || q.u < 0 || q.r > p.css[0] || q.b > p.css[1]) issues.push([q.t, 'clip']);
      for (const o of p.overlays) if (overlaps(q, o)) issues.push([q.t, o.id]);
    }
    for (let i = 0; i < p.paint.texts.length; i++) {
      for (let j = i + 1; j < p.paint.texts.length; j++) {
        if (overlaps(p.paint.texts[i], p.paint.texts[j])) issues.push([p.paint.texts[i].t, p.paint.texts[j].t]);
      }
    }
    const ownership=[];
    if(spec.mode==='turntable-dual'){
      const radiusCaption='实时 rA='+p.state.rA.toFixed(2)+' m · rB='+p.state.rB.toFixed(2)+' m';
      if(!p.paint.texts.some(q=>q.t===radiusCaption))issues.push(['missing actual radius caption',radiusCaption]);
      if(!p.paint.texts.some(q=>q.t==='初始半径下静态可行域 · f,T–ω²'))issues.push(['missing static reference geometry caption']);
      const v=p.view,mark=1+Math.max(0,Math.min(.56,(Math.min(v.width/1600,v.height/850)-1)*.4));
      const ppm=.24*Math.min(v.width,v.height)*v.scale;
      for(const k of ['A','B']){
        const q=p.paint.texts.find(q=>q.t===k);
        if(!q){issues.push(['missing block identity',k]);continue;}
        const anchor=[.45*v.width+v.offsetX+p.state['x'+k]*ppm,.5*v.height+v.offsetY-p.state['y'+k]*ppm];
        const dist=Math.hypot(q.center[0]-anchor[0],q.center[1]-anchor[1]);
        const leader=p.paint.leaders.find(l=>Math.hypot(l.points[0][0]-anchor[0],l.points[0][1]-anchor[1])<2&&Math.hypot(l.points[1][0]-q.center[0],l.points[1][1]-q.center[1])<Math.hypot(q.r-q.l,q.b-q.u)/2+15*mark);
        if(dist>38*mark+1&&!leader)issues.push(['unanchored block identity',k,dist]);
        ownership.push({block:k,dist,leader:!!leader});
      }
    }
    return { ...p, issues, ownership, file: f };
  };

  await page.goto(`${origin}/PhysForge/?model=mech-conical-turntable`);
  await page.getByTestId('preset-select').waitFor();
  await selectPreset(page, id, true);
  await page.waitForFunction(m => {
    const s = window.pfM07Peek()?.state;
    return s && s.t === 0 && s.mode === m;
  }, spec.mode);
  await settle();

  report.initial = await snap('compact-start-workbench');
  await enter();
  report.motionStart = await snap('compact-start-fullscreen');
  const start = report.motionStart.state;
  assert.equal(start.t, 0);

  await page.evaluate(() => {
    window.pfM07Frames = [];
    const tick = () => {
      const p = window.pfM07Peek();
      const a = window.pfM07Frames;
      if (p && (!a.length || a.at(-1).state.t !== p.state.t)) {
        a.push({ state: p.state, view: p.view, strokeCount: p.paint.strokeCount, textCount: p.paint.texts.length, wallMs: p.wallMs });
      }
      window.pfM07RAF = requestAnimationFrame(tick);
    };
    tick();
  });

  if (spec.breakout) {
    await visible('btn-play-pause').click();
    await page.waitForFunction(() => window.pfM07Peek()?.state.terminal === 1, null, { timeout: 30000 });
    await settle();
    report.motionEnd = await snap('compact-post-event-fullscreen');
    assert.equal(report.motionEnd.issues.length,0,'breakout terminal label ownership '+JSON.stringify(report.motionEnd.issues));
    report.frames = await page.evaluate(() => {
      cancelAnimationFrame(window.pfM07RAF);
      return window.pfM07Frames;
    });
    const last = report.motionEnd.state;
    assert.ok(report.frames.length >= 15);
    near(last.t, 1.03331744326271, 1e-7, 'breakout terminal time');
    near(last.rA, 2.6, 1e-8, 'breakout rA');
    near(last.rB, 2.5757195066690546, 1e-7, 'breakout rB');
    near(last.heat, 25.779116693071362, 1e-5, 'breakout heat');
    near(last.diskWork, 31.11955606419061, 1e-5, 'breakout diskWork');
    for (const { state: s } of report.frames) {
      relNear(s.actualSeparation, 2.1, 1e-8, 'breakout separation');
      near(s.energyResidual, 0, 1e-5, 'breakout energy ledger');
      assert.equal(s.slippingOut, 1);
    }
    await exit();
    await page.getByTestId('btn-step').click();
    await settle();
    assert.deepEqual((await peek()).state, last, 'breakout terminal lock');
    report.motionReturn = await snap('compact-post-event-workbench');
  } else if (spec.steadyCone) {
    const P = (2 * Math.PI) / spec.omega;
    await visible('btn-play-pause').click();
    await page.waitForFunction(t => window.pfM07Peek()?.state.t >= t, P + 0.04, { timeout: 20000 });
    await visible('btn-play-pause').click();
    await settle();
    report.motionEnd = await snap('compact-post-event-fullscreen');
    report.frames = await page.evaluate(() => {
      cancelAnimationFrame(window.pfM07RAF);
      return window.pfM07Frames;
    });
    assert.ok(report.frames.length >= 20, `insufficient cone cycle samples: ${report.frames.length}`);
    for (const { state: s } of report.frames) checkCone(s, spec.omega, spec.L);
    checkCone(report.motionEnd.state, spec.omega, spec.L);
    await exit();
    report.motionReturn = await snap('compact-post-event-workbench');
  } else {
    // Full physical revolution for co-rotating disk, representative stationary hold for rest cone.
    await page.evaluate(t=>{window.pfM07Target=t},spec.restCone?1.1:2*Math.PI/spec.omega+.04);
    await visible('btn-play-pause').click();
    await page.waitForFunction(() => window.pfM07Peek()?.state.t >= window.pfM07Target, null, { timeout: 20000 });
    await visible('btn-play-pause').click();
    await settle();
    report.motionEnd = await snap('compact-post-event-fullscreen');
    report.frames = await page.evaluate(() => {
      cancelAnimationFrame(window.pfM07RAF);
      return window.pfM07Frames;
    });
    assert.ok(report.frames.length >= 15);
    for (const { state: s } of report.frames) {
      if (spec.restCone) {
        checkCone(s, spec.omega, spec.L);
      } else {
        const x = expectedStatic(spec.omega, 0.3, spec.m);
        assert.equal(s.slippingOut, 0);
        relNear(s.tensionN, x.lo, 2e-7, 'static T');
        relNear(s.frictionAN, x.k[0] - x.lo, 2e-7, 'static fA');
        relNear(s.frictionBN, x.k[1] - x.lo, 2e-7, 'static fB');
        relNear(s.actualSeparation, spec.m.a + spec.m.b, 1e-8, 'co-rotation rope');
      }
    }
    await exit();
    report.motionReturn = await snap('compact-post-event-workbench');
  }

  const jumps = report.frames.slice(1).map((f, i) => {
    const prev = report.frames[i];
    return {
      px: Math.hypot(f.view.offsetX - prev.view.offsetX, f.view.offsetY - prev.view.offsetY),
      scale: f.view.scale / prev.view.scale
    };
  });
  report.camera = {
    maxPan: Math.max(0, ...jumps.map(j => j.px)),
    largeJumps: jumps.filter(j => j.px > 10),
    maxScaleChange: Math.max(0, ...jumps.map(j => Math.abs(j.scale - 1)))
  };
  assert.equal(report.camera.largeJumps.length, 0, `unexpected camera jumps: ${JSON.stringify(report.camera)}`);
  assert.ok(report.camera.maxScaleChange < 1e-9, `unexpected scale drift: ${JSON.stringify(report.camera)}`);

  const video = page.video();
  await page.close();
  await context.close();
  context = null;
  const videoPath = await video.path();
  report.video = { file: path.relative(out, videoPath), sha256: hash(fs.readFileSync(videoPath)), size: fs.statSync(videoPath).size };

  // Second browser context: clean state matrix + parameter sweeps + zoom/pan/reset/layers/FBD
  context = await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: 'zh-CN', serviceWorkers: 'block' });
  await context.addInitScript(installPaint);
  page = await context.newPage();
  page.on('pageerror', e => report.errors.push(e.message));
  page.on('request', req => {
    if (/^https?:/.test(req.url()) && !req.url().startsWith(`${origin}/`)) report.outside.push(req.url());
  });

  const setTheme = async target => {
    if ((await page.locator('html').getAttribute('data-theme')) === target) return;
    const menu = page.getByTestId('btn-tools-menu');
    if (!(await page.getByTestId('tools-menu').isVisible())) await menu.click();
    await page.getByTestId('btn-theme').click();
    await page.waitForFunction(t => document.documentElement.dataset.theme === t, target);
    if (await page.getByTestId('tools-menu').isVisible()) await menu.click();
    await settle();
  };

  await page.goto(`${origin}/PhysForge/?model=mech-conical-turntable`);
  await page.getByTestId('preset-select').waitFor();
  await selectPreset(page, id, true);
  await settle();

  const targetT = spec.breakout ? 0.45 : spec.steadyCone ? ((2 * Math.PI) / spec.omega) * 0.35 : 0.6;
  if (!spec.restCone) {
    await visible('btn-play-pause').click();
    await page.waitForFunction(t => window.pfM07Peek()?.state.t >= t, targetT, { timeout: 20000 });
    await visible('btn-play-pause').click();
    await settle();
  }
  const frozen = (await peek()).state;

  for (const [w, h] of [[1280, 720], [1920, 1080], [2560, 1440], [3840, 2160]]) {
    await page.setViewportSize({ width: w, height: h });
    await settle();
    for (const theme of ['chalkboard', 'projector']) {
      await setTheme(theme);
      assert.deepEqual((await peek()).state, frozen);
      const a = await snap(`${w}-${theme}-workbench`);
      report.matrix.push({ file: a.file, viewport: [w, h], theme, mode: 'workbench', issues: a.issues, texts: a.paint.texts.length,ownership:a.ownership,leaders:a.paint.leaders.length });
      await enter();
      assert.deepEqual((await peek()).state, frozen);
      const b = await snap(`${w}-${theme}-fullscreen`);
      report.matrix.push({ file: b.file, viewport: [w, h], theme, mode: 'fullscreen', issues: b.issues, texts: b.paint.texts.length,ownership:b.ownership,leaders:b.paint.leaders.length });
      await exit();
      assert.deepEqual((await peek()).state, frozen);
    }
  }
  assert.equal(report.matrix.length, 16);
  const matrixIssues = report.matrix.filter(m => m.issues.length > 0);
  assert.equal(matrixIssues.length, 0, `matrix label/overlay issues: ${JSON.stringify(matrixIssues)}`);

  await page.setViewportSize({ width: 1280, height: 720 });
  await setTheme('chalkboard');
  await settle();

  // Zoom, pan, reset view
  const camera0 = await peek();
  const canvas = page.getByTestId('simulation-canvas');
  const box = await canvas.boundingBox();
  const mx = box.x + box.width * 0.35;
  const my = box.y + box.height * 0.45;
  await page.mouse.move(mx, my);
  await page.mouse.wheel(0, -300);
  await settle();
  const zoom = await peek();
  assert.ok(zoom.view.scale > camera0.view.scale);
  await page.mouse.move(mx, my);
  await page.mouse.down();
  await page.mouse.move(mx + 42, my + 28, { steps: 6 });
  await page.mouse.up();
  await settle();
  const pan = await peek();
  assert.ok(Math.hypot(pan.view.offsetX - zoom.view.offsetX, pan.view.offsetY - zoom.view.offsetY) > 25);
  assert.equal(pan.auto, 'false');
  assert.deepEqual(pan.state, frozen);

  await page.getByTestId('btn-reset-view').click();
  await settle();
  const recovered = await peek();
  assert.equal(recovered.auto, 'true');
  assert.deepEqual(recovered.state, frozen);

  // Layer toggles & fullscreen FBD
  const forceLayer = page.getByRole('checkbox', { name: '实际受力矢量（同力标尺）', exact: true });
  if (!(await forceLayer.isVisible())) await page.getByText('更多参数与图层', { exact: false }).first().click();
  await forceLayer.uncheck();
  await settle();
  await forceLayer.check();
  await settle();
  assert.deepEqual((await peek()).state, frozen);

  await enter();
  const fbdBtn = page.getByTestId('btn-stage-fbd');
  const prevFbd = await fbdBtn.getAttribute('aria-pressed');
  if (prevFbd !== 'true') await fbdBtn.click();
  await settle();
  const fbdSnap = await snap('compact-fbd');
  assert.equal(await fbdBtn.getAttribute('aria-pressed'), 'true');
  assert.equal(fbdSnap.issues.length,0,'integrated FBD label collision '+JSON.stringify(fbdSnap.issues));
  const forceLabels=fbdSnap.paint.texts.filter(q=>/^(mg|T|T \(投影\)|T_A|T_B|f_A|f_B|F合 \(投影\)) = /.test(q.t));
  assert.ok(forceLabels.length>=1,'FBD numeric labels missing');
  assert.equal(new Set(forceLabels.map(q=>q.t.split(' = ')[0])).size,forceLabels.length,'duplicate FBD forces');
  assert.ok(!fbdSnap.paint.texts.some(q=>/^(mg|T_A|T_B|f_A|f_B|F合 \(投影\))$/.test(q.t)),'duplicated native force labels');
  if (prevFbd !== 'true') await fbdBtn.click();
  await settle();
  await exit();
  if(!(await forceLayer.isVisible()))await page.getByText('更多参数与图层',{exact:false}).first().click();
  await forceLayer.uncheck();await settle();
  await enter();await fbdBtn.click();await settle();
  const fbdOnly=await snap('compact-fbd-only');
  assert.equal(fbdOnly.issues.length,0,'FBD-only collision '+JSON.stringify(fbdOnly.issues));
  assert.deepEqual(fbdOnly.paint.texts.filter(q=>/^(mg|T|T \(投影\)|T_A|T_B|f_A|f_B|F合 \(投影\)) = /.test(q.t)).map(q=>q.t),forceLabels.map(q=>q.t));
  assert.deepEqual(fbdOnly.state,frozen);await fbdBtn.click();await exit();
  if(!(await forceLayer.isVisible()))await page.getByText('更多参数与图层',{exact:false}).first().click();
  await forceLayer.check();await settle();

  // Preset-specific parameter / threshold / edge checks
  await selectPreset(page, id, true);
  await settle();
  if (spec.sweep) {
    const swept = [];
    const slider = page.getByTestId('param-slider-omega');
    for (const w of spec.sweep) {
      await slider.fill(String(w));
      await settle();
      const s = (await peek()).state;
      const x = expectedStatic(w, 0.3, spec.m);
      relNear(s.staticTMin, x.lo);
      relNear(s.staticTMax, x.hi);
      assert.equal(s.slippingOut, +!x.ok);
      if (x.ok) {
        relNear(s.tensionN, x.lo);
        relNear(s.frictionAN, x.k[0] - x.lo);
        relNear(s.frictionBN, x.k[1] - x.lo);
      }
      if (!x.D) {
        assert.ok(!('omega2' in s) && !('omega3' in s));
        assert.match(await page.getByTestId('turntable-omega3').innerText(), /不存在/);
      }
      swept.push({ w, slippingOut: s.slippingOut, fA: s.frictionAN, fB: s.frictionBN });
    }
    if (id === 'turntable-friction-flip') assert.ok(swept.some(q => q.slippingOut === 0 && q.fA > 0) && swept.some(q => q.slippingOut === 0 && q.fA < 0));
    if (id === 'turntable-a-dominant') assert.ok(swept.some(q => q.slippingOut === 0 && q.fB > 0) && swept.some(q => q.slippingOut === 0 && q.fB < 0));
    if (id === 'turntable-balanced') assert.ok(swept.every(q => q.slippingOut === 0));
    report.sweep = swept;
  } else if (spec.restCone) {
    const slider = page.getByTestId('param-slider-omega');
    for (const w of [2.5, 2.6]) {
      await slider.fill(String(w));
      await settle();
      checkCone((await peek()).state, w, spec.L);
    }
  } else if (spec.breakout) {
    const muSlider = page.getByTestId('param-slider-mu');
    if (!(await muSlider.isVisible())) await page.getByText('更多参数与图层', { exact: false }).first().click();
    await muSlider.fill('0');
    await settle();
    await visible('btn-play-pause').click();
    await page.waitForFunction(() => window.pfM07Peek()?.state.terminal === 1, null, { timeout: 20000 });
    await settle();
    const mu0End = (await peek()).state;
    near(mu0End.heat, 0, 1e-12, 'mu=0 heat');
    near(mu0End.diskWork, 0, 1e-12, 'mu=0 work');
    near(Math.max(mu0End.rA, mu0End.rB), 2.6, 1e-8, 'mu=0 edge');
    report.mu0End = mu0End;
  }

  report.interaction = {
    zoom: zoom.view,
    pan: pan.view,
    recovered: recovered.view,
    fbdIssues: fbdSnap.issues
  };

  // Actual independent compact viewport, physical handle and layer checks.
  report.strictSupplement={failures:[],layers:[]};
  const strictCase=async(name,fn)=>{try{await fn()}catch(e){report.strictSupplement.failures.push({name,error:String(e.stack||e)});try{const f='strict-'+name+'-failure.png';report.photos[f]=hash(await page.screenshot({path:out+'/'+f}));}catch{}}};
  const reset=async()=>{await selectPreset(page,id,true);await page.waitForFunction(()=>window.pfM07Peek()?.state.t===0);await settle();};
  const photo=async name=>{const f=name+'.png';report.photos[f]=hash(await page.screenshot({path:out+'/'+f}));};
  await strictCase('compact',async()=>{
    await context.close();context=await browser.newContext({viewport:{width:1024,height:spec.restCone?768:576},deviceScaleFactor:2,locale:'zh-CN',serviceWorkers:'block'});
    await context.addInitScript(installPaint);page=await context.newPage();
    page.on('pageerror',e=>report.errors.push(e.message));page.on('request',req=>{if(/^https?:/.test(req.url())&&!req.url().startsWith(origin+'/'))report.outside.push(req.url())});
    await page.goto(origin+'/PhysForge/?model=mech-conical-turntable');await page.getByTestId('preset-select').waitFor();await reset();
    const a=await snap('strict-compact-initial-workbench');await enter();const b=await snap('strict-compact-initial-fullscreen');assert.deepEqual(a.state,b.state);
    await visible('btn-play-pause').click();
    if(spec.breakout)await page.waitForFunction(()=>window.pfM07Peek()?.state.terminal===1);
    else {await page.waitForFunction(t=>window.pfM07Peek()?.state.t>=t,spec.restCone?.4:.65);await visible('btn-play-pause').click();}
    await settle();const c=await snap('strict-compact-event-fullscreen');await exit();const d=await snap('strict-compact-event-workbench');assert.deepEqual(c.state,d.state);
    const issues=[...a.issues,...b.issues,...c.issues,...d.issues];report.strictSupplement.compact={initial:a.state,end:c.state,issues};assert.deepEqual(issues,[],'compact text/overlay intersections');
  });
  await strictCase('handle',async()=>{
    await page.setViewportSize({width:1280,height:720});await reset();
    const e=page.getByTestId('simulation-canvas'),q=await peek(),v=q.view,k=.24*Math.min(v.width,v.height)*v.scale,box=await e.boundingBox();
    const cone=spec.mode==='conical-pendulum',x=cone?q.state.xA:q.state.xB,y=cone?q.state.yA:q.state.yB,oy=cone?1.1:0;
    const startLength=Math.hypot(x,y-oy),newLength=1.7;
    const point=(xx,yy)=>({x:box.x+.45*v.width+v.offsetX+xx*k,y:box.y+.5*v.height+v.offsetY-yy*k});
    const at=point(x,y),target=point(x*newLength/startLength,oy+(y-oy)*newLength/startLength);
    await page.mouse.move(at.x,at.y);await settle();await photo('strict-handle-before');assert.equal(await e.evaluate(c=>c.style.cursor),'pointer','physical handle not hit');
    await page.mouse.down();await page.mouse.move(target.x,target.y,{steps:5});await page.mouse.up();await settle();
    const after=await peek(),slider=page.getByTestId('param-slider-'+(cone?'pendulumLength':'radiusB'));
    near(Number(await slider.inputValue()),newLength,1e-9,'actual dragged slider');near(cone?after.state.ropeLength:after.state.rB,newLength,1e-8,'actual geometry');assert.equal(after.state.t,0);
    report.strictSupplement.handle={initial:q.state,after:after.state};await page.mouse.move(1,1);await settle();await photo('strict-handle-after');
  });
  await strictCase('layers',async()=>{
    await reset();
    const labels=['实际圆盘 / 摆线与俯视','实际受力矢量（同力标尺）','几何与相对速度构造','静态可行域 f,T–ω² 图'];
    if(!await page.getByRole('checkbox',{name:labels[0],exact:true}).isVisible())await page.getByText('更多参数与图层',{exact:false}).first().click();
    await page.mouse.move(1,1);await settle();const e=page.getByTestId('simulation-canvas'),png=()=>e.evaluate(c=>c.toDataURL('image/png')),initial=await peek(),before=await png();
    for(const [i,label] of labels.entries()){
      const cb=page.getByRole('checkbox',{name:label,exact:true}),was=await cb.isChecked();await cb.setChecked(!was);await page.mouse.move(1,1);await settle();const toggled=await peek(),changed=await png();
      assert.deepEqual(toggled.state,initial.state);assert.deepEqual(toggled.view,initial.view);
      const applicable=!(spec.mode==='conical-pendulum'&&i===3)&&!(spec.restCone&&i===2);
      if(applicable)assert.notEqual(changed,before,'applicable layer did not change paint '+label);else assert.equal(changed,before,'inapplicable layer changed paint '+label);
      await photo('strict-layer-'+i+'-toggled');await cb.setChecked(was);await page.mouse.move(1,1);await settle();const restored=await peek();
      assert.deepEqual(restored.state,initial.state);assert.deepEqual(restored.view,initial.view);assert.equal(await png(),before,'layer restore differs '+label);report.strictSupplement.layers.push({label,applicable,restored:true});
    }
    await photo('strict-layers-restored');
  });
  assert.deepEqual(report.strictSupplement.failures,[],'strict supplement failures');

  assert.deepEqual(report.errors, []);
  assert.deepEqual(report.outside, []);
  report.status = 'CAPTURED_PHYSICS_TRANSITION_MATRIX_READY_FOR_EYE_REVIEW';
} finally {
  fs.writeFileSync(`${out}/report.json`, `${JSON.stringify(report, null, 2)}\n`);
  await context?.close();
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
