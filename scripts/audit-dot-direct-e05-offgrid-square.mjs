// Audit-only E05 rectangular single-zone loop: native R edit and classroom induction witness.
// No real apparatus, hardware, coil-gun, targeting, or engineering scope.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const BASELINE='82b44b3f92484de2a68c4dfb41447af12ebb3dc3';
const MODEL='em-wireframe-rotation';
const PRESET='wireframe-offgrid-flux';
const runMode=process.argv[2]||'both';
if(!['web','offline','both'].includes(runMode)){
  throw new Error('Usage: node scripts/audit-dot-direct-e05-offgrid-square.mjs [web|offline|both]');
}
const REPO_ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const SOURCE=(process.env.PF_E05_OFFGRID_SOURCE_SHA||process.env.GITHUB_SHA||
  execFileSync('git',['rev-parse','HEAD'],{cwd:REPO_ROOT,encoding:'utf8'}).trim()).trim();
const PINNED=[
  ['simulations/em-wireframe-rotation/plugin.ts','0b133ef0c2bb1df8d352757fbb8baaa8de605481'],
  ['simulations/em-wireframe-rotation/engine.ts','8a25417bbd57efabf1ca42831a8bef71b46bab6a'],
  ['simulations/em-wireframe-rotation/presets.ts','d1474c626afb971d2b800ecaab698aae1f0be2e9'],
  ['simulations/em-wireframe-rotation/PHYSICS_SPEC.md','64a66d64e42a588b5788e4f6aa598493b12a7f5d'],
  ['simulations/em-wireframe-rotation/direct-manipulation.test.ts','0d826b64dca56734fec5170d29049dca3a7067de'],
  ['apps/web/src/store/useClassroomStore.ts','4fd6cc3af64a23ca680c89a3ae60fd7134877d4b'],
  ['apps/web/src/components/RightControlPanel.tsx','6a77cc6b45bfec5e07f01f0f8d90fcad9baa3730'],
  ['apps/web/src/components/SimulationStage.tsx','b6e3917f1bf28d82be2ef64effb9691ea6a36655'],
  ['apps/web/src/components/DirectScalarControls.tsx','ecaa74fd710cc2bfd2ca9d33a8425302ed532eb8'],
  ['apps/singlefile-exporter/src/SingleFileApp.tsx','2d3fae5d373e8dab3e648162656afa6eb17537ba'],
  ['apps/singlefile-exporter/export.mjs','0e8099e5bec793ccf75c72a2d57f983a6eec17bc'],
  ['scripts/visual-audit.mjs','d16be8bfe52288d66dd30804c570b8ebee7d2c45']
];
const git=args=>execFileSync('git',args,{cwd:REPO_ROOT,encoding:'utf8'}).trim();
assert.match(SOURCE,/^[0-9a-f]{40}$/,'source SHA must be exact');
assert.equal(git(['rev-parse','HEAD']),SOURCE,'audit source must equal checked-out commit');
const sourcePins=[];
for(const [file,expected] of PINNED){
  const actual=git(['hash-object',file]);
  assert.equal(actual,expected,'pinned E05 or host dependency differs; review before audit: '+file);
  sourcePins.push({file,blob:actual});
}

