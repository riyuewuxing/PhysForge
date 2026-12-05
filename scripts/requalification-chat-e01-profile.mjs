import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,selectPreset,startDistServer} from './visual-audit.mjs';
const out=path.resolve('artifacts/chat-e01-profile'),model='em-electrostatic-field';
fs.mkdirSync(out,{recursive:true});
const report={source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),cases:[],holds:[]};
const hash=b=>createHash('sha256').update(b).digest('hex');
let browser,server,origin;
async function phase(name,options,task){
 const row={name,photos:[],errors:[],external:[]};report.cases.push(row);
 const ctx=await browser.newContext({locale:'zh-CN',deviceScaleFactor:1,serviceWorkers:'block',...options});
 // Observe the actual Canvas ink without replacing the drawing implementation.
 await ctx.addInitScript(()=>{
  const data=new WeakMap();window.__e01Ink=data;
  const clear=CanvasRenderingContext2D.prototype.clearRect,fill=CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.clearRect=function(...a){data.set(this.canvas,[]);return clear.apply(this,a)};
  CanvasRenderingContext2D.prototype.fillText=function(t,x,y,...a){
   const list=data.get(this.canvas)||[],m=this.measureText(String(t)),z=this.getTransform();
   list.push({text:String(t),x,y,transform:[z.a,z.b,z.c,z.d,z.e,z.f],width:m.width});
   if(list.length>1500)list.splice(0,list.length-1500);data.set(this.canvas,list);
   return fill.call(this,t,x,y,...a);
  };
 });
 const p=await ctx.newPage();p.setDefaultTimeout(12000);p.on('pageerror',e=>row.errors.push(e.message));
 p.on('request',r=>{if(/^https?:/.test(r.url())&&(!origin||options.offline||!r.url().startsWith(origin+'/')))row.external.push(r.url())});
 const snap=async(file,title,axis,id='simulation-canvas')=>{
   await p.waitForFunction(({id,title,axis})=>{
    const e=document.querySelector('[data-testid="'+id+'"]'),a=window.__e01Ink?.get(e)||[];
    return a.some(z=>z.text===title)&&a.some(z=>z.text==='2.8 '+axis+'/m');
   },{id,title,axis});
   await p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame)});
   const ink=await p.getByTestId(id).evaluate(e=>(window.__e01Ink.get(e)||[]).filter(z=>/φ\* 中垂线|φ\* 剖面|2.8 [xy]\/m/.test(z.text)).slice(-4));
   const b=await p.screenshot({path:path.join(out,file+'.png')});row.photos.push({file:file+'.png',sha256:hash(b),ink});
 };
 try{await task(p,snap);assert.deepEqual(row.errors,[]);assert.deepEqual(row.external,[]);row.status='NATIVE_SCOPED_PASS'}
 catch(e){row.status='HOLD';row.error=String(e.stack||e);report.holds.push(name);try{await p.screenshot({path:path.join(out,name+'-hold.png')})}catch{}}
 finally{await ctx.close()}
}
try{
 browser=await launchBrowser();report.browser=browser.version();const site=await startDistServer();origin=site.origin;server=site.server;
 for(const [width,height] of [[1280,720],[3840,2160]])await phase('web-'+width,{viewport:{width,height}},async(p,snap)=>{
  await p.goto(origin+'/PhysForge/?model='+model,{waitUntil:'domcontentloaded'});
  await p.waitForFunction(m=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===m,model);
  await p.getByTestId('preset-select').waitFor();
  await selectPreset(p,'equal-same-sign-charges',true);
  await snap('equal-workbench-'+width,'φ* 中垂线 · x=0.00 m','y');
  await p.getByTestId('btn-fullscreen-speech').click();
  await snap('equal-direct-'+width,'φ* 中垂线 · x=0.00 m','y');
 });
 await phase('opposite-regression',{viewport:{width:1280,height:720}},async(p,snap)=>{
  await p.goto(origin+'/PhysForge/?model='+model,{waitUntil:'domcontentloaded'});
  await p.waitForFunction(m=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===m,model);
  await p.getByTestId('preset-select').waitFor();await selectPreset(p,'dipole-opposite-charges',true);
  await snap('opposite-workbench','φ* 剖面 · y=0.25 m','x');
 });
 await phase('offline-1280',{viewport:{width:1280,height:800},offline:true},async(p,snap)=>{
  const file=path.join(out,'e01-profile.html');await p.goto(pathToFileURL(file).href,{waitUntil:'domcontentloaded'});
  await snap('equal-offline','φ* 中垂线 · x=0.00 m','y','sf-canvas');
 });
}finally{report.status=report.holds.length?'HOLD':'NATIVE_PROFILE_PASS_NOT_STRICT';fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report));await browser?.close();if(server)await new Promise(r=>server.close(r))}
if(report.holds.length)process.exitCode=1;
