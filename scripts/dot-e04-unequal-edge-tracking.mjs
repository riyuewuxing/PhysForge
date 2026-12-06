import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const pin={source:'f4bb1d557b0a9bc7699b1e3028f3de93c44ba4ef',harness:process.env.GITHUB_SHA,run:process.env.GITHUB_RUN_ID},W=1280,Ht=720,dist='apps/web/dist',out='artifacts/e04-unequal-edge-tracking';
const preset='unequal-double-rod-momentum',model='em-induction-double-rod';
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const h=b=>createHash('sha256').update(b).digest('hex');
const parse=JSON.parse,file=n=>path.join(out,n);
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
 const p=path.join(d,e.name);return e.isDirectory()?walk(p):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,p),h(fs.readFileSync(p))]];
});
fs.mkdirSync(out,{recursive:true});
const report={source,pin,model,preset,viewport:[W,Ht],scope:'one native play/pause, two held independently restored layers, theme, reset; no old route replay',
 errors:[],requests:[],result:{},red:[],files:{},browser:null,status:'PENDING'};
let server,browser,ctx,page,film,origin,error;
const near=(a,b,d,m)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=d,m+': '+a+' vs '+b);
const id=(p,k)=>p.getByTestId(k);
const canvas=p=>id(p,'simulation-canvas');
const state=async p=>parse(await canvas(p).getAttribute('data-induction-rendered'));
const within=(x,a,b)=>Number.isFinite(x)&&x>=a&&x<=b;
const settle=(p,n=4)=>p.evaluate(async n=>{await document.fonts.ready;for(let i=0;i<n;i++)await new Promise(requestAnimationFrame);},n);
const meta=(name,buffer,kind)=>{const v={sha256:h(buffer),bytes:buffer.length,kind};report.files[name]=v;return v;};
const jpg=async(p,name)=>{const buf=await p.screenshot({path:file(name),timeout:9500});return meta(name,buf,'original full native viewport PNG');};
const write=(name,value)=>{const b=Buffer.from(JSON.stringify(value,null,2)+'\n');fs.writeFileSync(file(name),b);return meta(name,b,'native telemetry raw JSON plus noted relationships');};
async function phase(key,p,fn){
 try{await fn();report.result[key]='SCOPED_ASSERTED_AWAITING_RAW_REVIEW';}
 catch(e){error??=e;report.result[key]='RED_PRESERVE';report.red.push({key,error:String(e.stack??e)});
  if(p&&!p.isClosed())await jpg(p,'stopped-'+key+'.png').catch(()=>{});}
}
function painter(){
 const proto=CanvasRenderingContext2D.prototype,cs=new WeakMap(),tag='__e04Plot';
 const main=c=>c.canvas?.dataset?.testid==='simulation-canvas';
 const plot=()=>false;
 const newF=()=>({path:[],rect:null,rods:[],lines:[],marks:[],labels:[],plot:[],ticks:[]});
 const f=c=>{if(!cs.has(c.canvas))cs.set(c.canvas,newF());return cs.get(c.canvas);};
 const css=(c,x,y)=>{const m=c.getTransform(),r=c.canvas.getBoundingClientRect();return [(m.a*x+m.c*y+m.e)*r.width/c.canvas.width,(m.b*x+m.d*y+m.f)*r.height/c.canvas.height];};
 for(const k of ['clearRect','fillRect']){
  const orig=proto[k];proto[k]=function(x,y,w,h){
   const m=this.getTransform();
   if((main(this)||plot(this))&&x===0&&y===0&&w*m.a>=this.canvas.width-2&&h*m.d>=this.canvas.height-2)cs.set(this.canvas,newF());
   return orig.apply(this,arguments);
  };
 }
 const bp=proto.beginPath;proto.beginPath=function(){if(main(this)){const a=f(this);a.path=[];a.rect=null;}return bp.apply(this,arguments);};
 for(const k of ['moveTo','lineTo']){
  const orig=proto[k];proto[k]=function(x,y){if(main(this))f(this).path.push(css(this,x,y));return orig.apply(this,arguments);};
 }
 const rr=proto.roundRect;proto.roundRect=function(x,y,w,h,r){
  if(main(this)&&w>=9.5&&w<15&&h>w)f(this).rect=[...css(this,x,y),...css(this,x+w,y+h)];
  return rr.apply(this,arguments);
 };
 const ff=proto.fill;proto.fill=function(){
  if(main(this)&&f(this).rect&&this.fillStyle instanceof CanvasGradient)f(this).rods.push(f(this).rect);
  return ff.apply(this,arguments);
 };
 const tx=proto.fillText;proto.fillText=function(text,x,y){
  if(main(this)||plot(this)){
   const a=this.measureText(text),lo=css(this,x-a.actualBoundingBoxLeft,y-a.actualBoundingBoxAscent),hi=css(this,x+a.actualBoundingBoxRight,y+a.actualBoundingBoxDescent);
   (main(this)?f(this).labels:f(this).ticks).push({text,font:this.font,color:this.fillStyle,box:[...lo,...hi]});
  }return tx.apply(this,arguments);
 };
 const st=proto.stroke;proto.stroke=function(q){
  if(main(this)){
   const obj=f(this),zs=obj.path;
   if(zs.length===2)obj.lines.push({p:zs.slice(),width:this.lineWidth,color:this.strokeStyle});
   if(zs.length===4&&Math.abs(this.lineWidth-1.4)<.02){
    const [[x,y],[a,b],[c,d],[e,g]]=zs;
    if(Math.abs(a-x-8)<.15&&Math.abs(b-y-8)<.15&&Math.abs(c-a)<.15&&Math.abs(d-y)<.15&&Math.abs(e-x)<.15&&Math.abs(g-b)<.15)
     obj.marks.push({box:[x-.7,y-.7,a+.7,b+.7],diagonals:zs.slice(),color:this.strokeStyle});
   }
  }
  if(plot(this)&&q?.[tag]?.length>=4)f(this).plot.push({p:q[tag].map(([x,y])=>css(this,x,y)),color:this.strokeStyle});
  return st.apply(this,arguments);
 };
 window.__e04LivePaint=()=>{
  const d=document.querySelector('[data-testid=simulation-canvas]');
  if(!d)return null;
  const a=cs.get(d);
  return a?{rods:a.rods.slice(-4),marks:a.marks.length,
   current:a.lines.filter(z=>Math.abs(z.width-3.6)<.01).map(z=>z.p),
   labels:a.labels.filter(z=>/^(?:B =|I =|F安|不同杆长)/.test(z.text))}:null;
 };
 window.__e04Shot=(k)=>{
  const d=document.querySelector('[data-testid="'+k+'"]'),p=d.getBoundingClientRect(),a=cs.get(d)??newF(),file=k==='sf-canvas';
  const pl=document.querySelector('[data-testid="'+(file?'sf-uplot':'uplot-container')+'"] canvas'),q=pl&&cs.get(pl);
  const chrome=['right-control-panel','floating-scope-dock','fullscreen-formula','fullscreen-title','fullscreen-controls','story-hud'].flatMap(k=>{
   const r=document.querySelector('[data-testid="'+k+'"]')?.getBoundingClientRect();return r?.width&&r?.height?[{key:k,box:[r.left,r.top,r.right,r.bottom]}]:[];
  });
  return {s:JSON.parse(d.dataset.inductionRendered??'null'),v:JSON.parse(d.dataset.inductionView??'null'),canvas:[p.x,p.y,p.width,p.height,d.width,d.height],chrome,
   rods:a.rods.slice(-6),labels:a.labels.slice(-35),lines:a.lines.slice(-140),marks:a.marks.slice(-25),
   plot:q?{lines:q.plot.slice(-16),ticks:q.ticks.slice(-45)}:null};
 };
}

