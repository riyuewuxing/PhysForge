import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {startDistServer,launchBrowser,selectPreset} from './visual-audit.mjs';
const models={
 m04:{id:'mech-projectile-coupling',ds:'projectile',frame:'projectile-comoving',presets:['flat-throw-onto-37deg','semicircle-trough-hit','oblique-safety-envelope','oblique-escape-rim']},
 m01:{id:'mech-kinematics-chase',ds:'chase',frame:'car-a',presets:['brake-safe-margin','catchup-acceleration','both-braking-lock']},
 m02:{id:'mech-dynamic-equilibrium',ds:'equilibrium',frame:'support-origin',presets:['dead-knot-triangle','active-pulley-symmetry','similar-triangle-support','hemisphere-suspended-rope','hinged-rod-compression-tension','fixed-rod-support-moment']},
 m08:{id:'mech-spring-separation',ds:'spring',frame:'block1-frame',presets:['horizontal-natural-length-sep','incline-spring-sep','external-pull-early-sep','spring-recontact','spring-zero-tangent','spring-initial-release']}
};
const key=process.argv[2],config=models[key];assert.ok(config,'only integrated M01/M02/M04/M08');
const out=path.resolve('artifacts/chat-integrated-controls',key),dist='apps/web/dist';
fs.mkdirSync(out,{recursive:true});
const hash=b=>createHash('sha256').update(b).digest('hex');
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const build=JSON.parse(fs.readFileSync(dist+'/t02-build-provenance.json','utf8'));
assert.equal(build.source,source);assert.equal(String(build.run),String(process.env.GITHUB_RUN_ID));
const changed=execFileSync('git',['diff','--name-only',build.source,source],{encoding:'utf8'}).trim().split('\n').filter(Boolean);
assert.deepEqual(changed,[]);
const walk=p=>fs.readdirSync(p,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
 const f=path.join(p,e.name);return e.isDirectory()?walk(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),hash(fs.readFileSync(f))]];
});
assert.equal(build.distSha256,hash(JSON.stringify(walk(dist))));
assert.equal(build.indexSha256,hash(fs.readFileSync(dist+'/index.html')));
const report={key,config,build,source,changed,cases:[],status:'NOT_SIGNED'};
const {server,origin}=await startDistServer();let browser;
const near=(a,b,tol,msg)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=tol,msg+' '+JSON.stringify({a,b,tol}));
try{
 browser=await launchBrowser();report.browser=browser.version();
 for(const [index,id] of config.presets.entries()){
   const dir=path.join(out,id);fs.mkdirSync(dir,{recursive:true});
   const c={id,photos:{},errors:[],outside:[],checks:{},status:'OPEN'};report.cases.push(c);
   let context,page;
   try{
     context=await browser.newContext({viewport:{width:1280,height:720},locale:'zh-CN',serviceWorkers:'block'});
     // Observe the actual reference-frame badge drawn by the production canvas.
     await context.addInitScript(()=>{
       const orig=CanvasRenderingContext2D.prototype.fillText;
       CanvasRenderingContext2D.prototype.fillText=function(t,...args){
         if(this.canvas.dataset.testid==='simulation-canvas'){
           if(String(t).startsWith('随动参考系锁定:'))window.pfActualFrameBadge=String(t);
           if(/^(β|θ|x₀|v₀)=/.test(String(t)))window.pfHandlePaint={text:String(t),x:args[0],y:args[1],font:this.font,width:this.measureText(String(t)).width};
         }
         return orig.call(this,t,...args);
       };
     });
     page=await context.newPage();
     page.on('pageerror',e=>c.errors.push(e.message));
     page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))c.outside.push(r.url())});
     const canvas=page.getByTestId('simulation-canvas'),transport=page.getByTestId('topbar-transport'),scope=page.getByTestId('uplot-container');
     const state=()=>page.evaluate(ds=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset[ds+'Rendered']||'null'),config.ds);
     const waitT=(t,exact=true)=>page.waitForFunction(({ds,t,exact})=>{
       const s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset[ds+'Rendered']||'null');
       return s&&(exact?Math.abs(s.t-t)<1e-9:s.t>=t);
     },{ds:config.ds,t,exact},{timeout:8000});
     const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
     const photo=async name=>{c.photos[name]=hash(await page.screenshot({path:path.join(dir,name)}))};
     const view=()=>page.evaluate(ds=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset[ds+'Viewport']||'null'),config.ds);
     const chart=()=>scope.evaluate(n=>({count:Number(n.dataset.sampleCount),t:Number(n.dataset.lastSampleT),a:n.dataset.plotChannelA,b:n.dataset.plotChannelB}));
     const syncChart=async(t,count)=>{
       await page.waitForFunction(({t,count})=>{
         const n=document.querySelector('[data-testid=uplot-container]');
         return n&&Math.abs(Number(n.dataset.lastSampleT)-t)<1e-9&&Number(n.dataset.sampleCount)===count;
       },{t,count},{timeout:2000});
       if(config.panel){
         const p=page.getByTestId(config.panel);
         await page.waitForFunction(({panel,t})=>Math.abs(Number(document.querySelector('[data-testid="'+panel+'"]')?.dataset.sampleTime)-t)<1e-9,{panel:config.panel,t},{timeout:2000});
         assert.ok((await p.textContent())?.length>20,'empty actual readouts');
       }
       return chart();
     };
     await page.goto(origin+'/PhysForge/?model='+config.id);
     await page.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,config.id);
     await page.getByTestId('preset-select').waitFor();await selectPreset(page,id,true);await waitT(0);await settle();
     const initial=await state();c.initial=initial;
     const dock=page.getByTestId('floating-scope-dock');
     if(!await scope.isVisible()){
       const expand=page.getByTestId('btn-expand-oscilloscope');
       if(await expand.isVisible())await expand.click();
     }
     await scope.waitFor({state:'attached'});
     c.checks.initialChart=await syncChart(0,1);
     // Real user-facing Step. Every nonterminal preset here can advance
     // by precisely 4 fixed substeps, without starting real-time playback.
     await transport.getByTestId('btn-step').click();await waitT(1/60);
     c.checks.firstStep={state:await state(),chart:await syncChart(1/60,2)};
     await transport.getByTestId('btn-step').click();await waitT(2/60);
     c.checks.secondStep={state:await state(),chart:await syncChart(2/60,3)};
     const stepped=await state();
     await page.waitForTimeout(120);assert.deepEqual(await state(),stepped,'paused single step continued');
     c.checks.pausedStep=true;
     await photo('two-steps.png');
     // Use a small real playback interval before any finite terminal event.
     // Observe the actual ratio from measured wall-clock duration, not a timer
     // advanced by the audit itself.
     const speed=page.getByLabel('播放倍速',{exact:true});
     const run=transport.getByTestId('btn-play-pause');
     const reset=async()=>{await transport.getByTestId('btn-reset').click();await waitT(0);await settle();assert.deepEqual(await state(),initial);await syncChart(0,1)};
     const sampleSpeed=async value=>{
       await reset();await speed.selectOption(String(value));assert.equal(await speed.inputValue(),String(value));
       const start=await page.evaluate(()=>performance.now());
       await run.click();await page.waitForTimeout(key==='m04'?200:360);await run.click();await settle();
       const end=await page.evaluate(()=>performance.now()),s=await state();
       assert.ok(s.t>0&&s.t<(key==='m04'?.48:.75)&&!s.terminal,'unexpected early terminal or missing motion');
       await page.waitForTimeout(100);assert.deepEqual(await state(),s,'pause did not freeze');
       return {speed:value,t:s.t,wallSeconds:(end-start)/1000,rate:s.t/((end-start)/1000),state:s};
     };
     c.checks.half=await sampleSpeed(.5);c.checks.normal=await sampleSpeed(1);
     const ratio=c.checks.half.rate/c.checks.normal.rate;
     assert.ok(ratio>.25&&ratio<.78,'observed playback rate ratio '+ratio);
     c.checks.rateRatio=ratio;await speed.selectOption('1');
     const groundState=await state(),groundView=await view();
     const ruler=page.getByTestId('btn-tool-ruler'),protractor=page.getByTestId('btn-tool-protractor');
     const overlay=page.getByTestId('ruler-toolbox-overlay');
     const expectedRuler=key==='m01'?'Δx=2.000 m · 竖向示意':'L=2.000 m (Δx=2.00, Δy=0.00)';
     const expectedAngle=key==='m01'?'图示角 45.0°':'45.0°';
     const checkMeasure=async(tool,pts)=>{
       const v=await view(),ppm=.24*Math.min(v.width,v.height)*v.scale;
       const handles=overlay.locator('circle.pointer-events-auto');
       assert.equal(await handles.count(),pts.length);
       const positions=[];
       for(let i=0;i<pts.length;i++){
         const node=handles.nth(i),cx=Number(await node.getAttribute('cx')),cy=Number(await node.getAttribute('cy'));
         near(cx,.45*v.width+v.offsetX+pts[i][0]*ppm,.75,tool+' world x '+i);
         near(cy,.5*v.height+v.offsetY-pts[i][1]*ppm,.75,tool+' world y '+i);
         positions.push({cx,cy});
       }
       const label=await page.getByTestId(tool+'-measurement').textContent();
       assert.equal(label,tool==='ruler'?expectedRuler:expectedAngle);
       return {view:v,positions,label};
     };
     const rulerWorld=[[-1,.4],[1,.4]],angleWorld=[[1.2,0],[0,0],[.9,.9]];
     await ruler.click();await settle();
     c.checks.rulerGround=await checkMeasure('ruler',rulerWorld);
     await protractor.click();await settle();
     c.checks.angleGround=await checkMeasure('protractor',angleWorld);
     await ruler.click();await settle();
     assert.deepEqual(await state(),groundState,'measurement tool changed physics');
     await page.getByTestId('btn-tools-menu').click();
     const select=page.getByTestId('select-reference-frame');
     await page.evaluate(()=>{window.pfActualFrameBadge=null});
     await select.selectOption(config.frame);
     await page.getByTestId('btn-tools-menu').click();await settle();
     assert.deepEqual(await state(),groundState,'frame switch changed physics');
     const badge=await page.evaluate(()=>window.pfActualFrameBadge);
     assert.ok(badge?.includes('随动参考系锁定:'),'no actual reference badge');
     const followView=await view();
     near(followView.scale,groundView.scale,1e-9,'follow entry scale jump');
     near(followView.offsetX,groundView.offsetX,.01,'follow entry x jump');
     near(followView.offsetY,groundView.offsetY,.01,'follow entry y jump');
     const physicalOrigin=s=>{
       if(key==='m01')return {x:s.xA,y:0};
       if(key==='m04')return {x:s.x,y:s.y};
       // M02's pivot is parameter-defined and fixed throughout playback.
       // This checks the displacement of that fixed point, not its absolute coordinate.
       if(key==='m02')return {x:0,y:0};
       const a=s.inclineDeg*Math.PI/180;
       return {x:s.s1*Math.cos(a)-.12*Math.sin(a),y:s.s1*Math.sin(a)+.12*Math.cos(a)};
     };
     const originAtEntry=physicalOrigin(groundState);
     c.checks.reference={frame:config.frame,badge,groundView,followView,state:await state(),originAtEntry};
     await photo('reference-follow.png');
     // A real user step in the selected frame: tracked physical point must
     // retain its actual screen position, not merely a zeroed camera readout.
     await transport.getByTestId('btn-step').click();await waitT(groundState.t+1/60);await settle();
     const followState=await state(),movedView=await view(),originAfter=physicalOrigin(followState);
     const ppm=.24*Math.min(followView.width,followView.height)*followView.scale;
     near(movedView.scale,followView.scale,1e-9,'follow step scale jump');
     near(movedView.offsetX+ppm*originAfter.x,followView.offsetX+ppm*originAtEntry.x,.02,'tracked point x drift');
     near(movedView.offsetY-ppm*originAfter.y,followView.offsetY-ppm*originAtEntry.y,.02,'tracked point y drift');
     c.checks.followStep={state:followState,view:movedView,originAfter,ppm};
     await photo('reference-follow-step.png');
     c.checks.rulerFollow=await checkMeasure('ruler',rulerWorld);
     await photo('measurement-ruler-follow.png');
     await protractor.click();await settle();c.checks.angleFollow=await checkMeasure('protractor',angleWorld);
     await photo('measurement-angle-follow.png');
     assert.deepEqual(await state(),followState,'measurement in follow changed physics');
     await page.getByTestId('btn-tools-menu').click();await select.selectOption('ground');await page.getByTestId('btn-tools-menu').click();await settle();
     assert.deepEqual(await state(),followState,'ground return changed physics');
     c.checks.groundRestored={state:await state(),view:await view()};
     c.checks.angleGroundRestored=await checkMeasure('protractor',angleWorld);
     await protractor.click();await settle();
     await photo('reference-ground.png');
     await reset();c.checks.reset={state:await state(),chart:await chart()};
     if(index===0&&key==='m04'){
       // M04 launch vector is intentionally hover-only. Verify a real mouse
       // hover at the independently derived world endpoint, at both sizes.
       await page.getByTestId('btn-fullscreen-speech').click();await settle();
       const hoverAt=async offset=>{
         const v=await view(),q=await state(),rect=await canvas.boundingBox();
         assert.equal(q.t,0);assert.ok(rect);
         const xmax=2*q.speed*q.speed*Math.tan(37*Math.PI/180)/9.8;
         const ymin=-xmax*Math.tan(37*Math.PI/180),span0=Math.max(xmax,-ymin);
         const span=Math.max(.05,(xmax+.32*span0)/1.30,(-ymin+.34*span0)/1.33);
         const ppm=.24*Math.min(v.width,v.height)*v.scale;
         const anchor={x:rect.x+.45*v.width+v.offsetX+.13*span*ppm,y:rect.y+.5*v.height+v.offsetY};
         await page.mouse.move(1,1);await settle();
         await page.evaluate(()=>{window.pfHandlePaint=null});
         await page.mouse.move(anchor.x+offset,anchor.y);await settle();
         assert.equal(await canvas.evaluate(el=>el.style.cursor),'pointer','actual launch hover miss');
         const paint=await page.evaluate(()=>window.pfHandlePaint);
         assert.ok(paint?.text===`v₀=${q.speed.toFixed(1)} m/s`,JSON.stringify(paint));
         assert.deepEqual(await state(),initial,'hover changed physics');
         return {anchor,paint,view:v,offset};
       };
       const low=await hoverAt(0);assert.ok(low.paint.font.includes('12px'));
       await photo('1280-handle-hover.png');
       await page.setViewportSize({width:3840,height:2160});await settle();
       const high=await hoverAt(20);assert.equal(high.view.width,3840);assert.equal(high.view.height,2160);
       assert.ok(high.paint.font.includes('36px'),'4K hover label too small');
       await photo('4k-handle-hover.png');c.checks.classroomHandle={low,high};
       await page.mouse.move(1,1);await settle();
       await page.getByTestId('btn-exit-fullscreen-speech').click();await page.setViewportSize({width:1280,height:720});await settle();
     }
     if(index===0&&key!=='m01'&&key!=='m04'){
       await page.getByTestId('btn-fullscreen-speech').click();await settle();
       const paint=()=>page.evaluate(()=>window.pfHandlePaint);
       const low=await paint();assert.ok(low?.font.includes('11px'),'missing baseline actual handle paint');
       await page.setViewportSize({width:3840,height:2160});await settle();
       const high=await paint(),v=await view();assert.equal(v.width,3840);assert.equal(v.height,2160);
       assert.ok(high?.font.includes('33px'),'4K idle handle font '+JSON.stringify(high));
       const rect=await canvas.boundingBox();assert.ok(rect);
       const anchor=key==='m08'?{x:high.x+high.width/2,y:high.y+36}:{x:high.x-30,y:high.y-12};
       // Actual pointer is beyond the old 14px radius but within the scaled hit radius.
       await page.mouse.move(rect.x+anchor.x+20,rect.y+anchor.y);await settle();
       const hover=await paint();assert.ok(hover?.font.includes('36px'),'4K actual hover paint '+JSON.stringify(hover));
       assert.deepEqual(await state(),initial,'hover changed physical state');
       await photo('4k-handle-hover.png');
       await page.mouse.move(rect.x+v.width*.48,rect.y+v.height*.85);await settle();
       await photo('4k-handle-idle.png');c.checks.classroomHandle={low,high,hover,anchor};
       await page.getByTestId('btn-exit-fullscreen-speech').click();await page.setViewportSize({width:1280,height:720});await settle();
     }
     // A single compact high-DPR representative per model; not a claim of
     // physical iPad/GPU/whole cartesian coverage.
     if(index===0||key==='m04'){
       const compactHeight=key==='m04'&&index%2===1?576:768;
       await context.close();context=await browser.newContext({viewport:{width:1024,height:compactHeight},deviceScaleFactor:2,locale:'zh-CN',serviceWorkers:'block'});
       page=await context.newPage();
       page.on('pageerror',e=>c.errors.push(e.message));
       page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))c.outside.push(r.url())});
       await page.goto(origin+'/PhysForge/?model='+config.id);
       await page.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,config.id);
       await page.getByTestId('preset-select').waitFor();await selectPreset(page,id,true);await waitT(0);await settle();
       c.checks.compact={viewport:[1024,compactHeight],dpr:await page.evaluate(()=>devicePixelRatio),initial:await state()};
       await photo('compact-dpr2-workbench.png');
       await page.getByTestId('btn-fullscreen-speech').click();await settle();
       assert.deepEqual(await state(),c.checks.compact.initial);
       await photo('compact-dpr2-fullscreen.png');
       await page.getByTestId('btn-exit-fullscreen-speech').click();await settle();
       assert.deepEqual(await state(),c.checks.compact.initial);
     }
     assert.deepEqual(c.errors,[]);assert.deepEqual(c.outside,[]);
     c.status='FOCUSED_SHARED_CONTROL_PASS_NOT_STRICT';
   }catch(e){
     c.failure=String(e?.stack||e);
     if(page&&!page.isClosed())try{c.photos['failure.png']=hash(await page.screenshot({path:path.join(dir,'failure.png'),timeout:3000}));}catch{}
   }finally{await context?.close();fs.writeFileSync(path.join(dir,'report.json'),JSON.stringify(c,null,2)+'\n');}
 }
 assert.equal(report.cases.length,config.presets.length);
 assert.equal(report.cases.filter(c=>c.status!=='FOCUSED_SHARED_CONTROL_PASS_NOT_STRICT').length,0,JSON.stringify(report.cases.filter(c=>c.failure).map(c=>({id:c.id,failure:c.failure}))));
 report.status='ALL_TARGETED_CONTROLS_PASS_NOT_STRICT';
}finally{
 fs.writeFileSync(path.join(out,'summary.json'),JSON.stringify(report,null,2)+'\n');await browser?.close();await new Promise(r=>server.close(r));
}
