import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

// A portable browser gate for renderer lifetime, not a process-level VRAM
// estimate. No synthetic context-loss events and no dependency on NVIDIA.
const STAGE='three-stage-container';
const CASES=[
  ['E04','em-induction-double-rod','double-rod-momentum-conservation'],
  ['B1','builder-composite-em-field','circle-magnetic-focusing'],
  ['E10','em-3d-magnetic-fields','finite-solenoid-3d'],
  ['S01','stse-tokamak-magnetic-mirror','tokamak-helical-confinement'],
  ['S02','stse-em-devices-suite','cyclotron-classic-vs-rel'],
  ['M10','astro-orbital-mechanics',null]
];

async function installProbe(page){
  await page.addInitScript(()=>{
    const byCanvas=new WeakMap(),byContext=new WeakMap(),contexts=new WeakMap(),records={};let seq=0;let held=null;
    const original=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(kind,...args){
      const gl=Reflect.apply(original,this,[kind,...args]);
      if(gl&&['webgl','webgl2','experimental-webgl'].includes(kind)&&!byCanvas.has(this)){
        const id=++seq;byCanvas.set(this,id);byContext.set(gl,id);contexts.set(this,gl);
        const record=records[id]={draws:0,lost:0,drawsAtLoss:null};
        this.addEventListener('webglcontextlost',()=>{record.lost++;record.drawsAtLoss=record.draws;});
      }
      return gl;
    };
    for(const ctor of [window.WebGLRenderingContext,window.WebGL2RenderingContext]){
      if(!ctor)continue;
      for(const name of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced']){
        if(!Object.hasOwn(ctor.prototype,name)||typeof ctor.prototype[name]!=='function')continue;
        const original=ctor.prototype[name];
        ctor.prototype[name]=function(...args){const id=byContext.get(this);if(id)records[id].draws++;return Reflect.apply(original,this,args);};
      }
    }
    window.__pfRendererLife={
      records,id:canvas=>byCanvas.get(canvas),
      // Keep only the retiring context alive until its asynchronous loss
      // event and actual lost state have both been observed.
      hold(canvas){const id=byCanvas.get(canvas),gl=contexts.get(canvas);if(!id||!gl||gl.isContextLost())throw Error('Cannot observe active renderer');held={id,canvas,gl};return id;},
      retirement(){return held?{id:held.id,connected:held.canvas.isConnected,isLost:held.gl.isContextLost(),...records[held.id]}:null;},
      release(){held=null;}
    };
  });
}
async function currentId(page){
  return page.evaluate(()=>{const c=document.querySelector('[data-testid="three-stage-container"] canvas');return c?window.__pfRendererLife.id(c)??null:null;});
}
async function waitDrawing(page,previous=null){
  await page.waitForFunction(previous=>{
    const c=document.querySelector('[data-testid="three-stage-container"] canvas');
    const id=c&&window.__pfRendererLife.id(c);
    return id&&id!==previous&&window.__pfRendererLife.records[id]?.draws>0;
  },previous,{timeout:20000});
  return currentId(page);
}
async function waitMode(page,mode){
  await page.waitForFunction(mode=>document.querySelector('[data-testid="app-shell"]')?.dataset.appMode===mode,mode);
}
async function waitSpatial(page){
  await page.waitForFunction(()=>document.querySelector('[data-testid="three-stage-container"]')?.dataset.morphT==='0',null,{timeout:15000});
  return waitDrawing(page);
}
async function enterStage(page){
  await page.getByTestId('btn-fullscreen-speech').click();
  await waitMode(page,'stage');
  const toggle=page.getByTestId('btn-view-3d-fullscreen');
  await toggle.waitFor({state:'visible'});
  if(!await page.getByTestId(STAGE).locator('canvas').isVisible())await toggle.click();
  return waitSpatial(page);
}
async function leaveStage(page,old,method='button',return3D=true){
  const observed=await page.getByTestId(STAGE).locator('canvas').evaluate(c=>window.__pfRendererLife.hold(c));
  assert.equal(observed,old,'the pre-exit renderer must still be the observed renderer');
  try{
    if(method==='button')await page.getByTestId('btn-exit-fullscreen-speech').click();
    else await page.keyboard.press(method);
    await waitMode(page,'studio');
    await page.waitForFunction(id=>{const r=window.__pfRendererLife.retirement();return r?.id===id&&r.isLost&&r.lost===1&&!r.connected;},old,{timeout:10000});
    let replacement=null;
    if(return3D){
      replacement=await waitDrawing(page,old);
      assert.notEqual(replacement,old,'retained studio 3D must draw through a new context');
      assert.equal(await page.getByTestId(STAGE).locator('canvas').count(),1);
    }else{
      await page.getByTestId(STAGE).waitFor({state:'detached'});
      await page.getByTestId('simulation-canvas').waitFor({state:'visible'});
    }
    const record=await page.evaluate(()=>window.__pfRendererLife.retirement());
    assert(record.draws>0&&record.isLost&&record.lost===1&&!record.connected&&record.draws===record.drawsAtLoss,'retired context must be detached, actually lost and no longer drawing');
    return {old,replacement,draws:record.draws,lost:record.lost,isLost:record.isLost,connected:record.connected,method};
  }catch(error){
    const diagnostic=await page.evaluate(()=>{const c=document.querySelector('[data-testid="three-stage-container"] canvas');return {retired:window.__pfRendererLife.retirement(),current:c?window.__pfRendererLife.id(c):null,records:window.__pfRendererLife.records,mode:document.querySelector('[data-testid="app-shell"]')?.dataset.appMode};});
    throw Error('Renderer retirement check failed: '+JSON.stringify(diagnostic),{cause:error});
  }finally{await page.evaluate(()=>window.__pfRendererLife.release());}
}

