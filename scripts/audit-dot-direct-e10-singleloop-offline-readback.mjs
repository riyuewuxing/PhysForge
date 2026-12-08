#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {launchBrowser} from './visual-audit.mjs';

// One offline E10 readback gate on the ordinary classroom circular current loop.
// This is a scalar/UI-output audit only, not the still-pending ThreeStage ray-picker.
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const BASE='50d44d629384f2d3c0dfc64e53092daf2b6bc3a6';
const SOURCE=(process.env.GITHUB_SHA||execFileSync('git',['rev-parse','HEAD'],{cwd:ROOT,encoding:'utf8'}).trim()).trim();
const PRODUCT=(process.env.PHYSFORGE_PRODUCT_SHA||BASE).trim();
const MODEL='em-3d-magnetic-fields';
const PRESET='single-loop-biot-savart';
const INITIAL_I=2.5;
const FINAL_I=-2.5;
const EXPECTED_RADIUS=1.0;
const KEY_STEPS=10;
const OUT=path.resolve(ROOT,'artifacts/dot-direct-e10-singleloop-offline');
const OFFLINE_HTML=path.join(OUT,'single-loop-biot-savart.html');
const SHA=b=>createHash('sha256').update(b).digest('hex');
const MU0=4*Math.PI*1e-7;
const PINS=[
  ['simulations/em-3d-magnetic-fields/plugin.ts','44dc821161ba4601464d202c88b8fb362268a4ff'],
  ['simulations/em-3d-magnetic-fields/engine.ts','63abd781e78423ba7d718c91cabe807105805ed5'],
  ['simulations/em-3d-magnetic-fields/presets.ts','9a96f1632662e0e3310340f3448e90c4dbc53493'],
  ['apps/singlefile-exporter/src/SingleFileApp.tsx','d4b1591e94235e97a26d4aa10b488d8105913a6f'],
  ['apps/singlefile-exporter/export.mjs','0e8099e5bec793ccf75c72a2d57f983a6eec17bc'],
  ['apps/singlefile-exporter/package.json','fbd199d834391e0b58b32aa9d12ba30bb269bad9'],
  ['scripts/visual-audit.mjs','d16be8bfe52288d66dd30804c570b8ebee7d2c45'],
  ['package.json','5a081f64af07ef1e07b9082db3aae743daece39e'],
  ['pnpm-lock.yaml','6dddf59a57557fb66e040ae4a11099a5794f7b9b'],
  ['pnpm-workspace.yaml','95979bd6743ecdc5de2dfc7b442eeb1dcf456741']
];
const report={
  schema:'physforge.dot-direct.e10.single-loop-offline-scalar-readback.v1',
  base:BASE,source:SOURCE,productEquivalentTo:PRODUCT,model:MODEL,preset:PRESET,
  scope:'One safe single-loop Biot–Savart classroom stock on the exact offline file:// export. At t=0, use the existing real currentI parameter slider and trusted keyboard input to reverse +2.5 A→−2.5 A; compare the actual standalone field-vector, force-vector and visible |B| readout before/after against an independent high-resolution continuous circular-loop Biot–Savart integral and q/m(v×B). Check no time/state advance and correct sign reversal; do not claim a generic object-local direct scalar group, native 3D ray-picking, WebGL, hardware, broader E10 coverage or formal A–G acceptance.',
  pins:[],sourceGuards:null,offlineArtifact:null,network:[],pageErrors:[],events:[],captures:[],before:null,after:null,checks:[],completedAt:null,overall:'HOLD'
};
fs.mkdirSync(OUT,{recursive:true});
let browser=null,context=null,page=null;
function gitBlob(file){return execFileSync('git',['rev-parse','HEAD:'+file],{cwd:ROOT,encoding:'utf8'}).trim();}
function readSource(file){return execFileSync('git',['show','HEAD:'+file],{cwd:ROOT,encoding:'utf8',maxBuffer:8*1024*1024});}
function check(name,pass,detail){
  report.checks.push({name,pass:Boolean(pass),detail});
  assert.ok(pass,name+': '+JSON.stringify(detail));
}
function vector(values){
  return {x:Number(values.x),y:Number(values.y),z:Number(values.z)};
}
function norm(v){return Math.hypot(v.x,v.y,v.z);}
function sub(a,b){return {x:a.x-b.x,y:a.y-b.y,z:a.z-b.z};}
function dot(a,b){return a.x*b.x+a.y*b.y+a.z*b.z;}
function cross(a,b){return {x:a.y*b.z-a.z*b.y,y:a.z*b.x-a.x*b.z,z:a.x*b.y-a.y*b.x};}
function scale(a,k){return {x:a.x*k,y:a.y*k,z:a.z*k};}
function relError(a,b){return norm(sub(a,b))/Math.max(1e-30,norm(b));}

