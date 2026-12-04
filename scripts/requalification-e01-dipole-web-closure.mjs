import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const model='em-electrostatic-field',preset='dipole-opposite-charges',dist='apps/web/dist',out='artifacts/e01-dipole-native';
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),product=process.env.PHYSFORGE_PRODUCT_SHA,kind=process.env.PHYSFORGE_E01_SCOPE;
const h=b=>createHash('sha256').update(b).digest('hex'),R=JSON.parse;
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
 const f=path.join(d,e.name);return e.isDirectory()?walk(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),h(fs.readFileSync(f))]];
});
fs.mkdirSync(out,{recursive:true});
const report={model,preset,source,product,kind,phase:{},raw:{},holds:[],red:[],errors:[],externalRequests:[],status:'PENDING'};
let browser,server,origin,current,error;
const id=(p,k)=>p.getByTestId(k);
const near=(a,b,d,s)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=d,s+': '+a+' vs '+b);
const settle=(p,n=4)=>p.evaluate(async n=>{await document.fonts.ready;for(let i=0;i<n;i++)await new Promise(requestAnimationFrame);},n);
const capture=async(p,name,node)=>{
 const opts={path:path.join(out,name),timeout:12000};const b=node?await node.screenshot(opts):await p.screenshot(opts);
 report.raw[name]={bytes:b.length,sha256:h(b),viewport:p.viewportSize(),type:node?'original actual browser element screenshot':'original actual native viewport'};
 return name;
};
async function phase(p,k,fn){
 try{await fn();report.phase[k]='SCOPED_ASSERTED_AWAITING_ORIGINAL_REVIEW';}
 catch(e){error??=e;report.phase[k]='RED_PRESERVE';report.red.push({k,error:String(e.stack??e)});if(!p.isClosed())await capture(p,'stopped-'+k+'.png').catch(()=>{});}
}
function oracle(x,y,a,b){
 const ra=(x-a)**2+y*y+1e-4,rb=(x-b)**2+y*y+1e-4;
 const ca=3/Math.pow(ra,1.5),cb=-3/Math.pow(rb,1.5);
 return {phi:3/Math.sqrt(ra)-3/Math.sqrt(rb),Ex:ca*(x-a)+cb*(x-b),Ey:(ca+cb)*y};
}
const cosine=(a,b)=> (a[0]*b[0]+a[1]*b[1])/(Math.hypot(...a)*Math.hypot(...b));
const stats=a=>({n:a.length,min:a.length?Math.min(...a):null,max:a.length?Math.max(...a):null});
function instrumentation(){
 const proto=CanvasRenderingContext2D.prototype,by=new WeakMap();
 const good=c=>['simulation-canvas','sf-canvas'].includes(c.canvas.dataset?.testid);
 const fresh=()=>({xy:[],arc:null,shape:null,charged:[],lines:[],words:[]});
 const F=c=>{if(!by.has(c.canvas))by.set(c.canvas,fresh());return by.get(c.canvas);};
 const tx=(c,x,y)=>{const m=c.getTransform(),d=c.canvas,r=d.getBoundingClientRect();
  return [(m.a*x+m.c*y+m.e)*r.width/d.width,(m.b*x+m.d*y+m.f)*r.height/d.height];};
 for(const s of ['clearRect','fillRect']){
  const f=proto[s];proto[s]=function(x,y,w,h){
   const m=this.getTransform();
   if(good(this)&&x===0&&y===0&&w*m.a>=this.canvas.width-2&&h*m.d>=this.canvas.height-2)by.set(this.canvas,fresh());
   return f.apply(this,arguments);
  };
 }
 const start=proto.beginPath;proto.beginPath=function(){
  if(good(this)){const f=F(this);f.xy=[];f.arc=null;f.shape=null;}return start.apply(this,arguments);
 };
 for(const s of ['moveTo','lineTo']){
  const f=proto[s];proto[s]=function(x,y){if(good(this))F(this).xy.push(tx(this,x,y));return f.apply(this,arguments);};
 }
 const arc=proto.arc;proto.arc=function(x,y,r,a,b){
  if(good(this)&&Math.abs(b-a)>6.1){const p=tx(this,x,y);F(this).arc={p,r:tx(this,x+r,y)[0]-p[0]};}
  return arc.apply(this,arguments);
 };
 const rr=proto.roundRect;proto.roundRect=function(x,y,w,h,a){
  if(good(this)&&w===200&&h===114)F(this).shape=[...tx(this,x,y),...tx(this,x+w,y+h)];
  return rr.apply(this,arguments);
 };
 const fill=proto.fill;proto.fill=function(){
  if(good(this)&&F(this).arc&&typeof this.fillStyle==='string'){
   const s=this.fillStyle.toLowerCase(),cat=['#fb7185','#be123c'].includes(s)?'+':
      ['#38bdf8','#0369a1'].includes(s)?'−':['#4ade80','#166534'].includes(s)?'trial':null;
   if(cat)F(this).charged.push({...F(this).arc,cat,color:s});
  }
  return fill.apply(this,arguments);
 };
 const stroke=proto.stroke;proto.stroke=function(){
  if(good(this)){
   const f=F(this),dash=this.getLineDash(),color=this.strokeStyle;
   if(f.xy.length>=2&&(dash.join(',')==='4,3'||typeof color==='string'&&
     /(?:56,\s*189,\s*248|3,\s*105,\s*161|#38bdf8|#0369a1|#fbbf24|#92400e)/i.test(color))){
     f.lines.push({pts:f.xy.slice(),color,lw:this.lineWidth,dash});
   }
   if(f.shape)f.profile=f.shape;
  }return stroke.apply(this,arguments);
 };
 const text=proto.fillText;proto.fillText=function(t,x,y){
  if(good(this)&&/^(?:q[₁₂]=|\+|−|φ\* 剖面|2\.8 x\/m)/.test(t)){
   const m=this.measureText(t);
   F(this).words.push({t,font:this.font,ink:[...tx(this,x-m.actualBoundingBoxLeft,y-m.actualBoundingBoxAscent),
    ...tx(this,x+m.actualBoundingBoxRight,y+m.actualBoundingBoxDescent)],color:this.fillStyle,p:tx(this,x,y)});
  }return text.apply(this,arguments);
 };
 const J=window.document;
 window.__dipTrace=[];
 for(const type of ['pointerdown','pointermove','pointerup','change','click'])J.addEventListener(type,e=>{
  const target=e.target;const hit=target.closest?.('[data-testid=simulation-canvas],[data-testid=ruler-handle-0],[data-testid=ruler-handle-1],input,[data-testid=btn-step],[data-testid=btn-reset]');
  if(hit&&(type!=='pointermove'||e.buttons)&&window.__dipTrace.length<3000)window.__dipTrace.push({
   type,trusted:e.isTrusted,tag:hit.dataset.testid??hit.closest('label')?.textContent?.trim()??hit.localName,
   x:e.clientX??null,y:e.clientY??null,check:hit.type==='checkbox'?hit.checked:null,wallMs:performance.now()});
 },true);
 window.__dipRead=(local)=>{
  const el=J.querySelector('[data-testid="'+(local?'sf-canvas':'simulation-canvas')+'"]');
  const r=el?.getBoundingClientRect(),v=by.get(el);
  const chrome=['right-control-panel','floating-scope-dock','fullscreen-formula','fullscreen-title','fullscreen-controls','story-hud'].flatMap(k=>{
   const q=J.querySelector('[data-testid="'+k+'"]')?.getBoundingClientRect();return q?.width?[{k,box:[q.x,q.y,q.right,q.bottom]}]:[];
  });
  return v&&r?{stage:[r.x,r.y,r.width,r.height,el.width,el.height],theme:J.documentElement.dataset.theme??null,chrome,
    charge:v.charged.slice(-14),s:v.lines.slice(),text:v.words.slice(-32),profile:v.profile??null}:null;
 };
}
const sample=(p,local=false)=>p.evaluate(v=>window.__dipRead(v),local);
async function context(w=1280,hh=720,offline=false){
 const c=await browser.newContext({viewport:{width:w,height:hh},deviceScaleFactor:1,locale:'zh-CN',offline,serviceWorkers:'block',acceptDownloads:true});
 await c.addInitScript(instrumentation);const p=await c.newPage();p.setDefaultTimeout(12000);
 p.on('pageerror',e=>report.errors.push(e.message));
 p.on('request',r=>{if(/^https?:/.test(r.url())&&(offline||!r.url().startsWith(origin+'/')))report.externalRequests.push(r.url());});
 return {p,c};
}
async function opening(p,local=false){
 if(local){
  await p.goto(pathToFileURL(path.resolve(out,model+'.html')).href,{waitUntil:'domcontentloaded'});
  const q=p.locator('[data-preset-id="'+preset+'"]');await q.scrollIntoViewIfNeeded();await q.click();
 }else{
  const u=new URL(origin+'/PhysForge/');u.searchParams.set('model',model);u.searchParams.set('preset',preset);
  await p.goto(u.href,{waitUntil:'domcontentloaded'});
  await p.waitForFunction(k=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===k,model);
  const q=id(p,'preset-select');await q.waitFor({state:'visible'});if(await q.inputValue()!==preset)await q.selectOption(preset);
 }
 await p.waitForFunction(local=>window.__dipRead(local)?.charge?.some(x=>x.cat==='−'),local);await settle(p);
}
function geo(c,a,b){
 assert.ok(c,'actual painted electrostatic canvas available');
 const plus=c.charge.find(q=>q.cat==='+'),minus=c.charge.find(q=>q.cat==='−'),trial=c.charge.find(q=>q.cat==='trial');
 assert.ok(plus&&minus&&plus.p[0]<minus.p[0],'native signed sources on the axial left and right');
 assert.ok(c.text.some(x=>x.t==='+')&&c.text.some(x=>x.t==='−')&&c.text.some(x=>x.t==='q₁=+3 μC')&&c.text.some(x=>x.t==='q₂=-3 μC'),'same actual charge annotation values and signs');
 near(plus.p[1],minus.p[1],.08,'same longitudinal axis');
 const k=(minus.p[0]-plus.p[0])/(b-a),origin=plus.p[0]-a*k,Y=plus.p[1];
 assert.ok(k>40);
 const world=p=>[(p[0]-origin)/k,(Y-p[1])/k],screen=(x,y)=>[origin+x*k,Y-y*k];
 const dash=c.s.filter(x=>x.dash.join(',')==='4,3');
 const field=c.s.filter(x=>/^rgba/.test(x.color)&&!x.dash.length&&x.pts.length>=3&&Math.abs(x.lw-1.5)<.01);
 const arrows=c.s.filter(x=>['#38bdf8','#0369a1'].includes(x.color)&&x.pts.length===2&&Math.abs(x.lw-1.5)<.01);
 const prof=c.s.find(x=>['#fbbf24','#92400e'].includes(x.color)&&x.pts.length===101);
 return {plus,minus,trial,trialXY:trial?world(trial.p):null,k,origin,Y,world,screen,dash,field,arrows,prof,words:c.text,profile:c.profile,stage:c.stage,chrome:c.chrome,theme:c.theme};
}
function axisOracles(g,a,b){
 assert.deepEqual([g.dash.length,g.field.length,g.arrows.length,g.prof?1:0],[9,18,18,1],
  'record the entire native 46-stroke family with visually distinct contour, line, arrow and profile roles');
 const m=(a+b)/2,midA=oracle(m,0,a,b);
 near(midA.phi,0,1e-12,'equal opposite applied charges midpoint phi');near(midA.Ey,0,1e-12,'centre transverse field');
 assert.ok(midA.Ex>0);
 const dir=g.arrows.map(z=>{const [w,p]=z.pts.map(g.world),f=oracle(...w,a,b);
  return {w,p,cos:cosine([p[0]-w[0],p[1]-w[1]],[f.Ex,f.Ey])};});
 const c=g.dash.map(path=>path.pts.map(g.world)).filter(pts=>pts.length>=24)
  .filter(pts=>pts.every(([x])=>Math.abs(x-m)<.020)).sort((a,b)=>b.length-a.length)[0];
 assert.ok(c&&c.length>=24,'native zero-potential perpendicular bisector is actually rendered');
 const ang=[];
 for(let i=0;i+1<c.length;i+=2){const [x,y]=c[i],v=c[i+1],{Ex,Ey}=oracle(x,y,a,b);
  if(Math.hypot(x-v[0],y-v[1])>.005)ang.push(Math.abs(cosine([v[0]-x,v[1]-y],[Ex,Ey])));}
 const nearAxis=dir.filter(x=>Math.abs(x.w[0]-m)<.60&&Math.abs(x.w[1])<.30).sort((x,y)=>Math.abs(x.w[1])-Math.abs(y.w[1]))[0];
 assert.ok(dir.every(x=>x.cos>.998),'every rendered directional arrow has the correct local field sense');
 assert.ok(nearAxis&&nearAxis.p[0]>nearAxis.w[0],'an actual central/inter-source arrow points from positive to negative');
 assert.ok(ang.length>20&&Math.max(...ang)<.025);
 // Primary Canvas profile is its own drawn chart, not a number typed into a fixture.
 const q=g.prof?.pts;assert.ok(q,'actual 101-sample plot drawn on the stage');const [left,top,right,bottom]=g.profile;
 const u=(right-left)/200,vMax=Math.max(1,...q.map((_,i)=>Math.abs(oracle(-2.8+.056*i,.25,a,b).phi)));
 assert.ok(q.length===101&&u>0&&bottom>top);
 const pr=q.map((p,i)=>({x:-2.8+.056*i,drawPhi:(60-(p[1]-top)/u)*vMax/32,exact:oracle(-2.8+.056*i,.25,a,b).phi}));
 assert.ok(pr.every(x=>Math.abs(x.drawPhi-x.exact)<1e-8),'actual plotted heights use the correct normalized potential slice');
 near(pr[50].drawPhi,oracle(0,.25,a,b).phi,1e-8,'actual plotted sample at x=0');
 return {a,b,separation:b-a,m,midA,rendered:{fields:g.field.length,contourLevels:g.dash.length,arrows:dir,centralArrow:nearAxis,
  zeroContour:c,constraintCos:stats(ang),phiResidualZero:stats(c.map(([x,y])=>Math.abs(oracle(x,y,a,b).phi))),profile:pr}};
}
async function htmlReadouts(p,a,b,g,local=false){
 assert.ok(g.trialXY,'physical test-particle pose in rendered stage; this is not a made-up midpoint probe');
 const out={};
 for(const k of ['phi','Ex','Ey','eMag'])out[k]=await id(p,(local?'sf-':'')+'electro-'+k).textContent();
 const actual=oracle(...g.trialXY,a,b);
 for(const k of ['phi','Ex','Ey'])near(parseFloat(out[k]),actual[k],.00051,'native displayed normalized '+k);
 near(parseFloat(out.eMag),Math.hypot(actual.Ex,actual.Ey),.00051,'native displayed normalized |E|');
 assert.ok(out.phi.includes('Φ₀')&&out.Ex.includes('E₀')&&out.Ey.includes('E₀'));
 return {readouts:out,particle:g.trialXY,oracle:actual,t:Number(await id(p,local?'sf-electro-readouts':'electro-readouts').getAttribute('data-sample-time'))};
}
async function drag(p,x,y,xx,yy){
 await p.mouse.move(x,y);await p.mouse.down();
 try{await p.mouse.move(xx,yy,{steps:8});}finally{await p.mouse.up();}
}
const smallG=g=>({...g,world:undefined,screen:undefined,dash:undefined,field:undefined,arrows:undefined,prof:undefined});

async function signedSourceInk(p,g,local=false){
 const testid=local?'sf-canvas':'simulation-canvas';
 return id(p,testid).evaluate(async (c,centres)=>{
  const rect=c.getBoundingClientRect(),a=c.getContext('2d'),sx=c.width/rect.width,sy=c.height/rect.height;
  const samples=centres.map((xy,j)=>{
   const x=Math.round(xy[0]*sx),y=Math.round(xy[1]*sy),d=a.getImageData(x-5,y-5,11,11).data,ink=[];
   for(let k=0;k<121;k++)if(d[4*k]<45&&d[4*k+1]<55&&d[4*k+2]<77&&d[4*k+3]===255)ink.push([k%11-5,Math.floor(k/11)-5]);
   return {sign:j===0?'+':'−',canvasPixel:[x,y],count:ink.length,ink};
  });
  const buf=a.getImageData(0,0,c.width,c.height);
  const hash=crypto.subtle?[...new Uint8Array(await crypto.subtle.digest('SHA-256',buf.data))].map(x=>x.toString(16).padStart(2,'0')).join(''):null;
  return {samples,fullBackingHash:hash};
 },[g.plus.p,g.minus.p]);
}
function profileEdge(g,expectClippedWithoutGuard){
 const beforeTop=g.Y-2.15*g.k,box=g.profile,scale=(box[2]-box[0])/200;
 const label=g.words.find(t=>t.t==='φ* 剖面 · y=0.25 m');
 assert.ok(label&&scale>0);
 const res={originalWorldAnchoredTop:beforeTop,drawnTop:box[1],profileBox:box,label:label.ink,scale,physicalY:0.25};
 const border=scale/2;
 assert.ok(box[1]>=border-.01&&label.ink[1]>0,'the actual plot edge and caption ink stay inside this Canvas');
 if(expectClippedWithoutGuard){
  assert.ok(beforeTop<0&&box[1]>5,'the prior world-anchored origin would really clip this file host');
  near(box[1],6+border,.01,'minimal measured top inset, no scale difference');
 }else near(box[1],beforeTop,.02,'safe ordinary workbench inset did not move');
 return res;
}
async function hoverSigns(p){
 const g=geo(await sample(p),-1.2,1.2);
 await p.mouse.move(67,560);await settle(p);
 const idle=await signedSourceInk(p,g);
 const point=[g.plus.p[0]+g.stage[0],g.plus.p[1]+g.stage[1]];
 await p.mouse.move(...point);await settle(p,6);
 const active=await signedSourceInk(p,g),raw=await sample(p);
 const tooltip=raw.text.find(x=>x.t==='q₁=3μC');
 const cursor=await id(p,'simulation-canvas').evaluate(c=>c.style.cursor);
 const shot=await capture(p,'actual-hover-source-control.png');
 await p.mouse.move(67,560);await settle(p,6);const returned=await signedSourceInk(p,g);
 report.hover={idle,point,active,tooltip,cursor,returned,photo:shot,restoredRiskFree:idle.fullBackingHash===returned.fullBackingHash};
 assert.ok(idle.samples.every(q=>q.count>=4)&&returned.samples.every(q=>q.count>=4),'real glyph ink is restored with pointer away');
 assert.ok(tooltip&&cursor==='pointer','native hover tooltip and pointer affordance still exist at the same source');
 assert.ok(idle.fullBackingHash&&idle.fullBackingHash===returned.fullBackingHash,'actual canvas pixels restore after leaving hover');
}

async function workbench(p){
 await opening(p);report.opened=true;const r=await sample(p),g=geo(r,-1.2,1.2);
 const signed=await signedSourceInk(p,g);
 report.stock={scene:smallG(g),signed,photo:await capture(p,'actual-stock-workbench.png')};
 report.stock.profileEdge=profileEdge(g,false);
 report.stock.checks=axisOracles(g,-1.2,1.2);
 report.stock.values=await htmlReadouts(p,-1.2,1.2,g);
 assert.ok(signed.samples.every(q=>q.count>=4),'uncovered physical source sign strokes on the native workbench');
}
async function ruler(p){
 const r=await sample(p),g=geo(r,-1.2,1.2),q=id(p,'btn-tool-ruler');await q.click();
 const overlay=id(p,'ruler-toolbox-overlay');await overlay.waitFor({state:'visible'});
 const positions=[g.plus,g.minus];const selected=[];
 for(const [i,x] of positions.entries()){
  const el=id(p,'ruler-handle-'+i),r=await el.boundingBox();
  assert.ok(r);
  const destination=[g.stage[0]+x.p[0],g.stage[1]+x.p[1]];
  await drag(p,r.x+r.width/2,r.y+r.height/2,...destination);
  const bb=await el.boundingBox();
  assert.ok(bb);selected.push({goal:destination,actual:[bb.x+bb.width/2,bb.y+bb.height/2]});
 }
 await settle(p);
 const label=await id(p,'ruler-measurement').textContent(),distance=Number(label.match(/L=([\d.]+) m/)?.[1]);
 const events=await p.evaluate(()=>window.__dipTrace.filter(v=>v.tag.startsWith('ruler-handle-')));
 report.ruler={expectedWorld:2.4,distance,label,selected,events,photo:await capture(p,'actual-ruler-at-two-charges.png')};
 assert.ok(events.filter(q=>q.type==='pointerdown'&&q.trusted).length>=2);near(distance,2.4,.018,'actual virtual ruler between charge centers');
 assert.ok(selected.every(q=>Math.hypot(q.actual[0]-q.goal[0],q.actual[1]-q.goal[1])<1.25));
 await q.click();await overlay.waitFor({state:'detached'});
}
async function dragAndReset(p){
 const g=geo(await sample(p),-1.2,1.2),
  from=[g.plus.p[0]+g.stage[0],g.plus.p[1]+g.stage[1]],to=[from[0]-.4*g.k,from[1]];
 assert.ok(await p.evaluate(([x,y])=>document.elementFromPoint(x,y)?.dataset.testid==='simulation-canvas',from));
 const j=await p.evaluate(()=>window.__dipTrace.length);await drag(p,...from,...to);
 await p.waitForFunction(()=>Number(document.querySelector('[data-testid=param-slider-x1]')?.value)===-1.6);
 await p.mouse.move(65,500);await settle(p);
 const moved=geo(await sample(p),-1.6,1.2),values=await htmlReadouts(p,-1.6,1.2,moved);
 const events=await p.evaluate(j=>window.__dipTrace.slice(j),j);
 report.drag={from,to,params:[await id(p,'param-slider-x1').inputValue(),await id(p,'param-slider-x2').inputValue()],
  g:smallG(moved),values,checks:axisOracles(moved,-1.6,1.2),events,photo:await capture(p,'actual-dragged-positive-charge.png')};
 assert.ok(events.some(x=>x.trusted&&x.type==='pointerdown'&&x.tag==='simulation-canvas')&&events.some(x=>x.trusted&&x.type==='pointermove'&&x.tag==='simulation-canvas'));
 near(g.minus.p[0],moved.minus.p[0],.6,'only positive source dragged; stationary negative source');
 const top=id(p,'topbar-transport'),step=top.getByTestId('btn-step'),reset=top.getByTestId('btn-reset');
 await step.click();await settle(p,7);
 const didMove=geo(await sample(p),-1.6,1.2);
 assert.ok(Math.hypot(didMove.trialXY[0]-moved.trialXY[0],didMove.trialXY[1]-moved.trialXY[1])>.008,'actual single stepping of test particle, not a fake periodic film');
 await reset.click();await settle(p,8);
 const held=geo(await sample(p),-1.6,1.2),post=await htmlReadouts(p,-1.6,1.2,held);
 report.reset={before:didMove.trialXY,requested:post,stillTuned:[await id(p,'param-slider-x1').inputValue(),await id(p,'param-slider-x2').inputValue()],
  clock:await top.getByTestId('btn-play-pause').getAttribute('aria-label')};
 near(post.t,0,1e-12,'trusted reset clock');assert.equal(report.reset.clock,'运行');
 near(held.trialXY[0],moved.trialXY[0],.001,'trial-particle reset restores initial x while retaining source settings');
 await id(p,'preset-select').selectOption(preset);await settle(p,6);
 report.reset.reappliedStock=smallG(geo(await sample(p),-1.2,1.2));
 assert.equal(await id(p,'param-slider-x1').inputValue(),'-1.2');
}
async function direct(p,name){
 const c=await id(p,'simulation-canvas').evaluate(async c=>{
  const rgba=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
  const raw=[...new Uint8Array(await crypto.subtle.digest('SHA-256',rgba))].map(x=>x.toString(16).padStart(2,'0')).join('');
  return {raw,png:c.toDataURL('image/png').split(',')[1],size:[c.width,c.height],paint:window.__dipRead(false)};
 });
 const b=Buffer.from(c.png,'base64');delete c.png;fs.writeFileSync(path.join(out,name),b);
 report.raw[name]={sha256:h(b),bytes:b.length,type:'actual Canvas serialization, not composited overlay'};
 const g=geo(c.paint,-1.2,1.2);
 return {raw:c.raw,size:c.size,counts:{field:g.field.length,equip:g.dash.length,arrows:g.arrows.length},sources:[g.plus,g.minus],shot:name};
}
async function layers(p){
 const panel=id(p,'right-control-panel'),row=panel.locator('summary').filter({hasText:'更多参数与图层'});
 for(const [key,word] of [['field','电场线及电场方向'],['potential','等势线（虚线）']]){
  const box=panel.getByRole('checkbox',{name:word,exact:true});
  if(!await box.isVisible())await row.click();
  await box.scrollIntoViewIfNeeded();await settle(p);assert.ok(await box.isChecked());
  const a=await direct(p,'actual-'+key+'-on-before.png');await box.click();await settle(p,6);
  const b=await direct(p,'actual-'+key+'-off.png');assert.ok(!(await box.isChecked()));
  await box.click();await settle(p,6);const c=await direct(p,'actual-'+key+'-on-restored.png');
  (report.layers??={})[key]={a,b,c,restoredRGBA:a.raw===c.raw};
  assert.notEqual(a.raw,b.raw);assert.equal(a.raw,c.raw);
  assert.deepEqual(a.sources,b.sources);assert.ok(await box.isChecked());
  if(key==='field'){assert.equal(b.counts.field,0);assert.equal(b.counts.arrows,0);assert.equal(b.counts.equip,a.counts.equip);}
  else{assert.equal(b.counts.equip,0);assert.equal(b.counts.field,a.counts.field);assert.equal(b.counts.arrows,a.counts.arrows);}
 }
}
async function worksheet(p){
 await id(p,'btn-export-studio').click();const prev=id(p,'svg-preview-box');await prev.locator('svg').waitFor({state:'visible'});
 const promise=p.waitForEvent('download');await id(p,'btn-download-svg').click();const d=await promise;
 const name='native-dipole-opposite-charges.svg';await d.saveAs(path.join(out,name));
 const b=fs.readFileSync(path.join(out,name));
 const info=await prev.evaluate((d,xml)=>{
  const root=new DOMParser().parseFromString(xml,'image/svg+xml').documentElement;
  const el=(p,sel)=>[...p.querySelectorAll(sel)];
  const att=(x,attrs)=>Object.fromEntries(attrs.map(n=>[n,x.getAttribute(n)]));
  const lines=el(root,'line');
  const rings=el(root,'circle').map(n=>att(n,['cx','cy','r','fill']));
  return {pure:root.localName==='svg'&&!root.querySelector('parsererror,script,image,foreignObject'),viewBox:root.getAttribute('viewBox'),
   rings,title:root.querySelector('title')?.textContent,notes:el(root,'text').map(n=>({s:n.textContent,...att(n,['x','y','font-size'])})),
   dash:lines.filter(n=>n.hasAttribute('stroke-dasharray')).map(n=>att(n,['x1','y1','x2','y2'])),
   arrows:lines.filter(n=>n.hasAttribute('marker-end')).map(n=>att(n,['x1','y1','x2','y2'])),
   paths:el(root,'polyline').length,previewTexts:el(d.querySelector('svg'),'text').map(t=>t.textContent)};
 },b.toString('utf8'));
 const photo=await capture(p,'actual-dipole-worksheet-preview.png',prev);
 report.worksheet={name,photo,bytes:b.length,sha256:h(b),info};report.raw[name]={bytes:b.length,sha256:h(b),type:'actual product SVG download'};
 assert.ok(info.pure&&info.notes.some(x=>x.s==='+3 μC')&&info.notes.some(x=>x.s==='-3 μC'));
 assert.deepEqual(info.previewTexts,info.notes.map(x=>x.s));assert.ok(info.dash.length>150&&info.arrows.length>=12);
 const pp=info.notes.find(x=>x.s==='+3 μC'),mm=info.notes.find(x=>x.s==='-3 μC');
 const a=info.rings.find(x=>Math.abs(x.cx-pp.x)<.01),z=info.rings.find(x=>Math.abs(x.cx-mm.x)<.01);
 assert.ok(a&&z&&+a.cx<+z.cx&&a.cy===z.cy);
 const k=(z.cx-a.cx)/2.4,x=+a.cx+1.2*k,y=+a.cy,to=(s,t)=>[(s-x)/k,(y-t)/k];
 const directions=info.arrows.map(q=>{const w=to(+q.x1,+q.y1),p=to(+q.x2,+q.y2);const mid=[(w[0]+p[0])/2,(w[1]+p[1])/2],f=oracle(...mid,-1.2,1.2);
  return {w,p,cos:cosine([p[0]-w[0],p[1]-w[1]],[f.Ex,f.Ey])};});
 const zero=info.dash.filter(v=>Math.abs(v.x1-x)<.06&&Math.abs(v.x2-x)<.06);
 report.worksheet.field={a,z,directions,zeroDrawnSegments:zero.length};
 assert.ok(directions.every(x=>x.cos>.98)&&zero.length>=15);
 await id(p,'btn-close-export-studio').click();await settle(p);
}
async function presentation(p){
 await id(p,'btn-fullscreen-speech').click();await id(p,'btn-exit-fullscreen-speech').waitFor({state:'visible'});await settle(p,15);
 const q=await sample(p),g=geo(q,-1.2,1.2),photo=await capture(p,'actual-1280-direct-presentation.png');
 report.presentation={scene:smallG(g),actual:photo};
 // Measure the actual graphic and title rather than declaring that no
 // transparent DOM rectangle ever overlaps the canvas element itself.
 const profile=q.profile;
 const title=q.chrome.find(x=>x.k==='fullscreen-title')?.box;
 if(profile&&title){
  const b=profile.map((x,i)=>x+q.stage[i%2]);
  const area=Math.max(0,Math.min(b[2],title[2])-Math.max(b[0],title[0]))*Math.max(0,Math.min(b[3],title[3])-Math.max(b[1],title[1]));
  report.presentation.profilePage=b;report.presentation.profileTitleContactArea=area;
  if(area>4)report.holds.push({scope:'possible actual dipole profile and fullscreen title contact; review native pixels',area,b,title,photo});
 }
 await id(p,'btn-exit-fullscreen-speech').click();await settle(p,6);assert.ok(await id(p,'preset-select').isVisible());
}
async function file(p){
 await opening(p,true);
 const outp=path.join(out,model+'.html'),b=fs.readFileSync(outp),g=geo(await sample(p,true),-1.2,1.2),a=await htmlReadouts(p,-1.2,1.2,g,true);
 const online=await p.evaluate(()=>navigator.onLine),signed=await signedSourceInk(p,g,true);
 report.file={protocol:new URL(p.url()).protocol,online,actual:[b.length,h(b)],initial:a,scene:smallG(g),signed,
  before:await capture(p,'actual-disconnected-file-dipole.png')};
 report.file.profileEdge=profileEdge(g,true);
 report.file.check=axisOracles(g,-1.2,1.2);
 assert.equal(online,false);assert.equal(report.file.protocol,'file:');assert.ok(signed.samples.every(q=>q.count>=4));
 const knob=id(p,'sf-param-x1');await knob.scrollIntoViewIfNeeded();await knob.press('ArrowLeft');await settle(p,8);
 const x=Number(await knob.inputValue());assert.ok(x<-1.2);
 const q=geo(await sample(p,true),x,1.2);
 report.file.changed={x,loop:await htmlReadouts(p,x,1.2,q,true),mid:axisOracles(q,x,1.2).m,after:await capture(p,'actual-disconnected-file-charge-update.png')};
}

function strokeHit(p,q,box){
 let lo=0,hi=1;
 for(let i=0;i<2;i++){
  const d=q[i]-p[i];if(Math.abs(d)<1e-12){if(p[i]<box[i]||p[i]>box[i+2])return null;continue;}
  const s=(box[i]-p[i])/d,t=(box[i+2]-p[i])/d;
  lo=Math.max(lo,Math.min(s,t));hi=Math.min(hi,Math.max(s,t));if(lo>hi)return null;
 }
 return [[p[0]+(q[0]-p[0])*lo,p[1]+(q[1]-p[1])*lo],[p[0]+(q[0]-p[0])*hi,p[1]+(q[1]-p[1])*hi]];
}
function chargeCaptionPaint(g){
 return g.words.filter(r=>/^q[₁₂]=/.test(r.t)).map(w=>{
  const page=w.ink.map((q,i)=>q+g.stage[i%2]),touch=[];
  for(const z of g.field){
   const pad=z.lw/2,b=w.ink.map((x,i)=>x+(i<2?-pad:pad));
   for(let i=0;i<z.pts.length-1;i++){
    const k=strokeHit(z.pts[i],z.pts[i+1],b);
    if(k)touch.push(k.map(row=>row.map((q,i)=>q+g.stage[i])));
   }
  }
  return {t:w.t,font:w.font,inkPage:page,actualFieldStrokeIntersections:touch};
 });
}
async function uhdGlyphs(p){
 await opening(p);
 const actual=await sample(p),g=geo(actual,-1.2,1.2),v=chargeCaptionPaint(g);
 const t=await capture(p,'current-candidate-UHD-source-value-text.png');
 report.uhdCandidate={photo:t,nativeSize:p.viewportSize(),sources:[g.plus,g.minus],signPixels:await signedSourceInk(p,g),values:v};
 assert.equal(v.length,2);
 for(const q of v)if(q.actualFieldStrokeIntersections.length)report.holds.push({scope:'UHD numerals and native field stroke have a paint-box intersection; see original',...q,photo:t});
}
try{
 if(kind==='web'){
  const b=R(fs.readFileSync(path.join(dist,'t02-build-provenance.json'),'utf8'));report.build=b;
  assert.equal(b.source,product);assert.equal(b.harness,source);assert.equal(b.run,process.env.GITHUB_RUN_ID);
  assert.equal(b.indexSha256,h(fs.readFileSync(path.join(dist,'index.html'))));assert.equal(b.distSha256,h(JSON.stringify(walk(dist))));
  ({origin,server}=await startDistServer());
 }
 browser=await launchBrowser();report.browser=browser.version();
 if(kind==='web'){
  const {p,c}=await context();
  try{
   await phase(p,'actual-stock-axis-directions-and-profile',()=>workbench(p));
   if(report.opened){
    await phase(p,'actual-idle-and-hover-signs-restored',()=>hoverSigns(p));
    await phase(p,'actual-ruler-measurement',async()=>{
     try{await ruler(p);}finally{if(await id(p,'ruler-toolbox-overlay').isVisible())await id(p,'btn-tool-ruler').click();}
    });
    await phase(p,'trusted-source-only-drag-and-reset',()=>dragAndReset(p));
    if(await id(p,'param-slider-x1').inputValue()!=='-1.2'){
     await id(p,'preset-select').selectOption(preset);await settle(p);
    }
    if(await id(p,'preset-select').inputValue()===preset&&await id(p,'param-slider-x1').inputValue()==='-1.2'){
      await phase(p,'real-field-and-equipotential-layer-restores',()=>layers(p));
      await phase(p,'actual-signed-vector-worksheet-export',()=>worksheet(p));
      await phase(p,'actual-direct-presentation-and-exit',()=>presentation(p));
    }
   }
  }finally{await c.close();}
  const q=await context(3840,2160);
  try{await phase(q.p,'one-exact-current-UHD-candidate-optical-glyph',()=>uhdGlyphs(q.p));}finally{await q.c.close();}
 }else{
  const {p,c}=await context(1280,800,true);try{await phase(p,'actual-only-dipole-disconnected-file',()=>file(p));}finally{await c.close();}
 }
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.externalRequests,[]);
}catch(e){error??=e;report.red.push({k:'outer',error:String(e.stack??e)});}
finally{
 if(browser)await browser.close().catch(()=>{});if(server)await new Promise(r=>server.close(r));
 report.status=error?'RED_PRESERVE':report.holds.length?'NATIVE_VISUAL_HOLD_REVIEW_REQUIRED':'SCOPED_NATIVE_NOT_CANONICAL_STRICT';
 fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
 if(error){console.error(error);process.exitCode=1;}
}
