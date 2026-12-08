import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

// Retry only the R264 Web 1920x1080 big-screen and app-presentation spots.
// R261 Web mode/role PASS, R254+ R261 geometry, R264 standalone modes and
// compact screenshot are inputs; none are replayed here.
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const MODEL='wave-2d-ripple-fdtd',PRESET='fdtd-double-slit-fast';
const OUT=path.resolve(ROOT,'artifacts/dot-direct-w02-presentation-retry');
const DIST=path.resolve(ROOT,'apps/web/dist');
const SOURCE=(process.env.GITHUB_SHA||execFileSync('git',['rev-parse','HEAD'],{cwd:ROOT,encoding:'utf8'}).trim()).trim();
const PRODUCT=(process.env.PHYSFORGE_PRODUCT_SHA||SOURCE).trim();
const UI_SOURCE_REF='dd6746e33a7df65e32de6d417ab247fe8ad5aac7';
const PREVIOUS_RUN={runId:'48089902866',artifactId:'16181046470',result:'R264 Web large/app-fullscreen-presentation held waiting for btn-big-screen; standalone and compact evidence already passed.'};
const SHA=b=>createHash('sha256').update(b).digest('hex');
const SOURCES=['apps/web/src/App.tsx','apps/web/src/components/SimulationStage.tsx',
  'simulations/wave-2d-ripple-fdtd/engine.ts','simulations/wave-2d-ripple-fdtd/plugin.ts',
  'scripts/audit-dot-direct-w02-presentation-retry.mjs'];
