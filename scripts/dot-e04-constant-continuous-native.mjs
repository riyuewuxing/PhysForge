import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const model='em-induction-double-rod',preset='double-rod-constant-force',dist='apps/web/dist',out='artifacts/e04-constant-continuous';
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
 assert.equal(s.rodMode,'double');assert.equal(s.railWidth,1);assert.equal(s.magneticB,1.5);
 const D=(20/9)*(-Math.expm1(-1.35*s.t)),p=6*s.t;
 near(s.v1-s.v2,D,2e-8,'constant force speed difference');
 near(2*s.v1+s.v2,p,2e-8,'external impulse');
 near(s.current,.6*D,2e-8,'signed current');
 return {D,ordinaryMomentum:p,I:.6*D};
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
  return s?.t===0&&s.rodMode==='double'&&s.railWidth===1&&s.v1===0&&s.v2===0;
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
const weightedFormula=u=>u.some(x=>/m_1\s*L_2\s*v_1/.test(x)&&/m_2\s*L_1\s*v_2/.test(x));
function markFindings(g,name){
 for(const x of g.labels)if(x.areaCrossContact>2&&/^F安/.test(x.text))report.holds.push({kind:'candidate actual force character box/field cross collision for raw ink readback',name,...x});
}
async function webGraph(p){
 const init=await open(p),initial=await read(p);
 const top=id(p,'topbar'),step=top.getByTestId('btn-step');
 await p.evaluate(()=>{window.__unequalSteps=[];document.addEventListener('click',e=>{if(e.target.closest('[data-testid=topbar] [data-testid=btn-step]'))window.__unequalSteps.push([e.isTrusted,performance.now()]);},true);});
 for(let i=0;i<8;i++)await step.click();await settle(p);
 const s=await state(p);near(s.t,8/60,1e-8,'eight real short Stepped chart samples');const force=physics(s);
 near(force.ordinaryMomentum,.8,1e-8,'force impulse after 8 × 1/60 s');
 const button=id(p,'btn-toggle-formula-values');
 if(await button.isVisible()&&(await button.getAttribute('aria-pressed'))!=='true')await button.click();
 await settle(p);const u=id(p,'uplot-container'),dock=id(p,'floating-scope-dock'),A=id(p,'scope-channel-a'),B=id(p,'scope-channel-b');
 report.graph={init,initial,s,force,actualStepEvents:await p.evaluate(()=>window.__unequalSteps),checks:{}};
 assert.equal(report.graph.actualStepEvents.length,8);assert.ok(report.graph.actualStepEvents.every(k=>k[0]));
 const pick=async(b,k)=>{for(let i=0;i<7&&(await b.getAttribute('data-channel-key'))!==k;i++)await b.click();assert.equal(await b.getAttribute('data-channel-key'),k);};
 for(const [name,a,b,units] of [['shared','v1','v2',['m/s','m/s']],['separate','v1','current',['m/s','A']]]){
  await pick(A,a);await pick(B,b);
  await p.waitForFunction(({name,a,b,t})=>{
   const n=document.querySelector('[data-testid=uplot-container]'),u=n&&JSON.parse(n.dataset.e04LastSample??'null');
   return n?.dataset.plotChannelA===a&&n.dataset.plotChannelB===b&&Math.abs(u?.t-t)<1e-9&&document.querySelector('[data-testid=floating-scope-dock]')?.dataset.scopeUnits===name;
  },{name,a,b,t:s.t});await settle(p);
  const d=await read(p),sample=R(await u.getAttribute('data-e04-last-sample')),n=Number(await u.getAttribute('data-sample-count'));
  const names=[await A.getAttribute('title'),await B.getAttribute('title')],filepath=await photo(p,'actual-constant-'+name+'-axis');
  report.graph.checks[name]={sample,n,names,calculated:physics(d.s),filepath,realNativePlot:d.plot};
  assert.ok(n>=8&&names.every((x,i)=>x.includes('('+units[i]+')')));near(sample.a,s[a],1e-9,a);near(sample.b,s[b],1e-9,b);
  assert.ok(d.plot?.lines.some(l=>l.p.length>=8),'actual native plot strokes rendered');
  assert.deepEqual(d.s,s);
 }
 report.graph.formula=await tex(p,'[data-testid=formula-card]');
}
async function spatial(p){
 const held=await state(p),u=id(p,'uplot-container'),t=id(p,'three-stage-container'),tools=id(p,'btn-tools-menu'),tog=id(p,'btn-view-3d');
 await tools.click();await tog.waitFor({state:'visible'});await tog.click();if(await id(p,'tools-menu').isVisible())await tools.click();
 await t.waitFor({state:'visible'});
 const stable=()=>p.waitForFunction(()=>{
  const d=document.querySelector('[data-testid=three-stage-container]'),m=JSON.parse(d?.dataset.inductionSpatialBounds??'null');
  return d&&m?.points>100&&!m.animating&&Number(d.dataset.morphT)<.01;
 });
 await stable();await settle(p);
 const view=()=>t.evaluate(e=>{
  const rec=e.getBoundingClientRect(),p=e.querySelector('canvas'),over=document.querySelector('[data-testid=right-control-panel]')?.getBoundingClientRect();
  return {kind:'actual native three-stage software browser',canvas:[rec.x,rec.y,rec.width,rec.height,p?.width,p?.height],
   currentMode:Number(e.dataset.morphT),data:JSON.parse(e.dataset.inductionSpatialBounds??'null'),panel:over?[over.left,over.top,over.right,over.bottom]:null};
 });
 const first=await view(),f=await photo(p,'actual-constant-3d-held'),plotT=R(await u.getAttribute('data-e04-last-sample'));near(plotT.t,held.t,1e-9,'real 3D remains on the verified paused state');
 report.spatial={held,first,f,plotT};
 const cv=t.locator('canvas').first(),b=await cv.boundingBox(),x=b.x+b.width*.49,y=b.y+b.height*.46;
 assert.ok(await p.evaluate(([x,y])=>!!document.elementFromPoint(x,y)?.closest('[data-testid=three-stage-container]'),[x,y]));
 await p.evaluate(()=>{window.__nativeOrb=[];for(const k of ['pointerdown','pointermove','pointerup'])document.addEventListener(k,e=>{
  if(e.target.closest('[data-testid=three-stage-container]')&&(k!=='pointermove'||e.buttons))window.__nativeOrb.push({k,trusted:e.isTrusted});
 },true);});
 await p.mouse.move(x,y);await p.mouse.down();try{await p.mouse.move(x+37,y+13,{steps:8});}finally{await p.mouse.up();}
 await p.waitForFunction(b=>{
  const q=JSON.parse(document.querySelector('[data-testid=three-stage-container]')?.dataset.inductionSpatialBounds??'null');
  return q&&Math.abs(q.bounds.right-b)>2;
 },first.data.bounds.right);await settle(p);
 const after=await view(),events=await p.evaluate(()=>window.__nativeOrb),second=await photo(p,'actual-constant-3d-teacher-orbit');
 report.spatial.after={after,events,second};
 assert.ok(events.some(x=>x.k==='pointerdown'&&x.trusted)&&events.some(x=>x.k==='pointermove'&&x.trusted));
 near(R(await u.getAttribute('data-e04-last-sample')).t,held.t,1e-9,'manual camera orbit does not advance physics');
 await tools.click();await tog.click();if(await id(p,'tools-menu').isVisible())await tools.click();
 await canvas(p).waitFor({state:'visible'});await settle(p);
 const back=await read(p);assert.deepEqual(back.s,held);report.spatial.back={file:await photo(p,'actual-constant-3d-return-same-state'),state:back.s};
}
async function reference(p){
 const live=await read(p),base=shape(live),m=id(p,'btn-tools-menu'),l=id(p,'tools-menu'),s=id(p,'select-reference-frame');
 await m.click();await s.selectOption('rod1');if(await l.isVisible())await m.click();await settle(p);
 const r=await read(p),g=shape(r);assert.deepEqual(r.s,live.s);
 const f=await photo(p,'actual-constant-rod1-reference-paused');
 report.follow={before:live.v,after:r.v,actual:f,body:g,starting:base};
 await m.click();await s.selectOption('ground');if(await l.isVisible())await m.click();await settle(p);
 const ret=await read(p);assert.deepEqual(ret.s,live.s);report.follow.returnExact=JSON.stringify(ret.v)===JSON.stringify(live.v);
}
async function worksheet(p){
 const held=await state(p);await id(p,'btn-export-studio').click();const preview=id(p,'svg-preview-box');await preview.locator('svg').waitFor({state:'visible'});
 const x=p.waitForEvent('download');await id(p,'btn-download-svg').click();const got=await x;assert.equal(await got.failure(),null);
 const name='native-constant-two-rods-held.svg';await got.saveAs(path.join(out,name));const bytes=fs.readFileSync(path.join(out,name));
 const v=await preview.evaluate((d,r)=>{
  const root=new DOMParser().parseFromString(r,'image/svg+xml').documentElement,live=d.querySelector('svg');
  const att=n=>Object.fromEntries([...n.attributes].map(a=>[a.name,a.value]));
  const own=(x,k)=>[...x.children].filter(q=>q.localName===k);
  return {valid:root.localName==='svg'&&!root.querySelector('image,parsererror,script,foreignObject'),viewBox:root.getAttribute('viewBox'),
   lines:own(root,'line').map(att),live:own(live,'line').map(att),text:own(root,'text').map(n=>({...att(n),text:n.textContent})),
   airInk:own(live,'text').map(n=>{const q=n.getBBox();return {s:n.textContent,b:[q.x,q.y,q.x+q.width,q.y+q.height]};})};
 },bytes.toString('utf8'));
 const f=await photo(p,'actual-native-constant-worksheet',preview);
 report.svg={held,name,file:f,bytes:bytes.length,sha:H(bytes),v};
 assert.ok(v.valid&&v.text.length===3&&v.text.some(x=>x.text.includes('6.0 N'))&&v.text.some(x=>x.text.includes('磁场')));assert.deepEqual(v.lines,v.live);
 const marks=v.lines.filter(q=>Number(q['stroke-width'])===1.2);assert.equal(marks.length,42);assert.ok(marks.every(q=>Math.abs(q.x2-q.x1)>7&&Math.abs(q.y2-q.y1)>7));
 assert.ok(v.airInk.every(q=>q.b[0]>0&&q.b[1]>0&&q.b[2]<720&&q.b[3]<380));
 const rods=v.lines.filter(l=>l.x1===l.x2&&Number(l['stroke-width'])===3).map(l=>({x:Number(l.x1),h:Math.abs(l.y1-l.y2),ys:[+l.y1,+l.y2]})).sort((a,b)=>b.h-a.h);
 const rails=v.lines.filter(l=>Number(l['stroke-width'])===2&&!l['marker-end']);
 const arrows=v.lines.filter(l=>l['marker-end']&&l.x1===l.x2),a=arrows.find(l=>Math.abs(l.x1-rods[0]?.x)<.002),b=arrows.find(l=>Math.abs(l.x1-rods[1]?.x)<.002);
 assert.equal(rods.length,2);assert.ok(rails.length>=2);near(rods[0].h/rods[1].h,1,1e-4,'actual exported driven rods are equal');
 assert.ok(a&&b&&+a.y1>+a.y2&&+b.y1<+b.y2,'actual current arrow on rod1 upward and rod2 downward in actual screen coordinates');
 report.svg.parts={rods,rails,arrows:[a,b]};
 await id(p,'btn-close-export-studio').click();await settle(p);assert.deepEqual(await state(p),held);report.svg.returnExact=true;
}
async function sizing(p,name,wide){
 const s=await open(p);
 if(wide){
  const menu=id(p,'btn-tools-menu');await menu.click();await id(p,'btn-theme').click();
  await p.waitForFunction(()=>document.documentElement.dataset.theme==='projector');if(await id(p,'tools-menu').isVisible())await menu.click();
  await id(p,'btn-fullscreen-speech').click();
 }
 await settle(p);const a=await read(p),f=await photo(p,name+'-physical-visual'),g=shape(a);
 (report.ordinary??={})[name]={a,g,f};markFindings(g,f);assert.deepEqual(a.s,s);
}
async function fileProof(p){
 const init=await open(p,true),html=fs.readFileSync(path.join(out,model+'.html')),readout=p.locator('[data-e04-last-sample]');
 report.file={init,html:[html.length,H(html)],scheme:'file:',start:await photo(p,'actual-file-force-opening')};
 assert.ok(html.length>40000&&html.length<3*1024*1024);near(init.current,0,1e-11,'actual file zero current');
 await p.getByRole('button',{name:'单步',exact:true}).click();
 await p.waitForFunction(()=>Math.abs(JSON.parse(document.querySelector('[data-testid=sf-canvas]')?.dataset.inductionRendered??'null')?.t-1/60)<1e-8);
 const s=await state(p,true);physics(s);assert.ok(s.v1>s.v2&&s.current>0);
 await p.waitForFunction(()=>Math.abs(JSON.parse(document.querySelector('[data-e04-last-sample]')?.dataset.e04LastSample??'null')?.t-1/60)<1e-7);
 const a=R(await readout.getAttribute('data-e04-last-sample'));
 assert.deepEqual([a.channelA,a.channelB],['v1','v2']);near(a.a,s.v1,1e-9,'file v1');near(a.b,s.v2,1e-9,'file v2');
 await id(p,'sf-scope-channel-b').selectOption('current');
 await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-e04-last-sample]')?.dataset.e04LastSample??'null')?.channelB==='current');
 const q=R(await readout.getAttribute('data-e04-last-sample'));near(q.b,s.current,1e-9,'file signed current');near(q.t,s.t,1e-9,'file clock');
 report.file.step={s,a,q,png:await photo(p,'actual-file-driven-single-step')};
 await p.getByRole('button',{name:'复位',exact:true}).click();
 await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=sf-canvas]')?.dataset.inductionRendered??'null')?.t===0);
 assert.deepEqual(await state(p,true),init);
}
async function continuous(p,ctx){
 const init=await open(p),play=id(p,'topbar-transport').getByTestId('btn-play-pause');
 const serial=await p.evaluate(()=>{
  window.__driven=[];let prev=-1;function capture(ts){
   const c=document.querySelector('[data-testid=simulation-canvas]'),u=document.querySelector('[data-testid=uplot-container]');
   const s=JSON.parse(c?.dataset.inductionRendered??'null'),g=JSON.parse(u?.dataset.e04LastSample??'null');
   if(s&&s.t!==prev){window.__driven.push({s,g,wall:performance.timeOrigin+ts});prev=s.t;}
   if(prev<3.2)requestAnimationFrame(capture);
  }requestAnimationFrame(capture);return true;
 });assert.ok(serial);
 report.first=await photo(p,'01-constant-drive-start');
 await play.click();
 await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.inductionRendered??'null')?.t>=3.2);
 await play.click();await settle(p);
 const held=await state(p),rows=await p.evaluate(()=>window.__driven);
 assert.ok(rows.length>=65&&held.t>=3.2);
 let matched=0,maxStep=0,maxLag=0,seenPlotTimes=new Set();
 for(let k=0;k<rows.length;k++){let q=rows[k];physics(q.s);if(k){assert.ok(q.s.t>rows[k-1].s.t);maxStep=Math.max(maxStep,q.s.t-rows[k-1].s.t);}
 if(q.g&&Number.isFinite(q.g.t)&&q.g.channelA==='v1'&&q.g.channelB==='v2'){
 const pt=q.g.t;const D=(20/9)*(-Math.expm1(-1.35*pt)),v1=(6*pt+D)/3,v2=v1-D;
 near(q.g.a,v1,2e-8,'actual recorded v1 at its physical plot sample time');near(q.g.b,v2,2e-8,'actual recorded v2 at its physical plot sample time');
 maxLag=Math.max(maxLag,Math.abs(pt-q.s.t));seenPlotTimes.add(pt);matched++;}
 }
 fs.writeFileSync(path.join(out,'actual-timed-canvas-plot-samples.json'),JSON.stringify(rows));
 report.motion={held,samples:rows.length,completeWindow:rows.map(q=>q.s.t).filter((_,i)=>i===0||i===rows.length-1),maxStep,matched,maxLag,distinctRenderedPlotSampleTimes:[...seenPlotTimes]};
 assert.ok(maxStep<.11&&matched>=3&&seenPlotTimes.size>=3&&maxLag<=.25,JSON.stringify(report.motion));
 report.held=await photo(p,'02-constant-drive-held');
 const menu=id(p,'btn-tools-menu'),settings=id(p,'tools-menu'),ref=id(p,'select-reference-frame');
 const select=async k=>{await menu.click();await ref.selectOption(k);if(await settings.isVisible())await menu.click();await settle(p);};
 const before=await read(p);await select('rod1');const rod=await read(p);assert.deepEqual(rod.s,held);assert.notDeepEqual(rod.v,before.v);
 await select('ground');const after=await read(p);assert.deepEqual(after.s,held);assert.deepEqual(after.v,before.v);
 report.reference={before:before.v,rod:rod.v,after:after.v};
 const pane=id(p,'right-control-panel');if(!(await pane.isVisible()))await p.getByRole('button',{name:'展开参数栏'}).click();
 await pane.locator('summary').filter({hasText:'更多参数与图层'}).click();
 const same=async()=>{const q=await read(p);assert.deepEqual(q.s,held);return {marks:q.marks.length,current:q.lines.filter(x=>Math.abs(x.width-3.6)<.01).length,force:q.labels.filter(x=>/^F安/.test(x.text)).length};};
 const base=await same();assert.equal(base.marks,21);assert.ok(base.current>0&&base.force===2);
 report.layers=[];
 for(const [name,key] of [['感应电流方向箭头','current'],['安培力与外力矢量','force']]){
   const c=pane.getByRole('checkbox',{name,exact:true});await c.uncheck();await settle(p);const off=await same();
   assert.equal(off[key],0);assert.equal(off.marks,21);let image=await photo(p,'03-'+key+'-actual-off');
   await c.check();await settle(p);const restored=await same();assert.deepEqual(restored,base);
   report.layers.push({name,key,base,off,restored,image});
 }
 await id(p,'topbar-transport').getByTestId('btn-reset').click();
 await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.inductionRendered??'null')?.t===0);
 assert.deepEqual(await state(p),init);
}
try{
 const seal=R(fs.readFileSync(path.join(dist,'t02-build-provenance.json'),'utf8'));report.build=seal;
 assert.equal(seal.harness,'bda72e22637b74c14982e592d61a0d8487ea36cf');assert.equal(String(seal.run),'47444442939');
 assert.equal(seal.distSha256,H(JSON.stringify(walk(dist))));assert.equal(seal.indexSha256,H(fs.readFileSync(path.join(dist,'index.html'))));
 ({origin,server}=await startDistServer());browser=await launchBrowser();report.browser=browser.version();
 const ctx=await browser.newContext({viewport:{width:1280,height:720},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',acceptDownloads:true});
 await ctx.addInitScript(painter);const p=await ctx.newPage();p.setDefaultTimeout(13000);p.on('pageerror',e=>report.errors.push(e.message));
 
 try{await phase('real-constant-continuous-and-held-controls',p,()=>continuous(p,ctx));}
 finally{await ctx.close();report.reusedNativeVideo={run:47444827104,artifact:15897829217,fileSha256:'9bda318e164d0df47a7e2048e3305519ef438294d0a3200dff8d1b9d7dcb8af8'};}
 assert.deepEqual(report.errors,[]);
}catch(e){error??=e;report.red.push({k:'outer',error:String(e.stack??e)});}
finally{
 if(browser)await browser.close().catch(()=>{});if(server)await new Promise(r=>server.close(r));
 report.status=error?'ACTUAL_PARTIAL':'SCOPED_WITNESSES_PENDING_VISUAL_REVIEW';
 fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');if(error){console.error(error);process.exitCode=1;}
}
