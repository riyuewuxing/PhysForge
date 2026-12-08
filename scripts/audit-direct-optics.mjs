// Real pointer input against the displayed optical geometry. No synthetic onDrag calls.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const offline=!!process.env.PF_DIRECT_OFFLINE;
const out=path.resolve(offline?'artifacts/direct-optics-offline':'artifacts/direct-optics-web');
fs.mkdirSync(out,{recursive:true});
const report={host:offline?'file:// offline':'served web dist',rows:[],errors:[],screenshots:[]};
const radians=a=>a*Math.PI/180;
const close=(a,b,tol=1e-6)=>Math.abs(a-b)<=tol;
const canvasId=offline?'sf-canvas':'simulation-canvas';
const paramId=k=>(offline?'sf-param-':'param-slider-')+k;
let browser,server,origin;
async function read(p){
 const c=p.getByTestId(canvasId);
 return c.evaluate(e=>({view:JSON.parse(e.dataset.b3View||'null'),rendered:JSON.parse(e.dataset.b3Rendered||'null'),rect:{x:e.getBoundingClientRect().x,y:e.getBoundingClientRect().y,w:e.getBoundingClientRect().width,h:e.getBoundingClientRect().height},cursor:getComputedStyle(e).cursor}));
}
const xy=(s,x,y)=>({x:s.rect.x+s.view.width*.45+s.view.offsetX+x*Math.min(s.view.width,s.view.height)*.24*s.view.scale,y:s.rect.y+s.view.height*.5+s.view.offsetY-y*Math.min(s.view.width,s.view.height)*.24*s.view.scale});
const beam=(mode,angle,d=1,apex=60)=>{let x=0,y=0,L=1.25,u=radians(angle),dx=Math.sin(u),dy=-Math.cos(u);if(mode==='parallel-slab'){x=-.5;y=d/2;L=.96;}else if(mode==='prism-dispersion'){x=-.8*Math.tan(radians(apex/2));y=.16;L=.96;u=radians(angle-apex/2);dx=Math.cos(u);dy=Math.sin(u);}else if(mode==='optical-fiber'){x=-2.4;y=0;L=.54;dx=Math.cos(u);dy=Math.sin(u);}return [x-L*dx,y-L*dy];};
async function capture(p,label){
 const file=label+'.png',buf=await p.screenshot({path:path.join(out,file)});
 report.screenshots.push({file,sha256:createHash('sha256').update(buf).digest('hex')});
}
async function settle(p,mode){
 await p.waitForFunction(({canvasId,mode})=>{const c=document.querySelector('[data-testid="'+canvasId+'"]');return c?.dataset.b3View&&JSON.parse(c.dataset.b3Rendered||'null')?.mode===mode;},{canvasId,mode});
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
 await p.waitForFunction(({canvasId,key,want,tol})=>{const e=document.querySelector('[data-testid="'+canvasId+'"]');if(!e?.dataset.b3Rendered)return false;const v=JSON.parse(e.dataset.b3Rendered)[key];return typeof v==='number'&&Math.abs(v-want)<=tol;},{canvasId,key,want,tol});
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
 await p.goto(offline?pathToFileURL(path.resolve(process.env.PF_DIRECT_OFFLINE)).href:origin+'/PhysForge/?model=builder-optics-ray',{waitUntil:'domcontentloaded'});
 if(!offline)await p.waitForFunction(()=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId==='builder-optics-ray');
 await settle(p,'tir-interface');return {ctx,p};
}
async function fullModes(size,label){
 const {ctx,p}=await open(size);
 try{
  await preset(p,'tir-water-air','tir-interface');await expectParam(p,'incidentAngleDeg',35);await capture(p,label+'-00-before');
  await drag(p,'incidentAngleDeg',60,beam('tir-interface',35),beam('tir-interface',60),label+'-01-ray-tir',['incidentAngleDeg',60]);
  await expectRender(p,'interfaceReflectance',1);await expectRender(p,'interfaceTransmittance',0);
  await drag(p,'incidentAngleDeg',20,beam('tir-interface',60),beam('tir-interface',20),label+'-02-ray-refract',['incidentAngleDeg',20]);
  await expectRender(p,'refractedAngleDeg',Math.asin(1.5*Math.sin(radians(20)))*180/Math.PI,1e-6);
  const slider=p.getByTestId(paramId('incidentAngleDeg'));await slider.focus();await slider.press('ArrowRight');await expectParam(p,'incidentAngleDeg',21);await expectRender(p,'incidentAngleDeg',21);
  report.rows.push({label:label+'-03-inspector-to-model',status:'PASS',value:21});
  if(!offline){
   const details=p.getByTestId('right-control-panel').locator('details').filter({hasText:'更多参数与图层'});
   await details.locator('summary').click();
   const rayLayer=details.getByRole('checkbox',{name:'光路射线'});await rayLayer.uncheck();
   const old=await read(p),a=xy(old,...beam('tir-interface',21));await p.mouse.move(a.x,a.y);
   await p.waitForFunction(id=>getComputedStyle(document.querySelector('[data-testid="'+id+'"]')).cursor==='grab',canvasId);
   await p.mouse.down();await p.mouse.move(a.x+35,a.y+10,{steps:4});await p.mouse.up();
   await expectParam(p,'incidentAngleDeg',21);
   assert.ok(Math.abs((await read(p)).view.offsetX-old.view.offsetX)>20,'hidden ray no longer hijacks background pan');
   await rayLayer.check();await p.getByTestId('btn-reset-view').click();
   report.rows.push({label:label+'-04-hidden-layer-and-background-pan',status:'PASS'});
  }
  await preset(p,'parallel-glass-slab','parallel-slab');
  await drag(p,'incidentAngleDeg',25,beam('parallel-slab',50),beam('parallel-slab',25),label+'-05-slab-ray',['incidentAngleDeg',25]);
  const slabAngle=radians(25),trans=Math.asin(Math.sin(slabAngle)/1.5);
  await drag(p,'slabThickness',1.4,[1.65,-.5],[1.65,-.7],label+'-06-slab-thickness',['lateralShift',1.4*Math.sin(slabAngle-trans)/Math.cos(trans)]);
  await preset(p,'prism-dispersion','prism-dispersion');
  await drag(p,'incidentAngleDeg',30,beam('prism-dispersion',45),beam('prism-dispersion',30),label+'-07-prism-ray',['incidentAngleDeg',30]);
  await drag(p,'prismApexDeg',70,[1.6*Math.tan(radians(30)),-.64],[1.6*Math.tan(radians(35)),-.64],label+'-08-prism-apex');
  await preset(p,'optical-fiber','optical-fiber');
  await drag(p,'incidentAngleDeg',35,beam('optical-fiber',22),beam('optical-fiber',35),label+'-09-fiber-ray',['incidentAngleDeg',35]);
  await drag(p,'fiberHalfWidth',.5,[1.65,.3],[1.65,.5],label+'-10-fiber-width');
  await preset(p,'thin-lens-real-image','thin-lens-imaging');
  await drag(p,'objectDistanceM',.65,[-1.5,.30],[-.65,.30],label+'-11-lens-focal-plane',['imageAtInfinity',1]);
  await drag(p,'focalLengthM',.8,[.65,0],[.8,0],label+'-12-lens-virtual-image',['imageDistanceM',.65*.8/(.65-.8)]);
  await drag(p,'focalLengthM',.5,[-.8,0],[-.5,0],label+'-13-left-focus',['imageDistanceM',.65*.5/(.65-.5)]);
  if(!offline){
   await preset(p,'tir-water-air','tir-interface');
   await p.getByTestId('btn-fullscreen-speech').click();await p.getByTestId('fullscreen-controls').waitFor();await settle(p,'tir-interface');
   const s=await read(p),a=xy(s,...beam('tir-interface',35)),b=xy(s,...beam('tir-interface',55));
   await p.mouse.move(a.x,a.y);await p.waitForFunction(id=>getComputedStyle(document.querySelector('[data-testid="'+id+'"]')).cursor==='pointer',canvasId);
   await p.mouse.down();await p.mouse.move(b.x,b.y,{steps:10});await p.mouse.up();await expectRender(p,'incidentAngleDeg',55);
   await capture(p,label+'-14-fullscreen');await p.getByTestId('btn-exit-fullscreen-speech').click();await expectParam(p,'incidentAngleDeg',55);
   report.rows.push({label:label+'-14-fullscreen-sync',status:'PASS'});
  }
 }finally{await ctx.close();}
}
async function touch(){
 const {ctx,p}=await open({width:1280,height:800},true);
 try{
  await preset(p,'tir-water-air','tir-interface');const s=await read(p),a=xy(s,...beam('tir-interface',35)),b=xy(s,...beam('tir-interface',62));
  const client=await ctx.newCDPSession(p);
  const point=(x,y)=>({x,y,id:1,radiusX:7,radiusY:7});
  await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point(a.x,a.y)]});
  for(let i=1;i<=8;i++)await client.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[point(a.x+(b.x-a.x)*i/8,a.y+(b.y-a.y)*i/8)]});
  await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await expectParam(p,'incidentAngleDeg',62);await expectRender(p,'incidentAngleDeg',62);
  report.rows.push({label:'native-touch-ray',status:'PASS'});await capture(p,'native-touch-ray');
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