// Independent composite midpoint quadrature of the continuous loop integral.
// It deliberately uses 32768 midpoint panels, unlike the product's 128-node
// periodic sum, and evaluates dl × (r-r')/|r-r'|^3 in SI units.
function independentLoopField(position,radius,current,panels=32768){
  const dx=2*Math.PI/panels, factor=MU0*current/(4*Math.PI), sum={x:0,y:0,z:0};
  for(let i=0;i<panels;i++){
    const th=(i+0.5)*dx,c=Math.cos(th),s=Math.sin(th);
    const px=radius*c,py=radius*s;
    const rx=position.x-px,ry=position.y-py,rz=position.z;
    const r2=rx*rx+ry*ry+rz*rz;
    const invR3=dx/(r2*Math.sqrt(r2));
    const dlx=-radius*s, dly=radius*c;
    sum.x+=(dly*rz)*invR3;
    sum.y+=(-dlx*rz)*invR3;
    sum.z+=(dlx*ry-dly*rx)*invR3;
  }
  return scale(sum,factor);
}
function expectedAcceleration(velocity,field,qOverM){
  return scale(cross(velocity,field),qOverM*1e6);
}
function closeVec(actual,expected,tol){
  const error=relError(actual,expected);
  return {pass:Number.isFinite(error)&&error<=tol,error,tolerance:tol,actual,expected};
}
async function readState(){
  return page.getByTestId('sf-canvas').evaluate(el=>{
    let rendered=null;try{rendered=JSON.parse(el.dataset.magneticRendered||'null');}catch{}
    return {rendered,rect:el.getBoundingClientRect().toJSON()};
  });
}
async function canvasHash(){
  const data=await page.getByTestId('sf-canvas').evaluate(el=>el.toDataURL('image/png'));
  assert.ok(data.startsWith('data:image/png;base64,'),'actual offline canvas backing image');
  return SHA(Buffer.from(data.split(',')[1],'base64'));
}
async function capture(name){
  const canvas=await page.getByTestId('sf-canvas').screenshot({animations:'disabled'});
  const canvasPath=name+'-canvas.png';
  fs.writeFileSync(path.join(OUT,canvasPath),canvas);
  const full=await page.screenshot({animations:'disabled'});
  const pagePath=name+'-page.png';
  fs.writeFileSync(path.join(OUT,pagePath),full);
  const item={host:'file',name,canvas:{path:canvasPath,bytes:canvas.length,sha256:SHA(canvas)},
    page:{path:pagePath,bytes:full.length,sha256:SHA(full)},viewport:page.viewportSize()};
  report.captures.push(item);
  return item;
}
function verifyPhysics(sample,current){
  const p=sample.rendered;
  const position=vector({x:p.x,y:p.y,z:p.z}),velocity=vector({x:p.vx,y:p.vy,z:p.vz});
  const actualB={x:Number(p.bxT),y:Number(p.byT),z:Number(p.bzT)};
  const actualA={x:Number(p.ax),y:Number(p.ay),z:Number(p.az)};
  const expectedB=independentLoopField(position,EXPECTED_RADIUS,current);
  const expectedA=expectedAcceleration(velocity,expectedB,Number(p.qOverM));
  const bCheck=closeVec(actualB,expectedB,3e-5);
  const aCheck=closeVec(actualA,expectedA,5e-5);
  const expectedMicroT=norm(expectedB)*1e6;
  const actualMicroT=Number(p.bMagMicroT);
  const magnitudeError=Math.abs(actualMicroT-expectedMicroT)/Math.max(1e-12,expectedMicroT);
  const forcePower=Number(p.vDotF);
  const result={position,velocity,currentI:Number(p.currentI),radiusR:Number(p.radiusR),
    actualB,expectedB,bVectorRelativeError:bCheck.error,actualA,expectedA,aVectorRelativeError:aCheck.error,
    actualMagnitudeMicroT:actualMicroT,expectedMagnitudeMicroT:expectedMicroT,magnitudeRelativeError:magnitudeError,
    vDotF:forcePower,fieldDefined:Number(p.fieldDefined),domainHalted:Number(p.domainHalted),time:Number(p.t)};
  check('independent continuous loop integral matches all signed standalone B components',bCheck.pass,result);
  check('standalone acceleration equals SI-scaled q/m times v cross B',aCheck.pass,result);
  check('standalone magnetic-force power is zero within numerical precision',
    Number.isFinite(forcePower)&&Math.abs(forcePower)<1e-12,result);
  check('visible field is defined and the particle has not entered an ideal-wire singularity',
    result.fieldDefined===1&&result.domainHalted===0,result);
  check('actual t=0 initial state remains unadvanced',result.time===0,result);
  check('field magnitude is the magnitude of the independent signed vector',
    Number.isFinite(magnitudeError)&&magnitudeError<3e-5,result);
  return result;
}
async function readVisibleMagnitude(){
  const el=page.getByTestId('sf-magnetic-bMagMicroT');
  await el.waitFor({state:'visible',timeout:12000});
  return (await el.textContent()||'').trim();
}
function parseMagnitude(text){
  const m=text.replace(/\s+/g,' ').match(/^(-?\d+(?:\.\d+)?) μT$/);
  assert.ok(m,'visible E10 magnitude readout has μT and numeric value: '+text);
  return Number(m[1]);
}
async function main(){
  assert.equal(execFileSync('git',['rev-parse','HEAD'],{cwd:ROOT,encoding:'utf8'}).trim(),SOURCE,'exact audit source commit');
  assert.equal(PRODUCT,BASE,'exact R495 E10 product baseline');
  report.pins=PINS.map(([file,expected])=>({path:file,expected,actual:gitBlob(file)}));
  for(const p of report.pins)assert.equal(p.actual,p.expected,'E10/source dependency pin changed: '+p.path);
  const plugin=readSource('simulations/em-3d-magnetic-fields/plugin.ts');
  const engine=readSource('simulations/em-3d-magnetic-fields/engine.ts');
  const presets=readSource('simulations/em-3d-magnetic-fields/presets.ts');
  const fileApp=readSource('apps/singlefile-exporter/src/SingleFileApp.tsx');
  report.sourceGuards={
    exactClassroomLoopPreset:presets.includes("id: 'single-loop-biot-savart'")&&
      presets.includes("geometryType: 'single-loop'")&&presets.includes('currentI: 2.5')&&presets.includes('radiusR: 1.0'),
    currentSchemaIsAmpsAndHalfAmpSteps:plugin.includes("{ key: 'currentI', kind: 'number', label: '线圈/导线电流 I', unit: 'A', min: -5, max: 5, step: 0.5"),
    offlineNativeInspectorRange: fileApp.includes("data-testid={'sf-param-'+field.key}")&&
      fileApp.includes("onChange={(e) => {")&&fileApp.includes("Number(e.target.value)"),
    offlineReadoutAndCanvasCarryMeasuredState:fileApp.includes('data-testid="sf-magnetic-readouts"')&&
      fileApp.includes("data-testid={'sf-magnetic-'+k}")&&fileApp.includes('canvas.dataset.magneticRendered=JSON.stringify('),
    finiteLoopStateAndSIFieldAreSourceDefined:engine.includes('export function createInitialState(params: Magnetic3dParams)')&&
      engine.includes('export function computeObservables(state: Magnetic3dState)')&&plugin.includes('getDirect3DTargetOracle')
  };
  for(const [key,value] of Object.entries(report.sourceGuards))check('source contract '+key,value,{value});
  const stdout=execFileSync(process.execPath,[path.join(ROOT,'apps/singlefile-exporter/export.mjs'),
    '--model',MODEL,'--preset',PRESET,'--out',OFFLINE_HTML],
    {cwd:ROOT,encoding:'utf8',timeout:300000,maxBuffer:8*1024*1024});
  const html=fs.readFileSync(OFFLINE_HTML);
  report.offlineArtifact={path:path.relative(ROOT,OFFLINE_HTML),bytes:html.length,sha256:SHA(html),
    builtFrom:SOURCE,productEquivalentTo:PRODUCT,model:MODEL,preset:PRESET,status:'BUILT_FROM_EXACT_R495_PRODUCT',
    stdout:stdout.trim().slice(-1200)};
  browser=await launchBrowser();
  context=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,locale:'zh-CN',
    serviceWorkers:'block',offline:true});
  await context.route('**/*',route=>{
    let u;try{u=new URL(route.request().url());}catch{return route.continue();}
    if(u.protocol==='http:'||u.protocol==='https:'){
      report.network.push({url:u.href});return route.abort();
    }
    return route.continue();
  });
  page=await context.newPage();page.setDefaultTimeout(16000);
  page.on('pageerror',e=>report.pageErrors.push(String(e)));
  page.on('console',m=>{if(m.type()==='error')report.pageErrors.push(m.text());});
  await page.goto(pathToFileURL(OFFLINE_HTML).href,{waitUntil:'domcontentloaded',timeout:30000});
  check('export opens as a true disconnected file URL',new URL(page.url()).protocol==='file:'&&
    await page.evaluate(()=>navigator.onLine)===false,{url:page.url(),online:await page.evaluate(()=>navigator.onLine)});
  const shell=page.getByTestId('singlefile-shell');
  await shell.waitFor({state:'visible',timeout:12000});
  check('standalone model identity is E10 only',await shell.getAttribute('data-model-id')===MODEL,
    {modelId:await shell.getAttribute('data-model-id')});
  const toggle=page.getByTestId('sf-toggle-parameters');
  if(await toggle.getAttribute('aria-expanded')!=='true')await toggle.click();
  const slider=page.getByTestId('sf-param-currentI');
  await slider.waitFor({state:'visible',timeout:12000});
  const sliderInfo=await slider.evaluate(el=>({type:el.type,min:el.min,max:el.max,step:el.step,value:el.value,
    parentText:el.parentElement?.innerText??''}));
  check('native existing current control is the unit-labelled authored range',sliderInfo.type==='range'&&
    Number(sliderInfo.min)===-5&&Number(sliderInfo.max)===5&&Number(sliderInfo.step)===0.5&&
    Number(sliderInfo.value)===INITIAL_I&&sliderInfo.parentText.includes('线圈/导线电流 I')&&sliderInfo.parentText.includes('A'),sliderInfo);
  const initial=await readState();
  const p0=initial.rendered;
  check('exact single-loop classroom stock is loaded at t=0',p0?.geometryType==='single-loop'&&
    p0?.currentI===INITIAL_I&&p0?.radiusR===EXPECTED_RADIUS&&p0?.qOverM===1.2&&
    [p0?.x,p0?.y,p0?.z,p0?.vx,p0?.vy,p0?.vz].every(Number.isFinite)&&p0?.fieldDefined===1&&p0?.domainHalted===0&&p0?.t===0,
    {actual:p0,expected:{geometryType:'single-loop',currentI:INITIAL_I,radiusR:EXPECTED_RADIUS,qOverM:1.2,t:0}});
  const play=page.getByTestId('sf-play-pause');
  check('no time step is started for this static input/readback check',Number((await page.getByTestId('sf-magnetic-readouts').getAttribute('data-sample-time'))||NaN)===0,
    {playDisabled:await play.isDisabled(),sampleTime:await page.getByTestId('sf-magnetic-readouts').getAttribute('data-sample-time')});
  const beforeMagnitude=await readVisibleMagnitude();
  const beforeMagnitudeNum=parseMagnitude(beforeMagnitude);
  report.before={state:verifyPhysics(initial,INITIAL_I),magnitudeText:beforeMagnitude,magnitudeNum:beforeMagnitudeNum,
    canvasHash:await canvasHash()};
  await capture('current-positive-2_5A');

  await slider.evaluate(el=>{
    window.__e10CurrentEvents=[];
    document.addEventListener('input',e=>{
      if(e.target?.dataset?.testid==='sf-param-currentI')
        window.__e10CurrentEvents.push({type:'input',trusted:e.isTrusted,value:e.target.value});
    },true);
    document.addEventListener('change',e=>{
      if(e.target?.dataset?.testid==='sf-param-currentI')
        window.__e10CurrentEvents.push({type:'change',trusted:e.isTrusted,value:e.target.value});
    },true);
  });
  await slider.focus();
  for(let i=0;i<KEY_STEPS;i++)await page.keyboard.press('ArrowLeft');
  await page.waitForFunction(({id,value})=>{
    const c=document.querySelector('[data-testid="sf-canvas"]');
    const slider=document.querySelector('[data-testid="sf-param-currentI"]');
    let d;try{d=JSON.parse(c?.dataset.magneticRendered||'null');}catch{}
    return Number(slider?.value)===value&&Number(d?.currentI)===value&&Number(d?.t)===0;
  },{id:MODEL,value:FINAL_I},{timeout:12000});
  report.events=await page.evaluate(()=>window.__e10CurrentEvents||[]);
  check('actual trusted native keyboard input performs exactly the signed current reversal',
    report.events.filter(e=>e.type==='input'&&e.trusted).length>=KEY_STEPS&&
    Number((await slider.inputValue()))===FINAL_I,
    {sliderInfo,events:report.events,finalValue:await slider.inputValue()});
  const final=await readState();
  const p1=final.rendered;
  check('current change preserves the exact single-loop stock and initial geometry/velocity/time',
    p1?.geometryType==='single-loop'&&p1?.currentI===FINAL_I&&p1?.radiusR===EXPECTED_RADIUS&&
    p1?.t===0&&['x','y','z','vx','vy','vz'].every(k=>p1[k]===p0[k])&&
    p1.fieldDefined===1&&p1.domainHalted===0,
    {before:p0,after:p1});
  const afterMagnitude=await readVisibleMagnitude();
  const afterMagnitudeNum=parseMagnitude(afterMagnitude);
  report.after={state:verifyPhysics(final,FINAL_I),magnitudeText:afterMagnitude,magnitudeNum:afterMagnitudeNum,
    canvasHash:await canvasHash()};
  check('reversing current reverses B and the Lorentz force but preserves field magnitude, speed and kinetic energy',
    dot(vector({x:p0.bxT,y:p0.byT,z:p0.bzT}),vector({x:p1.bxT,y:p1.byT,z:p1.bzT}))<0&&
    dot(report.before.state.actualA,report.after.state.actualA)<0&&
    Math.abs(norm(vector({x:p0.vx,y:p0.vy,z:p0.vz}))-norm(vector({x:p1.vx,y:p1.vy,z:p1.vz})))<1e-12&&
    Math.abs(Number(p0.ke)-Number(p1.ke))<1e-12&&
    Math.abs(afterMagnitudeNum-beforeMagnitudeNum)<0.001,
    {before:{B:{x:p0.bxT,y:p0.byT,z:p0.bzT},ke:p0.ke,velocity:p0.velocity,magnitude:beforeMagnitude},
      after:{B:{x:p1.bxT,y:p1.byT,z:p1.bzT},ke:p1.ke,velocity:{x:p1.vx,y:p1.vy,z:p1.vz},magnitude:afterMagnitude}});
  await capture('current-negative-2_5A');
  check('offline audit made no external network request',report.network.length===0,report.network);
  check('browser emitted no page/console error',report.pageErrors.length===0,report.pageErrors);
  report.overall='PASS_SCOPED_E10_SINGLE_LOOP_OFFLINE_SCALAR_READBACK';
}
try{await main();}
catch(e){report.overall='HOLD';report.fatal=String(e?.stack||e);}
finally{
  report.completedAt=new Date().toISOString();
  const out=path.join(OUT,'report.json');
  fs.writeFileSync(out,JSON.stringify(report,null,2)+'\n');
  fs.writeFileSync(path.join(OUT,'report.sha256'),SHA(fs.readFileSync(out))+'  report.json\n');
  process.stdout.write(JSON.stringify(report,null,2)+'\n');
  if(page)await page.close().catch(()=>{});
  if(context)await context.close().catch(()=>{});
  if(browser)await browser.close().catch(()=>{});
  if(report.overall!=='PASS_SCOPED_E10_SINGLE_LOOP_OFFLINE_SCALAR_READBACK')process.exitCode=1;
}
