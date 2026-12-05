import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const base='afaed1c303917474be350382eb1bcc6d753e1038', staged='e10193c1ff5ada665a283b63c39a91561b76c002';
const model='mech-spring-separation',stock='spring-zero-tangent';
const dir=path.resolve('artifacts/v4-m08-zero-tangent-native'),dist=path.resolve('apps/web/dist');
const id=k=>'[data-testid="'+k+'"]';
const f=name=>path.join(dir,name), raw=f('m08-zero-tangent-user-download.json'), html=f('m08-zero-tangent-real-user-file.html');
const git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim();
const sha=b=>createHash('sha256').update(b).digest('hex');
const near=(a,b,tol,msg)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<tol,msg+': '+a+' vs '+b);
fs.mkdirSync(dir,{recursive:true});
const report={scope:'only exact spring-zero-tangent, 30 degree .98m calibrated compression; no separation at zero force; archived full period not repeated',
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

async function studio(p,r,ctx){
 await select(p);const initial=await read(p);
 await drawer(p);await tid(p,'tab-export-media').click();
 r.userJSON=await exportClick(p,'btn-export-preset-json',raw);save();
 const scene=JSON.parse(fs.readFileSync(raw,'utf8'));assert.equal(scene.modelId,model);
 for(const [k,v] of Object.entries(spec))assert.equal(scene.params[k],v,k+' exact selected stock');
 r.printStart=await realSVG(p,ctx,'01-actual-tangent-stock-start-worksheet');save();
 await tid(p,'btn-close-export-studio').click();
 const param=tid(p,'param-slider-initialComp');
 const more=p.locator('[data-testid="right-control-panel"] summary').filter({hasText:'更多参数与图层'}).first();
 if(!await param.isVisible())await more.click();
 await param.scrollIntoViewIfNeeded();await param.waitFor({state:'visible'});
 const z=await info(p),q=z.view,b=z.rect,ppm=.24*Math.min(q.width,q.height)*q.scale;
 const point=(s,h)=>[b.left+.45*q.width+q.offsetX+ppm*(s*Math.cos(phi)-h*Math.sin(phi)),b.top+.5*q.height+q.offsetY-ppm*(s*Math.sin(phi)+h*Math.cos(phi))];
 const hover=point(-.98,.4);
 await p.mouse.move(...hover);await settle(p);
 r.initialControl={rendered:await read(p),data:await tid(p,'param-value-initialComp').innerText(),range:await param.evaluate(e=>({value:e.value,valNumber:e.valueAsNumber,attribute:e.getAttribute('value'),min:e.min,max:e.max,step:e.step,mis:e.validity.stepMismatch})),hover,ink:(await info(p)).ink,original:await cap(p,'02-actual-stock-compression-control-and-handle.png')};
 assert.deepEqual(r.initialControl.rendered,initial,'inspection does not modify tangent calibration');save();
 if(await param.isVisible())await more.click();
 if(await tid(p,'btn-expand-oscilloscope').isVisible())await tid(p,'btn-expand-oscilloscope').click();
 await tid(p,'floating-scope-dock').waitFor();
 const formula=tid(p,'btn-toggle-formula-values');
 if(await formula.getAttribute('aria-pressed')!=='true')await formula.click();
 const transport=tid(p,'topbar-transport'),step=transport.getByTestId('btn-step'),play=transport.getByTestId('btn-play-pause');
 for(let i=1;i<=59;i++){await step.press('Enter');await wait(p,{t:i/60});}
 await plotSettled(p,59/60,'normalForceN','a1');await settle(p);
 const before=await readAt(p,r,'beforeTurn','03-actual-last-upward-turn-bracket.png');
 assert.ok(before.s.t<turn&&before.s.v1>0&&before.s.normalForceN>0);
 await step.press('Enter');await wait(p,{t:1});await plotSettled(p,1,'normalForceN','a1');await settle(p);
 const after=await readAt(p,r,'afterTurn','04-actual-first-downward-turn-bracket.png');
 assert.ok(after.s.t>turn&&after.s.v1<0&&after.s.normalForceN>0&&after.s.normalForceN<.003);
 await drawer(p);r.printNearTurn=await realSVG(p,ctx,'05-actual-near-tangent-still-coupled-worksheet');save();
 await tid(p,'btn-close-export-studio').click();assert.deepEqual(await read(p),after.s);
 await transport.getByTestId('btn-reset').click();await wait(p,{t:0});await settle(p);assert.deepEqual(await read(p),initial);
 await play.click();await wait(p,{min:.855});await play.click();await settle(p);
 const start=await read(p);oracle(start);assert.ok(start.t<turn,'anchor short current trace before turn');
 await p.evaluate(()=>{
  const sel=k=>document.querySelector('[data-testid="'+k+'"]');window.__m08RafSamples=[];
  const tick=()=>{
   const s=JSON.parse(sel('simulation-canvas')?.dataset.springRendered??'null');
   const dom=sel('spring-readouts')?.dataset.sampleTime,plot=sel('uplot-container')?.dataset.lastSampleT;
   const ann=[...document.querySelectorAll('[data-formula-id="contact"] annotation')].map(n=>n.textContent);
   window.__m08RafSamples.push({ms:performance.now(),s,dom:dom===undefined?null:Number(dom),plot:plot===undefined?null:Number(plot),ann});
   if(window.__m08RafSamples.length<600)window.__m08RAF=requestAnimationFrame(tick);
  };
  window.__m08RAF=requestAnimationFrame(tick);
 });
 await play.click();await wait(p,{min:1.17});await play.click();await settle(p);
 r.live=await p.evaluate(()=>{cancelAnimationFrame(window.__m08RAF);return window.__m08RafSamples;});save();
 assert.ok(r.live.some(x=>x.s?.t<turn&&x.s.v1>0)&&r.live.some(x=>x.s?.t>turn&&x.s.v1<0),'real RAF on both sides');
 for(const x of r.live)if(x.s)oracle(x.s);
 const held=await read(p);await p.waitForTimeout(100);assert.deepEqual(await read(p),held);
 await step.press('Enter');await wait(p,{t:held.t+1/60});await settle(p);
 const t=(await read(p)).t;await plotSettled(p,t,'normalForceN','a1');
 const sepPlot=await readAt(p,r,'scopeBefore','06-actual-held-coupled-force-plot.png');
 await channel(p,'scope-channel-a','v1');await channel(p,'scope-channel-b','v2');
 await plotSettled(p,t,'v1','v2');await settle(p);
 const v=await readAt(p,r,'scopeVelocities','07-actual-held-coincident-velocities.png');
 assert.equal(v.s.v1,v.s.v2);assert.equal(v.plot.units,'shared');assert.equal(v.plot.n,sepPlot.plot.n);assert.deepEqual(v.s,sepPlot.s);
 await channel(p,'scope-channel-a','normalForceN');await channel(p,'scope-channel-b','a1');
 await plotSettled(p,t,'normalForceN','a1');await settle(p);assert.deepEqual(await getPlot(p),sepPlot.plot);
 await p.setViewportSize({width:3840,height:2160});await settle(p);
 if(!(await tid(p,'btn-fullscreen-speech').isVisible()))await tid(p,'btn-tools-menu').click();
 await tid(p,'btn-fullscreen-speech').click();await settle(p);
 r.uHD=await info(p);oracle(r.uHD.s);assert.deepEqual(r.uHD.s,v.s);
 r.uHD.original=await cap(p,'08-actual-UHD-coupled-return.png');save();
}
async function compactStory(p,r){
 await select(p);
 if(!(await tid(p,'btn-fullscreen-speech').isVisible()))await tid(p,'btn-tools-menu').click();
 await tid(p,'btn-fullscreen-speech').click();await tid(p,'btn-toggle-story').click();
 const hud=tid(p,'story-hud'),beat=hud.getByRole('button',{name:/原长处零力转折/});
 await beat.click();await wait(p,{t:0});await settle(p);
 assert.equal((await tid(p,'story-progress').innerText()).trim(),'5/6');
 const snaps=[];
 const pick=async(name)=>{
  const q=await info(p);oracle(q.s);q.photo=await cap(p,name+'.png');snaps.push(q);r.snaps=snaps;save();return q;
 };
 await pick('11-native-1024-Story5-initial');
 const play=tid(p,'fullscreen-controls').getByTestId('btn-play-pause');
 await play.click();await wait(p,{min:.955});await play.click();await settle(p);
 const nearTurn=await pick('12-native-1024-Story5-near-zero-contact-turn');
 assert.ok(Math.abs(nearTurn.s.t-turn)<.15);
 await play.click();await wait(p,{min:1.18});await play.click();await settle(p);
 const last=await pick('13-native-1024-Story5-still-touching-return');
 assert.ok(last.s.v1<0);
 await p.waitForTimeout(100);assert.deepEqual(await read(p),last.s);
 await tid(p,'btn-toggle-story').click();await hud.waitFor({state:'detached'});
 await tid(p,'btn-exit-fullscreen-speech').click();await settle(p);
 r.return={selected:await tid(p,'preset-select').inputValue(),s:await read(p)};
 assert.deepEqual(r.return.s,last.s,'real Story exit holds exact physics');
}
async function realFile(p,r){
 assert.ok(fs.existsSync(raw),'missing true downloaded scene');
 const begin=Date.now();
 execFileSync('node',['apps/singlefile-exporter/export.mjs','--preset-file',raw,'--out',html],{encoding:'utf8',stdio:'pipe',timeout:120000});
 const b=fs.readFileSync(html);r.file={name:path.basename(html),sha256:sha(b),bytes:b.length,buildMs:Date.now()-begin,inputSha256:sha(fs.readFileSync(raw))};
 await p.goto(pathToFileURL(html).href,{waitUntil:'load'});await wait(p,{t:0},'sf-canvas');await settle(p);
 r.initial=await info(p,'sf-canvas');oracle(r.initial.s);
 const range=tid(p,'sf-param-initialComp');await range.scrollIntoViewIfNeeded();
 r.parameter=await range.evaluate(e=>({value:e.value,valNumber:e.valueAsNumber,attribute:e.getAttribute('value'),step:e.step,text:e.parentElement?.innerText}));
 r.first=await cap(p,'21-actual-file-origin-calibrated-input.png');save();
 const step=p.getByRole('button',{name:'单步',exact:true});
 for(let i=1;i<=60;i++){
  await step.press('Enter');await wait(p,{t:i/60},'sf-canvas');
  if(i===59){r.up=await read(p,'sf-canvas');oracle(r.up);assert.ok(r.up.v1>0);}
 }
 await settle(p);r.down=await info(p,'sf-canvas');oracle(r.down.s);assert.ok(r.down.s.v1<0);
 const readouts=tid(p,'sf-spring-readouts');await readouts.scrollIntoViewIfNeeded();
 r.offlineDOM={t:Number(await readouts.getAttribute('data-sample-time')),text:await readouts.innerText(),
   v1:await tid(p,'sf-spring-v1').innerText(),v2:await tid(p,'sf-spring-v2').innerText(),
   N:await tid(p,'sf-spring-normalForceN').innerText(),gap:await tid(p,'sf-spring-gap').innerText()};
 near(r.offlineDOM.t,1,1e-9,'actual file held clock');
 assert.equal(r.offlineDOM.v1,r.offlineDOM.v2);assert.equal(r.offlineDOM.N,r.down.s.normalForceN.toFixed(3)+' N');
 assert.equal(r.offlineDOM.gap,'0.000 m');assert.ok(r.offlineDOM.text.includes('共同运动'));
 r.last=await cap(p,'22-actual-file-origin-tangent-return-no-gap.png');save();
 await step.press('Enter');await wait(p,{t:61/60},'sf-canvas');await settle(p);
 r.advanced=await read(p,'sf-canvas');oracle(r.advanced);
 await p.getByRole('button',{name:'复位',exact:true}).click();await wait(p,{t:0},'sf-canvas');await settle(p);
 r.restored=await read(p,'sf-canvas');assert.deepEqual(r.restored,r.initial.s);
}

try{
 assert.equal(git('rev-parse','HEAD:apps/web/src/components/SimulationStage.tsx'),staged);
 const exact=['simulations/mech-spring-separation/engine.ts','simulations/mech-spring-separation/plugin.ts','simulations/mech-spring-separation/presets.ts','simulations/mech-spring-separation/diagram.ts','apps/singlefile-exporter/src/SingleFileApp.tsx'];
 report.blobs=Object.fromEntries(exact.map(x=>[x,git('rev-parse','HEAD:'+x)]));
 assert.equal(git('diff','--name-only',base,'HEAD','--','apps','packages','simulations/mech-spring-separation'),'');
 const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(x=>{
  const n=path.join(d,x.name);return x.isDirectory()?walk(n):[[path.relative(dist,n),sha(fs.readFileSync(n))]];
 });
 const rows=walk(dist);report.dist={files:rows.length,sha256:sha(JSON.stringify(rows)),indexSha256:sha(fs.readFileSync(path.join(dist,'index.html')))};

 const host=await startDistServer();server=host.server;origin=host.origin;
 browser=await launchBrowser();report.browser=browser.version();save();
 await phase('zero-tangent-workbench-controls-and-real-SVG',{width:1280,height:720},studio);
 await phase('native-compact-generated-story5',{width:1024,height:576},compactStory);
 await phase('real-isolated-file-origin',{width:1280,height:800},realFile,true);
}catch(e){report.failure=String(e.stack??e);report.holds.push('initialization');}
finally{
 report.status=report.holds.length?'SCOPED_RED_OR_PARTIAL':'WITNESSES_READY_NOT_VISUALLY_SIGNED';
 save();await browser?.close();if(server)await new Promise(r=>server.close(r));
 console.log(JSON.stringify(report.phases.map(q=>({name:q.name,status:q.status,error:q.error}))));
 if(report.holds.length)process.exitCode=1;
}
