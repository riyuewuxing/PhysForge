import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const base='3a72ca9d30abd5b5217adadd75d19cfb1ed92c78', staged='a1d38af16e05806c0e11f658e90bfd571c6ec3f2';
const model='mech-spring-separation',stock='external-pull-early-sep';
const dir=path.resolve('artifacts/v4-m08-early-pull-native'),dist=path.resolve('apps/web/dist');
const id=k=>'[data-testid="'+k+'"]';
const f=name=>path.join(dir,name), raw=f('m08-early-pull-user-download.json'), html=f('m08-early-pull-real-user-file.html');
const git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim();
const sha=b=>createHash('sha256').update(b).digest('hex');
const near=(a,b,tol,msg)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<tol,msg+': '+a+' vs '+b);
fs.mkdirSync(dir,{recursive:true});
const report={scope:'only exact external-pull-early-sep, horizontal F=12N, contact separates while compressed; reuse older continuous actual video',
  source:git('rev-parse','HEAD'),base,stage:staged,run:process.env.GITHUB_RUN_ID,reusedNative:[47347270427,15847904046],phases:[],holds:[]};
let browser,server,origin;
const save=()=>fs.writeFileSync(f('report.json'),JSON.stringify(report,null,2)+'\n');
const tid=(p,k)=>p.getByTestId(k);
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const cap=async(p,file)=>{
 const b=await p.screenshot({path:f(file),type:'png'});return {file,sha256:sha(b),bytes:b.length};
};
const spec={mass1:1,mass2:2,springK:30,inclineDeg:0,initialComp:1,externalForce:12};
const phi=0,w0=Math.sqrt(10),w1=Math.sqrt(30),sep=Math.acos(3/7)/w0,V=4,sc=-.2;
const natural=sep+Math.atan(.2*w1/V)/w1;
function free(t){
 const u=t-sep,q=w1*u;
 const s1=-.2*Math.cos(q)+V*Math.sin(q)/w1,s2=sc+V*u+3*u*u;
 return {s1,s2,v1:.2*w1*Math.sin(q)+V*Math.cos(q),v2:V+6*u,gap:s2-s1};
}
report.oracle={parameters:spec,sep,sc,atReleaseSpeed:V,natural,initialE:15,
 proof:'after release, g=.2*((sqrt(30)*u)^2/2-(1-cos(sqrt(30)*u)))+4*(u-sin(sqrt(30)*u)/sqrt(30)), positive for u>0; finite visual witness does not imply stopping'};
