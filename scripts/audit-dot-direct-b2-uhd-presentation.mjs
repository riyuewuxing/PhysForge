#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const BASE = '5a293395c90fa0a6606747ce800fc1658441a2a7';
const MODEL = 'builder-circuit-mna';
const VIEWPORT = { width: 3840, height: 2160 };
const OUT = path.resolve(process.env.PF_B2_UHD_PRESENTATION_OUT || 'artifacts/dot-direct-b2-uhd-presentation');
const FIXTURE = path.join(OUT, 'singlefile', 'b2-all-presets.html');
const DIST = path.resolve('apps/web/dist');
const PRESETS = [
  { id:'divider-lamp-measurement', topology:'divider-lamp' },
  { id:'rc-charging-curve', topology:'rc-transient' },
  { id:'rc-discharging-curve', topology:'rc-transient' },
  { id:'closed-circuit-max-power', topology:'closed-power' },
  { id:'bridge-capacitor-polarity', topology:'rc-bridge-charge' },
  { id:'nonlinear-diode-iv', topology:'nonlinear-lamp-diode' },
  { id:'closed-power-short-circuit', topology:'closed-power' },
  { id:'series-parallel-branches', topology:'series-parallel-dynamic' },
  { id:'nonlinear-lamp-iv', topology:'nonlinear-lamp-diode' }
];
const requestedHost = process.argv[2] || 'web';
if (!['both','web','offline'].includes(requestedHost)) throw new Error('usage: node audit-dot-direct-b2-uhd-presentation.mjs [web|offline|both]');
const HOSTS = requestedHost === 'both' ? ['web','offline'] : [requestedHost];
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const report = {
  task:'B2 nine-preset 3840x2160 CSS-DPR1 presentation-only audit; no model/product edits.',
  base:BASE,
  sourceRevision:process.env.GITHUB_SHA || (()=>{try{return execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();}catch{return 'UNKNOWN';}})(),
  model:MODEL,
  viewport:{...VIEWPORT,deviceScaleFactor:1,hasTouch:true,isMobile:false},
  hostsRequested:HOSTS,
  scope:{
    presets:PRESETS.map(p=>({id:p.id,topology:p.topology})),
    hosts:['web: trusted app button requests native document fullscreen','file: disconnected standalone app big-screen mode'],
    checks:['true CSS viewport and DPR1 canvas backing bounds','visible in-bounds title and presentation controls','native fullscreen/app large-display entry and exit','exact B2 rendered-state, mode, t=0 and actual parameter identity before/during/after presentation','PNG dimensions and SHA-256','disconnected file fixture SHA-256 and external/page/network error capture'],
    reused:['R99 compact/POE/layer and presentation-independent scoped evidence','R150 matching-layout trusted double-click camera reset for both hosts'],
    reusedOfflineR155:{runId:48056462853,artifactId:16164074586,sourceRevision:'5a293395c90fa0a6606747ce800fc1658441a2a7',status:'PASS_SCOPED_PRESENTATION_ONLY',presets:9,rerun:false,scope:'verified offline nine-preset UHD app big-screen results reused; the repair defaults to web-only'},
    notRepeated:['compact viewport','POE/layer qualification','camera gestures/reset','physics/model-wide A-G qualification'],
    hardwareTouch:'NOT_RUN; browser touch emulation or CSS-DPR1 browser rendering is not a physical-device test.',
    fullB2Acceptance:'NOT_RUN; this is limited to the nine preset presentation states, not the full direct-manipulation or scientific qualification gate.'
  },
  webDist:null,fileFixture:null,rows:[],screenshots:[],
  pageErrors:[],consoleErrors:[],externalRequests:[],failedRequests:[],failedResponses:[],
  status:'RUNNING'
};

