#!/usr/bin/env node
/**
 * E02 switch-mode retry only. Each isolated host selects the exact authored
 * stock preset once, verifies its real bottom/closed native selector state,
 * then changes the actual native switchMode control closed→open→closed.
 * No ground-mode transitions are replayed. Measures compact controls at 1280x720.
 * Requires an existing public Web dist and exact disconnected HTML:
 *   node scripts/audit-dot-direct-e02-switch-mode-keyboard.mjs --offline-html=/absolute/path/e02.html
 */
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const MODEL='em-capacitor-millikan', PRESET='closed-switch-const-u';
const PRODUCT_BASE='38e2413b8f9b8dc0a3d84aa9aebc9bc8bf541b6b'; // R282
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
const EPS0=8.8541878128e-12, BASE_AREA=.04, VIEW={width:1280,height:720};
const STOCK={switchMode:'closed-const-u',groundMode:'bottom',sourceVoltageU0:200,distanceMm:16,
  refDistanceMm:20,areaRatioS:.85,refAreaRatioS:1,dielectricEr:2.5,refDielectricEr:1,
  probeFracP:.5,oilDropEnabled:false,dropChargeSteps:2,dropMassScale:1,stokesDrag:4};
const PARAMS=['sourceVoltageU0','distanceMm','areaRatioS','dielectricEr','probeFracP'];
const REFS=['refDistanceMm','refAreaRatioS','refDielectricEr'];
const OPTIONS=['closed-const-u','open-const-q'];
const ARGS=Object.fromEntries(process.argv.slice(2).filter(x=>x.startsWith('--')).map(x=>{const k=x.slice(2).split('=',1)[0];return[k,x.includes('=')?x.slice(x.indexOf('=')+1):'true'];}));
if(ARGS.help==='true'){console.log('Needs --offline-html=/absolute/path/e02.html. Optional --web-origin and --out. Tests only native switch mode closed→open→closed on Web and file://, compact 1280x720.');process.exit(0);}
if(!ARGS['offline-html'])throw Error('Missing --offline-html; file-origin verification is required.');
const GROUND_ONLY=ARGS['ground-only']==='true';
const HTML=path.resolve(ARGS['offline-html']);
if(!fs.existsSync(HTML)||!fs.statSync(HTML).isFile())throw Error('Standalone HTML missing: '+HTML);
const OUT=path.resolve(ARGS.out||(GROUND_ONLY?'artifacts/dot-direct-e02-ground-keyboard':'artifacts/dot-direct-e02-switch-mode-keyboard'));fs.mkdirSync(OUT,{recursive:true});
const report={schema:'physforge.dot-direct.e02-switch-mode-retry.v1',
  scope:GROUND_ONLY?['Native physical ground position select typed by keyboard. Distinguish reference shift from real voltage/field/energy changes, Web/file.']:['Fresh exact closed-switch-const-u stock and actual native switchMode closed→open→closed on Web and disconnected standalone.','Independent C/Q/U/E/φ/energy/reference oracle.','Native switch selector and visible caption within compact 1280x720; full presentation is NOT_RUN.'],
  boundaries:GROUND_ONLY?['Ground only; no oil-motion, switch state edit, product or hardware claims.']:['No ground-mode transitions; bottom grounding is an exact-stock precondition only.','No oil-drop motion/toggle, no apparatus, no product/UI/workflow/ledger edits, no Actions, no full E02 acceptance.','No preset substitutes for a native switch selector; missing selector is HOLD.'],
  reusedEvidence:[{source:'Parent-confirmed R280 E02',status:'reused',detail:'Actual bottom stock and bottom→top→none ground sequence passed on both hosts; not repeated.'},{source:'Parent-confirmed R275 E02',status:'reused',detail:'Charge, mass, damping and actual one-step passed both hosts; not repeated.'}],
  model:MODEL,preset:PRESET,productBase:PRODUCT_BASE,compactViewport:VIEW,environments:{},crossHost:{},status:'HOLD',completedAt:null,
  provenance:{head:null,expectedSourceBlobs:{},sourceFiles:[],offlineHtml:{path:HTML,bytes:fs.statSync(HTML).size,sha256:null},buildSha:process.env.PHYSFORGE_BUILD_SHA||null,productSha:process.env.PHYSFORGE_PRODUCT_SHA||null}};
