import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { launchBrowser, selectPreset, startDistServer } from './visual-audit.mjs';

const model='mech-dynamic-equilibrium';
const presets=['dead-knot-triangle','active-pulley-symmetry','similar-triangle-support','hemisphere-suspended-rope','hinged-rod-compression-tension','fixed-rod-support-moment'];
const sizes=[[1280,720],[1920,1080],[2560,1440],[3840,2160]];
const themes=['chalkboard','projector'];
const out='artifacts/requalification-chat-luna-m02',dist='apps/web/dist';
const digest=b=>createHash('sha256').update(b).digest('hex');
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const build=JSON.parse(fs.readFileSync(path.join(dist,'t02-build-provenance.json'),'utf8'));
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
  const f=path.join(d,e.name);return e.isDirectory()?walk(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),digest(fs.readFileSync(f))]];
});
assert.equal(build.source,source);assert.equal(build.run,process.env.GITHUB_RUN_ID);
assert.equal(build.distSha256,digest(JSON.stringify(walk(dist))));
assert.equal(build.indexSha256,digest(fs.readFileSync(path.join(dist,'index.html'))));
if(process.env.PHYSFORGE_PRODUCT_SHA)assert.equal(source,process.env.PHYSFORGE_PRODUCT_SHA);
fs.mkdirSync(out,{recursive:true});
const {server,origin}=await startDistServer();
const rows=[],photos={},interactions=[],motion=[],pageErrors=[],external=[];
const overlap=(a,b)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
let browser,matrixContext,motionContext;
const attach=page=>{
  page.on('pageerror',e=>pageErrors.push(e.message));
  page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))external.push(r.url());});
};
const settle=page=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const theme=async(page,target)=>{
  if(await page.locator('html').getAttribute('data-theme')===target)return;
  await page.getByTestId('btn-tools-menu').click();await page.getByTestId('btn-theme').click();
  await page.waitForFunction(t=>document.documentElement.dataset.theme===t,target);
  if(await page.getByTestId('tools-menu').isVisible())await page.getByTestId('btn-tools-menu').click();
  await settle(page);
};
const read=page=>page.getByTestId('simulation-canvas').evaluate(c=>JSON.parse(c.dataset.equilibriumRendered||'null'));
const view=page=>page.getByTestId('simulation-canvas').evaluate(c=>JSON.parse(c.dataset.equilibriumViewport||'null'));
const shot=async(page,id,w,h,t,mode)=>{
  const file='M02-'+id+'-'+w+'x'+h+'-'+t+'-'+mode+'.png';
  const bytes=await page.screenshot({path:path.join(out,file)});photos[file]=digest(bytes);return file;
};
const fullscreenBoxes=async(page,id,w,h)=>{
  const boxes=await page.evaluate(()=>['fullscreen-title','fullscreen-formula','fullscreen-readouts','fullscreen-controls'].flatMap(name=>{
    const e=document.querySelector('[data-testid="'+name+'"]');if(!e)return [];
    const r=e.getBoundingClientRect();if(!r.width||!r.height||getComputedStyle(e).visibility==='hidden')return [];
    return [{name,left:r.left,top:r.top,right:r.right,bottom:r.bottom}];
  }));
  const context=JSON.stringify({id,w,h,boxes});
  for(const b of boxes)assert.ok(b.left>=-1&&b.top>=-1&&b.right<=w+1&&b.bottom<=h+1,context);
  for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++)assert.ok(!overlap(boxes[i],boxes[j]),context);
  return boxes;
};

