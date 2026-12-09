import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer, selectPreset } from './visual-audit.mjs';

const MODEL='em-transformer-grid';
const fileWheelOnly=false;
const PRESET='multi-tap-dual-secondary';
const BASE='dd251ba7acd06227903e009ccd403a1d1b29da99';
const OUT=path.resolve(process.env.PF_E08_CAMERA_OUT || 'artifacts/dot-direct-e08-compact-file-camera-r596');
const HTML=path.resolve(process.env.PF_E08_CAMERA_HTML || path.join(OUT,'singlefile','e08-multi-tap-dual-secondary.html'));
const source=process.env.GITHUB_SHA || execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const sha256=value=>createHash('sha256').update(value).digest('hex');
const sourcePins={
  'simulations/em-transformer-grid/plugin.ts':'b064e4598cbc1b538e8e5b988d3032a18031bcfb',
  'simulations/em-transformer-grid/engine.ts':'bbc7a082c64e241e9f6af63e47b51323abbf34ff',
  'simulations/em-transformer-grid/presets.ts':'757c491ad6af99a9d036cd39951ed88ebc363ba8',
  'apps/web/src/components/SimulationStage.tsx':'93f8643189ac67289b023a465b6768d25eb6dd9b',
  'apps/web/src/store/useClassroomStore.ts':'4fd6cc3af64a23ca680c89a3ae60fd7134877d4b',
  'apps/singlefile-exporter/src/SingleFileApp.tsx':'1491b3c5ae0c6b81035507f8af222eb009866602',
  'apps/singlefile-exporter/export.mjs':'0e8099e5bec793ccf75c72a2d57f983a6eec17bc'
};
const CAMERA_KEYS=['width','height','scale','offsetX','offsetY'];
const expected={mode:'multi-tap-transformer',sourceU0:220,primaryR0:0,n1Ratio:4,n2Ratio:2,n3Ratio:1,
  loadR2:55,loadR3:27.5,branch3Closed:true,parallelUsersCount:1};
