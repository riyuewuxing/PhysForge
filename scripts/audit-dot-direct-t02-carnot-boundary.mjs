#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

// T02 only: verify the ideal classroom Carnot input boundary on true Web and
// disconnected standalone hosts. Do not replay the separately passed camera
// gestures, MD modes, or unrelated thermal stocks.
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const BASE='b146e5b6cbcacc0a838b021dc7995236e113f7e1';
const SOURCE=(process.env.GITHUB_SHA||execFileSync('git',['rev-parse','HEAD'],{cwd:ROOT,encoding:'utf8'}).trim()).trim();
const FILE_ONLY=process.argv.includes('--file-only');
const presetId=host=>host==='web'?'preset-select':'sf-f02-presets';
const MODEL='thermo-cycles-kinetic-md';
const STOCK='carnot-ideal-cycle';
const CROSSED='carnot-crossed-reservoirs';
const VIEWPORT={width:1440,height:900};
const R=8.31446261815324;
const OUT=path.resolve(ROOT,'artifacts/dot-direct-t02-carnot-boundary');
const HTML=path.join(OUT,STOCK+'.html');
const SHA=b=>createHash('sha256').update(b).digest('hex');
const PINS=[
  ['simulations/thermo-cycles-kinetic-md/plugin.ts','5764fe664dabf104a7e9e2d504113b683d4699ca'],
  ['simulations/thermo-cycles-kinetic-md/presets.ts','26f5992a91e2abe583b332399dad478ff8905d57'],
  ['simulations/thermo-cycles-kinetic-md/engine.ts','68edea7db30692a3ba3a703141043ddb2ce42839'],
  ['simulations/thermo-cycles-kinetic-md/sceneGeometry.ts','8a1467deab1570ea9da1d42c1ddea3d2cac53d2c'],
  ['simulations/thermo-cycles-kinetic-md/directManipulation.test.ts','86715f90880b07b6ad88c4232aa141f675102c42'],
  ['apps/web/src/App.tsx','474fb402dd40d8d87cb23c1f59dbfb0173e62480'],
  ['apps/web/src/store/useClassroomStore.ts','4fd6cc3af64a23ca680c89a3ae60fd7134877d4b'],
  ['apps/web/src/components/RightControlPanel.tsx','efac3d0d7d139e90e03513148dd24e8ec9439a62'],
  ['apps/web/src/components/DirectScalarControls.tsx','ecaa74fd710cc2bfd2ca9d33a8425302ed532eb8'],
  ['apps/web/src/components/SimulationStage.tsx','ba809390414e80796bebd14a65d1dc8b1c7fc5e1'],
  ['apps/singlefile-exporter/src/SingleFileApp.tsx','7c2d8e9e69e54054f3a95994920d801c05187f3f'],
  ['apps/singlefile-exporter/export.mjs','95ebdc93b3b0e132f4d81fb29feed30c2842331a'],
  ['apps/singlefile-exporter/package.json','fbd199d834391e0b58b32aa9d12ba30bb269bad9'],
  ['packages/sim-sdk/src/visualKit.ts','fd2964fd757e77b2473f167a4df79a81a3540832'],
  ['scripts/visual-audit.mjs','d16be8bfe52288d66dd30804c570b8ebee7d2c45']
];
const canvasId=host=>host==='web'?'simulation-canvas':'sf-canvas';
const inputId=host=>host==='web'?'param-slider-tColdK':'sf-param-tColdK';
const report={
  schema:'physforge.dot-direct.t02.carnot-boundary.v1',
  base:BASE,source:SOURCE,model:MODEL,stock:STOCK,crossedPreset:CROSSED,
  viewport:VIEWPORT,
  scope:'T02 ideal classroom Carnot boundary only: on Web and disconnected file://, test real inspector T_C at its schema edge, verify T_C remains out of the object-local scalar group whose keys are rV and n, reject out-of-range rV, commit valid rV=4.0, drag actual T_H rail down to the dependent-domain boundary T_H=T_C+50 K, independently check Carnot efficiency and thermodynamic ledger, exercise real reset without losing the edited initial request, then use the explicit crossed-reservoir stock to verify the visible invalid-request hot-source control can recover it. No camera gestures, MD dynamics, real equipment, hardware, shared UI changes, whole-model qualification, or formal admission.',
  pins:[],sourceGuards:null,offlineArtifact:null,hosts:[],network:[],pageErrors:[],completedAt:null,overall:'HOLD'
};
fs.mkdirSync(OUT,{recursive:true});
let browser=null,server=null,webContext=null,fileContext=null;
function gitBlob(file){return execFileSync('git',['rev-parse','HEAD:'+file],{cwd:ROOT,encoding:'utf8'}).trim();}
function readSource(file){return execFileSync('git',['show','HEAD:'+file],{cwd:ROOT,encoding:'utf8',maxBuffer:8*1024*1024});}
function close(actual,expected,tol,label){
  assert.ok(Number.isFinite(actual),label+' is not finite: '+actual);
  assert.ok(Math.abs(actual-expected)<=tol,label+' mismatch: '+actual+' vs '+expected+' (tol '+tol+')');
}
function check(row,name,pass,detail){
  row.checks.push({name,pass:Boolean(pass),detail});
  assert.ok(pass,name+': '+JSON.stringify(detail));
}
async function read(page,host){
  return page.getByTestId(canvasId(host)).evaluate(el=>{
    try{return JSON.parse(el.dataset.thermalRendered||'null');}catch{return null;}
  });
}
async function waitReady(page,host,expected){
  await page.waitForFunction(({id,expected})=>{
    const c=document.querySelector('[data-testid="'+id+'"]');
    if(!c?.dataset.thermalRendered)return false;
    try{
      const q=JSON.parse(c.dataset.thermalRendered);
      return q&&q.outerTime===0&&Object.entries(expected).every(([k,v])=>q[k]===v);
    }catch{return false;}
  },{id:canvasId(host),expected},{timeout:15000});
  return read(page,host);
}
async function waitInitial(page,host){
  await page.waitForFunction(id=>{
    const c=document.querySelector('[data-testid="'+id+'"]');
    if(!c?.dataset.thermalRendered)return false;
    try{return JSON.parse(c.dataset.thermalRendered)?.outerTime===0;}catch{return false;}
  },canvasId(host),{timeout:15000});
}
async function capture(page,host,label,row){
  const canvas=page.getByTestId(canvasId(host));
  const bytes=await canvas.screenshot({animations:'disabled'});
  const canvasFile=host+'-'+label+'-canvas.png';
  fs.writeFileSync(path.join(OUT,canvasFile),bytes);
  row.images.push({file:canvasFile,kind:'model-canvas',bytes:bytes.length,sha256:SHA(bytes),viewport:page.viewportSize()});
  const full=await page.screenshot({animations:'disabled'});
  const pageFile=host+'-'+label+'-page.png';
  fs.writeFileSync(path.join(OUT,pageFile),full);
  row.images.push({file:pageFile,kind:'full-page',bytes:full.length,sha256:SHA(full),viewport:page.viewportSize()});
}
function worldScreen(view,world){
  const ppm=Math.max(1,Math.min(view.width,view.height))*.24*view.scale;
  return {x:view.width*.45+view.offsetX+world.x*ppm,y:view.height*.5+view.offsetY-world.y*ppm};
}
async function canvasPoint(page,host,world){
  const canvas=page.getByTestId(canvasId(host));
  const view=await canvas.evaluate(el=>JSON.parse(el.dataset.thermalDirectViewport||'null'));
  assert.ok(view&&Number.isFinite(view.scale),'actual thermalDirectViewport is missing');
  const local=worldScreen(view,world),rect=await canvas.boundingBox();
  const size=await canvas.evaluate(el=>({width:el.clientWidth,height:el.clientHeight}));
  assert.ok(rect&&size.width>0&&size.height>0,'measured real canvas geometry is missing');
  return {x:rect.x+local.x*rect.width/size.width,y:rect.y+local.y*rect.height/size.height,world,viewport:view};
}
async function assertCanvasHit(page,host,point){
  const actual=await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.getAttribute('data-testid')??null,point);
  assert.equal(actual,canvasId(host),'real pointer coordinates must hit the native simulation canvas');
}
async function mouseDragWorld(page,host,startWorld,endWorld,steps,label){
  const start=await canvasPoint(page,host,startWorld),end=await canvasPoint(page,host,endWorld);
  await assertCanvasHit(page,host,start);
  await page.mouse.move(start.x,start.y);
  await page.waitForFunction(id=>getComputedStyle(document.querySelector('[data-testid="'+id+'"]')).cursor==='pointer',canvasId(host),{timeout:5000});
  const trustedBefore=await page.evaluate(()=>window.__pfCarnotEvents?.pointers?.length??0);
  await page.mouse.down();
  try{
    for(let i=1;i<=steps;i++){
      const f=i/steps;
      await page.mouse.move(start.x+(end.x-start.x)*f,start.y+(end.y-start.y)*f,{steps:1});
      await page.waitForTimeout(24);
    }
  }finally{await page.mouse.up();}
  const points=await page.evaluate(n=>(window.__pfCarnotEvents?.pointers||[]).slice(n),trustedBefore);
  assert.ok(points.some(e=>e.type==='pointerdown'&&e.trusted&&e.target===canvasId(host)),label+' did not start with a trusted native canvas pointerdown: '+JSON.stringify(points.slice(0,4)));
  assert.ok(points.some(e=>e.type==='pointermove'&&e.trusted&&e.target===canvasId(host)),label+' did not produce trusted native canvas pointer movement');
  return {start:{x:start.x,y:start.y,world:start.world},end:{x:end.x,y:end.y,world:end.world},steps,events:points.filter(e=>e.trusted).slice(0,12)};
}
async function dragInvalidRecovery(page,host){
  // Invalid stock's red request axis runs at y=.54; one native movement to
  // T_H=500 K recovers before the handle changes to the valid rail at y=-1.66.
  const start=await canvasPoint(page,host,{x:-1.5+3*400/1000,y:.54});
  const end=await canvasPoint(page,host,{x:-1.5+3*500/1000,y:.54});
  await assertCanvasHit(page,host,start);
  await page.mouse.move(start.x,start.y);
  await page.waitForFunction(id=>getComputedStyle(document.querySelector('[data-testid="'+id+'"]')).cursor==='pointer',canvasId(host),{timeout:5000});
  const trustedBefore=await page.evaluate(()=>window.__pfCarnotEvents?.pointers?.length??0);
  await page.mouse.down();
  try{await page.mouse.move(end.x,end.y,{steps:1});await page.waitForTimeout(40);}
  finally{await page.mouse.up();}
  const points=await page.evaluate(n=>(window.__pfCarnotEvents?.pointers||[]).slice(n),trustedBefore);
  assert.ok(points.some(e=>e.type==='pointerdown'&&e.trusted&&e.target===canvasId(host)),'invalid recovery did not start with real canvas pointerdown');
  assert.ok(points.some(e=>e.type==='pointermove'&&e.trusted&&e.target===canvasId(host)),'invalid recovery did not use real canvas pointer movement');
  return {start:{x:start.x,y:start.y,world:start.world},end:{x:end.x,y:end.y,world:end.world},events:points.filter(e=>e.trusted)};
}
function assertValidPhysics(q,label){
  assert.equal(q.cycleValid,1,label+' cycle must be physically valid');
  assert.equal(q.outerTime,0,label+' static analytic cycle must remain t=0');
  const eta=1-q.tColdK/q.tHotK;
  const w=q.molesN*8.31446261815324*(q.tHotK-q.tColdK)*Math.log(q.compressionRatioV2OverV1);
  const qIn=q.molesN*8.31446261815324*q.tHotK*Math.log(q.compressionRatioV2OverV1);
  close(q.carnotEfficiencyPct,100*eta,1e-8,label+' independent Carnot bound');
  close(q.efficiencyPct,100*eta,1e-8,label+' reversible cycle efficiency');
  close(q.sumWJ,w,1e-7,label+' independently calculated net work');
  close(q.qInJ,qIn,1e-7,label+' independently calculated isothermal heat input');
  close(q.sumQJ,q.sumWJ,1e-8,label+' cyclic first law');
  close(q.sumDuJ,0,1e-8,label+' cyclic internal-energy closure');
}
async function setupHost(host,origin){
  const context=host==='web'?webContext:fileContext;
  const page=await context.newPage();page.setDefaultTimeout(15000);
  await page.addInitScript(()=>{
    Object.defineProperty(window,'__pfCarnotEvents',{value:{pointers:[],inputs:[]},configurable:true});
    document.addEventListener('pointerdown',e=>{
      window.__pfCarnotEvents.pointers.push({type:e.type,trusted:e.isTrusted,target:e.target?.dataset?.testid??null,x:e.clientX,y:e.clientY});
    },true);
    document.addEventListener('pointermove',e=>{
      window.__pfCarnotEvents.pointers.push({type:e.type,trusted:e.isTrusted,target:e.target?.dataset?.testid??null,x:e.clientX,y:e.clientY});
    },true);
    document.addEventListener('input',e=>{
      const id=e.target?.dataset?.testid;
      if(id==='param-slider-tColdK'||id==='sf-param-tColdK')
        window.__pfCarnotEvents.inputs.push({trusted:e.isTrusted,id,value:e.target.value});
    },true);
  });
  page.on('pageerror',e=>report.pageErrors.push(host+': '+e.message));
  page.on('console',m=>{if(m.type()==='error')report.pageErrors.push(host+': '+m.text());});
  if(host==='web'){
    await page.goto(origin+'/PhysForge/?model='+MODEL,{waitUntil:'networkidle',timeout:30000});
    await page.waitForFunction(id=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===id,MODEL,{timeout:20000});
  }else{
    await page.goto(pathToFileURL(HTML).href,{waitUntil:'domcontentloaded',timeout:30000});
    const shell=page.getByTestId('singlefile-shell');
    await shell.waitFor({state:'visible',timeout:15000});
    assert.equal(await shell.getAttribute('data-model-id'),MODEL,'standalone model identity');
  }
  const select=page.getByTestId(presetId(host));
  await select.waitFor({state:'visible',timeout:15000});
  await select.selectOption(STOCK);
  await page.getByTestId(canvasId(host)).waitFor({state:'visible',timeout:15000});
  await waitInitial(page,host);
  return page;
}
async function runHost(host,origin){
  const row={host,status:'HOLD',checks:[],images:[],trustedEvents:{tCold:[],pointer:[]},boundaryDrag:null,invalidRecovery:null,before:null,after:null,error:null};
  report.hosts.push(row);
  let page=null;
  const chk=(name,pass,detail)=>check(row,name,pass,detail);
  try{
    page=await setupHost(host,origin);
    const play=page.getByTestId(host==='web'?'btn-play-pause':'sf-play-pause');
    chk('Carnot analytic model is paused/static',await play.isDisabled(),'No time integration is invoked.');
    const before=await read(page,host);row.before=before;
    chk('named ideal Carnot stock starts in requested valid domain',
      before?.mode==='cycle-carnot'&&before?.tHotK===600&&before?.tColdK===300&&before?.compressionRatioV2OverV1===2.5&&before?.molesN===1&&before?.cycleValid===1&&before?.outerTime===0,
      {actual:before,expected:{mode:'cycle-carnot',tHotK:600,tColdK:300,compressionRatioV2OverV1:2.5,molesN:1,cycleValid:1,outerTime:0}});
    assertValidPhysics(before,host+' baseline');

    const scalar=page.getByTestId('direct-scalar-carnot-cycle-scalars');
    await scalar.waitFor({state:'visible',timeout:10000});
    await scalar.click();
    const scalarKeys=await page.locator('[data-testid^="direct-scalar-value-"]').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('name')).filter(Boolean).sort());
    chk('Carnot local scalar group contains only independent volume ratio and amount, not dependent temperatures',
      JSON.stringify(scalarKeys)===JSON.stringify(['compressionRatioV2OverV1','molesN']),
      {actual:scalarKeys,expected:['compressionRatioV2OverV1','molesN']});
    const ratio=page.getByTestId('direct-scalar-value-compressionRatioV2OverV1');
    const ratioBounds=await ratio.evaluate(e=>({min:Number(e.min),max:Number(e.max),step:Number(e.step)}));
    chk('direct ratio input exposes the authored schema range and increment',
      ratioBounds.min===1.4&&ratioBounds.max===4&&ratioBounds.step===.2,ratioBounds);
    await ratio.fill('4.2');
    const invalidRatio=await ratio.evaluate(e=>({valid:e.checkValidity(),rangeOverflow:e.validity.rangeOverflow,value:e.value}));
    chk('out-of-range direct scalar is rejected by native field validation',
      invalidRatio.valid===false&&invalidRatio.rangeOverflow===true,invalidRatio);
    await ratio.locator('xpath=..').getByRole('button',{name:'应用'}).click();
    await page.waitForTimeout(80);
    const unchanged=await read(page,host);
    chk('rejected direct ratio leaves the actual analytic model untouched',
      unchanged?.compressionRatioV2OverV1===2.5&&unchanged?.cycleValid===1,
      {actual:unchanged,requestedOutOfRange:4.2});
    await ratio.fill('4.0');
    const maxValidity=await ratio.evaluate(e=>({valid:e.checkValidity(),value:e.value}));
    chk('schema maximum ratio is a valid native input',maxValidity.valid&&Number(maxValidity.value)===4,maxValidity);
    await ratio.locator('xpath=..').getByRole('button',{name:'应用'}).click();
    await waitReady(page,host,{mode:'cycle-carnot',compressionRatioV2OverV1:4});
    let q=await read(page,host);
    chk('valid direct ratio commits as an initial analytic request',q?.compressionRatioV2OverV1===4&&q?.outerTime===0,q);
    assertValidPhysics(q,host+' ratio maximum');

    const cold=page.getByTestId(inputId(host));
    await cold.scrollIntoViewIfNeeded();
    const coldBounds=await cold.evaluate(e=>({min:Number(e.min),max:Number(e.max),step:Number(e.step),value:Number(e.value)}));
    chk('cold-reservoir remains an exact inspector parameter with its authored bounds',
      coldBounds.min===200&&coldBounds.max===450&&coldBounds.step===25,coldBounds);
    await cold.focus();
    await cold.press('End');
    await page.waitForFunction(({id,host})=>{
      const c=document.querySelector('[data-testid="'+(host==='web'?'simulation-canvas':'sf-canvas')+'"]');
      const e=document.querySelector('[data-testid="'+id+'"]');
      if(!c?.dataset.thermalRendered||!e)return false;
      const q=JSON.parse(c.dataset.thermalRendered);
      return Number(e.value)===450&&q.tColdK===450&&q.outerTime===0;
    },{id:inputId(host),host},{timeout:10000});
    const tcEvent=await page.evaluate(id=>(window.__pfCarnotEvents.inputs||[]).filter(e=>e.id===id).slice(-1)[0],inputId(host));
    row.trustedEvents.tCold=tcEvent??null;
    chk('T_C reaches its maximum only through a trusted real keyboard edit',
      tcEvent?.trusted===true&&Number(tcEvent.value)===450,tcEvent);
    q=await read(page,host);
    chk('inspector T_C=450 remains a valid state while T_H=600',
      q?.tHotK===600&&q?.tColdK===450&&q?.cycleValid===1&&q?.outerTime===0,q);
    assertValidPhysics(q,host+' cold maximum');

    row.boundaryDrag=await mouseDragWorld(page,host,{x:-1.85+(600-400)/500*1.6,y:-1.66},{x:-1.85+(500-400)/500*1.6,y:-1.66},8,host+' dependent hot-source lower-bound');
    await waitReady(page,host,{mode:'cycle-carnot',tHotK:500,tColdK:450,compressionRatioV2OverV1:4,cycleValid:1});
    q=await read(page,host);row.after=q;
    chk('real T_H drag clamps at least one authored increment above T_C',
      q?.tHotK===500&&q?.tColdK===450&&q?.tHotK>q?.tColdK&&q?.cycleValid===1&&q?.outerTime===0,q);
    assertValidPhysics(q,host+' dependent lower boundary');
    await capture(page,host,'valid-dependent-boundary',row);

    const reset=host==='web'?page.getByTestId('btn-reset').first():page.getByRole('button',{name:'复位',exact:true});
    await reset.click();
    await page.waitForFunction(({id,host})=>{
      const c=document.querySelector('[data-testid="'+(host==='web'?'simulation-canvas':'sf-canvas')+'"]');
      if(!c?.dataset.thermalRendered)return false;
      const q=JSON.parse(c.dataset.thermalRendered);
      return q?.outerTime===0&&q?.tHotK===500&&q?.tColdK===450&&q?.compressionRatioV2OverV1===4&&q?.cycleValid===1;
    },{id:canvasId(host),host},{timeout:8000});
    const resetState=await read(page,host);
    chk('actual reset reinitializes the edited static request without crossing or dropping its values',
      resetState?.tHotK===500&&resetState?.tColdK===450&&resetState?.compressionRatioV2OverV1===4&&resetState?.molesN===1&&resetState?.cycleValid===1&&resetState?.outerTime===0,resetState);
    assertValidPhysics(resetState,host+' after reset');
    await capture(page,host,'after-real-reset',row);

    await page.getByTestId(presetId(host)).selectOption(CROSSED);
    await waitReady(page,host,{mode:'cycle-carnot',tHotK:400,tColdK:450,compressionRatioV2OverV1:2.5,cycleValid:0});
    const invalid=await read(page,host);
    chk('explicit crossed-reservoir request is clearly invalid and emits no efficiency',
      invalid?.cycleValid===0&&invalid?.outerTime===0&&!Object.prototype.hasOwnProperty.call(invalid,'efficiencyPct')&&!Object.prototype.hasOwnProperty.call(invalid,'carnotEfficiencyPct'),invalid);
    await capture(page,host,'crossed-request-no-cycle',row);

    row.invalidRecovery=await dragInvalidRecovery(page,host);
    await waitReady(page,host,{mode:'cycle-carnot',tHotK:500,tColdK:450,compressionRatioV2OverV1:2.5,cycleValid:1});
    const recovered=await read(page,host);
    chk('one authentic drag from the visible invalid-request axis recovers a valid Carnot cycle',
      recovered?.tHotK===500&&recovered?.tColdK===450&&recovered?.tHotK>recovered?.tColdK&&recovered?.cycleValid===1&&recovered?.outerTime===0,recovered);
    assertValidPhysics(recovered,host+' invalid recovery');
    await capture(page,host,'crossed-request-recovered',row);
    row.status=row.checks.every(c=>c.pass)?'SCOPED_PASS':'HOLD';
  }catch(e){
    row.status='HOLD';row.error=String(e?.stack||e);
    if(page)await capture(page,host,'hold-state',row).catch(()=>{});
  }finally{if(page)await page.close().catch(()=>{});}
  return row;
}
async function main(){
  assert.equal(execFileSync('git',['rev-parse','HEAD'],{cwd:ROOT,encoding:'utf8'}).trim(),SOURCE,'exact candidate source SHA');
  const pins=PINS.map(([file,expected])=>({path:file,expected,actual:gitBlob(file)}));
  report.pins=pins;
  for(const p of pins)assert.equal(p.actual,p.expected,'R372 source/product pin changed: '+p.path);
  const plugin=readSource('simulations/thermo-cycles-kinetic-md/plugin.ts');
  const engine=readSource('simulations/thermo-cycles-kinetic-md/engine.ts');
  report.sourceGuards={
    dependentTemperatureSchema:plugin.includes("key: 'tHotK'")&&plugin.includes("min: 400, max: 900, step: 50")&&plugin.includes("key: 'tColdK'")&&plugin.includes("min: 200, max: 450, step: 25"),
    carnotGroupExcludesBothTemperatures:plugin.includes("id:'carnot-cycle-scalars'")&&plugin.includes("keys:['compressionRatioV2OverV1','molesN']"),
    hotRailHasStrictDependentMinimum:plugin.includes("const minimumHot=Math.max(400,(Math.floor(p.tColdK/50)+1)*50)")&&plugin.includes("tHotK:Math.max(minimumHot,Math.min(900,snapped))"),
    invalidCycleOmitsEfficiencyReadouts:engine.includes("if(!c.valid)return {t:0,cycleValid:0};")
  };
  for(const [key,pass] of Object.entries(report.sourceGuards))assert.ok(pass,'R372 source contract guard failed: '+key);
  const stdout=execFileSync(process.execPath,[path.join(ROOT,'apps/singlefile-exporter/export.mjs'),'--model',MODEL,'--preset',STOCK,'--out',HTML],
    {cwd:ROOT,encoding:'utf8',timeout:300000,maxBuffer:8*1024*1024});
  const html=fs.readFileSync(HTML);
  report.offlineArtifact={path:path.relative(ROOT,HTML),bytes:html.length,sha256:SHA(html),builtFrom:SOURCE,productEquivalentTo:BASE,
    model:MODEL,preset:STOCK,status:'BUILT_FROM_EXACT_R372_PRODUCT',stdout:stdout.trim().slice(-1000)};
  const launched=await launchBrowser();browser=launched;
  server=await startDistServer();
  webContext=await browser.newContext({viewport:VIEWPORT,deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
  await webContext.route('**/*',route=>{
    let u;try{u=new URL(route.request().url());}catch{return route.continue();}
    if((u.protocol==='http:'||u.protocol==='https:')&&u.origin!==server.origin){report.network.push({host:'web',url:u.href});return route.abort();}
    return route.continue();
  });
  fileContext=await browser.newContext({viewport:VIEWPORT,deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',offline:true});
  await fileContext.route('**/*',route=>{
    let u;try{u=new URL(route.request().url());}catch{return route.continue();}
    if(u.protocol==='http:'||u.protocol==='https:'){report.network.push({host:'file',url:u.href});return route.abort();}
    return route.continue();
  });
  if(!FILE_ONLY)await runHost('web',server.origin);
  await runHost('file',server.origin);
  if(report.network.length)report.overall='HOLD_EXTERNAL_NETWORK';
  else if(report.pageErrors.length)report.overall='HOLD_BROWSER_ERRORS';
  else report.overall=report.hosts.length===(FILE_ONLY?1:2)&&report.hosts.every(r=>r.status==='SCOPED_PASS')?
    'PASS_SCOPED_T02_CARNOT_BOUNDARY':'HOLD_T02_CARNOT_BOUNDARY';
}
try{await main();}
catch(e){report.overall='HOLD';report.fatal=String(e?.stack||e);}
finally{
  report.completedAt=new Date().toISOString();
  const out=path.join(OUT,'report.json');
  fs.writeFileSync(out,JSON.stringify(report,null,2)+'\n');
  fs.writeFileSync(path.join(OUT,'report.sha256'),SHA(fs.readFileSync(out))+'  report.json\n');
  process.stdout.write(JSON.stringify(report,null,2)+'\n');
  if(fileContext)await fileContext.close().catch(()=>{});
  if(webContext)await webContext.close().catch(()=>{});
  if(browser)await browser.close().catch(()=>{});
  if(server?.server)await new Promise(resolve=>server.server.close(resolve));
  if(report.overall!=='PASS_SCOPED_T02_CARNOT_BOUNDARY')process.exitCode=1;
}