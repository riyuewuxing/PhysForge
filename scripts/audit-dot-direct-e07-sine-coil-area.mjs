#!/usr/bin/env node
// Audit-only E07 ideal-sine coil-area direct input and signed source/load.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const BASELINE='077ea601bb78d3ad7e0bfbbedac0640cc9a02cc7';
const MODEL='em-ac-generator-rms';
const PRESET='sine-ac-neutral-plane';
const runMode=process.argv[2]||'both';
if(!['web','offline','both'].includes(runMode)){
  throw new Error('Usage: node scripts/audit-dot-direct-e07-sine-coil-area.mjs [web|offline|both]');
}
const REPO_ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const SOURCE=(process.env.PF_E07_SINE_SOURCE_SHA||process.env.GITHUB_SHA||execFileSync('git',['rev-parse','HEAD'],{cwd:REPO_ROOT,encoding:'utf8'}).trim()).trim();
const PRODUCT=(process.env.PF_E07_SINE_PRODUCT_SHA||SOURCE).trim();
const PINNED=[
  ['simulations/em-ac-generator-rms/plugin.ts','9134c45cbdd0a3d96729d7372e03fd66fd4b578a'],
  ['simulations/em-ac-generator-rms/engine.ts','2d6b0aa7978e2771bdfdfd907e221f897334e06c'],
  ['simulations/em-ac-generator-rms/presets.ts','c16231567d1f286e0eee37d9dfa9f8d10853b942'],
  ['simulations/em-ac-generator-rms/PHYSICS_SPEC.md','f94e031315c7cb3a30a8382ea48c03dfffb6bd75'],
  ['simulations/em-ac-generator-rms/direct-manipulation.test.ts','d206415616ff685f3e5471e85931b713624f575b'],
  ['packages/physics-core/src/units/index.ts','09ec52faa39161c005d74ece6d6f991b726c88fe'],
  ['apps/web/src/store/useClassroomStore.ts','4fd6cc3af64a23ca680c89a3ae60fd7134877d4b'],
  ['apps/web/src/components/RightControlPanel.tsx','6a77cc6b45bfec5e07f01f0f8d90fcad9baa3730'],
  ['apps/web/src/components/SimulationStage.tsx','12aad4dfd6561d97d97941f969cce131f5cff8cb'],
  ['apps/web/src/components/DirectScalarControls.tsx','ecaa74fd710cc2bfd2ca9d33a8425302ed532eb8'],
  ['apps/singlefile-exporter/src/SingleFileApp.tsx','a43f41847cbf10d6b1e14712ccc79b97143fce3a'],
  ['apps/singlefile-exporter/export.mjs','0e8099e5bec793ccf75c72a2d57f983a6eec17bc'],
  ['scripts/visual-audit.mjs','d16be8bfe52288d66dd30804c570b8ebee7d2c45']
];
const git=args=>execFileSync('git',args,{cwd:REPO_ROOT,encoding:'utf8'}).trim();
assert.match(SOURCE,/^[0-9a-f]{40}$/,'source must be exact 40-character commit SHA');
assert.match(PRODUCT,/^[0-9a-f]{40}$/,'product must be exact 40-character commit SHA');
assert.equal(git(['rev-parse','HEAD']),SOURCE,'source SHA must equal the checked-out audit checkout');
const sourcePins=[];
for(const [file,expected] of PINNED){
  const actual=git(['hash-object',file]);
  assert.equal(actual,expected,'Reviewed integrated E07 source dependency differs; review before using this audit: '+file);
  sourcePins.push({file,blob:actual});
}
if(runMode==='both'){
  const errors=[];
  for(const phase of ['web','offline']){
    try{execFileSync(process.execPath,[path.resolve(process.argv[1]),phase],{stdio:'inherit',env:process.env});}
    catch(e){errors.push({phase,status:e.status??null});}
  }
  assert.deepEqual(errors,[],'independent served Web and disconnected file:// executions');
  const web=JSON.parse(fs.readFileSync('artifacts/dot-direct-e07-sine-web/report.json','utf8'));
  const file=JSON.parse(fs.readFileSync('artifacts/dot-direct-e07-sine-offline/report.json','utf8'));
  assert.deepEqual(web.errors,[]);
  assert.deepEqual(file.errors,[]);
  assert.equal(web.rows.length,1);
  assert.equal(file.rows.length,1);
  const comparable=row=>({model:row.model,preset:row.preset,params:row.params,initialExpected:row.initialExpected,
    initialRendered:row.initialRendered,waveformEquation:row.waveformEquation});
  assert.deepEqual(comparable(web.rows[0]),comparable(file.rows[0]),
    'actual Web and disconnected hosts must agree for the same authored sine stock and native area input');
  for(const row of [...web.rows[0].samples,...file.rows[0].samples]){
    assert.ok(Number.isFinite(row.referencePhase),'each host must retain its own measured rendered phase');
  }
  fs.mkdirSync('artifacts/dot-direct-e07-sine',{recursive:true});
  fs.writeFileSync('artifacts/dot-direct-e07-sine/summary.json',JSON.stringify({
    source:SOURCE,productUnderTest:PRODUCT,baseline:BASELINE,status:'PASS_SCOPED',
    scope:[MODEL+' · '+PRESET],
    comparison:'native coil-area edit 0.20→0.25 m² at t=0; signed sinusoidal source and equal signed resistive-load voltage checked at separate measured positive/negative phases on actual Web and disconnected file:// hosts. Dynamic samples are per-host measurements, not a same-time parity claim.',
    web:'artifacts/dot-direct-e07-sine-web/report.json',
    offline:'artifacts/dot-direct-e07-sine-offline/report.json',
    sourcePins,rows:1,errors:[]
  },null,2));
  console.log('E07 SINE COIL-AREA DIRECT INPUT + SIGNED SOURCE/LOAD WEB/FILE: PASS_SCOPED');
  process.exit(0);
}

