import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {startDistServer} from './visual-audit.mjs';

const model='em-ac-generator-rms',preset='half-wave-rectifier-rms',dist='apps/web/dist',out='artifacts/e07-half-wave';
const product=process.env.PHYSFORGE_PRODUCT_SHA,scope=process.env.PHYSFORGE_E07_SCOPE??'web';
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const hash=b=>createHash('sha256').update(b).digest('hex');
const inventory=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
 const f=path.join(d,e.name);return e.isDirectory()?inventory(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),hash(fs.readFileSync(f))]];
});
const report={model,preset,product,source,scope,build:null,phase:{},red:[],holds:[],images:{},errors:[],requests:[]};
fs.mkdirSync(out,{recursive:true});
let server,origin,browser,err;
const near=(a,b,t,k)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=t,k+': '+a+' vs '+b);
const by=(p,id)=>p.getByTestId(id),cv=(p,f=false)=>by(p,f?'sf-canvas':'simulation-canvas');
const play=p=>p.locator('[data-testid=topbar] [data-testid=btn-play-pause]');
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const state=async(p,f=false)=>JSON.parse(await cv(p,f).getAttribute('data-generator-rendered'));
const wait=(p,t,f=false)=>p.waitForFunction(({id,t})=>JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.generatorRendered??'null')?.t>=t,{id:f?'sf-canvas':'simulation-canvas',t},{timeout:20000});
const read=async(p,f=false)=>p.evaluate(f=>window.__e07Native.read(f?'sf-canvas':'simulation-canvas'),f);
const notes=(p,selector)=>p.locator(selector).evaluateAll(c=>c.flatMap(el=>[...el.querySelectorAll('annotation')].map(n=>n.textContent)));
const photo=async(p,name,locator)=>{
 const n=name+'.png',options={path:path.join(out,n),timeout:5000};
 const b=locator?await locator.screenshot(options):await p.screenshot(options);
 report.images[n]={sha256:hash(b),bytes:b.length,viewport:p.viewportSize(),kind:locator?'native locator capture':'native original viewport'};
 return n;
};
async function phase(name,p,f){
 try{await f();report.phase[name]='SCOPED_ASSERTED_PENDING_ORIGINAL_REVIEW';}
 catch(e){err??=e;report.phase[name]='RED';report.red.push({name,error:String(e.stack??e)});if(p&&!p.isClosed())await photo(p,'stopped-'+name).catch(()=>{});}
}
function painter(){
 const proto=CanvasRenderingContext2D.prototype,d=new WeakMap(),tag='__e07PlotPath';
 const main=c=>['simulation-canvas','sf-canvas'].includes(c.canvas?.dataset?.testid);
 const scope=c=>Boolean(c.canvas?.closest('[data-testid=uplot-container],[data-testid=sf-uplot]'));
 const rec=c=>{let v=d.get(c.canvas);if(!v){v={path:[],lines:[],dots:[],labels:[],plot:[],ticks:[]};d.set(c.canvas,v);}return v;};
 const coordinate=(c,x,y)=>{const a=c.getTransform(),r=c.canvas.getBoundingClientRect();return {x:(a.a*x+a.c*y+a.e)*r.width/c.canvas.width,y:(a.b*x+a.d*y+a.f)*r.height/c.canvas.height};};
 for(const n of ['clearRect','fillRect']){
  const old=proto[n];proto[n]=function(x,y,w,h){
   if((main(this)||scope(this))&&x===0&&y===0&&w>=this.canvas.width-1&&h>=this.canvas.height-1)
    Object.assign(rec(this),{path:[],lines:[],dots:[],labels:[],plot:[],ticks:[]});
   return old.apply(this,arguments);
  };
 }
 const ft=proto.fillText;proto.fillText=function(s,x,y,maxWidth){
  if(main(this)||scope(this)){
   const m=this.measureText(s),a=coordinate(this,x-m.actualBoundingBoxLeft,y-m.actualBoundingBoxAscent),b=coordinate(this,x+m.actualBoundingBoxRight,y+m.actualBoundingBoxDescent);
   (main(this)?rec(this).labels:rec(this).ticks).push({s:String(s),anchor:coordinate(this,x,y),font:this.font,color:this.fillStyle,box:[a.x,a.y,b.x,b.y],maxWidth:maxWidth??null});
  }return ft.apply(this,arguments);
 };
 const bp=proto.beginPath;proto.beginPath=function(){if(main(this))rec(this).path=[];return bp.apply(this,arguments);};
 for(const n of ['moveTo','lineTo']){const old=proto[n];proto[n]=function(x,y){if(main(this))rec(this).path.push(coordinate(this,x,y));return old.apply(this,arguments);};}
 const arc=proto.arc;proto.arc=function(x,y,r){if(main(this)&&r===4)rec(this).dots.push({...coordinate(this,x,y),fill:this.fillStyle,r});return arc.apply(this,arguments);};
 const Old=window.Path2D;window.Path2D=class P extends Old{
  constructor(...args){super(...args);this[tag]=args[0]?.[tag]?.slice()??[];}
  moveTo(x,y){this[tag]?.push([x,y]);return super.moveTo(x,y);}
  lineTo(x,y){this[tag]?.push([x,y]);return super.lineTo(x,y);}
 };
 const st=proto.stroke;proto.stroke=function(q){
  if(main(this)){const v=rec(this);if([2,3,4,81].includes(v.path.length))v.lines.push({color:this.strokeStyle,width:this.lineWidth,dash:this.getLineDash(),p:v.path.slice()});}
  if(scope(this)&&q?.[tag]?.length>=8)rec(this).plot.push({color:this.strokeStyle,p:q[tag].map(([x,y])=>coordinate(this,x,y))});
  return st.apply(this,arguments);
 };
 window.__e07Native={read(id){
  const c=document.querySelector('[data-testid="'+id+'"]'),r=c.getBoundingClientRect(),v=d.get(c)??{},f=id==='sf-canvas';
  const p=document.querySelector('[data-testid="'+(f?'sf-uplot':'uplot-container')+'"] canvas'),pState=p&&d.get(p);
  const chrome=['right-control-panel','floating-scope-dock','fullscreen-formula','fullscreen-title','fullscreen-controls','story-hud'].flatMap(id=>{
   const b=document.querySelector('[data-testid="'+id+'"]')?.getBoundingClientRect();
   return b&&b.width&&b.height?[{id,box:[b.left,b.top,b.right,b.bottom]}]:[];
  });
  return {state:JSON.parse(c.dataset.generatorRendered??'null'),view:JSON.parse(c.dataset.generatorView??'null'),
   canvas:{x:r.x,y:r.y,w:r.width,h:r.height,back:[c.width,c.height]},
   labels:v.labels?.slice(-42)??[],dots:v.dots?.slice(-12)??[],lines:v.lines?.slice(-85)??[],chrome,
   ...(pState?{plot:{ticks:pState.ticks.slice(-55),strokes:pState.plot.slice(-18)}}:{})};
 }};
}
async function context(viewport,isFile=false){
 const c=await browser.newContext({viewport,deviceScaleFactor:1,locale:'zh-CN',acceptDownloads:true,offline:isFile,serviceWorkers:'block'});
 await c.addInitScript(painter);
 const p=await c.newPage();p.setDefaultTimeout(7000);
 p.on('pageerror',e=>report.errors.push({isFile,error:e.message}));
 p.on('console',m=>{if(m.type()==='error')report.errors.push({isFile,error:m.text()});});
 p.on('request',r=>{if(/^https?:/i.test(r.url())&&(isFile||!r.url().startsWith(origin+'/')))report.requests.push(r.url());});
 return {p,c};
}
async function open(p,f=false){
 if(f){await p.goto(pathToFileURL(path.resolve(out,model+'.html')).href);assert.match(p.url(),/^file:/);
  const s=p.locator('[data-preset-id="'+preset+'"]');await s.scrollIntoViewIfNeeded();await s.click();}
 else{
  await p.goto(origin+'/PhysForge/?model='+model);
  await p.waitForFunction(id=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===id,model);
  await by(p,'preset-select').selectOption(preset);
 }
 await p.waitForFunction(id=>{
  const s=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.generatorRendered??'null');
  return s?.t===0&&s.waveform==='half-wave'&&s.freqHz===2;
 },f?'sf-canvas':'simulation-canvas');
 if(!f){const b=by(p,'btn-expand-oscilloscope');if(await b.isVisible())await b.click();}
 await settle(p);
 return stock(await state(p,f));
}

