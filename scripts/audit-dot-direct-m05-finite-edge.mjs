#!/usr/bin/env node
/**
 * Candidate M05 finite-support endpoint runtime audit.
 *
 * This is deliberately one new physical scope, not a replay of R142 stock
 * velocity vectors or R396 native mode switching. It selects the authored
 * conveyor-horizontal-startup stock, changes only the native carrierLengthM
 * range input to 3 m, and runs the real transport until the block reaches the
 * fixed finite conveyor edge. It independently checks event time, velocity,
 * relative slip, friction heat, belt work, and the energy/work identity, then
 * confirms no further state change after termination and resets the same
 * finite-length scenario.
 *
 * No product code, formal ledger, workflow, or runner is changed by this file.
 * Run separately against approved public Web output and matching offline HTML:
 *   node scripts/audit-dot-direct-m05-finite-edge.mjs web
 *   PF_M05_FINITE_HTML=/abs/path/to/mech-block-conveyor.html node scripts/audit-dot-direct-m05-finite-edge.mjs offline
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const host=process.argv[2];
assert.ok(host==='web'||host==='offline','usage: node scripts/audit-dot-direct-m05-finite-edge.mjs <web|offline>');
const offline=host==='offline';
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const BASE='0e98d1e3f74656e2537d246459bc0fdf31b088b1';
const SOURCE=(process.env.PF_M05_SOURCE_SHA||process.env.GITHUB_SHA||execFileSync('git',['rev-parse','HEAD'],{cwd:ROOT,encoding:'utf8'}).trim()).trim();
const PRODUCT=(process.env.PF_M05_PRODUCT_SHA||BASE).trim();
const MODEL='mech-block-conveyor';
const PRESET='conveyor-horizontal-startup';
const CANVAS_ID=offline?'sf-canvas':'simulation-canvas';
const LENGTH=3;
const VIEWPORT={width:1440,height:900};
const OUT=path.resolve(ROOT,'artifacts/dot-direct-m05-finite-edge',host);
const SHA256=b=>createHash('sha256').update(b).digest('hex');
const TOL=1e-7;
const PINS=[
  ['simulations/mech-block-conveyor/plugin.ts','336282c7ac24af6bcc3bc8407fe556d60aeac264'],
  ['simulations/mech-block-conveyor/engine.ts','1c39b0a3897e15e08ceb7a517f5a53ec270256a8'],
  ['simulations/mech-block-conveyor/diagram.ts','333c86bbfbaab0a30e80f93c16afb53078782ff1'],
  ['simulations/mech-block-conveyor/PHYSICS_SPEC.md','4d399e97401cb5c6f5b8678e6322ccaab0b182fd'],
  ['apps/web/src/App.tsx','474fb402dd40d8d87cb23c1f59dbfb0173e62480'],
  ['apps/web/src/store/useClassroomStore.ts','4fd6cc3af64a23ca680c89a3ae60fd7134877d4b'],
  ['apps/web/src/components/RightControlPanel.tsx','86b956bcd8a41234b0e5899e692ad25c7c2f581e'],
  ['apps/web/src/components/SimulationStage.tsx','8033019db7d1ec72382979e3f83303f9e10b43b1'],
  ['apps/singlefile-exporter/src/SingleFileApp.tsx','aa86241dcc7a2c46fa2d3a5ee7c6dfc217e6bb81'],
  ['apps/singlefile-exporter/export.mjs','95ebdc93b3b0e132f4d81fb29feed30c2842331a'],
  ['packages/physics-core/src/units/index.ts','09ec52faa39161c005d74ece6d6f991b726c88fe'],
  ['scripts/visual-audit.mjs','d16be8bfe52288d66dd30804c570b8ebee7d2c45']
];
const CURRENT_HOST_ONLY_OVERRIDES=Object.freeze({
  'apps/singlefile-exporter/src/SingleFileApp.tsx':'80ff4ce87c04cf6c47714a83ab6db82ea30e9fab',
  'apps/web/src/components/RightControlPanel.tsx':'6a77cc6b45bfec5e07f01f0f8d90fcad9baa3730',
  'apps/web/src/components/SimulationStage.tsx':'5c394eba7c545072546f1e785e127a362c3ceee6'
});
const P={
  systemMode:'conveyor',
  massBlock:2,
  muBlockCarrier:0.25,
  inclineDeg:0,
  beltVelocity:4,
  blockInitialV:0,
  carrierLengthM:LENGTH
};
const report={
  schema:'physforge.dot-direct.m05-finite-support-edge.v1',
  base:BASE,source:SOURCE,productUnderTest:PRODUCT,model:MODEL,preset:PRESET,variant:{carrierLengthM:LENGTH},
  host,viewport:VIEWPORT,
  scope:'One classroom-safe finite-support variant of conveyor-horizontal-startup. Native inspector range edit L=3m followed by actual UI run to the fixed right endpoint and independent friction/kinematic/energy audit. No new preset, formal row, or full-model acceptance claim.',
  evidenceReused:{
    R142:{run:48050148103,artifact:16163625405,sha256:'6ab4c19bb5be3ffa18d428afeadf7e271560664994772aa4508c1b1247f4492d',
      scope:'Web+disconnected file ordinary startup, positive-friction, and plank stocks with stock/edited phases, native vector inputs, independent contact/energy/momentum; no finite support length.'},
    inclined:{webRun:48013466210,fileRun:48022645930,scope:'Previously paired conveyor-inclined-downward-break stock; reused without replay.'},
    R396:{run:48168021704,artifact:16221641313,archiveSha256:'5fbd9de331986d9dc5a05824683aa44b38ee2263221b9ec8f21a94c0f79d2b42',
      scope:'Native plank↔conveyor selector with mode-local parameter availability and one authentic step per mode; no finite support endpoint.'}
  },
  sourcePins:[],provenance:null,offlineHtml:null,setupEvents:[],screenshots:[],renderTrace:[],
  expectedPhysics:null,actualPhysics:null,terminalFreeze:null,reset:null,
  pageErrors:[],consoleErrors:[],externalRequests:[],requestFailures:[],failedResponses:[],
  status:'HOLD',
  notRun:['other M05 stocks/modes and all-resolutions review','compact/touch/trackpad/hardware','formal A-G/whole-model acceptance']
};
assert.match(SOURCE,/^[0-9a-f]{40}$/,'exact source commit SHA required');
assert.match(PRODUCT,/^[0-9a-f]{40}$/,'exact product commit SHA required');
fs.mkdirSync(OUT,{recursive:true});
function git(args){return execFileSync('git',args,{cwd:ROOT,encoding:'utf8'}).trim();}
function near(a,b,tol=TOL){return Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=tol*Math.max(1,Math.abs(a),Math.abs(b));}
function close(actual,expected,label,tol=TOL){
  assert.ok(Number.isFinite(Number(actual)),label+' is not finite: '+actual);
  assert.ok(Math.abs(Number(actual)-Number(expected))<=tol*Math.max(1,Math.abs(Number(expected))),
    label+' mismatch: actual '+actual+', expected '+expected+', tolerance '+tol);
}
function checkPins(){
  const head=git(['rev-parse','HEAD']);
  assert.match(head,/^[0-9a-f]{40}$/,'exact current source HEAD required');
  assert.equal(git(['merge-base','--is-ancestor',BASE,'HEAD']),'','audit source must descend from the assigned R443 baseline');
  report.provenance={branch:git(['branch','--show-current']),head,base:BASE,source:SOURCE,productUnderTest:PRODUCT};
  for(const [file,expected] of PINS){
    const base=git(['rev-parse',BASE+':'+file]);
    const current=git(['rev-parse','HEAD:'+file]);
    assert.equal(base,expected,'R443 pinned source mismatch at base: '+file);
    assert.equal(current,CURRENT_HOST_ONLY_OVERRIDES[file]??expected,'inspected M05 or scoped host pin does not match: '+file);
    report.sourcePins.push({file,baseline:expected,blob:current});
  }
  assert.equal(SOURCE,head,'runner source SHA must equal exact checkout HEAD');
}
function canvas(){return page.getByTestId(CANVAS_ID);}
const inputId=offline?'sf-param-carrierLengthM':'param-slider-carrierLengthM';
const slider=()=>page.getByTestId(inputId);
const rendered=async()=>canvas().evaluate(c=>JSON.parse(c.getAttribute('data-contact-rendered')||'null'));
const viewport=async()=>canvas().evaluate(c=>JSON.parse(c.getAttribute('data-contact-viewport')||'null'));
async function waitRendered(predicate,description,timeout=15000){
  await page.waitForFunction(({id,predicate})=>{
    const c=document.querySelector('[data-testid="'+id+'"]');
    let d;
    try{d=JSON.parse(c?.getAttribute('data-contact-rendered')||'null');}catch{return false;}
    if(!d)return false;
    if(predicate==='initial')return d.mode==='conveyor'&&d.t===0&&d.terminal===0;
    if(predicate==='terminal')return d.mode==='conveyor'&&d.t>0&&d.terminal===1;
    return false;
  },{id:CANVAS_ID,predicate},{timeout});
  const d=await rendered();
  assert.equal(d.mode,'conveyor','actual canvas mode mismatch');
  if(description==='initial')assert.equal(d.t,0,'expected initial-state readback');
  if(description==='terminal')assert.ok(d.t>0&&d.terminal===1,'expected finite-support terminal readback');
  return d;
}
async function readParam(key){
  const id=offline?'sf-param-'+key:'param-slider-'+key;
  const e=page.getByTestId(id);
  assert.equal(await e.count(),1,'expected exactly one native panel control '+id);
  return Number(await e.inputValue());
}
async function selectAuthoredStock(){
  if(offline){
    const toggle=page.getByTestId('sf-toggle-parameters');
    if(await toggle.count()&&await toggle.getAttribute('aria-expanded')!=='true')await toggle.click();
    const preset=page.locator('[data-testid="sf-preset-list"] [data-preset-id="'+PRESET+'"]');
    const select=page.locator('[data-testid="sf-f02-presets"]');
    if(await preset.count()===1&&await preset.isVisible())await preset.click();
    else if(await select.count()===1&&await select.isVisible())await select.selectOption(PRESET);
    else throw new Error('authored offline M05 preset selector is not visibly reachable');
    const shell=page.getByTestId('singlefile-shell');
    await shell.waitFor({state:'visible'});
    assert.equal(await shell.getAttribute('data-model-id'),MODEL,'offline export is not M05');
  }else{
    const select=page.getByTestId('preset-select');
    assert.equal(await select.count(),1,'Web authored preset selector missing');
    await select.selectOption(PRESET);
    await page.waitForFunction(id=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===id,MODEL,{timeout:12000});
  }
  await canvas().waitFor({state:'visible'});
  const c=await waitRendered('initial','initial');
  for(const [key,value] of Object.entries({...P,carrierLengthM:0})){
    if(key==='carrierLengthM'||key==='systemMode')continue;
    close(await readParam(key),value,'authored stock field '+key,1e-9);
  }
  close(await readParam('carrierLengthM'),0,'authored default infinite support');
  return c;
}
async function openLengthControl(){
  if(offline){
    const toggle=page.getByTestId('sf-toggle-parameters');
    if(await toggle.count()&&await toggle.getAttribute('aria-expanded')!=='true')await toggle.click();
  }else{
    const target=slider();
    if(!(await target.count()===1&&await target.isVisible())){
      const summary=page.locator('summary').filter({hasText:'更多参数与图层'});
      assert.equal(await summary.count(),1,'M05 parameter disclosure is missing or ambiguous');
      const details=page.locator('details').filter({has:summary});
      assert.equal(await details.count(),1,'M05 additional parameter details parent missing');
      if(!await details.evaluate(el=>el.open))await summary.click();
    }
  }
  const control=slider();
  assert.equal(await control.count(),1,'native carrierLengthM range missing');
  assert.equal(await control.getAttribute('type'),'range','carrierLengthM must be the real native range input');
  assert.equal(Number(await control.getAttribute('min')),0,'carrierLengthM native minimum');
  assert.equal(Number(await control.getAttribute('max')),30,'carrierLengthM native maximum');
  assert.equal(Number(await control.getAttribute('step')),1,'carrierLengthM native step');
  assert.ok(await control.isVisible(),'carrierLengthM control is not visibly available');
  return control;
}
async function editLengthThroughNativeKeyboard(){
  const control=await openLengthControl();
  const before=await control.inputValue();
  assert.equal(Number(before),0,'scenario must start from the exact infinite-support authored stock');
  await control.focus();
  await control.press('Home');
  for(let i=0;i<LENGTH;i++)await control.press('ArrowRight');
  const after=Number(await control.inputValue());
  assert.equal(after,LENGTH,'native range keyboard action did not produce the valid 3m length');
  const events=await page.evaluate(()=>window.__m05LengthEvents||[]);
  const nativeKeys=events.filter(e=>e.type==='keydown'&&e.isTrusted&&e.key==='ArrowRight');
  const nativeInputs=events.filter(e=>e.type==='input'&&e.isTrusted&&Number(e.value)===LENGTH);
  assert.ok(nativeKeys.length>=LENGTH,'carrier length change lacks trusted native ArrowRight key events');
  assert.ok(nativeInputs.length>=1,'carrier length change lacks trusted input event at 3m');
  const d=await waitRendered('initial','initial');
  for(const [key,value] of Object.entries({mode:'conveyor',t:0,vBlock:0,vCarrier:4,frictionOnBlockN:4.9,
    accelerationBlock:2.45,accelerationCarrier:0,kineticEnergy:0,potentialEnergy:0,relativeScratch:0,frictionHeat:0,carrierWork:0,terminal:0}))
    if(typeof value==='number')close(d[key],value,'initial finite-stock pre-motion state '+key);
  assert.equal(await readParam('carrierLengthM'),LENGTH,'native UI readback failed to retain 3m');
  await page.waitForTimeout(80);
  const png=await canvas().evaluate(c=>c.toDataURL('image/png'));
  const hash=SHA256(Buffer.from(png.split(',')[1]||'','base64'));
  return {before:Number(before),after,events,nativeKeyCount:nativeKeys.length,nativeInputCount:nativeInputs.length,
    canvasPngDataSha256:hash,renderedAtT0:d,viewport:await viewport()};
}
async function screenshot(name){
  const file=name+'.png';
  const bytes=await page.screenshot({path:path.join(OUT,file),animations:'disabled'});
  return {file,bytes:bytes.length,sha256:SHA256(bytes)};
}
async function installReadOnlyRenderTrace(){
  await canvas().evaluate(c=>{
    const trace=[];
    const record=()=>{
      try{
        const s=JSON.parse(c.getAttribute('data-contact-rendered')||'null');
        if(!s)return;
        const q={t:s.t,xBlock:s.xBlock,xCarrier:s.xCarrier,vBlock:s.vBlock,vCarrier:s.vCarrier,
          relativeDisplacement:s.relativeDisplacement,relativeScratch:s.relativeScratch,
          frictionOnBlockN:s.frictionOnBlockN,accelerationBlock:s.accelerationBlock,
          kineticEnergy:s.kineticEnergy,frictionHeat:s.frictionHeat,carrierWork:s.carrierWork,terminal:s.terminal};
        const last=trace.at(-1);
        if(!last||JSON.stringify(last)!==JSON.stringify(q))trace.push(q);
      }catch{}
    };
    record();
    const observer=new MutationObserver(record);
    observer.observe(c,{attributes:true,attributeFilter:['data-contact-rendered']});
    Object.defineProperty(window,'__m05RenderTrace',{value:trace,configurable:false});
    Object.defineProperty(window,'__m05RenderObserver',{value:observer,configurable:false});
  });
}
function oracleFiniteBelt(){
  const m=P.massBlock,mu=P.muBlockCarrier,g=9.8,a=mu*g*Math.cos(P.inclineDeg*Math.PI/180)-g*Math.sin(P.inclineDeg*Math.PI/180);
  const edge=LENGTH/2,initialV=P.blockInitialV,belt=P.beltVelocity;
  const discriminant=initialV*initialV+2*a*edge;
  assert.ok(a>0&&discriminant>=0,'fixture must reach the positive fixed belt edge under the declared slip phase');
  const time=(-initialV+Math.sqrt(discriminant))/a;
  const blockV=initialV+a*time;
  const blockX=initialV*time+0.5*a*time*time;
  const slip=Math.abs(blockX-belt*time);
  const friction=mu*m*g*Math.cos(P.inclineDeg*Math.PI/180);
  const blockDeltaK=0.5*m*(blockV*blockV-initialV*initialV);
  const heat=friction*slip;
  const beltWork=friction*belt*time;
  return {edgeWorldX:edge,edgeTimeS:time,blockPositionM:blockX,blockVelocityMps:blockV,
    beltVelocityMps:belt,frictionN:friction,accelerationMps2:a,relativeSlipM:slip,
    frictionHeatJ:heat,beltWorkJ:beltWork,deltaKJ:blockDeltaK,functionalResidualJ:blockDeltaK+heat-beltWork};
}
function checkTerminal(s,expected){
  assert.equal(s.mode,'conveyor','terminal mode');
  assert.equal(s.terminal,1,'model did not stop at finite conveyor edge');
  close(s.t,expected.edgeTimeS,'finite endpoint event time',1e-6);
  close(s.xBlock,expected.edgeWorldX,'block position at fixed conveyor endpoint',1e-7);
  close(s.vBlock,expected.blockVelocityMps,'incoming block speed at contact termination',1e-7);
  close(s.vCarrier,expected.beltVelocityMps,'constant belt material speed',1e-8);
  close(s.relativeScratch,expected.relativeSlipM,'actual accumulated relative slip to boundary',1e-7);
  close(s.frictionOnBlockN,expected.frictionN,'sliding friction immediately before contact termination',1e-7);
  close(s.accelerationBlock,expected.accelerationMps2,'sliding block acceleration until contact termination',1e-7);
  close(s.kineticEnergy,expected.deltaKJ,'block kinetic energy change before edge',1e-7);
  close(s.totalMechanicalEnergy-s.potentialEnergy,expected.deltaKJ,'physical block mechanical energy at horizontal edge',1e-7);
  close(s.frictionHeat,expected.frictionHeatJ,'relative-slip friction heat until edge',1e-7);
  close(s.carrierWork,expected.beltWorkJ,'ideal motor work until edge',1e-7);
  close(expected.functionalResidualJ,0,'independent ΔK+Q−W balance',1e-7);
  assert.ok(s.vBlock<P.beltVelocity,'block must reach the edge before belt co-motion');
  assert.ok(s.relativeScratch>0&&s.frictionHeat>0,'the finite-contact run must include real sliding');
  assert.ok(s.xCarrier>0,'belt material coordinate should advance during the contact interval');
  close(s.relativeDisplacement,s.xBlock-s.xCarrier,'signed block-to-belt relative displacement',1e-7);
  return {
    actual:{t:s.t,xBlock:s.xBlock,xCarrier:s.xCarrier,vBlock:s.vBlock,vCarrier:s.vCarrier,
      relativeDisplacement:s.relativeDisplacement,relativeScratch:s.relativeScratch,frictionOnBlockN:s.frictionOnBlockN,
      accelerationBlock:s.accelerationBlock,kineticEnergy:s.kineticEnergy,frictionHeat:s.frictionHeat,
      carrierWork:s.carrierWork,terminal:s.terminal},
    independent:expected
  };
}
async function run(){
  const stock=await selectAuthoredStock();
  const c=canvas();
  const baselinePng=await c.evaluate(el=>el.toDataURL('image/png'));
  const baselineHash=SHA256(Buffer.from(baselinePng.split(',')[1]||'','base64'));
  const stockInputs={};
  for(const key of ['massBlock','muBlockCarrier','inclineDeg','beltVelocity','blockInitialV','carrierLengthM'])stockInputs[key]=await readParam(key);
  report.setupEvents.push({kind:'authored-stock-selected',preset:PRESET,parameters:stockInputs});
  report.screenshots.push(await screenshot('infinite-support-authored-stock'));
  const length=await editLengthThroughNativeKeyboard();
  assert.notEqual(length.canvasPngDataSha256,baselineHash,'real model canvas did not repaint after the visible support-length parameter edit');
  report.setupEvents.push({kind:'native-range-edit',key:'carrierLengthM',unit:'m',value:LENGTH,readback:length.after,
    trustedEvents:length.events,baselineCanvasPngDataSha256:baselineHash,finiteCanvasPngDataSha256:length.canvasPngDataSha256,
    canvasChanged:true,viewport:length.viewport});
  report.screenshots.push(await screenshot('finite-support-L3m-before-run'));
  report.expectedPhysics=oracleFiniteBelt();
  await installReadOnlyRenderTrace();
  const runButton=page.getByTestId(offline?'sf-play-pause':'btn-play-pause');
  assert.equal(await runButton.count(),1,'real Web/file play transport control unavailable');
  assert.ok(!await runButton.isDisabled(),'play transport is disabled for finite-support conveyor scenario');
  const playTraceStart=await page.evaluate(()=>window.__m05TransportEvents.length);
  await runButton.click();
  await page.waitForFunction(id=>{
    try{const s=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.getAttribute('data-contact-rendered')||'null');
      return s&&s.mode==='conveyor'&&s.terminal===1;}
    catch{return false;}
  },CANVAS_ID,{timeout:15000});
  const playEvents=await page.evaluate(i=>(window.__m05TransportEvents||[]).slice(i),playTraceStart);
  assert.ok(playEvents.some(e=>e.type==='click'&&e.isTrusted&&(e.id==='btn-play-pause'||e.id==='sf-play-pause')),
    'animation did not start from an actual trusted play click');
  const final=await waitRendered('terminal','terminal');
  const validated=checkTerminal(final,report.expectedPhysics);
  report.actualPhysics={...validated,visibleParameter:{carrierLengthM:await readParam('carrierLengthM'),source:'actual native range control'},
    modeCanvasPixelIdentity:report.setupEvents.find(x=>x.kind==='native-range-edit')};
  report.renderTrace=await page.evaluate(()=>window.__m05RenderTrace||[]);
  const distinct=report.renderTrace.filter((r,i,a)=>i===0||r.t!==a[i-1].t);
  assert.ok(distinct.length>=5,'actual animation produced too few distinct rendered time samples for an event trajectory: '+distinct.length);
  assert.ok(distinct.every((r,i)=>i===0||r.t>=distinct[i-1].t),'rendered physical time went backwards');
  assert.equal(report.renderTrace.at(-1).terminal,1,'final sampled painted state must contain the edge terminal event');
  report.screenshots.push(await screenshot('finite-edge-terminal'));
  report.terminalReadback=final;

  const step=offline?page.getByRole('button',{name:'单步',exact:true}):page.getByTestId('btn-step');
  assert.equal(await step.count(),1,'real step transport is absent');
  assert.ok(!await step.isDisabled(),'terminal-state step must be actually attempted to verify no-op semantics');
  const before=final;
  const stepTraceStart=await page.evaluate(()=>window.__m05TransportEvents.length);
  await step.click();
  await page.waitForTimeout(150);
  const after=await rendered();
  const stepEvents=await page.evaluate(i=>(window.__m05TransportEvents||[]).slice(i),stepTraceStart);
  assert.ok(stepEvents.some(e=>e.type==='click'&&e.isTrusted&&(e.id==='btn-step'||e.label.includes('单步'))),
    'post-terminal check lacked an actual trusted single-step click');
  for(const key of ['t','xBlock','xCarrier','vBlock','vCarrier','relativeScratch','frictionHeat','carrierWork','kineticEnergy','terminal'])
    close(after[key],before[key],'state must remain frozen after finite-edge termination: '+key,1e-10);
  report.terminalFreeze={status:'PASS_SCOPED',trustedStepClick:stepEvents,
    before:Object.fromEntries(['t','xBlock','xCarrier','vBlock','vCarrier','relativeScratch','frictionHeat','carrierWork','kineticEnergy','terminal'].map(k=>[k,before[k]])),
    after:Object.fromEntries(['t','xBlock','xCarrier','vBlock','vCarrier','relativeScratch','frictionHeat','carrierWork','kineticEnergy','terminal'].map(k=>[k,after[k]]))};
  report.screenshots.push(await screenshot('finite-edge-terminal-after-step'));

  if(offline){
    const resetByName=page.getByRole('button',{name:'复位',exact:true});
    assert.equal(await resetByName.count(),1,'authentic standalone reset button unavailable');
    const clickStart=await page.evaluate(()=>window.__m05TransportEvents.length);
    await resetByName.click();
    const events=await page.evaluate(i=>(window.__m05TransportEvents||[]).slice(i),clickStart);
    assert.ok(events.some(e=>e.type==='click'&&e.isTrusted&&e.label.includes('复位')),'offline reset was not a trusted visible reset click');
  }else{
    const reset=page.getByTestId('btn-reset');
    assert.equal(await reset.count(),1,'authentic Web reset button unavailable');
    const clickStart=await page.evaluate(()=>window.__m05TransportEvents.length);
    await reset.click();
    const events=await page.evaluate(i=>(window.__m05TransportEvents||[]).slice(i),clickStart);
    assert.ok(events.some(e=>e.type==='click'&&e.isTrusted&&e.id==='btn-reset'),'Web reset was not a trusted reset click');
  }
  const initial=await waitRendered('initial','initial');
  for(const [key,value] of Object.entries({t:0,mode:'conveyor',vBlock:0,vCarrier:4,frictionOnBlockN:4.9,
    accelerationBlock:2.45,accelerationCarrier:0,kineticEnergy:0,potentialEnergy:0,relativeScratch:0,frictionHeat:0,carrierWork:0,terminal:0}))
    if(typeof value==='number')close(initial[key],value,'reset initial physical state '+key);
  close(await readParam('carrierLengthM'),LENGTH,'reset retains explicitly selected finite length',1e-9);
  report.reset={status:'PASS_SCOPED',t:initial.t,terminal:initial.terminal,carrierLengthM:await readParam('carrierLengthM'),
    preservedEditedFiniteSupport:true,actualInitialReadout:initial};
  report.screenshots.push(await screenshot('finite-support-L3m-reset'));

  assert.equal(report.pageErrors.length,0,'browser page errors');
  assert.equal(report.consoleErrors.length,0,'browser console errors');
  assert.equal(report.externalRequests.length,0,'attempted external requests');
  assert.equal(report.requestFailures.length,0,'browser request failures');
  assert.equal(report.failedResponses.length,0,'browser responses >=400');
  report.status='PASS_SCOPED_FINITE_CARRIER_EDGE_AND_PHYSICS';
}
let browser=null,context=null,page=null,site=null,runError=null;
try{
  checkPins();
  if(offline){
    const file=(process.env.PF_M05_FINITE_HTML||'').trim();
    assert.ok(file,'offline run requires PF_M05_FINITE_HTML to the exact exported M05 HTML');
    const absolute=path.resolve(file);
    assert.ok(fs.existsSync(absolute)&&fs.statSync(absolute).isFile(),'matching standalone HTML is not a real file: '+absolute);
    const bytes=fs.readFileSync(absolute);
    report.offlineHtml={path:absolute,bytes:bytes.length,sha256:SHA256(bytes)};
  }else{
    site=await startDistServer();
  }
  browser=await launchBrowser();
  context=await browser.newContext({viewport:VIEWPORT,deviceScaleFactor:1,locale:'zh-CN',offline,serviceWorkers:'block'});
  page=await context.newPage();
  page.setDefaultTimeout(10000);
  await context.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(/^https?:$/.test(url.protocol)&&(!site||url.origin!==site.origin)){
      report.externalRequests.push(url.href);
      return route.abort();
    }
    return route.continue();
  });
  const targetInput=offline?'sf-param-carrierLengthM':'param-slider-carrierLengthM';
  await page.addInitScript(({targetInput,canvasId})=>{
    Object.defineProperty(window,'__m05LengthEvents',{value:[],configurable:false});
    Object.defineProperty(window,'__m05TransportEvents',{value:[],configurable:false});
    const events=window.__m05LengthEvents,transport=window.__m05TransportEvents;
    document.addEventListener('keydown',e=>{
      if(e.target instanceof HTMLInputElement&&e.target.dataset.testid===targetInput)
        events.push({type:'keydown',key:e.key,value:e.target.value,isTrusted:e.isTrusted,time:e.timeStamp});
    },true);
    for(const type of ['input','change'])document.addEventListener(type,e=>{
      if(e.target instanceof HTMLInputElement&&e.target.dataset.testid===targetInput)
        events.push({type,value:e.target.value,isTrusted:e.isTrusted,time:e.timeStamp});
    },true);
    document.addEventListener('click',e=>{
      const b=e.target instanceof Element?e.target.closest('button'):null;
      if(!b)return;
      const id=b.getAttribute('data-testid')||'',label=(b.innerText||b.textContent||'').trim();
      if(id==='btn-play-pause'||id==='btn-reset'||id==='btn-step'||id==='sf-play-pause'||label.includes('复位')||label.includes('单步'))
        transport.push({type:'click',id,label,isTrusted:e.isTrusted,time:e.timeStamp});
    },true);
  },{targetInput,canvasId:CANVAS_ID});
  page.on('pageerror',e=>report.pageErrors.push(String(e.message||e)));
  page.on('console',m=>{if(m.type()==='error')report.consoleErrors.push(m.text());});
  page.on('requestfailed',r=>report.requestFailures.push({url:r.url(),error:r.failure()?.errorText||null}));
  page.on('response',r=>{if(r.status()>=400)report.failedResponses.push({status:r.status(),url:r.url()});});
  if(offline){
    const file=path.resolve((process.env.PF_M05_FINITE_HTML||'').trim());
    await page.goto(pathToFileURL(file).href,{waitUntil:'domcontentloaded',timeout:30000});
  }else{
    await page.goto(site.origin+'/PhysForge/?model='+MODEL,{waitUntil:'domcontentloaded',timeout:30000});
  }
  await page.waitForFunction(id=>document.querySelector('[data-testid="'+id+'"]')?.getAttribute('data-contact-rendered'),CANVAS_ID,{timeout:20000});
  const actualModel=offline?await page.getByTestId('singlefile-shell').getAttribute('data-model-id'):
    await page.getByTestId('app-shell').getAttribute('data-model-id');
  assert.equal(actualModel,MODEL,'wrong actual model host');
  if(offline)assert.equal(new URL(page.url()).protocol,'file:','offline host must be true file://');
  await run();
}catch(error){
  runError=error;
  report.status='HOLD';
  report.failure=String(error.stack||error);
}finally{
  if(page){
    try{report.lengthInputEvents=await page.evaluate(()=>window.__m05LengthEvents||[]);}catch{}
    try{report.transportEvents=await page.evaluate(()=>window.__m05TransportEvents||[]);}catch{}
    if(report.status!=='PASS_SCOPED_FINITE_CARRIER_EDGE_AND_PHYSICS'){
      try{
        const png=await page.screenshot({path:path.join(OUT,'failure-'+host+'.png'),animations:'disabled'});
        report.screenshots.push({file:'failure-'+host+'.png',bytes:png.length,sha256:SHA256(png),failureSnapshot:true});
      }catch{}
    }
  }
  if(context)await context.close();
  if(browser)await browser.close();
  if(site)await new Promise(resolve=>site.server.close(resolve));
  report.completedAt=new Date().toISOString();
  const file=path.join(OUT,'report.json');
  fs.writeFileSync(file,JSON.stringify(report,null,2));
  report.receipt={path:file,bytes:fs.statSync(file).size,sha256:SHA256(fs.readFileSync(file))};
  process.stdout.write(JSON.stringify(report,null,2)+'\n');
}
if(runError)process.exitCode=1;
