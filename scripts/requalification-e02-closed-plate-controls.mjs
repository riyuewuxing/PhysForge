import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {chromium} from 'playwright';
import {startDistServer} from './visual-audit.mjs';

const model='em-capacitor-millikan',preset='closed-switch-const-u',dist='apps/web/dist',out='artifacts/e02-closed-controls';
const product=process.env.PHYSFORGE_PRODUCT_SHA,scope='reuse-exact-web-controls';
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),hash=b=>createHash('sha256').update(b).digest('hex');
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
 const p=path.join(d,e.name);return e.isDirectory()?walk(p):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,p),hash(fs.readFileSync(p))]];
});
const report={model,preset,product,source,scope,phases:{},red:[],holds:[],images:{},requests:[],errors:[]};
fs.mkdirSync(out,{recursive:true});
const id=(p,k)=>p.getByTestId(k),cv=(p,f=false)=>id(p,f?'sf-canvas':'simulation-canvas');
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const R=p=>JSON.parse(p);
const eps0=8.8541878128e-12,area=.04*.85,er=2.5,U=200;
const near=(a,b,e,why)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=e,why+': got '+a+' want '+b);
function physical(s){
 assert.equal(s.oilDropEnabled,false);assert.equal(s.switchMode,'closed-const-u');assert.equal(s.groundMode,'bottom');
 assert.equal(s.sourceVoltageU0,U);assert.equal(s.areaRatioS,.85);assert.equal(s.dielectricEr,er);assert.ok(!('dropHeightMm'in s));
 const d=s.distanceMm/1000,C=eps0*er*area/d,Q=C*U;
 for(const [k,v] of Object.entries({capacitancePF:C*1e12,chargeNC:Q*1e9,voltageV:U,
  fieldEy:-U/d,phiPV:100,phiTopV:U,phiBottomV:0,storedEnergyUJ:Q*U/2e-6,electrometerAngleDeg:32}))near(s[k],v,1e-7,k);
 return s;
}