const T=.5,V=4*Math.PI,fluxMax=.1;
function stock(s,expectedR=10){
 assert.ok(s);assert.equal(s.waveform,'half-wave');assert.equal(s.freqHz,2);assert.equal(s.loadR,expectedR);
 const angle=2*Math.PI*s.t/T,e=V*Math.sin(angle),u=Math.max(0,e),f=fluxMax*Math.cos(angle);
 near(s.sourceEmfV,e,1e-8,'actual signed e');
 near(s.fluxWb,f,1e-8,'single-turn flux');
 near(s.fluxLinkageWbTurn,10*f,1e-8,'flux linkage');
 near(s.uInstV,u,1e-8,'u=max(0,e), not |e|');
 near(s.currentA,u/expectedR,1e-8,'actual load current');
 near(s.pInstW,u*u/expectedR,1e-8,'actual heat power');
 near(s.uRmsV,V/2,1e-8,'literal half-wave RMS');
 near(s.pAvgW,(V/2)**2/expectedR,1e-8,'load mean scaling');
 const d=s.t/T,n=Math.floor(d),x=Math.min(d-n,.5);
 const q=V*V*T/expectedR*(n*.25+x/2-Math.sin(4*Math.PI*x)/(8*Math.PI));
 near(s.jouleHeatJ,q,1e-8,'half-wave accumulated heat, flat while cutoff');
 return s;
}
const bbox=p=>[Math.min(...p.map(q=>q.x)),Math.min(...p.map(q=>q.y)),Math.max(...p.map(q=>q.x)),Math.max(...p.map(q=>q.y))];
const overlap=(a,b)=>Math.max(0,Math.min(a[2],b[2])-Math.max(a[0],b[0]))*Math.max(0,Math.min(a[3],b[3])-Math.max(a[1],b[1]));
function marks(d){
 const c=d.lines.find(v=>v.p.length===4&&v.width===5&&['#f59e0b','#92400e'].includes(v.color));
 const u=d.lines.filter(v=>v.p.length===81&&['#38bdf8','#0369a1'].includes(v.color));
 const w=d.lines.filter(v=>v.p.length===81&&['#f472b6','#be123c'].includes(v.color));
 const a=d.lines.find(v=>v.p.length===2&&Math.abs(v.width-1.8)<1e-6&&['#fbbf24','#92400e'].includes(v.color)&&v.dash[0]===5&&v.dash[1]===4);
 const marker=d.lines.find(v=>v.p.length===2&&v.dash[0]===3&&v.dash[1]===4);
 return {c,u,w,a,marker};
}
function renderFacts(d){
 const m=marks(d);
 assert.ok(m.c&&m.u.length===2&&m.w.length===2&&m.a&&m.marker,'actual coil + two curves + average + phase cursor must be real strokes: '+JSON.stringify(Object.fromEntries(Object.entries(m).map(([k,v])=>[k,v?.p?.length??null]))));
 assert.equal(d.dots.filter(x=>['#38bdf8','#0369a1','#f472b6','#be123c'].includes(x.fill)).length,2);
 const {width,height,scale,offsetX,offsetY}=d.view,ppm=.24*Math.min(width,height)*scale,sx=.45*width+offsetX,sy=height/2+offsetY;
 const v=d.state,ph=v.referencePhase,a=2*Math.PI*ph,h=.55*(-Math.sin(a)*Math.sqrt(.84)+Math.cos(a)*.4);
 const coil=bbox(m.c.p),left=sx-1.45*ppm;
 near((coil[0]+coil[2])/2,left,.55,'coil center uses authored frame');
 near(coil[2]-coil[0],Math.abs(2*h)*ppm,.6,'true oblique coil panel width');
 const cursor=sx+(.08+2.4*ph)*ppm;
 near(m.marker.p[0].x,cursor,.6,'phase cursor x equals actual phase');
 for(const dot of d.dots)near(dot.x,cursor,.7,'two painted dots same phase');
 const uDot=d.dots.find(q=>['#38bdf8','#0369a1'].includes(q.fill)),pDot=d.dots.find(q=>['#f472b6','#be123c'].includes(q.fill));
 near(uDot.y,sy-(.49+.36*v.uInstV/v.uPeakV)*ppm,.6,'actual signed voltage dot y');
 near(pDot.y,sy-(-.78+.47*v.pInstW/(v.uPeakV**2/v.loadR))*ppm,.6,'actual nonnegative power dot y');
 const base=m.w[0].p[0].y, avgNative=base-m.a.p[0].y,spanX=m.w[1].p.at(-1).x-m.w[0].p[0].x;
 const actualArea=m.w.reduce((sum,seg)=>sum+seg.p.slice(1).reduce((acc,cur,i)=>acc+(2*base-cur.y-seg.p[i].y)*(cur.x-seg.p[i].x)/2,0),0);
 near(actualArea/(avgNative*spanX),1,1e-6,'painted single power lobe equals its ideal mean-area rectangle');
 near(m.a.p[0].y,sy-(-.78+.47*v.pAvgW/(v.uPeakV**2/v.loadR))*ppm,.6,'actual average-power height');
 const ys=sy-.49*ppm,u=m.u.flatMap(x=>x.p),power=m.w.flatMap(x=>x.p);
 assert.ok(u.every(q=>q.y<=ys+.01),'no negative load waveform painted');
 near(m.u[0].p.at(-1).y,ys,.02,'outgoing cusp reaches zero');
 near(m.u[1].p[0].y,ys,.02,'incoming cusp reaches zero');
 near(m.u[0].p.at(-1).x,m.u[1].p[0].x,.02,'actual positive lobe and inactive half join on zero');
 assert.ok(m.u[1].p.every(q=>Math.abs(q.y-ys)<=.03),'true second-half load stays on zero');
 assert.ok(m.w[1].p.every(q=>Math.abs(q.y-base)<=.03),'true second-half heat power stays on zero');
 assert.ok(ys-Math.min(...m.u[0].p.map(q=>q.y))>.3*ppm,'real positive half lobe');
 const body={coil,voltage:bbox(u),heat:bbox(power)};
 const labels=d.labels.filter(l=>/中性面|^θ=|^B |源 e|负载|Urms=|Pavg=|^t\/T/.test(l.s));
 const byPage=b=>[b[0]+d.canvas.x,b[1]+d.canvas.y,b[2]+d.canvas.x,b[3]+d.canvas.y];
 const barCollisions=[...Object.entries(body),...labels.map(l=>[l.s,l.box])].flatMap(([k,b])=>d.chrome.filter(x=>overlap(byPage(b),x.box)>4).map(x=>({k,via:x.id,area:overlap(byPage(b),x.box)})));
 return {ppm,body,labels,barCollisions,ph,dots:d.dots,curveCounts:[m.u.map(q=>q.p.length),m.w.map(q=>q.p.length)],nativeAreaPixels2:actualArea,averageAreaPixels2:avgNative*spanX,actualCamera:d.view};
}
async function synchronize(p,f=false){
 const id=f?'sf-canvas':'simulation-canvas',pre=f?'sf-':'',u=f?'sf-uplot':'uplot-container';
 const clocks=await p.waitForFunction(({id,pre,u})=>{
  const a=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.generatorRendered??'null')?.t,
   r=Number(document.querySelector('[data-testid="'+pre+'generator-readouts"]')?.dataset.sampleTime),
   c=Number(document.querySelector('[data-testid="'+u+'"]')?.dataset.lastSampleT);
  return Number.isFinite(a)&&Math.abs(a-r)<1e-9&&Math.abs(a-c)<1e-9?{tCanvas:a,tReadout:r,tScope:c}:false;
 },{id,pre,u},{timeout:12000});
 const data=stock(await state(p,f)),labels={},times=await clocks.jsonValue();
 for(const [key,unit] of [['uInstV','V'],['uRmsV','V'],['currentA','A'],['sourceEmfV','V'],['fluxWb','Wb'],['pInstW','W'],['pAvgW','W'],['jouleHeatJ','J']]){
  const t=(await by(p,pre+'generator-'+key).textContent()).trim();labels[key]=t;
  assert.ok(t.endsWith(' '+unit),'displayed '+key+' unit');near(parseFloat(t.replace('−','-')),data[key],.00051,unit+' same instant from '+key);
 }
 return {data,labels,times};
}

