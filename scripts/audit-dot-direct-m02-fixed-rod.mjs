#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';

// One missing M02 stock only: fixed-rod support-moment, using the actual
// rope-angle handle. This is a narrow dual-host candidate, not full M02 signoff.
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const BASE='868e3f50cd2681b10028d5bf48b11303baf3fdfe';
const SOURCE=(process.env.GITHUB_SHA||execFileSync('git',['rev-parse','HEAD'],{cwd:ROOT,encoding:'utf8'}).trim()).trim();
const PRODUCT=(process.env.PHYSFORGE_PRODUCT_SHA||BASE).trim();
const WEB_ONLY=process.argv.includes('--web-only');
const MODEL='mech-dynamic-equilibrium';
const PRESET='fixed-rod-support-moment';
const DATASET='equilibrium';
const VIEWPORT={width:1440,height:900};
const CASE={mass:2,baseAngleDeg:30,startAngleDeg:60,targetAngleDeg:80,rodLengthM:1.2,pullForceN:8,g:9.8};
const OUT=path.resolve(ROOT,'artifacts/dot-direct-m02-fixed-rod');
const OFFLINE_HTML=path.join(OUT,'fixed-rod-support-moment.html');
const SHA=b=>createHash('sha256').update(b).digest('hex');
const PINS=[
  ['simulations/mech-dynamic-equilibrium/plugin.ts','87f1a31ff8b45b9187bf3bf74c08fbce2ae53f9e'],
  ['simulations/mech-dynamic-equilibrium/presets.ts','05a9a0d399732fc47b7b915aee114b8ca2be4c40'],
  ['simulations/mech-dynamic-equilibrium/engine.ts','1920d32059de8bbe4dbce4937f3d4d0d81aed3a2'],
  ['apps/singlefile-exporter/src/SingleFileApp.tsx','7c2d8e9e69e54054f3a95994920d801c05187f3f'],
  ['apps/singlefile-exporter/export.mjs','95ebdc93b3b0e132f4d81fb29feed30c2842331a'],
  ['apps/web/src/App.tsx','474fb402dd40d8d87cb23c1f59dbfb0173e62480'],
  ['apps/web/src/components/RightControlPanel.tsx','efac3d0d7d139e90e03513148dd24e8ec9439a62'],
  ['packages/sim-sdk/src/visualKit.ts','fd2964fd757e77b2473f167a4df79a81a3540832'],
  ['packages/physics-core/src/units/index.ts','09ec52faa39161c005d74ece6d6f991b726c88fe'],
  ['scripts/visual-audit.mjs','d16be8bfe52288d66dd30804c570b8ebee7d2c45'],
  ['package.json','5a081f64af07ef1e07b9082db3aae743daece39e'],
  ['pnpm-lock.yaml','6dddf59a57557fb66e040ae4a11099a5794f7b9b'],
  ['pnpm-workspace.yaml','95979bd6743ecdc5de2dfc7b442eeb1dcf456741']
];
const report={
  schema:'physforge.dot-direct.m02.fixed-rod-one-stock.v1',
  base:BASE,source:SOURCE,productEquivalentTo:PRODUCT,model:MODEL,preset:PRESET,
  scope: (WEB_ONLY?'Web-only targeted rerun; verified disconnected R367 retained. ':'')+'Only fixed-rod-support-moment, both 1440×900 web and disconnected file://, with one actual rope-angle handle edit from β=60° to 80°. Verify the native canvas hit/drag, parameter/readback/formula sync, independent support-reaction and support-moment formulas, exact t=0 lock, isolated HTML hash, and screenshots. Not full M02 acceptance and not physical touchscreen/hardware evidence.',
  case:CASE,pins:[],sourceGuards:null,offlineArtifact:null,hosts:[],network:[],pageErrors:[],completedAt:null,overall:'HOLD'
};
fs.mkdirSync(OUT,{recursive:true});
let browser=null,server=null,webContext=null,fileContext=null;

