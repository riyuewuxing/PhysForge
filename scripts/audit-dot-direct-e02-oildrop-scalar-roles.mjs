#!/usr/bin/env node
/**
 * E02 educational oil-drop local-scalar role gate. This is deliberately limited
 * to the authored ideal classroom preset; it tests the actual oil-drop chip,
 * integer charge/mass/effective-damping inputs, then one real single-step against
 * an independent closed-form solution of the model's declared linear ODE.
 *
 * Requires existing public Web dist and exact disconnected single-file HTML:
 *   node scripts/audit-dot-direct-e02-oildrop-scalar-roles.mjs --offline-html=/path/e02.html
 * No build, Actions, real apparatus, fluid characterization, local device or S03.
 */
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const MODEL='em-capacitor-millikan';
const PRESET='millikan-oil-drop-balance';
const PINNED_PRODUCT='6a5d9cc080f3577607ca8c8d2a54674a6f382850';
const EXPECTED_BLOBS={
  'simulations/em-capacitor-millikan/engine.ts':'92991b2a04611bb118386790b1765b791fcd8434',
  'simulations/em-capacitor-millikan/plugin.ts':'7629f64ef56b6c82073514a016fdafd58e8e5b7a',
  'simulations/em-capacitor-millikan/presets.ts':'c81b4acb19f6079abab95e881b2b390191ae1575',
  'apps/web/src/components/DirectScalarControls.tsx':'ecaa74fd710cc2bfd2ca9d33a8425302ed532eb8',
  'apps/singlefile-exporter/src/SingleFileApp.tsx':'23dd31d02d0ba8a9c9064e4dd8475c1b647195f3'
};
const EPS0=8.8541878128e-12;
const E=1.602176634e-19;
const G=9.8;
const AREA0=.04;
const M0=2*E*10000/G;
const M_PER_M=70;
const DENSITY=.24;
const ARGS=Object.fromEntries(process.argv.slice(2).filter(x=>x.startsWith('--')).map(x=>{
  const k=x.slice(2).split('=',1)[0];return[k,x.includes('=')?x.slice(x.indexOf('=')+1):'true'];
}));
if(ARGS.help==='true'){
  console.log('Required --offline-html=/absolute/path/e02.html; optional --web-origin=http://127.0.0.1:4173, --out=..., --retry-mass-drag-only=true. Existing public build only; retry flag skips the already-passed charge edit and uses exact stock n=2.');
  process.exit(0);
}
if(!ARGS['offline-html'])throw new Error('Missing --offline-html; disconnected file-origin verification is mandatory.');
const HTML=path.resolve(ARGS['offline-html']);
if(!fs.existsSync(HTML)||!fs.statSync(HTML).isFile())throw new Error('Standalone HTML missing: '+HTML);
const OUT=path.resolve(ARGS.out||'artifacts/dot-direct-e02-oildrop-scalar-roles');
fs.mkdirSync(OUT,{recursive:true});
const STOCK={
  switchMode:'closed-const-u',groundMode:'bottom',sourceVoltageU0:200,
  distanceMm:20,refDistanceMm:20,areaRatioS:1,refAreaRatioS:1,
  dielectricEr:1,refDielectricEr:1,probeFracP:.5,dropStartFrac:.5,
  oilDropEnabled:true,dropChargeSteps:2,dropMassScale:1,stokesDrag:6
};
const EDITS=[
  {key:'dropChargeSteps',value:3,min:'0',max:'5',step:'1',label:'油滴多余电子数 n（q=−ne）',unit:''},
  {key:'dropMassScale',value:1.2,min:'0.5',max:'2.5',step:'0.1',label:'油滴质量比 m/m₀',unit:''},
  {key:'stokesDrag',value:5,min:'0',max:'12',step:'1',label:'线性阻尼率 β',unit:'s⁻¹'}
];
const RETRY_MASS_DRAG_ONLY=ARGS['retry-mass-drag-only']==='true';
const ACTIVE_EDITS=RETRY_MASS_DRAG_ONLY?EDITS.filter(e=>e.key==='dropMassScale'||e.key==='stokesDrag'):EDITS;
const SOURCE_FILES=[
 'simulations/em-capacitor-millikan/PHYSICS_SPEC.md',
 'simulations/em-capacitor-millikan/engine.ts',
 'simulations/em-capacitor-millikan/plugin.ts',
 'simulations/em-capacitor-millikan/presets.ts',
 'apps/web/src/components/DirectScalarControls.tsx',
 'apps/web/src/components/SimulationStage.tsx',
 'apps/singlefile-exporter/src/SingleFileApp.tsx',
 'scripts/audit-dot-direct-e02-oildrop-scalar-roles.mjs'
];
const report={
 schema:'physforge.dot-direct.e02-oildrop-scalar-roles.v1',
 mission:RETRY_MASS_DRAG_ONLY?'Retry only oil-drop mass-scale and damping controls, retaining exact stock n=2; one measured single-step checks the exact linear-drag classroom ODE.':'One ideal textbook Millikan-balance preset, actual local n/m/β controls plus one measured single-step against the exact linear-drag classroom ODE.',
 model:MODEL,preset:PRESET,
 safetyBoundary:[
  'This is an ideal educational model, not a real oil drop, vacuum chamber, high-voltage apparatus or laboratory procedure.',
  'Charge is an integer multiple of e; mass is a scale of the authored teaching calibration; β is an effective linear-damping rate, not measured fluid viscosity or a real-droplet Stokes-law inference.',
  'The model intentionally omits buoyancy, Brownian motion, radius/viscosity inversion, apparatus response and a complete measurement history.'
 ],
 scope:[
  RETRY_MASS_DRAG_ONLY?'Retry only massScale=1→1.2 and β=6→5 through the actual oilDrop-bound local scalar group; charge edit is NOT_RUN and the authored stock n=2 is retained. Confirm native input persistence, derived mass readback, and t=0 invariants.':'At t=0, use the actual visible oilDrop-bound local scalar group to edit n=2→3, massScale=1→1.2 and β=6→5; verify exact UI schema labels/units/ranges/steps, parameter sync, and initial-only physics readback after every edit.',
  RETRY_MASS_DRAG_ONLY?'Activate the real authored Single Step control once at stock n=2; independently recompute capacitor field, charge, calibrated mass, signed forces, effective linear drag, acceleration, terminal-speed prediction, height and velocity from the closed-form ODE at the actually observed t.':'After all three edits, activate the real authored Single Step control once; independently recompute capacitor field, integer charge, calibrated teaching mass, signed forces, effective linear drag, acceleration, terminal-speed prediction, height and velocity from the closed-form ODE at the actually observed t.'
 ],
 exclusions:[
  'No alternate presets or D-mode switch/topology; no electrode/camera edits, second gesture, presentation matrix or full-model/A–G acceptance.',
  'No actual fluid, laboratory apparatus, device, high-voltage operational setting, physical touchscreen, other browser engine, hardware, or real-world charge/mass claim.',
  'No build, workflow/Actions invocation or product edit; S03 is excluded.'
 ],
 fixture:{stock:STOCK,edits:ACTIVE_EDITS,chargeEdit:RETRY_MASS_DRAG_ONLY?{status:'NOT_RUN',reason:'Retry-only mode preserves authored stock n=2; no charge edit is repeated.'}:{status:'IN_SCOPE',from:2,to:3},simulationAction:'one actual authored Single Step (4×FIXED_DT); solve at measured render time, not assumed time'},
 provenance:{pinnedProductBase:PINNED_PRODUCT,head:null,productBuildSha:process.env.PHYSFORGE_BUILD_SHA||null,productSourceSha:process.env.PHYSFORGE_PRODUCT_SHA||null,githubSha:process.env.GITHUB_SHA||null,sourceBlobs:{},standalone:{path:HTML,bytes:fs.statSync(HTML).size,sha256:null},webOrigin:ARGS['web-origin']||'existing public Web dist via visual-audit.mjs'},
 environments:{},crossHost:{},status:'HOLD',completedAt:null
};

