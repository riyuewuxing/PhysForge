#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';

// O01-only cross-product gap: the real wedge geometry handle is apparatus-owned,
// while prior layer receipts exercise only the grating's local numeric group.
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const BASE='82b44b3f92484de2a68c4dfb41447af12ebb3dc3';
const SOURCE=(process.env.GITHUB_SHA||execFileSync('git',['rev-parse','HEAD'],{cwd:ROOT,encoding:'utf8'}).trim()).trim();
const PRODUCT=(process.env.PHYSFORGE_PRODUCT_SHA||BASE).trim();
const MODEL='optics-wave-interference';
const PRESET='air-wedge-flat-fringes';
const VIEWPORT={width:1440,height:900};
const LAYER_ID='apparatus';
const LAYER_LABEL='装置剖面 / 开口几何（薄膜厚度夸大）';
const HANDLE='wedge-angle';
const OUT=path.resolve(ROOT,'artifacts/dot-direct-o01-geometry-owner-layer');
const OFFLINE_HTML=path.join(OUT,'air-wedge-flat-fringes.html');
const SHA=b=>createHash('sha256').update(b).digest('hex');
const PINS=[
  ['simulations/optics-wave-interference/plugin.ts','ddc250b310194cab7d08758c81c7e15b96a53f18'],
  ['simulations/optics-wave-interference/presets.ts','c5eff48375cfe37128e4cceb4176df68e4c65ee6'],
  ['packages/sim-sdk/src/controlHandles.ts','27fb029fe8df212b028ec4f9c239353bfa63d46b'],
  ['apps/web/src/components/SimulationStage.tsx','12aad4dfd6561d97d97941f969cce131f5cff8cb'],
  ['apps/web/src/components/RightControlPanel.tsx','6a77cc6b45bfec5e07f01f0f8d90fcad9baa3730'],
  ['apps/singlefile-exporter/src/SingleFileApp.tsx','b31d22fb0f9de92ac57fdda73d00aaced7432cbc'],
  ['apps/singlefile-exporter/export.mjs','0e8099e5bec793ccf75c72a2d57f983a6eec17bc'],
  ['scripts/visual-audit.mjs','d16be8bfe52288d66dd30804c570b8ebee7d2c45'],
  ['apps/singlefile-exporter/package.json','fbd199d834391e0b58b32aa9d12ba30bb269bad9'],
  ['package.json','5a081f64af07ef1e07b9082db3aae743daece39e'],
  ['pnpm-lock.yaml','6dddf59a57557fb66e040ae4a11099a5794f7b9b'],
  ['pnpm-workspace.yaml','95979bd6743ecdc5de2dfc7b442eeb1dcf456741']
];
const report={
  schema:'physforge.dot-direct.o01.geometry-owner-layer.v1',
  base:BASE,source:SOURCE,productEquivalentTo:PRODUCT,model:MODEL,preset:PRESET,
  scope:'One safe classroom thin-film wedge geometry/layer-owner gate only. On air-wedge-flat-fringes at t=0, verify the real wedge-angle canvas handle is hit-testable while the actual apparatus layer is visible, disappears and ceases to resolve as the hovered handle while that layer is hidden, and returns at the same world/screen target when restored. Check unchanged optical model readbacks/camera, independent fringes and intensity layers, painted canvas change and exact pixel restoration on both actual Web and disconnected file://. No second stock, repeated optics physics, camera gestures, active cancellation, hardware, whole-model signoff, formal A–G claim, or ledger promotion.',
  pins:[],sourceGuards:null,offlineArtifact:null,hosts:[],network:[],pageErrors:[],completedAt:null,overall:'HOLD'
};
fs.mkdirSync(OUT,{recursive:true});
let browser=null,server=null,webContext=null,fileContext=null;
function gitBlob(file){return execFileSync('git',['rev-parse','HEAD:'+file],{cwd:ROOT,encoding:'utf8'}).trim();}
function readSource(file){return execFileSync('git',['show','HEAD:'+file],{cwd:ROOT,encoding:'utf8',maxBuffer:8*1024*1024});}
function check(row,name,pass,detail){
  row.checks.push({name,pass:Boolean(pass),detail});
  assert.ok(pass,name+': '+JSON.stringify(detail));
}
function selector(host){return host==='web'?'[data-testid="simulation-canvas"]':'[data-testid="sf-canvas"]';}
async function readState(page,host){
  return page.locator(selector(host)).evaluate(el=>{
    const json=s=>{try{return JSON.parse(s||'null');}catch{return null;}};
    return {rendered:json(el.dataset.waveOpticsRendered),direct:json(el.dataset.o01DirectTargets),
      rect:el.getBoundingClientRect().toJSON(),cursor:el.style.cursor,computedCursor:getComputedStyle(el).cursor};
  });
}
async function waitForLayerState(page,host,visible){
  await page.waitForFunction(({host,visible})=>{
    const canvas=document.querySelector(host==='web'?'[data-testid="simulation-canvas"]':'[data-testid="sf-canvas"]');
    if(!canvas)return false;
    const layer=host==='web'
      ?[...document.querySelectorAll('[data-testid="right-control-panel"] label')]
        .find(l=>l.textContent?.includes('装置剖面 / 开口几何（薄膜厚度夸大）'))?.querySelector('input[type="checkbox"]')
      :document.querySelector('[data-testid="sf-layer-apparatus"]');
    let d;try{d=JSON.parse(canvas.dataset.o01DirectTargets||'null');}catch{return false;}
    const has=d?.handles?.some(h=>h.id==='wedge-angle')===true;
    return !!layer&&layer.checked===visible&&Array.isArray(d?.layers)&&
      d.layers.includes('apparatus')===visible&&has===visible;
  },{host,visible},{timeout:12000});
}
async function openWebLayers(page){
  const summary=page.getByTestId('right-control-panel').locator('summary')
    .filter({hasText:'更多参数与图层'});
  await summary.waitFor({state:'visible',timeout:12000});
  const open=await summary.evaluate(el=>el.parentElement?.hasAttribute('open')===true);
  if(!open)await summary.click();
}
async function getLayerCheckbox(page,host){
  if(host==='file')return page.getByTestId('sf-layer-apparatus');
  await openWebLayers(page);
  const text=page.getByText(LAYER_LABEL,{exact:true});
  return text.locator('xpath=..').locator('input[type="checkbox"]');
}
async function canvasHash(page,host){
  const data=await page.locator(selector(host)).evaluate(el=>el.toDataURL('image/png'));
  assert.ok(data.startsWith('data:image/png;base64,'),'actual canvas backing image');
  return SHA(Buffer.from(data.split(',')[1],'base64'));
}
async function capture(page,host,label,row){
  const canvas=await page.locator(selector(host)).screenshot({animations:'disabled'});
  const canvasPath=host+'-'+label+'-canvas.png';
  fs.writeFileSync(path.join(OUT,canvasPath),canvas);
  row.screenshots.push({file:canvasPath,kind:'canvas-element',bytes:canvas.length,sha256:SHA(canvas),viewport:page.viewportSize()});
  const full=await page.screenshot({animations:'disabled'});
  const fullPath=host+'-'+label+'-page.png';
  fs.writeFileSync(path.join(OUT,fullPath),full);
  row.screenshots.push({file:fullPath,kind:'full-page',bytes:full.length,sha256:SHA(full),viewport:page.viewportSize()});
}
async function actualCanvasHit(page,host,point){
  return page.evaluate(({host,x,y})=>{
    const el=document.elementFromPoint(x,y);
    return {node:el?.nodeName??null,testId:el?.getAttribute('data-testid')??null,
      rect:document.querySelector(host==='web'?'[data-testid="simulation-canvas"]':'[data-testid="sf-canvas"]')?.getBoundingClientRect().toJSON()??null,
      innerWidth,innerHeight};
  },{host,...point});
}
async function setup(host,origin){
  const context=host==='web'?webContext:fileContext;
  const page=await context.newPage();page.setDefaultTimeout(16000);
  page.on('pageerror',e=>report.pageErrors.push(host+': '+e.message));
  page.on('console',m=>{if(m.type()==='error')report.pageErrors.push(host+': '+m.text());});
  if(host==='web'){
    await page.goto(origin+'/PhysForge/?model='+MODEL,{waitUntil:'networkidle',timeout:30000});
    await page.waitForFunction(id=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===id,MODEL);
    await selectPreset(page,PRESET,true);
  }else{
    await page.goto(pathToFileURL(OFFLINE_HTML).href,{waitUntil:'domcontentloaded',timeout:30000});
    const shell=page.getByTestId('singlefile-shell');
    await shell.waitFor({state:'visible',timeout:12000});
    assert.equal(await shell.getAttribute('data-model-id'),MODEL,'standalone model identity');
    assert.equal(new URL(page.url()).protocol,'file:','true file-origin standalone');
    assert.equal(await page.evaluate(()=>navigator.onLine),false,'disconnected file context');
  }
  await page.locator(selector(host)).waitFor({state:'visible',timeout:12000});
  return page;
}
function handlePoint(state,host){
  const h=state.direct?.handles?.find(x=>x.id===HANDLE);
  assert.ok(h,'actual direct target lists wedge-angle');
  const v=state.direct.viewport,r=state.rect;
  assert.ok(v&&Number.isFinite(v.width)&&Number.isFinite(v.height)&&v.width>0&&v.height>0,'measured direct viewport');
  const point={x:r.left+h.screen.x*r.width/v.width,y:r.top+h.screen.y*r.height/v.height};
  assert.ok(point.x>=r.left&&point.x<=r.right&&point.y>=r.top&&point.y<=r.bottom,'handle maps inside visible canvas');
  return {h,point};
}
async function installEventLog(page,host){
  await page.locator(selector(host)).evaluate(el=>{
    window.__o01OwnerLayerEvents=[];
    for(const type of ['pointermove','pointerdown','gotpointercapture','pointerup','lostpointercapture'])
      el.addEventListener(type,e=>window.__o01OwnerLayerEvents.push({
        type,pointerId:e.pointerId,pointerType:e.pointerType,trusted:e.isTrusted,
        captured:el.hasPointerCapture(e.pointerId),button:e.button
      }),true);
  });
}
async function events(page){return page.evaluate(()=>window.__o01OwnerLayerEvents||[]);}
async function runHost(host,origin){
  const row={host,preset:PRESET,status:'HOLD',checks:[],screenshots:[],before:null,hidden:null,restored:null,events:[],error:null};
  report.hosts.push(row);
  let page=null;
  try{
    page=await setup(host,origin);
    await installEventLog(page,host);
    const play=page.getByTestId(host==='web'?'btn-play-pause':'sf-play-pause');
    check(row,'O01 is a static analytic diagram and remains paused',await play.isDisabled(),'No optical time evolution is inferred.');
    const checkbox=await getLayerCheckbox(page,host);
    await page.evaluate(()=>{
      window.__o01LayerChanges=[];
      document.addEventListener('change',e=>{
        const input=e.target;
        const label=input?.closest?.('label');
        const isApparatus=input?.dataset?.testid==='sf-layer-apparatus'||
          label?.textContent?.includes('装置剖面 / 开口几何（薄膜厚度夸大）');
        if(isApparatus)window.__o01LayerChanges.push({checked:input.checked,trusted:e.isTrusted});
      },true);
    });
    let before=await readState(page,host);
    row.before=before;
    const p=before.rendered;
    check(row,'exact safe flat classroom wedge stock is loaded at t=0',
      p?.mode==='thin-film-wedge'&&p?.defectMode==='flat'&&p?.wedgeAngleDeg===0.012&&
      p?.wavelengthNm===589&&p?.refractiveIndexN2===1&&p?.outerTime===0&&before.direct?.time===0,
      {actual:p,expected:{mode:'thin-film-wedge',defectMode:'flat',wedgeAngleDeg:0.012,wavelengthNm:589,refractiveIndexN2:1,outerTime:0,directTime:0}});
    check(row,'apparatus and independent fringe/intensity layers begin visible',
      before.direct?.layers?.includes('apparatus')&&before.direct?.layers?.includes('fringes')&&before.direct?.layers?.includes('intensityCurve'),
      {layers:before.direct?.layers});
    let target=handlePoint(before,host);
    row.handle={id:target.h.id,world:target.h.world,screen:target.h.screen,point:target.point,viewport:before.direct.viewport};
    const hit=await actualCanvasHit(page,host,target.point);
    row.initialHit=hit;
    check(row,'world-to-CSS mapping resolves the actual visible canvas at the model-owned handle',hit.testId===
				selector(host).match(/testid="([^"]+)/)?.[1]&&hit.node==='CANVAS',hit);
    check(row,'actual apparatus layer checkbox starts checked',await checkbox.isChecked(),{checked:await checkbox.isChecked()});
    await page.mouse.move(target.point.x,target.point.y);
    await page.waitForFunction(({host})=>{
      const c=document.querySelector(host==='web'?'[data-testid="simulation-canvas"]':'[data-testid="sf-canvas"]');
      return !!c&&c.style.cursor==='pointer';
    },{host},{timeout:8000});
    row.hoverVisible={state:await readState(page,host),events:await events(page)};
    check(row,'real native browser hover resolves the layer-owned wedge handle',
      row.hoverVisible.state.cursor==='pointer'&&row.hoverVisible.events.some(e=>e.type==='pointermove'&&e.trusted),row.hoverVisible);
    await page.mouse.move(10,10);
    before=await readState(page,host);
    row.before=before;
    row.beforePixels=await canvasHash(page,host);
    await capture(page,host,'apparatus-visible',row);

    await checkbox.uncheck();
    await waitForLayerState(page,host,false);
    const hidden=await readState(page,host);
    row.hidden=hidden;
    row.layerEvents=await page.evaluate(()=>window.__o01LayerChanges||[]);
    check(row,'actual apparatus checkbox change was trusted and hides only the named layer',
      row.layerEvents.some(e=>e.checked===false&&e.trusted)&&
      !hidden.direct.layers.includes('apparatus')&&hidden.direct.layers.includes('fringes')&&hidden.direct.layers.includes('intensityCurve'),
      {layerEvents:row.layerEvents,layers:hidden.direct.layers});
    check(row,'the apparatus-owned geometry handle is absent from the actual direct targets',
      !hidden.direct.handles.some(h=>h.id===HANDLE),{handles:hidden.direct.handles});
    check(row,'hiding the apparatus does not change optical outputs, initial state or camera',
      JSON.stringify(hidden.rendered)===JSON.stringify(before.rendered)&&
      JSON.stringify(hidden.direct.viewport)===JSON.stringify(before.direct.viewport),
      {before:{rendered:before.rendered,viewport:before.direct.viewport},hidden:{rendered:hidden.rendered,viewport:hidden.direct.viewport}});
    const hiddenHit=await actualCanvasHit(page,host,target.point);
    row.hiddenHit=hiddenHit;
    await page.mouse.move(target.point.x,target.point.y);
    await page.waitForFunction(({host})=>{
      const c=document.querySelector(host==='web'?'[data-testid="simulation-canvas"]':'[data-testid="sf-canvas"]');
      const expected=host==='web'?'grab':'default';return !!c&&c.style.cursor===expected;
    },{host},{timeout:8000});
    const hiddenCursor=await page.locator(selector(host)).evaluate(el=>el.style.cursor);
    row.hiddenHover={cursor:hiddenCursor,expected:host==='web'?'grab':'default',events:await events(page),hit:hiddenHit};
    check(row,'real pointer hover over the old geometry point is no longer a handle hit',
      hiddenCursor!=='pointer'&&hiddenHit.testId===(host==='web'?'simulation-canvas':'sf-canvas'),
      row.hiddenHover);
    const beforeHiddenClick=await readState(page,host);
    await page.mouse.click(target.point.x,target.point.y);
    const afterHiddenClick=await readState(page,host);
    row.hiddenClick={events:await events(page),before:{rendered:beforeHiddenClick.rendered,viewport:beforeHiddenClick.direct.viewport},
      after:{rendered:afterHiddenClick.rendered,viewport:afterHiddenClick.direct.viewport}};
    check(row,'trusted click at the hidden handle point cannot change physics or camera',
      row.hiddenClick.events.some(e=>e.type==='pointerdown'&&e.trusted)&&
      JSON.stringify(afterHiddenClick.rendered)===JSON.stringify(beforeHiddenClick.rendered)&&
      JSON.stringify(afterHiddenClick.direct.viewport)===JSON.stringify(beforeHiddenClick.direct.viewport),row.hiddenClick);
    await page.mouse.move(10,10);
    row.hiddenPixels=await canvasHash(page,host);
    check(row,'actual apparatus hide changes painted canvas pixels',
      row.hiddenPixels!==row.beforePixels,{before:row.beforePixels,hidden:row.hiddenPixels});
    await page.mouse.move(10,10);
    await capture(page,host,'apparatus-hidden',row);

    await checkbox.check();
    await waitForLayerState(page,host,true);
    const restored=await readState(page,host);
    const restoredTarget=handlePoint(restored,host);
    row.restored=restored;
    row.restoredHandle={id:restoredTarget.h.id,world:restoredTarget.h.world,screen:restoredTarget.h.screen,point:restoredTarget.point};
    check(row,'restoring the real layer checkbox was trusted',
      (await page.evaluate(()=>window.__o01LayerChanges||[])).some(e=>e.checked===true&&e.trusted),
      await page.evaluate(()=>window.__o01LayerChanges||[]));
    check(row,'restoring the real layer returns the same model handle, exact point and camera',
      restoredTarget.h.id===target.h.id&&JSON.stringify(restoredTarget.h.world)===JSON.stringify(target.h.world)&&
      JSON.stringify(restoredTarget.h.screen)===JSON.stringify(target.h.screen)&&
      JSON.stringify(restored.direct.viewport)===JSON.stringify(before.direct.viewport)&&
      Math.abs(restoredTarget.point.x-target.point.x)<0.01&&Math.abs(restoredTarget.point.y-target.point.y)<0.01,
      {before:row.handle,restored:row.restoredHandle,viewport:restored.direct.viewport});
    check(row,'restored input and optical readbacks remain exactly at the original static stock',
      JSON.stringify(restored.rendered)===JSON.stringify(before.rendered),{before:before.rendered,restored:restored.rendered});
    await page.mouse.move(restoredTarget.point.x,restoredTarget.point.y);
    await page.waitForFunction(({host})=>{
      const c=document.querySelector(host==='web'?'[data-testid="simulation-canvas"]':'[data-testid="sf-canvas"]');
      return !!c&&c.style.cursor==='pointer';
    },{host},{timeout:8000});
    const restoredHover=await page.locator(selector(host)).evaluate(el=>el.style.cursor);
    check(row,'restored geometry location is again the actual native handle hit target',
      restoredHover==='pointer'&&(await actualCanvasHit(page,host,restoredTarget.point)).testId===
        (host==='web'?'simulation-canvas':'sf-canvas'),{cursor:restoredHover,point:restoredTarget.point});
    await page.locator(selector(host)).evaluate(()=>{window.__o01OwnerLayerEvents=[];});
    await page.mouse.click(restoredTarget.point.x,restoredTarget.point.y);
    const clickEvents=await events(page);
    const afterRestoredClick=await readState(page,host);
    row.restoredClick={events:clickEvents,rendered:afterRestoredClick.rendered,viewport:afterRestoredClick.direct.viewport};
    check(row,'restored handle receives real trusted pointer capture with no drag mutation',
      clickEvents.some(e=>e.type==='pointerdown'&&e.trusted)&&
      clickEvents.some(e=>e.type==='gotpointercapture'&&e.trusted)&&
      clickEvents.some(e=>e.type==='lostpointercapture'&&e.trusted)&&
      JSON.stringify(afterRestoredClick.rendered)===JSON.stringify(before.rendered)&&
      JSON.stringify(afterRestoredClick.direct.viewport)===JSON.stringify(before.direct.viewport),row.restoredClick);
    await page.mouse.move(10,10);
    const pixels=await canvasHash(page,host);
    row.pixelComparison={before:row.beforePixels,hidden:row.hiddenPixels,restored:pixels,restoredExactly:row.beforePixels===pixels};
    check(row,'restored canvas pixels are byte-identical to the initial apparatus-visible static scene',
      row.beforePixels===pixels,row.pixelComparison);
    await capture(page,host,'apparatus-restored',row);
    row.events=await events(page);
    row.status=row.checks.every(c=>c.pass)?'SCOPED_PASS':'HOLD';
  }catch(e){row.status='HOLD';row.error=String(e?.stack||e);}
  finally{if(page)await page.close().catch(()=>{});}
  return row;
}
async function main(){
  assert.equal(execFileSync('git',['rev-parse','HEAD'],{cwd:ROOT,encoding:'utf8'}).trim(),SOURCE,'exact audit source commit');
  assert.equal(PRODUCT,BASE,'exact O01 product baseline R491');
  report.pins=PINS.map(([file,expected])=>({path:file,expected,actual:gitBlob(file)}));
  for(const p of report.pins)assert.equal(p.actual,p.expected,'source pin changed: '+p.path);
  const plugin=readSource('simulations/optics-wave-interference/plugin.ts');
  const presets=readSource('simulations/optics-wave-interference/presets.ts');
  const handles=readSource('packages/sim-sdk/src/controlHandles.ts');
  const stage=readSource('apps/web/src/components/SimulationStage.tsx');
  const panel=readSource('apps/web/src/components/RightControlPanel.tsx');
  const fileApp=readSource('apps/singlefile-exporter/src/SingleFileApp.tsx');
  report.sourceGuards={
    exactStockExists:presets.includes("id: 'air-wedge-flat-fringes'"),
    actualWedgeHandleRequiresApparatus:plugin.includes("id:'wedge-angle'")&&plugin.includes("requiredLayer:'apparatus',showLabelWhenIdle:false"),
    sharedHitTesterFiltersRequiredLayer:handles.includes("return handles.filter(h=>!h.requiredLayer||layers.has(h.requiredLayer));"),
    webDirectTargetsAndHitTestingUseActiveLayerSet:stage.includes("canvas.dataset.o01DirectTargets=JSON.stringify")&&
      stage.includes("visibleControlHandles(optics.getControlHandles?.(drawState,pm,vp)??[],layers)")&&
      stage.includes("pickControlHandle")&&stage.includes("readDisplayedLayers()")&&
      stage.includes("canvas.style.cursor = nearestId ? 'pointer' : 'grab'"),
    webHasActualLayerCheckbox:panel.includes("更多参数与图层")&&panel.includes("onToggleLayer(layer.id)"),
    offlineTargetsAndHitTestingUseActiveLayerSet:fileApp.includes("canvas.dataset.o01DirectTargets=JSON.stringify")&&
      fileApp.includes("new Set(cur.activeLayers)")&&fileApp.includes("pickControlHandle(")&&
      fileApp.includes("canvas.style.cursor=id?'pointer':'default'"),
    offlineHasActualCanvasAndApparatusLayer:fileApp.includes('data-testid="sf-canvas"')&&
      fileApp.includes("data-testid={'sf-layer-'+layer.id}"),
    separateFringeAndIntensityLayerContracts:plugin.includes("id: 'fringes'")&&plugin.includes("id: 'intensityCurve'")
  };
  for(const [key,value] of Object.entries(report.sourceGuards))assert.ok(value,'exact R491 source contract failed: '+key);
  const stdout=execFileSync(process.execPath,[path.join(ROOT,'apps/singlefile-exporter/export.mjs'),
    '--model',MODEL,'--preset',PRESET,'--out',OFFLINE_HTML],
    {cwd:ROOT,encoding:'utf8',timeout:300000,maxBuffer:8*1024*1024});
  const html=fs.readFileSync(OFFLINE_HTML);
  report.offlineArtifact={path:path.relative(ROOT,OFFLINE_HTML),bytes:html.length,sha256:SHA(html),
    builtFrom:SOURCE,productEquivalentTo:PRODUCT,model:MODEL,preset:PRESET,status:'BUILT_FROM_EXACT_R491_PRODUCT',
    stdout:stdout.trim().slice(-1200)};
  browser=await launchBrowser();
  const started=await startDistServer();server=started.server;
  webContext=await browser.newContext({viewport:VIEWPORT,deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
  await webContext.route('**/*',route=>{
    let u;try{u=new URL(route.request().url());}catch{return route.continue();}
    if((u.protocol==='http:'||u.protocol==='https:')&&u.origin!==started.origin){
      report.network.push({host:'web',url:u.href});return route.abort();
    }
    return route.continue();
  });
  fileContext=await browser.newContext({viewport:VIEWPORT,deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',offline:true});
  await fileContext.route('**/*',route=>{
    let u;try{u=new URL(route.request().url());}catch{return route.continue();}
    if(u.protocol==='http:'||u.protocol==='https:'){report.network.push({host:'file',url:u.href});return route.abort();}
    return route.continue();
  });
  await runHost('web',started.origin);
  await runHost('file',started.origin);
  if(report.network.length)report.overall='HOLD_EXTERNAL_NETWORK';
  else if(report.pageErrors.length)report.overall='HOLD_BROWSER_ERRORS';
  else report.overall=report.hosts.length===2&&report.hosts.every(r=>r.status==='SCOPED_PASS')?
    'PASS_SCOPED_O01_GEOMETRY_OWNER_LAYER':'HOLD_O01_GEOMETRY_OWNER_LAYER';
}
try{await main();}
catch(e){report.overall='HOLD';report.fatal=String(e?.stack||e);}
finally{
  report.completedAt=new Date().toISOString();
  const out=path.join(OUT,'report.json');
  fs.writeFileSync(out,JSON.stringify(report,null,2)+'\n');
  fs.writeFileSync(path.join(OUT,'report.sha256'),SHA(fs.readFileSync(out))+'  report.json\n');
  process.stdout.write(JSON.stringify(report,null,2)+'\n');
  if(fileContext)await fileContext.close().catch(()=>{});
  if(webContext)await webContext.close().catch(()=>{});
  if(browser)await browser.close().catch(()=>{});
  if(server)await new Promise(resolve=>server.close(resolve));
  if(report.overall!=='PASS_SCOPED_O01_GEOMETRY_OWNER_LAYER')process.exitCode=1;
}
