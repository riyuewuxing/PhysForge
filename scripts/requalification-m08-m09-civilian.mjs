import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from './visual-audit.mjs';

const model='mech-spring-separation',out='artifacts/requalification-m08-m09-civilian',dist='apps/web/dist';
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
 ['mech-spring-separation','spring-zero-tangent','spring',[.39,.97,1.48,2.18],{comp:.98,F:0}],
 ['mech-spring-separation','spring-initial-release','spring',[.12,.46,.81,1.17],{comp:.4,F:30}],
 ['mech-collision-recoil','boat-person-recoil','collision',[.21,.95,1.34,2.61,3.03],{speed:2}],
 ['mech-collision-recoil','boat-zero-speed','collision',[.4,1.3,2.95],{speed:0}]
];
const photos={},results={},errors=[],outside=[];
const near=(a,b,e=2e-7)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=e*Math.max(1,Math.abs(b)),JSON.stringify({a,b,e}));
let browser;
try{
 browser=await launchBrowser();
 const page=await browser.newPage({viewport:{width:1440,height:900},locale:'zh-CN',serviceWorkers:'block'});
 page.on('pageerror',e=>errors.push(e.message));
 page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))outside.push(r.url());});
 const play=page.locator('[data-testid=topbar] [data-testid=btn-play-pause]'),canvas=page.getByTestId('simulation-canvas');
 const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
 let current=null;
 for(const [id,preset,key,times,m] of cases){
  if(current!==id){await page.goto(origin+'/PhysForge/?model='+id);await page.waitForFunction(id=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===id,id);current=id;}
  await selectPreset(page,preset,true);await settle();
  const expand=page.getByTestId('btn-expand-oscilloscope');if(await expand.isVisible())await expand.click();
  await page.waitForFunction(([k,expected])=>{const s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset[k+'Rendered']||'null');return s?.t===0&&document.querySelector('[data-testid=preset-select]')?.value===expected;},[key,preset]);
  const read=async()=>JSON.parse(await canvas.getAttribute('data-'+key+'-rendered'));
  const shot=async tail=>{const n=preset+'-'+tail+'.png';photos[n]=digest(await page.screenshot({path:out+'/'+n}));};
  await page.evaluate(k=>{cancelAnimationFrame(window.pfrCivilTick);window.pfrCivilTrace=[];const fn=()=>{const v=window.pfrCivilTrace,s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset[k+'Rendered']||'null');if(s&&s.t>(v.at(-1)?.t??-1))v.push(s);window.pfrCivilTick=requestAnimationFrame(fn);};fn();},key);
  const points=[];
  for(const t of times){
   await play.click();
   await page.waitForFunction(([t,k])=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset[k+'Rendered']||'null')?.t>=t,[t,key]);
   await play.click();
   await page.waitForFunction(([t,k])=>{const s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset[k+'Rendered']||'null');return s?.t>=t&&Math.abs(s.t-Number(document.querySelector('[data-testid='+k+'-readouts]')?.dataset.sampleTime))<1e-9&&Math.abs(s.t-Number(document.querySelector('[data-testid=uplot-container]')?.dataset.lastSampleT))<1e-9;},[t,key]);
   points.push(await read());await shot(String(points.length));
  }
  const trace=await page.evaluate(()=>{cancelAnimationFrame(window.pfrCivilTick);return window.pfrCivilTrace;});assert.ok(trace.length>=20*times.at(-1));
  const brackets=[];
  if(key==='spring'){
   const gSin=4.9,eq=-gSin/30,w=Math.sqrt(10);
   for(const [i,s] of trace.entries()){
    assert.equal(s.terminal,0);near(s.energyResidual,0);near(s.externalWork,m.F*(s.s2+m.comp));
    if(m.F===0){
     const x=-.49*(1+Math.cos(w*s.t)),v=.49*w*Math.sin(w*s.t);
     near(s.s1,x);near(s.s2,x);near(s.v1,v);near(s.v2,v);
     near(s.normalForceN,-20*x);assert.equal(s.separated,0);assert.equal(s.gap,0);
     if(i&&trace[i-1].v1>0&&s.v1<=0)brackets.push([trace[i-1].t,Math.PI/w,s.t]);
    }else{
     const a=m.F/2-gSin,tt=s.t,amp=-m.comp-eq;
     const x=eq+amp*Math.cos(Math.sqrt(30)*tt),v=-amp*Math.sqrt(30)*Math.sin(Math.sqrt(30)*tt);
     near(s.s1,x);near(s.v1,v);near(s.s2,-m.comp+.5*a*tt*tt);near(s.v2,a*tt);
     near(s.separationTime,0);near(s.separationV,0);near(s.normalForceN,0);assert.equal(s.separated,1);assert.ok(s.gap>=0);
    }
   }
   if(m.F===0){assert.equal(brackets.length,1);assert.ok(brackets[0][0]<brackets[0][1]&&brackets[0][2]>brackets[0][1]);const closest=trace.reduce((a,b)=>Math.abs(b.t-Math.PI/w)<Math.abs(a.t-Math.PI/w)?b:a);near(closest.normalForceN,9.8*(1-Math.cos(w*(closest.t-Math.PI/w))));}
  }else{
   const T=m.speed?5.4/m.speed:null;
   for(const [i,s] of trace.entries()){
    assert.equal(s.mode,'boat-recoil');near(s.px,0);near(s.xCm,trace[0].xCm);
    const u=T?Math.min(1,s.t/T):0,phase=T&&s.t>=T?2:0;
    const prog=u-Math.sin(2*Math.PI*u)/(2*Math.PI),dr=2.7*(prog-.5);
    near(s.relativePosition,dr);near(s.walkProgress,prog);
    near(s.relativeSpeed,m.speed*Math.sin(Math.PI*u)**2);assert.equal(s.phase,phase);
    if(!T){assert.ok(!('walkDuration'in s));near(s.ek,0);}
    else near(s.walkDuration,T);
    if(i&&trace[i-1].phase!==phase)brackets.push([trace[i-1].t,T,s.t]);
   }
   assert.equal(brackets.length,T?1:0);
   if(T){assert.ok(brackets[0][0]<=T&&brackets[0][2]>=T);assert.ok(Math.max(...trace.map(s=>s.relativeSpeed))>1.99);}
  }
  await page.getByTestId('btn-fullscreen-speech').click();await settle();assert.deepEqual(await read(),points.at(-1));await shot('full');
  await page.getByTestId('btn-exit-fullscreen-speech').click();await settle();
  results[preset]={points,trace,brackets};console.log(preset,trace.length,JSON.stringify(brackets));
 }
 assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);
 fs.writeFileSync(out+'/report.json',JSON.stringify({source,build,results,photos,errors,outside},null,2)+'\n');
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
