import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const base='52f99bc2f76c06c403a05988872ea02ccca094b0',model='wave-vibration-coupling',stock='causal-wavefront-startup';
const folder='simulations/'+model+'/',out=path.resolve('artifacts/w01-causal-wide'),dist=path.resolve('apps/web/dist');
const params={mode:'transverse',amplitude:.65,frequency:1,wavelength:2,direction:'right',causalFront:true,probeX:2.6};
const W=2*Math.PI,C=2;
fs.mkdirSync(out,{recursive:true});
const f=n=>path.join(out,n),sha=b=>createHash('sha256').update(b).digest('hex'),saveJson=(n,v)=>fs.writeFileSync(f(n),JSON.stringify(v,null,2)+'\n');
const git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim();
const report={base,head:git('rev-parse','HEAD'),stock,params,run:process.env.GITHUB_RUN_ID,phases:[],failure:[],boundary:'Ideal rightward transverse wave from stationary x=0. Only this stock preset and its trusted probe displacement; no other mode.'};
const save=()=>saveJson('report.json',report);
const tid=(p,id)=>p.getByTestId(id),can=(p,k='simulation-canvas')=>tid(p,k);
const state=(p,k)=>can(p,k).evaluate(e=>JSON.parse(e.dataset.waveRendered??'null'));
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const file=(b,n)=>({name:n,bytes:b.length,sha:sha(b)});
const shot=async(p,n)=>file(await p.screenshot({path:f(n)}),n);
const near=(a,b,e=1e-9)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=e,'actual '+a+' ≠ '+b);
const modelY=(x,t)=>x<0||x>2*t?0:.65*Math.sin(W*(t-x/C));
function independent(t,x){
 const tau=t-x/C;
 if(x<0||tau<0)return {y:0,vy:0,ay:0,slope:0};
 const y=.65*Math.sin(W*tau),vy=.65*W*Math.cos(W*tau);
 return {y,vy,ay:-W*W*y,slope:-vy/C};
}
function physics(s,x=params.probeX){
 for(const k of ['mode','amplitude','frequency','wavelength','direction','causalFront'])assert.equal(s[k],params[k]);
 near(s.probeX,x);near(s.waveSpeed,2);near(s.frontX,2*s.t);near(s.arrivalTime,x/C);assert.equal(s.probeSampleDefined,1);
 const a=independent(s.t,x);
 near(s.probeY,a.y);near(s.probeAy,a.ay,1e-7);
 if(Math.abs(s.t-x/C)>1e-10){near(s.probeVy,a.vy);near(s.spatialSlope,a.slope);}
 near(s.historyLast.x,s.t);near(s.historyLast.y,s.probeY);
 if(s.t<x/C-1e-10)assert.deepEqual([s.probeY,s.probeVy,s.probeAy,s.spatialSlope],[0,0,0,0]);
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
 await tid(p,'preset-select').selectOption(stock);await waitState(p,{t:0,x:2.6});await settle(p);physics(await state(p));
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
 const ppm=(wave.at(-1).x-wave[0].x)/8,px=(w)=>wave[0].x+(w+4)*ppm,yzero=wave[0].y;
 const toScreen=(x,y)=>({x:px(x),y:yzero-y*ppm});
 assert.ok(ppm>0);const world=p=>({x:(p.x-px(0))/ppm,y:(yzero-p.y)/ppm});
 const nearest=(seq,w)=>seq.reduce((l,r)=>Math.abs(r.x-px(w))<Math.abs(l.x-px(w))?r:l);
 const S=world(nearest(wave,0)),P=world(nearest(wave,x));
 near(S.x,0);near(P.x,x);near(S.y,modelY(0,s.t));near(P.y,a.y);
 const far=world(wave.at(-1));if(s.frontX<4)near(far.y,0);
 const actualProbe=o.paint.arcs.find(b=>b.ink==='#f472b6'&&Math.abs(b.p.x-px(x))<1e-6&&Math.abs(b.p.y-toScreen(x,a.y).y)<1e-6);
 assert.ok(actualProbe,'observed solid pink probe at independently predicted physical position');
 const line=(v)=>o.paint.lines.find(l=>l.ink==='#fbbf24'&&l.dash.length>0&&l.p.every(p=>Math.abs(p.x-v)<1e-6));
 const front=s.frontX<=4?line(px(s.frontX)):null;
 if(s.frontX<=4)assert.ok(front,'actual moving front stroke follows the physical clock');
 const g=ghost&&world(nearest(ghost,x));
 if(g){near(g.x,x);near(g.y,modelY(x,s.t+.08));}
 const graphRect={left:toScreen(-3.7,0).x,right:toScreen(3.7,0).x,top:toScreen(0,-.65-.68).y,bottom:toScreen(0,-.65-1.78).y};
 const gt=Math.max(4,s.t),t0=gt-4,mid=(-.65-1.78-.65-.68)/2;
 const graphX=t=>toScreen(-3.7+7.4*(t-t0)/4,0).x;
 if(withGraph&&s.t>0){
  assert.ok(graph?.length>=2,'real fixed-probe Canvas time curve, not an invented prehistory');
  const last=graph.at(-1);near(last.x,graphX(s.t),1e-6);
  near(last.y,toScreen(0, mid+s.probeY/.65*1.1*.42).y,1e-6);
  if(s.t<1.3-1e-10)assert.ok(graph.every(g=>Math.abs(g.y-toScreen(0,mid).y)<1e-7),'actual time samples are flat before arrival');
 }
 return {t:s.t,source:S,probe:P,actualProbe,front:front?.p,graphRect,
  historyEnd:graph?.at(-1),ghost:g,safe:{rect:o.rect,boxes:o.boxes},waveEdge:[wave[0],wave.at(-1)],
  labels:o.paint.labels.filter(l=>/^(空间波形|探针|固定质点|波前|传播)/.test(l.text)),worldProjection:{ppm,xZero:px(0),yZero:yzero}};
}
function bodyHit([a,b],r){
 let lo=0,hi=1;const x=b.x-a.x,y=b.y-a.y;
 for(const [u,v,m,n] of [[a.x,x,r.left,r.right],[a.y,y,r.top,r.bottom]]){
  if(Math.abs(v)<1e-10){if(u<m||u>n)return false;continue;}
  const c=(m-u)/v,d=(n-u)/v;lo=Math.max(lo,Math.min(c,d));hi=Math.min(hi,Math.max(c,d));if(lo>hi)return false;
 }return true;
}
function over(x,s){
 const {rect,boxes}=x.safe,z={};
 for(const key of ['fullscreen-title','fullscreen-formula','story-hud','fullscreen-controls']){
  const r=boxes[key];if(!r)continue;const a=[];
  const abs=p=>({x:p.x+rect.left,y:p.y+rect.top});
  for(let i=1;i<s.paint.wave.length;i++)if(bodyHit([abs(s.paint.wave[i-1]),abs(s.paint.wave[i])],r))a.push('wave-segment:'+i);
  for(const p of x.labels){
   const b={left:p.box.left+rect.left,right:p.box.right+rect.left,top:p.box.top+rect.top,bottom:p.box.bottom+rect.top};
   const area=Math.max(0,Math.min(b.right,r.right)-Math.max(b.left,r.left))*Math.max(0,Math.min(b.bottom,r.bottom)-Math.max(b.top,r.top));
   if(area>0)a.push({label:p.text,area,b});
  }
  if(a.length)z[key]={hits:a.length,items:a.filter(v=>typeof v==='object'),firstWaveSeg:a.find(v=>typeof v==='string')};
 }
 return z;
}
async function snap(p,r,n,k='simulation-canvas',graph=true,x=params.probeX){
 const q=await paintData(p,k),g=physicalPaint(q,graph,x);
 const a={file:await shot(p,n+'.png'),s:q.s,shape:g,overlap:over(g,q),dom:q.dom,chart:q.chart,
   css:q.view,fit:q.fit,spaceStroke:q.paint.wave.length,graphStroke:q.paint.graph?.length??0};
 r.frames??=[];r.frames.push(a);save();return a;
}
function jpgSize(b){
 for(let o=2;o+9<b.length;){assert.equal(b[o++],255);while(b[o]===255)o++;
  const k=b[o++];if(k>=192&&k<=207&&![196,200,204].includes(k))return [b.readUInt16BE(o+5),b.readUInt16BE(o+3)];
  const n=b.readUInt16BE(o);if(n<2)break;o+=n;
 }throw Error('unreadable Chrome JPEG');
}
async function actualCdp(p,ctx,r,play){
  await play.click();await waitState(p,{min:.94,x:2.6});
  const raw=await p.evaluate(()=>new Promise((ok,no)=>{
    let last=-1;const a=[],deadline=performance.now()+6500;
    const q=k=>document.querySelector('[data-testid="'+k+'"]');
    function frame(ms){
     const s=JSON.parse(q('simulation-canvas')?.dataset.waveRendered??'null'),paint=window.__pfWavePaint,dom=q('wave-readouts'),u=q('uplot-container');
     if(s&&s.t>last&&paint?.wave){
      // Condense the real browser strokes without modifying app state or paint.
      const w=paint.wave,ppm=(w.at(-1).x-w[0].x)/8,x0=w[0].x+4*ppm,y0=w[0].y;
      const closest=(rows,x)=>rows?.reduce((p,q)=>Math.abs(q.x-(x0+x*ppm))<Math.abs(p.x-(x0+x*ppm))?q:p);
      const b=k=>parseFloat(q('wave-'+k)?.textContent??'');
      const ann=id=>[...document.querySelectorAll('[data-testid=formula-card] [data-formula-id="'+id+'"] annotation[encoding="application/x-tex"]')].map(z=>z.textContent);
      const r=q('simulation-canvas').getBoundingClientRect();
      a.push({ms,wall:performance.timeOrigin+ms,s,x0,y0,ppm,rect:[r.left,r.top,r.width,r.height],source:closest(w,0),probe:closest(w,s.probeX),ghost:closest(paint.ghost,s.probeX),
       front:paint.lines.find(k=>k.ink==='#fbbf24'&&k.dash.length&&k.p.every(e=>Math.abs(e.x-(x0+s.frontX*ppm))<1e-6))?.p,
       graphLast:paint.graph?.at(-1),graphN:paint.graph?.length,
       dom:{t:+dom?.dataset.sampleTime,y:b('probeY'),vy:b('probeVy'),ay:b('probeAy'),arrival:b('arrivalTime')},
       plot:{t:+u?.dataset.lastSampleT,n:+u?.dataset.sampleCount,a:u?.dataset.plotChannelA,b:u?.dataset.plotChannelB,ink:!!u?.querySelector('.uplot canvas')},
       formula:ann('slope-velocity').find(t=>t.includes('\\text{ m/s}'))??''});
      last=s.t;
     }
     if(last>=1.76)ok(a);else if(ms>deadline)no(new Error('real short wave never reached past front '+last));else requestAnimationFrame(frame);
    }requestAnimationFrame(frame);
  }));
  saveJson('real-raf-arrival-series.json',raw);
 await play.click();await settle(p);
 const map=(a,p)=>({x:(p.x-a.x0)/a.ppm,y:(a.y0-p.y)/a.ppm});
 const relevant=raw.filter(a=>Math.abs(a.s.t-1.3)>1e-10);
 const first=relevant.filter(x=>x.s.t<1.3).at(-1)?.s,last=relevant.find(x=>x.s.t>1.3)?.s;
 r.clip={recordingReused:[47450305223,15900928676],raf:raw.length,interval:[raw[0]?.s.t,raw.at(-1)?.s.t],pre:first,post:last,nativeViewport:[1280,720],ownCanvasError:0};
 save();
 assert.ok(raw.length>=35&&first&&last&&last.probeVy>0);
 assert.ok(r.clip.interval[0]<1.14&&r.clip.interval[1]>=1.76);
 for(const a of relevant){
  physics(a.s);const S=map(a,a.source),P=map(a,a.probe),G=map(a,a.ghost);
  const sourceError=Math.abs(S.y-modelY(0,a.s.t)),probeError=Math.abs(P.y-a.s.probeY);
  r.clip.ownCanvasError=Math.max(r.clip.ownCanvasError,sourceError,probeError);
  near(S.x,0);near(P.x,2.6);near(S.y,modelY(0,a.s.t));near(P.y,a.s.probeY);near(G.y,modelY(2.6,a.s.t+.08));
  assert.ok(a.front&&a.graphN>=2);
  near(map(a,a.graphLast).x,-3.7+7.4*a.s.t/4);
  near(map(a,a.graphLast).y,(-.65-1.78-.65-.68)/2+a.s.probeY/.65*1.1*.42);
 }
 const g=(s,key)=>Math.max(...s.map(x=>x.s.t-x[key].t));
 const fnum=s=>Number(s.match(/v_\{y,P\}&=([-.\d]+)/)?.[1]);
 const decimals=(a,b,tol)=>Number.isFinite(a)&&Math.abs(a-b)<tol;
 r.timeAlignment={domLag:g(raw,'dom'),plotLag:g(raw,'plot'),
  domDist:new Set(raw.map(x=>x.dom.t)).size,plotDist:new Set(raw.map(x=>x.plot.t)).size,
  domActualChanged:raw.filter(x=>!decimals(x.dom.y,x.s.probeY,.0005001)||!decimals(x.dom.vy,x.s.probeVy,.0005001)).length,
  domOwn:raw.every(x=>{const a=independent(x.dom.t,2.6);return Math.abs(x.dom.t-1.3)<1e-9||
    (decimals(x.dom.y,a.y,.0005001)&&decimals(x.dom.vy,a.vy,.0005001)&&decimals(x.dom.ay,a.ay,.0005001)&&decimals(x.dom.arrival,1.3,.0005001));}),
  formulaFound:raw.filter(x=>Number.isFinite(fnum(x.formula))).length,
  formulaOwn:raw.filter(x=>Number.isFinite(fnum(x.formula))).every(x=>Math.abs(x.dom.t-1.3)<1e-9||decimals(fnum(x.formula),independent(x.dom.t,2.6).vy,.0005001)),
  formulaAgreesActual:raw.filter(x=>Number.isFinite(fnum(x.formula))&&decimals(fnum(x.formula),x.s.probeVy,.0005001)).length};
 save();
 assert.ok(raw.every(x=>Math.abs(x.dom.t-x.s.t)<1e-8&&Math.abs(x.plot.t-x.s.t)<1e-8),'real DOM and plot times');
 assert.equal(r.timeAlignment.domActualChanged,0);
 assert.equal(r.timeAlignment.formulaAgreesActual,r.timeAlignment.formulaFound);
}
async function freshBacking(p,n){
 const q=await can(p).evaluate(e=>({s:JSON.parse(e.dataset.waveRendered??'null'),raw:e.toDataURL('image/png').split(',')[1]}));
 const b=Buffer.from(q.raw,'base64');fs.writeFileSync(f(n),b);return {state:q.s,...file(b,n)};
}
async function layerActions(p,r,held){
 const panel=tid(p,'right-control-panel'),group=panel.locator('details').filter({hasText:'画内实时 y-t 振动缩略联动'});
 if(!await group.evaluate(i=>i.open))await group.locator('summary').click();
 await p.mouse.move(2,4);await settle(p);
 const old=await freshBacking(p,'13-workbench-layer-prior-backing.png');assert.deepEqual(old.state,held);
 r.layers=[];
 for(const [key,label] of [['ghost','微平移法下一瞬虚线波形'],['yt','画内实时 y-t 振动缩略联动']]){
  const q=group.getByRole('checkbox',{name:label,exact:true});assert.ok(await q.isChecked());
  await q.click();await p.mouse.move(2,4);await settle(p);
  const off=await freshBacking(p,'14-workbench-'+key+'-off-backing.png');assert.deepEqual(off.state,held);assert.notEqual(off.sha,old.sha);
  await q.click();await p.mouse.move(2,4);await settle(p);
  const back=await freshBacking(p,'15-workbench-'+key+'-restored-backing.png');assert.deepEqual(back.state,held);assert.equal(back.sha,old.sha);
  r.layers.push({key,baseline:old,off,back});save();
 }
}
async function studio(p,r,ctx){
 await stockPage(p);
 const start=await snap(p,r,'02-stock-workbench-at-zero');
 const v=tid(p,'btn-toggle-formula-values');if(await v.getAttribute('aria-pressed')!=='true')await v.click();
 const show=tid(p,'btn-expand-oscilloscope');if(await show.isVisible())await show.click();await settle(p);
 const top=tid(p,'topbar-transport'),play=top.getByTestId('btn-play-pause');
 await top.getByLabel('播放倍速',{exact:true}).selectOption('1');
 await actualCdp(p,ctx,r,play);
 await snap(p,r,'03-stock-workbench-past-real-arrival');
}