const report={
  task:'E08 model-local camera-only direct gate; reuse all prior seven physical/native parameter pairs and responsive-owner evidence.',
  sourceRevision:source,base:BASE,model:MODEL,preset:PRESET,
  scope:{hosts:['true disconnected compact 390x844 file-origin standalone'],gestures:['native background mouse pan','cursor-anchored wheel zoom','two actual browser touch contacts/pinch','trusted canvas double-click reset'],
    invariant:'Every camera-only gesture must preserve the exact authored t=0 transformerRendered object and all actual native input/select/textarea control values.',
    exclusions:['no transformer/physics/topology edits','no scalar or preset replay','no responsive/layout retest','no shared UI/product/workflow/ledger change','not physical hardware touch']},
  sourcePins:{},adapterInspection:null,webDist:null,fileFixture:null,hosts:{},screenshots:[],
  errors:[],externalRequests:[],failedRequests:[],failedResponses:[],status:'RUNNING'
};
fs.mkdirSync(OUT,{recursive:true});
function cameraPart(v){return Object.fromEntries(CAMERA_KEYS.map(k=>[k,v?.[k]]));}
function viewChanged(a,b){return ['scale','offsetX','offsetY'].some(k=>Math.abs(Number(a?.[k])-Number(b?.[k]))>1e-4);}
function physicsSame(a,b){
  return JSON.stringify(a.rendered)===JSON.stringify(b.rendered)&&JSON.stringify(a.controls)===JSON.stringify(b.controls);
}
function cameraValid(v){
  return v&&CAMERA_KEYS.every(k=>Number.isFinite(Number(v[k])))&&Number(v.scale)>0&&Number(v.width)>0&&Number(v.height)>0;
}
function worldAt(point,rect,v){
  const x=(point.x-rect.left)*v.width/rect.width;
  const y=(point.y-rect.top)*v.height/rect.height;
  const ppm=Math.min(v.width,v.height)*.24*v.scale;
  return {x:(x-.45*v.width-v.offsetX)/ppm,y:(.5*v.height+v.offsetY-y)/ppm};
}
function near(a,b,tol){return Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=tol;}
async function read(page,host){
  const id=host==='file'?'sf-canvas':'simulation-canvas';
  return page.getByTestId(id).evaluate(canvas=>{
    const r=canvas.getBoundingClientRect();
    const view=JSON.parse(canvas.dataset.transformerView||'null');
    const rendered=JSON.parse(canvas.dataset.transformerRendered||'null');
    const controls=[...document.querySelectorAll('input,select,textarea')].map((el,index)=>({
      index,testId:el.getAttribute('data-testid'),name:el.getAttribute('name'),type:el.getAttribute('type')||el.tagName.toLowerCase(),
      value:String(el.value??''),checked:typeof el.checked==='boolean'?el.checked:null,disabled:!!el.disabled
    }));
    return {rect:{left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height},
      view,rendered,controls};
  });
}
async function hitCanvas(page,host,point){
  const id=host==='file'?'sf-canvas':'simulation-canvas';
  return page.evaluate(({id,x,y})=>{
    const c=document.querySelector('[data-testid="'+id+'"]'),hit=document.elementFromPoint(x,y);
    return {isCanvas:hit===c,targetTestId:hit instanceof Element?hit.closest('[data-testid]')?.getAttribute('data-testid')||null:null};
  },{id,x:point.x,y:point.y});
}
async function pickPan(page,host,s){
  const r=s.rect,id=host==='file'?'sf-canvas':'simulation-canvas',delta={x:42,y:-29},tried=[];
  for(const [fx,fy] of [[.14,.20],[.30,.78],[.50,.82],[.72,.20],[.86,.76],[.49,.20],[.18,.52],[.82,.52]]){
    const start={x:r.left+r.width*fx,y:r.top+r.height*fy},end={x:start.x+delta.x,y:start.y+delta.y};
    if(end.x<r.left+18||end.x>r.right-18||end.y<r.top+18||end.y>r.bottom-18)continue;
    const h1=await hitCanvas(page,host,start),h2=await hitCanvas(page,host,end);
    tried.push({start,end,h1,h2});
    if(h1.isCanvas&&h2.isCanvas)return {start,end,delta,tried};
  }
  return {start:null,end:null,delta,tried,error:'No actual canvas hit-test pan pair available'};
}
async function pickPinch(page,host,s){
  const r=s.rect,tried=[];
  for(const [fx,fy] of [[.5,.5],[.35,.55],[.65,.55],[.5,.72],[.25,.5],[.75,.5]]){
    const center={x:r.left+r.width*fx,y:r.top+r.height*fy},d=48;
    const start=[{x:center.x-d,y:center.y,id:701},{x:center.x+d,y:center.y,id:702}];
    const end=[{x:center.x-70,y:center.y,id:701},{x:center.x+70,y:center.y,id:702}];
    if(start.concat(end).some(p=>p.x<r.left+16||p.x>r.right-16||p.y<r.top+16||p.y>r.bottom-16))continue;
    const hits=[];
    for(const p of start.concat(end))hits.push(await hitCanvas(page,host,p));
    tried.push({center,start,end,hits});
    if(hits.every(h=>h.isCanvas))return {center,start,end,startDistance:96,endDistance:140,ratio:140/96,tried};
  }
  return {center:null,start:null,end:null,tried,error:'No two-contact endpoints hit the actual model canvas'};
}
async function eventCount(page){return page.evaluate(()=>window.__e08NativeTrace?.length||0);}
async function eventsSince(page,n){return page.evaluate(n=>(window.__e08NativeTrace||[]).slice(n),n);}
async function screenshot(page,host,tag,row){
  const file=path.join(OUT,host+'-'+tag+'.png'),buf=await page.screenshot({path:file,animations:'disabled'});
  const record={file:path.relative(process.cwd(),file),bytes:buf.length,sha256:sha256(buf)};
  report.screenshots.push(record);row.screenshots.push(record);
}
async function attempt(row,name,fn){
  try{
    const detail=await fn();row.checks[name]={...detail,status:detail.passed?'PASS':'HOLD'};
  }catch(error){row.checks[name]={status:'HOLD',error:String(error?.stack||error)};}
}
async function mousePan(page,host,row,baseline){
  const before=await read(page,host),pair=await pickPan(page,host,before),id=host==='file'?'sf-canvas':'simulation-canvas',n=await eventCount(page);
  if(pair.start){
    await page.mouse.move(pair.start.x,pair.start.y);await page.mouse.down();
    await page.mouse.move(pair.end.x,pair.end.y,{steps:6});await page.mouse.up();
    await page.waitForTimeout(100);
  }
  const after=await read(page,host),trace=await eventsSince(page,n);
  const down=trace.find(e=>e.type==='pointerdown'&&e.trusted&&e.pointerType==='mouse'&&e.targetTestId===id);
  const captured=down&&trace.some(e=>e.type==='gotpointercapture'&&e.trusted&&e.pointerId===down.pointerId&&e.targetTestId===id);
  const released=down&&trace.some(e=>e.type==='lostpointercapture'&&e.trusted&&e.pointerId===down.pointerId&&e.targetTestId===id);
  const delta=pair.start&&pair.end?{x:pair.end.x-pair.start.x,y:pair.end.y-pair.start.y}:null;
  const movement=delta&&{x:after.view.offsetX-before.view.offsetX,y:after.view.offsetY-before.view.offsetY};
  const passed=!!pair.start&&!!down&&!!captured&&!!released&&!!delta&&viewChanged(before.view,after.view)&&
    Math.abs(after.view.scale-before.view.scale)<1e-5&&physicsSame(baseline,after);
  row.cameraAtPan=after.view;await screenshot(page,host,'after-pan',row);
  return {passed,hitTests:pair,delta,actualOffsetDelta:movement,before:cameraPart(before.view),after:cameraPart(after.view),
    trustedCanvasPointerDown:down||null,gotCapture:!!captured,lostCapture:!!released,physicsAndControlsUnchanged:physicsSame(baseline,after),events:trace};
}
async function nativePinch(page,host,row,baseline){
  const before=await read(page,host),points=await pickPinch(page,host,before),id=host==='file'?'sf-canvas':'simulation-canvas';
  if(!points.start)return {passed:false,reason:points.error,hitTests:points.tried};
  const n=await eventCount(page),cdp=await page.context().newCDPSession(page);
  const touch=p=>({x:p.x,y:p.y,id:p.id,radiusX:4,radiusY:4,force:.7});
  let ended=false;
  let allEvents=[],after=before,captureIds=[];
  try{
    await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:points.start.map(touch)});
    await page.waitForTimeout(60);
    const startEvents=await eventsSince(page,n);
    const downs=startEvents.filter(e=>e.type==='pointerdown'&&e.trusted&&e.pointerType==='touch'&&e.targetTestId===id);
    captureIds=[...new Set(downs.map(e=>e.pointerId))];
    const active=startEvents.find(e=>e.type==='touchstart'&&e.trusted&&e.touches?.length===2);
    const startMatches=!!active&&points.start.every(p=>active.touches.some(t=>Math.hypot(t.x-p.x,t.y-p.y)<=3));
    // Capture is dispatched by the browser on a subsequent trusted pointer event.
    const tiny=points.start.map((p,j)=>({x:p.x+(j===0?-1:1),y:p.y,id:p.id}));
    await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:tiny.map(touch)});
    await page.waitForTimeout(40);
    const afterCapture=await eventsSince(page,n);
    const captures=captureIds.map(pointerId=>({pointerId,got:afterCapture.some(e=>e.type==='gotpointercapture'&&e.trusted&&e.pointerId===pointerId&&e.targetTestId===id)}));
    for(let i=1;i<=5;i++){
      const f=i/5,moved=tiny.map((p,j)=>({x:p.x+(points.end[j].x-p.x)*f,y:p.y+(points.end[j].y-p.y)*f,id:p.id}));
      await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:moved.map(touch)});
      await page.waitForTimeout(20);
    }
    after=await read(page,host);allEvents=await eventsSince(page,n);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});ended=true;
    await page.waitForTimeout(80);
    allEvents=await eventsSince(page,n);
    const lost=captureIds.map(pointerId=>({pointerId,up:allEvents.some(e=>e.type==='pointerup'&&e.trusted&&e.pointerId===pointerId),
      cancel:allEvents.some(e=>e.type==='pointercancel'&&e.trusted&&e.pointerId===pointerId),
      lost:allEvents.some(e=>e.type==='lostpointercapture'&&e.trusted&&e.pointerId===pointerId&&e.targetTestId===id)}));
    const touchmove=allEvents.some(e=>e.type==='touchmove'&&e.trusted&&e.touches?.length===2);
    const beforeWorld=worldAt(points.center,before.rect,before.view),afterWorld=worldAt(points.center,after.rect,after.view);
    const anchorFixed=near(beforeWorld.x,afterWorld.x,.05)&&near(beforeWorld.y,afterWorld.y,.05);
    const fullLifecycle=captureIds.length===2&&captures.every(c=>c.got)&&lost.every(x=>x.up&&x.lost);
    const passed=!!active&&startMatches&&captureIds.length===2&&touchmove&&fullLifecycle&&after.view.scale>before.view.scale*1.05&&
      anchorFixed&&physicsSame(baseline,after);
    row.cameraAfterPinch=after.view;await screenshot(page,host,'after-two-touch',row);
    return {passed,center:points.center,start:points.start,end:points.end,hitTests:points.tried,ratioExpected:points.ratio,
      activeTouchStart:active||null,touchStartMapsToRealContacts:startMatches,domPointerIds:captureIds,captures,lifecycle:lost,
      trustedTwoTouchMove:touchmove,before:cameraPart(before.view),after:cameraPart(after.view),
      centerWorldBefore:beforeWorld,centerWorldAfter:afterWorld,anchorFixed,physicsAndControlsUnchanged:physicsSame(baseline,after),events:allEvents};
  }finally{
    if(!ended)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]}).catch(()=>{});
    await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:false}).catch(()=>{});
    await cdp.detach().catch(()=>{});
  }
}
async function wheelZoom(page,host,row,baseline){
  const before=await read(page,host),id=host==='file'?'sf-canvas':'simulation-canvas';
  let point=null,hit=null;
  for(const [fx,fy] of [[.64,.52],[.30,.18],[.18,.30],[.5,.2],[.21,.72],[.81,.20],[.80,.72],[.38,.82]]){
    const q={x:before.rect.left+before.rect.width*fx,y:before.rect.top+before.rect.height*fy};
    const checked=await hitCanvas(page,host,q);
    if(checked.isCanvas){point=q;hit=checked;break;}
  }
  assert.ok(point&&hit?.isCanvas,host+' actual clear canvas background can receive native wheel');
  const n=await eventCount(page);
  if(hit.isCanvas){await page.mouse.move(point.x,point.y);await page.mouse.wheel(0,-80);await page.waitForTimeout(120);}
  const after=await read(page,host),trace=await eventsSince(page,n);
  const wheel=trace.find(e=>e.type==='wheel'&&e.trusted&&e.targetTestId===id);
  const boxRaw=host==='web'?await page.getByTestId('stage-canvas-box').boundingBox():null;
  const boxRect=boxRaw?{left:boxRaw.x,top:boxRaw.y,width:boxRaw.width,height:boxRaw.height}:before.rect;
  const worldBefore=boxRect?worldAt(point,boxRect,before.view):null;
  const worldAfter=boxRect?worldAt(point,boxRect,after.view):null;
  const anchorFixed=!!worldBefore&&!!worldAfter&&near(worldBefore.x,worldAfter.x,.05)&&near(worldBefore.y,worldAfter.y,.05);
  const passed=hit.isCanvas&&!!wheel&&after.view.scale>before.view.scale*1.02&&anchorFixed&&physicsSame(baseline,after);
  row.cameraAfterWheel=after.view;await screenshot(page,host,'after-wheel',row);
  return {passed,hitTest:hit,point,trustedCanvasWheel:wheel||null,before:cameraPart(before.view),after:cameraPart(after.view),
    worldAnchorBefore:worldBefore,worldAnchorAfter:worldAfter,anchorFixed,physicsAndControlsUnchanged:physicsSame(baseline,after),events:trace};
}
async function doubleClickReset(page,host,row,baseline){
  const before=await read(page,host),id=host==='file'?'sf-canvas':'simulation-canvas';
  const r=before.rect;
  let point=null,hit=null;
  for(const [u,v] of [[.52,.45],[.70,.63],[.5,.74],[.7,.78]]){const q={x:r.left+r.width*u,y:r.top+r.height*v},h=await hitCanvas(page,host,q);if(h.isCanvas){point=q;hit=h;break;}}
  assert.ok(point&&hit?.isCanvas,'reset gets a real unobstructed compact canvas hit');
  const n=await eventCount(page);
  await page.mouse.dblclick(point.x,point.y,{delay:70});
  await page.waitForTimeout(220);
  const after=await read(page,host),trace=await eventsSince(page,n);
  const dbl=trace.find(e=>e.type==='dblclick'&&e.trusted&&e.targetTestId===id);
  const wasChanged=viewChanged(baseline.view,before.view);
  const restored=CAMERA_KEYS.every(k=>Math.abs(Number(after.view[k])-Number(baseline.view[k]))<=(k==='scale'?1e-5:.8));
  const passed=hit.isCanvas&&!!dbl&&wasChanged&&restored&&physicsSame(baseline,after);
  await screenshot(page,host,'after-double-click-reset',row);
  return {passed,hitTest:hit,point,trustedCanvasDoubleClick:dbl||null,viewWasChangedBeforeReset:wasChanged,
    resetEffectObservable:wasChanged,restoredToCapturedStockCamera:restored,before:cameraPart(before.view),after:cameraPart(after.view),
    baseline:cameraPart(baseline.view),physicsAndControlsUnchanged:physicsSame(baseline,after),events:trace,
    ifNotObservable:'If all prior standalone gestures left the view unchanged, a double-click at baseline cannot demonstrate reset; report is HOLD rather than infer success.'};
}
function inspectStandaloneGate(){
  const s=fs.readFileSync('apps/singlefile-exporter/src/SingleFileApp.tsx','utf8'),lines=s.split('\n');
  const gesture=lines.find(l=>l.startsWith('const nativeCameraGestures='));
  const direct=lines.find(l=>l.startsWith('const directCanvasSlice='));
  const allowed=lines.find(l=>l.startsWith('const nativeCameraAllowed='));
  const result={nativeCameraGesturesLine:gesture||null,directCanvasSliceLine:direct||null,nativeCameraAllowedLine:allowed||null,
    transformerSliceOptedIntoNativeCamera:!!gesture&&gesture.includes('transformerSlice'),
    transformerSliceOptedIntoDirectCanvasPan:!!direct&&direct.includes('transformerSlice'),
    doubleClickGuardedByNativeCameraAllowed:lines.some((l,i)=>l.includes('onDoubleClick={e=>')&&lines.slice(i,i+4).some(x=>x.includes('!nativeCameraAllowed')))};
  report.adapterInspection=result;
  return result;
}
async function openHost(browser,site,host){
  const file=host==='file',context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,locale:'zh-CN',offline:file,hasTouch:true,serviceWorkers:'block'});
  const page=await context.newPage();page.setDefaultTimeout(12000);
  const row={host,status:'RUNNING',checks:{},screenshots:[],errors:[]};report.hosts[host]=row;
  page.on('pageerror',e=>{row.errors.push(e.message);report.errors.push(host+': '+e.message);});
  page.on('console',m=>{if(m.type()==='error'){row.errors.push(m.text());report.errors.push(host+': '+m.text());}});
  page.on('request',r=>{const url=r.url();if(/^https?:/.test(url)&&(file||!url.startsWith(site.origin+'/')))report.externalRequests.push(host+': '+url);});
  page.on('requestfailed',r=>report.failedRequests.push(host+': '+r.url()+' '+r.failure()?.errorText));
  page.on('response',r=>{if(r.status()>=400)report.failedResponses.push(host+': '+r.status()+' '+r.url());});
  const cdp=await context.newCDPSession(page);
  await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
  await cdp.detach();
  await page.addInitScript(()=>{
    window.__e08NativeTrace=[];
    for(const type of ['pointerdown','pointermove','pointerup','pointercancel','gotpointercapture','lostpointercapture','wheel','dblclick','touchstart','touchmove','touchend','touchcancel']){
      document.addEventListener(type,e=>{
        const target=e.target instanceof Element?e.target.closest('[data-testid]'):null;
        const touches=e.touches?Array.from(e.touches,t=>({x:t.clientX,y:t.clientY})):undefined;
        window.__e08NativeTrace.push({type,trusted:e.isTrusted,pointerType:e.pointerType||null,
          pointerId:Number.isFinite(e.pointerId)?e.pointerId:null,x:Number.isFinite(e.clientX)?e.clientX:null,
          y:Number.isFinite(e.clientY)?e.clientY:null,targetTestId:target?.getAttribute('data-testid')||null,
          touches});
      },true);
    }
  });
  if(file){
    const bytes=fs.readFileSync(HTML);row.fileFixture={file:path.relative(process.cwd(),HTML),bytes:bytes.length,sha256:sha256(bytes)};
    await page.goto(pathToFileURL(HTML).href,{waitUntil:'domcontentloaded'});
    await page.getByTestId('singlefile-shell').waitFor();
    assert.equal(await page.getByTestId('singlefile-shell').getAttribute('data-model-id'),MODEL);
    assert.equal(new URL(page.url()).protocol,'file:');
  }else{
    await page.goto(site.origin+'/PhysForge/?model='+MODEL,{waitUntil:'domcontentloaded'});
    await page.waitForFunction(id=>document.querySelector('[data-testid="app-shell"]')?.getAttribute('data-model-id')===id,MODEL,{timeout:20000});
    await selectPreset(page,PRESET,true);
  }
  const id=file?'sf-canvas':'simulation-canvas';
  await page.waitForFunction(({id})=>{
    const c=document.querySelector('[data-testid="'+id+'"]');
    try{const r=JSON.parse(c?.dataset.transformerRendered||'null'),v=JSON.parse(c?.dataset.transformerView||'null');
      return r?.mode==='multi-tap-transformer'&&r?.t===0&&v&&Number.isFinite(v.scale)&&v.scale>0;}catch{return false;}
  },{id},{timeout:15000});
  const pm=page.getByTestId('sf-toggle-parameters');
  if(await pm.isVisible()&&(await pm.getAttribute('aria-expanded'))==='true')await pm.click();
  await page.waitForTimeout(50);
  const baseline=await read(page,host);
  assert.ok(baseline.view.width<=500&&baseline.view.height>=440&&baseline.view.bounds.maxY===11.2,'exact active compact portrait bounds are used');
  assert.ok(cameraValid(baseline.view),host+' authentic E08 camera dataset exists');
  assert.ok(baseline.rendered&&baseline.controls.length>0,host+' authentic rendered stock and native controls exist');
  for(const [key,value] of Object.entries(expected))assert.equal(baseline.rendered[key],value,host+' exact existing authored multi-tap stock '+key);
  assert.equal(baseline.rendered.t,0,host+' leave physics at unmodified initial state');
  const baselineNative=baseline.controls.find(x=>x.testId?.endsWith('-baselineParallelUsers'));
  if(baselineNative)assert.equal(Number(baselineNative.value),1,host+' actual native baseline comparison user count');
  row.optionalNativeBaselineComparisonInput=baselineNative??null;
  row.initial={view:cameraPart(baseline.view),rendered:baseline.rendered,actualInputCount:baseline.controls.length,actualInputs:baseline.controls,
    rect:baseline.rect,fileOrigin:file?new URL(page.url()).protocol:'http'};
  await screenshot(page,host,'authored-stock',row);
  if(!fileWheelOnly){
    await attempt(row,'background-native-mouse-pan',()=>mousePan(page,host,row,baseline));
    await attempt(row,'two-real-browser-touch-pinch',()=>nativePinch(page,host,row,baseline));
  }
  await attempt(row,'cursor-anchored-native-wheel',()=>wheelZoom(page,host,row,baseline));
  if(!fileWheelOnly)await attempt(row,'trusted-canvas-double-click-reset',()=>doubleClickReset(page,host,row,baseline));
  const final=await read(page,host);
  row.final={view:cameraPart(final.view),rendered:final.rendered,actualInputCount:final.controls.length,actualInputs:final.controls,rect:final.rect};
  row.finalPhysicsAndControlsUnchanged=physicsSame(baseline,final);
  row.allCameraScopesPass=Object.values(row.checks).length===(fileWheelOnly?1:4)&&Object.values(row.checks).every(x=>x.status==='PASS')&&row.finalPhysicsAndControlsUnchanged;
  row.status=row.allCameraScopesPass?'PASS_SCOPED_E08_CAMERA':'HOLD';
  if(!row.finalPhysicsAndControlsUnchanged)row.errors.push('Camera-only actions changed rendered state or actual native parameter inputs.');
  await context.close();
}
async function main(){
  let browser,site;
  try{
    assert.match(source,/^[a-f0-9]{40}$/,'exact source commit is required');
    for(const [file,expectedSha] of Object.entries(sourcePins)){
      const actual=execFileSync('git',['rev-parse','HEAD:'+file],{encoding:'utf8'}).trim();
      assert.equal(actual,expectedSha,'exact reviewed source pin '+file);report.sourcePins[file]=actual;
    }
    assert.equal(execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),source,'runner checkout equals exact report source');
    const gate=inspectStandaloneGate();
    assert.ok(gate.nativeCameraGesturesLine&&gate.directCanvasSliceLine&&gate.nativeCameraAllowedLine,'current standalone gesture guards are read');
    fs.mkdirSync(path.dirname(HTML),{recursive:true});
    const ex=spawnSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',MODEL,'--preset',PRESET,'--out',HTML],
      {encoding:'utf8',timeout:180000,maxBuffer:8*1024*1024});
    assert.ok(!ex.error&&ex.status===0,'exact standalone fixture export: '+String(ex.stderr||ex.stdout||ex.error||'').slice(-2500));
    const fixture=fs.readFileSync(HTML);
    report.fileFixture={path:path.relative(process.cwd(),HTML),bytes:fixture.length,sha256:sha256(fixture)};
    browser=await launchBrowser();
    await openHost(browser,site,'file');
    const web=report.hosts.web,file=report.hosts.file;
    report.status=file?.status==='PASS_SCOPED_E08_CAMERA'?
      'PASS_SCOPED_E08_CAMERA_ONLY':'HOLD_E08_STANDALONE_CAMERA_PARITY';
  }catch(error){report.error=String(error?.stack||error);report.status='HOLD_E08_CAMERA_AUDIT';}
  finally{
    if(browser)await browser.close().catch(()=>{});
    if(site)await new Promise(resolve=>site.server.close(resolve));
    report.finishedAt=new Date().toISOString();
    fs.mkdirSync(OUT,{recursive:true});
    fs.writeFileSync(path.join(OUT,'report.json'),JSON.stringify(report,null,2)+'\n');
    process.stdout.write(JSON.stringify({status:report.status,sourceRevision:source,hosts:Object.fromEntries(Object.entries(report.hosts).map(([k,v])=>[k,v.status])),report:path.relative(process.cwd(),path.join(OUT,'report.json'))},null,2)+'\n');
  }
  if(report.status!=='PASS_SCOPED_E08_CAMERA_ONLY')process.exitCode=1;
}
await main();
