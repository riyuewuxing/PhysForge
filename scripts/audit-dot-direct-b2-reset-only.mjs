#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const TASK_BASE = 'c8027e9d1f81423feb9cde749d111e3e44d4a313';
const MODEL = 'builder-circuit-mna';
const PRESET = 'series-parallel-branches';
const TOPOLOGY = 'series-parallel-dynamic';
const VIEWPORT = { width: 1440, height: 900 };
const OUT = path.resolve(process.env.PF_B2_RESET_OUT || 'artifacts/dot-direct-b2-reset-only');
const FILE = path.join(OUT, 'singlefile', 'b2-series-parallel.html');
const DIST = path.resolve('apps/web/dist');
const CAMERA_KEYS = ['width','height','scale','offsetX','offsetY'];
const canvasId = file => file ? 'sf-canvas' : 'simulation-canvas';
const paramId = (file,key) => (file ? 'sf-param-' : 'param-slider-') + key;
const sha256 = b => createHash('sha256').update(b).digest('hex');
const report = {
  task: 'B2 camera reset-only follow-up after changing Rp to 9 Ω; test true panel-closed baseline, one real pan, trusted double-click reset, and retained physics.',
  taskBase: TASK_BASE,
  sourceRevision: process.env.GITHUB_SHA || (()=>{try{return execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();}catch{return 'UNKNOWN';}})(),
  model: MODEL,
  preset: PRESET,
  topology: TOPOLOGY,
  viewport: { ...VIEWPORT, deviceScaleFactor: 2 },
  scope: {
    hosts: ['web','file:// disconnected standalone'],
    onlyModel: MODEL,
    onlyPreset: PRESET,
    setup: 'Use native inspector range keyboard input only to establish exact Rp=9 Ω; no direct canvas handle qualification is repeated. One real short mouse pan is retained solely as the minimum changed-camera precondition for reset.',
    test: 'After recording the actual closed-panel view at Rp=9 Ω, execute one trusted background pan, then a trusted real canvas double-click; verify exact closed-layout camera restoration and rendered-state identity.',
    reused: [
      { runId: 48051758885, artifactId: 16163493722, receipt: 'R144', scope: 'both hosts already passed captured native two-contact pinch, anchored wheel, actual zoomed canvas Rp 3→9 drag, and independent DC/KCL/KVL/power readbacks; reuse those results, do not replay the broad suite' },
    ],
    rootCause: 'R144 reset inputs reached the trusted dblclick on the real canvas. Its inspector was reopened at the end of Rp readback; comparing a panel-open reset target against the earlier closed-panel baseline was a layout mismatch. This focused audit closes the panel and captures the matching baseline before pan/reset.',
    hardwareTouch: 'NOT_RUN; this is browser-level only.',
    fullModelAcceptance: 'NOT_RUN; one B2 topology and one preset, camera reset only.'
  },
  webDist: null,
  fileFixture: null,
  hostsRun: {},
  screenshots: [],
  pageErrors: [],
  consoleErrors: [],
  externalRequests: [],
  failedRequests: [],
  failedResponses: [],
  status: 'RUNNING'
};

