import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from './visual-audit.mjs';

const model='mech-vertical-circular',out='artifacts/requalification-m06-loop-branches',dist='apps/web/dist';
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
const g=9.8;
const cases=[
 ['light-rod-full-loop','light-rod',[.55,1.2,2.15,3.35],1.4,7.6],
 ['inner-loop-critical','inner-loop',[.45,.84,1.5,2.4],1.6,Math.sqrt(5*g*1.6)],
 ['inner-loop-side-turn','inner-loop',[.45,.71,.97,2.29],1.6,Math.sqrt(2*g*1.6)],
 ['outer-launch-release','outer-dome',[.22,.66,1.18,2.08],1.6,5]
];
const photos={},results={},errors=[],outside=[];
const near=(a,b,e=4e-6)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=e*Math.max(1,Math.abs(b)),JSON.stringify({a,b,e}));
const integral=(lo,hi,R,speed)=>{
 const n=4096,h=(hi-lo)/n;let p=0;
 for(let i=0;i<=n;i++)p+=(i===0||i===n?1:i%2?4:2)*R/Math.sqrt(speed*speed-2*g*R*(1+Math.cos(lo+i*h)));
 return p*h/3;
};
let browser;
try{
 browser=await launchBrowser();
 const page=await browser.newPage({viewport:{width:1440,height:900},locale:'zh-CN',serviceWorkers:'block'});
 page.on('pageerror',e=>errors.push(e.message));
 page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))outside.push(r.url());});
 await page.goto(origin+'/PhysForge/?model='+model);
 await page.waitForFunction(()=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId==='mech-vertical-circular');
 const play=page.locator('[data-testid=topbar] [data-testid=btn-play-pause]'),canvas=page.getByTestId('simulation-canvas');
 const expand=page.getByTestId('btn-expand-oscilloscope');if(await expand.isVisible())await expand.click();
 const read=async()=>JSON.parse(await canvas.getAttribute('data-vertical-rendered'));
 const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
 for(const [id,mode,times,R,v] of cases){
  await selectPreset(page,id,true);await settle();
  await page.waitForFunction(([id,mode])=>{const s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.verticalRendered||'null');return s?.t===0&&s.mode===mode&&document.querySelector('[data-testid=preset-select]')?.value===id;},[id,mode]);
  await page.evaluate(()=>{cancelAnimationFrame(window.pfrLoopTick);window.pfrLoop=[];const fn=()=>{const v=window.pfrLoop,s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.verticalRendered||'null');if(s&&s.t>(v.at(-1)?.t??-1))v.push(s);window.pfrLoopTick=requestAnimationFrame(fn);};fn();});
  const points=[],shot=async tail=>{const n=id+'-'+tail+'.png';photos[n]=digest(await page.screenshot({path:out+'/'+n}));};
  for(const t of times){
   await play.click();
   await page.waitForFunction(t=>Number(document.querySelector('[data-testid=simulation-canvas]')?.dataset.verticalRendered&&JSON.parse(document.querySelector('[data-testid=simulation-canvas]').dataset.verticalRendered).t)>=t,t);
   await play.click();
   await page.waitForFunction(t=>{const s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.verticalRendered||'null');return s?.t>=t&&Math.abs(s.t-Number(document.querySelector('[data-testid=vertical-readouts]')?.dataset.sampleTime))<1e-9&&Math.abs(s.t-Number(document.querySelector('[data-testid=uplot-container]')?.dataset.lastSampleT))<1e-9;},t);
   points.push(await read());await shot(String(points.length));
  }
  const trace=await page.evaluate(()=>{cancelAnimationFrame(window.pfrLoopTick);return window.pfrLoop;});
  assert.ok(trace.length>=20*times.at(-1));const E0=.5*v*v+g*(mode==='outer-dome'?Math.cos(Math.PI/6)*R:-R);
  const events=[];
  let theta=Math.PI,w=-v/R,prevT=0;
  const side=id==='inner-loop-side-turn',full=mode!=='outer-dome'&&!side;
  const predicted=full?integral(0,2*Math.PI,R,v):null;
  // The zero-speed side endpoint is integrable but singular. Use a change
  // of variable through the equivalent pendulum quarter period instead.
  const sideMax=side?Math.sqrt(R/g)*Array.from({length:4096},(_,i)=>1/Math.sqrt(1-.5*Math.sin((i+.5)*Math.PI/8192)**2)).reduce((a,b)=>a+b,0)*Math.PI/8192:null;
  for(const [j,s] of trace.entries()){
   near(s.energy,E0,2e-7);
   if(mode==='outer-dome'){
    const a=Math.PI/6,t=s.t;
    near(s.derailTime,0);near(s.x,R*Math.sin(a)+v*Math.cos(a)*t);near(s.y,R*Math.cos(a)-v*Math.sin(a)*t-.5*g*t*t);
    near(s.vx,v*Math.cos(a));near(s.vy,-v*Math.sin(a)-g*t);assert.equal(s.derailed,1);assert.equal(s.normalForceN,0);
   }else{
    const n=Math.max(1,Math.ceil((s.t-prevT)/.0001)),h=(s.t-prevT)/n;
    for(let i=0;i<n;i++){w+=.5*h*g*Math.sin(theta)/R;theta+=h*w;w+=.5*h*g*Math.sin(theta)/R;}
    prevT=s.t;
    near(s.x,R*Math.sin(theta));near(s.y,R*Math.cos(theta));near(s.vx,R*w*Math.cos(theta));near(s.vy,-R*w*Math.sin(theta));
    near(Math.hypot(s.x,s.y),R,1e-8);near(s.normalForceN,s.speed*s.speed/R-g*s.y/R,1e-7);assert.equal(s.derailed,0);
    if(mode==='inner-loop')assert.ok(s.normalForceN>=-1e-7);
    if(j){
     const p=trace[j-1];
     if(side&&p.vy>0&&s.vy<=0&&s.x>0)events.push(['side-turn',p.t,s.t]);
     if(full&&p.x<0&&s.x>=0&&s.y<0)events.push(['complete-revolution',p.t,s.t]);
     if(full&&p.x>=0&&s.x<0&&s.y>0)events.push(['top-pass',p.t,s.t]);
    }
   }
  }
  if(full){
   const rev=events.find(v=>v[0]==='complete-revolution'),top=events.find(v=>v[0]==='top-pass');
   assert.ok(rev&&top&&rev[1]<=predicted&&rev[2]>=predicted&&top[1]<=predicted/2&&top[2]>=predicted/2,JSON.stringify({id,predicted,events}));
  }
  if(side){const hit=events[0];assert.ok(hit&&hit[1]<=sideMax&&hit[2]>=sideMax,JSON.stringify({sideMax,events}));}
  if(mode==='light-rod')assert.ok(trace.some(s=>s.normalForceN<0)&&trace.some(s=>s.normalForceN>0));
  await page.getByTestId('btn-fullscreen-speech').click();await settle();assert.deepEqual(await read(),points.at(-1));await shot('full');
  await page.getByTestId('btn-exit-fullscreen-speech').click();await settle();
  results[id]={points,trace,events,predicted:side?sideMax:predicted};console.log(id,trace.length,JSON.stringify(events));
 }
 assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);
 fs.writeFileSync(out+'/report.json',JSON.stringify({source,build,results,photos,errors,outside},null,2)+'\n');
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
