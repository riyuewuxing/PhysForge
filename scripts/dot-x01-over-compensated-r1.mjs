import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const base='4a716e089860c2135a6d8e115dbb1d4e555f8bd4',model='exp-mechanics-error-lab',stock='af-over-compensated-a-intercept';
const dir=path.resolve('artifacts/v4-x01-over-compensated-r1'),f=n=>path.join(dir,n),dist=path.resolve('apps/web/dist');
const sha=b=>createHash('sha256').update(b).digest('hex'),git=(...q)=>execFileSync('git',q,{encoding:'utf8'}).trim();
const tid=(p,k)=>p.getByTestId(k);
const cap=async(p,n)=>{const b=await p.screenshot({path:f(n)});return {file:n,bytes:b.length,sha256:sha(b)};};
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const near=(x,y,e,l)=>assert.ok(Number.isFinite(x)&&Math.abs(x-y)<=e,l+': '+x+' vs '+y);
const report={source:git('rev-parse','HEAD'),base,run:process.env.GITHUB_RUN_ID,scope:'one stock X01 classroom tape-analysis model; simulated samples, independent analytic/FIT intercepts, and actual browser controls, no fake continuous motion',prior:{t07:[46932343808,15633644317],matchingF08:[47079997898,15706476857]},rows:[],holds:[],stops:[]};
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
 const q=k=>document.querySelector('[data-testid="'+k+'"]'),c=q('simulation-canvas')??q('sf-canvas'),u=q('uplot-container');
 const box=k=>{const z=q(k)?.getBoundingClientRect();return z?.width&&z?.height?[z.left,z.top,z.right,z.bottom]:null;};
 const p=q('fullscreen-formula')??q('right-control-panel')??q('sf-parameter-panel'),r=window.__fmePaint;
 return {s:JSON.parse(c?.dataset.mechanicsErrorRendered??'null'),paint:r, mode:q('app-shell')?.dataset.appMode??null,
  chart:u?.dataset.x01LastSample?JSON.parse(u.dataset.x01LastSample):null,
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
async function work(p,r){
 await start(p);r.initial=await shot(p,'01-native-1024-workbench.png');save();
 const seq=r.initial.snapshot.s;
 const more=p.locator('[data-testid="right-control-panel"] summary').filter({hasText:'更多参数与图层'}).first();
 const mass=tid(p,'param-slider-hangerMassKg');if(!await mass.isVisible())await more.click();
 await mass.scrollIntoViewIfNeeded();r.grid=await mass.evaluate(x=>[x.min,x.max,x.step,x.valueAsNumber]);
 await mass.press('Home');await wait(p,{m:0,t:0});await settle(p);
 r.unloaded=await shot(p,'02-unloaded-a-axis-physics-not-sweep-point.png',0);save();
 near(r.unloaded.snapshot.s.aTrue,r.initial.snapshot.s.analyticA,1e-12,'unloaded true active tape equals theoretical intercept');
 assert.deepEqual(r.unloaded.snapshot.s.curve,seq.curve);
 for(let i=0;i<4;i++)await mass.press('ArrowRight');
 await wait(p,{m:.04,t:0});await settle(p);
 assert.deepEqual(whole((await view(p)).s),whole(seq));
 const layer=tid(p,'x01-layer-afCurve');
 if(!await layer.isVisible())await more.click();
 const backing=async()=>sha(Buffer.from((await tid(p,'simulation-canvas').evaluate(c=>c.toDataURL())).split(',')[1],'base64'));
 r.layer={before:await backing()};await layer.uncheck();await p.waitForFunction(()=>!JSON.parse(document.querySelector('[data-testid=simulation-canvas]').dataset.mechanicsErrorRendered).layers.includes('afCurve'));await settle(p);
 r.layer.off=await backing();const v=await view(p);assert.deepEqual(dyn(v.s),dyn(seq));assert.notEqual(r.layer.off,r.layer.before);
 await layer.check();await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]').dataset.mechanicsErrorRendered).layers.includes('afCurve'));await settle(p);
 r.layer.restored=await backing();assert.equal(r.layer.restored,r.layer.before);save();
}
async function controls(p,r){
 await start(p);r.baseline=await view(p);const seq=r.baseline.s;
 const [a,b]=seq.screenBounds,can=r.baseline.b['simulation-canvas'],ppm=(b.x-a.x)/3.5;
 const x=can[0]+a.x+(seq.zeroX+1.75)*ppm,y=can[1]+a.y+.14*ppm,to=x+4*seq.scale*ppm;
 await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(to,y,{steps:9});await p.mouse.up();await wait(p,{offset:4});await settle(p);
 const v=await view(p);r.ruler={x,y,to,state:v.s,original:await cap(p,'11-actual-ruler-plus4cm.png')};
 assert.deepEqual(dyn(v.s),dyn(seq));assert.equal(v.s.scale,seq.scale);
 for(let i=0;i<7;i++){near(v.s.dots[i].reading,seq.dots[i].reading-4,1e-12,'reading origin only');near(v.s.dots[i].x,seq.dots[i].x,1e-12,'same rendered physical paper point');}
 await p.mouse.move(to,y);await p.mouse.down();await p.mouse.move(x,y,{steps:9});await p.mouse.up();await wait(p,{offset:0});await settle(p);
 assert.deepEqual(whole((await view(p)).s),whole(seq));save();
 const osc=tid(p,'btn-expand-oscilloscope');if(await osc.isVisible())await osc.click();
 const step=tid(p,'topbar-transport').getByTestId('btn-step');await step.click();await wait(p,{t:1/60});await settle(p);
 r.step=await view(p);near(r.step.s.t,1/60,1e-10,'real UI step');assert.deepEqual(r.step.s.rawDots,seq.rawDots);assert.deepEqual(r.step.s.curve,seq.curve);
 if(r.step.chart&&r.step.chart.t!==null){near(r.step.chart.t,r.step.s.t,1e-10,'demonstration plot clock only');near(r.step.chart.a,seq.aTrue,1e-12,'scope displays physical a');near(r.step.chart.b,seq.aDiff,1e-12,'scope displays noisy taped a');}
 r.stepCapture=await cap(p,'12-demonstration-step-and-scope.png');save();
 await tid(p,'topbar-transport').getByTestId('btn-reset').click();await wait(p,{t:0});await settle(p);
 r.reset=await view(p);assert.deepEqual(whole(r.reset.s),whole(seq));r.clock='Demonstration time; independently seven fixed paper sample times 0..0.6, no animated cart movements';
}
async function story(p,r){
 await start(p);const before=await view(p);await openFull(p);await tid(p,'btn-toggle-story').click();
 const hud=tid(p,'story-hud');await hud.getByRole('button',{name:/倾角过大过度平衡/}).click();await wait(p,{m:.04,t:0});await settle(p);
 r.progress=(await tid(p,'story-progress').innerText()).trim();assert.equal(r.progress,'2/4');
 r.initial=await shot(p,'21-native-1024-Story2.png');save();
 await tid(p,'btn-toggle-story').click();await hud.waitFor({state:'detached'});await tid(p,'btn-exit-fullscreen-speech').click();await settle(p);
 r.after=await view(p);assert.deepEqual(whole(r.after.s),whole(before.s));
}
async function uhd(p,r){
 await start(p);r.studio=await shot(p,'31-native-3840-workbench.png');save();
 await openFull(p);r.initial=await shot(p,'32-native-3840-direct.png');save();
 assert.equal(r.initial.snapshot.mode,'stage');
 await tid(p,'btn-exit-fullscreen-speech').click();await settle(p);
 assert.deepEqual(whole((await view(p)).s),whole(r.studio.snapshot.s));
}
async function drawer(p){if(await tid(p,'btn-export-studio').isVisible())await tid(p,'btn-export-studio').click();else {await tid(p,'btn-tools-menu').click();await tid(p,'btn-export-studio-menu').click();}}
async function download(p,id,file){const [d]=await Promise.all([p.waitForEvent('download'),tid(p,id).click()]);await d.saveAs(f(file));const b=fs.readFileSync(f(file));return {name:d.suggestedFilename(),file,bytes:b.length,sha256:sha(b)};}

