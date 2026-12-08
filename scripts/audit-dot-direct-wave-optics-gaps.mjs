// Scoped R23 extension: verify only the still-unchecked B3 n2 scalar and a W01 causal-wave
// frequency + probe-position pair. Uses actual Playwright mouse input in web and file:// hosts;
// no plugin onDrag invocation, workflow, product edit, or repeated geometry rows.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const offline=process.argv[2]==='offline';
const out=path.resolve('artifacts/dot-direct-wave-optics-gaps-'+(offline?'offline':'web'));
fs.mkdirSync(out,{recursive:true});
const report={
  scope:'B3 TIR n2 and W01 causal-wave frequency/probe-position only',
  source:process.env.GITHUB_SHA??null,
  offline,
  host:offline?'file:// with network disabled':'local served web dist',
  rows:[],
  screenshots:[],
  errors:[]
};
const canvasId=offline?'sf-canvas':'simulation-canvas';
const paramId=k=>(offline?'sf-param-':'param-slider-')+k;
const close=(a,b,tol=1e-5)=>Number.isFinite(a)&&Math.abs(a-b)<=tol;
let browser,site;

async function readFrame(page,key){
  return page.getByTestId(canvasId).evaluate((e,k)=>JSON.parse(e.dataset[k]||'null'),key);
}
async function waitForModel(page,id){
  if(!offline)await page.waitForFunction(id=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===id,id);
}
async function setPreset(page,id){
  if(offline)await page.locator('[data-preset-id="'+id+'"]').click();
  else await page.getByTestId('preset-select').selectOption(id);
}
async function assertViewportReady(page,frame,mode){
  await page.waitForFunction(({canvasId,frame,mode})=>{
    const e=document.querySelector('[data-testid="'+canvasId+'"]'),d=JSON.parse(e?.dataset[frame]||'null');
    return d?.mode===mode&&d.t===0;
  },{canvasId,frame,mode});
}
async function actualPointerClick(page,locator,label){
  const b=await locator.boundingBox();
  assert.ok(b&&b.width>=22&&b.height>=28,'visible native-pointer target: '+label);
  const id=await locator.getAttribute('data-testid');
  assert.ok(id,'native-pointer target has a stable test id: '+label);
  const hit=await page.evaluate(({x,y,id})=>{
    const e=document.elementFromPoint(x,y);
    return Boolean(e?.closest('[data-testid="'+id+'"]'));
  },{x:b.x+b.width/2,y:b.y+b.height/2,id});
  assert.ok(hit,'target is not occluded at pointer location: '+label);
  await page.mouse.click(b.x+b.width/2,b.y+b.height/2);
}
async function editorApply(page,key,invalid,value){
  const input=page.getByTestId('direct-scalar-value-'+key);
  await input.waitFor({state:'visible'});
  await input.fill(String(invalid));
  await input.press('Enter');
  assert.equal(await input.evaluate(e=>e.validity.valid),false,'reject out-of-range '+key);
  await input.fill(String(value));
  assert.equal(await input.evaluate(e=>e.validity.valid),true,'accept on-lattice '+key);
  await input.locator('xpath=..').getByRole('button',{name:'应用'}).click();
  await page.waitForFunction(({id,value})=>{
    const e=document.querySelector('[data-testid="'+id+'"]');
    return e&&Math.abs(Number(e.value)-value)<1e-6;
  },{id:paramId(key),value});
}
async function capture(page,name){
  const bytes=await page.screenshot({path:path.join(out,name+'.png')});
  report.screenshots.push({file:name+'.png',sha256:createHash('sha256').update(bytes).digest('hex')});
}
async function open(model,file,preset,size){
  const context=await browser.newContext({viewport:size,deviceScaleFactor:1,locale:'zh-CN',hasTouch:false,offline,serviceWorkers:'block'});
  const page=await context.newPage();
  page.setDefaultTimeout(12000);
  page.on('pageerror',e=>report.errors.push('pageerror: '+e.message));
  page.on('request',r=>{if(/^https?:/.test(r.url())&&(!site||!r.url().startsWith(site.origin+'/')))report.errors.push('network: '+r.url());});
  await page.goto(offline?pathToFileURL(path.resolve('artifacts/direct-offline-html/'+file)).href:site.origin+'/PhysForge/?model='+model,{waitUntil:'domcontentloaded'});
  await waitForModel(page,model);
  await setPreset(page,preset);
  return {context,page};
}
async function auditB3N2(size){
  const {context,page}=await open('builder-optics-ray','optics.html','tir-water-air',size);
  const label='b3-n2-'+size.width+'x'+size.height;
  try{
    await assertViewportReady(page,'b3Rendered','tir-interface');
    const trigger=page.getByTestId('direct-scalar-interface');
    await actualPointerClick(page,trigger,label+' interface-local scalar group');
    await editorApply(page,'n2',2.25,1.1);
    const n1=1.5,n2=1.1,theta1=35*Math.PI/180;
    const critical=Math.asin(n2/n1)*180/Math.PI;
    const snellRatio=n1*Math.sin(theta1)/n2;
    assert.ok(snellRatio<1,'selected ray is below the critical angle');
    const refracted=Math.asin(snellRatio)*180/Math.PI;
    await page.waitForFunction(({canvasId,critical,refracted})=>{
      const d=JSON.parse(document.querySelector('[data-testid="'+canvasId+'"]')?.dataset.b3Rendered||'null');
      return d?.mode==='tir-interface'&&d.t===0&&Math.abs(d.criticalAngleDeg-critical)<1e-5&&Math.abs(d.refractedAngleDeg-refracted)<1e-5;
    },{canvasId,critical,refracted});
    const frame=await readFrame(page,'b3Rendered');
    assert.ok(close(frame.incidentAngleDeg,35),'preset incidence is retained');
    assert.ok(close(frame.criticalAngleDeg,critical),'independent critical-angle oracle');
    assert.ok(close(frame.refractedAngleDeg,refracted),'independent Snell-law oracle');
    assert.ok(frame.refractedAngleDeg>frame.incidentAngleDeg,'transmitted ray remains physical below critical angle');
    await capture(page,label);
    report.rows.push({model:'builder-optics-ray',preset:'tir-water-air',mode:'tir-interface',input:'n2',inputValue:n2,invalidRejected:true,
      inputMethod:'actual mouse click on interface-local direct-scalar group; keyboard number entry',
      viewport:size,oracle:{criticalAngleDeg:critical,refractedAngleDeg:refracted},rendered:{t:frame.t,incidentAngleDeg:frame.incidentAngleDeg,
      criticalAngleDeg:frame.criticalAngleDeg,refractedAngleDeg:frame.refractedAngleDeg},status:'PASS'});
  }finally{await context.close();}
}
async function readWave(page){
  return page.getByTestId(canvasId).evaluate(e=>({
    view:JSON.parse(e.dataset.waveView||'null'),
    frame:JSON.parse(e.dataset.waveRendered||'null'),
    rect:{x:e.getBoundingClientRect().x,y:e.getBoundingClientRect().y,w:e.getBoundingClientRect().width,h:e.getBoundingClientRect().height}
  }));
}
function worldToClient(s,x,y){
  return {x:s.rect.x+s.view.width*.45+s.view.offsetX+x*Math.min(s.view.width,s.view.height)*.24*s.view.scale,
    y:s.rect.y+s.view.height*.5+s.view.offsetY-y*Math.min(s.view.width,s.view.height)*.24*s.view.scale};
}
async function dragProbe(page,fromX,toX,label){
  const before=await readWave(page),a=worldToClient(before,fromX,0),b=worldToClient(before,toX,0);
  assert.ok(before.view&&before.frame?.mode==='transverse'&&before.frame.t===0,'actual initial painted wave and viewport');
  const target=await page.evaluate(({x,y,id})=>document.elementFromPoint(x,y)?.closest('[data-testid="'+id+'"]')!==null,{...a,id:canvasId});
  assert.ok(target,'probe is exposed to actual pointer, not covered by a panel');
  await page.mouse.move(a.x,a.y);
  await page.waitForFunction(id=>getComputedStyle(document.querySelector('[data-testid="'+id+'"]')).cursor==='pointer',canvasId);
  await page.mouse.down();
  try{
    await page.mouse.move(b.x,b.y,{steps:12});
    await page.waitForFunction(({id,value})=>{
      const e=document.querySelector('[data-testid="'+id+'"]');
      return e&&Math.abs(Number(e.value)-value)<1e-6;
    },{id:paramId('probeX'),value:toX});
    const held=await readWave(page);
    assert.ok(close(held.view.scale,before.view.scale)&&close(held.view.offsetX,before.view.offsetX)&&close(held.view.offsetY,before.view.offsetY),
      'camera remains fixed during the probe drag');
  }finally{await page.mouse.up();}
}
async function auditW01FrequencyAndPosition(size){
  const {context,page}=await open('wave-vibration-coupling','wave.html','causal-wavefront-startup',size);
  const label='w01-causal-frequency-probe-'+size.width+'x'+size.height;
  try{
    await page.waitForFunction(id=>JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.waveRendered||'null')?.mode==='transverse',canvasId);
    const trigger=page.getByTestId('direct-scalar-wave-frequency');
    await actualPointerClick(page,trigger,label+' wave-source scalar group');
    await editorApply(page,'frequency',0.1,1.5);
    const amplitude=.65,wavelength=2,frequency=1.5,initialProbeX=2.6;
    const speed=frequency*wavelength,initialArrival=initialProbeX/speed;
    let frame=await readFrame(page,'waveRendered');
    await page.waitForFunction(({canvasId,speed,arrival})=>{
      const d=JSON.parse(document.querySelector('[data-testid="'+canvasId+'"]')?.dataset.waveRendered||'null');
      return d?.t===0&&d.mode==='transverse'&&Math.abs(d.waveSpeed-speed)<1e-6&&Math.abs(d.arrivalTime-arrival)<1e-5&&Math.abs(d.probeY)<1e-6;
    },{canvasId,speed,arrival:initialArrival});
    frame=await readFrame(page,'waveRendered');
    assert.ok(close(frame.waveSpeed,speed),'independent v=fλ oracle at the original probe position');
    assert.ok(close(frame.arrivalTime,initialArrival),'independent x/v arrival-time oracle');
    assert.ok(close(frame.probeY,0),'causal front has not reached the positive-x probe at t=0');
    await capture(page,label+'-after-frequency');

    const editor=page.getByTestId('direct-scalar-value-frequency');
    if(await editor.isVisible())await actualPointerClick(page,trigger,label+' close source scalar group');
    await dragProbe(page,initialProbeX,1.8,label);
    const probeX=1.8,arrival=probeX/speed;
    await page.waitForFunction(({canvasId,speed,arrival})=>{
      const d=JSON.parse(document.querySelector('[data-testid="'+canvasId+'"]')?.dataset.waveRendered||'null');
      return d?.t===0&&Math.abs(d.waveSpeed-speed)<1e-6&&Math.abs(d.arrivalTime-arrival)<1e-5;
    },{canvasId,speed,arrival});
    frame=await readFrame(page,'waveRendered');
    assert.ok(close(frame.arrivalTime,arrival),'probe position independently changes arrival time x/v');
    assert.ok(close(frame.probeY,0),'probe remains undisturbed at t=0');
    await capture(page,label+'-after-probe-drag');

    const play=page.getByTestId(offline?'sf-play-pause':'btn-play-pause').first();
    await play.click();
    await page.waitForFunction(id=>{
      const d=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.waveRendered||'null');
      return d?.t>=.69;
    },canvasId,{polling:'raf',timeout:10000});
    await play.click();
    frame=await readFrame(page,'waveRendered');
    assert.ok(frame.t>.69&&frame.t<.85,'sample lies after front arrival and before the positive displacement lobe ends');
    const phase=2*Math.PI*frequency*(frame.t-arrival);
    const expectedY=amplitude*Math.sin(phase);
    assert.ok(close(frame.probeY,expectedY,.025),'actual probe displacement matches independent causal sinusoid oracle');
    assert.ok(frame.probeY>.2,'probe is now displaced after the causal front arrives');
    await capture(page,label+'-causal-response');
    report.rows.push({model:'wave-vibration-coupling',preset:'causal-wavefront-startup',mode:'transverse',
      inputs:{frequency,probeX},inputMethod:'actual mouse click/local scalar editor plus actual mouse drag of painted probe',
      viewport:size,oracle:{speed,wavelength,initialArrival,probeArrival:arrival,expectedProbeY:expectedY},
      rendered:{t:frame.t,waveSpeed:frame.waveSpeed,arrivalTime:frame.arrivalTime,probeY:frame.probeY},status:'PASS'});
  }finally{await context.close();}
}

try{
  browser=await launchBrowser();
  if(!offline)site=await startDistServer();
  const viewports=[{width:1024,height:768},{width:1440,height:900}];
  for(const size of viewports){
    await auditB3N2(size);
    await auditW01FrequencyAndPosition(size);
  }
  assert.deepEqual(report.errors,[]);
  report.status='PASS';
}catch(error){
  report.status='FAIL';
  report.error=String(error?.stack??error);
  throw error;
}finally{
  if(browser)await browser.close();
  if(site)await new Promise(resolve=>site.server.close(resolve));
  fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
}
