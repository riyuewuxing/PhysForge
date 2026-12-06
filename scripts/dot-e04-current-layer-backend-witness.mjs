import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const OUT='artifacts/e04-current-layer-backend-witness',model='em-induction-double-rod',preset='double-rod-momentum-conservation';
fs.mkdirSync(OUT,{recursive:true});
const sha=b=>createHash('sha256').update(b).digest('hex');
const result={harness:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),status:'INCOMPLETE',cases:[],warnings:[],errors:[]};
const ids={canvas:'simulation-canvas',app:'app-shell'};
const read=p=>p.getByTestId(ids.canvas).evaluate(c=>({physical:JSON.parse(c.dataset.inductionRendered),view:JSON.parse(c.dataset.inductionView),width:c.width,height:c.height}));
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;for(let i=0;i<5;i++)await new Promise(requestAnimationFrame);});
async function setup(browser,site){
 const context=await browser.newContext({viewport:{width:1280,height:720},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
 const p=await context.newPage();p.setDefaultTimeout(13000);
 p.on('pageerror',e=>result.errors.push(e.message));
 p.on('console',e=>{if(e.type()==='warning')result.warnings.push(e.text());});
 await p.addInitScript(()=>{window.__currWitness=[];document.addEventListener('change',e=>{
  if(e.target?.type==='checkbox')window.__currWitness.push({name:e.target.parentElement?.textContent??'',checked:e.target.checked,trust:e.isTrusted});
 },true);});
 await p.goto(site.origin+'/PhysForge/?model='+model,{waitUntil:'domcontentloaded'});
 await p.waitForFunction(x=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===x,model);
 await p.getByTestId('preset-select').selectOption(preset);
 await p.waitForFunction(()=>{const e=document.querySelector('canvas[data-induction-rendered]'),v=JSON.parse(e?.dataset.inductionRendered||'null');return v?.rodMode==='double'&&v.t===0&&v.v1===6&&v.v2===0;});
 await settle(p);return {context,p};
}
async function capture(p,name){
 const b=await p.getByTestId(ids.canvas).screenshot({type:'png'});
 const f=name+'.png';fs.writeFileSync(path.join(OUT,f),b);return {file:f,sha256:sha(b),size:b.length};
}
async function action(p,field,v){
 if(v)await field.check();else await field.uncheck();
 await p.mouse.move(3,5);await settle(p);
}
let browser,server;
try{
 const local=await startDistServer();server=local.server;browser=await launchBrowser();result.browser=browser.version();
 const a=await setup(browser,local),p=a.p;
 try{
  const details=p.getByTestId('right-control-panel').locator('details');await details.locator('summary').click();await p.mouse.move(3,5);await settle(p);
  const check=p.getByRole('checkbox',{name:'感应电流方向箭头',exact:true});
  assert.ok(await check.isChecked());
  // Neither init, state reads, nor the following Chromium compositor shots
  // call getImageData on this target. Do not force a renderer policy.
  const seed=await read(p),before=await capture(p,'01-cold-composited-on');
  await action(p,check,false);const off=await capture(p,'02-cold-composited-off');assert.deepEqual(await read(p),seed);
  await action(p,check,true);const restored=await capture(p,'03-cold-composited-restored');assert.deepEqual(await read(p),seed);
  result.cases.push({name:'coldScreencaptureOnly',files:[before,off,restored],offChanged:off.sha256!==before.sha256,
   returnByteExact:restored.sha256===before.sha256,final:seed,events:await p.evaluate(()=>window.__currWitness)});
 }finally{await a.context.close();}
 const b=await setup(browser,local),q=b.p;
 try{
  const details=q.getByTestId('right-control-panel').locator('details');await details.locator('summary').click();await q.mouse.move(3,5);await settle(q);
  const check=q.getByRole('checkbox',{name:'感应电流方向箭头',exact:true});assert.ok(await check.isChecked());
  const c=q.getByTestId(ids.canvas),seed=await read(q);
  // Repeated readback without any input or layer change can select a
  // different Chromium raster path. Report the actual measurement.
  const observe=()=>c.evaluate(async e=>{
   const ctx=e.getContext('2d'),raw=ctx.getImageData(0,0,e.width,e.height).data;
   const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',raw)),v=>v.toString(16).padStart(2,'0')).join('');
   return {hash,state:e.dataset.inductionRendered,background:Array.from(raw.slice(0,32))};
  });
  const first=await observe(),sameNoAction=[];
  for(let i=0;i<9;i++){await settle(q);sameNoAction.push(await observe());}
  assert.deepEqual(await read(q),seed);
  const stable=sameNoAction.at(-1);
  await action(q,check,false);const off=await observe();assert.deepEqual(await read(q),seed);
  await action(q,check,true);const on=await observe();assert.deepEqual(await read(q),seed);
  result.cases.push({name:'controlledRasterReadback',first,sameNoAction,stable,off,on,offChanged:off.hash!==stable.hash,
   warmedBackingExact:on.hash===stable.hash,events:await q.evaluate(()=>window.__currWitness)});
 }finally{await b.context.close();}
 const [c,d]=result.cases;
 assert.ok(c?.offChanged&&d?.offChanged&&[...c.events,...d.events].every(e=>e.trust));
 assert.deepEqual(result.errors,[]);
 result.status=c.returnByteExact&&d.warmedBackingExact?'EXACT_WITH_INDEPENDENT_UNINSTRUMENTED_AND_STABLE_HOLD_WITNESS':'MEASURED_HOLD_RETAINED';
}catch(e){result.error=String(e.stack??e);process.exitCode=1;}
finally{await browser?.close();await new Promise(r=>server?.close(r)??r());fs.writeFileSync(path.join(OUT,'report.json'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify({status:result.status,error:result.error}));}
