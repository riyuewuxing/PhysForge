import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import os from 'node:os';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const target='41467f00993d37842362c0908f9d528e2ca2d070';
const targetBlob='a3f50baabad8c90209cf94ae750d54de15032a8e';
const model='mech-dynamic-equilibrium',active='active-pulley-symmetry';
const period=2*Math.PI/.9, span=period+.06;
const view={width:1280,height:720};
const dist=path.resolve('apps/web/dist');
const dest=path.resolve('artifacts/v4-m02-active-pulley-live-sync');
fs.mkdirSync(dest,{recursive:true});
const file=f=>path.join(dest,f);
const hash=b=>createHash('sha256').update(b).digest('hex');
const git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim();
const json=(name,v)=>fs.writeFileSync(file(name),JSON.stringify(v,null,2)+'\n');
const report={
  product:target,harness:git('rev-parse','HEAD'),run:process.env.GITHUB_RUN_ID??null,targetBlob,
  viewport:{...view,dpr:1}, model,stock:active,period,span,
  policy:{time:'quasi-static demonstration seconds, not actual motion',monitor:'all values read in one requestAnimationFrame callback; nonrecorded pass only for performance',
    rounding:['angle 0.1 deg','T1/T2 0.01 N'],acceptance:{minDistinct:46,p95Ms:34,minDistinctFps:30}},
  runner:{platform:os.platform(),arch:os.arch(),release:os.release(),cpus:os.cpus().length,cpu:os.cpus()[0]?.model},
  problems:[],phases:{}
};
let browser,server,origin;
const tid=(p,k)=>p.getByTestId(k);
const fmtNum=v=>typeof v==='number'&&Number.isFinite(v);
const hist=rows=>rows.reduce((r,k)=>(r[k]=(r[k]??0)+1,r),{});
const quantile=(xs,q)=>{
  const a=xs.slice().sort((x,y)=>x-y);
  if(!a.length)return null;
  return a[Math.max(0,Math.ceil(a.length*q)-1)];
};
const writeReport=()=>json('report.json',report);
function warning(phase,label,error){
  report.problems.push({phase,label,error:String(error?.stack??error)});
  writeReport();
}
function demand(phase,condition,label,detail){
  if(!condition){
    report.problems.push({phase,label,detail});writeReport();
  }
}
function expected(t){
  const theta=47.5+37.5*Math.sin(.9*t+Math.asin((45-47.5)/37.5));
  return {theta,f:9.8/Math.sin(theta*Math.PI/180)};
}
function validateActiveSample(r){
  if(!r?.s||!r?.plot||!r.eqAngle||!r.eqForces)return {kind:'missing_surface'};
  const {t,angleDeg,force1,force2,solutionDefined,netResidualN}=r.s;
  const a=r.eqAngle.match(/^\\theta=([0-9]+\.[0-9])\^\\circ$/);
  const f=[...r.eqForces.matchAll(/T_([12])=([0-9]+\.[0-9]{2})\\,\\mathrm N/g)];
  if(!a||f.length!==2||f[0][1]!=='1'||f[1][1]!=='2')return {kind:'missing_readout_shape',angle:r.eqAngle,force:r.eqForces};
  const angleDisplay=a[1],aDisplay=f[0][2],bDisplay=f[1][2],want=expected(t);
  const values={display:{angle:angleDisplay,a:aDisplay,b:bDisplay},canvas:{t,angleDeg,force1,force2},plot:r.plot};
  if(![t,angleDeg,force1,force2,r.plot.t,r.plot.a,r.plot.b].every(fmtNum))return {kind:'nonfinite_sample',...values};
  if(r.chart.a!=='force1'||r.chart.b!=='force2'||r.chart.units!=='shared'||!r.chart.ink)return {kind:'wrong_actual_plot_channels',chart:r.chart,...values};
  if(Math.abs(angleDeg-want.theta)>2e-8||Math.abs(force1-want.f)>2e-8||Math.abs(force2-want.f)>2e-8||
    solutionDefined!==1||Math.abs(netResidualN)>1e-10)return {kind:'physical_state',expected:want,...values};
  if(Math.abs(r.plot.t-t)>1e-9||Math.abs(r.plot.a-force1)>1e-9||Math.abs(r.plot.b-force2)>1e-9)
    return {kind:'live_plot_mismatch',...values};
  if(angleDisplay!==angleDeg.toFixed(1)||aDisplay!==force1.toFixed(2)||bDisplay!==force2.toFixed(2))
    return {kind:'formula_display_mismatch',...values};
  return null;
}
async function createPage(phase){
  const context=await browser.newContext({viewport:view,deviceScaleFactor:1,locale:'zh-CN',reducedMotion:'no-preference',serviceWorkers:'block'});
  const p=await context.newPage();p.setDefaultTimeout(12500);
  phase.errors=[];phase.external=[];
  p.on('pageerror',e=>phase.errors.push(e.message));
  p.on('request',r=>{const url=r.url();if(/^https?:/.test(url)&&!url.startsWith(origin+'/'))phase.external.push(url);});
  await p.addInitScript(()=>{
    const e=(id,root=document)=>root?.querySelector('[data-testid="'+id+'"]')??null;
    const decode=(s)=>{try{return s?JSON.parse(s):null;}catch{return null;}};
    const ann=(root,id)=>{
      const f=root?.querySelector('[data-formula-id="'+id+'"]');
      const list=f?.querySelectorAll('annotation[encoding="application/x-tex"]');
      return list?.length===2 ? list[1].textContent : null;
    };
    const input=[];
    for(const kind of ['pointerdown','click','change']){
      document.addEventListener(kind,event=>{
        const hit=event.target.closest('[data-testid]');
        const id=hit?.dataset.testid;
        if(id&&['btn-play-pause','btn-step','preset-select','btn-toggle-formula-values','btn-expand-oscilloscope','scope-channel-a','scope-channel-b'].includes(id)){
          input.push({kind,id,trusted:event.isTrusted,value:hit.value??null,aria:hit.getAttribute('aria-label'),wallMs:Date.now()});
        }
      },true);
    }
    // Test-only readback; no app/store writes and no wrapped or replaced animation functions.
    const row=(ts)=>{
      const before=performance.now();
      const c=e('simulation-canvas'),u=e('uplot-container'),f=e('formula-card'),tr=e('topbar-transport');
      const s=decode(c?.dataset.equilibriumRendered),plot=decode(u?.dataset.pulleyLiveSample);
      const eqAngle=ann(f,'eq-forces'),eqForces=ann(f,'eq-law');
      return {rafMs:ts,wallMs:performance.timeOrigin+ts,callbackLagMs:before-ts,readMs:performance.now()-before,
        visible:document.visibilityState,playing:e('btn-play-pause',tr)?.getAttribute('aria-label')==='暂停',
        stock:e('preset-select')?.value??null,s,plot,eqAngle,eqForces,
        chart:{n:Number(u?.dataset.sampleCount??0),a:u?.dataset.plotChannelA??null,b:u?.dataset.plotChannelB??null,
          last:Number(u?.dataset.lastSampleT??NaN),ink:Boolean(u?.querySelector('.uplot canvas')),
          units:e('floating-scope-dock')?.dataset.scopeUnits??null}}
    };
    const run=(length,limitMs)=>{
      const rows=[];
      let first=null;
      const started=performance.now();
      return new Promise(resolve=>{
        function sample(ts){
          const r=row(ts);rows.push(r);
          if(r.playing&&r.s&&r.s.t>0&&first===null)first=r.s.t;
          if((first!==null&&r.s&&r.s.t-first>=length)||ts-started>=limitMs){resolve(rows);return;}
          requestAnimationFrame(sample);
        }
        requestAnimationFrame(sample);
      });
    };
    const burst=(n)=>new Promise(resolve=>{
      const rows=[];
      const frame=t=>{rows.push(row(t));if(rows.length===n)resolve(rows);else requestAnimationFrame(frame);};
      requestAnimationFrame(frame);
    });
    window.__m02LiveSyncProbe={run,burst,input};
  });
  return {p,context};
}
async function setup(p,which){
  await p.goto(origin+'/PhysForge/?model='+model,{waitUntil:'domcontentloaded'});
  await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
  const preset=tid(p,'preset-select');
  await preset.selectOption(which);
  await p.waitForFunction(()=>{
    const c=document.querySelector('[data-testid=simulation-canvas]');
    return JSON.parse(c?.dataset.equilibriumRendered||'null')?.t===0;
  });
  const expand=tid(p,'btn-expand-oscilloscope');
  if(await expand.isVisible())await expand.click();
  const plot=tid(p,'uplot-container');
  await plot.waitFor({state:'attached'});
  if(await plot.getAttribute('data-plot-channel-a')!== 'force1')await tid(p,'scope-channel-a').selectOption('force1');
  if(await plot.getAttribute('data-plot-channel-b')!== 'force2')await tid(p,'scope-channel-b').selectOption('force2');
  const toggle=tid(p,'btn-toggle-formula-values');
  if(await toggle.getAttribute('aria-pressed')!=='true')await toggle.click();
  await p.waitForFunction(()=>{
    const formula=document.querySelector('[data-testid="formula-card"]');
    return formula?.querySelector('[data-formula-id=eq-law]')?.querySelectorAll('annotation').length===2 &&
      document.querySelector('[data-testid="uplot-container"] canvas')!==null;
  });
  const speed=tid(p,'topbar-transport').getByLabel('播放倍速',{exact:true});
  assert.equal(await speed.inputValue(),'1','use actual selected one-times replay');
  await tid(p,'formula-card').locator('[data-formula-id="eq-law"] .pf-katex-row').last().scrollIntoViewIfNeeded();
  await p.evaluate(()=>document.fonts.ready);
  assert.equal(await tid(p,'app-shell').getAttribute('data-app-mode'),'studio');
  const ui=await p.evaluate(()=>{
    const r=el=>{const b=el.getBoundingClientRect();return [b.x,b.y,b.width,b.height];};
    const panel=document.querySelector('[data-testid=right-control-panel]');
    const formula=document.querySelector('[data-testid=formula-card]');
    const node=Array.from(formula.querySelectorAll('[data-formula-id=eq-law] .pf-katex-row')).at(-1);
    return {viewport:[innerWidth,innerHeight,devicePixelRatio],ua:navigator.userAgent,
      chart:r(document.querySelector('[data-testid=uplot-container]')),
      canvas:r(document.querySelector('[data-testid=simulation-canvas]')),formula:r(formula),formulaValue:r(node),panel:panel?r(panel):null,
      formulaCss:getComputedStyle(node).visibility, documentVisible:document.visibilityState,
      formulaInViewport:(()=>{const b=node.getBoundingClientRect();return b.left>=0&&b.top>=0&&b.right<=innerWidth+1&&b.bottom<=innerHeight+1;})()};
  });
  assert.ok(ui.formulaInViewport&&ui.formulaCss==='visible'&&ui.documentVisible==='visible','actual studio numeric formula is readable in viewport');
  return ui;
}
const play=(p)=>tid(p,'topbar-transport').getByTestId('btn-play-pause');
const step=(p)=>tid(p,'topbar-transport').getByTestId('btn-step');
const burst=(p,n)=>p.evaluate(count=>window.__m02LiveSyncProbe.burst(count),n);
function outcome(all){
  const scored=all.filter(q=>q.playing&&((q.s?.t??0)>0)), uniq=[];
  for(const q of scored){if(!uniq.length||q.s.t>uniq.at(-1).s.t+1e-11)uniq.push(q);}
  const rates=scored.slice(1).map((r,i)=>r.rafMs-scored[i].rafMs);
  const phys=uniq.slice(1).map((r,i)=>r.s.t-uniq[i].s.t), slopes=uniq.slice(1).map((r,i)=>Math.sign(r.s.angleDeg-uniq[i].s.angleDeg)).filter(Boolean);
  const min=uniq.reduce((a,b)=>(!a||b.s.angleDeg<a.s.angleDeg)?b:a,null);
  const max=uniq.reduce((a,b)=>(!a||b.s.angleDeg>a.s.angleDeg)?b:a,null);
  const errors=scored.flatMap((r,i)=>{const why=validateActiveSample(r);return why?[{i,rafMs:r.rafMs,...why}]:[];});
  return {rows:all.length,scored:scored.length,distinct:uniq.length,duplicated:scored.length-uniq.length,
    visibleFrames:scored.filter(r=>r.visible==='visible').length,first:uniq[0]?.s??null,last:uniq.at(-1)?.s??null,
    modelSpan:uniq.length>1?uniq.at(-1).s.t-uniq[0].s.t:null,
    extrema:{low:min?.s??null,high:max?.s??null},turns:slopes.filter((v,i)=>v!==slopes[i-1]),
    timing:{median:quantile(rates,.50),p95:quantile(rates,.95),max:rates.length?Math.max(...rates):null,
      countOver34:rates.filter(n=>n>34).length,
      fps:rates.length?rates.length*1000/(scored.at(-1).rafMs-scored[0].rafMs):null,
      distinctFps:scored.length>1?(uniq.length-1)*1000/(scored.at(-1).rafMs-scored[0].rafMs):null,
      readP95:quantile(scored.map(r=>r.readMs),.95),callbackLagP95:quantile(scored.map(r=>r.callbackLagMs),.95),
      modeledStepJumpHistogram:hist(phys.map(dt=>Math.round(dt*240))),
      backwardStates:scored.slice(1).filter((r,i)=>r.s.t<scored[i].s.t-1e-10).length,
      fixedGridDeviation:uniq.length?Math.max(...uniq.map(r=>Math.abs(r.s.t*240-Math.round(r.s.t*240)))):null},
    errors};
}