function oracle(s){
 assert.ok(s&&s.inclineDeg===0&&s.initialComp===1&&s.externalForce===12);
 let out,N;
 if(!s.separated){
  const x=.4-1.4*Math.cos(w0*s.t),v=1.4*w0*Math.sin(w0*s.t);
  out={s1:x,s2:x,v1:v,v2:v,gap:0};N=-20*x-4;
  assert.ok(s.t<=sep+1e-9);
 }else{
  out=free(s.t);N=0;
  near(s.separationTime,sep,1e-10,'release before natural length');
  near(s.separationS,sc,1e-10,'actual -0.2m compression coordinate');
  near(s.separationV,V,1e-9,'same independent outgoing speeds');
  assert.ok(s.gap>0&&s.t>sep);
 }
 assert.equal(s.terminal,0,'positive pull and outgoing speed give no recontact in stock regime');
 for(const k of ['s1','s2','v1','v2','gap'])near(s[k],out[k],3e-8,'solver vs independent '+k);
 near(s.normalForceN,N,1e-8,'adjacent-block contact force, not the spring force');
 near(s.a1,-30*out.s1-N,1e-8,'signed along-slope acceleration of the spring block');
 near(s.a2,(12+N)/2,1e-8,'signed acceleration of the right pull block');
 near(s.relativeVelocity,out.v2-out.v1,1e-8,'signed gap derivative');
 near(s.energy,.5*out.v1**2+out.v2**2+15*out.s1**2,1e-8,'true mechanical energy');
 near(s.externalWork,12*(out.s2+1),1e-8,'W only from external force');
 near(s.energy-s.externalWork,15,1e-8,'mechanical energy minus work ledger');
 return out;
}
const read=(p,name='simulation-canvas')=>tid(p,name).evaluate(e=>JSON.parse(e.dataset.springRendered??'null'));
const wait=(p,q,name='simulation-canvas')=>p.waitForFunction(({q,name})=>{
 const a=document.querySelector('[data-testid="'+name+'"]');
 const s=JSON.parse(a?.dataset.springRendered??'null');
 return s&&s.inclineDeg===0&&(q.force===undefined||s.externalForce===q.force)&&(q.t===undefined||Math.abs(s.t-q.t)<1e-9)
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
 await tid(p,'preset-select').selectOption(stock);await wait(p,{t:0,force:12});await settle(p);oracle(await read(p));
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
  assert.equal(ink.deg.length,2);for(const deg of ink.deg)near(deg,0,.025,'actual horizontal printed box');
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
async function selectNamed(p){
 const pick=tid(p,'preset-select');
 // Use the stock option through the actual HTML selector. The numeric and
 // transport witnesses also record independent trusted keyboard/pointer events.
 await pick.selectOption(stock);await wait(p,{t:0,force:12});await settle(p);
 assert.equal(await pick.inputValue(),stock);
}
async function studio(p,r,ctx){
 await select(p);
 const initial=await read(p),param=tid(p,'param-slider-externalForce');
 assert.equal(await param.inputValue(),'12');assert.equal(await param.getAttribute('step'),'2');
 await param.press('ArrowRight');await wait(p,{t:0,force:14});await settle(p);
 const x=await read(p);
 near(x.normalForceN,46/3,1e-9,'actual initial normal after keyboard edit');
 near(x.a1,44/3,1e-9,'actual initial acceleration after keyboard edit');
 const critical=await p.locator('[data-formula-id="critical"] annotation').allTextContents();
 r.slider={state:x,value:await param.inputValue(),critical,original:await cap(p,'01-actual-right-pull-keyboard-14N.png')};save();
 await selectNamed(p);assert.deepEqual(await read(p),initial);
 await drawer(p);await tid(p,'tab-export-media').click();
 r.userJSON=await exportClick(p,'btn-export-preset-json',raw);save();
 const scene=JSON.parse(fs.readFileSync(raw,'utf8'));assert.equal(scene.modelId,model);
 for(const [k,v] of Object.entries(spec))assert.equal(scene.params[k],v,k+' exact selected stock');
 r.printStart=await realSVG(p,ctx,'02-actual-early-pull-coupled-worksheet');save();
 await tid(p,'btn-close-export-studio').click();
 if(await tid(p,'btn-expand-oscilloscope').isVisible())await tid(p,'btn-expand-oscilloscope').click();
 await tid(p,'floating-scope-dock').waitFor();
 const button=tid(p,'btn-toggle-formula-values');
 if(await button.getAttribute('aria-pressed')!=='true')await button.click();
 const transport=tid(p,'topbar-transport'),step=transport.getByTestId('btn-step'),play=transport.getByTestId('btn-play-pause');
 for(let i=1;i<=21;i++){await step.press('Enter');await wait(p,{t:i/60});}
 await plotSettled(p,21/60,'normalForceN','a1');await settle(p);
 const before=await readAt(p,r,'releaseBefore','03-actual-last-coupled-step.png');
 assert.equal(before.s.separated,0);assert.ok(before.s.normalForceN>0&&before.s.s1<sc);
 await step.press('Enter');await wait(p,{t:22/60});await plotSettled(p,22/60,'normalForceN','a1');await settle(p);
 const after=await readAt(p,r,'releaseAfter','04-actual-open-while-spring-still-compressed.png');
 assert.equal(after.s.separated,1);assert.ok(after.s.gap>0&&after.s.gap<1e-4&&after.s.s1<0&&after.s.s2<0&&after.s.a1>0);
 await drawer(p);r.printCompressed=await realSVG(p,ctx,'05-actual-free-compressed-worksheet');save();
 await tid(p,'btn-close-export-studio').click();assert.deepEqual(await read(p),after.s);
 for(let i=23;i<=25;i++){
  await step.press('Enter');await wait(p,{t:i/60});await settle(p);
  if(i===24){r.stillCompressed=await info(p);oracle(r.stillCompressed.s);assert.ok(r.stillCompressed.s.s1<0);r.stillCompressed.original=await cap(p,'06-actual-open-before-natural-length.png');}
  if(i===25){r.beyondNatural=await info(p);oracle(r.beyondNatural.s);assert.ok(r.beyondNatural.s.s1>0&&r.beyondNatural.s.gap>0);r.beyondNatural.original=await cap(p,'07-actual-open-after-natural-length.png');}
 }save();
 await transport.getByTestId('btn-reset').click();await wait(p,{t:0});await settle(p);
 assert.deepEqual(await read(p),initial);
 await p.evaluate(()=>{
  const sel=k=>document.querySelector('[data-testid="'+k+'"]');
  window.__m08RafSamples=[];
  const tick=()=>{
   const s=JSON.parse(sel('simulation-canvas')?.dataset.springRendered??'null');
   const d=sel('spring-readouts')?.dataset.sampleTime,plot=sel('uplot-container')?.dataset.lastSampleT;
   const ann=[...document.querySelectorAll('[data-formula-id="contact"] annotation')].map(n=>n.textContent);
   window.__m08RafSamples.push({ms:performance.now(),s,dom:d===undefined?null:Number(d),plot:plot===undefined?null:Number(plot),ann});
   if(window.__m08RafSamples.length<650)window.__m08RAF=requestAnimationFrame(tick);
  };
  window.__m08RAF=requestAnimationFrame(tick);
 });
 await play.click();await wait(p,{min:.68,terminal:0});await play.click();await settle(p);
 r.live=await p.evaluate(()=>{cancelAnimationFrame(window.__m08RAF);return window.__m08RafSamples;});save();
 assert.ok(r.live.some(x=>x.s?.t>.2&&x.s.separated===0)&&r.live.some(x=>x.s?.t>.48&&x.s.separated===1),'real across-equation living states');
 for(const q of r.live)if(q.s)oracle(q.s);
 const held=await read(p);
 await p.waitForTimeout(100);assert.deepEqual(await read(p),held,'real Pause prevents change, not a terminal');
 await step.press('Enter');await wait(p,{t:held.t+1/60});await settle(p);
 const t=(await read(p)).t;
 await plotSettled(p,t,'normalForceN','a1');
 const scope=await readAt(p,r,'scopeBefore','08-actual-held-work-and-force-plot.png');
 assert.equal(scope.plot.units,'separate');assert.ok(scope.s.externalWork>0&&scope.s.gap>.4);
 await channel(p,'scope-channel-a','v1');await channel(p,'scope-channel-b','v2');
 await plotSettled(p,t,'v1','v2');await settle(p);
 const v=await readAt(p,r,'scopeVelocities','09-actual-held-independent-velocities.png');
 assert.equal(v.plot.units,'shared');assert.equal(v.plot.n,scope.plot.n);assert.deepEqual(v.s,scope.s);
 await channel(p,'scope-channel-a','normalForceN');await channel(p,'scope-channel-b','a1');
 await plotSettled(p,t,'normalForceN','a1');await settle(p);assert.deepEqual(await getPlot(p),scope.plot);
 await p.setViewportSize({width:3840,height:2160});await settle(p);
 if(!(await tid(p,'btn-fullscreen-speech').isVisible()))await tid(p,'btn-tools-menu').click();
 await tid(p,'btn-fullscreen-speech').click();await settle(p);
 r.uHDfree=await info(p);oracle(r.uHDfree.s);assert.deepEqual(r.uHDfree.s,v.s);
 r.uHDfree.original=await cap(p,'10-actual-UHD-visible-free-gap.png');save();
}
async function compactStory(p,r){
 await select(p);
 if(!(await tid(p,'btn-fullscreen-speech').isVisible()))await tid(p,'btn-tools-menu').click();
 await tid(p,'btn-fullscreen-speech').click();await tid(p,'btn-toggle-story').click();
 const hud=tid(p,'story-hud'),beat=hud.getByRole('button',{name:/施加恒定拉力提前分离/});
 await beat.click();await wait(p,{t:0,force:12});await settle(p);
 assert.equal((await tid(p,'story-progress').innerText()).trim(),'3/6');
 const snaps=[];
 const pick=async(name)=>{
  const z=await info(p);oracle(z.s);z.photo=await cap(p,name+'.png');snaps.push(z);r.snaps=snaps;save();return z;
 };
 await pick('11-native-1024-Story3-initial');
 const play=tid(p,'fullscreen-controls').getByTestId('btn-play-pause');
 await play.click();await wait(p,{min:.365,terminal:0});await play.click();await settle(p);
 const opening=await pick('12-native-1024-Story3-real-opening');
 assert.ok(opening.s.separated===1&&opening.s.gap>0);
 r.openingStillCompressed=opening.s.s1<0;
 await play.click();await wait(p,{min:.72,terminal:0});await play.click();await settle(p);
 const last=await pick('13-native-1024-Story3-real-visible-gap');assert.ok(last.s.gap>.6&&last.s.terminal===0);
 await p.waitForTimeout(100);assert.deepEqual(await read(p),last.s,'held live video, no invented terminal clock');
 await tid(p,'btn-toggle-story').click();await hud.waitFor({state:'detached'});
 await tid(p,'btn-exit-fullscreen-speech').click();await settle(p);
 r.return={selected:await tid(p,'preset-select').inputValue(),s:await read(p)};
 assert.deepEqual(r.return.s,last.s,'real Story exit holds exact physics');
}
async function realFile(p,r){
 assert.ok(fs.existsSync(raw),'no actual exported input');
 const start=Date.now();
 execFileSync('node',['apps/singlefile-exporter/export.mjs','--preset-file',raw,'--out',html],{encoding:'utf8',stdio:'pipe',timeout:120000});
 const b=fs.readFileSync(html);r.file={name:path.basename(html),sha256:sha(b),bytes:b.length,buildMs:Date.now()-start,inputSha256:sha(fs.readFileSync(raw))};
 await p.goto(pathToFileURL(html).href,{waitUntil:'load'});await wait(p,{t:0,force:12},'sf-canvas');await settle(p);
 r.initial=await info(p,'sf-canvas');oracle(r.initial.s);r.first=await cap(p,'21-actual-file-origin-initial.png');save();
 const step=p.getByRole('button',{name:'单步',exact:true});
 for(let i=1;i<=22;i++){await step.press('Enter');await wait(p,{t:i/60},'sf-canvas');}
 await settle(p);
 r.firstFree=await info(p,'sf-canvas');oracle(r.firstFree.s);
 assert.ok(r.firstFree.s.s1<0&&r.firstFree.s.gap>0);
 r.freeNative=await cap(p,'22-actual-file-origin-open-compressed.png');save();
 const play=tid(p,'sf-play-pause');await play.click();await wait(p,{min:.60,terminal:0},'sf-canvas');await play.click();await settle(p);
 r.held=await info(p,'sf-canvas');oracle(r.held.s);
 const readouts=tid(p,'sf-spring-readouts');
 r.offlineDOM={t:Number(await readouts.getAttribute('data-sample-time')),text:await readouts.innerText(),
   v1:await tid(p,'sf-spring-v1').innerText(),v2:await tid(p,'sf-spring-v2').innerText(),
   contact:await tid(p,'sf-spring-normalForceN').innerText(),work:await tid(p,'sf-spring-externalWork').innerText()};
 near(r.offlineDOM.t,r.held.s.t,1e-9,'real file held clock matches');
 assert.equal(r.offlineDOM.contact,'0.000 N');
 assert.equal(r.offlineDOM.work,r.held.s.externalWork.toFixed(3)+' J');
 assert.equal(r.offlineDOM.v1,r.held.s.v1.toFixed(3)+' m/s');
 assert.equal(r.offlineDOM.v2,r.held.s.v2.toFixed(3)+' m/s');
 r.last=await cap(p,'23-actual-file-origin-held-free-work.png');save();
 await step.press('Enter');await wait(p,{t:r.held.s.t+1/60},'sf-canvas');await settle(p);
 r.advanced=await read(p,'sf-canvas');oracle(r.advanced);
 assert.equal(r.advanced.terminal,0,'no fictitious speed cutoff');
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
 await phase('early-pull-workbench-controls-and-real-svg',{width:1280,height:720},studio);
 await phase('native-compact-generated-story3',{width:1024,height:576},compactStory);
 await phase('real-isolated-file-origin',{width:1280,height:800},realFile,true);
}catch(e){report.failure=String(e.stack??e);report.holds.push('initialization');}
finally{
 report.status=report.holds.length?'SCOPED_RED_OR_PARTIAL':'WITNESSES_READY_NOT_VISUALLY_SIGNED';
 save();await browser?.close();if(server)await new Promise(r=>server.close(r));
 console.log(JSON.stringify(report.phases.map(q=>({name:q.name,status:q.status,error:q.error}))));
 if(report.holds.length)process.exitCode=1;
}
