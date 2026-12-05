import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const base='ec1903268719b2f3cf4bea70be2df315543bfff0',staged='78eab1d659cc99bd12e428705a1d2be935153bd6';
const model='mech-shm-resonance',stock='damped-phase-spiral';
const dir=path.resolve('artifacts/v4-m11-damped-combined'),dist=path.resolve('apps/web/dist');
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
    if(key==='fillText'&&m&&String(a[0]).startsWith('θ₀=')){
      const glyph=this.measureText(a[0]),[x,y]=xy(this,a[1],a[2]);
      if(window.__dampPaint)window.__dampPaint.angleInk={t:a[0],font:this.font,ink:this.fillStyle,l:x-glyph.actualBoundingBoxLeft,r:x+glyph.actualBoundingBoxRight,y};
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
 const aInk=r.start.paint?.angleInk,rod=r.start.cuts;
 assert.ok(aInk?.t==='θ₀=45°'&&aInk.ink==='#bae6fd'&&Number(aInk.font.match(/(\d+)px/)?.[1])>=(r.viewport.width>=3600?19:13),JSON.stringify(aInk));
 const anchor=rod.b[0]-r.start.paint.canvas.left,clearance=Math.max(aInk.l-anchor,anchor-aInk.r)-.08*rod.len;
 assert.ok(clearance>=8,JSON.stringify({aInk,clearance}));
 r.actualIdleAngleClearancePx=clearance;
 for(const k of ['start','cross','left']){
  const q=r[k].cuts;assert.ok(q&&q.bodyOnCanvas&&q.len>=145,JSON.stringify(q));
  assert.ok(Object.values(q.overlap).every(x=>x.label===0&&x.bob===0),JSON.stringify(q.overlap));
 }

}
async function realClocks(p,r){
 await select(p);await values(p);
 const expand=tid(p,'btn-expand-oscilloscope');if(await expand.isVisible())await expand.click();
 await channel(p,'scope-channel-a','mechanicalEnergy');await channel(p,'scope-channel-b','heatLostJ');
 const play=tid(p,'topbar-transport').getByTestId('btn-play-pause');await play.click();
 r.rows=await p.evaluate(()=>new Promise((yes,no)=>{
  let seen=-1,ttl=performance.now()+6000;const a=[];
  function loop(ms){const q=window.__readDamped();
   if(q.s&&q.s.t>seen){seen=q.s.t;a.push({s:q.s,dom:q.dom,plot:q.plot,E:q.E,Q:q.Q});}
   if(seen>=2.10)yes(a);else if(ms>ttl)no(Error('actual damped path did not advance'));else requestAnimationFrame(loop);
  }requestAnimationFrame(loop);
 }));
 await play.click();await settle(p);
 const qs=r.rows;r.count=qs.length;r.clockMax=0;r.round=0;assert.ok(qs.length>=82);
 for(const q of qs){oracle(q.s);near(q.s.t,q.dom,1e-9,'physical readout publication');near(q.s.t,q.plot,1e-9,'true uPlot data time');
  r.clockMax=Math.max(r.clockMax,Math.abs(q.s.t-q.dom),Math.abs(q.s.t-q.plot));
  r.round=Math.max(r.round,Math.abs(parseFloat(q.E)-q.s.mechanicalEnergy),Math.abs(parseFloat(q.Q)-q.s.heatLostJ));}
 assert.ok(r.round<=.000501);r.final=await shot(p,r,'verifiedHeld','actual-current-E-and-Q.png');save();
}
try{
 const h=await startDistServer();server=h.server;origin=h.origin;browser=await launchBrowser();
 await phase('genuine-active-clocks-and-readouts',{width:1280,height:720},realClocks);
 await phase('genuine-compact-story3',{width:1024,height:576},story);
 await phase('genuine-UHD-story3',{width:3840,height:2160},story);
}catch(e){report.failure=String(e.stack??e);report.holds.push('setup');}
finally{report.status=report.holds.length?'HOLD':'ACTUAL_CURRENT_DAMPED_STORY_AND_CLOCKS_VERIFIED';save();await browser?.close();if(server)await new Promise(q=>server.close(q));if(report.holds.length)process.exitCode=1;}