const state=async(p,f=false)=>physical(R(await cv(p,f).getAttribute('data-capacitor-rendered')));
async function target(p,mm,f=false){
 await p.waitForFunction(({n,k})=>{
  const s=JSON.parse(document.querySelector('[data-testid="'+k+'"]')?.dataset.capacitorRendered??'null');
  return s?.distanceMm===n&&s.switchMode==='closed-const-u'&&s.oilDropEnabled===false;
 },{n:mm,k:f?'sf-canvas':'simulation-canvas'});
 return state(p,f);
}
let server,origin,browser,error;
async function phase(name,p,f){
 try{await f();report.phases[name]='SCOPED_ASSERTED_PENDING_VISUAL';}
 catch(e){error??=e;report.phases[name]='RED';report.red.push({phase:name,error:String(e.stack??e)});if(p&&!p.isClosed())await photo(p,'stopped-'+name).catch(()=>{});}
}
async function photo(p,key,node){
 const file=key+'.png',o={path:path.join(out,file),timeout:9000},b=node?await node.screenshot(o):await p.screenshot(o);
 report.images[file]={sha256:hash(b),bytes:b.length,viewport:p.viewportSize(),source:node?'native element original':'native viewport original'};
 return file;
}
function painter(){
 const p=CanvasRenderingContext2D.prototype,ds=new WeakMap(),tag='__e02Points';
 const main=c=>['simulation-canvas','sf-canvas'].includes(c.canvas?.dataset?.testid),plot=c=>Boolean(c.canvas?.closest('[data-testid=uplot-container],[data-testid=sf-uplot]'));
 const data=c=>{let v=ds.get(c.canvas);if(!v){v={lines:[],path:[],rounds:[],round:null,dielectric:[],labels:[],curves:[],ticks:[]};ds.set(c.canvas,v);}return v;};
 const css=(c,x,y)=>{const m=c.getTransform(),b=c.canvas.getBoundingClientRect();return {x:(m.a*x+m.c*y+m.e)*b.width/c.canvas.width,y:(m.b*x+m.d*y+m.f)*b.height/c.canvas.height};};
 for(const k of ['clearRect','fillRect']){
  const raw=p[k];p[k]=function(x,y,w,h){
   if((main(this)||plot(this))&&x===0&&y===0&&w>=this.canvas.width-1&&h>=this.canvas.height-1)
    Object.assign(data(this),{lines:[],path:[],rounds:[],round:null,dielectric:[],labels:[],curves:[],ticks:[]});
   return raw.apply(this,arguments);
  };
 }
 const begin=p.beginPath;p.beginPath=function(){if(main(this)){data(this).path=[];data(this).round=null;}return begin.apply(this,arguments);};
 for(const k of ['moveTo','lineTo']){const raw=p[k];p[k]=function(x,y){if(main(this))data(this).path.push(css(this,x,y));return raw.apply(this,arguments);};}
 const rr=p.roundRect;p.roundRect=function(x,y,w,h,r){if(main(this))data(this).round={a:css(this,x,y),b:css(this,x+w,y+h),r};return rr.apply(this,arguments);};
 const dashed=p.strokeRect;p.strokeRect=function(x,y,w,h){
  if(main(this)&&this.getLineDash().join(',')==='4,4')data(this).dielectric.push({a:css(this,x,y),b:css(this,x+w,y+h),dash:this.getLineDash()});
  return dashed.apply(this,arguments);
 };
 const txt=p.fillText;p.fillText=function(s,x,y){
  if(main(this)||plot(this)){
   const t=this.measureText(s),a=css(this,x-t.actualBoundingBoxLeft,y-t.actualBoundingBoxAscent),b=css(this,x+t.actualBoundingBoxRight,y+t.actualBoundingBoxDescent);
   (main(this)?data(this).labels:data(this).ticks).push({s:String(s),anchor:css(this,x,y),box:[a.x,a.y,b.x,b.y],font:this.font,color:this.fillStyle});
  }return txt.apply(this,arguments);
 };
 const P=window.Path2D;
 window.Path2D=class Track extends P{
  constructor(...args){super(...args);this[tag]=args[0]?.[tag]?.slice()??[];}
  moveTo(x,y){this[tag]?.push([x,y]);return super.moveTo(x,y);}
  lineTo(x,y){this[tag]?.push([x,y]);return super.lineTo(x,y);}
 };
 const st=p.stroke;p.stroke=function(q){
  if(main(this)){
   const v=data(this);
   if(v.round)v.rounds.push({...v.round,color:this.strokeStyle,width:this.lineWidth});
   if(v.path.length===2)v.lines.push({p:v.path.slice(),color:this.strokeStyle,width:this.lineWidth});
  }
  if(plot(this)&&q?.[tag]?.length>=4)data(this).curves.push({color:this.strokeStyle,p:q[tag].map(([x,y])=>css(this,x,y))});
  return st.apply(this,arguments);
 };
 window.__capTrial={frame(id){
  const c=document.querySelector('[data-testid="'+id+'"]'),r=c.getBoundingClientRect(),d=ds.get(c)??{},f=id==='sf-canvas';
  const chart=document.querySelector('[data-testid="'+(f?'sf-uplot':'uplot-container')+'"] canvas'),u=chart&&ds.get(chart);
  return {s:JSON.parse(c.dataset.capacitorRendered??'null'),v:JSON.parse(c.dataset.capacitorView??'null'),
   canvas:{x:r.x,y:r.y,w:r.width,h:r.height,back:[c.width,c.height]},rounds:d.rounds?.slice(-35)??[],dielectric:d.dielectric?.slice(-6)??[],lines:d.lines?.slice(-140)??[],labels:d.labels?.slice(-48)??[],
   plot:u?{ticks:u.ticks.slice(-60),curves:u.curves.slice(-16)}:null,
   chrome:['right-control-panel','floating-scope-dock','fullscreen-formula','fullscreen-title','fullscreen-controls','story-hud'].flatMap(id=>{
    const a=document.querySelector('[data-testid="'+id+'"]')?.getBoundingClientRect();return a&&a.width&&a.height?[{id,box:[a.left,a.top,a.right,a.bottom]}]:[];
   })};
 }};
}
const shot=(p,f=false)=>p.evaluate(f=>window.__capTrial.frame(f?'sf-canvas':'simulation-canvas'),f);
async function ctx(viewport,file=false,video=false){
 const c=await browser.newContext({viewport,deviceScaleFactor:1,locale:'zh-CN',acceptDownloads:true,offline:file,serviceWorkers:'block',
   ...(video?{recordVideo:{dir:path.join(out,'pending-video'),size:viewport}}:{})});
 await c.addInitScript(painter);const p=await c.newPage();p.setDefaultTimeout(10000);
 p.on('pageerror',e=>report.errors.push({file,message:e.message}));
 p.on('console',m=>{if(m.type()==='error')report.errors.push({file,message:m.text()});});
 p.on('request',r=>{if(/^https?/.test(r.url())&&(file||!r.url().startsWith(origin+'/')))report.requests.push(r.url());});
 return {p,c};
}
async function open(p,f=false){
 if(f)throw Error('file already independently verified; not rerun');
 else{
  await p.goto(origin+'/PhysForge/?model='+model);
  await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
  await id(p,'preset-select').selectOption(preset);
  const ex=id(p,'btn-expand-oscilloscope');if(await ex.isVisible())await ex.click();
 }
 const s=await target(p,16,f);await settle(p);return s;
}
const annotations=(p,sel)=>p.locator(sel).evaluateAll(xs=>xs.flatMap(x=>[...x.querySelectorAll('annotation')].map(e=>e.textContent)));
const areaOverlap=(a,b)=>Math.max(0,Math.min(a[2],b[2])-Math.max(a[0],b[0]))*Math.max(0,Math.min(a[3],b[3])-Math.max(a[1],b[1]));
const ppm=v=>.24*Math.min(v.width,v.height)*v.scale;
function capFacts(h){
 const {s,v,canvas:c}=h,scale=ppm(v),rose=['#fb7185','#be123c'],blue=['#38bdf8','#0369a1'];
 const plate=r=>(r.b.x-r.a.x)/scale>2.96&&(r.b.x-r.a.x)/scale<3.04;
 const top=h.rounds.find(r=>plate(r)&&rose.includes(r.color)),bottom=h.rounds.find(r=>plate(r)&&blue.includes(r.color));
 const fields=h.lines.filter(l=>['#4ade80','#166534'].includes(l.color)&&Math.abs(l.p[0].x-l.p[1].x)<.01);
 const needle=h.lines.find(l=>rose.includes(l.color)&&Math.abs(l.width-2.4)<1e-5);
 const chosen=h.labels.filter(l=>/上板|下板|Eᵧ=|正对|d=|静电计|电源 U|● P|^\d+ V$/.test(l.s));
 const out={top,bottom,fields,needle,chosen,scale,view:v,canvas:c,paint:s};
 assert.ok(top&&bottom&&needle&&fields.length>=2,'true plates, directed field and gauge pointer from Canvas '+JSON.stringify({top:!!top,bottom:!!bottom,needle:!!needle,fields:fields.length}));
 const gap=bottom.a.y-top.b.y;near(gap/scale,s.distanceMm*.07,.007,'independent painted gap in scaled physical coordinate');
 assert.ok(fields.every(o=>o.p[0].y<o.p[1].y),'all internal field arrows physically downward');
 const [from,to]=needle.p,a=90+180*Math.atan2(to.y-from.y,to.x-from.x)/Math.PI;near(a,s.electrometerAngleDeg,.06,'actual pointer shows schematic mapped voltage');
 const die=h.dielectric.find(k=>k.b.x>k.a.x&&k.b.y>k.a.y);
 assert.ok(die,'actual dashed dielectric spans the closed-capacitor overlap zone');
 near((top.a.x-bottom.a.x)/scale,.45,.003,'real shift of partially overlapping plates');
 near((die.b.x-die.a.x)/scale,2.55,.003,'real active dielectric width');
 near((die.b.y-die.a.y)/scale,s.distanceMm*.07,.006,'real active dielectric height');
 for(const p of fields)assert.ok(p.p[0].x>die.a.x&&p.p[0].x<die.b.x,'visible field arrow within overlap');
 out.dielectric=die;out.positive=h.labels.filter(x=>x.s==='+');out.negative=h.labels.filter(x=>x.s==='−');
 assert.equal(out.positive.length,out.negative.length);assert.ok(out.positive.length>=2);
 const pieces=(v?.boxes??[]).filter(b=>['top-plate','bottom-plate','gap-line','gap','meter','meter-title','mode','probe','top-potential','bottom-potential','overlap','field-label'].includes(b.id));
 const page=b=>[b.left+c.x,b.top+c.y,b.right+c.x,b.bottom+c.y];
 out.contacts=pieces.flatMap(b=>h.chrome.filter(k=>areaOverlap(page(b),k.box)>2).map(k=>({b:b.id,k:k.id,area:areaOverlap(page(b),k.box),pageBox:page(b),hostBox:k.box})));
 return {...out,actualGapCSS:gap,actualGapMm:gap/scale/.07,actualAngleDeg:a,pieces};
}