async function performancePhase(){
  const phase=report.phases.performance={mode:'no recording, no screenshots while timing'};
  const {p,context}=await createPage(phase);
  try{
    phase.ui=await setup(p,active);
    const initial=(await burst(p,2)).at(-1);
    phase.initial=initial;
    demand('performance',initial.s?.t===0&&validateActiveSample(initial)===null,'initial formula/plot/physical consistency',validateActiveSample(initial));
    await p.evaluate(n=>{window.__m02Run=window.__m02LiveSyncProbe.run(n,30000);},span);
    await play(p).click();
    const rows=await p.evaluate(()=>window.__m02Run);
    json('active-nonrecorded-one-raf.json',rows);
    phase.result=outcome(rows);
    const {scored,visibleFrames,distinct,modelSpan,extrema,turns,errors,timing}=phase.result;
    await play(p).click();
    await p.waitForFunction(()=>document.querySelector('[data-testid=topbar-transport] [data-testid=btn-play-pause]')?.getAttribute('aria-label')==='运行');
    const held=await burst(p,10);
    phase.pause=held;
    await p.screenshot({path:file('01-active-studio-after-real-pause.png')});
    await step(p).click();
    await p.waitForFunction(t=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.equilibriumRendered||'null')?.t>t+1e-8,held.at(-1).s?.t??-1);
    const advanced=await burst(p,6);
    phase.step=advanced;
    const dt=advanced.at(-1).s?.t-held.at(-1).s?.t;
    phase.stepDt=dt;
    await p.screenshot({path:file('02-active-studio-after-real-step.png')});
    phase.input=await p.evaluate(()=>window.__m02LiveSyncProbe.input);
    const clicks=phase.input.filter(e=>e.kind==='click'&&e.trusted);
    demand('performance',clicks.filter(e=>e.id==='btn-play-pause').length===2&&clicks.filter(e=>e.id==='btn-step').length===1,'trusted actual play, pause and step',clicks);
    demand('performance',scored>0&&visibleFrames===scored&&timing.backwardStates===0,'visible monotonic real browser capture',timing);
    demand('performance',distinct>45&&(modelSpan??0)>=period&&extrema.low?.angleDeg<=10.05&&extrema.high?.angleDeg>=84.95&&turns.join(',')==='1,-1,1','one complete actual angle scan, both checkpoints and turn senses',{distinct,modelSpan,extrema,turns});
    demand('performance',errors.length===0,'all same-RAF Canvas, plotted endpoints, and rounded rendered KaTeX match',{count:errors.length,first:errors[0],last:errors.at(-1),groups:hist(errors.map(r=>r.kind))});
    demand('performance',timing.p95!==null&&timing.p95<=34&&timing.distinctFps>30,'software-rendered throughput at least 30 distinct FPS without sustained long gaps',timing);
    const heldErr=held.map(r=>validateActiveSample(r)).filter(Boolean);
    const stepErr=advanced.map(r=>validateActiveSample(r)).filter(Boolean);
    demand('performance',!heldErr.length&&held.every(r=>!r.playing&&r.s?.t===held.at(-1).s?.t),'pause is held, chart and formula match same actual state',{errors:heldErr});
    demand('performance',!stepErr.length&&Math.abs(dt-1/60)<1e-9&&advanced.every(r=>!r.playing&&r.s?.t===advanced.at(-1).s?.t),'trusted step advances exactly 1/60 and holds same three displays',{dt,errors:stepErr});
  }catch(e){
    await p.screenshot({path:file('failed-performance-current-native.png')}).catch(()=>{});
    throw e;
  }finally{
    if(!phase.input)phase.input=await p.evaluate(()=>window.__m02LiveSyncProbe.input).catch(()=>[]);
    demand('performance',phase.errors.length===0&&phase.external.length===0,'no unexpected errors or network',{errors:phase.errors,external:phase.external});
    writeReport();await context.close();
  }
}

