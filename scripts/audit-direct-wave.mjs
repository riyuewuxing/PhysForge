// Real pointer input against the displayed optical geometry. No synthetic onDrag calls.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const offline=!!process.env.PF_DIRECT_OFFLINE;
const out=path.resolve(offline?'artifacts/direct-wave-offline':'artifacts/direct-wave-web');
fs.mkdirSync(out,{recursive:true});
const report={host:offline?'file:// offline':'served web dist',rows:[],errors:[],screenshots:[]};
const close=(a,b,tol=1e-6)=>Math.abs(a-b)<=tol;
const canvasId=offline?'sf-canvas':'simulation-canvas';
const paramId=k=>(offline?'sf-param-':'param-slider-')+k;
let browser,server,origin;
async function read(p){
 const c=p.getByTestId(canvasId);
 return c.evaluate(e=>({view:JSON.parse(e.dataset.waveView||'null'),rendered:JSON.parse(e.dataset.waveRendered||'null'),rect:{x:e.getBoundingClientRect().x,y:e.getBoundingClientRect().y,w:e.getBoundingClientRect().width,h:e.getBoundingClientRect().height},cursor:getComputedStyle(e).cursor}));
}
const xy=(s,x,y)=>({x:s.rect.x+s.view.width*.45+s.view.offsetX+x*Math.min(s.view.width,s.view.height)*.24*s.view.scale,y:s.rect.y+s.view.height*.5+s.view.offsetY-y*Math.min(s.view.width,s.view.height)*.24*s.view.scale});
async function capture(p,label){
 const file=label+'.png',buf=await p.screenshot({path:path.join(out,file)});
 report.screenshots.push({file,sha256:createHash('sha256').update(buf).digest('hex')});
}
async function settle(p,mode){
 await p.waitForFunction(({canvasId,mode})=>{const c=document.querySelector('[data-testid="'+canvasId+'"]');return c?.dataset.waveView&&JSON.parse(c.dataset.waveRendered||'null')?.mode===mode;},{canvasId,mode});
 await p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);});
}
async function preset(p,id,mode){
 if(offline)await p.locator('[data-preset-id="'+id+'"]').click();
 else await p.getByTestId('preset-select').selectOption(id);
 await settle(p,mode);
}
async function expectParam(p,key,want){
 await p.waitForFunction(({id,want})=>{const e=document.querySelector('[data-testid="'+id+'"]');return e&&Math.abs(Number(e.value)-want)<1e-6;},{id:paramId(key),want});
}
async function expectRender(p,key,want,tol=1e-6){
 await p.waitForFunction(({canvasId,key,want,tol})=>{const e=document.querySelector('[data-testid="'+canvasId+'"]');if(!e?.dataset.waveRendered)return false;const v=JSON.parse(e.dataset.waveRendered)[key];return typeof v==='number'&&Math.abs(v-want)<=tol;},{canvasId,key,want,tol});
}
async function drag(p,key,want,from,to,label,renderCheck){
 const initial=await read(p),a=xy(initial,...from),b=xy(initial,...to);
 assert.ok(initial.view&&initial.rendered,'actual viewport and painted sample');
 const top=await p.evaluate(({x,y,id})=>document.elementFromPoint(x,y)?.getAttribute('data-testid')===id,{...a,id:canvasId});
 assert.ok(top,'physical target is not covered by a UI panel: '+label);
 await p.mouse.move(a.x,a.y);
 await p.waitForFunction(id=>getComputedStyle(document.querySelector('[data-testid="'+id+'"]')).cursor==='pointer',canvasId);
 await p.mouse.down();
 try{
  await p.mouse.move(b.x,b.y,{steps:10});
  await expectParam(p,key,want);
  if(renderCheck)await expectRender(p,...renderCheck);
  const held=await read(p);
  for(const k of ['scale','offsetX','offsetY'])assert.ok(close(held.view[k],initial.view[k]),'camera must stay fixed during drag '+label+' '+k);
  report.rows.push({label,key,value:want,from:a,to:b,held:held.rendered,status:'PASS'});
 }finally{await p.mouse.up();}
 await p.mouse.move(initial.rect.x+Math.min(50,initial.rect.w*.05),initial.rect.y+Math.min(50,initial.rect.h*.08));
 await capture(p,label);
}
async function open(size,hasTouch=false){
 const ctx=await browser.newContext({viewport:size,deviceScaleFactor:1,locale:'zh-CN',hasTouch,serviceWorkers:'block',offline});
 const p=await ctx.newPage();p.setDefaultTimeout(12000);
 p.on('pageerror',e=>report.errors.push(e.message));
 if(offline)p.on('request',r=>{if(/^https?:/.test(r.url()))report.errors.push('unexpected offline request '+r.url());});
 await p.goto(offline?pathToFileURL(path.resolve(process.env.PF_DIRECT_OFFLINE)).href:origin+'/PhysForge/?model=wave-vibration-coupling',{waitUntil:'domcontentloaded'});
 if(!offline)await p.waitForFunction(()=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId==='wave-vibration-coupling');
 await settle(p,'transverse');return {ctx,p};
}
async function fullModes(size,label){
 const {ctx,p}=await open(size);
 try{
   await preset(p,'transverse-slope-rule','transverse');
   await expectParam(p,'amplitude',.6);await expectParam(p,'wavelength',2.4);
   await capture(p,label+'-00-before');
   await drag(p,'amplitude',.9,[-.6,.6],[-.6,.9],label+'-01-transverse-amplitude',['amplitude',.9]);
   await drag(p,'wavelength',3.2,[-1.8,-.9],[-2.4,-.9],label+'-02-transverse-wavelength',['wavelength',3.2]);
   await preset(p,'standing-wave-nodes','standing');
   await drag(p,'amplitude',.7,[-1.5,.9],[-1.5,1.4],label+'-03-standing-amplitude',['amplitude',.7]);
   await drag(p,'wavelength',2.8,[-.5,-1.4],[-.7,-1.4],label+'-04-standing-wavelength',['wavelength',2.8]);
   await preset(p,'interference-in-phase','interference');
   await drag(p,'sourceSeparation',5,[1.8,0],[2.5,0],label+'-05-right-source',['sourceSeparation',5]);
   await expectRender(p,'signedPathDifference',0);
   await drag(p,'sourceSeparation',2.4,[-2.5,0],[-1.2,0],label+'-06-left-source',['sourceSeparation',2.4]);
   await expectRender(p,'signedPathDifference',0);
   await drag(p,'probeX',.9,[0,1.4],[.9,1],label+'-07-probe',['probeX',.9]);
   await expectParam(p,'probeY',1);
   await expectRender(p,'signedPathDifference',Math.hypot(.9-1.2,1)-Math.hypot(.9+1.2,1),1e-6);
   const slider=p.getByTestId(paramId('sourceSeparation'));
   if(!offline){
     const details=p.getByTestId('right-control-panel').locator('details').filter({hasText:'更多参数与图层'});
     await details.locator('summary').scrollIntoViewIfNeeded();
     if(!await details.evaluate(e=>e.open))await details.locator('summary').click();
   }
   await slider.scrollIntoViewIfNeeded();await slider.focus();
   assert.ok(await slider.evaluate(e=>document.activeElement===e),'actual range input receives focus');
   await slider.press('ArrowRight');
   await expectParam(p,'sourceSeparation',2.6);await expectRender(p,'sourceSeparation',2.6);
   report.rows.push({label:label+'-08-inspector-to-model',status:'PASS'});
   await preset(p,'causal-wavefront-startup','transverse');
   const before=await read(p),xy0=xy(before,-.5,.65);
   await p.mouse.move(xy0.x,xy0.y);
   await p.waitForFunction(({canvasId,offline})=>getComputedStyle(document.querySelector('[data-testid="'+canvasId+'"]')).cursor===(offline?'default':'grab'),{canvasId,offline});
   await expectParam(p,'amplitude',.65);
   report.rows.push({label:label+'-09-causal-startup-no-invented-crest',status:'PASS'});
 }finally{await ctx.close();}
}
async function touch(){
 const {ctx,p}=await open({width:1280,height:800},true);
 try{
   await preset(p,'transverse-slope-rule','transverse');
   const s=await read(p),a=xy(s,-.6,.6),b=xy(s,-.6,.95),client=await ctx.newCDPSession(p);
   const point=(x,y)=>({x,y,id:1,radiusX:7,radiusY:7});
   await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point(a.x,a.y)]});
   for(let i=1;i<=8;i++)await client.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[point(a.x+(b.x-a.x)*i/8,a.y+(b.y-a.y)*i/8)]});
   await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   await expectParam(p,'amplitude',.95);await expectRender(p,'amplitude',.95);
   report.rows.push({label:'native-touch-amplitude',status:'PASS'});await capture(p,'native-touch-amplitude');
 }finally{await ctx.close();}
}
try{
 browser=await launchBrowser();
 if(!offline){const s=await startDistServer();server=s.server;origin=s.origin;}
 for(const size of offline?[{width:1280,height:800}]:[{width:1024,height:571},{width:1729,height:863}])await fullModes(size,size.width+'x'+size.height);
 await touch();
}catch(e){report.errors.push(String(e?.stack||e));}
finally{
 if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));
 report.status=report.errors.length?'FAIL':'PASS';
 fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify({status:report.status,rows:report.rows.map(r=>r.label),errors:report.errors},null,2));
 if(report.status!=='PASS')process.exitCode=1;
}
