import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from './visual-audit.mjs';

const out='artifacts/requalification-lab-controls',dist='apps/web/dist';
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
// Classroom measurements: independent fit, finite-meter loading and
// quantization brackets using actual controls (not state-store injection).
const rows={},photos={},pageErrors=[],external=[];
let browser;
try{
 browser=await launchBrowser();
 const page=await browser.newPage({viewport:{width:1440,height:900},locale:'zh-CN',serviceWorkers:'block'});
 page.on('pageerror',e=>pageErrors.push(e.message));
 page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))external.push(r.url());});
 const canvas=page.getByTestId('simulation-canvas');
 const read=key=>canvas.evaluate((c,key)=>JSON.parse(c.dataset[key]||'null'),key);
 const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
 const shot=async n=>{const f=n+'.png';photos[f]=digest(await page.screenshot({path:out+'/'+f}));};
 async function model(id,preset){
  await page.goto(origin+'/PhysForge/?model='+id);
  await page.waitForFunction(([id,preset])=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===id&&
    [...document.querySelectorAll('[data-testid=preset-select] option')].some(e=>e.value===preset),[id,preset]);
 }
 async function control(key,value){
  const input=page.locator('#param-'+key);
  if(!await input.isVisible()){
   const d=page.locator('details').filter({has:input});
   if(await d.count()&&!await d.evaluate(e=>e.open))await d.locator('summary').click();
  }
  if(typeof value==='number'){
   await input.fill(String(value));close(Number(await input.inputValue()),value,1e-8);
  }else{
   await input.selectOption(value);assert.equal(await input.inputValue(),value);
  }
  await settle();
 }
 async function image(id,label,key,studio){
  await page.getByTestId('btn-fullscreen-speech').click();await settle();
  const fullscreen=await read(key);
  if(key==='mechanicsErrorRendered'){
   for(const f of ['aTrue','aDiff','fitA','fitF','rSquared'])close(fullscreen[f],studio[f],1e-10);
  }else{
   for(const f of ['mode','emf','half','bulb','instrument'])assert.deepEqual(fullscreen[f],studio[f]);
  }
  await shot(id+'-'+label);await page.getByTestId('btn-exit-fullscreen-speech').click();
 }
 const mech='mechanicsErrorRendered';
 const ids=['af-under-compensated-f-intercept','af-over-compensated-a-intercept','af-heavy-hanger-bend','af-ideal-compensated-origin'];
 await model('exp-mechanics-error-lab',ids[0]);
 function compare(q){
  const bias=q.M*9.8*Math.sin(q.theta*Math.PI/180)-q.f;
  close(q.aTrue,(q.m*9.8+bias)/(q.M+q.m),1e-9);close(q.analyticA,bias/q.M,1e-9);close(q.analyticF,-bias,1e-9);
  const n=q.curve.length,S=k=>q.curve.reduce((a,p)=>a+k(p),0);
  const mx=S(p=>p.fAppN)/n,my=S(p=>p.aMeasured)/n;
  const slope=(S(p=>p.fAppN*p.aMeasured)-n*mx*my)/(S(p=>p.fAppN**2)-n*mx**2);
  const b=my-slope*mx;
  close(q.fitA,b,1e-9);close(q.fitF,-b/slope,1e-9);
  const sse=S(p=>(p.aMeasured-b-slope*p.fAppN)**2),sst=S(p=>(p.aMeasured-my)**2);
  close(q.rSquared,1-sse/sst,1e-9);
  for(const p of q.curve)close(p.aAnalytic,(p.fAppN+bias)/(q.M+p.fAppN/9.8),1e-9);
  const dots=q.rawDots;assert.equal(dots.length,7);
  close(.01*(dots[6].posCm-2*dots[3].posCm+dots[0].posCm)/.09,q.aDiff,1e-9);
 }
 for(const id of ids){
  await selectPreset(page,id,true);await settle();
  const ideal=await read(mech);compare(ideal);
  if(id.includes('under-compensated'))assert.ok(ideal.analyticF>0&&ideal.analyticA<0);
  if(id.includes('over-compensated'))assert.ok(ideal.analyticF<0&&ideal.analyticA>0);
  if(id.includes('ideal'))close(ideal.analyticA,0,1e-10);
  if(id.includes('heavy')){
   const c=ideal.curve;
   assert.ok((c.at(-1).aAnalytic-c.at(-2).aAnalytic)/(c.at(-1).fAppN-c.at(-2).fAppN)<
     (c[1].aAnalytic-c[0].aAnalytic)/(c[1].fAppN-c[0].fAppN));
  }
  await control('readingNoiseMm',.35);await control('seed',27183);
  const a=await read(mech);compare(a);
  await control('seed',27184);const b=await read(mech);compare(b);
  await control('seed',27183);const again=await read(mech);compare(again);
  assert.notDeepEqual(a.rawDots,b.rawDots);assert.deepEqual(a.rawDots,again.rawDots);
  assert.notEqual(a.aDiff,b.aDiff);close(a.aTrue,b.aTrue,1e-10);
  await image(id,'seeded-fit',mech,again);
  rows[id]={default:{aTrue:ideal.aTrue,analyticA:ideal.analyticA,analyticF:ideal.analyticF},seeded:[a,b,again].map(x=>({aTrue:x.aTrue,aDiff:x.aDiff,fitA:x.fitA,fitF:x.fitF,rSquared:x.rSquared,dots:x.rawDots}))};
 }
 const elec='electricalErrorRendered',eid=['emf-voltmeter-across-source','half-bias-rg-bias','bulb-divider-vs-limit','caliper-micrometer-drill'];
 await model('exp-electrical-error-lab',eid[0]);
 await selectPreset(page,eid[0],true);await control('rVoltmeterOhm',70);await control('rAmmeterOhm',1.95);
 const emf=[];
 for(const wiring of ['voltmeter-across-source','ammeter-in-series']){
  await control('emfWiring',wiring);const q=await read(elec);assert.equal(q.emfWiring,wiring);
  close(q.rV,70,1e-9);close(q.rA,1.95,1e-9);
  const outer=wiring==='voltmeter-across-source';
  close(q.emf.eFittedV,outer?q.E*q.rV/(q.rV+q.r):q.E,1e-8);
  close(q.emf.rFittedOhm,outer?q.r*q.rV/(q.rV+q.r):q.r+q.rA,1e-8);
  for(const x of q.emf.uiCurve)close(x.voltageV,outer?q.E-q.r*(x.currentA+x.voltageV/q.rV):q.E-(q.r+q.rA)*x.currentA,1e-8);
  emf.push(q.emf);await image(eid[0],wiring,elec,q);
 }
 rows[eid[0]]=emf;
 await selectPreset(page,eid[1],true);await control('rgTrueOhm',200);
 const half=[];
 for(const E of [4.5,10.5]){
  await control('halfBiasSupplyV',E);const q=await read(elec),h=q.half;
  const test=h.rSeriesR1Ohm*h.rgTrueOhm/(h.rSeriesR1Ohm+h.rgTrueOhm),p=h.rgTrueOhm*test/(h.rgTrueOhm+test);
  close(h.rgMeasuredOhm,test,1e-8);
  close(E*p/(h.rSeriesR1Ohm+p)/h.rgTrueOhm,.5*E/(h.rSeriesR1Ohm+h.rgTrueOhm),1e-10);
  half.push({supply:E,...h});await image(eid[1],'supply-'+E,elec,q);
 }
 assert.ok(half[1].biasRelativeErr<half[0].biasRelativeErr);
 rows[eid[1]]=half;
 await selectPreset(page,eid[2],true);await control('rheostatTapFrac',.65);
 const bulb=[];
 for(const wiring of ['voltage-divider','current-limit']){
  await control('bulbWiring',wiring);const q=await read(elec),U=q.bulb.voltageV,I=q.bulb.currentA;
  close(q.bulb.tap,.65,1e-9);close(I,.14*U*(U+1e-6)**(-.38),1e-7);
  if(wiring==='voltage-divider')close((q.E-U)/(.35*q.R)-U/(.65*q.R),I,1e-6);
  else close(q.E-U,I*.35*q.R,1e-6);
  bulb.push({wiring,U,I});await image(eid[2],wiring,elec,q);
 }
 assert.ok(bulb[1].U>bulb[0].U);
 rows[eid[2]]=bulb;
 await selectPreset(page,eid[3],true);await control('vernierDivisions','50');
 const instruments=[];
 for(const [v,m,wantV,wantM] of [[12.989,5.994,12.98,5.99],[12.991,5.996,13,6]]){
  await control('targetVernierMm',v);await control('targetMicrometerMm',m);const q=await read(elec),d=q.instrument;
  close(d.vernierReadoutMm,wantV,1e-9);close(d.microReadoutMm,wantM,1e-9);
  assert.equal(d.vernierMainMm,Math.floor(wantV));assert.equal(d.microFixedHalfMmCount,Math.floor(wantM*2));
  instruments.push({v,m,...d});await image(eid[3],'boundary-'+v,elec,q);
 }
 rows[eid[3]]=instruments;
 assert.deepEqual(pageErrors,[]);assert.deepEqual(external,[]);
}finally{
 fs.writeFileSync(out+'/report.json',JSON.stringify({source,build,browser:browser?.version(),rows,photos,pageErrors,external},null,2));
 await browser?.close();await new Promise(resolve=>server.close(resolve));
}
