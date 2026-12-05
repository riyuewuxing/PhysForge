import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const base='ed7c94b11d172dc84c9dd41ef8d1bfd21f75b5a3', staged='27d415304bc4f4ba28fe838a0a49cf587bba0b32';
const model='mech-spring-separation',stock='spring-zero-tangent';
const dir=path.resolve('artifacts/v4-m08-zero-tangent-native-r2'),dist=path.resolve('apps/web/dist');
const id=k=>'[data-testid="'+k+'"]';
const f=name=>path.join(dir,name), raw=path.resolve('native-zero-tangent-r1/m08-zero-tangent-user-download.json'), html=f('m08-zero-tangent-real-user-file.html');
const git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim();
const sha=b=>createHash('sha256').update(b).digest('hex');
const near=(a,b,tol,msg)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<tol,msg+': '+a+' vs '+b);
fs.mkdirSync(dir,{recursive:true});
const report={scope:'only exact zero-tangent paper annotation and folded formula; no new Story, slider, live rhythm, file transport or old-cycle capture',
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

const prior=()=>JSON.parse(fs.readFileSync('native-zero-tangent-r1/report.json','utf8'));
function actualMarkers(name){
 return fs.readFileSync(name,'utf8').match(/<marker\b[\s\S]*?<\/marker>/g)??[];
}
function actualAffineInk(now,before){
 const a=now.ink,b=before.ink, pairs=[];
 for(const k of ['lines','polylines','polygons'])assert.equal(a[k].length,b[k].length,k+' same counts');
 for(let i=0;i<a.lines.length;i++){
  const q=a.lines[i],p=b.lines[i];assert.equal(q.head,p.head);assert.equal(q.dash,p.dash);
  pairs.push([p.p.slice(0,2),q.p.slice(0,2)],[p.p.slice(2,4),q.p.slice(2,4)]);
 }
 for(const k of ['polylines','polygons'])for(let j=0;j<a[k].length;j++){
  assert.equal(a[k][j].length,b[k][j].length);
  pairs.push(...b[k][j].map((old,i)=>[old,a[k][j][i]]));
 }
 const mean=(i,j)=>pairs.reduce((s,p)=>s+p[i][j],0)/pairs.length;
 const xo=mean(0,0),yo=mean(0,1),xn=mean(1,0),yn=mean(1,1);
 let vari=0,cov=0;
 for(const [p,q] of pairs){const x=p[0]-xo,y=p[1]-yo;vari+=x*x+y*y;cov+=x*(q[0]-xn)+y*(q[1]-yn);}
 const scale=cov/vari,dx=xn-scale*xo,dy=yn-scale*yo;
 const max=Math.max(...pairs.map(([a,b])=>Math.hypot(scale*a[0]+dx-b[0],scale*a[1]+dy-b[1])));
 assert.ok(max<.003&&scale>0,JSON.stringify({scale,max,dx,dy}));
 return {scale,max,dx,dy,pairedCoordinates:pairs.length,markerFlagsIdentical:true};
}
function rightLane(ink){
 const p=[...ink.lines.flatMap(l=>[l.p[0],l.p[2]]),...ink.polylines.flat().map(p=>p[0]),...ink.polygons.flat().map(p=>p[0])];
 const right=Math.max(...p),rows=ink.texts.filter(t=>t.font>=16);
 return {right,rows:rows.map((t,i)=>({label:t.label,leftFromInk:t.x-right,rightFromPage:ink.size[0]-t.x-t.w,
  y:t.y,bottom:t.y+t.h,gapPrev:i?t.y-(rows[i-1].y+rows[i-1].h):null}))};
}
function printedInkClearance(ink,labels){
 const seg=ink.lines.map(l=>[[l.p[0],l.p[1]],[l.p[2],l.p[3]]]);
 for(const q of ink.polylines)for(let j=1;j<q.length;j++)seg.push([q[j-1],q[j]]);
 for(const q of ink.polygons)for(let j=0;j<q.length;j++)seg.push([q[j],q[(j+1)%q.length]]);
 const d=(x,y,r)=>Math.hypot(Math.max(0,r.x-x,x-(r.x+r.w)),Math.max(0,r.y-y,y-(r.y+r.h)));
 return ink.texts.filter(q=>labels.some(l=>q.label.startsWith(l))).map(q=>{
   const g=seg.reduce((g,[a,b])=>{
     const n=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])*4));
     for(let i=0;i<=n;i++)g=Math.min(g,d(a[0]+(b[0]-a[0])*i/n,a[1]+(b[1]-a[1])*i/n,q));
     return g;
   },Infinity);
   const pairs=ink.texts.filter(o=>o!==q).map(o=>{
     const dx=Math.max(0,o.x-(q.x+q.w),q.x-(o.x+o.w));
     const dy=Math.max(0,o.y-(q.y+q.h),q.y-(o.y+o.h));
     return Math.hypot(dx,dy);
   });
   return {label:q.label,geometryMin:g,textMin:Math.min(...pairs)};
 });
}
async function formula(p,r,key,artifact,canvas='simulation-canvas',fullscreen=false){
 const view=await info(p,canvas);oracle(view.s);
 const row=await p.evaluate((fullscreen)=>{
   const host=fullscreen?document.querySelector('[data-testid=fullscreen-formula]'):document.querySelector('[data-formula-id="contact"]');
   const list=[...(host?.querySelectorAll('.pf-katex-row')??[])];
   const n=list.find(x=>[...x.querySelectorAll('annotation')].some(a=>a.textContent.includes('F_N=')&&a.textContent.includes('d=')));
   const a=n?.querySelector('annotation'),b=n?.getBoundingClientRect();
   return n&&a&&b?{ann:a.textContent,client:n.clientWidth,scroll:n.scrollWidth,rect:{x:b.x,y:b.y,w:b.width,h:b.height}}:null;
 },fullscreen);
 assert.ok(row,'actual substituted math row');
 r[key]={view,row,original:await cap(p,artifact)};save();
 assert.ok(row.ann.includes('F_N='+view.s.normalForceN.toFixed(3))&&row.ann.includes('a_1='+view.s.a1.toFixed(3))&&row.ann.includes('a_2='+view.s.a2.toFixed(3))&&row.ann.includes('\\mathrm{m/s^2}'),JSON.stringify(row));
 assert.equal(row.ann.split('\\\\').length,4);
 assert.ok(row.client>0&&row.scroll<=row.client,JSON.stringify(row));
 return view.s;
}

