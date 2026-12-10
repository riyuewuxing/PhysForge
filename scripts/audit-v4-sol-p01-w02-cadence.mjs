import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const out='artifacts/p01-wave-cadence';
const phase=process.env.P01_PHASE;
const runTag=process.env.P01_RUN_TAG;
const expected=process.env.P01_EXPECTED_ENTRY;
const width=Number(process.env.P01_WIDTH);
assert.ok(['baseline','candidate'].includes(phase));
assert.ok(['a1','b1','b2','a2'].includes(runTag));
assert.ok([1280,1920].includes(width));
assert.ok(/^\/PhysForge\/assets\/index-[A-Za-z0-9_-]+\.js$/.test(expected??''));
const height=width===1280?720:1080;
const model='wave-2d-ripple-fdtd',preset='fdtd-single-slit-diffraction';
const file=path.resolve(out,phase+'.html');
const hash=b=>createHash('sha256').update(b).digest('hex');
const html=fs.readFileSync(file);
assert.ok(html.length<2_500_000,'do not raise the standalone cut size limit');
const entrySource={base:process.env.P01_BASE,overlay:phase==='candidate'?process.env.GITHUB_SHA:null,buildEntry:expected,
  diagram:phase==='candidate'?process.env.P01_CANDIDATE_BLOB:process.env.P01_BASELINE_BLOB};
const report={schema:1,run:process.env.GITHUB_RUN_ID,phase,runTag,width,height,model,preset,entrySource,hardware:false,
  html:{bytes:html.length,sha256:hash(html)},rows:[]};
