#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const host=process.argv[2];
assert.ok(host==='web'||host==='offline','usage: node scripts/audit-dot-direct-m05-mode-switch.mjs <web|offline>');
const offline=host==='offline';
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const BASE='0246b276654b33a6fd168523d93ada9dbfbc6929';
const SOURCE=(process.env.PF_M05_SOURCE_SHA||process.env.GITHUB_SHA||execFileSync('git',['rev-parse','HEAD'],{cwd:ROOT,encoding:'utf8'}).trim()).trim();
const PRODUCT=(process.env.PF_M05_PRODUCT_SHA||SOURCE).trim();
const MODEL='mech-block-conveyor';
const PRESET='plank-smooth-ground-momentum';
const CANVAS_ID=offline?'sf-canvas':'simulation-canvas';
const MODE_SELECTOR='select:has(option[value="conveyor"]):has(option[value="plank"])';
const VIEWPORT={width:1440,height:900};
const OUT=path.resolve(ROOT,'artifacts/dot-direct-m05-mode-switch',host);
const SHA256=b=>createHash('sha256').update(b).digest('hex');
const TOL=1e-8;
const PINS=[
  ['simulations/mech-block-conveyor/plugin.ts','336282c7ac24af6bcc3bc8407fe556d60aeac264'],
  ['simulations/mech-block-conveyor/engine.ts','1c39b0a3897e15e08ceb7a517f5a53ec270256a8'],
  ['simulations/mech-block-conveyor/diagram.ts','333c86bbfbaab0a30e80f93c16afb53078782ff1'],
  ['packages/physics-core/src/units/index.ts','09ec52faa39161c005d74ece6d6f991b726c88fe'],
  ['apps/web/src/store/useClassroomStore.ts','4fd6cc3af64a23ca680c89a3ae60fd7134877d4b'],
  ['apps/web/src/components/RightControlPanel.tsx','efac3d0d7d139e90e03513148dd24e8ec9439a62'],
  ['apps/web/src/components/SimulationStage.tsx','ba809390414e80796bebd14a65d1dc8b1c7fc5e1'],
  ['apps/singlefile-exporter/src/SingleFileApp.tsx','7c2d8e9e69e54054f3a95994920d801c05187f3f'],
  ['apps/singlefile-exporter/export.mjs','95ebdc93b3b0e132f4d81fb29feed30c2842331a'],
  ['scripts/visual-audit.mjs','d16be8bfe52288d66dd30804c570b8ebee7d2c45']
];
const MODES={
  plank:{
    visible:['massPlank','muGround','plankInitialV','externalForcePlank'],
    hidden:['inclineDeg','beltVelocity'],
    parameters:{systemMode:'plank',massBlock:2,massPlank:4,muBlockCarrier:0.2,muGround:0,
      blockInitialV:6,plankInitialV:0,externalForcePlank:0},
    expected:{vBlock:6,vCarrier:0,frictionOnBlockN:-3.92,groundFrictionN:0,
      accelerationBlock:-1.96,accelerationCarrier:0.98,kineticEnergy:36,potentialEnergy:0,
      totalMechanicalEnergy:36,relativeDisplacement:0,relativeScratch:0,frictionHeat:0,groundHeat:0,
      carrierWork:0,coMovingLocked:0,plankStopped:0,terminal:0}
  },
  conveyor:{
    visible:['inclineDeg','beltVelocity'],
    hidden:['massPlank','muGround','plankInitialV','externalForcePlank'],
    parameters:{systemMode:'conveyor',massBlock:2,muBlockCarrier:0.2,blockInitialV:6,inclineDeg:0,beltVelocity:4},
    expected:{vBlock:6,vCarrier:4,frictionOnBlockN:-3.92,groundFrictionN:0,
      accelerationBlock:-1.96,accelerationCarrier:0,kineticEnergy:36,potentialEnergy:0,
      totalMechanicalEnergy:36,relativeDisplacement:0,relativeScratch:0,frictionHeat:0,groundHeat:0,
      carrierWork:0,coMovingLocked:0,plankStopped:0,terminal:0}
  }
};
const COMMON_KEYS=['t','vBlock','vCarrier','relativeDisplacement','relativeScratch','frictionOnBlockN',
  'groundFrictionN','accelerationBlock','accelerationCarrier','kineticEnergy','potentialEnergy',
  'totalMechanicalEnergy','frictionHeat','groundHeat','carrierWork','coMovingLocked','plankStopped','terminal'];
