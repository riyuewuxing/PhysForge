import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const base='be7e6a9c60fed9f997e24d0d19cba1defe92b7dd',stock='undamped-resonance',model='mech-shm-resonance';
const dir=path.resolve('artifacts/v4-m11-undamped-caption-r3'),f=n=>path.join(dir,n),dist=path.resolve('apps/web/dist');
const sha=b=>createHash('sha256').update(b).digest('hex'),git=(...q)=>execFileSync('git',q,{encoding:'utf8'}).trim();
const cap=async(p,n)=>{const b=await p.screenshot({path:f(n)});return {file:n,sha256:sha(b),bytes:b.length};};
const tid=(p,k)=>p.getByTestId(k);
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const settings={mode:'forced-resonance',lengthL:1,gravityG:9,massM:1,initialAngleDeg:0,dampingGamma:0,driveAccelAmp:.8,driveOmega:3};
const report={source:git('rev-parse','HEAD'),base,run:process.env.GITHUB_RUN_ID,scope:'one true 1024 generated Story6 still for exact rod caption only; no clock, print, file, motion or matrix replay',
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
 const nearLabels=/^(线性模型：|θlin =|实际摆角由非线性方程积分|A\/rad|0\.29|0|6\.3 ω\/\(rad\/s\)|ω峰=|γ = 0|ωd = ω₀|当前：)/;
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
    if(c?.dataset?.testid==='simulation-canvas'||c?.dataset?.testid==='sf-canvas'){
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
      if(v.startsWith('理想刚性杆 · '))window.__sfRig={rod:rodBy.get(this),ghost:ghostBy.get(this),caption:txt(this,v,a[1],a[2])};
      if(v==='线性理论幅频响应')window.__sfCard={rect:roundBy.get(this),text:[txt(this,v,a[1],a[2])],axes:null,vertices:null,marker:null};
      else if(window.__sfCard&&nearLabels.test(v))window.__sfCard.text.push(txt(this,v,a[1],a[2]));
     }
    }
    return raw.apply(this,a);
   };
 }
}
function readNative(){
 const q=k=>document.querySelector('[data-testid="'+k+'"]'),c=q('simulation-canvas')??q('sf-canvas'),l=q('shm-readouts')??q('sf-shm-readouts'),u=q('uplot-container');
 const getRect=b=>b?.width&&b?.height?[b.left,b.top,b.right,b.bottom]:null;
 const box=k=>getRect(q(k)?.getBoundingClientRect());
 const formula=q('fullscreen-formula')??q('right-control-panel');
 return {s:JSON.parse(c?.dataset.shmRendered??'null'),rig:window.__sfRig,card:window.__sfCard,mode:q('app-shell')?.dataset.appMode,
  dom:l&&l.dataset.sampleTime!==undefined?Number(l.dataset.sampleTime):null,
  chart:u?.dataset.lastSampleT===undefined?null:Number(u.dataset.lastSampleT),
  chartN:u?.dataset.sampleCount??null,plot:!!u?.querySelector('canvas'),channels:[u?.dataset.plotChannelA??null,u?.dataset.plotChannelB??null],
  E:q('shm-mechanicalEnergy')?.textContent??null,Q:q('shm-heatLostJ')?.textContent??null,W:q('shm-driveWorkJ')?.textContent??null,
  boxes:Object.fromEntries(['simulation-canvas','sf-canvas','sf-parameter-panel','fullscreen-title','fullscreen-formula','fullscreen-controls','story-hud'].map(k=>[k,box(k)])),
  selectedOffline:[...document.querySelectorAll('[data-preset-id]')].filter(x=>x.style.borderColor==='var(--pf-accent)').map(x=>x.dataset.presetId),
  fileRole:document.querySelector('main')?.dataset.layout,offline:!navigator.onLine,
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
 const box=x.boxes['simulation-canvas']??x.boxes['sf-canvas'],abs=r=>r&&[r[0]+box[0],r[1]+box[1],r[2]+box[0],r[3]+box[1]];
 const caption=abs(x.rig.caption.rect),card=abs(x.card?.rect);
 const body=abs([Math.min(a[0],b[0])-.06*l,Math.min(a[1],b[1])-.06*l,Math.max(a[0],b[0])+.06*l,Math.max(a[1],b[1])+.06*l]);
 return {rod:l,bobD:.12*l,caption,card,body,cardMin:x.card?.text?.length?Math.min(...x.card.text.map(t=>t.px)):null,
  cardInks:x.card?.text?.map(t=>({label:t.text,rect:abs(t.rect),px:t.px})),
  overlaps:Object.fromEntries(Object.entries(x.boxes).filter(([k,v])=>k!=='simulation-canvas'&&k!=='sf-canvas'&&v).map(([k,v])=>[k,[overlap(caption,v),overlap(card,v),overlap(body,v)]]))};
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
async function phase(label,viewport,work,offline=false){
 const r={label,viewport,input:[],errors:[],outside:[]};report.rows.push(r);
 const ctx=await browser.newContext({viewport,deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',acceptDownloads:true,offline});
 const p=await ctx.newPage();p.setDefaultTimeout(12500);
 await p.addInitScript(install);
 await p.addInitScript({content:'window.__uRead=('+readNative.toString()+');'});
 p.on('pageerror',e=>r.errors.push(e.message));
 p.on('request',req=>{if(/^https?:/.test(req.url())&&(offline||!req.url().startsWith(origin+'/')))r.outside.push(req.url());});
 try{await work(p,r,ctx);assert.deepEqual(r.errors,[]);assert.deepEqual(r.outside,[]);r.status='TRUE_WITNESS';}
 catch(e){report.probeStops.push(label);r.status='OBSERVATION_STOP';r.err=String(e.stack??e);r.stop=await cap(p,label+'-first-stop.png').catch(()=>null);}
 finally{r.input=await p.evaluate(()=>window.__nativeInputs??[]).catch(()=>[]);save();await ctx.close();}
}
async function snap(p,n){
 const x=await p.evaluate(readNative);return {now:x,measure:dimensions(x),original:await cap(p,n)};
}


const baseR2='8b96283487626c8c5292d152e75dfd0eed02426c';
const modelDir='simulations/mech-shm-resonance/';
const oldPath=path.resolve('root-story6-before/report.json');
const old=JSON.parse(fs.readFileSync(oldPath,'utf8')).rows.find(x=>x.label==='actual-Story6-1024').initial;
try{
 assert.deepEqual(git('diff','--name-only',baseR2,'HEAD','--','apps','packages','simulations').split('\n').filter(x=>x&&!x.includes('/evidence/')),
  [modelDir+'plugin.ts',modelDir+'undampedPrint.test.ts']);
 const stage='apps/web/src/components/SimulationStage.tsx';
 report.blobs={[stage]:git('rev-parse','HEAD:'+stage),plugin:git('rev-parse','HEAD:'+modelDir+'plugin.ts')};
 assert.equal(report.blobs[stage],'89afca1c4991b5a066dd61509c96a44a26e6e25a');
 assert.equal(report.blobs.plugin,'9c8d44f8e84a35fde0d2ebe785fffa009cb54333');
 const walk=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(x=>{const n=path.join(d,x.name);return x.isDirectory()?walk(n):[path.relative(dist,n)];});
 const files=walk(dist).sort().map(n=>[n,sha(fs.readFileSync(path.join(dist,n)))]);
 report.dist={files:files.length,manifest:sha(JSON.stringify(files)),index:sha(fs.readFileSync(path.join(dist,'index.html')))};
 const host=await startDistServer();server=host.server;origin=host.origin;browser=await launchBrowser();report.browser=browser.version();save();
 await phase('true-compact-Story6-rod-caption',{width:1024,height:576},async(p,row)=>{
  await select(p);await values(p);
  if(!await tid(p,'btn-fullscreen-speech').isVisible())await tid(p,'btn-tools-menu').click();
  await tid(p,'btn-fullscreen-speech').click();
  await tid(p,'btn-toggle-story').click();
  await tid(p,'story-hud').getByRole('button',{name:/无阻尼.*线性共振奇点/}).click();
  await wait(p,{t:0});await settle(p);
  row.progress=(await tid(p,'story-progress').innerText()).trim();assert.equal(row.progress,'6/6');
  row.candidate=await snap(p,'81-true-1024-Story6-undamped-rod-caption.png');save();
  const current=row.candidate;
  assert.equal(current.now.rig.caption.text,'理想刚性杆 · 无阻受迫摆');
  assert.equal(current.now.s.t,0);assert.equal(current.now.s.dampingGamma,0);assert.equal(current.now.s.linearResponseDefined,0);
  assert.deepEqual(current.now.s,old.now.s);
  assert.deepEqual(current.now.rig.rod,old.now.rig.rod);
  assert.deepEqual(current.now.card.rect,old.now.card.rect);
  assert.deepEqual(current.now.boxes['fullscreen-formula'],old.now.boxes['fullscreen-formula']);
  assert.ok(current.measure.cardMin>=11.99);
  for(const v of Object.values(current.measure.overlaps))assert.deepEqual(v,[0,0,0]);
  row.prior={original:old.original,measure:old.measure,rootRun:47470509104,artifact:15911331891};
 });
}catch(e){report.probeStops.push('init');report.initFailure=String(e.stack??e);}
finally{
 report.status=report.probeStops.length?'ACTUAL_CAPTION_HOLD':'ACTUAL_CAPTION_SNAPSHOT_READY_FOR_REVIEW';
 save();await browser?.close();if(server)await new Promise(r=>server.close(r));
 console.log(JSON.stringify(report.rows.map(x=>[x.label,x.status,x.err??null])));
 if(report.probeStops.length)process.exitCode=1;
}
