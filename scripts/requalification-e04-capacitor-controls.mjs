import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const model='em-induction-double-rod';
const preset='single-rod-capacitor';
const productSha='3ea46442ecb579a0262b42d69b08e36597198d95';
const expectedDistSha='8aae035198d09b0d69e3ff2d69506328db2e5bb49ef431448fa98e869a4625eb';
const expectedIndexSha='4d0cd280f870135415b84003dde9375b6f7c798ca3c0710eb826dfbafaba13dd';
const dist='apps/web/dist';
const out='artifacts/requalification-e04-capacitor-controls';
const digest=b=>createHash('sha256').update(b).digest('hex');
const git=args=>execFileSync('git',args,{encoding:'utf8'}).trim();
const source=git(['rev-parse','HEAD']);
const walk=p=>fs.readdirSync(p,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
  const f=path.join(p,e.name);
  return e.isDirectory()?walk(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),digest(fs.readFileSync(f))]];
});
const build=JSON.parse(fs.readFileSync(dist+'/t02-build-provenance.json','utf8'));
assert.equal(build.distSha256,digest(JSON.stringify(walk(dist))));
assert.equal(build.indexSha256,digest(fs.readFileSync(dist+'/index.html')));
assert.equal(build.source,productSha,'Use the exact previously-qualified capacitor product source');
assert.equal(build.distSha256,expectedDistSha,'Archived product dist must retain exact expected bytes');
assert.equal(build.indexSha256,expectedIndexSha,'Archived product index must retain exact expected bytes');
assert.equal(git(['merge-base',build.source,source]),build.source,'Current test-only source must descend from the product build');
const changedPaths=git(['diff','--name-only',build.source,source]).split('\n').filter(Boolean);
assert.ok(changedPaths.every(p=>/^(scripts\/|docs\/|\.github\/workflows\/)/.test(p)),
  'Control test source may not include production/shared changes: '+JSON.stringify(changedPaths));
