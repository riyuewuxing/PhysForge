import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const model='em-induction-double-rod';
const preset='single-rod-battery-drive';
const productSource='2e12d32c43afb3966e96e6c4307c3b8a67ad0c40';
const expectedDist='8aae035198d09b0d69e3ff2d69506328db2e5bb49ef431448fa98e869a4625eb';
const expectedIndex='4d0cd280f870135415b84003dde9375b6f7c798ca3c0710eb826dfbafaba13dd';
const dist='apps/web/dist',out='artifacts/requalification-e04-battery-video';
const viewport={width:1280,height:720};
const targetS=16.04;
const cues=[0,0.5,1,2,4,8,12,16];
const digest=b=>createHash('sha256').update(b).digest('hex');
const git=args=>execFileSync('git',args,{encoding:'utf8'}).trim();
const walk=p=>fs.readdirSync(p,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
  const f=path.join(p,e.name);
  return e.isDirectory()?walk(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),digest(fs.readFileSync(f))]];
});
fs.mkdirSync(out,{recursive:true});
const report={source:git(['rev-parse','HEAD']),productSource,build:null,
  priorEvidence:{run:47387986960,buildArtifact:15868569173,batteryWitnessArtifact:15869497556},
  model,preset,viewport,scope:'Focused continuous native browser recording of the exact battery-drive candidate; complements but does not rerun the prior directed analytic, layout, keyframe, or interaction witnesses.',
  status:'NOT_RUN',browser:null,initial:null,paused:null,scopeLabels:null,trace:null,video:null,photos:[],
  pageErrors:[],consoleErrors:[],externalRequests:[],failures:[]};
