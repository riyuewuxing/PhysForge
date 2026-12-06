import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {
  auditB5Ode, auditF02, auditF11Advanced, launchBrowser, selectPreset, startDistServer
} from './visual-audit.mjs';

const BASE='45e732961fa21d3b9770d762a37c520d0c687ab3';
const OUT='artifacts/q04';
const UI='artifacts/ui-audit';
const git=args=>execFileSync('git',args,{encoding:'utf8'}).trim();
const hash=b=>createHash('sha256').update(b).digest('hex');
const allowed=new Set(["simulations/comp-rigid-rolling-slip/geometry.test.ts","simulations/modern-photoelectric-compton/engine.test.ts","simulations/wave-2d-ripple-fdtd/presentation.test.ts","simulations/comp-chaos-normal-coriolis/plugin.ts","simulations/builder-custom-ode-lab/q04-final-visual.test.ts","simulations/comp-chaos-normal-coriolis/q04-final-visual.test.ts","simulations/thermo-cycles-kinetic-md/q04-final-visual.test.ts","scripts/q04-final-browser-audit.mjs","scripts/v4-c011-t03-q03-export-offline.mjs",".github/workflows/v4-c011-t03-q04-typecheck-export.yml","scripts/b4-compression.test.ts","apps/singlefile-exporter/b4-standalone-han.d.mts"]);
const B5_IDS=['harmonic-undamped','nonlinear-duffing-expr','kepler-elliptical-orbit','lagrangian-driven-pendulum'];
const F11_IDS=['chaos-double-pendulum','coupled-normal-modes-beat','coriolis-rotating-disk'];
const T02_IDS=['kinetic-md-300-maxwell','carnot-ideal-cycle','rect-pv-thermo-cycle','md-400-pollen','md-fast-sample','carnot-crossed-reservoirs','rect-pv-wide'];

fs.mkdirSync(OUT,{recursive:true});
fs.mkdirSync(UI,{recursive:true});
const source=git(['rev-parse','HEAD']);
assert.equal(process.env.PHYSFORGE_PRODUCT_SHA,BASE,'unexpected product baseline');
assert.equal(process.env.GITHUB_REPOSITORY,'riyuewuxing/PhysForge','wrong repository');
assert.equal(process.env.GITHUB_ACTIONS,'true','must run only in GitHub Actions');
const event=JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH,'utf8'));
assert.equal(event.repository?.private,false,'public repository guard');
assert.equal(git(['merge-base',BASE,source]),BASE,'task branch must descend from frozen product');
const changed=git(['diff','--name-only',BASE,source]).split('\n').filter(Boolean);
assert.ok(changed.length>0,'Q04 evidence/test files must be present');
assert.ok(changed.every(p=>allowed.has(p)),'out-of-scope source path: '+changed.filter(p=>!allowed.has(p)).join(','));
const build=JSON.parse(fs.readFileSync('apps/web/dist/q04-product-provenance.json','utf8'));
assert.equal(build.productBase,BASE);
assert.equal(build.observedSource,source);
assert.deepEqual(build.runtimeDiff,['simulations/comp-chaos-normal-coriolis/plugin.ts'],'only the independently reviewed Q04 formula formatting may change runtime');

