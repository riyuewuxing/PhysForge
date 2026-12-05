import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const base='d72d7d4369921b1ed0c73b94ba66b052bcc10eda', staged='b7844a105b1b3892cc96b36bd7543ab8a45b2228';
const model='mech-spring-separation',stock='spring-recontact';
const dir=path.resolve('artifacts/v4-m08-recontact-local-layout'),dist=path.resolve('apps/web/dist');
const id=k=>'[data-testid="'+k+'"]';
const f=name=>path.join(dir,name), raw=path.resolve('native-recontact-r1/m08-recontact-user-download.json'), html=f('m08-recontact-real-user-file.html');
const git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim();
const sha=b=>createHash('sha256').update(b).digest('hex');
const near=(a,b,tol,msg)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<tol,msg+': '+a+' vs '+b);
fs.mkdirSync(dir,{recursive:true});
const report={scope:'only local stock recontact formula and worksheet changes; no Story, live sampling, grip, file transport or motion replay',
  source:git('rev-parse','HEAD'),base,stage:staged,run:process.env.GITHUB_RUN_ID,reusedNative:[47347270427,15849415363],phases:[],holds:[]};
let browser,server,origin;
const save=()=>fs.writeFileSync(f('report.json'),JSON.stringify(report,null,2)+'\n');
const tid=(p,k)=>p.getByTestId(k);
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const cap=async(p,file)=>{
 const b=await p.screenshot({path:f(file),type:'png'});return {file,sha256:sha(b),bytes:b.length};
};
const spec={mass1:1,mass2:2,springK:30,inclineDeg:30,initialComp:1.2,externalForce:0};
const phi=Math.PI/6,G=9.8*Math.sin(phi),Keq=-(3*G)/30,w0=Math.sqrt(10),w1=Math.sqrt(30);
const a0=-1.2-Keq,sep=Math.acos(-Keq/a0)/w0,V=-a0*w0*Math.sin(w0*sep),Keq1=-G/30;
const free=u=>{
 const a=w1*u, s1=Keq1*(1-Math.cos(a))+V*Math.sin(a)/w1, s2=V*u-.5*G*u*u;
 return {s1,s2,v1:Keq1*w1*Math.sin(a)+V*Math.cos(a),v2:V-G*u,gap:s2-s1};
};
let lo=.001,hi=lo;
while(free(hi).gap>0&&hi<3){lo=hi;hi+=.001}
assert.ok(hi<3);
for(let i=0;i<70;i++){const m=(lo+hi)/2;if(free(m).gap>0)lo=m;else hi=m;}
const terminal=sep+hi;
report.oracle={parameters:spec,sep,V,terminal,freeTerminal:free(hi),relativeTerminal:free(hi).v2-free(hi).v1,initialE:3.96};
function oracle(s){
 assert.ok(s&&s.inclineDeg===30&&s.initialComp===1.2&&s.externalForce===0);
 let out,N;
 if(s.separated===0){
  const x=Keq+a0*Math.cos(w0*s.t),v=-a0*w0*Math.sin(w0*s.t);
  out={s1:x,s2:x,v1:v,v2:v,gap:0};N=-60*x/3;
  assert.ok(s.t<=sep+1e-9);
 }else{
  out=free(s.t-sep);N=0;
  near(s.separationTime,sep,1e-10,'true release time for k=30');
  near(s.separationS,0,1e-10,'natural length');
  near(s.separationV,V,1e-9,'same release velocities');
  near(s.a2,-G,1e-8,'free m2 signed acceleration');
  near(s.a1,-30*out.s1-G,1e-8,'spring block signed acceleration');
  if(s.terminal){
   near(s.t,terminal,3e-10,'true first recontact event');
   assert.ok(s.v1>0&&s.v2<0&&s.relativeVelocity<-3.65);
   near(s.gap,0,1e-9,'no penetration or rebound');
  }else assert.ok(s.gap>0);
 }
 for(const k of ['s1','s2','v1','v2','gap'])near(s[k],out[k],3e-8,'solver vs independent '+k);
 near(s.normalForceN,N,1e-8,'force positivity then free zero');
 near(s.relativeVelocity,out.v2-out.v1,1e-8,'true signed closing rate');
 near(s.a1,s.separated?-30*out.s1-G:-10*out.s1-G,1e-8,'a1 uphill positive');
 near(s.a2,s.separated?-G:-10*out.s2-G,1e-8,'a2 uphill positive');
 near(s.energy,3.96,1e-8,'actual mechanical energy');
 near(s.externalWork,0,1e-10,'no along-slope external work');
 return out;
}
const read=(p,name='simulation-canvas')=>tid(p,name).evaluate(e=>JSON.parse(e.dataset.springRendered??'null'));
const wait=(p,q,name='simulation-canvas')=>p.waitForFunction(({q,name})=>{
 const a=document.querySelector('[data-testid="'+name+'"]');
 const s=JSON.parse(a?.dataset.springRendered??'null');
 return s&&s.inclineDeg===30&&(q.t===undefined||Math.abs(s.t-q.t)<1e-9)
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
   const lines=[...el.querySelectorAll('line')].map(x=>({p:['x1','y1','x2','y2'].map(k=>a(x,k)),dash:x.getAttribute('stroke-dasharray'),head:x.hasAttribute('marker-end')}));
   const polylines=[...el.querySelectorAll('polyline')].map(x=>x.getAttribute('points').trim().split(/\s+/).map(s=>s.split(',').map(Number)));
   const deg=polygons.map(([a,b])=>Math.atan2(b[1]-a[1],b[0]-a[0])*180/Math.PI);
   return {size:[innerWidth,innerHeight,devicePixelRatio],texts,polygons,lines,polylines,deg};
  });
  assert.equal(ink.deg.length,2);for(const deg of ink.deg)near(deg,-30,.03,'actual tilted printed box');
  return {download,original,ink};
 }finally{await pg.close();}
}

