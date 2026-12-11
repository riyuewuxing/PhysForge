import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from '../../../../scripts/visual-audit.mjs';

const lane=process.env.PF_LANE;assert.ok(['conductor','uniform','zero'].includes(lane));const out='evidence/E10-native-'+lane;
fs.mkdirSync(out,{recursive:true});
const stageId='three-stage-container', model='em-3d-magnetic-fields';
const stageSelector='[data-testid="'+stageId+'"]';
const sha=b=>createHash('sha256').update(b).digest('hex');
const pinPaths=['apps/web/src/stage/ThreeStage.tsx','apps/web/src/stage/DirectSpatialInputs.tsx','apps/web/src/stage/spatialMaterials.ts','apps/web/src/components/SimulationStage.tsx','simulations/em-3d-magnetic-fields/plugin.ts','simulations/em-3d-magnetic-fields/engine.ts','simulations/em-3d-magnetic-fields/presets.ts','scripts/visual-audit.mjs'];
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
const report={product:process.env.PF_PRODUCT,scope:'Exact authored classroom scenes only; read-only native WebGL ownership of an ideal conductor mesh and the central uniform-field line, layer visibility gate, no edits, apparatus, hardware or replay',status:'RUNNING',source:git('rev-parse','HEAD'),pins:Object.fromEntries(pinPaths.map(p=>[p,git('rev-parse','HEAD:'+p)])),cases:[],screenshots:[],errors:[]};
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
async function shortlist(page,png,kind){
  return await page.evaluate(async ({b64,kind})=>{
    const img=new Image();
    img.src='data:image/png;base64,'+b64;
    await img.decode();
    const layer=document.createElement('canvas');
    const w=layer.width=img.naturalWidth,h=layer.height=img.naturalHeight;
    const ctx=layer.getContext('2d',{willReadFrequently:true});
    ctx.drawImage(img,0,0);
    const c=document.querySelector('[data-testid="three-stage-container"] canvas');
    const rect=c.getBoundingClientRect();
    const {data}=ctx.getImageData(0,0,w,h);
    const list=[];
    for(let y=12;y<h-12;y++)for(let x=12;x<w-12;x++){
      const i=(y*w+x)*4,[r,g,b]=[data[i],data[i+1],data[i+2]];
      if(kind==='conductor'&&!(r>72&&r-g>18&&g-b>10&&r-b>38&&r/g>1.20))continue;
      if(kind==='field'&&!(g>61&&g-r>20&&b-r>30&&b>=g-12))continue;
      const dx=x/w-.5,dy=y/h-.5;
      const radial=Math.hypot(dx,dy);
      if(radial>.46)continue;
      if(kind==='field'&&radial>.36)continue;
      const strength=kind==='field'?(g-r)+(b-r):(r-g)+(g-b);
      const px=Math.round(rect.left+(x+.5)/w*rect.width),py=Math.round(rect.top+(y+.5)/h*rect.height);
      if(document.elementFromPoint(px,py)!==c)continue;
      list.push({x:px,y:py,rgb:[r,g,b],score:strength-(kind==='field'?270:135)*radial});
    }
    list.sort((a,b)=>b.score-a.score);
    const kept=[];
    const cells=new Set();
    for(const point of list){
      const cell=Math.floor(point.x/4)+','+Math.floor(point.y/4);
      if(cells.has(cell))continue;
      cells.add(cell);
      kept.push(point);
      if(kept.length===100)break;
    }
    return kept;
  },{b64:png.toString('base64'),kind});
}
const cases=(lane==='conductor'?[['helmholtz-uniform-core-3d','helmholtz-coil',['currentI','radiusR']],['single-loop-biot-savart','single-loop',['currentI','radiusR']],['finite-solenoid-3d','finite-solenoid',['currentI','radiusR','solenoidTurns']],['finite-wire-reverse','straight-wire',['currentI']]].map(([preset,geom,keys])=>({preset,geom,kind:'conductor',owner:'实际载流线圈 / 导线',keys,layer:'3D 载流线圈/导线'})):lane==='uniform'?['uniform-3d-helical-pitch','uniform-negative-charge','uniform-negative-field','uniform-parallel-only'].map(preset=>({preset,geom:'uniform-helix',kind:'field',owner:'匀强磁场',keys:['uniformBz'],layer:'3D Biot-Savart 空间磁感线'})):[{preset:'uniform-zero-field',geom:'uniform-helix',kind:'particle',owner:'粒子初始条件',keys:['qOverM','vPerp','vParallel']}]);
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
    await page.goto(origin+'/PhysForge/?model='+model+'&preset='+stock.preset,{waitUntil:'domcontentloaded'});
    await page.waitForFunction(id=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===id,model);
    assert.equal(await page.getByTestId('preset-select').inputValue(),stock.preset);
    const stage=page.getByTestId(stageId);
    // Every one of these nine published lessons opens on its actual 3D stage. It is lazy and its native mounting is not a request for a second toggle.
    await stage.waitFor({state:'visible',timeout:30000});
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
    await arm.click();
    await tick(page);
    const shot=await capture(page,stock.preset+'-armed-native-canvas',canvas);
    const points=stock.kind==='particle'?await stage.evaluate(e=>{const p=JSON.parse(e.dataset.e10ParticleProjection);const c=e.querySelector('canvas'),r=c.getBoundingClientRect();return p.visible?[{x:r.left+p.x,y:r.top+p.y,projection:p}]:[];}):await shortlist(page,shot,stock.kind);
    row.candidateCount=points.length;
    assert.ok(points.length>0,'painted canvas produced no candidate geometry pixels');
    let hit=null;
    for(const point of points){
      const traceTop=await page.evaluate(({x,y})=>Boolean(document.elementFromPoint(x,y)?.matches('[data-testid="three-stage-container"] canvas')),point);
      if(!traceTop)continue;
      await page.mouse.click(point.x,point.y);
      await tick(page);
      const selected=await editor.count()?await editor.getAttribute('aria-label'):null;
      row.candidates.push({...point,selected});
      if(selected===stock.owner){hit=point;break;}
      if(selected)await arm.click(); // re-arm clears only the editor; no input is submitted
    }
    assert.ok(hit,'actual native ray did not reach the expected geometry editor');
    assert.equal(await arm.getAttribute('aria-pressed'),'false');
    const inputs=editor.locator('input[type="number"]');
    const fields=await inputs.evaluateAll(items=>items.map(input=>({name:input.name,value:Number(input.value),min:Number(input.min),max:Number(input.max),step:Number(input.step),valid:input.validity.valid})));
    assert.deepEqual(fields.map(f=>f.name).sort(),[...stock.keys].sort(),'owner must offer only its own inputs');
    for(const f of fields)assert.ok(f.valid&&Number.isFinite(f.value)&&f.value>=f.min&&f.value<=f.max&&f.step>0,f.name+' native authored range');
    assert.deepEqual((await read()).frame,before.frame,'opening a read-only native ray editor did not change measured physics or time');
    assert.equal((await read()).direction,before.direction,'geometry ray is not camera orbit');
    const trace=await page.evaluate(()=>window.__e10RayTrace.slice());
    const pointer=trace.at(-1);
    assert.ok(pointer?.trusted&&pointer.primary&&pointer.button===0&&pointer.pointerType==='mouse'&&Math.abs(pointer.x-hit.x)<1&&Math.abs(pointer.y-hit.y)<1,'real trusted native pointer click on WebGL canvas');
    row.pointerTrace=trace;
    row.ownerHit={hit,fields,pointer};
    await capture(page,stock.preset+'-actual-read-only-owner');
    await editor.getByRole('button',{name:'关闭',exact:true}).click();
    if(stock.kind==='particle'){
      assert.equal(before.frame.uniformBz,0);assert.equal(Number(before.field),0,'zero physical B: must not draw a non-existent 3D field line');assert.deepEqual((await read()).frame,before.frame);
      await arm.click();const empty=await stage.evaluate(e=>{const c=e.querySelector('canvas'),r=c.getBoundingClientRect();for(const f of [.16,.3,.72,.85]){const x=r.left+r.width*f,y=r.top+r.height*.25;if(document.elementFromPoint(x,y)===c)return {x,y};}return null;});assert.ok(empty);await page.mouse.click(empty.x,empty.y);await tick(page);assert.equal(await editor.count(),0,'empty native WebGL space must have no field or phantom owner');row.zeroField={fieldLines:0,empty,sourceHit:hit};await capture(page,stock.preset+'-zero-field-native');row.status='PASS_SCOPED_ACTUAL_NATIVE_GEOMETRY_OWNER';return;
    }
    const layer=page.getByRole('checkbox',{name:stock.layer,exact:true});
    if(!(await layer.isVisible())){
      const rail=page.getByTestId('rail-btn-parameters');if(await rail.getAttribute('aria-expanded')==='false')await rail.click();
      // Closed <details> descendants are excluded from the accessibility tree until the real summary is activated. Locate the visible disclosure, then verify ownership by the now-accessible checkbox.
      const summary=page.locator('#workbench-parameter-panel details > summary').filter({hasText:'更多参数与图层'});await summary.waitFor({state:'visible'});const details=summary.locator('..');if(!await details.evaluate(d=>d.open))await summary.click();assert.equal(await details.getByRole('checkbox',{name:stock.layer,exact:true}).count(),1,'published and now expanded teacher inspector owns this layer');
    }
    assert.equal(await layer.isChecked(),true,'native layer begins visible');
    await layer.uncheck();
    await tick(page);
    assert.equal(await layer.isChecked(),false);
    await arm.click();
    const blankTarget=await page.evaluate(({x,y})=>Boolean(document.elementFromPoint(x,y)?.matches('[data-testid="three-stage-container"] canvas')),hit);
    assert.ok(blankTarget,'same CSS hit coordinate still targets WebGL canvas after layer is hidden');
    await page.mouse.click(hit.x,hit.y);
    await tick(page);
    const hiddenSelection=await editor.count()?await editor.getAttribute('aria-label'):null;
    assert.notEqual(hiddenSelection,stock.owner,'hidden geometry must not preserve a ghost target at the same point');
    const negative=await page.evaluate(()=>window.__e10RayTrace.at(-1));
    assert.ok(negative?.trusted&&Math.abs(negative.x-hit.x)<1&&Math.abs(negative.y-hit.y)<1,'hidden-geometry negative check uses a trusted native click');
    row.hiddenLayer={hiddenSelection,pointer:negative,checked:await layer.isChecked()};
    await capture(page,stock.preset+'-hidden-owner-negative');
    if(await editor.count())await editor.getByRole('button',{name:'关闭',exact:true}).click();
    else if(await arm.getAttribute('aria-pressed')==='true')await arm.click();
    await layer.check();
    await tick(page);
    assert.equal(await layer.isChecked(),true);
    assert.deepEqual((await read()).frame,before.frame,'layer toggle and read-only selection retain original physics');
    row.status='PASS_SCOPED_ACTUAL_NATIVE_GEOMETRY_OWNER';
  }catch(e){
    row.status='HOLD';row.error=String(e.stack||e);
    row.pointerTrace=await page.evaluate(()=>window.__e10RayTrace||[]).catch(()=>[]);
    await capture(page,stock.preset+'-HOLD').catch(()=>{});
  }finally{await context.close();}
}
try{
  browser=await launchBrowser();
  for(const stock of cases)await test(stock);
  report.status=report.cases.length===cases.length&&report.cases.every(r=>r.status==='PASS_SCOPED_ACTUAL_NATIVE_GEOMETRY_OWNER')&&!report.errors.length?'PASS_SCOPED':'HOLD';
  if(report.status!=='PASS_SCOPED')process.exitCode=1;
}catch(e){
  report.status='HOLD';report.errors.push(String(e.stack||e));process.exitCode=1;
}finally{
  fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));
  if(browser)await browser.close();
  await new Promise(resolve=>server.close(resolve));
}
