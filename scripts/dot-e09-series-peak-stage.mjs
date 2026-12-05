import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {startDistServer} from './visual-audit.mjs';

const model='em-lc-rlc-oscillation',preset='rlc-series-resonance-peak',dist='apps/web/dist',out='artifacts/v4-e09-series-peak-stage';
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const scope=process.env.PHYSFORGE_E09_SCOPE??'baseline',product=process.env.PHYSFORGE_PRODUCT_SHA;
const W0=Math.sqrt(40),WD=Math.sqrt(24),T0=2*Math.PI/W0;
const sha=b=>createHash('sha256').update(b).digest('hex');
const files=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
 const p=path.join(d,e.name);return e.isDirectory()?files(p):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,p),sha(fs.readFileSync(p))]];
});
const close=(a,b,t,why)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=t,why+': '+a+' vs '+b);
const signval=x=>Number.parseFloat((x??'').replace('−','-'));
const report={source,product,model,preset,scope,seal:null,phases:{},red:[],holds:[],images:{},errors:[],network:[]};
fs.mkdirSync(out,{recursive:true});let browser,server,origin,failed;
const by=(p,id)=>p.getByTestId(id),id=f=>f?'sf-canvas':'simulation-canvas';
const canvas=(p,f=false)=>by(p,id(f)),read=async(p,f=false)=>JSON.parse(await canvas(p,f).getAttribute('data-lc-rendered'));
const play=p=>p.locator('[data-testid=topbar] [data-testid=btn-play-pause]');
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const wait=(p,t)=>p.waitForFunction(t=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.lcRendered??'null')?.t>=t,t,{timeout:9000});
const notes=(p,query)=>p.locator(query).evaluateAll(c=>c.flatMap(v=>[...v.querySelectorAll('annotation')].map(n=>n.textContent)));
function physical(s,w=W0){
 assert.ok(s);assert.deepEqual([s.mode,s.inductanceH,s.capacitanceF,s.resistanceR,s.initialChargeC,s.driveVoltAmpUm,s.responseKind],['rlc-ac-resonance',.25,.1,2,0,10,1]);
 close(s.driveOmega,w,1e-12,'same actual drive omega');
 // The raw stock uses 1/sqrt(L*C), which differs from sqrt(40) by one
 // representable value. Once identified, reason from the actual frequency.
 w=s.driveOmega;
 const xl=.25*w,xc=1/(.1*w),dx=xl-xc,Z=Math.hypot(2,dx),im=10/Z,phase=Math.atan2(dx,2);
 for(const [k,x] of Object.entries({reactanceL:xl,reactanceC:xc,impedanceR:2,impedanceMag:Z,referenceCurrentPeak:im,referencePhaseRad:phase,naturalPeriod:T0}))
  close(s[k],x,1e-11,'actual theoretical frequency relation '+k);
 const iSS=im*Math.cos(w*s.t-phase),qSS=im/w*Math.sin(w*s.t-phase);
 const A=im/w*Math.sin(phase),B=(-im*Math.cos(phase)+4*A)/WD,alpha=Math.exp(-4*s.t);
 const q=qSS+alpha*(A*Math.cos(WD*s.t)+B*Math.sin(WD*s.t));
 const i=iSS+alpha*((-4*A+B*WD)*Math.cos(WD*s.t)+(-A*WD-4*B)*Math.sin(WD*s.t));
 const va=10*Math.cos(w*s.t),ec=5*q*q,el=.125*i*i;
 for(const [k,x] of Object.entries({chargeQ:q,currentI:i,uDriveV:va,uCapV:q/.1,uResV:2*i,uIndV:va-2*i-q/.1,energyElectricJ:ec,energyMagneticJ:el,totalEmEnergyJ:ec+el,lossPowerW:2*i*i,drivePowerW:va*i}))
  close(s[k],x,5e-7,'actual signed driven '+k);
 close(s.totalEmEnergyJ+s.jouleHeatJ,s.sourceWorkJ,1e-7,'independently integrated work−heat ledger');
 return {s,reference:{xl,xc,dx,Z,im,phase,particularI:iSS,particularQ:qSS,transientI:i-iSS,transientQ:q-qSS}};
}
function verifyFormula(a,o){
 assert.ok(a.includes('|Z|=\\sqrt{R^2+(X_L-X_C)^2}'),'promised impedance card');
 assert.ok(a.some(x=>x.includes('|Z|='+o.reference.Z.toFixed(3)+'\\,\\Omega')&&x.includes('I_m='+o.reference.im.toFixed(3)+'\\,\\mathrm A')),'actual predicted peak, not the instantaneous sample');
 if(scope!=='baseline')assert.ok(a.some(x=>x.startsWith('X_L-X_C='+o.reference.dx.toFixed(3)+'\\,\\Omega')),
  'new stock card must use the actual, signed net reactance in Ohms');
 assert.ok(a.includes('u_L+Ri+q/C=u_s')&&a.includes('E_C+E_L+Q_{\\rm heat}=E_0+W_s'));
 assert.ok(a.some(x=>x.startsWith('i='+o.s.currentI.toFixed(3)+'\\,\\mathrm A')),'real signed i in separate card');
}
async function photo(p,key,loc){
 const n=key+'.png',o={path:path.join(out,n),timeout:12000};
 const b=loc?await loc.screenshot(o):await p.screenshot(o);
 report.images[n]={bytes:b.length,sha256:sha(b),viewport:p.viewportSize(),origin:loc?'native locator original':'native viewport original'};return n;
}
async function phase(name,p,f){
 try{await f();report.phases[name]='NATIVE_ASSERTED_PENDING_VISUAL';}
 catch(e){failed??=e;report.phases[name]='RED_PRESERVE_NATIVE';report.red.push({name,error:String(e.stack??e)});if(p&&!p.isClosed())await photo(p,'stopped-'+name).catch(()=>{});}
}