const offline=runMode==='offline';
const output='artifacts/dot-direct-e07-sine-'+(offline?'offline':'web');
const offlineFixture=process.env.PF_E07_SINE_OFFLINE_HTML||'artifacts/direct-offline-html/e07-sine.html';
const canvasId=offline?'sf-canvas':'simulation-canvas';
const renderedName='generatorRendered';
const viewName='generatorView';
const groupId='direct-scalar-generator-source';
const fieldId='direct-scalar-value-coilAreaS';
const paramId=(offline?'sf-param-':'param-slider-')+'coilAreaS';
const START={waveform:'sine',turnsN:10,magneticB:.5,coilAreaS:.2,freqHz:2,loadR:10};
const EDITED={...START,coilAreaS:.25};
const VIEWPORT={width:1440,height:900};
const report={
  source:SOURCE,productUnderTest:PRODUCT,baseline:BASELINE,
  host:offline?'file:// disconnected SingleFile host':'served public Web build',
  fixture:offline?offlineFixture:null,model:MODEL,preset:PRESET,viewport:VIEWPORT,
  scope:'One missing E07 authored classroom stock only. Trusted native object-local coil-area edit S=0.20→0.25 m² at t=0; independent ideal-sine flux/source/load/RMS/instantaneous-power/average-power/heat checks at measured positive and negative phases. No mains, real generator, physical apparatus or high-power-device operation.',
  sourcePins,controls:[],samples:[],rows:[],images:[],errors:[],status:'HOLD'
};
const SHA256=b=>createHash('sha256').update(b).digest('hex');
fs.mkdirSync(output,{recursive:true});
const site=offline?null:await startDistServer();
const browser=await launchBrowser();
const close=(a,b,tol=1e-7)=>Number.isFinite(Number(a))&&Number.isFinite(Number(b))&&Math.abs(Number(a)-Number(b))<=tol;
async function clickMeasured(page,locator,label,allowDescendant=false){
  const p=await locator.evaluate(el=>{
    const r=el.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,hit=el.ownerDocument.elementFromPoint(x,y);
    return {x,y,width:r.width,height:r.height,visible:!el.hidden&&r.width>0&&r.height>0&&
      getComputedStyle(el).visibility!=='hidden'&&getComputedStyle(el).display!=='none',
      topHitIsTarget:hit===el,topHitWithinTarget:hit===el||el.contains(hit),
      tag:el.tagName,testId:el.getAttribute('data-testid'),text:(el.innerText||el.textContent||'').trim().replace(/\s+/g,' ').slice(0,100)};
  });
  assert.ok(p.visible,label+' must be visible with measurable bounds');
  assert.ok(allowDescendant?p.topHitWithinTarget:p.topHitIsTarget,label+' center is occluded or not the intended native target');
  await page.mouse.move(p.x,p.y);
  await page.mouse.click(p.x,p.y);
  return p;
}
async function readFrame(page){
  return page.getByTestId(canvasId).evaluate((el,names)=>{
    const r=el.getBoundingClientRect();
    return {frame:JSON.parse(el.dataset[names.rendered]||'null'),view:JSON.parse(el.dataset[names.view]||'null'),
      canvas:{x:r.x,y:r.y,width:r.width,height:r.height}};
  },{rendered:renderedName,view:viewName});
}
async function screenshot(page,name){
  const bytes=await page.screenshot({path:path.join(output,name),animations:'disabled'});
  const record={file:name,bytes:bytes.length,sha256:SHA256(bytes)};
  report.images.push(record);return record;
}
function oracleAtTime(t,phase,p=EDITED){
  const omega=2*Math.PI*p.freqHz;
  const peak=p.turnsN*p.magneticB*p.coilAreaS*omega;
  const phi=((phase%1)+1)%1;
  const e=peak*Math.sin(2*Math.PI*phi);
  const flux=p.magneticB*p.coilAreaS*Math.cos(2*Math.PI*phi);
  const rms=peak/Math.SQRT2,avg=rms*rms/p.loadR;
  const heat=(peak*peak/p.loadR)*(t/2-Math.sin(4*Math.PI*p.freqHz*t)/(8*Math.PI*p.freqHz));
  return {peak,emf:e,loadV:e,currentA:e/p.loadR,pInstW:e*e/p.loadR,rms,avg,flux,
    fluxLinkage:p.turnsN*flux,heat};
}
async function openFixture(){
  const ctx=await browser.newContext({viewport:VIEWPORT,deviceScaleFactor:1,locale:'zh-CN',offline,serviceWorkers:'block'});
  const page=await ctx.newPage();page.setDefaultTimeout(15000);
  page.on('pageerror',e=>report.errors.push('pageerror: '+String(e.message||e)));
  page.on('console',m=>{if(m.type()==='error')report.errors.push('console: '+m.text());});
  page.on('request',req=>{
    if(offline&&/^https?:/.test(req.url()))report.errors.push('offline fixture made network request: '+req.url());
    if(!offline&&site&&/^https?:/.test(req.url())&&!req.url().startsWith(site.origin+'/'))
      report.errors.push('non-local Web request: '+req.url());
  });
  page.on('requestfailed',req=>report.errors.push('request failed: '+req.url()+' '+(req.failure()?.errorText||'')));
  const url=offline?pathToFileURL(path.resolve(offlineFixture)).href:
    site.origin+'/PhysForge/?model='+encodeURIComponent(MODEL);
  if(offline){
    assert.ok(fs.existsSync(path.resolve(offlineFixture)),'exact exported sine SingleFile fixture is missing: '+offlineFixture);
    const bytes=fs.readFileSync(path.resolve(offlineFixture));
    report.offlineHtml={file:path.resolve(offlineFixture),bytes:bytes.length,sha256:SHA256(bytes)};
  }
  await page.goto(url,{waitUntil:'domcontentloaded'});
  if(offline){
    const shell=page.getByTestId('singlefile-shell');
    await shell.waitFor({state:'visible'});
    assert.equal(await shell.getAttribute('data-model-id'),MODEL,'file-origin fixture is not E07');
    const card=page.locator('[data-testid="sf-preset-list"] [data-preset-id="'+PRESET+'"]');
    await card.waitFor({state:'visible'});
    const button=await clickMeasured(page,card,'exact sine authored preset card',true);
    report.controls.push({kind:'authored-file-preset',testId:button.testId,preset:PRESET});
  }else{
    await page.waitForFunction(id=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===id,MODEL);
    await page.getByTestId('preset-select').selectOption(PRESET);
    report.controls.push({kind:'authored-web-preset',testId:'preset-select',preset:PRESET});
  }
  await page.waitForFunction(({id,name})=>{
    const c=document.querySelector('[data-testid="'+id+'"]');
    try{const d=JSON.parse(c?.dataset[name]||'null');return d&&d.waveform==='sine'&&d.t===0&&d.freqHz===2&&d.loadR===10;}
    catch{return false;}
  },{id:canvasId,name:renderedName});
  return {ctx,page};
}
async function tabTo(page,locator,label){
  for(let i=0;i<16;i++){
    if(await locator.evaluate(el=>el===document.activeElement))
      return {route:'trusted Tab navigation',geometry:await locator.boundingBox()};
    await page.keyboard.press('Tab');
  }
  throw new Error('Actual Tab navigation did not reach '+label);
}
function assertStatic(frame,area){
  const p={...START,coilAreaS:area};
  const peak=p.turnsN*p.magneticB*p.coilAreaS*2*Math.PI*p.freqHz;
  const rms=peak/Math.SQRT2,avg=rms*rms/p.loadR;
  assert.equal(frame.waveform,'sine');
  assert.ok(close(frame.t,0));
  assert.ok(close(frame.freqHz,p.freqHz));
  assert.ok(close(frame.loadR,p.loadR));
  assert.ok(close(frame.uPeakV,peak),'NBSω amplitude must use the actual edited area');
  assert.ok(close(frame.loadPeakAbsV,peak),'ideal sine load peak magnitude');
  assert.ok(close(frame.uRmsV,rms,1e-7),'sinusoidal RMS is Um/√2');
  assert.ok(close(frame.sourceEmfV,0),'neutral-plane source emf is zero');
  assert.ok(close(frame.uInstV,0),'neutral-plane sine load voltage is zero');
  assert.ok(close(frame.currentA,0));
  assert.ok(close(frame.pInstW,0));
  assert.ok(close(frame.pAvgW,avg,1e-7));
  assert.ok(close(frame.fluxWb,p.magneticB*p.coilAreaS));
  assert.ok(close(frame.fluxLinkageWbTurn,p.turnsN*p.magneticB*p.coilAreaS));
  assert.ok(close(frame.jouleHeatJ,0));
  return {waveform:'sine',turnsN:p.turnsN,magneticB:p.magneticB,coilAreaS:p.coilAreaS,freqHz:p.freqHz,loadR:p.loadR,
    peakV:peak,rmsV:rms,averagePowerW:avg,neutralFluxWb:p.magneticB*p.coilAreaS,
    neutralFluxLinkageWbTurn:p.turnsN*p.magneticB*p.coilAreaS};
}
async function nativeAreaEdit(page){
  const initial=(await readFrame(page)).frame;
  const group=page.getByTestId(groupId);
  await group.waitFor({state:'visible'});
  const groupGeometry=await clickMeasured(page,group,'visible coil3d-local sine generator-source group');
  await page.waitForFunction(id=>document.querySelector('[data-testid="'+id+'"]')?.getAttribute('aria-expanded')==='true',groupId);
  const input=page.getByTestId(fieldId);
  await input.waitFor({state:'visible'});
  assert.ok(close(Number(await input.inputValue()),START.coilAreaS));
  const presetArea=Number(await page.getByTestId(paramId).evaluate(el=>el.value));
  assert.ok(close(presetArea,START.coilAreaS),'exact ordinary parameter inspector must confirm authored S=0.20 m²');
  const schema=await input.evaluate(el=>({type:el.type,min:Number(el.min),max:Number(el.max),step:Number(el.step),valid:el.checkValidity()}));
  assert.deepEqual(schema,{type:'number',min:.05,max:.5,step:.05,valid:true},
    'coil area native input must expose exact physical schema and valid authored value');
  const inputGeometry=await tabTo(page,input,'native coil-area number editor');
  await page.keyboard.press('Control+A');
  await page.keyboard.type('0.25');
  const typed=Number(await input.inputValue());
  assert.ok(close(typed,EDITED.coilAreaS),'trusted keyboard entry must hold exact schema-valid 0.25 m²');
  assert.ok(await input.evaluate(el=>el.checkValidity()),'native coil area must satisfy range and .05 m² step before submit');
  const form=input.locator('xpath=ancestor::form[1]');
  const apply=form.getByRole('button',{name:'应用',exact:true});
  const applyGeometry=await tabTo(page,apply,'native Apply button');
  await page.keyboard.press('Enter');
  const expectedPeak=EDITED.turnsN*EDITED.magneticB*EDITED.coilAreaS*2*Math.PI*EDITED.freqHz;
  await page.waitForFunction(({id,name,expectedPeak})=>{
    const d=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset[name]||'null');
    return d&&d.waveform==='sine'&&d.t===0&&Math.abs(d.uPeakV-expectedPeak)<1e-7;
  },{id:canvasId,name:renderedName,expectedPeak});
  const parameter=page.getByTestId(paramId);
  const readback=Number(await parameter.evaluate(el=>el.value));
  assert.ok(close(readback,EDITED.coilAreaS),'ordinary exact parameter inspector must agree with local coil input');
  const edited=(await readFrame(page)).frame;
  const initialExpected=assertStatic(edited,EDITED.coilAreaS);
  const nativeEvents=await page.evaluate(()=>{
    return window.__e07SineEvents||[];
  });
  assert.ok(nativeEvents.some(e=>e.type==='click'&&e.trusted&&e.testId===groupId),
    'object-local source group must receive a trusted click');
  assert.ok(nativeEvents.some(e=>e.type==='keydown'&&e.trusted&&e.testId===fieldId),
    'local coil area must receive trusted keyboard navigation and editing');
  assert.ok(nativeEvents.some(e=>e.type==='input'&&e.trusted&&e.testId===fieldId&&Number(e.value)===.25),
    'native coil area editor must emit real input at .25 m²');
  assert.ok(nativeEvents.some(e=>e.type==='submit'&&e.trusted&&e.tag==='FORM'),
    'native Apply form must submit through the real browser');
  const image=await screenshot(page,'sine-area-025-neutral-plane-native-control.png');
  return {group:{testId:groupId,label:'发电机输入',requiredLayer:'coil3d',centerHit:true,
      box:{width:groupGeometry.width,height:groupGeometry.height}},
    input:{testId:fieldId,nativeType:schema.type,min:schema.min,max:schema.max,step:schema.step,
      fromM2:START.coilAreaS,typedM2:typed,box:{width:inputGeometry.width,height:inputGeometry.height}},
    apply:{nativeSubmit:true,buttonBox:{width:applyGeometry.width,height:applyGeometry.height}},
    inspectorAreaM2:readback,initialExpected,initialRendered:{t:edited.t,peakV:edited.uPeakV,rmsV:edited.uRmsV,
      emfV:edited.sourceEmfV,loadV:edited.uInstV,averagePowerW:edited.pAvgW,fluxWb:edited.fluxWb},
    events:nativeEvents.filter(e=>e.trusted&&(e.testId===groupId||e.testId===fieldId||e.tag==='FORM')),
    screenshot:image};
}
function measuredOracle(frame,phaseLabel,phaseMin,phaseMax){
  const phi=Number(frame.referencePhase),t=Number(frame.t),e=oracleAtTime(t,phi);
  assert.ok(phi>=phaseMin&&phi<=phaseMax,phaseLabel+' actual measured phase out of allowed sign-safe window: '+phi);
  assert.ok(close(frame.sourceEmfV,e.emf,2e-6),phaseLabel+' signed source emf vs independent sine oracle');
  assert.ok(close(frame.uInstV,e.loadV,2e-6),phaseLabel+' ideal sine load voltage must equal signed source');
  assert.ok(close(frame.currentA,e.currentA,2e-6),phaseLabel+' signed resistor current');
  assert.ok(close(frame.pInstW,e.pInstW,2e-6),phaseLabel+' instantaneous Joule power');
  assert.ok(close(frame.uRmsV,e.rms,1e-6),phaseLabel+' fixed-period RMS');
  assert.ok(close(frame.pAvgW,e.avg,1e-6),phaseLabel+' mean heating power');
  assert.ok(close(frame.fluxWb,e.flux,2e-6),phaseLabel+' single-turn magnetic flux');
  assert.ok(close(frame.fluxLinkageWbTurn,e.fluxLinkage,2e-6),phaseLabel+' N-turn flux linkage');
  assert.ok(close(frame.jouleHeatJ,e.heat,2e-5),phaseLabel+' exact analytic accumulated Joule heat');
  assert.ok(Number(frame.sourceEmfV)*Math.sin(2*Math.PI*phi)>0,
    phaseLabel+' source/load signs must follow measured sine half-cycle');
  assert.ok(Number(frame.uInstV)*Number(frame.currentA)>0,
    phaseLabel+' voltage and current have the same signed direction in a resistor');
  assert.ok(frame.pInstW>=0,'resistor power cannot be negative during either sign of AC');
  return {t,referencePhase:phi,sourceEmfV:frame.sourceEmfV,loadVoltageV:frame.uInstV,currentA:frame.currentA,
    instantaneousPowerW:frame.pInstW,rmsVoltageV:frame.uRmsV,averagePowerW:frame.pAvgW,
    fluxWb:frame.fluxWb,fluxLinkageWbTurn:frame.fluxLinkageWbTurn,jouleHeatJ:frame.jouleHeatJ,
    independent:{sourceEmfV:e.emf,loadVoltageV:e.loadV,currentA:e.currentA,instantaneousPowerW:e.pInstW,
      rmsVoltageV:e.rms,averagePowerW:e.avg,fluxWb:e.flux,fluxLinkageWbTurn:e.fluxLinkage,jouleHeatJ:e.heat}};
}
async function waitPaused(page){
  await page.waitForFunction(({offline})=>{
    const b=offline?document.querySelector('[data-testid="sf-play-pause"]'):
      document.querySelector('[data-testid="topbar-transport"] [data-testid="btn-play-pause"]');
    return b&&(offline?(b.innerText||'').includes('运行'):b.getAttribute('aria-label')==='运行');
  },{offline},{timeout:10000});
}
async function samplePhase(page,play,targetPhase,label,lo,hi){
  const before=(await readFrame(page)).frame;
  assert.ok(Number(before.referencePhase)<targetPhase,'next target phase must be ahead of current paused phase');
  await clickMeasured(page,play,label+' actual standard-speed start',true);
  await page.waitForFunction(({id,name,target})=>{
    const f=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset[name]||'null');
    return f&&Number.isFinite(f.referencePhase)&&f.referencePhase>=target;
  },{id:canvasId,name:renderedName,target:targetPhase},{timeout:20000});
  await clickMeasured(page,play,label+' actual pause near target phase',true);
  await waitPaused(page);
  const pre=await readFrame(page);
  await page.waitForTimeout(180);
  const observed=await readFrame(page);
  assert.ok(close(observed.frame.t,pre.frame.t,1e-9),label+' actual pause must freeze simulation time');
  const result=measuredOracle(observed.frame,label,lo,hi);
  const image=await screenshot(page,'sine-area-025-'+label+'.png');
  report.samples.push({...result,screenshot:image});
  return result;
}
async function execute(){
  assert.ok(fs.existsSync(path.join(REPO_ROOT,'apps/web/dist/index.html')),
    'exact public Web dist must be built before this audit; do not build or dispatch Actions from this script');
  const {ctx,page}=await openFixture();
  try{
    await page.evaluate(()=>{
      window.__e07SineEvents=[];
      for(const type of ['click','keydown','input','change','submit']){
        document.addEventListener(type,ev=>{
          const t=ev.target;
          window.__e07SineEvents.push({type,trusted:ev.isTrusted,tag:t?.tagName||null,
            testId:t?.getAttribute?.('data-testid')||t?.closest?.('[data-testid]')?.getAttribute('data-testid')||null,
            name:t?.getAttribute?.('name')||null,key:type==='keydown'?ev.key:null,
            value:'value' in (t||{})?String(t.value):null});
        },true);
      }
    });
    const before=(await readFrame(page)).frame;
    assert.equal(before.waveform,START.waveform,'exact authored sine stock must be selected, not another waveform');
    assert.ok(close(before.t,0));
    assert.ok(close(before.freqHz,START.freqHz));
    assert.ok(close(before.loadR,START.loadR));
    const stockArea=Number(await page.getByTestId(paramId).evaluate(el=>el.value));
    assert.ok(close(stockArea,START.coilAreaS),'exact ordinary parameter inspector must confirm the authored S=0.20 m² preset');
    const peak0=START.turnsN*START.magneticB*START.coilAreaS*2*Math.PI*START.freqHz;
    assert.ok(close(before.uPeakV,peak0),'authored sine E_m=NBSω');
    await screenshot(page,'sine-area-020-authored-neutral-plane.png');
    const direct=await nativeAreaEdit(page);
    const speed=page.locator('select[aria-label="播放倍速"]:visible');
    await speed.waitFor({state:'visible'});
    let speedValue=await speed.inputValue();
    if(speedValue!=='1'){
      await speed.selectOption('1');
      speedValue=await speed.inputValue();
    }
    assert.equal(speedValue,'1','the physical animation witness must use ordinary 1x speed, not accelerated playback');
    report.clock={speedMultiplier:1,selector:'播放倍速'};
    const play=offline?page.getByTestId('sf-play-pause'):
      page.locator('[data-testid="topbar-transport"] [data-testid="btn-play-pause"]');
    await play.waitFor({state:'visible'});
    const positive=await samplePhase(page,play,.20,'positive-quarter-neighborhood',.15,.48);
    const negative=await samplePhase(page,play,.70,'negative-quarter-neighborhood',.55,.96);
    const group=page.getByTestId(groupId);
    assert.equal(await group.count(),1,'source group should remain mounted after time advances');
    const visibleAfterTime=await group.isVisible().catch(()=>false);
    assert.ok(!visibleAfterTime,'source-input group must not remain editable once thermal history has advanced');
    const initialOnlyGate={groupMountedAfterAdvance:true,visibleAfterTimeAdvance:visibleAfterTime,
      disabledAtNonzeroTime:!visibleAfterTime};
    report.controls.push({initialOnlyGate,clock:report.clock});
    const row={
      model:MODEL,preset:PRESET,params:EDITED,
      interaction:'coil3d-local generator-source group; trusted number entry coil area 0.20→0.25 m²; ordinary exact inspector confirms; 1x measured positive and negative sine phases',
      waveformEquation:'Um=NBS(2πf); Φ=BS cos(2πφ); e=u=Um sin(2πφ); i=u/R; p=u²/R; Urms=Um/√2; Pavg=Urms²/R; Q(t)=Um²/R[t/2−sin(4πft)/(8πf)]',
      initialExpected:direct.initialExpected,initialRendered:direct.initialRendered,
      positiveSample:positive,negativeSample:negative,
      directInteraction:direct,initialOnlyGate,
      clock:report.clock,screenshotHashes:report.images.slice()
    };
    report.rows.push(row);
    report.errors.forEach(e=>assert.fail(e));
    report.status='PASS_SCOPED';
  }finally{
    await ctx.close();
  }
}
try{
  await execute();
}catch(e){
  report.error=String(e.stack||e);report.status='HOLD';
  console.error(e);
  process.exitCode=1;
}finally{
  fs.writeFileSync(path.join(output,'report.json'),JSON.stringify(report,null,2));
  await browser.close();
  if(site)await new Promise((resolve,reject)=>site.server.close(err=>err?reject(err):resolve()));
}
console.log(JSON.stringify({status:report.status,host:report.host,source:SOURCE,productUnderTest:PRODUCT,
  preset:PRESET,samples:report.samples.map(x=>({referencePhase:x.referencePhase,sourceEmfV:x.sourceEmfV,loadVoltageV:x.loadVoltageV})),
  screenshots:report.images.map(x=>({file:x.file,sha256:x.sha256})),error:report.error||null}));
