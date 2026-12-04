import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {startDistServer} from './visual-audit.mjs';

const model='em-ac-generator-rms',preset='sine-ac-neutral-plane',dist='apps/web/dist',out='artifacts/e07-sine-neutral';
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
 if(f){await p.goto(pathToFileURL(path.resolve(out,model+'.html')).href);assert.match(p.url(),/^file:/);}
 else{
  await p.goto(origin+'/PhysForge/?model='+model);
  await p.waitForFunction(id=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===id,model);
  await by(p,'preset-select').selectOption(preset);
 }
 await p.waitForFunction(id=>{
  const s=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.generatorRendered??'null');
  return s?.t===0&&s.waveform==='sine'&&s.freqHz===2;
 },f?'sf-canvas':'simulation-canvas');
 if(!f){const b=by(p,'btn-expand-oscilloscope');if(await b.isVisible())await b.click();}
 await settle(p);
 return stock(await state(p,f));
}
const T=.5,V=4*Math.PI,W=V**2/(2*10),P=.1;
function stock(s){
 assert.equal(s.waveform,'sine');assert.equal(s.freqHz,2);assert.equal(s.loadR,10);
 const a=2*Math.PI*s.t/T,e=V*Math.sin(a),f=P*Math.cos(a);
 near(s.sourceEmfV,e,1e-8,'actual signed electromotive force');near(s.fluxWb,f,1e-8,'actual signed single-turn flux');
 near(s.fluxLinkageWbTurn,10*f,1e-8,'linkage, not single-turn flux');near(s.uInstV,e,1e-8,'ideal sine load voltage');
 near(s.uRmsV,V/Math.SQRT2,1e-8,'RMS independent convention');near(s.pAvgW,W,1e-8,'mean power');
 return s;
}
const bbox=p=>[Math.min(...p.map(q=>q.x)),Math.min(...p.map(q=>q.y)),Math.max(...p.map(q=>q.x)),Math.max(...p.map(q=>q.y))];
const overlap=(a,b)=>Math.max(0,Math.min(a[2],b[2])-Math.max(a[0],b[0]))*Math.max(0,Math.min(a[3],b[3])-Math.max(a[1],b[1]));
function marks(d){
 const c=d.lines.find(v=>v.p.length===4&&v.width===5&&['#f59e0b','#92400e'].includes(v.color));
 const u=d.lines.find(v=>v.p.length===81&&['#38bdf8','#0369a1'].includes(v.color));
 const w=d.lines.find(v=>v.p.length===81&&['#f472b6','#be123c'].includes(v.color));
 const a=d.lines.find(v=>v.p.length===2&&Math.abs(v.width-1.8)<1e-6&&['#fbbf24','#92400e'].includes(v.color)&&v.dash[0]===5&&v.dash[1]===4);
 const marker=d.lines.find(v=>v.p.length===2&&v.dash[0]===3&&v.dash[1]===4);
 return {c,u,w,a,marker};
}
function renderFacts(d){
 const m=marks(d);
 assert.ok(m.c&&m.u&&m.w&&m.a&&m.marker,'actual coil + two curves + average + phase cursor must be real strokes: '+JSON.stringify(Object.fromEntries(Object.entries(m).map(([k,v])=>[k,v?.p?.length??null]))));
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
 const base=m.w.p[0].y, avgNative=base-m.a.p[0].y,spanX=m.w.p.at(-1).x-m.w.p[0].x;
 const actualArea=m.w.p.slice(1).reduce((acc,cur,i)=>acc+(2*base-cur.y-m.w.p[i].y)*(cur.x-m.w.p[i].x)/2,0);
 near(actualArea/(avgNative*spanX),1,1e-6,'actually drawn heat-area equality');
 near(m.a.p[0].y,sy-(-.78+.47*v.pAvgW/(v.uPeakV**2/v.loadR))*ppm,.6,'actual average-power height and true W scale');
 const body={coil,voltage:bbox(m.u.p),heat:bbox(m.w.p)};
 const labels=d.labels.filter(l=>/中性面|^θ=|^B |源 e|负载|Urms=|Pavg=|^t\/T/.test(l.s));
 const byPage=b=>[b[0]+d.canvas.x,b[1]+d.canvas.y,b[2]+d.canvas.x,b[3]+d.canvas.y];
 const barCollisions=[...Object.entries(body),...labels.map(l=>[l.s,l.box])].flatMap(([k,b])=>d.chrome.filter(x=>overlap(byPage(b),x.box)>4).map(x=>({k,via:x.id,area:overlap(byPage(b),x.box)})));
 return {ppm,body,labels,barCollisions,ph,dots:d.dots,curveCounts:[m.u.p.length,m.w.p.length],nativeAreaPixels2:actualArea,averageAreaPixels2:avgNative*spanX,actualCamera:d.view};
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

async function live(p){
 const s=await open(p);report.live={initial:s,cuts:[]};
 const d=await read(p);report.live.first=await photo(p,'01-exact-neutral-first');
 // Save native facts independently from the animation so a diagnostic cannot stop a real recording.
 await phase('exact-neutral-canvas',null,async()=>{report.live.firstPaint=renderFacts(d);assert.ok(d.labels.some(l=>l.s.includes('中性面')));});
 const toggle=by(p,'btn-toggle-formula-values');if(await toggle.getAttribute('aria-pressed')!=='true')await toggle.click();
 report.live.initialFormulas=await notes(p,'[data-testid=formula-card]');
 const speed=p.getByLabel('播放倍速');await speed.selectOption('0.5');assert.equal(await speed.inputValue(),'0.5');
 await p.evaluate(()=>{
  const c=document.querySelector('[data-testid=simulation-canvas]'),o={trace:[],clicks:[],previous:0};window.__e07Run=o;
  o.watch=new MutationObserver(()=>{
   const v=JSON.parse(c.dataset.generatorRendered??'null');
   if(v?.t>o.previous){
    o.previous=v.t;const f=window.__e07Native.read('simulation-canvas'),
     coil=f.lines.find(s=>s.p.length===4&&s.width===5&&['#f59e0b','#92400e'].includes(s.color));
    o.trace.push({state:v,wallMs:performance.now(),coil:coil?.p??null,dots:f.dots,phaseInk:f.labels.find(x=>/中性面|^θ=/.test(x.s))?.s??null});
   }
  });
  o.watch.observe(c,{attributes:true,attributeFilter:['data-generator-rendered']});
  document.addEventListener('click',e=>{if(e.target?.closest('[data-testid=topbar] [data-testid=btn-play-pause]'))o.clicks.push({isTrusted:e.isTrusted,wallMs:performance.now()});},true);
 });
 await play(p).click();
 for(const [threshold,key] of [[.104,'02-positive-voltage-running'],[.237,'03-incoming-negative-flux-neutral'],[.355,'04-negative-voltage-running']]){
  await wait(p,threshold);const a=await read(p);
  report.live.cuts.push({key,state:a.state,photo:await photo(p,key),canvas:a.canvas,view:a.view,marks:marks(a)});
 }
 await wait(p,1.052);await play(p).click();await settle(p);
 const held=await synchronize(p),a=await read(p);
 const w=await p.evaluate(()=>{const o=window.__e07Run;o.watch.disconnect();return {trace:o.trace,clicks:o.clicks};});
 report.live.held=held;report.live.heldFrame=await photo(p,'05-actual-held-live-formulas');report.live.heldFormulas=await notes(p,'[data-testid=formula-card]');
 report.live.trace={n:w.trace.length,from:w.trace[0]?.state.t,to:w.trace.at(-1)?.state.t,maxPhysicsGap:Math.max(...w.trace.slice(1).map((v,i)=>v.state.t-w.trace[i].state.t)),clicks:w.clicks,
  measuredWallPlaybackS:(w.clicks[1]?.wallMs-w.clicks[0]?.wallMs)/1000};
 fs.writeFileSync(path.join(out,'actual-canvas-phase-sequence.json'),JSON.stringify(w.trace));
 assert.ok(w.clicks.length===2&&w.clicks.every(x=>x.isTrusted));assert.ok(w.trace.length>=58&&w.trace.at(-1).state.t>=1.052&&report.live.trace.maxPhysicsGap<.14);
 assert.ok(w.trace.every(f=>f.coil?.length===4&&f.dots.length===2),'rotating coil and both phase dots actually persist');
 const refs=[.125,.25,.375,.50,.625,.75,.875,1].map(t=>{
  const nearest=w.trace.reduce((best,v)=>Math.abs(v.state.t-t)<Math.abs(best.state.t-t)?v:best);
  return {t,actual:stock(nearest.state),phaseInk:nearest.phaseInk,bounds:bbox(nearest.coil),dots:nearest.dots};
 });
 report.live.representative=refs;report.live.heldPaint=renderFacts(a);
 assert.ok(refs.filter(v=>v.t%.25===0).every(v=>Math.abs(v.actual.fluxWb)>.098&&Math.abs(v.actual.sourceEmfV)<2),'near neutral: flux extreme and small emf; actual values kept');
 for(let k=0;k<refs.length;k+=2)assert.ok(Math.abs(refs[k].actual.sourceEmfV)>.985*V&&Math.abs(refs[k].actual.fluxWb)<.018,'quarter-phase high emf and near-zero flux');
 await p.waitForTimeout(200);assert.deepEqual(await state(p),held.data);
}
async function scopes(p){
 const A=by(p,'scope-channel-a'),B=by(p,'scope-channel-b'),dock=by(p,'floating-scope-dock'),u=by(p,'uplot-container');
 const before=(await synchronize(p)).data;report.plot={};
 const pick=async(loc,key)=>{
  for(let i=0;i<9&&(await loc.getAttribute('data-channel-key'))!==key;i++)await loc.click();
  assert.equal(await loc.getAttribute('data-channel-key'),key);
 };
 for(const [mode,a,b,units] of [['shared','uInstV','uRmsV',['V','V']],['separate','sourceEmfV','fluxWb',['V','Wb']]]){
  await pick(A,a);await pick(B,b);
  await p.waitForFunction(({a,b,mode})=>{
    const q=document.querySelector('[data-testid=uplot-container]');return q?.dataset.plotChannelA===a&&q?.dataset.plotChannelB===b&&document.querySelector('[data-testid=floating-scope-dock]')?.dataset.scopeUnits===mode;
  },{a,b,mode},{timeout:8000});await settle(p);
  const times=(await synchronize(p)).times,frame=await read(p),capt=await photo(p,'06-'+mode+'-native-scope');
  const n=Number(await u.getAttribute('data-sample-count')),title=[await A.getAttribute('title'),await B.getAttribute('title')];
  report.plot[mode]={a,b,units,times,n,title,capt,actualPlot:frame.plot};
  assert.deepEqual(frame.state,before);assert.ok(title.every((v,j)=>v.includes('('+units[j]+')')));
  assert.equal(await dock.getAttribute('data-scope-units'),mode);assert.ok(n>=50);
 }
 await pick(A,'uInstV');await pick(B,'uRmsV');
}
async function layerToggle(p,name,label){
 const panel=by(p,'right-control-panel'),details=panel.locator('details').first();
 if(await details.getAttribute('open')===null)await details.locator('summary').click();
 const toggle=panel.getByLabel(label,{exact:true});await toggle.scrollIntoViewIfNeeded();
 const b=await read(p),a=marks(b);const file=await photo(p,'07-'+name+'-before');
 const buffer=async k=>p.evaluate(async k=>{
  const c=document.querySelector('[data-testid=simulation-canvas]');
  const data=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
  if(k==='before')window.__e07LayerBase=data;
  const prev=window.__e07LayerBase;
  let changed=0;
  for(let i=0;i<data.length;i+=4)if(data[i]!==prev[i]||data[i+1]!==prev[i+1]||data[i+2]!==prev[i+2]||data[i+3]!==prev[i+3])changed++;
  const sha=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data))).map(b=>b.toString(16).padStart(2,'0')).join('');
  return {w:c.width,h:c.height,changed,sha};
 },k);
 const oldPixels=await buffer('before');let off,offPixels,offF;
 await toggle.uncheck();
 try{await settle(p);off=await read(p);offPixels=await buffer('off');offF=await photo(p,'07-'+name+'-off');}
 finally{await toggle.check();}
 await settle(p);
 const current=await read(p),n=marks(current),negative=marks(off),restoredPixels=await buffer('on');
 (report.layers??={})[name]={files:[file,offF,await photo(p,'07-'+name+'-restored')],raw:[oldPixels,offPixels,restoredPixels],
   sourceStates:[b.state,off.state,current.state],markers:[Object.fromEntries(Object.entries(negative).map(([k,v])=>[k,v?.p.length??null]))]};
 assert.deepEqual(b.state,off.state);assert.deepEqual(current.state,b.state);assert.deepEqual(a,n);
 assert.ok(offPixels.changed>500);assert.equal(restoredPixels.changed,0);
 if(name==='coil'){assert.equal(negative.c,undefined);assert.deepEqual(negative.u,a.u);assert.deepEqual(negative.w,a.w);}
 else {assert.equal(negative.u,undefined);assert.equal(negative.w,undefined);assert.deepEqual(negative.c,a.c);}
 if(await details.getAttribute('open')!==null)await details.locator('summary').click();
}
async function worksheet(p){
 const before=await state(p);await by(p,'btn-export-studio').click();
 const preview=by(p,'svg-preview-box');await preview.locator('svg').waitFor({state:'visible'});
 const pending=p.waitForEvent('download');await by(p,'btn-download-svg').click();const dl=await pending;assert.equal(await dl.failure(),null);
 const file='sine-real-coil-voltage-power.svg';await dl.saveAs(path.join(out,file));const b=fs.readFileSync(path.join(out,file));
 const document=await preview.evaluate((wrapper,raw)=>{
  const e=new DOMParser().parseFromString(raw,'image/svg+xml').documentElement;
  return {valid:e.localName==='svg'&&!e.querySelector('parsererror,image,script,foreignObject'),viewBox:e.getAttribute('viewBox'),
    text:[...e.querySelectorAll('text')].map(t=>t.textContent),
    paths:[...e.querySelectorAll('polyline')].map(q=>q.getAttribute('points')?.trim().split(/\s+/).length),
    previewPaths:wrapper.querySelectorAll('svg polyline').length};
 },b.toString('utf8'));
 report.svg={file,pose:before,sha256:hash(b),bytes:b.length,geometry:document,preview:await photo(p,'08-native-svg-preview',preview)};
 assert.ok(document.valid&&document.paths.filter(n=>n===81).length===2&&document.paths.includes(5)&&document.previewPaths===document.paths.length);
 assert.ok(document.text.some(s=>s.includes(before.sourceEmfV.toFixed(2)+' V')));
 await by(p,'btn-close-export-studio').click();await settle(p);assert.deepEqual(await state(p),before);
}
async function manualReference(p){
 const menu=by(p,'btn-tools-menu'),tools=by(p,'tools-menu');
 await menu.click();
 const noWebGL=await by(p,'btn-view-3d').count()===0;
 const ref=by(p,'select-reference-frame'),opts=await ref.locator('option').evaluateAll(a=>a.map(n=>[n.value,n.textContent]));
 const g=await read(p),pg=renderFacts(g);
 await ref.selectOption('coil-frame');assert.equal(await ref.inputValue(),'coil-frame');
 if(await tools.isVisible())await menu.click();
 await settle(p);const c=await read(p),pc=renderFacts(c);
 report.reference={noWebGL,opts,ground:g.view,translated:c.view,physicalOrigin:{x:-1.45,y:0},movedBy:c.view.offsetX-g.view.offsetX,shiftPhaseDot:pc.dots[0].x-pg.dots[0].x,
  translatedFacts:pc,framePhoto:await photo(p,'09-coil-origin-translation-not-webgl')};
 assert.ok(noWebGL);assert.deepEqual(c.state,g.state);
 near(c.view.offsetX-g.view.offsetX,1.45*pg.ppm,.65,'real origin translation, not rotating camera');
 near(pc.dots[0].x-pg.dots[0].x,1.45*pg.ppm,.65,'phase chart same coordinate translation');
 if(pc.barCollisions.length)report.holds.push({item:'coil reference visual obstruction',collisions:pc.barCollisions,file:report.reference.framePhoto});
 await menu.click();await ref.selectOption('ground');assert.equal(await ref.inputValue(),'ground');if(await tools.isVisible())await menu.click();await settle(p);
 const back=await read(p);assert.deepEqual(back.state,g.state);assert.deepEqual(back.view,g.view);report.reference.backExact=true;
 const box=await cv(p).boundingBox();await p.mouse.move(box.x+320,box.y+265);await p.mouse.wheel(0,96);
 await p.waitForFunction(v=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]').dataset.generatorView).scale!==v,g.view.scale);
 const z=await read(p);assert.deepEqual(z.state,g.state);report.reference.wheel={zoomed:z.view,badge:await by(p,'viewport-zoom-badge').textContent()};
 await by(p,'btn-reset-view').click();await settle(p);const reset=await read(p);
 assert.deepEqual(reset.view,g.view);assert.deepEqual(reset.state,g.state);report.reference.wheel.returnExact=true;
}

