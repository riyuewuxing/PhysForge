import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const base='8a06c27611fed496e0e86027c5ef6eae22327d45',staged='623b2bf75f7ad0d93c05366cfd648c31521b45ba';
const model='mech-shm-resonance',stock='forced-resonance-peak';
const dir=path.resolve('artifacts/v4-m11-forced-native-r1'),dist=path.resolve('apps/web/dist');
const f=n=>path.join(dir,n),scene=f('forced-user-scene.json'),html=f('forced-real-file.html');
const git=(...q)=>execFileSync('git',q,{encoding:'utf8'}).trim();
const sha=q=>createHash('sha256').update(q).digest('hex');
const near=(x,y,e,l)=>assert.ok(Number.isFinite(x)&&Math.abs(x-y)<e,l+': '+x+' vs '+y);
const tid=(p,k)=>p.getByTestId(k);
fs.mkdirSync(f('raw'),{recursive:true});
const report={source:git('rev-parse','HEAD'),base,staged,run:process.env.GITHUB_RUN_ID,
 scope:'exact forced stock; analytically linear curve separate from actual nonlinear transient/late trace, no claim of a nonlinear peak or asymptote',
 reusedDirected:[47119412706,15727461890],reusedNative:[47466513476,15909147792],phases:[],holds:[]};
