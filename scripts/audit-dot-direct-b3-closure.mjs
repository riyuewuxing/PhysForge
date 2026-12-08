// Scoped B3 compact/DPR closure: actual model-local prism reference-index editing,
// a painted prism-apex drag, and double-slit λ/d/L edits with an independent oracle.
// Reuses R2/R29 evidence for already-validated TIR, broad geometry, and old host cases.
// This is not full B3 qualification and does not exercise physical touch hardware.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const MODEL='builder-optics-ray';
const VIEWPORT={width:1024,height:768};
const DPR=2;
const OUT=path.resolve('artifacts/dot-direct-b3-closure');
const OFFLINE_HTML=path.resolve('artifacts/direct-offline-html/optics.html');
const report={
  scope:'B3 compact 1024x768 CSS viewport / DPR 2: prism apex G + 589nm-reference n1 S; double-slit wavelength, slit-spacing, and screen-distance S; web/file parity',
  source:process.env.GITHUB_SHA??null,
  viewport:{...VIEWPORT,deviceScaleFactor:DPR},
  reusedEvidence:['R2/R29 prior TIR/material, B3 geometry, and broad web/file cases; not repeated'],
  holds:[
    'No physical touchscreen or hardware DPR test; browser-native mouse pointer only.',
    'Only prism dispersion and double-slit modes are newly exercised; this is not full B3 A–G or model qualification.',
    'No prism spectral-band pixel metrology, all six B3 presets, export, animation, or hidden-layer matrix is claimed.',
    'Consumes an already-built public web dist and offline HTML fixture; this script does not build or invoke Actions.'
  ],
  hosts:{},
  screenshots:[],
  errors:[]
};
const canvasId=host=>host==='offline'?'sf-canvas':'simulation-canvas';
const paramId=(host,key)=>(host==='offline'?'sf-param-':'param-slider-')+key;
const close=(a,b,tol=1e-5)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=tol;
let browser,site;

