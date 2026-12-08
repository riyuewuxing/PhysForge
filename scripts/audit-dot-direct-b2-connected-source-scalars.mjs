#!/usr/bin/env node
/**
 * B2-only connected-source local-scalar evidence gate.
 * It exercises only the real series-parallel connected source group (E,r)
 * on Web and an exact disconnected file export. It intentionally does not
 * select RC, toggle switchClosed, or inspect E/r in the disconnected RC state
 * (the separate R259 shared-Web-inspector issue is not replayed here).
 * No source equations, shared hosts, UI styling, ledger, or workflow changes.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync,execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const ROOT=process.cwd();
const MODEL='builder-circuit-mna';
const PRESET='series-parallel-branches';
const OUT=path.resolve(process.env.PF_B2_CONNECTED_SOURCE_OUT||'artifacts/direct-b2-connected-source-scalars');
const VIEW={width:1440,height:900};
const HTML=path.join(OUT,'b2-series-parallel.html');
const DIST=path.resolve('apps/web/dist');
const sha=b=>createHash('sha256').update(b).digest('hex');
const sourceRevision=process.env.GITHUB_SHA||(()=>{try{return execFileSync('git',['rev-parse','HEAD'],{cwd:ROOT,encoding:'utf8'}).trim();}catch{return 'UNKNOWN';}})();
const report={
  schema:'physforge.dot-direct.b2-connected-source-scalars.v1',
  task:'B2 model-local connected source E/r direct-scalar gate only',
  sourceRevision,productParent:'ef790a7e0eb483f3ad64a952f077944a62d669f4',
  model:MODEL,preset:PRESET,viewport:{...VIEW,dpr:1,hasTouch:true},
  scope:{
    hosts:['Web local dist','disconnected file:// export'],
    only:['series-parallel connected source E/r object-local group','native numeric schema/readback','independent DC KCL/power at t=0','initial-only source-group gate after actual play/pause'],
    baseline:{topology:'series-parallel-dynamic',emf:12,internalR:2,r1:4,r2:6,sliderR:3},
    edit:{emf:{from:12,to:14,min:0,max:24,step:1},internalR:{from:2,to:3,min:0,max:5,step:.1}},
    sourceGroup:{id:'circuit-source',anchorWorld:{x:-1.70,y:0},requiredLayer:'schematic'},
    explicitlyNotRun:['RC switch/disconnect transition','any E/r inspector reachability check while source is disconnected','Rp rail/camera/compact/UHD repeat','physical touch hardware','formal whole-B2 signoff','S03'],
    reusedReceipts:['R107/R110','R117/R127','R172','R155/R158','R198/R207/R213','R224/R228','R238']
  },
  fixtures:{},rows:[],errors:[],consoleErrors:[],externalRequests:[],failedResponses:[],screenshots:[],status:'HOLD'
};
const close=(actual,expected,label,tol=3e-7)=>{
  assert.ok(Number.isFinite(actual)&&Number.isFinite(expected)&&Math.abs(actual-expected)<=tol*Math.max(1,Math.abs(expected)),
    label+': '+actual+' != '+expected);
};
function oracle(E,r){
  const R1=4,R2=6,Rp=3,parallel=R2*Rp/(R2+Rp);
  const totalCurrent=E/(r+R1+parallel);
  const terminalVoltage=E-r*totalCurrent;
  const parallelVoltage=totalCurrent*parallel;
  const branchCurrent1=parallelVoltage/R2;
  const branchCurrent2=parallelVoltage/Rp;
  const resistorLoss=r*totalCurrent**2+R1*totalCurrent**2+R2*branchCurrent1**2+Rp*branchCurrent2**2;
  return {totalCurrent,terminalVoltage,parallelVoltage,branchCurrent1,branchCurrent2,
    outputPower:terminalVoltage*totalCurrent,sourcePower:E*totalCurrent,resistorLoss};
}
function actualFile(preset,destination){
  const result=spawnSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',MODEL,'--preset',preset,'--out',destination],
    {cwd:ROOT,encoding:'utf8',timeout:240000,maxBuffer:8*1024*1024});
  if(result.error||result.status!==0)throw new Error('Exact public file export failed: '+String(result.stderr||result.stdout||result.error||'unknown').slice(-2000));
  const b=fs.readFileSync(destination);
  assert.ok(b.length>100000,'Standalone export is non-empty and self-contained');
  return {path:path.relative(ROOT,destination),bytes:b.length,sha256:sha(b),protocol:'file://',model:MODEL,preset};
}
function ids(file){return {canvas:file?'sf-canvas':'simulation-canvas',panel:file?'sf-parameter-panel':'right-control-panel',
  param:key=>(file?'sf-param-':'param-slider-')+key,scalar:key=>'direct-scalar-value-'+key,group:'direct-scalar-circuit-source'};}
async function traceSetup(page){
  await page.evaluate(()=>{
    window.__b2SourceTrace=[];
    for(const type of ['pointerdown','pointerup','pointercancel','touchstart','touchend','touchcancel','click','input','change'])
      document.addEventListener(type,e=>{
        const t=e.target,el=t?.closest?.('button,input,select,[role="button"]')||t;
        window.__b2SourceTrace.push({type,trusted:Boolean(e.isTrusted),pointerType:e.pointerType||null,
          pointerId:Number.isFinite(e.pointerId)?e.pointerId:null,
          targetTestId:t?.closest?.('[data-testid]')?.getAttribute('data-testid')||t?.getAttribute?.('data-testid')||null,
          controlTestId:el?.getAttribute?.('data-testid')||null,tag:el?.tagName||null,time:Number(e.timeStamp)});
      },true);
  });
}
async function trustedTap(page,locator,expectedTestId,host,label,expectedTag){
  const box=await locator.boundingBox();
  assert.ok(box&&box.width>0&&box.height>0,label+' visible geometry');
  const point={x:box.x+box.width/2,y:box.y+box.height/2};
  assert.ok(point.x>=0&&point.y>=0&&point.x<VIEW.width&&point.y<VIEW.height,label+' is on actual viewport');
  const hit=await page.evaluate(({x,y})=>{
    const node=document.elementFromPoint(x,y),control=node?.closest?.('button,input,select,[role="button"]')||node;
    return {tag:control?.tagName||null,testId:control?.getAttribute?.('data-testid')||null,
      ancestorTestId:node?.closest?.('[data-testid]')?.getAttribute('data-testid')||null};
  },point);
  if(expectedTestId)assert.ok(hit.testId===expectedTestId||hit.ancestorTestId===expectedTestId,
    label+' exact real elementFromPoint target: '+JSON.stringify(hit));
  if(expectedTag)assert.equal(hit.tag,expectedTag,label+' real elementFromPoint native tag: '+JSON.stringify(hit));
  const before=await page.evaluate(()=>window.__b2SourceTrace.length);
  await page.touchscreen.tap(point.x,point.y);
  const events=await page.evaluate(i=>window.__b2SourceTrace.slice(i),before);
  const matches=e=>!expectedTestId||e.targetTestId===expectedTestId||e.controlTestId===expectedTestId;
  const down=events.find(e=>e.type==='pointerdown'&&e.trusted&&e.pointerType==='touch'&&matches(e));
  const up=events.find(e=>e.type==='pointerup'&&e.trusted&&e.pointerType==='touch'&&matches(e));
  const touchStart=events.find(e=>e.type==='touchstart'&&e.trusted&&matches(e));
  const touchEnd=events.find(e=>e.type==='touchend'&&e.trusted&&matches(e));
  const click=events.find(e=>e.type==='click'&&e.trusted&&matches(e));
  assert.ok(down&&up&&down.pointerId===up.pointerId&&touchStart&&touchEnd&&click,label+' uses genuine same-contact trusted touch and native click');
  return {box,point,hit,down,up,touchStart,touchEnd,click,events};
}
async function openPanel(page,file,row){
  const id=ids(file),panel=page.getByTestId(id.panel);
  if(await panel.isVisible().catch(()=>false))return {alreadyOpen:true};
  if(file){
    const toggle=page.getByTestId('sf-toggle-parameters');
    await toggle.waitFor({state:'visible'});
    const evidence=await trustedTap(page,toggle,'sf-toggle-parameters','file','open standalone inspector','BUTTON');
    await panel.waitFor({state:'visible'});
    row.uiActions.push({name:'open inspector',evidence});
  }else{
    let menu=page.getByTestId('tools-menu');
    if(!await menu.isVisible().catch(()=>false)){
      const toggle=page.getByTestId('btn-tools-menu');
      await toggle.waitFor({state:'visible'});
      const evidence=await trustedTap(page,toggle,'btn-tools-menu','web','open Web tools menu','BUTTON');
      row.uiActions.push({name:'open Web menu',evidence});
    }
    menu=page.getByTestId('tools-menu');await menu.waitFor({state:'visible'});
    const command=menu.getByTestId('btn-tools-parameter-panel');
    const evidence=await trustedTap(page,command,'btn-tools-parameter-panel','web','open Web parameter panel','BUTTON');
    await panel.waitFor({state:'visible'});
    row.uiActions.push({name:'open inspector',evidence});
  }
}
async function closePanel(page,file,row){
  const id=ids(file),panel=page.getByTestId(id.panel);
  if(!await panel.isVisible().catch(()=>false))return;
  const control=page.getByTestId(file?'sf-toggle-parameters':'btn-close-parameter-panel');
  const evidence=await trustedTap(page,control,file?'sf-toggle-parameters':'btn-close-parameter-panel',file?'file':'web','close inspector','BUTTON');
  if(file)await panel.waitFor({state:'hidden'});else await panel.waitFor({state:'detached'});
  row.uiActions.push({name:'close inspector',evidence});
}
async function revealParam(page,file,key,row){
  const id=ids(file),field=page.getByTestId(id.param(key));
  if(!await field.isVisible().catch(()=>false)&&!file){
    const panel=page.getByTestId(id.panel);
    const detail=panel.locator('details').filter({hasText:'更多参数与图层'}).first();
    if(await detail.count()===1&&!await detail.evaluate(el=>el.open)){
      await detail.locator('summary').click();
      row.disclosures.push({summary:'更多参数与图层',action:'actual visible native details disclosure'});
    }
  }
  await field.waitFor({state:'visible'});
  return field;
}
async function readFrame(page,file){
  const frame=await page.getByTestId(ids(file).canvas).evaluate(el=>{
    const raw=el.dataset.b2Rendered;
    if(!raw)throw new Error('Missing actual B2 rendered-state telemetry');
    return JSON.parse(raw);
  });
  assert.equal(frame.topology,'series-parallel-dynamic','actual selected series-parallel circuit');
  return frame;
}
function verifyPhysics(s,E,r,label){
  const x=oracle(E,r);
  close(s.t,0,label+' source edit remains reset-only');
  assert.equal(s.solutionDefined,1,label+' finite, defined solution');
  for(const k of ['totalCurrent','terminalVoltage','branchCurrent1','branchCurrent2','outputPower'])
    close(s[k],x[k],label+' independent '+k);
  close(s.branchCurrent1+s.branchCurrent2,s.totalCurrent,label+' Kirchhoff current law');
  close(x.sourcePower,x.resistorLoss,label+' independent source/load power balance');
  return {params:{emf:E,internalR:r,r1:4,r2:6,sliderR:3},actual:{t:s.t,solutionDefined:s.solutionDefined,
    totalCurrent:s.totalCurrent,terminalVoltage:s.terminalVoltage,branchCurrent1:s.branchCurrent1,
    branchCurrent2:s.branchCurrent2,outputPower:s.outputPower},independent:x};
}
async function setSourceScalar(page,file,row,key,from,to,schema,targetE,targetR){
  const id=ids(file),chip=page.getByTestId(id.group);
  await chip.waitFor({state:'visible'});
  const label=(await chip.innerText()).trim();
  assert.match(label,/电源/,'direct group label describes physical source');
  const trigger=await trustedTap(page,chip,id.group,file?'file':'web','open source input '+key,'BUTTON');
  const input=page.getByTestId(id.scalar(key));
  await input.waitFor({state:'visible'});
  const attrs=await input.evaluate(el=>{
    const rect=el.getBoundingClientRect();
    return {tag:el.tagName,type:el.type,value:el.value,valueAsNumber:el.valueAsNumber,min:el.min,max:el.max,step:el.step,
      valid:el.checkValidity(),stepMismatch:el.validity.stepMismatch,label:Array.from(el.labels||[]).map(x=>x.innerText.trim()),
      rect:{x:rect.x,y:rect.y,width:rect.width,height:rect.height}};
  });
  assert.equal(attrs.tag,'INPUT',key+' is a real native input');
  assert.equal(attrs.type,'number',key+' uses numeric unit-preserving input');
  close(Number(attrs.value),from,key+' source initial value');
  close(Number(attrs.min),schema.min,key+' exact schema min');close(Number(attrs.max),schema.max,key+' exact active schema max');
  close(Number(attrs.step),schema.step,key+' exact schema grid');
  assert.equal(attrs.valid,true,key+' initial value is native-valid');
  assert.ok(attrs.label.some(x=>x.length>0),key+' editor has an actual associated readable label');
  const focus=await trustedTap(page,input,id.scalar(key),file?'file':'web','focus native '+key,'INPUT');
  await page.keyboard.press('Control+A');await page.keyboard.type(String(to));
  const typed=await input.evaluate(el=>({value:el.value,valueAsNumber:el.valueAsNumber,valid:el.checkValidity(),
    stepMismatch:el.validity.stepMismatch,underflow:el.validity.rangeUnderflow,overflow:el.validity.rangeOverflow}));
  assert.equal(typed.valid,true,key+' edit is valid under native constraints');
  assert.equal(typed.stepMismatch,false,key+' edit is exactly on native step');
  close(typed.valueAsNumber,to,key+' actual keyboard-entered value');
  const apply=input.locator('xpath=..').getByRole('button',{name:'应用',exact:true});
  await apply.waitFor({state:'visible'});
  const applied=await trustedTap(page,apply,null,file?'file':'web','apply native '+key,'BUTTON');
  const expected=oracle(targetE,targetR);
  await page.waitForFunction(({canvasId,expected})=>{
    const el=document.querySelector('[data-testid="'+canvasId+'"]');
    let d;try{d=JSON.parse(el?.dataset.b2Rendered||'null')}catch{return false}
    return d&&d.topology==='series-parallel-dynamic'&&Number(d.t)===0&&
      ['totalCurrent','terminalVoltage','branchCurrent1','branchCurrent2','outputPower'].every(k=>
        Number.isFinite(Number(d[k]))&&Math.abs(Number(d[k])-expected[k])<1e-6);
  },{canvasId:id.canvas,expected},{timeout:10000});
  row.edits.push({key,from,to,schema,groupLabel:label,trigger,attrs,typed,focus,apply:applied});
  return await readFrame(page,file);
}
async function runHost(host,browser,site,fixture){
  const file=host==='offline',id=ids(file);
  const context=await browser.newContext({offline:file,viewport:VIEW,deviceScaleFactor:1,hasTouch:true,isMobile:false,
    locale:'zh-CN',serviceWorkers:'block'});
  const page=await context.newPage();page.setDefaultTimeout(15000);
  const row={host,preset:PRESET,status:'HOLD',uiActions:[],disclosures:[],edits:[],screenshots:[],errors:[],externalRequests:[]};
  page.on('pageerror',e=>row.errors.push({type:'page',message:e.message}));
  page.on('console',m=>{if(m.type()==='error')row.errors.push({type:'console',message:m.text()});});
  page.on('request',r=>{if(/^https?:/.test(r.url())&&(!site||!r.url().startsWith(site.origin+'/')))row.externalRequests.push(r.url());});
  page.on('response',r=>{if(r.status()>=400)row.errors.push({type:'http',status:r.status(),url:r.url()});});
  await context.route('**/*',async route=>{
    let u;try{u=new URL(route.request().url())}catch{return route.continue();}
    if(/^https?:$/.test(u.protocol)&&(!site||u.origin!==new URL(site.origin).origin)){
      row.externalRequests.push(u.href);return route.abort();
    }
    return route.continue();
  });
  try{
    if(file){
      assert.ok(fs.existsSync(fixture.path),'Exact disconnected B2 fixture exists');
      await page.goto(pathToFileURL(fixture.path).href,{waitUntil:'domcontentloaded',timeout:30000});
      assert.equal(new URL(page.url()).protocol,'file:','actual file-origin host');
    }else{
      await page.goto(site.origin+'/PhysForge/?model='+MODEL,{waitUntil:'domcontentloaded',timeout:30000});
      await page.waitForFunction(model=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===model,MODEL,{timeout:30000});
      const selector=page.getByTestId('preset-select');
      await selector.waitFor({state:'visible'});
      await selector.selectOption(PRESET);
      assert.equal(await selector.inputValue(),PRESET,'visible native Web preset selector set exact stock');
      row.presetSelection={control:'actual preset-select',value:await selector.inputValue()};
    }
    await page.getByTestId(id.canvas).waitFor({state:'visible'});
    await traceSetup(page);
    const initial=await readFrame(page,file);
    close(initial.t,0,host+' stock is at reset epoch');
    await openPanel(page,file,row);
    const e=await revealParam(page,file,'emf',row),r=await revealParam(page,file,'internalR',row);
    const stockE=Number(await e.inputValue()),stockR=Number(await r.inputValue());
    close(stockE,12,host+' actual stock E');close(stockR,2,host+' actual stock r');
    row.stockInspector={emf:stockE,internalR:stockR,source:'actual native inspector'};
    await closePanel(page,file,row);
    let frame=initial;
    frame=await setSourceScalar(page,file,row,'emf',12,14,{min:0,max:24,step:1},14,2);
    const afterE=verifyPhysics(frame,14,2,host+' after local E=14 V');
    row.afterE=afterE;
    frame=await setSourceScalar(page,file,row,'internalR',2,3,{min:0,max:5,step:.1},14,3);
    row.afterR=verifyPhysics(frame,14,3,host+' after local r=3 Ω');
    const shotPath=path.join(OUT,host+'-source-edit.png');
    const bytes=await page.screenshot({path:shotPath,animations:'disabled'});
    row.screenshots.push({path:path.relative(ROOT,shotPath),bytes:bytes.length,sha256:sha(bytes),
      width:bytes.readUInt32BE(16),height:bytes.readUInt32BE(20)});
    assert.equal(bytes.readUInt32BE(16),VIEW.width,'actual screenshot width');
    assert.equal(bytes.readUInt32BE(20),VIEW.height,'actual screenshot height');
    await openPanel(page,file,row);
    const eAfter=await revealParam(page,file,'emf',row),rAfter=await revealParam(page,file,'internalR',row);
    close(Number(await eAfter.inputValue()),14,host+' inspector confirms E direct-edit readback');
    close(Number(await rAfter.inputValue()),3,host+' inspector confirms r direct-edit readback');
    row.inspectorReadback={emf:Number(await eAfter.inputValue()),internalR:Number(await rAfter.inputValue())};
    await closePanel(page,file,row);
    const runButton=page.getByRole('button',{name:'运行',exact:true});
    await runButton.waitFor({state:'visible'});
    const runAction=await trustedTap(page,runButton,null,host,'start genuine circuit simulation');
    await page.waitForFunction(canvasId=>{
      let d;try{d=JSON.parse(document.querySelector('[data-testid="'+canvasId+'"]')?.dataset.b2Rendered||'null')}catch{return false}
      return d&&Number(d.t)>0;
    },id.canvas,{timeout:10000});
    const playing=await readFrame(page,file);
    assert.ok(playing.t>0,'actual simulation advances past reset epoch');
    const sourceGroup=page.getByTestId(id.group);
    const visibleDuring=await sourceGroup.isVisible().catch(()=>false);
    assert.equal(visibleDuring,false,'initial-only source scalar group is hidden during active playback');
    const pauseButton=page.getByRole('button',{name:'暂停',exact:true});
    await pauseButton.waitFor({state:'visible'});
    const pauseAction=await trustedTap(page,pauseButton,null,host,'pause actual circuit simulation');
    await page.waitForTimeout(200);
    const paused=await readFrame(page,file);
    assert.ok(paused.t>0,'pause retains nonzero simulation time');
    const visiblePaused=await sourceGroup.isVisible().catch(()=>false);
    assert.equal(visiblePaused,false,'initial-only source scalar group stays hidden after pause at t>0');
    row.playGuard={runAction,pauseAction,playingTime:playing.t,pausedTime:paused.t,chipVisibleDuring:visibleDuring,chipVisiblePaused:visiblePaused};
    assert.equal(row.errors.length,0,'no page/console/http errors: '+JSON.stringify(row.errors));
    assert.equal(row.externalRequests.length,0,'no off-origin requests: '+JSON.stringify(row.externalRequests));
    row.status='PASS_SCOPED_B2_CONNECTED_SOURCE_E_R';
  }catch(error){
    row.status='HOLD';row.error=String(error?.stack||error);
    try{
      const filePath=path.join(OUT,host+'-HOLD.png');
      const b=await page.screenshot({path:filePath,animations:'disabled'});
      row.screenshots.push({path:path.relative(ROOT,filePath),bytes:b.length,sha256:sha(b)});
    }catch{}
  }finally{await context.close().catch(()=>{});}
  return row;
}
async function main(){
  fs.mkdirSync(OUT,{recursive:true});
  const html=actualFile(PRESET,HTML);
  report.fixtures.file=html;
  const distIndex=path.join(DIST,'index.html');
  assert.ok(fs.existsSync(distIndex),'Use existing exact public Web dist; this audit does not build');
  report.fixtures.web={distIndex:path.relative(ROOT,distIndex),bytes:fs.statSync(distIndex).size,sha256:sha(fs.readFileSync(distIndex))};
  let site=null,browser=null;
  try{
    site=await startDistServer();report.webOrigin=site.origin;
    browser=await launchBrowser();
    for(const host of ['web','offline'])report.rows.push(await runHost(host,browser,site,html));
    const ok=report.rows.length===2&&report.rows.every(r=>r.status==='PASS_SCOPED_B2_CONNECTED_SOURCE_E_R');
    report.status=ok?'PASS_SCOPED_B2_CONNECTED_SOURCE_E_R':'HOLD';
    if(report.status!=='PASS_SCOPED_B2_CONNECTED_SOURCE_E_R')process.exitCode=1;
  }catch(error){report.status='HOLD';report.fatal=String(error?.stack||error);}
  finally{
    if(browser)await browser.close().catch(()=>{});
    if(site)await new Promise(resolve=>site.server.close(resolve));
    report.completedAt=new Date().toISOString();
    fs.writeFileSync(path.join(OUT,'report.json'),JSON.stringify(report,null,2)+'\n');
    process.stdout.write(JSON.stringify({status:report.status,sourceRevision:report.sourceRevision,
      rows:report.rows.map(r=>({host:r.host,status:r.status,error:r.error})),fixtures:report.fixtures,
      report:path.relative(ROOT,path.join(OUT,'report.json'))},null,2)+'\n');
  }
}
await main();
