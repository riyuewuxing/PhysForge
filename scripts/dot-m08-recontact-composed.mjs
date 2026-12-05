import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const base='d72d7d4369921b1ed0c73b94ba66b052bcc10eda', staged='b7844a105b1b3892cc96b36bd7543ab8a45b2228';
const model='mech-spring-separation',stock='spring-recontact';
const dir=path.resolve('artifacts/v4-m08-recontact-composed'),dist=path.resolve('apps/web/dist');
const id=k=>'[data-testid="'+k+'"]';
const f=name=>path.join(dir,name), raw=f('m08-recontact-user-download.json'), html=f('m08-recontact-real-user-file.html');
const git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim();
const sha=b=>createHash('sha256').update(b).digest('hex');
const near=(a,b,tol,msg)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<tol,msg+': '+a+' vs '+b);
fs.mkdirSync(dir,{recursive:true});
const report={scope:'only exact spring-recontact, 30° k=30, cloud witness; prior full native motion archived separately',
  source:git('rev-parse','HEAD'),base,stage:staged,run:process.env.GITHUB_RUN_ID,reusedNative:[47347270427,15849415363],phases:[],holds:[]};
let browser,server,origin;
const save=()=>fs.writeFileSync(f('report.json'),JSON.stringify(report,null,2)+'\n');
const tid=(p,k)=>p.getByTestId(k);
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const cap=async(p,file)=>{
 const b=await p.screenshot({path:f(file),type:'png'});return {file,sha256:sha(b),bytes:b.length};
};
const spec={mass1:1,mass2:2,springK:30,inclineDeg:30,initialComp:1.2,externalForce:0};
const phi=Math.PI/6,G=9.8*Math.sin(phi),Keq=-(3*G)/30,w0=Math.sqrt(10),w1=Math.sqrt(30);
const a0=-1.2-Keq,sep=Math.acos(-Keq/a0)/w0,V=-a0*w0*Math.sin(w0*sep),Keq1=-G/30;
const free=u=>{
 const a=w1*u, s1=Keq1*(1-Math.cos(a))+V*Math.sin(a)/w1, s2=V*u-.5*G*u*u;
 return {s1,s2,v1:Keq1*w1*Math.sin(a)+V*Math.cos(a),v2:V-G*u,gap:s2-s1};
};
let lo=.001,hi=lo;
while(free(hi).gap>0&&hi<3){lo=hi;hi+=.001}
assert.ok(hi<3);
for(let i=0;i<70;i++){const m=(lo+hi)/2;if(free(m).gap>0)lo=m;else hi=m;}
const terminal=sep+hi;
report.oracle={parameters:spec,sep,V,terminal,freeTerminal:free(hi),relativeTerminal:free(hi).v2-free(hi).v1,initialE:3.96};
function oracle(s){
 assert.ok(s&&s.inclineDeg===30&&s.initialComp===1.2&&s.externalForce===0);
 let out,N;
 if(s.separated===0){
  const x=Keq+a0*Math.cos(w0*s.t),v=-a0*w0*Math.sin(w0*s.t);
  out={s1:x,s2:x,v1:v,v2:v,gap:0};N=-60*x/3;
  assert.ok(s.t<=sep+1e-9);
 }else{
  out=free(s.t-sep);N=0;
  near(s.separationTime,sep,1e-10,'true release time for k=30');
  near(s.separationS,0,1e-10,'natural length');
  near(s.separationV,V,1e-9,'same release velocities');
  near(s.a2,-G,1e-8,'free m2 signed acceleration');
  near(s.a1,-30*out.s1-G,1e-8,'spring block signed acceleration');
  if(s.terminal){
   near(s.t,terminal,3e-10,'true first recontact event');
   assert.ok(s.v1>0&&s.v2<0&&s.relativeVelocity<-3.65);
   near(s.gap,0,1e-9,'no penetration or rebound');
  }else assert.ok(s.gap>0);
 }
 for(const k of ['s1','s2','v1','v2','gap'])near(s[k],out[k],3e-8,'solver vs independent '+k);
 near(s.normalForceN,N,1e-8,'force positivity then free zero');
 near(s.relativeVelocity,out.v2-out.v1,1e-8,'true signed closing rate');
 near(s.a1,s.separated?-30*out.s1-G:-10*out.s1-G,1e-8,'a1 uphill positive');
 near(s.a2,s.separated?-G:-10*out.s2-G,1e-8,'a2 uphill positive');
 near(s.energy,3.96,1e-8,'actual mechanical energy');
 near(s.externalWork,0,1e-10,'no along-slope external work');
 return out;
}
const read=(p,name='simulation-canvas')=>tid(p,name).evaluate(e=>JSON.parse(e.dataset.springRendered??'null'));
const wait=(p,q,name='simulation-canvas')=>p.waitForFunction(({q,name})=>{
 const a=document.querySelector('[data-testid="'+name+'"]');
 const s=JSON.parse(a?.dataset.springRendered??'null');
 return s&&s.inclineDeg===30&&(q.t===undefined||Math.abs(s.t-q.t)<1e-9)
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
  assert.equal(ink.deg.length,2);for(const deg of ink.deg)near(deg,-30,.03,'actual tilted printed box');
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
 await select(p);
 const initial=await read(p),a=await info(p),q=a.view,b=a.rect,ppm=.24*Math.min(q.width,q.height)*q.scale;
 const point=(s,h)=>[b.left+.45*q.width+q.offsetX+ppm*(s*Math.cos(phi)-h*Math.sin(phi)),b.top+.5*q.height+q.offsetY-ppm*(s*Math.sin(phi)+h*Math.cos(phi))];
 const from=point(-1.2,.4),to=point(-.9,.4);
 const target=await p.evaluate(([x,y])=>document.elementFromPoint(x,y)?.closest('[data-testid]')?.dataset.testid,from);
 assert.equal(target,'simulation-canvas');
 await p.mouse.move(...from);await settle(p);
 await p.mouse.down();await p.mouse.move(...to,{steps:6});await p.mouse.up();
 await p.waitForFunction(()=>Math.abs(JSON.parse(document.querySelector('[data-testid=simulation-canvas]').dataset.springRendered).initialComp-.9)<1e-8);
 await settle(p);
 const changed=await read(p);
 near(changed.t,0,1e-9,'grip changes initial compression only');
 near(changed.s1,-.9,1e-9,'actual legal initial compression');
 near(changed.normalForceN,18,1e-9,'coupled force at changed initial state');
 r.grip={from,to,target,state:changed,original:await cap(p,'01-workbench-real-compression-grip.png')};
 await tid(p,'preset-select').selectOption(stock);await wait(p,{t:0});await settle(p);
 assert.deepEqual(await read(p),initial,'real original preset returns exact initial');
 await drawer(p);await tid(p,'tab-export-media').click();
 r.userJSON=await exportClick(p,'btn-export-preset-json',raw);save();
 const scene=JSON.parse(fs.readFileSync(raw,'utf8'));assert.equal(scene.modelId,model);
 for(const [k,v] of Object.entries(spec))assert.equal(scene.params[k],v,k+' exact selected stock');
 r.printStart=await realSVG(p,ctx,'02-actual-contact-worksheet');save();
 await tid(p,'btn-close-export-studio').click();
 if(await tid(p,'btn-expand-oscilloscope').isVisible())await tid(p,'btn-expand-oscilloscope').click();
 await tid(p,'floating-scope-dock').waitFor();
 const button=tid(p,'btn-toggle-formula-values');
 if(await button.getAttribute('aria-pressed')!=='true')await button.click();
 const transport=tid(p,'topbar-transport'),step=transport.getByTestId('btn-step'),play=transport.getByTestId('btn-play-pause');
 for(let i=1;i<=44;i++){await step.press('Enter');await wait(p,{t:i/60});}
 await plotSettled(p,44/60,'normalForceN','a1');await settle(p);
 const before=await readAt(p,r,'releaseBefore','03-workbench-last-coupled-step.png');
 assert.equal(before.s.separated,0);assert.ok(before.s.normalForceN>0);
 await step.press('Enter');await wait(p,{t:45/60});await plotSettled(p,45/60,'normalForceN','a1');await settle(p);
 const after=await readAt(p,r,'releaseAfter','04-workbench-first-free-step.png');
 assert.equal(after.s.separated,1);assert.ok(after.s.gap>0&&after.s.gap<1e-4);
 await p.evaluate(()=>{
  const sel=k=>document.querySelector('[data-testid="'+k+'"]');
  window.__m08RafSamples=[];
  const tick=()=>{
   const s=JSON.parse(sel('simulation-canvas')?.dataset.springRendered??'null');
   const d=sel('spring-readouts')?.dataset.sampleTime,plot=sel('uplot-container')?.dataset.lastSampleT;
   const ann=[...document.querySelectorAll('[data-formula-id="contact"] annotation')].map(n=>n.textContent);
   window.__m08RafSamples.push({ms:performance.now(),s,dom:d===undefined?null:Number(d),plot:plot===undefined?null:Number(plot),ann});
   if(window.__m08RafSamples.length<600)window.__m08RAF=requestAnimationFrame(tick);
  };
  window.__m08RAF=requestAnimationFrame(tick);
 });
 await play.click();await wait(p,{terminal:1});await settle(p);
 r.live=await p.evaluate(()=>{cancelAnimationFrame(window.__m08RAF);return window.__m08RafSamples;});save();
 assert.ok(r.live.some(x=>x.s?.t>after.s.t+.1&&x.s.terminal===0),'actually changed live frames');
 for(const x of r.live)if(x.s)oracle(x.s);
 const terminalState=await read(p);
 await plotSettled(p,terminalState.t,'normalForceN','a1');await settle(p);
 const terminalShot=await readAt(p,r,'terminalMixed','05-workbench-recontact-frozen-force.png');
 assert.equal(terminalShot.s.terminal,1);assert.equal(terminalShot.plot.units,'separate');
 await channel(p,'scope-channel-a','v1');await channel(p,'scope-channel-b','v2');
 await plotSettled(p,terminalShot.s.t,'v1','v2');await settle(p);
 r.terminalV=await readAt(p,r,'terminalV','06-workbench-recontact-frozen-velocities.png');
 assert.equal(r.terminalV.plot.units,'shared');assert.equal(r.terminalV.plot.n,terminalShot.plot.n);assert.deepEqual(r.terminalV.s,terminalShot.s);
 await channel(p,'scope-channel-a','normalForceN');await channel(p,'scope-channel-b','a1');
 await plotSettled(p,terminalShot.s.t,'normalForceN','a1');await settle(p);assert.deepEqual(await getPlot(p),terminalShot.plot);
 if(await step.isEnabled()){await step.press('Enter');await settle(p);r.terminalStep='trusted Enter';}
 else r.terminalStep='disabled on actual UI at terminal';
 assert.deepEqual(await read(p),terminalShot.s,'terminal never advances');assert.deepEqual(await getPlot(p),terminalShot.plot);
 await drawer(p);r.printStop=await realSVG(p,ctx,'07-actual-recontact-terminal-worksheet');save();
 await tid(p,'btn-close-export-studio').click();assert.deepEqual(await read(p),terminalShot.s);
 await p.setViewportSize({width:3840,height:2160});await settle(p);
 if(!(await tid(p,'btn-fullscreen-speech').isVisible()))await tid(p,'btn-tools-menu').click();
 await tid(p,'btn-fullscreen-speech').click();await settle(p);
 r.terminalUHD=await info(p);oracle(r.terminalUHD.s);assert.deepEqual(r.terminalUHD.s,terminalShot.s);
 r.terminalUHD.original=await cap(p,'08-native-UHD-recontact-frozen.png');save();
}
async function compactStory(p,r){
 await select(p);
 if(!(await tid(p,'btn-fullscreen-speech').isVisible()))await tid(p,'btn-tools-menu').click();
 await tid(p,'btn-fullscreen-speech').click();await tid(p,'btn-toggle-story').click();
 const hud=tid(p,'story-hud'),beat=hud.getByRole('button',{name:/斜面分离后首次再接触/});
 await beat.click();await wait(p,{t:0});await settle(p);
 assert.equal((await tid(p,'story-progress').innerText()).trim(),'4/6');
 const snaps=[];
 const pick=async(name)=>{
  const z=await info(p);oracle(z.s);z.photo=await cap(p,name+'.png');snaps.push(z);r.snaps=snaps;save();return z;
 };
 const initial=await pick('11-native-1024-Story4-initial');
 const play=tid(p,'fullscreen-controls').getByTestId('btn-play-pause');
 await play.click();await wait(p,{min:1.27,terminal:0});await play.click();await settle(p);
 const mid=await pick('12-native-1024-Story4-real-gap');
 assert.equal(mid.view.recontactStockStory,true);assert.equal(mid.s.separated,1);assert.ok(mid.s.gap>.15&&mid.s.t<terminal);
 await play.click();await wait(p,{terminal:1});await settle(p);
 const last=await pick('13-native-1024-Story4-real-recontact');
 for(const z of [initial,mid,last]){assert.ok(z.projected.every(x=>x.overlapFormulaBBox===0&&x.overlapHudBBox===0&&x.canvasContainedX));assert.deepEqual(z.view,initial.view);}
 await p.waitForTimeout(100);assert.deepEqual(await read(p),last.s);
 await tid(p,'btn-toggle-story').click();await hud.waitFor({state:'detached'});
 await tid(p,'btn-exit-fullscreen-speech').click();await settle(p);
 r.return={selected:await tid(p,'preset-select').inputValue(),s:await read(p)};
 assert.deepEqual(r.return.s,last.s,'real Story exit holds exact physics');
}
async function realFile(p,r){
 assert.ok(fs.existsSync(raw),'no true exported stock bytes');
 const start=Date.now();
 execFileSync('node',['apps/singlefile-exporter/export.mjs','--preset-file',raw,'--out',html],{encoding:'utf8',stdio:'pipe',timeout:120000});
 const b=fs.readFileSync(html);r.file={name:path.basename(html),sha256:sha(b),bytes:b.length,buildMs:Date.now()-start,inputSha256:sha(fs.readFileSync(raw))};
 await p.goto(pathToFileURL(html).href,{waitUntil:'load'});
 await wait(p,{t:0},'sf-canvas');await settle(p);
 r.initial=await info(p,'sf-canvas');oracle(r.initial.s);
 r.first=await cap(p,'21-recontact-file-offline-contact.png');
 const step=p.getByRole('button',{name:'单步',exact:true});await step.click();
 await wait(p,{t:1/60},'sf-canvas');await settle(p);
 r.step=await read(p,'sf-canvas');oracle(r.step);
 await tid(p,'sf-play-pause').click();
 await wait(p,{terminal:1},'sf-canvas');await settle(p);
 r.stop=await info(p,'sf-canvas');oracle(r.stop.s);
 const readouts=tid(p,'sf-spring-readouts');
 r.offlineDOM={t:Number(await readouts.getAttribute('data-sample-time')),text:await readouts.innerText(),
   v1:await tid(p,'sf-spring-v1').innerText(),v2:await tid(p,'sf-spring-v2').innerText(),
   contact:await tid(p,'sf-spring-normalForceN').innerText(),readoutTerminal:(await readouts.innerText()).includes('碰撞前停止')};
 r.last=await cap(p,'22-recontact-file-offline-terminal.png');
 near(r.offlineDOM.t,r.stop.s.t,1e-9,'terminal DOM and actual Canvas same time');
 assert.match(r.offlineDOM.v1,/^1\.003 /);assert.match(r.offlineDOM.v2,/^-2\.652 /);
 assert.match(r.offlineDOM.contact,/^0\.000 /);assert.ok(r.offlineDOM.readoutTerminal);
 await step.click();await settle(p);assert.deepEqual(await read(p,'sf-canvas'),r.stop.s,'terminal file step cannot invent later motion');
 await p.getByRole('button',{name:'复位',exact:true}).click();await wait(p,{t:0},'sf-canvas');await settle(p);
 r.restored=await read(p,'sf-canvas');assert.deepEqual(r.restored,r.initial.s);
}
async function onlyActualClock(p,r){
 await select(p);const expand=tid(p,'btn-expand-oscilloscope');if(await expand.isVisible())await expand.click();
 const btn=tid(p,'btn-toggle-formula-values');if(await btn.getAttribute('aria-pressed')!=='true')await btn.click();
 const play=tid(p,'topbar-transport').getByTestId('btn-play-pause');await play.click();
 const rows=await p.evaluate(()=>new Promise((ok,no)=>{
  const q=k=>document.querySelector('[data-testid="'+k+'"]'),a1=()=>parseFloat(q('spring-a1')?.innerText??'');
  let rows=[],last=-1,ttl=performance.now()+6500;
  function f(ms){const s=JSON.parse(q('simulation-canvas')?.dataset.springRendered??'null');
   if(s&&s.t>last){last=s.t;rows.push({s,dom:Number(q('spring-readouts')?.dataset.sampleTime),plot:Number(q('uplot-container')?.dataset.lastSampleT),a1:a1()});}
   if(s?.terminal===1)ok(rows);else if(ms>ttl)no(new Error('real spring did not reach first contact boundary'));else requestAnimationFrame(f);
  }requestAnimationFrame(f);
 }));
 fs.writeFileSync(f('real-live-recontact-sample-readback.json'),JSON.stringify(rows));r.rows=rows.length;
 r.domLag=Math.max(...rows.map(q=>Math.abs(q.s.t-q.dom)));r.plotLag=Math.max(...rows.map(q=>Math.abs(q.s.t-q.plot)));
 r.a1displayWorst=Math.max(...rows.map(q=>Math.abs(q.s.a1-q.a1)));save();
 assert.ok(rows.length>=70&&r.a1displayWorst<.000501&&r.domLag<1e-8&&r.plotLag<1e-8);
 for(const x of rows)oracle(x.s);r.terminal=await info(p);await cap(p,'21-live-terminal-workbench.png');save();
}
try{
 const host=await startDistServer();server=host.server;origin=host.origin;browser=await launchBrowser();
 await phase('native-compact-generated-story4',{width:1024,height:576},compactStory);
 await phase('true-aligned-current-play',{width:1280,height:720},onlyActualClock);
}catch(e){report.failure=String(e.stack??e);report.holds.push('initialization');}
finally{
 report.status=report.holds.length?'SCOPED_RED_OR_PARTIAL':'WITNESSES_READY_NOT_VISUALLY_SIGNED';
 save();await browser?.close();if(server)await new Promise(r=>server.close(r));
 if(report.holds.length)process.exitCode=1;
}
