import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {launchBrowser,startDistServer} from '../../../../scripts/visual-audit.mjs';

const cases=[["em-induction-double-rod",[["double-rod-momentum-conservation","resistorR",1.5,0.1],["double-rod-constant-force","resistorR",1.5,0.1],["unequal-double-rod-momentum","resistorR",1.5,0.1]]],["em-electrostatic-field",[["equal-same-sign-charges","v0y",-0.3,0.1],["uniform-three-point-trisection","testChargeRatio",0.3,0.1],["uniform-reordered-potential","testChargeRatio",0.3,0.1],["uniform-equal-potential","testChargeRatio",0.3,0.1]]],["em-wireframe-rotation",[["rotating-rod-cutting","resistanceR",0.5,0.1]]],["em-eddy-vortex-field",[["outer-region-1overr-decay","bField0",0.5,0.1],["outer-region-1overr-decay","particleInitRadius",1.25,0.05]]],["optics-wave-interference",[["air-wedge-flat-fringes","wavelengthNm",589,1],["air-wedge-concave-defect","wavelengthNm",532,1],["newtons-rings-standard","wavelengthNm",589,1]]]];
const output=path.resolve('artifacts/p01-rational');
const paint={'em-induction-double-rod':'inductionRendered','em-electrostatic-field':'electroRendered','em-wireframe-rotation':'wireRendered','em-eddy-vortex-field':'eddyRendered','optics-wave-interference':'waveOpticsRendered'};
const expected=cases.reduce((n,x)=>n+x[1].length,0)*2;
const result={scope:'five owner models, 13 exact finite-decimal stock parameters on each host, supplemental not new formal qualifiers',source:process.env.P01_PRODUCT,overlay:process.env.P03_SDK,probe:process.env.GITHUB_SHA,run:process.env.GITHUB_RUN_ID,rows:[],errors:[],images:[]};
const save=()=>fs.writeFileSync(path.join(output,'browser.json'),JSON.stringify(result,null,2)+'\n');
const web=await startDistServer(),browser=await launchBrowser();result.browser=browser.version();
const close=(v,w,t=1e-7)=>assert.ok(Number.isFinite(v)&&Math.abs(v-w)<=t,JSON.stringify({v,w,t}));
async function shot(page,label){
 const file=label+'.png',b=await page.screenshot({path:path.join(output,file)});
 result.images.push({file,bytes:b.length,sha256:createHash('sha256').update(b).digest('hex')});
}
function exactGrid(q,value,step) {
 close(q.value,value);close(q.step,step);assert.equal(q.stepMismatch,false);assert.equal(q.valid,true);
}
function oracle(model,preset,key,value,r){
 if(model==='em-induction-double-rod'){
   const i=r.magneticB*(r.railWidth*r.v1-(preset==='unequal-double-rod-momentum'?.6:r.railWidth)*r.v2)/(value+.5+.5);
   close(r.current,i);return {t:r.t,current:r.current,predictedCurrent:i};
 }
 if(model==='em-electrostatic-field'){
   if(key==='v0y'){close(r.vy,value);return {vy:r.vy};}
   close(r.testChargeRatio,value);
   if(preset==='uniform-equal-potential'){close(r.Ex,0);close(r.Ey,0);}
   return {chargeRatio:r.testChargeRatio,Ex:r.Ex,Ey:r.Ey};
 }
 if(model==='em-wireframe-rotation'){
   const emf=.5*r.magneticB*r.loopSizeL*r.loopSizeL*r.omegaRadS;
   close(r.emfV,emf);close(r.currentA,emf/value);return {emf:r.emfV,current:r.currentA};
 }
 if(model==='em-eddy-vortex-field'){
   close(r.inCore,0);close(r.bLocal,0);
   if(key==='bField0')close(r.bCurrent,value);else close(r.particleRadius,value);
   close(r.eVortexMag,Math.abs(r.bDotRate)*r.cylinderRadiusR**2/(2*r.particleRadius));
   return {B0:r.bCurrent,r0:r.particleRadius,localB:r.bLocal,outerE:r.eVortexMag};
 }
 close(r.wavelengthNm,value);
 if(r.mode==='thin-film-wedge'){
   const m=value*1e-9/(2*r.refractiveIndexN2*Math.tan(r.wedgeAngleDeg*Math.PI/180));
   close(r.fringeSpacingM,m,1e-11);return {lambda:value,fringeM:r.fringeSpacingM};
 }
 assert.equal(r.mode,'newtons-rings');
 const h=value*1e-9/((r.halfWaveLoss?2:4)*r.refractiveIndexN2);
 close(r.firstDarkRadiusM,Math.sqrt(h*(2*r.lensRadiusR-h)),1e-11);
 return {lambda:value,firstDarkM:r.firstDarkRadiusM};
}

