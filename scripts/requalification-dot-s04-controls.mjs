import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { launchBrowser, startDistServer, selectPreset } from './visual-audit.mjs';

const out='artifacts/dot-s04-controls', dist='apps/web/dist';
const hash=b=>createHash('sha256').update(b).digest('hex');
const stamp=JSON.parse(fs.readFileSync(dist+'/t02-build-provenance.json','utf8'));
assert.equal(stamp.source,'4a9e658a3f19f54e679f04ec32f623d51cf43935');
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
  const p=path.join(d,e.name);return e.isDirectory()?walk(p):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,p),hash(fs.readFileSync(p))]];
});assert.equal(stamp.distSha256,hash(JSON.stringify(walk(dist))));
const report={status:'UNSCORED',scope:'one paused educational stock pass, no replay of continuous path and not strict',stamp,testSource:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),photos:{},checks:{},errors:[],outside:[]};
fs.mkdirSync(out,{recursive:true});
const {server,origin}=await startDistServer();let b,c;
try{
  b=await launchBrowser();report.browser=b.version();
  c=await b.newContext({viewport:{width:1024,height:576},deviceScaleFactor:2,locale:'zh-CN',serviceWorkers:'block'});
  const p=await c.newPage();
  p.on('pageerror',e=>report.errors.push(e.message));p.on('request',q=>{if(/^https?:/.test(q.url())&&!q.url().startsWith(origin+'/'))report.outside.push(q.url())});
  await p.goto(origin+'/PhysForge/?model=stse-gravity-assist-rendezvous');
  const t=id=>p.getByTestId(id);
  const initialOption=p.locator('[data-testid="preset-select"] option[value="slingshot-trailing-speedup"]');
  await p.waitForFunction(()=>Boolean(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.orbitCompareRendered));
  if(!await t('preset-select').isVisible()){
    await t('btn-tools-menu').click();await t('btn-tools-parameter-panel').click();
  }
  await initialOption.waitFor({state:'attached'});
  const transport=async id=>{
    const control=t('topbar').getByTestId('btn-'+id);
    if(await control.isVisible())await control.click();
    else {await t('btn-tools-menu').click();await t('menu-btn-'+id).click();
      if(await t('tools-menu').isVisible())await t('btn-tools-menu').click();}
  };
  const get=()=>t('simulation-canvas').evaluate(e=>({state:JSON.parse(e.dataset.orbitCompareRendered),view:JSON.parse(e.dataset.orbitCompareViewport)}));
  await selectPreset(p,'slingshot-trailing-speedup',true);
  const settle=()=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame)});
  const audit=async name=>{await settle();const q=name+'.png';report.photos[q]=hash(await p.screenshot({path:out+'/'+q}));};
  const canvasRaw=()=>t('simulation-canvas').evaluate(e=>e.toDataURL('image/png'));
  await p.evaluate(()=>{window.pfS04Pixels=new Map()});
  const pixels=(name,baseline)=>t('simulation-canvas').evaluate((canvas,{name,baseline})=>{
    const {width,height}=canvas,rgba=canvas.getContext('2d').getImageData(0,0,width,height).data;
    const previous=window.pfS04Pixels.get(baseline);
    let changed=0;
    if(previous){
      if(previous.width!==width||previous.height!==height)throw Error('canvas resized across layer steps');
      for(let i=0;i<rgba.length;i+=4)if(rgba[i]!==previous.rgba[i]||rgba[i+1]!==previous.rgba[i+1]||rgba[i+2]!==previous.rgba[i+2]||rgba[i+3]!==previous.rgba[i+3])changed++;
    }
    window.pfS04Pixels.set(name,{width,height,rgba});return {width,height,changed};
  },{name,baseline});
  await settle();
  const i=await get();assert.equal(i.state.t,0);assert.equal(i.state.mode,'gravity-assist');assert.equal(i.state.flybySide,'trailing');
  await audit('compact-initial');
  await transport('step');await settle();
  const step=await get();assert.ok(Math.abs(step.state.outerTime-i.state.outerTime-1/60)<1e-8);
  assert.ok(step.state.t>i.state.t&&step.state.posX!==i.state.posX);
  await p.waitForTimeout(300);assert.deepEqual((await get()).state,step.state);
  report.checks.step={start:i.state.outerTime,after:step.state.outerTime,simulationTime:step.state.t};
  await transport('reset');await settle();assert.equal((await get()).state.t,0);
  const slider=t('param-slider-impactParam');
  const orig=Number(await slider.inputValue());
  await slider.focus(); await p.keyboard.press('ArrowRight');await settle();
  const changed=Number(await slider.inputValue());let q=await get();
  assert.ok(changed>orig);assert.equal(q.state.t,0);
  assert.notEqual(q.state.posY,i.state.posY);
  report.checks.parameter={old:orig,next:changed,initialY:i.state.posY,newY:q.state.posY};
  await selectPreset(p,'slingshot-trailing-speedup',true);await settle();
  const layer=p.getByRole('checkbox',{name:'参考系轨迹与矢量展示',exact:true});
  if(!await layer.isVisible())await p.getByText('更多参数与图层',{exact:false}).first().click();
  await layer.waitFor({state:'visible'});await settle();
  const onState=await get(),on=await canvasRaw(),onPixels=await pixels('on',null);
  assert.equal(await layer.isChecked(),true);
  await layer.click();await settle();assert.equal(await layer.isChecked(),false);
  const offState=await get(),off=await canvasRaw(),offPixels=await pixels('off','on');
  await layer.click();await settle();assert.equal(await layer.isChecked(),true);
  const back=await get(),onAgain=await canvasRaw(),restoredPixels=await pixels('return','on');
  for (const j of [offState,back]) {assert.deepEqual(j.state,onState.state);assert.deepEqual(j.view,onState.view);}
  assert.notEqual(off,on);assert.ok(offPixels.changed>0);
  assert.equal(restoredPixels.changed,0,'all decoded Canvas pixels must restore');
  report.checks.layer={onSha:hash(on),offSha:hash(off),returnSha:hash(onAgain),stateAndCameraHeld:true,onPixels,offPixels,restoredPixels};
  await audit('compact-layer-restored');
  await t('btn-fullscreen-speech').click();await settle();
  await t('btn-toggle-story').click();await settle();
  const hud=t('story-hud');await hud.waitFor({state:'visible'});
  const hudText=await hud.innerText();assert.match(hudText,/1\s*\/\s*3/);
  assert.equal((await get()).state.t,0);
  await audit('compact-generated-first-story-beat');
  await t('btn-toggle-story').click();await settle();
  await t('btn-exit-fullscreen-speech').click();await settle();
  assert.equal((await get()).state.t,0);
  report.checks.story={hudText,exitTime:0};assert.deepEqual(report.errors,[]);assert.deepEqual(report.outside,[]);
  report.status='SCOPED_S04_PAUSED_F_CONTROLS_ONLY';
}catch(e){
  report.failure={name:e.name,message:e.message,stack:e.stack};
  const page=c?.pages()[0];
  if(page){try{
    report.uiAtFailure=await page.evaluate(()=>({url:location.href,mode:document.documentElement.getAttribute('data-app-mode'),options:[...document.querySelectorAll('[data-testid=preset-select] option')].map(o=>o.value),rendered:document.querySelector('[data-testid=simulation-canvas]')?.dataset.orbitCompareRendered}));
    const file='failed-native.png';report.photos[file]=hash(await page.screenshot({path:out+'/'+file,timeout:3000}));
  }catch(d){report.diagnosticError=d.message;}}
  throw e;
}finally{
  fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
  await c?.close();await b?.close();await new Promise(resolve=>server.close(resolve));
}
