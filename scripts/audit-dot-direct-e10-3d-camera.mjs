import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const ROOT=process.cwd();
const OUT=path.join(ROOT,'artifacts/dot-direct-e10-3d-camera');
fs.mkdirSync(OUT,{recursive:true});
const EXPECTED_HOST_BLOBS={
  'apps/web/src/components/SimulationStage.tsx':'b01ecda1b2867e36848d2717266c0add165ea6d2',
  'apps/web/src/stage/ThreeStage.tsx':'cdfa1489a99598aef0944d9c22c0537cb26382f7',
  'apps/web/src/App.tsx':'474fb402dd40d8d87cb23c1f59dbfb0173e62480'
};
const git=(args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
const head=git(['rev-parse','HEAD']);
const sourcePins={};
for(const [file,expected] of Object.entries(EXPECTED_HOST_BLOBS)){
  const actual=git(['rev-parse','HEAD:'+file]);
  assert.equal(actual,expected,'E10 camera harness host source pin changed: '+file);
  sourcePins[file]=actual;
}
const report={
  scope:'E10 native 3D camera ownership/reset and compact/4K presentation only',
  source:{head,workflowSha:process.env.GITHUB_SHA||null,hostBlobs:sourcePins},
  preset:'uniform-3d-helical-pitch (existing safe ideal classroom stock; no parameter edit or physical replay)',
  cases:[],
  screenshots:[],
  errors:[]
};
const {server,origin}=await startDistServer();
let browser;
const sha=(bytes)=>createHash('sha256').update(bytes).digest('hex');
const addInit=async(page)=>{
  await page.addInitScript(()=>{
    window.__e10CameraNativeEvents=[];
    for(const type of ['pointerdown','pointermove','pointerup','pointercancel']){
      document.addEventListener(type,event=>{
        const target=event.target;
        if(!(target instanceof HTMLCanvasElement)||!target.closest('[data-testid="three-stage-container"]'))return;
        window.__e10CameraNativeEvents.push({
          type,isTrusted:event.isTrusted,pointerType:event.pointerType,
          button:event.button,pointerId:event.pointerId,
          x:event.clientX,y:event.clientY,
          target:'three-stage-canvas'
        });
      },true);
    }
  });
};
const screenshot=async(page,file)=>{
  const bytes=await page.screenshot({path:path.join(OUT,file),fullPage:false,animations:'disabled'});
  const item={file,sha256:sha(bytes),bytes:bytes.length};
  report.screenshots.push(item);
  return item;
};
const fullScreenLayout=async(page)=>{
  return page.evaluate(()=>{
    const get=(id)=>document.querySelector('[data-testid="'+id+'"]');
    const rect=(e)=>{
      if(!e)return null;
      const r=e.getBoundingClientRect(),s=getComputedStyle(e);
      return {x:r.x,y:r.y,left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height,
        visible:s.display!=='none'&&s.visibility!=='hidden'&&Number(s.opacity||1)>0&&r.width>0&&r.height>0};
    };
    const stage=get('three-stage-container'),canvas=stage?.querySelector('canvas');
    const axis=get('three-axis-widget'),svg=axis?.querySelector('[data-magnetic-axis-widget]');
    const title= get('fullscreen-title'),formula=get('fullscreen-formula'),controls=get('fullscreen-controls');
    const overlap=(a,b)=>{
      if(!a||!b||!a.visible||!b.visible)return 0;
      return Math.max(0,Math.min(a.right,b.right)-Math.max(a.left,b.left))*
        Math.max(0,Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top));
    };
    const viewport={width:innerWidth,height:innerHeight};
    const within=(r)=>!!r&&r.left>=-0.5&&r.top>=-0.5&&r.right<=viewport.width+0.5&&r.bottom<=viewport.height+0.5;
    const c=canvas?.getBoundingClientRect(),p=stage?.dataset.magneticRendered;
    return {
      viewport,
      stage:rect(stage),canvas:rect(canvas),canvasPixels:canvas?{width:canvas.width,height:canvas.height}:null,
      axis:rect(axis),axisSvg:rect(svg),title:rect(title),formula:rect(formula),controls:rect(controls),
      axisOverlaps:{title:overlap(rect(axis),rect(title)),formula:overlap(rect(axis),rect(formula)),controls:overlap(rect(axis),rect(controls))},
      axisWithinStage:!!axis&&!!stage&&axis.getBoundingClientRect().left>=stage.getBoundingClientRect().left-0.5&&
        axis.getBoundingClientRect().top>=stage.getBoundingClientRect().top-0.5&&
        axis.getBoundingClientRect().right<=stage.getBoundingClientRect().right+0.5&&
        axis.getBoundingClientRect().bottom<=stage.getBoundingClientRect().bottom+0.5,
      stageWithinViewport:within(rect(stage)),canvasWithinViewport:within(rect(canvas)),
      titleWithinViewport:within(rect(title)),controlsWithinViewport:within(rect(controls)),
      formulaWithinViewport:formula?within(rect(formula)):null,
      axisWithinViewport:within(rect(axis)),
      hasNonzeroWebgl:{cssWidth:c?.width||0,cssHeight:c?.height||0,pixelWidth:canvas?.width||0,pixelHeight:canvas?.height||0},
      stageMorph:stage?.dataset.morphT??null,
      physics:p?JSON.parse(p):null
    };
  });
};
const physicsKey=(snapshot)=>{
  const s=snapshot?.physics??snapshot;
  assert(s&&Number.isFinite(s.t),'E10 stage did not publish an initial physical snapshot');
  assert.equal(s.t,0,'camera/presentation gate requires the paused t=0 state');
  return JSON.stringify({
    t:s.t,geometryType:s.geometryType,uniformBz:s.uniformBz,qOverM:s.qOverM,
    currentI:s.currentI,vPerp:s.vPerp,vParallel:s.vParallel,radiusR:s.radiusR,
    position:s.position,velocity:s.velocity,B:s.B,a:s.a,
    fieldDefined:s.fieldDefined,domainHalted:s.domainHalted,trailCount:s.trailCount
  });
};
const runViewport=async(test)=>{
  const result={name:test.name,viewport:{width:test.width,height:test.height},status:'RUNNING',events:[],screenshots:[]};
  report.cases.push(result);
  const context=await browser.newContext({viewport:{width:test.width,height:test.height},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
  try{
    const page=await context.newPage();
    page.setDefaultTimeout(15000);
    page.on('pageerror',e=>report.errors.push(test.name+' pageerror '+String(e)));
    page.on('console',m=>{if(m.type()==='error')report.errors.push(test.name+' console '+m.text());});
    page.on('response',r=>{if(r.status()>=400)report.errors.push(test.name+' http '+r.status()+' '+r.url());});
    page.on('request',r=>{if(/^https?:/i.test(r.url())&&!r.url().startsWith(origin+'/'))report.errors.push(test.name+' external '+r.url());});
    await addInit(page);
    const url=new URL(origin+'/PhysForge/');
    url.searchParams.set('model','em-3d-magnetic-fields');
    await page.goto(url.href,{waitUntil:'networkidle'});
    await page.waitForFunction(()=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId==='em-3d-magnetic-fields',null,{timeout:20000});
    await page.getByTestId('preset-select').selectOption('uniform-3d-helical-pitch');
    let stage=page.getByTestId('three-stage-container');
    if(!(await stage.count())||!(await stage.isVisible()))await page.getByTestId('btn-view-3d').click();
    await stage.waitFor({state:'visible',timeout:20000});
    await page.waitForFunction(()=>{
      const s=document.querySelector('[data-testid="three-stage-container"]');
      const p=JSON.parse(s?.dataset.magneticRendered||'null');
      return Number(s?.dataset.morphT)===0&&p?.geometryType==='uniform-helix'&&p?.t===0&&s.querySelector('canvas')?.width>0;
    },null,{timeout:20000});
    await page.waitForTimeout(500);
    stage=page.getByTestId('three-stage-container');
    const baseline=await stage.evaluate(e=>{
      const p=JSON.parse(e.dataset.magneticRendered||'null');
      return {physics:p,physicsJson:JSON.stringify(p),time:e.dataset.simTime,
        orientation:e.querySelector('[data-magnetic-axis-widget]')?.getAttribute('data-axis-orientation')??null,
        autoFit:e.dataset.e10AutoFit??null,rect:e.getBoundingClientRect().toJSON(),
        canvas:e.querySelector('canvas')?.getBoundingClientRect().toJSON()};
    });
    assert.equal(baseline.physics?.geometryType,'uniform-helix','wrong safe classroom stock');
    assert.equal(baseline.physics?.t,0,'stock must start paused at t=0');
    assert.equal(baseline.time,'0','time changed before camera gate');
    assert(baseline.orientation,'actual rendered 3D physical axis witness missing');
    assert.equal(baseline.autoFit,'true','E10 camera did not begin under automatic framing ownership');
    const direct=page.getByTestId('e10-spatial-pick');
    result.directPicker={present:await direct.count()>0,pressed:await direct.count()?(await direct.getAttribute('aria-pressed')):null};
    if(await direct.count())assert.equal(await direct.getAttribute('aria-pressed'),'false','direct parameter picker must remain unarmed during camera gate');
    result.initial={time:baseline.time,orientation:baseline.orientation,autoFit:baseline.autoFit,
      physics:{geometryType:baseline.physics.geometryType,uniformBz:baseline.physics.uniformBz,qOverM:baseline.physics.qOverM,
        vPerp:baseline.physics.vPerp,vParallel:baseline.physics.vParallel},
      stage:baseline.rect,canvas:baseline.canvas};
    result.screenshots.push(await screenshot(page,'e10-camera-'+test.name+'-initial.png'));
    const hit=await page.evaluate(()=>{
      const stage=document.querySelector('[data-testid="three-stage-container"]'),canvas=stage?.querySelector('canvas');
      if(!stage||!canvas)return null;
      const r=canvas.getBoundingClientRect();
      for(const yf of [.34,.48,.62])for(const xf of [.30,.44,.58,.72]){
        const x=r.left+r.width*xf,y=r.top+r.height*yf;
        if(document.elementFromPoint(x,y)===canvas)return {x,y,canvasRect:{x:r.x,y:r.y,width:r.width,height:r.height}};
      }
      return null;
    });
    assert(hit,'no unobstructed hit-tested native WebGL canvas point');
    const dx=Math.max(60,Math.min(260,Math.round(hit.canvasRect.width*.105)));
    const dy=Math.max(45,Math.min(190,Math.round(hit.canvasRect.height*.09)));
    assert(hit.x+dx<hit.canvasRect.x+hit.canvasRect.width-8&&hit.y+dy<hit.canvasRect.y+hit.canvasRect.height-8,
      'chosen native camera gesture would leave the actual canvas');
    result.cameraGesture={start:{x:hit.x,y:hit.y},delta:{x:dx,y:dy}};
    await page.mouse.move(hit.x,hit.y);
    await page.mouse.down({button:'left'});
    await page.mouse.move(hit.x+dx,hit.y+dy,{steps:12});
    await page.mouse.up({button:'left'});
    await page.waitForFunction((initialOrientation)=>{
      const stage=document.querySelector('[data-testid="three-stage-container"]');
      const orientation=stage?.querySelector('[data-magnetic-axis-widget]')?.getAttribute('data-axis-orientation');
      return orientation&&orientation!==initialOrientation&&stage?.dataset.e10AutoFit==='false';
    },baseline.orientation,{timeout:8000});
    await page.waitForTimeout(500);
    const afterGesture=await stage.evaluate(e=>({
      physics:JSON.stringify(JSON.parse(e.dataset.magneticRendered||'null')),
      time:e.dataset.simTime,orientation:e.querySelector('[data-magnetic-axis-widget]')?.getAttribute('data-axis-orientation')??null,
      autoFit:e.dataset.e10AutoFit??null
    }));
    assert.notEqual(afterGesture.orientation,baseline.orientation,'actual camera orientation did not change');
    assert.equal(afterGesture.autoFit,'false','camera gesture did not take view ownership from auto-fit');
    assert.equal(afterGesture.physics,baseline.physicsJson,'native camera gesture changed physical simulation');
    assert.equal(afterGesture.time,baseline.time,'native camera gesture changed physical time');
    assert.equal(await direct.count()?await direct.getAttribute('aria-pressed'):'false','false','camera gesture armed direct editing');
    const nativeEvents=await page.evaluate(()=>window.__e10CameraNativeEvents||[]);
    const nativeDown=nativeEvents.find(e=>e.type==='pointerdown'&&e.isTrusted&&e.target==='three-stage-canvas'&&e.pointerType==='mouse');
    const nativeUp=nativeEvents.find(e=>e.type==='pointerup'&&e.isTrusted&&e.target==='three-stage-canvas'&&e.pointerType==='mouse');
    const nativeMoves=nativeEvents.filter(e=>e.type==='pointermove'&&e.isTrusted&&e.target==='three-stage-canvas'&&e.pointerType==='mouse');
    assert(nativeDown&&nativeUp&&nativeMoves.length>0,'trusted native mouse pointer trace missing on actual WebGL canvas');
    result.events=nativeEvents;
    result.cameraAfterGesture={orientation:afterGesture.orientation,autoFit:afterGesture.autoFit,physicsUnchanged:true,timeUnchanged:true};
    result.screenshots.push(await screenshot(page,'e10-camera-'+test.name+'-manual.png'));
    await page.getByTestId('btn-reset-view').click();
    await page.waitForFunction(()=>{
      const stage=document.querySelector('[data-testid="three-stage-container"]');
      try{
        const p=JSON.parse(stage?.dataset.e10ParticleProjection||'null');
        return stage?.dataset.e10AutoFit==='true'&&p?.visible&&!p.occluded&&p.radiusPx>2;
      }catch{return false;}
    },null,{timeout:10000});
    await page.waitForTimeout(250);
    const afterReset=await stage.evaluate(e=>({
      physics:JSON.stringify(JSON.parse(e.dataset.magneticRendered||'null')),
      time:e.dataset.simTime,orientation:e.querySelector('[data-magnetic-axis-widget]')?.getAttribute('data-axis-orientation')??null,
      autoFit:e.dataset.e10AutoFit??null
    }));
    assert.equal(afterReset.physics,baseline.physicsJson,'camera reset changed physical simulation');
    assert.equal(afterReset.time,baseline.time,'camera reset changed physical time');
    assert.ok(afterReset.orientation,'real 3D reset exposes actual camera orientation');
    assert.equal(afterReset.autoFit,'true','camera reset did not restore automatic framing ownership');
    result.cameraReset={orientation:afterReset.orientation,initialOrientation:baseline.orientation,originalAngleRestored:afterReset.orientation===baseline.orientation,type:'existing Center/Fit action (not a home-orientation command)',autoFit:afterReset.autoFit,physicsUnchanged:true,timeUnchanged:true};
    result.screenshots.push(await screenshot(page,'e10-camera-'+test.name+'-reset.png'));

    await page.getByTestId('btn-fullscreen-speech').click();
    await page.getByTestId('fullscreen-controls').waitFor({state:'visible',timeout:15000});
    const full3d=page.getByTestId('btn-view-3d-fullscreen');
    await full3d.waitFor({state:'visible',timeout:10000});
    if((await full3d.innerText()).includes('3D 空间'))await full3d.click();
    stage=page.getByTestId('three-stage-container');
    await stage.waitFor({state:'visible',timeout:20000});
    await page.waitForFunction(()=>{
      const s=document.querySelector('[data-testid="three-stage-container"]');
      return Number(s?.dataset.morphT)===0&&s.querySelector('canvas')?.width>0;
    },null,{timeout:20000});
    await page.waitForTimeout(700);
    const layout=await fullScreenLayout(page);
    result.presentation=layout;
    const presentedKey=physicsKey(layout);
    assert.equal(presentedKey,physicsKey(baseline.physics),'entering full-screen changed the paused physical simulation');
    assert(layout.stage?.visible&&layout.canvas?.visible&&layout.axisSvg?.visible,'3D stage or physical axis disappeared in presentation');
    assert(layout.stageWithinViewport&&layout.canvasWithinViewport&&layout.axisWithinViewport,'3D stage/canvas/axis clipped at requested viewport');
    assert(layout.axisWithinStage,'physical axis widget escaped the actual 3D stage');
    assert(layout.title?.visible&&layout.controls?.visible&&layout.titleWithinViewport&&layout.controlsWithinViewport,
      'actual full-screen presentation title or controls missing/clipped');
    if(layout.formula?.visible)assert(layout.formulaWithinViewport,'visible E10 formula card clipped in presentation');
    assert(layout.hasNonzeroWebgl.cssWidth>0&&layout.hasNonzeroWebgl.cssHeight>0&&
      layout.hasNonzeroWebgl.pixelWidth>0&&layout.hasNonzeroWebgl.pixelHeight>0,'actual WebGL canvas has zero presentation area');
    for(const [name,area] of Object.entries(layout.axisOverlaps))assert(area<1,'3D physical-axis indicator is occluded by presentation '+name);
    result.presentationPhysicsUnchanged=true;
    result.screenshots.push(await screenshot(page,'e10-camera-'+test.name+'-presentation.png'));
    result.status='PASS_SCOPED';
  }catch(error){
    result.status='FAIL';
    result.error=error instanceof Error?error.stack:String(error);
    try{const page=context.pages()[0];if(page&&!page.isClosed())result.failureShot=await screenshot(page,'e10-camera-'+test.name+'-failure.png');}catch{}
  }finally{
    result.pageErrors=report.errors.filter(e=>e.startsWith(test.name+' '));
    await context.close();
  }
};
try{
  browser=await launchBrowser();
  for(const test of [
    {name:'compact-1280x720',width:1280,height:720},
    {name:'uhd-3840x2160',width:3840,height:2160}
  ])await runViewport(test);
  if(report.errors.length)for(const c of report.cases)if(c.status==='PASS_SCOPED')c.status='FAIL';
  report.status=report.cases.length===2&&report.cases.every(c=>c.status==='PASS_SCOPED')&&report.errors.length===0?'PASS_SCOPED':'FAIL';
  const reportPath=path.join(OUT,'e10-3d-camera-report.json');
  fs.writeFileSync(reportPath,JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify(report,null,2));
  if(report.status!=='PASS_SCOPED')throw new Error('E10 camera/presentation gate failed; inspect isolated per-size report/artifacts');
  console.log('E10_3D_CAMERA_PRESENTATION_SCOPED: PASS');
}finally{
  if(browser)await browser.close();
  await new Promise((resolve,reject)=>server.close(error=>error?reject(error):resolve()));
}