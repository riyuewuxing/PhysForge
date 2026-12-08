#!/usr/bin/env node
/**
 * E02-only native inspector audit for the historical open-Q baseline values.
 * Requires existing public Web dist and a disconnected standalone HTML export:
 *   node scripts/audit-dot-direct-e02-open-reference-inspector.mjs --offline-html=/abs/e02.html
 * Optional: --web-origin=http://127.0.0.1:4173 --out=artifacts/...
 * No build, Actions, product/UI change, motion, apparatus drag, camera or ground edit.
 */
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const MODEL='em-capacitor-millikan';
const OPEN='open-switch-distance-invariant';
const CLOSED='closed-switch-const-u';
const PIN='c19d087c8ed96a857ca862fa51eb4002e22c9612';
const BLOBS={
  'simulations/em-capacitor-millikan/PHYSICS_SPEC.md':'c7177aaf02b46149e5548b956aaada1ecd41e9f0',
  'simulations/em-capacitor-millikan/engine.ts':'92991b2a04611bb118386790b1765b791fcd8434',
  'simulations/em-capacitor-millikan/plugin.ts':'7629f64ef56b6c82073514a016fdafd58e8e5b7a',
  'simulations/em-capacitor-millikan/presets.ts':'c81b4acb19f6079abab95e881b2b390191ae1575',
  'apps/web/src/components/RightControlPanel.tsx':'efac3d0d7d139e90e03513148dd24e8ec9439a62',
  'apps/web/src/components/SimulationStage.tsx':'f1f7df16aabd1a8d5e8d9f0312f275704ad9a815',
  'apps/web/src/App.tsx':'474fb402dd40d8d87cb23c1f59dbfb0173e62480',
  'apps/singlefile-exporter/src/SingleFileApp.tsx':'0ceaefbfe33130be610f6574268c6e17f42bf036'
};
const EPS0=8.8541878128e-12, AREA0=.04, VIEW={width:1280,height:720};
const STOCK={switchMode:'open-const-q',groundMode:'bottom',sourceVoltageU0:200,distanceMm:28,
  refDistanceMm:20,areaRatioS:1,refAreaRatioS:1,dielectricEr:1,refDielectricEr:1,
  probeFracP:.4,oilDropEnabled:false,dropChargeSteps:2,dropMassScale:1,stokesDrag:4};
const EDITS=[
 {key:'sourceVoltageU0',label:'断开前参考电压 Uref',before:200,after:180,keyName:'ArrowLeft',n:2,min:-400,max:400,step:10},
 {key:'refDistanceMm',label:'断开前参考间距 d₀',before:20,after:25,keyName:'ArrowRight',n:5,min:8,max:40,step:1},
 {key:'refAreaRatioS',label:'断开前参考面积比',before:1,after:.85,keyName:'ArrowLeft',n:3,min:.3,max:1,step:.05},
 {key:'refDielectricEr',label:'断开前参考 εr0',before:1,after:2,keyName:'ArrowRight',n:2,min:1,max:6,step:.5}
];
const ARGS=Object.fromEntries(process.argv.slice(2).filter(x=>x.startsWith('--')).map(x=>{
 const k=x.slice(2).split('=',1)[0];return [k,x.includes('=')?x.slice(x.indexOf('=')+1):'true'];
}));
if(ARGS.help==='true'){console.log('Requires --offline-html=/absolute/e02.html; optional --web-origin and --out.');process.exit(0);}
if(!ARGS['offline-html'])throw Error('Missing mandatory --offline-html');
const HTML=path.resolve(ARGS['offline-html']);
if(!fs.existsSync(HTML)||!fs.statSync(HTML).isFile())throw Error('Standalone HTML missing: '+HTML);
const OUT=path.resolve(ARGS.out||'artifacts/dot-direct-e02-open-reference-inspector');
fs.mkdirSync(OUT,{recursive:true});
const report={schema:'physforge.dot-direct.e02-open-reference-inspector.v1',productPin:PIN,model:MODEL,
 openPreset:OPEN,closedPreset:CLOSED,result:'NOT_RUN',environments:{},crossHost:{},completedAt:null,
 scope:['Use only the exact authored open-Q preset at t=0. Change Uref, d0, S0 ratio, and epsilon-r0 through four visible native inspector range controls using trusted keyboard input in Web and disconnected file-origin hosts.',
 'Independently recompute Qref=Cref*Uref and current C,Q,U,Ey,energy after each edit; prove current plate geometry/material remain unchanged and readbacks match.',
 'Select an authored closed-U preset only as setup to verify historical reference selectors and stale Qref output are absent; no switch-mode interaction claim.'],
 boundaries:['All four reference values are historical baselines, not live apparatus coordinates or a currently connected source; no canvas handle/scalar chip is created.',
 'No product/UI/host/workflow/ledger edits, Actions/build, camera, plate drag, ground choice, oil-drop motion/contact, play/step, full acceptance or hardware claim.'],
 provenance:{checkoutHead:null,expectedBlobs:{},offlineHtml:{path:HTML,bytes:fs.statSync(HTML).size,sha256:null},
   buildSha:process.env.PHYSFORGE_BUILD_SHA||null,sourceSha:process.env.PHYSFORGE_PRODUCT_SHA||null,
   githubSha:process.env.GITHUB_SHA||null,noActionsInvoked:true}};