const remember=(stage,error)=>report.failures.push({stage,error:String(error?.stack??error)});
const videoFile='single-rod-battery-drive-continuous-browser.webm';
const maxDiff=xs=>Math.max(...xs.slice(1).map((v,i)=>v-xs[i]));
let server,browser,context,page,video,recordDir,firstError;
try{
  const build=JSON.parse(fs.readFileSync(dist+'/t02-build-provenance.json','utf8'));
  report.build=build;
  assert.equal(build.source,productSource,'pin the exact archived battery candidate, not a newer substitute');
  assert.equal(build.distSha256,expectedDist);
  assert.equal(build.indexSha256,expectedIndex);
  assert.equal(digest(JSON.stringify(walk(dist))),expectedDist);
  assert.equal(digest(fs.readFileSync(dist+'/index.html')),expectedIndex);
  assert.equal(git(['merge-base',productSource,report.source]),productSource);
  const delta=git(['diff','--name-only',productSource,report.source]).split('\n').filter(Boolean);
  assert.ok(delta.every(p=>/^(scripts\/|docs\/|\.github\/workflows\/)/.test(p)),
    'The recording-only head must not change the exact product candidate: '+delta.join(', '));
  const started=await startDistServer();server=started.server;
  browser=await launchBrowser();report.browser=browser.version();
  recordDir=fs.mkdtempSync(path.join(os.tmpdir(),'pf-e04-battery-video-'));
  context=await browser.newContext({viewport,deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',
    recordVideo:{dir:recordDir,size:viewport}});
  page=await context.newPage();video=page.video();
  assert.ok(video,'native Playwright page-level recorder not initialized');
  page.setDefaultTimeout(18000);
  page.on('pageerror',e=>report.pageErrors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')report.consoleErrors.push(m.text());});
  page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(started.origin+'/'))report.externalRequests.push(r.url());});
  await page.goto(started.origin+'/PhysForge/?model='+model);
  await page.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m&&
    document.querySelector('[data-testid=preset-select]'),model,{timeout:15000});
  const presetSelector=page.getByTestId('preset-select');
  await presetSelector.selectOption(preset);
  assert.equal(await presetSelector.inputValue(),preset);
  const canvas=page.getByTestId('simulation-canvas');
  const read=async()=>JSON.parse(await canvas.getAttribute('data-induction-rendered')||'null');
  const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
  await page.waitForFunction(()=>{
    const s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.inductionRendered||'null');
    return s?.rodMode==='single'&&s?.t===0&&s?.x1===1&&s?.v1===0&&s?.current===3&&s?.magneticB===1.5&&s?.railWidth===1;
  },undefined,{timeout:12000});
  await page.getByTestId('btn-reset-view').click();
  await settle();
  const play=page.getByTestId('btn-play-pause');
  const speed=page.getByLabel('播放倍速');
  assert.equal(await play.getAttribute('aria-label'),'运行');
  assert.equal(await speed.inputValue(),'1','one genuine unretimed 1× playback');
  const theme=await page.locator('html').getAttribute('data-theme');
  assert.equal(theme,'chalkboard');
  report.fixture={theme,studio:true,viewport,deviceScaleFactor:1,playbackMultiplier:1};
  report.initial=await read();
  const addShot=async(file)=>{
    const png=await page.screenshot({path:path.join(out,file)});
    report.photos.push({file,sha256:digest(png),bytes:png.length,
      provenance:'Composited page screenshot. Not the source of the recorded video and not a raw Canvas buffer export.'});
  };

  await page.evaluate(levels=>{
    const c=document.querySelector('[data-testid=simulation-canvas]');
    const play=document.querySelector('[data-testid=btn-play-pause]');
    const read=()=>JSON.parse(c.dataset.inductionRendered||'null');
    const view=()=>JSON.parse(c.dataset.inductionView||'null');
    // Narrow low-overhead RGBA samples only at phase cues, independently of the encoded page video.
    // Bounds correspond to the reviewed 1280x720 battery studio layout, mapped through the live rect.
    const geometry=(state,cueS)=>{
      const r=c.getBoundingClientRect(),sx=c.width/r.width,sy=c.height/r.height;
      const x=P=>Math.floor((P-r.left)*sx),y=P=>Math.floor((P-r.top)*sy);
      const x0=x(145),x1=x(900),y0=y(198),y1=y(429),w=x1-x0,h=y1-y0;
      const ctx=c.getContext('2d');
      if(!ctx||x0<0||x1>c.width||y0<0||y1>c.height||w<1||h<1)throw new Error('Native conductor/rail aperture is outside this Canvas rect');
      const px=ctx.getImageData(x0,y0,w,h).data;
      const is=(X,Y,mode)=>{
        const i=((Y-y0)*w+X-x0)*4,R=px[i],G=px[i+1],B=px[i+2];
        return mode==='rod'?G>=170&&B>=175&&G-R>=23&&B-R>=26:
          R>=135&&G>=150&&B>=170&&B-R<=85&&G-R<=65;
      };
      const pageX=X=>r.left+X/sx,pageY=Y=>r.top+Y/sy;
      const bands=[[235,266],[363,394]],clusters=[];
      let first=null,last=null,weight=0,weightedX=0;
      const finish=()=>{
        if(first===null)return;
        clusters.push({leftCssPx:pageX(first),rightCssPx:pageX(last),widthCssPx:(last-first+1)/sx,
          centroidCssPx:pageX(weightedX/weight)});
        first=null;last=null;weight=0;weightedX=0;
      };
      for(let X=x0;X<x1;X++){
        const support=bands.map(([top,bottom])=>{
          let n=0;for(let Y=y(top);Y<y(bottom);Y++)if(is(X,Y,'rod'))n++;
          return {n,required:Math.ceil((y(bottom)-y(top))*30/31)};
        });
        if(!support.every(s=>s.n>=s.required)){finish();continue;}
        if(first===null)first=X;last=X;
        const n=support[0].n+support[1].n;weight+=n;weightedX+=X*n;
      }
      finish();
      const rail=(top,bottom)=>{
        let best=null;
        for(let Y=y(top);Y<y(bottom);Y++){
          let support=0;for(let X=x(185);X<x(430);X++)if(is(X,Y,'rail'))support++;
          if(!best||support>best.brightPixels)best={backingRow:Y,centerPageCssPx:pageY(Y),brightPixels:support,windowPixels:x(430)-x(185)};
        }
        return best;
      };
      const top=rail(202,232),bottom=rail(393,424);
      const rod=clusters.length===1?clusters[0]:null,probeX=rod?x(rod.centroidCssPx+0.5):null;
      const contacts=rod?{top:is(probeX,top.backingRow,'rod'),bottom:is(probeX,bottom.backingRow,'rod')}:null;
      return {cueS,simulationTimeS:state.t,wallMs:performance.now(),x1M:state.x1,rod,clusters,
        railTop:top,railBottom:bottom,railGapCssPx:bottom.centerPageCssPx-top.centerPageCssPx,
        contacts,view:view(),rect:{left:r.left,top:r.top,width:r.width,height:r.height,pixelRatioX:sx,pixelRatioY:sy}};
    };
    const t={raf:[],renders:[],clicks:[],geometry:[],geometryErrors:[],cueIndex:0,active:true,
      setupWallMs:performance.now(),performanceTimeOriginMs:performance.timeOrigin};
    const keepRender=()=>{
      const state=read();
      if(state&&(!t.renders.length||state.t!==t.renders.at(-1).simulationTimeS)){
        t.renders.push({simulationTimeS:state.t,wallMs:performance.now(),x1M:state.x1,v1Mps:state.v1,currentA:state.current});
      }
    };
    const onClick=e=>{
      if(!e.target?.closest?.('[data-testid=btn-play-pause]'))return;
      t.clicks.push({isTrusted:e.isTrusted,wallMs:performance.now(),stateT:read()?.t??null,actionLabelBefore:play.getAttribute('aria-label')});
    };
    const tick=rafMs=>{
      if(!t.active)return;
      const state=read();
      if(state){
        t.raf.push({rafMs,wallMs:performance.now(),simulationTimeS:state.t,playAction:play.getAttribute('aria-label')});
        if(t.cueIndex<levels.length&&state.t>=levels[t.cueIndex]){
          const due=levels[t.cueIndex++];
          try{t.geometry.push(geometry(state,due));}
          catch(e){t.geometryErrors.push({cueS:due,error:String(e)});}
        }
      }
      requestAnimationFrame(tick);
    };
    const observer=new MutationObserver(keepRender);
    observer.observe(c,{attributes:true,attributeFilter:['data-induction-rendered']});
    document.addEventListener('click',onClick,true);
    keepRender();requestAnimationFrame(tick);
    window.__pfBatteryTraceStop=()=>{
      t.active=false;observer.disconnect();document.removeEventListener('click',onClick,true);
      t.endWallMs=performance.now();return t;
    };
  },cues);
  await addShot('01-ready-paused-battery.png');
  await page.waitForTimeout(750);
  await play.click();
  await page.waitForFunction(target=>{
    const data=document.querySelector('[data-testid=simulation-canvas]')?.dataset.inductionRendered;
    return Number(JSON.parse(data||'null')?.t)>=target;
  },targetS,{timeout:35000});
  assert.equal(await play.getAttribute('aria-label'),'暂停','never leave native playback before the chosen phase');
  await play.click();
  await page.waitForFunction(()=>document.querySelector('[data-testid=btn-play-pause]')?.getAttribute('aria-label')==='运行',undefined,{timeout:8000});
  await settle();
  report.paused=await read();
  await page.mouse.move(32,54);
  await addShot('02-ended-paused-battery.png');
  await page.waitForTimeout(750);
  assert.deepEqual(await read(),report.paused,'the real paused tail must not advance the model');
  const trace=await page.evaluate(()=>window.__pfBatteryTraceStop());
  report.trace={...trace,summary:null};
  report.scopeLabels=await page.evaluate(()=>{
    const dock=document.querySelector('[data-testid=floating-scope-dock]');
    const plot=document.querySelector('[data-testid=uplot-container]');
    const p=plot?.querySelector('canvas');
    const rect=el=>{const r=el?.getBoundingClientRect();return r?{left:r.left,top:r.top,width:r.width,height:r.height}:null};
    const channel=id=>{
      const b=document.querySelector('[data-testid=scope-channel-'+id+']');
      return b?{key:b.dataset.channelKey,title:b.title,text:b.textContent.trim(),color:getComputedStyle(b).color,rect:rect(b)}:null;
    };
    const empty=document.querySelector('[data-testid=scope-empty]');
    return {axes:dock?.dataset.scopeUnits??null,channelA:channel('a'),channelB:channel('b'),
      plotSize:plot?.dataset.scopePlotSize??null,plotCssRect:rect(p),emptyOverlayDisplay:empty?getComputedStyle(empty).display:null};
  });

  const [start,stop]=trace.clicks;
  assert.equal(trace.clicks.length,2,'one actual Play and one actual Pause, without a scrub or restart');
  assert.ok(start.isTrusted&&stop.isTrusted);
  assert.equal(start.actionLabelBefore,'运行');
  assert.equal(stop.actionLabelBefore,'暂停');
  assert.ok(report.paused.t>=targetS&&report.paused.t<targetS+0.22);
  const active=trace.raf.filter(f=>f.rafMs>=start.wallMs&&f.rafMs<=stop.wallMs&&f.playAction==='暂停');
  const times=trace.renders.map(r=>r.simulationTimeS);
  const playbackWallMs=stop.wallMs-start.wallMs;
  const maxRenderedPhysicalGapS=maxDiff(times);
  const maxLiveRafGapMs=maxDiff(active.map(f=>f.rafMs));
  report.trace.summary={targetPhysicalTimeS:targetS,physicalDurationS:report.paused.t-report.initial.t,
    playbackWallMs,playbackWallSeconds:playbackWallMs/1000,readyPrePlayHoldMs:start.wallMs-trace.setupWallMs,
    pausedTailMs:trace.endWallMs-stop.wallMs,renderedStateCount:trace.renders.length,maxRenderedPhysicalGapS,
    activeRafCount:active.length,maxLiveRafGapMs,firstRender:trace.renders[0],lastRender:trace.renders.at(-1)};
  assert.ok(playbackWallMs>=15000&&playbackWallMs<=20000,'16 s physical run must occupy real one-speed wall time');
  assert.ok(active.length>=550&&trace.renders.length>=550);
  assert.ok(times[0]===0&&times.at(-1)===report.paused.t&&times.slice(1).every((t,i)=>t>times[i]),
    'uninterrupted live rendered physics clock from zero to pause');
  assert.ok(maxRenderedPhysicalGapS<=0.12&&maxLiveRafGapMs<=180,
    'large unexplained RAF/render-time gap: '+JSON.stringify(report.trace.summary));
  assert.ok(report.paused.x1>report.initial.x1+20,'a genuine physical displacement, not a retimed or static demo');
  assert.equal(report.scopeLabels.axes,'separate');
  assert.equal(report.scopeLabels.channelA?.key,'current');
  assert.equal(report.scopeLabels.channelB?.key,'v1');
  assert.match(report.scopeLabels.channelA.title,/\(A\)/);
  assert.match(report.scopeLabels.channelB.title,/\(m\/s\)/);
  assert.notEqual(report.scopeLabels.channelA.color,report.scopeLabels.channelB.color);
  assert.ok(report.scopeLabels.plotCssRect?.height>50&&report.scopeLabels.plotCssRect?.width>200);
  assert.deepEqual(trace.geometryErrors,[]);
  assert.deepEqual(trace.geometry.map(g=>g.cueS),cues);
  for(const g of trace.geometry){
    assert.ok(g.rod&&g.rod.widthCssPx>=8&&g.rod.widthCssPx<=20&&g.contacts?.top&&g.contacts?.bottom&&
      g.railGapCssPx>=180&&g.railGapCssPx<=205&&g.railTop.brightPixels>125&&g.railBottom.brightPixels>125,
      'actual rendered conductor must bridge both visible rails at cue '+JSON.stringify(g));
  }
  assert.ok(trace.geometry.find(g=>g.cueS===2).rod.centroidCssPx-trace.geometry[0].rod.centroidCssPx>60,
    'early visible rod must advance along the actual rails');
  assert.deepEqual(report.pageErrors,[]);
  assert.deepEqual(report.consoleErrors,[]);
  assert.deepEqual(report.externalRequests,[]);
}catch(error){firstError=error;remember('record-and-observe',error);}
finally{
  try{
    if(!report.trace&&page&&!page.isClosed()){
      report.trace=await page.evaluate(()=>window.__pfBatteryTraceStop?.()??null).catch(()=>null);
    }
    await context?.close();
    if(video){
      const clipPath=path.join(out,videoFile);
      await video.saveAs(clipPath);
      const raw=fs.readFileSync(clipPath);
      report.video={file:videoFile,sha256:digest(raw),bytes:raw.length,mime:'video/webm',
        provenance:'Native Playwright page-level recordVideo at 1280×720, one live playback; no screenshot sequence, edits, generated frames or retiming.',
        decoded:null};
      assert.ok(raw.length>100000);
      assert.deepEqual([...raw.subarray(0,4)],[0x1a,0x45,0xdf,0xa3],'unmodified WebM/EBML bytes expected');
      const probe=JSON.parse(execFileSync('ffprobe',['-v','error','-select_streams','v:0','-show_frames','-show_streams','-show_format',
        '-show_entries','frame=best_effort_timestamp_time,key_frame,pkt_duration_time:stream=codec_name,width,height,avg_frame_rate:format=duration',
        '-of','json',clipPath],{encoding:'utf8',maxBuffer:4*1024*1024,timeout:45000}));
      const pts=probe.frames.map(f=>Number(f.best_effort_timestamp_time));
      const stream=probe.streams[0];
      fs.writeFileSync(path.join(out,'ffprobe-frames.json'),JSON.stringify(probe,null,2)+'\n');
      report.video.decoded={codec:stream.codec_name,width:stream.width,height:stream.height,averageFrameRate:stream.avg_frame_rate,
        frameCount:pts.length,formatDurationS:Number(probe.format.duration),firstPtsS:pts[0],lastPtsS:pts.at(-1),maxFramePtsGapS:maxDiff(pts),
        inspectedBy:'ffprobe frame timestamps plus an independent ffmpeg -xerror full decode on the Actions runner'};
      execFileSync('ffmpeg',['-hide_banner','-v','error','-xerror','-i',clipPath,'-map','0:v:0','-f','null','-'],{timeout:60000});
      assert.equal(stream.width,viewport.width);assert.equal(stream.height,viewport.height);
      assert.ok(pts.length>=400&&pts.slice(1).every((t,i)=>t>pts[i]),'a genuine long clip with strictly increasing presentation timestamps');
      assert.ok(report.video.decoded.maxFramePtsGapS<=0.12);
      if(report.trace?.summary)assert.ok(report.video.decoded.formatDurationS>=report.trace.summary.playbackWallSeconds,
        'decoded video must cover at least the measured live playback duration');
    }
  }catch(error){firstError??=error;remember('save-and-decode-native-video',error);}
  try{await browser?.close();}catch(error){firstError??=error;remember('browser-close',error);}
  if(server)await new Promise(resolve=>server.close(resolve));
  if(recordDir)fs.rmSync(recordDir,{recursive:true,force:true});
  if(!firstError&&report.video?.decoded)report.status='PASS_FOCUSED_NATIVE_BATTERY_VIDEO_ONLY_ROW_STILL_NOT_STRICT_SIGNOFF';
  else report.status='FAIL';
  fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify({status:report.status,source:report.source,build:report.build,browser:report.browser,
    trace:report.trace?.summary??null,video:report.video,scopeLabels:report.scopeLabels,
    geometry:report.trace?.geometry?.map(g=>({cueS:g.cueS,t:g.simulationTimeS,rod:g.rod,railGapCssPx:g.railGapCssPx,contacts:g.contacts}))??null,
    failures:report.failures},null,2));
}
if(firstError)throw firstError;
assert.ok(report.video?.decoded,'native video and its decoded frame metadata must both exist');
