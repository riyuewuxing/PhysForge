import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {startDistServer} from './visual-audit.mjs';

const model='em-ac-generator-rms',preset='full-wave-rectifier-rms',dist='apps/web/dist',out='artifacts/e07-full-wave';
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
async function context(viewport,isFile=false,video=false){
 const c=await browser.newContext({viewport,deviceScaleFactor:1,locale:'zh-CN',acceptDownloads:true,offline:isFile,serviceWorkers:'block',
  ...(video?{recordVideo:{dir:path.join(out,'staging-video'),size:viewport}}:{})});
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
  return s?.t===0&&s.waveform==='full-wave'&&s.freqHz===2;
 },f?'sf-canvas':'simulation-canvas');
 if(!f){const b=by(p,'btn-expand-oscilloscope');if(await b.isVisible())await b.click();}
 await settle(p);
 return stock(await state(p,f));
}
const T=.5,V=4*Math.PI,W=V**2/(2*10),P=.1;
function stock(s){
 assert.equal(s.waveform,'full-wave');assert.equal(s.freqHz,2);assert.equal(s.loadR,10);
 const a=2*Math.PI*s.t/T,e=V*Math.sin(a),f=P*Math.cos(a);
 near(s.sourceEmfV,e,1e-8,'actual signed electromotive force');near(s.fluxWb,f,1e-8,'actual signed single-turn flux');
 near(s.fluxLinkageWbTurn,10*f,1e-8,'linkage, not single-turn flux');near(s.uInstV,Math.abs(e),1e-8,'real full-wave load voltage is |e|');
 near(s.currentA,Math.abs(e)/s.loadR,1e-8,'load current direction');near(s.pInstW,e**2/s.loadR,1e-8,'actual instantaneous power');
 near(s.jouleHeatJ,(V**2/s.loadR)*(s.t/2-Math.sin(2*a)/(16*Math.PI)),1e-8,'independent analytic heat integral');
 near(s.loadPeakAbsV,V,1e-8,'positive full-wave voltage peak');
 near(s.uRmsV,V/Math.SQRT2,1e-8,'RMS independent convention');near(s.pAvgW,W,1e-8,'mean power');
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
 near(actualArea/(avgNative*spanX),1,1e-6,'actually drawn sum of two power lobes equals the true mean-area rectangle');
 near(m.a.p[0].y,sy-(-.78+.47*v.pAvgW/(v.uPeakV**2/v.loadR))*ppm,.6,'actual average-power height');
 const ys=sy-.49*ppm,u=m.u.flatMap(x=>x.p),power=m.w.flatMap(x=>x.p);
 assert.ok(u.every(q=>q.y<=ys+.01),'no negative load waveform painted');
 near(m.u[0].p.at(-1).y,ys,.02,'outgoing cusp reaches zero');
 near(m.u[1].p[0].y,ys,.02,'incoming cusp reaches zero');
 near(m.u[0].p.at(-1).x,m.u[1].p[0].x,.02,'two actual adjoining lobes');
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
const captionEvidence=(s,f)=>{
 if(f.some(x=>x.includes('u=|e|')||x.includes('u=\\lvert e\\rvert')||x.includes('u=\\left|e\\right|')))return;
 report.holds.push({kind:'actual full-wave symbolic card lacks the load rectification equation',file:s});
};
async function cuspAndSync(p){
 const init=await open(p),toggle=by(p,'btn-toggle-formula-values');
 if(await toggle.getAttribute('aria-pressed')!=='true')await toggle.click();
 const start=await read(p);
 report.witness={initial:init,initialPaint:renderFacts(start)};
 await step(p,7);const pos=await read(p);report.witness.positive={...await synchronize(p),facts:renderFacts(pos),original:await photo(p,'01-positive-source-and-load')};
 assert.ok(pos.state.sourceEmfV>12&&pos.state.uInstV>12);
 await step(p,7);near((await state(p)).t,14/60,1e-9,'real pre-cusp Step time');
 const speed=p.getByLabel('播放倍速');await speed.selectOption('0.1');assert.equal(await speed.inputValue(),'0.1');
 await p.evaluate(()=>{
  const c=document.querySelector('[data-testid=simulation-canvas]'),o={trace:[],clicks:[],previous:JSON.parse(c.dataset.generatorRendered).t};window.__closedWave=o;
  o.watch=new MutationObserver(()=>{
   const s=JSON.parse(c.dataset.generatorRendered);
   if(s&&s.t>o.previous){
    o.previous=s.t;
    const a=window.__e07Native.read('simulation-canvas'),coil=a.lines.find(x=>x.width===5&&x.p.length===4);
    o.trace.push({s,wallMs:performance.now(),coil:coil?.p??null,dots:a.dots,phaseInk:a.labels.find(x=>/中性面|^θ=/.test(x.s))??null});
   }
  });
  o.watch.observe(c,{attributes:true,attributeFilter:['data-generator-rendered']});
  document.addEventListener('click',e=>{if(e.target?.closest('[data-testid=topbar] [data-testid=btn-play-pause]'))o.clicks.push({trusted:e.isTrusted,wallMs:performance.now()});},true);
 });
 let failure,trace;
 try{
  await play(p).click();
  await wait(p,.321);
 }catch(e){failure=e;}
 finally{
  if((await play(p).getAttribute('aria-label'))==='暂停')await play(p).click();
  await settle(p);
  trace=await p.evaluate(()=>{const x=window.__closedWave;x.watch.disconnect();return {trace:x.trace,clicks:x.clicks};});
  fs.writeFileSync(path.join(out,'native-short-cusp-render-trace.json'),JSON.stringify(trace));
 }
 report.witness.trace={n:trace.trace.length,clicks:trace.clicks,
  start:trace.trace[0]?.s.t,end:trace.trace.at(-1)?.s.t,gap:Math.max(...[0,...trace.trace.slice(1).map((k,i)=>k.s.t-trace.trace[i].s.t)]),
  wallS:(trace.clicks[1]?.wallMs-trace.clicks[0]?.wallMs)/1000};
 if(failure)throw failure;
 assert.equal(trace.clicks.length,2);assert.ok(trace.clicks.every(x=>x.trusted));
 assert.ok(trace.trace.length>=12&&trace.trace.every(a=>a.coil?.length===4&&a.dots.length===2&&stock(a.s)),'genuine short animated phase transition with actual strokes');
 const left=trace.trace.filter(x=>x.s.t<=.25).at(-1),right=trace.trace.find(x=>x.s.t>.25);
 assert.ok(left&&right&&left.s.sourceEmfV>=-1e-10&&right.s.sourceEmfV<0&&right.s.uInstV>0&&right.s.t-left.s.t<=.025);
 assert.ok(trace.trace.at(-1).s.t-trace.trace[0].s.t<.20,'only the novel short cusp, never duplicate older full cycles');
 report.witness.cusp={left,right};
 const nearInk=trace.trace.filter(v=>v.phaseInk&&v.phaseInk.s.includes('最大')&&Math.abs(v.s.fluxWb)<.099999&&Math.abs(v.s.fluxWb)>.098);
 if(nearInk.length)report.holds.push({kind:'actual near rather than exact neutral reads “|Φ| 最大”',singleTruth:nearInk[0]});
 const neg=await read(p),held=await synchronize(p),formula=await notes(p,'[data-testid=formula-card]');
 assert.ok(held.data.sourceEmfV< -8&&held.data.uInstV>8&&held.data.currentA>0);
 report.witness.negative={frame:neg,facts:renderFacts(neg),read:held,formula,original:await photo(p,'02-negative-source-positive-load-held')};
 assert.ok(formula.some(q=>q.includes('e='+held.data.sourceEmfV.toFixed(2)))&&formula.some(q=>q.includes('u='+held.data.uInstV.toFixed(2)))&&formula.some(q=>q.includes(held.data.uRmsV.toFixed(2))),'actual negative e and positive u / fixed RMS appear together');
 captionEvidence(report.witness.negative.original,formula);
 const voltage=report.witness.negative.facts.labels.find(q=>q.s.includes('u / V')&&q.s.includes('±'));
 if(voltage)report.holds.push({kind:'actual full-wave nonnegative load graph headline reads ±',label:voltage,file:report.witness.negative.original});
 await settle(p);assert.deepEqual(await state(p),held.data);
}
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
  report.plot[mode]={a,b,units,clocks,n,title,capt,actualPlot:frame.plot};
  assert.deepEqual(frame.state,before);assert.ok(title.every((v,j)=>v.includes('('+units[j]+')')));
  assert.equal(await dock.getAttribute('data-scope-units'),mode);assert.ok(n>=14);
  assert.ok(frame.plot?.strokes.some(s=>s.p.length>=8),'actual uPlot painted its series, not only control labels');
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
 if(after.barCollisions.length)report.holds.push({kind:'actual full-wave coil reference overlaps shared host',file,contacts:after.barCollisions});
 await menu.click();await ref.selectOption('ground');if(await tools.isVisible())await menu.click();await settle(p);
 const end=await read(p);assert.deepEqual(end.state,g.state);assert.deepEqual(end.view,g.view);
 report.reference.returnExact=true;
}
async function print(p){
 const held=stock(await state(p));assert.ok(held.sourceEmfV< -8&&held.uInstV>8);
 await by(p,'btn-export-studio').click();const preview=by(p,'svg-preview-box');await preview.locator('svg').waitFor({state:'visible'});
 const response=p.waitForEvent('download');await by(p,'btn-download-svg').click();const dl=await response;assert.equal(await dl.failure(),null);
 const name='full-wave-held-negative-native.svg';await dl.saveAs(path.join(out,name));const b=fs.readFileSync(path.join(out,name));
 const raw=await preview.evaluate((host,s)=>{
  const svg=new DOMParser().parseFromString(s,'image/svg+xml').documentElement,live=host.querySelector('svg');
  const direct=(el,tag)=>[...el.children].filter(n=>n.localName===tag);
  const attrs=n=>Object.fromEntries([...n.attributes].map(a=>[a.name,a.value]));
  const pull=(x,k)=>direct(x,k).map(n=>attrs(n));
  const text=direct(svg,'text').map(n=>({...attrs(n),text:n.textContent}));
  const liveText=direct(live,'text').map(n=>{const b=n.getBBox();return {...attrs(n),text:n.textContent,bbox:[b.x,b.y,b.x+b.width,b.y+b.height]};});
  return {valid:svg.localName==='svg'&&!svg.querySelector('parsererror,image,script,foreignObject'),size:svg.getAttribute('viewBox'),
   text,liveText,polylines:pull(svg,'polyline'),lines:pull(svg,'line'),livePolylines:pull(live,'polyline')};
 },b.toString('utf8'));
 const file=await photo(p,'05-native-full-wave-svg-positive-load-negative-e',preview);
 report.svg={held,file,name,bytes:b.length,sha256:hash(b),raw};
 assert.ok(raw.valid);assert.deepEqual(raw.polylines,raw.livePolylines);assert.equal(raw.polylines.length,5);
 assert.ok(raw.text.some(s=>s.text.includes('源 e = '+held.sourceEmfV.toFixed(2)+' V')));
 const p0=s=>s.points.trim().split(/\s+/).map(a=>a.split(',').map(Number)),paths=raw.polylines.map(p0),baseline=Number(raw.lines[0].y1);
 assert.deepEqual(paths.map(x=>x.length),[81,81,81,81,5]);
 const [u0,w0,u1,w1]=paths;
 assert.ok([...u0,...u1].every(q=>q[1]<=baseline+.001));
 near(u0.at(-1)[1],baseline,.002,'printed first cusp');near(u1[0][1],baseline,.002,'printed second cusp');
 near(u0.at(-1)[0],u1[0][0],.002,'native printed two lobes adjoin');
 near(Math.min(...u0.map(s=>s[1])),Math.min(...u1.map(s=>s[1])),.002,'same printed load peaks');
 const literal=raw.liveText.find(l=>l.text.includes('\\rm')||l.text.includes('\\mathrm'));
 if(literal)report.holds.push({kind:'real printed RMS caption has visible raw TeX markup',literal,file});
 await by(p,'btn-close-export-studio').click();await settle(p);assert.deepEqual(await state(p),held);report.svg.returnExact=true;
}
async function presentation(p,tag,projector){
 const init=await open(p);
 if(projector){
  const tools=by(p,'btn-tools-menu');await tools.click();await by(p,'btn-theme').click();
  await p.waitForFunction(()=>document.documentElement.dataset.theme==='projector');
  if(await by(p,'tools-menu').isVisible())await tools.click();
 }
 await settle(p);
 const group=(report.sizes??={})[tag]={};
 const get=async(mode)=>{
  const raw=await read(p),file=await photo(p,tag+'-'+mode),facts=renderFacts(raw);
  const formula=await notes(p,mode==='workbench'?'[data-testid=formula-card]':'[data-testid=fullscreen-formula]');
  const r=group[mode]={raw,file,facts,formula};
  if(facts.barCollisions.length)report.holds.push({kind:'E07 full-wave '+mode+' native chrome intersects actual ink',file,areas:facts.barCollisions});
  if(projector){const nums=facts.labels.map(x=>[x.s,Number(x.font.match(/([0-9.]+)px/)?.[1])]);if(nums.some(x=>x[1]<18))report.holds.push({kind:'true 4K E07 full-wave teaching labels stay fixed-small',file,fonts:nums});}
  return r;
 };
 await get('workbench');
 await by(p,'btn-fullscreen-speech').click();await settle(p);await get('ordinary-direct');
 assert.equal(await by(p,'btn-view-3d-fullscreen').count(),0);
 if(!projector){
  await by(p,'btn-toggle-story').click();const hud=by(p,'story-hud');await hud.waitFor({state:'visible'});
  await hud.getByRole('button',{name:/第 5 镜/}).click();
  await p.waitForFunction(()=>document.querySelector('[data-testid=story-progress]')?.textContent==='5/6');await settle(p);
  await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]').dataset.generatorRendered??'null')?.waveform==='full-wave');
  const s=await get('generated-5');s.caption=await by(p,'story-caption').innerText();s.progress=await by(p,'story-progress').innerText();
  assert.match(s.caption,/全波整流/);assert.deepEqual(s.raw.state,init);
 }
 await by(p,'btn-exit-fullscreen-speech').click();await by(p,'topbar').waitFor();await settle(p);assert.deepEqual(await state(p),init);
 group.returnExact=true;
}
async function offline(p){
 const init=await open(p,true),content=fs.readFileSync(path.join(out,model+'.html')),tile=p.locator('[data-formula-id=ac-rms-eq]');
 const selected=p.locator('[data-preset-id="'+preset+'"]');
 await tile.scrollIntoViewIfNeeded();await settle(p);
 report.file={scheme:'file:',bytes:content.length,sha256:hash(content),init,selected:await selected.evaluate(el=>el.style.borderColor),
  formula:await notes(p,'[data-formula-id]'),photo:await photo(p,'file-actual-full-wave-start')};
 assert.equal(report.file.selected,'var(--pf-accent)');
 const k=p.getByRole('button',{name:'单步',exact:true});
 for(let i=0;i<20;i++)await k.click();await tile.scrollIntoViewIfNeeded();await settle(p);
 const after=await synchronize(p,true),formula=await notes(p,'[data-formula-id]');
 report.file.after={after,formula,canvas:await read(p,true),photo:await photo(p,'file-real-negative-source-and-positive-load')};
 near(after.data.t,20/60,1e-8,'actual offline 20 trusted Steps');assert.ok(after.data.sourceEmfV< -8&&after.data.uInstV>8);
 assert.ok(formula.some(s=>s.includes('e='+after.data.sourceEmfV.toFixed(2)))&&formula.some(s=>s.includes('u='+after.data.uInstV.toFixed(2))));
 await p.getByRole('button',{name:'复位',exact:true}).click();await settle(p);assert.deepEqual(await state(p,true),init);
 report.file.returnsExact=true;
}
try{
 assert.match(product??'',/^[0-9a-f]{40}$/);
 if(scope==='web'){
  const d=JSON.parse(fs.readFileSync(path.join(dist,'t02-build-provenance.json'),'utf8'));report.build=d;
  assert.equal(d.source,product);assert.equal(d.harness,source);assert.equal(d.run,process.env.GITHUB_RUN_ID);
  assert.equal(d.distSha256,hash(JSON.stringify(inventory(dist))));assert.equal(d.indexSha256,hash(fs.readFileSync(path.join(dist,'index.html'))));
  ({origin,server}=await startDistServer());
 }
 browser=await chromium.launch({headless:true});report.browser=browser.version();
 if(scope==='file'){
  const {p,c}=await context({width:1280,height:720},true);
  try{await phase('actually-disconnected-full-wave-file',p,()=>offline(p));}finally{await c.close();}
 }else{
  const {p,c}=await context({width:1280,height:720},false,true),v=p.video();
  try{
   await phase('actual-shared-clock-short-cusp-and-signed-flip',p,()=>cuspAndSync(p));
   if((await state(p))?.sourceEmfV< -8){
    await phase('actual-VV-and-VA-charts',p,()=>scopes(p));
    await phase('actual-full-wave-printed-worksheet',p,()=>print(p));
    await phase('actual-full-wave-coil-reference',p,()=>reference(p));
   }
  }finally{
   await c.close();await phase('native-short-cusp-video-container',null,async()=>{
    const name='stock-full-wave-real-short-cusp.webm',dest=path.join(out,name);await v.saveAs(dest);fs.rmSync(path.join(out,'staging-video'),{recursive:true,force:true});const b=fs.readFileSync(dest);
    const w=JSON.parse(execFileSync('ffprobe',['-v','error','-count_frames','-show_entries','stream=codec_name,width,height,nb_read_frames:format=duration','-of','json',dest],{encoding:'utf8'}));
    report.video={name,bytes:b.length,sha256:hash(b),duration:Number(w.format.duration),...w.streams[0],meaning:'Real browser recording of short crossing plus ancillary controls; no duplicated two-cycle run.'};
   });
  }
  for(const [width,height,tag,proj] of [[1024,576,'compact',false],[3840,2160,'4K',true]]){
   const {p,c}=await context({width,height});try{await phase(tag+'-actual-full-wave-view',p,()=>presentation(p,tag,proj));}finally{await c.close();}
  }
 }
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.requests,[]);
}catch(e){err??=e;report.red.push({name:'outer',error:String(e.stack??e)});}
finally{
 if(browser)await browser.close().catch(()=>{});if(server)await new Promise(r=>server.close(r));
 report.status=err?'RED_PRESERVE_ACTUAL_PARTIAL':report.holds.length?'HOLD_NATIVE_READBACK_REQUIRED':'SCOPED_ASSERTED_NOT_STRICT';
 fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
 if(err){console.error(err);process.exitCode=1;}
}
