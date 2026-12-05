import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const base='52f99bc2f76c06c403a05988872ea02ccca094b0',model='mech-dynamic-equilibrium',stock='similar-triangle-support';
const code='simulations/'+model+'/', dist=path.resolve('apps/web/dist'), out=path.resolve('artifacts/v4-m02-similar-triangle-r3');
const f=n=>path.join(out,n),hash=b=>createHash('sha256').update(b).digest('hex');
const git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim();
fs.mkdirSync(out,{recursive:true});
const rep={base,head:git('rev-parse','HEAD'),run:process.env.GITHUB_RUN_ID,stock,
 scope:'Ideal smooth incline with horizontal applied pull, not a hung sphere or dynamic slide. Corrected real compact caption, valid angle-range formula, held layer actions. The autoSweep clock is not time evolution of a moving body.',
 inheritedRaw:{run:47454111207,artifact:15903023046,head:'d02f5e8130a762a36c4eb7e1191f1debfe84a7f6'},phases:[],failure:[]};
const save=()=>fs.writeFileSync(f('report.json'),JSON.stringify(rep,null,2)+'\n');
const ref=(n,b)=>({file:n,bytes:b.length,sha256:hash(b)});
const shot=async(p,n)=>ref(n,await p.screenshot({path:f(n),animations:'disabled'}));
const get=(p,id)=>p.getByTestId(id), canvas=(p,id='simulation-canvas')=>get(p,id);
const close=(a,b,t=1e-9,msg='comparison')=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=t,msg+': '+a+' vs '+b);
const diff=(a,b)=>({x:a.x-b.x,y:a.y-b.y});
const mul=(a,k)=>({x:a.x*k,y:a.y*k});
const dot=(a,b)=>a.x*b.x+a.y*b.y;
const dist2=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const nearP=(a,b,e=1e-6,msg='point')=>assert.ok(dist2(a,b)<=e,msg+': '+JSON.stringify({a,b,d:dist2(a,b)}));
const rad=Math.PI/180,M=19.6;
const waitFrames=p=>p.evaluate(async()=>{await document.fonts.ready;for(let i=0;i<3;i++)await new Promise(requestAnimationFrame);});
const waitState=(p,angle,id='simulation-canvas',t=0)=>p.waitForFunction(({angle,id,t})=>{
 const s=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.equilibriumRendered??'null'); 
 return s&&Math.abs(s.angleDeg-angle)<1e-8&&Math.abs(s.t-t)<1e-8&&s.solutionDefined===1;
},{angle,id,t});
function oracle(s,desired=s.angleDeg){
  close(s.angleDeg,desired);close(s.t,0);assert.equal(s.solutionDefined,1);
  assert.ok(s.angleDeg>=10&&s.angleDeg<=75);
  assert.ok(!('ropeLengthM' in s)&&!('rodAxialForceN' in s)&&!('supportMomentNm' in s),'not suspended sphere or rod');
  const t=desired*rad, n=M/Math.cos(t),f=M*Math.tan(t),
   vs=[{x:-n*Math.sin(t),y:n*Math.cos(t)},{x:f,y:0},{x:0,y:-M}];
  close(s.force1,n);close(s.force2,f);close(s.netResidualN,0,1e-10);
  close(vs.reduce((a,v)=>a+v.x,0),0,1e-10);
  close(vs.reduce((a,v)=>a+v.y,0),0,1e-10);
  return {N:n,F:f,q:Math.abs(vs[0].x+vs[1].x),vs,globalZeroAngleLimit:0,accessibleMin:M*Math.tan(10*rad)};
}
const inspect=async(p,id='simulation-canvas')=>canvas(p,id).evaluate(c=>{
 const r=c.getBoundingClientRect(), attrs=(e)=>{
  const z=e?.getBoundingClientRect();
  if(!z?.width||!z?.height)return null;
  return {left:z.left,top:z.top,right:z.right,bottom:z.bottom,width:z.width,height:z.height};
 };
 const tid=k=>document.querySelector('[data-testid="'+k+'"]');
 const boxes=Object.fromEntries(['right-control-panel','floating-scope-dock','fullscreen-title','fullscreen-formula','fullscreen-controls','story-hud','sf-parameter-panel'].map(k=>[k,attrs(tid(k))]));
 const u=tid('uplot-container')??tid('sf-uplot');
 const s=JSON.parse(c.dataset.equilibriumRendered??'null');
 const panel=tid('equilibrium-readouts')??tid('sf-equilibrium-readouts');
 const val=k=>(tid('equilibrium-'+k)??tid('sf-equilibrium-'+k))?.textContent??null;
 const forms=Array.from(document.querySelectorAll('[data-formula-id], [data-testid="fullscreen-formula"] [data-formula]')).filter(e=>attrs(e)).map(e=>({
  id:e.getAttribute('data-formula-id'),box:attrs(e),ds:e.scrollWidth-e.clientWidth,
  latex:[...e.querySelectorAll('annotation')].map(f=>f.textContent),visibleText:e.innerText
 }));
 const annotations=[...document.querySelectorAll('[data-testid="fullscreen-formula"] annotation,[data-testid="formula-card"] annotation,[data-testid="sf-parameter-panel"] annotation')].map(x=>x.textContent);
 return {s,vp:JSON.parse(c.dataset.equilibriumViewport??'null'),view:c.dataset.equilibriumView,theme:document.documentElement.dataset.theme,
   rect:{left:r.left,top:r.top,width:r.width,height:r.height,dpr:devicePixelRatio},boxes,
   forms,annotations,panel:{t:panel?.dataset.sampleTime??null,angle:val('angleDeg'),force1:val('force1'),force2:val('force2'),minimum:val('minPullForceN'),text:panel?.innerText??null},
   chart:u?{n:Number(u.dataset.sampleCount||u.dataset.samples)||null,t:u.dataset.lastSampleT??null,a:u.dataset.plotChannelA??null,b:u.dataset.plotChannelB??null,drawn:!!u.querySelector('canvas')}:null,
   stroke:window.__m02Paint?.[c.dataset.testid]??null,cursor:c.style.cursor,
   preset:tid('preset-select')?.value??null,clock:tid('sf-summary-clock')?.innerText??null,
   story:tid('story-progress')?.innerText??null, size:[innerWidth,innerHeight]};
});
function onPage(r,p){return {x:p.x+r.rect.left,y:p.y+r.rect.top};}
function map(r,x,y){
 const {width,height,scale,offsetX,offsetY}=r.vp;
 const ppm=Math.min(width,height)*.24*scale;
 return {x:.45*width+offsetX+x*ppm,y:.5*height+offsetY-y*ppm};
}
const overlap=(b,c)=>!!c&&Math.min(b.right,c.right)>Math.max(b.left,c.left)&&Math.min(b.bottom,c.bottom)>Math.max(b.top,c.top);
function crosses(a,b,box){
 let l=0,h=1;
 for(const [p,d,min,max] of [[a.x,b.x-a.x,box.left,box.right],[a.y,b.y-a.y,box.top,box.bottom]]){
  if(Math.abs(d)<1e-10){if(p<min||p>max)return false;continue;}
  const u=(min-p)/d,v=(max-p)/d;
  l=Math.max(l,Math.min(u,v));h=Math.min(h,Math.max(u,v));if(l>h)return false;
 }
 return true;
}
function deep(r,angle,views={forces:true,tri:true}){
 const v=oracle(r.s,angle),ap=r.stroke;
 if(!r.vp&&ap){
  // The file host intentionally publishes state, not its viewport. Independently
  // derive the projection from the actual painted sole finite tangent (.±1.45).
  const width=r.rect.width,height=r.rect.height,mark=Math.max(1,Math.min(3,width/1280,height/720));
  const a=ap.lines.find(q=>q.dash.length===0&&q.w>1.7*mark&&q.w<1.9*mark&&['#334155','#cbd5e1'].includes(q.ink));
  assert.ok(a,'original file contains sole guide and force apparatus');
  const [p,q]=a.pts,ppm=dist2(p,q)/2.9;
  r.vp={width,height,scale:ppm/(Math.min(width,height)*.24),offsetX:(p.x+q.x)/2-.45*width,offsetY:(p.y+q.y)/2-.5*height};
  r.vpSource='observed 2.9-unit tangent midpoint and length, no host viewport telemetry';
 }
 assert.ok(r.vp&&ap&&r.rect.dpr===1&&r.vp.width>0&&r.vp.height>0,'actual paint and native mapping');
 const mark=Math.max(1,Math.min(3,r.vp.width/1280,r.vp.height/720));
 const first=['#38bdf8','#0369a1'], second=['#f472b6','#9d174d'], grav=['#fbbf24','#92400e'];
 const role=q=>first.includes(q.ink)?0:second.includes(q.ink)?1:grav.includes(q.ink)?2:-1;
 const shafts=ap.lines.filter(q=>q.dash.length===0&&role(q)>=0&&Math.abs(q.w-2.6*mark)<1e-6);
 const origin=map(r,0,0), scale=1.12/Math.max(v.N,v.F,M);
 const vv=v.vs.map(q=>diff(map(r,q.x*scale,q.y*scale),origin));
 assert.equal(shafts.length,(views.forces?3:0)+(views.tri?3:0),'actual apparatus/triangle visible ink count');
 assert.deepEqual(shafts.map(role),[...(views.forces?[0,1,2]:[]),...(views.tri?[2,0,1]:[])]);
 if(views.forces){
  for(let i=0;i<3;i++){const [p,q]=shafts[i].pts;nearP(p,origin,1e-6,'common physical origin');nearP(diff(q,p),vv[i],1e-6,'true force direction and scale');}
  const tangent=ap.lines.find(a=>a.dash.length===0&&a.w>1.7*mark&&a.w<1.9*mark&&a.pts.some(x=>dist2(x,map(r,-1.45*Math.cos(angle*rad),-1.45*Math.sin(angle*rad)))<1e-6));
  assert.ok(tangent,'genuine drawn smooth-incline contact tangent');
  nearP(tangent.pts[1],map(r,1.45*Math.cos(angle*rad),1.45*Math.sin(angle*rad)));
  close(dot(diff(tangent.pts[1],tangent.pts[0]),vv[0]),0,1e-7,'support force perpendicular to actual slope');
 }
 if(views.tri){
  const tri=shafts.slice(-3);
  nearP(tri[0].pts[0],map(r,2.25,.55));
  for(let i=0;i<3;i++){
   nearP(diff(tri[i].pts[1],tri[i].pts[0]),vv[[2,0,1][i]]);
   nearP(tri[i].pts[1],tri[(i+1)%3].pts[0],1e-6,'actual head-tail force triangle');
  }
 }
 const inks=ap.labels.filter(l=>/^(?:N=|F=|mg=|θ=|力矢量三角形|准静态)/.test(l.text));
 const screenBox=o=>({left:o.left+r.rect.left,top:o.top+r.rect.top,right:o.right+r.rect.left,bottom:o.bottom+r.rect.top});
 const visible=Object.entries(r.boxes).filter(([k,b])=>b&&['fullscreen-title','fullscreen-formula','fullscreen-controls','story-hud'].includes(k));
 const hits=[];for(const [name,b] of visible){
  for(const l of inks)if(overlap(screenBox(l.box),b))hits.push({tag:l.text,box:name});
  for(const x of shafts)if(crosses(onPage(r,x.pts[0]),onPage(r,x.pts[1]),b))hits.push({force:role(x),points:x.pts,box:name});
 }
 const rx=r.rect,labelsOutside=inks.filter(u=>u.box.left<0||u.box.top<0||u.box.right>rx.width||u.box.bottom>rx.height).map(u=>u.text);
 const pairHits=[];for(let i=0;i<inks.length;i++)for(let j=i+1;j<inks.length;j++)if(overlap(inks[i].box,inks[j].box))pairHits.push([inks[i].text,inks[j].text]);
 return {oracle:v,mark,origin,shafts,important:inks,overlayCandidates:hits,labelPairs:pairHits,labelsOutside};
}
let browser,server,origin;
async function phase(name,viewport,run,offline=false){
 const s={name,viewport,requests:[],errors:[],frames:[]};rep.phases.push(s);save();
 const ctx=await browser.newContext({viewport,deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',acceptDownloads:true,offline});
 const p=await ctx.newPage();p.setDefaultTimeout(11000);
 p.on('pageerror',e=>s.errors.push(e.message));
 p.on('request',r=>{const u=r.url();if(/^https?:/.test(u)&&(offline||!u.startsWith(origin+'/')))s.requests.push(u);});
 await p.addInitScript(()=>{
  window.__m02Inputs=[];window.__m02Paint={};
  for(const k of ['pointerdown','pointerup','click','change','input','keydown'])document.addEventListener(k,e=>{
    const x=e.target.closest?.('[data-testid],input,button,select');
    if(x&&window.__m02Inputs.length<240)window.__m02Inputs.push({k,id:x.getAttribute('data-testid'),name:x.getAttribute('aria-label')??x.innerText,key:e.key,trust:e.isTrusted,xy:[e.clientX,e.clientY],v:x.value});
  },true);
  const c=CanvasRenderingContext2D.prototype,w=new WeakMap(),id=g=>g.canvas?.dataset?.testid;
  const tagged=g=>['simulation-canvas','sf-canvas'].includes(id(g));
  const cur=g=>window.__m02Paint[id(g)]??(window.__m02Paint[id(g)]={lines:[],labels:[],circles:[]});
  const old=Object.fromEntries(['clearRect','fillRect','beginPath','moveTo','lineTo','arc','stroke','fill','fillText'].map(k=>[k,c[k]]));
  const xy=(g,x,y)=>{const t=g.getTransform(),r=g.canvas.getBoundingClientRect();return {x:(x*t.a+y*t.c+t.e)*r.width/g.canvas.width,y:(x*t.b+y*t.d+t.f)*r.height/g.canvas.height};};
  c.clearRect=function(...a){if(tagged(this))window.__m02Paint[id(this)]={lines:[],labels:[],circles:[]};return old.clearRect.apply(this,a);};
  c.fillRect=function(x,y,width,height){
   if(tagged(this)&&x===0&&y===0&&width>=this.canvas.clientWidth-1&&height>=this.canvas.clientHeight-1)
    window.__m02Paint[id(this)]={lines:[],labels:[],circles:[]};
   return old.fillRect.apply(this,arguments);
  };
  c.beginPath=function(...a){if(tagged(this))w.set(this,{pts:[],circle:null});return old.beginPath.apply(this,a);};
  c.moveTo=function(x,y){if(tagged(this))w.get(this)?.pts.push(xy(this,x,y));return old.moveTo.apply(this,arguments);};
  c.lineTo=function(x,y){if(tagged(this))w.get(this)?.pts.push(xy(this,x,y));return old.lineTo.apply(this,arguments);};
  c.arc=function(x,y,r){if(tagged(this)&&w.has(this))w.get(this).circle={p:xy(this,x,y),r};return old.arc.apply(this,arguments);};
  c.stroke=function(...a){const q=w.get(this);if(tagged(this)&&q?.pts.length===2)cur(this).lines.push({pts:q.pts,ink:this.strokeStyle,w:this.lineWidth,dash:this.getLineDash()});return old.stroke.apply(this,a);};
  c.fill=function(...a){const q=w.get(this);if(tagged(this)&&q?.circle)cur(this).circles.push({...q.circle,ink:this.fillStyle});return old.fill.apply(this,a);};
  c.fillText=function(t,x,y,...rest){if(tagged(this)){
   const s=this.measureText(t),p=xy(this,x,y);
   cur(this).labels.push({text:String(t),p,ink:this.fillStyle,font:this.font,box:{
    left:p.x-s.actualBoundingBoxLeft,right:p.x+s.actualBoundingBoxRight,
    top:p.y-s.actualBoundingBoxAscent,bottom:p.y+s.actualBoundingBoxDescent}});
  }return old.fillText.call(this,t,x,y,...rest);};
 });
 try{await run(p,s);assert.deepEqual(s.requests,[]);assert.deepEqual(s.errors,[]);s.status='RAW_NATIVE_RECORDED_NOT_VISUAL_SIGNOFF';}
 catch(e){s.error=String(e.stack??e);s.status='PARTIAL_OR_RED';rep.failure.push({name,error:s.error});s.firstStop=await shot(p,name+'-first-stop.png').catch(()=>null);}
 finally{s.input=await p.evaluate(()=>window.__m02Inputs).catch(()=>[]);save();await ctx.close();}
}
async function select(p){
 const q=get(p,'preset-select');await q.waitFor({state:'attached'});
 let method='native-keyboard';
 if(await q.isVisible()){
  await q.focus();await p.keyboard.press('Home');
  for(let i=0;i<6&&await q.inputValue()!==stock;i++)await p.keyboard.press('ArrowDown');
 } 
 if(await q.inputValue()!==stock){await q.selectOption(stock);method='harness selection, not trusted';}
 assert.equal(await q.inputValue(),stock);
 await waitState(p,30);await waitFrames(p);
 return method;
}
async function open(p,r){await p.goto(origin+'/PhysForge/?model='+model,{waitUntil:'domcontentloaded'});await p.waitForFunction(m=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===m,model);r.selection=await select(p);}
async function menu(p){
 const q=get(p,'tools-menu');if(!(await q.isVisible()))await get(p,'btn-tools-menu').click();
}
async function projector(p){
 if(await p.locator('html').getAttribute('data-theme')==='projector')return;
 await menu(p);await get(p,'btn-theme').click();
 await p.waitForFunction(()=>document.documentElement.dataset.theme==='projector');
 if(await get(p,'tools-menu').isVisible())await get(p,'btn-tools-menu').click();
}
async function fullscreen(p){
 if(!(await get(p,'btn-fullscreen-speech').isVisible()))await menu(p);
 if(await get(p,'btn-fullscreen-speech').isVisible())await get(p,'btn-fullscreen-speech').click();
 else await p.getByRole('button',{name:'全屏演说',exact:true}).click();
 await get(p,'btn-exit-fullscreen-speech').waitFor();await waitFrames(p);
}
async function frame(p,r,name,angle,id='simulation-canvas',views){
 const row={name,photo:await shot(p,name+'.png'),read:await inspect(p,id)};
 r.frames.push(row);save();
 row.check=deep(row.read,angle,views);save();return row;
}
function displayed(row){
 const {read:r,check:c}=row;
 if(r.panel.t!==null)close(Number(r.panel.t),0);
 if(r.panel.force1&&r.panel.force2){
  close(parseFloat(r.panel.force1),c.oracle.N,.000501,'settled sidebar normal');
  close(parseFloat(r.panel.force2),c.oracle.F,.000501,'settled sidebar horizontal pull');
  const fs=[...r.annotations,...r.forms.flatMap(x=>x.latex)].find(s=>s&&/\bN=[0-9].*\bF=[0-9]/s.test(s));
  if(fs){
   close(Number(fs.match(/\bN=([0-9.]+)/)?.[1]),c.oracle.N,.00501,'settled formula N');
   close(Number(fs.match(/\bF=([0-9.]+)/)?.[1]),c.oracle.F,.00501,'settled formula F');
  }
  row.check.latexSubstitutionFound=!!fs;
 }
}

function reportRead(dir){return JSON.parse(fs.readFileSync(path.join(dir,'report.json'),'utf8'));}
const r1=reportRead('m02-similar-r1'),r2=reportRead('m02-similar-r2');
assert.equal(r1.head,'d02f5e8130a762a36c4eb7e1191f1debfe84a7f6');
assert.equal(r2.head,'ce5eff42a4d6e301a8b902050a8e3db16cd246d4');
function predecessor(rep,name){
 const rows=rep.phases.flatMap(p=>p.frames);
 const a=rows.find(x=>x.name===name);
 assert.ok(a,'old genuine frame required '+name);
 return a;
}
function holdContours(row,prev){
 const a=row.read,b=prev.read;
 assert.deepEqual(a.s,b.s,'actual unaltered equilibrium on same view');
 const cols=['#0369a1','#9d174d','#92400e','#38bdf8','#f472b6','#fbbf24'];
 const mark=Math.max(1,Math.min(3,b.vp?.width/1280,b.vp?.height/720));
 const old=b.stroke.lines.filter(q=>cols.includes(q.ink)&&!q.dash.length&&Math.abs(q.w-2.6*mark)<1e-6).slice(-6);
 const now=row.check.shafts;
 assert.equal(old.length,6);assert.equal(now.length,6);
 for(let i=0;i<6;i++){
  assert.equal(old[i].ink,now[i].ink);
  for(let k=0;k<2;k++)nearP(old[i].pts[k],now[i].pts[k],1e-6,'actual vector endpoint unchanged');
 }
}
const unique=r=>[...new Set(r.annotations.concat(r.forms.flatMap(k=>k.latex)))];
async function bound(page,row){
 const observed=unique(row.read),t=observed.find(s=>s&&s.includes('3.46')&&s.includes('角域外'));
 assert.ok(t&&t.includes('[10^\\circ,75^\\circ]')&&t.includes('\\theta\\to0^\\circ'),'actual displayed cap must distinguish feasible minimum and out-of-range limit');
 assert.ok(!observed.includes('F_{2,\\min}=0.00\\,\\mathrm N'));
 const node=page.locator('[data-formula-id="eq-bound"]').first();
 assert.ok(await node.isVisible(),'the actual domain formula is rendered');
 const dims=await node.evaluate(e=>({box:e.getBoundingClientRect().toJSON(),lines:[...e.querySelectorAll('.pf-katex-row,.katex')].map(z=>({w:z.clientWidth,s:z.scrollWidth,h:z.getBoundingClientRect().height}))}));
 assert.ok(dims.lines.length>0&&dims.lines.every(q=>!q.w||q.s<=q.w+2),'no compact formula text overflow');
 row.check.bound={tex:t,dims};save();
}
function weight(rows){const l=rows.filter(q=>q.text==='mg=19.6 N').sort((a,b)=>b.p.x-a.p.x);assert.equal(l.length,2);return l[0];}
async function fixedCompact(p,r){
 await open(p,r);await projector(p);await fullscreen(p);
 const a=await frame(p,r,'31-actual-1024-compartment-mg-caption',30),old=predecessor(r1,'06-projector-1024-direct-at-30');
 holdContours(a,old);assert.deepEqual(a.read.vp,old.read.vp);
 const l=weight(a.check.important);
 const head=a.check.shafts[3].pts[1];
 const box=a.read.boxes['fullscreen-formula'];
 const right=box.left-(a.read.rect.left+l.box.right),headGap=l.box.top-head.y;
 assert.ok(right>=9&&headGap>=7,'full triangle mg label must be visible beside and below true arrowhead '+JSON.stringify({right,headGap,l,head,box}));
 assert.equal(a.check.overlayCandidates.length,0);
 assert.equal(a.check.labelPairs.length,0);
 const oldWeight=old.read.stroke.labels.filter(q=>q.text==='mg=19.6 N'&&q.ink==='#92400e').slice(-2).sort((u,v)=>v.p.x-u.p.x)[0];
 r.caption={before:{glyph:oldWeight,panel:old.read.boxes['fullscreen-formula']},after:{glyph:l,panel:box},right,headGap};save();
 await bound(p,a);
 // This is only a scope-separation witness for the revised formula; the
 // navigation/camera contract of the unchanged generated beat is proven by R2.
 await get(p,'btn-toggle-story').click();
 await p.getByRole('button',{name:/第 3 镜.*光滑斜面/}).click();await waitState(p,30);await waitFrames(p);
 const s=await frame(p,r,'32-1024-generated-stock-formula-negative-label-control',30),prior=predecessor(r2,'07-projector-1024-generated-story3');
 holdContours(s,prior);assert.deepEqual(s.read.vp,prior.read.vp);
 assert.deepEqual(weight(s.check.important),weight(prior.check.important),'Story is an exact negative for the local free-presenter caption');
 assert.equal(s.check.overlayCandidates.length,0);await bound(p,s);
}
async function wideFormula(p,r){
 await open(p,r);await projector(p);await fullscreen(p);
 const a=await frame(p,r,'33-native4k-revised-domain-formula',30),old=predecessor(r1,'08-projector-native-4k-direct-at-30');
 holdContours(a,old);assert.deepEqual(a.check.important,old.check.important.slice(-a.check.important.length),'4K native geometry and final canvas label coordinates are negative controls');
 assert.equal(a.check.overlayCandidates.length,0);await bound(p,a);
}
async function layersOnly(p,r){
 await open(p,r);
 const layer=name=>get(p,'equilibrium-layer-'+name), start=await inspect(p);
 oracle(start.s,30);deep(start,30);
 if(!(await layer('ropes').isVisible())){
  await get(p,'right-control-panel').locator('details > summary').filter({hasText:'更多参数与图层'}).click();
 }
 await waitFrames(p);
 const keep=await canvas(p).evaluate(e=>e.toDataURL('image/png'));
 r.layers=[];
 for(const k of ['ropes','triangle']){
  assert.equal(await layer(k).isChecked(),true);
  await layer(k).click();await waitFrames(p);
  const x=await inspect(p),m=deep(x,30,{forces:k!=='ropes',tri:k!=='triangle'});
  assert.deepEqual(x.s,start.s);assert.equal(await layer(k).isChecked(),false);
  const off=await canvas(p).evaluate(e=>e.toDataURL('image/png'));assert.notEqual(off,keep);
  await layer(k).click();await waitFrames(p);
  assert.equal(await layer(k).isChecked(),true);assert.deepEqual((await inspect(p)).s,start.s);
  const back=await canvas(p).evaluate(e=>e.toDataURL('image/png'));assert.equal(back,keep);
  r.layers.push({k,forceCountOff:m.shafts.length,before:hash(keep),off:hash(off),restored:hash(back)});save();
 }
 await layer('angle-curve').click();await waitFrames(p);
 const g=await frame(p,r,'34-trusted-layer-angle-graph-held',30,'simulation-canvas',{forces:true,tri:false});
 assert.equal(g.read.view,'angle-curve');
 assert.ok(g.read.stroke.labels.some(x=>x.text==='解析力—角度函数'));assert.deepEqual(g.read.s,start.s);
 await layer('angle-curve').click();await waitFrames(p);
 assert.deepEqual((await inspect(p)).s,start.s);
 assert.equal(await canvas(p).evaluate(e=>e.toDataURL('image/png')),keep);
}
async function standaloneFormula(p,r){
 const scene=path.resolve('m02-similar-r1/10-native-stock-scene.json'),name='35-sealed-stock-same-scene-post-annotation.html';
 const raw=fs.readFileSync(scene);
 r.scene=ref(path.basename(scene),raw);
 assert.equal(r.scene.sha256,'d8548ea52af45822b7baa1b8e2d6640cefe7d979aa3be99e805c790a537593b2');
 execFileSync('node',['apps/singlefile-exporter/export.mjs','--preset-file',scene,'--out',f(name)],{encoding:'utf8',stdio:'pipe',timeout:120000});
 r.html=ref(name,fs.readFileSync(f(name)));save();
 await p.goto(pathToFileURL(f(name)).href,{waitUntil:'load'});await waitState(p,30,'sf-canvas');await waitFrames(p);
 if(!(await get(p,'sf-parameter-panel').isVisible()))await get(p,'sf-toggle-parameters').click();
 await p.locator('#sf-parameter-panel [data-formula-id="eq-bound"]').scrollIntoViewIfNeeded();
 await waitFrames(p);
 const a=await frame(p,r,'36-actual-file-origin-correct-domain-formula',30,'sf-canvas');
 // The prior raw file was the same exact real scene; compare the real Canvas
 // shafts after eliminating its old paint-counter duplication.
 const old=predecessor(r1,'13-actual-file-origin-stock-held');
 old.read.vp={width:old.read.rect.width,height:old.read.rect.height};
 holdContours(a,old);
 displayed(a);await bound(p,a);assert.equal(new URL(p.url()).protocol,'file:');
}

try{
 const deps=git('diff','--name-only',base,'HEAD','--',code,'apps','packages').split('\n').filter(Boolean).sort();
 assert.deepEqual(deps,[code+'plugin.ts',code+'similarTriangleClassroom.test.ts'].sort(),'only model-local caption, plus its one test');
 const old=git('show',base+':'+code+'plugin.ts'),now=git('show','HEAD:'+code+'plugin.ts');
 for(const [a,z] of [['export function equilibriumGeometry','export const mechDynamicEquilibriumPlugin'],['  getParamFields:','  presets:'],['  getControlHandles:','  formatFormulas:']]){
  assert.equal(old.slice(old.indexOf(a),old.indexOf(z)),now.slice(now.indexOf(a),now.indexOf(z)),'unchanged geometry, controls and entire print export: '+a);
 }
 const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
  const z=path.join(d,e.name);return e.isDirectory()?walk(z):[[path.relative(dist,z),hash(fs.readFileSync(z))]];
 });
 const manifest=walk(dist);
 rep.dist={files:manifest.length,sha256:hash(JSON.stringify(manifest)),index:hash(fs.readFileSync(path.join(dist,'index.html')))};
 rep.dist.r1ByteExact=rep.dist.sha256==='cf92410e44bdd753d8e0e58f64d037d5fb954f6378b96c1631b1df7b654b5f33';
 rep.blobs=Object.fromEntries([code+'engine.ts',code+'plugin.ts',code+'presets.ts',code+'analysis.ts','apps/web/src/components/SimulationStage.tsx','apps/singlefile-exporter/src/SingleFileApp.tsx'].map(k=>[k,git('rev-parse','HEAD:'+k)]));
 const d=await startDistServer();server=d.server;origin=d.origin;browser=await launchBrowser();rep.browser=browser.version();
 await phase('projector-compact-local-mg-and-domain',{width:1024,height:576},fixedCompact);
 await phase('uHD-negative-canvas-new-domain-only',{width:3840,height:2160},wideFormula);
 await phase('trusted-held-layer-actions-only',{width:1280,height:720},layersOnly);
 await phase('real-file-origin-domain-only',{width:1280,height:800},standaloneFormula,true);
}catch(e){rep.failure.push({name:'setup',error:String(e.stack??e)});}
finally{
 rep.status=rep.failure.length?'RAW_PARTIAL_OR_RED':'RAW_COMPLETE_AWAITS_INDEPENDENT_VISUAL';
 console.log(JSON.stringify(rep.phases.map(x=>[x.name,x.status,x.error])));save();
 await browser?.close();await new Promise(r=>server?server.close(r):r());
 if(rep.failure.length)process.exitCode=1;
}
