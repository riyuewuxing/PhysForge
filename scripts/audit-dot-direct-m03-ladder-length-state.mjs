#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const host=process.argv[2];
assert.ok(host==='web'||host==='offline','usage: node scripts/audit-dot-direct-m03-ladder-length-state.mjs <web|offline>');
const offline=host==='offline';
const MODEL='mech-constrained-velocity';
const PRESET='ladder-sliding-wall';
const CANVAS_ID=offline?'sf-canvas':'simulation-canvas';
const BASE='57b6c92b006834a0a6be9435346c22f254acac0a';
const SOURCE=(process.env.PF_M03_SOURCE_SHA||process.env.GITHUB_SHA||'').trim();
const PRODUCT_SHA=(process.env.PF_M03_PRODUCT_SHA||'').trim();
const FILE_HTML=(process.env.PF_M03_FILE_HTML||'').trim();
const CASE={mode:'ladder-wall',driveSpeed:1,heightOrLength:3,initialAngleDeg:55,targetLengthM:3.4};
const OUT=path.resolve('artifacts/dot-direct-m03-ladder-length-state',host);
const SHA=b=>createHash('sha256').update(b).digest('hex');
const report={
  schema:'physforge.dot-direct.m03-ladder-length-reset-gate.v1',
  base:BASE,source:SOURCE||null,productUnderTest:PRODUCT_SHA||null,
  model:MODEL,preset:PRESET,host,scope:'One new classroom ladder stock direct-geometry scope only; not full M03 acceptance.',
  case:CASE,offlineHtml:null,setupEvents:[],pointerEvents:[],before:null,afterEdit:null,
  afterLock:null,afterReset:null,screenshots:[],pageErrors:[],externalRequests:[],requestFailures:[],
  status:'HOLD',unrun:['physical touchscreen hardware','other three M03 stocks','formal model acceptance']
};
assert.match(SOURCE,/^[0-9a-f]{40}$/,'set PF_M03_SOURCE_SHA or run in Actions with exact GITHUB_SHA');
if(PRODUCT_SHA)assert.match(PRODUCT_SHA,/^[0-9a-f]{40}$/,'PF_M03_PRODUCT_SHA must be a full commit SHA');
fs.mkdirSync(OUT,{recursive:true});
let site=null,browser=null,context=null,page=null;

