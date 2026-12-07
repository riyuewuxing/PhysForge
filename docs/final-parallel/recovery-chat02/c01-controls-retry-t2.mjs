import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer,auditB1Physics} from '../../../scripts/visual-audit.mjs';

const MODEL='builder-composite-em-field';
const PRESETS=['circle-magnetic-focusing','halfspace-rotating-circles','circle-scaling-circles','crossed-eb-cycloid','misconception-lorentz-work'];
const PURE_B=[
  {id:'halfspace-rotating-circles',mode:'half-space',speed:2.2},
  {id:'circle-scaling-circles',mode:'circular',speed:1.12},
  {id:'misconception-lorentz-work',mode:'rectangular',speed:2.0}
];
const OUT='artifacts/recovery-chat02-t2-c01-controls-retry';
const DIST='apps/web/dist';
const hash=b=>createHash('sha256').update(b).digest('hex');
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
assert.equal(source,process.env.GITHUB_SHA,'interaction evidence must use this exact workflow commit');
const build=JSON.parse(fs.readFileSync(path.join(DIST,'t02-build-provenance.json'),'utf8'));
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
  const p=path.join(d,e.name);
  return e.isDirectory()?walk(p):e.name==='t02-build-provenance.json'?[]:[[path.relative(DIST,p),hash(fs.readFileSync(p))]];
});
assert.equal(build.source,source);
assert.equal(build.distSha256,hash(JSON.stringify(walk(DIST))));
assert.equal(build.indexSha256,hash(fs.readFileSync(path.join(DIST,'index.html'))));
fs.mkdirSync(OUT,{recursive:true});
const report={scope:{model:MODEL,presets:PRESETS},source,build,rows:[],story:[],existingPhysicsAudit:[],errors:[],external:[],files:[],status:'RUNNING'};
const save=()=>{report.files=fs.readdirSync(OUT).filter(n=>n.endsWith('.png')).sort().map(name=>({name,sha256:hash(fs.readFileSync(path.join(OUT,name)))}));fs.writeFileSync(path.join(OUT,'report.json'),JSON.stringify(report,null,2));};
const {server,origin}=await startDistServer();
let browser,context,page;
const snap=async name=>{
  const file=path.join(OUT,name+'.png');
  const bytes=await page.screenshot({path:file});
  report.files.push({name:name+'.png',sha256:hash(bytes)});
  save();
};
const read2d=()=>page.getByTestId('simulation-canvas').evaluate(c=>({t:Number(c.dataset.b1Time),view:JSON.parse(c.dataset.b1Viewport||'null'),autoFit:c.dataset.b1AutoFit}));
const setPreset=async id=>{
  assert.ok(PRESETS.includes(id),'C01 scope violation: '+id);
  await page.goto(origin+'/PhysForge/?model='+MODEL+'&preset='+id,{waitUntil:'networkidle'});
  await page.waitForFunction(m=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===m,MODEL);
  if(!await page.getByTestId('preset-select').count())await page.getByTestId('rail-btn-parameters').click();
  await selectPreset(page,id,true);
  await page.waitForFunction(()=>{const c=document.querySelector('[data-testid="simulation-canvas"]');return c&&Number.isFinite(Number(c.dataset.b1Time));});
};
const readRendered3d=async()=>{
  const stage=page.getByTestId('three-stage-container');
  await stage.waitFor({state:'visible',timeout:20000});
  await page.waitForFunction(()=>{
    const e=document.querySelector('[data-testid="three-stage-container"]');
    const t=Number(e?.dataset.b1Time),rt=Number(e?.dataset.b1RenderTime),p=JSON.parse(e?.dataset.b1RenderPrimary||'null');
    return Number.isFinite(t)&&Number.isFinite(rt)&&p&&Math.abs(t-rt)<.02;
  },null,{timeout:15000});
  const d=await stage.evaluate(e=>({time:Number(e.dataset.b1Time),renderTime:Number(e.dataset.b1RenderTime),mode:e.dataset.b1RenderMode,primary:JSON.parse(e.dataset.b1RenderPrimary||'null'),exits:JSON.parse(e.dataset.b1RenderExits||'[]'),screenBounds:JSON.parse(e.dataset.b1ScreenBounds||'null')}));
  return d;
};
try{
  browser=await launchBrowser();
  context=await browser.newContext({viewport:{width:1280,height:720},locale:'zh-CN',acceptDownloads:true,serviceWorkers:'block'});
  page=await context.newPage();
  page.setDefaultTimeout(15000);
  page.on('pageerror',e=>report.errors.push(String(e.message||e)));
  page.on('request',r=>{if(/^https?:/.test(r.url())&&new URL(r.url()).origin!==new URL(origin).origin)report.external.push(r.url());});

  for(const spec of PURE_B){
    const row={preset:spec.id,mode:spec.mode,checks:[],status:'HOLD'};
    report.rows.push(row);
    try{
    await setPreset(spec.id);
    let state=await read2d();
    assert.ok(Math.abs(state.t)<1e-8,'preset did not start at t=0');
    row.initial2d=state;
    await snap(spec.id+'-initial-2d');

    const step=page.locator('[data-testid="btn-step"]:visible').first();
    await step.click();
    await page.waitForFunction(before=>Number(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.b1Time)>before,state.t,{timeout:5000});
    const stepped=await read2d();
    assert.ok(stepped.t>0&&stepped.t<=0.1,'single-step delta outside expected fixed-step scale');
    row.singleStepSeconds=stepped.t;
    row.checks.push('real single step');
    await page.locator('[data-testid="btn-reset"]:visible').first().click();
    await page.waitForFunction(()=>Math.abs(Number(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.b1Time||NaN))<1e-8);
    assert.ok(Math.abs((await read2d()).t)<1e-8,'reset did not restore t=0');

    await page.getByTestId('btn-fullscreen-speech').click();
    await page.getByTestId('fullscreen-controls').waitFor({state:'visible'});
    await page.getByTestId('btn-view-3d-fullscreen').click();
    await page.getByTestId('three-stage-container').waitFor({state:'visible',timeout:20000});
    const play=page.getByTestId('fullscreen-controls').getByTestId('btn-play-pause');
    await play.click();
    await page.waitForFunction(mode=>{
      const e=document.querySelector('[data-testid="three-stage-container"]');
      if(!e)return false;
      const t=Number(e.dataset.b1RenderTime),exits=JSON.parse(e.dataset.b1RenderExits||'[]');
      return Number.isFinite(t)&&t>=.35&&exits.length>0&&e.dataset.b1RenderMode===mode;
    },spec.mode,{timeout:30000});
    if(await play.getAttribute('aria-label')==='暂停')await play.click();
    await page.waitForTimeout(180);
    const late=await readRendered3d();
    assert.ok(late.time>=.35&&late.exits.length>0,'actual first boundary event not observed');
    const speed=Math.hypot(late.primary.velocity.x,late.primary.velocity.y);
    assert.ok(Math.abs(speed-spec.speed)<1e-6,'pure-B speed changed: '+JSON.stringify({speed,expected:spec.speed}));
    row.late3d=late;
    row.speedMps=speed;
    row.checks.push('actual boundary event and independent pure-B speed oracle');
    await snap(spec.id+'-late-3d');

    const playTime=late.time;
    await page.getByTestId('btn-view-3d-fullscreen').click();
    await page.getByTestId('three-stage-container').waitFor({state:'detached',timeout:20000});
    await page.getByTestId('simulation-canvas').waitFor({state:'visible'});
    const back2d=await read2d();
    assert.ok(Math.abs(back2d.t-playTime)<.02,'3D to 2D altered physical time');
    await page.getByTestId('btn-view-3d-fullscreen').click();
    const roundTrip=await readRendered3d();
    assert.ok(Math.abs(roundTrip.time-playTime)<.02,'2D to 3D altered physical time');
    row.viewRoundTrip={pausedTime:playTime,back2d:back2d.t,back3d:roundTrip.time};
    row.checks.push('actual 2D/3D round-trip preserves paused time');
    // Studio deliberately retains the user's current view3dEnabled setting.
    await page.getByTestId('btn-exit-fullscreen-speech').click();
    await page.waitForFunction(()=>document.querySelector('[data-testid="app-shell"]')?.dataset.appMode==='studio');
    const studio3d=await readRendered3d();
    assert.ok(Math.abs(studio3d.time-playTime)<.02,'exit fullscreen changed paused time');
    if(!await page.getByTestId('btn-view-3d').isVisible())await page.getByTestId('btn-tools-menu').click();
    await page.getByTestId('btn-view-3d').click();
    await page.getByTestId('simulation-canvas').waitFor({state:'visible'});
    assert.ok(Math.abs((await read2d()).t-playTime)<.02,'studio 3D to 2D changed paused time');
    row.studioReturn={preserved3dTime:studio3d.time,back2d:(await read2d()).t};
    if(await page.getByTestId('tools-menu').isVisible())await page.getByTestId('btn-tools-menu').click();

    const canvas=page.getByTestId('simulation-canvas');
    if(await page.getByTestId('btn-close-parameter-panel').isVisible())await page.getByTestId('btn-close-parameter-panel').click();
    await page.evaluate(async()=>{await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
    const beforePan=await read2d();
    const rect=await canvas.boundingBox();
    assert.ok(rect&&beforePan.view,'2D viewport diagnostics missing');
    const px=rect.x+rect.width*.16,py=rect.y+rect.height*.19;
    const hit=await canvas.evaluate((e,{x,y})=>{const target=document.elementFromPoint(x,y);return {ok:target===e,target:target?.dataset.testid??target?.localName};},{x:px,y:py});
    row.panHit=hit;assert.ok(hit.ok,'camera pan must hit real canvas, not '+hit.target);
    await page.mouse.move(px,py);await page.mouse.down();
    await page.mouse.move(px+38,py+24,{steps:6});await page.mouse.up();
    await page.waitForFunction(()=>document.querySelector('[data-testid="simulation-canvas"]')?.dataset.b1AutoFit==='false');
    const afterPan=await read2d();
    assert.ok(Math.abs(afterPan.view.offsetX-beforePan.view.offsetX)>10||Math.abs(afterPan.view.offsetY-beforePan.view.offsetY)>10,'real canvas pan did not change viewport');
    assert.ok(Math.abs(afterPan.t-beforePan.t)<.02,'2D pan changed simulation time');
    row.pan={before:beforePan.view,after:afterPan.view,timeBefore:beforePan.t,timeAfter:afterPan.t};
    row.checks.push('real paused 2D pan');
    if(await page.getByTestId('btn-reset-view').isVisible()){
      await page.getByTestId('btn-reset-view').click();
      await page.waitForFunction(()=>document.querySelector('[data-testid="simulation-canvas"]')?.dataset.b1AutoFit==='true');
      assert.ok(Math.abs((await read2d()).t-afterPan.t)<.02,'camera reset changed simulation time');
      row.checks.push('camera reset without timeline reset');
    }else row.cameraReset='NOT_RUN: reset-view control not present';
    await snap(spec.id+'-pan-reset');

    if(!await page.getByTestId('btn-close-parameter-panel').isVisible())await page.getByTestId('rail-btn-parameters').click();
    const detail=page.locator('details summary').filter({hasText:'更多参数与图层'}).first();
    if(await detail.count()&&!await detail.evaluate(e=>e.parentElement.open))await detail.click();
    const slider=page.getByTestId('param-slider-initialSpeed');
    await slider.waitFor({state:'visible'});
    const old=Number(await slider.inputValue()),min=Number(await slider.getAttribute('min')),max=Number(await slider.getAttribute('max'));
    const box=await slider.boundingBox();
    assert.ok(box&&max>min);
    const oldText=await page.getByTestId('param-value-initialSpeed').textContent();
    const oldFraction=(old-min)/(max-min),newFraction=Math.min(.9,Math.max(.25,oldFraction+.2));
    const pad=8;
    const x0=box.x+pad+(box.width-2*pad)*oldFraction;
    const x1=box.x+pad+(box.width-2*pad)*newFraction;
    await page.mouse.move(x0,box.y+box.height/2);await page.mouse.down();
    await page.mouse.move(x1,box.y+box.height/2,{steps:8});await page.mouse.up();
    await page.waitForFunction(oldValue=>Number(document.querySelector('[data-testid="param-slider-initialSpeed"]')?.value)!==oldValue,old,{timeout:5000});
    const newValue=Number(await slider.inputValue()),newText=await page.getByTestId('param-value-initialSpeed').textContent();
    assert.notEqual(newValue,old,'real slider drag did not update model parameter');
    assert.ok(newText&&newText.trim()!==oldText?.trim(),'displayed parameter did not follow the actual drag');
    row.parameterDrag={old,updated:newValue,oldText,newText:newText.trim(),range:{min,max}};
    row.checks.push('real initial-speed range drag and same-panel readout update');

    // Parameter edits reset the clock; a real visible trajectory is required
    // before testing the trajectory layer, rather than comparing two t=0 images.
    const play2=page.getByTestId('topbar').getByTestId('btn-play-pause');
    if(await play2.getAttribute('aria-label')==='运行')await play2.click();
    await page.waitForFunction(()=>Number(document.querySelector('[data-testid=simulation-canvas]')?.dataset.b1Time)>.35);
    if(await play2.getAttribute('aria-label')==='暂停')await play2.click();
    const layer=page.locator('label').filter({hasText:'粒子连续轨迹'}).locator('input[type="checkbox"]').first();
    await layer.waitFor({state:'visible'});
    if(await layer.isChecked()){
      const before=await canvas.screenshot();
      await layer.click();
      await page.waitForFunction(()=>{const l=[...document.querySelectorAll('label')].find(x=>x.textContent?.includes('粒子连续轨迹'));return l?.querySelector('input')?.checked===false;});
      await page.waitForTimeout(100);
      const after=await canvas.screenshot();
      assert.notEqual(hash(before),hash(after),'hiding the actual trajectory layer did not change the rendered canvas');
      row.layerToggle={layer:'trajectory',beforeSha256:hash(before),hiddenSha256:hash(after),renderedCanvasChanged:true};
      await layer.click();
      assert.equal(await layer.isChecked(),true,'trajectory layer did not restore');
      row.checks.push('real trajectory layer hide/show changes rendered pixels');
    }else{
      await layer.click();
      assert.equal(await layer.isChecked(),false,'trajectory layer did not hide');
      await layer.click();
      assert.equal(await layer.isChecked(),true,'trajectory layer did not restore');
      row.layerToggle={layer:'trajectory',note:'trajectory started hidden; hide/show control toggled'};
      row.checks.push('real trajectory layer hide/show control');
    }
    await selectPreset(page,spec.id,true);
    await page.waitForFunction(()=>Math.abs(Number(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.b1Time||NaN))<1e-8);
    row.status='PASS_SCOPED';
  }catch(e){row.error=String(e.stack??e);await snap(spec.id+'-HOLD').catch(()=>{});save();}
  }

  // The remaining two stock cases receive the independent analytic browser audit:
  // magnetic focusing exit convergence and the exact E×B cycloid state.
  const auditPage=await context.newPage();
  auditPage.setDefaultTimeout(15000);
  auditPage.on('pageerror',e=>report.errors.push(String(e.message||e)));
  auditPage.on('request',r=>{if(/^https?:/.test(r.url())&&new URL(r.url()).origin!==new URL(origin).origin)report.external.push(r.url());});
  report.existingPhysicsAudit=await auditB1Physics(auditPage,origin,async name=>{
    const file=path.join(OUT,'physics-'+name+'.png');
    const bytes=await auditPage.screenshot({path:file});
    report.files.push({name:path.basename(file),sha256:hash(bytes)});
    save();
  });

  // B1 owns one three-beat authored Story: single-particle radius, equal-radius focusing, then
  // different-speed scaled circles. The Story is applicable to this model, not to the two
  // other mode families. Advance each real beat through the actual HUD, no synthetic time.
  await setPreset('circle-magnetic-focusing');
  await page.getByTestId('btn-fullscreen-speech').click();
  await page.getByTestId('fullscreen-controls').waitFor({state:'visible'});
  const storyToggle=page.getByTestId('btn-toggle-story');
  assert.equal(await storyToggle.isDisabled(),false,'authored magnetic Story is unexpectedly unavailable');
  await storyToggle.click();
  const hud=page.getByTestId('story-hud');
  await hud.waitFor({state:'visible'});
  for(let i=0;i<3;i++){
    const expected=(i+1)+'/3';
    await page.waitForFunction(v=>document.querySelector('[data-testid="story-progress"]')?.textContent===v,expected);
    const caption=await page.getByTestId('story-caption').textContent();
    assert.ok(caption&&caption.length>8,'Story beat caption missing');
    const family=await page.locator('#param-family').evaluate(e=>e.value).catch(()=>null);
    const details={index:i+1,progress:expected,caption:caption.trim(),family:family||'not exposed in fullscreen DOM'};
    report.story.push(details);
    await snap('story-beat-'+(i+1));
    if(i<2){
      await page.getByTestId('btn-story-next').click();
      await page.waitForFunction(v=>document.querySelector('[data-testid="story-progress"]')?.textContent===v,(i+2)+'/3');
    }
  }
  assert.match(report.story[0].caption,/洛伦兹|速率/);
  assert.match(report.story[1].caption,/平行入射|磁聚焦/);
  assert.match(report.story[2].caption,/不同速率|半径/);
  report.storyNavigation=report.story.map(x=>x.progress).join(',');
  await page.getByTestId('btn-toggle-story').click();
  await page.getByTestId('btn-exit-fullscreen-speech').click();
  report.storyStatus='PASS_SCOPED_AUTHORED_THREE_BEAT_NAVIGATION';

  assert.deepEqual(report.errors,[],'browser page errors occurred');
  assert.deepEqual(report.external,[],'unexpected external network request occurred');
  assert.equal(report.rows.length,3);
  assert.ok(report.rows.every(r=>r.status==='PASS_SCOPED'));
  report.status='PASS_SCOPED';
}catch(error){
  report.failure=String(error.stack||error);
  if(page){report.failureView=await page.evaluate(()=>({mode:document.querySelector('[data-testid="app-shell"]')?.dataset.appMode,view:[...document.querySelectorAll('[data-testid="simulation-canvas"],[data-testid="three-stage-container"]')].map(e=>({id:e.dataset.testid,rect:e.getBoundingClientRect().toJSON(),data:{...e.dataset}}))})).catch(()=>null);await snap('actual-failure').catch(()=>{});}
  report.status='HOLD';
  throw error;
}finally{
  save();
  await context?.close();
  await browser?.close();
  await new Promise(resolve=>server.close(resolve));
}