// Real Playwright mouse input, with a DOM hit test and a trusted-event receipt.
async function hitClick(page,locator,id){
  const point=await locator.evaluate(el=>{
    const r=el.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
    const hit=document.elementFromPoint(x,y);
    return {x,y,hit:!!hit&&el.contains(hit),disabled:!!el.disabled};
  });
  assert(point.hit&&!point.disabled,'pointer must hit enabled '+id+': '+JSON.stringify(point));
  const n=await page.evaluate(()=>window.__pfPointerTrace.length);
  await page.mouse.click(point.x,point.y);
  const events=await page.evaluate(n=>window.__pfPointerTrace.slice(n),n);
  assert.equal(events.length,1,'exactly one click event for '+id);
  assert.deepEqual(events[0],{id,trusted:true});
  return events[0];
}

export async function auditPresentationRendererExit(browser,origin,outDir){
  const report={scope:'real WebGL direct-exit lifecycle and state preservation; not absolute VRAM proof',cases:[],errors:[],externalRequests:[],pass:false};
  const save=()=>fs.writeFileSync(path.join(outDir,'summary-presentation-exit.json'),JSON.stringify(report,null,2));
  async function runCase(code,model,preset,body){
    const context=await browser.newContext({viewport:{width:1024,height:768},deviceScaleFactor:1,serviceWorkers:'block'});
    const page=await context.newPage();page.setDefaultTimeout(12000);
    try{
      await context.route('**/*',r=>/^https?:/i.test(r.request().url())&&!r.request().url().startsWith(origin+'/')?r.abort():r.continue());
      page.on('pageerror',e=>report.errors.push({code,error:e.message}));
      page.on('console',m=>{if(m.type()==='error')report.errors.push({code,error:m.text()});});
      page.on('response',r=>{if(r.status()>=400)report.errors.push({code,error:r.status()+' '+r.url()});});
      page.on('request',r=>{if(/^https?:/i.test(r.url())&&!r.url().startsWith(origin+'/'))report.externalRequests.push(r.url());});
      await installProbe(page);
      if(code==='S01-reverse-exit'||code==='S01-real-pointer-flat')await page.addInitScript(()=>{
        window.__pfPointerTrace=[];
        document.addEventListener('click',event=>{
          const id=event.target instanceof Element?event.target.closest('[data-testid]')?.getAttribute('data-testid'):null;
          if(id&&['btn-view-3d-fullscreen','btn-view-3d','btn-tools-menu'].includes(id))window.__pfPointerTrace.push({id,trusted:event.isTrusted});
        },true);
      });
      if(code==='S01-reverse-exit')await page.clock.install();
      const url=new URL(origin+'/PhysForge/');url.searchParams.set('model',model);if(preset)url.searchParams.set('preset',preset);
      await page.goto(url.href,{waitUntil:'domcontentloaded'});
      await page.waitForFunction(model=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===model,model,{timeout:20000});
      const select=page.getByTestId('preset-select');if(preset&&await select.isVisible())await select.selectOption(preset);
      const result=await body(page);report.cases.push({code,model,preset,...result});save();console.log('PRESENTATION_EXIT',code,JSON.stringify(result));
    }finally{await context.close();}
  }
  try{
    for(const [code,model,preset] of CASES){
      await runCase(code,model,preset,async page=>{
        const old=await enterStage(page);
        if(code!=='S01'&&code!=='E10')return {exit:await leaveStage(page,old)};
        const stage=page.getByTestId(STAGE),rect=await stage.locator('canvas').boundingBox();assert(rect);
        await page.mouse.move(rect.x+rect.width*.36,rect.y+rect.height*.44);
        await page.mouse.down();
        await page.mouse.move(rect.x+rect.width*.36+68,rect.y+rect.height*.44+31,{steps:12});
        await page.mouse.up();
        const auto=code==='S01'?'s01AutoFit':'e10AutoFit';
        const waitManual=()=>page.waitForFunction(key=>document.querySelector('[data-testid="three-stage-container"]')?.dataset[key]==='false',auto);
        const state=()=>stage.evaluate((s,key)=>({
          automatic:s.dataset[key],
          pose:s.dataset.s01CameraPose?JSON.parse(s.dataset.s01CameraPose):null,
          physics:JSON.parse(s.dataset.s01Rendered??s.dataset.magneticRendered??'null')
        }),auto);
        await waitManual();
        if(code==='S01')await page.waitForFunction(()=>document.querySelector('[data-testid="three-stage-container"]')?.dataset.s01OrbitPhase==='idle');
        else await page.waitForTimeout(1000);
        const before=await state();assert(before.physics);
        const exit=await leaveStage(page,old);
        await waitManual();const after=await state();
        assert.deepEqual(after.physics,before.physics,'paused simulation must not reset');
        if(before.pose)for(const key of ['position','target','quaternion']){
          assert(before.pose[key].every((v,i)=>Math.abs(v-after.pose[key][i])<1e-5),'manual pose changed: '+key);
        }
        return {exit,manual:{before,after}};
      });
    }
    await runCase('E10-running','em-3d-magnetic-fields','uniform-negative-charge',async page=>{
      await page.getByTestId(STAGE).locator('canvas').waitFor({state:'visible'});
      let current=await waitSpatial(page);const transitions=[];
      const play=page.locator('[data-testid="topbar"] [data-testid="btn-play-pause"]');
      if(await play.getAttribute('aria-label')==='运行')await play.click();
      const time=()=>page.getByTestId(STAGE).evaluate(s=>JSON.parse(s.dataset.magneticRendered??'null')?.t??null);
      await page.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid="three-stage-container"]')?.dataset.magneticRendered??'null')?.t>.15);
      for(const method of ['Escape','F11','button']){
        const entered=await enterStage(page);
        assert.equal(entered,current,'entering fullscreen should not unnecessarily destroy studio renderer');
        const before=await time();assert(Number.isFinite(before)&&before>.15);
        const exit=await leaveStage(page,current,method);current=exit.replacement; const firstAfter=await time();assert(Number.isFinite(firstAfter)&&firstAfter>=before-1e-8,"physical time reset on exit");
        assert.equal(await play.getAttribute('aria-label'),'暂停','running state must survive direct exit');
        await page.waitForFunction(t=>JSON.parse(document.querySelector('[data-testid="three-stage-container"]')?.dataset.magneticRendered??'null')?.t>t+.05,before,{timeout:12000});
        const after=await time();assert(after>before);transitions.push({...exit,before,firstAfter,after});
      }
      await play.click();
      return {transitions};
    });
    await runCase('E04-story','em-induction-double-rod',null,async page=>{
      await page.getByTestId('btn-fullscreen-speech').click();
      await page.getByTestId('btn-toggle-story').click();
      await waitMode(page,'story');await page.getByTestId('story-caption').waitFor({state:'visible'});
      await waitSpatial(page);
      await page.waitForFunction(()=>!!document.querySelector('[data-testid="three-stage-container"]')?.dataset.paintedStoryCamera,null,{timeout:15000});
      const exit=await leaveStage(page,await currentId(page));
      assert.equal(await page.getByTestId('story-caption').count(),0);
      assert.equal(await page.getByTestId('app-shell').getAttribute('data-model-id'),'em-induction-double-rod');
      return {exit};
    });
    await runCase('E10-lesson-origin','em-3d-magnetic-fields','finite-solenoid-3d',async page=>{
      const stage=page.getByTestId(STAGE),flat=page.getByTestId('simulation-canvas'),shell=page.getByTestId('app-shell');
      const modal=page.getByTestId('command-palette-modal');
      const open=async()=>{await page.keyboard.press('Control+k');await modal.waitFor({state:'visible'});};
      const close=async()=>{await modal.click({position:{x:5,y:5}});await modal.waitFor({state:'hidden'});};
      await waitSpatial(page);
      await open();await page.getByTestId('btn-lesson-new').click();
      await page.getByTestId('lesson-segment').waitFor({state:'visible'});
      await page.getByTestId('btn-lesson-present').waitFor({state:'visible'});
      await page.waitForFunction(()=>document.querySelector('[data-testid="btn-lesson-present"]')?.disabled===false);
      const title=await page.getByTestId('lesson-title').inputValue();assert(title);
      await close();
      const toggle=async()=>{
        const btn=page.getByTestId('btn-view-3d'),menu=page.getByTestId('btn-tools-menu');
        if(!await btn.isVisible())await menu.click();
        await btn.click();if(await page.getByTestId('tools-menu').isVisible())await menu.click();
      };
      const select=page.getByTestId('preset-select');
      await select.selectOption('uniform-negative-charge');
      await toggle();await flat.waitFor({state:'visible'});await stage.waitFor({state:'detached'});
      const results=[];
      for(const return3D of [false,true]){
        if(return3D){await toggle();await waitSpatial(page);}
        const origin={preset:await select.inputValue(),model:await shell.getAttribute('data-model-id'),b:Number(await page.getByTestId('param-slider-uniformBz').inputValue()),q:Number(await page.getByTestId('param-slider-qOverM').inputValue()),view3D:return3D};
        assert.equal(origin.preset,'uniform-negative-charge');assert.equal(origin.model,'em-3d-magnetic-fields');assert.equal(origin.b,4);assert.equal(origin.q,-4);
        await open();await page.getByTestId('command-palette-input').fill(title);
        await page.getByTestId(/^palette-item-vault:lesson:/).filter({hasText:title}).click();
        await page.getByTestId('btn-lesson-present').click();
        await waitMode(page,'story');await modal.waitFor({state:'hidden'});
        await page.getByTestId('story-caption').waitFor({state:'visible'});
        await waitSpatial(page);
        await page.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid="three-stage-container"]')?.dataset.magneticRendered??'null')?.geometryType==='finite-solenoid');
        assert.equal(await shell.getAttribute('data-lesson-segment'),'0');
        const exit=await leaveStage(page,await currentId(page),'button',return3D);
        assert.equal(await shell.getAttribute('data-lesson-segment'),null);
        const restored={preset:await select.inputValue(),model:await shell.getAttribute('data-model-id'),b:Number(await page.getByTestId('param-slider-uniformBz').inputValue()),q:Number(await page.getByTestId('param-slider-qOverM').inputValue()),view3D:await stage.locator('canvas').isVisible()};
        assert.deepEqual(restored,origin,'lesson exit must restore the original preset, params and 2D/3D view');
        results.push({origin,restored,exit});
      }
      return {results};
    });
    for(const [code,model,preset,auto,timeKey,flatTimeKey] of [
      ['B1-morph-exit','builder-composite-em-field','circle-magnetic-focusing','b1AutoFit','b1RenderTime','b1Time'],
      ['S01-morph-exit','stse-tokamak-magnetic-mirror','tokamak-helical-confinement','s01AutoFit','s01Rendered','s01Time']
    ]){
      await runCase(code,model,preset,async page=>{
        const old=await enterStage(page),stage=page.getByTestId(STAGE),flat=page.getByTestId('simulation-canvas');
        const time=()=>stage.evaluate((s,key)=>key==='s01Rendered'?JSON.parse(s.dataset[key]??'null')?.t??null:Number(s.dataset[key]),timeKey);
        const play=page.locator('[data-testid="fullscreen-controls"] [data-testid="btn-play-pause"]');
        await play.click();
        await page.waitForFunction(key=>{const s=document.querySelector('[data-testid="three-stage-container"]');return (key==='s01Rendered'?JSON.parse(s?.dataset[key]??'null')?.t:Number(s?.dataset[key]))>.15;},timeKey);
        await play.click();
        await page.waitForFunction(()=>document.querySelector('[data-testid="fullscreen-controls"] [data-testid="btn-play-pause"]')?.getAttribute('aria-label')==='运行');
        const rect=await stage.locator('canvas').boundingBox();assert(rect);
        await page.mouse.move(rect.x+rect.width*.35,rect.y+rect.height*.44);
        await page.mouse.down();
        await page.mouse.move(rect.x+rect.width*.35+70,rect.y+rect.height*.44+31,{steps:12});
        await page.mouse.up();
        await page.waitForFunction(key=>document.querySelector('[data-testid="three-stage-container"]')?.dataset[key]==='false',auto);
        if(auto==='s01AutoFit')await page.waitForFunction(()=>document.querySelector('[data-testid="three-stage-container"]')?.dataset.s01OrbitPhase==='idle');
        else await page.waitForTimeout(800);
        const before=await time();assert(Number.isFinite(before)&&before>.15);
        const beforeCount=await page.evaluate(()=>Object.keys(window.__pfRendererLife.records).length);
        await page.getByTestId('btn-view-3d-fullscreen').click();
        await page.waitForFunction(()=>{const t=Number(document.querySelector('[data-testid="three-stage-container"]')?.dataset.morphT);return t>.05&&t<.8;},null,{timeout:3000});
        const progress=Number(await stage.getAttribute('data-morph-t'));
        const exit=await leaveStage(page,old,'button',false);
        await page.waitForFunction(key=>document.querySelector('[data-testid="simulation-canvas"]')?.dataset[key]!==undefined,flatTimeKey);
        const after=Number(await flat.evaluate((s,key)=>s.dataset[key],flatTimeKey));
        const afterCount=await page.evaluate(()=>Object.keys(window.__pfRendererLife.records).length);
        assert.equal(await flat.evaluate((s,key)=>s.dataset[key],auto),'false','manual orbit ownership must survive flat handoff');
        assert(Math.abs(after-before)<1e-8,'paused simulation time must survive flat handoff');
        assert.equal(afterCount,beforeCount,'a flat handoff must not allocate a redundant context');
        return {exit,progress,before,after,beforeCount,afterCount,manualPreserved:true};
      });
    }
    await runCase('S01-reverse-exit','stse-tokamak-magnetic-mirror','tokamak-helical-confinement',async page=>{
      const old=await enterStage(page),stage=page.getByTestId(STAGE),canvas=stage.locator('canvas');
      const rect=await canvas.boundingBox();assert(rect);
      await page.mouse.move(rect.x+rect.width*.35,rect.y+rect.height*.44);
      await page.mouse.down();await page.mouse.move(rect.x+rect.width*.35+70,rect.y+rect.height*.44+31,{steps:12});await page.mouse.up();
      await page.waitForFunction(()=>{const s=document.querySelector('[data-testid="three-stage-container"]');return s?.dataset.s01AutoFit==='false'&&s?.dataset.s01OrbitPhase==='idle';});
      const before=await stage.evaluate(s=>({pose:JSON.parse(s.dataset.s01CameraPose),physics:JSON.parse(s.dataset.s01Rendered)}));
      await canvas.evaluate(c=>window.__pfRendererLife.hold(c));
      const beforeCount=await page.evaluate(()=>Object.keys(window.__pfRendererLife.records).length);
      let paused=false;
      try{
        // Exercise reversal at a known animation state instead of relying on
        // software-renderer scheduling or multiple RPCs fitting into 750 ms.
        const poll=async(fn)=>{for(let i=0;i<100;i++){if(await page.evaluate(fn))return;await new Promise(r=>setTimeout(r,25));}throw Error('DOM state not observed while clock paused');};
        await page.clock.pauseAt(new Date((await page.evaluate(()=>Date.now()))+2000));
        paused=true;
        await hitClick(page,page.getByTestId('btn-view-3d-fullscreen'),'btn-view-3d-fullscreen');
        await poll(()=>document.querySelector('[data-testid=btn-view-3d-fullscreen]')?.textContent?.includes('3D 空间'));
        await page.clock.runFor(280);
        const progress=Number(await stage.getAttribute('data-morph-t'));
        assert(progress>.005&&progress<.35,'controlled intermediate progress '+progress);
        await page.keyboard.press('Escape');
        await poll(()=>document.querySelector('[data-testid=app-shell]')?.dataset.appMode==='studio');
        const toggle=page.getByTestId('btn-view-3d'),menu=page.getByTestId('btn-tools-menu');
        if(!await toggle.isVisible()){
          await hitClick(page,menu,'btn-tools-menu');
          await poll(()=>{const b=document.querySelector('[data-testid=btn-view-3d]');return !!b&&b.getBoundingClientRect().width>0&&getComputedStyle(b).visibility!=='hidden';});
        }
        // Record the actual in-flight state at the user's reversal action.
        const atReverse=await stage.evaluate(s=>({morph:Number(s.dataset.morphT),id:window.__pfRendererLife.id(s.querySelector('canvas'))}));
        assert(atReverse.morph>0&&atReverse.morph<1&&atReverse.id===old,'reversal must occur before flat handoff');
        await hitClick(page,toggle,'btn-view-3d');
        await poll(()=>document.querySelector('[data-testid=btn-view-3d]')?.textContent?.includes('切回 2D'));
        await page.clock.resume();paused=false;
        await page.waitForFunction(id=>{const r=window.__pfRendererLife.retirement();return r?.id===id&&r.isLost&&r.lost===1&&!r.connected;},old,{timeout:10000});
        const replacement=await waitDrawing(page,old);await waitSpatial(page);
        await page.waitForFunction(()=>document.querySelector('[data-testid="three-stage-container"]')?.dataset.s01AutoFit==='false');
        const after=await stage.evaluate(s=>({pose:JSON.parse(s.dataset.s01CameraPose),physics:JSON.parse(s.dataset.s01Rendered)}));
        assert.deepEqual(after.physics,before.physics);
        for(const key of ['position','target','quaternion'])assert(before.pose[key].every((v,i)=>Math.abs(v-after.pose[key][i])<1e-5),'reversed manual pose changed: '+key);
        const retirement=await page.evaluate(()=>window.__pfRendererLife.retirement());
        assert(retirement.draws===retirement.drawsAtLoss);
        const afterCount=await page.evaluate(()=>Object.keys(window.__pfRendererLife.records).length);
        assert.equal(afterCount,beforeCount+1);
        const pointerTrace=await page.evaluate(()=>window.__pfPointerTrace);
        return {old,replacement,atReverse,beforeCount,afterCount,retirement,before,after,pointerTrace,clock:'controlled'};
      }finally{if(paused)await page.clock.resume();await page.evaluate(()=>window.__pfRendererLife.release());}
    });
    // Separate real-time user input test: do not mock the animation clock.
    await runCase('S01-real-pointer-flat','stse-tokamak-magnetic-mirror','tokamak-helical-confinement',async page=>{
      const old=await enterStage(page),stage=page.getByTestId(STAGE),canvas=stage.locator('canvas');
      const rect=await canvas.boundingBox();assert(rect);
      await page.mouse.move(rect.x+rect.width*.35,rect.y+rect.height*.44);
      await page.mouse.down();await page.mouse.move(rect.x+rect.width*.35+70,rect.y+rect.height*.44+31,{steps:12});await page.mouse.up();
      await page.waitForFunction(()=>{const s=document.querySelector('[data-testid="three-stage-container"]');return s?.dataset.s01AutoFit==='false'&&s?.dataset.s01OrbitPhase==='idle';});
      const before=await stage.evaluate(s=>JSON.parse(s.dataset.s01Rendered));
      await canvas.evaluate(c=>window.__pfRendererLife.hold(c));
      const beforeCount=await page.evaluate(()=>Object.keys(window.__pfRendererLife.records).length);
      try{
        await hitClick(page,page.getByTestId('btn-view-3d-fullscreen'),'btn-view-3d-fullscreen');
        await page.waitForFunction(()=>document.querySelector('[data-testid=btn-view-3d-fullscreen]')?.textContent?.includes('3D 空间'));
        await stage.waitFor({state:'detached',timeout:20000});
        await page.waitForFunction(()=>document.querySelector('[data-testid=simulation-canvas]')?.dataset.s01Time!==undefined);
        await page.waitForFunction(id=>{const r=window.__pfRendererLife.retirement();return r?.id===id&&r.isLost&&r.lost===1&&!r.connected;},old,{timeout:10000});
        const flat=page.getByTestId('simulation-canvas');
        const flatTime=Number(await flat.getAttribute('data-s01-time'));
        assert(Number.isFinite(flatTime)&&Math.abs(flatTime-before.t)<1e-8);
        assert.equal(await flat.getAttribute('data-s01-auto-fit'),'false');
        assert.equal(await page.evaluate(()=>Object.keys(window.__pfRendererLife.records).length),beforeCount);
        const retirement=await page.evaluate(()=>window.__pfRendererLife.retirement());
        assert.equal(retirement.draws,retirement.drawsAtLoss);
        await hitClick(page,page.getByTestId('btn-view-3d-fullscreen'),'btn-view-3d-fullscreen');
        const replacement=await waitDrawing(page,old);await waitSpatial(page);
        const after=await stage.evaluate(s=>JSON.parse(s.dataset.s01Rendered));
        assert.deepEqual(after,before);
        const afterCount=await page.evaluate(()=>Object.keys(window.__pfRendererLife.records).length);
        assert.equal(afterCount,beforeCount+1);
        const pointerTrace=await page.evaluate(()=>window.__pfPointerTrace);
        return {old,replacement,beforeCount,afterCount,flatTime,retirement,before,after,pointerTrace,clock:'realtime'};
      }finally{await page.evaluate(()=>window.__pfRendererLife.release());}
    });
    await runCase('E10-cross-model-lesson','em-3d-magnetic-fields','uniform-negative-charge',async page=>{
      const stage=page.getByTestId(STAGE),shell=page.getByTestId('app-shell'),modal=page.getByTestId('command-palette-modal');
      const first=await waitSpatial(page);
      const select=page.getByTestId('preset-select');
      const origin={model:await shell.getAttribute('data-model-id'),preset:await select.inputValue(),b:await page.getByTestId('param-slider-uniformBz').inputValue(),q:await page.getByTestId('param-slider-qOverM').inputValue()};
      assert.equal(origin.preset,'uniform-negative-charge');
      await page.keyboard.press('Control+k');await modal.waitFor({state:'visible'});
      const demo=page.getByTestId('demo-lesson-electromagnetism-energy');
      if(!await demo.isVisible())await demo.locator('xpath=ancestor::details/summary').click();
      await demo.click();await page.waitForFunction(()=>document.querySelectorAll('[data-testid="lesson-segment"]').length===3&&document.querySelector('[data-testid="btn-lesson-present"]')?.disabled===false);
      await page.getByTestId('lesson-select-1').click();
      await stage.locator('canvas').evaluate(c=>window.__pfRendererLife.hold(c));
      try{
        await page.getByTestId('btn-segment-preview').click();await waitMode(page,'story');
        await page.waitForFunction(()=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId==='em-induction-double-rod');
        await page.waitForFunction(id=>{const r=window.__pfRendererLife.retirement();return r?.id===id&&r.isLost&&r.lost===1&&!r.connected;},first);
      }finally{await page.evaluate(()=>window.__pfRendererLife.release());}
      if(!await stage.locator('canvas').isVisible())await page.getByTestId('btn-view-3d-fullscreen').click();
      const preview=await waitSpatial(page);assert.notEqual(preview,first);
      const exit=await leaveStage(page,preview);
      assert.equal(await shell.getAttribute('data-lesson-segment'),null);
      const restored={model:await shell.getAttribute('data-model-id'),preset:await select.inputValue(),b:await page.getByTestId('param-slider-uniformBz').inputValue(),q:await page.getByTestId('param-slider-qOverM').inputValue()};
      assert.deepEqual(restored,origin);
      return {first,preview,exit,origin,restored};
    });
    assert.equal(report.cases.length,14);
    assert.deepEqual(report.errors,[]);assert.deepEqual(report.externalRequests,[]);
    report.pass=true;return report;
  }catch(error){report.error=String(error);throw error;}
  finally{save();}
}
