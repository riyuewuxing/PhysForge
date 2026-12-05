import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {startDistServer} from './visual-audit.mjs';

const model='em-lc-rlc-oscillation',preset='lc-lossless-detuned',w0=1/Math.sqrt(.25*.1);
const mode=process.env.PHYSFORGE_LD_SCOPE??'web',file=mode==='file';
const out=path.resolve(process.env.PHYSFORGE_LD_OUT??'artifacts/e09-lossless-detuned');
const sha=b=>createHash('sha256').update(b).digest('hex'),by=(p,id)=>p.getByTestId(id),id=f=>f?'sf-canvas':'simulation-canvas';
const report={model,preset,mode,fixture:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),
 product:process.env.PHYSFORGE_LD_PRODUCT,hostVerifiedSource:process.env.PHYSFORGE_LD_HOST_SOURCE??null,run:process.env.GITHUB_RUN_ID,net:[],errors:[],red:[],photos:{},views:{},phases:{},holds:[],compactProof:{}};
fs.mkdirSync(out,{recursive:true});let browser,server,origin,failed;
const read=async(p,f=false)=>JSON.parse(await by(p,id(f)).getAttribute('data-lc-rendered'));
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const num=a=>Number.parseFloat(String(a??'').replaceAll('−','-'));
const close=(a,b,e,label)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=e,label+': '+a+' vs '+b);

const wStock=4,amp=10,Tbeat=2*Math.PI/(w0-wStock);
function reference(w){
 const dx=.25*w-1/(.1*w),z=Math.abs(dx),Ip=amp/z,phi=Math.sign(dx)*Math.PI/2,A=(amp/.25)/(w0*w0-w*w);
 return {dx,z,Ip,phi,A};
}
function oracle(t,w=wStock){
 const r=reference(w),q=r.A*(Math.cos(w*t)-Math.cos(w0*t)),i=r.A*(w0*Math.sin(w0*t)-w*Math.sin(w*t)),
   qPart=r.A*Math.cos(w*t),iPart=-r.A*w*Math.sin(w*t),
   u=amp*Math.cos(w*t),eC=q*q/.2,eL=.25*i*i/2;
 return {q,i,qPart,iPart,u,eC,eL,chargeEnvelope:2*Math.abs(r.A*Math.sin((w0-w)*t/2)),...r};
}
function finite(s,w=wStock){
 assert.deepEqual([s.mode,s.inductanceH,s.capacitanceF,s.resistanceR,s.driveVoltAmpUm,s.responseKind,s.initialEnergyJ],['rlc-ac-resonance',.25,.1,0,10,2,0]);
 close(s.driveOmega,w,1e-10,'actual exact drive parameter');
 const o=oracle(s.t,w);
 for(const [name,expect] of Object.entries({chargeQ:o.q,currentI:o.i,uCapV:o.q/.1,uDriveV:o.u,uResV:0,uIndV:o.u-o.q/.1,
    energyElectricJ:o.eC,energyMagneticJ:o.eL,totalEmEnergyJ:o.eC+o.eL,sourceWorkJ:o.eC+o.eL,jouleHeatJ:0,
    lossPowerW:0,drivePowerW:o.u*o.i,referenceCurrentPeak:o.Ip,referencePhaseRad:o.phi,impedanceMag:o.z})){
  close(s[name],expect,3e-6,'independent actual '+name);
 }
 assert.ok(!Object.hasOwn(s,'steadyCurrentPeak'));
 if(s.t<.3)assert.ok(!Object.hasOwn(s,'measuredPeriod'));
 return {state:s,analytic:o};
}
async function photo(p,key,el){
 const name=key+'.png',o={path:path.join(out,name),timeout:15000};const b=el?await el.screenshot(o):await p.screenshot(o);
 report.photos[name]={sha:sha(b),bytes:b.length,viewport:p.viewportSize(),source:el?'actual native locator':'actual native viewport'};return name;
}
async function phase(name,p,task){
 try{await task();report.phases[name]='ACTUAL_SCOPE_ASSERTED';}
 catch(e){failed??=e;report.red.push({name,error:String(e.stack??e)});report.phases[name]='ACTUAL_RED_PRESERVED';if(p&&!p.isClosed())await photo(p,'stopped-'+name).catch(()=>{});}
}
const hold=(kind,frame,o)=>report.holds.push({kind,frame,...o});
const pure=async p=>sha(Buffer.from((await by(p,id(false)).evaluate(c=>c.toDataURL('image/png'))).split(',')[1],'base64'));