for(const [model,rows] of cases)for(const off of [false,true]){
 const host=off?'file':'web',w=1440,h=900;
 const ctx=await browser.newContext({viewport:{width:w,height:h},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',offline:off});
 const page=await ctx.newPage();page.setDefaultTimeout(9500);const err=[],ext=[];
 const id=off?'sf-canvas':'simulation-canvas',d=paint[model];
 page.on('pageerror',e=>err.push(e.message));
 page.on('request',r=>{const u=r.url();if(/^https?:/.test(u)&&(off||new URL(u).origin!==web.origin))ext.push(u);});
 await ctx.route('**/*',r=>{const u=r.request().url();return /^https?:/.test(u)&&(off||new URL(u).origin!==web.origin)?r.abort():r.continue();});
 await page.addInitScript(()=>{window.p01Grid=[];for(const type of ['input','change'])addEventListener(type,e=>{const id=e.target?.getAttribute?.('data-testid');if(id?.startsWith('sf-param-')||id?.startsWith('param-slider-'))window.p01Grid.push({id,type,value:Number(e.target.value),trusted:e.isTrusted});},true);});
 const canvas=page.getByTestId(id);
 const rendered=()=>canvas.evaluate((n,d)=>JSON.parse(n.dataset[d]??'null'),d);
 const next=()=>page.evaluate(async()=>await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 const meta=field=>field.evaluate(e=>({value:Number(e.value),step:Number(e.step),stepMismatch:e.validity.stepMismatch,valid:e.validity.valid}));
 const flag=async row=>{
   const [preset,key,value,step]=row, tag=host+'-'+preset+'-'+key, paramId=(off?'sf-param-':'param-slider-')+key;
   try{
     if(off){
       const chooser=page.locator('button[data-preset-id="'+preset+'"]');
       if(!await chooser.isVisible()){const toggle=page.getByTestId('sf-toggle-parameters');if((await toggle.getAttribute('aria-expanded'))==='false')await toggle.click();}
       await chooser.click();
     }else await page.getByTestId('preset-select').selectOption(preset);
     const p=page.getByTestId(paramId);
     if(!off&&!await p.isVisible()){
       const more=page.getByTestId('right-control-panel').locator('details').filter({hasText:'更多参数与图层'}).locator('summary');
       if(await more.isVisible())await more.click();
     }
     await p.waitFor({state:'visible'});
     await page.waitForFunction(({id,d})=>!!document.querySelector('[data-testid="'+id+'"]')?.dataset[d],{id,d});
     await next();
     const initial=await meta(p);exactGrid(initial,value,step);
     const start=oracle(model,preset,key,value,await rendered());
     const before=await page.evaluate(()=>window.p01Grid.length);
     await p.focus();await p.press('ArrowRight');await next();
     const adjusted=await meta(p);exactGrid(adjusted,value+step,step);
     const changed=oracle(model,preset,key,value+step,await rendered());
     await p.press('ArrowLeft');await next();
     const back=await meta(p);exactGrid(back,value,step);
     const restored=oracle(model,preset,key,value,await rendered());
     if(model==='em-induction-double-rod'&&preset==='double-rod-constant-force'){
       const controls=page.getByTestId('topbar');
       const play=off?page.getByTestId('sf-play-pause'):controls.getByTestId('btn-play-pause');
       await play.click();
       await page.waitForFunction(({id,d})=>JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset[d]??'null')?.t>=.08,{id,d});
       await play.click();
       const evolved=await rendered();assert.ok(evolved.t>=.08&&Math.abs(evolved.current)>.01);
       Object.assign(restored,{evolved:oracle(model,preset,key,value,evolved)});
     }
     const trace=await page.evaluate(({before,paramId})=>window.p01Grid.slice(before).filter(x=>x.id===paramId),{before,paramId});
     assert.ok(trace.filter(x=>x.type==='input'&&x.trusted).length>=2);
     assert.deepEqual(err,[]);assert.deepEqual(ext,[]);
     await shot(page,tag+'-original');
     result.rows.push({host,model,preset,key,status:'PASS_SCOPED',initial,adjusted,back,start,changed,restored,trace});
   }catch(e){result.errors.push({host,model,preset,key,error:String(e?.stack??e),pageErrors:err,external:ext});try{await shot(page,tag+'-hold');}catch{}}
   finally{save();}
 };
 try{
   const url=off?pathToFileURL(path.join(output,model+'.html')).href:web.origin+'/PhysForge/?model='+model;
   await page.goto(url,{waitUntil:'domcontentloaded'});
   if(off){assert.equal(await page.evaluate(()=>navigator.onLine),false);assert.equal(await page.evaluate(()=>location.protocol),'file:');}
   else await page.waitForFunction(model=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===model,model);
   await page.evaluate(()=>document.fonts.ready.then(()=>true));
   for(const row of rows)await flag(row);
 }catch(e){result.errors.push({host,model,error:String(e?.stack??e),pageErrors:err,external:ext});save();}
 finally{await ctx.close();}
}
await browser.close();await new Promise(r=>web.server.close(r));
save();console.log(JSON.stringify({server:result.browser,passed:result.rows.length,expected,errors:result.errors},null,2));
assert.equal(result.rows.length,expected);assert.deepEqual(result.errors,[]);
