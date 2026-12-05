import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const base='ec1903268719b2f3cf4bea70be2df315543bfff0',staged='78eab1d659cc99bd12e428705a1d2be935153bd6';
const model='mech-shm-resonance',stock='damped-phase-spiral';
const dir=path.resolve('artifacts/v4-m11-damped-native-r1'),dist=path.resolve('apps/web/dist');
const f=n=>path.join(dir,n),scene=f('damped-user-scene.json'),html=f('damped-real-file.html');
const git=(...q)=>execFileSync('git',q,{encoding:'utf8'}).trim();
const sha=q=>createHash('sha256').update(q).digest('hex');
const near=(x,y,e,l)=>assert.ok(Number.isFinite(x)&&Math.abs(x-y)<e,l+': '+x+' vs '+y);
const tid=(p,k)=>p.getByTestId(k);
fs.mkdirSync(f('raw'),{recursive:true});
const report={source:git('rev-parse','HEAD'),base,staged,run:process.env.GITHUB_RUN_ID,
 scope:'only exact M11 damped-phase-spiral; no other stock tested here; representative finite observation, not a stop/strict admission',
 reusedDirected:[47119412706,15727461890],reusedNative:[47464359519,15906934344],phases:[],holds:[]};
const save=()=>fs.writeFileSync(f('report.json'),JSON.stringify(report,null,2)+'\n');
const cap=async(p,file)=>{const b=await p.screenshot({path:f(file)});return {file,bytes:b.length,sha256:sha(b)};};
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const p0={mode:'damped-free',lengthL:1,gravityG:9.8,massM:1,initialAngleDeg:45,dampingGamma:.25,driveAccelAmp:0,driveOmega:3};
const e0=9.8*(1-Math.cos(Math.PI/4));
const difference=(a,b)=>Math.max(...a.map((q,i)=>Math.abs(q-b[i])));
function oracle(s){
 assert.ok(s);for(const [k,v] of Object.entries(p0))assert.equal(s[k],v,k+' exact stock');
 near(s.mechanicalEnergy,.5*s.omega*s.omega+9.8*(1-Math.cos(s.thetaRad)),1e-9,'independent mechanical energy');
 near(s.mechanicalEnergy+s.heatLostJ,e0,8e-8,'free damping work-energy balance');
 near(s.dissipationPowerW,.5*s.omega*s.omega,1e-10,'physical damping power');
 assert.equal(s.driveWorkJ,0);assert.equal(s.drivePowerW,0);assert.ok(s.heatLostJ>=0);
}
const evolve=(a,dt)=>{
 const d=([x,v])=>[v,-.5*v-9.8*Math.sin(x),.5*v*v],add=(a,b,h)=>a.map((q,i)=>q+h*b[i]);
 const b=d(a),c=d(add(a,b,dt/2)),e=d(add(a,c,dt/2)),f=d(add(a,e,dt));
 return a.map((x,i)=>x+dt*(b[i]+2*c[i]+2*e[i]+f[i])/6);
};
function traceMetric(rows){
 assert.ok(rows.length>=120);
 let q=[Math.PI/4,0,0],t=0,n=0,err=0,bal=0,last=null;
 const turns=[],crossings=[];
 for(const r of rows){
  const s=r.s;oracle(s);
  while(t+1e-13<s.t){const h=Math.min(.0005,s.t-t);q=evolve(q,h);t+=h;}
  err=Math.max(err,difference(q,[s.thetaRad,s.omega,s.heatLostJ]));
  bal=Math.max(bal,Math.abs(s.energyResidual));
  if(last){
   assert.ok(s.t>last.t&&s.heatLostJ+1e-9>=last.heatLostJ&&s.mechanicalEnergy<=last.mechanicalEnergy+1e-9);
   if(last.omega*s.omega<0)turns.push({before:last.t,after:s.t,theta:Math.abs(last.omega)<Math.abs(s.omega)?last.thetaDeg:s.thetaDeg});
   if(last.thetaRad<0&&s.thetaRad>0)crossings.push({before:last.t,after:s.t});
  }
  if(r.paint?.rod){const z=r.paint.rod.map(x=>x.slice(0,2)),[a,b]=z,l=Math.hypot(b[0]-a[0],b[1]-a[1]);n++;
   near((b[0]-a[0])/l,Math.sin(s.thetaRad),.006,'real Canvas rod sin θ');near((b[1]-a[1])/l,Math.cos(s.thetaRad),.006,'real Canvas rod cos θ');}
  last=s;
 }
 assert.ok(err<8e-7&&crossings.length>=3&&turns.length>=5&&n>=120);
 const magnitudes=[45,...turns.map(x=>Math.abs(x.theta))];
 assert.ok(magnitudes.every((v,i)=>!i||v<magnitudes[i-1]));
 return {independentMaxStateAbsError:err,maxBalanceJ:bal,turns,crossings,realRodStates:n,energyInitialJ:e0,energyLastJ:last.mechanicalEnergy,heatLastJ:last.heatLostJ,lastOmega:last.omega};
}
let browser,server,origin;
function install(){
 window.__dampInput=[]; window.__dampPaint=null; window.__dampPhase=null;
 for(const k of ['click','keydown','pointerdown','pointerup','change'])document.addEventListener(k,e=>{
   const d=e.target.closest?.('[data-testid]')?.dataset.testid??e.target.closest?.('button')?.textContent?.trim();
   if(d&&window.__dampInput.length<250)window.__dampInput.push([k,d,e.isTrusted,e.key??null]);
 },true);
 const C=CanvasRenderingContext2D.prototype,orig={};
 const watched=c=>c?.dataset?.testid==='simulation-canvas'||c?.dataset?.testid==='sf-canvas';
 const chart=c=>c?.getAttribute('aria-label')?.startsWith('实时相图轨迹');
 const pathBy=new WeakMap(),actualRod=new WeakMap();
 function xy(c,x,y){const t=c.getTransform(),b=c.canvas.getBoundingClientRect();return [(t.a*x+t.c*y+t.e)*b.width/c.canvas.width,(t.b*x+t.d*y+t.f)*b.height/c.canvas.height];}
 for(const key of ['beginPath','moveTo','lineTo','stroke','fillRect','fillText']){
  orig[key]=C[key];C[key]=function(...a){
   const c=this.canvas,m=watched(c),lab=chart(c);
   if(m||lab){
    if(key==='beginPath')pathBy.set(this,[]);
    if(key==='moveTo'||key==='lineTo')pathBy.get(this)?.push(xy(this,a[0],a[1]));
    const pts=pathBy.get(this);
    if(key==='fillRect'&&lab&&a[0]===0&&a[1]===0)window.__dampPhase={segments:[],labels:[],aria:c.getAttribute('aria-label')};
    if(key==='stroke'&&pts?.length===2){
     if(m&&['#e2e8f0','#0f172a'].includes(this.strokeStyle)&&this.lineWidth>=2&&this.lineWidth<4.01&&Math.hypot(pts[1][0]-pts[0][0],pts[1][1]-pts[0][1])>35)actualRod.set(this,pts);
     if(lab&&window.__dampPhase&&Math.abs(this.lineWidth-2.2)<1e-3)window.__dampPhase.segments.push({p:pts,stroke:this.strokeStyle});
    }
    if(key==='fillText'&&m&&String(a[0]).startsWith('理想刚性杆 · 阻尼自由摆')){
     const b=this.measureText(a[0]),[x,y]=xy(this,a[1],a[2]),s=c.getBoundingClientRect();
     window.__dampPaint={rod:actualRod.get(this)??null,caption:{x:x-b.actualBoundingBoxLeft,r:x+b.actualBoundingBoxRight,y:y-b.actualBoundingBoxAscent,b:y+b.actualBoundingBoxDescent,font:this.font},canvas:{left:s.left,right:s.right,top:s.top,bottom:s.bottom}};
    }
    if(key==='fillText'&&lab&&window.__dampPhase)window.__dampPhase.labels.push({t:String(a[0]),font:this.font});
   }
   return orig[key].apply(this,a);
  };
 }
}
async function phase(name,viewport,fn,offline=false){
 const row={name,viewport,errors:[],outside:[]};report.phases.push(row);
 const ctx=await browser.newContext({viewport,deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',acceptDownloads:true,offline});
 const p=await ctx.newPage();p.setDefaultTimeout(13500);await p.addInitScript(install);await p.addInitScript({content:'window.__readDamped=('+nativeInfo.toString()+');'});
 p.on('pageerror',e=>row.errors.push(e.message));p.on('request',r=>{if(/^https?:/.test(r.url())&&(offline||!r.url().startsWith(origin+'/')))row.outside.push(r.url());});
 try{await fn(p,row,ctx);assert.deepEqual(row.errors,[]);assert.deepEqual(row.outside,[]);row.status='WITNESS_RECORDED';}
 catch(e){row.status='OBSERVED_HARNESS_OR_ASSERTION_STOP';row.error=String(e.stack??e);report.holds.push(name);row.originalStop=await cap(p,name+'-first-stop.png').catch(()=>null);}
 finally{row.input=await p.evaluate(()=>window.__dampInput).catch(()=>[]);save();await ctx.close();}
}
async function wait(p,q,name='simulation-canvas'){
 await p.waitForFunction(({q,name})=>{
  const x=JSON.parse(document.querySelector('[data-testid="'+name+'"]')?.dataset.shmRendered??'null');
  return x?.mode==='damped-free'&&x.initialAngleDeg===45&&x.dampingGamma===.25&&(q.t===undefined||Math.abs(x.t-q.t)<1e-9)&&(q.min===undefined||x.t>=q.min);
 },{q,name});
}
const read=(p,k='simulation-canvas')=>tid(p,k).evaluate(c=>JSON.parse(c.dataset.shmRendered??'null'));
async function select(p){
 await p.goto(origin+'/PhysForge/?model='+model,{waitUntil:'domcontentloaded'});await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
 await tid(p,'preset-select').selectOption(stock);await wait(p,{t:0});await settle(p);oracle(await read(p));
}
function nativeInfo(){
 const q=k=>document.querySelector('[data-testid="'+k+'"]'),c=q('simulation-canvas')??q('sf-canvas'),lab=q('shm-readouts')??q('sf-shm-readouts'),u=q('uplot-container');
 const obs=k=>(q('shm-'+k)??q('sf-shm-'+k))?.textContent??null;
 const box=k=>{const r=q(k)?.getBoundingClientRect();return r&&r.width&&r.height?[r.left,r.top,r.right,r.bottom]:null;};
 const formula=q('fullscreen-formula')??document.querySelector('[data-formula-id="pendulum-energy"]');
 return {s:JSON.parse(c?.dataset.shmRendered??'null'),paint:window.__dampPaint,
  dom:lab?Number(lab.dataset.sampleTime):null,plot:u?.dataset?.lastSampleT===undefined?null:Number(u.dataset.lastSampleT),n:u?.dataset?.sampleCount??null,
  channels:[u?.dataset.plotChannelA??null,u?.dataset.plotChannelB??null],plotCanvas:!!u?.querySelector('canvas'),
  E:obs('mechanicalEnergy'),Q:obs('heatLostJ'),W:obs('driveWorkJ'),omega:obs('omega'),theta:obs('thetaDeg'),
  formulas:[...(formula?.querySelectorAll('.pf-katex-row')??[])].map(x=>({a:[...x.querySelectorAll('annotation')].map(z=>z.textContent),width:x.clientWidth,scroll:x.scrollWidth})),
  boxes:Object.fromEntries(['fullscreen-title','fullscreen-formula','fullscreen-controls','story-hud'].map(x=>[x,box(x)]))};
}
const shot=async(p,r,k,file)=>{const x=await p.evaluate(nativeInfo);oracle(x.s);r[k]={...x,original:await cap(p,file)};save();return r[k];};
async function values(p){
 const x=tid(p,'btn-toggle-formula-values');if(await x.getAttribute('aria-pressed')!=='true')await x.click();await settle(p);
}
async function channel(p,id,name){
 const h=tid(p,id);for(let k=0;k<7&&await h.getAttribute('data-channel-key')!==name;k++)await h.click();assert.equal(await h.getAttribute('data-channel-key'),name);
}
async function clocks(p,r,ctx){
 await select(p);await values(p);
 const unfold=tid(p,'btn-expand-oscilloscope');if(await unfold.isVisible())await unfold.click();
 await channel(p,'scope-channel-a','mechanicalEnergy');await channel(p,'scope-channel-b','heatLostJ');
 const t=tid(p,'topbar-transport'),play=t.getByTestId('btn-play-pause');
 await shot(p,r,'before','01-real-stock-start-workbench.png');
 const cdp=await ctx.newCDPSession(p),frames=[];
 cdp.on('Page.screencastFrame',({data,metadata,sessionId})=>{
  void cdp.send('Page.screencastFrameAck',{sessionId}).catch(()=>{});
  const b=Buffer.from(data,'base64'),file='raw/'+String(frames.length).padStart(4,'0')+'.jpg';
  fs.writeFileSync(f(file),b);frames.push({file,timestamp:metadata.timestamp,sha256:sha(b),bytes:b.length,viewport:[metadata.deviceWidth,metadata.deviceHeight]});
 });
 await cdp.send('Page.startScreencast',{format:'jpeg',quality:78,maxWidth:1280,maxHeight:720,everyNthFrame:2});
 try{
  await p.evaluate(()=>{
   cancelAnimationFrame(window.__dampRaf);
   const probe=window.__readDamped; window.__dampFlow=[];let last=-1;
   const fn=()=>{const x=probe();if(x.s&&x.s.t>last){last=x.s.t;window.__dampFlow.push({...x,wall:performance.now()});}window.__dampRaf=requestAnimationFrame(fn);};
   window.__dampRaf=requestAnimationFrame(fn);
  });
  await play.click();await wait(p,{min:6.25});await play.click();await settle(p);
 }finally{
  await cdp.send('Page.stopScreencast').catch(()=>{});
  await cdp.detach().catch(()=>{});
  r.frames=frames;r.rows=await p.evaluate(()=>{cancelAnimationFrame(window.__dampRaf);return window.__dampFlow??[];}).catch(()=>[]);
  save();
 }
 r.master=traceMetric(r.rows);
 assert.ok(frames.length>=90&&new Set(frames.map(x=>x.sha256)).size>=85);
 const ts=frames.map(x=>x.timestamp).filter(Number.isFinite);
 r.native={n:frames.length,unique:new Set(frames.map(x=>x.sha256)).size,first:ts[0],last:ts.at(-1),maxWallGapS:Math.max(...ts.slice(1).map((x,i)=>x-ts[i]))};
 const clocks=r.rows.filter(x=>x.s.t>0&&x.dom!==null&&x.plot!==null);
 assert.ok(clocks.length>=100);
 r.clock={n:clocks.length,domStale:clocks.filter(x=>Math.abs(x.dom-x.s.t)>1e-9).length,plotStale:clocks.filter(x=>Math.abs(x.plot-x.s.t)>1e-9).length,
  maxDOMSeconds:Math.max(...clocks.map(x=>Math.abs(x.dom-x.s.t))),maxPlotSeconds:Math.max(...clocks.map(x=>Math.abs(x.plot-x.s.t))),
  maxShownEErrorJ:Math.max(...clocks.filter(x=>x.E!==null).map(x=>Math.abs(parseFloat(x.E)-x.s.mechanicalEnergy))),
  maxShownQErrorJ:Math.max(...clocks.filter(x=>x.Q!==null).map(x=>Math.abs(parseFloat(x.Q)-x.s.heatLostJ)))};
 const state=await shot(p,r,'final','02-actual-damped-pause-after-native-run.png');
 await p.waitForFunction(v=>Math.abs(Number(document.querySelector('[data-testid=shm-readouts]')?.dataset.sampleTime)-v)<1e-9&&Math.abs(Number(document.querySelector('[data-testid=uplot-container]')?.dataset.lastSampleT)-v)<1e-9,state.s.t);
 await p.waitForTimeout(100);assert.deepEqual(await read(p),state.s);
 await t.getByTestId('btn-step').press('Enter');await wait(p,{t:state.s.t+1/60});await settle(p);
 r.heldStep=await p.evaluate(nativeInfo);oracle(r.heldStep.s);
 near(r.heldStep.s.t,r.heldStep.dom,1e-9,'paused Step formula/Canvas');near(r.heldStep.s.t,r.heldStep.plot,1e-9,'paused Step uPlot/Canvas');
 await tid(p,'btn-tools-menu').click();await tid(p,'btn-analysis-lab-menu').click();
 const lab=tid(p,'analysis-lab-drawer');await lab.waitFor();
 await tid(p,'tab-lab-phase').click();
 const axes=lab.getByRole('combobox');assert.equal(await axes.count(),2);
 r.defaultPhaseAxes=[await axes.nth(0).inputValue(),await axes.nth(1).inputValue()];
 await axes.nth(0).selectOption('thetaRad');await axes.nth(1).selectOption('omega');
 const ca=lab.locator('canvas[aria-label^="实时相图轨迹"]');await ca.waitFor();await settle(p);
 r.phase=await p.evaluate(()=>window.__dampPhase);
 assert.ok(r.phase?.segments?.length>=150,JSON.stringify(r.phase?.labels));
 assert.ok(r.phase.labels.some(q=>q.t.includes('摆角 θ')&&q.t.includes('(rad)'))&&r.phase.labels.some(q=>q.t.includes('角速度 ω')&&q.t.includes('(rad/s)')));
 r.phaseHoverStart=await ca.boundingBox();r.phaseImage=await cap(p,'03-real-lab-theta-omega-phase-spiral.png');save();
 const a=r.phase.segments[0].p[0];await p.mouse.move(r.phaseHoverStart.x+a[0],r.phaseHoverStart.y+a[1]);await settle(p);
 r.phaseHover=await p.evaluate(nativeInfo);r.phaseHoverImage=await cap(p,'04-real-lab-phase-outer-start-hover.png');save();
 await tid(p,'btn-close-analysis-lab').click();
}
function cuts(x){
 const p=x.paint,can=p?.canvas;if(!p?.rod||!can)return null;
 const [a,b]=p.rod.map(q=>[q[0]+can.left,q[1]+can.top]),len=Math.hypot(a[0]-b[0],a[1]-b[1]),r=Math.max(4,len*.06);
 const bob=[b[0]-r,b[1]-r,b[0]+r,b[1]+r],lab=[p.caption.x+can.left,p.caption.y+can.top,p.caption.r+can.left,p.caption.b+can.top];
 const ov=(u,v)=>v?Math.max(0,Math.min(u[2],v[2])-Math.max(u[0],v[0]))*Math.max(0,Math.min(u[3],v[3])-Math.max(u[1],v[1])):0;
 return {len,a,b,bob,lab,bodyOnCanvas:bob[0]>=can.left&&bob[1]>=can.top&&bob[2]<=can.right&&bob[3]<=can.bottom,
 overlap:Object.fromEntries(Object.entries(x.boxes).map(([k,v])=>[k,{label:ov(lab,v),bob:ov(bob,v)}]))};
}
async function story(p,r){
 await select(p);await values(p);
 if(!await tid(p,'btn-fullscreen-speech').isVisible())await tid(p,'btn-tools-menu').click();
 await tid(p,'btn-fullscreen-speech').click();await tid(p,'btn-toggle-story').click();
 const hud=tid(p,'story-hud');
 await hud.getByRole('button',{name:/阻尼单摆与相空间螺线收敛/}).click();await wait(p,{t:0});await settle(p);
 r.beat=(await tid(p,'story-progress').innerText()).trim();assert.equal(r.beat,'3/6');
 const a=await shot(p,r,'start','11-real-compact-Story3-initial.png');a.cuts=cuts(a);save();
 const play=tid(p,'fullscreen-controls').getByTestId('btn-play-pause');
 for(const [k,t,n] of [['cross',.52,'12-real-compact-Story3-crossing.png'],['left',1,'13-real-compact-Story3-first-return.png']]){
  await play.click();await wait(p,{min:t});await play.click();await settle(p);const z=await shot(p,r,k,n);z.cuts=cuts(z);save();
 }
 await tid(p,'btn-toggle-story').click();await hud.waitFor({state:'detached'});await tid(p,'btn-exit-fullscreen-speech').click();await settle(p);
 r.return={s:await read(p),id:await tid(p,'preset-select').inputValue()};assert.deepEqual(r.return.s,r.left.s);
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
async function exports(p,r,ctx){
 await select(p);await drawer(p);await tid(p,'tab-export-media').click();
 r.scene=await download(p,'btn-export-preset-json','damped-user-scene.json');for(const [k,v] of Object.entries(p0))assert.equal(JSON.parse(fs.readFileSync(scene,'utf8')).params[k],v);
 r.initialState=await read(p);r.initial=await print(p,ctx,'21-actual-damped-start-worksheet');save();
 await tid(p,'btn-close-export-studio').click();
 const step=tid(p,'topbar-transport').getByTestId('btn-step');let a=[Math.PI/4,0,0],x=0,best=[0,Math.PI/4];
 for(let n=1;n<=43;n++){const goal=n/60;while(x+1e-13<goal){const h=Math.min(.0005,goal-x);a=evolve(a,h);x+=h;}if(Math.abs(a[0])<best[1])best=[n,Math.abs(a[0])];}
 for(let n=1;n<=best[0];n++){await step.press('Enter');await wait(p,{t:n/60});}
 r.nearZero=await read(p);oracle(r.nearZero);await drawer(p);r.nearPrint=await print(p,ctx,'22-actual-damped-near-crossing-worksheet');save();
}
async function file(p,r){
 const inb=fs.readFileSync(scene);execFileSync('node',['apps/singlefile-exporter/export.mjs','--preset-file',scene,'--out',html],{encoding:'utf8',stdio:'pipe',timeout:120000});
 const b=fs.readFileSync(html);r.file={bytes:b.length,sha256:sha(b),sceneSha256:sha(inb)};save();
 await p.goto(pathToFileURL(html).href);assert.equal(new URL(p.url()).protocol,'file:');await wait(p,{t:0},'sf-canvas');await settle(p);
 const t=tid(p,'sf-shm-readouts');await t.scrollIntoViewIfNeeded();
 r.initial=await shot(p,r,'initial','31-real-file-origin-damped-t0.png');
 const s=p.getByRole('button',{name:'单步',exact:true});for(let i=1;i<=12;i++){await s.press('Enter');await wait(p,{t:i/60},'sf-canvas');}
 await t.scrollIntoViewIfNeeded();await settle(p);const a=await shot(p,r,'after','32-real-file-origin-damped-positive-heat.png');
 assert.ok(a.s.heatLostJ>0&&parseFloat(a.Q)>0&&parseFloat(a.E)<e0);near(a.s.t,a.dom,1e-9,'true offline held readouts');
 await p.getByRole('button',{name:'复位',exact:true}).click();await wait(p,{t:0},'sf-canvas');await settle(p);assert.deepEqual(await read(p,'sf-canvas'),r.initial.s);
}
try{
 assert.equal(git('rev-parse','HEAD:apps/web/src/components/SimulationStage.tsx'),staged);
 assert.equal(git('diff','--name-only',base,'HEAD','--','apps','packages'),'');
 assert.equal(git('diff','--name-only',base,'HEAD','--','simulations').split('\n').filter(x=>x&&!x.includes('/evidence/')).length,0);
 const pp=['apps/web/src/components/SimulationStage.tsx','apps/web/src/components/AnalysisLabDrawer.tsx','apps/singlefile-exporter/src/SingleFileApp.tsx','simulations/mech-shm-resonance/engine.ts','simulations/mech-shm-resonance/plugin.ts','simulations/mech-shm-resonance/presets.ts'];
 report.blobs=Object.fromEntries(pp.map(x=>[x,git('rev-parse','HEAD:'+x)]));
 const walk=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(x=>{const n=path.join(d,x.name);return x.isDirectory()?walk(n):[path.relative(dist,n)];});
 const rows=walk(dist).sort().map(x=>[x,sha(fs.readFileSync(path.join(dist,x)))]);
 report.dist={files:rows.length,manifest:sha(JSON.stringify(rows)),index:sha(fs.readFileSync(path.join(dist,'index.html')))};
 const host=await startDistServer();server=host.server;origin=host.origin;browser=await launchBrowser();report.browser=browser.version();save();
 await phase('true-native-continuous-damped-and-real-Lab',{width:1280,height:720},clocks);
 await phase('real-generated-stock-Story3-compact',{width:1024,height:576},story);
 await phase('actual-damped-worksheet-and-user-scene',{width:1280,height:720},exports);
 await phase('actual-file-origin-dynamic-damping',{width:1280,height:800},file,true);
}catch(e){report.failure=String(e.stack??e);report.holds.push('init');}
finally{
 report.status=report.holds.length?'REAL_BASELINE_PARTIAL':'WITNESSES_READY_FOR_READBACK_NOT_STRICT';
 save();await browser?.close();if(server)await new Promise(r=>server.close(r));
 console.log(JSON.stringify(report.phases.map(x=>[x.name,x.status,x.error??null])));
 if(report.holds.length)process.exitCode=1;
}
