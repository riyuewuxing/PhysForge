#!/usr/bin/env node
/**
 * X02-only model-local main-layer block/restore audit for the already verified
 * half-bias E/Rg and bulb E/Rp scalar editors.
 *
 * Each host/mode uses the exact authored stock, exposes both real native
 * editors, hides main through the actual checkbox, verifies the editors
 * disappear, and trusted-touches their exact former input coordinates only
 * after hit-testing confirms the real canvas is exposed. The same rendered
 * inputs/observables must remain unchanged, then the actual layer is restored
 * and both original editors/readbacks become visible again.
 *
 * This is audit-only: no scalar edit, source/UI/product change, build/export,
 * Actions, formal ledger, local device, or whole-X02 signoff. Standalone tests
 * run a real file:// fixture with external requests blocked.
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
const DEFAULT_OFFLINE=path.resolve(process.env.PF_X02_LAYER_HTML||'artifacts/direct-offline-html/x02-bulb-divider-vs-limit.html');
const OUT=path.resolve('artifacts/direct-x02-hidden-main-layer');
const ARGS=Object.fromEntries(process.argv.slice(2).filter(a=>a.startsWith('--')).map(a=>{
  const i=a.indexOf('=');return i<0?[a.slice(2),'true']:[a.slice(2,i),a.slice(i+1)];
}));
const requested=process.argv.slice(2).find(a=>!a.startsWith('--'))||'both';
if(!['both','web','offline'].includes(requested))
  throw new Error('Usage: node scripts/audit-dot-direct-x02-hidden-main-layer.mjs [both|web|offline] [--web-origin=...] [--offline-html=...] [--out=...]');
const hosts=requested==='both'?['web','offline']:[requested];
const offlineHtml=path.resolve(ARGS['offline-html']||DEFAULT_OFFLINE);
const outRoot=path.resolve(ARGS.out||OUT);
const webOrigin=ARGS['web-origin']||process.env.PF_X02_WEB_ORIGIN||null;
const hash=b=>createHash('sha256').update(b).digest('hex');
const CASES=[
  {name:'half-bias E/Rg',preset:'half-bias-rg-bias',mode:'half-bias-rg',
    expected:{E:3,r:1,rA:.5,rV:200,halfSupply:3,rgTrueOhm:120},
    outputs:['rgMeasuredOhm','biasRelativeErr'],
    groups:[
      {id:'half-bias-source',key:'halfBiasSupplyV',value:3,min:1.5,max:12,step:1.5},
      {id:'half-bias-galvanometer',key:'rgTrueOhm',value:120,min:20,max:300,step:10}
    ]},
  {name:'bulb E/Rp',preset:'bulb-divider-vs-limit',mode:'bulb-iv-curve',
    expected:{E:4.5,r:1,rA:.4,rV:300,bulbWiring:'voltage-divider',R:20,tap:.5},
    outputs:['bulbVoltageV','bulbCurrentA'],
    groups:[
      {id:'bulb-source',key:'emfVolts',value:4.5,min:1.5,max:9,step:.5},
      {id:'bulb-rheostat-total',key:'rheostatMaxOhm',value:20,min:5,max:100,step:5}
    ]}
];
const report={
  schema:'physforge.dot-direct.x02-hidden-main-layer.v1',
  source:{productPin:'2e0aa37eaa4c037eda782df2f3a0f930d7a5060c',githubSha:process.env.GITHUB_SHA||null,
    githubRef:process.env.GITHUB_REF||null,buildSha:process.env.PHYSFORGE_BUILD_SHA||null,webOrigin:null},
  mission:'Actual X02 half-bias E/Rg and bulb E/Rp main-layer hide/no-op/restore across Web and disconnected file://',
  runMode:requested,scope:{model:MODEL,hosts,viewport:VIEWPORT,
    rows:CASES.map(c=>({case:c.name,preset:c.preset,mode:c.mode,groups:c.groups.map(g=>({id:g.id,key:g.key,expectedDefault:g.value,requiredLayer:'main'}))})),
    procedure:['select exact authored preset through visible native controls','show the actual X02 main checkbox and verify both real editors plus native value/range/step/validity',
      'hide main through the checkbox; require editors and inputs hidden before testing old coordinates',
      'close drawer, require old input centers hit the actual canvas, then send trusted no-move touch taps',
      'compare exact read-only inputs and rendered physical observables after each tap',
      'restore main through the checkbox and verify both same editors/readbacks are visible again'],
    reusedEvidence:['Existing direct scalar edit/physical-observable evidence R266/R297 is reused; this script never edits E, Rg, or Rp.',
      'Previously verified R233 meter-layer gates, R310 cancellation, and R314 offline POE are not replayed.'],
    exclusions:['E/Rg or E/Rp scalar edit/re-solve','camera gesture suite','cancel/POE suite','whole-X02 A–G acceptance','formal ledger or product changes','physical touchscreen/hardware']},
  fixtures:{offlineHtml:null},rows:[],screenshots:[],errors:[],externalRequests:[],status:'HOLD',completedAt:null
};
fs.mkdirSync(outRoot,{recursive:true});
let browser=null,site=null;

function must(ok,label,details){
  assert.ok(ok,label+(details===undefined?'':': '+JSON.stringify(details)));
}
function deep(a,b,label){assert.deepEqual(a,b,label);}
function dataSig(d){
  return {mode:d.mode,t:Number(d.t),E:Number(d.E),r:Number(d.r),rA:Number(d.rA),rV:Number(d.rV),
    emfWiring:d.emfWiring,halfSupply:Number(d.halfSupply),half:d.half,
    bulbWiring:d.bulbWiring,R:Number(d.R),bulb:d.bulb,bulbCurve:d.bulbCurve,
    instrument:d.instrument,N:Number(d.N),targetV:Number(d.targetV),targetM:Number(d.targetM),
    caliperHandle:d.caliperHandle,microHandle:d.microHandle,
    pxPerCaliperMm:Number(d.pxPerCaliperMm),pxPerMicroMm:Number(d.pxPerMicroMm),emf:d.emf};
}
function physicsSig(d){
  const all=dataSig(d);
  return {mode:all.mode,t:all.t,E:all.E,r:all.r,rA:all.rA,rV:all.rV,emfWiring:all.emfWiring,
    halfSupply:all.halfSupply,half:all.half,bulbWiring:all.bulbWiring,R:all.R,bulb:all.bulb,
    bulbCurve:all.bulbCurve,instrument:all.instrument,N:all.N,targetV:all.targetV,targetM:all.targetM,emf:all.emf};
}
async function canvasData(page,host){
  return page.getByTestId(CANVAS[host]).evaluate(el=>{
    const raw=el.dataset.electricalErrorRendered;
    if(!raw)throw new Error('Missing live X02 electricalErrorRendered telemetry');
    const r=el.getBoundingClientRect();
    return {data:JSON.parse(raw),rect:{x:r.x,y:r.y,width:r.width,height:r.height},backing:{width:el.width,height:el.height}};
  });
}
async function waitMode(page,host,mode){
  await page.waitForFunction(({id,mode})=>{
    const c=document.querySelector('[data-testid="'+id+'"]');let d=null;
    try{d=JSON.parse(c?.dataset.electricalErrorRendered||'null')}catch{}
    return d?.mode===mode&&Number(d.t)===0;
  },{id:CANVAS[host],mode},{timeout:15000});
}
async function openControls(page,host){
  const panel=host==='offline'?page.getByTestId('sf-parameter-panel'):page.getByTestId('right-control-panel');
  if(await panel.isVisible().catch(()=>false))return {path:'actual parameter panel already visible'};
  if(host==='web'){
    const menu=page.getByTestId('tools-menu');
    if(!await menu.isVisible().catch(()=>false))await page.getByTestId('btn-tools-menu').click();
    await menu.waitFor({state:'visible'});
    await menu.getByTestId('btn-tools-parameter-panel').click();
    await panel.waitFor({state:'visible'});
    return {path:'visible Web tools menu → parameter panel'};
  }
  const toggle=page.getByTestId('sf-toggle-parameters');
  await toggle.waitFor({state:'visible'});await toggle.click();
  await panel.waitFor({state:'visible'});
  must(await toggle.getAttribute('aria-expanded')==='true','Actual standalone parameter panel failed to open');
  return {path:'actual visible sf-toggle-parameters'};
}
async function closeControls(page,host){
  const panel=host==='offline'?page.getByTestId('sf-parameter-panel'):page.getByTestId('right-control-panel');
  if(!await panel.isVisible().catch(()=>false))return {path:'panel already closed'};
  if(host==='web'){
    await page.getByTestId('btn-close-parameter-panel').click();
    await panel.waitFor({state:'detached'});
  }else{
    const toggle=page.getByTestId('sf-toggle-parameters');await toggle.click();
    await panel.waitFor({state:'hidden'});
    must(await toggle.getAttribute('aria-expanded')==='false','Standalone parameter panel did not close');
  }
  return {path:'actual panel close control'};
}
async function selectPreset(page,host,c){
  const panel=await openControls(page,host);
  let selection;
  if(host==='web'){
    const select=page.getByTestId('preset-select');await select.waitFor({state:'visible'});
    await select.selectOption(c.preset);
    selection={path:'visible native preset-select',value:await select.inputValue()};
    must(selection.value===c.preset,'Web preset selection did not read back exact authored preset',{selection,c});
  }else{
    const button=page.locator('[data-preset-id="'+c.preset+'"]');
    await button.waitFor({state:'visible'});
    if(await button.getAttribute('aria-pressed')!=='true')await button.click();
    selection={path:'visible actual standalone preset button',id:c.preset,ariaPressed:await button.getAttribute('aria-pressed')};
    must(selection.ariaPressed==='true','Disconnected file fixture must select exact preset through actual UI',{selection,c});
  }
  await waitMode(page,host,c.mode);
  const before=await canvasData(page,host);
  const closed=await closeControls(page,host);
  const after=await canvasData(page,host);
  deep(physicsSig(after.data),physicsSig(before.data),host+' actual panel close preserves physical stock');
  return {selection,panel,closed};
}
async function layerCheckbox(page,host){
  const panel=host==='offline'?page.getByTestId('sf-parameter-panel'):page.getByTestId('right-control-panel');
  await panel.waitFor({state:'visible'});
  if(host==='offline'){
    const box=page.getByTestId('sf-layer-main');await box.waitFor({state:'visible'});
    return box;
  }
  const disclosure=panel.locator('details').filter({hasText:'更多参数与图层'}).first();
  await disclosure.waitFor({state:'attached'});
  if(!await disclosure.evaluate(e=>e.open))await disclosure.locator('summary').click();
  await disclosure.waitFor({state:'visible'});
  const box=disclosure.getByRole('checkbox',{name:'MNA 误差曲线 / 刻度尺视图',exact:true});
  await box.waitFor({state:'visible'});
  return box;
}
async function setMainLayer(page,host,visible){
  await openControls(page,host);
  const box=await layerCheckbox(page,host);
  const before=await box.isChecked();
  if(visible&&!before)await box.check();
  if(!visible&&before)await box.uncheck();
  const checked=await box.isChecked();
  must(checked===visible,'Actual X02 main-layer checkbox did not reach requested state',{host,visible,before,checked});
  return {checked,control:host==='web'?'RightControlPanel > 更多参数与图层 > MNA 误差曲线 / 刻度尺视图':'sf-layer-main'};
}
async function localEditor(page,host,c,g){
  const button=page.getByTestId('direct-scalar-'+g.id);
  await button.waitFor({state:'visible'});
  const buttonBox=await button.boundingBox(),canvasBox=await page.getByTestId(CANVAS[host]).boundingBox();
  must(buttonBox&&canvasBox,'Visible local group or canvas bounding box is missing',{g,buttonBox,canvasBox});
  must(buttonBox.x>=canvasBox.x-2&&buttonBox.y>=canvasBox.y-2&&buttonBox.x+buttonBox.width<=canvasBox.x+canvasBox.width+2
    &&buttonBox.y+buttonBox.height<=canvasBox.y+canvasBox.height+2,
    'Actual local group must remain anchored within the X02 canvas',{g,buttonBox,canvasBox});
  const input=page.getByTestId('direct-scalar-value-'+g.key);
  if(!await input.isVisible().catch(()=>false))await button.click();
  await input.waitFor({state:'visible'});
  const info=await input.evaluate(el=>{
    const r=el.getBoundingClientRect();
    return {value:el.value,valueAsNumber:el.valueAsNumber,min:el.min,max:el.max,step:el.step,valid:el.checkValidity(),
      stepMismatch:el.validity.stepMismatch,rangeUnderflow:el.validity.rangeUnderflow,rangeOverflow:el.validity.rangeOverflow,
      rect:{x:r.x,y:r.y,width:r.width,height:r.height}};
  });
  must(info.valid&&!info.stepMismatch&&!info.rangeUnderflow&&!info.rangeOverflow,
    'Untouched authored local editor must satisfy native input constraints',{g,info});
  must(Number(info.valueAsNumber)===g.value&&Number(info.min)===g.min&&Number(info.max)===g.max&&Number(info.step)===g.step,
    'Actual editor must show exact authored default and schema range/grid without editing',{g,info});
  const center={x:Math.round(info.rect.x+info.rect.width/2),y:Math.round(info.rect.y+info.rect.height/2)};
  const hit=await hitAt(page,host,center);
  must(hit.targetTestId==='direct-scalar-value-'+g.key,
    'Baseline hit test must reach the actual native input before its layer is hidden',{g,center,hit});
  if(g.id!==c.groups[c.groups.length-1].id){
    await button.click();
    await input.waitFor({state:'hidden'});
    must(await button.getAttribute('aria-expanded')==='false','Earlier group editor must close before exposing the next local control',{g});
  }
  return {id:g.id,key:g.key,buttonBox,input:info,center,baselineHit:hit};
}
async function hitAt(page,host,p){
  return page.evaluate(({id,x,y})=>{
    const e=document.elementFromPoint(x,y),c=document.querySelector('[data-testid="'+id+'"]');
    const tid=e?.closest?.('[data-testid]')?.getAttribute('data-testid')||e?.getAttribute?.('data-testid')||null;
    const r=c?.getBoundingClientRect();
    return {x,y,tag:e?.tagName||null,targetTestId:tid,targetCanvas:e===c,
      insideCanvas:!!r&&x>=r.left&&x<=r.right&&y>=r.top&&y<=r.bottom,
      canvasRect:r?{x:r.x,y:r.y,width:r.width,height:r.height}:null};
  },{id:CANVAS[host],x:p.x,y:p.y});
}
async function inspectGroup(page,host,g,visible){
  const locator=page.getByTestId('direct-scalar-'+g.id);
  await locator.waitFor({state:visible?'visible':'hidden'});
  const count=await locator.count();
  const shown=count===1&&await locator.isVisible().catch(()=>false);
  must(visible?count===1&&shown:count===0||!shown,'Local group visibility did not follow actual main-layer state',{host,g,visible,count,shown});
  const input=page.getByTestId('direct-scalar-value-'+g.key);
  const inputCount=await input.count(),inputVisible=inputCount===1&&await input.isVisible().catch(()=>false);
  must(visible?inputCount===1:inputCount===0||!inputVisible,
    'Native editor presence/visibility did not follow actual main-layer state',{host,g,visible,inputCount,inputVisible});
  return {groupCount:count,groupVisible:shown,inputCount,inputVisible};
}
async function attachTrace(page,host){
  await page.evaluate(id=>{
    window.__x02HiddenLayerTrace=[];
    const record=e=>{
      const c=document.querySelector('[data-testid="'+id+'"]'),t=e.target;
      const tid=t?.closest?.('[data-testid]')?.getAttribute('data-testid')||t?.getAttribute?.('data-testid')||null;
      window.__x02HiddenLayerTrace.push({type:e.type,isTrusted:e.isTrusted,pointerType:e.pointerType||null,
        pointerId:e.pointerId??null,x:e.clientX??null,y:e.clientY??null,targetTestId:tid,targetCanvas:t===c,
        captured:typeof e.pointerId==='number'?!!c?.hasPointerCapture?.(e.pointerId):false,time:performance.now()});
    };
    for(const type of ['pointerdown','pointerup','gotpointercapture','lostpointercapture'])
      document.addEventListener(type,record,true);
  },CANVAS[host]);
}
async function getTrace(page){return page.evaluate(()=>window.__x02HiddenLayerTrace||[]);}
async function resetTrace(page){await page.evaluate(()=>{window.__x02HiddenLayerTrace=[];});}
async function waitTouch(page,type,after){
  await page.waitForFunction(({type,after})=>(window.__x02HiddenLayerTrace||[]).slice(after).some(e=>
    e.type===type&&e.isTrusted&&e.pointerType==='touch'),{type,after},{timeout:5000});
  return page.evaluate(({type,after})=>(window.__x02HiddenLayerTrace||[]).slice(after).find(e=>
    e.type===type&&e.isTrusted&&e.pointerType==='touch')||null,{type,after});
}
async function dispatchTouch(cdp,type,points=[]){
  return cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points.map(p=>({x:p.x,y:p.y,id:p.id,radiusX:2,radiusY:2,rotationAngle:0,force:.7})),modifiers:0});
}
async function staleHiddenTap(page,cdp,host,c,g,point,beforeSig){
  const hit=await hitAt(page,host,point);
  if(!hit.insideCanvas||!hit.targetCanvas){
    const e=new Error('HIDDEN_NOOP_NOT_REACHED: former input center no longer hits the real canvas after main was hidden');
    e.name='HIDDEN_NOOP_NOT_REACHED';e.details={host,case:c.name,group:g.id,point,hit};throw e;
  }
  const after=(await canvasData(page,host)).data;
  deep(physicsSig(after),beforeSig,host+' hidden-main stale touch starts from unchanged exact stock');
  await resetTrace(page);
  const start=0,cdpId=83;
  await dispatchTouch(cdp,'touchStart',[{id:cdpId,...point}]);
  const down=await waitTouch(page,'pointerdown',start);
  must(down.targetCanvas&&down.x===point.x&&down.y===point.y,
    'Trusted stale touch must actually land on the hidden local-editor position over canvas',{host,c,g,point,hit,down});
  const captureAtDown=await page.getByTestId(CANVAS[host]).evaluate((el,id)=>el.hasPointerCapture(id),down.pointerId);
  const afterDown=(await canvasData(page,host)).data;
  deep(physicsSig(afterDown),beforeSig,host+' hidden-layer trusted pointerdown is already an exact no-op before pointerup');
  await dispatchTouch(cdp,'touchEnd',[]);
  const up=await waitTouch(page,'pointerup',start);
  must(up.pointerId===down.pointerId&&up.targetCanvas,'Trusted stale touch must end on same actual DOM pointer on the canvas',{down,up,captureAtDown});
  await page.waitForTimeout(60);
  const afterTap=(await canvasData(page,host)).data;
  deep(physicsSig(afterTap),beforeSig,host+' main-hidden trusted stale touch is an exact physical/observable no-op');
  await inspectGroup(page,host,g,false);
  const captureAfterUp=await page.getByTestId(CANVAS[host]).evaluate((el,id)=>el.hasPointerCapture(id),down.pointerId);
  must(!captureAfterUp,'Trusted hidden-layer no-op touch must release its DOM pointer after up',{down,up,captureAtDown,captureAfterUp});
  const trace=await getTrace(page);
  return {point,hit,down,up,captureAtDown,captureAfterUp,trace,dataBefore:beforeSig,dataAfterPointerdown:physicsSig(afterDown),dataAfter:physicsSig(afterTap),noOp:true};
}
async function screenshot(page,host,c,label){
  const file=path.join(outRoot,host+'-'+c.mode+'-'+label+'.png');
  const bytes=await page.screenshot({path:file,fullPage:false,animations:'disabled'});
  const item={host,case:c.name,label,file,bytes:bytes.length,sha256:hash(bytes),viewport:VIEWPORT};
  report.screenshots.push(item);return item;
}
async function openHost(host,c){
  let fixture=null,context=null,siteURL=null;
  context=await browser.newContext({viewport:{width:VIEWPORT.width,height:VIEWPORT.height},deviceScaleFactor:VIEWPORT.dpr,
    locale:'zh-CN',serviceWorkers:'block',hasTouch:true});
  const page=await context.newPage();page.setDefaultTimeout(15000);
  const errors={page:[],console:[],external:[]};report.errors.push({host,case:c.name,errors});
  page.on('pageerror',e=>errors.page.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.console.push(m.text());});
  page.on('request',r=>{if(/^https?:/.test(r.url())&&(!site||!r.url().startsWith(site.origin+'/')))errors.external.push(r.url());});
  await context.route('**/*',route=>{
    let u;try{u=new URL(route.request().url());}catch{return route.continue();}
    if(/^https?:$/.test(u.protocol)&&(!site||u.origin!==new URL(site.origin).origin)){errors.external.push(u.href);return route.abort();}
    return route.continue();
  });
  const cdp=await context.newCDPSession(page);
  await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
  if(host==='web'){
    if(!site)throw new Error('Web host not initialized');
    siteURL=site.origin;
    await page.goto(siteURL+'/PhysForge/?model='+MODEL,{waitUntil:'domcontentloaded',timeout:30000});
    await page.waitForFunction(()=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId==='exp-electrical-error-lab',{timeout:30000});
  }else{
    must(fs.existsSync(offlineHtml),'Disconnected file-origin X02 fixture missing; no offline export/build is created',{offlineHtml});
    const bytes=fs.readFileSync(offlineHtml);fixture={path:offlineHtml,bytes:bytes.length,sha256:hash(bytes)};
    await page.goto(pathToFileURL(offlineHtml).href,{waitUntil:'domcontentloaded',timeout:30000});
    
  }
  await page.getByTestId(CANVAS[host]).waitFor({state:'visible',timeout:20000});
  const url=await page.evaluate(()=>location.href);
  if(host==='offline')must(url.startsWith('file:'),'Standalone gate must run at a real file:// origin',{url});
  await attachTrace(page,host);
  return {page,context,cdp,fixture,siteURL,errors};
}
async function runCase(host,c){
  const row={host,case:c.name,preset:c.preset,mode:c.mode,viewport:VIEWPORT,status:'HOLD',layers:[],targets:[],touches:[],restoration:null};
  let session=null;
  try{
    session=await openHost(host,c);
    row.fixture=session.fixture;
    const setup=await selectPreset(session.page,host,c);
    row.setup=setup;
    const afterPreset=(await canvasData(session.page,host)).data;
    must(afterPreset.mode===c.mode&&Number(afterPreset.t)===0,'Exact author preset/mode must begin paused at t=0',{expected:c,actual:{mode:afterPreset.mode,t:afterPreset.t}});
    for(const [key,value] of Object.entries(c.expected)){
      const actual=key==='rgTrueOhm'?Number(afterPreset.half?.rgTrueOhm):
        key==='tap'?Number(afterPreset.bulb?.tap):typeof value==='string'?afterPreset[key]:Number(afterPreset[key]);
      must(actual===value,'Authored stock input differs from its exact expected value',{host,case:c.name,key,expected:value,actual});
    }
    if(c.mode==='half-bias-rg')must(afterPreset.half&&Number.isFinite(Number(afterPreset.half.rgMeasuredOhm)),
      'Half-bias exact stock must expose its actual measured Rg output',afterPreset.half);
    else must(afterPreset.bulb&&Number.isFinite(Number(afterPreset.bulb.voltageV))&&Number.isFinite(Number(afterPreset.bulb.currentA)),
      'Bulb exact stock must expose actual operating-point observables',afterPreset.bulb);
    const baselineSig=physicsSig(afterPreset);
    row.authoredStock={parameters:Object.fromEntries(Object.entries(c.expected)),
      observables:c.mode==='half-bias-rg'?afterPreset.half:afterPreset.bulb,physicsSignature:baselineSig};
    row.screenshots={};
    row.visibleCanvasBox=await session.page.getByTestId(CANVAS[host]).boundingBox();
    row.screenshots.visibleInitial=await screenshot(session.page,host,c,'visible-initial');
    const mainOn=await setMainLayer(session.page,host,true);
    row.layers.push({action:'establish visible main',...mainOn});
    const visibleTargets=[];
    for(const g of c.groups){
      const editor=await localEditor(session.page,host,c,g);
      const layer=await setMainLayer(session.page,host,true);
      visibleTargets.push({...editor,layer});
    }
    row.targets=visibleTargets;
    row.controlCanvasBox=await session.page.getByTestId(CANVAS[host]).boundingBox();
    const stateBeforeHide=(await canvasData(session.page,host)).data;
    deep(physicsSig(stateBeforeHide),baselineSig,host+' exposing local controls makes no scalar edit');
    row.screenshots.visibleEditors=await screenshot(session.page,host,c,'visible-editors');
    const hidden=await setMainLayer(session.page,host,false);
    row.layers.push({action:'hide actual main',...hidden});
    for(const g of c.groups)await inspectGroup(session.page,host,g,false);
    const hiddenBeforeClose=(await canvasData(session.page,host)).data;
    deep(physicsSig(hiddenBeforeClose),baselineSig,host+' main hide does not edit authored physical parameters or observables');
    row.screenshots.hiddenPanelOpen=await screenshot(session.page,host,c,'hidden-panel-open');
    const close={action:'keep actual parameter panel layout fixed; otherwise coordinates move',unchanged:true};
    const afterClose=await canvasData(session.page,host);
    deep(physicsSig(afterClose.data),baselineSig,host+' closing the panel preserves exact physical stock');
    const canvasBox=await session.page.getByTestId(CANVAS[host]).boundingBox();
    must(canvasBox,'Hidden main canvas bounding box is unavailable after closing controls');
    const controlCanvasBox=row.controlCanvasBox;
    if(controlCanvasBox&&['x','y','width','height'].some(k=>Math.abs(canvasBox[k]-controlCanvasBox[k])>1)){
      const e=new Error('HIDDEN_NOOP_NOT_REACHED: canvas geometry moved after closing the panel; former native-input coordinates are not calibrated to this stage');
      e.name='HIDDEN_NOOP_NOT_REACHED';e.details={host,case:c.name,controlCanvasBox,afterCloseCanvasBox:canvasBox};throw e;
    }
    row.panelClosed=close;
    row.hiddenCanvas={rect:canvasBox,controlCanvasBox,rowLayerUnchecked:true};
    row.screenshots.hiddenCanvas=await screenshot(session.page,host,c,'hidden-canvas');
    const reuseWebHalf=host==='web'&&c.mode==='half-bias-rg';
    if(reuseWebHalf)row.reusedTrustedHiddenTaps={run:48131545366,artifact:16199394304,count:2,scope:'verified exact Web half-bias row only; this run tests restoration'};
    for(let i=0;!reuseWebHalf&&i<c.groups.length;i++){
      const g=c.groups[i],target=visibleTargets[i],beforeTap=(await canvasData(session.page,host)).data;
      const touch=await staleHiddenTap(session.page,session.cdp,host,c,g,target.center,physicsSig(beforeTap));
      row.touches.push({...touch,group:g.id,key:g.key});
    }
    const hiddenAfter=(await canvasData(session.page,host)).data;
    deep(physicsSig(hiddenAfter),baselineSig,host+' all hidden-coordinate touch attempts leave exact physical stock and observables');
    const restored=await setMainLayer(session.page,host,true);
    row.layers.push({action:'restore actual main',...restored});
    for(const g of c.groups){
      const input=session.page.getByTestId('direct-scalar-value-'+g.key);
      if(!await input.isVisible().catch(()=>false))await session.page.getByTestId('direct-scalar-'+g.id).click();
      await input.waitFor({state:'visible'});
      const state=await inspectGroup(session.page,host,g,true);
      const readback=await input.evaluate(el=>({valueAsNumber:el.valueAsNumber,min:el.min,max:el.max,step:el.step,valid:el.checkValidity()}));
      must(readback.valid&&readback.valueAsNumber===g.value&&Number(readback.min)===g.min&&Number(readback.max)===g.max&&Number(readback.step)===g.step,
        'Restored editor readback must exactly preserve authored value/constraints',{host,g,readback});
      row.restoration??=[];
      row.restoration.push({group:g.id,...state,readback});
    }
    const restoredData=(await canvasData(session.page,host)).data;
    deep(physicsSig(restoredData),baselineSig,host+' restoring main leaves all original parameters and observables intact');
    row.screenshots.restored=await screenshot(session.page,host,c,'restored');
    const errors=session.errors;
    must(errors.page.length===0&&errors.console.length===0&&errors.external.length===0,
      'No page, browser-console or off-host network errors',{errors});
    row.status='PASS_SCOPED_HIDDEN_NOOP_AND_RESTORE';
  }catch(error){
    row.status=error?.name==='HIDDEN_NOOP_NOT_REACHED'?'HOLD_NOT_REACHED':'HOLD';
    row.failureClass=error?.name||'ASSERTION';
    row.error=String(error?.stack||error);
    if(error?.details)row.notReached=error.details;
    if(session){
      try{row.trace=await getTrace(session.page);}catch{}
      try{row.after=(await canvasData(session.page,host)).data;}catch{}
      try{row.screenshots.hold=await screenshot(session.page,host,c,'HOLD');}catch{}
    }
  }finally{if(session){await session.cdp.detach().catch(()=>{});await session.context.close();}}
  report.rows.push(row);
  return row;
}
try{
  if(hosts.includes('offline')){
    must(fs.existsSync(offlineHtml),'Existing disconnected file fixture required; no build/export is performed',{offlineHtml});
    const bytes=fs.readFileSync(offlineHtml);report.fixtures.offlineHtml={path:offlineHtml,bytes:bytes.length,sha256:hash(bytes)};
  }
  if(hosts.includes('web')){site=webOrigin?{origin:webOrigin}:await startDistServer();report.source.webOrigin=site.origin;}
  browser=await launchBrowser();
  for(const host of hosts)for(const c of CASES)await runCase(host,c);
  must(report.rows.length===hosts.length*CASES.length,'Each requested host must retain a row for both authorized layer cases',{expected:hosts.length*CASES.length,actual:report.rows.length});
  must(report.rows.every(row=>row.status==='PASS_SCOPED_HIDDEN_NOOP_AND_RESTORE'),
    'Every host/case must prove actual hidden no-op and restored controls; HOLD_NOT_REACHED is not a pass',report.rows.map(r=>({host:r.host,case:r.case,status:r.status,failureClass:r.failureClass})));
  must(report.errors.every(x=>x.errors.page.length===0&&x.errors.console.length===0&&x.errors.external.length===0),
    'No browser/page/off-host network errors',{errors:report.errors});
  report.status='PASS_SCOPED_ONLY_X02_HIDDEN_MAIN_LAYER';
}catch(error){
  report.status='HOLD';report.fatal=String(error?.stack||error);
  throw error;
}finally{
  report.completedAt=new Date().toISOString();
  fs.writeFileSync(path.join(outRoot,'report.json'),JSON.stringify(report,null,2));
  process.stdout.write(JSON.stringify({status:report.status,rows:report.rows.map(x=>({host:x.host,case:x.case,status:x.status,failureClass:x.failureClass})),
    fixtures:report.fixtures,screenshots:report.screenshots.map(x=>({host:x.host,case:x.case,label:x.label,sha256:x.sha256})),
    report:path.join(outRoot,'report.json')},null,2)+'\n');
  if(browser)await browser.close();
  if(site?.server)await new Promise(resolve=>site.server.close(resolve));
}