function selectedClearances(ink){
 const segments=ink.lines.map(l=>[[l.p[0],l.p[1]],[l.p[2],l.p[3]]]);
 for(const q of ink.polylines)for(let i=1;i<q.length;i++)segments.push([q[i-1],q[i]]);
 for(const q of ink.polygons)for(let i=0;i<q.length;i++)segments.push([q[i],q[(i+1)%q.length]]);
 const names=new Set(['m₁','m₂','F弹','F₁₂','F₂₁']);
 const texts=ink.texts.filter(q=>names.has(q.label));
 const pointDist=(x,y,r)=>Math.hypot(Math.max(0,r.x-x,x-(r.x+r.w)),Math.max(0,r.y-y,y-(r.y+r.h)));
 return texts.map(q=>({label:q.label,
   geometryMin:segments.reduce((g,[a,b])=>{
     const t=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])*4));
     for(let i=0;i<=t;i++)g=Math.min(g,pointDist(a[0]+(b[0]-a[0])*i/t,a[1]+(b[1]-a[1])*i/t,q));
     return g;
   },Infinity),
   textMin:Math.min(...ink.texts.filter(o=>o!==q).map(o=>Math.hypot(Math.max(0,o.x-(q.x+q.w),q.x-(o.x+o.w)),Math.max(0,o.y-(q.y+q.h),q.y-(o.y+o.h)))))
 }));
}
function legendClearances(ink){
 const x=[...ink.lines.flatMap(a=>[a.p[0],a.p[2]]),...ink.polylines.flat().map(a=>a[0]),...ink.polygons.flat().map(a=>a[0])];
 const right=Math.max(...x);
 const legend=ink.texts.filter(x=>x.font>=16);
 return {right,rows:legend.map((a,i)=>({label:a.label,leftFromInk:a.x-right,rightFromBorder:ink.size[0]-a.x-a.w,y:a.y,bottom:a.y+a.h,prev:i?a.y-(legend[i-1].y+legend[i-1].h):null}))};
}
async function showNumerics(p){
 const b=tid(p,'btn-toggle-formula-values');
 if(await b.getAttribute('aria-pressed')!=='true')await b.click();
}
async function formula(p,r,key,artifact,canvas='simulation-canvas',fullscreen=false){
 const view=await info(p,canvas);oracle(view.s);
 const row=await p.evaluate((fullscreen)=>{
  const root=fullscreen?document.querySelector('[data-testid=fullscreen-formula]'):document.querySelector('[data-formula-id="contact"]');
  const cells=[...(root?.querySelectorAll('.pf-katex-row')??[])];
  const picked=cells.find(c=>[...c.querySelectorAll('annotation')].some(a=>a.textContent.includes('F_N=')&&a.textContent.includes('d=')));
  const a=picked?.querySelector('annotation'),b=picked?.getBoundingClientRect();
  return picked&&a&&b?{ann:a.textContent,client:picked.clientWidth,scroll:picked.scrollWidth,rect:{x:b.x,y:b.y,w:b.width,h:b.height}}:null;
 },fullscreen);
 assert.ok(row,'actual substituted KaTeX cell');
 r[key]={view,row,original:await cap(p,artifact)};save();
 assert.ok(row.ann.includes('F_N='+view.s.normalForceN.toFixed(3))&&row.ann.includes('a_1='+view.s.a1.toFixed(3))&&row.ann.includes('a_2='+view.s.a2.toFixed(3))&&row.ann.includes('\\mathrm{m/s^2}'),JSON.stringify(row));
 assert.equal(row.ann.split('\\\\').length,4);
 assert.ok(row.client>0&&row.scroll<=row.client,JSON.stringify(row));
 return view.s;
}
async function studioAfter(p,r,ctx){
 await select(p);await showNumerics(p);await settle(p);
 await formula(p,r,'coupled','31-after-1280-stock-coupled-formula.png');
 await drawer(p);r.worksheetInitial=await realSVG(p,ctx,'32-after-real-contact-worksheet');
 r.worksheetInitial.clear=selectedClearances(r.worksheetInitial.ink);save();
 await tid(p,'btn-close-export-studio').click();
 const transport=tid(p,'topbar-transport'),step=transport.getByTestId('btn-step'),play=transport.getByTestId('btn-play-pause');
 for(let i=1;i<=45;i++){await step.press('Enter');await wait(p,{t:i/60});}
 await settle(p);await formula(p,r,'justFree','33-after-1280-stock-just-free-formula.png');
 assert.ok(r.justFree.row.ann.includes('d=1.54\\times 10^{-5}'));
 await play.click();await wait(p,{terminal:1});await settle(p);
 const end=await formula(p,r,'terminal','34-after-1280-stock-terminal-formula.png');
 assert.equal(end.terminal,1);
 const e=end.gap;
 const measuredGap=e>0&&e<.0005?e.toExponential(2).replace(/e([+-]?\d+)$/,'\\times 10^{$1}'):e.toFixed(3);
 assert.ok(r.terminal.row.ann.includes('再接触前冻结')&&r.terminal.row.ann.includes('d='+measuredGap));
 await drawer(p);r.worksheetTerminal=await realSVG(p,ctx,'35-after-real-recontact-terminal-worksheet');
 r.worksheetTerminal.lane=legendClearances(r.worksheetTerminal.ink);save();
 await tid(p,'btn-close-export-studio').click();assert.deepEqual(await read(p),end);
 await p.setViewportSize({width:3840,height:2160});await settle(p);
 if(!(await tid(p,'btn-fullscreen-speech').isVisible()))await tid(p,'btn-tools-menu').click();
 await tid(p,'btn-fullscreen-speech').click();await settle(p);
 assert.deepEqual(await formula(p,r,'terminalUHD','36-after-UHD-stock-terminal-formula.png','simulation-canvas',true),end);
 const clear=r.worksheetInitial.clear, lane=r.worksheetTerminal.lane;
 assert.equal(clear.length,5);assert.ok(clear.every(q=>q.geometryMin>3&&q.textMin>2),JSON.stringify(clear));
 assert.equal(lane.rows.length,8);
 assert.ok(lane.rows.every(a=>a.leftFromInk>=13&&a.rightFromBorder>=15&&a.y>=16&&a.bottom<=524&&(a.prev===null||a.prev>=8)),JSON.stringify(lane));
 assert.ok(lane.rows.some(a=>a.label.includes('v₁=+1.003，v₂=-2.652')));
}
async function fileFormulaOnly(p,r){
 assert.equal(sha(fs.readFileSync(raw)),'ab7518d62aeacb5de2b66384240a365c21129d5891cbb83df60fc933586843f0');
 const begin=Date.now();
 execFileSync('node',['apps/singlefile-exporter/export.mjs','--preset-file',raw,'--out',html],{encoding:'utf8',stdio:'pipe',timeout:120000});
 const b=fs.readFileSync(html);r.file={name:path.basename(html),sha256:sha(b),bytes:b.length,buildMs:Date.now()-begin,inputSha256:sha(fs.readFileSync(raw))};save();
 await p.goto(pathToFileURL(html).href,{waitUntil:'load'});await wait(p,{t:0},'sf-canvas');await settle(p);
 await p.locator('[data-formula-id="contact"]').scrollIntoViewIfNeeded();await settle(p);
 await formula(p,r,'initial','37-after-true-file-origin-folded-formula.png','sf-canvas');
 assert.equal((await read(p,'sf-canvas')).t,0,'static file formatting witness only');
}

