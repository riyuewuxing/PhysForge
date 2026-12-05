import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const base='4a716e089860c2135a6d8e115dbb1d4e555f8bd4',model='exp-mechanics-error-lab',stock='af-over-compensated-a-intercept';
const dir=path.resolve('artifacts/v4-x01-over-compensated-r2'),f=n=>path.join(dir,n),dist=path.resolve('apps/web/dist');
const sha=b=>createHash('sha256').update(b).digest('hex'),git=(...q)=>execFileSync('git',q,{encoding:'utf8'}).trim();
const tid=(p,k)=>p.getByTestId(k);
const cap=async(p,n)=>{const b=await p.screenshot({path:f(n)});return {file:n,bytes:b.length,sha256:sha(b)};};
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const near=(x,y,e,l)=>assert.ok(Number.isFinite(x)&&Math.abs(x-y)<=e,l+': '+x+' vs '+y);
const report={source:git('rev-parse','HEAD'),base,run:process.env.GITHUB_RUN_ID,scope:'only changed exact X01 over-compensated render/worksheet and actual exported file; reuse unchanged native ruler/play/seeded data',prior:{t07:[46932343808,15633644317],matchingF08:[47079997898,15706476857]},rows:[],holds:[],stops:[]};
fs.mkdirSync(dir,{recursive:true});
const save=()=>fs.writeFileSync(f('report.json'),JSON.stringify(report,null,2)+'\n');
const G=9.8,M=.4,THETA=4,FRED=.05,T=.1,SIGMA=.15;
const bias=M*G*Math.sin(THETA*Math.PI/180)-FRED;
function physical(d,m=.04){
 assert.ok(d?.rawDots?.length===7&&d.curve?.length===6);
 assert.deepEqual([d.scenario,d.M,d.theta,d.f,d.noise],['over-compensated',M,THETA,FRED,SIGMA]);
 near(d.m,m,1e-10,'actual active hanger');
 const exact=(mass)=>(G*mass+bias)/(M+mass);
 near(d.analyticA,exact(0),1e-12,'theoretical unloaded a-axis intercept, not OLS');
 near(d.analyticF,-bias,1e-12,'algebraic F crossing lies outside domain F>=0');
 near(d.aTrue,exact(m),1e-12,'actual motion equation');
 assert.ok(d.aTrue>0);
 const err=d.rawDots.map((z,i)=>{const t=i*T;assert.equal(z.index,i);near(z.timeS,t,1e-12,'real deterministic sampling instant');return z.posCm*10-1e3*(.15*t+.5*exact(m)*t*t);});
 assert.ok(err.some(x=>Math.abs(x)>.01)&&err.every(x=>Math.abs(x)<5*SIGMA),'noise is actually present, bounded for this observed seed only');
 const intervals=d.rawDots.slice(1).map((z,i)=>(z.posCm-d.rawDots[i].posCm)*.01);
 assert.ok(intervals.every((x,i)=>x>0&&(!i||x>intervals[i-1])));
 const difference=(d.rawDots[6].posCm-2*d.rawDots[3].posCm+d.rawDots[0].posCm)*.01/(9*T*T);
 near(d.aDiff,difference,1e-12,'independent endpoint/middle reduction of six distances');
 const x=d.curve.map((v,i)=>{const m=(i+1)*.01;near(v.fAppN,m*G,1e-12,'one true sweep abscissa');near(v.aAnalytic,exact(m),1e-12,'each theory ordinate');assert.ok(Math.abs(v.aMeasured-v.aAnalytic)>1e-6);return v.fAppN;});
 const y=d.curve.map(v=>v.aMeasured);
 assert.ok(x.every(q=>q>=.098-1e-12)&&x.every(q=>q!==0),'no sampled point at y intercept');
 const sum=q=>q.reduce((a,b)=>a+b,0),n=x.length,xx=sum(x.map(q=>q*q)),xy=sum(x.map((q,i)=>q*y[i])),sx=sum(x),sy=sum(y);
 const k=(n*xy-sx*sy)/(n*xx-sx*sx),a=(sy-k*sx)/n;
 near(d.fitA,a,1e-12,'independent normal-equation OLS a intercept');
 near(d.fitF,-a/k,1e-12,'independent OLS mathematical F crossing, not this lesson positive intercept');
 near(d.rSquared,1-sum(y.map((v,i)=>(v-k*x[i]-a)**2))/sum(y.map(v=>(v-sy/n)**2)),1e-12,'independent R²');
 assert.ok(a>0&&Math.abs(a-exact(0))>.01);
 return {exactA:exact(m),analyticA:exact(0),fitA:a,OlsSlope:k,fitF:-a/k,measuredA:d.aDiff,vStart:.15,vEnd:.15+.6*exact(m),intervals,readingNoiseMm:err,forces:x,measured:y};
}
const dyn=s=>Object.fromEntries(Object.entries(s).filter(([k])=>!['screenBounds','layers','offset','zeroX','dots'].includes(k)));
const whole=s=>Object.fromEntries(Object.entries(s).filter(([k])=>k!=='screenBounds'));
let browser,server,origin;
function install(){
 window.__fmePaint=null;window.__touches=[];
 for(const k of ['click','pointerdown','pointerup','keydown','input'])document.addEventListener(k,e=>{
  const d=e.target.closest?.('[data-testid],[data-preset-id]');if(d&&window.__touches.length<180)window.__touches.push([k,d.dataset.testid??d.dataset.presetId,e.isTrusted,e.key??null,e.clientX??null,e.clientY??null]);
 },true);
 const proto=CanvasRenderingContext2D.prototype,paths=new WeakMap(),arcs=new WeakMap();
 function at(c,x,y){const t=c.getTransform(),b=c.canvas.getBoundingClientRect();return [(t.a*x+t.c*y+t.e)*b.width/c.canvas.width+b.left,(t.b*x+t.d*y+t.f)*b.height/c.canvas.height+b.top];}
 for(const k of ['fillRect','beginPath','moveTo','lineTo','fillText','stroke','strokeRect','arc','fill']){
  const old=proto[k];proto[k]=function(...a){
   const c=this.canvas;
   if(c?.dataset?.testid==='simulation-canvas'||c?.dataset?.testid==='sf-canvas'){
    if(k==='fillRect'&&this.fillStyle==='#e2e8f0'&&a[2]>30){
     const p0=at(this,a[0],a[1]),p1=at(this,a[0]+a[2],a[1]+a[3]);
     window.__fmePaint={paper:[...p0,...p1],labels:[],curves:[],points:[],overlay:[]};
    }
    const q=window.__fmePaint;
    if(q){
     if(k==='beginPath')paths.set(this,[]);
     if(k==='moveTo'||k==='lineTo')paths.get(this)?.push(at(this,a[0],a[1]));
     if(k==='stroke'){
      const line=paths.get(this),str=this.strokeStyle;
      if(line?.length>=2&&['#075985','#38bdf8','#6d28d9','#c4b5fd'].includes(str)){
       q.curves.push({s:str,d:this.getLineDash(),n:line.length,p:line.length===81?[line[0],line.at(-1)]:line});}
     }
     if(k==='arc')arcs.set(this,a);
     if(k==='fill'&&['#92400e','#fbbf24'].includes(this.fillStyle)){
      const p=arcs.get(this);if(p)q.points.push({center:at(this,p[0],p[1]),r:p[2]});}
     if(k==='strokeRect'&&['#be123c','#f43f5e'].includes(this.strokeStyle))q.overlay.push([at(this,a[0],a[1]),at(this,a[0]+a[2],a[1]+a[3])]);
     if(k==='fillText'){
      const v=String(a[0]),b=this.measureText(v),p=at(this,a[1],a[2]),s=at(this,0,0),t=at(this,1,1),sx=t[0]-s[0],sy=t[1]-s[1];
      q.labels.push({t:v,px:Number(this.font.match(/([\d.]+)px/)?.[1])*Math.abs(sy),
       rect:[p[0]-b.actualBoundingBoxLeft*sx,p[1]-b.actualBoundingBoxAscent*sy,p[0]+b.actualBoundingBoxRight*sx,p[1]+b.actualBoundingBoxDescent*sy]});
     }
    }
   }
   return old.apply(this,a);
  };
 }
}
function readNative(){
 const q=k=>document.querySelector('[data-testid="'+k+'"]'),c=q('simulation-canvas')??q('sf-canvas'),u=q('uplot-container'),sf=q('sf-uplot');
 const box=k=>{const z=q(k)?.getBoundingClientRect();return z?.width&&z?.height?[z.left,z.top,z.right,z.bottom]:null;};
 const p=q('fullscreen-formula')??q('right-control-panel')??q('sf-parameter-panel'),r=window.__fmePaint;
 return {s:JSON.parse(c?.dataset.mechanicsErrorRendered??'null'),paint:r, mode:q('app-shell')?.dataset.appMode??null,
  chart:u?.dataset.x01LastSample?JSON.parse(u.dataset.x01LastSample):null,
  sf:sf?{lastT:sf.dataset.lastSampleT??null,count:sf.dataset.sampleCount??null,clock:Number(q('sf-summary-clock')?.dataset.sampleTime??'NaN'),fileOrigin:location.protocol}:null,
  chartTitle:[...(u?.parentElement?.querySelectorAll('[title]')??[])].map(x=>x.title).filter(x=>x.includes('纸带')),
  b:Object.fromEntries(['simulation-canvas','sf-canvas','fullscreen-title','fullscreen-formula','fullscreen-controls','story-hud','sf-parameter-panel'].map(k=>[k,box(k)])),
  formula:[...(p?.querySelectorAll('.pf-katex-row')??[])].map(x=>({width:x.clientWidth,scroll:x.scrollWidth,tex:[...x.querySelectorAll('annotation')].map(q=>q.textContent)})),
  selected:[...document.querySelectorAll('[data-preset-id]')].filter(x=>x.style.borderColor==='var(--pf-accent)').map(x=>x.dataset.presetId),offline:!navigator.onLine};
}
const view=(p)=>p.evaluate(readNative);
async function wait(p,e={}){
 const target=await p.waitForFunction(o=>{const c=document.querySelector('[data-testid="simulation-canvas"]')??document.querySelector('[data-testid="sf-canvas"]');
  const v=JSON.parse(c?.dataset.mechanicsErrorRendered??'null');return v?.scenario==='over-compensated'&&(o.m===undefined||Math.abs(v.m-o.m)<1e-10)&&(o.t===undefined||Math.abs(v.t-o.t)<1e-8)&&(o.offset===undefined||Math.abs(v.offset-o.offset)<1e-6);
 },e,{timeout:24000});await target.dispose();
}
async function start(p){
 await p.goto(origin+'/PhysForge/?model='+model,{waitUntil:'domcontentloaded'});
 await p.waitForFunction(model=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===model,model);
 await tid(p,'preset-select').selectOption(stock);await wait(p,{m:.04,t:0,offset:0});await settle(p);
}
async function phase(label,width,height,fn,offline=false){
 const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',acceptDownloads:true,offline});
 const p=await ctx.newPage(),r={label,viewport:[width,height],errors:[],outside:[]};p.setDefaultTimeout(13500);report.rows.push(r);
 await p.addInitScript(install);p.on('pageerror',e=>r.errors.push(e.message));p.on('request',x=>{if(/^https?:/.test(x.url())&&(offline||!x.url().startsWith(origin+'/')))r.outside.push(x.url());});
 try{await fn(p,r,ctx);assert.deepEqual(r.errors,[]);assert.deepEqual(r.outside,[]);r.status='WITNESSED';}
 catch(e){r.status='FIRST_STOP';r.error=String(e.stack??e);report.stops.push(label);r.nativeStop=await cap(p,label+'-stop.png').catch(()=>null);}
 finally{r.events=await p.evaluate(()=>window.__touches??[]).catch(()=>[]);save();await ctx.close();}
}
const intersection=(a,b)=>a&&b?Math.max(0,Math.min(a[2],b[2])-Math.max(a[0],b[0]))*Math.max(0,Math.min(a[3],b[3])-Math.max(a[1],b[1])):0;
function visual(n){
 const p=n.paint,s=n.s;assert.ok(p?.labels?.length&&s?.screenBounds);
 const sheet=p.labels.filter(x=>/^x[0-6]=/.test(x.t));const colorPlot=p.curves;
 const symbol=p.points;
 assert.equal(sheet.length,7);assert.ok(colorPlot.some(x=>x.n===81));assert.ok(colorPlot.some(x=>x.n===2&&x.d.length===2));assert.ok(symbol.length>=6);
 const [a,b]=s.screenBounds,ca=n.b['simulation-canvas']??n.b['sf-canvas'],ppm=(b.x-a.x)/3.5;
 const xy=(x,y)=>[ca[0]+a.x+(x+1.75)*ppm,ca[1]+b.y-(y+1.10)*ppm];
 const theoretical=s.measured.map(x=>xy(x.x,x.y));
 const residual=Math.max(...theoretical.map(q=>Math.min(...symbol.map(z=>Math.hypot(q[0]-z.center[0],q[1]-z.center[1])))));
 near(residual,0,.035,'all six true native rendered simulation marks land at independent geometry');
 const overlapKeys=['fullscreen-title','fullscreen-formula','fullscreen-controls','story-hud','sf-parameter-panel'];
 const graph=[a.x+ca[0],a.y+ca[1],b.x+ca[0],b.y+ca[1]];
 const overlap=Object.fromEntries(overlapKeys.map(k=>[k,{apparatus:intersection(n.b[k],graph),text:p.labels.filter(x=>intersection(x.rect,n.b[k])>0).map(x=>x.t)}]));
 const overflow=p.labels.filter(x=>x.rect[0]<ca[0]||x.rect[1]<ca[1]||x.rect[2]>ca[2]||x.rect[3]>ca[3]).map(x=>x.t);
 return {nativeSheetPxMin:Math.min(...sheet.map(x=>x.px)),wholeLabelPxMin:Math.min(...p.labels.map(x=>x.px)),nativeSweepPointError:residual,graph,overlap,overflow,labelCount:p.labels.length,ppm,graphSized:[graph[2]-graph[0],graph[3]-graph[1]],captureCanvas:ca};
}
async function shot(p,n,m=.04){const x=await view(p);return {snapshot:x,physical:physical(x.s,m),visual:visual(x),original:await cap(p,n)};}
async function openFull(p){if(!await tid(p,'btn-fullscreen-speech').isVisible())await tid(p,'btn-tools-menu').click();await tid(p,'btn-fullscreen-speech').click();await tid(p,'fullscreen-title').waitFor({state:'visible'});await settle(p);}
async function drawer(p){if(await tid(p,'btn-export-studio').isVisible())await tid(p,'btn-export-studio').click();else {await tid(p,'btn-tools-menu').click();await tid(p,'btn-export-studio-menu').click();}}
async function download(p,id,file){const [d]=await Promise.all([p.waitForEvent('download'),tid(p,id).click()]);await d.saveAs(f(file));const b=fs.readFileSync(f(file));return {name:d.suggestedFilename(),file,bytes:b.length,sha256:sha(b)};}