function painter(){
 const p=CanvasRenderingContext2D.prototype,draws=new WeakMap(),gradients=new WeakMap(),tag='__e09PathLines';
 const main=c=>['simulation-canvas','sf-canvas'].includes(c.canvas?.dataset?.testid);
 const plot=c=>Boolean(c.canvas?.closest('[data-testid=uplot-container],[data-testid=sf-uplot]'));
 const rec=c=>{let d=draws.get(c.canvas);if(!d){d={path:[],labels:[],rects:[],fills:[],traces:[],ticks:[],arcs:[]};draws.set(c.canvas,d);}return d;};
 const css=(c,x,y)=>{const m=c.getTransform(),b=c.canvas.getBoundingClientRect();return {x:(m.a*x+m.c*y+m.e)*b.width/c.canvas.width,y:(m.b*x+m.d*y+m.f)*b.height/c.canvas.height};};
 const f=p.fillRect,clear=p.clearRect,g=p.createLinearGradient,stop=CanvasGradient.prototype.addColorStop;
 const reset=(c,x,y,w,h)=>{if(x===0&&y===0&&w>=c.canvas.width-1&&h>=c.canvas.height-1){
  const d=rec(c);d.path=[];d.labels=[];d.rects=[];d.fills=[];d.traces=[];d.ticks=[];d.arcs=[];
 }};
 p.clearRect=function(x,y,w,h){if(main(this)||plot(this))reset(this,x,y,w,h);return clear.apply(this,arguments);};
 p.fillRect=function(x,y,w,h){if(main(this)||plot(this))reset(this,x,y,w,h);
  if(main(this)&&typeof this.fillStyle==='object'&&gradients.has(this.fillStyle)&&w>2&&h>.15)
   rec(this).fills.push({a:css(this,x,y),b:css(this,x+w,y+h),color:gradients.get(this.fillStyle)});
  return f.apply(this,arguments);};
 p.createLinearGradient=function(){const q=g.apply(this,arguments);gradients.set(q,'');return q;};
 CanvasGradient.prototype.addColorStop=function(o,c){if(o===0&&gradients.has(this))gradients.set(this,c);return stop.apply(this,arguments);};
 const rect=p.strokeRect;p.strokeRect=function(x,y,w,h){if(main(this))rec(this).rects.push({a:css(this,x,y),b:css(this,x+w,y+h),color:this.strokeStyle});return rect.apply(this,arguments);};
 const ft=p.fillText;p.fillText=function(s,x,y,maxWidth){
  if(main(this)||plot(this)){
   const m=this.measureText(String(s)),factor=maxWidth>0?Math.min(1,maxWidth/Math.max(1,m.width)):1,a=css(this,x-m.actualBoundingBoxLeft*factor,y-m.actualBoundingBoxAscent),b=css(this,x+m.actualBoundingBoxRight*factor,y+m.actualBoundingBoxDescent);
   const v={s:String(s),x,y,at:css(this,x,y),left:a.x,right:b.x,top:a.y,bottom:b.y,font:this.font,color:this.fillStyle,factor,maxWidth:maxWidth??null};
   (main(this)?rec(this).labels:rec(this).ticks).push(v);
  }return ft.apply(this,arguments);
 };
 const begin=p.beginPath;p.beginPath=function(){if(main(this))rec(this).path=[];return begin.apply(this,arguments);};
 for(const k of ['moveTo','lineTo']){
  const base=p[k];p[k]=function(x,y){if(main(this))rec(this).path.push(css(this,x,y));return base.apply(this,arguments);};
 }
 const arc0=p.arc;p.arc=function(x,y,r,sa,ea){
  if(main(this)&&Math.abs(ea-sa)>6){const a=css(this,x,y),b=css(this,x+r,y);rec(this).arcs.push({center:a,r:Math.abs(b.x-a.x),stroke:this.strokeStyle});}
  return arc0.apply(this,arguments);
 };
 const Path=window.Path2D;
 class RecordedPath extends Path{
  constructor(...args){super(...args);this[tag]=args[0]?.[tag]?.slice()??[];}
  moveTo(x,y){this[tag]?.push([x,y]);return super.moveTo(x,y);}
  lineTo(x,y){this[tag]?.push([x,y]);return super.lineTo(x,y);}
 }
 window.Path2D=RecordedPath;
 const stroke=p.stroke;p.stroke=function(q){
  if(main(this)){
   const d=rec(this);if(d.path.length===2||d.path.length===41||d.path.length===81||(d.path.length>=171&&d.path.length<=174))d.traces.push({color:this.strokeStyle,kind:d.path.length,points:d.path.slice()});
  }
  if(plot(this)&&q?.[tag]?.length>=8)rec(this).traces.push({color:this.strokeStyle,points:q[tag].map(([x,y])=>css(this,x,y))});
  return stroke.apply(this,arguments);
 };
 window.__lcFreeProof={read(id){
  const c=document.querySelector('[data-testid="'+id+'"]'),b=c.getBoundingClientRect(),d=draws.get(c)??{};
  const overlays=['right-control-panel','floating-scope-dock','fullscreen-formula','fullscreen-title','fullscreen-controls','story-hud'].flatMap(id=>{
   const r=document.querySelector('[data-testid="'+id+'"]')?.getBoundingClientRect();return r&&r.width&&r.height?[{id,left:r.left-b.left,right:r.right-b.left,top:r.top-b.top,bottom:r.bottom-b.top}]:[];
  });
  const z=document.querySelector('[data-testid="'+(id==='sf-canvas'?'sf-uplot':'uplot-container')+'"] canvas'),sc=z&&draws.get(z);
  return {state:JSON.parse(c.dataset.lcRendered),view:JSON.parse(c.dataset.lcView??'null'),canvas:{x:b.x,y:b.y,width:b.width,height:b.height,back:[c.width,c.height]},
   labels:d.labels?.slice(-40)??[],rects:d.rects?.slice(-28)??[],fills:d.fills?.slice(-18)??[],traces:d.traces?.slice(-90)??[],arcs:d.arcs?.slice(-24)??[],overlays,
   plot:sc?{ticks:sc.ticks.slice(-50),traces:sc.traces.slice(-18)}:null};
 }};
}

