import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const base='271b710b4655acd21cfe0151ff9247923cd28cad',model='mech-dynamic-equilibrium',stock='hemisphere-suspended-rope';
const code='simulations/'+model+'/', dist=path.resolve('apps/web/dist'), out=path.resolve('artifacts/v4-m02-hemisphere-native-r2');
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

const oldDir=path.resolve('sphere-native-r1');
const oldReport=JSON.parse(fs.readFileSync(path.join(oldDir,'report.json'),'utf8'));
assert.equal(oldReport.head,'5df3c70a9ce3222068f4113aadadb0a52ca101f5');
const prev=name=>{const q=oldReport.phases.flatMap(x=>x.frames).find(x=>x.name===name);assert.ok(q);return q;};
function unchanged(q,n){
 const o=prev(n);
 assert.deepEqual(q.read.s,o.read.s,'identical actual geometry state');
 for(let j=0;j<6;j++){
  const a=q.check.shafts[j],b=o.check.shafts[j];
  assert.equal(a.ink,b.ink);
  for(let i=0;i<2;i++)nearP(a.pts[i],b.pts[i],1e-6,'same actual force endpoints');
 }
 for(const k of ['zero','p','s'])nearP(q.check.actual[k],o.check.actual[k],1e-6,'same physical center/contact/anchor');
 assert.equal(q.check.overlay.length,0);
}
async function bounds(p,q){
 formulas(q);
 const o=q.check.o,v=q.check.formula.limit;
 assert.ok(v&&v.includes('(1+h/R)\\cos\\theta\\ge1'));
 assert.ok(v.includes('T_{\\min,[1^\\circ,'+o.cap+'^\\circ]}='+o.tMinReachable.toFixed(4)));
 assert.ok(v.includes('\\lim_{\\theta\\to0^+}T='+o.tLimit.toFixed(4)));
 assert.ok(v.includes('\\theta=0^\\circ:\\ N+T=mg\\ (\\text{分配不唯一})'));
 const item=p.locator('[data-formula-id="eq-bound"]').first();
 assert.ok(await item.isVisible());
 const box=await item.evaluate(e=>({r:e.getBoundingClientRect().toJSON(),inner:[...e.querySelectorAll('.pf-katex-row,.katex')].map(q=>({w:q.clientWidth,s:q.scrollWidth,h:q.getBoundingClientRect().height}))}));
 assert.ok(box.inner.length&&box.inner.every(x=>!x.w||x.s<=x.w+2));
 q.check.boundBox=box;save();
}
async function compactNew(p,r){
 await open(p,r);await projector(p);await fullscreen(p);
 const q=await frame(p,r,'21-actual-revised-1024-hemisphere-domain',35,1,.6);
 unchanged(q,'06-native-1024-free-sphere');await bounds(p,q);
}
async function uHDNew(p,r){
 await open(p,r);await projector(p);await fullscreen(p);
 const q=await frame(p,r,'22-actual-revised-4K-hemisphere-domain',35,1,.6);
 unchanged(q,'08-native-uHD-sphere-projector');assert.deepEqual(q.check.labels,prev('08-native-uHD-sphere-projector').check.labels);
 await bounds(p,q);
}
async function printSave(p,r){
 await open(p,r);
 if(await get(p,'btn-export-studio').isVisible())await get(p,'btn-export-studio').click();
 else{await menu(p);await get(p,'btn-export-studio-menu').click();}
 await get(p,'tab-export-svg').click();await get(p,'svg-preview-box').locator('svg').first().waitFor({state:'visible'});
 const name='23-actual-revised-hemisphere-stock.svg';
 const [a]=await Promise.all([p.waitForEvent('download'),get(p,'btn-download-svg').click()]);
 await a.saveAs(f(name));r.svg=ref(name,fs.readFileSync(f(name)));save();
}
async function printSvg(p,r){
 const oldFile=fs.readFileSync(path.join(oldDir,'09-native-sphere-stock.svg'));
 assert.equal(hash(oldFile),'b862ba8ed20cc285d6830134bf7905f6ac7a34dd49597a101ece9e0a6cc16b9a');
 await p.goto(pathToFileURL(f('23-actual-revised-hemisphere-stock.svg')).href);await waitFrames(p);
 r.photo=await shot(p,'24-true-revised-native-svg-900x860.png');
 r.read=await p.evaluate(raw=>{
  const now=document.querySelector('svg'),old=new DOMParser().parseFromString(raw,'image/svg+xml').documentElement;
  const coords=l=>['x1','y1','x2','y2'].map(k=>Number(l.getAttribute(k)));
  const B=t=>{const q=t.getBBox();return {x:q.x,y:q.y,w:q.width,h:q.height}};
  const arr=s=>[...s.children].filter(t=>t.tagName==='line');
  const oldLines=arr(old);
  const newLines=arr(now);
  const oldCurves=oldLines.map(coords).filter(q=>q[2]-q[0]>1&&q[2]-q[0]<9&&q[1]>540&&q[3]>540);
  const traj=[...now.children].filter(t=>t.tagName==='polyline').map(v=>({points:v.getAttribute('points').trim().split(/\s+/).map(w=>w.split(',').map(Number)),d:v.getAttribute('stroke-dasharray'),w:v.getAttribute('stroke-width')}));
  const vg=[...old.children].filter(v=>v.tagName==='polyline').map(v=>v.getAttribute('points').trim().split(/\s+/).map(w=>w.split(',').map(Number)));
  const oldArrows=oldLines.filter(l=>l.hasAttribute('marker-end')).map(coords),newArrows=newLines.filter(l=>l.hasAttribute('marker-end')).map(coords);
  const structure=[oldLines.slice(0,4).map(coords),newLines.slice(0,4).map(coords)];
  const texts=[...now.children].filter(x=>x.tagName==='text').map(x=>[x.textContent,B(x)]);
  const swatches=newLines.filter(x=>['1.2','1.35'].includes(x.getAttribute('stroke-width'))).map(x=>({seg:coords(x),dash:x.getAttribute('stroke-dasharray')}));
  return {size:[now.getAttribute('width'),now.getAttribute('height')],oldCurves,traj,vg,oldArrows,newArrows,structure,texts,swatches};
 },oldFile.toString('utf8'));save();
 const w=r.read;assert.deepEqual(w.size,['900','860']);
 assert.deepEqual(w.oldArrows,w.newArrows);assert.equal(w.newArrows.length,6);
 assert.deepEqual(w.structure[0],w.structure[1]);assert.deepEqual(w.vg[0],w.traj[0].points);
 assert.equal(w.oldCurves.length,100);assert.equal(w.traj.length,3);
 for(let i=0;i<2;i++){
  const a=w.oldCurves.slice(50*i,50*(i+1));
  assert.deepEqual(w.traj[i+1].points,[a[0].slice(0,2),...a.map(l=>l.slice(2))],'all native printed trace coordinates exact across the old intersection');
 }
 assert.deepEqual(w.traj.slice(1).map(a=>[a.points.length,a.d]),[[51,null],[51,'5,4']]);
 assert.deepEqual(w.swatches.map(a=>a.dash),[null,'5,4']);
 const getText=t=>{const x=w.texts.find(l=>l[0]===t);assert.ok(x);return x[1];};
 const RR=getText('R=1.0m'),TT=getText('T=11.87N'),x=w.structure[1][1][0];
 const rGap=RR.x-x,tGap=x-(TT.x+TT.w);
 r.gaps={rGap,tGap,OSx:x,T:TT,R:RR};save();
 assert.ok(rGap>=12&&tGap>=12,'both real corrected text boxes clear OS');
}
async function fileNew(p,r){
 const file=path.join(oldDir,'10-native-sphere-scene.json'),name='25-new-actual-sphere-sealed-file.html';
 const fb=fs.readFileSync(file);
 r.scene=ref(path.basename(file),fb);assert.equal(r.scene.sha256,'87303ddc8ce97c202e61a74ce74cbf3718b2c7bb6c43410d6e768aeee9587274');
 execFileSync('node',['apps/singlefile-exporter/export.mjs','--preset-file',file,'--out',f(name)],{encoding:'utf8',stdio:'pipe',timeout:120000});
 r.html=ref(name,fs.readFileSync(f(name)));save();
 await p.goto(pathToFileURL(f(name)).href,{waitUntil:'load'});await theta(p,35,1,.6,'sf-canvas');await waitFrames(p);
 if(!(await get(p,'sf-parameter-panel').isVisible()))await get(p,'sf-toggle-parameters').click();
 await p.locator('#sf-parameter-panel [data-formula-id="eq-bound"]').scrollIntoViewIfNeeded();await waitFrames(p);
 const a=await frame(p,r,'26-true-file-origin-revised-pole-limit',35,1,.6,'sf-canvas');
 unchanged(a,'13-true-offline-sphere-stock');await bounds(p,a);
 const h=get(p,'sf-param-anchorHeightM');
 assert.equal(await h.inputValue(),'0.6');
 await h.press('ArrowLeft');await theta(p,35,1,.5,'sf-canvas');await waitFrames(p);
 await p.locator('#sf-parameter-panel [data-formula-id="eq-bound"]').scrollIntoViewIfNeeded();await waitFrames(p);
 const w=await frame(p,r,'27-true-file-origin-changed-ratio-formula',35,1,.5,'sf-canvas');await bounds(p,w);
 assert.equal(new URL(p.url()).protocol,'file:');
}
try{
 const changed=git('diff','--name-only',base,'HEAD','--',code,'apps','packages').split('\n').filter(Boolean).sort();
 assert.deepEqual(changed,[code+'hemisphereClassroomRange.test.ts',code+'plugin.ts'].sort());
 const x=git('show',base+':'+code+'plugin.ts'),y=git('show','HEAD:'+code+'plugin.ts');
 for(const [a,b] of [['export function equilibriumGeometry','export const mechDynamicEquilibriumPlugin'],['  getParamFields:','  presets:'],['  getControlHandles:','  exportDiagramIR:'],['  renderCanvas:','export default']]){
  assert.equal(x.slice(x.indexOf(a),x.indexOf(b)),y.slice(y.indexOf(a),y.indexOf(b)),'exact unchanged geometry/host-input/Canvas '+a);
 }
 const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
  const z=path.join(d,e.name);return e.isDirectory()?walk(z):[[path.relative(dist,z),hash(fs.readFileSync(z))]];
 });
 const manifest=walk(dist);
 rep.dist={files:manifest.length,sha256:hash(JSON.stringify(manifest)),index:hash(fs.readFileSync(path.join(dist,'index.html')))};
 rep.blobs=Object.fromEntries([code+'engine.ts',code+'plugin.ts',code+'presets.ts',code+'analysis.ts','apps/web/src/components/SimulationStage.tsx','apps/singlefile-exporter/src/SingleFileApp.tsx'].map(k=>[k,git('rev-parse','HEAD:'+k)]));
 const d=await startDistServer();server=d.server;origin=d.origin;browser=await launchBrowser();rep.browser=browser.version();
 await phase('native-1024-revised-domain-only',{width:1024,height:576},compactNew);
 await phase('native-uHD-revised-domain-only',{width:3840,height:2160},uHDNew);
 await phase('actual-revised-stock-svg-export',{width:1280,height:720},printSave);
 if(fs.existsSync(f('23-actual-revised-hemisphere-stock.svg')))await phase('true-readback-native-svg-annotations-and-line-styles',{width:900,height:860},printSvg,true);
 await phase('real-file-origin-revised-formula-same-scene',{width:1280,height:800},fileNew,true);
}catch(e){rep.failure.push({name:'setup',error:String(e.stack??e)});}
finally{
 rep.status=rep.failure.length?'RAW_PARTIAL_OR_RED':'RAW_COMPLETE_AWAITS_INDEPENDENT_VISUAL';
 console.log(JSON.stringify(rep.phases.map(x=>[x.name,x.status,x.error])));save();
 await browser?.close();await new Promise(r=>server?server.close(r):r());
 if(rep.failure.length)process.exitCode=1;
}
