import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from './visual-audit.mjs';

const model='comp-chaos-normal-coriolis',out='artifacts/requalification-f11-long',dist='apps/web/dist';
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
// Independent diagnostics of actual rendered states, not pointwise future
// prediction for a chaotic system and not a claim of a Lyapunov exponent.
const rows={},photos={},pageErrors=[],external=[];
let browser;
try{
 browser=await launchBrowser();
 const page=await browser.newPage({viewport:{width:1440,height:900},locale:'zh-CN',serviceWorkers:'block'});
 page.on('pageerror',e=>pageErrors.push(e.message));
 page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))external.push(r.url());});
 await page.goto(origin+'/PhysForge/?model='+model);
 await page.waitForFunction(()=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId==='comp-chaos-normal-coriolis'&&document.querySelector('[data-testid=preset-select] option[value=coriolis-rotating-disk]'));
 const canvas=page.getByTestId('simulation-canvas'),play=page.locator('[data-testid="btn-play-pause"]:visible');
 const read=()=>canvas.evaluate(c=>JSON.parse(c.dataset.advancedMechanicsRendered||'null'));
 const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
 const shot=async n=>{const f=n+'.png';photos[f]=digest(await page.screenshot({path:out+'/'+f}));};
 async function select(id,mode,speed){
   await selectPreset(page,id,true);
   await page.waitForFunction(mode=>{const r=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.advancedMechanicsRendered||'null');return r?.mode===mode&&r.t===0;},mode);
   await page.getByRole('combobox',{name:'播放倍速'}).selectOption(String(speed));
 }
 async function playSegment(target){
   assert.equal(await play.getAttribute('aria-label'),'运行');await play.click();
   const samples=await page.evaluate(async target=>{
    const q=[],start=performance.now();let prior=-1;
    for(;;){
     const x=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.advancedMechanicsRendered||'null');
     if(x&&(prior<0||x.t-prior>=.075||x.t>=target)){
      if(x.t!==prior){q.push(x);prior=x.t;}
      if(x.t>=target){
       const btn=[...document.querySelectorAll('[data-testid=btn-play-pause][aria-label=暂停]')].find(e=>e.getBoundingClientRect().width);
       if(btn){btn.click();return q;}
      }
     }
     if(performance.now()-start>22000)throw Error('long trace timed out');
     await new Promise(requestAnimationFrame);
    }
   },target);
   await settle();
   const endpoint=await read();
   assert.ok(endpoint.t>=target&&endpoint.t<=target+.22);
   return {samples,endpoint};
 }
 const gravity=9.8;
 function dpEnergy(y,p){
  const [a,b,u,v]=y,{m1Kg:m,m2Kg:n,l1M:L,l2M:l}=p;
  const vx1=L*u*Math.cos(a),vy1=L*u*Math.sin(a),vx2=vx1+l*v*Math.cos(b),vy2=vy1+l*v*Math.sin(b);
  return .5*m*(vx1**2+vy1**2)+.5*n*(vx2**2+vy2**2)-gravity*((m+n)*L*Math.cos(a)+n*l*Math.cos(b));
 }
 await select('chaos-double-pendulum','double-pendulum',2);
 await page.getByTestId('btn-fullscreen-speech').click();await settle();
 const d0=await read(),main0=dpEnergy(d0.state,d0.params),shadow0=dpEnergy(d0.shadowState,d0.params),energyScale=29.4;
 close(d0.params.theta1Deg,135,1e-9);close(d0.params.theta2Deg,135,1e-9);
 const dp={speedUI:2,frames:{},samples:[]};rows.doublePendulum=dp;
 for(const limit of [7.5,15,30]){
  const s=await playSegment(limit);
  for(const x of s.samples){
   const m=dpEnergy(x.state,x.params),n=dpEnergy(x.shadowState,x.params);
   close(m,x.obs.dpEnergyJ,1e-8);assert.ok(Math.abs(m-main0)/energyScale<1e-6&&Math.abs(n-shadow0)/energyScale<1e-6);
   assert.ok(x.obs.dpEnergyDriftRel<1e-6);
   if(!dp.samples.length||x.t>dp.samples.at(-1).t)dp.samples.push({t:x.t,mainRelative:Math.abs(m-main0)/energyScale,shadowRelative:Math.abs(n-shadow0)/energyScale,separation:x.obs.dpDivergenceRad,points:x.points.length});
  }
  dp.frames[limit]=s.endpoint;await shot('double-pendulum-'+limit+'s');
 }
 assert.ok(dp.samples.length>=150&&dp.samples.at(-1).t>=30);
 const points=dp.frames[30].points;
 assert.ok(points.length>=2);
 for(const [i,z] of points.entries()){
  assert.ok(z.t<=dp.frames[30].t&&z.w1>0&&z.bracketWidth<1e-7&&Math.cos(z.th1)>.999999&&Math.abs(Math.sin(z.th1))<1e-6);
  if(i)assert.ok(z.t>points[i-1].t);
 }
 assert.ok(Math.max(...dp.samples.map(x=>x.separation))>.25);
 await page.getByTestId('btn-exit-fullscreen-speech').click();

 await select('coupled-normal-modes-beat','normal-modes',1);
 await page.getByTestId('btn-fullscreen-speech').click();await settle();
 const nm0=await read();const beat=2*Math.PI/(Math.sqrt(45)-5),nm={beatPeriodS:beat,frames:{},samples:[]};rows.normalModes=nm;
 const E0=.16*(25+45);
 function normal(x){
  const t=x.t,S=.4*Math.cos(5*t),A=.4*Math.cos(Math.sqrt(45)*t),q=x.q;
  close(q.x1,S+A,3e-5);close(q.x2,S-A,3e-5);close(q.E,E0,3e-5);close(q.Es,4,3e-5);close(q.Ea,7.2,3e-5);
  close(x.centers[0].x,-1.4+q.x1,1e-7);close(x.centers[1].x,1.4+q.x2,1e-7);
 }
 normal(nm0);
 for(const [k,t] of [['quarter',beat/4],['half',beat/2],['period',beat]]){
  const s=await playSegment(t);
  for(const x of s.samples){normal(x);nm.samples.push({t:x.t,x1:x.q.x1,x2:x.q.x2,E1:x.q.Es,E2:x.q.Ea});}
  nm.frames[k]=s.endpoint;await shot('normal-beat-'+k);
 }
 assert.ok(nm.samples.length>=25&&nm.frames.period.t>=beat);
 await page.getByTestId('btn-exit-fullscreen-speech').click();

 await select('coriolis-rotating-disk','coriolis-disk',1);
 const cr={frames:{},samples:[]},rotation=2*Math.PI/1.2;rows.coriolis=cr;cr.rotationPeriodS=rotation;
 await page.getByTestId('btn-fullscreen-speech').click();await settle();
 function coriolis(x){
  const t=x.t,w=1.2,V=.9,c=Math.cos(w*t),s=Math.sin(w*t),q=x.q;
  const X=V*t*c,Y=-V*t*s,U=V*c-w*V*t*s,W=-V*s-w*V*t*c;
  close(x.labPos.x,V*t,1e-7);close(x.labPos.y,0,1e-9);
  close(q.x,X,1e-6);close(q.y,Y,1e-6);close(q.vx,U,1e-6);close(q.vy,W,1e-6);
  close(q.axC,2*w*W,3e-6);close(q.ayC,-2*w*U,3e-6);
  close(q.axF,w*w*X,2e-6);close(q.ayF,w*w*Y,2e-6);
  close(x.frames.lab.x-x.frames.left.x,V*t,1e-7);close(x.frames.rot.x-x.frames.right.x,X,1e-6);
  close(x.frames.rot.y-x.frames.right.y,Y,1e-6);
  assert.ok(x.frames.r+1e-8>=Math.hypot(X,Y));
 }
 for(const [k,t] of [['quarter',rotation/4],['half',rotation/2],['full',rotation]]){
  const s=await playSegment(t);
  for(const x of s.samples){coriolis(x);cr.samples.push({t:x.t,labX:x.labPos.x,rotX:x.q.x,rotY:x.q.y,posError:x.q.positionError,velError:x.q.velocityError});}
  cr.frames[k]=s.endpoint;await shot('coriolis-'+k+'-rotation');
 }
 assert.ok(cr.samples.length>=35&&cr.frames.full.t>=rotation);
 assert.deepEqual(pageErrors,[]);assert.deepEqual(external,[]);
}finally{
 fs.writeFileSync(out+'/report.json',JSON.stringify({source,build,browser:browser?.version(),rows,photos,pageErrors,external},null,2));
 await browser?.close();await new Promise(resolve=>server.close(resolve));
}
