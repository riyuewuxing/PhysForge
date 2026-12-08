#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

// B3-only discrete mode-selector delta. Existing receipts already cover six stock
// presets, model-local scalar/G roles, hidden-layer/lifecycle behavior, touch and
// display modes. This script tests the distinct real sceneMode control: trusted
// native ArrowDown transitions across the six modes, actual state-mode readback,
// and the corresponding object-local scalar group entering/leaving the canvas.
// It does not repeat scalar edits, geometry drags, touch, camera, or presentation.
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const MODEL='builder-optics-ray';
const PRODUCT_PIN='396e9cf93acdf31126575a0104e3c0f43348d78e'; // exact R320 product-equivalent baseline
const PRODUCT=(process.env.PHYSFORGE_PRODUCT_SHA||PRODUCT_PIN).trim();
const SOURCE=(process.env.GITHUB_SHA||execFileSync('git',['rev-parse','HEAD'],{cwd:ROOT,encoding:'utf8'}).trim()).trim();
const VIEWPORT={width:1024,height:768};
const DPR=2;
const WEB_ONLY=process.argv.includes('--web-only');
const PASS=WEB_ONLY?'PASS_SCOPED_NATIVE_SCENE_MODE_ROLE_SWITCH_WEB_ONLY':'PASS_SCOPED_NATIVE_SCENE_MODE_ROLE_SWITCH_WEB_AND_DISCONNECTED_FILE';
const OUT=path.resolve(ROOT,'artifacts/dot-direct-b3-native-mode-switch');
const DIST=path.resolve(ROOT,'apps/web/dist');
const OFFLINE_HTML=path.join(OUT,'standalone-optics-exact-source.html');
const SHA=b=>createHash('sha256').update(b).digest('hex');
const MODE_SEQUENCE=[
  {mode:'tir-interface',preset:'tir-water-air',group:'interface',label:'介质参数'},
  {mode:'parallel-slab',group:'slab',label:'玻璃砖参数'},
  {mode:'prism-dispersion',group:'prism',label:'棱镜参数'},
  {mode:'optical-fiber',group:'fiber',label:'光纤参数'},
  {mode:'double-slit',group:'slits',label:'双缝参数'},
  {mode:'thin-lens-imaging',group:null,label:null}
];
const PRODUCT_BLOB_PINS=[
  ['simulations/optics-ray-studio/plugin.ts','88f77cd201bf543a61edefe79caebde303abd958'],
  ['simulations/optics-ray-studio/engine.ts','71617f42615a02674f381b489a0c92fb7c012703'],
  ['simulations/optics-ray-studio/directScalarGroups.test.ts','e6f71f9fff410adb9a088a0bcb6cc7a5b3678493'],
  ['apps/web/src/components/RightControlPanel.tsx','efac3d0d7d139e90e03513148dd24e8ec9439a62'],
  ['apps/web/src/components/DirectScalarControls.tsx','ecaa74fd710cc2bfd2ca9d33a8425302ed532eb8'],
  ['apps/singlefile-exporter/src/SingleFileApp.tsx','0ceaefbfe33130be610f6574268c6e17f42bf036'],
  ['apps/web/src/components/SimulationStage.tsx','f1f7df16aabd1a8d5e8d9f0312f275704ad9a815'],
  ['packages/sim-sdk/src/controlHandles.ts','27fb029fe8df212b028ec4f9c239353bfa63d46b'],
  ['apps/web/src/App.tsx','474fb402dd40d8d87cb23c1f59dbfb0173e62480'],
  ['simulations/catalog.ts','58e6085946fc267ab07559ff6f7de0a23daf90e4'],
  ['simulations/registry.ts','00f64f7a0fd62fdb4bcd63bc49049765ae568b23'],
  ['apps/web/src/index.css','a50d601152c5f906aef2a2725f907eb4f9eb9ac1'],
  ['apps/singlefile-exporter/package.json','fbd199d834391e0b58b32aa9d12ba30bb269bad9'],
  ['package.json','5a081f64af07ef1e07b9082db3aae743daece39e'],
  ['pnpm-workspace.yaml','95979bd6743ecdc5de2dfc7b442eeb1dcf456741'],
  ['pnpm-lock.yaml','6dddf59a57557fb66e040ae4a11099a5794f7b9b']
];
const report={
  schema:'physforge.dot-direct.b3-native-mode-switch.v1',
  scope:'Only the B3 native discrete sceneMode selector in the compact 1024×768 CSS / DPR2 browser. Web + disconnected file://: exact TIR stock setup, trusted keyboard-only select transitions through all six scene modes, matching rendered mode/parameter readback, and actual model-local scalar-group visibility follows the active mode.',
  model:MODEL,productSource:PRODUCT,requestedProduct:PRODUCT_PIN,sourceCommit:SOURCE,
  viewport:{...VIEWPORT,deviceScaleFactor:DPR},
  modeSequence:MODE_SEQUENCE.map(({mode,group,label})=>({mode,group,label})),
  reusedEvidence:[
    'R70 B3 compact material/scalar and double-slit physical/output proof; no scalar edits repeated.',
    'R95 initial-state, layer/lifecycle and reset proof; no replay.',
    'R109 all-six-stock Web presentation/file large-display proof; preset selection is not this native sceneMode selector, no display replay.',
    'R121 compact prism and double-slit local-scalar proof; no value changes repeated.',
    'R129 actual slab/prism touch and no-move cancel proof; no geometry/touch/cancel replay.',
    'B3 directScalarGroups.test.ts statically verifies all six mode→scalar-group mappings; this audit checks their actual live host transition.'
  ],
  negativeScope:[
    'No B3-specific POE control is defined by the pinned contract; R109 explicitly records POE not applicable.',
    'No direct scalar value changes, geometry drags, mouse/touch gestures, camera actions, layer toggles, animation, or display mode are replayed.',
    'No physical touchscreen, hardware DPR, projector, or browser fullscreen API claim.',
    'The exact standalone file is exported once from this same source commit before offline use; this is a scoped D-mode transition candidate, not full B3 A–G/model acceptance.'
  ],
  productBlobPins:[],build:null,fileFixture:null,browser:null,hosts:[],errors:[],completedAt:null,overall:'HOLD'
};
fs.mkdirSync(OUT,{recursive:true});
let browser=null,server=null,origin=null;

