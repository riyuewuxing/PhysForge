import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from './visual-audit.mjs';

const model='comp-rigid-rolling-slip',out='artifacts/requalification-f10-brackets',dist='apps/web/dist';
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
const g=9.8,C=.4,R=.12,m=2;
const rows={},photos={},pageErrors=[],external=[];
let browser;
try{
 browser=await launchBrowser();
 const page=await browser.newPage({viewport:{width:1440,height:900},locale:'zh-CN',serviceWorkers:'block'});
 page.on('pageerror',e=>pageErrors.push(e.message));
 page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))external.push(r.url());});
 await page.goto(origin+'/PhysForge/?model='+model);
 await page.waitForFunction(()=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId==='comp-rigid-rolling-slip'&&document.querySelector('[data-testid=preset-select] option[value=four-rigid-bodies-incline-race]'));
 const canvas=page.getByTestId('simulation-canvas'),play=page.locator('[data-testid="btn-play-pause"]:visible');
 const read=()=>canvas.evaluate(c=>JSON.parse(c.dataset.rigidRollingRendered||'null'));
 const shot=async n=>{const name=n+'.png';photos[name]=digest(await page.screenshot({path:out+'/'+name}));};
 const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
 async function select(id,scenario,v0){
  await selectPreset(page,id,true);
  await page.waitForFunction(([scenario,v0])=>{const s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.rigidRollingRendered||'null');return s?.t===0&&s.scenario===scenario&&s.v0===v0;},[scenario,v0]);
 }
 async function runTo(t){
  assert.equal(await play.getAttribute('aria-label'),'运行');await play.click();
  await page.waitForFunction(t=>{
   const s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.rigidRollingRendered||'null');
   if(!s||s.t<t)return false;
   const b=[...document.querySelectorAll('[data-testid=btn-play-pause][aria-label=暂停]')].find(b=>b.getBoundingClientRect().width);
   b?.click();return !!b;
  },t,{timeout:16000});
  await settle();
  const s=await read();
  assert.ok(s.t>=t&&s.t<t+.099,JSON.stringify({target:t,actual:s.t}));
  return s;
 }
 function geometry(s,W,H){
  const b=s.viewBounds;
  assert.ok(b.left>=-1&&b.top>=-1&&b.right<=W+1&&b.bottom<=H+1,JSON.stringify(b));
 }
 for(const p of [{id:'solid-sphere-slip-to-roll',v0:7,w0:0,mu:.25},{id:'bowling-backspin-return',v0:4,w0:-120,mu:.3}]){
  const A=p.mu*g,K=A*(1+1/C),u=p.v0-R*p.w0,tc=u/K,tz=p.v0/A;
  const vc=p.v0-A*tc,xc=p.v0*tc-.5*A*tc*tc,tr=tc-xc/vc;
  function independent(s){
   const h=Math.min(s.t,tc),v=p.v0-A*h,w=p.w0+A*h/(C*R),x=p.v0*h-.5*A*h*h+vc*(s.t-h);
   const heat=A*m*(u*h-K*h*h/2),i=C*m*R*R,E=.5*m*p.v0**2+.5*i*p.w0**2;
   close(s.v,v,1e-7);close(s.omega,w,1e-7);close(s.x,x,1e-7);close(s.q.u,v-R*w,1e-7);
   close(s.q.heat,heat,1e-7);close(s.energy+heat,E,1e-7);
   if(s.t<tc){assert.equal(s.mode,'slipping');close(s.q.f,-m*A,1e-8);}
   else {assert.equal(s.mode,'pure-rolling');close(s.tC,tc,1e-7);close(s.q.f,0,1e-8);}
  }
  await select(p.id,'flat-bowling-slip',p.v0);
  await page.getByTestId('btn-fullscreen-speech').click();await settle();
  const rec={theory:{lockS:tc,returnS:vc<0?tr:null,reversalS:vc<0?tz:null,lockVelocity:vc},frames:{}};
  const marks=vc<0?[['before-reversal',tz-.13],['after-reversal',tz+.03],
   ['before-lock',tc-.13],['after-lock',tc+.03],['before-return',tr-.13],['after-return',tr+.03]]:
   [['before-lock',tc-.13],['after-lock',tc+.03],['sustained-roll',tc+.62]];
  for(const [label,t] of marks){
   const s=await runTo(t);independent(s);geometry(s,1440,900);
   if(label==='before-reversal')assert.ok(s.v>0);
   if(label==='after-reversal')assert.ok(s.v<0&&s.mode==='slipping');
   if(label==='before-return')assert.ok(s.x>0&&s.v<0);
   if(label==='after-return')assert.ok(s.x<0&&s.v<0);
   rec.frames[label]=s;await shot(p.id+'-'+label);
  }
  rows[p.id]=rec;await page.getByTestId('btn-exit-fullscreen-speech').click();
 }
 const race='four-rigid-bodies-incline-race',Cs={'solid-sphere':.4,'solid-cylinder':.5,'hollow-sphere':2/3,'thin-ring':1};
 await select(race,'incline-race',0);const r0=await read();close(r0.incline,25,1e-9);
 await page.getByTestId('btn-fullscreen-speech').click();
 const raceFrames={};
 for(const [key,t] of [['late-race',2.1],['growing-track',3.6]]){
  const s=await runTo(t);geometry(s,1440,900);assert.equal(s.bodies.length,4);
  const theta=25*Math.PI/180;
  const positions={};
  for(const q of s.bodies){
   const a=g*Math.sin(theta)/(1+Cs[q.shape]);
   close(q.distance,a*s.t*s.t/2,1e-7);close(q.velocity,a*s.t,1e-7);
   close(Math.hypot(q.center.x-q.contact.x,q.center.y-q.contact.y),q.radius,1e-7);
   close((q.center.x-q.contact.x)*s.tangent.x+(q.center.y-q.contact.y)*s.tangent.y,0,1e-7);
   const x=q.contact.x-q.trackStart.x,y=q.contact.y-q.trackStart.y;
   close(Math.hypot(x,y)/Math.hypot(q.trackEnd.x-q.trackStart.x,q.trackEnd.y-q.trackStart.y),q.distance/s.raceExtent,1e-7);
   positions[q.shape]=q.distance;
  }
  assert.ok(positions['solid-sphere']>positions['solid-cylinder']&&positions['solid-cylinder']>positions['hollow-sphere']&&positions['hollow-sphere']>positions['thin-ring']);
  raceFrames[key]=s;await shot(race+'-'+key);
 }
 assert.ok(raceFrames['growing-track'].raceExtent>=raceFrames['late-race'].raceExtent);
 rows[race]={frames:raceFrames};
 assert.deepEqual(pageErrors,[]);assert.deepEqual(external,[]);
}finally{
 fs.writeFileSync(out+'/report.json',JSON.stringify({source,build,browser:browser?.version(),rows,photos,pageErrors,external},null,2));
 await browser?.close();await new Promise(resolve=>server.close(resolve));
}