const painted=(p,f=false)=>p.evaluate(k=>window.__lcFreeProof.read(k),id(f));
const box=(a,b)=>({left:Math.min(a.x,b.x),top:Math.min(a.y,b.y),right:Math.max(a.x,b.x),bottom:Math.max(a.y,b.y)});
const ix=(a,b)=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>.6&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>.6;
function dims(d){
 const v=d.view,k=.24*Math.min(v.width,v.height)*v.scale,px=.45*v.width+v.offsetX,py=.5*v.height+v.offsetY;
 return {k,map:(x,y)=>({x:px+x*k,y:py-y*k})};
}
function coverage(d,key,{expectedFull=true}={}){
 const {k,map}=dims(d),state=d.state,refs=physical(state,state.driveOmega).reference;
 const labels=d.labels.filter(x=>/^(i=|q=|uC=|uL=|u源=|Iₘ\(ω\)|参考 Iₘ|X_L=|X_C=|\|Z\|=|R=|ω=|ω₀=|串联 RLC|解析响应参考)/.test(x.s));
 const h=labels.find(x=>x.s.startsWith('q='));
 const mainRects={circuit:box(map(-2.995,1.18),map(-.19,-1.15)),
   response:box(map(.33,1.33),map(2.94,-1.02)),
   ledger:box(map(-2.8,-1.26),map(2.8,-1.38)),rail:box(map(-2.6,-1.90),map(2.6,-2.23))};
 const near=(pts,targets,t=1)=>pts?.length===targets.length&&targets.every((p,i)=>Math.hypot(pts[i].x-p.x,pts[i].y-p.y)<t);
 const circle=(x,y,r)=>{const t=map(x,y);return d.arcs.find(o=>Math.hypot(o.center.x-t.x,o.center.y-t.y)<1&&Math.abs(o.r-r*k)<.7)};
 const scale=Math.min(1.45/2,.43/Math.max(refs.xl,refs.xc)); // first term is the stock 1.45/R
 const at=map(1.05,-.24),horizontal=map(1.05+2*scale,-.24),up=map(1.05,-.24+refs.xl*scale),down=map(1.05,-.24-refs.xc*scale),
  resultant=map(1.05+2*scale,-.24+refs.dx*scale);
 const has=(pair,color)=>d.traces.some(u=>near(u.points,pair)&&(!color||u.color===color));
 const vectors={start:at,up,down,horizontal,resultant,measuredUp:has([at,up],'#4ade80'),measuredDown:has([at,down],'#38bdf8'),
  measuredR:has([at,horizontal],'#38bdf8'),measuredZ:has([at,resultant],'#fbbf24'),measuredNet:has([horizontal,resultant],'#fbbf24')};
 const arc= circle(-1.55,-.72,.23),fraction=(state.driveOmega-1)/34,railX=-2.6+5.2*fraction;
 const marker=circle(.36+2.52*fraction,.52+.64*refs.im/5,.045),rail=circle(railX,-2.18,.035);
 const label=labels.find(x=>x.s.startsWith('Iₘ(ω)')),omegaLabel=labels.find(x=>x.s.startsWith('ω₀=')),
  curve=d.traces.find(t=>t.kind>=171),railAtAnalytic=map(.36+2.52*(state.inductanceH===.25&&state.capacitanceF===.1?(1/Math.sqrt(.25*.1)-1)/34:0),.52);
 let clearance=null;
 if(label&&curve){
  const yy=[];
  for(let i=1;i<curve.points.length;i++){
   const u=curve.points[i-1],v=curve.points[i],a=Math.max(label.left,u.x),b=Math.min(label.right,v.x);
   if(a<=b&&v.x>u.x)for(const x of [a,b])yy.push(u.y+(v.y-u.y)*(x-u.x)/(v.x-u.x));
  }
  if(yy.length)clearance=Math.min(...yy)-label.bottom;
 }
 const ray=d.traces.find(t=>t.kind===2&&t.color==='#fbbf24'&&
  t.points.every(x=>Math.abs(x.x-railAtAnalytic.x)<.8)&&t.points.some(x=>Math.abs(x.y-railAtAnalytic.y)<.8));
 const plotText={inkClearanceAboveActualCurveCSS:clearance,captionInk:label?[label.left,label.top,label.right,label.bottom]:null,
   peakRayX:ray?.points[0].x??null,analyticLabelX:omegaLabel?.at.x??null,analyticInk:omegaLabel?[omegaLabel.left,omegaLabel.top,omegaLabel.right,omegaLabel.bottom]:null,
   leftTickInk:d.labels.find(t=>t.s==='1')??null};
 const fits={key,stateT:state.t,view:d.view,canvas:d.canvas,overlays:d.overlays,vectors,groups:mainRects,plotText,
  circuitSource:arc,selectedResponsePoint:marker,railDot:rail,coil:d.traces.some(t=>t.kind===81),curve:d.traces.find(t=>t.kind>=171)?.kind,
  labels,qInk:h?{font:h.font,height:h.bottom-h.top,left:h.left,right:h.right}:null,
  groupHits:Object.entries(mainRects).flatMap(([name,q])=>d.overlays.filter(z=>ix(q,z)).map(z=>[name,z.id])),
  inkHits:labels.flatMap(q=>d.overlays.filter(z=>ix(q,z)).map(z=>({text:q.s,ink:[q.left,q.top,q.right,q.bottom],via:z.id})))};
 if(expectedFull){
  const refsDrawn=vectors.measuredUp&&vectors.measuredDown&&vectors.measuredR&&vectors.measuredZ;
  assert.ok(fits.coil&&arc&&rail&&marker&&fits.curve&&refsDrawn,'actual phasor, measured circuit, rail and point geometry '+JSON.stringify({...fits,labels:[]}));
  assert.equal(vectors.measuredNet,Math.abs(refs.dx)>1e-10,'net reactance vector only when actual nonzero');
  assert.ok(h&&labels.some(x=>x.s.includes('非瞬时电流')),'keep analytic reference separated from actual current');
  if(scope!=='baseline'){
   assert.ok(clearance!==null&&clearance>=1.5,'actual caption separated from true resonance curve '+JSON.stringify(plotText));
   close(plotText.analyticLabelX,plotText.peakRayX,.6,'actual label attached to true peak independent of current selection');
   if(plotText.leftTickInk&&omegaLabel)assert.ok(!ix(omegaLabel,plotText.leftTickInk),'separate actual 1 and omega0 tick ink');
  }
 }
 return fits;
}

