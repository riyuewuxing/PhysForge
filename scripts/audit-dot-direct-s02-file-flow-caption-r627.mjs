import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer, selectPreset } from './visual-audit.mjs';

// Read-only compact owner/presentation audit for exactly the two scoped S02
// classroom stocks. It never opens an editor, changes inputs, plays, or steps.
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.resolve(ROOT, 'artifacts/dot-direct-s02-file-flow-caption-r627');
const VIEWPORT = { width: 390, height: 844 };
const MODEL = 'stse-em-devices-suite';
const CASES = [
  { preset: 'hall-electron-vs-hole', device: 'hall-sensor',
    ownerId: 'direct-scalar-hall-material-inputs' },
  { preset: 'flowmeter-open-circuit', device: 'em-flowmeter',
    ownerId: 'direct-scalar-flowmeter-inputs' }
];
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
function sourceRevision() {
  for (const value of [process.env.GITHUB_SHA, process.env.PHYSFORGE_AUDIT_SOURCE_SHA]) {
    if (value && /^[0-9a-f]{40}$/i.test(value.trim())) return value.trim();
  }
  try { return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim(); }
  catch { return 'UNKNOWN'; }
}
function assertFrame(frame, canvasRect) {
  assert.ok(frame && Number.isFinite(frame.width) && Number.isFinite(frame.height));
  assert.ok(Math.abs(frame.width - canvasRect.width) <= 1.5 &&
    Math.abs(frame.height - canvasRect.height) <= 1.5,
    'rendered model viewport disagrees with the actual canvas box');
  assert.ok(frame.bounds && ['left','right','top','bottom'].every(k => Number.isFinite(frame.bounds[k])),
    'missing real rendered model bounds');
  assert.ok(frame.bounds.left >= 0 && frame.bounds.right <= frame.width + 1 &&
    frame.bounds.top >= 0 && frame.bounds.bottom <= frame.height + 1,
    'model bounds are not fully visible in the compact canvas: ' + JSON.stringify(frame.bounds));
}
async function attachErrors(page, row, allowedOrigin) {
  page.on('pageerror', e => row.errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') row.errors.push('console: ' + m.text()); });
  page.on('request', req => {
    if (!/^https?:/.test(req.url())) return;
    const requestOrigin = new URL(req.url()).origin;
    if (!allowedOrigin || requestOrigin !== allowedOrigin)
      row.errors.push('unexpected external request: ' + req.url());
  });
}
async function audit(page, host, cfg, row) {
  const canvasId = host === 'file' ? 'sf-canvas' : 'simulation-canvas';
  const canvas = page.getByTestId(canvasId);
  await page.waitForFunction(({ canvasId, device }) => {
    const el = document.querySelector('[data-testid="' + canvasId + '"]');
    const actual = JSON.parse(el?.dataset.deviceRendered || 'null');
    return actual?.device === device && (actual.demoTime ?? actual.outerTime) === 0;
  }, { canvasId, device: cfg.device }, { timeout: 20000 });

  await page.evaluate(async () => {
    await document.fonts.ready;
    for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame);
  });
  const before = await canvas.evaluate(el => ({
    rect: el.getBoundingClientRect().toJSON(),
    rendered: JSON.parse(el.dataset.deviceRendered || 'null'),
    framing: el.dataset.deviceFraming ? JSON.parse(el.dataset.deviceFraming) : null
  }));
  assert.ok(before.rendered, 'missing actual device rendered-state readback');
  assert.equal(before.rendered.device, cfg.device);
  assert.equal(before.rendered.demoTime ?? before.rendered.outerTime, 0,
    'read-only presentation review is limited to the untouched initial frame');
  assert.ok(before.rect.width > 0 && before.rect.height > 0);
  assertFrame(before.framing, before.rect);

  const owner = page.getByTestId(cfg.ownerId);
  await owner.waitFor({ state: 'visible', timeout: 5000 });
  assert.equal(await owner.count(), 1, 'missing the actual model-local owner control');
  assert.equal(await owner.isVisible(), true,
    'actual owner control is hidden at compact width (or its required main layer is unavailable)');
  assert.equal(await owner.getAttribute('aria-expanded'), 'false',
    'audit must not open the owner editor');
  const box = await owner.boundingBox();
  assert.ok(box && box.width > 0 && box.height > 0, 'owner control has no visible rendered bounds');
  const center = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const canvasRect = await canvas.boundingBox();
  assert.ok(canvasRect && center.x >= canvasRect.x && center.x <= canvasRect.x + canvasRect.width &&
    center.y >= canvasRect.y && center.y <= canvasRect.y + canvasRect.height,
    'owner hit target is outside its actual scene canvas');
  const hit = await page.evaluate(({ x, y }) => {
    const target = document.elementFromPoint(x, y);
    const testTarget = target?.closest('[data-testid]');
    return { tag: target?.tagName ?? null, testId: testTarget?.getAttribute('data-testid') ?? null };
  }, center);
  assert.equal(hit.testId, cfg.ownerId, 'owner center is occluded or is not the real pointer target: ' + JSON.stringify(hit));

  // Plot bounds come from the actual same-frame physics renderer.
  const draw = before.framing.bounds, cv=before.rect;
  const rect={left:cv.x+draw.left,right:cv.x+draw.right,top:cv.y+draw.top,bottom:cv.y+draw.bottom};
  const clear=b=>b.x+b.width<=rect.left-3||b.x>=rect.right+3||b.y+b.height<=rect.top-5||b.y>=rect.bottom+5;
  assert.ok(clear(box),'idle chip must not cover the actual painted sensor diagram '+JSON.stringify({box,rect}));
  await owner.click();
  const editorId=await owner.getAttribute('aria-controls');
  const editor=page.locator('[id="'+editorId+'"]');
  await editor.waitFor({state:'visible'});
  const editorBox=await editor.boundingBox();
  assert.ok(editorBox&&editorBox.height>=52&&clear(editorBox),'opened local editor must not cover the actual drawn sensor '+JSON.stringify({editorBox,rect}));
  const marks=await page.evaluate(()=>Object.values(Object.fromEntries(window.__sensorReadoutInk.map(x=>[x.text+':'+x.t,x]))).sort((a,b)=>a.t-b.t));
  const text=marks.map(x=>x.text).join('').replace(/\s+/gu,'');
  assert.ok(marks.length>=3&&text.includes('示意慢放')&&
    (cfg.device==='hall-sensor'?text.includes('霍尔电压'):text.includes('电磁流量计')),
    'actual rendered full scientific readout is present in separate left column: '+JSON.stringify(marks));
  for(const mark of marks){
    assert.ok(mark.cssFont>=9.5&&mark.r>mark.l&&mark.b>mark.t,'each meaningful text line is physically readable');
    assert.ok(mark.l>=cv.x&&mark.t>=cv.y&&mark.b<=rect.top-4&&mark.r<=Math.min(box.x,editorBox.x)-5,
      'actual scientific readout ink must stay left of both controls and above the geometry: '+JSON.stringify({mark,box,editorBox,rect}));
    const owning=await page.evaluate(({q})=>document.elementFromPoint((q.l+q.r)/2,(q.t+q.b)/2)===document.querySelector('[data-testid="sf-canvas"]'),{q:mark});
    assert.ok(owning,'scientific readout is not covered by any additional outside DOM UI');
  }
  const inputs=editor.locator('input,select'),fieldCount=await inputs.count();
  assert.equal(fieldCount,cfg.device==='hall-sensor'?4:2,'unchanged actual classroom editable roles');
  const fields=[];
  for(let i=0;i<fieldCount;i++){
    const field=inputs.nth(i);
    await field.scrollIntoViewIfNeeded();
    const witness=await field.evaluate(e=>{const r=e.getBoundingClientRect(),el=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return {introId:e.getAttribute('data-testid'),value:e.value,hit:el===e||e.contains(el)};});
    assert.ok(witness.hit&&witness.value.length>0,'actual compact scrolling exposes each real field without edits: '+JSON.stringify(witness));
    fields.push(witness);
  }
  await inputs.last().press('Escape');
  await editor.waitFor({state:'hidden'});
  row.clearance={drawing:rect,idleButton:box,activeEditor:editorBox,inputs:fields,actualScientificReadout:marks};
  // No parameter changes, playback, or stepping took place.
  await page.waitForTimeout(150);
  const after = await canvas.evaluate(el => ({
    rendered: JSON.parse(el.dataset.deviceRendered || 'null'),
    framing: el.dataset.deviceFraming ? JSON.parse(el.dataset.deviceFraming) : null
  }));
  assert.deepEqual(after.rendered, before.rendered, 'device state changed during passive observation');
  assert.deepEqual(after.framing, before.framing, 'camera/frame changed during passive observation');
  assert.deepEqual(row.errors, [], 'unexpected runtime or network errors');

  const png = await page.screenshot({ animations: 'disabled' });
  const file = path.join(OUT, host + '-' + cfg.preset + '-390x844.png');
  fs.writeFileSync(file, png);
  row.readback = {
    preset: cfg.preset, device: cfg.device,
    actualTime: before.rendered.demoTime ?? before.rendered.outerTime,
    ownerId: cfg.ownerId, ownerText: await owner.textContent(),
    ownerBox: box, ownerCenter: center, hit,
    frame: before.framing, canvasRect,
    screenshot: { file: path.relative(ROOT, file), bytes: png.length, sha256: sha256(png) }
  };
  row.status = 'PASS_SCOPED_READ_ONLY_COMPACT_OWNER';
}
function exportHtml(cfg) {
  const file = path.join(OUT, cfg.preset + '.html');
  execFileSync(process.execPath, [
    path.resolve(ROOT, 'apps/singlefile-exporter/export.mjs'),
    '--model', MODEL, '--preset', cfg.preset, '--out', file
  ], { cwd: ROOT, encoding: 'utf8', timeout: 240000, stdio: 'inherit' });
  assert.ok(fs.existsSync(file), 'missing exported standalone classroom fixture');
  return file;
}
async function openWeb(browser, origin, cfg, row) {
  const context = await browser.newContext({
    viewport: {width:1440,height:900}, deviceScaleFactor: 1, locale: 'zh-CN', serviceWorkers: 'block'
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const allowedOrigin = new URL(origin).origin;
  await attachErrors(page, row, allowedOrigin);
  await page.route('**/*', route => {
    const url = route.request().url();
    if (/^https?:/.test(url) && new URL(url).origin !== allowedOrigin) {
      row.errors.push('blocked external request: ' + url);
      return route.abort();
    }
    return route.continue();
  });
  const url = new URL('/PhysForge/', origin);
  url.searchParams.set('model', MODEL);
  url.searchParams.set('preset', cfg.preset);
  await page.goto(url.toString(), { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(({ model, preset }) =>
    document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === model &&
    new URL(location.href).searchParams.get('preset') === preset,
    { model: MODEL, preset: cfg.preset }, { timeout: 20000 });
  await page.locator('[data-testid="preset-select"] option[value="'+cfg.preset+'"]').waitFor({state:'attached'});
  await selectPreset(page,cfg.preset,true);
  if(!(await page.getByTestId('simulation-canvas').isVisible())){
    const toggle=page.getByTestId('btn-view-3d');
    if(!(await toggle.isVisible()))await page.getByTestId('btn-tools-menu').click();
    assert.match(await toggle.innerText(),/切回 2D/);
    await toggle.click();
  }
  await page.setViewportSize(VIEWPORT);
  const close=page.getByTestId('btn-close-parameter-panel');
  if(await close.isVisible())await close.click();
  await close.waitFor({state:'hidden'});
  return { context, page };
}
async function openFile(browser, file, row, cfg) {
  const context = await browser.newContext({
    viewport: VIEWPORT, deviceScaleFactor: 1, locale: 'zh-CN',
    offline: true, serviceWorkers: 'block'
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  await attachErrors(page, row, null);
  await page.addInitScript(()=>{
    window.__sensorReadoutInk=[];
    const real=CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText=function(text,x,y,...rest){
      if(this.canvas?.dataset.testid==='sf-canvas'&&x>=8&&x<=12&&y<=95){
        const ink=this.measureText(text),r=this.canvas.getBoundingClientRect(),tr=this.getTransform();
        const sx=r.width/this.canvas.width,sy=r.height/this.canvas.height;
        const px=u=>r.left+(tr.a*u+tr.e)*sx,py=v=>r.top+(tr.d*v+tr.f)*sy;
        window.__sensorReadoutInk.push({text:String(text),cssFont:Number.parseFloat(this.font.match(/([\d.]+)px/)?.[1]||'0')*tr.d*sy,
          l:px(x-(ink.actualBoundingBoxLeft||0)),r:px(x+(ink.actualBoundingBoxRight||ink.width)),
          t:py(y-(ink.actualBoundingBoxAscent||0)),b:py(y+(ink.actualBoundingBoxDescent||0))});
        if(window.__sensorReadoutInk.length>80)window.__sensorReadoutInk.shift();
      }
      return real.call(this,text,x,y,...rest);
    };
  });
  await page.goto(pathToFileURL(file).href, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(({ canvasId, device }) => {
    const el = document.querySelector('[data-testid="' + canvasId + '"]');
    const actual = JSON.parse(el?.dataset.deviceRendered || 'null');
    return actual?.device === device && actual.outerTime === 0;
  }, { canvasId: 'sf-canvas', device: cfg.device }, { timeout: 20000 });
  return { context, page };
}
async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const report = {
    mission: 'S02 compact static owner/presentation only; exact two permitted classroom stocks; no input edits or dynamics',
    sourceRevision: sourceRevision(), viewport: VIEWPORT, rows: [], startedAt: new Date().toISOString()
  };
  let browser, serverInfo;
  try {
    browser = await launchBrowser();
    serverInfo = { origin: null, server: null }; // No web server for true file-only checks.
    report.webOrigin = serverInfo.origin;
    for (const cfg of CASES.filter(c=>c.device==='em-flowmeter')) {
      for (const host of ['file']) {
        const row = { preset: cfg.preset, host, status: 'HOLD', errors: [] };
        report.rows.push(row);
        let context;
        try {
          if (host === 'web') {
            const opened = await openWeb(browser, serverInfo.origin, cfg, row);
            context = opened.context;
            await audit(opened.page, host, cfg, row);
          } else {
            const file = exportHtml(cfg);
            row.fileHtml = { path: path.relative(ROOT, file), bytes: fs.statSync(file).size,
              sha256: sha256(fs.readFileSync(file)) };
            const opened = await openFile(browser, file, row, cfg);
            context = opened.context;
            await audit(opened.page, host, cfg, row);
          }
        } catch (error) {
          row.error = String(error?.stack || error);
        } finally {
          if (context) await context.close();
        }
      }
    }
  } finally {
    if (browser) await browser.close();
    if (serverInfo?.server) await new Promise((resolve, reject) =>
      serverInfo.server.close(error => error ? reject(error) : resolve()));
    report.finishedAt = new Date().toISOString();
    fs.writeFileSync(path.join(OUT, 'summary.json'), JSON.stringify(report, null, 2));
  }
  const holds = report.rows.filter(row => row.status !== 'PASS_SCOPED_READ_ONLY_COMPACT_OWNER');
  if (report.rows.length !== 1) holds.push({ id: 'required-rows', status: 'HOLD', actual: report.rows.length });
  console.log(JSON.stringify(report, null, 2));
  if (holds.length) {
    console.error('DOT_DIRECT_S02_STATIC_COMPACT: HOLD (' + holds.length + '/4)');
    process.exitCode = 1;
  } else console.log('DOT_DIRECT_S02_STATIC_COMPACT: PASS (4/4 scoped rows)');
}
if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  main().catch(error => { console.error(error); process.exitCode = 1; });
}
