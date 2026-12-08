// E09 ideal-LC scoped browser audit: direct inputs, analytic readbacks, playback and reset.
// This is not a full E09/A–G signoff and intentionally excludes positive-resistance RLC modes.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const mode=process.argv[2]||'web';
if(!['web','offline','both'].includes(mode))throw new Error('Usage: node scripts/audit-dot-direct-lc-stock.mjs [web|offline|both]');
const source=process.env.GITHUB_SHA||execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const createdAt=()=>new Date().toISOString();
const digest=b=>createHash('sha256').update(b).digest('hex');
const near=(a,b,label,tol=3e-5)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=tol*Math.max(1,Math.abs(b)),label+': expected '+b+', received '+a);
const fixture=process.env.PF_E09_LC_OFFLINE_HTML||'artifacts/direct-offline-html/lc.html';
const taxonomy={
  G:{status:'NOT_APPLICABLE',expectation:'The ideal circuit is schematic; do not move/resize circuit symbols to invent L, C, q0 or Um.',exercised:[]},
  S:{status:'PASS_SCOPED',expectation:'Only independent SI inputs are editable. Free LC: q0 [C], L [H], C [F]. Driven ideal LC: Um [V], omega [rad/s], L [H], C [F]; R remains zero in these stock models.',exercised:['initialChargeC','inductanceH','capacitanceF','driveVoltAmpUm','driveOmega'],notEdited:['resistanceR (editing it changes the ideal-LC family)']},
  D:{status:'STOCK_SELECTION_ONLY',expectation:'Circuit mode and stock preset are discrete; no continuous interpolation or live mode change is claimed.',exercised:['lc-undamped','rlc-ac-resonance']},
  O:{status:'PASS_SCOPED',expectation:'q, i, voltages, energies, measured period and response classification are observations only.',assertedReadOnly:['chargeQ','currentI','uCapV','uIndV','uDriveV','energyElectricJ','energyMagneticJ','totalEmEnergyJ','measuredPeriod']}
};
const unsupported=[
  {preset:'rlc-damped-decay',status:'OUT_OF_SCOPE_NOT_RUN',reason:'positive R; damped RLC'},
  {preset:'rlc-critical-decay',status:'OUT_OF_SCOPE_NOT_RUN',reason:'positive R; critical damping'},
  {preset:'rlc-overdamped-decay',status:'OUT_OF_SCOPE_NOT_RUN',reason:'positive R; overdamping'},
  {preset:'rlc-series-resonance-peak',status:'OUT_OF_SCOPE_NOT_RUN',reason:'positive R; attracting driven RLC steady response'},
  {preset:'rlc-detuned-driven',status:'OUT_OF_SCOPE_NOT_RUN',reason:'positive R; driven RLC, not the requested ideal-LC scope'},
  {test:'physical-touch-device, projector, hidden-layer, and small-viewport matrix',status:'NOT_RUN',reason:'this scoped browser harness does not establish hardware or full visual acceptance'},
  {test:'live parameter edits after t>0 and formal A–G signoff',status:'NOT_RUN',reason:'inputs are initial-only; no formal model qualification is asserted'}
];
const cases=[
  {preset:'lc-free-energy-exchange',kind:'free',mode:'lc-undamped',
    stock:{mode:'lc-undamped',initialChargeC:.5,capacitanceF:.1,inductanceH:.25},
    edits:[{key:'initialChargeC',invalid:'1.1',value:.6},{key:'capacitanceF',invalid:'.51',value:.12},{key:'inductanceH',invalid:'1.05',value:.3}],
    inputs:{initialChargeC:.6,capacitanceF:.12,inductanceH:.3},
    oracle:'q=q0 cos(w0 t); i=-q0 w0 sin(w0 t); Ee=q^2/(2C); Em=L i^2/2; w0=1/sqrt(LC)'},
  {preset:'lc-lossless-resonance',kind:'resonant',mode:'rlc-ac-resonance',
    stock:{mode:'rlc-ac-resonance',inductanceH:.25,capacitanceF:.1,resistanceR:0,driveVoltAmpUm:10,driveOmega:1/Math.sqrt(.025)},
    edits:[{key:'driveVoltAmpUm',invalid:'22',value:12}],
    inputs:{inductanceH:.25,capacitanceF:.1,resistanceR:0,driveVoltAmpUm:12,driveOmega:1/Math.sqrt(.025)},
    oracle:'at omega=omega0: q=Um*t*sin(w0*t)/(2Lw0); i=Um*(sin(w0*t)+w0*t*cos(w0*t))/(2Lw0); no bounded steady peak is inferred'},
  {preset:'lc-lossless-detuned',kind:'detuned',mode:'rlc-ac-resonance',
    stock:{mode:'rlc-ac-resonance',inductanceH:.25,capacitanceF:.1,resistanceR:0,driveVoltAmpUm:10,driveOmega:4},
    edits:[],
    inputs:{inductanceH:.25,capacitanceF:.1,resistanceR:0,driveVoltAmpUm:10,driveOmega:4.2},
    oracle:'A=Um/[L(w0^2-w^2)]; q=A[cos(wt)-cos(w0t)]; i=A[-w sin(wt)+w0 sin(w0t)]; the free component does not decay'},
  {preset:'lc-zero-excitation',kind:'zero',mode:'rlc-ac-resonance',
    stock:{mode:'rlc-ac-resonance',inductanceH:.25,capacitanceF:.1,resistanceR:0,driveVoltAmpUm:0,driveOmega:1/Math.sqrt(.025)},
    edits:[],
    inputs:{inductanceH:.25,capacitanceF:.1,resistanceR:0,driveVoltAmpUm:0,driveOmega:1/Math.sqrt(.025)},
    oracle:'Um=0 and driven-mode q(0)=i(0)=0 imply q=i=Ee=Em=0 for all t; no zero-crossing means no measured period'}
];

