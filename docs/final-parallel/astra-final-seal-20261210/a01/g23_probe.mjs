// Public, read-only visual witnesses. Actual UI and download; no fake time, state, rendering or alternate model.
import fs from'node:fs';import assert from'node:assert/strict';import{createHash}from'node:crypto';import{launchBrowser,startDistServer}from'../../../../scripts/visual-audit.mjs';
const map={"b5":{"model":"builder-custom-ode-lab","dataset":"odeRendered","mode":"template","keys":["harmonic-undamped","nonlinear-duffing-expr","kepler-elliptical-orbit","lagrangian-driven-pendulum"]},"c01":{"model":"comp-rigid-rolling-slip","dataset":"rigidRollingRendered","mode":"scenario","keys":["solid-sphere-slip-to-roll","bowling-backspin-return","four-rigid-bodies-incline-race"]},"c02":{"model":"comp-chaos-normal-coriolis","dataset":"advancedMechanicsRendered","mode":"mode","keys":["chaos-double-pendulum","coupled-normal-modes-beat","coriolis-rotating-disk"]}};
const route=process.env.PF_BASE,group=process.env.PF_CLASSROOM,rule=map[group];assert.ok(rule&&['root','pages'].includes(route));
const product=process.env.PF_PRODUCT,runner=process.env.PF_ARTIFACT_SHA,source=process.env.GITHUB_SHA,H=x=>createHash('sha256').update(x).digest('hex');
const manifest=JSON.parse(fs.readFileSync('proof/p03-closure-build/'+route+'.json'));assert.ok(manifest.source===runner&&manifest.product===product&&manifest.manifestSha256===H(fs.readFileSync('evidence/bound-files.txt')));
const d='evidence/exposures';fs.mkdirSync(d,{recursive:true});
const r={source,product,runner,manifest,route,group,rows:[]};const save=()=>fs.writeFileSync(d+'/report.json',JSON.stringify(r,null,1));
function instrument({dataset}){
 const ctx=CanvasRenderingContext2D.prototype, active=c=>c.width===960&&c.height>=560&&!c.isConnected;
 const log=new WeakMap(), take=c=>{if(!log.has(c))log.set(c,{text:[],dots:[],axes:[]});return log.get(c)};
 const point=(ctx,x,y)=>{let t=ctx.getTransform();return [x*t.a+y*t.c+t.e,x*t.b+y*t.d+t.f]};
 for(const k of ['arc','fillText','moveTo','lineTo']){
  const original=ctx[k];
  ctx[k]=function(...a){
   const c=this.canvas;if(active(c)){
    const l=take(c);
    if(k==='arc')l.dots.push([...point(this,a[0],a[1]),a[2],this.fillStyle,this.globalAlpha]);
    if(k==='fillText'){
     const [x,y]=point(this,a[1],a[2]),g=this.measureText(a[0]);
     l.text.push({value:a[0],x,y,rect:[x-g.actualBoundingBoxLeft,y-g.actualBoundingBoxAscent,x+g.actualBoundingBoxRight,y+g.actualBoundingBoxDescent],color:this.fillStyle});
    }else if(k!=='arc')l.axes.push([k,...point(this,a[0],a[1])]);
   }
   return original.apply(this,a)
  };
 }
 const orig=HTMLCanvasElement.prototype.toBlob;
 HTMLCanvasElement.prototype.toBlob=function(...a){
  if(active(this))window.exposures={width:this.width,height:this.height,log:take(this),snapshot:this.dataset[dataset]||null};
  return orig.apply(this,a)
 };
 const states=window.visibleMotion=[];
 const attr='data-'+dataset.replace(/[A-Z]/g,s=>'-'+s.toLowerCase());
 new MutationObserver(changes=>{
  for(const {target} of changes){if(!target.isConnected||target.dataset.testid!=='simulation-canvas'||!target.dataset[dataset])continue;
   const v=JSON.parse(target.dataset[dataset]); if(v.t>=0&&(!states.length||v.t!==states.at(-1).t))states.push(v)
  }
 }).observe(document,{subtree:true,attributes:true,attributeFilter:[attr]});
}
function points(v){
 if(group==='b5')return [[v.x??v.theta,v.y??v.v??v.omega]];
 if(group==='c01')return v.scenario==='incline-race'?v.bodies.map(b=>[b.distance,0]):[[v.x,0]];
 if(v.mode==='double-pendulum')return [...v.bobs,...v.shadow].map(p=>[p.x,p.y]);
 if(v.mode==='normal-modes')return [[v.obs.x1Nm,0],[v.obs.x2Nm,0]];
 return [[v.labPos.x,v.labPos.y],[v.obs.rotX,v.obs.rotY]];
}
const s=await startDistServer(),browser=await launchBrowser(),prefix=route==='root'?'/':'/PhysForge/';
async function observe(key,target) {
 const ctx=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,acceptDownloads:true,locale:'zh-CN',serviceWorkers:'block'});
 const p=await ctx.newPage(),row={key,target,errors:[]};r.rows.push(row);p.setDefaultTimeout(17000);
 const {model,dataset,mode}=rule,b=k=>p.getByTestId(k),current=()=>b('simulation-canvas').evaluate((el,k)=>JSON.parse(el.dataset[k]),dataset);
 p.on('request',u=>{if(/^https?:/.test(u.url())&&!u.url().startsWith(s.origin+'/'))row.errors.push('external')});p.on('pageerror',e=>row.errors.push(e.message));
 try{
  await p.addInitScript(instrument,{dataset});await p.goto(s.origin+prefix+'?model='+model+'&preset='+key);
  await p.waitForFunction(({model,dataset})=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===model&&!!document.querySelector('[data-testid=simulation-canvas]')?.dataset[dataset],{model,dataset});
  if(!await b('preset-select').isVisible())await b('rail-btn-parameters').click();assert.equal(await b('preset-select').inputValue(),key);
  const start=row.start=await current();assert.equal(start.t,0);assert.ok(start[mode]);
  await b('btn-play-pause').click();await p.waitForFunction(({dataset,target})=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]').dataset[dataset]).t>=target,{dataset,target});
  await b('btn-play-pause').click();const end=row.end=await current();assert.ok(end.t>=target);
  await b('btn-export-studio').click();await b('export-studio-drawer').waitFor({state:'visible'});await b('tab-export-media').click();
  const [dl]=await Promise.all([p.waitForEvent('download',{timeout:30000}),b('btn-strobe-composite').click()]);
  const name=key+'-'+target+'.png';await dl.saveAs(d+'/'+name);const buf=fs.readFileSync(d+'/'+name);
  row.output={name,bytes:buf.length,sha:H(buf)};
  const v=await p.evaluate(()=>window.exposures),shown=await p.evaluate(()=>window.visibleMotion);row.seen=shown.map(v=>[v.t,points(v)]);
  assert.ok(v&&v.width===960&&v.height>560&&v.height<=4096);assert.equal(v.height,buf.readUInt32BE(20));assert.equal(v.width,buf.readUInt32BE(16));
  const {dots,text,axes}=v.log; const body=text.filter(t=>t.y<560),legend=text.filter(t=>t.y>=560),coords=dots.filter(t=>t[1]>560&&t[1]<v.height-52),ys=axes.filter(t=>t[2]>560);
  Object.assign(row,{height:v.height,labels:body,legend,coords,lines:ys});
  const tail=legend.filter(x=>x.y>v.height-22),times=tail.map(v=>Number(v.value)),n=times.length,cols=points(end).length;
  row.times=times;row.columns=cols;
  assert.ok(n>=2&&n<=12&&times.every((u,i)=>Number.isFinite(u)&&(!i||u>=times[i-1])));
  assert.equal(Number(end.t.toPrecision(4)),times.at(-1));assert.equal(coords.length,n*cols);assert.ok(body.length>1);
  assert.ok(legend.every(z=>z.rect[0]>=0&&z.rect[1]>560&&z.rect[2]<=960&&z.rect[3]<=v.height));
  const overlap=[];for(let i=0;i<legend.length;i++)for(let j=0;j<i;j++){
   const [l,u,h,k]=legend[i].rect,[a,b,c,d]=legend[j].rect;if(Math.min(h,c)>Math.max(l,a)&&Math.min(k,d)>Math.max(u,b))overlap.push([i,j])}
  row.overlap=overlap;assert.deepEqual(overlap,[]);
  const read=times.map(t=>row.seen.find(ti=>Number(ti[0].toPrecision(4))===t));
  row.match=read.filter(Boolean).length;
  const one=group==='c01'||end.mode==='normal-modes',bounds=one?legend.filter(u=>u.y===560+52+34*cols).map(u=>Number(u.value)):legend.find(u=>u.value.startsWith('横 ±'))?.value.split('±').slice(1).map(v=>Number(v.split(' ')[0]));
  row.bounds=bounds;assert.ok(bounds&&bounds.length===2&&bounds.every(Number.isFinite));const [lo,hi]=bounds;
  const trace=[];for(let i=0;i<times.length;i++){
   const state=i===n-1?points(end):read[i]?.[1];if(!state)continue;
   assert.equal(state.length,cols);
   for(let c=0;c<cols;c++){
    const [x,y]=state[c],[px,py]=coords[c*n+i];
    const expected=one?[132+634*(x-lo)/(hi-lo),618+34*c]:[960*(c+.5)/cols+92*x/lo,732-92*y/hi];
    const residual=Math.hypot(px-expected[0],py-expected[1]);
    trace.push({i,c,t:times[i],x,y,px,py,expected,residual});
   }
  }
  row.trace=trace;row.maxScreenErr=Math.max(...trace.map(q=>q.residual));assert.ok(row.maxScreenErr<.65,'physical screen residual '+row.maxScreenErr);
  assert.ok(coords.every(t=>t[0]>4&&t[0]<956&&t[2]===4));assert.equal(coords.filter(t=>t[3]==='#b83e0d').length,cols);assert.ok(times.at(-1)>times[0]);
  if(v.snapshot)assert.equal(JSON.parse(v.snapshot).t,end.t);
  assert.deepEqual(row.errors,[]);row.status='OBSERVED_ACTUAL_IMAGE';
 }catch(e){row.error=String(e.stack||e);console.log(key,target,row.error.slice(0,360))}
 finally{await ctx.close();save()}
}
try{
 for(const key of rule.keys)for(const t of [.28,2.9])await observe(key,t);
 assert.ok(r.rows.length===rule.keys.length*2&&r.rows.every(x=>x.status==='OBSERVED_ACTUAL_IMAGE'));
}finally{save();await browser.close();await new Promise(done=>s.server.close(done))}