async function transportStory(p){
 const byTop=id=>p.locator('[data-testid=topbar] [data-testid="'+id+'"]');
 const presetPick=by(p,'preset-select');
 await presetPick.selectOption(preset);await byTop('btn-reset').click();
 await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]').dataset.generatorRendered).t===0);
 const init=stock(await state(p));const r=by(p,'param-slider-loadR');assert.equal(await r.inputValue(),'10');await r.press('ArrowRight');
 await p.waitForFunction(()=>{const s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]').dataset.generatorRendered);return s.t===0&&s.loadR===12;});
 const changed=await state(p);assert.equal(changed.freqHz,2);near(changed.uRmsV,init.uRmsV,1e-9,'RMS voltage unaffected by pure R');near(changed.pAvgW,init.pAvgW*10/12,1e-9,'average Joule power scales as 1/R');
 await presetPick.selectOption(preset);
 await p.waitForFunction(()=>{const s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]').dataset.generatorRendered);return s.t===0&&s.loadR===10;});
 const step=byTop('btn-step');let one;
 for(let j=1;j<=15;j++){await step.click();await wait(p,j/60-1e-9);if(j===1){await settle(p);one=await synchronize(p);}}
 await settle(p);const exact=await synchronize(p),d=await read(p);
 report.transport={changed,one,antipodal:{...exact,photo:await photo(p,'10-second-exact-neutral-half-turn'),ink:d.labels,canvas:d.canvas}};
 near(one.data.t,1/60,1e-9,'physical Step 1/60 despite visual .5x speed');near(exact.data.t,.25,1e-9,'second exact physical neutral pose');
 near(exact.data.sourceEmfV,0,1e-8,'second neutral emf zero');near(exact.data.fluxWb,-.1,1e-9,'opposite extremal flux');assert.ok(d.labels.some(v=>v.s.includes('中性面')));
 await byTop('btn-reset').click();await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]').dataset.generatorRendered).t===0);await settle(p);
 assert.deepEqual(await state(p),init);report.transport.resetExact=true;
 await by(p,'btn-fullscreen-speech').click();await settle(p);
 const regular=await read(p),rf=await photo(p,'11-ordinary-speech-neutral');
 report.presentation={ordinary:{file:rf,geometric:regular,formulas:await notes(p,'[data-testid=fullscreen-formula]')}};
 report.presentation.ordinary.fig=renderFacts(regular);
 assert.equal(await by(p,'btn-view-3d-fullscreen').count(),0);
 await by(p,'btn-toggle-story').click();await by(p,'story-caption').waitFor({state:'visible'});await settle(p);
 const s=await read(p),sf=await photo(p,'12-generated-stock-neutral'),caption=await by(p,'story-caption').innerText(),
  hud=await by(p,'story-hud').innerText(),formula=await notes(p,'[data-testid=fullscreen-formula]');
 report.presentation.generated={caption,hud,file:sf,geometric:s,formula};
 report.presentation.generated.fig=renderFacts(s);
 assert.match(caption,/标准正弦/);assert.deepEqual(s.state,init);
 if(report.presentation.generated.fig.barCollisions.length)report.holds.push({item:'actual generated Story stock collision',fig:report.presentation.generated.fig,file:sf});
 await by(p,'btn-exit-fullscreen-speech').click();await by(p,'topbar').waitFor({state:'visible'});await settle(p);assert.deepEqual(await state(p),init);
 report.presentation.returnExact=await presetPick.inputValue()===preset;assert.ok(report.presentation.returnExact);
}
async function staticPair(p,paper){
 await open(p);
 if(paper){const menu=by(p,'btn-tools-menu');await menu.click();await by(p,'btn-theme').click();
  await p.waitForFunction(()=>document.documentElement.dataset.theme==='projector');if(await by(p,'tools-menu').isVisible())await menu.click();await settle(p);}
 const d=await read(p),name=paper?'4K-projector':'1024-compact',prefix=paper?'15':'13';
 const target=(report.sizes??={})[name]={workbench:{file:await photo(p,prefix+'-'+name+'-workbench'),native:d}};
 target.workbench.fig=renderFacts(d);
 await by(p,'btn-fullscreen-speech').click();await settle(p);
 const f=await read(p);target.fullscreen={file:await photo(p,(paper?'16':'14')+'-'+name+'-direct'),native:f,formulas:await notes(p,'[data-testid=fullscreen-formula]')};
 target.fullscreen.fig=renderFacts(f);
 for(const x of [target.workbench,target.fullscreen]){
  if(x.fig.barCollisions.length)report.holds.push({item:'actual stock figure/control overlap',file:x.file,geometry:x.fig.barCollisions});
  if(paper){const values=x.fig.labels.map(l=>[l.s,Number(l.font.match(/([0-9.]+)px/)?.[1])]);
   if(values.some(v=>v[1]<20))report.holds.push({item:'4K stock semantic label native-size hold',file:x.file,values});
   assert.ok(values.every(v=>v[1]>=20),'actual 4K essential font size');}
 }
}
async function standalone(p){
 const s=await open(p,true),content=fs.readFileSync(path.join(out,model+'.html'));
 const tile=p.locator('[data-formula-id="ac-rms-eq"]');await tile.scrollIntoViewIfNeeded();await settle(p);
 const selected=p.locator('[data-preset-id="'+preset+'"]');
 report.file={scheme:'file:',bytes:content.length,sha256:hash(content),init:s,
  selectedInlineBorder:await selected.evaluate(e=>e.style.borderColor),
  initialFormula:await notes(p,'[data-formula-id]'),photo:await photo(p,'17-file-neutral-and-formula')};
 assert.equal(report.file.selectedInlineBorder,'var(--pf-accent)');
 await p.getByRole('button',{name:'单步',exact:true}).click();await wait(p,.014,true);await tile.scrollIntoViewIfNeeded();await settle(p);
 const after=await synchronize(p,true);near(after.data.t,1/60,1e-9,'file Step physical time');
 report.file.step={...after,formulas:await notes(p,'[data-formula-id]'),photo:await photo(p,'18-file-genuine-live-Step')};
 assert.ok(report.file.step.formulas.some(s=>s.includes('e='+after.data.sourceEmfV.toFixed(2))&&s.includes('E_m='+after.data.uPeakV.toFixed(2))));
 await p.getByRole('button',{name:'复位',exact:true}).click();
 await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=sf-canvas]').dataset.generatorRendered).t===0);await settle(p);
 assert.deepEqual(await state(p,true),s);report.file.resetExact=true;report.file.resetPhoto=await photo(p,'19-file-genuine-reset');
}

