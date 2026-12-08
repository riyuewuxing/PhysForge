import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const BASE = '4b1b0be314479901cd466f14afa332b342ce5c56';
const offline = process.argv[2] === 'offline';
const host = offline ? 'file' : 'web';
const model = 'builder-circuit-mna';
const outDir = 'artifacts/dot-direct-b2-stock-view-' + host;
const setups = [
  { id:'divider-lamp-measurement', topology:'divider-lamp' },
  { id:'rc-charging-curve', topology:'rc-transient' },
  { id:'rc-discharging-curve', topology:'rc-transient' },
  { id:'closed-circuit-max-power', topology:'closed-power' },
  { id:'bridge-capacitor-polarity', topology:'rc-bridge-charge' },
  { id:'nonlinear-diode-iv', topology:'nonlinear-lamp-diode' },
  { id:'closed-power-short-circuit', topology:'closed-power' },
  { id:'series-parallel-branches', topology:'series-parallel-dynamic' },
  { id:'nonlinear-lamp-iv', topology:'nonlinear-lamp-diode' }
];
const viewports = [
  { id:'compact', width:560, height:800, dpr:1 },
  { id:'presentation-dpr2', width:1440, height:900, dpr:2 }
];
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const report = {
  package:'B2 stock view-gate only; no circuit formula re-evaluation',
  sourceBase:BASE,
  host,
  startedAt:new Date().toISOString(),
  status:'HOLD',
  reusedEvidence:{
    noFormulaReplay:true,
    priorRunRefs:['R81','R83','R85','R88'],
    scopedStocks:setups.map(x=>x.id),
    note:'R88 web/file divider and closed-power rails are parent-reported PASS; this script does not repeat their numeric oracles.'
  },
  rows:[],
  errors:[],
  screenshots:[]
};
fs.mkdirSync(outDir,{recursive:true});
const site = offline ? null : await startDistServer();
const browser = await launchBrowser();

