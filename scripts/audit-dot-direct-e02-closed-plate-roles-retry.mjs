#!/usr/bin/env node
/**
 * Retry-only E02 delta for the two R253 holds: a genuine hidden-plates tap at
 * the former area handle (no pointer movement; exact view/state invariant) and
 * the closed-source U0 local scalar with its authored label. Does not replay
 * the already-passed area edge or dielectric scalar edits.
 *
 * Requires an existing approved public Web dist and exact disconnected HTML:
 *   node scripts/audit-dot-direct-e02-closed-plate-roles-retry.mjs --offline-html=/path/e02.html
 * No build, Actions, product changes, other presets, or user device.
 */
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const MODEL='em-capacitor-millikan';
const PRESET='closed-switch-const-u';
const EPS0=8.8541878128e-12, AREA0=.04, M_PER_M=70, DENSITY=.24;
const ARGS=Object.fromEntries(process.argv.slice(2).filter(x=>x.startsWith('--')).map(x=>{
  const k=x.slice(2).split('=',1)[0];return[k,x.includes('=')?x.slice(x.indexOf('=')+1):'true'];
}));
if(ARGS.help==='true'){
  console.log('Retry-only: requires --offline-html=/absolute/path/e02.html; optional --web-origin=..., --out=.... Only tests hidden-plates tap and closed U0 local scalar.');
  process.exit(0);
}
if(!ARGS['offline-html'])throw new Error('Missing --offline-html; disconnected file-origin retry is mandatory.');
const HTML=path.resolve(ARGS['offline-html']);
if(!fs.existsSync(HTML)||!fs.statSync(HTML).isFile())throw new Error('Standalone HTML missing: '+HTML);
const OUT=path.resolve(ARGS.out||'artifacts/dot-direct-e02-closed-plate-roles-retry');
fs.mkdirSync(OUT,{recursive:true});
const STOCK={
  switchMode:'closed-const-u',groundMode:'bottom',sourceVoltageU0:200,
  distanceMm:16,refDistanceMm:20,areaRatioS:.85,refAreaRatioS:1,
  dielectricEr:2.5,refDielectricEr:1,probeFracP:.5,oilDropEnabled:false,
  dropChargeSteps:2,dropMassScale:1,stokesDrag:4
};
const SOURCES=[
 'simulations/em-capacitor-millikan/PHYSICS_SPEC.md',
 'simulations/em-capacitor-millikan/engine.ts',
 'simulations/em-capacitor-millikan/plugin.ts',
 'simulations/em-capacitor-millikan/presets.ts',
 'apps/web/src/components/DirectScalarControls.tsx',
 'apps/web/src/components/SimulationStage.tsx',
 'apps/singlefile-exporter/src/SingleFileApp.tsx',
 'scripts/audit-dot-direct-e02-closed-plate-roles-retry.mjs'
];
const report={
 schema:'physforge.dot-direct.e02-closed-plate-roles-retry.v1',
 retryOnly:true,
 mission:'Only R253 HOLD follow-ups: hidden plates former-area-handle no-move native tap and closed-mode U0 local scalar.',
 model:MODEL,preset:PRESET,
 scope:[
   'hidden plates layer: genuine native click/tap at actual current-stock top-plate-area handle coordinate; no pointer displacement; compare complete rendered physical state and exact camera before/after',
   'closed-switch-const-u: open actual U0 object-local scalar control, verify authored label/range/unit, submit U0=250V, independently recompute C/Q/U/E/φ/energy and readouts in both Web and disconnected file://'
 ],
 exclusions:[
   'areaRatioS drag and dielectricEr scalar edit already passed R253; deliberately NOT_RUN here',
   'all other presets/modes and all oil-drop/Millikan scenarios',
   'other viewport/presentation/DPR/browser engines; real touch hardware',
   'formal A–G/full E02 model acceptance',
   'build/Actions, private Actions, local device, S03'
 ],
 fixture:{stock:STOCK,onlyEdits:['none: hidden-layer tap','sourceVoltageU0 200→250 V']},
 provenance:{head:null,productBuildSha:process.env.PHYSFORGE_BUILD_SHA||null,productSourceSha:process.env.PHYSFORGE_PRODUCT_SHA||null,githubSha:process.env.GITHUB_SHA||null,sourceFiles:[],standalone:{path:HTML,bytes:fs.statSync(HTML).size,sha256:null},webOrigin:ARGS['web-origin']||'existing public Web dist via visual-audit.mjs'},
 environments:{},crossHost:{},status:'HOLD',completedAt:null
};

