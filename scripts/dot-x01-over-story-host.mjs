import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const base='85d4f6c73c5d49d7c30d0dab63e494a6900420e6',model='exp-mechanics-error-lab',stock='af-over-compensated-a-intercept';
const dir=path.resolve('artifacts/v4-dot-x01-over-story-host'),f=n=>path.join(dir,n),dist=path.resolve('apps/web/dist');
const sha=b=>createHash('sha256').update(b).digest('hex'),git=(...q)=>execFileSync('git',q,{encoding:'utf8'}).trim();
const tid=(p,k)=>p.getByTestId(k);
const cap=async(p,n)=>{const b=await p.screenshot({path:f(n)});return {file:n,bytes:b.length,sha256:sha(b)};};
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const near=(x,y,e,l)=>assert.ok(Number.isFinite(x)&&Math.abs(x-y)<=e,l+': '+x+' vs '+y);
const report={source:git('rev-parse','HEAD'),base,run:process.env.GITHUB_RUN_ID,scope:'one stock X01 classroom tape-analysis model; simulated samples, independent analytic/FIT intercepts, and actual browser controls, no fake continuous motion',prior:{t07:[46932343808,15634368991],matchingF08:[47079997898,15706476857]},rows:[],holds:[],stops:[]};
fs.mkdirSync(dir,{recursive:true});
const save=()=>fs.writeFileSync(f('report.json'),JSON.stringify(report,null,2)+'\n');
const G=9.8,M=.4,FRED=.05,T=.1,theta=4*Math.PI/180,numerator=M*G*Math.sin(theta)-FRED;
function independent(r,m){
 assert.ok(r?.curve?.length===6&&r?.rawDots?.length===7);
 assert.equal(r.scenario,'over-compensated');assert.equal(r.M,M);assert.equal(r.theta,4);assert.equal(r.f,FRED);assert.equal(r.noise,.15);
 near(r.m,m,1e-12,'actual active hanger mass');
 near(r.analyticF,-numerator,1e-12,'theoretical force-axis intercept is negative, not a measured sample');
 near(r.analyticA,numerator/M,1e-12,'positive theoretical unloaded ordinate');
 const a=(m*G+numerator)/(M+m),v=.15+Math.max(0,-.6*a);
 near(r.aTrue,a,1e-10,'active physical acceleration');
 for(const [i,p] of r.rawDots.entries()){
  near(p.timeS,i*T,1e-12,'native modeled paper-tape instant');assert.equal(p.index,i);assert.ok(Number.isFinite(p.posCm));
 }
 const steps=r.rawDots.slice(1).map((p,i)=>(p.posCm-r.rawDots[i].posCm)/100);
 assert.ok(steps.every(q=>q>0));
 const xx=r.curve.map((q,i)=>{const z=(i+1)/100;near(q.fAppN,z*G,1e-12,'real measured sweep force');return q.fAppN;});
 const yy=r.curve.map((q,i)=>{const z=(i+1)/100;near(q.aAnalytic,(z*G+numerator)/(M+z),1e-12,'exact ideal incline model');return q.aMeasured;});
 assert.ok(xx.every(q=>q>0));
 const mean=a=>a.reduce((z,q)=>z+q,0)/a.length,mx=mean(xx),my=mean(yy);
 const k=xx.reduce((z,q,i)=>z+(q-mx)*(yy[i]-my),0)/xx.reduce((z,q)=>z+(q-mx)**2,0);
 const fitA=my-mx*k;
 near(r.fitA,fitA,1e-12,'true OLS ordinate from six noise-seeded papers');
 assert.ok(fitA>0&&Math.abs(fitA-r.analyticA)>.04);
 return {a,v,analyticA:r.analyticA,fitA,firstForce:xx[0],sampleForces:xx,measuredA:yy};
}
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
async function shot(p,n,m=.04){const x=await view(p);return {snapshot:x,physical:independent(x.s,m),visual:visual(x),original:await cap(p,n)};}
async function openFull(p){if(!await tid(p,'btn-fullscreen-speech').isVisible())await tid(p,'btn-tools-menu').click();await tid(p,'btn-fullscreen-speech').click();await tid(p,'fullscreen-title').waitFor({state:'visible'});await settle(p);}
async function mass(p,r){
 await start(p);r.initial=await shot(p,'01-actual-1024-workbench.png');save();
 const input=tid(p,'param-slider-hangerMassKg');
 if(!await input.isVisible())await p.locator('[data-testid="right-control-panel"] summary').filter({hasText:'更多参数与图层'}).first().click();
 await input.scrollIntoViewIfNeeded();
 r.nativeGrid=await input.evaluate(a=>({min:a.min,step:a.step,max:a.max,value:a.valueAsNumber}));
 await input.press('Home');await wait(p,{m:0,t:0});await settle(p);
 r.unloaded=await shot(p,'02-real-unloaded-forward-deceleration.png',0);save();assert.ok(r.unloaded.physical.a<0);
 await input.press('ArrowRight');await wait(p,{m:.01,t:0});await settle(p);
 r.loaded=await shot(p,'03-real-first-load-positive-acceleration.png',.01);save();assert.ok(r.loaded.physical.a>0);
 assert.deepEqual(r.unloaded.snapshot.s.curve,r.loaded.snapshot.s.curve);assert.deepEqual(r.loaded.snapshot.s.curve,r.initial.snapshot.s.curve);
 await tid(p,'preset-select').selectOption(stock);await wait(p,{m:.04,t:0});await settle(p);
 assert.deepEqual((await view(p)).s,r.initial.snapshot.s);
}
async function reading(p,r){
 await start(p);r.before=await shot(p,'11-real-1280-reading.png');save();
 const a=r.before.snapshot,s=a.s,[p0,p1]=s.screenBounds,c=a.b['simulation-canvas'];
 const ppm=(p1.x-p0.x)/3.5, x=c[0]+p0.x+(s.zeroX+1.75)*ppm,y=c[1]+p0.y+.14*ppm;
 r.handle={x,y,targetX:x+4*s.scale*ppm};
 await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(r.handle.targetX,y,{steps:9});await p.mouse.up();await wait(p,{offset:4});await settle(p);
 r.after=await shot(p,'12-real-ruler-moved-4cm.png');save();
 const v=r.after.snapshot.s;assert.deepEqual(s.rawDots,v.rawDots);assert.deepEqual(s.curve,v.curve);assert.equal(s.aDiff,v.aDiff);assert.equal(s.scale,v.scale);
 for(let i=0;i<7;i++){near(v.dots[i].reading,s.dots[i].reading-4,1e-10,'coordinate offset is only a reading origin');near(v.dots[i].x,s.dots[i].x,1e-12,'real paper dot did not move');}
 await p.mouse.move(r.handle.targetX,y);await p.mouse.down();await p.mouse.move(x,y,{steps:9});await p.mouse.up();await wait(p,{offset:0});await settle(p);
 assert.deepEqual((await view(p)).s,s);
 const osc=tid(p,'btn-expand-oscilloscope');if(await osc.isVisible())await osc.click();
 const step=tid(p,'topbar-transport').getByTestId('btn-step');await step.click();await wait(p,{t:1/60});await settle(p);
 r.demoStep=await view(p);assert.deepEqual(r.demoStep.s.rawDots,s.rawDots);assert.deepEqual(r.demoStep.s.curve,s.curve);
 r.scopeInterpretation='separate demonstration clock, not 50 Hz paper scan or a new measurement';
}
async function story(p,r){
 await start(p);await openFull(p);await tid(p,'btn-toggle-story').click();
 const hud=tid(p,'story-hud');await hud.getByRole('button',{name:/倾角过大过度平衡/}).click();await wait(p,{m:.04,t:0});await settle(p);
 r.progress=(await tid(p,'story-progress').innerText()).trim();assert.equal(r.progress,'2/4');
 r.initial=await shot(p,'actual-Story2-'+p.viewportSize().width+'.png');save();
 const raw=r.initial.snapshot.paint,paper=raw.paper;
 const summary=raw.labels.filter(x=>x.t.startsWith('a 真/逐差='));
 const caption=raw.labels.filter(x=>x.t.startsWith('预先正向运动 · 恒阻力'));
 r.paperLegibility={paper,summary,caption,summaryToPaper:paper[1]-summary[0]?.rect[3],captionToPaper:paper[1]-caption[0]?.rect[3]};
 assert.ok(summary.length===1&&caption.length===1&&summary[0].t.includes('F=0 未采点')&&summary[0].t.includes('OLS'),'show distinct theory and measured-dataset extrapolation, not a paper mark');
 assert.ok(summary[0].rect[3]+3<=caption[0].rect[1]&&r.paperLegibility.captionToPaper>=4,'both rows clear each other and the true white paper tape');
 const a=r.initial.visual;
 const minimum=p.viewportSize().width===1024?280:.44*(a.captureCanvas[2]-a.captureCanvas[0]);
 assert.ok(a.graphSized[0]>=minimum&&a.graphSized[1]>.50*(a.captureCanvas[3]-a.captureCanvas[1]),'main apparatus stays materially larger than the original observed compact 234px, without spending its recovered text lane');
 assert.ok(a.nativeSheetPxMin>=12,'actual paper numerals have genuine legible pixels');
 const name=raw.labels.find(x=>x.t==='F=mg / N'),last=raw.labels.find(x=>x.t==='0.6');
 assert.ok(name&&last,'true axis caption and final force tick');
 const ppm=a.ppm;
 const forceY=r.initial.visual.captureCanvas[1]+r.initial.snapshot.s.screenBounds[1].y-(0.53)*ppm;
 r.axisCandidates={name,last,estimatedFromGeometry:forceY,fromFinalTick:name.rect[3]-last.rect[1]};
 assert.ok(last.rect[1]-name.rect[3]>=4,'real label at least 4 CSS pixels above final tick ink');
 assert.deepEqual(a.overflow,[]);
 assert.ok(Object.values(a.overlap).every(v=>v.apparatus<=.01&&v.text.length===0),'actual canvas and text avoid host chrome');
 await tid(p,'btn-toggle-story').click();await hud.waitFor({state:'detached'});await tid(p,'btn-exit-fullscreen-speech').click();await settle(p);
 const own=x=>Object.fromEntries(['t','scenario','M','m','theta','f','noise','aTrue','aDiff','fitA','fitF','rSquared','analyticA','analyticF','offset','zeroX','scale','rawDots','curve'].map(k=>[k,x[k]]));
 const after=(await view(p)).s;assert.deepEqual(own(after),own(r.initial.snapshot.s));
 r.exit={samePhysicalState:true,afterCanvasGeometry:after.screenBounds,beforeExitCanvasGeometry:r.initial.snapshot.s.screenBounds};
}
async function uhd(p,r){
 await start(p);await openFull(p);r.initial=await shot(p,'31-real-3840-direct-fullscreen.png');save();
 assert.equal(r.initial.snapshot.mode,'stage');
}
async function drawer(p){if(await tid(p,'btn-export-studio').isVisible())await tid(p,'btn-export-studio').click();else {await tid(p,'btn-tools-menu').click();await tid(p,'btn-export-studio-menu').click();}}
async function download(p,id,file){const [d]=await Promise.all([p.waitForEvent('download'),tid(p,id).click()]);await d.saveAs(f(file));const b=fs.readFileSync(f(file));return {name:d.suggestedFilename(),file,bytes:b.length,sha256:sha(b)};}

