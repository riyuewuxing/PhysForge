import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from './visual-audit.mjs';

const model='em-ac-field-oscilloscope',out='artifacts/requalification-e03-ac-cycles',dist='apps/web/dist';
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
 ['square-wave-four-phases','ac-square-wave',[.42,1.13,4.14],{T:2,a:4}],
 ['sine-wave-acceleration','ac-sine-wave',[.42,1.13,4.14],{T:2,a:5}],
 ['oscilloscope-lissajous-2to1','oscilloscope-lissajous',[.34,.91,1.74],{u:1200,x:110,y:110,k:2,d:90}],
 ['crt-plate-contact','oscilloscope-lissajous',[.15,.32,1.74],{u:400,x:110,y:200,k:2,d:90}],
 ['crt-screen-miss','oscilloscope-lissajous',[.14,.39,1.74],{u:1200,x:145,y:145,k:1,d:0}],
 ['crt-no-acceleration','oscilloscope-lissajous',[.14,.8,1.74],{u:0,x:110,y:110,k:2,d:90}],
 ['equivalent-gravity-tilted','equivalent-gravity',[.34,.93,3.41],{x:9.8,y:0,L:1.2,q:-10}],
 ['equivalent-gravity-zero','equivalent-gravity',[.34,.93,3.41],{x:0,y:9.8,L:1.2,q:35}],
 ['equivalent-rod-compression','equivalent-gravity',[.34,.93,3.41],{x:0,y:12,L:1.2,q:0}]
];
const near=(a,b,e=3e-6)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=e*Math.max(1,Math.abs(b)),JSON.stringify({a,b,e}));
const suffix=['0','Eighth','Quarter','ThreeEighths'];
function waveReference(t,r,T,a,square){
 if(!square){const w=2*Math.PI/T;return [a/w*(Math.cos(w*r)*(t-r)+(Math.sin(w*r)-Math.sin(w*t))/w),a/w*(Math.cos(w*r)-Math.cos(w*t))];}
 let x=0,v=0,u=r;
 // Integrate successive constant-acceleration segments beginning at release.
 for(let i=Math.floor(r/(T/2));u<t;i++){
  const u1=Math.min(t,(i+1)*T/2),h=u1-u,accel=(i%2?-1:1)*a;
  x+=v*h+.5*accel*h*h;v+=accel*h;u=u1;
 }
 return [x,v];
}
const expectedBeam=(t,m)=>{
 const theta=2*Math.PI*t/1.6,ux=m.x*Math.sin(theta),uy=m.y*Math.sin(m.k*theta+m.d*Math.PI/180);
 if(!m.u)return {ux,uy,status:1};
 // Substituting v²=2 eta U in plate and drift trajectories cancels eta from positions.
 const x=40*ux/m.u,y=40*uy/m.u,limit=m.u/8,hitX=Math.abs(ux)>=limit,hitY=Math.abs(uy)>=limit;
 return {ux,uy,x,y,status:hitX?(hitY?4:2):hitY?3:Math.hypot(x,y)>6?5:0,
  ...(hitX?{xNs:1e9*Math.sqrt(.0004/(1.75882001076e11*Math.abs(ux)))}:{}),
  ...(hitY?{yNs:1e9*Math.sqrt(.0004/(1.75882001076e11*Math.abs(uy)))}:{})};
};
const photos={},errors=[],outside=[],results={};
let browser;
try{
 browser=await launchBrowser();
 const page=await browser.newPage({viewport:{width:1440,height:900},locale:'zh-CN',serviceWorkers:'block'});
 await page.addInitScript(()=>{
  const P=CanvasRenderingContext2D.prototype,paths=new WeakMap();
  for(const [name,k] of [['beginPath',null],['moveTo','moves'],['lineTo','lines'],['stroke',null]]){
   const native=P[name];P[name]=function(...a){
    if(this.canvas.dataset.testid==='simulation-canvas'){
     if(name==='beginPath')paths.set(this,{moves:0,lines:0});
     else if(k&&paths.has(this))paths.get(this)[k]++;
     else if(name==='stroke'&&this.strokeStyle==='#4ade80'&&this.lineWidth===2&&this.lineJoin==='round')window.pfrAcTrail=paths.get(this);
    }
    return native.apply(this,a);
   };
  }
 });
 page.on('pageerror',e=>errors.push(e.message));
 page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))outside.push(r.url());});
 await page.goto(origin+'/PhysForge/?model='+model);
 await page.waitForFunction(()=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId==='em-ac-field-oscilloscope');
 const play=page.locator('[data-testid=topbar] [data-testid=btn-play-pause]');
 const expand=page.getByTestId('btn-expand-oscilloscope');if(await expand.isVisible())await expand.click();
 for(const [id,mode,times,m] of cases){
  await selectPreset(page,id,true);
  await page.waitForFunction(([id,mode])=>{const s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.acRendered||'null');return s?.t===0&&s.mode===mode&&document.querySelector('[data-testid=preset-select]')?.value===id;},[id,mode]);
  await page.evaluate(()=>{cancelAnimationFrame(window.pfrAcTick);window.pfrAcData=[];window.pfrAcTrail=null;
   const sample=()=>{const s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.acRendered||'null'),v=window.pfrAcData;
    if(s&&s.t>(v.at(-1)?.t??-1))v.push(s);window.pfrAcTick=requestAnimationFrame(sample);};sample();
  });
  const points=[];
  for(const time of times){
   await play.click();
   await page.waitForFunction(t=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.acRendered||'null')?.t>=t,time);
   await play.click();
   await page.waitForFunction(t=>{const s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.acRendered||'null');
    return s?.t>=t&&Math.abs(s.t-Number(document.querySelector('[data-testid=ac-readouts]')?.dataset.sampleTime))<1e-9&&Math.abs(s.t-Number(document.querySelector('[data-testid=uplot-container]')?.dataset.lastSampleT))<1e-9;
   },time);
   const p=await page.evaluate(()=>({s:JSON.parse(document.querySelector('[data-testid=simulation-canvas]').dataset.acRendered),path:window.pfrAcTrail??null}));
   if(mode==='oscilloscope-lissajous'&&p.s.beamStatus!==0){assert.equal(await page.getByTestId('ac-screenXCm').count(),0);assert.equal(await page.getByTestId('ac-screenYCm').count(),0);}
   const n=id+'-'+(points.length+1)+'.png';photos[n]=digest(await page.screenshot({path:out+'/'+n}));points.push(p);
  }
  const trace=await page.evaluate(()=>{cancelAnimationFrame(window.pfrAcTick);return window.pfrAcData;});
  assert.ok(trace.length>20*times.at(-1),id);
  const transitions=(key)=>trace.slice(1).flatMap((b,i)=>{const a=trace[i];return a[key]===b[key]?[]:[[a[key],b[key],a.t,b.t]];});
  const events={};
  if(mode==='ac-square-wave'||mode==='ac-sine-wave'){
   const square=mode==='ac-square-wave';
   for(const s of trace){
    near(s.periodT,m.T);near(s.accelA0,m.a);
    const phase=s.t/(m.T/2);
    if(!square||Math.abs(phase-Math.round(phase))>1e-9||s.t===0)
     near(s.fieldAcceleration,square?(Math.floor(phase)%2?-m.a:m.a):m.a*Math.sin(Math.PI*phase));
    for(const [i,k] of suffix.entries()){
     const rel=m.T*i/8,on=s.t>=rel-1e-12;assert.equal(s['released'+k],+on);
     if(on){const [x,v]=waveReference(s.t,rel,m.T,m.a,square);near(s['x'+k],x);near(s['v'+k],v);}
     else assert.ok(!('x'+k in s)&&!('v'+k in s));
    }
   }
   events.releases=suffix.slice(1).map((k,i)=>{const e=transitions('released'+k);assert.equal(e.length,1);assert.ok(e[0][2]<=m.T*(i+1)/8+1e-10&&e[0][3]>=m.T*(i+1)/8-1e-10);return e[0];});
   if(square){events.flips=transitions('fieldAcceleration');assert.equal(events.flips.length,4);for(const [i,e] of events.flips.entries())assert.ok(e[2]<=i+1+1e-10&&e[3]>=i+1-1e-10);}
  }else if(mode==='oscilloscope-lissajous'){
   let prev=0;
   for(const s of trace){
    const b=expectedBeam(s.t,m);
    near(s.signalUxV,b.ux);near(s.signalUyV,b.uy);assert.equal(s.beamStatus,b.status,JSON.stringify({id,t:s.t,b,actual:s.beamStatus}));
    assert.equal(s.beamOn,+(b.status===0));assert.ok(s.trailCount>=prev);prev=s.trailCount;
    if(b.status===0){near(s.screenXCm,b.x);near(s.screenYCm,b.y);}else assert.ok(!('screenXCm'in s)&&!('screenYCm'in s));
    if(m.u){near(s.predictedXCm,b.x);near(s.predictedYCm,b.y);}else assert.ok(!('predictedXCm'in s)&&!('predictedYCm'in s)&&s.trailCount===0);
    for(const [field,ns] of [['xContactNs',b.xNs],['yContactNs',b.yNs]])if(ns!==undefined)near(s[field],ns);else assert.ok(!(field in s));
   }
   events.beam=transitions('beamStatus');
   for(const [a,b,lo,hi] of events.beam){
    assert.equal(expectedBeam(lo,m).status,a);assert.equal(expectedBeam(hi,m).status,b);
   }
   const p=points.at(-1);
   if(id==='crt-plate-contact'){
    // This preset alternates which plate is struck, but never lights: the
    // phase intervals satisfying the X and Y plate inequalities do not overlap.
    assert.ok([2,3,4].every(status=>trace.some(s=>s.beamStatus===status)));
    assert.ok(trace.every(s=>s.beamOn===0&&s.trailCount===0));assert.equal(p.path,null);
   }else if(m.u){
    assert.ok(p.path&&p.path.moves+p.path.lines===p.s.trailCount,JSON.stringify({id,p}));
    if(id==='crt-screen-miss'){
     assert.ok(events.beam.length>=4&&p.path.moves>=events.beam.filter(x=>x[1]===0).length+Number(trace[0].beamOn),JSON.stringify({id,path:p.path,events}));
    }else assert.ok(p.path.lines>=100&&events.beam.length===0);
   }else assert.equal(p.path,null);
  }else{
   let prevT=0,q=m.q*Math.PI/180,v=0;const y=m.y-9.8,acc=q=>(m.x*Math.cos(q)+y*Math.sin(q))/m.L;
   for(const s of trace){
    const n=Math.max(1,Math.ceil((s.t-prevT)/.0004)),h=(s.t-prevT)/n;
    for(let i=0;i<n;i++){v+=.5*h*acc(q);q+=h*v;v+=.5*h*acc(q);}
    prevT=s.t;
    near(s.eqThetaDeg,q*180/Math.PI,2e-5);near(s.eqOmega,v,2e-5);
    const ex=m.L*Math.sin(q),ey=-m.L*Math.cos(q);
    near(s.eqX,ex,2e-5);near(s.eqY,ey,2e-5);
    near(s.rodForceN,m.L*v*v+(m.x*ex+y*ey)/m.L,3e-5);
    near(s.eqTotalEnergy,trace[0].eqTotalEnergy,1e-5);near(s.gEffMag,Math.hypot(m.x,y));
    if(!Math.hypot(m.x,y))assert.ok(!('eqLowestAngleDeg'in s));else near(s.eqLowestAngleDeg,Math.atan2(m.x,-y)*180/Math.PI);
   }
   if(m.y>9.8)assert.ok(trace.every(s=>s.rodForceN<0));
   if(m.x){const angle=trace.map(s=>s.eqThetaDeg);assert.ok(Math.min(...angle)<0&&Math.max(...angle)>90);}
  }
  results[id]={trace,points,events};console.log(id,trace.length,JSON.stringify(events));
 }
 assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);
 fs.writeFileSync(out+'/report.json',JSON.stringify({source,build,results,photos,errors,outside},null,2)+'\n');
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
