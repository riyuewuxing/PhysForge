#!/usr/bin/env node
/**
 * E02-only dual-host delta: actual authored oilDrop layer hide/show, hidden-probe
 * direct-edit suppression, then a trusted browser touch drag cancelled midstream.
 * The probe is an observation control, not a mechanical plate/drop edit: after
 * cancel, retain the last committed P position/readout (no rollback expected).
 *
 * Requires an exact prebuilt public Web dist and disconnected standalone HTML:
 *   node scripts/audit-dot-direct-e02-probe-layer-cancel.mjs --offline-html=/abs/e02.html
 * No build, Actions, product/UI changes, physical hardware, or other presets.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const BASE='165a1f3b5914ea32f71a9c6045cdd84748b1c9b6';
const MODEL='em-capacitor-millikan';
const PRESET='closed-switch-const-u';
const VIEW={width:1440,height:900};
const DIST=path.join(ROOT,'apps/web/dist');
const ARGS=Object.fromEntries(process.argv.slice(2).filter(x=>x.startsWith('--')).map(x=>{
 const k=x.slice(2).split('=',1)[0];return[k,x.includes('=')?x.slice(x.indexOf('=')+1):'true'];
}));
const OIL_ONLY=ARGS['oil-toggle-only']==='true',POE_ONLY=ARGS['poe-only']==='true';
const OUT=path.resolve(ROOT,POE_ONLY?'artifacts/dot-direct-e02-poe':OIL_ONLY?'artifacts/dot-direct-e02-oil-toggle':'artifacts/dot-direct-e02-probe-layer-cancel');
const PASS=POE_ONLY?'PASS_SCOPED_E02_NATIVE_POE_WEB_FILE':OIL_ONLY?'PASS_SCOPED_E02_NATIVE_OIL_TOGGLE_WEB_FILE':'PASS_SCOPED_E02_PROBE_LAYER_AND_POINTER_CANCEL_WEB_FILE';
const PRODUCT_SOURCE=(process.env.PHYSFORGE_PRODUCT_SHA||BASE).trim();
const SOURCE_COMMIT=(process.env.GITHUB_SHA||execFileSync('git',['rev-parse','HEAD'],{cwd:ROOT,encoding:'utf8'}).trim()).trim();
const SHA=b=>createHash('sha256').update(b).digest('hex');
const BLOBS={
 'simulations/em-capacitor-millikan/PHYSICS_SPEC.md':'c7177aaf02b46149e5548b956aaada1ecd41e9f0',
 'simulations/em-capacitor-millikan/engine.ts':'92991b2a04611bb118386790b1765b791fcd8434',
 'simulations/em-capacitor-millikan/plugin.ts':'7629f64ef56b6c82073514a016fdafd58e8e5b7a',
 'simulations/em-capacitor-millikan/presets.ts':'c81b4acb19f6079abab95e881b2b390191ae1575',
 'simulations/em-capacitor-millikan/layout.ts':'e363aebcf51ec0a59659438f36b7a40171c44c59',
 'apps/web/src/App.tsx':'474fb402dd40d8d87cb23c1f59dbfb0173e62480',
 'apps/web/src/components/SimulationStage.tsx':'f1f7df16aabd1a8d5e8d9f0312f275704ad9a815',
 'apps/web/src/components/RightControlPanel.tsx':'efac3d0d7d139e90e03513148dd24e8ec9439a62',
 'apps/web/src/stage/directObservation.ts':'cda14e1ca7ac813ab59b9b37b2cb5391b3877dec',
 'apps/singlefile-exporter/src/SingleFileApp.tsx':'0ceaefbfe33130be610f6574268c6e17f42bf036',
 'scripts/visual-audit.mjs':'d16be8bfe52288d66dd30804c570b8ebee7d2c45'
};
const SOURCES=[...Object.keys(BLOBS)];
const STOCK={switchMode:'closed-const-u',groundMode:'bottom',sourceVoltageU0:200,
 distanceMm:16,refDistanceMm:20,areaRatioS:.85,refAreaRatioS:1,
 dielectricEr:2.5,refDielectricEr:1,probeFracP:.5,oilDropEnabled:false,
 dropChargeSteps:2,dropMassScale:1,stokesDrag:4};
const EPS0=8.8541878128e-12,AREA0=.04;
const report={
 schema:'physforge.dot-direct.e02-probe-layer-cancel.v1',
 mission:POE_ONLY?'Native E02 observation probe masked and revealed without altering plate physics or camera; no wheel gate claimed.':OIL_ONLY?'Actual authored oil-drop switch false → true → false on both hosts; plate physics and paused initial state invariant.':'One exact closed-switch-const-u E02 classroom stock in real Web and disconnected file hosts: hide/show the authored P-probe layer, verify hidden-layer direct-edit suppression, then cancel a meaningful native touch drag and preserve its last committed probe value.',
 model:MODEL,preset:PRESET,productSourcePin:BASE,sourceCommit:SOURCE_COMMIT,
 hostClaims:{web:false,file:false},webBuild:null,standalone:null,browser:null,webOrigin:null,
 exactStock:STOCK,status:'HOLD',hosts:[],errors:[],
 limitations:[
  'The fixture is an idealized classroom capacitor observation model; no physical high-voltage apparatus, oil-drop motion, or real device is used.',
  'Browser CDP touch emulation is a trusted browser-input path, not physical touchscreen-hardware acceptance.',
  'Only one exact closed-switch-const-u stock and probe layer/direct-cancel lifecycle are exercised; no formal whole-model A–G or L3 acceptance is claimed.',
  'Existing scoped E02 reference, physics, camera, plate-role and mode checks are not replayed; only the exact stock setup is reused.',
  'This receipt does not claim a product/UI change, another model or preset, main merge, deployment or publication.'
 ],
 sourceFiles:[],exportSha256:null,completedAt:null
};
const must=(x,msg,extra)=>assert.ok(x,msg+(extra===undefined?'':': '+JSON.stringify(extra)));
const close=(actual,expected,tol,label)=>must(Number.isFinite(actual)&&Number.isFinite(expected)&&Math.abs(actual-expected)<=tol,
 label,{actual,expected,tolerance:tol});
function git(args){try{return execFileSync('git',args,{cwd:ROOT,encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim();}catch{return null;}}
function camera(v){return{scale:v.scale,offsetX:v.offsetX,offsetY:v.offsetY,width:v.width,height:v.height};}
function stateSha(s){return SHA(Buffer.from(JSON.stringify(s)));}
function verifySources(){
 for(const rel of SOURCES){
  const abs=path.join(ROOT,rel),expected=BLOBS[rel],actual=git(['rev-parse','HEAD:'+rel]);
  if(!fs.existsSync(abs)){report.errors.push('missing pinned source: '+rel);continue;}
  const bytes=fs.readFileSync(abs);report.sourceFiles.push({path:rel,bytes:bytes.length,sha256:SHA(bytes),gitBlob:actual,expectedBlob:expected});
  if(actual!==expected)report.errors.push('pinned source mismatch '+rel+': expected '+expected+' got '+actual);
 }
 if(PRODUCT_SOURCE!==BASE)report.errors.push('PHYSFORGE_PRODUCT_SHA must equal exact R309 product source '+BASE);
 if(!/^[0-9a-f]{40}$/i.test(SOURCE_COMMIT))report.errors.push('audit source commit is not a full Git SHA');
}
function verifyWebBuild(){
 const p=path.join(DIST,'t02-build-provenance.json'),index=path.join(DIST,'index.html');
 if(!fs.existsSync(p)||!fs.existsSync(index))return{status:'HOLD',reason:'Missing exact prebuilt Web dist/provenance'};
 const provenance=JSON.parse(fs.readFileSync(p,'utf8')),indexSha=SHA(fs.readFileSync(index)),files=[];
 const walk=dir=>fs.readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(ent=>{
  const abs=path.join(dir,ent.name),rel=path.relative(DIST,abs);
  return ent.isDirectory()?walk(abs):rel==='t02-build-provenance.json'?[]:[[rel,SHA(fs.readFileSync(abs))]];
 });
 for(const x of walk(DIST))files.push(x);
 const distSha=SHA(Buffer.from(JSON.stringify(files)));
 return{status:provenance.source===SOURCE_COMMIT&&provenance.indexSha256===indexSha&&provenance.distSha256===distSha?'VERIFIED':'MISMATCH',
  provenance,actualIndexSha256:indexSha,actualDistSha256:distSha,sourceMatchesProduct:provenance.source===SOURCE_COMMIT};
}
function canvasId(host){return host==='file'?'sf-canvas':'simulation-canvas';}
function paramId(host,key){return(host==='file'?'sf-param-':'param-slider-')+key;}
const by=(page,id)=>page.getByTestId(id);
async function read(page,host){
 return by(page,canvasId(host)).evaluate(el=>({
  rendered:JSON.parse(el.dataset.capacitorRendered||'null'),
  view:JSON.parse(el.dataset.capacitorView||'null'),
  rect:el.getBoundingClientRect().toJSON(),buffer:[el.width,el.height]
 }));
}
async function readParam(page,host,key){
 const input=by(page,paramId(host,key));must(await input.count()===1,'authored native parameter control exists',{host,key});
 const raw=await input.inputValue(),value=Number(raw);must(Number.isFinite(value),'native parameter value is finite',{host,key,raw});
 return value;
}
function assertStock(s,label){
 must(s&&typeof s==='object',label+' actual rendered model state exists');
 for(const k of ['t','switchMode','groundMode','sourceVoltageU0','distanceMm','areaRatioS','dielectricEr','oilDropEnabled'])
  must(s[k]!==undefined,label+' exposes rendered stock key '+k);
 must(s.t===0,label+' remains at t=0',{t:s.t});
 for(const k of ['switchMode','groundMode','sourceVoltageU0','distanceMm','areaRatioS','dielectricEr','oilDropEnabled'])
  must(s[k]===STOCK[k],label+' exact stock '+k,{actual:s[k],expected:STOCK[k]});
}
function assertIndependentPhysics(s,f,label){
 assertStock(s,label);
 const d=.016,area=AREA0*.85,er=2.5,u=200,cap=EPS0*er*area/d,q=cap*u,e=.5*cap*u*u;
 close(s.capacitancePF,cap*1e12,1e-6,label+' independent C=ε0εrA/d');
 close(s.chargeNC,q*1e9,1e-6,label+' independent closed Q=CU');
 close(s.voltageV,u,1e-9,label+' independent closed held U');
 close(s.fieldEy,-u/d,1e-7,label+' signed field Ey=−U/d');
 close(s.phiBottomV,0,1e-9,label+' bottom-ground zero reference');
 close(s.phiTopV,u,1e-9,label+' upper-plate potential');
 close(s.phiPV,u*f,1e-7,label+' observation potential φP=U·f');
 close(s.storedEnergyUJ,e*1e6,1e-6,label+' independent stored energy CU²/2');
 return{C_F:cap,Q_C:q,U_V:u,Ey_V_m:-u/d,phiBottomV:0,phiTopV:u,phiPV:u*f,energy_J:e};
}
async function ensurePanel(page,host){
 if(host==='file'){
  const panel=by(page,'sf-parameter-panel');
  if(await panel.getAttribute('hidden')!==null){
   const toggle=by(page,'sf-toggle-parameters');must(await toggle.count()===1,'actual standalone parameter-panel control exists');await toggle.click();
  }
  await page.waitForFunction(()=>{const e=document.querySelector('[data-testid="sf-parameter-panel"]');return e&&!e.hidden;},{timeout:10000});
 }else{
  const panel=by(page,'right-control-panel');
  if(!(await panel.isVisible().catch(()=>false))){
   const toggle=by(page,'btn-tools-parameter-panel');must(await toggle.count()===1&&await toggle.isVisible(),'real Web parameter-panel toggle exists');await toggle.click();
  }
  must(await by(page,'right-control-panel').isVisible(),'Web parameter panel is visible');
 }
}
async function ensureWebLayersExpanded(page){
 if(await page.getByTestId('right-control-panel').isVisible().catch(()=>false)){
  const summary=page.getByTestId('right-control-panel').locator('summary').filter({hasText:'更多参数与图层'});
  must(await summary.count()===1,'authored More parameters and layers disclosure exists');
  const details=summary.locator('xpath=..');
  if(await details.getAttribute('open')===null)await summary.click();
  must(await details.getAttribute('open')!==null,'authored Web layer section is open');
 }
}
async function layerControl(page,host){
 if(host==='file')return by(page,'sf-layer-oilDrop');
 await ensureWebLayersExpanded(page);
 const label=page.getByTestId('right-control-panel').locator('label').filter({hasText:'密立根油滴与 P 点电势探针'});
 must(await label.count()===1,'one actual Web oilDrop layer label exists');
 return label.locator('input[type="checkbox"]');
}
async function setProbeLayer(page,host,visible){
 const control=await layerControl(page,host);
 must(await control.count()===1&&await control.isVisible(),'real oilDrop checkbox is visible',{host});
 await control.setChecked(visible);
 must(await control.isChecked()===visible,'native authored oilDrop checkbox reflects requested layer state',{host,visible});
 await page.waitForFunction(({id,visible})=>{try{
  const v=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.capacitorView||'null');
  return v&&Array.isArray(v.boxes)&&v.boxes.some(b=>b.id==='probe-dot')===visible;
 }catch{return false;}},{id:canvasId(host),visible},{timeout:10000});
 const snap=await read(page,host);
 must(snap.view.boxes.some(b=>b.id==='probe-dot')===visible,'actual renderer probe-dot geometry agrees with layer visibility',{host,visible,ids:snap.view.boxes.map(b=>b.id)});
 return snap;
}
async function selectExactStock(page,host){
 await ensurePanel(page,host);
 if(host==='file'){
  const preset=page.locator('[data-testid="sf-preset-list"] [data-preset-id="'+PRESET+'"]');
  must(await preset.count()===1,'exact authored standalone closed-stock preset exists');await preset.click();
 }else{
  const select=by(page,'preset-select');must(await select.count()===1,'actual Web stock selector exists');
  await select.selectOption(PRESET);must(await select.inputValue()===PRESET,'Web selector retains exact authored preset ID');
 }
 await page.waitForFunction(({id})=>{try{
  const s=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.capacitorRendered||'null');
  return s&&s.t===0&&s.switchMode==='closed-const-u'&&s.groundMode==='bottom'&&s.sourceVoltageU0===200&&
   s.distanceMm===16&&s.areaRatioS===.85&&s.dielectricEr===2.5&&s.oilDropEnabled===false;
 }catch{return false;}},{id:canvasId(host)},{timeout:15000});
 const snap=await read(page,host);assertIndependentPhysics(snap.rendered,STOCK.probeFracP,host+' exact closed stock');
 const probe=await readParam(page,host,'probeFracP');close(probe,.5,1e-12,host+' authored P point starts at 0.50');
 return snap;
}
function rect(r){return{left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height};}
function findBox(view,id){const b=view.boxes.find(x=>x.id===id);must(b,'actual capacitor layout has box '+id);return b;}
function localProbePoint(view,f,currentFraction=f){
 const top=findBox(view,'top-plate'),bottom=findBox(view,'bottom-plate');
 const topY=top.bottom-2,bottomY=bottom.top+2;
 const left=top.left+2,right=top.right-2;
 must(right>left&&bottomY>topY,'actual visible plates provide finite probe geometry',{top,bottom});
 const dot=findBox(view,'probe-dot');
 const center={x:(dot.left+dot.right)/2,y:(dot.top+dot.bottom)/2};
 return{x:center.x,y:-(f-currentFraction)*(bottomY-topY)+center.y,gapPx:bottomY-topY,plateEdgeY:{top:topY,bottom:bottomY},paintedProbeCenter:center};
}
function screenPoint(local,snap){
 return{x:snap.rect.left+local.x*snap.rect.width/snap.view.width,
  y:snap.rect.top+local.y*snap.rect.height/snap.view.height};
}
async function hitTest(page,host,pt){
 return page.evaluate(({id,x,y})=>{
  const canvas=document.querySelector('[data-testid="'+id+'"]'),target=document.elementFromPoint(x,y);
  return{targetCanvas:target===canvas,targetTag:target?.tagName||null,targetTestId:target?.getAttribute('data-testid')||null,
    canvasCursor:canvas?getComputedStyle(canvas).cursor:null,hitCursor:target?getComputedStyle(target).cursor:null};
 },{id:canvasId(host),x:pt.x,y:pt.y});
}
async function installEvents(page,host){
 const id=canvasId(host);
 await page.evaluate(id=>{
  const canvas=document.querySelector('[data-testid="'+id+'"]');
  window.__e02ProbeCancel={pointer:[],touch:[]};
  for(const type of ['pointerdown','pointermove','gotpointercapture','pointerup','pointercancel','lostpointercapture'])
   document.addEventListener(type,e=>{
    if(e.target===canvas||canvas?.hasPointerCapture?.(e.pointerId))
     window.__e02ProbeCancel.pointer.push({type,trusted:e.isTrusted,pointerType:e.pointerType,pointerId:e.pointerId,
      targetCanvas:e.target===canvas,captured:canvas?.hasPointerCapture?.(e.pointerId)??false,x:e.clientX,y:e.clientY,
      buttons:e.buttons});
   },true);
  for(const type of ['touchstart','touchmove','touchend','touchcancel'])
   document.addEventListener(type,e=>{
    if(e.target===canvas||canvas?.contains(e.target))
     window.__e02ProbeCancel.touch.push({type,trusted:e.isTrusted,targetCanvas:e.target===canvas,
      touches:e.touches?.length??null,changed:e.changedTouches?.length??null});
   },true);
 },id);
}
async function trace(page){return page.evaluate(()=>window.__e02ProbeCancel||null);}
async function touch(cdp,type,id,pt){
 await cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pt?[{id,x:pt.x,y:pt.y,radiusX:4,radiusY:4,force:.8,rotationAngle:0}]:[]});
}
async function waitParamAndProbe(page,host,expected){
 const id=canvasId(host),controlId=paramId(host,'probeFracP');
 await page.waitForFunction(({id,controlId,expected})=>{
  const c=document.querySelector('[data-testid="'+id+'"]'),input=document.querySelector('[data-testid="'+controlId+'"]');
  try{const s=JSON.parse(c?.dataset.capacitorRendered||'null');return s&&input&&Math.abs(Number(input.value)-expected)<1e-9&&Math.abs(s.phiPV-200*expected)<1e-7&&s.t===0;}catch{return false;}
 },{id,controlId,expected},{timeout:10000});
}
async function screenshot(page,host,name){
 const c=await by(page,canvasId(host)).screenshot({animations:'disabled'}),full=await page.screenshot({animations:'disabled'});
 const safe=host+'-'+name,cp=safe+'.canvas.png',fp=safe+'.page.png';
 fs.writeFileSync(path.join(OUT,cp),c);fs.writeFileSync(path.join(OUT,fp),full);
 return{name,canvas:{file:cp,bytes:c.length,sha256:SHA(c)},page:{file:fp,bytes:full.length,sha256:SHA(full)},viewport:page.viewportSize()};
}
function sameCamera(a,b,label,tol=.0001){
 for(const key of ['scale','offsetX','offsetY','width','height'])close(a[key],b[key],tol,label+' '+key);
}
function watch(page,row,host,origin){
 page.on('pageerror',e=>row.errors.page.push(e.message));
 page.on('console',m=>{if(m.type()==='error')row.errors.console.push(m.text());});
 page.on('response',r=>{if(r.status()>=400)row.errors.http.push(r.status()+' '+r.url());});
 page.on('request',r=>{try{const u=new URL(r.url());if(['http:','https:'].includes(u.protocol)&&(host==='file'||u.origin!==new URL(origin).origin))row.errors.external.push(r.url());}
  catch{row.errors.external.push(r.url());}});
}
async function runHost(browser,host,url,origin){
 const row={host:host==='file'?'disconnected file:// standalone':'public Web',model:MODEL,preset:PRESET,status:'HOLD',
  errors:{page:[],console:[],http:[],external:[]},steps:{},screenshots:[],nativeTrace:null,standaloneSha256:null};
 let context,page,cdp;
 try{
  context=await browser.newContext({viewport:VIEW,deviceScaleFactor:1,hasTouch:true,isMobile:false,locale:'zh-CN',serviceWorkers:'block'});
  if(host==='file')await context.setOffline(true);
  if(host==='web'){
   await context.route('**/*',route=>{let u;try{u=new URL(route.request().url());}catch{row.errors.external.push(route.request().url());return route.abort();}
    if((u.protocol==='http:'||u.protocol==='https:')&&u.origin!==new URL(origin).origin){row.errors.external.push(u.href);return route.abort();}
    return route.continue();});
  }else{
   await context.route('**/*',route=>{let u;try{u=new URL(route.request().url());}catch{row.errors.external.push(route.request().url());return route.abort();}
    if(u.protocol==='http:'||u.protocol==='https:'){row.errors.external.push(u.href);return route.abort();}
    return route.continue();});
  }
  page=await context.newPage();page.setDefaultTimeout(15000);watch(page,row,host,origin);
  await page.goto(url,{waitUntil:'domcontentloaded',timeout:30000});
  if(host==='file'){
   must(/^file:/.test(page.url()),'standalone opened from actual file:// origin');
   await by(page,'singlefile-shell').waitFor({state:'visible',timeout:15000});
   await by(page,'sf-canvas').waitFor({state:'visible',timeout:15000});
  }else{
   await page.waitForFunction(model=>document.querySelector('[data-testid="app-shell"]')?.getAttribute('data-model-id')===model,MODEL,{timeout:20000});
   await by(page,'simulation-canvas').waitFor({state:'visible',timeout:15000});
  }
  const initial=await selectExactStock(page,host);
  row.steps.stock={rendered:initial.rendered,view:camera(initial.view),renderedSha256:stateSha(initial.rendered),probeFracP:await readParam(page,host,'probeFracP')};
  row.screenshots.push(await screenshot(page,host,'01-visible-stock'));
  if(POE_ONLY){
   const actualOverlay=page.locator(host==='web'?'[data-testid="poe-mask-overlay"]':'button').filter(host==='web'?{}:{hasText:'POE 预测阶段 · 点击揭晓观察'});
   const webButton=async()=>{
    if(!await by(page,'tools-menu').isVisible())await by(page,'btn-tools-menu').click();
    const b=by(page,'btn-poe-mask');await b.waitFor({state:'visible'});return b;
   };
   const toggleOn=host==='web'?await webButton():page.getByRole('button',{name:'POE 遮罩',exact:true});
   must(await toggleOn.count()===1&&await toggleOn.isVisible(),'one actual POE toggle',{host});
   assert.equal(await actualOverlay.isVisible(),false,host+' fresh stock is not masked');
   await toggleOn.click();
   await actualOverlay.waitFor({state:'visible'});
   if(host==='web'&&await by(page,'tools-menu').isVisible())await by(page,'btn-tools-menu').click();
   const masked=await read(page,host);
   assert.deepEqual(masked.rendered,initial.rendered,host+' activating mask does not change capacitor observation');
   const local=localProbePoint(masked.view,.5),basePt=screenPoint(local,masked);
   const hit=await page.evaluate(({point,host})=>{
    const t=document.elementFromPoint(point.x,point.y);
    const reveal=[...document.querySelectorAll('button')].find(e=>e.textContent.trim()==='POE 预测阶段 · 点击揭晓观察');
    const mask=host==='web'?document.querySelector('[data-testid="poe-mask-overlay"]'):reveal?.parentElement;
    return{inside:!!mask&&mask.contains(t),revealButton:!!reveal&&reveal.contains(t),point};
   },{point:basePt,host});
   must(hit.inside&&!hit.revealButton,host+' actual overlay intercepts old probe point without activating reveal',hit);
   await page.evaluate(host=>{
    window.__e02PoeEvents=[];for(const ev of ['pointerdown','pointermove','pointerup'])document.addEventListener(ev,e=>{
     const reveal=[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='POE 预测阶段 · 点击揭晓观察');
     const el=host==='web'?document.querySelector('[data-testid="poe-mask-overlay"]'):reveal?.parentElement;
     if(el&&el.contains(e.target))window.__e02PoeEvents.push({type:e.type,trusted:e.isTrusted,pointer:e.pointerType,x:e.clientX,y:e.clientY,buttons:e.buttons});
    },true);
   },host);
   const dest=screenPoint(localProbePoint(masked.view,.60,.5),masked);
   await page.mouse.move(basePt.x,basePt.y);await page.mouse.down();
   try{await page.mouse.move(dest.x,dest.y,{steps:6});}finally{await page.mouse.up();}
   const protectedState=await read(page,host);
   assert.deepEqual(protectedState.rendered,masked.rendered,host+' masked actual native drag cannot change P or physics');
   assert.deepEqual(camera(protectedState.view),camera(masked.view),host+' this masked pointer drag does not pan the camera');
   const events=await page.evaluate(()=>window.__e02PoeEvents);
   must(events.some(e=>e.type==='pointerdown'&&e.trusted)&&events.some(e=>e.type==='pointermove'&&e.trusted&&e.buttons>0),
    host+' actual trusted pressed motion reached the real prediction overlay',{events});
   row.screenshots.push(await screenshot(page,host,'02-masked-P'));
   if(host==='web'){await (await webButton()).click();if(await by(page,'tools-menu').isVisible())await by(page,'btn-tools-menu').click();}
   else await actualOverlay.click();
   await actualOverlay.waitFor({state:'hidden'});
   const revealed=await read(page,host);
   assert.deepEqual(revealed.rendered,masked.rendered,host+' revealing same observation preserves t=0, fields and P');
   const start=screenPoint(localProbePoint(revealed.view,.5),revealed),end=screenPoint(localProbePoint(revealed.view,.60,.5),revealed);
   const canvas=await hitTest(page,host,start);must(canvas.targetCanvas,'reveal restores the actual canvas hit route',{host,canvas});
   await page.mouse.move(start.x,start.y);await page.mouse.down();
   try{await page.mouse.move(end.x,end.y,{steps:8});}finally{await page.mouse.up();}
   await waitParamAndProbe(page,host,.60);
   const edited=await read(page,host);
   assertIndependentPhysics(edited.rendered,.60,host+' after actual revealed probe drag');
   for(const k of ['chargeNC','voltageV','fieldEy','storedEnergyUJ','t'])assert.equal(edited.rendered[k],revealed.rendered[k],host+' preserves '+k);
   assert.deepEqual(camera(edited.view),camera(revealed.view),host+' revealed probe edits observation, not camera');
   row.screenshots.push(await screenshot(page,host,'03-revealed-P-edited'));
   must(row.errors.page.length===0&&row.errors.console.length===0&&row.errors.external.length===0&&row.errors.http.length===0,host+' no browser/external errors',row.errors);
   row.steps.poe={hit,events,before:masked.rendered.phiPV,afterMaskedDrag:protectedState.rendered.phiPV,afterRevealEdit:edited.rendered.phiPV};
   row.status='PASS_SCOPED_E02_NATIVE_POE_'+host.toUpperCase();
   return row;
  }
  if(OIL_ONLY){
   await ensurePanel(page,host);
   if(host==='web')await ensureWebLayersExpanded(page);
   const panel=by(page,host==='web'?'right-control-panel':'sf-parameter-panel');
   const control=panel.getByRole('checkbox',{name:'开启密立根油滴',exact:true});
   must(await control.count()===1&&await control.isVisible()&&await control.isEnabled(),'one real enabled Oil toggle is visible',{host});
   assert.equal(await control.isChecked(),false,host+' exact starting toggle state is false');
   must(!initial.view.boxes.some(b=>b.id==='drop-dot'),host+' disabled stock has no painted oil drop');
   await control.evaluate(el=>{window.__e02OilEvents=[];for(const type of ['click','change'])el.addEventListener(type,e=>window.__e02OilEvents.push({type,trusted:e.isTrusted,checked:e.target.checked}));});
   const sameKeys=['t','referenceChargeNC','chargeNC','voltageV','capacitancePF','fieldEy','phiPV','phiBottomV','phiTopV','storedEnergyUJ','distanceMm','sourceVoltageU0','areaRatioS','dielectricEr'];
   const pre=Object.fromEntries(sameKeys.map(k=>[k,initial.rendered[k]]));
   const history=[];
   for(const enabled of [true,false]){
    await control.click();
    await page.waitForFunction(({id,enabled})=>{const c=document.querySelector('[data-testid="'+id+'"]');try{
     const x=JSON.parse(c.dataset.capacitorRendered),v=JSON.parse(c.dataset.capacitorView);
     return x.oilDropEnabled===enabled&&v.boxes.some(b=>b.id==='drop-dot')===enabled;
    }catch{return false;}},{id:canvasId(host),enabled},{timeout:8000});
    const now=await read(page,host);
    assert.equal(await control.isChecked(),enabled,host+' live boolean input agrees with rendered state');
    assertIndependentPhysics({...now.rendered,oilDropEnabled:false},.5,host+' oil switch preserves stage physics');
    assert.deepEqual(Object.fromEntries(sameKeys.map(k=>[k,now.rendered[k]])),pre,host+' t=0 and all plate/probe observables preserved');
    const box=now.view.boxes.find(b=>b.id==='drop-dot');
    if(enabled){
     const top=findBox(now.view,'top-plate'),bottom=findBox(now.view,'bottom-plate');
     const y=(box.top+box.bottom)/2;
     must(y>top.bottom&&y<bottom.top,host+' actual modeled drop paints between plates',{y,top,bottom});
    }
    history.push({enabled,paintedDrop:Boolean(box),plateInvariant:pre,box:box||null});
    row.screenshots.push(await screenshot(page,host,enabled?'02-oil-enabled':'03-oil-disabled'));
   }
   const events=await page.evaluate(()=>window.__e02OilEvents);
   assert.deepEqual(events.filter(e=>e.type==='change').map(e=>[e.trusted,e.checked]),[[true,true],[true,false]],host+' native user change events match both toggles');
   must(row.errors.page.length===0&&row.errors.console.length===0&&row.errors.external.length===0&&row.errors.http.length===0,host+' no browser/external errors',row.errors);
   row.steps.oilToggle={history,events};
   row.status='PASS_SCOPED_E02_NATIVE_OIL_TOGGLE_'+host.toUpperCase();
   return row;
  }
  await installEvents(page,host);

  // 1. Real authored oilDrop/P-probe layer hide; geometry and observation remain physical, not a reset.
  const beforeHide=await read(page,host),fracBeforeHide=await readParam(page,host,'probeFracP');
  const hidden=await setProbeLayer(page,host,false);
  assert.deepEqual(hidden.rendered,beforeHide.rendered,host+' hiding the P-probe layer preserves complete physical readback');
  close(await readParam(page,host,'probeFracP'),fracBeforeHide,1e-12,host+' hide does not edit probe fraction');
  assertIndependentPhysics(hidden.rendered,fracBeforeHide,host+' after layer hide');
  row.steps.layerHide={checkbox:'oilDrop',viewBefore:camera(beforeHide.view),viewAfter:camera(hidden.view),
   probeDotBefore:true,probeDotAfter:false,physicalStateSha256:stateSha(hidden.rendered),
   hiddenLayerStillHasObservationReadout:typeof hidden.rendered.phiPV==='number'};

  // At the former live marker, an actual native drag must be treated only as background camera input.
  const formerLocal=localProbePoint(beforeHide.view,fracBeforeHide),formerScreen=screenPoint(formerLocal,hidden);
  const startHit=await hitTest(page,host,formerScreen);
  must(startHit.targetCanvas&&startHit.canvasCursor!=='pointer','hidden probe position is a real canvas background point, not a live handle or overlay',startHit);
  await page.mouse.move(formerScreen.x,formerScreen.y);await page.waitForTimeout(60);
  const hoverHit=await hitTest(page,host,formerScreen);
  must(hoverHit.targetCanvas&&hoverHit.canvasCursor!=='pointer','hidden former-probe hover no longer resolves to a probe handle',hoverHit);
  const dx=24,dy=12,end={x:formerScreen.x+dx,y:formerScreen.y+dy};
  must(end.x<hidden.rect.right-3&&end.y<hidden.rect.bottom-3,'hidden background drag stays within actual canvas bounds',{formerScreen,end,rect:hidden.rect});
  await page.mouse.down();
  try{await page.mouse.move(end.x,end.y,{steps:8});}finally{await page.mouse.up();}
  await page.waitForFunction(({id,x,y})=>{try{const v=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.capacitorView||'null');
   return v&&(Math.abs(v.offsetX-x)>2||Math.abs(v.offsetY-y)>2);}catch{return false;}},
   {id:canvasId(host),x:hidden.view.offsetX,y:hidden.view.offsetY},{timeout:8000});
  const hiddenPan=await read(page,host),hiddenFrac=await readParam(page,host,'probeFracP');
  assert.deepEqual(hiddenPan.rendered,hidden.rendered,host+' hidden-layer former-probe drag changes only the camera, not physical input/readout');
  close(hiddenFrac,fracBeforeHide,1e-12,host+' hidden-layer former-probe drag leaves probe fraction unchanged');
  assertIndependentPhysics(hiddenPan.rendered,fracBeforeHide,host+' hidden-layer camera pan');
  close(hiddenPan.view.offsetX,hidden.view.offsetX+dx,2,host+' hidden-layer drag independently measured horizontal background pan');
  close(hiddenPan.view.offsetY,hidden.view.offsetY+dy,2,host+' hidden-layer drag independently measured vertical background pan');
  const afterHiddenTrace=await trace(page);
  must(afterHiddenTrace.pointer.some(e=>e.type==='pointerdown'&&e.trusted&&e.pointerType==='mouse'&&e.targetCanvas),
   host+' hidden-layer camera pan starts with trusted canvas pointer');
  must(afterHiddenTrace.pointer.some(e=>e.type==='gotpointercapture'&&e.trusted&&e.pointerType==='mouse'),
   host+' hidden-layer background camera gets true pointer capture');
  must(afterHiddenTrace.pointer.some(e=>e.type==='pointermove'&&e.trusted&&e.pointerType==='mouse'&&e.captured&&e.targetCanvas),
   host+' hidden-layer drag is actually captured by canvas');
  row.steps.hiddenProbeNoOp={formerProbePoint:formerScreen,local:formerLocal,hoverHit,
   backgroundCameraPan:{dx,dy,before:camera(hidden.view),after:camera(hiddenPan.view),actualEvents:true},
   probeFracPBefore:fracBeforeHide,probeFracPAfter:hiddenFrac,phiPAfter:hiddenPan.rendered.phiPV,
   physicalStateSha256:stateSha(hiddenPan.rendered),renderedReadbackUnchanged:true,
   initialHitTest:startHit};
  row.screenshots.push(await screenshot(page,host,'02-hidden-layer-background-pan'));

  // 2. Restore exactly the authored layer; the same single closed stock remains in place.
  const shown=await setProbeLayer(page,host,true);
  assert.deepEqual(shown.rendered,hiddenPan.rendered,host+' showing P probe layer does not alter physical parameters');
  const fracShown=await readParam(page,host,'probeFracP');close(fracShown,.5,1e-12,host+' shown probe starts from committed value');
  const probeLocal=localProbePoint(shown.view,fracShown),probeScreen=screenPoint(probeLocal,shown);
  const visibleHit=await hitTest(page,host,probeScreen);
  must(visibleHit.targetCanvas,'visible probe point hits the real canvas',{visibleHit});
  await page.mouse.move(probeScreen.x,probeScreen.y);await page.waitForTimeout(80);
  const hover=await hitTest(page,host,probeScreen);
  assert.equal(hover.canvasCursor,'pointer',host+' visible oilDrop layer rearms actual P-probe drag hit',{hover,probeLocal,probeScreen});
  row.steps.layerShow={checkbox:'oilDrop',probeDotRestored:true,probeScreen,probeLocal,hit:visibleHit,
   actualHoverCursor:await by(page,canvasId(host)).evaluate(el=>getComputedStyle(el).cursor),
   probeFracP:fracShown,physicalStateSha256:stateSha(shown.rendered)};
  row.screenshots.push(await screenshot(page,host,'03-shown-layer-probe-hit'));

  // 3. Trusted one-contact probe move, then actual CDP touchCancel. The completed edit is retained.
  const current=await read(page,host),start=screenPoint(localProbePoint(current.view,.5),current);
  const mid=screenPoint(localProbePoint(current.view,.55,.5),current),last=screenPoint(localProbePoint(current.view,.60,.5),current);
  const beforeTouch=current.rendered,beforeTouchParam=await readParam(page,host,'probeFracP');
  close(beforeTouchParam,.5,1e-12,host+' cancellation starts at stock probe fraction');
  const targetHit=await hitTest(page,host,start);must(targetHit.targetCanvas,'native touch starts on actual painted probe canvas point',targetHit);
  cdp=await context.newCDPSession(page);
  await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});
  const cdpTouchId=63;
  await touch(cdp,'touchStart',cdpTouchId,start);
  await page.waitForFunction(id=>window.__e02ProbeCancel?.pointer?.some(e=>e.type==='pointerdown'&&e.trusted&&e.pointerType==='touch'&&e.targetCanvas),canvasId(host),{timeout:8000});
  const afterDown=await read(page,host);
  assert.deepEqual(afterDown.rendered,beforeTouch,host+' touch start alone does not edit E02 physics');
  const downTrace=await trace(page);
  const down=downTrace.pointer.find(e=>e.type==='pointerdown'&&e.trusted&&e.pointerType==='touch'&&e.targetCanvas);
  must(down&&Number.isFinite(down.pointerId),'actual browser PointerEvent yields an independently observed touch pointerId',{down});
  const pointerId=down.pointerId;
  row.steps.touchStart={cdpTouchId,pointerId,screen:start,targetHit,actualTrustedPointerDown:true,renderedStateSha256:stateSha(beforeTouch)};

  await touch(cdp,'touchMove',cdpTouchId,mid);
  await waitParamAndProbe(page,host,.55);
  const afterMeaningfulMove=await read(page,host),midParam=await readParam(page,host,'probeFracP');
  close(midParam,.55,1e-9,host+' first intentional native probe movement snaps to 0.55');
  assertIndependentPhysics(afterMeaningfulMove.rendered,.55,host+' after first probe move');
  close(afterMeaningfulMove.rendered.chargeNC,beforeTouch.chargeNC,1e-9,host+' first probe move conserves capacitor charge');
  close(afterMeaningfulMove.rendered.voltageV,beforeTouch.voltageV,1e-9,host+' first probe move preserves source voltage');
  close(afterMeaningfulMove.rendered.fieldEy,beforeTouch.fieldEy,1e-9,host+' first probe move preserves plate field');
  close(afterMeaningfulMove.rendered.storedEnergyUJ,beforeTouch.storedEnergyUJ,1e-9,host+' first probe move preserves stored energy');
  const captureState=await by(page,canvasId(host)).evaluate((el,id)=>({held:el.hasPointerCapture(id),pointerId:id}),pointerId);
  const afterMoveTrace=await trace(page);
  const movedCapture=afterMoveTrace.pointer.some(e=>e.type==='pointermove'&&e.trusted&&e.pointerType==='touch'&&e.pointerId===pointerId&&
    e.targetCanvas&&e.captured&&Math.hypot(e.x-start.x,e.y-start.y)>=4);
  must(movedCapture&&captureState.held,host+' checks the actual independently identified pointer capture only after meaningful movement',{captureState,movedCapture});
  must(afterMoveTrace.pointer.some(e=>e.type==='gotpointercapture'&&e.trusted&&e.pointerId===pointerId&&e.targetCanvas),
   host+' real probe pointer obtains capture on the model canvas',{pointerId});
  row.steps.meaningfulTouchMove={pointerId,cdpTouchId,start,mid,probeFracP:midParam,phiPV:afterMeaningfulMove.rendered.phiPV,
   captureCheckedAfterEdit:captureState,gotCapture:true,measuredCapturedMove:movedCapture,
   independentPhysics:assertIndependentPhysics(afterMeaningfulMove.rendered,.55,host+' first touch move')};

  await touch(cdp,'touchMove',cdpTouchId,last);
  await waitParamAndProbe(page,host,.60);
  const lastCommitted=await read(page,host),lastCommittedParam=await readParam(page,host,'probeFracP');
  close(lastCommittedParam,.60,1e-9,host+' final pre-cancel observation commits to 0.60');
  assertIndependentPhysics(lastCommitted.rendered,.60,host+' last committed probe observation before cancel');
  const beforeCancelSha=stateSha(lastCommitted.rendered);
  await touch(cdp,'touchCancel',cdpTouchId,null);
  await page.waitForFunction(({id,pointerId})=>{
   const e=window.__e02ProbeCancel?.pointer||[];
   return e.some(x=>x.type==='pointercancel'&&x.trusted&&x.pointerId===pointerId)&&
     e.some(x=>x.type==='lostpointercapture'&&x.trusted&&x.pointerId===pointerId);
  },{id:canvasId(host),pointerId},{timeout:10000});
  await page.waitForTimeout(100);const afterCancel=await read(page,host),afterCancelParam=await readParam(page,host,'probeFracP');
  assert.deepEqual(afterCancel.rendered,lastCommitted.rendered,host+' cancellation preserves last committed physical observation; no rollback is expected');
  assert.equal(stateSha(afterCancel.rendered),beforeCancelSha,host+' cancellation retains exact SHA of last committed rendered state');
  close(afterCancelParam,.60,1e-9,host+' canceled pointer leaves final P fraction at last committed 0.60');
  const cancelTrace=await trace(page);
  const cancelEvent=cancelTrace.pointer.findIndex(e=>e.type==='pointercancel'&&e.trusted&&e.pointerId===pointerId);
  const lostEvent=cancelTrace.pointer.findIndex(e=>e.type==='lostpointercapture'&&e.trusted&&e.pointerId===pointerId);
  must(cancelEvent>=0&&lostEvent>cancelEvent,host+' trusted pointercancel is followed by a distinct trusted lostpointercapture',{cancelEvent,lostEvent});
  must(cancelTrace.touch.some(e=>e.type==='touchcancel'&&e.trusted&&e.targetCanvas),
   host+' actual browser TouchEvent touchcancel is trusted and targeted at model canvas',{touch:cancelTrace.touch});
  const released=await by(page,canvasId(host)).evaluate((el,id)=>!el.hasPointerCapture(id),pointerId);
  must(released,host+' browser canvas no longer holds canceled actual pointer',{pointerId});
  assertIndependentPhysics(afterCancel.rendered,.60,host+' after touchcancel, last committed readout retained');
  await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:false});
  const committedCoords=screenPoint(localProbePoint(afterCancel.view,.60),afterCancel);
  await page.mouse.move(committedCoords.x,committedCoords.y);await page.waitForTimeout(80);
  const rearmed=await hitTest(page,host,committedCoords);
  assert.equal(rearmed.canvasCursor,'pointer',host+' P handle is live again after cancel/lost-capture cleanup',{rearmed,committedCoords});
  close(await readParam(page,host,'probeFracP'),.60,1e-9,host+' rearmed handle still reads last committed P value');
  row.steps.touchCancel={cdpType:'touchCancel',cdpTouchId,pointerId,afterMeaningfulChange:true,
   trustedPointerCancel:cancelEvent>=0,trustedTouchCancel:cancelTrace.touch.some(e=>e.type==='touchcancel'&&e.trusted&&e.targetCanvas),
   distinctLostPointerCapture:lostEvent>cancelEvent,pointerReleased:released,probeFracBeforeCancel:lastCommittedParam,
   probeFracAfterCancel:afterCancelParam,phiPAfterCancel:afterCancel.rendered.phiPV,lastCommittedStateSha256:beforeCancelSha,
   statePreserved:true,handleRearmed:rearmed,independentPhysics:assertIndependentPhysics(afterCancel.rendered,.60,host+' after cancel')};
  row.screenshots.push(await screenshot(page,host,'04-after-touchcancel-last-commit'));
  row.nativeTrace=cancelTrace;
  must(row.errors.page.length===0&&row.errors.console.length===0,'no browser page/console errors',row.errors);
  must(row.errors.external.length===0&&row.errors.http.length===0,'no external/network HTTP requests',{external:row.errors.external,http:row.errors.http});
  row.status='PASS_SCOPED_E02_OILPROBE_LAYER_HIDE_SHOW_AND_NATIVE_CANCEL_'+host.toUpperCase();
 }catch(error){
  row.status='HOLD';row.error=String(error?.stack||error);
  try{row.nativeTrace=await trace(page);}catch{}
  try{row.failure=await read(page,host);}catch{}
  try{row.failureScreenshot=await screenshot(page,host,'failure');}catch{}
 }finally{
  if(cdp)await cdp.detach().catch(()=>{});
  if(context)await context.close().catch(()=>{});
 }
 return row;
}
fs.mkdirSync(OUT,{recursive:true});
let browser,server,standaloneHtml;
try{
 verifySources();
 if(report.errors.length)throw new Error(report.errors.join('\n'));
 if(!ARGS['offline-html'])throw new Error('Required --offline-html exact R309 single-file export was not supplied.');
 standaloneHtml=path.resolve(ARGS['offline-html']);
 if(!fs.existsSync(standaloneHtml)||!fs.statSync(standaloneHtml).isFile())throw new Error('Exact offline standalone HTML missing: '+standaloneHtml);
 const html=fs.readFileSync(standaloneHtml);report.standalone={path:standaloneHtml,bytes:html.length,sha256:SHA(html),origin:'file://; offline network blocked'};
 report.exportSha256=report.standalone.sha256;
 report.webBuild=verifyWebBuild();
 if(report.webBuild.status!=='VERIFIED')throw new Error('exact prebuilt public Web dist provenance is not verified: '+JSON.stringify(report.webBuild));
 const started=await startDistServer();server=started.server;report.webOrigin=started.origin;
 browser=await launchBrowser();report.browser=browser.version();
 const webUrl=new URL('/PhysForge/',report.webOrigin);webUrl.searchParams.set('model',MODEL);webUrl.searchParams.set('audit','direct-e02-probe-layer-cancel');
 const fileUrl=pathToFileURL(standaloneHtml).href;
 const [web,file]=await Promise.all([runHost(browser,'web',webUrl.href,report.webOrigin),runHost(browser,'file',fileUrl,report.webOrigin)]);
 report.hostClaims={web:web.status.startsWith('PASS'),file:file.status.startsWith('PASS')};
 report.hosts=[web,file];
 report.status=report.hostClaims.web&&report.hostClaims.file?PASS:'HOLD';
}catch(error){report.status='HOLD';report.errors.push(String(error?.stack||error));}
finally{
 if(browser)await browser.close().catch(()=>{});
 if(server)await new Promise(resolve=>server.close(resolve));
 report.completedAt=new Date().toISOString();
 const rp=path.join(OUT,'report.json');fs.writeFileSync(rp,JSON.stringify(report,null,2)+'\n');
 fs.writeFileSync(path.join(OUT,'report.sha256'),SHA(fs.readFileSync(rp))+'  report.json\n');
 console.log(JSON.stringify({status:report.status,source:SOURCE_COMMIT,product:PRODUCT_SOURCE,
  standalone:report.standalone,webBuild:report.webBuild,hosts:report.hosts.map(h=>({host:h.host,status:h.status,error:h.error,
   poe:h.steps.poe,oilToggle:h.steps.oilToggle,layerHide:h.steps.layerHide,hiddenProbeNoOp:h.steps.hiddenProbeNoOp,layerShow:h.steps.layerShow,
   meaningfulTouchMove:h.steps.meaningfulTouchMove,touchCancel:h.steps.touchCancel})),errors:report.errors},null,2));
}
if(report.status!==PASS)process.exitCode=1;
