import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const MODEL='comp-relativity-quantum-tunneling';
const DATA='relativityQuantumRendered';
const OUT='artifacts/fixed-p02-c03';
const CASES=[
  {preset:'tdse-sub-barrier-tunneling',mode:'tdse-tunneling',shape:'single-barrier',baseline:{totalNorm:0.9999999999999994,reflectionProb:0.99999996300855,transmissionProb:2.171989800923278e-9,middleProb:3.4819460017326076e-8,energyExpectation:1.9858804446438632}},
  {preset:'tdse-double-barrier-resonance',mode:'tdse-tunneling',shape:'double-barrier',baseline:{totalNorm:0.9999999999999994,reflectionProb:0.9999987517438248,transmissionProb:3.008043751600924e-11,middleProb:0.0000012482260947493592,energyExpectation:1.9858827657845888}},
  {preset:'minkowski-lorentz-twins',mode:'minkowski-relativity',beta:0.6,eventX:3,eventCt:5,baseline:{gammaFactor:1.25,eventXPrime:0,eventCtPrime:4,intervalS2:16,twinStayProperTime:10,twinTravelerProperTime:8}}
];
const sizes=[
  {id:'390x844',width:390,height:844,dpr:2,theme:'chalkboard'},
  {id:'390x844',width:390,height:844,dpr:2,theme:'projector'},
  {id:'1280x720',width:1280,height:720,dpr:1,theme:'chalkboard'},
  {id:'3840x2160',width:3840,height:2160,dpr:1,theme:'chalkboard'}
];
fs.mkdirSync(OUT,{recursive:true});
const hash=b=>createHash('sha256').update(b).digest('hex');
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
const report={task:'P02-C03',scope:'comp-relativity-quantum-tunneling',repository:'riyuewuxing/PhysForge',
  sourceSha:git('rev-parse','HEAD'),sourceTree:git('rev-parse','HEAD^{tree}'),auditSha256:hash(fs.readFileSync(new URL(import.meta.url))),browser:null,build:null,
  priorPhysics:{run:47539473835,artifact:15941101589,product:'453365a4279b215a0aac2802737f8b9ba1d49522',
    evidence:'docs/v4-night-cl6-c03-primary.json',status:'SCOPED_PRIMARY_NOT_STRICT',
    meanings:'TDSE regional values are finite-box occupations, not asymptotic R/T; Minkowski is static analytic, not timed travel.'},
  screenshotFiles:[],observations:[],motion:[],story:{status:'NOT_RUN'},issues:[],limits:['No strict sign-off. No user device/BYOK/hardware tested.'],
  sha256s:{},stderr:[]};
