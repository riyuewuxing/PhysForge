import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync,spawnSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';

const ROOT=process.cwd();
const MODEL='em-induction-double-rod';
const PRESET='unequal-double-rod-momentum';
const VIEWPORT={width:1440,height:900};
const OUT=path.join(ROOT,'artifacts/dot-direct-e04-unequal-double-rod-momentum');
const EXPORTS=path.join(OUT,'singlefile');
const SOURCE_BLOBS={
  'simulations/em-induction-double-rod/plugin.ts':'0ca031e5ebb5651f276ed99f52efae72c5a40ee4',
  'simulations/em-induction-double-rod/engine.ts':'b2996c6de0c09d216932c87e8a1ba4fbd12cc2d9',
  'simulations/em-induction-double-rod/PHYSICS_SPEC.md':'f0bcbb6be51c2dde9f038c0cffaaf0980ebf38be'
};
const source=process.env.GITHUB_SHA||execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const sha256=b=>createHash('sha256').update(b).digest('hex');
const report={
  source,sourceBlobs:{},preset:PRESET,
  mode:'double-rod · unequal rail widths · horizontal · frictionless · no external force',
  viewport:VIEWPORT,status:'RUNNING',
  scope:'E04 benign ideal classroom unequal-width double-rod electromagnetic induction only. No single-rod/capacitor/battery or equal-width constant-force preset is selected; no hardware or real apparatus.',
  rows:[],exports:[],notes:['This authored stock was NOT_RUN at R469. The R466 equal-width constant-force candidate is not rerun or modified here.']
};
const near=(actual,expected,label,tol=4e-4)=>{
  assert.ok(Number.isFinite(actual)&&Number.isFinite(expected)&&Math.abs(actual-expected)<=tol,
    label+': expected '+expected+', got '+actual+', tolerance '+tol);
};
function oracle(t){
  const m1=2,m2=2,L1=1.2,L2=.6,B=1.5,R=2.5;
  const v10=4,v20=0,x10=1.5,x20=.3;
  const s0=L1*v10-L2*v20;
  const lambda=B*B*(L1*L1/m1+L2*L2/m2)/R;
  const i0=B*s0/R,oneMinus=-Math.expm1(-lambda*t),decay=Math.exp(-lambda*t);
  const dV1=B*L1*i0/(m1*lambda),dV2=B*L2*i0/(m2*lambda);
  const v1=v10-dV1*oneMinus,v2=v20+dV2*oneMinus;
  const integralExp=t-oneMinus/lambda;
  const x1=x10+v10*t-dV1*integralExp;
  const x2=x20+v20*t+dV2*integralExp;
  const current=i0*decay;
  const jouleHeat=R*i0*i0*(1-Math.exp(-2*lambda*t))/(2*lambda);
  const kineticEnergy=.5*m1*v1*v1+.5*m2*v2*v2;
  const initialKinetic=.5*m1*v10*v10+.5*m2*v20*v20;
  const generalizedMomentum=m1*L2*v1+m2*L1*v2;
  const ordinaryMomentum=m1*v1+m2*v2;
  return {t,lambda,i0,v1,v2,x1,x2,current,jouleHeat,kineticEnergy,initialKinetic,
    energyResidual:kineticEnergy+jouleHeat-initialKinetic,generalizedMomentum,ordinaryMomentum,
    asymptoticV1:m1*L2*v10/(m1*L2+m2*L1*L1/L2),
    asymptoticV2:(L1/L2)*(m1*L2*v10/(m1*L2+m2*L1*L1/L2))};
}
function resetButton(page,offline){
  return offline?page.getByRole('button',{name:'复位',exact:true}):page.getByTestId('btn-reset').first();
}
function playButton(page,offline){
  return page.getByTestId(offline?'sf-play-pause':'btn-play-pause').first();
}
async function readFrame(page,canvasId){
  return page.getByTestId(canvasId).evaluate(el=>JSON.parse(el.dataset.inductionRendered||'null'));
}
async function waitFrame(page,canvasId,condition,label){
  const deadline=Date.now()+12000;let frame=null;
  while(Date.now()<deadline){
    frame=await readFrame(page,canvasId);
    if(frame&&condition(frame))return frame;
    await page.waitForTimeout(50);
  }
  throw new Error(label+' timed out; last actual rendered frame='+JSON.stringify(frame));
}
async function capture(page,row,name){
  const file=row.host+'-'+name+'.png';
  const bytes=await page.screenshot({path:path.join(OUT,file),animations:'disabled'});
  row.images.push({file,bytes:bytes.length,sha256:sha256(bytes)});
}
function integrateRenderedJouleHeat(samples,R=2.5){
  let heat=0;
  for(let i=1;i<samples.length;i++){
    const a=samples[i-1],b=samples[i],dt=b.t-a.t;
    assert.ok(dt>0&&Number.isFinite(a.current)&&Number.isFinite(b.current),'actual rendered current samples are finite and ordered');
    heat+=.5*R*(a.current*a.current+b.current*b.current)*dt;
  }
  return heat;
}
async function runToThreeSeconds(page,canvasId,offline,label){
  const first=await readFrame(page,canvasId);
  const samples=first?[{t:first.t,x1:first.x1,x2:first.x2,v1:first.v1,v2:first.v2,current:first.current}]:[];
  await playButton(page,offline).click();
  const deadline=Date.now()+12000;let last=samples.at(-1)?.t??-1;
  while(Date.now()<deadline){
    const f=await readFrame(page,canvasId);
    if(f&&Number.isFinite(f.t)&&f.t>last+1e-6){
      samples.push({t:f.t,x1:f.x1,x2:f.x2,v1:f.v1,v2:f.v2,current:f.current});
      last=f.t;
    }
    if(f&&f.t>=3.0)break;
    await page.waitForTimeout(70);
  }
  const atStop=await readFrame(page,canvasId);
  assert.ok(atStop&&atStop.t>=3.0,label+' reached a genuine rendered time >=3 s');
  await playButton(page,offline).click();
  await page.waitForTimeout(120);
  const paused=await readFrame(page,canvasId);
  await page.waitForTimeout(160);
  const stable=await readFrame(page,canvasId);
  near(stable.t,paused.t,label+' actual pause freezes the rendered state',1e-10);
  const lastRow=samples.at(-1);
  if(!lastRow||stable.t>lastRow.t+1e-9)samples.push({t:stable.t,x1:stable.x1,x2:stable.x2,v1:stable.v1,v2:stable.v2,current:stable.current});
  assert.ok(samples.length>=4&&new Set(samples.map(s=>s.t)).size>=4,label+' saw at least four advancing rendered frames');
  assert.ok(samples.every((s,i)=>i===0||s.t>samples[i-1].t),label+' ordered rendered sample times');
  return {frame:stable,samples};
}
function compareOracle(frame,label){
  const q=oracle(frame.t);
  for(const key of ['x1','x2','v1','v2','current'])near(frame[key],q[key],label+' actual '+key);
  near(q.generalizedMomentum,4.8,label+' analytical generalized-momentum conservation',1e-12);
  assert.ok(Math.abs(q.ordinaryMomentum-8)>.5,label+' actual case distinguishes ordinary mechanical momentum from generalized momentum');
  assert.ok(q.current>0&&q.current<q.i0,label+' signed induced current decays in the expected direction');
  return q;
}
async function editRod2Mass(page,row){
  const trigger=page.getByTestId('direct-scalar-rod2-inputs');
  await trigger.waitFor({state:'visible'});
  assert.match(await trigger.innerText(),/杆 2/);
  const box=await trigger.boundingBox();
  assert.ok(box&&box.width>=60&&box.height>=20,'rod2-local native trigger has an actual visible target');
  await trigger.click();
  const input=page.getByTestId('direct-scalar-value-mass2');
  await input.waitFor({state:'visible'});
  assert.equal(Number(await input.inputValue()),1,'mass2 starts at the exact authored unequal-width preset value');
  assert.equal(await input.getAttribute('min'),'0.5');
  assert.equal(await input.getAttribute('max'),'5');
  assert.equal(await input.getAttribute('step'),'0.5');
  await input.fill('2');
  assert.equal(await input.evaluate(el=>el.validity.valid),true,'2 kg is valid on the 0.5 kg native grid');
  await input.press('Enter');
  const initial=await waitFrame(page,row.canvasId,f=>f.t===0&&f.rodMode==='double'&&
    f.railWidth===1.2&&f.railWidth2===.6&&Math.abs(f.x1-1.5)<1e-10&&Math.abs(f.x2-.3)<1e-10&&
    f.v1===4&&f.v2===0&&Math.abs(f.current-2.88)<1e-10,
    'native mass edit leaves exact unequal-width stock geometry and initial motion unchanged');
  await trigger.click();
  const readback=page.getByTestId('direct-scalar-value-mass2');
  await readback.waitFor({state:'visible'});
  assert.equal(Number(await readback.inputValue()),2,'native mass2 scalar shows the committed 2 kg value');
  await readback.press('Escape');
  row.initialAfterEdit={t:initial.t,railWidth:initial.railWidth,railWidth2:initial.railWidth2,
    x1:initial.x1,x2:initial.x2,v1:initial.v1,v2:initial.v2,current:initial.current,mass2EditorReadback:2};
  return {key:'mass2',from:1,to:2,unit:'kg',valid:true,initialStatePreserved:true};
}
async function runHost(browser,site,offline,file){
  const host=offline?'file':'web',canvasId=offline?'sf-canvas':'simulation-canvas';
  const row={host,canvasId,status:'HOLD',images:[],errors:[],externalRequests:[],failedResponses:[],nativeEvents:[]};
  report.rows.push(row);
  const context=await browser.newContext({viewport:VIEWPORT,locale:'zh-CN',offline,serviceWorkers:'block'});
  const page=await context.newPage();page.setDefaultTimeout(12000);
  page.on('pageerror',e=>row.errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')row.errors.push(m.text());});
  page.on('request',r=>{if(/^https?:/i.test(r.url())&&(offline||!r.url().startsWith(site.origin+'/')))row.externalRequests.push(r.url());});
  page.on('response',r=>{if(r.status()>=400)row.failedResponses.push({status:r.status(),url:r.url()});});
  try{
    await page.goto(offline?pathToFileURL(file).href:site.origin+'/PhysForge/?model='+MODEL,{waitUntil:'domcontentloaded'});
    if(offline){
      await page.getByTestId('singlefile-shell').waitFor();
      assert.equal(await page.getByTestId('singlefile-shell').getAttribute('data-model-id'),MODEL);
      await page.locator('[data-preset-id="'+PRESET+'"]').click();
    }else{
      await page.waitForFunction(id=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===id,MODEL);
      await selectPreset(page,PRESET,true);
    }
    await page.waitForFunction(id=>{
      const c=document.querySelector('[data-testid="'+id+'"]'),f=JSON.parse(c?.dataset.inductionRendered||'null');
      return f&&f.rodMode==='double'&&f.t===0&&f.railWidth===1.2&&f.railWidth2===.6&&
        Math.abs(f.x1-1.5)<1e-10&&Math.abs(f.x2-.3)<1e-10&&f.v1===4&&f.v2===0;
    },canvasId,{timeout:12000});
    const initial=await readFrame(page,canvasId);
    near(initial.t,0,host+' authored stock initial time',1e-12);
    near(initial.magneticB,1.5,host+' authored magnetic field');
    near(initial.current,2.88,host+' current from B(L1v1-L2v2)/R at t=0',1e-10);
    const speed=page.getByLabel('播放倍速',{exact:true});
    assert.equal(await speed.inputValue(),'1','exact ordinary 1× playback only');
    row.authoredInitial={preset:PRESET,mode:initial.rodMode,t:initial.t,x1:initial.x1,x2:initial.x2,v1:initial.v1,v2:initial.v2,
      current:initial.current,railWidth:initial.railWidth,railWidth2:initial.railWidth2,magneticB:initial.magneticB,playbackSpeed:'1'};
    await page.evaluate(()=>{
      window.__e04UnequalRodEvents=[];
      for(const type of ['click','input','keydown','submit'])document.addEventListener(type,e=>
        window.__e04UnequalRodEvents.push({type,trusted:e.isTrusted,targetId:e.target?.getAttribute?.('data-testid')||null,key:e.key||null}),true);
    });
    await capture(page,row,'authored-unequal-width-before-edit');

    row.nativeEdit=await editRod2Mass(page,row);
    row.nativeEvents=await page.evaluate(()=>window.__e04UnequalRodEvents||[]);
    assert.ok(row.nativeEvents.some(e=>e.trusted&&e.type==='click'&&e.targetId==='direct-scalar-rod2-inputs'),
      host+' trusted local rod2 group click observed');
    assert.ok(row.nativeEvents.some(e=>e.trusted&&e.type==='input'&&e.targetId==='direct-scalar-value-mass2'),
      host+' trusted native mass input observed');
    assert.ok(row.nativeEvents.some(e=>e.trusted&&e.type==='keydown'&&e.targetId==='direct-scalar-value-mass2'&&e.key==='Enter'),
      host+' trusted native Enter submission observed');
    assert.ok(row.nativeEvents.some(e=>e.trusted&&e.type==='submit'),host+' trusted native form submit observed');
    await capture(page,row,'native-mass-two-initial-state');

    const run=await runToThreeSeconds(page,canvasId,offline,host+' edited 2 kg rod2 momentum/energy case');
    const predicted=compareOracle(run.frame,host+' independent unequal-width analytic oracle');
    const qActual=integrateRenderedJouleHeat(run.samples);
    const actualK=.5*2*run.frame.v1*run.frame.v1+.5*2*run.frame.v2*run.frame.v2;
    const actualEnergyResidual=actualK+qActual-16;
    near(qActual,predicted.jouleHeat,host+' actual-current Joule-heat integral',.03);
    assert.ok(Math.abs(actualEnergyResidual)<.03,host+' actual kinetic energy plus current-integrated Joule heat conserves initial energy');
    const actualGeneralizedMomentum=2*.6*run.frame.v1+2*1.2*run.frame.v2;
    near(actualGeneralizedMomentum,4.8,host+' rendered generalized momentum conservation',1e-5);
    assert.ok(Math.abs(2*run.frame.v1+2*run.frame.v2-8)>.5,host+' ordinary mechanical momentum is not falsely substituted for generalized momentum');
    row.dynamic={actual:{t:run.frame.t,x1:run.frame.x1,x2:run.frame.x2,v1:run.frame.v1,v2:run.frame.v2,current:run.frame.current,
      generalizedMomentum:actualGeneralizedMomentum,ordinaryMomentum:2*run.frame.v1+2*run.frame.v2,
      kineticEnergy:actualK,jouleHeatFromRenderedCurrent:qActual,energyResidual:actualEnergyResidual},
      expected:predicted,samples:run.samples};
    await capture(page,row,'native-mass-two-paused-dynamic-state');

    await resetButton(page,offline).click();
    const reset=await waitFrame(page,canvasId,f=>f.t===0&&f.rodMode==='double'&&f.v1===4&&f.v2===0&&
      Math.abs(f.current-2.88)<1e-10&&f.railWidth===1.2&&f.railWidth2===.6,
      host+' time reset restores initial unequal-width dynamics with edited input');
    await page.getByTestId('direct-scalar-rod2-inputs').click();
    const resetMass=page.getByTestId('direct-scalar-value-mass2');
    await resetMass.waitFor({state:'visible'});
    const mass2EditorReadback=Number(await resetMass.inputValue());
    assert.equal(mass2EditorReadback,2,'time reset preserves the edited classroom rod mass');
    row.reset={t:reset.t,x1:reset.x1,x2:reset.x2,v1:reset.v1,v2:reset.v2,current:reset.current,mass2EditorReadback};
    await resetMass.press('Escape');
    await capture(page,row,'reset-time-with-edited-mass');
    assert.deepEqual(row.errors,[],host+' no browser or console errors');
    assert.deepEqual(row.externalRequests,[],host+' no external network requests');
    assert.deepEqual(row.failedResponses,[],host+' no failed requests');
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
  const bytes=fs.readFileSync(file),artifact={file:path.relative(ROOT,file),bytes:bytes.length,sha256:sha256(bytes)};
  report.exports.push(artifact);
  return file;
}
async function main(){
  assert.match(source,/^[a-f0-9]{40}$/,'exact full source SHA required');
  for(const [file,expected]of Object.entries(SOURCE_BLOBS)){
    const actual=execFileSync('git',['rev-parse','HEAD:'+file],{encoding:'utf8'}).trim();
    report.sourceBlobs[file]={expected,actual};
    assert.equal(actual,expected,'E04 model/physics source changed since R469; inspect before running this scoped audit: '+file);
  }
  assert.ok(fs.existsSync(path.join(ROOT,'apps/web/dist/index.html')),'exact public Web dist build required');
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
  report.status='HOLD';report.error=String(error.stack||error);
  fs.mkdirSync(OUT,{recursive:true});
  fs.writeFileSync(path.join(OUT,'report.json'),JSON.stringify(report,null,2));
  console.error(error);process.exitCode=1;
});