const report={
  schema:'physforge.dot-direct.m05-native-mode-switch.v1',
  base:BASE,source:SOURCE,productUnderTest:PRODUCT,model:MODEL,preset:PRESET,host,viewport:VIEWPORT,
  scope:'One already-covered classroom plank-smooth-ground-momentum stock only. Use the real native systemMode selector with trusted keyboard input to change plank→conveyor→plank in Web or disconnected file-origin; verify actual mode-specific editable parameter availability, rendered mode/readouts, t=0 lock, one native single-step in each mode and independent Coulomb-friction/kinematic/energy equations. No long-time evolution, new stock, vector drag, lock-phase replay, hardware or full-model acceptance.',
  sourcePins:[],baselineReceipts:{
    run48050148103:{artifact:16163625405,archiveSha256:'6ab4c19bb5be3ffa18d428afeadf7e271560664994772aa4508c1b1247f4492d',
      verifiedScope:'Web and disconnected file; conveyor-horizontal-startup, conveyor-misconception-positive-friction and plank-smooth-ground-momentum, stock/edited lock phases, native carrier/block vector deltas; PASS_SCOPED_M01_CONVEYOR_DELTA_ONLY. It did not test an actual systemMode selector transition.'},
    run48013466210:{artifact:16146761420,verifiedScope:'Existing Web direct-mechanics receipt for conveyor-inclined-downward-break; reused, not repeated.'},
    run48022645930:{artifact:16151016916,verifiedScope:'Existing disconnected-file direct-mechanics receipt for conveyor-inclined-downward-break; reused, not repeated.'}
  },
  setupEvents:[],rows:[],selectorEvents:[],screenshots:[],pageErrors:[],externalRequests:[],requestFailures:[],
  status:'HOLD',
  notRun:['physical touch/trackpad hardware','other M05 stocks and modes','long-time dynamics replay','formal whole-model acceptance']
};
assert.match(SOURCE,/^[0-9a-f]{40}$/,'source must be the exact 40-character Git commit SHA');
assert.match(PRODUCT,/^[0-9a-f]{40}$/,'product under test must be the exact 40-character Git commit SHA');
fs.mkdirSync(OUT,{recursive:true});
function git(args){return execFileSync('git',args,{cwd:ROOT,encoding:'utf8'}).trim();}
for(const [file,expected] of PINS){
  const baseBlob=git(['rev-parse',BASE+':'+file]);
  const worktreeBlob=git(['hash-object',file]);
  assert.equal(baseBlob,expected,'pinned R385 baseline source mismatch: '+file);
  assert.equal(worktreeBlob,expected,'source changed since pinned R385 baseline: '+file);
  report.sourcePins.push({file,blob:worktreeBlob});
}
report.provenance={branch:git(['branch','--show-current']),head:git(['rev-parse','HEAD']),base:BASE,source:SOURCE,productUnderTest:PRODUCT};