function radians(deg){return deg*Math.PI/180;}
function nAtWavelength(nYellow, wavelengthNm){
  const lambdaUm=wavelengthNm/1000;
  return nYellow+.016*(nYellow-1)*(1/(lambdaUm*lambdaUm)-1/(.589*.589));
}
function prismDeviationOracle(incidentDeg,apexDeg,nYellow){
  // The material control is the 589 nm yellow-band reference; at that wavelength
  // the documented Cauchy model reduces to n(589 nm)=nYellow.
  const n=nAtWavelength(nYellow,589);
  const i=radians(incidentDeg),A=radians(apexDeg);
  const r1=Math.asin(Math.sin(i)/n);
  const r2=A-r1;
  const exitSine=n*Math.sin(r2);
  assert.ok(Math.abs(exitSine)<=1,'chosen yellow-band ray exits rather than undergoing total internal reflection');
  return (i+Math.asin(exitSine)-A)*180/Math.PI;
}
function slitSpacingOracle(wavelengthNm,separationMm,distanceM){
  // Paraxial Young double-slit result Δx=Lλ/d, expressed in millimetres.
  return distanceM*wavelengthNm*1e-3/separationMm;
}
function prismRightVertex(apexDeg){
  return {x:1.6*Math.tan(radians(apexDeg)/2),y:-.64};
}
function worldToClient(snapshot,point){
  const {rect,view}=snapshot;
  const ppm=.24*Math.min(view.width,view.height)*view.scale;
  return {
    x:rect.x+.45*view.width+view.offsetX+point.x*ppm,
    y:rect.y+.5*view.height+view.offsetY-point.y*ppm
  };
}
async function readFrame(page,host){
  return page.getByTestId(canvasId(host)).evaluate(e=>JSON.parse(e.dataset.b3Rendered||'null'));
}
async function readView(page,host){
  return page.getByTestId(canvasId(host)).evaluate(e=>({
    frame:JSON.parse(e.dataset.b3Rendered||'null'),
    view:JSON.parse(e.dataset.b3View||'null'),
    rect:(()=>{const r=e.getBoundingClientRect();return{x:r.x,y:r.y,width:r.width,height:r.height};})()
  }));
}
async function waitFrame(page,host,mode){
  await page.waitForFunction(({id,mode})=>{
    const f=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.b3Rendered||'null');
    return f?.mode===mode&&f.t===0;
  },{id:canvasId(host),mode});
}
async function setPreset(page,host,preset){
  if(host==='offline')await page.locator('[data-preset-id="'+preset+'"]').click();
  else await page.getByTestId('preset-select').selectOption(preset);
}
async function actualPointerClick(page,locator,label){
  const box=await locator.boundingBox();
  assert.ok(box&&box.width>=22&&box.height>=28,'visible native pointer target: '+label);
  const id=await locator.getAttribute('data-testid');
  assert.ok(id,'stable test id on pointer target: '+label);
  const hit=await page.evaluate(({x,y,id})=>{
    const e=document.elementFromPoint(x,y);
    return Boolean(e?.closest('[data-testid="'+id+'"]'));
  },{x:box.x+box.width/2,y:box.y+box.height/2,id});
  assert.ok(hit,'direct control is not occluded at the pointer point: '+label);
  await page.mouse.click(box.x+box.width/2,box.y+box.height/2);
}
async function panelValue(page,host,key){
  const id=paramId(host,key);
  return page.getByTestId(id).evaluate(e=>Number(e.value));
}
async function waitPanelValue(page,host,key,value){
  await page.waitForFunction(({id,value})=>{
    const e=document.querySelector('[data-testid="'+id+'"]');
    return e&&Math.abs(Number(e.value)-value)<1e-6;
  },{id:paramId(host,key),value});
}
async function editLocalScalar(page,host,group,key,value,label){
  const trigger=page.getByTestId('direct-scalar-'+group);
  await actualPointerClick(page,trigger,label+' object-local group');
  const input=page.getByTestId('direct-scalar-value-'+key);
  await input.waitFor({state:'visible'});
  await input.fill(String(value));
  assert.equal(await input.evaluate(e=>e.validity.valid),true,'on-lattice scalar accepted: '+key);
  await input.locator('xpath=..').getByRole('button',{name:'应用'}).click();
  await waitPanelValue(page,host,key,value);
}
async function capture(page,host,name){
  const filename=host+'-'+name+'-1024x768-dpr2.png';
  const bytes=await page.screenshot({path:path.join(OUT,filename)});
  report.screenshots.push({host,file:filename,sha256:createHash('sha256').update(bytes).digest('hex')});
}
async function openHost(host){
  const offline=host==='offline';
  const context=await browser.newContext({
    viewport:VIEWPORT,deviceScaleFactor:DPR,locale:'zh-CN',hasTouch:false,
    offline,serviceWorkers:'block'
  });
  const page=await context.newPage();
  page.setDefaultTimeout(12000);
  page.on('pageerror',e=>report.errors.push(host+' pageerror: '+e.message));
  page.on('request',r=>{
    if(/^https?:/.test(r.url())&&(!site||!r.url().startsWith(site.origin+'/')))
      report.errors.push(host+' external network: '+r.url());
  });
  const url=offline?pathToFileURL(OFFLINE_HTML).href:site.origin+'/PhysForge/?model='+MODEL;
  await page.goto(url,{waitUntil:'domcontentloaded'});
  if(!offline)await page.waitForFunction(id=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===id,MODEL);
  const actual=await page.evaluate(()=>({width:innerWidth,height:innerHeight,dpr:devicePixelRatio,onLine:navigator.onLine}));
  assert.equal(actual.width,VIEWPORT.width,'compact CSS width');
  assert.equal(actual.height,VIEWPORT.height,'compact CSS height');
  assert.equal(actual.dpr,DPR,'emulated device pixel ratio');
  if(offline)assert.equal(actual.onLine,false,'offline fixture must be network-disabled');
  return {context,page,actual};
}
async function auditPrism(page,host,actual){
  await setPreset(page,host,'prism-dispersion');
  await waitFrame(page,host,'prism-dispersion');
  const initial=await readFrame(page,host);
  const initialApex=60,incident=45,initialN=1.52;
  const initialExpected=prismDeviationOracle(incident,initialApex,initialN);
  assert.ok(close(initial.prismDeviationDeg,initialExpected,1e-5),'preset yellow-band deviation matches independent 589 nm prism oracle');
  assert.ok(close(await panelValue(page,host,'n1'),initialN),'preset material reference index readback');
  assert.ok(close(await panelValue(page,host,'prismApexDeg'),initialApex),'preset prism apex readback');
  assert.ok(close(await panelValue(page,host,'incidentAngleDeg'),incident),'preset incidence readback');

  // Real pointer drag of the painted lower-right prism vertex (G), not onDrag invocation.
  const before=await readView(page,host);
  assert.ok(before.frame?.mode==='prism-dispersion'&&before.frame.t===0&&before.view,'painted prism and camera telemetry');
  const from=worldToClient(before,prismRightVertex(initialApex));
  const to=worldToClient(before,prismRightVertex(50));
  const points=[from,to];
  for(const point of points){
    assert.ok(point.x>before.rect.x&&point.x<before.rect.x+before.rect.width&&point.y>before.rect.y&&point.y<before.rect.y+before.rect.height,
      'prism vertex remains inside painted canvas');
  }
  const canvas=page.getByTestId(canvasId(host));
  const startsOnCanvas=await page.evaluate(({x,y,id})=>document.elementFromPoint(x,y)?.closest('[data-testid="'+id+'"]')!==null,
    {...from,id:canvasId(host)});
  assert.ok(startsOnCanvas,'actual prism vertex is not covered by a local editor or panel');
  await page.mouse.move(from.x,from.y);
  await page.waitForFunction(id=>getComputedStyle(document.querySelector('[data-testid="'+id+'"]')).cursor==='pointer',canvasId(host));
  await page.mouse.down();
  try{
    await page.mouse.move(to.x,to.y,{steps:10});
    await waitPanelValue(page,host,'prismApexDeg',50);
    const held=await readView(page,host);
    assert.ok(close(held.view.scale,before.view.scale)&&close(held.view.offsetX,before.view.offsetX)&&close(held.view.offsetY,before.view.offsetY),
      'camera remains frozen during actual vertex drag');
  }finally{await page.mouse.up();}
  let frame=await readFrame(page,host);
  const apexExpected=prismDeviationOracle(incident,50,initialN);
  assert.ok(frame.t===0&&frame.mode==='prism-dispersion','vertex drag remains an initial-state edit');
  assert.ok(close(await panelValue(page,host,'prismApexDeg'),50),'painted apex drag updates the exact inspector parameter');
  assert.ok(close(frame.prismDeviationDeg,apexExpected,1e-5),'apex drag updates the independent yellow-ray deviation oracle');
  const afterGeometry={incidentDeg:await panelValue(page,host,'incidentAngleDeg'),apexDeg:50,nYellow:initialN,deviationDeg:frame.prismDeviationDeg};
  assert.ok(close(afterGeometry.incidentDeg,incident),'apex drag does not alter incidence');

  // Model-local scalar n1 is n(589 nm); verify it through the actual yellow-band output.
  await editLocalScalar(page,host,'prism','n1',1.6,'prism 589 nm reference-index');
  frame=await readFrame(page,host);
  const expected=prismDeviationOracle(incident,50,1.6);
  assert.ok(frame.t===0&&frame.mode==='prism-dispersion','reference-index edit is initial-state only');
  assert.ok(close(frame.prismDeviationDeg,expected,1e-5),'n1 direct edit matches the independent 589 nm yellow-ray Snell oracle');
  assert.ok(Math.abs(frame.prismDeviationDeg-afterGeometry.deviationDeg)>.1,'reference-index edit changes the physical yellow-ray output');
  const afterScalar={incidentDeg:await panelValue(page,host,'incidentAngleDeg'),apexDeg:await panelValue(page,host,'prismApexDeg'),
    nYellow:await panelValue(page,host,'n1'),referenceWavelengthNm:589,deviationDeg:frame.prismDeviationDeg,expectedDeviationDeg:expected};
  assert.ok(close(afterScalar.nYellow,1.6)&&close(afterScalar.apexDeg,50)&&close(afterScalar.incidentDeg,45),'side-panel and object-local values stay synchronized');
  await capture(page,host,'prism-reference-589nm');
  return {initial:{nYellow:initialN,apexDeg:initialApex,incidentDeg:incident,deviationDeg:initial.prismDeviationDeg,expectedDeviationDeg:initialExpected},
    afterGeometry,afterScalar,viewport:actual,inputMethod:'native mouse on painted prism vertex + native mouse on local scalar button, numeric form entry and Apply'};
}
async function auditDoubleSlit(page,host,actual){
  await setPreset(page,host,'double-slit-interference');
  await waitFrame(page,host,'double-slit');
  let values={
    wavelengthNm:await panelValue(page,host,'wavelengthNm'),
    slitSeparationMm:await panelValue(page,host,'slitSeparationMm'),
    screenDistanceM:await panelValue(page,host,'screenDistanceM')
  };
  assert.deepEqual(values,{wavelengthNm:600,slitSeparationMm:0.5,screenDistanceM:1.5},'preset apparatus inputs');
  let frame=await readFrame(page,host);
  assert.ok(close(frame.fringeSpacingMm,slitSpacingOracle(values.wavelengthNm,values.slitSeparationMm,values.screenDistanceM)),
    'preset double-slit baseline matches independent Δx=Lλ/d oracle');
  const steps=[];
  for(const [key,value] of [['wavelengthNm',650],['slitSeparationMm',0.6],['screenDistanceM',2.0]]){
    await editLocalScalar(page,host,'slits',key,value,'double-slit '+key);
    values[key]=value;
    frame=await readFrame(page,host);
    const expected=slitSpacingOracle(values.wavelengthNm,values.slitSeparationMm,values.screenDistanceM);
    assert.ok(frame.mode==='double-slit'&&frame.t===0,'double-slit edit remains in the paused initial condition');
    assert.ok(close(frame.fringeSpacingMm,expected,1e-6),'live fringe spacing matches independent Δx=Lλ/d after '+key);
    assert.ok(close(await panelValue(page,host,key),value),'direct editor and side panel remain synchronized after '+key);
    steps.push({key,value,inputs:{...values},fringeSpacingMm:frame.fringeSpacingMm,expectedMm:expected});
  }
  assert.ok(close(frame.fringeSpacingMm,2.0*650*1e-3/0.6,1e-6),'final λ,d,L result');
  await capture(page,host,'double-slit-lambda-d-l');
  return {presetInputs:{wavelengthNm:600,slitSeparationMm:0.5,screenDistanceM:1.5},steps,final:{...values,fringeSpacingMm:frame.fringeSpacingMm},viewport:actual,
    inputMethod:'native mouse on object-local scalar button, numeric form entry and Apply'};
}
function compareHosts(web,offline){
  const wp=web.prism.afterScalar,op=offline.prism.afterScalar;
  for(const key of ['incidentDeg','apexDeg','nYellow','deviationDeg','expectedDeviationDeg'])
    assert.ok(close(wp[key],op[key],1e-6),'web/file prism parity: '+key);
  assert.equal(wp.referenceWavelengthNm,op.referenceWavelengthNm);
  assert.equal(web.doubleSlit.steps.length,offline.doubleSlit.steps.length);
  for(let i=0;i<web.doubleSlit.steps.length;i++){
    const w=web.doubleSlit.steps[i],o=offline.doubleSlit.steps[i];
    assert.equal(w.key,o.key);
    for(const key of ['wavelengthNm','slitSeparationMm','screenDistanceM','fringeSpacingMm','expectedMm'])
      assert.ok(close(w[key]??w.inputs[key],o[key]??o.inputs[key],1e-6),'web/file double-slit parity: '+w.key+'/'+key);
  }
}
try{
  fs.mkdirSync(OUT,{recursive:true});
  assert.ok(fs.existsSync(OFFLINE_HTML),'prebuilt public offline optics.html fixture is required; build only through approved public runner');
  browser=await launchBrowser();
  site=await startDistServer();
  for(const host of ['web','offline']){
    const {context,page,actual}=await openHost(host);
    try{
      report.hosts[host]={viewport:actual,prism:await auditPrism(page,host,actual),doubleSlit:await auditDoubleSlit(page,host,actual)};
    }finally{await context.close();}
  }
  compareHosts(report.hosts.web,report.hosts.offline);
  assert.deepEqual(report.errors,[]);
  report.status='SCOPED_PASS';
}catch(error){
  report.status='FAIL';
  report.error=String(error?.stack??error);
  throw error;
}finally{
  if(browser)await browser.close();
  if(site)await new Promise(resolve=>site.server.close(resolve));
  fs.mkdirSync(OUT,{recursive:true});
  fs.writeFileSync(path.join(OUT,'report.json'),JSON.stringify(report,null,2)+'\n');
}
