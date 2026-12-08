#!/usr/bin/env node
/**
 * X02-only actual trusted cancellation and per-host POE barrier audit.
 * - Cancels a real captured precision-jaw contact before changing x; tests a
 *   perpendicular-only move, trusted pointercancel, capture release, a stale
 *   post-cancel touchMove, then a fresh harmless vertical-only gesture.
 * - Separately activates the existing POE UI (never state-injected) and checks
 *   source local editor, precision handle and background-camera no-op.
 * - Each host is opened and evidenced independently. File-origin POE is NOT
 *   inferred from Web; if the actual file host has no POE toggle, records N/A.
 * This changes no product/shared code, ledger, workflow or Actions; no build,
 * physical device, previous successful geometry or camera gesture is replayed.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const MODEL='exp-electrical-error-lab';
const CALIPER_PRESET='caliper-micrometer-drill';
const EMF_PRESET='emf-voltmeter-across-source';
const CANVAS={web:'simulation-canvas',offline:'sf-canvas'};
const CANCEL_VIEWPORT={width:430,height:932};
const POE_VIEWPORT={width:1440,height:900};
const OUT=path.resolve('artifacts/direct-x02-cancel-poe');
const DEFAULT_CALIPER_HTML=path.resolve(process.env.PF_X02_CANCEL_CALIPER_HTML||'artifacts/direct-offline-html/x02-caliper-micrometer-drill.html');
const DEFAULT_EMF_HTML=path.resolve(process.env.PF_X02_CANCEL_EMF_HTML||'artifacts/direct-offline-html/x02-emf-voltmeter-across-source.html');
const args=Object.fromEntries(process.argv.slice(2).filter(a=>a.startsWith('--')).map(a=>{
  const i=a.indexOf('=');
  return i<0?[a.slice(2),'true']:[a.slice(2,i),a.slice(i+1)];
}));
const requested=process.argv.slice(2).find(a=>!a.startsWith('--'))||'both';
if(!['both','web','offline'].includes(requested))
  throw new Error('Usage: node scripts/audit-dot-direct-x02-cancel-poe.mjs [both|web|offline] [--web-origin=...] [--offline-caliper-html=...] [--offline-emf-html=...] [--out=...]');
const hosts=requested==='both'?['web','offline']:[requested];
const caliperHtml=path.resolve(args['offline-caliper-html']||DEFAULT_CALIPER_HTML);
const emfHtml=path.resolve(args['offline-emf-html']||DEFAULT_EMF_HTML);
const outRoot=path.resolve(args.out||OUT);
const sha=b=>createHash('sha256').update(b).digest('hex');
const report={
  schema:'physforge.dot-direct.x02-cancel-poe.v1',
  mission:'X02 actual handle pointercancel/capture release and real per-host POE input/handle/camera barriers',
  runMode:requested,
  source:{githubSha:process.env.GITHUB_SHA||null,githubRef:process.env.GITHUB_REF||null,buildSha:process.env.PHYSFORGE_BUILD_SHA||null,webOrigin:null},
  fixtures:{caliperHtml:null,emfHtml:null},
  scope:{
    cancellation:{preset:CALIPER_PRESET,handle:'vernier-jaw',viewport:CANCEL_VIEWPORT,
      contact:'trusted CDP touch, DOM pointerId taken from captured pointerdown; first move changes y only, never x or length'},
    poe:{activateOnlyByVisibleAuthoredUI:true,webRequired:true,offlineIndependent:'run only if a visible real POE toggle exists; otherwise NOT_EXPOSED, never infer from Web',
      controls:['source local scalar group','real caliper jaw handle','background pan','trusted wheel zoom'],
      noStateInjection:true},
    excluded:['geometry-edit acceptance','camera gesture acceptance outside the negative POE control','rollback of any committed model edit','full X02 sign-off','physical touch hardware','product/shared UI/ledger/Actions']
  },
  rows:[],screenshots:[],errors:[],hosts:{},status:'HOLD',completedAt:null
};
fs.mkdirSync(outRoot,{recursive:true});
let browser=null,site=null,webOrigin=args['web-origin']||process.env.PF_X02_WEB_ORIGIN||null;

function must(ok,label,details){assert.ok(ok,label+(details===undefined?'':': '+JSON.stringify(details)));}
function deep(actual,expected,label){assert.deepEqual(actual,expected,label);}
function canvasId(host){return CANVAS[host];}
function dataSignature(d){
  return {
    mode:d.mode,t:Number(d.t),E:d.E,r:d.r,rA:d.rA,rV:d.rV,emfWiring:d.emfWiring,
    halfSupply:d.halfSupply,half:d.half,bulbWiring:d.bulbWiring,R:d.R,bulb:d.bulb,
    N:d.N,targetV:d.targetV,targetM:d.targetM,instrument:d.instrument,
    caliperHandle:d.caliperHandle,microHandle:d.microHandle,
    pxPerCaliperMm:d.pxPerCaliperMm,pxPerMicroMm:d.pxPerMicroMm,emf:d.emf
  };
}
async function canvasInfo(page,host){
  const v=await page.getByTestId(canvasId(host)).evaluate(el=>{
    const r=el.getBoundingClientRect(),raw=el.dataset.electricalErrorRendered;
    if(!raw)throw new Error('Missing live X02 electricalErrorRendered telemetry');
    return {data:JSON.parse(raw),rect:{x:r.x,y:r.y,width:r.width,height:r.height},
      width:el.width,height:el.height,clientWidth:el.clientWidth,clientHeight:el.clientHeight};
  });
  must(v.rect.width>100&&v.rect.height>100&&v.width>0&&v.height>0,'Actual X02 canvas geometry missing',{host,rect:v.rect,width:v.width,height:v.height});
  return v;
}
async function openControls(page,host){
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
  await toggle.waitFor({state:'visible'});
  await toggle.click();
  await panel.waitFor({state:'visible'});
  must(await toggle.getAttribute('aria-expanded')==='true','Actual standalone parameter panel did not open');
  return {path:'visible standalone parameter toggle'};
}
async function closeControls(page,host){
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
  return {path:'actual visible panel close control'};
}
async function ensurePreset(page,host,preset,mode){
  await openControls(page,host);
  if(host==='web'){
    const sel=page.getByTestId('preset-select');
    await sel.waitFor({state:'visible'});
    await sel.selectOption(preset);
    must(await sel.inputValue()===preset,'Exact Web preset did not read back',{preset,actual:await sel.inputValue()});
  }else{
    const b=page.locator('[data-preset-id="'+preset+'"]');
    await b.waitFor({state:'visible'});
    if(await b.getAttribute('aria-pressed')!=='true')await b.click();
    must(await b.getAttribute('aria-pressed')==='true','Exact standalone preset not selected through actual visible button',{preset});
  }
  const id=canvasId(host);
  await page.waitForFunction(({id,mode})=>{
    const c=document.querySelector('[data-testid="'+id+'"]');let d=null;
    try{d=JSON.parse(c?.dataset.electricalErrorRendered||'null')}catch{}
    return d?.mode===mode&&Number(d.t)===0;
  },{id,mode},{timeout:15000});
  const closed=await closeControls(page,host);
  return {preset,mode,closed,info:await canvasInfo(page,host)};
}
async function attachTrace(page,host){
  await page.evaluate(id=>{
    window.__x02CancelPoeTrace=[];
    const trace=e=>{
      const c=document.querySelector('[data-testid="'+id+'"]');
      const t=e.target,tid=t?.closest?.('[data-testid]')?.getAttribute('data-testid')||t?.getAttribute?.('data-testid')||null;
      const mask=document.querySelector('[data-testid="poe-mask-overlay"],[data-testid="sf-poe-mask-overlay"]')||[...document.querySelectorAll('div')].filter(n=>(n.innerText||'').includes('POE 课堂预测遮罩已启用')).sort((a,b)=>{const x=a.getBoundingClientRect(),y=b.getBoundingClientRect();return y.width*y.height-x.width*x.height;})[0]||null;
      window.__x02CancelPoeTrace.push({
        type:e.type,isTrusted:e.isTrusted,pointerType:e.pointerType||null,pointerId:e.pointerId??null,
        x:e.clientX??null,y:e.clientY??null,buttons:e.buttons??null,targetTestId:tid,
        targetCanvas:t===c,targetPoe:!!mask&&(t===mask||mask.contains(t)),
        captured:typeof e.pointerId==='number'?!!c?.hasPointerCapture?.(e.pointerId):false,
        time:performance.now()
      });
    };
    for(const type of ['pointerdown','pointermove','gotpointercapture','pointerup','pointercancel','lostpointercapture'])
      document.addEventListener(type,trace,true);
    document.addEventListener('wheel',trace,true);
  },canvasId(host));
}
async function trace(page){return page.evaluate(()=>window.__x02CancelPoeTrace||[]);}
async function resetTrace(page){await page.evaluate(()=>{window.__x02CancelPoeTrace=[];});}
async function dispatchTouch(cdp,type,points=[]){
  const touchPoints=points.map(p=>({x:p.x,y:p.y,id:p.id,radiusX:2,radiusY:2,rotationAngle:0,force:.7}));
  return cdp.send('Input.dispatchTouchEvent',{type,touchPoints,modifiers:0});
}
async function openHost(host,viewport,offlinePath){
  const context=await browser.newContext({viewport:{width:viewport.width,height:viewport.height},deviceScaleFactor:1,
    isMobile:true,hasTouch:true,locale:'zh-CN',serviceWorkers:'block'});
  const page=await context.newPage();page.setDefaultTimeout(15000);
  const cdp=await context.newCDPSession(page);
  const errors={page:[],console:[],external:[]};report.errors.push({host,viewport,errors});
  page.on('pageerror',e=>errors.page.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.console.push(m.text());});
  page.on('request',r=>{if(/^https?:/.test(r.url())&&(!site||!r.url().startsWith(site.origin+'/')))errors.external.push(r.url());});
  await context.route('**/*',route=>{
    let u;try{u=new URL(route.request().url());}catch{return route.continue();}
    if(/^https?:$/.test(u.protocol)&&(!site||u.origin!==new URL(site.origin).origin)){errors.external.push(u.href);return route.abort();}
    return route.continue();
  });
  await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
  if(host==='web'){
    must(site,'Web origin not available');
    await page.goto(site.origin+'/PhysForge/?model='+MODEL,{waitUntil:'domcontentloaded',timeout:30000});
    await page.waitForFunction(id=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===id,MODEL,{timeout:30000});
  }else{
    must(offlinePath&&fs.existsSync(offlinePath),'Required existing offline X02 fixture is missing',{offlinePath});
    const bytes=fs.readFileSync(offlinePath);
    const record={path:offlinePath,bytes:bytes.length,sha256:sha(bytes)};
    report.fixtures[offlinePath===emfHtml?'emfHtml':'caliperHtml']=record;
    await page.goto(pathToFileURL(offlinePath).href,{waitUntil:'domcontentloaded',timeout:30000});
  }
  await page.getByTestId(canvasId(host)).waitFor({state:'visible',timeout:15000});
  await attachTrace(page,host);
  return {context,page,cdp,errors};
}
function pagePoint(info,p){
  return {x:Math.round(info.rect.x+p.x*info.rect.width/info.width),
    y:Math.round(info.rect.y+p.y*info.rect.height/info.height)};
}
async function hitAt(page,host,p){
  return page.evaluate(({id,x,y})=>{
    const el=document.elementFromPoint(x,y),canvas=document.querySelector('[data-testid="'+id+'"]');
    const mask=document.querySelector('[data-testid="poe-mask-overlay"],[data-testid="sf-poe-mask-overlay"]')||[...document.querySelectorAll('div')].filter(n=>(n.innerText||'').includes('POE 课堂预测遮罩已启用')).sort((a,b)=>{const x=a.getBoundingClientRect(),y=b.getBoundingClientRect();return y.width*y.height-x.width*x.height;})[0]||null;
    const r=canvas?.getBoundingClientRect(),mr=mask?.getBoundingClientRect();
    const tid=el?.closest?.('[data-testid]')?.getAttribute('data-testid')||el?.getAttribute?.('data-testid')||null;
    return {x,y,tag:el?.tagName||null,testId:tid,targetCanvas:el===canvas,
      insideCanvas:!!r&&x>=r.left&&x<=r.right&&y>=r.top&&y<=r.bottom,
      insidePoe:!!mask&&(el===mask||mask.contains(el)),
      insideRevealButton:!!mask&&mask.contains(el)&&!!el?.closest?.('button'),
      canvasRect:r?{x:r.x,y:r.y,width:r.width,height:r.height}:null,
      maskRect:mr?{x:mr.x,y:mr.y,width:mr.width,height:mr.height}:null};
  },{id:canvasId(host),x:p.x,y:p.y});
}
async function waitEvent(page,description){
  await page.waitForFunction(d=>(window.__x02CancelPoeTrace||[]).some(d),description,{timeout:4000});
}
async function waitDown(page,host,afterIndex=0,target='canvas'){
  const id=canvasId(host);
  await page.waitForFunction(({id,afterIndex,target})=>(window.__x02CancelPoeTrace||[]).slice(afterIndex).some(e=>
    e.type==='pointerdown'&&e.isTrusted&&e.pointerType==='touch'&&
    (target==='canvas'?e.targetCanvas:target==='poe'?e.targetPoe:true)),
  {id,afterIndex,target},{timeout:5000});
  return page.evaluate(({afterIndex,target})=>(window.__x02CancelPoeTrace||[]).slice(afterIndex).find(e=>
    e.type==='pointerdown'&&e.isTrusted&&e.pointerType==='touch'&&
    (target==='canvas'?e.targetCanvas:target==='poe'?e.targetPoe:true))||null,{afterIndex,target});
}
async function waitCapture(page,host,pointerId,expected=true){
  await page.waitForFunction(({id,pointerId,expected})=>{
    const c=document.querySelector('[data-testid="'+id+'"]');
    return !!c?.hasPointerCapture?.(pointerId)===expected;
  },{id:canvasId(host),pointerId,expected},{timeout:4000});
}
async function waitPointerEvent(page,type,pointerId,afterIndex=0){
  await page.waitForFunction(({type,pointerId,afterIndex})=>(window.__x02CancelPoeTrace||[]).slice(afterIndex).some(e=>
    e.type===type&&e.isTrusted&&e.pointerType==='touch'&&e.pointerId===pointerId),
  {type,pointerId,afterIndex},{timeout:4000});
}
function precisionSignature(d){
  return {mode:d.mode,t:Number(d.t),targetV:Number(d.targetV),targetM:Number(d.targetM),N:Number(d.N),
    instrument:d.instrument,caliperHandle:d.caliperHandle,microHandle:d.microHandle,
    pxPerCaliperMm:Number(d.pxPerCaliperMm),pxPerMicroMm:Number(d.pxPerMicroMm)};
}
function sourceSignature(d){
  return {mode:d.mode,t:Number(d.t),E:Number(d.E),r:Number(d.r),rA:Number(d.rA),rV:Number(d.rV),
    emfWiring:d.emfWiring,emf:d.emf};
}
async function cancellationGate(host){
  let session=null;
  const row={host,kind:'trusted-handle-cancel',viewport:CANCEL_VIEWPORT,preset:CALIPER_PRESET,handle:'vernier-jaw',status:'HOLD'};
  try{
    session=await openHost(host,CANCEL_VIEWPORT,caliperHtml);
    const setup=await ensurePreset(session.page,host,CALIPER_PRESET,'caliper-micrometer');
    const beforeInfo=await canvasInfo(session.page,host),before=beforeInfo.data;
    must(Number(before.N)===50&&Number(before.targetV)===23.46&&Number(before.targetM)===5.73,
      'Cancellation scenario must start from exact authored precision stock',{N:before.N,targetV:before.targetV,targetM:before.targetM});
    const start=pagePoint(beforeInfo,before.caliperHandle);
    const startHit=await hitAt(session.page,host,start);
    must(startHit.targetCanvas&&startHit.insideCanvas,'Initial direct handle contact must hit actual X02 canvas',{start,startHit});
    const baseSig=precisionSignature(before);
    const cdpId=71;
    await resetTrace(session.page);
    await dispatchTouch(session.cdp,'touchStart',[{id:cdpId,...start}]);
    const firstDownIndex=0;
    const down=await waitDown(session.page,host,firstDownIndex,'canvas');
    const captureRow=await session.page.waitForFunction(({id,pointerId})=>{
      const c=document.querySelector('[data-testid="'+id+'"]');
      return c?.hasPointerCapture?.(pointerId)&&(window.__x02CancelPoeTrace||[]).some(e=>
        e.type==='gotpointercapture'&&e.isTrusted&&e.pointerType==='touch'&&e.pointerId===pointerId&&e.targetCanvas&&e.captured);
    },{id:canvasId(host),pointerId:down.pointerId},{timeout:4000}).then(()=>true);
    must(down.isTrusted&&Number.isInteger(down.pointerId)&&captureRow,
      'Pointer ID must be derived from the genuine captured DOM event, independent from CDP contact ID',{down,cdpId});
    const captured=await canvasInfo(session.page,host);
    deep(precisionSignature(captured.data),baseSig,'Pointerdown/capture has not changed any instrument value/readout/camera');
    const perpendicular={x:start.x,y:start.y+2};
    const perpHit=await hitAt(session.page,host,perpendicular);
    must(perpHit.insideCanvas,'Perpendicular no-edit path remains within the real canvas',{perpendicular,perpHit});
    const traceBeforePerp=(await trace(session.page)).length;
    await dispatchTouch(session.cdp,'touchMove',[{id:cdpId,...perpendicular}]);
    await waitPointerEvent(session.page,'pointermove',down.pointerId,traceBeforePerp);
    const afterPerp=await canvasInfo(session.page,host);
    deep(precisionSignature(afterPerp.data),baseSig,'Perpendicular y-only contact movement does not change vernier x/length/readout or camera');
    const beforeCancelIndex=(await trace(session.page)).length;
    await dispatchTouch(session.cdp,'touchCancel',[]);
    await waitPointerEvent(session.page,'pointercancel',down.pointerId,beforeCancelIndex);
    await session.page.waitForTimeout(80);
    await waitCapture(session.page,host,down.pointerId,false);
    const cancelledEvents=(await trace(session.page)).slice(beforeCancelIndex);
    must(cancelledEvents.some(e=>e.type==='pointercancel'&&e.isTrusted&&e.pointerId===down.pointerId&&e.targetCanvas),
      'Actual trusted pointercancel must target the captured canvas handle gesture',{down,cancelledEvents});
    const afterCancel=await canvasInfo(session.page,host);
    deep(precisionSignature(afterCancel.data),baseSig,'Cancellation preserves observed committed state; no rollback is required because x never moved');
    const stalePoint={x:Math.min(Math.round(afterCancel.rect.x+afterCancel.rect.width-2),start.x+36),y:perpendicular.y};
    const staleStartIndex=(await trace(session.page)).length;
    let staleDispatch={accepted:false,error:null};
    try{await dispatchTouch(session.cdp,'touchMove',[{id:cdpId,...stalePoint}]);staleDispatch.accepted=true;}
    catch(error){staleDispatch.error=String(error?.message||error);}
    await session.page.waitForTimeout(100);
    const staleEvents=(await trace(session.page)).slice(staleStartIndex);
    const afterStale=await canvasInfo(session.page,host);
    deep(precisionSignature(afterStale.data),baseSig,'Post-cancel stale contact movement cannot keep editing or pan the model');
    must(!(await session.page.getByTestId(canvasId(host)).evaluate((c,id)=>c.hasPointerCapture(id),down.pointerId)),
      'Cancelled DOM pointer ID remains uncaptured after subsequent contact movement',{pointerId:down.pointerId,staleDispatch});
    const resumedStartIndex=(await trace(session.page)).length;
    await dispatchTouch(session.cdp,'touchStart',[{id:cdpId,...start}]);
    const resumedDown=await waitDown(session.page,host,resumedStartIndex,'canvas');
    await waitCapture(session.page,host,resumedDown.pointerId,true);
    const resumedCapture=(await trace(session.page)).slice(resumedStartIndex).find(e=>
      e.type==='gotpointercapture'&&e.isTrusted&&e.pointerType==='touch'&&e.pointerId===resumedDown.pointerId&&e.targetCanvas&&e.captured);
    must(resumedDown.isTrusted&&resumedCapture,'Fresh post-cancel contact can genuinely recapture the same intended precision handle',{resumedDown,resumedCapture});
    const resumeMoveIndex=(await trace(session.page)).length;
    await dispatchTouch(session.cdp,'touchMove',[{id:cdpId,...perpendicular}]);
    await waitPointerEvent(session.page,'pointermove',resumedDown.pointerId,resumeMoveIndex);
    const resumedMove=(await canvasInfo(session.page,host)).data;
    deep(precisionSignature(resumedMove),baseSig,'Fresh post-cancel perpendicular movement has no lingering parameter or camera mutation');
    const endIndex=(await trace(session.page)).length;
    await dispatchTouch(session.cdp,'touchEnd',[]);
    await waitPointerEvent(session.page,'pointerup',resumedDown.pointerId,endIndex);
    await waitCapture(session.page,host,resumedDown.pointerId,false);
    const final=(await canvasInfo(session.page,host)).data;
    deep(precisionSignature(final),baseSig,'Fresh post-cancel harmless gesture ends with exact baseline state');
    must(session.errors.page.length===0&&session.errors.console.length===0&&session.errors.external.length===0,
      'Cancellation gate must have no page/console/external-request errors',session.errors);
    row.setup=setup;row.startHit=startHit;row.domPointerId=down.pointerId;row.cdpTouchId=cdpId;
    row.capture=(await trace(session.page)).find(e=>e.type==='gotpointercapture'&&e.pointerId===down.pointerId&&e.isTrusted);
    row.perpendicular={point:perpendicular,hit:perpHit,signaturePreserved:true};
    row.cancelEvents=cancelledEvents;row.captureReleased=true;row.stateAfterCancel=precisionSignature(afterCancel.data);
    row.staleMovement={point:stalePoint,dispatch:staleDispatch,events:staleEvents,stateUnchanged:true};
    row.resumedGesture={down:resumedDown,capture:resumedCapture,move:(await trace(session.page)).slice(resumeMoveIndex),
      pointerup:(await trace(session.page)).slice(endIndex),stateUnchanged:true};
    row.final=precisionSignature(final);row.screenshot=await screenshot(session.page,host,'cancel');
    row.status='PASS_SCOPED';
  }catch(error){
    row.status='HOLD';row.error=String(error?.stack||error);
    try{row.trace=await trace(session.page);}catch{}
    try{row.after=(await canvasInfo(session.page,host)).data;}catch{}
    try{row.screenshot=await screenshot(session.page,host,'cancel-HOLD');}catch{}
  }finally{
    if(session){await session.cdp.detach().catch(()=>{});await session.context.close();}
  }
  report.rows.push(row);
  return row;
}
async function visiblePoeButtons(page){
  return page.evaluate(()=>[...document.querySelectorAll('button')].map(b=>{
    const r=b.getBoundingClientRect(),s=getComputedStyle(b);
    return {testId:b.getAttribute('data-testid'),text:(b.innerText||'').trim(),
      aria:b.getAttribute('aria-label'),rect:{x:r.x,y:r.y,width:r.width,height:r.height},
      visible:s.display!=='none'&&s.visibility!=='hidden'&&Number(s.opacity)!==0&&r.width>0&&r.height>0};
  }).filter(b=>b.visible&&/POE\s*遮罩/i.test((b.aria||'')+' '+b.text)));
}
async function findPoeSurface(page){
  return page.evaluate(()=>{
    const direct=document.querySelector('[data-testid="poe-mask-overlay"],[data-testid="sf-poe-mask-overlay"]');
    let el=direct;
    if(!el){
      const nodes=[...document.querySelectorAll('div')].filter(n=>(n.innerText||'').includes('POE 课堂预测遮罩已启用'));
      el=nodes.sort((a,b)=>{
        const ar=a.getBoundingClientRect(),br=b.getBoundingClientRect();return br.width*br.height-ar.width*ar.height;
      })[0]||null;
    }
    if(!el)return null;
    const r=el.getBoundingClientRect(),s=getComputedStyle(el);
    if(s.display==='none'||s.visibility==='hidden'||Number(s.opacity)===0||r.width<=0||r.height<=0)return null;
    return {testId:el.getAttribute('data-testid'),rect:{x:r.x,y:r.y,width:r.width,height:r.height},
      text:(el.innerText||'').slice(0,400),position:s.position};
  });
}
async function enableRealPoe(page,host,required){
  const existing=await findPoeSurface(page);
  if(existing)throw new Error('Fresh X02 context unexpectedly begins POE-masked; refusing to toggle based on hidden state');
  const buttons=await visiblePoeButtons(page);
  let btn=null;
  if(host==='web'){
    const exact=buttons.filter(b=>b.testId==='btn-poe-mask');
    must(exact.length===1,'Web must expose exactly one genuine btn-poe-mask',{buttons});
    btn=page.getByTestId('btn-poe-mask');
  }else{
    if(buttons.length===0){
      if(required)throw new Error('Required standalone POE runtime gate has no actual visible POE button');
      return {available:false,buttons};
    }
    must(buttons.length===1,'Standalone must expose one unambiguous visible POE button',{buttons});
    btn=buttons[0].testId?page.getByTestId(buttons[0].testId):page.getByRole('button',{name:buttons[0].aria||buttons[0].text,exact:true});
  }
  await btn.waitFor({state:'visible'});
  const before=await btn.innerText().catch(()=>null);
  await btn.click();
  await page.waitForFunction(()=>{
    const e=document.querySelector('[data-testid="poe-mask-overlay"],[data-testid="sf-poe-mask-overlay"]')
      ||[...document.querySelectorAll('div')].find(n=>(n.innerText||'').includes('POE 课堂预测遮罩已启用'));
    if(!e)return false;const r=e.getBoundingClientRect(),s=getComputedStyle(e);
    return s.display!=='none'&&s.visibility!=='hidden'&&Number(s.opacity)!==0&&r.width>0&&r.height>0;
  },null,{timeout:6000});
  return {available:true,button:{testId:buttons.find(b=>b.testId==='btn-poe-mask')?.testId||buttons[0].testId||null,text:before},surface:await findPoeSurface(page)};
}
async function trustedTap(page,cdp,host,point,label,expectPoe){
  const hit=await hitAt(page,host,point);
  must(hit.insideCanvas,label+' point must lie over actual X02 canvas',{point,hit});
  if(expectPoe)must(hit.insidePoe&&!hit.insideRevealButton,label+' must hit active POE barrier, not its reveal control',{point,hit});
  await resetTrace(page);
  const start=0,id=71;
  await dispatchTouch(cdp,'touchStart',[{id,...point}]);
  const down=await waitDown(page,host,start,expectPoe?'poe':'any');
  const capture=await page.getByTestId(canvasId(host)).evaluate((c,pid)=>c.hasPointerCapture(pid),down.pointerId);
  await dispatchTouch(cdp,'touchEnd',[]);
  await waitPointerEvent(page,'pointerup',down.pointerId,0);
  await page.waitForTimeout(40);
  const events=await trace(page);
  must(down.isTrusted&&down.pointerType==='touch','POE barrier control must be driven by a genuine trusted touchdown',{down});
  if(expectPoe)must(down.targetPoe&&!capture,'POE touch is intercepted by the active mask without canvas pointer capture',{down,capture,events});
  return {hit,down,up:events.find(e=>e.type==='pointerup'&&e.pointerId===down.pointerId),canvasCaptured:capture,events};
}
async function selectPoePoint(page,host,info,candidates,avoidButtons=true,avoidPoints=[]){
  for(const p of candidates){
    const q=pagePoint(info,p),hit=await hitAt(page,host,q);
    if(!hit.insidePoe||!hit.insideCanvas|| (avoidButtons&&hit.insideRevealButton))continue;
    if(avoidPoints.some(a=>Math.hypot(a.x-q.x,a.y-q.y)<40))continue;
    return {point:q,hit};
  }
  return null;
}
async function poeSourceGate(host){
  const row={host,kind:'poe-source-noop',preset:EMF_PRESET,viewport:POE_VIEWPORT,status:'HOLD'};
  if(host==='offline'&&!fs.existsSync(emfHtml)){
    row.status='NOT_AVAILABLE';row.reason='No existing exact offline E/r fixture was present; no build/export was generated.';
    report.rows.push(row);return row;
  }
  let session=null;
  try{
    session=await openHost(host,POE_VIEWPORT,host==='offline'?emfHtml:null);
    const setup=await ensurePreset(session.page,host,EMF_PRESET,'emf-inner-outer');
    const before=(await canvasInfo(session.page,host)).data,base=sourceSignature(before);
    must(Number(before.E)===3&&Number(before.r)===1.5&&Number(before.rA)===.4&&Number(before.rV)===150,
      'POE source scenario must begin at exact authored E/r stock',{E:before.E,r:before.r,rA:before.rA,rV:before.rV});
    const group=session.page.getByTestId('direct-scalar-emf-source-parameters');
    await group.waitFor({state:'visible'});
    const groupBox=await group.boundingBox();
    must(groupBox&&groupBox.width>0&&groupBox.height>0,'Actual source-local direct control must be visible before the POE mask',{groupBox});
    const poe=await enableRealPoe(session.page,host,host==='web');
    if(!poe.available){
      row.status='NOT_EXPOSED';row.reason='This file-origin build has no actual visible POE toggle; no Web behavior is inferred.';
      row.buttons=poe.buttons;report.rows.push(row);return row;
    }
    const afterMask=(await canvasInfo(session.page,host)).data;
    deep(sourceSignature(afterMask),base,'Activating POE changes no source inputs or derived physical fit');
    const groupCount=await group.count(),groupVisible=groupCount===1&&await group.isVisible().catch(()=>false);
    must(!groupVisible,'The actual source local editor disappears when the real POE overlay activates',{groupCount,groupVisible});
    const inpCount=await session.page.getByTestId('direct-scalar-value-emfVolts').count();
    must(inpCount===0,'No source E direct scalar input is exposed while POE is masked',{inpCount});
    const candidates=[];
    for(const fx of [.16,.3,.5,.7,.84])for(const fy of [.25,.5,.75]){
      candidates.push({x:groupBox.x+groupBox.width*fx,y:groupBox.y+groupBox.height*fy});
    }
        const safe=[];
    for(const p of candidates){
      const hit=await hitAt(session.page,host,p);
      if(hit.insideCanvas&&hit.insidePoe&&!hit.insideRevealButton){safe.push({point:p,hit});break;}
    }
    must(safe.length===1,'Former actual source-control location is covered by the POE barrier, away from reveal UI',{groupBox,candidates,surface:poe.surface});
    const tap=await trustedTap(session.page,session.cdp,host,safe[0].point,'Former source editor location',true);
    const after=(await canvasInfo(session.page,host)).data;
    deep(sourceSignature(after),base,'Trusted touch on the former source editor cannot edit E/r while POE is masked');
    must(session.errors.page.length===0&&session.errors.console.length===0&&session.errors.external.length===0,
      'Source POE gate must have no page/console/external-request errors',session.errors);
    row.setup=setup;row.groupBeforeMask={testId:'direct-scalar-emf-source-parameters',box:groupBox};
    row.mask=poe;row.groupSuppressed={count:groupCount,visible:groupVisible,sourceInputCount:inpCount};
    row.formerSourcePoint={...safe[0],tap};row.after=sourceSignature(after);
    row.status='PASS_SCOPED';
  }catch(error){
    row.status='HOLD';row.error=String(error?.stack||error);
    try{row.trace=await trace(session.page);}catch{}
    try{row.screenshot=await screenshot(session.page,host,'poe-source-HOLD');}catch{}
  }finally{if(session){await session.cdp.detach().catch(()=>{});await session.context.close();}}
  report.rows.push(row);return row;
}
async function poeInstrumentCameraGate(host){
  const row={host,kind:'poe-handle-camera-noop',preset:CALIPER_PRESET,viewport:POE_VIEWPORT,status:'HOLD'};
  let session=null;
  try{
    session=await openHost(host,POE_VIEWPORT,caliperHtml);
    const setup=await ensurePreset(session.page,host,CALIPER_PRESET,'caliper-micrometer');
    const info=await canvasInfo(session.page,host),before=precisionSignature(info.data);
    must(Number(info.data.N)===50&&Number(info.data.targetV)===23.46&&Number(info.data.targetM)===5.73,
      'POE precision mode must begin with exact authored stock',{data:info.data});
    const poe=await enableRealPoe(session.page,host,host==='web');
    if(!poe.available){
      row.status='NOT_EXPOSED';row.reason='This file-origin build has no actual visible POE toggle; no Web behavior is inferred.';
      row.buttons=poe.buttons;report.rows.push(row);return row;
    }
    deep(precisionSignature((await canvasInfo(session.page,host)).data),before,'Activating POE preserves exact precision state');
    const handles=['caliperHandle','microHandle'];
    const handleCandidates=[];
    for(const name of handles){
      const p=info.data[name];
      must(p&&Number.isFinite(Number(p.x))&&Number.isFinite(Number(p.y)),'X02 must publish actual precision handle for POE negative control',{name,p});
      handleCandidates.push({name,point:pagePoint(info,p)});
    }
    let handleChoice=null;
    for(const c of handleCandidates){
      const hit=await hitAt(session.page,host,c.point);
      if(hit.insideCanvas&&hit.insidePoe&&!hit.insideRevealButton){handleChoice={...c,hit};break;}
    }
    must(handleChoice,'At least one true precision handle point is covered by active POE away from reveal action',{surface:poe.surface,handleCandidates});
    const handleTap=await trustedTap(session.page,session.cdp,host,handleChoice.point,'Actual '+handleChoice.name+' while POE masked',true);
    const afterHandle=(await canvasInfo(session.page,host)).data;
    deep(precisionSignature(afterHandle),before,'Touch on actual precision handle is a no-op under POE');
    const blankCandidates=[];
    for(const fx of [.05,.1,.9,.95])for(const fy of [.06,.12,.85,.92]){
      blankCandidates.push({x:fx,y:fy});
    }
    const blank=await selectPoePoint(session.page,host,info,blankCandidates,true,[handleChoice.point]);
    must(blank,'Find actual canvas background hit by active POE, outside reveal button and precision handles',{surface:poe.surface,canvas:info.rect});
    const movePoint={x:Math.min(Math.round(info.rect.x+info.rect.width-3),blank.point.x+38),
      y:Math.min(Math.round(info.rect.y+info.rect.height-3),blank.point.y+18)};
    const endHit=await hitAt(session.page,host,movePoint);
    must(endHit.insidePoe&&endHit.insideCanvas&&!endHit.insideRevealButton,'POE camera gesture endpoint must remain on the masked blank canvas',{movePoint,endHit});
    await resetTrace(session.page);
    await session.page.mouse.move(blank.point.x,blank.point.y);
    await session.page.mouse.down();
    await session.page.mouse.move(movePoint.x,movePoint.y,{steps:4});
    await session.page.mouse.up();
    await session.page.waitForTimeout(50);
    const panEvents=await trace(session.page);
    const cameraPointerEvents=panEvents.filter(e=>['pointerdown','pointermove','pointerup'].includes(e.type));
    const cameraDown=cameraPointerEvents.find(e=>e.type==='pointerdown'&&e.isTrusted&&e.pointerType==='mouse'&&e.targetPoe);
    must(cameraDown&&!cameraDown.captured,'Masked background pan starts as a genuine mouse pointer on the POE barrier without canvas capture',{cameraDown,blank,panEvents});
    must(cameraPointerEvents.some(e=>e.type==='pointermove'&&e.isTrusted&&e.pointerType==='mouse'&&e.targetPoe)
      &&cameraPointerEvents.some(e=>e.type==='pointerup'&&e.isTrusted&&e.pointerType==='mouse'&&e.targetPoe),
      'Masked camera pan includes genuine move and release events that remain on POE',{cameraPointerEvents});
    must(cameraPointerEvents.every(e=>e.isTrusted&&e.targetPoe&&!e.targetCanvas),
      'Every masked camera pan event is intercepted by the active POE overlay',{cameraPointerEvents});
    const beforeWheel=(await canvasInfo(session.page,host)).data;
    deep(precisionSignature(beforeWheel),before,'POE background mouse-pan has no camera or measurement effect');
    const wheelPoint=blank.point;
    await resetTrace(session.page);
    await session.page.mouse.move(wheelPoint.x,wheelPoint.y);
    await session.page.mouse.wheel(0,-160);
    await session.page.waitForTimeout(100);
    const wheelEvents=await trace(session.page);
    const wheel=wheelEvents.find(e=>e.type==='wheel'&&e.isTrusted&&e.targetPoe);
    must(wheel,'Camera wheel event is trusted and actually targets the active POE barrier',{wheelEvents,wheelPoint});
    const afterWheel=(await canvasInfo(session.page,host)).data;
    deep(precisionSignature(afterWheel),before,'POE wheel zoom is a no-op for camera and instrument state');
    must(session.errors.page.length===0&&session.errors.console.length===0&&session.errors.external.length===0,
      'Handle/camera POE gate must have no page/console/external-request errors',session.errors);
    row.setup=setup;row.mask=poe;row.handleContact={choice:handleChoice,tap:handleTap,signaturePreserved:true};
    row.backgroundCamera={start:blank,end:movePoint,down:cameraDown,events:cameraPointerEvents,
      wheelPoint,wheel,signaturePreserved:true};row.final=precisionSignature(afterWheel);
    row.screenshot=await screenshot(session.page,host,'poe-handle-camera');
    row.status='PASS_SCOPED';
  }catch(error){
    row.status='HOLD';row.error=String(error?.stack||error);
    try{row.trace=await trace(session.page);}catch{}
    try{row.screenshot=await screenshot(session.page,host,'poe-handle-camera-HOLD');}catch{}
  }finally{if(session){await session.cdp.detach().catch(()=>{});await session.context.close();}}
  report.rows.push(row);return row;
}
async function screenshot(page,host,label){
  const file=path.join(outRoot,host+'-'+label+'.png');
  const bytes=await page.screenshot({path:file,fullPage:true});
  const record={host,label,file,bytes:bytes.length,sha256:sha(bytes)};
  report.screenshots.push(record);return record;
}
async function main(){
  for(const host of hosts){
    if(host==='offline'){
      if(fs.existsSync(caliperHtml)){
        const b=fs.readFileSync(caliperHtml);report.fixtures.caliperHtml={path:caliperHtml,bytes:b.length,sha256:sha(b)};
      }else{
        report.rows.push({host,kind:'trusted-handle-cancel',status:'HOLD',reason:'Missing exact existing file-origin caliper fixture; no export/build is performed.',path:caliperHtml});
        continue;
      }
    }
    const cancel=await cancellationGate(host);
    if(host==='web'){
      await poeSourceGate(host);
      await poeInstrumentCameraGate(host);
    }else{
      if(fs.existsSync(emfHtml))await poeSourceGate(host);
      else report.rows.push({host,kind:'poe-source-noop',preset:EMF_PRESET,status:'NOT_AVAILABLE',reason:'No existing exact file-origin E/r fixture; source POE behavior is not inferred from Web.'});
      await poeInstrumentCameraGate(host);
    }
    report.hosts[host]={cancellation:cancel.status,poeSource:report.rows.find(x=>x.host===host&&x.kind==='poe-source-noop')?.status||'NOT_RUN',
      poeHandleCamera:report.rows.find(x=>x.host===host&&x.kind==='poe-handle-camera-noop')?.status||'NOT_RUN'};
  }
  const cancelRows=report.rows.filter(x=>x.kind==='trusted-handle-cancel');
  const webPoeRows=report.rows.filter(x=>x.host==='web'&&x.kind.startsWith('poe-'));
  const holds=report.rows.some(x=>x.status==='HOLD');
  const cancellationsPass=cancelRows.length===hosts.length&&cancelRows.every(x=>x.status==='PASS_SCOPED');
  const webPoePass=hosts.includes('web')?webPoeRows.length===2&&webPoeRows.every(x=>x.status==='PASS_SCOPED'):true;
  const unavailable=report.rows.some(x=>x.status==='NOT_AVAILABLE'||x.status==='NOT_EXPOSED');
  const anyPoePass=report.rows.some(x=>x.kind.startsWith('poe-')&&x.status==='PASS_SCOPED');
  if(cancellationsPass&&webPoePass&&!holds){
    report.status=unavailable?(anyPoePass?'PASS_SCOPED_CANCEL_AND_AVAILABLE_POE_FILE_GAP_RECORDED':'PASS_SCOPED_CANCEL_ONLY_POE_NOT_EXPOSED')
      :(anyPoePass?'PASS_SCOPED_CANCEL_AND_POE':'PASS_SCOPED_CANCEL_ONLY');
  }else report.status='HOLD';
}
try{
  if(hosts.includes('offline')&&!fs.existsSync(caliperHtml))throw new Error('Missing exact existing offline caliper file fixture: '+caliperHtml);
  if(hosts.includes('offline')&&!fs.existsSync(emfHtml))report.fixtures.emfHtml={path:emfHtml,status:'NOT_AVAILABLE'};
  if(hosts.includes('web')&&!webOrigin){site=await startDistServer();webOrigin=site.origin;}
  else if(hosts.includes('web'))site={origin:webOrigin};
  report.source.webOrigin=hosts.includes('web')?webOrigin:null;
  browser=await launchBrowser();
  await main();
}catch(error){
  report.status='HOLD';report.fatal=String(error?.stack||error);process.exitCode=1;
}finally{
  report.completedAt=new Date().toISOString();
  fs.writeFileSync(path.join(outRoot,'report.json'),JSON.stringify(report,null,2));
  process.stdout.write(JSON.stringify({status:report.status,hosts:report.hosts,rows:report.rows.map(x=>({host:x.host,kind:x.kind,status:x.status,reason:x.reason,error:x.error})),
    fixtures:report.fixtures,screenshots:report.screenshots.map(x=>({host:x.host,label:x.label,sha256:x.sha256})),
    report:path.join(outRoot,'report.json')},null,2)+'\n');
  if(browser)await browser.close().catch(()=>{});
  if(site?.server)await new Promise(resolve=>site.server.close(resolve));
  if(report.status==='HOLD')process.exitCode=1;
}
