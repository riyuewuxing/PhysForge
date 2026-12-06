import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from './visual-audit.mjs';

const model='em-eddy-vortex-field',out='artifacts/requalification-q02-e06-eddy-work',dist='apps/web/dist';
const digest=b=>createHash('sha256').update(b).digest('hex');
const git=args=>execFileSync('git',args,{encoding:'utf8'}).trim();
const source=git(['rev-parse','HEAD']),build=JSON.parse(fs.readFileSync(dist+'/t02-build-provenance.json','utf8'));
const walk=p=>fs.readdirSync(p,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
  const f=path.join(p,e.name);return e.isDirectory()?walk(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),digest(fs.readFileSync(f))]];
});
assert.equal(build.distSha256,digest(JSON.stringify(walk(dist))));
assert.equal(build.indexSha256,digest(fs.readFileSync(dist+'/index.html')));
assert.equal(git(['merge-base',process.env.PHYSFORGE_PRODUCT_SHA,source]),process.env.PHYSFORGE_PRODUCT_SHA);
assert.ok(git(['diff','--name-only',process.env.PHYSFORGE_PRODUCT_SHA,source]).split('\n').filter(Boolean).every(s=>/^(LUNA_RUN_STATE_Q02\.json$|scripts\/|docs\/|\.github\/workflows\/|simulations\/em-(?:wireframe-rotation|eddy-vortex-field)\/q02-final\.test\.ts$|simulations\/em-wireframe-rotation\/plugin\.ts$)/.test(s)));
assert.equal(build.source,source);
fs.mkdirSync(out,{recursive:true});
const {server,origin}=await startDistServer();
const cases=[
 ['betatron-vortex-acceleration','betatron-vortex',[.35,.85,2.25],{R:1.2,rate:1.5,B0:1,q:1.6,r:.9}],
 ['vortex-negative-charge','betatron-vortex',[.35,.85,2.25],{R:1.2,rate:1.5,B0:1,q:-1.6,r:.9}],
 ['vortex-zero-ramp','betatron-vortex',[.7,1.8,3.25],{R:1.8,rate:0,B0:2,q:1,r:.3}],
 ['eddy-solid-vs-slotted-pendulum','eddy-damping-compare',[.35,1.4,3.8],{gamma:[2.4,.06],L:1}],
 ['eddy-zero-damping','eddy-damping-compare',[.35,1.4,3.8],{gamma:[0,0],L:1}]
];
const near=(a,b,e=1e-6)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=e*Math.max(1,Math.abs(b)),JSON.stringify({a,b,e}));
const photos={},results={},errors=[],outside=[];
const rad=Math.PI/180;
const ratio=th=>{const x=Math.max(0,Math.min(1,(Math.abs(th)-.35)/.10));return 1-.95*x*x*(3-2*x);};
const power=(s,m)=>{const c=.5*m.rate*Math.min(1,(m.R/Math.hypot(s.px,s.py))**2);return m.q*c*(s.vx*s.py-s.vy*s.px);};
let browser;
try{
 browser=await launchBrowser();
 const page=await browser.newPage({viewport:{width:1440,height:900},locale:'zh-CN',serviceWorkers:'block'});
 page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))outside.push(r.url());});
 await page.goto(origin+'/PhysForge/?model='+model);
 await page.waitForFunction(()=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId==='em-eddy-vortex-field');
 const play=page.locator('[data-testid=topbar] [data-testid=btn-play-pause]'),canvas=page.getByTestId('simulation-canvas');
 const ex=page.getByTestId('btn-expand-oscilloscope');if(await ex.isVisible())await ex.click();
 const read=async()=>JSON.parse(await canvas.getAttribute('data-eddy-rendered'));
 const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
 for(const [id,mode,times,m] of cases){
  await selectPreset(page,id,true);
  await page.waitForFunction(([id,mode])=>{const s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.eddyRendered||'null');return s?.mode===mode&&s.t===0&&document.querySelector('[data-testid=preset-select]')?.value===id;},[id,mode]);
  await page.evaluate(()=>{cancelAnimationFrame(window.pfrEddyTick);window.pfrEddyTrace=[];const fn=()=>{const v=window.pfrEddyTrace,s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.eddyRendered||'null');if(s&&s.t>(v.at(-1)?.t??-1))v.push(s);window.pfrEddyTick=requestAnimationFrame(fn);};fn();});
  const points=[];
  const shot=async suffix=>{const n=id+'-'+suffix+'.png';photos[n]=digest(await page.screenshot({path:out+'/'+n}));};
  for(const t of times){
   await play.click();await page.waitForFunction(t=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.eddyRendered||'null')?.t>=t,t);
   await play.click();
   await page.waitForFunction(t=>{const s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.eddyRendered||'null');return s?.t>=t&&Math.abs(s.t-Number(document.querySelector('[data-testid=eddy-readouts]')?.dataset.sampleTime))<1e-9&&Math.abs(s.t-Number(document.querySelector('[data-testid=uplot-container]')?.dataset.lastSampleT))<1e-9;},t);
   points.push(await read());await shot(String(points.length));
  }
  const trace=await page.evaluate(()=>{cancelAnimationFrame(window.pfrEddyTick);return window.pfrEddyTrace;});
  assert.ok(trace.length>=20*times.at(-1));
  const events=[];let sampledWork=0,maxQuadratureError=0;
  if(mode==='betatron-vortex'){
   for(const [i,s] of trace.entries()){
    near(s.particleChargeRatio,m.q);near(s.bCurrent,m.B0+m.rate*s.t);
    const r=Math.hypot(s.px,s.py),B=r<m.R?s.bCurrent:0,c=.5*m.rate*Math.min(1,m.R**2/r**2);
    near(s.particleRadius,r);near(s.Ex,c*s.py);near(s.Ey,-c*s.px);
    near(s.bLocal,B);near(s.specificKineticEnergy,.5*(s.vx**2+s.vy**2));
    near(s.specificKineticEnergy-.18,s.specificElectricWork,2e-6);assert.equal(s.boundaryAmbiguous,0);
    if(!m.rate){
     const w=m.q*m.B0;near(s.px,m.r+.6*(Math.cos(w*s.t)-1)/w);near(s.py,-.6*Math.sin(w*s.t)/w);near(s.specificElectricWork,0);
    }
    if(i){
     const p=trace[i-1],dt=s.t-p.t;
     sampledWork+=dt*(power(p,m)+power(s,m))/2;
     maxQuadratureError=Math.max(maxQuadratureError,Math.abs(sampledWork-s.specificElectricWork));
     if(p.inCore!==s.inCore){
      assert.equal(s.eventCount,p.eventCount+1);assert.ok(s.eventTime>=p.t-1e-10&&s.eventTime<=s.t+1e-10);
      assert.ok((s.particleRadius-m.R)*(p.particleRadius-m.R)<=0);
      events.push({direction:s.inCore?'in':'out',lo:p.t,at:s.eventTime,hi:s.t});
     }
    }
   }
   assert.ok(maxQuadratureError<.005,JSON.stringify({id,maxQuadratureError}));
   if(!m.rate)assert.ok(points.at(-1).t>2*Math.PI/Math.abs(m.q*m.B0));
   if(m.rate)assert.ok(Math.sign(trace[1].specificElectricWork)===Math.sign(m.q));
  }else{
   const states=m.gamma.map(()=>[35*rad,0,0]);
   let time=0,E0=9.8*m.L*(1-Math.cos(35*rad));
   for(const s of trace){
    const n=Math.max(1,Math.ceil((s.t-time)/.0001)),h=(s.t-time)/n;
    for(const [i,tag] of ['solid','slotted'].entries()){
     let [q,v,Q]=states[i];const g=2*m.gamma[i],L=m.L;
     const a=(q,v)=>-9.8/L*Math.sin(q)-g*ratio(q)*v;
     const heat=(q,v)=>g*ratio(q)*L*L*v*v;
     // Midpoint method evaluates both torque and dissipated power at the same stage.
     for(let j=0;j<n;j++){const qt=q+.5*h*v,vt=v+.5*h*a(q,v);q+=h*vt;v+=h*a(qt,vt);Q+=h*heat(qt,vt);}
     states[i]=[q,v,Q];
     near(s[tag+'AngleDeg'],q/rad,5e-5);near(s[tag+'Omega'],v,3e-5);
     near(s[tag+'DampingOverlap'],ratio(s[tag+'AngleDeg']*rad));
     near(s[tag+'HeatSpecific'],Q,3e-5);
     near(s[tag+'EnergySpecific']+s[tag+'HeatSpecific'],E0,7e-6);
    }
    time=s.t;
   }
   if(m.gamma[0]===0)assert.ok(trace.every(s=>s.solidAngleDeg===s.slottedAngleDeg&&s.solidHeatSpecific===0&&s.slottedHeatSpecific===0));
   else assert.ok(points.at(-1).solidHeatSpecific>points.at(-1).slottedHeatSpecific);
  }
  await page.getByTestId('btn-fullscreen-speech').click();await settle();assert.deepEqual(await read(),points.at(-1));await shot('end-full');
  await page.getByTestId('btn-exit-fullscreen-speech').click();await settle();
  results[id]={trace,points,events,maxQuadratureError};console.log(id,trace.length,events,maxQuadratureError);
 }
 assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);
 fs.writeFileSync(out+'/report.json',JSON.stringify({source,build,results,photos,errors,outside},null,2)+'\n');
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
