import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const MODEL = 'mech-constrained-velocity';
const DIST = path.resolve('apps/web/dist');
const OUT = path.resolve('artifacts/v4-dot-m03-dual-story');
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const files = (dir) => fs.readdirSync(dir, { withFileTypes: true })
  .sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0)
  .flatMap((entry) => {
    const file = path.join(dir, entry.name);
    return entry.isDirectory() ? files(file) : [[path.relative(DIST, file), hash(fs.readFileSync(file))]];
  });
const report = {
  status: 'NOT_RUN',
  proofSha: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
  baselineRun:47398522953,
  baselineArtifact:15876757369,
  cases: [], errors: [], external: []
};
fs.mkdirSync(OUT, { recursive: true });
let server, browser, context, page;
try {
  report.distSha256 = hash(JSON.stringify(files(DIST)));
  report.indexSha256 = hash(fs.readFileSync(path.join(DIST, 'index.html')));
  const running = await startDistServer();
  server = running.server;
  browser = await launchBrowser();
  report.browser = browser.version();
  for (const [width, height, theme] of [[1280, 720, 'chalkboard'], [1920, 1080, 'projector'], [3840, 2160, 'projector']]) {
    context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, locale: 'zh-CN', serviceWorkers: 'block' });
    await context.addInitScript(() => {
      const proto = CanvasRenderingContext2D.prototype, latest = new WeakMap();
      const rect = proto.fillRect, text = proto.fillText, round = proto.roundRect;
      const arc=proto.arc, begin=proto.beginPath, fill=proto.fill, shape=new WeakMap();
      const watched = ['速度空间 · 同帧统一比例', '左绳投影（左收绳速率）', '右绳投影（右收绳速率）'];
      const pageRect = (c, m, x, y, w, h) => {
        const r = c.getBoundingClientRect();
        const X = (u) => r.left + (u * m.a + m.e) * r.width / c.width;
        const Y = (v) => r.top + (v * m.d + m.f) * r.height / c.height;
        return { l: X(x), r: X(x + w), t: Y(y), b: Y(y + h) };
      };
      proto.fillRect = function (...args) {
        const c = this.canvas, m = this.getTransform();
        if (c?.dataset?.testid === 'simulation-canvas' && args[0] === 0 && args[1] === 0
          && Math.abs(args[2] * m.a - c.width) < 2 && Math.abs(args[3] * m.d - c.height) < 2) {
          latest.set(c, { labels: [], panels: [], actualBodyCircles:[] });
        }
        return rect.apply(this, args);
      };
      proto.fillText = function (value, x, y, ...rest) {
        const c = this.canvas, frame = latest.get(c);
        if (frame && watched.includes(String(value))) {
          const m = this.getTransform(), g = this.measureText(value);
          frame.labels.push({ text: String(value), font: this.font, ...pageRect(c, m,
            x - g.actualBoundingBoxLeft, y - g.actualBoundingBoxAscent,
            g.actualBoundingBoxLeft + g.actualBoundingBoxRight, g.actualBoundingBoxAscent + g.actualBoundingBoxDescent) });
        }
        return text.call(this, value, x, y, ...rest);
      };
      proto.roundRect = function (x, y, w, h, ...rest) {
        const c = this.canvas, frame = latest.get(c);
        if (frame && w > 80 && h > 130) frame.panels.push(pageRect(c, this.getTransform(), x, y, w, h));
        return round.call(this, x, y, w, h, ...rest);
      };
      proto.beginPath=function(...a){shape.delete(this);return begin.apply(this,a);};
      proto.arc=function(x,y,r,...a){
        const f=latest.get(this.canvas);
        if(f)shape.set(this,pageRect(this.canvas,this.getTransform(),x-r,y-r,2*r,2*r));
        return arc.call(this,x,y,r,...a);
      };
      proto.fill=function(...a){
        const f=latest.get(this.canvas),b=shape.get(this), ink=String(this.fillStyle).toLowerCase();
        if(f&&b&&['#67e8f9','#0369a1'].includes(ink))f.actualBodyCircles.push({ink,...b});
        return fill.apply(this,a);
      };
      window.pfDualStoryWitness = () => {
        const c = document.querySelector('[data-testid="simulation-canvas"]');
        if (!c?.dataset.constrainedRendered || !c.dataset.constrainedViewport) return null;
        const box = (id) => {
          const r = document.querySelector('[data-testid="' + id + '"]')?.getBoundingClientRect();
          return r ? { l: r.left, r: r.right, t: r.top, b: r.bottom } : null;
        };
        return {
          s: JSON.parse(c.dataset.constrainedRendered), v: JSON.parse(c.dataset.constrainedViewport),
          painted: latest.get(c) ?? null, auto: c.dataset.constrainedAutoFit,
          stage: box('simulation-canvas'), hud: box('story-hud'), formula: box('fullscreen-formula'),
          title: box('fullscreen-title'), controls: box('fullscreen-controls')
        };
      };
    });
    page = await context.newPage();
    page.on('pageerror', (e) => report.errors.push(e.message));
    page.on('request', (req) => { if (/^https?:/.test(req.url()) && !req.url().startsWith(running.origin + '/')) report.external.push(req.url()); });
    const t = (id) => page.getByTestId(id);
    const settle = () => page.evaluate(async () => {
      await document.fonts.ready;
      await new Promise(requestAnimationFrame);
      await new Promise(requestAnimationFrame);
      await new Promise(requestAnimationFrame);
    });
    await page.goto(running.origin + '/PhysForge/?model=' + MODEL);
    await page.waitForFunction(() => Boolean(window.pfDualStoryWitness()));
    if (theme === 'projector') {
      await t('btn-tools-menu').click();
      await t('btn-theme').click();
      if (await t('tools-menu').isVisible()) await t('btn-tools-menu').click();
    }
    await page.waitForFunction((value) => document.documentElement.dataset.theme === value, theme);
    await t('preset-select').selectOption('boat-dock-winch');
    await t('btn-fullscreen-speech').click();
    await t('btn-toggle-story').click();
    await t('story-progress').waitFor({ state: 'visible' });
    await settle();
    assert.equal((await t('story-progress').innerText()).trim(), '1/4');
    await t('btn-story-next').click();
    await settle();
    assert.equal((await t('story-progress').innerText()).trim(), '2/4');
    await t('btn-story-next').click();
    await page.waitForFunction(() => window.pfDualStoryWitness()?.s.mode === 'wedge-rod');
    await settle();
    assert.equal((await t('story-progress').innerText()).trim(), '3/4');
    const wedgeBefore=await page.evaluate(()=>window.pfDualStoryWitness());
    await t('btn-story-next').click();
    await page.waitForFunction(() => window.pfDualStoryWitness()?.s.mode === 'dual-rope-pull');
    await settle();
    const snap = await page.evaluate(() => window.pfDualStoryWitness());
    const progress = (await t('story-progress').innerText()).trim();
    const caption = await t('story-caption').innerText();
    const filename = width + '-story-dual-rope.png';
    const sha256 = hash(await page.screenshot({ path: path.join(OUT, filename) }));
    const result = { width, height, theme, filename, sha256, progress, caption, snap };
    report.cases.push(result);
    assert.equal(progress, '4/4');
    assert.ok(caption.includes('双绳不等速收绳拉物'));
    assert.equal(snap.s.t, 0);
    assert.equal(snap.s.angleDeg, 45);
    assert.equal(snap.s.xA, 1.5);
    assert.equal(snap.s.xB, 0);
    assert.ok(Math.abs(snap.s.yA + 1.5) < 1e-10);
    assert.ok(Math.abs(snap.s.ropeLength1M - Math.sqrt(4.5)) < 1e-10);
    assert.ok(Math.abs(snap.s.ropeLength2M - Math.sqrt(4.5)) < 1e-10);
    assert.ok(Math.abs(snap.s.projection1 - 1.5) < 1e-10);
    assert.ok(Math.abs(snap.s.projection2 - 0.9) < 1e-10);
    const outside = (r, band) => r.l < band.l || r.r > band.r || r.t < band.t || r.b > band.b;
    const intersects = (a, b) => b && Math.min(a.r, b.r) > Math.max(a.l, b.l) && Math.min(a.b, b.b) > Math.max(a.t, b.t);
    assert.ok(snap.painted, 'must observe an actual M03 paint frame');
    assert.equal(snap.painted.panels.length, 1, 'must observe the actual velocity-space frame');
    result.labelsOutOfStage = snap.painted.labels.filter((label) => outside(label, snap.stage));
    result.missingLabelTraces = ['速度空间 · 同帧统一比例', '左绳投影（左收绳速率）', '右绳投影（右收绳速率）']
      .filter((word) => !snap.painted.labels.some((label) => label.text === word));
    result.labelHostCollisions = snap.painted.labels.filter((label) => [snap.title, snap.formula, snap.hud, snap.controls].some((b) => intersects(label, b)));
    result.panelOutside = outside(snap.painted.panels[0], snap.stage);
    result.panelOverlays = ['title','formula','hud','controls'].filter((key) => intersects(snap.painted.panels[0], snap[key]));
    result.hasClipOrCollision = result.labelsOutOfStage.length > 0 || result.missingLabelTraces.length > 0 ||
      result.labelHostCollisions.length > 0 || result.panelOutside || result.panelOverlays.length > 0;

    const body=snap.painted.actualBodyCircles.find(q=>{
      const m=snap.v,k=.24*Math.min(m.width,m.height)*m.scale;
      const x=snap.stage.l+.45*m.width+m.offsetX+k*snap.s.xA,y=snap.stage.t+.5*m.height+m.offsetY-k*snap.s.yA;
      return Math.hypot((q.l+q.r)/2-x,(q.b+q.t)/2-y)<1;
    });
    result.actualPayloadCircle=body??null;
    assert.ok(body&&body.r-body.l>=7,'actual body paint at solver-mapped junction is absent');
    assert.ok(!outside(body,snap.stage)&&body.b+12<=snap.stage.b,'payload must fit above HUD');
    assert.equal(result.hasClipOrCollision,false,'dual projection panel and text must be contained');
    await t('btn-story-prev').click();
    await settle();
    const prev = await page.evaluate(() => window.pfDualStoryWitness());
    assert.equal((await t('story-progress').innerText()).trim(), '3/4');
    assert.equal(prev.s.mode, 'wedge-rod');
    assert.equal(prev.s.t,0);
    assert.deepEqual(prev.v,wedgeBefore.v);
    assert.deepEqual(prev.s,wedgeBefore.s);
    result.simpleReturn = { progress: '3/4', mode: prev.s.mode, time: prev.s.t };
    if(width===1280){
      await t('btn-story-next').click();await settle();
      const again=await page.evaluate(()=>window.pfDualStoryWitness());assert.deepEqual(again.v,snap.v);
      await page.mouse.move(410,280);await page.mouse.wheel(0,-95);await settle();
      const manual=await page.evaluate(()=>window.pfDualStoryWitness());await page.waitForTimeout(150);
      const held=await page.evaluate(()=>window.pfDualStoryWitness());
      assert.ok(manual.v.scale>again.v.scale);assert.deepEqual(manual.v,held.v);assert.equal(held.s.t,0);
      result.manual={before:again.v,applied:manual.v,held:held.v};
    }
    await context.close();
    context = null;
    page = null;
  }
  assert.deepEqual(report.errors, []);
  assert.deepEqual(report.external, []);
  report.status = 'DUAL_ROPE_STORY_SAFE_LANE_NATIVE_PASS_PENDING_VISUAL';
} catch (error) {
  report.failure = String(error?.stack || error);
  if (page && !page.isClosed()) try { await page.screenshot({ path: path.join(OUT, 'failure.png'), timeout: 5000 }); } catch {}
  throw error;
} finally {
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  await context?.close();
  await browser?.close();
  if (server) await new Promise((resolve) => server.close(resolve));
}