async function originalPhase(){
  const phase=report.phases.original={mode:'separate real CDP capture; no performance scoring'};
  const {p,context}=await createPage(phase);
  const frames=[],framesDir=file('native-cycle-cdp'),pending=new Set();
  fs.mkdirSync(framesDir,{recursive:true});
  let cdp;
  try{
    phase.ui=await setup(p,active);
    cdp=await context.newCDPSession(p);
    cdp.on('Page.screencastFrame',e=>{
      const ack=cdp.send('Page.screencastFrameAck',{sessionId:e.sessionId}).catch(()=>null);
      pending.add(ack);ack.finally(()=>pending.delete(ack));
      const bytes=Buffer.from(e.data,'base64'),f=String(frames.length).padStart(4,'0')+'.jpg';
      fs.writeFileSync(path.join(framesDir,f),bytes);
      frames.push({file:f,bytes:bytes.length,sha256:hash(bytes),timestamp:e.metadata.timestamp??null,viewportSize:[e.metadata.deviceWidth,e.metadata.deviceHeight],offsetTop:e.metadata.offsetTop});
    });
    await cdp.send('Page.startScreencast',{format:'jpeg',quality:72,maxWidth:view.width,maxHeight:view.height,everyNthFrame:2});
    await p.evaluate(n=>{window.__m02Run=window.__m02LiveSyncProbe.run(n,30000);},span);
    await play(p).click();
    const rows=await p.evaluate(()=>window.__m02Run);
    json('active-recorded-one-raf.json',rows);
    await play(p).click();
    await burst(p,5);
    phase.monitor=outcome(rows);
    // Raw Canvas and pixels are from this recording pass, not the perf score.
    phase.monitor.surfaceErrorCount=phase.monitor.errors.length;
    phase.monitor.firstSurfaceError=phase.monitor.errors[0]??null;
    delete phase.monitor.errors;
  }finally{
    await cdp?.send('Page.stopScreencast').catch(()=>{});
    await Promise.allSettled([...pending]);
    phase.input=await p.evaluate(()=>window.__m02LiveSyncProbe.input).catch(()=>[]);
    phase.frames={count:frames.length,unique:new Set(frames.map(q=>q.sha256)).size,first:frames[0]??null,last:frames.at(-1)??null};
    const known=frames.filter(f=>fmtNum(f.timestamp));
    phase.frames.duration=known.length>1?known.at(-1).timestamp-known[0].timestamp:null;
    phase.frames.maxGap=known.length>1?Math.max(...known.slice(1).map((x,i)=>x.timestamp-known[i].timestamp)):null;
    json('native-cycle-cdp-index.json',frames);
    demand('original',phase.frames.unique>45&&(phase.frames.duration??0)>=period&&(phase.monitor?.modelSpan??0)>=period,
      'continuous genuine full-viewport frames covering a true parameter cycle',{frames:phase.frames,span:phase.monitor?.modelSpan??null});
    writeReport();await context.close();
  }
}

