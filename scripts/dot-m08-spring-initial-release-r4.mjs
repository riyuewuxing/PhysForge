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
const dir=path.resolve('artifacts/v4-m08-initial-release-r4'),dist=path.resolve('apps/web/dist');
const f=n=>path.join(dir,n),raw=path.resolve('native-initial-release-r1/actual-initial-release-user-scene.json'),html=f('actual-initial-release-standalone.html');
const git=(...q)=>execFileSync('git',q,{encoding:'utf8'}).trim();
const sha=x=>createHash('sha256').update(x).digest('hex');
const near=(x,y,e,name)=>assert.ok(Number.isFinite(x)&&Math.abs(x-y)<e,name+': '+x+' vs '+y);
const close=(a,b,e=1e-9)=>typeof a==='number'&&Number.isFinite(a)&&Math.abs(a-b)<e;
const spec={mass1:1,mass2:2,springK:30,inclineDeg:30,initialComp:.4,externalForce:30};
const phi=Math.PI/6, w=Math.sqrt(30);
const report={source:git('rev-parse','HEAD'),base,staged,distCommit,scope:'only the retained natural-length caption-vs-actual-gravity-ink comparison; no formula/Story/live/file replay',
 run:process.env.GITHUB_RUN_ID,oldNative:[47464162590,15908417580],retainedCDP:[47347270427,15847168820],retainedControls:[47347270427,15847794265],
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


const prior=path.resolve('native-initial-release-r3'),before=JSON.parse(fs.readFileSync(path.join(prior,'report.json'),'utf8'));
const r3='4a3715fa85401db0322214cf21524e03f3593751';
const caption=s=>s.match(/<text\b[^>]* y="([^"]+)"[^>]*>s=0（弹簧原长）<\/text>/)?.[1];
function stripY(s){
 const re=/(<text\b[^>]*? y=")[^"]+("[^>]*>s=0（弹簧原长）<\/text>)/g;
 assert.equal([...s.matchAll(re)].length,1,'exact retained caption is singular');
 return s.replace(re,'$1CAPTION-Y$2');
}
function clearance(output){
 const q=output.ink.texts.find(v=>v.label==='s=0（弹簧原长）');
 assert.ok(q);
 const vertical=output.ink.lines.filter(v=>v.head&&Math.abs(v.p[0]-v.p[2])<1e-6&&v.p[3]>v.p[1]).sort((a,b)=>b.p[2]-a.p[2]);
 assert.equal(vertical.length,2);
 const p=vertical[0].p,tip=p[3],extra=(10-8.5)/10*6.5*1.8;
 return {caption:q,upperBlockGravity:p,axisMarkerPxExtra:extra,nativeStrokeTopGap:q.y-tip,
  conservativeVisibleTipGap:q.y-tip-extra,bboxIntersectsGravity:p[0]>q.x&&p[0]<q.x+q.w&&p[1]<q.y+q.h&&p[3]>q.y};
}
async function proof(p,r,ctx){
 await select(p);const init=await read(p);oracle(init);
 await drawer(p);r.start=await realSVG(p,ctx,'41-actual-stock-natural-length-label-below-gravity');save();
 const sep=before.phases[0];
 const sa=fs.readFileSync(path.join(prior,sep.print0.download.file),'utf8'),sb=fs.readFileSync(f(r.start.download.file),'utf8');
 const yy=caption(sb);assert.ok(yy&&Number(yy)>Number(caption(sa)));
 assert.notEqual(sa,sb);assert.equal(stripY(sa),stripY(sb),'the entire actual SVG is byte-exact except this caption y');
 r.start.unchangedExceptOneCaptionY=true;r.start.before=clearance(sep.print0);r.start.after=clearance(r.start);
 assert.equal(r.start.before.bboxIntersectsGravity,true);
 assert.equal(r.start.after.bboxIntersectsGravity,false);
 assert.ok(r.start.after.conservativeVisibleTipGap>4,JSON.stringify(r.start.after));save();
 await tid(p,'btn-close-export-studio').click();assert.deepEqual(await read(p),init);
 const step=tid(p,'topbar-transport').getByTestId('btn-step');
 for(let i=1;i<=17;i++){await step.press('Enter');await wait(p,{t:i/60});}
 await settle(p);const actual=await read(p);oracle(actual);
 await drawer(p);r.free=await realSVG(p,ctx,'42-actual-free-worksheet-byte-exact-negative');
 const priorFree=fs.readFileSync(path.join(prior,sep.printFree.download.file),'utf8'),now=fs.readFileSync(f(r.free.download.file),'utf8');
 assert.equal(now,priorFree,'already-clear native free worksheet is byte-exact');
 r.free.exactSVG=true;r.free.gap=actual.gap;save();
}
try{
 const m='simulations/mech-spring-separation/';
 assert.equal(git('rev-parse','HEAD:apps/web/src/components/SimulationStage.tsx'),staged);
 assert.equal(git('diff','--name-only',r3,'HEAD','--','apps','packages'),'');
 assert.deepEqual(git('diff','--name-only',r3,'HEAD','--','simulations').split('\n').filter(n=>!n.includes('/evidence/')),[m+'plugin.ts',m+'springInitialReleaseStockLayout.test.ts']);
 report.blobs=Object.fromEntries(['apps/web/src/components/SimulationStage.tsx',m+'engine.ts',m+'plugin.ts',m+'presets.ts',m+'diagram.ts'].map(k=>[k,git('rev-parse','HEAD:'+k)]));
 const rows=(function walk(d){return fs.readdirSync(d,{withFileTypes:true}).flatMap(x=>{const n=path.join(d,x.name);return x.isDirectory()?walk(n):[path.relative(dist,n)];})})(dist).sort().map(n=>[n,sha(fs.readFileSync(path.join(dist,n)))]);
 report.dist={files:rows.length,manifest:sha(JSON.stringify(rows)),index:sha(fs.readFileSync(path.join(dist,'index.html')))};
 const host=await startDistServer();server=host.server;origin=host.origin;browser=await launchBrowser();report.browser=browser.version();save();
 await phase('only-actual-retained-datum-caption-versus-gravity',{width:1280,height:720},proof);
}catch(e){report.failure=String(e.stack??e);report.holds.push('initialization');}
finally{
 report.status=report.holds.length?'SCOPED_RED_OR_PARTIAL':'WITNESSES_READY_FOR_NATIVE_REVIEW_NOT_STRICT';
 save();await browser?.close();if(server)await new Promise(r=>server.close(r));
 console.log(JSON.stringify(report.phases.map(q=>[q.name,q.status,q.error??null])));
 if(report.holds.length)process.exitCode=1;
}