try{
  browser=await launchBrowser();
  matrixContext=await browser.newContext({viewport:{width:1280,height:720},locale:'zh-CN',serviceWorkers:'block'});
  const page=await matrixContext.newPage();attach(page);
  await page.goto(origin+'/PhysForge/?model='+model);
  await page.waitForFunction(()=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId==='mech-dynamic-equilibrium'&&document.querySelector('[data-testid="preset-select"] option[value="fixed-rod-support-moment"]'));
  for(const [w,h] of sizes){
    await page.setViewportSize({width:w,height:h});
    for(const t of themes){
      await theme(page,t);
      for(const id of presets){
        await selectPreset(page,id,true);await settle(page);
        const state=await read(page),vp=await view(page);
        assert.ok(state&&state.solutionDefined===1,JSON.stringify({id,state}));
        assert.ok(vp&&vp.width>0&&vp.height>0,JSON.stringify({id,vp}));
        await page.getByTestId('param-slider-sweepAngleDeg').waitFor({state:'visible'});
        const workbench=await shot(page,id,w,h,t,'workbench');
        await page.getByTestId('btn-fullscreen-speech').click();await settle(page);
        assert.deepEqual(await read(page),state,JSON.stringify({id,w,h,t,mode:'presentation-mutated-state'}));
        const boxes=await fullscreenBoxes(page,id,w,h);
        const presentation=await shot(page,id,w,h,t,'presentation');
        rows.push({id,width:w,height:h,theme:t,workbench,presentation,state,viewport:vp,presentationBoxes:boxes});
        await page.getByTestId('btn-exit-fullscreen-speech').click();await settle(page);
        assert.deepEqual(await read(page),state);
      }
    }
  }

  await page.setViewportSize({width:1920,height:1080});await theme(page,'chalkboard');
  for(const id of presets){
    await selectPreset(page,id,true);await settle(page);
    const canvas=page.getByTestId('simulation-canvas'),initial=await read(page);
    const formula=page.getByTestId('formula-card');
    const valueToggle=page.getByTestId('btn-toggle-formula-values');
    if(await valueToggle.getAttribute('aria-pressed')!=='true')await valueToggle.click();
    await settle(page);
    assert.equal(await valueToggle.getAttribute('aria-pressed'),'true');
    const formulaBefore=await formula.innerText();
    const input=page.getByTestId('param-slider-sweepAngleDeg');
    const min=Number(await input.getAttribute('min')),max=Number(await input.getAttribute('max')),current=Number(await input.inputValue());
    const target=current+2<=max?current+2:current-2;
    assert.ok(target>=min&&target<=max,JSON.stringify({id,min,max,current,target}));
    await input.fill(String(target));
    await page.waitForFunction(a=>{const s=JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.equilibriumRendered||'null');return s?.t===0&&Math.abs(s.angleDeg-a)<.11;},target,{timeout:6000});
    await settle(page);
    const changed=await read(page),formulaAfter=await formula.innerText();
    assert.equal(Number(await input.inputValue()),target);
    assert.notEqual(changed.angleDeg,initial.angleDeg);
    assert.notEqual(formulaAfter,formulaBefore,JSON.stringify({id,formulaBefore,formulaAfter}));
    const resetView=await view(page),rect=await canvas.boundingBox();assert.ok(rect);
    await page.mouse.move(rect.x+rect.width*.7,rect.y+rect.height*.35);await page.mouse.wheel(0,-120);await settle(page);
    const zoomed=await view(page);assert.ok(zoomed.scale>resetView.scale,JSON.stringify({id,resetView,zoomed}));
    await page.mouse.move(rect.x+rect.width*.55,rect.y+rect.height*.55);await page.mouse.down();
    await page.mouse.move(rect.x+rect.width*.55+34,rect.y+rect.height*.55+18,{steps:8});await page.mouse.up();await settle(page);
    const panned=await view(page);
    assert.ok(Math.abs(panned.offsetX-zoomed.offsetX)>10||Math.abs(panned.offsetY-zoomed.offsetY)>10,JSON.stringify({id,zoomed,panned}));
    await page.getByTestId('btn-reset-view').click();await settle(page);
    const restored=await view(page);
    assert.ok(Math.abs(restored.scale-resetView.scale)<1e-6,JSON.stringify({id,resetView,restored}));
    assert.ok(Math.abs(restored.offsetX-resetView.offsetX)<1e-6&&Math.abs(restored.offsetY-resetView.offsetY)<1e-6,JSON.stringify({id,resetView,restored}));
    const details=page.locator('[data-testid="right-control-panel"] details').first();
    const layer=page.getByTestId('equilibrium-layer-triangle');
    if(await details.getAttribute('open')===null)await details.locator('summary').click();
    const pixelBefore=await canvas.evaluate(c=>c.toDataURL()),stateBefore=await read(page);
    await layer.uncheck();await settle(page);
    const pixelAfter=await canvas.evaluate(c=>c.toDataURL());
    assert.notEqual(pixelAfter,pixelBefore,id+' triangle layer did not alter Canvas');
    assert.equal(await canvas.getAttribute('data-equilibrium-view'),'none');
    assert.deepEqual(await read(page),stateBefore);
    await layer.check();await settle(page);
    interactions.push({id,initial,changed,formulaBefore,formulaAfter,resetView,zoomed,panned,restored,layerRestored:await canvas.getAttribute('data-equilibrium-view')});
  }
  assert.equal(interactions.length,presets.length);
  await matrixContext.close();matrixContext=undefined;

  motionContext=await browser.newContext({viewport:{width:1920,height:1080},locale:'zh-CN',serviceWorkers:'block',recordVideo:{dir:out,size:{width:1920,height:1080}}});
  const motionPage=await motionContext.newPage();attach(motionPage);
  // Hide the application's remembered default model until the requested M02 route is live.
  await motionPage.addInitScript(()=>{if(document.documentElement)document.documentElement.style.opacity='0';});
  await motionPage.goto(origin+'/PhysForge/?model='+model);
  await motionPage.waitForFunction(()=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId==='mech-dynamic-equilibrium'&&JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.equilibriumRendered||'null')?.t===0);
  await motionPage.evaluate(()=>{document.documentElement.style.opacity='1';});
  await theme(motionPage,'projector');
  for(const id of presets){
    await selectPreset(motionPage,id,true);await settle(motionPage);
    await motionPage.getByTestId('btn-fullscreen-speech').click();await settle(motionPage);
    const initial=await read(motionPage),formula=motionPage.getByTestId('fullscreen-formula');
    const formulaBefore=await formula.innerText(),play=motionPage.getByTestId('fullscreen-controls').getByTestId('btn-play-pause');
    await play.click();const samples=[];let lastFormula=formulaBefore;
    for(const target of [.25,.55,.85]){
      await motionPage.waitForFunction(t=>{const s=JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.equilibriumRendered||'null');return s&&s.t>=t;},target,{timeout:10000});
      await settle(motionPage);const state=await read(motionPage);
      assert.ok(state.t>=target&&Math.abs(state.angleDeg-initial.angleDeg)>.1,JSON.stringify({id,initial,state,target}));
      const formulaText=await formula.innerText();assert.notEqual(formulaText,lastFormula,JSON.stringify({id,state,formulaText,lastFormula}));
      const file='M02-motion-'+id+'-t'+Math.round(state.t*1000)+'ms.png';
      const bytes=await motionPage.screenshot({path:path.join(out,file)});photos[file]=digest(bytes);
      samples.push({file,state,formulaText,wallMs:await motionPage.evaluate(()=>performance.now())});lastFormula=formulaText;
    }
    await play.click();await settle(motionPage);const stopped=await read(motionPage);
    await motionPage.waitForTimeout(120);assert.deepEqual(await read(motionPage),stopped,id+' advanced while paused');
    await motionPage.getByTestId('btn-exit-fullscreen-speech').click();await settle(motionPage);
    motion.push({id,initial,samples,stopped,formulaBefore});
  }
  const videoHandle=motionPage.video();await motionContext.close();motionContext=undefined;
  const videoFile=path.join(out,'M02-motion-all-presets.webm');
  const recordedVideo=await videoHandle.path();
  const trimStartSeconds=0.4;
  const ffmpegCache=path.resolve(process.env.PLAYWRIGHT_BROWSERS_PATH??path.join(process.env.HOME??'','.cache','ms-playwright'));
  const ffmpegPath=fs.readdirSync(ffmpegCache,{withFileTypes:true})
    .filter(entry=>entry.isDirectory()&&entry.name.startsWith('ffmpeg-'))
    .map(entry=>path.join(ffmpegCache,entry.name,'ffmpeg-linux'))
    .find(candidate=>fs.existsSync(candidate));
  assert.ok(ffmpegPath,'Playwright FFmpeg executable was not found in its browser cache');
  execFileSync(ffmpegPath,['-y','-ss',String(trimStartSeconds),'-i',recordedVideo,'-an','-c:v','libvpx-vp9','-deadline','realtime','-cpu-used','6','-crf','32','-b:v','0',videoFile],{stdio:'inherit'});
  const videoBytes=fs.readFileSync(videoFile);assert.ok(videoBytes.length>1000);
  assert.deepEqual(pageErrors,[]);assert.deepEqual(external,[]);
  assert.equal(rows.length,sizes.length*themes.length*presets.length);
  assert.equal(motion.reduce((n,r)=>n+r.samples.length,0),presets.length*3);
  for(const [file,sha] of Object.entries(photos))assert.equal(digest(fs.readFileSync(path.join(out,file))),sha,file);
  assert.equal(Object.keys(photos).length,rows.length*2+presets.length*3);
  fs.writeFileSync(path.join(out,'report.json'),JSON.stringify({
    source,build,browser:browser.version(),rows,interactions,motion,
    video:{file:path.basename(videoFile),trimStartSeconds,sha256:digest(videoBytes),bytes:videoBytes.length},
    photos,pageErrors,external
  },null,2)+'\n');
}finally{
  await matrixContext?.close();await motionContext?.close();await browser?.close();
  await new Promise(resolve=>server.close(resolve));
}