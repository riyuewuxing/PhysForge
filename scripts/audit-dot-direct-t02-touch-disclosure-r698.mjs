#!/usr/bin/env node
/**
 * T02 one-row Web touch-disclosure witness.
 * Run only against the exact pinned Web build, with the public runner. This
 * checks one trusted touch opening the already-proven static MD owner while
 * the right inspector stays open. It does not redo raw-canvas pixels, editor
 * field grids, physics or camera tests.
 *
 * node scripts/audit-dot-direct-t02-touch-disclosure-r698.mjs \
 *   [--web-origin=http://127.0.0.1:4173] \
 *   [--out=artifacts/dot-direct-t02-touch-disclosure-r698]
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { launchBrowser, startDistServer, selectPreset } from './visual-audit.mjs';

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const BASE_SHA='e21c275cb25ecd826623ee29061ef1609def37aa';
const MODEL='thermo-cycles-kinetic-md';
const PRESET='md-400-pollen';
const OWNER_ID='direct-scalar-md-ensemble-inputs';
const FIRST_FIELD_ID='direct-scalar-value-brownianPollen';
const WIDTH=1024, HEIGHT=768, DPR=2;
const PINS={
  'simulations/thermo-cycles-kinetic-md/plugin.ts':'45b7e7f18fde4bdc03a0ad2ee06eaa6369791d4f',
  'simulations/thermo-cycles-kinetic-md/presets.ts':'26f5992a91e2abe583b332399dad478ff8905d57',
  'apps/web/src/components/SimulationStage.tsx':'93f8643189ac67289b023a465b6768d25eb6dd9b',
  'apps/web/src/components/DirectScalarControls.tsx':'d945bda06657007561fe8df7c890d5403dbf86a3'
};
const args=Object.fromEntries(process.argv.slice(2).filter(x=>x.startsWith('--')).map(x=>{
  const key=x.slice(2).split('=',1)[0];
  return [key,x.includes('=')?x.slice(x.indexOf('=')+1):'true'];
}));
const OUT=path.resolve(args.out||'artifacts/dot-direct-t02-touch-disclosure-r698');
if(args.help==='true'){
  console.log('One Web-only T02 touch disclosure witness. Requires pinned apps/web/dist; optional --web-origin=... --out=...');
  process.exit(0);
}
fs.mkdirSync(OUT,{recursive:true});
const sha=value=>createHash('sha256').update(value).digest('hex');
const report={
  schema:'physforge.dot-direct.t02-touch-disclosure.v1',
  status:'HOLD',
  scope:'One approved static md-400-pollen Web row at 1024x768 CSS / DPR2; trusted single-touch disclosure and native first-field reachability only.',
  sourceBase:BASE_SHA,
  sourceHead:null,
  pins:[],
  buildDist:null,
  viewport:{width:WIDTH,height:HEIGHT,dpr:DPR},
  model:MODEL,
  preset:PRESET,
  ownerId:OWNER_ID,
  browserVersion:null,
  eventTrace:[],
  inspectorOpenBefore:false,
  inspectorOpenAfterOpen:false,
  inspectorOpenAfterClose:false,
  inspectorBoundsBefore:null,
  inspectorBoundsAfterOpen:null,
  inspectorBoundsAfterClose:null,
  ownerHit:null,
  disclosure:null,
  firstField:null,
  opaqueState:{beforeSha256:null,afterOpenSha256:null,afterCloseSha256:null,unchanged:false},
  screenshot:null,
  errors:[],
  externalRequests:[],
  limitations:[
    'Web browser touch emulation only; not a physical iPad/device claim.',
    'No input value, Apply, geometry drag, camera gesture, playback, single-step, time advancement, raw-canvas pixel audit or physics oracle is repeated.',
    'R681/R690 graphic, field, state and physics evidence is reused; this witness adds only touch disclosure.'
  ],
  completedAt:null
};
function verifySource(){
  const head=execFileSync('git',['rev-parse','HEAD'],{cwd:ROOT,encoding:'utf8'}).trim();
  execFileSync('git',['merge-base','--is-ancestor',BASE_SHA,'HEAD'],{cwd:ROOT,stdio:'ignore'});
  report.sourceHead=head;
  report.pins=Object.entries(PINS).map(([file,expected])=>{
    const actual=execFileSync('git',['rev-parse','HEAD:'+file],{cwd:ROOT,encoding:'utf8'}).trim();
    return {file,expected,actual,status:actual===expected?'PIN_MATCH':'MISMATCH'};
  });
  assert.ok(report.pins.every(p=>p.status==='PIN_MATCH'),'T02 touch candidate source differs from the exact R698 product pins');
}
async function opaqueCanvasSnapshot(canvas){
  return canvas.evaluate(el=>({
    rendered:el.getAttribute('data-thermal-rendered'),
    directTargets:el.getAttribute('data-thermal-direct-targets'),
    directViewport:el.getAttribute('data-thermal-direct-viewport')
  }));
}
async function main(){
  let browser=null,serverInfo=null,context=null;
  try{
    verifySource();
    if(!args['web-origin'])serverInfo=await startDistServer();
    const origin=args['web-origin']||serverInfo.origin;
    const url=new URL(origin);
    assert.ok(url.protocol==='http:'||url.protocol==='https:','Web origin must be HTTP(S)');
    if(!url.pathname.endsWith('/PhysForge/'))url.pathname=url.pathname.replace(/\/+$/,'')+'/PhysForge/';
    url.searchParams.set('model',MODEL);
    url.searchParams.set('preset',PRESET);
    url.searchParams.set('audit','direct-t02-touch-disclosure-r698');
    report.webOrigin=origin;
    const distIndex=path.join(ROOT,'apps/web/dist/index.html');
    report.buildDist=fs.existsSync(distIndex)?{status:'PRESENT_NOT_REBUILT',indexSha256:sha(fs.readFileSync(distIndex))}:{status:'NOT_PRESENT'};
    browser=await launchBrowser();
    report.browserVersion=browser.version();
    context=await browser.newContext({viewport:{width:WIDTH,height:HEIGHT},deviceScaleFactor:DPR,hasTouch:true,locale:'zh-CN',serviceWorkers:'block'});
    const realPage=await context.newPage();
    const touchCdp=await context.newCDPSession(realPage);
    await touchCdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});
    realPage.setDefaultTimeout(12000);
    realPage.on('pageerror',e=>report.errors.push('pageerror: '+e.message));
    realPage.on('console',m=>{if(m.type()==='error')report.errors.push('console: '+m.text());});
    realPage.on('request',req=>{
      if(!/^https?:\/\//.test(req.url()))return;
      try{if(new URL(req.url()).origin!==new URL(origin).origin)report.externalRequests.push(req.url());}catch{}
    });
    await realPage.goto(url.href,{waitUntil:'domcontentloaded',timeout:30000});
    const shell=realPage.getByTestId('app-shell');
    await shell.waitFor({state:'visible'});
    assert.equal(await shell.getAttribute('data-model-id'),MODEL,'exact T02 Web shell');
    const canvas=realPage.getByTestId('simulation-canvas');
    await canvas.waitFor({state:'visible'});
    const actualViewport=await realPage.evaluate(()=>({width:innerWidth,height:innerHeight,dpr:devicePixelRatio}));
    assert.deepEqual(actualViewport,{width:WIDTH,height:HEIGHT,dpr:DPR},'exact R690 compact Web viewport');
    const presetSelect=realPage.getByTestId('preset-select');
    await presetSelect.waitFor({state:'visible'});
    if(await presetSelect.inputValue()!==PRESET)await selectPreset(realPage,PRESET,true);
    assert.equal(await presetSelect.inputValue(),PRESET,'only the exact already-approved static stock is loaded');
    await realPage.waitForFunction(()=>!!document.querySelector('[data-testid="simulation-canvas"]')?.getAttribute('data-thermal-rendered'));
    const before=await opaqueCanvasSnapshot(canvas);
    assert.ok(before.rendered&&before.directTargets&&before.directViewport,'pinned T02 host witnesses are present');
    report.opaqueState.beforeSha256=sha(JSON.stringify(before));

    const inspector=realPage.getByTestId('right-control-panel');
    await inspector.waitFor({state:'visible'});
    assert.ok(await inspector.isVisible(),'right inspector must be open before the touch');
    report.inspectorBoundsBefore=await inspector.boundingBox();
    assert.ok(report.inspectorBoundsBefore&&report.inspectorBoundsBefore.width>0&&report.inspectorBoundsBefore.height>0,'right inspector has a real open viewport box');
    report.inspectorOpenBefore=true;
    const owner=realPage.getByTestId(OWNER_ID);
    await owner.waitFor({state:'visible'});
    assert.equal(await owner.getAttribute('aria-expanded'),'false','owner starts closed');
    const box=await owner.boundingBox();
    assert.ok(box&&box.width>0&&box.height>0,'native owner has a visible hit box');
    const point={x:Math.round(box.x+box.width/2),y:Math.round(box.y+box.height/2)};
    report.ownerHit=await realPage.evaluate(({x,y,id})=>{
      const hit=document.elementFromPoint(x,y);
      const button=hit?.closest('button');
      return {x,y,topTag:hit?.tagName??null,topTestId:hit?.closest('[data-testid]')?.getAttribute('data-testid')??null,
        buttonTag:button?.tagName??null,buttonTestId:button?.getAttribute('data-testid')??null,
        ownerRect:(()=>{const r=document.querySelector('[data-testid="'+id+'"]')?.getBoundingClientRect();return r?{x:r.x,y:r.y,width:r.width,height:r.height}:null;})()};
    },{...point,id:OWNER_ID});
    assert.equal(report.ownerHit.buttonTag,'BUTTON','target is a native button');
    assert.equal(report.ownerHit.buttonTestId,OWNER_ID,'exact topmost native owner button receives the touch');
    await realPage.evaluate(id=>{
      window.__pfT02TouchDisclosure=[];
      for(const type of ['pointerdown','pointerup','click','touchstart','touchend'])
        document.addEventListener(type,e=>{
          const target=e.target instanceof Element?e.target:null;
          const button=target?.closest('button');
          window.__pfT02TouchDisclosure.push({type,trusted:e.isTrusted,pointerType:e.pointerType||null,
            pointerId:Number.isFinite(e.pointerId)?e.pointerId:null,
            clientX:Number.isFinite(e.clientX)?e.clientX:null,clientY:Number.isFinite(e.clientY)?e.clientY:null,
            targetTag:e.target?.tagName??null,ownerTestId:target?.closest('[data-testid]')?.getAttribute('data-testid')??null,
            buttonTestId:button?.getAttribute('data-testid')??null});
        },true);
    },OWNER_ID);
    await touchCdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:71,x:point.x,y:point.y,radiusX:3,radiusY:3,force:0.72,rotationAngle:0}]});
    await touchCdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await realPage.waitForFunction(id=>document.querySelector('[data-testid="'+id+'"]')?.getAttribute('aria-expanded')==='true',OWNER_ID);
    report.eventTrace=await realPage.evaluate(()=>JSON.parse(JSON.stringify(window.__pfT02TouchDisclosure||[])));
    const ownerPointer=report.eventTrace.filter(e=>['pointerdown','pointerup'].includes(e.type)&&e.trusted&&e.pointerType==='touch'&&e.buttonTestId===OWNER_ID);
    assert.ok(ownerPointer.some(e=>e.type==='pointerdown')&&ownerPointer.some(e=>e.type==='pointerup'),
      'actual trusted touch pointerdown and pointerup must target the exact native owner');
    assert.ok(ownerPointer.every(e=>Math.abs(e.clientX-point.x)<=1&&Math.abs(e.clientY-point.y)<=1),
      'trusted touch event coordinates must match the measured native owner center');
    const touchClick=report.eventTrace.find(e=>e.type==='click'&&e.trusted&&e.buttonTestId===OWNER_ID);
    assert.ok(touchClick,'trusted touch-generated click must disclose the local editor');
    report.inspectorOpenAfterOpen=await inspector.isVisible();
    report.inspectorBoundsAfterOpen=await inspector.boundingBox();
    assert.ok(report.inspectorOpenAfterOpen&&report.inspectorBoundsAfterOpen?.width>0&&report.inspectorBoundsAfterOpen?.height>0,'right inspector remains open after touch disclosure');
    report.disclosure={ariaExpanded:await owner.getAttribute('aria-expanded'),editorId:await owner.getAttribute('aria-controls')};
    assert.equal(report.disclosure.ariaExpanded,'true');
    assert.ok(report.disclosure.editorId,'the owner points to a native editor');
    const editor=realPage.locator('[id='+JSON.stringify(report.disclosure.editorId)+']');
    await editor.waitFor({state:'visible'});
    const first=editor.locator('input,select').first();
    await first.waitFor({state:'visible'});
    const firstFieldId=await first.getAttribute('data-testid');
    assert.equal(firstFieldId,FIRST_FIELD_ID,'the first real native field in this authored MD owner is the pollen checkbox');
    const firstBox=await first.boundingBox();
    assert.ok(firstBox&&firstBox.width>0&&firstBox.height>0,'native first field is visible');
    const firstPoint={x:firstBox.x+firstBox.width/2,y:firstBox.y+firstBox.height/2};
    report.firstField=await realPage.evaluate(({x,y,id})=>{
      const hit=document.elementFromPoint(x,y);
      return {id,visible:true,box:{x,y},topTag:hit?.tagName??null,topTestId:hit?.getAttribute('data-testid')??null};
    },{...firstPoint,id:firstFieldId});
    assert.equal(report.firstField.topTag,'INPUT','first native field is hit-testable');
    assert.equal(report.firstField.topTestId,FIRST_FIELD_ID,'exact first native field is the topmost hit');
    const openShot=await realPage.screenshot({animations:'disabled'});
    fs.writeFileSync(path.join(OUT,'md-400-pollen-touch-open.png'),openShot);
    report.screenshot={file:'md-400-pollen-touch-open.png',bytes:openShot.length,sha256:sha(openShot)};

    const afterOpen=await opaqueCanvasSnapshot(canvas);
    report.opaqueState.afterOpenSha256=sha(JSON.stringify(afterOpen));
    assert.deepEqual(afterOpen,before,'touch disclosure leaves the exact existing rendered/direct-target snapshot unchanged');
    await first.press('Escape');
    await realPage.waitForFunction(id=>document.querySelector('[data-testid="'+id+'"]')?.getAttribute('aria-expanded')==='false',OWNER_ID);
    report.inspectorOpenAfterClose=await inspector.isVisible();
    report.inspectorBoundsAfterClose=await inspector.boundingBox();
    assert.ok(report.inspectorOpenAfterClose&&report.inspectorBoundsAfterClose?.width>0&&report.inspectorBoundsAfterClose?.height>0,'right inspector remains open after Escape close');
    report.opaqueState.afterCloseSha256=sha(JSON.stringify(await opaqueCanvasSnapshot(canvas)));
    assert.equal(report.opaqueState.afterCloseSha256,report.opaqueState.beforeSha256,'disclosure and Escape do not alter opaque T02 host state');
    assert.equal(await owner.getAttribute('aria-expanded'),'false','Escape closes the local editor without Apply');
    report.opaqueState.unchanged=true;
    assert.deepEqual(report.errors,[],'no browser errors');
    assert.deepEqual(report.externalRequests,[],'no external network requests');
    report.status='PASS_SCOPED_T02_WEB_TOUCH_DISCLOSURE';
  }catch(error){
    report.status='HOLD';
    report.failure=error instanceof Error?error.stack||error.message:String(error);
  }finally{
    report.completedAt=new Date().toISOString();
    if(context)await context.close().catch(()=>{});
    if(browser)await browser.close().catch(()=>{});
    if(serverInfo?.server)await new Promise(resolve=>serverInfo.server.close(resolve));
    const reportPath=path.join(OUT,'report.json');
    fs.writeFileSync(reportPath,JSON.stringify(report,null,2)+'\n');
    fs.writeFileSync(path.join(OUT,'report.sha256'),sha(fs.readFileSync(reportPath))+'  report.json\n');
    process.stdout.write(JSON.stringify({status:report.status,sourceBase:report.sourceBase,sourceHead:report.sourceHead,
      viewport:report.viewport,model:report.model,preset:report.preset,ownerHit:report.ownerHit,eventTrace:report.eventTrace,
      disclosure:report.disclosure,firstField:report.firstField,opaqueState:report.opaqueState,screenshot:report.screenshot,
      errors:report.errors,externalRequests:report.externalRequests,failure:report.failure},null,2)+'\n');
  }
}
await main();
if(report.status!=='PASS_SCOPED_T02_WEB_TOUCH_DISCLOSURE')process.exitCode=1;
