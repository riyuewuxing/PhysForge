import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const base='52f99bc2f76c06c403a05988872ea02ccca094b0',model='mech-dynamic-equilibrium',stock='similar-triangle-support';
const code='simulations/'+model+'/', dist=path.resolve('apps/web/dist'), out=path.resolve('artifacts/v4-m02-similar-triangle-r1');
const f=n=>path.join(out,n),hash=b=>createHash('sha256').update(b).digest('hex');
const git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim();
fs.mkdirSync(out,{recursive:true});
const rep={base,head:git('rev-parse','HEAD'),run:process.env.GITHUB_RUN_ID,stock,
 scope:'Ideal smooth incline with horizontal applied pull, not a hung sphere or dynamic slide. Real held UI only; old demonstrated autoSweep is a parameter, not time evolution of a moving body.',
 phases:[],failure:[]};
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
  assert.ok(tangent,'genuine drawn optical contact tangent');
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
  const old=Object.fromEntries(['clearRect','beginPath','moveTo','lineTo','arc','stroke','fill','fillText'].map(k=>[k,c[k]]));
  const xy=(g,x,y)=>{const t=g.getTransform(),r=g.canvas.getBoundingClientRect();return {x:(x*t.a+y*t.c+t.e)*r.width/g.canvas.width,y:(x*t.b+y*t.d+t.f)*r.height/g.canvas.height};};
  c.clearRect=function(...a){if(tagged(this))window.__m02Paint[id(this)]={lines:[],labels:[],circles:[]};return old.clearRect.apply(this,a);};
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
async function drag(p,r,raw,target){
 const before=await inspect(p),s=before.s;
 const from=onPage(before,map(before,-1.48*Math.sin(s.angleDeg*rad),1.48*Math.cos(s.angleDeg*rad)));
 const to=onPage(before,map(before,-1.48*Math.sin(raw*rad),1.48*Math.cos(raw*rad)));
 await p.mouse.move(from.x,from.y);await waitFrames(p);
 const hover=await inspect(p);
 r.drags??=[];const q={from,to,raw,target,oldAngle:s.angleDeg,cursor:hover.cursor,handle:hover.stroke.circles.find(z=>dist2(onPage(hover,z.p),from)<1&&z.ink==='#f472b6')??null};
 r.drags.push(q);save();
 assert.equal(hover.cursor,'pointer','actual one angular handle must be clickable');
 assert.ok(q.handle,'real handle circle at physical normal direction');
 await p.mouse.down();await p.mouse.move(to.x,to.y,{steps:5});await p.mouse.up();
 await waitState(p,target);await waitFrames(p);
 const v=await inspect(p);oracle(v.s,target);assert.equal(v.s.initialAngleDeg,target);
 q.liveAngle=v.s.angleDeg;q.requested=v.s.requestedInitialAngleDeg;
 q.panel=v.panel;q.chart=v.chart;q.priorChart=before.chart;save();
}
async function held(p,r){
 await open(p,r);
 const start=await frame(p,r,'01-stock-paused-web',30);displayed(start);
 await drag(p,r,42,42);displayed(await frame(p,r,'02-trusted-handle-42-held',42));
 await drag(p,r,1,10);displayed(await frame(p,r,'03-trusted-handle-lower-stop-10',10));
 await drag(p,r,89,75);displayed(await frame(p,r,'04-trusted-handle-upper-stop-75',75));
 const ag=await inspect(p);await p.waitForTimeout(180);assert.deepEqual((await inspect(p)).s,ag.s);
 for(const layer of ['ropes','triangle']){
  const q=get(p,'equilibrium-layer-'+layer);
  await q.click();await waitFrames(p);
  const off=await inspect(p);
  const measured=deep(off,75,{forces:layer!=='ropes',tri:layer!=='triangle'});
  assert.deepEqual(off.s,ag.s);
  await q.click();await waitFrames(p);
  const restored=await inspect(p);assert.deepEqual(restored.stroke.lines,ag.stroke.lines);
  r.layers??=[];r.layers.push({layer,stateUnchanged:true,offShafts:measured.shafts.length,restoredShafts:deep(restored,75).shafts.length});save();
 }
 const q=get(p,'equilibrium-layer-angle-curve');await q.click();await waitFrames(p);
 const graph=await frame(p,r,'05-trusted-angle-domain-graph',75,'simulation-canvas',{forces:true,tri:false});
 assert.equal(graph.read.view,'angle-curve');
 assert.ok(graph.read.stroke.labels.some(x=>x.text==='解析力—角度函数'));
 await q.click();await waitFrames(p);
 r.reselect=await select(p);
 const after=await inspect(p);assert.deepEqual(after.s,start.read.s);assert.equal(after.view,'triangle');
 r.restored={s:after.s,chart:after.chart};
}
async function compact(p,r){
 await open(p,r);await projector(p);await fullscreen(p);
 const a=await frame(p,r,'06-projector-1024-direct-at-30',30);
 await get(p,'btn-toggle-story').click();
 const q=p.getByRole('button',{name:/第 3 镜.*光滑斜面/});
 await q.click();await waitState(p,30);await waitFrames(p);
 const q0=await frame(p,r,'07-projector-1024-generated-story3',30);
 r.camera={direct:a.read.vp,story:q0.read.vp};
 await get(p,'btn-toggle-story').click();await get(p,'btn-exit-fullscreen-speech').click();
 await waitFrames(p);r.exited=await inspect(p);oracle(r.exited.s,30);
}
async function large(p,r){await open(p,r);await projector(p);await fullscreen(p);await frame(p,r,'08-projector-native-4k-direct-at-30',30);}
async function download(p,id,n){
 const [raw]=await Promise.all([p.waitForEvent('download'),get(p,id).click()]);await raw.saveAs(f(n));
 return ref(n,fs.readFileSync(f(n)));
}
async function exportIt(p,r){
 await open(p,r);
 if(await get(p,'btn-export-studio').isVisible())await get(p,'btn-export-studio').click();
 else{await menu(p);await get(p,'btn-export-studio-menu').click();}
 await get(p,'tab-export-svg').click();await get(p,'svg-preview-box').locator('svg').first().waitFor({state:'visible'});
 r.svg=await download(p,'btn-download-svg','09-native-stock-worksheet.svg');save();
 await get(p,'tab-export-media').click();r.scene=await download(p,'btn-export-preset-json','10-native-stock-scene.json');save();
}
async function svgFile(p,r){
 const file='09-native-stock-worksheet.svg';
 await p.goto(pathToFileURL(f(file)).href);await waitFrames(p);
 r.photo=await shot(p,'11-actual-original-svg-at-900x860.png');
 r.read=await p.evaluate(()=>{
  const s=document.querySelector('svg'); if(!s)return null;
  const elems=Array.from(s.children);
  const rect=t=>{const b=t.getBBox();return [b.x,b.y,b.width,b.height];};
  return {size:[s.getAttribute('width'),s.getAttribute('height')],texts:[...s.querySelectorAll('text')].map(t=>[t.textContent,rect(t),t.getAttribute('text-anchor')]),
   lines:elems.filter(c=>c.tagName==='line').slice(0,20).map(e=>Object.fromEntries(['x1','y1','x2','y2','stroke','stroke-width','stroke-dasharray','marker-end'].map(k=>[k,e.getAttribute(k)])))};
 });save();assert.ok(r.read);
 assert.deepEqual(r.read.size,['900','860']);
 for(const label of ['N=22.63N','F=11.32N','mg=19.60N'])assert.ok(r.read.texts.some(x=>x[0]===label),'print real label '+label);
}
async function standalone(p,r){
 const src=f('10-native-stock-scene.json'),name='12-actual-stock-offline.html';
 const data=JSON.parse(fs.readFileSync(src,'utf8'));
 assert.ok(JSON.stringify(data).includes('hemisphere-similar'),'actual downloaded scene is correct preset mode');
 execFileSync('node',['apps/singlefile-exporter/export.mjs','--preset-file',src,'--out',f(name)],{encoding:'utf8',stdio:'pipe',timeout:120000});
 r.html=ref(name,fs.readFileSync(f(name)));save();
 await p.goto(pathToFileURL(f(name)).href,{waitUntil:'load'});await waitState(p,30,'sf-canvas');await waitFrames(p);
 if(!(await get(p,'sf-parameter-panel').isVisible()))await get(p,'sf-toggle-parameters').click();
 const before=await frame(p,r,'13-actual-file-origin-stock-held',30,'sf-canvas');
 const q=get(p,'sf-param-sweepAngleDeg');
 r.limits=await q.evaluate(e=>({min:e.min,max:e.max,step:e.step,value:e.value,disabled:e.disabled}));save();
 assert.deepEqual(r.limits,{min:'10',max:'75',step:'1',value:'30',disabled:false});
 await q.press('Home');await waitState(p,10,'sf-canvas');await waitFrames(p);
 await frame(p,r,'14-actual-file-origin-trusted-min',10,'sf-canvas');
 await q.press('End');await waitState(p,75,'sf-canvas');await waitFrames(p);
 r.upper=(await inspect(p,'sf-canvas')).s;oracle(r.upper,75);
 await get(p,'sf-preset-list').getByRole('button',{name:/光滑斜面与水平拉力/}).click();
 await p.getByRole('button',{name:'复位',exact:true}).click();
 await waitState(p,30,'sf-canvas');await waitFrames(p);
 r.restored=await inspect(p,'sf-canvas');assert.deepEqual(r.restored.s,before.read.s);
}
try{
 assert.equal(git('diff','--name-only',base,'HEAD','--',code,'apps','packages'),'','witness-only product equality');
 const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
  const z=path.join(d,e.name);return e.isDirectory()?walk(z):[[path.relative(dist,z),hash(fs.readFileSync(z))]];
 });
 const manifest=walk(dist);
 rep.dist={files:manifest.length,sha256:hash(JSON.stringify(manifest)),index:hash(fs.readFileSync(path.join(dist,'index.html')))};
 rep.blobs=Object.fromEntries([code+'engine.ts',code+'plugin.ts',code+'presets.ts',code+'analysis.ts','apps/web/src/components/SimulationStage.tsx','apps/singlefile-exporter/src/SingleFileApp.tsx'].map(k=>[k,git('rev-parse','HEAD:'+k)]));
 const d=await startDistServer();server=d.server;origin=d.origin;browser=await launchBrowser();rep.browser=browser.version();
 await phase('workbench-trusted-held-handles-and-layer-views',{width:1280,height:720},held);
 await phase('projector-compact-and-generated-stock-beat',{width:1024,height:576},compact);
 await phase('projector-native-uHD-stock',{width:3840,height:2160},large);
 await phase('actual-stock-print-and-scene-download',{width:1280,height:720},exportIt);
 if(fs.existsSync(f('09-native-stock-worksheet.svg')))await phase('browser-reads-native-svg',{width:900,height:860},svgFile,true);
 if(fs.existsSync(f('10-native-stock-scene.json')))await phase('true-file-origin-stock-parameters',{width:1280,height:800},standalone,true);
}catch(e){rep.failure.push({name:'setup',error:String(e.stack??e)});}
finally{
 rep.status=rep.failure.length?'RAW_PARTIAL_OR_RED':'RAW_COMPLETE_AWAITS_INDEPENDENT_VISUAL';
 console.log(JSON.stringify(rep.phases.map(x=>[x.name,x.status,x.error])));save();
 await browser?.close();await new Promise(r=>server?server.close(r):r());
 if(rep.failure.length)process.exitCode=1;
}