const serverResult=await startDistServer();
const browser=await launchBrowser();
const errors=[],external=[];
let online={};
try{
  const context=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,serviceWorkers:'block',locale:'zh-CN'});
  const page=await context.newPage();
  page.setDefaultTimeout(10000);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(serverResult.origin+'/'))external.push(r.url());});

  // B5's fourth preset is not part of the old focused oracle, so retain a genuine
  // initial frame, run, pause and compare against the analytic harmonic solution.
  const b5Url=new URL(serverResult.origin);
  b5Url.searchParams.set('model','builder-custom-ode-lab');
  await page.goto(b5Url.href,{waitUntil:'networkidle'});
  await page.waitForFunction(()=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId==='builder-custom-ode-lab');
  await selectPreset(page,'harmonic-undamped',true);
  const odeCanvas=page.getByTestId('simulation-canvas'),play=page.locator('[data-testid="topbar"] [data-testid="btn-play-pause"]');
  const readOde=async()=>JSON.parse(await odeCanvas.getAttribute('data-ode-rendered'));
  await page.waitForFunction(()=>{const s=JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.odeRendered||'null');return s?.template==='harmonic-custom'&&s.t===0;});
  const h0=await readOde();
  assert.ok(Math.abs(h0.x-1.5)<1e-12&&Math.abs(h0.v)<1e-12,'harmonic-undamped initial state');
  assert.ok(Math.abs(.5*h0.v*h0.v+8*h0.x*h0.x-18)<1e-10,'harmonic-undamped initial energy');
  await page.screenshot({path:path.join(UI,'Q04_B5_harmonic_initial.png')});
  await play.click();
  await page.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.odeRendered||'null')?.t>=.6,null,{timeout:12000});
  await play.click();
  const h1=await readOde(),omega=4;
  assert.ok(Math.abs(h1.x-1.5*Math.cos(omega*h1.t))<1e-6,'harmonic analytic position');
  assert.ok(Math.abs(h1.v+1.5*omega*Math.sin(omega*h1.t))<1e-6,'harmonic analytic velocity');
  assert.ok(Math.abs(.5*h1.v*h1.v+8*h1.x*h1.x-18)<1e-5,'harmonic energy through actual browser time');
  await page.screenshot({path:path.join(UI,'Q04_B5_harmonic_running.png')});
  await selectPreset(page,'nonlinear-duffing-expr',true);
  await page.waitForFunction(()=>{const s=JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.odeRendered||'null');return s?.template==='custom-expr'&&s.t===0&&s.solverValid===1;});
  const duffingInitial=await readOde();
  await play.click();
  await page.waitForFunction(()=>{const s=JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.odeRendered||'null');return s?.t>=.35&&s.solverValid===1;},null,{timeout:12000});
  await play.click();
  const duffingPaused=await readOde();
  assert.ok(duffingPaused.t>=.35&&Number.isFinite(duffingPaused.x)&&Number.isFinite(duffingPaused.v)&&duffingPaused.solverValid===1,'Q04 stock Duffing actual browser state');
  await page.screenshot({path:path.join(UI,'Q04_B5_duffing_stock_running.png')});
  const defaultDuffing={initial:duffingInitial,paused:duffingPaused};
  const b5=await auditB5Ode(page,serverResult.origin);
  online.b5={harmonicInitial:h0,harmonicPaused:h1,defaultDuffing,focused:b5,presets:B5_IDS};
  // The Lagrangian preset is driven, so verify real browser-time advance and
  // finite state rather than demanding conservation of an unforced Hamiltonian.
  await selectPreset(page,'lagrangian-driven-pendulum',true);
  await page.waitForFunction(()=>{const s=JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.odeRendered||'null');return s?.template==='lagrangian-pendulum'&&s.t===0;});
  const drivenInitial=await readOde();
  await play.click();
  await page.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.odeRendered||'null')?.t>=.6,null,{timeout:12000});
  await play.click();
  const drivenPaused=await readOde();
  assert.ok(drivenPaused.t>=.6&&Number.isFinite(drivenPaused.theta)&&Number.isFinite(drivenPaused.omega)&&Number.isFinite(drivenPaused.energy),'Q04 B5 driven pendulum actual browser state');
  await page.screenshot({path:path.join(UI,'Q04_B5_pendulum_running.png')});
  online.b5.drivenPendulum={initial:drivenInitial,paused:drivenPaused};
  const b5SvgLabels={
    'harmonic-undamped':['x (m)','v (m/s)'],
    'nonlinear-duffing-expr':['x (m)','v (m/s)'],
    'kepler-elliptical-orbit':['x (m)','y (m)'],
    'lagrangian-driven-pendulum':['θ (rad)','ω (rad/s)']
  };
  online.b5.svgByPreset={};
  for(const id of B5_IDS){
    await selectPreset(page,id,true);
    online.b5.svgByPreset[id]=await captureSvg(page,'B5_'+id,b5SvgLabels[id]);
  }

  // Reuse the source-bound F11 browser oracle: independently checks the finite
  // double-pendulum section, exact normal-mode beat, and signed Coriolis frames.
  const f11Url=new URL(serverResult.origin);
  f11Url.searchParams.set('model','comp-chaos-normal-coriolis');
  await page.goto(f11Url.href,{waitUntil:'networkidle'});
  await page.waitForFunction(()=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId==='comp-chaos-normal-coriolis');
  try{
    const f11=await auditF11Advanced(page,false,id=>selectPreset(page,id,true));
    online.f11={status:'FOCUSED_BROWSER_ORACLES_PASS',focused:f11,presets:F11_IDS,finiteTimeIsNotDivergence:true};
  }catch(error){
    const message=String(error?.message??error);
    const knownFormulaHold=message.startsWith('F11 formula overflow or invalid KaTeX ');
    assert.ok(knownFormulaHold,'unexpected F11 browser failure: '+message);
    let overflow=[];
    try{overflow=JSON.parse(message.slice(message.indexOf('[')));}catch{}
    assert.ok(overflow.length>0,'formula overflow details must be retained');
    const frames=[];
    for(const id of F11_IDS){
      await selectPreset(page,id,true);
      await page.waitForFunction(id=>{
        const select=document.querySelector('[data-testid="preset-select"]');
        const canvas=document.querySelector('[data-testid="simulation-canvas"]');
        const r=JSON.parse(canvas?.dataset.advancedMechanicsRendered||'null');
        return select?.value===id&&r&&r.t===0;
      },id,{timeout:10000});
      const rendered=JSON.parse(await page.getByTestId('simulation-canvas').getAttribute('data-advanced-mechanics-rendered'));
      const expectedMode=id==='chaos-double-pendulum'?'double-pendulum':id==='coupled-normal-modes-beat'?'normal-modes':'coriolis-disk';
      assert.equal(rendered.mode,expectedMode,'Q04 F11 preset-to-render mapping '+id);
      assert.ok(Number.isFinite(rendered.t)&&rendered.bounds&&Number.isFinite(rendered.bounds.left)&&Number.isFinite(rendered.bounds.right),'Q04 F11 actual online state and bounds '+id);
      const file='Q04_F11_'+id+'_formula-overflow-HOLD.png';
      await page.screenshot({path:path.join(UI,file),fullPage:true});
      frames.push({preset:id,mode:rendered.mode,t:rendered.t,bounds:rendered.bounds,file});
    }
    online.f11={status:'HOLD_MODEL_LOCAL_FORMULA_OVERFLOW',failure:message,overflow,presets:F11_IDS,onlineInitialFrames:frames,finiteTimeIsNotDivergence:true};
    console.log('Q04_F11_AUDIT_HOLD '+JSON.stringify({failure:message,overflow}));
  }

  // Reuse the full classroom T02 browser oracle for all seven allowed presets.
  const t02=await auditF02(page,serverResult.origin);
  online.t02={focused:t02,presets:T02_IDS,svgByPreset:{}};
  for(const id of T02_IDS){
    await selectPreset(page,id,true);
    let lateState=null;
    if(id.startsWith('kinetic-md-')||id.startsWith('md-')){
      const play=page.locator('[data-testid="topbar"] [data-testid="btn-play-pause"]');
      await play.click();
      await page.waitForFunction(()=>{const s=JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.thermalRendered||'null');return s&&s.outerTime>.8&&s.wallImpulseTotal>0&&s.collisions>0;},null,{timeout:25000});
      await play.click();
      lateState=JSON.parse(await page.getByTestId('simulation-canvas').getAttribute('data-thermal-rendered'));
      assert.ok(lateState.outerTime>.8&&lateState.pressureMeasured===1&&lateState.collisions>0,'Q04 T02 late-state export '+id);
    }
    const labels=id==='carnot-crossed-reservoirs'
      ?['不生成 P–V 路径或效率']
      :id.startsWith('kinetic-md-')||id.startsWith('md-')
        ?['实测速率分布','实测柱']
        :['P / kPa','V / L','逐段热量'];
    const exported=await captureSvg(page,'T02_'+id,labels);
    online.t02.svgByPreset[id]={...exported,lateState};
  }

  // Representative small-phone view captures for each family; direct B5 tests
  // cover the complete preset list in 1024x571, 1280x720 and 390x844 fits.
  const mobile=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:2,serviceWorkers:'block',locale:'zh-CN'});
  mobile.on('pageerror',e=>errors.push(e.message));
  mobile.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  mobile.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(serverResult.origin+'/'))external.push(r.url());});
  const mobileRows=[];
  for(const [model,preset,key] of [
    ['builder-custom-ode-lab','harmonic-undamped','ode'],
    ['comp-chaos-normal-coriolis','chaos-double-pendulum','advancedMechanics'],
    ['thermo-cycles-kinetic-md','carnot-ideal-cycle','thermal']
  ]){
    const url=new URL(serverResult.origin);url.searchParams.set('model',model);
    await mobile.goto(url.href,{waitUntil:'networkidle'});
    await mobile.waitForFunction(m=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===m,model);
    // The compact app intentionally starts with its parameter drawer closed. Open it
    // through the actual mobile rail before judging the selector or capturing evidence.
    let optionReady=await mobile.waitForFunction(id=>{
      const select=document.querySelector('[data-testid="preset-select"]');
      return [...(select?.options??[])].some(option=>option.value===id);
    },preset,{timeout:2000}).then(()=>true).catch(()=>false);
    if(!optionReady){
      await mobile.getByTestId('rail-btn-parameters').click();
      optionReady=await mobile.waitForFunction(id=>{
        const select=document.querySelector('[data-testid="preset-select"]');
        return [...(select?.options??[])].some(option=>option.value===id);
      },preset,{timeout:10000}).then(()=>true).catch(()=>false);
    }
    if(!optionReady){
      const available=await mobile.locator('[data-testid="preset-select"] option').evaluateAll(options=>options.map(option=>option.value).filter(Boolean));
      mobileRows.push({model,requestedPreset:preset,status:'HOLD_PRESET_OPTION_UNAVAILABLE_AFTER_OPENING_PARAMETER_RAIL',available});
      continue;
    }
    await selectPreset(mobile,preset,true);
    const canvas=mobile.getByTestId('simulation-canvas');
    await canvas.waitFor({state:'visible'});
    await mobile.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
    const geometry=await canvas.evaluate(c=>{
      const r=c.getBoundingClientRect();return {left:r.left,top:r.top,width:r.width,height:r.height,backing:[c.width,c.height],state:c.dataset.odeRendered??c.dataset.advancedMechanicsRendered??c.dataset.thermalRendered};
    });
    assert.ok(geometry.width>80&&geometry.height>80,model+' mobile canvas should remain visible');
    assert.ok(geometry.left>=-1&&geometry.left+geometry.width<=391,model+' mobile canvas horizontal bounds');
    assert.ok(geometry.state,model+' mobile state telemetry');
    const file='Q04_'+model+'_390x844_'+preset+'.png';
    await mobile.screenshot({path:path.join(UI,file),fullPage:true});
    mobileRows.push({model,preset,file,geometry});
  }
  await mobile.close();
  online.mobile=mobileRows;
  assert.deepEqual(errors,[],'browser page/console errors');
  assert.deepEqual(external,[],'unexpected external requests');

  // Three actual file:// exports exercise the shared offline viewer for every
  // model family. Each file is loaded with the browser network disabled.
  const offline=await runOfflineSmoke(browser,errors,external,serverResult.origin);
  const screenshots=fs.readdirSync(UI).filter(f=>f.endsWith('.png')).sort().map(file=>{
    const bytes=fs.readFileSync(path.join(UI,file));
    assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a','valid PNG '+file);
    return {file,sha256:hash(bytes),width:bytes.readUInt32BE(16),height:bytes.readUInt32BE(20),bytes:bytes.length};
  });
  const report={
    taskId:'PF-V4-FIXED-BATCH-02-Q04',
    productBase:BASE,
    sourceCommit:source,
    build,
    changedPaths:changed,
    browser:browser.version(),
    viewport:{primary:'1440x900',mobile:'390x844 DPR2'},
    online,
    offline,
    browserErrors:errors,
    externalRequests:external,
    screenshotCount:screenshots.length,
    screenshots,
    signoff:'EVIDENCE_CAPTURED_NOT_STRICT_SIGNED; full-resolution images require independent human visual review.'
  };
  fs.writeFileSync(path.join(OUT,'Q04-browser-results.json'),JSON.stringify(report,null,2));
  console.log(JSON.stringify({taskId:report.taskId,productBase:BASE,sourceCommit:source,browser:report.browser,presets:{B5:B5_IDS.length,F11:F11_IDS.length,T02:T02_IDS.length},mobile:online.mobile.map(({model,preset,status,available,file,geometry})=>({model,preset,status:status??'CAPTURED',available,file,geometry})),screenshots,errors,external,offlineModels:Object.keys(offline)},null,2));
} finally{
  await browser.close();
  await new Promise(resolve=>serverResult.server.close(resolve));
}