async function story(p,r){
 await stockPage(p);
 if(!(await tid(p,'btn-fullscreen-speech').isVisible()))await tid(p,'btn-tools-menu').click();
 await tid(p,'btn-fullscreen-speech').click();await settle(p);
 assertInitial(await snap(p,r,'09-direct-1024-fullscreen-start'),'direct1024');
 await tid(p,'btn-toggle-story').click();const hud=tid(p,'story-hud');
 const beat=hud.getByRole('button',{name:/第 2 镜.*波源起振因果波前传播/});await beat.click();
 await waitState(p,{t:0,x:2.6});await settle(p);assert.equal((await tid(p,'story-progress').innerText()).trim(),'2/13');
 const a0=await snap(p,r,'10-generated-story2-1024-start');assert.deepEqual(Object.keys(a0.overlap),[],'composed compact Story excludes chrome at startup');
 const play=tid(p,'fullscreen-controls').getByTestId('btn-play-pause');
 await play.click();await waitState(p,{min:1.41,x:2.6});await play.click();await settle(p);
 const a=await snap(p,r,'11-generated-story2-1024-after-arrival');
 assert.deepEqual(Object.keys(a.overlap),[],'actual stock story labels and path must clear visual chrome');
 await tid(p,'btn-toggle-story').click();await hud.waitFor({state:'detached'});
 await tid(p,'btn-exit-fullscreen-speech').click();await settle(p);
 r.returned={stock:await tid(p,'preset-select').inputValue(),state:await state(p)};
 r.heldPhysicalState=JSON.stringify(r.returned.state)===JSON.stringify(a.s);save();
 assert.ok(r.heldPhysicalState);assert.equal(r.returned.stock,'','generated beat 1 actually changes params before returning to beat 2; no inferred ID');
}
async function worksheet(p,r){
 const n='08-actual-prepost-arrival-worksheet.svg';assert.ok(fs.existsSync(f(n)));
 await p.goto(pathToFileURL(f(n)).href,{waitUntil:'load'});await settle(p);
 const m=await p.evaluate(()=>{const q=document.querySelector('svg');return {size:[+q.getAttribute('width'),+q.getAttribute('height')],texts:[...q.querySelectorAll('text')].map(t=>t.textContent),view:q.getAttribute('viewBox')};});
 r.actual=m;await p.setViewportSize({width:m.size[0],height:m.size[1]});r.file=await shot(p,'12-complete-native-startup-worksheet.png');save();
 assert.ok(m.texts.some(s=>s.includes('波前'))&&m.texts.some(s=>s.includes('实际采样')));
}
async function standalone(p,r){
 const n='01-actual-stock-startup-scene.json',o='w01-causal-startup-actual-file.html';
 assert.ok(fs.existsSync(f(n)));execFileSync('node',['apps/singlefile-exporter/export.mjs','--preset-file',f(n),'--out',f(o)],{encoding:'utf8',stdio:'pipe',timeout:120000});
 r.html={...file(fs.readFileSync(f(o)),o),inputSha:sha(fs.readFileSync(f(n)))};save();
 await p.goto(pathToFileURL(f(o)).href,{waitUntil:'load'});await waitState(p,{t:0,x:2.6},'sf-canvas');await settle(p);
 const pre=await snap(p,r,'16-file-origin-actual-before-start','sf-canvas');
 await p.getByRole('button',{name:'单步',exact:true}).click();await waitState(p,{t:1/60,x:2.6},'sf-canvas');
 r.step=await state(p,'sf-canvas');physics(r.step);
 const play=tid(p,'sf-play-pause');await p.getByLabel('播放倍速',{exact:true}).selectOption('1');
 await play.click();await waitState(p,{min:.73,x:2.6},'sf-canvas');await play.click();await settle(p);
 const middle=await snap(p,r,'17-file-origin-real-prearrival-zero','sf-canvas');assert.ok(middle.s.t<1.28);assert.equal(middle.s.probeY,0);
 await play.click();await waitState(p,{min:1.45,x:2.6},'sf-canvas');await play.click();await settle(p);
 const after=await snap(p,r,'18-file-origin-real-afterarrival','sf-canvas');assert.ok(after.s.probeY>.25);
 const clock=tid(p,'sf-wave-readouts');r.readouts={t:+await clock.getAttribute('data-sample-time'),text:await clock.innerText()};
 await p.getByRole('button',{name:'复位',exact:true}).click();await waitState(p,{t:0,x:2.6},'sf-canvas');
 assert.deepEqual(await state(p,'sf-canvas'),pre.s);
}
function assertInitial(a,path){
 const f=a.shape.front?.[0]?.x;const gold=a.shape.labels.find(k=>/^波前/.test(k.text));
 assert.ok(Number.isFinite(f)&&gold,'real front and label measured for '+path);
 let gap=gold.box.right<=f?f-gold.box.right:gold.box.left-f;
 assert.ok(gap>=7&&gap<=33,'start label must have close, clear association: '+gap);
 a.associated={cssGap:gap,t:a.s.t,label:gold.text};save();
}
async function offlineStart(p,r){
 const n='w01-causal-composed-real-file.html';
 execFileSync('node',['apps/singlefile-exporter/export.mjs','--model',model,'--preset',stock,'--out',f(n)],{encoding:'utf8',stdio:'pipe',timeout:120000});
 r.html=file(fs.readFileSync(f(n)),n);save();
 await p.goto(pathToFileURL(f(n)).href,{waitUntil:'load'});await waitState(p,{t:0,x:2.6},'sf-canvas');await settle(p);
 assertInitial(await snap(p,r,'19-composed-real-file-start','sf-canvas'),'file1280');
}

