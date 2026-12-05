import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {startDistServer} from './visual-audit.mjs';

const model='em-lc-rlc-oscillation',preset='rlc-series-resonance-peak',dist='apps/web/dist',out='artifacts/e09-series-peak';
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
function currentArrow(d){
 const {k,map}=dims(d),s=d.state,a=s.currentI>0?-2.02:-2.46,b=s.currentI>0?-2.46:-2.02;
 const v=d.traces.find(x=>x.kind===2&&x.color==='#fbbf24'&&Math.abs(x.points[0].y-map(0,1.18).y)<.8);
 if(Math.abs(s.currentI)>1e-7){
  assert.ok(v,'actual signed top circuit arrow');
  close(v.points[0].x,map(a,0).x,.8,'actual current arrow start');
  close(v.points[1].x,map(b,0).x,.8,'actual current arrow tail');
 }else assert.ok(!v,'no fake alias for actual initial zero current');
 const plates=d.fills.filter(q=>Math.abs((q.a.x+q.b.x)/2-map(-2.73,0).x)<.8&&Math.abs((q.b.y-q.a.y)/k-.05)<.012).sort((a,b)=>a.a.y-b.a.y);
 assert.equal(plates.length,2);
 const t=plates.map(x=>x.color);
 if(s.chargeQ>1e-8)assert.deepEqual(t,['#fb7185','#38bdf8']);
 else if(s.chargeQ< -1e-8)assert.deepEqual(t,['#38bdf8','#fb7185']);
 else assert.deepEqual(t,['#94a3b8','#94a3b8']);
 return {arrow:v?.points??null,physicalI:s.currentI,physicalQ:s.chargeQ,plateColors:t};
}
async function motion(p){
 const start=await open(p),n=by(p,'btn-toggle-formula-values');
 if(await n.getAttribute('aria-pressed')!=='true')await n.click();
 await settle(p);
 const a=await notes(p,'[data-testid=formula-card]');verifyFormula(a,start);
 const d=await painted(p);
 report.motion={initial:{...start,formula:a,appearance:coverage(d,'real initial exact stock'),current:currentArrow(d),original:await photo(p,'01-true-resonant-initial-zero-current')}};
 assert.equal(start.s.currentI,0);
 close(start.reference.dx,0,1e-12,'observed reactance cancellation');
 close(start.s.reactanceL-start.s.reactanceC,0,1e-12,'native reactance cancellation');
 close(start.reference.im,5,1e-12,'resonance reference is not the actual initial i');
 close(start.reference.particularI,5,1e-12,'real stock phase zero');
 await p.evaluate(()=>{
  const c=document.querySelector('[data-testid=simulation-canvas]'),w={frames:[],rafFrames:[],clicks:[],t:0,rt:0};
  window.__peakNative=w;
  const sample=(q,k)=>{const v=document.querySelector(q)?.dataset[k];return v&&Number.isFinite(Number(v))?Number(v):null;};
  const stamps=()=>({readouts:sample('[data-testid=lc-readouts]','sampleTime'),chart:sample('[data-testid=uplot-container]','lastSampleT')});
  const get=()=>JSON.parse(c.dataset.lcRendered??'null');
  w.obs=new MutationObserver(()=>{const s=get();if(s&&s.t>w.t){w.t=s.t;w.frames.push({s,wall:performance.now(),clock:stamps()});}});
  w.obs.observe(c,{attributes:true,attributeFilter:['data-lc-rendered']});
  const sampleRAF=()=>{const s=get();if(s&&s.t>w.rt){w.rt=s.t;w.rafFrames.push({t:s.t,wall:performance.now(),clock:stamps()});}
   w.id=requestAnimationFrame(sampleRAF);};
  w.id=requestAnimationFrame(sampleRAF);
  document.addEventListener('click',e=>{if(e.target?.closest('[data-testid=topbar] [data-testid=btn-play-pause]'))
   w.clicks.push({trusted:e.isTrusted,wall:performance.now()});},true);
 });
 assert.equal(await p.getByLabel('播放倍速').inputValue(),'1');
 let firstIssue, raw;
 try {
  await play(p).click();
  for(const [target,tag] of [[.18,'positive-current-transient'],[.56,'negative-current-driven']]){
   await wait(p,target);
   const b=await painted(p);
   try{(report.motion[tag]={...physical(b.state),sign:currentArrow(b),png:await photo(p,'02-real-'+tag)});}
   catch(e){firstIssue??=e;report.motion.partial=String(e.stack??e);}
  }
  await wait(p,1.25);
 } finally {
  if((await play(p).getAttribute('aria-label'))==='暂停')await play(p).click();
  await settle(p);
  raw=await p.evaluate(()=>{const w=window.__peakNative;w.obs.disconnect();cancelAnimationFrame(w.id);
   return {frames:w.frames,rafFrames:w.rafFrames,clicks:w.clicks};});
  fs.writeFileSync(path.join(out,'native-series-peak-real-trajectory.json'),JSON.stringify(raw));
 }
 assert.equal(raw.clicks.length,2);assert.ok(raw.clicks.every(x=>x.trusted));
 const times=raw.frames.map(x=>x.s.t),maxGap=Math.max(...times.slice(1).map((x,i)=>x-times[i]));
 report.motion.timing={n:times.length,maxGap,first:times[0],last:times.at(-1),wallS:(raw.clicks[1].wall-raw.clicks[0].wall)/1000,clicks:raw.clicks};
 assert.ok(times.length>=40&&times.at(-1)>=1.25&&maxGap<.10);
 const samples=raw.frames.map(x=>physical(x.s));assert.ok(samples.some(x=>x.s.currentI>.5)&&samples.some(x=>x.s.currentI<-.5));
 assert.ok(samples.some(x=>x.s.chargeQ>.1)&&samples.some(x=>x.s.chargeQ<-.1),'actual polarity reverses, not faked vector loop');
 const clockRows=xs=>Object.fromEntries(['readouts','chart'].map(key=>{
  const good=xs.filter(x=>x.clock[key]!==null),lag=good.map(x=>(x.t??x.s.t)-x.clock[key]);
  return [key,{of:xs.length,present:lag.length,matched:lag.filter(x=>Math.abs(x)<=1e-9).length,min:lag.length?Math.min(...lag):null,max:lag.length?Math.max(...lag):null}];}));
 report.motion.activeClocks={atCanvasMutation:clockRows(raw.frames),actualNextRAF:clockRows(raw.rafFrames)};
 const o=await sync(p),held=await painted(p),z=await notes(p,'[data-testid=formula-card]');verifyFormula(z,o);
 report.motion.held={...o,formula:z,appearance:coverage(held,'held resonance'),current:currentArrow(held),original:await photo(p,'03-actual-held-signed-reference')};
 await p.waitForTimeout(150);assert.deepEqual(await read(p),o.s);
 if(firstIssue)throw firstIssue;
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
async function layers(p){
 const panel=by(p,'right-control-panel'),sum=panel.locator('summary').filter({hasText:'更多参数与图层'});
 if(!(await sum.evaluate(e=>e.parentElement.open)))await sum.click();
 const raw=async()=>sha(Buffer.from((await canvas(p).evaluate(c=>c.toDataURL('image/png'))).split(',')[1],'base64'));
 const before=await raw(),s=await read(p);report.layers={before,stateT:s.t};
 for(const [k,label] of [['phasor','受迫解析阻抗与响应参考'],['circuit','真实 LC/RLC 回路']]){
  const ctl=panel.getByRole('checkbox',{name:label,exact:true});assert.ok(await ctl.isChecked());await ctl.uncheck();await settle(p);
  const d=await painted(p),drawn={phasor:d.traces.some(t=>t.kind>=171),coil:d.traces.some(t=>t.kind===81)};
  const row=report.layers[k]={observed:drawn,off:await raw(),png:await photo(p,'05-'+k+'-genuinely-off')};
  assert.deepEqual(drawn,k==='phasor'?{phasor:false,coil:true}:{phasor:true,coil:false});assert.notEqual(row.off,before);
  assert.deepEqual(await read(p),s);
  await ctl.check();await settle(p);row.restore=await raw();assert.equal(row.restore,before);assert.deepEqual(await read(p),s);
 }
 if(await sum.evaluate(e=>e.parentElement.open))await sum.click();
}
async function print(p){
 const o=physical(await read(p));await by(p,'btn-export-studio').click();const prev=by(p,'svg-preview-box');
 await prev.locator('svg').waitFor({state:'visible'});const next=p.waitForEvent('download');await by(p,'btn-download-svg').click();
 const d=await next;assert.equal(await d.failure(),null);const name='actual-series-rlc-steady-reference-sheet.svg';
 await d.saveAs(path.join(out,name));const b=fs.readFileSync(path.join(out,name));
 const actual=await prev.evaluate((host,sv)=>{
  const doc=new DOMParser().parseFromString(sv,'image/svg+xml').documentElement,l=host.querySelector('svg');
  const arr=(k)=>[...doc.children].filter(x=>x.localName===k);
  const labels=arr('text').map(x=>x.textContent),live=[...l.children].filter(x=>x.localName==='text').map(x=>{const q=x.getBBox();return {s:x.textContent,box:[q.x,q.y,q.x+q.width,q.y+q.height]};});
  return {valid:doc.localName==='svg'&&!doc.querySelector('parsererror,script,foreignObject,image'),title:doc.querySelector('title')?.textContent??null,
   size:doc.getAttribute('viewBox'),labels,live,poly:arr('polyline').map(x=>x.getAttribute('points').split(/\s+/).length),circles:arr('circle').length,
   arrows:arr('line').filter(x=>x.hasAttribute('marker-end')).map(x=>[...x.attributes].map(a=>[a.name,a.value]))};
 },b.toString('utf8'));
 report.print={...o,name,bytes:b.length,hash:sha(b),actual,preview:await photo(p,'06-actual-series-native-worksheet',prev)};
 assert.ok(actual.valid&&actual.poly.includes(81)&&actual.poly.includes(41)&&actual.poly.some(x=>x>=171)&&actual.circles>=3);
 assert.deepEqual(actual.labels,actual.live.map(x=>x.s));
 assert.ok(actual.labels.some(x=>x.includes('非时域实测'))&&actual.labels.some(x=>x.includes('非瞬时电流')));
 assert.ok(actual.labels.includes('R=2.00 Ω')&&actual.labels.includes('i='+o.s.currentI.toFixed(3)+' A'));
 await by(p,'btn-close-export-studio').click();await settle(p);assert.deepEqual(await read(p),o.s);
}
async function drag(p){
 const before=physical(await read(p)),d=await painted(p),m=dims(d),n=13.2;
 const at=m.map(-2.6+5.2*(before.s.driveOmega-1)/34,-2.18),goal=m.map(-2.6+5.2*(n-1)/34,-2.18);
 const x=(q)=>q.x+d.canvas.x,y=(q)=>q.y+d.canvas.y;
 await p.evaluate(()=>{window.__peakPointer=[];for(const k of ['pointerdown','pointermove','pointerup'])document.addEventListener(k,e=>{
  if(window.__peakPointer.length<50)window.__peakPointer.push({k,x:e.clientX,y:e.clientY,trusted:e.isTrusted,buttons:e.buttons,target:e.target?.dataset?.testid??null});},true);});
 await p.mouse.move(x(at),y(at));await settle(p);
 report.drag={before,exactPointerPage:[x(at),y(at)],targetPage:[x(goal),y(goal)],hover:await photo(p,'07-actual-stock-frequency-handle-hover')};
 await p.mouse.down();await p.mouse.move(x(goal),y(goal),{steps:9});await p.mouse.up();
 await p.waitForFunction(n=>Math.abs(JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.lcRendered??'null')?.driveOmega-n)<=.110000001,n);
 await settle(p);
 const changed=await read(p),w=changed.driveOmega;
 close(w,n,.110000001,'actual drag landing within the native 0.1 rad/s rail quantum');
 const o=physical(changed,w),v=await painted(p),a=await notes(p,'[data-testid=formula-card]');verifyFormula(a,o);
 report.drag.detuned={...o,formula:a,appearance:coverage(v,'visible real inductive detune'),events:await p.evaluate(()=>window.__peakPointer),png:await photo(p,'08-native-inductive-detuned-frequency')};
 assert.ok(report.drag.detuned.events.some(x=>x.k==='pointerdown'&&x.trusted)&&report.drag.detuned.events.some(x=>x.k==='pointermove'&&x.buttons===1&&x.trusted)&&report.drag.detuned.events.some(x=>x.k==='pointerup'&&x.trusted));
 assert.ok(o.reference.dx>1&&o.reference.Z>2&&o.reference.im<5&&o.reference.phase>0&&o.s.t===0&&o.s.currentI===0);
 const toolbar=p.locator('[data-testid=topbar]');
 await toolbar.getByTestId('btn-step').click();await settle(p);const evolved=physical(await read(p),w);
 close(evolved.s.t,1/60,1e-9,'real Step after actual drag');
 await toolbar.getByTestId('btn-reset').click();await settle(p);assert.deepEqual(await read(p),o.s);
 const select=by(p,'preset-select');
 if(await select.inputValue()===preset)await select.selectOption('rlc-detuned-driven');
 await select.selectOption(preset);await settle(p);
 const returned=physical(await read(p));assert.equal(returned.s.t,0);close(returned.reference.dx,0,1e-12,'real preset restores resonance');
 close(returned.reference.im,5,1e-12,'real preset restores reference peak');report.drag.heldStep=evolved;report.drag.resetExact=true;report.drag.returned=returned;
}
async function views(viewport,withStory){
 const {p,c}=await context(viewport);const label=String(viewport.width);
 try {
  await phase('ordinary-direct-'+label,p,async()=>{
   const o=await open(p),btn=by(p,'btn-toggle-formula-values');
   if(await btn.getAttribute('aria-pressed')!=='true')await btn.click();await settle(p);
   let d=await painted(p),a=await notes(p,'[data-testid=formula-card]');verifyFormula(a,o);
   const row=(report.views??={})[label]={workbench:{facts:coverage(d,label+' workbench'),formula:a,png:await photo(p,label+'-ordinary-series-resonance')}};
   await by(p,'btn-fullscreen-speech').click();await by(p,'btn-exit-fullscreen-speech').waitFor();await settle(p);
   d=await painted(p);a=await notes(p,'[data-testid=fullscreen-formula]');verifyFormula(a,o);
   row.direct={facts:coverage(d,label+' direct'),formula:a,png:await photo(p,label+'-direct-fullscreen-series-resonance')};
   for(const v of [row.workbench,row.direct]){
    if(v.facts.groupHits.length||v.facts.inkHits.length)report.holds.push({kind:'actual ordinary/direct host overlap to inspect',mode:v.facts.key,photo:v.png,groups:v.facts.groupHits,ink:v.facts.inkHits});
    if(scope==='baseline'&&viewport.width===3840&&Number.parseInt(v.facts.qInk.font)<20)report.holds.push({kind:'actual 4K primary classroom q smaller than accepted class minimum',mode:v.facts.key,photo:v.png,ink:v.facts.qInk});
    if(scope!=='baseline')assert.equal(parseInt(v.facts.qInk.font,10),viewport.width===3840?20:11);
   }
   assert.equal(await by(p,'btn-view-3d-fullscreen').count(),0);
  });
  if(withStory&&await by(p,'btn-toggle-story').isVisible())await phase('actual-generated-series-beat-two',p,async()=>{
   await by(p,'btn-toggle-story').click();const h=by(p,'story-hud');await h.waitFor();
   report.storyNavigation={};
   await h.locator('button').first().waitFor({state:'visible',timeout:8500});
   report.storyNavigation.buttons=await h.locator('button').evaluateAll(xs=>xs.map(x=>({label:x.getAttribute('aria-label'),title:x.title,text:x.textContent})));
   const beat=h.getByRole('button',{name:/第\s*2\s*镜/});
   await beat.waitFor({state:'visible',timeout:9000});
   await beat.click();await p.waitForFunction(()=>{const s=JSON.parse(document.querySelector('canvas[data-lc-rendered]')?.dataset.lcRendered??'null');return s?.mode==='rlc-ac-resonance'&&s.resistanceR===2&&Math.abs(s.driveOmega-Math.sqrt(40))<1e-12;});
   await settle(p);const d=await painted(p),o=physical(d.state),a=await notes(p,'[data-testid=fullscreen-formula]');verifyFormula(a,o);
   const x=report.story={authored:false,caption:await by(p,'story-caption').innerText(),progress:await by(p,'story-progress').innerText(),appearance:coverage(d,'actual generated series beat'),formula:a,png:await photo(p,'1024-actual-generated-series-beat-two')};
   if(x.appearance.groupHits.length||x.appearance.inkHits.length)report.holds.push({kind:'shared generated series beat overlaps actual circuit/phasor/rail',photo:x.png,groups:x.appearance.groupHits,ink:x.appearance.inkHits,canvas:x.appearance.canvas,overlays:x.appearance.overlays});
   await by(p,'btn-exit-fullscreen-speech').click();await settle(p);report.story.after=await read(p);
  });
 }finally{await c.close();}
}

