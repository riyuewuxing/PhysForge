// MIT. Independent, NON-SCORING reference workload, plus the real, unmodified product.
// Identical host, browser, display signal, context flags and backing size. Never use a
// single triangle result as product throughput, hardware proof or theoretical limit.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import {launchBrowser,startDistServer} from '../../../../astra-final-closure-20261213/delivery/a04/qa/g29_browser.mjs';
const width=+process.env.PF_LANE, height=width===1280?720:1080;
const {server,origin}=await startDistServer(),browser=await launchBrowser();
const meta={runner:process.env.GITHUB_SHA,product:process.env.PF_UI_PRODUCT,width,height,browser:browser.version(),
  logicalCPUs:os.availableParallelism(),cpu:os.cpus()[0]?.model,DRI:fs.existsSync('/dev/dri'),trials:[]};
const errors=[];
const digest=async p=>p.evaluate(async()=>{
  const cv=document.querySelector('[data-testid=three-stage-container] canvas')||document.querySelector('canvas');
  const ab=await(new Promise(done=>cv.toBlob(done))).then(t=>t.arrayBuffer());
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',ab)),n=>n.toString(16).padStart(2,'0')).join('');
});
let settings;
try{
 for(const mode of ['lesson','triangle','field','lesson']){
  const c=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
  await c.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  const p=await c.newPage(),cd=await c.newCDPSession(p);
  p.on('pageerror',e=>errors.push(e.message));
  if(mode==='lesson'){
   await p.goto(origin+'/PhysForge/?model=em-3d-magnetic-fields&preset=finite-solenoid-3d',{waitUntil:'networkidle'});
   await p.locator('[data-testid=app-shell][data-active-preset=finite-solenoid-3d]').waitFor();
   assert.equal(await p.evaluate(()=>[...document.scripts].map(x=>x.src).filter(Boolean).map(u=>new URL(u).pathname).find(s=>s.includes('/assets/index-'))),process.env.PF_SHELL_EXPECTED_ENTRY);
   await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=three-stage-container]')?.dataset.magneticRendered||'null')?.t===0);
   const view=await p.getByTestId('three-stage-container').evaluate(el=>{
    const gl=el.querySelector('canvas').getContext('webgl2'),dbg=gl.getExtension('WEBGL_debug_renderer_info');
    return {name:dbg?gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL):null,w:gl.drawingBufferWidth,h:gl.drawingBufferHeight,
     flags:gl.getContextAttributes(),samples:gl.getParameter(gl.SAMPLES),lines:+el.dataset.fieldLineCount,turns:+el.dataset.conductorCount};
   });
   if(!settings)settings=view;
   else assert.deepEqual(view,settings);
   assert.equal(view.samples,4); assert.equal(view.lines,33);assert.equal(view.turns,10);
   await p.getByTestId('btn-play-pause').click();
   await p.waitForFunction(()=>document.querySelector('[data-testid=btn-play-pause]')?.getAttribute('aria-label')==='暂停');
  }else{
   // Blank local HTML, not a hidden, co-resident or modified copy of the application.
   await p.route(origin+'/triangle.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><style>body{margin:0}</style><canvas></canvas>'}));
   await p.goto(origin+'/triangle.html');
   const control=await p.evaluate(({w,h,flags,small})=>{
    const el=document.querySelector('canvas');el.width=w;el.height=h;
    const gl=el.getContext('webgl2',flags),dbg=gl.getExtension('WEBGL_debug_renderer_info');
    const program=gl.createProgram();
    for(const [type,src] of [[gl.VERTEX_SHADER,'void main(){vec2 p=gl_VertexID==0?vec2(-1.,-1.):gl_VertexID==1?vec2(3.,-1.):vec2(-1.,3.);gl_Position=vec4(p,0.,1.);}'],
     [gl.FRAGMENT_SHADER,'precision highp float;uniform float k;out vec4 color;void main(){color=vec4(k,1.-k,0.3,1.);}']]){
     const sh=gl.createShader(type);gl.shaderSource(sh,'#version 300 es\n'+src);gl.compileShader(sh);gl.attachShader(program,sh);
     if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));
    }
    gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);const k=gl.getUniformLocation(program,'k');
    if(small){gl.enable(gl.SCISSOR_TEST);gl.scissor((w>>1)-32,(h>>1)-32,64,64);}
    window.n=0;
    const draw=()=>{gl.uniform1f(k,(++window.n%251)/251);gl.drawArrays(gl.TRIANGLES,0,3);requestAnimationFrame(draw)};draw();
    return {name:dbg?gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL):null,flags:gl.getContextAttributes(),w:gl.drawingBufferWidth,h:gl.drawingBufferHeight,samples:gl.getParameter(gl.SAMPLES)};
   },{...settings,small:mode==='triangle'});
   for(const prop in control)assert.deepEqual(control[prop],settings[prop]);
  }
  const a=await digest(p);
  const stamps=[];
  cd.on('Tracing.dataCollected',({value})=>{for(const e of value)if(e.name==='Display::FrameDisplayed'&&e.ph==='I')stamps.push(e.ts)});
  await cd.send('Tracing.start',{categories:'viz,cc,benchmark,devtools.timeline,disabled-by-default-devtools.timeline.frame,graphics.pipeline',transferMode:'ReportEvents'});
  const state=await p.evaluate(async()=>{
   const read=()=>window.n||JSON.parse(document.querySelector('[data-testid=three-stage-container]').dataset.magneticRendered).t;
   const start=read(),t=performance.now();await new Promise(done=>setTimeout(done,6000));return [start,read(),performance.now()-t];
  });
  const stopped=new Promise((done,reject)=>{const timer=setTimeout(()=>reject(Error('trace timeout')),12000);cd.once('Tracing.tracingComplete',()=>{clearTimeout(timer);done()})});
  await cd.send('Tracing.end');await stopped;
  const b=await digest(p);assert.notEqual(a,b);assert.ok(state[1]>state[0]);assert.ok(stamps.length>10);
  stamps.sort((a,b)=>a-b);
  const gaps=stamps.slice(1).map((t,i)=>(t-stamps[i])/1000).sort((a,b)=>a-b);
  meta.trials.push({mode,state,before:a,after:b,n:stamps.length,hz:1e6*gaps.length/(stamps.at(-1)-stamps[0]),
    p50:gaps[Math.floor(gaps.length/2)],p95:gaps[Math.floor(gaps.length*.95)],max:gaps.at(-1)});
  await c.close();
 }
 assert.deepEqual(errors,[]);meta.settings=settings;
 console.log('PF_COST_FLOOR',JSON.stringify(meta));
 fs.writeFileSync('evidence/limited-workload.json',JSON.stringify(meta)+'\n');
}finally{await browser.close();server.close()}
