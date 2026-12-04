import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {startDistServer,launchBrowser} from './visual-audit.mjs';
const out='artifacts/dot-s04-uhd-label',dist='apps/web/dist';fs.mkdirSync(out,{recursive:true});
const hash=b=>createHash('sha256').update(b).digest('hex');
const src=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
 const f=path.join(d,e.name);return e.isDirectory()?walk(f):[[path.relative(dist,f),hash(fs.readFileSync(f))]];
});
const report={scope:'S04 4K label legibility and native stroke interference only; no new physical certification',src,distSha256:hash(JSON.stringify(walk(dist))),indexSha256:hash(fs.readFileSync(dist+'/index.html')),checks:[],photos:{},errors:[],outside:[]};
const {server,origin}=await startDistServer();let b,c,p;
try{
 b=await launchBrowser();report.browser=b.version();
 c=await b.newContext({viewport:{width:3840,height:2160},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
 await c.addInitScript(()=>{
  const proto=CanvasRenderingContext2D.prototype, paint=new WeakMap(), lines=new WeakMap(), arcs=new WeakMap();
  for(const op of ['beginPath','moveTo','lineTo','arc','stroke','fillText','fillRect']){
   const fn=proto[op];proto[op]=function(...a){
    const c=this.canvas;
    if(c?.dataset.testid==='simulation-canvas'){
      const tr=this.getTransform(),box=c.getBoundingClientRect();
      const xy=(x,y)=>[(tr.a*x+tr.e)*box.width/c.width,(tr.d*y+tr.f)*box.height/c.height];
      if(op==='fillRect'&&a[0]===0&&a[1]===0&&Math.abs(a[2]*tr.a-c.width)<2&&Math.abs(a[3]*tr.d-c.height)<2)paint.set(c,{labels:{},trail:[],arrow:[]});
      if(op==='beginPath'){lines.set(this,[]);arcs.delete(this);}
      if(op==='arc'&&a[3]===0&&Math.abs(a[4]-Math.PI*2)<1e-10){const [x,y]=xy(a[0],a[1]);arcs.set(this,{x,y,r:Math.abs(tr.a*a[2]*box.width/c.width)});}
      if(op==='moveTo'||op==='lineTo')lines.get(this)?.push(xy(a[0],a[1]));
      const o=paint.get(c),cur=lines.get(this);
      if(o&&op==='stroke'&&arcs.has(this)&&['#64748b','#94a3b8'].includes(String(this.strokeStyle).toLowerCase()))o.targetOrbit=arcs.get(this);
      if(o&&op==='stroke'&&cur?.length>2&&['#38bdf8','#0369a1'].includes(String(this.strokeStyle).toLowerCase()))o.trail=cur;
      if(o&&op==='stroke'&&cur?.length===2&&['#fcd34d','#9a3412'].includes(String(this.strokeStyle).toLowerCase()))o.arrow=cur;
      if(o&&op==='fillText'&&['探测器','追踪舱','目标舱','行星（符号）'].includes(a[0])){
       const [name,x,y]=a,m=this.measureText(name);
       const [l,t]=xy(x-m.actualBoundingBoxLeft,y-m.actualBoundingBoxAscent);
       const [r,bot]=xy(x+m.actualBoundingBoxRight,y+m.actualBoundingBoxDescent);
       o.labels[name]={l,t,r,b:bot,font:this.font};
      }
    }
    return fn.apply(this,a);
   };
  }
  window.pfS04EntityWitness=()=>{
    const el=document.querySelector('[data-testid="simulation-canvas"]');
    if(!el?.dataset.orbitCompareRendered)return null;
    return {s:JSON.parse(el.dataset.orbitCompareRendered),paint:paint.get(el),size:[el.width,el.height]};
  };
 });
 p=await c.newPage();
 p.on('pageerror',e=>report.errors.push(e.message));p.on('request',q=>{if(/^https?:/.test(q.url())&&!q.url().startsWith(origin+'/'))report.outside.push(q.url())});
 const t=id=>p.getByTestId(id),v=id=>p.locator('[data-testid="'+id+'"]:visible');
 const settle=()=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame)});
 const sample=()=>p.evaluate(()=>window.pfS04EntityWitness());
 const crosses=(box,pts)=>{
   for(let i=1;i<pts.length;i++){
    const a=pts[i-1],b=pts[i],n=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])*2)||1;
    for(let s=0;s<=n;s++){
      const x=a[0]+(b[0]-a[0])*s/n,y=a[1]+(b[1]-a[1])*s/n;
      if(x>=box.l-2&&x<=box.r+2&&y>=box.t-2&&y<=box.b+2)return true;
    }
   }return false;
 };
 for(const [preset,mode,theme] of [['rendezvous-prograde-paradox','rendezvous','projector']]){
   await p.goto(origin+'/PhysForge/?model=stse-gravity-assist-rendezvous');await p.waitForFunction(()=>Boolean(window.pfS04EntityWitness()));
   if((await p.evaluate(()=>document.documentElement.dataset.theme))!==theme){
    await t('btn-tools-menu').click();await t('btn-theme').click();if(await t('tools-menu').isVisible())await t('btn-tools-menu').click();
   }
   await p.waitForFunction(theme=>document.documentElement.dataset.theme===theme,theme);
   await t('preset-select').selectOption(preset);await settle();await t('btn-fullscreen-speech').click();await settle();
   const initial=await sample();assert.equal(initial.s.mode,mode);assert.equal(initial.s.t,0);
   const play=v('btn-play-pause');await play.click();
   await p.waitForFunction(()=>window.pfS04EntityWitness()?.s.t>=1.29);
   await play.click();await settle();const after=await sample();
   const label=after.paint.labels[mode==='rendezvous'?'追踪舱':'探测器'];
   const actor2=after.paint.labels[mode==='rendezvous'?'目标舱':'行星（符号）'];
   const evidence={preset,theme,time:after.s.t,label,actor2,photo:preset+'.png',
     recentVertices:after.paint.trail.length,tailCrossesActor:label?crosses(label,after.paint.trail):null,actorArrowCrossesActor:label?crosses(label,after.paint.arrow):null,
     actor2TrailCross:actor2?crosses(actor2,after.paint.trail):null,canvas:after.size,targetOrbit:after.paint.targetOrbit};
   assert.ok(evidence.targetOrbit&&evidence.targetOrbit.r>=80,'actual dashed reference circle not captured');
   const ring=Array.from({length:361},(_,i)=>{
    const a=i*Math.PI/180,{x,y,r}=evidence.targetOrbit;
    return [x+r*Math.cos(a),y+r*Math.sin(a)];
   });
   evidence.orbitCrossesActor=label?crosses(label,ring):null;
   evidence.orbitCrossesTarget=actor2?crosses(actor2,ring):null;
   report.checks.push(evidence);report.photos[evidence.photo]=hash(await p.screenshot({path:out+'/'+evidence.photo}));
   await t('btn-exit-fullscreen-speech').click();await settle();assert.equal((await sample()).s.t,after.s.t);
 }
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.outside,[]);
 for(const q of report.checks){
   assert.ok(q.label&&q.actor2&&parseFloat(q.label.font.match(/\d+(?:\.\d+)?px/)?.[0]??'0')>=32,'actual large presentation font');
   assert.ok(q.recentVertices>=15,'real trajectory present');
   assert.equal(q.tailCrossesActor,false,q.preset+' probe label overlaps real trace');
   assert.equal(q.actorArrowCrossesActor,false,q.preset+' probe label overlaps arrow');
   assert.equal(q.actor2TrailCross,false,q.preset+' body label overlaps trace');
   assert.equal(q.orbitCrossesActor,false,'dashed ring crosses probe glyph');
   assert.equal(q.orbitCrossesTarget,false,'dashed ring crosses target glyph');
 }
 report.status='S04_UHD_LABEL_TARGET_PASS_PENDING_NATIVE_REVIEW';
}catch(e){report.failure=e.stack;if(p){try{report.photos['unexpected.png']=hash(await p.screenshot({path:out+'/unexpected.png',timeout:2000}));}catch{}}throw e;}
finally{fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2)+'\n');await c?.close();await b?.close();await new Promise(resolve=>server.close(resolve));}
