#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {startDistServer,launchBrowser,selectPreset} from './visual-audit.mjs';

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const BASE='617a0860824db5cd25ef5d485c64e57971548538';
const SOURCE=(process.env.GITHUB_SHA||execFileSync('git',['rev-parse','HEAD'],{cwd:ROOT,encoding:'utf8'}).trim()).trim();
const PRODUCT=(process.env.PHYSFORGE_PRODUCT_SHA||BASE).trim();
const MODEL='mech-conical-turntable';
const PRESET='conical-pendulum-rest';
const OUT=path.resolve(ROOT,'artifacts/dot-direct-m07-conical-rest');
const OFFLINE_HTML=path.join(OUT,PRESET+'.html');
const G=9.8, MASS=1, OMEGA=1, TARGET_L=1.9, PIVOT_X=0, PIVOT_Y=1.1;
const SHA=b=>createHash('sha256').update(b).digest('hex');
const PINS=[
  ['simulations/mech-conical-turntable/plugin.ts','d7fcabfc4be4132660e06b0ee970d175da068ea2'],
  ['simulations/mech-conical-turntable/engine.ts','ad3ee9ea7f677aa238abfbea9b375034755ae83f'],
  ['simulations/mech-conical-turntable/presets.ts','b36fb867aca047ac2641040b9cf430d0a16a912d'],
  ['packages/physics-core/src/units/index.ts','09ec52faa39161c005d74ece6d6f991b726c88fe'],
  ['packages/sim-sdk/src/visualKit.ts','fd2964fd757e77b2473f167a4df79a81a3540832'],
  ['packages/sim-sdk/src/controlHandles.ts','27fb029fe8df212b028ec4f9c239353bfa63d46b'],
  ['apps/web/src/components/SimulationStage.tsx','7b0d5bb07ad07e215442df74c0522e872ac6247e'],
  ['apps/web/src/components/RightControlPanel.tsx','6a77cc6b45bfec5e07f01f0f8d90fcad9baa3730'],
  ['apps/singlefile-exporter/src/SingleFileApp.tsx','5481687e1e2fe51cbfd893a379a4e42cc34ba369'],
  ['apps/singlefile-exporter/export.mjs','0e8099e5bec793ccf75c72a2d57f983a6eec17bc'],
  ['scripts/visual-audit.mjs','d16be8bfe52288d66dd30804c570b8ebee7d2c45']
];
const report={
  schema:'physforge.dot-direct.m07.conical-rest-native-length.v1',
  base:BASE,source:SOURCE,productEquivalentTo:PRODUCT,model:MODEL,preset:PRESET,
  scope:'One authored safe classroom conical-pendulum-rest preset on Web and standalone file:// hosts. Use the actual native length handle to change L 1.5 m→1.9 m at t=0 while omega=1 rad/s; independently check the below-threshold vertical static solution T=mg, theta=0, r=0 and v=0, the changed sqrt(g/L) limit, synchronized geometry/input/readbacks, and that no period is asserted for the non-rotating rest solution. No turntable breakout, free-flight, or other M07 stock.',
  pins:[],sourceGuards:null,offlineHtml:null,network:[],pageErrors:[],hosts:{},completedAt:null,overall:'HOLD'
};
fs.mkdirSync(OUT,{recursive:true});
function gitBlob(file){return execFileSync('git',['rev-parse','HEAD:'+file],{cwd:ROOT,encoding:'utf8'}).trim();}
function readSource(file){return execFileSync('git',['show','HEAD:'+file],{cwd:ROOT,encoding:'utf8',maxBuffer:8*1024*1024});}
function check(name,pass,detail){
  report.sourceGuards??=[];
  report.sourceGuards.push({name,pass:Boolean(pass),detail});
  assert.ok(pass,name+': '+JSON.stringify(detail));
}
function close(a,b,tol){return Number.isFinite(a)&&Math.abs(a-b)<=tol;}
function hostCheck(host,name,pass,detail){
  host.checks.push({name,pass:Boolean(pass),detail});
  assert.ok(pass,name+': '+JSON.stringify(detail));
}
function worldToCss(vp,x,y){
  const ppm=Math.max(1e-6,Math.min(vp.width,vp.height)*0.24*Math.max(1e-6,vp.scale));
  return {x:vp.width*0.45+vp.offsetX+x*ppm,y:vp.height*0.5+vp.offsetY-y*ppm,ppm};
}
function validateSources(){
  report.pins=PINS.map(([file,expected])=>({file,expected,actual:gitBlob(file),pass:gitBlob(file)===expected}));
  check('all exact R502 source pins are unchanged',report.pins.every(p=>p.pass),report.pins);
  const plugin=readSource('simulations/mech-conical-turntable/plugin.ts');
  const engine=readSource('simulations/mech-conical-turntable/engine.ts');
  const presets=readSource('simulations/mech-conical-turntable/presets.ts');
  const units=readSource('packages/physics-core/src/units/index.ts');
  const visual=readSource('packages/sim-sdk/src/visualKit.ts');
  const handles=readSource('packages/sim-sdk/src/controlHandles.ts');
  const web=readSource('apps/web/src/components/SimulationStage.tsx');
  const panel=readSource('apps/web/src/components/RightControlPanel.tsx');
  const file=readSource('apps/singlefile-exporter/src/SingleFileApp.tsx');
  check('exact rest preset is the intended fixed-equilibrium stock',
    presets.includes("id:'conical-pendulum-rest'")&&presets.includes("omega:1,massA:1,massB:1,radiusA:.6,radiusB:1.5,mu:.3,pendulumLength:1.5"),
    {expected:PRESET,omega:OMEGA,massA:MASS,L:1.5});
  check('true object-local length handle is an initial-only segment with visible owning layer and inverse distance',
    plugin.includes("id:'length',label:'L='")&&plugin.includes("hitSegment:{from:origin,to:s.a},requiredLayer:'turntable'")&&
    plugin.includes('pendulumLength:snapRadius(raw,.6,2.5)'),
    {handle:'length',layer:'turntable',rangeM:[0.6,2.5],stepM:0.1});
  check('engine branches to vertical rest unless omega exceeds sqrt(g/L)',engine.includes('p.omega>Math.sqrt(g/p.pendulumLength)')&&
    engine.includes('tensionN:rotatingCone?p.massA*p.omega**2*L:p.massA*g')&&engine.includes('rA:R'),
    {threshold:'sqrt(g/L)',restTension:'m*g'});
  check('classroom gravity matches the independent static-balance oracle',units.includes('export const CLASSROOM_GRAVITY = 9.8;'),{g:G});
  check('host viewport records expose the same rendered state and actual canvas projection',web.includes('canvas.dataset.turntableRendered=JSON.stringify')&&
    web.includes('canvas.dataset.turntableViewport=JSON.stringify')&&file.includes('canvas.dataset.turntableRendered=JSON.stringify')&&
    file.includes('canvas.dataset.turntableViewport=JSON.stringify'),
    {web:'turntableRendered/turntableViewport',file:'turntableRendered/turntableViewport'});
  check('both real readout hosts suppress period unless the solution actually rotates',
    panel.includes("filter(([key])=>key!=='period'||telemetry.observables.rotatingCone===1)")&&
    panel.includes('data-testid="turntable-readouts"')&&
    file.includes("filter(([key])=>key!=='period'||summary.observables.rotatingCone===1)"),
    {web:'period shown only for rotatingCone=1',file:'period shown only for rotatingCone=1'});
  check('true handle segment picking and world-to-CSS inverse map are source-pinned',
    handles.includes('hitSegment')&&visual.includes('Math.min(width, height) * 0.24 * scale')&&
    visual.includes('origin.x + (worldX - frameOrigin.x) * pixelsPerMeter')&&
    visual.includes('origin.y - (worldY - frameOrigin.y) * pixelsPerMeter'),
    {metric:'CSS pixels, actual rendered viewport'});
}
async function twoFrames(page){await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));}
async function readCanvas(page,selector){
  return page.locator(selector).evaluate(el=>({
    data:JSON.parse(el.dataset.turntableRendered||'null'),
    viewport:JSON.parse(el.dataset.turntableViewport||'null'),
    rect:(()=>{const r=el.getBoundingClientRect();return {left:r.left,top:r.top,width:r.width,height:r.height};})(),
    cursor:getComputedStyle(el).cursor
  }));
}
async function runHost(kind,browser,origin){
  const host={kind,status:'RUNNING',checks:[],pointerEvents:[],network:[],pageErrors:[],snapshots:[],error:null};
  report.hosts[kind]=host;
  let context=null,page=null;
  const canvasSelector=kind==='web'?'[data-testid="simulation-canvas"]':'[data-testid="sf-canvas"]';
  const testPrefix=kind==='web'?'':'sf-';
  const paramPrefix=kind==='web'?'param-slider-':'sf-param-';
  const readoutId=kind==='web'?'turntable-readouts':'sf-turntable-readouts';
  try{
    context=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1});
    if(kind==='file')await context.setOffline(true);
    await context.route('**/*',async route=>{
      const url=route.request().url();
      const isHttp=url.startsWith('http://')||url.startsWith('https://');
      if(isHttp&&!(kind==='web'&&origin&&url.startsWith(origin))){
        host.network.push(url);await route.abort();return;
      }
      await route.continue();
    });
    page=await context.newPage();
    page.on('pageerror',error=>host.pageErrors.push(String(error)));
    page.on('console',message=>{if(message.type()==='error')host.pageErrors.push(message.text());});
    if(kind==='web'){
      const url=new URL(origin);url.searchParams.set('model',MODEL);
      await page.goto(url.toString(),{waitUntil:'networkidle'});
      const shell=page.getByTestId('app-shell');
      await shell.waitFor({state:'visible',timeout:15000});
      hostCheck(host,'actual web host loaded exact model',await shell.getAttribute('data-model-id')===MODEL,{id:await shell.getAttribute('data-model-id')});
      await selectPreset(page,PRESET,true);
    }else{
      await page.goto(pathToFileURL(OFFLINE_HTML).toString(),{waitUntil:'load'});
      const shell=page.getByTestId('singlefile-shell');
      await shell.waitFor({state:'visible',timeout:15000});
      hostCheck(host,'exact disconnected host loaded from file URL',page.url().startsWith('file://')&&
        await shell.getAttribute('data-model-id')===MODEL,{url:page.url(),id:await shell.getAttribute('data-model-id')});
    }
    await page.waitForFunction(({selector})=>{
      const c=document.querySelector(selector);let s;
      try{s=JSON.parse(c?.dataset.turntableRendered||'null');}catch{}
      return c&&s&&s.mode==='conical-pendulum'&&s.t===0&&Math.abs(s.ropeLength-1.5)<1e-9;
    },{selector:canvasSelector},{timeout:15000});
    await twoFrames(page);
    const lengthId='[data-testid="'+paramPrefix+'pendulumLength"]';
    const omegaId='[data-testid="'+paramPrefix+'omega"]';
    const massId='[data-testid="'+paramPrefix+'massA"]';
    const readParam=async selector=>page.locator(selector).inputValue().then(Number);
    const initial=await readCanvas(page,canvasSelector);
    const initialParams={length:await readParam(lengthId),omega:await readParam(omegaId),mass:await readParam(massId)};
    const initialReadout=await page.getByTestId(readoutId).innerText();
    const initialExpectedThreshold=Math.sqrt(G/1.5);
    hostCheck(host,'stock starts as the authored sub-threshold rest state at t=0',
      initial.data?.mode==='conical-pendulum'&&initial.data?.t===0&&initialParams.length===1.5&&
      initialParams.omega===OMEGA&&initialParams.mass===MASS&&initial.data?.rotatingCone===0&&
      close(initial.data?.omega1,initialExpectedThreshold,1e-9)&&initial.data?.period===undefined,
      {state:initial.data,params:initialParams,threshold:initialExpectedThreshold});
    hostCheck(host,'initial vertical static force balance and zero-speed/no-period readouts are truthful',
      close(initial.data?.rA,0,1e-12)&&close(initial.data?.coneAngleDeg,0,1e-12)&&
      close(initial.data?.tensionN,MASS*G,1e-9)&&close(initial.data?.coneTensionY,MASS*G,1e-9)&&
      close(initial.data?.coneNetY,0,1e-9)&&close(initial.data?.kineticEnergy,0,1e-12)&&
      close(initial.data?.vxA,0,1e-12)&&close(initial.data?.vyA,0,1e-12)&&
      !initialReadout.includes('实际周期')&&!initialReadout.includes('周期 ·'),
      {readout:initialReadout,expectedTensionN:MASS*G,periodDefined:false});
    await page.screenshot({path:path.join(OUT,kind+'-rest-before.png'),animations:'disabled'});
    host.snapshots.push({name:kind+'-rest-before.png',sha256:SHA(fs.readFileSync(path.join(OUT,kind+'-rest-before.png')))});

    await page.locator(canvasSelector).evaluate((el,selector)=>{
      window.__dotM07PointerTrace=[];
      for(const type of ['pointerdown','gotpointercapture','pointermove','pointerup','pointercancel','lostpointercapture']){
        el.addEventListener(type,e=>window.__dotM07PointerTrace.push({
          type:type,pointerId:e.pointerId,pointerType:e.pointerType,isTrusted:e.isTrusted,
          button:e.button,x:e.clientX,y:e.clientY,hasCapture:el.hasPointerCapture?.(e.pointerId)===true
        }),true);
      }
    },canvasSelector);
    const startFrac=0.6;
    const startWorld={x:initial.data.xB+(initial.data.xA-initial.data.xB)*startFrac,
      y:initial.data.yB+(initial.data.yA-initial.data.yB)*startFrac};
    const targetWorld={x:initial.data.xB,y:initial.data.yB-TARGET_L};
    const start=worldToCss(initial.viewport,startWorld.x,startWorld.y);
    const target=worldToCss(initial.viewport,targetWorld.x,targetWorld.y);
    hostCheck(host,'direct native gesture is planned on the visible painted length segment',
      start.x>0&&start.x<initial.viewport.width&&start.y>0&&start.y<initial.viewport.height&&
      target.x>0&&target.x<initial.viewport.width&&target.y>0&&target.y<initial.viewport.height&&
      close(initial.rect.width,initial.viewport.width,2)&&close(initial.rect.height,initial.viewport.height,2),
      {viewport:initial.viewport,rect:initial.rect,startWorld,startCss:start,targetWorld,targetCss:target});
    await page.mouse.move(initial.rect.left+start.x,initial.rect.top+start.y);
    await twoFrames(page);
    const hovered=await page.locator(canvasSelector).evaluate(el=>getComputedStyle(el).cursor);
    hostCheck(host,'actual painted length segment resolves to a native direct handle before press',
      hovered==='pointer',{cursor:hovered,startWorld,startCss:start});
    await page.mouse.down({button:'left'});
    await page.mouse.move(initial.rect.left+target.x,initial.rect.top+target.y,{steps:5});
    await page.waitForFunction(()=>window.__dotM07PointerTrace?.some(e=>e.type==='gotpointercapture'),null,{timeout:5000});
    await page.waitForFunction(({selector,length,targetLength})=>{
      const c=document.querySelector(selector);let s;
      try{s=JSON.parse(c?.dataset.turntableRendered||'null');}catch{}
      const input=document.querySelector(length);
      return s&&input&&Math.abs(s.ropeLength-targetLength)<1e-9&&Math.abs(Number(input.value)-targetLength)<1e-9&&s.t===0;
    },{selector:canvasSelector,length:lengthId,targetLength:TARGET_L},{timeout:12000});
    const midDrag=await readCanvas(page,canvasSelector);
    const traceAfterMove=await page.evaluate(()=>window.__dotM07PointerTrace||[]);
    hostCheck(host,'captured trusted pointer edit maps directly to L=1.9 m without advancing time',
      traceAfterMove.some(e=>e.type==='pointerdown'&&e.isTrusted&&e.pointerType==='mouse')&&
      traceAfterMove.some(e=>e.type==='pointermove'&&e.isTrusted)&&
      traceAfterMove.some(e=>e.type==='gotpointercapture'&&e.hasCapture)&&
      midDrag.data.t===0&&close(midDrag.data.ropeLength,TARGET_L,1e-9)&&
      close(midDrag.data.yB-midDrag.data.yA,TARGET_L,1e-9),
      {events:traceAfterMove,state:midDrag.data});
    await page.mouse.up();
    await page.waitForFunction(()=>window.__dotM07PointerTrace?.some(e=>e.type==='lostpointercapture'),null,{timeout:5000});
    const after=await readCanvas(page,canvasSelector);
    const finalParams={length:await readParam(lengthId),omega:await readParam(omegaId),mass:await readParam(massId)};
    const finalReadout=await page.getByTestId(readoutId).innerText();
    const threshold=Math.sqrt(G/TARGET_L);
    const staticRest=OMEGA**2*TARGET_L<G;
    hostCheck(host,'actual changed geometry and precise parameter input remain synchronized and initial-only',
      finalParams.length===TARGET_L&&finalParams.omega===OMEGA&&finalParams.mass===MASS&&
      after.data?.t===0&&close(after.data?.ropeLength,TARGET_L,1e-9)&&
      close(after.data?.xB,0,1e-12)&&close(after.data?.yB,PIVOT_Y,1e-12)&&
      close(after.data?.xA,0,1e-12)&&close(after.data?.yA,PIVOT_Y-TARGET_L,1e-9),
      {params:finalParams,state:after.data,readout:finalReadout});
    hostCheck(host,'independent sub-threshold static oracle: T=mg, theta=0, R=0 and v=0',
      staticRest&&OMEGA<threshold&&close(after.data?.omega1,threshold,1e-9)&&
      close(after.data?.rA,0,1e-12)&&close(after.data?.coneAngleDeg,0,1e-12)&&
      close(after.data?.tensionN,MASS*G,1e-9)&&close(after.data?.coneTensionY,MASS*G,1e-9)&&
      close(after.data?.coneNetY,0,1e-9)&&close(after.data?.vxA,0,1e-12)&&
      close(after.data?.vyA,0,1e-12)&&close(after.data?.kineticEnergy,0,1e-12),
      {actual:after.data,oracle:{threshold,omega:OMEGA,restCondition:'omega^2*L < g',tensionN:MASS*G,radiusM:0,speed:0}});
    hostCheck(host,'static rest output does not invent an oscillation period',
      after.data?.period===undefined&&!finalReadout.includes('实际周期')&&!finalReadout.includes('周期 ·'),
      {periodPresent:Object.hasOwn(after.data||{},'period'),readout:finalReadout});
    const periodLocators=await page.locator('[data-testid="turntable-period"],[data-testid="sf-turntable-period"]').count();
    hostCheck(host,'no numeric period element is rendered for this rest-only solution',periodLocators===0,{periodLocators});
    const finalTrace=await page.evaluate(()=>window.__dotM07PointerTrace||[]);
    hostCheck(host,'native drag cleanly releases pointer capture without an extra simulation step',
      finalTrace.some(e=>e.type==='pointerup'&&e.isTrusted)&&finalTrace.some(e=>e.type==='lostpointercapture')&&
      finalTrace.every(e=>e.pointerType==='mouse')&&after.data.t===0,
      {events:finalTrace,t:after.data.t});
    await page.screenshot({path:path.join(OUT,kind+'-rest-after-L1_9.png'),animations:'disabled'});
    host.snapshots.push({name:kind+'-rest-after-L1_9.png',sha256:SHA(fs.readFileSync(path.join(OUT,kind+'-rest-after-L1_9.png')))});
    host.network=host.network;
    hostCheck(host,'no external request or browser error was emitted',host.network.length===0&&host.pageErrors.length===0,
      {network:host.network,pageErrors:host.pageErrors});
    host.state={before:initial.data,after:after.data,initialParams,finalParams,threshold,readoutBefore:initialReadout,readoutAfter:finalReadout,pointerEvents:finalTrace};
    host.status='PASS_SCOPED_M07_CONICAL_REST_NATIVE_LENGTH';
  }catch(error){
    host.status='HOLD';
    host.error=String(error?.stack||error);
  }finally{
    host.pointerEvents=await page?.evaluate(()=>window.__dotM07PointerTrace||[]).catch(()=>host.pointerEvents)||host.pointerEvents;
    if(page)await page.close().catch(()=>{});
    if(context)await context.close().catch(()=>{});
  }
  return host;
}
async function main(){
  validateSources();
  execFileSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',MODEL,'--preset',PRESET,'--out',OFFLINE_HTML],
    {cwd:ROOT,encoding:'utf8',stdio:'pipe',timeout:120000});
  const html=fs.readFileSync(OFFLINE_HTML);
  report.offlineHtml={path:path.relative(ROOT,OFFLINE_HTML),bytes:html.length,sha256:SHA(html),preset:PRESET};
  const browser=await launchBrowser();
  let server=null;
  try{
    try{
      server=await startDistServer();
      report.hosts.web=await runHost('web',browser,server.origin);
    }catch(error){
      report.hosts.web={kind:'web',status:'HOLD',checks:[],error:String(error?.stack||error)};
    }
    const file=await runHost('file',browser,null);
    report.overall=report.hosts.web.status==='PASS_SCOPED_M07_CONICAL_REST_NATIVE_LENGTH'&&
      file.status==='PASS_SCOPED_M07_CONICAL_REST_NATIVE_LENGTH'
      ?'PASS_SCOPED_M07_CONICAL_REST_WEB_AND_FILE':'HOLD';
  }finally{
    if(server?.server)await new Promise(resolve=>server.server.close(()=>resolve()));
    await browser.close();
  }
}
try{await main();}
catch(error){report.overall='HOLD';report.fatal=String(error?.stack||error);}
finally{
  report.completedAt=new Date().toISOString();
  const out=path.join(OUT,'report.json');
  fs.writeFileSync(out,JSON.stringify(report,null,2)+'\n');
  fs.writeFileSync(path.join(OUT,'report.sha256'),SHA(fs.readFileSync(out))+'  report.json\n');
  process.stdout.write(JSON.stringify(report,null,2)+'\n');
  if(report.overall!=='PASS_SCOPED_M07_CONICAL_REST_WEB_AND_FILE')process.exitCode=1;
}