fs.mkdirSync(out,{recursive:true});
const report={
  source,productSha,preset,build,browser:null,
  scope:'Only missing single-rod capacitor F controls: ground↔rod-1 reference-frame follow, actual hybrid 3D path, independent oscilloscope-channel selection. Does not rerun or replace earlier A/B/C/D evidence, responsive matrix, analytics, keyframes, or video.',
  applicableBoundary:{
    referenceFrame:'Applicable: actual UI selector data-testid=select-reference-frame option rod1; canvas data-induction-view and rendered rod screen-position witness.',
    spatial3D:'Applicable: plugin renderMode hybrid and actual E04 planar flagship scene exists; verify live WebGL canvas and data-induction-spatial-bounds from meshes.',
    scope:'Applicable: single capacitor telemetry includes v1, v2, current, kineticEnergy and jouleHeat; A/B buttons must update independently with separate unit axes.',
    storyDeck:'Not applicable to this row: e04-double-rod-energy explicitly selects rodMode=double and resistor load; no single-rod-capacitor StoryDeck path.'
  },
  status:'NOT_RUN',referenceFrame:null,spatial3D:null,scopeInteraction:null,
  screenshots:[],errors:[],consoleErrors:[],externalRequests:[]
};
let browser,server;
const addShot=async(page,name)=>{
  const file=name+'.png',full=path.join(out,file);
  const bytes=await page.screenshot({path:full});
  const item={file,sha256:digest(bytes),bytes:bytes.length,source:'Playwright page screenshot, composited browser page including any DOM overlays; not a raw Canvas or RGBA dump.'};
  report.screenshots.push(item);return item;
};
try{
  const started=await startDistServer();server=started.server;const origin=started.origin;
  browser=await launchBrowser();report.browser=browser.version();
  const page=await browser.newPage({viewport:{width:1280,height:720},locale:'zh-CN',serviceWorkers:'block'});
  page.setDefaultTimeout(18000);
  await page.addInitScript(()=>{
    const proto=CanvasRenderingContext2D.prototype;
    const original=proto.roundRect;
    if(typeof original!=='function')throw new Error('Canvas roundRect instrumentation unavailable');
    window.__pfE04Control={phase:'setup',rects:[],serial:0,rgba:null};
    proto.roundRect=function(x,y,w,h,...radii){
      const canvas=this.canvas;
      if(canvas?.dataset?.testid==='simulation-canvas'&&Number.isFinite(w)&&Number.isFinite(h)){
        const tr=this.getTransform(),rect=canvas.getBoundingClientRect();
        const corners=[[x,y],[x+w,y],[x,y+h],[x+w,y+h]].map(([a,b])=>[
          tr.a*a+tr.c*b+tr.e,tr.b*a+tr.d*b+tr.f
        ]);
        const xs=corners.map(q=>q[0]),ys=corners.map(q=>q[1]);
        const pxw=(Math.max(...xs)-Math.min(...xs))*rect.width/canvas.width;
        const pxh=(Math.max(...ys)-Math.min(...ys))*rect.height/canvas.height;
        if(pxw>2&&pxw<rect.width*.18&&pxh>55&&pxh>pxw*3){
          const control=window.__pfE04Control;
          control.rects.push({
            phase:control.phase,sequence:++control.serial,wallMs:performance.now(),
            screenX:rect.left+(Math.min(...xs)+Math.max(...xs))*.5*rect.width/canvas.width,
            screenY:rect.top+(Math.min(...ys)+Math.max(...ys))*.5*rect.height/canvas.height,
            widthCss:pxw,heightCss:pxh
          });
          if(control.rects.length>6000)control.rects.splice(0,2000);
        }
      }
      return original.call(this,x,y,w,h,...radii);
    };
  });
  page.on('pageerror',e=>report.errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')report.consoleErrors.push(m.text());});
  page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))report.externalRequests.push(r.url());});
  await page.goto(origin+'/PhysForge/?model='+model);
  await page.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m&&document.querySelector('[data-testid=preset-select]'),model,{timeout:15000});
  const selector=page.getByTestId('preset-select');
  await selector.selectOption(preset);
  assert.equal(await selector.inputValue(),preset);
  const canvas=page.getByTestId('simulation-canvas');
  const read=async()=>JSON.parse(await canvas.getAttribute('data-induction-rendered')||'null');
  const view=async()=>JSON.parse(await canvas.getAttribute('data-induction-view')||'null');
  const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
  await page.waitForFunction(()=>{const c=document.querySelector('[data-testid=simulation-canvas]');const s=JSON.parse(c?.dataset.inductionRendered||'null');return s?.rodMode==='single'&&s?.v1===4&&s?.magneticB===2&&s?.railWidth===1&&s?.t===0;},undefined,{timeout:10000});
  let baseline=await read();
  assert.equal(baseline.rodMode,'single');assert.equal(baseline.magneticB,2);assert.equal(baseline.railWidth,1);assert.equal(baseline.t,0);
  await settle();

  const toolMenuButton=page.getByTestId('btn-tools-menu');
  await toolMenuButton.click();
  await page.waitForFunction(()=>document.querySelector('[data-testid=tools-menu]')?.getAttribute('data-testid')==='tools-menu',undefined,{timeout:8000});
  const frameSelect=page.getByTestId('select-reference-frame');
  assert.equal(await frameSelect.count(),1,'applicable reference-frame selector exists');
  const options=await frameSelect.locator('option').evaluateAll(xs=>xs.map(x=>({value:x.value,label:x.textContent})));
  assert.ok(options.some(x=>x.value==='ground'));
  assert.ok(options.some(x=>x.value==='rod1'&&/杆 1 随动参考系/.test(x.label||'')));
  const groundSelectorValue=await frameSelect.inputValue();
  assert.equal(groundSelectorValue,'ground');
  await toolMenuButton.click();
  await page.waitForFunction(()=>!document.querySelector('[data-testid=tools-menu]'),undefined,{timeout:8000});
  await page.getByTestId('btn-reset-view').click();
  await page.waitForFunction(()=>document.querySelector('[data-testid=viewport-zoom-badge]')?.textContent?.trim()==='100%',undefined,{timeout:8000});
  await settle();
  const groundView0=await view();
  const rectAt=async phase=>page.evaluate(phase=>{
    const c=window.__pfE04Control;
    const arr=c.rects.filter(r=>r.phase===phase);
    if(!arr.length)return {count:0,candidates:[]};
    const objects=arr.map(r=>({...r,area:r.widthCss*r.heightCss}));
    const winner=objects.reduce((a,b)=>b.area>a.area?b:a);
    return {count:objects.length,rodCenterScreenX:round(winner.screenX,3),chosen: {
      wallMs:round(winner.wallMs,3),widthCss:round(winner.widthCss,3),heightCss:round(winner.heightCss,3),area:round(winner.area,3)
    },rangeScreenX:{min:round(Math.min(...objects.map(x=>x.screenX)),3),max:round(Math.max(...objects.map(x=>x.screenX)),3)},
    candidates:objects.sort((a,b)=>b.area-a.area).slice(0,8).map(r=>({x:round(r.screenX,3),w:round(r.widthCss,3),h:round(r.heightCss,3),area:round(r.area,3)}))};
    function round(n,d){const f=10**d;return Math.round(n*f)/f;}
  },phase);
  await page.evaluate(()=>window.__pfE04Control.phase='ground-follow-run');
  await page.getByTestId('btn-play-pause').click();
  await page.waitForFunction(()=>Number(JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.inductionRendered||'null')?.t)>=0.45,undefined,{timeout:10000});
  await page.getByTestId('btn-play-pause').click();
  await page.waitForFunction(()=>document.querySelector('[data-testid=btn-play-pause]')?.getAttribute('aria-label')==='运行',undefined,{timeout:8000});
  await settle();
  const beforeFrame=await read();
  assert.ok(beforeFrame.t>=0.45);
  const groundView=await view();
  const groundRod=await rectAt('ground-follow-run');
  assert.ok(groundRod.count>0,'Actual tall conductor draw rectangles must be observed on the Canvas');
  await addShot(page,'04-reference-ground-paused');
  const scopeDock=page.getByTestId('floating-scope-dock');
  const channelA=page.getByTestId('scope-channel-a');
  const channelB=page.getByTestId('scope-channel-b');
  assert.equal(await scopeDock.getAttribute('data-scope-units'),'separate','I/A and v/(m/s) require distinct vertical axes');
  const scopeSnapshot=async()=>({
    channelA:await channelA.getAttribute('data-channel-key'),
    titleA:await channelA.getAttribute('title'),
    textA:(await channelA.innerText()).trim(),
    colorA:await channelA.evaluate(el=>getComputedStyle(el).borderColor),
    channelB:await channelB.getAttribute('data-channel-key'),
    titleB:await channelB.getAttribute('title'),
    textB:(await channelB.innerText()).trim(),
    colorB:await channelB.evaluate(el=>getComputedStyle(el).borderColor),
    axes:await scopeDock.getAttribute('data-scope-units')
  });
  const defaultScope=await scopeSnapshot();
  assert.equal(defaultScope.channelA,'current');
  assert.equal(defaultScope.channelB,'v1');
  assert.match(defaultScope.titleA,/A/);
  assert.match(defaultScope.titleB,/m\/s/);
  assert.notEqual(defaultScope.colorA,defaultScope.colorB,'independent physical channels have distinct colors');
  await addShot(page,'01-scope-default-current-and-v1');

  const stateBeforeScope=await read();
  await channelA.click();
  await page.waitForFunction(()=>document.querySelector('[data-testid=scope-channel-a]')?.dataset.channelKey==='kineticEnergy');
  const afterA=await scopeSnapshot();
  assert.equal(afterA.channelA,'kineticEnergy');
  assert.equal(afterA.channelB,'v1','Changing channel A must not change channel B');
  assert.match(afterA.titleA,/J/);
  assert.equal(afterA.axes,'separate');
  assert.deepEqual(await read(),stateBeforeScope,'channel A selection cannot change physical state');
  await addShot(page,'02-scope-A-kinetic-energy-B-v1');

  await channelB.click();
  await page.waitForFunction(()=>document.querySelector('[data-testid=scope-channel-b]')?.dataset.channelKey==='v2');
  const afterB=await scopeSnapshot();
  assert.equal(afterB.channelA,'kineticEnergy','Changing channel B must not change channel A');
  assert.equal(afterB.channelB,'v2');
  assert.match(afterB.titleB,/m\/s/);
  assert.equal(afterB.axes,'separate');
  assert.deepEqual(await read(),stateBeforeScope,'channel B selection cannot change physical state');
  await addShot(page,'03-scope-A-kinetic-energy-B-v2');
  report.scopeInteraction={default:defaultScope,afterChannelA:afterA,afterChannelB:afterB,
    independentSelections:true,unitAxesStayedSeparate:true,physicalStateUnchanged:true};

  await page.evaluate(()=>{
    const c=document.querySelector('[data-testid=simulation-canvas]');
    const ctx=c?.getContext('2d');
    if(!ctx)throw new Error('2D Canvas backing buffer unavailable');
    const data=ctx.getImageData(0,0,c.width,c.height).data;
    window.__pfE04Control.rgba=new Uint8ClampedArray(data);
  });
  await toolMenuButton.click();
  await page.waitForFunction(()=>Boolean(document.querySelector('[data-testid=tools-menu]')),undefined,{timeout:8000});
  await frameSelect.selectOption('rod1');
  await page.waitForFunction(()=>document.querySelector('[data-testid=select-reference-frame]')?.value==='rod1');
  const rodSelectorValue=await frameSelect.inputValue();
  await settle();
  const stateAtRodFrame=await read();
  assert.deepEqual(stateAtRodFrame,beforeFrame,'Changing observation frame must not alter physical state');
  const rodView0=await view();
  assert.ok(rodView0&&groundView&&JSON.stringify(rodView0)!==JSON.stringify(groundView),'rod-1 view must produce its own rendered viewport transform');
  const rgbaFrameDiff=await page.evaluate(()=>{
    const c=document.querySelector('[data-testid=simulation-canvas]'),ctx=c?.getContext('2d'),base=window.__pfE04Control.rgba;
    if(!ctx||!base||base.length!==c.width*c.height*4)throw new Error('Reference-frame raw RGBA baseline is missing');
    const data=ctx.getImageData(0,0,c.width,c.height).data;let changed=0;
    for(let i=0;i<data.length;i+=4)if(data[i]!==base[i]||data[i+1]!==base[i+1]||data[i+2]!==base[i+2]||data[i+3]!==base[i+3])changed++;
    return {canvasWidth:c.width,canvasHeight:c.height,changedRgbaPixels:changed};
  });
  assert.ok(rgbaFrameDiff.changedRgbaPixels>0,'Selecting rod-1 frame must change actual backing Canvas RGBA');
  await addShot(page,'05-reference-rod1-paused');
  await toolMenuButton.click();
  await page.waitForFunction(()=>!document.querySelector('[data-testid=tools-menu]'),undefined,{timeout:8000});
  report.referenceFrame={groundSelectorValue,rodSelectorValue,
    physicalStateUnchanged:true,groundView:groundView,rod1View:rodView0,actualCanvasChangedPixels:rgbaFrameDiff.changedRgbaPixels,
    beforeRunRodDrawObservation:groundRod,followRun:null,screenshots:['04-reference-ground-paused.png','05-reference-rod1-paused.png']};

  const followStart=await read();
  await page.evaluate(()=>window.__pfE04Control.phase='rod1-follow-start');
  await settle();
  const rodStartMeasured=await rectAt('rod1-follow-start');
  await page.evaluate(()=>window.__pfE04Control.phase='rod1-follow-running');
  await page.getByTestId('btn-play-pause').click();
  await page.waitForFunction(t=>Number(JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.inductionRendered||'null')?.t)>=t,followStart.t+0.45,{timeout:10000});
  await page.getByTestId('btn-play-pause').click();
  await page.waitForFunction(()=>document.querySelector('[data-testid=btn-play-pause]')?.getAttribute('aria-label')==='运行',undefined,{timeout:8000});
  await page.evaluate(()=>window.__pfE04Control.phase='rod1-follow-end');
  await settle();
  const followEnd=await read();
  const endRod=await rectAt('rod1-follow-end');
  const runRods=await rectAt('rod1-follow-running');
  assert.ok(followEnd.t-followStart.t>=0.45,'rod-frame witness must cover a real simulation interval');
  assert.ok(followEnd.x1-followStart.x1>0.5,'rod 1 must physically advance during follow witness');
  assert.ok(rodStartMeasured.count>0&&endRod.count>0&&runRods.count>=8,'need repeated actual rod drawing samples during follow interval');
  const screenDrift=Math.max(runRods.rangeScreenX.max-runRods.rangeScreenX.min,Math.abs(endRod.rodCenterScreenX-rodStartMeasured.rodCenterScreenX));
  assert.ok(screenDrift<=2.0,'rod 1 must remain visually anchored in its following reference frame (max CSS-pixel drift '+screenDrift+')');
  await addShot(page,'06-reference-rod1-follow-running');
  report.referenceFrame.followRun={startState:followStart,endState:followEnd,simulationDurationS:followEnd.t-followStart.t,
    rod1WorldDisplacementM:followEnd.x1-followStart.x1,startRodScreen:rodStartMeasured,endRodScreen:endRod,
    renderedRodDrawSamples:runRods.count,rodScreenRangeDuringRun:runRods.rangeScreenX,
    maxScreenDriftCssPx:screenDrift,wallClockRangeMs:[runRods.candidates[0]?.wallMs??null,runRods.candidates.at(-1)?.wallMs??null]};
  await toolMenuButton.click();
  await page.waitForFunction(()=>Boolean(document.querySelector('[data-testid=tools-menu]')),undefined,{timeout:8000});
  await frameSelect.selectOption('ground');
  await page.waitForFunction(()=>document.querySelector('[data-testid=select-reference-frame]')?.value==='ground');
  await toolMenuButton.click();
  await page.waitForFunction(()=>!document.querySelector('[data-testid=tools-menu]'),undefined,{timeout:8000});
  await settle();
  assert.deepEqual(await read(),followEnd,'Returning to ground frame must preserve physics state');
  report.referenceFrame.returnedToGround=true;

  const stateBefore3d=await read();
  await toolMenuButton.click();
  await page.waitForFunction(()=>Boolean(document.querySelector('[data-testid=tools-menu]')),undefined,{timeout:8000});
  const viewBefore3d=await view();
  const threeButton=page.getByTestId('btn-view-3d');
  assert.equal(await threeButton.isVisible(),true,'hybrid E04 mode must expose the real 3D control');
  assert.equal(await threeButton.isEnabled(),true);
  await threeButton.click();
  await page.waitForFunction(()=>{
    const host=document.querySelector('[data-testid=three-stage-container]');
    if(!host)return false;
    const spatial=JSON.parse(host.dataset.inductionSpatialBounds||'null');
    const gl=host.querySelector('canvas');
    const glctx=gl&&(gl.getContext('webgl2')||gl.getContext('webgl'));
    return spatial&&spatial.points>0&&spatial.bounds&&gl&&glctx;
  },undefined,{timeout:20000});
  await page.waitForTimeout(700);
  const spatial3d=await page.getByTestId('three-stage-container').evaluate(el=>{
    const spatial=JSON.parse(el.dataset.inductionSpatialBounds||'null');
    const gl=el.querySelector('canvas'),ctx=gl&&(gl.getContext('webgl2')||gl.getContext('webgl'));
    return {pointCount:spatial?.points??0,bounds:spatial?.bounds??null,viewport:spatial?.viewport??null,
      automatic:spatial?.automatic??null,animating:spatial?.animating??null,
      canvas:{width:gl?.width??0,height:gl?.height??0,cssRect:gl?(()=>{const r=gl.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height};})():null},
      webglVersion:ctx?.getParameter(ctx.VERSION)??null,webglRenderer:ctx?.getParameter(ctx.RENDERER)??null};
  });
  assert.ok(spatial3d.pointCount>0);
  assert.ok(spatial3d.canvas.width>100&&spatial3d.canvas.height>100);
  assert.match(spatial3d.webglVersion,/WebGL/i);
  assert.deepEqual(await read(),stateBefore3d,'Entering 3D view cannot advance the paused simulation');
  await addShot(page,'07-3d-actual-hybrid-scene');
  await toolMenuButton.click();
  await page.waitForFunction(()=>!document.querySelector('[data-testid=tools-menu]'),undefined,{timeout:8000});
  await toolMenuButton.click();
  await page.waitForFunction(()=>Boolean(document.querySelector('[data-testid=tools-menu]')),undefined,{timeout:8000});
  await page.getByTestId('btn-view-3d').click();
  await page.waitForFunction(()=>Boolean(document.querySelector('[data-testid=simulation-canvas]'))&&!document.querySelector('[data-testid=three-stage-container]'),undefined,{timeout:15000});
  await settle();
  assert.deepEqual(await read(),stateBefore3d,'Returning to 2D from 3D must preserve exact physical state');
  const viewAfter3d=await view();
  assert.deepEqual(viewAfter3d,viewBefore3d,'2D camera must be restored exactly after a 3D detour');
  await toolMenuButton.click();
  await page.waitForFunction(()=>!document.querySelector('[data-testid=tools-menu]'),undefined,{timeout:8000});
  await addShot(page,'08-returned-to-2d');
  report.spatial3D={controlAvailable:true,actualWebGL:true,sceneEvidence:spatial3d,pausedStateUnchanged:true,
    returnedTo2D:true,cameraViewRestoredExactly:true,screenshots:['07-3d-actual-hybrid-scene.png','08-returned-to-2d.png']};

  assert.deepEqual(report.errors,[],'no page errors');
  assert.deepEqual(report.consoleErrors,[],'no console errors');
  assert.deepEqual(report.externalRequests,[],'offline product cannot issue external requests');
  report.status='PASS_MISSING_E04_SINGLE_ROD_CAPACITOR_REFERENCE_FRAME_3D_AND_SCOPE_CONTROLS_ONLY';
}catch(error){
  report.status='FAIL';
  report.errors.push(String(error?.stack??error));
  throw error;
}finally{
  fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2)+'\n');
  try{await browser?.close();}finally{if(server)await new Promise(resolve=>server.close(resolve));}
}
