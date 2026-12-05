import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from './visual-audit.mjs';

const model='em-ac-generator-rms',out='artifacts/requalification-e07-cycles',dist='apps/web/dist';
const digest=b=>createHash('sha256').update(b).digest('hex');
const git=args=>execFileSync('git',args,{encoding:'utf8'}).trim();
const source=git(['rev-parse','HEAD']),build=JSON.parse(fs.readFileSync(dist+'/t02-build-provenance.json','utf8'));
const walk=p=>fs.readdirSync(p,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
  const f=path.join(p,e.name);return e.isDirectory()?walk(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),digest(fs.readFileSync(f))]];
});
assert.equal(build.distSha256,digest(JSON.stringify(walk(dist))));
assert.equal(build.indexSha256,digest(fs.readFileSync(dist+'/index.html')));
assert.equal(git(['merge-base',build.source,source]),build.source);
assert.ok(git(['diff','--name-only',build.source,source]).split('\n').filter(Boolean).every(s=>/^(scripts\/|docs\/|\.github\/workflows\/)/.test(s)));
if(process.env.PHYSFORGE_PRODUCT_SHA)assert.equal(build.source,process.env.PHYSFORGE_PRODUCT_SHA);
fs.mkdirSync(out,{recursive:true});
const {server,origin}=await startDistServer();
const close=(actual,want,tol)=>assert.ok(Number.isFinite(actual)&&Math.abs(actual-want)<=tol,JSON.stringify({actual,want,tol}));
// Closed-form voltage and integral of resistive power, independently compared
// to actual Canvas samples. The synthetic waveforms are not coil output.
const volts=4*Math.PI,f=2,R=10,T=1/f,w=2*Math.PI*f;
const specs=[
 ['sine-ac-neutral-plane','sine'],['half-wave-rectifier-rms','half-wave'],
 ['full-wave-rectifier-rms','full-wave'],['duty-square-wave-rms','duty-square'],
 ['sawtooth-wave-rms','sawtooth'],['dc-ac-superposition','dc-plus-sine']
];
function expected(s,mode){
 const {t}=s,n=Math.floor(f*t),p=f*t-n,v=volts*Math.sin(w*t),sinInt=t/2-Math.sin(2*w*t)/(4*w);
 let u,rms,q;
 switch(mode){
  case 'sine':case 'full-wave':u=mode==='sine'?v:Math.abs(v);rms=volts/Math.SQRT2;q=volts**2*sinInt/R;break;
  case 'half-wave':{
   const a=Math.min(p,.5);u=Math.max(0,v);rms=volts/2;q=volts**2/(R*f)*(n/4+a/2-Math.sin(4*Math.PI*a)/(8*Math.PI));break;
  }
  case 'duty-square':u=p<.25?volts:0;rms=volts/2;q=volts**2/(R*f)*(n*.25+Math.min(p,.25));break;
  case 'sawtooth':u=volts*(2*p-1);rms=volts/Math.sqrt(3);q=volts**2/(R*f)*(n/3+4*p**3/3-2*p**2+p);break;
  case 'dc-plus-sine':u=10+v;rms=Math.hypot(10,volts/Math.SQRT2);q=(100*t+20*volts*(1-Math.cos(w*t))/w+volts**2*sinInt)/R;break;
  default:throw Error(mode);
 }
 const flux=.1*Math.cos(w*t);
 for(const [k,a] of Object.entries({referencePhase:p,uInstV:u,uRmsV:rms,currentA:u/R,pInstW:u*u/R,pAvgW:rms*rms/R,jouleHeatJ:q,
  sourceEmfV:v,fluxWb:flux,fluxLinkageWbTurn:10*flux,freqHz:f,loadR:R}))close(s[k],a,1e-6);
}
const rows={},photos={},pageErrors=[],external=[];
let browser;
try{
 browser=await launchBrowser();
 const page=await browser.newPage({viewport:{width:1440,height:900},locale:'zh-CN',serviceWorkers:'block'});
 page.on('pageerror',e=>pageErrors.push(e.message));
 page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))external.push(r.url());});
 await page.goto(origin+'/PhysForge/?model='+model);
 await page.waitForFunction(()=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId==='em-ac-generator-rms'&&document.querySelector('[data-testid=preset-select] option[value=sawtooth-wave-rms]'));
 const canvas=page.getByTestId('simulation-canvas'),play=page.locator('[data-testid="btn-play-pause"]:visible');
 const state=()=>canvas.evaluate(c=>JSON.parse(c.dataset.generatorRendered||'null'));
 const shot=async n=>{const f=n+'.png';photos[f]=digest(await page.screenshot({path:out+'/'+f}));};
 async function ready(id,mode){
  await selectPreset(page,id,true);
  await page.waitForFunction(mode=>{const s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.generatorRendered||'null');return s?.waveform===mode&&s.t===0;},mode);
 }
 async function synced(){
  await page.waitForFunction(()=>{
   const s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.generatorRendered||'null');
   const r=Number(document.querySelector('[data-testid=generator-readouts]')?.dataset.sampleTime);
   const p=Number(document.querySelector('[data-testid=uplot-container]')?.dataset.lastSampleT);
   return s&&Math.abs(s.t-r)<1e-10&&Math.abs(s.t-p)<1e-10;
  });
  const s=await state(), labels={};
  for(const k of ['uInstV','uRmsV','currentA','pInstW','pAvgW','jouleHeatJ']){
   labels[k]=(await page.getByTestId('generator-'+k).textContent()).trim();
   close(Number(labels[k].split(' ')[0]),s[k],.000501);
  }
  return {state:s,labels};
 }
 async function runUntil(t,collect){
  assert.equal(await play.getAttribute('aria-label'),'运行');
  await play.click();
  return page.evaluate(async({t,collect})=>{
   const q=[],start=performance.now();
   for(let prev=-1;;){
    const x=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.generatorRendered||'null');
    if(x&&x.t!==prev&&collect){q.push(x);prev=x.t;}
    if(x?.t>=t){
     const p=[...document.querySelectorAll('[data-testid=btn-play-pause][aria-label=暂停]')].find(b=>b.getBoundingClientRect().width);
     if(p){p.click();return q;}
    }
    if(performance.now()-start>12000)throw Error('cycle render or pause timed out');
    await new Promise(requestAnimationFrame);
   }
  },{t,collect});
 }
 for(const [id,mode] of specs){
  await ready(id,mode);
  const expand=page.getByTestId('btn-expand-oscilloscope');
  if(await expand.isVisible())await expand.click();
  await page.waitForFunction(()=>document.querySelector('[data-testid=scope-channel-a]')?.dataset.channelKey==='uInstV'&&document.querySelector('[data-testid=scope-channel-b]')?.dataset.channelKey==='uRmsV');
  const initial=await state(),newSamples=await runUntil(2*T+.055,true);
  const samples=[initial,...newSamples.filter(x=>x.t>initial.t)];
  const gaps=samples.slice(1).map((s,i)=>s.t-samples[i].t);
  assert.ok(samples.length>=22&&Math.min(...gaps)>0&&Math.max(...gaps)<.07);
  for(const s of samples)expected(s,mode);
  const brackets=[];
  if(mode==='duty-square'||mode==='sawtooth'){
   const events=mode==='duty-square'?[[.125,'fall'],[.5,'rise'],[.625,'fall'],[1,'rise']]:[[.5,'fall'],[1,'fall']];
   for(const [target,direction] of events){
    const left=samples.findLast(x=>x.t<target),right=samples.find(x=>x.t>=target);
    assert.ok(left&&right&&right.t-left.t<.07);
    assert.ok((direction==='fall'?-1:1)*(right.uInstV-left.uInstV)>volts*.7);
    assert.ok(right.jouleHeatJ>=left.jouleHeatJ-1e-8);
    brackets.push({target,direction,left,right});
   }
  }
  const studio=await synced();await shot(id+'-studio-cycle');
  await page.getByTestId('btn-fullscreen-speech').click();
  await page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
  const fullscreen=await state();assert.deepEqual(fullscreen,studio.state);await shot(id+'-fullscreen-cycle');
  await page.getByTestId('btn-exit-fullscreen-speech').click();
  rows[id]={mode,samples,largestGap:Math.max(...gaps),brackets,studio,fullscreen};
  if(mode==='duty-square'||mode==='sawtooth'){
   const t=mode==='duty-square'?.125:.5;
   await ready(id,mode);
   rows[id].photoBracket=[];
   for(const [phase,target] of [['before',t-.062],['after',t+.012]]){
    await runUntil(target,false);
    const s=await synced();expected(s.state,mode);
    assert.ok(phase==='before'?s.state.t<t:s.state.t>=t);
    rows[id].photoBracket.push({phase,...s});await shot(id+'-switch-'+phase);
   }
  }
 }
 assert.deepEqual(pageErrors,[]);assert.deepEqual(external,[]);
}finally{
 fs.writeFileSync(out+'/report.json',JSON.stringify({source,build,browser:browser?.version(),rows,photos,pageErrors,external},null,2));
 await browser?.close();await new Promise(resolve=>server.close(resolve));
}