async function actualExport(p,r,ctx){
 await start(p);await drawer(p);await tid(p,'tab-export-media').click();
 r.scene=await download(p,'btn-export-preset-json','actual-user-scene-x01-over.json');
 const raw=JSON.parse(fs.readFileSync(f(r.scene.file),'utf8'));assert.equal(raw.params.scenario,'over-compensated');assert.equal(raw.params.hangerMassKg,.04);
 await tid(p,'tab-export-svg').click();await tid(p,'svg-preview-box').locator('svg').first().waitFor({state:'visible'});
 const dl=await download(p,'btn-download-svg','41-actual-af-worksheet.svg');const s=fs.readFileSync(f(dl.file),'utf8');
 const m=s.match(/viewBox="0 0 (\d+) (\d+)"/),q=await ctx.newPage();
 try{
  assert.ok(m);await q.setViewportSize({width:+m[1],height:+m[2]});await q.goto(pathToFileURL(f(dl.file)).href);await settle(q);
  r.svg={dl,native:await cap(q,'42-actual-af-worksheet-native.png'),elements:await q.evaluate(()=>{
   const v=document.querySelector('svg'), attr=(x,k)=>x.getAttribute(k);
   return {lines:[...v.querySelectorAll('polyline')].map(x=>({d:attr(x,'stroke-dasharray'),p:attr(x,'points')})),
    circles:[...v.querySelectorAll('circle')].map(x=>['cx','cy','r','fill'].map(k=>attr(x,k))),
    text:[...v.querySelectorAll('text')].map(x=>{const r=x.getBBox();return {text:x.textContent,x:r.x,y:r.y,w:r.width,h:r.height};})};
  })};save();
  assert.equal(r.svg.elements.circles.length,7);assert.equal(r.svg.elements.lines[0].p.trim().split(/\s+/).length,81);assert.ok(r.svg.elements.text.some(x=>x.text.includes('精确理论曲线'))&&r.svg.elements.text.some(x=>x.text.includes('OLS')));
 }finally{await q.close();}
}
try{
 const producer='c5790ccce4768597af851488854016d0fa3e506d';
 report.sealedProducer={source:producer,run:47473822381,name:'v4-integrated-e09-x01-w01-l1-dist'};
 const repoFiles=['simulations/'+model+'/engine.ts','simulations/'+model+'/geometry.ts','simulations/'+model+'/plugin.ts','simulations/'+model+'/presets.ts',
  'apps/web/src/components/SimulationStage.tsx','apps/singlefile-exporter/src/SingleFileApp.tsx'];
 assert.equal(git('diff','--name-only',base,'HEAD','--','apps','simulations','packages').split('\n').filter(x=>x&&!x.includes('/evidence/')).length,0);
 report.blobs=Object.fromEntries(repoFiles.map(x=>[x,git('rev-parse','HEAD:'+x)]));
 report.producerComparison=git('diff','--name-only',base,producer,'--','apps','simulations','packages').split('\n').filter(Boolean);
 const scopedPaths=['apps/web/src/components/SimulationStage.tsx','simulations/em-lc-rlc-oscillation/losslessResonanceClassroom.test.ts','simulations/em-lc-rlc-oscillation/losslessResonanceClassroom.ts','simulations/em-lc-rlc-oscillation/plugin.ts'];
 assert.deepEqual(report.producerComparison.sort(),scopedPaths.sort(),'reuse new sealed producer only over the known E09-only changes');
 const stage=git('diff','--unified=0',base,producer,'--','apps/web/src/components/SimulationStage.tsx');
 report.scopedStageChangedLines=stage.split('\n').filter(x=>x.startsWith('+')&&!x.startsWith('+++'));
 assert.ok(!report.scopedStageChangedLines.some(x=>/mechanics-error-lab|x01|paper.?tape/i.test(x)));
 for(const file of repoFiles.filter(x=>!x.endsWith('SimulationStage.tsx')))assert.equal(git('rev-parse',producer+':'+file),report.blobs[file],'sealed product preimage '+file);
 const walk=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(x=>{const n=path.join(d,x.name);return x.isDirectory()?walk(n):[path.relative(dist,n)];});
 const a=walk(dist).sort().map(n=>[n,sha(fs.readFileSync(path.join(dist,n)))]);
 report.dist={files:a.length,manifest:sha(JSON.stringify(a)),index:sha(fs.readFileSync(path.join(dist,'index.html')))};
 const h=await startDistServer();server=h.server;origin=h.origin;browser=await launchBrowser();report.browser=browser.version();save();
 await phase('actual-1024-unloaded-and-layers',1024,576,work);
 await phase('actual-1280-ruler-and-demonstration-clock',1280,720,controls);
 await phase('generated-stock-Story2',1024,576,story);
 await phase('direct-UHD-native',3840,2160,uhd);
 await phase('actual-native-svg-and-user-fixture',1280,720,actualExport);
 for(const r of report.rows)if(r.initial?.visual?.nativeSheetPxMin<12)report.holds.push(r.label+' native labels smaller than 12px');
}catch(e){report.stops.push('init');report.error=String(e.stack??e);}
finally{
 report.status=report.stops.length?'ACTUAL_BASELINE_WITH_FIRST_STOP':'ACTUAL_X01_OVER_BASELINE_NOT_STRICT';
 save();await browser?.close();if(server)await new Promise(r=>server.close(r));
 console.log(JSON.stringify(report.rows.map(r=>[r.label,r.status,r.error??null])));
 if(report.stops.length)process.exitCode=1;
}