const close=(a,b,t,label)=>assert.ok(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=t,label+': '+a+' != '+b);
const waitPaint=page=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const current=page=>page.getByTestId('simulation-canvas').evaluate((c,k)=>JSON.parse(c.dataset[k]??'null'),DATA);
function installProbe(){
  const proto=CanvasRenderingContext2D.prototype,list=new WeakMap();
  window.__p02Paint=list;
  const frame=ctx=>{
    const cv=ctx.canvas;
    if(cv.getAttribute?.('data-testid')!=='simulation-canvas')return null;
    if(!list.has(cv))list.set(cv,{labels:[],frames:0});
    return list.get(cv);
  };
  const map=(ctx,x,y)=>{
    const m=ctx.getTransform(),c=ctx.canvas,w=c.clientWidth/Math.max(1,c.width),h=c.clientHeight/Math.max(1,c.height);
    return {x:(m.a*x+m.c*y+m.e)*w,y:(m.b*x+m.d*y+m.f)*h};
  };
  const wrap=(name,fn)=>{
    const old=proto[name];proto[name]=function(...args){const r=frame(this);if(r)fn(r,this,args);return old.apply(this,args);};
  };
  const reset=(r,c,[x,y,w,h])=>{
    if(x===0&&y===0&&Math.abs(w-c.canvas.clientWidth)<=2&&Math.abs(h-c.canvas.clientHeight)<=2){r.labels=[];r.frames++;}
  };
  wrap('fillRect',reset);wrap('clearRect',reset);
  wrap('fillText',(r,c,[value,x,y])=>{
    const metrics=c.measureText(String(value)),a=map(c,x-metrics.actualBoundingBoxLeft,y-metrics.actualBoundingBoxAscent),
      b=map(c,x+metrics.actualBoundingBoxRight,y+metrics.actualBoundingBoxDescent);
    r.labels.push({text:String(value),font:c.font,align:c.textAlign,left:a.x,right:b.x,top:a.y,bottom:b.y,
      anchor:map(c,x,y),color:String(c.fillStyle)});
  });
}
function boxesTouch(a,b,pad=0){
  return a.left<b.right-pad&&a.right>b.left+pad&&a.top<b.bottom-pad&&a.bottom>b.top+pad;
}
function noOverlap(labels,prefixes,label){
  const chosen=labels.filter(x=>prefixes.some(p=>x.text.startsWith(p))).sort((a,b)=>a.top-b.top);
  assert.equal(chosen.length,prefixes.length,label+' missing reflow caption lines: '+chosen.map(x=>x.text).join(' | '));
  for(let i=1;i<chosen.length;i++)assert.ok(chosen[i-1].bottom<=chosen[i].top+0.5,label+' overlapping lines: '+chosen[i-1].text+' / '+chosen[i].text);
}
async function inspect(page,tag,expected){
  await waitPaint(page);
  const result=await page.evaluate(({data})=>{
    const cv=document.querySelector('[data-testid="simulation-canvas"]'),rect=e=>e?e.getBoundingClientRect().toJSON():null;
    const raw=window.__p02Paint?.get(cv);
    const ids=['right-control-panel','fullscreen-formula','fullscreen-title','fullscreen-controls','story-hud'];
    const r=JSON.parse(cv?.dataset[data]??'null');
    return {theme:document.documentElement.dataset.theme,dpr:devicePixelRatio,canvas:rect(cv),
      buffer:cv?[cv.width,cv.height]:null,paint:raw?{frames:raw.frames,labels:raw.labels}:null,render:r,
      surfaces:Object.fromEntries(ids.map(id=>[id,rect(document.querySelector('[data-testid="'+id+'"]')||document.getElementById(id))]))};
  },{data:DATA});
  assert.ok(result.canvas?.width>=250&&result.canvas.height>=200,tag+' missing actual canvas');
  assert.ok(result.paint?.frames>0&&result.paint.labels.length>0,tag+' did not observe real Canvas fillText calls');
  assert.equal(result.render.mode,expected.mode,tag+' wrong model mode');
  assert.equal(result.render.params.potentialShape,expected.shape??result.render.params.potentialShape);
  const clipped=result.paint.labels.filter(x=>x.left<-.25||x.top<-.25||x.right>result.canvas.width+.25||x.bottom>result.canvas.height+.25);
  assert.deepEqual(clipped.map(x=>x.text),[],tag+' Canvas glyphs clipped: '+clipped.map(x=>x.text).join(' | '));
  const small=result.paint.labels.filter(x=>Number.parseFloat(x.font)<10);
  assert.deepEqual(small,[],tag+' has Canvas font below 10 CSS px');
  const surfaces=Object.entries(result.surfaces).filter(([,r])=>r).map(([id,r])=>({id,r}));
  result.surfaceIntersections=result.paint.labels.flatMap(label=>surfaces.filter(({r})=>boxesTouch(
    {left:result.canvas.x+label.left,right:result.canvas.x+label.right,top:result.canvas.y+label.top,bottom:result.canvas.y+label.bottom},r
  )).map(({id})=>({text:label.text,surface:id})));
  const overlap=[];
  const labels=result.paint.labels;
  for(let i=0;i<labels.length;i++)for(let j=i+1;j<labels.length;j++)
    if(boxesTouch(labels[i],labels[j],1))overlap.push([labels[i].text,labels[j].text]);
  result.labelOverlapCandidates=overlap;
  result.textCount=labels.length;
  result.clipped=[];
  const png=await page.screenshot({path:path.join(OUT,tag+'.png'),timeout:20000});
  result.photo={file:tag+'.png',sha256:hash(png),bytes:png.length};
  report.screenshotFiles.push(result.photo);
  return result;
}
function verifyBaseline(render,expected,label){
  const o=render.obs;
  assert.ok(o&&Number.isFinite(o.t),label+' missing real observable state');
  close(o.t,0,1e-12,label+' baseline time');
  for(const [key,value] of Object.entries(expected.baseline))close(o[key],value,5e-10,label+' baseline '+key);
}
function verifyMobileCaptions(result,expected,label){
  const labels=result.paint.labels;
  if(expected.mode==='tdse-tunneling'){
    const heads=['x（约化长度）','中心 E₀=','σ=','左区 ','右区 ','有限盒反射边界','边缘占据历史峰值 '];
    noOverlap(labels,heads,label+' TDSE');
    const all=labels.map(x=>x.text).join(' | ');
    for(const x of ['⟨H离散⟩=','势场外缘','占据概率，非即时 R/T','波包有动量展宽'])assert.ok(all.includes(x),label+' lost semantic value '+x);
  }else{
    const heads=['理想折返','E=(', '类时 · s²=','光锥斜率 ±1','留守（实线）','β=','留守 cτ=','瞬时反向','O(0,0)','每段惯性运动长度/时间单位相同','两条世界线比较的是相同出发/重逢事件'];
    noOverlap(labels,heads,label+' Minkowski');
    const all=labels.map(x=>x.text).join(' | ');
    for(const x of ['x 与 ct 等比例','s²=','光锥斜率 ±1','跨系误差','相同出发/重逢事件'])assert.ok(all.includes(x),label+' missing concept '+x);
  }
}
async function safePage(browser,size){
  const context=await browser.newContext({viewport:{width:size.width,height:size.height},deviceScaleFactor:size.dpr,locale:'zh-CN',serviceWorkers:'block',acceptDownloads:true,
    ...(size.record?{recordVideo:{dir:OUT,size:{width:size.width,height:size.height}}}:{})});
  const page=await context.newPage();page.setDefaultTimeout(9000);await page.addInitScript(installProbe);
  const checks={page:[],response:[],external:[]};
  page.on('pageerror',e=>checks.page.push(e.message));
  page.on('response',r=>{if(r.status()>=400)checks.response.push([r.status(),r.url()]);});
  await page.route('**/*',r=>{const u=new URL(r.request().url());if(/^https?:$/.test(u.protocol)&&u.origin!==served.origin){checks.external.push(u.origin);return r.abort();}return r.continue();});
  return {context,page,checks};
}
async function open(page,size,c){
  const url=new URL('/PhysForge/',served.origin);url.searchParams.set('model',MODEL);url.searchParams.set('preset',c.preset);
  await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:20000});
  await page.waitForFunction(id=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===id,MODEL);
  if(await page.locator('html').getAttribute('data-theme')!==size.theme){
    await page.getByTestId('btn-tools-menu').click();await page.getByTestId('btn-theme').click();
    await page.waitForFunction(t=>document.documentElement.dataset.theme===t,size.theme);
    if(await page.getByTestId('tools-menu').isVisible())await page.getByTestId('btn-tools-menu').click();
  }
  const select=page.getByTestId('preset-select');
  if(!await select.isVisible()){
    await page.getByTestId('btn-tools-menu').click();
    await page.getByTestId('btn-tools-parameter-panel').click();
  }
  await page.waitForFunction(id=>document.querySelector('[data-testid="preset-select"]')?.value===id,c.preset);
  if(size.width<900&&await page.getByTestId('btn-close-parameter-panel').isVisible())await page.getByTestId('btn-close-parameter-panel').click();
  const initial=await current(page);assert.equal(initial.mode,c.mode);assert.equal(initial.params.potentialShape,c.shape??initial.params.potentialShape);
  if(c.beta!==undefined){close(initial.params.lorentzBeta,c.beta,1e-12,'preset beta');close(initial.params.eventX,c.eventX,1e-12,'preset event x');close(initial.params.eventCt,c.eventCt,1e-12,'preset event ct');}
  verifyBaseline(initial,c,c.preset);
  return initial;
}
async function checkDynamic(page,c,label){
  const initial=await current(page),button=page.getByTestId('topbar-transport').getByTestId('btn-play-pause'),step=page.getByTestId('btn-step'),reset=page.getByTestId('btn-reset');
  assert.equal(await button.isDisabled(),false,label+' play disabled for evolving TDSE');
  await button.click();
  await page.waitForFunction(k=>{const cv=document.querySelector('[data-testid="simulation-canvas"]'),s=JSON.parse(cv?.dataset[k]??'null');return s&&s.t>.20;},DATA,{timeout:12000});
  await button.click();
  await page.waitForFunction(()=>document.querySelector('[data-testid="topbar-transport"] [data-testid="btn-play-pause"]')?.getAttribute('aria-label')==='运行');
  const paused=await current(page),t1=paused.t;
  await page.waitForTimeout(250);const stable=await current(page);
  assert.ok(t1>.2,label+' did not actually advance');
  close(stable.t,t1,.08,label+' paused time drift');
  assert.ok(Math.abs(paused.obs.totalNorm-1)<1e-9,label+' norm left unity');
  assert.ok(Math.abs(paused.obs.energyDrift)<1e-8,label+' energy drift too large');
  assert.ok(Math.abs(paused.obs.energyExpectation-initial.obs.energyExpectation)<1e-8,label+' initial energy changed under geometry-only patch');
  assert.equal(await step.isDisabled(),false);
  await step.click();
  await page.waitForFunction(({k,t})=>{const cv=document.querySelector('[data-testid="simulation-canvas"]'),s=JSON.parse(cv?.dataset[k]??'null');return s&&s.t>t;},{k:DATA,t:stable.t});
  const stepped=await current(page);
  assert.ok(stepped.t>stable.t,label+' single-step failed while paused');
  await reset.click();await page.waitForFunction(k=>JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset[k]??'null')?.t===0,DATA);
  const afterReset=await current(page);verifyBaseline(afterReset,c,label+' reset');
  const e={preset:c.preset,initial:{t:initial.t,obs:initial.obs},playingPaused:{t:paused.t,obs:paused.obs},
    stablePaused:{t:stable.t,obs:stable.obs},singleStep:{t:stepped.t,obs:stepped.obs},afterReset:{t:afterReset.t,obs:afterReset.obs}};
  report.motion.push(e);return e;
}
async function captureWorkbenchAndDirect(browser,size,c,doMotion=false){
  const {context,page,checks}=await safePage(browser,{...size,record:doMotion});
  const result={preset:c.preset,mode:c.mode,viewport:size.id,theme:size.theme,workbench:null,direct:null,story:[]};
  try{
    const initial=await open(page,size,c);
    if(doMotion)await checkDynamic(page,c,c.preset);
    await page.waitForTimeout(120);
    result.workbench=await inspect(page,c.preset+'-'+size.id+'-'+size.theme+'-workbench',c);
    if(size.width===390)verifyMobileCaptions(result.workbench,c,c.preset+' workbench '+size.theme);
    assert.deepEqual(checks.page,[],c.preset+' workbench page errors');
    assert.deepEqual(checks.external,[],c.preset+' workbench non-local requests');
    assert.deepEqual(checks.response,[],c.preset+' workbench HTTP errors');

    const before=await current(page);
    await page.getByTestId('btn-fullscreen-speech').click();
    await page.getByTestId('fullscreen-controls').waitFor({state:'visible'});
    const direct=await current(page);
    assert.equal(direct.t,before.t,'entering direct presentation changed physics state');
    result.direct=await inspect(page,c.preset+'-'+size.id+'-'+size.theme+'-direct',c);
    if(size.width===390)verifyMobileCaptions(result.direct,c,c.preset+' direct '+size.theme);
    await page.getByTestId('btn-exit-fullscreen-speech').click();
    await page.waitForTimeout(100);
    const after=await current(page);assert.equal(after.t,direct.t,'exiting direct presentation changed physics state');
    result.state={initialT:initial.t,directT:direct.t,afterDirectT:after.t};
    result.surfaceOverlaps={workbench:result.workbench.surfaceIntersections,direct:result.direct.surfaceIntersections};
  }finally{
    await context.close();
  }
  if(doMotion){
    const rawVideo=await page.video()?.path().catch(()=>null);
    if(rawVideo){
      const stable=path.join(OUT,c.preset+'-390x844-chalkboard-motion.webm');
      fs.copyFileSync(rawVideo,stable);
      const probeFile=stable+'.ffprobe.json';
      const probe=JSON.parse(execFileSync('ffprobe',['-v','error','-select_streams','v:0','-count_frames',
        '-show_entries','stream=codec_name,width,height,nb_read_frames,r_frame_rate:format=duration,size','-of','json',stable],{encoding:'utf8'}));
      const stream=probe.streams?.[0];
      assert.ok(['vp8','vp9'].includes(stream?.codec_name),c.preset+' motion codec');
      assert.ok(Number(stream?.nb_read_frames)>=25,c.preset+' video frame decode count');
      fs.writeFileSync(probeFile,JSON.stringify(probe,null,2)+'\n');
      result.motionVideo={file:path.basename(stable),sha256:hash(fs.readFileSync(stable)),bytes:fs.statSync(stable).size,
        ffprobeFile:path.basename(probeFile),ffprobeSha256:hash(fs.readFileSync(probeFile)),frames:Number(stream.nb_read_frames),duration:Number(probe.format.duration)};
    }else result.motionVideo=null;
    const motion=report.motion.find(x=>x.preset===c.preset);if(motion)motion.video=result.motionVideo;
  }
  if(checks.page.length||checks.response.length||checks.external.length)result.browserErrors=checks;
  assert.deepEqual(checks.page,[],c.preset+' page errors');
  assert.deepEqual(checks.external,[],c.preset+' non-local requests');
  assert.deepEqual(checks.response,[],c.preset+' HTTP errors');
  return result;
}
async function captureStory(browser){
  const size={id:'390x844-story',width:390,height:844,dpr:2,theme:'chalkboard'};
  const {context,page,checks}=await safePage(browser,size);
  const rows=[];
  try{
    await open(page,size,CASES[0]);
    await page.getByTestId('btn-fullscreen-speech').click();
    await page.getByTestId('fullscreen-controls').waitFor({state:'visible'});
    const toggle=page.getByTestId('btn-toggle-story');await toggle.click();
    const hud=page.getByTestId('story-hud');await hud.waitFor({state:'visible'});
    const expected=['tdse-sub-barrier-tunneling','tdse-double-barrier-resonance','minkowski-lorentz-twins'];
    for(let i=0;i<expected.length;i++){
      await page.waitForFunction(({n,count})=>document.querySelector('[data-testid="story-progress"]')?.textContent===n+'/'+count,{n:i+1,count:expected.length});
      await waitPaint(page);
      const caption=await page.getByTestId('story-caption').innerText();
      const render=await current(page);
      if(i<2){assert.equal(render.mode,'tdse-tunneling');assert.equal(render.params.potentialShape,i===0?'single-barrier':'double-barrier');}
      else assert.equal(render.mode,'minkowski-relativity');
      const snap=await inspect(page,'story-'+expected[i]+'-390x844',CASES[i]);
      verifyMobileCaptions(snap,CASES[i],'Story '+expected[i]);
      rows.push({beat:expected[i],caption,progress:i+1+'/'+expected.length,render:{t:render.t,mode:render.mode,params:render.params,bounds:render.bounds},surfaceIntersections:snap.surfaceIntersections,photo:snap.photo});
      if(i<expected.length-1){await page.getByTestId('btn-story-next').click();await page.waitForTimeout(120);}
    }
  }finally{await context.close();}
  report.story={status:'CAPTURED_3_OF_3_STOCK_BEATS',rows};
  assert.deepEqual(checks.page,[],'Story page errors');
  assert.deepEqual(checks.external,[],'Story attempted non-local request');
  assert.deepEqual(checks.response,[],'Story HTTP errors');
  for(const r of rows)assert.deepEqual(r.surfaceIntersections.filter(x=>x.surface==='story-hud'),[],r.beat+' model glyphs occluded by Story HUD');
  return rows;
}
let browser,served;
try{
  served=await startDistServer();browser=await launchBrowser();report.browser=browser.version();
  const buildPath='apps/web/dist';
  const files=[];
  const walk=dir=>fs.readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
    const f=path.join(dir,e.name);return e.isDirectory()?walk(f):[[path.relative(buildPath,f),hash(fs.readFileSync(f))]];
  });
  const manifest=walk(buildPath);report.build={sourceSha:report.sourceSha,distFiles:manifest.length,
    manifestSha256:hash(JSON.stringify(manifest)),indexSha256:hash(fs.readFileSync(path.join(buildPath,'index.html')))};
  const allScreens=[];
  for(const c of CASES){
    for(const size of sizes.slice(0,2)){
      const r=await captureWorkbenchAndDirect(browser,size,c,size.theme==='chalkboard'&&c.mode==='tdse-tunneling');
      report.observations.push(r);allScreens.push(r);
    }
  }
  for(const size of sizes.slice(2)){
    const c=CASES[1];const r=await captureWorkbenchAndDirect(browser,size,c,false);
    report.observations.push(r);allScreens.push(r);
  }
  await captureStory(browser);
}catch(e){
  report.issues.push(String(e.stack??e));
  fs.writeFileSync(path.join(OUT,'report.json'),JSON.stringify(report,null,2)+'\n');
  throw e;
}finally{
  const body=JSON.stringify(report,null,2)+'\n';
  fs.writeFileSync(path.join(OUT,'report.json'),body);
  fs.writeFileSync(path.join(OUT,'SHA256SUMS'),Object.entries({
    ...report.screenshotFiles.reduce((o,x)=>({...o,[x.file]:x.sha256}),{}),
    ...report.motion.reduce((o,x)=>x.video?({...o,[x.video.file]:x.video.sha256,[x.video.ffprobeFile]:x.video.ffprobeSha256}):o,{}),
    'report.json':hash(body)
  }).map(([f,sha])=>sha+'  '+f).join('\n')+'\n');
  try{await browser?.close();}finally{if(served)await new Promise(resolve=>served.server.close(resolve));}
}
