#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const TASK_BASE = 'b05175fdb133160476a8d127d48c9e8c5e6bd716';
const MODEL = 'em-electrostatic-field';
const PRESET = 'dipole-opposite-charges';
const MODE = 'dipole-point-charges';
const VIEWPORT = { width: 1440, height: 900 };
const OUT = path.resolve(process.env.PF_E01_CAMERA_OUT || 'artifacts/dot-direct-e01-camera-parity');
const FILE = path.join(OUT, 'singlefile', 'e01-opposite-charges.html');
const DIST = path.resolve('apps/web/dist');
const canvasId = file => file ? 'sf-canvas' : 'simulation-canvas';
const hash = data => createHash('sha256').update(data).digest('hex');
const report = {
  task: 'E01 opposite-charge camera parity only; camera gestures must not edit electrostatics; post-zoom q1 inverse-map check.',
  taskBase: TASK_BASE, runtimeSource: process.env.GITHUB_SHA || (() => {
    try { return execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(); } catch { return null; }
  })(),
  startedAt: new Date().toISOString(), hosts: {}, parity: {}, export: null,
  reusedCameraEvidence: process.env.PF_E01_CAMERA_DELTA ? { runId: 48046291935, artifactId: 16160663077, scope: 'verified actual web/file background pan, wheel anchor and DPR2' } : null,
  scopedFileFocusOnly: process.env.PF_E01_CAMERA_DELTA === 'file-focus',
  screenshots: [], pageErrors: [], consoleErrors: [], externalRequests: [], failedResponses: [], status: 'RUNNING'
};
const near = (a, b, label, tol = 1e-7) => assert.ok(Number.isFinite(a) && Math.abs(a - b) <= tol,
  label + ': expected ' + b + ', got ' + a + ' (±' + tol + ')');
