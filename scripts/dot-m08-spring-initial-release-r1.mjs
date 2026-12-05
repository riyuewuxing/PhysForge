import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const base='56bc1559b7797e4cc588d99f1ca08f4082ab3e3e', distCommit='62e3930f242aa8016bca9348830578e671ce29c5';
const staged='af47cc12458d86383c397c986ef9e1fe864e84df';
const model='mech-spring-separation',stock='spring-initial-release';
const dir=path.resolve('artifacts/v4-m08-initial-release-r1'),dist=path.resolve('apps/web/dist');
const f=n=>path.join(dir,n),raw=f('actual-initial-release-user-scene.json'),html=f('actual-initial-release-standalone.html');
const git=(...q)=>execFileSync('git',q,{encoding:'utf8'}).trim();
const sha=x=>createHash('sha256').update(x).digest('hex');
const near=(x,y,e,name)=>assert.ok(Number.isFinite(x)&&Math.abs(x-y)<e,name+': '+x+' vs '+y);
const close=(a,b,e=1e-9)=>typeof a==='number'&&Number.isFinite(a)&&Math.abs(a-b)<e;
const spec={mass1:1,mass2:2,springK:30,inclineDeg:30,initialComp:.4,externalForce:30};
const phi=Math.PI/6, w=Math.sqrt(30);
const report={source:git('rev-parse','HEAD'),base,staged,distCommit,scope:'only the ideal classroom spring-initial-release stock; nearest true frame, interfaces and worksheets; no old clip replay',
 run:process.env.GITHUB_RUN_ID,distOrigin:[47462995965,15908001908],retainedCDP:[47347270427,15847168820],retainedControls:[47347270427,15847794265],
 oracle:{parameters:spec,actualContactForce:0,hypotheticalRequiredForce:-2,atStart:{a1:7.1,a2:10.1},minRelativeAcceleration:3,initialEnergy:-3.48,noTerminal:true},phases:[],holds:[]};
let browser,server,origin;
fs.mkdirSync(dir,{recursive:true});
const save=()=>fs.writeFileSync(f('report.json'),JSON.stringify(report,null,2)+'\n');
const tid=(p,k)=>p.getByTestId(k);
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const cap=async(p,file)=>{const b=await p.screenshot({path:f(file),type:'png'});return {file,sha256:sha(b),bytes:b.length};};

function expected(t){
 const s1=-.4+(7.1/30)*(1-Math.cos(w*t)),s2=-.4+5.05*t*t;
 const v1=(7.1/w)*Math.sin(w*t),v2=10.1*t;
 return {s1,s2,v1,v2,a1:-30*s1-4.9,a2:10.1,gap:s2-s1,relativeVelocity:v2-v1,externalWork:151.5*t*t};
}
function oracle(s){
 assert.ok(s&&s.inclineDeg===30&&s.initialComp===.4&&s.externalForce===30,JSON.stringify(s));
 const o=expected(s.t);
 for(const k of Object.keys(o))near(s[k],o[k],k==='externalWork'?1e-8:1e-9,'independent '+k);
 near(s.energy-s.externalWork,-3.48,1e-8,'true energy less actual external work');
 assert.equal(s.normalForceN,0);assert.equal(s.separationTime,0);assert.equal(s.separationS,-.4);assert.equal(s.separationV,0);
 assert.equal(s.separated,1);assert.equal(s.terminal,0);
 if(s.t>0){assert.ok(s.gap>0&&s.relativeVelocity>0&&s.v2>0);assert.ok(s.a2-s.a1>=3-1e-10);}
 else{assert.equal(s.gap,0);assert.equal(s.relativeVelocity,0);}
 return o;
}