if(mode==='both'){
  for(const phase of ['web','offline'])execFileSync(process.execPath,[path.resolve(process.argv[1]),phase],{stdio:'inherit',env:process.env});
  const web=JSON.parse(fs.readFileSync('artifacts/dot-direct-lc-web/report.json','utf8'));
  const file=JSON.parse(fs.readFileSync('artifacts/dot-direct-lc-offline/report.json','utf8'));
  assert.deepEqual(web.errors,[]);assert.deepEqual(file.errors,[]);
  assert.equal(web.rows.length,4);assert.equal(file.rows.length,4);
  const comparable=r=>r.rows.map(x=>({preset:x.preset,mode:x.mode,inputs:x.inputs,initial:x.initialAfterEdit,
    eventKinds:x.interactions.map(e=>e.kind),zero:x.zeroBaseline?{inputs:x.zeroBaseline.inputs,initial:x.zeroBaseline.initial}:null}));
  assert.deepEqual(comparable(web),comparable(file),'web/file selected inputs and t=0 readbacks must agree; timed samples are independently formula-checked in each host');
  fs.mkdirSync('artifacts/dot-direct-lc',{recursive:true});
  fs.writeFileSync('artifacts/dot-direct-lc/summary.json',JSON.stringify({source,createdAt:createdAt(),status:'PASS_SCOPED',
    scope:cases.map(c=>c.preset),parity:'native web and file:// input/readback parity; timed states checked independently',
    web:'artifacts/dot-direct-lc-web/report.json',offline:'artifacts/dot-direct-lc-offline/report.json',
    rows:4,taxonomy,unsupported,strictSignoff:false},null,2));
  console.log('E09 ideal-LC web/file input and analytic parity: PASS_SCOPED; not formal signoff');
  process.exit(0);
}

const offline=mode==='offline';
const out='artifacts/dot-direct-lc-'+(offline?'offline':'web');
const canvasId=offline?'sf-canvas':'simulation-canvas';
const paramId=key=>(offline?'sf-param-':'param-slider-')+key;
const report={source,createdAt:createdAt(),host:offline?'file:// offline single-file fixture':'served web dist',
  fixture:offline?fixture:null,status:'RUNNING',scope:cases.map(c=>c.preset),taxonomy,
  reusedEvidence:[{receipt:'docs/final-parallel/direct-manipulation-dot/RECEIPT_R8.md',
    prior:'existing E09 q/energy web and file evidence at ef2ee7efb68f4a52a7232e375f440e875a807423',
    disposition:'preserved, not rerun; this audit uses changed inputs and three additional ideal-LC stock presets'}],
  unsupported,rows:[],images:[],errors:[],externalRequests:[]};
