import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {startDistServer,launchBrowser,selectPreset} from './visual-audit.mjs';

// Passive observation of actual Canvas geometry, not a second renderer.
const installPaint=()=>{
 const proto=CanvasRenderingContext2D.prototype,paints=new WeakMap(),arcs=new WeakMap(),lines=new WeakMap();
 const isCanvas=c=>c.dataset.testid==='simulation-canvas';
 for(const op of ['fillRect','clearRect','beginPath','moveTo','lineTo','arc','fill','stroke','fillText']){
  const original=proto[op];
  proto[op]=function(...a){
   if(isCanvas(this.canvas)){
    const c=this.canvas,m=this.getTransform(),b=c.getBoundingClientRect(),sx=b.width/c.width,sy=b.height/c.height;
    const point=(x,y)=>({x:(m.a*x+m.c*y+m.e)*sx,y:(m.b*x+m.d*y+m.f)*sy});
    if((op==='fillRect'||op==='clearRect')&&a[0]===0&&a[1]===0&&Math.abs(a[2]*m.a-c.width)<2&&Math.abs(a[3]*m.d-c.height)<2)paints.set(c,{balls:[],tracks:[],texts:[],velocityStrokes:[]});
    const p=paints.get(c);
    if(op==='beginPath'){arcs.delete(this);lines.set(this,[]);}
    if(op==='moveTo'||op==='lineTo')lines.get(this)?.push(point(a[0],a[1]));
    if(p&&op==='stroke'&&['#166534','#4ade80'].includes(String(this.strokeStyle).toLowerCase())&&lines.get(this)?.length===2){
      p.velocityStrokes.push({points:lines.get(this).slice(),dash:this.getLineDash()});
    }
    if(op==='arc'){
      const [x,y,r,start,end]=a;
      arcs.set(this,{...point(x,y),r:Math.hypot(m.a,m.b)*r*sx,start,end});
    }
    const arc=arcs.get(this);
    if(p&&arc&&op==='fill'&&['#f472b6','#be185d'].includes(String(this.fillStyle).toLowerCase()))p.balls.push({...arc});
    if(p&&arc&&op==='stroke'&&['#cbd5e1','#334155'].includes(String(this.strokeStyle).toLowerCase()))p.tracks.push({...arc});
    if(p&&op==='fillText'){
      const [t,x,y]=a,mt=this.measureText(t),q=point(x-mt.actualBoundingBoxLeft,y-mt.actualBoundingBoxAscent),u=point(x+mt.actualBoundingBoxRight,y+mt.actualBoundingBoxDescent);
      p.texts.push({t:String(t),font:this.font,l:Math.min(q.x,u.x),r:Math.max(q.x,u.x),u:Math.min(q.y,u.y),b:Math.max(q.y,u.y)});
    }
   }
   return original.apply(this,a);
  };
 }
 window.pfM06Peek=()=>{
  const c=document.querySelector('[data-testid=simulation-canvas]');
  if(!c?.dataset.verticalRendered||!paints.has(c))return null;
  const b=c.getBoundingClientRect(),state=JSON.parse(c.dataset.verticalRendered),view=JSON.parse(c.dataset.verticalViewport);
  const ppm=.24*Math.min(view.width,view.height)*view.scale;
  const expected={x:(.45*view.width+view.offsetX+state.x*ppm)*b.width/view.width,y:(.5*view.height+view.offsetY-state.y*ppm)*b.height/view.height};
  const paint=paints.get(c);
  const ball=paint.balls.find(q=>Math.hypot(q.x-expected.x,q.y-expected.y)<2);
  const overlays=Array.from(document.querySelectorAll('[data-testid=fullscreen-title],[data-testid=fullscreen-formula],[data-testid=fullscreen-controls],[data-testid=right-control-panel],[data-testid=floating-scope-dock]')).filter(n=>n.getClientRects().length).map(n=>{const q=n.getBoundingClientRect();return{id:n.dataset.testid,l:q.left-b.left,r:q.right-b.left,u:q.top-b.top,b:q.bottom-b.top};});
  return {state,view,auto:c.dataset.verticalAutoFit,paint,ball,expected,overlays,css:[b.width,b.height],viewport:[innerWidth,innerHeight],wallMs:performance.now()};
 };
};
const specs={
 'smooth-dome-derail':{R:1.6,v0:.01,t:2.8,td:2.0292738208672785,theta:48.19147298944372,outer:true},
 'inner-loop-subcritical':{R:1.4,v0:6.8,t:1.35,td:.5693585335711913,theta:62.82214502966877,outer:false},
 'light-rod-full-loop':{R:1.4,v0:7.6,t:4.2,rod:true},
 'inner-loop-critical':{R:1.6,v0:Math.sqrt(5*9.8*1.6),t:4.2,critical:true},
 'outer-launch-release':{R:1.6,v0:5,t:6,td:0,theta:30,outer:true,immediate:true},
 'inner-loop-side-turn':{R:1.6,v0:Math.sqrt(2*9.8*1.6),t:3.5,side:true}
};
const id=process.argv[2],spec=specs[id];assert.ok(spec,'Only M06 six assigned presets');
const out='artifacts/chat-m06/'+id,dist='apps/web/dist';fs.mkdirSync(out,{recursive:true});
const hash=b=>createHash('sha256').update(b).digest('hex');
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),build=JSON.parse(fs.readFileSync(dist+'/t02-build-provenance.json','utf8'));
assert.equal(build.source,process.env.PHYSFORGE_M06_MATRIX_BASE||source);
const changed=execFileSync('git',['diff','--name-only',build.source,source],{encoding:'utf8'}).trim().split('\n').filter(Boolean);
assert.ok(changed.every(p=>p.startsWith('docs/')||['CHAT_SESSION_HANDOFF.md','scripts/requalification-chat-m06.mjs','.github/workflows/v4-chat-t02-m06.yml','.github/workflows/v4-chat-m06-exact-matrix.yml'].includes(p)),'runtime source differs '+changed);
const walk=p=>fs.readdirSync(p,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
 const f=path.join(p,e.name);return e.isDirectory()?walk(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),hash(fs.readFileSync(f))]];
});
assert.equal(build.distSha256,hash(JSON.stringify(walk(dist))));
assert.equal(build.indexSha256,hash(fs.readFileSync(dist+'/index.html')));
const report={source,build,changed,id,spec,frames:[],photos:{},matrix:[],errors:[],outside:[],status:'NOT_SIGNED'};
const {server,origin}=await startDistServer();let browser,context,page;
const near=(a,b,tol,msg)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=tol,msg+' '+JSON.stringify({a,b,tol}));
const overlaps=(a,b)=>Math.min(a.r,b.r)-Math.max(a.l,b.l)>2&&Math.min(a.b,b.b)-Math.max(a.u,b.u)>2;
try{
 browser=await launchBrowser();report.browser=browser.version();
 const newPage=async record=>{
  context=await browser.newContext({viewport:{width:1280,height:720},locale:'zh-CN',serviceWorkers:'block',...(record?{recordVideo:{dir:out+'/video',size:{width:1280,height:720}}}:{})});
  await context.addInitScript(installPaint);
  page=await context.newPage();
  page.on('pageerror',e=>report.errors.push(e.message));
  page.on('request',req=>{if(/^https?:/.test(req.url())&&!req.url().startsWith(origin+'/'))report.outside.push(req.url());});
  await page.goto(origin+'/PhysForge/?model=mech-vertical-circular');
  await page.waitForFunction(()=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId==='mech-vertical-circular');
  await page.getByTestId('preset-select').waitFor();
  await selectPreset(page,id,true);await page.waitForFunction(()=>window.pfM06Peek()?.state.t===0);
 };
 const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
 const peek=()=>page.evaluate(()=>window.pfM06Peek());
 const visible=id=>page.locator('[data-testid="'+id+'"]:visible');
 const enter=async()=>{await page.getByTestId('btn-fullscreen-speech').click();await settle();};
 const exit=async()=>{await page.getByTestId('btn-exit-fullscreen-speech').click();await settle();};
 const playTo=async t=>{
  await visible('btn-play-pause').click();
  await page.waitForFunction(t=>window.pfM06Peek()?.state.t>=t,t,{timeout:30000});
  await visible('btn-play-pause').click();await settle();
 };
 const checkVelocity=(p,tag)=>{
  const s=p.state,v=p.view,mark=Math.max(1,Math.min(3,v.width/1280,v.height/720));
  const ppm=.24*Math.min(v.width,v.height)*v.scale,ox=p.expected.x,oy=p.expected.y;
  const speed=Math.hypot(s.vx,s.vy),scale=.55*spec.R/Math.max(1,Math.sqrt(9.8*spec.R),speed,spec.v0);
  if(speed<=1e-12){
    assert.ok(!p.paint.texts.some(q=>q.t==='v'||q.t==='v（方向，非比例）'),tag+' invented zero-speed label');
    return {kind:'zero',speed};
  }
  const dx=scale*s.vx*ppm,dy=-scale*s.vy*ppm,len=Math.hypot(dx,dy);
  const short=len<p.ball.r+14*mark,offset=short?p.ball.r+3*mark:0,drawLen=short?22*mark:len;
  const a={x:ox+dx/len*offset,y:oy+dy/len*offset},b={x:ox+dx/len*(offset+drawLen),y:oy+dy/len*(offset+drawLen)};
  const hit=p.paint.velocityStrokes.find(q=>Math.hypot(q.points[0].x-a.x,q.points[0].y-a.y)<2&&Math.hypot(q.points[1].x-b.x,q.points[1].y-b.y)<2);
  assert.ok(hit,tag+' missing real velocity shaft '+JSON.stringify({speed,a,b,strokes:p.paint.velocityStrokes}));
  assert.equal(hit.dash.length>0,short,tag+' velocity style semantics');
  const label=short?'v（方向，非比例）':'v';
  assert.ok(p.paint.texts.some(q=>q.t===label),tag+' missing explicit velocity legend');
  return {kind:short?'direction-only':'proportional',speed,trueLength:len,drawLength:drawLen,ballRadius:p.ball.r,stroke:hit};
 };
 const snap=async tag=>{
  const p=await peek();assert.ok(p?.ball,tag+' missing painted physical point');
  near(p.ball.x,p.expected.x,2,tag+' point x');near(p.ball.y,p.expected.y,2,tag+' point y');
  const velocity=checkVelocity(p,tag);
  const f=tag+'.png';report.photos[f]=hash(await page.screenshot({path:out+'/'+f}));
  const labels=p.paint.texts.filter(q=>/^(O$|R$|θ|v$|v（方向，非比例）$|N$|Fᵣ$|mg$|脱轨|局部视野)/u.test(q.t));
  const ball={l:p.ball.x-p.ball.r,r:p.ball.x+p.ball.r,u:p.ball.y-p.ball.r,b:p.ball.y+p.ball.r,t:'point'};
  const issues=[];
  for(const q of [ball,...labels]){
   if(q.l<0||q.u<0||q.r>p.css[0]||q.b>p.css[1])issues.push([q.t,'clip']);
   for(const o of p.overlays)if(overlaps(q,o))issues.push([q.t,o.id]);
  }
  for(let i=0;i<labels.length;i++)for(let j=i+1;j<labels.length;j++)if(overlaps(labels[i],labels[j]))issues.push([labels[i].t,labels[j].t]);
  assert.ok(!issues.some(x=>x[0]==='point'),tag+' physical point clipped/covered '+JSON.stringify(issues));
  return {...p,labels,issues,velocity,file:f};
 };
 const setTheme=async target=>{
  if(await page.locator('html').getAttribute('data-theme')===target)return;
  const menu=page.getByTestId('btn-tools-menu');
  if(!await page.getByTestId('tools-menu').isVisible())await menu.click();
  await page.getByTestId('btn-theme').click();
  await page.waitForFunction(target=>document.documentElement.dataset.theme===target,target);
  if(await page.getByTestId('tools-menu').isVisible())await menu.click();
  await settle();
 };
 await newPage(true);await settle();
 report.initial=await snap('compact-initial-workbench');await enter();
 report.motionStart=await snap('compact-initial-fullscreen');
 const start=report.motionStart.state;assert.equal(start.t,0);
 await page.evaluate(()=>{
  window.pfM06Frames=[];
  const tick=()=>{const p=window.pfM06Peek(),a=window.pfM06Frames;
   if(p&&(!a.length||a.at(-1).state.t!==p.state.t))a.push({state:p.state,view:p.view,ball:p.ball??null,expected:p.expected,wallMs:p.wallMs,css:p.css});
   window.pfM06RAF=requestAnimationFrame(tick);
  };tick();
 });
 if(spec.immediate){
   await playTo(2.15);report.intermediate=await snap('compact-flight-intermediate');await playTo(spec.t);
 }else await playTo(spec.t);
 report.motionEnd=await snap('compact-final-fullscreen');
 report.frames=await page.evaluate(()=>{cancelAnimationFrame(window.pfM06RAF);return window.pfM06Frames;});
 const samples=report.frames,last=report.motionEnd.state;
 assert.ok(samples.length>=24,'insufficient actual frames');
 assert.ok(samples.every(f=>f.ball&&f.ball.r>=4.8),'missing/illegible painted point');
 const pointErrors=samples.map(f=>Math.hypot(f.ball.x-f.expected.x,f.ball.y-f.expected.y));assert.ok(Math.max(...pointErrors)<2);
 const scaleRatios=samples.slice(1).map((f,i)=>f.view.scale/samples[i].view.scale);
 const ppm=f=>.24*Math.min(f.view.width,f.view.height)*f.view.scale;
 report.camera={minScaleRatio:Math.min(...scaleRatios),maxScaleRatio:Math.max(...scaleRatios),minPpm:Math.min(...samples.map(ppm)),maxPaintError:Math.max(...pointErrors)};
 assert.ok(report.camera.maxScaleRatio<=1.000001,'unexpected zoom-in during playback');
 assert.ok(report.camera.minPpm>=17.9,'point geometry lost teaching scale');
 for(const {state:s} of samples){
  near(s.energy,start.energy,Math.max(1e-8,Math.abs(start.energy)*1e-6),'energy');
  near(s.speed,Math.hypot(s.vx,s.vy),1e-8,'speed');
  if(s.derailed===1)near(s.normalForceN,0,1e-10,'no force after release');
  else{
   near(Math.hypot(s.x,s.y),spec.R,1e-8,'constraint radius');
   const n=spec.outer?9.8*s.y/spec.R-s.speed*s.speed/spec.R:s.speed*s.speed/spec.R-9.8*s.y/spec.R;
   near(s.normalForceN,n,1e-7,'signed reaction');
  }
 }
 if(spec.td!==undefined){
  assert.equal(last.derailed,1);
  const theta=spec.theta*Math.PI/180,vr=spec.immediate?spec.v0:Math.sqrt(9.8*spec.R*Math.cos(theta));
  const vx=(spec.outer?1:-1)*vr*Math.cos(theta),vy=(spec.outer?-1:1)*vr*Math.sin(theta);
  for(const {state:s} of samples.filter(f=>f.state.derailed===1)){
   const dt=s.t-spec.td;near(s.derailTime,spec.td,1e-7,'release t');near(s.derailAngleDeg,spec.theta,1e-5,'release angle');
   near(s.x,spec.R*Math.sin(theta)+vx*dt,3e-6,'ballistic x');
   near(s.y,spec.R*Math.cos(theta)+vy*dt-4.9*dt*dt,3e-6,'ballistic y');
   near(s.vx,vx,2e-6,'ballistic vx');near(s.vy,vy-9.8*dt,3e-6,'ballistic vy');
  }
  const before=samples.findLast(f=>f.state.derailed===0),after=samples.find(f=>f.state.derailed===1);
  assert.ok(after&&(spec.immediate?after.state.t===0:before&&after.state.t-before.state.t<.25),'missing event bracket');
  report.event={before,after};
 }else{
  assert.ok(samples.every(f=>f.state.derailed===0),'incorrect detachment');
  if(spec.side){
   assert.ok(samples.some(f=>f.state.x>.99*spec.R));
   assert.ok(samples.some(f=>f.state.x>.95*spec.R&&f.state.vx<0));
   assert.ok(Math.min(...samples.map(f=>f.state.speed))<.2,'missing side turn');
  }else{
   assert.ok(samples.some(f=>f.state.y>.99*spec.R));
   assert.ok(samples.some((f,i)=>i>0&&samples[i-1].state.x<0&&f.state.x>=0&&f.state.y<-.95*spec.R),'missing full revolution');
   if(spec.rod)assert.ok(samples.some(f=>f.state.normalForceN<-.5)&&samples.some(f=>f.state.normalForceN>1),'missing rod compression/tension');
   if(spec.critical)assert.ok(Math.min(...samples.map(f=>f.state.normalForceN))<.1,'missing top zero-force neighborhood');
  }
 }
 await exit();assert.deepEqual((await peek()).state,last);
 report.return=await snap('compact-final-workbench');
 const video=page.video();await page.close();await context.close();context=null;
 const videoPath=await video.path();report.video={file:path.relative(out,videoPath),sha256:hash(fs.readFileSync(videoPath)),size:fs.statSync(videoPath).size};
 // Matrix uses a separately replayed, physically frozen state. Prefer an
 // informative branch/event view rather than only the far-field flight.
 await newPage(false);await settle();
 const matrixTime=spec.immediate?.65:spec.rod?1.2:spec.critical?1:spec.side?.8:spec.td+.17;
 await playTo(matrixTime);const frozen=(await peek()).state;
 for(const [w,h] of [[1280,720],[1920,1080],[2560,1440],[3840,2160]]){
  await page.setViewportSize({width:w,height:h});await settle();
  for(const theme of ['chalkboard','projector']){
   await setTheme(theme);assert.deepEqual((await peek()).state,frozen);
   report.matrix.push(await snap(w+'-'+theme+'-workbench'));
   await enter();assert.deepEqual((await peek()).state,frozen);
   report.matrix.push(await snap(w+'-'+theme+'-fullscreen'));
   await exit();assert.deepEqual((await peek()).state,frozen);
  }
 }
 assert.equal(report.matrix.length,16);
 assert.deepEqual(report.matrix.flatMap(x=>x.issues.map(issue=>({file:x.file,issue}))),[],'matrix actual label obstruction');
 for(const q of report.matrix.filter(x=>x.viewport[0]===3840)){
   const expectedFont=Math.round(15*Math.max(1,Math.min(3,q.view.width/1280,q.view.height/720)));
   const primary=q.labels.filter(l=>/^(O$|R$|θ|v$|v（方向，非比例）$|脱轨)/u.test(l.t));
   assert.ok(primary.length>0,'missing primary labels');
   assert.ok(primary.every(l=>Number(l.font.match(/([0-9]+)px/)?.[1]??0)===expectedFont),'4K primary model label readability on actual Canvas '+JSON.stringify({file:q.file,view:q.view,expectedFont,primary}));
   if(q.file.includes('fullscreen'))assert.equal(expectedFont,45,'true full viewport must retain 3x text');
 }
 await page.setViewportSize({width:1280,height:720});await settle();
 const force=page.getByLabel('实际受力矢量（等比例）',{exact:true});
 if(!await force.isVisible())await page.locator('details').filter({has:force}).locator('summary').click();
 await force.check();await settle();report.nativeForces=await snap('compact-native-forces');
 assert.ok(report.nativeForces.labels.some(q=>q.t==='mg'),'missing gravity mark');
 if(frozen.derailed===1)assert.ok(!report.nativeForces.labels.some(q=>q.t==='N'||q.t==='Fᵣ'),'detached constraint shown');
 await force.uncheck();await settle();assert.deepEqual((await peek()).state,frozen);
 const camera0=await peek(),canvas=page.getByTestId('simulation-canvas'),box=await canvas.boundingBox();
 const x=box.x+box.width*.25,y=box.y+box.height*.25;
 await page.mouse.move(x,y);await page.mouse.wheel(0,-250);await settle();
 const zoom=await peek();assert.ok(zoom.view.scale>camera0.view.scale);
 await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+42,y+25,{steps:5});await page.mouse.up();await settle();
 const pan=await peek();assert.ok(Math.hypot(pan.view.offsetX-zoom.view.offsetX,pan.view.offsetY-zoom.view.offsetY)>20);assert.equal(pan.auto,'false');
 await page.getByTestId('btn-reset-view').click();await settle();
 const recovered=await peek();assert.equal(recovered.auto,'true');assert.deepEqual(recovered.state,frozen);
 report.interaction={zoom:zoom.view,pan:pan.view,recovered:recovered.view,unchangedState:true};
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.outside,[]);
 report.status='CAPTURED_M06_REAL_EVENT_MATRIX_NOT_VISUALLY_SIGNED';
}finally{
 fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2)+'\n');
 await context?.close();await browser?.close();await new Promise(resolve=>server.close(resolve));
}
