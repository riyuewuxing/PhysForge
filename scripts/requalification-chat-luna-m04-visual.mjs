// V4 Chat Luna strict M04 visual, interaction, and event-motion qualification.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from './visual-audit.mjs';

const model='mech-projectile-coupling';
const cases=[
  {id:'flat-throw-onto-37deg',mode:'incline-flat',eventTime:.922719244658945,landed:1},
  {id:'semicircle-trough-hit',mode:'semicircle-trough',eventTime:.71088923960924,landed:1},
  {id:'oblique-safety-envelope',mode:'safety-envelope',eventTime:1.20784081965685,landed:1},
  {id:'oblique-escape-rim',mode:'semicircle-trough',eventTime:.5,landed:0}
];
const sizes=[[1280,720],[1920,1080],[2560,1440],[3840,2160]];
const themes=['chalkboard','projector'];
const out='artifacts/requalification-chat-luna-m04';
const dist='apps/web/dist';
const digest=b=>createHash('sha256').update(b).digest('hex');
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const build=JSON.parse(fs.readFileSync(path.join(dist,'t02-build-provenance.json'),'utf8'));
fs.mkdirSync(out,{recursive:true});

const {server,origin}=await startDistServer();
const rows=[],photos={},interactions=[],motion=[],pageErrors=[],consoleErrors=[],external=[];
const overlap=(a,b)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
let browser,matrixContext,motionContext,firstPlayAt=null;
const attach=page=>{
  page.on('pageerror',e=>pageErrors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')consoleErrors.push(m.text());});
  page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))external.push(r.url());});
};
const settle=page=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const setTheme=async(page,target)=>{
  if(await page.locator('html').getAttribute('data-theme')===target)return;
  await page.getByTestId('btn-tools-menu').click();
  await page.getByTestId('btn-theme').click();
  await page.waitForFunction(t=>document.documentElement.dataset.theme===t,target,{timeout:6000});
  if(await page.getByTestId('tools-menu').isVisible())await page.getByTestId('btn-tools-menu').click();
  await settle(page);
};
const canvasOf=page=>page.getByTestId('simulation-canvas');
const read=page=>canvasOf(page).evaluate(c=>JSON.parse(c.dataset.projectileRendered||'null'));
const readView=page=>canvasOf(page).evaluate(c=>JSON.parse(c.dataset.projectileViewport||'null'));
const shot=async(page,file)=>{
  const bytes=await page.screenshot({path:path.join(out,file)});
  photos[file]=digest(bytes);
  return file;
};
const waitCase=async(page,item)=>{
  await selectPreset(page,item.id,true);
  await page.waitForFunction(([id,mode])=>{
    const app=document.querySelector('[data-testid="app-shell"]');
    const state=JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.projectileRendered||'null');
    return app?.dataset.modelId==='mech-projectile-coupling'&&state?.mode===mode&&state.t===0;
  },[item.id,item.mode],{timeout:7000});
};
const presentationBoxes=async(page,id,w,h)=>{
  const boxes=await page.evaluate(()=>[...document.querySelectorAll('[data-testid^="fullscreen-"]')].flatMap(e=>{
    const r=e.getBoundingClientRect();
    if(!r.width||!r.height||getComputedStyle(e).visibility==='hidden')return [];
    return [{name:e.getAttribute('data-testid'),left:r.left,top:r.top,right:r.right,bottom:r.bottom}];
  }));
  const names=new Set(boxes.map(b=>b.name)),details=JSON.stringify({id,w,h,boxes});
  for(const name of ['fullscreen-title','fullscreen-formula','fullscreen-controls'])assert.ok(names.has(name),details);
  for(const b of boxes)assert.ok(b.left>=-1&&b.top>=-1&&b.right<=w+1&&b.bottom<=h+1,details);
  for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++)assert.ok(!overlap(boxes[i],boxes[j]),details);
  return boxes;
};
const checkFormulaValues=async(page,state)=>{
  try{
    await page.waitForFunction(expected=>{
      const line=document.querySelector('[data-testid="fullscreen-formula"] [data-readout-id="m04-velocity"]');
      if(!line)return false;
      const text=(line.innerText||'').replaceAll('−','-').replace(/\s+/g,'');
      const values=[...text.matchAll(/-?\d+\.\d{3}/g)].map(m=>Number(m[0]));
      return values.length>=2&&Math.abs(values[0]-expected.vx)<.00051&&Math.abs(values[1]-expected.vy)<.00051;
    },{vx:state.vx,vy:state.vy},{timeout:6000});
  }catch(error){
    const diagnostic=await page.evaluate(expected=>{
      const card=document.querySelector('[data-testid="fullscreen-formula"]');
      const state=JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.projectileRendered||'null');
      const readouts=[...(card?.querySelectorAll('[data-readout-id]')??[])].map(line=>({id:line.getAttribute('data-readout-id'),text:line.innerText}));
      return {expected,state,readouts,formulaText:card?.innerText};
    },{vx:state.vx,vy:state.vy});
    throw Error('M04 formula sync '+JSON.stringify(diagnostic)+'; '+String(error));
  }
};
const checkPausedSync=async page=>{
  const samples=await page.evaluate(async()=>{
    const out=[];
    for(let i=0;i<8;i++){
      await new Promise(requestAnimationFrame);
      const state=JSON.parse(document.querySelector('[data-testid="simulation-canvas"]').dataset.projectileRendered);
      const text=document.querySelector('[data-testid="topbar"]').innerText;
      const clock=Number(text.match(/t\s*=\s*([\d.]+)\s*s/)?.[1]);
      const plot=Number(document.querySelector('[data-testid="uplot-container"]')?.dataset.lastSampleT);
      out.push({t:state.t,clock,plot});
    }
    return out;
  });
  for(const row of samples){
    assert.ok(Number.isFinite(row.clock)&&Math.abs(row.clock-row.t)<.00501,JSON.stringify(row));
    assert.ok(Number.isFinite(row.plot)&&Math.abs(row.plot-row.t)<1e-10,JSON.stringify(row));
  }
  return samples;
};
const waitUntil=async(page,target)=>{
  const play=page.getByTestId('fullscreen-controls').getByTestId('btn-play-pause');
  firstPlayAt=firstPlayAt??Date.now();
  await play.click();
  await page.evaluate(target=>new Promise((resolve,reject)=>{
    const deadline=performance.now()+15000;
    const poll=()=>{
      const state=JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.projectileRendered||'null');
      if(state&&state.t>=target){
        document.querySelector('[data-testid="fullscreen-controls"] [data-testid="btn-play-pause"]')?.click();
        requestAnimationFrame(()=>requestAnimationFrame(resolve));
      }else if(performance.now()>deadline)reject(Error('M04 playback did not reach '+target));
      else requestAnimationFrame(poll);
    };
    requestAnimationFrame(poll);
  }),target);
  await settle(page);
  const state=await read(page);
  assert.ok(state.t>=target&&state.t<target+.1,JSON.stringify({target,state}));
  await checkFormulaValues(page,state);
  await page.waitForTimeout(120);
  assert.deepEqual(await read(page),state,'M04 state advanced after playback paused');
  return state;
};
const finishAtEvent=async(page,item)=>{
  const play=page.getByTestId('fullscreen-controls').getByTestId('btn-play-pause');
  firstPlayAt=firstPlayAt??Date.now();
  await play.click();
  await page.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.projectileRendered||'null')?.terminal===1,undefined,{timeout:15000});
  await settle(page);
  const state=await read(page);
  assert.equal(state.terminal,1,JSON.stringify({id:item.id,state}));
  assert.equal(state.landed,item.landed,JSON.stringify({id:item.id,state}));
  assert.ok(Math.abs(state.t-item.eventTime)<1e-5,JSON.stringify({id:item.id,state,eventTime:item.eventTime}));
  await checkFormulaValues(page,state);
  await page.waitForTimeout(120);
  assert.deepEqual(await read(page),state,'M04 terminal state advanced after event');
  return state;
};