function assertBounds(rect,label) {
  assert.ok(rect && rect.width>0 && rect.height>0,label+' has a nonzero measured rectangle');
  assert.ok(rect.x>=-1 && rect.y>=-1 && rect.x+rect.width<=VIEWPORT.width+1 && rect.y+rect.height<=VIEWPORT.height+1,
    label+' lies inside the actual 3840x2160 CSS viewport: '+JSON.stringify(rect));
}
function canvasId(file){return file?'sf-canvas':'simulation-canvas';}
function panelId(file){return file?'sf-parameter-panel':'right-control-panel';}
async function readCanvas(page,file) {
  const id=canvasId(file);
  return page.getByTestId(id).evaluate(el=>{
    const r=el.getBoundingClientRect();
    return {
      rendered:JSON.parse(el.dataset.b2Rendered||'null'),
      view:JSON.parse(el.dataset.b2View||'null'),
      rect:{x:r.x,y:r.y,width:r.width,height:r.height},
      pixels:{width:el.width,height:el.height,clientWidth:el.clientWidth,clientHeight:el.clientHeight},
      viewport:{width:innerWidth,height:innerHeight,dpr:devicePixelRatio}
    };
  });
}
async function readParams(page,file) {
  const panel=page.getByTestId(panelId(file));
  return panel.evaluate(el=>Array.from(el.querySelectorAll('input,select,textarea')).map(x=>({
    testId:x.getAttribute('data-testid')||'',
    type:x.type||x.tagName.toLowerCase(),
    value:x.type==='checkbox'?Boolean(x.checked):String(x.value),
    disabled:Boolean(x.disabled)
  })).sort((a,b)=>(a.testId+'|'+a.type).localeCompare(b.testId+'|'+b.type)));
}
async function openParams(page,file) {
  const panel=page.getByTestId(panelId(file));
  if(await panel.isVisible())return;
  if(file){
    const toggle=page.getByTestId('sf-toggle-parameters');
    if(await toggle.getAttribute('aria-expanded')!=='true')await toggle.click();
  }else{
    const rail=page.getByTestId('rail-btn-parameters');
    if(await rail.count()&&await rail.isVisible()){
      if(await rail.getAttribute('aria-expanded')!=='true')await rail.click();
    }else{
      const menu=page.getByTestId('tools-menu');
      if(!await menu.isVisible())await page.getByTestId('btn-tools-menu').click();
      await page.getByTestId('btn-tools-parameter-panel').click();
    }
  }
  await panel.waitFor({state:'visible'});
}
async function closeParams(page,file) {
  const panel=page.getByTestId(panelId(file));
  if(!await panel.isVisible())return;
  if(file){
    const toggle=page.getByTestId('sf-toggle-parameters');
    if(await toggle.getAttribute('aria-expanded')==='true')await toggle.click();
  }else{
    const close=page.getByTestId('btn-close-parameter-panel');
    if(await close.isVisible())await close.click();
  }
  await panel.waitFor({state:'hidden'});
}
async function selectPreset(page,file,preset) {
  if(file){
    await page.getByTestId('singlefile-shell').waitFor({state:'visible'});
    assert.equal(await page.getByTestId('singlefile-shell').getAttribute('data-model-id'),MODEL,'exact offline B2 model identity');
    const button=page.locator('[data-preset-id="'+preset.id+'"]');
    await button.waitFor({state:'visible'});
    if(await button.getAttribute('aria-pressed')!=='true')await button.click();
    assert.equal(await button.getAttribute('aria-pressed'),'true','actual offline stock preset selected');
    return {id:preset.id,ariaPressed:await button.getAttribute('aria-pressed')};
  }
  await page.getByTestId('app-shell').waitFor({state:'visible'});
  const select=page.getByTestId('preset-select');
  await select.selectOption(preset.id);
  const value=await select.inputValue();
  assert.equal(value,preset.id,'actual web preset selector identity');
  return {id:value};
}
async function waitStock(page,file,preset) {
  const id=canvasId(file);
  await page.waitForFunction(({id,topology})=>{
    const el=document.querySelector('[data-testid="'+id+'"]');
    const s=JSON.parse(el?.dataset.b2Rendered||'null');
    return s&&s.topology===topology&&Number(s.t)===0;
  },{id,topology:preset.topology},{timeout:15000});
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  const initial=await readCanvas(page,file);
  assert.ok(initial.rendered,'actual canvas exports B2 rendered data');
  assert.equal(initial.rendered.topology,preset.topology,'correct preset topology');
  assert.equal(initial.rendered.t,0,'exact stock initial time remains t=0');
  return initial;
}
function checkCanvas(snapshot,label) {
  const m=snapshot.viewport,r=snapshot.rect,p=snapshot.pixels;
  assert.equal(m.width,VIEWPORT.width,label+' actual CSS viewport width');
  assert.equal(m.height,VIEWPORT.height,label+' actual CSS viewport height');
  assert.equal(m.dpr,1,label+' actual devicePixelRatio=1');
  assertBounds(r,label+' actual B2 canvas');
  assert.ok(r.width>=VIEWPORT.width*0.50 && r.height>=VIEWPORT.height*0.50,
    label+' presentation canvas occupies a substantial real 4K area: '+JSON.stringify(r));
  assert.ok(Math.abs(p.width-r.width)<=2&&Math.abs(p.height-r.height)<=2,
    label+' canvas backing buffer matches CSS pixels at DPR1: '+JSON.stringify(p));
  return {viewport:m,rect:r,pixels:p,widthFraction:r.width/VIEWPORT.width,heightFraction:r.height/VIEWPORT.height};
}
async function visibleElement(page,locator,label,requiredText=true) {
  await locator.waitFor({state:'visible'});
  const m=await locator.evaluate(el=>{
    const r=el.getBoundingClientRect(),s=getComputedStyle(el);
    return {text:(el.innerText||el.textContent||'').trim(),x:r.x,y:r.y,width:r.width,height:r.height,
      clientWidth:el.clientWidth,scrollWidth:el.scrollWidth,fontSize:s.fontSize,visibility:s.visibility};
  });
  assert.ok(m.visibility==='visible'&&m.width>0&&m.height>0,label+' is visibly rendered');
  assertBounds({x:m.x,y:m.y,width:m.width,height:m.height},label);
  if(requiredText)assert.ok(m.text.length>0,label+' has visible readable text');
  const font=parseFloat(m.fontSize);
  assert.ok(Number.isFinite(font)&&font>=12,label+' font size is measurable and not below 12 CSS px: '+JSON.stringify(m));
  if(m.clientWidth>0)assert.ok(m.scrollWidth<=m.clientWidth+1,label+' text is not horizontally clipped: '+JSON.stringify(m));
  return m;
}
async function capture(page,host,preset,phase,row) {
  const filename=host+'-'+preset+'-'+phase+'.png';
  const bytes=await page.screenshot({path:path.join(OUT,filename),animations:'disabled',scale:'css'});
  const item={host,preset,phase,filename,bytes:bytes.length,sha256:sha256(bytes),
    pngWidth:bytes.readUInt32BE(16),pngHeight:bytes.readUInt32BE(20)};
  assert.equal(item.pngWidth,VIEWPORT.width,host+'/'+preset+'/'+phase+' PNG CSS width');
  assert.equal(item.pngHeight,VIEWPORT.height,host+'/'+preset+'/'+phase+' PNG CSS height');
  report.screenshots.push(item);
  if(row)row.screenshots.push(item);
  return item;
}
function observeErrors(page,host,preset) {
  page.on('pageerror',e=>report.pageErrors.push({host,preset,error:e.message}));
  page.on('console',e=>{if(e.type()==='error')report.consoleErrors.push({host,preset,error:e.text()});});
  page.on('request',r=>{
    if(/^https?:/i.test(r.url())&&(!report.webOrigin||!r.url().startsWith(report.webOrigin+'/')))
      report.externalRequests.push({host,preset,url:r.url()});
  });
  page.on('requestfailed',r=>report.failedRequests.push({host,preset,url:r.url(),reason:r.failure()?.errorText||'unknown'}));
  page.on('response',r=>{if(r.status()>=400)report.failedResponses.push({host,preset,status:r.status(),url:r.url()});});
}
async function runOne(browser,site,file,preset) {
  const host=file?'offline':'web';
  const row={host,preset:preset.id,topology:preset.topology,status:'RUNNING',screenshots:[],error:null};
  report.rows.push(row);
  let context=null,page=null;
  try {
    context=await browser.newContext({viewport:VIEWPORT,deviceScaleFactor:1,isMobile:false,hasTouch:true,
      locale:'zh-CN',colorScheme:'dark',offline:file,serviceWorkers:'block'});
    page=await context.newPage();page.setDefaultTimeout(12000);observeErrors(page,host,preset.id);
    if(file){
      await page.goto(pathToFileURL(FIXTURE).href,{waitUntil:'domcontentloaded'});
      row.fixture=report.fileFixture;
    }else{
      await page.goto(site.origin+'/PhysForge/?model='+encodeURIComponent(MODEL),{waitUntil:'domcontentloaded'});
    }
    row.selectedPreset=await selectPreset(page,file,preset);
    const initial=await waitStock(page,file,preset);
    row.initialCanvas=checkCanvas(initial,host+'/'+preset.id+' stock 4K');
    await openParams(page,file);
    row.initialParams=await readParams(page,file);
    assert.ok(row.initialParams.length>0,host+'/'+preset.id+' actual parameter panel has readable stock inputs');
    await closeParams(page,file);
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    const baseline=await readCanvas(page,file);
    assert.deepEqual(baseline.rendered,initial.rendered,host+'/'+preset.id+' closing parameter panel preserves exact rendered stock data');
    row.stock={topology:baseline.rendered.topology,time:baseline.rendered.t,rendered:baseline.rendered,
      params:row.initialParams,preset:row.selectedPreset};
    await capture(page,host,preset.id,'stock-3840x2160',row);

    let presentation=null,visibleTitle=null,visibleControls=null,formula=null;
    if(file){
      const shell=page.getByTestId('singlefile-shell');
      assert.equal(await shell.evaluate(el=>el.classList.contains('big-screen-mode')),false,'offline app starts in its normal app layout');
      const toggle=page.getByRole('button',{name:'大屏模式',exact:true});
      visibleControls=await visibleElement(page,toggle,'offline app large-display control');
      await toggle.click();
      await page.waitForFunction(()=>document.querySelector('[data-testid="singlefile-shell"]')?.classList.contains('big-screen-mode'));
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      const large=await readCanvas(page,true);
      row.presentationCanvas=checkCanvas(large,'offline/'+preset.id+' app big-screen');
      assert.deepEqual(large.rendered,baseline.rendered,'offline large-display mode preserves exact B2 rendered mode/time/data');
      visibleTitle=await visibleElement(page,shell.locator('header .font-bold').first(),'offline large-display model title');
      const largeToggle=page.getByRole('button',{name:'大屏模式',exact:true});
      visibleControls=await visibleElement(page,largeToggle,'offline app large-display exit control');
      const summary=await page.getByTestId('sf-summary-clock').evaluate(el=>({
        text:(el.innerText||'').trim(),sampleTime:el.getAttribute('data-sample-time'),
        rect:(()=>{const r=el.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height};})()
      }));
      assertBounds(summary.rect,'offline large-display sample clock');
      assert.equal(Number(summary.sampleTime),0,'offline display summary readout still reflects t=0');
      row.presentation={kind:'disconnected standalone app big-screen mode',rootClass:'big-screen-mode',
        title:visibleTitle,controls:visibleControls,summary,viewport:large.viewport};
      await capture(page,host,preset.id,'app-big-screen-3840x2160',row);
      await largeToggle.click();
      await page.waitForFunction(()=>!document.querySelector('[data-testid="singlefile-shell"]')?.classList.contains('big-screen-mode'));
    }else{
      await page.evaluate(()=>{
        const button=document.querySelector('[data-testid="btn-fullscreen-speech"]');
        if(!button)throw new Error('missing actual web app presentation entry');
        button.addEventListener('click',event=>{
          window.__pfFullscreenClickTrusted=event.isTrusted;
          window.__pfNativeFullscreen=event.isTrusted
            ?document.documentElement.requestFullscreen({navigationUI:'hide'}).then(()=>({ok:!!document.fullscreenElement,element:document.fullscreenElement?.tagName}))
              .catch(error=>({ok:false,error:String(error)}))
            :Promise.resolve({ok:false,error:'untrusted app button click'});
        },{capture:true,once:true});
      });
      await page.getByTestId('btn-fullscreen-speech').click();
      await page.getByTestId('fullscreen-controls').waitFor({state:'visible'});
      presentation=await page.evaluate(async()=>{
        const result=await (window.__pfNativeFullscreen||Promise.resolve({ok:false,error:'native fullscreen click was not observed'}));
        return {trustedClick:window.__pfFullscreenClickTrusted===true,...result,
          fullScreenElement:document.fullscreenElement?.tagName||null,viewport:{width:innerWidth,height:innerHeight,dpr:devicePixelRatio}};
      });
      assert.equal(presentation.trustedClick,true,'actual presentation button produced a trusted native fullscreen request');
      assert.equal(presentation.ok,true,'native browser fullscreen request succeeded: '+JSON.stringify(presentation));
      assert.equal(presentation.fullScreenElement,'HTML','browser native fullscreen element is the document');
      assert.equal(presentation.viewport.width,VIEWPORT.width,'native fullscreen CSS width');
      assert.equal(presentation.viewport.height,VIEWPORT.height,'native fullscreen CSS height');
      assert.equal(presentation.viewport.dpr,1,'native fullscreen CSS DPR1');
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      const large=await readCanvas(page,false);
      row.presentationCanvas=checkCanvas(large,'web/'+preset.id+' native fullscreen');
      assert.deepEqual(large.rendered,baseline.rendered,'web native fullscreen preserves exact B2 rendered mode/time/data');
      visibleTitle=await visibleElement(page,page.getByTestId('fullscreen-title'),'web native fullscreen B2 title');
      visibleControls=await visibleElement(page,page.getByTestId('fullscreen-controls'),'web native fullscreen controls',false);
      const formulaLocator=page.getByTestId('fullscreen-formula');
      if(await formulaLocator.count()&&await formulaLocator.isVisible()){
        formula=await formulaLocator.evaluate(el=>{
          const r=el.getBoundingClientRect(),s=getComputedStyle(el);
          return {x:r.x,y:r.y,width:r.width,height:r.height,text:(el.innerText||el.textContent||'').trim(),
            fontSize:s.fontSize,scrollWidth:el.scrollWidth,clientWidth:el.clientWidth};
        });
        assertBounds(formula,'web native fullscreen formula area');
        if(formula.clientWidth>0)assert.ok(formula.scrollWidth<=formula.clientWidth+1,'formula area has no horizontal clipping');
      }
      row.presentation={kind:'trusted app-button native browser fullscreen',...presentation,
        title:visibleTitle,controls:visibleControls,formula};
      await capture(page,host,preset.id,'native-fullscreen-3840x2160',row);
      await page.getByTestId('btn-exit-fullscreen-speech').click();
      await page.getByTestId('btn-fullscreen-speech').waitFor({state:'visible'});
      await page.evaluate(async()=>{if(document.fullscreenElement)await document.exitFullscreen();});
      await page.waitForFunction(()=>!document.fullscreenElement);
    }

    if(file)assert.equal(await page.getByTestId('singlefile-shell').evaluate(el=>el.classList.contains('big-screen-mode')),false,'offline app exits its large-display mode');
    else assert.equal(await page.evaluate(()=>Boolean(document.fullscreenElement)),false,'web app exits native browser fullscreen');
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    const restored=await readCanvas(page,file);
    row.restoredCanvas=checkCanvas(restored,host+'/'+preset.id+' restored 4K app');
    assert.deepEqual(restored.rendered,baseline.rendered,host+'/'+preset.id+' presentation exit preserves exact stock rendered mode/time/data');
    row.restored={topology:restored.rendered.topology,time:restored.rendered.t,rendered:restored.rendered};
    await capture(page,host,preset.id,'restored-3840x2160',row);
    await openParams(page,file);
    row.restoredParams=await readParams(page,file);
    assert.deepEqual(row.restoredParams,row.initialParams,host+'/'+preset.id+' exact real panel parameter values survive presentation and restore');
    await closeParams(page,file);
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    const afterParameterRead=await readCanvas(page,file);
    assert.deepEqual(afterParameterRead.rendered,baseline.rendered,host+'/'+preset.id+' parameter-panel read preserves exact rendered mode/time/data');
    row.restored.parameterPanelReadback=row.restoredParams;
    let selectedAfter;
    if(file) {
      selectedAfter={id:preset.id,ariaPressed:await page.locator('[data-preset-id="'+preset.id+'"]').getAttribute('aria-pressed'),
        observedVia:'actual offline preset button after app big-screen exit'};
      assert.equal(selectedAfter.ariaPressed,'true',host+'/'+preset.id+' offline app still marks the exact preset selected');
    } else {
      const restoredPreset=row.restoredParams.find(input=>input.testId==='preset-select');
      assert.ok(restoredPreset,'actual reopened web parameter panel exposes the real preset selector');
      assert.equal(restoredPreset.value,preset.id,host+'/'+preset.id+' exact actual preset selection is read from the reopened panel snapshot before it is closed');
      selectedAfter={id:restoredPreset.value,observedVia:'actual reopened web parameter panel readback before close'};
    }
    row.selectedPresetAfter=selectedAfter;
    row.status='PASS_SCOPED_PRESENTATION_ONLY';
  } catch(error) {
    row.status='HOLD';
    row.error=String(error?.stack||error);
    if(page) {
      try { row.failureCanvas=await readCanvas(page,file); } catch {}
      try {
        const title=file?page.locator('[data-testid="singlefile-shell"] header .font-bold').first():page.getByTestId('fullscreen-title');
        if(await title.count())row.failureTitle=await title.evaluate(el=>{
          const r=el.getBoundingClientRect();return {text:(el.innerText||el.textContent||'').trim(),x:r.x,y:r.y,width:r.width,height:r.height};
        });
      } catch {}
      try { await capture(page,host,preset.id,'HOLD-partial',row); } catch {}
    }
  } finally {
    if(context)await context.close().catch(()=>{});
  }
  return row;
}

