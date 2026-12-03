import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from './visual-audit.mjs';

const model='thermo-cycles-kinetic-md',out='artifacts/requalification-f02-windows',dist='apps/web/dist';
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
const rows={},photos={},pageErrors=[],external=[],R=8.31446261815324;
const relative=(a,b,r=1e-9)=>close(a,b,r*Math.max(1,Math.abs(b)));
function checkCycle(s) {
 assert.equal(s.outerTime,0);assert.equal(s.t,0);
 const C=s.cycle;
 if(s.mode==='cycle-carnot'&&s.tHotK<=s.tColdK){
  assert.equal(s.cycleValid,0);assert.equal(C.valid,false);assert.equal(C.segments.length,0);
  assert.ok(!('efficiencyPct'in s)&&!('sumWJ'in s));
  return {valid:false,tHotK:s.tHotK,tColdK:s.tColdK};
 }
 assert.equal(C.segments.length,4);assert.equal(C.valid,true);
 const w=[],q=[],entropy=[];
 for(const [i,k] of C.segments.entries()){
  const n=C.segments[(i+1)%4].points[0],a=k.points[0],b=k.points.at(-1);
  relative(b.vL,n.vL);relative(b.pKPa,n.pKPa);
  assert.ok(k.points.every(p=>p.pKPa>0&&p.vL>0));
  let trap=0;
  const isCarnot=s.mode==='cycle-carnot';
  const exp=isCarnot?(i%2===0?1:5/3):null;
  for(const [j,p] of k.points.entries()){
   if(exp!==null)relative(p.pKPa*p.vL**exp,a.pKPa*a.vL**exp);
   else if(i%2===0)relative(p.vL,a.vL);else relative(p.pKPa,a.pKPa);
   if(j)trap+=(p.pKPa+k.points[j-1].pKPa)*(p.vL-k.points[j-1].vL)/2;
  }
  const Ta=a.pKPa*a.vL/(s.molesN*R),Tb=b.pKPa*b.vL/(s.molesN*R);
  const dU=1.5*s.molesN*R*(Tb-Ta);
  const work=exp===null?trap:exp===1?a.pKPa*a.vL*Math.log(b.vL/a.vL):((b.pKPa*b.vL)-(a.pKPa*a.vL))/(1-exp);
  const heat=dU+work;
  relative(k.wJ,work);relative(k.duJ,dU);relative(k.qJ,heat);
  relative(trap,work,0.0015);w.push(work);q.push(heat);
  entropy.push(s.molesN*R*(1.5*Math.log(Tb/Ta)+Math.log(b.vL/a.vL)));
  if(isCarnot&&i%2===1)close(entropy.at(-1),0,1e-9);
 }
 const W=w.reduce((a,b)=>a+b,0),Q=q.reduce((a,b)=>a+b,0),Qin=q.reduce((a,b)=>a+Math.max(b,0),0);
 relative(W,Q);relative(C.sumWJ,W);relative(C.efficiency,W/Qin);
 close(entropy.reduce((a,b)=>a+b,0),0,1e-9);
 if(s.mode==='cycle-carnot')relative(W/Qin,1-s.tColdK/s.tHotK);
 else assert.ok(W>0&&W/Qin<C.carnotEfficiency);
 return {valid:true,W,Q,Qin,eta:W/Qin,entropy,tHotK:s.tHotK,tColdK:s.tColdK,volumeRatio:s.compressionRatioV2OverV1,pressureRatio:s.rectPressureRatio,points:C.segments.map(k=>k.points.length)};
}
function sample(s,base) {
 const N=s.particleCountN;
 assert.equal(s.gasSpeeds.length,N);assert.equal(s.pollenCount,Number(s.brownianPollen));
 assert.ok(s.wallGap>=-1e-10&&s.gasSpeeds.every(x=>Number.isFinite(x)&&x>=0));
 close(s.t,s.outerTime,1e-9);relative(s.kineticEnergy,base.kineticEnergy,1e-8);
 const gasE=s.gasSpeeds.reduce((sum,x)=>sum+x*x/2,0);
 assert.ok(gasE<=s.kineticEnergy+1e-8);
 if(!s.brownianPollen)relative(gasE,s.kineticEnergy);
 if(s.t>0)relative(s.wallPressure,s.wallImpulseTotal/(4*s.boxSize*s.t));
 else assert.ok(!('wallPressure'in s));
 const a=[...s.gasSpeeds].sort((x,y)=>x-y);
 return {t:s.t,n:N,gasE,totalE:s.kineticEnergy,minimumGap:s.wallGap,impulse:s.wallImpulseTotal,pressure:s.wallPressure,collisions:s.collisions,trail:s.trailCount,median:a[Math.floor(N/2)],p90:a[Math.floor(.9*N)]};
}
let browser;
try {
 browser=await launchBrowser();
 const page=await browser.newPage({viewport:{width:1440,height:900},locale:'zh-CN',serviceWorkers:'block'});
 page.on('pageerror',e=>pageErrors.push(e.message));
 page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))external.push(r.url());});
 await page.goto(origin+'/PhysForge/?model='+model);
 await page.waitForFunction(()=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId==='thermo-cycles-kinetic-md'&&document.querySelector('[data-testid="preset-select"] option[value=rect-pv-wide]'));
 const canvas=page.getByTestId('simulation-canvas'),play=page.locator('[data-testid="btn-play-pause"]:visible');
 const read=()=>canvas.evaluate(c=>JSON.parse(c.dataset.thermalRendered||'null'));
 const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
 const shot=async(id,tag)=>{const k=id+'-'+tag+'.png';photos[k]=digest(await page.screenshot({path:out+'/'+k}));};
 const open=async id=>{await selectPreset(page,id,true);await settle();};
 const fullscreen=async()=>{await page.getByTestId('btn-fullscreen-speech').click();await settle();};
 const exit=()=>page.getByTestId('btn-exit-fullscreen-speech').click();
 async function until(t){
  assert.equal(await play.getAttribute('aria-label'),'运行');await play.click();
  await page.waitForFunction(t=>{
   const s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.thermalRendered||'null');
   if(!s||s.t<t)return false;
   const p=[...document.querySelectorAll('[data-testid=btn-play-pause][aria-label=暂停]')].find(x=>x.getBoundingClientRect().width>0);
   if(!p)return false;p.click();return true;
  },t,{timeout:22000});
  await settle();return read();
 }
 for(const id of ['kinetic-md-300-maxwell','md-400-pollen','md-fast-sample']){
  await open(id);const init=await read();
  assert.equal(init.t,0);await fullscreen();
  const records=[sample(init,init)];
  for(const t of [1,2.5,4]){
   const s=sample(await until(t),init),p=records.at(-1);
   assert.ok(s.t>=t&&s.collisions>p.collisions&&s.impulse>p.impulse);
   if(init.brownianPollen)assert.ok(s.trail>1);
   s.intervalPressure=(s.impulse-p.impulse)/(4*init.boxSize*(s.t-p.t));assert.ok(s.intervalPressure>0);
   records.push(s);await shot(id,'t'+String(t).replace('.','p'));
  }
  rows[id]={mode:init.mode,records};await exit();
 }
 for(const [id,control,values] of [
  ['carnot-ideal-cycle','tHotK',[900,400]],
  ['carnot-crossed-reservoirs','tHotK',[450,500]],
  ['rect-pv-thermo-cycle','compressionRatioV2OverV1',[1.4,4]],
  ['rect-pv-wide','rectPressureRatio',[1.4,3.4]]
 ]){
  await open(id);const initial=checkCycle(await read()),records=[];
  await fullscreen();await shot(id,'default');await exit();
  const topPlay=page.locator('[data-testid="topbar"] [data-testid="btn-play-pause"]');
  assert.ok(await topPlay.isDisabled());
  for(const v of values){
   await page.getByTestId('param-slider-'+control).fill(String(v));await settle();
   const s=await read();close(s[control],v,1e-10);
   const r=checkCycle(s);records.push(r);
   if(!r.valid)assert.equal(await page.getByTestId('f02-efficiencyPct').count(),0);
   await fullscreen();await shot(id,control+'-'+String(v).replace('.','p'));await exit();
  }
  rows[id]={initial,control,values,records};
 }
 assert.deepEqual(pageErrors,[]);assert.deepEqual(external,[]);
} finally {
 fs.writeFileSync(out+'/report.json',JSON.stringify({source,build,browser:browser?.version(),rows,photos,pageErrors,external},null,2));
 await browser?.close();await new Promise(resolve=>server.close(resolve));
}