try{
  browser=await launchBrowser();
  matrixContext=await browser.newContext({viewport:{width:1280,height:720},locale:'zh-CN',serviceWorkers:'block'});
  const page=await matrixContext.newPage();attach(page);
  await page.goto(origin+'/PhysForge/?model='+model);
  await page.waitForFunction(()=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId==='mech-projectile-coupling'
    &&document.querySelector('[data-testid="preset-select"] option[value="oblique-escape-rim"]'));
  for(const [w,h] of sizes){
    await page.setViewportSize({width:w,height:h});
    for(const theme of themes){
      await setTheme(page,theme);
      for(const item of cases){
        await waitCase(page,item);await settle(page);
        const state=await read(page);
        assert.ok(state&&Number.isFinite(state.x)&&Number.isFinite(state.y)&&Number.isFinite(state.vx)&&Number.isFinite(state.vy),JSON.stringify({id:item.id,state}));
        assert.equal(state.terminal,0,JSON.stringify({id:item.id,state}));
        const workbench=item.id+'-'+w+'x'+h+'-'+theme+'-workbench.png';
        await shot(page,workbench);
        await page.getByTestId('btn-fullscreen-speech').click();await settle(page);
        assert.deepEqual(await read(page),state,item.id+' state changed entering presentation');
        const boxes=await presentationBoxes(page,item.id,w,h);
        const presentation=item.id+'-'+w+'x'+h+'-'+theme+'-presentation.png';
        await shot(page,presentation);
        rows.push({id:item.id,width:w,height:h,theme,state,workbench,presentation,boxes});
        await page.getByTestId('btn-exit-fullscreen-speech').click();await settle(page);
        assert.deepEqual(await read(page),state,item.id+' state changed leaving presentation');
      }
    }
  }
  assert.equal(rows.length,cases.length*sizes.length*themes.length);

  await page.setViewportSize({width:1920,height:1080});await setTheme(page,'chalkboard');
  for(const item of cases){
    await waitCase(page,item);await settle(page);
    const initial=await read(page);
    const values=page.getByTestId('btn-toggle-formula-values');
    if(await values.getAttribute('aria-pressed')!=='true')await values.click();
    const formula=page.getByTestId('formula-card');
    const formulaBefore=await formula.innerText();
    const details=page.locator('[data-testid="right-control-panel"] details').first();
    if(await details.getAttribute('open')===null)await details.locator('summary').click();
    const expand=page.getByTestId('btn-expand-oscilloscope');if(await expand.isVisible())await expand.click();
    const input=page.getByTestId('param-slider-v0');
    const min=Number(await input.getAttribute('min')),max=Number(await input.getAttribute('max'));
    const current=Number(await input.inputValue()),step=Number(await input.getAttribute('step'));
    const target=current+step<=max?current+step:current-step;
    assert.ok(target>=min&&target<=max,JSON.stringify({id:item.id,min,max,current,target}));
    await input.scrollIntoViewIfNeeded();await input.focus();await input.fill(String(target));
    await page.waitForFunction(target=>{
      const state=JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.projectileRendered||'null');
      return state?.t===0&&Math.abs(Math.hypot(state.vx,state.vy)-target)<1e-8;
    },target,{timeout:6000});
    await settle(page);
    const changed=await read(page),formulaAfter=await formula.innerText();
    assert.equal(Number(await input.inputValue()),target);
    assert.notDeepEqual({vx:changed.vx,vy:changed.vy},{vx:initial.vx,vy:initial.vy},item.id+' slider did not update the rendered state');
    assert.notEqual(formulaAfter,formulaBefore,item.id+' formula card did not update');

    const beforeView=await readView(page),canvas=canvasOf(page),rect=await canvas.boundingBox();assert.ok(rect);
    await page.mouse.move(rect.x+rect.width*.7,rect.y+rect.height*.35);await page.mouse.wheel(0,-120);await settle(page);
    const zoomed=await readView(page);assert.ok(zoomed.scale>beforeView.scale,JSON.stringify({id:item.id,beforeView,zoomed}));
    await page.mouse.move(rect.x+rect.width*.55,rect.y+rect.height*.55);await page.mouse.down();
    await page.mouse.move(rect.x+rect.width*.55+34,rect.y+rect.height*.55+18,{steps:8});await page.mouse.up();await settle(page);
    const panned=await readView(page);
    assert.ok(Math.abs(panned.offsetX-zoomed.offsetX)>10||Math.abs(panned.offsetY-zoomed.offsetY)>10,JSON.stringify({id:item.id,zoomed,panned}));
    assert.equal(await canvas.getAttribute('data-projectile-auto-fit'),'false',item.id+' remained in auto-fit after manual pan');
    await page.getByTestId('btn-reset-view').click();
    await page.waitForFunction(()=>document.querySelector('[data-testid="simulation-canvas"]')?.dataset.projectileAutoFit==='true',undefined,{timeout:6000});
    await settle(page);
    const restored=await readView(page);
    assert.ok(Math.abs(restored.scale-beforeView.scale)<1e-6&&Math.abs(restored.offsetX-beforeView.offsetX)<1e-6&&Math.abs(restored.offsetY-beforeView.offsetY)<1e-6,JSON.stringify({id:item.id,beforeView,restored}));

    const stateBeforeLayers=await read(page),layerResults=[];
    for(const label of ['斜面/半圆槽与安全包络','速度与真空几何构造']){
      const checkbox=page.getByRole('checkbox',{name:label});
      assert.equal(await checkbox.count(),1,item.id+' missing layer '+label);
      assert.equal(await checkbox.isChecked(),true,item.id+' layer should start visible: '+label);
      const basePixels=await canvas.evaluate(el=>el.toDataURL());
      await checkbox.uncheck();await settle(page);
      const changedPixels=await canvas.evaluate(el=>el.toDataURL());
      assert.notEqual(changedPixels,basePixels,item.id+' layer did not change Canvas: '+label);
      assert.deepEqual(await read(page),stateBeforeLayers,item.id+' layer toggle changed projectile state');
      await checkbox.check();await settle(page);
      const restoredPixels=await canvas.evaluate(el=>el.toDataURL());
      assert.equal(restoredPixels,basePixels,item.id+' layer restore did not restore Canvas: '+label);
      layerResults.push({label,statePreserved:true});
    }
    const interactionFile='M04-'+item.id+'-parameter-camera-layers.png';await shot(page,interactionFile);
    interactions.push({id:item.id,initial,changed,formulaBefore,formulaAfter,beforeView,zoomed,panned,restored,layers:layerResults,screenshot:interactionFile,statePreserved:true});
  }

  await waitCase(page,cases[2]);await settle(page);
  const play=page.locator('[data-testid="topbar"] [data-testid="btn-play-pause"]');
  await play.click();
  await page.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.projectileRendered||'null')?.t>.38,undefined,{timeout:8000});
  await play.click();await settle(page);
  await checkPausedSync(page);
  const overlayCanvas=canvasOf(page);
  const trajectoryLayer=page.getByRole('checkbox',{name:'抛体轨迹与真空对照'});
  assert.equal(await trajectoryLayer.count(),1);
  assert.equal(await trajectoryLayer.isChecked(),true);
  const trajectoryBase=await overlayCanvas.evaluate(el=>el.toDataURL());
  const stateBeforeTrajectory=await read(page);
  await trajectoryLayer.uncheck();await settle(page);
  const trajectoryOff=await overlayCanvas.evaluate(el=>el.toDataURL());
  assert.notEqual(trajectoryOff,trajectoryBase,'M04 trajectory layer did not hide sampled path');
  assert.deepEqual(await read(page),stateBeforeTrajectory,'M04 trajectory layer changed projectile state');
  const trajectoryOffFile='M04-oblique-safety-envelope-trajectory-off.png';await shot(page,trajectoryOffFile);
  await trajectoryLayer.check();await settle(page);
  const trajectoryOn=await overlayCanvas.evaluate(el=>el.toDataURL());
  assert.equal(trajectoryOn,trajectoryBase,'M04 trajectory layer restore did not restore canvas');
  assert.deepEqual(await read(page),stateBeforeTrajectory,'M04 trajectory restore changed projectile state');
  const trajectoryOnFile='M04-oblique-safety-envelope-trajectory-on.png';await shot(page,trajectoryOnFile);
  interactions.push({id:'oblique-safety-envelope-trajectory',off:trajectoryOffFile,on:trajectoryOnFile,statePreserved:true});
  const overlayState=await read(page);
  const pause=page.getByTestId('btn-play-pause');
  assert.equal(await pause.getAttribute('aria-label'),'运行');
  await page.getByTestId('btn-fullscreen-speech').click();await settle(page);
  const overlayButton=page.getByTestId('fullscreen-controls').getByTestId('btn-stage-fbd');
  assert.equal(await overlayButton.getAttribute('aria-pressed'),'false');
  const overlayBefore=await overlayCanvas.evaluate(el=>el.toDataURL());
  const overlayOff='M04-oblique-safety-envelope-auto-fbd-off.png';await shot(page,overlayOff);
  await overlayButton.click();await settle(page);
  assert.equal(await overlayButton.getAttribute('aria-pressed'),'true');
  assert.notEqual(await overlayCanvas.evaluate(el=>el.toDataURL()),overlayBefore,'M04 Auto-FBD did not draw the actual forces');
  assert.deepEqual(await read(page),overlayState,'M04 Auto-FBD changed projectile state');
  const overlayOn='M04-oblique-safety-envelope-auto-fbd-on.png';await shot(page,overlayOn);
  await overlayButton.click();await settle(page);
  assert.deepEqual(await read(page),overlayState,'hiding M04 Auto-FBD changed projectile state');
  interactions.push({id:'oblique-safety-envelope-auto-fbd',state:overlayState,off:overlayOff,on:overlayOn,statePreserved:true});
  await matrixContext.close();matrixContext=undefined;

  motionContext=await browser.newContext({viewport:{width:1920,height:1080},locale:'zh-CN',serviceWorkers:'block',recordVideo:{dir:out,size:{width:1920,height:1080}}});
  const recordingStartedAt=Date.now(),motionPage=await motionContext.newPage();attach(motionPage);
  await motionPage.goto(origin+'/PhysForge/?model='+model);
  await motionPage.waitForFunction(()=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId==='mech-projectile-coupling');
  await setTheme(motionPage,'projector');
  const expand=motionPage.getByTestId('btn-expand-oscilloscope');if(await expand.isVisible())await expand.click();
  for(const item of cases){
    await waitCase(motionPage,item);await settle(motionPage);
    const speed=motionPage.locator('[data-testid="topbar"]').getByLabel('播放倍速');
    await speed.selectOption('2');
    await motionPage.getByTestId('btn-fullscreen-speech').click();await settle(motionPage);
    const before=await read(motionPage),eventTarget=Math.max(0,item.eventTime-.08);
    await checkFormulaValues(motionPage,before);
    const pre=await waitUntil(motionPage,eventTarget);
    assert.equal(pre.terminal,0,JSON.stringify({id:item.id,pre}));
    assert.ok(pre.t<item.eventTime,JSON.stringify({id:item.id,pre}));
    const preFile='M04-'+item.id+'-event-before.png';await shot(motionPage,preFile);
    const terminal=await finishAtEvent(motionPage,item);
    const terminalFile='M04-'+item.id+'-event-terminal.png';await shot(motionPage,terminalFile);
    motion.push({id:item.id,eventTime:item.eventTime,landed:item.landed,before:{file:preFile,state:pre},terminal:{file:terminalFile,state:terminal}});
    await motionPage.getByTestId('btn-exit-fullscreen-speech').click();await settle(motionPage);
  }
  const videoHandle=motionPage.video();await motionContext.close();motionContext=undefined;
  assert.ok(firstPlayAt!==null,'No M04 preset entered real playback');
  const videoFile=path.join(out,'M04-motion-all-presets.webm'),recordedVideo=await videoHandle.path();
  const trimStartSeconds=Math.max(0,(firstPlayAt-recordingStartedAt)/1000-.12);
  const ffmpegCache=path.resolve(process.env.PLAYWRIGHT_BROWSERS_PATH??path.join(process.env.HOME??'','.cache','ms-playwright'));
  const ffmpegPath=fs.readdirSync(ffmpegCache,{withFileTypes:true})
    .filter(entry=>entry.isDirectory()&&entry.name.startsWith('ffmpeg-'))
    .map(entry=>path.join(ffmpegCache,entry.name,'ffmpeg-linux')).find(candidate=>fs.existsSync(candidate));
  assert.ok(ffmpegPath,'Playwright FFmpeg executable was not found in its browser cache');
  execFileSync(ffmpegPath,['-y','-ss',String(trimStartSeconds),'-i',recordedVideo,'-an','-c:v','libvpx-vp9','-deadline','realtime','-cpu-used','6','-crf','32','-b:v','0',videoFile],{stdio:'inherit'});
  const videoBytes=fs.readFileSync(videoFile);assert.ok(videoBytes.length>1000);
  for(const [file,sha] of Object.entries(photos))assert.equal(digest(fs.readFileSync(path.join(out,file))),sha,file);
  assert.equal(rows.length,cases.length*sizes.length*themes.length);
  assert.equal(interactions.filter(i=>i.id!=='oblique-safety-envelope-auto-fbd').length,5);
  assert.equal(motion.length,cases.length);
  const eventImages=Object.keys(photos).filter(name=>name.includes('-event-')).length;
  assert.equal(eventImages,cases.length*2);
  const interactionPhotos=interactions.reduce((count,item)=>count+(item.screenshot?1:0)+(item.off?1:0)+(item.on?1:0),0);
  assert.equal(Object.keys(photos).length,rows.length*2+interactionPhotos+eventImages);
  assert.deepEqual(pageErrors,[]);
  assert.deepEqual(consoleErrors,[]);
  assert.deepEqual(external,[]);
  fs.writeFileSync(path.join(out,'report.json'),JSON.stringify({
    source,build,browser:browser.version(),rows,interactions,motion,eventImages,
    video:{file:path.basename(videoFile),trimStartSeconds,sha256:digest(videoBytes),bytes:videoBytes.length},
    photos,pageErrors,consoleErrors,external
  },null,2)+'\n');
}finally{
  await matrixContext?.close();await motionContext?.close();await browser?.close();
  await new Promise(resolve=>server.close(resolve));
}
