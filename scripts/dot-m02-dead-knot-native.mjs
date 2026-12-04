import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const base='63e45f28efacd4018dd2c90c02071c0c4aa2262d',model='mech-dynamic-equilibrium',stock='dead-knot-triangle';
const md='simulations/'+model+'/',out=path.resolve('artifacts/v4-m02-dead-knot-native-r1'),dist=path.resolve('apps/web/dist');
const params={mode:'dead-knot-rotate',mass:2,baseAngleDeg:37,sweepAngleDeg:37,autoSweep:true},mg=19.6,rad=Math.PI/180;
fs.mkdirSync(out,{recursive:true});
const f=n=>path.join(out,n),sha=b=>createHash('sha256').update(b).digest('hex');
const git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim();
const report={base,head:git('rev-parse','HEAD'),run:process.env.GITHUB_RUN_ID,stock,params,
  modelBoundary:'Two tension ropes and a vertical equivalent load at the knot. Quasi-static teaching, not rigging and no separately modelled third cable or suspended endpoint.',phases:[],failure:[]};
const save=()=>fs.writeFileSync(f('report.json'),JSON.stringify(report,null,2)+'\n');
const tid=(p,k)=>p.getByTestId(k);
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const ref=(b,n)=>({file:n,bytes:b.length,sha:sha(b)});
const shot=async(p,n)=>ref(await p.screenshot({path:f(n)}),n);
const canvas=(p,k='simulation-canvas')=>tid(p,k);
const state=(p,k)=>canvas(p,k).evaluate(e=>JSON.parse(e.dataset.equilibriumRendered??'null'));
const same=(a,b,e=1e-9)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<e,String(a)+' vs '+String(b));
const D=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const nearPt=(a,b,e=1e-6)=>assert.ok(D(a,b)<e,'geometry '+JSON.stringify({a,b,delta:D(a,b)}));
const plus=(a,b,s=1)=>({x:a.x+b.x*s,y:a.y+b.y*s});
const polar=beta=>({x:Math.cos(beta*rad),y:Math.sin(beta*rad)});
async function waitFor(p,c,k='simulation-canvas'){
 await p.waitForFunction(({c,k})=>{
   const s=JSON.parse(document.querySelector('[data-testid="'+k+'"]')?.dataset.equilibriumRendered??'null');
   return s&&(c.theta===undefined||Math.abs(s.angleDeg-c.theta)<1e-8)&&(c.t===undefined||Math.abs(s.t-c.t)<1e-8)
    &&(c.min===undefined||s.t>=c.min)&&(c.defined===undefined||s.solutionDefined===c.defined);
 },{c,k});
}
function oracle(s,a){
 const alpha=a*rad,beta=s.angleDeg*rad,c=Math.cos(alpha-beta);
 const l={x:-Math.sin(alpha),y:Math.cos(alpha)},r={x:Math.cos(beta),y:Math.sin(beta)};
 same(s.minPullForceN,mg*Math.sin(alpha));
 if(c<=1e-12){
  assert.equal(s.solutionDefined,0);assert.ok(!('force1'in s)&&!('force2'in s)&&!('netResidualN'in s));
  return {l,r,c,defined:false};
 }
 assert.equal(s.solutionDefined,1);
 const T1=mg*Math.cos(beta)/c,T2=mg*Math.sin(alpha)/c;
 same(s.force1,T1);same(s.force2,T2);
 const residual=Math.hypot(l.x*s.force1+r.x*s.force2,l.y*s.force1+r.y*s.force2-mg);assert.ok(residual<1e-10);
 return {l,r,c,defined:true,T1,T2,residual,forces:[plus({x:0,y:0},l,T1),plus({x:0,y:0},r,T2),{x:0,y:-mg}]};
}
const autoBeta=t=>22.5+52.5*Math.sin(.9*t+Math.asin((37-22.5)/52.5));
let browser,server,origin;
async function phase(name,viewport,fn,offline=false){
 const r={name,viewport,errors:[],outside:[]};report.phases.push(r);save();
 const ctx=await browser.newContext({viewport,deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',offline,acceptDownloads:true});
 const p=await ctx.newPage();p.setDefaultTimeout(13000);
 p.on('pageerror',e=>r.errors.push(e.message));p.on('request',q=>{const u=q.url();if(/^https?:/.test(u)&&(offline||!u.startsWith(origin+'/')))r.outside.push(u);});
 await p.addInitScript(()=>{
   const cp=CanvasRenderingContext2D.prototype,text=cp.fillText;
   const watched=c=>['simulation-canvas','sf-canvas'].includes(c?.dataset?.testid);
   const pt=(v,x,y)=>{
     const q=v.getTransform(),b=v.canvas.getBoundingClientRect();
     return {x:(q.a*x+q.c*y+q.e)*b.width/v.canvas.width,y:(q.b*x+q.d*y+q.f)*b.height/v.canvas.height};
   };
   const f=cp.fillRect,clear=cp.clearRect,begin=cp.beginPath,move=cp.moveTo,line=cp.lineTo,stroke=cp.stroke,arc=cp.arc;
   const wipe=()=>window.__deadKnotPaint={segments:[],circles:[],labels:[]};
   cp.fillRect=function(x,y,w,h){if(watched(this.canvas)&&x===0&&y===0&&w>=this.canvas.clientWidth-1&&h>=this.canvas.clientHeight-1)wipe();return f.apply(this,arguments);};
   cp.clearRect=function(...a){if(watched(this.canvas))wipe();return clear.apply(this,a);};
   cp.beginPath=function(...a){if(watched(this.canvas))this._deadPath=[];return begin.apply(this,a);};
   cp.moveTo=function(x,y){if(watched(this.canvas)&&this._deadPath)this._deadPath.push(pt(this,x,y));return move.apply(this,arguments);};
   cp.lineTo=function(x,y){if(watched(this.canvas)&&this._deadPath)this._deadPath.push(pt(this,x,y));return line.apply(this,arguments);};
   cp.stroke=function(...a){
    const s=window.__deadKnotPaint;if(s&&watched(this.canvas)&&this._deadPath?.length===2&&s.segments.length<1800)
     s.segments.push({points:this._deadPath,ink:this.strokeStyle,width:this.lineWidth,dash:this.getLineDash()});
    return stroke.apply(this,a);
   };
   cp.arc=function(x,y,r,...a){
    const s=window.__deadKnotPaint;if(s&&watched(this.canvas)&&s.circles.length<220)s.circles.push({p:pt(this,x,y),r,ink:this.fillStyle});
    return arc.call(this,x,y,r,...a);
   };
   cp.fillText=function(t,x,y,...a){
    const s=window.__deadKnotPaint;
    if(s&&watched(this.canvas)&&s.labels.length<360){
     const p=pt(this,x,y),k=this.measureText(t);
     s.labels.push({t:String(t),p,ink:this.fillStyle,font:this.font,
      box:{left:p.x-k.actualBoundingBoxLeft,right:p.x+k.actualBoundingBoxRight,top:p.y-k.actualBoundingBoxAscent,bottom:p.y+k.actualBoundingBoxDescent}});
    }
    return text.call(this,t,x,y,...a);
   };
   window.__deadKnotInput=[];
   for(const k of ['pointerdown','pointerup','pointermove','keydown','click','change','input'])document.addEventListener(k,e=>{
    if(k==='pointermove'&&!e.buttons)return;
    const s=e.target.closest?.('[data-testid],button,input,summary,select');
    if(s&&window.__deadKnotInput.length<230)window.__deadKnotInput.push({k,id:s.getAttribute('data-testid')??s.getAttribute('aria-label')??s.innerText,
       trust:e.isTrusted,key:e.key,at:[e.clientX,e.clientY],val:s.value});
   },true);
 });
 try{await fn(p,r,ctx);assert.deepEqual(r.errors,[]);assert.deepEqual(r.outside,[]);r.result='RAW_RECORDED_REQUIRES_SOURCE_VISUAL';}
 catch(e){r.result='PARTIAL_OR_HOLD';r.error=String(e.stack??e);report.failure.push({name,error:r.error});r.firstFail=await shot(p,name+'-first-fail.png').catch(()=>null);}
 finally{r.input=await p.evaluate(()=>window.__deadKnotInput).catch(()=>[]);save();await ctx.close();}
}
async function stockPage(p){
 await p.goto(origin+'/PhysForge/?model='+model,{waitUntil:'domcontentloaded'});
 await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
 const w=tid(p,'preset-select');await w.focus();await p.keyboard.press('Home');
 if(await w.inputValue()!==stock)await p.keyboard.press('ArrowDown');
 assert.equal(await w.inputValue(),stock);
 await waitFor(p,{theta:37,t:0,defined:1});await settle(p);oracle(await state(p),37);
}
async function inspect(p,k='simulation-canvas'){
 return canvas(p,k).evaluate(el=>{
  const read=a=>{const r=a?.getBoundingClientRect();return r?.width&&r?.height?{left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height}:null;};
  const get=n=>document.querySelector('[data-testid="'+n+'"]');
  const boxes=Object.fromEntries(['fullscreen-formula','fullscreen-controls','fullscreen-title','story-hud','right-control-panel','floating-scope-dock'].map(n=>[n,read(get(n))]));
  return {s:JSON.parse(el.dataset.equilibriumRendered??'null'),v:JSON.parse(el.dataset.equilibriumViewport??'null'),view:el.dataset.equilibriumView,
    r:read(el),screen:[innerWidth,innerHeight,devicePixelRatio],boxes,paint:window.__deadKnotPaint,
    formulas:[...(get('fullscreen-formula')??get('formula-card'))?.querySelectorAll('annotation[encoding="application/x-tex"]')??[]].map(x=>x.textContent)};
 });
}
function warp(q){
 const {v}=q,m=.24*Math.min(v.width,v.height)*v.scale;
 const xy=(x,y)=>({x:.45*v.width+v.offsetX+x*m,y:.5*v.height+v.offsetY-y*m});
 return {m,p:xy(0,0),xy};
}
const colors=['#38bdf8','#f472b6','#fbbf24'];
const widths=q=>Math.max(1,Math.min(3,q.v.width/1280,q.v.height/720));
function trueGeometry(q,alpha,options={}){
 const o=oracle(q.s,alpha),{m,p,xy}=warp(q),mark=widths(q);
 const shafts=q.paint.segments.filter(a=>colors.includes(a.ink)&&a.dash.length===0&&Math.abs(a.width-2.6*mark)<1e-5);
 const ropes=q.paint.segments.filter(a=>a.ink==='#cbd5e1'&&a.dash.length===0&&Math.abs(a.width-1.8*mark)<1e-5);
 const arms=ropes.filter(a=>D(a.points[0],p)<1e-5);
 assert.equal(arms.length,2,'two drawn rope strokes, not a claimed third rope');
 nearPt(arms[0].points[1],xy(1.48*o.l.x,1.48*o.l.y));nearPt(arms[1].points[1],xy(1.48*o.r.x,1.48*o.r.y));
 assert.ok(q.paint.circles.some(a=>D(a.p,p)<1e-5&&a.r>2),'real knot marker centered on all structural/force endpoints');
 const anchored=shafts.filter(a=>D(a.points[0],p)<1e-5),seq=shafts.filter(a=>D(a.points[0],p)>=1e-5);
 assert.equal(anchored.length,o.defined?3:1);
 assert.equal(seq.length,o.defined&&!options.noTriangle?3:0);
 if(o.defined){
  const scale=1.12/Math.max(mg,o.T1,o.T2), end=v=>({x:m*scale*v.x,y:-m*scale*v.y});
  for(let i=0;i<3;i++){
   const seg=anchored.find(a=>a.ink===colors[i]);
   nearPt(seg.points[0],p);nearPt(seg.points[1],plus(p,end(o.forces[i])));
  }
  if(seq.length){
   assert.deepEqual(seq.map(a=>a.ink),[colors[2],colors[0],colors[1]]);
   for(let i=0;i<3;i++){
    nearPt(seq[i].points[1],seq[(i+1)%3].points[0]);
    nearPt(seq[i].points[1],plus(seq[i].points[0],end(o.forces[(i+2)%3])));
   }
  }
 }else{
   assert.equal(anchored[0].ink,colors[2]);nearPt(anchored[0].points[1],xy(0,-1.12));
 }
 return {state:q.s,view:q.view,origin:p,arms,anchored,triangle:seq,oracle:o,viewport:q.v,screen:q.screen,rect:q.r,
   boxes:q.boxes,forceLabels:q.paint.labels.filter(a=>/^T|^mg|角|三角|无|奇异|辅助/.test(a.t)),formula:q.formulas};
}
function compactOverlap(a){
 const q=a,keys=['fullscreen-formula','fullscreen-title','story-hud','fullscreen-controls'];
 const result=[];
 for(const s of [...q.arms,...q.anchored,...q.triangle]){
  const endpoints=s.points.map(p=>({x:p.x+q.rect.left,y:p.y+q.rect.top}));
  for(const key of keys){
   const r=q.boxes[key];if(!r)continue;
   const x=endsIntersect(endpoints,r);
   if(x)result.push({type:'shape',key,ink:s.ink,endpoints});
  }
 }
 for(const s of q.forceLabels){
  for(const key of keys){
   const a=q.boxes[key];if(!a)continue;
   const v={left:s.box.left+q.rect.left,right:s.box.right+q.rect.left,top:s.box.top+q.rect.top,bottom:s.box.bottom+q.rect.top};
   const overlap=Math.max(0,Math.min(a.right,v.right)-Math.max(a.left,v.left))*Math.max(0,Math.min(a.bottom,v.bottom)-Math.max(a.top,v.top));
   if(overlap>0)result.push({type:'ink-box',key,label:s.t,overlap,v});
  }
 }
 return result;
}
function endsIntersect([p,q],bounds){
 let l=0,h=1;
 for(const [c,z,a,b] of [[p.x,q.x-p.x,bounds.left,bounds.right],[p.y,q.y-p.y,bounds.top,bounds.bottom]]){
  if(Math.abs(z)<1e-10){if(c<a||c>b)return false;continue;}
  const d=(a-c)/z,e=(b-c)/z;l=Math.max(l,Math.min(d,e));h=Math.min(h,Math.max(d,e));
  if(l>h)return false;
 }
 return true;
}
async function openExport(p){
 if(await tid(p,'btn-export-studio').isVisible())await tid(p,'btn-export-studio').click();
 else{await tid(p,'btn-tools-menu').click();await tid(p,'btn-export-studio-menu').click();}
}
async function download(p,id,n){
 const [d]=await Promise.all([p.waitForEvent('download'),tid(p,id).click()]);await d.saveAs(f(n));
 return ref(fs.readFileSync(f(n)),n);
}
async function originals(p,r){
 await openExport(p);await tid(p,'tab-export-media').click();
 r.scene=await download(p,'btn-export-preset-json','actual-dead-knot-scene.json');
 const o=JSON.parse(fs.readFileSync(f(r.scene.file),'utf8'));assert.equal(o.modelId,model);
 for(const k in params)assert.equal(o.params[k],params[k]);r.sceneDoc=o;save();
 await tid(p,'tab-export-svg').click();await tid(p,'svg-preview-box').locator('svg').first().waitFor({state:'visible'});
 r.svg=await download(p,'btn-download-svg','01-real-stock-dead-knot-worksheet.svg');
 await tid(p,'btn-close-export-studio').click();await settle(p);save();
}
async function grip(p,from,to,n){
 const a=await inspect(p),{xy}=warp(a);const A=polar(from),B=polar(to);
 const h=xy(A.x*1.48,A.y*1.48),u=xy(B.x*1.48,B.y*1.48);
 const x=q=>q.x+a.r.left,y=q=>q.y+a.r.top;
 await p.mouse.move(x(h),y(h));await settle(p);
 const hot=await inspect(p);
 assert.ok(hot.paint.circles.some(o=>D(o.p,h)<1.3&&o.ink==='#f472b6'&&o.r>=7),'actual right rope angle grip');
 await p.mouse.down();
 await p.mouse.move(x(u),y(u),{steps:n??12});
 await p.mouse.up();await settle(p);
 return {sourceCss:[x(h),y(h)],targetCss:[x(u),y(u)],controllerRequested:to,latest:await state(p)};
}
async function snap(p,r,name,alpha,opts={}){
 const g=trueGeometry(await inspect(p),alpha,opts);
 const a={key:name,proof:g,png:await shot(p,name+'.png')};r.frames??=[];r.frames.push(a);save();return a;
}
async function backing(p,n){
 const a=await canvas(p).evaluate(e=>({raw:e.toDataURL('image/png').split(',')[1],s:JSON.parse(e.dataset.equilibriumRendered),v:e.dataset.equilibriumViewport,view:e.dataset.equilibriumView}));
 const b=Buffer.from(a.raw,'base64');fs.writeFileSync(f(n),b);return {s:a.s,v:a.v,view:a.view,...ref(b,n)};
}
async function layers(p,r){
 const inspector=tid(p,'right-control-panel'),d=inspector.locator('details').filter({hasText:'结构与受力'});
 if(!await d.evaluate(e=>e.open))await d.locator('summary').click();
 await p.mouse.move(3,4);await settle(p);
 const cb=k=>tid(p,'equilibrium-layer-'+k);
 const old=await backing(p,'04-real-layer-reference-backing.png');
 r.layers=[];
 const take=async(k,val,n)=>{
  const a=cb(k);assert.equal(await a.isChecked(),!val);
  await a.click();assert.equal(await a.isChecked(),val);await p.mouse.move(3,4);await settle(p);
  const s=await backing(p,n);
  assert.deepEqual(s.s,old.s);assert.equal(s.v,old.v);return s;
 };
 for(const k of ['ropes','triangle','aux-circle','angle-curve']){
  const initial=await cb(k).isChecked();
  const offOrOn=await take(k,!initial,'05-real-'+k+'-variant-backing.png');
  assert.notEqual(offOrOn.sha,old.sha);
  const restored=await take(k,initial,'06-real-'+k+'-restore-backing.png');
  assert.equal(restored.sha,old.sha);
  r.layers.push({k,initial,reference:old,variant:offOrOn,restored});save();
 }
}
async function work(p,r){
 await stockPage(p);
 await originals(p,r);
 r.initial=await snap(p,r,'02-real-workbench-knot-minimum',37);
 r.sampleClock=await state(p);
 r.drag=await grip(p,37,17,11);await waitFor(p,{theta:17,t:0,defined:1});
 await snap(p,r,'03-real-trusted-grip-17deg',37);
 r.lowerClamp=await grip(p,17,-42,16);await waitFor(p,{theta:-30,t:0,defined:1});oracle(await state(p),37);
 r.lowShot=await snap(p,r,'07-real-grip-lower-domain-clamp',37);
 const alpha=tid(p,'param-slider-baseAngleDeg'),beta=tid(p,'param-slider-sweepAngleDeg');
 assert.equal(await alpha.inputValue(),'37');await alpha.focus();await p.keyboard.press('End');
 for(let i=0;i<10;i++)await p.keyboard.press('ArrowLeft');
 assert.equal(await alpha.inputValue(),'65');await waitFor(p,{theta:-30,defined:0});
 r.noSolution=await snap(p,r,'08-real-custom-infeasible-65-minus30',65);
 assert.ok(await tid(p,'equilibrium-no-solution').isVisible());
 await beta.focus();
 for(let i=0;i<5;i++)await p.keyboard.press('ArrowRight');
 await waitFor(p,{theta:-25,defined:0});assert.ok(await tid(p,'equilibrium-no-solution').isVisible());
 r.singular=await snap(p,r,'09-real-custom-singular-65-minus25',65);
 await p.keyboard.press('ArrowRight');
 await waitFor(p,{theta:-24,defined:1});r.nearPoint=await snap(p,r,'10-real-custom-finite-65-minus24',65);
 const selector=tid(p,'preset-select');await selector.focus();await p.keyboard.press('Home');
 if(await selector.inputValue()!==stock)await p.keyboard.press('ArrowDown');
 await waitFor(p,{theta:37,t:0,defined:1});assert.equal(await selector.inputValue(),stock);
 const top=tid(p,'topbar-transport');
 await top.getByTestId('btn-step').click();await waitFor(p,{t:1/60,defined:1});
 r.step=await state(p);same(r.step.angleDeg,autoBeta(1/60));oracle(r.step,37);
 await top.getByTestId('btn-reset').click();await waitFor(p,{theta:37,t:0,defined:1});
 r.reset=await state(p);assert.deepEqual(r.reset,r.sampleClock);
 await layers(p,r);
}
async function story(p,r){
 await stockPage(p);
 if(!(await tid(p,'btn-fullscreen-speech').isVisible()))await tid(p,'btn-tools-menu').click();
 await tid(p,'btn-fullscreen-speech').click();await tid(p,'btn-toggle-story').click();
 const hud=tid(p,'story-hud');
 const launch=hud.getByRole('button',{name:/第 1 镜.*死结旋转拉起/});await launch.click();
 r.aria=await launch.getAttribute('aria-label');
 await waitFor(p,{theta:37,t:0,defined:1});await settle(p);
 assert.equal((await tid(p,'story-progress').innerText()).trim(),'1/6');
 const before=await snap(p,r,'11-real-1024-generated-story1',37);
 r.overlap=compactOverlap(before.proof);save();
 await tid(p,'btn-toggle-story').click();await hud.waitFor({state:'detached'});
 await tid(p,'btn-exit-fullscreen-speech').click();await settle(p);
 r.returned={preset:await tid(p,'preset-select').inputValue(),state:await state(p)};
 assert.deepEqual(r.returned.state,before.proof.state);
 r.namedRestore=r.returned.preset===stock;
}
async function nativeSvg(p,r){
 const file='01-real-stock-dead-knot-worksheet.svg';assert.ok(fs.existsSync(f(file)));
 await p.goto(pathToFileURL(f(file)).href,{waitUntil:'load'});await settle(p);
 r.rendered=await p.evaluate(()=>({view:document.querySelector('svg').getAttribute('viewBox'),texts:[...document.querySelectorAll('svg text')].map(e=>{
  const b=e.getBBox();return {text:e.textContent,rect:[b.x,b.y,b.width,b.height]};
 }),arrows:[...document.querySelectorAll('svg [marker-end]')].map(x=>[x.getAttribute('x1'),x.getAttribute('y1'),x.getAttribute('x2'),x.getAttribute('y2')])}));
 r.image=await shot(p,'12-real-stock-dead-knot-worksheet-native.png');
 assert.ok(r.rendered.texts.some(a=>a.text.includes('mg')));
 assert.ok(r.rendered.texts.some(a=>/T1|T₁/.test(a.text))&&r.rendered.texts.some(a=>/T2|T₂/.test(a.text)));
}
async function file(p,r){
 const src=f('actual-dead-knot-scene.json'),dest=f('m02-dead-knot-real-file.html');
 assert.ok(fs.existsSync(src));
 execFileSync('node',['apps/singlefile-exporter/export.mjs','--preset-file',src,'--out',dest],{encoding:'utf8',stdio:'pipe',timeout:120000});
 r.html={...ref(fs.readFileSync(dest),path.basename(dest)),inputSha:sha(fs.readFileSync(src))};save();
 await p.goto(pathToFileURL(dest).href,{waitUntil:'load'});await waitFor(p,{theta:37,t:0,defined:1},'sf-canvas');await settle(p);
 r.init=await state(p,'sf-canvas');oracle(r.init,37);r.original=await shot(p,'13-real-file-origin-static-minimum.png');
 await p.getByRole('button',{name:'单步',exact:true}).click();await waitFor(p,{t:1/60,defined:1},'sf-canvas');
 r.step=await state(p,'sf-canvas');same(r.step.angleDeg,autoBeta(1/60));oracle(r.step,37);
 await p.getByRole('button',{name:'复位',exact:true}).click();await waitFor(p,{theta:37,t:0,defined:1},'sf-canvas');assert.deepEqual(await state(p,'sf-canvas'),r.init);
 const b=p.getByRole('checkbox',{name:/力—角度函数/});assert.ok(!(await b.isChecked()));
 await b.click();await settle(p);assert.equal(await canvas(p,'sf-canvas').getAttribute('data-equilibrium-view'),'angle-curve');
 r.analysis=await shot(p,'14-real-file-origin-force-angle.png');
 await b.click();await settle(p);assert.equal(await canvas(p,'sf-canvas').getAttribute('data-equilibrium-view'),'triangle');
 r.restored=await state(p,'sf-canvas');assert.deepEqual(r.restored,r.init);
}
try{
 assert.equal(git('diff','--name-only',base,'HEAD','--','apps','packages',md),'','initial native witness only; model product unchanged');
 const list=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(x=>{
  const n=path.join(d,x.name);return x.isDirectory()?list(n):[[path.relative(dist,n),sha(fs.readFileSync(n))]];
 });
 const roots=list(dist);report.dist={files:roots.length,digest:sha(JSON.stringify(roots)),index:sha(fs.readFileSync(path.join(dist,'index.html')))};
 report.stage=git('rev-parse','HEAD:apps/web/src/components/SimulationStage.tsx');report.plugin=git('rev-parse','HEAD:'+md+'plugin.ts');
 const srv=await startDistServer();server=srv.server;origin=srv.origin;
 browser=await launchBrowser();report.browser=browser.version();
 await phase('1280-workbench-real-grip-domain-and-layers',{width:1280,height:720},work);
 await phase('1024-real-generated-stock-story1',{width:1024,height:576},story);
 await phase('900-native-stock-worksheet',{width:900,height:540},nativeSvg,true);
 await phase('1280x800-real-file-origin-dead-knot',{width:1280,height:800},file,true);
}catch(e){report.failure.push({name:'setup',error:String(e.stack??e)});}
finally{report.status=report.failure.length?'PARTIAL_ACTUAL_OR_RED':'ACTUAL_WITNESSES_AWAIT_VISUAL';save();await browser?.close();if(server)await new Promise(r=>server.close(r));
 console.log(JSON.stringify(report.phases.map(a=>[a.name,a.result,a.error])));if(report.failure.length)process.exitCode=1;}
