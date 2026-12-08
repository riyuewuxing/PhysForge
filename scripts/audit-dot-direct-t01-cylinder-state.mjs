import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const mode=process.argv[2];
assert.ok(mode==='web'||mode==='offline','usage: node scripts/audit-dot-direct-t01-cylinder-state.mjs <web|offline>');
const offline=mode==='offline';
const model='thermo-piston-gas-laws';
const preset='cylinder-pin-detach';
const canvasId=offline?'sf-canvas':'simulation-canvas';
const report={
  audit:'T01 safe classroom cylinder initialTempK edit/reset/lock',
  scope:{model,preset,parameter:'initialTempK',mode:'stop-pin-cylinder'},
  host:mode,
  expectedProductBase:'e1ca177bb297743dfaa9b135e1f698fe5369a169',
  sourceCommit:process.env.PF_T01_SOURCE_SHA??null,
  offlineHtml:null,
  rows:[],
  screenshots:[],
  pageErrors:[],
  externalRequests:[],
  requestFailures:[]
};
assert.match(report.sourceCommit??'',/^[0-9a-f]{40}$/,'set PF_T01_SOURCE_SHA to the exact product source SHA under test');
const out=path.join('artifacts','dot-direct-t01-cylinder-state',mode);
fs.mkdirSync(out,{recursive:true});
const R=8.31446261815324;
const g=9.8;
const site=offline?null:await startDistServer();
const browser=await launchBrowser();