function installTrace(){
 const get=k=>document.querySelector('[data-testid="'+k+'"]');
 const J=v=>{try{return JSON.parse(v??'null');}catch{return null;}};
 const tr=window.__unequalTrace={events:[],rows:[],collect:false};
 // This records standard Chromium trusted events, never calls a store or
 // synthesizes the browser's play/pause or checkbox changes.
 function control(e){
  const th=e.target,d=th.closest?.('[data-testid=topbar] button,[data-testid=right-control-panel] label,[data-testid=right-control-panel] summary');
  if(!d)return;
  const test=d.dataset.testid,k=test??(d.matches('summary')?'details':'layer'),
    layer=d.querySelector?.('input[type=checkbox]'),tid=get('simulation-canvas');
  if(!['btn-play-pause','btn-reset','details','layer'].includes(k)||k==='layer'&&!layer)return;
  tr.events.push({k,type:e.type,trusted:e.isTrusted,wallMs:performance.now(),
   aria:d.getAttribute('aria-label'),label:d.textContent.trim(),
   checked:layer?.checked??null,t:J(tid?.dataset.inductionRendered)?.t??null});
 }
 document.addEventListener('click',control,true);
 document.addEventListener('change',control,true);
 const series=()=>{
  const n=get('uplot-container'),q=n?.getBoundingClientRect();
  if(!n||!q?.width||!q.height)return null;
  return {raw:J(n.dataset.e04LastSample),n:Number(n.dataset.sampleCount??0),a:n.dataset.plotChannelA??null,b:n.dataset.plotChannelB??null,
   units:get('floating-scope-dock')?.dataset.scopeUnits??null};
 };
 window.__unequalPlotActual=series;
 function loop(now){
  if(tr.collect&&tr.rows.length<3000){
   const d=get('simulation-canvas'),s=J(d?.dataset.inductionRendered),view=J(d?.dataset.inductionView);
   if(s&&view)tr.rows.push({wallMs:now,observedMs:performance.now(),s,view,plot:series(),
    paint:window.__e04LivePaint?.()??null,control:get('btn-play-pause')?.getAttribute('aria-label')});
  }
  requestAnimationFrame(loop);
 }
 requestAnimationFrame(loop);
}
function oracle(t){
 const z=Math.exp(-.972*t),q=(8/3)/.972*(-Math.expm1(-.972*t));
 return {D:4.8*z,current:2.88*z,v1:4/3+8/3*z,v2:8/3-8/3*z,x1:1.5+4/3*t+q,x2:.3+8/3*t-q,momentum:4.8};
}
function validStock(s){
 assert.equal(s.rodMode,'double');assert.equal(s.railWidth,1.2);assert.equal(s.railWidth2,.6);assert.equal(s.magneticB,1.5);
 assert.ok(s.t>=0&&s.x1>s.x2,'physically separated rods, not a collision example');
}
const labels=p=>p.labels.map(x=>x.text);
const stat=v=>({n:v.length,min:v.length?Math.min(...v):null,max:v.length?Math.max(...v):null,
 median:v.length?v.slice().sort((a,b)=>a-b)[Math.floor(v.length/2)]:null});
