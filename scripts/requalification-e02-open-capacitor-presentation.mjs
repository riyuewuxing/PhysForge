import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {chromium} from 'playwright';
import {startDistServer} from './visual-audit.mjs';

const model='em-capacitor-millikan',preset='open-switch-distance-invariant',dist='apps/web/dist',out='artifacts/e02-open-capacitor-presentation';
const product=process.env.PHYSFORGE_PRODUCT_SHA,scope='4K ordinary typography, compact exact negative, one actual SVG';
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),hash=b=>createHash('sha256').update(b).digest('hex');
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
 const p=path.join(d,e.name);return e.isDirectory()?walk(p):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,p),hash(fs.readFileSync(p))]];
});
const report={model,preset,product,source,scope,phases:{},red:[],holds:[],images:{},requests:[],errors:[]};
fs.mkdirSync(out,{recursive:true});
const id=(p,k)=>p.getByTestId(k),cv=(p,f=false)=>id(p,f?'sf-canvas':'simulation-canvas');
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const R=p=>JSON.parse(p);
const eps0=8.8541878128e-12,area=.04,ref=.02,refV=200,Q=eps0*area/ref*refV;
const near=(a,b,e,why)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=e,why+': got '+a+' want '+b);
function physical(s){
 assert.equal(s.oilDropEnabled,false);assert.equal(s.switchMode,'open-const-q');assert.equal(s.groundMode,'bottom');
 assert.equal(s.sourceVoltageU0,refV);assert.equal(s.areaRatioS,1);assert.equal(s.dielectricEr,1);assert.ok(!('dropHeightMm'in s));
 const d=s.distanceMm/1000,C=eps0*area/d,U=Q/C;
 for(const [k,v] of Object.entries({capacitancePF:C*1e12,chargeNC:Q*1e9,referenceChargeNC:Q*1e9,voltageV:U,
  fieldEy:-Q/(eps0*area),phiPV:U*.4,phiTopV:U,phiBottomV:0,storedEnergyUJ:Q*U/2e-6}))near(s[k],v,1e-7,k);
 return s;
}
const state=async(p,f=false)=>physical(R(await cv(p,f).getAttribute('data-capacitor-rendered')));
async function target(p,mm,f=false){
 await p.waitForFunction(({n,k})=>{
  const s=JSON.parse(document.querySelector('[data-testid="'+k+'"]')?.dataset.capacitorRendered??'null');
  return s?.distanceMm===n&&s.switchMode==='open-const-q'&&s.oilDropEnabled===false;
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
 const data=c=>{let v=ds.get(c.canvas);if(!v){v={lines:[],path:[],rounds:[],round:null,labels:[],curves:[],ticks:[]};ds.set(c.canvas,v);}return v;};
 const css=(c,x,y)=>{const m=c.getTransform(),b=c.canvas.getBoundingClientRect();return {x:(m.a*x+m.c*y+m.e)*b.width/c.canvas.width,y:(m.b*x+m.d*y+m.f)*b.height/c.canvas.height};};
 for(const k of ['clearRect','fillRect']){
  const raw=p[k];p[k]=function(x,y,w,h){
   if((main(this)||plot(this))&&x===0&&y===0&&w>=this.canvas.width-1&&h>=this.canvas.height-1)
    Object.assign(data(this),{lines:[],path:[],rounds:[],round:null,labels:[],curves:[],ticks:[]});
   return raw.apply(this,arguments);
  };
 }
 const begin=p.beginPath;p.beginPath=function(){if(main(this)){data(this).path=[];data(this).round=null;}return begin.apply(this,arguments);};
 for(const k of ['moveTo','lineTo']){const raw=p[k];p[k]=function(x,y){if(main(this))data(this).path.push(css(this,x,y));return raw.apply(this,arguments);};}
 const rr=p.roundRect;p.roundRect=function(x,y,w,h,r){if(main(this))data(this).round={a:css(this,x,y),b:css(this,x+w,y+h),r};return rr.apply(this,arguments);};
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
   canvas:{x:r.x,y:r.y,w:r.width,h:r.height,back:[c.width,c.height]},rounds:d.rounds?.slice(-35)??[],lines:d.lines?.slice(-140)??[],labels:d.labels?.slice(-48)??[],
   plot:u?{ticks:u.ticks.slice(-60),curves:u.curves.slice(-16)}:null,
   chrome:['right-control-panel','floating-scope-dock','fullscreen-formula','fullscreen-title','fullscreen-controls','story-hud'].flatMap(id=>{
    const a=document.querySelector('[data-testid="'+id+'"]')?.getBoundingClientRect();return a&&a.width&&a.height?[{id,box:[a.left,a.top,a.right,a.bottom]}]:[];
   })};
 }};
}
const shot=(p,f=false)=>p.evaluate(f=>window.__capTrial.frame(f?'sf-canvas':'simulation-canvas'),f);
async function ctx(viewport){
 const c=await browser.newContext({viewport,deviceScaleFactor:1,locale:'zh-CN',acceptDownloads:true,serviceWorkers:'block'});
 await c.addInitScript(painter);const p=await c.newPage();p.setDefaultTimeout(12000);
 p.on('pageerror',e=>report.errors.push(e.message));
 p.on('console',m=>{if(m.type()==='error')report.errors.push(m.text());});
 p.on('request',r=>{if(/^https?/.test(r.url())&&!r.url().startsWith(origin+'/'))report.requests.push(r.url());});
 return {p,c};
}
async function open(p){
 await p.goto(origin+'/PhysForge/?model='+model);
 await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
 await id(p,'preset-select').selectOption(preset);
 const ex=id(p,'btn-expand-oscilloscope');if(await ex.isVisible())await ex.click();
 const s=await target(p,28);await settle(p);return s;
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
 const chosen=h.labels.filter(l=>/上板|下板|Eᵧ=|正对|d=|静电计|参考 Q|● P|^\d+ V$/.test(l.s));
 const out={top,bottom,fields,needle,chosen,scale,view:v,canvas:c,paint:s};
 assert.ok(top&&bottom&&needle&&fields.length>=2,'true plates, directed field and gauge pointer from Canvas '+JSON.stringify({top:!!top,bottom:!!bottom,needle:!!needle,fields:fields.length}));
 const gap=bottom.a.y-top.b.y;near(gap/scale,s.distanceMm*.07,.007,'independent painted gap in scaled physical coordinate');
 assert.ok(fields.every(o=>o.p[0].y<o.p[1].y),'all internal field arrows physically downward');
 const [from,to]=needle.p,a=90+180*Math.atan2(to.y-from.y,to.x-from.x)/Math.PI;near(a,s.electrometerAngleDeg,.06,'actual pointer shows schematic mapped voltage');
 const pieces=(v?.boxes??[]).filter(b=>['top-plate','bottom-plate','gap-line','gap','meter','mode','probe'].includes(b.id));
 const page=b=>[b.left+c.x,b.top+c.y,b.right+c.x,b.bottom+c.y];
 out.contacts=pieces.flatMap(b=>h.chrome.filter(k=>areaOverlap(page(b),k.box)>2).map(k=>({b:b.id,k:k.id,area:areaOverlap(page(b),k.box),pageBox:page(b),hostBox:k.box})));
 return {...out,actualGapCSS:gap,actualGapMm:gap/scale/.07,actualAngleDeg:a,pieces};
}

