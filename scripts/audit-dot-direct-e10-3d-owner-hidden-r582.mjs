import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const out='artifacts/dot-direct-e10-3d-owner-hidden-r582';
fs.mkdirSync(out,{recursive:true});
const stageId='three-stage-container', model='em-3d-magnetic-fields';
const stageSelector='[data-testid="'+stageId+'"]';
const sha=b=>createHash('sha256').update(b).digest('hex');
const pinPaths=['apps/web/src/stage/ThreeStage.tsx','apps/web/src/stage/DirectSpatialInputs.tsx','apps/web/src/stage/spatialMaterials.ts','apps/web/src/components/SimulationStage.tsx','simulations/em-3d-magnetic-fields/plugin.ts','simulations/em-3d-magnetic-fields/engine.ts','simulations/em-3d-magnetic-fields/presets.ts','scripts/visual-audit.mjs'];
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
const report={scope:'Exact authored classroom scenes only; read-only native WebGL ownership of an ideal conductor mesh and the central uniform-field line, layer visibility gate, no edits, apparatus, hardware or replay',status:'RUNNING',reusePositive:{run:48204929119,source:'f5706b7b217b6ea921a1fd962897af42fe8c7ece',reportSha256:'b8a8a4b3260c3fe3a9e4c8ca7a6e3b16cf6480b584077ead0ca48fc2b4fafc6e'},source:git('rev-parse','HEAD'),pins:Object.fromEntries(pinPaths.map(p=>[p,git('rev-parse','HEAD:'+p)])),cases:[],screenshots:[],errors:[]};
assert.equal(process.env.GITHUB_SHA||report.source,report.source);
const {server,origin}=await startDistServer();
let browser;
async function capture(page,name,locator=null){
  const file=name+'.png';
  const image=await (locator||page).screenshot({path:path.join(out,file),animations:'disabled'});
  report.screenshots.push({file,sha256:sha(image),bytes:image.length});
  return image;
}
function recordNativePicker(){
  window.__e10RayTrace=[];
  document.addEventListener('pointerdown',event=>{
    const c=event.target;
    if(!(c instanceof HTMLCanvasElement)||!c.closest('[data-testid="three-stage-container"]')) return;
    window.__e10RayTrace.push({x:event.clientX,y:event.clientY,pointerType:event.pointerType,trusted:event.isTrusted,button:event.button,primary:event.isPrimary});
  },true);
}
const cases=[
 {preset:'single-loop-biot-savart',geom:'single-loop',kind:'conductor',owner:'实际载流线圈 / 导线',keys:['currentI','radiusR'],layer:'3D 载流线圈/导线'},
 {preset:'uniform-negative-field',geom:'uniform-helix',kind:'field',owner:'匀强磁场',keys:['uniformBz'],layer:'3D Biot-Savart 空间磁感线'}
];
const tick=page=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
async function test(stock){
  const row={...stock,status:'RUNNING',candidates:[],pointerTrace:[]};
  report.cases.push(row);
  const context=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
  const page=await context.newPage();
  page.setDefaultTimeout(14000);
  page.on('pageerror',e=>report.errors.push(stock.kind+' page: '+e.message));
  page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))report.errors.push('unexpected external '+r.url());});
  page.on('response',r=>{if(r.status()>=400)report.errors.push('HTTP '+r.status()+' '+r.url());});
  try {
    await page.addInitScript(recordNativePicker);
    await page.goto(origin+'/PhysForge/?model='+model,{waitUntil:'domcontentloaded'});
    await page.waitForFunction(id=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===id,model);
    await page.getByTestId('preset-select').selectOption(stock.preset);
    const stage=page.getByTestId(stageId);
    if(!(await stage.isVisible()))await page.getByTestId('btn-view-3d').click();
    const canvas=stage.locator('canvas');
    await page.waitForFunction(({sel,geom})=>{
      const e=document.querySelector(sel),c=e?.querySelector('canvas'),m=JSON.parse(e?.dataset.magneticRendered||'null');
      return Boolean(c?.width>0&&Number(e?.dataset.morphT)===0&&m?.geometryType===geom&&m.t===0);
    },{sel:stageSelector,geom:stock.geom});
    const read=()=>stage.evaluate(e=>({frame:JSON.parse(e.dataset.magneticRendered||'null'),direction:e.querySelector('[data-magnetic-axis-widget]')?.getAttribute('data-axis-orientation'),conductors:e.dataset.conductorCount,field:e.dataset.fieldLineCount}));
    const before=await read();
    assert.equal(before.frame.t,0);
    const arm=page.getByTestId('e10-spatial-pick');
    const editor=page.getByTestId('e10-spatial-selected');
    assert.equal(await arm.getAttribute('aria-pressed'),'false');
    // Use the exact positive real CSS anchor from the prior verified archive.
    // The two prior positive clicks are not replayed.
    const hit=stock.kind==='conductor'?{x:817,y:519}:{x:757,y:493};
    const count=state=>Number(stock.kind==='conductor'?state.conductors:state.field);
    assert.ok(count(before)>0,'painted geometry actually begins present');
    const inspector=page.getByTestId('right-control-panel');
    const open=async()=>{
      if(!(await inspector.isVisible()))await page.getByTestId('btn-tools-parameter-panel').click();
      await inspector.waitFor({state:'visible'});
      const control=inspector.getByRole('checkbox',{name:stock.layer,exact:true});
      if(!(await control.isVisible()))await inspector.locator('summary').filter({hasText:'更多参数与图层'}).first().click();
      await control.waitFor({state:'visible'});
      return control;
    };
    const initiallyOpen=await inspector.isVisible();
    let layer=await open();
    assert.equal(await layer.isChecked(),true,'native layer begins visible');
    await layer.uncheck();
    assert.equal(await layer.isChecked(),false);
    if(!initiallyOpen)await page.getByTestId('btn-close-parameter-panel').click();
    await page.waitForFunction(({sel,kind})=>Number(document.querySelector(sel)?.dataset[kind==='conductor'?'conductorCount':'fieldLineCount'])===0,{sel:stageSelector,kind:stock.kind});
    await tick(page);
    const hiddenBefore=await read();
    assert.equal(count(hiddenBefore),0,'genuine ThreeStage geometry count became zero');
    assert.deepEqual(hiddenBefore.frame,before.frame,'hiding a path only affects visible geometry');
    row.oldPositiveClient=hit;
    row.hiddenGeometryCount=count(hiddenBefore);
    await arm.click();
    const blankTarget=await page.evaluate(({x,y})=>Boolean(document.elementFromPoint(x,y)?.matches('[data-testid="three-stage-container"] canvas')),hit);
    assert.ok(blankTarget,'same CSS hit coordinate still targets WebGL canvas after layer is hidden');
    await page.mouse.click(hit.x,hit.y);
    await tick(page);
    const hiddenSelection=await editor.count()?await editor.getAttribute('aria-label'):null;
    assert.notEqual(hiddenSelection,stock.owner,'hidden geometry must not preserve a ghost target at the same point');
    const negative=await page.evaluate(()=>window.__e10RayTrace.at(-1));
    assert.ok(negative?.trusted&&Math.abs(negative.x-hit.x)<1&&Math.abs(negative.y-hit.y)<1,'hidden-geometry negative check uses a trusted native click');
    row.hiddenLayer={hiddenSelection,pointer:negative,checked:false};
    await capture(page,stock.kind+'-hidden-owner-negative');
    if(await editor.count())await editor.getByRole('button',{name:'关闭',exact:true}).click();
    else if(await arm.getAttribute('aria-pressed')==='true')await arm.click();
    layer=await open();
    await layer.check();
    if(!initiallyOpen)await page.getByTestId('btn-close-parameter-panel').click();
    await page.waitForFunction(({sel,kind})=>Number(document.querySelector(sel)?.dataset[kind==='conductor'?'conductorCount':'fieldLineCount'])>0,{sel:stageSelector,kind:stock.kind});
    await tick(page);
    assert.ok(count(await read())>0,'native layer restores rendered geometry');
    assert.deepEqual((await read()).frame,before.frame,'layer toggle and read-only selection retain original physics');
    row.status='PASS_SCOPED_ACTUAL_NATIVE_GEOMETRY_OWNER';
  }catch(e){
    row.status='HOLD';row.error=String(e.stack||e);
    row.pointerTrace=await page.evaluate(()=>window.__e10RayTrace||[]).catch(()=>[]);
    await capture(page,stock.kind+'-HOLD').catch(()=>{});
  }finally{await context.close();}
}
try{
  browser=await launchBrowser();
  for(const stock of cases)await test(stock);
  report.status=report.cases.length===2&&report.cases.every(r=>r.status==='PASS_SCOPED_ACTUAL_NATIVE_GEOMETRY_OWNER')&&!report.errors.length?'PASS_SCOPED':'HOLD';
  if(report.status!=='PASS_SCOPED')process.exitCode=1;
}catch(e){
  report.status='HOLD';report.errors.push(String(e.stack||e));process.exitCode=1;
}finally{
  fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));
  if(browser)await browser.close();
  await new Promise(resolve=>server.close(resolve));
}
