import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from './visual-audit.mjs';

const model='mech-kinematics-chase';
const cases=[
  {id:'brake-safe-margin',events:[['reaction',.4],['equal-speed',3.9],['a-stop',5.4]]},
  {id:'catchup-acceleration',events:[['equal-speed',4],['crossing',4+4*Math.SQRT2]]},
  {id:'both-braking-lock',events:[['reaction',.5],['b-stop',3.5],['crossing',(27-Math.sqrt(6))/6],['a-stop',4.5]]}
];
const sizes=[[1280,720],[1920,1080],[2560,1440],[3840,2160]];
const themes=['chalkboard','projector'];
const out='artifacts/requalification-chat-luna-m01';
const dist='apps/web/dist';
const digest=b=>createHash('sha256').update(b).digest('hex');
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const build=JSON.parse(fs.readFileSync(path.join(dist,'t02-build-provenance.json'),'utf8'));
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
  const f=path.join(d,e.name);return e.isDirectory()?walk(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),digest(fs.readFileSync(f))]];
});
assert.equal(build.source,source);
assert.equal(build.run,process.env.GITHUB_RUN_ID);
assert.equal(build.distSha256,digest(JSON.stringify(walk(dist))));
assert.equal(build.indexSha256,digest(fs.readFileSync(path.join(dist,'index.html'))));
if(process.env.PHYSFORGE_PRODUCT_SHA)assert.equal(source,process.env.PHYSFORGE_PRODUCT_SHA);
fs.mkdirSync(out,{recursive:true});

const {server,origin}=await startDistServer();
const rows=[],photos={},interactions=[],motion=[],pageErrors=[],consoleErrors=[],external=[];
const overlap=(a,b)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
let browser,matrixContext,motionContext;
const attach=page=>{
  page.on('pageerror',e=>pageErrors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')consoleErrors.push(m.text());});
  page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))external.push(r.url());});
};
const settle=page=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const theme=async(page,target)=>{
  if(await page.locator('html').getAttribute('data-theme')===target)return;
  await page.getByTestId('btn-tools-menu').click();
  await page.getByTestId('btn-theme').click();
  await page.waitForFunction(t=>document.documentElement.dataset.theme===t,target);
  if(await page.getByTestId('tools-menu').isVisible())await page.getByTestId('btn-tools-menu').click();
  await settle(page);
};
const canvasOf=page=>page.getByTestId('simulation-canvas');
const read=page=>canvasOf(page).evaluate(c=>JSON.parse(c.dataset.chaseRendered||'null'));
const view=page=>canvasOf(page).evaluate(c=>JSON.parse(c.dataset.chaseViewport||'null'));
const shot=async(page,file)=>{
  const bytes=await page.screenshot({path:path.join(out,file)});
  photos[file]=digest(bytes);
  return file;
};
const waitInitial=async(page)=>{
  await page.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.chaseRendered||'null')?.t===0,undefined,{timeout:6000});
};
const presentationBoxes=async(page,id,w,h)=>{
  const boxes=await page.evaluate(()=>['fullscreen-title','fullscreen-formula','fullscreen-readouts','fullscreen-controls'].flatMap(name=>{
    const e=document.querySelector('[data-testid="'+name+'"]');if(!e)return [];
    const r=e.getBoundingClientRect();if(!r.width||!r.height||getComputedStyle(e).visibility==='hidden')return [];
    return [{name,left:r.left,top:r.top,right:r.right,bottom:r.bottom}];
  }));
  const names=new Set(boxes.map(b=>b.name));
  const context=JSON.stringify({id,w,h,boxes});
  for(const name of ['fullscreen-title','fullscreen-formula','fullscreen-controls'])assert.ok(names.has(name),context);
  for(const b of boxes)assert.ok(b.left>=-1&&b.top>=-1&&b.right<=w+1&&b.bottom<=h+1,context);
  for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++)assert.ok(!overlap(boxes[i],boxes[j]),context);
  return boxes;
};

