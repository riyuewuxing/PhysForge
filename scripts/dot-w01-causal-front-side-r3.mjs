import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const base='8fc895c63c59537380f2cbe0ea21b0a20397cf39',model='wave-vibration-coupling',stock='causal-wavefront-startup';
const folder='simulations/'+model+'/',out=path.resolve('artifacts/w01-causal-front-side-r3'),dist=path.resolve('apps/web/dist');
const params={mode:'transverse',amplitude:.65,frequency:1,wavelength:2,direction:'right',causalFront:true,probeX:2.6};
const W=2*Math.PI,C=2;
fs.mkdirSync(out,{recursive:true});
const f=n=>path.join(out,n),sha=b=>createHash('sha256').update(b).digest('hex'),saveJson=(n,v)=>fs.writeFileSync(f(n),JSON.stringify(v,null,2)+'\n');
const git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim();
const report={base,head:git('rev-parse','HEAD'),stock,params,run:process.env.GITHUB_RUN_ID,phases:[],failure:[],boundary:'Ideal rightward transverse wave from stationary x=0. Only this stock preset and its trusted probe displacement; no other mode.'};
const save=()=>saveJson('report.json',report);
const tid=(p,id)=>p.getByTestId(id),can=(p,k='simulation-canvas')=>tid(p,k);
const state=(p,k)=>can(p,k).evaluate(e=>JSON.parse(e.dataset.waveRendered??'null'));
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const file=(b,n)=>({name:n,bytes:b.length,sha:sha(b)});
const shot=async(p,n)=>file(await p.screenshot({path:f(n)}),n);
const near=(a,b,e=1e-9)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=e,'actual '+a+' ≠ '+b);
const modelY=(x,t)=>x<0||x>2*t?0:.65*Math.sin(W*(t-x/C));
function independent(t,x){
 const tau=t-x/C;
 if(x<0||tau<0)return {y:0,vy:0,ay:0,slope:0};
 const y=.65*Math.sin(W*tau),vy=.65*W*Math.cos(W*tau);
 return {y,vy,ay:-W*W*y,slope:-vy/C};
}
function physics(s,x=params.probeX){
 for(const k of ['mode','amplitude','frequency','wavelength','direction','causalFront'])assert.equal(s[k],params[k]);
 near(s.probeX,x);near(s.waveSpeed,2);near(s.frontX,2*s.t);near(s.arrivalTime,x/C);assert.equal(s.probeSampleDefined,1);
 const a=independent(s.t,x);
 near(s.probeY,a.y);near(s.probeAy,a.ay,1e-7);
 if(Math.abs(s.t-x/C)>1e-10){near(s.probeVy,a.vy);near(s.spatialSlope,a.slope);}
 near(s.historyLast.x,s.t);near(s.historyLast.y,s.probeY);
 if(s.t<x/C-1e-10)assert.deepEqual([s.probeY,s.probeVy,s.probeAy,s.spatialSlope],[0,0,0,0]);
 return a;
}
async function waitState(p,c,k='simulation-canvas'){
 await p.waitForFunction(({c,k})=>{
  const s=JSON.parse(document.querySelector('[data-testid="'+k+'"]')?.dataset.waveRendered??'null');
  return s?.causalFront===true&&(c.t===undefined||Math.abs(s.t-c.t)<=1e-9)&&(c.min===undefined||s.t>=c.min)
    &&(c.x===undefined||Math.abs(s.probeX-c.x)<=1e-8);
 },{c,k});
}
let browser,server,origin;
async function phase(name,size,fn,offline=false){
 const r={name,viewport:size,errors:[],outside:[]};report.phases.push(r);save();
 const ctx=await browser.newContext({viewport:size,screen:size,deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',acceptDownloads:true,offline});
 const p=await ctx.newPage();p.setDefaultTimeout(13500);
 p.on('pageerror',e=>r.errors.push(e.message));
 p.on('request',q=>{const u=q.url();if(/^https?:/.test(u)&&(offline||!u.startsWith(origin+'/')))r.outside.push(u);});
 await p.addInitScript(()=>{
  window.__waveInput=[];
  for(const k of ['pointerdown','pointerup','pointermove','click','keydown','change','input'])document.addEventListener(k,e=>{
   if(k==='pointermove'&&!e.buttons)return;
   const n=e.target.closest?.('[data-testid],button,input,select,summary');
   if(n&&window.__waveInput.length<210)window.__waveInput.push({k,id:n.getAttribute('data-testid')??n.getAttribute('aria-label')??n.innerText,trust:e.isTrusted,xy:[e.clientX,e.clientY],key:e.key,value:n.value});
  },true);
  const P=CanvasRenderingContext2D.prototype,tag=c=>['simulation-canvas','sf-canvas'].includes(c?.dataset?.testid);
  const old={...Object.fromEntries(['clearRect','fillRect','beginPath','moveTo','lineTo','stroke','arc','fill','fillText'].map(k=>[k,P[k]]))};
  const wipe=()=>window.__pfWavePaint={wave:null,ghost:null,graph:null,lines:[],arcs:[],labels:[]};
  const pointMap=ctx=>{
   const q=ctx.getTransform(),r=ctx.canvas.getBoundingClientRect(),a=r.width/ctx.canvas.width,b=r.height/ctx.canvas.height;
   return ([x,y])=>({x:(q.a*x+q.c*y+q.e)*a,y:(q.b*x+q.d*y+q.f)*b});
  };
  P.clearRect=function(...a){if(tag(this.canvas))wipe();return old.clearRect.apply(this,a);};
  P.fillRect=function(x,y,w,h){if(tag(this.canvas)&&x===0&&y===0&&w>=this.canvas.clientWidth-1&&h>=this.canvas.clientHeight-1)wipe();return old.fillRect.apply(this,arguments);};
  P.beginPath=function(...a){if(tag(this.canvas)){this.__wavePts=[];this.__waveArc=null;}return old.beginPath.apply(this,a);};
  P.moveTo=function(x,y){if(this.__wavePts)this.__wavePts.push([x,y]);return old.moveTo.call(this,x,y);};
  P.lineTo=function(x,y){if(this.__wavePts)this.__wavePts.push([x,y]);return old.lineTo.call(this,x,y);};
  P.stroke=function(...a){
   const o=window.__pfWavePaint,pts=this.__wavePts;
   if(o&&tag(this.canvas)&&pts?.length>=2){
    const ink=this.strokeStyle,map=pointMap(this),dash=this.getLineDash();
    if(['#67e8f9','#0369a1'].includes(ink)&&pts.length>=400)o.wave=pts.map(map);
    else if(['#fbbf24','#a16207'].includes(ink)&&pts.length>=320)o.ghost=pts.map(map);
    else if(['#f472b6','#be185d'].includes(ink)&&!dash.length&&(!o.graph||pts.length>o.graph.length))o.graph=pts.map(map);
    else if(pts.length===2&&o.lines.length<290)o.lines.push({ink,dash,p:pts.map(map)});
   }
   return old.stroke.apply(this,a);
  };
  P.arc=function(x,y,r,...a){if(tag(this.canvas))this.__waveArc=[x,y,r];return old.arc.call(this,x,y,r,...a);};
  P.fill=function(...a){
   const o=window.__pfWavePaint,x=this.__waveArc;
   if(o&&tag(this.canvas)&&x&&o.arcs.length<170)o.arcs.push({p:pointMap(this)(x),r:x[2],ink:this.fillStyle});
   return old.fill.apply(this,a);
  };
  P.fillText=function(t,x,y,...a){
   const o=window.__pfWavePaint;
   if(o&&tag(this.canvas)&&o.labels.length<180){
    const p=pointMap(this)([x,y]),m=this.measureText(t);
    o.labels.push({text:String(t),font:this.font,ink:this.fillStyle,box:{left:p.x-m.actualBoundingBoxLeft,right:p.x+m.actualBoundingBoxRight,top:p.y-m.actualBoundingBoxAscent,bottom:p.y+m.actualBoundingBoxDescent}});
   }
   return old.fillText.call(this,t,x,y,...a);
  };
 });
 try{await fn(p,r,ctx);assert.deepEqual(r.errors,[]);assert.deepEqual(r.outside,[]);r.actionStatus='ACTUAL_RAW_RECORDED_NOT_VISUAL_SIGNOFF';}
 catch(e){r.actionStatus='PARTIAL_OR_REAL_HOLD';r.error=String(e.stack??e);report.failure.push({name,error:r.error});r.partial=await shot(p,name+'-first-fail.png').catch(()=>null);}
 finally{r.input=await p.evaluate(()=>window.__waveInput).catch(()=>[]);save();await ctx.close();}
}
async function stockPage(p){
 await p.goto(origin+'/PhysForge/?model='+model,{waitUntil:'domcontentloaded'});
 await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
 await tid(p,'preset-select').selectOption(stock);await waitState(p,{t:0,x:2.6});await settle(p);physics(await state(p));
}
const paintData=(p,k='simulation-canvas')=>can(p,k).evaluate(el=>{
 const q=n=>document.querySelector('[data-testid="'+n+'"]');
 const rr=e=>{const a=e?.getBoundingClientRect();return a?.width&&a?.height?{left:a.left,top:a.top,right:a.right,bottom:a.bottom,width:a.width,height:a.height}:null;};
 const dom=q('wave-readouts')??q('sf-wave-readouts'),prefix=k=>q('wave-'+k)??q('sf-wave-'+k), u=q('uplot-container');
 const val=k=>parseFloat(prefix(k)?.textContent??'');
 const read=id=>Array.from(document.querySelectorAll('[data-testid=formula-card] [data-formula-id="'+id+'"] annotation[encoding="application/x-tex"]')).map(a=>a.textContent);
 return {s:JSON.parse(el.dataset.waveRendered??'null'),paint:window.__pfWavePaint,fit:JSON.parse(el.dataset.waveView??'null'),rect:rr(el),view:[innerWidth,innerHeight,devicePixelRatio],
  boxes:Object.fromEntries(['fullscreen-title','fullscreen-formula','fullscreen-controls','story-hud','right-control-panel','floating-scope-dock'].map(n=>[n,rr(q(n))])),
  dom:{t:+dom?.dataset.sampleTime,y:val('probeY'),vy:val('probeVy'),ay:val('probeAy'),arrival:val('arrivalTime')},formula:{slope:read('slope-velocity'),arrival:read('causal-front')},
  chart:{t:+u?.dataset.lastSampleT,n:+u?.dataset.sampleCount,a:u?.dataset.plotChannelA,b:u?.dataset.plotChannelB,draws:!!u?.querySelector('.uplot canvas')}};
});
function physicalPaint(o,withGraph=true,x=params.probeX){
 const s=o.s,a=physics(s,x), wave=o.paint?.wave,ghost=o.paint?.ghost,graph=o.paint?.graph;
 assert.ok(wave?.length>=401,'actual continuous blue spatial path present');
 const ppm=(wave.at(-1).x-wave[0].x)/8,px=(w)=>wave[0].x+(w+4)*ppm,yzero=wave[0].y;
 const toScreen=(x,y)=>({x:px(x),y:yzero-y*ppm});
 assert.ok(ppm>0);const world=p=>({x:(p.x-px(0))/ppm,y:(yzero-p.y)/ppm});
 const nearest=(seq,w)=>seq.reduce((l,r)=>Math.abs(r.x-px(w))<Math.abs(l.x-px(w))?r:l);
 const S=world(nearest(wave,0)),P=world(nearest(wave,x));
 near(S.x,0);near(P.x,x);near(S.y,modelY(0,s.t));near(P.y,a.y);
 const far=world(wave.at(-1));if(s.frontX<4)near(far.y,0);
 const actualProbe=o.paint.arcs.find(b=>b.ink==='#f472b6'&&Math.abs(b.p.x-px(x))<1e-6&&Math.abs(b.p.y-toScreen(x,a.y).y)<1e-6);
 assert.ok(actualProbe,'observed solid pink probe at independently predicted physical position');
 const line=(v)=>o.paint.lines.find(l=>l.ink==='#fbbf24'&&l.dash.length>0&&l.p.every(p=>Math.abs(p.x-v)<1e-6));
 const front=s.frontX<=4?line(px(s.frontX)):null;
 if(s.frontX<=4)assert.ok(front,'actual moving front stroke follows the physical clock');
 const g=ghost&&world(nearest(ghost,x));
 if(g){near(g.x,x);near(g.y,modelY(x,s.t+.08));}
 const graphRect={left:toScreen(-3.7,0).x,right:toScreen(3.7,0).x,top:toScreen(0,-.65-.68).y,bottom:toScreen(0,-.65-1.78).y};
 const gt=Math.max(4,s.t),t0=gt-4,mid=(-.65-1.78-.65-.68)/2;
 const graphX=t=>toScreen(-3.7+7.4*(t-t0)/4,0).x;
 if(withGraph&&s.t>0){
  assert.ok(graph?.length>=2,'real fixed-probe Canvas time curve, not an invented prehistory');
  const last=graph.at(-1);near(last.x,graphX(s.t),1e-6);
  near(last.y,toScreen(0, mid+s.probeY/.65*1.1*.42).y,1e-6);
  if(s.t<1.3-1e-10)assert.ok(graph.every(g=>Math.abs(g.y-toScreen(0,mid).y)<1e-7),'actual time samples are flat before arrival');
 }
 return {t:s.t,source:S,probe:P,actualProbe,front:front?.p,graphRect,
  historyEnd:graph?.at(-1),ghost:g,safe:{rect:o.rect,boxes:o.boxes},waveEdge:[wave[0],wave.at(-1)],
  labels:o.paint.labels.filter(l=>/^(空间波形|探针|固定质点|波前|传播)/.test(l.text)),worldProjection:{ppm,xZero:px(0),yZero:yzero}};
}
function bodyHit([a,b],r){
 let lo=0,hi=1;const x=b.x-a.x,y=b.y-a.y;
 for(const [u,v,m,n] of [[a.x,x,r.left,r.right],[a.y,y,r.top,r.bottom]]){
  if(Math.abs(v)<1e-10){if(u<m||u>n)return false;continue;}
  const c=(m-u)/v,d=(n-u)/v;lo=Math.max(lo,Math.min(c,d));hi=Math.min(hi,Math.max(c,d));if(lo>hi)return false;
 }return true;
}
function over(x,s){
 const {rect,boxes}=x.safe,z={};
 for(const key of ['fullscreen-title','fullscreen-formula','story-hud','fullscreen-controls']){
  const r=boxes[key];if(!r)continue;const a=[];
  const abs=p=>({x:p.x+rect.left,y:p.y+rect.top});
  for(let i=1;i<s.paint.wave.length;i++)if(bodyHit([abs(s.paint.wave[i-1]),abs(s.paint.wave[i])],r))a.push('wave-segment:'+i);
  for(const p of x.labels){
   const b={left:p.box.left+rect.left,right:p.box.right+rect.left,top:p.box.top+rect.top,bottom:p.box.bottom+rect.top};
   const area=Math.max(0,Math.min(b.right,r.right)-Math.max(b.left,r.left))*Math.max(0,Math.min(b.bottom,r.bottom)-Math.max(b.top,r.top));
   if(area>0)a.push({label:p.text,area,b});
  }
  if(a.length)z[key]={hits:a.length,items:a.filter(v=>typeof v==='object'),firstWaveSeg:a.find(v=>typeof v==='string')};
 }
 return z;
}
async function snap(p,r,n,k='simulation-canvas',graph=true,x=params.probeX){
 const q=await paintData(p,k),g=physicalPaint(q,graph,x);
 const a={file:await shot(p,n+'.png'),s:q.s,shape:g,overlap:over(g,q),dom:q.dom,chart:q.chart,
   css:q.view,fit:q.fit,spaceStroke:q.paint.wave.length,graphStroke:q.paint.graph?.length??0};
 r.frames??=[];r.frames.push(a);save();return a;
}

const original='prior-w01/report.json',originalInput='prior-w01/01-actual-stock-startup-scene.json';
const fixture=JSON.parse(fs.readFileSync(original,'utf8'));
function compare(before,frame){
 const a=before.shape,b=frame.shape;
 assert.deepEqual(frame.s,before.s,'no physical difference at the verified initial render');
 assert.deepEqual(a.worldProjection,b.worldProjection,'no camera substitution');
 assert.deepEqual(a.actualProbe,b.actualProbe,'no probe shift');
 assert.deepEqual(a.front,b.front,'no front stroke shift');
 assert.deepEqual(a.waveEdge,b.waveEdge,'no wave endpoint shift');
}
function labels(g){
 const r=g.shape.safe.rect, rows=g.shape.labels.map(q=>({text:q.text,box:{
  left:q.box.left+r.left,right:q.box.right+r.left,top:q.box.top+r.top,bottom:q.box.bottom+r.top
 }}));
 const f=rows.find(q=>q.text==='波前'),p=rows.find(q=>q.text.startsWith('探针 P('));
 assert.ok(f&&p,'actual anchored probe and front text must stay present');
 const gap=(a,b)=>Math.hypot(Math.max(0,a.left-b.right,b.left-a.right),Math.max(0,a.top-b.bottom,b.top-a.bottom));
 const overlap=(a,b)=>Math.max(0,Math.min(a.right,b.right)-Math.max(a.left,b.left))*Math.max(0,Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top));
 return {front:f,probe:p,gap:gap(f.box,p.box),overlap:overlap(f.box,p.box),
  neighbors:rows.filter(q=>q!==f).map(q=>({name:q.text,overlap:overlap(f.box,q.box),gap:gap(f.box,q.box)}))};
}
function strokeClear(q,pair){
 const r=q.shape.safe.rect;
 const x=q.shape.front[0].x+r.left,top=Math.min(...q.shape.front.map(a=>a.y+r.top));
 const b=pair.front.box;
 return {lineX:x,strokeTop:top,bound:b,edgeGap:x-b.right,headGap:top-b.bottom};
}
const inkPass=a=>assert.ok(a.edgeGap>=7&&a.edgeGap<=18&&a.headGap>=3,'tag must remain both beside and above its actual front line');
async function direct(p,r){
 await stockPage(p);
 if(!(await tid(p,'btn-fullscreen-speech').isVisible()))await tid(p,'btn-tools-menu').click();
 await tid(p,'btn-fullscreen-speech').click();await settle(p);
 const a=await snap(p,r,'01-actual-direct-1024-front-tag-left');
 r.pair={before:labels(fixture.phases[1].frames[0]),after:labels(a)};save();
 compare(fixture.phases[1].frames[0],a);
 assert.ok(r.pair.before.overlap>0&&r.pair.after.overlap===0&&r.pair.after.gap>=3);
 assert.ok(r.pair.after.neighbors.every(x=>x.overlap===0));
 r.stroke=strokeClear(a,r.pair.after);save();inkPass(r.stroke);
}
async function standaloneOldInput(p,r){
 assert.equal(sha(fs.readFileSync(originalInput)),'4d090e27c9da31cc767dba0022aae28f5f29c7a9d653f3a83d14c95012f5edf4');
 const n='w01-causal-front-side-stock.html';execFileSync('node',['apps/singlefile-exporter/export.mjs','--preset-file',originalInput,'--out',f(n)],{encoding:'utf8',stdio:'pipe',timeout:120000});
 r.html=file(fs.readFileSync(f(n)),n);await p.goto(pathToFileURL(f(n)).href,{waitUntil:'load'});
 await waitState(p,{t:0,x:2.6},'sf-canvas');await settle(p);
 const q=await snap(p,r,'02-actual-offline-front-tag-left','sf-canvas');
 r.pair={before:labels(fixture.phases[3].frames[0]),after:labels(q)};save();
 compare(fixture.phases[3].frames[0],q);
 assert.ok(r.pair.before.overlap>0&&r.pair.after.overlap===0&&r.pair.after.gap>=3);
 assert.ok(r.pair.after.neighbors.every(x=>x.overlap===0));
 r.stroke=strokeClear(q,r.pair.after);save();inkPass(r.stroke);
}
async function ordinaryNegative(p,r){
 await stockPage(p);
 const q=await snap(p,r,'04-native-ordinary-1280-no-regression');
 compare(fixture.phases[0].frames[0],q);r.current=labels(q);r.prior=labels(fixture.phases[0].frames[0]);save();
 assert.ok(r.prior.overlap===0&&r.current.overlap===0);
}
try{
 assert.equal(git('diff','--name-only',base,'HEAD','--','apps','packages',folder+'engine.ts',folder+'plugin.ts'),'','Model rendering only, physical engine and shared hosts untouched');
 const old=git('show',base+':'+folder+'diagram.ts'),now=git('show','HEAD:'+folder+'diagram.ts');
 const section=s=>s.slice(s.indexOf('type Point='),s.indexOf(s.includes('function isStockCausalStartup')?'function isStockCausalStartup':'export function renderWaveDiagram'));
 assert.equal(section(old),section(now),'same scene geometry, same DiagramIR/print, signed slope helpers exact');
 assert.equal(fixture.head,'2831da36992c97d95776bedc4efe55d063adb307');
 const manifest=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(x=>{
  const n=path.join(d,x.name);return x.isDirectory()?manifest(n):[[path.relative(dist,n),sha(fs.readFileSync(n))]];});
 const o=manifest(dist);report.dist={files:o.length,sha:sha(JSON.stringify(o)),index:sha(fs.readFileSync(path.join(dist,'index.html')))};
 report.stage=git('rev-parse','HEAD:apps/web/src/components/SimulationStage.tsx');report.diagram=git('rev-parse','HEAD:'+folder+'diagram.ts');
 const b=await startDistServer();server=b.server;origin=b.origin;browser=await launchBrowser();report.browser=browser.version();
 await phase('real-1024-direct-exact-front-side',{width:1024,height:576},direct);
 await phase('actual-file-origin-new-caption-existing-exact-input',{width:1280,height:800},standaloneOldInput,true);
}catch(e){report.failure.push({name:'setup',error:String(e.stack??e)});}
finally{report.status=report.failure.length?'PARTIAL_OR_RED':'ACTUAL_NATIVE_CURVE_SCOPED_AWAITS_VISUAL';save();await browser?.close();if(server)await new Promise(r=>server.close(r));
 console.log(JSON.stringify(report.phases.map(p=>[p.name,p.actionStatus,p.error])));if(report.failure.length)process.exitCode=1;}