const save=()=>fs.writeFileSync(f('report.json'),JSON.stringify(report,null,2)+'\n');
const cap=async(p,file)=>{const b=await p.screenshot({path:f(file)});return {file,bytes:b.length,sha256:sha(b)};};
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const p0={mode:'forced-resonance',lengthL:1,gravityG:9.8,massM:1,initialAngleDeg:2,dampingGamma:.45,driveAccelAmp:.8,driveOmega:3.065};
const e0=9.8*(1-Math.cos(Math.PI/90)), w0=Math.sqrt(9.8),gamma=.45,wd=3.065,peak=Math.sqrt(9.8-2*gamma*gamma),driveT=2*Math.PI/wd;
const A=w=>.8/Math.hypot(9.8-w*w,.9*w);
const difference=(a,b)=>Math.max(...a.map((q,i)=>Math.abs(q-b[i])));
function oracle(s){
 assert.ok(s);for(const [k,v] of Object.entries(p0))assert.equal(s[k],v,k+' exact stock');
 near(s.mechanicalEnergy,.5*s.omega*s.omega+9.8*(1-Math.cos(s.thetaRad)),1e-9,'independent mechanical energy');
 near(s.mechanicalEnergy+s.heatLostJ-s.driveWorkJ,e0,9e-8,'true work-energy balance');
 near(s.dissipationPowerW,.9*s.omega*s.omega,1e-10,'physical damping power');
 near(s.drivePowerW,.8*Math.cos(wd*s.t)*s.omega,2e-10,'signed drive power');
 near(s.linearResponseAmplitude,A(wd),1e-10,'analytic particular solution only');
 assert.equal(s.linearResponseDefined,1);assert.ok(s.heatLostJ>=0);
}
const evolve=(a,t,dt)=>{
 const d=([x,v],t)=>[v,.8*Math.cos(wd*t)-.9*v-9.8*Math.sin(x),.9*v*v,.8*Math.cos(wd*t)*v];
 const add=(a,b,h)=>a.map((q,i)=>q+h*b[i]);
 const b=d(a,t),c=d(add(a,b,dt/2),t+dt/2),e=d(add(a,c,dt/2),t+dt/2),f=d(add(a,e,dt),t+dt);
 return a.map((x,i)=>x+dt*(b[i]+2*c[i]+2*e[i]+f[i])/6);
};
function traceMetric(rows){
 assert.ok(rows.length>=365);
 let q=[Math.PI/90,0,0,0],t=0,n=0,err=0,bal=0,last=null;
 const crossings=[],turns=[];let minP=Infinity,maxP=-Infinity,workDown=0,maxDiff=0;
 for(const r of rows){
  const s=r.s;oracle(s);
  while(t+1e-13<s.t){const h=Math.min(.0005,s.t-t);q=evolve(q,t,h);t+=h;}
  err=Math.max(err,difference(q,[s.thetaRad,s.omega,s.heatLostJ,s.driveWorkJ]));
  bal=Math.max(bal,Math.abs(s.energyResidual));maxDiff=Math.max(maxDiff,Math.abs(s.thetaRad-s.thetaLinearRad));minP=Math.min(minP,s.drivePowerW);maxP=Math.max(maxP,s.drivePowerW);
  if(last){
   assert.ok(s.t>last.t&&s.heatLostJ+1e-9>=last.heatLostJ);
   if(s.driveWorkJ<last.driveWorkJ-1e-10)workDown++;
   if(last.omega*s.omega<0)turns.push({before:last.t,after:s.t,theta:Math.abs(last.omega)<Math.abs(s.omega)?last.thetaRad:s.thetaRad});
   if(last.thetaRad<0&&s.thetaRad>0)crossings.push({before:last.t,after:s.t,root:last.t+(s.t-last.t)*(-last.thetaRad)/(s.thetaRad-last.thetaRad)});
  }
  if(r.paint?.rod){const [a,b]=r.paint.rod,l=Math.hypot(b[0]-a[0],b[1]-a[1]);n++;
   near((b[0]-a[0])/l,Math.sin(s.thetaRad),.006,'real Canvas rod sin θ');near((b[1]-a[1])/l,Math.cos(s.thetaRad),.006,'real Canvas rod cos θ');}
  last=s;
 }
 const late=rows.filter(r=>r.s.t>=14&&r.s.t<=20.5).map(r=>r.s),lateRoots=crossings.filter(x=>x.root>=14&&x.root<=20.5).map(x=>x.root);
 const lateTheta=[Math.min(...late.map(x=>x.thetaRad)),Math.max(...late.map(x=>x.thetaRad))];
 assert.ok(err<8e-7&&late.length>=240&&lateRoots.length>=3&&n>=365&&minP<0&&maxP>0&&workDown>0);
 return {independentMaxStateAbsError:err,maxBalanceJ:bal,minDrivePowerW:minP,maxDrivePowerW:maxP,signedWDecreases:workDown,maxNonlinearVsLinearRad:maxDiff,
  measuredLate:{first:late[0].t,last:late.at(-1).t,n:late.length,thetaMinMax:lateTheta,halfRangeRad:(lateTheta[1]-lateTheta[0])/2,
   sameSenseCrosses:lateRoots,intervals:lateRoots.slice(1).map((q,i)=>q-lateRoots[i])},
  theory:{w0,peak,wd,driveT,linearAmpAtDrive:A(wd)},turns,crossings,realRodStates:n,last};
}
let browser,server,origin;
function install(){
 window.__forceInput=[]; window.__forcePaint=null; window.__forceTheory=null; const markArc=new WeakMap();
 for(const k of ['click','keydown','pointerdown','pointerup','change'])document.addEventListener(k,e=>{
   const d=e.target.closest?.('[data-testid]')?.dataset.testid??e.target.closest?.('button')?.textContent?.trim();
   if(d&&window.__forceInput.length<250)window.__forceInput.push([k,d,e.isTrusted,e.key??null]);
 },true);
 const C=CanvasRenderingContext2D.prototype,orig={};
 const watched=c=>c?.dataset?.testid==='simulation-canvas'||c?.dataset?.testid==='sf-canvas';
 const chart=c=>c?.getAttribute('aria-label')?.startsWith('实时相图轨迹');
 const pathBy=new WeakMap(),actualRod=new WeakMap();
 function xy(c,x,y){const t=c.getTransform(),b=c.canvas.getBoundingClientRect();return [(t.a*x+t.c*y+t.e)*b.width/c.canvas.width,(t.b*x+t.d*y+t.f)*b.height/c.canvas.height];}
 for(const key of ['beginPath','moveTo','lineTo','stroke','fillRect','fillText','arc','fill']){
  orig[key]=C[key];C[key]=function(...a){
   const c=this.canvas,m=watched(c),lab=chart(c);
   if(m||lab){
    if(key==='beginPath')pathBy.set(this,[]);
    if(key==='moveTo'||key==='lineTo')pathBy.get(this)?.push(xy(this,a[0],a[1]));
    const pts=pathBy.get(this);
    if(key==='fillRect'&&lab&&a[0]===0&&a[1]===0)window.__forcePhase={segments:[],labels:[],aria:c.getAttribute('aria-label')};
    if(key==='stroke'&&pts?.length===2){
     if(m&&['#e2e8f0','#0f172a'].includes(this.strokeStyle)&&this.lineWidth>=2&&this.lineWidth<4.01&&Math.hypot(pts[1][0]-pts[0][0],pts[1][1]-pts[0][1])>35)actualRod.set(this,pts);
     if(lab&&window.__forcePhase&&Math.abs(this.lineWidth-2.2)<1e-3)window.__forcePhase.segments.push({p:pts,stroke:this.strokeStyle});
    }
    if(m){
      const name=key==='fillText'?String(a[0]):'';
      if(name==='线性理论幅频响应')window.__forceTheory={curve:null,axes:null,marker:null,text:[]};
      const th=window.__forceTheory;
      if(th){
        if(key==='fillText'&&(name==='线性理论幅频响应'||name==='A/rad'||name.startsWith('ω峰=')||name.includes('ω/(rad/s)'))){
          const pos=xy(this,a[1],a[2]),[x0,y0]=xy(this,0,0),[x1,y1]=xy(this,1,1),f=parseFloat(this.font);
          const b=this.measureText(name),c=this.canvas.getBoundingClientRect();
          th.text.push({t:name,px:f*Math.abs(y1-y0),l:pos[0]-b.actualBoundingBoxLeft*(x1-x0)+c.left,r:pos[0]+b.actualBoundingBoxRight*(x1-x0)+c.left,
            y:pos[1]-b.actualBoundingBoxAscent*(y1-y0)+c.top,b:pos[1]+b.actualBoundingBoxDescent*(y1-y0)+c.top});
        }
        if(key==='stroke'&&pts?.length===3)th.axes=pts;
        if(key==='stroke'&&pts?.length>=161)th.curve=pts;
        if(key==='arc')markArc.set(this,a);
        if(key==='fill'){const p=markArc.get(this);if(p?.[2]===3.5&&th.curve)th.marker=xy(this,p[0],p[1]);}
      }
    }
    if(key==='fillText'&&m&&String(a[0]).startsWith('理想刚性杆 · 受迫阻尼摆')){
     const b=this.measureText(a[0]),[x,y]=xy(this,a[1],a[2]),s=c.getBoundingClientRect();
     window.__forcePaint={rod:actualRod.get(this)??null,caption:{x:x-b.actualBoundingBoxLeft,r:x+b.actualBoundingBoxRight,y:y-b.actualBoundingBoxAscent,b:y+b.actualBoundingBoxDescent,font:this.font},canvas:{left:s.left,right:s.right,top:s.top,bottom:s.bottom}};
    }
    if(key==='fillText'&&lab&&window.__forcePhase)window.__forcePhase.labels.push({t:String(a[0]),font:this.font});
   }
   return orig[key].apply(this,a);
  };
 }
}
async function phase(name,viewport,fn,offline=false){
 const row={name,viewport,errors:[],outside:[]};report.phases.push(row);
 const ctx=await browser.newContext({viewport,deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',acceptDownloads:true,offline});
 const p=await ctx.newPage();p.setDefaultTimeout(13500);await p.addInitScript(install);await p.addInitScript({content:'window.__readForced=('+nativeInfo.toString()+');'});
 p.on('pageerror',e=>row.errors.push(e.message));p.on('request',r=>{if(/^https?:/.test(r.url())&&(offline||!r.url().startsWith(origin+'/')))row.outside.push(r.url());});
 try{await fn(p,row,ctx);assert.deepEqual(row.errors,[]);assert.deepEqual(row.outside,[]);row.status='WITNESS_RECORDED';}
 catch(e){row.status='OBSERVED_HARNESS_OR_ASSERTION_STOP';row.error=String(e.stack??e);report.holds.push(name);row.originalStop=await cap(p,name+'-first-stop.png').catch(()=>null);}
 finally{row.input=await p.evaluate(()=>window.__forceInput).catch(()=>[]);save();await ctx.close();}
}
async function wait(p,q,name='simulation-canvas'){
 await p.waitForFunction(({q,name})=>{
  const x=JSON.parse(document.querySelector('[data-testid="'+name+'"]')?.dataset.shmRendered??'null');
  return x?.mode==='forced-resonance'&&x.initialAngleDeg===2&&x.dampingGamma===.45&&x.driveOmega===3.065&&(q.t===undefined||Math.abs(x.t-q.t)<1e-9)&&(q.min===undefined||x.t>=q.min);
 },{q,name},{timeout:45000});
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
 return {s:JSON.parse(c?.dataset.shmRendered??'null'),paint:window.__forcePaint,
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

async function theory(p){
 const h=await p.evaluate(()=>window.__forceTheory);
 assert.ok(h?.curve?.length===163&&h?.axes?.length===3&&h.marker,JSON.stringify(h?.text));
 const [a,b,c]=h.axes,hp=a[1]-b[1],wp=c[0]-b[0],wMax=Math.max(2*w0,wd*1.08,1);
 const [p0,p1,p2]=h.axes,x0=p1[0],y0=p1[1],am=A(peak);
 const error=Math.max(...h.curve.map(([x,y])=>Math.abs(y-(y0+hp*A(wMax*(x-x0)/wp)/am))));
 assert.ok(error<.001);
 const [xx,yy]=h.marker;
 near(xx,x0+wd/wMax*wp,.001,'true analytic marker frequency');
 near(yy,y0+hp*A(wd)/am,.001,'true analytic marker amplitude');
 return {...h,error,expected:{peak,drive:wd,A:A(wd),maxAmp:am,ww:wp,hh:Math.abs(hp)},cssTextMinimum:Math.min(...h.text.map(p=>p.px))};
}
async function nativeFrequency(p,r){
 await select(p);
 const input=tid(p,'param-slider-driveOmega');
 if(!await input.isVisible())await p.locator('[data-testid="right-control-panel"] summary').filter({hasText:'更多参数与图层'}).first().click();
 await input.scrollIntoViewIfNeeded();await settle(p);
 const readout=async()=>({physical:await read(p),control:await input.evaluate(x=>({min:x.min,step:x.step,max:x.max,loaded:x.valueAsNumber,attribute:x.getAttribute('value'),display:x.parentElement?.innerText}))});
 r.initial=await readout();r.initial.original=await cap(p,'10-actual-stock-frequency-range-versus-physics.png');save();
 await input.press('ArrowRight');
 await p.waitForFunction(v=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.shmRendered??'null')?.driveOmega!==v,3.065);
 await settle(p);r.trusted=await readout();save();
 assert.equal(r.trusted.control.loaded,r.trusted.physical.driveOmega);
 await tid(p,'preset-select').selectOption(stock);await wait(p,{t:0});await settle(p);
 r.restored=await readout();oracle(r.restored.physical);assert.deepEqual(r.restored.physical,r.initial.physical);
}
async function clocks(p,r,ctx){
 await select(p);await values(p);
 const unfold=tid(p,'btn-expand-oscilloscope');if(await unfold.isVisible())await unfold.click();
 await channel(p,'scope-channel-a','mechanicalEnergy');await channel(p,'scope-channel-b','driveWorkJ');
 const t=tid(p,'topbar-transport'),play=t.getByTestId('btn-play-pause');
 await shot(p,r,'before','01-real-stock-initial-theory-and-physical-pose.png');
 r.theoryBefore=await theory(p);save();
 const cdp=await ctx.newCDPSession(p),frames=[];
 cdp.on('Page.screencastFrame',({data,metadata,sessionId})=>{
  void cdp.send('Page.screencastFrameAck',{sessionId}).catch(()=>{});
  const b=Buffer.from(data,'base64'),file='raw/'+String(frames.length).padStart(4,'0')+'.jpg';
  fs.writeFileSync(f(file),b);frames.push({file,timestamp:metadata.timestamp,sha256:sha(b),bytes:b.length,viewport:[metadata.deviceWidth,metadata.deviceHeight]});
 });
 await cdp.send('Page.startScreencast',{format:'jpeg',quality:76,maxWidth:1280,maxHeight:720,everyNthFrame:2});
 try{
  await p.evaluate(()=>{
   const probe=window.__readForced;window.__forceFlow=[];let last=-1;
   const fn=()=>{const x=probe();if(x.s&&x.s.t>last){last=x.s.t;window.__forceFlow.push({...x,wall:performance.now()});}window.__forceRaf=requestAnimationFrame(fn);};
   window.__forceRaf=requestAnimationFrame(fn);
  });
  await play.click();await wait(p,{min:6.25});r.filmEnd=await read(p);
 }finally{await cdp.send('Page.stopScreencast').catch(()=>{});await cdp.detach().catch(()=>{});r.frames=frames;save();}
 await wait(p,{min:20.55});await play.click();await settle(p);
 r.rows=await p.evaluate(()=>{cancelAnimationFrame(window.__forceRaf);return window.__forceFlow??[];});
 r.master=traceMetric(r.rows);
 const ts=frames.map(x=>x.timestamp).filter(Number.isFinite);
 r.native={n:frames.length,unique:new Set(frames.map(x=>x.sha256)).size,first:ts[0],last:ts.at(-1),maxWallGapS:Math.max(...ts.slice(1).map((x,i)=>x-ts[i]))};
 assert.ok(r.native.n>=90&&r.native.unique>=85);
 const clocks=r.rows.filter(x=>x.s.t>0&&x.dom!==null&&x.plot!==null);
 assert.ok(clocks.length>=365);
 r.clock={n:clocks.length,domStale:clocks.filter(x=>Math.abs(x.dom-x.s.t)>1e-9).length,plotStale:clocks.filter(x=>Math.abs(x.plot-x.s.t)>1e-9).length,
  maxDOMSeconds:Math.max(...clocks.map(x=>Math.abs(x.dom-x.s.t))),maxPlotSeconds:Math.max(...clocks.map(x=>Math.abs(x.plot-x.s.t))),
  maxShownEErrorJ:Math.max(...clocks.filter(x=>x.E!==null).map(x=>Math.abs(parseFloat(x.E)-x.s.mechanicalEnergy))),
  maxShownWErrorJ:Math.max(...clocks.filter(x=>x.W!==null).map(x=>Math.abs(parseFloat(x.W)-x.s.driveWorkJ)))};
 const held=await shot(p,r,'late','02-actual-late-held-angle-energy-and-fixed-theory-curve.png');
 r.theoryLate=await theory(p);assert.deepEqual(r.theoryBefore.curve,r.theoryLate.curve,'linear frequency curve is not based on actual trajectory or elapsed history');
 await p.waitForFunction(v=>Math.abs(Number(document.querySelector('[data-testid=shm-readouts]')?.dataset.sampleTime)-v)<1e-9&&Math.abs(Number(document.querySelector('[data-testid=uplot-container]')?.dataset.lastSampleT)-v)<1e-9,held.s.t);
 await p.waitForTimeout(100);assert.deepEqual(await read(p),held.s,'real pause holds the finite observed state');
 await t.getByTestId('btn-step').press('Enter');await wait(p,{t:held.s.t+1/60});await settle(p);
 r.heldStep=await p.evaluate(nativeInfo);oracle(r.heldStep.s);
 near(r.heldStep.s.t,r.heldStep.dom,1e-9,'pause Step DOM');near(r.heldStep.s.t,r.heldStep.plot,1e-9,'pause Step uPlot');save();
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
 await hud.getByRole('button',{name:/受迫振动与线性理论幅频峰/}).click();await wait(p,{t:0});await settle(p);
 r.beat=(await tid(p,'story-progress').innerText()).trim();assert.equal(r.beat,'4/6');
 const a=await shot(p,r,'start','11-real-compact-Story4-initial.png');a.cuts=cuts(a);a.theory=await theory(p).catch(e=>({notWitnessed:String(e)}));save();
 const play=tid(p,'fullscreen-controls').getByTestId('btn-play-pause');
 for(const [k,t,n] of [['cross',.52,'12-real-compact-Story4-crossing.png'],['left',1,'13-real-compact-Story4-first-return.png']]){
  await play.click();await wait(p,{min:t});await play.click();await settle(p);const z=await shot(p,r,k,n);z.cuts=cuts(z);z.theory=await theory(p).catch(e=>({notWitnessed:String(e)}));save();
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
 r.scene=await download(p,'btn-export-preset-json','forced-user-scene.json');for(const [k,v] of Object.entries(p0))assert.equal(JSON.parse(fs.readFileSync(scene,'utf8')).params[k],v);
 r.initialState=await read(p);r.initial=await print(p,ctx,'21-actual-forced-start-worksheet');save();
 await tid(p,'btn-close-export-studio').click();
 const step=tid(p,'topbar-transport').getByTestId('btn-step');
 for(let n=1;n<=60;n++){await step.press('Enter');await wait(p,{t:n/60});}
 r.actualLater=await read(p);oracle(r.actualLater);await drawer(p);r.laterPrint=await print(p,ctx,'22-actual-forced-t1-worksheet');save();
}
async function file(p,r){
 const inb=fs.readFileSync(scene);execFileSync('node',['apps/singlefile-exporter/export.mjs','--preset-file',scene,'--out',html],{encoding:'utf8',stdio:'pipe',timeout:120000});
 const b=fs.readFileSync(html);r.file={bytes:b.length,sha256:sha(b),sceneSha256:sha(inb)};save();
 await p.goto(pathToFileURL(html).href);assert.equal(new URL(p.url()).protocol,'file:');await wait(p,{t:0},'sf-canvas');await settle(p);
 const t=tid(p,'sf-shm-readouts');await t.scrollIntoViewIfNeeded();
 r.initial=await shot(p,r,'initial','31-real-file-origin-forced-t0.png');
 const s=p.getByRole('button',{name:'单步',exact:true});for(let i=1;i<=24;i++){await s.press('Enter');await wait(p,{t:i/60},'sf-canvas');}
 await t.scrollIntoViewIfNeeded();await settle(p);const a=await shot(p,r,'after','32-real-file-origin-forced-positive-heat.png');
 assert.ok(a.s.heatLostJ>0&&parseFloat(a.Q)>0&&parseFloat(a.W)>0);near(a.s.t,a.dom,1e-9,'true offline held readouts');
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
 await phase('true-stock-omega-slider-identity',{width:1280,height:720},nativeFrequency);
 await phase('true-native-forced-motion-and-late-frequency-window',{width:1280,height:720},clocks);
 await phase('real-generated-stock-Story4-compact',{width:1024,height:576},story);
 await phase('actual-forced-worksheet-and-user-scene',{width:1280,height:720},exports);
 await phase('actual-file-origin-driven-heat-and-work',{width:1280,height:800},file,true);
}catch(e){report.failure=String(e.stack??e);report.holds.push('init');}
finally{
 report.status=report.holds.length?'REAL_BASELINE_PARTIAL':'WITNESSES_READY_FOR_READBACK_NOT_STRICT';
 save();await browser?.close();if(server)await new Promise(r=>server.close(r));
 console.log(JSON.stringify(report.phases.map(x=>[x.name,x.status,x.error??null])));
 if(report.holds.length)process.exitCode=1;
}
