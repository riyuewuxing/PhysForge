import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const base='45169bf10411736f5af8ffaf1783eafcec52c824',model='exp-mechanics-error-lab',stock='af-ideal-compensated-origin';
const dir=path.resolve('artifacts/v4-x01-ideal-origin-r1'),f=n=>path.join(dir,n),dist=path.resolve('apps/web/dist');
const sha=b=>createHash('sha256').update(b).digest('hex'),git=(...q)=>execFileSync('git',q,{encoding:'utf8'}).trim();
const tid=(p,k)=>p.getByTestId(k);
const cap=async(p,n)=>{const b=await p.screenshot({path:f(n)});return {file:n,bytes:b.length,sha256:sha(b)};};
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const near=(x,y,e,l)=>assert.ok(Number.isFinite(x)&&Math.abs(x-y)<=e,l+': '+x+' vs '+y);
const report={source:git('rev-parse','HEAD'),base,run:process.env.GITHUB_RUN_ID,scope:'X01 ideal calibration: true origin, unsampled zero and finite mass, no empirical dataset',prior:{t07:[46932343808,15634319301],matchingF08:[47079997898,15706476857]},rows:[],holds:[],stops:[]};
fs.mkdirSync(dir,{recursive:true});
const save=()=>fs.writeFileSync(f('report.json'),JSON.stringify(report,null,2)+'\n');
const G=9.8,M=.4,T=.1,XM=[.01,.02,.03,.04,.05,.06];
function physical(d,m=.04){
 assert.ok(d?.rawDots?.length===7&&d.curve?.length===6);
 assert.deepEqual([d.scenario,d.M,d.theta,d.f,d.noise],['ideal-compensated',M,0,0,0]);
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
 assert.ok(aOLS>.02&&fitSlope<1/M);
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
  const v=JSON.parse(c?.dataset.mechanicsErrorRendered??'null');return v?.scenario==='ideal-compensated'&&(o.m===undefined||Math.abs(v.m-o.m)<1e-10)&&(o.t===undefined||Math.abs(v.t-o.t)<1e-8)&&(o.offset===undefined||Math.abs(v.offset-o.offset)<1e-6);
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
 r.unloaded=await shot(p,'02-real-unloaded-origin-not-a-sweep-point.png',0);save();
 assert.equal(r.unloaded.physical.a,0);
 assert.deepEqual(r.unloaded.snapshot.s.curve,seq.curve);
 await mass.press('ArrowRight');await wait(p,{m:.01,t:0});await settle(p);
 r.firstLoaded=await shot(p,'03-real-first-positive-hanger-tape.png',.01);save();
 assert.ok(r.firstLoaded.physical.a>0);assert.deepEqual(r.firstLoaded.snapshot.s.curve,seq.curve);
 for(let i=0;i<3;i++)await mass.press('ArrowRight');
 await wait(p,{m:.04,t:0});await settle(p);assert.deepEqual(whole((await view(p)).s),whole(seq));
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
 const hud=tid(p,'story-hud');await hud.getByRole('button',{name:/恰当平衡阻力/}).click();await wait(p,{m:.04,t:0});await settle(p);
 r.progress=(await tid(p,'story-progress').innerText()).trim();assert.equal(r.progress,'4/4');
 r.initial=await shot(p,'21-native-1024-Story4.png');save();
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
 r.scene=await download(p,'btn-export-preset-json','actual-user-scene-x01-ideal.json');
 const raw=JSON.parse(fs.readFileSync(f(r.scene.file),'utf8'));assert.equal(raw.params.scenario,'ideal-compensated');assert.equal(raw.params.hangerMassKg,.04);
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
 const producer='c89760c0034cc66833324b1fcc97c8b67a832bba';
 report.sealedProducer={source:producer,run:47475230298,artifact:15914320697,name:'v4-x01-heavy-hanger-story-sealed'};
 const modelPaths=['engine.ts','geometry.ts','plugin.ts','presets.ts'].map(n=>'simulations/'+model+'/'+n);
 const stage='apps/web/src/components/SimulationStage.tsx';
 const repoFiles=modelPaths.concat([stage,'apps/web/src/App.tsx','apps/web/src/components/RightControlPanel.tsx','apps/singlefile-exporter/src/SingleFileApp.tsx']);
 assert.deepEqual(git('diff','--name-only',base,'HEAD','--','apps','simulations','packages').split('\n').filter(x=>x&&!x.includes('/evidence/')),[]);
 report.blobs=Object.fromEntries(repoFiles.map(x=>[x,git('rev-parse','HEAD:'+x)]));
 const roots=['apps','packages','simulations','pnpm-lock.yaml','pnpm-workspace.yaml','package.json'];
 report.producerComparison=git('diff','--name-only',base,producer,'--',...roots).split('\n').filter(x=>x&&!x.includes('/evidence/'));
 const plugin=modelPaths[2];
 assert.deepEqual(report.producerComparison.filter(x=>x!==stage&&x!==plugin&&!x.startsWith('simulations/em-lc-rlc-oscillation/')),[]);
 for(const f of repoFiles.filter(x=>x!==stage&&x!==plugin))assert.equal(git('rev-parse',producer+':'+f),report.blobs[f]);
 assert.deepEqual([git('rev-parse',producer+':'+stage),report.blobs[stage]],
   ['4c1cf8d24a27abe2dc9508792e320535f3ff8f39','52f65c68bc4889357174943fac0baa797f13937a'],'Stage additions only E09 detuned in source review');
 assert.deepEqual([git('rev-parse',producer+':'+plugin),report.blobs[plugin]],
   ['2ed60a2467243f2d8a290bcbfd314f01bbd92944','8f5965f88bed36a2116a534efab5455ac8b209b9'],'other Stage / model preimage must not be silently assumed unaffected');
 report.sourceReview='Shared deltas only exact detuned E09 functions/Story/plot and heavy-hanger-only failing header reserve; not evaluated by ideal-compensated membership.';
 const walk=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(x=>{const n=path.join(d,x.name);return x.isDirectory()?walk(n):[path.relative(dist,n)];});
 const a=walk(dist).sort().map(n=>[n,sha(fs.readFileSync(path.join(dist,n)))]);
 report.dist={files:a.length,manifest:sha(JSON.stringify(a)),index:sha(fs.readFileSync(path.join(dist,'index.html')))};
 assert.equal(report.dist.manifest,'daa805fc2c7ec0f73a497dc86809e621688186609e05f6e7f2b1e76ca75c73a4','actual sealed Pages file manifest');
 const h=await startDistServer();server=h.server;origin=h.origin;browser=await launchBrowser();report.browser=browser.version();save();
 await phase('actual-1024-unloaded-and-layers',1024,576,work);
 await phase('actual-1280-ruler-and-demonstration-clock',1280,720,controls);
 await phase('generated-stock-Story4',1024,576,story);
 await phase('actual-native-svg-and-user-fixture',1280,720,actualExport);
 for(const r of report.rows)if(r.initial?.visual?.nativeSheetPxMin<12)report.holds.push(r.label+' native labels smaller than 12px');
}catch(e){report.stops.push('init');report.error=String(e.stack??e);}
finally{
 report.status=report.stops.length?'ACTUAL_BASELINE_WITH_FIRST_STOP':'ACTUAL_X01_IDEAL_BASELINE_NOT_STRICT';
 save();await browser?.close();if(server)await new Promise(r=>server.close(r));
 console.log(JSON.stringify(report.rows.map(r=>[r.label,r.status,r.error??null])));
 if(report.stops.length)process.exitCode=1;
}
