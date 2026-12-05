import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { startDistServer, launchBrowser, selectPreset } from './visual-audit.mjs';

const installPaint = () => {
  const proto = CanvasRenderingContext2D.prototype;
  const paints = new WeakMap(), paths = new WeakMap();
  const isCanvas = c => c?.dataset?.testid === 'simulation-canvas';
  // Record the actual canvas paths, not an engine reconstruction. The pill
  // background has a rounded rectangle path; arrow shafts have one line and
  // arrowheads one triangle. All coordinates are CSS-local.
  const vectorColors=new Set(['#0369a1','#166534','#9d174d','#38bdf8','#4ade80','#f472b6']);
  for(const op of ['beginPath','moveTo','lineTo','quadraticCurveTo','arc','ellipse','rect','roundRect','bezierCurveTo','closePath']){
    const original=proto[op];
    if(typeof original!=='function')continue;
    proto[op]=function(...a){
      if(isCanvas(this.canvas)){
        if(op==='beginPath')paths.set(this,{points:[],curved:false,moves:0});
        else{
          const q=paths.get(this);
          if(q){
            const m=this.getTransform(),b=this.canvas.getBoundingClientRect(),sx=b.width/this.canvas.width,sy=b.height/this.canvas.height;
            const add=(x,y)=>q.points.push([(m.a*x+m.c*y+m.e)*sx,(m.b*x+m.d*y+m.f)*sy]);
            if(op==='moveTo'){q.moves++;add(a[0],a[1]);}
            else if(op==='lineTo')add(a[0],a[1]);
            else if(op==='quadraticCurveTo'){q.curved=true;add(a[0],a[1]);add(a[2],a[3]);}
            else if(op==='roundRect'){q.curved=true;q.roundRect=true;add(a[0],a[1]);add(a[0]+a[2],a[1]+a[3]);}
            else if(op==='closePath')q.closed=true;
            else q.curved=true;
          }
        }
      }
      return original.apply(this,a);
    };
  }
  for (const op of ['fillRect', 'stroke', 'fill', 'fillText']) {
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
          paints.set(c, { texts: [], arrows: [], structures: [], pendingPill: null, panelBox:null, strokeCount: 0, fillCount: 0 });
        }
        const p = paints.get(c);
        if (p) {
          const q=paths.get(this);
          if (op === 'stroke'){
            p.strokeCount += 1;
            const col=String(this.strokeStyle).toLowerCase();
            if(q&&!q.curved&&q.moves===1&&q.points.length>=2&&(['#334155','#cbd5e1'].includes(col)||(q.points.length>2&&vectorColors.has(col)))){
              p.structures.push({points:q.closed?[...q.points,q.points[0]]:q.points.slice(),pad:Math.max(1,this.lineWidth*Math.hypot(m.a,m.b)*sx/2),kind:'structure'});
            }
            if(q&&!q.curved&&q.moves===1&&q.points.length===2&&vectorColors.has(col)){
              p.arrows.push({points:q.points.slice(),pad:Math.max(1,this.lineWidth*Math.hypot(m.a,m.b)*sx/2),kind:'shaft'});
            }
          }
          if (op === 'fill'){
            p.fillCount += 1;
            const color=String(this.fillStyle).replace(/\s/g,'').toLowerCase();
            if(q?.roundRect&&q.points.length===2&&['rgba(241,245,249,0.72)','rgba(15,23,42,0.52)'].includes(color))p.panelBox=box(q.points);
            p.pendingPill=q&&q.curved&&q.points.length>=8&&['rgba(248,250,252,0.88)','rgba(15,23,42,0.84)'].includes(color)?box(q.points):null;
            if(q&&!q.curved&&q.moves===1&&q.points.length===3&&vectorColors.has(color))p.arrows.push({points:q.points.slice(),pad:0,kind:'head'});
          }
          if (op === 'fillText') {
            const [t, x, y] = a;
            const mt = this.measureText(t);
            const leftOff = this.textAlign === 'center' ? mt.actualBoundingBoxLeft || mt.width / 2 : this.textAlign === 'right' ? mt.width : mt.actualBoundingBoxLeft;
            const rightOff = this.textAlign === 'center' ? mt.actualBoundingBoxRight || mt.width / 2 : this.textAlign === 'right' ? 0 : mt.actualBoundingBoxRight || mt.width;
            const asc = mt.actualBoundingBoxAscent || 10;
            const desc = mt.actualBoundingBoxDescent || 4;
            p.texts.push({
              t: String(t),
              font: this.font,
              pill:p.pendingPill,
              ...box([
                point(x - leftOff, y - asc),
                point(x + rightOff, y - asc),
                point(x - leftOff, y + desc),
                point(x + rightOff, y + desc)
              ])
            });
            p.pendingPill=null;
          }
        }
      }
      return original.apply(this, a);
    };
  }
  window.pfM03Peek = () => {
    const c = document.querySelector('[data-testid=simulation-canvas]');
    if (!c || !c.dataset.constrainedRendered || !paints.has(c)) return null;
    const b = c.getBoundingClientRect();
    const p = paints.get(c);
    const overlays = Array.from(
      document.querySelectorAll('[data-testid=fullscreen-title],[data-testid=fullscreen-formula],[data-testid=fullscreen-controls],[data-testid=right-control-panel],[data-testid=floating-scope-dock]')
    )
      .filter(n => n.getClientRects().length)
      .map(n => {
        const q = n.getBoundingClientRect();
        return { id: n.dataset.testid, l: q.left - b.left, r: q.right - b.left, u: q.top - b.top, b: q.bottom - b.top };
      });
    return {
      state: JSON.parse(c.dataset.constrainedRendered),
      view: JSON.parse(c.dataset.constrainedViewport),
      auto: c.dataset.constrainedAutoFit,
      paint: p,
      overlays,
      css: [b.width, b.height],
      viewport: [innerWidth, innerHeight],
      theme: document.documentElement.dataset.theme,
      wallMs: performance.now()
    };
  };
};

