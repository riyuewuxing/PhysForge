import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {startDistServer} from './visual-audit.mjs';

const model='em-lc-rlc-oscillation',preset='lc-lossless-resonance',w0=1/Math.sqrt(.25*.1);
const mode=process.env.PHYSFORGE_LOSSLESS_SCOPE??'web',file=mode==='file';
const out=path.resolve(process.env.PHYSFORGE_LOSSLESS_OUT??'artifacts/e09-lossless-resonance');
const sha=b=>createHash('sha256').update(b).digest('hex'),by=(p,id)=>p.getByTestId(id),id=f=>f?'sf-canvas':'simulation-canvas';
const report={model,preset,mode,fixture:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),
 product:process.env.PHYSFORGE_LOSSLESS_PRODUCT,run:process.env.GITHUB_RUN_ID,net:[],errors:[],red:[],holds:[],photos:{},views:{},phases:{},formula:{}};
fs.mkdirSync(out,{recursive:true});let browser,server,origin,failed;
const read=async(p,f=false)=>JSON.parse(await by(p,id(f)).getAttribute('data-lc-rendered'));
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const num=a=>Number.parseFloat(String(a??'').replaceAll('−','-'));
const close=(a,b,e,label)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=e,label+': '+a+' vs '+b);
function theory(t,amp,w=w0){
 const ampQ=amp*t/(2*.25*w),q=ampQ*Math.sin(w*t),i=(amp/(2*.25*w))*Math.sin(w*t)+(amp*t/(2*.25))*Math.cos(w*t);
 return {ampQ,q,i,u:amp*Math.cos(w*t),eC:5*q*q,eL:.125*i*i};
}
function finite(s,amp=10){
 assert.deepEqual([s.mode,s.inductanceH,s.capacitanceF,s.resistanceR,s.driveVoltAmpUm,s.responseKind,s.initialEnergyJ,s.impedanceMag],['rlc-ac-resonance',.25,.1,0,amp,3,0,0]);
 close(s.driveOmega,w0,1e-12,'actual exact classroom drive setting');
 for(const k of ['referenceCurrentPeak','referencePhaseRad'])assert.ok(!Object.hasOwn(s,k),'unavailable reference '+k);
 if(s.t<.45)assert.ok(!Object.hasOwn(s,'measuredPeriod'),'no observed crossing interval before event');
 const o=theory(s.t,amp,s.driveOmega),{q,i,u,eC,eL}=o;
 for(const [k,v] of Object.entries({chargeQ:q,currentI:i,uDriveV:u,uResV:0,uCapV:q/.1,uIndV:u-q/.1,energyElectricJ:eC,energyMagneticJ:eL,totalEmEnergyJ:eC+eL,
  lossPowerW:0,drivePowerW:u*i,jouleHeatJ:0}))close(s[k],v,3e-7,'finite independent '+k);
 close(s.sourceWorkJ,s.totalEmEnergyJ,1e-7,'actual integrated signed source work equals true stored energy without R dissipation');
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
async function readFormulas(p,sel,state){
 const a=await p.locator(sel).evaluateAll(r=>r.flatMap(e=>[...e.querySelectorAll('annotation')].map(x=>x.textContent)));
 assert.ok(a.length>=3,'genuine visible-app KaTeX formula elements');
 assert.ok(a.some(x=>x.includes('i='+state.currentI.toFixed(3))&&x.includes('q='+state.chargeQ.toFixed(3))),'actual finite signed field values');
 assert.ok(!a.some(x=>/I_m\s*=|\\infty|Infinity|NaN/.test(x)),'no invented reference amplitude or displayed actual infinity');
 return a;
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



function appearance(d,frame,amp=d.state.driveVoltAmpUm){
 const o=finite(d.state,amp),{k,map}=dims(d);
 const y=map(0,1.18).y, span=[map(-2.46,0).x,map(-2.02,0).x];
 const arrow=d.traces.filter(l=>l.kind===2&&l.color==='#fbbf24'&&l.points.every(p=>Math.abs(p.y-y)<1.1&&span.some(x=>Math.abs(x-p.x)<1.1)));
 const status=d.labels.find(q=>q.s.includes('无有限周期稳态')),q=d.labels.find(q=>q.s.startsWith('q=')),i=d.labels.find(q=>q.s.startsWith('i='));
 assert.ok(status&&q&&i&&d.traces.some(a=>a.kind===81)&&d.arcs.some(a=>Math.abs(a.r-.23*k)<.8));
 assert.equal(q.s,'q='+o.state.chargeQ.toFixed(3)+' C');assert.equal(i.s,'i='+o.state.currentI.toFixed(3)+' A');
 assert.ok(!d.labels.some(x=>/∞|Infinity|NaN|Iₘ=/.test(x.s))&&!d.traces.some(x=>x.kind>=171),'no fake steady amplitude curve, number or instantaneous infinity');
 if(Math.abs(o.state.currentI)>1e-8){assert.ok(arrow.some(x=>Math.sign(x.points[1].x-x.points[0].x)===-Math.sign(o.state.currentI)),'actual directional circuit arrow');}
 else assert.equal(arrow.length,0);
 const groups={circuit:box(map(-2.995,1.18),map(-.19,-1.15)),right:box(map(.33,1.33),map(2.94,-1.02)),
  ledger:box(map(-2.8,-1.26),map(2.8,-1.38)),rail:box(map(-2.6,-1.9),map(2.6,-2.23))};
 const label=d.labels.filter(l=>/^(i=|q=|uC=|uL=|u源=|储能|ω=|X_C=|X_L=|\|Z\|=|理想精确|串联|解析响应参考|电流换向|零初态：电荷包络|T₀)/.test(l.s));
 const shared=Object.entries(groups).flatMap(([k,v])=>d.overlays.filter(h=>ix(v,h)).map(h=>[k,h.id]));
 const ink=label.flatMap(k=>d.overlays.filter(v=>ix(v,k)).map(h=>({s:k.s,box:[k.left,k.top,k.right,k.bottom],host:h.id})));
 const right=label.filter(k=>/理想精确|解析响应参考|电流换向|零初态：电荷包络/.test(k.s));
 const internal=right.flatMap(k=>d.labels.filter(x=>x!==k&&ix(x,k)).map(x=>[k.s,x.s]));
 assert.equal(d.labels.filter(q=>q.s.includes('无有限周期稳态')).length,1,'one actual no-steady-state status');
 assert.ok(d.labels.some(q=>q.s==='电流换向 · 无稳态峰值')&&d.labels.some(q=>q.s==='零初态：电荷包络 ∝ t'),'both honest new Canvas labels actually painted');
 assert.ok(!d.labels.some(q=>q.s.includes('电流随时间增长')));
 if(shared.length||ink.length)hold('shared-lossless-native-occlusion',frame,{view:d.view,canvas:d.canvas,overlays:d.overlays,groups,shared,ink});
 if(internal.length)hold('model-lossless-reference-type-overlap',frame,{internal,right});
 if(d.canvas.width>=3600&&d.canvas.height>=1900&&parseFloat(q.font)<20)hold('model-lossless-tiny-UHD-main-quantity',frame,{q});
 return {frame,actual:o,view:d.view,canvas:d.canvas,overlays:d.overlays,groups,shared,ink,q,right,internal,arrow,labels:d.labels};
}
async function ctx(viewport,{offline=false}={}){
 const o={viewport,deviceScaleFactor:1,locale:'zh-CN',acceptDownloads:true,offline,serviceWorkers:'block'};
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
 await p.waitForFunction(c=>{const s=JSON.parse(document.querySelector('[data-testid="'+c+'"]')?.dataset.lcRendered??'null');return s?.driveVoltAmpUm===10&&s.resistanceR===0&&s.responseKind===3&&s.t===0;},id(f));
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
 assert.match(d.status,/理想精确谐振.*无有限周期稳态/);
 for(const k of ['chargeQ','currentI','energyElectricJ','energyMagneticJ','sourceWorkJ','jouleHeatJ','uDriveV','naturalPeriod'])close(num(d.values[k]),s[k],.00051,'genuine native DOM '+k);
 assert.equal(d.values.measuredPeriod,'—');assert.equal(d.values.referenceCurrentPeak,null);
}


const svgTitle='理想 LC 无损谐振：有限时刻与解析参考';
async function newFormula(p,frame,sel,s,proofShot=false){
 const rows=await readFormulas(p,sel,s);
 const truth=theory(s.t,s.driveVoltAmpUm,s.driveOmega),wanted='Q_{\\rm env}='+truth.ampQ.toFixed(3)+'\\,\\mathrm C';
 assert.ok(rows.some(q=>q.includes('Q_{\\rm env}=\\frac{U_m t}{2L\\omega_0}')&&q.includes('q=Q_{\\rm env}\\sin(\\omega_0t)')));
 assert.ok(rows.some(q=>q.includes(wanted)&&q.includes('|Z|=0.000\\,\\Omega')));
 assert.ok(rows.some(q=>q.includes('Q_{\\rm heat}=0.000')&&q.includes('W_s='+s.sourceWorkJ.toFixed(3))));
 const compact=sel==='[data-testid=fullscreen-formula]';
 const panel=compact?p.locator(sel):p.locator(sel==='[data-formula-id]'?'[data-formula-id=lc-reference]':sel+' [data-formula-id=lc-reference]');
 assert.equal(await panel.count(),1,'exact analytical formula surface');
 if(proofShot)await panel.scrollIntoViewIfNeeded();
 const ink=await panel.evaluate((node,tag)=>{
  const box=r=>({left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height});
  const formula=[...node.querySelectorAll('.katex')].map(o=>{
   const tex=o.querySelector('annotation')?.textContent;
   if(!tex?.includes(tag))return null;
   const visual=o.querySelector('.katex-html');
   if(!visual)return {tex,visual:null};
   const of=visual.getBoundingClientRect(),clip=[];
   for(let el=visual.parentElement;el;el=el.parentElement){
    const w=getComputedStyle(el);
    if(!/(auto|hidden|clip|scroll)/.test(w.overflowX))continue;
    const r=el.getBoundingClientRect(),left=r.left+el.clientLeft,right=r.left+el.clientLeft+el.clientWidth;
    if(el.clientWidth>0)clip.push({left,right,edge:Math.min(of.left-left,right-of.right),testid:el.dataset.testid??null,overflow:w.overflowX});
   }
   return {tex,visual:box(of),clip};
  }).filter(Boolean);
  return {panel:box(node.getBoundingClientRect()),formula,hasError:!!node.querySelector('.katex-error'),elLabel:node.textContent.includes('解析电荷包络 · 非瞬时读数')};
 },'Q_{\\rm env}');
 report.formula[frame]={rows,truth,ink};
 assert.equal(ink.hasError,false);
 assert.ok(compact||ink.elLabel,'ordinary and file display the explicit analytical scope label');
 assert.ok(ink.formula.length>=2&&ink.formula.every(row=>row.visual?.width>15&&row.visual.height>15),'actual visible KaTeX HTML on both reference rows');
 const cut=ink.formula.flatMap(row=>row.clip.filter(b=>b.edge<-.5).map(b=>({tex:row.tex,...b})));
 if(cut.length)hold('model-lossless-formula-ink-overflow',frame,{cut,ink});
 if(proofShot)report.formula[frame].original=await photo(p,frame+'-visible-formula',panel);
 return ink;
}
async function obtainAppearance(p,frame,f=false){
 const png=await photo(p,frame),result=appearance(await painted(p,f),png);
 report.views[frame]=result;
 return result;
}
async function checkSized(w,h){
 const {p,c}=await ctx({width:w,height:h});try{
  await phase('actual-local-ordinary-'+w,p,async()=>{
   const st=await open(p);await values(p);
   const f=w+'-actual-new-lossless-ordinary';
   await obtainAppearance(p,f);await newFormula(p,f,'[data-testid=formula-card]',st.state);
  });
  if(await by(p,'simulation-canvas').count())await phase('actual-local-direct-'+w,p,async()=>{
   const before=await read(p),b=by(p,'btn-fullscreen-speech');if(!(await b.isVisible()))await by(p,'btn-tools-menu').click();
   await b.click();await by(p,'btn-exit-fullscreen-speech').waitFor();await settle(p);
   const f=w+'-actual-new-lossless-direct';
   await obtainAppearance(p,f);await newFormula(p,f,'[data-testid=fullscreen-formula]',before);
   assert.deepEqual(await read(p),before);
  });
 }finally{await c.close();}
}
async function advanceThree(p,f=false){
 const button=f?p.getByRole('button',{name:'单步',exact:true}):p.locator('[data-testid=topbar]').getByTestId('btn-step');
 for(let i=0;i<3;i++)await button.click();
 await settle(p);const o=finite(await read(p,f));
 close(o.state.t,.05,1e-9,'three genuine steps to witness new finite math reading');
 assert.ok(o.analytic.ampQ>.15&&o.state.chargeQ>.04&&o.state.chargeQ<.05&&Math.abs(o.analytic.ampQ-o.state.chargeQ)>.10);
 return o;
}
async function localWorksheet(p,s){
 await by(p,'btn-export-studio').click();
 const host=by(p,'svg-preview-box');await host.locator('svg').waitFor({state:'visible'});
 const pending=p.waitForEvent('download');await by(p,'btn-download-svg').click();const d=await pending;
 assert.equal(await d.failure(),null);
 const file='actual-lossless-finite-reference-worksheet.svg';
 await d.saveAs(path.join(out,file));const b=fs.readFileSync(path.join(out,file));
 const shape=await host.evaluate((el,xml)=>{
  const u=new DOMParser().parseFromString(xml,'image/svg+xml').documentElement,x=el.querySelector('svg');
  const list=key=>[...u.children].filter(o=>o.localName===key);
  const labels=list('text').map(k=>k.textContent),ink=[...x.children].filter(o=>o.localName==='text').map(y=>{const m=y.getBBox();return {s:y.textContent,left:m.x,right:m.x+m.width,top:m.y,bottom:m.y+m.height};});
  return {valid:u.localName==='svg'&&!u.querySelector('parsererror,image,script,foreignObject'),title:u.querySelector('title')?.textContent??null,labels,ink,
    paths:list('polyline').map(t=>t.getAttribute('points').split(/\s+/).length),arrows:list('line').filter(z=>z.hasAttribute('marker-end')).length};
 },b.toString('utf8'));
 report.svg={file,png:await photo(p,'actual-lossless-new-worksheet-preview',host),sha:sha(b),bytes:b.length,actual:shape,state:s};
 assert.ok(shape.valid);assert.equal(shape.title,svgTitle);assert.deepEqual(shape.paths,[81,41]);assert.equal(shape.arrows,3);
 assert.ok(shape.labels.includes('电流换向 · 无稳态峰值')&&shape.labels.includes('零初态：电荷包络 ∝ t'));
 assert.equal(shape.labels.filter(x=>x.includes('无有限周期稳态')).length,1);
 assert.ok(!shape.labels.some(x=>/Infinity|NaN|∞|Iₘ=/.test(x)));
 assert.ok(shape.labels.includes('i='+s.currentI.toFixed(3)+' A')&&shape.labels.includes('q='+s.chargeQ.toFixed(3)+' C'));
 const label=shape.ink.find(x=>x.s==='零初态：电荷包络 ∝ t');
 assert.ok(label.right>label.left&&label.bottom>label.top);
 await by(p,'btn-close-export-studio').click();await settle(p);assert.deepEqual(await read(p),s);
}
try{
 if(!file){report.distIndex=sha(fs.readFileSync('apps/web/dist/index.html'));({origin,server}=await startDistServer());}
 browser=await chromium.launch({headless:true});report.browser=browser.version();
 if(file){
  const {p,c}=await ctx({width:1280,height:760},{offline:true});
  try{await phase('only-new-formula-in-actual-disconnected-file',p,async()=>{
   const initial=await open(p,true),html=fs.readFileSync(path.join(out,model+'.html'));
   report.sf={bytes:html.length,sha:sha(html),actualOrigin:new URL(p.url()).protocol,initial};
   const o=await advanceThree(p,true),frame='file-actual-new-lossless-finite-reading';
   report.sf.held=o;await obtainAppearance(p,frame,true);
   await newFormula(p,frame,'[data-formula-id]',o.state,true);
   const eq=await clocks(p,true,true);exactRead(eq,o.state);report.sf.clocksAtHold=eq;
  });}finally{await c.close();}
 }else{
  await checkSized(1024,576);await checkSized(3840,2160);
  const {p,c}=await ctx({width:1280,height:720});let s;
  try{
   await phase('only-new-finite-analytical-reading',p,async()=>{
    await open(p);await values(p);const o=await advanceThree(p);s=o.state;
    const frame='1280-actual-new-lossless-finite-reading';
    await obtainAppearance(p,frame);await newFormula(p,frame,'[data-testid=formula-card]',s,true);
    const eq=await clocks(p,false,true);exactRead(eq,s);report.finiteHeld={...o,clocks:eq};
   });
   if(s)await phase('actual-updated-finite-time-worksheet',p,()=>localWorksheet(p,s));
  }finally{await c.close();}
 }
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.net,[]);
}catch(e){failed??=e;report.red.push({outer:String(e.stack??e)});}
finally{
 if(browser)await browser.close().catch(()=>{});if(server)await new Promise(r=>server.close(r));
 report.status=failed?'ACTUAL_RED_PRESERVE_ORIGINALS':report.holds.length?'ACTUAL_PRODUCT_HOLDS':'ACTUAL_SCOPED_PASS';
 fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
 if(failed||report.holds.length){console.error(failed??report.holds.map(x=>x.kind));process.exitCode=1;}
}
