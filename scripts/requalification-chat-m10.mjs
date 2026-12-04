import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {startDistServer,launchBrowser,selectPreset} from './visual-audit.mjs';
const Tkepler=2*Math.PI/.56**1.5,Th=Math.PI*1.7**1.5,Tc=2*Math.PI*2.4**1.5;
const specs={
 'kepler-ellipse-second-law':{until:Tkepler+.25,ellipse:true},
 'hohmann-geo-transfer':{until:Th+Tc+.2,hohmann:true},
 'solar-escape-velocity':{until:12,escape:true},
 'binary-lagrange-roche':{until:6.5,binary:true}
};
const id=process.argv[2],spec=specs[id];assert.ok(spec,'M10 assigned presets only');
const out='artifacts/chat-m10/'+id,dist='apps/web/dist';fs.mkdirSync(out,{recursive:true});
const hash=b=>createHash('sha256').update(b).digest('hex');
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),build=JSON.parse(fs.readFileSync(dist+'/t02-build-provenance.json','utf8'));
assert.equal(build.source,source);
const walk=p=>fs.readdirSync(p,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{const f=path.join(p,e.name);return e.isDirectory()?walk(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),hash(fs.readFileSync(f))]];});
assert.equal(build.distSha256,hash(JSON.stringify(walk(dist))));assert.equal(build.indexSha256,hash(fs.readFileSync(dist+'/index.html')));
const report={id,spec,source,build,photos:{},frames:[],matrix:[],errors:[],outside:[],status:'NOT_SIGNED'};
const near=(a,b,t,m)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=t,m+' '+JSON.stringify({a,b,t}));
const install=()=>{
 const proto=CanvasRenderingContext2D.prototype,frames=new WeakMap(),arcs=new WeakMap();
 for(const op of ['fillRect','clearRect','beginPath','arc','fill','fillText']){
  const original=proto[op];proto[op]=function(...args){
   const c=this.canvas;if(c.dataset.testid==='simulation-canvas'){
    const m=this.getTransform(),b=c.getBoundingClientRect(),sx=b.width/c.width,sy=b.height/c.height;
    const pt=(x,y)=>({x:(m.a*x+m.c*y+m.e)*sx,y:(m.b*x+m.d*y+m.f)*sy});
    if((op==='fillRect'||op==='clearRect')&&args[0]===0&&args[1]===0&&Math.abs(args[2]*m.a-c.width)<2&&Math.abs(args[3]*m.d-c.height)<2)frames.set(c,{satellites:[],texts:[]});
    const f=frames.get(c);
    if(op==='beginPath')arcs.delete(this);
    if(op==='arc'){const [x,y,r]=args;arcs.set(this,{...pt(x,y),r:r*Math.hypot(m.a,m.b)*sx})}
    if(f&&op==='fill'&&arcs.has(this)&&['#4ade80','#15803d'].includes(String(this.fillStyle).toLowerCase()))f.satellites.push({...arcs.get(this)});
    if(f&&op==='fillText'){const [t,x,y]=args,mt=this.measureText(t),p=pt(x-mt.actualBoundingBoxLeft,y-mt.actualBoundingBoxAscent),q=pt(x+mt.actualBoundingBoxRight,y+mt.actualBoundingBoxDescent);f.texts.push({t:String(t),l:Math.min(p.x,q.x),r:Math.max(p.x,q.x),u:Math.min(p.y,q.y),b:Math.max(p.y,q.y)});}
   }
   return original.apply(this,args);
  };
 }
 window.pfM10Peek=()=>{
  const c=document.querySelector('[data-testid=simulation-canvas]');if(!c?.dataset.m10Rendered||!c.dataset.m10Viewport||!frames.has(c))return null;
  const state=JSON.parse(c.dataset.m10Rendered),v=JSON.parse(c.dataset.m10Viewport),b=c.getBoundingClientRect(),ppm=.24*Math.min(v.width,v.height)*v.scale;
  const rot=state.corotating?-state.tNorm:0,x=state.position.x*Math.cos(rot)-state.position.y*Math.sin(rot),y=state.position.x*Math.sin(rot)+state.position.y*Math.cos(rot);
  const expected={x:(.45*v.width+v.offsetX+x*ppm)*b.width/v.width,y:(.5*v.height+v.offsetY-y*ppm)*b.height/v.height};
  const paint=frames.get(c),satellite=paint.satellites.find(q=>Math.hypot(q.x-expected.x,q.y-expected.y)<2);
  const overlays=Array.from(document.querySelectorAll('[data-testid=fullscreen-title],[data-testid=fullscreen-formula],[data-testid=fullscreen-controls],[data-testid=right-control-panel],[data-testid=floating-scope-dock]')).filter(n=>n.getClientRects().length).map(n=>{const q=n.getBoundingClientRect();return{id:n.dataset.testid,l:q.left-b.left,r:q.right-b.left,u:q.top-b.top,b:q.bottom-b.top}});
  return {state,view:v,paint,satellite,expected,css:[b.width,b.height],overlays,wallMs:performance.now(),theme:document.documentElement.dataset.theme};
 };
};
const {server,origin}=await startDistServer();let browser,context,page;
const overlap=(a,b)=>Math.min(a.r,b.r)-Math.max(a.l,b.l)>2&&Math.min(a.b,b.b)-Math.max(a.u,b.u)>2;
try{
 browser=await launchBrowser();report.browser=browser.version();
 const open=async record=>{
  context=await browser.newContext({viewport:{width:1280,height:720},locale:'zh-CN',serviceWorkers:'block',...(record?{recordVideo:{dir:out+'/video',size:{width:1280,height:720}}}:{})});
  await context.addInitScript(install);page=await context.newPage();
  page.on('pageerror',e=>report.errors.push(e.message));page.on('request',req=>{if(/^https?:/.test(req.url())&&!req.url().startsWith(origin+'/'))report.outside.push(req.url())});
  await page.goto(origin+'/PhysForge/?model=astro-orbital-mechanics');await page.waitForFunction(()=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId==='astro-orbital-mechanics');
  await selectPreset(page,id,true);await page.waitForFunction(()=>window.pfM10Peek()?.state.tNorm===0);
 };
 const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame)});
 const peek=()=>page.evaluate(()=>window.pfM10Peek()),visible=id=>page.locator('[data-testid="'+id+'"]:visible');
 const enter=async()=>{await page.getByTestId('btn-fullscreen-speech').click();await settle()};
 const exit=async()=>{await page.getByTestId('btn-exit-fullscreen-speech').click();await settle()};
 const playTo=async t=>{await visible('btn-play-pause').click();await page.waitForFunction(t=>window.pfM10Peek()?.state.tNorm>=t,t,{timeout:70000});await visible('btn-play-pause').click();await settle()};
 const snap=async tag=>{
  const p=await peek();assert.ok(p?.satellite,tag+' missing actual painted satellite');near(p.satellite.x,p.expected.x,2,'actual x');near(p.satellite.y,p.expected.y,2,'actual y');
  const f=tag+'.png';report.photos[f]=hash(await page.screenshot({path:out+'/'+f}));
  const s=p.satellite,ball={t:'satellite',l:s.x-s.r,r:s.x+s.r,u:s.y-s.r,b:s.y+s.r};
  const labels=p.paint.texts.filter(q=>/^(M[₁₂]?$|L[1-5]$|v$|Δv[12]$|虚线：|共转系 ·|局部视野)/u.test(q.t));
  const issues=[];for(const q of [ball,...labels]){if(q.l<0||q.u<0||q.r>p.css[0]||q.b>p.css[1])issues.push([q.t,'clip']);for(const o of p.overlays)if(overlap(q,o))issues.push([q.t,o.id])}
  for(let i=0;i<labels.length;i++)for(let j=i+1;j<labels.length;j++)if(overlap(labels[i],labels[j]))issues.push([labels[i].t,labels[j].t]);
  assert.equal(issues.length,0,tag+' actual rendered label/satellite obstruction '+JSON.stringify(issues));
  return {...p,labels,issues,file:f};
 };
 const theme=async target=>{if(await page.locator('html').getAttribute('data-theme')===target)return;const menu=page.getByTestId('btn-tools-menu');if(!await page.getByTestId('tools-menu').isVisible())await menu.click();await page.getByTestId('btn-theme').click();await page.waitForFunction(t=>document.documentElement.dataset.theme===t,target);if(await page.getByTestId('tools-menu').isVisible())await menu.click();await settle()};
 await open(true);await settle();
 report.initial=await snap('compact-initial-workbench');await enter();report.start=await snap('compact-initial-fullscreen');
 await page.evaluate(()=>{window.pfM10Frames=[];const tick=()=>{const q=window.pfM10Peek(),f=window.pfM10Frames;if(q&&(!f.length||f.at(-1).state.tNorm!==q.state.tNorm))f.push({state:q.state,view:q.view,satellite:q.satellite??null,expected:q.expected,css:q.css,wallMs:q.wallMs,overlays:q.overlays});window.pfM10RAF=requestAnimationFrame(tick)};tick()});
 if(spec.hohmann){await playTo(Th-.20);report.beforeBurn=await snap('before-second-burn');await playTo(Th+.2);report.afterBurn=await snap('after-second-burn')}
 else if(spec.escape){await playTo(3);report.mid=await snap('escape-intermediate')}
 else if(spec.ellipse){await playTo(Tkepler/2);report.mid=await snap('apoapsis-neighborhood')}
 await playTo(spec.until);report.end=await snap('compact-final-fullscreen');
 report.frames=await page.evaluate(()=>{cancelAnimationFrame(window.pfM10RAF);return window.pfM10Frames});
 const f=report.frames,last=report.end.state,initial=report.start.state;
 assert.ok(f.length>=60,'insufficient real samples');assert.ok(f.every(q=>q.satellite&&q.satellite.r>=5.5),'missing/too-small satellite in rendered samples');
 const positionErrors=f.map(q=>Math.hypot(q.satellite.x-q.expected.x,q.satellite.y-q.expected.y));assert.ok(Math.max(...positionErrors)<2);
 report.maxPaintError=Math.max(...positionErrors);
 for(const q of f){const s=q.state,r=Math.hypot(s.position.x,s.position.y);
  assert.ok(Number.isFinite(r)&&r>0);
  if(spec.ellipse){near(s.energy,-.28,1e-6,'Kepler energy');near(s.angularMomentum,1.2,1e-7,'Kepler angular momentum')}
  if(spec.escape){near(s.energy,0,1e-6,'parabolic energy');near(s.eccentricity,1,1e-6,'parabolic eccentricity');assert.equal(s.guideClosed,false)}
  if(spec.binary){near(s.jacobi,initial.jacobi0,1e-6,'Jacobi');assert.equal(s.corotating,true)}
  if(spec.hohmann&&s.phase==='circularized'){near(r,2.4,1e-4,'circular radius');near(s.eccentricity,0,1e-4,'circular eccentricity')}
 }
 if(spec.ellipse){
  assert.ok(f.some((q,i)=>i>0&&f[i-1].state.position.y<0&&q.state.position.y>=0&&q.state.position.x>.95),'full revolution not observed');
  assert.ok(last.sectors.length>=2);
  for(const q of f)for(const sec of q.state.sectors){near(sec.end-sec.start,.55,1e-9,'equal time');near(sec.area,.33,3.3e-5,'polygon area')}
 }
 if(spec.hohmann){
  assert.equal(last.phase,'circularized');const event=last.events.find(e=>e.id.startsWith('hohmann-burn-2-'));assert.ok(event);near(event.metrics.tNorm,Th,2e-5,'second burn time');near(Math.hypot(event.position.x,event.position.y),2.4,1e-4,'burn position');assert.ok(event.metrics.bracketWidth<=1e-7);
  const vc=Math.sqrt(6.6743e-11*5.972e24/7e6);near(last.deltaV1SI,vc*(Math.sqrt(4.8/3.4)-1),.02,'deltaV1');near(last.deltaV2SI,vc/Math.sqrt(2.4)*(1-Math.sqrt(2/3.4)),.02,'deltaV2');
  assert.ok(f.some((q,i)=>i>0&&q.state.phase==='circularized'&&f[i-1].state.phase==='transfer'),'actual burn bracket');
  assert.ok(last.tNorm-event.metrics.tNorm>=Tc,'full post-burn period not captured');
 }
 if(spec.escape){
  assert.ok(Math.hypot(last.position.x,last.position.y)>6);
  const ratios=f.slice(1).map((q,i)=>q.view.scale/f[i].view.scale);assert.ok(Math.max(...ratios)<=1.000001,'unexpected zoom-in during escape');
  assert.ok(Math.min(...f.map(q=>.24*Math.min(q.view.width,q.view.height)*q.view.scale))>=17.9,'lost teaching scale');
  assert.ok(f.every(q=>q.view.openAutomatic),'lost automatic ownership');
  const covered=f.filter(q=>{const s=q.satellite,b={l:s.x-s.r,r:s.x+s.r,u:s.y-s.r,b:s.y+s.r};return b.l<0||b.r>q.css[0]||b.u<0||b.b>q.css[1]||q.overlays.some(o=>overlap(b,o))});
  assert.equal(covered.length,0,'moving escape satellite hidden');
  report.camera={minScaleRatio:Math.min(...ratios),maxScaleRatio:Math.max(...ratios),endRadius:Math.hypot(last.position.x,last.position.y)};
 }
 if(spec.binary){assert.ok(last.tNorm>2*Math.PI);assert.ok(last.historyCount>10)}
 await exit();assert.deepEqual((await peek()).state,last);report.return=await snap('compact-final-workbench');
 const video=page.video();await page.close();await context.close();context=null;const vfile=await video.path();report.video={file:path.relative(out,vfile),sha256:hash(fs.readFileSync(vfile)),size:fs.statSync(vfile).size};
 // Second page freezes an informative state for all CSS viewport/theme combinations.
 await open(false);await settle();await playTo(spec.ellipse?2.4:spec.hohmann?Th+.25:spec.escape?4:2.0);
 const frozen=(await peek()).state;
 for(const [w,h] of [[1280,720],[1920,1080],[2560,1440],[3840,2160]]){
  await page.setViewportSize({width:w,height:h});await settle();
  for(const mode of ['chalkboard','projector']){
   await theme(mode);assert.deepEqual((await peek()).state,frozen);report.matrix.push(await snap(w+'-'+mode+'-workbench'));
   await enter();assert.deepEqual((await peek()).state,frozen);report.matrix.push(await snap(w+'-'+mode+'-fullscreen'));await exit();
  }
 }
 assert.equal(report.matrix.length,16);
 await page.setViewportSize({width:1280,height:720});await settle();
 // A real 2D/3D/2D paused transition; compare exact physical snapshot and mesh history.
 await enter();const toggle=page.getByTestId('btn-view-3d-fullscreen');if((await toggle.textContent())?.includes('3D 空间'))await toggle.click();
 const stage=page.getByTestId('three-stage-container');await stage.waitFor({state:'visible',timeout:20000});
 await page.waitForFunction(()=>{const e=document.querySelector('[data-testid=three-stage-container]');return e?.getAttribute('data-morph-t')==='0'&&e.getAttribute('data-m10-rendered')},null,{timeout:20000});
 const spatial=JSON.parse(await stage.getAttribute('data-m10-rendered'));near(spatial.tNorm,frozen.tNorm,1e-8,'3D t');near(spatial.position.x,frozen.position.x,1e-10,'3D x');near(spatial.position.y,frozen.position.y,1e-10,'3D y');assert.equal(spatial.actualTrailVertices,frozen.historyCount);
 const spatialFile='compact-3d.png';report.photos[spatialFile]=hash(await page.screenshot({path:out+'/'+spatialFile}));
 await toggle.click();await stage.waitFor({state:'detached',timeout:20000});await page.waitForFunction(()=>window.pfM10Peek());await settle();assert.deepEqual((await peek()).state,frozen);
 report.spatial={state:spatial,file:spatialFile};await exit();
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.outside,[]);report.status='CAPTURED_M10_FULL_TIMELINE_NOT_STRICT_SIGNED';
}finally{fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2)+'\n');await context?.close();await browser?.close();await new Promise(resolve=>server.close(resolve))}
