import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const base='2e96fd19b93e132e29917cfe2e1f111ab02bc58b',model='exp-mechanics-error-lab',stock='af-heavy-hanger-bend';
const dir=path.resolve('artifacts/v4-x01-heavy-hanger-bend-r2'),f=n=>path.join(dir,n),dist=path.resolve('apps/web/dist');
const sha=b=>createHash('sha256').update(b).digest('hex'),git=(...q)=>execFileSync('git',q,{encoding:'utf8'}).trim();
const tid=(p,k)=>p.getByTestId(k);
const cap=async(p,n)=>{const b=await p.screenshot({path:f(n)});return {file:n,bytes:b.length,sha256:sha(b)};};
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const near=(x,y,e,l)=>assert.ok(Number.isFinite(x)&&Math.abs(x-y)<=e,l+': '+x+' vs '+y);
const report={source:git('rev-parse','HEAD'),base,run:process.env.GITHUB_RUN_ID,scope:'Exact heavy-hanger printable curve, native Ground/direct dwell and real file qualification; reuse actual mass/ruler/Story evidence',prior:{t07:[46932343808,15632474573],matchingF08:[47079997898,15706476857]},rows:[],holds:[],stops:[]};
fs.mkdirSync(dir,{recursive:true});
const save=()=>fs.writeFileSync(f('report.json'),JSON.stringify(report,null,2)+'\n');
const G=9.8,M=.4,T=.1,XM=[.02,.05,.10,.20,.35,.50];
function physical(d,m=.2){
 assert.ok(d?.rawDots?.length===7&&d.curve?.length===6);
 assert.deepEqual([d.scenario,d.M,d.theta,d.f,d.noise],['heavy-hanger-bend',M,0,0,0]);
 near(d.m,m,1e-10,'actual active hanger');
 const force=G*m,a=force/(M+m), tension=M*a;
 near(d.analyticA,0,1e-12,'exact model goes through origin');
 near(d.analyticF,0,1e-12,'exact model goes through origin');
 near(d.aTrue,a,1e-12,'independent combined-mass acceleration');
 near(force-m*a,tension,1e-12,'force-source distinction: hanger weight is not tension');
 if(m)assert.ok(tension<force&&a<force/M);
 const residuals=d.rawDots.map((z,i)=>{const t=i*T;assert.equal(z.index,i);near(z.timeS,t,1e-12,'actual every-fifth simulated tick');return Math.abs(z.posCm*.01-(.15*t+.5*a*t*t));});
 assert.ok(Math.max(...residuals)<1e-12);
 const intervals=d.rawDots.slice(1).map((z,i)=>(z.posCm-d.rawDots[i].posCm)*.01);
 assert.ok(intervals.every((x,i)=>x>0&&(!i||(!m?Math.abs(x-intervals[i-1])<1e-12:x>intervals[i-1]))));
 near(d.aDiff,(d.rawDots[6].posCm-2*d.rawDots[3].posCm+d.rawDots[0].posCm)*.01/(9*T*T),1e-12,'independent six-interval difference');
 near(a,d.aDiff,1e-12,'zero noise actual tape and theory agree');
 const F=d.curve.map((v,i)=>{const w=XM[i];near(v.fAppN,G*w,1e-12,'real sweep force');near(v.aAnalytic,G*w/(M+w),1e-12,'independent finite-mass curve');near(v.aMeasured,v.aAnalytic,1e-12,'real zero-noise sampled result');return v.fAppN;});
 const y=d.curve.map(x=>x.aMeasured),slopes=F.slice(1).map((x,i)=>(y[i+1]-y[i])/(x-F[i]));
 assert.ok(F[0]>0&&slopes.every((k,i)=>k>0&&k<1/M&&(!i||k<slopes[i-1])));
 const sum=q=>q.reduce((a,b)=>a+b,0),n=F.length,xx=sum(F.map(q=>q*q)),xy=sum(F.map((q,i)=>q*y[i])),sx=sum(F),sy=sum(y);
 const fitSlope=(n*xy-sx*sy)/(n*xx-sx*sx),aOLS=(sy-fitSlope*sx)/n;
 near(d.fitA,aOLS,1e-12,'OLS offset is from curved finite sweep, not friction');
 near(d.fitF,-aOLS/fitSlope,1e-12,'OLS extrapolative force-axis crossing (not an observed force)');
 near(d.rSquared,1-sum(y.map((v,i)=>(v-fitSlope*F[i]-aOLS)**2))/sum(y.map(v=>(v-sy/n)**2)),1e-12,'independent R²');
 assert.ok(aOLS>.2&&fitSlope<1/M);
 return {activeMassKg:m,forceHangerWeightN:force,ropeTensionN:tension,a,aApproxForSmallMass:force/M,exactTangentAtZero:1/M,fitSlope,aOLS,fitF:-aOLS/fitSlope,intervals,F,y,slopes,tapeMaxResidualM:Math.max(...residuals)};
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
       q.curves.push({s:str,d:this.getLineDash(),n:line.length,p:line.length===81?[0,20,40,60,80].map(i=>line[i]):line});}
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
  const v=JSON.parse(c?.dataset.mechanicsErrorRendered??'null');return v?.scenario==='heavy-hanger-bend'&&(o.m===undefined||Math.abs(v.m-o.m)<1e-10)&&(o.t===undefined||Math.abs(v.t-o.t)<1e-8)&&(o.offset===undefined||Math.abs(v.offset-o.offset)<1e-6);
 },e,{timeout:24000});await target.dispose();
}
async function start(p){
 await p.goto(origin+'/PhysForge/?model='+model,{waitUntil:'domcontentloaded'});
 await p.waitForFunction(model=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===model,model);
 await tid(p,'preset-select').selectOption(stock);await wait(p,{m:.2,t:0,offset:0});await settle(p);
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
async function shot(p,n,m=.2){const x=await view(p);return {snapshot:x,physical:physical(x.s,m),visual:visual(x),original:await cap(p,n)};}
async function openFull(p){if(!await tid(p,'btn-fullscreen-speech').isVisible())await tid(p,'btn-tools-menu').click();await tid(p,'btn-fullscreen-speech').click();await tid(p,'fullscreen-title').waitFor({state:'visible'});await settle(p);}
async function drawer(p){if(await tid(p,'btn-export-studio').isVisible())await tid(p,'btn-export-studio').click();else {await tid(p,'btn-tools-menu').click();await tid(p,'btn-export-studio-menu').click();}}
async function download(p,id,file){const [d]=await Promise.all([p.waitForEvent('download'),tid(p,id).click()]);await d.saveAs(f(file));const b=fs.readFileSync(f(file));return {name:d.suggestedFilename(),file,bytes:b.length,sha256:sha(b)};}


const baselineDir=path.resolve('native-x01-heavy-r1'),before=()=>JSON.parse(fs.readFileSync(path.join(baselineDir,'report.json'),'utf8'));
function nativePhysics(x){
 const n=x.snapshot,s=n.s,v=x.visual,g=s.graphRange;
 const x0=v.graph[0],y0=v.graph[3],xScale=(v.graph[2]-v.graph[0])/g.fMax,yScale=1.62*v.ppm/(g.aMax-g.aMin);
 near(g.aMin,0,1e-12,'physical a=0 origin');
 const xy=(f,a)=>[x0+f*xScale,y0-(a-g.aMin)*yScale];
 const curves=n.paint.curves;
 const painted=curves.find(x=>x.n===81),fit=curves.find(x=>x.n===2&&x.d.length===2&&Math.abs(x.p[1][1]-x.p[0][1])>1);
 assert.ok(painted?.p.length===5&&fit?.p.length===2);
 let max=0;
 const term=(f)=>f/(M+f/G);
 for(let i=0;i<painted.p.length;i++){
  const f=g.fMax*i/4,p=xy(f,term(f));
  max=Math.max(max,Math.hypot(p[0]-painted.p[i][0],p[1]-painted.p[i][1]));
 }
 const reference=xy(s.curve.at(-1).fAppN,x.physical.aOLS+x.physical.fitSlope*s.curve.at(-1).fAppN);
 const start=xy(0,x.physical.aOLS);
 near(Math.hypot(fit.p[0][0]-start[0],fit.p[0][1]-start[1]),0,.04,'actual dashed fitted offset');
 near(Math.hypot(fit.p[1][0]-reference[0],fit.p[1][1]-reference[1]),0,.04,'actual dashed fitted slope');
 near(max,0,.04,'five real draw commands follow the independent nonlinear curve');
 const sag=(painted.p[0][1]+painted.p.at(-1)[1])/2-painted.p[2][1];
 assert.ok(sag>12,'visible true mid-curve separation from its endpoint chord, not a decorative parabola');
 const plot=n.paint.points.filter(p=>p.center[1]>=y0-1.62*v.ppm&&p.center[1]<=y0&&
  p.center[0]>=v.graph[0]&&p.center[0]<=v.graph[2]);
 assert.equal(plot.length,6);
 for(let i=0;i<6;i++){
  const f=s.curve[i].fAppN,t=xy(f,term(f));near(Math.hypot(t[0]-plot[i].center[0],t[1]-plot[i].center[1]),0,.04,'one true sampled circle');
 }
 return {painted,fit,plot,midpointRiseAboveChord:sag,maxAbsoluteNativeResidualCssPx:max};
}
function legibility(x,phase){
 const n=x.snapshot,p=n.paint,v=x.visual,labels=p.labels,rs=labels.filter(l=>/^x[0-6]=/.test(l.t));
 const head=labels.find(l=>l.t.includes('F/(M+F/g)')&&l.t.includes('六点 OLS k=1.047')&&l.t.includes('1/M=2.50'));
 const note=labels.find(l=>l.t.includes('50 Hz')&&l.t.includes('T=0.10 s')&&l.t.includes('a 真/逐差='));
 const axis=labels.find(l=>l.t==='F=mg / N');
 const caption=head&&note?[head,note,...rs,axis].filter(Boolean):rs;
 const lit={head:head??null,note:note??null,paper:p.paper,minReading:Math.min(...rs.map(x=>x.px)),forceAxis:axis??null,
  inkToForceAxis:axis?v.graph[3]-axis.rect[3]:null,
  readCollisions:rs.flatMap((a,i)=>rs.slice(i+1).filter(b=>intersection(a.rect,b.rect)>0).map(b=>[a.t,b.t])),
  domHostOverlaps:Object.values(v.overlap).flatMap(z=>[...z.text,...(z.apparatus>0?['physical apparatus']:[])]),
  nativeOverflow:v.overflow, formulaOverflow:n.formula.filter(x=>x.width>0&&x.scroll>x.width+2)
 };
 function h(condition,message){if(!condition)report.holds.push({phase,original:x.original.file,message});}
 h(head&&note&&axis,'physics/tape/axis labels missing from actual paint');
 if(head&&note){
  lit.headTop=head.rect[1];lit.summaryRoom=Math.min(p.paper[1]-head.rect[3],p.paper[1]-note.rect[3]);
  h(intersection(head.rect,note.rect)===0&&lit.summaryRoom>=1,'actual header overlaps paper or its note');
 }
 h(rs.length===7&&lit.minReading>=11.99&&lit.readCollisions.length===0,'true seven readable 12px labels');
 h(lit.inkToForceAxis>=3.98&&labels.filter(l=>/^\d+$/.test(l.t)).every(l=>intersection(axis?.rect,l.rect)===0),'actual force-axis caption shares the numeric tick region');
 h(caption.every(l=>['fullscreen-title','fullscreen-formula','fullscreen-controls','story-hud','sf-parameter-panel'].every(k=>intersection(l.rect,n.b[k])===0)),'marked critical ink hits host overlay');
 h(!lit.domHostOverlaps.length&&!lit.nativeOverflow.length&&!lit.formulaOverflow.length,'real body/other caption/visible formula does not fit');
 if(phase==='file1024'){
  const ruler=p.labels.filter(l=>/^-?\d+$/.test(l.t)&&l.rect[1]<p.paper[1]);
  const gaps=ruler.slice(1).map((b,i)=>b.rect[0]-ruler[i].rect[2]);
  lit.shortRuler={ruler,gaps};
  h(ruler.length>=3&&gaps.every(g=>g>=6)&&ruler.every(l=>p.paper[1]-l.rect[3]>=1.98&&intersection(l.rect,note?.rect)===0),'real short ruler unit/quantitative slots are illegible');
 }
 return lit;
}
async function views(p,r){
 await start(p);r.normal=await shot(p,'01-native-'+r.viewport[0]+'-workbench.png');r.normal.witness=nativePhysics(r.normal);r.normal.legibility=legibility(r.normal,'web-normal');save();
 if(r.viewport[0]===1024){
  const a=before().rows[0].initial,ap=a.snapshot.paint,wp=r.normal.witness,graph=a.visual.graph;
  assert.deepEqual(r.normal.snapshot.s,a.snapshot.s);
  assert.deepEqual(r.normal.snapshot.paint.paper,ap.paper);
  const t=ap.curves.find(x=>x.n===81),f=ap.curves.find(x=>x.n===2&&x.d.length===2&&Math.abs(x.p[1][1]-x.p[0][1])>1);
  assert.deepEqual([wp.painted.p[0],wp.painted.p.at(-1)],t.p);assert.deepEqual(wp.fit,f);
  assert.deepEqual(wp.plot,ap.points.filter(q=>q.center[0]>=graph[0]&&q.center[0]<=graph[2]&&q.center[1]>=graph[3]-1.62*a.visual.ppm&&q.center[1]<=graph[3]));
  r.sameNativePaperPhysicsStarter=true;
 }
 await openFull(p);r.full=await shot(p,'02-native-'+r.viewport[0]+'-direct.png');r.full.witness=nativePhysics(r.full);r.full.legibility=legibility(r.full,'direct');save();
 assert.equal(r.full.snapshot.mode,'stage');assert.deepEqual(whole(r.full.snapshot.s),whole(r.normal.snapshot.s));
 await tid(p,'btn-exit-fullscreen-speech').click();await tid(p,'fullscreen-title').waitFor({state:'detached'});await settle(p);
 r.after=await view(p);assert.deepEqual(whole(r.after.s),whole(r.normal.snapshot.s));
}
async function printed(q){
 return await q.evaluate(()=>{
  const v=document.querySelector('svg'),get=x=>{const b=x.getBBox();return [b.x,b.y,b.x+b.width,b.y+b.height];};
  const nodes=[...v.querySelectorAll('*')],note=nodes.find(e=>e.tagName==='text'&&e.textContent.includes('六点 OLS k='));
  const attrs=x=>[...x.attributes].map(a=>[a.name,a.value]).sort();
  return {note:note?{text:note.textContent,rect:get(note)}:null,text:nodes.filter(x=>x!==note&&x.tagName==='text').map(x=>[x.textContent,get(x)]),root:attrs(v),
   kept:nodes.filter(x=>x!==note).map(x=>[x.tagName,attrs(x),x.childNodes.length===1&&x.firstChild.nodeType===3?x.textContent:null]),
   circles:v.querySelectorAll('circle').length,curves:v.querySelectorAll('polyline').length};
 });
}
async function print(p,r,ctx){
 await start(p);await drawer(p);await tid(p,'tab-export-svg').click();await tid(p,'svg-preview-box').locator('svg').first().waitFor({state:'visible'});
 r.download=await download(p,'btn-download-svg','41-actual-heavy-classroom.svg');
 const oldSvg=before().rows.find(x=>x.label==='actual-native-svg-and-user-fixture').svg.dl;
 const a=await ctx.newPage(),b=await ctx.newPage();
 try{
  await a.setViewportSize({width:760,height:460});await b.setViewportSize({width:760,height:460});
  await a.goto(pathToFileURL(f(r.download.file)).href);await b.goto(pathToFileURL(path.join(baselineDir,oldSvg.file)).href);
  await settle(a);await settle(b);const x=await printed(a),y=await printed(b);
  r.original=await cap(a,'42-actual-heavy-classroom-760x460.png');r.note=x.note;r.old=oldSvg;save();
  assert.ok(x.note&&y.note===null);assert.deepEqual(x.root,y.root);assert.deepEqual(x.kept,y.kept);
  assert.equal(x.circles,7);assert.equal(x.curves,2);assert.ok(x.note.text.includes('1/M=2.50')&&x.note.text.includes('圆点为模拟逐差'));
  const w=x.note.rect;assert.ok(w[0]>=6&&w[1]>=6&&w[2]<=754&&w[3]<=454);assert.ok(x.text.every(l=>intersection(l[1],w)===0));
  r.allOtherSvgAttributesAndTextExact=true;
 }finally{await a.close();await b.close();}
}
async function file(p,r,ctx){
 await ctx.route(/^https?:/i,x=>x.abort());
 await p.goto(pathToFileURL(f('x01-heavy-actual-user.html')).href,{waitUntil:'domcontentloaded'});await wait(p,{m:.20,t:0});await settle(p);
 const v=r.initial=await shot(p,'51-file-real-'+r.viewport[0]+'.png');v.witness=nativePhysics(v);v.legibility=legibility(v,'file'+r.viewport[0]);save();
 assert.equal(v.snapshot.offline,true);assert.equal(v.snapshot.sf.fileOrigin,'file:');assert.deepEqual(v.snapshot.selected,[]);
 assert.deepEqual(whole(v.snapshot.s),whole(before().rows[0].initial.snapshot.s));
 if(r.viewport[0]===1024)return;
 const mass=tid(p,'sf-param-hangerMassKg');if(!await mass.isVisible())await tid(p,'sf-toggle-parameters').click();
 await mass.scrollIntoViewIfNeeded();r.grid=await mass.evaluate(x=>[x.type,x.min,x.step,x.max,x.valueAsNumber]);
 await mass.press('ArrowRight');await wait(p,{m:.21,t:0});await settle(p);
 r.mid=await view(p);r.midOracle=physical(r.mid.s,.21);
 assert.deepEqual(r.mid.s.curve,v.snapshot.s.curve);assert.notDeepEqual(r.mid.s.rawDots,v.snapshot.s.rawDots);
 await mass.press('ArrowLeft');await wait(p,{m:.2,t:0});await settle(p);assert.deepEqual(whole((await view(p)).s),whole(v.snapshot.s));
 await p.getByRole('button',{name:'单步',exact:true}).click();await wait(p,{m:.2,t:1/60});await settle(p);
 await p.waitForFunction(()=>Number(document.querySelector('[data-testid=sf-uplot]')?.dataset.lastSampleT)>0);
 r.step=await view(p);near(r.step.sf.clock,1/60,1e-10,'file summary actually at Step');near(Number(r.step.sf.lastT),1/60,1e-10,'file uPlot actual sample timestamp');
 assert.equal(Number(r.step.sf.count),2);assert.deepEqual(r.step.s.rawDots,v.snapshot.s.rawDots);assert.deepEqual(r.step.s.curve,v.snapshot.s.curve);
 r.nativeStep=await cap(p,'52-file-trusted-step.png');save();
 await p.getByRole('button',{name:'复位',exact:true}).click();await wait(p,{m:.2,t:0});await settle(p);r.reset=await view(p);assert.deepEqual(whole(r.reset.s),whole(v.snapshot.s));
}
try{
 const source=process.env.EVIDENCE_WEB_PRODUCT;
 assert.match(source,/^[0-9a-f]{40}$/);
 report.webProducer={source,run:Number(process.env.EVIDENCE_WEB_RUN),artifact:Number(process.env.EVIDENCE_WEB_ARTIFACT)};
 const scope=['engine.ts','geometry.ts','plugin.ts','presets.ts','heavyHangerLesson.ts'].map(x=>'simulations/'+model+'/'+x)
  .concat(['apps/web/src/App.tsx','apps/web/src/components/RightControlPanel.tsx','apps/singlefile-exporter/src/SingleFileApp.tsx']);
 report.own=Object.fromEntries(scope.map(x=>[x,git('rev-parse','HEAD:'+x)]));
 for(const x of scope)assert.equal(git('rev-parse',source+':'+x),report.own[x],'actual shared Pages dependency eq '+x);
 report.webDiff=git('diff','--name-only','HEAD',source,'--','apps','packages','simulations','pnpm-lock.yaml','pnpm-workspace.yaml','package.json').split('\n').filter(x=>x&&!x.includes('/evidence/'));
 const escaped=report.webDiff.filter(x=>!x.startsWith('simulations/wave-vibration-coupling/')&&!x.endsWith('/SimulationStage.tsx')&&!x.endsWith('waveCausalStory.test.ts'));
 assert.deepEqual(escaped,[],'any other shared production delta needs explicit ownership review');
 const walk=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(x=>{const n=path.join(d,x.name);return x.isDirectory()?walk(n):[path.relative(dist,n)];});
 const a=walk(dist).sort().map(n=>[n,sha(fs.readFileSync(path.join(dist,n)))]);
 report.dist={files:a.length,manifest:sha(JSON.stringify(a)),index:sha(fs.readFileSync(path.join(dist,'index.html')))};
 if(process.env.EVIDENCE_WEB_MANIFEST)assert.equal(report.dist.manifest,process.env.EVIDENCE_WEB_MANIFEST);
 const input=fs.readFileSync(path.join(baselineDir,'actual-user-scene-x01-heavy.json')),dsl=JSON.parse(input),html=fs.readFileSync(f('x01-heavy-actual-user.html'));
 assert.deepEqual([dsl.modelId,dsl.params.scenario,dsl.params.hangerMassKg,dsl.params.readingNoiseMm],[model,'heavy-hanger-bend',.2,0]);
 report.file={bytes:html.length,sha256:sha(html),realUserScene:sha(input),presetId:dsl.presetId??null};
 const h=await startDistServer();server=h.server;origin=h.origin;browser=await launchBrowser();report.browser=browser.version();save();
 await phase('heavy-stock-real-web1024',1024,576,views);
 await phase('heavy-stock-real-web3840',3840,2160,views);
 await phase('heavy-stock-real-worksheet',1280,720,print);
 await phase('heavy-file-compact-visual-only',1024,576,file,true);
 await phase('heavy-file-real-control-and-visual',1280,800,file,true);
}catch(e){report.stops.push('init');report.error=String(e.stack??e);}
finally{
 report.status=report.stops.length?'ACTUAL_HEAVY_FIRST_STOP':report.holds.length?'ACTUAL_HEAVY_VISUAL_HOLD':'ACTUAL_HEAVY_SCOPED_READY_NOT_SIGNED';
 save();await browser?.close();if(server)await new Promise(r=>server.close(r));
 console.log(JSON.stringify({rows:report.rows.map(r=>[r.label,r.status,r.error??null]),holds:report.holds,stops:report.stops,error:report.error??null}));
 if(report.stops.length||report.holds.length)process.exitCode=1;
}
