import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const base='be7e6a9c60fed9f997e24d0d19cba1defe92b7dd',stock='undamped-resonance',model='mech-shm-resonance';
const dir=path.resolve('artifacts/v4-m11-undamped-r2'),f=n=>path.join(dir,n),dist=path.resolve('apps/web/dist');
const sha=b=>createHash('sha256').update(b).digest('hex'),git=(...q)=>execFileSync('git',q,{encoding:'utf8'}).trim();
const cap=async(p,n)=>{const b=await p.screenshot({path:f(n)});return {file:n,sha256:sha(b),bytes:b.length};};
const tid=(p,k)=>p.getByTestId(k);
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const settings={mode:'forced-resonance',lengthL:1,gravityG:9,massM:1,initialAngleDeg:0,dampingGamma:0,driveAccelAmp:.8,driveOmega:3};
const report={source:git('rev-parse','HEAD'),base,run:process.env.GITHUB_RUN_ID,scope:'short exact stock native Web Ground, true zero/positive/negative print, no-network file layouts; no replay of Story, live clocks or video',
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

const sourceDir=path.resolve('native-undamped-r1');
const originalScene=path.join(sourceDir,'undamped-user-scene.json'),fileName=f('undamped-real-classroom.html');
const before=JSON.parse(fs.readFileSync(path.join(sourceDir,'report.json'),'utf8'));
const originalFile=before.rows.find(x=>x.label==='actual-printed-worksheet-preimage');
const pointGap=(a,b)=>Math.hypot(Math.max(a[0]-b[2],b[0]-a[2],0),Math.max(a[1]-b[3],b[1]-a[3],0));
const desired=['线性理论幅频响应','γ = 0，ωd = ω₀ = 3.000 rad/s','线性模型：无有限周期特解','θlin = (0.8/6) t sin(3t)','实际摆角由非线性方程积分'];
function verifyCard(s,requiredClear,mode){
 const x=s.now,z=x.card,l=s.measure;
 assert.deepEqual(z?.text?.map(t=>t.text),desired);
 assert.equal(z.axes,null);assert.equal(z.vertices,null);assert.equal(z.marker,null);
 const [a,b,c,d]=z.rect;
 near(c-a,238,.05,'actual card width');near(d-b,184,.05,'actual card height');
 assert.ok(l.cardMin>=11.99,'native theorem/parameter text minimum 12px');
 const gap=Math.min(...z.text.flatMap((q,i)=>z.text.slice(i+1).map(t=>pointGap(q.rect,t.rect))));
 assert.ok(gap>=7.5&&z.text.every(t=>t.rect[0]>a&&t.rect[1]>b&&t.rect[2]<c&&t.rect[3]<d),'no label clipping or label intersection');
 const r=x.rig.rod,pivot=r[0][0],cw=x.rig.caption.rect;
 const disk=Math.max(l.rod+Math.max(4,.08*l.rod)+12,mode==='offline'?Math.max(pivot-cw[0],cw[2]-pivot)+2:0);
 const side=c<pivot?'left':'right',rigGap=side==='left'?pivot-disk-c:a-(pivot+disk);
 assert.ok(rigGap>=requiredClear-.05);
 const box=x.boxes['sf-canvas']??x.boxes['simulation-canvas'];
 assert.ok(a>=11.95&&b>=11.95&&c<=box[2]-box[0]-11.95&&d<=box[3]-box[1]-11.95);
 if(mode==='offline'){
  assert.equal(x.offline,true);assert.equal(x.fileRole,'side');
  assert.equal(overlap(l.card,x.boxes['sf-parameter-panel']),0);
  assert.deepEqual(x.selectedOffline,[],'raw user scene has no preset id; never highlight a conflicting preset');
 }
 return {minCss:l.cardMin,inkGap:gap,side,rigGap,w:c-a,h:d-b,rod:l.rod,unboundedLinearNumber:false,noCurve:true};
}
async function ground(p,rr){
 await select(p);rr.sample=await snap(p,'51-actual-1024-Ground-card.png');save();
 assert.equal(rr.sample.now.mode,'studio');
 rr.metric=verifyCard(rr.sample,16,'ground');
 const old=before.rows.find(z=>z.label==='compact-workbench').before;
 assert.deepEqual(rr.sample.now.s,old.now.s);assert.deepEqual(rr.sample.now.rig,old.now.rig);
}
function verifyPrint(q,baseline,s){
 const i=q.ink,[pivotX,pivotY,bobX,bobY]=i.lines.at(-1).p;
 assert.equal(i.lines.length,3);assert.equal(i.circles.length,1);
 const old=baseline.ink,[oldX,oldY]=old.lines.at(-1).p,dx=pivotX-oldX,dy=pivotY-oldY;
 const rodL=Math.hypot(bobX-pivotX,bobY-pivotY),oldRod=old.lines.at(-1).p,oldLen=Math.hypot(oldRod[2]-oldX,oldRod[3]-oldY);
 near(rodL,oldLen,.002,'same worksheet physical scale');
 for(let j=0;j<2;j++){
  assert.equal(i.lines[j].dash,old.lines[j].dash);
  for(const k of [0,2]){near(i.lines[j].p[k],old.lines[j].p[k]+dx,.0011,'old physical support/guide X');near(i.lines[j].p[k+1],old.lines[j].p[k+1]+dy,.0011,'old support/guide Y');}
 }
 near(i.circles[0][0],bobX,.0011,'bob center X');near(i.circles[0][1],bobY,.0011,'bob center Y');near(i.circles[0][2],old.circles[0][2],.0011,'unchanged physical bob radius');
 const theta=s.thetaRad;near(Math.atan2(bobX-pivotX,bobY-pivotY),theta,.00004,'worksheet physical angle to radians');
 const oldLevel=Math.abs(s.t)<1e-9||Math.abs(s.t-1)<1e-9;
 if(oldLevel){near(bobX,oldRod[2]+dx,.0021,'same paired physical rod X');near(bobY,oldRod[3]+dy,.0021,'same paired physical rod Y');}
 let proof={scale:rodL,shift:[dx,dy],physicalThetaRad:theta,chord:0};
 if(theta===0)assert.deepEqual(i.arcs,[]);
 else{
  assert.equal(i.arcs.length,1);
  const m=i.arcs[0].match(/^M ([-\d.]+) ([-\d.]+) A ([-\d.]+) ([-\d.]+) 0 ([01]) ([01]) ([-\d.]+) ([-\d.]+)$/)?.slice(1).map(Number);
  assert.ok(m);
  const [x,y,r,rr,large,sweep,ex,ey]=m;near(r,rr,1e-9,'arc circle');assert.equal(large,0);assert.equal(sweep,theta<0?1:0);
  near(x,pivotX,.0011,'downward arc origin X');near(y,pivotY+r,.0011,'downward arc origin Y');
  const angle=Math.atan2(ex-pivotX,ey-pivotY);
  near(angle,theta,.00004,'drawn signed angle in real plot');
  const chord=Math.hypot(ex-x,ey-y);near(chord,2*r*Math.sin(Math.abs(theta)/2),.0021,'true arc chord');
  proof={...proof,angle,chord};
 }
 const expect=['实际摆角 θ = '+s.thetaDeg.toFixed(3)+'°','L = 1.0 m；ωd = ω₀ = 3.000 rad/s','γ = 0；线性模型无有限周期特解','摆杆和角度取当前非线性状态'];
 assert.deepEqual(i.text.map(x=>x.t),expect);
 const maxRig=Math.max(...i.lines.flatMap(q=>[q.p[0],q.p[2]]),i.circles[0][0]+i.circles[0][2]);
 const clearance=Math.min(...i.text.map(q=>q.x-maxRig));
 const inter=Math.min(...i.text.slice(1).map((q,k)=>q.y-i.text[k].y-i.text[k].h));
 assert.ok(clearance>=60&&inter>=8&&i.text.every(q=>q.x+q.w<773));
 return {...proof,clearance,inter};
}
async function sheets(p,r,ctx){
 await select(p);
 const step=tid(p,'topbar-transport').getByTestId('btn-step');let completed=0;
 for(const [key,i,ref,n] of [['zero',0,originalFile.start,'61-actual-zero'],['positive',60,originalFile.t1,'62-actual-positive'],['negative',75,originalFile.t1,'63-actual-negative']]){
  for(;completed<i;){await step.press('Enter');completed++;await wait(p,{t:completed/60});}
  const s=(await p.evaluate(readNative)).s;oracle(s);await drawer(p);
  const q=await print(p,ctx,n+'-undamped-worksheet');
  r[key]={s,drawing:q};save();
  r[key].metric=verifyPrint(q,ref,s);
  assert.equal(Math.sign(s.thetaRad),key==='zero'?0:key==='positive'?1:-1);
  await tid(p,'btn-close-export-studio').click();
  assert.deepEqual((await p.evaluate(readNative)).s,s);save();
 }
}
async function offline(p,r){
 await p.goto(pathToFileURL(fileName).href,{waitUntil:'domcontentloaded'});assert.equal(new URL(p.url()).protocol,'file:');
 const ready=async(t=0)=>p.waitForFunction(m=>{
  const x=JSON.parse(document.querySelector('[data-testid="sf-canvas"]')?.dataset.shmRendered??'null');
  return x?.gravityG===9&&x?.dampingGamma===0&&x?.driveOmega===3&&x.t>=m;
 },t);
 await ready();await settle(p);const label=r.viewport.width===1280?'normal':'compact';
 r.initial=await snap(p,'71-real-file-'+label+'-initial.png');save();
 r.metric=verifyCard(r.initial,13.95,'offline');assert.equal(r.initial.now.s.t,0);
 if(label==='compact'){
  const play=tid(p,'sf-play-pause');await play.click();await ready(.4);await play.click();await settle(p);
  r.held=await snap(p,'72-real-compact-file-held.png');r.heldMetric=verifyCard(r.held,13.95,'offline');
  const q=r.held.now.s;assert.ok(q.t>=.4&&q.t<1.2&&q.thetaRad!==0&&q.driveWorkJ>0);
  near(r.held.now.dom,q.t,1e-9,'true held file readout clock');
  assert.deepEqual(r.held.now.card.rect,r.initial.now.card.rect);
 }
}
try{
 assert.equal(sha(fs.readFileSync(originalScene)),'981e0be0f3395ae279a9e217733caac57723d2c668955e0a83734d95c54c6660');
 assert.equal(JSON.parse(fs.readFileSync(originalScene,'utf8')).presetId,undefined);
 const modelRoot='simulations/mech-shm-resonance';
 assert.deepEqual(git('diff','--name-only',base,'HEAD','--','apps','packages','simulations').split('\n').filter(x=>x&&!x.includes('/evidence/')),
  [modelRoot+'/plugin.ts',modelRoot+'/undampedPrint.test.ts',modelRoot+'/zeroPrint.test.ts']);
 const sealedSource='53622a96d5e33d7bd4cfeefc55b9075739a5e601';
 const distScope=git('diff','--name-only',sealedSource,'HEAD','--','apps','packages','simulations').split('\n').filter(x=>x&&!x.includes('/evidence/'));
 assert.deepEqual(distScope,[],'root sealed Pages producer must match actual modeled files');
 report.distProducer={source:sealedSource,run:47470509104,name:'v4-m11-undamped-host-sealed-dist'};
 const pp=['apps/web/src/components/SimulationStage.tsx','apps/singlefile-exporter/src/SingleFileApp.tsx',
  'apps/singlefile-exporter/export.mjs',modelRoot+'/engine.ts',modelRoot+'/plugin.ts',modelRoot+'/presets.ts'];
 report.blobs=Object.fromEntries(pp.map(k=>[k,git('rev-parse','HEAD:'+k)]));
 assert.equal(report.blobs[pp[0]],'89afca1c4991b5a066dd61509c96a44a26e6e25a');
 assert.equal(report.blobs[pp[1]],'9dd4fa5873a40e048837ce7710da3fc4e679ed99');
 assert.equal(report.blobs[pp[2]],'95ebdc93b3b0e132f4d81fb29feed30c2842331a');
 assert.equal(report.blobs[pp[4]],'1be038e176ea55cf5cec00fec5a29079a12f8bf8');
 const tree=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(x=>{const n=path.join(d,x.name);return x.isDirectory()?tree(n):[path.relative(dist,n)];});
 const a=tree(dist).sort().map(k=>[k,sha(fs.readFileSync(path.join(dist,k)))]);
 report.dist={files:a.length,manifest:sha(JSON.stringify(a)),index:sha(fs.readFileSync(path.join(dist,'index.html')))};
 const bytes=fs.readFileSync(fileName);report.html={bytes:bytes.length,file:path.basename(fileName),sha256:sha(bytes)};
 const h=await startDistServer();server=h.server;origin=h.origin;browser=await launchBrowser();report.browser=browser.version();save();
 await phase('model-only-Ground-1024',{width:1024,height:576},ground);
 await phase('three-real-signed-worksheets',{width:1280,height:720},sheets);
 await phase('normal-file-origin',{width:1280,height:800},offline,true);
 await phase('compact-file-origin',{width:1024,height:576},offline,true);
}catch(e){report.probeStops.push('init');report.initFailure=String(e.stack??e);}
finally{
 report.status=report.probeStops.length?'REAL_GATE_PARTIAL':'ACTUAL_DELTA_READY_FOR_READBACK_NOT_STRICT';
 save();await browser?.close();if(server)await new Promise(r=>server.close(r));
 console.log(JSON.stringify(report.rows.map(x=>[x.label,x.status,x.err??null])));
 if(report.probeStops.length)process.exitCode=1;
}