function git(a){try{return execFileSync('git',a,{encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim();}catch{return null;}}
function digest(bytes){return createHash('sha256').update(bytes).digest('hex');}
function fileInfo(f){const b=fs.readFileSync(f);return{path:f,bytes:b.length,sha256:digest(b)};}
function sourceInfo(f){return{path:f,gitBlob:git(['rev-parse','HEAD:'+f])};}
function must(ok,msg,details){if(!ok)throw new Error(msg+(details===undefined?'':': '+JSON.stringify(details)));}
function close(label,a,b,tol=2e-8){must(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=tol*Math.max(1,Math.abs(a),Math.abs(b)),label,{actual:a,expected:b,tolerance:tol});}
function shown(label,a,b){must(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=.00051,label+' visible rounded value differs',{actual:a,expected:b});}
function parse(raw,label){must(raw,'Missing '+label);try{return JSON.parse(raw);}catch(e){throw Error('Invalid '+label+': '+String(e));}}
function canvas(page,host){return page.getByTestId(host==='file'?'sf-canvas':'simulation-canvas');}
async function snap(page,host){
  const c=canvas(page,host),[raw,view,box]=await Promise.all([c.getAttribute('data-capacitor-rendered'),c.getAttribute('data-capacitor-view'),c.boundingBox()]);
  const state=parse(raw,'data-capacitor-rendered'),camera=parse(view,'data-capacitor-view');
  must(box&&camera.width>0&&camera.height>0&&camera.scale>0,'measured viewport is not valid',{box,camera});
  return{state,camera,box};
}
function expectedPhysics(p){
  const d=p.distanceMm/1000,area=AREA0*p.areaRatioS,c=EPS0*p.dielectricEr*area/d,u=p.sourceVoltageU0;
  const q=c*u,ey=-u/d,phiBottom=p.groundMode==='bottom'?0:p.groundMode==='top'?-u:-u/2;
  return{capacitancePF:c*1e12,chargeNC:q*1e9,voltageV:u,fieldEy:ey,
    phiBottomV:phiBottom,phiTopV:phiBottom+u,phiPV:phiBottom+u*p.probeFracP,storedEnergyUJ:.5*c*u*u*1e6};
}
function checkPhysics(s,o,label){
  for(const k of ['capacitancePF','chargeNC','voltageV','fieldEy','phiPV','storedEnergyUJ'])close(label+' '+k,s[k],o[k]);
  close(label+' Δφ',s.phiTopV-s.phiBottomV,o.voltageV,1e-11);
}
function assertUnchangedExcept(before,after,key,label){
  for(const k of Object.keys(STOCK))if(k!==key)must(Object.is(before[k],after[k]),label+' changed unrelated input '+k,{before:before[k],after:after[k]});
  must(after.t===before.t,label+' changed simulation time',{before:before.t,after:after.t});
}
async function sameCamera(a,b,label){
  for(const k of ['width','height','scale','offsetX','offsetY'])must(Object.is(a[k],b[k]),label+' changed camera '+k,{before:a[k],after:b[k]});
}
async function openPanel(page,host){
  if(host==='file'){
    const p=page.getByTestId('sf-parameter-panel');
    if(await p.getAttribute('hidden')!==null){const t=page.getByTestId('sf-toggle-parameters');must(await t.count()===1,'standalone panel toggle missing');await t.click();}
    await page.waitForFunction(()=>{const p=document.querySelector('[data-testid="sf-parameter-panel"]');return p&&!p.hidden;});
  }else must(await page.getByTestId('right-control-panel').isVisible(),'Web parameter panel hidden');
}
async function selectStock(page,host){
  await openPanel(page,host);
  if(host==='file'){
    const b=page.locator('[data-testid="sf-preset-list"] [data-preset-id="'+PRESET+'"]');
    must(await b.count()===1,'exact file stock preset control missing');await b.click();
  }else{
    const s=page.getByTestId('preset-select');must(await s.count()===1,'Web stock selector missing');await s.selectOption(PRESET,{force:true});
  }
  const id=host==='file'?'sf-canvas':'simulation-canvas';
  await page.waitForFunction(({id,expected})=>{
    const c=document.querySelector('[data-testid="'+id+'"]'),s=JSON.parse(c?.getAttribute('data-capacitor-rendered')||'null');
    return s&&s.t===0&&s.switchMode===expected.switchMode&&s.groundMode===expected.groundMode
      &&s.sourceVoltageU0===expected.sourceVoltageU0&&s.distanceMm===expected.distanceMm
      &&s.areaRatioS===expected.areaRatioS&&s.dielectricEr===expected.dielectricEr&&!s.oilDropEnabled;
  },{id,expected:STOCK},{timeout:20000});
}
function point(camera,box,world){
  const ppm=Math.min(camera.width,camera.height)*DENSITY*camera.scale;
  const x=.45*camera.width+camera.offsetX+world.x*ppm;
  const y=.5*camera.height+camera.offsetY-world.y*ppm;
  return{x:box.x+x*box.width/camera.width,y:box.y+y*box.height/camera.height};
}
function formerAreaHandle(state){
  const half=state.distanceMm*.001*M_PER_M/2,left=-1.5+3*(1-state.areaRatioS);
  return{x:left,y:half};
}
async function screenshot(page,host,name){
  const f=path.join(OUT,host+'-'+name+'.png'),b=await page.screenshot({path:f,fullPage:true});
  return{path:f,bytes:b.length,sha256:digest(b)};
}
async function setPlates(page,host,on){
  if(host==='file'){
    const e=page.getByTestId('sf-layer-plates');must(await e.count()===1,'standalone plates layer checkbox missing');
    if(await e.isChecked()!==on)await e.click();
  }else{
    const details=page.locator('details').filter({hasText:'更多参数与图层'}).first();
    must(await details.count()===1,'Web layers disclosure missing');
    if(!(await details.evaluate(e=>e.open)))await details.locator('summary').click();
    const e=page.locator('[data-testid="right-control-panel"] label').filter({hasText:'可拖动平行极板与电介质'}).locator('input[type=checkbox]');
    must(await e.count()===1,'Web plates layer control missing');
    if(await e.isChecked()!==on)await e.click();
  }
  await page.waitForTimeout(80);
}
async function hiddenHandleTap(page,host){
  const beforeHide=await snap(page,host);
  const xy=point(beforeHide.camera,beforeHide.box,formerAreaHandle(beforeHide.state));
  const canvasId=host==='file'?'sf-canvas':'simulation-canvas';
  await setPlates(page,host,false);
  must(await page.evaluate(({x,y,id})=>document.elementFromPoint(x,y)?.getAttribute('data-testid')===id,{...xy,id:canvasId}),
    'former handle tap no longer targets actual model canvas',{xy});
  // Move to the exact coordinate before installing the baseline. This is a hover only;
  // the camera/physics state immediately before the tap is captured below.
  await page.mouse.move(xy.x,xy.y);
  await page.waitForTimeout(80);
  const cursor=await canvas(page,host).evaluate(e=>e.style.cursor);
  must(cursor!=='pointer','hidden top-plate-area still advertises an active handle',{cursor});
  for(const group of ['capacitor-dielectric','capacitor-source-u0']){
    const b=page.getByTestId('direct-scalar-'+group);
    if(await b.count())must(!(await b.isVisible()),'plates-bound scalar group remained visible with plates hidden',{group});
  }
  const baseline=await snap(page,host);
  await page.evaluate(id=>{
    const c=document.querySelector('[data-testid="'+id+'"]');if(!c)throw Error('canvas missing');
    window.__e02HiddenTapEvents=[];
    for(const type of ['pointerdown','pointerup','gotpointercapture'])
      c.addEventListener(type,e=>window.__e02HiddenTapEvents.push({type:e.type,trusted:e.isTrusted,pointerType:e.pointerType,pointerId:e.pointerId,captured:c.hasPointerCapture?.(e.pointerId)||false}),true);
  },canvasId);
  // A true no-displacement browser click: unlike the previous drag attempt, this must
  // not initiate the background-pan route or move the viewport.
  await page.mouse.down();
  await page.mouse.up();
  await page.waitForTimeout(80);
  const after=await snap(page,host);
  must(JSON.stringify(after.state)===JSON.stringify(baseline.state),'hidden former-handle tap changed the model state',{before:baseline.state,after:after.state});
  await sameCamera(baseline.camera,after.camera,'hidden former-handle tap');
  const events=await page.evaluate(()=>window.__e02HiddenTapEvents||[]);
  const down=events.find(e=>e.type==='pointerdown'&&e.trusted&&e.pointerType==='mouse');
  const up=events.find(e=>e.type==='pointerup'&&e.trusted&&e.pointerType==='mouse');
  must(down&&up&&down.pointerId===up.pointerId,'hidden-area interaction was not a real browser mouse tap',{events});
  await setPlates(page,host,true);
  const restored=await snap(page,host);
  must(restored.state.areaRatioS===STOCK.areaRatioS&&restored.state.t===0,'restoring plates changed area or simulation state');
  return{status:'PASS',target:'actual former top-plate-area handle coordinate',cursorWhileHidden:cursor,
    nativeEvents:{down,up,all:events},renderedStateUnchanged:true,cameraBefore:baseline.camera,cameraAfter:after.camera,
    screenshot:await screenshot(page,host,'hidden-plates-former-area-handle-tap')};
}
async function actualParam(page,host,key){
  const id=(host==='file'?'sf-param-':'param-slider-')+key,e=page.getByTestId(id);
  must(await e.count()===1,'actual native model parameter field absent',{host,key});return Number(await e.inputValue());
}
async function visibleReadout(page,host,key){
  const id=(host==='file'?'sf-capacitor-':'capacitor-')+key,e=page.getByTestId(id);
  must(await e.count()===1&&await e.isVisible(),'actual rendered model readout unavailable '+id);
  const text=(await e.textContent())||'',match=text.match(/[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/i);
  must(match,'readout is not numeric '+id+': '+text);
  return{value:Number(match[0]),text:text.trim()};
}
async function checkVisible(page,host,s,o){
  const values={};
  for(const key of ['voltageV','fieldEy','phiPV','chargeNC'])values[key]=await visibleReadout(page,host,key);
  for(const key of Object.keys(values))shown('visible '+key,values[key].value,o[key]);
  const ground=host==='web'?await page.locator('#param-groundMode').inputValue():
    await page.locator('[data-testid="sf-parameter-panel"] select').evaluateAll(es=>{
      const e=es.find(x=>{const values=Array.from(x.options).map(o=>o.value);return values.includes('top')&&values.includes('bottom')&&values.includes('none');});
      return e?.value??null;
    });
  must(ground===s.groundMode,'ground control was not synchronized',{actual:ground,expected:s.groundMode});
  return{groundMode:ground,readouts:values};
}
async function u0LabelEdit(page,host){
  const before=await snap(page,host),button=page.getByTestId('direct-scalar-capacitor-source-u0');
  must(await button.count()===1&&await button.isVisible(),'closed U0 object-local group is not observable',{count:await button.count(),visible:await button.isVisible().catch(()=>false)});
  const buttonRect=await button.boundingBox(),canvasRect=before.box;
  must(buttonRect&&buttonRect.x>=canvasRect.x&&buttonRect.y>=canvasRect.y
    &&buttonRect.x+buttonRect.width<=canvasRect.x+canvasRect.width
    &&buttonRect.y+buttonRect.height<=canvasRect.y+canvasRect.height,
    'U0 scalar trigger not positioned on the actual model viewport',{buttonRect,canvasRect});
  await button.click();
  must(await button.getAttribute('aria-expanded')==='true','U0 local editor did not open');
  const input=page.getByTestId('direct-scalar-value-sourceVoltageU0');
  must(await input.count()===1&&await input.isVisible(),'actual local U0 input missing');
  const attrs=await input.evaluate(e=>({type:e.type,min:e.min,max:e.max,step:e.step,label:e.closest('form')?.querySelector('label')?.textContent?.trim()||''}));
  must(attrs.type==='number'&&attrs.min==='-400'&&attrs.max==='400'&&attrs.step==='10','incorrect native U0 schema',{attrs});
  must(attrs.label==='恒压电源 U₀ (V)','local control is not visibly named as the closed constant-voltage source',{actual:attrs.label,expected:'恒压电源 U₀ (V)'});
  await input.fill('250');
  const form=input.locator('xpath=ancestor::form[1]');must(await form.count()===1,'local U0 form absent');
  await form.locator('button[type="submit"]').click();
  const cid=host==='file'?'sf-canvas':'simulation-canvas';
  await page.waitForFunction(id=>{
    const s=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.getAttribute('data-capacitor-rendered')||'null');
    return s&&s.t===0&&s.switchMode==='closed-const-u'&&s.sourceVoltageU0===250;
  },cid,{timeout:12000});
  const after=await snap(page,host);
  assertUnchangedExcept(before.state,after.state,'sourceVoltageU0','U0 object-local edit');
  await sameCamera(before.camera,after.camera,'U0 scalar edit');
  const p={...STOCK,sourceVoltageU0:250,probeFracP:await actualParam(page,host,'probeFracP')},o=expectedPhysics(p);
  checkPhysics(after.state,o,'U0 at fixed-U closed fixture');
  close('U0 parameter panel synchronizes',await actualParam(page,host,'sourceVoltageU0'),250,1e-12);
  const visible=await checkVisible(page,host,after.state,o);
  return{status:'PASS',group:'capacitor-source-u0',key:'sourceVoltageU0',value:250,inputSchema:attrs,
    buttonRect,canvasRect,before:before.state,after:after.state,oracle:o,visible,
    cameraBefore:before.camera,cameraAfter:after.camera,screenshot:await screenshot(page,host,'u0-actual-label-250v')};
}
async function hostRun(browser,host,url,allowedOrigin){
  const result={host,url,status:'HOLD',actions:[],errors:{console:[],page:[],http:[],external:[]}};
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
    const cid=host==='file'?'sf-canvas':'simulation-canvas';
    await page.waitForFunction(id=>{const c=document.querySelector('[data-testid="'+id+'"]');return Boolean(c?.getAttribute('data-capacitor-rendered')&&c?.getAttribute('data-capacitor-view'));},cid,{timeout:30000});
    if(host==='web')await page.waitForFunction(model=>document.querySelector('[data-testid="app-shell"]')?.getAttribute('data-model-id')===model,MODEL,{timeout:20000});
    await selectStock(page,host);
    const initial=await snap(page,host);
    must(initial.state.t===0&&!initial.state.oilDropEnabled,'fixture is not the exact safe static t=0 stock',{state:initial.state});
    for(const [k,v] of Object.entries(STOCK))if(k in initial.state)must(Object.is(initial.state[k],v),'stock mismatch '+k,{actual:initial.state[k],expected:v});
    const stockOracle=expectedPhysics({...STOCK,probeFracP:await actualParam(page,host,'probeFracP')});
    checkPhysics(initial.state,stockOracle,host+' stock');
    result.stock={params:STOCK,readback:initial.state,oracle:stockOracle,screenshot:await screenshot(page,host,'stock')};
    try{result.actions.push({kind:'hidden plates tap',...await hiddenHandleTap(page,host)});}
    catch(e){result.actions.push({status:'HOLD',kind:'hidden plates tap',error:String(e.stack||e)});
      try{await setPlates(page,host,true);}catch{}}
    try{result.actions.push(await u0LabelEdit(page,host));}
    catch(e){result.actions.push({status:'HOLD',kind:'U0 local scalar actual-label retry',error:String(e.stack||e)});}
    const hasErrors=Object.values(result.errors).some(a=>a.length);
    result.status=!hasErrors&&result.actions.every(a=>a.status==='PASS')?'SCOPED_PASS':'HOLD';
  }catch(e){result.failure=String(e.stack||e);result.status='HOLD';}
  finally{await ctx.close();}
  return result;
}
let browser=null,server=null,fatal=null;
try{
  report.provenance.head=git(['rev-parse','HEAD']);
  report.provenance.sourceFiles=SOURCES.map(sourceInfo);
  report.provenance.standalone.sha256=digest(fs.readFileSync(HTML));
  const pinned=process.env.PHYSFORGE_PRODUCT_SHA||process.env.GITHUB_SHA||null;
  if(pinned&&report.provenance.head&&pinned!==report.provenance.head)throw Error('Product source pin does not match exact checkout HEAD.');
  if(process.env.PHYSFORGE_BUILD_SHA&&report.provenance.head&&process.env.PHYSFORGE_BUILD_SHA!==report.provenance.head)throw Error('Web build SHA does not match exact checkout HEAD.');
  if(!ARGS['web-origin']){server=await startDistServer();ARGS['web-origin']=server.origin;}
  const origin=new URL(ARGS['web-origin']);if(!['http:','https:'].includes(origin.protocol))throw Error('--web-origin must be HTTP(S).');
  const web=new URL('/PhysForge/',origin);web.searchParams.set('model',MODEL);web.searchParams.set('audit','direct-e02-closed-roles-retry');
  browser=await launchBrowser();
  report.environments.web=await hostRun(browser,'web',web.href,origin.origin);
  report.environments.file=await hostRun(browser,'file',pathToFileURL(HTML).href,null);
  const pass=Object.values(report.environments).every(e=>e.status==='SCOPED_PASS');
  if(!pass)fatal=Error('Retry-only E02 holds remain; inspect per-action reports. No prior PASS roles were rerun.');
  else report.status='SCOPED_PASS';
  report.crossHost={hiddenTapCameraStable:Object.fromEntries(Object.entries(report.environments).map(([h,e])=>[h,e.actions.find(a=>a.kind==='hidden plates tap')?.cameraAfter??null])),
    u0Oracle:Object.fromEntries(Object.entries(report.environments).map(([h,e])=>[h,e.actions.find(a=>a.key==='sourceVoltageU0')?.oracle??null]))};
}catch(e){fatal=e;report.status='HOLD';report.failure=String(e.stack||e);}
finally{
  report.completedAt=new Date().toISOString();
  report.outputs=fs.readdirSync(OUT).filter(n=>n.endsWith('.png')).map(n=>fileInfo(path.join(OUT,n)));
  const f=path.join(OUT,'direct-e02-closed-plate-roles-retry.json');
  fs.writeFileSync(f,JSON.stringify(report,null,2));report.receipt={path:f,...fileInfo(f)};
  console.log(JSON.stringify(report,null,2));
  if(browser)await browser.close();
  if(server?.server)await new Promise(r=>server.server.close(r));
}
if(fatal)process.exitCode=1;
