import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const requested=process.argv[2]??'both';
if(!['both','web','offline'].includes(requested))throw new Error('Usage: node scripts/audit-dot-direct-ode.mjs [both|web|offline]');
const hosts=requested==='both'?['web','offline']:[requested];
const out='artifacts/dot-direct-ode-'+requested;
fs.mkdirSync(out,{recursive:true});
const offlineHtml=path.resolve(process.env.PF_B5_HARMONIC_HTML??'artifacts/direct-offline-html/b5-harmonic-undamped.html');
if(hosts.includes('offline')){
  fs.mkdirSync(path.dirname(offlineHtml),{recursive:true});
  execFileSync('pnpm',['--filter','@physforge/singlefile-exporter','run','export','--model=builder-custom-ode-lab','--preset=harmonic-undamped','--out',offlineHtml],{stdio:'inherit'});
}
let checkedOutSha=process.env.GITHUB_SHA??null;
if(!checkedOutSha)try{checkedOutSha=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim();}catch{}
const report={schema:'physforge.dot-direct-ode.v1',source:checkedOutSha,branch:process.env.GITHUB_REF_NAME??null,requested,
  preset:'harmonic-undamped',template:'harmonic-custom',networkPolicy:requested==='offline'?'file:// with browser offline and HTTP(S) blocked':'same-origin static web only; other HTTP(S) blocked',
  rows:[],errors:[],images:[],offlineInput:null};
