import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const model='em-induction-double-rod';
const preset=process.env.PHYSFORGE_E04_PRESET??'single-rod-capacitor';
assert.equal(preset,'single-rod-capacitor','This initial closure scope is only the single-rod capacitor preset');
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
const report={source,build,browser:null,model,preset,scope:'exact-build browser dynamics against an independent RC induction solution; only single-rod-capacitor, not strict model sign-off',status:'NOT_RUN',samples:[],maxError:{v1:0,current:0},energyReadouts:null,parameterInteraction:null,errors:[],external:[]};
let browser,server;
const params={mass:1,capacitance:0.25,resistance:1,magneticB:2,railWidth:1,v0:4};
const expected=(t,B=params.magneticB)=>{
  const BL=B*params.railWidth;
  const lambda=(BL*BL/params.mass+1/params.capacitance)/params.resistance;
  const emf0=BL*params.v0;
  const q=emf0/(params.resistance*lambda)*(1-Math.exp(-lambda*t));
  return {v1:params.v0-BL*q/params.mass,current:emf0/params.resistance*Math.exp(-lambda*t),q,lambda};
};
const assertClose=(actual,wanted,tolerance,label)=>{
  const error=Math.abs(actual-wanted);
  assert.ok(Number.isFinite(actual)&&error<=tolerance,label+' actual='+actual+' expected='+wanted+' error='+error+' tolerance='+tolerance);
  return error;
};
try {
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
  await page.waitForFunction(()=>{const s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.inductionRendered||'null');return s?.rodMode==='single'&&s?.v1===4&&s?.magneticB===2&&s?.railWidth===1&&s?.t===0;},undefined,{timeout:10000});
  const initial=await read();
  assert.equal(initial.rodMode,'single');assert.equal(initial.v1,4);assert.equal(initial.magneticB,2);assert.equal(initial.t,0);
  const initialOracle=expected(0);
  assertClose(initial.current,initialOracle.current,2e-6,'initial current');

  await page.evaluate(()=>{
    const c=document.querySelector('[data-testid=simulation-canvas]'),r={samples:[],observer:null};
    const save=()=>{try{const s=JSON.parse(c.dataset.inductionRendered||'null');if(s&&(!r.samples.length||s.t!==r.samples.at(-1).t))r.samples.push(s);}catch{}};
    save();r.observer=new MutationObserver(save);r.observer.observe(c,{attributes:true,attributeFilter:['data-induction-rendered']});window.__pfE04ExactRun=r;
  });
  const play=page.getByTestId('btn-play-pause');
  await play.click();
  await page.waitForFunction(()=>Number(JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.inductionRendered||'null')?.t)>=2,undefined,{timeout:12000});
  assert.equal(await play.getAttribute('aria-label'),'暂停');
  await play.click();
  await page.waitForFunction(()=>document.querySelector('[data-testid=btn-play-pause]')?.getAttribute('aria-label')==='运行',undefined,{timeout:8000});
  const trace=await page.evaluate(()=>{const r=window.__pfE04ExactRun;r.observer.disconnect();delete window.__pfE04ExactRun;return r.samples;});
  const paused=await read();
  assert.ok(trace.length>=45,'Expected sustained browser samples over the 2 s run, got '+trace.length);
  assert.equal(trace[0].t,0);assert.ok(trace.at(-1).t>=2);
  for(let i=1;i<trace.length;i++)assert.ok(trace[i].t>trace[i-1].t,'non-monotonic sample time at '+i);
  for(const s of trace){
    const oracle=expected(s.t);
    report.maxError.v1=Math.max(report.maxError.v1,assertClose(s.v1,oracle.v1,2e-4+Math.abs(oracle.v1)*5e-4,'v1 at t='+s.t));
    report.maxError.current=Math.max(report.maxError.current,assertClose(s.current,oracle.current,3e-6+Math.abs(oracle.current)*5e-4,'I at t='+s.t));
    assert.equal(s.rodMode,'single');assert.equal(s.magneticB,2);assert.equal(s.railWidth,1);
  }
  await page.waitForTimeout(200);
  assert.deepEqual(await read(),paused,'paused browser state advanced');
  const readNumber=async id=>{
    const text=await page.getByTestId(id).textContent();
    const value=Number.parseFloat(text||'');
    assert.ok(Number.isFinite(value),'missing numeric readout '+id+': '+text);
    return value;
  };
  const oracleEnd=expected(paused.t);
  const kinetic=await readNumber('e04-energy-kineticEnergy');
  const capacitor=await readNumber('e04-energy-capacitorEnergy');
  const joule=await readNumber('e04-energy-jouleHeat');
  const energyExpected={kinetic:0.5*params.mass*oracleEnd.v1*oracleEnd.v1,capacitor:oracleEnd.q*oracleEnd.q/(2*params.capacitance),joule:0.5*params.mass*params.v0*params.v0-0.5*params.mass*oracleEnd.v1*oracleEnd.v1-oracleEnd.q*oracleEnd.q/(2*params.capacitance)};
  assertClose(kinetic,energyExpected.kinetic,0.0011,'rendered kinetic energy');
  assertClose(capacitor,energyExpected.capacitor,0.0011,'rendered capacitor energy');
  assertClose(joule,energyExpected.joule,0.0011,'rendered Joule heat');
  report.energyReadouts={physicalTime:paused.t,measured:{kinetic,capacitor,joule},independentExpected:energyExpected};

  const slider=page.getByTestId('param-slider-magneticB');
  assert.equal(await slider.count(),1,'magneticB must be a real applicable control');
  const setB=async value=>slider.evaluate((el,v)=>{
    const setter=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;
    setter.call(el,String(v));el.dispatchEvent(new Event('input',{bubbles:true}));
  },value);
  await setB(2.2);
  await page.waitForFunction(v=>Math.abs(JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.inductionRendered||'null')?.magneticB-v)<1e-9,2.2,{timeout:8000});
  const changed=await read();
  assert.equal(changed.magneticB,2.2);
  report.parameterInteraction={control:'param-slider-magneticB',before:2,after:changed.magneticB,renderedTimeAfterChange:changed.t,resetBehavior:'recorded, not assumed'};
  await setB(2);
  await page.waitForFunction(()=>Math.abs(JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.inductionRendered||'null')?.magneticB-2)<1e-9,undefined,{timeout:8000});
  const restored=await read();assert.equal(restored.magneticB,2);
  await page.waitForTimeout(200);assert.deepEqual(await read(),restored,'stopped state advanced after parameter restore');
  assert.deepEqual(report.errors,[]);assert.deepEqual(report.external,[]);
  report.samples=trace;
  report.sampleCount=trace.length;
  report.analyticParameters={...params};
  report.status='PASS_EXACT_BUILD_SINGLE_CAPACITOR_DYNAMICS_AND_ENERGY_NOT_STRICT_MODEL_SIGNOFF';
} catch(error) {
  report.status='FAIL';
  report.errors.push(String(error?.stack??error));
  throw error;
} finally {
  fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2)+'\n');
  try { await browser?.close(); } finally { if(server) await new Promise(resolve=>server.close(resolve)); }
}
