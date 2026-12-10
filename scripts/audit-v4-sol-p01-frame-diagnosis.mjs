import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const out='artifacts/p01-live-frame-diagnosis';
fs.mkdirSync(out,{recursive:true});
const product='2839844348a6b5e745e83c137b0e33b10409314d';
const expected='/PhysForge/assets/index-BaValxWI.js';
const report={schema:1,product,harness:process.env.GITHUB_SHA,run:process.env.GITHUB_RUN_ID,hardware:false,
  purpose:'Measure Blink/JavaScript main-thread budget versus wall time; CPU samples hint where work occurred, not GPU causality.',rows:[]};
const save=()=>fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
const {server,origin}=await startDistServer(),browser=await launchBrowser();
report.browser=browser.version();
const spec=[
  ['W02','wave-2d-ripple-fdtd','fdtd-single-slit-diffraction','rippleRendered','fieldTime'],
  ['B3','builder-optics-ray','tir-water-air','b3Rendered','t']
];
const sizes=[[1280,720],[1920,1080]];
try{
  for(const [code,model,preset,datasetKey,clock] of spec)for(const [width,height] of sizes)for(const mode of ['plain','js-sampled']){
    const row={code,model,preset,width,height,mode,external:[],errors:[]};report.rows.push(row);
    const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,serviceWorkers:'block',locale:'zh-CN'});
    await ctx.route('**/*',route=>{
      const url=route.request().url();
      if(/^https?:/.test(url)&&new URL(url).origin!==origin){row.external.push(url);return route.abort();}
      return route.continue();
    });
    const p=await ctx.newPage();
    p.on('pageerror',e=>row.errors.push(e.message));
    try{
      await p.goto(origin+'/PhysForge/?model='+model+'&preset='+preset,{waitUntil:'networkidle'});
      await p.waitForFunction(({model,preset,k})=>
        document.querySelector('[data-testid=app-shell]')?.dataset.modelId===model
        &&document.querySelector('[data-testid=preset-select]')?.value===preset
        &&Boolean(document.querySelector('[data-testid=simulation-canvas]')?.dataset[k]),{model,preset,k:datasetKey});
      const actual=await p.evaluate(()=>[...document.scripts].map(x=>x.src).find(x=>/\/assets\/index-[^/]+\.js$/.test(x)));
      assert.equal(new URL(actual).pathname,expected);
      await p.evaluate(()=>document.fonts.ready.then(()=>true));
      const cdp=await ctx.newCDPSession(p);
      await cdp.send('Performance.enable',{timeDomain:'timeTicks'});
      if(mode==='js-sampled'){await cdp.send('Profiler.enable');await cdp.send('Profiler.setSamplingInterval',{interval:1000});}
      const play=p.getByTestId('btn-play-pause').first();
      assert.ok(await play.isEnabled());
      assert.equal(await play.getAttribute('aria-label'),'运行');
      await play.click();
      await p.waitForFunction(({k,clock})=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset[k]||'null')?.[clock]>=.125,{k:datasetKey,clock});
      const start=await cdp.send('Performance.getMetrics');
      if(mode==='js-sampled')await cdp.send('Profiler.start');
      row.cadence=await p.getByTestId('simulation-canvas').evaluate((el,{k,clock})=>new Promise(resolve=>{
        const read=()=>JSON.parse(el.dataset[k]),times=[],first=read(),beg=performance.now();
        let last=el.dataset[k],distinct=0;
        function tick(t){
          times.push(t);const next=el.dataset[k];
          if(last!==next){last=next;distinct++;}
          if(times.length<181&&t-beg<13000){requestAnimationFrame(tick);return;}
          const d=times.slice(1).map((x,i)=>x-times[i]),order=[...d].sort((a,b)=>a-b),end=read();
          const span=times.at(-1)-times[0];
          resolve({rawIntervalsMs:d,span,rate:1000*d.length/span,p95:order[Math.min(order.length-1,Math.floor(.95*order.length))],
            distinct,clockBefore:first[clock],clockAfter:end[clock],first,end,drawingBuffer:[el.width,el.height]});
        }
        requestAnimationFrame(tick);
      }),{k:datasetKey,clock});
      const end=await cdp.send('Performance.getMetrics');
      if(mode==='js-sampled'){
        const {profile}=await cdp.send('Profiler.stop');
        assert.ok(profile.samples?.length>100&&profile.timeDeltas.length===profile.samples.length);
        const file=code+'-'+width+'-cpu-profile.json';
        const bytes=JSON.stringify(profile);fs.writeFileSync(path.join(out,file),bytes);
        const funcs=new Map(profile.nodes.map(n=>[n.id,n.callFrame])),weights=new Map();
        for(let i=0;i<profile.samples.length;i++){
          const f=funcs.get(profile.samples[i]);
          const label=f?.url?
            (f.url.startsWith(origin)?new URL(f.url).pathname:f.url)+':'+(Number(f.lineNumber)+1)+':'+(Number(f.columnNumber)+1)+' '+f.functionName
            :f?.functionName||'(unresolved)';
          weights.set(label,(weights.get(label)||0)+profile.timeDeltas[i]);
        }
        row.profile={file,sha256:createHash('sha256').update(bytes).digest('hex'),samples:profile.samples.length,
          topLeafSamplesMs:[...weights].sort((a,b)=>b[1]-a[1]).slice(0,15).map(([source,x])=>[source,x/1000])};
      }
      await play.click();
      assert.equal(await play.getAttribute('aria-label'),'运行');
      assert.equal(row.cadence.rawIntervalsMs.length,180);
      assert.ok(row.cadence.rawIntervalsMs.every(x=>Number.isFinite(x)&&x>0));
      assert.ok(row.cadence.clockAfter>row.cadence.clockBefore&&row.cadence.distinct>100);
      const before=Object.fromEntries(start.metrics.map(x=>[x.name,x.value]));
      const after=Object.fromEntries(end.metrics.map(x=>[x.name,x.value]));
      const names=['ScriptDuration','TaskDuration','LayoutDuration','RecalcStyleDuration','V8CompileDuration'];
      row.mainThreadMs=Object.fromEntries(names.map(k=>[k,(after[k]-before[k])*1000]));
      assert.ok(Object.values(row.mainThreadMs).every(x=>Number.isFinite(x)&&x>=0));
      row.mainThreadShare=row.mainThreadMs.TaskDuration/row.cadence.span;
      assert.deepEqual(row.external,[]);assert.deepEqual(row.errors,[]);
      row.nominal60=mode==='plain'?row.cadence.rate>=59&&row.cadence.p95<=17:null;
      row.status='MEASURED';
    }catch(e){row.error=String(e?.stack??e);row.status='FAILED';console.error(row.error);}
    finally{await ctx.close();save();}
  }
}finally{
  await browser.close();await new Promise(ok=>server.close(ok));
  report.status=report.rows.length===8&&report.rows.every(r=>r.status==='MEASURED')?'MEASURED_NON_CAUSAL':'INCOMPLETE';
  if(report.status==='INCOMPLETE')process.exitCode=1;
  save();
  for(const r of report.rows)console.log(r.code,r.width,r.mode,r.status,'Hz',r.cadence?.rate,'p95',r.cadence?.p95,'taskShare',r.mainThreadShare,'ms',JSON.stringify(r.mainThreadMs),r.error??'');
}