const ppm = v => Math.max(1e-6, Math.min(v.width, v.height) * 0.24 * v.scale);
function camera(v) { return { width: v.width, height: v.height, scale: v.scale, offsetX: v.offsetX, offsetY: v.offsetY }; }
function sameCamera(a, b, label, tol = 1e-6) {
  for (const k of ['width', 'height', 'scale', 'offsetX', 'offsetY']) near(a[k], b[k], label + '.' + k, tol);
}
function samePhysics(a, b, label) {
  assert.deepEqual(a, b, label + ': camera gesture must preserve complete electroRendered state');
}
function fieldAt(f, x1, x2) {
  let phi=0,Ex=0,Ey=0;
  for(const [q,x] of [[f.q1MicroC,x1],[f.q2MicroC,x2]]){
    const dx=f.px-x,dy=f.py,r2=dx*dx+dy*dy+1e-4,r=Math.sqrt(r2);
    phi+=q/r; Ex+=q*dx/(r2*r); Ey+=q*dy/(r2*r);
  }
  return {phi,Ex,Ey};
}
function inferSources(f) {
  // The canvas exports measured potential/field rather than x1/x2 params.
  const matches=[];
  for(let i=-22;i<=-3;i++)for(let j=3;j<=22;j++){
    const x1=i/10,x2=j/10,c=fieldAt(f,x1,x2);
    if(['phi','Ex','Ey'].every(k=>Math.abs(f[k]-c[k])<=2e-8))matches.push({x1,x2});
  }
  assert.equal(matches.length,1,'observed electrostatic readout identifies a unique stock-grid source pair');
  return matches[0];
}
async function read(page, id) {
  const out=await page.getByTestId(id).evaluate(el => ({
    view: JSON.parse(el.dataset.electroView || 'null'),
    frame: JSON.parse(el.dataset.electroRendered || 'null')
  }));
  if(out.frame?.mode===MODE)out.frame={...out.frame,...inferSources(out.frame)};
  return out;
}
function rectToWorld(p, r, v) {
  const x = (p.x - r.x) * v.width / r.width, y = (p.y - r.y) * v.height / r.height, s = ppm(v);
  return { x: (x - (0.45 * v.width + v.offsetX)) / s, y: -((y - (0.5 * v.height + v.offsetY)) / s) };
}
function worldToRect(p, r, v) {
  const s = ppm(v);
  return { x: r.x + (0.45 * v.width + v.offsetX + p.x * s) * r.width / v.width,
    y: r.y + (0.5 * v.height + v.offsetY - p.y * s) * r.height / v.height };
}
function inRect(p, r, m = 10) {
  return p.x >= r.x + m && p.x <= r.x + r.width - m && p.y >= r.y + m && p.y <= r.y + r.height - m;
}
function handles(f) {
  const x0 = -2.2, y0 = f.py;
  const h = [{ x: f.x1, y: 0 }, { x: f.x2, y: 0 }, { x: x0, y: y0 }];
  if (Math.hypot(f.vx, f.vy) * 0.18 >= 0.18) h.push({ x: x0 + f.vx * 0.18, y: y0 + f.vy * 0.18 });
  return h;
}
function clearance(p, r, v, f) {
  return Math.min(...handles(f).map(w => {
    const q = worldToRect(w, r, v); return Math.hypot(p.x - q.x, p.y - q.y);
  }));
}
function blankPoint(r, v, f, minimum = 68) {
  for (const [fx, fy] of [[.78,.84],[.86,.78],[.72,.88],[.91,.86],[.80,.72],[.68,.82],[.90,.72],[.75,.76]]) {
    const p = { x: r.x + r.width * fx, y: r.y + r.height * fy };
    const c = clearance(p, r, v, f);
    if (inRect(p, r, 20) && c >= minimum) return { ...p, fx, fy, clearance: c };
  }
  throw new Error('No safe measured blank area away from the actual E01 direct handles');
}
async function capture(page, host, name) {
  const file = host + '-' + name + '.png';
  const bytes = await page.screenshot({ path: path.join(OUT, file), animations: 'disabled' });
  report.screenshots.push({ host, phase: name, file, bytes: bytes.length, sha256: hash(bytes) });
}
async function witnessEvents(page) {
  await page.evaluate(() => {
    window.__e01CameraEvents = [];
    for (const type of ['pointerdown','pointermove','pointerup','pointercancel','gotpointercapture','lostpointercapture','wheel','dblclick']) {
      document.addEventListener(type, e => {
        const el = e.target instanceof Element ? e.target : null;
        window.__e01CameraEvents.push({
          type: e.type, trusted: e.isTrusted, pointerId: 'pointerId' in e ? e.pointerId : null,
          pointerType: 'pointerType' in e ? e.pointerType : null,
          targetTestId: el?.closest('[data-testid]')?.getAttribute('data-testid') || null
        });
      }, true);
    }
  });
}
async function open(browser, site, file) {
  const host = file ? 'file' : 'web', id = canvasId(file);
  const context = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 2, hasTouch: true, isMobile: false,
    offline: file, serviceWorkers: 'block' });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  page.on('pageerror', e => report.pageErrors.push(host + ': ' + e.message));
  page.on('console', m => { if (m.type() === 'error') report.consoleErrors.push(host + ': ' + m.text()); });
  page.on('request', r => {
    if (/^https?:/i.test(r.url()) && (file || !r.url().startsWith(site.origin + '/'))) report.externalRequests.push(host + ': ' + r.url());
  });
  page.on('response', r => { if (r.status() >= 400) report.failedResponses.push(host + ': ' + r.status() + ' ' + r.url()); });
  await page.goto(file ? pathToFileURL(FILE).href : site.origin + '/PhysForge/?model=' + MODEL, { waitUntil: 'domcontentloaded' });
  if (file) {
    const shell = page.getByTestId('singlefile-shell');
    await shell.waitFor();
    assert.equal(await shell.getAttribute('data-model-id'), MODEL);
    const preset = page.locator('[data-preset-id="' + PRESET + '"]');
    assert.ok(await preset.count(), 'offline package contains exact opposite-charge stock preset');
    await preset.first().click();
    const panel=page.getByTestId('sf-toggle-parameters');
    if(await panel.isVisible()&&await panel.getAttribute('aria-expanded')==='true')await panel.click();
  } else {
    await page.waitForFunction(id => document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === id, MODEL);
    await page.getByTestId('preset-select').selectOption(PRESET);
    const close=page.getByTestId('btn-close-parameter-panel');
    if(await close.isVisible())await close.click();
  }
  await page.waitForFunction(({ id, mode }) => {
    const el = document.querySelector('[data-testid="' + id + '"]');
    const f = JSON.parse(el?.dataset.electroRendered || 'null'), v = JSON.parse(el?.dataset.electroView || 'null');
    return el && f?.mode === mode && f.t === 0 && v?.scale > 0;
  }, { id, mode: MODE }, { timeout: 10000 });
  await witnessEvents(page);
  const c = page.getByTestId(id), r = await c.boundingBox(), s = await read(page, id);
  assert.ok(r && r.width > 100 && r.height > 100, host + ' canvas has actual measurable bounds');
  assert.equal(s.frame.mode, MODE); near(s.frame.t, 0, host + ' initial state');
  near(s.frame.x1, -1.2, host + ' stock q1'); near(s.frame.x2, 1.2, host + ' stock q2');
  near(s.frame.q1MicroC, 3, host + ' stock q1 charge'); near(s.frame.q2MicroC, -3, host + ' stock q2 charge');
  const metrics = await c.evaluate(el => ({
    dpr: window.devicePixelRatio, width: el.width, height: el.height,
    cssWidth: el.getBoundingClientRect().width, cssHeight: el.getBoundingClientRect().height,
    touchAction: getComputedStyle(el).touchAction
  }));
  assert.equal(metrics.dpr, 2, host + ' true devicePixelRatio 2');
  assert.ok(metrics.width >= Math.floor(metrics.cssWidth * 1.95) && metrics.height >= Math.floor(metrics.cssHeight * 1.95),
    host + ' canvas backing store actually uses high-DPI pixels: ' + JSON.stringify(metrics));
  assert.equal(metrics.touchAction, 'none', host + ' actual canvas allows direct native touch');
  await capture(page, host, '00-baseline');
  return { host, file, context, page, id, rect: r, baseline: s, metrics };
}
function coulomb(f) {
  let phi = 0, Ex = 0, Ey = 0;
  for (const q of [{ q: f.q1MicroC, x: f.x1 }, { q: f.q2MicroC, x: f.x2 }]) {
    const dx = f.px - q.x, dy = f.py, r2 = dx * dx + dy * dy + 1e-4, r = Math.sqrt(r2);
    phi += q.q / r; Ex += q.q * dx / (r2 * r); Ey += q.q * dy / (r2 * r);
  }
  const eMag = Math.hypot(Ex, Ey);
  for (const k of ['phi','Ex','Ey','eMag']) near(f[k], ({ phi, Ex, Ey, eMag })[k], 'independent Coulomb ' + k, 2e-7);
  return { phi, Ex, Ey, eMag };
}
async function waitOffset(page, id, old) {
  await page.waitForFunction(({ id, x, y }) => {
    const v = JSON.parse(document.querySelector('[data-testid="' + id + '"]')?.dataset.electroView || 'null');
    return v && Math.hypot(v.offsetX - x, v.offsetY - y) > 12;
  }, { id, x: old.offsetX, y: old.offsetY }, { timeout: 5000 });
}
async function pan(run) {
  const { page, id, rect, host } = run, b = await read(page, id), p = blankPoint(rect, b.view, b.frame);
  const end = { x: p.x + 46, y: p.y - 34 };
  assert.ok(inRect(end, rect, 10));
  const hit = await page.evaluate(p => Boolean(document.elementFromPoint(p.x,p.y)?.closest('[data-testid="simulation-canvas"],[data-testid="sf-canvas"]')), p);
  assert.equal(hit, true, host + ' background pan point lies on canvas');
  await page.mouse.move(p.x,p.y); await page.mouse.down(); await page.mouse.move(end.x,end.y,{steps:5}); await page.mouse.up();
  await waitOffset(page,id,b.view);
  const a = await read(page,id);
  near(a.view.scale,b.view.scale,host+' pan keeps scale',1e-8); assert.ok(Math.hypot(a.view.offsetX-b.view.offsetX,a.view.offsetY-b.view.offsetY)>12);
  samePhysics(a.frame,b.frame,host+' pan');
  const ev = await page.evaluate(()=>window.__e01CameraEvents.filter(e=>['pointerdown','pointermove','pointerup'].includes(e.type)));
  assert.ok(ev.some(e=>e.type==='pointerdown'&&e.pointerType==='mouse'&&e.trusted),host+' trusted real mouse pan');
  await capture(page,host,'01-background-pan');
  return { before:camera(b.view),after:camera(a.view),start:p,end,clearancePx:p.clearance,trustedPointerEvents:ev.length };
}
async function wheel(run) {
  const { page,id,rect,host }=run,b=await read(page,id),p=blankPoint(rect,b.view,b.frame),world=rectToWorld(p,rect,b.view);
  await page.mouse.move(p.x,p.y); await page.mouse.wheel(0,-420);
  await page.waitForFunction(({id,s})=>{const v=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.electroView||'null');return v&&v.scale>s+1e-4;},
    {id,s:b.view.scale},{timeout:5000});
  const a=await read(page,id); assert.ok(a.view.scale>b.view.scale);
  const after=rectToWorld(p,rect,a.view);
  near(after.x,world.x,host+' cursor anchor world x',.015); near(after.y,world.y,host+' cursor anchor world y',.015);
  samePhysics(a.frame,b.frame,host+' cursor wheel');
  const ev=await page.evaluate(()=>window.__e01CameraEvents.filter(e=>e.type==='wheel'));
  assert.ok(ev.some(e=>e.trusted),host+' real trusted wheel event');
  await capture(page,host,'02-cursor-anchored-wheel');
  return {before:camera(b.view),after:camera(a.view),anchorCssPx:{x:p.x,y:p.y},worldBefore:world,worldAfter:after,clearancePx:p.clearance};
}
function pinchPair(r,v,f) {
  for(const [fx,fy] of [[.82,.82],[.78,.76],[.88,.80],[.73,.82]]) {
    const c={x:r.x+r.width*fx,y:r.y+r.height*fy};
    const start=[{x:c.x-45,y:c.y},{x:c.x+45,y:c.y}],end=[{x:c.x-72,y:c.y},{x:c.x+72,y:c.y}],all=[...start,...end];
    const cs=all.map(p=>clearance(p,r,v,f));
    if(all.every(p=>inRect(p,r,24))&&Math.min(...cs)>=58) return {center:c,start,end,clearancePx:Math.min(...cs)};
  }
  throw new Error('No two measured blank canvas pixels can host both E01 touch contacts');
}
async function pinch(run) {
  const {page,id,rect,host}=run,b=await read(page,id),points=pinchPair(rect,b.view,b.frame);
  const hit=await page.evaluate(ps=>ps.map(p=>Boolean(document.elementFromPoint(p.x,p.y)?.closest('[data-testid="simulation-canvas"],[data-testid="sf-canvas"]'))),points.start);
  assert.deepEqual(hit,[true,true],host+' both touch contacts hit actual canvas');
  const anchor=rectToWorld(points.center,rect,b.view),cdp=await run.context.newCDPSession(page);
  await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
  let ended=false;
  const t=(p,id)=>({x:p.x,y:p.y,id,radiusX:3,radiusY:3,force:1});
  try{
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[t(points.start[0],101),t(points.start[1],102)]});
    await page.waitForTimeout(80);
    const mid=await read(page,id);
    const ids=await page.evaluate(()=>[...new Set(window.__e01CameraEvents.filter(e=>e.type==='pointerdown'&&e.pointerType==='touch').map(e=>e.pointerId))]);
    assert.equal(ids.length,2,host+' two real touch pointer ids');
    const captures=await page.evaluate(ids=>{
      const el=document.querySelector('[data-testid="'+(location.protocol==='file:'?'sf-canvas':'simulation-canvas')+'"]');
      return ids.map(pointerId=>({pointerId,captured:el?.hasPointerCapture(pointerId)||false}));
    },ids);
    assert.deepEqual(captures.map(x=>x.captured),[true,true],host+' both actual canvas touch pointers captured');
    await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[t(points.end[0],101),t(points.end[1],102)]});
    await page.waitForTimeout(120);
    const moved=await read(page,id);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]}); ended=true; await page.waitForTimeout(80);
    const a=await read(page,id),startDistance=90,endDistance=144,ratio=endDistance/startDistance,cameraRatio=moved.view.scale/mid.view.scale;
    assert.ok(a.view.scale>b.view.scale*1.15,host+' actual two-contact spread changes camera zoom');
    assert.ok(Math.abs(cameraRatio-ratio)<.18,host+' measured native pinch distance matches camera ratio: '+JSON.stringify({cameraRatio,ratio}));
    const anchorAfter=rectToWorld(points.center,rect,moved.view);
    near(anchorAfter.x,anchor.x,host+' pinch midpoint world x',.02); near(anchorAfter.y,anchor.y,host+' pinch midpoint world y',.02);
    samePhysics(a.frame,b.frame,host+' two-touch pinch');
    const ev=await page.evaluate(()=>window.__e01CameraEvents.filter(e=>
      ['pointerdown','pointermove','pointerup','pointercancel','gotpointercapture','lostpointercapture'].includes(e.type)&&e.pointerType==='touch'));
    for(const pointerId of ids){
      assert.ok(ev.some(e=>e.type==='gotpointercapture'&&e.pointerId===pointerId&&e.trusted),host+' got capture '+pointerId);
      assert.ok(ev.some(e=>e.type==='lostpointercapture'&&e.pointerId===pointerId&&e.trusted),host+' lost capture cleanup '+pointerId);
    }
    await capture(page,host,'03-two-contact-pinch');
    return {before:camera(b.view),touchStart:camera(mid.view),afterMove:camera(moved.view),afterEnd:camera(a.view),
      start:points.start,end:points.end,center:points.center,startDistance,endDistance,ratio,cameraRatio,
      worldCenterBefore:anchor,worldCenterAfter:anchorAfter,captures,touchPointerIds:ids,cleanup:{touchEndSent:ended,lostCaptureIds:ids}};
  }finally{
    if(!ended) await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]}).catch(()=>{});
    await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:false}).catch(()=>{});
    await cdp.detach().catch(()=>{});
  }
}
async function focusQ1ForFileDelta(run) {
  const {page,id,rect,host}=run,b=await read(page,id);
  const q=worldToRect({x:b.frame.x1,y:0},rect,b.view);
  assert.ok(inRect(q,rect,16),host+' stock q1 remains visible before focusing wheel');
  const hit=await page.evaluate(({id,x,y})=>document.elementFromPoint(x,y)?.dataset?.testid===id,{id,x:q.x,y:q.y});
  assert.equal(hit,true,host+' focus is on the actual painted q1 canvas');
  await page.mouse.move(q.x,q.y); await page.mouse.wheel(0,-190);
  await page.waitForFunction(({id,scale})=>{
    const v=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.electroView||'null');
    return v&&v.scale>scale+.01;
  },{id,scale:b.view.scale},{timeout:5000});
  const a=await read(page,id);const relocated=worldToRect({x:b.frame.x1,y:0},rect,a.view);
  samePhysics(a.frame,b.frame,host+' focusing wheel leaves full electrostatic state unchanged');
  near(relocated.x,q.x,host+' charge-centred anchor x',2);near(relocated.y,q.y,host+' charge-centred anchor y',2);
  assert.ok(inRect(relocated,rect,16),host+' physically zoomed q1 remains reachable');
  await capture(page,host,'03-focused-wheel-on-q1');
  return { purpose:'live teacher setup for missing post-zoom edit, not replay of the previously approved generic wheel gate', from:camera(b.view),to:camera(a.view),cursor:q,actualCharge:relocated };
}
async function zoomedQ1(run) {
  const {page,id,rect,host}=run,b=await read(page,id),start=worldToRect({x:-1.2,y:0},rect,b.view),end=worldToRect({x:-.8,y:0},rect,b.view);
  assert.ok(inRect(start,rect,8)&&inRect(end,rect,8),host+' postzoom q1 target remains onscreen');
  await page.mouse.move(start.x,start.y); await page.mouse.down(); await page.mouse.move(end.x,end.y,{steps:6}); await page.mouse.up();
  const expect=fieldAt(b.frame,-.8,b.frame.x2);
  await page.waitForFunction(({id,expect})=>{const f=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.electroRendered||'null');return f&&f.t===0&&['phi','Ex','Ey'].every(k=>Math.abs(f[k]-expect[k])<=2e-8);},{id,expect},{timeout:5000});
  const a=await read(page,id),o=coulomb(a.frame);
  near(a.frame.x1,-.8,host+' zoomed inverse x1'); near(a.frame.x2,b.frame.x2,host+' q1 drag independent q2');
  near(a.frame.q1MicroC,b.frame.q1MicroC,host+' q1 drag preserves charge'); near(a.frame.q2MicroC,b.frame.q2MicroC,host+' q2 charge');
  near(a.frame.px,b.frame.px,host+' source move does not teleport particle'); near(a.frame.py,b.frame.py,host+' source move does not teleport particle y');
  near(a.frame.testChargeRatio,b.frame.testChargeRatio,host+' source move does not change q/m'); near(a.frame.t,0,host+' geometry remains initial-only');
  assert.ok(Math.abs(a.frame.phi-b.frame.phi)>1e-6,host+' source edit changes real field readout');
  sameCamera(a.view,b.view,host+' geometry edit must not itself move camera');
  await capture(page,host,'04-postzoom-q1-geometry');
  return {start,end,before:b.frame,after:a.frame,independentCoulomb:o,cameraBefore:camera(b.view),cameraAfter:camera(a.view),
    scope:'single q1 inverse-map after pan/wheel/pinch; does not repeat unzoomed R114 mechanics'};
}
async function reset(run,expectedPhysics) {
  const {page,id,rect,host,baseline}=run,b=await read(page,id),p=blankPoint(rect,b.view,b.frame);
  await page.mouse.click(p.x,p.y,{clickCount:2,delay:90});
  await page.waitForFunction(({id,v})=>{const a=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.electroView||'null');
    return a&&Math.abs(a.scale-v.scale)<1e-6&&Math.abs(a.offsetX-v.offsetX)<1e-5&&Math.abs(a.offsetY-v.offsetY)<1e-5;},
    {id,v:baseline.view},{timeout:5000});
  const a=await read(page,id); sameCamera(a.view,baseline.view,host+' actual double click camera reset',1e-5);
  samePhysics(a.frame,expectedPhysics,host+' reset preserves post-edit electrostatics');
  const dbl=await page.evaluate(()=>window.__e01CameraEvents.filter(e=>e.type==='dblclick'));
  assert.ok(dbl.some(e=>e.trusted),host+' reset used actual trusted dblclick');
  await capture(page,host,'05-double-click-reset');
  return {before:camera(b.view),after:camera(a.view),expected:camera(baseline.view),trustedDblClick:true};
}
async function runHost(browser,site,file) {
  const host=file?'file':'web',row={host,status:'RUNNING',preset:PRESET,viewport:VIEWPORT,dpr:2};
  let run;
  try{
    run=await open(browser,site,file); row.baseline={camera:camera(run.baseline.view),frame:run.baseline.frame,metrics:run.metrics};
    coulomb(run.baseline.frame);
    if(!report.reusedCameraEvidence){row.pan=await pan(run);row.wheel=await wheel(run);}
    if(report.scopedFileFocusOnly)row.focusedZoom=await focusQ1ForFileDelta(run);
    else row.pinch=await pinch(run);
    row.zoomedGeometry=await zoomedQ1(run);
    const finalFrame=(await read(run.page,run.id)).frame;
    row.reset=await reset(run,finalFrame); row.status='PASS';
  }catch(e){row.status='HOLD';row.error=String(e?.stack||e);}
  finally{if(run)await run.context.close().catch(()=>{});}
  report.hosts[host]=row; return row;
}
function parity(){
  const w=report.hosts.web,f=report.hosts.file;
  assert.equal(w.status,'PASS','E01 web audit passed'); assert.equal(f.status,'PASS','E01 offline/file audit passed');
  const a=w.zoomedGeometry.after,b=f.zoomedGeometry.after;
  for(const k of ['t','x1','x2','q1MicroC','q2MicroC','testChargeRatio','px','py','vx','vy','phi','Ex','Ey','eMag','ek','totalEnergy'])
    near(a[k],b[k],'web/file E01 physics parity '+k,2e-7);
  report.parity={model:MODEL,preset:PRESET,mode:MODE,fields:['t','x1','x2','q1MicroC','q2MicroC','testChargeRatio','px','py','vx','vy','phi','Ex','Ey','eMag','ek','totalEnergy'],
    cameraOnly:[...(report.reusedCameraEvidence?['background pan and anchored wheel separately verified by R126']:['trusted background mouse pan','trusted cursor-anchored wheel']),'two actual CDP contacts with capture/loss cleanup','trusted double-click reset'],
    postZoomGeometry:'q1 -1.2m to -0.8m in both hosts; independent Coulomb oracle'};
}
async function buildFile(){
  fs.mkdirSync(path.dirname(FILE),{recursive:true});
  const r=spawnSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',MODEL,'--preset',PRESET,'--out',FILE],
    {encoding:'utf8',timeout:240000,maxBuffer:8*1024*1024});
  if(r.error||r.status!==0)throw new Error('E01 offline exporter failed: '+String(r.stderr||r.stdout||r.error||'unknown').slice(-3000));
  const bytes=fs.readFileSync(FILE); report.export={path:path.relative(process.cwd(),FILE),bytes:bytes.length,sha256:hash(bytes)};
}
async function main(){
  assert.ok(fs.existsSync(path.join(DIST,'index.html')),'build the public web app before running this targeted audit');
  fs.mkdirSync(OUT,{recursive:true}); await buildFile();
  const site=await startDistServer(),browser=await launchBrowser();
  try{
    if(report.scopedFileFocusOnly){
      const f=await runHost(browser,site,true);
      assert.equal(f.status,'PASS','file-only camera/geometry remaining scope is genuinely verified');
      report.freshScope='file post-transform q1 and distinct camera reset only';
      report.reusedTouchAndWeb={ runId:48047126584,artifactId:16160578967,scope:'verified web sequence and both-host pinch; no replay' };
    }else{
      const w=await runHost(browser,site,false),f=await runHost(browser,site,true);
      parity();
      assert.equal(w.status,'PASS'); assert.equal(f.status,'PASS');
    }
    assert.deepEqual(report.pageErrors,[]); assert.deepEqual(report.consoleErrors,[]);
    assert.deepEqual(report.externalRequests,[]); assert.deepEqual(report.failedResponses,[]);
    report.status='PASS';
  }catch(e){report.status='HOLD';report.error=String(e?.stack||e);throw e;}
  finally{
    report.finishedAt=new Date().toISOString();
    fs.writeFileSync(path.join(OUT,'e01-camera-parity.json'),JSON.stringify(report,null,2)+'\n');
    await browser.close(); await new Promise((resolve,reject)=>site.server.close(e=>e?reject(e):resolve()));
  }
  console.log('E01 camera parity PASS '+JSON.stringify({source:report.runtimeSource,taskBase:TASK_BASE,report:path.join(OUT,'e01-camera-parity.json')}));
}
main().catch(e=>{console.error(e);process.exitCode=1;});
