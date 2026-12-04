import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
import {digest,exactBuild,preset,near,modelUrl,instrument,noErrors,selectPreset,shot,settle,tools,readState,readView,law} from './requalification-e04-ideal-cap-common.mjs';

const out='artifacts/e04-ideal-cap-live-controls';fs.mkdirSync(out,{recursive:true});
const viewport={width:1280,height:720},target=2.20;
const report={preset,scope:'One actual ideal-cap battery-free circuit: short native 1× ground playback past the classroom window transition; model energy and remaining real F interactions. No battery/capacitor or legacy full matrix rerun.',
  history:{componentOracleRun:46939619081,componentOracleArtifact:15640225547,oldNativeViewportSet:15759914127},
  status:'NOT_RUN',phase:{},images:[],motion:null,controls:{},pageErrors:[],consoleErrors:[],external:[]};
let browser,server,ctx,runPage,video,recDir,page,firstError;
const phase=async(name,fn)=>{
  report.phase[name]='STARTED';
  try{await fn();report.phase[name]='COMPLETED';}
  catch(e){report.phase[name]='FAILED';throw e;}
};
async function expectTime(page,t){
  await page.waitForFunction(n=>Math.abs((JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.inductionRendered||'null')?.t??-1)-n)<1e-7,t,{timeout:8000});
}
const playButton=page=>page.getByTestId('btn-play-pause');
const speedSelect=page=>page.getByLabel('播放倍速');
async function pauseAfter(page,t){
  const play=playButton(page);
  await play.click();
  await page.waitForFunction(n=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.inductionRendered||'null')?.t>=n,t,{timeout:15000});
  assert.equal(await play.getAttribute('aria-label'),'暂停');await play.click();
  await page.waitForFunction(()=>document.querySelector('[data-testid=btn-play-pause]')?.getAttribute('aria-label')==='运行',undefined,{timeout:7000});
  await settle(page);return readState(page);
}
async function saveVideo(){
  await ctx?.close();ctx=null;
  if(!video)return;
  const file='single-rod-ideal-cap-constant-force-native.webm',dest=path.join(out,file);
  await video.saveAs(dest);video=null;
  const b=fs.readFileSync(dest);
  report.video={file,sha256:digest(b),bytes:b.length,
    source:'Original Playwright recordVideo of the actual 1280x720 browser first ready, one unretimed 1× playback, and paused tail. Not generated from screenshot frames.'};
  assert.ok(b.length>100000);
  assert.deepEqual([...b.subarray(0,4)],[0x1a,0x45,0xdf,0xa3]);
}
try{
  exactBuild(report);
  const local=await startDistServer();server=local.server;
  browser=await launchBrowser();report.browser=browser.version();
  await phase('native playback and independent ideal-cap energy',async()=>{
    recDir=fs.mkdtempSync(path.join(os.tmpdir(),'pf-e04-ideal-cap-live-'));
    ctx=await browser.newContext({viewport,deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',
      recordVideo:{dir:recDir,size:viewport}});
    runPage=await ctx.newPage();video=runPage.video();assert.ok(video);
    instrument(runPage,local.origin,report);
    await runPage.goto(modelUrl(local.origin));
    const initial=await selectPreset(runPage);
    await runPage.getByTestId('btn-reset-view').click();await settle(runPage);
    assert.equal(await speedSelect(runPage).inputValue(),'1');
    await runPage.evaluate(()=>{
      const c=document.querySelector('[data-testid=simulation-canvas]'),play=document.querySelector('[data-testid=btn-play-pause]');
      const s={events:[],renders:[],raf:[],active:true,setupWallMs:performance.now(),wallOriginMs:performance.timeOrigin};
      const read=()=>JSON.parse(c.dataset.inductionRendered||'null');
      const push=()=>{const v=read();if(v&&(!s.renders.length||v.t!==s.renders.at(-1).state.t))s.renders.push({state:v,wallMs:performance.now()});};
      const clicks=e=>{if(e.target?.closest?.('[data-testid=btn-play-pause]'))s.events.push({
        label:play.getAttribute('aria-label'),physicalS:read()?.t,wallMs:performance.now(),trusted:e.isTrusted});};
      document.addEventListener('click',clicks,true);
      const observer=new MutationObserver(push);
      observer.observe(c,{attributes:true,attributeFilter:['data-induction-rendered']});push();
      const tick=rafMs=>{if(!s.active)return;s.raf.push({rafMs,t:read()?.t,label:play.getAttribute('aria-label')});requestAnimationFrame(tick);};
      requestAnimationFrame(tick);
      window.__pfIdealStop=()=>{s.active=false;observer.disconnect();document.removeEventListener('click',clicks,true);
        s.endWallMs=performance.now();return s;};
    });
    await shot(runPage,out,report,'01-ideal-cap-ready-t0');
    await runPage.waitForTimeout(700);
    const paused=await pauseAfter(runPage,target),expect=law(paused.t);
    await runPage.waitForFunction(e=>{
      const read=k=>Number.parseFloat(document.querySelector('[data-testid=e04-energy-'+k+']')?.textContent||'');
      return Math.abs(read('kineticEnergy')-e.kinetic)<.012&&Math.abs(read('capacitorEnergy')-e.capacitor)<.012&&Math.abs(read('jouleHeat'))<.001;
    },expect,{timeout:7000});
    const energy={};
    for(const key of ['kineticEnergy','capacitorEnergy','jouleHeat'])
      energy[key]=Number.parseFloat(await runPage.getByTestId('e04-energy-'+key).textContent());
    await runPage.mouse.move(3,3);
    await shot(runPage,out,report,'02-ideal-cap-post-window-paused');
    await runPage.waitForTimeout(650);
    assert.deepEqual(await readState(runPage),paused);
    const trace=await runPage.evaluate(()=>window.__pfIdealStop());
    const [start,end]=trace.events,activeRaf=trace.raf.filter(x=>x.label==='暂停'&&x.rafMs>=start.wallMs&&x.rafMs<=end.wallMs);
    const steps=trace.renders.map(x=>x.state.t);
    const gap=a=>Math.max(...a.slice(1).map((x,i)=>x-a[i]));
    const maxError={x1:0,v1:0,current:0};
    for(const s of trace.renders){
      const e=law(s.state.t);
      for(const k of Object.keys(maxError))maxError[k]=Math.max(maxError[k],Math.abs(s.state[k]-e[k]));
    }
    report.motion={initial,paused,expect,energy,trace,summary:{
      physicalS:paused.t,activeWallMs:end.wallMs-start.wallMs,activeWallSeconds:(end.wallMs-start.wallMs)/1000,
      observationCount:steps.length,activeRafCount:activeRaf.length,maxRenderedGapS:gap(steps),maxLiveRafGapMs:gap(activeRaf.map(x=>x.rafMs)),
      maxIndependentStateError:maxError,energyClosureResidualJ:energy.kineticEnergy+energy.capacitorEnergy+energy.jouleHeat-expect.externalWork,
      scopeUnits:await runPage.getByTestId('floating-scope-dock').getAttribute('data-scope-units')}};
    assert.deepEqual(trace.events.map(x=>[x.trusted,x.label]),[[true,'运行'],[true,'暂停']]);
    assert.ok(paused.t>=target&&paused.t<target+.22);
    assert.ok(steps.length>=85&&activeRaf.length>=85&&steps[0]===0&&steps.at(-1)===paused.t&&steps.slice(1).every((x,i)=>x>steps[i]));
    assert.ok(report.motion.summary.maxRenderedGapS<=.11&&report.motion.summary.maxLiveRafGapMs<=145);
    assert.ok(report.motion.summary.activeWallSeconds>=2.12&&report.motion.summary.activeWallSeconds<3.25);
    assert.ok(Object.values(maxError).every(e=>e<1e-7));
    assert.ok(Math.abs(report.motion.summary.energyClosureResidualJ)<.02);
    assert.equal(report.motion.summary.scopeUnits,'separate');
    await saveVideo();
  });

  page=await browser.newPage({viewport,deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
  instrument(page,local.origin,report);await page.goto(modelUrl(local.origin));
  let initial=await selectPreset(page);
  await page.getByTestId('btn-reset-view').click();
  await settle(page);
  await phase('early rod-one frame, actual moving Canvas conductor',async()=>{
    await page.evaluate(()=>{
      const capture=()=>{
        const c=document.querySelector('[data-testid=simulation-canvas]'),r=c.getBoundingClientRect();
        const v=JSON.parse(c.dataset.inductionView||'null'),s=JSON.parse(c.dataset.inductionRendered||'null');
        const sy=c.height/v.height,sx=r.width/c.width;
        const scale=v.scale*.24*Math.min(v.width,v.height);
        const cy=(v.height/2+v.offsetY)*sy,half=scale*.5*s.railWidth*sy;
        const ctx=c.getContext('2d'),w=c.width;
        const bands=[[-.84,-.55],[.55,.84]].map(([a,b])=>[Math.round(cy+a*half),Math.round(cy+b*half)]);
        const dense=bands.map(([y,z])=>{
          const n=z-y,p=ctx.getImageData(0,y,w,n).data,k=new Uint16Array(w);
          for(let i=0;i<p.length;i+=4){const R=p[i],G=p[i+1],B=p[i+2];
            if(G>=170&&B>=175&&G-R>=23&&B-R>=26)k[(i/4)%w]++;}
          return {k,required:Math.ceil(.94*n)};
        });
        const good=x=>dense.every(b=>b.k[x]>=b.required);
        const groups=[];
        for(let x=Math.max(0,Math.floor((140-r.left)/sx));x<Math.min(w,Math.floor((900-r.left)/sx));){
          if(!good(x)){x++;continue;}
          const begin=x;let sum=0,mass=0;
          while(x<w&&good(x)){const weight=dense.reduce((a,d)=>a+d.k[x],0);sum+=x*weight;mass+=weight;x++;}
          groups.push({width:(x-begin)*sx,centerCss:r.left+(sum/mass)*sx,left:r.left+begin*sx,right:r.left+(x-1)*sx});
        }
        return {state:s,view:v,bands,groups,canvas:{left:r.left,top:r.top,width:r.width,height:r.height}};
      };
      window.__pfIdealRodMeasure=capture;
      window.__pfIdealRodStart=()=>{
        const t={active:true,samples:[],count:0,last:0};
        const tick=()=>{
          if(!t.active)return;
          const play=document.querySelector('[data-testid=btn-play-pause]');
          if(play?.getAttribute('aria-label')==='暂停'&&++t.count%2===0){
            try{const f=capture();if(f.state.t!==t.last){t.last=f.state.t;t.samples.push(f);}}
            catch(e){t.samples.push({error:String(e)});}
          }
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
        window.__pfIdealRodStop=()=>{t.active=false;return t.samples;};
      };
    });
    const measure=()=>page.evaluate(()=>window.__pfIdealRodMeasure());
    const check=m=>{assert.equal(m.groups?.length,1,'exact one primary conductor from two native RGBA apertures: '+JSON.stringify(m));assert.ok(m.groups[0].width>=7&&m.groups[0].width<=20);return m.groups[0].centerCss;};
    const startGround=await measure();
    await tools(page,true);
    const sel=page.getByTestId('select-reference-frame');
    assert.equal(await sel.inputValue(),'ground');await sel.selectOption('rod1');assert.equal(await sel.inputValue(),'rod1');
    await tools(page,false);await settle(page);
    const startRod=await measure();
    await page.evaluate(()=>window.__pfIdealRodStart());
    const end=await pauseAfter(page,.60);
    const samples=await page.evaluate(()=>window.__pfIdealRodStop());
    const endRod=await measure();
    const rodImage=await shot(page,out,report,'03-ideal-cap-rod1-reference');
    await tools(page,true);await sel.selectOption('ground');assert.equal(await sel.inputValue(),'ground');
    await tools(page,false);await settle(page);
    const endGround=await measure();
    const groundImage=await shot(page,out,report,'04-ideal-cap-ground-reference-return');
    report.controls.referenceFrame={startGround,startRod,endRod,endGround,samples,rodImage,groundImage,metrics:null};
    assert.deepEqual(startGround.state,startRod.state);
    assert.deepEqual(endGround.state,endRod.state);
    assert.ok(end.x1>1.34&&end.x1<1.6,'must move in the ground frame before model display saturation');
    assert.ok(samples.length>=10);
    const x=[check(startRod),...samples.map(check),check(endRod)],lo=check(startGround),hi=check(endGround);
    const metrics={rangeCssPx:Math.max(...x)-Math.min(...x),groundShiftCssPx:hi-lo,physM:end.x1-startRod.state.x1,
      cameraShiftCssPx:endRod.view.offsetX-startRod.view.offsetX};
    report.controls.referenceFrame.metrics=metrics;
    assert.ok(metrics.rangeCssPx<=2&&metrics.groundShiftCssPx>40&&Math.abs(metrics.cameraShiftCssPx)>35,
      'genuine moving rod anchored only in selected frame: '+JSON.stringify(metrics));
  });

  await phase('scope selectors and actual hybrid 3D return',async()=>{
    const paused=await readState(page),view=await readView(page);
    const A=page.getByTestId('scope-channel-a'),B=page.getByTestId('scope-channel-b'),dock=page.getByTestId('floating-scope-dock');
    const scope=[];
    async function check(a,b,mode){
      await page.waitForFunction(({a,b,mode})=>document.querySelector('[data-testid=scope-channel-a]')?.dataset.channelKey===a&&
        document.querySelector('[data-testid=scope-channel-b]')?.dataset.channelKey===b&&
        document.querySelector('[data-testid=floating-scope-dock]')?.dataset.scopeUnits===mode,{a,b,mode},{timeout:7000});
      await settle(page);assert.deepEqual(await readState(page),paused);
      const nativePlot=await page.getByTestId('uplot-container').locator('canvas').evaluate(c=>{
        const data=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
        let nonzero=0;for(let i=3;i<data.length;i+=4)if(data[i])nonzero++;
        return {width:c.width,height:c.height,nontransparentPixels:nonzero};
      });
      assert.ok(nativePlot.nontransparentPixels>100);
      scope.push({a,b,mode,titleA:await A.getAttribute('title'),titleB:await B.getAttribute('title'),nativePlot});
    }
    await check('current','v1','separate');
    await A.click();await check('kineticEnergy','v1','separate');
    for(const [b,unitMode] of [['v2','separate'],['current','separate'],['kineticEnergy','shared'],['jouleHeat','shared']]){
      await B.click();await check('kineticEnergy',b,unitMode);
    }
    const switched=await shot(page,out,report,'05-ideal-cap-scope-two-J-traces');
    for(const [a,mode] of [['jouleHeat','shared'],['v1','separate'],['v2','separate'],['current','separate']]){
      await A.click();await check(a,'jouleHeat',mode);
    }
    await B.click();await check('current','v1','separate');
    assert.equal(await dock.getAttribute('data-scope-units'),'separate');
    assert.deepEqual(await readView(page),view);report.controls.scope={states:scope,switched};

    await tools(page,true);const toggle=page.getByTestId('btn-view-3d');await toggle.click();
    await page.waitForFunction(()=>{
      const h=document.querySelector('[data-testid=three-stage-container]'),c=h?.querySelector('canvas');
      const p=JSON.parse(h?.dataset.inductionSpatialBounds||'null');
      return Boolean(p?.points>0&&(c?.getContext('webgl2')||c?.getContext('webgl')));
    },undefined,{timeout:20000});
    await tools(page,false);await settle(page);
    const h=page.getByTestId('three-stage-container');
    const three=await h.evaluate(e=>{
      const c=e.querySelector('canvas'),g=c.getContext('webgl2')||c.getContext('webgl');
      return {data:JSON.parse(e.dataset.inductionSpatialBounds),size:[c.width,c.height],version:g.getParameter(g.VERSION)};
    });
    assert.match(three.version,/WebGL/);assert.ok(three.data.points>0);assert.equal(await playButton(page).getAttribute('aria-label'),'运行');
    const png=await shot(page,out,report,'06-ideal-cap-actual-WebGL');
    report.controls.hybrid={three,png,returned:false};
    await tools(page,true);await toggle.click();
    await page.getByTestId('simulation-canvas').waitFor({state:'visible'});await h.waitFor({state:'detached'});
    await tools(page,false);await settle(page);
    assert.deepEqual(await readState(page),paused);assert.deepEqual(await readView(page),view);
    report.controls.hybrid.returned=true;
  });

  await phase('all actual layers plus one FBD fallback observation',async()=>{
    const detail=page.locator('[data-testid=right-control-panel] details');
    if(!await detail.evaluate(e=>e.open))await detail.locator('summary').click();
    await settle(page);
    const state=await readState(page),view=await readView(page);
    const capture=key=>page.evaluate(k=>{
      const c=document.querySelector('[data-testid=simulation-canvas]');
      (window.__pfIdealPixels??={})[k]=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
    },key);
    const diff=(a,b)=>page.evaluate(([a,b])=>{
      const p=window.__pfIdealPixels[a],q=window.__pfIdealPixels[b];if(p.length!==q.length)throw new Error('backing store dimensions changed');
      let n=0;for(let i=0;i<p.length;i+=4)if(p[i]!==q[i]||p[i+1]!==q[i+1]||p[i+2]!==q[i+2]||p[i+3]!==q[i+3])n++;
      return n;
    },[a,b]);
    const layers=['金属导轨与匀强磁场','导体棒与电路元件','感应电流方向箭头','安培力与外力矢量'];
    report.controls.layers=[];
    for(const label of layers){
      const c=page.getByLabel(label,{exact:true});assert.equal(await c.isChecked(),true);await capture('before');
      await c.uncheck();await settle(page);assert.deepEqual(await readState(page),state);assert.deepEqual(await readView(page),view);
      await capture('off');const hideChanged=await diff('before','off');
      await c.check();await settle(page);await capture('restored');const restoreChanged=await diff('before','restored');
      report.controls.layers.push({label,hideChanged,restoreChanged});
      assert.ok(hideChanged>0);assert.equal(restoreChanged,0);assert.deepEqual(await readState(page),state);
    }
    const toggleFbd=async()=>{
      await tools(page,true);await page.getByTestId('btn-auto-fbd').click();await tools(page,false);await settle(page);
    };
    const forceLayer=page.getByLabel(layers.at(-1),{exact:true});
    await capture('native');await toggleFbd();await capture('nativePlus');
    const noDup=await diff('native','nativePlus');
    await forceLayer.uncheck();await settle(page);await capture('fallback');
    const image=await shot(page,out,report,'07-ideal-cap-auto-fbd-fallback-original');
    await toggleFbd();await capture('bothOff');
    const differs=await diff('fallback','bothOff');
    await forceLayer.check();await settle(page);await capture('returned');
    const back=await diff('native','returned');
    report.controls.autoFbd={noDuplicateRawPixels:noDup,fallbackChangedPixels:differs,restoredDifference:back,image};
    assert.equal(noDup,0);assert.ok(differs>50);assert.equal(back,0);
    assert.deepEqual(await readState(page),state);assert.deepEqual(await readView(page),view);
    await detail.locator('summary').click();
  });

  await phase('actual capacitor parameter, Step/reset, speed and camera controls',async()=>{
    const C=page.getByTestId('param-slider-capacitance');
    const before=Number(await C.inputValue());assert.equal(before,.25);
    // Actual keyboard interaction with the installed HTML range input.
    for(let i=0;i<5;i++)await C.press('ArrowRight');
    await page.waitForFunction(()=>Math.abs(Number(document.querySelector('[data-testid=param-slider-capacitance]')?.value)-.5)<1e-7);
    await page.getByTestId('btn-reset').click();await expectTime(page,0);await settle(page);
    assert.equal(Number(await page.getByTestId('param-slider-resistorR').inputValue()),0);
    const changed=await readState(page);near(changed.current,law(0,.5).current,1e-7,'changed capacitance current at reset');
    await page.getByTestId('btn-step').click();await expectTime(page,1/60);
    const stepped=await readState(page),expected=law(stepped.t,.5);
    near(stepped.v1,expected.v1,1e-7,'changed C true Step');near(stepped.current,expected.current,1e-7,'changed C stepped current');
    assert.equal(await playButton(page).getAttribute('aria-label'),'运行');
    await selectPreset(page);assert.deepEqual(await readState(page),initial);
    report.controls.capacitance={before,after:.5,changed,stepped,expected,restoreExact:true};
    const speed=speedSelect(page),sp=[];
    for(const value of ['1','2']){
      await speed.selectOption(value);assert.equal(await speed.inputValue(),value);
      await page.getByTestId('btn-reset').click();await expectTime(page,0);
      const start=await page.evaluate(()=>performance.now());
      await playButton(page).click();await page.waitForTimeout(535);await playButton(page).click();await settle(page);
      const end=await page.evaluate(()=>performance.now()),state=await readState(page);
      sp.push({value:Number(value),wallMs:end-start,physicalS:state.t,effectiveRate:1000*state.t/(end-start)});
    }
    const ratio=sp[1].effectiveRate/sp[0].effectiveRate;
    await speed.selectOption('1');await page.getByTestId('btn-reset').click();await expectTime(page,0);
    assert.deepEqual(await readState(page),initial);
    report.controls.speed={sp,ratio};assert.ok(ratio>=1.8&&ratio<=2.2,'physical speed ratio trend '+ratio);
    await page.getByTestId('btn-reset-view').click();await settle(page);
    const camera0=await readView(page),c=await page.getByTestId('simulation-canvas').boundingBox();
    const point={x:c.x+c.width*.62,y:c.y+c.height*.63};
    await page.mouse.move(point.x,point.y);await page.mouse.wheel(0,-112);
    await page.waitForFunction(()=>parseFloat(document.querySelector('[data-testid=viewport-zoom-badge]')?.textContent||'0')>100);
    await settle(page);
    const zoom=await readView(page);
    assert.deepEqual(await readState(page),initial);
    await page.getByTestId('btn-reset-view').click();await settle(page);assert.deepEqual(await readView(page),camera0);
    await page.mouse.move(point.x,point.y);await page.mouse.down();
    try{await page.mouse.move(point.x+62,point.y-20,{steps:5});}finally{await page.mouse.up();}
    await settle(page);const pan=await readView(page);
    assert.ok(Math.abs(pan.offsetX-camera0.offsetX)>20);
    assert.deepEqual(await readState(page),initial);
    await page.getByTestId('btn-reset-view').click();await settle(page);assert.deepEqual(await readView(page),camera0);
    report.controls.camera={baseline:camera0,zoom,pan,restored:true};
  });
  noErrors(report);report.status='PASS_IDEAL_CAP_LIVE_AND_DIRECTED_INTERACTIONS_ONLY_NOT_STRICT';
}catch(e){
  firstError=e;report.status='HOLD_OR_HARNESS_FAILURE';report.pageErrors.push(String(e?.stack??e));
  if(page&&!page.isClosed())try{await shot(page,out,report,'stopped-state');}catch{}
}finally{
  if(ctx)try{await saveVideo();}catch(e){firstError??=e;report.pageErrors.push(String(e?.stack??e));}
  fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify({status:report.status,build:report.build,phase:report.phase,video:report.video,motion:report.motion?.summary,
    layers:report.controls.layers,reference:report.controls.referenceFrame?.metrics,errors:report.pageErrors},null,2));
  try{await browser?.close();}finally{if(server)await new Promise(resolve=>server.close(resolve));}
  if(recDir)fs.rmSync(recDir,{recursive:true,force:true});
}
if(firstError)throw firstError;