const needNeutralLaw=formula=>assert.ok(formula.some(l=>l.includes('\\theta=k\\pi:\\;|\\Phi|=BS,\\ e=0')),'actual formula states exact phase condition: '+JSON.stringify(formula));
const neutralText='中性面 · 线圈平面 ⟂ B · e=0',nearText='近中性面 · |Φ|≈BS · e≈0';
const ensureClosed=async p=>{if(await by(p,'tools-menu').isVisible())await by(p,'btn-tools-menu').click();};
const webReset=async p=>{
 await ensureClosed(p);
 await p.locator('[data-testid=topbar] [data-testid=btn-reset]').click();
 await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]').dataset.generatorRendered).t===0);
 await settle(p);return stock(await state(p));
};
async function authoredText(p){
 const init=await open(p);report.newBoth={};
 const shown=by(p,'btn-toggle-formula-values');if(await shown.getAttribute('aria-pressed')!=='true')await shown.click();
 const d=await read(p),native=await notes(p,'[data-testid=formula-card]');
 report.newBoth.exact={state:init,formulas:native,note:await by(p,'formula-card').innerText(),file:await photo(p,'20-new-online-exact-neutral'),fig:renderFacts(d)};
 assert.ok(d.labels.some(x=>x.s===neutralText));needNeutralLaw(native);
 // Optional observed near-clause position: brief real 0.1x take, not a repeated cycle.
 await p.getByLabel('播放倍速').selectOption('0.1');await play(p).click();await wait(p,.0040);
 await p.keyboard.press('Space');await settle(p);
 if(await play(p).getAttribute('aria-label')==='暂停'){await play(p).click();await settle(p);}
 const f=await read(p),a=stock(f.state),sin=Math.abs(Math.sin(a.referencePhase*2*Math.PI));
 report.newBoth.shortActual={state:a,sineAbs:sin,file:await photo(p,'21-new-online-near-or-first-nonneutral'),fig:renderFacts(f)};
 if(a.t>0&&sin<.08){
  assert.ok(Math.abs(a.sourceEmfV)>1e-5&&Math.abs(a.fluxWb)<.1);
  assert.ok(f.labels.some(x=>x.s===nearText),'native t and emitted approximate label are paired');
 }else report.holds.push({item:'near-clause native microstate not captured',observedTime:a.t,sin,exactBothProofUnaffected:true});
 await webReset(p);
}
async function parameterOnly(p){
 await by(p,'preset-select').selectOption(preset);const init=await webReset(p);
 const r=by(p,'param-slider-loadR');await r.scrollIntoViewIfNeeded();await r.focus();
 const actualBefore=await r.inputValue();
 await r.press('ArrowRight');await settle(p);
 const actualAfter=await r.inputValue(),s=await state(p);
 report.parameter={beforeInput:actualBefore,afterInput:actualAfter,data:s,file:await photo(p,'22-genuine-load-R-adjusted')};
 assert.equal(actualBefore,'10');assert.equal(actualAfter,'12');assert.equal(s.t,0);assert.equal(s.loadR,12);
 near(s.uRmsV,init.uRmsV,1e-9,'RMS voltage unaffected by pure load resistance');
 near(s.pAvgW,init.pAvgW*10/12,1e-9,'average power scales as inverse resistance');
 await by(p,'preset-select').selectOption(preset);
 await p.waitForFunction(()=>{const v=JSON.parse(document.querySelector('[data-testid=simulation-canvas]').dataset.generatorRendered);return v.loadR===10&&v.t===0;});
 assert.deepEqual(await state(p),init);report.parameter.stockReturn=true;
}
async function remainingStory(p){
 await by(p,'preset-select').selectOption(preset);const init=await webReset(p);
 const top=p.locator('[data-testid=topbar] [data-testid=btn-step]');
 let one;for(let j=1;j<=15;j++){await top.click();await wait(p,j/60-1e-9);if(j===1){await settle(p);one=await synchronize(p);}}
 await settle(p);const opposite=await synchronize(p),d=await read(p);
 report.transport={one,opposite,ink:d.labels,file:await photo(p,'23-new-antipodal-exact-neutral')};
 near(one.data.t,1/60,1e-10,'paused Step exactly physical 1/60 despite prior video speed');
 near(opposite.data.t,.25,1e-9,' antipodal neutral fixed Step fixture');
 near(opposite.data.sourceEmfV,0,1e-9,'real antipodal emf zero');near(opposite.data.fluxWb,-.1,1e-9,'antipodal signed flux');
 assert.ok(d.labels.some(l=>l.s===neutralText));
 assert.deepEqual(await webReset(p),init);report.transport.resetExact=true;
 await by(p,'btn-fullscreen-speech').click();await settle(p);
 const r=await read(p),native=await notes(p,'[data-testid=fullscreen-formula]');
 report.presentation={ordinary:{file:await photo(p,'24-ordinary-direct-neutral'),geometric:r,formulas:native}};
 report.presentation.ordinary.fig=renderFacts(r);needNeutralLaw(native);
 assert.equal(await by(p,'btn-view-3d-fullscreen').count(),0);
 await by(p,'btn-toggle-story').click();await by(p,'story-caption').waitFor({state:'visible'});await settle(p);
 const v=await read(p),f=await notes(p,'[data-testid=fullscreen-formula]');
 const o=report.presentation.generated={caption:await by(p,'story-caption').innerText(),hud:await by(p,'story-hud').innerText(),geometric:v,formulas:f,file:await photo(p,'25-generated-sine-first-neutral')};
 o.fig=renderFacts(v);assert.match(o.caption,/标准正弦/);assert.deepEqual(v.state,init);
 if(o.fig.barCollisions.length)report.holds.push({item:'actual generated Story collision',file:o.file,geom:o.fig.barCollisions});
 await by(p,'btn-exit-fullscreen-speech').click();await by(p,'topbar').waitFor({state:'visible'});await settle(p);
 assert.deepEqual(await state(p),init);report.presentation.returnExact=await by(p,'preset-select').inputValue()===preset;assert.ok(report.presentation.returnExact);
}
async function changedFile(p){
 const s=await open(p,true),content=fs.readFileSync(path.join(out,model+'.html')),tile=p.locator('[data-formula-id="ac-rms-eq"]');
 await tile.scrollIntoViewIfNeeded();await settle(p);
 const readf=()=>notes(p,'[data-formula-id]');
 report.file={scheme:'file:',bytes:content.length,sha256:hash(content),init:s,initialFormula:await readf(),label:await tile.innerText(),ink:(await read(p,true)).labels,
  photo:await photo(p,'26-new-disconnected-neutral-formula')};
 needNeutralLaw(report.file.initialFormula);
 assert.match(report.file.label,/从 B 到线圈法线的有向角/);assert.ok(report.file.ink.some(x=>x.s===neutralText));
 await p.getByRole('button',{name:'单步',exact:true}).click();await wait(p,.014,true);await tile.scrollIntoViewIfNeeded();await settle(p);
 const d=await synchronize(p,true);report.file.step={...d,formulas:await readf(),photo:await photo(p,'27-disconnected-after-real-step-new-formula')};
 near(d.data.t,1/60,1e-9,'file changed card at an actual Step, no repeated offline playback');
 needNeutralLaw(report.file.step.formulas);
 assert.ok(report.file.step.formulas.some(x=>x.includes('e='+d.data.sourceEmfV.toFixed(2))));
 // R1 already verified unchanged offline Reset and controls. This only reviews the changed product.
}

