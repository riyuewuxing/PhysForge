// MIT. Separate, observable compositor trial; capture is overhead, never a substitute for the uninstrumented cadence or panel scanout.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {launchBrowser,startDistServer} from './g29_browser.mjs';
const width=Number(process.env.PF_SIZE),height=width===1280?720:1080,phase=process.env.PF_MM_PHASE;
const file='artifacts/display-'+phase+'-'+width;
fs.mkdirSync(file,{recursive:true});
const {server,origin}=await startDistServer(),browser=await launchBrowser();
const ctx=await browser.newContext({viewport:{width,height},serviceWorkers:'block',deviceScaleFactor:1,locale:'zh-CN'});
const p=await ctx.newPage(), cd=await ctx.newCDPSession(p);
const result={phase,width,height,source:process.env.GITHUB_SHA,product:process.env.PF_UI_PRODUCT,browser:browser.version(),errors:[],network:[],signals:{},trace:{},frames:[],clock:[]};
const save=()=>fs.writeFileSync(file+'/report.json',JSON.stringify(result,null,2)+'\n');
try{
  await ctx.route('**/*',r=>{const u=r.request().url();if(/^https?:/.test(u)&&new URL(u).origin!==origin){result.network.push('rejected');return r.abort();}return r.continue();});
  p.on('pageerror',e=>result.errors.push(e.message));
  await p.addInitScript(()=>{
    window.draws=0;for(const op of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced']){
      const original=WebGL2RenderingContext.prototype[op];
      WebGL2RenderingContext.prototype[op]=function(...args){if(args[op.includes('Elements')?1:2]>0)window.draws++;return Reflect.apply(original,this,args)};
    }
  });
  await p.goto(origin+'/PhysForge/?model=em-3d-magnetic-fields&preset=finite-solenoid-3d',{waitUntil:'networkidle'});
  await p.locator('[data-testid=app-shell][data-active-preset=finite-solenoid-3d]').waitFor();
  assert.equal(await p.evaluate(()=>[...document.scripts].map(x=>x.src).filter(Boolean).map(u=>new URL(u).pathname).find(s=>s.includes('/assets/index-'))),process.env.PF_SHELL_EXPECTED_ENTRY);
  const scene=p.getByTestId('three-stage-container');
  await scene.waitFor();
  await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=three-stage-container]')?.dataset.magneticRendered||'null')?.t===0);
  result.renderer=await scene.evaluate(e=>{const gl=e.querySelector('canvas').getContext('webgl2'),v=gl.getExtension('WEBGL_debug_renderer_info');return {name:v?gl.getParameter(v.UNMASKED_RENDERER_WEBGL):null,w:gl.drawingBufferWidth,h:gl.drawingBufferHeight,samples:gl.getParameter(gl.SAMPLES),dpr:devicePixelRatio,lines:e.dataset.fieldLineCount,turns:e.dataset.conductorCount};});
  assert.equal(+result.renderer.lines,33);assert.equal(+result.renderer.turns,10);
  const button=p.getByTestId('btn-play-pause');
  await button.click();await p.waitForFunction(()=>document.querySelector('[data-testid=btn-play-pause]')?.getAttribute('aria-label')==='暂停');
  await cd.send('Page.enable');
  const marks=[];
  cd.on('Tracing.dataCollected',({value})=>{
    for(const e of value){
      if(!/(FramePresented|DidPresentCompositorFrame|Display::DrawAndSwap|FrameDisplayed|SubmitCompositorFrame|SwapBuffers|DrawFrame$|DroppedFrame|PipelineReporter|FrameSequenceTracker|OnFramePresented|FrameReceived|Display::FrameDisplayed)/.test(e.name))continue;
      const k=e.name+':'+e.ph;
      result.signals[k]=(result.signals[k]??0)+1;
      if(!result.trace[k])result.trace[k]=[];
      if(result.trace[k].length<1024)result.trace[k].push([e.ts,e.dur??null,e.pid,e.tid]);
    }
  });
  await cd.send('Tracing.start',{categories:'viz,cc,benchmark,devtools.timeline,disabled-by-default-devtools.timeline.frame,graphics.pipeline',transferMode:'ReportEvents'});
  const read=async(ms)=>p.evaluate(ms=>new Promise(done=>{
    const values=[],start=performance.now();
    function clock(){
      const el=document.querySelector('[data-testid=three-stage-container]'),data=JSON.parse(el.dataset.magneticRendered);
      values.push([performance.timeOrigin+performance.now(),data.t,window.draws]);
      if(performance.now()-start>ms)return done(values);
      requestAnimationFrame(clock);
    }
    requestAnimationFrame(clock);
  }),ms);
  result.clock=await read(6000);
  const stopped=new Promise((done,reject)=>{const t=setTimeout(()=>reject(Error('trace deadline')),12000);cd.once('Tracing.tracingComplete',e=>{clearTimeout(t);done(e)});});
  await cd.send('Tracing.end');result.traceStatus=await stopped;
  const frames=result.frames;
  cd.on('Page.screencastFrame',async ({sessionId,data,metadata})=>{
    await cd.send('Page.screencastFrameAck',{sessionId}).catch(e=>result.errors.push(e.message));
    const pixels=Buffer.from(data,'base64'),sha=createHash('sha256').update(pixels).digest('hex');
    if(frames.length%12===0)fs.writeFileSync(file+'/'+frames.length+'.png',pixels);
    frames.push([metadata.timestamp*1000,sha,pixels.length,metadata.deviceWidth,metadata.deviceHeight]);
  });
  // A second pass, after the unrecorded compositor timing interval.
  await cd.send('Page.startScreencast',{format:'png',everyNthFrame:1});
  result.recorded=await read(4000);
  await cd.send('Page.stopScreencast');
  await button.click();
  const improved=result.clock.slice(1).filter((a,i)=>a[1]>result.clock[i][1]&&a[2]>result.clock[i][2]);
  result.glMotion=1000*improved.length/(result.clock.at(-1)[0]-result.clock[0][0]);
  result.distinctCaptures=new Set(frames.map(r=>r[1])).size;
  result.rateCapture=(frames.length-1)*1000/(frames.at(-1)[0]-frames[0][0]);
  assert.ok(improved.length>2&&Object.keys(result.signals).length&&result.distinctCaptures>2&&Number.isFinite(result.rateCapture));
  assert.ok(frames.every(v=>v[3]===width&&v[4]===height));
  assert.deepEqual(result.errors,[]);assert.deepEqual(result.network,[]);
  result.scope='Software browser compositor and capture. No physical panel scanout or hardware assertion.';
  result.status='OBSERVED';
  console.log(JSON.stringify({phase,width,gl:result.glMotion,frames:result.distinctCaptures,captureHz:result.rateCapture,signals:result.signals}));
}finally{save();await ctx.close();await browser.close();await new Promise(r=>server.close(r));}