function marks(q){
 const p=q.paint,v=q.view,s=q.s;assert.ok(p&&v,'actual painted stage, not telemetry alone');
 const k=.24*Math.min(v.width,v.height)*v.scale;
 const bodies=p.rods.map(b=>({b,x:(b[0]+b[2])/2,L:(b[3]-b[1]-24)/k}));
 const a=bodies.find(x=>Math.abs(x.L-1.2)<.002),b=bodies.find(x=>Math.abs(x.L-.6)<.002);
 assert.ok(a&&b,'native painted long and short conductor bodies');
 assert.ok(a.b[0]>b.b[2]&&[a,b].every(x=>within(x.b[0],0,v.width)&&within(x.b[2],0,v.width)&&within(x.b[1],0,v.height)&&within(x.b[3],0,v.height)),
  'both true rendered bodies visible and separated in the native stage');
 near(a.x-b.x,(s.x1-s.x2)*k,.05,'same-state drawn conductor separation');
 return {a,b,k,pixelAirGap:a.b[0]-b.b[2],physicalAirGap:s.x1-s.x2};
}
async function raw(p,name){
 const d=await canvas(p).evaluate(async c=>{
  const b=c.getBoundingClientRect(),ctx=c.getContext('2d'),a=ctx.getImageData(0,0,c.width,c.height),
   hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',a.data))].map(x=>x.toString(16).padStart(2,'0')).join('');
  return {rawSHA256:hash,rawBytes:a.data.byteLength,rect:[b.x,b.y,b.width,b.height,c.width,c.height],
   png:c.toDataURL('image/png').split(',')[1],s:JSON.parse(c.dataset.inductionRendered),view:JSON.parse(c.dataset.inductionView),
   paint:window.__e04LivePaint(),plot:window.__unequalPlotActual(),theme:document.documentElement.dataset.theme??null};
 });
 const bin=Buffer.from(d.png,'base64');delete d.png;
 fs.writeFileSync(file(name),bin);d.original=meta(name,bin,'original direct canvas serialization, not composited locator screenshot');return d;
}
async function filmOne(p){
 const u=new URL(origin+'/PhysForge/');
 u.searchParams.set('model',model);u.searchParams.set('preset',preset);
 await p.goto(u.toString(),{waitUntil:'domcontentloaded'});
 await p.waitForFunction(k=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===k,model);
 const stock=id(p,'preset-select');await stock.waitFor({state:'visible'});
 const deep=await stock.inputValue();
 if(deep!==preset)await stock.selectOption(preset);
 await p.waitForFunction(k=>{
  const c=document.querySelector('[data-testid=simulation-canvas]'),ui=document.querySelector('[data-testid=preset-select]');
  const s=JSON.parse(c?.dataset.inductionRendered??'null');
  return ui?.value===k&&s?.t===0&&s?.v1===4&&s?.v2===0&&s?.x1===1.5&&s?.x2===.3&&s?.railWidth===1.2&&s?.railWidth2===.6;
 },preset);
 const transport=id(p,'topbar-transport'),play=transport.getByTestId('btn-play-pause');
 if(await id(p,'btn-expand-oscilloscope').isVisible())await id(p,'btn-expand-oscilloscope').click();
 await settle(p);const initial=await state(p);validStock(initial);
 assert.equal(await play.getAttribute('aria-label'),'运行');assert.equal(await transport.getByLabel('播放倍速').inputValue(),'1');
 report.initial={deepLinkApplied:deep===preset,selected:await stock.inputValue(),ui:'paused t=0; long rod already has physical v1=4 m/s',clock:initial,
  direct:await raw(p,'00-paused-stock-direct-canvas.png'),photo:await jpg(p,'00-paused-stock-native-viewport.png')};
 await p.evaluate(()=>{window.__unequalTrace.collect=true;});
 await p.waitForFunction(()=>window.__unequalTrace.rows.length>=14);
 await play.click();await p.waitForFunction(()=>document.querySelector('[data-testid=topbar-transport] [data-testid=btn-play-pause]')?.getAttribute('aria-label')==='暂停');
 await p.waitForFunction(()=>{
  const s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.inductionRendered??'null');
  return s?.t>=4.34;
 },null,{timeout:10000});
 await play.click();
 await p.waitForFunction(()=>document.querySelector('[data-testid=topbar-transport] [data-testid=btn-play-pause]')?.getAttribute('aria-label')==='运行');
 await settle(p,5);
 const held=await state(p);report.held={s:held,photo:await jpg(p,'01-paused-after-4p3-native-viewport.png')};
 await p.waitForFunction(t=>window.__unequalTrace.rows.filter(x=>x.s.t===t).length>=24,held.t);
 const trail=await p.evaluate(()=>{
  window.__unequalTrace.collect=false;
  return {events:window.__unequalTrace.events.slice(),rows:window.__unequalTrace.rows.slice()};
 });
 write('actual-unequal-native-raf-trace.json',trail);
 const e=trail.events.filter(x=>x.k==='btn-play-pause'&&x.type==='click');
 assert.equal(e.length,2);assert.deepEqual(e.map(x=>[x.aria,x.trusted]),[['运行',true],['暂停',true]]);
 const seq=trail.rows,beg=seq.filter(x=>x.wallMs<=e[0].wallMs),frozen=seq.filter(x=>x.wallMs>=e[1].wallMs+47);
 assert.ok(beg.length>=9&&beg.every(x=>x.s.t===0&&x.s.v1===4&&x.s.v2===0),'meaningful paused lead-in at the genuine nonzero starting velocity');
 assert.ok(frozen.length>=14&&frozen.every(x=>JSON.stringify(x.s)===JSON.stringify(held)),'paused painted state is actually frozen across RAF');
 assert.ok(held.t>=4.3&&held.t<4.65&&held.current>.02);
 const uniq=seq.filter((x,i)=>i===0||x.s.t!==seq[i-1].s.t);
 assert.ok(uniq.length>=125&&uniq.at(-1).s.t===held.t);
 const errs={},pG=[],vG=[],frameSteps=[],wallSteps=[];
 const remember=(k,d)=>{errs[k]=Math.max(errs[k]??0,Math.abs(d));};
 for(let i=0;i<uniq.length;i++){
  const x=uniq[i],s=x.s,m=oracle(s.t);validStock(s);
  for(const k of ['current','v1','v2','x1','x2'])remember(k,s[k]-m[k]);
  remember('D',1.2*s.v1-.6*s.v2-m.D);remember('Pw',2*.6*s.v1+1.2*s.v2-m.momentum);
  if(i){
   const q=uniq[i-1];assert.ok(s.t>q.s.t&&s.current<q.s.current,'forward fixed-clock sequence and decaying signed current');
   frameSteps.push(s.t-q.s.t);wallSteps.push(x.wallMs-q.wallMs);
  }
  const g=marks(x);pG.push(g.physicalAirGap);vG.push(g.pixelAirGap);
  assert.equal(x.paint.marks,21);assert.equal(x.paint.current.length,4);
  assert.ok(labels(x.paint).some(y=>y==='I = '+s.current.toFixed(2)+' A'));
 }
 assert.ok(Object.values(errs).every(x=>x<2e-8));assert.ok(Math.max(...frameSteps)<.14,'actually sampled physical paint continuity, no coarse gap');
 const ps=seq.filter(x=>Number.isFinite(x.plot?.raw?.t)),dedup=ps.filter((x,i)=>i===0||x.plot.raw.t!==ps[i-1].plot.raw.t);
 assert.ok(dedup.length>8,'unmodified native scope reported actual samples at their own clock');
 const samples=dedup.map(x=>{
  const q=x.plot.raw,m=oracle(q.t),a=x.plot.a,b=x.plot.b;
  return {wallMs:x.wallMs,stageT:x.s.t,plotT:q.t,lagSeconds:x.s.t-q.t,channels:[a,b],values:[q.a,q.b],count:x.plot.n,
   residualA:Number.isFinite(m[a])?q.a-m[a]:null,residualB:Number.isFinite(m[b])?q.b-m[b]:null};
 });
 const allLags=ps.map(x=>x.s.t-x.plot.raw.t);
 assert.ok(samples.every(x=>x.residualA===null||Math.abs(x.residualA)<2e-8)&&samples.every(x=>x.residualB===null||Math.abs(x.residualB)<2e-8),'scope compared at its own sample time, never assumed simultaneous');
 report.filmWitness={start:uniq[0].s,last:uniq.at(-1).s,eligibleRafs:seq.length,physicalStates:uniq.length,
  playPauseEvents:e,realPlaybackWallSeconds:(e[1].wallMs-e[0].wallMs)/1000,
  clockGaps:stat(frameSteps),rafWallGapsMs:stat(wallSteps),minimumPhysicalGap:Math.min(...pG),minimumNativeInkGapCSS:Math.min(...vG),
  independentMaxErrors:errs,pausedLeadInCount:beg.length,pausedTailCount:frozen.length,
  actualPlot:{count:ps.length,distinct:dedup.length,lagS:stat(allLags),first:samples[0],last:samples.at(-1),
   worstA:Math.max(0,...samples.map(x=>Math.abs(x.residualA??0))),worstB:Math.max(0,...samples.map(x=>Math.abs(x.residualB??0)))}};
 write('actual-scope-clock-witness.json',samples);
 const delta=uniq.slice(1).map((x,i)=>{
  const p=uniq[i],v=x.view,w=p.view;
  return {from:p.s.t,to:x.s.t,dx:v.offsetX-w.offsetX,dy:v.offsetY-w.offsetY,dscale:v.scale-w.scale,wallMs:x.wallMs-p.wallMs,
   rods:x.paint.rods.map((q,k)=>q[0]-(p.paint.rods[k]?.[0]??q[0]))};
 });
 const risk=delta.filter(x=>x.to>.15&&x.from<.65);
 assert.ok(risk.length>=20);
 const worst=(data,k)=>Math.max(...data.map(x=>Math.abs(x[k])));
 report.edge={oldProof:{run:47445765113,artifact:15900495208,jump:{at:.3625,dx:20.6304,dy:17.06}},exactRiskRows:risk,
   maxNearTrigger:{dx:worst(risk,'dx'),dy:worst(risk,'dy'),scale:worst(risk,'dscale')},
   maxFullWindow:{dx:worst(delta,'dx'),dy:worst(delta,'dy'),scale:worst(delta,'dscale')}};
 assert.ok(worst(risk,'dx')<9&&worst(risk,'dy')<3.5,JSON.stringify(report.edge.maxNearTrigger));
 assert.ok(uniq.every(q=>q.view.bounds.left>=q.view.safe.left-.5&&q.view.bounds.right<=q.view.safe.right+.5&&q.view.bounds.top>=q.view.safe.top-.5&&q.view.bounds.bottom<=q.view.safe.bottom+.5),'actual camera supports entire qualification safe region');
}
async function restore(p,key,word){
 const panel=id(p,'right-control-panel'),details=panel.locator('summary').filter({hasText:'更多参数与图层'});
 const box=panel.getByRole('checkbox',{name:word,exact:true});
 if(!await box.isVisible())await details.click();
 await box.scrollIntoViewIfNeeded();await settle(p);
 const head=await raw(p,'layer-'+key+'-before.png');
 assert.ok(await box.isChecked());
 const begin=await p.evaluate(()=>window.__unequalTrace.events.length);
 await box.click();await settle(p,6);
 const off=await raw(p,'layer-'+key+'-off.png'),unchecked=!(await box.isChecked());
 await box.click();await settle(p,6);
 const end=await raw(p,'layer-'+key+'-restored.png'),checked=await box.isChecked();
 const actions=await p.evaluate(n=>window.__unequalTrace.events.slice(n),begin);
 const cur=q=>q.paint.current.length,fld=q=>q.paint.marks;
 const I=q=>Number(labels(q.paint).some(x=>x.startsWith('I =')));
 const stateExact=[off,end].every(d=>JSON.stringify(d.s)===JSON.stringify(head.s)),
  cameraExact=[off,end].every(d=>JSON.stringify(d.view)===JSON.stringify(head.view)),
  measuredBodyExact=[off,end].every(d=>JSON.stringify(d.paint.rods)===JSON.stringify(head.paint.rods));
 (report.layers??={})[key]={head,off,end,actions,unchecked,checked,stateExact,cameraExact,measuredBodyExact,
  signedCurrentPaint:[cur(head),cur(off),cur(end)],fieldCrosses:[fld(head),fld(off),fld(end)],
  currentNumericLabel:[I(head),I(off),I(end)],exactRestoredRGBA:head.rawSHA256===end.rawSHA256,
  exactRestoredPNG:head.original.sha256===end.original.sha256};
 assert.ok(unchecked&&checked&&actions.some(x=>x.trusted&&x.type==='change'&&x.checked===false)&&actions.some(x=>x.trusted&&x.type==='change'&&x.checked===true));
 assert.ok(stateExact&&cameraExact&&measuredBodyExact&&head.s.t===report.held.s.t&&head.s.t>=4.3);
 if(key==='current'){
  assert.deepEqual([cur(head),cur(off),cur(end)],[4,0,4]);assert.deepEqual([I(head),I(off),I(end)],[1,0,1]);
  assert.deepEqual([fld(head),fld(off),fld(end)],[21,21,21]);
 }else{
  assert.deepEqual([fld(head),fld(off),fld(end)],[21,0,21]);assert.deepEqual([cur(head),cur(off),cur(end)],[4,4,4]);
 }
 assert.notEqual(head.rawSHA256,off.rawSHA256,'actual Canvas pixels differ when the real layer is off');
 assert.equal(head.rawSHA256,end.rawSHA256,'original held full-resolution Canvas RGBA exact');
 assert.equal(head.original.sha256,end.original.sha256,'actual direct Canvas PNG exact after the layer is restored');
}
async function lightAndReset(p){
 const tools=id(p,'btn-tools-menu');
 await tools.click();await id(p,'btn-theme').click();
 await p.waitForFunction(()=>document.documentElement.dataset.theme==='projector');
 if(await id(p,'tools-menu').isVisible())await tools.click();
 await settle(p,8);const hold=await state(p);
 report.light={s:hold,direct:await raw(p,'same-held-projector-marks-direct-canvas.png'),photo:await jpg(p,'same-held-projector-native-viewport.png')};
 assert.deepEqual(hold,report.held.s);
 assert.equal(report.light.direct.paint.marks,21);assert.equal(report.light.direct.paint.current.length,4);
 const transport=id(p,'topbar-transport');
 await transport.getByTestId('btn-reset').click();
 await p.waitForFunction(v=>document.querySelector('[data-testid=preset-select]')?.value===v,preset);
 await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.inductionRendered??'null')?.t===0);
 await settle(p,12);
 const after=await state(p),plot=await p.evaluate(()=>window.__unequalPlotActual()),events=await p.evaluate(()=>window.__unequalTrace.events.slice());
 report.reset={after,plot,events,timeControl:await transport.getByTestId('btn-play-pause').getAttribute('aria-label'),photo:await jpg(p,'trusted-reset-stock-native-viewport.png')};
 assert.deepEqual(after,report.initial.clock);assert.equal(report.reset.timeControl,'运行');
 assert.ok(events.some(x=>x.k==='btn-reset'&&x.type==='click'&&x.trusted&&x.t>4.3));
 if(Number.isFinite(plot?.raw?.t))assert.equal(plot.raw.t,0,'native reset does not leave stale last plot time');
}
try{
 const seal=parse(fs.readFileSync(path.join(dist,'t02-build-provenance.json'),'utf8'));report.build=seal;
 const keys=['source','harness','run'];
 for(const k of keys)assert.equal(seal[k],pin[k],k+' must match the independently read frozen artifact');
 const files=walk(dist);
 assert.equal(files.length,seal.files);assert.equal(h(fs.readFileSync(path.join(dist,'index.html'))),seal.indexSha256);
 assert.equal(h(JSON.stringify(files)),seal.distSha256);
 ({origin,server}=await startDistServer());browser=await launchBrowser();report.browser=browser.version();
 ctx=await browser.newContext({viewport:{width:W,height:Ht},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',
  recordVideo:{dir:process.env.RUNNER_TEMP?path.join(process.env.RUNNER_TEMP,'e04-motion-video'):file('.raw-recorder-tmp'),size:{width:W,height:Ht}}});
 await ctx.addInitScript(painter);await ctx.addInitScript(installTrace);page=await ctx.newPage();film=page.video();page.setDefaultTimeout(12000);
 page.on('pageerror',e=>report.errors.push(e.message));
 page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))report.requests.push(r.url());});
 await phase('native-continuous-play-and-pause',page,()=>filmOne(page));
 // Prior held layer, theme, and reset proofs reused; only camera motion changed.
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.requests,[]);
}catch(e){error??=e;report.red.push({key:'outer',error:String(e.stack??e)});}
finally{
 if(ctx)await ctx.close().catch(e=>{error??=e;report.red.push({key:'recordVideoContextClose',error:String(e)});});
 if(film)try{
  const n='unequal-native-1280x720-original.webm';await film.saveAs(file(n));
  const b=fs.readFileSync(file(n));assert.ok(b.length>20000);meta(n,b,'untrimmed Chromium Playwright native recording, not reencoded or synthesized');
 }catch(e){error??=e;report.red.push({key:'native-video-file',error:String(e)});}
 if(browser)await browser.close().catch(()=>{});if(server)await new Promise(r=>server.close(r));
 report.status=error?'RED_NATIVE_PARTIAL_PRESERVE':'SCOPED_RECORDING_AND_LAYERS_AWAITING_ORIGINAL_REVIEW';
 fs.writeFileSync(file('report.json'),JSON.stringify(report,null,2)+'\n');
 if(error){console.error(error);process.exitCode=1;}
}