const top=(p,k)=>p.locator('[data-testid=topbar] [data-testid="'+k+'"]');
async function step(p,n){for(let i=0;i<n;i++)await top(p,'btn-step').click();await settle(p);}
async function scopes(p){
 const A=by(p,'scope-channel-a'),B=by(p,'scope-channel-b'),dock=by(p,'floating-scope-dock'),u=by(p,'uplot-container');
 const before=(await synchronize(p)).data;report.plot={};
 const pick=async(loc,key)=>{for(let i=0;i<9&&(await loc.getAttribute('data-channel-key'))!==key;i++)await loc.click();assert.equal(await loc.getAttribute('data-channel-key'),key);};
 for(const [mode,a,b,units] of [['shared','sourceEmfV','uInstV',['V','V']],['separate','sourceEmfV','currentA',['V','A']]]){
  await pick(A,a);await pick(B,b);
  await p.waitForFunction(({a,b,mode})=>{
    const q=document.querySelector('[data-testid=uplot-container]');
    return q?.dataset.plotChannelA===a&&q?.dataset.plotChannelB===b&&document.querySelector('[data-testid=floating-scope-dock]')?.dataset.scopeUnits===mode;
  },{a,b,mode},{timeout:8500});await settle(p);
  const clocks=(await synchronize(p)).times,frame=await read(p),capt=await photo(p,'03-'+mode+'-native-e-versus-load');
  const n=Number(await u.getAttribute('data-sample-count')),title=[await A.getAttribute('title'),await B.getAttribute('title')];
  report.plot[mode]={a,b,units,clocks,n,title,capt,actualPlot:frame.plot,held:frame.state};
  assert.deepEqual(frame.state,before);assert.ok(title.every((v,j)=>v.includes('('+units[j]+')')));
  assert.equal(await dock.getAttribute('data-scope-units'),mode);assert.ok(n>=14);
  const plottedE=frame.plot?.strokes.findLast(s=>s.color==='#60a5fa');
  const plottedU=frame.plot?.strokes.findLast(s=>s.color===(mode==='shared'?'#38bdf8':'#a78bfa'));
  assert.ok(plottedE?.p.length>=8&&plottedU?.p.length>=8,'both actual colored native series, not only control labels');
  const tail=plottedU.p.slice(-3).map(q=>q.y),eLast=plottedE.p.at(-1),uLast=plottedU.p.at(-1);
  report.plot[mode].paintedTail={tail,eLast,uLast};
  assert.ok(Math.max(...tail)-Math.min(...tail)<=1,'actual cutoff load history is flat');
  if(mode==='shared')assert.ok(eLast.y>uLast.y+3,'actual negative e below zero load on shared volts');
 }
}
async function reference(p){
 const menu=by(p,'btn-tools-menu'),tools=by(p,'tools-menu'),ref=by(p,'select-reference-frame');
 const g=await read(p),before=renderFacts(g);
 await menu.click();assert.equal(await by(p,'btn-view-3d').count(),0);
 await ref.selectOption('coil-frame');assert.equal(await ref.inputValue(),'coil-frame');if(await tools.isVisible())await menu.click();
 await settle(p);const a=await read(p),after=renderFacts(a),file=await photo(p,'04-real-coil-frame-held-negative-e');
 report.reference={before,after,initial:g.view,translated:a.view,file};
 assert.deepEqual(g.state,a.state);
 near(a.view.offsetX-g.view.offsetX,1.45*before.ppm,.65,'real coil reference shifts scene using stock centre, not fake camera stabilization');
 if(after.barCollisions.length)report.holds.push({kind:'actual half-wave coil reference overlaps shared host',file,contacts:after.barCollisions});
 await menu.click();await ref.selectOption('ground');if(await tools.isVisible())await menu.click();await settle(p);
 const end=await read(p);assert.deepEqual(end.state,g.state);assert.deepEqual(end.view,g.view);
 report.reference.returnExact=true;
}
function captions(facts,formula,{size,paper,isFile=false}={}){
 const l=facts.labels;
 const native=l.find(x=>x.s.startsWith('u / V'));
 assert.ok(native&&native.s.includes('0–12.6')&&!native.s.includes('±'),'nonnegative voltage range must be on actual Canvas');
 assert.ok(native.s.includes('Urms=6.28'));
 assert.ok(l.some(x=>x.s.includes('Tᵤ=T')),'mechanical T and load T have the same duration');
 assert.ok(formula.some(x=>x.includes('u=\\max(0,e)')&&x.includes('T_u=T')),'real rendered formula relates e and u, no full-wave alias');
 assert.ok(formula.some(x=>x.includes('=\\frac{E_m}{2}')),'real formula shows half-wave RMS');
 if(size===3840){assert.ok(l.length>=7);assert.ok(l.every(x=>Number(x.font.match(/([0-9.]+)px/)?.[1])>=18),'scored live classroom Canvas marks at UHD');}
 return native;
}
async function held(p){
 const init=await open(p),toggle=by(p,'btn-toggle-formula-values');
 if(await toggle.getAttribute('aria-pressed')!=='true')await toggle.click();
 report.witness={initial:init};
 const first=await read(p),firstFacts=renderFacts(first);
 assert.ok(firstFacts.labels.some(x=>x.s.includes('中性面')&&!x.s.includes('近')&&x.s.includes('e=0')));
 await step(p,7);
 const pc=await synchronize(p),nearby=await read(p);
 assert.ok(pc.data.sourceEmfV>12&&pc.data.uInstV>12&&pc.data.pInstW>14);
 report.witness.on={...pc,actual:await photo(p,'01-real-positive-half-load-conducting'),facts:renderFacts(nearby)};
 await p.getByLabel('播放倍速').selectOption('0.5');
 await p.evaluate(()=>{
  const c=document.querySelector('[data-testid=simulation-canvas]'),o={trace:[],clicks:[],prev:JSON.parse(c.dataset.generatorRendered).t};window.__halfEvidence=o;
  o.mo=new MutationObserver(()=>{const s=JSON.parse(c.dataset.generatorRendered);if(s&&s.t>o.prev){
   o.prev=s.t;const v=window.__e07Native.read('simulation-canvas');
   o.trace.push({s,wall:performance.now(),dots:v.dots,nativeCanvas:v.lines.some(x=>x.p.length===81)});
  }});
  o.mo.observe(c,{attributes:true,attributeFilter:['data-generator-rendered']});
  document.addEventListener('click',e=>{if(e.target?.closest('[data-testid=topbar] [data-testid=btn-play-pause]'))o.clicks.push({trusted:e.isTrusted,wall:performance.now()});},true);
 });
 try{await play(p).click();await wait(p,.350);}
 finally{
  if((await play(p).getAttribute('aria-label'))==='暂停')await play(p).click();
  await settle(p);report.witness.shortTrace=await p.evaluate(()=>{const o=window.__halfEvidence;o.mo.disconnect();return {trace:o.trace,clicks:o.clicks};});
 }
 const trace=report.witness.shortTrace,q=await synchronize(p),scene=await read(p),formula=await notes(p,'[data-testid=formula-card]');
 report.witness.off={...q,formula,facts:renderFacts(scene),actual:await photo(p,'02-real-negative-half-load-cutoff')};
 assert.ok(q.data.t<.46&&q.data.sourceEmfV< -5&&q.data.uInstV===0&&q.data.pInstW===0);
 assert.ok(formula.some(x=>x.includes('e='+q.data.sourceEmfV.toFixed(2)))&&formula.some(x=>x.includes('u=0.00')));
 captions(report.witness.off.facts,formula);
 assert.equal(trace.clicks.length,2);assert.ok(trace.clicks.every(x=>x.trusted));
 assert.ok(trace.trace.length>=10&&trace.trace.every(x=>x.nativeCanvas&&x.dots.length===2&&stock(x.s)));
 assert.ok(trace.trace.at(-1).s.t-trace.trace[0].s.t<.4,'targeted positive-to-cutoff witness only, never a new full cycle');
 const neg=trace.trace.filter(x=>x.s.sourceEmfV< -1e-6);assert.ok(neg.length>2&&neg.every(x=>x.s.uInstV===0&&x.s.pInstW===0&&Math.abs(x.s.jouleHeatJ-neg[0].s.jouleHeatJ)<1e-10));
 await settle(p);assert.deepEqual(await state(p),q.data);
}
async function layer(p){
 const sel=by(p,'right-control-panel').locator('summary').filter({hasText:'更多参数与图层'});
 if(!(await sel.evaluate(e=>e.parentElement.open)))await sel.click();
 const before=await state(p),capture=()=>cv(p).evaluate(c=>c.toDataURL('image/png'));
 const on=hash(Buffer.from((await capture()).split(',')[1],'base64'));
 report.layers={on,before};
 for(const [k,name] of [['curves',/实际电压\/功率与等面积平均功率/],['coil',/2\.5D 发电机/]]){
  const actual=by(p,'right-control-panel').getByRole('checkbox',{name});assert.ok(await actual.isChecked());
  await actual.uncheck();await settle(p);
  const off=hash(Buffer.from((await capture()).split(',')[1],'base64')),geometry=marks(await read(p));
  report.layers[k]={off,geometry:{u:geometry.u.length,w:geometry.w.length,coil:!!geometry.c},photo:await photo(p,'layer-'+k+'-off')};
  assert.notEqual(on,off);assert.deepEqual(await state(p),before);
  if(k==='curves')assert.deepEqual(report.layers[k].geometry,{u:0,w:0,coil:true});
  else assert.deepEqual(report.layers[k].geometry,{u:2,w:2,coil:false});
  await actual.check();await settle(p);
  report.layers[k].restored=hash(Buffer.from((await capture()).split(',')[1],'base64'));
  assert.equal(report.layers[k].restored,on,'real backing Canvas & pixels exactly restored');
 }
 if(await sel.evaluate(e=>e.parentElement.open))await sel.click();
 await settle(p);
}
async function tuneR(p){
 const slider=by(p,'param-slider-loadR');await slider.scrollIntoViewIfNeeded();
 assert.equal(await slider.inputValue(),'10');await slider.press('ArrowRight');
 await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]').dataset.generatorRendered)?.loadR===12);
 assert.equal(await slider.inputValue(),'12');await settle(p);
 const base=stock(await state(p),12);near(base.t,0,1e-10,'actual parameter change resets experimental epoch');
 const visible=(await by(p,'param-value-loadR').innerText()).trim();assert.match(visible,/12/);
 await step(p,7);const actual=stock(await state(p),12);
 const labels={};
 for(const [k,v] of [['currentA','A'],['uInstV','V'],['pInstW','W'],['pAvgW','W']]){
  const text=(await by(p,'generator-'+k).textContent()).trim();assert.ok(text.endsWith(' '+v));
  near(parseFloat(text.replace('−','-')),actual[k],.00051,'real changed R '+k);labels[k]=text;
 }
 report.tune={base,actual,visible,labels,photo:await photo(p,'06-trusted-R12-real-power-and-rms')};
}
async function print(p){
 await top(p,'btn-reset').click();await settle(p);
 const start=stock(await state(p));near(start.t,0,1e-10,'same phase as retained native legacy print');
 await by(p,'btn-export-studio').click();const preview=by(p,'svg-preview-box'),live=preview.locator('svg');await live.waitFor({state:'visible'});
 const r=p.waitForEvent('download');await by(p,'btn-download-svg').click();const d=await r;assert.equal(await d.failure(),null);
 const name='half-wave-actual-worksheet.svg';await d.saveAs(path.join(out,name));const b=fs.readFileSync(path.join(out,name));
 const raw=await live.evaluate((svg,s)=>{
  const dl=new DOMParser().parseFromString(s,'image/svg+xml').documentElement;
  const child=(n,k)=>[...n.children].filter(q=>q.localName===k);
  const xmlText=child(dl,'text').map(e=>e.textContent);
  const text=child(svg,'text').map(e=>{const b=e.getBBox();return {text:e.textContent,box:[b.x,b.y,b.x+b.width,b.y+b.height],x:e.getAttribute('x'),y:e.getAttribute('y')};});
  const poly=child(dl,'polyline').map(e=>e.getAttribute('points').trim().split(/\s+/).map(k=>k.split(',').map(Number)));
  return {valid:dl.localName==='svg'&&!dl.querySelector('parsererror,image,script,foreignObject'),xmlText,text,poly,zero: +child(dl,'line')[0].getAttribute('y1')};
 },b.toString('utf8'));
 const core=b.toString('utf8').replace(/^[ \t]*<text\b[^>]*>(?:Uᵣₘₛ|理想半波整流)[^<]*<\/text>\r?\n/gm,'');
 const rms=raw.text.find(x=>x.text==='Uᵣₘₛ = 6.28 V'),graphTop=Math.min(...raw.poly[0].map(q=>q[1]))-.75;
 report.svg={name,sha:hash(b),bytes:b.length,raw,graphTop,clearance:rms?graphTop-rms.box[3]:null,
  nonTargetByteHash:hash(core),native:await photo(p,'05-actual-readable-half-wave-SVG-preview',preview)};
 assert.ok(raw.valid);assert.deepEqual(raw.xmlText,raw.text.map(x=>x.text));
 assert.equal(hash(core),'a25cef65a06f02f4ca309f72e91d97da0c446a4d94b43cb21fb721bff67da2e6','all bytes except two printed labels match actual archived baseline');
 assert.ok(rms&&report.svg.clearance>=4);
 assert.ok(raw.text.some(x=>x.text==='理想半波整流 · u = max(0, e) · u/V'));
 assert.ok(raw.poly[2].every(q=>Math.abs(q[1]-raw.zero)<.002)&&raw.poly[0].some(q=>q[1]<raw.zero-20));
 await by(p,'btn-close-export-studio').click();await settle(p);assert.deepEqual(await state(p),start);
}
async function uhd(p){
 await open(p);
 for(const mode of ['workbench','direct']){
  if(mode==='direct'){await by(p,'btn-fullscreen-speech').click();await by(p,'btn-exit-fullscreen-speech').waitFor();await settle(p);}
  const scene=await read(p),f=renderFacts(scene),formula=await notes(p,mode==='direct'?'[data-testid=fullscreen-formula]':'[data-testid=formula-card]');
  (report.uhd??={})[mode]={facts:f,formula,photo:await photo(p,'4K-'+mode+'-actual-half-wave')};
  captions(f,formula,{size:3840});
  if(f.barCollisions.length)report.holds.push({kind:'native UHD model ink intersects host',mode,contacts:f.barCollisions});
 }
 assert.equal(await by(p,'btn-view-3d-fullscreen').count(),0,'this is a 2.5D Canvas projection, not WebGL');
}
async function standalone(p){
 const init=await open(p,true),b=fs.readFileSync(path.join(out,model+'.html')),tile=p.locator('[data-formula-id=ac-rms-eq]');
 const badge=p.locator('[data-preset-id="'+preset+'"]');
 await tile.scrollIntoViewIfNeeded();await settle(p);
 const f=await notes(p,'[data-formula-id]');report.file={url:p.url().replace(/^.*\//,'file:/…/'),bytes:b.length,sha:hash(b),init,formula:f,initial:await photo(p,'file-actual-stock-half-wave-start')};
 assert.equal(await badge.evaluate(el=>el.style.borderColor),'var(--pf-accent)');
 const step=p.getByRole('button',{name:'单步',exact:true});
 for(let i=0;i<20;i++)await step.click();
 await tile.scrollIntoViewIfNeeded();await settle(p);
 const after=await synchronize(p,true),formula=await notes(p,'[data-formula-id]'),scene=await read(p,true);
 report.file.after={after,formula,scene,photo:await photo(p,'file-actual-negative-source-zero-load')};
 near(after.data.t,20/60,1e-8,'twenty actual offline Steps');
 assert.ok(after.data.sourceEmfV< -8&&after.data.uInstV===0&&after.data.currentA===0&&after.data.pInstW===0);
 assert.ok(formula.some(x=>x.includes('e='+after.data.sourceEmfV.toFixed(2)))&&formula.some(x=>x.includes('u=0.00')));
 captions(renderFacts(scene),formula,{isFile:true});
 await p.getByRole('button',{name:'复位',exact:true}).click();await settle(p);
 assert.deepEqual(await state(p,true),init);report.file.reset=true;
}
try{
 assert.match(product??'',/^[0-9a-f]{40}$/);
 if(scope==='web'){
  const d=JSON.parse(fs.readFileSync(path.join(dist,'t02-build-provenance.json'),'utf8'));report.build=d;
  assert.equal(d.source,product);assert.equal(d.harness,source);assert.equal(d.run,process.env.GITHUB_RUN_ID);
  assert.equal(d.distSha256,hash(JSON.stringify(inventory(dist))));
  assert.equal(d.indexSha256,hash(fs.readFileSync(path.join(dist,'index.html'))));
  ({origin,server}=await startDistServer());
 }
 browser=await chromium.launch({headless:true});report.browser=browser.version();
 if(scope==='file'){
  const {p,c}=await context({width:1280,height:720},true);
  try{await phase('actually-disconnected-half-wave-file',p,()=>standalone(p));}finally{await c.close();}
 }else{
  const {p,c}=await context({width:1280,height:720});
  try{
   await phase('native-held-real-polarity-contrast',p,()=>held(p));
   if((await state(p))?.sourceEmfV< -5){
    await phase('two-actual-unit-axis-modes',p,()=>scopes(p));
    await phase('actual-held-layer-restoration',p,()=>layer(p));
    await phase('actual-held-coil-reference',p,()=>reference(p));
   }
   await phase('actual-stock-worksheet',p,()=>print(p));
   if(report.svg)await phase('actual-load-resistance-control',p,()=>tuneR(p));
  }finally{await c.close();}
  const q=await context({width:3840,height:2160});
  try{await phase('affected-UHD-two-view-caption-only',q.p,()=>uhd(q.p));}finally{await q.c.close();}
 }
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.requests,[]);
}catch(e){err??=e;report.red.push({name:'outer',error:String(e.stack??e)});}
finally{
 if(browser)await browser.close().catch(()=>{});if(server)await new Promise(r=>server.close(r));
 report.status=err?'RED_PRESERVE_ACTUAL_PARTIAL':report.holds.length?'HOLD_NATIVE_READBACK_REQUIRED':'SCOPED_ASSERTED_NOT_STRICT';
 fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
 if(err){console.error(err);process.exitCode=1;}
}