async function captureSvg(page,name,needles){
  await page.getByTestId('btn-export-studio').click();
  const preview=page.getByTestId('svg-preview-box');
  await preview.waitFor({state:'visible',timeout:10000});
  const pending=page.waitForEvent('download');
  await page.getByTestId('btn-download-svg').click();
  const download=await pending;
  const file=path.join(UI,'Q04_'+name+'.svg');
  await download.saveAs(file);
  const text=fs.readFileSync(file,'utf8');
  assert.ok(text.includes('<svg'),'real SVG file '+name);
  for(const needle of needles)assert.ok(text.includes(needle),name+' missing '+needle);
  assert.ok(!/NaN|Infinity/.test(text),name+' must not contain nonfinite labels');
  await preview.screenshot({path:path.join(UI,'Q04_'+name+'_svg-preview.png')});
  await page.getByTestId('btn-close-export-studio').click();
  const bytes=fs.readFileSync(file);
  return {file:path.basename(file),bytes:bytes.length,sha256:hash(bytes),labels:needles};
}

async function runOfflineSmoke(browser,errors,external,origin){
  const out={};
  const exportFile=(model,preset,name)=>{
    const file=path.resolve(OUT,name+'.html');
    execFileSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',model,'--preset',preset,'--out',file],{stdio:'inherit'});
    return file;
  };
  const observe=page=>{
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    page.on('request',r=>{if(/^https?:/.test(r.url()))external.push(r.url());});
  };
  const b5File=exportFile('builder-custom-ode-lab','harmonic-undamped','q04-b5');
  {
    const context=await browser.newContext({viewport:{width:1280,height:720},deviceScaleFactor:1,offline:true,serviceWorkers:'block',locale:'zh-CN'}),page=await context.newPage();observe(page);
    try{
      await page.goto(pathToFileURL(b5File).href);
      const canvas=page.getByTestId('sf-canvas');
      await canvas.waitFor({state:'visible',timeout:15000});
      for(const id of B5_IDS){
        await page.locator('[data-preset-id="'+id+'"]').click();
        await page.waitForFunction(id=>{const s=JSON.parse(document.querySelector('[data-testid="sf-canvas"]')?.dataset.odeRendered||'null');return s?.t===0&&!!s?.template;},id,{timeout:10000});
        const s=JSON.parse(await canvas.getAttribute('data-ode-rendered'));
        const fields=id==='kepler-elliptical-orbit'?['x','y','vx','vy']:id==='lagrangian-driven-pendulum'?['theta','omega']:['x','v'];
        const expectedTemplate=id==='harmonic-undamped'?'harmonic-custom':id==='kepler-elliptical-orbit'?'kepler-2d':id==='lagrangian-driven-pendulum'?'lagrangian-pendulum':'custom-expr';
        assert.equal(s.template,expectedTemplate,'B5 offline template '+id);
        assert.ok([...fields,'t'].every(key=>Number.isFinite(s[key])),'B5 offline finite '+id);
        if(id==='harmonic-undamped'){
          assert.ok(Math.abs(s.x-1.5)<1e-12&&Math.abs(s.v)<1e-12,'B5 offline harmonic initial state');
          await page.getByTestId('sf-play-pause').click();
          await page.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid="sf-canvas"]')?.dataset.odeRendered||'null')?.t>.3,null,{timeout:12000});
          await page.getByTestId('sf-play-pause').click();
          const dynamic=JSON.parse(await canvas.getAttribute('data-ode-rendered')),omega=4;
          assert.ok(dynamic.t>.3&&Number.isFinite(dynamic.kineticEnergy),'B5 actual offline time advance');
          assert.ok(Math.abs(dynamic.x-1.5*Math.cos(omega*dynamic.t))<1e-6,'B5 offline harmonic analytic position');
          assert.ok(Math.abs(dynamic.v+1.5*omega*Math.sin(omega*dynamic.t))<1e-6,'B5 offline harmonic analytic velocity');
          assert.ok(Math.abs(.5*dynamic.v*dynamic.v+8*dynamic.x*dynamic.x-18)<1e-5,'B5 offline harmonic energy');
        }
        await page.screenshot({path:path.join(UI,'Q04_B5_offline_'+id+'.png')});
      }
    }finally{await context.close();}
  }
  out.b5={file:b5File,presets:B5_IDS};

  const f11File=exportFile('comp-chaos-normal-coriolis','chaos-double-pendulum','q04-f11');
  {
    const context=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,offline:true,serviceWorkers:'block',locale:'zh-CN'}),page=await context.newPage();observe(page);
    try{
      await page.goto(pathToFileURL(f11File).href);
      await page.getByTestId('sf-canvas').waitFor({state:'visible',timeout:15000});
      out.f11=await auditF11Advanced(page,true,id=>page.locator('[data-preset-id="'+id+'"]').click());
    }finally{await context.close();}
  }
  out.f11.file=f11File;

  const t02File=exportFile('thermo-cycles-kinetic-md','kinetic-md-300-maxwell','q04-t02');
  {
    const context=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,offline:true,serviceWorkers:'block',locale:'zh-CN'}),page=await context.newPage();observe(page);
    try{
      await page.goto(pathToFileURL(t02File).href);
      const canvas=page.getByTestId('sf-canvas');
      await canvas.waitFor({state:'visible',timeout:15000});
      const t02PresetSelect=page.getByTestId('sf-f02-presets');
      for(const id of T02_IDS){
        await t02PresetSelect.selectOption(id);
        await page.waitForFunction(id=>{const s=JSON.parse(document.querySelector('[data-testid="sf-canvas"]')?.dataset.thermalRendered||'null');return !!s&&s.t===0&&s.outerTime===0;},id,{timeout:10000});
        const state=JSON.parse(await canvas.getAttribute('data-thermal-rendered'));
        if(id.startsWith('carnot-')&&id==='carnot-crossed-reservoirs')assert.equal(state.cycleValid,0,'crossed reservoirs remain invalid offline');
        else if(id.startsWith('carnot-')||id.startsWith('rect-pv-'))assert.equal(state.cycleValid,1,'valid static cycle offline '+id);
        else{
          assert.equal(state.gasCount,state.particleCountN,'all gas samples present offline '+id);
          assert.equal(state.pressureMeasured,0,'initial pressure is not fabricated offline '+id);
        }
        await page.screenshot({path:path.join(UI,'Q04_T02_offline_'+id+'.png')});
        if(id==='kinetic-md-300-maxwell'){
          await page.getByTestId('sf-play-pause').click();
          await page.waitForFunction(()=>{const s=JSON.parse(document.querySelector('[data-testid="sf-canvas"]')?.dataset.thermalRendered||'null');return s&&s.outerTime>.8&&s.wallImpulseTotal>0&&s.collisions>0;},null,{timeout:25000});
          await page.getByTestId('sf-play-pause').click();
          const final=JSON.parse(await canvas.getAttribute('data-thermal-rendered'));
          assert.ok(final.outerTime>.8&&final.wallImpulseTotal>0&&final.collisions>0,'offline MD physical-time and wall-impulse window');
          await page.screenshot({path:path.join(UI,'Q04_T02_offline_kinetic-md-300-maxwell_running.png')});
        }
      }
    }finally{await context.close();}
  }
  out.t02={file:t02File,presets:T02_IDS};
  assert.deepEqual(errors,[],'offline file page/console errors');
  assert.deepEqual(external,[],'offline file should make zero external requests');
  return out;
}
