import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync,spawnSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';

const ROOT=process.cwd();
const MODEL='em-induction-double-rod';
const PRESET='double-rod-constant-force';
const VIEWPORT={width:1440,height:900};
const OUT=path.join(ROOT,'artifacts/dot-direct-e04-double-rod-constant-force');
const EXPORTS=path.join(OUT,'singlefile');
const SOURCE_BLOBS={
  'simulations/em-induction-double-rod/plugin.ts':'0ca031e5ebb5651f276ed99f52efae72c5a40ee4',
  'simulations/em-induction-double-rod/engine.ts':'b2996c6de0c09d216932c87e8a1ba4fbd12cc2d9',
  'simulations/em-induction-double-rod/PHYSICS_SPEC.md':'f0bcbb6be51c2dde9f038c0cffaaf0980ebf38be'
};
const source=process.env.GITHUB_SHA||execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const sha256=b=>createHash('sha256').update(b).digest('hex');
const report={
  source,sourceBlobs:{},preset:PRESET,mode:'double-rod · horizontal · smooth · constant force on rod 1',
  viewport:VIEWPORT,status:'RUNNING',
  scope:'E04 classroom-only ideal equal-width double rods with finite resistive loop and constant external force. No single-rod/capacitor/battery or unequal-width stock is selected.',
  rows:[],exports:[],notes:['The single-rod capacitor and unequal-width momentum scopes are explicitly not replayed. This exact authored preset was NOT_RUN at R466. No physical apparatus or real electrical construction is involved.']
};
const near=(actual,expected,label,tol=3e-4)=>{
  assert.ok(Number.isFinite(actual)&&Number.isFinite(expected)&&Math.abs(actual-expected)<=tol,
    label+': expected '+expected+', got '+actual+', tolerance '+tol);
};
function oracle(time,F=8){
  // Independent closed-form classroom solution for two equal-width bars:
  // d=v1-v2 obeys d'=F/m1 - lambda*d; I=BL*d/R.
  const m1=2,m2=1,L=1,B=1.5,R=2.5,x10=1.5,x20=.3;
  const BL=B*L,lambda=BL*BL*(1/m1+1/m2)/R,a=F/(m1+m2);
  const oneMinus=Math.expm1(-lambda*time)*-1;
  const dInf=F/(m1*lambda),d=dInf*oneMinus;
  const v2=a*(time-oneMinus/lambda),v1=v2+d;
  const dx2=a*(time*time/2-time/lambda+oneMinus/(lambda*lambda));
  const dx1=dx2+dInf*(time-oneMinus/lambda);
  const current=BL/R*d;
  const currentInf=BL/R*dInf;
  const jouleHeat=R*currentInf*currentInf*(time-2*oneMinus/lambda+
    (1-Math.exp(-2*lambda*time))/(2*lambda));
  const externalWork=F*dx1;
  const kineticEnergy=.5*m1*v1*v1+.5*m2*v2*v2;
  return {t:time,lambda,a,v1,v2,x1:x10+dx1,x2:x20+dx2,current,jouleHeat,externalWork,kineticEnergy,
    energyResidual:kineticEnergy+jouleHeat-externalWork,relativeVelocity:d};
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
  throw new Error(label+' timed out; last native rendered state='+JSON.stringify(frame));
}
async function capture(page,row,name){
  const file=row.host+'-'+name+'.png',bytes=await page.screenshot({path:path.join(OUT,file),animations:'disabled'});
  row.images.push({file,bytes:bytes.length,sha256:sha256(bytes)});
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
  near(stable.t,paused.t,label+' actual pause holds the model frame',1e-10);
  const lastRow=samples.at(-1);
  if(!lastRow||stable.t>lastRow.t+1e-9)samples.push({t:stable.t,x1:stable.x1,x2:stable.x2,v1:stable.v1,v2:stable.v2,current:stable.current});
  assert.ok(samples.length>=4&&new Set(samples.map(s=>s.t)).size>=4,label+' saw at least four advancing rendered frame times');
  assert.ok(samples.every((s,i)=>i===0||s.t>samples[i-1].t),label+' recorded rendered times in strict order');
  return {frame:stable,samples};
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
function compareOracle(frame,label){
  const q=oracle(frame.t),fields=['v1','v2','x1','x2','current'];
  for(const key of fields)near(frame[key],q[key],label+' native rendered '+key);
  const dv=(frame.v1-frame.v2);
  near(dv,q.relativeVelocity,label+' signed relative velocity');
  assert.ok(frame.current>=0,label+' correct positive loop-current direction for rod1 accelerating faster than rod2');
  assert.ok(frame.t>0&&q.jouleHeat>0&&q.externalWork>q.kineticEnergy,label+' external work supplies positive Joule heat');
  near(q.energyResidual,0,label+' independent work/kinetic/Joule energy balance',1e-10);
  return q;
}
async function editExternalForce(page,row){
  const trigger=page.getByTestId('direct-scalar-rod1-inputs');
  await trigger.waitFor({state:'visible'});
  assert.match(await trigger.innerText(),/外力/);
  const box=await trigger.boundingBox();
  assert.ok(box&&box.width>=60&&box.height>=20,'actual rod1-local control has a visible measurable target');
  await trigger.click();
  const input=page.getByTestId('direct-scalar-value-externalForce');
  await input.waitFor({state:'visible'});
  assert.equal(Number(await input.inputValue()),6,'native group starts from exact authored F=6 N');
  assert.equal(await input.getAttribute('min'),'0');
  assert.equal(await input.getAttribute('max'),'12');
  assert.equal(await input.getAttribute('step'),'0.5');
  await input.fill('8');
  assert.equal(await input.evaluate(el=>el.validity.valid),true,'8 N is valid on the 0.5 N native schema grid');
  await input.press('Enter');
  const initial=await waitFrame(page,row.canvasId,f=>f.t===0&&f.rodMode==='double'&&
    f.railWidth===1&&Math.abs(f.x1-1.5)<1e-10&&Math.abs(f.x2-.3)<1e-10&&
    f.v1===0&&f.v2===0&&f.current===0,'native force edit preserves the exact initial two-rod state');
  await trigger.click();
  const readback=page.getByTestId('direct-scalar-value-externalForce');
  await readback.waitFor({state:'visible'});
  assert.equal(Number(await readback.inputValue()),8,'native scalar editor independently shows committed F=8 N');
  await readback.press('Escape');
  row.initialAfterEdit={t:initial.t,rodMode:initial.rodMode,x1:initial.x1,x2:initial.x2,v1:initial.v1,v2:initial.v2,current:initial.current,
    externalForceEditorReadback:8};
  return {key:'externalForce',from:6,to:8,unit:'N',valid:true,mode:'double',initialStatePreserved:true};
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
      await page.waitForFunction(()=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===MODEL);
      await selectPreset(page,PRESET,true);
    }
    await page.waitForFunction(id=>{
      const c=document.querySelector('[data-testid="'+id+'"]'),f=JSON.parse(c?.dataset.inductionRendered||'null');
      return f&&f.rodMode==='double'&&f.t===0&&f.railWidth===1&&Math.abs(f.x1-1.5)<1e-10&&Math.abs(f.x2-.3)<1e-10&&f.v1===0&&f.v2===0&&f.current===0;
    },canvasId,{timeout:12000});
    const initial=await readFrame(page,canvasId);
    assert.ok(initial&&initial.rodMode==='double','exact double-rod authored preset loaded');
    near(initial.t,0,host+' authored stock initial time',1e-12);
    near(initial.railWidth,1,host+' equal-width rail geometry');
    near(initial.magneticB,1.5,host+' authored magnetic field');
    near(initial.x1,1.5,host+' authored initial rod1 position',1e-10);
    near(initial.x2,.3,host+' authored initial rod2 position',1e-10);
    near(initial.v1,0,host+' authored initial rod1 velocity',1e-12);
    near(initial.v2,0,host+' authored initial rod2 velocity',1e-12);
    near(initial.current,0,host+' authored initial loop current',1e-12);
    const speed=page.getByLabel('播放倍速',{exact:true});
    assert.equal(await speed.inputValue(),'1','no accelerated playback; verify exact ordinary 1x speed');
    await page.evaluate(()=>{
      window.__e04DoubleRodEvents=[];
      for(const type of ['click','input','keydown','submit'])document.addEventListener(type,e=>
        window.__e04DoubleRodEvents.push({type,trusted:e.isTrusted,targetId:e.target?.getAttribute?.('data-testid')||null,key:e.key||null}),true);
    });
    row.authoredInitial={preset:PRESET,mode:initial.rodMode,t:initial.t,x1:initial.x1,x2:initial.x2,v1:initial.v1,v2:initial.v2,current:initial.current,
      railWidth:initial.railWidth,railWidth2:initial.railWidth2??null,magneticB:initial.magneticB,playbackSpeed:'1'};
    await capture(page,row,'authored-force-six-before-edit');

    row.nativeEdit=await editExternalForce(page,row);
    const events=await page.evaluate(()=>window.__e04DoubleRodEvents||[]);
    row.nativeEvents=events;
    assert.ok(events.some(e=>e.trusted&&e.type==='click'&&e.targetId==='direct-scalar-rod1-inputs'),
      host+' trusted click opened rod1-local scalar control');
    assert.ok(events.some(e=>e.trusted&&e.type==='input'&&e.targetId==='direct-scalar-value-externalForce'),
      host+' trusted native numeric input observed');
    assert.ok(events.some(e=>e.trusted&&e.type==='keydown'&&e.targetId==='direct-scalar-value-externalForce'&&e.key==='Enter'),
      host+' trusted Enter submission observed');
    assert.ok(events.some(e=>e.trusted&&e.type==='submit'),host+' trusted native form submit observed');
    const theoretical0=oracle(0);
    near(theoretical0.v1,0,host+' analytical t=0 rod1 speed',0);
    await capture(page,row,'native-force-eight-initial-state');

    const run=await runToThreeSeconds(page,canvasId,offline,host+' edited F=8 N trajectory');
    const predicted=compareOracle(run.frame,host+' independent finite-resistance constant-force oracle');
    const actualK=.5*2*run.frame.v1*run.frame.v1+.5*run.frame.v2*run.frame.v2;
    const actualWork=8*(run.frame.x1-1.5);
    const actualJouleHeat=integrateRenderedJouleHeat(run.samples);
    const actualEnergyResidual=actualK+actualJouleHeat-actualWork;
    near(actualJouleHeat,predicted.jouleHeat,host+' sampled actual-current Joule heat versus independent analytic integral',.03);
    near(actualWork,predicted.externalWork,host+' rendered rod displacement versus independent external work',.03);
    assert.ok(Math.abs(actualEnergyResidual)<.03,host+' sampled rendered-state mechanical energy plus Joule heat equals external work');
    row.dynamic={actual:{t:run.frame.t,x1:run.frame.x1,x2:run.frame.x2,v1:run.frame.v1,v2:run.frame.v2,current:run.frame.current,
      kineticEnergy:actualK,externalWork:actualWork,jouleHeatFromRenderedCurrent:actualJouleHeat,energyResidual:actualEnergyResidual},
      expected:predicted,samples:run.samples};
    assert.ok(run.samples.at(-1).t>run.samples[0].t,host+' observed monotonically advancing frames');
    const a1=(run.samples.at(-1).v1-run.samples.at(-2).v1)/(run.samples.at(-1).t-run.samples.at(-2).t);
    const a2=(run.samples.at(-1).v2-run.samples.at(-2).v2)/(run.samples.at(-1).t-run.samples.at(-2).t);
    assert.ok(Math.abs(a1-a2)<.20,host+' late transient approaches common acceleration without claiming an exact finite-time steady state');
    near(a1,8/3,host+' late rod1 acceleration approaches F/(m1+m2)',.20);
    near(a2,8/3,host+' late rod2 acceleration approaches F/(m1+m2)',.20);
    row.lateTransientAcceleration={a1,a2,expectedAsymptotic:8/3,interpretation:'finite-time approach only; not exact steady-state equality'};
    await capture(page,row,'native-force-eight-paused-dynamic-readback');

    await resetButton(page,offline).click();
    const reset=await waitFrame(page,canvasId,f=>f.t===0&&f.rodMode==='double'&&f.v1===0&&f.v2===0&&f.current===0,
      host+' actual reset returns model to initial time/state');
    await page.getByTestId('direct-scalar-rod1-inputs').click();
    const resetForce=page.getByTestId('direct-scalar-value-externalForce');
    await resetForce.waitFor({state:'visible'});
    assert.equal(Number(await resetForce.inputValue()),6,'reset restores original authored F=6 N instead of keeping an unlabelled custom value');
    row.reset={t:reset.t,v1:reset.v1,v2:reset.v2,current:reset.current,externalForceEditorReadback:6};
    await resetForce.press('Escape');
    await capture(page,row,'reset-restored-authored-stock');
    assert.deepEqual(row.errors,[],host+' no browser or console errors');
    assert.deepEqual(row.externalRequests,[],host+' no external network requests');
    assert.deepEqual(row.failedResponses,[],host+' no failed responses');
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
    assert.equal(actual,expected,'E04 product/physics source changed since R466; review exact model diff before using this audit: '+file);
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
