#!/usr/bin/env node
/**
 * Scoped native-pointer audit for four uncovered pure E02 parallel-plate stock rows.
 * Requires an already-built public web app and an exact, separately exported standalone
 * HTML. It does not build, invoke Actions, use a user device, or claim formal acceptance.
 *
 * Usage:
 * node scripts/audit-dot-direct-e02-capacitor-stock-delta.mjs \
 *   --offline-html=/absolute/path/em-capacitor-millikan.html \
 *   [--web-origin=http://127.0.0.1:4173] [--out=artifacts/e02-stock-delta]
 */
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {launchBrowser, startDistServer} from './visual-audit.mjs';

const BASE='6f1b2edc820208208f9f824d030131d3ebc554f8';
const MODEL='em-capacitor-millikan';
const EPS0=8.8541878128e-12, AREA0=.04, M_PER_M=70;
const args=Object.fromEntries(process.argv.slice(2).filter(s=>s.startsWith('--')).map(s=>{
  const key=s.slice(2).split('=',1)[0]; return [key,s.includes('=')?s.slice(s.indexOf('=')+1):'true'];
}));
if(args.help==='true'){console.log('Required --offline-html=...; optional --web-origin=..., --out=..., --web-rows=id,..., --file-rows=id,..., --reuse-file-report=report.json, --reuse-file-run=ID and --reuse-file-artifact=ID. Uses existing build only; no Actions/build.');process.exit(0);}
if(!args['offline-html'])throw new Error('Missing --offline-html; disconnected file-origin evidence must be real, not inferred from web.');
const html=path.resolve(args['offline-html']);
if(!fs.existsSync(html)||!fs.statSync(html).isFile())throw new Error('Standalone HTML missing: '+html);
const OUT=path.resolve(args.out||'artifacts/dot-direct-e02-capacitor-stock-delta');fs.mkdirSync(OUT,{recursive:true});
const ROWS=[
 {id:'open-switch-distance-invariant',p:{switchMode:'open-const-q',groundMode:'bottom',sourceVoltageU0:200,distanceMm:28,refDistanceMm:20,areaRatioS:1,refAreaRatioS:1,dielectricEr:1,refDielectricEr:1,probeFracP:.4,oilDropEnabled:false},actions:[{kind:'gap',distanceMm:34}]},
 {id:'closed-switch-const-u',p:{switchMode:'closed-const-u',groundMode:'bottom',sourceVoltageU0:200,distanceMm:16,refDistanceMm:20,areaRatioS:.85,refAreaRatioS:1,dielectricEr:2.5,refDielectricEr:1,probeFracP:.5,oilDropEnabled:false},actions:[{kind:'gap',distanceMm:24}]},
 {id:'top-plate-grounded-potential',p:{switchMode:'open-const-q',groundMode:'top',sourceVoltageU0:200,distanceMm:24,refDistanceMm:20,areaRatioS:1,refAreaRatioS:1,dielectricEr:1,refDielectricEr:1,probeFracP:.3,oilDropEnabled:false},actions:[{kind:'probe',probeFracP:.7},{kind:'ground',groundMode:'bottom'}]},
 {id:'capacitor-reversed-polarity',p:{switchMode:'closed-const-u',groundMode:'bottom',sourceVoltageU0:-200,distanceMm:20,refDistanceMm:20,areaRatioS:.3,refAreaRatioS:1,dielectricEr:2,refDielectricEr:1,probeFracP:.4,oilDropEnabled:false},actions:[{kind:'gap',distanceMm:26}]}
 ];
