import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {startDistServer} from './visual-audit.mjs';

const model='em-capacitor-millikan',preset='closed-switch-const-u',dist='apps/web/dist',out='artifacts/e02-closed-presentation';
const product=process.env.PHYSFORGE_PRODUCT_SHA,scope='affected 4K ordinary and one native printed preset-only target';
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
 if(f){await p.goto(pathToFileURL(path.resolve(out,model+'.html')).href);assert.match(p.url(),/^file:/);
  const stock=p.locator('[data-preset-id="'+preset+'"]');await stock.scrollIntoViewIfNeeded();await stock.click();}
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

const priorPrint={"valid":true,"viewBox":"0 0 820 500","texts":[{"x":"659.75","y":"168.137","text-anchor":"end","font-size":"12","font-family":"Times New Roman, serif","fill":"#111827","text":"上板 200.0 V"},{"x":"181.063","y":"338.8","text-anchor":"start","font-size":"12","font-family":"Times New Roman, serif","fill":"#111827","text":"下板 0.0 V"},{"x":"318.078","y":"229.188","text-anchor":"end","font-size":"12","font-family":"Times New Roman, serif","fill":"#111827","text":"P 100.0 V"},{"x":"389.188","y":"129.287","text-anchor":"middle","font-size":"12","font-family":"Times New Roman, serif","fill":"#111827","text":"d=12 mm · S/S₀=0.85"}],"liveTexts":[{"x":"659.75","y":"168.137","text-anchor":"end","font-size":"12","font-family":"Times New Roman, serif","fill":"#111827","text":"上板 200.0 V"},{"x":"181.063","y":"338.8","text-anchor":"start","font-size":"12","font-family":"Times New Roman, serif","fill":"#111827","text":"下板 0.0 V"},{"x":"318.078","y":"229.188","text-anchor":"end","font-size":"12","font-family":"Times New Roman, serif","fill":"#111827","text":"P 100.0 V"},{"x":"389.188","y":"129.287","text-anchor":"middle","font-size":"12","font-family":"Times New Roman, serif","fill":"#111827","text":"d=12 mm · S/S₀=0.85"}],"lines":[{"x1":"243.5","y1":"191.725","x2":"659.75","y2":"191.725","stroke":"#111827","stroke-width":"3"},{"x1":"181.063","y1":"308.275","x2":"597.313","y2":"308.275","stroke":"#111827","stroke-width":"3"},{"x1":"302.469","y1":"210.373","x2":"302.469","y2":"289.627","stroke":"#111827","stroke-width":"1.8","marker-end":"url(#pf-arrow)"},{"x1":"361.438","y1":"210.373","x2":"361.438","y2":"289.627","stroke":"#111827","stroke-width":"1.8","marker-end":"url(#pf-arrow)"},{"x1":"420.406","y1":"210.373","x2":"420.406","y2":"289.627","stroke":"#111827","stroke-width":"1.8","marker-end":"url(#pf-arrow)"},{"x1":"479.375","y1":"210.373","x2":"479.375","y2":"289.627","stroke":"#111827","stroke-width":"1.8","marker-end":"url(#pf-arrow)"},{"x1":"538.344","y1":"210.373","x2":"538.344","y2":"289.627","stroke":"#111827","stroke-width":"1.8","marker-end":"url(#pf-arrow)"}],"liveLines":[{"x1":"243.5","y1":"191.725","x2":"659.75","y2":"191.725","stroke":"#111827","stroke-width":"3"},{"x1":"181.063","y1":"308.275","x2":"597.313","y2":"308.275","stroke":"#111827","stroke-width":"3"},{"x1":"302.469","y1":"210.373","x2":"302.469","y2":"289.627","stroke":"#111827","stroke-width":"1.8","marker-end":"url(#pf-arrow)"},{"x1":"361.438","y1":"210.373","x2":"361.438","y2":"289.627","stroke":"#111827","stroke-width":"1.8","marker-end":"url(#pf-arrow)"},{"x1":"420.406","y1":"210.373","x2":"420.406","y2":"289.627","stroke":"#111827","stroke-width":"1.8","marker-end":"url(#pf-arrow)"},{"x1":"479.375","y1":"210.373","x2":"479.375","y2":"289.627","stroke":"#111827","stroke-width":"1.8","marker-end":"url(#pf-arrow)"},{"x1":"538.344","y1":"210.373","x2":"538.344","y2":"289.627","stroke":"#111827","stroke-width":"1.8","marker-end":"url(#pf-arrow)"}],"dots":[{"cx":"331.953","cy":"250","r":"4.856","fill":"#111827","stroke":"#111827","stroke-width":"1.5"}],"dielectric":[{"x":"0","y":"0","width":"820","height":"500","fill":"#ffffff"},{"x":"243.5","y":"191.725","width":"353.813","height":"116.55","fill":"url(#pf-hatch)","stroke":"#111827","stroke-width":"1.5"}],"labelBBox":[270.4119873046875,219.0865936279297,318.24755859375,231.7133550643921]};
const refPrintSha='a1ae348de47a0d2cf39a4c90f6ff85f2c9068484c011b6818f46dba72e37b1ca';
const cssBox=(a,c)=>[a.box[0]+c.x,a.box[1]+c.y,a.box[2]+c.x,a.box[3]+c.y];
const fontSize=l=>Number(l.font.match(/([0-9]+)px/)?.[1]);
const touches=(a,b)=>areaOverlap(a,b)>0;
async function classroom(p){
 const initialized=await open(p),m=id(p,'btn-tools-menu');await m.click();await id(p,'btn-theme').click();
 await p.waitForFunction(()=>document.documentElement.dataset.theme==='projector');
 if(await id(p,'tools-menu').isVisible())await m.click();
 await settle(p);
 for(const [mode,body,meter] of [['workbench',21,20],['ordinary-direct',22,21]]){
  if(mode==='ordinary-direct'){await id(p,'btn-fullscreen-speech').click();await settle(p);}
  const actual=await shot(p),file=await photo(p,'closed-4K-projector-'+mode),g=capFacts(actual);
  const labels=g.chosen.map(l=>({text:l.s,px:fontSize(l),page:cssBox(l,actual.canvas)}));
  const glyph=[...g.positive,...g.negative].map(l=>({text:l.s,px:fontSize(l),page:cssBox(l,actual.canvas)}));
  const collision={overlays:labels.flatMap(l=>actual.chrome.filter(x=>touches(x.box,l.page)).map(x=>[l,x])),
    mutual:labels.flatMap((l,i)=>labels.slice(i+1).filter(x=>touches(x.page,l.page)).map(x=>[l,x])),
    polarity:labels.flatMap(l=>glyph.filter(x=>touches(x.page,l.page)).map(x=>[l,x]))};
  const levels=['上板','正对','● P'].map(x=>labels.find(l=>l.text.startsWith(x))?.page).reverse();
  const clearRows=[levels[1][1]-levels[0][3],levels[2][1]-levels[1][3]];
  const visible=labels.every(a=>a.page[0]>=Math.max(0,actual.canvas.x)&&a.page[1]>=Math.max(0,actual.canvas.y)&&
   a.page[2]<=Math.min(p.viewportSize().width,actual.canvas.x+actual.canvas.w)&&a.page[3]<=Math.min(p.viewportSize().height,actual.canvas.y+actual.canvas.h));
  (report.ordinary??={})[mode]={file,actual,geometry:g,labels,glyph,collision,clearRows,visible};
  assert.deepEqual(actual.s,initialized);
  assert.deepEqual(labels.map(l=>l.px),[meter,...Array(8).fill(body)]);
  assert.equal(glyph.length,12);assert.ok(glyph.every(l=>l.px===meter));
  assert.ok(visible&&clearRows.every(n=>n>4),'actual ink rows are not touching and remain inside the viewport');
  assert.deepEqual(g.contacts,[]);
  for(const items of Object.values(collision))assert.deepEqual(items,[]);
 }
}
async function print(p){
 await open(p);
 // Only fixture preparation for the already-tested hold; no plate drag/playback or chart/layer repeats.
 const d=id(p,'param-slider-distanceMm');await d.scrollIntoViewIfNeeded();await d.waitFor({state:'visible'});await d.focus();
 for(let i=0;i<4;i++)await d.press('ArrowLeft');
 const held=await target(p,12);await settle(p);await id(p,'btn-export-studio').click();
 const preview=id(p,'svg-preview-box');await preview.locator('svg').waitFor({state:'visible'});
 const pending=p.waitForEvent('download');await id(p,'btn-download-svg').click();const dl=await pending;assert.equal(await dl.failure(),null);
 const name='closed-stock-d12-probe-clear.svg';await dl.saveAs(path.join(out,name));const data=fs.readFileSync(path.join(out,name));
 const native=await preview.evaluate((prev,raw)=>{
  const svg=new DOMParser().parseFromString(raw,'image/svg+xml').documentElement,live=prev.querySelector('svg');
  const attrs=n=>Object.fromEntries([...n.attributes].map(a=>[a.name,a.value]));
  const direct=(x,k)=>[...x.children].filter(n=>n.localName===k).map(n=>({...attrs(n),...(k==='text'?{text:n.textContent}:{})}));
  const P=[...live.children].find(n=>n.localName==='text'&&n.textContent==='P 100.0 V'),m=P?.getBBox();
  return {valid:svg.localName==='svg'&&!svg.querySelector('parsererror,script,image,foreignObject'),viewBox:svg.getAttribute('viewBox'),
   texts:direct(svg,'text'),liveTexts:direct(live,'text'),lines:direct(svg,'line'),liveLines:direct(live,'line'),
   dots:direct(svg,'circle'),dielectric:direct(svg,'rect'),labelBBox:m?[m.x,m.y,m.x+m.width,m.y+m.height]:null};
 },data.toString('utf8'));
 const file=await photo(p,'closed-actual-native-print-d12-clear',preview);
 const fields=native.lines.filter(l=>l.x1===l.x2&&Number(l.y2)>Number(l.y1)&&l['marker-end']);
 const pointX=Number(native.dots[0]?.cx),left=fields.filter(l=>Number(l.x1)<pointX).at(-1),right=fields.find(l=>Number(l.x1)>pointX),ink=native.labelBBox;
 const marginRaw=[ink[0]-Number(left.x1),Number(right.x1)-ink[2]];
 const halfStroke=[left,right].map(n=>Number(n['stroke-width'])/2),effective=marginRaw.map((k,i)=>k-halfStroke[i]);
 report.svg={name,bytes:data.length,sha256:hash(data),native,file,held,prior:refPrintSha,marginRaw,halfStroke,effective,nearest:[left,right]};
 assert.ok(native.valid);assert.equal(native.viewBox,priorPrint.viewBox);
 assert.deepEqual(native.lines,priorPrint.lines);assert.deepEqual(native.dots,priorPrint.dots);assert.deepEqual(native.dielectric,priorPrint.dielectric);
 assert.equal(native.dielectric.filter(r=>r.fill==='url(#pf-hatch)').length,1);
 assert.equal(native.dielectric.filter(r=>r.fill==='#ffffff').length,1);
 assert.deepEqual(native.texts,priorPrint.texts.map(l=>l.text==='P 100.0 V'?{...l,x:native.dots[0].cx,'text-anchor':'middle'}:l));
 assert.deepEqual(native.liveTexts,native.texts);assert.deepEqual(native.liveLines,native.lines);
 assert.equal(fields.length,5);assert.ok(effective.every(n=>n>3),'true P glyph clearance after deducting visible arrow half-stroke');
 assert.ok(ink[1]>Number(left.y1)&&ink[3]<Number(left.y2),'measure actual side gaps where P occupies the shaft height');
 await id(p,'btn-close-export-studio').click();await settle(p);assert.deepEqual(await state(p),held);report.svg.returnExact=true;
}
try{
 assert.match(product??'',/^[0-9a-f]{40}$/);
 const d=R(fs.readFileSync(path.join(dist,'t02-build-provenance.json'),'utf8'));report.build=d;
 assert.equal(d.source,product);assert.equal(d.harness,source);assert.equal(d.run,process.env.GITHUB_RUN_ID);
 assert.equal(d.indexSha256,hash(fs.readFileSync(path.join(dist,'index.html'))));
 assert.equal(d.distSha256,hash(JSON.stringify(walk(dist))));
 ({origin,server}=await startDistServer());
 browser=await chromium.launch({headless:true});report.browser=browser.version();
 const large=await ctx({width:3840,height:2160});
 try{await phase('closed-affected-4K-ordinary-ink',large.p,()=>classroom(large.p));}finally{await large.c.close();}
 const paper=await ctx({width:1280,height:720});
 try{await phase('closed-actual-SVG-arrow-ink-clearance',paper.p,()=>print(paper.p));}finally{await paper.c.close();}
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.requests,[]);
}catch(e){error??=e;report.red.push({phase:'outer',error:String(e.stack??e)});}
finally{
 if(browser)await browser.close().catch(()=>{});
 if(server)await new Promise(r=>server.close(r));
 report.status=error?'RED_PRESERVE_ACTUAL_PARTIAL':'SCOPED_ASSERTED_PENDING_VISUAL';
 fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
 if(error){console.error(error);process.exitCode=1;}
}