try{
 assert.equal(git('rev-parse','HEAD:apps/web/src/components/SimulationStage.tsx'),staged);
 const exact=['simulations/mech-spring-separation/engine.ts','simulations/mech-spring-separation/plugin.ts','simulations/mech-spring-separation/presets.ts','simulations/mech-spring-separation/diagram.ts','apps/singlefile-exporter/src/SingleFileApp.tsx'];
 report.blobs=Object.fromEntries(exact.map(x=>[x,git('rev-parse','HEAD:'+x)]));
 assert.equal(git('diff','--name-only',base,'HEAD','--','apps','packages'),'');
 const allowed=['horizontalStockPrintFormula.test.ts','inclineStockPrint.test.ts','plugin.ts','springRecontactStockLayout.test.ts'].map(n=>'simulations/mech-spring-separation/'+n).sort();
 assert.deepEqual(git('diff','--name-only',base,'HEAD','--','simulations/mech-spring-separation').split('\n').sort(),allowed);
 const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(x=>{
  const n=path.join(d,x.name);return x.isDirectory()?walk(n):[[path.relative(dist,n),sha(fs.readFileSync(n))]];
 });
 const rows=walk(dist);report.dist={files:rows.length,sha256:sha(JSON.stringify(rows)),indexSha256:sha(fs.readFileSync(path.join(dist,'index.html')))};
 const host=await startDistServer();server=host.server;origin=host.origin;
 browser=await launchBrowser();report.browser=browser.version();save();
 await phase('local-formula-and-actual-worksheets',{width:1280,height:720},studioAfter);
 await phase('affected-file-formatting-only',{width:1280,height:800},fileFormulaOnly,true);
}catch(e){report.failure=String(e.stack??e);report.holds.push('initialization');}
finally{
 report.status=report.holds.length?'SCOPED_RED_OR_PARTIAL':'WITNESSES_READY_NOT_VISUALLY_SIGNED';
 save();await browser?.close();if(server)await new Promise(r=>server.close(r));
 console.log(JSON.stringify(report.phases.map(q=>({name:q.name,status:q.status,error:q.error}))));
 if(report.holds.length)process.exitCode=1;
}
