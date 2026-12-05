import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from './visual-audit.mjs';

const model='comp-relativity-quantum-tunneling',out='artifacts/requalification-f12-packet',dist='apps/web/dist';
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
// Check an independently assembled initial discrete Gaussian expectation,
// then conserve norm/energy over actual rendered samples. Occupation of a
// finite region is deliberately not called an asymptotic coefficient.
const result={},photos={},pageErrors=[],external=[];
function initialOracle(p){
 const n=512,dx=100/511,dens=[],re=[],im=[],used=[];
 let norm=0,quadratic=0;
 for(let j=0;j<n;j++){
  const x=-50+j*dx,a=Math.exp(-((x+18)**2)/(4*p.packetSigma**2));
  const V=p.potentialShape==='double-barrier'?
    +(Math.min(Math.abs(x-2.5),Math.abs(x+2.5))<=.4*p.barrierWidth)*p.barrierHeightV0:
    +(Math.abs(x)<=p.barrierWidth/2)*p.barrierHeightV0;
  re[j]=a*Math.cos(p.waveMomentumK0*x);im[j]=a*Math.sin(p.waveMomentumK0*x);
  dens[j]=a*a;norm+=a*a;if(V)used.push(j);quadratic+=V*a*a;
 }
 // For Dirichlet ends, sum the squared finite differences including
 // both ghost cells. This is the quadratic form, not the solver update.
 for(let j=-1;j<n;j++)quadratic+=((re[j+1]??0)-(re[j]??0))**2/(2*dx*dx)+((im[j+1]??0)-(im[j]??0))**2/(2*dx*dx);
 const a=used[0],b=used.at(-1);
 return {energy:quadratic/norm,transmission:dens.slice(b+1).reduce((a,x)=>a+x,0)/norm,left:-50+(a-.5)*dx,right:-50+(b+.5)*dx};
}
let browser;
try{
 browser=await launchBrowser();
 const page=await browser.newPage({viewport:{width:1440,height:900},locale:'zh-CN',serviceWorkers:'block'});
 page.on('pageerror',e=>pageErrors.push(e.message));
 page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))external.push(r.url());});
 await page.goto(origin+'/PhysForge/?model='+model);
 await page.waitForFunction(()=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId==='comp-relativity-quantum-tunneling'&&document.querySelector('[data-testid=preset-select] option[value=minkowski-lorentz-twins]'));
 const canvas=page.getByTestId('simulation-canvas'),play=page.locator('[data-testid="btn-play-pause"]:visible');
 const read=()=>canvas.evaluate(c=>JSON.parse(c.dataset.relativityQuantumRendered||'null'));
 const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
 const shot=async n=>{const f=n+'.png';photos[f]=digest(await page.screenshot({path:out+'/'+f}));};
 async function set(key,value){
  const input=page.getByTestId('param-slider-'+key);
  if(!await input.isVisible()){
   const d=page.locator('details').filter({has:input});
   if(await d.count()&&!await d.evaluate(e=>e.open))await d.locator('summary').click();
  }
  await input.fill(String(value));assert.equal(Number(await input.inputValue()),value);
 }
 async function run(target){
  assert.equal(await play.getAttribute('aria-label'),'运行');await play.click();
  const q=await page.evaluate(async target=>{
   const q=[],start=performance.now();let last=-1;
   for(;;){
    const s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.relativityQuantumRendered||'null');
    if(s&&(last<0||s.t-last>.15||s.t>=target)){
     if(s.t!==last){q.push(s);last=s.t;}
     if(s.t>=target){
      const e=[...document.querySelectorAll('[data-testid=btn-play-pause][aria-label=暂停]')].find(b=>b.getBoundingClientRect().width);
      if(e){e.click();return q;}
     }
    }
    if(performance.now()-start>22000)throw Error('packet playback timed out');
    await new Promise(requestAnimationFrame);
   }
  },target);
  await settle();return q;
 }
 for(const p of [{id:'tdse-sub-barrier-tunneling',key:'single-k2',k:2},{id:'tdse-double-barrier-resonance',key:'double-k2',k:2},{id:'tdse-double-barrier-resonance',key:'double-k26',k:2.6}]){
  await selectPreset(page,p.id,true);
  if(p.k!==2)await set('waveMomentumK0',p.k);
  await page.waitForFunction(k=>{const r=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.relativityQuantumRendered||'null');return r?.t===0&&r.mode==='tdse-tunneling'&&r.params.waveMomentumK0===k;},p.k);
  await page.getByRole('combobox',{name:'播放倍速'}).selectOption('2');
  await page.getByTestId('btn-fullscreen-speech').click();await settle();
  const a=await read(),ref=initialOracle(a.params),q={preset:p.id,k:p.k,initial:ref,frames:{},samples:[]};
  close(a.support.left,ref.left,1e-9);close(a.support.right,ref.right,1e-9);
  close(a.obs.transmissionProb,ref.transmission,1e-9);
  const stop=p.k===2.6?15:18;
  for(const [label,target] of [['interaction',8],['separation',stop]]){
   const samples=await run(target);
   for(const s of samples){
    const o=s.obs;
    close(s.N,512,1e-8);close(o.totalNorm,1,1e-8);
    close(o.energyExpectation,ref.energy,1e-8);
    close(o.reflectionProb+o.middleProb+o.transmissionProb,1,1e-8);
    assert.ok(o.reflectionProb>=0&&o.middleProb>=0&&o.transmissionProb>=0&&o.maxBoundaryProb<.01);
    if(!q.samples.length||s.t>q.samples.at(-1).t)q.samples.push({t:s.t,left:o.reflectionProb,middle:o.middleProb,right:o.transmissionProb,norm:o.totalNorm,energy:o.energyExpectation,edgeMax:o.maxBoundaryProb});
   }
   const s=await read();assert.ok(s.t>=target);
   q.frames[label]=s;await shot(p.key+'-'+label);
  }
  assert.ok(q.samples.length>=45&&Math.max(...q.samples.map(x=>x.middle))>.01);
  assert.ok(q.frames.separation.obs.transmissionProb>ref.transmission+.005);
  result[p.key]=q;await page.getByTestId('btn-exit-fullscreen-speech').click();
 }
 await selectPreset(page,'minkowski-lorentz-twins',true);
 result.lorentz=[];
 for(const [beta,x,t] of [[.95,2,6],[-.95,-4,1],[.6,-4,-4]]){
  await set('lorentzBeta',beta);await set('eventX',x);await set('eventCt',t);await settle();
  const s=await read(),g=1/Math.sqrt(1-beta*beta),a=g*(x-beta*t),b=g*(t-beta*x);
  close(s.obs.eventXPrime,a,1e-9);close(s.obs.eventCtPrime,b,1e-9);
  close(s.obs.intervalPrimeS2,t*t-x*x,1e-9);
  close(g*(s.obs.eventXPrime+beta*s.obs.eventCtPrime),x,1e-9);
  close(g*(s.obs.eventCtPrime+beta*s.obs.eventXPrime),t,1e-9);
  close(s.obs.twinTravelerProperTime,10/g,1e-9);close(s.obs.twinStayProperTime,10,1e-9);
  assert.equal(s.t,0);assert.ok(await play.isDisabled());
  await page.getByTestId('btn-fullscreen-speech').click();await settle();
  assert.deepEqual((await read()).obs,s.obs);
  result.lorentz.push({beta,x,t,observables:s.obs});await shot('lorentz-'+beta);
  await page.getByTestId('btn-exit-fullscreen-speech').click();
 }
 assert.deepEqual(pageErrors,[]);assert.deepEqual(external,[]);
}finally{
 fs.writeFileSync(out+'/report.json',JSON.stringify({source,build,browser:browser?.version(),result,photos,pageErrors,external},null,2));
 await browser?.close();await new Promise(resolve=>server.close(resolve));
}