async function studioAfter(p,r,ctx){
 await select(p);
 const button=tid(p,'btn-toggle-formula-values');
 if(await button.getAttribute('aria-pressed')!=='true')await button.click();await settle(p);
 await formula(p,r,'coupled','31-after-1280-tangent-initial-formula.png');
 await drawer(p);r.printStart=await realSVG(p,ctx,'32-after-actual-tangent-stock-start-worksheet');save();
 const old=prior().phases[0];
 for(const k of ['lines','polylines','polygons','deg'])assert.deepEqual(r.printStart.ink[k],old.printStart.ink[k]);
 r.printStart.geometryExact=true;r.printStart.clear=printedInkClearance(r.printStart.ink,['m₁','m₂','F弹','F₂₁','F₁₂']).filter(q=>q.label!=='m₁g'&&q.label!=='m₂g');
 await tid(p,'btn-close-export-studio').click();
 const transport=tid(p,'topbar-transport'),step=transport.getByTestId('btn-step');
 for(let i=1;i<=60;i++){await step.press('Enter');await wait(p,{t:i/60});}
 await settle(p);const actual=await formula(p,r,'actualTurnAdjacent','33-after-1280-near-turn-real-positive-N.png');
 assert.ok(actual.t>turn&&actual.v1<0&&actual.gap===0&&actual.normalForceN>0&&actual.normalForceN<.003);
 await drawer(p);r.printTurn=await realSVG(p,ctx,'34-after-actual-near-turn-worksheet');save();
 r.printTurn.affine=actualAffineInk(r.printTurn,old.printNearTurn);
 r.printTurn.readingLane=rightLane(r.printTurn.ink);
 const markers=actualMarkers(f(r.printTurn.download.file)), oldMarkers=actualMarkers(path.resolve('native-zero-tangent-r1',old.printNearTurn.download.file));
 assert.ok(markers.length>0);
 assert.deepEqual(markers,oldMarkers);r.printTurn.preservedMarkerMarkup=markers.length;save();
 await tid(p,'btn-close-export-studio').click();assert.deepEqual(await read(p),actual);
 for(let i=61;i<=74;i++){await step.press('Enter');await wait(p,{t:i/60});}
 await settle(p);const later=await formula(p,r,'later','35-after-1280-still-together-return-formula.png');
 await p.setViewportSize({width:3840,height:2160});await settle(p);
 if(!(await tid(p,'btn-fullscreen-speech').isVisible()))await tid(p,'btn-tools-menu').click();
 await tid(p,'btn-fullscreen-speech').click();await settle(p);
 assert.deepEqual(await formula(p,r,'uHD','36-after-true-UHD-coupled-return-formula.png','simulation-canvas',true),later);
 const start=r.printStart.clear,lane=r.printTurn.readingLane;
 assert.equal(start.length,5);assert.ok(start.every(a=>a.geometryMin>3&&a.textMin>2),JSON.stringify(start));
 assert.equal(lane.rows.length,8);
 assert.ok(lane.rows.every(o=>o.leftFromInk>=13&&o.rightFromPage>=15&&o.y>=16&&o.bottom<=524&&(o.gapPrev===null||o.gapPrev>=8)),JSON.stringify(lane));
 assert.ok(lane.rows[3].label.includes('0.002096 N（此帧非零）')&&lane.rows[5].label.includes('0.993459 s：v=0、Fₙ=0，不脱离'));
}
async function fileFormula(p,r){
 assert.equal(sha(fs.readFileSync(raw)),'fd2c08436cc8e6d042b1e8469dbaae3715355590af945e0822a35bcc092f59b5');
 const begin=Date.now();
 execFileSync('node',['apps/singlefile-exporter/export.mjs','--preset-file',raw,'--out',html],{encoding:'utf8',stdio:'pipe',timeout:120000});
 const b=fs.readFileSync(html);r.file={name:path.basename(html),sha256:sha(b),bytes:b.length,buildMs:Date.now()-begin,inputSha256:sha(fs.readFileSync(raw))};save();
 await p.goto(pathToFileURL(html).href,{waitUntil:'load'});await wait(p,{t:0},'sf-canvas');await settle(p);
 await p.locator('[data-formula-id="contact"]').scrollIntoViewIfNeeded();await settle(p);
 await formula(p,r,'initial','37-after-true-file-origin-folded-formula.png','sf-canvas');
 assert.equal((await read(p,'sf-canvas')).t,0,'file proof is local static formula only');
}