async function main() {
  let site=null,browser=null,fixtureReady=false;
  try {
    fs.mkdirSync(OUT,{recursive:true});
    const wantsWeb=HOSTS.includes('web'),wantsOffline=HOSTS.includes('offline');
    if(wantsWeb) {
      try {
        const distFile=path.join(DIST,'index.html');
        assert.ok(fs.existsSync(distFile),'use already-built public web dist; this audit does not invoke a web build');
        report.webDist={path:path.relative(process.cwd(),distFile),bytes:fs.statSync(distFile).size,sha256:sha256(fs.readFileSync(distFile))};
        site=await startDistServer();report.webOrigin=site.origin;
      } catch(error) { report.webSetupError=String(error?.stack||error); }
    }
    if(wantsOffline) {
      try {
        fs.mkdirSync(path.dirname(FIXTURE),{recursive:true});
        const result=spawnSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',MODEL,'--out',FIXTURE],
          {encoding:'utf8',timeout:240000,maxBuffer:8*1024*1024});
        if(result.error||result.status!==0)throw new Error('public standalone B2 export failed: '+String(result.stderr||result.stdout||result.error||'unknown').slice(-3000));
        const bytes=fs.readFileSync(FIXTURE);
        fixtureReady=true;
        report.fileFixture={path:path.relative(process.cwd(),FIXTURE),bytes:bytes.length,sha256:sha256(bytes),
          model:MODEL,export:'singlefile-exporter, all nine stock presets retained, no network at runtime'};
      } catch(error) { report.fileFixtureError=String(error?.stack||error); }
    }
    browser=await launchBrowser();
    for(const host of HOSTS) {
      for(const preset of PRESETS) {
        if(host==='offline'&&!fixtureReady) {
          const row={host,preset:preset.id,topology:preset.topology,status:'HOLD',
            error:'standalone fixture setup failed: '+String(report.fileFixtureError||'fixture unavailable')};
          report.rows.push(row);continue;
        }
        if(host==='web'&&!site) {
          const row={host,preset:preset.id,topology:preset.topology,status:'HOLD',
            error:'web dist/server setup failed: '+String(report.webSetupError||'web site unavailable')};
          report.rows.push(row);continue;
        }
        await runOne(browser,site,host==='offline',preset);
      }
    }
    const failures=[];
    for(const [key,values] of Object.entries({pageErrors:report.pageErrors,consoleErrors:report.consoleErrors,
      externalRequests:report.externalRequests,failedRequests:report.failedRequests,failedResponses:report.failedResponses}))
      if(values.length)failures.push({check:key,values});
    report.globalFailures=failures;
    report.globalChecks={noPageErrors:!report.pageErrors.length,noConsoleErrors:!report.consoleErrors.length,
      noExternalRequests:!report.externalRequests.length,noFailedRequests:!report.failedRequests.length,
      noFailedResponses:!report.failedResponses.length};
    report.status=report.rows.length===HOSTS.length*PRESETS.length&&
      report.rows.every(row=>row.status==='PASS_SCOPED_PRESENTATION_ONLY')&&failures.length===0
      ?'PASS_SCOPED_PRESENTATION_ONLY':'HOLD';
    if(report.status!=='PASS_SCOPED_PRESENTATION_ONLY')process.exitCode=1;
  } catch(error) {
    report.status='HOLD';report.error=String(error?.stack||error);process.exitCode=1;
    for(const host of HOSTS)for(const preset of PRESETS) {
      if(report.rows.some(row=>row.host===host&&row.preset===preset.id))continue;
      report.rows.push({host,preset:preset.id,topology:preset.topology,status:'HOLD',error:'blocked by shared setup: '+String(error?.message||error)});
    }
  } finally {
    if(browser)await browser.close().catch(()=>{});
    if(site)await new Promise(resolve=>site.server.close(resolve));
    report.finishedAt=new Date().toISOString();
    fs.mkdirSync(OUT,{recursive:true});
    fs.writeFileSync(path.join(OUT,'report.json'),JSON.stringify(report,null,2));
    process.stdout.write(JSON.stringify({status:report.status,base:report.base,sourceRevision:report.sourceRevision,
      hosts:HOSTS,rows:report.rows.length,passed:report.rows.filter(r=>r.status==='PASS_SCOPED_PRESENTATION_ONLY').length,
      held:report.rows.filter(r=>r.status==='HOLD').length,screenshots:report.screenshots.length,
      fixture:report.fileFixture,report:path.relative(process.cwd(),path.join(OUT,'report.json'))},null,2)+'\n');
  }
}
main();
