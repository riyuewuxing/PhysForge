import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const model='em-electrostatic-field',preset='dipole-opposite-charges',dist='apps/web/dist',out='artifacts/e01-dipole-stock-story';
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),product=process.env.PHYSFORGE_PRODUCT_SHA,kind='captions-only';
const h=b=>createHash('sha256').update(b).digest('hex'),R=JSON.parse;
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
 const f=path.join(d,e.name);return e.isDirectory()?walk(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),h(fs.readFileSync(f))]];
});
fs.mkdirSync(out,{recursive:true});
const report={model,preset,source,product,kind,phase:{},raw:{},holds:[],red:[],errors:[],externalRequests:[],status:'PENDING'};
let browser,server,origin,error;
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
function instrumentation(){
 const proto=CanvasRenderingContext2D.prototype,by=new WeakMap();
 const good=c=>['simulation-canvas','sf-canvas'].includes(c.canvas.dataset?.testid);
 const fresh=()=>({xy:[],arc:null,shape:null,charged:[],lines:[],heads:[],words:[]});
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
  if(good(this)&&['#38bdf8','#0369a1'].includes(this.fillStyle)&&!F(this).arc&&F(this).xy.length===3) F(this).heads.push(F(this).xy.slice());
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
 window.__dipRead=(local)=>{
  const el=J.querySelector('[data-testid="'+(local?'sf-canvas':'simulation-canvas')+'"]');
  const r=el?.getBoundingClientRect(),v=by.get(el);
  const chrome=['right-control-panel','floating-scope-dock','fullscreen-formula','fullscreen-title','fullscreen-controls','story-hud'].flatMap(k=>{
   const q=J.querySelector('[data-testid="'+k+'"]')?.getBoundingClientRect();return q?.width?[{k,box:[q.x,q.y,q.right,q.bottom]}]:[];
  });
  return v&&r?{stage:[r.x,r.y,r.width,r.height,el.width,el.height],theme:J.documentElement.dataset.theme??null,chrome,
    charge:v.charged.slice(-14),s:v.lines.slice(),heads:v.heads, text:v.words.slice(-32),profile:v.profile??null}:null;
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
async function opening(p){
 const u=new URL(origin+'/PhysForge/');u.searchParams.set('model',model);u.searchParams.set('preset',preset);
 await p.goto(u.href,{waitUntil:'domcontentloaded'});
 await p.waitForFunction(k=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===k,model);
 const q=id(p,'preset-select');await q.waitFor({state:'visible'});
 if(await q.inputValue()!==preset)await q.selectOption(preset);
 await p.waitForFunction(()=>window.__dipRead(false)?.charge?.some(x=>x.cat==='−'));await settle(p,9);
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
 return {plus,minus,trial,trialXY:trial?world(trial.p):null,k,origin,Y,world,screen,dash,field,arrows,prof,heads:c.heads,words:c.text,profile:c.profile,stage:c.stage,chrome:c.chrome,theme:c.theme};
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
function gap(p,q,box){
 if(strokeHit(p,q,box))return 0;
 const [l,t,r,b]=box;
 const at=([x,y])=>Math.hypot(Math.max(l-x,x-r,0),Math.max(t-y,y-b,0));
 const d=[q[0]-p[0],q[1]-p[1]],dd=d[0]**2+d[1]**2;
 const dist=([x,y])=>{
  const u=dd===0?0:Math.max(0,Math.min(1,((x-p[0])*d[0]+(y-p[1])*d[1])/dd));
  return Math.hypot(x-p[0]-d[0]*u,y-p[1]-d[1]*u);
 };
 return Math.min(at(p),at(q),dist([l,t]),dist([l,b]),dist([r,t]),dist([r,b]));
}
function area(a,b){
 return Math.max(0,Math.min(a[2],b[2])-Math.max(a[0],b[0]))*Math.max(0,Math.min(a[3],b[3])-Math.max(a[1],b[1]));
}
function auditPaint(g){
 const segments=(src,dash=false)=>src.flatMap(({pts,lw})=>pts.flatMap((a,i)=>
   i<pts.length-1&&(!dash||i%2===0)?[[a,pts[i+1],lw/2]]:[]));
 const sets={
  field:segments(g.field),equip:segments(g.dash,true),shafts:segments(g.arrows),
  heads:g.heads.flatMap(pts=>pts.map((a,i)=>[a,pts[(i+1)%3],0]))
 };
 return g.words.filter(w=>/^q[₁₂]=/.test(w.t)).map((w,i)=>{
  const pageBox=w.ink.map((x,z)=>x+g.stage[z%2]);
  const clearance=Object.fromEntries(Object.entries(sets).map(([k,ss])=>[k,
   ss.reduce((min,[p,q,half])=>Math.min(min,gap(p,q,w.ink)-half),Infinity)]));
  const [own,other]=i?[g.minus,g.plus]:[g.plus,g.minus];
  const dist=p=>Math.hypot(p[0]-w.p[0],p[1]-w.p[1]);
  const nearSource=[dist(own.p),dist(other.p)];
  const profileContact=g.profile?area(w.ink,g.profile):0;
  const chrome=g.chrome.map(x=>[x.k,area(pageBox,x.box)]);
  return {...w,pageBox,clearance,nearSource,profileContact,chrome};
 });
}
async function rawInk(p,marks,local=false){
 return id(p,local?'sf-canvas':'simulation-canvas').evaluate((cv,marks)=>{
   const r=cv.getBoundingClientRect(),rx=cv.width/r.width,ry=cv.height/r.height,ctx=cv.getContext('2d');
   return marks.map(({ink,t})=>{
    const [l,top,rr,bot]=ink;
    const w=Math.ceil(rr*rx)-Math.floor(l*rx),h=Math.ceil(bot*ry)-Math.floor(top*ry);
    const raw=ctx.getImageData(Math.floor(l*rx),Math.floor(top*ry),w,h).data;
    let pale=0,blue=0,gold=0,opaque=0,minInkY=h,maxInkY=-1;
    for(let j=0;j<raw.length;j+=4){
     const [rl,g,b,a]=[raw[j],raw[j+1],raw[j+2],raw[j+3]];
     if(a===255)opaque++;
     if(a===255&&rl>=180&&g>=185&&b>=190&&g-rl<20&&b-g<20){
      pale++;const y=Math.floor(j/4/w);minInkY=Math.min(minInkY,y);maxInkY=Math.max(maxInkY,y);
     }
     if(a===255&&b>=102&&g>=89&&g-rl>=34&&b-g>=12)blue++;
     if(a===255&&rl>=101&&g>=64&&rl-g>=29&&g-b>=17)gold++;
    }
    return {t,backing:[w,h],pale,blue,gold,opaque,glyphHeight:maxInkY>=minInkY?maxInkY-minInkY+1:0};
   });
 },marks);
}
async function view(p,key,local=false){
 const g=geo(await sample(p,local),-1.2,1.2),marks=auditPaint(g),counts=[g.field.length,g.arrows.length,g.dash.length,g.prof?1:0,g.heads.length];
 const pixels=await rawInk(p,marks,local);
 const wantUHD=p.viewportSize().width>=3840&&!local;
 const photo=await capture(p,key+'.png');
 report[key]={photo,viewport:p.viewportSize(),stage:g.stage,sources:[g.plus,g.minus],theme:g.theme,counts,profile:g.profile,
   marks,pixels,potentialAndFieldTraceFamilies:'same actual continuous strokes present, no masking/removal'};
 assert.deepEqual(counts,[18,18,9,1,18]);
 assert.deepEqual(marks.map(x=>x.t),['q₁=+3 μC','q₂=-3 μC']);
 for(const [i,x] of marks.entries()){
  const pix=pixels[i],size=Number(x.font.match(/(\d+)px/)?.[1]);
  assert.ok(wantUHD?size>=20:size>=12,'actual caption CSS font '+x.font);
  assert.ok(x.ink[0]>=6&&x.ink[1]>=5&&x.ink[2]<g.stage[2]-6&&x.ink[3]<g.stage[3]-5,'native ink entirely inside Canvas');
  assert.ok(Math.min(...Object.values(x.clearance))>=1.5,'field, equipotential and arrow paint clearance '+JSON.stringify(x));
  assert.ok(x.profileContact===0&&x.chrome.every(([k,a])=>a===0),'profile/actual host controls are unobstructed');
  assert.ok(x.nearSource[0]+10<x.nearSource[1],'caption belongs visibly to its actual signed source');
  assert.ok(pix.pale>(wantUHD?75:24)&&pix.glyphHeight>=(wantUHD?15:7)&&pix.blue===0&&pix.gold===0,'independent native ink '+JSON.stringify(pix));
 }
}
try{
 ({server,origin}=await startDistServer());browser=await launchBrowser();
 const {p,c}=await context(1024,576);
 try{
  await opening(p);
  await id(p,'btn-fullscreen-speech').click();await id(p,'fullscreen-controls').waitFor();
  await id(p,'btn-toggle-story').click();await id(p,'story-hud').getByRole('button',{name:/第 1 镜/}).click();await settle(p,12);
  report.actualTitle=await id(p,'story-caption').innerText();assert.equal(report.actualTitle,'等量异种点电荷电场线与等势面');
  await view(p,'01-precise-1024-story-dipole');
  const g=geo(await sample(p),-1.2,1.2),[l,t,rr,bb]=g.profile,[x,y]=g.trial.p;
  const gapPx=Math.hypot(Math.max(0,l-x,x-rr),Math.max(0,t-y,y-bb))-g.trial.r;
  report.trialInitial={gapPx,xy:g.trial.p,r:g.trial.r,profile:g.profile};assert.ok(gapPx>30);
  const capBefore=await sample(p);
  const cssTime=await p.evaluate(()=>document.querySelector('[data-testid=fullscreen-formula]')?.textContent);
  report.state={staticNormalizedInitialValues:cssTime.includes('1.377')&&cssTime.includes('1.446'),signedCount:capBefore.charge.filter(x=>x.cat!=='trial').length};
  assert.equal(report.state.signedCount,2);
  const play=id(p,'fullscreen-controls').getByTestId('btn-play-pause'),cdp=await c.newCDPSession(p);report.record=[];
  cdp.on('Page.screencastFrame',async ({sessionId,data,metadata})=>{
   await cdp.send('Page.screencastFrameAck',{sessionId}).catch(()=>{});const b=Buffer.from(data,'base64'),f='raw-'+String(report.record.length+1).padStart(3,'0')+'.jpg';
   fs.writeFileSync(path.join(out,f),b);report.record.push({f,sha256:h(b),epoch:metadata.timestamp});
  });
  await cdp.send('Page.startScreencast',{format:'jpeg',quality:90,maxWidth:1024,maxHeight:576,everyNthFrame:1});await play.click();
  const ray=await p.evaluate(()=>new Promise((ok,no)=>{
   let out=[],ttl=performance.now()+4400;
   function step(ms){const data=window.__dipRead(false),a=data?.charge.find(x=>x.cat==='trial'),profile=data?.profile;
    if(a&&profile&&(!out.length||a.p.toString()!==out.at(-1).p.toString())){
     const [l,t,r,b]=profile,[x,y]=a.p;out.push({ms,p:a.p,profile,gap:Math.hypot(Math.max(0,l-x,x-r),Math.max(0,t-y,y-b))-a.r});
    }
    if(out.length>=55)ok(out);else if(ms>ttl)no(new Error('no genuine trial animation'));else requestAnimationFrame(step);
   }requestAnimationFrame(step);
  }));
  await cdp.send('Page.stopScreencast');await play.click();await settle(p);
  fs.writeFileSync(path.join(out,'real-trial-paint-series.json'),JSON.stringify(ray));
  const min=Math.min(...ray.map(x=>x.gap)),stable=ray.every(x=>JSON.stringify(x.profile)===JSON.stringify(ray[0].profile));
  report.trialRun={n:ray.length,min,stable,count:new Set(report.record.map(x=>x.sha256)).size};assert.ok(min>20&&stable&&report.trialRun.count>=25);
  await capture(p,'02-actual-composed-story-trial-after-motion.png');
  await id(p,'btn-exit-fullscreen-speech').click();await id(p,'topbar').waitFor();await settle(p);
 }finally{await c.close();}
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.externalRequests,[]);
}catch(e){error??=e;report.red.push({error:String(e.stack??e)});}
finally{
 await browser?.close();if(server)await new Promise(r=>server.close(r));report.status=error?'REAL_HOLD_PRESERVED':'REAL_ORIGINALS_AWAIT_REVIEW';
 fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));if(error)process.exitCode=1;
}