try{
 assert.equal(git('rev-parse','HEAD:apps/web/src/components/SimulationStage.tsx'),staged);
 const exact=['simulations/mech-spring-separation/engine.ts','simulations/mech-spring-separation/plugin.ts','simulations/mech-spring-separation/presets.ts','simulations/mech-spring-separation/diagram.ts','apps/singlefile-exporter/src/SingleFileApp.tsx'];
 report.blobs=Object.fromEntries(exact.map(x=>[x,git('rev-parse','HEAD:'+x)]));
 assert.equal(git('diff','--name-only',base,'HEAD','--','apps','packages'),'');
 const allow=['zeroTangentStockLayout.test.ts','horizontalStockPrintFormula.test.ts','inclineStockPrint.test.ts','plugin.ts'].map(x=>'simulations/mech-spring-separation/'+x).sort();
 const changed=git('diff','--name-only',base,'HEAD','--','simulations/mech-spring-separation').split('\n')
  .filter(x=>!x.startsWith('simulations/mech-spring-separation/evidence/spring-zero-tangent/')).sort();
 assert.deepEqual(changed,allow);
 const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(x=>{
  const n=path.join(d,x.name);return x.isDirectory()?walk(n):[[path.relative(dist,n),sha(fs.readFileSync(n))]];
 });
 const rows=walk(dist);report.dist={files:rows.length,sha256:sha(JSON.stringify(rows)),indexSha256:sha(fs.readFileSync(path.join(dist,'index.html')))};

 const host=await startDistServer();server=host.server;origin=host.origin;
 browser=await launchBrowser();report.browser=browser.version();save();
 await phase('local-zero-tangent-math-and-real-SVG',{width:1280,height:720},studioAfter);
 await phase('file-origin-affected-formula-only',{width:1280,height:800},fileFormula,true);
}catch(e){report.failure=String(e.stack??e);report.holds.push('initialization');}
finally{
 report.status=report.holds.length?'SCOPED_RED_OR_PARTIAL':'WITNESSES_READY_NOT_VISUALLY_SIGNED';
 save();await browser?.close();if(server)await new Promise(r=>server.close(r));
 console.log(JSON.stringify(report.phases.map(q=>({name:q.name,status:q.status,error:q.error}))));
 if(report.holds.length)process.exitCode=1;
}
