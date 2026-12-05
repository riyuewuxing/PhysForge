import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {launchBrowser} from './visual-audit.mjs';

const base='a6ec4b2277d163d5d8abcd67fc3fa660c4bbe4ec',product='b4307b0dc43b51b4f6bd94b6cfc5fda5a33590dd';
const dir=path.resolve('artifacts/v4-m11-forced-offline-card'), f=n=>path.join(dir,n);
const newFile=f('exact-forced-legible.html'), before=path.resolve('forced-before/forced-grid-real-file.html');
const originalScene=path.resolve('forced-original/forced-user-scene.json');
const sha=b=>createHash('sha256').update(b).digest('hex');
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
const exact={mode:'forced-resonance',lengthL:1,gravityG:9.8,massM:1,initialAngleDeg:2,dampingGamma:.45,driveAccelAmp:.8,driveOmega:3.065};
const neg={mode:'forced-resonance',lengthL:1,gravityG:9,massM:1,initialAngleDeg:0,dampingGamma:0,driveAccelAmp:.8,driveOmega:3};
const report={scope:'only file-origin legible theory card in exact stock forced, genuine native sibling negative',source:git('rev-parse','HEAD'),base,product,
 run:process.env.GITHUB_RUN_ID,prior:{run:47467974049,artifact:15910416562},visual:{},red:[]};
fs.mkdirSync(dir,{recursive:true});
const save=()=>fs.writeFileSync(f('report.json'),JSON.stringify(report,null,2)+'\n');
const near=(a,b,e,l)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=e,l+': '+a+' vs '+b);
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const pointGap=(a,b)=>Math.hypot(Math.max(a[0]-b[2],b[0]-a[2],0),Math.max(a[1]-b[3],b[1]-a[3],0));
const cap=async(p,name)=>{const b=await p.screenshot({path:f(name)});return {file:name,sha256:sha(b),bytes:b.length};};
const amp=w=>.8/Math.hypot(9.8-w*w,.9*w),peak=Math.sqrt(9.8-2*.45*.45);

