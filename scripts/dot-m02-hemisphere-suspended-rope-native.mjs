import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const base='271b710b4655acd21cfe0151ff9247923cd28cad',model='mech-dynamic-equilibrium',stock='hemisphere-suspended-rope';
const code='simulations/'+model+'/', dist=path.resolve('apps/web/dist'), out=path.resolve('artifacts/v4-m02-hemisphere-native-r1');
const f=n=>path.join(out,n),hash=b=>createHash('sha256').update(b).digest('hex');
const git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim();
fs.mkdirSync(out,{recursive:true});
const rep={base,head:git('rev-parse','HEAD'),run:process.env.GITHUB_RUN_ID,stock,
 scope:'Ideal point on a smooth spherical section with a lightweight pull toward one fixed point above it. Not rigging or real load advice. No simulated physical time of a sliding mass.',phases:[],failure:[]};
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


function ideal(angle,R,h){
 const th=angle*rad,H=R+h,P={x:-R*Math.sin(th),y:R*Math.cos(th)},S={x:0,y:H},PS=diff(S,P);
 const L=Math.hypot(PS.x,PS.y),N=M*R/H,T=M*L/H,n=mul(P,1/R),tau={x:n.y,y:-n.x};
 const forces=[mul(P,M/H),mul(PS,M/H),{x:0,y:-M}];
 const q=P.x*PS.x+P.y*PS.y,cap=Math.floor(Math.acos(R/H)/rad);
 close(n.x*tau.x+n.y*tau.y,0,1e-12);
 assert.ok(q>=0&&angle>=1&&angle<=cap,'a taut segment starts outward along the surface normal');
 assert.ok(H*Math.cos((cap+1)*rad)<R,'out-of-domain next whole degree would cross body');
 const sum=forces.reduce((x,y)=>({x:x.x+y.x,y:x.y+y.y}),{x:0,y:0});
 nearP(sum,{x:0,y:0},1e-11);
 return {angle,R,h,H,P,S,PS,L,N,T,n,tau,forces,q,cap,tLimit:M*h/H,tMinReachable:M*Math.hypot(-R*Math.sin(rad),H-R*Math.cos(rad))/H};
}
function oracle(s,angle,R=1,h=.6,t=0){
 const u=ideal(angle,R,h);close(s.angleDeg,angle);close(s.t,t);assert.equal(s.solutionDefined,1);
 close(s.force1,u.N);close(s.force2,u.T);close(s.ropeLengthM,u.L);close(s.netResidualN,0,1e-10);
 close(s.minPullForceN,u.tLimit);assert.ok(!('rodAxialForceN'in s)&&!('supportMomentNm'in s));
 return u;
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
   forms,annotations,panel:{t:panel?.dataset.sampleTime??null,angle:val('angleDeg'),force1:val('force1'),force2:val('force2'),minimum:val('minPullForceN'),length:val('ropeLengthM'),tZeroLimit:val('minPullForceN'),text:panel?.innerText??null},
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


function deep(r,angle,R=1,h=.6,views={forces:true,tri:true}){
 const o=oracle(r.s,angle,R,h),g=r.stroke;assert.ok(g);
 const width=r.rect.width,height=r.rect.height,mark=Math.max(1,Math.min(3,width/1280,height/720));
 const gr=['#334155','#cbd5e1'];
 const arc=g.polys.find(q=>q.pts.length===65&&gr.includes(q.ink));
 if(!r.vp){
  assert.ok(arc,'use the true 65-point file-host hemisphere to recover viewport');
  const [A,B]=[arc.pts[0],arc.pts.at(-1)],ppm=dist2(A,B)/(2*R);
  r.vp={width,height,scale:ppm/(Math.min(width,height)*.24),offsetX:(A.x+B.x)/2-.45*width,offsetY:(A.y+B.y)/2-.5*height};
 }
 assert.equal(r.rect.dpr,1);
 const col=[['#38bdf8','#0369a1'],['#f472b6','#9d174d'],['#fbbf24','#92400e']];
 const role=q=>col.findIndex(v=>v.includes(q.ink));
 const shafts=g.lines.filter(q=>!q.dash.length&&role(q)>=0&&Math.abs(q.w-2.6*mark)<1e-6);
 assert.equal(shafts.length,(views.forces?3:0)+(views.tri?3:0));
 assert.deepEqual(shafts.map(role),[...(views.forces?[0,1,2]:[]),...(views.tri?[2,0,1]:[])]);
 const p=map(r,o.P.x,o.P.y),s=map(r,o.S.x,o.S.y),zero=map(r,0,0);
 const scale=1.12/Math.max(M,o.N,o.T);
 const vs=o.forces.map(q=>diff(map(r,q.x*scale,q.y*scale),zero));
 let actual=null;
 const seg=(a,b,d)=>g.lines.find(q=>q.dash.length===(d?2:0)&&gr.includes(q.ink)&&dist2(q.pts[0],a)<1e-6&&dist2(q.pts[1],b)<1e-6);
 if(views.forces){
  assert.ok(arc&&arc.pts.length===65,'actual semicircle ink');
  arc.pts.forEach((u,i)=>nearP(u,map(r,R*Math.cos(i*Math.PI/64),R*Math.sin(i*Math.PI/64))));
  const radius=seg(zero,p,true),height=seg(zero,s,true),cord=seg(p,s,false);
  assert.ok(radius&&height&&cord,'actual OP plus PS equals OS, separate from projected forces');
  const nCircle=g.circles.find(x=>gr.includes(x.ink)&&dist2(x.p,p)<1e-6);
  assert.ok(nCircle,'contact point actually painted at real P');
  for(let i=0;i<3;i++){
   nearP(shafts[i].pts[0],p,1e-6,'real common contact-force origin P');
   nearP(diff(shafts[i].pts[1],p),vs[i],1e-6,'actual directions and force scale');
  }
  const r0=diff(p,zero),r1=diff(s,p);
  const projq=r0.x*r1.x+r0.y*r1.y;
  assert.ok(projq>0,'actual cord avoids the interior even at the legal limit');
  const tangOnScreen=diff(map(r,o.tau.x,o.tau.y),zero);
  close(vs[0].x*tangOnScreen.x+vs[0].y*tangOnScreen.y,0,1e-7,'N orthogonal to sphere tangent');
  actual={r1,r0,p,s,zero,projq,cord,radius,height};
 }
 if(views.tri){
  const l=shafts.slice(-3);
  nearP(l[0].pts[0],map(r,2.25,.55));
  for(let i=0;i<3;i++){
   nearP(diff(l[i].pts[1],l[i].pts[0]),vs[[2,0,1][i]]);
   nearP(l[i].pts[1],l[(i+1)%3].pts[0],1e-6,'true force-space head-to-tail closure');
  }
 }
 const labels=g.labels.filter(q=>/^(N=|T=|mg=|θ=|R=|h=|L=|S$|O$|力矢量三角形|准静态)/.test(q.text));
 const global=u=>({left:u.left+r.rect.left,right:u.right+r.rect.left,top:u.top+r.rect.top,bottom:u.bottom+r.rect.top});
 const overlay=[];
 for(const [name,box] of Object.entries(r.boxes)){
  if(!box)continue;
  for(const q of labels)if(overlap(global(q.box),box))overlay.push({kind:'label',text:q.text,box:name,p:global(q.box)});
  for(const q of shafts)if(crosses(onPage(r,q.pts[0]),onPage(r,q.pts[1]),box))overlay.push({kind:'shaft',role:role(q),box:name});
  if(actual&&crosses(onPage(r,p),onPage(r,s),box))overlay.push({kind:'rope',box:name});
  if(arc?.pts.some((u,i)=>i&&crosses(onPage(r,arc.pts[i-1]),onPage(r,u),box)))overlay.push({kind:'semicircle',box:name});
 }
 const pairs=[];
 for(let i=0;i<labels.length;i++)for(let j=i+1;j<labels.length;j++)if(overlap(labels[i].box,labels[j].box))pairs.push([labels[i].text,labels[j].text]);
 const outside=labels.filter(u=>u.box.left<0||u.box.top<0||u.box.right>r.rect.width||u.box.bottom>r.rect.height).map(u=>u.text);
 return {o,actual,shafts,labels,overlay,pairs,outside};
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
  c.stroke=function(...a){const q=w.get(this);if(tagged(this)&&q?.pts.length===2)cur(this).lines.push({pts:q.pts,ink:this.strokeStyle,w:this.lineWidth,dash:this.getLineDash()});if(tagged(this)&&q?.pts.length===65)cur(this).polys.push({pts:q.pts,ink:this.strokeStyle,w:this.lineWidth});return old.stroke.apply(this,a);};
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
 await waitState(p,35);await waitFrames(p);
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


async function frame(p,r,name,theta,R,h,id,views){
 const row={name,photo:await shot(p,name+'.png'),read:await inspect(p,id)};
 r.frames.push(row);save();row.check=deep(row.read,theta,R,h,views);save();return row;
}
function outputs(q){
 const v=q.read.panel,o=q.check.o;
 if(v.t!==null)close(Number(v.t),0);
 for(const [k,n] of [['angle',o.angle],['force1',o.N],['force2',o.T],['length',o.L],['tZeroLimit',o.tLimit]]){
  assert.equal(typeof v[k],'string','actual visible numeric '+k);
  close(parseFloat(v[k]),n,.000501,'displayed '+k);
 }
}
function formulas(q){
 const all=[...new Set(q.read.annotations.concat(q.read.forms.flatMap(x=>x.latex)))];
 const law=all.find(s=>s&&s.includes('N=\\frac{mgR}{R+h}')&&s.includes('T=\\frac{mgL}{R+h}'));
 assert.ok(law,'actual suspension formulas not the separate simple incline');
 const live=all.find(s=>s&&/\bN=[0-9].*\bT=[0-9]/s.test(s));
 if(live){
  close(Number(live.match(/\bN=([0-9.]+)/)?.[1]),q.check.o.N,.00501);
  close(Number(live.match(/\bT=([0-9.]+)/)?.[1]),q.check.o.T,.00501);
 }
 q.check.formula={law,live:live??null,limit:all.find(v=>v?.includes('\\min')||v?.includes('\\lim'))??null};
}
function theta(p,angle,R=1,h=.6,id='simulation-canvas',t=0){
 const u=ideal(angle,R,h);
 return p.waitForFunction(({angle,id,t,L,N,T})=>{
  const s=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.equilibriumRendered??'null');
  return s?.solutionDefined===1&&Math.abs(s.angleDeg-angle)<1e-8&&Math.abs(s.t-t)<1e-9&&Math.abs(s.ropeLengthM-L)<1e-9&&Math.abs(s.force1-N)<1e-9&&Math.abs(s.force2-T)<1e-9;
 },{angle,id,t,L:u.L,N:u.N,T:u.T});
}
async function drag(p,r,raw,capped){
 const init=await inspect(p),o=ideal(init.s.angleDeg,1,.6);
 const from=onPage(init,map(init,o.P.x,o.P.y));
 const goal=vec=>onPage(vec,map(vec,-Math.sin(raw*rad),Math.cos(raw*rad)));
 await p.mouse.move(from.x,from.y);await waitFrames(p);
 const hov=await inspect(p);
 const ring=hov.stroke.circles.find(q=>q.ink==='#f472b6'&&dist2(onPage(hov,q.p),from)<1e-6);
 const pth=[goal(hov)],row={from,raw,capped,cursor:hov.cursor,ring,targets:pth};
 r.drags??=[];r.drags.push(row);save();
 assert.equal(hov.cursor,'pointer');assert.ok(ring,'hover reaches the actual contact grip, not the anchor');
 await p.mouse.down();
 try{
  await p.mouse.move(pth[0].x,pth[0].y,{steps:4});await waitFrames(p);
  for(let i=0;i<2;i++){
   const sample=await inspect(p);if(sample.s.angleDeg===capped)break;
   const to=goal(sample);pth.push(to);await p.mouse.move(to.x,to.y);await waitFrames(p);
  }
 }finally{await p.mouse.up();}
 await theta(p,capped);await waitFrames(p);save();
}
async function more(p,id){
 const x=get(p,id);
 if(!(await x.isVisible()))await get(p,'right-control-panel').locator('details > summary').filter({hasText:'更多参数与图层'}).click();
 assert.ok(await x.isVisible());return x;
}
const range=q=>q.evaluate(e=>({min:e.min,max:e.max,step:e.step,val:e.value}));
async function held(p,r){
 await open(p,r);await theta(p,35);
 const a=await frame(p,r,'01-native-stock-point-and-forces',35,1,.6);outputs(a);
 await drag(p,r,0,1);const low=await frame(p,r,'02-native-contact-handle-lower-bound',1,1,.6);outputs(low);
 await drag(p,r,72,51);const high=await frame(p,r,'03-native-contact-handle-tangent-upper-cap',51,1,.6);outputs(high);
 close(low.read.s.force1,high.read.s.force1);assert.ok(low.read.s.force2<high.read.s.force2);
 const slide=get(p,'param-slider-sweepAngleDeg');
 r.angleBounds=[await range(slide)];assert.equal(r.angleBounds[0].max,'51');
 const radius=await more(p,'param-slider-radiusM'),height=await more(p,'param-slider-anchorHeightM');
 r.radius=await range(radius);r.height=await range(height);save();
 await radius.press('End');await theta(p,44,1.5,.6);
 r.radiusCapped=(await inspect(p)).s;r.angleBounds.push(await range(slide));assert.equal(r.angleBounds.at(-1).max,'44');
 await height.press('Home');await theta(p,28,1.5,.2);await waitFrames(p);
 r.angleBounds.push(await range(slide));assert.equal(r.angleBounds.at(-1).max,'28');
 const tight=await frame(p,r,'04-native-radius-height-domain-shrinks',28,1.5,.2);outputs(tight);await p.waitForTimeout(150);
 assert.deepEqual((await inspect(p)).s,tight.read.s);save();
 r.restoredSelection=await select(p);await theta(p,35);assert.deepEqual((await inspect(p)).s,a.read.s);
 await more(p,'equilibrium-layer-ropes');
 const keep=await canvas(p).evaluate(e=>e.toDataURL('image/png'));
 const layer=id=>get(p,'equilibrium-layer-'+id);
 r.layers=[];
 for(const k of ['ropes','triangle']){
  assert.equal(await layer(k).isChecked(),true);
  await layer(k).click();await waitFrames(p);
  const o=await inspect(p),c=deep(o,35,1,.6,{forces:k!=='ropes',tri:k!=='triangle'});
  const off=await canvas(p).evaluate(e=>e.toDataURL('image/png'));assert.notEqual(off,keep);
  assert.deepEqual(o.s,a.read.s);await layer(k).click();await waitFrames(p);
  assert.equal(await canvas(p).evaluate(e=>e.toDataURL('image/png')),keep);
  r.layers.push({layer:k,off:c.shafts.length,body:!!c.actual,offSHA:hash(off),restored:hash(keep)});save();
 }
 await layer('angle-curve').click();await waitFrames(p);
 const g=await frame(p,r,'05-native-angle-curve-support-is-horizontal',35,1,.6,'simulation-canvas',{forces:true,tri:false});
 assert.equal(g.read.view,'angle-curve');
 const mark=Math.max(1,Math.min(3,g.read.vp.width/1280,g.read.vp.height/720));
 const Blue=g.read.stroke.lines.filter(x=>x.ink==='#38bdf8'&&Math.abs(x.w-2.2*mark)<1e-6);
 assert.ok(Blue.length>=49,'real direction graph samples');
 const kids=Blue.flatMap(q=>q.pts.map(p=>p.y));
 close(Math.max(...kids)-Math.min(...kids),0,1e-6,'actual horizontal N across true angle samples');
 r.graphN={segments:Blue.length,y:kids[0]};save();
 await layer('angle-curve').click();await waitFrames(p);
 assert.deepEqual((await inspect(p)).s,a.read.s);assert.equal(await canvas(p).evaluate(e=>e.toDataURL('image/png')),keep);
}
async function compact(p,r){
 await open(p,r);await projector(p);await fullscreen(p);
 const a=await frame(p,r,'06-native-1024-free-sphere',35,1,.6);formulas(a);save();
 await get(p,'btn-toggle-story').click();
 await p.getByRole('button',{name:/第 4 镜.*光滑半球悬绳/}).click();await theta(p,35);await waitFrames(p);
 const s=await frame(p,r,'07-native-1024-generated-hemisphere4',35,1,.6);formulas(s);save();
 await get(p,'btn-toggle-story').click();await get(p,'btn-exit-fullscreen-speech').click();await theta(p,35);await waitFrames(p);
 r.restored=(await inspect(p)).s;assert.deepEqual(r.restored,a.read.s);
}
async function wide(p,r){
 await open(p,r);await projector(p);await fullscreen(p);
 const a=await frame(p,r,'08-native-uHD-sphere-projector',35,1,.6);formulas(a);save();
}
async function download(p,id,n){
 const [a]=await Promise.all([p.waitForEvent('download'),get(p,id).click()]);await a.saveAs(f(n));return ref(n,fs.readFileSync(f(n)));
}
async function exportIt(p,r){
 await open(p,r);
 if(await get(p,'btn-export-studio').isVisible())await get(p,'btn-export-studio').click();
 else{await menu(p);await get(p,'btn-export-studio-menu').click();}
 await get(p,'tab-export-svg').click();await get(p,'svg-preview-box').locator('svg').first().waitFor({state:'visible'});
 r.svg=await download(p,'btn-download-svg','09-native-sphere-stock.svg');save();
 await get(p,'tab-export-media').click();r.scene=await download(p,'btn-export-preset-json','10-native-sphere-scene.json');save();
}
async function svgFile(p,r){
 await p.goto(pathToFileURL(f('09-native-sphere-stock.svg')).href);await waitFrames(p);
 r.photo=await shot(p,'11-native-sphere-svg-900x860.png');
 r.read=await p.evaluate(()=>{
  const s=document.querySelector('svg');if(!s)return null;
  const b=t=>{const r=t.getBBox();return [r.x,r.y,r.width,r.height]};
  const ls=[...s.children].filter(x=>x.tagName==='line').slice(0,25);
  return {size:[s.getAttribute('width'),s.getAttribute('height')],texts:[...s.querySelectorAll('text')].map(t=>[t.textContent,b(t)]),
   lines:ls.map(l=>Object.fromEntries(['x1','y1','x2','y2','stroke','stroke-dasharray','stroke-width','marker-end'].map(k=>[k,l.getAttribute(k)]))),
   poly:[...s.children].find(x=>x.tagName==='polyline')?.getAttribute('points')};
 });save();
 assert.deepEqual(r.read.size,['900','860']);
 for(const s of ['N=12.25N','T=11.87N','mg=19.60N','S','O','R=1.0m','h=0.6m','L=0.97m'])assert.ok(r.read.texts.some(x=>x[0]===s),'actual print '+s);
 const [base,OS,OP,PS]=r.read.lines, svgPt=(l,i)=>[Number(l['x'+i]),Number(l['y'+i])];
 assert.ok(OS['stroke-dasharray']&&OP['stroke-dasharray']&&!PS['stroke-dasharray']);
 assert.deepEqual(svgPt(OS,1),svgPt(OP,1));assert.deepEqual(svgPt(OP,2),svgPt(PS,1));assert.deepEqual(svgPt(OS,2),svgPt(PS,2));
 const arr=r.read.lines.filter(q=>q['marker-end']);
 assert.equal(arr.length,6);
 for(const q of arr.slice(0,3))assert.deepEqual(svgPt(q,1),svgPt(OP,2));
 for(let j=0;j<3;j++)assert.deepEqual(svgPt(arr[3+j],2),svgPt(arr[3+(j+1)%3],1));
}
async function fileOrigin(p,r){
 const inScene=f('10-native-sphere-scene.json'),html='12-native-sphere-stock-file.html';
 assert.ok(JSON.stringify(JSON.parse(fs.readFileSync(inScene))).includes('hemisphere-suspension'));
 execFileSync('node',['apps/singlefile-exporter/export.mjs','--preset-file',inScene,'--out',f(html)],{encoding:'utf8',stdio:'pipe',timeout:120000});
 r.html=ref(html,fs.readFileSync(f(html)));save();
 await p.goto(pathToFileURL(f(html)).href,{waitUntil:'load'});await theta(p,35,1,.6,'sf-canvas');await waitFrames(p);
 if(!(await get(p,'sf-parameter-panel').isVisible()))await get(p,'sf-toggle-parameters').click();
 const a=await frame(p,r,'13-true-offline-sphere-stock',35,1,.6,'sf-canvas');outputs(a);formulas(a);save();
 const q=get(p,'sf-param-sweepAngleDeg');r.initialRange=await range(q);assert.equal(r.initialRange.max,'51');
 await q.press('End');await theta(p,51,1,.6,'sf-canvas');await waitFrames(p);
 const v=await frame(p,r,'14-true-offline-legal-rope-cap',51,1,.6,'sf-canvas');outputs(v);
 const home=get(p,'sf-param-anchorHeightM');await home.press('Home');
 await theta(p,33,1,.2,'sf-canvas');await waitFrames(p);
 const w=await frame(p,r,'15-true-offline-domain-after-h',33,1,.2,'sf-canvas');outputs(w);
 r.changedRange=await range(q);assert.equal(r.changedRange.max,'33');
 const option=get(p,'sf-preset-list').locator('button').filter({has:p.locator('[title="4. 光滑半球悬绳：相似三角形"]')});
 assert.equal(await option.count(),1);
 await option.click();await theta(p,35,1,.6,'sf-canvas');await waitFrames(p);assert.deepEqual((await inspect(p,'sf-canvas')).s,a.read.s);
 const dt=1/60,actualAngle=26+25*Math.sin(.9*dt+Math.asin(.36));
 await p.getByRole('button',{name:'单步',exact:true}).click();
 await theta(p,actualAngle,1,.6,'sf-canvas',dt);await waitFrames(p);r.demo=await inspect(p,'sf-canvas');
 await p.getByRole('button',{name:'复位',exact:true}).click();await theta(p,35,1,.6,'sf-canvas');await waitFrames(p);
 r.restored=(await inspect(p,'sf-canvas')).s;assert.deepEqual(r.restored,a.read.s);assert.equal(new URL(p.url()).protocol,'file:');
}
try{
 assert.equal(git('diff','--name-only',base,'HEAD','--',code,'apps','packages'),'','witness-only product snapshot');
 const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
  const z=path.join(d,e.name);return e.isDirectory()?walk(z):[[path.relative(dist,z),hash(fs.readFileSync(z))]];
 });
 const manifest=walk(dist);
 rep.dist={files:manifest.length,sha256:hash(JSON.stringify(manifest)),index:hash(fs.readFileSync(path.join(dist,'index.html')))};
 rep.blobs=Object.fromEntries([code+'engine.ts',code+'plugin.ts',code+'presets.ts',code+'analysis.ts','apps/web/src/components/SimulationStage.tsx','apps/singlefile-exporter/src/SingleFileApp.tsx'].map(k=>[k,git('rev-parse','HEAD:'+k)]));
 const d=await startDistServer();server=d.server;origin=d.origin;browser=await launchBrowser();rep.browser=browser.version();
 await phase('native-sphere-contact-grip-domain-and-held-layers',{width:1280,height:720},held);
 await phase('native-compact-and-generated-sphere4',{width:1024,height:576},compact);
 await phase('native-uHD-sphere-projector',{width:3840,height:2160},wide);
 await phase('real-sphere-stock-svg-scene-exports',{width:1280,height:720},exportIt);
 if(fs.existsSync(f('09-native-sphere-stock.svg')))await phase('native-file-origin-sphere-svg',{width:900,height:860},svgFile,true);
 if(fs.existsSync(f('10-native-sphere-scene.json')))await phase('true-offline-sphere-domain-and-restore',{width:1280,height:800},fileOrigin,true);
}catch(e){rep.failure.push({name:'setup',error:String(e.stack??e)});}
finally{
 rep.status=rep.failure.length?'RAW_PARTIAL_OR_RED':'RAW_COMPLETE_AWAITS_INDEPENDENT_VISUAL';
 console.log(JSON.stringify(rep.phases.map(x=>[x.name,x.status,x.error])));save();
 await browser?.close();await new Promise(r=>server?server.close(r):r());
 if(rep.failure.length)process.exitCode=1;
}
