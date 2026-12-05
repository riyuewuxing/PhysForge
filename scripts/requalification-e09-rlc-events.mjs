import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from './visual-audit.mjs';

const model='em-lc-rlc-oscillation',out='artifacts/requalification-e09-rlc-events',dist='apps/web/dist';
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
const T=2*Math.PI*Math.sqrt(.025);
const cases=[
 // id, L, C, R, q(0), Um, omega, paused checkpoints
 ['lc-free-energy-exchange',.25,.1,0,.5,0,6.325,[.25*T,.50*T,2.02*T]],
 ['rlc-damped-decay',.25,.1,.8,.5,0,6.325,[.4,1.2,2.5]],
 ['rlc-critical-decay',.25,.25,2,.5,0,6.325,[.4,1.2,2.5]],
 ['rlc-overdamped-decay',.25,.25,3,.5,0,6.325,[.4,1.2,2.5]],
 ['rlc-series-resonance-peak',.25,.1,2,0,10,2*Math.PI/T,[.25*T,2.0*T,5.1*T]],
 ['rlc-detuned-driven',.25,.1,.8,0,10,4,[.45,2.0,6.4]],
 ['lc-lossless-resonance',.25,.1,0,0,10,2*Math.PI/T,[.52*T,1.52*T,3.1*T]],
 ['lc-lossless-detuned',.25,.1,0,0,10,4,[.4,1.7,5.0]],
 ['lc-zero-excitation',.25,.1,0,0,0,2*Math.PI/T,[.9,2.5]]
];
const near=(a,b,e=5e-6)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=e*Math.max(1,Math.abs(b)),JSON.stringify({a,b,e}));
const truth=(L,C,R,q0,Um,w)=>{
 const beta=R/(2*L),w0=1/Math.sqrt(L*C),k=w0*w0-beta*beta;
 const D=1/C-L*w*w,S=R*w,den=D*D+S*S;
 if(Math.hypot(D,S)<1e-10 && Um) return t=>{const a=Um/(2*L*w);return [a*t*Math.sin(w*t),a*(Math.sin(w*t)+w*t*Math.cos(w*t))];};
 const A=Um?Um*D/den:0,B=Um?Um*S/den:0,X=q0-A,Y=beta*X-w*B;
 return t=>{
  const d=Math.sqrt(Math.abs(k)),e=Math.exp(-beta*t);
  const [f,g]=Math.abs(k)<1e-12?[X+Y*t,Y]:k>0
    ?[X*Math.cos(d*t)+Y*Math.sin(d*t)/d,-X*d*Math.sin(d*t)+Y*Math.cos(d*t)]
    :[X*Math.cosh(d*t)+Y*Math.sinh(d*t)/d,X*d*Math.sinh(d*t)+Y*Math.cosh(d*t)];
  return [e*f+A*Math.cos(w*t)+B*Math.sin(w*t),e*(g-beta*f)+w*(-A*Math.sin(w*t)+B*Math.cos(w*t))];
 };
};
const rootBrackets=(trace,key)=>trace.slice(1).flatMap((b,i)=>{
 const a=trace[i];return a[key]*b[key]<0?[[a.t,b.t,a[key],b[key]]]:[];
});
const result={},photos={},errors=[],outside=[];
let browser;
try {
 browser=await launchBrowser();
 const page=await browser.newPage({viewport:{width:1440,height:900},locale:'zh-CN',serviceWorkers:'block'});
 page.on('pageerror',e=>errors.push(e.message));
 page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))outside.push(r.url());});
 await page.goto(origin+'/PhysForge/?model='+model);
 await page.waitForFunction(()=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId==='em-lc-rlc-oscillation');
 const play=page.locator('[data-testid="topbar"] [data-testid="btn-play-pause"]');
 const expand=page.getByTestId('btn-expand-oscilloscope');if(await expand.isVisible())await expand.click();
 for(const [id,L,C,R,q0,Um,w,times] of cases){
  const pred=truth(L,C,R,q0,Um,w);
  await selectPreset(page,id,true);
  await page.waitForFunction(([L,C,R,q0,Um,w])=>{const s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.lcRendered||'null');return s?.t===0&&s.inductanceH===L&&s.capacitanceF===C&&s.resistanceR===R&&s.chargeQ===q0&&s.uDriveV===Um&&Math.abs(s.driveOmega-w)<1e-12;},[L,C,R,q0,Um,w]);
  await page.evaluate(()=>{cancelAnimationFrame(window.pfLcReq);window.pfLcTrace=[];const sample=()=>{
   const s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.lcRendered||'null'),v=window.pfLcTrace;
   if(s&&s.t>=(v.at(-1)?.t??-1)&&s.t!==v.at(-1)?.t)v.push(s);window.pfLcReq=requestAnimationFrame(sample);};
   sample();});
  const points=[];
  for(const t of times){
   await play.click();
   await page.waitForFunction(t=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.lcRendered||'null')?.t>=t,t);
   await play.click();
   await page.waitForFunction(t=>{const s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.lcRendered||'null');return s?.t>=t&&Math.abs(s.t-Number(document.querySelector('[data-testid=lc-readouts]')?.dataset.sampleTime))<1e-9&&Math.abs(s.t-Number(document.querySelector('[data-testid=uplot-container]')?.dataset.lastSampleT))<1e-9;},t);
   const s=JSON.parse(await page.getByTestId('simulation-canvas').getAttribute('data-lc-rendered'));
   const key=id+'-'+(points.length+1)+'.png';photos[key]=digest(await page.screenshot({path:out+'/'+key}));points.push(s);
   if(s.responseKind>=3){
    assert.equal(await page.getByTestId('lc-referenceCurrentPeak').count(),0);
    assert.match(await page.getByTestId('lc-status').innerText(),s.responseKind===3?/无有限周期稳态/:/退化无激发/);
   }
  }
  const trace=await page.evaluate(()=>{cancelAnimationFrame(window.pfLcReq);return window.pfLcTrace;});
  assert.ok(trace.length>times.at(-1)*20,id+' insufficient painted samples');
  const [likeE,integral]=[q0*q0/(2*C),(t,fn)=>{const n=2*Math.ceil(Math.max(20,t*300)),h=t/n;let sum=fn(0)+fn(t);for(let j=1;j<n;j++)sum+=(j%2?4:2)*fn(j*h);return sum*h/3;}];
  let maxQ=0,maxI=0;
  for(const [index,s] of trace.entries()){
   const [q,i]=pred(s.t);near(s.chargeQ,q);near(s.currentI,i);
   maxQ=Math.max(maxQ,Math.abs(s.chargeQ-q));maxI=Math.max(maxI,Math.abs(s.currentI-i));
   near(s.energyElectricJ,q*q/(2*C));near(s.energyMagneticJ,L*i*i/2);
   near(s.energyElectricJ+s.energyMagneticJ+s.jouleHeatJ,likeE+s.sourceWorkJ);
   if(index&&R)assert.ok(s.jouleHeatJ>=trace[index-1].jouleHeatJ-1e-8);
  }
  for(const s of points){
   near(s.jouleHeatJ,integral(s.t,t=>R*pred(t)[1]**2));
   near(s.sourceWorkJ,integral(s.t,t=>Um*Math.cos(w*t)*pred(t)[1]));
  }
  const chargeCrossings=rootBrackets(trace,'chargeQ');
  if(id==='lc-free-energy-exchange'){
   assert.equal(chargeCrossings.length,4);for(const [ix,[lo,hi]] of chargeCrossings.entries()){
    const want=T*(.25+.5*ix);assert.ok(lo<=want&&hi>=want,JSON.stringify({id,want,lo,hi}));
   }
   near(points.at(-1).measuredPeriod,T,1e-5);
  }
  if(id==='rlc-damped-decay')assert.ok(chargeCrossings.length>=4);
  if(R>=2&&Um===0){
   assert.equal(chargeCrossings.length,0);assert.ok(trace.slice(1).every(s=>s.chargeQ>0&&s.currentI<0&&!('measuredPeriod'in s)));
  }
  if(id==='rlc-series-resonance-peak'||id==='rlc-detuned-driven'){
   const tau=2*Math.PI/w,late=trace.filter(s=>s.t>=points.at(-1).t-tau);
   const amp=Um/Math.hypot(R,w*L-1/(w*C));near(points.at(-1).referenceCurrentPeak,amp);
   near(Math.max(...late.map(s=>Math.abs(s.currentI))),amp,.035);
  }
  if(id==='lc-lossless-resonance'){
   const peaks=[0,1,2].map(n=>Math.max(...trace.filter(s=>s.t>=n*T&&s.t<(n+1)*T).map(s=>Math.abs(s.currentI))));
   assert.ok(peaks[0]<peaks[1]&&peaks[1]<peaks[2]);
  }
  if(id==='lc-lossless-detuned')assert.ok(trace.some(s=>s.sourceWorkJ<trace[Math.max(0,trace.indexOf(s)-1)].sourceWorkJ-1e-3));
  if(id==='lc-zero-excitation')assert.ok(trace.every(s=>s.chargeQ===0&&s.currentI===0&&s.sourceWorkJ===0));
  result[id]={points,trace,chargeCrossings,maxQ,maxI};console.log(id,trace.length,chargeCrossings.length);
 }
 assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);
 fs.writeFileSync(out+'/report.json',JSON.stringify({source,build,result,photos,errors,outside},null,2)+'\n');
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
