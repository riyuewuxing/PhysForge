import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

// W02 native geometry-only delta: real trusted touch against the model-local
// slit-separation handle, then actual layer and post-t=0 lock checks.
// Classroom scalar-acoustic FDTD analogy only; one exact stock, no extrapolation.
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const MODEL='wave-2d-ripple-fdtd', PRESET='fdtd-double-slit-fast';
const OUT=path.resolve(ROOT,'artifacts/dot-direct-w02-native-geometry');
const DIST=path.resolve(ROOT,'apps/web/dist');
const SOURCE=(process.env.GITHUB_SHA||execFileSync('git',['rev-parse','HEAD'],{cwd:ROOT,encoding:'utf8'}).trim()).trim();
const PRODUCT=(process.env.PHYSFORGE_PRODUCT_SHA||SOURCE).trim();
const SHA=b=>createHash('sha256').update(b).digest('hex');
const SOURCES=[
  'simulations/wave-2d-ripple-fdtd/PHYSICS_SPEC.md',
  'simulations/wave-2d-ripple-fdtd/engine.ts',
  'simulations/wave-2d-ripple-fdtd/plugin.ts',
  'simulations/wave-2d-ripple-fdtd/presets.ts',
  'apps/web/src/components/SimulationStage.tsx',
  'apps/singlefile-exporter/src/SingleFileApp.tsx',
  'packages/sim-sdk/src/visualKit.ts',
  'scripts/audit-dot-direct-w02-native-geometry.mjs'
];
const report={
  schema:'physforge.dot-direct.w02-native-geometry.v1',
  scope:'One exact safe valid stock fdtd-double-slit-fast in Web and disconnected file://. Genuine trusted native touch on the W02 slit-separation handle from d=30 to d=34; independent aperture recomputation; actual waveField hide and nonzero-time lock gates.',
  sourceCommit:SOURCE,productSource:PRODUCT,model:MODEL,preset:PRESET,
  claim:'Scoped native geometry interaction only; not whole W02 or formal V4/A-G acceptance.',
  sourceFiles:[],sourceContract:null,build:null,browser:null,exports:[],hosts:[],errors:[],
  reusedEvidence:['R147/R152 model-local geometry and refraction edits','R182 invalid-overlap rejection/recovery','R193/R198 finite-window wave evidence and Web camera','R196/R199 disconnected camera gestures','R249 Web+file source scalars and finite receiver; not repeated'],
  limitations:[
    'Only the fdtd-double-slit-fast valid double-slit stock is exercised; no transfer to the other five presets or single-slit, obstacle, or refraction modes.',
    'No wave propagation replay is performed here; one actual UI single-step is used solely to prove the time gate.',
    'The viewport is 1440x900 CSS px; compact, large, fullscreen, 4K, print, physical touchscreen, and device acceptance remain NOT_RUN.',
    'No far-field peak-spacing, convergence, energy-flux, or steady-state claim; the model is a classroom scalar acoustic-wave FDTD analogy.'
  ],
  openGates:['Parent owns exact product build/artifact run and visual review.','Other W02 mode/preset role coverage and remaining applicable presentation gates remain open.']
};
fs.mkdirSync(OUT,{recursive:true});
for(const rel of SOURCES){
  const f=path.join(ROOT,rel);
  if(!fs.existsSync(f)){report.errors.push('missing source '+rel);continue;}
  const b=fs.readFileSync(f);
  report.sourceFiles.push({path:rel,bytes:b.length,sha256:SHA(b)});
}
if(!/^[0-9a-f]{40}$/i.test(SOURCE)||!/^[0-9a-f]{40}$/i.test(PRODUCT))report.errors.push('source/product must be full Git SHAs');

const by=(p,id)=>p.getByTestId(id);
const canvasId=file=>file?'sf-canvas':'simulation-canvas';
const read=async(p,file)=>by(p,canvasId(file)).evaluate(el=>({
  r:JSON.parse(el.dataset.rippleRendered||'null'),
  view:JSON.parse(el.dataset.rippleView||'null'),
  rect:el.getBoundingClientRect().toJSON(),
  buffer:[el.width,el.height]
}));
const sync=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const near=(a,e,t,label)=>assert.ok(Number.isFinite(a)&&Math.abs(a-e)<=t,label+': got '+a+', expected '+e+' ± '+t);