try{
  browser=await launchBrowser();
  matrixContext=await browser.newContext({viewport:{width:1280,height:720},locale:'zh-CN',serviceWorkers:'block'});
  const page=await matrixContext.newPage();attach(page);
  await page.goto(origin+'/PhysForge/?model='+model);
  await page.waitForFunction(()=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId==='mech-kinematics-chase'&&document.querySelector('[data-testid="preset-select"] option[value="both-braking-lock"]'));
  for(const [w,h] of sizes){
    await page.setViewportSize({width:w,height:h});
    for(const t of themes){
      await theme(page,t);
      for(const scenario of cases){
        await selectPreset(page,scenario.id,true);await waitInitial(page);await settle(page);
        const state=await read(page),vp=await view(page);
        assert.ok(state&&Number.isFinite(state.xA)&&Number.isFinite(state.xB)&&Number.isFinite(state.deltaX),JSON.stringify({id:scenario.id,state}));
        assert.ok(vp&&vp.width>0&&vp.height>0&&vp.scale>0,JSON.stringify({id:scenario.id,vp}));
        const workbench=await shot(page,'M01-'+scenario.id+'-'+w+'x'+h+'-'+t+'-workbench.png');
        await page.getByTestId('btn-fullscreen-speech').click();await settle(page);
        assert.deepEqual(await read(page),state,scenario.id+' changed state when entering presentation');
        const boxes=await presentationBoxes(page,scenario.id,w,h);
        const presentation=await shot(page,'M01-'+scenario.id+'-'+w+'x'+h+'-'+t+'-presentation.png');
        rows.push({id:scenario.id,width:w,height:h,theme:t,workbench,presentation,state,viewport:vp,presentationBoxes:boxes});
        await page.getByTestId('btn-exit-fullscreen-speech').click();await settle(page);
        assert.deepEqual(await read(page),state,scenario.id+' changed state when leaving presentation');
      }
    }
  }

  await page.setViewportSize({width:1920,height:1080});await theme(page,'chalkboard');
  for(const scenario of cases){
    await selectPreset(page,scenario.id,true);await waitInitial(page);await settle(page);
    const canvas=canvasOf(page),initial=await read(page);
    const valueToggle=page.getByTestId('btn-toggle-formula-values');
    if(await valueToggle.getAttribute('aria-pressed')!=='true')await valueToggle.click();
    await settle(page);
    const formula=page.getByTestId('formula-card'),formulaBefore=await formula.innerText();
    const input=page.getByTestId('param-slider-xB0');
    const min=Number(await input.getAttribute('min')),max=Number(await input.getAttribute('max')),current=Number(await input.inputValue());
    const target=current+3<=max?current+3:current-3;
    assert.ok(target>=min&&target<=max,JSON.stringify({id:scenario.id,min,max,current,target}));
    await input.fill(String(target));
    await page.waitForFunction(x=>{const s=JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.chaseRendered||'null');return s?.t===0&&Math.abs(s.xB-x)<.11;},target,{timeout:6000});
    await settle(page);
    const changed=await read(page),formulaAfter=await formula.innerText();
    assert.equal(Number(await input.inputValue()),target);
    assert.notEqual(changed.xB,initial.xB);
    assert.notEqual(formulaAfter,formulaBefore,scenario.id+' numeric formula did not update');
    const resetView=await view(page),rect=await canvas.boundingBox();assert.ok(rect);
    await page.mouse.move(rect.x+rect.width*.7,rect.y+rect.height*.35);await page.mouse.wheel(0,-120);await settle(page);
    const zoomed=await view(page);
    assert.ok(zoomed.scale>resetView.scale,JSON.stringify({id:scenario.id,resetView,zoomed}));
    await page.mouse.move(rect.x+rect.width*.55,rect.y+rect.height*.55);await page.mouse.down();
    await page.mouse.move(rect.x+rect.width*.55+34,rect.y+rect.height*.55+18,{steps:8});await page.mouse.up();await settle(page);
    const panned=await view(page);
    assert.ok(Math.abs(panned.offsetX-zoomed.offsetX)>10||Math.abs(panned.offsetY-zoomed.offsetY)>10,JSON.stringify({id:scenario.id,zoomed,panned}));
    assert.equal(await canvas.getAttribute('data-chase-auto-fit'),'false');
    await page.getByTestId('btn-reset-view').click();
    await page.waitForFunction(()=>document.querySelector('[data-testid="simulation-canvas"]')?.dataset.chaseAutoFit==='true',undefined,{timeout:6000});
    await settle(page);
    const restored=await view(page);
    assert.ok(Math.abs(restored.scale-resetView.scale)<1e-6,JSON.stringify({id:scenario.id,resetView,restored}));
    assert.ok(Math.abs(restored.offsetX-resetView.offsetX)<1e-6&&Math.abs(restored.offsetY-resetView.offsetY)<1e-6,JSON.stringify({id:scenario.id,resetView,restored}));
    const details=page.locator('[data-testid="right-control-panel"] details').first();
    if(await details.getAttribute('open')===null)await details.locator('summary').click();
    const layer=page.getByRole('checkbox',{name:'A/B 质点示意'});
    assert.equal(await layer.count(),1,scenario.id+' missing car layer checkbox');
    const pixelsBefore=await canvas.evaluate(c=>c.toDataURL()),stateBefore=await read(page);
    await layer.uncheck();await settle(page);
    const pixelsAfter=await canvas.evaluate(c=>c.toDataURL());
    assert.notEqual(pixelsAfter,pixelsBefore,scenario.id+' car layer did not alter Canvas');
    assert.deepEqual(await read(page),stateBefore,scenario.id+' car layer mutated simulation state');
    await layer.check();await settle(page);
    interactions.push({id:scenario.id,initial,changed,formulaBefore,formulaAfter,resetView,zoomed,panned,restored,layerRestored:await canvas.getAttribute('data-chase-view')});
  }
  // Verify the on-demand vector layer while both cars have nonzero net force.
  await selectPreset(page,'both-braking-lock',true);await waitInitial(page);await settle(page);
  await page.getByTestId('btn-fullscreen-speech').click();await settle(page);
  const forcePlay=page.getByTestId('fullscreen-controls').getByTestId('btn-play-pause');
  await forcePlay.click();
  await page.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.chaseRendered||'null')?.t>=1,undefined,{timeout:6000});
  await forcePlay.click();await settle(page);
  const forceState=await read(page);
  assert.ok(forceState.t>=1&&forceState.aA<0&&forceState.aB<0,JSON.stringify({forceState}));
  const forceToggle=page.getByTestId('fullscreen-controls').getByTestId('btn-stage-fbd');
  assert.equal(await forceToggle.getAttribute('aria-pressed'),'false');
  const forceCanvas=canvasOf(page),forcePixelsBefore=await forceCanvas.evaluate(c=>c.toDataURL());
  await shot(page,'M01-both-braking-lock-net-force-off.png');
  await forceToggle.click();await settle(page);
  assert.equal(await forceToggle.getAttribute('aria-pressed'),'true');
  const forcePixelsAfter=await forceCanvas.evaluate(c=>c.toDataURL());
  assert.notEqual(forcePixelsAfter,forcePixelsBefore,'net-force vectors did not change Canvas');
  assert.deepEqual(await read(page),forceState,'force overlay mutated simulation state');
  await shot(page,'M01-both-braking-lock-net-force-on.png');
  await forceToggle.click();await settle(page);
  assert.deepEqual(await read(page),forceState,'hiding force overlay mutated simulation state');
  await page.getByTestId('btn-exit-fullscreen-speech').click();await settle(page);
  interactions.push({id:'both-braking-lock-net-force-overlay',time:forceState.t,aA:forceState.aA,aB:forceState.aB,
    forceOff:'M01-both-braking-lock-net-force-off.png',forceOn:'M01-both-braking-lock-net-force-on.png',statePreserved:true});
  await matrixContext.close();matrixContext=undefined;

  motionContext=await browser.newContext({viewport:{width:1920,height:1080},locale:'zh-CN',serviceWorkers:'block',recordVideo:{dir:out,size:{width:1920,height:1080}}});
  const recordingStartedAt=Date.now();
  const motionPage=await motionContext.newPage();attach(motionPage);
  let firstPlayAt=null;
  await motionPage.goto(origin+'/PhysForge/?model='+model);
  await motionPage.waitForFunction(()=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId==='mech-kinematics-chase'&&document.querySelector('[data-testid="preset-select"] option[value="both-braking-lock"]'));
  await theme(motionPage,'projector');
  const motionCanvas=canvasOf(motionPage);
  for(const scenario of cases){
    await selectPreset(motionPage,scenario.id,true);await waitInitial(motionPage);await settle(motionPage);
    await motionPage.locator('[data-testid="topbar"]').getByLabel('播放倍速').selectOption('2');
    await motionPage.getByTestId('btn-fullscreen-speech').click();await settle(motionPage);
    const play=motionPage.getByTestId('fullscreen-controls').getByTestId('btn-play-pause');
    const bracketRows=[];
    const stopAt=async target=>{
      await play.click();
      await motionPage.evaluate(target=>new Promise((resolve,reject)=>{
        const deadline=performance.now()+15000;
        const poll=()=>{
          const state=JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.chaseRendered||'null');
          if(state?.t>=target){
            document.querySelector('[data-testid="fullscreen-controls"] [data-testid="btn-play-pause"]')?.click();
            requestAnimationFrame(()=>requestAnimationFrame(resolve));
          }else if(performance.now()>deadline)reject(Error('No rendered chase time reached '+target));
          else requestAnimationFrame(poll);
        };
        requestAnimationFrame(poll);
      }),target);
      await settle(motionPage);
      const state=await read(motionPage);
      assert.ok(state.t>=target&&state.t<target+.1,JSON.stringify({id:scenario.id,target,state}));
      await motionPage.waitForTimeout(120);
      assert.deepEqual(await read(motionPage),state,scenario.id+' advanced while paused');
      return state;
    };
    for(const [event,time] of scenario.events){
      if(firstPlayAt===null)firstPlayAt=Date.now();
      const beforeState=await stopAt(time-.12);
      const beforeFile='M01-event-'+scenario.id+'-'+event+'-before.png';
      const before=await shot(motionPage,beforeFile);
      const afterState=await stopAt(time+.026);
      assert.ok(beforeState.t<time&&afterState.t>time,JSON.stringify({id:scenario.id,event,time,beforeState,afterState}));
      assert.ok(beforeState.xA!==afterState.xA||beforeState.xB!==afterState.xB,scenario.id+' did not move through '+event);
      const afterFile='M01-event-'+scenario.id+'-'+event+'-after.png';
      const after=await shot(motionPage,afterFile);
      bracketRows.push({event,analyticTime:time,before:{file:before,state:beforeState},after:{file:after,state:afterState}});
    }
    await motionPage.getByTestId('btn-exit-fullscreen-speech').click();await settle(motionPage);
    motion.push({id:scenario.id,brackets:bracketRows});
  }
  const videoHandle=motionPage.video();await motionContext.close();motionContext=undefined;
  assert.ok(firstPlayAt!==null,'No M01 preset entered playback');
  const videoFile=path.join(out,'M01-motion-all-presets.webm');
  const recordedVideo=await videoHandle.path();
  const trimStartSeconds=Math.max(0,(firstPlayAt-recordingStartedAt)/1000-.12);
  const ffmpegCache=path.resolve(process.env.PLAYWRIGHT_BROWSERS_PATH??path.join(process.env.HOME??'','.cache','ms-playwright'));
  const ffmpegPath=fs.readdirSync(ffmpegCache,{withFileTypes:true})
    .filter(entry=>entry.isDirectory()&&entry.name.startsWith('ffmpeg-'))
    .map(entry=>path.join(ffmpegCache,entry.name,'ffmpeg-linux'))
    .find(candidate=>fs.existsSync(candidate));
  assert.ok(ffmpegPath,'Playwright FFmpeg executable was not found in its browser cache');
  execFileSync(ffmpegPath,['-y','-ss',String(trimStartSeconds),'-i',recordedVideo,'-an','-c:v','libvpx-vp9','-deadline','realtime','-cpu-used','6','-crf','32','-b:v','0',videoFile],{stdio:'inherit'});
  const videoBytes=fs.readFileSync(videoFile);assert.ok(videoBytes.length>1000);
  for(const [file,sha] of Object.entries(photos))assert.equal(digest(fs.readFileSync(path.join(out,file))),sha,file);
  assert.equal(rows.length,4*themes.length*cases.length);
  assert.equal(motion.reduce((n,r)=>n+r.brackets.length,0),9);
  assert.equal(Object.keys(photos).length,rows.length*2+20);
  assert.deepEqual(pageErrors,[]);
  assert.deepEqual(consoleErrors,[]);
  assert.deepEqual(external,[]);
  fs.writeFileSync(path.join(out,'report.json'),JSON.stringify({
    source,build,browser:browser.version(),rows,interactions,motion,
    video:{file:path.basename(videoFile),trimStartSeconds,sha256:digest(videoBytes),bytes:videoBytes.length},
    photos,pageErrors,consoleErrors,external
  },null,2)+'\n');
}finally{
  await matrixContext?.close();await motionContext?.close();await browser?.close();
  await new Promise(resolve=>server.close(resolve));
}
