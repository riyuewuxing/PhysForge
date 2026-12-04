// Requalification candidate: all six presets, four CSS sizes, both themes and display modes.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from './visual-audit.mjs';

const model='mech-spring-separation';
const cases=[
  {id:'horizontal-natural-length-sep',initialComp:1,externalForce:0,params:{mass1:1,mass2:2,springK:30,inclineDeg:0,initialComp:1,externalForce:0},kind:'separation',separationTime:Math.PI/(2*Math.sqrt(10))},
  {id:'incline-spring-sep',initialComp:1.2,externalForce:0,params:{mass1:1,mass2:2,springK:40,inclineDeg:30,initialComp:1.2,externalForce:0},kind:'separation'},
  {id:'external-pull-early-sep',initialComp:1,externalForce:12,params:{mass1:1,mass2:2,springK:30,inclineDeg:0,initialComp:1,externalForce:12},kind:'separation',separationTime:Math.acos(3/7)/Math.sqrt(10)},
  {id:'spring-recontact',initialComp:1.2,externalForce:0,params:{mass1:1,mass2:2,springK:30,inclineDeg:30,initialComp:1.2,externalForce:0},kind:'recontact',separationTime:.7375949353217733,recontactTime:1.6103797957876382},
  {id:'spring-zero-tangent',initialComp:.98,externalForce:0,params:{mass1:1,mass2:2,springK:30,inclineDeg:30,initialComp:.98,externalForce:0},kind:'tangent'},
  {id:'spring-initial-release',initialComp:.4,externalForce:30,params:{mass1:1,mass2:2,springK:30,inclineDeg:30,initialComp:.4,externalForce:30},kind:'initial-release',separationTime:0}
];
const sizes=[[1280,720],[1920,1080],[2560,1440],[3840,2160]];
const themes=['chalkboard','projector'];
const out='artifacts/requalification-chat-luna-m08';
const dist='apps/web/dist';
const digest=b=>createHash('sha256').update(b).digest('hex');
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const build=JSON.parse(fs.readFileSync(path.join(dist,'t02-build-provenance.json'),'utf8'));
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
  const f=path.join(d,e.name);return e.isDirectory()?walk(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),digest(fs.readFileSync(f))]];
});
const expectedReleaseTime=p=>{
  const M=p.mass1+p.mass2,gSin=9.8*Math.sin(p.inclineDeg*Math.PI/180);
  const eq=(p.externalForce-M*gSin)/p.springK,crit=-p.mass1*p.externalForce/(p.mass2*p.springK),s0=-p.initialComp;
  const eps=32*Number.EPSILON*Math.max(1,Math.abs(eq),Math.abs(crit),Math.abs(s0));
  if(s0>crit+eps)return 0;
  if(Math.abs(s0-crit)<=eps)return 0;
  const A=s0-eq,maximum=2*eq-s0;
  if(maximum<=crit+eps)return null;
  const cosine=(crit-eq)/A;
  const sine=Math.sqrt(Math.max(0,(maximum-crit)*(crit-s0)))/Math.abs(A);
  return Math.atan2(sine,cosine)/Math.sqrt(p.springK/M);
};
for(const item of cases)if(item.separationTime===undefined)item.separationTime=expectedReleaseTime(item.params);
assert.ok(cases.slice(0,4).every(item=>Number.isFinite(item.separationTime)&&item.separationTime>0));
assert.equal(cases[4].separationTime,null);
assert.equal(cases[5].separationTime,0);
assert.equal(build.source,source);
assert.equal(build.run,process.env.GITHUB_RUN_ID);
assert.equal(build.distSha256,digest(JSON.stringify(walk(dist))));
assert.equal(build.indexSha256,digest(fs.readFileSync(path.join(dist,'index.html'))));
if(process.env.PHYSFORGE_PRODUCT_SHA)assert.equal(source,process.env.PHYSFORGE_PRODUCT_SHA);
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
const read=page=>canvasOf(page).evaluate(c=>JSON.parse(c.dataset.springRendered||'null'));
const readView=page=>canvasOf(page).evaluate(c=>JSON.parse(c.dataset.springViewport||'null'));
const shot=async(page,file)=>{
  const bytes=await page.screenshot({path:path.join(out,file)});
  photos[file]=digest(bytes);
  return file;
};
const waitPreset=async(page,item)=>{
  await selectPreset(page,item.id,true);
  await page.waitForFunction(([comp,force])=>{
    const app=document.querySelector('[data-testid="app-shell"]');
    const s=JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.springRendered||'null');
    return app?.dataset.modelId==='mech-spring-separation'&&s?.t===0&&s.initialComp===comp&&s.externalForce===force;
  },[item.initialComp,item.externalForce],{timeout:7000});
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
const sync=async page=>{
  const presentation=await page.getByTestId('fullscreen-formula').count()>0;
  try{
    await page.waitForFunction(presentation=>{
      const canvas=document.querySelector('[data-testid="simulation-canvas"]');
      const state=JSON.parse(canvas?.dataset.springRendered||'null');
      if(!state)return false;
      if(presentation){
        const line=document.querySelector('[data-readout-id="contact"]');
        if(!line)return false;
        const values=[...(line.innerText||'').replaceAll('−','-').matchAll(/-?\d+\.\d{3}/g)].map(m=>Number(m[0]));
        return [state.normalForceN,state.a1,state.a2].every(expected=>values.some(actual=>Math.abs(actual-expected)<.00051));
      }
      const readout=Number(document.querySelector('[data-testid="spring-readouts"]')?.dataset.sampleTime);
      const plot=Number(document.querySelector('[data-testid="uplot-container"]')?.dataset.lastSampleT);
      return Number.isFinite(readout)&&Math.abs(state.t-readout)<1e-10&&Number.isFinite(plot)&&Math.abs(state.t-plot)<1e-10;
    },presentation,{timeout:6000});
  }catch(error){
    const diagnostic=await page.evaluate(presentation=>{
      const canvas=document.querySelector('[data-testid="simulation-canvas"]');
      const state=JSON.parse(canvas?.dataset.springRendered||'null');
      const line=document.querySelector('[data-readout-id="contact"]');
      const all=[...document.querySelectorAll('[data-readout-id]')].map(el=>({id:el.getAttribute('data-readout-id'),text:el.innerText}));
      return {presentation,state,lineText:line?.innerText,all,formulaText:document.querySelector('[data-testid="fullscreen-formula"]')?.innerText,
        workbenchReadout:document.querySelector('[data-testid="spring-readouts"]')?.dataset.sampleTime,
        plot:document.querySelector('[data-testid="uplot-container"]')?.dataset.lastSampleT};
    },presentation);
    throw Error('M08 sync diagnostic '+JSON.stringify(diagnostic)+'; '+String(error));
  }
  return read(page);
};
const waitUntil=async(page,target)=>{
  const play=page.getByTestId('fullscreen-controls').getByTestId('btn-play-pause');
  firstPlayAt=firstPlayAt??Date.now();
  await play.click();
  await page.evaluate(target=>new Promise((resolve,reject)=>{
    const deadline=performance.now()+15000;
    const poll=()=>{
      const state=JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.springRendered||'null');
      if(state&&state.t>=target){
        document.querySelector('[data-testid="fullscreen-controls"] [data-testid="btn-play-pause"]')?.click();
        requestAnimationFrame(()=>requestAnimationFrame(resolve));
      }else if(performance.now()>deadline)reject(Error('No rendered spring time reached '+target));
      else requestAnimationFrame(poll);
    };
    requestAnimationFrame(poll);
  }),target);
  await settle(page);
  const state=await sync(page);
  assert.ok(state.t>=target&&state.t<target+.1,JSON.stringify({target,state}));
  await page.waitForTimeout(120);
  assert.deepEqual(await read(page),state,'spring state advanced while paused');
  return state;
};

