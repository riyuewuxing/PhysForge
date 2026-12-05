import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const base='4eabf58af0b96f688224936eafdaae53ac5619e9',stock='undamped-resonance',model='mech-shm-resonance';
const dir=path.resolve('artifacts/v4-m11-undamped-r1'),f=n=>path.join(dir,n),dist=path.resolve('apps/web/dist');
const sha=b=>createHash('sha256').update(b).digest('hex'),git=(...q)=>execFileSync('git',q,{encoding:'utf8'}).trim();
const cap=async(p,n)=>{const b=await p.screenshot({path:f(n)});return {file:n,sha256:sha(b),bytes:b.length};};
const tid=(p,k)=>p.getByTestId(k);
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const settings={mode:'forced-resonance',lengthL:1,gravityG:9,massM:1,initialAngleDeg:0,dampingGamma:0,driveAccelAmp:.8,driveOmega:3};
const report={source:git('rev-parse','HEAD'),base,run:process.env.GITHUB_RUN_ID,scope:'exact undamped stock only, resonant linear finite-time secular response distinct from the real nonlinear model',
 prior:{focused:[47119412706,15727461890],t4:[46930691732,15632748207],realFileNegative:[47469596977,15910609116]},
 rows:[],productHolds:[],probeStops:[]};
fs.mkdirSync(f('raw'),{recursive:true});
const save=()=>fs.writeFileSync(f('report.json'),JSON.stringify(report,null,2)+'\n');
const near=(x,y,e,l)=>assert.ok(Number.isFinite(x)&&Math.abs(x-y)<=e,l+': '+x+' vs '+y);
const linear=t=>.8/6*t*Math.sin(3*t);
const oracle=s=>{
 for(const [k,v] of Object.entries(settings))assert.equal(s[k],v,k);
 assert.ok(Object.values(s).every(x=>typeof x!=='number'||Number.isFinite(x)));
 assert.equal(s.linearResponseDefined,0);assert.equal('linearResponseAmplitude' in s,false);
 assert.equal(s.heatLostJ,0);assert.equal(s.dissipationPowerW,0);
 near(s.thetaLinearRad,linear(s.t),2e-7,'exact time-finite reference t*sin(3t)');
 near(s.mechanicalEnergy,.5*s.omega*s.omega+9*(1-Math.cos(s.thetaRad)),2e-10,'nonlinear mechanical energy');
 near(s.mechanicalEnergy,s.driveWorkJ,7e-8,'E=W from rest without damping');
 near(s.drivePowerW,.8*Math.cos(3*s.t)*s.omega,1e-10,'actual signed source power');
};
let browser,server,origin;
function install(){
 window.__sfCard=null;window.__sfRig=null;window.__nativeInputs=[];
 for(const key of ['click','keydown','input']) document.addEventListener(key,e=>{
   const t=e.target.closest?.('[data-preset-id], [data-testid]');
   if(t&&window.__nativeInputs.length<50)window.__nativeInputs.push([key,t.dataset.presetId??t.dataset.testid,e.isTrusted,e.key??null]);
 },true);
 const C=CanvasRenderingContext2D.prototype, paths=new WeakMap(),rodBy=new WeakMap(),ghostBy=new WeakMap(),roundBy=new WeakMap(),arcBy=new WeakMap();
 const nearLabels=/^(A\/rad|0\.29|0|6\.3 ω\/\(rad\/s\)|ω峰=|γ = 0|ωd = ω₀|当前：)/;
 function XY(ctx,x,y){ const k=ctx.getTransform(),r=ctx.canvas.getBoundingClientRect();
   return [(k.a*x+k.c*y+k.e)*r.width/ctx.canvas.width,(k.b*x+k.d*y+k.f)*r.height/ctx.canvas.height];
 }
 function txt(ctx,v,x,y){
   const b=ctx.measureText(v),[xx,yy]=XY(ctx,x,y),[x0,y0]=XY(ctx,0,0),[x1,y1]=XY(ctx,1,1);
   const h=Number(ctx.font.match(/([\d.]+)px/)?.[1]),sx=x1-x0,sy=y1-y0;
   return {text:v,px:h*Math.abs(sy),rect:[xx-b.actualBoundingBoxLeft*sx,yy-b.actualBoundingBoxAscent*sy,
     xx+b.actualBoundingBoxRight*sx,yy+b.actualBoundingBoxDescent*sy]};
 }
 for(const key of ['fillRect','beginPath','moveTo','lineTo','stroke','roundRect','fillText','arc','fill']){
   const raw=C[key];C[key]=function(...a){
    const c=this.canvas;
    if(c?.dataset?.testid==='simulation-canvas'){
     if(key==='fillRect'&&a[0]===0&&a[1]===0&&a[2]>=300&&a[3]>=220){window.__sfCard=null;window.__sfRig=null;rodBy.delete(this);ghostBy.delete(this);roundBy.delete(this);}
     if(key==='beginPath')paths.set(this,[]);
     if(key==='moveTo'||key==='lineTo')paths.get(this)?.push(XY(this,a[0],a[1]));
     if(key==='roundRect'){const [x,y]=XY(this,a[0],a[1]),[u,v]=XY(this,a[0]+a[2],a[1]+a[3]);roundBy.set(this,[x,y,u,v]);}
     if(key==='stroke'){
      const chain=paths.get(this),p=window.__sfCard;
      if(chain?.length===2&&['#e2e8f0','#0f172a'].includes(this.strokeStyle)&&Math.hypot(chain[1][0]-chain[0][0],chain[1][1]-chain[0][1])>35)rodBy.set(this,chain);
      if(chain?.length===2&&['#f472b6','#be185d'].includes(this.strokeStyle)&&this.getLineDash().length)ghostBy.set(this,chain);
      if(p&&chain?.length===3)p.axes=chain;
      if(p&&chain?.length===163)p.vertices=chain;
     }
     if(key==='arc')arcBy.set(this,a);
     if(key==='fill'){const p=window.__sfCard,d=arcBy.get(this);if(p?.vertices&&d?.[2]===3.5)p.marker=XY(this,d[0],d[1]);}
     if(key==='fillText'){
      const v=String(a[0]);
      if(v.startsWith('理想刚性杆 · 受迫阻尼摆'))window.__sfRig={rod:rodBy.get(this),ghost:ghostBy.get(this),caption:txt(this,v,a[1],a[2])};
      if(v==='线性理论幅频响应')window.__sfCard={rect:roundBy.get(this),text:[txt(this,v,a[1],a[2])],axes:null,vertices:null,marker:null};
      else if(window.__sfCard&&nearLabels.test(v))window.__sfCard.text.push(txt(this,v,a[1],a[2]));
     }
    }
    return raw.apply(this,a);
   };
 }
}
async function drawer(p){if(await tid(p,'btn-export-studio').isVisible())await tid(p,'btn-export-studio').click();else {await tid(p,'btn-tools-menu').click();await tid(p,'btn-export-studio-menu').click();}}
async function download(p,id,file){const [d]=await Promise.all([p.waitForEvent('download'),tid(p,id).click()]);await d.saveAs(f(file));const b=fs.readFileSync(f(file));return {name:d.suggestedFilename(),file,bytes:b.length,sha256:sha(b)};}
async function print(p,ctx,file){
 await tid(p,'tab-export-svg').click();await tid(p,'svg-preview-box').locator('svg').first().waitFor({state:'visible'});
 const d=await download(p,'btn-download-svg',file+'.svg');
 const raw=fs.readFileSync(f(d.file),'utf8');assert.match(raw,/<svg[^>]*viewBox="0 0 \d+ \d+"/);
 const m=raw.match(/viewBox="0 0 (\d+) (\d+)"/),q=await ctx.newPage();
 try{
  await q.setViewportSize({width:Number(m[1]),height:Number(m[2])});await q.goto(pathToFileURL(f(d.file)).href);await settle(q);
  const native=await cap(q,file+'-native.png');
  const ink=await q.evaluate(()=>{
   const s=document.querySelector('svg'),num=(x,k)=>Number(x.getAttribute(k));
   return {text:[...s.querySelectorAll('text')].map(x=>{const a=x.getBBox();return {t:x.textContent,x:a.x,y:a.y,w:a.width,h:a.height};}),
    lines:[...s.querySelectorAll('line')].filter(x=>!x.closest('defs')).map(x=>({p:['x1','y1','x2','y2'].map(k=>num(x,k)),dash:x.getAttribute('stroke-dasharray')})),
    arcs:[...s.querySelectorAll('path')].filter(x=>!x.closest('defs')).map(x=>x.getAttribute('d')),
    circles:[...s.querySelectorAll('circle')].filter(x=>!x.closest('defs')).map(x=>['cx','cy','r'].map(k=>num(x,k)))};
  });
  return {download:d,native,ink};
 }finally{await q.close();}
}