fs.mkdirSync(out,{recursive:true});
const site=offline?null:await startDistServer();
const browser=await launchBrowser();

async function frame(page){
  return page.getByTestId(canvasId).evaluate((el,id)=>{
    const r=el.getBoundingClientRect();
    return {state:JSON.parse(el.dataset.lcRendered||'null'),view:JSON.parse(el.dataset.lcView||'null'),
      rect:{x:r.x,y:r.y,width:r.width,height:r.height},cursor:getComputedStyle(el).cursor,id};
  },canvasId);
}
async function modeSelect(page){
  let select;
  if(offline){
    const panel=page.getByTestId('sf-parameter-panel');
    const label=panel.getByText('振荡模式',{exact:true});
    await label.waitFor({state:'attached'});
    assert.equal(await label.count(),1,'offline E09 must expose exactly one labeled mode selector');
    select=label.locator('xpath=..').locator('select');
  }else{
    select=page.getByLabel('振荡模式',{exact:true});
  }
  await select.waitFor({state:'attached'});
  assert.equal(await select.count(),1,'E09 must expose exactly one native mode selector');
  assert.equal(await select.evaluate(el=>el.tagName),'SELECT','mode must remain a discrete native selection');
  return select;
}
async function input(page,key){
  if(key==='mode')return modeSelect(page).then(select=>select.inputValue());
  const el=page.getByTestId(paramId(key));await el.waitFor({state:'attached'});
  return Number(await el.inputValue());
}
async function expectInputs(page,values){
  for(const [key,value] of Object.entries(values)){
    const actual=await input(page,key);
    if(typeof value==='number')near(actual,value,'native input '+key,1e-9);
    else assert.equal(actual,value,'native input '+key);
  }
}
async function shot(page,row,name){
  const file=name+'.png',bytes=await page.screenshot({path:path.join(out,file)});
  const item={file,sha256:digest(bytes),capturedAt:createdAt(),preset:row.preset};
  report.images.push(item);row.images.push(item);
}
async function open(spec){
  const ctx=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,locale:'zh-CN',offline,serviceWorkers:'block'});
  const page=await ctx.newPage();page.setDefaultTimeout(15000);
  page.on('pageerror',e=>report.errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')report.errors.push(m.text());});
  page.on('request',r=>{if(/^https?:/.test(r.url())&&(!site||!r.url().startsWith(site.origin+'/')))report.externalRequests.push(r.url());});
  const openedAt=createdAt();
  await page.goto(offline?pathToFileURL(path.resolve(fixture)).href:site.origin+'/PhysForge/?model=em-lc-rlc-oscillation',{waitUntil:'domcontentloaded'});
  if(offline)await page.locator('[data-preset-id="'+spec.preset+'"]').click();
  else{
    await page.waitForFunction(id=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===id,'em-lc-rlc-oscillation');
    await page.getByTestId('preset-select').selectOption(spec.preset);
  }
  await page.waitForFunction(id=>{const s=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.lcRendered||'null');return s&&s.t===0;},canvasId);
  await expectInputs(page,{mode:spec.mode,...spec.stock});
  const selectedMode=await input(page,'mode');
  const renderedMode=(await frame(page)).state.mode;
  assert.equal(selectedMode,spec.mode,spec.preset+' native mode selector must reflect the real stock-preset selection');
  assert.equal(renderedMode,spec.mode,spec.preset+' rendered LC state must agree with the selector');
  return {ctx,page,openedAt,modeProof:{selection:offline?'clicked actual stock preset button':'selected actual stock preset option',
    selectorValue:selectedMode,renderedValue:renderedMode}};
}
async function openGroup(page){
  const trigger=page.getByTestId('direct-scalar-lc-circuit');
  await trigger.waitFor({state:'visible'});
  const anchor=page.getByTestId('direct-scalar-value-inductanceH');
  if(!(await anchor.isVisible().catch(()=>false)))await trigger.click();
  await anchor.waitFor({state:'visible'});
  return trigger;
}
async function assertReadOnly(page){
  for(const key of taxonomy.O.assertedReadOnly){
    assert.equal(await page.getByTestId('direct-scalar-value-'+key).count(),0,'derived output '+key+' must not be editable');
  }
}
async function applyScalar(page,row,item){
  const trigger=page.getByTestId('direct-scalar-lc-circuit'),editor=page.getByTestId('direct-scalar-value-'+item.key);
  if(!(await editor.isVisible().catch(()=>false))){await trigger.click();await editor.waitFor({state:'visible'});}
  const from=Number(await editor.inputValue());
  if(item.invalid!==undefined){
    await editor.fill(item.invalid);
    assert.equal(await editor.evaluate(e=>e.validity.valid),false,item.key+' rejects out-of-range value');
    row.interactions.push({kind:'native number constraint',key:item.key,from,toAttempt:Number(item.invalid),rejected:true,at:createdAt()});
  }
  await editor.fill(String(item.value));
  const button=editor.locator('xpath=..').getByRole('button',{name:'应用',exact:true});
  await shot(page,row,row.preset+'-before-'+item.key);
  const at=createdAt();await button.click();
  await page.waitForFunction(({id,key,value})=>{
    const c=document.querySelector('[data-testid="'+id+'"]'),s=JSON.parse(c?.dataset.lcRendered||'null');
    const p=document.querySelector('[data-testid="param-slider-'+key+'"]')||document.querySelector('[data-testid="sf-param-'+key+'"]');
    return s?.t===0&&p&&Math.abs(Number(p.value)-value)<1e-9;
  },{id:canvasId,key:item.key,value:item.value});
  await expectInputs(page,{[item.key]:item.value});
  const s=(await frame(page)).state;assert.equal(s.t,0,item.key+' is initial-only');
  row.interactions.push({kind:'object-local numeric edit',key:item.key,from,to:item.value,at,afterAt:createdAt(),initialOnly:true});
  await shot(page,row,row.preset+'-after-'+item.key);
}
async function dragOmega(page,row){
  const before=await frame(page),s=before.state,v=before.view,r=before.rect;
  assert.ok(v&&Number.isFinite(v.scale)&&Number.isFinite(v.offsetX)&&Number.isFinite(v.offsetY),'E09 must expose the rendered camera');
  near(s.driveOmega,4,'detuned stock drive angular frequency',1e-9);
  const track={left:-2.6,right:2.6,y:-2.18};
  const xFor=w=>track.left+(track.right-track.left)*(w-1)/34;
  const ppm=Math.min(v.width,v.height)*.24*v.scale;
  const client=pt=>({x:r.x+(v.width*.45+v.offsetX+pt.x*ppm)*r.width/v.width,
    y:r.y+(v.height*.5+v.offsetY-pt.y*ppm)*r.height/v.height});
  const a=client({x:xFor(4),y:track.y}),b=client({x:xFor(4.2),y:track.y});
  assert.ok(await page.evaluate(({x,y,id})=>document.elementFromPoint(x,y)?.getAttribute('data-testid')===id,{x:a.x,y:a.y,id:canvasId}),
    'frequency thumb must be reached on actual painted canvas, not through panel overlay');
  await page.mouse.move(a.x,a.y);
  await page.waitForFunction(id=>getComputedStyle(document.querySelector('[data-testid="'+id+'"]')).cursor==='pointer',canvasId);
  await shot(page,row,'lc-lossless-detuned-before-frequency-drag');
  const at=createdAt();await page.mouse.down();
  try{
    await page.mouse.move(b.x,b.y,{steps:12});
    await page.waitForFunction(({id,value})=>{
      const s=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.lcRendered||'null');
      const p=document.querySelector('[data-testid="param-slider-driveOmega"]');
      return s?.t===0&&p&&Math.abs(Number(p.value)-value)<1e-9;
    },{id:canvasId,value:4.2});
    await expectInputs(page,{driveOmega:4.2});
    const after=await frame(page);
    for(const key of ['scale','offsetX','offsetY'])near(after.view[key],v[key],'frequency drag preserves camera '+key,1e-8);
    row.interactions.push({kind:'painted frequency-axis pointer drag',key:'driveOmega',from:4,to:4.2,units:'rad/s',
      track:{worldXMin:track.left,worldXMax:track.right,worldY:track.y,min:1,max:35,step:.1},at,afterAt:createdAt(),initialOnly:true});
  }finally{await page.mouse.up();}
}
function checkedPeriod(s,label){assert.equal(s.measuredPeriod??null,null,label+' does not invent a period before a measured crossing');}
function free(s,p,t,label){
  const w0=1/Math.sqrt(p.inductanceH*p.capacitanceF),q=p.initialChargeC*Math.cos(w0*t),i=-p.initialChargeC*w0*Math.sin(w0*t);
  near(s.chargeQ,q,label+' q');near(s.currentI,i,label+' i');
  near(s.energyElectricJ,q*q/(2*p.capacitanceF),label+' electric energy');
  near(s.energyMagneticJ,p.inductanceH*i*i/2,label+' magnetic energy');
  near(s.totalEmEnergyJ,p.initialChargeC*p.initialChargeC/(2*p.capacitanceF),label+' total energy');
  near(s.naturalPeriod,2*Math.PI*Math.sqrt(p.inductanceH*p.capacitanceF),label+' natural period');
  near(s.energyResidualJ,0,label+' energy residual',1e-5);near(s.responseKind,0,label+' response kind');
  checkedPeriod(s,label);return {w0,q,i};
}
function resonant(s,p,t,label){
  const L=p.inductanceH,C=p.capacitanceF,Um=p.driveVoltAmpUm,w=p.driveOmega,w0=1/Math.sqrt(L*C);
  near(w,w0,label+' exact resonance frequency',1e-12);
  const env=Um*t/(2*L*w0),q=env*Math.sin(w0*t),i=Um/(2*L*w0)*(Math.sin(w0*t)+w0*t*Math.cos(w0*t));
  near(s.chargeQ,q,label+' resonant q');near(s.currentI,i,label+' resonant i');
  near(s.uDriveV,Um*Math.cos(w*t),label+' source voltage');near(s.responseKind,3,label+' exact lossless resonance classification');
  near(s.naturalPeriod,2*Math.PI*Math.sqrt(L*C),label+' natural period');checkedPeriod(s,label);
  return {w0,q,i,finiteTimeChargeEnvelopeC:env,steadyCurrentPeakClaimed:false};
}
function detuned(s,p,t,label){
  const L=p.inductanceH,C=p.capacitanceF,Um=p.driveVoltAmpUm,w=p.driveOmega,w0=1/Math.sqrt(L*C);
  assert.ok(Math.abs(w-w0)>.1,label+' must remain detuned');
  const A=Um/(L*(w0*w0-w*w)),q=A*(Math.cos(w*t)-Math.cos(w0*t)),i=A*(-w*Math.sin(w*t)+w0*Math.sin(w0*t));
  near(s.chargeQ,q,label+' detuned q');near(s.currentI,i,label+' detuned i');
  near(s.uDriveV,Um*Math.cos(w*t),label+' source voltage');near(s.responseKind,2,label+' lossless detuned classification');
  near(s.naturalPeriod,2*Math.PI*Math.sqrt(L*C),label+' undamped natural period');checkedPeriod(s,label);
  return {w0,amplitudeC:A,q,i,freeComponentDecays:false,referenceCurrentIsNotActualPeak:true};
}
function zero(s,label){
  for(const key of ['chargeQ','currentI','energyElectricJ','energyMagneticJ','totalEmEnergyJ','uDriveV'])near(s[key],0,label+' '+key,1e-8);
  near(s.responseKind,4,label+' zero-excitation classification');checkedPeriod(s,label);
  return {q:0,i:0,electricEnergyJ:0,magneticEnergyJ:0,measuredPeriod:null};
}
function oracle(kind,s,p,t,label){
  if(kind==='free')return free(s,p,t,label);
  if(kind==='resonant')return resonant(s,p,t,label);
  if(kind==='detuned')return detuned(s,p,t,label);
  return zero(s,label);
}
async function playPause(page,row,kind,p){
  const play=page.getByTestId(offline?'sf-play-pause':'btn-play-pause').first();
  row.timeline.playStartedAt=createdAt();await play.click();
  await page.waitForFunction(id=>JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.lcRendered||'null')?.t>.05,canvasId);
  await page.getByTestId('direct-scalar-lc-circuit').waitFor({state:'hidden'});
  const running=(await frame(page)).state;oracle(kind,running,p,running.t,row.preset+' running');
  await play.click();
  const times=await page.evaluate(id=>new Promise(resolve=>{
    const read=()=>JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.lcRendered||'null')?.t;
    const before=read();setTimeout(()=>resolve({before,after:read()}),140);
  }),canvasId);
  near(times.after,times.before,row.preset+' pause freezes simulation time',1e-10);
  row.timeline.pausedAt=createdAt();const s=(await frame(page)).state;
  oracle(kind,s,p,s.t,row.preset+' paused');row.played={actualTimeS:s.t,oracle:oracle(kind,s,p,s.t,row.preset+' paused receipt'),
    readback:{chargeQ:s.chargeQ,currentI:s.currentI,energyElectricJ:s.energyElectricJ,energyMagneticJ:s.energyMagneticJ,
      totalEmEnergyJ:s.totalEmEnergyJ,uDriveV:s.uDriveV,measuredPeriod:s.measuredPeriod??null}};
  await shot(page,row,row.preset+'-paused');return s;
}
async function reset(page,row,modeValue,kind){
  row.timeline.resetAt=createdAt();
  if(offline)await page.getByRole('button',{name:'复位',exact:true}).click();
  else await page.getByTestId('btn-reset').first().click();
  await page.waitForFunction(id=>JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.lcRendered||'null')?.t===0,canvasId);
  const s=(await frame(page)).state;
  const selectedMode=await input(page,'mode');
  assert.equal(selectedMode,modeValue,row.preset+' reset preserves discrete mode selector');
  assert.equal(s.mode,modeValue,row.preset+' reset rendered mode agrees with selector');
  const inputs={};
  for(const key of ['inductanceH','capacitanceF','resistanceR','initialChargeC','driveVoltAmpUm','driveOmega']){
    const field=page.getByTestId(paramId(key));if(await field.count())inputs[key]=Number(await field.inputValue());
  }
  const p={...inputs};
  if(modeValue==='lc-undamped'){
    near(s.chargeQ,p.initialChargeC,row.preset+' reset initial q');
    near(s.currentI,0,row.preset+' reset current');
  }else{
    near(s.chargeQ,0,row.preset+' driven reset q');near(s.currentI,0,row.preset+' driven reset i');
  }
  oracle(kind,s,p,0,row.preset+' reset oracle');checkedPeriod(s,row.preset+' reset');
  await page.getByTestId('direct-scalar-lc-circuit').waitFor({state:'visible'});
  row.reset={inputs,frame:{t:s.t,chargeQ:s.chargeQ,currentI:s.currentI,
    energyElectricJ:s.energyElectricJ,energyMagneticJ:s.energyMagneticJ,measuredPeriod:s.measuredPeriod??null},
    editedInputsRetained:Object.entries(row.inputs).every(([key,value])=>typeof value!=='number'||inputs[key]===undefined||nearValue(inputs[key],value))};
  await shot(page,row,row.preset+'-reset');
  return {state:s,inputs};
}
function nearValue(a,b){return Number.isFinite(a)&&Math.abs(a-b)<=1e-9*Math.max(1,Math.abs(b));}