const rad = d => (d * Math.PI) / 180;
const near = (a, b, tol, msg) => assert.ok(Number.isFinite(a) && Math.abs(a - b) <= tol, `${msg}: ${JSON.stringify({ a, b, tol })}`);

const boatL0 = 1.8 / Math.sin(rad(25));
const boatLimit = 1.8 / Math.sin(rad(80));
const ladderY0 = 3.0 * Math.sin(rad(55));
const dualL0 = 3.0 / (2 * Math.cos(rad(45)));

const cases = {
  'boat-dock-winch': {
    mode: 'rope-pull-boat',
    T: (boatL0 - boatLimit) / 1.5,
    hasMass: true,
    check: s => {
      const L = boatL0 - 1.5 * s.t;
      const x = Math.sqrt(L * L - 1.8 ** 2);
      near(s.xA, x, 1e-7, 'boat xA');
      near(s.yA, 0, 1e-8, 'boat yA');
      near(s.vAx, (-1.5 * L) / x, 1e-6, 'boat vAx');
      near(s.accelBoatMag, (1.5 ** 2 * 1.8 ** 2) / x ** 3, 2e-5, 'boat accel');
      if (s.terminal) near(s.angleDeg, 80, 1e-6, 'boat terminal angle');
    }
  },
  'ladder-sliding-wall': {
    mode: 'ladder-wall',
    T: ladderY0 / 1.0,
    hasMass: false,
    check: s => {
      const y = ladderY0 - 1.0 * s.t;
      const x = Math.sqrt(9 - y * y);
      near(s.yA, y, 1e-8, 'ladder yA');
      near(s.xB, x, 1e-8, 'ladder xB');
      near(s.vAy, -1, 1e-9, 'ladder vAy');
      near(s.vBx, y / x, 1e-8, 'ladder vBx');
      if (s.terminal) near(s.yA, 0, 1e-8, 'ladder terminal yA');
    }
  },
  'wedge-vertical-rod': {
    mode: 'wedge-rod',
    T: (0.75 * 2.0) / 2.0,
    hasMass: false,
    check: s => {
      const tanA = Math.tan(rad(37));
      near(s.xA, 2.0 * s.t, 1e-8, 'wedge xA');
      near(s.yB, (2.0 - 1.5 + 2.0 * s.t) * tanA, 1e-8, 'rod yB');
      near(s.vAx, 2.0, 1e-9, 'wedge vAx');
      near(s.vBy, 2.0 * tanA, 1e-9, 'rod vBy');
      if (s.terminal) near(s.xA, s.xB, 1e-8, 'wedge terminal contact');
    }
  },
  'dual-rope-asymmetric': {
    mode: 'dual-rope-pull',
    T: (2 * dualL0 - 3.06) / 2.4,
    hasMass: true,
    check: s => {
      const l1 = dualL0 - 1.5 * s.t;
      const l2 = dualL0 - 0.9 * s.t;
      near(Math.hypot(s.xA, s.yA), l1, 1e-8, 'dual l1');
      near(Math.hypot(s.xA - 3, s.yA), l2, 1e-8, 'dual l2');
      near((-s.xA * s.vAx - s.yA * s.vAy) / l1, 1.5, 1e-8, 'dual proj1');
      near(((3 - s.xA) * s.vAx - s.yA * s.vAy) / l2, 0.9, 1e-8, 'dual proj2');
      if (s.terminal) {
        near(l1 + l2 - 3, 0.06, 1e-8, 'dual terminal margin');
        assert.ok(s.yA < -0.15, 'dual below line');
      }
    }
  }
};