function readNative(){
 const q=k=>document.querySelector('[data-testid="'+k+'"]'),c=q('simulation-canvas'),l=q('shm-readouts'),u=q('uplot-container');
 const getRect=b=>b?.width&&b?.height?[b.left,b.top,b.right,b.bottom]:null;
 const box=k=>getRect(q(k)?.getBoundingClientRect());
 const formula=q('fullscreen-formula')??q('right-control-panel');
 return {s:JSON.parse(c?.dataset.shmRendered??'null'),rig:window.__sfRig,card:window.__sfCard,mode:q('app-shell')?.dataset.appMode,
  dom:l&&l.dataset.sampleTime!==undefined?Number(l.dataset.sampleTime):null,
  chart:u?.dataset.lastSampleT===undefined?null:Number(u.dataset.lastSampleT),
  chartN:u?.dataset.sampleCount??null,plot:!!u?.querySelector('canvas'),channels:[u?.dataset.plotChannelA??null,u?.dataset.plotChannelB??null],
  E:q('shm-mechanicalEnergy')?.textContent??null,Q:q('shm-heatLostJ')?.textContent??null,W:q('shm-driveWorkJ')?.textContent??null,
  boxes:Object.fromEntries(['simulation-canvas','fullscreen-title','fullscreen-formula','fullscreen-controls','story-hud'].map(k=>[k,box(k)])),
  formulas:[...(formula?.querySelectorAll('.pf-katex-row')??[])].map(el=>({annotations:[...el.querySelectorAll('annotation')].map(i=>i.textContent),width:el.clientWidth,scroll:el.scrollWidth,rect:getRect(el.getBoundingClientRect())}))};
}
function overlap(a,b){return a&&b?Math.max(0,Math.min(a[2],b[2])-Math.max(a[0],b[0]))*Math.max(0,Math.min(a[3],b[3])-Math.max(a[1],b[1])):0;}
function dimensions(x){
 oracle(x.s);assert.ok(x.rig?.rod);
 const [a,b]=x.rig.rod,l=Math.hypot(b[0]-a[0],b[1]-a[1]);
 near(Math.sin(x.s.thetaRad),(b[0]-a[0])/l,.006,'actual rod horizontal component');
 near(Math.cos(x.s.thetaRad),(b[1]-a[1])/l,.006,'actual rod vertical component');
 if(x.rig.ghost){
  const [g,h]=x.rig.ghost;
  near(Math.sin(x.s.thetaLinearRad),(h[0]-g[0])/l,.006,'linear ghost horizontal component');
  near(Math.cos(x.s.thetaLinearRad),(h[1]-g[1])/l,.006,'linear ghost vertical component');
 }
 const box=x.boxes['simulation-canvas'],abs=r=>r&&[r[0]+box[0],r[1]+box[1],r[2]+box[0],r[3]+box[1]];
 const caption=abs(x.rig.caption.rect),card=abs(x.card?.rect);
 const body=abs([Math.min(a[0],b[0])-.06*l,Math.min(a[1],b[1])-.06*l,Math.max(a[0],b[0])+.06*l,Math.max(a[1],b[1])+.06*l]);
 return {rod:l,bobD:.12*l,caption,card,body,cardMin:x.card?.text?.length?Math.min(...x.card.text.map(t=>t.px)):null,
  cardInks:x.card?.text?.map(t=>({label:t.text,rect:abs(t.rect),px:t.px})),
  overlaps:Object.fromEntries(Object.entries(x.boxes).filter(([k,v])=>k!=='simulation-canvas'&&v).map(([k,v])=>[k,[overlap(caption,v),overlap(card,v),overlap(body,v)]]))};
}
async function wait(p,opts){
 await p.waitForFunction(({omega,t,min})=>{
  const q=JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.shmRendered??'null');
  return q?.mode==='forced-resonance'&&q.dampingGamma===0&&q.gravityG===9&&q.driveOmega===(omega??3)&&
   (t===undefined||Math.abs(q.t-t)<1e-9)&&(min===undefined||q.t>=min);
 },opts,{timeout:35000});
}
async function select(p){
 await p.goto(origin+'/PhysForge/?model='+model,{waitUntil:'domcontentloaded'});
 await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
 await tid(p,'preset-select').selectOption(stock);await wait(p,{t:0});await settle(p);
}
async function scopeChannel(p,id,name){
 const c=tid(p,id);
 for(let i=0;i<8&&await c.getAttribute('data-channel-key')!==name;i++)await c.click();
 assert.equal(await c.getAttribute('data-channel-key'),name);
}
async function values(p){
 const a=tid(p,'btn-toggle-formula-values');
 if(await a.isVisible()&&await a.getAttribute('aria-pressed')!=='true')await a.click();
 await settle(p);
}
async function phase(label,viewport,work){
 const r={label,viewport,input:[],errors:[],outside:[]};report.rows.push(r);
 const ctx=await browser.newContext({viewport,deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',acceptDownloads:true});
 const p=await ctx.newPage();p.setDefaultTimeout(12500);
 await p.addInitScript(install);
 await p.addInitScript({content:'window.__uRead=('+readNative.toString()+');'});
 p.on('pageerror',e=>r.errors.push(e.message));
 p.on('request',req=>{if(/^https?:/.test(req.url())&&!req.url().startsWith(origin+'/'))r.outside.push(req.url());});
 try{await work(p,r,ctx);assert.deepEqual(r.errors,[]);assert.deepEqual(r.outside,[]);r.status='TRUE_WITNESS';}
 catch(e){report.probeStops.push(label);r.status='OBSERVATION_STOP';r.err=String(e.stack??e);r.stop=await cap(p,label+'-first-stop.png').catch(()=>null);}
 finally{r.input=await p.evaluate(()=>window.__nativeInputs??[]).catch(()=>[]);save();await ctx.close();}
}
async function snap(p,n){
 const x=await p.evaluate(readNative);return {now:x,measure:dimensions(x),original:await cap(p,n)};
}
async function compact(p,r){
 await select(p);await values(p);r.before=await snap(p,'01-real-1024-workbench.png');save();
 const input=tid(p,'param-slider-driveOmega');
 const more=p.locator('[data-testid="right-control-panel"] summary').filter({hasText:'更多参数与图层'}).first();
 if(!await input.isVisible())await more.click();
 await input.scrollIntoViewIfNeeded();await settle(p);
 const range=()=>input.evaluate(e=>({attr:e.getAttribute('value'),native:e.valueAsNumber,step:e.step,label:e.parentElement.innerText}));
 r.stockRange=await range();
 await input.press('ArrowRight');await wait(p,{t:0,omega:3.005});await settle(p);
 r.detuned={s:(await p.evaluate(readNative)).s,range:await range(),png:await cap(p,'02-real-1024-detuned.png')};
 assert.equal(r.detuned.s.linearResponseDefined,1);
 const A=.8/Math.abs(9-3.005**2);
 near(r.detuned.s.linearResponseAmplitude,A,1e-8,'linear finite particular amplitude detuned only');
 assert.equal(r.detuned.range.native,3.005);
 await input.press('ArrowLeft');await wait(p,{t:0});await settle(p);r.restoredRange=await range();
 const restored=await p.evaluate(readNative);oracle(restored.s);assert.deepEqual(restored.s,r.before.now.s);
 await tid(p,'preset-select').selectOption(stock);await wait(p,{t:0});await settle(p);
 const layer=p.getByRole('checkbox',{name:'线性理论幅频响应',exact:true});
 if(!await layer.isVisible())await more.click();
 await layer.uncheck();await settle(p);
 r.hidden=await p.evaluate(readNative);assert.equal(r.hidden.card,null);assert.deepEqual(r.hidden.s,r.before.now.s);assert.deepEqual(r.hidden.rig,r.before.now.rig);
 await layer.check();await settle(p);
 r.recovered=await p.evaluate(readNative);assert.deepEqual(r.recovered.s,r.before.now.s);assert.deepEqual(r.recovered.card,r.before.now.card);
 if(r.before.measure.cardMin<10.5)report.productHolds.push('old native normal 1024 theory card type too small');
}
const advance=([x,v,W],t,h)=>{
 const d=([x,v],z)=>[v,.8*Math.cos(3*z)-9*Math.sin(x),.8*Math.cos(3*z)*v];
 const add=(r,k,s)=>r.map((x,i)=>x+s*k[i]);
 const s=[x,v,W],a=d(s,t),b=d(add(s,a,h/2),t+h/2),c=d(add(s,b,h/2),t+h/2),e=d(add(s,c,h),t+h);
 return s.map((x,i)=>x+h*(a[i]+2*b[i]+2*c[i]+e[i])/6);
};
function audit(rows){
 assert.ok(rows.length>=200);
 let t=0,s=[0,0,0],res=0,linearErr=0,bal=0,maxDiff=0,maxActual=0,maxLin=0,minP=Infinity,maxP=-Infinity,loss=0,last,turns=0;
 const clock={n:0,formulaStale:0,chartStale:0,maxDomS:0,maxChartS:0,maxShownEJ:0,maxShownWJ:0};
 for(const q of rows){
  const x=q.s;oracle(x);
  while(t+1e-13<x.t){const dt=Math.min(.0005,x.t-t);s=advance(s,t,dt);t+=dt;}
  res=Math.max(res,...s.map((y,i)=>Math.abs(y-[x.thetaRad,x.omega,x.driveWorkJ][i])));
  linearErr=Math.max(linearErr,Math.abs(x.thetaLinearRad-linear(x.t)));bal=Math.max(bal,x.energyResidual);
  maxDiff=Math.max(maxDiff,Math.abs(x.thetaRad-x.thetaLinearRad));maxActual=Math.max(maxActual,Math.abs(x.thetaRad));maxLin=Math.max(maxLin,Math.abs(x.thetaLinearRad));minP=Math.min(minP,x.drivePowerW);maxP=Math.max(maxP,x.drivePowerW);
  if(last){assert.ok(x.t>last.t);if(x.driveWorkJ<last.driveWorkJ-1e-10)loss++;if(x.omega*last.omega<0)turns++;}
  last=x;
  if(x.t>0&&q.dom!==null&&q.chart!==null){ clock.n++;const a=Math.abs(x.t-q.dom),b=Math.abs(x.t-q.chart);
   if(a>1e-9)clock.formulaStale++;if(b>1e-9)clock.chartStale++;
   clock.maxDomS=Math.max(clock.maxDomS,a);clock.maxChartS=Math.max(clock.maxChartS,b);
   if(q.E)clock.maxShownEJ=Math.max(clock.maxShownEJ,Math.abs(parseFloat(q.E)-x.mechanicalEnergy));
   if(q.W)clock.maxShownWJ=Math.max(clock.maxShownWJ,Math.abs(parseFloat(q.W)-x.driveWorkJ));
  }
  dimensions(q);
 }
 assert.ok(res<5e-6&&loss>0&&minP<0&&maxP>0&&turns>=5&&maxDiff>.04&&clock.n>=150);
 return {res,linearErr,bal,maxDiff,maxActual,maxLin,minP,maxP,signedWDecreases:loss,turns,total:rows.length,clock};
}
async function motion(p,r,ctx){
 await select(p);await values(p);
 const button=tid(p,'btn-expand-oscilloscope');if(await button.isVisible())await button.click();
 await scopeChannel(p,'scope-channel-a','mechanicalEnergy');await scopeChannel(p,'scope-channel-b','driveWorkJ');
 r.initial=await snap(p,'11-real-1280-before-motion.png');assert.ok(r.initial.now.plot);
 const frames=[],cdp=await ctx.newCDPSession(p),play=tid(p,'topbar-transport').getByTestId('btn-play-pause');
 cdp.on('Page.screencastFrame',({data,metadata,sessionId})=>{
  void cdp.send('Page.screencastFrameAck',{sessionId}).catch(()=>{});
  const b=Buffer.from(data,'base64'),n='raw/'+String(frames.length).padStart(4,'0')+'.jpg';
  fs.writeFileSync(f(n),b);frames.push({file:n,sha256:sha(b),bytes:b.length,timestamp:metadata.timestamp,viewport:[metadata.deviceWidth,metadata.deviceHeight]});
 });
 await cdp.send('Page.startScreencast',{format:'jpeg',quality:74,maxWidth:1280,maxHeight:720,everyNthFrame:2});
 try{
  await p.evaluate(()=>{
   window.__undampedTrace=[];let last=-1;const probe=window.__uRead;
   const fn=()=>{const n=probe();if(n.s?.t>last&&n.rig){last=n.s.t;window.__undampedTrace.push({...n,wall:performance.now()});}window.__uu=requestAnimationFrame(fn);};
   window.__uu=requestAnimationFrame(fn);
  });
  await play.click();await wait(p,{min:8.38});await play.click();await settle(p);
  r.held=await snap(p,'12-real-1280-undamped-held.png');
 }finally{
  await cdp.send('Page.stopScreencast').catch(()=>{});await cdp.detach().catch(()=>{});
  r.frames=frames;r.trace=await p.evaluate(()=>{cancelAnimationFrame(window.__uu);return window.__undampedTrace??[];}).catch(()=>[]);save();
 }
 assert.ok(frames.length>=100);
 const u=new Set(frames.map(f=>f.sha256)).size;assert.ok(u>=85);
 r.media={frames:frames.length,unique:u,wallDuration:frames.at(-1).timestamp-frames[0].timestamp,maxGap:Math.max(...frames.slice(1).map((a,i)=>a.timestamp-frames[i].timestamp))};
 r.audit=audit(r.trace);save();
 if(r.audit.clock.maxDomS>1e-9||r.audit.clock.maxChartS>1e-9)report.productHolds.push('undamped exact live active publication clocks stale');
 const held=r.held.now;
 near(held.dom,held.s.t,1e-9,'actual held formula');near(held.chart,held.s.t,1e-9,'actual held plot');
 const step=tid(p,'topbar-transport').getByTestId('btn-step');await step.click();await wait(p,{t:held.s.t+1/60});await settle(p);
 r.step=await p.evaluate(readNative);oracle(r.step.s);near(r.step.s.t,r.step.dom,1e-9,'actual Step formula');near(r.step.s.t,r.step.chart,1e-9,'actual Step chart');
}
async function openFull(p){
 if(!await tid(p,'btn-fullscreen-speech').isVisible())await tid(p,'btn-tools-menu').click();
 await tid(p,'btn-fullscreen-speech').click();await tid(p,'fullscreen-title').waitFor({state:'visible'});await settle(p);
}
async function story(p,r){
 await select(p);await values(p);await openFull(p);
 await tid(p,'btn-toggle-story').click();
 const hud=tid(p,'story-hud');await hud.getByRole('button',{name:/无阻尼.*线性共振奇点/}).click();await wait(p,{t:0});await settle(p);
 r.progress=(await tid(p,'story-progress').innerText()).trim();assert.equal(r.progress,'6/6');
 r.initial=await snap(p,'21-real-1024-generated-Story6.png');save();
 const play=tid(p,'fullscreen-controls').getByTestId('btn-play-pause');await play.click();await wait(p,{min:.72});await play.click();await settle(p);
 r.held=await snap(p,'22-real-1024-Story6-held.png');save();
 if(r.initial.measure.rod<150||r.initial.measure.cardMin<10.5||Object.values(r.initial.measure.overlaps).some(a=>a[1]>0||a[2]>0))
  report.productHolds.push('old generated Story6 compact teaching frame/card needs independent visual');
 await tid(p,'btn-toggle-story').click();await hud.waitFor({state:'detached'});await tid(p,'btn-exit-fullscreen-speech').click();await settle(p);
 r.returned=await p.evaluate(readNative);assert.deepEqual(r.returned.s,r.held.now.s);
}
async function uhd(p,r){
 await select(p);await openFull(p);r.initial=await snap(p,'31-real-3840-direct-fullscreen.png');
 assert.equal(r.initial.now.mode,'stage');
}
async function exports(p,r,ctx){
 await select(p);await drawer(p);await tid(p,'tab-export-media').click();
 r.userScene=await download(p,'btn-export-preset-json','undamped-user-scene.json');
 for(const [k,v] of Object.entries(settings))assert.equal(JSON.parse(fs.readFileSync(f(r.userScene.file),'utf8')).params[k],v);
 r.s0=(await p.evaluate(readNative)).s;
 r.start=await print(p,ctx,'41-real-undamped-angle0-worksheet');save();
 await tid(p,'btn-close-export-studio').click();
 const step=tid(p,'topbar-transport').getByTestId('btn-step');
 for(let i=1;i<=60;i++){await step.press('Enter');await wait(p,{t:i/60});}
 r.s1=(await p.evaluate(readNative)).s;oracle(r.s1);
 await drawer(p);r.t1=await print(p,ctx,'42-real-undamped-t1-worksheet');save();
 if(r.start.ink.arcs.length||r.t1.ink.text.some(x=>x.t.includes('\\')))report.productHolds.push('legacy printed zero/geometric-angle/TeX label witness');
}
try{
 assert.equal(git('diff','--name-only',base,'HEAD','--','apps','packages','simulations').split('\n').filter(x=>x&&!x.includes('/evidence/')).length,0);
 const pp=['apps/web/src/components/SimulationStage.tsx','apps/web/src/components/RightControlPanel.tsx','apps/singlefile-exporter/src/SingleFileApp.tsx',
  'simulations/mech-shm-resonance/engine.ts','simulations/mech-shm-resonance/plugin.ts','simulations/mech-shm-resonance/presets.ts'];
 report.blobs=Object.fromEntries(pp.map(x=>[x,git('rev-parse','HEAD:'+x)]));
 const walk=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(x=>{const n=path.join(d,x.name);return x.isDirectory()?walk(n):[path.relative(dist,n)];});
 const rows=walk(dist).sort().map(x=>[x,sha(fs.readFileSync(path.join(dist,x)))]);
 report.dist={files:rows.length,manifest:sha(JSON.stringify(rows)),index:sha(fs.readFileSync(path.join(dist,'index.html')))};
 const h=await startDistServer();server=h.server;origin=h.origin;browser=await launchBrowser();report.browser=browser.version();save();
 await phase('compact-workbench',{width:1024,height:576},compact);
 await phase('real-motion-and-finite-time-physical-oracle',{width:1280,height:720},motion);
 await phase('generated-story6',{width:1024,height:576},story);
 await phase('direct-UHD',{width:3840,height:2160},uhd);
 await phase('actual-printed-worksheet-preimage',{width:1280,height:720},exports);
}catch(e){report.probeStops.push('init');report.initFailure=String(e.stack??e);}
finally{
 report.status=report.probeStops.length?'PARTIAL_WITH_PROBE_STOP':'ACTUAL_NATIVE_BASELINE_MAY_CONTAIN_PRODUCT_HOLDS';
 save();await browser?.close();if(server)await new Promise(r=>server.close(r));
 console.log(JSON.stringify({scopes:report.rows.map(x=>[x.label,x.status,x.err]),productHolds:report.productHolds}));
 if(report.probeStops.length)process.exitCode=1;
}
