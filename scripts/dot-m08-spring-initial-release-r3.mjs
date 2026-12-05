import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const base='56bc1559b7797e4cc588d99f1ca08f4082ab3e3e', distCommit='62e3930f242aa8016bca9348830578e671ce29c5';
const staged='af47cc12458d86383c397c986ef9e1fe864e84df';
const model='mech-spring-separation',stock='spring-initial-release';
const dir=path.resolve('artifacts/v4-m08-initial-release-r3'),dist=path.resolve('apps/web/dist');
const f=n=>path.join(dir,n),raw=path.resolve('native-initial-release-r1/actual-initial-release-user-scene.json'),html=f('actual-initial-release-standalone.html');
const git=(...q)=>execFileSync('git',q,{encoding:'utf8'}).trim();
const sha=x=>createHash('sha256').update(x).digest('hex');
const near=(x,y,e,name)=>assert.ok(Number.isFinite(x)&&Math.abs(x-y)<e,name+': '+x+' vs '+y);
const close=(a,b,e=1e-9)=>typeof a==='number'&&Number.isFinite(a)&&Math.abs(a-b)<e;
const spec={mass1:1,mass2:2,springK:30,inclineDeg:30,initialComp:.4,externalForce:30};
const phi=Math.PI/6, w=Math.sqrt(30);
const report={source:git('rev-parse','HEAD'),base,staged,distCommit,scope:'only the exact initial-release local formula and print captions; offline t0 format only, no Story, live or device replay',
 run:process.env.GITHUB_RUN_ID,oldNative:[47463632187,15907997566],retainedCDP:[47347270427,15847168820],retainedControls:[47347270427,15847794265],
 oracle:{parameters:spec,actualContactForce:0,hypotheticalRequiredForce:-2,atStart:{a1:7.1,a2:10.1},minRelativeAcceleration:3,initialEnergy:-3.48,noTerminal:true},phases:[],holds:[]};
let browser,server,origin;
fs.mkdirSync(dir,{recursive:true});
const save=()=>fs.writeFileSync(f('report.json'),JSON.stringify(report,null,2)+'\n');
const tid=(p,k)=>p.getByTestId(k);
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const cap=async(p,file)=>{const b=await p.screenshot({path:f(file),type:'png'});return {file,sha256:sha(b),bytes:b.length};};

function expected(t){
 const s1=-.4+(7.1/30)*(1-Math.cos(w*t)),s2=-.4+5.05*t*t;
 const v1=(7.1/w)*Math.sin(w*t),v2=10.1*t;
 return {s1,s2,v1,v2,a1:-30*s1-4.9,a2:10.1,gap:s2-s1,relativeVelocity:v2-v1,externalWork:151.5*t*t};
}
function oracle(s){
 assert.ok(s&&s.inclineDeg===30&&s.initialComp===.4&&s.externalForce===30,JSON.stringify(s));
 const o=expected(s.t);
 for(const k of Object.keys(o))near(s[k],o[k],k==='externalWork'?1e-8:1e-9,'independent '+k);
 near(s.energy-s.externalWork,-3.48,1e-8,'true energy less actual external work');
 assert.equal(s.normalForceN,0);assert.equal(s.separationTime,0);assert.equal(s.separationS,-.4);assert.equal(s.separationV,0);
 assert.equal(s.separated,1);assert.equal(s.terminal,0);
 if(s.t>0){assert.ok(s.gap>0&&s.relativeVelocity>0&&s.v2>0);assert.ok(s.a2-s.a1>=3-1e-10);}
 else{assert.equal(s.gap,0);assert.equal(s.relativeVelocity,0);}
 return o;
}