async function context(viewport,{record=false,offline=false}={}){
 const settings={viewport,deviceScaleFactor:1,locale:'zh-CN',acceptDownloads:true,offline,serviceWorkers:'block'};
 if(record)settings.recordVideo={dir:path.join(out,'recording-tmp'),size:viewport};
 const c=await browser.newContext(settings);await c.addInitScript(painter);
 const p=await c.newPage();p.setDefaultTimeout(9000);
 p.on('pageerror',e=>report.errors.push(String(e.message)));
 p.on('console',m=>{if(m.type()==='error')report.errors.push(m.text());});
 p.on('request',r=>{if(/^https?:/.test(r.url())&&(offline||!r.url().startsWith(origin+'/')))report.network.push(r.url());});
 return {p,c};
}
async function open(p,f=false){
 if(f){
  await p.goto(pathToFileURL(path.resolve(out,model+'.html')).href);assert.match(p.url(),/^file:/);
  const row=p.locator('[data-preset-id="'+preset+'"]');await row.scrollIntoViewIfNeeded();await row.click();
 }else{
  await p.goto(origin+'/PhysForge/?model='+model+'&preset='+preset,{waitUntil:'domcontentloaded'});
  await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
  const s=by(p,'preset-select');if(await s.inputValue()!==preset)await s.selectOption(preset);
 }
 await p.waitForFunction(k=>{const c=document.querySelector('[data-testid="'+k+'"]');const x=JSON.parse(c?.dataset.lcRendered??'null');
  return x?.mode==='rlc-ac-resonance'&&x.t===0&&x.resistanceR===2&&x.driveVoltAmpUm===10&&Math.abs(x.driveOmega-Math.sqrt(40))<1e-12;},id(f));
 if(!f){const expand=by(p,'btn-expand-oscilloscope');if(await expand.isVisible())await expand.click();}
 await settle(p);return physical(await read(p,f));
}
const coreFields=['chargeQ','currentI','energyElectricJ','energyMagneticJ','jouleHeatJ'];
async function sync(p,f=false,w=W0){
 const pre=f?'sf-':'',ch=f?'sf-uplot':'uplot-container',c=id(f);
 const sealed=await p.waitForFunction(({c,pre,ch})=>{
  const v=JSON.parse(document.querySelector('[data-testid="'+c+'"]')?.dataset.lcRendered??'null');const d=document.querySelector('[data-testid="'+pre+'lc-readouts"]')?.dataset.sampleTime;
  const u=document.querySelector('[data-testid="'+ch+'"]')?.dataset.lastSampleT;
  return v&&typeof d==='string'&&typeof u==='string'&&Math.abs(v.t-Number(d))<1e-9&&Math.abs(v.t-Number(u))<1e-9;},{c,pre,ch},{timeout:15000});
 await sealed.dispose();const o=physical(await read(p,f),w),labels={};
 for(const k of coreFields){
  const n=by(p,pre+'lc-'+k);assert.equal(await n.count(),1,'active actual numeric stock row '+k);
  labels[k]=(await n.textContent()).trim();close(signval(labels[k]),o.s[k],.00051,'matching numeric data and physical time '+k);
 }
 const clocks=await p.evaluate(({c,pre,ch})=>({canvas:JSON.parse(document.querySelector('[data-testid="'+c+'"]').dataset.lcRendered).t,
   readout:Number(document.querySelector('[data-testid="'+pre+'lc-readouts"]').dataset.sampleTime),
   chart:Number(document.querySelector('[data-testid="'+ch+'"]').dataset.lastSampleT)}),{c,pre,ch});
 return {...o,labels,clocks};
}
async function axes(p){
 const first=await sync(p),A=by(p,'scope-channel-a'),B=by(p,'scope-channel-b');
 const choose=async (i,x)=>{for(let j=0;j<11&&(await i.getAttribute('data-channel-key'))!==x;j++)await i.click();assert.equal(await i.getAttribute('data-channel-key'),x);};
 report.axes={};
 for(const [k,a,b,units,colors] of [
   ['separate','currentI','uDriveV',['A','V'],['#f472b6','#38bdf8']],
   ['shared','totalEmEnergyJ','jouleHeatJ',['J','J'],['#38bdf8','#fb7185']]]){
   await choose(A,a);await choose(B,b);
   await p.waitForFunction(({a,b,k})=>{const u=document.querySelector('[data-testid=uplot-container]');
    return u?.dataset.plotChannelA===a&&u?.dataset.plotChannelB===b&&document.querySelector('[data-testid=floating-scope-dock]')?.dataset.scopeUnits===k;},{a,b,k});
   await settle(p);
   const o=await sync(p),d=await painted(p),titles=[await A.getAttribute('title'),await B.getAttribute('title')];
   const lines=colors.map(c=>d.plot?.traces.findLast(v=>v.color===c));
   const all=lines.flatMap(x=>x?.points??[]),low=Math.min(...all.map(q=>q.x)),high=Math.max(...all.map(q=>q.x));
   const ticks=d.plot?.ticks.filter(x=>/^[-−]?\d+(\.\d+)?$/.test(x.s))??[];
   const rails={left:ticks.filter(x=>x.at.x<=low+1.5),right:ticks.filter(x=>x.at.x>=high-1.5)};
   const row=report.axes[k]={a,b,units,lines,rails,titles,clocks:o.clocks,n:Number(await by(p,'uplot-container').getAttribute('data-sample-count')),png:await photo(p,'04-actual-'+k+'-scales')};
   assert.deepEqual(o.s,first.s);assert.ok(row.n>40&&lines.every(l=>l?.points.length>20)&&titles.every((v,i)=>v?.includes('('+units[i]+')')));
   if(k==='separate'&&Object.values(rails).some(side=>!side.some(x=>Math.abs(signval(x.s))>0)))report.holds.push({kind:'actual mixed axis native rail may omit nonzero labels',photo:row.png,rails});
 }
 assert.equal(report.axes.separate.n,report.axes.shared.n,'truly visited axes retain held history');
}