async function wide(p,r){
 await stockPage(p);await tid(p,'btn-fullscreen-speech').click();await settle(p);
 await snap(p,r,'21-direct-at-native-size');
 await tid(p,'btn-toggle-story').click();const hud=tid(p,'story-hud');await hud.getByRole('button',{name:/第 2 镜.*波源起振因果波前传播/}).click();
 await waitState(p,{t:0,x:2.6});await settle(p);const initial=await snap(p,r,'22-story-native-at-zero');
 const play=tid(p,'fullscreen-controls').getByTestId('btn-play-pause');await play.click();await waitState(p,{min:1.44,x:2.6});await play.click();await settle(p);
 const active=await snap(p,r,'23-story-native-after-wavefront');assert.deepEqual(Object.keys(initial.overlap),[]);assert.deepEqual(Object.keys(active.overlap),[]);const width=active.css[0],need=width>=3840?20:width>=2560?15:12;for(const frame of [initial,active]){const fs=frame.shape.labels.map(x=>Number(x.font.match(/([\d.]+)px/)?.[1]));assert.ok(fs.length>=5&&Math.min(...fs)>=need,JSON.stringify({width,need,fs}));}
}
async function extra(p,r){
 await stockPage(p);const held=await state(p);const panel=tid(p,'right-control-panel'),details=panel.locator('details').filter({hasText:'当前时刻 y-x 波形'});
 if(!await details.evaluate(el=>el.open))await details.locator('summary').click();
 const raw=()=>can(p).evaluate(e=>e.toDataURL());await settle(p);const old=await raw();
 r.layers=[];
 for(const [key,label] of [['wave','当前时刻 y-x 波形'],['probe','探测质点与振动方向矢量']]){
  const cb=details.getByRole('checkbox',{name:label,exact:true});assert.ok(await cb.isChecked());await cb.uncheck();await settle(p);const off=await raw();
  assert.notEqual(off,old);assert.deepEqual(await state(p),held);
  const png=await shot(p,'24-'+key+'-actual-off.png');
  await cb.check();await settle(p);assert.equal(await raw(),old);assert.deepEqual(await state(p),held);r.layers.push({key,png,exactRestore:true});
 }
}
try{
 const s=await startDistServer();server=s.server;origin=s.origin;browser=await launchBrowser();
 for(const [width,height] of [[1920,1080],[2560,1440],[3840,2160]]){
   await phase('native-'+width,{width,height},(p,r)=>wide(p,{...r,frames:(r.frames??=[])}));
   for(const filename of fs.readdirSync(out).filter(x=>/^2[1-3]-.*\.png$/.test(x)&&!x.startsWith('25-'))){
     const dest=width+'-'+filename;fs.renameSync(f(filename),f(dest));
     for(const a of report.phases.at(-1).frames??[])if(a.file.name===filename)a.file.name=dest;
   }
   save();
 }
 await phase('actual-1280-wave-and-probe-layers',{width:1280,height:720},extra);
}catch(e){report.failure.push({name:'setup',error:String(e.stack??e)});}
finally{report.status=report.failure.length?'PARTIAL_OR_REAL_RED':'RAW_RECORDED_REQUIRES_REAL_VISUAL_REVIEW';save();await browser?.close();if(server)await new Promise(r=>server.close(r));
 if(report.failure.length)process.exitCode=1;}