async function negativePhase(){
  const phase=report.phases.sameModelNegative={stock:'hinged-rod-compression-tension',scope:'only the live-pulley guard and existing scope remain intact'};
  const {p,context}=await createPage(phase);
  try{
    phase.ui=await setup(p,phase.stock);
    await p.evaluate(()=>{window.__m02Run=window.__m02LiveSyncProbe.run(.30,8000);});
    await play(p).click();
    const rows=await p.evaluate(()=>window.__m02Run);
    const live=rows.filter(r=>r.playing&&(r.s?.t??0)>0);
    await play(p).click();
    phase.input=await p.evaluate(()=>window.__m02LiveSyncProbe.input);
    const chart=live.filter(r=>r.chart.ink&&r.chart.n>1&&r.chart.a==='force1'&&r.chart.b==='force2'&&r.chart.last>0);
    const tCount=new Set(live.map(r=>r.s.t)).size,plotCount=new Set(chart.map(r=>r.chart.last)).size;
    phase.result={tCount,plotCount,pulleyTagged:rows.filter(r=>r.plot!==null).length,last:live.at(-1)??null};
    json('hinged-negative-guard-one-raf.json',rows);
    demand('negative',phase.result.pulleyTagged===0&&plotCount>1&&tCount>2,'no active-pulley marker and old native plot still updates',phase.result);
  }finally{writeReport();await context.close();}
}

