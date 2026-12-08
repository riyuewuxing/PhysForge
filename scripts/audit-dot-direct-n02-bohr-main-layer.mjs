#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

// N02 safe Bohr only. This closes one unverified owner-layer interaction;
// it deliberately does not replay the R362 12.5 eV keyboard comparison.
// Audit-only candidate; run only from an isolated exact product checkout.
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const BASE='1f48a33ec1b2e1e6f556fb0def1c0435345886f8';
const SOURCE=(process.env.GITHUB_SHA||execFileSync('git',['rev-parse','HEAD'],{cwd:ROOT,encoding:'utf8'}).trim()).trim();
const MODEL='modern-rutherford-bohr';
const PRESET='bohr-balmer-ensemble-vs-single';
const GROUP='n02-bohr-emission';
const LAYER='main';
const LAYER_LABEL='真实轨迹 / 能级与光谱';
const VIEWPORT={width:1440,height:900};
const OUT=path.resolve(ROOT,'artifacts/dot-direct-n02-bohr-main-layer');
const HTML=path.join(OUT,PRESET+'.html');
const SHA=b=>createHash('sha256').update(b).digest('hex');
const PINS=[
  ['simulations/modern-rutherford-bohr/plugin.ts','9c063b4cd70a85c05cd2304b9302d892252445cf'],
  ['simulations/modern-rutherford-bohr/presets.ts','04170d8ab5952e7c70d4f5a4ca67b8c21fea7025'],
  ['simulations/modern-rutherford-bohr/engine.ts','aa2c016ab74e964281b4caf1081c1df26076fe26'],
  ['apps/web/src/App.tsx','474fb402dd40d8d87cb23c1f59dbfb0173e62480'],
  ['apps/web/src/store/useClassroomStore.ts','4fd6cc3af64a23ca680c89a3ae60fd7134877d4b'],
  ['apps/web/src/components/DirectScalarControls.tsx','ecaa74fd710cc2bfd2ca9d33a8425302ed532eb8'],
  ['apps/web/src/components/RightControlPanel.tsx','efac3d0d7d139e90e03513148dd24e8ec9439a62'],
  ['apps/web/src/components/SimulationStage.tsx','ba809390414e80796bebd14a65d1dc8b1c7fc5e1'],
  ['apps/singlefile-exporter/src/SingleFileApp.tsx','7c2d8e9e69e54054f3a95994920d801c05187f3f'],
  ['apps/singlefile-exporter/export.mjs','95ebdc93b3b0e132f4d81fb29feed30c2842331a'],
  ['scripts/visual-audit.mjs','d16be8bfe52288d66dd30804c570b8ebee7d2c45'],
  ['scripts/audit-dot-direct-atomic.mjs','6e79d43dd8a843a60052e34959a66801d37b8d0b'],
  ['scripts/audit-dot-direct-n02-keyboard.mjs','970002b306294d76cf7dbdaeebb2f37b2b22051f'],
  ['docs/final-parallel/direct-manipulation-dot/RECEIPT_R367_O01_M01_N02_SCOPED.md','8a89845337757518bc520cdb5f1ced7ba8dd6d5b'],
  ['docs/final-parallel/direct-manipulation-dot/N02_KEYBOARD_GAP_R348.md','447ca0c93373b5c813d7ed86b63a5203481eca0e'],
  ['docs/final-parallel/direct-manipulation-dot/pkg-n01-n02/N01_N02_DIRECT_MANIPULATION.md','d733ea38784f7bbccef2f299e8b407d848919ce9']
];
const canvasId=host=>host==='web'?'simulation-canvas':'sf-canvas';
const GROUP_TESTID='direct-scalar-'+GROUP;
const report={
  schema:'physforge.dot-direct.n02.bohr-main-layer.v1',
  base:BASE,source:SOURCE,model:MODEL,preset:PRESET,group:GROUP,layer:LAYER,viewport:VIEWPORT,
  reusedEvidence:{
    r362:{run:48141753912,artifact:16204581996,scope:'trusted electron→photon keyboard switch at fixed 12.5 eV on both Web and disconnected file; explicitly not repeated'},
    r367:'docs/final-parallel/direct-manipulation-dot/RECEIPT_R367_O01_M01_N02_SCOPED.md'
  },
  scope:'Only the safe Bohr n=6 ensemble preset and its main owner layer: open/inspect the model-local emission group, hit-test the actual visible group button, hide and restore main using the actual Web/file checkbox, require the owned group to disappear and become non-hit-testable, preserve the exact static rendered Bohr state, require visible canvas pixels to change while hidden and restore byte-identically. No probe edit, no 12.5 eV comparison, no scattering, no materials/experiments, no other N02 preset, no whole-model qualification.',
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
async function readState(page,host){
  return page.getByTestId(canvasId(host)).evaluate(el=>{
    try{return JSON.parse(el.dataset.atomicRendered||'null');}catch{return null;}
  });
}
async function waitState(page,host,expected){
  await page.waitForFunction(({id,expected})=>{
    const c=document.querySelector('[data-testid="'+id+'"]');
    if(!c?.dataset.atomicRendered)return false;
    try{
      const q=JSON.parse(c.dataset.atomicRendered);
      return q?.mode==='bohr'&&q?.outerTime===0&&Object.entries(expected).every(([k,v])=>q[k]===v);
    }catch{return false;}
  },{id:canvasId(host),expected},{timeout:15000});
  return readState(page,host);
}
async function capture(page,host,label,row){
  const canvas=page.getByTestId(canvasId(host));
  const raw=await canvas.evaluate(el=>el.toDataURL('image/png'));
  assert.ok(raw.startsWith('data:image/png;base64,'));
  const rawSha=SHA(Buffer.from(raw.split(',')[1],'base64'));
  const bytes=await canvas.screenshot({animations:'disabled'});
  const file=host+'-'+label+'-canvas.png';
  fs.writeFileSync(path.join(OUT,file),bytes);
  row.images.push({file,kind:'model-canvas',bytes:bytes.length,sha256:SHA(bytes),viewport:page.viewportSize()});
  const full=await page.screenshot({animations:'disabled'});
  const pageFile=host+'-'+label+'-page.png';
  fs.writeFileSync(path.join(OUT,pageFile),full);
  row.images.push({file:pageFile,kind:'full-page',bytes:full.length,sha256:SHA(full),viewport:page.viewportSize()});
  return {...row.images[row.images.length-2],rawSha};
}
async function openWebLayerDisclosure(page){
  const summary=page.getByTestId('right-control-panel').locator('summary').filter({hasText:'更多参数与图层'});
  await summary.waitFor({state:'visible',timeout:12000});
  const open=await summary.evaluate(el=>el.parentElement?.hasAttribute('open')===true);
  if(!open)await summary.click();
}
async function getLayerCheckbox(page,host){
  if(host==='file')return page.getByTestId('sf-layer-main');
  await openWebLayerDisclosure(page);
  const label=page.getByText(LAYER_LABEL,{exact:true});
  return label.locator('xpath=..').locator('input[type="checkbox"]');
}
async function isGroupHit(page,point){
  return page.evaluate(({x,y,id})=>{
    const expected=document.querySelector('[data-testid="'+id+'"]');
    const hit=document.elementFromPoint(x,y);
    return {exact:hit===expected,within:!!hit?.closest('[data-testid="'+id+'"]'),
      actualTag:hit?.tagName??null,actualTestId:hit?.getAttribute('data-testid')??null};
  },{...point,id:GROUP_TESTID});
}
async function runHost(host,origin){
  const row={host,status:'HOLD',checks:[],images:[],before:null,hidden:null,restored:null,groupRectBefore:null,groupRectRestored:null,
    layerRect:null,layerEvents:[],error:null};
  report.hosts.push(row);
  let page=null;
  const chk=(name,pass,detail)=>check(row,name,pass,detail);
  try{
    const context=host==='web'?webContext:fileContext;
    page=await context.newPage();page.setDefaultTimeout(15000);
    await page.addInitScript(()=>{
      Object.defineProperty(window,'__pfN02LayerEvents',{value:[],configurable:true});
      document.addEventListener('change',e=>{
        const el=e.target;
        if(!(el instanceof HTMLInputElement)||el.type!=='checkbox')return;
        const label=el.closest('label')?.textContent?.trim()??'';
        if(el.dataset.testid==='sf-layer-main'||label==='真实轨迹 / 能级与光谱')
          window.__pfN02LayerEvents.push({trusted:e.isTrusted,checked:el.checked,id:el.dataset.testid??null,label});
      },true);
    });
    page.on('pageerror',e=>report.pageErrors.push(host+': '+e.message));
    page.on('console',m=>{if(m.type()==='error')report.pageErrors.push(host+': '+m.text());});
    if(host==='web'){
      await page.goto(origin+'/PhysForge/?model='+MODEL,{waitUntil:'networkidle',timeout:30000});
      await page.waitForFunction(id=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===id,MODEL,{timeout:20000});
    }else{
      await page.goto(pathToFileURL(HTML).href,{waitUntil:'domcontentloaded',timeout:30000});
      const shell=page.getByTestId('singlefile-shell');
      await shell.waitFor({state:'visible',timeout:12000});
      assert.equal(await shell.getAttribute('data-model-id'),MODEL,'standalone model identity');
    }
    const select=page.getByTestId('preset-select');
    await select.waitFor({state:'visible',timeout:12000});
    await select.selectOption(PRESET);
    await page.getByTestId(canvasId(host)).waitFor({state:'visible',timeout:12000});
    await waitState(page,host,{mode:'bohr',excitedLevelN:6,populationMode:'ensemble',probeKind:'photon',probeEnergyEv:12.09,bohrLinesCount:15});
    const before=await readState(page,host);row.before=before;
    chk('authored safe Bohr stock is static and begins at its original n=6 ensemble state',
      before?.mode==='bohr'&&before?.populationMode==='ensemble'&&before?.excitedLevelN===6&&
      before?.probeKind==='photon'&&before?.probeEnergyEv===12.09&&before?.bohrLinesCount===15&&before?.outerTime===0,
      {actual:before,preset:PRESET});

    const group=page.getByTestId(GROUP_TESTID);
    await group.waitFor({state:'visible',timeout:12000});
    const groupRect=await group.boundingBox();
    chk('main-owned emission group is a visible native target before layer change',
      !!groupRect&&groupRect.width>0&&groupRect.height>=24,{rect:groupRect});
    row.groupRectBefore=groupRect;

    await group.click();
    const groupKeys=await page.locator('[data-testid^="direct-scalar-value-"]').evaluateAll(nodes=>
      nodes.map(n=>n.getAttribute('name')).filter(Boolean).sort());
    chk('the opened emission group exposes only n_max and ensemble-versus-single semantics',
      JSON.stringify(groupKeys)===JSON.stringify(['excitedLevelN','populationMode']),{actual:groupKeys});
    await group.click();
    await page.waitForFunction(id=>document.querySelector('[data-testid="'+id+'"]')?.getAttribute('aria-expanded')==='false',GROUP_TESTID,{timeout:5000});

    const buttonCenter={x:groupRect.x+groupRect.width/2,y:groupRect.y+groupRect.height/2};
    const beforeHit=await isGroupHit(page,buttonCenter);
    chk('actual visible group center resolves to its exact native button',beforeHit.exact,beforeHit);
    const layer=await getLayerCheckbox(page,host);
    await layer.scrollIntoViewIfNeeded();
    const layerRect=await layer.boundingBox();
    chk('real main-layer checkbox is visible, checked, and independently targetable',
      !!layerRect&&layerRect.width>0&&layerRect.height>0&&await layer.isChecked(),{rect:layerRect,checked:await layer.isChecked()});
    row.layerRect=layerRect;
    const layerCenter={x:layerRect.x+layerRect.width/2,y:layerRect.y+layerRect.height/2};
    const nativeLayerHit=await layer.evaluate((el,p)=>document.elementFromPoint(p.x,p.y)===el,layerCenter);
    chk('measured layer-checkbox center hit-tests the real native checkbox',nativeLayerHit,{center:layerCenter});
    const beforeImage=await capture(page,host,'before',row);

    await layer.uncheck();
    await page.waitForFunction(({id,groupId})=>{
      const c=document.querySelector('[data-testid="'+id+'"]');
      const el=document.querySelector('[data-testid="sf-layer-main"]')||
        [...document.querySelectorAll('[data-testid="right-control-panel"] label')].find(l=>l.textContent?.trim()==='真实轨迹 / 能级与光谱')?.querySelector('input[type="checkbox"]');
      const g=document.querySelector('[data-testid="'+groupId+'"]');
      return !!c&&!!el&&el.checked===false&&!!g&&g.hidden===true;
    },{id:canvasId(host),groupId:GROUP_TESTID},{timeout:10000});
    await page.waitForTimeout(120);
    const hidden=await readState(page,host);row.hidden=hidden;
    const hiddenHit=await isGroupHit(page,buttonCenter);
    const eventsAfterHide=await page.evaluate(()=>window.__pfN02LayerEvents||[]);
    row.layerEvents.push(...eventsAfterHide);
    chk('native main-layer change event was trusted and actually unchecked main',
      eventsAfterHide.some(e=>e.trusted&&e.checked===false),eventsAfterHide);
    chk('hiding the only Bohr layer removes its owner-group from layout and hit testing',
      !await group.isVisible()&&await group.boundingBox()===null&&!hiddenHit.within,{visible:await group.isVisible(),rect:await group.boundingBox(),oldCenterHit:hiddenHit});
    chk('layer visibility does not mutate the static Bohr parameter or computed readback state',
      JSON.stringify(hidden)===JSON.stringify(before),{before,hidden});
    const hiddenImage=await capture(page,host,'main-hidden',row);
    chk('the real hidden-layer canvas visibly differs from the authored main-layer canvas',
      hiddenImage.rawSha!==beforeImage.rawSha,{before:beforeImage.rawSha,hidden:hiddenImage.rawSha});

    await layer.check();
    await page.waitForFunction(({id,groupId})=>{
      const c=document.querySelector('[data-testid="'+id+'"]');
      const el=document.querySelector('[data-testid="sf-layer-main"]')||
        [...document.querySelectorAll('[data-testid="right-control-panel"] label')].find(l=>l.textContent?.trim()==='真实轨迹 / 能级与光谱')?.querySelector('input[type="checkbox"]');
      const g=document.querySelector('[data-testid="'+groupId+'"]');
      return !!c&&!!el&&el.checked===true&&!!g&&g.hidden===false&&g.getClientRects().length>0;
    },{id:canvasId(host),groupId:GROUP_TESTID},{timeout:10000});
    await page.waitForTimeout(120);
    const restored=await readState(page,host);row.restored=restored;
    const restoredRect=await group.boundingBox();row.groupRectRestored=restoredRect;
    const restoredHit=await isGroupHit(page,buttonCenter);
    const eventsAfterRestore=await page.evaluate(()=>window.__pfN02LayerEvents||[]);
    row.layerEvents.push(...eventsAfterRestore.slice(eventsAfterHide.length));
    const sameRect=!!restoredRect&&Object.keys(groupRect).filter(k=>typeof groupRect[k]==='number')
      .every(k=>Math.abs(groupRect[k]-restoredRect[k])<=.5);
    chk('restoring main returns the same visible native group and exact hit region',
      await layer.isChecked()&&await group.isVisible()&&restoredHit.exact&&sameRect,
      {checked:await layer.isChecked(),visible:await group.isVisible(),restoredHit,groupRect,restoredRect,sameRect});
    chk('native main-layer restore event was trusted',
      eventsAfterRestore.slice(eventsAfterHide.length).some(e=>e.trusted&&e.checked===true),eventsAfterRestore);
    chk('restore leaves the exact static Bohr readback unchanged',
      JSON.stringify(restored)===JSON.stringify(before),{before,restored});
    const restoredImage=await capture(page,host,'main-restored',row);
    chk('restored main-layer canvas pixels are byte-identical to the initial frame',
      restoredImage.rawSha===beforeImage.rawSha,{before:beforeImage.rawSha,restored:restoredImage.rawSha});
    row.status=row.checks.every(c=>c.pass)?'SCOPED_PASS':'HOLD';
  }catch(e){
    row.status='HOLD';row.error=String(e?.stack||e);
    if(page)await capture(page,host,'hold',row).catch(()=>{});
  }finally{if(page)await page.close().catch(()=>{});}
}
async function main(){
  assert.equal(execFileSync('git',['rev-parse','HEAD'],{cwd:ROOT,encoding:'utf8'}).trim(),SOURCE,'exact candidate source SHA');
  report.pins=PINS.map(([file,expected])=>({path:file,expected,actual:gitBlob(file)}));
  for(const p of report.pins)assert.equal(p.actual,p.expected,'R378 source/provenance pin changed: '+p.path);
  const plugin=readSource('simulations/modern-rutherford-bohr/plugin.ts');
  const direct=readSource('apps/web/src/components/DirectScalarControls.tsx');
  const stage=readSource('apps/web/src/components/SimulationStage.tsx');
  const fileApp=readSource('apps/singlefile-exporter/src/SingleFileApp.tsx');
  const panel=readSource('apps/web/src/components/RightControlPanel.tsx');
  report.sourceGuards={
    bohrEmissionGroupIsMainOwned:plugin.includes("id:'n02-bohr-emission'")&&plugin.includes("keys:['excitedLevelN','populationMode']")&&
      plugin.includes("position:{x:-2.35,y:2.62},requiredLayer:'main'"),
    modelLayerIsAuthoredVisible:plugin.includes("layers:[{id:'main',label:'真实轨迹 / 能级与光谱',defaultVisible:true}]"),
    localGroupHidesWithoutItsRequiredLayer:direct.includes("!surface.layers.has(group.requiredLayer)")&&direct.includes("child.hidden = true;"),
    webHostSuppliesCurrentLayerSet:stage.includes("layers, editable"),
    standaloneHostSuppliesCurrentLayerSet:fileApp.includes("layers:layerSet"),
    webExposesModelLayerCheckbox:panel.includes("visibleLayers.map((layer) =>"),
    standaloneExposesRealLayerCheckbox:fileApp.includes("data-testid={'sf-layer-'+layer.id}")
  };
  for(const [key,value] of Object.entries(report.sourceGuards))assert.ok(value,'R378 source contract guard failed: '+key);
  const stdout=execFileSync(process.execPath,[path.join(ROOT,'apps/singlefile-exporter/export.mjs'),'--model',MODEL,'--preset',PRESET,'--out',HTML],
    {cwd:ROOT,encoding:'utf8',timeout:300000,maxBuffer:8*1024*1024});
  const bytes=fs.readFileSync(HTML);
  report.offlineArtifact={path:path.relative(ROOT,HTML),bytes:bytes.length,sha256:SHA(bytes),builtFrom:SOURCE,productEquivalentTo:BASE,
    model:MODEL,preset:PRESET,status:'BUILT_FROM_EXACT_R378_PRODUCT',stdout:stdout.trim().slice(-1000)};
  const launched=await launchBrowser();browser=launched;
  server=await startDistServer();
  webContext=await browser.newContext({viewport:VIEWPORT,deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
  await webContext.route('**/*',route=>{
    let u;try{u=new URL(route.request().url());}catch{return route.continue();}
    if((u.protocol==='http:'||u.protocol==='https:')&&u.origin!==server.origin){report.network.push({host:'web',url:u.href});return route.abort();}
    return route.continue();
  });
  fileContext=await browser.newContext({viewport:VIEWPORT,deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',offline:true});
  await fileContext.route('**/*',route=>{
    let u;try{u=new URL(route.request().url());}catch{return route.continue();}
    if(u.protocol==='http:'||u.protocol==='https:'){report.network.push({host:'file',url:u.href});return route.abort();}
    return route.continue();
  });
  await runHost('web',server.origin);
  await runHost('file',server.origin);
  if(report.network.length)report.overall='HOLD_EXTERNAL_NETWORK';
  else if(report.pageErrors.length)report.overall='HOLD_BROWSER_ERRORS';
  else report.overall=report.hosts.length===2&&report.hosts.every(r=>r.status==='SCOPED_PASS')?
    'PASS_SCOPED_N02_BOHR_MAIN_LAYER_BOTH_HOSTS':'HOLD_N02_BOHR_MAIN_LAYER';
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
  if(server?.server)await new Promise(resolve=>server.server.close(resolve));
  if(report.overall!=='PASS_SCOPED_N02_BOHR_MAIN_LAYER_BOTH_HOSTS')process.exitCode=1;
}