const report={
  schema:'physforge.dot-direct.w02-presentation-retry.v1',
  scope:'Retry only Web 1920x1080 big-screen and application fullscreen-presentation visual visibility; actual controls only. Do not rerun Web mode roles, native geometry, offline host, compact 1280, or physics.',
  sourceCommit:SOURCE,productSource:PRODUCT,uiSourceReference:UI_SOURCE_REF,
  model:MODEL,preset:PRESET,previousReceipt:PREVIOUS_RUN,sourceFiles:[],build:null,browser:null,
  controlPath:null,bigScreen:null,fullscreenPresentation:null,errors:[],network:[],
  reusedEvidence:[
    'R261 actual Web four-mode live role-set PASS (not repeated)',
    'R254 both-host native slit-separation, hidden-layer and post-time-lock PASS (not repeated)',
    'R264 disconnected file all-four-mode and 1280x720 compact screenshot PASS (not repeated)'
  ],
  limitations:['One model, one 1920x1080 viewport only.','App fullscreen-presentation is tested through the product UI toggle, not operating-system/browser fullscreen or a physical projector.','No solver steps or parameter edits in this retry.','No 4K, physical display, touch device, formal whole-model A–G signoff, or broader W02 closure claim.'],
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
  state:JSON.parse(el.dataset.rippleRendered||'null'),
  view:JSON.parse(el.dataset.rippleView||'null'),
  rect:el.getBoundingClientRect().toJSON(),
  viewport:{width:window.innerWidth,height:window.innerHeight}
}));
const sync=async p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
function verifyVisibleDoubleSlit(sample,label){
  const s=sample.state;assert.ok(s,label+' actual rendered state');
  assert.equal(s.mode,'double-slit',label+' active double-slit mode');
  assert.equal(s.fieldTime,0,label+' remains at exact t=0');
  assert.equal(s.stepsRun,0,label+' no solver replay');
  assert.equal(s.geometry?.valid,true,label+' valid geometry');
  assert.equal(s.geometry?.apertures?.length,2,label+' two actual openings');
  const width=s.slitWidthCells,sep=s.slitSepCells;
  const first=Math.round(75-(width-1)/2-sep/2),expected=[first,first+sep];
  for(let i=0;i<2;i++){
    assert.equal(s.geometry.apertures[i].firstJ,expected[i],label+' independent aperture '+i+' start');
    assert.equal(s.geometry.apertures[i].lastJ,expected[i]+width-1,label+' independent aperture '+i+' end');
  }
  return s;
}
function handlePoint(sample){
  const v=sample.view,r=sample.rect,s=sample.state,a=s.geometry.apertures[0];
  const ppm=Math.max(1e-6,Math.min(Math.max(1,v.width),Math.max(1,v.height))*.24*Math.max(1e-6,v.scale));
  const world={x:-.5,y:(75-a.centerJ)*.05};
  const local={x:v.width*.45+(Number(v.offsetX)||0)+world.x*ppm,
    y:v.height*.5+(Number(v.offsetY)||0)-world.y*ppm};
  const page={x:r.left+local.x,y:r.top+local.y};
  assert.ok(local.x>=0&&local.y>=0&&local.x<r.width&&local.y<r.height,'actual slit-separation handle anchor lies within canvas');
  assert.ok(page.x>=0&&page.y>=0&&page.x<sample.viewport.width&&page.y<sample.viewport.height,'actual G handle point lies within viewport');
  return {world,local,page,ppm,canvasRect:r,viewport:sample.view};
}
async function assertCanvasAnchor(p,point,label){
  const result=await p.evaluate(({x,y})=>{
    const target=document.elementFromPoint(x,y),canvas=document.querySelector('[data-testid="simulation-canvas"]');
    return {isExactCanvas:target===canvas,tag:target?.tagName??null,testId:target instanceof HTMLElement?target.dataset.testid??null:null};
  },{x:point.page.x,y:point.page.y});
  assert.equal(result.isExactCanvas,true,label+' actual G anchor hit-test resolves to the model canvas, not an overlay');
  return result;
}
async function screenshot(p,label){
  const bytes=await p.screenshot({animations:'disabled'}),file=label+'.png';
  fs.writeFileSync(path.join(OUT,file),bytes);
  return {file,bytes:bytes.length,sha256:SHA(bytes),viewport:p.viewportSize()};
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
let browser,server,origin;
try{
  if(report.errors.length)throw Error(report.errors.join('\n'));
  const app=fs.readFileSync(path.join(ROOT,'apps/web/src/App.tsx'),'utf8');
  assert.ok(app.includes('data-testid="btn-tools-menu"')&&app.includes('data-testid="tools-menu"')&&
    app.includes('data-testid="btn-big-screen"')&&app.includes('data-testid="btn-fullscreen-speech"'),
    'R266 App.tsx contains real tools menu, big-screen and app-presentation controls');
  assert.ok(app.indexOf('data-testid="tools-menu"')<app.indexOf('data-testid="btn-big-screen"'),
    'big-screen toggle is nested in the tools menu, not the top bar');
  report.sourceContract='R266 App.tsx confirms btn-big-screen belongs to the tools menu; retry will open tools first and use the real button.';
  report.build=verifyBuild();if(report.build.status!=='VERIFIED')throw Error('exact Web product build provenance mismatch');
  const started=await startDistServer();server=started.server;origin=started.origin;
  browser=await launchBrowser();report.browser=browser.version();
  const context=await browser.newContext({viewport:{width:1920,height:1080},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
  const p=await context.newPage();p.setDefaultTimeout(18000);
  p.on('pageerror',e=>report.errors.push('pageerror: '+e.message));
  p.on('console',m=>{if(m.type()==='error')report.errors.push('console: '+m.text());});
  p.on('request',q=>{if(/^https?:\/\//.test(q.url())&&new URL(q.url()).origin!==origin)report.network.push(q.url());});
  p.on('response',r=>{if(r.status()>=400)report.errors.push(r.status()+' '+r.url());});
  await p.goto(origin+'/PhysForge/?model='+encodeURIComponent(MODEL),{waitUntil:'domcontentloaded'});
  await p.waitForFunction(model=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===model,MODEL,{timeout:20000});
  await by(p,'preset-select').selectOption(PRESET);
  await p.waitForFunction(()=>{
    const s=JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.rippleRendered||'null');
    return s?.mode==='double-slit'&&s.slitSepCells===30&&s.slitWidthCells===5&&s.fieldTime===0&&s.stepsRun===0;
  },undefined,{timeout:16000});
  await sync(p);
  const initial=await read(p);verifyVisibleDoubleSlit(initial,'R264 retry exact stock');
  report.stock={preset:PRESET,params:{mode:initial.state.mode,slitSepCells:initial.state.slitSepCells,
    slitWidthCells:initial.state.slitWidthCells},canvasRect:initial.rect,view:initial.view,viewport:initial.viewport};
  await p.evaluate(()=>{
    window.__w02PresentationClicks=[];
    document.addEventListener('click',e=>{
      const button=e.target instanceof Element?e.target.closest('button'):null;
      const id=button?.getAttribute('data-testid');
      if(['btn-tools-menu','btn-big-screen','btn-fullscreen-speech'].includes(id))
        window.__w02PresentationClicks.push({id,isTrusted:e.isTrusted,text:(button.innerText||button.getAttribute('aria-label')||'').trim()});
    },true);
  });

  const tools=by(p,'btn-tools-menu');
  await tools.waitFor({state:'visible',timeout:10000});
  if(await tools.getAttribute('aria-expanded')!=='true')await tools.click();
  await by(p,'tools-menu').waitFor({state:'visible',timeout:10000});
  const big=by(p,'btn-big-screen');
  const diagnostic={
    topbarActions:await by(p,'topbar-actions').evaluate(el=>el.innerText.trim()),
    toolsExpanded:await tools.getAttribute('aria-expanded'),
    menuButtons:await by(p,'tools-menu').locator('button').evaluateAll(xs=>xs.map(b=>({
      testId:b.getAttribute('data-testid'),text:(b.innerText||b.getAttribute('aria-label')||'').trim(),disabled:b.disabled
    }))),
    bigButtonCount:await big.count(),
    bigButtonAncestor:await big.count()?await big.evaluate(el=>el.closest('[data-testid="tools-menu"]')?.getAttribute('data-testid')||null):null
  };
  assert.ok(diagnostic.bigButtonCount===1&&diagnostic.bigButtonAncestor==='tools-menu',
    'actual big-screen button is present inside expanded real tools menu; diagnostic='+JSON.stringify(diagnostic));
  await big.waitFor({state:'visible',timeout:10000});
  await big.click();
  await p.waitForFunction(()=>document.querySelector('[data-testid="app-shell"]')?.classList.contains('big-screen-mode'),undefined,{timeout:12000});
  if(await tools.getAttribute('aria-expanded')==='true')await tools.click();
  await by(p,'tools-menu').waitFor({state:'hidden',timeout:10000});
  await sync(p);
  let sample=await read(p);verifyVisibleDoubleSlit(sample,'1920 big-screen product state');
  const anchor=handlePoint(sample);const hit=await assertCanvasAnchor(p,anchor,'1920 big-screen');
  const rect=sample.rect,viewport=sample.viewport;
  assert.ok(rect.width>0&&rect.height>0&&rect.left>=0&&rect.top>=0&&rect.right<=viewport.width&&rect.bottom<=viewport.height,
    '1920 big-screen simulation canvas remains fully in the app viewport');
  const bigShot=await screenshot(p,'w02-1920-big-screen');
  const clicks=await p.evaluate(()=>window.__w02PresentationClicks||[]);
  assert.ok(clicks.some(x=>x.id==='btn-tools-menu'&&x.isTrusted),'actual tools menu button click was trusted');
  assert.ok(clicks.some(x=>x.id==='btn-big-screen'&&x.isTrusted),'actual big-screen button click was trusted');
  report.controlPath={result:'PASS',diagnostic,actualTrustedClicks:clicks.filter(x=>['btn-tools-menu','btn-big-screen'].includes(x.id))};
  report.bigScreen={result:'PASS_SCOPED_1920_BIG_SCREEN',viewport,canvasRect:rect,view:sample.view,
    appShellClass:await by(p,'app-shell').getAttribute('class'),GHandle:anchor,hit,screenshot:bigShot};

  const presentation=by(p,'btn-fullscreen-speech');
  await presentation.waitFor({state:'visible',timeout:10000});
  await presentation.click();
  await by(p,'fullscreen-title').waitFor({state:'visible',timeout:12000});
  await p.waitForFunction(()=>document.querySelector('[data-testid="fullscreen-title"]')&&
    getComputedStyle(document.querySelector('[data-testid="topbar"]')).display==='none',undefined,{timeout:12000});
  await sync(p);
  sample=await read(p);verifyVisibleDoubleSlit(sample,'app fullscreen-presentation product state');
  const fsAnchor=handlePoint(sample),fsHit=await assertCanvasAnchor(p,fsAnchor,'app fullscreen-presentation');
  const fsRect=sample.rect,fsViewport=sample.viewport;
  assert.ok(fsRect.width>0&&fsRect.height>0&&fsRect.left>=0&&fsRect.top>=0&&fsRect.right<=fsViewport.width&&fsRect.bottom<=fsViewport.height,
    'app fullscreen-presentation simulation canvas remains fully in viewport');
  const titleRect=await by(p,'fullscreen-title').boundingBox();
  assert.ok(titleRect&&titleRect.width>0&&titleRect.height>0,'actual presentation title has measurable visible box');
  const fsShot=await screenshot(p,'w02-1920-app-fullscreen-presentation');
  const clicks2=await p.evaluate(()=>window.__w02PresentationClicks||[]);
  assert.ok(clicks2.some(x=>x.id==='btn-fullscreen-speech'&&x.isTrusted),'actual fullscreen-presentation button click was trusted');
  report.fullscreenPresentation={result:'PASS_SCOPED_1920_APP_FULLSCREEN_PRESENTATION',viewport:fsViewport,canvasRect:fsRect,
    view:sample.view,actualTitleRect:titleRect,topbarHidden:true,GHandle:fsAnchor,hit:fsHit,screenshot:fsShot,
    actualTrustedClick:clicks2.find(x=>x.id==='btn-fullscreen-speech')};
  await context.close();
  if(report.network.length)throw Error('unexpected external network requests: '+report.network.join(', '));
  if(report.errors.length)throw Error(report.errors.join('\n'));
  report.status='PASS_SCOPED_1920_BIGSCREEN_AND_APP_PRESENTATION';
}catch(e){report.status='HOLD';report.errors.push(String(e?.stack||e));}
finally{
  if(browser)await browser.close().catch(()=>{});
  if(server)await new Promise(resolve=>server.close(resolve));
  report.completedAt=new Date().toISOString();
  const f=path.join(OUT,'report.json');fs.writeFileSync(f,JSON.stringify(report,null,2)+'\n');
  fs.writeFileSync(path.join(OUT,'report.sha256'),SHA(fs.readFileSync(f))+'  report.json\n');
  console.log(JSON.stringify({status:report.status,source:SOURCE,product:PRODUCT,build:report.build,
    controlPath:report.controlPath&&{result:report.controlPath.result,bigButtonCount:report.controlPath.diagnostic.bigButtonCount,
      bigButtonAncestor:report.controlPath.diagnostic.bigButtonAncestor},
    bigScreen:report.bigScreen&&{result:report.bigScreen.result,canvas:report.bigScreen.canvasRect,screenshot:report.bigScreen.screenshot},
    fullscreenPresentation:report.fullscreenPresentation&&{result:report.fullscreenPresentation.result,canvas:report.fullscreenPresentation.canvasRect,
      title:report.fullscreenPresentation.actualTitleRect,screenshot:report.fullscreenPresentation.screenshot},
    network:report.network,errors:report.errors},null,2));
}
if(report.status!=='PASS_SCOPED_1920_BIGSCREEN_AND_APP_PRESENTATION')process.exitCode=1;
