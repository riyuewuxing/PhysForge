// Scoped B3 presentation and file large-display closure only.
// Reuses exact six-stock web/file, R70 compact physical/scalar, and R95 lifecycle evidence.
// The web path enters the real app stage-presentation mode; the offline path uses its own
// standalone large-display control. No product edits, Actions, POE claims, or hardware claims.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const PINNED_PRODUCT='9ba264acb0d31bb65334e5393ac9facae67731f4';
const SCRIPT_PATH='scripts/audit-dot-direct-b3-large-display.mjs';
const MODEL='builder-optics-ray';
const WEB_VIEWPORT={width:1920,height:1080};
const FILE_VIEWPORT={width:1920,height:1080};
const WEB_DPR=1;
const FILE_DPR=2;
const OFFLINE_HTML=path.resolve('artifacts/direct-offline-html/optics.html');
const OUT=path.resolve('artifacts/dot-direct-b3-large-display');
const STOCKS=[
  {preset:'tir-water-air',mode:'tir-interface',name:'全反射与临界角扫描（光密→光疏）'},
  {preset:'parallel-glass-slab',mode:'parallel-slab',name:'平行玻璃砖侧移测折射率'},
  {preset:'prism-dispersion',mode:'prism-dispersion',name:'三棱镜对复色光的色散'},
  {preset:'optical-fiber',mode:'optical-fiber',name:'光导纤维内部全反射传导'},
  {preset:'double-slit-interference',mode:'double-slit',name:'双缝干涉条纹与波长测量'},
  {preset:'thin-lens-real-image',mode:'thin-lens-imaging',name:'薄凸透镜成倒立实像'}
];
const report={
  scope:'All six B3 stock presets in actual web app stage-presentation and independent offline big-screen view; web 1920x1080 CSS/DPR1, file 1920x1080 CSS/DPR2',
  sourceBase:PINNED_PRODUCT,
  source:null,
  build:null,
  evidenceReused:[
    'R70 compact DPR2 prism/double-slit physical geometry, scalar and web/file parity proof (run 48030808619)',
    'R95 exact initial-visibility, layer hide/restore, running/late geometry-lock and reset proof (run 48037693114); previous lens-web R92 reused',
    'R99 precedent for actual web presentation at 1920x1080 DPR1 and standalone large-display at 1920x1080 DPR2'
  ],
  viewDefinitions:{
    web:'Click the native 全屏演说 action and verify app-shell data-app-mode=stage, visible fullscreen title/controls, then restore studio and verify preset/input values. This is the app presentation mode, not a claim of document/fullscreen hardware API.',
    offline:'Click the standalone native 大屏模式 action and verify big-screen-mode class + computed 18px root font; this is distinct from web stage mode and not a claim of OS/hardware fullscreen.'
  },
  holds:[
    'Browser viewport and DPR are emulated, not a physical monitor, projector or touch device.',
    'This adds presentation/input-state observations for the six B3 stock presets only; it is not B3 A-G or full-model qualification.',
    'No POE-specific B3 contract was found in the pinned source; POE is not applicable to these six modes.',
    'Text and drawing readability is recorded with exact native PNGs and measured DOM/canvas geometry for human review; canvas OCR is not claimed, so screenshot review remains required.',
    'The runner consumes prebuilt public web dist and offline optics.html; this script does not build or invoke Actions.'
  ],
  cases:[],
  screenshots:[],
  errors:[]
};
const canvasId=host=>host==='offline'?'sf-canvas':'simulation-canvas';
const viewportFor=host=>host==='web'?WEB_VIEWPORT:FILE_VIEWPORT;
const dprFor=host=>host==='web'?WEB_DPR:FILE_DPR;
let browser,site;

