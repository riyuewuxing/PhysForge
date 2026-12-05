import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const base='404c1d119e58e74a2550a3081855269b90756cad',model='mech-dynamic-equilibrium',stock='fixed-rod-support-moment';
const code='simulations/'+model+'/', dist=path.resolve('apps/web/dist'), out=path.resolve('artifacts/v4-m02-fixed-rod-moment-r1');
const f=n=>path.join(out,n),hash=b=>createHash('sha256').update(b).digest('hex');
const git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim();
fs.mkdirSync(out,{recursive:true});
const rep={base,head:git('rev-parse','HEAD'),run:process.env.GITHUB_RUN_ID,stock,
 scope:'Ideal static rod and endpoint load with a terminal pull and an ideal support couple. Not structural engineering. No inferred body motion.',phases:[],failure:[]};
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

function ideal(beta,T){
 const br=beta*rad,ar=30*rad;
 const lever={x:1.2*Math.cos(ar),y:1.2*Math.sin(ar)};
 const pull={x:-T*Math.cos(br),y:T*Math.sin(br)},weight={x:0,y:-19.6},
       R={x:-pull.x,y:-pull.y-weight.y};
 const cross=(x,y)=>x.x*y.y-x.y*y.x;
 const C=cross(lever,R),directC=1.2*(19.6*Math.cos(ar)-T*Math.sin(ar+br));
 close(C,directC,1e-10);
 return {beta,T,pull,weight,R,lever,pivot:mul(lever,-1),norm:Math.hypot(R.x,R.y),C,
  momentSum:C+cross(lever,pull)+cross(lever,weight),separationFromAxial:Math.abs(C)/1.2};
}
function oracle(s,beta,T){
 const o=ideal(beta,T);close(s.angleDeg,beta);close(s.t,0);
 assert.equal(s.solutionDefined,1);assert.ok(!('minPullForceN'in s)&&!('rodAxialForceN'in s)&&!('ropeLengthM'in s));
 close(s.force1,o.norm);close(s.force2,T);close(s.reactionXN,o.R.x);close(s.reactionYN,o.R.y);close(s.supportMomentNm,o.C);
 close(s.netResidualN,0,1e-10);close(s.momentResidualNm,0,1e-10);close(o.momentSum,0,1e-10);
 return o;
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
   forms,annotations,panel:{t:panel?.dataset.sampleTime??null,angle:val('angleDeg'),force1:val('force1'),force2:val('force2'),minimum:val('minPullForceN'),Rx:val('reactionXN'),Ry:val('reactionYN'),moment:val('supportMomentNm'),text:panel?.innerText??null},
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

function deep(r,beta,T,views={forces:true,tri:true}){
 const o=oracle(r.s,beta,T),ink=r.stroke;assert.ok(ink);
 const width=r.rect.width,height=r.rect.height,mark=Math.max(1,Math.min(3,width/1280,height/720));
 const inks=['#334155','#cbd5e1'];
 const rod=ink.lines.find(q=>!q.dash.length&&Math.abs(q.w-3*mark)<1e-6&&inks.includes(q.ink));
 if(!r.vp){
  assert.ok(rod,'derive file projection from painted 1.2-unit rod, not host injection');
  const [p,q]=rod.pts,ppm=dist2(p,q)/1.2;
  r.vp={width,height,scale:ppm/(Math.min(width,height)*.24),offsetX:q.x-.45*width,offsetY:q.y-.5*height};
 }
 assert.equal(r.rect.dpr,1);assert.ok(r.vp.width>0&&r.vp.height>0);
 const colors=[['#38bdf8','#0369a1'],['#f472b6','#9d174d'],['#fbbf24','#92400e']];
 const role=q=>colors.findIndex(c=>c.includes(q.ink));
 const shafts=ink.lines.filter(q=>q.dash.length===0&&role(q)>=0&&Math.abs(q.w-2.6*mark)<1e-6);
 const origin=map(r,0,0),pivot=map(r,o.pivot.x,o.pivot.y),scale=1.12/Math.max(o.norm,T,19.6);
 const vec=[o.R,o.pull,o.weight].map(q=>diff(map(r,q.x*scale,q.y*scale),origin));
 assert.equal(shafts.length,(views.forces?3:0)+(views.tri?3:0),'three drawn-force attempts each; a zero length is not visible');
 assert.deepEqual(shafts.map(role),[...(views.forces?[0,1,2]:[]),...(views.tri?[2,0,1]:[])]);
 let rope=null,arc=null,label=null;
 if(views.forces){
  assert.ok(rod,'actual support-to-P rod');
  nearP(rod.pts[0],pivot,1e-6,'physical support fixed at O');nearP(rod.pts[1],origin,1e-6,'loaded endpoint P');
  const ropeEnd=map(r,-1.48*Math.cos(beta*rad),1.48*Math.sin(beta*rad));
  rope=ink.lines.find(q=>q.dash.length===(T===0?2:0)&&Math.abs(q.w-1.8*mark)<1e-6&&inks.includes(q.ink)&&dist2(q.pts[0],origin)<1e-6&&dist2(q.pts[1],ropeEnd)<1e-6);
  assert.ok(rope,'actual rope goes from P in beta direction; slack is dashed');
  shafts.slice(0,3).forEach((q,i)=>{
   nearP(q.pts[0],origin,1e-6,'shown endpoint force origin P, not support O');
   nearP(diff(q.pts[1],q.pts[0]),vec[i],1e-6,'actual force direction and common scale');
  });
  if(T===0)nearP(shafts[1].pts[0],shafts[1].pts[1],1e-6,'no finite shaft/head for slack rope');
  label=ink.labels.find(q=>q.text.startsWith('Mₒ='));
  assert.ok(label&&label.text.endsWith(' N·m'));
  close(Number(label.text.match(/Mₒ=([-.\d]+)/)?.[1]),o.C,.00501,'true rendered signed moment and units');
  const n=Math.sign(o.C),co={x:o.pivot.x-.47,y:o.pivot.y+.35},center=map(r,co.x,co.y);
  arc=ink.polys.find(q=>q.pts.length===33&&inks.includes(q.ink));
  assert.ok(arc,'a real supporting couple arc, not a fourth force');
  const spot=a=>map(r,co.x+.17*Math.cos(a),co.y+.17*Math.sin(a));
  nearP(arc.pts[0],spot(.2));nearP(arc.pts.at(-1),spot(.2+4.6*n));
  let sense=0;
  for(let i=1;i<arc.pts.length;i++){
    const x=diff(arc.pts[i-1],center),y=diff(arc.pts[i],center);
    sense+=x.x*y.y-x.y*y.x;
  }
  assert.equal(Math.sign(sense),-n,'actual clockwise/counterclockwise curve signed in y-down screen coordinates');
  assert.ok(ink.lines.some(q=>q.dash.length===2&&dist2(q.pts[0],map(r,o.pivot.x-.14,o.pivot.y+.15))<1e-6&&dist2(q.pts[1],map(r,co.x+.14,co.y-.1))<1e-6),'true dashed association to support O');
  arc={pts:arc.pts,center,screenSense:sense,freeCoupleSign:n};
 }
 if(views.tri){
  const qs=shafts.slice(-3);
  nearP(qs[0].pts[0],map(r,2.25,.55));
  for(let i=0;i<3;i++){
   nearP(diff(qs[i].pts[1],qs[i].pts[0]),vec[[2,0,1][i]]);
   nearP(qs[i].pts[1],qs[(i+1)%3].pts[0],1e-6,'force-space loop is genuinely closed');
  }
 }
 const labels=ink.labels.filter(q=>/^(R=|T=|mg=|β=|L=|Mₒ=|P$|固支 O|力矢量三角形|准静态)/.test(q.text));
 const toPage=z=>({left:z.left+r.rect.left,right:z.right+r.rect.left,top:z.top+r.rect.top,bottom:z.bottom+r.rect.top});
 const visible=Object.entries(r.boxes).filter(([k,v])=>v);
 const overlay=[];
 for(const [name,box] of visible){
  for(const q of labels)if(overlap(toPage(q.box),box))overlay.push({kind:'label',tag:q.text,box:name,p:toPage(q.box)});
  for(const q of shafts)if(dist2(...q.pts)>1e-8&&crosses(onPage(r,q.pts[0]),onPage(r,q.pts[1]),box))overlay.push({kind:'shaft',role:role(q),box:name});
  if(rod&&crosses(onPage(r,rod.pts[0]),onPage(r,rod.pts[1]),box))overlay.push({kind:'rod',box:name});
  if(arc?.pts.some((v,i)=>i&&crosses(onPage(r,arc.pts[i-1]),onPage(r,v),box)))overlay.push({kind:'couple',box:name});
 }
 const pairs=[];
 for(let i=0;i<labels.length;i++)for(let j=i+1;j<labels.length;j++)if(overlap(labels[i].box,labels[j].box))pairs.push([labels[i].text,labels[j].text]);
 const outside=labels.filter(v=>v.box.left<0||v.box.right>r.rect.width||v.box.top<0||v.box.bottom>r.rect.height).map(v=>v.text);
 return {o,origin,pivot,rods:rod?.pts??null,rope,arc,label,shafts,labels,overlay,pairs,outside};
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
  const cur=g=>window.__m02Paint[id(g)]??(window.__m02Paint[id(g)]={lines:[],labels:[],circles:[],polys:[]});
  const old=Object.fromEntries(['clearRect','fillRect','beginPath','moveTo','lineTo','arc','stroke','fill','fillText'].map(k=>[k,c[k]]));
  const xy=(g,x,y)=>{const t=g.getTransform(),r=g.canvas.getBoundingClientRect();return {x:(x*t.a+y*t.c+t.e)*r.width/g.canvas.width,y:(x*t.b+y*t.d+t.f)*r.height/g.canvas.height};};
  c.clearRect=function(...a){if(tagged(this))window.__m02Paint[id(this)]={lines:[],labels:[],circles:[],polys:[]};return old.clearRect.apply(this,a);};
  c.fillRect=function(x,y,width,height){
   if(tagged(this)&&x===0&&y===0&&width>=this.canvas.clientWidth-1&&height>=this.canvas.clientHeight-1)
    window.__m02Paint[id(this)]={lines:[],labels:[],circles:[],polys:[]};
   return old.fillRect.apply(this,arguments);
  };
  c.beginPath=function(...a){if(tagged(this))w.set(this,{pts:[],circle:null});return old.beginPath.apply(this,a);};
  c.moveTo=function(x,y){if(tagged(this))w.get(this)?.pts.push(xy(this,x,y));return old.moveTo.apply(this,arguments);};
  c.lineTo=function(x,y){if(tagged(this))w.get(this)?.pts.push(xy(this,x,y));return old.lineTo.apply(this,arguments);};
  c.arc=function(x,y,r){if(tagged(this)&&w.has(this))w.get(this).circle={p:xy(this,x,y),r};return old.arc.apply(this,arguments);};
  c.stroke=function(...a){const q=w.get(this);if(tagged(this)&&q?.pts.length===2)cur(this).lines.push({pts:q.pts,ink:this.strokeStyle,w:this.lineWidth,dash:this.getLineDash()});if(tagged(this)&&q?.pts.length===33)cur(this).polys.push({pts:q.pts,ink:this.strokeStyle,w:this.lineWidth});return old.stroke.apply(this,a);};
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
 await waitState(p,60);await waitFrames(p);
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

async function frame(p,r,name,beta,T,id,views){
 const row={name,photo:await shot(p,name+'.png'),read:await inspect(p,id)};
 r.frames.push(row);save();
 row.check=deep(row.read,beta,T,views);save();return row;
}
function panel(row){
 const o=row.check.o,p=row.read.panel;
 if(p.t!==null)close(Number(p.t),0);
 for(const [a,value] of [['angle',o.beta],['force1',o.norm],['force2',o.T],['Rx',o.R.x],['Ry',o.R.y],['moment',o.C]]){
  assert.ok(typeof p[a]==='string','actual held '+a);
  close(parseFloat(p[a]),value,.000501,'actual numerical held '+a);
 }
 assert.equal(p.minimum,null,'no unrelated minimum row on fixed support');
}
function formulas(row){
 const o=row.check.o,all=[...new Set(row.read.annotations.concat(row.read.forms.flatMap(x=>x.latex)))];
 const law=all.find(s=>s&&s.includes('R_x=T_0\\cos\\beta')&&s.includes('R_y=mg-T_0\\sin\\beta'));
 const moment=all.find(s=>s&&s.includes('M_O=L(R_y\\cos\\alpha-R_x\\sin\\alpha)'));
 assert.ok(law&&moment,'real Canvas-related laws in visible formula stack');
 const annot=all.find(s=>s&&s.startsWith('M_O=')&&s.includes('\\mathrm{N\\cdot m}'));
 if(annot)close(Number(annot.match(/M_O=([-.\d]+)/)?.[1]),o.C,.000501,'real moment formula number');
 row.check.formula={law,moment,annot:annot??null};
}
const theta=(p,beta,T,id='simulation-canvas')=>p.waitForFunction(({beta,T,id})=>{
 const s=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.equilibriumRendered??'null');
 return s&&s.t===0&&Math.abs(s.angleDeg-beta)<1e-8&&s.force2===T&&s.solutionDefined===1;
},{beta,T,id});
async function drag(p,r,beta,want){
 const old=await inspect(p),a=old.s.angleDeg*rad;
 const from=onPage(old,map(old,-1.48*Math.cos(a),1.48*Math.sin(a)));
 const to=onPage(old,map(old,-1.48*Math.cos(beta*rad),1.48*Math.sin(beta*rad)));
 await p.mouse.move(from.x,from.y);await waitFrames(p);
 const h=await inspect(p);
 const ring=h.stroke.circles.find(x=>dist2(onPage(h,x.p),from)<1e-6&&x.ink==='#f472b6');
 r.drag={from,to,cursor:h.cursor,ring,requestedWorldHeading:beta,expectedLegalAngle:want};save();
 assert.equal(h.cursor,'pointer');assert.ok(ring,'actual hit of single angular rope grip');
 await p.mouse.down();
 try{
  await p.mouse.move(to.x,to.y,{steps:5});await waitFrames(p);
  const path=[to];
  for(let i=0;i<2;i++){
   const newer=await inspect(p);if(newer.s.angleDeg===want)break;
   // Read the adjusted live camera while still holding the real pointer.
   const m=onPage(newer,map(newer,-1.48*Math.cos(beta*rad),1.48*Math.sin(beta*rad)));path.push(m);
   await p.mouse.move(m.x,m.y);await waitFrames(p);
  }
  r.drag.path=path;save();
 }finally{await p.mouse.up();}
 await theta(p,want,8);await waitFrames(p);
}
async function details(p,id){
 const w=get(p,id);
 if(!(await w.isVisible()))await get(p,'right-control-panel').locator('details > summary').filter({hasText:'更多参数与图层'}).click();
 assert.ok(await w.isVisible());
 return w;
}
async function held(p,r){
 await open(p,r);
 const s=await frame(p,r,'01-stock-p-o-held-workbench',60,8);panel(s);
 await drag(p,r,110,110);
 const d=await frame(p,r,'02-native-pointer-beta110',110,8);panel(d);
 assert.ok(d.check.o.R.x<0&&d.check.o.C>0&&d.check.o.separationFromAxial>1);
 const pull=await details(p,'param-slider-pullForceN');
 r.nativeRange=await pull.evaluate(e=>({min:e.min,max:e.max,step:e.step,value:e.value}));save();
 assert.deepEqual(r.nativeRange,{min:'0',max:'40',step:'0.5',value:'8'});
 await pull.press('End');await theta(p,110,40);await waitFrames(p);
 const neg=await frame(p,r,'03-native-negative-moment-and-reaction',110,40);panel(neg);
 assert.ok(neg.check.o.R.x<0&&neg.check.o.R.y<0&&neg.check.o.C<0);
 await p.waitForTimeout(160);assert.deepEqual((await inspect(p)).s,neg.read.s);
 await pull.press('Home');await theta(p,110,0);await waitFrames(p);
 const slack=await frame(p,r,'04-native-slack-and-positive-couple',110,0);panel(slack);
 assert.ok(slack.check.o.C>0&&slack.check.rope.dash.length===2);
 r.returnStock=await select(p);await theta(p,60,8);await waitFrames(p);
 assert.deepEqual((await inspect(p)).s,s.read.s);
 await details(p,'equilibrium-layer-ropes');
 const layer=k=>get(p,'equilibrium-layer-'+k);
 const keep=await canvas(p).evaluate(e=>e.toDataURL('image/png'));
 r.layers=[];
 for(const k of ['ropes','triangle']){
  assert.equal(await layer(k).isChecked(),true);await layer(k).click();await waitFrames(p);
  const x=await inspect(p),off=deep(x,60,8,{forces:k!=='ropes',tri:k!=='triangle'});
  assert.deepEqual(x.s,s.read.s);
  const changed=await canvas(p).evaluate(e=>e.toDataURL('image/png'));assert.notEqual(changed,keep);
  await layer(k).click();await waitFrames(p);
  assert.equal(await canvas(p).evaluate(e=>e.toDataURL('image/png')),keep);
  r.layers.push({k,off:memo(off),back:hash(keep)});save();
 }
 await layer('angle-curve').click();await waitFrames(p);
 const angle=await frame(p,r,'05-real-fixed-rod-angle-curve',60,8,'simulation-canvas',{forces:true,tri:false});
 assert.equal(angle.read.view,'angle-curve');
 assert.ok(angle.read.stroke.labels.some(l=>l.text==='解析力—角度函数'));
 await layer('angle-curve').click();await waitFrames(p);
 assert.deepEqual((await inspect(p)).s,s.read.s);
 assert.equal(await canvas(p).evaluate(e=>e.toDataURL('image/png')),keep);
}
const memo=off=>({n:off.shafts.length,hasCouple:!!off.arc});
async function presentation(p,r){
 await open(p,r);await projector(p);await fullscreen(p);
 const direct=await frame(p,r,'06-native-1024-free-presenter',60,8);formulas(direct);save();
 await get(p,'btn-toggle-story').click();
 await p.getByRole('button',{name:/第 6 镜.*定杆/}).click();await theta(p,60,8);await waitFrames(p);
 const story=await frame(p,r,'07-native-1024-generated-story6',60,8);formulas(story);save();
 await get(p,'btn-toggle-story').click();await get(p,'btn-exit-fullscreen-speech').click();await waitFrames(p);
 r.restored=await inspect(p);oracle(r.restored.s,60,8);
}
async function wide(p,r){
 await open(p,r);await projector(p);await fullscreen(p);
 const w=await frame(p,r,'08-native-4k-projector-static-stock',60,8);formulas(w);save();
}
async function download(p,id,n){
 const [a]=await Promise.all([p.waitForEvent('download'),get(p,id).click()]);await a.saveAs(f(n));
 return ref(n,fs.readFileSync(f(n)));
}
async function exportIt(p,r){
 await open(p,r);
 if(await get(p,'btn-export-studio').isVisible())await get(p,'btn-export-studio').click();
 else{await menu(p);await get(p,'btn-export-studio-menu').click();}
 await get(p,'tab-export-svg').click();await get(p,'svg-preview-box').locator('svg').first().waitFor({state:'visible'});
 r.svg=await download(p,'btn-download-svg','09-real-stock-fixed-rod-worksheet.svg');save();
 await get(p,'tab-export-media').click();r.scene=await download(p,'btn-export-preset-json','10-real-stock-fixed-rod-scene.json');save();
}
async function svgFile(p,r){
 await p.goto(pathToFileURL(f('09-real-stock-fixed-rod-worksheet.svg')).href);await waitFrames(p);
 r.photo=await shot(p,'11-actual-svg-original-900x860.png');
 r.read=await p.evaluate(()=>{
  const s=document.querySelector('svg');if(!s)return null;
  const b=t=>{const r=t.getBBox();return [r.x,r.y,r.width,r.height]};
  const ls=[...s.children].filter(x=>x.tagName==='line').slice(0,34);
  return {size:[s.getAttribute('width'),s.getAttribute('height')],texts:[...s.querySelectorAll('text')].map(t=>[t.textContent,b(t)]),
   lines:ls.map(l=>Object.fromEntries(['x1','y1','x2','y2','stroke','stroke-dasharray','stroke-width','marker-end'].map(k=>[k,l.getAttribute(k)]))),
   paths:[...s.children].filter(x=>x.tagName==='polyline'||x.tagName==='path').slice(0,8).map(t=>[t.tagName,t.getAttribute('points')??t.getAttribute('d'),b(t)])};
 });save();
 assert.deepEqual(r.read.size,['900','860']);
 for(const v of ['Mₒ=10.77 N·m','R=13.29N','T=8.00N','mg=19.60N','固支 O','P'])assert.ok(r.read.texts.some(t=>t[0]===v),'actual print text '+v);
 const shafts=r.read.lines.filter(q=>q['marker-end']);assert.equal(shafts.length,6);
 const key=(q,end)=>[Number(q['x'+end]),Number(q['y'+end])];
 for(const q of shafts.slice(0,3))assert.deepEqual(key(q,1),key(shafts[0],1));
 const tri=shafts.slice(3); for(let i=0;i<3;i++)assert.deepEqual(key(tri[i],2),key(tri[(i+1)%3],1),'original printed force polygon closure');
}
async function fileOrigin(p,r){
 const inScene=f('10-real-stock-fixed-rod-scene.json'),outHTML='12-actual-fixed-rod-stock-file.html';
 const scene=JSON.parse(fs.readFileSync(inScene,'utf8'));assert.ok(JSON.stringify(scene).includes('fixed-rod'));
 execFileSync('node',['apps/singlefile-exporter/export.mjs','--preset-file',inScene,'--out',f(outHTML)],{encoding:'utf8',stdio:'pipe',timeout:120000});
 r.html=ref(outHTML,fs.readFileSync(f(outHTML)));save();
 await p.goto(pathToFileURL(f(outHTML)).href,{waitUntil:'load'});
 await theta(p,60,8,'sf-canvas');await waitFrames(p);
 if(!(await get(p,'sf-parameter-panel').isVisible()))await get(p,'sf-toggle-parameters').click();
 const init=await frame(p,r,'13-native-file-origin-stock',60,8,'sf-canvas');panel(init);formulas(init);save();
 const q=get(p,'sf-param-pullForceN');r.range=await q.evaluate(e=>({min:e.min,max:e.max,step:e.step,value:e.value}));
 assert.deepEqual(r.range,{min:'0',max:'40',step:'0.5',value:'8'});
 await q.press('End');await theta(p,60,40,'sf-canvas');await waitFrames(p);
 const neg=await frame(p,r,'14-native-file-origin-negative-couple',60,40,'sf-canvas');panel(neg);formulas(neg);save();
 await q.press('Home');await theta(p,60,0,'sf-canvas');await waitFrames(p);
 const slack=await frame(p,r,'15-native-file-origin-slack',60,0,'sf-canvas');panel(slack);
 await get(p,'sf-preset-list').getByRole('button',{name:/定杆.*任意方向支承力与力矩/}).click();
 await p.getByRole('button',{name:'复位',exact:true}).click();
 await theta(p,60,8,'sf-canvas');await waitFrames(p);r.reset=(await inspect(p,'sf-canvas')).s;
 assert.deepEqual(r.reset,init.read.s);assert.equal(new URL(p.url()).protocol,'file:');
}
try{
 assert.equal(git('diff','--name-only',base,'HEAD','--',code,'apps','packages'),'','this pass only witnesses the actual product');
 const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
  const z=path.join(d,e.name);return e.isDirectory()?walk(z):[[path.relative(dist,z),hash(fs.readFileSync(z))]];
 });
 const manifest=walk(dist);
 rep.dist={files:manifest.length,sha256:hash(JSON.stringify(manifest)),index:hash(fs.readFileSync(path.join(dist,'index.html')))};
 rep.blobs=Object.fromEntries([code+'engine.ts',code+'plugin.ts',code+'presets.ts',code+'analysis.ts','apps/web/src/components/SimulationStage.tsx','apps/singlefile-exporter/src/SingleFileApp.tsx'].map(k=>[k,git('rev-parse','HEAD:'+k)]));
 const d=await startDistServer();server=d.server;origin=d.origin;browser=await launchBrowser();rep.browser=browser.version();
 await phase('real-angular-grip-moment-sign-reaction-and-held-layers',{width:1280,height:720},held);
 await phase('native-compact-and-generated-beat6',{width:1024,height:576},presentation);
 await phase('native-uHD-projector',{width:3840,height:2160},wide);
 await phase('actual-stock-svg-and-scene-exports',{width:1280,height:720},exportIt);
 if(fs.existsSync(f('09-real-stock-fixed-rod-worksheet.svg')))await phase('chromium-file-native-svg',{width:900,height:860},svgFile,true);
 if(fs.existsSync(f('10-real-stock-fixed-rod-scene.json')))await phase('true-offline-rod-and-signed-couple',{width:1280,height:800},fileOrigin,true);
}catch(e){rep.failure.push({name:'setup',error:String(e.stack??e)});}
finally{
 rep.status=rep.failure.length?'RAW_PARTIAL_OR_RED':'RAW_COMPLETE_AWAITS_INDEPENDENT_VISUAL';
 console.log(JSON.stringify(rep.phases.map(x=>[x.name,x.status,x.error])));save();
 await browser?.close();await new Promise(r=>server?server.close(r):r());
 if(rep.failure.length)process.exitCode=1;
}
