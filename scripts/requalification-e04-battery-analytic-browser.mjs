import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const model='em-induction-double-rod';
const preset=process.env.PHYSFORGE_E04_PRESET??'single-rod-battery-drive';
assert.equal(preset,'single-rod-battery-drive','This closure scope is only the single-rod battery-drive preset');
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const dist='apps/web/dist';
const digest=b=>createHash('sha256').update(b).digest('hex');
const walk=p=>fs.readdirSync(p,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
  const f=p+'/'+e.name;
  return e.isDirectory()?walk(f):e.name==='t02-build-provenance.json'?[]:[[f.slice(dist.length+1),digest(fs.readFileSync(f))]];
});
const build=JSON.parse(fs.readFileSync(dist+'/t02-build-provenance.json','utf8'));
assert.equal(build.distSha256,digest(JSON.stringify(walk(dist))));
assert.equal(build.indexSha256,digest(fs.readFileSync(dist+'/index.html')));
assert.equal(build.source,source,'The browser must use a build from this exact source SHA');
assert.equal(build.source,process.env.PHYSFORGE_PRODUCT_SHA,'Product SHA must be pinned to the workflow commit');

const out='artifacts/requalification-e04-analytic/'+preset;
fs.mkdirSync(out,{recursive:true});
const params={mass:4.5,resistance:2,rodResistance1:0,magneticB:1.5,railWidth:1,batteryEmf:6,v0:0};
const report={source,build,browser:null,model,preset,scope:'exact-build browser dynamics against an independent battery-driven induction solution; this preset only, not strict model sign-off',status:'NOT_RUN',analyticParameters:params,samples:[],maxError:{v1:0,current:0},continuity:null,energyReadouts:null,controlInteractions:[],errors:[],external:[]};
const expected=(t,overrides={})=>{
  const p={...params,...overrides};
  const BL=p.magneticB*p.railWidth;
  const resistance=p.resistance+p.rodResistance1;
  const lambda=BL*BL/(p.mass*resistance);
  const decay=Math.exp(-lambda*t);
  const initialCurrent=(p.batteryEmf-BL*p.v0)/resistance;
  const vInfinity=p.batteryEmf/BL;
  return {v1:vInfinity+(p.v0-vInfinity)*decay,current:initialCurrent*decay,sourceWork:p.batteryEmf*initialCurrent/lambda*(1-decay),lambda};
};
const independentEnergyExpected=(state,p={...params})=>{
  const BL=p.magneticB*p.railWidth;
  const resistance=p.resistance+p.rodResistance1;
  const lambda=BL*BL/(p.mass*resistance);
  const initialCurrent=(p.batteryEmf-BL*p.v0)/resistance;
  return {
    kinetic:0.5*p.mass*state.v1*state.v1,
    joule:resistance*initialCurrent*initialCurrent/(2*lambda)*(1-Math.exp(-2*lambda*state.t)),
    sourceWork:expected(state.t,p).sourceWork
  };
};
const assertClose=(actual,wanted,tolerance,label)=>{
  const error=Math.abs(actual-wanted);
  assert.ok(Number.isFinite(actual)&&error<=tolerance,label+' actual='+actual+' expected='+wanted+' error='+error+' tolerance='+tolerance);
  return error;
};
let browser,server;
try{
  const started=await startDistServer();server=started.server;const origin=started.origin;
  browser=await launchBrowser();report.browser=browser.version();
  const page=await browser.newPage({viewport:{width:1280,height:720},locale:'zh-CN',serviceWorkers:'block'});
  page.setDefaultTimeout(18000);
  page.on('pageerror',e=>report.errors.push(e.message));
  page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))report.external.push(r.url());});
  await page.goto(origin+'/PhysForge/?model='+model);
  const canvas=page.getByTestId('simulation-canvas');
  await page.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m&&document.querySelector('[data-testid=preset-select]'),model,{timeout:15000});
  const selector=page.getByTestId('preset-select');
  await selector.selectOption(preset);
  assert.equal(await selector.inputValue(),preset);
  const read=async()=>JSON.parse(await canvas.getAttribute('data-induction-rendered')||'null');
  await page.waitForFunction(()=>{
    const s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.inductionRendered||'null');
    return s?.rodMode==='single'&&s?.v1===0&&s?.magneticB===1.5&&s?.railWidth===1&&s?.t===0;
  },undefined,{timeout:10000});
  const initial=await read();
  assert.equal(initial.rodMode,'single');
  assert.equal(initial.v1,0);assert.equal(initial.magneticB,1.5);assert.equal(initial.railWidth,1);assert.equal(initial.t,0);
  const initialOracle=expected(0);
  assertClose(initial.current,initialOracle.current,2e-6,'initial battery current');

  await page.evaluate(()=>{
    const c=document.querySelector('[data-testid=simulation-canvas]'),r={samples:[],observer:null};
    const save=()=>{try{const s=JSON.parse(c.dataset.inductionRendered||'null');if(s&&(!r.samples.length||s.t!==r.samples.at(-1).t))r.samples.push(s);}catch{}};
    save();r.observer=new MutationObserver(save);r.observer.observe(c,{attributes:true,attributeFilter:['data-induction-rendered']});window.__pfE04ExactRun=r;
  });
  const play=page.getByTestId('btn-play-pause');
  await play.click();
  await page.waitForFunction(()=>Number(JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.inductionRendered||'null')?.t)>=16,undefined,{timeout:35000});
  assert.equal(await play.getAttribute('aria-label'),'暂停');
  await play.click();
  await page.waitForFunction(()=>document.querySelector('[data-testid=btn-play-pause]')?.getAttribute('aria-label')==='运行',undefined,{timeout:8000});
  const trace=await page.evaluate(()=>{const r=window.__pfE04ExactRun;r.observer.disconnect();delete window.__pfE04ExactRun;return r.samples;});
  const paused=await read();
  assert.ok(trace.length>=300,'Expected sustained rendered-state samples over 16 s; got '+trace.length);
  assert.equal(trace[0].t,0);assert.ok(trace.at(-1).t>=16);
  const gaps=trace.slice(1).map((s,i)=>s.t-trace[i].t);
  for(let i=1;i<trace.length;i++){
    assert.ok(trace[i].t>trace[i-1].t,'non-monotonic sample time at '+i);
    assert.ok(trace[i].x1>trace[i-1].x1,'battery-drive rod must continue moving forward at '+i);
    assert.ok(trace[i].v1>=trace[i-1].v1-1e-9,'battery-drive speed must not jump downward at '+i);
    assert.ok(trace[i].current<=trace[i-1].current+1e-9,'battery-drive current must not jump upward at '+i);
  }
  const maxGapS=Math.max(...gaps),meanGapS=gaps.reduce((a,b)=>a+b,0)/gaps.length;
  assert.ok(maxGapS<=0.1,'Rendered-state trace has unexplained gap > 100 ms: '+maxGapS);
  for(const s of trace){
    const oracle=expected(s.t);
    report.maxError.v1=Math.max(report.maxError.v1,assertClose(s.v1,oracle.v1,2e-4+Math.abs(oracle.v1)*5e-4,'v1 at t='+s.t));
    report.maxError.current=Math.max(report.maxError.current,assertClose(s.current,oracle.current,3e-6+Math.abs(oracle.current)*5e-4,'I at t='+s.t));
    assert.equal(s.rodMode,'single');
    assert.equal(s.magneticB,1.5);assert.equal(s.railWidth,1);
  }
  report.continuity={durationS:trace.at(-1).t-trace[0].t,renderedStateSamples:trace.length,maxInterrenderGapS:maxGapS,meanInterrenderGapS:meanGapS,rodPositionMonotonic:true,speedNondecreasing:true,currentNonincreasing:true,wallClockVideo:'NOT_CAPTURED'};
  await page.waitForTimeout(200);
  assert.deepEqual(await read(),paused,'paused browser state advanced');

  const readNumber=async id=>{
    const text=await page.getByTestId(id).textContent();
    const value=Number.parseFloat(text||'');
    assert.ok(Number.isFinite(value),'missing numeric readout '+id+': '+text);
    return value;
  };
  const oracleEnd=expected(paused.t);
  const measured={kinetic:await readNumber('e04-energy-kineticEnergy'),joule:await readNumber('e04-energy-jouleHeat'),sourceWork:await readNumber('e04-energy-sourceWork')};
  const energyExpected=independentEnergyExpected({...oracleEnd,t:paused.t});
  for(const name of ['kinetic','joule','sourceWork'])assertClose(measured[name],energyExpected[name],0.011,'rendered '+name+' energy readout');
  report.energyReadouts={physicalTimeS:paused.t,measured,independentExpected:energyExpected};

  const parameterState={...params};
  const setNumericParam=async(key,value)=>{
    const input=page.getByTestId('param-slider-'+key);
    assert.equal(await input.count(),1,key+' must be a real applicable E04 control');
    await input.evaluate((el,v)=>{const setter=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;setter.call(el,String(v));el.dispatchEvent(new Event('input',{bubbles:true}));},value);
    await page.waitForFunction(({key,value})=>document.querySelector('[data-testid=param-slider-'+key+']')?.value===String(value),{key,value},{timeout:8000});
    const shown=Number.parseFloat(await page.getByTestId('param-value-'+key).textContent()||'');
    assertClose(shown,value,0.011,'displayed parameter '+key);
    parameterState[key==='resistorR'?'resistance':key]=value;
  };
  const resetAndAwaitInitial=async()=>{
    await page.getByTestId('btn-reset').click();
    const initialState=expected(0,parameterState);
    await page.waitForFunction(({current,v1})=>{
      const s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.inductionRendered||'null');
      return s&&s.t===0&&Math.abs(s.current-current)<1e-6&&Math.abs(s.v1-v1)<1e-9;
    },{current:initialState.current,v1:parameterState.v0},{timeout:8000});
    return read();
  };
  const runParameterizedProbe=async(key,value)=>{
    await setNumericParam(key,value);
    const cfg={...parameterState},start=await resetAndAwaitInitial();
    assert.equal(start.magneticB,cfg.magneticB);assert.equal(start.railWidth,cfg.railWidth);
    await play.click();
    await page.waitForFunction(()=>Number(JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.inductionRendered||'null')?.t)>=0.5,undefined,{timeout:12000});
    await play.click();
    await page.waitForFunction(()=>document.querySelector('[data-testid=btn-play-pause]')?.getAttribute('aria-label')==='运行',undefined,{timeout:8000});
    const state=await read(),oracle=expected(state.t,cfg);
    assertClose(state.v1,oracle.v1,2e-4+Math.abs(oracle.v1)*5e-4,key+' v1 rendered response');
    assertClose(state.current,oracle.current,3e-6+Math.abs(oracle.current)*5e-4,key+' current rendered response');
    const energy=independentEnergyExpected({...oracle,t:state.t},cfg);
    const observed={kinetic:await readNumber('e04-energy-kineticEnergy'),joule:await readNumber('e04-energy-jouleHeat'),sourceWork:await readNumber('e04-energy-sourceWork')};
    for(const name of ['kinetic','joule','sourceWork'])assertClose(observed[name],energy[name],0.011,key+' parameter-synced '+name+' energy');
    report.controlInteractions.push({control:'param-slider-'+key,value,displayedValue:value,initialRendered:{t:start.t,v1:start.v1,current:start.current},sampledRendered:{t:state.t,v1:state.v1,current:state.current},independentExpected:{v1:oracle.v1,current:oracle.current},measuredEnergy:observed,independentEnergy:energy});
    return state;
  };
  await runParameterizedProbe('magneticB',1.7);
  await runParameterizedProbe('resistorR',2.4);
  await runParameterizedProbe('batteryEmf',7);
  await setNumericParam('batteryEmf',6);await setNumericParam('resistorR',2);await setNumericParam('magneticB',1.5);
  const restored=await resetAndAwaitInitial();
  assert.equal(restored.magneticB,1.5);assert.equal(restored.railWidth,1);assert.equal(restored.v1,0);

  const stepButton=page.getByTestId('btn-step');
  assert.equal(await stepButton.isEnabled(),true,'single-step must be available for this battery-drive preset');
  const stepStart=await read();await stepButton.click();
  await page.waitForFunction(()=>Number(JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.inductionRendered||'null')?.t)>0,undefined,{timeout:8000});
  const stepped=await read(),stepOracle=expected(stepped.t,parameterState);
  assertClose(stepped.t-stepStart.t,1/60,1e-9,'single-step duration');
  assertClose(stepped.v1,stepOracle.v1,2e-4,'single-step v1');assertClose(stepped.current,stepOracle.current,3e-6,'single-step current');
  assert.equal(await play.getAttribute('aria-label'),'运行','single-step must leave simulation paused');
  await page.waitForTimeout(180);assert.deepEqual(await read(),stepped,'paused single-step state advanced');
  const afterStepReset=await resetAndAwaitInitial();
  assert.deepEqual(afterStepReset,stepStart,'reset must restore the exact configured initial battery-drive state');
  report.controlInteractions.push({control:'btn-step',durationS:stepped.t-stepStart.t,state:stepped,expected:{v1:stepOracle.v1,current:stepOracle.current},pausedAfterStep:true,resetRestoredInitial:true});

  const speed=page.getByLabel('播放倍速');
  const timedSpeedRun=async(value)=>{
    await speed.selectOption(String(value));assert.equal(await speed.inputValue(),String(value));
    await resetAndAwaitInitial();
    await page.evaluate(()=>{window.__pfE04SpeedStart=performance.now();});
    await play.click();await page.waitForTimeout(700);await play.click();
    await page.waitForFunction(()=>document.querySelector('[data-testid=btn-play-pause]')?.getAttribute('aria-label')==='运行',undefined,{timeout:8000});
    const state=await read(),wallMs=await page.evaluate(()=>performance.now()-window.__pfE04SpeedStart);
    assert.ok(state.t>0.2,'speed '+value+' did not advance actual rendered state');
    return {speed:value,simulationSeconds:state.t,wallMilliseconds:wallMs};
  };
  const speed1=await timedSpeedRun(1),speed2=await timedSpeedRun(2);
  const speedRatio=speed2.simulationSeconds/speed1.simulationSeconds;
  assert.ok(speedRatio>1.35,'2x playback should advance substantially faster than 1x: '+speedRatio);
  await speed.selectOption('1');assert.equal(await speed.inputValue(),'1');
  const afterSpeedReset=await resetAndAwaitInitial();
  report.controlInteractions.push({control:'playback-speed',runs:[speed1,speed2],measuredAdvanceRatio:speedRatio,returnedTo1x:true,resetRestoredInitial:afterSpeedReset.t===0});
  await page.waitForTimeout(200);assert.deepEqual(await read(),afterSpeedReset,'stopped speed-control state advanced');
  assert.deepEqual(report.errors,[]);assert.deepEqual(report.external,[]);
  report.samples=trace;report.sampleCount=trace.length;
  report.status='PASS_EXACT_BUILD_SINGLE_BATTERY_DRIVE_DYNAMICS_AND_ENERGY_NOT_STRICT_MODEL_SIGNOFF';
}catch(error){
  report.status='FAIL';report.errors.push(String(error?.stack??error));throw error;
}finally{
  fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2)+'\n');
  try{await browser?.close();}finally{if(server)await new Promise(resolve=>server.close(resolve));}
}