function git(args){return execFileSync('git',args,{encoding:'utf8'}).trim();}
function verifySource(){
  const head=git(['rev-parse','HEAD']);
  assert.equal(git(['merge-base',PINNED_PRODUCT,head]),PINNED_PRODUCT,
    'audit checkout must descend from exact R102 base');
  const changed=git(['diff','--name-only',PINNED_PRODUCT,head]).split('\n').filter(Boolean);
  assert.ok(changed.every(file=>file===SCRIPT_PATH),'only this distinct audit script may differ from R102');
  const stampPath=path.resolve('apps/web/dist/t02-build-provenance.json');
  let build={status:'UNSTAMPED'};
  if(fs.existsSync(stampPath)){
    const stamp=JSON.parse(fs.readFileSync(stampPath,'utf8'));
    assert.ok(typeof stamp.source==='string'&&stamp.source.length>=40,
      'web dist provenance must contain its source SHA');
    assert.equal(git(['merge-base',PINNED_PRODUCT,stamp.source]),PINNED_PRODUCT,
      'web build source must descend from the exact R102 product');
    const buildChanges=git(['diff','--name-only',PINNED_PRODUCT,stamp.source]).split('\n').filter(Boolean);
    assert.ok(buildChanges.every(file=>file===SCRIPT_PATH),
      'web dist product source must differ from R102 only by this audit script');
    build={status:'VERIFIED',...stamp};
  }
  return {head,build};
}
async function waitFrame(page,host,mode){
  await page.waitForFunction(({id,mode})=>{
    const el=document.querySelector('[data-testid="'+id+'"]');
    const frame=JSON.parse(el?.dataset.b3Rendered||'null');
    return frame?.mode===mode&&frame.t===0;
  },{id:canvasId(host),mode});
}
async function readFrame(page,host){
  return page.getByTestId(canvasId(host)).evaluate(e=>JSON.parse(e.dataset.b3Rendered||'null'));
}
async function frameSignature(page,host){
  const frame=await readFrame(page,host);
  assert.ok(frame&&Number.isFinite(frame.t),'B3 rendered-state telemetry exists');
  return {t:frame.t,mode:frame.mode,observables:frame};
}
async function setPreset(page,host,preset){
  if(host==='web')await page.getByTestId('preset-select').selectOption(preset);
  else await page.locator('[data-preset-id="'+preset+'"]').click();
}
async function readInputs(page,host){
  return page.evaluate(host=>{
    const root=document.querySelector(host==='web'?'[data-testid="right-control-panel"]':'[data-testid="sf-parameter-panel"]');
    if(!root)return {panelPresent:false,controls:[]};
    const controls=[...root.querySelectorAll('input,select,textarea')].map(e=>{
      const label=e.labels?.[0]?.innerText?.trim()||e.closest('label')?.innerText?.trim()||'';
      const id=e.getAttribute('data-testid')||e.id||e.name||label;
      return {
        id,label,type:e.type||e.tagName.toLowerCase(),
        value:'value' in e?String(e.value):null,
        checked:'checked' in e?Boolean(e.checked):null,
        min:e.min||null,max:e.max||null,step:e.step||null,disabled:Boolean(e.disabled)
      };
    }).sort((a,b)=>a.id.localeCompare(b.id));
    return {panelPresent:true,controls};
  },host);
}
function same(a,b,message){assert.deepEqual(a,b,message);}
async function actualClick(page,locator,label){
  const box=await locator.boundingBox();
  assert.ok(box&&box.width>=24&&box.height>=24,label+' must be a visible native control');
  const hit=await locator.evaluate(el=>{
    const r=el.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
    const top=document.elementFromPoint(x,y);
    return Boolean(top&&(top===el||el.contains(top)));
  });
  assert.ok(hit,label+' must be an unoccluded screen target');
  await page.mouse.click(box.x+box.width/2,box.y+box.height/2);
}
async function waitForFonts(page){await page.evaluate(()=>document.fonts?.ready?.then(()=>true));}
async function measureView(page,host,stock){
  return page.evaluate(({host,preset})=>{
    const box=e=>{
      if(!e)return null;
      const r=e.getBoundingClientRect(),s=getComputedStyle(e);
      return {
        x:r.x,y:r.y,left:r.left,top:r.top,right:r.right,bottom:r.bottom,
        width:r.width,height:r.height,display:s.display,visibility:s.visibility,
        fontSize:s.fontSize,scrollWidth:e.scrollWidth,clientWidth:e.clientWidth,
        scrollHeight:e.scrollHeight,clientHeight:e.clientHeight,
        text:(e.innerText||'').trim().slice(0,180)
      };
    };
    const canvas=document.querySelector('[data-testid="'+(host==='offline'?'sf-canvas':'simulation-canvas')+'"]');
    const frame=JSON.parse(canvas?.dataset.b3Rendered||'null');
    const view=JSON.parse(canvas?.dataset.b3View||'null');
    const shell=document.querySelector('[data-testid="'+(host==='offline'?'singlefile-shell':'app-shell')+'"]');
    const appMode=shell?.dataset.appMode||null;
    const title=host==='web'?document.querySelector('[data-testid="fullscreen-title"]'):shell?.querySelector('header');
    const controls=host==='web'?document.querySelector('[data-testid="fullscreen-controls"]'):null;
    const formula=host==='web'?document.querySelector('[data-testid="fullscreen-formula"]'):null;
    const stage=host==='web'?document.querySelector('[data-testid="presentation-stage-area"]'):canvas?.parentElement;
    const panel=host==='offline'?document.querySelector('[data-testid="sf-parameter-panel"]'):null;
    const titleText=host==='web'?title?.querySelector('.truncate')||title:title?.querySelector('.font-bold');
    return {
      host,preset,viewport:{width:innerWidth,height:innerHeight,dpr:devicePixelRatio,onLine:navigator.onLine},
      appMode,browserFullscreen:Boolean(document.fullscreenElement),
      shell:{...box(shell),className:shell?.className||''},
      stage:box(stage),canvas:box(canvas),canvasPixels:canvas?{width:canvas.width,height:canvas.height}:null,
      view,frameMode:frame?.mode??null,frameTime:frame?.t??null,
      title:box(title),titleText:box(titleText),controls:box(controls),formula:box(formula),panel:box(panel),
      bigScreenClass:host==='offline'?Boolean(shell?.classList.contains('big-screen-mode')):null,
      rootFont:host==='offline'?getComputedStyle(shell).fontSize:null,
      selectedPreset:host==='web'?document.querySelector('[data-testid="preset-select"]')?.value:
        shell?.querySelector('[data-preset-id="'+preset+'"]')?.getAttribute('aria-pressed')
    };
  },{host,preset:stock.preset});
}
function inside(box,width,height){
  return Boolean(box&&box.width>0&&box.height>0&&box.left>=-2&&box.top>=-2&&box.right<=width+2&&box.bottom<=height+2);
}
async function capture(page,host,stock,stage){
  const filename=host+'-'+stock.preset+'-'+stage+'-1920x1080-dpr'+dprFor(host)+'.png';
  const bytes=await page.screenshot({path:path.join(OUT,filename)});
  const pixelWidth=bytes.readUInt32BE(16),pixelHeight=bytes.readUInt32BE(20);
  assert.equal(pixelWidth,WEB_VIEWPORT.width*dprFor(host),'PNG width matches emulated CSS viewport × DPR');
  assert.equal(pixelHeight,WEB_VIEWPORT.height*dprFor(host),'PNG height matches emulated CSS viewport × DPR');
  report.screenshots.push({
    host,preset:stock.preset,stage,file:filename,pixelWidth,pixelHeight,
    sha256:createHash('sha256').update(bytes).digest('hex')
  });
}
async function openPage(host,stock){
  const offline=host==='offline',viewport=viewportFor(host),dpr=dprFor(host);
  const context=await browser.newContext({
    viewport,deviceScaleFactor:dpr,locale:'zh-CN',hasTouch:false,
    offline,serviceWorkers:'block'
  });
  try{
    const page=await context.newPage();
    page.setDefaultTimeout(12000);
    page.on('pageerror',error=>report.errors.push(host+' '+stock.preset+' pageerror: '+error.message));
    page.on('request',request=>{
      if(/^https?:/.test(request.url())&&(!site||!request.url().startsWith(site.origin+'/')))
        report.errors.push(host+' '+stock.preset+' external network: '+request.url());
    });
    const url=offline?pathToFileURL(OFFLINE_HTML).href:site.origin+'/PhysForge/?model='+MODEL;
    await page.goto(url,{waitUntil:'domcontentloaded'});
    if(!offline)await page.waitForFunction(id=>
      document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===id,MODEL);
    const actual=await page.evaluate(()=>({width:innerWidth,height:innerHeight,dpr:devicePixelRatio,onLine:navigator.onLine}));
    assert.deepEqual({width:actual.width,height:actual.height,dpr:actual.dpr},
      {width:viewport.width,height:viewport.height,dpr},
      'emulated large-display CSS viewport and DPR must be exact');
    if(offline)assert.equal(actual.onLine,false,'standalone file host must remain disconnected');
    await setPreset(page,host,stock.preset);
    await waitFrame(page,host,stock.mode);
    return {context,page,actual};
  }catch(error){await context.close();throw error;}
}
async function runWeb(stock){
  const record={host:'web',preset:stock.preset,mode:stock.mode,viewport:{...WEB_VIEWPORT,dpr:WEB_DPR},status:'RUNNING'};
  let context,page;
  try{
    ({context,page}=await openPage('web',stock));
    await waitForFonts(page);
    const shell=page.getByTestId('app-shell');
    assert.equal(await shell.getAttribute('data-app-mode'),'studio','web starts in editable studio mode');
    const selected=await page.getByTestId('preset-select').inputValue();
    assert.equal(selected,stock.preset,'exact stock preset is selected before presentation');
    const beforeInputs=await readInputs(page,'web');
    assert.ok(beforeInputs.panelPresent&&beforeInputs.controls.length>0,'real parameter panel inputs are present before stage presentation');
    const before=await frameSignature(page,'web');
    const beforeView=await measureView(page,'web',stock);
    record.before={selected,frame:before,inputs:beforeInputs,view:beforeView};
    const enter=page.getByTestId('btn-fullscreen-speech');
    await actualClick(page,enter,'native 全屏演说');
    await page.waitForFunction(()=>document.querySelector('[data-testid="app-shell"]')?.dataset.appMode==='stage');
    await waitFrame(page,'web',stock.mode);
    await page.waitForTimeout(250);
    await waitForFonts(page);
    const stageView=await measureView(page,'web',stock);
    assert.equal(stageView.appMode,'stage','the actual web stage-presentation mode is active');
    assert.equal(stageView.frameMode,stock.mode,'stock model state remains the exact intended B3 mode');
    assert.equal(stageView.frameTime,0,'presentation opens from the paused initial stock state');
    assert.ok(stageView.view&&Number.isFinite(stageView.view.scale),'actual measured B3 view telemetry exists in presentation mode');
    assert.ok(inside(stageView.canvas,WEB_VIEWPORT.width,WEB_VIEWPORT.height),'immersive canvas remains within the emulated viewport');
    assert.ok(stageView.canvas.width>=700&&stageView.canvas.height>=400,'large-display canvas remains comfortably visible');
    assert.ok(inside(stageView.title,WEB_VIEWPORT.width,WEB_VIEWPORT.height),'web presentation title remains on-screen');
    assert.ok(stageView.titleText&&stageView.titleText.scrollWidth<=stageView.titleText.clientWidth+2,
      'B3 presentation title is not horizontally truncated at large display');
    assert.ok(inside(stageView.controls,WEB_VIEWPORT.width,WEB_VIEWPORT.height),'web presentation controls remain on-screen');
    const inStage=await frameSignature(page,'web');
    same(inStage,before,'entering web stage presentation preserves exact rendered physical output and time');
    record.presentation={view:stageView,frame:inStage,semantics:'appMode=stage; browser fullscreen API is not inferred'};
    await capture(page,'web',stock,'stage-presentation');
    const exit=page.getByTestId('btn-exit-fullscreen-speech');
    await actualClick(page,exit,'native exit presentation');
    await page.waitForFunction(()=>document.querySelector('[data-testid="app-shell"]')?.dataset.appMode==='studio');
    await waitFrame(page,'web',stock.mode);
    await page.waitForTimeout(200);
    const afterInputs=await readInputs(page,'web');
    same(afterInputs,beforeInputs,'web presentation exit preserves exact parameter/input state');
    assert.equal(await page.getByTestId('preset-select').inputValue(),stock.preset,
      'web returns to the exact selected stock preset');
    same(await frameSignature(page,'web'),before,'web presentation exit preserves exact rendered physical output');
    record.return={status:'PASS_SCOPED',inputsPreserved:true,selectedPresetPreserved:true};
    record.status='PASS_SCOPED';
  }catch(error){
    record.status='FAIL';
    record.error=String(error?.stack??error);
    try{if(page)await capture(page,'web',stock,'FAIL-HOLD');}catch{}
  }finally{
    if(context)await context.close();
    report.cases.push(record);
  }
}
async function runOffline(stock){
  const record={host:'offline',preset:stock.preset,mode:stock.mode,viewport:{...FILE_VIEWPORT,dpr:FILE_DPR},status:'RUNNING'};
  let context,page;
  try{
    ({context,page}=await openPage('offline',stock));
    await waitForFonts(page);
    const shell=page.getByTestId('singlefile-shell');
    assert.ok(await shell.count(),'standalone singlefile shell is present');
    assert.equal(await shell.evaluate(e=>e.classList.contains('big-screen-mode')),false,
      'offline starts outside its independent large-display mode');
    const selected=await page.locator('[data-preset-id="'+stock.preset+'"]').getAttribute('aria-pressed');
    assert.equal(selected,'true','exact offline stock preset button is selected');
    const beforeInputs=await readInputs(page,'offline');
    assert.ok(beforeInputs.panelPresent&&beforeInputs.controls.length>0,'standalone parameter/input panel is present before large-display mode');
    const before=await frameSignature(page,'offline');
    const beforeView=await measureView(page,'offline',stock);
    record.before={selected,frame:before,inputs:beforeInputs,view:beforeView};
    const modeButton=page.getByRole('button',{name:'大屏模式',exact:true});
    await actualClick(page,modeButton,'native offline 大屏模式');
    await page.waitForFunction(()=>document.querySelector('[data-testid="singlefile-shell"]')?.classList.contains('big-screen-mode'));
    await waitFrame(page,'offline',stock.mode);
    await page.waitForTimeout(250);
    await waitForFonts(page);
    const display=await measureView(page,'offline',stock);
    assert.equal(display.bigScreenClass,true,'standalone big-screen class is enabled by its real UI action');
    assert.equal(display.rootFont,'18px','standalone large-display typography state is actually applied');
    assert.equal(display.frameMode,stock.mode,'offline view retains the exact selected B3 mode');
    assert.equal(display.frameTime,0,'offline big display retains the paused initial stock state');
    assert.ok(display.view&&Number.isFinite(display.view.scale),'actual measured B3 view telemetry exists in file large-display mode');
    assert.ok(inside(display.canvas,FILE_VIEWPORT.width,FILE_VIEWPORT.height),'offline canvas remains within large-display viewport');
    assert.ok(display.canvas.width>=700&&display.canvas.height>=400,'offline large-display canvas remains comfortably visible');
    assert.ok(inside(display.panel,FILE_VIEWPORT.width,FILE_VIEWPORT.height),'offline input panel remains visible and inside the viewport');
    assert.ok(display.title&&display.title.width>0,'offline application header remains visible');
    assert.ok(display.titleText&&display.titleText.scrollWidth<=display.titleText.clientWidth+2,'offline stock title is not horizontally truncated in large-display mode');
    await page.waitForTimeout(200);
    const afterToggleInputs=await readInputs(page,'offline');
    same(afterToggleInputs,beforeInputs,'offline large-display toggle preserves exact parameter/input values');
    same(await frameSignature(page,'offline'),before,'offline large-display toggle preserves rendered physical output and time');
    record.largeDisplay={view:display,inputsPreserved:true,framePreserved:true,browserFullscreen:display.browserFullscreen};
    await capture(page,'offline',stock,'standalone-large-display');
    await actualClick(page,modeButton,'native offline exit large-display');
    await page.waitForFunction(()=>!document.querySelector('[data-testid="singlefile-shell"]')?.classList.contains('big-screen-mode'));
    same(await readInputs(page,'offline'),beforeInputs,'exiting offline large-display preserves exact parameter/input state');
    same(await frameSignature(page,'offline'),before,'exiting offline large-display preserves rendered physical output and time');
    record.return={status:'PASS_SCOPED',inputsPreserved:true,presetPreserved:true};
    record.status='PASS_SCOPED';
  }catch(error){
    record.status='FAIL';
    record.error=String(error?.stack??error);
    try{if(page)await capture(page,'offline',stock,'FAIL-HOLD');}catch{}
  }finally{
    if(context)await context.close();
    report.cases.push(record);
  }
}
try{
  fs.mkdirSync(OUT,{recursive:true});
  assert.ok(fs.existsSync(OFFLINE_HTML),'prebuilt public standalone optics.html is required');
  const provenance=verifySource();
  report.source=provenance.head;
  report.build=provenance.build;
  if(provenance.build.status==='UNSTAMPED')
    report.holds.push('No t02-build-provenance.json was present; source checkout is pinned but prebuilt dist source is not independently stamped.');
  browser=await launchBrowser();
  site=await startDistServer();
  for(const stock of STOCKS)await runWeb(stock);
  for(const stock of STOCKS)await runOffline(stock);
  if(report.errors.length)for(const error of report.errors)report.cases.push({status:'FAIL',error});
  const failed=report.cases.filter(item=>item.status==='FAIL');
  report.status=failed.length?'OPEN_WITH_FAILURES':'PASS_SCOPED';
  if(failed.length)throw new Error('B3 large-display audit has '+failed.length+' failed case(s); inspect screenshots/report.');
}catch(error){
  report.status='FAIL';
  report.error=String(error?.stack??error);
  throw error;
}finally{
  if(browser)await browser.close();
  if(site)await new Promise(resolve=>site.server.close(resolve));
  fs.mkdirSync(OUT,{recursive:true});
  fs.writeFileSync(path.join(OUT,'report.json'),JSON.stringify(report,null,2)+'\n');
}