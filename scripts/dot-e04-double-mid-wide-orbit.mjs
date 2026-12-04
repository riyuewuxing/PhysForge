import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const dir='artifacts/e04-double-native-mid-wide-orbit',model='em-induction-double-rod',preset='double-rod-momentum-conservation';
fs.mkdirSync(dir,{recursive:true});
const report={source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),status:'INCOMPLETE',errors:[],samples:[],pending:[]};
const sha=b=>createHash('sha256').update(b).digest('hex');
function observePaint(){
 const c2=CanvasRenderingContext2D.prototype, frames=new WeakMap();
 const stage=e=>e.canvas?.dataset?.testid==='simulation-canvas';
 const xy=(m,x,y)=>[m.a*x+m.c*y+m.e,m.b*x+m.d*y+m.f];
 const always=(name,cb)=>{const forward=c2[name];c2[name]=function(...args){if(stage(this))cb.apply(this,args);return forward.apply(this,args);};};
 const newFrame=c=>frames.set(c,{marks:[],labels:[],path:[]});
 always('clearRect',function(x,y,w,h){const m=this.getTransform();if(x===0&&y===0&&w*m.a>=this.canvas.width-2&&h*m.d>=this.canvas.height-2)newFrame(this.canvas);});
 always('fillRect',function(x,y,w,h){const m=this.getTransform();if(x===0&&y===0&&w*m.a>=this.canvas.width-2&&h*m.d>=this.canvas.height-2)newFrame(this.canvas);});
 always('beginPath',function(){if(!frames.has(this.canvas))newFrame(this.canvas);frames.get(this.canvas).path=[];});
 for(const name of ['moveTo','lineTo'])always(name,function(x,y){frames.get(this.canvas)?.path.push(xy(this.getTransform(),x,y));});
 always('stroke',function(){
  const f=frames.get(this.canvas),pts=f?.path;
  if(pts?.length!==4||Math.abs(this.lineWidth-1.4)>.01)return;
  const [[x0,y0],[x1,y1],[x2,y2],[x3,y3]]=pts;
  if(Math.abs(x1-x0-8)<.15&&Math.abs(y1-y0-8)<.15&&Math.abs(x2-x1)<.15&&Math.abs(y2-y0)<.15&&Math.abs(x3-x0)<.15&&Math.abs(y3-y1)<.15)
   f.marks.push({left:x0-.75,right:x1+.75,top:y0-.75,bottom:y1+.75});
 });
 always('fillText',function(t,x,y){
  if(typeof t!=='string'||!/^F安(?:₂)?\s*=/.test(t))return;
  const f=frames.get(this.canvas);if(!f)return;
  const m=this.getTransform(),u=this.measureText(t),a=xy(m,x-u.actualBoundingBoxLeft,y-u.actualBoundingBoxAscent),b=xy(m,x+u.actualBoundingBoxRight,y+u.actualBoundingBoxDescent);
  f.labels.push({text:t,font:this.font,left:a[0],top:a[1],right:b[0],bottom:b[1]});
 });
 window.__e04ForceRead=()=>{
  const c=document.querySelector('[data-testid=simulation-canvas]'),f=c&&frames.get(c);
  if(!f||!c?.dataset.inductionRendered)return null;
  const gap=(a,b)=>Math.max(a.left-b.right,b.left-a.right,a.top-b.bottom,b.top-a.bottom);
  return {state:JSON.parse(c.dataset.inductionRendered),camera:JSON.parse(c.dataset.inductionView),
   backing:[c.width,c.height],labels:f.labels.map(l=>({...l,counts:f.marks.filter(x=>gap(l,x)<0).length,minimum:f.marks.length?Math.min(...f.marks.map(x=>gap(l,x))):null})),marks:f.marks.length};
 };
}
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;for(let k=0;k<4;k++)await new Promise(requestAnimationFrame);});
const observed=p=>p.evaluate(()=>window.__e04ForceRead());
async function sample(p,name){
 await settle(p);const o=await observed(p);
 const bytes=await p.screenshot({type:'png'}),file=name+'.png';fs.writeFileSync(path.join(dir,file),bytes);
 report.samples.push({name,file,sha256:sha(bytes),...o});
 assert.ok(o&&o.marks>=10&&o.labels.length===2,JSON.stringify(o));
 assert.ok(o.labels.every(l=>l.counts===0&&l.minimum>=3),JSON.stringify(o.labels));
 return o;
}
let browser,server,p;
try{
 const local=await startDistServer();server=local.server;browser=await launchBrowser();report.browser=browser.version();report.reusedProductArtifact=15884583665;
 async function open(width,height){
   const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
   await ctx.addInitScript(observePaint);p=await ctx.newPage();p.setDefaultTimeout(14000);p.on('pageerror',e=>report.errors.push(e.message));
   await p.goto(local.origin+'/PhysForge/?model='+model,{waitUntil:'domcontentloaded'});
   await p.waitForFunction(x=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===x,model);
   await p.getByTestId('preset-select').selectOption(preset);
   await p.waitForFunction(()=>{const q=window.__e04ForceRead();return q?.state.rodMode==='double'&&q.state.t===0&&q.state.v1===6&&q.state.v2===0&&q.labels.length===2;});
   await settle(p);return ctx;
 }
 for(const [width,height] of [[3840,2160]]){
   const ctx=await open(width,height);
   try{
    if(width!==2560){
     const menu=p.getByTestId('btn-tools-menu');await menu.click();await p.getByTestId('btn-theme').click();
     await p.waitForFunction(()=>document.documentElement.dataset.theme==='projector');
     if(await p.getByTestId('tools-menu').isVisible())await menu.click();
    }
    await p.getByTestId('btn-fullscreen-speech').click();await p.getByTestId('fullscreen-controls').waitFor();
    const a=await sample(p,width+'-double-stock-direct-force-labels');
    assert.equal(a.state.t,0);assert.equal(a.state.v1,6);assert.equal(a.state.v2,0);
    if(width===3840)for(const x of a.labels)assert.ok(Number(/([\d.]+)px/.exec(x.font)?.[1])>=19,x.font);
   }finally{await ctx.close();}
 }
 const ctx=await open(1280,720);
 try{
  await p.getByTestId('btn-fullscreen-speech').click();await p.getByTestId('btn-toggle-story').click();
  const t=p.getByTestId('three-stage-container');await t.waitFor();
  await p.waitForFunction(()=>{const e=document.querySelector('[data-testid=three-stage-container]');return e?.dataset.storyCameraApplied&&e?.dataset.inductionSpatialBounds&&JSON.parse(e.dataset.inductionSpatialBounds).points>100&&!JSON.parse(e.dataset.inductionSpatialBounds).animating;});
  await settle(p);
  async function view(){return t.evaluate(e=>({s:JSON.parse(e.dataset.inductionSpatialBounds||'null'),cam:JSON.parse(e.dataset.storyCameraApplied||'null')}));}
  const x=await view();
  const target=t.locator('canvas').first(),b=await target.boundingBox();
  assert.ok(b&&b.width>=300&&b.height>=230);
  await p.evaluate(()=>{window.__realOrbitEvents=[];for(const k of ['pointerdown','pointermove','pointerup'])document.addEventListener(k,e=>{if(e.target.closest('[data-testid=three-stage-container]')&&(k!=='pointermove'||e.buttons))window.__realOrbitEvents.push([k,e.isTrusted]);},true);});
  const px=b.x+b.width*.53,py=b.y+b.height*.49;
  assert.equal(await p.evaluate(([x,y])=>!!document.elementFromPoint(x,y)?.closest('[data-testid=three-stage-container]'),[px,py]),true);
  await p.mouse.move(px,py);await p.mouse.down();try{await p.mouse.move(px+35,py+12,{steps:7});}finally{await p.mouse.up();}
  await p.waitForFunction(prev=>{const e=document.querySelector('[data-testid=three-stage-container]'),q=JSON.parse(e?.dataset.inductionSpatialBounds||'null');return q?.bounds&&Math.abs(q.bounds.right-prev)>3;},x.s.bounds.right);
  await settle(p);const y=await view();
  const file='1280-applied-real-3d-orbit.png';const bytes=await p.screenshot({type:'png'});fs.writeFileSync(path.join(dir,file),bytes);
  report.orbit={before:x,after:y,file,sha256:sha(bytes),events:await p.evaluate(()=>window.__realOrbitEvents)};
  assert.ok(report.orbit.events.some(([k,t])=>k==='pointerdown'&&t)&&report.orbit.events.some(([k,t])=>k==='pointermove'&&t));
  assert.deepEqual(y.cam,x.cam,'manual orbit does not overwrite authored data');assert.equal(y.s.automatic,false);
  assert.equal(await p.getByTestId('fullscreen-controls').getByTestId('btn-play-pause').getAttribute('aria-label'),'运行');
 }finally{await ctx.close();}
 assert.deepEqual(report.errors,[]);report.status='PASS_NATIVE_MID_UHD_AND_ACTUAL_AUTHORED_ORBIT';
}catch(e){report.error=String(e.stack??e);process.exitCode=1;try{if(p)await p.screenshot({path:path.join(dir,'held-native.png')});}catch{}}
finally{await browser?.close();await new Promise(r=>server?.close(r)??r());fs.writeFileSync(path.join(dir,'report.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({status:report.status,error:report.error}));}