const canvasId=file=>file?'sf-canvas':'simulation-canvas';
const by=(page,id)=>page.getByTestId(id);
function clone(x){return JSON.parse(JSON.stringify(x));}
async function readFrame(page,file){
  return by(page,canvasId(file)).evaluate(el=>({
    frame:JSON.parse(el.dataset.b3Rendered||'null'),
    view:JSON.parse(el.dataset.b3View||'null'),
    rect:(()=>{const r=el.getBoundingClientRect();return{x:r.x,y:r.y,width:r.width,height:r.height};})()
  }));
}
async function sync(page){
  await page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
}
async function addModeTrace(page){
  const values=MODE_SEQUENCE.map(x=>x.mode);
  await page.evaluate(values=>{
    window.__b3NativeSceneModeTrace=[];
    const isModeSelect=el=>el instanceof HTMLSelectElement&&
      Array.from(el.options).map(o=>o.value).join('|')===values.join('|');
    const record=type=>e=>{
      if(!isModeSelect(e.target))return;
      window.__b3NativeSceneModeTrace.push({
        seq:window.__b3NativeSceneModeTrace.length,type,isTrusted:e.isTrusted,
        key:e.key||null,value:e.target.value,
        id:e.target.id||null,labels:Array.from(e.target.labels||[]).map(x=>x.textContent?.trim()||''),
        time:performance.now()
      });
    };
    for(const type of ['keydown','input','change'])document.addEventListener(type,record(type),true);
  },values);
}
async function getTrace(page){
  return page.evaluate(()=>JSON.parse(JSON.stringify(window.__b3NativeSceneModeTrace||[])));
}
function expectedMode(value){return MODE_SEQUENCE.find(x=>x.mode===value);}
async function waitMode(page,file,mode,label){
  const id=canvasId(file);
  await page.waitForFunction(({id,mode})=>{
    let f=null;try{f=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.b3Rendered||'null');}catch{}
    const select=document.querySelector('#param-sceneMode')||
      Array.from(document.querySelectorAll('select')).find(e=>Array.from(e.options||[]).map(o=>o.value).join('|')===
        ['tir-interface','parallel-slab','prism-dispersion','optical-fiber','double-slit','thin-lens-imaging'].join('|'));
    return f?.mode===mode&&f?.t===0&&select?.value===mode;
  },{id,mode},{timeout:15000}).catch(e=>{throw new Error(label+' rendered mode and native parameter readback failed: '+e.message);});
  await sync(page);
  const sample=await readFrame(page,file);
  assert.equal(sample.frame?.mode,mode,label+' exact engine/rendered scene mode');
  assert.equal(sample.frame?.t,0,label+' mode edit holds initial physical state t=0');
  return sample;
}
async function setPreset(page,file,preset){
  if(file){
    const list=by(page,'sf-preset-list');await list.waitFor({state:'visible',timeout:10000});
    const button=list.locator('button[data-preset-id="'+preset+'"]');
    assert.equal(await button.count(),1,'exact initial B3 TIR preset button exists');
    await button.click();
    assert.equal(await button.getAttribute('aria-pressed'),'true','exact initial TIR stock preset is selected');
  }else{
    const select=by(page,'preset-select');await select.selectOption(preset);
    assert.equal(await select.inputValue(),preset,'exact initial B3 TIR stock preset is selected');
  }
}
async function modeSelect(page,file){
  const locator=file
    ? page.locator('span').filter({hasText:'光学实验模式'}).locator('xpath=following-sibling::select[1]')
    : page.locator('#param-sceneMode');
  assert.equal(await locator.count(),1,file?'standalone adjacent mode selector is unique':'Web native mode selector id is unique');
  if(!file&&!await locator.isVisible()){
    const panel=by(page,'right-control-panel');
    if(!await panel.isVisible())await by(page,'btn-tools-parameter-panel').click();
    const more=locator.locator('xpath=ancestor::details[1]');
    if(await more.count()===1&&await more.getAttribute('open')===null)await more.locator('summary').first().click();
  }
  await locator.waitFor({state:'visible',timeout:12000});
  await locator.scrollIntoViewIfNeeded();
  const data=await locator.evaluate(el=>({
    tag:el.tagName,value:el.value,id:el.id||null,ariaLabel:el.getAttribute('aria-label'),
    associatedLabels:Array.from(el.labels||[]).map(x=>x.textContent?.trim()||''),
    options:Array.from(el.options||[]).map(o=>({value:o.value,label:o.textContent?.trim()||''}))
  }));
  assert.equal(data.tag,'SELECT','sceneMode is a native discrete <select>, not a continuous control');
  assert.deepEqual(data.options.map(x=>x.value),MODE_SEQUENCE.map(x=>x.mode),'exact six discrete B3 modes and order');
  return {locator,data};
}
async function assertActiveGroup(page,expected,label){
  const seen=[];
  for(const {mode,group} of MODE_SEQUENCE){
    if(!group)continue;
    const button=by(page,'direct-scalar-'+group),count=await button.count();
    const visible=count===1&&await button.isVisible().catch(()=>false);
    seen.push({mode,group,count,visible});
    assert.equal(visible,mode===expected,label+' only the actual current mode object group is visible: '+group);
    if(mode===expected){
      assert.equal(count,1,label+' current scalar group button exists');
      assert.equal((await button.innerText()).trim(),expectedMode(expected).label,label+' exact active group label');
      const box=await button.boundingBox();
      assert.ok(box&&box.width>0&&box.height>=30,label+' actual active local scalar trigger has painted area');
      const centerHit=await button.evaluate(el=>{
        const r=el.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,hit=document.elementFromPoint(x,y);
        return {x,y,exactButton:hit===el,insideButton:!!hit&&el.contains(hit),targetTag:hit?.tagName||null,
          targetTestId:hit instanceof HTMLElement?hit.dataset.testid||null:null};
      });
      assert.ok(centerHit.exactButton||centerHit.insideButton,label+' active group center resolves to its native button, unobstructed');
      seen[seen.length-1].centerHit=centerHit;
    }
  }
  return seen;
}
async function waitTrustedModeChange(page,beforeSeq,target,label){
  await page.waitForFunction(({beforeSeq,target})=>(window.__b3NativeSceneModeTrace||[]).some(
    e=>e.seq>=beforeSeq&&e.type==='change'&&e.isTrusted&&e.value===target),{beforeSeq,target},{timeout:8000})
    .catch(e=>{throw new Error(label+' did not emit an actual trusted native mode-select change: '+e.message);});
  const trace=await getTrace(page),delta=trace.filter(e=>e.seq>=beforeSeq);
  const key=delta.find(e=>e.type==='keydown'&&e.isTrusted&&e.key==='ArrowDown');
  const change=delta.find(e=>e.type==='change'&&e.isTrusted&&e.value===target);
  assert.ok(key,label+' actual trusted ArrowDown reached native sceneMode selector');
  assert.ok(change&&change.seq>key.seq,label+' actual trusted change followed keyboard navigation');
  return {events:delta,key,change};
}
async function groupSnapshot(page){
  const rows=[];
  for(const x of MODE_SEQUENCE.filter(x=>x.group)){
    const b=by(page,'direct-scalar-'+x.group),count=await b.count(),visible=count===1&&await b.isVisible().catch(()=>false);
    rows.push({mode:x.mode,group:x.group,label:x.label,count,visible});
  }
  return rows;
}
async function capture(page,file,mode,row){
  const filename=(file?'file':'web')+'-'+mode+'-native-mode.png';
  const bytes=await page.screenshot({animations:'disabled'});
  fs.writeFileSync(path.join(OUT,filename),bytes);
  const shot={file:filename,bytes:bytes.length,sha256:SHA(bytes),viewport:page.viewportSize()};
  row.screenshots.push(shot);return shot;
}
function watch(page,row,file){
  page.on('pageerror',e=>row.errors.push('pageerror: '+e.message));
  page.on('console',m=>{if(m.type()==='error')row.errors.push('console: '+m.text());});
  page.on('response',r=>{if(r.status()>=400)row.errors.push(r.status()+' '+r.url());});
  page.on('request',r=>{
    if(!/^https?:\/\//.test(r.url()))return;
    let same=false;try{same=!file&&new URL(r.url()).origin===new URL(origin).origin;}catch{}
    if(!same)row.external.push(r.url());
  });
}
async function openHost(file){
  const row={host:file?'disconnected file://':'public Web',status:'HOLD',steps:[],screenshots:[],
    errors:[],external:[],viewport:{...VIEWPORT,dpr:DPR}};
  const context=await browser.newContext({viewport:VIEWPORT,deviceScaleFactor:DPR,locale:'zh-CN',
    serviceWorkers:'block',offline:file,hasTouch:false});
  try{
    const page=await context.newPage();page.setDefaultTimeout(15000);watch(page,row,file);
    await context.route('**/*',route=>{
      let u;try{u=new URL(route.request().url());}catch{return route.continue();}
      if(u.protocol==='http:'||u.protocol==='https:'){
        const same=!file&&u.origin===new URL(origin).origin;
        if(!same){row.external.push(u.href);return route.abort();}
      }
      return route.continue();
    });
    if(file){
      assert.ok(fs.existsSync(OFFLINE_HTML),'prebuilt public standalone optics.html is required');
      await page.goto(pathToFileURL(OFFLINE_HTML).href,{waitUntil:'domcontentloaded',timeout:30000});
      await by(page,'singlefile-shell').waitFor({state:'visible',timeout:12000});
      await by(page,'sf-canvas').waitFor({state:'visible',timeout:12000});
      assert.match(page.url(),/^file:/,'actual disconnected standalone file-origin host');
      assert.equal(await by(page,'singlefile-shell').getAttribute('data-model-id'),MODEL,'exact standalone B3 model');
      assert.equal(await page.evaluate(()=>navigator.onLine),false,'standalone test is fully offline');
    }else{
      await page.goto(origin+'/PhysForge/?model='+encodeURIComponent(MODEL),{waitUntil:'domcontentloaded',timeout:30000});
      await page.waitForFunction(id=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===id,MODEL,{timeout:25000});
      await by(page,'simulation-canvas').waitFor({state:'visible',timeout:12000});
    }
    const actual=await page.evaluate(()=>({width:innerWidth,height:innerHeight,dpr:devicePixelRatio,onLine:navigator.onLine}));
    assert.equal(actual.width,VIEWPORT.width,'actual compact CSS viewport width');
    assert.equal(actual.height,VIEWPORT.height,'actual compact CSS viewport height');
    assert.equal(actual.dpr,DPR,'actual emulated DPR');
    if(file)assert.equal(actual.onLine,false,'file-origin page has no network');
    else assert.equal(actual.onLine,true,'Web page is the connected same-origin host');
    await setPreset(page,file,MODE_SEQUENCE[0].preset);
    const initial=await waitMode(page,file,'tir-interface',row.host+' initial TIR stock');
    const selector=await modeSelect(page,file);
    assert.equal(selector.data.value,'tir-interface','exact native mode-selector starting value');
    await addModeTrace(page);
    const initialGroups=await assertActiveGroup(page,'tir-interface',row.host+' initial');
    const first={mode:'tir-interface',frame:clone(initial.frame),select:selector.data,groups:initialGroups};
    row.steps.push(first);
    first.screenshot=await capture(page,file,'tir-interface',row);
    row.fixture={preset:MODE_SEQUENCE[0].preset,params:{sceneMode:initial.frame.mode,
      incidentAngleDeg:initial.frame.incidentAngleDeg,n1:initial.frame.n1,n2:initial.frame.n2},
      groups:initialGroups,initialFrame:clone(initial.frame)};
    const select=selector.locator;
    for(let i=1;i<MODE_SEQUENCE.length;i++){
      const target=MODE_SEQUENCE[i];
      const before=await getTrace(page),beforeSeq=before.length;
      await select.focus();
      assert.equal(await select.evaluate(el=>document.activeElement===el),true,row.host+' real native mode select has keyboard focus');
      await select.press('ArrowDown');
      const sample=await waitMode(page,file,target.mode,row.host+' transition to '+target.mode);
      const inputEvents=await waitTrustedModeChange(page,beforeSeq,target.mode,row.host+' transition to '+target.mode);
      const groups=await assertActiveGroup(page,target.mode,row.host+' transition to '+target.mode);
      let oracle=null;
      if(target.mode==='double-slit'){
        const keys=['wavelengthNm','slitSeparationMm','screenDistanceM'];
        const params={};
        for(const key of keys){
          const locator=by(page,(file?'sf-param-':'param-slider-')+key);
          await locator.waitFor({state:'visible',timeout:8000});
          params[key]=Number(await locator.inputValue());
          assert.ok(Number.isFinite(params[key]),row.host+' actual active double-slit input '+key);
        }
        const expected=params.screenDistanceM*params.wavelengthNm*1e-3/params.slitSeparationMm;
        closeNumber(sample.frame.fringeSpacingMm,expected,1e-6,row.host+' mode-transition double-slit formula Lλ/d');
        oracle={kind:'independent paraxial Young fringe spacing',params,expectedMm:expected,actualMm:sample.frame.fringeSpacingMm};
      }
      const step={mode:target.mode,frame:clone(sample.frame),selectValue:await select.inputValue(),
        transition:{trustedKeydown:inputEvents.key,trustedChange:inputEvents.change},
        activeGroups:groups,oracle};
      row.steps.push(step);step.screenshot=await capture(page,file,target.mode,row);
    }
    assert.equal(row.steps.length,MODE_SEQUENCE.length,row.host+' observed all six actual mode states');
    const finalTrace=await getTrace(page);
    assert.equal(finalTrace.filter(e=>e.type==='change'&&e.isTrusted).length,MODE_SEQUENCE.length-1,
      row.host+' one native mode change per ArrowDown transition');
    assert.ok(row.errors.length===0,row.host+' browser/console/HTTP errors absent');
    assert.ok(row.external.length===0,row.host+' no external network requests');
    row.trace=finalTrace;row.status='PASS_SCOPED_NATIVE_SCENE_MODE_ROLE_SWITCH';
    await context.close();return row;
  }catch(e){
    row.failure=String(e?.stack||e);row.status='HOLD';
    try{await context.close();}catch{}
    return row;
  }
}
function closeNumber(actual,expected,tolerance,label){
  assert.ok(Number.isFinite(Number(actual))&&Number.isFinite(Number(expected))&&Math.abs(Number(actual)-Number(expected))<=tolerance,
    label+': '+JSON.stringify({actual,expected,tolerance}));
}
async function verifyProductPins(){
  assert.equal(PRODUCT,PRODUCT_PIN,'Only the exact R320 product-equivalent source may be audited');
  assert.ok(/^[0-9a-f]{40}$/i.test(SOURCE),'Audit checkout must have an exact full Git SHA');
  const actualHead=execFileSync('git',['rev-parse','HEAD'],{cwd:ROOT,encoding:'utf8'}).trim();
  assert.equal(SOURCE,actualHead,'GITHUB_SHA/report source must be exactly the checked-out candidate commit');
  report.productBlobPins=PRODUCT_BLOB_PINS.map(([file,expected])=>({
    path:file,expected,actual:execFileSync('git',['rev-parse','HEAD:'+file],{cwd:ROOT,encoding:'utf8'}).trim()
  }));
  for(const p of report.productBlobPins)assert.equal(p.actual,p.expected,'Exact R320 B3 mode/UI source pin differs: '+p.path);
}
function verifyBuild(){
  const provenancePath=path.join(DIST,'t02-build-provenance.json'),indexPath=path.join(DIST,'index.html');
  if(!fs.existsSync(provenancePath)||!fs.existsSync(indexPath))return {status:'HOLD',reason:'missing exact public Web build provenance'};
  const provenance=JSON.parse(fs.readFileSync(provenancePath,'utf8')),indexSha256=SHA(fs.readFileSync(indexPath));
  const walk=dir=>fs.readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(entry=>{
    const full=path.join(dir,entry.name),rel=path.relative(DIST,full);
    return entry.isDirectory()?walk(full):rel==='t02-build-provenance.json'?[]:[[rel,SHA(fs.readFileSync(full))]];
  });
  const distSha256=SHA(Buffer.from(JSON.stringify(walk(DIST))));
  const sourceMatches=provenance.source===PRODUCT||provenance.source===SOURCE;
  return {status:sourceMatches&&provenance.indexSha256===indexSha256&&provenance.distSha256===distSha256?'VERIFIED':'MISMATCH',
    provenance,indexSha256,distSha256,acceptedSourceSHAs:[PRODUCT,SOURCE],sourceBlobPinsMatch:true};
}
async function exportStandaloneFixture(){
  const stdout=execFileSync('pnpm',['--filter','@physforge/singlefile-exporter','run','export',
    '--model='+MODEL,'--preset='+MODE_SEQUENCE[0].preset,'--out='+OFFLINE_HTML],
    {cwd:ROOT,encoding:'utf8',timeout:300000,maxBuffer:8*1024*1024});
  assert.ok(fs.existsSync(OFFLINE_HTML),'Exact-source disconnected standalone optics export was not produced');
  const bytes=fs.readFileSync(OFFLINE_HTML);
  report.fileFixture={path:path.relative(ROOT,OFFLINE_HTML),bytes:bytes.length,sha256:SHA(bytes),
    source:SOURCE,productEquivalent:PRODUCT,status:'BUILT_ONCE_FROM_EXACT_AUDIT_SOURCE',stdout:stdout.trim().slice(-1200)};
}
async function main(){
  assert.equal(PRODUCT,PRODUCT_PIN,'Exact R320 product pin required');
  await verifyProductPins();
  if(!WEB_ONLY)await exportStandaloneFixture();
  else report.fileFixture={status:'NOT_RUN_REUSED_R330',run:48133170177,artifact:16201545311};
  const plugin=fs.readFileSync(path.join(ROOT,'simulations/optics-ray-studio/plugin.ts'),'utf8');
  const contract=fs.readFileSync(path.join(ROOT,'simulations/optics-ray-studio/directScalarGroups.test.ts'),'utf8');
  assert.ok(plugin.includes("id:'slits', label:'双缝参数'")&&plugin.includes("sceneMode === 'thin-lens-imaging'")&&
    plugin.includes("sceneMode === 'tir-interface'"),'pinned source has the expected mode-dependent local groups');
  assert.ok(contract.includes("'thin-lens-imaging': []")&&contract.includes("'double-slit': ['wavelengthNm', 'slitSeparationMm', 'screenDistanceM']"),
    'pinned static contract covers scalar role topology and thin-lens exclusion');
  const stamp=verifyBuild();report.build=stamp;
  assert.equal(stamp.status,'VERIFIED','Web built from exact product or script-only candidate checkout with exact R320 product blob pins');
  const started=await startDistServer();server=started.server;origin=started.origin;
  browser=await launchBrowser();report.browser=browser.version();report.webOrigin=origin;
  report.hosts.push(await openHost(false));
  if(!WEB_ONLY)report.hosts.push(await openHost(true));
  const ok=report.hosts.length===(WEB_ONLY?1:2)&&report.hosts.every(h=>h.status==='PASS_SCOPED_NATIVE_SCENE_MODE_ROLE_SWITCH');
  report.overall=ok?PASS:'HOLD';
}
try{await main();}
catch(e){report.overall='HOLD';report.fatal=String(e?.stack||e);}
finally{
  report.completedAt=new Date().toISOString();
  const out=path.join(OUT,'report.json');fs.writeFileSync(out,JSON.stringify(report,null,2)+'\n');
  fs.writeFileSync(path.join(OUT,'report.sha256'),SHA(fs.readFileSync(out))+'  report.json\n');
  process.stdout.write(JSON.stringify({overall:report.overall,source:SOURCE,product:PRODUCT,
    build:report.build,fileFixture:report.fileFixture,
    hosts:report.hosts.map(h=>({host:h.host,status:h.status,failure:h.failure,
      modes:h.steps?.map(s=>s.mode),groups:h.steps?.map(s=>s.activeGroups?.filter(x=>x.visible).map(x=>x.group)),
      screenshots:h.screenshots})),fatal:report.fatal,report:out},null,2)+'\n');
  if(browser)await browser.close().catch(()=>{});
  if(server)await new Promise(resolve=>server.close(resolve));
  if(report.overall!==PASS)process.exitCode=1;
}