async function file(p){
 const start=await open(p,true),raw=fs.readFileSync(path.join(out,model+'.html')),tile=p.locator('[data-formula-id=lc-reference]');
 await tile.scrollIntoViewIfNeeded();await settle(p);const ann=await notes(p,'[data-formula-id]');verifyFormula(ann,start);
 report.file={scheme:'file:',bytes:raw.length,sha256:sha(raw),start,formula:ann,png:await photo(p,'file-actual-exact-resonant-stock')};
 const next=p.getByRole('button',{name:'单步',exact:true});
 for(let j=0;j<6;j++)await next.click();
 await tile.scrollIntoViewIfNeeded();await settle(p);
 const held=await sync(p,true),a=await notes(p,'[data-formula-id]');
 verifyFormula(a,held);close(held.s.t,.1,1e-8,'six true offline Steps');
 const d=await painted(p,true);report.file.held={...held,formula:a,sign:currentArrow(d),png:await photo(p,'file-six-actual-series-steps')};
 assert.ok(Math.abs(held.s.currentI-held.reference.im)>.8&&held.s.sourceWorkJ>0);
 await p.getByRole('button',{name:'复位',exact:true}).click();await settle(p);
 assert.deepEqual(await read(p,true),start.s);report.file.resetExact=true;
}
try {
 assert.match(product??'',/^[a-f0-9]{40}$/);
 if(scope!=='file'){
  const b=JSON.parse(fs.readFileSync(path.join(dist,'t02-build-provenance.json'),'utf8'));report.seal=b;assert.equal(b.source,product);
  assert.equal(b.indexSha256,sha(fs.readFileSync(path.join(dist,'index.html'))));assert.equal(b.distSha256,sha(JSON.stringify(files(dist))));assert.equal(files(dist).length,b.files);
  if(scope==='baseline'){
   assert.equal(b.harness,'3ffa6eed02dd427bebece5e0995b59fa30eac34f');assert.equal(b.run,'47462306001');
   assert.equal(b.distSha256,'75720ace521d9f3fea06906272ee4201511e479895ff3bb00fba63fc70ea4989');
   assert.equal(b.indexSha256,'16a4dba474c78a92ef196b2fcde5ae4675b24b6f97ed2ef7d4492e8183dc528c');
  }else {assert.equal(b.harness,source);assert.equal(b.run,process.env.GITHUB_RUN_ID);}
  ({origin,server}=await startDistServer());
 }
 browser=await chromium.launch({headless:true});report.browser=browser.version();
 if(scope==='file'){
  const {p,c}=await context({width:1280,height:760},{offline:true});
  try{await phase('actual-file-only',p,()=>file(p));}finally{await c.close();}
 }else if(scope==='baseline'||scope==='web'){
  const {p,c}=await context({width:1280,height:720},{record:true});const v=p.video();
  try{
   await phase('short-original-resonant-start-and-polarity-evolution',p,()=>motion(p));
   if((await read(p))?.t>1.05){
    await phase('same-held-native-scopes',p,()=>axes(p));
    await phase('two-actual-layers-exact-restoration',p,()=>layers(p));
    await phase('one-real-held-worksheet',p,()=>print(p));
    await phase('actual-frequency-handle-drag-and-stock-restoration',p,()=>drag(p));
   }
  }finally{await c.close();}
  await phase('independent-original-video-decoding',null,async()=>{
   const n='actual-native-series-resonance.webm',dest=path.join(out,n);await v.saveAs(dest);
   const b=fs.readFileSync(dest);fs.rmSync(path.join(out,'recording-tmp'),{recursive:true,force:true});
   const j=JSON.parse(execFileSync('ffprobe',['-v','error','-count_frames','-show_entries','stream=codec_name,width,height,nb_read_frames:format=duration','-of','json',dest],{encoding:'utf8'}));
   report.video={n,bytes:b.length,sha:sha(b),stream:j.streams[0],duration:Number(j.format.duration)};
   assert.ok(j.streams[0].width===1280&&j.streams[0].height===720&&Number(j.streams[0].nb_read_frames)>=40);
  });
  await views({width:1024,height:576},true);await views({width:3840,height:2160},false);
 }else{
  await views({width:1024,height:576},false);await views({width:3840,height:2160},false);
 }
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.network,[]);
}catch(e){failed??=e;report.red.push({name:'outer',error:String(e.stack??e)});}
finally{
 if(browser)await browser.close().catch(()=>{});if(server)await new Promise(r=>server.close(r));
 report.status=failed?'RED_PRESERVE_ACTUAL_PARTIAL':report.holds.length?'NATIVE_SCOPED_WITH_HOLDS':'NATIVE_SCOPED_NOT_STRICT';
 fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
 if(failed){console.error(failed);process.exitCode=1;}
}
