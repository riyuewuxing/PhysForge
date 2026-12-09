import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const root = process.cwd();
const dist = path.join(root, 'apps/web/dist');
const out = path.join(root, 'artifacts/dot-direct-e06-signed-classroom');
const exportsDir = path.join(out, 'singlefile');
const viewport = { width: 1440, height: 900 };
const cases = [
 {preset:'vortex-zero-ramp',charge:1,beta:0,field:2,key:'bField0',edit:1.8},
 {preset:'vortex-negative-charge',charge:-1.6,beta:1.5,field:1,key:'bDotRate',edit:1.4}
];
let preset;
const report = {
  source: process.env.GITHUB_SHA || execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
  createdAt: new Date().toISOString(),
  scope: 'E06 two ideal teaching point-particle signs, at bounded natural UI times; no beam, targeting, apparatus, trajectory design, or hardware',
  cases,
  hosts: [],
  parity: {},
  images: [],
  errors: [],
  externalRequests: [],
  failedResponses: [],
  status: 'RUNNING'
};
const hash = bytes => createHash('sha256').update(bytes).digest('hex');

function assertNear(actual, expected, label, tolerance = 1e-8) {
  assert.ok(Number.isFinite(actual) && Math.abs(actual - expected) <= tolerance,
    label + ': expected ' + expected + ', got ' + actual + ' (tol ' + tolerance + ')');
}
function fieldOracle(x, y, R, beta) {
  const r2 = x * x + y * y;
  if (r2 === 0 || R <= 0 || beta === 0) return { Ex: 0, Ey: 0, eVortexMag: 0 };
  // Faraday field of an ideal uniform dB/dt inside radius R:
  // E_theta=-beta*r/2 inside and -beta*R^2/(2*r) outside.
  const c = 0.5 * beta * (r2 <= R * R ? 1 : R * R / r2);
  const Ex = c * y, Ey = -c * x;
  return { Ex, Ey, eVortexMag: Math.hypot(Ex, Ey) };
}
function forcePerMassOracle(frame) {
  const eta = frame.particleChargeRatio;
  const electricX = eta * frame.Ex;
  const electricY = eta * frame.Ey;
  const magneticX = eta * frame.vy * frame.bLocal;
  const magneticY = -eta * frame.vx * frame.bLocal;
  return {
    electricX, electricY, magneticX, magneticY,
    totalX: electricX + magneticX,
    totalY: electricY + magneticY
  };
}
function compareField(frame, label) {
  const expected = fieldOracle(frame.px, frame.py, frame.cylinderRadiusR, frame.bDotRate);
  for (const key of ['Ex', 'Ey', 'eVortexMag']) {
    assertNear(frame[key], expected[key], label + '.' + key);
  }
  return expected;
}
function pointFromView(canvasBox, view, world) {
  const ppm = Math.min(view.width, view.height) * 0.24 * view.scale;
  return {
    x: canvasBox.x + (0.45 * view.width + view.offsetX + world.x * ppm) * canvasBox.width / view.width,
    y: canvasBox.y + (0.50 * view.height + view.offsetY - world.y * ppm) * canvasBox.height / view.height
  };
}
async function checkFieldControlAnchor(page, canvasId, R, variant) {
  const canvas = page.getByTestId(canvasId);
  const view = await canvas.evaluate(el => JSON.parse(el.dataset.eddyView || 'null'));
  const box = await canvas.boundingBox();
  const control = page.getByTestId('direct-scalar-vortex-field-inputs');
  await control.waitFor({ state: 'visible' });
  const controlBox = await control.boundingBox();
  assert.ok(view && Number.isFinite(view.scale) && box && controlBox,
    variant + ': actual canvas view and local field control must have measurable geometry');
  const physicalAnchor = { x: 0, y: 0.42 * R };
  const target = pointFromView(box, view, physicalAnchor);
  const center = { x: controlBox.x + controlBox.width / 2, y: controlBox.y + controlBox.height / 2 };
  const distancePx = Math.hypot(center.x - target.x, center.y - target.y);
  assert.ok(distancePx <= 120, variant + ': local field-rate control must remain near its painted field glyph');
  return { physicalAnchor, targetPagePx: target, controlPagePx: controlBox, distancePx };
}
async function capture(page, canvasId, name) {
  const pageBytes = await page.screenshot({ path: path.join(out, name + '.png'), animations: 'disabled' });
  const canvasBytes = await page.getByTestId(canvasId).screenshot({
    path: path.join(out, name + '-canvas.png'), animations: 'disabled'
  });
  report.images.push(
    { file: name + '.png', sha256: hash(pageBytes), bytes: pageBytes.length },
    { file: name + '-canvas.png', sha256: hash(canvasBytes), bytes: canvasBytes.length }
  );
}
async function readFrame(page, canvasId) {
  return page.getByTestId(canvasId).evaluate(el => JSON.parse(el.dataset.eddyRendered || 'null'));
}
async function exportFixture(file) {
  const result = spawnSync(process.execPath, [
    'apps/singlefile-exporter/export.mjs',
    '--model', 'em-eddy-vortex-field',
    '--preset', preset,
    '--out', file
  ], { cwd: root, encoding: 'utf8', timeout: 240000, maxBuffer: 8 * 1024 * 1024 });
  if (result.error || result.status !== 0) {
    throw new Error('SingleFile export failed: ' +
      String(result.stderr || result.stdout || result.error || 'unknown exporter failure').slice(-3000));
  }
  const bytes = fs.readFileSync(file);
  assert.ok(bytes.length<=2500000,'native exact HTML cap');
  return { file:path.relative(out,file), bytes:bytes.length, sha256:hash(bytes) };
}
async function openCase(browser, site, variant, file) {
  const offline = variant === 'file';
  const canvasId = offline ? 'sf-canvas' : 'simulation-canvas';
  const context = await browser.newContext({
    viewport, locale: 'zh-CN', hasTouch: false, offline, serviceWorkers: 'block'
  });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  page.on('pageerror', error => report.errors.push(variant + '/' + preset + ': ' + error.message));
  page.on('console', message => {
    if (message.type() === 'error') report.errors.push(variant + '/' + preset + ': ' + message.text());
  });
  page.on('request', request => {
    if (/^https?:/i.test(request.url()) &&
      (offline || !request.url().startsWith(site.origin + '/'))) {
      report.externalRequests.push(variant + '/' + preset + ': ' + request.url());
    }
  });
  page.on('response', response => {
    if (response.status() >= 400) {
      report.failedResponses.push(variant + '/' + preset + ': ' + response.status() + ' ' + response.url());
    }
  });
  try {
    const url = offline ? pathToFileURL(file).href :
      site.origin + '/PhysForge/?model=em-eddy-vortex-field';
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    if (offline) {
      await page.getByTestId('singlefile-shell').waitFor();
      assert.equal(await page.getByTestId('singlefile-shell').getAttribute('data-model-id'), 'em-eddy-vortex-field');
      const entry = page.locator('[data-preset-id="' + preset + '"]');
      await entry.waitFor({ state: 'visible' });
      await entry.click();
    } else {
      await page.waitForFunction(() =>
        document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === 'em-eddy-vortex-field');
      await page.getByTestId('preset-select').selectOption(preset);
    }
    await page.waitForFunction(({ canvas }) => {
      const node = document.querySelector('[data-testid="' + canvas + '"]');
      const frame = JSON.parse(node?.dataset.eddyRendered || 'null');
      return frame && frame.t === 0 && frame.mode === 'betatron-vortex' &&
        Number.isFinite(frame.particleChargeRatio) && frame.cylinderRadiusR > 0;
    }, { canvas: canvasId });
    return { context, page, canvasId, offline, variant };
  } catch (error) {
    await context.close();
    throw error;
  }
}