// Recorded from R1's independently read native archive, not generated from candidate code.
const compactBaseline={"workbench":[{"s":"280 V","anchor":{"x":555.0207768396997,"y":216.20367346711387},"box":[536.9592534021997,210.32867346711387,572.8576909021997,219.32867346711387],"font":"bold 12px monospace","color":"#e2e8f0"},{"s":"上板 φ=280.0 V","anchor":{"x":323.2750219232678,"y":91.00000001424819},"box":[276.6163305170178,83.57812501424819,369.2628148920178,97.57812501424819],"font":"bold 13px sans-serif","color":"#e2e8f0"},{"s":"正对 400 cm² · εr=1","anchor":{"x":323.2750219232678,"y":70.00000001424819},"box":[266.7396215326428,62.57812501424819,379.5804418451428,75.57812501424819],"font":"13px sans-serif","color":"#94a3b8"},{"s":"下板 φ=0.0 V","anchor":{"x":323.2750219232678,"y":312.9999999857518},"box":[283.8463109857678,305.5781249857518,362.0328344232678,319.5781249857518],"font":"bold 13px sans-serif","color":"#e2e8f0"},{"s":"Eᵧ=-1.00e+4 V/m","anchor":{"x":323.2750219232678,"y":333.9999999857518},"box":[274.8521703607678,328.5781249857518,371.8687719232678,340.5781249857518],"font":"13px sans-serif","color":"#4ade80"},{"s":"d=28 mm","anchor":{"x":125.97873487905028,"y":202},"box":[98.70285597280028,196.578125,152.42551222280028,205.578125],"font":"13px sans-serif","color":"#94a3b8"},{"s":"● P · 112.0 V","anchor":{"x":323.2750219232678,"y":49.00000001424819},"box":[286.3826879388928,43.57812501424819,361.4964574701428,52.57812501424819],"font":"bold 13px sans-serif","color":"#fb7185"},{"s":"静电计 · 指针示意","anchor":{"x":555.0207768396997,"y":247.87755101546492},"box":[503.7444096521997,240.45567601546492,606.2971440271997,253.45567601546492],"font":"13px sans-serif","color":"#94a3b8"},{"s":"参考 Q 恒定","anchor":{"x":555.0207768396997,"y":268.8775510154649},"box":[519.3530522303247,260.4556760154649,589.6885014490747,275.4556760154649],"font":"bold 13px sans-serif","color":"#fbbf24"}],"fullscreen":[{"s":"280 V","anchor":{"x":596.7236327457185,"y":315.4187732771146},"box":[578.6621093082185,309.5437732771146,614.5605468082185,318.5437732771146],"font":"bold 12px monospace","color":"#e2e8f0"},{"s":"上板 φ=280.0 V","anchor":{"x":316.4664989418098,"y":158.93338826991828},"box":[269.8078075355598,151.51151326991828,362.4542919105598,165.51151326991828],"font":"bold 13px sans-serif","color":"#e2e8f0"},{"s":"正对 400 cm² · εr=1","anchor":{"x":316.4664989418098,"y":137.93338826991828},"box":[259.9310985511848,130.51151326991828,372.7719188636848,143.51151326991828],"font":"13px sans-serif","color":"#94a3b8"},{"s":"下板 φ=0.0 V","anchor":{"x":316.4664989418098,"y":435.0666117300817},"box":[277.0377880043098,427.6447367300817,355.2243114418098,441.6447367300817],"font":"bold 13px sans-serif","color":"#e2e8f0"},{"s":"Eᵧ=-1.00e+4 V/m","anchor":{"x":316.4664989418098,"y":456.0666117300817},"box":[268.0436473793098,450.6447367300817,365.0602489418098,462.6447367300817],"font":"13px sans-serif","color":"#4ade80"},{"s":"d=28 mm","anchor":{"x":72.27587897303141,"y":297},"box":[45.00000006678141,291.578125,98.72265631678141,300.578125],"font":"13px sans-serif","color":"#94a3b8"},{"s":"● P · 112.0 V","anchor":{"x":316.4664989418098,"y":116.9333882699183},"box":[279.5741649574348,111.51151326991828,354.6879344886848,120.5115132699183],"font":"bold 13px sans-serif","color":"#fb7185"},{"s":"静电计 · 指针示意","anchor":{"x":596.7236327457185,"y":352.0408114719883},"box":[545.4472655582185,344.6189364719883,647.9999999332185,357.6189364719883],"font":"13px sans-serif","color":"#94a3b8"},{"s":"参考 Q 恒定","anchor":{"x":596.7236327457185,"y":373.0408114719883},"box":[561.0559081363435,364.6189364719883,631.3913573550935,379.6189364719883],"font":"bold 13px sans-serif","color":"#fbbf24"}]};
const prior={"view":{"width":"820","height":"500","viewBox":"0 0 820 500"},"P":[{"x":"597.313","y":"109.862","text-anchor":"end","font-size":"12","font-family":"Times New Roman, serif","fill":"#111827","text":"上板 240.0 V"},{"x":"181.063","y":"397.075","text-anchor":"start","font-size":"12","font-family":"Times New Roman, serif","fill":"#111827","text":"下板 0.0 V"},{"x":"271.25","y":"252.498","text-anchor":"end","font-size":"12","font-family":"Times New Roman, serif","fill":"#111827","text":"P 96.0 V"},{"x":"389.188","y":"71.012","text-anchor":"middle","font-size":"12","font-family":"Times New Roman, serif","fill":"#111827","text":"d=24 mm · S/S₀=1.00"}],"lines":[{"x1":"181.063","y1":"133.45","x2":"597.313","y2":"133.45","stroke":"#111827","stroke-width":"3"},{"x1":"181.063","y1":"366.55","x2":"597.313","y2":"366.55","stroke":"#111827","stroke-width":"3"},{"x1":"250.438","y1":"170.746","x2":"250.438","y2":"329.254","stroke":"#111827","stroke-width":"1.8","marker-end":"url(#pf-arrow)"},{"x1":"319.813","y1":"170.746","x2":"319.813","y2":"329.254","stroke":"#111827","stroke-width":"1.8","marker-end":"url(#pf-arrow)"},{"x1":"389.188","y1":"170.746","x2":"389.188","y2":"329.254","stroke":"#111827","stroke-width":"1.8","marker-end":"url(#pf-arrow)"},{"x1":"458.563","y1":"170.746","x2":"458.563","y2":"329.254","stroke":"#111827","stroke-width":"1.8","marker-end":"url(#pf-arrow)"},{"x1":"527.938","y1":"170.746","x2":"527.938","y2":"329.254","stroke":"#111827","stroke-width":"1.8","marker-end":"url(#pf-arrow)"}],"probe":[{"cx":"285.125","cy":"273.31","r":"4.856","fill":"#111827","stroke":"#111827","stroke-width":"1.5"}]};
const has=(a,b)=>areaOverlap(a,b)>0;
const pbox=(l,c)=>[l.box[0]+c.x,l.box[1]+c.y,l.box[2]+c.x,l.box[3]+c.y];
const fontSize=l=>Number(l.font.match(/([0-9.]+)px/)?.[1]);
async function size(p,tag,paper){
 await open(p);
 if(paper){
  const m=id(p,'btn-tools-menu');await m.click();await id(p,'btn-theme').click();
  await p.waitForFunction(()=>document.documentElement.dataset.theme==='projector');if(await id(p,'tools-menu').isVisible())await m.click();
 }
 await settle(p);
 const row=(report.sizes??={})[tag]={};
 for(const mode of ['workbench','fullscreen']){
  if(mode==='fullscreen'){await id(p,'btn-fullscreen-speech').click();await settle(p);}
  const o=await shot(p),file=await photo(p,tag+'-'+mode),g=capFacts(o);
  const a=row[mode]={file,geometry:g,raw:o,formula:mode==='fullscreen'?await annotations(p,'[data-testid=fullscreen-formula]'):[]};
  const glyph=o.labels.filter(l=>/^[+−]$/.test(l.s)),drawn=g.chosen;
  const page=drawn.map(l=>({text:l.s,font:fontSize(l),box:pbox(l,o.canvas)}));
  const touches=page.flatMap(i=>o.chrome.filter(ch=>has(i.box,ch.box)).map(ch=>[i.text,ch.id,i.box,ch.box]));
  const nested=drawn.flatMap((l,i)=>drawn.slice(i+1).filter(k=>has(l.box,k.box)).map(k=>[l.s,k.s,l.box,k.box]));
  const glyphContacts=drawn.flatMap(l=>glyph.filter(k=>has(l.box,k.box)).map(k=>[l.s,k.s,l.box,k.box]));
  const ordinaryVoid=page.every(t=>t.box[0]>=Math.max(0,o.canvas.x)&&t.box[1]>=Math.max(0,o.canvas.y)&&
    t.box[2]<=Math.min(p.viewportSize().width,o.canvas.x+o.canvas.w)&&t.box[3]<=Math.min(p.viewportSize().height,o.canvas.y+o.canvas.h));
  a.clearance={drawn:page,polarity:glyph,overlayContacts:touches,labelPairs:nested,glyphContacts,ordinaryVoid};
  assert.equal(drawn.length,9);assert.ok(glyph.length>=4,'actual physical +/− plate glyphs');
  if(paper){
   const body=mode==='workbench'?21:22,meter=body-1;
   assert.deepEqual(drawn.map(l=>fontSize(l)),[meter,...Array(8).fill(body)]);
   assert.ok(glyph.every(l=>fontSize(l)===meter));
   assert.ok(ordinaryVoid,'all real glyph ink inside visible Canvas and viewport');
   assert.deepEqual(g.contacts,[],'physical parts outside host title/formula/dock');
   assert.deepEqual(touches,[],'actual painted classroom label ink outside all overlays');
   assert.deepEqual(nested,[],'actual title/gap/voltage labels mutually clear');
   assert.deepEqual(glyphContacts,[],'positive/negative voltage glyphs do not impinge on labels');
  }else{
   // CSS glyph bounds and the whole text payload at compact are exact against R1.
   assert.deepEqual(drawn,compactBaseline[mode]);
   assert.ok(glyph.every(l=>fontSize(l)===12));
  }
 }
}
async function worksheet(p){
 await open(p);
 const d=id(p,'param-slider-distanceMm');await d.scrollIntoViewIfNeeded();await d.waitFor({state:'visible'});await d.focus();
 for(let i=0;i<4;i++)await d.press('ArrowLeft');
 const pose=await target(p,24);await settle(p);
 await id(p,'btn-export-studio').click();const preview=id(p,'svg-preview-box');
 await preview.locator('svg').waitFor({state:'visible'});
 const pending=p.waitForEvent('download');await id(p,'btn-download-svg').click();const dl=await pending;assert.equal(await dl.failure(),null);
 const name='open-stock-d24-native-probe-clear.svg';await dl.saveAs(path.join(out,name));const bytes=fs.readFileSync(path.join(out,name));
 const print=await preview.evaluate((prev,raw)=>{
  const source=new DOMParser().parseFromString(raw,'image/svg+xml').documentElement;
  const all=(x,k)=>[...x.querySelectorAll(k)].map(n=>({...Object.fromEntries([...n.attributes].map(a=>[a.name,a.value])),...(k==='text'?{text:n.textContent}:{})}));
  const live=prev.querySelector('svg'),match=[...live.querySelectorAll('text')].find(n=>n.textContent==='P 96.0 V');
  const b=match?.getBBox(),box=b?[b.x,b.y,b.x+b.width,b.y+b.height]:null;
  return {valid:source.localName==='svg'&&!source.querySelector('parsererror,script,image,foreignObject'),size:['width','height','viewBox'].map(k=>source.getAttribute(k)),
   text:all(source,'text'),lines:all(source,'line'),probe:all(source,'circle'),liveText:all(live,'text'),liveLines:all(live,'line'),bbox:box};
 },bytes.toString('utf8'));
 const file=await photo(p,'target-d24-printed-probe-preview',preview);
 const P=print.text.find(x=>x.text==='P 96.0 V'),d1=Number(print.lines[2]?.x1),d2=Number(print.lines[3]?.x1);
 const gap=print.bbox?[print.bbox[0]-d1,d2-print.bbox[2]]:null;
 report.svg={name,bytes:bytes.length,sha256:hash(bytes),pose,print,file,gap,
  priorNativeSvg:'sha256:3eeff2406be7e6bc7c8d7e5c27be0d2a0c6a1036f0b71e45abb444fd0b7fe0b3'};
 assert.ok(print.valid);
 assert.deepEqual(print.size,Object.values(prior.view));
 assert.deepEqual(print.lines,prior.lines,'exact raw physical lines and arrow markers');
 assert.deepEqual(print.probe,prior.probe,'exact raw physical P and dot size');
 assert.deepEqual(print.text,print.liveText);assert.deepEqual(print.lines,print.liveLines);
 const expected=prior.P.map(x=>x.text==='P 96.0 V'?{...x,x:prior.probe[0].cx,'text-anchor':'middle'}:x);
 assert.deepEqual(print.text,expected,'only P x and text alignment differ from the earlier native download');
 assert.ok(P&&gap?.every(v=>v>2),'native printed P readable between both true field strokes, in SVG viewBox px');
 await id(p,'btn-close-export-studio').click();await settle(p);assert.deepEqual(await state(p),pose);
}
try{
 assert.match(product??'',/^[0-9a-f]{40}$/);
 const d=R(fs.readFileSync(path.join(dist,'t02-build-provenance.json'),'utf8'));report.build=d;
 assert.equal(d.source,product);assert.equal(d.harness,source);assert.equal(d.run,process.env.GITHUB_RUN_ID);
 assert.equal(d.indexSha256,hash(fs.readFileSync(path.join(dist,'index.html'))));
 assert.equal(d.distSha256,hash(JSON.stringify(walk(dist))));
 ({origin,server}=await startDistServer());
 browser=await chromium.launch({headless:true});report.browser=browser.version();
 for(const [width,height,tag,paper] of [[3840,2160,'4K-projector',true],[1024,576,'compact',false]]){
  const {p,c}=await ctx({width,height});try{await phase(tag,p,()=>size(p,tag,paper));}finally{await c.close();}
 }
 const {p,c}=await ctx({width:1280,height:720});
 try{await phase('downloaded-print-target-d24',p,()=>worksheet(p));}finally{await c.close();}
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.requests,[]);
}catch(e){error??=e;report.red.push({phase:'outer',error:String(e.stack??e)});}
finally{
 if(browser)await browser.close().catch(()=>{});
 if(server)await new Promise(r=>server.close(r));
 report.status=error?'RED_PRESERVE_ACTUAL_PARTIAL':'SCOPED_ASSERTED_PENDING_VISUAL';
 fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
 if(error){console.error(error);process.exitCode=1;}
}
