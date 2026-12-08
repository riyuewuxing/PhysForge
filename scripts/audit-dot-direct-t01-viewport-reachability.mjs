#!/usr/bin/env node
/**
 * T01 only: responsive reachability of the safe classroom cylinder's real
 * model-local temperature group versus its native pin-volume hit segment.
 *
 * Reuses (does not repeat) R379's desktop physics/edit/lock/reset proof, the
 * R439 Web and R442/R446 file pin-camera ownership proofs, and prior layer
 * no-op/camera evidence. This candidate covers only a distinct CSS viewport
 * gap: 430x932 compact portrait and 1920x1080 wide landscape, on Web and a
 * disconnected single-file export. It does not change pin geometry, advance
 * time, toggle layers, or select any mercury-tube/real-apparatus scenario.
 *
 * Prerequisites: exact Web dist for the source under PF_T01_SOURCE_SHA and a
 * standalone export generated from that same source and cylinder-pin-detach.
 * Run:
 *   PF_T01_SOURCE_SHA=<40hex> node scripts/audit-dot-direct-t01-viewport-reachability.mjs --offline-html=/abs/T01.html
 *   [--web-origin=http://127.0.0.1:<port>] [--out=artifacts/dot-direct-t01-viewport]
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MODEL = 'thermo-piston-gas-laws';
const PRESET = 'cylinder-pin-detach';
const R453 = 'cbed786750a1d657bfea07aa6fdcf01071cb7374';
const SOURCE = (process.env.PF_T01_SOURCE_SHA || process.env.GITHUB_SHA || gitHead()).trim();
const R = 8.31446261815324;
const P_ATM = 101325;
const G = 9.8;
const INPUT_KEYS = ['mode','molesN','initialTempK','targetTempK','heatingRateKPerS','pistonAreaCm2','pistonMassKg','pinVolumeL'];
const VIEWPORTS = [
  { id: 'compact-portrait', width: 430, height: 932, editK: 270 },
  { id: 'wide-landscape', width: 1920, height: 1080, editK: 280 }
];
const PINS = [
  ['simulations/thermo-piston-gas-laws/plugin.ts', '8b75a31dd24879522246d2e242daeac6f31da7f5'],
  ['simulations/thermo-piston-gas-laws/presets.ts', '5ddd84c456f80da4a90e70c70d600f4d4a813756'],
  ['apps/web/src/App.tsx', '474fb402dd40d8d87cb23c1f59dbfb0173e62480'],
  ['apps/web/src/components/DirectScalarControls.tsx', 'ecaa74fd710cc2bfd2ca9d33a8425302ed532eb8'],
  ['apps/web/src/components/SimulationStage.tsx', '8f6f0c4ab4693862befe564236cf733295c02d83'],
  ['apps/web/src/components/RightControlPanel.tsx', '6a77cc6b45bfec5e07f01f0f8d90fcad9baa3730'],
  ['apps/singlefile-exporter/src/SingleFileApp.tsx', '61c3b962cc10f0b5bacf73eb25a4c34b05448349']
];
const args = Object.fromEntries(process.argv.slice(2).filter(v => v.startsWith('--')).map(v => {
  const k = v.slice(2).split('=',1)[0];
  return [k, v.includes('=') ? v.slice(v.indexOf('=')+1) : 'true'];
}));
const HTML = path.resolve(args['offline-html'] || '');
assert.ok(args['offline-html'], 'required: --offline-html=/absolute/path/to/exact cylinder-pin-detach export');
assert.ok(fs.existsSync(HTML) && fs.statSync(HTML).isFile(), 'standalone HTML not found: '+HTML);
assert.match(SOURCE, /^[0-9a-f]{40}$/i, 'set PF_T01_SOURCE_SHA/GITHUB_SHA to exact source commit');
const OUT = path.resolve(args.out || 'artifacts/dot-direct-t01-viewport-reachability');
fs.mkdirSync(OUT, {recursive:true});
const report = {
  schema: 'physforge.dot-direct.t01.viewport-local-scalar.v1',
  expectedProductBase: R453,
  sourceCommit: SOURCE,
  model: MODEL,
  preset: PRESET,
  purpose: 'Only compact/wide reachability and non-interference of the real labelled local initialTempK control with the pin-volume handle; no whole-model acceptance claim.',
  reusedEvidence: {
    r379: { run:48145632592, artifact:16205849630, scope:'1440x900 Web/file initialTempK physics, running-time lock, reset and re-edit; reused, not rerun' },
    r439: { scope:'Web pin-camera ownership, supplied by parent; reused, not rerun' },
    r442r446: { run:48178594304, artifact:16225117389, scope:'file pin-camera ownership; supplied by parent; reused, not rerun' },
    priorLayerAndCamera: { scope:'existing T01 apparatus hidden no-op and camera gestures; reused, not rerun' }
  },
  newScope: '430x932 compact portrait and 1920x1080 wide landscape CSS viewport only; each on the actual Web host and a disconnected file:// host. No physical touch-screen/hardware claim.',
  offlineHtml: { path:HTML, bytes:fs.statSync(HTML).size, sha256:hashFile(HTML) },
  pins: [],
  rows: [],
  pageErrors: [],
  consoleErrors: [],
  externalRequests: [],
  requestFailures: [],
  completedAt: null,
  status: 'NOT_RUN'
};

function gitHead() {
  try { return execFileSync('git',['rev-parse','HEAD'],{cwd:ROOT,encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim(); }
  catch { return ''; }
}
function blobSha(file) {
  return execFileSync('git',['rev-parse','HEAD:'+file],{cwd:ROOT,encoding:'utf8'}).trim();
}
function readSource(file) {
  return execFileSync('git',['show','HEAD:'+file],{cwd:ROOT,encoding:'utf8',maxBuffer:8*1024*1024});
}
function hash(bytes) { return createHash('sha256').update(bytes).digest('hex'); }
function hashFile(file) { return hash(fs.readFileSync(file)); }
function near(a,b,tol=1e-8) { return Number.isFinite(Number(a)) && Number.isFinite(Number(b)) && Math.abs(Number(a)-Number(b))<=tol*Math.max(1,Math.abs(Number(b))); }
function must(ok,label,actual) { assert.ok(ok,label+(actual===undefined?'':': '+JSON.stringify(actual))); }
function canvasId(offline) { return offline?'sf-canvas':'simulation-canvas'; }
function canvas(page,offline) { return page.getByTestId(canvasId(offline)); }
async function readState(page,offline) {
  const raw=await canvas(page,offline).getAttribute('data-thermo-rendered');
  must(raw,'actual model-owned thermoRendered dataset missing',{offline});
  return JSON.parse(raw);
}
async function readTargets(page,offline) {
  const c=canvas(page,offline);
  const t=await c.getAttribute('data-thermo-direct-targets');
  const v=await c.getAttribute('data-thermo-direct-viewport');
  must(t&&v,'actual host lacks model direct-target/viewport telemetry',{offline,targets:!!t,viewport:!!v});
  return {targets:JSON.parse(t),viewport:JSON.parse(v)};
}
function presetMatches(s) {
  const p={mode:'stop-pin-cylinder',molesN:.25,initialTempK:260,targetTempK:420,heatingRateKPerS:60,
    pistonAreaCm2:50,pistonMassKg:10,pinVolumeL:5};
  return Object.entries(p).every(([k,v])=>s?.[k]===v);
}
async function waitForReady(page,offline) {
  await canvas(page,offline).waitFor({state:'visible',timeout:15000});
  await page.waitForFunction(id=>{
    const el=document.querySelector('[data-testid="'+id+'"]');
    try {
      const s=JSON.parse(el?.getAttribute('data-thermo-rendered')||'null');
      const d=JSON.parse(el?.getAttribute('data-thermo-direct-targets')||'null');
      const v=JSON.parse(el?.getAttribute('data-thermo-direct-viewport')||'null');
      return !!s&&Number.isFinite(s.outerTime)&&!!d&&Array.isArray(d.handles)&&!!v;
    } catch { return false; }
  },canvasId(offline),{timeout:15000});
}
async function ensureWebPanel(page,open) {
  const menu=page.getByTestId('btn-tools-menu');
  const menuPanel=page.getByTestId('tools-menu');
  if(!(await menuPanel.isVisible().catch(()=>false))) await menu.click();
  const toggle=page.getByTestId('btn-tools-parameter-panel');
  await toggle.waitFor({state:'visible'});
  const currently=(await toggle.getAttribute('aria-expanded'))==='true';
  if(currently!==open) await toggle.click();
  else await menu.click(); // close tools popover without changing the panel state
  await page.waitForTimeout(40);
}
async function ensurePreset(page,offline,row) {
  if(presetMatches(await readState(page,offline))) {
    row.presetSelection={alreadyAtExactAuthoredStock:true,method:'initial rendered params verified; no setup interaction'};
    return;
  }
  if(offline) {
    const toggle=page.getByTestId('sf-toggle-parameters');
    await toggle.waitFor({state:'visible'});
    const originallyOpen=(await toggle.getAttribute('aria-expanded'))==='true';
    if(!originallyOpen) await toggle.click();
    const select=page.getByTestId('sf-f01-presets');
    if(await select.isVisible().catch(()=>false)) {
      await select.selectOption(PRESET);
      row.presetSelection={alreadyAtExactAuthoredStock:false,method:'actual visible standalone preset select',originallyOpen};
    } else {
      const card=page.locator('[data-testid="sf-preset-list"] [data-preset-id="'+PRESET+'"]');
      must(await card.isVisible().catch(()=>false),'offline preset not in a visible native selector/list');
      await card.click();
      row.presetSelection={alreadyAtExactAuthoredStock:false,method:'actual visible standalone preset card',originallyOpen};
    }
    if(!originallyOpen) await toggle.click();
  } else {
    const select=page.getByTestId('preset-select');
    const visible=await select.isVisible().catch(()=>false);
    const panelWasOpen=visible?true:false;
    if(!visible) await ensureWebPanel(page,true);
    const visibleSelect=page.getByTestId('preset-select');
    await visibleSelect.waitFor({state:'visible',timeout:8000});
    await visibleSelect.selectOption(PRESET);
    row.presetSelection={alreadyAtExactAuthoredStock:false,method:'actual visible Web preset select',originalPanelWasOpen:panelWasOpen};
    if(!panelWasOpen) await ensureWebPanel(page,false);
  }
  await page.waitForFunction(({id})=>{
    try {
      const s=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.getAttribute('data-thermo-rendered')||'null');
      return s?.mode==='stop-pin-cylinder'&&s.initialTempK===260&&s.pinVolumeL===5&&s.molesN===.25&&s.targetTempK===420;
    } catch { return false; }
  },{id:canvasId(offline)},{timeout:12000});
  must(presetMatches(await readState(page,offline)),'selected stock params do not match the authored cylinder-pin-detach preset');
}
function physicsSummary(s,label) {
  must(s.mode==='stop-pin-cylinder',label+' entered the wrong model mode',s.mode);
  must(s.t===0&&s.outerTime===0,label+' must remain at initial time',{t:s.t,outerTime:s.outerTime});
  must(Number.isFinite(s.initialTempK)&&near(s.temperatureK,s.initialTempK),label+' rendered initial temperature mismatch',{initialTempK:s.initialTempK,temperatureK:s.temperatureK});
  must(Number.isFinite(s.molesN)&&Number.isFinite(s.volumeL)&&s.volumeL>0,label+' ideal-gas inputs/readback missing');
  const pPa=s.molesN*R*s.temperatureK/(s.volumeL*1e-3);
  must(near(s.pressureKPa*1000,pPa,2e-9),label+' independent pV=nRT pressure readback',{actualPa:s.pressureKPa*1000,expectedPa:pPa});
  must(near(s.volumeL,s.pinVolumeL,2e-9),label+' safe initial cylinder is not held at the authored lower pin',{volumeL:s.volumeL,pinVolumeL:s.pinVolumeL});
  const area=s.pistonAreaCm2*1e-4;
  const pEq=P_ATM+s.pistonMassKg*G/area;
  const reaction=Math.max(0,(pEq-pPa)*area);
  must(s.floating===0,label+' authored stock unexpectedly left the pin',{floating:s.floating});
  must(near(s.pinReactionN,reaction,2e-8),label+' independent unilateral-stop force balance mismatch',{reaction:s.pinReactionN,expected:reaction});
  return {time:s.outerTime,temperatureK:s.temperatureK,pressureKPa:s.pressureKPa,volumeL:s.volumeL,pinVolumeL:s.pinVolumeL,
    pinReactionN:s.pinReactionN,pvOverNrt:s.pvOverNrt,independentPressurePa:pPa,forceBalancePressurePa:pEq};
}
function screenFromWorld(vp,p) {
  const ppm=Math.min(vp.width,vp.height)*.24*vp.scale;
  return {x:vp.width*.45+vp.offsetX+p.x*ppm,y:vp.height*.5+vp.offsetY-p.y*ppm};
}
async function testPinCorridor(page,offline,row,phase) {
  const c=canvas(page,offline), box=await c.boundingBox();
  must(box&&box.width>0&&box.height>0,phase+' actual canvas CSS rectangle missing',box);
  const {targets,viewport:vp}=await readTargets(page,offline);
  const s=await readState(page,offline);
  const h=targets.handles?.find(item=>item.id==='pin-volume');
  must(h&&targets.time===0&&!targets.playing&&!targets.scrub&&!targets.masked&&targets.layers?.includes('apparatus'),
    phase+' native pin handle unavailable or blocked by state/layer',targets);
  must([vp.width,vp.height,vp.scale,vp.offsetX,vp.offsetY].every(Number.isFinite)&&vp.width>0&&vp.height>0&&vp.scale>0,
    phase+' invalid measured host viewport',vp);
  must(h.world&&near(h.world.x,-.65)&&Number.isFinite(h.world.y)&&Number.isFinite(h.screen?.x)&&Number.isFinite(h.screen?.y),
    phase+' actual pin target coordinates are invalid',h);
  const actualCenter=screenFromWorld(vp,h.world);
  must(Math.abs(actualCenter.x-h.screen.x)<1.5&&Math.abs(actualCenter.y-h.screen.y)<1.5,
    phase+' measured host transform does not map the model-owned pin center', {actualCenter,reported:h.screen,viewport:vp});
  const worldEnds=[{x:-.77,y:h.world.y},{x:-.65,y:h.world.y},{x:-.53,y:h.world.y}];
  const cssRatio={x:box.width/vp.width,y:box.height/vp.height};
  const points=worldEnds.map((world,index)=>{
    const mapped=screenFromWorld(vp,world);
    return {label:['segment-start','handle-center','segment-end'][index],
      x:box.x+mapped.x*cssRatio.x,y:box.y+mapped.y*cssRatio.y,screen:mapped,world};
  });
  const hit=await page.evaluate(({id,points})=>{
    const el=document.querySelector('[data-testid="'+id+'"]');
    const r=el?.getBoundingClientRect();
    return points.map(p=>{
      const top=document.elementFromPoint(p.x,p.y);
      return {label:p.label,x:p.x,y:p.y,targetCanvas:top===el,topTag:top?.tagName??null,
        topTestId:top?.getAttribute?.('data-testid')??null,
        inCanvas:!!r&&p.x>=r.left&&p.x<=r.right&&p.y>=r.top&&p.y<=r.bottom};
    });
  },{id:canvasId(offline),points});
  must(hit.every(x=>x.targetCanvas&&x.inCanvas),phase+' a model-local chip/overlay intercepts the actual pin hit corridor',hit);
  const button=page.getByTestId('direct-scalar-cylinder-gas-load');
  await button.waitFor({state:'visible',timeout:8000});
  const text=(await button.innerText()).replace(/\s+/g,' ').trim();
  must(text==='气体与活塞条件',phase+' local group is not the real labelled model group',text);
  const chip=await button.boundingBox();
  must(chip&&chip.width>0&&chip.height>0,phase+' local control has no real on-screen geometry',chip);
  const windowRect=await page.evaluate(()=>({width:window.innerWidth,height:window.innerHeight}));
  must(chip.x>=0&&chip.y>=0&&chip.x+chip.width<=windowRect.width+1&&chip.y+chip.height<=windowRect.height+1,
    phase+' labelled local control is outside the actual CSS viewport', {chip,windowRect});
  must(chip.x>=box.x-1&&chip.y>=box.y-1&&chip.x+chip.width<=box.x+box.width+1&&chip.y+chip.height<=box.y+box.height+1,
    phase+' labelled local control is outside the measured canvas/workbench stage', {chip,canvas:box});
  await page.mouse.move(points[1].x,points[1].y);
  await page.waitForTimeout(35);
  const cursor=await c.evaluate(el=>el.style.cursor);
  must(cursor==='pointer',phase+' real pin center does not resolve to the native model handle cursor',{cursor,center:points[1]});
  const afterHover=await readState(page,offline);
  must(INPUT_KEYS.every(k=>afterHover[k]===s[k])&&afterHover.t===s.t,
    phase+' hover unexpectedly changed an authored input or simulation state');
  row[phase]={viewport:vp,canvasCssRect:box,localGroup:{label:text,rect:chip},
    pinCorridor:hit,hoverCursor:cursor,hoverNoOp:true};
  return row[phase];
}
async function applyTemperature(page,offline,row,want) {
  const button=page.getByTestId('direct-scalar-cylinder-gas-load');
  await button.click();
  const field=page.getByTestId('direct-scalar-value-initialTempK');
  await field.waitFor({state:'visible',timeout:5000});
  const form=field.locator('xpath=ancestor::form');
  const label=(await form.locator('label').innerText()).replace(/\s+/g,' ').trim();
  must(label.includes('汽缸初始温度')&&label.includes('K'),'temperature control lacks its true label/unit',label);
  let fieldBox=await field.boundingBox();
  must(fieldBox&&fieldBox.width>0&&fieldBox.height>0,'real native temperature field is not rendered',fieldBox);
  const windowRect=await page.evaluate(()=>({width:window.innerWidth,height:window.innerHeight}));
  if(fieldBox.x<0||fieldBox.y<0||fieldBox.x+fieldBox.width>windowRect.width||fieldBox.y+fieldBox.height>windowRect.height){
    await field.scrollIntoViewIfNeeded();fieldBox=await field.boundingBox();
  }
  must(fieldBox&&fieldBox.x>=0&&fieldBox.y>=0&&fieldBox.x+fieldBox.width<=windowRect.width&&fieldBox.y+fieldBox.height<=windowRect.height,
    'temperature editor is not actually reachable within the current viewport', {fieldBox,windowRect});
  const before=await readState(page,offline);
  const status=await field.evaluate(el=>({type:el.type,min:Number(el.min),max:Number(el.max),step:Number(el.step),
    value:Number(el.value),valid:el.checkValidity(),required:el.required,disabled:el.disabled}));
  must(status.type==='number'&&status.min===200&&status.max===600&&status.step===10&&status.required&&!status.disabled,
    'real native temperature field schema differs from declared T₀ K contract',status);
  await field.click();
  await page.keyboard.press('Control+A');
  await page.keyboard.type(String(want));
  await page.keyboard.press('Tab');
  const afterTyping=await field.evaluate(el=>({value:Number(el.value),valid:el.checkValidity(),validationMessage:el.validationMessage}));
  must(afterTyping.valid&&afterTyping.value===want,'schema-valid native temperature edit was rejected',afterTyping);
  const trustedEvents=await page.evaluate(()=>window.__pfT01ViewportEvents||[]);
  must(trustedEvents.some(e=>e.type==='input'&&e.testid==='direct-scalar-value-initialTempK'&&e.trusted),
    'no trusted browser input event for visible model-local scalar',trustedEvents);
  const apply=form.getByRole('button',{name:'应用',exact:true});
  must(await apply.isVisible()&&!await apply.isDisabled(),'native Apply control is absent or disabled');
  await apply.click();
  const id=canvasId(offline);
  await page.waitForFunction(({id,want})=>{
    try{return Number(JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.getAttribute('data-thermo-rendered')||'null')?.initialTempK)===want;}
    catch{return false;}
  },{id,want},{timeout:10000});
  const after=await readState(page,offline);
  must(INPUT_KEYS.filter(k=>before[k]!==after[k]).join(',')==='initialTempK',
    'temperature interaction changed something other than its intended authored input',
    {before:Object.fromEntries(INPUT_KEYS.map(k=>[k,before[k]])),after:Object.fromEntries(INPUT_KEYS.map(k=>[k,after[k]]))});
  must(after.t===0&&after.outerTime===0,'initial-condition edit advanced or reset the physical time',{t:after.t,outerTime:after.outerTime});
  const physical=physicsSummary(after,'after local initialTempK edit');
  must(after.temperatureK===want,'edited initial temperature is not the actual physical initial temperature',{want,actual:after.temperatureK});
  const panelValue=await page.locator(offline?'[data-testid="sf-param-initialTempK"]':'[data-testid="param-slider-initialTempK"]').inputValue().catch(()=>null);
  if(panelValue!==null)must(Number(panelValue)===want,'visible parameter mirror disagrees with local edit',panelValue);
  row.temperatureEdit={requestedK:want,label,editorRect:fieldBox,windowRect,nativeSchema:status,afterTyping,nativeEvents:trustedEvents.filter(e=>e.testid==='direct-scalar-value-initialTempK'),
    panelMirror:panelValue===null?'not-visible-in-this-layout':Number(panelValue),physical};
  must(await button.getAttribute('aria-expanded')==='false','local editor did not close after applying the value');
  return after;
}
async function screenshot(page,row,phase) {
  const filename=[row.host,row.viewport.id,phase].join('-')+'.png';
  const bytes=await page.screenshot({path:path.join(OUT,filename),fullPage:false});
  row.screenshots??=[];
  row.screenshots.push({path:filename,bytes:bytes.length,sha256:hash(bytes)});
}
async function runCase(browser,host,viewport,webOrigin) {
  const offline=host==='file';
  const row={host,viewport:{...viewport},status:'HOLD',screenshots:[],pageErrors:[],consoleErrors:[],externalRequests:[],requestFailures:[]};
  report.rows.push(row);
  let context,page;
  try {
    context=await browser.newContext({viewport:{width:viewport.width,height:viewport.height},deviceScaleFactor:1,
      locale:'zh-CN',serviceWorkers:'block',offline});
    await context.addInitScript(()=>{
      Object.defineProperty(window,'__pfT01ViewportEvents',{value:[],writable:true,configurable:true});
      document.addEventListener('input',e=>{
        const el=e.target;
        if(el instanceof Element&&el.getAttribute('data-testid')==='direct-scalar-value-initialTempK')
          window.__pfT01ViewportEvents.push({type:'input',testid:el.getAttribute('data-testid'),trusted:e.isTrusted,value:el.value,time:performance.now()});
      },true);
    });
    await context.route('**/*',route=>{
      let u;
      try{u=new URL(route.request().url());}catch{return route.continue();}
      if((u.protocol==='http:'||u.protocol==='https:')&&(offline||u.origin!==webOrigin)){
        row.externalRequests.push(u.href);return route.abort();
      }
      return route.continue();
    });
    page=await context.newPage();
    page.setDefaultTimeout(8000);
    page.on('pageerror',e=>row.pageErrors.push(String(e.message||e)));
    page.on('console',m=>{if(m.type()==='error')row.consoleErrors.push(m.text());});
    page.on('requestfailed',r=>row.requestFailures.push({url:r.url(),error:r.failure()?.errorText||null}));
    const url=offline?pathToFileURL(HTML).href:new URL('/PhysForge/?model='+MODEL,webOrigin).href;
    row.url=url;
    await page.goto(url,{waitUntil:'domcontentloaded'});
    await waitForReady(page,offline);
    await ensurePreset(page,offline,row);
    const original=await readState(page,offline);
    row.authoredStock=Object.fromEntries(INPUT_KEYS.map(k=>[k,original[k]]));
    must(presetMatches(original),'initial state is not the exact authored cylinder stock',row.authoredStock);
    row.initialPhysics=physicsSummary(original,'authored stock');
    await screenshot(page,row,'01-stock');
    row.pinCorridorBefore=await testPinCorridor(page,offline,row,'beforeEdit');
    await applyTemperature(page,offline,row,viewport.editK);
    await screenshot(page,row,'02-local-temperature-edit');
    row.pinCorridorAfter=await testPinCorridor(page,offline,row,'afterEdit');
    const final=await readState(page,offline);
    must(final.pinVolumeL===original.pinVolumeL&&final.outerTime===0,'temperature reachability test altered the geometric pin or time');
    must(row.pageErrors.length===0,'browser page errors',row.pageErrors);
    must(row.consoleErrors.length===0,'browser console errors',row.consoleErrors);
    must(row.externalRequests.length===0,'unexpected external network request',row.externalRequests);
    must(row.requestFailures.length===0,'browser resource request failures',row.requestFailures);
    row.status='PASS_SCOPED_T01_RESPONSIVE_LOCAL_SCALAR';
  } catch(error) {
    row.error=String(error?.stack||error);
    if(page)await screenshot(page,row,'HOLD').catch(()=>{});
  } finally {
    if(context)await context.close().catch(()=>{});
  }
}
async function main() {
  report.pins=PINS.map(([file,expected])=>({path:file,expected,actual:blobSha(file)}));
  for(const p of report.pins)assert.equal(p.actual,p.expected,'R453 source pin changed: '+p.path);
  const plugin=readSource('simulations/thermo-piston-gas-laws/plugin.ts');
  const presets=readSource('simulations/thermo-piston-gas-laws/presets.ts');
  const contract={
    safeCylinderPreset:presets.includes("id: 'cylinder-pin-detach'")&&presets.includes('initialTempK: 260')&&presets.includes('pinVolumeL: 5.0'),
    localTemperatureGroup:plugin.includes("id:'cylinder-gas-load'")&&plugin.includes("keys:['molesN','initialTempK'")&&plugin.includes("requiredLayer:'apparatus'"),
    realPinSegment:plugin.includes("hitSegment:{from:{x:-.77,y},to:{x:-.53,y}}")
  };
  for(const [name,ok] of Object.entries(contract))must(ok,'R453 model contract changed: '+name);
  report.modelContract=contract;
  let server=null,browser=null;
  try {
    const origin=args['web-origin']?new URL(args['web-origin']).origin:null;
    if(!origin){server=await startDistServer();}
    const webOrigin=origin||server.origin;
    browser=await launchBrowser();
    for(const viewport of VIEWPORTS)await runCase(browser,'web',viewport,webOrigin);
    for(const viewport of VIEWPORTS)await runCase(browser,'file',viewport,webOrigin);
  } finally {
    report.completedAt=new Date().toISOString();
    report.status=report.rows.length===4&&report.rows.every(r=>r.status==='PASS_SCOPED_T01_RESPONSIVE_LOCAL_SCALAR')?'PASS_SCOPED_T01_RESPONSIVE_LOCAL_SCALAR':'HOLD';
    const reportPath=path.join(OUT,'t01-viewport-reachability.json');
    fs.writeFileSync(reportPath,JSON.stringify(report,null,2)+'\n');
    console.log(JSON.stringify({...report,receipt:{path:reportPath,sha256:hash(fs.readFileSync(reportPath)),bytes:fs.statSync(reportPath).size}},null,2));
    if(browser)await browser.close().catch(()=>{});
    if(server?.server)await new Promise(resolve=>server.server.close(resolve));
  }
}
await main();
if(report.status!=='PASS_SCOPED_T01_RESPONSIVE_LOCAL_SCALAR')process.exitCode=1;