function git(args){try{return execFileSync('git',args,{encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim();}catch{return null;}}
function hash(buf){return createHash('sha256').update(buf).digest('hex');}
function must(ok,msg,data){if(!ok)throw Error(msg+(data===undefined?'':': '+JSON.stringify(data)));}
function close(label,a,b,tol=3e-8){must(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=tol*Math.max(1,Math.abs(a),Math.abs(b)),label,{a,b,tol});}
function closeText(label,a,b){must(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=.00051,label,{a,b,tol:.00051});}
function parse(raw,label){must(raw!==null&&raw!==undefined,'Missing '+label);try{return JSON.parse(raw);}catch(e){throw Error('Invalid '+label+': '+String(e));}}
function tid(host,key){return (host==='file'?'sf-param-':'param-slider-')+key;}
function canvasId(host){return host==='file'?'sf-canvas':'simulation-canvas';}
function prefix(host){return host==='file'?'sf-capacitor-':'capacitor-';}
function calc(p){
 const d=p.distanceMm/1000, d0=p.refDistanceMm/1000;
 const C0=EPS0*p.refDielectricEr*AREA0*p.refAreaRatioS/d0, Q0=C0*p.sourceVoltageU0;
 const C=EPS0*p.dielectricEr*AREA0*p.areaRatioS/d, Q=Q0, U=Q/C, Ey=U===0?0:-U/d;
 return {C0,Q0,C,Q,U,Ey,E:.5*C*U*U,d};
}
async function frame(page,host){
 const el=page.getByTestId(canvasId(host));
 const raw=await el.getAttribute('data-capacitor-rendered');
 return parse(raw,host+' capacitorRendered');
}
async function ensurePanel(page,host){
 if(host==='file'){
  const panel=page.getByTestId('sf-parameter-panel');
  if(await panel.getAttribute('hidden')!==null)await page.getByTestId('sf-toggle-parameters').click();
  await page.waitForFunction(()=>{const p=document.querySelector('[data-testid="sf-parameter-panel"]');return p&&!p.hidden;},{timeout:10000});
 }else{
  const panel=page.getByTestId('right-control-panel');
  if(!(await panel.isVisible().catch(()=>false)))await page.getByTestId('btn-tools-parameter-panel').click();
  must(await page.getByTestId('right-control-panel').isVisible(),'Web parameter panel did not open');
 }
}
async function moreParams(page,host){
 if(host==='file')return;
 const d=page.getByTestId('right-control-panel').locator('details').filter({hasText:'更多参数与图层'});
 must(await d.count()===1,'Web extra-parameter disclosure absent/ambiguous');
 if(!(await d.evaluate(el=>el.open)))await d.locator('summary').click();
 must(await d.evaluate(el=>el.open),'Web extra parameters did not open');
}
async function preset(page,host,id,expected){
 await ensurePanel(page,host);
 if(host==='file'){
  const button=page.locator('[data-testid="sf-preset-list"] [data-preset-id="'+id+'"]');
  must(await button.count()===1,'Exact authored file preset missing',{id});await button.click();
 }else{
  const sel=page.getByTestId('preset-select');must(await sel.count()===1,'Web preset select missing');await sel.selectOption(id);
 }
 const cid=canvasId(host);
 await page.waitForFunction(({cid,p})=>{
  try{const s=JSON.parse(document.querySelector('[data-testid="'+cid+'"]')?.getAttribute('data-capacitor-rendered')||'null');
   return s&&s.t===0&&s.switchMode===p.switchMode&&s.groundMode===p.groundMode
    &&s.sourceVoltageU0===p.sourceVoltageU0&&s.distanceMm===p.distanceMm
    &&s.areaRatioS===p.areaRatioS&&s.dielectricEr===p.dielectricEr
    &&s.oilDropEnabled===p.oilDropEnabled;}catch{return false;}
 },{cid,p:expected},{timeout:12000});
}
async function paused(page,host){
 const b=page.getByTestId(host==='file'?'sf-play-pause':'btn-play-pause');
 must(await b.count()===1&&await b.isEnabled(),'Play/pause control absent or disabled',{host});
 const label=host==='file'?(await b.innerText()).trim():await b.getAttribute('aria-label');
 must(label==='运行','Static setup is not paused',{host,label});
}
async function visibleReadouts(page,host){
 const section=page.getByTestId(host==='file'?'sf-capacitor-readouts':'capacitor-readouts');
 must(await section.count()===1,'Capacitor readouts absent',{host});
 if(host==='web')await page.getByTestId('btn-panel-detail-readouts').click();
 await section.scrollIntoViewIfNeeded();must(await section.isVisible(),'Capacitor readouts not visible',{host});
}
async function inputInfo(page,host,key,mode='open-const-q'){
 const id=tid(host,key),loc=page.getByTestId(id);
 must(await loc.count()===1,'Native range input missing',{host,key,id});
 await loc.scrollIntoViewIfNeeded();
 must(await loc.isVisible()&&await loc.isEnabled(),'Native inspector input is hidden or read-only',{host,key});
 must(await loc.getAttribute('type')==='range','Expected a native range input',{host,key});
 let caption='',labelCount=0;
 if(host==='web'){
  const label=page.locator('label[for="param-'+key+'"]');
  must(await label.count()===1&&await label.isVisible(),'Web range input lacks visible programmatic label',{key});
  caption=(await label.innerText()).trim();
 }else{
  const group=loc.locator('xpath=..'),text=await group.innerText();
  const edit=mode==='open-const-q'?EDITS.find(x=>x.key===key):null;
  caption=edit?.label||(key==='sourceVoltageU0'?'恒压电源 U₀':'');
  must(text.includes(caption),'Standalone visible adjacent caption mismatch',{key,caption,text});
  labelCount=await loc.evaluate(el=>el.labels?.length??0);
 }
 const attrs={min:Number(await loc.getAttribute('min')),max:Number(await loc.getAttribute('max')),step:Number(await loc.getAttribute('step'))};
 return {id,loc,value:Number(await loc.inputValue()),caption,labelCount,attrs};
}
async function paramsNow(page,host,mode){
 const keys=['sourceVoltageU0','refDistanceMm','refAreaRatioS','refDielectricEr','distanceMm','areaRatioS','dielectricEr','probeFracP'];
 const p={switchMode:mode,groundMode:'bottom',oilDropEnabled:false};
 for(const k of keys)p[k]=(await inputInfo(page,host,k)).value;
 return p;
}
async function displayed(page,host,key){
 const el=page.getByTestId(prefix(host)+key);
 must(await el.count()===1&&await el.isVisible(),'Visible physical readout absent',{host,key});
 const text=(await el.innerText()).trim(),value=Number.parseFloat(text);
 must(Number.isFinite(value),'Visible readout is not numeric',{host,key,text});
 return {text,value};
}
async function openCheck(page,host,name,cInitial){
 const p=await paramsNow(page,host,'open-const-q'),s=await frame(page,host),m=calc(p);
 must(s.t===0&&s.switchMode==='open-const-q'&&s.groundMode==='bottom'&&s.oilDropEnabled===false,
  'Open-Q setup left t=0/static/bottom/ordinary capacitor',{host,name,state:{t:s.t,mode:s.switchMode,ground:s.groundMode,oil:s.oilDropEnabled}});
 for(const k of ['sourceVoltageU0','distanceMm','areaRatioS','dielectricEr'])close(host+' '+name+' rendered live '+k,s[k],p[k],1e-12);
 close(host+' '+name+' C',s.capacitancePF,m.C*1e12);
 close(host+' '+name+' Q',s.chargeNC,m.Q*1e9);
 close(host+' '+name+' Qref',s.referenceChargeNC,m.Q0*1e9);
 close(host+' '+name+' U',s.voltageV,m.U);
 close(host+' '+name+' Ey',s.fieldEy,m.Ey);
 close(host+' '+name+' E',s.storedEnergyUJ,m.E*1e6);
 if(cInitial!==null)close(host+' '+name+' present C unchanged by historical edits',m.C,cInitial,1e-12);
 await paused(page,host);
 const r={};
 for(const k of ['capacitancePF','chargeNC','referenceChargeNC','voltageV','fieldEy','storedEnergyUJ'])r[k]=await displayed(page,host,k);
 closeText(host+' visible C',r.capacitancePF.value,m.C*1e12);
 closeText(host+' visible Q',r.chargeNC.value,m.Q*1e9);
 closeText(host+' visible Qref',r.referenceChargeNC.value,m.Q0*1e9);
 closeText(host+' visible U',r.voltageV.value,m.U);
 closeText(host+' visible Ey',r.fieldEy.value,m.Ey);
 closeText(host+' visible energy',r.storedEnergyUJ.value,m.E*1e6);
 close(host+' current charge equals Qref',s.chargeNC,s.referenceChargeNC,1e-12);
 return {params:p,rendered:s,oracle:m,readouts:r};
}
async function edit(page,host,e){
 const f=await inputInfo(page,host,e.key);
 must(f.value===e.before&&f.caption===e.label,'Reference input is not at its authored open-mode baseline',{host,key:e.key,value:f.value,caption:f.caption});
 for(const k of ['min','max','step'])close(host+' '+e.key+' '+k,f.attrs[k],e[k],1e-12);
 for(let i=0;i<e.n;i++){
  await f.loc.press(e.keyName);
  const expected=e.before+(e.after-e.before)*(i+1)/e.n;
  await page.waitForFunction(({id,value})=>{const x=document.querySelector('[data-testid="'+id+'"]');return x&&Math.abs(Number(x.value)-value)<=1e-10;},
   {id:f.id,value:expected},{timeout:8000});
 }
 const value=Number(await page.getByTestId(f.id).inputValue());
 must(value===e.after,'Native keyboard edit did not land on the exact schema step',{host,key:e.key,value,expected:e.after});
 const events=await page.evaluate(()=>window.__e02RefEvents||[]),own=events.filter(x=>x.testId===f.id);
 const keys=own.filter(x=>x.type==='keydown'&&x.key===e.keyName&&x.trusted);
 const inputs=own.filter(x=>x.type==='input'&&x.trusted);
 const expectedSequence=Array.from({length:e.n},(_,i)=>e.before+(e.after-e.before)*(i+1)/e.n);
 const actualSequence=inputs.map(x=>Number(x.value));
 must(keys.length===e.n&&actualSequence.length===e.n&&expectedSequence.every((v,i)=>Math.abs(v-actualSequence[i])<=1e-10),
  'Trusted native key/input sequence does not match each authored range step',{host,key:e.key,keys:keys.length,expectedSequence,actualSequence,events:own});
 return {key:e.key,label:e.label,role:e.role||'historical baseline only',before:f.value,after:value,
  caption:f.caption,semanticLabelCount:f.labelCount,attrs:f.attrs,keyPress:e.keyName,presses:e.n,
  trustedKeydowns:keys.length,trustedInputEvents:inputs.length,expectedSequence,actualSequence,events:own};
}
async function closedOnly(page,host){
 await preset(page,host,CLOSED,{switchMode:'closed-const-u',groundMode:'bottom',sourceVoltageU0:200,distanceMm:16,
  refDistanceMm:20,areaRatioS:.85,refAreaRatioS:1,dielectricEr:2.5,refDielectricEr:1,oilDropEnabled:false});
 if(host==='web')await moreParams(page,host);
 const absent={};
 for(const k of ['refDistanceMm','refAreaRatioS','refDielectricEr']){
  const count=await page.getByTestId(tid(host,k)).count();
  must(count===0,'Closed-U mode exposes an open-Q-only reference input',{host,key:k,count});
  if(host==='web')must(await page.locator('label[for="param-'+k+'"]').count()===0,'Closed-U mode retains historical caption',{host,key:k});
  absent[k]=count;
 }
 const u=await inputInfo(page,host,'sourceVoltageU0','closed-const-u'),expected='恒压电源 U₀';
 must(u.caption===expected,'Closed mode did not relabel Uref as live source U0',{host,caption:u.caption});
 const qref=page.getByTestId(prefix(host)+'referenceChargeNC');
 must(await qref.count()===0,'Closed-U mode shows stale reference-charge readout',{host});
 const s=await frame(page,host);
 must(s.t===0&&s.switchMode==='closed-const-u','Closed visibility setup changed mode or time',{host,t:s.t,mode:s.switchMode});
 await paused(page,host);
 return {preset:CLOSED,absentReferenceControls:absent,sourceLabel:u.caption,qrefReadoutCount:0,t:s.t,
  claim:'visibility-only setup; not a mode-switch, physics, motion, ground or camera test'};
}
async function screenshot(page,host,name){
 const file=path.join(OUT,host+'-'+name+'.png'),bytes=await page.screenshot({path:file,fullPage:false});
 return {path:file,bytes:bytes.length,sha256:hash(bytes)};
}
async function hostAudit(browser,host,url,origin){
 const out={host,url,status:'HOLD',edits:[],errors:{console:[],page:[],http:[],external:[]}};
 const ctx=await browser.newContext({viewport:VIEW,deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',hasTouch:false});
 if(host==='file')await ctx.setOffline(true);
 await ctx.addInitScript(()=>{
  const log=[];Object.defineProperty(window,'__e02RefEvents',{value:log,configurable:false});
  for(const type of ['keydown','input','change'])document.addEventListener(type,event=>{
   const el=event.target,id=el instanceof HTMLElement?el.dataset.testid:null;
   if(id&&/^(param-slider-|sf-param-)/.test(id))log.push({type,testId:id,key:event.key||null,value:'value' in el?String(el.value):null,trusted:event.isTrusted});
  },true);
 });
 await ctx.route('**/*',route=>{
  let u;try{u=new URL(route.request().url());}catch{out.errors.external.push(route.request().url());return route.abort();}
  const local=['file:','data:','blob:'].includes(u.protocol);
  if(!local&&(host==='file'||!origin||u.origin!==origin)) {out.errors.external.push(u.href);return route.abort();}
  return route.continue();
 });
 const page=await ctx.newPage();page.setDefaultTimeout(12000);
 page.on('console',m=>{if(m.type()==='error')out.errors.console.push(m.text());});
 page.on('pageerror',e=>out.errors.page.push(e.message));
 page.on('response',r=>{if(r.status()>=400)out.errors.http.push(r.status()+' '+r.url());});
 try{
  await page.goto(url,{waitUntil:'domcontentloaded',timeout:30000});
  const id=canvasId(host);
  await page.waitForFunction(id=>{try{const e=document.querySelector('[data-testid="'+id+'"]');const s=JSON.parse(e?.getAttribute('data-capacitor-rendered')||'null');return s&&s.t===0;}catch{return false;}},id,{timeout:20000});
  if(host==='web')await page.waitForFunction(m=>document.querySelector('[data-testid="app-shell"]')?.getAttribute('data-model-id')===m,MODEL,{timeout:20000});
  await preset(page,host,OPEN,STOCK);await moreParams(page,host);await visibleReadouts(page,host);
  const stockParams=await paramsNow(page,host,'open-const-q');
  for(const key of ['sourceVoltageU0','refDistanceMm','refAreaRatioS','refDielectricEr','distanceMm','areaRatioS','dielectricEr','probeFracP'])
   close(host+' exact open-stock '+key,stockParams[key],STOCK[key],1e-12);
  const initial=await openCheck(page,host,'authored stock',null);
  out.openStock={preset:OPEN,...initial,screenshot:await screenshot(page,host,'open-stock')};
  const Cinitial=initial.oracle.C;
  for(const e of EDITS){const changed=await edit(page,host,e);const checked=await openCheck(page,host,'after '+e.key,Cinitial);out.edits.push({edit:changed,readback:checked});}
  out.finalOpen=out.edits[out.edits.length-1].readback;
  out.finalOpenScreenshot=await screenshot(page,host,'open-after-four-edits');
  out.closedVisibility=await closedOnly(page,host);
  out.closedScreenshot=await screenshot(page,host,'closed-reference-inputs-absent');
  out.events=await page.evaluate(()=>window.__e02RefEvents||[]);
  out.status=['console','page','http','external'].every(k=>out.errors[k].length===0)?'SCOPED_PASS':'HOLD';
 }catch(e){
  out.status='HOLD';out.failure=String(e.stack||e);
  try{out.diagnostics.rendered=await frame(page,host);}catch(x){out.diagnostics={renderedError:String(x)};}
 }finally{await ctx.close();}
 return out;
}
let browser=null,server=null,fatal=null;
try{
 report.provenance.checkoutHead=git(['rev-parse','HEAD']);must(report.provenance.checkoutHead,'Cannot identify checkout HEAD');
 report.provenance.shallow=git(['rev-parse','--is-shallow-repository'])==='true';
 if(report.provenance.githubSha)must(report.provenance.githubSha===report.provenance.checkoutHead,'Workflow SHA differs from exact checkout');
 if(!report.provenance.shallow){
  let ancestor=false;try{execFileSync('git',['merge-base','--is-ancestor',PIN,'HEAD'],{stdio:'ignore'});ancestor=true;}catch{}
  must(ancestor,'R296 source pin is not an ancestor of this audit commit',{pin:PIN,head:report.provenance.checkoutHead});
 }
 report.provenance.baseAncestry=report.provenance.shallow?'Checked through the public Git commit graph before dispatch; product files are independently blob-pinned below.':'Verified in local Git ancestry';
 for(const [file,expected] of Object.entries(BLOBS)){
  const actual=git(['rev-parse','HEAD:'+file]);report.provenance.expectedBlobs[file]={expected,actual};
  must(actual===expected,'Product/host source changed; do not attribute this audit to another model build',{file,expected,actual});
 }
 report.provenance.offlineHtml.sha256=hash(fs.readFileSync(HTML));
 const buildSha=report.provenance.buildSha||report.provenance.githubSha;
 if(buildSha)must(buildSha===PIN||buildSha===report.provenance.checkoutHead,'Build SHA is not pinned R296 or exact audit checkout',{buildSha});
 if(report.provenance.sourceSha)must(report.provenance.sourceSha===PIN||report.provenance.sourceSha===report.provenance.checkoutHead,'Source SHA is not exact R296/audit checkout',{sourceSha:report.provenance.sourceSha});
 if(!ARGS['web-origin']){server=await startDistServer();ARGS['web-origin']=server.origin;}
 const base=new URL(ARGS['web-origin']);must(base.protocol==='http:'||base.protocol==='https:','Web origin must be HTTP(S)');
 const web=new URL('/PhysForge/',base);web.searchParams.set('model',MODEL);web.searchParams.set('audit','direct-e02-open-reference-inspector');
 browser=await launchBrowser();
 report.environments.web=await hostAudit(browser,'web',web.href,base.origin);
 report.environments.file=await hostAudit(browser,'file',pathToFileURL(HTML).href,null);
 const w=report.environments.web,f=report.environments.file;
 if(w.finalOpen&&f.finalOpen){
  report.crossHost={status:'MEASURED',fields:{},deltas:{}};
  for(const k of ['sourceVoltageU0','refDistanceMm','refAreaRatioS','refDielectricEr','distanceMm','areaRatioS','dielectricEr'])
   report.crossHost.fields[k]={web:w.finalOpen.params[k],file:f.finalOpen.params[k]};
  for(const k of ['capacitancePF','chargeNC','referenceChargeNC','voltageV','fieldEy','storedEnergyUJ']){
   const a=w.finalOpen.rendered[k],b=f.finalOpen.rendered[k];report.crossHost.deltas[k]=a-b;close('Web/file '+k,a,b,1e-10);
  }
 }
 if(w.status==='SCOPED_PASS'&&f.status==='SCOPED_PASS')report.result='SCOPED_PASS';
 else fatal=Error('At least one host has a scoped HOLD; see actual run diagnostics.');
}catch(e){fatal=e;report.result='HOLD';report.failure=String(e.stack||e);}
finally{
 report.completedAt=new Date().toISOString();
 report.outputs=fs.readdirSync(OUT).filter(x=>x.endsWith('.png')).map(x=>{
  const b=fs.readFileSync(path.join(OUT,x));return {path:path.join(OUT,x),bytes:b.length,sha256:hash(b)};
 });
 const receipt=path.join(OUT,'direct-e02-open-reference-inspector.json');
 fs.writeFileSync(receipt,JSON.stringify(report,null,2));
 report.receipt={path:receipt,bytes:fs.statSync(receipt).size,sha256:hash(fs.readFileSync(receipt))};
 console.log(JSON.stringify(report,null,2));
 if(browser)await browser.close();
 if(server?.server)await new Promise(resolve=>server.server.close(resolve));
}
if(fatal)process.exitCode=1;
