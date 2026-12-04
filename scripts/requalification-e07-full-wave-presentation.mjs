import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {startDistServer} from './visual-audit.mjs';

const model='em-ac-generator-rms',preset='full-wave-rectifier-rms',dist='apps/web/dist',out='artifacts/e07-full-wave-presentation';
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
const beforeSVG={"valid":true,"size":"0 0 900 520","text":[{"x":"655.674","y":"81.367","text-anchor":"middle","font-size":"12","font-family":"Times New Roman, serif","fill":"#111827","text":"理想全波整流 · u/V"},{"x":"655.674","y":"278.027","text-anchor":"middle","font-size":"12","font-family":"Times New Roman, serif","fill":"#111827","text":"p/W · 虚线平均功率"},{"x":"459.014","y":"102.672","text-anchor":"start","font-size":"13","font-family":"Times New Roman, serif","fill":"#111827","text":"U_{\\rm rms}=8.89\\,\\mathrm V"},{"x":"852.334","y":"414.05","text-anchor":"end","font-size":"12","font-family":"Times New Roman, serif","fill":"#111827","text":"t/T = 1"},{"x":"208.272","y":"99.394","text-anchor":"middle","font-size":"12","font-family":"Times New Roman, serif","fill":"#111827","text":"B →（斜投影）"},{"x":"208.272","y":"386.19","text-anchor":"middle","font-size":"12","font-family":"Times New Roman, serif","fill":"#111827","text":"源 e = -10.54 V"}],"liveText":[{"x":"655.674","y":"81.367","text-anchor":"middle","font-size":"12","font-family":"Times New Roman, serif","fill":"#111827","text":"理想全波整流 · u/V","bbox":[606.2347412109375,70.86153411865234,705.6412811279297,83.99336624145508]},{"x":"655.674","y":"278.027","text-anchor":"middle","font-size":"12","font-family":"Times New Roman, serif","fill":"#111827","text":"p/W · 虚线平均功率","bbox":[605.013916015625,267.52154541015625,706.3342056274414,280.653377532959]},{"x":"459.014","y":"102.672","text-anchor":"start","font-size":"13","font-family":"Times New Roman, serif","fill":"#111827","text":"U_{\\rm rms}=8.89\\,\\mathrm V","bbox":[459.0140380859375,90.85334777832031,622.3136596679688,105.2983627319336]},{"x":"852.334","y":"414.05","text-anchor":"end","font-size":"12","font-family":"Times New Roman, serif","fill":"#111827","text":"t/T = 1","bbox":[819.812255859375,403.5445556640625,852.8887786865234,416.67638778686523]},{"x":"208.272","y":"99.394","text-anchor":"middle","font-size":"12","font-family":"Times New Roman, serif","fill":"#111827","text":"B →（斜投影）","bbox":[167.2350311279297,88.88853454589844,249.3089828491211,102.02036666870117]},{"x":"208.272","y":"386.19","text-anchor":"middle","font-size":"12","font-family":"Times New Roman, serif","fill":"#111827","text":"源 e = -10.54 V","bbox":[170.63084411621094,375.6845703125,246.43603515625,388.81640243530273]}],"polylines":[{"points":"459.014,178.058 461.472,175.742 463.93,173.429 466.388,171.124 468.847,168.829 471.305,166.548 473.763,164.285 476.221,162.044 478.68,159.827 481.138,157.638 483.596,155.481 486.054,153.358 488.513,151.274 490.971,149.231 493.429,147.232 495.887,145.281 498.346,143.38 500.804,141.533 503.262,139.742 505.72,138.01 508.179,136.34 510.637,134.735 513.095,133.196 515.553,131.726 518.012,130.328 520.47,129.003 522.928,127.754 525.386,126.583 527.845,125.491 530.303,124.48 532.761,123.551 535.219,122.707 537.678,121.948 540.136,121.275 542.594,120.69 545.052,120.194 547.511,119.787 549.969,119.469 552.427,119.242 554.885,119.106 557.344,119.06 559.802,119.106 562.26,119.242 564.718,119.469 567.177,119.787 569.635,120.194 572.093,120.69 574.551,121.275 577.01,121.948 579.468,122.707 581.926,123.551 584.384,124.48 586.843,125.491 589.301,126.583 591.759,127.754 594.217,129.003 596.676,130.328 599.134,131.726 601.592,133.196 604.05,134.735 606.509,136.34 608.967,138.01 611.425,139.742 613.883,141.533 616.342,143.38 618.8,145.281 621.258,147.232 623.717,149.231 626.175,151.274 628.633,153.358 631.091,155.481 633.55,157.638 636.008,159.827 638.466,162.044 640.924,164.285 643.383,166.548 645.841,168.829 648.299,171.124 650.757,173.429 653.216,175.742 655.674,178.058","fill":"none","stroke":"#111827","stroke-width":"1.5"},{"points":"459.014,386.19 461.472,386.072 463.93,385.716 466.388,385.126 468.847,384.305 471.305,383.259 473.763,381.993 476.221,380.515 478.68,378.835 481.138,376.963 483.596,374.91 486.054,372.69 488.513,370.315 490.971,367.8 493.429,365.162 495.887,362.416 498.346,359.579 500.804,356.668 503.262,353.702 505.72,350.699 508.179,347.678 510.637,344.656 513.095,341.653 515.553,338.687 518.012,335.777 520.47,332.94 522.928,330.193 525.386,327.555 527.845,325.041 530.303,322.666 532.761,320.445 535.219,318.392 537.678,316.52 540.136,314.84 542.594,313.363 545.052,312.097 547.511,311.05 549.969,310.229 552.427,309.639 554.885,309.284 557.344,309.165 559.802,309.284 562.26,309.639 564.718,310.229 567.177,311.05 569.635,312.097 572.093,313.363 574.551,314.84 577.01,316.52 579.468,318.392 581.926,320.445 584.384,322.666 586.843,325.041 589.301,327.555 591.759,330.193 594.217,332.94 596.676,335.777 599.134,338.687 601.592,341.653 604.05,344.656 606.509,347.678 608.967,350.699 611.425,353.702 613.883,356.668 616.342,359.579 618.8,362.416 621.258,365.162 623.717,367.8 626.175,370.315 628.633,372.69 631.091,374.91 633.55,376.963 636.008,378.835 638.466,380.515 640.924,381.993 643.383,383.259 645.841,384.305 648.299,385.126 650.757,385.716 653.216,386.072 655.674,386.19","fill":"none","stroke":"#111827","stroke-width":"1.5"},{"points":"655.674,178.058 658.132,175.742 660.59,173.429 663.049,171.124 665.507,168.829 667.965,166.548 670.423,164.285 672.882,162.044 675.34,159.827 677.798,157.638 680.256,155.481 682.715,153.358 685.173,151.274 687.631,149.231 690.089,147.232 692.548,145.281 695.006,143.38 697.464,141.533 699.922,139.742 702.381,138.01 704.839,136.34 707.297,134.735 709.755,133.196 712.214,131.726 714.672,130.328 717.13,129.003 719.588,127.754 722.047,126.583 724.505,125.491 726.963,124.48 729.421,123.551 731.88,122.707 734.338,121.948 736.796,121.275 739.254,120.69 741.713,120.194 744.171,119.787 746.629,119.469 749.087,119.242 751.546,119.106 754.004,119.06 756.462,119.106 758.92,119.242 761.379,119.469 763.837,119.787 766.295,120.194 768.753,120.69 771.212,121.275 773.67,121.948 776.128,122.707 778.586,123.551 781.045,124.48 783.503,125.491 785.961,126.583 788.419,127.754 790.878,129.003 793.336,130.328 795.794,131.726 798.252,133.196 800.711,134.735 803.169,136.34 805.627,138.01 808.085,139.742 810.544,141.533 813.002,143.38 815.46,145.281 817.918,147.232 820.377,149.231 822.835,151.274 825.293,153.358 827.751,155.481 830.21,157.638 832.668,159.827 835.126,162.044 837.584,164.285 840.043,166.548 842.501,168.829 844.959,171.124 847.417,173.429 849.876,175.742 852.334,178.058","fill":"none","stroke":"#111827","stroke-width":"1.5"},{"points":"655.674,386.19 658.132,386.072 660.59,385.716 663.049,385.126 665.507,384.305 667.965,383.259 670.423,381.993 672.882,380.515 675.34,378.835 677.798,376.963 680.256,374.91 682.715,372.69 685.173,370.315 687.631,367.8 690.089,365.162 692.548,362.416 695.006,359.579 697.464,356.668 699.922,353.702 702.381,350.699 704.839,347.678 707.297,344.656 709.755,341.653 712.214,338.687 714.672,335.777 717.13,332.94 719.588,330.193 722.047,327.555 724.505,325.041 726.963,322.666 729.421,320.445 731.88,318.392 734.338,316.52 736.796,314.84 739.254,313.363 741.713,312.097 744.171,311.05 746.629,310.229 749.087,309.639 751.546,309.284 754.004,309.165 756.462,309.284 758.92,309.639 761.379,310.229 763.837,311.05 766.295,312.097 768.753,313.363 771.212,314.84 773.67,316.52 776.128,318.392 778.586,320.445 781.045,322.666 783.503,325.041 785.961,327.555 788.419,330.193 790.878,332.94 793.336,335.777 795.794,338.687 798.252,341.653 800.711,344.656 803.169,347.678 805.627,350.699 808.085,353.702 810.544,356.668 813.002,359.579 815.46,362.416 817.918,365.162 820.377,367.8 822.835,370.315 825.293,372.69 827.751,374.91 830.21,376.963 832.668,378.835 835.126,380.515 837.584,381.993 840.043,383.259 842.501,384.305 844.959,385.126 847.417,385.716 849.876,386.072 852.334,386.19","fill":"none","stroke":"#111827","stroke-width":"1.5"},{"points":"158.625,173.142 257.919,173.142 257.919,343.581 158.625,343.581 158.625,173.142","fill":"none","stroke":"#111827","stroke-width":"1.5"}],"lines":[{"x1":"459.014","y1":"178.058","x2":"852.334","y2":"178.058","stroke":"#111827","stroke-width":"1.5"},{"x1":"459.014","y1":"386.19","x2":"852.334","y2":"386.19","stroke":"#111827","stroke-width":"1.5"},{"x1":"459.014","y1":"347.678","x2":"852.334","y2":"347.678","stroke":"#111827","stroke-width":"1.5","stroke-dasharray":"5,4"},{"x1":"82.082","y1":"132.171","x2":"339.379","y2":"132.171","stroke":"#111827","stroke-width":"1.8","marker-end":"url(#pf-arrow)"}],"livePolylines":[{"points":"459.014,178.058 461.472,175.742 463.93,173.429 466.388,171.124 468.847,168.829 471.305,166.548 473.763,164.285 476.221,162.044 478.68,159.827 481.138,157.638 483.596,155.481 486.054,153.358 488.513,151.274 490.971,149.231 493.429,147.232 495.887,145.281 498.346,143.38 500.804,141.533 503.262,139.742 505.72,138.01 508.179,136.34 510.637,134.735 513.095,133.196 515.553,131.726 518.012,130.328 520.47,129.003 522.928,127.754 525.386,126.583 527.845,125.491 530.303,124.48 532.761,123.551 535.219,122.707 537.678,121.948 540.136,121.275 542.594,120.69 545.052,120.194 547.511,119.787 549.969,119.469 552.427,119.242 554.885,119.106 557.344,119.06 559.802,119.106 562.26,119.242 564.718,119.469 567.177,119.787 569.635,120.194 572.093,120.69 574.551,121.275 577.01,121.948 579.468,122.707 581.926,123.551 584.384,124.48 586.843,125.491 589.301,126.583 591.759,127.754 594.217,129.003 596.676,130.328 599.134,131.726 601.592,133.196 604.05,134.735 606.509,136.34 608.967,138.01 611.425,139.742 613.883,141.533 616.342,143.38 618.8,145.281 621.258,147.232 623.717,149.231 626.175,151.274 628.633,153.358 631.091,155.481 633.55,157.638 636.008,159.827 638.466,162.044 640.924,164.285 643.383,166.548 645.841,168.829 648.299,171.124 650.757,173.429 653.216,175.742 655.674,178.058","fill":"none","stroke":"#111827","stroke-width":"1.5"},{"points":"459.014,386.19 461.472,386.072 463.93,385.716 466.388,385.126 468.847,384.305 471.305,383.259 473.763,381.993 476.221,380.515 478.68,378.835 481.138,376.963 483.596,374.91 486.054,372.69 488.513,370.315 490.971,367.8 493.429,365.162 495.887,362.416 498.346,359.579 500.804,356.668 503.262,353.702 505.72,350.699 508.179,347.678 510.637,344.656 513.095,341.653 515.553,338.687 518.012,335.777 520.47,332.94 522.928,330.193 525.386,327.555 527.845,325.041 530.303,322.666 532.761,320.445 535.219,318.392 537.678,316.52 540.136,314.84 542.594,313.363 545.052,312.097 547.511,311.05 549.969,310.229 552.427,309.639 554.885,309.284 557.344,309.165 559.802,309.284 562.26,309.639 564.718,310.229 567.177,311.05 569.635,312.097 572.093,313.363 574.551,314.84 577.01,316.52 579.468,318.392 581.926,320.445 584.384,322.666 586.843,325.041 589.301,327.555 591.759,330.193 594.217,332.94 596.676,335.777 599.134,338.687 601.592,341.653 604.05,344.656 606.509,347.678 608.967,350.699 611.425,353.702 613.883,356.668 616.342,359.579 618.8,362.416 621.258,365.162 623.717,367.8 626.175,370.315 628.633,372.69 631.091,374.91 633.55,376.963 636.008,378.835 638.466,380.515 640.924,381.993 643.383,383.259 645.841,384.305 648.299,385.126 650.757,385.716 653.216,386.072 655.674,386.19","fill":"none","stroke":"#111827","stroke-width":"1.5"},{"points":"655.674,178.058 658.132,175.742 660.59,173.429 663.049,171.124 665.507,168.829 667.965,166.548 670.423,164.285 672.882,162.044 675.34,159.827 677.798,157.638 680.256,155.481 682.715,153.358 685.173,151.274 687.631,149.231 690.089,147.232 692.548,145.281 695.006,143.38 697.464,141.533 699.922,139.742 702.381,138.01 704.839,136.34 707.297,134.735 709.755,133.196 712.214,131.726 714.672,130.328 717.13,129.003 719.588,127.754 722.047,126.583 724.505,125.491 726.963,124.48 729.421,123.551 731.88,122.707 734.338,121.948 736.796,121.275 739.254,120.69 741.713,120.194 744.171,119.787 746.629,119.469 749.087,119.242 751.546,119.106 754.004,119.06 756.462,119.106 758.92,119.242 761.379,119.469 763.837,119.787 766.295,120.194 768.753,120.69 771.212,121.275 773.67,121.948 776.128,122.707 778.586,123.551 781.045,124.48 783.503,125.491 785.961,126.583 788.419,127.754 790.878,129.003 793.336,130.328 795.794,131.726 798.252,133.196 800.711,134.735 803.169,136.34 805.627,138.01 808.085,139.742 810.544,141.533 813.002,143.38 815.46,145.281 817.918,147.232 820.377,149.231 822.835,151.274 825.293,153.358 827.751,155.481 830.21,157.638 832.668,159.827 835.126,162.044 837.584,164.285 840.043,166.548 842.501,168.829 844.959,171.124 847.417,173.429 849.876,175.742 852.334,178.058","fill":"none","stroke":"#111827","stroke-width":"1.5"},{"points":"655.674,386.19 658.132,386.072 660.59,385.716 663.049,385.126 665.507,384.305 667.965,383.259 670.423,381.993 672.882,380.515 675.34,378.835 677.798,376.963 680.256,374.91 682.715,372.69 685.173,370.315 687.631,367.8 690.089,365.162 692.548,362.416 695.006,359.579 697.464,356.668 699.922,353.702 702.381,350.699 704.839,347.678 707.297,344.656 709.755,341.653 712.214,338.687 714.672,335.777 717.13,332.94 719.588,330.193 722.047,327.555 724.505,325.041 726.963,322.666 729.421,320.445 731.88,318.392 734.338,316.52 736.796,314.84 739.254,313.363 741.713,312.097 744.171,311.05 746.629,310.229 749.087,309.639 751.546,309.284 754.004,309.165 756.462,309.284 758.92,309.639 761.379,310.229 763.837,311.05 766.295,312.097 768.753,313.363 771.212,314.84 773.67,316.52 776.128,318.392 778.586,320.445 781.045,322.666 783.503,325.041 785.961,327.555 788.419,330.193 790.878,332.94 793.336,335.777 795.794,338.687 798.252,341.653 800.711,344.656 803.169,347.678 805.627,350.699 808.085,353.702 810.544,356.668 813.002,359.579 815.46,362.416 817.918,365.162 820.377,367.8 822.835,370.315 825.293,372.69 827.751,374.91 830.21,376.963 832.668,378.835 835.126,380.515 837.584,381.993 840.043,383.259 842.501,384.305 844.959,385.126 847.417,385.716 849.876,386.072 852.334,386.19","fill":"none","stroke":"#111827","stroke-width":"1.5"},{"points":"158.625,173.142 257.919,173.142 257.919,343.581 158.625,343.581 158.625,173.142","fill":"none","stroke":"#111827","stroke-width":"1.5"}]};
function law(rows) {
 assert.ok(rows.some(s=>s.includes('u=\\left|e\\right|')&&s.includes('T_u=\\tfrac{T}{2}')),
   'actual visible full-wave law and finite half period: '+JSON.stringify(rows));
}
function lesson(d){
 const graph=renderFacts(d),rows=graph.labels;
 const voltage=rows.find(x=>x.s.startsWith('u / V')),time=rows.find(x=>x.s.startsWith('t/T'));
 assert.ok(voltage?.s.includes('0–12.6')&&!voltage.s.includes('±'));
 assert.ok(time?.s.includes('源 T=0.50 s')&&time.s.includes('Tᵤ=0.25 s'));
 return graph;
}
async function ordinary(p,tag,proj){
 const init=await open(p);
 if(proj){
  const tools=by(p,'btn-tools-menu');await tools.click();await by(p,'btn-theme').click();
  await p.waitForFunction(()=>document.documentElement.dataset.theme==='projector');
  if(await by(p,'tools-menu').isVisible())await tools.click();
 }
 await settle(p);
 const row=(report.ordinary??={})[tag]={};
 for(const mode of ['workbench','ordinary-direct']){
  if(mode==='ordinary-direct'){await by(p,'btn-fullscreen-speech').click();await settle(p);}
  const raw=await read(p),file=await photo(p,tag+'-'+mode+'-updated'),facts=lesson(raw);
  const formulas=await notes(p,mode==='workbench'?'[data-testid=formula-card]':'[data-testid=fullscreen-formula]');
  const fonts=facts.labels.map(x=>[x.s,Number(x.font.match(/([0-9]+)px/)?.[1])]);
  const boxes=facts.labels.map(x=>[x.s,x.box.map((t,i)=>t+(i%2?raw.canvas.y:raw.canvas.x))]);
  const outside=boxes.filter(([,b])=>b[0]<0||b[1]<0||b[2]>p.viewportSize().width||b[3]>p.viewportSize().height);
  const mutual=boxes.flatMap(([a,b],i)=>boxes.slice(i+1).filter(([,q])=>overlap(b,q)>3).map(([n,q])=>[a,n,b,q]));
  row[mode]={raw,file,facts,formulas,fonts,boxes,outside,mutual};
  law(formulas);assert.deepEqual(raw.state,init);assert.deepEqual(facts.barCollisions,[]);
  assert.deepEqual(outside,[]);assert.deepEqual(mutual,[]);
  if(proj){assert.ok(fonts.every(k=>k[1]>=20),'real 4K semantic ink must be at least 20px');}
  else {assert.deepEqual(fonts.map(k=>k[1]),[13,13,13,14,13,13,11]);}
  assert.ok(fonts.some(x=>x[0]==='中性面 · 线圈平面 ⟂ B · e=0'));
 }
 if(await by(p,'btn-exit-fullscreen-speech').isVisible()){await by(p,'btn-exit-fullscreen-speech').click();await settle(p);assert.deepEqual(await state(p),init);}
}
async function nearOnce(p){
 await open(p);
 const speed=p.getByLabel('播放倍速');await speed.selectOption('0.1');assert.equal(await speed.inputValue(),'0.1');
 await play(p).click();await wait(p,.0033);await play(p).click();await settle(p);
 const n=await read(p),formula=await notes(p,'[data-testid=formula-card]'),file=await photo(p,'updated-near-not-exact-neutral');
 report.near={n,formula,file,facts:lesson(n)};
 assert.ok(n.state.t>0&&n.state.t<=.00834&&Math.abs(n.state.fluxWb)<.1&&Math.abs(n.state.sourceEmfV)>.6);
 assert.ok(n.labels.some(x=>x.s==='近中性面 · |Φ|≈BS · e≈0'));
 law(formula);await by(p,'topbar').getByTestId('btn-reset').click();await settle(p);near((await state(p)).t,0,1e-9,'real Reset after a single near-phase probe');
}
async function sheet(p){
 await open(p);const st=by(p,'topbar').getByTestId('btn-step');
 for(let i=0;i<20;i++)await st.click();await settle(p);const q=stock(await state(p));near(q.t,1/3,1e-9,'exact held negative phase fixture');
 await by(p,'btn-export-studio').click();const preview=by(p,'svg-preview-box');await preview.locator('svg').waitFor({state:'visible'});
 const ready=p.waitForEvent('download');await by(p,'btn-download-svg').click();const dl=await ready;assert.equal(await dl.failure(),null);
 const name='full-wave-readable-native-worksheet.svg';await dl.saveAs(path.join(out,name));const data=fs.readFileSync(path.join(out,name));
 const native=await preview.evaluate((host,raw)=>{
  const source=new DOMParser().parseFromString(raw,'image/svg+xml').documentElement,live=host.querySelector('svg');
  const att=n=>Object.fromEntries([...n.attributes].map(x=>[x.name,x.value]));
  const ask=(x,tag)=>[...x.children].filter(y=>y.localName===tag);
  const items=(x,tag)=>ask(x,tag).map(n=>att(n));
  return {valid:source.localName==='svg'&&!source.querySelector('parsererror,script,image,foreignObject'),size:source.getAttribute('viewBox'),
   lines:items(source,'line'),polylines:items(source,'polyline'),livePolylines:items(live,'polyline'),
   text:ask(source,'text').map(n=>({...att(n),text:n.textContent})),
   drawn:ask(live,'text').map(n=>{const b=n.getBBox();return {text:n.textContent,bbox:[b.x,b.y,b.x+b.width,b.y+b.height]};})};
 },data.toString('utf8'));
 const file=await photo(p,'updated-true-worksheet-readable-rms',preview);
 const label=native.drawn.find(x=>x.text==='Uᵣₘₛ = 8.89 V');
 report.svg={name,file,sha256:hash(data),bytes:data.length,state:q,native,beforeSHA:'221fa381a621f75c8d15ffba2b3adb8acd3e328a436c2d5fbb4f36233a0eb107'};
 assert.ok(native.valid&&label);assert.equal(native.size,beforeSVG.size);assert.deepEqual(native.lines,beforeSVG.lines);
 assert.deepEqual(native.polylines,native.livePolylines);
 assert.deepEqual(native.polylines.slice(0,4),beforeSVG.polylines.slice(0,4),'unchanged exact load and heat physical raster geometries across the two actual held source phases');
 assert.deepEqual(native.text,beforeSVG.text.map(x=>{
  if(x.text.startsWith('U_{'))return {...x,text:'Uᵣₘₛ = 8.89 V'};
  if(x.text.startsWith('源 e'))return {...x,text:'源 e = '+q.sourceEmfV.toFixed(2)+' V'};
  return x;
 }));
 const points=native.polylines[0].points.trim().split(/\s+/).map(x=>x.split(',').map(Number));
 const y=Math.min(...points.map(x=>x[1]));
 report.svg.actualInkToWaveCrestPx=y-label.bbox[3];
 assert.ok(report.svg.actualInkToWaveCrestPx>3,'real printed RMS vertical clearance from first waveform crest');
 await by(p,'btn-close-export-studio').click();await settle(p);assert.deepEqual(await state(p),q);report.svg.returnExact=true;
}
async function fileNew(p){
 const init=await open(p,true),b=fs.readFileSync(path.join(out,model+'.html')),tile=p.locator('[data-formula-id=ac-rms-eq]');
 await tile.scrollIntoViewIfNeeded();await settle(p);
 const formulas=await notes(p,'[data-formula-id]'),paint=await read(p,true),img=await photo(p,'file-updated-only-teaching-law-and-axis');
 report.file={scheme:'file:',bytes:b.length,sha256:hash(b),init,formulas,paint,img};
 law(formulas);
 assert.ok(paint.labels.some(x=>x.s.includes('0–12.6'))&&paint.labels.some(x=>x.s.includes('Tᵤ=0.25 s')));
 assert.ok(paint.labels.some(x=>x.s==='中性面 · 线圈平面 ⟂ B · e=0'));
 // The unmodified old positive real file already covered all Step, negative load and Reset behaviour.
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
  try{await phase('true-file-updated-captions-only',p,()=>fileNew(p));}finally{await c.close();}
 }else{
  for(const [w,h,tag,proj] of [[1024,576,'compact',false],[3840,2160,'4K',true]]){
   const {p,c}=await context({width:w,height:h});
   try{await phase(tag+'-affected-ordinary-ink-and-formula',p,()=>ordinary(p,tag,proj));}finally{await c.close();}
  }
  const n=await context({width:1280,height:720});
  try{await phase('actual-short-near-label-only',n.p,()=>nearOnce(n.p));}finally{await n.c.close();}
  const q=await context({width:1280,height:720});
  try{await phase('actual-readable-full-wave-SVG',q.p,()=>sheet(q.p));}finally{await q.c.close();}
 }
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.requests,[]);
}catch(e){err??=e;report.red.push({name:'outer',error:String(e.stack??e)});}
finally{
 if(browser)await browser.close().catch(()=>{});if(server)await new Promise(r=>server.close(r));
 report.status=err?'RED_PRESERVE_ACTUAL_PARTIAL':'SCOPED_ASSERTED_PENDING_ORIGINAL_REVIEW';
 fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
 if(err){console.error(err);process.exitCode=1;}
}