async function audit(spec){
  const {ctx,page,openedAt,modeProof}=await open(spec);
  const row={preset:spec.preset,mode:spec.mode,modeProof,openedAt,selectedAt:createdAt(),oracleDefinition:spec.oracle,
    inputsBefore:{...spec.stock},interactions:[],images:[],timeline:{}};
  try{
    const initial=(await frame(page)).state;
    row.initialBefore={chargeQ:initial.chargeQ,currentI:initial.currentI,energyElectricJ:initial.energyElectricJ,
      energyMagneticJ:initial.energyMagneticJ,totalEmEnergyJ:initial.totalEmEnergyJ,uDriveV:initial.uDriveV,
      naturalPeriod:initial.naturalPeriod,measuredPeriod:initial.measuredPeriod??null,responseKind:initial.responseKind};
    await shot(page,row,spec.preset+'-stock-before-input');
    await openGroup(page);await assertReadOnly(page);
    if(spec.kind==='detuned')await dragOmega(page,row);
    else for(const item of spec.edits)await applyScalar(page,row,item);
    row.inputs={...spec.inputs};
    await expectInputs(page,spec.inputs);
    const edited=(await frame(page)).state;
    assert.equal(edited.t,0,spec.preset+' direct edits must remain at t=0');
    row.initialAfterEdit={t:edited.t,chargeQ:edited.chargeQ,currentI:edited.currentI,
      energyElectricJ:edited.energyElectricJ,energyMagneticJ:edited.energyMagneticJ,
      totalEmEnergyJ:edited.totalEmEnergyJ,uDriveV:edited.uDriveV,
      naturalPeriod:edited.naturalPeriod,measuredPeriod:edited.measuredPeriod??null,responseKind:edited.responseKind};
    row.initialOracle=oracle(spec.kind,edited,row.inputs,0,spec.preset+' edited initial state');
    row.timeline.beforePlayAt=createdAt();

    if(spec.kind==='zero'){
      row.zeroBaseline={inputs:{...spec.stock},initial:{...row.initialBefore}};
      const paused=await playPause(page,row,'zero',row.inputs);
      row.zeroBaseline.played={actualTimeS:paused.t,output:zero(paused,'true zero-excitation trajectory')};
      await reset(page,row,spec.mode,'zero');
      row.timeline.zeroResetAt=createdAt();
      await applyScalar(page,row,{key:'driveVoltAmpUm',invalid:'22',value:2},);
      row.inputs={...spec.inputs,driveVoltAmpUm:2};
      await expectInputs(page,row.inputs);
      const start=(await frame(page)).state;
      row.zeroPositiveControl={note:'separate positive control; not counted as zero-excitation evidence',
        initial:{chargeQ:start.chargeQ,currentI:start.currentI,uDriveV:start.uDriveV},
        oracle:resonant(start,row.inputs,0,'nonzero-drive positive control at t=0')};
      const p=await playPause(page,row,'resonant',row.inputs);
      row.zeroPositiveControl.played={actualTimeS:p.t,readback:{chargeQ:p.chargeQ,currentI:p.currentI,uDriveV:p.uDriveV}};
      await reset(page,row,spec.mode,'resonant');
    }else{
      await playPause(page,row,spec.kind,row.inputs);
      const afterReset=await reset(page,row,spec.mode,spec.kind);
      row.resetInputs=afterReset.inputs;
    }
    row.status='PASS_SCOPED';return row;
  }finally{await ctx.close();}
}

try{
  for(const spec of cases)report.rows.push(await audit(spec));
  assert.equal(report.rows.length,4);
  assert.deepEqual(report.rows.map(r=>r.preset),cases.map(c=>c.preset));
  assert.ok(report.rows.every(r=>r.status==='PASS_SCOPED'));
  assert.deepEqual(report.errors,[]);assert.deepEqual(report.externalRequests,[]);
  report.status='PASS_SCOPED';
}catch(e){report.status='FAIL';report.error=String(e.stack??e);throw e;}
finally{
  report.finishedAt=createdAt();fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));
  await browser.close();if(site)await new Promise(resolve=>site.server.close(resolve));
}
console.log('E09 ideal-LC stock direct input and analytic browser audit: '+report.status+' (not strict model signoff)');
