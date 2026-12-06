import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from './visual-audit.mjs';

const model='thermo-piston-gas-laws',out='artifacts/requalification-f01-boundaries',dist='apps/web/dist';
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
const R=8.31446261815324,P0=101325;
const rows={},photos={},pageErrors=[],external=[];
let browser;
try {
 browser=await launchBrowser();
 const page=await browser.newPage({viewport:{width:1440,height:900},locale:'zh-CN',serviceWorkers:'block'});
 page.on('pageerror',e=>pageErrors.push(e.message));
 page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))external.push(r.url());});
 await page.goto(origin+'/PhysForge/?model='+model);
 await page.waitForFunction(()=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId==='thermo-piston-gas-laws'&&document.querySelector('[data-testid="preset-select"] option[value=pump-zero-stroke]'));
 const canvas=page.getByTestId('simulation-canvas');
 const play=page.locator('[data-testid="btn-play-pause"]:visible');
 const read=()=>canvas.evaluate(c=>JSON.parse(c.dataset.thermoRendered||'null'));
 const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
 const photo=async(id,tag)=>{const n=id+'-'+tag+'.png';photos[n]=digest(await page.screenshot({path:out+'/'+n}));};
 const open=async id=>{await selectPreset(page,id,true);await settle();};
 const fullscreen=async()=>{await page.getByTestId('btn-fullscreen-speech').click();await settle();};
 const exit=()=>page.getByTestId('btn-exit-fullscreen-speech').click();
 async function until(t) {
  assert.equal(await play.getAttribute('aria-label'),'运行');await play.click();
  await page.waitForFunction(t=>{
   const s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.thermoRendered||'null');
   if(!s||s.t<t)return false;
   const btn=[...document.querySelectorAll('[data-testid=btn-play-pause][aria-label=暂停]')].find(x=>x.getBoundingClientRect().width>0);
   if(!btn)return false;btn.click();return true;
  },t,{timeout:10000});
  await settle();return read();
 }
 for(const [id,heating] of [['cylinder-pin-detach',true],['cylinder-cooling-hit-pin',false]]){
  await open(id);const initial=await read();assert.equal(initial.t,0);
  const A=initial.pistonAreaCm2*1e-4,V=initial.pinVolumeL*1e-3,n=initial.molesN;
  const load=P0+initial.pistonMassKg*9.8/A,Tc=load*V/(n*R);
  const hit=Math.abs(Tc-initial.initialTempK)/initial.heatingRateKPerS;
  function physical(s) {
   const T=initial.initialTempK+(heating?1:-1)*Math.min(Math.abs(initial.targetTempK-initial.initialTempK),s.t*initial.heatingRateKPerS);
   const v=Math.max(V,n*R*T/load),p=n*R*T/v;
   close(s.temperatureK,T,1e-7);close(s.volumeL,1000*v,1e-7);close(s.pressureKPa,p/1000,1e-7);
   close(s.pinReactionN,Math.max(0,(load-p)*A),1e-7);close(s.workByGasJ,load*(v-initial.volumeL*.001),1e-7);
   close(s.molesN,n,1e-10);
  }
  await fullscreen();
  const before=await until(hit-.19);physical(before);
  assert.ok(before.t<hit&&before.events.length===0&&before.floating===Number(!heating),JSON.stringify({id,hit,before}));
  await photo(id,'pre-transition');
  const after=await until(hit+.09);physical(after);
  assert.ok(after.t>hit&&after.events.length===1&&after.floating===Number(heating));
  close(after.events[0].time,hit,1e-8);
  assert.ok(after.events[0].id.startsWith(heating?'detach-pin-':'hit-pin-'));
  assert.ok(after.events[0].metrics.bracketWidth<=1e-7);
  const [q]=after.pvHistory.filter(x=>Math.abs(x.vL-1000*V)<1e-9&&Math.abs(x.pKPa-load/1000)<1e-9);
  assert.ok(q,'PV corner lost');
  await photo(id,'post-transition');
  const finish=Math.abs(initial.targetTempK-initial.initialTempK)/initial.heatingRateKPerS;
  const terminal=await until(finish+.09);physical(terminal);
  close(terminal.temperatureK,initial.targetTempK,1e-8);assert.deepEqual(terminal.events,after.events);
  rows[id]={criticalTempK:Tc,analyticEventTime:hit,before,after,terminal};
  await exit();
 }
 function spill(s) {
  const sin=Math.sin(s.tubeTiltDeg*Math.PI/180),h0=s.mercuryCm,L=s.tubeLengthCm,L0=Math.min(30,L-h0-2);
  const unspilled=L0/(1+h0*sin/76)+h0;
  const shouldSpill=unspilled>L+1e-10;
  assert.equal(s.overflowed,Number(shouldSpill));close(s.outerTime,0,0);
  let h=h0;
  if(shouldSpill){
   // Closed root independent of iterative engine. Rationalize the small root.
   const b=1-L*sin/76,disc=b*b-4*(sin/76)*(L0-L);
   h=2*(L-L0)/(b+Math.sqrt(disc));
   close(s.airColumnCm,L-h,1e-8);
  }else close(s.airColumnCm,L0/(1+h*sin/76),1e-8);
  close(s.mercuryColumnCm,h,1e-8);close(s.spilledMercuryCm,h0-h,1e-8);
  close(s.pressureKPa,P0*(1+h*sin/76)/1000,1e-8);
  close(s.molesN,P0*L0*.01*s.pistonAreaCm2*1e-4/(R*s.targetTempK),1e-10);
  return shouldSpill;
 }
 async function setSlider(key,v) {
  const slider=page.getByTestId('param-slider-'+key);
  await slider.fill(String(v));await settle();return read();
 }
 const policy=async()=>assert.ok(await play.isDisabled());
 for(const id of ['mercury-tube-inverted-spill','mercury-spill-conserved','mercury-horizontal-reference']){
  await open(id);const d=await read();spill(d);await policy();
  await fullscreen();await photo(id,'default');await exit();
  const L=d.tubeLengthCm,h=d.mercuryCm,L0=d.referenceAirCm;
  const x=(L0/(L-h)-1)*76/h;
  const edge=x>=-1?180/Math.PI*Math.asin(x):null;
  const checks=[];
  const step=Number(await page.getByTestId('param-slider-tubeTiltDeg').getAttribute('step'));
  assert.ok(step>0);
  for(const a of edge!==null?[Math.floor(edge/step)*step+step,Math.ceil(edge/step)*step-step,0]:[-90,0]){
   const s=await setSlider('tubeTiltDeg',a);close(s.tubeTiltDeg,a,0);spill(s);checks.push(s);
   if(checks.length<=2){await fullscreen();await photo(id,'scan-'+checks.length);await exit();}
  }
  if(edge!==null){assert.equal(checks[0].overflowed,0);assert.equal(checks[1].overflowed,1);}
  else assert.ok(checks.every(s=>!s.overflowed));
  close(checks.at(-1).molesN,d.molesN,1e-10);
  rows[id]={analyticBoundaryDeg:edge,initial:d,checks};
 }
 function pump(s) {
  const V=s.tankVolumeL*.001,dV=s.pumpDeltaVL*.001,k=s.pumpStrokesK;
  assert.equal(s.pumpStages.length,k+1);assert.equal(s.completedStrokes,k);close(s.outerTime,0,0);
  let prev=P0*V/(R*s.targetTempK);
  for(const [i,e] of s.pumpStages.entries()){
   const p=P0*(s.pumpDirection==='extract'?(V/(V+dV))**i:1+i*dV/V);
   const n=p*V/(R*s.targetTempK);
   assert.equal(e.k,i);close(e.pressurePa,p,1e-7);close(e.volumeM3,V,1e-10);
   close(e.molesN,n,1e-10);close(e.deltaMolesN,n-prev,1e-10);prev=n;
  }
  close(s.molesN,prev,1e-10);close(s.pressureKPa,s.pumpStages.at(-1).pressurePa/1000,1e-8);
  assert.ok(!('workByGasJ' in s));
 }
 for(const id of ['vacuum-pump-boyle-strokes','pump-injection-stages','pump-zero-stroke']){
  await open(id);const d=await read();pump(d);await policy();await fullscreen();await photo(id,'default');await exit();
  const checks=[];
  for(const k of (id==='pump-zero-stroke'?[1,0]:[10,0])){
   const s=await setSlider('pumpStrokesK',k);assert.equal(s.pumpStrokesK,k);pump(s);checks.push(s);
   await fullscreen();await photo(id,'strokes-'+k);await exit();
  }
  rows[id]={initial:d,checks};
 }
 assert.deepEqual(pageErrors,[]);assert.deepEqual(external,[]);
} finally {
 fs.writeFileSync(out+'/report.json',JSON.stringify({source,build,browser:browser?.version(),rows,photos,pageErrors,external},null,2));
 await browser?.close();await new Promise(resolve=>server.close(resolve));
}
