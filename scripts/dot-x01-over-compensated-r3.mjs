import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const base='4a716e089860c2135a6d8e115dbb1d4e555f8bd4',model='exp-mechanics-error-lab',stock='af-over-compensated-a-intercept';
const dir=path.resolve('artifacts/v4-x01-over-compensated-r3'),f=n=>path.join(dir,n),dist=path.resolve('apps/web/dist');
const sha=b=>createHash('sha256').update(b).digest('hex'),git=(...q)=>execFileSync('git',q,{encoding:'utf8'}).trim();
const tid=(p,k)=>p.getByTestId(k);
const cap=async(p,n)=>{const b=await p.screenshot({path:f(n)});return {file:n,bytes:b.length,sha256:sha(b)};};
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const near=(x,y,e,l)=>assert.ok(Number.isFinite(x)&&Math.abs(x-y)<=e,l+': '+x+' vs '+y);
const report={source:git('rev-parse','HEAD'),base,run:process.env.GITHUB_RUN_ID,scope:'very narrow exact overcompensated numeric ruler/force-axis ink; no repeated SVG, offline controls, Story, or UHD',prior:{t07:[46932343808,15633644317],matchingF08:[47079997898,15706476857]},rows:[],holds:[],stops:[]};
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



const before=JSON.parse(fs.readFileSync('native-x01-over-r2/report.json','utf8'));
const fileRow=w=>before.rows.find(r=>r.label==='genuine-offline-file-'+w).initial;
const workRow=before.rows.find(r=>r.label==='stock-normal-and-direct-1024');
const delta=s=>s.filter(z=>z.startsWith('simulations/')&&!z.includes('/evidence/'));
function sameGeometry(v,old){
 assert.deepEqual(v.snapshot.s,old.snapshot.s);
 for(const k of ['paper','curves','points','overlay'])assert.deepEqual(v.snapshot.paint[k],old.snapshot.paint[k],k+' exact; compare R2 legend representation to itself, not to obsolete legend strokes');
}
function axisSlot(v){
 const n=v.snapshot,s=n.s,legend=n.paint.labels;
 const title=legend.find(a=>a.t==='F=mg / N'),ticks=legend.filter(a=>['0','0.1','0.2','0.3','0.4','0.5','0.6'].includes(a.t));
 const y=v.visual.captureCanvas[1]+s.screenBounds[1].y-(s.graphZero.y+1.10)*v.visual.ppm;
 const gap=y-title.rect[3];
 assert.ok(gap>=3.98,'actual glyph descent clears axis arrow by 4 CSS px: '+gap);
 assert.ok(ticks.every(x=>intersection(title.rect,x.rect)===0));
 return {title,ticks,minInkToAxis:gap,axisY:y};
}
async function exactWeb(p,r){
 await start(p);r.normal=await shot(p,'01-web1024-ground-axis-after.png');sameGeometry(r.normal,workRow.initial);r.normal.axis=axisSlot(r.normal);save();
 await openFull(p);r.direct=await shot(p,'02-web1024-direct-axis-after.png');sameGeometry(r.direct,workRow.full);r.direct.axis=axisSlot(r.direct);
 assert.equal(r.direct.snapshot.mode,'stage');save();
 const e=tid(p,'btn-exit-fullscreen-speech');
 await e.click();await tid(p,'fullscreen-title').waitFor({state:'detached'});await settle(p);
 r.exit=await view(p);assert.deepEqual(r.exit.s,r.normal.snapshot.s);r.returnedNativeState=true;
}
async function actualFile(p,r,ctx){
 await ctx.route(/^https?:/i,q=>q.abort());
 await p.goto(pathToFileURL(f('x01-over-actual-user.html')).href,{waitUntil:'domcontentloaded'});
 await wait(p,{m:.04,t:0,offset:0});await settle(p);
 const v=r.after=await shot(p,'11-file-'+r.viewport[0]+'-actual-axis-and-ruler-after.png');
 const old=fileRow(r.viewport[0]);sameGeometry(v,old);
 assert.equal(v.snapshot.offline,true);assert.equal(v.snapshot.sf.fileOrigin,'file:');
 const labels=v.snapshot.paint.labels,prev=old.snapshot.paint.labels,paper=v.snapshot.paint.paper;
 if(r.viewport[0]===1024){
  const note=labels.find(x=>x.t.includes('每5点取样')&&x.t.includes('x/cm'));
  const head=labels.find(x=>x.t.includes('OLS 外推'));
  const ruler=labels.filter(l=>/^-?\d+$/.test(l.t)&&l.rect[1]<paper[1]);
  const prior=prev.filter(l=>/^-?\d+ cm$/.test(l.t));
  assert.deepEqual(ruler.map(l=>l.t),prior.map(l=>l.t.replace(' cm','')));
  assert.ok(ruler.length===5&&ruler.every(l=>l.px>=11.99));
  const newGap=ruler.slice(1).map((b,i)=>b.rect[0]-ruler[i].rect[2]);
  const oldGap=prior.slice(1).map((b,i)=>b.rect[0]-prior[i].rect[2]);
  assert.ok(Math.min(...oldGap)<-7);assert.ok(Math.min(...newGap)>7);
  assert.ok(note&&head&&intersection(note.rect,head.rect)===0);
  for(const l of ruler){
   const s=v.snapshot.s,expected=v.visual.captureCanvas[0]+s.screenBounds[0].x+(s.zeroX+Number(l.t)*s.scale+1.75)*v.visual.ppm;
   assert.ok(l.rect[0]<=expected&&expected<=l.rect[2],'same quantitative tick x');
   assert.ok(l.rect[3]<=paper[1]-1.98,'digits outside the paper');
   assert.ok(intersection(l.rect,note.rect)===0&&intersection(l.rect,head.rect)===0);
  }
  const exactReads=labels.filter(l=>/^x[0-6]=/.test(l.t));
  assert.deepEqual(exactReads,prev.filter(l=>/^x[0-6]=/.test(l.t)));
  r.ruler={ruler,note,head,oldGap,newGap,minInkToPaper:Math.min(...ruler.map(l=>paper[1]-l.rect[3])),allSevenReadingsExact:true};
 }else{
  r.axis=axisSlot(v);assert.deepEqual(labels.filter(l=>/^-?\d+ cm$/.test(l.t)),prev.filter(l=>/^-?\d+ cm$/.test(l.t)));
 }
}
try{
 const prev='779907c611c1c7ff960b6ec5f403e8d8f61301cf';
 const change=delta(git('diff','--name-only',prev,'HEAD','--','apps','packages','simulations').split('\n'));
 assert.deepEqual(change,['simulations/'+model+'/plugin.ts']);assert.equal(git('diff','--name-only',prev,'HEAD','--','apps','packages'),'');
 const w='simulations/'+model+'/plugin.ts';const source=git('show','HEAD:'+w),prior=git('show',prev+':'+w);
 assert.equal(source.split('  renderCanvas:')[0],prior.split('  renderCanvas:')[0],'physics, exporter and controls untouched');
 assert.equal(source.split('  formatFormulas:')[1],prior.split('  formatFormulas:')[1],'numeric latex untouched');
 const wide=before.rows.find(r=>r.label==='stock-normal-and-direct-UHD');
 report.verifiedWideGuard=[wide.initial,wide.full].map(v=>{const a=v.snapshot.paint.labels.find(l=>l.t==='F=mg / N');const gap=v.visual.graph[3]-a.rect[3];assert.ok(gap>=4);return {original:v.original,oldAxisClearance:gap,shortLabelGuard:false,axisLiftGuard:false};});
 const walk=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(x=>{const n=path.join(d,x.name);return x.isDirectory()?walk(n):[path.relative(dist,n)];});
 const a=walk(dist).sort().map(n=>[n,sha(fs.readFileSync(path.join(dist,n)))]);
 const html=fs.readFileSync(f('x01-over-actual-user.html'));
 report.dist={files:a.length,manifest:sha(JSON.stringify(a)),index:sha(fs.readFileSync(path.join(dist,'index.html')))};
 report.file={bytes:html.length,sha256:sha(html),fixture:sha(fs.readFileSync('native-x01-over-r2-input/actual-user-scene-x01-over.json'))};report.plugin=git('rev-parse','HEAD:'+w);
 const h=await startDistServer();server=h.server;origin=h.origin;browser=await launchBrowser();report.browser=browser.version();save();
 await phase('web1024-ground-and-direct-axis-exit',1024,576,exactWeb);
 await phase('file1024-short-five-ruler-ticks',1024,576,actualFile,true);
 await phase('file1280-force-unit-cue',1280,800,actualFile,true);
}catch(e){report.stops.push('init');report.error=String(e.stack??e);}
finally{
 report.status=report.stops.length?'ACTUAL_X01_OVER_R3_FIRST_STOP':'ACTUAL_SCOPED_OVER_LABEL_DELTA_WITH_NO_STRICT_CLAIM';
 save();await browser?.close();if(server)await new Promise(r=>server.close(r));
 console.log(JSON.stringify({rows:report.rows.map(r=>[r.label,r.status,r.error??null]),stops:report.stops,error:report.error??null}));
 if(report.stops.length)process.exitCode=1;
}
