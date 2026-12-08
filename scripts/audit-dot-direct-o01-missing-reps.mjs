#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';

// Narrow dual-host evidence for the two O01 rows still marked NOT_RUN in the
// frozen direct representative ledger. This is not full O01 acceptance.
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const BASE='7975dbf141515f25762eabf163e10341c0d33474';
const SOURCE=(process.env.GITHUB_SHA||execFileSync('git',['rev-parse','HEAD'],{cwd:ROOT,encoding:'utf8'}).trim()).trim();
const PRODUCT=(process.env.PHYSFORGE_PRODUCT_SHA||SOURCE).trim();
const MODEL='optics-wave-interference';
const VIEWPORT={width:1440,height:900};
const OUT=path.resolve(ROOT,'artifacts/dot-direct-o01-missing-reps');
const OFFLINE_HTML=path.join(OUT,'o01-wedge-zero-seed.html');
const SHA=b=>createHash('sha256').update(b).digest('hex');
const PINS=[
  ['simulations/optics-wave-interference/plugin.ts','ddc250b310194cab7d08758c81c7e15b96a53f18'],
  ['simulations/optics-wave-interference/presets.ts','c5eff48375cfe37128e4cceb4176df68e4c65ee6'],
  ['simulations/optics-wave-interference/engine.ts','d367b362ea9024128a56a06e35942a9fe539c27a'],
  ['simulations/optics-wave-interference/sceneGeometry.ts','ba3c79811da75305088087c0ca8ec9897683646f'],
  ['simulations/optics-wave-interference/flatContactCaptions.ts','73669b474e3de938b499f6f4ab07b7eea8d67465'],
  ['packages/sim-sdk/src/visualKit.ts','fd2964fd757e77b2473f167a4df79a81a3540832'],
  ['apps/web/src/components/DirectScalarControls.tsx','ecaa74fd710cc2bfd2ca9d33a8425302ed532eb8'],
  ['apps/singlefile-exporter/export.mjs','95ebdc93b3b0e132f4d81fb29feed30c2842331a'],
  ['apps/singlefile-exporter/package.json','fbd199d834391e0b58b32aa9d12ba30bb269bad9'],
  ['scripts/visual-audit.mjs','d16be8bfe52288d66dd30804c570b8ebee7d2c45'],
  ['package.json','5a081f64af07ef1e07b9082db3aae743daece39e'],
  ['pnpm-lock.yaml','6dddf59a57557fb66e040ae4a11099a5794f7b9b'],
  ['pnpm-workspace.yaml','95979bd6743ecdc5de2dfc7b442eeb1dcf456741']
];
const CASES=[
  {preset:'wedge-zero-angle',mode:'thin-film-wedge',group:'o01-wedge-inputs',
    initial:{wavelengthNm:589,refractiveIndexN2:1,wedgeAngleDeg:0,defectMode:'flat',halfWaveLoss:true},
    edit:{key:'wavelengthNm',value:600},expectedAfter:{wavelengthNm:600,refractiveIndexN2:1},
    check:'Ideal parallel contact has h(x)=0, no finite fringe spacing and uniform dark reflected intensity under the π phase case.'},
  {preset:'newton-dense-outer-rings',mode:'newtons-rings',group:'o01-newton-inputs',
    initial:{wavelengthNm:400,refractiveIndexN2:1.8,lensRadiusR:.5,halfWaveLoss:true},
    edit:{key:'wavelengthNm',value:420},expectedAfter:{wavelengthNm:420,refractiveIndexN2:1.8,lensRadiusR:.5},
    check:'Dense outer Newton rings retain the independently predicted exact first-dark radius and finite pixel-integrated display while the physical state remains paused.'}
];
const report={
  schema:'physforge.dot-direct.o01-two-missing-representatives.v1',
  base:BASE,source:SOURCE,product:PRODUCT,model:MODEL,
  scope:'Only wedge-zero-angle and newton-dense-outer-rings, each tested independently on web and disconnected file-origin HTML at 1440×900. Verify a real local scalar edit, visible/readable output, independent optics oracle and paused/no-motion state. Not full O01 acceptance, all-mode audit, physical touchscreen evidence, or formal qualification.',
  pins:[],rendererSource:null,standalone:null,web:null,file:null,cases:[],network:[],pageErrors:[],completedAt:null,overall:'HOLD'
};
fs.mkdirSync(OUT,{recursive:true});
let browser=null,server=null,webContext=null,fileContext=null;
const canvasSelector=host=>host==='web'?'[data-testid="simulation-canvas"]':'[data-testid="sf-canvas"]';
function gitBlob(file){return execFileSync('git',['rev-parse','HEAD:'+file],{cwd:ROOT,encoding:'utf8'}).trim();}
function check(row,name,pass,detail){
  row.checks.push({name,pass:Boolean(pass),detail});
  assert.ok(pass,name+': '+JSON.stringify(detail));
}
function expectedNewtonR1Mm(lambdaNm,n,Rm){
  const h=lambdaNm*1e-9/(2*n);
  return 1000*Math.sqrt(h*(2*Rm-h));
}
async function readRendered(page,host){
  const selector=canvasSelector(host);
  return page.locator(selector).evaluate(el=>{
    try{return JSON.parse(el.dataset.waveOpticsRendered||'null');}catch{return null;}
  });
}
async function waitRendered(page,host,expected){
  const selector=canvasSelector(host);
  await page.waitForFunction(({selector,expected})=>{
    const el=document.querySelector(selector);if(!el)return false;
    try{
      const r=JSON.parse(el.dataset.waveOpticsRendered||'null');
      return r?.mode===expected.mode&&r?.wavelengthNm===expected.wavelengthNm&&
        r?.outerTime===0&&r?.t===0;
    }catch{return false;}
  },{selector,expected},{timeout:18000});
  return readRendered(page,host);
}
async function screenshot(page,host,preset,label,row){
  const bytes=await page.screenshot({animations:'disabled'});
  const file=host+'-'+preset+'-'+label+'.png';
  fs.writeFileSync(path.join(OUT,file),bytes);
  const item={file,bytes:bytes.length,sha256:SHA(bytes),viewport:page.viewportSize()};
  row.screenshots.push(item);
  return item;
}
async function ensureFormulaVisible(page,host,row){
  if(host==='web'){
    const toggle=page.getByTestId('btn-toggle-formula-values');
    if(await toggle.getAttribute('aria-pressed')!=='true')await toggle.click();
  }
  const formula=page.locator('[data-formula-id="wave-optics-eq"]');
  await formula.waitFor({state:'visible',timeout:10000});
  const text=(await formula.innerText()).replace(/\s+/g,' ').trim();
  row.formulaText=text;
  return text;
}
async function setupPage(host,caseSpec,origin){
  const context=host==='web'?webContext:fileContext;
  const page=await context.newPage();
  page.setDefaultTimeout(16000);
  page.on('pageerror',e=>report.pageErrors.push(host+': '+e.message));
  page.on('console',m=>{if(m.type()==='error')report.pageErrors.push(host+': '+m.text());});
  if(host==='web'){
    const url=new URL(origin);url.searchParams.set('model',MODEL);
    await page.goto(url.href,{waitUntil:'networkidle',timeout:30000});
    await page.getByTestId('app-shell').waitFor({state:'visible',timeout:15000});
    await page.waitForFunction(id=>document.querySelector('[data-testid="app-shell"]')?.getAttribute('data-model-id')===id,MODEL);
    await selectPreset(page,caseSpec.preset,true);
  }else{
    await page.goto(pathToFileURL(OFFLINE_HTML).href,{waitUntil:'domcontentloaded',timeout:30000});
    const shell=page.getByTestId('singlefile-shell');
    await shell.waitFor({state:'visible',timeout:12000});
    assert.equal(await shell.getAttribute('data-model-id'),MODEL,'actual standalone O01 shell');
    const preset=page.getByTestId('sf-o01-presets');
    await preset.selectOption(caseSpec.preset);
  }
  const rendered=await waitRendered(page,host,{...caseSpec.initial,mode:caseSpec.mode});
  const play=page.getByTestId(host==='web'?'btn-play-pause':'sf-play-pause');
  return {page,rendered,play};
}
async function runOne(host,caseSpec,origin){
  const row={host,preset:caseSpec.preset,mode:caseSpec.mode,status:'HOLD',checks:[],screenshots:[],baseline:null,after:null,error:null};
  report.cases.push(row);
  let page=null;
  try{
    const setup=await setupPage(host,caseSpec,origin);page=setup.page;
    let rendered=setup.rendered;
    row.baseline=rendered;
    check(row,'exact stock mode and parameters',rendered.mode===caseSpec.mode&&
      Object.entries(caseSpec.initial).every(([k,v])=>rendered[k]===v),
      {actual:rendered,expected:caseSpec.initial});
    check(row,'static run control disabled',await setup.play.isDisabled(),'this optical specimen intentionally has no time-advancing play control');
    check(row,'baseline time is exactly zero',rendered.outerTime===0&&rendered.t===0,{outerTime:rendered.outerTime,t:rendered.t});
    check(row,'center intensity is finite and in [0,1]',Number.isFinite(rendered.centerIntensity)&&rendered.centerIntensity>=0&&rendered.centerIntensity<=1,{centerIntensity:rendered.centerIntensity});
    if(caseSpec.preset==='wedge-zero-angle'){
      check(row,'independent zero-thickness / reflected-dark oracle',rendered.wedgeAngleDeg===0&&rendered.defectMode==='flat'&&
        rendered.centerIntensity===0&&!('wedgeFringeSpacingMm' in rendered)&&!('fringeSpacingM' in rendered),
        {angle:rendered.wedgeAngleDeg,defect:rendered.defectMode,centerIntensity:rendered.centerIntensity,
          spacingMm:rendered.wedgeFringeSpacingMm,hasFiniteSpacing:'wedgeFringeSpacingMm' in rendered});
    }else{
      const expected=expectedNewtonR1Mm(rendered.wavelengthNm,rendered.refractiveIndexN2,rendered.lensRadiusR);
      check(row,'independent exact-sag Newton first-dark oracle',rendered.halfWaveLoss===true&&rendered.centerIntensity===0&&
        Number.isFinite(rendered.newtonFirstDarkMm)&&Math.abs(rendered.newtonFirstDarkMm-expected)<=1e-10,
        {actualMm:rendered.newtonFirstDarkMm,expectedMm:expected,centerIntensity:rendered.centerIntensity,
          wavelengthNm:rendered.wavelengthNm,n:rendered.refractiveIndexN2,Rm:rendered.lensRadiusR});
      check(row,'dense-case first dark lies inside physical profile',expected>0&&expected<5,
        {expectedFirstDarkMm:expected,profileHalfRangeMm:5});
    }
    await screenshot(page,host,caseSpec.preset,'before',row);
    const group=page.getByTestId('direct-scalar-'+caseSpec.group);
    await group.waitFor({state:'visible',timeout:10000});
    check(row,'object-local scalar group is visibly available',await group.isVisible(),{testId:'direct-scalar-'+caseSpec.group});
    await group.click();
    const input=page.getByTestId('direct-scalar-value-'+caseSpec.edit.key);
    await input.waitFor({state:'visible',timeout:8000});
    const field={min:await input.getAttribute('min'),max:await input.getAttribute('max'),step:await input.getAttribute('step')};
    row.editedField={key:caseSpec.edit.key,value:caseSpec.edit.value,constraints:field};
    check(row,'actual scalar edit fits declared native range/step',Number(caseSpec.edit.value)>=Number(field.min)&&
      Number(caseSpec.edit.value)<=Number(field.max)&&
      Math.abs((Number(caseSpec.edit.value)-Number(field.min))/Number(field.step)-Math.round((Number(caseSpec.edit.value)-Number(field.min))/Number(field.step)))<1e-9,
      {edit:caseSpec.edit,constraints:field});
    await input.fill(String(caseSpec.edit.value));
    const form=page.locator('[aria-label="模型局部参数"] form').filter({has:input});
    await form.getByRole('button',{name:'应用'}).click();
    await page.waitForFunction(({selector,key,value})=>{
      const el=document.querySelector(selector);if(!el)return false;
      try{return JSON.parse(el.dataset.waveOpticsRendered||'null')?.[key]===value;}catch{return false;}
    },{selector:canvasSelector(host),key:caseSpec.edit.key,value:caseSpec.edit.value},{timeout:15000});
    await page.waitForTimeout(80);
    rendered=await readRendered(page,host);row.after=rendered;
    check(row,'edited model parameter reaches exact rendered state',rendered?.[caseSpec.edit.key]===caseSpec.edit.value,
      {actual:rendered?.[caseSpec.edit.key],expected:caseSpec.edit.value});
    check(row,'physical clock remains paused and unchanged',rendered?.outerTime===0&&rendered?.t===0,
      {outerTime:rendered?.outerTime,t:rendered?.t});
    check(row,'rendered mode and direct readbacks remain finite',rendered?.mode===caseSpec.mode&&
      Number.isFinite(rendered.centerIntensity)&&rendered.centerIntensity>=0&&rendered.centerIntensity<=1,
      {mode:rendered?.mode,centerIntensity:rendered?.centerIntensity});
    const sliderId=host==='web'?'param-slider-'+caseSpec.edit.key:'sf-param-'+caseSpec.edit.key;
    const slider=page.getByTestId(sliderId);
    check(row,'right inspector mirrors the native direct edit',await slider.inputValue()===String(caseSpec.edit.value),
      {testId:sliderId,value:await slider.inputValue()});
    const formulaText=await ensureFormulaVisible(page,host,row);
    if(caseSpec.preset==='wedge-zero-angle'){
      check(row,'visible substituted formula labels the degenerate boundary',formulaText.includes('无有限条纹间距'),
        {formulaText});
      check(row,'zero-angle remains physically uniform dark after index-independent λ edit',rendered.centerIntensity===0&&
        !('wedgeFringeSpacingMm' in rendered)&&!('fringeSpacingM' in rendered),
        {centerIntensity:rendered.centerIntensity,spacing:rendered.wedgeFringeSpacingMm});
      if(host==='file'){
        const spacing=await page.getByTestId('sf-o01-wedgeFringeSpacingMm').innerText();
        const center=await page.getByTestId('sf-o01-centerIntensity').innerText();
        check(row,'standalone visible readouts show no finite spacing and exact dark intensity',spacing.trim()==='—'&&center.trim()==='0.00000',
          {spacing,center});
      }
    }else{
      const expected=expectedNewtonR1Mm(rendered.wavelengthNm,rendered.refractiveIndexN2,rendered.lensRadiusR);
      check(row,'edited Newton radius follows independent exact spherical sag oracle',Number.isFinite(rendered.newtonFirstDarkMm)&&
        Math.abs(rendered.newtonFirstDarkMm-expected)<=1e-10&&rendered.centerIntensity===0,
        {actualMm:rendered.newtonFirstDarkMm,expectedMm:expected,centerIntensity:rendered.centerIntensity});
      check(row,'physical formula label contains the independently predicted five-decimal radius',
        formulaText.includes(expected.toFixed(5)),{expectedMm:expected,formulaText});
      if(host==='file'){
        const readout=await page.getByTestId('sf-o01-newtonFirstDarkMm').innerText();
        check(row,'standalone numeric label mirrors the independently predicted first-dark radius',
          readout.includes(expected.toFixed(5)),{expectedMm:expected,readout});
      }
    }
    const finalPlay=page.getByTestId(host==='web'?'btn-play-pause':'sf-play-pause');
    check(row,'no-motion control remains disabled after direct edit',await finalPlay.isDisabled(),'static O01 stock never advances');
    await screenshot(page,host,caseSpec.preset,'after',row);
    row.status=row.checks.every(c=>c.pass)?'SCOPED_PASS':'HOLD';
  }catch(e){
    row.status='HOLD';row.error=String(e?.stack||e);
  }finally{if(page)await page.close().catch(()=>{});}
  return row;
}
async function main(){
  assert.ok(/^[0-9a-f]{40}$/i.test(SOURCE),'exact full source SHA');
  assert.equal(execFileSync('git',['rev-parse','HEAD'],{cwd:ROOT,encoding:'utf8'}).trim(),SOURCE,'GITHUB_SHA pins exact checkout');
  assert.equal(PRODUCT,SOURCE,'web and offline test product must equal the exact audited source');
  report.pins=PINS.map(([file,expected])=>({path:file,expected,actual:gitBlob(file)}));
  for(const p of report.pins)assert.equal(p.actual,p.expected,'R348 O01/source dependency pin changed: '+p.path);
  const geometryText=fs.readFileSync(path.join(ROOT,'simulations/optics-wave-interference/sceneGeometry.ts'),'utf8');
  const pluginText=fs.readFileSync(path.join(ROOT,'simulations/optics-wave-interference/plugin.ts'),'utf8');
  report.rendererSource={pixelFootprintIntegration:geometryText.includes('averageNewtonDisplayPixel(p,xx,yy,dx,dy)'),
    explicitDenseDisplayFilter:pluginText.includes('newtonDisplayNeedsFilter(p,profile.max,span/pattern.width,span/pattern.height)'),
    interpretation:'source guard only; actual display is represented by the hash-verified browser screenshots below, not by claiming a pixel-level independent oracle'};
  assert.ok(report.rendererSource.pixelFootprintIntegration&&report.rendererSource.explicitDenseDisplayFilter,
    'dense Newton stock must execute the existing source-guarded pixel-integration/display-filter path');
  fs.mkdirSync(OUT,{recursive:true});
  const stdout=execFileSync(process.execPath,[path.join(ROOT,'apps/singlefile-exporter/export.mjs'),
    '--model',MODEL,'--preset','wedge-zero-angle','--out',OFFLINE_HTML],
    {cwd:ROOT,encoding:'utf8',timeout:300000,maxBuffer:8*1024*1024});
  const html=fs.readFileSync(OFFLINE_HTML);
  report.standalone={path:path.relative(ROOT,OFFLINE_HTML),bytes:html.length,sha256:SHA(html),
    source:SOURCE,product:PRODUCT,model:MODEL,seedPreset:'wedge-zero-angle',
    status:'BUILT_ONCE_FROM_EXACT_SOURCE',stdout:stdout.trim().slice(-1000)};
  const launched=await launchBrowser();browser=launched;
  const started=await startDistServer();server=started.server;
  const origin=started.origin;
  report.web={origin,viewport:VIEWPORT,model:MODEL};
  report.file={url:pathToFileURL(OFFLINE_HTML).href,viewport:VIEWPORT,offline:true,model:MODEL};
  webContext=await browser.newContext({viewport:VIEWPORT,deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
  await webContext.route('**/*',route=>{
    let u;try{u=new URL(route.request().url());}catch{return route.continue();}
    if((u.protocol==='http:'||u.protocol==='https:')&&u.origin!==origin){
      report.network.push({host:'web',url:u.href});return route.abort();
    }
    return route.continue();
  });
  fileContext=await browser.newContext({viewport:VIEWPORT,deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',offline:true});
  await fileContext.route('**/*',route=>{
    let u;try{u=new URL(route.request().url());}catch{return route.continue();}
    if(u.protocol==='http:'||u.protocol==='https:'){
      report.network.push({host:'file',url:u.href});return route.abort();
    }
    return route.continue();
  });
  for(const c of CASES)await runOne('web',c,origin);
  for(const c of CASES)await runOne('file',c,origin);
  if(report.network.length)throw new Error('unexpected external network requests: '+JSON.stringify(report.network));
  if(report.pageErrors.length)throw new Error('browser page/console errors: '+report.pageErrors.join(' | '));
  report.overall=report.cases.length===4&&report.cases.every(c=>c.status==='SCOPED_PASS')
    ?'PASS_SCOPED_O01_TWO_MISSING_REPRESENTATIVES':'HOLD_O01_MISSING_REPRESENTATIVES';
}
try{await main();}
catch(e){report.overall='HOLD';report.fatal=String(e?.stack||e);}
finally{
  report.completedAt=new Date().toISOString();
  const out=path.join(OUT,'report.json');
  fs.writeFileSync(out,JSON.stringify(report,null,2)+'\n');
  fs.writeFileSync(path.join(OUT,'report.sha256'),SHA(fs.readFileSync(out))+'  report.json\n');
  process.stdout.write(JSON.stringify(report,null,2)+'\n');
  if(fileContext)await fileContext.close().catch(()=>{});
  if(webContext)await webContext.close().catch(()=>{});
  if(browser)await browser.close().catch(()=>{});
  if(server)await new Promise(resolve=>server.close(resolve));
  if(report.overall!=='PASS_SCOPED_O01_TWO_MISSING_REPRESENTATIVES')process.exitCode=1;
}
