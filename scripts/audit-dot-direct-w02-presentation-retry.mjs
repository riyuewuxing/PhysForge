import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

// Retry only R264 Web big-screen and app-presentation. Every phase is captured
// (PNG, CSS bounds, raster ink, safe handle/title, trusted clicks) before layout
// assertions. Failure in one phase never suppresses the other phase.
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const MODEL='wave-2d-ripple-fdtd',PRESET='fdtd-double-slit-fast';
const OUT=path.resolve(ROOT,'artifacts/dot-direct-w02-presentation-retry');
const DIST=path.resolve(ROOT,'apps/web/dist');
const SOURCE=(process.env.GITHUB_SHA||execFileSync('git',['rev-parse','HEAD'],{cwd:ROOT,encoding:'utf8'}).trim()).trim();
const PRODUCT=(process.env.PHYSFORGE_PRODUCT_SHA||SOURCE).trim();
const UI_SOURCE_REF='dd6746e33a7df65e32de6d417ab247fe8ad5aac7';
const PRIOR_FAILURE={runId:'48102974518',artifactId:'16186193407',
  note:'Reached actual tools-menu big-screen control, then stopped at raw canvas CSS bounds assertion. Original failed run did not persist phase screenshot/rect. Re-measure from fresh exact stock; do not infer prior overflow magnitude.'};
const SHA=b=>createHash('sha256').update(b).digest('hex');
const SOURCES=['apps/web/src/App.tsx','apps/web/src/components/SimulationStage.tsx',
  'simulations/wave-2d-ripple-fdtd/engine.ts','simulations/wave-2d-ripple-fdtd/plugin.ts',
  'scripts/audit-dot-direct-w02-presentation-retry.mjs'];
