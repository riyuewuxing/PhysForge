import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { startDistServer } from './visual-audit.mjs';

const BASE='8c03ea28e06c7c7ffe8b2b18bacac72ef8be0c6a';
const BRANCH='cloud/v4-c010-t05-x02-integration';
const ROOT=path.resolve('artifacts/fixed-luna-20261206/P04-X02');
const MODEL='exp-electrical-error-lab';
const PRESETS=['emf-voltmeter-across-source','half-bias-rg-bias','bulb-divider-vs-limit','caliper-micrometer-drill'];
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
const sha256=(value)=>createHash('sha256').update(value).digest('hex');
const report={schemaVersion:1,taskId:'PF-V4-LUNA-P04-X02',base:BASE,branch:BRANCH,sourceSha:git('rev-parse','HEAD'),
  runId:process.env.GITHUB_RUN_ID??null,runner:process.env.ImageOS??null,publicRunner:'ubuntu-latest',model:MODEL,
  rows:[],checks:{},issues:[]};
fs.mkdirSync(ROOT,{recursive:true});
const save=()=>fs.writeFileSync(path.join(ROOT,'report.json'),JSON.stringify(report,null,2)+'\n');
function near(a,b,t=1e-8){assert.ok(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=t*Math.max(1,Math.abs(b)),`expected ${b}, got ${a}`);}
function track(page,row,origin){
  page.on('pageerror',e=>row.issues.push('pageerror:'+e.message));
  page.on('console',m=>{if(m.type()==='error')row.issues.push('console:'+m.text());});
  page.on('request',r=>{if(/^https?:/.test(r.url())&&(!origin||!r.url().startsWith(origin+'/')))row.issues.push('external-request:'+r.url());});
  page.on('response',r=>{if(r.status()>=400&&origin&&r.url().startsWith(origin+'/'))row.issues.push('http:'+r.status()+':'+r.url());});
}
function canvasProbe(){
  const proto=CanvasRenderingContext2D.prototype,frames=new WeakMap(),fill=proto.fillRect,write=proto.fillText;
  const target=c=>['simulation-canvas','sf-canvas'].includes(c.canvas.dataset.testid);
  proto.fillRect=function(...args){
    if(target(this)&&args[0]===0&&args[1]===0){
      const t=this.getTransform();
      if(t.b===0&&t.c===0&&Math.abs(t.e)<1&&Math.abs(t.f)<1&&args[2]*t.a>=this.canvas.width-1&&args[3]*t.d>=this.canvas.height-1)frames.set(this,[]);
    }
    return Reflect.apply(fill,this,args);
  };
  proto.fillText=function(...args){
    if(target(this)){
      const m=this.getTransform(),metrics=this.measureText(String(args[0])),list=frames.get(this)??[];
      frames.set(this,list);
      if(list.length<600&&metrics.width>0){
        const scale=Math.min(1,Number.isFinite(args[3])?args[3]/Math.max(1,metrics.width):1);
        list.push({text:String(args[0]),font:this.font,color:this.fillStyle,
          left:(args[1]-metrics.actualBoundingBoxLeft*scale)*m.a+m.e,
          right:(args[1]+metrics.actualBoundingBoxRight*scale)*m.a+m.e,
          top:(args[2]-metrics.actualBoundingBoxAscent)*m.d+m.f,
          bottom:(args[2]+metrics.actualBoundingBoxDescent)*m.d+m.f});
      }
    }
    return Reflect.apply(write,this,args);
  };
  window.p04CanvasInk=(el)=>{
    const r=el.getBoundingClientRect(),sx=r.width/el.width,sy=r.height/el.height;
    return (frames.get(el.getContext('2d'))??[]).map(x=>({...x,left:r.left+x.left*sx,right:r.left+x.right*sx,
      top:r.top+x.top*sy,bottom:r.top+x.bottom*sy,fontPx:Number(x.font.match(/([0-9.]+)px/)?.[1]??0)}));
  };
}
const testId=(page,id)=>page.getByTestId(id);
const marker=(page,id='simulation-canvas')=>testId(page,id).evaluate((el,key)=>JSON.parse(el.dataset[key]??'null'), 'electricalErrorRendered');
const settle=page=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
async function choose(page,id){
  const select=testId(page,'preset-select');
  if(!await select.isVisible()){
    await testId(page,'btn-tools-menu').click();
    await testId(page,'btn-tools-parameter-panel').click();
  }
  await select.selectOption(id);
  const expectedMode={'emf-voltmeter-across-source':'emf-inner-outer','half-bias-rg-bias':'half-bias-rg','bulb-divider-vs-limit':'bulb-iv-curve','caliper-micrometer-drill':'caliper-micrometer'}[id];
  await page.waitForFunction((mode)=>JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.electricalErrorRendered??'null')?.mode===mode,expectedMode);
  await settle(page);
  assert.equal(await select.inputValue(),id);
}
async function setControl(page,key,value,offline=false){
  if(!offline&&!await testId(page,'preset-select').isVisible()){
    await testId(page,'btn-tools-menu').click();
    await testId(page,'btn-tools-parameter-panel').click();
  }
  const control=offline?testId(page,'sf-param-'+key):page.locator('#param-'+key);
  if(!offline){
    const details=control.locator('xpath=ancestor::details[1]');
    if(await details.count()&&!await details.evaluate(el=>el.open))await details.locator('summary').click();
    await control.waitFor({state:'visible'});
  }
  if(typeof value==='number'){
    await control.fill(String(value));
    near(Number(await control.inputValue()),value);
  }else{
    await control.selectOption(value);
    assert.equal(await control.inputValue(),value);
  }
  await settle(page);
}
async function capture(page,row,name,id='simulation-canvas'){
  await settle(page);
  const file=name+'.png',dest=path.join(ROOT,file),bytes=await page.screenshot({path:dest});
  const data=await testId(page,id).evaluate((el)=>{
    const b=el.getBoundingClientRect();
    return {canvas:{left:b.left,right:b.right,top:b.top,bottom:b.bottom,width:b.width,height:b.height,dpr:devicePixelRatio},
      ink:window.p04CanvasInk?.(el)??[]};
  });
  row.images??=[];
  row.images.push({file,sha256:sha256(bytes),dimensions:[bytes.readUInt32BE(16),bytes.readUInt32BE(20)],...data});
  return data;
}
function noTextOverlap(ink){
  const labels=ink.filter(x=>x.fontPx>=9&&x.right>x.left&&x.bottom>x.top);
  const overlaps=[];
  for(let i=0;i<labels.length;i++)for(let j=i+1;j<labels.length;j++){
    const a=labels[i],b=labels[j],w=Math.min(a.right,b.right)-Math.max(a.left,b.left),h=Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top);
    if(w>1&&h>1)overlaps.push({a:a.text,b:b.text,overlap:[Number(w.toFixed(2)),Number(h.toFixed(2))],fonts:[a.fontPx,b.fontPx]});
  }
  return overlaps;
}
function instrumentReadout(s){
  const v=Math.round(s.targetV*s.N)/s.N,m=Math.round(s.targetM*100)/100;
  near(s.instrument.vernierReadoutMm,v);
  near(s.instrument.microReadoutMm,m);
  assert.equal(s.instrument.vernierMainMm,Math.floor(v));
  assert.equal(s.instrument.microFixedHalfMmCount,Math.floor(m*2));
  return {targetMm:[s.targetV,s.targetM],displayMm:[v,m],vernierDivisions:s.N};
}
function checkEmf(s){
  assert.ok(s.emf.uiCurve.length>1);
  const outer=s.emfWiring==='voltmeter-across-source';
  near(s.emf.eFittedV,outer?s.E*s.rV/(s.rV+s.r):s.E);
  near(s.emf.rFittedOhm,outer?s.r*s.rV/(s.r+s.rV):s.r+s.rA);
  for(const {voltageV:U,currentA:I} of s.emf.uiCurve)near(U,outer?s.E-s.r*(I+U/s.rV):s.E-(s.r+s.rA)*I);
  return {wiring:s.emfWiring,true:[s.E,s.r],measured:[s.emf.eFittedV,s.emf.rFittedOhm],curvePoints:s.emf.uiCurve.length};
}
function checkHalf(s){
  const {rgMeasuredOhm:rg,rSeriesR1Ohm:r1,rgTrueOhm:r0}=s.half;
  near(rg,r0*r1/(r0+r1));
  assert.ok(rg<r0);
  return {r1Ohm:r1,rgTrueOhm:r0,rgMeasuredOhm:rg,biasRelativeError:s.half.biasRelativeErr};
}
function checkBulb(s){
  const {voltageV:U,currentA:I,tap}=s.bulb;
  near(I,.14*U*(U+1e-6)**(-.38),1e-7);
  if(s.bulbWiring==='voltage-divider')near((s.E-U)/((1-tap)*s.R)-U/(tap*s.R),I,1e-6);
  else near(s.E-U,I*(1-tap)*s.R,1e-6);
  return {wiring:s.bulbWiring,voltageV:U,currentA:I,powerW:U*I,curveSamples:s.bulbCurve.length};
}
async function openProduct(browser,origin,width,height,dpr){
  const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:dpr,acceptDownloads:true,serviceWorkers:'block',locale:'zh-CN'});
  const page=await context.newPage();page.setDefaultTimeout(12000);await page.addInitScript(canvasProbe);
  await page.goto(origin+'/PhysForge/?model='+encodeURIComponent(MODEL),{waitUntil:'domcontentloaded',timeout:25000});
  await page.waitForFunction(()=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId==='exp-electrical-error-lab');
  return {context,page};
}
async function captureFourStock(browser,origin){
  const row={key:'stock-four-presets-1280',viewport:{width:1280,height:720,dpr:1},presets:[],images:[],issues:[]};
  const {context,page}=await openProduct(browser,origin,1280,720,1);track(page,row,origin);
  for(const id of PRESETS){
    await choose(page,id);
    const s=await marker(page);
    assert.ok(s,'missing electricalErrorRendered state');
    assert.equal(s.t,0);
    const index=PRESETS.indexOf(id);
    const checkResult=index===0?checkEmf(s):index===1?checkHalf(s):index===2?checkBulb(s):instrumentReadout(s);
    const image=await capture(page,row,'stock-'+id);
    const rowEntry={preset:id,mode:s.mode,time:s.t,wiring:s.emfWiring??s.bulbWiring??null,
      truth:checkResult,canvas:image.canvas,inkCount:image.ink.length,overlaps:noTextOverlap(image.ink)};
    if(id==='emf-voltmeter-across-source'){
      await setControl(page,'emfWiring','ammeter-in-series');
      const series=await marker(page);rowEntry.alternateWiring=checkEmf(series);
      assert.equal(series.emfWiring,'ammeter-in-series');
      await capture(page,row,'stock-emf-ammeter-series');
    }
    if(id==='bulb-divider-vs-limit'){
      await setControl(page,'bulbWiring','current-limit');
      const limiter=await marker(page);rowEntry.alternateWiring=checkBulb(limiter);
      assert.equal(limiter.bulbWiring,'current-limit');
      await capture(page,row,'stock-bulb-current-limit');
    }
    row.presets.push(rowEntry);
  }
  assert.equal(row.presets.length,4);
  assert.ok(row.presets.every(x=>x.truth));
  row.status='PASS';
  await context.close();
  report.rows.push(row);save();
  return row;
}
async function instrumentPhone(browser,origin){
  const row={key:'caliper-micrometer-390x844-dpr2',viewport:{width:390,height:844,dpr:2},checks:{},images:[],issues:[]};
  const {context,page}=await openProduct(browser,origin,390,844,2);track(page,row,origin);
  await choose(page,'caliper-micrometer-drill');
  const panel=testId(page,'btn-close-parameter-panel');
  if(await panel.count()&&await panel.isVisible())await panel.click();
  const canvas=testId(page,'simulation-canvas');
  await page.waitForFunction(()=>Boolean(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.electricalErrorRendered));
  const s=await marker(page);assert.equal(s.mode,'caliper-micrometer');assert.equal(s.t,0);
  const photo=await capture(page,row,'phone-instrument-before');
  const expected=.034*Math.min(photo.canvas.width,photo.canvas.height)*.24;
  near(s.pxPerCaliperMm,expected,1e-6);
  assert.ok(s.pxPerCaliperMm>expected*.83*1.15,'phone camera should enlarge the instrument span relative to the previous scale');
  assert.ok(s.pxPerMicroMm>.082*Math.min(photo.canvas.width,photo.canvas.height)*.24*.99);
  const fontSizes=photo.ink.filter(x=>x.text.includes('游标')||x.text.startsWith('主尺 ')||x.text.startsWith('待测 ')||x.text.startsWith('螺旋测微器')||x.text.startsWith('示数按'));
  assert.ok(fontSizes.length>=5,'expected actual instrument heading, ruler and readout ink');
  row.checks.actualCssTextSizes=fontSizes.map(x=>({text:x.text,fontPx:x.fontPx,bounds:[x.left,x.top,x.right,x.bottom]}));
  assert.ok(fontSizes.some(x=>x.text.startsWith('游标')&&x.fontPx>=11.5));
  assert.ok(fontSizes.some(x=>x.text.startsWith('主尺 ')&&x.fontPx>=11.5));
  const outside=photo.ink.filter(x=>x.left<photo.canvas.left-1||x.right>photo.canvas.right+1||x.top<photo.canvas.top-1||x.bottom>photo.canvas.bottom+1);
  row.checks.outsideText=outside.map(x=>({text:x.text,bounds:[x.left,x.top,x.right,x.bottom]}));
  assert.equal(outside.length,0,'instrument text is clipped by the canvas');
  const overlaps=noTextOverlap(photo.ink);
  row.checks.textOverlaps=overlaps;
  if(overlaps.length){
    row.status='FAIL';report.rows.push(row);save();
    console.log('P04_X02_PHONE_TEXT_OVERLAPS '+JSON.stringify(overlaps.slice(0,80)));
  }
  assert.equal(overlaps.length,0,'instrument canvas text bounds overlap: '+JSON.stringify(overlaps.slice(0,40)));
  const first=await marker(page);
  for(const [handle,key,scaleKey,other] of [['caliperHandle','targetV','pxPerCaliperMm','targetM'],['microHandle','targetM','pxPerMicroMm','targetV']]){
    const before=await marker(page),rect=await canvas.boundingBox();assert.ok(rect);
    const point=[rect.x+before[handle].x,rect.y+before[handle].y];
    assert.ok(await page.evaluate(([x,y])=>document.elementFromPoint(x,y)?.dataset.testid==='simulation-canvas',point),'pointer does not hit active model canvas');
    await page.mouse.move(point[0],point[1]);await page.mouse.down();
    await page.mouse.move(point[0]+before[scaleKey]*2.4,point[1],{steps:8});await page.mouse.up();await settle(page);
    const after=await marker(page);
    assert.ok(after[key]>before[key]+2&&after[key]<before[key]+3,'actual measured-instrument pointer drag did not move 2.4mm');
    near(after[other],before[other]);
    instrumentReadout(after);
    row.checks[handle]={pointer:point,fromMm:before[key],toMm:after[key],displayMm:[after.instrument.vernierReadoutMm,after.instrument.microReadoutMm]};
  }
  await capture(page,row,'phone-instrument-dragged');
  await setControl(page,'targetVernierMm',12.991);await setControl(page,'targetMicrometerMm',5.996);
  const restored=await marker(page);
  near(restored.targetV,12.991);near(restored.targetM,5.996);
  const calibrated=instrumentReadout(restored);
  row.checks.calibratedRestore=calibrated;
  await choose(page,'caliper-micrometer-drill');
  const stock=await marker(page),stockRead=instrumentReadout(stock);
  near(stock.targetV,23.46);near(stock.targetM,5.73);
  row.checks.stockRestore=stockRead;
  assert.notDeepEqual(calibrated.displayMm,stockRead.displayMm,'stock restore must remain distinct from non-stock calibration');
  await testId(page,'btn-fullscreen-speech').click();
  await testId(page,'btn-exit-fullscreen-speech').waitFor({state:'visible'});
  await capture(page,row,'phone-instrument-fullscreen');
  await testId(page,'btn-exit-fullscreen-speech').click();
  assert.deepEqual(await marker(page),stock);
  row.status='PASS';await context.close();report.rows.push(row);save();return row;
}
async function layerAndCamera(browser,origin){
  const row={key:'layer-camera-svg-print-1280',viewport:{width:1280,height:720,dpr:1},checks:{},images:[],issues:[]};
  const {context,page}=await openProduct(browser,origin,1280,720,1);track(page,row,origin);
  await choose(page,'caliper-micrometer-drill');
  const main=testId(page,'simulation-canvas'),initial=await marker(page);
  const group=testId(page,'right-control-panel').getByText(/更多参数与图层/).locator('xpath=ancestor::details[1]');
  if(!await group.evaluate(el=>el.open))await group.locator('summary').click();
  const checkbox=group.getByRole('checkbox',{name:'MNA 误差曲线 / 刻度尺视图',exact:true});
  await checkbox.scrollIntoViewIfNeeded();await page.mouse.move(1,1);await settle(page);
  const pixelHash=()=>main.evaluate(async el=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',el.getContext('2d').getImageData(0,0,el.width,el.height).data))].map(n=>n.toString(16).padStart(2,'0')).join(''));
  const before=await pixelHash();await checkbox.uncheck();await page.mouse.move(1,1);await settle(page);const off=await pixelHash();
  await checkbox.check();await page.mouse.move(1,1);await settle(page);const on=await pixelHash();
  assert.notEqual(off,before);assert.equal(on,before);assert.deepEqual(await marker(page),initial);
  row.checks.layer={before,off,restored:on};
  const rect=await main.boundingBox();assert.ok(rect);
  const point=[rect.x+rect.width*.37,rect.y+rect.height*.43];
  assert.ok(await page.evaluate(([x,y])=>document.elementFromPoint(x,y)?.dataset.testid==='simulation-canvas',point));
  await page.mouse.move(point[0],point[1]);await page.mouse.down({button:'middle'});await page.mouse.move(point[0]+47,point[1]-31,{steps:5});await page.mouse.up({button:'middle'});
  await page.mouse.wheel(0,-170);await settle(page);
  const manual=await testId(page,'viewport-zoom-badge').textContent();assert.ok(manual&&manual!=='100%');
  assert.equal((await marker(page)).t,initial.t);await testId(page,'btn-reset-view').click();await settle(page);
  assert.equal(await testId(page,'viewport-zoom-badge').textContent(),'100%');assert.deepEqual(await marker(page),initial);
  row.checks.camera={zoomBadge:manual,reset:'100%',statePreserved:true};
  await capture(page,row,'instrument-workbench');
  await testId(page,'btn-export-studio').click();await testId(page,'svg-preview-box').waitFor({state:'visible'});
  const download=page.waitForEvent('download');await testId(page,'btn-download-svg').click();
  const svgPath=path.join(ROOT,'instrument-native.svg');await (await download).saveAs(svgPath);
  const svg=fs.readFileSync(svgPath,'utf8');assert.match(svg,/<svg(?:\s|>)/);assert.ok(!/(?:NaN|Infinity)|<script\b/.test(svg));
  row.checks.svg={file:'instrument-native.svg',sha256:sha256(svg),bytes:Buffer.byteLength(svg)};
  await testId(page,'btn-close-export-studio').click();await settle(page);
  await page.emulateMedia({media:'print'});
  const pdfPath=path.join(ROOT,'instrument-print.pdf'),pdf=await page.pdf({path:pdfPath,printBackground:true});
  assert.ok(pdf.length>1500&&pdf.toString('utf8',0,5)==='%PDF-');
  row.checks.print={file:'instrument-print.pdf',sha256:sha256(pdf),bytes:pdf.length,media:'print'};
  row.status='PASS';await context.close();report.rows.push(row);save();return row;
}
async function offlineFile(browser,htmlPath){
  const htmlBytes=fs.readFileSync(htmlPath);
  const row={key:'standalone-file-url-offline',viewport:{width:1024,height:571,dpr:1},checks:{},images:[],issues:[]};
  row.html={file:path.basename(htmlPath),bytes:htmlBytes.length,sha256:sha256(htmlBytes)};
  const context=await browser.newContext({viewport:{width:1024,height:571},deviceScaleFactor:1,offline:true,serviceWorkers:'block',acceptDownloads:true,locale:'zh-CN'});
  const page=await context.newPage();page.setDefaultTimeout(12000);await page.addInitScript(canvasProbe);track(page,row,null);
  await page.goto(pathToFileURL(htmlPath).href,{waitUntil:'load'});
  assert.ok(page.url().startsWith('file:'));
  const shell=testId(page,'singlefile-shell');assert.equal(await shell.getAttribute('data-model-id'),MODEL);
  const canvas=testId(page,'sf-canvas');await canvas.waitFor({state:'visible'});
  const state=await marker(page,'sf-canvas');assert.equal(state.mode,'caliper-micrometer');
  if(await testId(page,'sf-toggle-parameters').getAttribute('aria-expanded')!=='true')await testId(page,'sf-toggle-parameters').click();
  const initial=instrumentReadout(state);
  await capture(page,row,'standalone-file-open','sf-canvas');
  await setControl(page,'targetVernierMm',12.991,true);await setControl(page,'targetMicrometerMm',5.996,true);
  const changed=instrumentReadout(await marker(page,'sf-canvas'));assert.deepEqual(changed.displayMm,[13,6]);
  row.checks={actualFileUrl:page.url(),offline:true,noExternalRequests:row.issues.length===0,initial,changed};
  assert.equal(row.checks.noExternalRequests,true);
  row.status='PASS';await context.close();report.rows.push(row);save();return row;
}
function evidenceFiles(directory){
  return fs.readdirSync(directory,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name)).flatMap(entry=>{
    const full=path.join(directory,entry.name);
    return entry.isDirectory()?evidenceFiles(full):[{path:path.relative(path.resolve('artifacts/fixed-luna-20261206'),full).replaceAll('\\\\','/'),
      bytes:fs.readFileSync(full).length,sha256:sha256(fs.readFileSync(full))}];
  });
}
function sealEvidence(){
  const parent=path.resolve('artifacts/fixed-luna-20261206');
  const archive=path.join(parent,'P04-X02-evidence.zip');
  if(fs.existsSync(archive))fs.rmSync(archive);
  execFileSync('zip',['-X','-r',archive,'.'],{cwd:ROOT,stdio:'inherit'});
  const bytes=fs.readFileSync(archive),members=evidenceFiles(ROOT);
  fs.writeFileSync(path.join(parent,'P04-X02-bundle-receipt.json'),JSON.stringify({
    taskId:'PF-V4-LUNA-P04-X02',sourceSha:report.sourceSha,runId:report.runId,archive:{file:'P04-X02-evidence.zip',bytes:bytes.length,sha256:sha256(bytes)},
    members,memberCount:members.length
  },null,2)+'\n');
}
async function main(){
  assert.equal(report.sourceSha,process.env.GITHUB_SHA);
  assert.equal(process.env.GITHUB_REF,'refs/heads/'+BRANCH);
  assert.equal(git('merge-base',BASE,'HEAD'),BASE);
  const allowed=[
    '.github/workflows/v4-c010-t05-x02-integration.yml',
    'scripts/requalification-c010-t05-x02.mjs',
    'simulations/exp-electrical-error-lab/geometry.ts',
    'simulations/exp-electrical-error-lab/plugin.ts',
    'simulations/exp-electrical-error-lab/instrument-presentation.test.ts',
    'docs/ui-reference-replica/fixed-luna-20261206/P04-X02-state.json',
    'docs/ui-reference-replica/fixed-luna-20261206/P04-X02-handoff.md'
  ];
  const changed=git('diff','--name-only',BASE,'HEAD').split('\n').filter(Boolean);
  assert.ok(changed.length>0&&changed.every(f=>allowed.includes(f)),'source whitelist differs: '+JSON.stringify(changed));
  const result=await startDistServer();const origin=result.origin;report.origin=origin;
  const browser=await chromium.launch({headless:true});
  try{
    await captureFourStock(browser,origin);
    await instrumentPhone(browser,origin);
    await layerAndCamera(browser,origin);
    const html=path.join(ROOT,MODEL+'.html');assert.ok(fs.existsSync(html),'single-file export missing');
    await offlineFile(browser,html);
  }finally{await browser.close();result.server.close();}
  assert.equal(report.rows.length,4);
  assert.ok(report.rows.every(r=>r.status==='PASS'));
  assert.ok(report.rows.every(r=>r.issues.length===0),'browser console/page/network issue');
  report.checks={workflowBranch:BRANCH,sourceWhitelist:changed,stockPresets:4,phoneDpr2:true,
    pointerDrags:2,calibratedVsStockRestore:true,layerAndCamera:true,svg:true,printPdf:true,fileUrlOffline:true};
  report.status='PASS';
  save();
  sealEvidence();
  console.log('P04_X02_BROWSER_REPORT '+JSON.stringify({status:report.status,sourceSha:report.sourceSha,rows:report.rows.length,checks:report.checks}));
}
main().catch(error=>{
  report.status='FAIL';report.issues.push(String(error?.stack??error));save();
  console.error(error);process.exitCode=1;
});
