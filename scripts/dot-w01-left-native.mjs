import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const base='52f99bc2f76c06c403a05988872ea02ccca094b0',model='wave-vibration-coupling',stock='causal-wavefront-left';
const folder='simulations/'+model+'/',out=path.resolve('artifacts/v4-w01-left-native'),dist=path.resolve('apps/web/dist');
const params={mode:'transverse',amplitude:.6,frequency:1,wavelength:2,direction:'left',causalFront:true,probeX:-2.4};
const W=2*Math.PI,C=2;
fs.mkdirSync(out,{recursive:true});
const f=n=>path.join(out,n),sha=b=>createHash('sha256').update(b).digest('hex'),saveJson=(n,v)=>fs.writeFileSync(f(n),JSON.stringify(v,null,2)+'\n');
const git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim();
const report={base,head:git('rev-parse','HEAD'),stock,params,run:process.env.GITHUB_RUN_ID,phases:[],failure:[],boundary:'Ideal leftward transverse wave from stationary x=0. Only this stock preset and its trusted probe displacement; no other mode.'};
const save=()=>saveJson('report.json',report);
const tid=(p,id)=>p.getByTestId(id),can=(p,k='simulation-canvas')=>tid(p,k);
const state=(p,k)=>can(p,k).evaluate(e=>JSON.parse(e.dataset.waveRendered??'null'));
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const file=(b,n)=>({name:n,bytes:b.length,sha:sha(b)});
const shot=async(p,n)=>file(await p.screenshot({path:f(n)}),n);
const near=(a,b,e=1e-9)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=e,'actual '+a+' ≠ '+b);
const modelY=(x,t)=>x>0||x< -2*t?0:.6*Math.sin(W*(t+x/C));
function independent(t,x){
 const tau=t+x/C;
 if(x>0||tau<0)return {y:0,vy:0,ay:0,slope:0};
 const y=.6*Math.sin(W*tau),vy=.6*W*Math.cos(W*tau);
 return {y,vy,ay:-W*W*y,slope:vy/C};
}
function physics(s,x=params.probeX){
 for(const k of ['mode','amplitude','frequency','wavelength','direction','causalFront'])assert.equal(s[k],params[k]);
 near(s.probeX,x);near(s.waveSpeed,2);near(s.frontX,-2*s.t);near(s.arrivalTime,-x/C);assert.equal(s.probeSampleDefined,1);
 const a=independent(s.t,x);
 near(s.probeY,a.y);near(s.probeAy,a.ay,1e-7);
 if(Math.abs(s.t+x/C)>1e-10){near(s.probeVy,a.vy);near(s.spatialSlope,a.slope);}
 near(s.historyLast.x,s.t);near(s.historyLast.y,s.probeY);
 if(s.t< -x/C-1e-10)assert.deepEqual([s.probeY,s.probeVy,s.probeAy,s.spatialSlope],[0,0,0,0]);
 return a;
}
async function waitState(p,c,k='simulation-canvas'){
 await p.waitForFunction(({c,k})=>{
  const s=JSON.parse(document.querySelector('[data-testid="'+k+'"]')?.dataset.waveRendered??'null');
  return s?.causalFront===true&&(c.t===undefined||Math.abs(s.t-c.t)<=1e-9)&&(c.min===undefined||s.t>=c.min)
    &&(c.x===undefined||Math.abs(s.probeX-c.x)<=1e-8);
 },{c,k});
}
let browser,server,origin;
async function phase(name,size,fn,offline=false){
 const r={name,viewport:size,errors:[],outside:[]};report.phases.push(r);save();
 const ctx=await browser.newContext({viewport:size,screen:size,deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',acceptDownloads:true,offline});
 const p=await ctx.newPage();p.setDefaultTimeout(13500);
 p.on('pageerror',e=>r.errors.push(e.message));
 p.on('request',q=>{const u=q.url();if(/^https?:/.test(u)&&(offline||!u.startsWith(origin+'/')))r.outside.push(u);});
 await p.addInitScript(()=>{
  window.__waveInput=[];
  for(const k of ['pointerdown','pointerup','pointermove','click','keydown','change','input'])document.addEventListener(k,e=>{
   if(k==='pointermove'&&!e.buttons)return;
   const n=e.target.closest?.('[data-testid],button,input,select,summary');
   if(n&&window.__waveInput.length<210)window.__waveInput.push({k,id:n.getAttribute('data-testid')??n.getAttribute('aria-label')??n.innerText,trust:e.isTrusted,xy:[e.clientX,e.clientY],key:e.key,value:n.value});
  },true);
  const P=CanvasRenderingContext2D.prototype,tag=c=>['simulation-canvas','sf-canvas'].includes(c?.dataset?.testid);
  const old={...Object.fromEntries(['clearRect','fillRect','beginPath','moveTo','lineTo','stroke','arc','fill','fillText'].map(k=>[k,P[k]]))};
  const wipe=()=>window.__pfWavePaint={wave:null,ghost:null,graph:null,lines:[],arcs:[],labels:[]};
  const pointMap=ctx=>{
   const q=ctx.getTransform(),r=ctx.canvas.getBoundingClientRect(),a=r.width/ctx.canvas.width,b=r.height/ctx.canvas.height;
   return ([x,y])=>({x:(q.a*x+q.c*y+q.e)*a,y:(q.b*x+q.d*y+q.f)*b});
  };
  P.clearRect=function(...a){if(tag(this.canvas))wipe();return old.clearRect.apply(this,a);};
  P.fillRect=function(x,y,w,h){if(tag(this.canvas)&&x===0&&y===0&&w>=this.canvas.clientWidth-1&&h>=this.canvas.clientHeight-1)wipe();return old.fillRect.apply(this,arguments);};
  P.beginPath=function(...a){if(tag(this.canvas)){this.__wavePts=[];this.__waveArc=null;}return old.beginPath.apply(this,a);};
  P.moveTo=function(x,y){if(this.__wavePts)this.__wavePts.push([x,y]);return old.moveTo.call(this,x,y);};
  P.lineTo=function(x,y){if(this.__wavePts)this.__wavePts.push([x,y]);return old.lineTo.call(this,x,y);};
  P.stroke=function(...a){
   const o=window.__pfWavePaint,pts=this.__wavePts;
   if(o&&tag(this.canvas)&&pts?.length>=2){
    const ink=this.strokeStyle,map=pointMap(this),dash=this.getLineDash();
    if(['#67e8f9','#0369a1'].includes(ink)&&pts.length>=400)o.wave=pts.map(map);
    else if(['#fbbf24','#a16207'].includes(ink)&&pts.length>=320)o.ghost=pts.map(map);
    else if(['#f472b6','#be185d'].includes(ink)&&!dash.length&&(!o.graph||pts.length>o.graph.length))o.graph=pts.map(map);
    else if(pts.length===2&&o.lines.length<290)o.lines.push({ink,dash,p:pts.map(map)});
   }
   return old.stroke.apply(this,a);
  };
  P.arc=function(x,y,r,...a){if(tag(this.canvas))this.__waveArc=[x,y,r];return old.arc.call(this,x,y,r,...a);};
  P.fill=function(...a){
   const o=window.__pfWavePaint,x=this.__waveArc;
   if(o&&tag(this.canvas)&&x&&o.arcs.length<170)o.arcs.push({p:pointMap(this)(x),r:x[2],ink:this.fillStyle});
   return old.fill.apply(this,a);
  };
  P.fillText=function(t,x,y,...a){
   const o=window.__pfWavePaint;
   if(o&&tag(this.canvas)&&o.labels.length<180){
    const p=pointMap(this)([x,y]),m=this.measureText(t);
    o.labels.push({text:String(t),font:this.font,ink:this.fillStyle,box:{left:p.x-m.actualBoundingBoxLeft,right:p.x+m.actualBoundingBoxRight,top:p.y-m.actualBoundingBoxAscent,bottom:p.y+m.actualBoundingBoxDescent}});
   }
   return old.fillText.call(this,t,x,y,...a);
  };
 });
 try{await fn(p,r,ctx);assert.deepEqual(r.errors,[]);assert.deepEqual(r.outside,[]);r.actionStatus='ACTUAL_RAW_RECORDED_NOT_VISUAL_SIGNOFF';}
 catch(e){r.actionStatus='PARTIAL_OR_REAL_HOLD';r.error=String(e.stack??e);report.failure.push({name,error:r.error});r.partial=await shot(p,name+'-first-fail.png').catch(()=>null);}
 finally{r.input=await p.evaluate(()=>window.__waveInput).catch(()=>[]);save();await ctx.close();}
}
async function stockPage(p){
 await p.goto(origin+'/PhysForge/?model='+model,{waitUntil:'domcontentloaded'});
 await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
 await tid(p,'preset-select').selectOption(stock);await waitState(p,{t:0,x:-2.4});await settle(p);physics(await state(p));
}
async function openExport(p){
 if(await tid(p,'btn-export-studio').isVisible())await tid(p,'btn-export-studio').click();
 else {await tid(p,'btn-tools-menu').click();await tid(p,'btn-export-studio-menu').click();}
}
async function download(p,k,n){
 const [dl]=await Promise.all([p.waitForEvent('download'),tid(p,k).click()]);await dl.saveAs(f(n));return file(fs.readFileSync(f(n)),n);
}
async function originalScene(p,r){
 await openExport(p);await tid(p,'tab-export-media').click();
 r.actualScene=await download(p,'btn-export-preset-json','01-actual-stock-startup-scene.json');
 r.scene=JSON.parse(fs.readFileSync(f(r.actualScene.name),'utf8'));assert.equal(r.scene.modelId,model);
 for(const k in params)assert.equal(r.scene.params[k],params[k]);
 await tid(p,'btn-close-export-studio').click();save();await settle(p);
}
async function originalSvg(p,r){
 await openExport(p);await tid(p,'tab-export-svg').click();await tid(p,'svg-preview-box').locator('svg').first().waitFor({state:'visible'});
 r.svg=await download(p,'btn-download-svg','08-actual-prepost-arrival-worksheet.svg');await tid(p,'btn-close-export-studio').click();save();
}
const paintData=(p,k='simulation-canvas')=>can(p,k).evaluate(el=>{
 const q=n=>document.querySelector('[data-testid="'+n+'"]');
 const rr=e=>{const a=e?.getBoundingClientRect();return a?.width&&a?.height?{left:a.left,top:a.top,right:a.right,bottom:a.bottom,width:a.width,height:a.height}:null;};
 const dom=q('wave-readouts')??q('sf-wave-readouts'),prefix=k=>q('wave-'+k)??q('sf-wave-'+k), u=q('uplot-container');
 const val=k=>parseFloat(prefix(k)?.textContent??'');
 const read=id=>Array.from(document.querySelectorAll('[data-testid=formula-card] [data-formula-id="'+id+'"] annotation[encoding="application/x-tex"]')).map(a=>a.textContent);
 return {s:JSON.parse(el.dataset.waveRendered??'null'),paint:window.__pfWavePaint,fit:JSON.parse(el.dataset.waveView??'null'),rect:rr(el),view:[innerWidth,innerHeight,devicePixelRatio],
  boxes:Object.fromEntries(['fullscreen-title','fullscreen-formula','fullscreen-controls','story-hud','right-control-panel','floating-scope-dock'].map(n=>[n,rr(q(n))])),
  dom:{t:+dom?.dataset.sampleTime,y:val('probeY'),vy:val('probeVy'),ay:val('probeAy'),arrival:val('arrivalTime')},formula:{slope:read('slope-velocity'),arrival:read('causal-front')},
  chart:{t:+u?.dataset.lastSampleT,n:+u?.dataset.sampleCount,a:u?.dataset.plotChannelA,b:u?.dataset.plotChannelB,draws:!!u?.querySelector('.uplot canvas')}};
});
function physicalPaint(o,withGraph=true,x=params.probeX){
 const s=o.s,a=physics(s,x), wave=o.paint?.wave,ghost=o.paint?.ghost,graph=o.paint?.graph;
 assert.ok(wave?.length>=401,'actual continuous blue spatial path present');
 const ppm=(wave.at(-1).x-wave[0].x)/8,px=(w)=>wave[0].x+(w+4)*ppm,yzero=wave.at(-1).y;
 const toScreen=(x,y)=>({x:px(x),y:yzero-y*ppm});
 assert.ok(ppm>0);const world=p=>({x:(p.x-px(0))/ppm,y:(yzero-p.y)/ppm});
 const nearest=(seq,w)=>seq.reduce((l,r)=>Math.abs(r.x-px(w))<Math.abs(l.x-px(w))?r:l);
 const S=world(nearest(wave,0)),P=world(nearest(wave,x));
 near(S.x,0);near(P.x,x);near(S.y,modelY(0,s.t));near(P.y,a.y);
 const far=world(wave.at(-1));near(far.y,0);
 const actualProbe=o.paint.arcs.find(b=>b.ink==='#f472b6'&&Math.abs(b.p.x-px(x))<1e-6&&Math.abs(b.p.y-toScreen(x,a.y).y)<1e-6);
 assert.ok(actualProbe,'observed solid pink probe at independently predicted physical position');
 const line=(v)=>o.paint.lines.find(l=>l.ink==='#fbbf24'&&l.dash.length>0&&l.p.every(p=>Math.abs(p.x-v)<1e-6));
 const front=s.frontX>=-4?line(px(s.frontX)):null;
 if(s.frontX>=-4)assert.ok(front,'actual moving front stroke follows the physical clock');
 const g=ghost&&world(nearest(ghost,x));
 if(g){near(g.x,x);near(g.y,modelY(x,s.t+.08));}
 const graphRect={left:toScreen(-3.7,0).x,right:toScreen(3.7,0).x,top:toScreen(0,-.6-.68).y,bottom:toScreen(0,-.6-1.78).y};
 const gt=Math.max(4,s.t),t0=gt-4,mid=(-.6-1.78-.6-.68)/2;
 const graphX=t=>toScreen(-3.7+7.4*(t-t0)/4,0).x;
 if(withGraph&&s.t>0){
  assert.ok(graph?.length>=2,'real fixed-probe Canvas time curve, not an invented prehistory');
  const last=graph.at(-1);near(last.x,graphX(s.t),1e-6);
  near(last.y,toScreen(0, mid+s.probeY/.6*1.1*.42).y,1e-6);
  if(s.t<1.2-1e-10)assert.ok(graph.every(g=>Math.abs(g.y-toScreen(0,mid).y)<1e-7),'actual time samples are flat before arrival');
 }
 return {t:s.t,source:S,probe:P,actualProbe,front:front?.p,graphRect,
  historyEnd:graph?.at(-1),ghost:g,safe:{rect:o.rect,boxes:o.boxes},waveEdge:[wave[0],wave.at(-1)],
  labels:o.paint.labels.filter(l=>/^(空间波形|探针|固定质点|波前|传播)/.test(l.text)),worldProjection:{ppm,xZero:px(0),yZero:yzero}};
}
async function story(p,r){
 await stockPage(p);if(!await tid(p,'btn-fullscreen-speech').isVisible())await tid(p,'btn-tools-menu').click();
 await tid(p,'btn-fullscreen-speech').click();await tid(p,'btn-toggle-story').click();
 await tid(p,'story-hud').getByRole('button',{name:/第 8 镜/}).click();await settle(p);await waitState(p,{t:0,x:-2.4});
 const clip=async key=>{const o=await paintData(p);const proof=physicalPaint(o,false);
  r[key]={o,measured:proof,photo:await shot(p,r.viewport.width+'-actual-stock-left-'+key+'.png')};
  assert.equal(o.fit.automatic,true);
  const right=o.boxes['fullscreen-formula'].left-o.rect.left;
  assert.ok(proof.waveEdge[1].x<right-8&&proof.graphRect.right<right-8);
 };
 await clip('initial');
 if(r.viewport.width===1024){
   const play=tid(p,'fullscreen-controls').getByTestId('btn-play-pause');await play.click();await waitState(p,{min:1.28});await play.click();await settle(p);await clip('after-causal-arrival');
 }
}
async function actual(p,r){
 await stockPage(p);const dock=tid(p,'btn-expand-oscilloscope'),show=tid(p,'btn-toggle-formula-values');if(await dock.isVisible())await dock.click();
 if(await show.getAttribute('aria-pressed')!=='true')await show.click();await settle(p);
 const play=tid(p,'topbar-transport').getByTestId('btn-play-pause');await play.click();
 r.rows=await p.evaluate(()=>new Promise((ok,no)=>{
  const a=[],q=k=>document.querySelector('[data-testid="'+k+'"]');let last=-1,ttl=performance.now()+6900;
  function raf(ms){
   const v=JSON.parse(q('simulation-canvas')?.dataset.waveRendered??'null');
   if(v&&v.t>last){last=v.t;a.push({v,dom:Number(q('wave-readouts')?.dataset.sampleTime),chart:Number(q('uplot-container')?.dataset.lastSampleT)});}
   if(last>=2.31)ok(a);else if(ms>ttl)no(Error('actual stock left wave did not cover first cycle'));else requestAnimationFrame(raf);
  }requestAnimationFrame(raf);
 }));
 await play.click();await settle(p);for(const q of r.rows)physics(q.v);
 r.lag=r.rows.reduce((o,q)=>[Math.max(o[0],Math.abs(q.v.t-q.dom)),Math.max(o[1],Math.abs(q.v.t-q.chart))],[0,0]);
 assert.ok(r.lag.every(x=>x<1e-9),JSON.stringify(r.lag));
 r.current=await paintData(p);r.measured=physicalPaint(r.current,false);r.native=await shot(p,'1280-real-left-held-after-cycle.png');
 assert.ok(r.rows.length>=80&&r.rows.some(q=>q.v.t<1.2&&q.v.probeY===0)&&r.rows.some(q=>q.v.t>1.2&&q.v.probeY>0)&&r.rows.some(q=>q.v.t>1.2&&q.v.probeY<0));
}
try{
 const h=await startDistServer();server=h.server;origin=h.origin;browser=await launchBrowser();
 await phase('actual-left-compact-Story8',{width:1024,height:576},story);
 await phase('actual-left-UHD-Story8',{width:3840,height:2160},story);
 await phase('actual-left-cycle-and-clocks',{width:1280,height:720},actual);
}catch(e){report.failure.push({name:'fatal',error:String(e.stack??e)});}
finally{save();await browser?.close();if(server)await new Promise(r=>server.close(r));if(report.failure.length)process.exitCode=1;}