const report={
  schema:'physforge.dot-direct.w02-presentation-retry.v2',
  scope:'Retry only Web 1920x1080 big-screen and app fullscreen-presentation. No Web mode-role, native geometry, offline, compact, physics or unrelated scope reruns.',
  sourceCommit:SOURCE,productSource:PRODUCT,uiSourceReference:UI_SOURCE_REF,
  model:MODEL,preset:PRESET,priorFailure:PRIOR_FAILURE,sourceFiles:[],sourceContract:null,
  build:null,browser:null,controlPath:null,bigScreen:null,fullscreenPresentation:null,errors:[],network:[],
  reusedEvidence:[
    'R261 Web four-mode role-set PASS; not rerun.',
    'R254/R261 Web+file native slit-separation, hidden-layer, post-t>0 lock PASS; not rerun.',
    'R264 file four-mode and compact 1280x720 screenshot PASS; not rerun.'
  ],
  boundaryPolicy:'The raw canvas CSS rect is reported exactly. Overflow >1 device pixel, any non-background ink in the raster band that could be clipped, an unsafe handle, or an unsafe/overlapping presentation title is HOLD. Only a sub-device-pixel outer backing-canvas mismatch with zero raster ink in the potentially clipped strip and safely visible controls/title may be distinguished as PASS_WITH_FRACTIONAL_OUTER_BOUNDARY; the mismatch remains explicit.',
  limitations:['One model and 1920x1080 only. App fullscreen-presentation is the product mode, not OS/browser fullscreen or a real projector.','No solver steps or parameter edits. No 4K, device, touch-screen, or whole W02/A–G closure claim.'],
  status:'HOLD'
};
fs.mkdirSync(OUT,{recursive:true});
for(const rel of SOURCES){
  const f=path.join(ROOT,rel);
  if(!fs.existsSync(f)){report.errors.push('missing source '+rel);continue;}
  const b=fs.readFileSync(f);report.sourceFiles.push({path:rel,bytes:b.length,sha256:SHA(b)});
}
if(!/^[0-9a-f]{40}$/i.test(SOURCE)||!/^[0-9a-f]{40}$/i.test(PRODUCT))report.errors.push('source/product must be full Git SHAs');
const by=(p,id)=>p.getByTestId(id);
const read=async p=>by(p,'simulation-canvas').evaluate(el=>({
  state:JSON.parse(el.dataset.rippleRendered||'null'),view:JSON.parse(el.dataset.rippleView||'null'),
  rect:el.getBoundingClientRect().toJSON(),viewport:{width:innerWidth,height:innerHeight,dpr:devicePixelRatio},
  backing:{width:el.width,height:el.height},css:{width:getComputedStyle(el).width,height:getComputedStyle(el).height},
  ancestors:(()=>{const out=[];let n=el.parentElement;for(let i=0;n&&i<8;i++,n=n.parentElement){const r=n.getBoundingClientRect(),c=getComputedStyle(n);
    out.push({tag:n.tagName,testId:n instanceof HTMLElement?n.dataset.testid??null:null,className:String(n.className||'').slice(0,120),
      rect:r.toJSON(),overflowX:c.overflowX,overflowY:c.overflowY});if(n.dataset?.testid==='app-shell')break;}return out;})()
}));
const sync=async p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
function modelStateCheck(sample,label){
  const s=sample.state;
  assert.ok(s,label+' actual rendered state');assert.equal(s.mode,'double-slit',label+' double-slit mode');
  assert.equal(s.fieldTime,0,label+' remains exact t=0');assert.equal(s.stepsRun,0,label+' no solver replay');
  assert.equal(s.geometry?.valid,true,label+' valid geometry');assert.equal(s.geometry?.apertures?.length,2,label+' two openings');
  const width=s.slitWidthCells,sep=s.slitSepCells,first=Math.round(75-(width-1)/2-sep/2);
  assert.equal(s.geometry.apertures[0].firstJ,first,label+' independent first aperture start');
  assert.equal(s.geometry.apertures[0].lastJ,first+width-1,label+' independent first aperture end');
  assert.equal(s.geometry.apertures[1].firstJ,first+sep,label+' independent second aperture start');
  assert.equal(s.geometry.apertures[1].lastJ,first+sep+width-1,label+' independent second aperture end');
  return s;
}
function measureHandle(sample){
  const v=sample.view,r=sample.rect,s=sample.state,a=s.geometry.apertures[0];
  const ppm=Math.max(1e-6,Math.min(Math.max(1,v.width),Math.max(1,v.height))*.24*Math.max(1e-6,v.scale));
  const world={x:-.5,y:(75-a.centerJ)*.05};
  const local={x:v.width*.45+(Number(v.offsetX)||0)+world.x*ppm,
    y:v.height*.5+(Number(v.offsetY)||0)-world.y*ppm};
  const page={x:r.left+local.x,y:r.top+local.y};
  return {world,local,page,ppm,insideCanvas:local.x>=0&&local.y>=0&&local.x<r.width&&local.y<r.height,
    insideViewport:page.x>=0&&page.y>=0&&page.x<sample.viewport.width&&page.y<sample.viewport.height,
    canvasRect:r,view:v};
}
async function hitTest(p,point){
  return await p.evaluate(({x,y})=>{
    const target=document.elementFromPoint(x,y),canvas=document.querySelector('[data-testid="simulation-canvas"]');
    return {isExactCanvas:target===canvas,tag:target?.tagName??null,
      testId:target instanceof HTMLElement?target.dataset.testid??null:null};
  },{x:point.page.x,y:point.page.y}).catch(e=>({error:String(e)}));
}
async function canvasRaster(p,overflow){
  return p.evaluate(({overflowX,overflowY,overflowLeft,overflowTop})=>{
    const el=document.querySelector('[data-testid="simulation-canvas"]');
    try{
      const ctx=el?.getContext('2d');if(!el||!ctx)return {available:false,reason:'canvas 2D context unavailable'};
      const w=el.width,h=el.height,d=ctx.getImageData(0,0,w,h).data;
      const corner=new Map(),add=(x,y)=>{
        const i=(y*w+x)*4,k=[d[i],d[i+1],d[i+2],d[i+3]].join(',');
        corner.set(k,(corner.get(k)||0)+1);
      };
      const n=Math.min(16,w,h);
      for(let y=0;y<n;y++)for(let x=0;x<n;x++){add(x,y);add(w-1-x,y);add(x,h-1-y);add(w-1-x,h-1-y);}
      const bgKey=[...corner.entries()].sort((a,b)=>b[1]-a[1])[0]?.[0];
      if(!bgKey)return {available:false,reason:'no raster background sample'};
      const bg=bgKey.split(',').map(Number),isInk=i=>{
        const color=[d[i],d[i+1],d[i+2],d[i+3]];
        return Math.max(Math.abs(color[0]-bg[0]),Math.abs(color[1]-bg[1]),Math.abs(color[2]-bg[2]),
          Math.abs(color[3]-bg[3]))>18;
      };
      let minX=w,minY=h,maxX=-1,maxY=-1,inkPixels=0,rightBandInk=0,bottomBandInk=0;
      const ratioX=w/Math.max(1,el.getBoundingClientRect().width),ratioY=h/Math.max(1,el.getBoundingClientRect().height);
      const bandX=Math.min(w,Math.max(2,Math.ceil(overflowX*ratioX)+1));
      const bandY=Math.min(h,Math.max(2,Math.ceil(overflowY*ratioY)+1));
      const bandLeft=Math.min(w,Math.max(2,Math.ceil(overflowLeft*ratioX)+1));
      const bandTop=Math.min(h,Math.max(2,Math.ceil(overflowTop*ratioY)+1));
      let leftBandInk=0,topBandInk=0;
      for(let y=0;y<h;y++)for(let x=0;x<w;x++){
        const i=(y*w+x)*4;if(!isInk(i))continue;
        inkPixels++;if(x<minX)minX=x;if(y<minY)minY=y;if(x>maxX)maxX=x;if(y>maxY)maxY=y;
        if(x>=w-bandX)rightBandInk++;if(y>=h-bandY)bottomBandInk++;
        if(x<bandLeft)leftBandInk++;if(y<bandTop)topBandInk++;
      }
      return {available:true,backing:{width:w,height:h},devicePixelRatio:devicePixelRatio,
        modalCornerBackgroundRGBA:bg,cornerFrequency:corner.get(bgKey),
        inkBounds:{minX,minY,maxX,maxY},inkBoundsCss:{left:minX*el.getBoundingClientRect().width/w,
          top:minY*el.getBoundingClientRect().height/h,right:(maxX+1)*el.getBoundingClientRect().width/w,
          bottom:(maxY+1)*el.getBoundingClientRect().height/h},inkPixels,
        clippedCandidateBands:{leftBandPixels:bandLeft,topBandPixels:bandTop,rightBandPixels:bandX,bottomBandPixels:bandY,
          leftBandInk,topBandInk,rightBandInk,bottomBandInk},canvasCssRect:el.getBoundingClientRect().toJSON(),
        threshold:'Pixel differs by >18 in any RGBA channel from modal four-corner canvas background.'};
    }catch(e){return {available:false,reason:String(e)};}
  },{overflowX:overflow.right,overflowY:overflow.bottom,overflowLeft:overflow.left,overflowTop:overflow.top});
}
async function snapshotPhase(p,name,actionError=null){
  const phase={name,status:'MEASURED_NOT_ASSESSED',actionError:actionError?String(actionError):null,errors:[]};
  // Persist the unclipped viewport screenshot before any safety assertion.
  try{
    const bytes=await p.screenshot({animations:'disabled'}),file=name+'.png';
    fs.writeFileSync(path.join(OUT,file),bytes);
    phase.screenshot={file,bytes:bytes.length,sha256:SHA(bytes),viewport:p.viewportSize(),
      pngPixels:bytes.length>24?{width:bytes.readUInt32BE(16),height:bytes.readUInt32BE(20)}:null};
  }catch(e){phase.errors.push('screenshot: '+String(e));}
  try{
    phase.sample=await read(p);
    const r=phase.sample.rect,v=phase.sample.viewport;
    phase.cssOverflow={left:Math.max(0,-r.left),top:Math.max(0,-r.top),right:Math.max(0,r.right-v.width),bottom:Math.max(0,r.bottom-v.height)};
    phase.cssOverflowDevicePx=Object.fromEntries(Object.entries(phase.cssOverflow).map(([k,x])=>[k,x*v.dpr]));
    phase.maxOverflowDevicePx=Math.max(...Object.values(phase.cssOverflowDevicePx));
    phase.canvasInsideViewport=phase.cssOverflow.left===0&&phase.cssOverflow.top===0&&phase.cssOverflow.right===0&&phase.cssOverflow.bottom===0;
    phase.handle=measureHandle(phase.sample);
    phase.handleHit=await hitTest(p,phase.handle);
    phase.rasterInk=await canvasRaster(p,phase.cssOverflow);
    if(phase.rasterInk?.available&&phase.rasterInk.inkPixels>0){
      const cr=phase.sample.rect,ib=phase.rasterInk.inkBoundsCss;
      phase.rasterInk.pageInkBounds={left:cr.left+ib.left,top:cr.top+ib.top,right:cr.left+ib.right,bottom:cr.top+ib.bottom};
    }else if(phase.rasterInk?.available)phase.rasterInk.pageInkBounds=null;
    const title=by(p,'fullscreen-title');
    if(await title.count()){
      phase.title=await title.evaluate(el=>({rect:el.getBoundingClientRect().toJSON(),
        visible:getComputedStyle(el).display!=='none'&&getComputedStyle(el).visibility!=='hidden'&&
          el.getBoundingClientRect().width>0&&el.getBoundingClientRect().height>0,
        text:(el.innerText||'').trim()}));
      const tr=phase.title.rect,h=phase.handle.page;
      phase.titleOverlapsGHandle=tr.left<=h.x&&tr.right>=h.x&&tr.top<=h.y&&tr.bottom>=h.y;
      phase.titleInsideViewport=tr.left>=0&&tr.top>=0&&tr.right<=v.width&&tr.bottom<=v.height;
    }else phase.title={visible:false,reason:'no fullscreen-title element'};
    phase.topbarVisible=await by(p,'topbar').isVisible().catch(()=>false);
    phase.appShellClass=await by(p,'app-shell').getAttribute('class').catch(()=>null);
    phase.clicks=await p.evaluate(()=>window.__w02PresentationClicks||[]).catch(e=>[{error:String(e)}]);
  }catch(e){phase.errors.push('measurement: '+String(e?.stack||e));}
  return phase;
}
function assessPhase(phase,kind){
  const failures=[];
  if(phase.actionError)failures.push('action failed: '+phase.actionError);
  if(phase.errors.length)failures.push(...phase.errors);
  if(!phase.sample)failures.push('CSS/raster measurement missing');
  if(phase.sample){
    try{modelStateCheck(phase.sample,kind);}
    catch(e){failures.push('state: '+String(e?.message||e));}
    if(!phase.handle?.insideCanvas||!phase.handle?.insideViewport)failures.push('measured W02 G handle anchor is not fully visible');
    if(!phase.handleHit?.isExactCanvas)failures.push('measured W02 G handle point does not hit canvas: '+JSON.stringify(phase.handleHit));
    const over=phase.maxOverflowDevicePx??Infinity;
    if(over>1)failures.push('canvas CSS overflow exceeds one device pixel: '+over);
    if(over>0){
      const parent=phase.sample.ancestors?.[0],v=phase.sample.viewport;
      const pr=parent?.rect;
      if(!pr||pr.left<0||pr.top<0||pr.right>v.width||pr.bottom>v.height)
        failures.push('canvas parent is not fully inside viewport; mismatch cannot be classified as canvas-only outer backing boundary');
      if(!phase.rasterInk?.available)failures.push('fractional-boundary pixel audit unavailable');
      else{
        const bands=phase.rasterInk.clippedCandidateBands;
        if(bands.leftBandInk>0)failures.push('visible non-background raster ink exists in left candidate-clipping band');
        if(bands.topBandInk>0)failures.push('visible non-background raster ink exists in top candidate-clipping band');
        if(bands.rightBandInk>0)failures.push('visible non-background raster ink exists in right candidate-clipping band');
        if(bands.bottomBandInk>0)failures.push('visible non-background raster ink exists in bottom candidate-clipping band');
      }
    }
    const dpr=phase.sample.viewport.dpr;
    if(phase.screenshot?.pngPixels&&(
      phase.screenshot.pngPixels.width!==Math.round(phase.sample.viewport.width*dpr)||
      phase.screenshot.pngPixels.height!==Math.round(phase.sample.viewport.height*dpr)))
      failures.push('persisted screenshot pixel dimensions do not equal measured viewport×DPR');
    if(kind==='fullscreen'){
      if(!phase.title?.visible)failures.push('fullscreen presentation title is not visible');
      if(!phase.titleInsideViewport)failures.push('presentation title is outside the app viewport');
      if(phase.titleOverlapsGHandle)failures.push('presentation title overlaps the measured W02 G handle');
      if(phase.topbarVisible)failures.push('ordinary topbar did not hide in app fullscreen-presentation');
    }else if(!(phase.appShellClass||'').includes('big-screen-mode'))failures.push('app-shell did not enter big-screen mode');
  }
  if(failures.length){
    phase.status='HOLD';
    phase.failures=failures;
    return;
  }
  phase.status=phase.maxOverflowDevicePx>0?'PASS_WITH_FRACTIONAL_OUTER_BOUNDARY':'PASS_SCOPED_VISIBLE_LAYOUT';
  if(phase.maxOverflowDevicePx>0)phase.cssBoundaryMismatch='Outer canvas CSS rect exceeds viewport by less than one device pixel; full visible content acceptance is based on independent raster edge ink, safe G point, title placement and persisted screenshot. Boundary mismatch remains reported.';
  phase.failures=[];
}
function verifyBuild(){
  const p=path.join(DIST,'t02-build-provenance.json'),i=path.join(DIST,'index.html');
  if(!fs.existsSync(p)||!fs.existsSync(i))return {status:'HOLD',reason:'missing exact Web build provenance'};
  const provenance=JSON.parse(fs.readFileSync(p,'utf8')),indexSha=SHA(fs.readFileSync(i));
  const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
    const f=path.join(d,e.name),r=path.relative(DIST,f);
    return e.isDirectory()?walk(f):r==='t02-build-provenance.json'?[]:[[r,SHA(fs.readFileSync(f))]];
  });
  const distSha=SHA(Buffer.from(JSON.stringify(walk(DIST))));
  return {status:provenance.source===PRODUCT&&provenance.indexSha256===indexSha&&provenance.distSha256===distSha?'VERIFIED':'MISMATCH',
    provenance,actualIndexSha256:indexSha,actualDistSha256:distSha};
}
let browser,server,origin,context,page;
async function waitBigScreen(p){
  await p.waitForFunction(()=>document.querySelector('[data-testid="app-shell"]')?.classList.contains('big-screen-mode'),undefined,{timeout:12000});
}
async function waitPresentation(p){
  await p.waitForFunction(()=>document.querySelector('[data-testid="fullscreen-title"]')&&
    getComputedStyle(document.querySelector('[data-testid="topbar"]')).display==='none',undefined,{timeout:12000});
}
try{
  if(report.errors.length)throw Error(report.errors.join('\n'));
  const app=fs.readFileSync(path.join(ROOT,'apps/web/src/App.tsx'),'utf8');
  assert.ok(app.includes('data-testid="btn-tools-menu"')&&app.includes('data-testid="tools-menu"')&&
    app.includes('data-testid="btn-big-screen"')&&app.includes('data-testid="btn-fullscreen-speech"'),
    'R266 App.tsx contains actual tools menu, big-screen and app-presentation controls');
  assert.ok(app.indexOf('data-testid="tools-menu"')<app.indexOf('data-testid="btn-big-screen"'),
    'big-screen toggle is nested under actual tools menu');
  report.sourceContract='R266 App.tsx confirms btn-big-screen is inside the actual tools menu; the retry opens the menu before locating it.';
  report.build=verifyBuild();if(report.build.status!=='VERIFIED')throw Error('exact Web product build provenance mismatch');
  const started=await startDistServer();server=started.server;origin=started.origin;
  browser=await launchBrowser();report.browser=browser.version();
  context=await browser.newContext({viewport:{width:1920,height:1080},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
  page=await context.newPage();page.setDefaultTimeout(18000);
  page.on('pageerror',e=>report.errors.push('pageerror: '+e.message));
  page.on('console',m=>{if(m.type()==='error')report.errors.push('console: '+m.text());});
  page.on('request',q=>{if(/^https?:\/\//.test(q.url())&&new URL(q.url()).origin!==origin)report.network.push(q.url());});
  page.on('response',r=>{if(r.status()>=400)report.errors.push(r.status()+' '+r.url());});
  await page.goto(origin+'/PhysForge/?model='+encodeURIComponent(MODEL),{waitUntil:'domcontentloaded'});
  await page.waitForFunction(model=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===model,MODEL,{timeout:20000});
  await by(page,'preset-select').selectOption(PRESET);
  await page.waitForFunction(()=>{
    const s=JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.rippleRendered||'null');
    return s?.mode==='double-slit'&&s.slitSepCells===30&&s.slitWidthCells===5&&s.fieldTime===0&&s.stepsRun===0;
  },undefined,{timeout:16000});
  await sync(page);
  const initial=await read(page);
  modelStateCheck(initial,'R264 retry exact authored stock');
  report.stock={preset:PRESET,params:{mode:initial.state.mode,slitSepCells:initial.state.slitSepCells,
    slitWidthCells:initial.state.slitWidthCells},canvasRect:initial.rect,view:initial.view,viewport:initial.viewport};
  await page.evaluate(()=>{
    window.__w02PresentationClicks=[];
    document.addEventListener('click',e=>{
      const button=e.target instanceof Element?e.target.closest('button'):null;
      const id=button?.getAttribute('data-testid');
      if(['btn-tools-menu','btn-big-screen','btn-fullscreen-speech'].includes(id))
        window.__w02PresentationClicks.push({id,isTrusted:e.isTrusted,text:(button.innerText||button.getAttribute('aria-label')||'').trim()});
    },true);
  });

  // Try actual large mode; capture every observable even if its state or bounds fails.
  let bigActionError=null;
  try{
    const tools=by(page,'btn-tools-menu');
    if(await tools.getAttribute('aria-expanded')!=='true')await tools.click();
    await by(page,'tools-menu').waitFor({state:'visible',timeout:10000});
    const big=by(page,'btn-big-screen');
    const diag={toolsExpanded:await tools.getAttribute('aria-expanded'),
      menuButtons:await by(page,'tools-menu').locator('button').evaluateAll(xs=>xs.map(b=>({
        testId:b.getAttribute('data-testid'),text:(b.innerText||b.getAttribute('aria-label')||'').trim(),disabled:b.disabled
      }))),
      bigButtonCount:await big.count(),
      bigButtonAncestor:await big.count()?await big.evaluate(el=>el.closest('[data-testid="tools-menu"]')?.getAttribute('data-testid')||null):null};
    report.controlPath=diag;
    await big.waitFor({state:'visible',timeout:10000});
    await big.click();
    try{await waitBigScreen(page);}catch(e){bigActionError='big-screen state wait: '+String(e);}
    if(await tools.getAttribute('aria-expanded')==='true')await tools.click();
    await by(page,'tools-menu').waitFor({state:'hidden',timeout:10000});
    await sync(page);
  }catch(e){bigActionError=String(e?.stack||e);}
  report.bigScreen=await snapshotPhase(page,'w02-1920-big-screen-before-assessment',bigActionError);
  report.bigScreen.diagnostic=report.controlPath;
  assessPhase(report.bigScreen,'big-screen');

  // Independently attempt product fullscreen even if the big-screen phase is HOLD.
  let fsActionError=null;
  try{
    const fsButton=by(page,'btn-fullscreen-speech');
    await fsButton.waitFor({state:'visible',timeout:10000});
    await fsButton.click();
    try{await waitPresentation(page);}catch(e){fsActionError='presentation state wait: '+String(e);}
    await sync(page);
  }catch(e){fsActionError=String(e?.stack||e);}
  report.fullscreenPresentation=await snapshotPhase(page,'w02-1920-app-presentation-before-assessment',fsActionError);
  assessPhase(report.fullscreenPresentation,'fullscreen');

  const bad=[report.bigScreen,report.fullscreenPresentation].filter(x=>x.status==='HOLD');
  if(report.network.length)report.errors.push('unexpected external request(s): '+report.network.join(', '));
  if(report.errors.length)bad.push({status:'HOLD',failures:report.errors});
  report.status=bad.length?'HOLD':'PASS_SCOPED_1920_BIGSCREEN_AND_APP_PRESENTATION';
}catch(e){report.status='HOLD';report.errors.push(String(e?.stack||e));}
finally{
  if(context)await context.close().catch(()=>{});
  if(browser)await browser.close().catch(()=>{});
  if(server)await new Promise(resolve=>server.close(resolve));
  report.completedAt=new Date().toISOString();
  const f=path.join(OUT,'report.json');fs.writeFileSync(f,JSON.stringify(report,null,2)+'\n');
  fs.writeFileSync(path.join(OUT,'report.sha256'),SHA(fs.readFileSync(f))+'  report.json\n');
  console.log(JSON.stringify({status:report.status,source:SOURCE,product:PRODUCT,build:report.build,
    controlPath:report.controlPath,
    bigScreen:report.bigScreen&&{status:report.bigScreen.status,rect:report.bigScreen.sample?.rect,
      overflow:report.bigScreen.cssOverflowDevicePx,handle:report.bigScreen.handle,ink:report.bigScreen.rasterInk,
      screenshot:report.bigScreen.screenshot,failures:report.bigScreen.failures},
    fullscreenPresentation:report.fullscreenPresentation&&{status:report.fullscreenPresentation.status,
      rect:report.fullscreenPresentation.sample?.rect,overflow:report.fullscreenPresentation.cssOverflowDevicePx,
      handle:report.fullscreenPresentation.handle,title:report.fullscreenPresentation.title,
      ink:report.fullscreenPresentation.rasterInk,screenshot:report.fullscreenPresentation.screenshot,
      failures:report.fullscreenPresentation.failures},
    network:report.network,errors:report.errors},null,2));
}
if(report.status!=='PASS_SCOPED_1920_BIGSCREEN_AND_APP_PRESENTATION')process.exitCode=1;
