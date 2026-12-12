// Real classroom and real exported PNG. Observe Canvas calls only; never alter clocks, params or rendering arguments.
import assert from 'node:assert/strict';import fs from 'node:fs';import {createHash} from 'node:crypto';import {launchBrowser,startDistServer} from '../../../../scripts/visual-audit.mjs';
const product=process.env.PF_PRODUCT,runner=process.env.PF_ARTIFACT_SHA,route=process.env.PF_BASE,model='em-electrostatic-field',arm=process.env.PF_KIND;
const H=b=>createHash('sha256').update(b).digest('hex'),base=JSON.parse(fs.readFileSync('proof/p03-closure-build/'+route+'.json'));
assert.ok(base.product===product&&base.source===runner&&base.manifestSha256===H(fs.readFileSync('evidence/bound-files.txt')));
const d='evidence/real-size';fs.mkdirSync(d,{recursive:true});const r={source:process.env.GITHUB_SHA,product,runner,base,arm,rows:[]};
const s=await startDistServer(),browser=await launchBrowser(),prefix=route==='root'?'/':'/PhysForge/';
const save=()=>fs.writeFileSync(d+'/report.json',JSON.stringify(r,null,2));
function instrument(){
 const C=CanvasRenderingContext2D.prototype, eligible=c=>!c.isConnected&&c.width>=960&&c.height>=560;
 const cells=new WeakMap(),real=C.fillText;
 window.__chargeInk=cv=>cells.get(cv)||{};
 C.fillText=function(...args){
  const [label,x,y]=args,cv=this.canvas,key=String(label);
  if(!key||!eligible(cv))return Reflect.apply(real,this,args);
  const t=this.getTransform(),z=this.measureText(label);
  const l=Math.floor(t.a*(x-z.actualBoundingBoxLeft)+t.e),u=Math.floor(t.d*(y-z.actualBoundingBoxAscent)+t.f);
  const r=Math.ceil(t.a*(x+z.actualBoundingBoxRight)+t.e),d=Math.ceil(t.d*(y+z.actualBoundingBoxDescent)+t.f);
  const w=Math.max(1,r-l),h=Math.max(1,d-u),read=()=>this.getImageData(l,u,w,h).data;
  const bg=read();const ret=Reflect.apply(real,this,args);const ink=read();
  const freq=new Map(),raw=new Uint32Array(bg.buffer,bg.byteOffset,bg.byteLength/4);
  for(const c of raw)freq.set(c,(freq.get(c)||0)+1);
  const peak=[...freq].sort((a,b)=>b[1]-a[1])[0],i=raw.indexOf(peak[0])*4;
  const diff=(a,j,b,k)=>Math.max(...[0,1,2,3].map(e=>Math.abs(a[j+e]-b[k+e])));
  let prior=0,covered=0,chars=0;const traces=[];
  for(let j=0;j<ink.length;j+=4){
   const under=diff(bg,j,bg,i)>=28,draw=diff(ink,j,bg,j)>=18;
   if(under)prior++;if(draw)chars++;if(under&&draw){covered++;if(traces.length<8)traces.push([l+j/4%w,u+Math.floor(j/4/w)]);}
  }
  let rec=cells.get(cv);if(!rec||key==='q₁=')rec={};
  rec[key]={label,box:[l,u,r,d],cv:[cv.width,cv.height],axis:[t.a,t.d],base:Array.from(bg.slice(i,i+4)),prior,covered,chars,traces};
  cells.set(cv,rec);return ret;
 };


 const memory=new WeakMap();
 for(const method of ['arc','fillRect']){
  const raw=C[method];
  C[method]=function(...a){
   const canvas=this.canvas;
   if(eligible(canvas)){
    const row=memory.get(canvas)||{arc:[],fillRect:[]};
    row[method].push([this.globalAlpha,...a.slice(0,method==='arc'?3:4)]);memory.set(canvas,row);
   }
   return Reflect.apply(raw,this,a);
  };
 }
 const blob=HTMLCanvasElement.prototype.toBlob;
 HTMLCanvasElement.prototype.toBlob=function(...args){
  if(eligible(this)&&memory.get(this))window.__exposed={w:this.width,h:this.height,labels:window.__chargeInk(this),...memory.get(this)};
  return Reflect.apply(blob,this,args);
 };
}
const which=['uniform-three-point-trisection','uniform-reordered-potential','uniform-equal-potential','deflection-capacitor-tube','deflection-negative-charge','deflection-plate-contact','deflection-neutral'];
async function run(key,target){
 const ctx=await browser.newContext({viewport:{width:1440,height:900},locale:'zh-CN',deviceScaleFactor:1,serviceWorkers:'block',acceptDownloads:true}),p=await ctx.newPage(),row={key,target,errors:[]};r.rows.push(row);p.setDefaultTimeout(11000);
 p.on('pageerror',e=>row.errors.push(e.message));p.on('request',req=>{if(/^https?:/.test(req.url())&&!req.url().startsWith(s.origin+'/'))row.errors.push('external')});
 await p.addInitScript(instrument);const get=k=>p.getByTestId(k),watch=()=>get('simulation-canvas').evaluate(c=>JSON.parse(c.dataset.electroRendered));
 try{
  await p.goto(s.origin+prefix+'?model='+model+'&preset='+key);
  await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
  if(!await get('preset-select').isVisible())await get('rail-btn-parameters').click();assert.equal(await get('preset-select').inputValue(),key);
  await p.waitForFunction(()=>document.querySelector('[data-testid=simulation-canvas]')?.dataset.electroRendered);
  const a=row.start=await watch();assert.equal(a.t,0);
  await get('btn-play-pause').click();await p.waitForFunction(t=>{const a=JSON.parse(document.querySelector('[data-testid=simulation-canvas]').dataset.electroRendered);return a.t>=t||a.terminal},target);
  if(!(await watch()).terminal)await get('btn-play-pause').click();
  row.end=await watch();await get('btn-export-studio').click();await get('export-studio-drawer').waitFor();await get('tab-export-media').click();
  const [dl]=await Promise.all([p.waitForEvent('download',{timeout:30000}),get('btn-strobe-composite').click()]);
  const name=key+'-'+target+'.png';await dl.saveAs(d+'/'+name);const b=fs.readFileSync(d+'/'+name);row.image={name,sha256:H(b),bytes:b.length};assert.equal(b.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  const v=row.v=await p.evaluate(()=>window.__exposed);assert.ok(v&&v.w>=960&&v.h>=560&&v.w<=4096&&v.h<=4096&&v.w===b.readUInt32BE(16)&&v.h===b.readUInt32BE(20));
  assert.ok(Object.keys(v.labels).length>=2);
  const dots=[...v.arc.filter(d=>d[0]<1),v.arc.at(-1)];row.dots=dots;
  assert.equal(dots.length,12);assert.ok(dots.every((u,i)=>!i||u[0]>dots[i-1][0]));
  const tube=a.mode==='deflection-tube';
  let ppm,x0,y0;
  if(tube){
   const plate=v.fillRect.find(t=>t[3]>0&&Math.abs(t[3]-t[4])<1e-5);
   assert.ok(plate,'plate geometry absent');ppm=plate[3]/2;x0=plate[1]+ppm;y0=plate[2]+ppm;
  }else{
   const [A,B,C]=v.arc.slice(-4,-1);
   ppm=(C[1]-A[1])/2.9;x0=A[1]+1.4*ppm;y0=A[2]-.9*ppm;
   assert.ok(Math.abs(B[1]-(x0+.2*ppm))<1e-6&&Math.abs(B[2]-(y0-1.1*ppm))<1e-6&&Math.abs(C[2]-(y0+.7*ppm))<1e-6);
  }
  row.frame={ppm,x0,y0};
  const q=a.testChargeRatio,track=row.physical=[];
  for(const [,X,Y,rad] of dots){
   const x=(X-x0)/ppm,y=(y0-Y)/ppm;
   if(arm==='current')assert.ok(Math.min(X,Y,v.w-X,v.h-Y)>=rad-1e-6);
   if(tube){
    const vx=Math.sqrt(2*Math.abs(q)*a.uAccelV),ac=q*a.uDeflectV/2;
    const t=vx?(x+1.4)/vx:0,enter=vx?.4/vx:Infinity,leave=vx?2.4/vx:Infinity;
    const tau=Math.max(0,Math.min(t,leave)-enter),py=ac*tau*tau/2+ac*tau*Math.max(0,t-leave);
    track.push({x,y,t,err:Math.max(Math.abs(y-py),Math.abs(x+1.4-vx*t))});
   }else{
    const ax=q*a.Ex,ay=q*a.Ey,det=a.vx*ay-a.vy*ax;
    const t=Math.abs(det)>1e-10?((x-a.px)*ay-(y-a.py)*ax)/det:(x-a.px)/a.vx;
    track.push({x,y,t,err:Math.hypot(x-a.px-a.vx*t-ax*t*t/2,y-a.py-a.vy*t-ay*t*t/2)});
   }
  }
  row.maxError=Math.max(...track.map(t=>t.err));row.gap=Math.hypot(track.at(-1).x-row.end.px,track.at(-1).y-row.end.py);
  assert.ok(row.maxError<1e-7,'world path '+row.maxError);assert.ok(track.every((v,i)=>v.t>=-1e-7&&(!i||v.t>=track[i-1].t-1e-7)));
  assert.ok(row.gap<1e-6,'actual state '+row.gap);assert.deepEqual(row.errors,[]);
  row.status='POSES_AND_INDEPENDENT_CURVE';
 }catch(e){row.error=String(e.stack||e);console.log(key,row.error.slice(0,310))}
 finally{await ctx.close();save()}
}
try{
 for(const k of which)await run(k,k==='deflection-neutral'||k==='deflection-plate-contact'?.64:3.2);
 for(const k of [which[1],which[3]])await run(k,.18);
 assert.equal(r.rows.length,9);assert.ok(r.rows.every(x=>!x.error));
}finally{save();await browser.close();await new Promise(y=>s.server.close(y))}
