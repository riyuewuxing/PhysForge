#!/usr/bin/env node
/**
 * X02 precision-tool native-touch gate. This is separate from the already
 * verified bulb slider gate: it tests the actual caliper jaw and micrometer
 * thimble as two independent object-local handles, their native readouts,
 * camera invariance, and the actual main-layer hidden-touch no-op.
 *
 * Web preset selection uses the visible authored toolbar and parameter panel.
 * Standalone runs reuse an already-exported, exact caliper/micrometer fixture.
 * Browser touch is trusted Chromium CDP emulation, not physical hardware.
 * This script performs no build, Actions dispatch, product edit, or ledger edit.
 *
 * Usage:
 *   node scripts/audit-dot-direct-x02-precision-touch.mjs both
 *   [--web-origin=http://127.0.0.1:4173]
 *   [--offline-html=artifacts/direct-offline-html/x02-caliper-micrometer-drill.html]
 *   [--out=artifacts/direct-x02-precision-touch]
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const MODEL='exp-electrical-error-lab';
const PRESET='caliper-micrometer-drill';
const CANVAS={web:'simulation-canvas',offline:'sf-canvas'};
const VIEWPORT={width:430,height:932,dpr:1};
const OUT=path.resolve('artifacts/direct-x02-precision-touch');
const DEFAULT_OFFLINE=path.resolve(process.env.PF_X02_PRECISION_HTML||'artifacts/direct-offline-html/x02-caliper-micrometer-drill.html');
const args=Object.fromEntries(process.argv.slice(2).filter(a=>a.startsWith('--')).map(a=>{
  const i=a.indexOf('=');
  return i<0?[a.slice(2),'true']:[a.slice(2,i),a.slice(i+1)];
}));
const requested=process.argv.slice(2).find(a=>!a.startsWith('--'))||'both';
if(!['both','web','offline'].includes(requested))
  throw new Error('Usage: node scripts/audit-dot-direct-x02-precision-touch.mjs [both|web|offline] [--web-origin=...] [--offline-html=...] [--out=...]');
const hosts=requested==='both'?['web','offline']:[requested];
const outRoot=path.resolve(args.out||OUT);
const offlineHtml=path.resolve(args['offline-html']||DEFAULT_OFFLINE);
const webOrigin=args['web-origin']||process.env.PF_X02_WEB_ORIGIN||null;
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const report={
  schema:'physforge.dot-direct.x02-precision-touch.v1',
  mission:'Trusted touch of caliper jaw and micrometer thimble with independent readback and hidden-main guard',
  runMode:requested,
  scope:{model:MODEL,preset:PRESET,hosts,viewport:{...VIEWPORT,isMobile:true,maxTouchPoints:2},
    handles:['vernier-jaw','micrometer-thimble'],
    targets:{targetVernierMm:24.24,targetMicrometerMm:6.38},
    verification:['actual native preset selection or exact seeded fixture','trusted touch pointerdown/move/capture/up on the canvas','independent instrument quantization oracle','independent handle/readout preservation','camera scale and stationary-handle invariance','actual main-layer hidden touch no-op'],
    reusedEvidence:[{run:48085037704,artifact:16177748045,scope:'R256 bulb rheostat/Web topology and bulb main-layer checks; not replayed here.'}],
    excluded:['bulb slider tests already completed in R256','other X02 modes/presets and whole-model signoff','physical touch hardware','full acceptance and formal admission']},
  source:{githubSha:process.env.GITHUB_SHA||null,githubRef:process.env.GITHUB_REF||null,buildSha:process.env.PHYSFORGE_BUILD_SHA||null,webOrigin:null},
  fixtures:{offlineHtml:null},
  rows:[],screenshots:[],errors:[],externalRequests:[],
  status:'HOLD',completedAt:null
};
fs.mkdirSync(outRoot,{recursive:true});
let browser=null,site=null;

function must(ok,label,details){
  assert.ok(ok,label+(details===undefined?'':': '+JSON.stringify(details)));
}
function close(actual,expected,tolerance,label){
  must(Number.isFinite(actual)&&Number.isFinite(expected)&&Math.abs(actual-expected)<=tolerance,
    label,{actual,expected,tolerance});
}
function precisionSignature(d){
  return {mode:d.mode,t:d.t,targetV:d.targetV,targetM:d.targetM,N:d.N,
    instrument:d.instrument,pxPerCaliperMm:d.pxPerCaliperMm,pxPerMicroMm:d.pxPerMicroMm};
}
async function canvasInfo(page,host){
  const info=await page.getByTestId(CANVAS[host]).evaluate(el=>{
    const raw=el.dataset.electricalErrorRendered;
    if(!raw)throw new Error('Missing live electricalErrorRendered stage telemetry');
    const rect=el.getBoundingClientRect();
    return {data:JSON.parse(raw),rect:{x:rect.x,y:rect.y,width:rect.width,height:rect.height},
      width:el.width,height:el.height,clientWidth:el.clientWidth,clientHeight:el.clientHeight,
      canvasId:el.getAttribute('data-testid')};
  });
  must(info.rect.width>100&&info.rect.height>100,'Actual precision canvas has insufficient area',info.rect);
  must(info.width>0&&info.height>0,'Actual canvas backing dimensions are missing',info);
  return info;
}
async function waitForMode(page,host,timeout=15000){
  await page.waitForFunction(id=>{
    const c=document.querySelector('[data-testid="'+id+'"]');
    let d=null;try{d=JSON.parse(c?.dataset.electricalErrorRendered||'null')}catch{}
    return d?.mode==='caliper-micrometer'&&Number(d?.t)===0&&Number(d?.N)===50;
  },CANVAS[host],{timeout});
}
async function openControls(page,host){
  const panel=host==='offline'?page.getByTestId('sf-parameter-panel'):page.getByTestId('right-control-panel');
  const before={count:await panel.count(),visible:await panel.isVisible().catch(()=>false)};
  if(before.visible)return {opened:false,path:'parameter panel was already visible',before};
  if(host==='web'){
    const menu=page.getByTestId('tools-menu');
    if(!await menu.isVisible().catch(()=>false)){
      const menuToggle=page.getByTestId('btn-tools-menu');
      await menuToggle.waitFor({state:'visible'});
      await menuToggle.click();
    }
    await menu.waitFor({state:'visible'});
    const panelToggle=menu.getByTestId('btn-tools-parameter-panel');
    await panelToggle.waitFor({state:'visible'});
    await panelToggle.click();
    await panel.waitFor({state:'visible'});
    return {opened:true,path:'btn-tools-menu → tools-menu → btn-tools-parameter-panel',before};
  }
  const toggle=page.getByTestId('sf-toggle-parameters');
  await toggle.waitFor({state:'visible'});
  const expandedBefore=await toggle.getAttribute('aria-expanded');
  await toggle.click();
  await panel.waitFor({state:'visible'});
  const expandedAfter=await toggle.getAttribute('aria-expanded');
  must(expandedAfter==='true','Standalone actual parameter toggle failed to open',{expandedBefore,expandedAfter});
  return {opened:true,path:'visible sf-toggle-parameters',before,expandedBefore,expandedAfter};
}
async function closeControls(page,host,expectedData){
  const panel=host==='offline'?page.getByTestId('sf-parameter-panel'):page.getByTestId('right-control-panel');
  must(await panel.isVisible().catch(()=>false),'Actual parameter panel must be open before closing',{host});
  const before=await canvasInfo(page,host);
  if(expectedData)assert.deepEqual(precisionSignature(before.data),precisionSignature(expectedData),
    host+' panel controls preserve the actual measured state before closing');
  const beforeSig=precisionSignature(before.data);
  if(host==='web'){
    const close=page.getByTestId('btn-close-parameter-panel');
    await close.waitFor({state:'visible'});
    await close.click();
    await panel.waitFor({state:'detached'});
  }else{
    const toggle=page.getByTestId('sf-toggle-parameters');
    await toggle.waitFor({state:'visible'});
    await toggle.click();
    await panel.waitFor({state:'hidden'});
    must(await toggle.getAttribute('aria-expanded')==='false','Standalone parameter panel did not close');
  }
  const after=await canvasInfo(page,host);
  assert.deepEqual(precisionSignature(after.data),beforeSig,host+' closing panel leaves measurements and camera unchanged');
  return {signature:after.data?precisionSignature(after.data):null,rect:after.rect};
}
async function layerCheckbox(page,host){
  const panel=host==='offline'?page.getByTestId('sf-parameter-panel'):page.getByTestId('right-control-panel');
  must(await panel.isVisible().catch(()=>false),'Open actual parameter panel before accessing layer control',{host});
  if(host==='offline'){
    const box=page.getByTestId('sf-layer-main');
    must(await box.count()===1,'Standalone X02 main-layer checkbox missing');
    await box.waitFor({state:'visible'});
    return {box,disclosure:null};
  }
  const details=panel.locator('details').filter({hasText:'更多参数与图层'}).first();
  await details.waitFor({state:'attached'});
  const wasOpen=await details.evaluate(el=>el.open);
  if(!wasOpen)await details.locator('summary').click();
  const box=details.getByRole('checkbox',{name:'MNA 误差曲线 / 刻度尺视图',exact:true});
  await box.waitFor({state:'visible'});
  return {box,disclosure:{originallyOpen:wasOpen,open:await details.evaluate(el=>el.open)}};
}
function quantize(value,step,digits){
  return Number((Math.round(value/step)*step).toFixed(digits));
}
function vernierOracle(value,divisions){
  const ticks=Math.max(0,Math.round(value*divisions));
  return {ticks,mainMm:Math.floor(ticks/divisions),coincidentIndex:ticks%divisions,
    readoutMm:Number((ticks/divisions).toFixed(4)),stepMm:1/divisions};
}
function micrometerOracle(value){
  const ticks=Math.max(0,Math.round(value/0.01));
  return {ticks,fixedHalfMmCount:Math.floor(ticks/50),thimbleDiv:ticks%50,
    readoutMm:Number((ticks*0.01).toFixed(4)),stepMm:0.01};
}
function activeHandle(name,data){
  const p=data[name];
  must(p&&Number.isFinite(Number(p.x))&&Number.isFinite(Number(p.y)),'Actual renderer did not publish the current precision-handle center',{name,p});
  return {x:Number(p.x),y:Number(p.y)};
}
function pagePoint(info,p){
  return {x:Math.round(info.rect.x+p.x*info.rect.width/info.width),
    y:Math.round(info.rect.y+p.y*info.rect.height/info.height)};
}
async function verifyCanvasHit(page,host,p,label){
  const hit=await page.evaluate(({id,x,y})=>{
    const canvas=document.querySelector('[data-testid="'+id+'"]'),node=document.elementFromPoint(x,y);
    const rect=canvas?.getBoundingClientRect();
    return {targetCanvas:node===canvas,targetTestId:node?.getAttribute?.('data-testid')||null,
      tag:node?.tagName||null,insideCanvas:!!rect&&x>=rect.left&&x<=rect.right&&y>=rect.top&&y<=rect.bottom,
      canvasRect:rect?{x:rect.x,y:rect.y,width:rect.width,height:rect.height}:null};
  },{id:CANVAS[host],x:p.x,y:p.y});
  must(hit.targetCanvas&&hit.insideCanvas,label+' must hit the visible actual canvas',{point:p,hit});
  return hit;
}
async function attachTrace(page,host){
  await page.evaluate(id=>{
    window.__x02PrecisionTouchTrace=[];
    window.__x02PrecisionTouchListener=e=>{
      if(e.pointerType!=='touch')return;
      const c=document.querySelector('[data-testid="'+id+'"]');
      window.__x02PrecisionTouchTrace.push({type:e.type,isTrusted:e.isTrusted,pointerType:e.pointerType,
        pointerId:e.pointerId,x:e.clientX,y:e.clientY,targetCanvas:e.target===c,
        targetTestId:e.target?.getAttribute?.('data-testid')||null,
        captured:!!c?.hasPointerCapture?.(e.pointerId),time:performance.now()});
    };
    for(const type of ['pointerdown','pointermove','gotpointercapture','pointerup','pointercancel','lostpointercapture'])
      document.addEventListener(type,window.__x02PrecisionTouchListener,true);
  },CANVAS[host]);
}
async function touchTrace(page){return page.evaluate(()=>window.__x02PrecisionTouchTrace||[]);}
async function dispatchTouch(cdp,type,p){
  const touchPoints=p?[{x:p.x,y:p.y,id:71,radiusX:2,radiusY:2,rotationAngle:0,force:.8}]:[];
  await cdp.send('Input.dispatchTouchEvent',{type,touchPoints,modifiers:0});
}
async function waitForDown(page,host){
  const id=CANVAS[host];
  await page.waitForFunction(id=>
    (window.__x02PrecisionTouchTrace||[]).some(e=>e.type==='pointerdown'&&e.isTrusted&&e.pointerType==='touch'&&e.targetCanvas),
  id,{timeout:4000});
  return page.evaluate(id=>(window.__x02PrecisionTouchTrace||[]).find(e=>
    e.type==='pointerdown'&&e.isTrusted&&e.pointerType==='touch'&&e.targetCanvas)||null,id);
}
async function captureObserved(page,host,pointerId){
  return page.evaluate(({id,pointerId})=>{
    const c=document.querySelector('[data-testid="'+id+'"]');
    return Boolean(c?.hasPointerCapture?.(pointerId)&&(window.__x02PrecisionTouchTrace||[]).some(e=>
      e.type==='gotpointercapture'&&e.isTrusted&&e.pointerType==='touch'&&e.pointerId===pointerId&&e.targetCanvas&&e.captured));
  },{id:CANVAS[host],pointerId});
}
async function waitForCapture(page,host,pointerId){
  await page.waitForFunction(({id,pointerId})=>{
    const c=document.querySelector('[data-testid="'+id+'"]');
    return c?.hasPointerCapture?.(pointerId)&&(window.__x02PrecisionTouchTrace||[]).some(e=>
      e.type==='gotpointercapture'&&e.isTrusted&&e.pointerType==='touch'&&e.pointerId===pointerId&&e.targetCanvas&&e.captured);
  },{id:CANVAS[host],pointerId},{timeout:3000});
}
async function touchDrag(cdp,page,host,start,end,role,startValue,targetValue,step){
  await page.evaluate(()=>{window.__x02PrecisionTouchTrace=[];});
  const startHit=await verifyCanvasHit(page,host,start,'actual '+role+' start handle');
  const endHit=await verifyCanvasHit(page,host,end,'actual '+role+' target path');
  let active=false,point={...start},nudge=null;
  try{
    await dispatchTouch(cdp,'touchStart',point);active=true;
    const down=await waitForDown(page,host);
    if(!await captureObserved(page,host,down.pointerId)){
      const dx=end.x-start.x,dy=end.y-start.y;
      nudge=Math.abs(dx)>=Math.abs(dy)
        ?{x:start.x+Math.sign(dx||1),y:start.y}
        :{x:start.x,y:start.y+Math.sign(dy||1)};
      await verifyCanvasHit(page,host,nudge,'one-CSS-pixel pointer-capture nudge');
      await dispatchTouch(cdp,'touchMove',nudge);point=nudge;
      await page.waitForTimeout(30);
    }
    await waitForCapture(page,host,down.pointerId);
    const captureData=(await canvasInfo(page,host)).data;
    const capturedValue=Number(role==='vernier'?captureData.targetV:captureData.targetM);
    must(captureData.mode==='caliper-micrometer'&&Number(captureData.t)===0,
      'Capture step must retain static precision mode and t=0',{mode:captureData.mode,t:captureData.t});
    must(capturedValue>=startValue-1e-9&&capturedValue<=targetValue+step,
      'Capture movement must stay on the directed precision-handle path',{role,startValue,targetValue,capturedValue});
    const points=nudge?[nudge]:[];
    for(let i=1;i<=10;i++){
      const q=i/10,p={x:Math.round(start.x+(end.x-start.x)*q),y:Math.round(start.y+(end.y-start.y)*q)};
      await verifyCanvasHit(page,host,p,role+' drag step '+i);
      await dispatchTouch(cdp,'touchMove',p);point=p;
      await page.waitForTimeout(25);
      points.push(p);
    }
    await dispatchTouch(cdp,'touchEnd',null);active=false;
    await page.waitForTimeout(100);
    const events=await touchTrace(page);
    const capture=events.find(e=>e.type==='gotpointercapture'&&e.isTrusted&&e.pointerType==='touch'&&e.pointerId===down.pointerId&&e.targetCanvas&&e.captured);
    const up=events.find(e=>e.type==='pointerup'&&e.isTrusted&&e.pointerType==='touch'&&e.pointerId===down.pointerId&&e.targetCanvas);
    must(down?.isTrusted&&capture&&up,'Trusted same-pointer touch lifecycle did not remain captured on actual canvas',{down,capture,up,events});
    return {startHit,endHit,down,capture,up,nudge:{sent:Boolean(nudge),point:nudge,
      capturedValue,role,startValue,targetValue},points,events};
  }catch(error){
    const events=await touchTrace(page).catch(()=>[]);
    const dom=await page.evaluate(({id,pointerId,points})=>{
      const canvas=document.querySelector('[data-testid="'+id+'"]'),rect=canvas?.getBoundingClientRect();
      const hit=p=>{const e=document.elementFromPoint(p.x,p.y);return{x:p.x,y:p.y,
        tag:e?.tagName||null,testId:e?.closest?.('[data-testid]')?.getAttribute('data-testid')||e?.getAttribute?.('data-testid')||null};};
      return {viewport:{width:innerWidth,height:innerHeight,dpr:devicePixelRatio},
        canvas:rect?{x:rect.x,y:rect.y,width:rect.width,height:rect.height}:null,
        touchAction:canvas?getComputedStyle(canvas).touchAction:null,
        capture:pointerId===null?null:canvas?.hasPointerCapture?.(pointerId)??false,
        rendered:canvas?.dataset.electricalErrorRendered||null,hits:points.map(hit)};
    },{id:CANVAS[host],pointerId:events.find(e=>e.type==='pointerdown')?.pointerId??null,
      points:[start,...(nudge?[nudge]:[]),end]}).catch(e=>({diagnosticError:String(e)}));
    error.x02PrecisionDiagnostics={host,role,start,end,nudge,startValue,targetValue,events,dom};
    throw error;
  }finally{
    if(active)await dispatchTouch(cdp,'touchCancel',null).catch(()=>{});
  }
}
async function trustedTap(cdp,page,host,point){
  const hit=await verifyCanvasHit(page,host,point,'hidden-main no-op tap');
  await page.evaluate(()=>{window.__x02PrecisionTouchTrace=[];});
  let active=false;
  try{
    await dispatchTouch(cdp,'touchStart',point);active=true;
    const down=await waitForDown(page,host);
    await dispatchTouch(cdp,'touchEnd',null);active=false;
    await page.waitForTimeout(80);
    const events=await touchTrace(page);
    const up=events.find(e=>e.type==='pointerup'&&e.isTrusted&&e.pointerType==='touch'&&e.pointerId===down.pointerId&&e.targetCanvas);
    must(down?.isTrusted&&up,'Hidden-main touch must be trusted and released on the real canvas',{down,up,events});
    return {hit,down,up,events};
  }finally{
    if(active)await dispatchTouch(cdp,'touchCancel',null).catch(()=>{});
  }
}
function instrumentOracle(data){
  const divs=Number(data.N)||50;
  const vernier=vernierOracle(Number(data.targetV),divs);
  const micro=micrometerOracle(Number(data.targetM));
  return {vernier,micro};
}
function assertInstrumentReadback(data,label){
  must(data.mode==='caliper-micrometer'&&Number(data.t)===0,label+' actual render stays static precision mode',{mode:data.mode,t:data.t});
  const oracle=instrumentOracle(data),instrument=data.instrument;
  close(Number(instrument.vernierReadoutMm),oracle.vernier.readoutMm,1e-9,label+' independent vernier quantization');
  close(Number(instrument.vernierMainMm),oracle.vernier.mainMm,1e-9,label+' independent vernier main scale');
  close(Number(instrument.vernierCoincidentIndex),oracle.vernier.coincidentIndex,1e-9,label+' independent vernier coincident index');
  close(Number(instrument.microReadoutMm),oracle.micro.readoutMm,1e-9,label+' independent micrometer quantization');
  close(Number(instrument.microFixedHalfMmCount),oracle.micro.fixedHalfMmCount,1e-9,label+' independent micrometer fixed half-mm count');
  close(Number(instrument.microThimbleDiv),oracle.micro.thimbleDiv,1e-9,label+' independent micrometer thimble division');
  return oracle;
}
async function selectExactStock(page,host){
  const access=await openControls(page,host);
  let preset;
  if(host==='web'){
    const select=page.getByTestId('preset-select');
    await select.waitFor({state:'visible'});
    await select.selectOption(PRESET);
    const value=await select.inputValue();
    must(value===PRESET,'Web must select the exact X02 precision stock using the visible native selector',{value});
    preset={path:'visible native preset-select',value};
  }else{
    const button=page.locator('[data-preset-id="'+PRESET+'"]');
    await button.waitFor({state:'visible'});
    const selected=await button.getAttribute('aria-pressed');
    must(selected==='true','Standalone exact precision fixture must already be seeded with its authored preset',{selected});
    preset={path:'visible fixture-seeded preset badge, no re-selection',id:PRESET,ariaPressed:selected};
  }
  await waitForMode(page,host);
  const opened=await canvasInfo(page,host);
  const d=opened.data;
  close(Number(d.targetV),23.46,1e-9,host+' authored stock caliper true length');
  close(Number(d.targetM),5.73,1e-9,host+' authored stock micrometer true length');
  must(Number(d.N)===50,'Exact precision stock must retain 50-division vernier',{N:d.N});
  const stockOracle=assertInstrumentReadback(d,host+' authored stock');
  const closed=await closeControls(page,host,d);
  const stage=await canvasInfo(page,host);
  assert.deepEqual(precisionSignature(stage.data),precisionSignature(d),host+' stage starts from same exact stock after real panel close');
  return {info:stage,setup:{panel:access.path,preset,closed},stockOracle};
}
async function runHandle(page,cdp,host,info,role,targetValue){
  const d=info.data;
  const config=role==='vernier'
    ?{handle:'caliperHandle',scale:'pxPerCaliperMm',param:'targetV',step:.001,minDelta:.25}
    :{handle:'microHandle',scale:'pxPerMicroMm',param:'targetM',step:.001,minDelta:.20};
  const startValue=Number(d[config.param]),scale=Number(d[config.scale]);
  must(Number.isFinite(scale)&&scale>0,host+' finite actual '+role+' scale',d[config.scale]);
  const startHandle=activeHandle(config.handle,d);
  const start=pagePoint(info,startHandle);
  const targetHandle={x:startHandle.x+(targetValue-startValue)*scale,y:startHandle.y};
  const end=pagePoint(info,targetHandle);
  await verifyCanvasHit(page,host,start,role+' current handle');
  await verifyCanvasHit(page,host,end,role+' target coordinate');
  const cssToCanvas=info.width/info.rect.width;
  const targetFromPixel=startValue+((end.x-start.x)*cssToCanvas)/scale;
  const expected=quantize(targetFromPixel,.001,3);
  const tolerance=.55*cssToCanvas/scale+.0011;
  must(expected>=startValue+config.minDelta&&expected<=targetValue+tolerance,
    host+' '+role+' touch path must produce a substantial positive input change',{startValue,targetValue,expected,tolerance,scale});
  const stationaryBefore=activeHandle(role==='vernier'?'microHandle':'caliperHandle',d);
  const cameraBefore={pxPerCaliperMm:Number(d.pxPerCaliperMm),pxPerMicroMm:Number(d.pxPerMicroMm)};
  const lifecycle=await touchDrag(cdp,page,host,start,end,role,startValue,targetValue,config.step);
  const id=CANVAS[host];
  await page.waitForFunction(({id,key,expected,tolerance})=>{
    const c=document.querySelector('[data-testid="'+id+'"]');
    let now=null;try{now=JSON.parse(c?.dataset.electricalErrorRendered||'null')}catch{}
    return now?.mode==='caliper-micrometer'&&Math.abs(Number(now?.[key])-expected)<=tolerance;
  },{id,key:config.param,expected,tolerance},{timeout:10000});
  const afterInfo=await canvasInfo(page,host),after=afterInfo.data;
  close(Number(after[config.param]),expected,tolerance,host+' '+role+' direct input matches the measured CSS-pixel path');
  must(Number(after[config.param])>=0&&Number(after[config.param])<=(role==='vernier'?50:20),
    host+' '+role+' true input remains within authored range',after[config.param]);
  must(Math.abs(Number(after[config.param])-startValue)>=config.minDelta,
    host+' '+role+' drag produces a material direct-input change',{startValue,after:Number(after[config.param])});
  close(Number(after.t),0,1e-12,host+' '+role+' direct drag does not advance simulation time');
  const oracle=assertInstrumentReadback(after,host+' '+role+' post-drag');
  if(role==='vernier'){
    close(Number(after.targetM),Number(d.targetM),1e-12,host+' vernier jaw leaves independent micrometer input unchanged');
    must(Math.abs(oracle.vernier.readoutMm-Number(d.instrument.vernierReadoutMm))>=.20,
      host+' vernier readout changes materially with jaw drag',{before:d.instrument.vernierReadoutMm,after:oracle.vernier.readoutMm});
  }else{
    close(Number(after.targetV),Number(d.targetV),1e-12,host+' micrometer thimble leaves independent vernier input unchanged');
    must(Math.abs(oracle.micro.readoutMm-Number(d.instrument.microReadoutMm))>=.15,
      host+' micrometer readout changes materially with thimble drag',{before:d.instrument.microReadoutMm,after:oracle.micro.readoutMm});
  }
  close(Number(after.pxPerCaliperMm),cameraBefore.pxPerCaliperMm,.02,host+' caliper camera scale invariant during '+role+' touch');
  close(Number(after.pxPerMicroMm),cameraBefore.pxPerMicroMm,.02,host+' micrometer camera scale invariant during '+role+' touch');
  const moved=activeHandle(config.handle,after);
  const stationaryAfter=activeHandle(role==='vernier'?'microHandle':'caliperHandle',after);
  close(stationaryAfter.x,stationaryBefore.x,.5,host+' untouched instrument anchor x stays fixed during '+role);
  close(stationaryAfter.y,stationaryBefore.y,.5,host+' untouched instrument anchor y stays fixed during '+role);
  close(moved.x-startHandle.x,(Number(after[config.param])-startValue)*scale,.7,
    host+' direct handle follows the calibrated physical mm-to-screen map');
  close(moved.y,startHandle.y,.5,host+' direct handle drag preserves its physical track');
  const row={host,role,handleId:role==='vernier'?'vernier-jaw':'micrometer-thimble',preset:PRESET,
    viewport:{...VIEWPORT},before:{targetV:d.targetV,targetM:d.targetM,N:d.N,instrument:d.instrument,
      handle:startHandle,stationaryHandle:stationaryBefore,scale:cameraBefore},
    path:{start,end,targetValue,targetFromPixel,expected,tolerance},
    touch:lifecycle,after:{targetV:after.targetV,targetM:after.targetM,instrument:after.instrument,
      handle:moved,stationaryHandle:stationaryAfter,scale:{pxPerCaliperMm:after.pxPerCaliperMm,pxPerMicroMm:after.pxPerMicroMm}},
    independentOracle:oracle,readoutChanged:true,cameraInvariant:true,status:'PASS_SCOPED'};
  const image=await screenshot(page,host,role+'-touch');
  row.screenshot=image;
  return {info:afterInfo,row,lastPoint:end};
}
async function screenshot(page,host,label){
  const file=path.join(outRoot,host+'-'+label+'.png');
  const bytes=await page.screenshot({path:file,fullPage:true});
  const image={host,label,path:file,bytes:bytes.length,sha256:sha(bytes)};
  report.screenshots.push(image);
  return image;
}
async function hiddenMainNoop(page,cdp,host,lastInfo,lastPoint){
  const before=lastInfo.data;
  const panel=await openControls(page,host);
  const layer=await layerCheckbox(page,host),box=layer.box;
  must(await box.isChecked(),'X02 main layer begins visible for precision controls',{host});
  await box.uncheck();
  must(!(await box.isChecked()),'X02 actual main layer did not hide',{host});
  const hidden=(await canvasInfo(page,host)).data;
  const closed=await closeControls(page,host,hidden);
  const hiddenImage=await screenshot(page,host,'main-hidden');
  const tap=await trustedTap(cdp,page,host,lastPoint);
  await page.waitForTimeout(80);
  const after=(await canvasInfo(page,host)).data;
  assert.deepEqual(precisionSignature(after),precisionSignature(before),host+' hidden-layer handle tap changes neither true inputs, instrument readouts nor camera');
  const restorePanel=await openControls(page,host);
  const restore=await layerCheckbox(page,host);
  must(!(await restore.box.isChecked()),'Hidden main-layer state persists after reopening controls',{host});
  await restore.box.check();
  must(await restore.box.isChecked(),'X02 main layer did not restore after hidden-touch negative control',{host});
  const restored=(await canvasInfo(page,host)).data;
  const restoreClosed=await closeControls(page,host,restored);
  const restoredImage=await screenshot(page,host,'main-restored');
  const row={host,negativeControl:'trusted tap at the final actual micrometer-thimble handle point after hiding layer main',
    setup:{open:panel.path,disclosure:layer.disclosure,close:closed,restoreOpen:restorePanel.path,
      restoreDisclosure:restore.disclosure,restoreClose:restoreClosed},
    pointerLifecycle:tap,unchanged:precisionSignature(after),cameraInvariant:true,
    screenshots:[hiddenImage,restoredImage],status:'PASS_SCOPED'};
  report.rows.push(row);
}
async function openHost(host){
  const context=await browser.newContext({viewport:{width:VIEWPORT.width,height:VIEWPORT.height},
    deviceScaleFactor:VIEWPORT.dpr,isMobile:true,hasTouch:true,locale:'zh-CN',serviceWorkers:'block'});
  const page=await context.newPage();page.setDefaultTimeout(15000);
  const cdp=await context.newCDPSession(page);
  const errors={page:[],console:[],external:[]};report.errors.push({host,errors});
  page.on('pageerror',e=>errors.page.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.console.push(m.text());});
  page.on('request',r=>{if(/^https?:/.test(r.url())&&(!site||!r.url().startsWith(site.origin+'/')))errors.external.push(r.url());});
  await context.route('**/*',route=>{
    let u;try{u=new URL(route.request().url());}catch{return route.continue();}
    if(/^https?:$/.test(u.protocol)&&(!site||u.origin!==new URL(site.origin).origin)){
      errors.external.push(u.href);return route.abort();
    }
    return route.continue();
  });
  await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
  const touchEnv=await page.evaluate(()=>({maxTouchPoints:navigator.maxTouchPoints,
    hasTouchEvent:'ontouchstart'in window,pointerCoarse:matchMedia('(pointer: coarse)').matches}));
  must(touchEnv.maxTouchPoints>=2,'Configured mobile touch environment must expose two points',touchEnv);
  if(host==='web'){
    must(site,'Web preview server was not started');
    await page.goto(site.origin+'/PhysForge/?model='+MODEL,{waitUntil:'domcontentloaded',timeout:30000});
    await page.waitForFunction(id=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===id,
      MODEL,{timeout:30000});
  }else{
    must(fs.existsSync(offlineHtml),'Missing existing offline precision fixture '+offlineHtml);
    const bytes=fs.readFileSync(offlineHtml);
    report.fixtures.offlineHtml={path:offlineHtml,bytes:bytes.length,sha256:sha(bytes)};
    await page.goto(pathToFileURL(offlineHtml).href,{waitUntil:'domcontentloaded',timeout:30000});
  }
  const canvas=page.getByTestId(CANVAS[host]);
  await canvas.waitFor({state:'visible',timeout:12000});
  await canvas.scrollIntoViewIfNeeded();
  await attachTrace(page,host);
  return {context,page,cdp,canvas,touchEnv,errors};
}
async function runHost(host){
  const session=await openHost(host);
  const summary={host,touchEnv:session.touchEnv,viewport:VIEWPORT,status:'RUNNING'};
  report.hosts??={};report.hosts[host]=summary;
  try{
    const seeded=await selectExactStock(session.page,host);
    const baseData=seeded.info.data;
    const jaw=await runHandle(session.page,session.cdp,host,seeded.info,'vernier',24.24);
    report.rows.push(jaw.row);
    const thimble=await runHandle(session.page,session.cdp,host,jaw.info,'micrometer',6.38);
    report.rows.push(thimble.row);
    await hiddenMainNoop(session.page,session.cdp,host,thimble.info,thimble.lastPoint);
    must(session.errors.page.length===0&&session.errors.console.length===0&&session.errors.external.length===0,
      'No browser page/console errors or external network attempts',{page:session.errors.page,console:session.errors.console,external:session.errors.external});
    summary.setup=seeded.setup;
    summary.stockOracle=seeded.stockOracle;
    summary.status='PASS_SCOPED';
  }catch(error){
    summary.status='HOLD';summary.error=String(error?.stack||error);
    const row={host,status:'HOLD',error:summary.error,actualFailureTrace:error?.x02PrecisionDiagnostics||null};
    report.rows.push(row);
    try{await screenshot(session.page,host,'HOLD-partial');}catch{}
  }finally{
    await session.cdp.detach().catch(()=>{});
    await session.context.close();
  }
}
try{
  if(hosts.includes('offline')){
    must(fs.existsSync(offlineHtml),'Existing offline precision fixture is required; no export/build is performed '+offlineHtml);
    const bytes=fs.readFileSync(offlineHtml);
    report.fixtures.offlineHtml={path:offlineHtml,bytes:bytes.length,sha256:sha(bytes)};
  }
  if(hosts.includes('web')&&!webOrigin){site=await startDistServer();webOrigin=site.origin;}
  else if(hosts.includes('web'))site={origin:webOrigin};
  report.source.webOrigin=hosts.includes('web')?webOrigin:null;
  browser=await launchBrowser();
  for(const host of hosts){
    try{await runHost(host);}
    catch(error){
      report.hosts??={};report.hosts[host]={status:'HOLD',error:String(error?.stack||error)};
      report.rows.push({host,status:'HOLD',error:String(error?.stack||error),actualFailureTrace:error?.x02PrecisionDiagnostics||null});
    }
  }
  const allRows=report.rows.length>0&&report.rows.every(row=>row.status==='PASS_SCOPED');
  const hostsPass=hosts.every(host=>report.hosts?.[host]?.status==='PASS_SCOPED');
  report.status=allRows&&hostsPass?'PASS_SCOPED_X02_PRECISION_TOUCH':'HOLD';
}catch(error){
  report.status='HOLD';report.fatal=String(error?.stack||error);process.exitCode=1;
}finally{
  report.completedAt=new Date().toISOString();
  fs.writeFileSync(path.join(outRoot,'report.json'),JSON.stringify(report,null,2));
  process.stdout.write(JSON.stringify({status:report.status,runMode:requested,hosts:report.hosts||{},
    rows:report.rows.map(row=>({host:row.host,role:row.role,negativeControl:row.negativeControl,status:row.status,error:row.error})),
    fixtures:report.fixtures,screenshots:report.screenshots.map(x=>({host:x.host,label:x.label,sha256:x.sha256})),
    report:path.join(outRoot,'report.json')},null,2)+'\n');
  if(browser)await browser.close().catch(()=>{});
  if(site?.server)await new Promise(resolve=>site.server.close(resolve));
  if(report.status==='HOLD')process.exitCode=1;
}
