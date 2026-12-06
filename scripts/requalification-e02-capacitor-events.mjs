import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from './visual-audit.mjs';

const model='em-capacitor-millikan',out='artifacts/requalification-e02-capacitor-events',dist='apps/web/dist';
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
const staticCases=[
 ['open-switch-distance-invariant',.4,[['distanceMm',12],['distanceMm',36],['dielectricEr',2]],'top'],
 ['closed-switch-const-u',.5,[['distanceMm',12],['areaRatioS',.6],['dielectricEr',4]],'none'],
 ['top-plate-grounded-potential',.3,[['distanceMm',34],['areaRatioS',.5],['dielectricEr',3]],'bottom'],
 ['capacitor-reversed-polarity',.4,[['sourceVoltageU0',0],['sourceVoltageU0',220],['areaRatioS',.65]],'top'],
 ['capacitor-reference-double-gap',.25,[['distanceMm',20],['distanceMm',40],['areaRatioS',.5]],'none']
];
const dynamicCases=[
 ['millikan-oil-drop-balance',[[200,6,.67],[180,6,null],[220,6,null]]],
 ['millikan-free-fall',[[0,0,null],[0,7,null]]],
 ['millikan-rise-contact',[[400,0,null],[400,7,null]]]
];
const near=(a,b,e=2e-7)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=e*Math.max(1,Math.abs(b)),JSON.stringify({a,b,e}));
const staticTruth=(s,f,ref)=>{
 const D=s.distanceMm/1000,C=8.8541878128e-12*.04*s.areaRatioS*s.dielectricEr/D;
 const Q=s.switchMode==='open-const-q'?ref:C*s.sourceVoltageU0,V=Q/C;
 const low=s.groundMode==='bottom'?0:s.groundMode==='top'?-V:-V/2;
 near(s.capacitancePF,C*1e12);near(s.chargeNC,Q*1e9);near(s.voltageV,V);near(s.fieldEy,-V/D);near(s.fieldE,Math.abs(V/D));
 near(s.phiBottomV,low);near(s.phiTopV,low+V);near(s.phiPV,low+V*f);
 near(s.storedEnergyUJ,.5*Q*V*1e6);
 if(s.switchMode==='open-const-q')near(s.referenceChargeNC,ref*1e9);else assert.ok(!('referenceChargeNC'in s));
};
const results={},photos={},errors=[],external=[];
let browser;
try{
 browser=await launchBrowser();
 const page=await browser.newPage({viewport:{width:1920,height:1080},locale:'zh-CN',serviceWorkers:'block'});
 page.on('pageerror',e=>errors.push(e.message));
 page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))external.push(r.url());});
 await page.goto(origin+'/PhysForge/?model='+model);
 await page.waitForFunction(()=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId==='em-capacitor-millikan');
 const play=page.locator('[data-testid=topbar] [data-testid=btn-play-pause]');
 const cv=page.getByTestId('simulation-canvas'),read=async()=>JSON.parse(await cv.getAttribute('data-capacitor-rendered'));
 const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
 const select=async id=>{await selectPreset(page,id,true);await settle();assert.equal((await read()).t,0);};
 const photo=async n=>{photos[n+'.png']=digest(await page.screenshot({path:out+'/'+n+'.png'}));};
 const pair=async(id,s)=>{
  await photo(id+'-bench');await page.getByTestId('btn-fullscreen-speech').click();await settle();
  assert.deepEqual(await read(),s);
  await photo(id+'-full');await page.getByTestId('btn-exit-fullscreen-speech').click();await settle();
  assert.deepEqual(await read(),s);
 };
 const advanced=page.locator('details').filter({has:page.locator('summary').filter({hasText:'更多参数与图层'})});
 const visible=async locator=>{if(!await locator.isVisible()&&(await advanced.getAttribute('open'))===null)await advanced.locator('summary').click();return locator;};
 const slide=async(key,value)=>{
  await (await visible(page.getByTestId('param-slider-'+key))).fill(String(value));await settle();const s=await read();
  if(key in s)near(s[key],value);return s;
 };
 for(const [id,frac,changes,ground] of staticCases){
  await select(id);
  const first=await read(),ref=8.8541878128e-12*.04/.02*200,states=[first];
  staticTruth(first,frac,ref);assert.ok(!('dropHeightMm'in first));
  for(const [key,value] of changes){const s=await slide(key,value);staticTruth(s,frac,ref);states.push(s);}
  await (await visible(page.locator('#param-groundMode'))).selectOption(ground);await settle();
  const g=await read();assert.equal(g.groundMode,ground);staticTruth(g,frac,ref);
  for(const k of ['voltageV','chargeNC','capacitancePF','fieldEy','storedEnergyUJ'])near(g[k],states.at(-1)[k]);
  assert.notEqual(g.phiPV,states.at(-1).phiPV);
  await pair(id+'-adjusted',g);
  await select(id);assert.deepEqual(await read(),first);
  results[id]={states,g};
 }
 for(const [id,variants] of dynamicCases){
  const reports=[];
  for(const [U,b,duration] of variants){
   await select(id);if((await read()).sourceVoltageU0!==U)await slide('sourceVoltageU0',U);
   await slide('stokesDrag',b);
   const initial=await read();staticTruth(initial,id==='millikan-oil-drop-balance'?.5:.4,0);const d=initial.distanceMm/1000;
   const accel=9.8*(U/(d*10000)-1),truth=t=>{
    const Av=b?(1-Math.exp(-b*t))/b:t;
    return [d/2+accel*(b?(t-Av)/b:t*t/2),accel*Av];
   };
   let stop=duration;
   if(stop===null){
    let l=0,r=3;const wall=accel>0?d:0;assert.ok((truth(l)[0]-wall)*(truth(r)[0]-wall)<0);
    for(let j=0;j<70;j++){const mid=(l+r)/2;if((truth(mid)[0]-wall)*accel>=0)r=mid;else l=mid;}
    stop=(l+r)/2;
   }
   const expand=page.getByTestId('btn-expand-oscilloscope');if(await expand.isVisible())await expand.click();
   await page.evaluate(()=>{cancelAnimationFrame(window.pfCapTick);window.pfCapTrace=[];const sample=()=>{
    const s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.capacitorRendered||'null'),v=window.pfCapTrace;
    if(s&&s.t>(v.at(-1)?.t??-1))v.push(s);window.pfCapTick=requestAnimationFrame(sample);};sample();});
   await play.click();
   await page.waitForFunction(([tc,fixed])=>{const s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.capacitorRendered||'null');return fixed?s?.t>=tc:s?.terminal===1;},[stop,duration!==null]);
   if(duration!==null)await play.click();
   await page.waitForFunction(()=>{const s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.capacitorRendered||'null');return s&&Math.abs(s.t-Number(document.querySelector('[data-testid=capacitor-readouts]')?.dataset.sampleTime))<1e-9&&Math.abs(s.t-Number(document.querySelector('[data-testid=uplot-container]')?.dataset.lastSampleT))<1e-9;});
   const last=await read();
   const trace=await page.evaluate(()=>{cancelAnimationFrame(window.pfCapTick);return window.pfCapTrace;});
   assert.ok(trace.length>=3);assert.equal(trace[0].t,0);
   for(const s of [...trace,last]){
    const [y,v]=truth(s.t);near(s.dropHeightMm,1000*y);near(s.dropVyMmS,1000*v);near(s.dropAcceleration,accel-b*v);
    assert.ok(s.dropHeightMm>=0&&s.dropHeightMm<=d*1000);near(s.dropElectricForceN/s.dropMassKg-9.8,accel);
   }
   const previous=trace.filter(x=>!x.terminal).at(-1);
   if(duration===null){
    near(last.t,stop,1e-7);assert.equal(last.dropContact,Math.sign(accel));assert.ok(previous&&previous.t<stop);assert.equal(last.terminal,1);
    await page.getByTestId('btn-step').click();await settle();assert.deepEqual(await read(),last);
   }else{assert.equal(last.terminal,0);near(last.dropHeightMm,10);near(last.dropVyMmS,0);}
   await pair(id+'-'+U+'V-'+b+'drag',last);
   reports.push({U,b,trace,last,analyticStop:stop,previousNonterminal:previous?.t});
  }
  results[id]=reports;
 }
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 fs.writeFileSync(out+'/report.json',JSON.stringify({source,build,results,photos,errors,external},null,2)+'\n');
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
