#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';

// Two missing, benign E10 uniform-field classroom stocks only.
// This proves native scalar-input plus bounded zero-force straight motion;
// it deliberately does not claim 3D ray picking, apparatus, or hardware.
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const BASE='4e72db33ee4d7bf486f7c26d1e69e48a2a72e94a'; // canonical R542
const SOURCE=(process.env.GITHUB_SHA||execFileSync('git',['rev-parse','HEAD'],{cwd:ROOT,encoding:'utf8'}).trim()).trim();
const MODEL='em-3d-magnetic-fields';
const VIEWPORT={width:1440,height:900};
const OUT=path.resolve(ROOT,'artifacts/dot-direct-e10-uniform-zero-parallel-r542');
const SHA=b=>createHash('sha256').update(b).digest('hex');
const PRESETS=[
  {id:'uniform-zero-field',title:'零磁场 · 匀速直线',uniformBz:0,qOverM:1,vPerp:1.5,vParallel:1.0},
  {id:'uniform-parallel-only',title:'沿轴向入射 · 无洛伦兹力',uniformBz:2,qOverM:1,vPerp:0,vParallel:1.0}
];
const PINS=[
  ['simulations/em-3d-magnetic-fields/engine.ts','63abd781e78423ba7d718c91cabe807105805ed5'],
  ['simulations/em-3d-magnetic-fields/engine.test.ts','13f36849a291d640480be01c9a72e9ea5d54e65b'],
  ['simulations/em-3d-magnetic-fields/plugin.ts','44dc821161ba4601464d202c88b8fb362268a4ff'],
  ['simulations/em-3d-magnetic-fields/presets.ts','9a96f1632662e0e3310340f3448e90c4dbc53493'],
  ['simulations/em-3d-magnetic-fields/PHYSICS_SPEC.md','701a68d0f0de7715a29f6425354b9ea99f20713a'],
  ['apps/web/src/components/SimulationStage.tsx','43f77395234a3bdb571c3477398b4ff2d3c4c285'],
  ['apps/web/src/components/RightControlPanel.tsx','c5e93d85ab46b2ac8a8898e209e775639122d23e'],
  ['apps/singlefile-exporter/src/SingleFileApp.tsx','b43cf71fe6dc4d9c624666b791a3cab1f9fadd8c'],
  ['apps/singlefile-exporter/export.mjs','0e8099e5bec793ccf75c72a2d57f983a6eec17bc'],
  ['scripts/visual-audit.mjs','d16be8bfe52288d66dd30804c570b8ebee7d2c45'],
  ['scripts/audit-dot-direct-e10-singleloop-web-r503.mjs','b033d4300da0442936c3d7acbefa52afccc63ad3'],
  ['scripts/audit-dot-direct-e10-singleloop-offline-readback.mjs','6328715be622cf5a740f082ff21a458a374364ab'],
  ['docs/final-parallel/direct-manipulation-dot/R506_E10_LOOP_PAIRED_AND_C02_CAMERA.md','3f50526b601ff4e7c7dad1855570a84b151c6ba2'],
  ['docs/final-parallel/direct-manipulation-dot/PRESET_DIRECT_PROGRESS.tsv','10970e25c3eea94c334d596c43e78d519550ca42']
];
const report={
  schema:'physforge.dot-direct.e10.uniform-zero-parallel-native-motion.v1',
  base:BASE,source:SOURCE,model:MODEL,presets:PRESETS.map(x=>x.id),
  scope:'Only the two authored ideal uniform-field classroom stocks uniform-zero-field and uniform-parallel-only. In real Web 2D projection and two independently exported true file:// HTML witnesses, confirm exact authored t=0 inputs, use one actual schema-valid native vParallel slider step, then play a bounded interval and compare rendered state against p(t)=p0+v0*t and a=(q/m)(v×B)=0. No 3D ray-picking, additional E10 stocks, equipment, hardware, trajectories for operational design, or formal A–G/model closure is claimed.',
  pins:[],sourceGuards:null,webRows:[],fileRows:[],offlineArtifacts:[],network:[],pageErrors:[],completedAt:null,overall:'HOLD'
};
const norm=v=>Math.hypot(v.x,v.y,v.z);
const add=(a,b)=>({x:a.x+b.x,y:a.y+b.y,z:a.z+b.z});
const sub=(a,b)=>({x:a.x-b.x,y:a.y-b.y,z:a.z-b.z});
const scale=(a,k)=>({x:a.x*k,y:a.y*k,z:a.z*k});
const cross=(a,b)=>({x:a.y*b.z-a.z*b.y,y:a.z*b.x-a.x*b.z,z:a.x*b.y-a.y*b.x});
const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z;
function check(name,pass,detail){assert.ok(pass,name+': '+JSON.stringify(detail));}
function gitBlob(file){return execFileSync('git',['rev-parse','HEAD:'+file],{cwd:ROOT,encoding:'utf8'}).trim();}
function readSource(file){return execFileSync('git',['show','HEAD:'+file],{cwd:ROOT,encoding:'utf8',maxBuffer:12*1024*1024});}
function stateOf(raw,host){
  assert.ok(raw&&typeof raw==='object','actual rendered magnetic dataset exists');
  if(host==='web')return {t:Number(raw.t),geometryType:raw.geometryType,uniformBz:Number(raw.uniformBz),
    qOverM:Number(raw.qOverM),vPerp:Number(raw.vPerp),vParallel:Number(raw.vParallel),
    position:raw.position,velocity:raw.velocity,B:raw.B,a:raw.a,
    fieldDefined:raw.fieldDefined,domainHalted:raw.domainHalted,
    speed:Math.hypot(raw.velocity?.x??NaN,raw.velocity?.y??NaN,raw.velocity?.z??NaN),
    ke:.5*Math.pow(Math.hypot(raw.velocity?.x??NaN,raw.velocity?.y??NaN,raw.velocity?.z??NaN),2)};
  return {t:Number(raw.t),geometryType:raw.geometryType,uniformBz:Number(raw.uniformBz),
    qOverM:Number(raw.qOverM),vPerp:Number(raw.vPerp),vParallel:Number(raw.vParallel),
    position:{x:Number(raw.x),y:Number(raw.y),z:Number(raw.z)},
    velocity:{x:Number(raw.vx),y:Number(raw.vy),z:Number(raw.vz)},
    B:{x:Number(raw.bxT),y:Number(raw.byT),z:Number(raw.bzT)},
    a:{x:Number(raw.ax),y:Number(raw.ay),z:Number(raw.az)},
    fieldDefined:Number(raw.fieldDefined),domainHalted:Number(raw.domainHalted),
    speed:Number(raw.speed),ke:Number(raw.ke),vDotF:Number(raw.vDotF)};
}
function verifyUniform(raw,host,row,vParallel,referencePosition){
  const s=stateOf(raw,host);
  assert.equal(s.geometryType,'uniform-helix');
  assert.equal(s.uniformBz,row.uniformBz);
  assert.equal(s.qOverM,row.qOverM);
  assert.equal(s.vPerp,row.vPerp);
  assert.equal(s.vParallel,vParallel);
  assert.ok(Number.isFinite(s.t)&&s.t>=0);
  assert.ok(s.fieldDefined===true||s.fieldDefined===1,'field is defined for the ideal uniform model');
  assert.ok(s.domainHalted===false||s.domainHalted===0,'neither ideal stock may halt');
  const expectedB={x:0,y:0,z:row.uniformBz};
  const expectedV={x:row.vPerp,y:0,z:vParallel};
  const expectedA=scale(cross(expectedV,expectedB),row.qOverM);
  const err=(a,b)=>norm(sub(a,b));
  assert.ok(err(s.B,expectedB)<=1e-12,'actual field agrees with authored uniform Bz');
  assert.ok(err(s.a,expectedA)<=1e-10,'actual Lorentz acceleration agrees with q/m(v cross B)');
  assert.ok(norm(expectedA)<=1e-12,'selected stock is truly zero-force');
  assert.ok(err(s.velocity,expectedV)<=1e-10,'actual velocity equals authored initial velocity');
  if(referencePosition)assert.ok(err(s.position,referencePosition)<=1e-9,'actual position agrees with independent straight-line oracle');
  const computedSpeed=norm(s.velocity),computedKe=.5*computedSpeed*computedSpeed;
  assert.ok(Math.abs(s.speed-computedSpeed)<=1e-10,'rendered speed agrees with independent vector norm');
  assert.ok(Math.abs(s.ke-computedKe)<=1e-10,'rendered specific kinetic energy agrees with independent v²/2');
  assert.ok(Math.abs(dot(s.velocity,s.a))<=1e-10,'zero Lorentz work rate');
  if(host==='file')assert.ok(Math.abs(Number(raw.vDotF))<=1e-10,'standalone readout reports zero v·a');
  return s;
}
async function readRaw(page,host){
  const selector=host==='web'?'[data-testid="simulation-canvas"]':'[data-testid="sf-canvas"]';
  return page.locator(selector).evaluate(el=>JSON.parse(el.dataset.magneticRendered||'null'));
}
async function capture(page,dir,host,preset,tag){
  const name=host+'-'+preset+'-'+tag+'.png',file=path.join(dir,name);
  const bytes=await page.screenshot({path:file});
  report[host==='web'?'webRows':'fileRows'].find(x=>x.preset===preset).screenshots.push({file:path.relative(ROOT,file),bytes:bytes.length,sha256:SHA(bytes)});
}
async function expandWebParameterPanel(page){
  const panel=page.getByTestId('right-control-panel');
  if(!await panel.isVisible().catch(()=>false)){
    if(!await page.getByTestId('tools-menu').isVisible().catch(()=>false))await page.getByTestId('btn-tools-menu').click();
    await page.getByTestId('btn-tools-parameter-panel').click();
  }
}
async function editNativeParallelSpeed(page,host,row){
  const id=host==='web'?'param-slider-vParallel':'sf-param-vParallel';
  const slider=page.getByTestId(id);
  if(host==='web'){
    await expandWebParameterPanel(page);
    if(!await slider.isVisible().catch(()=>false))await page.getByText('更多参数与图层',{exact:false}).first().click();
  }else{
    const toggle=page.getByTestId('sf-toggle-parameters');
    if(await toggle.getAttribute('aria-expanded')!=='true')await toggle.click();
  }
  await slider.waitFor({state:'visible'});
  const info=await slider.evaluate(el=>({type:el.type,min:el.min,max:el.max,step:el.step,value:el.value,parentText:el.parentElement?.innerText??''}));
  check(host+' actual native vParallel control is valid, labelled, and at authored value',
    info.type==='range'&&Number(info.min)===-2&&Number(info.max)===2&&Number(info.step)===0.2&&Number(info.value)===row.vParallel&&(info.parentText.includes('轴向初速度 v∥')||info.parentText.includes('初始 z 向速度'))&&info.parentText.includes('m/s'),info);
  await slider.evaluate((el,hostId)=>{
    window.__e10UniformNativeEvents=[];
    document.addEventListener('input',e=>{
      if(e.target?.getAttribute?.('data-testid')===hostId)window.__e10UniformNativeEvents.push({type:'input',value:e.target.value,trusted:e.isTrusted});
    },true);
  },id);
  await slider.focus();
  await page.keyboard.press('ArrowRight');
  const finalValue=Number((row.vParallel+0.2).toFixed(10));
  await page.waitForFunction(({hostId,value,hostName})=>{
    const input=document.querySelector('[data-testid="'+hostId+'"]');
    const canvas=document.querySelector(hostName==='web'?'[data-testid="simulation-canvas"]':'[data-testid="sf-canvas"]');
    let d;try{d=JSON.parse(canvas?.dataset.magneticRendered||'null');}catch{}
    const rendered=Number(d?.vParallel);
    return Number(input?.value)===value&&rendered===value&&Number(d?.t)===0;
  },{hostId:id,value:finalValue,hostName:host});
  const events=await page.evaluate(()=>window.__e10UniformNativeEvents||[]);
  check(host+' trusted native vParallel input changes the live canvas at t=0',
    events.some(e=>e.type==='input'&&e.trusted&&Number(e.value)===finalValue),{info,events,finalValue});
  const actualValue=Number(await slider.inputValue());
  assert.equal(actualValue,finalValue,'native slider committed exactly one schema step');
  const state=await readRaw(page,host);
  const verified=verifyUniform(state,host,row,finalValue,{x:0.4,y:0,z:-1.2});
  return {slider:{...info,finalValue},events,rendered:verified};
}
async function playBounded(page,host,row,sourceState){
  const selector=host==='web'?'[data-testid="simulation-canvas"]':'[data-testid="sf-canvas"]';
  const button=page.getByTestId(host==='web'?'btn-play-pause':'sf-play-pause').first();
  await button.waitFor({state:'visible'});
  await button.click();
  await page.waitForFunction(sel=>{
    let d;try{d=JSON.parse(document.querySelector(sel)?.dataset.magneticRendered||'null');}catch{}
    return Number.isFinite(Number(d?.t))&&Number(d.t)>=0.12&&Number(d.t)<0.65;
  },selector,{timeout:10000});
  await button.click();
  await page.waitForTimeout(90);
  const raw=await readRaw(page,host),evolved=verifyUniform(raw,host,row,sourceState.vParallel,null);
  const t=evolved.t;
  assert.ok(t>=0.12&&t<0.65,'actual run remained in the bounded interval');
  const expectedPosition=add(sourceState.position,scale(sourceState.velocity,t));
  const positionError=norm(sub(evolved.position,expectedPosition));
  assert.ok(positionError<=1e-6,'bounded actual motion matches p0+v0*t; error='+positionError);
  assert.ok(norm(sub(evolved.velocity,sourceState.velocity))<=1e-10,'zero force preserves velocity');
  assert.ok(Math.abs(evolved.ke-sourceState.ke)<=1e-10,'zero force preserves specific kinetic energy');
  await page.waitForTimeout(100);
  const stable=stateOf(await readRaw(page,host),host);
  assert.ok(Math.abs(stable.t-t)<=1e-9,'paused simulation time stays stable');
  return {t,position:evolved.position,velocity:evolved.velocity,B:evolved.B,a:evolved.a,
    speed:evolved.speed,ke:evolved.ke,vDotA:dot(evolved.velocity,evolved.a),
    expectedPosition,positionError,pausedTimeStable:true};
}
async function runWebRow(site,browser,row){
  const item={host:'web',preset:row.id,screenshots:[],status:'HOLD'};
  report.webRows.push(item);
  const context=await browser.newContext({viewport:VIEWPORT,deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
  await context.route('**/*',route=>{
    const u=route.request().url();
    if(/^https?:/.test(u)&&!u.startsWith(site.origin+'/')){report.network.push({host:'web',url:u});return route.abort();}
    return route.continue();
  });
  const page=await context.newPage();page.setDefaultTimeout(16000);
  page.on('pageerror',e=>report.pageErrors.push({host:'web',error:String(e)}));
  page.on('console',m=>{if(m.type()==='error')report.pageErrors.push({host:'web',error:m.text()});});
  try{
    await page.goto(site.origin+'/PhysForge/?model='+MODEL,{waitUntil:'domcontentloaded'});
    await page.waitForFunction(m=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===m,MODEL);
    await selectPreset(page,row.id,true);
    const canvas=page.getByTestId('simulation-canvas');
    if(!await canvas.isVisible().catch(()=>false)){
      const view=p=>p.getByTestId('btn-view-3d');
      if(!await view(page).isVisible().catch(()=>false))await page.getByTestId('btn-tools-menu').click();
      await view(page).waitFor({state:'visible'});
      await view(page).click();
      if(await page.getByTestId('tools-menu').isVisible().catch(()=>false))await page.getByTestId('btn-tools-menu').click();
    }
    await canvas.waitFor({state:'visible'});
    await page.waitForFunction(()=>{
      let d;try{d=JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.magneticRendered||'null');}catch{}
      return d?.geometryType==='uniform-helix'&&Number(d?.t)===0;
    });
    const raw=await readRaw(page,'web');
    const authored=verifyUniform(raw,'web',row,row.vParallel,{x:0.4,y:0,z:-1.2});
    item.authored={position:authored.position,velocity:authored.velocity,B:authored.B,a:authored.a,ke:authored.ke,t:authored.t,
      params:{geometryType:authored.geometryType,uniformBz:authored.uniformBz,qOverM:authored.qOverM,vPerp:authored.vPerp,vParallel:authored.vParallel}};
    await capture(page,OUT,'web',row.id,'authored-t0');
    const edit=await editNativeParallelSpeed(page,'web',row);
    item.nativeControl=edit.slider;item.nativeEvents=edit.events;
    item.editedT0=edit.rendered;
    await capture(page,OUT,'web',row.id,'native-valid-edit-t0');
    item.motion=await playBounded(page,'web',row,edit.rendered);
    await capture(page,OUT,'web',row.id,'bounded-straight-motion');
    item.status='PASS_SCOPED';
  }finally{await context.close();}
}
async function runFileRow(browser,row){
  const item={host:'file',preset:row.id,screenshots:[],status:'HOLD'};
  report.fileRows.push(item);
  const htmlPath=path.join(OUT,row.id+'.html');
  const stdout=execFileSync(process.execPath,[path.join(ROOT,'apps/singlefile-exporter/export.mjs'),
    '--model',MODEL,'--preset',row.id,'--out',htmlPath],{cwd:ROOT,encoding:'utf8',timeout:300000,maxBuffer:8*1024*1024});
  const html=fs.readFileSync(htmlPath);
  const artifact={preset:row.id,path:path.relative(ROOT,htmlPath),bytes:html.length,sha256:SHA(html),
    builtFrom:SOURCE,model:MODEL,offline:true,exportStdout:stdout.trim().slice(-900)};
  report.offlineArtifacts.push(artifact);
  const context=await browser.newContext({viewport:VIEWPORT,deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',offline:true});
  await context.route('**/*',route=>{
    const u=route.request().url();
    if(/^https?:/.test(u)){report.network.push({host:'file',preset:row.id,url:u});return route.abort();}
    return route.continue();
  });
  const page=await context.newPage();page.setDefaultTimeout(16000);
  page.on('pageerror',e=>report.pageErrors.push({host:'file',error:String(e)}));
  page.on('console',m=>{if(m.type()==='error')report.pageErrors.push({host:'file',error:m.text()});});
  try{
    await page.goto(pathToFileURL(htmlPath).href,{waitUntil:'domcontentloaded',timeout:30000});
    assert.equal(new URL(page.url()).protocol,'file:');
    assert.equal(await page.evaluate(()=>navigator.onLine),false,'real standalone browser context stays offline');
    const shell=page.getByTestId('singlefile-shell');
    await shell.waitFor({state:'visible'});
    assert.equal(await shell.getAttribute('data-model-id'),MODEL);
    const initialRaw=await readRaw(page,'file');
    const authored=verifyUniform(initialRaw,'file',row,row.vParallel,{x:0.4,y:0,z:-1.2});
    item.authored={position:authored.position,velocity:authored.velocity,B:authored.B,a:authored.a,ke:authored.ke,t:authored.t,
      params:{geometryType:authored.geometryType,uniformBz:authored.uniformBz,qOverM:authored.qOverM,vPerp:authored.vPerp,vParallel:authored.vParallel}};
    await capture(page,OUT,'file',row.id,'authored-t0');
    const edit=await editNativeParallelSpeed(page,'file',row);
    item.nativeControl=edit.slider;item.nativeEvents=edit.events;
    item.editedT0=edit.rendered;
    await capture(page,OUT,'file',row.id,'native-valid-edit-t0');
    item.motion=await playBounded(page,'file',row,edit.rendered);
    await capture(page,OUT,'file',row.id,'bounded-straight-motion');
    item.status='PASS_SCOPED';
  }finally{await context.close();}
}
async function main(){
  assert.match(SOURCE,/^[a-f0-9]{40}$/,'exact public workflow source SHA is required');
  assert.equal(execFileSync('git',['rev-parse','HEAD'],{cwd:ROOT,encoding:'utf8'}).trim(),SOURCE,'runner checks out exact source');
  execFileSync('git',['merge-base','--is-ancestor',BASE,SOURCE],{cwd:ROOT});
  fs.mkdirSync(OUT,{recursive:true});
  report.pins=PINS.map(([file,expected])=>({path:file,expected,actual:gitBlob(file)}));
  for(const pin of report.pins)assert.equal(pin.actual,pin.expected,'pinned model/host/evidence source changed: '+pin.path);
  const plugin=readSource('simulations/em-3d-magnetic-fields/plugin.ts');
  const engine=readSource('simulations/em-3d-magnetic-fields/engine.ts');
  const presets=readSource('simulations/em-3d-magnetic-fields/presets.ts');
  const engineTest=readSource('simulations/em-3d-magnetic-fields/engine.test.ts');
  const stage=readSource('apps/web/src/components/SimulationStage.tsx');
  const panel=readSource('apps/web/src/components/RightControlPanel.tsx');
  const fileApp=readSource('apps/singlefile-exporter/src/SingleFileApp.tsx');
  const progress=readSource('docs/final-parallel/direct-manipulation-dot/PRESET_DIRECT_PROGRESS.tsv');
  report.sourceGuards={
    zeroStockAuthoredExact:/\{id:'uniform-zero-field'[^}]*geometryType:'uniform-helix',uniformBz:0,qOverM:1,vPerp:1\.5,vParallel:1\}/.test(presets),
    parallelOnlyStockAuthoredExact:/\{id:'uniform-parallel-only'[^}]*geometryType:'uniform-helix',uniformBz:2,qOverM:1,vPerp:0,vParallel:1\}/.test(presets),
    bothStocksStillNotRunInPinnedProgress:PRESETS.every(row=>{
      const line=progress.split('\n').find(x=>x.startsWith(MODEL+'\t'+row.id+'\t'));
      return Boolean(line&&line.includes('\tNOT_RUN\tNOT_RUN\t'));
    }),
    validNativeVParallelSchemaAndUniformModeField:plugin.includes("{ key: 'vParallel', kind: 'number', label: '轴向初速度 v∥', unit: 'm/s', min: -2, max: 2, step: 0.2, defaultValue: 0.7 }")&&plugin.includes("['geometryType','uniformBz','qOverM','vPerp','vParallel']"),
    actualUniformFieldIsZOnlyAndStraightInitialState:engine.includes("if (params.geometryType === 'uniform-helix')")&&engine.includes("return { x: 0, y: 0, z: params.uniformBz };")&&engine.includes("const vel: Vec3 = { x: params.vPerp, y: 0, z: params.vParallel };"),
    unitOracleAlreadyCoversZeroAndParallelStraightMotion:engineTest.includes("zero charge, zero B and parallel-only yield exact straight motion"),
    web2DCanvasExposesActualRenderedE10State:stage.includes("canvas.dataset.magneticRendered=JSON.stringify({t:s.t")&&stage.includes("position:s.position,velocity:s.velocity,B:s.fieldDefined?s.bAtParticle:null,a:s.fieldDefined?s.lorentzForce:null"),
    nativeWebPanelOwnsParameterizedRangeInput:panel.includes('data-testid={`param-slider-${field.key}`}'),
    standaloneBuildUsesRealPresetAndE10CanvasReadback:fileApp.includes('canvas.dataset.magneticRendered=JSON.stringify({t:frame.t')&&fileApp.includes("data-testid={'sf-param-'+field.key}")&&fileApp.includes('data-testid="sf-play-pause"'),
    onlyThisModelOfflineExporter:readSource('apps/singlefile-exporter/export.mjs').includes("'em-3d-magnetic-fields'")
  };
  for(const [name,pass] of Object.entries(report.sourceGuards))check('source contract '+name,pass,{pass});
  const site=await startDistServer(),browser=await launchBrowser();
  try{
    for(const row of PRESETS)await runWebRow(site,browser,row);
    for(const row of PRESETS)await runFileRow(browser,row);
  }finally{
    await browser.close();
    await new Promise(r=>site.server.close(r));
  }
  assert.deepEqual(report.network,[],'no external network access');
  assert.deepEqual(report.pageErrors,[],'no browser/console errors');
  check('two Web and two disconnected file scoped rows passed',
    report.webRows.length===2&&report.fileRows.length===2&&
    report.webRows.every(x=>x.status==='PASS_SCOPED')&&report.fileRows.every(x=>x.status==='PASS_SCOPED'),
    {web:report.webRows.map(x=>[x.preset,x.status]),file:report.fileRows.map(x=>[x.preset,x.status])});
  report.overall='PASS_SCOPED_E10_UNIFORM_ZERO_PARALLEL_WEB_AND_FILE';
}
try{await main();}
catch(e){report.overall='HOLD';report.fatal=String(e?.stack||e);}
finally{
  report.completedAt=new Date().toISOString();
  fs.mkdirSync(OUT,{recursive:true});
  const reportPath=path.join(OUT,'report.json');
  fs.writeFileSync(reportPath,JSON.stringify(report,null,2)+'\n');
  fs.writeFileSync(path.join(OUT,'report.sha256'),SHA(fs.readFileSync(reportPath))+'  report.json\n');
  process.stdout.write(JSON.stringify(report,null,2)+'\n');
  if(report.overall!=='PASS_SCOPED_E10_UNIFORM_ZERO_PARALLEL_WEB_AND_FILE')process.exitCode=1;
}