if(runMode==='both'){
  const errors=[];
  for(const phase of ['web','offline']){
    try{execFileSync(process.execPath,[path.resolve(process.argv[1]),phase],{stdio:'inherit',env:process.env});}
    catch(e){errors.push({phase,status:e.status??null});}
  }
  assert.deepEqual(errors,[],'independent Web and disconnected file:// execution');
  const web=JSON.parse(fs.readFileSync('artifacts/dot-direct-e05-offgrid-web/report.json','utf8'));
  const file=JSON.parse(fs.readFileSync('artifacts/dot-direct-e05-offgrid-offline/report.json','utf8'));
  assert.equal(web.status,'PASS_SCOPED');
  assert.equal(file.status,'PASS_SCOPED');
  assert.deepEqual(web.errors,[]);
  assert.deepEqual(file.errors,[]);
  assert.equal(web.rows.length,1);
  assert.equal(file.rows.length,1);
  const comparable=row=>({model:row.model,preset:row.preset,params:row.params,selectors:row.selectors,
    initial:{params:row.initial.params,observables:row.initial.observables},
    edited:{params:row.edited.params,observables:row.edited.observables},physicsContract:row.physicsContract});
  assert.deepEqual(comparable(web.rows[0]),comparable(file.rows[0]),
    'authored starting values, trusted local edit, t=0 reset, and same exact physical law must match across real hosts');
  for(const row of [...web.rows[0].dynamic,...file.rows[0].dynamic]){
    assert.ok(Number.isFinite(row.referenceTime),'each host needs an authentic sampled time');
  }
  fs.mkdirSync('artifacts/dot-direct-e05-offgrid',{recursive:true});
  fs.writeFileSync('artifacts/dot-direct-e05-offgrid/summary.json',JSON.stringify({
    source:SOURCE,baseline:BASELINE,status:'PASS_SCOPED',
    scope:[MODEL+' · '+PRESET],
    comparison:'actual layer-bound falling-loop input changes total R 2.0→2.4 Ω at the initial state; separate host samples check analytic square-loop flux, Faraday/Lenz sign, Ohm law, magnetic drag and kinetic-to-Joule energy on Web and disconnected file://. Dynamic timestamps are measured independently, not synchronized.',
    web:'artifacts/dot-direct-e05-offgrid-web/report.json',
    offline:'artifacts/dot-direct-e05-offgrid-offline/report.json',
    sourcePins,rows:1,errors:[]
  },null,2));
  console.log('E05 OFF-GRID SQUARE LOOP · NATIVE R · INDUCTION / DRAG / ENERGY · WEB+FILE: PASS_SCOPED');
  process.exit(0);
}

const offline=runMode==='offline';
const out='artifacts/dot-direct-e05-offgrid-'+(offline?'offline':'web');
const offlineHtml=process.env.PF_E05_OFFGRID_OFFLINE_HTML||'artifacts/direct-offline-html/e05-wireframe-offgrid-flux.html';
const canvasId=offline?'sf-canvas':'simulation-canvas';
const renderedName='wireRendered';
const groupId='direct-scalar-falling-loop-inputs';
const fieldId='direct-scalar-value-resistanceR';
const parameterId=(offline?'sf-param-':'param-slider-')+'resistanceR';
const VIEWPORT={width:1440,height:900};
const STOCK={mode:'wireframe-gravity-fall',loopShape:'square',fieldProfile:'single-zone',
  magneticB:2,loopSizeL:1,zoneHeightH:2,massM:1,resistanceR:2,initialVy:1,gravityEnabled:false};