function git(a){try{return execFileSync('git',a,{encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim();}catch{return null;}}
function hash(bytes){return createHash('sha256').update(bytes).digest('hex');}
function fileInfo(f){const b=fs.readFileSync(f);return{path:f,bytes:b.length,sha256:hash(b)};}
function must(ok,msg,details){if(!ok)throw new Error(msg+(details===undefined?'':': '+JSON.stringify(details)));}
function close(label,a,b,tol=2e-8){must(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=tol*Math.max(1,Math.abs(a),Math.abs(b)),label,{actual:a,expected:b,tolerance:tol});}
function shown(label,a,b){must(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=.00051,label+' visible value mismatch',{actual:a,expected:b});}
function parse(raw,label){must(raw,'Missing '+label);try{return JSON.parse(raw);}catch(e){throw Error('Invalid '+label+': '+String(e));}}
function canvas(page,host){return page.getByTestId(host==='file'?'sf-canvas':'simulation-canvas');}
async function snap(page,host){
  const c=canvas(page,host),[raw,view,box]=await Promise.all([c.getAttribute('data-capacitor-rendered'),c.getAttribute('data-capacitor-view'),c.boundingBox()]);
  const state=parse(raw,'capacitorRendered'),camera=parse(view,'capacitorView');
  must(box&&camera.width>0&&camera.height>0&&camera.scale>0,'missing measured viewport',{box,camera});
  return{state,camera,box};
}
function capMetrics(p){
  const d=p.distanceMm*.001,area=AREA0*p.areaRatioS,c=EPS0*p.dielectricEr*area/d;
  const u=p.sourceVoltageU0,qPlate=c*u,ey=-u/d;
  const phiBottom=p.groundMode==='bottom'?0:p.groundMode==='top'?-u:-u/2;
  return{d,area,c,u,qPlate,ey,phiBottom,phiTop:phiBottom+u,phiP:phiBottom+u*p.probeFracP};
}
function physicalOracle(p,t=0){
  const cm=capMetrics(p),n=Math.round(p.dropChargeSteps),q=n===0?0:-n*E,m=M0*p.dropMassScale,beta=p.stokesDrag;
  const force=q*cm.ey,weight=m*G,a0=force/m-G;
  const y0=p.dropStartFrac*cm.d;
  let v,y;
  if(beta===0){v=a0*t;y=y0+.5*a0*t*t;}
  else{
    const ex=Math.exp(-beta*t),oneMinus=-Math.expm1(-beta*t);
    v=a0/beta*oneMinus;
    y=y0+a0/beta*(t-oneMinus/beta);
  }
  const drag=-m*beta*v,acceleration=(force-weight+drag)/m;
  return{
    capacitancePF:cm.c*1e12,chargeNC:cm.qPlate*1e9,voltageV:cm.u,fieldEy:cm.ey,
    phiPV:cm.phiP,phiBottomV:cm.phiBottom,phiTopV:cm.phiTop,storedEnergyUJ:.5*cm.c*cm.u*cm.u*1e6,
    dropChargeSteps:n,dropChargeC:q,dropMassKg:m,dropElectricForceN:force,dropWeightN:weight,
    dropDragForceN:drag,dropAcceleration:acceleration,terminalVelocityMmS:beta>0?(a0/beta)*1e3:undefined,
    dropHeightMm:y*1e3,dropVyMmS:v*1e3,dropYFrac:y/cm.d
  };
}
function checkFrame(s,o,label){
  for(const k of ['capacitancePF','chargeNC','voltageV','fieldEy','phiPV','phiBottomV','phiTopV','storedEnergyUJ',
    'dropChargeSteps','dropChargeC','dropMassKg','dropElectricForceN','dropWeightN','dropDragForceN',
    'dropAcceleration','dropHeightMm','dropVyMmS'])close(label+' '+k,s[k],o[k],3e-7);
  if(o.terminalVelocityMmS!==undefined)close(label+' terminal velocity prediction',s.terminalVelocityMmS,o.terminalVelocityMmS,3e-7);
  close(label+' time',s.t,o.t??s.t,3e-7);
}
function paramSnapshot(s){return Object.fromEntries(Object.keys(STOCK).map(k=>[k,s[k]]));}
function assertSameExcept(before,after,key,label){
  for(const k of Object.keys(STOCK))if(k!==key)must(Object.is(before[k],after[k]),label+' altered unrelated parameter '+k,{before:before[k],after:after[k]});
  must(after.t===0,label+' advanced the physical clock before explicit Single Step',{t:after.t});
  must(after.oilDropEnabled===true,label+' disabled the authorized classroom drop');
}
async function sameCamera(a,b,label){
  for(const k of ['width','height','scale','offsetX','offsetY'])must(Object.is(a[k],b[k]),label+' changed camera '+k,{before:a[k],after:b[k]});
}
async function panel(page,host){
  if(host==='file'){
    const p=page.getByTestId('sf-parameter-panel');
    if(await p.getAttribute('hidden')!==null){const b=page.getByTestId('sf-toggle-parameters');must(await b.count()===1,'standalone panel toggle absent');await b.click();}
    await page.waitForFunction(()=>{const p=document.querySelector('[data-testid="sf-parameter-panel"]');return p&&!p.hidden;});
  }else must(await page.getByTestId('right-control-panel').isVisible(),'Web parameter panel not visible');
}
async function selectStock(page,host){
  await panel(page,host);
  if(host==='file'){
    const b=page.locator('[data-testid="sf-preset-list"] [data-preset-id="'+PRESET+'"]');
    must(await b.count()===1,'exact file preset control absent');await b.click();
  }else{
    const selector=page.getByTestId('preset-select');must(await selector.count()===1,'exact Web preset selector absent');await selector.selectOption(PRESET,{force:true});
  }
  const id=host==='file'?'sf-canvas':'simulation-canvas';
  try{
    // capacitorRendered exposes n but not source params dropMassScale or
    // stokesDrag. Wait only on declared telemetry, then verify the omitted
    // authored inputs in the actual native parameter panel.
    await page.waitForFunction(({id,p})=>{
      const c=document.querySelector('[data-testid="'+id+'"]');
      let s;try{s=JSON.parse(c?.getAttribute('data-capacitor-rendered')||'null');}catch{return false;}
      return s&&s.t===0&&s.oilDropEnabled===true&&s.switchMode===p.switchMode
        &&s.sourceVoltageU0===p.sourceVoltageU0&&s.distanceMm===p.distanceMm
        &&s.dropChargeSteps===p.dropChargeSteps;
    },{id,p:STOCK},{timeout:12000});
  }catch(e){
    const observed=await snap(page,host).catch(err=>({error:String(err)}));
    const ui={};
    for(const key of ['dropStartFrac','dropChargeSteps','dropMassScale','stokesDrag']){
      try{ui[key]=await actualInput(page,host,key);}catch(err){ui[key]={error:String(err)};}
    }
    throw Error('Exact authored oil-drop preset telemetry did not converge; explicit observed fixture diagnostics attached: '+JSON.stringify({host,preset:PRESET,expected:{switchMode:STOCK.switchMode,sourceVoltageU0:STOCK.sourceVoltageU0,distanceMm:STOCK.distanceMm,oilDropEnabled:STOCK.oilDropEnabled,dropChargeSteps:STOCK.dropChargeSteps},observed,visibleParameterInputs:ui,waitFailure:String(e)}));
  }
  const measured=await snap(page,host);
  const expectedTelemetry={t:0,oilDropEnabled:true,switchMode:STOCK.switchMode,
    sourceVoltageU0:STOCK.sourceVoltageU0,distanceMm:STOCK.distanceMm,dropChargeSteps:STOCK.dropChargeSteps};
  for(const [key,value] of Object.entries(expectedTelemetry))
    must(Object.is(measured.state[key],value),'selected safe stock telemetry mismatch '+key,{host,preset:PRESET,expected:value,actual:measured.state[key],rendered:measured.state});
  const uiParams={};
  for(const key of ['dropStartFrac','dropChargeSteps','dropMassScale','stokesDrag']){
    uiParams[key]=await actualInput(page,host,key);
    close('authored preset parameter '+key,uiParams[key],STOCK[key],1e-12);
  }
  return{selectedPresetControl:host==='file'?'exact data-preset-id '+PRESET:'exact preset-select option '+PRESET,
    expectedTelemetry,observedTelemetry:measured.state,actualVisibleParameterInputs:uiParams};
}
async function image(page,host,name){
  const f=path.join(OUT,host+'-'+name+'.png'),b=await page.screenshot({path:f,fullPage:true});
  return{path:f,bytes:b.length,sha256:hash(b)};
}
async function actualInput(page,host,key){
  const id=(host==='file'?'sf-param-':'param-slider-')+key,e=page.getByTestId(id);
  must(await e.count()===1,'exact parameter input missing',{host,key});return Number(await e.inputValue());
}
async function scalarEdit(page,host,edit,p){
  const before=await snap(page,host),group=page.getByTestId('direct-scalar-millikan-drop-properties');
  must(await group.count()===1&&await group.isVisible(),'oil-drop object-local scalar group unavailable',{visible:await group.isVisible().catch(()=>false)});
  const triggerBox=await group.boundingBox(),canvasBox=before.box;
  must(triggerBox&&triggerBox.x>=canvasBox.x&&triggerBox.y>=canvasBox.y
    &&triggerBox.x+triggerBox.width<=canvasBox.x+canvasBox.width
    &&triggerBox.y+triggerBox.height<=canvasBox.y+canvasBox.height,
    'oil-drop local group is not positioned on the actual model canvas',{triggerBox,canvasBox});
  await group.click();
  must(await group.getAttribute('aria-expanded')==='true','oil-drop local scalar editor did not open');
  const input=page.getByTestId('direct-scalar-value-'+edit.key);
  must(await input.count()===1&&await input.isVisible(),'actual local oil-drop scalar input missing',{key:edit.key});
  const attrs=await input.evaluate(e=>({type:e.type,min:e.min,max:e.max,step:e.step,
    label:e.closest('form')?.querySelector('label')?.textContent?.trim()||''}));
  must(attrs.type==='number'&&attrs.min===edit.min&&attrs.max===edit.max&&attrs.step===edit.step,
    'authored scalar domain or quantization differs from contract',{key:edit.key,actual:attrs,expected:edit});
  must(attrs.label===edit.label+(edit.unit?' ('+edit.unit+')':''),'authored parameter label/unit mismatch',{key:edit.key,actual:attrs.label,expected:edit.label+(edit.unit?' ('+edit.unit+')':'')});
  await input.fill(String(edit.value));
  const form=input.locator('xpath=ancestor::form[1]');must(await form.count()===1,'local scalar form missing',{key:edit.key});
  await form.locator('button[type="submit"]').click();
  const id=host==='file'?'sf-canvas':'simulation-canvas';
  const p2={...p,[edit.key]:edit.value};
  const o=physicalOracle(p2,0);o.t=0;
  const nativeInputId=(host==='file'?'sf-param-':'param-slider-')+edit.key;
  await page.waitForFunction(({id,nativeInputId,key,value,expectedMassKg})=>{
    const canvas=document.querySelector('[data-testid="'+id+'"]');
    let s;try{s=JSON.parse(canvas?.getAttribute('data-capacitor-rendered')||'null');}catch{return false;}
    const input=document.querySelector('[data-testid="'+nativeInputId+'"]');
    // The authored source parameters massScale and β are not serialized in the
    // model's canvas dataset. Confirm the actual parameter panel's controlled
    // native input; for mass also require derived mass, while β's physical
    // effect is disambiguated by the following real transient step.
    if(!input||Number(input.value)!==value||!s||s.t!==0||s.oilDropEnabled!==true)return false;
    if(key==='dropChargeSteps')return s.dropChargeSteps===value;
    if(key==='dropMassScale')return Number.isFinite(s.dropMassKg)&&Math.abs(s.dropMassKg-expectedMassKg)<=1e-24;
    return Number.isFinite(s.dropMassKg);
  },{id,nativeInputId,key:edit.key,value:edit.value,expectedMassKg:o.dropMassKg},{timeout:12000});
  const after=await snap(page,host);
  assertSameExcept(before.state,after.state,edit.key,'direct local '+edit.key);
  await sameCamera(before.camera,after.camera,'direct local '+edit.key);
  checkFrame(after.state,o,'t=0 after '+edit.key);
  const parameterReadback=await actualInput(page,host,edit.key);
  close('visible native parameter panel synchronization '+edit.key,parameterReadback,edit.value,1e-12);
  const physicalWitness=edit.key==='dropChargeSteps'
    ?{kind:'serialized integer charge readback',dropChargeSteps:after.state.dropChargeSteps,dropChargeC:after.state.dropChargeC}
    :edit.key==='dropMassScale'
      ?{kind:'native parameter input plus derived mass',nativeInput:parameterReadback,dropMassKg:after.state.dropMassKg,expectedMassKg:o.dropMassKg}
      :{kind:'native parameter input; β itself is intentionally absent from canvas source-param payload. At stock n=2, t=0 drag force is exactly zero; the following real step independently distinguishes damping in the ODE.',nativeInput:parameterReadback,zeroTimeDragForceN:after.state.dropDragForceN};
  return{status:'PASS',key:edit.key,value:edit.value,group:'millikan-drop-properties',inputSchema:attrs,
    buttonRect:triggerBox,canvasRect:canvasBox,before:before.state,after:after.state,oracle:o,physicalWitness,
    cameraBefore:before.camera,cameraAfter:after.camera,screenshot:await image(page,host,edit.key+'-local-input')};
}
async function visibleDropReadouts(page,host,state,oracle){
  const section=page.getByTestId(host==='file'?'sf-capacitor-readouts':'capacitor-readouts');
  const count=await section.count();
  const visible=count===1&&await section.isVisible();
  const text=visible?(await section.innerText()).trim():null;
  // The model-native rendered payload is authoritative for numeric channels; the
  // teaching panel is additionally preserved as real visible UI evidence.
  must(visible,'E02 model-owned readout panel is not visible',{host,count});
  return{selector:host==='file'?'sf-capacitor-readouts':'capacitor-readouts',visible,text,
    renderedDropHeightMm:state.dropHeightMm,renderedDropVyMmS:state.dropVyMmS,
    renderedDropAcceleration:state.dropAcceleration,renderedDropChargeSteps:state.dropChargeSteps,
    renderedDropChargeC:state.dropChargeC,renderedDropMassKg:state.dropMassKg,
    oracle:{dropHeightMm:oracle.dropHeightMm,dropVyMmS:oracle.dropVyMmS,dropAcceleration:oracle.dropAcceleration}};
}
async function singleStep(page,host){
  const button=host==='file'?page.getByRole('button',{name:'单步',exact:true}):page.getByTestId('btn-step');
  must(await button.count()===1&&await button.isVisible(),'actual single-step control unavailable',{host,count:await button.count()});
  must(!(await button.isDisabled()),'single-step control disabled for this model',{host});
  await button.click();
  const id=host==='file'?'sf-canvas':'simulation-canvas';
  await page.waitForFunction(id=>{
    const s=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.getAttribute('data-capacitor-rendered')||'null');
    return s&&Number.isFinite(s.t)&&s.t>0;
  },id,{timeout:12000});
  return await snap(page,host);
}
async function auditHost(browser,host,url,allowedOrigin){
  const result={host,url,status:'HOLD',edits:[],errors:{console:[],page:[],http:[],external:[]}};
  const ctx=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',hasTouch:false});
  if(host==='file')await ctx.setOffline(true);
  await ctx.route('**/*',route=>{
    let u;try{u=new URL(route.request().url());}catch{result.errors.external.push(route.request().url());return route.abort();}
    if((u.protocol==='http:'||u.protocol==='https:')&&(host==='file'||u.origin!==allowedOrigin)){
      result.errors.external.push(u.href);return route.abort();
    }
    return route.continue();
  });
  const page=await ctx.newPage();page.setDefaultTimeout(12000);
  page.on('console',m=>{if(m.type()==='error')result.errors.console.push(m.text());});
  page.on('pageerror',e=>result.errors.page.push(e.message));
  page.on('response',r=>{if(r.status()>=400)result.errors.http.push(r.status()+' '+r.url());});
  try{
    await page.goto(url,{waitUntil:'domcontentloaded',timeout:30000});
    const id=host==='file'?'sf-canvas':'simulation-canvas';
    await page.waitForFunction(id=>{const e=document.querySelector('[data-testid="'+id+'"]');return Boolean(e?.getAttribute('data-capacitor-rendered')&&e?.getAttribute('data-capacitor-view'));},id,{timeout:30000});
    if(host==='web')await page.waitForFunction(model=>document.querySelector('[data-testid="app-shell"]')?.getAttribute('data-model-id')===model,MODEL,{timeout:20000});
    const selection=await selectStock(page,host);
    const initial=await snap(page,host);
    must(initial.state.t===0&&initial.state.oilDropEnabled===true,'fixture is not safe, authored, static t=0 oil-drop stock');
    for(const [k,v] of Object.entries(STOCK))if(k in initial.state)must(Object.is(initial.state[k],v),'preset parameter mismatch '+k,{actual:initial.state[k],expected:v});
    const initialOracle=physicalOracle(STOCK,0);initialOracle.t=0;checkFrame(initial.state,initialOracle,host+' stock');
    result.stock={params:STOCK,selectionDiagnostics:selection,readback:initial.state,oracle:initialOracle,screenshot:await image(page,host,'stock')};
    let p={...STOCK};
    for(const edit of ACTIVE_EDITS){
      try{const proof=await scalarEdit(page,host,edit,p);result.edits.push(proof);p={...p,[edit.key]:edit.value};}
      catch(e){result.edits.push({status:'HOLD',key:edit.key,error:String(e.stack||e)});
        const current=await snap(page,host).catch(()=>null);
        if(current?.state)for(const editKey of ['dropChargeSteps','dropMassScale','stokesDrag'])if(editKey in current.state)p[editKey]=current.state[editKey];
      }
    }
    const allInputsApplied=ACTIVE_EDITS.every(e=>result.edits.some(x=>x.key===e.key&&x.status==='PASS'));
    if(allInputsApplied){
      const beforeStep=await snap(page,host);
      must(beforeStep.state.t===0,'single-step baseline no longer starts at t=0',{t:beforeStep.state.t});
      const stepped=await singleStep(page,host);
      const time=stepped.state.t;
      must(time>0&&time<=.025,'one authored Single Step did not produce one short finite physical interval',{time});
      must(stepped.state.terminal===0,'small first-step classroom perturbation unexpectedly contacts a plate',{time,state:stepped.state});
      const oracle=physicalOracle(p,time);oracle.t=time;
      checkFrame(stepped.state,oracle,'actual single-step damped motion');
      must(stepped.state.dropHeightMm>0&&stepped.state.dropHeightMm<p.distanceMm,'first-step droplet escaped capacitor gap',{height:stepped.state.dropHeightMm,d: p.distanceMm});
      const readouts=await visibleDropReadouts(page,host,stepped.state,oracle);
      result.singleStep={status:'PASS',control:host==='file'?'button accessible name 单步':'btn-step',
        observedTimeSeconds:time,physicalOracle:oracle,actual:stepped.state,visibleReadouts:readouts,
        screenshot:await image(page,host,'one-step-analytic-damped-oracle')};
    }else result.singleStep={status:'NOT_RUN',reason:'At least one actual local numeric role did not pass; no substitute model edit used.'};
    const noBrowserErrors=Object.values(result.errors).every(a=>a.length===0);
    result.status=noBrowserErrors&&allInputsApplied&&result.singleStep.status==='PASS'?'SCOPED_PASS':'HOLD';
  }catch(e){result.failure=String(e.stack||e);result.status='HOLD';}
  finally{await ctx.close();}
  return result;
}
let browser=null,server=null,fatal=null;
try{
  report.provenance.head=git(['rev-parse','HEAD']);
  for(const [path,expected] of Object.entries(EXPECTED_BLOBS)){
    const actual=git(['rev-parse','HEAD:'+path]);
    report.provenance.sourceBlobs[path]={expected,actual};
    if(actual!==expected)throw Error('E02 educational product/host source drift from pinned source; aborting without attribution: '+path);
  }
  report.provenance.sourceFiles=SOURCE_FILES.map(path=>({path,blob:git(['rev-parse','HEAD:'+path])}));
  report.provenance.standalone.sha256=hash(fs.readFileSync(HTML));
  const productSha=process.env.PHYSFORGE_PRODUCT_SHA||process.env.GITHUB_SHA||null;
  if(productSha&&report.provenance.head&&productSha!==report.provenance.head)throw Error('Product source pin does not equal the exact tested checkout HEAD.');
  if(process.env.PHYSFORGE_BUILD_SHA&&report.provenance.head&&process.env.PHYSFORGE_BUILD_SHA!==report.provenance.head)throw Error('Web build SHA does not equal the exact tested checkout.');
  if(!ARGS['web-origin']){server=await startDistServer();ARGS['web-origin']=server.origin;}
  const origin=new URL(ARGS['web-origin']);if(!['http:','https:'].includes(origin.protocol))throw Error('--web-origin must be HTTP(S).');
  const web=new URL('/PhysForge/',origin);web.searchParams.set('model',MODEL);web.searchParams.set('audit','direct-e02-oildrop-scalar-roles');
  browser=await launchBrowser();
  report.environments.web=await auditHost(browser,'web',web.href,origin.origin);
  report.environments.file=await auditHost(browser,'file',pathToFileURL(HTML).href,null);
  const pass=Object.values(report.environments).every(h=>h.status==='SCOPED_PASS');
  if(!pass)fatal=Error('E02 oil-drop scalar gate still has per-host holds; inspect the report. No Actions/build was invoked.');
  else report.status='SCOPED_PASS';
  report.crossHost={
    localScalarValues:Object.fromEntries(Object.entries(report.environments).map(([h,e])=>[h,e.edits.filter(x=>x.status==='PASS').map(x=>({key:x.key,value:x.value}))])),
    observedSingleStepTime:Object.fromEntries(Object.entries(report.environments).map(([h,e])=>[h,e.singleStep?.observedTimeSeconds??null])),
    solutionDifference:Object.fromEntries(Object.entries(report.environments).map(([h,e])=>[h,e.singleStep?.actual&&e.singleStep?.physicalOracle?{
      positionMm:e.singleStep.actual.dropHeightMm-e.singleStep.physicalOracle.dropHeightMm,
      velocityMmS:e.singleStep.actual.dropVyMmS-e.singleStep.physicalOracle.dropVyMmS}:null]))
  };
}catch(e){fatal=e;report.status='HOLD';report.failure=String(e.stack||e);}
finally{
  report.completedAt=new Date().toISOString();
  report.outputs=fs.readdirSync(OUT).filter(n=>n.endsWith('.png')).map(n=>fileInfo(path.join(OUT,n)));
  const f=path.join(OUT,'direct-e02-oildrop-scalar-roles.json');
  fs.writeFileSync(f,JSON.stringify(report,null,2));report.receipt={path:f,...fileInfo(f)};
  console.log(JSON.stringify(report,null,2));
  if(browser)await browser.close();
  if(server?.server)await new Promise(r=>server.server.close(r));
}
if(fatal)process.exitCode=1;
