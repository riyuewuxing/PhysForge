#!/usr/bin/env node
/**
 * X02 remaining model-local scalar roles and independent physical-readback gate.
 * Only source E/r, half-bias E/Rg, bulb E/Rp and the compact native vernier
 * division selector are exercised. Existing R233 meter RA/RV edits, R256/R258
 * bulb slider gestures, and R263 precision-handle gestures are explicitly reused.
 *
 * Presets and editors are selected through real authored Web/file controls.
 * This script writes no product code, shared UI, ledger or Actions workflow.
 * It performs no camera gesture, build, export or physical-device test.
 *
 * Usage:
 *   node scripts/audit-dot-direct-x02-remaining-scalars.mjs both --emf-only
 *   [--web-origin=http://127.0.0.1:4173]
 *   [--offline-html=artifacts/direct-offline-html/x02-bulb-divider-vs-limit.html]
 *   [--out=artifacts/direct-x02-remaining-scalars]
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const MODEL='exp-electrical-error-lab';
const CANVAS={web:'simulation-canvas',offline:'sf-canvas'};
const VIEWPORT={width:1440,height:900,dpr:1};
const ENUM_VIEWPORT={width:430,height:932,dpr:1};
const OUT=path.resolve('artifacts/direct-x02-remaining-scalars');
const DEFAULT_OFFLINE=path.resolve(process.env.PF_X02_REMAINING_SCALARS_HTML||'artifacts/direct-offline-html/x02-bulb-divider-vs-limit.html');
const args=Object.fromEntries(process.argv.slice(2).filter(a=>a.startsWith('--')).map(a=>{
  const i=a.indexOf('=');
  return i<0?[a.slice(2),'true']:[a.slice(2,i),a.slice(i+1)];
}));
const requested=process.argv.slice(2).find(a=>!a.startsWith('--'))||'both';
if(!['both','web','offline'].includes(requested))
  throw new Error('Usage: node scripts/audit-dot-direct-x02-remaining-scalars.mjs [both|web|offline] [--emf-only] [--web-origin=...] [--offline-html=...] [--out=...]');
const emfOnly=process.argv.includes('--emf-only');
const hosts=requested==='both'?['web','offline']:[requested];
const outRoot=path.resolve(args.out||OUT);
const offlineHtml=path.resolve(args['offline-html']||DEFAULT_OFFLINE);
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const ALL_GROUPS=['emf-source-parameters','emf-ammeter-resistance','emf-voltmeter-resistance',
  'half-bias-source','half-bias-galvanometer','bulb-source','bulb-rheostat-total'];
const READ_ONLY_KEYS=['eFittedV','rFittedOhm','rgMeasuredOhm','biasRelativeErr',
  'vernierReadoutMm','microReadoutMm','bulbVoltageV','bulbCurrentA'];
const MODES=[
  {name:'source-emf-and-r',preset:'emf-voltmeter-across-source',mode:'emf-inner-outer',
    groups:['emf-source-parameters','emf-ammeter-resistance','emf-voltmeter-resistance'],
    edits:[
      {group:'emf-source-parameters',key:'emfVolts',next:4.0,min:1.5,max:9,step:.5,start:3.0},
      {group:'emf-source-parameters',key:'rInternalOhm',next:1.7,min:.2,max:4,step:.1,start:1.5}
    ],outputs:['eFittedV','rFittedOhm'],inputDefaults:{rA:0.4,rV:150}},
  {name:'half-bias-supply-and-meter-resistance',preset:'half-bias-rg-bias',mode:'half-bias-rg',
    groups:['half-bias-source','half-bias-galvanometer'],
    edits:[
      {group:'half-bias-source',key:'halfBiasSupplyV',next:6.0,min:1.5,max:12,step:1.5,start:3.0},
      {group:'half-bias-galvanometer',key:'rgTrueOhm',next:140,min:20,max:300,step:10,start:120}
    ],outputs:['rgMeasuredOhm','biasRelativeErr']},
  {name:'bulb-source-and-rheostat-total',preset:'bulb-divider-vs-limit',mode:'bulb-iv-curve',
    groups:['bulb-source','bulb-rheostat-total'],
    edits:[
      {group:'bulb-source',key:'emfVolts',next:6.0,min:1.5,max:9,step:.5,start:4.5},
      {group:'bulb-rheostat-total',key:'rheostatMaxOhm',next:30,min:5,max:100,step:5,start:20}
    ],outputs:['bulbVoltageV','bulbCurrentA'],inputDefaults:{bulbWiring:'voltage-divider',tap:.5}}
];
const activeModes=emfOnly?MODES.filter(mode=>mode.mode==='emf-inner-outer'):MODES;
if(emfOnly&&activeModes.length!==1)throw new Error('The --emf-only retry requires exactly one authored E/r mode');
const report={
  schema:'physforge.dot-direct.x02-remaining-scalars.v1',
  mission:'X02 remaining direct scalar input roles, mode-local absence/read-only controls, independent physical readback, compact vernier enum',
  runMode:requested,
  retryMode:emfOnly?'emf-inner-outer only':null,
  scope:{model:MODEL,hosts,viewport:VIEWPORT,modeCases:activeModes.map(({name,preset,mode,groups,edits})=>({name,preset,mode,groups,edits})),
    reusedEvidence:[
      {run:48077489239,artifact:16173854593,scope:'R233 actual Web/file meter-local RA/RV roles, both E/r topologies, layer/state; not re-edited here.'},
      {run:48085037704,artifact:16177748045,scope:'R256 bulb rheostat slider touch, both Web wirings and file divider; not replayed.'},
      {run:48087671547,artifact:16178633622,scope:'R258 file bulb current-limit touch; not replayed.'},
    ],
    excluded:['E/r meter RA/RV edits','bulb rheostat-fraction geometry gestures','caliper/thimble geometry gestures','camera pan/pinch/wheel','full X02 model acceptance','formal ledger changes','physical hardware'],
    unreplayedEvidenceNote:'Parent reports the R263 precision-instrument workflow and verifies its artifacts; this script deliberately does not replay it.'},
  source:{githubSha:process.env.GITHUB_SHA||null,githubRef:process.env.GITHUB_REF||null,buildSha:process.env.PHYSFORGE_BUILD_SHA||null,webOrigin:null},
  fixtures:{offlineHtml:null},hosts:{},rows:[],screenshots:[],errors:[],
  status:'HOLD',completedAt:null
};
fs.mkdirSync(outRoot,{recursive:true});
let browser=null,site=null,webOrigin=args['web-origin']||process.env.PF_X02_WEB_ORIGIN||null;

function must(ok,label,details){assert.ok(ok,label+(details===undefined?'':': '+JSON.stringify(details)));}
function close(actual,expected,tolerance,label){must(Number.isFinite(actual)&&Number.isFinite(expected)&&Math.abs(actual-expected)<=tolerance,label,{actual,expected,tolerance});}
function sig(d){return {mode:d.mode,t:d.t,E:d.E,r:d.r,rA:d.rA,rV:d.rV,halfSupply:d.halfSupply,
  half:d.half,bulbWiring:d.bulbWiring,R:d.R,bulb:d.bulb,emf:d.emf};}
async function canvasData(page,host){
  return page.getByTestId(CANVAS[host]).evaluate(el=>{
    const raw=el.dataset.electricalErrorRendered;
    if(!raw)throw new Error('Missing live X02 electricalErrorRendered state');
    const r=el.getBoundingClientRect();
    return {data:JSON.parse(raw),rect:{x:r.x,y:r.y,width:r.width,height:r.height},width:el.width,height:el.height};
  });
}
async function waitMode(page,host,mode,timeout=12000){
  await page.waitForFunction(({id,mode})=>{
    const c=document.querySelector('[data-testid="'+id+'"]');let d=null;
    try{d=JSON.parse(c?.dataset.electricalErrorRendered||'null')}catch{}
    return d?.mode===mode&&Number(d.t)===0;
  },{id:CANVAS[host],mode},{timeout});
}
async function openControls(page,host){
  const panel=host==='offline'?page.getByTestId('sf-parameter-panel'):page.getByTestId('right-control-panel');
  const before={count:await panel.count(),visible:await panel.isVisible().catch(()=>false)};
  if(before.visible)return {path:'panel already visible',before};
  if(host==='web'){
    const menu=page.getByTestId('tools-menu');
    if(!await menu.isVisible().catch(()=>false))await page.getByTestId('btn-tools-menu').click();
    await menu.waitFor({state:'visible'});
    await menu.getByTestId('btn-tools-parameter-panel').click();
    await panel.waitFor({state:'visible'});
    return {path:'btn-tools-menu → tools-menu → btn-tools-parameter-panel',before};
  }
  const toggle=page.getByTestId('sf-toggle-parameters');
  await toggle.waitFor({state:'visible'});
  await toggle.click();
  await panel.waitFor({state:'visible'});
  must(await toggle.getAttribute('aria-expanded')==='true','Standalone authored parameter panel failed to open');
  return {path:'sf-toggle-parameters',before};
}
async function closeControls(page,host,expected){
  const panel=host==='offline'?page.getByTestId('sf-parameter-panel'):page.getByTestId('right-control-panel');
  must(await panel.isVisible().catch(()=>false),'Actual parameter panel must be visible before authored close');
  const before=await canvasData(page,host);
  if(expected)assert.deepEqual(sig(before.data),sig(expected),host+' panel actions leave current physical data intact');
  const beforeSig=sig(before.data);
  if(host==='web'){
    const closeButton=page.getByTestId('btn-close-parameter-panel');
    await closeButton.waitFor({state:'visible'});await closeButton.click();await panel.waitFor({state:'detached'});
  }else{
    const toggle=page.getByTestId('sf-toggle-parameters');
    await toggle.click();await panel.waitFor({state:'hidden'});
    must(await toggle.getAttribute('aria-expanded')==='false','Standalone parameter panel failed to close');
  }
  const after=await canvasData(page,host);
  assert.deepEqual(sig(after.data),beforeSig,host+' closing the actual panel preserves rendered physical state');
  return {before:beforeSig,after:sig(after.data)};
}
async function selectPreset(page,host,preset,mode){
  const panel=await openControls(page,host);
  let presetControl;
  if(host==='web'){
    const select=page.getByTestId('preset-select');
    await select.waitFor({state:'visible'});await select.selectOption(preset);
    presetControl={path:'visible Web native preset-select',value:await select.inputValue()};
    must(presetControl.value===preset,'Web preset selection did not read back exact preset',{presetControl,preset});
  }else{
    const button=page.locator('[data-preset-id="'+preset+'"]');
    await button.waitFor({state:'visible'});
    if(await button.getAttribute('aria-pressed')!=='true')await button.click();
    const pressed=await button.getAttribute('aria-pressed');
    must(pressed==='true','Offline preset must be selected through its actual visible preset button',{preset,pressed});
    presetControl={path:'visible standalone data-preset-id button',id:preset,ariaPressed:pressed};
  }
  await waitMode(page,host,mode);
  const before=await canvasData(page,host);
  const closed=await closeControls(page,host,before.data);
  const stage=await canvasData(page,host);
  assert.deepEqual(sig(stage.data),sig(before.data),host+' stage remains at exact preset after panel close');
  return {info:stage,preset:{...presetControl,panel:panel.path,closed}};
}
async function inspectModeRoles(page,host,config){
  const roleRows=[];
  for(const id of ALL_GROUPS){
    const locator=page.getByTestId('direct-scalar-'+id),count=await locator.count();
    const visible=count===1&&await locator.isVisible().catch(()=>false);
    const shouldBeVisible=config.groups.includes(id);
    must(shouldBeVisible?count===1&&visible:count===0||!visible,
      host+' '+config.mode+' role presence must match active mode',{id,count,visible,shouldBeVisible});
    roleRows.push({id,count,visible,active:shouldBeVisible,text:visible?(await locator.innerText()).trim():null});
    if(shouldBeVisible){
      const b=await locator.boundingBox(),canvas=await page.getByTestId(CANVAS[host]).boundingBox();
      must(b&&canvas&&b.x>=canvas.x-2&&b.y>=canvas.y-2&&b.x+b.width<=canvas.x+canvas.width+2&&b.y+b.height<=canvas.y+canvas.height+2,
        host+' '+id+' is a real visible local control anchored within the actual canvas',{button:b,canvas});
      const p={x:b.x+b.width/2,y:b.y+b.height/2};
      const hit=await page.evaluate(({x,y})=>{
        const el=document.elementFromPoint(x,y),button=el?.closest?.('[data-testid]');
        return {tag:el?.tagName||null,testId:button?.getAttribute('data-testid')||el?.getAttribute?.('data-testid')||null};
      },p);
      must(hit.testId==='direct-scalar-'+id,host+' '+id+' actual hit test must reach the visible local editor',{p,hit});
      roleRows[roleRows.length-1].hit=hit;
    }
  }
  const readOnly=[];
  for(const key of READ_ONLY_KEYS){
    const input=page.getByTestId('direct-scalar-value-'+key);
    const count=await input.count();
    must(count===0,host+' computed output '+key+' must not expose a native direct input',{count});
    readOnly.push({key,directEditorCount:count,classification:'computed output/read-only, no local input'});
  }
  return {roles:roleRows,readOnlyOutputs:readOnly};
}
async function setLocalNumber(page,host,edit){
  const trigger=page.getByTestId('direct-scalar-'+edit.group);
  await trigger.waitFor({state:'visible'});
  await trigger.click();
  must(await trigger.getAttribute('aria-expanded')==='true',host+' authored '+edit.group+' editor did not open');
  const input=page.getByTestId('direct-scalar-value-'+edit.key);
  await input.waitFor({state:'visible'});
  const schema={type:await input.getAttribute('type'),min:Number(await input.getAttribute('min')),
    max:Number(await input.getAttribute('max')),step:Number(await input.getAttribute('step')),before:Number(await input.inputValue())};
  must(schema.type==='number',host+' '+edit.key+' must use a native number input',schema);
  close(schema.min,edit.min,1e-10,host+' '+edit.key+' native min');
  close(schema.max,edit.max,1e-10,host+' '+edit.key+' native max');
  close(schema.step,edit.step,1e-10,host+' '+edit.key+' native step');
  close(schema.before,edit.start,1e-10,host+' '+edit.key+' authored preset default');
  await input.fill(String(edit.next));
  const native=await input.evaluate(el=>({value:Number(el.value),valid:el.checkValidity(),
    stepMismatch:el.validity.stepMismatch,underflow:el.validity.rangeUnderflow,overflow:el.validity.rangeOverflow}));
  must(native.valid&&!native.stepMismatch&&!native.underflow&&!native.overflow,
    host+' '+edit.key+' submitted native input must satisfy declared constraints',native);
  close(native.value,edit.next,1e-10,host+' '+edit.key+' exact typed value');
  await input.press('Enter');
  await page.waitForTimeout(100);
  return {schema,native,trigger:edit.group,submittedBy:'actual native editor Enter submit'};
}
function valueFromRendered(d,key){
  if(key==='emfVolts')return Number(d.E);
  if(key==='rInternalOhm')return Number(d.r);
  if(key==='halfBiasSupplyV')return Number(d.halfSupply);
  if(key==='rgTrueOhm')return Number(d.half?.rgTrueOhm);
  if(key==='rheostatMaxOhm')return Number(d.R);
  throw new Error('No rendered readback mapping for '+key);
}
function emfOracle(d){
  return d.emfWiring==='voltmeter-across-source'
    ?{eFittedV:Number(d.E)*Number(d.rV)/(Number(d.rV)+Number(d.r)),
      rFittedOhm:Number(d.r)*Number(d.rV)/(Number(d.rV)+Number(d.r))}
    :{eFittedV:Number(d.E),rFittedOhm:Number(d.r)+Number(d.rA)};
}
function halfBiasOracle(E,Rg){
  const I=.001,R1=Math.max(10,E/I-Rg),Ig=.5*I,U=Ig*Rg;
  const source=(E-U)/R1,measured=U/(source-Ig);
  return {rSeriesR1Ohm:R1,rgMeasuredOhm:measured,biasRelativeErr:(Rg-measured)/Rg};
}
const lampCurrent=u=>.14*Math.pow(Math.abs(u)+1e-6,.62-1)*u;
function bulbOracle(E,R,tap,wiring){
  const Rtop=(1-tap)*R,Rbottom=tap*R;
  const residual=u=>wiring==='voltage-divider'?(E-u)/Rtop-u/Rbottom-lampCurrent(u):(E-u)/Rtop-lampCurrent(u);
  let lo=0,hi=E;
  for(let i=0;i<120;i++){const mid=(lo+hi)/2;if(residual(mid)>0)lo=mid;else hi=mid;}
  const voltageV=(lo+hi)/2;
  return {tap,voltageV,currentA:lampCurrent(voltageV),kclResidualA:Math.abs(residual(voltageV))};
}
function physicalOracle(d,mode){
  if(mode==='emf-inner-outer')return {kind:'emf-fit',...emfOracle(d)};
  if(mode==='half-bias-rg')return {kind:'half-bias',...halfBiasOracle(Number(d.halfSupply),Number(d.half.rgTrueOhm))};
  if(mode==='bulb-iv-curve')return {kind:'nonlinear-bulb',...bulbOracle(Number(d.E),Number(d.R),Number(d.bulb.tap),d.bulbWiring)};
  throw new Error('No independent X02 scalar oracle for '+mode);
}
function validatePhysical(d,mode,label,config){
  must(d.mode===mode&&Number(d.t)===0,label+' is exact static intended mode at t=0',{mode:d.mode,t:d.t});
  const oracle=physicalOracle(d,mode);
  if(mode==='emf-inner-outer'){
    close(Number(d.emf.eFittedV),oracle.eFittedV,2e-6,label+' independent analytical fitted E');
    close(Number(d.emf.rFittedOhm),oracle.rFittedOhm,2e-6,label+' independent analytical fitted r');
    close(Number(d.rA),config.inputDefaults.rA,1e-10,label+' meter R_A retained, not edited/repeated');
    close(Number(d.rV),config.inputDefaults.rV,1e-10,label+' meter R_V retained, not edited/repeated');
  }else if(mode==='half-bias-rg'){
    close(Number(d.half.rSeriesR1Ohm),oracle.rSeriesR1Ohm,2e-6,label+' independent half-bias series R1');
    close(Number(d.half.rgMeasuredOhm),oracle.rgMeasuredOhm,2e-6,label+' independent half-bias MNA-derived Rg measurement');
    close(Number(d.half.biasRelativeErr),oracle.biasRelativeErr,2e-8,label+' independent half-bias relative error');
    must(Number(d.half.rgMeasuredOhm)<Number(d.half.rgTrueOhm),label+' finite-R1 half-bias must read below the true meter resistance',{oracle});
  }else if(mode==='bulb-iv-curve'){
    close(Number(d.bulb.voltageV),oracle.voltageV,2e-4,label+' independent nonlinear lamp voltage');
    close(Number(d.bulb.currentA),oracle.currentA,2e-4,label+' independent nonlinear lamp current');
    must(oracle.kclResidualA<1e-10,label+' independent nonlinear lamp KCL root converged',oracle);
    close(Number(d.bulb.tap),Number(config.inputDefaults.tap),1e-12,label+' bulb wiper remains unchanged');
    must(d.bulbWiring===config.inputDefaults.bulbWiring,label+' bulb topology remains unchanged');
  }
  return oracle;
}
async function screenshot(page,host,mode,label){
  const file=path.join(outRoot,host+'-'+mode+'-'+label+'.png');
  const bytes=await page.screenshot({path:file,fullPage:true});
  const row={host,mode,label,path:file,bytes:bytes.length,sha256:sha(bytes)};
  report.screenshots.push(row);return row;
}
async function openPage(host,viewport,fixturePath){
  const context=await browser.newContext({viewport:{width:viewport.width,height:viewport.height},
    deviceScaleFactor:viewport.dpr,locale:'zh-CN',serviceWorkers:'block'});
  const page=await context.newPage();page.setDefaultTimeout(15000);
  const errors={page:[],console:[],external:[]};report.errors.push({host,viewport,errors});
  page.on('pageerror',e=>errors.page.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.console.push(m.text());});
  page.on('request',r=>{if(/^https?:/.test(r.url())&&(!site||!r.url().startsWith(site.origin+'/')))errors.external.push(r.url());});
  await context.route('**/*',route=>{
    let u;try{u=new URL(route.request().url());}catch{return route.continue();}
    if(/^https?:$/.test(u.protocol)&&(!site||u.origin!==new URL(site.origin).origin)){
      errors.external.push(u.href);return route.abort();
    }
    return route.continue();
  });
  if(host==='web'){
    await page.goto(site.origin+'/PhysForge/?model='+MODEL,{waitUntil:'domcontentloaded',timeout:30000});
    await page.waitForFunction(id=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===id,MODEL,{timeout:30000});
  }else{
    must(fs.existsSync(fixturePath),'Missing existing offline X02 fixture '+fixturePath);
    await page.goto(pathToFileURL(fixturePath).href,{waitUntil:'domcontentloaded',timeout:30000});
  }
  await page.getByTestId(CANVAS[host]).waitFor({state:'visible',timeout:12000});
  return {context,page,errors};
}
async function setupMode(page,host,config){
  const selected=await selectPreset(page,host,config.preset,config.mode);
  validatePhysical(selected.info.data,config.mode,host+' '+config.name+' preset',config);
  const roles=await inspectModeRoles(page,host,config);
  const initialScreenshot=await screenshot(page,host,config.mode,'roles-initial');
  return {data:selected.info.data,preset:selected.preset,roles,initialScreenshot};
}
async function runScalarMode(host,config){
  const session=await openPage(host,VIEWPORT,offlineHtml);
  const hostRows=[];
  try{
    const setup=await setupMode(session.page,host,config);
    const result={host,viewport:VIEWPORT,preset:config.preset,mode:config.mode,setup,edits:[],status:'HOLD'};
    for(const edit of config.edits){
      const beforeEdit=(await canvasData(session.page,host)).data;
      const native=await setLocalNumber(session.page,host,edit);
      const id=CANVAS[host];
      await session.page.waitForFunction(({id,key,value})=>{
        const c=document.querySelector('[data-testid="'+id+'"]');let d=null;
        try{d=JSON.parse(c?.dataset.electricalErrorRendered||'null')}catch{}
        const actual=key==='emfVolts'?Number(d?.E):key==='rInternalOhm'?Number(d?.r):
          key==='halfBiasSupplyV'?Number(d?.halfSupply):key==='rgTrueOhm'?Number(d?.half?.rgTrueOhm):
          key==='rheostatMaxOhm'?Number(d?.R):NaN;
        return d&&Math.abs(actual-value)<1e-9;
      },{id,key:edit.key,value:edit.next},{timeout:10000});
      const actual=(await canvasData(session.page,host)).data;
      const oracle=validatePhysical(actual,config.mode,host+' '+config.name+' post '+edit.key,config);
      for(const other of config.edits.filter(x=>x.key!==edit.key)){
        close(valueFromRendered(actual,other.key),valueFromRendered(beforeEdit,other.key),1e-10,
          host+' '+config.name+' edit '+edit.key+' leaves '+other.key+' unchanged at this stage');
      }
      const outputKeys=config.outputs;
      const outputEditors=[];
      for(const output of outputKeys){
        const loc=session.page.getByTestId('direct-scalar-value-'+output);
        const count=await loc.count();
        must(count===0,host+' computed output '+output+' remains read-only after editing '+edit.key,{count});
        outputEditors.push({key:output,editorCount:count});
      }
      result.edits.push({key:edit.key,group:edit.group,next:edit.next,native,rendered:{...actual},independentOracle:oracle,
        unchangedOtherInputs:config.edits.filter(x=>x.key!==edit.key).map(x=>x.key),outputEditors});
      await screenshot(session.page,host,config.mode,'after-'+edit.key);
    }
    result.status='PASS_SCOPED';
    hostRows.push(result);
    if(session.errors.page.length||session.errors.console.length||session.errors.external.length)
      throw new Error(host+' '+config.mode+' browser errors/network requests: '+JSON.stringify(session.errors));
  }catch(error){
    hostRows.push({host,viewport:VIEWPORT,preset:config.preset,mode:config.mode,status:'HOLD',
      error:String(error?.stack||error)});
  }finally{await session.context.close();}
  report.rows.push(...hostRows);
}
async function runVernierEnum(host){
  const viewport=ENUM_VIEWPORT,session=await openPage(host,viewport,offlineHtml);
  try{
    const config={preset:'caliper-micrometer-drill',mode:'caliper-micrometer'};
    const selected=await selectPreset(session.page,host,config.preset,config.mode);
    const before=selected.info.data;
    close(Number(before.targetV),23.46,1e-10,host+' authored caliper enum stock target');
    must(Number(before.N)===50,'Vernier enum gate starts from exact 50-division stock',{N:before.N});
    const absent=await inspectModeRoles(session.page,host,{mode:config.mode,groups:[]});
    const selector=host==='web'?session.page.locator('#param-vernierDivisions'):session.page.getByTestId('sf-param-vernierDivisions');
    await openControls(session.page,host);
    await selector.waitFor({state:'visible'});
    await selector.scrollIntoViewIfNeeded();
    const schema={tag:await selector.evaluate(el=>el.tagName),before:await selector.inputValue(),
      box:await selector.boundingBox(),viewport:await session.page.evaluate(()=>({width:innerWidth,height:innerHeight}))};
    must(schema.tag==='SELECT'&&schema.before==='50','Vernier count must be the actual native enum selector at the exact preset',{schema});
    must(schema.box&&schema.box.x>=0&&schema.box.y>=0&&schema.box.x+schema.box.width<=schema.viewport.width+1&&schema.box.y+schema.box.height<=schema.viewport.height+1,
      'Compact vernier enum control must be fully visible and reachable',{schema});
    await selector.selectOption('20');
    const selectedValue=await selector.inputValue();
    must(selectedValue==='20','Actual native vernier enum must read back 20 divisions',{selectedValue});
    await waitMode(session.page,host,'caliper-micrometer');
    await session.page.waitForFunction(id=>{
      const c=document.querySelector('[data-testid="'+id+'"]');let d=null;
      try{d=JSON.parse(c?.dataset.electricalErrorRendered||'null')}catch{}
      return d&&Number(d.N)===20&&Number(d.targetV)===23.46;
    },CANVAS[host],{timeout:10000});
    const after=(await canvasData(session.page,host)).data;
    const expectedTicks=Math.round(Number(after.targetV)*20),expectedReadout=Number((expectedTicks/20).toFixed(4));
    close(Number(after.instrument.vernierReadoutMm),expectedReadout,1e-10,host+' compact enum independent vernier reading');
    close(Number(after.instrument.vernierMainMm),Math.floor(expectedTicks/20),1e-10,host+' compact enum independent main scale');
    close(Number(after.instrument.vernierCoincidentIndex),expectedTicks%20,1e-10,host+' compact enum independent aligned division');
    close(Number(after.targetM),Number(before.targetM),1e-10,host+' vernier enum leaves independent micrometer true length unchanged');
    must(Number(after.t)===0,'Vernier enum changes no time',after.t);
    const panelClosed=await closeControls(session.page,host,after);
    const row={host,viewport,preset:config.preset,mode:config.mode,scope:'compact native vernier division enum',
      presetPath:selected.preset,scalarRoleAbsence:absent,selector:{...schema,after:selectedValue},
      before:{N:before.N,readoutMm:before.instrument.vernierReadoutMm,targetV:before.targetV},
      after:{N:after.N,readoutMm:after.instrument.vernierReadoutMm,targetV:after.targetV,targetM:after.targetM},
      independentOracle:{ticks:expectedTicks,readoutMm:expectedReadout},closedPanel:panelClosed,status:'PASS_SCOPED'};
    await screenshot(session.page,host,'caliper-micrometer','compact-vernier-20');
    if(session.errors.page.length||session.errors.console.length||session.errors.external.length)
      throw new Error(host+' compact enum browser/network error '+JSON.stringify(session.errors));
    report.rows.push(row);
  }catch(error){
    report.rows.push({host,viewport,scope:'compact native vernier division enum',status:'HOLD',
      error:String(error?.stack||error)});
  }finally{await session.context.close();}
}
async function main(){
  if(hosts.includes('offline')){
    must(fs.existsSync(offlineHtml),'Existing X02 offline fixture is required; no file export is performed '+offlineHtml);
    const bytes=fs.readFileSync(offlineHtml);
    report.fixtures.offlineHtml={path:offlineHtml,bytes:bytes.length,sha256:sha(bytes)};
  }
  if(hosts.includes('web')&&!webOrigin){site=await startDistServer();webOrigin=site.origin;}
  else if(hosts.includes('web'))site={origin:webOrigin};
  report.source.webOrigin=hosts.includes('web')?webOrigin:null;
  browser=await launchBrowser();
  for(const host of hosts){
    for(const config of activeModes)await runScalarMode(host,config);
    if(!emfOnly)await runVernierEnum(host);
    report.hosts[host]={status:report.rows.filter(x=>x.host===host).every(x=>x.status==='PASS_SCOPED')?'PASS_SCOPED':'HOLD',
      rows:report.rows.filter(x=>x.host===host).length};
  }
  const expectedRows=hosts.length*(activeModes.length+(emfOnly?0:1));
  report.status=report.rows.length===expectedRows&&report.rows.every(x=>x.status==='PASS_SCOPED')
    ?'PASS_SCOPED_X02_REMAINING_SCALARS':'HOLD';
}
try{await main();}
catch(error){report.status='HOLD';report.fatal=String(error?.stack||error);process.exitCode=1;}
finally{
  report.completedAt=new Date().toISOString();
  fs.writeFileSync(path.join(outRoot,'report.json'),JSON.stringify(report,null,2));
  process.stdout.write(JSON.stringify({status:report.status,hosts:report.hosts,rows:report.rows.map(x=>({host:x.host,mode:x.mode,key:x.edits?.map(y=>y.key),scope:x.scope,status:x.status,error:x.error})),
    offlineFixture:report.fixtures.offlineHtml,report:path.join(outRoot,'report.json')},null,2)+'\\n');
  if(browser)await browser.close().catch(()=>{});
  if(site?.server)await new Promise(resolve=>site.server.close(resolve));
  if(report.status==='HOLD')process.exitCode=1;
}
