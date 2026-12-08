import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync,spawnSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';

const ROOT=process.cwd();
const MODEL='em-eddy-vortex-field';
const PRESET='eddy-zero-damping';
const MODE='eddy-damping-compare';
const VIEWPORT={width:1440,height:900};
const OUT=path.join(ROOT,'artifacts/dot-direct-e06-zero-damping');
const EXPORTS=path.join(OUT,'singlefile');
const SOURCE_BLOBS={
  'simulations/em-eddy-vortex-field/plugin.ts':'90a3b60a156e9930782d8bf528515bdfc60236d2',
  'simulations/em-eddy-vortex-field/engine.ts':'66e8c86d846492e00967091471f3ac9937ae900f',
  'simulations/em-eddy-vortex-field/presets.ts':'e52f5a8645c13ce93680733e958f8f12a548490d'
};
const source=process.env.GITHUB_SHA||execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const sha256=b=>createHash('sha256').update(b).digest('hex');
const report={
  source,sourceBlobs:{},preset:PRESET,mode:MODE,viewport:VIEWPORT,
  status:'RUNNING',scope:'E06 only: benign classroom eddy-damping pendulum comparison. Never opens or exercises particle-acceleration / betatron modes.',
  rows:[],exports:[],notes:['R432 nonzero solid-board damping case is reused and not replayed. This new case is the previously NOT_RUN authored eddy-zero-damping stock.']
};
function near(actual,expected,label,tol=2e-5){
  assert.ok(Number.isFinite(actual)&&Number.isFinite(expected)&&Math.abs(actual-expected)<=tol,
    label+': expected '+expected+', got '+actual+', tolerance '+tol);
}
function overlap(theta){
  const a=Math.abs(theta);
  if(a<=.35)return 1;
  if(a>=.45)return .05;
  const u=(a-.35)/.1;
  return 1-.95*u*u*(3-2*u);
}
function oracle(gamma,time,L=1,theta0=35*Math.PI/180){
  // Independent RK4 implementation of the documented classroom model:
  // theta''=-g sin(theta)/L-2 gamma f(theta) theta'; Q'=2 gamma f(theta)L^2 theta'^2.
  const g=9.8,n=Math.max(1,Math.ceil(time/.0005)),h=time/n;
  let y=[theta0,0,0];
  const deriv=q=>{
    const f=gamma*overlap(q[0]);
    return [q[1],-g/L*Math.sin(q[0])-2*f*q[1],2*f*L*L*q[1]*q[1]];
  };
  const add=(q,k,factor)=>q.map((v,i)=>v+factor*k[i]);
  for(let i=0;i<n;i++){
    const k1=deriv(y),k2=deriv(add(y,k1,h/2)),k3=deriv(add(y,k2,h/2)),k4=deriv(add(y,k3,h));
    y=y.map((v,j)=>v+h*(k1[j]+2*k2[j]+2*k3[j]+k4[j])/6);
  }
  const E=.5*L*L*y[1]*y[1]+g*L*(1-Math.cos(y[0]));
  return {theta:y[0],omega:y[1],heat:y[2],energy:E,residual:E+y[2]-g*L*(1-Math.cos(theta0))};
}
function resetButton(page,offline){
  return offline?page.getByRole('button',{name:'复位',exact:true}):page.getByTestId('btn-reset');
}
function playButton(page,offline){
  return page.getByTestId(offline?'sf-play-pause':'btn-play-pause').first();
}
async function capture(page,row,name){
  const file=row.host+'-'+name+'.png',full=path.join(OUT,file);
  const bytes=await page.screenshot({path:full,animations:'disabled'});
  row.images.push({file,bytes:bytes.length,sha256:sha256(bytes)});
}
async function readFrame(page,canvasId){
  return page.getByTestId(canvasId).evaluate(el=>JSON.parse(el.dataset.eddyRendered||'null'));
}
async function waitFrame(page,canvasId,condition,label){
  await page.waitForFunction(({id,test})=>{
    const node=document.querySelector('[data-testid="'+id+'"]');
    const frame=JSON.parse(node?.dataset.eddyRendered||'null');
    return frame&&test(frame);
  },{id:canvasId,test:condition},{timeout:12000});
  const frame=await readFrame(page,canvasId);
  assert.ok(frame&&frame.mode===MODE,label+' exact model mode');
  return frame;
}
async function runToFourSeconds(page,canvasId,offline,label){
  const samples=[];
  await playButton(page,offline).click();
  const deadline=Date.now()+14000;
  let last=-1;
  while(Date.now()<deadline){
    const frame=await readFrame(page,canvasId);
    if(frame&&Number.isFinite(frame.t)&&frame.t>last+1e-6){
      samples.push({t:frame.t,solidAngleDeg:frame.solidAngleDeg,slottedAngleDeg:frame.slottedAngleDeg});
      last=frame.t;
    }
    if(frame&&frame.t>=4.0)break;
    await page.waitForTimeout(70);
  }
  const beforePause=await readFrame(page,canvasId);
  assert.ok(beforePause&&beforePause.t>=4.0,label+' reaches a real rendered sample at >=4 s');
  await playButton(page,offline).click();
  await page.waitForTimeout(120);
  const paused=await readFrame(page,canvasId);
  await page.waitForTimeout(160);
  const stable=await readFrame(page,canvasId);
  near(stable.t,paused.t,label+' actual pause holds the rendered model state',1e-10);
  assert.ok(samples.length>=3&&new Set(samples.map(s=>s.t)).size>=3,label+' continuous playback has >=3 distinct observed frame times');
  return {frame:stable,samples};
}
function compareOracle(frame,solidGamma,slottedGamma,label){
  const time=frame.t;
  const initialE=9.8*(1-Math.cos(35*Math.PI/180));
  const expectedSolid=oracle(solidGamma,time),expectedSlotted=oracle(slottedGamma,time);
  near(frame.solidDampingGamma,solidGamma,label+' solid gamma');
  near(frame.slottedDampingGamma,slottedGamma,label+' slotted gamma');
  near(frame.solidAngleDeg,expectedSolid.theta*180/Math.PI,label+' solid angle versus independent RK4',3e-3);
  near(frame.solidOmega,expectedSolid.omega,label+' solid angular velocity versus independent RK4',4e-5);
  near(frame.solidHeatSpecific,expectedSolid.heat,label+' solid heat versus independent RK4',4e-5);
  near(frame.slottedAngleDeg,expectedSlotted.theta*180/Math.PI,label+' slotted angle versus independent RK4',3e-3);
  near(frame.slottedOmega,expectedSlotted.omega,label+' slotted angular velocity versus independent RK4',4e-5);
  near(frame.slottedHeatSpecific,expectedSlotted.heat,label+' slotted heat versus independent RK4',4e-5);
  near(frame.solidResidualSpecific,expectedSolid.residual,label+' solid energy residual versus independent oracle',4e-5);
  near(frame.slottedResidualSpecific,expectedSlotted.residual,label+' slotted energy residual versus independent oracle',4e-5);
  assert.ok(frame.solidHeatSpecific>=-1e-11&&frame.slottedHeatSpecific>=-1e-11,label+' dissipated heat is nonnegative');
  if(solidGamma===0){
    near(frame.solidHeatSpecific,0,label+' exact zero-damping solid-board heat',1e-10);
    near(frame.solidEnergySpecific,initialE,label+' undamped solid mechanical-energy conservation',3e-6);
  }
  if(slottedGamma===0){
    near(frame.slottedHeatSpecific,0,label+' exact zero-damping slotted-board heat',1e-10);
    near(frame.slottedEnergySpecific,initialE,label+' undamped slotted mechanical-energy conservation',3e-6);
  }
  if(solidGamma===0&&slottedGamma>0){
    assert.ok(frame.slottedHeatSpecific>.05,label+' positive damping creates positive cumulative heat');
    assert.ok(frame.slottedEnergySpecific<frame.solidEnergySpecific-.05,label+' positive damping reduces mechanical energy versus undamped board');
    near(frame.solidEnergySpecific+frame.solidHeatSpecific,initialE,label+' solid mechanical energy plus heat',3e-6);
    near(frame.slottedEnergySpecific+frame.slottedHeatSpecific,initialE,label+' slotted mechanical energy plus heat',3e-6);
  }
  return {time,expectedSolid,expectedSlotted,initialSpecificEnergy:initialE,actual:{
    solidAngleDeg:frame.solidAngleDeg,solidOmega:frame.solidOmega,solidEnergySpecific:frame.solidEnergySpecific,solidHeatSpecific:frame.solidHeatSpecific,solidResidualSpecific:frame.solidResidualSpecific,
    slottedAngleDeg:frame.slottedAngleDeg,slottedOmega:frame.slottedOmega,slottedEnergySpecific:frame.slottedEnergySpecific,slottedHeatSpecific:frame.slottedHeatSpecific,slottedResidualSpecific:frame.slottedResidualSpecific
  }};
}
async function editSlottedGamma(page,row){
  const trigger=page.getByTestId('direct-scalar-slotted-board-damping');
  const solid=page.getByTestId('direct-scalar-solid-board-damping');
  await trigger.waitFor({state:'visible'});
  await solid.waitFor({state:'visible'});
  assert.match(await trigger.innerText(),/开槽铜板/);
  assert.match(await solid.innerText(),/整块铜板/);
  const [a,b]=await Promise.all([trigger.boundingBox(),solid.boundingBox()]);
  assert.ok(a&&b&&a.width>=60&&b.width>=60,'both model-local damping controls occupy actual visible boxes');
  assert.ok(a.x+a.width<=b.x||b.x+b.width<=a.x||a.y+a.height<=b.y||b.y+b.height<=a.y,
    'the two board-local controls do not overlap');
  await trigger.click();
  const input=page.getByTestId('direct-scalar-value-slottedDampingGamma');
  await input.waitFor({state:'visible'});
  assert.equal(Number(await input.inputValue()),0,'edited field starts from authored zero-damping value');
  assert.equal(await input.getAttribute('min'),'0');
  assert.equal(await input.getAttribute('max'),'0.5');
  assert.equal(await input.getAttribute('step'),'0.02');
  await input.fill('0.4');
  assert.equal(await input.evaluate(el=>el.validity.valid),true,'0.4 s^-1 is on the native 0.02 schema grid');
  await input.press('Enter');
  await waitFrame(page,row.canvasId,f=>f.t===0&&f.mode===MODE&&f.solidDampingGamma===0&&f.slottedDampingGamma===.4,
    row.host+' actual local control commits only the slotted-board coefficient at the initial state');
  return {from:0,to:.4,unit:'s^-1',preservedSolidGamma:0,valid:true};
}
async function runHost(browser,site,offline,file){
  const host=offline?'file':'web',canvasId=offline?'sf-canvas':'simulation-canvas';
  const row={host,canvasId,status:'HOLD',images:[],errors:[],externalRequests:[],failedResponses:[],nativeEvents:[]};
  report.rows.push(row);
  const context=await browser.newContext({viewport:VIEWPORT,locale:'zh-CN',offline,serviceWorkers:'block'});
  const page=await context.newPage();page.setDefaultTimeout(12000);
  page.on('pageerror',e=>row.errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')row.errors.push(m.text());});
  page.on('request',r=>{
    if(/^https?:/i.test(r.url())&&(offline||!r.url().startsWith(site.origin+'/')))row.externalRequests.push(r.url());
  });
  page.on('response',r=>{if(r.status()>=400)row.failedResponses.push({status:r.status(),url:r.url()});});
  try{
    const url=offline?pathToFileURL(file).href:site.origin+'/PhysForge/?model='+MODEL;
    await page.goto(url,{waitUntil:'domcontentloaded'});
    if(offline){
      await page.getByTestId('singlefile-shell').waitFor();
      assert.equal(await page.getByTestId('singlefile-shell').getAttribute('data-model-id'),MODEL);
      await page.locator('[data-preset-id="'+PRESET+'"]').click();
    }else{
      await page.waitForFunction(()=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===MODEL);
      await selectPreset(page,PRESET,true);
    }
    await page.waitForFunction(({id,mode})=>{
      const c=document.querySelector('[data-testid="'+id+'"]'),f=JSON.parse(c?.dataset.eddyRendered||'null');
      return f&&f.mode===mode&&f.t===0&&f.solidDampingGamma===0&&f.slottedDampingGamma===0&&f.initialAngleDeg===35;
    },{id:canvasId,mode:MODE},{timeout:12000});
    const initial=await readFrame(page,canvasId);
    for(const k of ['t','solidAngleDeg','slottedAngleDeg','solidOmega','slottedOmega','solidEnergySpecific','slottedEnergySpecific','solidHeatSpecific','slottedHeatSpecific','solidResidualSpecific','slottedResidualSpecific'])assert.ok(Number.isFinite(initial[k]),host+' finite native rendered '+k);
    near(initial.solidAngleDeg,35,host+' authored initial solid angle',1e-10);
    near(initial.slottedAngleDeg,35,host+' authored initial slotted angle',1e-10);
    near(initial.solidHeatSpecific,0,host+' initial solid heat',1e-12);
    near(initial.slottedHeatSpecific,0,host+' initial slotted heat',1e-12);
    const startE=9.8*(1-Math.cos(35*Math.PI/180));
    near(initial.solidEnergySpecific,startE,host+' authored solid initial potential energy',1e-10);
    near(initial.slottedEnergySpecific,startE,host+' authored slotted initial potential energy',1e-10);
    await page.evaluate(()=>{
      window.__e06ZeroDampingEvents=[];
      for(const type of ['click','input','keydown','submit'])document.addEventListener(type,e=>{
        window.__e06ZeroDampingEvents.push({type,trusted:e.isTrusted,targetId:e.target?.getAttribute?.('data-testid')||null,key:e.key||null});
      },true);
    });
    row.authoredInitial={preset:PRESET,mode:initial.mode,solidDampingGamma:initial.solidDampingGamma,slottedDampingGamma:initial.slottedDampingGamma,
      initialAngleDeg:initial.initialAngleDeg,solidAngleDeg:initial.solidAngleDeg,slottedAngleDeg:initial.slottedAngleDeg,
      solidEnergySpecific:initial.solidEnergySpecific,slottedEnergySpecific:initial.slottedEnergySpecific};
    await capture(page,row,'authored-zero-before-run');

    const baseline=await runToFourSeconds(page,canvasId,offline,host+' authored both-zero baseline');
    row.baseline=compareOracle(baseline.frame,0,0,host+' exact eddy-zero-damping stock');
    row.baseline.samples=baseline.samples;
    await capture(page,row,'authored-zero-paused-at-four-seconds');

    await resetButton(page,offline).click();
    const reset=await waitFrame(page,canvasId,f=>f.t===0&&f.solidDampingGamma===0&&f.slottedDampingGamma===0&&f.solidAngleDeg===35&&f.slottedAngleDeg===35,
      host+' native reset restores the exact authored zero-damping stock');
    row.resetToAuthored={t:reset.t,solidDampingGamma:reset.solidDampingGamma,slottedDampingGamma:reset.slottedDampingGamma,
      solidAngleDeg:reset.solidAngleDeg,slottedAngleDeg:reset.slottedAngleDeg};

    row.localEdit=await editSlottedGamma(page,row);
    const edited=await readFrame(page,canvasId);
    near(edited.t,0,host+' native edit remains on initial-condition surface',1e-12);
    near(edited.solidAngleDeg,35,host+' edit preserves solid initial angle',1e-10);
    near(edited.slottedAngleDeg,35,host+' edit preserves slotted initial angle',1e-10);
    near(edited.solidOmega,0,host+' edit preserves solid initial velocity',1e-12);
    near(edited.slottedOmega,0,host+' edit preserves slotted initial velocity',1e-12);
    near(edited.solidDampingGamma,0,host+' edit preserves undamped solid comparison',1e-12);
    near(edited.slottedDampingGamma,.4,host+' edit updates only slotted damping input',1e-12);
    await capture(page,row,'native-slotted-damping-edit');

    const events=await page.evaluate(()=>window.__e06ZeroDampingEvents||[]);
    row.nativeEvents=events.filter(e=>e.type==='click'||e.type==='input'||e.type==='keydown'||e.type==='submit');
    assert.ok(row.nativeEvents.some(e=>e.trusted&&e.type==='click'&&e.targetId==='direct-scalar-slotted-board-damping'),
      host+' captured actual trusted click on the model-local slotted-board control');
    assert.ok(row.nativeEvents.some(e=>e.trusted&&e.type==='input'&&e.targetId==='direct-scalar-value-slottedDampingGamma'),
      host+' captured actual trusted native scalar input event');
    assert.ok(row.nativeEvents.some(e=>e.trusted&&e.type==='keydown'&&e.targetId==='direct-scalar-value-slottedDampingGamma'&&e.key==='Enter'),
      host+' captured actual trusted Enter-to-apply on the model-local value');
    assert.ok(row.nativeEvents.some(e=>e.trusted&&e.type==='submit'),host+' captured actual trusted native form submission');

    const differential=await runToFourSeconds(page,canvasId,offline,host+' independently damped versus undamped comparison');
    row.dampedContrast=compareOracle(differential.frame,0,.4,host+' edited local damping contrast');
    row.dampedContrast.samples=differential.samples;
    assert.ok(Math.abs(differential.frame.solidAngleDeg-differential.frame.slottedAngleDeg)>10,
      host+' damped and undamped pendulum angles are observably distinct');
    await capture(page,row,'native-edit-paused-at-four-seconds');

    await resetButton(page,offline).click();
    const finalReset=await waitFrame(page,canvasId,f=>f.t===0&&f.solidDampingGamma===0&&f.slottedDampingGamma===0&&f.solidAngleDeg===35&&f.slottedAngleDeg===35,
      host+' final native reset restores authored stock after damping contrast');
    row.finalReset={t:finalReset.t,solidDampingGamma:finalReset.solidDampingGamma,slottedDampingGamma:finalReset.slottedDampingGamma,
      solidAngleDeg:finalReset.solidAngleDeg,slottedAngleDeg:finalReset.slottedAngleDeg};
    assert.deepEqual(row.errors,[],host+' no browser page or console errors');
    assert.deepEqual(row.externalRequests,[],host+' no external network requests');
    assert.deepEqual(row.failedResponses,[],host+' no failed network responses');
    row.status='PASS_SCOPED';
  }catch(error){
    row.error=String(error.stack||error);
    try{await capture(page,row,'hold');}catch{}
  }finally{
    await context.close();
  }
  return row;
}
async function exportFixture(){
  fs.mkdirSync(EXPORTS,{recursive:true});
  const file=path.join(EXPORTS,PRESET+'.html');
  const result=spawnSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',MODEL,'--preset',PRESET,'--out',file],
    {cwd:ROOT,encoding:'utf8',timeout:240000,maxBuffer:8*1024*1024});
  assert.ok(!result.error&&result.status===0,'single-file export succeeds: '+String(result.stderr||result.stdout||result.error||'').slice(-2500));
  const bytes=fs.readFileSync(file);
  const artifact={file:path.relative(ROOT,file),bytes:bytes.length,sha256:sha256(bytes)};
  report.exports.push(artifact);
  return file;
}
async function main(){
  assert.match(source,/^[a-f0-9]{40}$/,'exact full source SHA is required');
  for(const [file,expected]of Object.entries(SOURCE_BLOBS)){
    const actual=execFileSync('git',['rev-parse','HEAD:'+file],{encoding:'utf8'}).trim();
    report.sourceBlobs[file]={expected,actual};
    assert.equal(actual,expected,'E06 model physics source changed since R461 review: '+file+'; inspect before running this scoped audit');
  }
  assert.ok(fs.existsSync(path.join(ROOT,'apps/web/dist/index.html')),'exact public Web dist build is required before browser audit');
  fs.mkdirSync(OUT,{recursive:true});
  const file=await exportFixture(),site=await startDistServer(),browser=await launchBrowser();
  try{
    await runHost(browser,site,false,file);
    await runHost(browser,site,true,file);
    report.status=report.rows.length===2&&report.rows.every(r=>r.status==='PASS_SCOPED')?'PASS_SCOPED':'HOLD';
  }finally{
    fs.writeFileSync(path.join(OUT,'report.json'),JSON.stringify(report,null,2));
    await browser.close();
    await new Promise(resolve=>site.server.close(resolve));
  }
  console.log(JSON.stringify({status:report.status,rows:report.rows.map(r=>({host:r.host,status:r.status,error:r.error})),source,sourceBlobs:report.sourceBlobs,exports:report.exports}));
  if(report.status!=='PASS_SCOPED')process.exitCode=1;
}
main().catch(error=>{
  report.status='HOLD';
  report.error=String(error.stack||error);
  fs.mkdirSync(OUT,{recursive:true});
  fs.writeFileSync(path.join(OUT,'report.json'),JSON.stringify(report,null,2));
  console.error(error);
  process.exitCode=1;
});