const id = process.argv[2];
const spec = cases[id];
assert.ok(spec, `Unknown M03 preset: ${id}`);

const dist = 'apps/web/dist';
const out = `artifacts/chat-hydrogen-m03/${id}`;
fs.mkdirSync(out, { recursive: true });
const hash = b => createHash('sha256').update(b).digest('hex');
const source = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const build = JSON.parse(fs.readFileSync(`${dist}/t02-build-provenance.json`, 'utf8'));
assert.equal(build.source, source);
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

const report = { source, build, id, spec: { mode: spec.mode, T: spec.T }, frames: [], photos: {}, matrix: [], errors: [], outside: [], status: 'NOT_SIGNED' };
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
  const peek = () => page.evaluate(() => window.pfM03Peek());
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
    const hit=(a,b,rect,pad)=>{
      // Liang-Barsky clipping against the actual opaque label background.
      let lo=0,hi=1;
      for(const [i,min,max] of [[0,rect.l-pad,rect.r+pad],[1,rect.u-pad,rect.b+pad]]){
        const d=b[i]-a[i];
        if(Math.abs(d)<1e-9){if(a[i]<min||a[i]>max)return false;continue;}
        let u=(min-a[i])/d,v=(max-a[i])/d;
        if(u>v)[u,v]=[v,u];lo=Math.max(lo,u);hi=Math.min(hi,v);
        if(lo>hi)return false;
      }
      return true;
    };
    const strokeIssues=[];
    for(const q of p.paint.texts.filter(q=>q.pill)){
      for(const arrow of p.paint.arrows){
        const pts=arrow.kind==='head'?[...arrow.points,arrow.points[0]]:arrow.points;
        if(pts.slice(1).some((b,i)=>hit(pts[i],b,q.pill,arrow.pad)))strokeIssues.push([q.t,arrow.kind]);
      }
    }
    for(const issue of strokeIssues)issues.push(['label covers vector',...issue]);
    const structureIssues=[];
    for(const q of p.paint.texts.filter(q=>q.pill))for(const line of p.paint.structures){
      if(line.points.slice(1).some((b,i)=>hit(line.points[i],b,q.pill,line.pad)))structureIssues.push([q.t,'structure']);
    }
    for(const issue of structureIssues)issues.push(['label covers physical line',...issue]);
    // Semantic title order is independent of raw no-overlap. A header that
    // jumped to another row (or outside its container) is also a failure.
    const panelIssues=[];
    if(p.paint.panelBox){
      const groups={
       'rope-pull-boat':['船沿绳投影（收绳速率）'],
       'ladder-wall':['上端沿杆投影','下端沿杆投影'],
       'wedge-rod':['斜面材料点法向投影','竖杆接触点法向投影'],
       'dual-rope-pull':['左绳投影（左收绳速率）','右绳投影（右收绳速率）']
      }[spec.mode];
      const texts=p.paint.texts;
      const header=texts.find(q=>q.t==='速度空间 · 同帧统一比例');
      const values=texts.filter(q=>/^v[∥ₙ]=/.test(q.t)).sort((a,b)=>a.u-b.u);
      const ordered=[header,...groups.flatMap((g,i)=>[texts.find(q=>q.t===g),values[i]])];
      if(ordered.some(q=>!q||!q.pill)||values.length!==groups.length)panelIssues.push(['missing semantic row',ordered.map(q=>q?.t),values.length]);
      else{
        const pb=p.paint.panelBox;
        for(const q of ordered){
          const b=q.pill;
          if(b.l<pb.l-2||b.r>pb.r+2||b.u<pb.u-2||b.b>pb.b+2)panelIssues.push(['outside velocity panel',q.t,b,pb]);
        }
        for(let i=1;i<ordered.length;i++)if(ordered[i].pill.u<ordered[i-1].pill.b-1)panelIssues.push(['semantic row order',ordered[i-1].t,ordered[i].t]);
      }
    }
    for(const issue of panelIssues)issues.push(['panel layout',...issue]);
    return { ...p, issues, strokeIssues, structureIssues, panelIssues, file: f };
  };

  await page.goto(`${origin}/PhysForge/?model=mech-constrained-velocity`);
  await page.getByTestId('preset-select').waitFor();
  await selectPreset(page, id, true);
  await page.waitForFunction(m => {
    const s = window.pfM03Peek()?.state;
    return s && s.t === 0 && s.mode === m && s.terminal === 0;
  }, spec.mode);
  await settle();

  report.initial = await snap('compact-start-workbench');
  await enter();
  report.motionStart = await snap('compact-start-fullscreen');
  const start = report.motionStart.state;
  assert.equal(start.t, 0);

  await page.evaluate(() => {
    window.pfM03Frames = [];
    const tick = () => {
      const p = window.pfM03Peek();
      const a = window.pfM03Frames;
      if (p && (!a.length || a.at(-1).state.t !== p.state.t)) {
        a.push({ state: p.state, view: p.view, strokeCount: p.paint.strokeCount, textCount: p.paint.texts.length, wallMs: p.wallMs, css: p.css });
      }
      window.pfM03RAF = requestAnimationFrame(tick);
    };
    tick();
  });

  await visible('btn-play-pause').click();
  await page.waitForFunction(() => window.pfM03Peek()?.state.terminal === 1, null, { timeout: 30000 });
  await settle();
  report.motionEnd = await snap('compact-post-event-fullscreen');
  report.frames = await page.evaluate(() => {
    cancelAnimationFrame(window.pfM03RAF);
    return window.pfM03Frames;
  });

  const last = report.motionEnd.state;
  assert.ok(report.frames.length >= 12, `insufficient rendered playback samples: ${report.frames.length}`);
  const before = report.frames.findLast(f => f.state.terminal === 0 && f.state.t < spec.T);
  assert.ok(before && spec.T - before.state.t < 0.25, `missing pre-terminal frame: ${JSON.stringify({ before, T: spec.T })}`);
  near(last.t, spec.T, 1e-7, 'terminal time');
  assert.equal(last.terminal, 1);

  for (const { state: s } of report.frames) {
    near(s.projSpeedDiff, 0, 1e-8, 'projection residual');
    near(s.geometryResidualM, 0, 1e-8, 'geometry residual');
    spec.check(s);
  }
  spec.check(last);

  const jumps = report.frames.slice(1).map((f, i) => {
    const prev = report.frames[i];
    return {
      t: f.state.t,
      px: Math.hypot(f.view.offsetX - prev.view.offsetX, f.view.offsetY - prev.view.offsetY),
      scale: f.view.scale / prev.view.scale
    };
  });
  report.camera = {
    maxPan: Math.max(...jumps.map(j => j.px)),
    largeJumps: jumps.filter(j => j.px > 10),
    maxScaleChange: Math.max(...jumps.map(j => Math.abs(j.scale - 1)))
  };
  assert.equal(report.camera.largeJumps.length, 0, `unexpected camera jumps: ${JSON.stringify(report.camera)}`);
  assert.ok(report.camera.maxScaleChange < 1e-9, `unexpected scale drift: ${JSON.stringify(report.camera)}`);

  await exit();
  assert.deepEqual((await peek()).state, last);
  await page.getByTestId('btn-step').click();
  await page.getByTestId('btn-step').click();
  await settle();
  assert.deepEqual((await peek()).state, last, 'terminal lock broken after step');
  report.motionReturn = await snap('compact-terminal-workbench');

  const video = page.video();
  await page.close();
  await context.close();
  context = null;
  const videoPath = await video.path();
  report.video = { file: path.relative(out, videoPath), sha256: hash(fs.readFileSync(videoPath)), size: fs.statSync(videoPath).size };

  // Second browser context: mid-motion 4-viewport x 2-theme x 2-mode matrix + controls/layers/FBD/handles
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

  await page.goto(`${origin}/PhysForge/?model=mech-constrained-velocity`);
  await page.getByTestId('preset-select').waitFor();
  await selectPreset(page, id, true);
  await settle();

  // Pause at ~55% of T for rich active mid-motion visual matrix
  await visible('btn-play-pause').click();
  await page.waitForFunction(t => window.pfM03Peek()?.state.t >= t, spec.T * 0.52, { timeout: 20000 });
  await visible('btn-play-pause').click();
  await settle();
  const frozen = (await peek()).state;
  assert.ok(frozen.t > 0 && frozen.terminal === 0, `expected mid-motion state, got ${JSON.stringify(frozen)}`);
  spec.check(frozen);

  for (const [w, h] of [[1280, 720], [1920, 1080], [2560, 1440], [3840, 2160]]) {
    await page.setViewportSize({ width: w, height: h });
    await settle();
    for (const theme of ['chalkboard', 'projector']) {
      await setTheme(theme);
      assert.deepEqual((await peek()).state, frozen);
      const a = await snap(`${w}-${theme}-workbench`);
      assert.ok(a.paint.arrows.length>0&&a.paint.structures.length>0&&a.paint.texts.some(q=>q.pill)&&a.paint.panelBox,'missing native vector/pill/panel instrumentation');
      report.matrix.push({ file: a.file, viewport: [w, h], theme, mode: 'workbench', issues: a.issues, texts: a.paint.texts.length, arrows:a.paint.arrows.length,pills:a.paint.texts.filter(q=>q.pill).length,strokeIssues:a.strokeIssues,structures:a.paint.structures.length,structureIssues:a.structureIssues,panelIssues:a.panelIssues });
      await enter();
      assert.deepEqual((await peek()).state, frozen);
      const b = await snap(`${w}-${theme}-fullscreen`);
      assert.ok(b.paint.arrows.length>0&&b.paint.structures.length>0&&b.paint.texts.some(q=>q.pill)&&b.paint.panelBox,'missing native vector/pill/panel instrumentation');
      report.matrix.push({ file: b.file, viewport: [w, h], theme, mode: 'fullscreen', issues: b.issues, texts: b.paint.texts.length,arrows:b.paint.arrows.length,pills:b.paint.texts.filter(q=>q.pill).length,strokeIssues:b.strokeIssues,structures:b.paint.structures.length,structureIssues:b.structureIssues,panelIssues:b.panelIssues });
      await exit();
      assert.deepEqual((await peek()).state, frozen);
    }
  }
  assert.equal(report.matrix.length, 16);
  const matrixIssues = report.matrix.filter(m => m.issues.length > 0);
  assert.equal(matrixIssues.length, 0, `matrix label/overlay issues: ${JSON.stringify(matrixIssues)}`);

  // Zoom, pan, reset, layers, FBD, and parameter/handle interactions at 1280x720
  await page.setViewportSize({ width: 1280, height: 720 });
  await setTheme('chalkboard');
  await settle();

  const camera0 = await peek();
  const canvas = page.getByTestId('simulation-canvas');
  const box = await canvas.boundingBox();
  const mx = box.x + box.width * 0.35;
  const my = box.y + box.height * 0.4;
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

  const geomLayer = page.getByRole('checkbox', { name: '真实约束几何', exact: true });
  const vecLayer = page.getByRole('checkbox', { name: '合速度与正交分量', exact: true });
  if (!(await geomLayer.isVisible())) await page.getByText('更多参数与图层', { exact: false }).first().click();
  await vecLayer.uncheck();
  await settle();
  assert.ok(!(await peek()).paint.texts.some(q => q.t.includes('速度空间')));
  await vecLayer.check();
  await settle();
  assert.ok((await peek()).paint.texts.some(q => q.t.includes('速度空间')));

  await enter();
  const fbdBtn = page.getByTestId('btn-stage-fbd');
  const prevFbd = await fbdBtn.getAttribute('aria-pressed');
  if (prevFbd !== 'true') await fbdBtn.click();
  await settle();
  const fbdSnap = await snap('compact-fbd');
  assert.equal(await fbdBtn.getAttribute('aria-pressed'), 'true');
  if (prevFbd !== 'true') await fbdBtn.click();
  await settle();
  await exit();

  // Reset to t=0 to test angle handle/slider, zero driveSpeed, and payloadMassKg
  await selectPreset(page, id, true);
  await page.waitForFunction(() => window.pfM03Peek()?.state.t === 0);
  await settle();
  const vpInit = (await peek()).view;
  const curBox = await canvas.boundingBox();
  if (id === 'boat-dock-winch') {
    const s0 = (await peek()).state;
    const ppm = 0.24 * Math.min(vpInit.width, vpInit.height) * vpInit.scale;
    const sx = x => curBox.x + 0.45 * vpInit.width + vpInit.offsetX + ppm * x;
    const sy = y => curBox.y + 0.5 * vpInit.height + vpInit.offsetY - ppm * y;
    await page.mouse.move(sx(s0.xA), sy(0));
    await page.mouse.down();
    await page.mouse.move(sx(1.8), sy(0), { steps: 5 });
    await page.mouse.up();
    await page.waitForFunction(() => Math.abs((window.pfM03Peek()?.state.angleDeg ?? 0) - 45) < 1e-8);
    await page.getByTestId('param-slider-initialAngleDeg').fill('75');
    await page.waitForFunction(() => Math.abs((window.pfM03Peek()?.state.angleDeg ?? 0) - 75) < 1e-8);
    await settle();
    const vp75 = (await peek()).view;
    assert.ok(vp75.scale >= vpInit.scale * 1.5, `boat 75° camera reframe too weak: ${JSON.stringify({ vpInit, vp75 })}`);
  } else {
    await page.getByTestId('param-slider-initialAngleDeg').fill('75');
    await page.waitForFunction(() => Math.abs((window.pfM03Peek()?.state.angleDeg ?? 0) - 75) < 1e-8);
  }
  await page.getByTestId('param-slider-driveSpeed').fill('0');
  await settle();
  const zeroS = (await peek()).state;
  assert.equal(zeroS.speedA, 0);
  assert.equal(zeroS.speedB, 0);

  if (spec.hasMass) {
    const massSlider = page.getByTestId('param-slider-payloadMassKg');
    if (!(await massSlider.isVisible())) await page.getByText('更多参数与图层', { exact: false }).first().click();
    await massSlider.fill('3.5');
    await settle();
    assert.equal((await peek()).state.speedA, 0);
  }

  report.interaction = {
    zoom: zoom.view,
    pan: pan.view,
    recovered: recovered.view,
    layerToggle: true,
    fbdIssues: fbdSnap.issues,
    angleAndZeroSpeed: true
  };
  assert.deepEqual(report.errors, []);
  assert.deepEqual(report.outside, []);
  report.status = 'CAPTURED_PHYSICS_TRANSITION_MATRIX_READY_FOR_EYE_REVIEW';
} finally {
  fs.writeFileSync(`${out}/report.json`, `${JSON.stringify(report, null, 2)}\n`);
  await context?.close();
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
