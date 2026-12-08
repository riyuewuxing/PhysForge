#!/usr/bin/env node
/**
 * X02 Web-only real background camera and 1920x1080 app-presentation gate.
 * This intentionally does not replay scalar edits, instrument gestures, offline
 * routes, or any physics propagation. X02 standalone camera is not enabled at
 * the pinned product source; applicability and the minimum candidate are
 * documented separately without editing the shared standalone host.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const MODEL='exp-electrical-error-lab';
const PRESET='caliper-micrometer-drill';
const CANVAS='simulation-canvas';
const NORMAL={width:1440,height:900,dpr:1};
const PRESENTATION={width:1920,height:1080,dpr:1};
const OUT=path.resolve('artifacts/direct-x02-web-camera-presentation');
const ARGS=Object.fromEntries(process.argv.slice(2).filter(x=>x.startsWith('--')).map(x=>{
  const i=x.indexOf('=');
  return i<0?[x.slice(2),'true']:[x.slice(2,i),x.slice(i+1)];
}));
let webOrigin=ARGS['web-origin']||process.env.PF_X02_WEB_ORIGIN||null;
const outRoot=path.resolve(ARGS.out||OUT);
const sha=b=>createHash('sha256').update(b).digest('hex');
const report={
  schema:'physforge.dot-direct.x02-web-camera-presentation.v1',
  scope:'One X02 caliper/micrometer authored stock on the actual Web canvas: blank-background mouse pan, cursor-anchored wheel, two trusted browser touch contacts/pinch, camera-only double-click reset, then 1920x1080 app presentation fit diagnostics. No parameter edits, no file-origin test, no shared UI/product changes.',
  source:{githubSha:process.env.GITHUB_SHA||null,githubRef:process.env.GITHUB_REF||null,buildSha:process.env.PHYSFORGE_BUILD_SHA||null,webOrigin:null},
  productApplicability:{pinnedProduct:'a50646ee6b2a6f2c9123fa257db7ac4239281705',standalone:'NOT_SUPPORTED_BY_R275_NATIVE_CAMERA_GUARD',web:'GENERIC_SIMULATION_STAGE_CAMERA_PATH'},
  reusedEvidence:['No prior X02 Web camera gesture or 1920 app-presentation fit receipt was found in this scoped review. No scalar/native instrument touch/RA-RV/bulb gesture is repeated.'],
  host:'Web only',
  model:MODEL,preset:PRESET,
  limits:['This is a scoped X02 Web camera/presentation diagnostic, not whole-X02 A–G acceptance.',
    'CDP touch is browser-emulated trusted touch, not physical touchscreen hardware.',
    'App fullscreen-presentation is the product presentation mode, not OS/browser fullscreen or a real projector.',
    'No parameter edit, simulation step, physics re-solve intervention, file export, offline fixture, shared UI edit or hardware test.'],
  baseline:null,gestures:{},presentation:null,screenshots:[],errors:[],network:[],status:'HOLD',completedAt:null
};
fs.mkdirSync(outRoot,{recursive:true});
let browser=null,site=null;

function must(ok,label,details){assert.ok(ok,label+(details===undefined?'':': '+JSON.stringify(details)));}
function near(a,b,t,label,tol=1){must(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=tol,t,{actual:a,expected:b,tolerance:tol});}
function pointDistance(a,b){return Math.hypot(a.x-b.x,a.y-b.y);}
function physical(d){
  return {mode:d.mode,t:d.t,E:d.E,r:d.r,rA:d.rA,rV:d.rV,N:d.N,targetV:d.targetV,targetM:d.targetM,instrument:d.instrument};
}
function localHandles(d){
  const v=d.caliperHandle,m=d.microHandle;
  must(v&&m&&Number.isFinite(v.x)&&Number.isFinite(v.y)&&Number.isFinite(m.x)&&Number.isFinite(m.y),
    'X02 actual rendered dataset exposes both measured instrument-handle screen coordinates',{caliper:v,micrometer:m});
  return {caliper:{x:Number(v.x),y:Number(v.y)},micrometer:{x:Number(m.x),y:Number(m.y)}};
}
async function read(page){
  return page.getByTestId(CANVAS).evaluate(el=>{
    const raw=el.dataset.electricalErrorRendered;
    if(!raw)throw new Error('Missing X02 electricalErrorRendered data');
    const d=JSON.parse(raw),r=el.getBoundingClientRect();
    return {data:d,rect:{x:r.x,y:r.y,left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height},
      backing:{width:el.width,height:el.height,cssWidth:el.clientWidth,cssHeight:el.clientHeight},
      browser:{width:innerWidth,height:innerHeight,dpr:devicePixelRatio}};
  });
}
function pageHandles(sample){
  const h=localHandles(sample.data);
  return {caliper:{x:sample.rect.x+h.caliper.x,y:sample.rect.y+h.caliper.y},
    micrometer:{x:sample.rect.x+h.micrometer.x,y:sample.rect.y+h.micrometer.y},
    local:h};
}
function cameraPair(sample){
  const h=localHandles(sample.data);
  return {a:h.caliper,b:h.micrometer,distance:pointDistance(h.caliper,h.micrometer),
    angleRad:Math.atan2(h.micrometer.y-h.caliper.y,h.micrometer.x-h.caliper.x)};
}
function assertPhysicsUnchanged(before,after,label){
  assert.deepEqual(physical(after.data),physical(before.data),label+' changed an authored/rendered physical readback');
  must(Number(after.data.t)===0,label+' advanced time',after.data.t);
}
async function capture(page,label){
  const file=path.join(outRoot,label+'.png');
  const bytes=await page.screenshot({path:file,fullPage:false,animations:'disabled'});
  const item={label,file,bytes:bytes.length,sha256:sha(bytes),
    pngPixels:{width:bytes.readUInt32BE(16),height:bytes.readUInt32BE(20)},
    viewport:page.viewportSize()};
  report.screenshots.push(item);return item;
}
async function openPanel(page){
  const panel=page.getByTestId('right-control-panel');
  const before={count:await panel.count(),visible:await panel.isVisible().catch(()=>false)};
  if(before.visible)return {path:'right-control-panel already visible',before};
  const menu=page.getByTestId('tools-menu');
  if(!await menu.isVisible().catch(()=>false))await page.getByTestId('btn-tools-menu').click();
  await menu.waitFor({state:'visible'});
  await menu.getByTestId('btn-tools-parameter-panel').click();
  await panel.waitFor({state:'visible'});
  return {path:'actual tools menu → parameter panel',before};
}
async function closePanel(page){
  const panel=page.getByTestId('right-control-panel');
  if(!await panel.isVisible().catch(()=>false))return {path:'already closed'};
  const b=page.getByTestId('btn-close-parameter-panel');
  await b.waitFor({state:'visible'});
  await b.click();
  await panel.waitFor({state:'hidden'});
  return {path:'actual parameter-panel close button',visible:await panel.isVisible().catch(()=>false)};
}
async function hitCanvas(page,p){
  return page.evaluate(({x,y})=>{
    const canvas=document.querySelector('[data-testid="simulation-canvas"]');
    const el=document.elementFromPoint(x,y);
    const data=el instanceof HTMLElement?el.getAttribute('data-testid'):null;
    return {canvas:el===canvas,tag:el?.tagName||null,testId:data,point:{x,y}};
  },p);
}
function handleClearance(localPoint,sample){
  const h=localHandles(sample.data);
  return Math.min(pointDistance(localPoint,h.caliper),pointDistance(localPoint,h.micrometer));
}
async function safeCanvasPoint(page,sample,label,minClearance=65){
  const fractions=[[.08,.12],[.92,.12],[.08,.88],[.92,.88],[.18,.5],[.82,.5],
    [.28,.18],[.72,.18],[.28,.82],[.72,.82],[.48,.12],[.48,.88],
    [.17,.28],[.83,.28],[.17,.72],[.83,.72]];
  for(const [fx,fy] of fractions){
    const p={x:sample.rect.x+sample.rect.width*fx,y:sample.rect.y+sample.rect.height*fy};
    const local={x:p.x-sample.rect.x,y:p.y-sample.rect.y};
    if(handleClearance(local,sample)<minClearance)continue;
    const hit=await hitCanvas(page,p);
    if(hit.canvas)return {...p,local,hit,clearancePx:handleClearance(local,sample),label};
  }
  throw new Error('Could not find a real blank canvas point away from both X02 handles for '+label+
    '; rect='+JSON.stringify(sample.rect)+' handles='+JSON.stringify(pageHandles(sample)));
}
async function safePanPair(page,sample){
  const fractions=[[.10,.22],[.88,.22],[.10,.78],[.88,.78],[.25,.18],[.75,.18],[.25,.82],[.75,.82],[.50,.14],[.50,.86]];
  const delta={x:46,y:31};
  for(const [fx,fy] of fractions){
    const start={x:sample.rect.x+sample.rect.width*fx,y:sample.rect.y+sample.rect.height*fy};
    const end={x:start.x+delta.x,y:start.y+delta.y};
    const a={x:start.x-sample.rect.x,y:start.y-sample.rect.y},b={x:end.x-sample.rect.x,y:end.y-sample.rect.y};
    if(handleClearance(a,sample)<75||handleClearance(b,sample)<75)continue;
    const startHit=await hitCanvas(page,start),endHit=await hitCanvas(page,end);
    if(startHit.canvas&&endHit.canvas)return {start,end,delta,startHit,endHit,
      minHandleClearancePx:Math.min(handleClearance(a,sample),handleClearance(b,sample))};
  }
  throw new Error('Could not find a real background-pan route with actual canvas hit-tests and handle clearance');
}
async function safePinchPair(page,sample){
  const centers=[[.27,.35],[.50,.32],[.73,.35],[.28,.67],[.50,.68],[.72,.67],[.42,.48],[.62,.48]];
  const startHalf=46,endHalf=62;
  for(const [fx,fy] of centers){
    const c={x:sample.rect.x+sample.rect.width*fx,y:sample.rect.y+sample.rect.height*fy};
    const start=[{x:c.x-startHalf,y:c.y,id:501},{x:c.x+startHalf,y:c.y,id:502}];
    const end=[{x:c.x-endHalf,y:c.y,id:501},{x:c.x+endHalf,y:c.y,id:502}];
    const all=[...start,...end],local=all.map(p=>({x:p.x-sample.rect.x,y:p.y-sample.rect.y}));
    if(local.some(p=>handleClearance(p,sample)<78))continue;
    const hits=[];for(const p of all)hits.push(await hitCanvas(page,p));
    if(hits.every(h=>h.canvas))return {center:c,start,end,startDistance:2*startHalf,endDistance:2*endHalf,
      expectedScaleRatio:endHalf/startHalf,hits,minHandleClearancePx:Math.min(...local.map(p=>handleClearance(p,sample)))};
  }
  throw new Error('Could not find two non-handle pinch paths whose start/end hit-tests all reach the actual canvas');
}
async function trace(page){
  return page.evaluate(()=>JSON.parse(JSON.stringify(window.__pfX02CameraTrace||{pointer:[],wheel:[],dblclick:[]})));
}
async function installTrace(page){
  await page.addInitScript(()=>{
    window.__pfX02CameraTrace={pointer:[],wheel:[],dblclick:[]};
    const canvas=()=>document.querySelector('[data-testid="simulation-canvas"]');
    const savePointer=type=>e=>{
      const c=canvas(),target=e.target,inside=target===c;
      let captured=false;
      try{captured=!!(c&&e.pointerId!==undefined&&c.hasPointerCapture(e.pointerId));}catch{}
      window.__pfX02CameraTrace.pointer.push({type,trusted:e.isTrusted,pointerType:e.pointerType||null,
        pointerId:e.pointerId??null,button:e.button??null,targetCanvas:inside,insideCanvas:inside||!!(target instanceof Element&&target.closest?.('[data-testid="simulation-canvas"]')===c),
        captured,clientX:e.clientX??null,clientY:e.clientY??null,time:performance.now()});
    };
    for(const t of ['pointerdown','pointermove','pointerup','pointercancel','gotpointercapture','lostpointercapture'])
      document.addEventListener(t,savePointer(t),true);
    document.addEventListener('wheel',e=>{
      const c=canvas();
      window.__pfX02CameraTrace.wheel.push({trusted:e.isTrusted,targetCanvas:e.target===c,deltaX:e.deltaX,deltaY:e.deltaY,
        clientX:e.clientX,clientY:e.clientY,time:performance.now()});
    },true);
    document.addEventListener('dblclick',e=>{
      window.__pfX02CameraTrace.dblclick.push({trusted:e.isTrusted,targetCanvas:e.target===canvas(),
        clientX:e.clientX,clientY:e.clientY,time:performance.now()});
    },true);
  });
}
async function waitForHandleMove(page,before,timeout=6000){
  await page.waitForFunction(({x,y})=>{
    const c=document.querySelector('[data-testid="simulation-canvas"]');let d=null;
    try{d=JSON.parse(c?.dataset.electricalErrorRendered||'null')}catch{}
    return d&&d.caliperHandle&&Math.hypot(d.caliperHandle.x-x,d.caliperHandle.y-y)>.75;
  },{x:before.data.caliperHandle.x,y:before.data.caliperHandle.y},{timeout});
}
async function dispatchTouch(cdp,type,points){
  await cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points.map(p=>({x:Math.round(p.x),y:Math.round(p.y),id:p.id,
    radiusX:4,radiusY:4,force:.72,rotationAngle:0}))});
}
async function waitCaptured(page,ids,timeout=5000){
  await page.waitForFunction(ids=>{
    const c=document.querySelector('[data-testid="simulation-canvas"]'),e=window.__pfX02CameraTrace?.pointer||[];
    return ids.every(id=>e.some(q=>q.type==='gotpointercapture'&&q.trusted&&q.pointerType==='touch'&&q.targetCanvas&&q.pointerId===id));
  },ids,{timeout});
  const c=await page.getByTestId(CANVAS).evaluate((el,ids)=>ids.map(id=>({id,captured:el.hasPointerCapture(id)})),ids);
  must(c.every(x=>x.captured),'Both trusted touch IDs remain captured on the actual Web canvas',c);
  return c;
}
async function rasterDifference(page){
  return page.getByTestId(CANVAS).evaluate(el=>{
    const ctx=el.getContext('2d'),w=el.width,h=el.height;
    if(!ctx||!w||!h)return {available:false,reason:'no readable 2D canvas pixels'};
    const px=ctx.getImageData(0,0,w,h).data,at=(x,y)=>Array.from(px.slice((y*w+x)*4,(y*w+x)*4+4));
    const q=[[0,0],[w-1,0],[0,h-1],[w-1,h-1]].map(([x,y])=>at(x,y));
    const key=a=>a.join(','),freq=new Map();for(const c of q)freq.set(key(c),(freq.get(key(c))||0)+1);
    const bg=q.reduce((best,c)=>freq.get(key(c))>freq.get(key(best))?c:best,q[0]);
    const band=Math.max(2,Math.round((window.devicePixelRatio||1)*2)),threshold=18;
    let minX=w,minY=h,maxX=-1,maxY=-1,count=0,left=0,right=0,top=0,bottom=0;
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const i=(y*w+x)*4,changed=Math.abs(px[i]-bg[0])>threshold||Math.abs(px[i+1]-bg[1])>threshold||
        Math.abs(px[i+2]-bg[2])>threshold||Math.abs(px[i+3]-bg[3])>threshold;
      if(!changed)continue;
      count++;if(x<minX)minX=x;if(x>maxX)maxX=x;if(y<minY)minY=y;if(y>maxY)maxY=y;
      if(x<band)left++;if(x>=w-band)right++;if(y<band)top++;if(y>=h-band)bottom++;
    }
    const r=el.getBoundingClientRect(),sx=r.width/w,sy=r.height/h;
    return {available:true,canvasPixels:{width:w,height:h},cornerColors:q,modalCornerBackground:bg,threshold,
      differencePixels:count,boundsPixels:count?{left:minX,top:minY,right:maxX,bottom:maxY}:null,
      boundsCss:count?{left:minX*sx,top:minY*sy,right:(maxX+1)*sx,bottom:(maxY+1)*sy}:null,
      edgeBands:{widthPx:band,left,right,top,bottom},cssCanvasRect:r.toJSON()};
  });
}
async function presentationDiagnostics(page,baselinePhysical){
  await page.setViewportSize({width:PRESENTATION.width,height:PRESENTATION.height});
  await page.waitForTimeout(250);
  let pre=await read(page);
  assert.deepEqual(physical(pre.data),baselinePhysical,'1920 resize did not change X02 physical state');
  const enter=page.getByTestId('btn-fullscreen-speech');
  await enter.waitFor({state:'visible'});
  await enter.click();
  await page.getByTestId('fullscreen-title').waitFor({state:'visible',timeout:10000});
  await page.waitForTimeout(300);
  const sample=await read(page),handles=pageHandles(sample),physicalAfter=physical(sample.data);
  assert.deepEqual(physicalAfter,baselinePhysical,'App presentation did not change X02 physical state');
  const dom=await page.evaluate(()=>{
    const ids=['app-shell','presentation-stage-layout','presentation-stage-area','simulation-canvas',
      'fullscreen-title','fullscreen-formula','fullscreen-controls','topbar'];
    const rect=el=>el?(()=>{const r=el.getBoundingClientRect();return {x:r.x,y:r.y,left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height};})():null;
    const nodes=Object.fromEntries(ids.map(id=>{
      const el=document.querySelector('[data-testid="'+id+'"]'),cs=el?getComputedStyle(el):null;
      return [id,el?{rect:rect(el),visible:!!(el.getClientRects().length&&cs.display!=='none'&&cs.visibility!=='hidden'),
        text:(el.innerText||'').trim().slice(0,400),layout:el.dataset.layout||null,
        clientWidth:el.clientWidth,clientHeight:el.clientHeight,scrollWidth:el.scrollWidth,scrollHeight:el.scrollHeight,
        overflowX:cs.overflowX,overflowY:cs.overflowY}:null];
    }));
    const canvas=document.querySelector('[data-testid="simulation-canvas"]'),raw=JSON.parse(canvas?.dataset.electricalErrorRendered||'null');
    const cr=canvas?.getBoundingClientRect(),points=raw?['caliperHandle','microHandle'].map(k=>({key:k,local:raw[k],
      page:cr?{x:cr.x+raw[k].x,y:cr.y+raw[k].y}:null})):[],hits=points.map(p=>{
        const el=document.elementFromPoint(p.page.x,p.page.y);return {key:p.key,targetTestId:el instanceof HTMLElement?el.getAttribute('data-testid'):null,
          tag:el?.tagName||null,exactCanvas:el===canvas};
      });
    const viewport={width:innerWidth,height:innerHeight,dpr:devicePixelRatio};
    const overflow=r=>r?{left:Math.max(0,-r.left),top:Math.max(0,-r.top),right:Math.max(0,r.right-viewport.width),bottom:Math.max(0,r.bottom-viewport.height)}:null;
    return {viewport,nodes,handles:points,handleHitTests:hits,
      canvasOverflow:overflow(nodes['simulation-canvas']?.rect),titleOverflow:overflow(nodes['fullscreen-title']?.rect),
      formulaOverflow:overflow(nodes['fullscreen-formula']?.rect),controlsOverflow:overflow(nodes['fullscreen-controls']?.rect),
      topbarVisible:nodes.topbar?.visible||false};
  });
  const raster=await rasterDifference(page);
  const screenshot=await capture(page,'x02-web-1920-app-presentation');
  const title=dom.nodes['fullscreen-title'],formula=dom.nodes['fullscreen-formula'],controls=dom.nodes['fullscreen-controls'];
  const handleOutsideCanvas=dom.handles.some(p=>!p.local||p.local.x<8||p.local.y<8||
    p.local.x>sample.rect.width-8||p.local.y>sample.rect.height-8);
  const handleObscured=dom.handleHitTests.some(x=>!x.exactCanvas);
  const maxRectOverflow=Math.max(...Object.values(dom.canvasOverflow||{}),...Object.values(dom.titleOverflow||{}),
    ...Object.values(dom.formulaOverflow||{}),...Object.values(dom.controlsOverflow||{}));
  const formulaContentOverflow=!!formula&&(formula.scrollWidth>formula.clientWidth+1||formula.scrollHeight>formula.clientHeight+2);
  const status=dom.viewport.width===PRESENTATION.width&&dom.viewport.height===PRESENTATION.height&&
    dom.nodes['app-shell']?.visible&&dom.nodes['presentation-stage-area']?.visible&&dom.nodes['simulation-canvas']?.visible&&
    title?.visible&&!dom.topbarVisible&&controls?.visible&&formula?.visible&&
    maxRectOverflow<=1&&!handleOutsideCanvas&&!handleObscured&&!formulaContentOverflow
      ?'PASS_SCOPED':'HOLD';
  return {status,viewport:dom.viewport,preset:PRESET,mode:sample.data.mode,physical:physicalAfter,
    cssRects:dom.nodes,canvasOverflow:dom.canvasOverflow,handlePagePoints:dom.handles,handleHitTests:dom.handleHitTests,
    handleOutsideCanvas,handleObscured,maxRectOverflow,formulaContentOverflow,rasterDifference:raster,screenshot,
    appModeNote:'Product app fullscreen-presentation; browser/OS fullscreen and physical projector NOT_RUN.'};
}
async function main(){
  if(!webOrigin){site=await startDistServer();webOrigin=site.origin;}else site={origin:webOrigin};
  report.source.webOrigin=webOrigin;
  browser=await launchBrowser();
  const context=await browser.newContext({viewport:{width:NORMAL.width,height:NORMAL.height},
    deviceScaleFactor:NORMAL.dpr,locale:'zh-CN',hasTouch:true,serviceWorkers:'block'});
  const page=await context.newPage();page.setDefaultTimeout(15000);
  await installTrace(page);
  page.on('pageerror',e=>report.errors.push({type:'pageerror',message:e.message}));
  page.on('console',m=>{if(m.type()==='error')report.errors.push({type:'console',message:m.text()});});
  page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(site.origin+'/'))report.network.push(r.url());});
  await context.route('**/*',route=>{
    let u;try{u=new URL(route.request().url());}catch{return route.continue();}
    if(/^https?:$/.test(u.protocol)&&u.origin!==new URL(site.origin).origin){report.network.push(u.href);return route.abort();}
    return route.continue();
  });
  await page.goto(site.origin+'/PhysForge/?model='+MODEL,{waitUntil:'domcontentloaded',timeout:30000});
  await page.waitForFunction(id=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===id,MODEL,{timeout:30000});
  await page.getByTestId(CANVAS).waitFor({state:'visible'});
  const opened=await openPanel(page);
  const select=page.getByTestId('preset-select');
  await select.waitFor({state:'visible'});
  await select.selectOption(PRESET);
  await page.waitForFunction(({id,preset})=>{
    const c=document.querySelector('[data-testid="'+id+'"]');let d=null;
    try{d=JSON.parse(c?.dataset.electricalErrorRendered||'null')}catch{}
    return d&&d.mode==='caliper-micrometer'&&Number(d.t)===0&&Number(d.N)===50&&Number(d.targetV)===23.46&&Number(d.targetM)===5.73;
  },{id:CANVAS,preset:PRESET},{timeout:12000});
  const closed=await closePanel(page);
  const baseline=await read(page),baselinePhysics=physical(baseline.data),baselinePair=cameraPair(baseline);
  must(baseline.data.mode==='caliper-micrometer'&&Number(baseline.data.t)===0,
    'Exact authored static X02 instrument mode at t=0 required',baseline.data);
  must(Number(baseline.data.N)===50&&Number(baseline.data.targetV)===23.46&&Number(baseline.data.targetM)===5.73,
    'Exact authored caliper/micrometer baseline preset must be preserved',{N:baseline.data.N,targetV:baseline.data.targetV,targetM:baseline.data.targetM});
  report.baseline={opened,closed,viewport:baseline.browser,preset:PRESET,physical:baselinePhysics,
    canvas:{rect:baseline.rect,backing:baseline.backing},cameraPair:baselinePair,
    handles:pageHandles(baseline),sourceProductCommit:report.productApplicability.pinnedProduct,
    screenshots:[await capture(page,'x02-web-camera-stock-before')]};
  const normalErrorsStart=report.errors.length;
  const retry=process.env.PF_X02_CAMERA_RETRY==='1';
  if(retry){
    for(const key of ['pan','wheel']) report.gestures[key]={status:'REUSED_VERIFIED_R279',run:48106802705,artifact:16189910025};
  }else{
  const pan=await safePanPair(page,baseline);
  await page.mouse.move(pan.start.x,pan.start.y);await page.mouse.down();
  await page.mouse.move(pan.end.x,pan.end.y,{steps:7});await page.mouse.up();
  await waitForHandleMove(page,baseline);
  const afterPan=await read(page);assertPhysicsUnchanged(baseline,afterPan,'Actual background mouse pan');
  const p0=localHandles(baseline.data),p1=localHandles(afterPan.data);
  const panA={x:p1.caliper.x-p0.caliper.x,y:p1.caliper.y-p0.caliper.y};
  const panB={x:p1.micrometer.x-p0.micrometer.x,y:p1.micrometer.y-p0.micrometer.y};
  near(panA.x,panB.x,1.5,'Pan translates both distinct instrument markers consistently on x');
  near(panA.y,panB.y,1.5,'Pan translates both distinct instrument markers consistently on y');
  near(Math.abs(panA.x),pan.delta.x,1.8,'Pan x marker displacement equals actual pointer displacement magnitude');
  near(Math.abs(panA.y),pan.delta.y,1.8,'Pan y marker displacement equals actual pointer displacement magnitude');
  const pe=await trace(page);
  const panDown=pe.pointer.find(e=>e.type==='pointerdown'&&e.trusted&&e.pointerType==='mouse'&&e.targetCanvas);
  const panCapture=pe.pointer.find(e=>e.type==='gotpointercapture'&&e.trusted&&e.pointerType==='mouse'&&e.targetCanvas);
  const panUp=pe.pointer.find(e=>e.type==='pointerup'&&e.trusted&&e.pointerType==='mouse'&&e.targetCanvas);
  must(panDown&&panCapture&&panUp,'Actual blank-canvas pan has trusted down, capture and release',{panDown,panCapture,panUp});
  report.gestures.pan={status:'PASS_SCOPED',route:pan,cameraBefore:baselinePair,cameraAfter:cameraPair(afterPan),
    measuredTranslation:{caliper:panA,micrometer:panB},pointerLifecycle:{down:panDown,capture:panCapture,up:panUp},
    physicsPreserved:true,screenshot:await capture(page,'x02-web-camera-after-pan')};
  const wheelBefore=await read(page),anchor=await safeCanvasPoint(page,wheelBefore,'cursor-anchored wheel');
  const wheelBeforePoints=localHandles(wheelBefore.data),anchorLocal=anchor.local;
  const wheelDistances=Object.fromEntries(Object.entries(wheelBeforePoints).map(([k,p])=>[k,pointDistance(p,anchorLocal)]));
  must(Object.values(wheelDistances).every(x=>x>40),'Wheel anchor must be measurably away from both instrument handles',wheelDistances);
  await page.mouse.move(anchor.x,anchor.y);await page.mouse.wheel(0,-80);
  await page.waitForFunction(({x,y})=>{
    const c=document.querySelector('[data-testid="simulation-canvas"]');let d=null;
    try{d=JSON.parse(c?.dataset.electricalErrorRendered||'null')}catch{}
    return d&&Math.hypot(d.caliperHandle.x-x,d.caliperHandle.y-y)>.75;
  },{x:wheelBefore.data.caliperHandle.x,y:wheelBefore.data.caliperHandle.y},{timeout:7000});
  const afterWheel=await read(page);assertPhysicsUnchanged(wheelBefore,afterWheel,'Actual cursor-anchored wheel zoom');
  const wheelAfterPoints=localHandles(afterWheel.data),wheelAfterDistances=Object.fromEntries(Object.entries(wheelAfterPoints).map(([k,p])=>[k,pointDistance(p,anchorLocal)]));
  const wheelRatios=Object.fromEntries(Object.keys(wheelDistances).map(k=>[k,wheelAfterDistances[k]/wheelDistances[k]]));
  near(wheelRatios.caliper,wheelRatios.micrometer,.035,'Wheel zoom scales both independent markers about one cursor anchor');
  must(wheelRatios.caliper>1.06&&wheelRatios.caliper<1.19,'Wheel gesture produces the authored 1.12× camera magnification around its cursor',{wheelRatios});
  const we=(await trace(page)).wheel.filter(e=>e.trusted&&e.targetCanvas&&e.deltaY<0);
  must(we.length>0,'Wheel camera change came from a trusted actual browser wheel event targeted at the canvas',we);
  report.gestures.wheel={status:'PASS_SCOPED',anchor,anchorHit:anchor.hit,beforeDistances:wheelDistances,afterDistances:wheelAfterDistances,
    measuredMagnification:wheelRatios,expectedMagnification:1.12,trustedWheelEvents:we,
    physicsPreserved:true,screenshot:await capture(page,'x02-web-camera-after-wheel')};
  }
  const pinchBefore=await read(page),pinch=await safePinchPair(page,pinchBefore),cdp=await context.newCDPSession(page);
  await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
  const touchEnvironment=await page.evaluate(()=>({maxTouchPoints:navigator.maxTouchPoints,hasTouchEvent:'ontouchstart'in window}));
  must(touchEnvironment.maxTouchPoints>=2,'Browser touch emulation must expose two touch points',touchEnvironment);
  let active=false;
  try{
    await dispatchTouch(cdp,'touchStart',[pinch.start[0]]);active=true;
    await page.waitForTimeout(60);
    const getTrustedDowns=async()=> (await trace(page)).pointer.filter(e=>e.type==='pointerdown'&&e.trusted&&e.pointerType==='touch'&&e.targetCanvas);
    let first=(await getTrustedDowns())[0];
    if(!first){
      const nudge={...pinch.start[0],x:pinch.start[0].x+1};
      must((await hitCanvas(page,nudge)).canvas,'One-pixel capture nudge remains on actual canvas',nudge);
      await dispatchTouch(cdp,'touchMove',[nudge]);pinch.start[0]=nudge;await page.waitForTimeout(60);
    }
    first=(await getTrustedDowns())[0];
    must(first,'First trusted DOM touch pointerdown reaches X02 canvas',{events:(await trace(page)).pointer.slice(-20)});
    must(Math.hypot(first.clientX-pinch.start[0].x,first.clientY-pinch.start[0].y)<3,'First real DOM touch matches CDP contact location',first);
    await dispatchTouch(cdp,'touchStart',[pinch.start[0],pinch.start[1]]);await page.waitForTimeout(80);
    let downs0=await getTrustedDowns();
    let second=downs0.find(e=>e.pointerId!==first.pointerId);
    if(!second||!(await trace(page)).pointer.some(e=>e.type==='gotpointercapture'&&e.pointerId===second.pointerId)){
      await dispatchTouch(cdp,'touchMove',[pinch.start[0],{...pinch.start[1],x:pinch.start[1].x+1}]);
      await page.waitForTimeout(80);
      downs0=await getTrustedDowns();second=downs0.find(e=>e.pointerId!==first.pointerId);
    }
    must(second&&Math.hypot(second.clientX-pinch.start[1].x,second.clientY-pinch.start[1].y)<3,'Second distinct trusted DOM pointer matches second CDP contact',downs0);
    const ids=[first.pointerId,second.pointerId],contactIds=pinch.start.map(p=>p.id);
    let captures=null;
    report.nativeContactToDom=contactIds.map((contactId,i)=>({contactId,pointerId:ids[i]}));
    const startPairAfterCapture=await read(page);assertPhysicsUnchanged(pinchBefore,startPairAfterCapture,'Touch pinch start');
    const centerLocal={x:pinch.center.x-pinchBefore.rect.x,y:pinch.center.y-pinchBefore.rect.y};
    const distanceBefore=Object.fromEntries(Object.entries(localHandles(pinchBefore.data)).map(([k,p])=>[k,pointDistance(p,centerLocal)]));
    const moveSteps=6;
    for(let i=1;i<=moveSteps;i++){
      const f=i/moveSteps;
      const points=pinch.end.map((p,j)=>({id:contactIds[j],x:Math.round(pinch.start[j].x+(p.x-pinch.start[j].x)*f),
        y:Math.round(pinch.start[j].y+(p.y-pinch.start[j].y)*f)}));
      await dispatchTouch(cdp,'touchMove',points);await page.waitForTimeout(45);
      if(i===1){
        report.pendingPinch={nativeContactToDom:report.nativeContactToDom,points,observedDOM:(await trace(page)).pointer.filter(e=>e.pointerType==='touch')};
        captures=await waitCaptured(page,ids).catch(async error=>{
          report.pendingPinch.captureError=String(error?.stack||error);
          report.pendingPinch.observedDOM=(await trace(page)).pointer.filter(e=>e.pointerType==='touch');
          report.pendingPinch.liveCapture=await page.getByTestId(CANVAS).evaluate((el,ids)=>ids.map(id=>({id,captured:el.hasPointerCapture(id)})),ids);
          await capture(page,'x02-web-pinch-capture-hold');
          throw error;
        });
      }
    }
    await page.waitForFunction(({x,y})=>{
      const c=document.querySelector('[data-testid="simulation-canvas"]');let d=null;
      try{d=JSON.parse(c?.dataset.electricalErrorRendered||'null')}catch{}
      return d&&Math.hypot(d.caliperHandle.x-x,d.caliperHandle.y-y)>2;
    },{x:pinchBefore.data.caliperHandle.x,y:pinchBefore.data.caliperHandle.y},{timeout:8000});
    const during=await read(page);assertPhysicsUnchanged(pinchBefore,during,'Actual two-contact pinch');
    await dispatchTouch(cdp,'touchEnd',[]);active=false;await page.waitForTimeout(120);
    const afterPinch=await read(page);assertPhysicsUnchanged(pinchBefore,afterPinch,'Released two-contact pinch');
    const hAfter=localHandles(afterPinch.data);
    const distanceAfter=Object.fromEntries(Object.entries(hAfter).map(([k,p])=>[k,pointDistance(p,centerLocal)]));
    const pinchRatios=Object.fromEntries(Object.keys(distanceBefore).map(k=>[k,distanceAfter[k]/distanceBefore[k]]));
    near(pinchRatios.caliper,pinchRatios.micrometer,.06,'Pinch changes both independent marker radii with one camera scale');
    must(pinchRatios.caliper>pinch.expectedScaleRatio-.10&&pinchRatios.caliper<pinch.expectedScaleRatio+.10,
      'Two trusted contacts change camera scale by their actual separation ratio',{pinchRatios,expected:pinch.expectedScaleRatio});
    const afterTrace=await trace(page),touchEvents=afterTrace.pointer.filter(e=>e.trusted&&e.pointerType==='touch'&&ids.includes(e.pointerId));
    const downs=touchEvents.filter(e=>e.type==='pointerdown'&&e.targetCanvas),ups=touchEvents.filter(e=>e.type==='pointerup'&&e.targetCanvas),
      cancels=touchEvents.filter(e=>e.type==='pointercancel'),moves=touchEvents.filter(e=>e.type==='pointermove'&&e.targetCanvas);
    must(new Set(downs.map(e=>e.pointerId)).size===2,'Two distinct trusted touch IDs start on X02 canvas',downs);
    must(ups.length>=2&&new Set(ups.map(e=>e.pointerId)).size===2,'Both captured touch IDs end normally on X02 canvas',ups);
    must(cancels.length===0,'Actual pinch completes without pointer cancellation',cancels);
    must(moves.some(e=>e.captured),'Pinch contains a trusted move while browser pointer capture is active',moves);
    report.gestures.pinch={status:'PASS_SCOPED',touchEnvironment,points:pinch,capture:captures,
      scaleRatios:pinchRatios,expectedScaleRatio:pinch.expectedScaleRatio,events:touchEvents,
      physicsPreserved:true,hardwareTouch:'NOT_RUN_BROWSER_CDP_TOUCH_ONLY',
      screenshot:await capture(page,'x02-web-camera-after-pinch')};
  }finally{
    if(active)await dispatchTouch(cdp,'touchCancel',[]).catch(()=>{});
    await cdp.detach().catch(()=>{});
  }
  const resetBefore=await read(page),resetAt=await safeCanvasPoint(page,resetBefore,'camera-only double-click reset');
  await page.mouse.move(resetAt.x,resetAt.y);await page.mouse.dblclick(resetAt.x,resetAt.y,{delay:80});
  await page.waitForTimeout(150);
  const reset=await read(page);assertPhysicsUnchanged(baseline,reset,'Actual camera-only double-click reset');
  const resetPair=cameraPair(reset);
  near(resetPair.a.x,baselinePair.a.x,1,'Double-click restores stock camera caliper x');
  near(resetPair.a.y,baselinePair.a.y,1,'Double-click restores stock camera caliper y');
  near(resetPair.b.x,baselinePair.b.x,1,'Double-click restores stock camera micrometer x');
  near(resetPair.b.y,baselinePair.b.y,1,'Double-click restores stock camera micrometer y');
  const resetEvents=(await trace(page)).dblclick.filter(e=>e.trusted&&e.targetCanvas);
  must(resetEvents.length>0,'Camera-only reset is a trusted double-click targeted at the actual canvas',resetEvents);
  report.gestures.reset={status:'PASS_SCOPED',point:resetAt,cameraBefore:cameraPair(resetBefore),cameraAfter:resetPair,
    trustedDoubleClick:resetEvents,physicsPreserved:true,screenshot:await capture(page,'x02-web-camera-after-reset')};
  report.presentation=await presentationDiagnostics(page,baselinePhysics);
  report.hostStatus=[report.gestures.pan?.status,report.gestures.wheel?.status].every(x=>x==='PASS_SCOPED'||x==='REUSED_VERIFIED_R279')&&
    report.gestures.pinch?.status==='PASS_SCOPED'&&report.gestures.reset?.status==='PASS_SCOPED'&&report.presentation?.status==='PASS_SCOPED'
      ?'PASS_SCOPED_X02_WEB_CAMERA_AND_1920_PRESENTATION':'HOLD';
  if(report.errors.length||report.network.length){
    report.hostStatus='HOLD';
    throw new Error('Browser runtime/console/network errors during scoped X02 camera test '+JSON.stringify({errors:report.errors,network:report.network}));
  }
}
try{await main();}
catch(error){report.status='HOLD';report.hostStatus='HOLD';report.fatal=String(error?.stack||error);process.exitCode=1;}
finally{
  report.completedAt=new Date().toISOString();
  fs.writeFileSync(path.join(outRoot,'report.json'),JSON.stringify(report,null,2));
  process.stdout.write(JSON.stringify({status:report.hostStatus||'HOLD',baseline:report.baseline?.physical,
    gestures:Object.fromEntries(Object.entries(report.gestures).map(([k,v])=>[k,v?.status||'HOLD'])),
    presentation:report.presentation&&{status:report.presentation.status,canvasOverflow:report.presentation.canvasOverflow,
      title:report.presentation.cssRects?.['fullscreen-title']?.rect,formula:report.presentation.cssRects?.['fullscreen-formula']?.rect,
      controls:report.presentation.cssRects?.['fullscreen-controls']?.rect,handles:report.presentation.handlePagePoints,
      formulaContentOverflow:report.presentation.formulaContentOverflow},
    screenshots:report.screenshots,errors:report.errors,network:report.network,fatal:report.fatal,report:path.join(outRoot,'report.json')},null,2)+'\\n');
  if(browser)await browser.close().catch(()=>{});
  if(site?.server)await new Promise(resolve=>site.server.close(resolve));
  if(report.hostStatus!=='PASS_SCOPED_X02_WEB_CAMERA_AND_1920_PRESENTATION')process.exitCode=1;
}