const read=(p,name='simulation-canvas')=>tid(p,name).evaluate(e=>JSON.parse(e.dataset.springRendered??'null'));
const wait=(p,q,name='simulation-canvas')=>p.waitForFunction(({q,name})=>{
 const a=document.querySelector('[data-testid="'+name+'"]');
 const s=JSON.parse(a?.dataset.springRendered??'null');
 return s&&s.inclineDeg===30&&s.initialComp===.4&&s.externalForce===30&&(q.t===undefined||Math.abs(s.t-q.t)<1e-9)
   &&(q.min===undefined||s.t>=q.min)&&(q.terminal===undefined||s.terminal===q.terminal);
},{q,name});
async function info(p,name='simulation-canvas'){
 const a=await tid(p,name).evaluate(c=>{
  const rect=e=>{const b=e?.getBoundingClientRect();return b&&b.width&&b.height?{left:b.left,top:b.top,right:b.right,bottom:b.bottom,width:b.width,height:b.height}:null;};
  const target=k=>document.querySelector('[data-testid="'+k+'"]');
  const all=['fullscreen-title','fullscreen-formula','fullscreen-controls','story-hud','right-control-panel','floating-scope-dock','sf-parameter-panel'];
  const formulas=target('fullscreen-formula')??target('formula-card')??document.querySelector('[data-testid=sf-spring-readouts]');
  return {s:JSON.parse(c.dataset.springRendered??'null'),view:JSON.parse(c.dataset.springViewport??'null'),ink:window.__springInk??null,
    autofit:c.dataset.springAutoFit??null,rect:rect(c),outer:[innerWidth,innerHeight,devicePixelRatio],
    boxes:Object.fromEntries(all.map(k=>[k,rect(target(k))])),
    formulaRows:[...(formulas?.querySelectorAll('.pf-katex-row')??[])].map(x=>({rect:rect(x),client:x.clientWidth,scroll:x.scrollWidth,
      text:[...x.querySelectorAll('annotation')].map(y=>y.textContent)})),
    formulaSummary:formulas?.innerText?.slice(0,2200)??''};
 });
 if(a.view&&a.rect){
  const v=a.view,b=a.rect,ppm=.24*Math.min(v.width,v.height)*v.scale,x0=b.left+.45*v.width+v.offsetX,y0=b.top+.5*v.height+v.offsetY;
  const point=(s,h)=>[x0+ppm*(s*Math.cos(phi)-h*Math.sin(phi)), y0-ppm*(s*Math.sin(phi)+h*Math.cos(phi))];
  a.projected=[a.s.s1,a.s.s2+.34].map(s=>{
   const poly=[point(s-.17,0),point(s+.17,0),point(s+.17,.24),point(s-.17,.24)];
   const x=poly.map(q=>q[0]),y=poly.map(q=>q[1]);
   const box={left:Math.min(...x),right:Math.max(...x),top:Math.min(...y),bottom:Math.max(...y)};
   const overlap=(b)=>b?Math.max(0,Math.min(box.right,b.right)-Math.max(box.left,b.left))*Math.max(0,Math.min(box.bottom,b.bottom)-Math.max(box.top,b.top)):0;
   return {poly,box,overlapFormulaBBox:overlap(a.boxes['fullscreen-formula']),overlapHudBBox:overlap(a.boxes['story-hud']),
     canvasContainedX:box.left>=a.rect.left&&box.right<=a.rect.right};
  });
 }
 return a;
}
async function phase(name,viewport,fn,offline=false){
 const row={name,viewport,errors:[],outside:[]};report.phases.push(row);
 const ctx=await browser.newContext({viewport,deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',acceptDownloads:true,offline});
 const p=await ctx.newPage();p.setDefaultTimeout(12000);
 p.on('pageerror',e=>row.errors.push(e.message));p.on('request',r=>{const u=r.url();if(/^https?:/.test(u)&&(offline||!u.startsWith(origin+'/')))row.outside.push(u);});
 await p.addInitScript(()=>{
   window.__m08Input=[];
   for(const kind of ['keydown','click','pointerdown','pointerup','change'])document.addEventListener(kind,e=>{
     const n=e.target.closest('[data-testid]')?.dataset.testid??e.target.closest('button')?.textContent?.trim();
     if(n&&window.__m08Input.length<260)window.__m08Input.push([kind,n,e.isTrusted,e.key??null]);
   },true);
   const T=CanvasRenderingContext2D.prototype,n={begin:T.beginPath,pt:T.moveTo,line:T.lineTo,fill:T.fill,clear:T.clearRect,bg:T.fillRect,text:T.fillText};
   const tagged=c=>['simulation-canvas','sf-canvas'].includes(c?.dataset?.testid);
   const screen=(s,x,y)=>{const t=s.getTransform(),r=s.canvas.getBoundingClientRect();return {x:(t.a*x+t.c*y+t.e)*r.width/s.canvas.width,y:(t.b*x+t.d*y+t.f)*r.height/s.canvas.height};};
   T.fillRect=function(x,y,w,h){if(tagged(this.canvas)&&x===0&&y===0&&w>=this.canvas.clientWidth-1&&h>=this.canvas.clientHeight-1)window.__springInk={bodies:[],labels:[]};return n.bg.apply(this,arguments);};
   T.clearRect=function(){if(tagged(this.canvas))window.__springInk={bodies:[],labels:[]};return n.clear.apply(this,arguments);};
   T.beginPath=function(){if(tagged(this.canvas))this.__m08Path=[];return n.begin.apply(this,arguments);};
   T.moveTo=function(x,y){if(tagged(this.canvas)&&this.__m08Path)this.__m08Path.push(screen(this,x,y));return n.pt.apply(this,arguments);};
   T.lineTo=function(x,y){if(tagged(this.canvas)&&this.__m08Path)this.__m08Path.push(screen(this,x,y));return n.line.apply(this,arguments);};
   T.fill=function(){
      const ink=window.__springInk, id=(typeof this.fillStyle==='string'?{'#bfdbfe':1,'#fbcfe8':2}[this.fillStyle]:undefined)??{'#38bdf8':1,'#f472b6':2}[this.strokeStyle];
      if(ink&&tagged(this.canvas)&&id&&this.__m08Path?.length===4&&ink.bodies.length<8){
        const pts=this.__m08Path;ink.bodies.push({id,pts,x:Math.min(...pts.map(p=>p.x)),r:Math.max(...pts.map(p=>p.x)),
          y:Math.min(...pts.map(p=>p.y)),b:Math.max(...pts.map(p=>p.y))});
      }
      return n.fill.apply(this,arguments);
   };
   T.fillText=function(t,x,y){
      const ink=window.__springInk;
      if(ink&&tagged(this.canvas)&&ink.labels.length<150){
        const p=screen(this,x,y),b=this.measureText(t);
        ink.labels.push({t:String(t),font:this.font,x:p.x-b.actualBoundingBoxLeft,r:p.x+b.actualBoundingBoxRight,
          y:p.y-b.actualBoundingBoxAscent,b:p.y+b.actualBoundingBoxDescent});
      }
      return n.text.apply(this,arguments);
   };
 });
 try{
  await fn(p,row,ctx);
  assert.deepEqual(row.errors,[]);assert.deepEqual(row.outside,[]);
  row.status='WITNESS_RECORDED';
 }catch(e){
  row.status='HOLD';row.error=String(e.stack??e);report.holds.push(name);
  row.failure=await cap(p,name+'-first-stop.png').catch(()=>null);
 }finally{
  row.input=await p.evaluate(()=>window.__m08Input).catch(()=>[]);
  save();await ctx.close();
 }
}
async function select(p){
 await p.goto(origin+'/PhysForge/?model='+model,{waitUntil:'domcontentloaded'});
 await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
 await tid(p,'preset-select').selectOption(stock);await wait(p,{t:0});await settle(p);oracle(await read(p));
}
async function exportClick(p,key,file){
 const [d]=await Promise.all([p.waitForEvent('download'),tid(p,key).click()]);
 await d.saveAs(file);
 const b=fs.readFileSync(file);return {file:path.basename(file),name:d.suggestedFilename(),sha256:sha(b),bytes:b.length};
}
async function drawer(p){
 if(await tid(p,'btn-export-studio').isVisible())await tid(p,'btn-export-studio').click();
 else{await tid(p,'btn-tools-menu').click();await tid(p,'btn-export-studio-menu').click();}
}
async function realSVG(p,ctx,file){
 await tid(p,'tab-export-svg').click();
 await tid(p,'svg-preview-box').locator('svg').first().waitFor({state:'visible'});
 const svgPath=f(file+'.svg'), download=await exportClick(p,'btn-download-svg',svgPath);
 const txt=fs.readFileSync(svgPath,'utf8');assert.match(txt,/<svg[^>]*viewBox="0 0 \d+ \d+"/);assert.ok(!/\b(?:NaN|Infinity)\b/.test(txt));
 const pg=await ctx.newPage();
 try{
  const [,w,h]=txt.match(/<svg[^>]*viewBox="0 0 (\d+) (\d+)"/);
  await pg.setViewportSize({width:Number(w),height:Number(h)});
  await pg.goto(pathToFileURL(svgPath).href,{waitUntil:'load'});await settle(pg);
  const original=await cap(pg,file+'-native.png');
  const ink=await pg.evaluate(()=>{
   const el=document.querySelector('svg'),a=(n,k)=>+n.getAttribute(k);
   const texts=[...el.querySelectorAll('text')].map(x=>{const b=x.getBBox();return {label:x.textContent,x:b.x,y:b.y,w:b.width,h:b.height,anchor:[a(x,'x'),a(x,'y')],font:a(x,'font-size')};});
   const polygons=[...el.querySelectorAll('polygon')].map(x=>x.getAttribute('points').trim().split(/\s+/).map(s=>s.split(',').map(Number)));
   const line=x=>({p:['x1','y1','x2','y2'].map(k=>a(x,k)),dash:x.getAttribute('stroke-dasharray'),head:x.hasAttribute('marker-end')});
   const actualLines=[...el.querySelectorAll('line')];
   const lines=actualLines.filter(x=>!x.closest('defs')).map(line);
   const paperRules=actualLines.filter(x=>x.closest('defs > pattern')).map(line);
   if(actualLines.length!==lines.length+paperRules.length)throw Error('unexpected non-world SVG line');
   const polylines=[...el.querySelectorAll('polyline')].map(x=>x.getAttribute('points').trim().split(/\s+/).map(s=>s.split(',').map(Number)));
   const deg=polygons.map(([a,b])=>Math.atan2(b[1]-a[1],b[0]-a[0])*180/Math.PI);
   return {size:[innerWidth,innerHeight,devicePixelRatio],texts,polygons,lines,paperRules,polylines,deg};
  });
  assert.equal(ink.deg.length,2);for(const deg of ink.deg)near(deg,-30,.03,'actual rotated printed box');
  return {download,original,ink};
 }finally{await pg.close();}
}


function polygonIntersection(poly,b){
 if(!b)return 0;
 const half=[['left',0,1],['right',0,-1],['top',1,1],['bottom',1,-1]];
 for(const [edge,k,sign] of half){
  const bound=b[edge],line=[];if(!poly.length)return 0;
  for(let i=0;i<poly.length;i++){
   const p=poly[i],q=poly[(i+1)%poly.length],inside=x=>(x[k]-bound)*sign>=0;
   if(inside(p))line.push(p);
   if(inside(p)!==inside(q)){const t=(bound-p[k])/(q[k]-p[k]);line.push([p[0]+t*(q[0]-p[0]),p[1]+t*(q[1]-p[1])]);}
  }
  poly=line;
 }
 return Math.abs(poly.reduce((s,u,i)=>{const v=poly[(i+1)%poly.length];return s+u[0]*v[1]-u[1]*v[0];},0))/2;
}
const bounds=a=>a.projected?.map(q=>({...q,visibleArea:polygonIntersection(q.poly,a.rect),formulaCut:polygonIntersection(q.poly,a.boxes['fullscreen-formula']),
 hudCut:polygonIntersection(q.poly,a.boxes['story-hud']),titleCut:polygonIntersection(q.poly,a.boxes['fullscreen-title']),
 bodyArea:polygonIntersection(q.poly,{left:-1e6,right:1e6,top:-1e6,bottom:1e6})}));
async function current(p,fullscreen=false){
 const z=await info(p);
 z.bodyVisibility=bounds(z);
 z.nativeContactRows=await p.evaluate(fullscreen=>{
  const host=fullscreen?document.querySelector('[data-testid=fullscreen-formula]'):document.querySelector('[data-formula-id="contact"]');
  return [...(host?.querySelectorAll('.pf-katex-row')??[])].map(n=>{
   const b=n.getBoundingClientRect();return {width:n.clientWidth,scroll:n.scrollWidth,rect:[b.x,b.y,b.width,b.height],annotations:[...n.querySelectorAll('annotation')].map(x=>x.textContent)};
  }).filter(x=>x.annotations.some(y=>y.includes('F_N=')||y.includes('F_{N,\\mathrm{req}}')));
 },fullscreen);
 return z;
}
function formulaAssessment(z,initial){
 const annotation=z.nativeContactRows.flatMap(x=>x.annotations).join(' ');
 return {found:z.nativeContactRows.length>0,overflows:z.nativeContactRows.filter(x=>x.scroll>x.width).map(x=>[x.width,x.scroll]),
  distinguishesRequiredFromActual:z.nativeContactRows.length>0&&/F_N=0\.000/.test(annotation)&&(!initial||/F_\{N,\\mathrm\{req\}\}\(0\)=-2\.000/.test(annotation)),
  a1Exact:annotation.includes('a_1='+z.s.a1.toFixed(3)),a2Exact:annotation.includes('a_2='+z.s.a2.toFixed(3))};
}
async function toggleValues(p){
 const key=tid(p,'btn-toggle-formula-values');
 if(await key.getAttribute('aria-pressed')!=='true')await key.click();
 await settle(p);
}
async function stockShot(p,r,k,file,initial,fullscreen=false){
 const d=await current(p,fullscreen);oracle(d.s);
 const assessment=formulaAssessment(d,initial);
 r[k]={...d,assessment,original:await cap(p,file)};save();
 return r[k];
}

const oldDir=path.resolve('native-initial-release-r1');
const oldReport=JSON.parse(fs.readFileSync(path.join(oldDir,'report.json'),'utf8'));
function compareRealWorldInk(x,o){
 const pairs=[],a=o.ink,b=x.ink;
 for(const k of ['lines','polylines','polygons'])assert.equal(a[k].length,b[k].length,k+' exact primitive count');
 assert.deepEqual(a.paperRules,b.paperRules);
 for(const [i,l] of a.lines.entries()){
  const r=b.lines[i];assert.equal(l.head,r.head);assert.equal(l.dash,r.dash);
  for(const j of [0,2])pairs.push([l.p.slice(j,j+2),r.p.slice(j,j+2)]);
 }
 for(const k of ['polylines','polygons'])for(let i=0;i<a[k].length;i++){
  assert.equal(a[k][i].length,b[k][i].length);
  for(let j=0;j<a[k][i].length;j++)pairs.push([a[k][i][j],b[k][i][j]]);
 }
 const svg=n=>fs.readFileSync(n,'utf8');
 const sa=svg(path.join(oldDir,o.download.file)),sb=svg(f(x.download.file));
 const markers=s=>s.match(/<marker\b[\s\S]*?<\/marker>/g)??[];
 assert.ok(markers(sa).length>0);assert.deepEqual(markers(sa),markers(sb));
 const arc=s=>s.match(/<path d="M ([-\d.]+) ([-\d.]+) A ([-\d.]+) ([-\d.]+) 0 ([01]) ([01]) ([-\d.]+) ([-\d.]+)"/)?.slice(1).map(Number);
 const aa=arc(sa),ab=arc(sb);assert.ok(aa&&ab,'real angle arc registered');
 pairs.push([aa.slice(0,2),ab.slice(0,2)],[aa.slice(6,8),ab.slice(6,8)]);
 assert.deepEqual(aa.slice(4,6),ab.slice(4,6));
 const mean=(i,j)=>pairs.reduce((r,k)=>r+k[i][j],0)/pairs.length;
 const x0=mean(0,0),y0=mean(0,1),xn=mean(1,0),yn=mean(1,1);let cov=0,variance=0;
 for(const [a,b] of pairs){const x=a[0]-x0,y=a[1]-y0;variance+=x*x+y*y;cov+=x*(b[0]-xn)+y*(b[1]-yn);}
 const scale=cov/variance,dx=xn-scale*x0,dy=yn-scale*y0;
 const worst=Math.max(...pairs.map(([a,b])=>Math.hypot(scale*a[0]+dx-b[0],scale*a[1]+dy-b[1])));
 assert.ok(worst<.003&&scale>0,JSON.stringify({worst,scale,dx,dy}));
 for(const j of [2,3])near(aa[j]*scale,ab[j],.003,'real rotated angle arc radius');
 return {scale,dx,dy,worst,pairedCoordinates:pairs.length,byteExactMarkerMarkup:markers(sa).length};
}
function printLane(x){
 const i=x.ink;
 const stroked=Math.max(...i.lines.flatMap(x=>[x.p[0],x.p[2]]),...i.polylines.flat().map(p=>p[0]),...i.polygons.flat().map(p=>p[0]));
 const arr=i.texts.filter(x=>x.font>=16);assert.equal(arr.length,8);
 const rows=arr.map((q,k)=>({label:q.label,leftFromStrokes:q.x-stroked,rightFromPage:i.size[0]-q.x-q.w,
  y:q.y,bottom:q.y+q.h,gapPrevious:k?q.y-(arr[k-1].y+arr[k-1].h):null}));
 assert.ok(rows.every(q=>q.leftFromStrokes>20&&q.rightFromPage>16&&q.y>=12&&q.bottom<=524&&(q.gapPrevious===null||q.gapPrevious>=12)),JSON.stringify(rows));
 assert.ok(arr[3].label.includes('实际块间力 Fₙ=0.000 N')&&arr[4].label.includes('所需 Fₙ,req=-2.000 N（不可行）'));
 assert.ok(i.texts.some(x=>x.label==='分离 0.000 s')&&i.texts.some(x=>x.label==='s=0（弹簧原长）'));
 assert.ok(!i.texts.some(x=>x.label==='F₁₂'||x.label==='F₂₁'));
 return {stroked,rows};
}
const proveFormula=(z,initial)=>{
 const a=z.assessment;
 assert.deepEqual(a,{found:true,overflows:[],distinguishesRequiredFromActual:true,a1Exact:true,a2Exact:true});
 const k=z.nativeContactRows.flatMap(x=>x.annotations).join(' ');
 assert.equal(k.split('\\\\').length,initial?5:4);
 if(initial)assert.ok(k.includes('若仍接触：')&&k.includes('=-2.000'));
 else assert.ok(!k.includes('req'));
 return k;
};
async function studio(p,r,ctx){
 await select(p);await toggleValues(p);const old=oldReport.phases[0];
 const init=await stockShot(p,r,'initial','31-actual-initial-local-formula.png',true);proveFormula(init,true);
 await drawer(p);
 r.print0=await realSVG(p,ctx,'32-actual-clean-stock-initial-worksheet');
 r.print0.affine=compareRealWorldInk(r.print0,old.print0);r.print0.lane=printLane(r.print0);save();
 await tid(p,'btn-close-export-studio').click();assert.deepEqual(await read(p),init.s);
 const tr=tid(p,'topbar-transport'),step=tr.getByTestId('btn-step');
 await step.press('Enter');await wait(p,{t:1/60});await settle(p);
 const first=await stockShot(p,r,'first','33-actual-first-step-preserves-tiny-gap.png',false);
 assert.ok(proveFormula(first,false).includes('4.17\\times 10^{-4}'));
 for(let i=2;i<=17;i++){await step.press('Enter');await wait(p,{t:i/60});}
 await settle(p);const free=await stockShot(p,r,'free','34-actual-held-free-local-formula.png',false);proveFormula(free,false);
 await drawer(p);r.printFree=await realSVG(p,ctx,'35-actual-clean-stock-free-worksheet');
 r.printFree.affine=compareRealWorldInk(r.printFree,old.printFree);r.printFree.lane=printLane(r.printFree);save();
 await tid(p,'btn-close-export-studio').click();assert.deepEqual(await read(p),free.s);
 await tr.getByTestId('btn-reset').click();await wait(p,{t:0});await settle(p);
 await p.setViewportSize({width:3840,height:2160});await settle(p);
 if(!await tid(p,'btn-fullscreen-speech').isVisible())await tid(p,'btn-tools-menu').click();
 await tid(p,'btn-fullscreen-speech').click();await settle(p);
 const uhd=await stockShot(p,r,'initialUHD','36-true-UHD-stock-counterfactual-formula.png',true,true);proveFormula(uhd,true);
 assert.deepEqual(uhd.s,init.s);
}
async function fileMath(p,r){
 assert.equal(sha(fs.readFileSync(raw)),'0b781ef1f9bd162f34cbe20445c24b02256e4dd9a692136f35be55ba239ed1d2');
 execFileSync('node',['apps/singlefile-exporter/export.mjs','--preset-file',raw,'--out',html],{encoding:'utf8',stdio:'pipe',timeout:120000});
 const b=fs.readFileSync(html);r.file={name:path.basename(html),bytes:b.length,sha256:sha(b)};save();
 await p.goto(pathToFileURL(html).href,{waitUntil:'load'});assert.equal(new URL(p.url()).protocol,'file:');await wait(p,{t:0},'sf-canvas');await settle(p);
 const q=p.locator('[data-formula-id="contact"]');await q.scrollIntoViewIfNeeded();await settle(p);
 const state=await read(p,'sf-canvas');oracle(state);assert.equal(state.t,0);
 r.rows=await q.evaluate(x=>[...x.querySelectorAll('.pf-katex-row')].map(n=>({width:n.clientWidth,scroll:n.scrollWidth,ann:[...n.querySelectorAll('annotation')].map(a=>a.textContent)})));
 r.original=await cap(p,'37-actual-file-origin-counterfactual-formula.png');save();
 const a=r.rows.find(q=>q.ann.some(t=>t.includes('F_N=0.000')));
 assert.ok(a&&a.width>=a.scroll&&a.ann.some(t=>t.includes('若仍接触：')&&t.includes('=-2.000')&&t.includes('\\mathrm{m/s^2}')));
}
try{
 const paths=['apps','packages','simulations'],m='simulations/mech-spring-separation/';
 assert.equal(git('rev-parse','HEAD:apps/web/src/components/SimulationStage.tsx'),staged);
 assert.equal(git('diff','--name-only',base,'HEAD','--','apps','packages'),'');
 assert.deepEqual(git('diff','--name-only',base,'HEAD','--',...paths).split('\n'),[m+'horizontalStockPrintFormula.test.ts',m+'inclineStockPrint.test.ts',m+'plugin.ts',m+'springInitialReleaseStockLayout.test.ts']);
 report.blobs=Object.fromEntries(['apps/web/src/components/SimulationStage.tsx','apps/singlefile-exporter/src/SingleFileApp.tsx',m+'engine.ts',m+'plugin.ts',m+'presets.ts',m+'diagram.ts'].map(k=>[k,git('rev-parse','HEAD:'+k)]));
 const walk=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(x=>{const n=path.join(d,x.name);return x.isDirectory()?walk(n):[path.relative(dist,n)];});
 const rows=walk(dist).sort().map(n=>[n,sha(fs.readFileSync(path.join(dist,n)))]);
 report.dist={files:rows.length,manifest:sha(JSON.stringify(rows)),index:sha(fs.readFileSync(path.join(dist,'index.html')))};
 const host=await startDistServer();server=host.server;origin=host.origin;browser=await launchBrowser();report.browser=browser.version();save();
 await phase('affected-formula-and-real-worksheets-only',{width:1280,height:720},studio);
 await phase('affected-file-origin-formula-only',{width:1280,height:800},fileMath,true);
}catch(e){report.failure=String(e.stack??e);report.holds.push('initialization');}
finally{
 report.status=report.holds.length?'SCOPED_RED_OR_PARTIAL':'WITNESSES_READY_FOR_NATIVE_REVIEW_NOT_STRICT';
 save();await browser?.close();if(server)await new Promise(r=>server.close(r));
 console.log(JSON.stringify(report.phases.map(q=>[q.name,q.status,q.error??null])));
 if(report.holds.length)process.exitCode=1;
}