const read=(p,name='simulation-canvas')=>tid(p,name).evaluate(e=>JSON.parse(e.dataset.springRendered??'null'));
const wait=(p,q,name='simulation-canvas')=>p.waitForFunction(({q,name})=>{
 const a=document.querySelector('[data-testid="'+name+'"]');
 const s=JSON.parse(a?.dataset.springRendered??'null');
 return s&&s.inclineDeg===30&&s.initialComp===.4&&s.externalForce===30&&(q.t===undefined||Math.abs(s.t-q.t)<1e-9)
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
   const line=x=>({p:['x1','y1','x2','y2'].map(k=>a(x,k)),dash:x.getAttribute('stroke-dasharray'),head:x.hasAttribute('marker-end')});
   const actualLines=[...el.querySelectorAll('line')];
   const lines=actualLines.filter(x=>!x.closest('defs')).map(line);
   const paperRules=actualLines.filter(x=>x.closest('defs > pattern')).map(line);
   if(actualLines.length!==lines.length+paperRules.length)throw Error('unexpected non-world SVG line');
   const polylines=[...el.querySelectorAll('polyline')].map(x=>x.getAttribute('points').trim().split(/\s+/).map(s=>s.split(',').map(Number)));
   const deg=polygons.map(([a,b])=>Math.atan2(b[1]-a[1],b[0]-a[0])*180/Math.PI);
   return {size:[innerWidth,innerHeight,devicePixelRatio],texts,polygons,lines,paperRules,polylines,deg};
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

function polygonIntersection(poly,b){
 if(!b)return 0;
 const half=[['left',0,1],['right',0,-1],['top',1,1],['bottom',1,-1]];
 for(const [edge,k,sign] of half){
  const bound=b[edge],line=[];if(!poly.length)return 0;
  for(let i=0;i<poly.length;i++){
   const p=poly[i],q=poly[(i+1)%poly.length],inside=x=>(x[k]-bound)*sign>=0;
   if(inside(p))line.push(p);
   if(inside(p)!==inside(q)){const t=(bound-p[k])/(q[k]-p[k]);line.push([p[0]+t*(q[0]-p[0]),p[1]+t*(q[1]-p[1])]);}
  }
  poly=line;
 }
 return Math.abs(poly.reduce((s,u,i)=>{const v=poly[(i+1)%poly.length];return s+u[0]*v[1]-u[1]*v[0];},0))/2;
}
const bounds=a=>a.projected?.map(q=>({...q,visibleArea:polygonIntersection(q.poly,a.rect),formulaCut:polygonIntersection(q.poly,a.boxes['fullscreen-formula']),
 hudCut:polygonIntersection(q.poly,a.boxes['story-hud']),titleCut:polygonIntersection(q.poly,a.boxes['fullscreen-title']),
 bodyArea:polygonIntersection(q.poly,{left:-1e6,right:1e6,top:-1e6,bottom:1e6})}));
async function current(p,fullscreen=false){
 const z=await info(p);
 z.bodyVisibility=bounds(z);
 z.nativeContactRows=await p.evaluate(fullscreen=>{
  const host=fullscreen?document.querySelector('[data-testid=fullscreen-formula]'):document.querySelector('[data-formula-id="contact"]');
  return [...(host?.querySelectorAll('.pf-katex-row')??[])].map(n=>{
   const b=n.getBoundingClientRect();return {width:n.clientWidth,scroll:n.scrollWidth,rect:[b.x,b.y,b.width,b.height],annotations:[...n.querySelectorAll('annotation')].map(x=>x.textContent)};
  }).filter(x=>x.annotations.some(y=>y.includes('F_N=')||y.includes('F_{N,\\mathrm{req}}')));
 },fullscreen);
 return z;
}
function formulaAssessment(z,initial){
 const annotation=z.nativeContactRows.flatMap(x=>x.annotations).join(' ');
 return {found:z.nativeContactRows.length>0,overflows:z.nativeContactRows.filter(x=>x.scroll>x.width).map(x=>[x.width,x.scroll]),
  distinguishesRequiredFromActual:z.nativeContactRows.length>0&&/F_N=0\.000/.test(annotation)&&(!initial||/F_\{N,\\mathrm\{req\}\}\(0\)=-2\.000/.test(annotation)),
  a1Exact:annotation.includes('a_1='+z.s.a1.toFixed(3)),a2Exact:annotation.includes('a_2='+z.s.a2.toFixed(3))};
}
async function toggleValues(p){
 const key=tid(p,'btn-toggle-formula-values');
 if(await key.getAttribute('aria-pressed')!=='true')await key.click();
 await settle(p);
}
async function stockShot(p,r,k,file,initial,fullscreen=false){
 const d=await current(p,fullscreen);oracle(d.s);
 const assessment=formulaAssessment(d,initial);
 r[k]={...d,assessment,original:await cap(p,file)};save();
 return r[k];
}
const printLabels=['m₁','m₂','F弹','F外','N₁','N₂','m₁g','m₂g'];

function printedEvidence(obj){
 const i=obj.ink;const p=i.lines.map(l=>[[l.p[0],l.p[1]],[l.p[2],l.p[3]]]);
 for(const a of i.polylines)for(let j=1;j<a.length;j++)p.push([a[j-1],a[j]]);
 for(const a of i.polygons)for(let j=0;j<a.length;j++)p.push([a[j],a[(j+1)%a.length]]);
 const k=i.texts.filter(x=>printLabels.includes(x.label)||x.label.startsWith('分离')||x.label.startsWith('间隙 '));
 return {contactArrowText:i.texts.filter(x=>x.label==='F₁₂'||x.label==='F₂₁'),geometry:k.map(a=>{
  const d=(x,y)=>Math.hypot(Math.max(0,a.x-x,x-a.x-a.w),Math.max(0,a.y-y,y-a.y-a.h));
  let min=Infinity;
  for(const [x,y] of p){const n=Math.max(1,Math.ceil(Math.hypot(x[0]-y[0],x[1]-y[1])*4));for(let j=0;j<=n;j++)min=Math.min(min,d(x[0]+(y[0]-x[0])*j/n,x[1]+(y[1]-x[1])*j/n));}
  const other=i.texts.filter(x=>x!==a).map(x=>Math.hypot(Math.max(0,x.x-a.x-a.w,a.x-x.x-x.w),Math.max(0,x.y-a.y-a.h,a.y-x.y-x.h)));
  return {text:a.label,inkMin:min,textMin:Math.min(...other)};
 })};
}
async function studio(p,r,ctx){
 await select(p);await toggleValues(p);
 await stockShot(p,r,'initial','01-actual-stock-t0-workbench-math.png',true);
 await drawer(p);await tid(p,'tab-export-media').click();
 r.sourceScene=await exportClick(p,'btn-export-preset-json',raw);
 const scene=JSON.parse(fs.readFileSync(raw,'utf8'));
 assert.equal(scene.modelId,model);for(const [k,v] of Object.entries(spec))assert.equal(scene.params[k],v,k);
 r.print0=await realSVG(p,ctx,'02-actual-stock-t0-initial-worksheet');
 r.print0.assess=printedEvidence(r.print0);assert.equal(r.print0.assess.contactArrowText.length,0);save();
 await tid(p,'btn-close-export-studio').click();
 const step=tid(p,'topbar-transport').getByTestId('btn-step');
 await step.press('Enter');await wait(p,{t:1/60});await settle(p);
 await stockShot(p,r,'heldStep','03-actual-native-first-positive-gap.png',false);
 for(let k=2;k<=17;k++){await step.press('Enter');await wait(p,{t:k/60});}
 await settle(p);
 await stockShot(p,r,'free','04-actual-held-free-gap-workbench.png',false);
 await drawer(p);r.printFree=await realSVG(p,ctx,'05-actual-free-gap-worksheet');r.printFree.assess=printedEvidence(r.printFree);
 assert.equal(r.printFree.assess.contactArrowText.length,0);save();
 await tid(p,'btn-close-export-studio').click();assert.deepEqual(await read(p),r.free.s,'real SVG drawer is read-only');
 const t=tid(p,'topbar-transport');await t.getByTestId('btn-reset').click();await wait(p,{t:0});assert.deepEqual(await read(p),r.initial.s);
 await p.setViewportSize({width:3840,height:2160});await settle(p);
 if(!await tid(p,'btn-fullscreen-speech').isVisible())await tid(p,'btn-tools-menu').click();
 await tid(p,'btn-fullscreen-speech').click();await settle(p);
 await stockShot(p,r,'initialUHD','06-actual-3840x2160-fullscreen-stock-t0.png',true,true);
}
async function inputs(p,r){
 await select(p);await toggleValues(p);
 const box=tid(p,'param-slider-initialComp');
 if(!await box.isVisible())await p.locator('[data-testid="right-control-panel"] summary').filter({hasText:'更多参数与图层'}).first().click();
 await box.scrollIntoViewIfNeeded();await settle(p);
 const rd=async tag=>{r[tag]={range:await box.evaluate(n=>({actual:n.valueAsNumber,attr:Number(n.getAttribute('value')),step:Number(n.step),label:n.parentElement?.innerText})),
   state:await read(p),rawText:(await plotReadouts(p)).panel};save();return r[tag];};
 const comp=n=>p.waitForFunction(n=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.springRendered??'null')?.initialComp===n,n);
 let q=await rd('stock');
 assert.equal(q.range.actual,.4);assert.equal(q.range.step,.1);oracle(q.state);
 await box.press('ArrowRight');await comp(.5);await settle(p);q=await rd('exactZeroRequired');
 assert.equal(q.range.actual,.5);assert.equal(q.state.separated,1);assert.equal(q.state.separationTime,0);assert.equal(q.state.normalForceN,0);
 near(q.state.a1,10.1,1e-9,'boundary initial a1 equals a2; higher order opens');
 const step=tid(p,'topbar-transport').getByTestId('btn-step');
 await step.press('Enter');
 await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.springRendered??'null')?.t>0);await settle(p);
 r.higherOrderBoundary=await read(p);save();
 assert.ok(r.higherOrderBoundary.gap>0&&r.higherOrderBoundary.gap<1e-5&&r.higherOrderBoundary.normalForceN===0);
 await box.press('ArrowRight');await comp(.6);await settle(p);q=await rd('compressionCanSupplyPositive');
 assert.equal(q.range.actual,.6);assert.equal(q.state.t,0);assert.equal(q.state.separated,0);near(q.state.normalForceN,2,1e-9,'real initially compressive normal force');
 r.boundary=await cap(p,'08-actual-stock-neighbor-positive-contact-control.png');
 await tid(p,'preset-select').selectOption(stock);await wait(p,{t:0});await settle(p);
 r.restored=await read(p);oracle(r.restored);assert.deepEqual(r.restored,r.stock.state);
}
const errT=(a,b)=>Number.isFinite(a)?Math.abs(a-b):null;
async function live(p,r){
 await select(p);await toggleValues(p);
 const exp=tid(p,'btn-expand-oscilloscope');if(await exp.isVisible())await exp.click();
 await channel(p,'scope-channel-a','gap');await channel(p,'scope-channel-b','a1');
 const play=tid(p,'topbar-transport').getByTestId('btn-play-pause');await play.click();
 const rows=await p.evaluate(()=>new Promise((resolve,reject)=>{
  const q=k=>document.querySelector('[data-testid="'+k+'"]'),rows=[];let last=-1,end=performance.now()+6000;
  function tick(ms){const e=q('simulation-canvas'),s=JSON.parse(e?.dataset.springRendered??'null');
   const dom=q('spring-readouts'),plot=q('uplot-container'),values=document.querySelector('[data-formula-id="contact"]');
   if(s&&s.t>last){
    last=s.t;const d=plot?.dataset??{};
    rows.push({ms,s,readT:Number(dom?.dataset.sampleTime),plotT:Number(d.lastSampleT),n:Number(d.sampleCount),channels:[d.plotChannelA,d.plotChannelB],hasPlot:!!plot?.querySelector('canvas'),
     readA1:parseFloat(q('spring-a1')?.textContent??''),readGap:parseFloat(q('spring-gap')?.textContent??''),
     readN:parseFloat(q('spring-normalForceN')?.textContent??''),formula:[...(values?.querySelectorAll('annotation')??[])].map(x=>x.textContent)});
   }
   if(last>=.62)resolve(rows);else if(ms>end)reject(Error('real animation failed to reach .62s'));else requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
 }));
 await play.click();await settle(p);
 r.rows=rows;save();assert.ok(rows.length>=16,rows.length+' distinct true Canvas times');
 for(const q of rows){oracle(q.s);assert.deepEqual(q.channels,['gap','a1']);assert.equal(q.hasPlot,true);}
 const lt=rows.filter(x=>x.s.t>0),avg=(a)=>Math.max(0,...a.map(x=>x??0)),from=(q,k)=>errT(q[k],q.s.t);
 const errors=lt.filter(q=>Number.isFinite(q.readT)&&Number.isFinite(q.readA1)).map(q=>[Math.abs(expected(q.readT).a1-q.readA1),Math.abs(q.s.a1-q.readA1)]);
 r.metrics={count:lt.length,domStale:lt.filter(q=>!close(q.readT,q.s.t)).length,plotStale:lt.filter(q=>!close(q.plotT,q.s.t)).length,
  maxDomS:avg(lt.map(q=>from(q,'readT'))),maxPlotS:avg(lt.map(q=>from(q,'plotT'))),maxDOMAtOwnTimeA1:avg(errors.map(x=>x[0])),
  maxDOMAtCanvasTimeA1:avg(errors.map(x=>x[1])),maxCanvasVsVisibleGap:avg(lt.filter(q=>Number.isFinite(q.readGap)).map(q=>Math.abs(q.s.gap-q.readGap))),
  p50RAFWallMs:lt.slice(1).map((q,i)=>q.ms-lt[i].ms).sort((a,b)=>a-b)[Math.floor((lt.length-1)*.5)],
  p95RAFWallMs:lt.slice(1).map((q,i)=>q.ms-lt[i].ms).sort((a,b)=>a-b)[Math.floor((lt.length-1)*.95)]};
 r.settled=await plotReadouts(p);oracle(r.settled.s);
 await plotSettled(p,r.settled.s.t,'gap','a1');r.plot=await getPlot(p);r.held=await cap(p,'09-actual-live-release-settled-plot.png');save();
 near(r.settled.clock,r.settled.s.t,1e-9,'settled true readout clock');
 assert.equal(r.settled.normal,'0.000 N');
 const step=tid(p,'topbar-transport').getByTestId('btn-step');await step.press('Enter');await wait(p,{t:r.settled.s.t+1/60});await settle(p);
 const after=await plotReadouts(p);r.heldStep={...after,plot:await getPlot(p),stateOK:true};oracle(after.s);
 near(after.clock,after.s.t,1e-9,'held step formula');near(r.heldStep.plot.t,after.s.t,1e-9,'held step plot');assert.equal(after.normal,'0.000 N');
}
async function story(p,r){
 await select(p);await toggleValues(p);
 if(!await tid(p,'btn-fullscreen-speech').isVisible())await tid(p,'btn-tools-menu').click();
 await tid(p,'btn-fullscreen-speech').click();await tid(p,'btn-toggle-story').click();await settle(p);
 const hud=tid(p,'story-hud');await hud.getByRole('button',{name:/初始接触不可行/}).click();await wait(p,{t:0});await settle(p);
 r.progress=(await tid(p,'story-progress').innerText()).trim();assert.equal(r.progress,'6/6');
 const play=tid(p,'fullscreen-controls').getByTestId('btn-play-pause');
 await stockShot(p,r,'initial','11-actual-compact-Story6-stock-t0.png',true,true);
 for(const [key,t,n] of [['opening',.47,'12-actual-compact-Story6-opening.png'],['later',1.18,'13-actual-compact-Story6-growing-gap.png']]){
  await play.click();await wait(p,{min:t});await play.click();await settle(p);
  await stockShot(p,r,key,n,false,true);
 }
 r.storyHud=(await hud.innerText()).slice(0,1000);
 await tid(p,'btn-toggle-story').click();await hud.waitFor({state:'detached'});
 await tid(p,'btn-exit-fullscreen-speech').click();await settle(p);
 r.return={s:await read(p),preset:await tid(p,'preset-select').inputValue()};save();
 assert.deepEqual(r.return.s,r.later.s,'leave generated lesson without physical reset');
}
async function file(p,r){
 const req=JSON.parse(fs.readFileSync(raw,'utf8'));for(const [k,v] of Object.entries(spec))assert.equal(req.params[k],v);
 execFileSync('node',['apps/singlefile-exporter/export.mjs','--preset-file',raw,'--out',html],{encoding:'utf8',stdio:'pipe',timeout:120000});
 const b=fs.readFileSync(html);r.file={name:path.basename(html),bytes:b.length,sha256:sha(b),inputSha256:sha(fs.readFileSync(raw))};save();
 await p.goto(pathToFileURL(html).href,{waitUntil:'load'});assert.equal(new URL(p.url()).protocol,'file:');await wait(p,{t:0},'sf-canvas');await settle(p);
 const q=tid(p,'sf-spring-readouts');await q.scrollIntoViewIfNeeded();
 const vals=async()=>({t:Number(await q.getAttribute('data-sample-time')),state:await read(p,'sf-canvas'),text:await q.innerText(),
  normal:await tid(p,'sf-spring-normalForceN').innerText(),gap:await tid(p,'sf-spring-gap').innerText(),
  formula:await p.locator('[data-formula-id="contact"]').evaluate(x=>[...x.querySelectorAll('annotation')].map(e=>e.textContent))});
 r.initial=await vals();oracle(r.initial.state);assert.equal(r.initial.normal,'0.000 N');assert.equal(r.initial.gap,'0.000 m');
 r.initial.formulaOriginal=await cap(p,'21-actual-file-initial-release-from-user-scene.png');save();
 const step=p.getByRole('button',{name:'单步',exact:true});
 for(let i=1;i<=6;i++){await step.press('Enter');await wait(p,{t:i/60},'sf-canvas');}
 await q.scrollIntoViewIfNeeded();await settle(p);
 r.after=await vals();oracle(r.after.state);assert.equal(r.after.normal,'0.000 N');assert.ok(parseFloat(r.after.gap)>0);near(r.after.t,.1,1e-9,'offline current time');
 r.after.original=await cap(p,'22-actual-file-current-positive-gap.png');save();
 await p.getByRole('button',{name:'复位',exact:true}).click();await wait(p,{t:0},'sf-canvas');await settle(p);
 r.reset=await vals();assert.deepEqual(r.reset.state,r.initial.state);
}
try{
 assert.equal(git('rev-parse','HEAD:apps/web/src/components/SimulationStage.tsx'),staged);
 const product=['apps','packages','simulations','pnpm-lock.yaml','pnpm-workspace.yaml'];
 assert.equal(git('diff','--name-only',base,'HEAD','--',...product),'');
 assert.equal(git('diff','--name-only',distCommit,base,'--',...product),'');
 const names=['apps/web/src/components/SimulationStage.tsx','apps/web/src/stage/m08InclineStoryCamera.ts','apps/singlefile-exporter/src/SingleFileApp.tsx','simulations/mech-spring-separation/engine.ts','simulations/mech-spring-separation/plugin.ts','simulations/mech-spring-separation/presets.ts','simulations/mech-spring-separation/diagram.ts'];
 report.blobs=Object.fromEntries(names.map(k=>[k,git('rev-parse','HEAD:'+k)]));
 const walk=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(x=>{const n=path.join(d,x.name);return x.isDirectory()?walk(n):[path.relative(dist,n)];});
 const rows=walk(dist).sort().map(n=>[n,sha(fs.readFileSync(path.join(dist,n)))]);
 report.dist={files:rows.length,manifest:sha(JSON.stringify(rows)),index:sha(fs.readFileSync(path.join(dist,'index.html')))};
 assert.deepEqual(report.dist,{files:646,manifest:'6941a58290b7ad801afd7b263fc0addbc80b6e016f44ca45dd6239e40d5b34ea',index:'6d03f5a77df1775aac4065251c2fb7cb22246a6f234012232fb9338124e4bfca'});
 const host=await startDistServer();server=host.server;origin=host.origin;browser=await launchBrowser();report.browser=browser.version();save();
 await phase('ordinary-stock-held-and-real-print',{width:1280,height:720},studio);
 await phase('trusted-04-05-06-compression-boundary',{width:1280,height:720},inputs);
 await phase('real-live-CANVAS-formula-plot-clocks',{width:1280,height:720},live);
 await phase('genuine-compact-generated-Story6',{width:1024,height:576},story);
 await phase('genuine-file-origin-actual-user-scene',{width:1280,height:800},file,true);
}catch(e){report.failure=String(e.stack??e);report.holds.push('initialization');}
finally{
 report.status=report.holds.length?'SCOPED_HARNESS_OR_PRODUCT_HOLD':'WITNESSES_READY_FOR_NATIVE_REVIEW_NOT_STRICT';
 save();await browser?.close();if(server)await new Promise(r=>server.close(r));
 console.log(JSON.stringify(report.phases.map(q=>[q.name,q.status,q.error??null])));
 if(report.holds.length)process.exitCode=1;
}