function install(){
 window.__sfCard=null;window.__sfRig=null;window.__nativeInputs=[];
 for(const key of ['click','keydown','input']) document.addEventListener(key,e=>{
   const t=e.target.closest?.('[data-preset-id], [data-testid]');
   if(t&&window.__nativeInputs.length<50)window.__nativeInputs.push([key,t.dataset.presetId??t.dataset.testid,e.isTrusted,e.key??null]);
 },true);
 const C=CanvasRenderingContext2D.prototype, paths=new WeakMap(),rodBy=new WeakMap(),roundBy=new WeakMap(),arcBy=new WeakMap();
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
    if(c?.dataset?.testid==='sf-canvas'){
     if(key==='fillRect'&&a[0]===0&&a[1]===0&&a[2]>=300&&a[3]>=220){window.__sfCard=null;window.__sfRig=null;rodBy.delete(this);roundBy.delete(this);}
     if(key==='beginPath')paths.set(this,[]);
     if(key==='moveTo'||key==='lineTo')paths.get(this)?.push(XY(this,a[0],a[1]));
     if(key==='roundRect'){const [x,y]=XY(this,a[0],a[1]),[u,v]=XY(this,a[0]+a[2],a[1]+a[3]);roundBy.set(this,[x,y,u,v]);}
     if(key==='stroke'){
      const chain=paths.get(this),p=window.__sfCard;
      if(chain?.length===2&&['#e2e8f0','#0f172a'].includes(this.strokeStyle)&&Math.hypot(chain[1][0]-chain[0][0],chain[1][1]-chain[0][1])>35)rodBy.set(this,chain);
      if(p&&chain?.length===3)p.axes=chain;
      if(p&&chain?.length===163)p.vertices=chain;
     }
     if(key==='arc')arcBy.set(this,a);
     if(key==='fill'){const p=window.__sfCard,d=arcBy.get(this);if(p?.vertices&&d?.[2]===3.5)p.marker=XY(this,d[0],d[1]);}
     if(key==='fillText'){
      const v=String(a[0]);
      if(v.startsWith('理想刚性杆 · 受迫阻尼摆'))window.__sfRig={rod:rodBy.get(this),caption:txt(this,v,a[1],a[2])};
      if(v==='线性理论幅频响应')window.__sfCard={rect:roundBy.get(this),text:[txt(this,v,a[1],a[2])],axes:null,vertices:null,marker:null};
      else if(window.__sfCard&&nearLabels.test(v))window.__sfCard.text.push(txt(this,v,a[1],a[2]));
     }
    }
    return raw.apply(this,a);
   };
 }
}
function readNative(){
 const c=document.querySelector('[data-testid="sf-canvas"]'), a=document.querySelector('[data-testid="sf-parameter-panel"]');
 const box=q=>{const b=q?.getBoundingClientRect();return b?[b.left,b.top,b.right,b.bottom]:null;};
 return {state:JSON.parse(c?.dataset.shmRendered??'null'),card:window.__sfCard,rig:window.__sfRig,canvas:box(c),stageBox:box(c.parentElement),
     aside:box(a),clock:Number(document.querySelector('[data-testid="sf-shm-readouts"]')?.dataset.sampleTime),
     backdrop:c.toDataURL(),mode:document.querySelector('main')?.dataset.layout,navigatorOnline:navigator.onLine};
}
const get=async p=>{
 const n=await p.evaluate(readNative);n.canvasBackingSha256=sha(n.backdrop);
 delete n.backdrop;return n;
};
function verifyStock(n,preset=exact){
 assert.ok(n.state&&n.rig?.rod);for(const [k,v] of Object.entries(preset))assert.equal(n.state[k],v,k);
 const [a,b]=n.rig.rod;
 near(Math.atan2(b[0]-a[0],b[1]-a[1]),n.state.thetaRad,1e-9,'actual rod vs rendered angle');
 const s=n.state;
 if(preset===exact){
  const E=.5*s.omega*s.omega+9.8*(1-Math.cos(s.thetaRad));
  near(s.mechanicalEnergy,E,1e-9,'unchanged physical energy');
  near(s.mechanicalEnergy+s.heatLostJ-s.driveWorkJ,9.8*(1-Math.cos(Math.PI/90)),8e-8,'unchanged work-energy balance');
 }
}
function plot(n){
 assert.ok(n.card?.axes?.length===3&&n.card.vertices?.length===163&&n.card.marker?.length===2);
 const [a,b,c]=n.card.axes, h=b[1]-a[1], w=c[0]-b[0], wMax=2*Math.sqrt(9.8), scale=amp(peak);
 const analyticalError=Math.max(...n.card.vertices.map(([x,y])=>Math.abs(y-(b[1]-h*amp(wMax*(x-b[0])/w)/scale))));
 near(analyticalError,0,.001,'all native analytical curve vertices still use actual linear formula');
 near(n.card.marker[0],b[0]+w*3.065/wMax,.001,'matching actual driver mark frequency');
 near(n.card.marker[1],b[1]-h*amp(3.065)/scale,.001,'matching linear solution amplitude');
 return {w,h,analyticalError};
}
function inspect(n){
 verifyStock(n);
 const {w,h,analyticalError}=plot(n), c=n.card,r=c.rect;
 near(w,198,.3,'normal card axis width');near(h,92,.3,'normal card axis height');
 const font=Math.min(...c.text.map(x=>x.px)),inkGap=Math.min(...c.text.flatMap((q,i)=>c.text.slice(i+1).map(t=>pointGap(q.rect,t.rect))));
 const maxAmplitudeGap=c.axes[0][0]-c.text.find(q=>q.text==='0.29').rect[2];
 assert.equal(c.text.length,6);assert.ok(font>=10.99&&inkGap>=4.8&&maxAmplitudeGap>0,'native text readable, all ink clear');
 assert.ok(c.text.every(t=>t.rect[0]>=r[0]&&t.rect[1]>=r[1]&&t.rect[2]<=r[2]&&t.rect[3]<=r[3]));
 const global=[r[0]+n.canvas[0],r[1]+n.canvas[1],r[2]+n.canvas[0],r[3]+n.canvas[1]];
 assert.ok(global[0]>n.stageBox[0]+10&&global[1]>n.stageBox[1]+10&&global[2]<n.stageBox[2]-10&&global[3]<n.stageBox[3]-10);
 assert.ok(pointGap(global,n.aside)>0);
 const [a,b]=n.rig.rod,rod=Math.hypot(b[0]-a[0],b[1]-a[1]),x=a[0];
 const caption=Math.max(x-n.rig.caption.rect[0],n.rig.caption.rect[2]-x);
 const protectedHalf=Math.max(caption,rod+Math.max(4,.08*rod)+12)+2;
 const side=r[2]<x?'left':'right',clearance=side==='left'?x-protectedHalf-r[2]:r[0]-x-protectedHalf;
 assert.ok(clearance>=13.98,'kept full mechanical clearance not just the t=0 pose');
 assert.equal(n.navigatorOnline,false);assert.equal(n.mode,'side');
 return {w,h,font,side,clearance,inkGap,maxAmplitudeGap,rod,analyticalError};
}
let browser;
const logSnapshot=q=>({name:path.basename(q),bytes:fs.statSync(q).size,sha256:sha(fs.readFileSync(q))});
async function witness(file,which,width,height,callback){
 const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',offline:true});
 const p=await ctx.newPage(), events={outside:[],errors:[],viewport:[width,height],file:path.basename(file)};
 report.visual[which]=events;
 await p.addInitScript(install);
 p.on('pageerror',e=>events.errors.push(e.message));
 p.on('request',r=>{if(/^https?:/.test(r.url()))events.outside.push(r.url());});
 try{
  await p.goto(pathToFileURL(file).href,{waitUntil:'domcontentloaded'});
  assert.equal(new URL(p.url()).protocol,'file:');
  await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid="sf-canvas"]')?.dataset.shmRendered??'null')?.driveOmega===3.065);
  await settle(p);
  await callback(p,events);assert.deepEqual(events.outside,[]);assert.deepEqual(events.errors,[]);
  events.status='WITNESSED';return events;
 }catch(e){
  events.status='RED_OR_HARNESS_STOP';events.failure=String(e.stack??e);report.red.push(which);
  events.stop=await cap(p,which+'-first-stop.png').catch(()=>null);return events;
 }finally{
  events.input=await p.evaluate(()=>window.__nativeInputs??[]).catch(()=>[]);save();await ctx.close();
 }
}
async function peakCompare(width,height){
 const caption=width===1280?'desktop':'compact';
 const old=await witness(before,caption+'-previous',width,height,async(p,r)=>{
  const n=await get(p);verifyStock(n);assert.equal(n.state.t,0);
  r.initial=n;r.image=await cap(p,caption+'-before.png');
  if(n.card)r.plot=plot(n);
 });
 const result=await witness(newFile,caption+'-candidate',width,height,async(p,r)=>{
  let n=await get(p);r.initial=n;r.image=await cap(p,caption+'-after.png');save();
  r.metric=inspect(n);assert.equal(n.state.t,0);assert.ok(old.initial);
  assert.deepEqual(n.state,old.initial.state);assert.deepEqual(n.rig,old.initial.rig);
  if(old.plot)assert.ok(old.plot.w<r.metric.w&&Math.min(...old.initial.card.text.map(q=>q.px))<r.metric.font);
  else r.initialPreviousTheoryCardAbsent=true;
  if(caption==='compact'){
   const play=p.getByTestId('sf-play-pause');
   await play.click();await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid="sf-canvas"]')?.dataset.shmRendered??'null')?.t>=.36);
   await play.click();await settle(p);
   const row=await get(p);r.held=row;r.heldImage=await cap(p,caption+'-advanced-held.png');save();r.heldMetric=inspect(row);
   assert.ok(row.state.t>=.36&&row.state.t<1.2&&Math.abs(row.state.thetaRad-n.state.thetaRad)>.005);
   assert.deepEqual(row.card.rect,n.card.rect);near(row.state.t,row.clock,1e-9,'held only');
  }
 });
 return {old:old.status,new:result.status};
}
async function undamped(file,which){
 return witness(file,which,1280,800,async(p,r)=>{
  await p.locator('button[data-preset-id="undamped-resonance"]').click();
  await p.waitForFunction(()=>{
   const v=JSON.parse(document.querySelector('[data-testid="sf-canvas"]')?.dataset.shmRendered??'null');
   return v?.dampingGamma===0&&v.driveOmega===3;
  });
  await settle(p);
  const n=await get(p);r.initial=n;r.image=await cap(p,which+'.png');save();verifyStock(n,neg);
  assert.equal(n.state.t,0);assert.equal(n.state.linearResponseDefined,0);
  assert.ok(n.card?.text?.some(t=>t.text.includes('无有限周期特解')));assert.equal(n.card.vertices,null);
  await p.getByTestId('sf-shm-unbounded').waitFor({state:'attached'});
 });
}
try{
 assert.equal(sha(fs.readFileSync(before)),'0157b6a2d99603ac07f43e481e792b5b016bda6dd79d8fd25d23388629b8b3e6');
 assert.equal(sha(fs.readFileSync(originalScene)),'c8d8a944034b5eef6115f90f16a4b4174423f08b46715840c6a5f251a91bc2d3');
 const model='simulations/mech-shm-resonance',keys=[model+'/plugin.ts',model+'/engine.ts',model+'/presets.ts','apps/web/src/components/SimulationStage.tsx',
    'apps/singlefile-exporter/src/SingleFileApp.tsx','apps/singlefile-exporter/export.mjs','packages/sim-sdk/src/index.ts'];
 report.blobs=Object.fromEntries(keys.map(k=>[k,git('rev-parse','HEAD:'+k)]));
 assert.deepEqual(git('diff','--name-only',base,'HEAD','--','apps','packages','simulations').split('\n').filter(q=>q&&!q.includes('/evidence/')),
  ['apps/singlefile-exporter/src/SingleFileApp.tsx',model+'/forcedStandaloneCard.test.ts',model+'/plugin.ts']);
 assert.equal(report.blobs[keys[0]],'9c50e36504c1290d89d0905ba9501236ee7c9286');
 assert.equal(report.blobs[keys[4]],'5652f0c457fc4754f5dabcb046ad6a68dc36d4be');
 assert.equal(report.blobs[keys[5]],'95ebdc93b3b0e132f4d81fb29feed30c2842331a');
 report.files={before:logSnapshot(before),scene:logSnapshot(originalScene),after:logSnapshot(newFile),unrelatedIsolation:logSnapshot(f('unrelated-export-isolation.html'))};
 browser=await launchBrowser();report.browser=browser.version();save();
 await peakCompare(1280,800);await peakCompare(1024,576);
 const old=await undamped(before,'undamped-negative-before'),now=await undamped(newFile,'undamped-negative-after');
 assert.equal(old.status,'WITNESSED');assert.equal(now.status,'WITNESSED');
 assert.deepEqual(now.initial,old.initial);
 report.negative={canvasBackingSha256:now.initial.canvasBackingSha256,paintEqual:true,physicsEqual:true,
  oneUntargetedStockOnly:'undamped-resonance'};
}catch(e){report.red.push('init_or_negative');report.failure=String(e.stack??e);}
finally{
 report.status=report.red.length?'OBSERVED_RED_OR_PROBE_LIMIT':'ACTUAL_SCOPED_WITNESSES_PENDING_READBACK';
 save();await browser?.close();console.log(JSON.stringify({status:report.status,negative:report.negative,
  seen:Object.fromEntries(Object.entries(report.visual).map(([k,v])=>[k,{status:v.status,metric:v.metric,failure:v.failure}]))}));
 if(report.red.length)process.exitCode=1;
}
