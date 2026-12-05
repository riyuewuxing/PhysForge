import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const base='afaed1c303917474be350382eb1bcc6d753e1038', staged='e10193c1ff5ada665a283b63c39a91561b76c002';
const model='mech-spring-separation',stock='spring-zero-tangent';
const dir=path.resolve('artifacts/v4-m08-tangent-combined'),dist=path.resolve('apps/web/dist');
const id=k=>'[data-testid="'+k+'"]';
const f=name=>path.join(dir,name), raw=f('m08-zero-tangent-user-download.json'), html=f('m08-zero-tangent-real-user-file.html');
const git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim();
const sha=b=>createHash('sha256').update(b).digest('hex');
const near=(a,b,tol,msg)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<tol,msg+': '+a+' vs '+b);
fs.mkdirSync(dir,{recursive:true});
const report={scope:'actual compact fifth-story geometry, near-tangent shared clocks, and exact off-grid native range behavior',
  source:git('rev-parse','HEAD'),base,stage:staged,run:process.env.GITHUB_RUN_ID,reusedNative:[47347270427,15848925638],reusedDirected:[47122589559,15731227126],phases:[],holds:[]};
let browser,server,origin;
const save=()=>fs.writeFileSync(f('report.json'),JSON.stringify(report,null,2)+'\n');
const tid=(p,k)=>p.getByTestId(k);
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const cap=async(p,file)=>{
 const b=await p.screenshot({path:f(file),type:'png'});return {file,sha256:sha(b),bytes:b.length};
};
const spec={mass1:1,mass2:2,springK:30,inclineDeg:30,initialComp:.98,externalForce:0};
const phi=Math.PI/6,w=Math.sqrt(10),turn=Math.PI/w,period=2*turn;
function expected(t){
 const x=-.49*(1+Math.cos(w*t)),v=.49*w*Math.sin(w*t);
 return {s:x,v,N:-20*x,a:-10*x-4.9};
}
report.oracle={parameters:spec,criticalTime:turn,period,critical:{s:0,v:0,normalForceN:0,a1:-4.9,a2:-4.9},event:'contact turning point, no release or terminal',initialEnergy:0};
function oracle(s){
 assert.ok(s&&s.inclineDeg===30&&s.initialComp===.98&&s.externalForce===0);
 const e=expected(s.t);
 near(s.s1,e.s,1e-9,'coupled left coordinate');near(s.s2,e.s,1e-9,'coupled right coordinate');
 near(s.v1,e.v,1e-9,'left signed speed');near(s.v2,e.v,1e-9,'right signed speed');
 near(s.normalForceN,e.N,1e-9,'true nonnegative normal contact');
 near(s.a1,e.a,1e-9,'along-slope a1');near(s.a2,e.a,1e-9,'along-slope a2');
 near(s.energy,0,1e-8,'zero reference energy balance, absolute test');
 near(s.externalWork,0,1e-10,'no external work');
 assert.equal(s.s1,s.s2);assert.equal(s.gap,0);assert.equal(s.relativeVelocity,0);
 assert.equal(s.separated,0);assert.equal(s.terminal,0);assert.ok(!Object.hasOwn(s,'separationTime'));
 return e;
}
const read=(p,name='simulation-canvas')=>tid(p,name).evaluate(e=>JSON.parse(e.dataset.springRendered??'null'));
const wait=(p,q,name='simulation-canvas')=>p.waitForFunction(({q,name})=>{
 const a=document.querySelector('[data-testid="'+name+'"]');
 const s=JSON.parse(a?.dataset.springRendered??'null');
 return s&&s.inclineDeg===30&&s.initialComp===.98&&s.externalForce===0&&(q.t===undefined||Math.abs(s.t-q.t)<1e-9)
   &&(q.min===undefined||s.t>=q.min)&&(q.terminal===undefined||s.terminal===q.terminal);
},{q,name});
async function info(p,name='simulation-canvas'){
 const a=await tid(p,name).evaluate(c=>{
  const rect=e=>{const b=e?.getBoundingClientRect();return b&&b.width&&b.height?{left:b.left,top:b.top,right:b.right,bottom:b.bottom,width:b.width,height:b.height}:null;};
  const target=k=>document.querySelector('[data-testid="'+k+'"]');
  const all=['fullscreen-title','fullscreen-formula','fullscreen-controls','story-hud','right-control-panel','floating-scope-dock','sf-parameter-panel'];
  const formulas=target('fullscreen-formula')??target('formula-card')??document.querySelector('[data-testid=sf-spring-readouts]');
  return {s:JSON.parse(c.dataset.springRendered??'null'),view:JSON.parse(c.dataset.springViewport??'null'),ink:window.__springInk??null,
    autofit:c.dataset.springAutoFit??null,rect:rect(c),outer:[innerWidth,innerHeight,devicePixelRatio],
    boxes:Object.fromEntries(all.map(k=>[k,rect(target(k))])),
    formulaRows:[...(formulas?.querySelectorAll('.pf-katex-row')??[])].map(x=>({rect:rect(x),client:x.clientWidth,scroll:x.scrollWidth,
      text:[...x.querySelectorAll('annotation')].map(y=>y.textContent)})),
    formulaSummary:formulas?.innerText?.slice(0,2200)??''};
 });
 if(a.view&&a.rect){
  const v=a.view,b=a.rect,ppm=.24*Math.min(v.width,v.height)*v.scale,x0=b.left+.45*v.width+v.offsetX,y0=b.top+.5*v.height+v.offsetY;
  const point=(s,h)=>[x0+ppm*(s*Math.cos(phi)-h*Math.sin(phi)), y0-ppm*(s*Math.sin(phi)+h*Math.cos(phi))];
  a.projected=[a.s.s1,a.s.s2+.34].map(s=>{
   const poly=[point(s-.17,0),point(s+.17,0),point(s+.17,.24),point(s-.17,.24)];
   const x=poly.map(q=>q[0]),y=poly.map(q=>q[1]);
   const box={left:Math.min(...x),right:Math.max(...x),top:Math.min(...y),bottom:Math.max(...y)};
   const overlap=(b)=>b?Math.max(0,Math.min(box.right,b.right)-Math.max(box.left,b.left))*Math.max(0,Math.min(box.bottom,b.bottom)-Math.max(box.top,b.top)):0;
   return {poly,box,overlapFormulaBBox:overlap(a.boxes['fullscreen-formula']),overlapHudBBox:overlap(a.boxes['story-hud']),
     canvasContainedX:box.left>=a.rect.left&&box.right<=a.rect.right};
  });
 }
 return a;
}
async function phase(name,viewport,fn,offline=false){
 const row={name,viewport,errors:[],outside:[]};report.phases.push(row);
 const ctx=await browser.newContext({viewport,deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',acceptDownloads:true,offline});
 const p=await ctx.newPage();p.setDefaultTimeout(12000);
 p.on('pageerror',e=>row.errors.push(e.message));p.on('request',r=>{const u=r.url();if(/^https?:/.test(u)&&(offline||!u.startsWith(origin+'/')))row.outside.push(u);});
 await p.addInitScript(()=>{
   window.__m08Input=[];
   for(const kind of ['keydown','click','pointerdown','pointerup','change'])document.addEventListener(kind,e=>{
     const n=e.target.closest('[data-testid]')?.dataset.testid??e.target.closest('button')?.textContent?.trim();
     if(n&&window.__m08Input.length<260)window.__m08Input.push([kind,n,e.isTrusted,e.key??null]);
   },true);
   const T=CanvasRenderingContext2D.prototype,n={begin:T.beginPath,pt:T.moveTo,line:T.lineTo,fill:T.fill,clear:T.clearRect,bg:T.fillRect,text:T.fillText};
   const tagged=c=>['simulation-canvas','sf-canvas'].includes(c?.dataset?.testid);
   const screen=(s,x,y)=>{const t=s.getTransform(),r=s.canvas.getBoundingClientRect();return {x:(t.a*x+t.c*y+t.e)*r.width/s.canvas.width,y:(t.b*x+t.d*y+t.f)*r.height/s.canvas.height};};
   T.fillRect=function(x,y,w,h){if(tagged(this.canvas)&&x===0&&y===0&&w>=this.canvas.clientWidth-1&&h>=this.canvas.clientHeight-1)window.__springInk={bodies:[],labels:[]};return n.bg.apply(this,arguments);};
   T.clearRect=function(){if(tagged(this.canvas))window.__springInk={bodies:[],labels:[]};return n.clear.apply(this,arguments);};
   T.beginPath=function(){if(tagged(this.canvas))this.__m08Path=[];return n.begin.apply(this,arguments);};
   T.moveTo=function(x,y){if(tagged(this.canvas)&&this.__m08Path)this.__m08Path.push(screen(this,x,y));return n.pt.apply(this,arguments);};
   T.lineTo=function(x,y){if(tagged(this.canvas)&&this.__m08Path)this.__m08Path.push(screen(this,x,y));return n.line.apply(this,arguments);};
   T.fill=function(){
      const ink=window.__springInk, id=(typeof this.fillStyle==='string'?{'#bfdbfe':1,'#fbcfe8':2}[this.fillStyle]:undefined)??{'#38bdf8':1,'#f472b6':2}[this.strokeStyle];
      if(ink&&tagged(this.canvas)&&id&&this.__m08Path?.length===4&&ink.bodies.length<8){
        const pts=this.__m08Path;ink.bodies.push({id,pts,x:Math.min(...pts.map(p=>p.x)),r:Math.max(...pts.map(p=>p.x)),
          y:Math.min(...pts.map(p=>p.y)),b:Math.max(...pts.map(p=>p.y))});
      }
      return n.fill.apply(this,arguments);
   };
   T.fillText=function(t,x,y){
      const ink=window.__springInk;
      if(ink&&tagged(this.canvas)&&ink.labels.length<150){
        const p=screen(this,x,y),b=this.measureText(t);
        ink.labels.push({t:String(t),font:this.font,x:p.x-b.actualBoundingBoxLeft,r:p.x+b.actualBoundingBoxRight,
          y:p.y-b.actualBoundingBoxAscent,b:p.y+b.actualBoundingBoxDescent});
      }
      return n.text.apply(this,arguments);
   };
 });
 try{
  await fn(p,row,ctx);
  assert.deepEqual(row.errors,[]);assert.deepEqual(row.outside,[]);
  row.status='WITNESS_RECORDED';
 }catch(e){
  row.status='HOLD';row.error=String(e.stack??e);report.holds.push(name);
  row.failure=await cap(p,name+'-first-stop.png').catch(()=>null);
 }finally{
  row.input=await p.evaluate(()=>window.__m08Input).catch(()=>[]);
  save();await ctx.close();
 }
}
async function select(p){
 await p.goto(origin+'/PhysForge/?model='+model,{waitUntil:'domcontentloaded'});
 await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
 await tid(p,'preset-select').selectOption(stock);await wait(p,{t:0});await settle(p);oracle(await read(p));
}
async function exportClick(p,key,file){
 const [d]=await Promise.all([p.waitForEvent('download'),tid(p,key).click()]);
 await d.saveAs(file);
 const b=fs.readFileSync(file);return {file:path.basename(file),name:d.suggestedFilename(),sha256:sha(b),bytes:b.length};
}
async function drawer(p){
 if(await tid(p,'btn-export-studio').isVisible())await tid(p,'btn-export-studio').click();
 else{await tid(p,'btn-tools-menu').click();await tid(p,'btn-export-studio-menu').click();}
}
async function realSVG(p,ctx,file){
 await tid(p,'tab-export-svg').click();
 await tid(p,'svg-preview-box').locator('svg').first().waitFor({state:'visible'});
 const svgPath=f(file+'.svg'), download=await exportClick(p,'btn-download-svg',svgPath);
 const txt=fs.readFileSync(svgPath,'utf8');assert.match(txt,/<svg[^>]*viewBox="0 0 \d+ \d+"/);assert.ok(!/\b(?:NaN|Infinity)\b/.test(txt));
 const pg=await ctx.newPage();
 try{
  const [,w,h]=txt.match(/<svg[^>]*viewBox="0 0 (\d+) (\d+)"/);
  await pg.setViewportSize({width:Number(w),height:Number(h)});
  await pg.goto(pathToFileURL(svgPath).href,{waitUntil:'load'});await settle(pg);
  const original=await cap(pg,file+'-native.png');
  const ink=await pg.evaluate(()=>{
   const el=document.querySelector('svg'),a=(n,k)=>+n.getAttribute(k);
   const texts=[...el.querySelectorAll('text')].map(x=>{const b=x.getBBox();return {label:x.textContent,x:b.x,y:b.y,w:b.width,h:b.height,anchor:[a(x,'x'),a(x,'y')],font:a(x,'font-size')};});
   const polygons=[...el.querySelectorAll('polygon')].map(x=>x.getAttribute('points').trim().split(/\s+/).map(s=>s.split(',').map(Number)));
   const lines=[...el.querySelectorAll('line')].map(x=>({p:['x1','y1','x2','y2'].map(k=>a(x,k)),dash:x.getAttribute('stroke-dasharray'),head:x.hasAttribute('marker-end')}));
   const polylines=[...el.querySelectorAll('polyline')].map(x=>x.getAttribute('points').trim().split(/\s+/).map(s=>s.split(',').map(Number)));
   const deg=polygons.map(([a,b])=>Math.atan2(b[1]-a[1],b[0]-a[0])*180/Math.PI);
   return {size:[innerWidth,innerHeight,devicePixelRatio],texts,polygons,lines,polylines,deg};
  });
  assert.equal(ink.deg.length,2);for(const deg of ink.deg)near(deg,-30,.03,'actual rotated printed box');
  return {download,original,ink};
 }finally{await pg.close();}
}
const getPlot=p=>tid(p,'uplot-container').evaluate(e=>({n:Number(e.dataset.sampleCount),t:Number(e.dataset.lastSampleT),timeType:e.dataset.scopeTimeType,
 a:e.dataset.plotChannelA,b:e.dataset.plotChannelB,canvas:!!e.querySelector('canvas'),
 units:e.closest('[data-testid="floating-scope-dock"]')?.dataset.scopeUnits}));
const plotSettled=(p,t,a,b)=>p.waitForFunction(({t,a,b})=>{
 const d=document.querySelector('[data-testid=uplot-container]')?.dataset;
 return d&&Math.abs(Number(d.lastSampleT)-t)<1e-9&&d.plotChannelA===a&&d.plotChannelB===b&&d.scopeTimeType==='elapsed';
},{t,a,b});
async function channel(p,id,target){
 const w=tid(p,id);
 for(let i=0;i<9&&(await w.getAttribute('data-channel-key'))!==target;i++)await w.click();
 assert.equal(await w.getAttribute('data-channel-key'),target);
}
async function plotReadouts(p){
 return p.evaluate(()=>{
  const q=k=>document.querySelector('[data-testid="'+k+'"]');
  const x=q('spring-readouts'),e=q('simulation-canvas'),d=q('uplot-container')?.dataset;
  return {s:JSON.parse(e?.dataset.springRendered??'null'),clock:x?Number(x.dataset.sampleTime):null,
   v1:q('spring-v1')?.innerText,v2:q('spring-v2')?.innerText,normal:q('spring-normalForceN')?.innerText,
   a1:q('spring-a1')?.innerText,a2:q('spring-a2')?.innerText,gap:q('spring-gap')?.innerText,
   plotT:d?.lastSampleT!==undefined?Number(d.lastSampleT):null,
   panel:[...document.querySelectorAll('[data-formula-id="contact"] annotation')].map(n=>n.textContent),
   formulaRects:[...document.querySelectorAll('[data-formula-id="contact"] .pf-katex-row')].map(n=>{const r=n.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,client:n.clientWidth,scroll:n.scrollWidth};})};
 });
}
async function readAt(p,r,key,file){
 const read=await plotReadouts(p),o=read.s;oracle(o);
 near(read.clock,o.t,1e-9,'held readout clock matches Canvas');
 assert.equal(read.normal,o.normalForceN.toFixed(3)+' N');
 assert.equal(read.v1,o.v1.toFixed(3)+' m/s');
 assert.equal(read.v2,o.v2.toFixed(3)+' m/s');
 assert.ok(read.panel.some(x=>x.includes(o.normalForceN.toFixed(3))&&x.includes(o.a1.toFixed(3))&&x.includes(o.a2.toFixed(3))),JSON.stringify(read.panel));
 const z=await info(p);r[key]={...z,read,plot:await getPlot(p),original:await cap(p,file)};
 save();return r[key];
}

async function rangeCycle(p,r,offline){
 const key=offline?'sf-param-initialComp':'param-slider-initialComp',canvas=offline?'sf-canvas':'simulation-canvas';
 const el=tid(p,key);
 if(!await el.isVisible()){
  if(offline)await tid(p,'sf-toggle-parameters').click();
  else await p.locator('[data-testid="right-control-panel"] summary').filter({hasText:'更多参数与图层'}).first().click();
 }
 await el.scrollIntoViewIfNeeded();await settle(p);
 const state=async (v,label,expectedStep)=>{
  await p.waitForFunction(({canvas,v})=>JSON.parse(document.querySelector('[data-testid="'+canvas+'"]')?.dataset.springRendered??'null')?.initialComp===v,{canvas,v});
  const render=await read(p,canvas),range=await el.evaluate(x=>({value:x.valueAsNumber,valueAttr:Number(x.getAttribute('value')),step:Number(x.step),mismatch:x.validity.stepMismatch}));
  const text=offline?await el.evaluate(x=>x.parentElement.innerText):await tid(p,'param-value-initialComp').innerText();
  r[label]={range,render,text};save();
  assert.equal(range.value,v);assert.equal(range.valueAttr,v);assert.equal(range.step,expectedStep);assert.equal(range.mismatch,false);
  const shown=text.match(/(-?\d+(?:\.\d+)?)\s*m(?:\s|$)/u);
  assert.ok(shown&&Number(shown[1])===v,JSON.stringify({text,v}));
 };
 await state(.98,'initialPrecision',.01);near(r.initialPrecision.render.normalForceN,19.6,1e-8,'actual calibrated force remains');
 r.initialPrecision.capture=await cap(p,offline?'file-actual-098-control.png':'workbench-actual-098-control.png');
 await el.press('ArrowRight');await state(.99,'trustedRight',.01);
 await el.press('ArrowRight');await state(1,'trustedCrossDecimal',.01);
 await el.press('ArrowLeft');await state(.99,'trustedUndoDecimal',.01);
 await el.press('ArrowLeft');await state(.98,'trustedLeft',.01);
 if(!offline){await tid(p,'preset-select').selectOption('spring-recontact');await settle(p);await state(1.2,'unchangedRecontact',.1);
  await tid(p,'preset-select').selectOption(stock);await settle(p);}
}
async function live(p,r){
 await select(p);await rangeCycle(p,r,false);
 const scope=tid(p,'btn-expand-oscilloscope');if(await scope.isVisible())await scope.click();
 const v=tid(p,'btn-toggle-formula-values');if(await v.getAttribute('aria-pressed')!=='true')await v.click();
 const play=tid(p,'topbar-transport').getByTestId('btn-play-pause');await play.click();
 const rows=await p.evaluate(()=>new Promise((ok,no)=>{
  const q=k=>document.querySelector('[data-testid="'+k+'"]'),arr=[];let last=-1,timeout=performance.now()+4800;
  function tick(time){const s=JSON.parse(q('simulation-canvas')?.dataset.springRendered??'null');if(s&&s.t>last){last=s.t;
    arr.push({s,dom:Number(q('spring-readouts')?.dataset.sampleTime),plot:Number(q('uplot-container')?.dataset.lastSampleT),n:parseFloat(q('spring-normalForceN')?.textContent??'')});}
   if(last>=1.2)ok(arr);else if(time>timeout)no(Error('live near-tangent cue did not advance'));else requestAnimationFrame(tick);}
  requestAnimationFrame(tick);
 }));
 await play.click();
 r.live=rows;assert.ok(rows.length>=40&&rows.some(x=>x.s.t<turn&&x.s.v1>0)&&rows.some(x=>x.s.t>turn&&x.s.v1<0));
 for(const q of rows){oracle(q.s);near(q.dom,q.s.t,1e-10,'real readout time');near(q.plot,q.s.t,1e-10,'real plotted time');near(q.n,q.s.normalForceN,.000501,'native force rounding');}
 r.capture=await cap(p,'actual-live-held-tangent.png');
}
async function story(p,r){
 await select(p);
 if(!await tid(p,'btn-fullscreen-speech').isVisible())await tid(p,'btn-tools-menu').click();
 await tid(p,'btn-fullscreen-speech').click();await tid(p,'btn-toggle-story').click();
 await tid(p,'story-hud').getByRole('button',{name:/原长处零力转折/}).click();
 const play=tid(p,'fullscreen-controls').getByTestId('btn-play-pause');
 async function check(tag){
   await settle(p);const s=await info(p);oracle(s.s);r[tag]=s;r[tag].capture=await cap(p,tag+'-actual-story.png');save();
   assert.equal(s.view.tangentStockStory,true);assert.ok(s.projected.length===2&&s.projected.every(x=>x.canvasContainedX&&x.overlapFormulaBBox===0&&x.overlapHudBBox===0));
   assert.ok(s.ink.bodies.some(x=>x.id===1)&&s.ink.bodies.some(x=>x.id===2));
   for(const x of s.ink.bodies){const b=s.boxes['fullscreen-formula'];assert.ok(!b||x.r+s.rect.left<b.left||x.x+s.rect.left>b.right||x.y+s.rect.top>b.bottom||x.b+s.rect.top<b.top);}
 }
 await check('initial');await play.click();await wait(p,{min:.97});await play.click();await check('near-tangent');
 await play.click();await wait(p,{min:1.24});await play.click();await check('after-return-start');
 assert.deepEqual(['scale','offsetX','offsetY'].map(k=>r.initial.view[k]),['scale','offsetX','offsetY'].map(k=>r['after-return-start'].view[k]));
}
async function file(p,r){
 execFileSync('node',['apps/singlefile-exporter/export.mjs','--model',model,'--preset',stock,'--out',html],{encoding:'utf8',stdio:'pipe',timeout:120000});
 const b=fs.readFileSync(html);r.exactFile={bytes:b.length,sha256:sha(b)};
 await p.goto(pathToFileURL(html).href,{waitUntil:'load'});
 assert.equal(new URL(p.url()).protocol,'file:');await rangeCycle(p,r,true);assert.deepEqual(r.outside,[]);
}
try{
 const host=await startDistServer();server=host.server;origin=host.origin;browser=await launchBrowser();
 await phase('actual-workbench-native-range-and-active-clocks',{width:1280,height:720},live);
 await phase('actual-compact-fifth-story',{width:1024,height:576},story);
 await phase('actual-file-off-grid-range',{width:1280,height:800},file,true);
}catch(e){report.failure=String(e.stack??e);report.holds.push('initialization');}
finally{report.status=report.holds.length?'HOLD':'ACTUAL_COMBINED_TANGENT_STAGE_WITNESS';save();await browser?.close();if(server)await new Promise(r=>server.close(r));if(report.holds.length)process.exitCode=1;}