function gitBlob(rev,file){
  return execFileSync('git',['rev-parse',rev+':'+file],{cwd:ROOT,encoding:'utf8'}).trim();
}
function readSource(rev,file){
  return execFileSync('git',['show',rev+':'+file],{cwd:ROOT,encoding:'utf8',maxBuffer:8*1024*1024});
}
function check(row,name,pass,detail){
  row.checks.push({name,pass:Boolean(pass),detail});
  assert.ok(pass,name+': '+JSON.stringify(detail));
}
const rad=d=>d*Math.PI/180;
function oracle(betaDeg){
  const a=rad(CASE.baseAngleDeg),b=rad(betaDeg),m=CASE.mass,g=CASE.g,L=CASE.rodLengthM,T=CASE.pullForceN;
  const reactionXN=T*Math.cos(b);
  const reactionYN=m*g-T*Math.sin(b);
  const supportMomentNm=L*(Math.cos(a)*reactionYN-Math.sin(a)*reactionXN);
  const fxResidual=reactionXN-T*Math.cos(b);
  const fyResidual=reactionYN+T*Math.sin(b)-m*g;
  const momentResidual=Math.abs(supportMomentNm+L*T*Math.sin(a+b)-L*m*g*Math.cos(a));
  return {reactionXN,reactionYN,supportMomentNm,netResidualN:Math.hypot(fxResidual,fyResidual),momentResidualNm:momentResidual};
}
function canvasSelector(host){return host==='web'?'[data-testid="simulation-canvas"]':'[data-testid="sf-canvas"]';}
async function readCanvas(page,host){
  return page.locator(canvasSelector(host)).evaluate((canvas,key)=>{
    const read=(s)=>{try{return JSON.parse(s||'null');}catch{return null;}};
    return {rendered:read(canvas.dataset[key+'Rendered']),viewport:read(canvas.dataset[key+'Viewport']),rect:canvas.getBoundingClientRect().toJSON()};
  },DATASET);
}
async function waitForRendered(page,host,angle,timeout=15000){
  await page.waitForFunction(({sel,key,angle})=>{
    const c=document.querySelector(sel);if(!c)return false;
    try{
      const d=JSON.parse(c.dataset[key+'Rendered']||'null');
      return d?.t===0&&Math.abs(d.angleDeg-angle)<1e-9&&d.solutionDefined===1&&
        Number.isFinite(d.supportMomentNm)&&Number.isFinite(d.reactionXN)&&Number.isFinite(d.reactionYN);
    }catch{return false;}
  },{sel:canvasSelector(host),key:DATASET,angle},{timeout});
  return readCanvas(page,host);
}
function worldPoint(betaDeg){
  const b=rad(betaDeg);
  // In M02's rod modes the actual T rope is direction2=(-cos β,+sin β)
  // and the shared pull-angle handle is located 1.48 m along that rope.
  return {x:-1.48*Math.cos(b),y:1.48*Math.sin(b)};
}
function screenPoint(vp,rect,p){
  const ppm=.24*Math.min(vp.width,vp.height)*vp.scale;
  return {
    x:rect.x+(.45*vp.width+vp.offsetX+p.x*ppm)*rect.width/vp.width,
    y:rect.y+(.5*vp.height+vp.offsetY-p.y*ppm)*rect.height/vp.height
  };
}
async function screenshot(page,host,label,row){
  const bytes=await page.screenshot({animations:'disabled'});
  const file=host+'-'+label+'.png';
  fs.writeFileSync(path.join(OUT,file),bytes);
  const item={file,bytes:bytes.length,sha256:SHA(bytes),viewport:page.viewportSize()};
  row.screenshots.push(item);
  return item;
}
async function setHost(host,origin){
  const context=host==='web'?webContext:fileContext;
  const page=await context.newPage();page.setDefaultTimeout(16000);
  page.on('pageerror',e=>report.pageErrors.push(host+': '+e.message));
  page.on('console',m=>{if(m.type()==='error')report.pageErrors.push(host+': '+m.text());});
  if(host==='web'){
    await page.goto(origin+'/PhysForge/?model='+MODEL,{waitUntil:'networkidle',timeout:30000});
    await page.waitForFunction(id=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===id,MODEL);
    await selectPreset(page,PRESET,true);
  }else{
    await page.goto(pathToFileURL(OFFLINE_HTML).href,{waitUntil:'domcontentloaded',timeout:30000});
    const shell=page.getByTestId('singlefile-shell');
    await shell.waitFor({state:'visible',timeout:12000});
    assert.equal(await shell.getAttribute('data-model-id'),MODEL,'disconnected single-file host is exact M02');
  }
  await page.getByTestId(host==='web'?'simulation-canvas':'sf-canvas').waitFor({state:'visible'});
  return page;
}
async function runHost(host,origin){
  const row={host,preset:PRESET,status:'HOLD',checks:[],screenshots:[],before:null,after:null,formulaText:null,drag:null,error:null};
  report.hosts.push(row);
  let page=null;
  try{
    page=await setHost(host,origin);
    const slider=(key)=>page.getByTestId((host==='web'?'param-slider-':'sf-param-')+key);
    const stockInputs={
      mass:Number(await slider('mass').inputValue()),
      baseAngleDeg:Number(await slider('baseAngleDeg').inputValue()),
      sweepAngleDeg:Number(await slider('sweepAngleDeg').inputValue()),
      rodLengthM:Number(await slider('rodLengthM').inputValue()),
      pullForceN:Number(await slider('pullForceN').inputValue())
    };
    const expectedStock={mass:CASE.mass,baseAngleDeg:CASE.baseAngleDeg,sweepAngleDeg:CASE.startAngleDeg,rodLengthM:CASE.rodLengthM,pullForceN:CASE.pullForceN};
    const autoSweep=page.getByText('连续准静态扫描',{exact:true}).locator('xpath=..').locator('input[type="checkbox"]');
    check(row,'authored stock starts with the continuous static scan enabled',await autoSweep.isChecked(),
      {autoSweep:await autoSweep.isChecked()});
    if(host==='web')check(row,'selected authentic stock preset',await page.getByTestId('preset-select').inputValue()===PRESET,{preset:await page.getByTestId('preset-select').inputValue()});
    check(row,'actual stock parameters match the published fixed-rod preset',Object.entries(expectedStock).every(([k,v])=>stockInputs[k]===v),
      {actual:stockInputs,expected:expectedStock});
    let state=await waitForRendered(page,host,CASE.startAngleDeg);
    row.before=state.rendered;
    const initial=oracle(CASE.startAngleDeg);
    check(row,'independent stock reaction and moment equations',Math.abs(state.rendered.reactionXN-initial.reactionXN)<1e-6&&
      Math.abs(state.rendered.reactionYN-initial.reactionYN)<1e-6&&Math.abs(state.rendered.supportMomentNm-initial.supportMomentNm)<1e-6,
      {actual:{reactionXN:state.rendered.reactionXN,reactionYN:state.rendered.reactionYN,supportMomentNm:state.rendered.supportMomentNm},expected:initial});
    check(row,'stock force and moment residuals are finite and below the model contract',state.rendered.solutionDefined===1&&
      Number.isFinite(state.rendered.netResidualN)&&state.rendered.netResidualN<1e-10&&
      Number.isFinite(state.rendered.momentResidualNm)&&state.rendered.momentResidualNm<1e-10,
      {solutionDefined:state.rendered.solutionDefined,netResidualN:state.rendered.netResidualN,momentResidualNm:state.rendered.momentResidualNm});
    check(row,'physical time starts exactly at zero',state.rendered.t===0,{t:state.rendered.t});
    await screenshot(page,host,'before',row);

    const startWorld=worldPoint(CASE.startAngleDeg),endWorld=worldPoint(CASE.targetAngleDeg);
    const a=screenPoint(state.viewport,state.rect,startWorld),b=screenPoint(state.viewport,state.rect,endWorld);
    const inside=q=>q.x>=state.rect.x&&q.x<=state.rect.x+state.rect.width&&q.y>=state.rect.y&&q.y<=state.rect.y+state.rect.height;
    check(row,'actual handle start and target lie inside the live canvas',inside(a)&&inside(b),{start:a,target:b,rect:state.rect});
    const hit=await page.evaluate(({x,y,sel})=>{
      const c=document.querySelector(sel),e=document.elementFromPoint(x,y);
      return {tag:e?.tagName||null,testId:e?.getAttribute('data-testid')||null,canvas:e===c,cursor:c?getComputedStyle(c).cursor:null};
    },{x:a.x,y:a.y,sel:canvasSelector(host)});
    check(row,'real rope handle point is not covered by another element',hit.canvas,{point:a,hit});
    await page.mouse.move(a.x,a.y);
    await page.waitForFunction(sel=>getComputedStyle(document.querySelector(sel)).cursor==='pointer',canvasSelector(host),{timeout:7000});
    row.drag={fromAngleDeg:CASE.startAngleDeg,toAngleDeg:CASE.targetAngleDeg,startWorld,targetWorld:endWorld,startScreen:a,targetScreen:b,input:'native trusted Playwright mouse on the actual rope-angle handle'};
    await page.mouse.down();
    try{await page.mouse.move(b.x,b.y,{steps:12});}
    finally{await page.mouse.up();}
    const targetInput=slider('sweepAngleDeg');
    await page.waitForFunction(({id,v})=>Math.abs(Number(document.querySelector('[data-testid="'+id+'"]')?.value)-v)<1e-9,
      {id:(host==='web'?'param-slider-':'sf-param-')+'sweepAngleDeg',v:CASE.targetAngleDeg},{timeout:12000});
    state=await waitForRendered(page,host,CASE.targetAngleDeg);
    row.after=state.rendered;
    const expected=oracle(CASE.targetAngleDeg);
    const outputs={reactionXN:state.rendered.reactionXN,reactionYN:state.rendered.reactionYN,supportMomentNm:state.rendered.supportMomentNm,
      netResidualN:state.rendered.netResidualN,momentResidualNm:state.rendered.momentResidualNm};
    check(row,'actual angle edit reaches exact rendered state and synced right inspector',Number(await targetInput.inputValue())===CASE.targetAngleDeg&&
      Math.abs(state.rendered.angleDeg-CASE.targetAngleDeg)<1e-9,{slider:Number(await targetInput.inputValue()),renderedAngle:state.rendered.angleDeg,expectedAngle:CASE.targetAngleDeg});
    check(row,'independent post-drag support reactions match R=T cosβ and mg−T sinβ',
      Math.abs(outputs.reactionXN-expected.reactionXN)<1e-6&&Math.abs(outputs.reactionYN-expected.reactionYN)<1e-6,
      {actual:{reactionXN:outputs.reactionXN,reactionYN:outputs.reactionYN},expected:{reactionXN:expected.reactionXN,reactionYN:expected.reactionYN}});
    check(row,'independent fixed-support moment matches L[mg cosα−T sin(α+β)]',
      Math.abs(outputs.supportMomentNm-expected.supportMomentNm)<1e-6,
      {actual:outputs.supportMomentNm,expected:expected.supportMomentNm,parameters:{L:CASE.rodLengthM,m:CASE.mass,g:CASE.g,alphaDeg:CASE.baseAngleDeg,T0:CASE.pullForceN,betaDeg:CASE.targetAngleDeg}});
    check(row,'actual force and independent moment closure remain below 1e−10',
      Number.isFinite(outputs.netResidualN)&&outputs.netResidualN<1e-10&&Number.isFinite(outputs.momentResidualNm)&&outputs.momentResidualNm<1e-10,
      outputs);
    check(row,'direct edit explicitly turns off the auto-sweep control',!(await autoSweep.isChecked()),
      {autoSweep:await autoSweep.isChecked()});
    check(row,'direct edit did not advance physical time or invalidate equilibrium',state.rendered.t===0&&state.rendered.solutionDefined===1,
      {t:state.rendered.t,solutionDefined:state.rendered.solutionDefined});
    const formula=page.locator('[data-formula-id="eq-moment"]');
    await formula.waitFor({state:'visible',timeout:10000});
    let readout=formula;
    if(host==='web'){
      // Numeric stage formulas are intentionally under real presentation UI.
      // Keep native handle, angle, and physical tests in the ordinary Web host.
      await page.getByTestId('btn-fullscreen-speech').click();
      const presentation=page.getByTestId('fullscreen-formula');
      await presentation.waitFor({state:'visible'});
      const retained=await waitForRendered(page,host,CASE.targetAngleDeg);
      check(row,'entering true presentation keeps the exact paused fixed-rod observables',
        retained.rendered.t===0&&Math.abs(retained.rendered.supportMomentNm-expected.supportMomentNm)<1e-6,
        {actual:retained.rendered.supportMomentNm,time:retained.rendered.t});
      const button=presentation.getByTestId('btn-stage-readouts');
      await button.waitFor({state:'visible'});
      if(await button.getAttribute('aria-expanded')!=='true')await button.click();
      readout=presentation.getByTestId('stage-formula-values').locator('[data-readout-id="eq-moment"]');
      await readout.waitFor({state:'visible'});
      await page.waitForFunction(value=>document.querySelector('[data-testid="stage-formula-values"] [data-readout-id="eq-moment"]')?.textContent?.includes(value),expected.supportMomentNm.toFixed(3),{timeout:10000});
    }
    row.formulaText=(await readout.innerText()).replace(/\s+/g,' ').trim();
    check(row,'visible substituted fixed-support moment formula matches independent value',
      row.formulaText.includes(expected.supportMomentNm.toFixed(3)),{expectedNm:expected.supportMomentNm.toFixed(3),formulaText:row.formulaText});
    await screenshot(page,host,'after',row);
    row.status=row.checks.every(c=>c.pass)?'SCOPED_PASS':'HOLD';
  }catch(e){row.status='HOLD';row.error=String(e?.stack||e);}
  finally{if(page)await page.close().catch(()=>{});}
  return row;
}
async function main(){
  assert.equal(execFileSync('git',['rev-parse','HEAD'],{cwd:ROOT,encoding:'utf8'}).trim(),SOURCE,'exact candidate source SHA');
  assert.equal(PRODUCT,BASE,'test only the exact R361 product baseline');
  report.pins=PINS.map(([file,expected])=>({path:file,expected,actual:gitBlob('HEAD',file)}));
  for(const p of report.pins)assert.equal(p.actual,p.expected,'R361 M02 product/dependency pin changed: '+p.path);
  const plugin=readSource('HEAD','simulations/mech-dynamic-equilibrium/plugin.ts');
  const engine=readSource('HEAD','simulations/mech-dynamic-equilibrium/engine.ts');
  report.sourceGuards={
    initialStateOnlyHandles:/getControlHandles:\s*\(s,p\)=>s\.t>0\?\[\]:/.test(plugin),
    authenticPullAngleHandle:plugin.includes("id:'pull-angle'")&&plugin.includes('sweepAngleDeg:boundedAngle')&&plugin.includes('autoSweep:false'),
    rodModeUsesRopeDirection:engine.includes("direction2={x:-c,y:sn}"),
    fixedRodReactionAndMoment:engine.includes('const R={x:mag2*c,y:mg-mag2*sn}')&&engine.includes('supportMomentNm:cross(lever,R)'),
    independentMomentResidual:engine.includes('momentResidualNm=Math.abs((rod.supportMomentNm??0)+cross(lever,force2)+cross(lever,gravity))')
  };
  for(const [k,v] of Object.entries(report.sourceGuards))assert.ok(v,'R361 source contract guard failed: '+k);
  if(!WEB_ONLY){
  const stdout=execFileSync(process.execPath,[path.join(ROOT,'apps/singlefile-exporter/export.mjs'),'--model',MODEL,'--preset',PRESET,'--out',OFFLINE_HTML],
    {cwd:ROOT,encoding:'utf8',timeout:300000,maxBuffer:8*1024*1024});
  const html=fs.readFileSync(OFFLINE_HTML);
  report.offlineArtifact={path:path.relative(ROOT,OFFLINE_HTML),bytes:html.length,sha256:SHA(html),builtFrom:SOURCE,
    productEquivalentTo:BASE,preset:PRESET,status:'BUILT_FROM_EXACT_R361_PRODUCT',stdout:stdout.trim().slice(-1200)};
  }
  const launched=await launchBrowser();browser=launched;
  const started=await startDistServer();server=started.server;
  webContext=await browser.newContext({viewport:VIEWPORT,deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
  await webContext.route('**/*',route=>{
    let u;try{u=new URL(route.request().url());}catch{return route.continue();}
    if((u.protocol==='http:'||u.protocol==='https:')&&u.origin!==started.origin){report.network.push({host:'web',url:u.href});return route.abort();}
    return route.continue();
  });
  if(!WEB_ONLY){
  fileContext=await browser.newContext({viewport:VIEWPORT,deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',offline:true});
  await fileContext.route('**/*',route=>{
    let u;try{u=new URL(route.request().url());}catch{return route.continue();}
    if(u.protocol==='http:'||u.protocol==='https:'){report.network.push({host:'file',url:u.href});return route.abort();}
    return route.continue();
  });
  }
  await runHost('web',started.origin);
  if(!WEB_ONLY)await runHost('file',started.origin);
  if(report.network.length)report.overall='HOLD_EXTERNAL_NETWORK';
  else if(report.pageErrors.length)report.overall='HOLD_BROWSER_ERRORS';
  else report.overall=report.hosts.length===(WEB_ONLY?1:2)&&report.hosts.every(r=>r.status==='SCOPED_PASS')?
    'PASS_SCOPED_M02_FIXED_ROD_ONE_STOCK':'HOLD_M02_FIXED_ROD_ONE_STOCK';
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
  if(server)await new Promise(resolve=>server.close(resolve));
  if(report.overall!=='PASS_SCOPED_M02_FIXED_ROD_ONE_STOCK')process.exitCode=1;
}
