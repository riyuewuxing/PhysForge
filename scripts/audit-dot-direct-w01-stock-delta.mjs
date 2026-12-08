import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const runMode = process.argv[2] || 'both';
if (!['web', 'offline', 'both'].includes(runMode)) {
  throw new Error('Usage: node scripts/audit-dot-direct-w01-stock-delta.mjs [web|offline|both] [preset-id]');
}
const MODEL = 'wave-vibration-coupling';
const BASE_SHA = '4f15d22aeecd2fd4d78889f70a6c4afc181621d3';
const OUT = process.env.PF_W01_STOCK_AUDIT_OUT || 'artifacts/dot-direct-w01-stock-delta';
const VIEWPORT = { width: 1440, height: 900 };
const CANVAS = offline => offline ? 'sf-canvas' : 'simulation-canvas';
const PARAM = (offline, key) => (offline ? 'sf-param-' : 'param-slider-') + key;
const PLAY = offline => offline ? 'sf-play-pause' : 'btn-play-pause';
const scenarios = [
  { preset:'interference-anti-phase-misconception', mode:'interference' },
  { preset:'standing-wave-node', mode:'standing' },
  { preset:'causal-wavefront-left', mode:'transverse' },
  { preset:'interference-causal-two-arrivals', mode:'interference' }
];
const scenarioFilter=process.argv[3]||process.env.PF_W01_STOCK_AUDIT_PRESET||null;
if(scenarioFilter&&!scenarios.some(s=>s.preset===scenarioFilter)) {
  throw new Error('Unknown scoped W01 preset filter: '+scenarioFilter);
}
const activeScenarios=scenarioFilter?scenarios.filter(s=>s.preset===scenarioFilter):scenarios;
const report = {
  task:'W01 missing benign stock direct evidence only; four named presets, web/file; no other W01/Doppler/Mach or apparatus cases.',
  model:MODEL,
  pinnedSource:BASE_SHA,
  candidateSource:process.env.GITHUB_SHA || null,
  startedAt:new Date().toISOString(),
  runMode,
  scenarioFilter,
  scopedPresets:activeScenarios.map(s=>s.preset),
  rows:[],
  screenshots:[],
  errors:[],
  acceptance:'Scoped native direct-input and analytic-render checks only; not full model or A–G acceptance.',
  contracts:{
    geometry:'PointerEvents are sent to actual painted waveProbe control handles using waveView; no synthetic onDrag calls.',
    scalar:'The interference phase is changed only through the visible wave-sources object-local group and the real bounded input (0–360 deg, 15 deg step).',
    time:'Physical outcomes are checked against independent wave equations at the actual paused rendered simulation time.',
    offline:'File-origin fixtures are individually exported and SHA-256 recorded; external HTTP requests are HOLD.'
  }
};

