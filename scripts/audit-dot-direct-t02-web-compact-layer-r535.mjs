import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

// T02 Web-only compact inspector/layer delta. Never edits shared UI or model data.
// One already-paired, deterministic classroom stock; no offline or immersive replay.
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = 'f544d6a2c31f44fbaba237c34b07409399d2b689'; // canonical R535
const MODEL = 'thermo-cycles-kinetic-md';
const PRESET = {
  id:'md-fast-sample',
  mode:'kinetic-md-box',
  params:{particleCountN:200,brownianPollen:false,seed:20261122,mdSpeedScale:2},
  layer:'histogramOrTrail',
  label:'统计 / 逐段热功账本'
};
const VIEW = {width:1024,height:768,dpr:2};
const OUT = path.resolve(ROOT,'artifacts/direct-t02-web-compact-layer-r535');
const PINS = [
  ['simulations/thermo-cycles-kinetic-md/plugin.ts','5764fe664dabf104a7e9e2d504113b683d4699ca'],
  ['simulations/thermo-cycles-kinetic-md/presets.ts','26f5992a91e2abe583b332399dad478ff8905d57'],
  ['simulations/thermo-cycles-kinetic-md/engine.ts','68edea7db30692a3ba3a703141043ddb2ce42839'],
  ['apps/web/src/App.tsx','474fb402dd40d8d87cb23c1f59dbfb0173e62480'],
  ['apps/web/src/components/SimulationStage.tsx','43f77395234a3bdb571c3477398b4ff2d3c4c285'],
  ['apps/web/src/components/DirectScalarControls.tsx','ecaa74fd710cc2bfd2ca9d33a8425302ed532eb8'],
  ['scripts/audit-dot-direct-t02-views.mjs','7831585c22adadf36cbbde4c201d499e22066f0f'],
  ['scripts/visual-audit.mjs','d16be8bfe52288d66dd30804c570b8ebee7d2c45']
];
const hash = b => createHash('sha256').update(b).digest('hex');
const stableJson = x => Array.isArray(x) ? '['+x.map(stableJson).join(',')+']'
  : x && typeof x==='object' ? '{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+stableJson(x[k])).join(',')+'}'
  : JSON.stringify(x);