try{
  assert.equal(git('rev-parse','HEAD:apps/web/src/components/SimulationStage.tsx'),targetBlob);
  const diff=git('diff','--name-only',target,'HEAD').split('\n').filter(Boolean);
  assert.deepEqual(diff,[
    '.github/workflows/v4-m02-active-pulley-live-sync-luna-a.yml','scripts/dot-m02-active-pulley-live-sync-raf.mjs'
  ]);
  report.ownPaths=diff;
  const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(x=>{
    const n=path.join(d,x.name);
    return x.isDirectory()?walk(n):[[path.relative(dist,n),hash(fs.readFileSync(n))]];
  });
  const entries=walk(dist);
  report.dist={files:entries.length,sha256:hash(JSON.stringify(entries)),indexSha256:hash(fs.readFileSync(path.join(dist,'index.html')))};
  const host=await startDistServer();server=host.server;origin=host.origin;
  browser=await launchBrowser();report.browser=browser.version();
  for(const [n,op] of [['performance',performancePhase],['original',originalPhase],['negative',negativePhase]]){
    try{await op();}catch(e){warning(n,'phase failed',e);}
  }
} catch(e){warning('setup','candidate provenance or browser setup failed',e);}
finally{
  report.status=report.problems.length?'SCOPED_RED_OR_PARTIAL':'SCOPED_NATIVE_PASS_NOT_STRICT';
  writeReport();
  await browser?.close();
  if(server)await new Promise(r=>server.close(r));
  console.log(JSON.stringify({status:report.status,problems:report.problems,dist:report.dist,perf:report.phases.performance?.result},null,2).slice(0,12000));
  if(report.problems.length)process.exitCode=1;
}
