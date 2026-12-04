import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const model='em-induction-double-rod',preset='unequal-double-rod-momentum',dist='apps/web/dist',out='artifacts/e04-unequal-presentation';
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),
 product=process.env.PHYSFORGE_PRODUCT_SHA,scope=process.env.PHYSFORGE_E04_UNEQUAL_SCOPE??'web';
const H=b=>createHash('sha256').update(b).digest('hex');
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
 const f=path.join(d,e.name);return e.isDirectory()?walk(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),H(fs.readFileSync(f))]];
});
const report={model,preset,source,product,scope,status:'PENDING',phases:{},red:[],holds:[],originals:{},requests:[],errors:[]};
fs.mkdirSync(out,{recursive:true});
let browser,server,origin,error;
const id=(p,k)=>p.getByTestId(k),settle=p=>p.evaluate(async()=>{await document.fonts.ready;for(let i=0;i<3;i++)await new Promise(requestAnimationFrame);});
const near=(a,b,t,k)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=t,k+': '+a+' v '+b);
const R=JSON.parse,canvas=(p,file=false)=>id(p,file?'sf-canvas':'simulation-canvas');
function physics(s){
 assert.equal(s.rodMode,'double');assert.equal(s.railWidth,1.2);assert.equal(s.railWidth2,.6);assert.equal(s.magneticB,1.5);
 const D=1.2*s.v1-.6*s.v2,wp=2*.6*s.v1+1.2*s.v2,total=2*s.v1+s.v2;
 near(D,4.8*Math.exp(-.972*s.t),1e-9,'current exact stock weighted difference');near(wp,4.8,1e-9,'weighted moment');
 near(s.current,1.5/2.5*D,1e-9,'actual passive signed current');
 return {D,weightedMomentum:wp,ordinaryMomentum:total};
}
const state=async(p,f=false)=>R(await canvas(p,f).getAttribute('data-induction-rendered'));
const read=(p,f=false)=>p.evaluate(f=>window.__e04Shot(f?'sf-canvas':'simulation-canvas'),f);
const tex=(p,loc)=>p.locator(loc).evaluateAll(els=>els.flatMap(a=>[...a.querySelectorAll('annotation')].map(v=>v.textContent)));
const overlap=(a,b)=>Math.max(0,Math.min(a[2],b[2])-Math.max(a[0],b[0]))*Math.max(0,Math.min(a[3],b[3])-Math.max(a[1],b[1]));
const gut=(a,b)=>Math.max(a[0]-b[2],b[0]-a[2],a[1]-b[3],b[1]-a[3]);
async function photo(p,name,node){
 const f=name+'.png',cfg={path:path.join(out,f),timeout:9500},b=node?await node.screenshot(cfg):await p.screenshot(cfg);
 report.originals[f]={sha:H(b),bytes:b.length,viewport:p.viewportSize(),kind:node?'actual browser selected native locator':'actual browser viewport native original'};return f;
}
async function phase(k,p,fn){
 try{await fn();report.phases[k]='SCOPED_ASSERTED_AWAITING_ORIGINAL_REVIEW';}
 catch(e){error??=e;report.phases[k]='RED';report.red.push({k,error:String(e.stack??e)});if(p&&!p.isClosed())await photo(p,'stopped-'+k).catch(()=>{});}
}
function painter(){
 const proto=CanvasRenderingContext2D.prototype,cs=new WeakMap(),tag='__e04Plot';
 const main=c=>['simulation-canvas','sf-canvas'].includes(c.canvas?.dataset?.testid);
 const plot=c=>Boolean(c.canvas?.closest('[data-testid=uplot-container],[data-testid=sf-uplot]'));
 const newF=()=>({path:[],rect:null,rods:[],lines:[],marks:[],labels:[],plot:[],ticks:[]});
 const f=c=>{if(!cs.has(c.canvas))cs.set(c.canvas,newF());return cs.get(c.canvas);};
 const css=(c,x,y)=>{const m=c.getTransform(),r=c.canvas.getBoundingClientRect();return [(m.a*x+m.c*y+m.e)*r.width/c.canvas.width,(m.b*x+m.d*y+m.f)*r.height/c.canvas.height];};
 for(const k of ['clearRect','fillRect']){
  const orig=proto[k];proto[k]=function(x,y,w,h){
   const m=this.getTransform();
   if((main(this)||plot(this))&&x===0&&y===0&&w*m.a>=this.canvas.width-2&&h*m.d>=this.canvas.height-2)cs.set(this.canvas,newF());
   return orig.apply(this,arguments);
  };
 }
 const bp=proto.beginPath;proto.beginPath=function(){if(main(this)){const a=f(this);a.path=[];a.rect=null;}return bp.apply(this,arguments);};
 for(const k of ['moveTo','lineTo']){
  const orig=proto[k];proto[k]=function(x,y){if(main(this))f(this).path.push(css(this,x,y));return orig.apply(this,arguments);};
 }
 const rr=proto.roundRect;proto.roundRect=function(x,y,w,h,r){
  if(main(this)&&w>=9.5&&w<15&&h>w)f(this).rect=[...css(this,x,y),...css(this,x+w,y+h)];
  return rr.apply(this,arguments);
 };
 const ff=proto.fill;proto.fill=function(){
  if(main(this)&&f(this).rect&&this.fillStyle instanceof CanvasGradient)f(this).rods.push(f(this).rect);
  return ff.apply(this,arguments);
 };
 const tx=proto.fillText;proto.fillText=function(text,x,y){
  if(main(this)||plot(this)){
   const a=this.measureText(text),lo=css(this,x-a.actualBoundingBoxLeft,y-a.actualBoundingBoxAscent),hi=css(this,x+a.actualBoundingBoxRight,y+a.actualBoundingBoxDescent);
   (main(this)?f(this).labels:f(this).ticks).push({text,font:this.font,color:this.fillStyle,box:[...lo,...hi]});
  }return tx.apply(this,arguments);
 };
 const Old=window.Path2D;
 window.Path2D=class P extends Old{
  constructor(...args){super(...args);this[tag]=args[0]?.[tag]?.slice()??[];}
  moveTo(x,y){this[tag]?.push([x,y]);return super.moveTo(x,y);}
  lineTo(x,y){this[tag]?.push([x,y]);return super.lineTo(x,y);}
 };
 const st=proto.stroke;proto.stroke=function(q){
  if(main(this)){
   const obj=f(this),zs=obj.path;
   if(zs.length===2)obj.lines.push({p:zs.slice(),width:this.lineWidth,color:this.strokeStyle});
   if(zs.length===4&&Math.abs(this.lineWidth-1.4)<.02){
    const [[x,y],[a,b],[c,d],[e,g]]=zs;
    if(Math.abs(a-x-8)<.15&&Math.abs(b-y-8)<.15&&Math.abs(c-a)<.15&&Math.abs(d-y)<.15&&Math.abs(e-x)<.15&&Math.abs(g-b)<.15)
     obj.marks.push({box:[x-.7,y-.7,a+.7,b+.7],diagonals:zs.slice(),color:this.strokeStyle});
   }
  }
  if(plot(this)&&q?.[tag]?.length>=4)f(this).plot.push({p:q[tag].map(([x,y])=>css(this,x,y)),color:this.strokeStyle});
  return st.apply(this,arguments);
 };
 window.__e04Shot=(k)=>{
  const d=document.querySelector('[data-testid="'+k+'"]'),p=d.getBoundingClientRect(),a=cs.get(d)??newF(),file=k==='sf-canvas';
  const pl=document.querySelector('[data-testid="'+(file?'sf-uplot':'uplot-container')+'"] canvas'),q=pl&&cs.get(pl);
  const chrome=['right-control-panel','floating-scope-dock','fullscreen-formula','fullscreen-title','fullscreen-controls','story-hud'].flatMap(k=>{
   const r=document.querySelector('[data-testid="'+k+'"]')?.getBoundingClientRect();return r?.width&&r?.height?[{key:k,box:[r.left,r.top,r.right,r.bottom]}]:[];
  });
  return {s:JSON.parse(d.dataset.inductionRendered??'null'),v:JSON.parse(d.dataset.inductionView??'null'),canvas:[p.x,p.y,p.width,p.height,d.width,d.height],chrome,
   rods:a.rods.slice(-6),labels:a.labels.slice(-35),lines:a.lines.slice(-140),marks:a.marks.slice(-25),
   plot:q?{lines:q.plot.slice(-16),ticks:q.ticks.slice(-45)}:null};
 };
}
async function context(w=1280,h=720,file=false){
 const c=await browser.newContext({viewport:{width:w,height:h},deviceScaleFactor:1,locale:'zh-CN',offline:file,serviceWorkers:'block',acceptDownloads:true});
 await c.addInitScript(painter);const p=await c.newPage();p.setDefaultTimeout(12000);
 p.on('pageerror',e=>report.errors.push({file,message:e.message}));
 p.on('request',r=>{if(/^https?:/.test(r.url())&&(file||!r.url().startsWith(origin+'/')))report.requests.push(r.url());});
 return {p,c};
}
async function open(p,f=false){
 if(f){
  await p.goto(pathToFileURL(path.resolve(out,model+'.html')).href,{waitUntil:'domcontentloaded'});
  assert.equal(new URL(p.url()).protocol,'file:');
  const tag=p.locator('[data-preset-id="'+preset+'"]');await tag.scrollIntoViewIfNeeded();await tag.click();
 }else{
  await p.goto(origin+'/PhysForge/?model='+model,{waitUntil:'domcontentloaded'});
  await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
  await id(p,'preset-select').selectOption(preset);
  const dock=id(p,'btn-expand-oscilloscope');if(await dock.isVisible())await dock.click();
 }
 await p.waitForFunction(k=>{
  const s=JSON.parse(document.querySelector('[data-testid="'+k+'"]')?.dataset.inductionRendered??'null');
  return s?.t===0&&s.rodMode==='double'&&s.railWidth===1.2&&s.railWidth2===.6&&s.v1===4&&s.v2===0;
 },f?'sf-canvas':'simulation-canvas');await settle(p);
 const x=await state(p,f);physics(x);return x;
}
function shape(z){
 const s=z.s,v=z.v,k=.24*Math.min(v.width,v.height)*v.scale;
 const rods=z.rods.map(r=>({box:r,worldH:(r[3]-r[1]-24)/k,x:(r[0]+r[2])/2}));
 const l1=rods.find(r=>Math.abs(r.worldH-1.2)<.002),l2=rods.find(r=>Math.abs(r.worldH-.6)<.002);
 assert.ok(l1&&l2,'actual two painted metal rods, corrected for 12px caps at each end');
 near(l1.x-l2.x,(s.x1-s.x2)*k,.04,'real rod separation uses same world positions, not a mock');
 const note=z.labels.find(v=>v.text==='不同杆长 · 连接线为示意');
 assert.ok(note,'actual schematic connector explicitly labeled');
 const force=z.labels.filter(q=>/^F安(?:₂)?\s*=/.test(q.text)),m=z.marks;
 const current=z.labels.find(q=>/^I\s*=/.test(q.text));
 assert.ok(force.length===2&&current&&m.length===21,'two real force labels, physical current and 21 fixed field symbols');
 const whole=[note,current,...force].map(a=>({text:a.text,font:a.font,box:a.box,minMarkGap:Math.min(...m.map(b=>gut(a.box,b.box))),
  areaCrossContact:m.reduce((q,b)=>q+overlap(a.box,b.box),0)}));
 return {l1,l2,k,labels:whole,marks:m.length,fieldMarkerInk:m,paintedActiveCurrent:z.lines.filter(t=>Math.abs(t.width-3.6)<.01),
  positions:physics(s)};
}
async function worksheet(p){
 const held=await state(p);await id(p,'btn-export-studio').click();const preview=id(p,'svg-preview-box');await preview.locator('svg').waitFor({state:'visible'});
 const x=p.waitForEvent('download');await id(p,'btn-download-svg').click();const got=await x;assert.equal(await got.failure(),null);
 const name='native-unequal-two-rods-held.svg';await got.saveAs(path.join(out,name));const bytes=fs.readFileSync(path.join(out,name));
 const v=await preview.evaluate((d,r)=>{
  const root=new DOMParser().parseFromString(r,'image/svg+xml').documentElement,live=d.querySelector('svg');
  const att=n=>Object.fromEntries([...n.attributes].map(a=>[a.name,a.value]));
  const own=(x,k)=>[...x.children].filter(q=>q.localName===k);
  return {valid:root.localName==='svg'&&!root.querySelector('image,parsererror,script,foreignObject'),viewBox:root.getAttribute('viewBox'),
   lines:own(root,'line').map(att),live:own(live,'line').map(att),text:own(root,'text').map(n=>({...att(n),text:n.textContent})),
   airInk:own(live,'text').map(n=>{const q=n.getBBox();return {s:n.textContent,b:[q.x,q.y,q.x+q.width,q.y+q.height]};})};
 },bytes.toString('utf8'));
 const f=await photo(p,'actual-native-unequal-worksheet',preview);
 report.svg={held,name,file:f,bytes:bytes.length,sha:H(bytes),v};
 assert.ok(v.valid&&v.text.some(t=>t.text==='不同杆长 · 连接线为示意'));assert.deepEqual(v.lines,v.live);
 const rods=v.lines.filter(l=>l.x1===l.x2&&Number(l['stroke-width'])===3).map(l=>({x:Number(l.x1),h:Math.abs(l.y1-l.y2),ys:[+l.y1,+l.y2]})).sort((a,b)=>b.h-a.h);
 const rails=v.lines.filter(l=>Number(l['stroke-width'])===2&&!l['marker-end']);
 const arrows=v.lines.filter(l=>l['marker-end']&&l.x1===l.x2),a=arrows.find(l=>Math.abs(l.x1-rods[0]?.x)<.002),b=arrows.find(l=>Math.abs(l.x1-rods[1]?.x)<.002);
 assert.equal(rods.length,2);assert.equal(rails.length,6);near(rods[0].h/rods[1].h,2,1e-4,'actual exported unequal rods are 2:1');
 assert.ok(a&&b&&+a.y1>+a.y2&&+b.y1<+b.y2,'actual current arrow on rod1 upward and rod2 downward in actual screen coordinates');
 report.svg.parts={rods,rails,arrows:[a,b]};
 const field=v.lines.filter(k=>Number(k['stroke-width'])===1.2&&!k['marker-end']),
  size=field.map(k=>[Math.abs(+k.x1-k.x2),Math.abs(+k.y1-k.y2)]);
 report.svg.field={centers:field.filter((_,i)=>i%2===0).map(k=>[(+k.x1+ +k.x2)/2,(+k.y1+ +k.y2)/2]),size};
 assert.equal(field.length,42,'21 physical field marks and two printed strokes per mark');
 assert.ok(size.every(([dx,dy])=>dx>=7.5&&dy>=7.5), 'the projected printed field crosses are genuinely visible');
 for(let i=0;i<field.length;i+=2){
  const d=field[i],e=field[i+1];
  assert.equal(+d.x1,+e.x1);assert.equal(+d.x2,+e.x2);assert.equal(+d.y1,+e.y2);assert.equal(+d.y2,+e.y1);
  assert.ok((+d.y1- +d.y2)*(+e.y1- +e.y2)<0);
 }

 await id(p,'btn-close-export-studio').click();await settle(p);assert.deepEqual(await state(p),held);report.svg.returnExact=true;
}