function same(a,b){ return JSON.stringify(a)===JSON.stringify(b); }
function within(r,b,tol=1.5){
  return !!r&&!!b&&r.width>0&&r.height>0&&r.left>=b.left-tol&&r.top>=b.top-tol&&r.right<=b.right+tol&&r.bottom<=b.bottom+tol;
}
async function settle(page){
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
}
async function screenshot(page, row, name){
  const filename=row.preset+'-'+row.view+'-'+name+'.png';
  const bytes=await page.screenshot({path:path.join(outDir,filename)});
  const pngWidth=bytes.readUInt32BE(16),pngHeight=bytes.readUInt32BE(20);
  const item={file:filename,sha256:hash(bytes),bytes:bytes.length,pngWidth,pngHeight};
  report.screenshots.push(item);
  return item;
}
async function rawCanvas(page){
  return await page.evaluate(selector=>{
    const c=document.querySelector(selector);
    if(!c||typeof c.toDataURL!=='function')return null;
    const url=c.toDataURL('image/png');
    return {dataUrl:url,width:c.width,height:c.height,rect:c.getBoundingClientRect().toJSON()};
  },offline?'[data-testid="sf-canvas"]':'[data-testid="simulation-canvas"]');
}
function rawHash(canvas){
  if(!canvas?.dataUrl)return null;
  return hash(Buffer.from(canvas.dataUrl.slice(canvas.dataUrl.indexOf(',')+1),'base64'));
}
async function inspectView(page, preset, view){
  const result=await page.evaluate(({offline,preset,view})=>{
    const canvas=document.querySelector(offline?'[data-testid="sf-canvas"]':'[data-testid="simulation-canvas"]');
    const rect=e=>{if(!e)return null;const r=e.getBoundingClientRect();return {left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height};};
    const stage=offline?canvas?.parentElement:document.querySelector('[data-testid="presentation-stage-area"]');
    const parameterPanel=offline?document.querySelector('[data-testid="sf-parameter-panel"]'):document.querySelector('[data-testid="right-control-panel"]');
    const scope=offline?document.querySelector('[data-testid="sf-b2-scope-panel"]'):document.querySelector('[data-testid="floating-scope-dock"]');
    const controls=view==='presentation-dpr2'&&!offline?document.querySelector('[data-testid="fullscreen-controls"]'):null;
    const title=view==='presentation-dpr2'&&!offline?document.querySelector('[data-testid="fullscreen-title"]'):null;
    const formula=view==='presentation-dpr2'&&!offline?document.querySelector('[data-testid="fullscreen-formula"]'):null;
    const readout=document.querySelector('[data-testid="b2-divider-readouts"],[data-testid="b2-topology-readouts"]');
    let rendered=null,viewport=null;
    if(canvas){
      try{rendered=JSON.parse(canvas.dataset.b2Rendered||'null')}catch{}
      try{viewport=JSON.parse(canvas.dataset.b2View||'null')}catch{}
    }
    const visible=e=>!!e&&!e.hidden&&getComputedStyle(e).display!=='none'&&getComputedStyle(e).visibility!=='hidden';
    const children=[controls,title,formula].filter(visible).map(e=>({testid:e.getAttribute('data-testid'),rect:rect(e)}));
    return {
      preset,view,inner:{width:innerWidth,height:innerHeight,dpr:devicePixelRatio},
      doc:{scrollWidth:document.documentElement.scrollWidth,scrollHeight:document.documentElement.scrollHeight,bodyScrollWidth:document.body.scrollWidth,bodyScrollHeight:document.body.scrollHeight},
      canvas:{rect:rect(canvas),buffer:{width:canvas?.width??null,height:canvas?.height??null},rendered,view:viewport,
        dprBufferRatio:canvas&&devicePixelRatio&&rect(canvas)?.width?{
          x:canvas.width/(rect(canvas).width*devicePixelRatio),
          y:canvas.height/(rect(canvas).height*devicePixelRatio)
        }:null},
      stage:rect(stage),
      parameterPanel:{visible:visible(parameterPanel),rect:rect(parameterPanel),scrollHeight:parameterPanel?.scrollHeight??null,clientHeight:parameterPanel?.clientHeight??null},
      scopePanel:{visible:visible(scope),rect:rect(scope)},
      visiblePresentationChrome:children,
      visibleB2Readout:readout?{testid:readout.getAttribute('data-testid'),text:(readout.innerText||'').trim(),sampleTime:readout.getAttribute('data-sample-time')}:null,
      pageMode:offline?{bigScreen:!!document.querySelector('.big-screen-mode')}:{
        fullscreen:!!document.querySelector('[data-testid="fullscreen-controls"]')
      },
      layerPanelVisible:!!document.querySelector(offline?'[data-testid="sf-b2-layers"]':'[data-testid="right-control-panel"] details[open]')
    };
  },{offline,preset,view});
  const b={left:0,top:0,right:result.inner.width,bottom:result.inner.height,width:result.inner.width,height:result.inner.height};
  const violations=[];
  if(!result.canvas.rendered||result.canvas.rendered.topology!==setups.find(x=>x.id===preset)?.topology)violations.push('B2 rendered topology absent/mismatched');
  if(!within(result.canvas.rect,result.stage))violations.push('canvas does not fit its actual stage box');
  if(!within(result.canvas.rect,b))violations.push('canvas lies outside viewport');
  if(result.canvas.rect?.width<=0||result.canvas.rect?.height<=0)violations.push('canvas has zero layout size');
  if(result.doc.scrollWidth>result.inner.width+1)violations.push('document has horizontal overflow');
  if(result.doc.scrollHeight>result.inner.height+1)violations.push('document has vertical overflow');
  if(result.canvas.dprBufferRatio&&(
    Math.abs(result.canvas.dprBufferRatio.x-1)>.03||Math.abs(result.canvas.dprBufferRatio.y-1)>.03
  ))violations.push('canvas backing buffer is not DPR-scaled to its CSS box');
  if(view==='compact'&&!result.parameterPanel.visible)violations.push('parameter panel was not left open at compact baseline');
  if(view==='compact'&&!result.layerPanelVisible)violations.push('B2 layer controls were not exposed before compact baseline');
  if(view==='presentation-dpr2'&&!offline&&!result.pageMode.fullscreen)violations.push('web presentation mode did not activate');
  if(view==='presentation-dpr2'&&offline&&!result.pageMode.bigScreen)violations.push('offline big-screen presentation mode did not activate');
  for(const item of result.visiblePresentationChrome)if(!within(item.rect,b))violations.push(item.testid+' overflows presentation viewport');
  result.violations=violations;
  return result;
}
async function openToolsForWeb(page){
  const menu=page.getByTestId('tools-menu');
  if(await menu.count()&&await menu.isVisible())return;
  await page.getByTestId('btn-tools-menu').click();
  await menu.waitFor({state:'visible'});
}
async function pauseWebIfRunning(page){
  await openToolsForWeb(page);
  const toggle=page.getByTestId('menu-btn-play-pause');
  if((await toggle.innerText()).includes('暂停'))await toggle.click();
  await page.getByTestId('btn-tools-menu').click();
}
async function ensureWebParameterPanel(page){
  const panel=page.getByTestId('right-control-panel');
  if(await panel.count()&&await panel.isVisible())return;
  const rail=page.getByTestId('rail-btn-parameters');
  if(await rail.count()&&await rail.isVisible()){
    if(await rail.getAttribute('aria-expanded')!=='true')await rail.click();
  }else{
    await openToolsForWeb(page);
    await page.getByTestId('btn-tools-parameter-panel').click();
  }
  await panel.waitFor({state:'visible'});
}
async function selectPreset(page,preset){
  if(offline){
    const toggle=page.getByTestId('sf-toggle-parameters');
    if(await toggle.isVisible()&&await toggle.getAttribute('aria-expanded')!=='true')await toggle.click();
    const button=page.locator('[data-preset-id="'+preset.id+'"]');
    await button.waitFor({state:'visible'});
    if(await button.getAttribute('aria-pressed')!=='true')await button.click();
    assert.equal(await button.getAttribute('aria-pressed'),'true','offline stock selection');
  }else{
    await ensureWebParameterPanel(page);
    await page.getByTestId('preset-select').waitFor({state:'visible'});
    await page.getByTestId('preset-select').selectOption(preset.id);
  }
  await page.waitForFunction(({offline,topology})=>{
    const c=document.querySelector(offline?'[data-testid="sf-canvas"]':'[data-testid="simulation-canvas"]');
    try{return c?.dataset.b2View&&JSON.parse(c.dataset.b2Rendered||'null')?.topology===topology}catch{return false}
  },{offline,topology:preset.topology},{timeout:12000});
}
async function openCompactPanels(page){
  if(offline){
    const toggle=page.getByTestId('sf-toggle-parameters');
    if(await toggle.getAttribute('aria-expanded')!=='true')await toggle.click();
    await page.getByTestId('sf-parameter-panel').waitFor({state:'visible'});
    // An optionally docked scope can lie behind the compact parameters panel.
    // This check measures the schematic and layer/POE inputs, not scope docking.
    const scope=page.getByTestId('sf-b2-scope-panel');
    const scopeStatus=await scope.count()?(await scope.isVisible()?'visible':'N/A-hidden-not-supported'):'N/A';
    const layer=page.getByTestId('sf-layer-schematic');
    await layer.waitFor({state:'visible'});
    if(!(await layer.isChecked()))await layer.check();
    return {parameterPanel:'open',layerPanel:'sf-b2-layers open',scope:scopeStatus};
  }
  await ensureWebParameterPanel(page);
  const panel=page.getByTestId('right-control-panel');
  const detail=panel.locator('details').filter({hasText:'更多参数与图层'}).first();
  if(!(await detail.evaluate(el=>el.open)))await detail.locator('summary').click();
  const layer=page.getByRole('checkbox',{name:'交互电路图与节点电势'});
  await layer.waitFor({state:'visible'});
  if(!(await layer.isChecked()))await layer.check();
  // The compact stock schematic/layer/POE gate does not require the
  // optional scope dock; record it, don't force a click through the inspector.
  return {
    parameterPanel:'open',
    layerPanel:'更多参数与图层 open',
    scope:await page.getByTestId('floating-scope-dock').count()&&await page.getByTestId('floating-scope-dock').isVisible()?'visible':'N/A'
  };
}
async function snapshotReadouts(page){
  return await page.evaluate(offline=>{
    const canvas=document.querySelector(offline?'[data-testid="sf-canvas"]':'[data-testid="simulation-canvas"]');
    const section=document.querySelector('[data-testid="b2-divider-readouts"],[data-testid="b2-topology-readouts"]');
    const panel=document.querySelector(offline?'[data-testid="sf-parameter-panel"]':'[data-testid="right-control-panel"]');
    let state=null,view=null;
    try{state=JSON.parse(canvas?.dataset.b2Rendered||'null')}catch{}
    try{view=JSON.parse(canvas?.dataset.b2View||'null')}catch{}
    const text=section?(section.innerText||'').trim():null;
    const parameterValues=Array.from(panel?.querySelectorAll('input[type=number],input[type=range],select')||[])
      .map(e=>({kind:e.tagName,type:e.type||'',value:e.value,checked:e.type==='checkbox'?e.checked:undefined}));
    return {state,view,text,parameterValues,readoutSource:section?'native B2 DOM readout':'canvas b2Rendered observables (offline slice has no dedicated numeric DOM readout section)'};
  },offline);
}
async function settleStopped(page){
  if(offline){
    const toggle=page.getByTestId('sf-play-pause');
    if(await toggle.count()&&(await toggle.innerText()).includes('暂停'))await toggle.click();
  }else{
    await pauseWebIfRunning(page);
  }
  await settle(page);
}
async function contextFor(view){
  return await browser.newContext({
    offline,
    hasTouch:true,
    viewport:{width:view.width,height:view.height},
    deviceScaleFactor:view.dpr,
    locale:'zh-CN',
    serviceWorkers:'block'
  });
}
async function routeNetwork(ctx){
  await ctx.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(url.protocol==='file:'||url.protocol==='data:'||(!offline&&site&&url.origin===site.origin))return route.continue();
    report.errors.push('blocked external request: '+url.origin);
    return route.abort();
  });
}
async function openScenario(page,preset){
  if(offline){
    // The exact same valid single-file model includes all stock definitions.
    // Reuse one produced file, then use its actual preset controls for each case.
    await page.goto(pathToFileURL(path.resolve('artifacts/direct-offline-html/b2-stock.html')).href);
  }else{
    await page.goto(site.origin+'/PhysForge/?model='+model);
    await selectPreset(page,preset);
  }
  if(offline){
    await selectPreset(page,preset);
    assert.equal(await page.locator('[data-preset-id="'+preset.id+'"]').getAttribute('aria-pressed'),'true','real offline native select matched exact stock case');
  }
  await settleStopped(page);
  const snap=await snapshotReadouts(page);
  assert.ok(snap.state&&snap.state.topology===preset.topology,'actual B2 native rendered state is available');
  return snap;
}
async function auditCompact(preset){
  const view=viewports[0],row={host,preset:preset.id,view:view.id,status:'HOLD',panelPreparation:null,layout:null,interaction:null,screenshots:[]};
  const ctx=await contextFor(view),page=await ctx.newPage();
  page.setDefaultTimeout(12000);
  page.on('pageerror',e=>report.errors.push(preset.id+' '+host+' pageerror '+e.message));
  page.on('console',e=>{if(e.type()==='error')report.errors.push(preset.id+' '+host+' console '+e.text());});
  page.on('request',r=>{if(/^https?:/.test(r.url())&&(!site||!r.url().startsWith(site.origin+'/')))report.errors.push(preset.id+' '+host+' external request '+r.url());});
  try{
    await routeNetwork(ctx);
    await openScenario(page,preset);
    row.panelPreparation=await openCompactPanels(page);
    await settleStopped(page);
    const before=await snapshotReadouts(page);
    assert.ok(before.state&&before.state.topology===preset.topology,'stock state survives opening panels');
    const baseCanvas=await rawCanvas(page);
    row.baselineCanvasSha256=rawHash(baseCanvas);
    row.baselineReadouts=before;
    row.screenshots.push(await screenshot(page,row,'panels-open-baseline'));
    row.layout=await inspectView(page,preset.id,view.id);
    if(row.layout.violations.length)throw new Error('compact view bounds: '+row.layout.violations.join('; '));

    let layer;
    if(offline)layer=page.getByTestId('sf-layer-schematic');
    else layer=page.getByRole('checkbox',{name:'交互电路图与节点电势'});
    assert.ok(await layer.isChecked(),'schematic layer is visibly enabled at baseline');
    await layer.uncheck();
    await settle(page);
    const hidden=await snapshotReadouts(page),hiddenCanvas=await rawCanvas(page);
    row.layerHiddenCanvasSha256=rawHash(hiddenCanvas);
    assert.ok(!await layer.isChecked(),'native schematic layer checkbox turned off');
    assert.ok(same(hidden,before),'all current stock readouts/parameters unchanged with schematic hidden');
    assert.notEqual(row.layerHiddenCanvasSha256,row.baselineCanvasSha256,'actual schematic hide changes raw Canvas');
    row.screenshots.push(await screenshot(page,row,'schematic-hidden'));
    await layer.check();
    await settle(page);
    const restored=await snapshotReadouts(page),restoredCanvas=await rawCanvas(page);
    row.layerRestoredCanvasSha256=rawHash(restoredCanvas);
    assert.ok(await layer.isChecked(),'native schematic layer restored');
    assert.ok(same(restored,before),'all current stock readouts/parameters unchanged after schematic restore');
    assert.equal(row.layerRestoredCanvasSha256,row.baselineCanvasSha256,'restored raw Canvas equals panel-open baseline');

    if(offline){
      const button=page.getByRole('button',{name:'POE 遮罩'});
      await button.click();
      await page.locator('button').filter({hasText:'POE 预测阶段 · 点击揭晓观察'}).waitFor({state:'visible'});
      const maskText=page.locator('button').filter({hasText:'POE 预测阶段 · 点击揭晓观察'}).first();
      const masked=await snapshotReadouts(page),maskCanvas=await rawCanvas(page);
      row.poeMaskedCanvasSha256=rawHash(maskCanvas);
      assert.ok(same(masked,before),'readouts/stock state unchanged under POE mask');
      // Prediction intentionally suppresses some paintings; physical readouts
      // stay invariant and the exact raw backing must return on reveal.
      row.screenshots.push(await screenshot(page,row,'poe-masked'));
      const toggle=page.getByTestId('sf-toggle-parameters');
      const panelWasOpen=await toggle.getAttribute('aria-expanded')==='true';
      if(panelWasOpen)await toggle.click();
      await maskText.click();
      await maskText.waitFor({state:'hidden'});
      if(panelWasOpen)await toggle.click();
    }else{
      await openToolsForWeb(page);
      await page.getByTestId('btn-poe-mask').click();
      if(await page.getByTestId('btn-strobe').isVisible())await page.getByTestId('btn-tools-menu').click();
      const overlay=page.getByTestId('poe-mask-overlay');
      await overlay.waitFor({state:'visible'});
      const masked=await snapshotReadouts(page),maskCanvas=await rawCanvas(page);
      row.poeMaskedCanvasSha256=rawHash(maskCanvas);
      assert.ok(same(masked,before),'readouts/stock state unchanged under POE mask');
      // Prediction intentionally suppresses some paintings; physical readouts
      // stay invariant and the exact raw backing must return on reveal.
      row.screenshots.push(await screenshot(page,row,'poe-masked'));
      const closePanel=page.getByTestId('btn-close-parameter-panel');
      const panelWasOpen=await closePanel.isVisible();
      if(panelWasOpen)await closePanel.click();
      await overlay.getByRole('button',{name:/揭晓观察/}).click();
      await overlay.waitFor({state:'hidden'});
      if(panelWasOpen)await ensureWebParameterPanel(page);
      if(await page.getByTestId('btn-strobe').isVisible())await page.getByTestId('btn-tools-menu').click();
    }
    await settle(page);
    const revealed=await snapshotReadouts(page),revealedCanvas=await rawCanvas(page);
    row.poeRevealedCanvasSha256=rawHash(revealedCanvas);
    assert.ok(same(revealed,before),'readouts/stock state unchanged after POE reveal');
    assert.equal(row.poeRevealedCanvasSha256,row.baselineCanvasSha256,'POE reveal leaves underlying raw Canvas intact');
    row.screenshots.push(await screenshot(page,row,'poe-revealed'));
    row.interaction={
      schematicLayer:'PASS_HIDE_RESTORE',
      stockReadoutsAndParameters:'PRESERVED_EXACT',
      baselineRawCanvas:row.baselineCanvasSha256,
      hiddenRawCanvas:row.layerHiddenCanvasSha256,
      restoredRawCanvas:row.layerRestoredCanvasSha256,
      poe:'PASS_MASK_REVEAL',
      maskedUnderlyingCanvas:row.poeMaskedCanvasSha256,
      revealedUnderlyingCanvas:row.poeRevealedCanvasSha256
    };
    row.status='PASS_SCOPED_VIEW';
  }catch(error){
    row.error=String(error?.stack||error);
    await screenshot(page,row,'HOLD').catch(()=>{});
    row.status='HOLD';
  }finally{
    await ctx.close();
  }
  return row;
}
async function auditPresentation(preset){
  const view=viewports[1],row={host,preset:preset.id,view:view.id,status:'HOLD',layout:null,screenshots:[]};
  const ctx=await contextFor(view),page=await ctx.newPage();
  page.setDefaultTimeout(12000);
  page.on('pageerror',e=>report.errors.push(preset.id+' '+host+' pageerror '+e.message));
  page.on('console',e=>{if(e.type()==='error')report.errors.push(preset.id+' '+host+' console '+e.text());});
  page.on('request',r=>{if(/^https?:/.test(r.url())&&(!site||!r.url().startsWith(site.origin+'/')))report.errors.push(preset.id+' '+host+' external request '+r.url());});
  try{
    await routeNetwork(ctx);
    await openScenario(page,preset);
    if(offline){
      await page.getByRole('button',{name:/大屏模式/}).click();
      await page.waitForFunction(()=>!!document.querySelector('.big-screen-mode'));
    }else{
      await page.getByTestId('btn-fullscreen-speech').click();
      await page.getByTestId('fullscreen-controls').waitFor({state:'visible'});
    }
    await settle(page);
    row.layout=await inspectView(page,preset.id,view.id);
    if(row.layout.violations.length)throw new Error('presentation bounds: '+row.layout.violations.join('; '));
    row.canvasSha256=rawHash(await rawCanvas(page));
    row.screenshots.push(await screenshot(page,row,'presentation-baseline'));
    row.status='PASS_SCOPED_VIEW';
  }catch(error){
    row.error=String(error?.stack||error);
    await screenshot(page,row,'HOLD').catch(()=>{});
    row.status='HOLD';
  }finally{
    await ctx.close();
  }
  return row;
}
try{
  const onlyCompact=process.env.PF_B2_COMPACT_DELTA==='1';
  if(onlyCompact)report.reusedPresentation='R94 exact web/file 9 stock wide presentation originals';
  for(const preset of setups){
    report.rows.push(await auditCompact(preset));
    if(!onlyCompact)report.rows.push(await auditPresentation(preset));
  }
  const allRowsPass=report.rows.length===setups.length*(onlyCompact?1:2)&&report.rows.every(r=>r.status==='PASS_SCOPED_VIEW');
  const noErrors=report.errors.length===0;
  report.status=allRowsPass&&noErrors?'PASS_SCOPED_VIEW':'HOLD';
  if(report.status!=='PASS_SCOPED_VIEW')process.exitCode=1;
}finally{
  report.finishedAt=new Date().toISOString();
  fs.writeFileSync(path.join(outDir,'report.json'),JSON.stringify(report,null,2));
  await browser.close();
  if(site)await new Promise(resolve=>site.server.close(resolve));
}