function close(a,b,label,tol=1e-7) {
  assert.ok(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=tol*Math.max(1,Math.abs(b)),
    label+': expected '+b+' ± '+tol+', got '+a);
}
function camera(v) { return Object.fromEntries(CAMERA_KEYS.map(k=>[k,v?.[k]])); }
function sameCamera(a,b,label,tol=1e-6) {
  for(const k of CAMERA_KEYS)close(a?.[k],b?.[k],label+' '+k,tol);
}
function sameState(a,b,label) {
  assert.deepEqual(a,b,label+': camera-only gesture must preserve the exact rendered model-state identity');
}
function ppm(v) { return Math.max(1e-8,Math.min(v.width,v.height)*0.24*v.scale); }
function worldToPage(point,snapshot) {
  const v=snapshot.view,r=snapshot.rect,p=ppm(v);
  return {x:r.x+(0.45*v.width+v.offsetX+point.x*p)*r.width/v.width,
    y:r.y+(0.50*v.height+v.offsetY-point.y*p)*r.height/v.height};
}
function pageToWorld(point,snapshot) {
  const v=snapshot.view,r=snapshot.rect,p=ppm(v);
  return {x:((point.x-r.x)*v.width/r.width-0.45*v.width-v.offsetX)/p,
    y:(0.50*v.height+v.offsetY-(point.y-r.y)*v.height/r.height)/p};
}
function handleWorld(rp) { return {x:1.7,y:-0.7+(rp/20)*1.4}; }
function inRect(p,r,m=18) {
  return p.x>=r.x+m&&p.x<=r.x+r.width-m&&p.y>=r.y+m&&p.y<=r.y+r.height-m;
}
function expectedCircuit(p,rp) {
  assert.ok(rp>0&&p.r2>0,'positive resistances required');
  const parallel=p.r2*rp/(p.r2+rp),current=p.emf/(p.internalR+p.r1+parallel);
  const terminal=p.emf-current*p.internalR,branchVoltage=current*parallel;
  const i1=branchVoltage/p.r2,i2=branchVoltage/rp;
  return {parallel,totalCurrent:current,terminalVoltage:terminal,branchCurrent1:i1,branchCurrent2:i2,
    outputPower:terminal*current,sourcePower:p.emf*current,
    resistorLoss:p.internalR*current*current+p.r1*current*current+p.r2*i1*i1+rp*i2*i2};
}
function verifyState(s,p,rp,label) {
  assert.ok(s,label+' actual b2Rendered state exists');
  assert.equal(s.topology,TOPOLOGY,label+' exact topology');
  close(s.t,0,label+' initial DC state');
  assert.equal(s.solutionDefined,1,label+' solution defined');
  const e=expectedCircuit(p,rp);
  for(const k of ['totalCurrent','terminalVoltage','branchCurrent1','branchCurrent2','outputPower'])
    close(s[k],e[k],label+' independent '+k,3e-7);
  close(s.branchCurrent1+s.branchCurrent2,s.totalCurrent,label+' independent KCL',3e-7);
  close(s.terminalVoltage+s.totalCurrent*p.internalR,p.emf,label+' independent source KVL',3e-7);
  close(e.sourcePower,e.resistorLoss,label+' independent power balance',5e-7);
  return {expected:e,rendered:{topology:s.topology,t:s.t,solutionDefined:s.solutionDefined,
    totalCurrent:s.totalCurrent,terminalVoltage:s.terminalVoltage,branchCurrent1:s.branchCurrent1,
    branchCurrent2:s.branchCurrent2,outputPower:s.outputPower}};
}
async function read(page,file) {
  return page.getByTestId(canvasId(file)).evaluate(el=>{
    const r=el.getBoundingClientRect();
    return {rendered:JSON.parse(el.dataset.b2Rendered||'null'),view:JSON.parse(el.dataset.b2View||'null'),
      rect:r.toJSON(),canvas:{width:el.width,height:el.height,clientWidth:el.clientWidth,clientHeight:el.clientHeight},
      touchAction:getComputedStyle(el).touchAction};
  });
}
async function readInputs(page,file) {
  const id=file?'sf-parameter-panel':'right-control-panel';
  return page.getByTestId(id).evaluate(panel=>Array.from(
    panel.querySelectorAll('input[type="range"],input[type="number"],input[type="checkbox"],select'),
    el=>({testId:el.getAttribute('data-testid')||'',type:el.type||el.tagName.toLowerCase(),
      value:el.type==='checkbox'?Boolean(el.checked):String(el.value)})));
}
function valuesById(rows) { return Object.fromEntries(rows.filter(x=>x.testId).map(x=>[x.testId,x.value])); }
function modelParams(rows,file) {
  const v=valuesById(rows),p=file?'sf-param-':'param-slider-';
  const out={emf:Number(v[p+'emf']),internalR:Number(v[p+'internalR']),r1:Number(v[p+'r1']),
    r2:Number(v[p+'r2']),sliderR:Number(v[p+'sliderR'])};
  for(const [k,x] of Object.entries(out))assert.ok(Number.isFinite(x),'actual panel exposes '+k);
  return out;
}
async function waitFrame(page) {
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  await page.waitForTimeout(80);
}
async function openPanel(page,file) {
  if(file){
    const t=page.getByTestId('sf-toggle-parameters');
    if(await t.getAttribute('aria-expanded')!=='true')await t.click();
    await page.getByTestId('sf-parameter-panel').waitFor({state:'visible'});
    const l=page.getByTestId('sf-layer-schematic');
    await l.waitFor({state:'visible'});if(!await l.isChecked())await l.check();
    return {panelId:'sf-parameter-panel',layerChecked:await l.isChecked()};
  }
  const panel=page.getByTestId('right-control-panel');
  if(!await panel.isVisible()){
    const rail=page.getByTestId('rail-btn-parameters');
    if(await rail.count()&&await rail.isVisible()){
      if(await rail.getAttribute('aria-expanded')!=='true')await rail.click();
    }else{
      const menu=page.getByTestId('btn-tools-menu');
      if(await menu.count()&&!await menu.isVisible())await menu.click();
      await page.getByTestId('btn-tools-parameter-panel').click();
    }
    await panel.waitFor({state:'visible'});
  }
  const details=panel.locator('details').filter({hasText:'更多参数与图层'}).first();
  if(await details.count()&&!await details.evaluate(el=>el.open))await details.locator('summary').click();
  const layer=page.getByRole('checkbox',{name:'交互电路图与节点电势'});
  await layer.waitFor({state:'visible'});if(!await layer.isChecked())await layer.check();
  return {panelId:'right-control-panel',layerChecked:await layer.isChecked()};
}
async function closePanel(page,file) {
  if(file){
    const t=page.getByTestId('sf-toggle-parameters');
    if(await t.getAttribute('aria-expanded')==='true')await t.click();
    await page.getByTestId('sf-parameter-panel').waitFor({state:'hidden'});
  }else{
    const close=page.getByTestId('btn-close-parameter-panel');
    if(await close.count()&&await close.isVisible())await close.click();
    await page.getByTestId('right-control-panel').waitFor({state:'hidden'});
    const menu=page.getByTestId('tools-menu');
    if(await menu.count()&&await menu.isVisible()){
      const toggle=page.getByTestId('btn-tools-menu');
      if(await toggle.count()&&await toggle.isVisible()){await toggle.click();await menu.waitFor({state:'hidden'});}
    }
  }
  await waitFrame(page);
  const id=file?'sf-parameter-panel':'right-control-panel';
  const state=await page.evaluate(panelId=>{
    const el=document.querySelector('[data-testid="'+panelId+'"]');
    if(!el)return {present:false,visible:false,rect:null,pointerEvents:null,display:null};
    const css=getComputedStyle(el),r=el.getBoundingClientRect();
    const visible=css.display!=='none'&&css.visibility!=='hidden'&&Number(css.opacity)>0&&
      r.width>0&&r.height>0&&r.right>0&&r.bottom>0&&r.left<innerWidth&&r.top<innerHeight;
    return {present:true,visible,rect:r.toJSON(),pointerEvents:css.pointerEvents,display:css.display,
      visibility:css.visibility,opacity:css.opacity,ariaExpanded:el.getAttribute('aria-expanded')};
  },id);
  assert.equal(state.visible,false,(file?'file':'web')+' inspector must be actually absent/off-canvas before baseline');
  let toggleExpanded=null;
  if(file)toggleExpanded=await page.getByTestId('sf-toggle-parameters').getAttribute('aria-expanded');
  else{
    const rail=page.getByTestId('rail-btn-parameters');
    if(await rail.count())toggleExpanded=await rail.getAttribute('aria-expanded');
  }
  return {panelId:id,state,toggleExpanded};
}
async function hitCanvas(page,file,point) {
  return page.evaluate(({file,point})=>{
    const el=document.elementFromPoint(point.x,point.y),canvas=document.querySelector('[data-testid="'+(file?'sf-canvas':'simulation-canvas')+'"]');
    return {targetTestId:el?.closest('[data-testid]')?.getAttribute('data-testid')||null,
      isCanvas:el===canvas||Boolean(el?.closest('[data-testid="'+(file?'sf-canvas':'simulation-canvas')+'"]'))};
  },{file,point});
}
async function choosePoint(page,file,snapshot,rp,label) {
  const r=snapshot.rect,h=worldToPage(handleWorld(rp),snapshot),fractions=[
    [0.10,0.18],[0.24,0.18],[0.42,0.18],[0.62,0.18],[0.80,0.18],[0.92,0.18],
    [0.10,0.35],[0.24,0.35],[0.42,0.35],[0.62,0.35],[0.80,0.35],[0.92,0.35],
    [0.10,0.55],[0.24,0.55],[0.42,0.55],[0.62,0.55],[0.80,0.55],[0.92,0.55],
    [0.10,0.78],[0.24,0.78],[0.42,0.78],[0.62,0.78],[0.80,0.78],[0.92,0.78]];
  const tested=[];
  const candidates=fractions.map(([fx,fy])=>({x:r.x+r.width*fx,y:r.y+r.height*fy,fx,fy,
    clearance:Math.hypot(r.x+r.width*fx-h.x,r.y+r.height*fy-h.y)}))
    .filter(p=>inRect(p,r,24)&&p.clearance>=84).sort((a,b)=>b.clearance-a.clearance);
  for(const p of candidates){
    const hit=await hitCanvas(page,file,p);tested.push({...p,hit});
    if(hit.isCanvas)return {...p,hitTest:hit,testedCandidates:tested,label};
  }
  throw new Error('No true canvas hit-test candidate for '+label+'; tested='+JSON.stringify(tested.slice(0,8)));
}
async function choosePanPair(page,file,snapshot,rp) {
  const tested=[],delta={x:34,y:24},handle=worldToPage(handleWorld(rp),snapshot);
  for(const p of await allCanvasCandidates(snapshot,rp)){
    const end={x:p.x+delta.x,y:p.y+delta.y};
    if(!inRect(end,snapshot.rect,24)||Math.hypot(end.x-handle.x,end.y-handle.y)<84)continue;
    const startHit=await hitCanvas(page,file,p),endHit=await hitCanvas(page,file,end);
    tested.push({start:{x:p.x,y:p.y,hit:startHit},end:{x:end.x,y:end.y,hit:endHit}});
    if(startHit.isCanvas&&endHit.isCanvas)return {start:p,end,delta,startHit,endHit,testedCandidates:tested};
  }
  throw new Error('No two-ended canvas pan hit-test pair; tested='+JSON.stringify(tested.slice(0,8)));
}
async function allCanvasCandidates(snapshot,rp) {
  const r=snapshot.rect,h=worldToPage(handleWorld(rp),snapshot);
  const fs=[[.10,.18],[.24,.18],[.42,.18],[.62,.18],[.80,.18],[.92,.18],
    [.10,.35],[.24,.35],[.42,.35],[.62,.35],[.80,.35],[.92,.35],
    [.10,.55],[.24,.55],[.42,.55],[.62,.55],[.80,.55],[.92,.55],
    [.10,.78],[.24,.78],[.42,.78],[.62,.78],[.80,.78],[.92,.78]];
  return fs.map(([fx,fy])=>({x:r.x+r.width*fx,y:r.y+r.height*fy,fx,fy,
    clearance:Math.hypot(r.x+r.width*fx-h.x,r.y+r.height*fy-h.y)}))
    .filter(p=>inRect(p,r,24)&&p.clearance>=84).sort((a,b)=>b.clearance-a.clearance);
}
async function installTrace(page,file) {
  await page.evaluate(file=>{
    window.__b2ResetTrace=[];
    const id=file?'sf-canvas':'simulation-canvas';
    for(const type of ['pointerdown','pointermove','pointerup','pointercancel','gotpointercapture',
      'lostpointercapture','dblclick','keydown','input','change']){
      document.addEventListener(type,event=>{
        const target=event.target instanceof Element?event.target:null;
        const canvas=document.querySelector('[data-testid="'+id+'"]');
        const item={type,trusted:event.isTrusted,key:event.key||null,detail:Number.isFinite(event.detail)?event.detail:null,
          pointerId:Number.isFinite(event.pointerId)?event.pointerId:null,pointerType:event.pointerType||null,
          button:Number.isFinite(event.button)?event.button:null,buttons:Number.isFinite(event.buttons)?event.buttons:null,
          clientX:Number.isFinite(event.clientX)?event.clientX:null,clientY:Number.isFinite(event.clientY)?event.clientY:null,
          targetTestId:target?.closest('[data-testid]')?.getAttribute('data-testid')||null,
          hitTestId:Number.isFinite(event.clientX)&&Number.isFinite(event.clientY)
            ?document.elementFromPoint(event.clientX,event.clientY)?.closest('[data-testid]')?.getAttribute('data-testid')||null:null,
          captureAtListener:Number.isFinite(event.pointerId)&&canvas?canvas.hasPointerCapture(event.pointerId):null,
          targetValue:target&&'value'in target?String(target.value):null,time:performance.now()};
        window.__b2ResetTrace.push(item);
        if(Number.isFinite(event.pointerId))queueMicrotask(()=>{item.captureAfterDispatch=canvas?canvas.hasPointerCapture(event.pointerId):false;});
        if(window.__b2ResetTrace.length>400)window.__b2ResetTrace.shift();
      },true);
    }
  },file);
}
async function clearTrace(page){await page.evaluate(()=>{window.__b2ResetTrace=[];});}
async function trace(page){return page.evaluate(()=>JSON.parse(JSON.stringify(window.__b2ResetTrace||[])));}
function assertCapturedPan(ev,id,label) {
  const down=ev.find(e=>e.type==='pointerdown'&&e.pointerType==='mouse'&&e.targetTestId===id);
  const got=down&&ev.find(e=>e.type==='gotpointercapture'&&e.pointerId===down.pointerId&&e.targetTestId===id);
  const up=down&&ev.find(e=>e.type==='pointerup'&&e.pointerId===down.pointerId);
  const lost=down&&ev.find(e=>e.type==='lostpointercapture'&&e.pointerId===down.pointerId);
  const moves=down&&got&&up?ev.filter(e=>e.type==='pointermove'&&e.pointerId===down.pointerId&&
    e.time>=got.time&&e.time<=up.time&&e.captureAtListener===true):[];
  assert.ok(down?.trusted,label+' trusted mouse pointerdown on canvas');
  assert.ok(got?.trusted,label+' actual browser gotpointercapture');
  assert.ok(moves.length>0,label+' actual pointermove while canvas owns capture');
  assert.ok(up?.trusted&&lost?.trusted&&lost.time>=up.time,label+' trusted release/lost-capture lifecycle');
  return {down,got,moves,up,lost};
}
async function waitForCamera(page,file,target) {
  const id=canvasId(file),expected=camera(target.view);
  await page.waitForFunction(({id,expected})=>{
    const el=document.querySelector('[data-testid="'+id+'"]'),v=JSON.parse(el?.dataset.b2View||'null');
    return v&&Math.abs(v.width-expected.width)<1e-6&&Math.abs(v.height-expected.height)<1e-6&&
      Math.abs(v.scale-expected.scale)<1e-6&&Math.abs(v.offsetX-expected.offsetX)<1e-4&&
      Math.abs(v.offsetY-expected.offsetY)<1e-4;
  },{id,expected},{timeout:8000});
}
async function screenshot(page,host,row,phase) {
  const filename=host+'-'+phase+'.png',bytes=await page.screenshot({path:path.join(OUT,filename),animations:'disabled'});
  const item={host,phase,filename,bytes:bytes.length,sha256:sha256(bytes),
    pngWidth:bytes.readUInt32BE(16),pngHeight:bytes.readUInt32BE(20)};
  report.screenshots.push(item);row.screenshots.push(item);return item;
}
async function runHost(browser,site,file) {
  const host=file?'file':'web',row={host,status:'RUNNING',screenshots:[]};
  let context=null,page=null;
  try {
    context=await browser.newContext({viewport:VIEWPORT,deviceScaleFactor:2,isMobile:false,hasTouch:false,
      locale:'zh-CN',colorScheme:'dark',offline:file,serviceWorkers:'block'});
    page=await context.newPage();page.setDefaultTimeout(12000);
    page.on('pageerror',e=>report.pageErrors.push(host+': '+e.message));
    page.on('console',m=>{if(m.type()==='error')report.consoleErrors.push(host+': '+m.text());});
    page.on('request',r=>{if(/^https?:/i.test(r.url())&&(file||!r.url().startsWith(site.origin+'/')))report.externalRequests.push(host+': '+r.url());});
    page.on('requestfailed',r=>report.failedRequests.push(host+': '+r.url()+' :: '+r.failure()?.errorText));
    page.on('response',r=>{if(r.status()>=400)report.failedResponses.push(host+': '+r.status()+' '+r.url());});
    await page.goto(file?pathToFileURL(FILE).href:site.origin+'/PhysForge/?model='+encodeURIComponent(MODEL),{waitUntil:'domcontentloaded'});
    if(file){
      await page.getByTestId('singlefile-shell').waitFor({state:'visible'});
      assert.equal(await page.getByTestId('singlefile-shell').getAttribute('data-model-id'),MODEL,'exact standalone model');
      const preset=page.locator('[data-preset-id="'+PRESET+'"]');
      await preset.waitFor({state:'visible'});if(await preset.getAttribute('aria-pressed')!=='true')await preset.click();
      assert.equal(await preset.getAttribute('aria-pressed'),'true','exact standalone preset');
    }else{
      await page.getByTestId('app-shell').waitFor({state:'visible'});
      await page.getByTestId('preset-select').selectOption(PRESET);
    }
    const panel=await openPanel(page,file);
    const initialRows=await readInputs(page,file),initialParams=modelParams(initialRows,file);
    assert.equal(initialParams.emf,12,'exact source emf');assert.equal(initialParams.internalR,2,'exact source internal R');
    assert.equal(initialParams.r1,4,'exact R1');assert.equal(initialParams.r2,6,'exact R2');
    assert.equal(initialParams.sliderR,3,'exact preset Rp before setup');
    const range=page.getByTestId(paramId(file,'sliderR'));
    assert.equal(await range.getAttribute('min'),'0','Rp range min');
    assert.equal(await range.getAttribute('max'),'20','Rp range max');
    assert.equal(await range.getAttribute('step'),'0.5','Rp range step');
    await installTrace(page,file);await clearTrace(page);
    await range.focus();
    await range.press('Home');
    for(let i=0;i<18;i++)await range.press('ArrowRight');
    await page.waitForFunction(id=>Number(document.querySelector('[data-testid="'+id+'"]')?.value)===9,
      paramId(file,'sliderR'),{timeout:5000});
    const setupEvents=await trace(page);
    const rpKeyEvents=setupEvents.filter(e=>e.type==='keydown'&&e.targetTestId===paramId(file,'sliderR'));
    const rpInputEvents=setupEvents.filter(e=>e.type==='input'&&e.targetTestId===paramId(file,'sliderR'));
    assert.ok(rpKeyEvents.length>=19&&rpKeyEvents.every(e=>e.trusted),'Rp=9 setup uses real trusted range-key input');
    assert.ok(rpInputEvents.length>0&&rpInputEvents.every(e=>e.trusted),'Rp=9 setup causes trusted input events');
    const setupRows=await readInputs(page,file),params=modelParams(setupRows,file);
    assert.equal(params.sliderR,9,'real native range input set Rp to 9 Ω');
    const setupExpected=expectedCircuit(params,9);
    await page.waitForFunction(({id,expected})=>{
      const state=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.b2Rendered||'null');
      return state&&state.topology==='series-parallel-dynamic'&&state.t===0&&state.solutionDefined===1&&
        Math.abs(Number(state.totalCurrent)-expected.totalCurrent)<=3e-7*Math.max(1,Math.abs(expected.totalCurrent));
    },{id:canvasId(file),expected:setupExpected},{timeout:8000});
    const setup=await read(page,file),setupOracle=verifyState(setup.rendered,params,9,host+' Rp=9 independent state');
    await screenshot(page,host,row,'00-rp9-panel-open');
    row.setup={panel,initialParams,params,rangeEvents:{keys:rpKeyEvents.length,inputs:rpInputEvents.length,
      trace:setupEvents},oracle:setupOracle,renderedState:setup.rendered};
    const closedPanel=await closePanel(page,file);
    const baseline=await read(page,file);
    assert.deepEqual(baseline.rendered,setup.rendered,host+' closing inspector preserves Rp=9 rendered-state identity');
    assert.ok(baseline.view&&baseline.rect.width>0&&baseline.rect.height>0,host+' actual closed-panel viewport exists');
    close(baseline.view.width,baseline.rect.width,host+' viewport width matches closed canvas CSS width',1e-6);
    close(baseline.view.height,baseline.rect.height,host+' viewport height matches closed canvas CSS height',1e-6);
    row.closedPanelProof=closedPanel;
    row.closedBaseline={camera:camera(baseline.view),view:baseline.view,rect:baseline.rect,canvas:baseline.canvas,rendered:baseline.rendered};
    await screenshot(page,host,row,'01-rp9-closed-panel-baseline');
    const panPair=await choosePanPair(page,file,baseline,9);
    assert.ok(inRect(panPair.end,baseline.rect,24),host+' pan endpoint remains in actual closed canvas');
    assert.equal((await hitCanvas(page,file,panPair.start)).isCanvas,true,host+' pan start hits actual canvas');
    assert.equal((await hitCanvas(page,file,panPair.end)).isCanvas,true,host+' pan end hits actual canvas');
    await clearTrace(page);await page.mouse.move(panPair.start.x,panPair.start.y);await page.mouse.down();
    await page.mouse.move(panPair.end.x,panPair.end.y,{steps:5});await page.mouse.up();
    await page.waitForFunction(({id,old})=>{
      const v=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.b2View||'null');
      return v&&Math.hypot(v.offsetX-old.offsetX,v.offsetY-old.offsetY)>1e-4;
    },{id:canvasId(file),old:camera(baseline.view)},{timeout:6000});
    const afterPan=await read(page,file),panTrace=await trace(page);
    const capturedPan=assertCapturedPan(panTrace,canvasId(file),host+' minimal camera pre-reset pan');
    close(afterPan.view.scale,baseline.view.scale,host+' pan preserves scale',1e-8);
    close(afterPan.view.offsetX-baseline.view.offsetX,panPair.delta.x*baseline.view.width/baseline.rect.width,host+' real pan dx maps through measured canvas',1e-5);
    close(afterPan.view.offsetY-baseline.view.offsetY,panPair.delta.y*baseline.view.height/baseline.rect.height,host+' real pan dy maps through measured canvas',1e-5);
    sameState(afterPan.rendered,baseline.rendered,host+' pan');
    row.pan={start:panPair.start,end:panPair.end,deltaCss:panPair.delta,hitTests:{start:panPair.startHit,end:panPair.endHit},
      cameraBefore:camera(baseline.view),cameraAfter:camera(afterPan.view),pointerCapture:capturedPan,events:panTrace,physicsPreserved:true};
    await screenshot(page,host,row,'02-rp9-panned-before-reset');
    const point=await choosePoint(page,file,afterPan,9,'double-click reset');
    assert.equal((await hitCanvas(page,file,point)).isCanvas,true,host+' trusted double-click point hits the actual canvas');
    const beforeReset=await read(page,file);
    assert.equal(beforeReset.rendered.topology,TOPOLOGY,host+' Rp9 topology remains selected');
    sameState(beforeReset.rendered,baseline.rendered,host+' pre-reset exact Rp9 state');
    await clearTrace(page);
    await page.mouse.dblclick(point.x,point.y,{delay:90});
    await waitForCamera(page,file,baseline);
    const reset=await read(page,file),resetTrace=await trace(page);
    const dbl=resetTrace.find(e=>e.type==='dblclick'&&e.trusted&&e.detail===2&&e.targetTestId===canvasId(file));
    assert.ok(dbl,host+' actual trusted dblclick detail=2 targeted real model canvas');
    sameCamera(reset.view,baseline.view,host+' closed-layout double-click camera restoration',1e-6);
    sameState(reset.rendered,baseline.rendered,host+' double-click camera reset');
    const resetOracle=verifyState(reset.rendered,params,9,host+' post-reset Rp9 independent KCL/KVL/power');
    row.reset={point,hitTest:point.hitTest,testedCandidates:point.testedCandidates,dblclick:dbl,
      before:camera(beforeReset.view),after:camera(reset.view),expectedClosedPanelCamera:camera(baseline.view),
      viewportBefore:beforeReset.rect,viewportAfter:reset.rect,renderedBefore:beforeReset.rendered,renderedAfter:reset.rendered,
      stateIdentityPreserved:true,oracle:resetOracle,events:resetTrace};
    await screenshot(page,host,row,'03-rp9-after-trusted-reset');
    await openPanel(page,file);
    const finalRows=await readInputs(page,file),finalParams=modelParams(finalRows,file);
    assert.equal(finalParams.sliderR,9,host+' actual panel still reports Rp=9 after reset');
    for(const key of ['emf','internalR','r1','r2'])assert.equal(finalParams[key],params[key],host+' reset preserves '+key);
    const finalRendered=await read(page,file);
    sameState(finalRendered.rendered,reset.rendered,host+' final panel verification');
    const finalClosedProof=await closePanel(page,file);
    const finalClosed=await read(page,file);
    sameCamera(finalClosed.view,baseline.view,host+' closing post-reset verification panel returns to same closed baseline',1e-6);
    sameState(finalClosed.rendered,reset.rendered,host+' final closed Rp9 state');
    row.final={params:finalParams,rendered:finalClosed.rendered,closedPanelProof:finalClosedProof,camera:camera(finalClosed.view)};
    row.status='PASS_SCOPED_B2_RESET_ONLY';
    report.hostsRun[host]=row;
  }catch(error){
    row.status='HOLD';row.error=String(error?.stack||error);
    try{if(page){row.failureSnapshot=await read(page,file);row.failureEvents=await trace(page);await screenshot(page,host,row,'HOLD');}}catch{}
  }finally{if(context)await context.close().catch(()=>{});}
  report.hostsRun[host]=row;
  return row;
}
async function main(){
  let site=null,browser=null;
  try{
    fs.mkdirSync(OUT,{recursive:true});fs.mkdirSync(path.dirname(FILE),{recursive:true});
    const distFile=path.join(DIST,'index.html');
    assert.ok(fs.existsSync(distFile),'public prebuilt web dist required; this audit does not build');
    report.webDist={path:path.relative(process.cwd(),distFile),sha256:sha256(fs.readFileSync(distFile))};
    const fixture=spawnSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',MODEL,'--preset',PRESET,'--out',FILE],
      {encoding:'utf8',timeout:240000,maxBuffer:8*1024*1024});
    if(fixture.error||fixture.status!==0)throw new Error('standalone B2 fixture export failed: '+String(fixture.stderr||fixture.stdout||fixture.error||'unknown').slice(-2500));
    const fileBytes=fs.readFileSync(FILE);report.fileFixture={path:path.relative(process.cwd(),FILE),bytes:fileBytes.length,sha256:sha256(fileBytes)};
    site=await startDistServer();browser=await launchBrowser();
    await runHost(browser,site,false);await runHost(browser,site,true);
    report.globalChecks={noPageErrors:report.pageErrors.length===0,noConsoleErrors:report.consoleErrors.length===0,
      noUnexpectedExternalRequests:report.externalRequests.length===0,noFailedRequests:report.failedRequests.length===0,
      noFailedResponses:report.failedResponses.length===0};
    report.globalFailures=Object.entries({pageErrors:report.pageErrors,consoleErrors:report.consoleErrors,
      externalRequests:report.externalRequests,failedRequests:report.failedRequests,failedResponses:report.failedResponses})
      .filter(([,v])=>v.length).map(([name,values])=>({name,values}));
    const web=report.hostsRun.web,file=report.hostsRun.file;
    if(web?.status!=='PASS_SCOPED_B2_RESET_ONLY'||file?.status!=='PASS_SCOPED_B2_RESET_ONLY'||report.globalFailures.length){
      report.status='HOLD';process.exitCode=1;
    }else{
      const a=web.reset.renderedAfter,b=file.reset.renderedAfter;
      for(const key of ['t','totalCurrent','terminalVoltage','branchCurrent1','branchCurrent2','outputPower'])
        close(a[key],b[key],'web/file reset-preserved circuit state '+key,5e-7);
      report.parity={topology:TOPOLOGY,preset:PRESET,rp:9,fields:['t','totalCurrent','terminalVoltage','branchCurrent1','branchCurrent2','outputPower'],
        scope:'same Rp=9 DC state retained through reset-only check; camera values are host/layout-specific'};
      report.status='PASS_SCOPED_B2_RESET_ONLY';
    }
  }catch(error){report.status='HOLD';report.error=String(error?.stack||error);process.exitCode=1;}
  finally{
    if(browser)await browser.close().catch(()=>{});
    if(site)await new Promise(resolve=>site.server.close(resolve));
    report.finishedAt=new Date().toISOString();
    fs.mkdirSync(OUT,{recursive:true});fs.writeFileSync(path.join(OUT,'report.json'),JSON.stringify(report,null,2));
    process.stdout.write(JSON.stringify({status:report.status,hosts:Object.fromEntries(Object.entries(report.hostsRun).map(([h,r])=>[h,r.status])),
      screenshots:report.screenshots.length,report:path.relative(process.cwd(),path.join(OUT,'report.json'))},null,2)+'\n');
  }
}
main();