try{
  browser=await launchBrowser();
  matrixContext=await browser.newContext({viewport:{width:1280,height:720},locale:'zh-CN',serviceWorkers:'block'});
  const page=await matrixContext.newPage();attach(page);
  await page.goto(origin+'/PhysForge/?model='+model);
  await page.waitForFunction(()=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId==='mech-spring-separation'
    &&document.querySelector('[data-testid="preset-select"] option[value="spring-initial-release"]'));
  for(const [w,h] of sizes){
    await page.setViewportSize({width:w,height:h});
    for(const t of themes){
      await setTheme(page,t);
      for(const item of cases){
        await waitPreset(page,item);await settle(page);
        const state=await read(page);
        assert.ok(state&&Number.isFinite(state.s1)&&Number.isFinite(state.s2)&&Number.isFinite(state.gap),JSON.stringify({id:item.id,state}));
        assert.ok(state.gap>=-1e-9,JSON.stringify({id:item.id,state}));
        const workbench=item.id+'-'+w+'x'+h+'-'+t+'-workbench.png';
        await shot(page,workbench);
        await page.getByTestId('btn-fullscreen-speech').click();await settle(page);
        assert.deepEqual(await read(page),state,item.id+' changed state entering presentation');
        const boxes=await presentationBoxes(page,item.id,w,h);
        const presentation=item.id+'-'+w+'x'+h+'-'+t+'-presentation.png';
        await shot(page,presentation);
        rows.push({id:item.id,width:w,height:h,theme:t,state,workbench,presentation,boxes});
        await page.getByTestId('btn-exit-fullscreen-speech').click();await settle(page);
        assert.deepEqual(await read(page),state,item.id+' changed state leaving presentation');
      }
    }
  }
  assert.equal(rows.length,cases.length*sizes.length*themes.length);

  await page.setViewportSize({width:1920,height:1080});await setTheme(page,'chalkboard');
  for(const item of cases){
    await waitPreset(page,item);await settle(page);
    const initial=await read(page);
    const values=page.getByTestId('btn-toggle-formula-values');
    if(await values.getAttribute('aria-pressed')!=='true')await values.click();
    const formula=page.getByTestId('formula-card');
    const formulaBefore=await formula.innerText();
    const details=page.locator('[data-testid="right-control-panel"] details').first();
    if(await details.getAttribute('open')===null)await details.locator('summary').click();
    const input=page.getByTestId('param-slider-initialComp');
    const min=Number(await input.getAttribute('min')),max=Number(await input.getAttribute('max'));
    const current=Number(await input.inputValue()),step=Number(await input.getAttribute('step'));
    const target=current+step<=max?current+step:current-step;
    assert.ok(target>=min&&target<=max,JSON.stringify({id:item.id,min,max,current,target}));
    await page.getByTestId('right-control-panel').waitFor({state:'visible'});
    await input.scrollIntoViewIfNeeded();
    await input.focus();
    await input.fill(String(target));
    await page.waitForFunction(x=>{
      const s=JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.springRendered||'null');
      return s?.t===0&&Math.abs(s.initialComp-x)<1e-9;
    },target,{timeout:6000});
    await settle(page);
    const changed=await read(page),formulaAfter=await formula.innerText();
    assert.equal(Number(await input.inputValue()),target);
    assert.notEqual(changed.initialComp,initial.initialComp,item.id+' slider did not change the rendered parameters');
    assert.notEqual(formulaAfter,formulaBefore,item.id+' numeric formulas did not update');
    const c=canvasOf(page),beforeView=await readView(page),rect=await c.boundingBox();assert.ok(rect);
    await page.mouse.move(rect.x+rect.width*.7,rect.y+rect.height*.35);await page.mouse.wheel(0,-120);await settle(page);
    const zoomed=await readView(page);
    assert.ok(zoomed.scale>beforeView.scale,JSON.stringify({id:item.id,beforeView,zoomed}));
    await page.mouse.move(rect.x+rect.width*.55,rect.y+rect.height*.55);await page.mouse.down();
    await page.mouse.move(rect.x+rect.width*.55+34,rect.y+rect.height*.55+18,{steps:8});await page.mouse.up();await settle(page);
    const panned=await readView(page);
    assert.ok(Math.abs(panned.offsetX-zoomed.offsetX)>10||Math.abs(panned.offsetY-zoomed.offsetY)>10,JSON.stringify({id:item.id,zoomed,panned}));
    assert.equal(await c.getAttribute('data-spring-auto-fit'),'false',item.id+' stayed in auto-fit after a manual pan');
    await page.getByTestId('btn-reset-view').click();
    await page.waitForFunction(()=>document.querySelector('[data-testid="simulation-canvas"]')?.dataset.springAutoFit==='true',undefined,{timeout:6000});
    await settle(page);
    const restored=await readView(page);
    assert.ok(Math.abs(restored.scale-beforeView.scale)<1e-6&&Math.abs(restored.offsetX-beforeView.offsetX)<1e-6&&Math.abs(restored.offsetY-beforeView.offsetY)<1e-6,
      JSON.stringify({id:item.id,beforeView,restored}));
    const layer=page.getByRole('checkbox',{name:'实际受力矢量（同力标尺）'});
    assert.equal(await layer.count(),1,item.id+' missing force-vector layer');
    const pixelsBefore=await c.evaluate(el=>el.toDataURL()),stateBefore=await read(page);
    const forceOff=item.id+'-force-layer-off.png';await shot(page,forceOff);
    await layer.check();await settle(page);
    const pixelsAfter=await c.evaluate(el=>el.toDataURL());
    assert.notEqual(pixelsAfter,pixelsBefore,item.id+' force-vector layer did not change the Canvas');
    assert.deepEqual(await read(page),stateBefore,item.id+' force layer mutated simulation state');
    const forceOn=item.id+'-force-layer-on.png';await shot(page,forceOn);
    await layer.uncheck();await settle(page);
    assert.deepEqual(await read(page),stateBefore,item.id+' hiding the force layer mutated simulation state');
    interactions.push({id:item.id,initial,changed,formulaBefore,formulaAfter,beforeView,zoomed,panned,restored,forceOff,forceOn,statePreserved:true});
  }
  await waitPreset(page,cases[2]);await settle(page);
  await page.getByTestId('btn-fullscreen-speech').click();await settle(page);
  const overlayButton=page.getByTestId('fullscreen-controls').getByTestId('btn-stage-fbd');
  assert.equal(await overlayButton.getAttribute('aria-pressed'),'false');
  const overlayState=await read(page),overlayCanvas=canvasOf(page);
  const overlayBefore=await overlayCanvas.evaluate(el=>el.toDataURL());
  const overlayOff='M08-external-pull-auto-fbd-off.png';await shot(page,overlayOff);
  await overlayButton.click();await settle(page);
  assert.equal(await overlayButton.getAttribute('aria-pressed'),'true');
  assert.notEqual(await overlayCanvas.evaluate(el=>el.toDataURL()),overlayBefore,'M08 Auto-FBD did not draw force vectors');
  assert.deepEqual(await read(page),overlayState,'M08 Auto-FBD changed physical state');
  const overlayOn='M08-external-pull-auto-fbd-on.png';await shot(page,overlayOn);
  await overlayButton.click();await settle(page);
  assert.deepEqual(await read(page),overlayState,'hiding M08 Auto-FBD changed physical state');
  interactions.push({id:'external-pull-auto-fbd',state:overlayState,off:overlayOff,on:overlayOn,statePreserved:true});
  await matrixContext.close();matrixContext=undefined;

  motionContext=await browser.newContext({viewport:{width:1920,height:1080},locale:'zh-CN',serviceWorkers:'block',recordVideo:{dir:out,size:{width:1920,height:1080}}});
  const recordingStartedAt=Date.now(),motionPage=await motionContext.newPage();attach(motionPage);

  await motionPage.goto(origin+'/PhysForge/?model='+model);
  await motionPage.waitForFunction(()=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId==='mech-spring-separation');
  await setTheme(motionPage,'projector');
  for(const item of cases){
    await selectPreset(motionPage,item.id,true);
    await motionPage.waitForFunction(([comp,force])=>{
      const s=JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.springRendered||'null');
      return s?.t===0&&s.initialComp===comp&&s.externalForce===force;
    },[item.initialComp,item.externalForce],{timeout:7000});
    await settle(motionPage);
    const speed=motionPage.locator('[data-testid="topbar"]').getByLabel('播放倍速');
    await speed.selectOption('2');
    const expand=motionPage.getByTestId('btn-expand-oscilloscope');if(await expand.isVisible())await expand.click();
    await motionPage.getByTestId('btn-fullscreen-speech').click();await settle(motionPage);
    const play=motionPage.getByTestId('fullscreen-controls').getByTestId('btn-play-pause');
    const frames=[];
    if(item.kind==='separation'||item.kind==='recontact'){
      const before=await waitUntil(motionPage,item.separationTime-.08);
      assert.ok(before.separated===0&&before.t<item.separationTime,JSON.stringify({id:item.id,before}));
      const beforeFile='M08-'+item.id+'-separation-before.png';await shot(motionPage,beforeFile);
      const after=await waitUntil(motionPage,item.separationTime+.04);
      assert.equal(after.separated,1,JSON.stringify({id:item.id,after}));
      assert.ok(Math.abs(after.separationTime-item.separationTime)<1e-8,JSON.stringify({id:item.id,after,expected:item.separationTime}));
      assert.ok(after.gap>=-1e-9&&after.normalForceN===0,JSON.stringify({id:item.id,after}));
      const afterFile='M08-'+item.id+'-separation-after.png';await shot(motionPage,afterFile);
      frames.push({event:'separation',time:item.separationTime,before:{file:beforeFile,state:before},after:{file:afterFile,state:after}});
      if(item.kind==='recontact'){
        const pre=await waitUntil(motionPage,item.recontactTime-.06);
        assert.ok(pre.gap>0&&pre.terminal===0,JSON.stringify({pre}));
        const preFile='M08-'+item.id+'-recontact-before.png';await shot(motionPage,preFile);
        firstPlayAt=firstPlayAt??Date.now();
        await play.click();
        await motionPage.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.springRendered||'null')?.terminal===1,undefined,{timeout:12000});
        await settle(motionPage);
        const hit=await sync(motionPage);
        assert.ok(Math.abs(hit.t-item.recontactTime)<1e-8&&Math.abs(hit.gap)<1e-9&&hit.terminal===1,JSON.stringify({hit,expected:item.recontactTime}));
        assert.ok(Math.abs(hit.relativeVelocity+3.6548648049950065)<1e-8,JSON.stringify({hit}));
        const hitFile='M08-'+item.id+'-recontact-terminal.png';await shot(motionPage,hitFile);
        frames.push({event:'recontact',time:item.recontactTime,before:{file:preFile,state:pre},after:{file:hitFile,state:hit}});
      }
    }else if(item.kind==='tangent'){
      const initial=await read(motionPage);
      assert.ok(initial.separated===0&&initial.normalForceN>0,JSON.stringify({initial}));
      const tangent=await waitUntil(motionPage,1.12);
      assert.ok(tangent.separated===0&&tangent.gap===0&&tangent.normalForceN>=0,JSON.stringify({tangent}));
      const file='M08-'+item.id+'-zero-force-tangent-remains-in-contact.png';await shot(motionPage,file);
      frames.push({event:'zero-force-tangent-no-separation',time:tangent.t,state:tangent,file});
    }else{
      const initial=await read(motionPage);
      assert.ok(initial.separated===1&&initial.separationTime===0&&initial.normalForceN===0,JSON.stringify({initial}));
      const initialFile='M08-'+item.id+'-initial-release.png';await shot(motionPage,initialFile);
      const open=await waitUntil(motionPage,.22);
      assert.ok(open.separated===1&&open.gap>0&&Math.abs(open.energyResidual)<1e-8,JSON.stringify({open}));
      const openFile='M08-'+item.id+'-opened-gap.png';await shot(motionPage,openFile);
      frames.push({event:'infeasible-initial-contact-release',time:0,file:initialFile,state:initial});
      frames.push({event:'free-phase-gap',time:open.t,file:openFile,state:open});
    }
    motion.push({id:item.id,frames});
    await motionPage.getByTestId('btn-exit-fullscreen-speech').click();await settle(motionPage);
  }
  const videoHandle=motionPage.video();await motionContext.close();motionContext=undefined;
  assert.ok(firstPlayAt!==null,'No M08 preset entered actual playback');
  const videoFile=path.join(out,'M08-motion-all-presets.webm'),recordedVideo=await videoHandle.path();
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
  assert.equal(interactions.filter(i=>i.id!=='external-pull-auto-fbd'&&i.forceOn).length,6);
  assert.equal(motion.length,6);
  console.log('M08 motion manifest',JSON.stringify({cases:motion.map(item=>({id:item.id,events:item.frames.map(frame=>frame.event)})),photos:Object.keys(photos).filter(name=>name.startsWith('M08-'))}));
  assert.equal(motion.reduce((n,item)=>n+item.frames.length,0),8);
  assert.equal(Object.keys(photos).filter(name=>name.startsWith('M08-')&&!name.includes('auto-fbd')).length,13);
  assert.equal(Object.keys(photos).length,rows.length*2+14+13);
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


