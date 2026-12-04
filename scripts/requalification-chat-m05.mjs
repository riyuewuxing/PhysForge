import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {startDistServer,launchBrowser,selectPreset} from './visual-audit.mjs';

const installPaint=()=>{
  const proto=CanvasRenderingContext2D.prototype,paints=new WeakMap(),paths=new WeakMap();
  const isCanvas=c=>c.dataset.testid==='simulation-canvas';
  // Observe actual Canvas paths rather than reconstructing the force from engine state.
  for(const op of ['beginPath','moveTo','lineTo','stroke']){
    const original=proto[op];
    proto[op]=function(...a){
      if(isCanvas(this.canvas)){
        const c=this.canvas;
        if(op==='beginPath')paths.set(this,[]);
        else if(op==='moveTo'||op==='lineTo'){
          const m=this.getTransform(),b=c.getBoundingClientRect(),sx=b.width/c.width,sy=b.height/c.height;
          const p={x:(m.a*a[0]+m.c*a[1]+m.e)*sx,y:(m.b*a[0]+m.d*a[1]+m.f)*sy};
          paths.get(this)?.push(p);
        }else if(paths.get(this)?.length===2){
          const line={points:paths.get(this).slice(),color:String(this.strokeStyle).toLowerCase()};
          if(Math.abs(this.lineWidth-2.4)<.015)paints.get(c)?.fbdShafts.push(line);
          if(['#166534','#4ade80'].includes(line.color))paints.get(c)?.velocityShafts.push(line);
        }
      }
      return original.apply(this,a);
    };
  }
  for(const op of ['fillRect','strokeRect','fillText']){
   const original=proto[op];
   proto[op]=function(...a){
    if(isCanvas(this.canvas)){
     const c=this.canvas,m=this.getTransform(),b=c.getBoundingClientRect(),sx=b.width/c.width,sy=b.height/c.height;
     const point=(x,y)=>[(m.a*x+m.c*y+m.e)*sx,(m.b*x+m.d*y+m.f)*sy];
     const box=ps=>({l:Math.min(...ps.map(p=>p[0])),r:Math.max(...ps.map(p=>p[0])),u:Math.min(...ps.map(p=>p[1])),b:Math.max(...ps.map(p=>p[1]))});
     if(op==='fillRect'&&a[0]===0&&a[1]===0&&Math.abs(a[2]*m.a-c.width)<2&&Math.abs(a[3]*m.d-c.height)<2)paints.set(c,{blocks:[],texts:[],fbdShafts:[],velocityShafts:[]});
     const p=paints.get(c);
     if(p&&op==='strokeRect'&&['#38bdf8','#0369a1'].includes(String(this.strokeStyle).toLowerCase())){
      const [x,y,w,h]=a;p.blocks.push(box([point(x,y),point(x+w,y),point(x,y+h),point(x+w,y+h)]));
     }
     if(p&&op==='fillText'){
      const [t,x,y]=a,mt=this.measureText(t);
      p.texts.push({t:String(t),font:this.font,...box([point(x-mt.actualBoundingBoxLeft,y-mt.actualBoundingBoxAscent),point(x+mt.actualBoundingBoxRight,y+mt.actualBoundingBoxDescent)])});
     }
    }
    return original.apply(this,a);
   };
  }
  window.pfM05Peek=()=>{
   const c=document.querySelector('[data-testid=simulation-canvas]');
   if(!c||!c.dataset.contactRendered||!paints.has(c))return null;
   const b=c.getBoundingClientRect(),p=paints.get(c);
   const overlays=Array.from(document.querySelectorAll('[data-testid=fullscreen-title],[data-testid=fullscreen-formula],[data-testid=fullscreen-controls],[data-testid=right-control-panel],[data-testid=floating-scope-dock]')).filter(n=>n.getClientRects().length).map(n=>{const q=n.getBoundingClientRect();return{id:n.dataset.testid,l:q.left-b.left,r:q.right-b.left,u:q.top-b.top,b:q.bottom-b.top};});
   return {state:JSON.parse(c.dataset.contactRendered),view:JSON.parse(c.dataset.contactViewport),auto:c.dataset.contactAutoFit,paint:p,overlays,css:[b.width,b.height],viewport:[innerWidth,innerHeight],theme:document.documentElement.dataset.theme,wallMs:performance.now()};
  };
 };

