import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {launchBrowser,startDistServer} from '../../../../scripts/visual-audit.mjs';
const E09='em-lc-rlc-oscillation',out=path.resolve('artifacts/p01-rational'),baseName='e09-analytic';
const keyCases=[['rlc-series-resonance-peak',1,1],['lc-lossless-resonance',3,2],['lc-zero-excitation',4,2]];
const evidence={model:E09,product:process.env.P01_PRODUCT,probe:process.env.GITHUB_SHA,overlay:process.env.P03_SDK,run:process.env.GITHUB_RUN_ID,
 scope:'three exact-frequency stocks × two native hosts, not final signs',rows:[],images:[],errors:[]};
const web=await startDistServer(),browser=await launchBrowser();evidence.browser=browser.version();
const save=()=>fs.writeFileSync(path.join(out,baseName+'.json'),JSON.stringify(evidence,null,2)+'\n');
const close=(x,y,t=1e-10)=>assert.ok(Number.isFinite(x)&&Math.abs(x-y)<=t,JSON.stringify({x,y,t}));
const natural=1/Math.sqrt(.25*.1);
async function shot(p,n){const file=baseName+'-'+n+'.png',b=await p.screenshot({path:path.join(out,file)});evidence.images.push({file,bytes:b.length,sha256:createHash('sha256').update(b).digest('hex')});}
const world=w=>-2.6+5.2*(w-1)/34;
const xy=(s,w)=>{const q=Math.min(s.v.width,s.v.height)*.24*s.v.scale;return {x:s.r.left+s.v.width*.45+s.v.offsetX+world(w)*q,y:s.r.top+s.v.height*.50+s.v.offsetY+2.18*q};};
for(const off of [false,true]){
 const host=off?'file':'web',id=off?'sf-canvas':'simulation-canvas',param=off?'sf-param-driveOmega':'param-slider-driveOmega';
 const ctx=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',offline:off});
 const p=await ctx.newPage();p.setDefaultTimeout(10500);const err=[],ext=[];
 p.on('pageerror',e=>err.push(e.message));p.on('request',r=>{const u=r.url();if(/^https?:/.test(u)&&(off||new URL(u).origin!==web.origin))ext.push(u);});
 await ctx.route('**/*',r=>{const u=r.request().url();return /^https?:/.test(u)&&(off||new URL(u).origin!==web.origin)?r.abort():r.continue();});
 await p.addInitScript(()=>{window.p01E09=[];for(const t of ['input','change','pointerdown'])addEventListener(t,e=>{const id=e.target?.getAttribute?.('data-testid');if(id)window.p01E09.push({t,id,value:e.target?.value,trusted:e.isTrusted});},true);});
 const canvas=p.getByTestId(id),input=p.getByTestId(param);
 const read=()=>canvas.evaluate(e=>JSON.parse(e.dataset.lcRendered));
 const camera=()=>canvas.evaluate(e=>({r:e.getBoundingClientRect().toJSON(),v:JSON.parse(e.dataset.lcView)}));
 const native=()=>input.evaluate(e=>({value:Number(e.value),min:Number(e.min),max:Number(e.max),step:Number(e.step),mismatch:e.validity.stepMismatch,valid:e.validity.valid}));
 const wait=async(w,kind)=>p.waitForFunction(({id,w,kind})=>{const r=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.lcRendered||'null');return r&&Math.abs(r.driveOmega-w)<1e-9&&r.responseKind===kind;},{id,w,kind});
 const choose=async k=>{
   if(off){
     const button=p.locator('button[data-preset-id="'+k+'"]');
     if(!await button.isVisible()){const toggle=p.getByTestId('sf-toggle-parameters');if((await toggle.getAttribute('aria-expanded'))==='false')await toggle.click();}
     await button.click();
   }else await p.getByTestId('preset-select').selectOption(k);
 };
 const point=async q=>p.evaluate(({id,q})=>document.elementFromPoint(q.x,q.y)?.getAttribute('data-testid')===id,{id,q});
 const drag=async(from,to)=>{
   const b=await camera(),x=xy(b,from),y=xy(b,to);
   assert.ok(await point(x),'frequency marker must be on exposed active stage: '+JSON.stringify(x));
   await p.mouse.move(x.x,x.y);
   await p.waitForFunction(id=>getComputedStyle(document.querySelector('[data-testid="'+id+'"]')).cursor==='pointer',id);
   await p.mouse.down();
   try{await p.mouse.move(y.x,y.y,{steps:12});const d=await camera();for(const k of ['scale','offsetX','offsetY'])close(b.v[k],d.v[k],1e-7);}
   finally{await p.mouse.up();}
   return {x,y};
 };
 const analytic=(p,kind)=>{
   assert.equal(p.responseKind,kind);
   const l=p.driveOmega*p.inductanceH,c=1/(p.driveOmega*p.capacitanceF);
   close(p.reactanceL,l);close(p.reactanceC,c);
   if(kind===3||kind===4){close(l,c);assert.equal(p.referenceCurrentPeak,undefined);close(p.impedanceMag,0);}
   else {const z=Math.hypot(p.resistanceR,l-c);close(p.impedanceMag,z);close(p.referenceCurrentPeak,p.driveVoltAmpUm/z);}
   return {q:p.chargeQ,i:p.currentI,w:p.driveOmega,kind:p.responseKind,L:p.inductanceH,C:p.capacitanceF,R:p.resistanceR,refPeak:p.referenceCurrentPeak,z:p.impedanceMag};
 };
 try{
   const u=off?pathToFileURL(path.join(out,E09+'.html')).href:web.origin+'/PhysForge/?model='+E09;
   await p.goto(u,{waitUntil:'domcontentloaded'});
   if(off){assert.equal(await p.evaluate(()=>navigator.onLine),false);assert.equal(await p.evaluate(()=>location.protocol),'file:');}
   else await p.waitForFunction(id=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===id,E09);
   await p.evaluate(()=>document.fonts.ready.then(()=>true));
   for(const [stock,exactKind,detunedKind] of keyCases){
    try{
     await choose(stock);await wait(natural,exactKind);
     if(!off&&!await input.isVisible()){
       const more=p.getByTestId('right-control-panel').locator('details').filter({hasText:'更多参数与图层'}).locator('summary');if(await more.isVisible())await more.click();
     }
     await input.waitFor({state:'visible'});const before=await native();
     close(before.value,natural);close(before.step,.1);assert.equal(before.mismatch,false);assert.equal(before.valid,true);
     const initial=analytic(await read(),exactKind);
     const traceFrom=await p.evaluate(()=>window.p01E09.length);
     await input.focus();await input.press('ArrowRight');await wait(natural+.1,detunedKind);
     const raised=await native();close(raised.value,natural+.1);assert.equal(raised.mismatch,false);
     const detuned=analytic(await read(),detunedKind);
     await input.press('ArrowLeft');await wait(natural,exactKind);
     const restored=await native();close(restored.value,natural);assert.equal(restored.mismatch,false);
     const down=await drag(natural,4);await wait(4,detunedKind);
     const back=await drag(4,natural);await wait(natural,exactKind);
     const selected=analytic(await read(),exactKind),finish=await native();
     close(finish.value,natural);assert.equal(finish.mismatch,false);
     await shot(p,host+'-'+stock+'-exact-native');
     const top=p.getByTestId('topbar');
     const play=off?p.getByTestId('sf-play-pause'):top.getByTestId('btn-play-pause');
     await play.click();
     await p.waitForFunction(id=>JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.lcRendered||'null')?.t>=.17,id);
     await play.click();const live=await read();assert.ok(live.t>=.17);analytic(live,exactKind);
     close(live.energyResidualJ,0,5e-6);
     if(exactKind===4){close(live.currentI,0);close(live.chargeQ,0);close(live.sourceWorkJ,0);assert.equal(live.measuredPeriod,undefined);}
     else assert.ok(Math.abs(live.currentI)>1e-4,'driven current must evolve and not be a precomputed peak');
     await shot(p,host+'-'+stock+'-real-evolution');
     const trace=await p.evaluate(n=>window.p01E09.slice(n),traceFrom);
     assert.ok(trace.filter(x=>x.id===param&&x.t==='input'&&x.trusted).length>=2);
     assert.ok(trace.filter(x=>x.id===id&&x.t==='pointerdown'&&x.trusted).length>=2);
     assert.deepEqual(err,[]);assert.deepEqual(ext,[]);
     evidence.rows.push({host,stock,status:'PASS_SCOPED',before,initial,raised,detuned,restored,down,back,selected,finish,live,trace});
    }catch(e){evidence.errors.push({host,stock,error:String(e?.stack??e),pageErrors:err,external:ext});try{await shot(p,host+'-'+stock+'-hold');}catch{}}
    finally{save();}
   }
 }catch(e){evidence.errors.push({host,error:String(e?.stack??e),pageErrors:err,external:ext});save();}
 finally{await ctx.close();}
}
await browser.close();await new Promise(r=>web.server.close(r));
save();console.log(JSON.stringify({count:evidence.rows.length,errors:evidence.errors},null,2));assert.equal(evidence.rows.length,6);assert.deepEqual(evidence.errors,[]);