try{
 assert.match(product??'',/^[a-f0-9]{40}$/);
 if(scope==='web'){
  const d=JSON.parse(fs.readFileSync(path.join(dist,'t02-build-provenance.json'),'utf8'));report.build=d;
  assert.equal(d.source,product);assert.equal(d.harness,source);assert.equal(d.run,process.env.GITHUB_RUN_ID);
  assert.equal(d.distSha256,hash(JSON.stringify(inventory(dist))));assert.equal(d.indexSha256,hash(fs.readFileSync(path.join(dist,'index.html'))));
  ({origin,server}=await startDistServer());
 }
 browser=await chromium.launch({headless:true});report.browser=browser.version();
 if(scope==='file'){
  const {p,c}=await context({width:1280,height:720},true);
  try{await phase('true-file-new-neutral-wording-and-one-step',p,()=>changedFile(p));}finally{await c.close();}
 }else{
  const {p,c}=await context({width:1280,height:720});
  try{
   await phase('new-online-neutral-geometry-and-wording',p,()=>authoredText(p));
   await phase('one-real-load-slider-input',p,()=>parameterOnly(p));
   await phase('real-2D-reference-and-manual-zoom',p,async()=>{await by(p,'preset-select').selectOption(preset);await webReset(p);try{await manualReference(p);}finally{await ensureClosed(p);}});
   await phase('exact-antipodal-neutral-and-generated-story',p,()=>remainingStory(p));
  }finally{await c.close();}
  for(const [viewport,paper] of [[{width:1024,height:576},false],[{width:3840,height:2160},true]]){
   const {p,c}=await context(viewport);
   try{await phase(paper?'native-4K-projector':'native-compact',p,()=>staticPair(p,paper));}finally{await c.close();}
  }
 }
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.requests,[]);
}catch(e){err??=e;report.red.push({name:'outer',error:String(e.stack??e)});}
finally{
 if(browser)await browser.close().catch(()=>{});
 if(server)await new Promise(r=>server.close(r));
 report.status=err?'RED_PRESERVED_SEPARATE_SCOPED_RESULTS':report.holds.length?'HOLD_INDEPENDENT_ORIGINAL_INSPECTION':'SCOPED_ASSERTED_NOT_STRICT';
 fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
 if(err){console.error(err);process.exitCode=1;}
}