const fingerprint = x => hash(Buffer.from(stableJson(x)));
const git = args => execFileSync('git',args,{cwd:ROOT,encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim();
const source = process.env.GITHUB_SHA || git(['rev-parse','HEAD']);
function must(ok,message,data) { if(!ok)throw new Error(message+(data===undefined?'':': '+JSON.stringify(data))); }
function rect(box) { return box?{x:box.x,y:box.y,width:box.width,height:box.height}:null; }
function intersection(a,b) {
  if(!a||!b)return {intersects:false,area:0,rect:null};
  const x=Math.max(a.x,b.x),y=Math.max(a.y,b.y),right=Math.min(a.x+a.width,b.x+b.width),bottom=Math.min(a.y+a.height,b.y+b.height);
  const width=Math.max(0,right-x),height=Math.max(0,bottom-y),area=width*height;
  return {intersects:area>0,area,rect:area?{x,y,width,height}:null};
}
async function frames(page,n=2) { await page.evaluate(async k=>{for(let i=0;i<k;i++)await new Promise(r=>requestAnimationFrame(()=>r()));},n); }
async function readState(page) {
  const raw=await page.getByTestId('simulation-canvas').getAttribute('data-thermal-rendered');
  must(Boolean(raw),'missing real Web rendered state');
  return JSON.parse(raw);
}
async function readTargets(page) {
  const raw=await page.getByTestId('simulation-canvas').getAttribute('data-thermal-direct-targets');
  must(Boolean(raw),'missing real Web direct-target state');
  return JSON.parse(raw);
}
async function rawFrame(page) {
  return page.getByTestId('simulation-canvas').evaluate(async el=>{
    if(!(el instanceof HTMLCanvasElement))throw new Error('Expected the real Web HTMLCanvasElement');
    const ctx=el.getContext('2d'); if(!ctx)throw new Error('No 2D canvas drawing buffer');
    const image=ctx.getImageData(0,0,el.width,el.height);
    const digest=await crypto.subtle.digest('SHA-256',image.data);
    const rgbaSha256=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
    const c=document.createElement('canvas');c.width=el.width;c.height=el.height;
    const c2=c.getContext('2d');if(!c2)throw new Error('Could not read exact raw canvas frame');
    c2.putImageData(image,0,0);
    return {width:el.width,height:el.height,rgbaSha256,pngDataUrl:c.toDataURL('image/png')};
  });
}
async function geometry(page) {
  return page.evaluate(()=>{
    const box=el=>{if(!el)return null;const r=el.getBoundingClientRect();return{x:r.x,y:r.y,width:r.width,height:r.height};};
    const canvas=document.querySelector('[data-testid="simulation-canvas"]');
    const panel=document.querySelector('[data-testid="right-control-panel"]');
    const readouts=document.querySelector('[data-testid="f02-readouts"]');
    const details=[...document.querySelectorAll('details')].find(e=>e.querySelector('summary')?.textContent?.includes('更多参数与图层'));
    const label=[...document.querySelectorAll('label')].find(e=>e.textContent.includes('统计 / 逐段热功账本'));
    const input=label?.querySelector('input[type="checkbox"]');
    const c=box(canvas);
    return {
      viewport:{width:innerWidth,height:innerHeight,dpr:devicePixelRatio,scrollX,scrollY},
      canvas:{rect:c,backing:canvas?{width:canvas.width,height:canvas.height,transform:getComputedStyle(canvas).transform}:null,
        thermalViewport:canvas?.getAttribute('data-thermal-direct-viewport')||null},
      panel:box(panel),readouts:box(readouts),details:{rect:box(details),open:details?.open??null},
      layerInput:box(input),layerLabel:box(label),
      pageScroll:{x:scrollX,y:scrollY}
    };
  });
}
async function pointerOwner(page,point) {
  return page.evaluate(({x,y})=>{
    const e=document.elementFromPoint(x,y),label=e?.closest('label');
    return {point:{x,y},tag:e?.tagName||null,id:e?.id||null,testId:e?.getAttribute('data-testid')||null,
      labelText:label?.textContent?.trim()||null,
      matchesExpected:Boolean(label?.textContent?.includes('统计 / 逐段热功账本')),
      insideCanvas:Boolean(e?.closest('[data-testid="simulation-canvas"]'))};
  },point);
}
async function stableSample(page,checkbox,row,label='sample') {
  const box=await checkbox.boundingBox();
  must(box&&box.width>0&&box.height>0,'layer control has no actual measured bounds',{label,box});
  const point={x:box.x+box.width/2,y:box.y+box.height/2};
  let prev=null,last=null;
  for(let attempt=1;attempt<=12;attempt++) {
    await page.mouse.move(point.x,point.y);await frames(page,2);
    const [state,targets,layout,raw,owner]=await Promise.all([readState(page),readTargets(page),geometry(page),rawFrame(page),pointerOwner(page,point)]);
    const stateHash=fingerprint(state),targetsHash=fingerprint(targets);
    const stableKey={layout,owner,stateHash,targetsHash,rawCanvasRgbaSha256:raw.rgbaSha256,rawCanvasWidth:raw.width,rawCanvasHeight:raw.height};
    const composite=await page.getByTestId('simulation-canvas').screenshot({animations:'disabled'});
    last={label,attempt,stableKey,state,targets,layout,owner,rawCanvas:raw,
      compositeCanvasScreenshotSha256:hash(composite),compositeCanvasScreenshotBytes:composite.length};
    if(prev&&stableJson(prev)===stableJson(stableKey))return {...last,stable:true,matchingFrames:2};
    prev=stableKey;
  }
  return {...last,stable:false,matchingFrames:1};
}
async function savePage(page,name,row) {
  const file=name+'.png',buffer=await page.screenshot({path:path.join(OUT,file),animations:'disabled',fullPage:false});
  row.screenshots.push({file,bytes:buffer.length,sha256:hash(buffer)});
}
async function saveRaw(raw,name,row) {
  const prefix='data:image/png;base64,';
  must(typeof raw.pngDataUrl==='string'&&raw.pngDataUrl.startsWith(prefix),'raw canvas PNG absent');
  const bytes=Buffer.from(raw.pngDataUrl.slice(prefix.length),'base64'),file=name+'.png';
  fs.writeFileSync(path.join(OUT,file),bytes);
  row.rawCanvasPngs.push({file,bytes:bytes.length,sha256:hash(bytes),rgbaSha256:raw.rgbaSha256,width:raw.width,height:raw.height});
}
async function ensurePanel(page) {
  const panel=page.getByTestId('right-control-panel');
  if(!await panel.isVisible().catch(()=>false)) {
    const rail=page.getByTestId('rail-btn-parameters');
    await rail.waitFor({state:'visible',timeout:8000});await rail.click();
  }
  await panel.waitFor({state:'visible',timeout:8000});
}
async function runAudit() {
  const report={
    schema:'physforge.dot-direct.t02.web-compact-layer.r535.v1',
    source,base:BASE,model:MODEL,preset:PRESET.id,scope:
      'Web only, 1024x768 CSS/DPR2 compact view; actual md-fast-sample stock; open parameter/readout panel; measure inspector-stage intersection; toggle only histogramOrTrail by trusted browser pointer; prove exact stable rendered state/camera and raw drawing-buffer hide/restore. No offline, immersive, other stocks, physics edits, product/UI changes, or ledger promotion.',
    reusedEvidence:[
      {run:48052641134,artifact:16164496108,scope:'R146 already measured all seven compact Web inspector overlaps; reused as prior proof, not rerun here.'},
      {run:48055791390,artifact:16165152856,scope:'R153 immersive strict equal-camera candidate; recovered exact stable protocol; its failure does not invalidate R167.'},
      {run:48058289193,artifact:16166398365,scope:'R157 immersive reached controls; selected two composites remained held.'},
      {run:48061535529,artifact:16167378545,reportSha256:'28480a09c5202b51017a0ea7e477edc2c3fe2cc49711eb47009e4fdbd6787e4b',
        scope:'R167 raw canvas layers for rect-pv-thermo-cycle and md-fast-sample; immersive Web only, exact raw restored bytes, compact overlap still explicit HOLD.'}
    ],
    pins:PINS.map(([file,expected])=>({file,expected,actual:null})),
    viewport:VIEW,rows:[],status:'HOLD',
    notRun:['public runner execution','actual Web browser interaction','screenshots/archive inspection','other six T02 stocks','offline file-origin','immersive presentation','full T02/A-G acceptance','hardware/device']
  };
  let server=null,browser=null;
  try {
    fs.mkdirSync(OUT,{recursive:true});
    report.pins=report.pins.map(p=>({...p,actual:git(['rev-parse','HEAD:'+p.file])}));
    for(const p of report.pins)must(p.actual===p.expected,'T02 audit source pin changed; review before running',p);
    server=await startDistServer();browser=await launchBrowser();
    const context=await browser.newContext({viewport:{width:VIEW.width,height:VIEW.height},deviceScaleFactor:VIEW.dpr,locale:'zh-CN',serviceWorkers:'block'});
    const page=await context.newPage();page.setDefaultTimeout(12000);
    const row={preset:PRESET.id,host:'web',viewport:VIEW,status:'HOLD',screenshots:[],rawCanvasPngs:[],errors:[],externalRequests:[]};
    report.rows.push(row);
    page.on('pageerror',e=>row.errors.push(String(e.message)));
    page.on('request',r=>{if(/^https?:/i.test(r.url())&&!r.url().startsWith(server.origin+'/'))row.externalRequests.push(r.url());});
    await page.goto(server.origin+'/PhysForge/?model='+MODEL+'&audit=direct-t02-compact-layer');
    await page.waitForFunction(id=>document.querySelector('[data-testid="app-shell"]')?.getAttribute('data-model-id')===id,MODEL,{timeout:20000});
    await ensurePanel(page);
    const select=page.getByTestId('preset-select');
    await select.waitFor({state:'visible',timeout:8000});
    await select.selectOption(PRESET.id);
    const canvas=page.getByTestId('simulation-canvas');
    await page.waitForFunction(()=>{const c=document.querySelector('[data-testid="simulation-canvas"]');try{
      const s=JSON.parse(c?.getAttribute('data-thermal-rendered')||'null');
      const t=JSON.parse(c?.getAttribute('data-thermal-direct-targets')||'null');
      return s?.mode==='kinetic-md-box'&&s?.t===0&&s?.outerTime===0&&s?.particleCountN===200&&s?.brownianPollen===false&&s?.seed===20261122&&s?.mdSpeedScale===2&&t?.playing===false&&t?.time===0;
    }catch{return false;}},{timeout:20000});
    const initial=await readState(page);
    const expected={mode:PRESET.mode,particleCountN:200,brownianPollen:false,seed:20261122,mdSpeedScale:2,t:0,outerTime:0};
    for(const [key,value] of Object.entries(expected))must(initial[key]===value,'actual selected preset differs from authored md-fast-sample',{key,actual:initial[key],expected:value});
    const readouts=page.getByTestId('f02-readouts');await readouts.waitFor({state:'visible',timeout:8000});
    await readouts.scrollIntoViewIfNeeded();await frames(page,2);
    const openMetrics=await geometry(page);
    const overlap=intersection(openMetrics.canvas.rect,openMetrics.readouts);
    const panelOverlap=intersection(openMetrics.canvas.rect,openMetrics.panel);
    row.compactInspector={
      actualViewport:openMetrics.viewport,canvas:openMetrics.canvas.rect,panel:openMetrics.panel,
      readouts:openMetrics.readouts,canvasReadoutIntersection:overlap,canvasPanelIntersection:panelOverlap,
      overlayDetected:overlap.intersects||panelOverlap.intersects,
      classification:overlap.intersects||panelOverlap.intersects?'HOLD_OPEN_INSPECTOR_OVERLAPS_STAGE':'NO_OVERLAP_OBSERVED'
    };
    await savePage(page,'web-compact-inspector-open',row);
    must(openMetrics.viewport.width===VIEW.width&&openMetrics.viewport.height===VIEW.height&&openMetrics.viewport.dpr===VIEW.dpr,
      'actual compact Web viewport/DPR not established',openMetrics.viewport);
    must(fingerprint(initial)===fingerprint(await readState(page)),'opening/scanning inspector changed model state');

    const details=page.locator('details').filter({hasText:'更多参数与图层'});
    must(await details.count()===1,'actual Web layer disclosure is missing or ambiguous');
    if(!(await details.evaluate(e=>e.open)))await details.locator('summary').click();
    const checkbox=page.locator('label').filter({hasText:PRESET.label}).locator('input[type="checkbox"]');
    must(await checkbox.count()===1&&await checkbox.isVisible(),'native authored histogram layer checkbox missing');
    must(await checkbox.isChecked(),'authored histogram layer must start visibly enabled');
    // The only scroll adjustment is before all stable samples and is recorded.
    const preScroll=await page.evaluate(()=>({x:scrollX,y:scrollY}));
    await checkbox.scrollIntoViewIfNeeded();await frames(page,2);
    const box=await checkbox.boundingBox();
    must(box&&box.width>0&&box.height>0,'actual native layer input has no measurable bounds');
    const viewport=await page.evaluate(()=>({width:innerWidth,height:innerHeight}));
    must(box.x>=0&&box.y>=0&&box.x+box.width<=viewport.width&&box.y+box.height<=viewport.height,
      'layer checkbox is not truly reachable inside compact viewport',{box,viewport});
    const center={x:box.x+box.width/2,y:box.y+box.height/2};
    const hit=await pointerOwner(page,center);
    must(hit.matchesExpected&&!hit.insideCanvas,'actual pointer path does not hit the expected non-canvas layer label',hit);
    await page.evaluate(()=>{
      window.__t02CompactLayerEvents=[];
      document.addEventListener('change',e=>{
        const label=e.target?.closest?.('label');
        if(label?.textContent?.includes('统计 / 逐段热功账本'))
          window.__t02CompactLayerEvents.push({trusted:e.isTrusted,checked:e.target.checked,label:label.textContent.trim(),type:e.type});
      },true);
    });
    const before=await stableSample(page,checkbox,row,'visible-before');
    must(before.stable,'initial compact layer/viewport/canvas did not settle to two identical samples',before);
    must(before.targets.layers.includes(PRESET.layer),'expected layer missing in actual baseline target readback');
    must(fingerprint(before.state)===fingerprint(initial),'baseline changed model readback while opening layer disclosure');
    const fullStateFingerprint=fingerprint(before.state);
    row.baseline={stateSha256:fullStateFingerprint,layout:before.layout,owner:before.owner,
      targetSha256:fingerprint(before.targets),rawCanvasRgbaSha256:before.rawCanvas.rgbaSha256,
      stableSamples:before.matchingFrames,scrollBeforeLayer:preScroll,scrollAtBaseline:before.layout.pageScroll};
    await saveRaw(before.rawCanvas,'web-compact-before-raw-canvas',row);
    await savePage(page,'web-compact-before',row);

    // Real mouse input against the native checkbox; no DOM/state injection.
    await page.mouse.click(center.x,center.y);
    await page.waitForFunction(layer=>{
      const c=document.querySelector('[data-testid="simulation-canvas"]');
      try{return !JSON.parse(c?.getAttribute('data-thermal-direct-targets')||'null')?.layers?.includes(layer);}catch{return false;}
    },PRESET.layer,{timeout:8000});
    must(!(await checkbox.isChecked()),'actual native checkbox did not turn the layer off');
    const eventLog=await page.evaluate(()=>window.__t02CompactLayerEvents||[]);
    must(eventLog.some(e=>e.trusted&&e.checked===false),'no trusted actual layer-off change event was observed',eventLog);
    const hidden=await stableSample(page,checkbox,row,'layer-off');
    must(hidden.stable,'hidden compact layer/canvas failed exact settle',hidden);
    must(fingerprint(hidden.state)===fullStateFingerprint,'layer-off changed physical/model state',hidden.state);
    must(!hidden.targets.layers.includes(PRESET.layer),'hidden target readback still contains selected layer');
    must(hidden.rawCanvas.rgbaSha256!==before.rawCanvas.rgbaSha256,'layer-off failed to change actual raw canvas pixels');
    must(stableJson(hidden.layout)===stableJson(before.layout),'layer-off altered camera, panel, scroll, or measured checkbox geometry');
    row.hidden={stateSha256:fingerprint(hidden.state),layout:hidden.layout,owner:hidden.owner,
      targetSha256:fingerprint(hidden.targets),rawCanvasRgbaSha256:hidden.rawCanvas.rgbaSha256,stableSamples:hidden.matchingFrames,
      actualTrustedChange:eventLog.find(e=>e.trusted&&e.checked===false)};
    await saveRaw(hidden.rawCanvas,'web-compact-layer-off-raw-canvas',row);
    await savePage(page,'web-compact-layer-off',row);

    await page.mouse.click(center.x,center.y);
    await page.waitForFunction(layer=>{
      const c=document.querySelector('[data-testid="simulation-canvas"]');
      try{return JSON.parse(c?.getAttribute('data-thermal-direct-targets')||'null')?.layers?.includes(layer);}catch{return false;}
    },PRESET.layer,{timeout:8000});
    must(await checkbox.isChecked(),'actual native checkbox did not restore the layer');
    const finalEvents=await page.evaluate(()=>window.__t02CompactLayerEvents||[]);
    must(finalEvents.some(e=>e.trusted&&e.checked===true),'no trusted actual layer-restore change event was observed',finalEvents);
    const restored=await stableSample(page,checkbox,row,'layer-restored');
    must(restored.stable,'restored compact layer/canvas failed exact settle',restored);
    must(fingerprint(restored.state)===fullStateFingerprint,'layer restoration changed physical/model state');
    must(restored.targets.layers.includes(PRESET.layer),'restored layer absent from actual target state');
    must(restored.rawCanvas.rgbaSha256===before.rawCanvas.rgbaSha256,'restored drawing-buffer bytes differ from stable baseline');
    must(stableJson(restored.layout)===stableJson(before.layout),'restoration altered camera, panel, scroll, or geometry');
    row.events=finalEvents;
    row.restored={stateSha256:fingerprint(restored.state),layout:restored.layout,owner:restored.owner,
      targetSha256:fingerprint(restored.targets),rawCanvasRgbaSha256:restored.rawCanvas.rgbaSha256,stableSamples:restored.matchingFrames,
      exactRawCanvasRestoration:true};
    await saveRaw(restored.rawCanvas,'web-compact-restored-raw-canvas',row);
    await savePage(page,'web-compact-layer-restored',row);
    must(row.errors.length===0,'Web page errors',row.errors);
    must(row.externalRequests.length===0,'unexpected external network requests',row.externalRequests);
    row.layerGate='PASS_SCOPED_COMPACT_WEB_RAW_CANVAS_LAYER_RESTORE';
    row.status=row.compactInspector.overlayDetected?'HOLD_COMPACT_INSPECTOR_OVERLAPS_STAGE':'PASS_SCOPED';
    report.status=row.compactInspector.overlayDetected?'HOLD_COMPACT_INSPECTOR_OVERLAPS_STAGE':'PASS_SCOPED_COMPACT_WEB_LAYER';
    await context.close();
  } catch(e) {
    report.error=String(e?.stack||e);
    if(report.rows[0]){report.rows[0].error=report.error;report.rows[0].status='HOLD';}
    report.status='HOLD';
  } finally {
    report.completedAt=new Date().toISOString();
    fs.writeFileSync(path.join(OUT,'report.json'),JSON.stringify(report,null,2)+'\n');
    fs.writeFileSync(path.join(OUT,'report.sha256'),hash(fs.readFileSync(path.join(OUT,'report.json')))+'  report.json\n');
    if(browser)await browser.close();
    if(server)await new Promise(resolve=>server.server.close(resolve));
  }
  if(report.status!=='PASS_SCOPED_COMPACT_WEB_LAYER')process.exitCode=1;
  console.log(JSON.stringify({status:report.status,preset:PRESET.id,overlap:report.rows[0]?.compactInspector||null,error:report.error||null}));
  return report;
}

await runAudit();