const sha256=b=>createHash('sha256').update(b).digest('hex');
if(hosts.includes('offline')){
  assert.ok(fs.existsSync(offlineHtml),'Missing offline B5 input '+offlineHtml);
  const bytes=fs.readFileSync(offlineHtml);
  report.offlineInput={path:offlineHtml,bytes:bytes.length,sha256:sha256(bytes)};
}
const site=hosts.includes('web')?await startDistServer():null;
const browser=await launchBrowser();
const x0=1.2,v0=.6,mass=1,stiffness=16,damping=.4,driveAmp=0,driveOmega=2.8;
const initialEnergy=.5*mass*v0*v0+.5*stiffness*x0*x0;
const closeTo=(actual,expected,tol,label)=>{
  assert.ok(Number.isFinite(actual),label+' is not finite: '+actual);
  assert.ok(Math.abs(actual-expected)<=tol,label+' expected '+expected+' ± '+tol+', got '+actual);
};
const underdampedExact=(t)=>{
  const beta=damping/(2*mass),omega=Math.sqrt(stiffness/mass-beta*beta),c=(v0+beta*x0)/omega,e=Math.exp(-beta*t);
  const co=Math.cos(omega*t),si=Math.sin(omega*t);
  const x=e*(x0*co+c*si);
  const v=e*((-beta*x0+c*omega)*co+(-beta*c-x0*omega)*si);
  return {x,v,energy:.5*mass*v*v+.5*stiffness*x*x};
};
const canvasId=host=>host==='web'?'simulation-canvas':'sf-canvas';
const parseState=async(page,host)=>{
  const id=canvasId(host);
  return page.getByTestId(id).evaluate((c,id)=>({
    data:JSON.parse(c.dataset.odeRendered||'null'),
    view:c.dataset.odeView?JSON.parse(c.dataset.odeView):null,
    rect:c.getBoundingClientRect().toJSON(),width:c.width,height:c.height,
    cursor:getComputedStyle(c).cursor,id
  }),id);
};
const cssPoint=(info,xy)=>{
  const coordinateWidth=info.view?.width??info.width,coordinateHeight=info.view?.height??info.height;
  return {x:info.rect.x+xy.x*info.rect.width/coordinateWidth,y:info.rect.y+xy.y*info.rect.height/coordinateHeight};
};
const odeScreenPoint=(info,x,v)=>{
  const view=info.view;
  assert.ok(view&&Number.isFinite(view.scale)&&Number.isFinite(view.ordinateScale),'B5 must expose the actual Stage transform');
  const ppu=.24*Math.min(view.width,view.height)*view.scale;
  const centerX=.45*view.width+view.offsetX,centerY=.5*view.height+view.offsetY;
  return {x:centerX+x*ppu,y:centerY-(v/view.ordinateScale)*ppu};
};
const waitOde=async(page,host,expected,timeout=12000)=>{
  const id=canvasId(host);
  await page.waitForFunction(({id,expected})=>{
    const d=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.odeRendered||'null');
    if(!d||d.template!=='harmonic-custom')return false;
    return Object.entries(expected).every(([key,value])=>typeof value==='number'
      ?Number.isFinite(Number(d[key]))&&Math.abs(Number(d[key])-value)<=1e-9
      :d[key]===value);
  },{id,expected},{timeout,polling:'raf'});
};
const setOfflineRange=async(page,key,min,target,step)=>{
  const field=page.getByTestId('sf-param-'+key);
  assert.equal(await field.count(),1,'offline parameter slider missing: '+key);
  const actualMin=Number(await field.getAttribute('min')),actualStep=Number(await field.getAttribute('step'));
  closeTo(actualMin,min,1e-12,'offline slider min '+key);
  closeTo(actualStep,step,1e-12,'offline slider step '+key);
  const steps=Math.round((target-min)/step);
  closeTo(min+steps*step,target,1e-12,'offline range target '+key);
  await field.focus();
  await field.press('Home');
  for(let i=0;i<steps;i++)await field.press('ArrowRight');
  await page.waitForFunction(({id,key,target})=>{
    const slider=document.querySelector('[data-testid="'+id+'"]');
    const d=JSON.parse(document.querySelector('[data-testid="sf-canvas"]')?.dataset.odeRendered||'null');
    return slider&&Math.abs(Number(slider.value)-target)<1e-9&&d&&Math.abs(d[key==='initialPos'?'x':'v']-target)<1e-9;
  },{id:'sf-param-'+key,key,target},{timeout:10000});
};
const applyLocalDamping=async(page)=>{
  const group=page.getByTestId('direct-scalar-b5-model-inputs');
  assert.equal(await group.count(),1,'B5 local parameter group is missing');
  await group.click();
  const field=page.getByTestId('direct-scalar-value-damping');
  await field.fill(String(damping));
  closeTo(Number(await field.inputValue()),damping,1e-12,'local damping editor');
  await field.locator('xpath=..').getByRole('button',{name:'应用'}).click();
};
const dragInitial=async(page,host,info,required)=>{
  if(!info.view)return false;
  const start=cssPoint(info,odeScreenPoint(info,Number(info.data.x),Number(info.data.v)));
  const finish=cssPoint(info,odeScreenPoint(info,x0,v0));
  const id=canvasId(host);
  const topAtStart=await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.getAttribute('data-testid'),start);
  if(topAtStart!==id){if(required)assert.equal(topAtStart,id,host+' initial phase handle is not the topmost pointer target');return false;}
  await page.mouse.move(start.x,start.y);
  try{
    await page.waitForFunction(({id})=>getComputedStyle(document.querySelector('[data-testid="'+id+'"]')).cursor==='pointer',{id},{timeout:2500,polling:'raf'});
  }catch(error){if(required)throw error;return false;}
  await page.mouse.down();
  try{await page.mouse.move(finish.x,finish.y,{steps:10});}finally{await page.mouse.up();}
  await waitOde(page,host,{x:x0,v:v0,t:0},10000);
  return true;
};
const run=async(host)=>{
  let context,page;
  const id=canvasId(host);
  try{
    context=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,locale:'zh-CN',offline:host==='offline',serviceWorkers:'block'});
    await context.route('**/*',route=>{
      const url=route.request().url();
      if(/^https?:/.test(url)&&(host==='offline'||!url.startsWith((site?.origin??'')+'/')))return route.abort();
      return route.continue();
    });
    page=await context.newPage();page.setDefaultTimeout(12000);
    page.on('pageerror',e=>report.errors.push({host,type:'pageerror',message:e.message}));
    page.on('request',r=>{if(/^https?:/.test(r.url())&&(host==='offline'||!r.url().startsWith((site?.origin??'')+'/')))report.errors.push({host,type:'blocked-http-request',url:r.url()});});
    if(host==='web'){
      await page.goto(site.origin+'/PhysForge/?model=builder-custom-ode-lab');
      await page.waitForFunction(()=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId==='builder-custom-ode-lab');
      await page.getByTestId('preset-select').selectOption('harmonic-undamped');
    }else{
      await page.goto(pathToFileURL(offlineHtml).href);
    }
    await waitOde(page,host,{t:0,x:1.5,v:0});
    const templateSelect=host==='web'?page.locator('#param-template'):page.getByTestId('sf-param-template');
    const template=await templateSelect.count()?await templateSelect.inputValue():(await parseState(page,host)).data.template;
    assert.equal(template,'harmonic-custom','Only the safe built-in harmonic oscillator may run');
    const exprField=host==='web'?page.locator('#param-exprText'):page.getByTestId('sf-param-exprText');
    assert.equal(await exprField.count(),0,'Custom/untrusted expression input must remain absent for the harmonic template');
    const before=await parseState(page,host);
    const pointerUsed=await dragInitial(page,host,before,host==='web'||Boolean(before.view));
    const pointerReason=pointerUsed?'Native pointer moved the initial-state handle and the rendered state read back the requested x0/v0.':!before.view?'This host does not expose measured odeView coordinates; a faithful canvas pointer target is unavailable.':'No active canvas handle was reported at the measured initial-state point; no pointer result is claimed.';
    if(host==='offline')report.offlineDirectPointer={available:pointerUsed,reason:pointerReason};
    if(!pointerUsed){
      assert.equal(host,'offline','Web pointer input is mandatory; only disconnected HTML may use the scalar fallback');
      await setOfflineRange(page,'initialPos',-2.5,x0,.1);
      await setOfflineRange(page,'initialVel',-4,v0,.1);
    }
    await page.screenshot({path:path.join(out,host+'-harmonic-initial.png')});
    let prepared=await parseState(page,host);
    closeTo(prepared.data.x,x0,1e-9,host+' initial position');
    closeTo(prepared.data.v,v0,1e-9,host+' initial velocity');
    closeTo(prepared.data.energy,initialEnergy,1e-9,host+' undamped initial oscillator energy');
    assert.equal(prepared.data.solverValid,1);
    await applyLocalDamping(page);
    const paramId=host==='web'?'param-slider-damping':'sf-param-damping';
    const dampSlider=page.getByTestId(paramId);
    closeTo(Number(await dampSlider.inputValue()),damping,1e-9,host+' direct local damping parameter');
    await waitOde(page,host,{t:0,x:x0,v:v0});
    prepared=await parseState(page,host);
    closeTo(prepared.data.energy,initialEnergy,1e-9,host+' energy unchanged by damping input at initial instant');
    const runButton=page.getByTestId(host==='web'?'btn-play-pause':'sf-play-pause');
    await runButton.click();
    await page.waitForFunction(({id})=>{
      const d=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.odeRendered||'null');
      return d&&d.t>=.15;
    },{id},{timeout:5000,polling:'raf'});
    await runButton.click();
    await page.waitForFunction(({host})=>{
      const b=document.querySelector('[data-testid="'+(host==='web'?'btn-play-pause':'sf-play-pause')+'"]');
      return host==='web'?b?.getAttribute('aria-label')==='运行':b?.textContent?.includes('运行');
    },{host},{timeout:5000,polling:'raf'});
    const after=await parseState(page,host),d=after.data;
    assert.ok(d.t>=.15&&d.t<.6,'Oscillator run time outside the bounded audit window: '+d.t);
    assert.equal(d.template,'harmonic-custom');
    assert.equal(d.solverValid,1);
    const expected=underdampedExact(d.t);
    closeTo(d.x,expected.x,2e-4,host+' independent damped-oscillator position');
    closeTo(d.v,expected.v,2e-4,host+' independent damped-oscillator velocity');
    closeTo(d.energy,expected.energy,2e-4,host+' independent damped-oscillator energy');
    assert.ok(d.energy<initialEnergy-1e-3,'Positive damping with no drive must dissipate mechanical energy');
    const row={host,model:'builder-custom-ode-lab',preset:'harmonic-undamped',template:'harmonic-custom',
      input:pointerUsed?'native browser pointer drag for x0/v0 + local numeric damping control':'offline range-keyboard scalar input for x0/v0 + local numeric damping control (offline canvas pointer not exposed by this source)',
      params:{mass,stiffness,damping,driveAmp,driveOmega,initialPos:x0,initialVel:v0},initialEnergyJ:initialEnergy,
      observedTimeS:d.t,expected,actual:{x:d.x,v:d.v,energy:d.energy,solverValid:d.solverValid},status:'PASS_SCOPED'};
    report.rows.push(row);
    const file=host+'-harmonic-damped.png',bytes=await page.screenshot({path:path.join(out,file)});
    report.images.push({file,bytes:bytes.length,sha256:sha256(bytes)});
    await context.close();context=null;
  }catch(error){
    report.rows.push({host,model:'builder-custom-ode-lab',status:'HOLD',error:String(error?.stack??error)});
    if(page)try{const file=host+'-harmonic-HOLD.png',bytes=await page.screenshot({path:path.join(out,file)});report.images.push({file,bytes:bytes.length,sha256:sha256(bytes)});}catch{}
    if(context)await context.close();
  }
};
try{
  for(const host of hosts)await run(host);
  assert.equal(report.rows.length,hosts.length,'Missing B5 host result row');
  assert.ok(report.rows.every(r=>r.status==='PASS_SCOPED'),'One or more B5 host checks are held');
  assert.deepEqual(report.errors,[],'Unexpected page error or external HTTP(S) request');
  if(requested==='both'){
    assert.equal(report.rows.length,2,'Both web and disconnected file cases are required');
    for(const row of report.rows){
      closeTo(row.actual.x,underdampedExact(row.observedTimeS).x,2e-4,row.host+' parity oracle x');
      closeTo(row.actual.v,underdampedExact(row.observedTimeS).v,2e-4,row.host+' parity oracle v');
      closeTo(row.initialEnergyJ,initialEnergy,1e-9,row.host+' common initial energy');
      assert.deepEqual(row.params,{mass,stiffness,damping,driveAmp,driveOmega,initialPos:x0,initialVel:v0},row.host+' common harmonic inputs');
    }
    report.crossHost='Web pointer and disconnected-file scalar routes each matched the same independent harmonic/damping oracle; file mode used no HTTP(S).';
  }
  report.result='PASS_SCOPED';
}catch(error){
  report.result='HOLD';report.fatal=String(error?.stack??error);throw error;
}finally{
  fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));
  await browser.close();
  if(site)await new Promise(resolve=>site.server.close(resolve));
}
