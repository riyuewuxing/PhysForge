#!/usr/bin/env node
/**
 * X01-only candidate gate for the additional synthetic-tape mode, distinct
 * from the already verified four authored a-F presets.
 *
 * Reuses an exact under-compensated stock only as a UI entry point; no prior
 * ruler gesture or a-F physical oracle is rerun. The audit selects the real
 * synthetic mode, exercises its new object-local acceleration input on Web
 * and file://, independently checks the seven-point kinematics, and proves
 * that hiding the required tape layer hides the scalar and a trusted stale
 * touch at its former location is a true no-op before layer restoration.
 *
 * Audit-only: no model/shared source, formal ledger, workflow, build/export,
 * user device, S03, or whole-model signoff.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const MODEL='exp-mechanics-error-lab';
const PRESET='af-under-compensated-f-intercept';
const MODE='synthetic-tape';
const CANVAS={web:'simulation-canvas',offline:'sf-canvas'};
const FIELD='syntheticAccelerationMps2';
const GROUP='synthetic-tape-acceleration';
const VIEW={width:1440,height:900,dpr:1};
const DEFAULT_FILE=path.resolve(process.env.PF_X01_OFFLINE_HTML||'artifacts/direct-offline-html/x01-under-compensated.html');
const OUT=path.resolve('artifacts/direct-x01-synthetic-scalar');
const ARGS=Object.fromEntries(process.argv.slice(2).filter(x=>x.startsWith('--')).map(x=>{
  const i=x.indexOf('=');return i<0?[x.slice(2),'true']:[x.slice(2,i),x.slice(i+1)];
}));
const requested=process.argv.slice(2).find(x=>!x.startsWith('--'))||'both';
if(!['both','web','offline'].includes(requested))
  throw new Error('Usage: node scripts/audit-dot-direct-x01-synthetic-scalar.mjs [both|web|offline] [--web-origin=...] [--offline-html=...] [--out=...]');
const hosts=requested==='both'?['web','offline']:[requested];
const offlineHtml=path.resolve(ARGS['offline-html']||DEFAULT_FILE);
const webOrigin=ARGS['web-origin']||process.env.PF_X01_WEB_ORIGIN||null;
const outRoot=path.resolve(ARGS.out||OUT);
const hash=b=>createHash('sha256').update(b).digest('hex');
const BASE_A=2.5,EDITED_A=3.1,DT=.1,V0=.15;
const report={
  schema:'physforge.dot-direct.x01-synthetic-scalar.v1',
  source:{productPin:'a04817ed01ae90c49371a54a59e23b52936ee6ed',githubSha:process.env.GITHUB_SHA||null,
    githubRef:process.env.GITHUB_REF||null,buildSha:process.env.PHYSFORGE_BUILD_SHA||null,webOrigin:null},
  mission:'X01 additional synthetic-tape mode: real object-local acceleration edit, static analytic readback, tape-layer hidden no-op and restore on Web + disconnected file://',
  scope:{model:MODEL,mode:MODE,stagingPreset:PRESET,hosts,viewport:VIEW,
    input:{key:FIELD,group:GROUP,unit:'m/s²',default:BASE_A,edited:EDITED_A,min:0,max:5,step:.1},
    independentModel:{xMeters:'x(t)=0.15 t + 0.5 a t²',sampleIntervalS:DT,sevenSamples:7,sixIntervalEstimator:'a=((s4+s5+s6)-(s1+s2+s3))/(9T²)'},
    exclusions:['four already accepted a-F authored presets and their prior ruler gestures','all old X01/X02 physical oracles','X01 normal-mode ruler drag, camera suite, story/POE suite','formal A–G acceptance, production/export or whole-model signoff','physical touchscreen hardware and unsafe S03']},
  fixtures:{offlineHtml:null},rows:[],screenshots:[],errors:[],externalRequests:[],status:'HOLD',completedAt:null
};
fs.mkdirSync(outRoot,{recursive:true});
let browser=null,site=null;

function must(ok,label,details){assert.ok(ok,label+(details===undefined?'':': '+JSON.stringify(details)));}
function deep(a,b,label){assert.deepEqual(a,b,label);}
function near(actual,expected,tol,label){
  must(Number.isFinite(actual)&&Math.abs(actual-expected)<=tol,label,{actual,expected,tol});
}
async function readCanvas(page,host){
  return page.getByTestId(CANVAS[host]).evaluate(el=>{
    const raw=el.dataset.mechanicsErrorRendered;
    if(!raw)throw new Error('Missing X01 mechanicsErrorRendered runtime telemetry');
    const r=el.getBoundingClientRect();
    return {data:JSON.parse(raw),rect:{x:r.x,y:r.y,width:r.width,height:r.height},backing:{width:el.width,height:el.height}};
  });
}
async function waitData(page,host,predicateName){
  await page.waitForFunction(({id,mode})=>{
    let d=null;try{d=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.mechanicsErrorRendered||'null')}catch{}
    return d&&d.scenario===mode&&d.syntheticTapeOnly===true&&Number(d.t)===0;
  },{id:CANVAS[host],mode:predicateName},{timeout:15000});
}
function physicalSig(data){
  return {scenario:data.scenario,syntheticTapeOnly:data.syntheticTapeOnly,t:data.t,aTrue:data.aTrue,aDiff:data.aDiff,
    rawDots:data.rawDots,dots:data.dots};
}
function validateSynthetic(data,a,label){
  must(data.scenario===MODE&&data.syntheticTapeOnly===true,label+' must be the selected static synthetic tape mode',{scenario:data.scenario,syntheticTapeOnly:data.syntheticTapeOnly});
  near(Number(data.t),0,1e-12,label+' remains at static analytic t=0');
  near(Number(data.aTrue),a,1e-9,label+' actual prescribed acceleration');
  near(Number(data.aDiff),a,1e-9,label+' independently sampled six-interval acceleration');
  must(Array.isArray(data.rawDots)&&data.rawDots.length===7,label+' must retain seven physical source marks',{rawDots:data.rawDots});
  must(Array.isArray(data.dots)&&data.dots.length===7,label+' must render seven ruler readings',{dots:data.dots});
  must(!('curve' in data)&&!('afCurve' in data),label+' must not invent an a-F curve in the synthetic mode',{keys:Object.keys(data)});
  for(let i=0;i<7;i++){
    const t=i*DT,x=V0*t+.5*a*t*t;
    near(Number(data.rawDots[i].timeS),t,1e-12,label+' sample time '+i);
    near(Number(data.rawDots[i].posCm)*.01,x,1e-9,label+' independent x(t) at sample '+i);
    must(Number(data.dots[i].index)===i,label+' rendered ruler reading index '+i,{dot:data.dots[i]});
  }
  const intervals=[];
  for(let i=1;i<data.rawDots.length;i++)intervals.push((Number(data.rawDots[i].posCm)-Number(data.rawDots[i-1].posCm))*.01);
  const diff=((intervals[3]+intervals[4]+intervals[5])-(intervals[0]+intervals[1]+intervals[2]))/(9*DT*DT);
  near(diff,a,1e-9,label+' independently recomputed six-interval finite difference');
  return {aTrue:Number(data.aTrue),aDiff:Number(data.aDiff),endpointM:Number(data.rawDots[6].posCm)*.01,
    samples:data.rawDots.map(d=>({index:d.index,timeS:d.timeS,posCm:d.posCm})),
    readouts:data.dots.map(d=>({index:d.index,reading:d.reading,x:d.x})),
    screenBounds:data.screenBounds??null,layers:data.layers};
}
async function openPanel(page,host){
  const panel=host==='offline'?page.getByTestId('sf-parameter-panel'):page.getByTestId('right-control-panel');
  if(await panel.isVisible().catch(()=>false))return {path:'actual parameter panel already visible'};
  if(host==='web'){
    const menu=page.getByTestId('tools-menu');
    if(!await menu.isVisible().catch(()=>false))await page.getByTestId('btn-tools-menu').click();
    await menu.waitFor({state:'visible'});
    await menu.getByTestId('btn-tools-parameter-panel').click();
    await panel.waitFor({state:'visible'});
    return {path:'visible Web tools menu → parameter panel'};
  }
  const toggle=page.getByTestId('sf-toggle-parameters');
  await toggle.waitFor({state:'visible'});await toggle.click();
  await panel.waitFor({state:'visible'});
  must(await toggle.getAttribute('aria-expanded')==='true','Actual standalone parameter panel did not open');
  return {path:'visible standalone parameter toggle'};
}
async function closePanel(page,host){
  const panel=host==='offline'?page.getByTestId('sf-parameter-panel'):page.getByTestId('right-control-panel');
  if(!await panel.isVisible().catch(()=>false))return {path:'panel already closed'};
  if(host==='web'){
    await page.getByTestId('btn-close-parameter-panel').click();
    await panel.waitFor({state:'detached'});
  }else{
    const toggle=page.getByTestId('sf-toggle-parameters');
    await toggle.click();await panel.waitFor({state:'hidden'});
    must(await toggle.getAttribute('aria-expanded')==='false','Standalone parameter panel did not close');
  }
  return {path:'actual panel close control'};
}
async function scenarioControl(page,host){
  const loc=host==='web'?page.locator('#param-scenario'):page.getByTestId('sf-param-scenario');
  if(!await loc.isVisible().catch(()=>false)){
    const details=page.locator('details').filter({has:loc}).first();
    if(await details.count()===1&&!await details.evaluate(el=>el.open))await details.locator('summary').click();
  }
  await loc.waitFor({state:'visible'});
  return loc;
}
async function layerControl(page,host){
  const loc=page.getByTestId(host==='web'?'x01-layer-tape':'sf-layer-tape');
  if(!await loc.isVisible().catch(()=>false)){
    if(host==='web'){
      const panel=page.getByTestId('right-control-panel');
      const detail=panel.locator('details').filter({hasText:'更多参数与图层'}).first();
      await detail.waitFor({state:'attached'});
      if(!await detail.evaluate(el=>el.open))await detail.locator('summary').click();
    }
  }
  await loc.waitFor({state:'visible'});
  return loc;
}
async function setTapeLayer(page,host,visible){
  await openPanel(page,host);
  const loc=await layerControl(page,host),before=await loc.isChecked();
  if(visible&&!before)await loc.check();
  if(!visible&&before)await loc.uncheck();
  const checked=await loc.isChecked();
  must(checked===visible,'Actual X01 50 Hz tape layer checkbox failed',{host,visible,before,checked});
  return {checked,control:host==='web'?'RightControlPanel > 更多参数与图层 > x01-layer-tape':'sf-layer-tape'};
}
async function elementAt(page,p){
  return page.evaluate(({x,y})=>{
    const e=document.elementFromPoint(x,y),id=e?.closest?.('[data-testid]')?.getAttribute('data-testid')||e?.getAttribute?.('data-testid')||null;
    return {tag:e?.tagName||null,testId:id,x,y};
  },p);
}
async function installPointerTrace(page,host){
  await page.evaluate(id=>{
    window.__x01SyntheticTrace=[];
    const canvas=document.querySelector('[data-testid="'+id+'"]');
    for(const type of ['pointerdown','pointerup','pointercancel']){
      document.addEventListener(type,e=>{
        const t=e.target,closest=t?.closest?.('[data-testid]')?.getAttribute('data-testid')||t?.getAttribute?.('data-testid')||null;
        window.__x01SyntheticTrace.push({type,isTrusted:e.isTrusted,pointerType:e.pointerType,pointerId:e.pointerId,
          x:e.clientX,y:e.clientY,targetTestId:closest,targetCanvas:t===canvas||t?.closest?.('[data-testid]')===canvas,time:performance.now()});
      },true);
    }
  },CANVAS[host]);
}
async function trace(page){return page.evaluate(()=>window.__x01SyntheticTrace||[]);}
async function touchTap(cdp,page,host,p){
  await page.evaluate(()=>{window.__x01SyntheticTrace=[];});
  const cdpId=83;
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:cdpId,x:p.x,y:p.y,radiusX:2,radiusY:2,rotationAngle:0,force:.7}],modifiers:0});
  await page.waitForFunction(()=>window.__x01SyntheticTrace?.some(e=>e.type==='pointerdown'&&e.isTrusted&&e.pointerType==='touch'),null,{timeout:5000});
  const down=(await trace(page)).find(e=>e.type==='pointerdown'&&e.isTrusted&&e.pointerType==='touch');
  must(down&&down.x===p.x&&down.y===p.y&&down.targetCanvas,'Hidden stale contact must reach the actual canvas at the former local-control center',{p,down});
  const afterDown=(await readCanvas(page,host)).data;
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[],modifiers:0});
  await page.waitForFunction(({id})=>window.__x01SyntheticTrace?.some(e=>e.type==='pointerup'&&e.isTrusted&&e.pointerType==='touch'&&e.pointerId===id),{id:down.pointerId},{timeout:5000});
  await page.waitForTimeout(100);
  const up=(await trace(page)).find(e=>e.type==='pointerup'&&e.isTrusted&&e.pointerType==='touch'&&e.pointerId===down.pointerId);
  must(up&&up.targetCanvas,'Hidden stale contact must release on the same actual canvas pointer',{down,up});
  return {cdpContactId:cdpId,domPointerId:down.pointerId,down,up,afterPointerdown:afterDown,trace:await trace(page)};
}
async function screenshot(page,host,label,row){
  const file=path.join(outRoot,host+'-'+label+'.png');
  const bytes=await page.screenshot({path:file,fullPage:false,animations:'disabled'});
  const item={host,label,file,bytes:bytes.length,sha256:hash(bytes),viewport:VIEW};
  report.screenshots.push(item);row.screenshots??=[];row.screenshots.push(item);return item;
}
async function openHost(host){
  const context=await browser.newContext({viewport:{width:VIEW.width,height:VIEW.height},deviceScaleFactor:VIEW.dpr,
    locale:'zh-CN',serviceWorkers:'block',hasTouch:true});
  const page=await context.newPage();page.setDefaultTimeout(15000);
  const errors={page:[],console:[],external:[]};report.errors.push({host,errors});
  page.on('pageerror',e=>errors.page.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.console.push(m.text());});
  page.on('request',r=>{if(/^https?:/.test(r.url())&&(!site||!r.url().startsWith(site.origin+'/')))errors.external.push(r.url());});
  await context.route('**/*',route=>{
    let u;try{u=new URL(route.request().url());}catch{return route.continue();}
    if(/^https?:$/.test(u.protocol)&&(!site||u.origin!==new URL(site.origin).origin)){errors.external.push(u.href);return route.abort();}
    return route.continue();
  });
  const cdp=await context.newCDPSession(page);
  await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
  if(host==='web'){
    if(!site)throw new Error('Web audit requires a local public-run dist server or --web-origin');
    await page.goto(site.origin+'/PhysForge/?model='+MODEL,{waitUntil:'domcontentloaded',timeout:30000});
    await page.waitForFunction(id=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===id,MODEL,{timeout:30000});
    const select=page.getByTestId('preset-select');
    await select.waitFor({state:'visible'});await select.selectOption(PRESET);
  }else{
    must(fs.existsSync(offlineHtml),'Existing exact-X01 standalone fixture is required; this script does not build/export it',{offlineHtml});
    const bytes=fs.readFileSync(offlineHtml);
    const fixture={path:offlineHtml,bytes:bytes.length,sha256:hash(bytes)};
    rowFixtureCache.set(host,fixture);
    await page.goto(pathToFileURL(offlineHtml).href,{waitUntil:'domcontentloaded',timeout:30000});
    must(new URL(page.url()).protocol==='file:','Offline audit must use a genuine file:// origin',{url:page.url()});
  }
  await page.getByTestId(CANVAS[host]).waitFor({state:'visible',timeout:20000});
  await installPointerTrace(page,host);
  return {page,context,cdp};
}
const rowFixtureCache=new Map();
async function runHost(host){
  const row={host,mode:MODE,presetEntry:PRESET,viewport:VIEW,status:'HOLD',steps:[],screenshots:[]};
  let session=null;
  try{
    session=await openHost(host);
    row.fixture=rowFixtureCache.get(host)||null;
    const page=session.page;
    const start=await readCanvas(page,host),startData=start.data;
    must(startData.scenario==='under-compensated','The isolated X01 entry fixture must begin in the existing four-preset lane',{scenario:startData.scenario});
    if(host==='web'){
      const p=page.getByTestId('preset-select');
      must((await p.inputValue())===PRESET,'Web staging preset must be the exact already-verified under-compensated entry',{actual:await p.inputValue(),expected:PRESET});
    }
    row.steps.push({name:'reuse authored staging entry only',scenario:startData.scenario,t:Number(startData.t),noOldPhysicsAssertions:true});
    const groupBefore=page.getByTestId('direct-scalar-'+GROUP);
    must(await groupBefore.count()===0,'New scalar must be mode-gated out of the existing a-F presets before mode switch');
    await openPanel(page,host);
    const scenario=await scenarioControl(page,host);
    await scenario.selectOption(MODE);
    await waitData(page,host,MODE);
    const base=(await readCanvas(page,host)).data;
    row.modeSelection={control:host==='web'?'native #param-scenario':'actual sf-param-scenario',value:await scenario.inputValue()};
    must(row.modeSelection.value===MODE,'Mode change must be a real native selector change',{row:row.modeSelection});
    const baseOracle=validateSynthetic(base,BASE_A,host+' baseline');
    row.steps.push({name:'synthetic-mode baseline',independent:baseOracle});
    must(await page.getByTestId('direct-scalar-'+GROUP).count()===1,'Actual synthetic-mode direct scalar trigger is absent');
    await closePanel(page,host);
    const trigger=page.getByTestId('direct-scalar-'+GROUP);
    await trigger.waitFor({state:'visible'});
    const triggerBox=await trigger.boundingBox(),canvasBox=await page.getByTestId(CANVAS[host]).boundingBox();
    must(triggerBox&&canvasBox,'Model-local scalar or canvas bounding box missing',{triggerBox,canvasBox});
    must(triggerBox.x>=canvasBox.x-2&&triggerBox.y>=canvasBox.y-2&&triggerBox.x+triggerBox.width<=canvasBox.x+canvasBox.width+2
      &&triggerBox.y+triggerBox.height<=canvasBox.y+canvasBox.height+2,'Direct scalar must be located on the visible X01 stage',{triggerBox,canvasBox});
    const triggerCenter={x:Math.round(triggerBox.x+triggerBox.width/2),y:Math.round(triggerBox.y+triggerBox.height/2)};
    const triggerHit=await elementAt(page,triggerCenter);
    must(triggerHit.testId==='direct-scalar-'+GROUP,'Visible scalar trigger center must hit the actual native X01 group button',{triggerCenter,triggerHit});
    row.visibleGroup={text:await trigger.innerText(),triggerBox,canvasBox,triggerCenter,triggerHit};
    await screenshot(page,host,'synthetic-baseline',row);
    await trigger.click();
    const groupRoot=page.locator('[data-scalar-group="'+GROUP+'"]');
    const input=groupRoot.getByTestId('direct-scalar-value-'+FIELD);
    await input.waitFor({state:'visible'});
    const native=await input.evaluate(el=>{
      const r=el.getBoundingClientRect();
      return {type:el.type,value:el.value,valueAsNumber:el.valueAsNumber,min:el.min,max:el.max,step:el.step,valid:el.checkValidity(),
        stepMismatch:el.validity.stepMismatch,rangeUnderflow:el.validity.rangeUnderflow,rangeOverflow:el.validity.rangeOverflow,
        label:el.labels?.[0]?.textContent?.trim()||'',rect:{x:r.x,y:r.y,width:r.width,height:r.height}};
    });
    must(native.type==='number'&&native.valid&&!native.stepMismatch&&!native.rangeUnderflow&&!native.rangeOverflow
      &&native.valueAsNumber===BASE_A&&Number(native.min)===0&&Number(native.max)===5&&Number(native.step)===.1,
      'Object-local editor must expose the exact valid X01 acceleration schema/default',{native});
    row.nativeEditor=native;
    const layerOnly=ARGS['layer-only']==='true';
    let edited,expectedAcceleration;
    if(layerOnly){
      expectedAcceleration=BASE_A;
      edited=(await readCanvas(page,host)).data;
      row.edit={priorActualRun:48133861555,priorActualArtifact:16200412365,notReplayed:true,
        actual:validateSynthetic(edited,expectedAcceleration,host+' exact default layer-only stock')};
      await trigger.click();
      await input.waitFor({state:'hidden'});
    }else{
    expectedAcceleration=EDITED_A;
    const desiredInput='3.1';
    await input.fill(desiredInput);
    const pending=await input.evaluate(el=>({value:el.value,valueAsNumber:el.valueAsNumber,valid:el.checkValidity(),
      stepMismatch:el.validity.stepMismatch,rangeUnderflow:el.validity.rangeUnderflow,rangeOverflow:el.validity.rangeOverflow}));
    must(pending.valid&&!pending.stepMismatch&&!pending.rangeUnderflow&&!pending.rangeOverflow&&pending.valueAsNumber===EDITED_A,
      'Actual native number input must accept a schema-valid 0.1-step value without rounding',{pending,desiredInput});
    const apply=groupRoot.locator('button[type="submit"]');
    must(await apply.isVisible(),'Direct scalar editor must expose its explicit Apply action');
    await apply.click();
    await input.waitFor({state:'hidden'});
    await page.waitForFunction(({id,a})=>{
      const d=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.mechanicsErrorRendered||'null');
      return d?.scenario==='synthetic-tape'&&d.syntheticTapeOnly===true&&Number(d.t)===0&&Math.abs(Number(d.aTrue)-a)<1e-9;
    },{id:CANVAS[host],a:EDITED_A},{timeout:15000});
    edited=(await readCanvas(page,host)).data;
    const editedOracle=validateSynthetic(edited,EDITED_A,host+' edited');
    must(JSON.stringify(edited.rawDots)!==JSON.stringify(base.rawDots),'Changing the actual scalar must change the seven analytic marks');
    must(JSON.stringify(edited.dots)!==JSON.stringify(base.dots),'Changing the actual scalar must change the visible ruler readouts');
    row.edit={nativeEdit:pending,actual:editedOracle,sourceSideEffects:{activePresetCleared:true,staticT:Number(edited.t)}};
    await page.waitForTimeout(150);
    const stable=(await readCanvas(page,host)).data;
    near(Number(stable.t),0,1e-12,host+' synthetic analytical sample must remain static over idle time');
    deep(stable.rawDots,edited.rawDots,host+' static mode must not advance or fabricate animation samples');
    await screenshot(page,host,'synthetic-edited',row);
    }

    const oldBox=await trigger.boundingBox();
    must(oldBox,'Restored closed native group must be locatable before layer hiding');
    const oldCenter={x:Math.round(oldBox.x+oldBox.width/2),y:Math.round(oldBox.y+oldBox.height/2)};
    const visibleHit=await elementAt(page,oldCenter);
    must(visibleHit.testId==='direct-scalar-'+GROUP,'Before hiding, stale-test coordinate must identify the actual scalar control',{oldCenter,visibleHit});
    const beforeHide=(await readCanvas(page,host)).data;
    deep(beforeHide,edited,host+' layer-gate starts from exact edited static stock');
    const hideResult=await setTapeLayer(page,host,false);
    await page.waitForFunction(({id})=>{
      const d=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.mechanicsErrorRendered||'null');
      return d&&!d.layers?.includes('tape');
    },{id:CANVAS[host]},{timeout:10000});
    await groupRoot.waitFor({state:'hidden'}).catch(()=>{});
    must(!(await trigger.isVisible().catch(()=>false)),'Tape-layer hidden must remove the X01 scalar trigger from the rendered stage');
    const hiddenData=(await readCanvas(page,host)).data;
    deep(physicalSig(hiddenData),physicalSig(edited),host+' hiding tape may hide visuals/controls only; synthetic physics/readout stays exact');
    const hiddenShot=await screenshot(page,host,'tape-hidden-open-panel',row);
    const close=ARGS['restore-only']==='true'?{closed:false,reason:'No new stale-coordinate tap requested; use trusted R333 proof'}:await closePanel(page,host);
    const canvasAfterClose=await page.getByTestId(CANVAS[host]).boundingBox();
    must(canvasAfterClose,'Canvas must remain present when controls are closed');
    if(ARGS['restore-only']!=='true'&&['x','y','width','height'].some(k=>Math.abs(canvasAfterClose[k]-canvasBox[k])>1)){
      const e=new Error('HIDDEN_NOOP_NOT_REACHED: closing the panel changed stage geometry; old local-control screen coordinate is not calibrated');
      e.name='HIDDEN_NOOP_NOT_REACHED';e.details={before:canvasBox,after:canvasAfterClose,oldCenter};throw e;
    }
    const afterCloseData=(await readCanvas(page,host)).data;
    deep(afterCloseData,hiddenData,host+' closing parameter panel preserves the intentionally hidden layer state and all physical values');
    const hit=await elementAt(page,oldCenter);
    if(ARGS['restore-only']!=='true'&&hit.testId!==CANVAS[host]){
      const e=new Error('HIDDEN_NOOP_NOT_REACHED: former scalar center does not hit actual canvas after layer hide');
      e.name='HIDDEN_NOOP_NOT_REACHED';e.details={oldCenter,hit,close};throw e;
    }
    if(ARGS['restore-only']!=='true'){
    const canvas=page.getByTestId(CANVAS[host]);
    const canvasBeforeTap=await canvas.screenshot();
    const cdpTouch=await touchTap(session.cdp,page,host,oldCenter);
    const afterTap=(await readCanvas(page,host)).data;
    deep(afterTap,hiddenData,host+' trusted touch at former hidden-local-control position must be an exact no-op');
    deep(physicalSig(cdpTouch.afterPointerdown),physicalSig(hiddenData),host+' hidden stale pointerdown cannot commit scalar changes before pointerup');
    const canvasAfterTap=await canvas.screenshot();
    const canvasBeforeSha=hash(canvasBeforeTap),canvasAfterSha=hash(canvasAfterTap);
    must(canvasAfterSha===canvasBeforeSha,'Hidden stale touch must not move the camera or alter the actual rendered stage pixels',
      {canvasBeforeSha,canvasAfterSha});
    row.hiddenLayer={result:hideResult,close,oldCenter,visibleHit,afterCloseHit:hit,touch:cdpTouch,dataUnchanged:true,
      canvasBeforeSha,canvasAfterSha,
      dataAfterHiddenTap:{aTrue:afterTap.aTrue,aDiff:afterTap.aDiff,rawDots:afterTap.rawDots,dots:afterTap.dots,layers:afterTap.layers},
      screenshot:hiddenShot};
    await screenshot(page,host,'tape-hidden-stale-touch',row);
    }else row.hiddenLayer={actualVerifiedRun:48134521888,artifact:16202450329,status:'REUSED_HIDDEN_TRUSTED_NOOP',replayed:false};

    const restore=await setTapeLayer(page,host,true);
    await page.waitForFunction(({id})=>{
      const d=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.mechanicsErrorRendered||'null');
      return d&&d.layers?.includes('tape');
    },{id:CANVAS[host]},{timeout:10000});
    await trigger.waitFor({state:'visible'});
    const restoredData=(await readCanvas(page,host)).data;
    deep(physicalSig(restoredData),physicalSig(edited),host+' tape restoration preserves every physical value');
    deep([...restoredData.layers].sort(),[...edited.layers].sort(),host+' exact visible layer identities restored independent of presentation order');
    await trigger.click();
    await input.waitFor({state:'visible'});
    const restored=await input.evaluate(el=>({value:el.value,valueAsNumber:el.valueAsNumber,min:el.min,max:el.max,step:el.step,valid:el.checkValidity()}));
    must(restored.valid&&restored.valueAsNumber===expectedAcceleration&&Number(restored.min)===0&&Number(restored.max)===5&&Number(restored.step)===.1,
      'Restored layer must recover exact direct scalar value and native range/grid',{restored});
    row.restore={result:restore,readback:restored,physics:{aTrue:restoredData.aTrue,aDiff:restoredData.aDiff,endpointM:restoredData.rawDots[6].posCm*.01}};
    await screenshot(page,host,'tape-restored-editor',row);
    const errors=report.errors.at(-1).errors;
    must(errors.page.length===0&&errors.console.length===0&&errors.external.length===0,
      'No page, browser-console or off-host network errors',{errors});
    row.status='PASS_SCOPED_X01_SYNTHETIC_SCALAR_LAYER';
  }catch(error){
    row.status=error?.name==='HIDDEN_NOOP_NOT_REACHED'?'HOLD_NOT_REACHED':'HOLD';
    row.failureClass=error?.name||'ASSERTION';
    row.error=String(error?.stack||error);if(error?.details)row.notReached=error.details;
    if(session){
      try{row.trace=await trace(session.page);}catch{}
      try{row.after=(await readCanvas(session.page,host)).data;}catch{}
      try{await screenshot(session.page,host,'HOLD',row);}catch{}
    }
  }finally{
    if(session){await session.cdp.detach().catch(()=>{});await session.context.close();}
  }
  report.rows.push(row);return row;
}
try{
  if(hosts.includes('offline')){
    must(fs.existsSync(offlineHtml),'Existing disconnected X01 fixture required; no export is created',{offlineHtml});
    const bytes=fs.readFileSync(offlineHtml);report.fixtures.offlineHtml={path:offlineHtml,bytes:bytes.length,sha256:hash(bytes)};
  }
  if(hosts.includes('web')){site=webOrigin?{origin:webOrigin}:await startDistServer();report.source.webOrigin=site.origin;}
  browser=await launchBrowser();report.browser=browser.version();
  for(const host of hosts)await runHost(host);
  must(report.rows.length===hosts.length,'Each requested host must leave an evidence row',{hosts,rows:report.rows.length});
  must(report.rows.every(r=>r.status==='PASS_SCOPED_X01_SYNTHETIC_SCALAR_LAYER'),
    'X01 synthetic direct-scalar gate requires actual host result, no HOLD_NOT_REACHED rows',report.rows);
  if(hosts.length===2){
    const web=report.rows.find(r=>r.host==='web'),offline=report.rows.find(r=>r.host==='offline');
    near(web.edit.actual.aTrue,offline.edit.actual.aTrue,1e-9,'X01 Web/file prescribed acceleration parity');
    near(web.edit.actual.endpointM,offline.edit.actual.endpointM,1e-9,'X01 Web/file exact synthetic endpoint parity');
    near(web.edit.actual.aDiff,offline.edit.actual.aDiff,1e-9,'X01 Web/file finite-difference parity');
    report.parity='both hosts expose the same mode, direct local scalar, native grid, seven-point physics and hidden-layer no-op';
  }
  report.status='PASS_SCOPED_ONLY_X01_SYNTHETIC_SCALAR_WEB_FILE';
}catch(error){
  report.status='HOLD';report.fatal=String(error?.stack||error);
  throw error;
}finally{
  report.completedAt=new Date().toISOString();
  fs.writeFileSync(path.join(outRoot,'report.json'),JSON.stringify(report,null,2));
  process.stdout.write(JSON.stringify({status:report.status,rows:report.rows.map(r=>({host:r.host,status:r.status,failureClass:r.failureClass})),
    fixture:report.fixtures.offlineHtml,parity:report.parity,screenshots:report.screenshots.map(x=>({host:x.host,label:x.label,sha256:x.sha256})),
    report:path.join(outRoot,'report.json')},null,2)+'\n');
  if(browser)await browser.close();
  if(site?.server)await new Promise(resolve=>site.server.close(resolve));
}