const weightedSymbol=x=>x.includes('m_1L_2v_1+m_2L_1v_2')&&x.includes('\\mathrm{const}');
const weightedValue=x=>x.includes('4.800\\,\\mathrm{kg}\\cdot\\mathrm{m}^2/\\mathrm{s}');
const forceChecks=g=>g.labels.filter(x=>/^F安/.test(x.text)).every(x=>x.minMarkGap>=3&&x.areaCrossContact===0);
async function formulaRects(p,sel){
 return p.locator(sel).evaluateAll(es=>es.flatMap(e=>[...e.querySelectorAll('.katex')].map(k=>{
  const sel=k.querySelector('.katex-html'),tex=k.querySelector('annotation')?.textContent??'';
  const go=(x)=>{const r=x.getBoundingClientRect();return [r.left,r.top,r.right,r.bottom];};
  const clips=[];
  for(let n=sel?.parentElement;n;n=n.parentElement){
   const q=getComputedStyle(n);if(/auto|hidden|scroll|clip/.test(q.overflowX+q.overflowY)){
    clips.push({className:typeof n.className==='string'?n.className:'',rect:go(n),x:q.overflowX,y:q.overflowY});
   }
  }
  return {tex,ink:sel?go(sel):null,shown:Boolean(sel&&sel.getBoundingClientRect().width>0),clips};
 })));
}
async function compact(p){
 await open(p);
 const b=id(p,'btn-toggle-formula-values');await b.waitFor({state:'visible'});
 if(await b.getAttribute('aria-pressed')!=='true')await b.click();
 const ss='[data-testid=formula-card]';
 const find=(x)=>p.locator(ss+' .katex').filter({has:p.locator('annotation').filter({hasText:x})}).first();
 await find('4.800').locator('.katex-html').scrollIntoViewIfNeeded();await settle(p);
 const val=await formulaRects(p,ss),drawing=await read(p),g=shape(drawing);
 const f=await photo(p,'compact-live-weighted-momentum');
 (report.present??={}).compact={state:drawing.s,draw:g,formula:val,file:f};
 assert.ok(val.some(x=>x.shown&&weightedSymbol(x.tex)));assert.ok(val.some(x=>x.shown&&weightedValue(x.tex)));
 assert.ok(forceChecks(g));
 // The previously missing equation must actually have ink, not only accessible MathML.
 const numeric=val.find(x=>weightedValue(x.tex));const sym=val.find(x=>weightedSymbol(x.tex));
 for(const q of [numeric,sym]){
  assert.ok(q.ink[0]>=0&&q.ink[2]<=1024&&q.ink[1]>=0&&q.ink[3]<=576,'actual weighted ink in compact viewport');
  assert.ok(q.clips.every(c=>!(/auto|hidden|scroll|clip/.test(c.x))||q.ink[0]>=c.rect[0]-1&&q.ink[2]<=c.rect[2]+1),'actual weighted ink horizontally clear');
 }
 await p.evaluate(()=>{window.__unequalCondition=[];document.addEventListener('input',e=>{
  if(e.target.matches('[data-testid=param-slider-externalForce]'))window.__unequalCondition.push({trust:e.isTrusted,value:Number(e.target.value)});
 },true);});
 const fsl=id(p,'param-slider-externalForce');await fsl.press('ArrowRight');
 await p.waitForFunction(()=>Number(document.querySelector('[data-testid=param-slider-externalForce]')?.value)>0);await settle(p);
 const neg=await formulaRects(p,ss),trace=await p.evaluate(()=>window.__unequalCondition);
 report.present.conditionNegative={trace,formula:neg,force:await id(p,'param-value-externalForce').textContent(),file:await photo(p,'compact-forced-guard-negative')};
 assert.ok(trace.some(x=>x.trust&&x.value>0));
 assert.ok(neg.some(x=>x.tex.includes('mathcal{E}'))&&!neg.some(x=>weightedSymbol(x.tex)||weightedValue(x.tex)),'other formulas remain; no conservation claim under nonzero actual force');
}
async function held(p){
 await open(p);
 // Same held raster state as R1 for this changed label/print, not a motion run.
 const step=id(p,'topbar').getByTestId('btn-step');
 for(let i=0;i<8;i++)await step.click();
 await settle(p);const d=await read(p),g=shape(d);
 near(d.s.t,8/60,1e-8,'matching held frame for changed labels and worksheet');
 const f=await photo(p,'held-force-label-clearance');
 (report.present??={}).held={d,g,f};assert.ok(forceChecks(g),'no actual cross-strike on either held force label');
}
async function wide(p){
 const before=await open(p);const m=id(p,'btn-tools-menu');await m.click();await id(p,'btn-theme').click();
 await p.waitForFunction(()=>document.documentElement.dataset.theme==='projector');if(await id(p,'tools-menu').isVisible())await m.click();
 await id(p,'btn-fullscreen-speech').click();await settle(p);
 const d=await read(p),g=shape(d),f=await photo(p,'4K-projector-force-label-clearance');
 (report.present??={}).wide={d,g,f,formula:await formulaRects(p,'[data-testid=fullscreen-formula]')};
 assert.deepEqual(d.s,before);assert.ok(forceChecks(g),'no actual projector cross-strike on either force label');
 assert.ok(report.present.wide.formula.some(x=>x.shown&&weightedSymbol(x.tex)),'weighted invariant visible on direct projector formula card');
}
async function fileNew(p){
 const before=await open(p,true),html=fs.readFileSync(path.join(out,model+'.html'));
 const sel='[data-formula-id=unequal-rod-weighted-momentum]',node=p.locator(sel);
 await node.waitFor({state:'visible'});await node.scrollIntoViewIfNeeded();await settle(p);
 const k=await formulaRects(p,sel),label=await node.innerText(),online=await p.evaluate(()=>navigator.onLine);
 report.file={html:[html.length,H(html)],scheme:new URL(p.url()).protocol,online,label,initial:k,initialState:before,
  start:await photo(p,'true-file-new-weighted-formula')};
 assert.equal(online,false);assert.equal(report.file.scheme,'file:');
 assert.match(label,/m₁L₂v₁\+m₂L₁v₂/);
 assert.ok(k.some(x=>x.shown&&weightedValue(x.tex)));
 await p.getByRole('button',{name:'单步',exact:true}).click();
 await p.waitForFunction(()=>Math.abs(JSON.parse(document.querySelector('[data-testid=sf-canvas]')?.dataset.inductionRendered??'null')?.t-1/60)<1e-8);
 await node.scrollIntoViewIfNeeded();await settle(p);
 const x=await state(p,true),v=await formulaRects(p,sel),all=await tex(p,'[data-formula-id]');
 report.file.step={state:x,weighted:physics(x),v,all,original:await photo(p,'true-file-weighted-value-after-step')};
 assert.ok(v.some(t=>t.shown&&weightedValue(t.tex))&&x.v1<before.v1);
 // The sign/real-time Faraday terms in the neighboring unmodified readout advance.
 assert.ok(all.some(t=>t.includes('7.08\\text{ V}')&&t.includes('2.83\\text{ A}')));
}
try{
 assert.match(product??'',/^[0-9a-f]{40}$/);
 if(scope==='web'){
  const seal=R(fs.readFileSync(path.join(dist,'t02-build-provenance.json'),'utf8'));report.build=seal;
  assert.equal(seal.source,product);assert.equal(seal.harness,source);assert.equal(seal.run,process.env.GITHUB_RUN_ID);
  assert.equal(seal.distSha256,H(JSON.stringify(walk(dist))));assert.equal(seal.indexSha256,H(fs.readFileSync(path.join(dist,'index.html'))));
  ({origin,server}=await startDistServer());
 }
 browser=await launchBrowser();report.browser=browser.version();
 if(scope==='file'){
  const {p,c}=await context(1280,800,true);
  try{await phase('real-disconnected-file-weighted-formula',p,()=>fileNew(p));}finally{await c.close();}
 }else{
  const small=await context(1024,576);
  try{await phase('compact-live-weighted-formula',small.p,()=>compact(small.p));}finally{await small.c.close();}
  const normal=await context();
  try{
   await phase('same-held-2d-label-character-clearance',normal.p,()=>held(normal.p));
   if(report.present?.held)await phase('same-held-actual-worksheet-printed-crosses',normal.p,()=>worksheet(normal.p));
  }finally{await normal.c.close();}
  const large=await context(3840,2160);
  try{await phase('4K-projector-label-character-clearance',large.p,()=>wide(large.p));}finally{await large.c.close();}
 }
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.requests,[]);
}catch(e){error??=e;report.red.push({k:'outer',error:String(e.stack??e)});}
finally{
 if(browser)await browser.close().catch(()=>{});if(server)await new Promise(r=>server.close(r));
 report.status=error?'RED_ACTUAL_PARTIAL_PRESERVE':report.holds.length?'NATIVE_HOLD_REQUIRES_REVIEW':'SCOPED_NATIVE_NOT_STRICT';
 fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
 if(error){console.error(error);process.exitCode=1;}
}
