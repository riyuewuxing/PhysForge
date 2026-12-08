#!/usr/bin/env node
/**
 * E02 single-stock direct-role gate: actual overlap edge (0.05 grid), hidden-plates
 * no-op, and observable object-local εr/U₀ edits for the safe closed-U preset.
 *
 * Requires an existing approved public web dist and exact standalone HTML:
 *   node scripts/audit-dot-direct-e02-closed-plate-roles.mjs --offline-html=/path/e02.html
 * No build, Actions, user device, public/private fallback, or product edits.
 */
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const MODEL='em-capacitor-millikan';
const PRESET='closed-switch-const-u';
const EPS0=8.8541878128e-12;
const AREA0=.04;
const M_PER_M=70;
const DENSITY=.24;
const args=Object.fromEntries(process.argv.slice(2).filter(x=>x.startsWith('--')).map(x=>{
  const k=x.slice(2).split('=',1)[0];return[k,x.includes('=')?x.slice(x.indexOf('=')+1):'true'];
}));
if(args.help==='true'){
  console.log('Required --offline-html=/absolute/path/e02.html; optional --web-origin=http://127.0.0.1:4173 and --out=... . Uses existing build only.');
  process.exit(0);
}
if(!args['offline-html'])throw new Error('Missing --offline-html; the disconnected file-origin host is required.');
const html=path.resolve(args['offline-html']);
if(!fs.existsSync(html)||!fs.statSync(html).isFile())throw new Error('Standalone HTML missing: '+html);
const OUT=path.resolve(args.out||'artifacts/dot-direct-e02-closed-plate-roles');
fs.mkdirSync(OUT,{recursive:true});
const SOURCE_FILES=[
  'simulations/em-capacitor-millikan/PHYSICS_SPEC.md',
  'simulations/em-capacitor-millikan/engine.ts',
  'simulations/em-capacitor-millikan/plugin.ts',
  'simulations/em-capacitor-millikan/presets.ts',
  'apps/web/src/components/DirectScalarControls.tsx',
  'apps/web/src/components/SimulationStage.tsx',
  'apps/singlefile-exporter/src/SingleFileApp.tsx',
  'scripts/audit-dot-direct-e02-closed-plate-roles.mjs'
];
const STOCK={
  switchMode:'closed-const-u',groundMode:'bottom',sourceVoltageU0:200,
  distanceMm:16,refDistanceMm:20,areaRatioS:.85,refAreaRatioS:1,
  dielectricEr:2.5,refDielectricEr:1,probeFracP:.5,oilDropEnabled:false,
  dropChargeSteps:2,dropMassScale:1,stokesDrag:4
};
const ACTIONS=[
  {kind:'area',key:'areaRatioS',value:.70,groupId:null},
  {kind:'scalar',key:'dielectricEr',value:3.5,groupId:'capacitor-dielectric'},
  {kind:'scalar',key:'sourceVoltageU0',value:250,groupId:'capacitor-source-u0'}
];
const report={
  schema:'physforge.dot-direct.e02-closed-plate-roles.v1',
  mission:'One already-used safe closed-U stock; test actual upper-plate overlap edge, hidden plates guard, and object-local dielectric/source inputs.',
  model:MODEL,preset:PRESET,scope:['areaRatioS actual plate edge at schema .05 step','hidden plates layer no-op on actual top-plate-area handle','dielectricEr object-local scalar if rendered','closed-mode sourceVoltageU0 object-local scalar if rendered'],
  exclusions:['all other presets/modes','oil-drop and Millikan states','other viewport/presentation sizes','physical touchscreen hardware','formal A-G/full model acceptance','build/Actions, private Actions, local device, S03'],
  fixture:{params:STOCK,actions:ACTIONS,expectedSequence:['areaRatioS 0.85→0.70','dielectricEr 2.5→3.5','sourceVoltageU0 200→250']},
  provenance:{head:null,productBuildSha:process.env.PHYSFORGE_BUILD_SHA||null,productSourceSha:process.env.PHYSFORGE_PRODUCT_SHA||null,githubSha:process.env.GITHUB_SHA||null,sourceFiles:[],standalone:{path:html,bytes:fs.statSync(html).size,sha256:null},webOrigin:args['web-origin']||'existing public web dist via visual-audit.mjs'},
  environments:{},crossHost:{},status:'HOLD',completedAt:null
};