function close(actual,expected,tol,label){
  assert.ok(Number.isFinite(Number(actual)),label+' not finite: '+actual);
  assert.ok(Math.abs(Number(actual)-expected)<=tol,label+' mismatch: '+actual+' vs '+expected+' (tol '+tol+')');
}
function paramId(key){return (offline?'sf-param-':'param-slider-')+key;}
async function read(p){return await p.getByTestId(canvasId).evaluate(el=>{
  const raw=el.dataset.thermoRendered;
  return raw?JSON.parse(raw):null;
});}
async function waitState(p,predicate,timeout=8000){
  await p.waitForFunction(({canvasId,predicateSource})=>{
    const el=document.querySelector('[data-testid="'+canvasId+'"]');
    if(!el?.dataset.thermoRendered)return false;
    try{return (new Function('q','return ('+predicateSource+')'))(JSON.parse(el.dataset.thermoRendered));}
    catch{return false;}
  },{canvasId,predicateSource:predicate.toString()},{timeout});
}
async function waitInitialTemp(p,want){
  await p.waitForFunction(({id,want})=>{
    const e=document.querySelector('[data-testid="'+id+'"]');
    return !!e&&Number.isFinite(Number(e.value))&&Math.abs(Number(e.value)-want)<1e-8;
  },{id:paramId('initialTempK'),want},{timeout:8000});
}
async function targetValue(p){return Number(await p.getByTestId(paramId('initialTempK')).inputValue());}
async function screenshot(p,name){
  const file=name+'.png';
  const bytes=await p.screenshot({path:path.join(out,file)});
  report.screenshots.push({file,sha256:createHash('sha256').update(bytes).digest('hex')});
}
async function physics(q,label,{pinned=false}={}){
  assert.ok(q&&Number.isFinite(q.outerTime),label+' rendered time missing');
  const fields=['temperatureK','pressureKPa','volumeL','molesN','pinVolumeL','pistonAreaCm2','pistonMassKg','pvOverNrt'];
  for(const key of fields)assert.ok(Number.isFinite(q[key]),label+' missing '+key);
  const area=q.pistonAreaCm2*1e-4;
  const expectedP=q.molesN*R*q.temperatureK/(q.volumeL*1e-3);
  close(q.pressureKPa*1000,expectedP,Math.max(1e-5,Math.abs(expectedP)*1e-10),label+' independent ideal-gas pressure');
  close(q.pvOverNrt,1,1e-10,label+' PV/nRT');
  if(pinned){
    assert.equal(q.floating,0,label+' expected pinned classroom state');
    close(q.volumeL,q.pinVolumeL,1e-8,label+' fixed pin volume');
    const peq=101325+q.pistonMassKg*g/area;
    const reaction=Math.max(0,(peq-expectedP)*area);
    close(q.pinReactionN,reaction,1e-6,label+' one-way stop reaction');
  }
  return {outerTime:q.outerTime,temperatureK:q.temperatureK,pressureKPa:q.pressureKPa,
    volumeL:q.volumeL,molesN:q.molesN,pvOverNrt:q.pvOverNrt,
    floating:q.floating,pinReactionN:q.pinReactionN,pinVolumeL:q.pinVolumeL};
}
function samePhysics(a,b,label){
  for(const key of ['temperatureK','pressureKPa','volumeL','molesN','floating','pinReactionN','pinVolumeL'])
    close(a[key],b[key],1e-8,label+' '+key+' unchanged');
  close(a.outerTime,b.outerTime,1e-8,label+' simulation time unchanged');
}
async function inspectEditor(p){
  const group=p.getByTestId('direct-scalar-cylinder-gas-load');
  if(!(await group.count())||!(await group.isVisible().catch(()=>false)))return {available:false,reason:'model-local scalar group absent/hidden'};
  const field=p.getByTestId('direct-scalar-value-initialTempK');
  if(!(await field.count())||!(await field.isVisible().catch(()=>false))){
    await group.click();
    try{await field.waitFor({state:'visible',timeout:1500});}
    catch{return {available:false,reason:'initialTempK field remains hidden'};}
  }
  if(!(await field.isVisible().catch(()=>false)))return {available:false,reason:'initialTempK field remains hidden'};
  const apply=field.locator('xpath=..').getByRole('button',{name:'应用',exact:true});
  if(!(await apply.count()))return {available:false,reason:'native apply control absent'};
  return {available:true,group,field,apply};
}
async function editor(p){
  const result=await inspectEditor(p);
  assert.ok(result.available,'native model-local editor unavailable: '+result.reason);
  return result;
}
async function enterNativeNumber(p,field,want){
  await field.click();
  await p.keyboard.press('Control+A');
  await p.keyboard.type(String(want));
  await p.keyboard.press('Tab');
  const observed=Number(await field.inputValue());
  close(observed,want,1e-8,'native keyboard input value');
  const status=await field.evaluate(el=>({
    value:el.value,min:el.min,max:el.max,step:el.step,type:el.type,
    valid:el.checkValidity(),validationMessage:el.validationMessage
  }));
  assert.equal(status.valid,true,'native input rejected a schema-valid value: '+JSON.stringify(status));
  assert.equal(Number(status.min),200);
  assert.equal(Number(status.max),600);
  assert.equal(Number(status.step),10);
  assert.equal((want-200)%10,0,'requested temperature is not on the native schema lattice');
  return status;
}
async function applyNative(p,want,{expectApplied=true}={}){
  const {field,apply}=await editor(p);
  const startIndex=await p.evaluate(()=>window.__pfT01NativeEvents.length);
  const status=await enterNativeNumber(p,field,want);
  const newEvents=await p.evaluate(startIndex=>window.__pfT01NativeEvents.slice(startIndex),startIndex);
  assert.ok(newEvents.some(e=>e.type==='input'&&e.testid==='direct-scalar-value-initialTempK'&&e.isTrusted),
    'no trusted browser input event was observed for native scalar edit');
  const disabled=await apply.isDisabled().catch(()=>false);
  if(disabled)return {status,blocked:true,buttonDisabled:true,observedValue:await targetValue(p),nativeEvents:newEvents};
  await apply.click();
  await p.waitForTimeout(100);
  const observedValue=await targetValue(p);
  if(expectApplied)await waitInitialTemp(p,want);
  return {status,blocked:false,buttonDisabled:false,observedValue,applied:observedValue===want,nativeEvents:newEvents};
}
async function stablePausedState(p){
  let prev=await read(p),next=null;
  for(let i=0;i<12;i++){
    await p.waitForTimeout(100);
    next=await read(p);
    if(Math.abs(next.outerTime-prev.outerTime)<=1e-8&&
       Math.abs(next.temperatureK-prev.temperatureK)<=1e-8&&
       Math.abs(next.pressureKPa-prev.pressureKPa)<=1e-8) return next;
    prev=next;
  }
  throw new Error('state did not become stable after the real pause action');
}
async function pressPlayTo(p,threshold){
  const play=p.getByTestId(offline?'sf-play-pause':'btn-play-pause').first();
  await play.click();
  try{
    await p.waitForFunction(({canvasId,threshold})=>{
      const el=document.querySelector('[data-testid="'+canvasId+'"]');
      if(!el?.dataset.thermoRendered)return false;
      return Number(JSON.parse(el.dataset.thermoRendered).outerTime)>threshold;
    },{canvasId,threshold},{timeout:6000});
  }finally{
    await play.click();
  }
  return await stablePausedState(p);
}
async function reset(p){
  const button=offline?p.getByRole('button',{name:'复位',exact:true}):p.getByTestId('btn-reset');
  await button.click();
  await p.waitForFunction(({canvasId})=>{
    const el=document.querySelector('[data-testid="'+canvasId+'"]');
    return !!el?.dataset.thermoRendered&&Math.abs(Number(JSON.parse(el.dataset.thermoRendered).outerTime))<1e-8;
  },{canvasId},{timeout:8000});
  return await read(p);
}
async function main(){
  let filePath=null;
  if(offline){
    filePath=process.env.PF_T01_FILE_HTML;
    assert.ok(filePath,'set PF_T01_FILE_HTML to the standalone export of the safe cylinder-pin-detach preset');
    assert.ok(fs.existsSync(filePath),'offline fixture does not exist: '+filePath);
    const bytes=fs.readFileSync(filePath);
    report.offlineHtml={path:path.resolve(filePath),bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')};
  }
  const context=await browser.newContext({viewport:{width:1440,height:900},locale:'zh-CN',offline,serviceWorkers:'block'});
  const p=await context.newPage();
  p.setDefaultTimeout(8000);
  await p.addInitScript(()=>{
    Object.defineProperty(window,'__pfT01NativeEvents',{value:[],writable:true,configurable:true});
    for(const type of ['input','change','keydown','click']){
      document.addEventListener(type,event=>{
        const el=event.target;
        if(!el||!(el instanceof Element))return;
        const testid=el.getAttribute('data-testid')||el.closest('[data-testid]')?.getAttribute('data-testid')||null;
        if(testid==='direct-scalar-value-initialTempK'||testid==='direct-scalar-cylinder-gas-load'||
           (event.type==='click'&&el.closest('button'))){
          window.__pfT01NativeEvents.push({type,eventType:event.type,isTrusted:event.isTrusted,
            testid,key:event.key??null,value:'value' in el?String(el.value):null,time:performance.now()});
        }
      },true);
    }
  });
  p.on('pageerror',e=>report.pageErrors.push(String(e.message??e)));
  p.on('request',req=>{
    if(/^https?:/.test(req.url())&&(offline||!site||!req.url().startsWith(site.origin+'/')))
      report.externalRequests.push(req.url());
  });
  p.on('requestfailed',req=>report.requestFailures.push({url:req.url(),error:req.failure()?.errorText??null}));
  try{
    const url=offline?pathToFileURL(path.resolve(filePath)).href:site.origin+'/PhysForge/?model='+model;
    await p.goto(url);
    if(!offline){
      await p.waitForFunction(id=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===id,model);
      await p.getByTestId('preset-select').selectOption(preset);
    }else{
      const select=p.getByTestId('preset-select');
      if(await select.count())await select.selectOption(preset);
    }
    await p.getByTestId(canvasId).waitFor({state:'visible'});
    await p.waitForFunction(({canvasId})=>{
      const el=document.querySelector('[data-testid="'+canvasId+'"]');
      return !!el?.dataset.thermoRendered&&Number.isFinite(JSON.parse(el.dataset.thermoRendered).outerTime);
    },{canvasId});
    const initial=await read(p);
    close(initial.outerTime,0,1e-8,'authored stock starts at t=0');
    close(await targetValue(p),260,1e-8,'authored cylinder-pin-detach stock initial temperature');
    const initialPhysics=await physics(initial,'authored stock',{pinned:true});
    report.rows.push({phase:'stock',status:'PASS_SCOPED',initialTempK:await targetValue(p),readback:initialPhysics});
    await screenshot(p,'01-authored-cylinder-pin-detach');

    const edited=await applyNative(p,270);
    assert.equal(edited.blocked,false,'initial-state scalar editor unexpectedly blocked at t=0');
    const afterEdit=await read(p);
    close(afterEdit.outerTime,0,1e-8,'initial-only edit remains at t=0');
    close(await targetValue(p),270,1e-8,'native initialTempK edit reaches right-panel parameter');
    const editPhysics=await physics(afterEdit,'edited initial state',{pinned:true});
    close(afterEdit.temperatureK,270,1e-8,'initialTempK edit reaches physical initial state');
    assert.notEqual(editPhysics.pressureKPa,initialPhysics.pressureKPa,'initial temperature edit must change ideal-gas pressure');
    report.rows.push({phase:'initial-native-edit',status:'PASS_SCOPED',nativeInput:edited.status,trustedInputEvent:true,
      parameterValue:await targetValue(p),readback:editPhysics});
    await screenshot(p,'02-native-initialTempK-edit');

    const runningPaused=await pressPlayTo(p,.12);
    assert.ok(runningPaused.outerTime>.12,'real playback did not advance the safe classroom cylinder');
    const runningReadback=await physics(runningPaused,'paused running cylinder');
    await screenshot(p,'03-paused-before-initial-lock-attempt');

    const editorInspection=await inspectEditor(p);
    const editorState=editorInspection.available?{
      available:true,fieldVisible:await editorInspection.field.isVisible(),
      fieldDisabled:await editorInspection.field.isDisabled().catch(()=>false),
      applyVisible:await editorInspection.apply.isVisible().catch(()=>false),
      applyDisabled:await editorInspection.apply.isDisabled().catch(()=>false),
      initialTempK:await targetValue(p)
    }:{available:false,reason:editorInspection.reason,runningTemp:await targetValue(p)};
    let lock='blocked';
    let blockedReason=editorInspection.available?'native editor field or apply control disabled at nonzero simulation time':editorInspection.reason;
    if(editorInspection.available&&editorState.fieldVisible&&!editorState.fieldDisabled){
      const startIndex=await p.evaluate(()=>window.__pfT01NativeEvents.length);
      const typed=await enterNativeNumber(p,editorInspection.field,280);
      const typedEvents=await p.evaluate(startIndex=>window.__pfT01NativeEvents.slice(startIndex),startIndex);
      assert.ok(typedEvents.some(e=>e.type==='input'&&e.testid==='direct-scalar-value-initialTempK'&&e.isTrusted),
        'nonzero-time input attempt lacked trusted browser events');
      const applyEnabled=editorState.applyVisible&&!(await editorInspection.apply.isDisabled().catch(()=>true));
      let applyClicked=false;
      if(applyEnabled){await editorInspection.apply.click();applyClicked=true;await p.waitForTimeout(100);}
      const afterLock=await stablePausedState(p);
      const sliderAfter=await targetValue(p);
      const unchanged=sliderAfter===270&&Math.abs(afterLock.outerTime-runningPaused.outerTime)<=1e-8&&
        Math.abs(afterLock.temperatureK-runningPaused.temperatureK)<=1e-8&&
        Math.abs(afterLock.pressureKPa-runningPaused.pressureKPa)<=1e-8;
      if(unchanged){lock=applyClicked?'no-op':'blocked';blockedReason=applyClicked?
        'native Apply left the initial parameter and paused state unchanged':
        'native editor accepted a draft but Apply remained disabled; no model parameter was committed';}
      else{lock='VIOLATION';blockedReason='initialTempK or paused physical state/time changed during a nonzero-time edit attempt';}
      report.rows.push({phase:'nonzero-initial-lock',status:unchanged?'PASS_SCOPED':'HOLD',
        typed,typedEvents,applyClicked,editorState,applyEnabledAfterTyping:applyEnabled,sliderAfter,
        readback:await physics(afterLock,'post-lock attempt'),blockedReason});
      await screenshot(p,'04-after-initial-lock-attempt');
    }else{
      const disabledOrHidden=!editorInspection.available||editorState.fieldDisabled;
      assert.ok(disabledOrHidden,'nonzero initial-condition editor was unexpectedly interactive');
      report.rows.push({phase:'nonzero-initial-lock',status:'PASS_SCOPED',editorState,blockedReason});
      await screenshot(p,'04-initial-editor-blocked-at-nonzero-time');
    }
    assert.ok(lock==='blocked'||lock==='no-op','T01 initial-only guard failed: '+blockedReason);
    const targetAtReset=await targetValue(p);
    const resetState=await reset(p);
    const resetTarget=await targetValue(p);
    assert.ok([260,270,280].includes(resetTarget),'reset produced an unexpected initialTempK contract: '+resetTarget);
    const resetReadback=await physics(resetState,'after reset',{pinned:true});
    close(resetState.outerTime,0,1e-8,'reset returns to t=0');
    close(resetState.temperatureK,resetTarget,1e-8,'reset temperature matches actual parameter state');
    report.rows.push({phase:'reset-contract',status:'PASS_SCOPED',targetBeforeReset:targetAtReset,targetAfterReset:resetTarget,
      policy:resetTarget===260?'restored-authored-stock':resetTarget===targetAtReset?'retained-current-parameter':'other-observed-value',
      readback:resetReadback});
    await screenshot(p,'05-reset-initial-state');

    const reopenTarget=resetTarget<600?resetTarget+10:resetTarget-10;
    const reopened=await applyNative(p,reopenTarget);
    assert.equal(reopened.blocked,false,'initial edit did not reopen after reset');
    const reopenedState=await read(p);
    close(await targetValue(p),reopenTarget,1e-8,'initial edit reopens after reset');
    close(reopenedState.outerTime,0,1e-8,'reopened edit stays at t=0');
    close(reopenedState.temperatureK,reopenTarget,1e-8,'reopened initial temperature reaches physical state');
    const reopenedPhysics=await physics(reopenedState,'reopened initial edit',{pinned:true});
    report.rows.push({phase:'post-reset-native-edit',status:'PASS_SCOPED',nativeInput:reopened.status,
      parameterValue:await targetValue(p),readback:reopenedPhysics});
    await screenshot(p,'06-post-reset-native-edit');

    assert.deepEqual(report.pageErrors,[],'browser page errors');
    assert.deepEqual(report.externalRequests,[],'external network requests');
    if(offline)assert.deepEqual(report.requestFailures,[],'offline file request failures');
    const allEvents=await p.evaluate(()=>window.__pfT01NativeEvents||[]);
    report.nativeEvents=allEvents;
    report.status=report.rows.every(r=>r.status==='PASS_SCOPED')?'PASS_SCOPED':'HOLD';
    assert.equal(report.status,'PASS_SCOPED');
  }finally{
    await context.close();
  }
}
try{
  await main();
}catch(e){
  report.status='HOLD';
  report.error=String(e.stack??e);
  process.exitCode=1;
}finally{
  fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));
  await browser.close();
  if(site)await new Promise(resolve=>site.server.close(resolve));
}