function git(a){try{return execFileSync('git',a,{encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim();}catch{return null;}}
function sha(x){return createHash('sha256').update(x).digest('hex');}
function info(f){const b=fs.readFileSync(f);return{path:f,bytes:b.length,sha256:sha(b)};}
function must(x,m,d){if(!x)throw Error(m+(d===undefined?'':': '+JSON.stringify(d)));}
function near(label,a,b,tol=3e-8){must(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=tol*Math.max(1,Math.abs(a),Math.abs(b)),label,{a,b,tol});}
function parse(s,n){must(s,'Missing '+n);try{return JSON.parse(s);}catch(e){throw Error('Invalid '+n+': '+String(e));}}
const canvas=(p,h)=>p.getByTestId(h==='file'?'sf-canvas':'simulation-canvas');
async function state(p,h){const c=canvas(p,h);return parse(await c.getAttribute('data-capacitor-rendered'),'capacitorRendered');}
function calc(p){
 const d=Math.max(.002,p.distanceMm*.001),area=BASE_AREA*Math.max(.05,p.areaRatioS),er=Math.max(1,p.dielectricEr),c=EPS0*er*area/d;
 const rd=Math.max(.002,p.refDistanceMm*.001),rc=EPS0*Math.max(1,p.refDielectricEr)*Math.max(.05,p.refAreaRatioS)*BASE_AREA/rd,rq=rc*p.sourceVoltageU0;
 const q=p.switchMode==='open-const-q'?rq:c*p.sourceVoltageU0,u=p.switchMode==='open-const-q'?q/c:p.sourceVoltageU0;
 const ey=u===0?0:-u/d,bot=p.groundMode==='bottom'?0:p.groundMode==='top'?-u:-u/2;
 return{d,area,c,rc,rq,q,u,ey,bot,top:bot+u,phi:bot+u*Math.max(0,Math.min(1,p.probeFracP)),energy:.5*c*u*u};
}
function check(s,p,label){
 const m=calc(p);must(s.t===0,label+' time changed',{t:s.t});
 must(s.switchMode===p.switchMode&&s.groundMode===p.groundMode,label+' mode/ground mismatch',{mode:s.switchMode,ground:s.groundMode});
 must(s.oilDropEnabled===false,label+' stock unexpectedly enabled oil drop');
 for(const [n,a,b] of [['C pF',s.capacitancePF,m.c*1e12],['Q nC',s.chargeNC,m.q*1e9],['U V',s.voltageV,m.u],['signed Ey V/m',s.fieldEy,m.ey],['bottom φ',s.phiBottomV,m.bot],['top φ',s.phiTopV,m.top],['probe φ',s.phiPV,m.phi],['energy µJ',s.storedEnergyUJ,m.energy*1e6]])near(label+' '+n,a,b);
 if(p.switchMode==='open-const-q'){must(Object.hasOwn(s,'referenceChargeNC'),label+' lacks Qref');near(label+' Qref',s.referenceChargeNC,m.rq*1e9);near(label+' Q=Qref',s.chargeNC,s.referenceChargeNC);}
 else must(!Object.hasOwn(s,'referenceChargeNC'),label+' stale Qref');
 return m;
}
async function panel(p,h){
 if(h==='file'){
  const x=p.getByTestId('sf-parameter-panel');if(await x.getAttribute('hidden')!==null)await p.getByTestId('sf-toggle-parameters').click();
  await p.waitForFunction(()=>{const e=document.querySelector('[data-testid="sf-parameter-panel"]');return e&&!e.hidden;},{timeout:10000});
 }else if(!(await p.getByTestId('right-control-panel').isVisible().catch(()=>false)))await p.getByTestId('btn-tools-parameter-panel').click();
}
async function choosePreset(p,h){
 await panel(p,h);
 if(h==='file')await p.locator('[data-testid="sf-preset-list"] [data-preset-id="'+PRESET+'"]').click();
 else await p.getByTestId('preset-select').selectOption(PRESET);
 const id=h==='file'?'sf-canvas':'simulation-canvas';
 await p.waitForFunction(({id,s})=>{try{const x=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.getAttribute('data-capacitor-rendered')||'null');return x&&x.t===0&&x.switchMode===s.switchMode&&x.groundMode===s.groundMode&&x.sourceVoltageU0===s.sourceVoltageU0&&x.distanceMm===s.distanceMm&&x.areaRatioS===s.areaRatioS&&x.dielectricEr===s.dielectricEr&&!x.oilDropEnabled;}catch{return false;}},{id,s:STOCK},{timeout:12000});
}
async function number(p,h,k){const x=p.getByTestId((h==='file'?'sf-param-':'param-slider-')+k);must(await x.count()===1,'native numeric input absent',{h,k});const v=Number(await x.inputValue());must(Number.isFinite(v),'native input nonfinite',{k,v});return v;}
async function params(p,h,mode,refs=false){const out={...STOCK,switchMode:mode};for(const k of PARAMS)out[k]=await number(p,h,k);if(refs)for(const k of REFS)out[k]=await number(p,h,k);return out;}
const exactOptionSet=values=>values.length===OPTIONS.length&&new Set(values).size===OPTIONS.length&&OPTIONS.every(v=>values.includes(v));
async function switchControl(p,h){
 let c,label,accessibleName=null;
 if(h==='web'){
  c=p.locator('#param-switchMode');must(await c.count()===1,'Web native switch select missing');
  const l=p.locator('label[for="param-switchMode"]');must(await l.count()===1,'Web switch select lacks associated label');
  label=(await l.innerText()).trim();accessibleName=label;must(label==='比较实验模式','Web switch label mismatch',{label});
  must(await p.getByLabel(label,{exact:true}).count()===1,'Web switch label not accessible');
 }else{
  const all=p.locator('select'),matches=[];
  for(let i=0;i<await all.count();i++)if(exactOptionSet(await all.nth(i).locator('option').evaluateAll(os=>os.map(o=>o.value))))matches.push(all.nth(i));
  must(matches.length===1,'Standalone real switch select missing/ambiguous',{selectCount:await all.count(),matches:matches.length});c=matches[0];
  const l=c.locator('xpath=..').locator('span');must(await l.count()===1,'Standalone switch lacks sibling visible caption');
  label=(await l.innerText()).trim();accessibleName=await c.getAttribute('aria-label');must(label==='比较实验模式','Standalone switch caption mismatch',{label});
 }
 const values=await c.locator('option').evaluateAll(os=>os.map(o=>o.value));must(exactOptionSet(values),'switch options mismatch',{h,values});
 await c.locator('xpath=..').scrollIntoViewIfNeeded();must(await c.isVisible(),'switch select not visible');
 const rect=await c.boundingBox(),labelRect=await (h==='web'?p.locator('label[for="param-switchMode"]'):c.locator('xpath=..').locator('span')).boundingBox();
 must(rect&&labelRect,'switch select/caption missing rendered bounds');
 const inside=r=>r.x>=0&&r.y>=0&&r.x+r.width<=VIEW.width+.5&&r.y+r.height<=VIEW.height+.5;
 must(inside(rect)&&inside(labelRect),'compact select or caption clipped',{h,rect,labelRect});
 must(!(rect.x<labelRect.x+labelRect.width&&rect.x+rect.width>labelRect.x&&rect.y<labelRect.y+labelRect.height&&rect.y+rect.height>labelRect.y),'compact switch label overlaps select',{h,rect,labelRect});
 return{c,label,accessibleName,rect,labelRect};
}
async function snap(p,h,name){
 const f=path.join(OUT,h+'-'+name+'.png'),b=await p.screenshot({path:f,fullPage:false});return{path:f,bytes:b.length,sha256:sha(b)};
}
async function setMode(p,h,value){
 const f=await switchControl(p,h),before=await f.c.inputValue(),s=await state(p,h);
 must(s.switchMode===before&&s.groundMode==='bottom','selector/rendered stock mismatch before native mode change',{h,before,rendered:s.switchMode,ground:s.groundMode});
 await f.c.evaluate(el=>{window.__e02Events=window.__e02Events||[];el.addEventListener('change',e=>window.__e02Events.push({value:e.target.value,isTrusted:e.isTrusted}),{once:true});});
 const order=await f.c.locator('option').evaluateAll(a=>a.map(x=>x.value));
 const oldIndex=order.indexOf(before),newIndex=order.indexOf(value);
 must(Math.abs(newIndex-oldIndex)===1,'native keyboard step follows actual option order',{h,order,before,value});
 const key=newIndex<oldIndex?'ArrowUp':'ArrowDown';
 await f.c.focus();
 await f.c.press(key);
 const id=h==='file'?'sf-canvas':'simulation-canvas';
 await p.waitForFunction(({id,v})=>{try{const x=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.getAttribute('data-capacitor-rendered')||'null');return x&&x.t===0&&x.switchMode===v&&x.groundMode==='bottom';}catch{return false;}},{id,v:value},{timeout:10000});
 const after=await switchControl(p,h),readback=await after.c.inputValue();must(readback===value,'native mode value did not persist',{h,before,value,readback});
 const ev=await p.evaluate(()=>window.__e02Events||[]);must(ev.some(x=>x.value===value&&x.isTrusted),'trusted native keyboard change absent',{h,value,ev,key});
 return{host:h,before,after:readback,key,event:ev.filter(x=>x.value===value).at(-1),caption:after.label,accessibleName:after.accessibleName,rect:after.rect,labelRect:after.labelRect,rendered:await state(p,h),screenshot:await snap(p,h,'switch-'+value)};
}
async function audit(browser,h,url,origin){
 const r={host:h,url,status:'HOLD',switchMode:[],readbacks:[],errors:{console:[],page:[],http:[],external:[]}};
 const ctx=await browser.newContext({viewport:VIEW,deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
 if(h==='file')await ctx.setOffline(true);
 await ctx.route('**/*',route=>{let u;try{u=new URL(route.request().url());}catch{r.errors.external.push(route.request().url());return route.abort();}
  if((u.protocol==='http:'||u.protocol==='https:')&&(h==='file'||u.origin!==origin)){r.errors.external.push(u.href);return route.abort();}return route.continue();});
 const p=await ctx.newPage();p.setDefaultTimeout(12000);p.on('console',m=>{if(m.type()==='error')r.errors.console.push(m.text());});p.on('pageerror',e=>r.errors.page.push(e.message));p.on('response',x=>{if(x.status()>=400)r.errors.http.push(x.status()+' '+x.url());});
 try{
  await p.goto(url,{waitUntil:'domcontentloaded',timeout:30000});const id=h==='file'?'sf-canvas':'simulation-canvas';
  await p.waitForFunction(id=>{try{const e=document.querySelector('[data-testid="'+id+'"]'),s=JSON.parse(e?.getAttribute('data-capacitor-rendered')||'null'),v=JSON.parse(e?.getAttribute('data-capacitor-view')||'null');return s&&v&&Number.isFinite(s.t);}catch{return false;}},id,{timeout:20000});
  if(h==='web')await p.waitForFunction(m=>document.querySelector('[data-testid="app-shell"]')?.getAttribute('data-model-id')===m,MODEL,{timeout:20000});
  await choosePreset(p,h);const initial=await state(p,h),cp=await params(p,h,'closed-const-u');
  for(const k of PARAMS)near('fresh stock '+k,cp[k],STOCK[k],1e-12);
  must(initial.switchMode==='closed-const-u'&&initial.groundMode==='bottom'&&!initial.oilDropEnabled,'fresh preset is not exact closed bottom ordinary capacitor',{mode:initial.switchMode,ground:initial.groundMode,oil:initial.oilDropEnabled});
  const native=await switchControl(p,h);must(await native.c.inputValue()==='closed-const-u','fresh native selector is not closed',{h,value:await native.c.inputValue()});
  const c0=check(initial,cp,h+' fresh closed U');near('closed U=U0',c0.u,cp.sourceVoltageU0,1e-12);
  must(Math.abs(c0.q-c0.rq)>Math.max(1e-12,Math.abs(c0.q)*.05),'fixture does not distinguish current Q from Qref');
  r.preset={id:PRESET,freshNativeMode:await native.c.inputValue(),groundMode:'bottom',params:cp,state:initial,oracle:c0,viewport:VIEW,screenshot:await snap(p,h,'fresh-closed-stock')};
  r.readbacks.push({case:'fresh closed U stock',params:cp,state:initial,oracle:c0});
  if(GROUND_ONLY){
   const available=['bottom','top','none'];
   let ground=null;
   if(h==='web')ground=p.locator('#param-groundMode');
   else{
    const choices=p.locator('select'),matched=[];
    for(let i=0;i<await choices.count();i++){
     const e=choices.nth(i),v=await e.locator('option').evaluateAll(a=>a.map(x=>x.value));
     if(v.length===3&&available.every(k=>v.includes(k)))matched.push(e);
    }
    must(matched.length===1,'one genuine standalone ground select found',matched.length);ground=matched[0];
   }
   must(await ground.count()===1,'one genuine ground select is present',{h});
   await ground.scrollIntoViewIfNeeded();must(await ground.isVisible(),'actual ground input is visible',{h});
   const order=await ground.locator('option').evaluateAll(a=>a.map(e=>e.value));
   must(order.length===3&&available.every(k=>order.includes(k)),'exact ground author options',{h,order});
   await ground.evaluate(el=>{window.__groundKeyEvents=[];el.addEventListener('change',e=>window.__groundKeyEvents.push({value:e.target.value,isTrusted:e.isTrusted}));});
   r.ground=[];
   for(const value of ['top','none','top','bottom']){
    const before=await ground.inputValue(),delta=order.indexOf(value)-order.indexOf(before);
    must(Math.abs(delta)===1,'next keyboard step is adjacent in actual authored option order',{h,value,before,order});
    const key=delta>0?'ArrowDown':'ArrowUp';
    await ground.focus();await ground.press(key);
    await p.waitForFunction(({id,value})=>{const c=document.querySelector('[data-testid="'+id+'"]');try{
     const z=JSON.parse(c.dataset.capacitorRendered);
     return z.groundMode===value&&z.switchMode==='closed-const-u'&&z.t===0;
    }catch{return false;}},{id:h==='file'?'sf-canvas':'simulation-canvas',value},{timeout:9000});
    const z=await state(p,h),m=check(z,{...cp,groundMode:value},h+' trusted ground '+value);
    must(await ground.inputValue()===value,'native ground value persists',{h,value});
    for(const n of ['voltageV','chargeNC','capacitancePF','fieldEy','storedEnergyUJ','t'])near('ground does not change '+n,z[n],initial[n],1e-12);
    r.ground.push({value,key,oracle:m,figure:await snap(p,h,'ground-'+value+'-'+r.ground.length)});
   }
   const events=await p.evaluate(()=>window.__groundKeyEvents);
   must(events.length===4&&events.every((a,i)=>a.isTrusted&&a.value===r.ground[i].value),'four independently trusted real keyboard transitions',{h,events});
   r.groundEvents=events;
   r.status=Object.values(r.errors).every(x=>x.length===0)?'SCOPED_PASS':'HOLD';
   return r;
  }
  r.switchMode.push(await setMode(p,h,'open-const-q'));
  const op=await params(p,h,'open-const-q',true);
  for(const k of PARAMS)near('open mode retained '+k,op[k],STOCK[k],1e-12);
  for(const k of REFS)near('open reference '+k,op[k],STOCK[k],1e-12);
  const os=await state(p,h),om=check(os,op,h+' open Q');must(Math.abs(om.u-op.sourceVoltageU0)>1e-6,'open mode U did not differ from U0');
  must(Math.abs(om.q-c0.q)>Math.abs(c0.q)*.05,'open mode Q not distinguishable from closed Q');
  r.readbacks.push({case:'open Q with actual reference values',params:op,state:os,oracle:om,screenshot:await snap(p,h,'open-held-q')});
  r.switchMode.push(await setMode(p,h,'closed-const-u'));
  const cs=await state(p,h),back={...op,switchMode:'closed-const-u'},cm=check(cs,back,h+' returned closed');
  near('returned closed Q=CU0',cs.chargeNC,cm.c*back.sourceVoltageU0*1e9);near('returned closed U=U0',cs.voltageV,back.sourceVoltageU0);
  r.readbacks.push({case:'return closed U; reference inputs retained',params:back,state:cs,oracle:cm,screenshot:await snap(p,h,'return-closed-u')});
  r.status=Object.values(r.errors).every(x=>x.length===0)?'SCOPED_PASS':'HOLD';
 }catch(e){r.status='HOLD';r.failure=String(e.stack||e);r.failureDiagnostics={state:await state(p,h).catch(x=>({error:String(x)}))};try{const f=await switchControl(p,h);r.failureDiagnostics.switchMode={value:await f.c.inputValue(),caption:f.label,rect:f.rect,labelRect:f.labelRect};}catch(x){r.failureDiagnostics.switchMode={error:String(x)};}}
 finally{await ctx.close();}
 return r;
}
let browser=null,server=null,fatal=null;
try{
 report.provenance.head=git(['rev-parse','HEAD']);
 for(const [f,want] of Object.entries(BLOBS)){const got=git(['rev-parse','HEAD:'+f]);report.provenance.expectedSourceBlobs[f]={expected:want,actual:got};if(got!==want)throw Error('Pinned R282 E02/host source mismatch; HOLD: '+f);}
 report.provenance.sourceFiles=[...Object.keys(BLOBS),'docs/final-parallel/direct-manipulation-dot/MISSION.md','docs/final-parallel/direct-manipulation-dot/HANDOFF.md'].map(f=>({path:f,blob:git(['rev-parse','HEAD:'+f])}));
 report.provenance.offlineHtml.sha256=sha(fs.readFileSync(HTML));
 if(!ARGS['web-origin']){server=await startDistServer();ARGS['web-origin']=server.origin;}
 const origin=new URL(ARGS['web-origin']);must(['http:','https:'].includes(origin.protocol),'--web-origin must be HTTP(S)');
 const web=new URL('/PhysForge/',origin);web.searchParams.set('model',MODEL);web.searchParams.set('audit','direct-e02-switch-mode-retry');
 browser=await launchBrowser();
 // Separate host results ensure a failure in one cannot mask the other host.
 report.environments.web=await audit(browser,'web',web.href,origin.origin);
 report.environments.file=await audit(browser,'file',pathToFileURL(HTML).href,null);
 const pass=Object.values(report.environments).every(x=>x.status==='SCOPED_PASS');
 report.crossHost={perHostStatus:Object.fromEntries(Object.entries(report.environments).map(([k,v])=>[k,v.status])),
  nativeTransitions:Object.fromEntries(Object.entries(report.environments).map(([k,v])=>[k,v.switchMode.map(x=>({before:x.before,after:x.after,event:x.event}))])),
  compactViewport:VIEW,groundTransitions:'NOT_RUN',presentation:'NOT_RUN'};
 if(pass)report.status='SCOPED_PASS';else fatal=Error('E02 switch-mode retry has host-specific HOLD; see diagnostics.');
}catch(e){fatal=e;report.failure=String(e.stack||e);report.status='HOLD';}
finally{
 report.completedAt=new Date().toISOString();report.outputs=fs.readdirSync(OUT).filter(x=>x.endsWith('.png')).map(x=>info(path.join(OUT,x)));
 const file=path.join(OUT,'direct-e02-switch-mode-retry.json');fs.writeFileSync(file,JSON.stringify(report,null,2));report.receipt={path:file,...info(file)};
 console.log(JSON.stringify(report,null,2));if(browser)await browser.close();if(server?.server)await new Promise(resolve=>server.server.close(resolve));
}
if(fatal)process.exitCode=1;