async function actualExport(p,r,ctx){
 await start(p);await drawer(p);await tid(p,'tab-export-media').click();
 r.scene=await download(p,'btn-export-preset-json','actual-user-scene-x01.json');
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
  assert.equal(r.svg.elements.circles.length,7);assert.ok(r.svg.elements.text.some(x=>x.text.includes('精确理论曲线'))&&r.svg.elements.text.some(x=>x.text.includes('OLS')));
 }finally{await q.close();}
}
try{
 const repoFiles=['simulations/'+model+'/engine.ts','simulations/'+model+'/geometry.ts','simulations/'+model+'/plugin.ts','simulations/'+model+'/presets.ts',
  'apps/web/src/components/SimulationStage.tsx','apps/singlefile-exporter/src/SingleFileApp.tsx'];

 report.blobs=Object.fromEntries(repoFiles.map(x=>[x,git('rev-parse','HEAD:'+x)]));
 const walk=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(x=>{const n=path.join(d,x.name);return x.isDirectory()?walk(n):[path.relative(dist,n)];});
 const a=walk(dist).sort().map(n=>[n,sha(fs.readFileSync(path.join(dist,n)))]);
 report.dist={files:a.length,manifest:sha(JSON.stringify(a)),index:sha(fs.readFileSync(path.join(dist,'index.html')))};
 const h=await startDistServer();server=h.server;origin=h.origin;browser=await launchBrowser();report.browser=browser.version();save();
 for(const width of [1024])await phase('generated-Story2-'+width,width,width*9/16,story);
}catch(e){report.stops.push('init');report.error=String(e.stack??e);}
finally{
 report.status=report.stops.length?'ACTUAL_BASELINE_WITH_FIRST_STOP':'ACTUAL_NATIVE_BASELINE_NOT_STRICT';
 save();await browser?.close();if(server)await new Promise(r=>server.close(r));
 console.log(JSON.stringify(report.rows.map(r=>[r.label,r.status,r.error??null])));
 if(report.stops.length)process.exitCode=1;
}