async function drag(p){
 const start=await open(p),initial=await shot(p),c=initial.canvas,v=initial.v;
 const facts=capFacts(initial);
 // Actual painter geometry: closed stock partially shifts the entire top plate +0.45 drawing units.
 // Its real gap handle is 0.20 drawing units left of that plate's own right edge, at its inner face.
 const pointer=[c.x+facts.top.b.x-.20*ppm(v),c.y+facts.top.b.y],dyPerMm=.035*ppm(v);
 const screen=mm=>[pointer[0],pointer[1]-(mm-16)*dyPerMm];
 const first=await photo(p,'01-closed-stock-d16-workbench');
 const hit=await p.evaluate(([x,y])=>{const n=document.elementFromPoint(x,y);return {testid:n?.getAttribute('data-testid'),tag:n?.tagName};},pointer);
 report.drag={start,first,frameStart:initial,visits:[],anchor:{pointer,hit,dyPerMm,edge:factEdge(facts)}};
 function factEdge(f){return [f.top.b.x,f.top.b.y];}
 assert.equal(hit.testid,'simulation-canvas','actual closed handle reaches Canvas, not a dock or unrelated feature');
 await p.evaluate(()=>{
  const c=document.querySelector('[data-testid=simulation-canvas]'),p={frames:[],events:[],last:0};window.__capNativeGesture=p;
  p.m=new MutationObserver(()=>{
   const d=JSON.parse(c.dataset.capacitorRendered??'null');
   if(d&&d.distanceMm!==p.last){
    p.last=d.distanceMm;const native=window.__capTrial.frame('simulation-canvas');
    p.frames.push({s:d,v:native.v,rounds:native.rounds,labels:native.labels.filter(x=>/^(?:d=|Eᵧ=|\d+ V$)/.test(x.s)),wallMs:performance.now()});
   }
  });
  p.m.observe(c,{attributes:true,attributeFilter:['data-capacitor-rendered']});
  for(const type of ['pointerdown','pointermove','pointerup'])c.addEventListener(type,e=>{
   p.events.push({type,trust:e.isTrusted,px:[e.clientX,e.clientY],buttons:e.buttons,wallMs:performance.now()});
  },{capture:true});
 });
 await p.mouse.move(...pointer);await p.mouse.down();
 let pointerError,proof;
 try{
  for(const mm of [17,18,19,20,21,22,23,24,23,22,21,20,19,18,17,16,15,14,13,12]){
   const xy=screen(mm);await p.mouse.move(...xy,{steps:2});await target(p,mm);
   const f=await shot(p);report.drag.visits.push({mm,xy,s:f.s,v:f.v,rounds:f.rounds});
   if([24,12].includes(mm))report.drag['physical'+mm]={...f,photo:await photo(p,'02-drag-held-gap'+mm)};
  }
 }catch(e){pointerError=e;}
 finally{
  await p.mouse.up();
  proof=await p.evaluate(()=>{const n=window.__capNativeGesture;n.m.disconnect();return {frames:n.frames,events:n.events};});
  fs.writeFileSync(path.join(out,'real-pointer-and-rendered-distance.json'),JSON.stringify({anchor:report.drag.anchor,...proof}));
  report.drag.gestureOnAnyResult={frames:proof.frames.length,events:proof.events.length,actualLast:await shot(p)};
 }
 if(pointerError)throw pointerError;
 await target(p,12);await settle(p);
 const after=await shot(p);
 report.drag.final={...after,photo:await photo(p,'03-gap12-after-release')};
 report.drag.native={pointerStart:pointer,renderCount:proof.frames.length,capturedEvents:proof.events.length,realOnly:proof.events.every(x=>x.trust),
  timestamps:{start:proof.events.find(e=>e.type==='pointerdown')?.wallMs,end:proof.events.find(e=>e.type==='pointerup')?.wallMs}};
 assert.ok(proof.events.some(e=>e.type==='pointerdown')&&proof.events.some(e=>e.type==='pointerup')&&proof.events.every(e=>e.trust));
 assert.ok(proof.frames.length>=13&&proof.frames.every(r=>physical(r.s).t===0),'genuine continuously sampled quasistatic drag, no model replay');
 for(const row of report.drag.visits){
  for(const k of ['width','height','scale','offsetX','offsetY'])near(row.v[k],v[k],1e-8,'camera stable while actual handle is held: '+k);
 }
 for(const key of ['frameStart','physical24','physical12','final'])report.drag[key].facts=capFacts(report.drag[key]);
 const values=id(p,'btn-toggle-formula-values');if(await values.getAttribute('aria-pressed')!=='true')await values.click();
 await settle(p);
 report.drag.final.formulas=await annotations(p,'[data-testid=formula-card]');
 const num=report.drag.final.formulas;
 assert.ok(num.some(x=>x.includes('Q&='+after.s.chargeNC.toFixed(3))&&x.includes('U&=200.00')),'real formula card uses closed measured Q and U');
 assert.ok(num.some(x=>x.includes('E_y&='+after.s.fieldEy.toFixed(1))),'real formula card uses directed closed measured E');
 assert.equal(start.voltageV,after.s.voltageV);assert.ok(start.chargeNC<after.s.chargeNC);

}
async function synchronized(p,f=false){
 const pre=f?'sf-':'',u=f?'sf-uplot':'uplot-container',k=f?'sf-canvas':'simulation-canvas';
 const j=await p.waitForFunction(({pre,u,k})=>{
  const s=JSON.parse(document.querySelector('[data-testid="'+k+'"]')?.dataset.capacitorRendered??'null'),r=Number(document.querySelector('[data-testid="'+pre+'capacitor-readouts"]')?.dataset.sampleTime),
   t=Number(document.querySelector('[data-testid="'+u+'"]')?.dataset.lastSampleT);
  return s&&Math.abs(s.t-r)<1e-9&&Math.abs(s.t-t)<1e-9?{canvas:s.t,scope:t,inspector:r}:false;
 },{pre,u,k},{timeout:8500});
 const times=await j.jsonValue(),v=await state(p,f),labels={};
 for(const [key,unit] of [['capacitancePF','pF'],['chargeNC','nC'],['voltageV','V'],['fieldEy','V/m'],['phiPV','V'],['storedEnergyUJ','μJ']]){
  const n=(await id(p,pre+'capacitor-'+key).textContent()).trim();labels[key]=n;
  assert.ok(n.endsWith(' '+unit),key+' has real unit');near(parseFloat(n.replace('−','-')),v[key],.00051,key+' at same exact rendered time');
 }
 return {v,times,labels};
}
async function actualScopes(p){
 const r=await state(p),step=p.locator('[data-testid=topbar] [data-testid=btn-step]');
 const initial=await shot(p);
 for(let i=0;i<8;i++)await step.click();await settle(p);
 const a=await synchronized(p),A=id(p,'scope-channel-a'),B=id(p,'scope-channel-b'),dock=id(p,'floating-scope-dock'),u=id(p,'uplot-container');
 near(a.v.t-r.t,8/60,1e-9,'paused actual scope sample clock');
 const fields=o=>Object.fromEntries(Object.entries(o).filter(([k])=>k!=='t'));assert.deepEqual(fields(r),fields(a.v));
 report.scopeData={staticStateBeforeClock:r,held:a,oldView:initial.v};
 const set=async(b,g)=>{for(let i=0;i<8&&await b.getAttribute('data-channel-key')!==g;i++)await b.click();assert.equal(await b.getAttribute('data-channel-key'),g);};
 for(const [name,x,y,ux,uy] of [['separate','capacitancePF','chargeNC','pF','nC'],['shared','voltageV','phiPV','V','V']]){
  await set(A,x);await set(B,y);
  await p.waitForFunction(({name,x,y})=>{
   const r=document.querySelector('[data-testid=uplot-container]');
   return document.querySelector('[data-testid=floating-scope-dock]')?.dataset.scopeUnits===name&&r?.dataset.plotChannelA===x&&r?.dataset.plotChannelB===y;
  },{name,x,y});await settle(p);
  const s=await synchronized(p),f=await shot(p);
  const rows={keys:[x,y],title:[await A.getAttribute('title'),await B.getAttribute('title')],count:Number(await u.getAttribute('data-sample-count')),
   axes:await dock.getAttribute('data-scope-units'),realChart:f.plot,instant:s,file:await photo(p,'04-'+name+'-native-units')};
  report.scopeData[name]=rows;
  assert.deepEqual(a.v,s.v);assert.ok(rows.count>=8&&rows.title[0].includes('('+ux+')')&&rows.title[1].includes('('+uy+')'));
 }
 await set(A,'capacitancePF');await set(B,'voltageV');
}
async function electrometerLayer(p){
 const initial=await shot(p),a=capFacts(initial),panel=id(p,'right-control-panel'),box=panel.getByLabel('电压读数与示意静电计',{exact:true}),details=box.locator('xpath=ancestor::details[1]');
 if(await details.getAttribute('open')===null)await details.locator('summary').click();await box.scrollIntoViewIfNeeded();
 const direct=async key=>p.evaluate(async key=>{
  const c=document.querySelector('[data-testid=simulation-canvas]'),rgba=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
  if(key==='before')window.__capHeldRGBA=rgba;
  const old=window.__capHeldRGBA;let n=0;for(let i=0;i<rgba.length;i+=4)if(rgba[i]!==old[i]||rgba[i+1]!==old[i+1]||rgba[i+2]!==old[i+2]||rgba[i+3]!==old[i+3])n++;
  return {pixelsChanged:n,sha:Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',rgba))).map(b=>b.toString(16).padStart(2,'0')).join('')};
 },key);
 await settle(p);
 const before=await direct('before'),beforeF=await photo(p,'05-meter-before');
 let off,offR,offF;await box.uncheck();
 try{await settle(p);off=await shot(p);offR=await direct('off');offF=await photo(p,'05-meter-hidden');}
 finally{await box.check();}
 await settle(p);
 const after=await shot(p),c=capFacts(after),restored=await direct('restored');
 report.electrometer={before,off:offR,restored,files:[beforeF,offF,await photo(p,'05-meter-restored')]};
 const n=off.lines.find(x=>['#fb7185','#be123c'].includes(x.color)&&Math.abs(x.width-2.4)<1e-5);
 assert.equal(n,undefined);assert.ok(offR.pixelsChanged>500);assert.deepEqual(off.rounds,after.rounds);
 assert.deepEqual(initial.s,off.s);assert.deepEqual(after.s,initial.s);assert.deepEqual(a.top,c.top);assert.deepEqual(a.bottom,c.bottom);assert.deepEqual(a.needle,c.needle);
 assert.equal(restored.pixelsChanged,0);assert.equal(restored.sha,before.sha);
 if(await details.getAttribute('open')!==null)await details.locator('summary').click();
}

async function worksheet(p){
 const held=await state(p);await id(p,'btn-export-studio').click();
 const preview=id(p,'svg-preview-box');await preview.locator('svg').waitFor({state:'visible'});
 const pending=p.waitForEvent('download');await id(p,'btn-download-svg').click();const dl=await pending;assert.equal(await dl.failure(),null);
 const name='closed-stock-actual-d12-worksheet.svg';await dl.saveAs(path.join(out,name));const b=fs.readFileSync(path.join(out,name));
 const original=await preview.evaluate((prev,raw)=>{
  const svg=new DOMParser().parseFromString(raw,'image/svg+xml').documentElement,live=prev.querySelector('svg');
  const attr=x=>Object.fromEntries([...x.attributes].map(a=>[a.name,a.value]));
  const direct=(x,k)=>[...x.children].filter(e=>e.localName===k).map(e=>({...attr(e),...(k==='text'?{text:e.textContent}:{})}));
  const pt=[...live.children].find(e=>e.localName==='text'&&e.textContent.startsWith('P ')),bb=pt?.getBBox();
  return {valid:svg.localName==='svg'&&!svg.querySelector('parsererror,script,image,foreignObject'),viewBox:svg.getAttribute('viewBox'),
   texts:direct(svg,'text'),liveTexts:direct(live,'text'),lines:direct(svg,'line'),liveLines:direct(live,'line'),
   dots:direct(svg,'circle'),dielectric:direct(svg,'rect'),labelBBox:bb?[bb.x,bb.y,bb.x+bb.width,bb.y+bb.height]:null};
 },b.toString('utf8'));
 const file=await photo(p,'06-native-closed-svg-d12',preview);report.svg={name,bytes:b.length,sha256:hash(b),pose:held,original,file};
 assert.ok(original.valid&&original.dots.length===1&&original.dielectric.length===1&&original.texts.some(x=>x.text.includes('d='+held.distanceMm+' mm'))&&original.texts.some(x=>x.text.includes('200.0 V')));
 assert.deepEqual(original.lines,original.liveLines);assert.deepEqual(original.texts,original.liveTexts);
 const horiz=original.lines.filter(l=>l.x1!==l.x2&&l.y1===l.y2&&Number(l['stroke-width'])===3);
 const fields=original.lines.filter(l=>l.x1===l.x2&&Number(l.y2)>Number(l.y1)&&l['marker-end']);
 assert.equal(horiz.length,2);assert.equal(fields.length,5);
 const dot=Number(original.dots[0].cx),x=fields.map(l=>Number(l.x1)), left=x.filter(a=>a<dot).at(-1),right=x.find(a=>a>dot), ink=original.labelBBox;
 assert.ok(Number.isFinite(left)&&Number.isFinite(right)&&ink);
 const margins=[ink[0]-left,right-ink[2]];
 report.svg.signals={horiz,fields,dot,left,right,margins};
 if(margins.some(n=>n<=0))report.holds.push({key:'printed closed-stock P ink contacts an actual downward field stroke',file,labelBBox:ink,nearestField:[left,right],margins});
 await id(p,'btn-close-export-studio').click();await settle(p);assert.deepEqual(await state(p),held);
}

try{
 assert.match(product??'',/^[0-9a-f]{40}$/);
 {
  const d=R(fs.readFileSync(path.join(dist,'t02-build-provenance.json'),'utf8'));report.build=d;
  assert.equal(d.source,product);assert.equal(d.harness,'ababaa165528ee4dd5bcadbc4a33a7348ac888aa');assert.equal(d.run,'47434723069');
  assert.equal(d.distSha256,'46ef84671b5a7ee4788f18f3f23f13f7a09dfd682119f210964db2e4467caa44');
  assert.equal(d.indexSha256,hash(fs.readFileSync(path.join(dist,'index.html'))));
  assert.equal(d.distSha256,hash(JSON.stringify(walk(dist))));
  ({origin,server}=await startDistServer());
 }
 browser=await chromium.launch({headless:true});report.browser=browser.version();
 {
  const {p,c}=await ctx({width:1280,height:720},false,true),v=p.video();
  try{
   await phase('authentic-closed-native-plate-handle',p,()=>drag(p));
   if(report.drag?.final){
    await phase('real-held-clock-closed-dual-unit-history',p,()=>actualScopes(p));
    await phase('actual-closed-meter-layer',p,()=>electrometerLayer(p));
    await phase('closed-native-printed-held-d12',p,()=>worksheet(p));
   }
  }finally{
   await c.close();
   await phase('read-exact-closed-drag-playback',null,async()=>{
    const name='closed-stock-real-board-drag.webm',dest=path.join(out,name);await v.saveAs(dest);fs.rmSync(path.join(out,'pending-video'),{recursive:true,force:true});
    const bytes=fs.readFileSync(dest);
    const w=R(execFileSync('ffprobe',['-v','error','-count_frames','-show_entries','stream=codec_name,width,height,nb_read_frames:format=duration','-of','json',dest],{encoding:'utf8'}));
    report.clip={name,bytes:bytes.length,sha256:hash(bytes),duration:Number(w.format.duration),...w.streams[0],
      meaning:'Genuine wall-clock input and held state, not switch current or autonomous geometry evolution.'};
   });
  }
 }
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.requests,[]);
}catch(e){error??=e;report.red.push({phase:'outer',error:String(e.stack??e)});}
finally{
 if(browser)await browser.close().catch(()=>{});
 if(server)await new Promise(r=>server.close(r));
 report.status=error?'RED_PRESERVE_ACTUAL_PARTIAL':report.holds.length?'HOLD_NATIVE_READBACK_REQUIRED':'SCOPED_NOT_STRICT';
 fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
 if(error){console.error(error);process.exitCode=1;}
}
