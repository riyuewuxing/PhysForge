import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from './visual-audit.mjs';

const model='mech-shm-resonance',out='artifacts/requalification-m11-pendulum-phases',dist='apps/web/dist';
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
const cases=[
 ['small-angle-pendulum-reference','pendulum-compare',[.53,1.57,2.62,4.04],{L:1,g:9.8,q:2,d:0,A:0,w:3.13}],
 ['large-angle-nonisochronous','pendulum-compare',[.62,1.84,3.01,4.83],{L:1.2,g:9.8,q:60,d:0,A:0,w:2.86}],
 ['damped-phase-spiral','damped-free',[.65,1.83,3.1,5.25],{L:1,g:9.8,q:45,d:.25,A:0,w:3}],
 ['forced-resonance-peak','forced-resonance',[.55,1.61,3.33,5.3],{L:1,g:9.8,q:2,d:.45,A:.8,w:3.065}],
 ['zero-angle-equilibrium','pendulum-compare',[.5,1.1,2.4],{L:1,g:9.8,q:0,d:0,A:0,w:3}],
 ['undamped-resonance','forced-resonance',[.53,1.7,3.26,5.3],{L:1,g:9,q:0,d:0,A:.8,w:3}]
];
const photos={},results={},errors=[],outside=[];
const near=(a,b,e=2e-6)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=e*Math.max(1,Math.abs(b)),JSON.stringify({a,b,e}));
const period=(angle,w)=>{
 const n=4096,h=Math.PI/(2*n),k=Math.sin(angle/2);
 let s=0;
 for(let i=0;i<=n;i++)s+=(i===0||i===n?1:i%2?4:2)/Math.sqrt(1-(k*Math.sin(i*h))**2);
 return 4/w*s*h/3;
};
let browser;
try{
 browser=await launchBrowser();
 const page=await browser.newPage({viewport:{width:1440,height:900},locale:'zh-CN',serviceWorkers:'block'});
 page.on('pageerror',e=>errors.push(e.message));
 page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))outside.push(r.url());});
 await page.goto(origin+'/PhysForge/?model='+model);
 await page.waitForFunction(()=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId==='mech-shm-resonance');
 const play=page.locator('[data-testid=topbar] [data-testid=btn-play-pause]'),canvas=page.getByTestId('simulation-canvas');
 const expandable=page.getByTestId('btn-expand-oscilloscope');if(await expandable.isVisible())await expandable.click();
 const read=async()=>JSON.parse(await canvas.getAttribute('data-shm-rendered'));
 const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
 for(const [id,mode,times,m] of cases){
  await selectPreset(page,id,true);
  await page.waitForFunction(([id,mode])=>{const s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.shmRendered||'null');return s?.t===0&&s.mode===mode&&document.querySelector('[data-testid=preset-select]')?.value===id;},[id,mode]);
  await page.evaluate(()=>{cancelAnimationFrame(window.pfrM11Tick);window.pfrM11Trace=[];const fn=()=>{const v=window.pfrM11Trace,s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.shmRendered||'null');if(s&&s.t>(v.at(-1)?.t??-1))v.push(s);window.pfrM11Tick=requestAnimationFrame(fn);};fn();});
  const points=[],shot=async tail=>{const n=id+'-'+tail+'.png';photos[n]=digest(await page.screenshot({path:out+'/'+n}));};
  for(const t of times){
   await play.click();await page.waitForFunction(t=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.shmRendered||'null')?.t>=t,t);
   await play.click();
   await page.waitForFunction(t=>{const s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.shmRendered||'null');return s?.t>=t&&Math.abs(s.t-Number(document.querySelector('[data-testid=shm-readouts]')?.dataset.sampleTime))<1e-9&&Math.abs(s.t-Number(document.querySelector('[data-testid=uplot-container]')?.dataset.lastSampleT))<1e-9;},t);
   points.push(await read());await shot(String(points.length));
  }
  const trace=await page.evaluate(()=>{cancelAnimationFrame(window.pfrM11Tick);return window.pfrM11Trace;});
  assert.ok(trace.length>=20*times.at(-1));
  const q0=m.q*Math.PI/180,w0=Math.sqrt(m.g/m.L),T0=2*Math.PI/w0;
  let q=q0,v=0,Q=0,W=0,now=0;const I=m.L*m.L,E0=m.L*m.g*(1-Math.cos(q0));
  const a=(t,q,v)=>m.A*Math.cos(m.w*t)-w0*w0*Math.sin(q)-2*m.d*v;
  const events=[];
  for(const [i,s] of trace.entries()){
   const n=Math.max(1,Math.ceil((s.t-now)/.0001)),h=(s.t-now)/n;
   for(let j=0;j<n;j++){
    const t=now+(j+.5)*h,qmid=q+.5*h*v,vmid=v+.5*h*a(t-.5*h,q,v);
    q+=h*vmid;v+=h*a(t,qmid,vmid);Q+=h*2*m.d*I*vmid*vmid;W+=h*I*m.A*Math.cos(m.w*t)*vmid;
   }
   now=s.t;
   near(s.thetaRad,q);near(s.omega,v);near(s.heatLostJ,Q);near(s.driveWorkJ,W);
   near(s.tensionN,m.g*Math.cos(s.thetaRad)+m.L*s.omega*s.omega);
   near(s.mechanicalEnergy+s.heatLostJ-s.driveWorkJ,E0,5e-7);
   if(i&&trace[i-1].thetaRad<0&&s.thetaRad>=0&&s.omega>0)events.push([trace[i-1].t,s.t]);
  }
  const last=points.at(-1);
  let expected=null;
  if(mode==='pendulum-compare'){
   if(m.q){
    expected=period(q0,w0);assert.equal(events.length,2);
    for(const [i,[lo,hi]] of events.entries()){const want=(i+.75)*expected;assert.ok(lo<=want+1e-8&&hi>=want-1e-8);}
    near(last.measuredPeriod,expected,1e-7);
    if(m.q===60)assert.ok(expected/T0>1.06);
   }else assert.ok(trace.every(s=>s.thetaRad===0&&s.omega===0&&s.measuredPeriod===0&&s.mechanicalEnergy===0));
  }
  if(mode==='forced-resonance'){
   if(m.d===0){assert.ok(!('linearResponseAmplitude'in last));assert.equal(last.linearResponseDefined,0);assert.equal(last.heatLostJ,0);}
   else{
    near(last.linearResponseAmplitude,m.A/Math.hypot(w0*w0-m.w*m.w,2*m.d*m.w));
    assert.ok(trace.some(s=>s.drivePowerW<0)&&trace.some(s=>s.drivePowerW>0));
   }
  }
  if(mode==='damped-free')assert.ok(last.mechanicalEnergy<E0*.2&&last.heatLostJ>0&&last.driveWorkJ===0);
  await page.getByTestId('btn-fullscreen-speech').click();await settle();assert.deepEqual(await read(),last);await shot('full');
  await page.getByTestId('btn-exit-fullscreen-speech').click();await settle();
  results[id]={trace,points,events,theoreticalPeriod:expected,smallAnglePeriod:T0};console.log(id,trace.length,JSON.stringify(events),expected);
 }
 assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);
 fs.writeFileSync(out+'/report.json',JSON.stringify({source,build,results,photos,errors,outside,browser:browser.version()},null,2)+'\n');
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