const close = (a,b,tol=1e-6) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a-b)<=tol;
const pause = ms => new Promise(resolve=>setTimeout(resolve,ms));
// Preserve actual native-input/readback frames before their following assertion can fail.
function recordTrace(row,phase,state,expected=null,directInput=null) {
  row.phase=phase;
  row.trace ||= [];
  row.trace.push({
    capturedAt:new Date().toISOString(),
    phase,
    simulationTimeSeconds:Number.isFinite(state?.rendered?.t)?state.rendered.t:null,
    actual:state?.rendered||null,
    expected,
    directInput
  });
}
const canvasId = offline => CANVAS(offline);
const paramId = (offline,key) => PARAM(offline,key);
async function read(page,offline) {
  const id=canvasId(offline);
  return page.getByTestId(id).evaluate(el=>({
    view:JSON.parse(el.dataset.waveView||'null'),
    rendered:JSON.parse(el.dataset.waveRendered||'null'),
    rect:(()=>{const r=el.getBoundingClientRect();return{x:r.x,y:r.y,w:r.width,h:r.height};})()
  }));
}
const xy=(s,x,y)=>{
  const ppm=Math.min(s.view.width,s.view.height)*.24*s.view.scale;
  return {
    x:s.rect.x+s.view.width*.45+s.view.offsetX+x*ppm,
    y:s.rect.y+s.view.height*.5+s.view.offsetY-y*ppm
  };
};
async function capture(page,host,preset,tag,row) {
  const file=path.join(OUT,'images',host+'-'+preset+'-'+tag+'.png');
  fs.mkdirSync(path.dirname(file),{recursive:true});
  const bytes=await page.screenshot({path:file});
  const item={host,preset,tag,file,sha256:createHash('sha256').update(bytes).digest('hex')};
  report.screenshots.push(item);
  row.screenshots ||= [];
  row.screenshots.push(item);
  return item;
}
async function expectParam(page,offline,key,want) {
  const id=paramId(offline,key);
  await page.waitForFunction(({id,want})=>{
    const field=document.querySelector('[data-testid="'+id+'"]');
    return field&&Math.abs(Number(field.value)-want)<1e-6;
  },{id,want});
  const actual=Number(await page.getByTestId(id).inputValue());
  assert.ok(close(actual,want,1e-6),'actual '+key+' parameter '+actual+' != '+want);
  return actual;
}
async function expectRenderedParam(page,offline,key,want) {
  const actual=(await read(page,offline)).rendered[key];
  assert.ok(close(actual,want,1e-6),'actual rendered '+key+' '+actual+' != '+want);
  return actual;
}
async function settle(page,offline,mode) {
  await page.waitForFunction(({id,mode})=>{
    const c=document.querySelector('[data-testid="'+id+'"]');
    const s=JSON.parse(c?.dataset.waveRendered||'null');
    return s&&s.mode===mode&&Number.isFinite(s.t);
  },{id:canvasId(offline),mode});
  await page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);});
}
async function openScenario(browser,site,offline,scenario,fixturePath) {
  const ctx=await browser.newContext({
    viewport:VIEWPORT,deviceScaleFactor:1,locale:'zh-CN',offline,serviceWorkers:'block'
  });
  try {
    const page=await ctx.newPage();
    page.setDefaultTimeout(12000);
    const pageErrors=[],network=[];
    page.on('pageerror',e=>pageErrors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')pageErrors.push(m.text());});
    page.on('request',req=>{
      if(/^https?:/.test(req.url())&&(offline||!req.url().startsWith(site.origin+'/')))network.push(req.url());
    });
    const url=offline?pathToFileURL(path.resolve(fixturePath)).href:site.origin+'/PhysForge/?model='+encodeURIComponent(MODEL);
    await page.goto(url,{waitUntil:'domcontentloaded'});
    if(offline) await page.locator('[data-preset-id="'+scenario.preset+'"]').click();
    else {
      await page.waitForFunction(id=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===id,MODEL);
      await page.getByTestId('preset-select').selectOption(scenario.preset);
    }
    await settle(page,offline,scenario.mode);
    const state=await read(page,offline);
    assert.ok(state.view&&state.rendered,'actual wave viewport and rendered numerical snapshot must exist');
    assert.equal(state.rendered.mode,scenario.mode);
    assert.equal(state.rendered.t,0,'each named stock case must start from its real zero-time preset');
    return {ctx,page,pageErrors,network};
  } catch(error) {
    await ctx.close();
    throw error;
  }
}
async function dragProbe(page,offline,row,targetX,targetY) {
  const before=await read(page,offline);
  assert.ok(before.view&&before.rendered,'actual wave view and input state before geometry drag');
  const mode=before.rendered.mode;
  // In x-only standing/transverse modes the painted handle follows measured wave displacement;
  // dragging y is not a receiver-coordinate edit and receiverY must remain unchanged.
  const receiverYEditable=mode==='interference'||mode==='doppler';
  const handleY=receiverYEditable?before.rendered.receiverY:before.rendered.probeY;
  const from=xy(before,before.rendered.probeX,handleY);
  const to=xy(before,targetX,targetY);
  const id=canvasId(offline);
  const top=await page.evaluate(({x,y,id})=>document.elementFromPoint(x,y)?.getAttribute('data-testid')===id,{...from,id});
  assert.ok(top,'native probe target is not obscured by a panel');
  await page.mouse.move(from.x,from.y);
  await page.waitForFunction(id=>getComputedStyle(document.querySelector('[data-testid="'+id+'"]')).cursor==='pointer',id);
  await page.mouse.down();
  try {
    await page.mouse.move(to.x,to.y,{steps:10});
  } finally {
    await page.mouse.up();
  }
  let renderError=null;
  try {
    await page.waitForFunction(({id,targetX,targetY,receiverYEditable,priorReceiverY})=>{
      const canvas=document.querySelector('[data-testid="'+id+'"]');
      const state=JSON.parse(canvas?.dataset.waveRendered||'null');
      return state&&Math.abs(state.probeX-targetX)<1e-6&&
        (receiverYEditable?Math.abs(state.receiverY-targetY)<1e-6:Math.abs(state.receiverY-priorReceiverY)<1e-6);
    },{id:canvasId(offline),targetX,targetY,receiverYEditable,priorReceiverY:before.rendered.receiverY});
  } catch(error) { renderError=error; }
  const after=await read(page,offline);
  const expected={probeX:targetX,receiverY:receiverYEditable?targetY:before.rendered.receiverY,t:0};
  recordTrace(row,'native-probe-drag',after,expected,{
    mode,editableCoordinates:receiverYEditable?['probeX','receiverY']:['probeX'],
    before:{probeX:before.rendered.probeX,receiverY:before.rendered.receiverY,handleY},
    pointerTargetWorld:{x:targetX,y:targetY}
  });
  row.actualInputsAfterDirectEdit=after.rendered;
  if(renderError)throw renderError;
  await expectParam(page,offline,'probeX',targetX);
  if(receiverYEditable)await expectParam(page,offline,'probeY',targetY);
  assert.ok(close(after.rendered.probeX,targetX,1e-6),'rendered probe x must follow actual pointer');
  if(receiverYEditable) {
    assert.ok(close(after.rendered.receiverY,targetY,1e-6),'editable receiver y must follow actual pointer in this mode');
  } else {
    assert.ok(close(after.rendered.receiverY,before.rendered.receiverY,1e-6),'this mode has an x-only probe handle; inactive receiver-y input must remain unchanged');
  }
  assert.equal(after.rendered.t,0,'initial probe geometry edits may not advance or rewrite the clock');
  row.directGeometry={
    kind:'real pointer drag on the painted wave-probe handle',
    mode,editableCoordinates:receiverYEditable?['probeX','receiverY']:['probeX'],
    from:{x:before.rendered.probeX,y:handleY},
    pointerTargetWorld:{x:targetX,y:targetY},
    renderedProbe:{x:after.rendered.probeX,receiverY:after.rendered.receiverY,displacementY:after.rendered.probeY},
    initialOnly:true
  };
  return after;
}
async function editPhaseByObjectScalar(page,offline,row) {
  const group=page.getByTestId('direct-scalar-wave-sources');
  await group.waitFor({state:'visible'});
  const box=await group.boundingBox();
  assert.ok(box&&box.width>=24&&box.height>=28,'actual wave-sources object-local scalar group is visibly reachable');
  await group.click();
  const field=page.getByTestId('direct-scalar-value-phaseDiffDeg');
  await field.waitFor({state:'visible'});
  const limits=await field.evaluate(el=>({min:Number(el.min),max:Number(el.max),step:Number(el.step)}));
  assert.deepEqual(limits,{min:0,max:360,step:15},'phase difference direct input uses the authored finite 0–360 degree / 15 degree contract');
  await field.fill('375');
  const overflow=await field.evaluate(el=>({overflow:el.validity.rangeOverflow,valid:el.validity.valid}));
  assert.ok(overflow.overflow&&!overflow.valid,'out-of-range phase direct edit is rejected by the actual input');
  await field.fill('151');
  const stepMismatch=await field.evaluate(el=>({stepMismatch:el.validity.stepMismatch,valid:el.validity.valid}));
  assert.ok(stepMismatch.stepMismatch&&!stepMismatch.valid,'off-step phase direct edit is rejected by the actual input');
  await field.fill('150');
  assert.equal(await field.evaluate(el=>el.validity.valid),true,'valid phase input must satisfy the actual HTML constraints');
  await field.locator('xpath=..').getByRole('button',{name:'应用'}).click();
  const stateChecks=await Promise.allSettled([
    expectParam(page,offline,'phaseDiffDeg',150),
    page.waitForFunction(id=>{
      const canvas=document.querySelector('[data-testid="'+id+'"]');
      const state=JSON.parse(canvas?.dataset.waveRendered||'null');
      return state&&state.phaseDiffDeg===150&&state.t===0;
    },canvasId(offline))
  ]);
  const state=await read(page,offline);
  recordTrace(row,'initial-only-phase-scalar-readback',state,{phaseDiffDeg:150,t:0},{
    group:'wave-sources',key:'phaseDiffDeg',from:180,to:150,units:'deg',limits,
    invalidOverflowRejected:overflow.overflow,invalidStepRejected:stepMismatch.stepMismatch
  });
  for(const result of stateChecks)if(result.status==='rejected')throw result.reason;
  assert.equal(state.rendered.phaseDiffDeg,150);
  assert.equal(state.rendered.t,0,'phase source-local edit is initial-state only in this actual interaction');
  row.actualInputsAfterDirectEdit=state.rendered;
  row.directScalar={group:'wave-sources',key:'phaseDiffDeg',from:180,to:150,units:'deg',limits,invalidOverflowRejected:overflow.overflow,invalidStepRejected:stepMismatch.stepMismatch,appliedAtSimulationTimeSeconds:state.rendered.t};
  return state;
}
async function advanceTo(page,offline,targetTime,row,phase) {
  const play=page.getByTestId(PLAY(offline));
  let current=await read(page,offline);
  const history=[];
  if(current.rendered.t<targetTime) {
    await play.click();
    const deadline=Date.now()+10000;
    let last=current.rendered.t;
    while(Date.now()<deadline) {
      await page.waitForTimeout(15);
      const next=await read(page,offline);
      current=next;
      if(next.rendered&&Number.isFinite(next.rendered.t)&&next.rendered.t>last+1e-8) {
        history.push({capturedAt:new Date().toISOString(),t:next.rendered.t,probeY:next.rendered.probeY,activeCount:next.rendered.activeCount});
        last=next.rendered.t;
      }
      if(next.rendered&&next.rendered.t>=targetTime)break;
    }
    recordTrace(row,phase+'-reached-before-pause',current,{targetTimeSeconds:targetTime,minimumReached:true});
    assert.ok(current.rendered.t>=targetTime,'actual wave clock must reach requested check time '+targetTime);
    await play.click();
    await page.waitForTimeout(100);
    current=await read(page,offline);
    recordTrace(row,phase+'-actual-paused-state',current,{targetTimeSeconds:targetTime,maximumOvershootSeconds:.16});
    assert.ok(current.rendered.t>=targetTime,'real pause must preserve the reached actual physical state');
    assert.ok(current.rendered.t-targetTime<=0.16,'pause should stop within a bounded fraction of a wave period');
  } else {
    recordTrace(row,phase+'-already-at-target',current,{targetTimeSeconds:targetTime,minimumReached:true});
  }
  return {state:current,history};
}
function expectedInterference(p,t) {
  // Stage.waveRendered.probeY is the measured displacement from computeObservables;
  // the independent geometric y-coordinate is serialized separately as receiverY.
  const half=p.sourceSeparation/2;
  const receiverY=p.receiverY;
  assert.ok(Number.isFinite(receiverY),'interference geometry must use the mode-specific receiverY coordinate, not the measured probe displacement');
  const r1=Math.hypot(p.probeX+half,receiverY);
  const r2=Math.hypot(p.probeX-half,receiverY);
  const c=p.wavelength*p.frequency,k=2*Math.PI/p.wavelength,omega=2*Math.PI*p.frequency;
  const active1=!p.causalFront||r1<=c*t+1e-10;
  const active2=!p.causalFront||r2<=c*t+1e-10;
  const delta=p.phaseDiffDeg*Math.PI/180;
  const y1=active1?p.amplitude*Math.sin(omega*t-k*r1):0;
  const y2=active2?p.amplitude*Math.sin(omega*t-k*r2+delta):0;
  const signedPathDifference=r2-r1;
  const phaseAtProbeDeg=(delta-k*signedPathDifference)*180/Math.PI;
  const analyticalAmplitude=active1&&active2?2*p.amplitude*Math.abs(Math.cos((delta-k*signedPathDifference)/2)):(active1||active2?p.amplitude:0);
  return {r1,r2,activeCount:Number(active1)+Number(active2),signedPathDifference,phaseAtProbeDeg,analyticalAmplitude,probeY:y1+y2,arrival1Seconds:r1/c,arrival2Seconds:r2/c};
}
function expectedStanding(p,t) {
  const k=2*Math.PI/p.wavelength,omega=2*Math.PI*p.frequency;
  const signedAmplitude=2*p.amplitude*Math.sin(k*p.probeX);
  return {analyticalAmplitude:Math.abs(signedAmplitude),probeY:signedAmplitude*Math.cos(omega*t)};
}
function expectedTransverse(p,t) {
  const c=p.wavelength*p.frequency;
  const dir=p.direction==='right'?1:-1;
  const dist=dir*p.probeX;
  const active=!p.causalFront||dist>=0&&dist<=c*t+1e-10;
  const phase=2*Math.PI*p.frequency*(t-dist/c);
  return {waveSpeed:c,arrivalTime:dist/c,active,frontX:dir*c*t,analyticalAmplitude:active?p.amplitude:0,probeY:active?p.amplitude*Math.sin(phase):0,probeVy:active?p.amplitude*2*Math.PI*p.frequency*Math.cos(phase):0};
}
function assertHistoryMatches(state,label) {
  const history=state.rendered.historyLast;
  assert.ok(history&&Number.isFinite(history.x)&&Number.isFinite(history.y),label+' must expose the actual sampled probe history');
  assert.ok(close(history.x,state.rendered.t,1e-8),label+' history timestamp must match the actual paused state');
  assert.ok(close(history.y,state.rendered.probeY,1e-7),label+' history must carry the actual probe readout');
}
async function runAntiPhase(page,offline,row) {
  let state=await read(page,offline),p=state.rendered;
  assert.equal(p.phaseDiffDeg,180);assert.equal(p.causalFront,false);
  const stock=expectedInterference(p,p.t);
  recordTrace(row,'stock-antiphase-baseline',state,stock,{expectedSymmetry:'r1=r2; 180° source phase difference; displacement cancels'});
  assert.equal(p.activeCount,2);
  assert.ok(close(p.signedPathDifference,0,1e-8));
  assert.ok(close(p.analyticalAmplitude,0,1e-8));
  assert.ok(close(p.probeY,stock.probeY,1e-8));
  assertHistoryMatches(state,'stock anti-phase symmetry');
  await capture(page,offline?'file':'web',row.preset,'stock-antiphase-t0',row);

  state=await editPhaseByObjectScalar(page,offline,row);p=state.rendered;
  const atZero=expectedInterference(p,p.t);
  recordTrace(row,'antiphase-phase150-at-t0',state,atZero,{nativeScalarEdit:{phaseDiffDeg:150},geometry:{x:p.probeX,y:p.receiverY}});
  assert.ok(close(p.signedPathDifference,atZero.signedPathDifference,1e-8));
  assert.ok(close(p.phaseAtProbeDeg,atZero.phaseAtProbeDeg,1e-7));
  assert.ok(close(p.analyticalAmplitude,atZero.analyticalAmplitude,1e-7),'phase-local edit must produce the independent interference envelope');
  assert.ok(close(p.probeY,atZero.probeY,1e-7),'rendered two-source state must match the signed phase oracle at t=0');
  await capture(page,offline?'file':'web',row.preset,'phase150-t0',row);

  const advanced=await advanceTo(page,offline,.35,row,'antiphase-playback');state=advanced.state;p=state.rendered;
  const expected=expectedInterference(p,p.t);
  recordTrace(row,'antiphase-after-play-pause',state,expected,{targetTimeSeconds:.35});
  assert.equal(p.activeCount,2);
  assert.ok(close(p.analyticalAmplitude,expected.analyticalAmplitude,1e-7));
  assert.ok(close(p.probeY,expected.probeY,1e-7),'actual probe displacement after clock movement must match independent two-source phase sum');
  assertHistoryMatches(state,'edited antiphase probe');
  row.physicalChecks=[{timeSeconds:p.t,actual:{activeCount:p.activeCount,phaseAtProbeDeg:p.phaseAtProbeDeg,analyticalAmplitude:p.analyticalAmplitude,probeY:p.probeY},expected}];
  row.playbackSamples=advanced.history;
  await capture(page,offline?'file':'web',row.preset,'phase150-after-clock',row);
}
async function runStandingNode(page,offline,row) {
  let state=await read(page,offline),p=state.rendered;
  assert.equal(p.mode,'standing');assert.equal(p.probeX,1);
  const node=expectedStanding(p,p.t);
  recordTrace(row,'standing-node-stock-baseline',state,node,{expectedNodeX:p.wavelength/2});
  assert.ok(close(p.analyticalAmplitude,0,1e-10),'stock x=λ/2 probe is a true standing-wave node');
  assert.ok(close(p.probeY,node.probeY,1e-10),'stock node readout is exactly zero');
  assertHistoryMatches(state,'stock standing node');
  await capture(page,offline?'file':'web',row.preset,'stock-node-t0',row);

  state=await dragProbe(page,offline,row,.8,0);p=state.rendered;
  const offNode=expectedStanding(p,p.t);
  recordTrace(row,'standing-direct-x-edit-at-t0',state,offNode,{nativePointChange:{probeX:1,receiverY:p.receiverY},requestedX:.8});
  assert.ok(close(p.analyticalAmplitude,offNode.analyticalAmplitude,1e-8),'direct probe geometry must read the actual standing-wave envelope');
  assert.ok(p.analyticalAmplitude>.7&&p.analyticalAmplitude<.71,'moved probe is physically off the node at x=0.8 m');
  assert.ok(close(p.probeY,offNode.probeY,1e-7));
  await capture(page,offline?'file':'web',row.preset,'off-node-direct-t0',row);

  const advanced=await advanceTo(page,offline,.50,row,'standing-playback');state=advanced.state;p=state.rendered;
  const expected=expectedStanding(p,p.t);
  recordTrace(row,'standing-after-play-pause',state,expected,{targetTimeSeconds:.50});
  assert.ok(close(p.analyticalAmplitude,expected.analyticalAmplitude,1e-8));
  assert.ok(close(p.probeY,expected.probeY,1e-7),'actual standing probe must follow its independent temporal phase at paused frame');
  assertHistoryMatches(state,'directly moved standing probe');
  row.physicalChecks=[{timeSeconds:p.t,actual:{analyticalAmplitude:p.analyticalAmplitude,probeY:p.probeY},expected}];
  row.playbackSamples=advanced.history;
  await capture(page,offline?'file':'web',row.preset,'off-node-after-clock',row);
}
async function runCausalLeft(page,offline,row) {
  let state=await read(page,offline),p=state.rendered;
  assert.equal(p.mode,'transverse');assert.equal(p.direction,'left');assert.equal(p.causalFront,true);
  assert.equal(p.probeX,-2.4);
  const before=expectedTransverse(p,p.t);
  recordTrace(row,'causal-left-stock-baseline',state,before,{expectedArrivalTimeSeconds:Math.abs(p.probeX)/(p.frequency*p.wavelength)});
  assert.ok(close(p.analyticalAmplitude,0,1e-10));assert.ok(close(p.probeY,before.probeY,1e-10));
  await capture(page,offline?'file':'web',row.preset,'stock-left-startup-t0',row);

  state=await dragProbe(page,offline,row,-1.2,0);p=state.rendered;
  const arrival=expectedTransverse(p,p.t);
  recordTrace(row,'causal-left-direct-x-edit-at-t0',state,arrival,{nativePointChange:{probeX:-2.4,receiverY:p.receiverY},requestedX:-1.2});
  assert.ok(close(arrival.arrivalTime,.6,1e-10),'leftward wave arrival must be |x|/c = 1.2/2 = 0.6 s');
  assert.ok(close(p.frontX,0,1e-10),'at t=0 the leftward causal front remains at source x=0');
  const pre=await advanceTo(page,offline,.40,row,'causal-left-pre-arrival');state=pre.state;p=state.rendered;
  const expectedBefore=expectedTransverse(p,p.t);
  recordTrace(row,'causal-left-pre-arrival-readback',state,expectedBefore,{targetTimeSeconds:.40});
  assert.ok(p.t<expectedBefore.arrivalTime,'pre-arrival observation must remain before the actual causal front');
  assert.ok(close(p.frontX,expectedBefore.frontX,1e-7));
  assert.ok(close(p.analyticalAmplitude,0,1e-10));
  assert.ok(close(p.probeY,0,1e-10),'probe remains exactly at rest before leftward arrival');
  assertHistoryMatches(state,'leftward pre-arrival probe');
  await capture(page,offline?'file':'web',row.preset,'left-pre-arrival',row);

  const post=await advanceTo(page,offline,.80,row,'causal-left-post-arrival');state=post.state;p=state.rendered;
  const expectedAfter=expectedTransverse(p,p.t);
  recordTrace(row,'causal-left-post-arrival-readback',state,expectedAfter,{targetTimeSeconds:.80});
  assert.ok(p.t>expectedAfter.arrivalTime,'leftward causal front must have passed the moved probe');
  assert.ok(close(p.frontX,expectedAfter.frontX,1e-7));
  assert.ok(close(p.analyticalAmplitude,p.amplitude,1e-10));
  assert.ok(close(p.probeY,expectedAfter.probeY,1e-7),'after actual arrival, left-going displacement must match retarded source phase');
  assert.ok(close(p.probeVy,expectedAfter.probeVy,1e-6),'left-going particle velocity must have the opposite propagation-slope sign');
  assertHistoryMatches(state,'leftward post-arrival probe');
  row.physicalChecks=[
    {timeSeconds:pre.state.rendered.t,actual:{frontX:pre.state.rendered.frontX,probeY:pre.state.rendered.probeY,analyticalAmplitude:pre.state.rendered.analyticalAmplitude},expected:expectedBefore},
    {timeSeconds:p.t,actual:{frontX:p.frontX,probeY:p.probeY,probeVy:p.probeVy,analyticalAmplitude:p.analyticalAmplitude},expected:expectedAfter}
  ];
  row.playbackSamples=[...pre.history,...post.history];
  await capture(page,offline?'file':'web',row.preset,'left-post-arrival',row);
}
async function selectQuarterPlaybackRate(page,row) {
  const control=page.locator('select[aria-label="播放倍速"]:visible');
  await control.waitFor({state:'visible'});
  const options=await control.locator('option').evaluateAll(items=>items.map(item=>Number(item.value)));
  assert.ok(options.includes(.25),'visible native playback-speed control must offer the actual 0.25x option');
  const from=Number(await control.inputValue());
  await control.selectOption('0.25');
  const selected=Number(await control.inputValue());
  assert.equal(selected,.25,'the visible app playback selector must actually hold 0.25x');
  row.playbackRateChange={control:'select[aria-label="播放倍速"]:visible',from,to:selected,availableOptions:options,appliedAtSimulationTimeSeconds:(await read(page,false)).rendered.t,scope:'web second-arrival delta only'};
}
async function runCausalInterference(page,offline,row) {
  let state=await read(page,offline),p=state.rendered;
  assert.equal(p.mode,'interference');assert.equal(p.causalFront,true);
  assert.equal(p.probeX,.5);assert.equal(p.phaseDiffDeg,180);
  const initial=expectedInterference(p,p.t);
  recordTrace(row,'causal-two-arrivals-stock-baseline',state,initial,{expectedSourceArrivalsSeconds:[initial.arrival1Seconds,initial.arrival2Seconds]});
  assert.equal(p.activeCount,0);assert.ok(close(p.analyticalAmplitude,0,1e-10));assert.ok(close(p.probeY,0,1e-10));
  await capture(page,offline?'file':'web',row.preset,'causal-two-stock-t0',row);

  state=await dragProbe(page,offline,row,.7,0);p=state.rendered;
  const geometry=expectedInterference(p,p.t);
  recordTrace(row,'causal-two-arrivals-direct-x-edit-at-t0',state,geometry,{nativePointChange:{probeX:.5,receiverY:p.receiverY},requestedX:.7});
  assert.ok(close(geometry.arrival1Seconds,.9,1e-10));
  assert.ok(close(geometry.arrival2Seconds,1.3/3,1e-10));
  row.geometryArrivalTimes={source1Seconds:geometry.arrival1Seconds,source2Seconds:geometry.arrival2Seconds,signedPathDifferenceM:geometry.signedPathDifference};

  const first=await advanceTo(page,offline,.60,row,'causal-two-first-arrival');state=first.state;p=state.rendered;
  const one=expectedInterference(p,p.t);
  recordTrace(row,'causal-two-first-arrival-oracle',state,one,{targetTimeSeconds:.60,geometricArrivalTimesSeconds:[one.arrival1Seconds,one.arrival2Seconds]});
  assert.equal(p.activeCount,1,'after the nearer source arrives, only one actual wave has reached the probe');
  assert.ok(p.t>one.arrival2Seconds&&p.t<one.arrival1Seconds,'one-arrival sample must lie strictly between the two geometric arrival times');
  assert.ok(close(p.analyticalAmplitude,one.analyticalAmplitude,1e-8));
  assert.ok(close(p.probeY,one.probeY,1e-7),'first-arrival probe readout must match one actually emitted source');
  assertHistoryMatches(state,'causal interference first arrival');
  await capture(page,offline?'file':'web',row.preset,'one-arrival',row);

  if(!offline)await selectQuarterPlaybackRate(page,row);
  const both=await advanceTo(page,offline,1.0,row,'causal-two-second-arrival');state=both.state;p=state.rendered;
  const expectedBoth=expectedInterference(p,p.t);
  recordTrace(row,'causal-two-both-arrivals-oracle',state,expectedBoth,{targetTimeSeconds:1.0});
  assert.equal(p.activeCount,2);
  assert.ok(p.t>expectedBoth.arrival1Seconds&&p.t>expectedBoth.arrival2Seconds,'both actual source signals must have reached the moved probe');
  assert.ok(close(p.signedPathDifference,expectedBoth.signedPathDifference,1e-8));
  assert.ok(close(p.phaseAtProbeDeg,expectedBoth.phaseAtProbeDeg,1e-7));
  assert.ok(close(p.analyticalAmplitude,expectedBoth.analyticalAmplitude,1e-7));
  assert.ok(close(p.probeY,expectedBoth.probeY,1e-7),'two-arrival displacement must match the independent signed-path/phase sum');
  assertHistoryMatches(state,'causal interference second arrival');
  row.physicalChecks=[
    {timeSeconds:first.state.rendered.t,actual:{activeCount:first.state.rendered.activeCount,probeY:first.state.rendered.probeY,analyticalAmplitude:first.state.rendered.analyticalAmplitude},expected:one},
    {timeSeconds:p.t,actual:{activeCount:p.activeCount,signedPathDifference:p.signedPathDifference,phaseAtProbeDeg:p.phaseAtProbeDeg,analyticalAmplitude:p.analyticalAmplitude,probeY:p.probeY},expected:expectedBoth}
  ];
  row.playbackSamples=[...first.history,...both.history];
  await capture(page,offline?'file':'web',row.preset,'two-arrivals',row);
}
async function runScenario(browser,site,offline,scenario) {
  const host=offline?'file':'web';
  const row={host,model:MODEL,preset:scenario.preset,mode:scenario.mode,status:'RUNNING',startedAt:new Date().toISOString(),actualInputs:null,physicalChecks:[],pageErrors:[],externalNetworkRequests:[]};
  report.rows.push(row);
  let ctx=null,page=null,fixtureHash=null;
  try {
    const fixturePath=path.join(OUT,'fixtures',scenario.preset+'.html');
    if(offline) {
      fs.mkdirSync(path.dirname(fixturePath),{recursive:true});
      execFileSync(process.execPath,[path.resolve('apps/singlefile-exporter/export.mjs'),'--model',MODEL,'--preset',scenario.preset,'--out',fixturePath],{stdio:'inherit'});
      fixtureHash=createHash('sha256').update(fs.readFileSync(fixturePath)).digest('hex');
      row.offlineFixture={file:fixturePath,sha256:fixtureHash,bytes:fs.statSync(fixturePath).size};
    }
    const opened=await openScenario(browser,site,offline,scenario,fixturePath);
    ctx=opened.ctx;page=opened.page;
    row.pageErrors=opened.pageErrors;row.externalNetworkRequests=opened.network;
    const initial=await read(page,offline);
    row.actualInputs=initial.rendered;
    recordTrace(row,'stock-preset-loaded',initial,{mode:scenario.mode,t:0,preset:scenario.preset});
    assert.equal(initial.rendered.mode,scenario.mode);
    if(scenario.preset==='interference-anti-phase-misconception')await runAntiPhase(page,offline,row);
    else if(scenario.preset==='standing-wave-node')await runStandingNode(page,offline,row);
    else if(scenario.preset==='causal-wavefront-left')await runCausalLeft(page,offline,row);
    else if(scenario.preset==='interference-causal-two-arrivals')await runCausalInterference(page,offline,row);
    else throw new Error('Unscoped W01 preset reached the runner: '+scenario.preset);
    if(row.pageErrors.length||row.externalNetworkRequests.length)throw new Error('unexpected page errors or external HTTP request');
    row.status='PASS_SCOPED';row.completedAt=new Date().toISOString();
  } catch(error) {
    row.status='HOLD';
    row.failure={phase:row.phase||'scenario',message:String(error?.message||error),stack:String(error?.stack||error),actualInputs:row.actualInputs,physicalChecks:row.physicalChecks,trace:row.trace||[],offlineFixture:row.offlineFixture||null,pageErrors:row.pageErrors,externalNetworkRequests:row.externalNetworkRequests};
    report.errors.push({host,preset:scenario.preset,error:row.failure});
  } finally {
    if(ctx)await ctx.close();
  }
}
async function main() {
  fs.mkdirSync(path.join(OUT,'images'),{recursive:true});
  const browser=await launchBrowser();let site=null;
  try {
    if(runMode==='web'||runMode==='both')site=await startDistServer();
    for(const scenario of activeScenarios) {
      if(runMode==='web'||runMode==='both')await runScenario(browser,site,false,scenario);
      if(runMode==='offline'||runMode==='both')await runScenario(browser,null,true,scenario);
    }
    report.status=report.rows.length===activeScenarios.length*(runMode==='both'?2:1)&&report.rows.every(r=>r.status==='PASS_SCOPED')?'PASS_SCOPED':'HOLD';
    report.finishedAt=new Date().toISOString();
    console.log(JSON.stringify({status:report.status,rows:report.rows.map(r=>({host:r.host,preset:r.preset,status:r.status})),errors:report.errors},null,2));
  } finally {
    report.finishedAt ||= new Date().toISOString();
    fs.writeFileSync(path.join(OUT,'report.json'),JSON.stringify(report,null,2)+'\n');
    await browser.close();
    if(site)await new Promise((resolve,reject)=>site.server.close(error=>error?reject(error):resolve()));
  }
  if(report.status!=='PASS_SCOPED')process.exitCode=1;
}
main().catch(error=>{report.status='HOLD';report.failureMessage=String(error?.stack||error);console.error(error);process.exitCode=1;});