let site=null,browser=null,context=null,page=null;
const selector=()=>page.locator(MODE_SELECTOR);
const paramId=key=>(offline?'sf-param-':'param-slider-')+key;
const param=key=>page.getByTestId(paramId(key));
const number=async key=>{
  const e=param(key);
  assert.equal(await e.count(),1,'expected one real native parameter input: '+key);
  return Number(await e.inputValue());
};
const shown=async key=>{
  const e=param(key),n=await e.count();
  return n===1?await e.isVisible():false;
};
const close=(actual,expected,label,tol=TOL)=>{
  assert.ok(Number.isFinite(Number(actual)),label+' is not finite: '+actual);
  assert.ok(Math.abs(Number(actual)-Number(expected))<=tol,label+' mismatch: actual '+actual+', expected '+expected+', tolerance '+tol);
};
async function readRendered(expectedMode){
  await page.waitForFunction(({canvasId,mode})=>{
    const c=document.querySelector('[data-testid="'+canvasId+'"]');
    if(!c?.dataset.contactRendered)return false;
    try{const d=JSON.parse(c.dataset.contactRendered);return d.mode===mode&&d.t===0;}
    catch{return false;}
  },{canvasId:CANVAS_ID,mode:expectedMode},{timeout:12000});
  return page.getByTestId(CANVAS_ID).evaluate(c=>({
    rendered:JSON.parse(c.dataset.contactRendered||'null'),
    viewport:JSON.parse(c.dataset.contactViewport||'null'),
    rect:c.getBoundingClientRect().toJSON()
  }));
}
function independent(mode){
  const m=2,plankMass=4,mu=0.2,g=9.8,vBlock=6;
  const vCarrier=mode==='plank'?0:4;
  const relative=vBlock-vCarrier;
  const friction=relative===0?0:-Math.sign(relative)*mu*m*g;
  const accelerationBlock=friction/m;
  const accelerationCarrier=mode==='plank'?-friction/plankMass:0;
  const kineticEnergy=0.5*m*vBlock*vBlock+(mode==='plank'?0.5*plankMass*vCarrier*vCarrier:0);
  return {t:0,vBlock,vCarrier,relativeDisplacement:0,relativeScratch:0,frictionOnBlockN:friction,
    groundFrictionN:0,accelerationBlock,accelerationCarrier,kineticEnergy,potentialEnergy:0,
    totalMechanicalEnergy:kineticEnergy,frictionHeat:0,groundHeat:0,carrierWork:0,
    coMovingLocked:0,plankStopped:0,terminal:0};
}
async function inspectMode(mode){
  const state=await readRendered(mode);
  const actualMode=await selector().inputValue();
  assert.equal(actualMode,mode,'native selector and rendered model mode disagree');
  assert.equal(state.rendered.mode,mode,'canvas did not publish the selected model mode');
  assert.equal(state.rendered.t,0,'a discrete mode switch advanced physical time');
  const expected=MODES[mode];
  const present=[],absent=[];
  for(const key of expected.visible){
    assert.equal(await shown(key),true,'mode-specific parameter should be directly available in '+mode+': '+key);
    present.push({key,value:await number(key)});
  }
  for(const key of expected.hidden){
    assert.equal(await shown(key),false,'parameter from the inactive physical mode remained directly available: '+key);
    absent.push(key);
  }
  for(const [key,value] of Object.entries(expected.parameters)){
    if(key==='systemMode')continue;
    close(await number(key),value,'authored parameter '+key+' in '+mode);
  }
  const oracle=independent(mode);
  for(const key of Object.keys(oracle))close(state.rendered[key],oracle[key],key+' independent t=0 '+mode+' oracle');
  for(const key of ['vBlock','vCarrier','frictionOnBlockN','groundFrictionN','accelerationBlock','accelerationCarrier',
    'kineticEnergy','potentialEnergy','totalMechanicalEnergy','relativeDisplacement','relativeScratch','frictionHeat',
    'groundHeat','carrierWork','coMovingLocked','plankStopped','terminal'])
    close(state.rendered[key],expected.expected[key],key+' declared stock contract '+mode);
  await page.waitForTimeout(180);
  const stable=await page.getByTestId(CANVAS_ID).evaluate(c=>JSON.parse(c.dataset.contactRendered||'null'));
  assert.ok(stable&&stable.mode===mode&&stable.t===0,'the model advanced while only the selector was being inspected');
  return {mode,activeParameters:present,inactiveParameters:absent,rendered:Object.fromEntries(COMMON_KEYS.map(k=>[k,state.rendered[k]])),
    independentOracle:oracle,canvasRect:state.rect,viewport:state.viewport};
}
async function capture(name){
  const file=name+'.png';
  const bytes=await page.screenshot({path:path.join(OUT,file),animations:'disabled'});
  return {file,bytes:bytes.length,sha256:SHA256(bytes)};
}
async function prepare(){
  if(offline){
    const file=(process.env.PF_M05_FILE_HTML||'').trim();
    assert.ok(file,'set PF_M05_FILE_HTML to the exact independently exported M05 standalone HTML fixture');
    const absolute=path.resolve(file);
    assert.ok(fs.existsSync(absolute),'standalone M05 HTML fixture is missing: '+absolute);
    const bytes=fs.readFileSync(absolute);
    report.offlineHtml={file:absolute,bytes:bytes.length,sha256:SHA256(bytes)};
    await page.goto(pathToFileURL(absolute).href,{waitUntil:'domcontentloaded'});
    const shell=page.getByTestId('singlefile-shell');
    await shell.waitFor({state:'visible'});
    assert.equal(await shell.getAttribute('data-model-id'),MODEL,'file-origin HTML is not the requested M05 model');
    const open=page.getByTestId('sf-toggle-parameters');
    if(await open.getAttribute('aria-expanded')!=='true')await open.click();
    const preset=page.locator('[data-testid="sf-preset-list"] [data-preset-id="'+PRESET+'"]');
    assert.equal(await preset.count(),1,'exact authored M05 preset is absent from offline fixture');
    if(await preset.getAttribute('aria-pressed')!=='true')await preset.click();
    report.setupEvents.push({kind:'exact-disconnected-stock',preset:PRESET,fileSha256:report.offlineHtml.sha256});
  }else{
    assert.ok(site,'local built Web server was not started');
    await page.goto(site.origin+'/PhysForge/?model='+MODEL,{waitUntil:'networkidle'});
    await page.waitForFunction(id=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===id,MODEL,{timeout:12000});
    await page.getByTestId('preset-select').selectOption(PRESET);
    report.setupEvents.push({kind:'authored-web-stock',preset:PRESET});
  }
  await page.getByTestId(CANVAS_ID).waitFor({state:'visible'});
  const native=selector();
  assert.equal(await native.count(),1,'the exact native discrete systemMode select is not uniquely identifiable');
  const options=await native.locator('option').evaluateAll(os=>os.map(o=>({value:o.value,text:o.textContent})));
  assert.deepEqual(options.map(o=>o.value),['conveyor','plank'],'authored order/options changed; Home/End keyboard gate would not be valid');
  if(offline){
    const panel=page.getByTestId('sf-toggle-parameters');
    if(await panel.getAttribute('aria-expanded')!=='true')await panel.click();
  }else{
    const summary=page.locator('summary').filter({hasText:'更多参数与图层'});
    assert.equal(await summary.count(),1,'Web mode-dependent parameter disclosure is absent or ambiguous');
    const details=page.locator('details').filter({has:summary});
    assert.equal(await details.count(),1,'Web mode-dependent parameter disclosure has no details parent');
    if(!await details.evaluate(e=>e.open))await summary.click();
  }
  await readRendered('plank');
  assert.equal(await native.inputValue(),'plank','the exact authored stock must begin in plank mode');
}
async function operateMode(toMode,key){
  const native=selector();
  const from=await native.inputValue();
  const keyStart=await page.evaluate(()=>window.__m05SelectorEvents.length);
  await native.focus();
  await native.press(key);
  await native.press('Enter');
  await page.waitForFunction(({selector,mode})=>document.querySelector(selector)?.value===mode,
    {selector:MODE_SELECTOR,mode:toMode},{timeout:8000});
  const events=await page.evaluate(i=>window.__m05SelectorEvents.slice(i),keyStart);
  assert.ok(events.some(e=>e.type==='keydown'&&e.key===key&&e.isTrusted),
    'actual selector interaction did not produce trusted native '+key+' keydown');
  assert.ok(events.some(e=>e.type==='change'&&e.value===toMode&&e.isTrusted),
    'actual selector interaction did not produce trusted native change to '+toMode);
  const state=await inspectMode(toMode);
  const screenshot=await capture('mode-'+toMode+'-'+host);
  report.screenshots.push(screenshot);
  const row={from,to:toMode,nativeInput:'trusted keyboard '+key+' + Enter',trustedEvents:events,
    modeState:state,screenshotSha256:screenshot.sha256};
  report.rows.push(row);
  return state;
}
function oneStepOracle(mode,dt){
  const q=independent(mode);
  const xBlock=q.vBlock*dt+0.5*q.accelerationBlock*dt*dt;
  const xCarrier=q.vCarrier*dt+0.5*q.accelerationCarrier*dt*dt;
  const vBlock=q.vBlock+q.accelerationBlock*dt;
  const vCarrier=q.vCarrier+q.accelerationCarrier*dt;
  const relativeDisplacement=xBlock-xCarrier;
  const relativeScratch=Math.abs(relativeDisplacement);
  const frictionHeat=Math.abs(q.frictionOnBlockN*relativeDisplacement);
  const kineticEnergy=0.5*2*vBlock*vBlock+(mode==='plank'?0.5*4*vCarrier*vCarrier:0);
  return {t:dt,xBlock,xCarrier,vBlock,vCarrier,relativeDisplacement,relativeScratch,
    frictionOnBlockN:q.frictionOnBlockN,groundFrictionN:0,
    accelerationBlock:q.accelerationBlock,accelerationCarrier:q.accelerationCarrier,
    frictionHeat,groundHeat:0,kineticEnergy,potentialEnergy:0,totalMechanicalEnergy:kineticEnergy};
}
async function stepAndReset(mode){
  const before=await readRendered(mode);
  assert.equal(before.rendered.t,0,'single-step must begin from the explicitly locked initial state');
  const step=offline?page.getByRole('button',{name:'单步',exact:true}):page.getByTestId('btn-step');
  assert.equal(await step.count(),1,'authentic single-step control is absent or ambiguous');
  const stepEventStart=await page.evaluate(()=>window.__m05ControlEvents.length);
  await step.click();
  await page.waitForFunction(({canvasId,mode})=>{
    const c=document.querySelector('[data-testid="'+canvasId+'"]');
    try{const d=JSON.parse(c?.dataset.contactRendered||'null');return d&&d.mode===mode&&Number.isFinite(d.t)&&d.t>0;}
    catch{return false;}
  },{canvasId:CANVAS_ID,mode},{timeout:10000});
  const stepEvents=await page.evaluate(i=>window.__m05ControlEvents.slice(i),stepEventStart);
  assert.ok(stepEvents.some(e=>e.isTrusted&&(e.id==='btn-step'||e.label.includes('单步'))),
    'single-step was not recorded as an actual trusted UI click');
  const advanced=await page.getByTestId(CANVAS_ID).evaluate(c=>JSON.parse(c.dataset.contactRendered||'null'));
  const dt=Number(advanced.t);
  assert.ok(dt>0&&dt<=0.1,'one authentic step must advance a small, single integration interval; observed '+dt);
  const expected=oneStepOracle(mode,dt);
  for(const key of Object.keys(expected))close(advanced[key],expected[key],key+' independent one-step '+mode+' kinematic oracle',1e-7);
  assert.ok(advanced.relativeDisplacement>0,'chosen short step crossed the relative-velocity event; use a smaller genuine step rather than relaxing the oracle');
  const image=await capture('mode-'+mode+'-one-step-'+host);
  report.screenshots.push(image);
  const row={kind:'one-authentic-ui-step',mode,deltaTimeSeconds:dt,actual:Object.fromEntries(Object.keys(expected).map(k=>[k,advanced[k]])),
    independentConstantAccelerationOracle:expected,trustedStepClick:stepEvents,screenshotSha256:image.sha256};
  const reset=offline?page.getByRole('button',{name:'复位',exact:true}):page.getByTestId('btn-reset');
  assert.equal(await reset.count(),1,'authentic reset control is absent or ambiguous');
  const resetEventStart=await page.evaluate(()=>window.__m05ControlEvents.length);
  await reset.click();
  const resetEvents=await page.evaluate(i=>window.__m05ControlEvents.slice(i),resetEventStart);
  assert.ok(resetEvents.some(e=>e.isTrusted&&(e.id==='btn-reset'||e.label.includes('复位'))),
    'reset was not recorded as an actual trusted UI click');
  const restored=await inspectMode(mode);
  for(const [key,value] of Object.entries(independent(mode)))
    close(restored.rendered[key],value,'single-step reset state '+mode+' '+key);
  row.trustedResetClick=resetEvents;
  row.resetRestoredInitialState=true;
  report.rows.push(row);
  return row;
}
async function run(){
  await prepare();
  const initial=await inspectMode('plank');
  const initialShot=await capture('mode-plank-before-'+host);
  report.screenshots.push(initialShot);
  report.initial={state:initial,screenshotSha256:initialShot.sha256};
  await stepAndReset('plank');
  await operateMode('conveyor','Home');
  await stepAndReset('conveyor');
  await operateMode('plank','End');
  const final=await inspectMode('plank');
  for(const key of COMMON_KEYS){
    close(final.rendered[key],initial.rendered[key],'restored plank initial state '+key);
  }
  assert.equal(final.mode,'plank','selector did not return to the exact original plank mode');
  report.final={state:final,restoredToSameInitialReadouts:true};
  assert.deepEqual(report.pageErrors,[],'browser page errors');
  assert.deepEqual(report.externalRequests,[],'external HTTP(S) requests were attempted');
  assert.deepEqual(report.requestFailures,[],'browser requests failed');
  report.status='PASS_SCOPED_NATIVE_MODE_SELECTOR_T0_AND_SINGLE_STEP_PHYSICS';
}
try{
  browser=await launchBrowser();
  if(!offline)site=await startDistServer();
  context=await browser.newContext({viewport:VIEWPORT,locale:'zh-CN',offline,serviceWorkers:'block'});
  page=await context.newPage();
  page.setDefaultTimeout(10000);
  await page.addInitScript(()=>{
    Object.defineProperty(window,'__m05SelectorEvents',{value:[],writable:false,configurable:false});
    Object.defineProperty(window,'__m05ControlEvents',{value:[],writable:false,configurable:false});
    const belongs=e=>e.target instanceof HTMLSelectElement&&Array.from(e.target.options).some(o=>o.value==='conveyor')&&Array.from(e.target.options).some(o=>o.value==='plank');
    document.addEventListener('click',e=>{
      const b=e.target instanceof Element?e.target.closest('button'):null;
      if(!b)return;
      const id=b.getAttribute('data-testid')||'';
      const label=(b.innerText||b.textContent||'').trim();
      if(id==='btn-step'||id==='btn-reset'||label.includes('单步')||label.includes('复位'))
        window.__m05ControlEvents.push({type:'click',id,label,isTrusted:e.isTrusted,time:e.timeStamp});
    },true);
    for(const type of ['keydown','input','change'])
      document.addEventListener(type,e=>{
        if(!belongs(e))return;
        window.__m05SelectorEvents.push({type,key:e.type==='keydown'?e.key:null,isTrusted:e.isTrusted,
          value:e.target.value,time:e.timeStamp});
      },true);
  });
  page.on('pageerror',e=>report.pageErrors.push(String(e.message||e)));
  page.on('request',r=>{
    if(/^https?:/.test(r.url())&&(!site||!r.url().startsWith(site.origin+'/')))
      report.externalRequests.push(r.url());
  });
  page.on('requestfailed',r=>report.requestFailures.push({url:r.url(),error:r.failure()?.errorText||null}));
  await run();
}catch(error){
  report.status='HOLD';
  report.error=String(error.stack||error);
  process.exitCode=1;
}finally{
  if(page){
    try{report.selectorEvents=await page.evaluate(()=>window.__m05SelectorEvents||[]);report.controlEvents=await page.evaluate(()=>window.__m05ControlEvents||[]);}catch{}
    if(report.rows.length<4){
      try{
        const name='failure-'+host+'.png',bytes=await page.screenshot({path:path.join(OUT,name),animations:'disabled'});
        report.screenshots.push({file:name,bytes:bytes.length,sha256:SHA256(bytes),failureSnapshot:true});
      }catch{}
    }
  }
  if(context)await context.close();
  if(browser)await browser.close();
  if(site)await new Promise(resolve=>site.server.close(resolve));
  fs.writeFileSync(path.join(OUT,'report.json'),JSON.stringify(report,null,2));
}