const previous=path.resolve('native-x01-over-r1'),fo=path.join(previous,'report.json');
const old=()=>JSON.parse(fs.readFileSync(fo,'utf8'));
function gate(x){
 const n=x.snapshot,p=n.paint,s=n.s,v=x.visual;
 const labels=p.labels,reads=labels.filter(l=>/^x[0-6]=/.test(l.t));
 const summary=labels.find(l=>l.t.includes('理论 a₀=+')&&l.t.includes('OLS 外推 a=+'));
 const note=labels.find(l=>l.t.includes('50 Hz')&&l.t.includes('T=0.10 s'));
 const inkLabels=summary&&note?[summary,note,...reads]:reads;
 const o={
  summary:summary??null,note:note??null,readingPx:Math.min(...reads.map(q=>q.px)),
  paper:p.paper,commentsOnPaper:[summary,note].map(l=>l?intersection(l.rect,p.paper):null),
  summaryNoteOverlap:intersection(summary?.rect,note?.rect),
  minPaperClearance:summary&&note?Math.min(...[summary,note].map(l=>p.paper[1]-l.rect[3])):null,
  readingOverlaps:reads.flatMap((a,i)=>reads.slice(i+1).filter(b=>intersection(a.rect,b.rect)>0).map(b=>[a.t,b.t])),
  glyphHostOverlaps:Object.fromEntries(['fullscreen-title','fullscreen-formula','fullscreen-controls','story-hud','sf-parameter-panel'].map(k=>[k,inkLabels.filter(a=>intersection(a.rect,n.b[k])>0).map(a=>a.t)])),
  landmarkBoxOverlap:v.overlap,curvePixels:v.graphSized,pointsResidual:v.nativeSweepPointError,landmarkOverflow:v.overflow,
  actualYIntercepts:{theory:p.curves.find(q=>q.n===81)?.p[0],fit:p.curves.find(q=>q.n===2&&q.d.length===2)?.p[0]},
  formulaOverflow:n.formula.filter(q=>q.width>0&&q.scroll>q.width+2)
 };
 if(!summary||!note)o.hold='true intercept header or finite discrete tape note missing';
 else if(!summary.t.includes('F=0 未采点'))o.hold='theoretical m=0 is not a sweep sample';
 else if(o.readingPx<11.99||o.readingOverlaps.length)o.hold='actual 7 labels not readable at 12 CSS px or overlap';
 else if(o.commentsOnPaper.some(q=>q>0)||o.summaryNoteOverlap>0)o.hold='actual header glyphs collide with native paper or with each other';
 else if(Object.values(o.glyphHostOverlaps).some(q=>q.length)||Object.values(v.overlap).some(q=>q.apparatus>0))o.hold='shared DOM occlusion of actual apparatus or pinned teaching text';
 else if(o.landmarkOverflow.length)o.hold='actual model caption leaves canvas';
 else if(o.formulaOverflow.length)o.hold='true local formula overflow';
 const yy=o.actualYIntercepts;assert.ok(yy.theory&&yy.fit);
 const ppm=v.ppm;
 near(yy.theory[0],yy.fit[0],.035,'both at x=F=0');
 near(yy.theory[1]-yy.fit[1],(s.fitA-s.analyticA)*1.62/(s.graphRange.aMax-s.graphRange.aMin)*ppm,.035,'positive analytic/OLS y-intercept ordinates independently rendered');
 if(o.hold)report.holds.push({file:x.original?.file,message:o.hold});
 return o;
}
async function visualModes(p,r){
 await start(p);
 r.initial=await shot(p,'01-current-'+r.viewport[0]+'-workbench.png');r.initial.legibility=gate(r.initial);save();
 await openFull(p);
 r.full=await shot(p,'02-current-'+r.viewport[0]+'-direct.png');r.full.legibility=gate(r.full);save();
 assert.equal(r.full.snapshot.mode,'stage');assert.deepEqual(whole(r.initial.snapshot.s),whole(r.full.snapshot.s));
 const prior=old().rows.find(z=>z.label===(r.viewport[0]===1024?'actual-1024-unloaded-and-layers':'direct-UHD-native'));
 if(prior?.initial){
  const w=r.viewport[0]===1024?r.initial:r.full;
  assert.deepEqual(w.snapshot.s,prior.initial.snapshot.s,'same exact renderer telemetry/geometry for unaffected Ground and exact preset');
  assert.deepEqual(w.snapshot.paint.paper,prior.initial.snapshot.paint.paper);
  assert.deepEqual(w.snapshot.paint.curves,prior.initial.snapshot.paint.curves);
  assert.deepEqual(w.snapshot.paint.points,prior.initial.snapshot.paint.points);
  r.preservedNativeCoordinates=true;
 }
 await tid(p,'btn-exit-fullscreen-speech').click();await settle(p);
 assert.deepEqual(whole((await view(p)).s),whole(r.initial.snapshot.s));
}
async function svgParsed(q){
 return await q.evaluate(()=>{
  const v=document.querySelector('svg'),get=x=>{const r=x.getBBox();return [r.x,r.y,r.x+r.width,r.y+r.height];};
  const nodes=[...v.querySelectorAll('*')],note=nodes.find(x=>x.tagName==='text'&&x.textContent.includes('理论 a₀='));
  const attrs=x=>Array.from(x.attributes).map(a=>[a.name,a.value]).sort();
  const list=nodes.filter(x=>x!==note).map(x=>[x.tagName,attrs(x),x.childNodes.length===1&&x.firstChild.nodeType===3?x.textContent:null]);
  return {note:note?{text:note.textContent,rect:get(note)}:null,otherText:nodes.filter(x=>x!==note&&x.tagName==='text').map(x=>[x.textContent,get(x)]),
    root:attrs(v),list,circleCount:v.querySelectorAll('circle').length,polylineCount:v.querySelectorAll('polyline').length};
 });
}
async function print(p,r,ctx){
 await start(p);await drawer(p);await tid(p,'tab-export-svg').click();await tid(p,'svg-preview-box').locator('svg').first().waitFor({state:'visible'});
 r.actual=await download(p,'btn-download-svg','41-user-worksheet.svg');
 const n=await ctx.newPage(),o=await ctx.newPage(),prior=old().rows.find(x=>x.label==='actual-native-svg-and-user-fixture');
 try{
  assert.ok(prior?.svg?.dl?.file);
  await n.setViewportSize({width:760,height:460});await o.setViewportSize({width:760,height:460});
  await n.goto(pathToFileURL(f(r.actual.file)).href);await o.goto(pathToFileURL(path.join(previous,prior.svg.dl.file)).href);
  await settle(n);await settle(o);
  const a=await svgParsed(n),b=await svgParsed(o);r.captured=await cap(n,'42-native-user-worksheet.png');
  r.added=a.note;r.beforeProof=prior.svg;r.sameNodes=a.list.length===b.list.length;
  assert.ok(a.note&&b.note===null);assert.deepEqual(a.root,b.root);assert.deepEqual(a.list,b.list);
  assert.equal(a.circleCount,7);assert.equal(a.polylineCount,2);assert.ok(a.note.text.includes('F=0 未采点')&&a.note.text.includes('六圆点为模拟逐差'));
  const r0=a.note.rect;assert.ok(r0[0]>=6&&r0[1]>=6&&r0[2]<=754&&r0[3]<=454);
  assert.ok(a.otherText.every(x=>intersection(x[1],r0)===0));
  r.geometryIdentity='all non-note actual SVG element attributes and leaf text exact versus original';
 }finally{await n.close();await o.close();}
}
async function standalone(p,r,ctx){
 await ctx.route(/^https?:/i,q=>q.abort());
 await p.goto(pathToFileURL(f('x01-over-actual-user.html')).href,{waitUntil:'domcontentloaded'});
 await wait(p,{m:.04,t:0,offset:0});await settle(p);
 r.initial=await shot(p,'51-actual-file-'+r.viewport[0]+'.png');r.initial.legibility=gate(r.initial);save();
 assert.equal(r.initial.snapshot.offline,true);
 assert.equal(r.initial.snapshot.sf.fileOrigin,'file:');
 assert.deepEqual(r.initial.snapshot.selected,[],'real scene without presetId may not falsely highlight a different stock');
 const b=r.initial.snapshot.s,w=old().rows[0].initial.snapshot.s;
 assert.deepEqual(whole(b),whole(w));
 if(r.viewport[0]===1024)return;
 const param=tid(p,'sf-param-hangerMassKg');if(!await param.isVisible())await tid(p,'sf-toggle-parameters').click();
 await param.scrollIntoViewIfNeeded();
 r.range=await param.evaluate(x=>[x.type,x.min,x.max,x.step,x.valueAsNumber]);
 await param.press('ArrowLeft');await wait(p,{m:.03,t:0});await settle(p);
 r.changed=await view(p);physical(r.changed.s,.03);
 assert.deepEqual(r.changed.s.curve,b.curve);assert.notDeepEqual(r.changed.s.rawDots,b.rawDots);
 await param.press('ArrowRight');await wait(p,{m:.04,t:0});await settle(p);
 assert.deepEqual(whole((await view(p)).s),whole(b));
 await p.getByRole('button',{name:'单步',exact:true}).click();
 await wait(p,{m:.04,t:1/60});await settle(p);
 await p.waitForFunction(()=>Number(document.querySelector('[data-testid=sf-uplot]')?.dataset.lastSampleT)>0);
 r.step=await view(p);near(r.step.sf.clock,r.step.s.t,1e-10,'file summary clock');near(Number(r.step.sf.lastT),r.step.s.t,1e-10,'file plot true sample clock');
 assert.equal(Number(r.step.sf.count),2);assert.deepEqual(r.step.s.rawDots,b.rawDots);assert.deepEqual(r.step.s.curve,b.curve);
 r.afterStep=await cap(p,'52-file-exact-real-step.png');save();
 await p.getByRole('button',{name:'复位',exact:true}).click();await wait(p,{m:.04,t:0});await settle(p);
 r.reset=await view(p);assert.deepEqual(whole(r.reset.s),whole(b));
}
try{
 report.blobs=Object.fromEntries(['engine.ts','geometry.ts','plugin.ts','overCompensatedLesson.ts','overCompensatedLesson.test.ts','presets.ts'].map(n=>['simulations/'+model+'/'+n,git('rev-parse','HEAD:simulations/'+model+'/'+n)]));
 const permitted=['geometry.ts','overCompensatedLesson.test.ts','overCompensatedLesson.ts','plugin.ts'].map(k=>'simulations/'+model+'/'+k).sort();
 const changed=git('diff','--name-only',base,'HEAD','--','apps','packages','simulations').split('\n').filter(k=>k&&!k.includes('/evidence/')).sort();
 assert.deepEqual(changed,permitted);
 report.baseR1={source:old().source,run:old().run,dist:old().dist};
 const walk=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(x=>{const n=path.join(d,x.name);return x.isDirectory()?walk(n):[path.relative(dist,n)];});
 const a=walk(dist).sort().map(n=>[n,sha(fs.readFileSync(path.join(dist,n)))]);
 report.dist={files:a.length,manifest:sha(JSON.stringify(a)),index:sha(fs.readFileSync(path.join(dist,'index.html')))};
 const html=fs.readFileSync(f('x01-over-actual-user.html')),fixture=fs.readFileSync(path.join(previous,'actual-user-scene-x01-over.json'));
 const dsl=JSON.parse(fixture.toString());
 assert.deepEqual([dsl.modelId,dsl.params.scenario,dsl.params.trackTiltDeg,dsl.params.readingNoiseMm],[model,'over-compensated',4,.15]);
 report.file={bytes:html.length,sha256:sha(html),realUserScene:sha(fixture),presetId:dsl.presetId??null};
 const h=await startDistServer();server=h.server;origin=h.origin;browser=await launchBrowser();report.browser=browser.version();save();
 await phase('stock-normal-and-direct-1024',1024,576,visualModes);
 await phase('stock-normal-and-direct-UHD',3840,2160,visualModes);
 await phase('trusted-user-SVG',1280,720,print);
 await phase('genuine-offline-file-1024',1024,576,standalone,true);
 await phase('genuine-offline-file-1280',1280,800,standalone,true);
}catch(e){report.stops.push('init');report.error=String(e.stack??e);}
finally{
 report.status=report.stops.length?'ACTUAL_X01_OVER_DELTA_WITH_FIRST_STOP':report.holds.length?'ACTUAL_X01_OVER_REMAINING_VISUAL_HOLD':'ACTUAL_X01_OVER_MODEL_DELTA_NOT_STRICT';
 save();await browser?.close();if(server)await new Promise(r=>server.close(r));
 console.log(JSON.stringify({rows:report.rows.map(r=>[r.label,r.status,r.error??null]),holds:report.holds,stops:report.stops,error:report.error??null}));
 if(report.stops.length||report.holds.length)process.exitCode=1;
}