async function formula(p,sel,s){
 const rows=await p.locator(sel).evaluateAll(items=>items.flatMap(x=>[...x.querySelectorAll('annotation')].map(n=>n.textContent)));
 assert.ok(rows.length>=3&&rows.some(q=>q.includes('i='+s.currentI.toFixed(3))&&q.includes('q='+s.chargeQ.toFixed(3))));
 assert.ok(!rows.some(q=>/\\infty|Infinity|NaN/.test(q)));
 return rows;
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

function picture(d,frame){
 const p=finite(d.state,d.state.driveOmega),{k,map}=dims(d),
  g={circuit:box(map(-2.995,1.18),map(-.19,-1.15)),
     right:box(map(.33,1.49),map(2.94,-1.02)),ledger:box(map(-2.8,-1.26),map(2.8,-1.38)),
     rail:box(map(-2.6,-1.9),map(2.6,-2.23))};
 const q=d.labels.find(z=>z.s.startsWith('q=')),c=d.labels.find(z=>z.s.startsWith('i='));
 assert.equal(q?.s,'q='+d.state.chargeQ.toFixed(3)+' C');assert.equal(c?.s,'i='+d.state.currentI.toFixed(3)+' A');
 assert.ok(d.traces.some(z=>z.kind===81)&&d.arcs.some(a=>Math.abs(a.r-.23*k)<.8));
 const reference=d.labels.filter(l=>/解析响应|特解|非瞬时|实际响应|不衰减自由项|自然频率/.test(l.s));
 assert.ok(reference.length>=2&&d.labels.some(l=>/非稳态吸引|不吸引|非吸引/.test(l.s)));
 assert.ok(!d.traces.some(x=>x.kind>=171),'pure lossless detuning must not draw an attracting response sweep');
 const type=d.labels.filter(y=>/^(i=|q=|uC=|uL=|u源=|储能|ω=|X_C=|X_L=|\|Z\|=|串联|解析|失谐|无阻尼|无损|实际＝|自然频率|参考|特解)/.test(y.s));
 const host=Object.entries(g).flatMap(([k,b])=>d.overlays.filter(c=>ix(b,c)).map(c=>[k,c.id]));
 const ink=type.flatMap(l=>d.overlays.filter(o=>ix(o,l)).map(o=>[l.s,o.id,[l.left,l.top,l.right,l.bottom]]));
 const inner=reference.flatMap(l=>d.labels.filter(o=>o!==l&&ix(o,l)).map(o=>[l.s,o.s]));
 if(d.state.driveOmega===4){
  assert.ok(d.labels.some(l=>l.s==='无损失谐 · 特解不吸引')&&d.labels.some(l=>l.s==='实际＝特解＋不衰减自由项')&&d.labels.some(l=>l.s==='自然频率 ω₀=6.32 rad/s'));
  assert.deepEqual(d.labels.filter(l=>l.s.includes('6.667 A')).map(l=>l.s),['特解 6.667 A · 非实际峰值']);
 }
 const row={frame,state:p.state,view:d.view,canvas:d.canvas,overlays:d.overlays,groups:g,host,ink,inner,type,reference,q};
 if(ink.length||host.length)hold('host-actual-lossless-detuned-occlusion',frame,row);
 if(inner.length)hold('local-lossless-detuned-text-intersection',frame,{inner,reference});
 if(d.canvas.width>=3600&&d.canvas.height>=1900&&parseFloat(q.font)<20)hold('local-lossless-detuned-UHD-charge-text-under-20',frame,{q,reference});
 return row;
}
async function ctx(viewport,{record=false,offline=false}={}){
 const o={viewport,deviceScaleFactor:1,locale:'zh-CN',acceptDownloads:true,offline,serviceWorkers:'block'};
 if(record)throw Error('new scoped proof never records a replacement film');
 const c=await browser.newContext(o);await c.addInitScript(painter);
 const p=await c.newPage();p.setDefaultTimeout(10800);
 p.on('pageerror',e=>report.errors.push(e.message));
 p.on('request',r=>{if(/^https?:/.test(r.url())&&(offline||!r.url().startsWith(origin+'/')))report.net.push(r.url());});
 return {c,p};
}
async function open(p,f=false){
 if(f){await p.goto(pathToFileURL(path.join(out,model+'.html')).href);assert.match(p.url(),/^file:/);}
 else{
  await p.goto(origin+'/PhysForge/?model='+model+'&preset='+preset,{waitUntil:'domcontentloaded'});
  await p.waitForFunction(k=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===k,model);
  const q=by(p,'preset-select');if(await q.inputValue()!==preset)await q.selectOption(preset);
 }
 await p.waitForFunction(c=>{const s=JSON.parse(document.querySelector('[data-testid="'+c+'"]')?.dataset.lcRendered??'null');return s?.driveVoltAmpUm===10&&s.resistanceR===0&&s.responseKind===2&&s.driveOmega===4&&s.t===0;},id(f));
 await settle(p);const start=finite(await read(p,f));assert.equal(start.state.currentI,0);assert.equal(start.state.chargeQ,0);assert.equal(start.state.uDriveV,10);
 return start;
}
async function values(p){const v=by(p,'btn-toggle-formula-values');if(await v.getAttribute('aria-pressed')!=='true')await v.click();await settle(p);}
async function clocks(p,f=false,stable=false){
 const pre=f?'sf-':'',canvasID=id(f),scope=f?'sf-uplot':'uplot-container';
 if(stable)await p.waitForFunction(({canvasID,pre,scope})=>{
  const q=k=>document.querySelector('[data-testid="'+k+'"]'),s=JSON.parse(q(canvasID)?.dataset.lcRendered??'null');
  return s&&[q(pre+'lc-readouts')?.dataset.sampleTime,q(scope)?.dataset.lastSampleT].every(x=>typeof x==='string'&&Math.abs(s.t-Number(x))<1e-9);
 },{canvasID,pre,scope},{timeout:7000});
 return p.evaluate(({canvasID,pre,scope})=>{
  const q=k=>document.querySelector('[data-testid="'+k+'"]'),s=JSON.parse(q(canvasID)?.dataset.lcRendered??'null');
  return {canvas:s?.t??null,readout:q(pre+'lc-readouts')?.dataset.sampleTime??null,plot:q(scope)?.dataset.lastSampleT??null,n:q(scope)?.dataset.sampleCount??null,
   status:q(pre+'lc-status')?.textContent?.trim()??null,values:Object.fromEntries(['chargeQ','currentI','energyElectricJ','energyMagneticJ','sourceWorkJ','jouleHeatJ','uDriveV','naturalPeriod','measuredPeriod','referenceCurrentPeak'].map(k=>[k,q(pre+'lc-'+k)?.textContent?.trim()??null]))};
 },{canvasID,pre,scope});
}

function exactRead(d,s){
 assert.match(d.status,/无阻尼特解参考/);
 for(const k of ['chargeQ','currentI','energyElectricJ','energyMagneticJ','sourceWorkJ','jouleHeatJ','uDriveV','naturalPeriod','referenceCurrentPeak'])close(num(d.values[k]),s[k],.00051,'actual held UI '+k);
 if(s.t<.3)assert.equal(d.values.measuredPeriod,'—');
}


function geometry(d,frame){
 const {k,map}=dims(d);assert.ok(k>60&&k<=96,'actual narrow painted scale for this witness');
 const labels=[
  '解析响应参考（非时域实测）','无损失谐 · 特解不吸引','实际＝特解＋不衰减自由项','自然频率 ω₀=6.32 rad/s',
  'X_L=1.00','X_C=2.50','R=0.00 Ω','|Z|=1.500 Ω','特解 6.667 A · 非实际峰值'
 ].map(name=>{const items=d.labels.filter(x=>x.s===name);assert.equal(items.length,1,'exact visible ink '+name);return items[0];});
 const near=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)<.95;
 function actualSegment(x1,y1,x2,y2,label){
  const a=map(x1,y1),b=map(x2,y2),t=d.traces.find(t=>t.kind===2&&((near(a,t.points[0])&&near(b,t.points[1]))||(near(a,t.points[1])&&near(b,t.points[0]))));
  assert.ok(t,'actual canvas drew '+label);return {a:t.points[0],b:t.points[1],label,color:t.color};
 }
 const borderA=map(-2.8,-1.38+.12),borderB=map(2.8,-1.38);
 const border=d.rects.find(x=>near(x.a,borderA)&&near(x.b,borderB));assert.ok(border,'actual painted ledger border');
 const segments=[
  actualSegment(.38,-.24,2.84,-.24,'horizontal impedance axis'),
  actualSegment(1.05,-.75,1.05,.30,'vertical impedance axis'),
  actualSegment(-2.6,-2.18,2.6,-2.18,'frequency rail'),
  {a:border.a,b:{x:border.b.x,y:border.a.y},label:'energy top rail',color:border.color},
  {a:{x:border.a.x,y:border.b.y},b:border.b,label:'energy bottom rail',color:border.color}
 ];
 const gaps=labels.map(l=>({label:l.s,font:l.font,at:l.at,ink:{left:l.left,right:l.right,top:l.top,bottom:l.bottom},clearance:segments.map(s=>{
  const dx=Math.max(0,Math.min(s.a.x,s.b.x)-l.right,l.left-Math.max(s.a.x,s.b.x)),
    dy=Math.max(0,Math.min(s.a.y,s.b.y)-l.bottom,l.top-Math.max(s.a.y,s.b.y));
  return {name:s.label,distanceAfterStrokeAllowance:Math.hypot(dx,dy)-1.25};
 })}));
 const value={frame,canvas:d.canvas,view:d.view,segments,labels:gaps,
   minimum:Math.min(...gaps.flatMap(x=>x.clearance.map(y=>y.distanceAfterStrokeAllowance))),actual:d.state};
 report.compactProof[frame]=value;
 assert.ok(value.minimum>=1.25,JSON.stringify(gaps.filter(x=>x.clearance.some(y=>y.distanceAfterStrokeAllowance<1.25))));
 return value;
}
async function examine(p,frame,f=false){
 const png=await photo(p,frame),d=await painted(p,f);
 report.views[frame]=picture(d,png);geometry(d,png);
 return d.state;
}
async function onlyCompactWeb(p){
 const initial=await open(p);
 await phase('actual-ordinary-compact-model-line-clearance',p,()=>examine(p,'1024-ordinary-lossless-detuned-new-line-clearance'));
 await phase('actual-Story8-compact-model-line-clearance',p,async()=>{
  const fs=by(p,'btn-fullscreen-speech');if(!(await fs.isVisible()))await by(p,'btn-tools-menu').click();
  await fs.click();await by(p,'btn-exit-fullscreen-speech').waitFor();
  await by(p,'btn-toggle-story').click();await by(p,'story-hud').waitFor();
  await by(p,'story-hud').getByRole('button',{name:/第\s*8\s*镜/}).click();
  await by(p,'story-progress').filter({hasText:'8/9'}).waitFor();await settle(p);
  const t=await examine(p,'1024-generated-Story8-lossless-detuned-new-line-clearance');
  assert.deepEqual(t,initial.state);
  assert.ok((await painted(p)).view.stockStory,'the exact independently passed root Story camera was built');
 });
}
async function onlyCompactFile(p){
 const initial=await open(p,true),html=fs.readFileSync(path.join(out,model+'.html'));
 const step=p.getByRole('button',{name:'单步',exact:true});for(let i=0;i<3;i++)await step.click();await settle(p);
 const held=await examine(p,'file-same-three-step-state-new-line-clearance',true);
 close(held.t,.05,1e-9,'same actual held file snapshot as previous');
 assert.ok(held.energyMagneticJ>.45&&held.sourceWorkJ>.48);
 report.file={sha:sha(html),bytes:html.length,protocol:new URL(p.url()).protocol,initial:initial.state,held};
 assert.equal(report.file.protocol,'file:');
}
try{
 if(!file){report.distIndex=sha(fs.readFileSync('apps/web/dist/index.html'));({origin,server}=await startDistServer());}
 browser=await chromium.launch({headless:true});report.chromium=browser.version();
 const {p,c}=await ctx(file?{width:1280,height:760}:{width:1024,height:576},{offline:file});
 try{
  if(file)await phase('actual-compact-offline-canvas-line-clearance',p,()=>onlyCompactFile(p));else await onlyCompactWeb(p);
 }finally{await c.close();}
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.net,[]);
}catch(e){failed??=e;report.red.push({outer:String(e.stack??e)});}
finally{
 if(browser)await browser.close().catch(()=>{});if(server)await new Promise(r=>server.close(r));
 report.status=failed?'ACTUAL_ERROR_PRESERVE_ORIGINALS':report.holds.length?'ACTUAL_PRODUCT_HOLDS':'ACTUAL_SCOPED_PASS';
 fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
 if(failed||report.holds.length){console.error(failed??report.holds.map(x=>x.kind));process.exitCode=1;}
}