const rowMap=new Map(ROWS.map(r=>[r.id,r]));
function selectedRows(host){
 const raw=args[host+'-rows'];
 if(raw===undefined)return [...ROWS];
 const ids=raw.split(',').map(s=>s.trim()).filter(Boolean);
 if(!ids.length||new Set(ids).size!==ids.length)throw new Error('--'+host+'-rows must contain distinct stock IDs');
 return ids.map(id=>{const row=rowMap.get(id);if(!row)throw new Error('Unknown --'+host+'-rows ID: '+id);return row;});
}
const SELECTED_ROWS={web:selectedRows('web'),file:selectedRows('file')};
const report={
 mission:'E02 four pure parallel-plate stock direct-operation gap audit',
 sourceBase:BASE,model:MODEL,scope:ROWS.map(r=>r.id),
 exclusions:['all Millikan/oil-drop presets','all nonlisted E02 presets','formal A-G/full E02 acceptance','private Actions, local devices and S03'],
 physics:{
  open:'Q=Cref*Uref is constant; C=epsilon0*epsilon_r*A/d; signed Ey=-Q/(epsilon0*epsilon_r*A), invariant for fixed A and epsilon_r.',
  closed:'Signed U is fixed; Q=C*U; signed Ey=-U/d. Do not treat it as a constant-Q case.',
  ground:'Ground selection is discrete: top ground gives phiTop=0 and phiBottom=-U; bottom ground gives phiBottom=0 and phiTop=U. Probe P is observational only.',
  polarity:'With U<0 and bottom grounded, Q<0, phiTop<0, and upward-positive Ey=-U/d>0.'
 },
 provenance:{expectedBase:BASE,head:git(['rev-parse','HEAD']),buildSha:process.env.PHYSFORGE_BUILD_SHA||null,
  sourceBlobs:Object.fromEntries(['simulations/em-capacitor-millikan/plugin.ts','simulations/em-capacitor-millikan/engine.ts','simulations/em-capacitor-millikan/presets.ts','apps/web/src/components/SimulationStage.tsx','apps/singlefile-exporter/src/SingleFileApp.tsx'].map(f=>[f,git(['rev-parse','HEAD:'+f])])),
  scriptSha256:hashFile(fileURLToPath(import.meta.url)),standalone:{path:html,bytes:fs.statSync(html).size,sha256:hashFile(html)},webOrigin:args['web-origin']||'existing apps/web/dist via visual-audit.mjs'},
 environments:{},crossHostParity:{},completedAt:null
};
function git(a){try{return execFileSync('git',a,{encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim();}catch{return null;}}
function hashFile(f){return createHash('sha256').update(fs.readFileSync(f)).digest('hex');}
function must(ok,msg,details){if(!ok)throw new Error(msg+(details===undefined?'':': '+JSON.stringify(details)));}
function close(label,a,b,tol=2e-8){must(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=tol*Math.max(1,Math.abs(a),Math.abs(b)),label,{actual:a,expected:b,tolerance:tol});}
function shown(label,a,b){must(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=.00051,label+' rounded rendered readout differs',{actual:a,expected:b});}
function json(value,label){must(value,'Missing '+label);try{return JSON.parse(value);}catch(e){throw new Error('Invalid '+label+': '+String(e));}}
function canvas(page,host){return page.getByTestId(host==='file'?'sf-canvas':'simulation-canvas');}
async function snap(page,host){const c=canvas(page,host),[raw,view,box]=await Promise.all([c.getAttribute('data-capacitor-rendered'),c.getAttribute('data-capacitor-view'),c.boundingBox()]);const s=json(raw,'capacitorRendered'),v=json(view,'capacitorView');must(box&&v.width>0&&v.height>0&&v.scale>0,'Canvas has no measured CSS viewport',{box,v});return{s,v,box};}
function oracle(p,f){
 const d=Math.max(.002,p.distanceMm/1000),a=AREA0*Math.max(.05,p.areaRatioS),er=Math.max(1,p.dielectricEr);
 const C=EPS0*er*a/d,d0=Math.max(.002,p.refDistanceMm/1000),a0=AREA0*Math.max(.05,p.refAreaRatioS),er0=Math.max(1,p.refDielectricEr);
 const q0=EPS0*er0*a0/d0*p.sourceVoltageU0,q=p.switchMode==='open-const-q'?q0:C*p.sourceVoltageU0;
 const u=p.switchMode==='open-const-q'?q/C:p.sourceVoltageU0,ey=u===0?0:-u/d;
 const phiBottom=p.groundMode==='bottom'?0:p.groundMode==='top'?-u:-u/2,phiTop=phiBottom+u;
 return{capacitancePF:C*1e12,chargeNC:q*1e9,referenceChargeNC:q0*1e9,voltageV:u,fieldEy:ey,phiBottomV:phiBottom,phiTopV:phiTop,phiPV:phiBottom+u*Math.max(0,Math.min(1,f)),storedEnergyUJ:.5*C*u*u*1e6};
}
function verifyState(s,o,label){
 for(const k of ['capacitancePF','chargeNC','voltageV','fieldEy','phiPV','storedEnergyUJ'])close(label+' '+k,s[k],o[k]);
 if(Object.hasOwn(s,'referenceChargeNC'))close(label+' reference Q',s.referenceChargeNC,o.referenceChargeNC);
 close(label+' U=phiTop-phiBottom',o.phiTopV-o.phiBottomV,o.voltageV,1e-12);
}
async function panel(page,host){
 if(host==='file'){
  const p=page.getByTestId('sf-parameter-panel');
  if(await p.getAttribute('hidden')!==null){const b=page.getByTestId('sf-toggle-parameters');must(await b.count()===1,'hidden standalone panel has no toggle');await b.click();}
  await page.waitForFunction(()=>{const e=document.querySelector('[data-testid="sf-parameter-panel"]');return e&&!e.hidden;});
 }else must(await page.getByTestId('right-control-panel').isVisible(),'web parameter panel is not visible');
}
async function select(page,host,row){
 await panel(page,host);
 if(host==='file'){
  const b=page.locator('[data-testid="sf-preset-list"] [data-preset-id="'+row.id+'"]');must(await b.count()===1,'exact standalone stock button missing',{id:row.id});await b.click();
 }else{const s=page.getByTestId('preset-select');must(await s.count()===1,'web preset selector missing');await s.selectOption(row.id,{force:true});}
 const cid=host==='file'?'sf-canvas':'simulation-canvas';
 await page.waitForFunction(({cid,p})=>{const e=document.querySelector('[data-testid="'+cid+'"]');if(!e)return false;const s=JSON.parse(e.getAttribute('data-capacitor-rendered')||'null');return s&&s.switchMode===p.switchMode&&s.groundMode===p.groundMode&&s.sourceVoltageU0===p.sourceVoltageU0&&s.distanceMm===p.distanceMm&&s.areaRatioS===p.areaRatioS&&s.dielectricEr===p.dielectricEr&&!s.oilDropEnabled&&s.t===0;},{cid,p:row.p},{timeout:20000});
}
function uiKey(host,k){return '[data-testid="'+(host==='file'?'sf-param-':'param-slider-')+k+'"]';}
async function slider(page,host,k){const e=page.locator(uiKey(host,k));must(await e.count()===1,'exact parameter slider missing',{host,k});return Number(await e.inputValue());}
async function groundSelect(page,host){
 if(host==='web'){const e=page.locator('#param-groundMode');must(await e.count()===1,'web ground selector missing');return e.inputValue();}
 return page.locator('[data-testid="sf-parameter-panel"] select').evaluateAll(es=>{const e=es.find(s=>{const v=Array.from(s.options).map(o=>o.value);return v.includes('top')&&v.includes('bottom')&&v.includes('none');});return e?e.value:null;});
}
async function shownReadout(page,host,key){const id=(host==='file'?'sf-capacitor-':'capacitor-')+key,e=page.getByTestId(id);must(await e.count()===1&&await e.isVisible(),'visible rendered readout missing '+id);const t=(await e.textContent())||'',m=t.match(/[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/i);must(m,'readout not numeric '+id+': '+t);return{value:Number(m[0]),text:t.trim()};}
async function visiblePhysics(page,host,s,o,label){
 const values={};for(const k of ['voltageV','fieldEy','phiPV','chargeNC'])values[k]=await shownReadout(page,host,k);
 for(const k of Object.keys(values))shown(label+' visible '+k,values[k].value,o[k]);
 const selected=await groundSelect(page,host);must(selected===s.groundMode,label+' ground selector mismatch',{selected,mode:s.groundMode});
 return{groundMode:selected,readouts:values,zeroReference:s.groundMode==='top'?{phiTopV:0,phiBottomV:o.phiBottomV}:s.groundMode==='bottom'?{phiBottomV:0,phiTopV:o.phiTopV}:{phiTopV:o.phiTopV,phiBottomV:o.phiBottomV}};
}
function mapPoint(v,b,w){const ppm=Math.max(1e-6,Math.min(v.width,v.height)*.24*v.scale),x=.45*v.width+v.offsetX+w.x*ppm,y=.5*v.height+v.offsetY-w.y*ppm;return{x:b.x+x*b.width/v.width,y:b.y+y*b.height/v.height};}
function geom(s,f){const h=Math.max(.002,s.distanceMm/1000)*M_PER_M/2,shift=3*(1-Math.max(.05,Math.min(1,s.areaRatioS))),left=-1.5+shift,right=1.5;return{h,topRight:1.5+shift,probeX:left+.25*(right-left),probeY:-h+2*h*f};}
function route(action,s,f){const g=geom(s,f);if(action.kind==='gap')return{handle:'top-plate-dist',from:{x:-1.74,y:g.h},to:{x:-1.74,y:action.distanceMm*.001*M_PER_M/2}};if(action.kind==='probe')return{handle:'probe-p',from:{x:g.probeX,y:g.probeY},to:{x:g.probeX,y:-g.h+2*g.h*action.probeFracP}};if(action.kind==='ground'){const pt=m=>m==='top'?{x:g.topRight+.2,y:g.h+.17}:{x:1.7,y:-g.h-.17};return{handle:'ground-terminal',from:pt(s.groundMode),to:pt(action.groundMode)};}throw Error('unknown action');}
async function pointerLog(page,host){const cid=host==='file'?'sf-canvas':'simulation-canvas';await page.evaluate(id=>{const c=document.querySelector('[data-testid="'+id+'"]');if(!c)throw Error('canvas missing');window.__e02Events=[];if(c.__e02Audit)return;c.__e02Audit=true;for(const type of ['pointerdown','gotpointercapture','pointerup'])c.addEventListener(type,e=>window.__e02Events.push({type:e.type,trusted:e.isTrusted,pointerType:e.pointerType,pointerId:e.pointerId,captured:c.hasPointerCapture?.(e.pointerId)||false}),true);},cid);}
async function image(page,name){const f=path.join(OUT,name+'.png'),b=await page.screenshot({path:f,fullPage:true});return{path:f,bytes:b.length,sha256:createHash('sha256').update(b).digest('hex')};}
async function layerToggle(page,host,on){
 if(host==='file'){const e=page.getByTestId('sf-layer-plates');must(await e.count()===1,'file plates layer toggle missing');if(await e.isChecked()!==on)await e.click();}
 else{const d=page.locator('details').filter({hasText:'更多参数与图层'}).first();must(await d.count()===1,'web layers disclosure missing');if(!(await d.evaluate(e=>e.open)))await d.locator('summary').click();const e=page.locator('[data-testid="right-control-panel"] label').filter({hasText:'可拖动平行极板与电介质'}).locator('input[type=checkbox]');must(await e.count()===1,'web plates layer toggle missing');if(await e.isChecked()!==on)await e.click();}
 await page.waitForTimeout(80);
}
async function layerGate(page,host,row){
 const before=await snap(page,host),f=await slider(page,host,'probeFracP'),r=route({kind:'gap',distanceMm:row.p.distanceMm},before.s,f),start=mapPoint(before.v,before.box,r.from),cid=host==='file'?'sf-canvas':'simulation-canvas',d=before.s.distanceMm;
 await layerToggle(page,host,false);
 must(await page.evaluate(({x,y,id})=>document.elementFromPoint(x,y)?.getAttribute('data-testid')===id,{x:start.x,y:start.y,id:cid}),'hidden-layer pointer missed canvas');
 await page.mouse.move(start.x,start.y);await page.waitForTimeout(60);
 const cursor=await canvas(page,host).evaluate(e=>e.style.cursor);must(cursor!=='pointer','plate handle still advertised while plates layer hidden',{cursor});
 await page.mouse.down();await page.mouse.move(start.x,start.y+12,{steps:2});await page.mouse.up();await page.waitForTimeout(80);
 const after=await snap(page,host);close('hidden plate-layer pointer must not alter gap',after.s.distanceMm,d,1e-12);
 await layerToggle(page,host,true);
 return{requiredLayer:'plates',handle:'top-plate-dist',hiddenCursor:cursor,beforeDistanceMm:d,afterHiddenPointerDistanceMm:after.s.distanceMm,restored:true,screenshot:await image(page,host+'-'+row.id+'-layer-gate')};
}
async function drag(page,host,action,row,p){
 const before=await snap(page,host),f=await slider(page,host,'probeFracP'),r=route(action,before.s,f),a=mapPoint(before.v,before.box,r.from),b=mapPoint(before.v,before.box,r.to),cid=host==='file'?'sf-canvas':'simulation-canvas';
 must(await page.evaluate(({x,y,id})=>document.elementFromPoint(x,y)?.getAttribute('data-testid')===id,{x:a.x,y:a.y,id:cid}),'native handle start not on the real canvas',{id:row.id,action,a});
 await page.evaluate(()=>{window.__e02Events=[];});await page.mouse.move(a.x,a.y);
 await page.waitForFunction(id=>document.querySelector('[data-testid="'+id+'"]')?.style.cursor==='pointer',cid,{timeout:5000});
 await page.mouse.down();try{await page.mouse.move(b.x,b.y,{steps:8});}finally{await page.mouse.up();}
 await page.waitForFunction(({cid,action})=>{const e=document.querySelector('[data-testid="'+cid+'"]'),s=JSON.parse(e?.getAttribute('data-capacitor-rendered')||'null');if(!s)return false;if(action.kind==='gap')return s.distanceMm===action.distanceMm;if(action.kind==='ground')return s.groundMode===action.groundMode;const f=document.querySelector('[data-testid="'+(cid==='sf-canvas'?'sf-param-':'param-slider-')+'probeFracP"]');return f&&Number(f.value)===action.probeFracP;},{cid,action},{timeout:12000});
 const ev=await page.evaluate(()=>window.__e02Events||[]),down=ev.find(e=>e.type==='pointerdown'&&e.trusted&&e.pointerType==='mouse'),got=ev.find(e=>e.type==='gotpointercapture'&&e.trusted),up=ev.find(e=>e.type==='pointerup'&&e.trusted);
 must(down&&got&&up&&down.pointerId===got.pointerId&&got.pointerId===up.pointerId&&got.captured,'native mouse pointer capture lifecycle absent',{events:ev});
 const after=await snap(page,host);must(after.s.t===0,'direct edit unexpectedly advanced the static comparison time',{t:after.s.t});
 const p2={...p};if(action.kind==='gap')p2.distanceMm=action.distanceMm;if(action.kind==='probe')p2.probeFracP=action.probeFracP;if(action.kind==='ground')p2.groundMode=action.groundMode;
 const actualF=await slider(page,host,'probeFracP'),o=oracle(p2,actualF);verifyState(after.s,o,row.id+' after '+action.kind);
 if(action.kind==='ground')close('ground topology preserves pre-transition signed plate voltage',after.s.voltageV,before.s.voltageV,1e-10);
 return{action,handle:r.handle,pointer:{start:a,end:b,events:[down,got,up]},before:before.s,after:after.s,oracle:o,visible:await visiblePhysics(page,host,after.s,o,row.id+' after '+action.kind),viewportBefore:before.v,viewportAfter:after.v,screenshot:await image(page,host+'-'+row.id+'-'+action.kind+'-after')};
}
async function runRow(page,host,row,checkLayers){
 const out={preset:row.id,host,status:'HOLD',actions:[],errors:[]};
 try{
  await select(page,host,row);const s=await snap(page,host),f=await slider(page,host,'probeFracP');close(row.id+' probe preset',f,row.p.probeFracP,1e-10);
  for(const k of ['switchMode','groundMode','sourceVoltageU0','distanceMm','areaRatioS','dielectricEr'])if(typeof row.p[k]==='number')close(row.id+' rendered '+k,s.s[k],row.p[k],1e-10);else must(s.s[k]===row.p[k],'stock parameter mismatch '+k,{actual:s.s[k],expected:row.p[k]});
  must(s.s.t===0&&!s.s.oilDropEnabled,'stock must be static t=0 pure parallel plates',{t:s.s.t,oilDropEnabled:s.s.oilDropEnabled});
  let p={...row.p},o=oracle(p,f);verifyState(s.s,o,row.id+' stock');
  if(row.id==='top-plate-grounded-potential'){close('top grounded phiTop',o.phiTopV,0,1e-12);must(o.phiBottomV<0&&o.phiPV<0,'top ground must set top zero and leave bottom/interior negative',o);}
  if(row.id==='capacitor-reversed-polarity'){close('bottom grounded phiBottom',o.phiBottomV,0,1e-12);must(o.chargeNC<0&&o.fieldEy>0&&o.phiTopV<0,'reversed signed U did not reverse polarity',o);}
  out.stock={params:p,readback:s.s,probeFracP:f,oracle:o,visible:await visiblePhysics(page,host,s.s,o,row.id+' stock'),screenshot:await image(page,host+ '-' +row.id+'-stock')};
  if(checkLayers)try{out.layerGate=await layerGate(page,host,row);}catch(e){out.errors.push({step:'layer-gate',error:String(e.stack||e)});}
  for(const a of row.actions){try{const r=await drag(page,host,a,row,p);out.actions.push({status:'PASS_NATIVE_POINTER',...r});if(a.kind==='gap')p.distanceMm=a.distanceMm;if(a.kind==='probe')p.probeFracP=a.probeFracP;if(a.kind==='ground')p.groundMode=a.groundMode;}catch(e){out.actions.push({status:'HOLD',action:a,error:String(e.stack||e)});}}
  out.status=out.errors.length===0&&out.actions.every(a=>a.status==='PASS_NATIVE_POINTER')?'SCOPED_PASS':'HOLD';
 }catch(e){out.errors.push({step:'stock-or-preset',error:String(e.stack||e)});try{out.stockHoldScreenshot=await image(page,host+'-'+row.id+'-HOLD');}catch{}}
 return out;
}
async function auditHost(browser,host,url,allowedOrigin,selected){
 const out={host,url,status:'HOLD',rows:{},errors:{console:[],page:[],http:[],external:[]}},ctx=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',hasTouch:host==='file'});
 if(host==='file')await ctx.setOffline(true);
 await ctx.route('**/*',r=>{let u;try{u=new URL(r.request().url());}catch{out.errors.external.push(r.request().url());return r.abort();}if((u.protocol==='http:'||u.protocol==='https:')&&(host==='file'||u.origin!==allowedOrigin)){out.errors.external.push(u.href);return r.abort();}return r.continue();});
 const page=await ctx.newPage();page.setDefaultTimeout(12000);page.on('console',m=>{if(m.type()==='error')out.errors.console.push(m.text());});page.on('pageerror',e=>out.errors.page.push(e.message));page.on('response',r=>{if(r.status()>=400)out.errors.http.push(r.status()+' '+r.url());});
 try{
  await page.goto(url,{waitUntil:'domcontentloaded',timeout:30000});
  const cid=host==='file'?'sf-canvas':'simulation-canvas';
  await page.waitForFunction(id=>{const c=document.querySelector('[data-testid="'+id+'"]');return Boolean(c?.getAttribute('data-capacitor-rendered')&&c?.getAttribute('data-capacitor-view'));},cid,{timeout:30000});
  if(host==='web')await page.waitForFunction(id=>document.querySelector('[data-testid="app-shell"]')?.getAttribute('data-model-id')===id,MODEL,{timeout:20000});
  out.model=MODEL;out.pointerMethod='Playwright native mouse events; isTrusted=true, mouse pointerdown/gotpointercapture/up verified on the canvas.';
  await panel(page,host);await pointerLog(page,host);
  for(const row of selected)out.rows[row.id]=await runRow(page,host,row,row.id===ROWS[0].id);
  must(!out.errors.console.length&&!out.errors.page.length&&!out.errors.http.length&&!out.errors.external.length,'browser error, HTTP error, or forbidden network request',out.errors);
  const allSelectedPassed=selected.every(r=>out.rows[r.id]?.status==='SCOPED_PASS');
  out.status=allSelectedPassed?(selected.length===ROWS.length?'SCOPED_PASS':'PARTIAL_SCOPE'):'HOLD';
 }catch(e){out.failure=String(e.stack||e);out.status='HOLD';}finally{await ctx.close();}
 return out;
}
function parityValue(row){
 if(!row)return{status:'HOLD',stock:null,actions:[]};
 return{status:row.status||'HOLD',stock:row.stock?.oracle?{oracle:row.stock.oracle,ground:row.stock.visible?.groundMode??null}:null,
  actions:(row.actions||[]).map((a,index)=>({index,kind:a.action?.kind??'unknown',status:a.status==='PASS_NATIVE_POINTER'&&a.oracle?'PASS_NATIVE_POINTER':'HOLD',oracle:a.oracle??null,ground:a.visible?.groundMode??null,error:a.error?String(a.error):null})),
  errors:row.errors||[]};
}
function compareRowParity(webRow,fileRow,id){
 const w=parityValue(webRow),f=parityValue(fileRow),expected=rowMap.get(id)?.actions||[];
 const result={status:'PARTIAL',webStatus:w.status,fileStatus:f.status,stock:null,actions:[]};
 let failed=false,partial=false;
 if(w.stock?.oracle&&f.stock?.oracle){
  const a={oracle:w.stock.oracle,ground:w.stock.ground},b={oracle:f.stock.oracle,ground:f.stock.ground},differences=parity(a,b,id+'.stock');
  result.stock={status:differences.length?'FAIL':'PASS',web:a,file:b,differences};if(differences.length)failed=true;
 }else{result.stock={status:'HOLD',reason:'One host has no completed rendered stock readback and independent oracle.'};partial=true;}
 for(let i=0;i<expected.length;i++){
  const wa=w.actions[i],fa=f.actions[i],kind=expected[i].kind;
  if(wa?.status==='PASS_NATIVE_POINTER'&&fa?.status==='PASS_NATIVE_POINTER'&&wa.oracle&&fa.oracle){
   const a={kind:wa.kind,oracle:wa.oracle,ground:wa.ground},b={kind:fa.kind,oracle:fa.oracle,ground:fa.ground},differences=parity(a,b,id+'.action['+i+']');
   result.actions.push({kind,index:i,status:differences.length?'FAIL':'PASS',web:a,file:b,differences});if(differences.length)failed=true;
  }else{result.actions.push({kind,index:i,status:'HOLD',webStatus:wa?.status??'NOT_RUN',fileStatus:fa?.status??'NOT_RUN',reason:'Keep each host/action outcome visible; do not collapse partial evidence into a fatal parity exception.'});partial=true;}
 }
 const complete=result.stock.status==='PASS'&&result.actions.length===expected.length&&result.actions.every(a=>a.status==='PASS')&&w.status==='SCOPED_PASS'&&f.status==='SCOPED_PASS';
 result.status=failed?'FAIL':complete?'PASS':partial?'PARTIAL':'HOLD';return result;
}
function parity(a,b,key,d=[]){if(typeof a==='number'&&typeof b==='number'){if(Math.abs(a-b)>2e-8*Math.max(1,Math.abs(a),Math.abs(b)))d.push({key,a,b});return d;}if(Array.isArray(a)&&Array.isArray(b)){if(a.length!==b.length)d.push({key:key+'.length',a:a.length,b:b.length});for(let i=0;i<Math.min(a.length,b.length);i++)parity(a[i],b[i],key+'['+i+']',d);return d;}if(a&&b&&typeof a==='object'&&typeof b==='object'){for(const k of new Set([...Object.keys(a),...Object.keys(b)])){if(!Object.hasOwn(a,k)||!Object.hasOwn(b,k))d.push({key:key+'.'+k,presentA:Object.hasOwn(a,k),presentB:Object.hasOwn(b,k)});else parity(a[k],b[k],key+'.'+k,d);}return d;}if(a!==b)d.push({key,a,b});return d;}
function fileHash(f){return{path:f,bytes:fs.statSync(f).size,sha256:hashFile(f)};}
let priorFileReport=null;
if(args['reuse-file-report']){
 const priorPath=path.resolve(args['reuse-file-report']);
 if(!fs.existsSync(priorPath)||!fs.statSync(priorPath).isFile())throw new Error('Reuse report not found: '+priorPath);
 priorFileReport=JSON.parse(fs.readFileSync(priorPath,'utf8'));
 must(priorFileReport.model===MODEL,'Reuse report model mismatch',{model:priorFileReport.model});
 must(JSON.stringify(priorFileReport.provenance?.sourceBlobs||{})===JSON.stringify(report.provenance.sourceBlobs),'Reuse report product/host source blobs do not match this exact source.');
 must(priorFileReport.provenance?.standalone?.sha256===report.provenance.standalone.sha256,'Reuse report standalone HTML hash does not match this run.',{prior:priorFileReport.provenance?.standalone?.sha256,current:report.provenance.standalone.sha256});
 const priorRows=priorFileReport.environments?.file?.rows||{};
 for(const row of ROWS){if(SELECTED_ROWS.file.some(s=>s.id===row.id))continue;const old=priorRows[row.id];if(old?.status==='SCOPED_PASS'&&old.stock&&Array.isArray(old.actions)&&old.actions.length===row.actions.length&&old.actions.every(a=>a.status==='PASS_NATIVE_POINTER'))continue;}
 report.provenance.reusedFileEvidence={path:priorPath,sha256:hashFile(priorPath),runId:args['reuse-file-run']||null,artifactId:args['reuse-file-artifact']||null,standaloneSha256:priorFileReport.provenance.standalone.sha256,sourceBlobs:priorFileReport.provenance.sourceBlobs};
}
function recomputeHostStatus(host){
 const h=report.environments[host];
 const errors=Object.values(h.errors||{}).some(v=>Array.isArray(v)&&v.length>0);
 if(h.failure||errors){h.status='HOLD';return;}
 const present=ROWS.filter(r=>Boolean(h.rows?.[r.id]));
 if(present.length===ROWS.length&&ROWS.every(r=>h.rows[r.id]?.status==='SCOPED_PASS'))h.status='SCOPED_PASS';
 else if(present.length===ROWS.length)h.status='HOLD';
 else if(present.every(r=>h.rows[r.id]?.status==='SCOPED_PASS'))h.status='PARTIAL_SCOPE';
 else h.status='HOLD';
}
let server=null,browser=null,fatal=null;
try{
 if(!args['web-origin']){server=await startDistServer();args['web-origin']=server.origin;}
 const origin=new URL(args['web-origin']);if(!['http:','https:'].includes(origin.protocol))throw Error('--web-origin must be HTTP(S).');
 const web=new URL('/PhysForge/',origin);web.searchParams.set('model',MODEL);web.searchParams.set('audit','direct-e02-capacitor-stock-delta');
 browser=await launchBrowser();
 report.environments.web=await auditHost(browser,'web',web.href,origin.origin,SELECTED_ROWS.web);
 report.environments.file=await auditHost(browser,'file',pathToFileURL(html).href,null,SELECTED_ROWS.file);
 if(priorFileReport){
  const priorRows=priorFileReport.environments?.file?.rows||{},reused=[];
  for(const row of ROWS){if(SELECTED_ROWS.file.some(s=>s.id===row.id))continue;const old=priorRows[row.id];
   if(old?.status==='SCOPED_PASS'&&old.stock&&Array.isArray(old.actions)&&old.actions.length===row.actions.length&&old.actions.every(a=>a.status==='PASS_NATIVE_POINTER')){
    report.environments.file.rows[row.id]={...old,reusedFrom:{runId:args['reuse-file-run']||null,artifactId:args['reuse-file-artifact']||null,reportSha256:report.provenance.reusedFileEvidence.sha256}};reused.push(row.id);
   }else report.environments.file.rows[row.id]={status:'HOLD',errors:[{step:'evidence-reuse',error:'Prior row lacks a complete SCOPED_PASS with all required native pointer actions.'}]};
  }
  report.environments.file.reusedRows=reused;
 }
 recomputeHostStatus('web');recomputeHostStatus('file');
 for(const row of ROWS)report.crossHostParity[row.id]=compareRowParity(report.environments.web.rows?.[row.id],report.environments.file.rows?.[row.id],row.id);
 const badHosts=Object.values(report.environments).some(x=>x.status!=='SCOPED_PASS'),badParity=Object.values(report.crossHostParity).some(x=>x.status!=='PASS');
 if(badHosts||badParity){report.status='HOLD';fatal=Error('Some E02 rows/hosts or cross-host comparisons remain HOLD; see report.');}
 else{report.status='SCOPED_PASS';report.limitations=['One Chromium build, 1440x900 CSS pixels, mouse only; touch hardware, other engines, compact/fullscreen, high-DPI and classroom hardware NOT_RUN.','All four selected presets are static no-oil-drop comparisons audited at t=0; no trajectory or late-time claim.','Oil-drop/Millikan and other E02 presets are excluded.','Full A-G and whole-model formal acceptance remain NOT_RUN; this audit does not sign the ledger.','Build-to-source identity is UNKNOWN unless PHYSFORGE_BUILD_SHA is supplied and independently matched.'];}
}catch(e){fatal=e;report.status='HOLD';report.failure=String(e.stack||e);}
finally{
 report.completedAt=new Date().toISOString();
 report.outputs={pngs:fs.readdirSync(OUT).filter(n=>n.endsWith('.png')).map(n=>fileHash(path.join(OUT,n)))};
 const f=path.join(OUT,'direct-e02-capacitor-stock-delta.json');fs.writeFileSync(f,JSON.stringify(report,null,2));report.receipt={path:f,...fileHash(f)};
 console.log(JSON.stringify(report,null,2));
 if(browser)await browser.close();if(server?.server)await new Promise(r=>server.server.close(r));
}
if(fatal)process.exitCode=1;
