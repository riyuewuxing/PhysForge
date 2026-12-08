#!/usr/bin/env node
/**
 * E02-only mode/reference delta: native switchMode and groundMode controls in
 * actual Web and disconnected SingleFile hosts, with an independent textbook
 * capacitor oracle. Compact 1280x720 control visibility is measured only;
 * full app-presentation acceptance is explicitly out of scope.
 *
 * Requires an existing public Web dist plus its exact offline HTML export:
 *   node scripts/audit-dot-direct-e02-mode-reference-roles.mjs --offline-html=/absolute/path/e02.html
 * No build, Actions, product edits, electrical apparatus, or oil-drop motion.
 */
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const MODEL='em-capacitor-millikan';
const PRESET='closed-switch-const-u';
const PRODUCT_PIN='6a5d9cc080f3577607ca8c8d2a54674a6f382850';
const EXPECTED_BLOBS={
  'simulations/em-capacitor-millikan/PHYSICS_SPEC.md':'c7177aaf02b46149e5548b956aaada1ecd41e9f0',
  'simulations/em-capacitor-millikan/engine.ts':'92991b2a04611bb118386790b1765b791fcd8434',
  'simulations/em-capacitor-millikan/plugin.ts':'7629f64ef56b6c82073514a016fdafd58e8e5b7a',
  'simulations/em-capacitor-millikan/presets.ts':'c81b4acb19f6079abab95e881b2b390191ae1575',
  'apps/web/src/components/RightControlPanel.tsx':'efac3d0d7d139e90e03513148dd24e8ec9439a62',
  'apps/web/src/components/SimulationStage.tsx':'f1f7df16aabd1a8d5e8d9f0312f275704ad9a815',
  'apps/web/src/App.tsx':'474fb402dd40d8d87cb23c1f59dbfb0173e62480',
  'apps/singlefile-exporter/src/SingleFileApp.tsx':'23dd31d02d0ba8a9c9064e4dd8475c1b647195f3'
};
const SOURCE_FILES=[
  'docs/final-parallel/direct-manipulation-dot/MISSION.md',
  'docs/final-parallel/direct-manipulation-dot/HANDOFF.md',
  'docs/final-parallel/direct-manipulation-dot/RECEIPT_R262_E02_X02_RETRY_ONLY.md',
  'docs/final-parallel/direct-manipulation-dot/RECEIPT_R267_W02_FILE_E02_STOCK_HOLD.md',
  'docs/final-parallel/direct-manipulation-dot/RECEIPT_R273_E02_CHARGE_AND_X02_RETRY.md',
  ...Object.keys(EXPECTED_BLOBS),
  'scripts/audit-dot-direct-e02-mode-reference-roles.mjs'
];
const EPS0=8.8541878128e-12;
const BASE_AREA_M2=.04;
const ARGS=Object.fromEntries(process.argv.slice(2).filter(x=>x.startsWith('--')).map(x=>{
  const k=x.slice(2).split('=',1)[0];return[k,x.includes('=')?x.slice(x.indexOf('=')+1):'true'];
}));
if(ARGS.help==='true'){
  console.log('Requires --offline-html=/absolute/path/e02.html; optional --web-origin=http://127.0.0.1:4173 and --out=... . Audits real native switchMode/groundMode selectors on Web and file://, compact 1280x720 only.');
  process.exit(0);
}
if(!ARGS['offline-html'])throw new Error('Missing --offline-html; disconnected file-origin verification is mandatory.');
const HTML=path.resolve(ARGS['offline-html']);
if(!fs.existsSync(HTML)||!fs.statSync(HTML).isFile())throw new Error('Standalone HTML missing: '+HTML);
const OUT=path.resolve(ARGS.out||'artifacts/dot-direct-e02-mode-reference-roles');
fs.mkdirSync(OUT,{recursive:true});
const VIEWPORT={width:1280,height:720};
const STOCK={
  switchMode:'closed-const-u',groundMode:'bottom',sourceVoltageU0:200,
  distanceMm:16,refDistanceMm:20,areaRatioS:.85,refAreaRatioS:1,
  dielectricEr:2.5,refDielectricEr:1,probeFracP:.5,oilDropEnabled:false,
  dropChargeSteps:2,dropMassScale:1,stokesDrag:4
};
const MODE_OPTIONS={
  switchMode:['open-const-q','closed-const-u'],
  groundMode:['bottom','top','none']
};
const LABELS={switchMode:'比较实验模式',groundMode:'极板接地位置'};
const PARAMETER_KEYS=['sourceVoltageU0','distanceMm','areaRatioS','dielectricEr','probeFracP'];
const REFERENCE_KEYS=['refDistanceMm','refAreaRatioS','refDielectricEr'];
const report={
  schema:'physforge.dot-direct.e02-mode-reference-roles.v1',
  mission:'Measure genuine native mode/ground controls, distinguish held charge from held voltage and test reference inputs against an independent electrostatic oracle.',
  scope:[
    'One authentic authored closed-switch-const-u stock: verify initial closed C/Q/U, use the actual Web and standalone native switchMode selects closed→open→closed, and independently check reference capacitance/charge and held-Q versus held-U behavior.',
    'Use the actual groundMode native select for bottom→top→none→bottom; verify absolute-potential zero changes while C, Q, U, field, energy remain invariant.',
    'Compact normal-app control visibility only at 1280×720; full-screen/app-presentation mode is NOT_RUN and no UI is modified.'
  ],
  boundaries:[
    'No oilDropEnabled toggle or oil-drop dynamics: this fixture is an ordinary capacitor comparison, oilDropEnabled remains false.',
    'No preset shortcut substitutes for a real native mode control. The pinned standalone source renders visible native selects; if the runtime lacks them, report HOLD instead of faking a mode change.',
    'No continuous simulation, direct electric output edits, touch-hardware claim, scientific apparatus, high-voltage lab procedure, product/UI/workflow edits, Actions, full E02 acceptance, or formal ledger change.'
  ],
  reusedEvidence:[
    {source:'RECEIPT_R262_E02_X02_RETRY_ONLY.md',status:'Reused without replay',detail:'Prior U0 and hidden-layer local interaction evidence.'},
    {source:'RECEIPT_R273_E02_CHARGE_AND_X02_RETRY.md and parent-confirmed R275',status:'Reused without replay',detail:'Oil-drop numeric roles and one-step physics are outside this mode/reference-only delta.'},
    {source:'RECEIPT_R267_W02_FILE_E02_STOCK_HOLD.md',status:'Context only',detail:'R267 E02 was a fixture-selection HOLD; this audit verifies the exact E02 preset selection and modes directly.'}
  ],
  model:MODEL,preset:PRESET,productPin:PRODUCT_PIN,
  compactViewport:VIEWPORT,
  environments:{},crossHost:{},status:'HOLD',completedAt:null,
  provenance:{
    head:null,productBuildSha:process.env.PHYSFORGE_BUILD_SHA||null,
    productSourceSha:process.env.PHYSFORGE_PRODUCT_SHA||null,
    githubSha:process.env.GITHUB_SHA||null,
    expectedSourceBlobs:{},sourceFiles:[],
    offlineHtml:{path:HTML,bytes:fs.statSync(HTML).size,sha256:null},
    webOrigin:ARGS['web-origin']||'existing public Web dist via visual-audit.mjs'
  }
};
function git(args){try{return execFileSync('git',args,{encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim();}catch{return null;}}
function sha(bytes){return createHash('sha256').update(bytes).digest('hex');}
function fileInfo(file){const bytes=fs.readFileSync(file);return{path:file,bytes:bytes.length,sha256:sha(bytes)};}
function must(ok,message,details){if(!ok)throw Error(message+(details===undefined?'':': '+JSON.stringify(details)));}
function close(label,actual,expected,tol=3e-8){
  must(Number.isFinite(actual)&&Number.isFinite(expected)&&Math.abs(actual-expected)<=tol*Math.max(1,Math.abs(actual),Math.abs(expected)),
    label,{actual,expected,tolerance:tol});
}
function parse(raw,label){must(raw,'Missing '+label);try{return JSON.parse(raw);}catch(e){throw Error('Invalid '+label+': '+String(e));}}
function canvas(page,host){return page.getByTestId(host==='file'?'sf-canvas':'simulation-canvas');}
async function snapshot(page,host){
  const c=canvas(page,host),[raw,view]=await Promise.all([
    c.getAttribute('data-capacitor-rendered'),c.getAttribute('data-capacitor-view')
  ]);
  return{state:parse(raw,'capacitorRendered'),view:parse(view,'capacitorView')};
}
function metrics(p){
  const d=Math.max(.002,p.distanceMm*.001);
  const er=Math.max(1,p.dielectricEr);
  const area=BASE_AREA_M2*Math.max(.05,p.areaRatioS);
  const c=EPS0*er*area/d;
  const refD=Math.max(.002,p.refDistanceMm*.001);
  const refC=EPS0*Math.max(1,p.refDielectricEr)*Math.max(.05,p.refAreaRatioS)*BASE_AREA_M2/refD;
  const refQ=refC*p.sourceVoltageU0;
  const q=p.switchMode==='open-const-q'?refQ:c*p.sourceVoltageU0;
  const u=p.switchMode==='open-const-q'?q/c:p.sourceVoltageU0;
  const fieldEy=u===0?0:-u/d;
  const phiBottom=p.groundMode==='bottom'?0:p.groundMode==='top'?-u:-u/2;
  const phiTop=phiBottom+u;
  const f=Math.max(0,Math.min(1,p.probeFracP));
  const phiP=phiBottom+u*f;
  return{d,area,c,refC,refQ,q,u,fieldEy,phiBottom,phiTop,phiP,energy:.5*c*u*u};
}
function checkFrame(s,p,label){
  const m=metrics(p);
  must(s.t===0,label+' did not remain at exact initial time',{t:s.t});
  must(s.switchMode===p.switchMode&&s.groundMode===p.groundMode,label+' mode readback mismatch',
    {actual:{switchMode:s.switchMode,groundMode:s.groundMode},expected:{switchMode:p.switchMode,groundMode:p.groundMode}});
  must(s.oilDropEnabled===false,label+' ordinary capacitor fixture unexpectedly enabled oil drop');
  close(label+' C (pF)',s.capacitancePF,m.c*1e12);
  close(label+' Q (nC)',s.chargeNC,m.q*1e9);
  close(label+' U (V)',s.voltageV,m.u);
  close(label+' signed Ey (V/m)',s.fieldEy,m.fieldEy);
  close(label+' φbottom (V)',s.phiBottomV,m.phiBottom);
  close(label+' φtop (V)',s.phiTopV,m.phiTop);
  close(label+' φP (V)',s.phiPV,m.phiP);
  close(label+' energy (µJ)',s.storedEnergyUJ,m.energy*1e6);
  if(p.switchMode==='open-const-q'){
    must(Object.hasOwn(s,'referenceChargeNC'),label+' omitted reference-charge readback in open mode');
    close(label+' Qref (nC)',s.referenceChargeNC,m.refQ*1e9);
  }else must(!Object.hasOwn(s,'referenceChargeNC'),label+' retained a stale Qref channel after returning to closed mode');
  return m;
}
async function ensurePanel(page,host){
  if(host==='file'){
    const panel=page.getByTestId('sf-parameter-panel');
    if(await panel.getAttribute('hidden')!==null){
      const toggle=page.getByTestId('sf-toggle-parameters');
      must(await toggle.count()===1,'standalone parameter-panel toggle absent');
      await toggle.click();
    }
    await page.waitForFunction(()=>{const p=document.querySelector('[data-testid="sf-parameter-panel"]');return p&&!p.hidden;},{timeout:10000});
  }else{
    const panel=page.getByTestId('right-control-panel');
    if(!(await panel.isVisible().catch(()=>false))){
      const toggle=page.getByTestId('btn-tools-parameter-panel');
      must(await toggle.count()===1&&await toggle.isVisible(),'Web parameter-panel toggle absent');
      await toggle.click();
    }
    must(await page.getByTestId('right-control-panel').isVisible(),'Web parameter panel did not open');
  }
}
async function selectPreset(page,host){
  await ensurePanel(page,host);
  if(host==='file'){
    const preset=page.locator('[data-testid="sf-preset-list"] [data-preset-id="'+PRESET+'"]');
    must(await preset.count()===1,'exact authored standalone preset control missing',{preset:PRESET});
    await preset.click();
  }else{
    const select=page.getByTestId('preset-select');
    must(await select.count()===1,'Web preset selector missing');
    await select.selectOption(PRESET);
  }
  const id=host==='file'?'sf-canvas':'simulation-canvas';
  await page.waitForFunction(({id,expected})=>{
    let s;try{s=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.getAttribute('data-capacitor-rendered')||'null');}catch{return false;}
    return s&&s.t===0&&s.oilDropEnabled===false&&s.switchMode===expected.switchMode
      &&s.groundMode===expected.groundMode&&s.sourceVoltageU0===expected.sourceVoltageU0
      &&s.distanceMm===expected.distanceMm&&s.areaRatioS===expected.areaRatioS&&s.dielectricEr===expected.dielectricEr;
  },{id,expected:STOCK},{timeout:12000});
}
async function numberInput(page,host,key){
  const control=page.getByTestId((host==='file'?'sf-param-':'param-slider-')+key);
  must(await control.count()===1,'authored native numeric input absent',{host,key});
  const raw=await control.inputValue(),value=Number(raw);
  must(Number.isFinite(value),'authored numeric input not finite',{host,key,raw});
  return value;
}
async function readParams(page,host,mode,ground,includeReferences=false){
  const p={...STOCK,switchMode:mode,groundMode:ground};
  for(const key of PARAMETER_KEYS)p[key]=await numberInput(page,host,key);
  if(includeReferences)for(const key of REFERENCE_KEYS)p[key]=await numberInput(page,host,key);
  return p;
}
async function findModeControl(page,host,key){
  const expected=MODE_OPTIONS[key];
  let control;
  let visualCaption=null;
  let accessibleName=null;
  if(host==='web'){
    control=page.locator('#param-'+key);
    must(await control.count()===1,'Web native mode select missing',{key,expectedOptions:expected});
    const label=page.locator('label[for="param-'+key+'"]');
    must(await label.count()===1,'Web mode select lost its associated visible label',{key});
    visualCaption=(await label.innerText()).trim();
    accessibleName=visualCaption;
    must(await page.getByLabel(LABELS[key],{exact:true}).count()===1,'Web mode select not accessible by its authored label',{key,label:LABELS[key]});
  }else{
    const all=page.locator('select'),matches=[];
    for(let i=0;i<await all.count();i++){
      const values=await all.nth(i).locator('option').evaluateAll(options=>options.map(o=>o.value));
      if(JSON.stringify(values)===JSON.stringify(expected))matches.push(all.nth(i));
    }
    must(matches.length===1,'Pinned standalone source must expose exactly one native select with this authored option set; do not substitute or fake a preset mode edit',
      {key,expectedOptions:expected,selectCount:await all.count(),exactMatches:matches.length});
    control=matches[0];
    const caption=control.locator('xpath=..').locator('span');
    must(await caption.count()===1,'Standalone native mode select lacks its exact adjacent visible caption',{key});
    visualCaption=(await caption.innerText()).trim();
    must(visualCaption===LABELS[key],'Standalone mode select caption mismatch',{key,actual:visualCaption,expected:LABELS[key]});
    accessibleName=await control.getAttribute('aria-label');
  }
  const values=await control.locator('option').evaluateAll(options=>options.map(o=>o.value));
  must(JSON.stringify(values)===JSON.stringify(expected),'native mode select option values differ from exact plugin schema',{host,key,values,expected});
  const wrapper=control.locator('xpath=..');
  await wrapper.scrollIntoViewIfNeeded();
  must(await control.isVisible(),'native mode select not visible after compact scroll into view',{host,key});
  const rect=await control.boundingBox(),captionLocator=host==='web'?page.locator('label[for="param-'+key+'"]'):control.locator('xpath=..').locator('span');
  const captionRect=await captionLocator.boundingBox();
  must(rect&&captionRect,'native mode select/caption has no rendered CSS rect',{host,key,rect,captionRect});
  const vw=VIEWPORT.width,vh=VIEWPORT.height;
  const inside=r=>r.x>=0&&r.y>=0&&r.x+r.width<=vw+.5&&r.y+r.height<=vh+.5;
  must(inside(rect)&&inside(captionRect),'compact mode control or visible caption is clipped outside the viewport',{host,key,viewport:VIEWPORT,rect,captionRect});
  const overlap=rect.x<captionRect.x+captionRect.width&&rect.x+rect.width>captionRect.x
    &&rect.y<captionRect.y+captionRect.height&&rect.y+rect.height>captionRect.y;
  must(!overlap,'compact native mode label overlaps its actual select',{host,key,rect,captionRect});
  return{control,caption:visualCaption,accessibleName,optionValues:values,rect,captionRect};
}
async function selectMode(page,host,key,value){
  const {control,caption,accessibleName,rect,captionRect}=await findModeControl(page,host,key);
  const before=await control.inputValue();
  const priorState=(await snapshot(page,host)).state;
  must(priorState[key]===before,'native selector and rendered mode are not synchronized before the edit',{host,key,controlValue:before,renderedValue:priorState[key]});
  must(MODE_OPTIONS[key].includes(value),'requested mode not in exact native option set',{key,value});
  await control.evaluate((el,args)=>{
    window.__e02ModeEvents=window.__e02ModeEvents||[];
    el.addEventListener('change',event=>window.__e02ModeEvents.push({
      key:args.key,value:event.target.value,isTrusted:event.isTrusted
    }),{once:true});
  },{key});
  await control.selectOption(value);
  const id=host==='file'?'sf-canvas':'simulation-canvas';
  await page.waitForFunction(({id,key,value})=>{
    let s;try{s=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.getAttribute('data-capacitor-rendered')||'null');}catch{return false;}
    return s&&s.t===0&&s[key]===value;
  },{id,key,value},{timeout:10000});
  const afterControl=await findModeControl(page,host,key);
  const after=await afterControl.control.inputValue();
  must(after===value,'native select value did not persist after React/model rerender',{host,key,before,requested:value,after});
  const events=await page.evaluate(()=>window.__e02ModeEvents||[]);
  must(events.some(e=>e.key===key&&e.value===value),'native input did not emit an actual change event',{host,key,value,events});
  const sample=await snapshot(page,host);
  return{host,key,before,after,caption,accessibleName,event:events.filter(e=>e.key===key).at(-1),
    controlRect:afterControl.rect,captionRect:afterControl.captionRect,rendered:sample.state,
    screenshot:await screenshot(page,host,key+'-'+value)};
}
async function screenshot(page,host,name){
  const file=path.join(OUT,host+'-'+name+'.png');
  const bytes=await page.screenshot({path:file,fullPage:false});
  return{path:file,bytes:bytes.length,sha256:sha(bytes)};
}
async function auditHost(browser,host,url,allowedOrigin){
  const result={host,url,status:'HOLD',preset:{},switchMode:[],groundMode:[],readbacks:[],errors:{console:[],page:[],http:[],external:[]}};
  const context=await browser.newContext({viewport:VIEWPORT,deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',hasTouch:false});
  if(host==='file')await context.setOffline(true);
  await context.route('**/*',route=>{
    let u;try{u=new URL(route.request().url());}catch{result.errors.external.push(route.request().url());return route.abort();}
    if((u.protocol==='http:'||u.protocol==='https:')&&(host==='file'||u.origin!==allowedOrigin)){
      result.errors.external.push(u.href);return route.abort();
    }
    return route.continue();
  });
  const page=await context.newPage();page.setDefaultTimeout(12000);
  page.on('console',m=>{if(m.type()==='error')result.errors.console.push(m.text());});
  page.on('pageerror',e=>result.errors.page.push(e.message));
  page.on('response',r=>{if(r.status()>=400)result.errors.http.push(r.status()+' '+r.url());});
  try{
    await page.goto(url,{waitUntil:'domcontentloaded',timeout:30000});
    const id=host==='file'?'sf-canvas':'simulation-canvas';
    await page.waitForFunction(id=>{
      const e=document.querySelector('[data-testid="'+id+'"]');
      if(!e)return false;
      try{const s=JSON.parse(e.getAttribute('data-capacitor-rendered')||'null');const v=JSON.parse(e.getAttribute('data-capacitor-view')||'null');return Boolean(s&&v&&Number.isFinite(s.t));}catch{return false;}
    },id,{timeout:20000});
    if(host==='web')await page.waitForFunction(model=>document.querySelector('[data-testid="app-shell"]')?.getAttribute('data-model-id')===model,MODEL,{timeout:20000});
    await selectPreset(page,host);
    const initial=await snapshot(page,host);
    result.preset={id:PRESET,readback:initial.state,viewport:VIEWPORT,readouts:[],screenshot:await screenshot(page,host,'closed-bottom-stock')};
    let params=await readParams(page,host,'closed-const-u','bottom',false);
    for(const key of PARAMETER_KEYS)close('authored stock parameter '+key,params[key],STOCK[key],1e-12);
    must(initial.state.oilDropEnabled===false,'stock is not the ordinary capacitor mode');
    const closed0=checkFrame(initial.state,params,host+' closed U mode');
    result.readbacks.push({case:'closed-const-u · bottom grounded',params,actual:initial.state,oracle:closed0});
    must(Math.abs(closed0.q-closed0.refQ)>Math.max(1e-12,Math.abs(closed0.q)*.05),
      'chosen preset does not distinguish closed Q from reference Q',{qClosed:closed0.q,qRef:closed0.refQ});
    close('closed mode holds authored source U0',closed0.u,params.sourceVoltageU0,1e-12);
    // Grounding changes the absolute zero/potentials, not C, Q, U, field, or energy.
    const groundBaseline={cPF:closed0.c*1e12,qNC:closed0.q*1e9,u:closed0.u,fieldEy:closed0.fieldEy,energyUJ:closed0.energy*1e6};
    for(const ground of ['top','none','bottom']){
      if(ground!=='bottom'){
        const action=await selectMode(page,host,'groundMode',ground);result.groundMode.push(action);
      }
      const now=await snapshot(page,host);
      params=await readParams(page,host,'closed-const-u',ground,false);
      for(const key of PARAMETER_KEYS)close('ground edit preserved source parameter '+key,params[key],STOCK[key],1e-12);
      const m=checkFrame(now.state,params,host+' ground '+ground);
      for(const [name,a,b] of [['C (pF)',m.c*1e12,groundBaseline.cPF],['Q (nC)',m.q*1e9,groundBaseline.qNC],['U (V)',m.u,groundBaseline.u],['Ey (V/m)',m.fieldEy,groundBaseline.fieldEy],['energy (µJ)',m.energy*1e6,groundBaseline.energyUJ]])
        close('ground '+ground+' leaves '+name+' invariant',a,b,1e-12);
      result.readbacks.push({case:'closed-const-u · ground='+ground,params,actual:now.state,oracle:m});
      if(ground!=='bottom')result.readbacks[result.readbacks.length-1].screenshot=await screenshot(page,host,'closed-ground-'+ground);
    }
    // Open the switch using the genuine native mode control. Ref fields should
    // appear from the authored schema; use those read controls in the oracle.
    const openAction=await selectMode(page,host,'switchMode','open-const-q');result.switchMode.push(openAction);
    await page.waitForFunction(host=>{
      const id=host==='file'?'sf-param-refDistanceMm':'param-slider-refDistanceMm';
      return document.querySelector('[data-testid="'+id+'"]')!==null;
    },host,{timeout:10000});
    const openParams=await readParams(page,host,'open-const-q','bottom',true);
    for(const key of PARAMETER_KEYS)close('open mode preserved current input '+key,openParams[key],STOCK[key],1e-12);
    for(const key of REFERENCE_KEYS)close('open mode authored reference input '+key,openParams[key],STOCK[key],1e-12);
    const open=await snapshot(page,host),openMetrics=checkFrame(open.state,openParams,host+' open Q mode');
    close('Q held at reference in open mode',open.state.chargeNC,open.state.referenceChargeNC,1e-8);
    must(Math.abs(openMetrics.u-openParams.sourceVoltageU0)>1e-6,'open Q mode accidentally reported the reference U as the current U',
      {currentU:openMetrics.u,referenceU:openParams.sourceVoltageU0});
    must(Math.abs(openMetrics.q-closed0.q)>Math.abs(closed0.q)*.05,'open Q mode did not distinguish held Q from closed-mode current charge',
      {qOpen:openMetrics.q,qClosed:closed0.q});
    result.readbacks.push({case:'open-const-q · bottom grounded with measured references',params:openParams,actual:open.state,oracle:openMetrics,
      screenshot:await screenshot(page,host,'open-const-q-reference-readback')});
    // Returning to closed mode must keep U0 fixed and recompute current Q=CU0.
    const back=await selectMode(page,host,'switchMode','closed-const-u');result.switchMode.push(back);
    const closed=await snapshot(page,host),closedParams={...openParams,switchMode:'closed-const-u',groundMode:'bottom'};
    const closedMetrics=checkFrame(closed.state,closedParams,host+' returned closed U mode');
    close('returned closed Q=CU0',closed.state.chargeNC,closedMetrics.c*closedParams.sourceVoltageU0*1e9);
    close('returned closed U=U0',closed.state.voltageV,closedParams.sourceVoltageU0);
    result.readbacks.push({case:'return to closed-const-u · ref params retained',params:closedParams,actual:closed.state,oracle:closedMetrics,
      screenshot:await screenshot(page,host,'closed-roundtrip')});
    const errorsClear=Object.values(result.errors).every(list=>list.length===0);
    result.status=errorsClear?'SCOPED_PASS':'HOLD';
  }catch(e){
    result.status='HOLD';
    result.failure=String(e.stack||e);
    const live=await snapshot(page,host).catch(err=>({error:String(err)}));
    result.failureDiagnostics={rendered:live,modeControls:{}};
    for(const key of Object.keys(MODE_OPTIONS)){
      try{const found=await findModeControl(page,host,key);result.failureDiagnostics.modeControls[key]={value:await found.control.inputValue(),caption:found.caption,rect:found.rect};}
      catch(err){result.failureDiagnostics.modeControls[key]={error:String(err)};}
    }
  }finally{await context.close();}
  return result;
}
let browser=null,server=null,fatal=null;
try{
  report.provenance.head=git(['rev-parse','HEAD']);
  for(const [file,expected] of Object.entries(EXPECTED_BLOBS)){
    const actual=git(['rev-parse','HEAD:'+file]);
    report.provenance.expectedSourceBlobs[file]={expected,actual};
    if(actual!==expected)throw Error('Exact R277 product/host source changed; abort rather than attribute evidence to a different UI/model source: '+file);
  }
  report.provenance.sourceFiles=SOURCE_FILES.map(file=>({path:file,blob:git(['rev-parse','HEAD:'+file])}));
  report.provenance.offlineHtml.sha256=sha(fs.readFileSync(HTML));
  const testedSha=process.env.PHYSFORGE_PRODUCT_SHA||process.env.GITHUB_SHA||null;
  if(testedSha&&report.provenance.head&&testedSha!==report.provenance.head)throw Error('Product/build SHA is not the exact script checkout HEAD.');
  if(process.env.PHYSFORGE_BUILD_SHA&&report.provenance.head&&process.env.PHYSFORGE_BUILD_SHA!==report.provenance.head)throw Error('Web build SHA differs from the exact checkout.');
  if(!ARGS['web-origin']){server=await startDistServer();ARGS['web-origin']=server.origin;}
  const origin=new URL(ARGS['web-origin']);must(['http:','https:'].includes(origin.protocol),'--web-origin must be HTTP(S).');
  const web=new URL('/PhysForge/',origin);web.searchParams.set('model',MODEL);web.searchParams.set('audit','direct-e02-mode-reference-roles');
  browser=await launchBrowser();
  report.environments.web=await auditHost(browser,'web',web.href,origin.origin);
  report.environments.file=await auditHost(browser,'file',pathToFileURL(HTML).href,null);
  const allPass=Object.values(report.environments).every(host=>host.status==='SCOPED_PASS');
  report.crossHost={
    perHostStatus:Object.fromEntries(Object.entries(report.environments).map(([host,value])=>[host,value.status])),
    switchModes:Object.fromEntries(Object.entries(report.environments).map(([host,value])=>[host,value.switchMode.map(row=>({before:row.before,after:row.after,change:row.event}))])),
    groundModes:Object.fromEntries(Object.entries(report.environments).map(([host,value])=>[host,value.groundMode.map(row=>({before:row.before,after:row.after,change:row.event}))])),
    compactViewport:VIEWPORT,
    presentationMode:'NOT_RUN'
  };
  if(allPass)report.status='SCOPED_PASS';else fatal=Error('E02 mode/reference compact audit has a per-host HOLD; inspect individual diagnostics.');
}catch(e){fatal=e;report.failure=String(e.stack||e);report.status='HOLD';}
finally{
  report.completedAt=new Date().toISOString();
  report.outputs=fs.readdirSync(OUT).filter(file=>file.endsWith('.png')).map(file=>fileInfo(path.join(OUT,file)));
  const receipt=path.join(OUT,'direct-e02-mode-reference-roles.json');
  fs.writeFileSync(receipt,JSON.stringify(report,null,2));
  report.receipt={path:receipt,...fileInfo(receipt)};
  console.log(JSON.stringify(report,null,2));
  if(browser)await browser.close();
  if(server?.server)await new Promise(resolve=>server.server.close(resolve));
}
if(fatal)process.exitCode=1;