function git(a){try{return execFileSync('git',a,{encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim();}catch{return null;}}
function sha(bytes){return createHash('sha256').update(bytes).digest('hex');}
function fileInfo(f){const b=fs.readFileSync(f);return{path:f,bytes:b.length,sha256:sha(b)};}
function sourceBlob(f){return{path:f,blob:git(['rev-parse','HEAD:'+f])};}
function must(ok,msg,details){if(!ok)throw new Error(msg+(details===undefined?'':': '+JSON.stringify(details)));}
function close(label,a,b,tol=2e-8){must(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=tol*Math.max(1,Math.abs(a),Math.abs(b)),label,{actual:a,expected:b,tolerance:tol});}
function shown(label,a,b){must(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=.00051,label+' rendered rounded readout mismatch',{actual:a,expected:b});}
function json(raw,label){must(raw,'Missing '+label);try{return JSON.parse(raw);}catch(e){throw Error('Invalid '+label+': '+String(e));}}
function canvas(page,host){return page.getByTestId(host==='file'?'sf-canvas':'simulation-canvas');}
async function snap(page,host){
  const c=canvas(page,host);
  const [raw,view,box]=await Promise.all([c.getAttribute('data-capacitor-rendered'),c.getAttribute('data-capacitor-view'),c.boundingBox()]);
  const s=json(raw,'capacitorRendered'),v=json(view,'capacitorView');
  must(box&&v.width>0&&v.height>0&&v.scale>0,'Canvas has no measured CSS viewport',{box,v});
  return{s,v,box};
}
function parameterSnapshot(s){return Object.fromEntries(Object.keys(STOCK).map(k=>[k,s[k]]));}
function assertSameExcept(before,after,key,label){
  for(const k of Object.keys(STOCK))if(k!==key)must(Object.is(after[k],before[k]),label+' changed unrelated model input '+k,{before:before[k],after:after[k]});
  must(after.t===before.t,label+' changed simulation time',{before:before.t,after:after.t});
  must(after.oilDropEnabled===false,label+' activated an excluded dynamic oil-drop state');
}
function oracle(p){
  const d=p.distanceMm/1000;
  const area=AREA0*p.areaRatioS;
  const c=EPS0*p.dielectricEr*area/d;
  const u=p.sourceVoltageU0;
  const q=c*u;
  const ey=-u/d;
  const phiBottom=p.groundMode==='bottom'?0:p.groundMode==='top'?-u:-u/2;
  const phiTop=phiBottom+u;
  return{
    capacitancePF:c*1e12,chargeNC:q*1e9,voltageV:u,fieldEy:ey,
    phiBottomV:phiBottom,phiTopV:phiTop,
    phiPV:phiBottom+u*p.probeFracP,storedEnergyUJ:.5*c*u*u*1e6
  };
}
function verifyPhysics(s,o,label){
  for(const k of ['capacitancePF','chargeNC','voltageV','fieldEy','phiPV','storedEnergyUJ'])close(label+' '+k,s[k],o[k]);
  close(label+' Δφ',s.phiTopV-s.phiBottomV,o.voltageV,1e-11);
}
async function viewStable(a,b,label){
  for(const k of ['width','height','scale','offsetX','offsetY'])close(label+' camera '+k,a[k],b[k],1e-9);
}
async function panel(page,host){
  if(host==='file'){
    const p=page.getByTestId('sf-parameter-panel');
    if(await p.getAttribute('hidden')!==null){const t=page.getByTestId('sf-toggle-parameters');must(await t.count()===1,'standalone parameter panel toggle missing');await t.click();}
    await page.waitForFunction(()=>{const e=document.querySelector('[data-testid="sf-parameter-panel"]');return e&&!e.hidden;});
  }else must(await page.getByTestId('right-control-panel').isVisible(),'Web parameter panel is hidden');
}
async function selectStock(page,host){
  await panel(page,host);
  if(host==='file'){
    const b=page.locator('[data-testid="sf-preset-list"] [data-preset-id="'+PRESET+'"]');
    must(await b.count()===1,'exact standalone stock button absent');await b.click();
  }else{
    const s=page.getByTestId('preset-select');must(await s.count()===1,'Web preset select absent');await s.selectOption(PRESET,{force:true});
  }
  const cid=host==='file'?'sf-canvas':'simulation-canvas';
  await page.waitForFunction(({cid,p})=>{
    const c=document.querySelector('[data-testid="'+cid+'"]');if(!c)return false;
    const s=JSON.parse(c.getAttribute('data-capacitor-rendered')||'null');
    return s&&s.t===0&&s.switchMode===p.switchMode&&s.groundMode===p.groundMode
      &&s.sourceVoltageU0===p.sourceVoltageU0&&s.distanceMm===p.distanceMm
      &&s.areaRatioS===p.areaRatioS&&s.dielectricEr===p.dielectricEr
      &&s.oilDropEnabled===false;
  },{cid,p:STOCK},{timeout:20000});
}
function uiParam(host,key){return '[data-testid="'+(host==='file'?'sf-param-':'param-slider-')+key+'"]';}
async function actualParam(page,host,key){
  const e=page.locator(uiParam(host,key));must(await e.count()===1,'exact model parameter field missing',{host,key});
  return Number(await e.inputValue());
}
function point(v,b,w){
  const ppm=Math.max(1e-6,Math.min(v.width,v.height)*DENSITY*v.scale);
  const x=.45*v.width+v.offsetX+w.x*ppm,y=.5*v.height+v.offsetY-w.y*ppm;
  return{x:b.x+x*b.width/v.width,y:b.y+y*b.height/v.height};
}
function halfGap(s){return s.distanceMm*.001*M_PER_M/2;}
function leftEdge(s){return -1.5+3*(1-s.areaRatioS);}
function areaRoute(s,target){return{handle:'top-plate-area',from:{x:leftEdge(s),y:halfGap(s)},to:{x:-1.5+3*(1-target),y:halfGap(s)}};}
async function image(page,host,name){
  const f=path.join(OUT,host+'-'+name+'.png'),b=await page.screenshot({path:f,fullPage:true});
  return{path:f,bytes:b.length,sha256:sha(b)};
}
async function setLayer(page,host,on){
  if(host==='file'){
    const e=page.getByTestId('sf-layer-plates');must(await e.count()===1,'standalone plates-layer toggle absent');
    if(await e.isChecked()!==on)await e.click();
  }else{
    const disclosure=page.locator('details').filter({hasText:'更多参数与图层'}).first();
    must(await disclosure.count()===1,'Web layers disclosure absent');
    if(!(await disclosure.evaluate(e=>e.open)))await disclosure.locator('summary').click();
    const e=page.locator('[data-testid="right-control-panel"] label').filter({hasText:'可拖动平行极板与电介质'}).locator('input[type=checkbox]');
    must(await e.count()===1,'Web plates-layer toggle absent');
    if(await e.isChecked()!==on)await e.click();
  }
  await page.waitForTimeout(80);
}
async function logNativePointer(page,host){
  const id=host==='file'?'sf-canvas':'simulation-canvas';
  await page.evaluate(id=>{
    const c=document.querySelector('[data-testid="'+id+'"]');if(!c)throw Error('canvas missing');
    window.__e02RoleEvents=[];
    for(const type of ['pointerdown','gotpointercapture','pointerup'])
      c.addEventListener(type,e=>window.__e02RoleEvents.push({type:e.type,trusted:e.isTrusted,pointerType:e.pointerType,pointerId:e.pointerId,captured:c.hasPointerCapture?.(e.pointerId)||false}),true);
  },id);
}
async function hiddenPlateNoOp(page,host){
  const before=await snap(page,host),startWorld=areaRoute(before.s,before.s.areaRatioS).from;
  const start=point(before.v,before.box,startWorld),id=host==='file'?'sf-canvas':'simulation-canvas';
  await setLayer(page,host,false);
  must(await page.evaluate(({x,y,id})=>document.elementFromPoint(x,y)?.getAttribute('data-testid')===id,{x:start.x,y:start.y,id}),
    'hidden plate location did not map to the real canvas',{start});
  await page.mouse.move(start.x,start.y);
  await page.waitForTimeout(70);
  const cursor=await canvas(page,host).evaluate(e=>e.style.cursor);
  must(cursor!=='pointer','top-plate-area still hit-testable with plates hidden',{cursor});
  for(const gid of ['capacitor-dielectric','capacitor-source-u0']){
    const b=page.getByTestId('direct-scalar-'+gid);
    if(await b.count())must(!(await b.isVisible()),'plates-layer scalar group still visible while plates hidden',{gid});
  }
  let after;
  try{
    await page.mouse.down();try{await page.mouse.move(start.x+10,start.y+7,{steps:3});}finally{await page.mouse.up();}
    await page.waitForTimeout(100);
    after=await snap(page,host);
    must(JSON.stringify(after.s)===JSON.stringify(before.s),'hidden-layer pointer changed rendered physical state',{before:before.s,after:after.s});
    await viewStable(before.v,after.v,'hidden plates no-op');
  }finally{await setLayer(page,host,true);}
  const restored=await snap(page,host);
  must(restored.s.areaRatioS===before.s.areaRatioS,'restoring plates changed the overlap input');
  const shot=await image(page,host,'plates-hidden-area-handle-noop');
  return{status:'PASS',layer:'plates',handle:'top-plate-area',cursorWhileHidden:cursor,
    before:{areaRatioS:before.s.areaRatioS,t:before.s.t},after:{areaRatioS:after?.s.areaRatioS??null,t:after?.s.t??null},
    camera:{before:before.v,after:after?.v??null},screenshot:shot};
}
async function dragArea(page,host){
  const before=await snap(page,host),target=.70,route=areaRoute(before.s,target);
  const a=point(before.v,before.box,route.from),b=point(before.v,before.box,route.to),id=host==='file'?'sf-canvas':'simulation-canvas';
  must(await page.evaluate(({x,y,id})=>document.elementFromPoint(x,y)?.getAttribute('data-testid')===id,{x:a.x,y:a.y,id}),
    'area edge start is not on real model canvas',{a,route});
  await logNativePointer(page,host);
  await page.mouse.move(a.x,a.y);
  await page.waitForFunction(id=>document.querySelector('[data-testid="'+id+'"]')?.style.cursor==='pointer',id,{timeout:6000});
  await page.mouse.down();try{await page.mouse.move(b.x,b.y,{steps:8});}finally{await page.mouse.up();}
  await page.waitForFunction(({id,target})=>{
    const s=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.getAttribute('data-capacitor-rendered')||'null');
    return s&&s.areaRatioS===target;
  },{id,target},{timeout:12000});
  const ev=await page.evaluate(()=>window.__e02RoleEvents||[]);
  const down=ev.find(e=>e.type==='pointerdown'&&e.trusted&&e.pointerType==='mouse');
  const got=ev.find(e=>e.type==='gotpointercapture'&&e.trusted);
  const up=ev.find(e=>e.type==='pointerup'&&e.trusted);
  must(down&&got&&up&&down.pointerId===got.pointerId&&got.pointerId===up.pointerId&&got.captured,
    'native area drag lacks trusted pointer capture lifecycle',{events:ev});
  const after=await snap(page,host);
  must(after.s.t===before.s.t&&after.s.t===0,'area direct edit advanced time',{before:before.s.t,after:after.s.t});
  const probe=await actualParam(page,host,'probeFracP');
  const p={...STOCK,areaRatioS:target,probeFracP:probe},o=oracle(p);
  verifyPhysics(after.s,o,'actual upper-plate edge area drag');
  const sliderValue=await actualParam(page,host,'areaRatioS');
  close('native area slider value exact 0.05-grid result',sliderValue,target,1e-12);
  for(const k of Object.keys(STOCK))if(k!=='areaRatioS')must(Object.is(after.s[k],before.s[k]),'area drag changed unrelated '+k,{before:before.s[k],after:after.s[k]});
  await viewStable(before.v,after.v,'area edge direct edit');
  const visible=await visiblePhysics(page,host,after.s,o,'area edge');
  return{status:'PASS',action:{kind:'actual upper plate overlap edge',value:target,step:.05},handle:route.handle,
    startCss:a,endCss:b,events:[down,got,up],before:before.s,after:after.s,oracle:o,visible,cameraBefore:before.v,cameraAfter:after.v,
    screenshot:await image(page,host,'area-edge-070')};
}
async function shownReadout(page,host,key){
  const id=(host==='file'?'sf-capacitor-':'capacitor-')+key,e=page.getByTestId(id);
  must(await e.count()===1&&await e.isVisible(),'visible model readout missing '+id);
  const t=(await e.textContent())||'',m=t.match(/[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/i);
  must(m,'non-numeric rendered readout '+id+': '+t);
  return{value:Number(m[0]),text:t.trim()};
}
async function visiblePhysics(page,host,s,o,label){
  const values={};
  for(const k of ['voltageV','fieldEy','phiPV','chargeNC'])values[k]=await shownReadout(page,host,k);
  for(const k of Object.keys(values))shown(label+' visible '+k,values[k].value,o[k]);
  const ground=host==='web'
    ? await page.locator('#param-groundMode').inputValue()
    : await page.locator('[data-testid="sf-parameter-panel"] select').evaluateAll(es=>{
        const e=es.find(x=>{const v=Array.from(x.options).map(o=>o.value);return v.includes('top')&&v.includes('bottom')&&v.includes('none');});return e?.value??null;
      });
  must(ground===s.groundMode,'visible ground selection mismatch',{ground,expected:s.groundMode});
  return{groundMode:ground,readouts:values};
}
async function scalarEdit(page,host,action,p){
  const before=await snap(page,host),button=page.getByTestId('direct-scalar-'+action.groupId);
  must(await button.count()===1,'object-local scalar trigger missing',{group:action.groupId,key:action.key});
  if(!(await button.isVisible())){
    return{status:'NOT_OBSERVABLE',group:action.groupId,key:action.key,
      reason:'correct required-layer control is not rendered/visible in this exact setup; inspector remains available.'};
  }
  const box=await button.boundingBox(),cb=before.box;
  must(box&&box.x>=cb.x&&box.y>=cb.y&&box.x+box.width<=cb.x+cb.width&&box.y+box.height<=cb.y+cb.height,
    'scalar trigger is not positioned on the model viewport',{group:action.groupId,button:box,canvas:cb});
  await button.click();
  must(await button.getAttribute('aria-expanded')==='true','object-local editor did not open',{group:action.groupId});
  const input=page.getByTestId('direct-scalar-value-'+action.key);
  must(await input.count()===1&&await input.isVisible(),'actual model-local numeric input missing',{key:action.key,group:action.groupId});
  const attrs=await input.evaluate(e=>({type:e.type,min:e.min,max:e.max,step:e.step,label:e.closest('form')?.querySelector('label')?.textContent?.trim()||''}));
  const expected=action.key==='dielectricEr'
    ? {type:'number',min:'1',max:'6',step:'0.5',label:'相对介电常数 εr'}
    : {type:'number',min:'-400',max:'400',step:'10',label:'电压 U₀ (V)'};
  for(const k of ['type','min','max','step'])must(attrs[k]===expected[k],'wrong scalar schema '+k,{key:action.key,attrs,expected});
  must(attrs.label.includes(expected.label),'scalar editor label/unit mismatch',{key:action.key,attrs,expected});
  await input.fill(String(action.value));
  const form=input.locator('xpath=ancestor::form[1]');
  must(await form.count()===1,'local parameter form missing',{key:action.key});
  await form.locator('button[type="submit"]').click();
  const cid=host==='file'?'sf-canvas':'simulation-canvas';
  await page.waitForFunction(({cid,key,value})=>{
    const s=JSON.parse(document.querySelector('[data-testid="'+cid+'"]')?.getAttribute('data-capacitor-rendered')||'null');
    return s&&s.t===0&&s[key]===value;
  },{cid,key:action.key,value:action.value},{timeout:12000});
  const after=await snap(page,host);
  assertSameExcept(before.s,after.s,action.key,'object-local '+action.key);
  const p2={...p,[action.key]:action.value,probeFracP:await actualParam(page,host,'probeFracP')};
  const o=oracle(p2);
  verifyPhysics(after.s,o,'object-local '+action.key);
  await viewStable(before.v,after.v,'object-local '+action.key);
  const inputValue=Number(await actualParam(page,host,action.key));
  close('parameter panel synchronized '+action.key,inputValue,action.value,1e-12);
  const visible=await visiblePhysics(page,host,after.s,o,action.key);
  return{status:'PASS',group:action.groupId,key:action.key,value:action.value,inputSchema:attrs,
    buttonRect:box,canvasRect:cb,before:before.s,after:after.s,oracle:o,visible,cameraBefore:before.v,cameraAfter:after.v,
    screenshot:await image(page,host,action.key+'-scalar')};
}
async function auditHost(browser,host,url,allowedOrigin){
  const out={host,url,status:'HOLD',actions:[],errors:{console:[],page:[],http:[],external:[]}};
  const ctx=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',hasTouch:false});
  if(host==='file')await ctx.setOffline(true);
  await ctx.route('**/*',route=>{
    let u;try{u=new URL(route.request().url());}catch{out.errors.external.push(route.request().url());return route.abort();}
    if((u.protocol==='http:'||u.protocol==='https:')&&(host==='file'||u.origin!==allowedOrigin)){
      out.errors.external.push(u.href);return route.abort();
    }
    return route.continue();
  });
  const page=await ctx.newPage();page.setDefaultTimeout(12000);
  page.on('console',m=>{if(m.type()==='error')out.errors.console.push(m.text());});
  page.on('pageerror',e=>out.errors.page.push(e.message));
  page.on('response',r=>{if(r.status()>=400)out.errors.http.push(r.status()+' '+r.url());});
  try{
    await page.goto(url,{waitUntil:'domcontentloaded',timeout:30000});
    const cid=host==='file'?'sf-canvas':'simulation-canvas';
    await page.waitForFunction(id=>{const c=document.querySelector('[data-testid="'+id+'"]');return Boolean(c?.getAttribute('data-capacitor-rendered')&&c?.getAttribute('data-capacitor-view'));},cid,{timeout:30000});
    if(host==='web')await page.waitForFunction(model=>document.querySelector('[data-testid="app-shell"]')?.getAttribute('data-model-id')===model,MODEL,{timeout:20000});
    await selectStock(page,host);
    const initial=await snap(page,host);
    must(initial.s.t===0&&!initial.s.oilDropEnabled,'fixture is not a static closed-U t=0 state',{s:initial.s});
    for(const k of Object.keys(STOCK))if(k in initial.s)must(Object.is(initial.s[k],STOCK[k]),'fixture mismatch '+k,{actual:initial.s[k],expected:STOCK[k]});
    const f=await actualParam(page,host,'probeFracP'),base=oracle({...STOCK,probeFracP:f});
    verifyPhysics(initial.s,base,host+' stock');
    out.stock={params:parameterSnapshot(initial.s),readback:initial.s,oracle:base,
      visible:await visiblePhysics(page,host,initial.s,base,'stock'),screenshot:await image(page,host,'stock')};
    let p={...STOCK,probeFracP:f};
    try{out.actions.push({kind:'plates-hidden guard',...await hiddenPlateNoOp(page,host)});}
    catch(e){out.actions.push({status:'HOLD',kind:'plates-hidden guard',error:String(e.stack||e)});}
    try{out.actions.push(await dragArea(page,host));}
    catch(e){out.actions.push({status:'HOLD',kind:'area edge',error:String(e.stack||e)});}
    let current=await snap(page,host);
    p={...p,areaRatioS:current.s.areaRatioS,dielectricEr:current.s.dielectricEr,sourceVoltageU0:current.s.sourceVoltageU0};
    for(const a of ACTIONS.filter(x=>x.kind==='scalar')){
      try{
        const r=await scalarEdit(page,host,a,p);out.actions.push(r);
      }catch(e){out.actions.push({status:'HOLD',kind:'object-local scalar',key:a.key,error:String(e.stack||e)});}
      current=await snap(page,host);
      p={...p,areaRatioS:current.s.areaRatioS,dielectricEr:current.s.dielectricEr,sourceVoltageU0:current.s.sourceVoltageU0};
    }
    const errors=Object.values(out.errors).some(a=>a.length);
    out.status=!errors&&out.actions.every(a=>a.status==='PASS')?'SCOPED_PASS':'HOLD';
  }catch(e){out.failure=String(e.stack||e);out.status='HOLD';}
  finally{await ctx.close();}
  return out;
}
let browser=null,server=null,fatal=null;
try{
  report.provenance.head=git(['rev-parse','HEAD']);
  report.provenance.sourceFiles=SOURCE_FILES.map(sourceBlob);
  report.provenance.standalone.sha256=sha(fs.readFileSync(html));
  const product=process.env.PHYSFORGE_PRODUCT_SHA||process.env.GITHUB_SHA||null;
  if(product&&report.provenance.head&&product!==report.provenance.head)
    throw Error('Exact product source identity mismatch; checkout HEAD must equal PHYSFORGE_PRODUCT_SHA/GITHUB_SHA.');
  if(process.env.PHYSFORGE_BUILD_SHA&&report.provenance.head&&process.env.PHYSFORGE_BUILD_SHA!==report.provenance.head)
    throw Error('Web build SHA mismatch; build must be from the exact tested checkout.');
  if(!args['web-origin']){server=await startDistServer();args['web-origin']=server.origin;}
  const origin=new URL(args['web-origin']);if(!['http:','https:'].includes(origin.protocol))throw Error('--web-origin must be HTTP(S).');
  const web=new URL('/PhysForge/',origin);web.searchParams.set('model',MODEL);web.searchParams.set('audit','direct-e02-closed-plate-roles');
  browser=await launchBrowser();
  report.environments.web=await auditHost(browser,'web',web.href,origin.origin);
  report.environments.file=await auditHost(browser,'file',pathToFileURL(html).href,null);
  const passes=Object.values(report.environments).every(x=>x.status==='SCOPED_PASS');
  if(!passes)fatal=Error('At least one host or direct-role action remains HOLD/NOT_OBSERVABLE.');
  else report.status='SCOPED_PASS';
  report.crossHost={areaRatioS:Object.fromEntries(Object.entries(report.environments).map(([h,e])=>[h,e.actions.find(a=>a.action?.kind?.includes('edge'))?.after?.areaRatioS??null])),
    finalOracles:Object.fromEntries(Object.entries(report.environments).map(([h,e])=>[h,e.actions.filter(a=>a.oracle).at(-1)?.oracle??null]))};
}catch(e){fatal=e;report.status='HOLD';report.failure=String(e.stack||e);}
finally{
  report.completedAt=new Date().toISOString();
  report.outputs=fs.existsSync(OUT)?fs.readdirSync(OUT).filter(n=>n.endsWith('.png')).map(n=>fileInfo(path.join(OUT,n))):[];
  const f=path.join(OUT,'direct-e02-closed-plate-roles.json');
  fs.writeFileSync(f,JSON.stringify(report,null,2));
  report.receipt={path:f,...fileInfo(f)};
  console.log(JSON.stringify(report,null,2));
  if(browser)await browser.close();
  if(server?.server)await new Promise(r=>server.server.close(r));
}
if(fatal)process.exitCode=1;