const EDITED={...STOCK,resistanceR:2.4};
const SHA256=b=>createHash('sha256').update(b).digest('hex');
const report={
  source:SOURCE,baseline:BASELINE,host:offline?'disconnected file:// SingleFile host':'served Web host',
  fixture:offline?offlineHtml:null,model:MODEL,preset:PRESET,viewport:VIEWPORT,
  scope:'One benign ideal classroom rectangular closed-loop stock entering one uniform field; trusted local total-R edit at t=0 and independent non-boundary partial-overlap Faraday/Lenz/Ohm/energy readback. No real apparatus or hardware.',
  sourcePins,controls:[],errors:[],events:[],images:[],rows:[],status:'HOLD'
};
fs.mkdirSync(out,{recursive:true});
const site=offline?null:await startDistServer();
const browser=await launchBrowser();
const near=(label,a,b,tol=1e-7)=>{
  assert.ok(Number.isFinite(Number(a))&&Number.isFinite(Number(b)),label+' must be finite');
  assert.ok(Math.abs(Number(a)-Number(b))<=tol,label+': got '+a+', expected '+b+' ± '+tol);
};
async function clickMeasured(page,locator,label,allowDescendant=false){
  const p=await locator.evaluate(el=>{
    const r=el.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
    const hit=el.ownerDocument.elementFromPoint(x,y);
    return {x,y,width:r.width,height:r.height,visible:!el.hidden&&r.width>0&&r.height>0&&
      getComputedStyle(el).visibility!=='hidden'&&getComputedStyle(el).display!=='none',
      exactHit:hit===el,descendantHit:hit===el||el.contains(hit),
      testId:el.getAttribute('data-testid'),text:(el.innerText||el.textContent||'').trim().replace(/\s+/g,' ').slice(0,100)};
  });
  assert.ok(p.visible,label+' must be actually visible with measured bounds');
  assert.ok(allowDescendant?p.descendantHit:p.exactHit,label+' center is obscured or not the intended native control');
  await page.mouse.move(p.x,p.y);
  await page.mouse.click(p.x,p.y);
  return p;
}
async function readFrame(page){
  return page.getByTestId(canvasId).evaluate((el,names)=>{
    const r=el.getBoundingClientRect();
    return {frame:JSON.parse(el.dataset[names.rendered]||'null'),
      view:JSON.parse(el.dataset.view||'null'),
      canvas:{x:r.x,y:r.y,width:r.width,height:r.height}};
  },{rendered:renderedName,viewName:'wireView'});
}
async function readParam(page,key){
  const input=page.getByTestId((offline?'sf-param-':'param-slider-')+key);
  await input.waitFor({state:'attached'});
  const value=Number(await input.evaluate(el=>el.value));
  assert.ok(Number.isFinite(value),key+' authored parameter must be finite');
  return value;
}
async function takeScreenshot(page,name){
  const bytes=await page.screenshot({path:path.join(out,name),animations:'disabled'});
  const item={file:name,bytes:bytes.length,sha256:SHA256(bytes)};
  report.images.push(item);return item;
}
async function selectPreset(page){
  if(offline){
    assert.ok(fs.existsSync(path.resolve(offlineHtml)),'missing exact E05 disconnected fixture: '+offlineHtml);
    const bytes=fs.readFileSync(path.resolve(offlineHtml));
    report.offlineHtml={file:path.resolve(offlineHtml),bytes:bytes.length,sha256:SHA256(bytes)};
    await page.goto(pathToFileURL(path.resolve(offlineHtml)).href,{waitUntil:'domcontentloaded'});
    const card=page.locator('[data-preset-id="'+PRESET+'"]');
    await card.waitFor({state:'visible'});
    const hit=await clickMeasured(page,card,'exact authored off-grid square-loop preset',true);
    report.controls.push({kind:'file-preset-card',preset:PRESET,hit});
  }else{
    await page.goto(site.origin+'/PhysForge/?model='+encodeURIComponent(MODEL),{waitUntil:'domcontentloaded'});
    await page.waitForFunction(id=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===id,MODEL);
    await page.getByTestId('preset-select').selectOption(PRESET);
    report.controls.push({kind:'Web-preset-select',preset:PRESET});
  }
  await page.waitForFunction(({id,name})=>{
    const el=document.querySelector('[data-testid="'+id+'"]');
    const d=JSON.parse(el?.dataset[name]||'null');
    return d&&d.mode==='wireframe-gravity-fall'&&d.t===0&&
      Math.abs(d.centerY-.75)<1e-10&&Math.abs(d.vy+1)<1e-10&&Math.abs(d.fluxWb)<1e-10;
  },{id:canvasId,name:renderedName});
}
async function readSelectors(page){
  const selects=await page.locator('select').evaluateAll(els=>els.map(el=>({
    value:el.value,options:Array.from(el.options,o=>o.value)
  })));
  const mode=selects.find(x=>x.options.includes('wireframe-gravity-fall')&&x.options.includes('rotating-rod'));
  const shape=selects.find(x=>x.options.includes('square')&&x.options.includes('triangle'));
  const field=selects.find(x=>x.options.includes('single-zone')&&x.options.includes('dual-opposite'));
  assert.equal(mode?.value,STOCK.mode,'only the authored pedagogical translation-loop mode may run');
  assert.equal(shape?.value,STOCK.loopShape,'exact square closed-loop shape');
  assert.equal(field?.value,STOCK.fieldProfile,'single uniform field only');
  const checkboxes=await page.locator('input[type="checkbox"]').evaluateAll(els=>els.map(el=>({
    label:(el.closest('label')?.innerText||'').trim(),checked:el.checked
  })));
  const gravity=checkboxes.find(x=>x.label.includes('包含重力自由下落'));
  assert.ok(gravity,'authored no-gravity classroom stock checkbox must be locatable');
  assert.equal(gravity.checked,false,'do not add an unrequested gravitational force');
  return {mode:mode.value,shape:shape.value,fieldProfile:field.value,gravityEnabled:gravity.checked};
}
async function installTrustedEventTrace(page){
  await page.evaluate(()=>{
    window.__e05OffgridEvents=[];
    for(const type of ['click','keydown','input','change','submit']){
      document.addEventListener(type,ev=>{
        const t=ev.target;
        window.__e05OffgridEvents.push({type,trusted:ev.isTrusted,tag:t?.tagName||null,
          testId:t?.getAttribute?.('data-testid')||t?.closest?.('[data-testid]')?.getAttribute('data-testid')||null,
          key:type==='keydown'?ev.key:null,value:'value' in (t||{})?String(t.value):null});
      },true);
    }
  });
}
function stockOracleAtZero(frame){
  near('authored loop starts outside the field with no flux',frame.fluxWb,0);
  near('authored initial induced emf',frame.emfV,0);
  near('authored initial current',frame.currentA,0);
  near('authored initial Joule heat',frame.jouleHeatJ,0);
  near('authored frame time',frame.t,0);
}
function checkEntryOracle(frame,params){
  const L=params.loopSizeL,B=params.magneticB,R=params.resistanceR;
  const y=Number(frame.centerY),v=Number(frame.vy);
  assert.ok(y>=.20&&y<=.30,'sample must be strictly inside a non-boundary partial-overlap window');
  assert.ok(v<0,'loop must be moving downward in the chosen sign convention');
  assert.ok(y-L/2>-params.zoneHeightH&&y+L/2>0,
    'loop may cross only the upper field boundary, not the lower edge or a second region');
  const overlap=L/2-y;
  const flux=B*L*overlap;
  const gradient=-B*L;
  const emf=-gradient*v;
  const current=emf/R;
  const force=gradient*current;
  const q=Number(frame.jouleHeatJ);
  const kinetic=.5*params.massM*v*v;
  const initialK=.5*params.massM*params.initialVy*params.initialVy;
  const energyResidual=kinetic+q-initialK;
  near('uniform-field square overlap Φ=B·L·h',frame.fluxWb,flux,1e-7);
  near('exact local dΦ/dy for top partial overlap',frame.cuttingFactorWbPerM,gradient,1e-7);
  near('Faraday/Lenz induced voltage ℰ=−(dΦ/dy)v',frame.emfV,emf,1e-7);
  near('Ohm current I=ℰ/R',frame.currentA,current,1e-7);
  near('magnetic drag force F=(dΦ/dy)I',frame.ampereForceN,force,1e-7);
  assert.ok(force>0&&force*v<0,'magnetic force must point upward and oppose downward motion');
  near('instantaneous mechanical/electrical power balance Fv=−I²R',
    frame.ampereForceN*v,-current*current*R,1e-7);
  near('engine-reported cumulative kinetic/Joule energy closure',frame.energyResidualJ,energyResidual,1e-5);
  assert.ok(Math.abs(Number(frame.energyResidualJ))<1e-5,'no-gravity kinetic loss must become Joule heat');
  return {referenceTime:frame.t,centerY:y,vy:v,overlapHeightM:overlap,
    fluxWb:frame.fluxWb,cuttingFactorWbPerM:frame.cuttingFactorWbPerM,
    emfV:frame.emfV,currentA:frame.currentA,ampereForceN:frame.ampereForceN,
    jouleHeatJ:q,kineticEnergyJ:kinetic,energyResidualJ:frame.energyResidualJ,
    independent:{fluxWb:flux,cuttingFactorWbPerM:gradient,emfV:emf,currentA:current,ampereForceN:force,
      kineticJ:kinetic,jouleHeatJ:q,energyResidualJ:energyResidual}};
}
async function waitPaused(page){
  await page.waitForFunction(offline=>{
    const b=offline?document.querySelector('[data-testid="sf-play-pause"]'):
      document.querySelector('[data-testid="topbar-transport"] [data-testid="btn-play-pause"]');
    return b&&(offline?(b.innerText||'').includes('运行'):b.getAttribute('aria-label')==='运行');
  },offline,{timeout:10000});
}
async function runOne(){
  const ctx=await browser.newContext({viewport:VIEWPORT,deviceScaleFactor:1,locale:'zh-CN',offline,serviceWorkers:'block'});
  const page=await ctx.newPage();page.setDefaultTimeout(15000);
  page.on('pageerror',e=>report.errors.push('pageerror: '+String(e.message||e)));
  page.on('console',m=>{if(m.type()==='error')report.errors.push('console: '+m.text());});
  page.on('request',req=>{
    if(offline&&/^https?:/i.test(req.url()))report.errors.push('offline host attempted network request: '+req.url());
    if(!offline&&site&&/^https?:/i.test(req.url())&&!req.url().startsWith(site.origin+'/'))
      report.errors.push('Web host requested nonlocal resource: '+req.url());
  });
  page.on('requestfailed',req=>report.errors.push('request failed: '+req.url()+' '+(req.failure()?.errorText||'')));
  try{
    await selectPreset(page);
    const selectors=await readSelectors(page);
    const before=(await readFrame(page)).frame;
    assert.equal(before.mode,STOCK.mode);
    stockOracleAtZero(before);
    const startParams={
      magneticB:await readParam(page,'magneticB'),
      loopSizeL:await readParam(page,'loopSizeL'),
      zoneHeightH:await readParam(page,'zoneHeightH'),
      massM:await readParam(page,'massM'),
      resistanceR:await readParam(page,'resistanceR'),
      initialVy:await readParam(page,'initialVy')
    };
    for(const [key,value] of Object.entries(STOCK)){
      if(typeof value==='number')near('exact authored preset '+key,startParams[key],value,1e-12);
    }
    assert.deepEqual(selectors,{mode:STOCK.mode,shape:STOCK.loopShape,fieldProfile:STOCK.fieldProfile,gravityEnabled:false});
    const initial={
      t:before.t,centerY:before.centerY,vy:before.vy,fluxWb:before.fluxWb,
      emfV:before.emfV,currentA:before.currentA,cuttingFactorWbPerM:before.cuttingFactorWbPerM,
      ampereForceN:before.ampereForceN,jouleHeatJ:before.jouleHeatJ,energyResidualJ:before.energyResidualJ
    };
    const initialShot=await takeScreenshot(page,'offgrid-square-'+(offline?'offline':'web')+'-authored-t0.png');
    await installTrustedEventTrace(page);
    const group=page.getByTestId(groupId);
    await group.waitFor({state:'visible'});
    const groupHit=await clickMeasured(page,group,'painted conductor-local mass/resistance group');
    await page.waitForFunction(id=>document.querySelector('[data-testid="'+id+'"]')?.getAttribute('aria-expanded')==='true',groupId);
    const input=page.getByTestId(fieldId);
    await input.waitFor({state:'visible'});
    near('native local R authored value',Number(await input.inputValue()),STOCK.resistanceR,1e-12);
    const schema=await input.evaluate(el=>({type:el.type,min:Number(el.min),max:Number(el.max),step:Number(el.step),
      required:el.required,validBefore:el.checkValidity()}));
    assert.deepEqual(schema,{type:'number',min:.2,max:5,step:.2,required:true,validBefore:true},
      'native local resistance input must preserve the declared classroom schema');
    const inputBox=await input.boundingBox();
    assert.ok(inputBox&&inputBox.width>30&&inputBox.height>15,'local resistance number field must be usable');
    await clickMeasured(page,input,'local resistance editor');
    await page.keyboard.press('Control+A');
    await page.keyboard.type('2.4');
    const typed=Number(await input.inputValue());
    near('trusted typed R',typed,EDITED.resistanceR,1e-12);
    assert.equal(await input.evaluate(el=>el.checkValidity()),true,'R=2.4 Ω must be schema-valid before submission');
    const form=input.locator('xpath=ancestor::form[1]');
    const apply=form.getByRole('button',{name:'应用',exact:true});
    const applyHit=await clickMeasured(page,apply,'native Apply form button');
    await page.waitForFunction(({id,value})=>Number(document.querySelector('[data-testid="'+id+'"]')?.value)===value,
      {id:parameterId,value:EDITED.resistanceR});
    const post=(await readFrame(page)).frame;
    const committedR=await readParam(page,'resistanceR');
    near('ordinary parameter panel R readback',committedR,EDITED.resistanceR,1e-12);
    near('edit remains at initial epoch',post.t,0,1e-12);
    near('reset preserves authored center',post.centerY,before.centerY,1e-12);
    near('reset preserves authored initial velocity',post.vy,before.vy,1e-12);
    stockOracleAtZero(post);
    for(const key of ['magneticB','loopSizeL','zoneHeightH','massM','initialVy']){
      near('unchanged parameter '+key,await readParam(page,key),startParams[key],1e-12);
    }
    const edited=await takeScreenshot(page,'offgrid-square-'+(offline?'offline':'web')+'-R2p4-t0.png');
    const clock=page.locator('select[aria-label="播放倍速"]');
    await clock.waitFor({state:'visible'});
    let speed=await clock.inputValue();
    if(speed!=='1'){await clock.selectOption('1');speed=await clock.inputValue();}
    assert.equal(speed,'1','ordinary physical evidence must run at 1x, never accelerated');
    const play=offline?page.getByTestId('sf-play-pause'):
      page.locator('[data-testid="topbar-transport"] [data-testid="btn-play-pause"]');
    await play.waitFor({state:'visible'});
    await clickMeasured(page,play,'native start at 1x',true);
    await page.waitForFunction(id=>{
      const d=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.wireRendered||'null');
      return d&&d.mode==='wireframe-gravity-fall'&&Number(d.centerY)>=.20&&Number(d.centerY)<=.30&&Number(d.vy)<0;
    },canvasId,{timeout:30000});
    await clickMeasured(page,play,'native pause at partial uniform-field overlap',true);
    await waitPaused(page);
    const sampleBefore=(await readFrame(page)).frame;
    await page.waitForTimeout(180);
    const sample=(await readFrame(page)).frame;
    near('time must freeze after actual pause',sample.t,sampleBefore.t,1e-9);
    const actualParams={...EDITED};
    const dynamic=checkEntryOracle(sample,actualParams);
    const dynamicShot=await takeScreenshot(page,'offgrid-square-'+(offline?'offline':'web')+'-partial-overlap.png');
    const groupStillThere=await group.count();
    const groupVisibleAfterAdvance=await group.isVisible().catch(()=>false);
    assert.equal(groupStillThere,1,'native group remains in DOM as an editability gate');
    assert.equal(groupVisibleAfterAdvance,false,'initial-only local group must become unavailable after physical evolution');
    const events=await page.evaluate(()=>window.__e05OffgridEvents||[]);
    assert.ok(events.some(e=>e.type==='click'&&e.trusted&&e.testId===groupId),'painted local group needs real trusted activation');
    assert.ok(events.some(e=>e.type==='keydown'&&e.trusted&&e.testId===fieldId),'real keyboard input is required');
    assert.ok(events.some(e=>e.type==='input'&&e.trusted&&e.testId===fieldId&&Number(e.value)===2.4),
      'native R editor must emit a trusted 2.4Ω input event');
    assert.ok(events.some(e=>e.type==='submit'&&e.trusted&&e.tag==='FORM'),'local edit must use a trusted native form submission');
    const playId=offline?'sf-play-pause':'btn-play-pause';
    assert.ok(events.filter(e=>e.type==='click'&&e.trusted&&e.testId===playId).length>=2,
      'start and pause must be actual trusted UI input');
    report.events=events.filter(e=>e.trusted&&(e.testId===groupId||e.testId===fieldId||e.tag==='FORM'||e.testId===playId));
    report.controls.push({group:{testId:groupId,visibleAtInitialEpoch:true,requiredLayer:'conductor',
      hit:groupHit,editorBox:{width:inputBox.width,height:inputBox.height}},
      nativeInput:{testId:fieldId,type:schema.type,min:schema.min,max:schema.max,step:schema.step,
        fromOhm:STOCK.resistanceR,typedOhm:typed,valid:true},
      nativeApply:{trustedSubmit:true,hit:applyHit},
      inspectorReadbackOhm:committedR,speedMultiplier:1,initialOnlyHiddenAfterEvolution:!groupVisibleAfterAdvance});
    report.rows.push({
      model:MODEL,preset:PRESET,params:actualParams,selectors,
      physicsContract:'square loop · uniform field region −H≤y≤0 · Φ=BL(L/2−y_c) only while top edge remains outside and bottom edge remains inside; G=dΦ/dy_c=−BL; ℰ=−Gv; I=ℰ/R; F_y=GI; F_y v=−I²R; for g=0, K(t)+Q(t)=K(0)',
      interaction:'painted conductor-local mass/resistance scalar group; trusted native R edit 2.0→2.4 Ω at t=0; ordinary inspector agreement; measured 1x evolution and pause',
      initial:{params:startParams,observables:initial,screenshot:initialShot},
      edited:{params:{...startParams,resistanceR:committedR},observables:{
        t:post.t,centerY:post.centerY,vy:post.vy,fluxWb:post.fluxWb,emfV:post.emfV,
        currentA:post.currentA,jouleHeatJ:post.jouleHeatJ,energyResidualJ:post.energyResidualJ
      },screenshot:edited},
      dynamic:[{...dynamic,screenshot:dynamicShot}],
      trustedEvents:report.events,clock:{speedMultiplier:1,pausedTimeFrozen:true},
      initialOnlyGate:{groupMounted:groupStillThere,visibleAfterAdvance:groupVisibleAfterAdvance}
    });
    assert.deepEqual(report.errors,[]);
    report.status='PASS_SCOPED';
  }finally{await ctx.close();}
}
try{await runOne();}
catch(e){report.error=String(e.stack||e);throw e;}
finally{
  fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));
  await browser.close();
  if(site)await new Promise((resolve,reject)=>site.server.close(e=>e?reject(e):resolve()));
}