const cases={
 'conveyor-horizontal-startup':{event:4/2.45,theta:0,v:4,a:2.45,m:2},
 'conveyor-inclined-downward-break':{event:4/(9.8*(Math.sin(37*Math.PI/180)+.25*Math.cos(37*Math.PI/180))),theta:37,v:-4,m:2},
 'conveyor-misconception-positive-friction':{event:5/2.94,theta:0,v:5,a:2.94,m:1.5},
 'plank-smooth-ground-momentum':{event:6/2.94,theta:0,v:2,m:2,plank:true}
};
const id=process.argv[2],spec=cases[id];assert.ok(spec,'Only M05 four assigned presets');
const dist='apps/web/dist',out='artifacts/chat-m05/'+id;
fs.mkdirSync(out,{recursive:true});
const hash=b=>createHash('sha256').update(b).digest('hex');
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const build=JSON.parse(fs.readFileSync(dist+'/t02-build-provenance.json','utf8'));
assert.equal(build.source,source);
const walk=p=>fs.readdirSync(p,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
 const f=path.join(p,e.name);return e.isDirectory()?walk(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),hash(fs.readFileSync(f))]];
});
assert.equal(build.distSha256,hash(JSON.stringify(walk(dist))));
assert.equal(build.indexSha256,hash(fs.readFileSync(dist+'/index.html')));
const report={source,build,id,spec,frames:[],photos:{},matrix:[],errors:[],outside:[],status:'NOT_SIGNED'};
const {server,origin}=await startDistServer();let browser,context,page;
const near=(a,b,tol,msg)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=tol,msg+' '+JSON.stringify({a,b,tol}));
try{
 browser=await launchBrowser();
 report.browser=browser.version();
 context=await browser.newContext({viewport:{width:1280,height:720},locale:'zh-CN',serviceWorkers:'block',recordVideo:{dir:out+'/video',size:{width:1280,height:720}}});
 page=await context.newPage();
 await page.addInitScript(installPaint);;
 page.on('pageerror',e=>report.errors.push(e.message));
 page.on('request',req=>{if(/^https?:/.test(req.url())&&!req.url().startsWith(origin+'/'))report.outside.push(req.url());});
 const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
 const peek=()=>page.evaluate(()=>window.pfM05Peek());
 const visible=id=>page.locator('[data-testid="'+id+'"]:visible');
 const enter=async()=>{await page.getByTestId('btn-fullscreen-speech').click();await settle();};
 const exit=async()=>{await page.getByTestId('btn-exit-fullscreen-speech').click();await settle();};
 const snap=async tag=>{
  const p=await peek();assert.ok(p&&p.paint.blocks.length===1,tag+' missing actual block paint');
  let forceReadout=null;
  if(await visible('fullscreen-formula').count()){
    const live=page.getByTestId('live-formula-card');
    await live.waitFor({state:'visible'});
    const row=page.locator('[data-readout-id="m05-force"]');
    const annotation=row.locator('annotation[encoding="application/x-tex"]');
    const phase=p.state.coMovingLocked?'静摩擦':'滑动摩擦';
    const target='f_1='+p.state.frictionOnBlockN.toFixed(3);
    await page.waitForFunction(({target,phase})=>{
      const e=document.querySelector('[data-readout-id="m05-force"] annotation[encoding="application/x-tex"]');
      return !!e?.textContent?.includes(target)&&e.textContent.includes(phase);
    },{target,phase});
    forceReadout={latex:await annotation.textContent(),phase,target};
  }
  const f=tag+'.png';report.photos[f]=hash(await page.screenshot({path:out+'/'+f}));
  const labels=p.paint.texts.filter(q=>/^(m₁|v[₁₂]=|f₁=|f地=|无限传送带|无限长木板|有限传送带|有限木板|共速锁定|相对滑动|边界)/u.test(q.t));
  assert.ok(labels.some(q=>q.t==='m₁'),tag+' missing actual block label');
  const block=p.paint.blocks[0],v=p.view,ppm=.24*Math.min(v.width,v.height)*v.scale,theta=spec.theta*Math.PI/180;
  const x=.45*v.width+v.offsetX+(p.state.xBlock*Math.cos(theta)-.21*Math.sin(theta))*ppm;
  const y=.5*v.height+v.offsetY-(p.state.xBlock*Math.sin(theta)+.21*Math.cos(theta))*ppm;
  near((block.l+block.r)/2,x,2,tag+' actual block x');
  near((block.u+block.b)/2,y,2,tag+' actual block y');
  const overlaps=(a,b)=>Math.min(a.r,b.r)-Math.max(a.l,b.l)>2&&Math.min(a.b,b.b)-Math.max(a.u,b.u)>2;
  const issues=[];
  for(const q of [block,...labels]){
   const name=q.t??'block';
   if(q.l<0||q.u<0||q.r>p.css[0]||q.b>p.css[1])issues.push([name,'clip']);
   for(const o of p.overlays)if(overlaps(q,o))issues.push([name,o.id]);
  }
  for(let i=0;i<labels.length;i++)for(let j=i+1;j<labels.length;j++)if(overlaps(labels[i],labels[j]))issues.push([labels[i].t,labels[j].t]);
  return {...p,labels,issues,forceReadout,file:f};
 };
 await page.goto(origin+'/PhysForge/?model=mech-block-conveyor');
 await page.getByTestId('preset-select').waitFor();
 await selectPreset(page,id,true);
 await page.waitForFunction(()=>window.pfM05Peek()?.state.t===0);
 await settle();
 report.initial=await snap('compact-start-workbench');
 await enter();report.motionStart=await snap('compact-start-fullscreen');
 const start=report.motionStart.state;
 assert.equal(start.t,0);
 await page.evaluate(()=>{
  window.pfM05Frames=[];
  const tick=()=>{const p=window.pfM05Peek(),a=window.pfM05Frames;
   if(p&&(!a.length||a.at(-1).state.t!==p.state.t))a.push({state:p.state,view:p.view,block:p.paint.blocks[0]??null,wallMs:p.wallMs,css:p.css});
   window.pfM05RAF=requestAnimationFrame(tick);
  };tick();
 });
 await visible('btn-play-pause').click();
 await page.waitForFunction(t=>window.pfM05Peek()?.state.t>=t,spec.event+.65,{timeout:30000});
 await visible('btn-play-pause').click();await settle();
 report.motionEnd=await snap('compact-post-event-fullscreen');
 report.frames=await page.evaluate(()=>{cancelAnimationFrame(window.pfM05RAF);return window.pfM05Frames;});
 const last=report.motionEnd.state;
 assert.ok(report.frames.length>=12,'insufficient real rendered playback samples');
 const before=report.frames.findLast(f=>f.state.t<spec.event),after=report.frames.find(f=>f.state.t>=spec.event);
 assert.ok(before&&after&&after.state.t-before.state.t<.25,'missing event-neighbor samples');
 assert.ok(report.frames.every(f=>f.block&&f.block.r>f.block.l&&f.block.b>f.block.u),'missing real block during playback');
 for(const {state:s} of report.frames){
  near(s.totalMechanicalEnergy-start.totalMechanicalEnergy+s.frictionHeat+s.groundHeat-s.carrierWork,0,1e-6,'work-energy');
  if(spec.plank)near(2*s.vBlock+4*s.vCarrier,12,1e-7,'momentum');
 }
 if(spec.theta){
  assert.ok(before.state.frictionOnBlockN<0&&after.state.frictionOnBlockN>0,'missing friction reversal');
  assert.equal(last.coMovingLocked,0);
  near(last.vBlock,-4-9.8*(Math.sin(37*Math.PI/180)-.25*Math.cos(37*Math.PI/180))*(last.t-spec.event),1e-6,'incline post-crossing v');
 }else{
  assert.equal(before.state.coMovingLocked,0);assert.equal(after.state.coMovingLocked,1);
  near(last.vBlock,spec.v,1e-7,'locked v1');near(last.vCarrier,spec.v,1e-7,'locked v2');
  near(last.frictionHeat,spec.plank?24:.5*spec.m*spec.v**2,1e-6,'final heat');
 }
 const jumps=report.frames.slice(1).map((f,i)=>{const prev=report.frames[i];return {t:f.state.t,dt:f.state.t-prev.state.t,px:Math.hypot(f.view.offsetX-prev.view.offsetX,f.view.offsetY-prev.view.offsetY),scale:f.view.scale/prev.view.scale};});
 report.camera={maxPan:Math.max(...jumps.map(j=>j.px)),largeJumps:jumps.filter(j=>j.px>30),maxScaleChange:Math.max(...jumps.map(j=>Math.abs(j.scale-1)))};
 assert.ok(!report.camera.largeJumps.length,'visible camera discontinuities: '+JSON.stringify(report.camera));
 report.event={before,after};
 await exit();assert.deepEqual((await peek()).state,last);
 report.motionReturn=await snap('compact-post-event-workbench');
 const setTheme=async target=>{
  if(await page.locator('html').getAttribute('data-theme')===target)return;
  const menu=page.getByTestId('btn-tools-menu');
  if(!await page.getByTestId('tools-menu').isVisible())await menu.click();
  await page.getByTestId('btn-theme').click();
  await page.waitForFunction(target=>document.documentElement.dataset.theme===target,target);
  if(await page.getByTestId('tools-menu').isVisible())await menu.click();
  await settle();
 };
 // Close the actual recorded playback before recording the independent still matrix.
 const video=page.video();
 await page.close();await context.close();context=null;
 const videoPath=await video.path();
 report.video={file:path.relative(out,videoPath),sha256:hash(fs.readFileSync(videoPath)),size:fs.statSync(videoPath).size};
 // A second actual browser page uses the same production dist; replay then pause
 // once, preserving the state across all geometry/theme transitions.
 context=await browser.newContext({viewport:{width:1280,height:720},locale:'zh-CN',serviceWorkers:'block'});
 // Reinstall exactly the same passive instrument by saving the function above in
 // the browser context via the original page's init script (see source below).
 // For the matrix we use the same native paint instrumentation in installPaint.
 await context.addInitScript(installPaint);
 page=await context.newPage();
 page.on('pageerror',e=>report.errors.push(e.message));
 page.on('request',req=>{if(/^https?:/.test(req.url())&&!req.url().startsWith(origin+'/'))report.outside.push(req.url());});
 await page.goto(origin+'/PhysForge/?model=mech-block-conveyor');
 await page.getByTestId('preset-select').waitFor();await selectPreset(page,id,true);await settle();
 await visible('btn-play-pause').click();await page.waitForFunction(t=>window.pfM05Peek()?.state.t>=t,spec.event+.65,{timeout:30000});
 await visible('btn-play-pause').click();await settle();
 const frozen=(await peek()).state;
 for(const [w,h] of [[1280,720],[1920,1080],[2560,1440],[3840,2160]]){
  await page.setViewportSize({width:w,height:h});await settle();
  for(const theme of ['chalkboard','projector']){
   await setTheme(theme);assert.deepEqual((await peek()).state,frozen);
   const a=await snap(w+'-'+theme+'-workbench');report.matrix.push(a);
   await enter();assert.deepEqual((await peek()).state,frozen);
   const b=await snap(w+'-'+theme+'-fullscreen');report.matrix.push(b);
   await exit();assert.deepEqual((await peek()).state,frozen);
  }
 }
 assert.equal(report.matrix.length,16);
 // On the same paused physical state test user-owned camera, real layer toggles,
 // explicit reset and fullscreen FBD. Do not substitute an engine-only test.
 await page.setViewportSize({width:1280,height:720});await settle();
 const camera0=await peek(),canvas=page.getByTestId('simulation-canvas'),box=await canvas.boundingBox();
 const x=box.x+box.width*.27,y=box.y+box.height*.28;
 await page.mouse.move(x,y);await page.mouse.wheel(0,-300);await settle();
 const zoom=await peek();assert.ok(zoom.view.scale>camera0.view.scale);
 await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+42,y+28,{steps:6});await page.mouse.up();await settle();
 const pan=await peek();assert.ok(Math.hypot(pan.view.offsetX-zoom.view.offsetX,pan.view.offsetY-zoom.view.offsetY)>25);
 assert.deepEqual(pan.state,frozen);
 await page.getByTestId('btn-reset-view').click();await settle();
 const recovered=await peek();assert.equal(recovered.auto,'true');assert.deepEqual(recovered.state,frozen);
 const blockToggle=page.getByRole('checkbox',{name:'运动物块',exact:true});
 if(!await blockToggle.isVisible())await page.getByText('更多参数与图层',{exact:false}).first().click();
 await blockToggle.uncheck();await settle();const hidden=await peek();assert.equal(hidden.paint.blocks.length,0);
 await blockToggle.check();await settle();assert.equal((await peek()).paint.blocks.length,1);
 const arrows=page.getByRole('checkbox',{name:'速度与摩擦力方向矢量',exact:true});
 await arrows.uncheck();await settle();assert.ok(!(await peek()).paint.texts.some(q=>/^v[₁₂]=/.test(q.t)));
 await arrows.check();await settle();assert.ok((await peek()).paint.texts.some(q=>/^v[₁₂]=/.test(q.t)));
 assert.deepEqual((await peek()).state,frozen);
 await enter();const force=page.getByTestId('btn-stage-fbd');
 const prev=await force.getAttribute('aria-pressed');if(prev!=='true')await force.click();await settle();
 const forceOn=await snap('compact-fbd');assert.equal(await force.getAttribute('aria-pressed'),'true');
 assert.ok(forceOn.paint.fbdShafts.length>=2,'missing actual FBD strokes');
 const phase=forceOn.labels.find(q=>/^(共速锁定|相对滑动)/u.test(q.t));
 assert.ok(phase,'missing phase caption');
 const intersections=[];
 for(const shaft of forceOn.paint.fbdShafts){
   const [a,b]=shaft.points;
   const steps=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)));
   for(let i=0;i<=steps;i++){
     const x=a.x+(b.x-a.x)*i/steps,y=a.y+(b.y-a.y)*i/steps;
     if(x>=phase.l-1&&x<=phase.r+1&&y>=phase.u-1&&y<=phase.b+1){intersections.push(shaft);break;}
   }
 }
 report.fbdPhaseStrokeIntersections=intersections;
 assert.equal(intersections.length,0,'painted FBD shaft crosses phase caption');
 assert.ok(forceOn.paint.velocityShafts.length>=1,'missing actual native velocity strokes');
 const fbdLabels=forceOn.paint.texts.filter(q=>/^(mg|F_N|f₁)\s*=\s/.test(q.t));
 assert.ok(fbdLabels.length>=2,'missing actual FBD labels');
 const nativeCrossings=[];
 for(const shaft of forceOn.paint.velocityShafts){const [a,b]=shaft.points,steps=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)));
  for(const label of fbdLabels){for(let i=0;i<=steps;i++){const x=a.x+(b.x-a.x)*i/steps,y=a.y+(b.y-a.y)*i/steps;if(x>=label.l-3&&x<=label.r+3&&y>=label.u-3&&y<=label.b+3){nativeCrossings.push({shaft,label});break;}}}
 }
 report.fbdLabelVelocityStrokeIntersections=nativeCrossings;
 assert.equal(nativeCrossings.length,0,'FBD caption masks native velocity arrow');
 if(prev!=='true')await force.click();await settle();await exit();
 assert.deepEqual((await peek()).state,frozen);
 report.interaction={zoom:zoom.view,pan:pan.view,recovered:recovered.view,blockLayer:true,vectorLayer:true,forceOn,unchangedState:true};
 if(id==='conveyor-horizontal-startup'){
  // New residual coverage, not a repetition of the T1 transition oracle.
  // The actual SVG ruler must follow the native Canvas camera through automatic pan.
  await selectPreset(page,id,true);await page.waitForFunction(()=>window.pfM05Peek()?.state.t===0);
  const ruler=page.getByTestId('btn-tool-ruler');await ruler.click();await settle();
  const rulerCheck=async label=>{
   const p=await peek(),v=p.view,ppm=.24*Math.min(v.width,v.height)*v.scale;
   const handles=[];
   for(const [i,worldX] of [[0,-1],[1,1]]){
    const h=page.getByTestId('ruler-handle-'+i);
    const cx=Number(await h.getAttribute('cx')),cy=Number(await h.getAttribute('cy'));
    near(cx,.45*v.width+v.offsetX+worldX*ppm,.75,label+' ruler x');
    near(cy,.5*v.height+v.offsetY-.4*ppm,.75,label+' ruler y');
    handles.push({cx,cy});
   }
   const measurement=await page.getByTestId('ruler-measurement').textContent();
   assert.ok(measurement,'missing SVG ruler text');
   assert.match(measurement,/L=2\.000 m/);
   return {view:v,handles,measurement,state:p.state};
  };
  report.residual={rulerInitial:await rulerCheck('initial')};
  await visible('btn-play-pause').click();
  await page.waitForFunction(()=>window.pfM05Peek()?.state.t>=.6);
  await visible('btn-play-pause').click();await settle();
  report.residual.rulerEarly=await rulerCheck('early');
  report.residual.rulerPhoto=await snap('ruler-early-workbench');
  await visible('btn-play-pause').click();
  await page.waitForFunction(()=>window.pfM05Peek()?.state.t>=5,{timeout:20000});
  await visible('btn-play-pause').click();await settle();
  report.residual.rulerLate=await rulerCheck('late automatic pan');
  assert.ok(Math.hypot(report.residual.rulerLate.view.offsetX-report.residual.rulerInitial.view.offsetX,report.residual.rulerLate.view.offsetY-report.residual.rulerInitial.view.offsetY)>100,'automatic pan not exercised');
  const oldRulerState=(await peek()).state;
  const recovery=page.getByTestId('btn-recover-ruler');
  await recovery.waitFor({state:'visible',timeout:5000});
  await recovery.click();await settle();
  assert.deepEqual((await peek()).state,oldRulerState);
  assert.equal(await recovery.count(),0);
  assert.match(await page.getByTestId('ruler-measurement').textContent(),/L=2\.000 m/);
  const handleBoxes=[];
  for(let i=0;i<2;i++){const q=await page.getByTestId('ruler-handle-'+i).boundingBox();assert.ok(q&&q.x>=0&&q.y>=0&&q.x+q.width<=1280&&q.y+q.height<=720,'ruler handle not reachable');handleBoxes.push(q)}
  report.residual.rulerRecovered={photo:await snap('ruler-recovered-workbench'),handleBoxes};
  const p=handleBoxes[1];await page.mouse.move(p.x+p.width/2,p.y+p.height/2);await page.mouse.down();await page.mouse.move(p.x+p.width/2+20,p.y+p.height/2,{steps:5});await page.mouse.up();await settle();
  const measured=await page.getByTestId('ruler-measurement').textContent();assert.ok(measured&&!/L=2\.000 m/.test(measured),'drag must change the recovered measurement');
  assert.deepEqual((await peek()).state,oldRulerState);
  report.residual.rulerDragged={measurement:measured,photo:await snap('ruler-recovered-dragged-workbench')};
  await ruler.click();await settle();
  report.residual.longRun=await snap('long-run-workbench');
  near(report.residual.longRun.state.xBlock,4*report.residual.longRun.state.t-8/2.45,1e-6,'late x');
  await enter();report.residual.longRunFull=await snap('long-run-fullscreen');await exit();
  await selectPreset(page,id,true);await settle();
  const length=page.getByTestId('param-slider-carrierLengthM');
  if(!await length.isVisible())await page.locator('details').filter({has:length}).locator('summary').click();
  await length.fill('2');await page.waitForFunction(()=>window.pfM05Peek()?.state.t===0);
  await visible('btn-play-pause').click();
  await page.waitForFunction(()=>window.pfM05Peek()?.state.terminal===1,null,{timeout:10000});
  await page.waitForFunction(()=>document.querySelector('[data-testid="topbar"] [data-testid="btn-play-pause"]')?.getAttribute('aria-label')==='运行');
  await settle();
  const terminal=await snap('finite-edge-workbench');near(terminal.state.t,Math.sqrt(2/2.45),1e-7,'edge time');near(terminal.state.xBlock,1,1e-8,'edge position');
  assert.ok(terminal.labels.some(q=>q.t.startsWith('边界')));
  assert.ok(terminal.labels.some(q=>q.t.startsWith('有限传送带')));
  await page.getByTestId('btn-step').click();await settle();assert.deepEqual((await peek()).state,terminal.state);
  await enter();const terminalFull=await snap('finite-edge-fullscreen');assert.deepEqual(terminalFull.state,terminal.state);await exit();
  report.residual.terminal=terminal;report.residual.terminalFull=terminalFull;
 }
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.outside,[]);
 report.status='CAPTURED_PHYSICS_TRANSITION_MATRIX_NOT_VISUALLY_SIGNED';
}finally{
 fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2)+'\n');
 await context?.close();await browser?.close();await new Promise(resolve=>server.close(resolve));
}