async function editPhysicalInput(run,cfg){
 const trigger=run.page.getByTestId('direct-scalar-vortex-field-inputs');
 const id='direct-scalar-value-'+cfg.key;
 await run.page.evaluate(()=>{window.__pfEddySigned=[];for(const type of ['input','keydown','submit'])
   document.addEventListener(type,e=>window.__pfEddySigned.push({type,trusted:e.isTrusted,key:e.key??null,id:e.target?.getAttribute?.('data-testid')}),true)});
 await trigger.click();
 const field=run.page.getByTestId(id);
 assertNear(Number(await field.inputValue()),cfg.key==='bField0'?cfg.field:cfg.beta,'native authored control');
 await field.fill(String(cfg.edit));assert.equal(await field.evaluate(e=>e.checkValidity()),true,'editable value stays on authored native grid');
 await field.press('Enter');await field.waitFor({state:'hidden'});
 const readId=(run.offline?'sf-param-':'param-slider-')+cfg.key;
 if(run.offline){
  const toggle=run.page.getByTestId('sf-toggle-parameters');
  if((await toggle.getAttribute('aria-expanded'))==='false')await toggle.click();
 }
 assertNear(Number(await run.page.getByTestId(readId).inputValue()),cfg.edit,'native side parameter and local scalar synchronize');
 const events=await run.page.evaluate(()=>window.__pfEddySigned);
 assert.ok(events.some(e=>e.trusted&&e.type==='input'&&e.id===id)&&events.some(e=>e.trusted&&e.type==='keydown'&&e.key==='Enter'&&e.id===id),'actual trusted native edit and Enter');
 return events;
}
async function verifyEdited(run,cfg,initial){
 const origin=await readFrame(run.page,run.canvasId);
 assert.equal(origin.t,0);assertNear(origin.particleChargeRatio,cfg.charge,'authored abstract charge preserved');
 const B=cfg.key==='bField0'?cfg.edit:cfg.field, rate=cfg.key==='bDotRate'?cfg.edit:cfg.beta;
 assertNear(origin.bCurrent,B,'real initial B');assertNear(origin.bDotRate,rate,'real B rate');
 for(const k of ['px','py','vx','vy'])assertNear(origin[k],initial[k],'native edit retains authored initial '+k);
 compareField(origin,'exact edited initial field');
 await capture(run.page,run.canvasId,preset+'-'+run.variant+'-trusted-edit');
 const button=run.offline?run.page.getByRole('button',{name:'单步',exact:true}):run.page.getByTestId('btn-step');
 const initialK=0.5*(origin.vx**2+origin.vy**2);
 const samples=[];let previous=origin;
 for(let i=0;i<4;i++){
  await button.click();
  await run.page.waitForFunction(({canvas,prev})=>JSON.parse(document.querySelector('[data-testid="'+canvas+'"]')?.dataset.eddyRendered||'null')?.t>prev,{canvas:run.canvasId,prev:previous.t});
  const frame=await readFrame(run.page,run.canvasId);
  assert.ok(frame.t<=.08&&frame.particleRadius<frame.cylinderRadiusR,'bounded early classroom sample remains inside ideal field');
  const field=compareField(frame,'induced azimuthal classroom field');
  const force=forcePerMassOracle(frame), pE=force.electricX*frame.vx+force.electricY*frame.vy;
  assertNear(frame.vx*force.magneticX+frame.vy*force.magneticY,0,'ideal magnetic component does no work');
  assertNear(frame.bLocal,B+rate*frame.t,'measured field-local value matches authored signed rate');
  assertNear(frame.specificKineticEnergy,0.5*(frame.vx**2+frame.vy**2),'actual rendered kinetic energy');
  assertNear(frame.specificKineticEnergy-initialK,frame.specificElectricWork,'independent actual work-energy consistency',3e-6);
  if(rate===0){
   assertNear(field.eVortexMag,0,'no induced E in true zero-rate stock');
   assertNear(frame.specificElectricWork,0,'no electric work in the constant-field stock');
   assertNear(frame.specificKineticEnergy,initialK,'constant speed in the magnetic-only sample',2e-7);
   assert.ok(Math.abs(frame.vx-origin.vx)>1e-3,'actual velocity direction changes');
  }else{
   assert.ok(field.eVortexMag>0.1&&pE<0,'negative ideal test charge: actual induced electric power is negative');
   assert.ok(frame.specificElectricWork<0&&frame.specificKineticEnergy<initialK,'actual kinetic energy and recorded electric work decrease');
  }
  samples.push({frame,field,pE});previous=frame;
 }
 const trigger=run.page.getByTestId('direct-scalar-vortex-field-inputs');
 await trigger.waitFor({state:'hidden'});
 await capture(run.page,run.canvasId,preset+'-'+run.variant+'-four-real-steps');
 return {origin,samples,initialEditorHiddenAfterStep:!(await trigger.isVisible())};
}
let site,browser;
try{
 assert.match(report.source,/^[a-f0-9]{40}$/);
 fs.mkdirSync(exportsDir,{recursive:true});report.exports=[];
 site=await startDistServer();browser=await launchBrowser();
 for(const cfg of cases){
  preset=cfg.preset;const file=path.join(exportsDir,preset+'.html');report.exports.push(await exportFixture(file));
  const stockRows=[];
  for(const variant of ['web','file']){
   const row={preset,variant,status:'HOLD'};report.hosts.push(row);stockRows.push(row);
   let run;
   try{
    run=await openCase(browser,site,variant,file);
    const initial=await readFrame(run.page,run.canvasId);
    assertNear(initial.particleChargeRatio,cfg.charge,'authored ideal charge');
    assertNear(initial.bDotRate,cfg.beta,'authored ideal rate');
    assertNear(initial.bCurrent,cfg.field,'authored ideal B');
    row.original=initial;row.anchor=await checkFieldControlAnchor(run.page,run.canvasId,initial.cylinderRadiusR,variant);
    row.nativeEvents=await editPhysicalInput(run,cfg);row.edited=await verifyEdited(run,cfg,initial);
    row.status='PASS_SCOPED';
   }catch(e){row.error=String(e.stack??e);if(run)try{await capture(run.page,run.canvasId,preset+'-'+variant+'-hold')}catch{}}
   finally{if(run)await run.context.close()}
  }
  if(stockRows.every(r=>r.status==='PASS_SCOPED')){
    const [web,file]=stockRows;
    assert.equal(web.edited.samples.length,file.edited.samples.length);
    for(const [i,s] of web.edited.samples.entries()){
      for(const k of ['t','px','py','vx','vy','bLocal','specificKineticEnergy','specificElectricWork'])
        assertNear(s.frame[k],file.edited.samples[i].frame[k],preset+' dual-host actual sample '+i+' '+k,1e-9);
    }
    report.parity[preset]=true;
  }
 }
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.externalRequests,[]);assert.deepEqual(report.failedResponses,[]);
 report.status=report.hosts.length===4&&report.hosts.every(r=>r.status==='PASS_SCOPED')&&Object.keys(report.parity).length===2?'PASS_SCOPED':'HOLD';
}catch(e){report.status='HOLD';report.genericError=String(e.stack??e)}
finally{
 fs.mkdirSync(out,{recursive:true});fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
 if(browser)await browser.close();if(site)await new Promise(r=>site.server.close(r));
}
console.log(JSON.stringify({status:report.status,rows:report.hosts.map(r=>[r.preset,r.variant,r.status,r.error]),genericError:report.genericError}));
if(report.status!=='PASS_SCOPED')process.exitCode=1;