function close(actual,expected,tol,label){
  assert.ok(Number.isFinite(Number(actual)),label+' is not finite: '+actual);
  assert.ok(Math.abs(Number(actual)-expected)<=tol,label+' mismatch: '+actual+' vs '+expected+' tolerance '+tol);
}
function paramTestId(key){return (offline?'sf-param-':'param-slider-')+key;}
function modeSelector(p){
  return offline
    ? p.locator('select').filter({has:p.locator('option[value="ladder-wall"]')})
    : p.getByLabel('关联速度模型',{exact:true});
}
async function read(){
  return page.getByTestId(CANVAS_ID).evaluate((canvas)=>{
    const parse=(s)=>{try{return JSON.parse(s||'null');}catch{return null;}};
    return {rendered:parse(canvas.dataset.constrainedRendered),
      viewport:parse(canvas.dataset.constrainedViewport),rect:canvas.getBoundingClientRect().toJSON(),
      cursor:getComputedStyle(canvas).cursor};
  });
}
async function waitRendered({mode=CASE.mode,positiveTime=false}={}){
  await page.waitForFunction(({canvasId,mode,positiveTime})=>{
    const c=document.querySelector('[data-testid="'+canvasId+'"]');
    if(!c?.dataset.constrainedRendered)return false;
    try{
      const d=JSON.parse(c.dataset.constrainedRendered);
      return d.mode===mode&&Number.isFinite(d.t)&&(positiveTime?d.t>0:d.t===0);
    }catch{return false;}
  },{canvasId:CANVAS_ID,mode,positiveTime},{timeout:10000});
  return read();
}
async function sliderValue(key){return Number(await page.getByTestId(paramTestId(key)).inputValue());}
async function waitSlider(key,want){
  await page.waitForFunction(({id,want})=>{
    const e=document.querySelector('[data-testid="'+id+'"]');
    return !!e&&Math.abs(Number(e.value)-want)<1e-8;
  },{id:paramTestId(key),want},{timeout:10000});
}
async function screenshot(name){
  const file=name+'.png',bytes=await page.screenshot({path:path.join(OUT,file),animations:'disabled'});
  report.screenshots.push({file,bytes:bytes.length,sha256:SHA(bytes)});
}
function screenPoint(vp,rect,world){
  const ppm=.24*Math.min(vp.width,vp.height)*vp.scale;
  return {
    x:rect.x+(.45*vp.width+vp.offsetX+world.x*ppm)*rect.width/vp.width,
    y:rect.y+(.5*vp.height+vp.offsetY-world.y*ppm)*rect.height/vp.height
  };
}
function oracle(lengthM){
  const theta=CASE.initialAngleDeg*Math.PI/180,u=CASE.driveSpeed;
  const c=Math.cos(theta),s=Math.sin(theta),tan=Math.tan(theta);
  const a={x:0,y:lengthM*s},b={x:lengthM*c,y:0};
  const vA={x:0,y:-u},vB={x:u*tan,y:0},e={x:c,y:-s};
  const projectionA=vA.x*e.x+vA.y*e.y,projectionB=vB.x*e.x+vB.y*e.y;
  return {lengthM,angleDeg:CASE.initialAngleDeg,
    xA:a.x,yA:a.y,xB:b.x,yB:b.y,vAx:vA.x,vAy:vA.y,vBx:vB.x,vBy:vB.y,
    projectionA,projectionB,geometryResidualM:0,projectionResidual:Math.abs(projectionA-projectionB)};
}
function checkOracle(q,lengthM,label){
  const e=oracle(lengthM);
  close(q.t,0,1e-10,label+' t=0');
  close(q.angleDeg,e.angleDeg,1e-7,label+' actual geometric angle');
  for(const k of ['xA','yA','xB','yB','vAx','vAy','vBx','vBy'])
    close(q[k],e[k],1e-7,label+' '+k);
  close(Math.hypot(q.xB-q.xA,q.yB-q.yA),lengthM,1e-8,label+' independently measured rod length');
  close(q.geometryResidualM,0,1e-10,label+' model geometry residual');
  close(q.projSpeedDiff,0,1e-10,label+' model projection residual');
  close(q.projection1,e.projectionA,1e-7,label+' upper-end projection');
  close(q.target1,e.projectionB,1e-7,label+' independent lower-end projection target');
  close(q.projection2,e.projectionB,1e-7,label+' lower-end projection');
  close(q.target2,e.projectionA,1e-7,label+' independent upper-end projection target');
  close(q.projection1,q.target1,1e-10,label+' first full-derivative equality');
  close(q.projection2,q.target2,1e-10,label+' second full-derivative equality');
  return e;
}
function physSignature(q){
  const keys=['t','mode','angleDeg','xA','yA','xB','yB','vAx','vAy','vBx','vBy',
    'projection1','target1','projection2','target2','projSpeedDiff','geometryResidualM'];
  return Object.fromEntries(keys.map(k=>[k,q[k]]));
}
function compareSignature(a,b,label){
  assert.equal(a.mode,b.mode,label+' mode changed');
  for(const k of Object.keys(a))if(k!=='mode')close(b[k],a[k],1e-9,label+' '+k+' unchanged');
}
async function setRangeByKeyboard(key,want){
  const input=page.getByTestId('sf-param-'+key);
  assert.equal(await input.count(),1,'offline native range absent: '+key);
  const min=Number(await input.getAttribute('min')),max=Number(await input.getAttribute('max')),
    step=Number(await input.getAttribute('step')),before=Number(await input.inputValue());
  assert.ok(Number.isFinite(step)&&step>0,'native input step missing for '+key);
  assert.ok(want>=min-1e-9&&want<=max+1e-9,'requested offline setting outside schema bounds: '+key);
  close((want-min)/step,Math.round((want-min)/step),1e-8,'requested offline setting lies on native range lattice: '+key);
  if(before!==want){
    await input.focus();
    const fromMin=(want-min)/step,fromMax=(max-want)/step;
    let current=before;
    if(fromMin<=fromMax){
      await input.press('Home');current=min;
      for(let i=0;i<Math.round(fromMin);i++)await input.press('ArrowRight');
    }else{
      await input.press('End');current=max;
      for(let i=0;i<Math.round(fromMax);i++)await input.press('ArrowLeft');
    }
    current=Number(await input.inputValue());
    close(current,want,1e-8,'real keyboard-edited offline range '+key);
  }
  const status=await input.evaluate(el=>({value:Number(el.value),min:Number(el.min),max:Number(el.max),
    step:Number(el.step),valid:el.checkValidity(),type:el.type}));
  assert.equal(status.valid,true,'native browser rejects a schema-valid '+key+' value');
  assert.equal(status.type,'range');
  return {key,before,want,status,changed:before!==want};
}
async function setup(){
  if(offline){
    assert.ok(FILE_HTML,'set PF_M03_FILE_HTML to the standalone M03 classroom export');
    assert.ok(fs.existsSync(FILE_HTML),'disconnected fixture not found: '+FILE_HTML);
    const bytes=fs.readFileSync(FILE_HTML);
    report.offlineHtml={path:path.resolve(FILE_HTML),bytes:bytes.length,sha256:SHA(bytes)};
    await page.goto(pathToFileURL(path.resolve(FILE_HTML)).href,{waitUntil:'domcontentloaded'});
    const shell=page.getByTestId('singlefile-shell');
    await shell.waitFor({state:'visible'});
    assert.equal(await shell.getAttribute('data-model-id'),MODEL,'offline HTML is not the exact constrained-velocity model');
    const disclosure=page.getByTestId('sf-toggle-parameters');
    if(await disclosure.getAttribute('aria-expanded')!=='true')await disclosure.click();
    const mode=modeSelector(page);
    assert.equal(await mode.count(),1,'could not identify the actual M03 mode select by its native option');
    if(await mode.inputValue()!==CASE.mode)await mode.selectOption(CASE.mode);
    report.setupEvents.push({kind:'native-visible-mode-select',value:await mode.inputValue(),parameterSource:'disconnected file UI'});
    report.setupEvents.push(await setRangeByKeyboard('heightOrLength',CASE.heightOrLength));
    report.setupEvents.push(await setRangeByKeyboard('driveSpeed',CASE.driveSpeed));
    report.setupEvents.push(await setRangeByKeyboard('initialAngleDeg',CASE.initialAngleDeg));
  }else{
    const siteOrigin=site.origin;
    await page.goto(siteOrigin+'/PhysForge/?model='+MODEL,{waitUntil:'networkidle'});
    await page.waitForFunction(id=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===id,MODEL);
    await page.getByTestId('preset-select').selectOption(PRESET);
    const mode=modeSelector(page);
    assert.equal(await mode.inputValue(),CASE.mode,'Web selected authored ladder stock uses the expected mode');
    report.setupEvents.push({kind:'authored-web-preset',preset:PRESET,mode:CASE.mode});
  }
  await page.getByTestId(CANVAS_ID).waitFor({state:'visible'});
  await waitRendered({positiveTime:false});
  assert.equal(await modeSelector(page).inputValue(),CASE.mode,'M03 ladder mode not active');
  for(const [key,want] of Object.entries({driveSpeed:CASE.driveSpeed,heightOrLength:CASE.heightOrLength,initialAngleDeg:CASE.initialAngleDeg}))
    close(await sliderValue(key),want,1e-8,'active initial parameter '+key);
}
async function run(){
  await setup();
  let state=await waitRendered();
  report.before={parameters:{mode:CASE.mode,driveSpeed:await sliderValue('driveSpeed'),
      heightOrLength:await sliderValue('heightOrLength'),initialAngleDeg:await sliderValue('initialAngleDeg')},
    rendered:physSignature(state.rendered),oracle:checkOracle(state.rendered,CASE.heightOrLength,'authored/equivalent ladder stock')};
  await screenshot('01-ladder-before-direct-length-edit');

  const target=CASE.targetLengthM,theta=CASE.initialAngleDeg*Math.PI/180;
  const startWorld={x:state.rendered.xB,y:state.rendered.yB};
  const endWorld={x:target*Math.cos(theta),y:0};
  const start=screenPoint(state.viewport,state.rect,startWorld),end=screenPoint(state.viewport,state.rect,endWorld);
  const inside=q=>q.x>=state.rect.x&&q.x<=state.rect.x+state.rect.width&&q.y>=state.rect.y&&q.y<=state.rect.y+state.rect.height;
  assert.ok(inside(start)&&inside(end),'actual ladder floor endpoint start or target is outside canvas');
  const hit=await page.evaluate(({x,y,canvasId})=>{
    const e=document.elementFromPoint(x,y),c=document.querySelector('[data-testid="'+canvasId+'"]');
    return {pointOnCanvas:e===c,tag:e?.tagName||null,testid:e?.getAttribute('data-testid')||null,
      cursor:c?getComputedStyle(c).cursor:null};
  },{x:start.x,y:start.y,canvasId:CANVAS_ID});
  assert.ok(hit.pointOnCanvas,'native geometry handle point is obstructed: '+JSON.stringify(hit));
  await page.mouse.move(start.x,start.y);
  await page.waitForFunction(id=>getComputedStyle(document.querySelector('[data-testid="'+id+'"]')).cursor==='pointer',
    CANVAS_ID,{timeout:8000});
  const traceStart=await page.evaluate(()=>window.__pfM03PointerEvents.length);
  await page.mouse.down();
  try{await page.mouse.move(end.x,end.y,{steps:16});}
  finally{await page.mouse.up();}
  await waitSlider('heightOrLength',target);
  await waitRendered();
  state=await read();
  const editedOracle=checkOracle(state.rendered,target,'directly length-edited ladder stock');
  report.afterEdit={parameters:{mode:await modeSelector(page).inputValue(),driveSpeed:await sliderValue('driveSpeed'),
      heightOrLength:await sliderValue('heightOrLength'),initialAngleDeg:await sliderValue('initialAngleDeg')},
    rendered:physSignature(state.rendered),oracle:editedOracle,startWorld,endWorld,startScreen:start,targetScreen:end,
    trustedPointerTrace:await page.evaluate(i=>window.__pfM03PointerEvents.slice(i),traceStart)};
  const dragEvents=report.afterEdit.trustedPointerTrace;
  for(const type of ['pointerdown','pointermove','pointerup'])
    assert.ok(dragEvents.some(e=>e.type===type&&e.isTrusted), 'actual geometry edit lacked trusted '+type+' on canvas');
  assert.ok(dragEvents.every(e=>e.isTrusted),'untrusted pointer event appeared in direct edit trace');
  await screenshot('02-direct-ladder-length-3p4m');

  const step=offline?page.getByRole('button',{name:'单步',exact:true}):page.getByTestId('btn-step');
  assert.equal(await step.count(),1,'authentic single-step control not found');
  await step.click();
  const running=await waitRendered({positiveTime:true});
  const runningBefore=physSignature(running.rendered);
  const activeLength=await sliderValue('heightOrLength');
  const currentWorld={x:running.rendered.xB,y:running.rendered.yB};
  const currentScreen=screenPoint(running.viewport,running.rect,currentWorld);
  await page.mouse.move(currentScreen.x,currentScreen.y);
  await page.waitForTimeout(100);
  const disabledCursor=await page.getByTestId(CANVAS_ID).evaluate(c=>getComputedStyle(c).cursor);
  assert.notEqual(disabledCursor,'pointer','initial geometry handle remains directly editable after physical time advances');
  const lockTraceStart=await page.evaluate(()=>window.__pfM03PointerEvents.length);
  await page.mouse.down();
  try{await page.mouse.move(currentScreen.x+6,currentScreen.y,{steps:2});}
  finally{await page.mouse.up();}
  await page.waitForTimeout(180);
  const afterLock=await read();
  close(await sliderValue('heightOrLength'),activeLength,1e-8,'run-time geometric handle lock');
  compareSignature(runningBefore,physSignature(afterLock.rendered),'run-time attempted direct handle edit');
  report.afterLock={time:afterLock.rendered.t,cursorAtCurrentEndpoint:disabledCursor,
    parameterLength:await sliderValue('heightOrLength'),rendered:physSignature(afterLock.rendered),
    trustedPointerTrace:await page.evaluate(i=>window.__pfM03PointerEvents.slice(i),lockTraceStart),
    result:'no initial-geometry parameter or physical state changed after one real step'};
  await screenshot('03-running-initial-geometry-lock');

  const resetButton=offline?page.getByRole('button',{name:'复位',exact:true}):page.getByTestId('btn-reset');
  assert.equal(await resetButton.count(),1,'authentic reset control not found');
  await resetButton.click();
  const reset=await waitRendered({positiveTime:false});
  close(await sliderValue('heightOrLength'),target,1e-8,'reset retains the edited geometry parameter');
  const resetOracle=checkOracle(reset.rendered,target,'reset with retained direct geometry parameter');
  const resetScreen=screenPoint(reset.viewport,reset.rect,{x:reset.rendered.xB,y:reset.rendered.yB});
  await page.mouse.move(resetScreen.x,resetScreen.y);
  await page.waitForFunction(id=>getComputedStyle(document.querySelector('[data-testid="'+id+'"]')).cursor==='pointer',
    CANVAS_ID,{timeout:8000});
  report.afterReset={time:reset.rendered.t,length:await sliderValue('heightOrLength'),
    rendered:physSignature(reset.rendered),oracle:resetOracle,geometryHandleReenabled:true};
  await screenshot('04-reset-retains-length-and-reopens-edit');
  const pointerTrace=await page.evaluate(()=>window.__pfM03PointerEvents||[]);
  report.pointerEvents=pointerTrace;
  assert.deepEqual(report.pageErrors,[],'page errors');
  assert.deepEqual(report.externalRequests,[],'external network requests');
  if(offline)assert.deepEqual(report.requestFailures,[],'offline request failures');
  report.status='PASS_SCOPED_ONLY_FOR_LADDER_LENGTH_AND_STATE_GATES';
}
try{
  browser=await launchBrowser();
  if(!offline)site=await startDistServer();
  context=await browser.newContext({viewport:{width:1440,height:900},locale:'zh-CN',offline,serviceWorkers:'block'});
  page=await context.newPage();page.setDefaultTimeout(10000);
  await page.addInitScript(()=>{
    Object.defineProperty(window,'__pfM03PointerEvents',{value:[],writable:false,configurable:false});
    Object.defineProperty(window,'__pfM03InputEvents',{value:[],writable:false,configurable:false});
    document.addEventListener('pointerdown',event=>recordPointer(event),true);
    document.addEventListener('pointermove',event=>recordPointer(event),true);
    document.addEventListener('pointerup',event=>recordPointer(event),true);
    document.addEventListener('pointercancel',event=>recordPointer(event),true);
    document.addEventListener('gotpointercapture',event=>recordPointer(event),true);
    document.addEventListener('lostpointercapture',event=>recordPointer(event),true);
    function recordPointer(event){
      const element=event.target;
      if(!(element instanceof Element)||!element.closest('[data-testid="simulation-canvas"],[data-testid="sf-canvas"]'))return;
      window.__pfM03PointerEvents.push({type:event.type,isTrusted:event.isTrusted,pointerId:event.pointerId,
        pointerType:event.pointerType,x:event.clientX,y:event.clientY,time:event.timeStamp});
    }
    document.addEventListener('input',event=>{
      const element=event.target;
      if(!(element instanceof Element))return;
      const testid=element.getAttribute('data-testid')||'';
      if(/^sf-param-|^param-slider-/.test(testid))
        window.__pfM03InputEvents.push({type:event.type,isTrusted:event.isTrusted,testid,
          value:'value' in element?String(element.value):null,time:event.timeStamp});
    },true);
  });
  page.on('pageerror',error=>report.pageErrors.push(String(error.message||error)));
  page.on('request',request=>{
    if(/^https?:/.test(request.url())&&(offline||!site||!request.url().startsWith(site.origin+'/')))
      report.externalRequests.push(request.url());
  });
  page.on('requestfailed',request=>report.requestFailures.push({url:request.url(),error:request.failure()?.errorText||null}));
  await run();
}catch(error){
  report.status='HOLD';
  report.error=String(error.stack||error);
  process.exitCode=1;
}finally{
  if(page){
    try{
      report.pointerEvents=await page.evaluate(()=>window.__pfM03PointerEvents||[]);
      report.inputEvents=await page.evaluate(()=>window.__pfM03InputEvents||[]);
      if(offline&&report.setupEvents.length)
        report.setupEvents=report.setupEvents.map(event=>{
          if(event&&event.key)return {...event,trustedInputEvents:(report.inputEvents||[]).filter(e=>e.testid==='sf-param-'+event.key)};
          return event;
        });
    }catch{}
  }
  if(context)await context.close();
  if(browser)await browser.close();
  if(site)await new Promise(resolve=>site.server.close(resolve));
  fs.writeFileSync(path.join(OUT,'report.json'),JSON.stringify(report,null,2));
}