function expectedApertures(width,sep){
  // Independent integer-grid derivation from authored center J=75:
  // first = round(75-(a-1)/2-d/2), second = first+d.
  const first=Math.round(75-(width-1)/2-sep/2);
  return [first,first+sep].map(j=>({firstJ:j,lastJ:j+width-1,centerJ:j+(width-1)/2,widthCells:width}));
}
function assertApertures(state,sep,label){
  const expected=expectedApertures(5,sep),actual=state.geometry?.apertures;
  assert.equal(state.geometry?.valid,true,label+' actual geometry valid');
  assert.equal(state.geometry?.separationCells,sep,label+' authored separation matches rendered geometry');
  assert.equal(state.geometry?.widthCells,5,label+' authored aperture width');
  assert.equal(actual?.length,2,label+' two physically distinct openings');
  for(let i=0;i<2;i++){
    const a=actual[i],e=expected[i];
    for(const k of ['firstJ','lastJ','centerJ','widthCells'])near(a[k],e[k],0,label+' aperture '+i+' '+k);
  }
  return {expected,actual};
}
function assertT0(sample,label,sep=30){
  const r=sample.r;assert.ok(r,label+' real rendered W02 dataset');
  assert.equal(r.mode,'double-slit',label+' actual double-slit mode');
  for(const [k,v] of Object.entries({wavelengthCells:10,waveSpeed:2,amplitude:1,slitSepCells:sep,slitWidthCells:5}))
    near(r[k],v,0,label+' authored '+k);
  assert.equal(r.fieldTime,0,label+' exact physical t=0');
  assert.equal(r.stepsRun,0,label+' no hidden solver steps');
  assertApertures(r,sep,label);
  assert.ok(sample.view&&Number.isFinite(sample.view.scale)&&sample.view.scale>0,label+' actual canvas viewport');
  assert.ok(sample.rect.width>0&&sample.rect.height>0,label+' actual canvas CSS rect');
  return r;
}
async function waitForParams(p,file,sep,label){
  await p.waitForFunction(({id,sep})=>{
    const r=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.rippleRendered||'null');
    return r?.mode==='double-slit'&&Number(r.slitSepCells)===sep&&Number(r.fieldTime)===0&&Number(r.stepsRun)===0;
  },{id:canvasId(file),sep},{timeout:14000}).catch(e=>{throw Error(label+' exact t=0 geometry readback failed: '+e);});
  return read(p,file);
}
function worldToPage(sample,world){
  const v=sample.view,r=sample.rect;
  const ppm=Math.max(1e-6,Math.min(Math.max(1,v.width),Math.max(1,v.height))*.24*Math.max(1e-6,v.scale));
  const ox=v.width*.45+(Number(v.offsetX)||0),oy=v.height*.5+(Number(v.offsetY)||0);
  const local={x:ox+world.x*ppm,y:oy-world.y*ppm};
  const page={x:r.left+local.x,y:r.top+local.y};
  assert.ok(local.x>=0&&local.y>=0&&local.x<r.width&&local.y<r.height,'actual W02 handle coordinate lies inside canvas');
  assert.ok(page.x>=0&&page.y>=0&&page.x<1440&&page.y<900,'actual W02 handle coordinate lies inside viewport');
  return {world,local,page,ppm,viewport:{width:v.width,height:v.height,scale:v.scale,offsetX:v.offsetX,offsetY:v.offsetY},canvasRect:r};
}
function geometryGesture(sample,targetSep,label){
  const r=sample.r,apps=r.geometry.apertures;
  assert.equal(apps?.length,2,label+' two apertures before gesture');
  const wallX=(68-68)*.05;
  const startY=(75-apps[0].centerJ)*.05;
  const otherY=(75-apps[1].centerJ)*.05;
  const midpoint=(startY+otherY)/2;
  const desiredY=midpoint+(targetSep/2)*.05;
  assert.notEqual(Math.abs(startY-midpoint),Math.abs(desiredY-midpoint),label+' drag changes discrete separation');
  return {
    start:worldToPage(sample,{x:wallX-.5,y:startY}),
    end:worldToPage(sample,{x:wallX-.5,y:desiredY}),
    midpoint,desiredY,
    target:'W02 native slit-sep G handle, requiredLayer=waveField'
  };
}
async function visibleCanvasHit(p,file,point,label){
  const result=await p.evaluate(({x,y,id})=>{
    const hit=document.elementFromPoint(x,y),canvas=document.querySelector('[data-testid="'+id+'"]');
    return {isCanvas:hit===canvas,tag:hit?.tagName??null,testId:hit instanceof HTMLElement?hit.dataset.testid??null:null,
      className:hit instanceof HTMLElement?String(hit.className).slice(0,120):null};
  },{x:point.page.x,y:point.page.y,id:canvasId(file)});
  assert.equal(result.isCanvas,true,label+' native event point resolves to actual canvas, not a DOM overlay');
  return result;
}
async function installTouchTrace(p,file){
  await by(p,canvasId(file)).evaluate(el=>{
    window.__w02NativeTouchTrace=[];
    for(const type of ['pointerdown','pointermove','pointerup','pointercancel'])el.addEventListener(type,e=>{
      window.__w02NativeTouchTrace.push({type,isTrusted:e.isTrusted,pointerType:e.pointerType,pointerId:e.pointerId,
        clientX:e.clientX,clientY:e.clientY,targetCanvas:e.target===el});
    },true);
  });
}
async function dispatchTrustedTouchDrag(p,start,end,label){
  const cdp=await p.context().newCDPSession(p);
  const touch=(point)=>({x:point.page.x,y:point.page.y,id:17,radiusX:4,radiusY:4,force:.8});
  try{
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[touch(start)]});
    await p.waitForTimeout(50);
    for(let i=1;i<=8;i++){
      const f=i/8;
      await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[touch({
        page:{x:start.page.x+(end.page.x-start.page.x)*f,y:start.page.y+(end.page.y-start.page.y)*f}
      })]});
      await p.waitForTimeout(20);
    }
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await p.waitForTimeout(250);
  }finally{await cdp.detach().catch(()=>{});}
  const trace=await p.evaluate(()=>window.__w02NativeTouchTrace||[]);
  const downs=trace.filter(x=>x.type==='pointerdown'),moves=trace.filter(x=>x.type==='pointermove'),ups=trace.filter(x=>x.type==='pointerup');
  for(const [name,items] of [['pointerdown',downs],['pointermove',moves],['pointerup',ups]]){
    assert.ok(items.some(x=>x.isTrusted&&x.pointerType==='touch'&&x.targetCanvas),label+' actual trusted touch '+name+' delivered to canvas');
  }
  return trace;
}
async function screenshot(p,file,host,phase){
  const bytes=await p.screenshot({animations:'disabled'});
  const name=host+'-'+phase+'.png';fs.writeFileSync(path.join(OUT,name),bytes);
  return {file:name,bytes:bytes.length,sha256:SHA(bytes),viewport:p.viewportSize()};
}
function watch(p,row,file,origin){
  p.on('pageerror',e=>row.errors.push('pageerror: '+e.message));
  p.on('console',m=>{if(m.type()==='error')row.errors.push('console: '+m.text());});
  p.on('request',q=>{if(/^https?:\/\//.test(q.url())&&(file||new URL(q.url()).origin!==origin))row.network.push(q.url());});
  p.on('response',r=>{if(r.status()>=400)row.errors.push(r.status()+' '+r.url());});
}
async function open(browser,file,origin,exported,row){
  const context=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',offline:file,hasTouch:true});
  const p=await context.newPage();p.setDefaultTimeout(18000);watch(p,row,file,origin);
  if(file){
    assert.ok(exported?.url,'exact standalone fixture exported');
    await p.goto(exported.url,{waitUntil:'domcontentloaded'});
    await by(p,'singlefile-shell').waitFor({state:'visible'});
    await by(p,'sf-canvas').waitFor({state:'visible'});
    assert.match(p.url(),/^file:/,'actual disconnected standalone file origin');
  }else{
    await p.goto(origin+'/PhysForge/?model='+encodeURIComponent(MODEL),{waitUntil:'domcontentloaded'});
    await p.waitForFunction(model=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===model,MODEL,{timeout:20000});
    await by(p,'preset-select').selectOption(PRESET);
  }
  await p.waitForFunction(id=>{
    const r=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.rippleRendered||'null');
    return r?.mode==='double-slit'&&r.wavelengthCells===10&&r.waveSpeed===2&&r.amplitude===1&&
      r.slitSepCells===30&&r.slitWidthCells===5&&r.fieldTime===0&&r.stepsRun===0;
  },canvasId(file),{timeout:18000});
  await sync(p);
  const sample=await read(p,file);assertT0(sample,row.host+' authored stock',30);
  row.stock={params:{wavelengthCells:sample.r.wavelengthCells,waveSpeed:sample.r.waveSpeed,amplitude:sample.r.amplitude,
    slitSepCells:sample.r.slitSepCells,slitWidthCells:sample.r.slitWidthCells},geometry:sample.r.geometry,view:sample.view,canvasRect:sample.rect};
  return {context,page:p};
}
async function setWaveLayer(p,file,visible,label){
  if(file){
    const cb=by(p,'sf-layer-waveField');await cb.waitFor({state:'visible',timeout:10000});
    if(await cb.isChecked()!==visible){if(visible)await cb.check();else await cb.uncheck();}
    assert.equal(await cb.isChecked(),visible,label+' actual standalone waveField checkbox');
  }else{
    const summary=p.locator('summary').filter({hasText:'更多参数与图层'}).first();
    await summary.waitFor({state:'visible',timeout:10000});
    const detailsOpen=await summary.evaluate(el=>el.parentElement instanceof HTMLDetailsElement?el.parentElement.open:false);
    if(!detailsOpen)await summary.click();
    const cb=p.getByLabel('2D 波面振幅伪彩场 u(x,y)',{exact:true});
    await cb.waitFor({state:'visible',timeout:10000});
    if(await cb.isChecked()!==visible){if(visible)await cb.check();else await cb.uncheck();}
    assert.equal(await cb.isChecked(),visible,label+' actual Web waveField checkbox');
  }
}
async function successfulGeometry(browser,file,origin,exported,host){
  const row={host,preset:PRESET,status:'HOLD',errors:[],network:[],phases:{}};
  let opened;
  try{
    opened=await open(browser,file,origin,exported,row);const p=opened.page;
    await installTouchTrace(p,file);
    const before=await read(p,file),gesture=geometryGesture(before,34,host+' real geometry touch');
    const hit=await visibleCanvasHit(p,file,gesture.start,host+' initial exact slit-sep anchor');
    const trace=await dispatchTrustedTouchDrag(p,gesture.start,gesture.end,host+' geometry G touch');
    const afterSample=await waitForParams(p,file,34,host+' touch changes actual d');
    const state=assertT0(afterSample,host+' post-gesture',34);
    row.phases.geometry={result:'PASS',before:{d:before.r.slitSepCells,geometry:before.r.geometry},
      after:{d:state.slitSepCells,geometry:state.geometry},independentApertureCheck:expectedApertures(5,34),
      gesture,initialElementFromPoint:hit,trustedPointerTrace:trace,
      screenshot:await screenshot(p,file,host,'geometry-d34')};
  }catch(e){row.errors.push(String(e?.stack||e));row.phases.geometry={result:'RED',error:String(e?.message||e)};}
  finally{if(opened)await opened.context.close().catch(()=>{});}
  return row;
}
async function hiddenLayerGate(browser,file,origin,exported,host){
  const row={host,preset:PRESET,status:'HOLD',errors:[],network:[],phases:{}};
  let opened;
  try{
    opened=await open(browser,file,origin,exported,row);const p=opened.page;
    await installTouchTrace(p,file);await setWaveLayer(p,file,false,host+' hide');
    const before=await read(p,file);assertT0(before,host+' before hidden-layer touch',30);
    const gesture=geometryGesture(before,34,host+' hidden geometry touch');
    const hit=await visibleCanvasHit(p,file,gesture.start,host+' hidden-layer canvas point');
    const trace=await dispatchTrustedTouchDrag(p,gesture.start,gesture.end,host+' hidden-layer native touch');
    await p.waitForTimeout(300);
    const after=await read(p,file);
    assert.equal(after.r.slitSepCells,30,host+' disabled waveField prevents direct geometry mutation');
    assert.equal(after.r.fieldTime,0,host+' hidden touch did not advance physical clock');
    assert.equal(after.r.stepsRun,0,host+' hidden touch did not run solver');
    const apertures=assertApertures(after.r,30,host+' hidden layer remains original geometry');
    row.phases.hiddenLayer={result:'PASS',layerActive:false,geometryBefore:before.r.geometry,
      geometryAfter:after.r.geometry,apertures,gesture,initialElementFromPoint:hit,trustedPointerTrace:trace,
      screenshot:await screenshot(p,file,host,'waveField-hidden')};
  }catch(e){row.errors.push(String(e?.stack||e));row.phases.hiddenLayer={result:'RED',error:String(e?.message||e)};}
  finally{if(opened)await opened.context.close().catch(()=>{});}
  return row;
}
async function postT0Gate(browser,file,origin,exported,host){
  const row={host,preset:PRESET,status:'HOLD',errors:[],network:[],phases:{}};
  let opened;
  try{
    opened=await open(browser,file,origin,exported,row);const p=opened.page;
    const stepButton=file?p.getByRole('button',{name:'单步',exact:true}).first():by(p,'btn-step');
    await stepButton.waitFor({state:'visible',timeout:10000});
    assert.equal(await stepButton.isDisabled(),false,host+' actual single-step UI enabled');
    await stepButton.click();
    await p.waitForFunction(id=>{
      const r=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.rippleRendered||'null');
      return r&&Number(r.stepsRun)>0&&Number(r.fieldTime)>0;
    },canvasId(file),{timeout:12000});
    await installTouchTrace(p,file);
    const before=await read(p,file);
    assert.ok(before.r.fieldTime>0&&before.r.stepsRun>0,host+' actual nonzero-time W02 state reached through UI single-step');
    assertApertures(before.r,30,host+' pre-lock gesture geometry');
    const gesture=geometryGesture(before,34,host+' post-time-lock touch');
    const hit=await visibleCanvasHit(p,file,gesture.start,host+' post-time-lock canvas point');
    const trace=await dispatchTrustedTouchDrag(p,gesture.start,gesture.end,host+' post-time-lock native touch');
    await p.waitForTimeout(300);
    const after=await read(p,file);
    assert.equal(after.r.slitSepCells,30,host+' t>0 actual direct geometry change is locked');
    assert.equal(after.r.fieldTime,before.r.fieldTime,host+' blocked geometry gesture does not restart/advance field');
    assert.equal(after.r.stepsRun,before.r.stepsRun,host+' blocked geometry gesture does not change solver count');
    const apertures=assertApertures(after.r,30,host+' post-lock geometry');
    row.phases.timeGate={result:'PASS',actualSingleStep:{fieldTime:before.r.fieldTime,stepsRun:before.r.stepsRun},
      after:{fieldTime:after.r.fieldTime,stepsRun:after.r.stepsRun,slitSepCells:after.r.slitSepCells},
      geometryBefore:before.r.geometry,geometryAfter:after.r.geometry,apertures,gesture,
      initialElementFromPoint:hit,trustedPointerTrace:trace,
      screenshot:await screenshot(p,file,host,'post-t0-locked')};
  }catch(e){row.errors.push(String(e?.stack||e));row.phases.timeGate={result:'RED',error:String(e?.message||e)};}
  finally{if(opened)await opened.context.close().catch(()=>{});}
  return row;
}
async function exportFile(){
  const out=path.join(OUT,'standalone-fdtd-double-slit-fast.html');
  try{
    const stdout=execFileSync('pnpm',['--filter','@physforge/singlefile-exporter','run','export',
      '--model='+MODEL,'--preset='+PRESET,'--out='+out],{cwd:ROOT,encoding:'utf8',timeout:240000,maxBuffer:8*1024*1024});
    if(!fs.existsSync(out))throw Error('standalone exporter produced no HTML');
    const bytes=fs.readFileSync(out),entry={model:MODEL,preset:PRESET,bytes:bytes.length,sha256:SHA(bytes),status:'BUILT',stdout:stdout.trim().slice(-1200)};
    report.exports.push(entry);return {url:pathToFileURL(out).href,entry};
  }catch(e){report.exports.push({status:'HOLD_EXPORT',error:String(e?.stderr||e?.stack||e).slice(0,3000)});return null;}
}
function verifyBuild(){
  const p=path.join(DIST,'t02-build-provenance.json'),i=path.join(DIST,'index.html');
  if(!fs.existsSync(p)||!fs.existsSync(i))return {status:'HOLD',reason:'missing exact Web build provenance'};
  const provenance=JSON.parse(fs.readFileSync(p,'utf8')),indexSha=SHA(fs.readFileSync(i));
  const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
    const f=path.join(d,e.name),r=path.relative(DIST,f);
    return e.isDirectory()?walk(f):r==='t02-build-provenance.json'?[]:[[r,SHA(fs.readFileSync(f))]];
  });
  const distSha=SHA(Buffer.from(JSON.stringify(walk(DIST))));
  return {status:provenance.source===PRODUCT&&provenance.indexSha256===indexSha&&provenance.distSha256===distSha?'VERIFIED':'MISMATCH',
    provenance,actualIndexSha256:indexSha,actualDistSha256:distSha};
}
let browser,server,origin;
try{
  if(report.errors.length)throw Error(report.errors.join('\n'));
  const plugin=fs.readFileSync(path.join(ROOT,'simulations/wave-2d-ripple-fdtd/plugin.ts'),'utf8');
  assert.ok(plugin.includes("id:'slit-sep'")&&plugin.includes("requiredLayer:'waveField'"),
    'exact W02 geometry handle and waveField contract present');
  assert.ok(plugin.includes('if(s.t!==0||!s.geometry.valid)return []'),
    'W02 native handle is only exposed for valid initial state');
  report.sourceContract='PASS: exact slit-sep G handle, required waveField layer and valid-t=0 source guard captured';
  if(!/^[0-9a-f]{40}$/i.test(SOURCE)||!/^[0-9a-f]{40}$/i.test(PRODUCT))throw Error('source/product must be full Git SHAs');
  report.build=verifyBuild();
  if(report.build.status!=='VERIFIED')throw Error('Web dist build provenance mismatch; no host assertion permitted');
  const started=await startDistServer();server=started.server;origin=started.origin;
  browser=await launchBrowser();report.browser=browser.version();
  const exported=await exportFile();
  if(!exported)throw Error('exact disconnected standalone export unavailable');
  for(const file of [false,true]){
    const host=file?'file':'web';
    const rows=[];
    rows.push(await successfulGeometry(browser,file,origin,exported,host));
    rows.push(await hiddenLayerGate(browser,file,origin,exported,host));
    rows.push(await postT0Gate(browser,file,origin,exported,host));
    const unexpectedNetwork=rows.flatMap(x=>x.network);
    const errors=[...rows.flatMap(x=>x.errors),...unexpectedNetwork.map(url=>'unexpected external network request '+url)];
    const phaseNames=['geometry','hiddenLayer','timeGate'];
    const phases=Object.fromEntries(phaseNames.map(name=>[name,rows.find(x=>x.phases[name])?.phases[name]??{result:'MISSING'}]));
    const status=phaseNames.every(name=>phases[name].result==='PASS')&&errors.length===0?'PASS_SCOPED_NATIVE_GEOMETRY_GATES':'RED';
    report.hosts.push({host,preset:PRESET,status,phases,errors,
      network:rows.flatMap(x=>x.network),stock:rows[0].stock});
  }
  report.overall=report.hosts.length===2&&report.hosts.every(x=>x.status==='PASS_SCOPED_NATIVE_GEOMETRY_GATES')
    ?'PASS_SCOPED_NATIVE_GEOMETRY_WEB_AND_DISCONNECTED_FILE':'HOLD';
}catch(e){report.overall='HOLD';report.errors.push(String(e?.stack||e));}
finally{
  if(browser)await browser.close().catch(()=>{});
  if(server)await new Promise(resolve=>server.close(resolve));
  report.completedAt=new Date().toISOString();
  const file=path.join(OUT,'report.json');fs.writeFileSync(file,JSON.stringify(report,null,2)+'\n');
  fs.writeFileSync(path.join(OUT,'report.sha256'),SHA(fs.readFileSync(file))+'  report.json\n');
  console.log(JSON.stringify({overall:report.overall,source:SOURCE,product:PRODUCT,build:report.build,
    hosts:report.hosts.map(x=>({host:x.host,status:x.status,phases:Object.fromEntries(Object.entries(x.phases||{}).map(([k,v])=>[k,v.result])),errors:x.errors})),
    exports:report.exports.map(x=>({status:x.status,sha256:x.sha256,bytes:x.bytes})),errors:report.errors},null,2));
}
if(report.overall==='HOLD'||report.hosts.some(x=>x.status==='RED'))process.exitCode=1;
