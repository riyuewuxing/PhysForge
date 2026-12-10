import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from '../../../../scripts/visual-audit.mjs';

const model='wave-2d-ripple-fdtd',stock='fdtd-overlap-invalid',out=path.resolve('artifacts/p01-w02-continuation');
const report={product:process.env.P01_PRODUCT,probe:process.env.GITHUB_SHA,run:process.env.GITHUB_RUN_ID,
  scope:'Boundary-rejection, resume, real arriving-wave and averaging, then pause/reset at both original hosts; no new build or formal requalification',rows:[],comparisons:[],errors:[],originals:[]};
const sha=b=>createHash('sha256').update(b).digest('hex');
const save=()=>fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
const web=await startDistServer(),browser=await launchBrowser();report.browser=browser.version();
async function shot(p,n){const file=n+'.png',bytes=await p.screenshot({path:path.join(out,file)});report.originals.push({file,sha256:sha(bytes),bytes:bytes.length});}
function verifyState(x,d,valid){
 assert.equal(x.slitWidthCells,20);assert.equal(x.slitSepCells,d);assert.equal(x.geometryValid,Number(valid));
 assert.equal(x.geometry.apertures.length,valid?2:0);
 if(!valid){assert.deepEqual([x.outerTime,x.fieldTime,x.stepsRun,x.screenAverageSamples],[0,0,0,0]);assert.ok(x.screenField.every(v=>v===0));}
}
const close=(x,y,t=1e-8)=>assert.ok(Number.isFinite(x)&&Math.abs(x-y)<=t,JSON.stringify({x,y,t}));
for(const off of [false,true]){
 const tag=off?'file':'web',id=off?'sf-canvas':'simulation-canvas',param=(off?'sf-param-':'param-slider-')+'slitSepCells';
 const ctx=await browser.newContext({viewport:{width:1024,height:571},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',offline:off,recordVideo:{dir:path.join(out,'raw-recordings'),size:{width:1024,height:571}}});
 const p=await ctx.newPage(),err=[],ext=[];p.setDefaultTimeout(12000);
 p.on('pageerror',e=>err.push(e.message));p.on('request',r=>{const u=r.url();if(/^https?:/.test(u)&&(off||new URL(u).origin!==web.origin))ext.push(u);});
 await ctx.route('**/*',r=>{const u=r.request().url();return /^https?:/.test(u)&&(off||new URL(u).origin!==web.origin)?r.abort():r.continue();});
 const canvas=p.getByTestId(id);
 const state=()=>canvas.evaluate(e=>JSON.parse(e.dataset.rippleRendered));
 const dAt=(d,t)=>p.waitForFunction(({id,d,t})=>{const q=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.rippleRendered||'null');return q?.slitSepCells===d&&(t===undefined||q.fieldTime===t);},{id,d,t});
 const btn=off?p.getByTestId('sf-play-pause'):p.getByTestId('topbar').getByTestId('btn-play-pause');
 const reset=off?p.getByRole('button',{name:'复位',exact:true}):p.getByTestId('topbar').getByTestId('btn-reset');
 let trace=[];
 try{
   const url=off?pathToFileURL(path.join(out,stock+'.html')).href:web.origin+'/PhysForge/?model='+model+'&preset='+stock;
   await p.goto(url,{waitUntil:'domcontentloaded'});
   if(off){assert.equal(await p.evaluate(()=>navigator.onLine),false);assert.equal(await p.evaluate(()=>location.protocol),'file:');}
   else{await p.waitForFunction(model=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===model,model);await p.getByTestId('preset-select').selectOption(stock);}
   await p.evaluate(()=>document.fonts.ready.then(()=>true));
   await dAt(14,0);verifyState(await state(),14,false);
   if(off){
     const toggle=p.getByTestId('sf-toggle-parameters');if(await toggle.getAttribute('aria-expanded')!=='true')await toggle.click();
   }else if(!await p.getByTestId('right-control-panel').isVisible()){
     await p.getByTestId('btn-tools-menu').click();await p.getByTestId('btn-tools-parameter-panel').click();
   }
   const details=p.locator('details').filter({hasText:'更多参数与图层'}).first();
   if(await details.count()&&!(await details.evaluate(e=>e.open)))await details.locator('summary').click();
   const dInput=p.getByTestId(param);
   await dInput.waitFor({state:'visible'});
   await p.evaluate(param=>{
     window._p01W02Inputs=[];
     for(const t of ['input','click'])addEventListener(t,e=>{
       const x=e.target?.closest?.('[data-testid]'),id=x?.getAttribute('data-testid');
       if(id===param||id==='btn-play-pause'||id==='sf-play-pause'||id==='btn-reset'){
         window._p01W02Inputs.push({t,id,value:Number(x.value)||null,trusted:e.isTrusted});
       }
     },true);
   },param);
   for(const d of [16,18,20]){await dInput.press('ArrowRight');await dAt(d,0);}
   const equal=await state();verifyState(equal,20,false);
   const disabledBefore=await btn.isDisabled();if(!disabledBefore)await btn.click();
   await p.waitForTimeout(540);verifyState(await state(),20,false);await shot(p,tag+'-touching-no-field');
   await dInput.press('ArrowRight');await dAt(22,0);
   const valid=await state();verifyState(valid,22,true);assert.equal(valid.stepsRun,0);
   assert.equal(valid.geometry.apertures[1].firstJ-valid.geometry.apertures[0].lastJ-1,2);
   assert.deepEqual(valid.geometry.apertures.map(a=>a.widthCells),[20,20]);
   assert.ok(valid.screenField.every(v=>v===0));assert.ok(!await btn.isDisabled());
   if(off){const toggle=p.getByTestId('sf-toggle-parameters');if(await toggle.getAttribute('aria-expanded')==='true')await toggle.click();}
   else if(await p.getByTestId('right-control-panel').isVisible())await p.getByTestId('btn-close-parameter-panel').click();
   await canvas.scrollIntoViewIfNeeded();await shot(p,tag+'-restored-no-stale-field');
   await canvas.evaluate(e=>{
     window._p01W02=[];let step=-1;
     const add=()=>{
       const q=JSON.parse(e.dataset.rippleRendered||'null');
       if(!q||q.stepsRun===step)return;
       step=q.stepsRun;window._p01W02.push({paintMs:performance.now(),steps:step,t:q.outerTime,f:q.fieldTime,lag:q.fieldLag,dt:q.solverDt,
         amp:q.maxAmplitude,avg:q.screenAverageSamples,peak:q.peakScreenIntensity??0,field:q.screenField,intensity:q.screenIntensity});
     };
     const o=new MutationObserver(add);o.observe(e,{attributes:true,attributeFilter:['data-ripple-rendered']});add();window._p01W02Watch=o;
   });
   await btn.click();
   await p.waitForFunction(id=>{const q=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.rippleRendered||'null');return q?.screenAverageSamples>=70&&q?.peakScreenIntensity>0;},id,{timeout:36000});
   await btn.click();const live=await state();verifyState(live,22,true);
   await p.waitForTimeout(290);const still=await state();close(still.fieldTime,live.fieldTime,1e-12);assert.deepEqual(live.screenField,still.screenField);
   trace=await p.evaluate(()=>{window._p01W02Watch.disconnect();return window._p01W02;});
   const causal=trace.filter(p=>p.steps>=1&&p.steps<178-22);
   assert.ok(causal.length>=3,'actual rendered arrivals must include a pre-receiver causal period');
   assert.ok(causal.every(x=>x.field.every(v=>v===0)&&x.avg===0),'local stencil cannot jump 156 columns before 156 updates');
   const finite=trace.every(r=>r.field.every(Number.isFinite)&&r.intensity.every(v=>Number.isFinite(v)&&v>=0));
   assert.ok(finite&&trace.length>=100,'require real distinct painted physics frames, not rAF count');
   for(let i=0;i<trace.length;i++){
      const x=trace[i];close(x.f,x.steps*x.dt,1e-10);assert.ok(x.lag>=-1e-9&&x.lag<=x.dt+1e-9);
      if(i){assert.ok(x.steps>trace[i-1].steps);assert.ok(x.t>trace[i-1].t);assert.ok(x.avg>=trace[i-1].avg);}
   }
   const arrivals=trace.filter(x=>x.field.some(v=>Math.abs(v)>1e-5)),averaged=trace.filter(x=>x.avg>0);
   assert.ok(arrivals.length>4&&averaged.length>=5,'real sample changes and a sustained post-arrival average');
   assert.ok(new Set(arrivals.map(r=>JSON.stringify(r.field))).size>4);
   assert.ok(averaged[0].f+live.solverDt>=live.averageStartTime);
   assert.ok(live.peakScreenIntensity>0&&live.maxAmplitude>0);
   close(live.courantNumber,live.waveSpeed*live.solverDt/.05);
   await shot(p,tag+'-paused-live-receiver');
   await reset.click();await dAt(22,0);
   const restored=await state();verifyState(restored,22,true);
   assert.equal(restored.stepsRun,0);assert.equal(restored.screenAverageSamples,0);assert.ok(restored.screenField.every(v=>v===0));
   const actions=await p.evaluate(()=>window._p01W02Inputs);
   assert.deepEqual(actions.filter(x=>x.id===param&&x.t==='input').map(x=>[x.value,x.trusted]),[[16,true],[18,true],[20,true],[22,true]]);
   assert.ok(actions.filter(x=>x.t==='click'&&/play.pause/.test(x.id)&&x.trusted).length>=2);
   await shot(p,tag+'-reset-clean-receiver');assert.deepEqual(err,[]);assert.deepEqual(ext,[]);
   const data={tag,status:'PASS_SCOPED',invalidUiDisabled:disabledBefore,prospectiveAutoplayRejected:!disabledBefore,
      sourcePort:{sourceI:22,screenI:178},firstMeaningful:{step:arrivals[0].steps,time:arrivals[0].f},samples:trace.length,preReceiverPaints:causal.length,averagedPaints:averaged.length,
      live:{t:live.fieldTime,step:live.stepsRun,avg:live.screenAverageSamples,peak:live.peakScreenIntensity,cutoff:live.averageStartTime,amplitude:live.maxAmplitude},actions};
   fs.writeFileSync(path.join(out,tag+'-actual-canvas-samples.json'),JSON.stringify(trace));
   report.rows.push(data);
 }catch(e){report.errors.push({tag,error:String(e?.stack??e),pageErrors:err,external:ext});
   try{await shot(p,tag+'-hold');}catch{}
   try{trace=await p.evaluate(()=>window._p01W02??[]);fs.writeFileSync(path.join(out,tag+'-actual-canvas-samples.json'),JSON.stringify(trace));}catch{}
 }finally{
   const video=p.video();await ctx.close();
   if(video){const f=await video.path();const bytes=fs.readFileSync(f),file=tag+'-native-browser.webm';fs.renameSync(f,path.join(out,file));report.originals.push({file,sha256:sha(bytes),bytes:bytes.length});}
   save();
 }
}
if(report.rows.length===2){
 const A=JSON.parse(fs.readFileSync(path.join(out,'web-actual-canvas-samples.json'))),B=JSON.parse(fs.readFileSync(path.join(out,'file-actual-canvas-samples.json')));
 const rb=new Map(B.map(r=>[r.steps,r]));
 for(const a of A){
   const b=rb.get(a.steps);
   if(!b||a.f<.7)continue;
   assert.deepEqual(a.field,b.field,'same actual step must be identical across hosts');
   assert.deepEqual(a.intensity,b.intensity);report.comparisons.push({step:a.steps,t:a.f,avg:a.avg});
 }
}
await browser.close();await new Promise(r=>web.server.close(r));save();
console.log(JSON.stringify({rows:report.rows,common:report.comparisons.length,errors:report.errors},null,2));
assert.equal(report.rows.length,2);assert.deepEqual(report.errors,[]);
