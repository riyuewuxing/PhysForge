#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';

// One O01 whole-scope delta only: when the real apparatus layer is hidden,
// its model-local scalar group must cease to be visible and hit-testable.
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const BASE='a7afac1b55354ebebefeb55558e6f2e55ab9c10d';
const SOURCE=(process.env.GITHUB_SHA||execFileSync('git',['rev-parse','HEAD'],{cwd:ROOT,encoding:'utf8'}).trim()).trim();
const PRODUCT=(process.env.PHYSFORGE_PRODUCT_SHA||BASE).trim();
const WEB_ONLY=process.argv.includes('--web-only');
const MODEL='optics-wave-interference';
const PRESET='grating-rational-missing';
const GROUP='o01-grating-inputs';
const GROUP_TESTID='direct-scalar-'+GROUP;
const VIEWPORT={width:1440,height:900};
const EXPECTED={mode:'single-slit-grating',wavelengthNm:500,slitWidthMicron:2,gratingPitchMicron:5,slitCountN:6};
const LAYERS={
  apparatus:'装置剖面 / 开口几何（薄膜厚度夸大）',
  fringes:'波长示意色 · 归一化干涉/衍射图样',
  intensityCurve:'中心截面归一化光强 I/I₀'
};
const OUT=path.resolve(ROOT,'artifacts/dot-direct-o01-apparatus-layer');
const OFFLINE_HTML=path.join(OUT,'grating-rational-missing.html');
const SHA=b=>createHash('sha256').update(b).digest('hex');
const PINS=[
  ['simulations/optics-wave-interference/plugin.ts','ddc250b310194cab7d08758c81c7e15b96a53f18'],
  ['simulations/optics-wave-interference/presets.ts','c5eff48375cfe37128e4cceb4176df68e4c65ee6'],
  ['simulations/optics-wave-interference/engine.ts','d367b362ea9024128a56a06e35942a9fe539c27a'],
  ['simulations/optics-wave-interference/sceneGeometry.ts','ba3c79811da75305088087c0ca8ec9897683646f'],
  ['apps/web/src/components/DirectScalarControls.tsx','ecaa74fd710cc2bfd2ca9d33a8425302ed532eb8'],
  ['apps/web/src/components/SimulationStage.tsx','ba809390414e80796bebd14a65d1dc8b1c7fc5e1'],
  ['apps/web/src/components/RightControlPanel.tsx','efac3d0d7d139e90e03513148dd24e8ec9439a62'],
  ['apps/singlefile-exporter/src/SingleFileApp.tsx','7c2d8e9e69e54054f3a95994920d801c05187f3f'],
  ['apps/singlefile-exporter/export.mjs','95ebdc93b3b0e132f4d81fb29feed30c2842331a'],
  ['apps/singlefile-exporter/package.json','fbd199d834391e0b58b32aa9d12ba30bb269bad9'],
  ['packages/sim-sdk/src/visualKit.ts','fd2964fd757e77b2473f167a4df79a81a3540832'],
  ['scripts/visual-audit.mjs','d16be8bfe52288d66dd30804c570b8ebee7d2c45'],
  ['package.json','5a081f64af07ef1e07b9082db3aae743daece39e'],
  ['pnpm-lock.yaml','6dddf59a57557fb66e040ae4a11099a5794f7b9b'],
  ['pnpm-workspace.yaml','95979bd6743ecdc5de2dfc7b442eeb1dcf456741']
];
const report={
  schema:'physforge.dot-direct.o01.apparatus-layer-gate.v1',
  base:BASE,source:SOURCE,productEquivalentTo:PRODUCT,model:MODEL,preset:PRESET,group:GROUP,
  scope:'One model-specific hidden-layer gate only: on the exact O01 grating-rational-missing stock, verify the real apparatus layer checkbox removes the apparatus-required local scalar control from visual and pointer hit testing, preserves independently drawn fringes/intensity layer state and all physical readbacks at t=0, then restores the same control. Both 1440×900 web and disconnected file://. Does not repeat wavelength edits/physics, wedge/Newton witnesses, actual geometry drag, whole-model O01 acceptance, physical touch hardware, or formal qualification.',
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
async function readRendered(page,host){
  return page.locator(selector(host)).evaluate(el=>{
    try{return JSON.parse(el.dataset.waveOpticsRendered||'null');}catch{return null;}
  });
}
async function waitRendered(page,host){
  await page.waitForFunction(sel=>{
    const c=document.querySelector(sel);if(!c)return false;
    try{const d=JSON.parse(c.dataset.waveOpticsRendered||'null');return d?.mode==='single-slit-grating'&&d?.t===0&&d?.outerTime===0&&d?.gratingValid===1;}catch{return false;}
  },selector(host),{timeout:18000});
  return readRendered(page,host);
}
async function rawCanvasHash(page,host){
  const png=await page.locator(selector(host)).evaluate(canvas=>canvas.toDataURL('image/png'));
  assert.ok(png.startsWith('data:image/png;base64,'),'actual canvas backing store is available');
  return SHA(Buffer.from(png.split(',')[1],'base64'));
}
async function capture(page,host,label,row){
  const bytes=await page.locator(selector(host)).screenshot({animations:'disabled'});
  const file=host+'-'+label+'-canvas.png';
  fs.writeFileSync(path.join(OUT,file),bytes);
  const item={file,bytes:bytes.length,sha256:SHA(bytes),kind:'model-canvas',viewport:page.viewportSize()};
  row.screenshots.push(item);
  const full=await page.screenshot({animations:'disabled'});
  const pageFile=host+'-'+label+'-page.png';
  fs.writeFileSync(path.join(OUT,pageFile),full);
  row.screenshots.push({file:pageFile,bytes:full.length,sha256:SHA(full),kind:'full-page',viewport:page.viewportSize()});
  return item;
}
async function openWebLayers(page){
  const summary=page.getByTestId('right-control-panel').locator('summary').filter({hasText:'更多参数与图层'});
  await summary.waitFor({state:'visible',timeout:12000});
  const open=await summary.evaluate(el=>el.parentElement?.hasAttribute('open')===true);
  if(!open)await summary.click();
}
async function getLayerCheckbox(page,host,id){
  if(host==='file')return page.getByTestId('sf-layer-'+id);
  await openWebLayers(page);
  const text=page.getByText(LAYERS[id],{exact:true});
  return text.locator('xpath=..').locator('input[type="checkbox"]');
}
async function groupHit(page,point){
  return page.evaluate(({x,y})=>Boolean(document.elementFromPoint(x,y)?.closest('[data-testid="direct-scalar-o01-grating-inputs"]')),point);
}
async function waitGroupVisible(page,visible){
  await page.waitForFunction(({id,visible})=>{
    const el=document.querySelector('[data-testid="'+id+'"]');
    const actual=!!el&&el.getClientRects().length>0&&getComputedStyle(el).visibility!=='hidden'&&!el.closest('[hidden]');
    return actual===visible;
  },{id:GROUP_TESTID,visible},{timeout:12000});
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
    assert.equal(await shell.getAttribute('data-model-id'),MODEL,'standalone app model identity');
  }
  await page.locator(selector(host)).waitFor({state:'visible',timeout:12000});
  return page;
}
async function runHost(host,origin){
  const row={host,preset:PRESET,status:'HOLD',checks:[],screenshots:[],before:null,hidden:null,restored:null,groupPoint:null,error:null};
  report.hosts.push(row);
  let page=null;
  try{
    page=await setup(host,origin);
    const play=page.getByTestId(host==='web'?'btn-play-pause':'sf-play-pause');
    check(row,'O01 is static and remains paused',await play.isDisabled(),'No optical time evolution is inferred.');
    const params=await readRendered(page,host);
    row.before=params;
    check(row,'exact stock mode and independent grating validity',params?.mode===EXPECTED.mode&&params?.wavelengthNm===EXPECTED.wavelengthNm&&
      params?.slitWidthMicron===EXPECTED.slitWidthMicron&&params?.gratingPitchMicron===EXPECTED.gratingPitchMicron&&
      params?.slitCountN===EXPECTED.slitCountN&&params?.gratingValid===1&&params?.missingOrderRatio===2.5&&
      params?.missingOrderCount===2&&params?.firstMissingOrder===5&&params?.t===0&&params?.outerTime===0,
      {actual:params,expected:{...EXPECTED,missingOrderRatio:2.5,missingOrderCount:2,firstMissingOrder:5,t:0,outerTime:0}});
    const group=page.getByTestId(GROUP_TESTID);
    await waitGroupVisible(page,true);
    check(row,'object-local grating input group is real and hit-testable while its apparatus layer is visible',
      await group.isVisible(),{testId:GROUP_TESTID});
    const rect=await group.boundingBox();
    check(row,'apparatus-required group has a measurable live pointer target',!!rect&&rect.width>=40&&rect.height>=20,{rect});
    const point={x:rect.x+rect.width/2,y:rect.y+rect.height/2};
    row.groupPoint=point;
    check(row,'actual pointer hit-test resolves the visible local group',await groupHit(page,point),{point});
    const apparatus=await getLayerCheckbox(page,host,'apparatus');
    const fringes=await getLayerCheckbox(page,host,'fringes');
    const curve=await getLayerCheckbox(page,host,'intensityCurve');
    check(row,'three stock layers start visible',await apparatus.isChecked()&&await fringes.isChecked()&&await curve.isChecked(),
      {apparatus:await apparatus.isChecked(),fringes:await fringes.isChecked(),intensityCurve:await curve.isChecked()});
    const beforePixels=await rawCanvasHash(page,host);
    const beforeImage=await capture(page,host,'before',row);

    await apparatus.uncheck();
    await page.waitForFunction(({host})=>{
      const id=host==='web'?'simulation-canvas':'sf-canvas';
      const c=document.querySelector('[data-testid="'+id+'"]');
      const a=host==='web'
        ?[...document.querySelectorAll('[data-testid="right-control-panel"] label')].find(l=>l.textContent?.includes('装置剖面 / 开口几何（薄膜厚度夸大）'))?.querySelector('input[type="checkbox"]')
        :document.querySelector('[data-testid="sf-layer-apparatus"]');
      return !!c&&a?.checked===false;
    },{host},{timeout:10000});
    await waitGroupVisible(page,false);
    const hiddenHit=await groupHit(page,point);
    row.hidden={rendered:await readRendered(page,host),apparatus:await apparatus.isChecked(),
      fringes:await fringes.isChecked(),intensityCurve:await curve.isChecked(),groupVisible:await group.isVisible(),pointerHit:hiddenHit};
    check(row,'actual apparatus layer is hidden while independent pattern and intensity layers remain visible',
      row.hidden.apparatus===false&&row.hidden.fringes===true&&row.hidden.intensityCurve===true,row.hidden);
    check(row,'the required-layer local group vanishes and the old button center is not hit-testable',
      row.hidden.groupVisible===false&&hiddenHit===false,{point,groupVisible:row.hidden.groupVisible,hit:hiddenHit});
    check(row,'hiding the apparatus leaves the grating physics, inputs and t=0 unchanged',
      JSON.stringify(row.hidden.rendered)===JSON.stringify(row.before),{before:row.before,hidden:row.hidden.rendered});
    const hiddenPixels=await rawCanvasHash(page,host);
    check(row,'hiding the real apparatus changes painted backing pixels',hiddenPixels!==beforePixels,{beforePixels,hiddenPixels});
    await capture(page,host,'apparatus-hidden',row);

    await apparatus.check();
    await page.waitForFunction(({host})=>{
      const c=document.querySelector('[data-testid="'+(host==='web'?'simulation-canvas':'sf-canvas')+'"]');
      const d=JSON.parse(c?.dataset.waveOpticsRendered||'null');
      const a=host==='web'
        ?[...document.querySelectorAll('[data-testid="right-control-panel"] label')].find(l=>l.textContent?.includes('装置剖面 / 开口几何（薄膜厚度夸大）'))?.querySelector('input[type="checkbox"]')
        :document.querySelector('[data-testid="sf-layer-apparatus"]');
      return !!d&&a?.checked===true&&d.t===0&&d.outerTime===0;
    },{host},{timeout:10000});
    await waitGroupVisible(page,true);
    const restored=await readRendered(page,host);
    const restoredHit=await groupHit(page,point);
    row.restored={rendered:restored,apparatus:await apparatus.isChecked(),groupVisible:await group.isVisible(),pointerHit:restoredHit};
    check(row,'restoring the real apparatus layer restores the same actual local-control pointer hit',
      row.restored.apparatus===true&&row.restored.groupVisible===true&&restoredHit===true,{point,...row.restored});
    check(row,'layer hide/restore is reversible and leaves every model readback unchanged',
      JSON.stringify(restored)===JSON.stringify(row.before),{before:row.before,restored});
    const restoredImage=await capture(page,host,'restored',row);
    const restoredPixels=await rawCanvasHash(page,host);
    row.imageComparison={beforePixels,hiddenPixels,restoredPixels,exactSameCanvas:beforePixels===restoredPixels,
      beforeCompositedScreenshot:beforeImage.sha256,restoredCompositedScreenshot:restoredImage.sha256};
    check(row,'restored static optical canvas pixels return byte-identically to the original view',
      row.imageComparison.exactSameCanvas,row.imageComparison);
    row.status=row.checks.every(c=>c.pass)?'SCOPED_PASS':'HOLD';
  }catch(e){row.status='HOLD';row.error=String(e?.stack||e);}
  finally{if(page)await page.close().catch(()=>{});}
  return row;
}
async function main(){
  assert.equal(execFileSync('git',['rev-parse','HEAD'],{cwd:ROOT,encoding:'utf8'}).trim(),SOURCE,'exact candidate source SHA');
  assert.equal(PRODUCT,BASE,'test only exact R366 product baseline');
  report.pins=PINS.map(([file,expected])=>({path:file,expected,actual:gitBlob(file)}));
  for(const p of report.pins)assert.equal(p.actual,p.expected,'R366 O01/host/dependency pin changed: '+p.path);
  const plugin=readSource('simulations/optics-wave-interference/plugin.ts');
  const controls=readSource('apps/web/src/components/DirectScalarControls.tsx');
  const stage=readSource('apps/web/src/components/SimulationStage.tsx');
  const fileApp=readSource('apps/singlefile-exporter/src/SingleFileApp.tsx');
  report.sourceGuards={
    gratingGroupRequiresApparatus:plugin.includes("id:'o01-grating-inputs'")&&plugin.includes("position,requiredLayer:'apparatus'"),
    layerIsIndependentStockCheckbox:plugin.includes("{ id: 'apparatus', label: '装置剖面 / 开口几何（薄膜厚度夸大）', defaultVisible: true }")&&
      plugin.includes("{ id: 'fringes', label: '波长示意色 · 归一化干涉/衍射图样', defaultVisible: true }")&&
      plugin.includes("{ id: 'intensityCurve', label: '中心截面归一化光强 I/I₀', defaultVisible: true }"),
    overlayHidesWhenRequiredLayerAbsent:controls.includes("!surface.layers.has(group.requiredLayer)")&&controls.includes("child.hidden = true"),
    webPassesActiveLayerSetToDirectSurface:/const layers\s*=\s*readDisplayedLayers\(\);[\s\S]{0,650}?directScalarSurface\.current\s*=\s*\{source, params:pm, viewport:vp, layers, editable/.test(stage),
    fileHostPassesActiveLayerSetToDirectSurface:fileApp.includes("layers:layerSet")
  };
  for(const [key,value] of Object.entries(report.sourceGuards))assert.ok(value,'R366 source contract guard failed: '+key);
  if(!WEB_ONLY){
  const stdout=execFileSync(process.execPath,[path.join(ROOT,'apps/singlefile-exporter/export.mjs'),'--model',MODEL,'--preset',PRESET,'--out',OFFLINE_HTML],
    {cwd:ROOT,encoding:'utf8',timeout:300000,maxBuffer:8*1024*1024});
  const html=fs.readFileSync(OFFLINE_HTML);
  report.offlineArtifact={path:path.relative(ROOT,OFFLINE_HTML),bytes:html.length,sha256:SHA(html),builtFrom:SOURCE,productEquivalentTo:BASE,
    model:MODEL,preset:PRESET,status:'BUILT_FROM_EXACT_R366_PRODUCT',stdout:stdout.trim().slice(-1000)};
  }
  const launched=await launchBrowser();browser=launched;
  const started=await startDistServer();server=started.server;
  webContext=await browser.newContext({viewport:VIEWPORT,deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
  await webContext.route('**/*',route=>{
    let u;try{u=new URL(route.request().url());}catch{return route.continue();}
    if((u.protocol==='http:'||u.protocol==='https:')&&u.origin!==started.origin){report.network.push({host:'web',url:u.href});return route.abort();}
    return route.continue();
  });
  if(!WEB_ONLY){
  fileContext=await browser.newContext({viewport:VIEWPORT,deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',offline:true});
  await fileContext.route('**/*',route=>{
    let u;try{u=new URL(route.request().url());}catch{return route.continue();}
    if(u.protocol==='http:'||u.protocol==='https:'){report.network.push({host:'file',url:u.href});return route.abort();}
    return route.continue();
  });
  }
  await runHost('web',started.origin);
  if(!WEB_ONLY)await runHost('file',started.origin);
  if(report.network.length)report.overall='HOLD_EXTERNAL_NETWORK';
  else if(report.pageErrors.length)report.overall='HOLD_BROWSER_ERRORS';
  else report.overall=report.hosts.length===(WEB_ONLY?1:2)&&report.hosts.every(r=>r.status==='SCOPED_PASS')?
    'PASS_SCOPED_O01_APPARATUS_LAYER_GATE':'HOLD_O01_APPARATUS_LAYER_GATE';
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
  if(report.overall!=='PASS_SCOPED_O01_APPARATUS_LAYER_GATE')process.exitCode=1;
}