try{
 const h=await startDistServer();server=h.server;origin=h.origin;browser=await chromium.launch({headless:true});
 {
  const {p,c}=await context({width:1280,height:720});await open(p);
  const v=by(p,'btn-toggle-formula-values');if(await v.getAttribute('aria-pressed')!=='true')await v.click();await play(p).click();
  const rows=await p.evaluate(()=>new Promise((ok,no)=>{
   const q=k=>document.querySelector('[data-testid="'+k+'"]'),arr=[];let t=-1,deadline=performance.now()+5400;
   function step(ms){const s=JSON.parse(q('simulation-canvas')?.dataset.lcRendered??'null');
    if(s&&s.t>t){t=s.t;arr.push({s,dom:Number(q('lc-readouts')?.dataset.sampleTime),plot:Number(q('uplot-container')?.dataset.lastSampleT)});}
    if(t>=1.29)ok(arr);else if(ms>deadline)no(Error('actual first-cycle capture did not advance'));else requestAnimationFrame(step);
   }requestAnimationFrame(step);
  }));
  await play(p).click();await settle(p);
  const maxLag=Math.max(...rows.flatMap(x=>[Math.abs(x.s.t-x.dom),Math.abs(x.s.t-x.plot)]));
  report.actualActive={n:rows.length,maxLag,final:rows.at(-1).s.t};fs.writeFileSync(path.join(out,'raw-same-raf.json'),JSON.stringify(rows));
  rows.forEach(x=>physical(x.s));assert.ok(rows.length>=55&&maxLag<1e-9);
  await axes(p);
  assert.deepEqual(report.holds,[]);
  await c.close();
 }
 for(const [width,height] of [[1024,576],[3840,2160]]){
  const {p,c}=await context({width,height});await open(p);
  if(!(await by(p,'btn-fullscreen-speech').isVisible()))await by(p,'btn-tools-menu').click();
  await by(p,'btn-fullscreen-speech').click();await by(p,'btn-toggle-story').click();
  await by(p,'story-hud').getByRole('button',{name:/第 2 镜/}).click();
  await by(p,'story-progress').filter({hasText:'2/9'}).waitFor();await settle(p);
  const start=coverage(await painted(p),'stock series true compact/UHD initial');const pic0=await photo(p,width+'-actual-Story2-before');
  const ctl=by(p,'fullscreen-controls').getByTestId('btn-play-pause');await ctl.click();await wait(p,.42);await ctl.click();await settle(p);
  const held=coverage(await painted(p),'stock series actual moving then held');const pic1=await photo(p,width+'-actual-Story2-held');
  report['actualStory'+width]={start,held,pic0,pic1};
  assert.ok(start.view.stockStory&&held.view.stockStory&&start.view.automatic&&held.view.automatic);
  assert.deepEqual(start.groupHits,[]);assert.deepEqual(held.groupHits,[]);
  assert.deepEqual(start.inkHits,[]);assert.deepEqual(held.inkHits,[]);
  assert.ok([start,held].every(x=>x.plotText.inkClearanceAboveActualCurveCSS>=1.5));
  await c.close();
 }
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.network,[]);report.status='ACTUAL_STOCK_SERIES_CAMERA_CLOCKS_AND_AXES_CLOSED';
}catch(e){report.status='HOLD';report.failure=String(e.stack??e);process.exitCode=1;}
finally{await browser?.close();if(server)await new Promise(r=>server.close(r));fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));}