const save=()=>fs.writeFileSync(path.join(out,width+'-'+runTag+'.json'),JSON.stringify(report,null,2)+'\n');
const {server,origin}=await startDistServer();
const browser=await launchBrowser();
report.browser=browser.version();
try{
  for(const host of width===1280?['file','web']:['web','file']){
    const off=host==='file';
    const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,offline:off,locale:'zh-CN',serviceWorkers:'block'});
    const row={host,urls:[],errors:[],checks:[],pngs:[]};report.rows.push(row);
    await ctx.route('**/*',r=>{
      const u=r.request().url();
      if(/^https?:/.test(u)&&(off||new URL(u).origin!==origin)){
        row.urls.push(u);return r.abort();
      }
      return r.continue();
    });
    const p=await ctx.newPage();
    p.on('pageerror',e=>row.errors.push(e.message));
    await p.addInitScript(()=>{
      const original=HTMLCanvasElement.prototype.getContext;
      let validCanvases=0,putCalls=0;
      HTMLCanvasElement.prototype.getContext=function(...args){
        if(args[0]==='2d'&&this.width===200&&this.height===150)validCanvases++;
        return Reflect.apply(original,this,args);
      };
      const put=CanvasRenderingContext2D.prototype.putImageData;
      CanvasRenderingContext2D.prototype.putImageData=function(...args){
        if(this.canvas.width===200&&this.canvas.height===150)putCalls++;
        return Reflect.apply(put,this,args);
      };
      window.__p01RasterCounts=()=>({putCalls,validCanvases});
    });
    const id=off?'sf-canvas':'simulation-canvas';
    try{
      await p.goto(off?pathToFileURL(file).href:origin+'/PhysForge/?model='+model+'&preset='+preset,{waitUntil:'networkidle'});
      if(off){
        assert.equal(await p.getByTestId('singlefile-shell').getAttribute('data-model-id'),model);
        assert.ok(p.url().startsWith('file:'),'actual disconnected file navigation');
      }else{
        await p.waitForFunction(({model,preset})=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===model&&document.querySelector('[data-testid=preset-select]')?.value===preset,{model,preset});
        const entry=await p.evaluate(()=>[...document.scripts].map(x=>x.src).find(x=>x&&/\/assets\/index-[^/]+\.js$/.test(x)));
        assert.equal(new URL(entry).pathname,expected);
      }
      await p.evaluate(()=>document.fonts.ready.then(()=>true));
      const canvas=p.getByTestId(id).first();
      const play=p.getByTestId(off?'sf-play-pause':'btn-play-pause').first();
      const single=p.getByRole('button',{name:'单步',exact:true});
      const read=()=>canvas.evaluate(el=>JSON.parse(el.dataset.rippleRendered??'null'));
      const painted=()=>p.waitForFunction(id=>{
        const state=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.rippleRendered||'null');
        return state?.mode==='single-slit'&&state?.outerTime===0&&state?.geometryValid===1;
      },id);
      await painted();
      const capture=async name=>{
        await p.mouse.move(3,3);
        await p.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok(true)))));
        const snap=await canvas.evaluate(el=>({raw:JSON.parse(el.dataset.rippleRendered),width:el.width,height:el.height,
                                             png:el.toDataURL('image/png').split(',')[1]}));
        const {png,...same}=snap;
        row.checks.push({name,...same,canvasPngSha256:hash(Buffer.from(png,'base64'))});
        const fname=width+'-'+runTag+'-'+host+'-'+name+'.png';
        const buf=await p.screenshot({path:path.join(out,fname),animations:'disabled'});
        row.pngs.push({file:fname,sha256:hash(buf),bytes:buf.length});
      };
      const nativeStep=async()=>{
        const a=await read();
        if(off){assert.equal(await single.count(),1);await single.click();}
        else await p.keyboard.press('s');
        await p.waitForFunction(({id,k})=>JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.rippleRendered||'null')?.stepsRun===k,{id,k:a.stepsRun+4});
      };
      const initial=await read();
      assert.equal(initial.geometry.apertures[0].widthCells,8);
      assert.equal(initial.maxAmplitude,0);
      await capture('zero');
      for(let i=0;i<10;i++)await nativeStep();
      const stepped=await read();
      assert.equal(stepped.stepsRun,40);
      assert.ok(Math.abs(stepped.fieldTime-40/240)<1e-12&&stepped.maxAmplitude>0,
        'native single steps must generate a nonzero rendered field at the exact sampled grid time');
      await capture('advanced-40-ticks');
      await play.click();
      await p.waitForFunction(({id,k})=>JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.rippleRendered||'null')?.stepsRun>=k+12,{id,k:stepped.stepsRun});
      row.cadence=await canvas.evaluate(el=>new Promise(ok=>{
        const times=[],start=performance.now(),read=()=>JSON.parse(el.dataset.rippleRendered);
        const initial=read(),rasterStart=window.__p01RasterCounts();
        let last=el.dataset.rippleRendered,distinct=0;
        function sample(t){
          times.push(t);
          const next=el.dataset.rippleRendered;
          if(last!==next){distinct++;last=next;}
          if(times.length<181&&t-start<12000){requestAnimationFrame(sample);return;}
          const intervals=times.slice(1).map((val,i)=>val-times[i]);
          const sorted=[...intervals].sort((a,b)=>a-b),quant=p=>sorted[Math.min(sorted.length-1,Math.floor(p*sorted.length))];
          const end=read(),rasterEnd=window.__p01RasterCounts(),span=times.at(-1)-times[0];
          ok({intervals,ticksBefore:initial.stepsRun,ticksAfter:end.stepsRun,
            fieldBefore:initial.fieldTime,fieldAfter:end.fieldTime,endAmplitude:end.maxAmplitude,endLag:end.fieldLag,
            rasterUploads:rasterEnd.putCalls-rasterStart.putCalls,rasterCtxLookups:rasterEnd.validCanvases-rasterStart.validCanvases,
            distinctPaintedStates:distinct,rate:1000*intervals.length/span,span,p50:quant(.5),p95:quant(.95),p99:quant(.99)});
        }
        requestAnimationFrame(sample);
      }));
      await play.click();
      const a=row.cadence;
      assert.equal(a.intervals.length,180);
      assert.ok(a.intervals.every(x=>Number.isFinite(x)&&x>0));
      assert.ok(a.ticksAfter>a.ticksBefore&&a.distinctPaintedStates>100&&a.rasterUploads>100&&a.endAmplitude>0);
      assert.ok(Math.abs(a.fieldAfter-a.ticksAfter/240)<1e-12&&a.endLag>=-1e-10&&a.endLag<=1/240+1e-10);
      row.nominal60=a.rate>=59&&a.p95<=17;
      assert.deepEqual(row.errors,[]);assert.deepEqual(row.urls,[]);
      row.status='MEASURED';
    }catch(e){row.status='FAILED';row.failure=String(e?.stack??e);console.error(row.failure);}
    finally{await ctx.close();save();}
  }
}finally{
  await browser.close();await new Promise(resolve=>server.close(resolve));
  report.status=report.rows.length===2&&report.rows.every(r=>r.status==='MEASURED')?'MEASURED':'INCOMPLETE';
  save();
  if(report.status!=='MEASURED')process.exitCode=1;
  for(const r of report.rows)console.log(phase,width,r.host,r.status,r.cadence?.rate,r.cadence?.p95,r.nominal60,r.failure??'');
}
