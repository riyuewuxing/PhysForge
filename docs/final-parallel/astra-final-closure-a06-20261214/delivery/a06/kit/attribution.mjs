// MIT. Attribution, never a gate result: all motion, pixels, resolution and inputs remain live.
// The second trace is labeled diagnostic and tests only compositor cost of CSS filters.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {launchBrowser,startDistServer} from '../../../../astra-final-closure-20261213/delivery/a04/qa/g29_browser.mjs';
const {server,origin}=await startDistServer(),browser=await launchBrowser();
const width=Number(process.env.PF_LANE),height=width===1280?720:1080;
const result={source:process.env.GITHUB_SHA,product:process.env.PF_UI_PRODUCT,width,device:browser.version(),traces:[],errors:[]};
try{
 for(const mode of ['mainProfile','filterCost','unchanged']){
  const c=await browser.newContext({viewport:{width,height},serviceWorkers:'block',deviceScaleFactor:1,locale:'zh-CN'});
  const p=await c.newPage(),cd=await c.newCDPSession(p);
  await c.route('**/*',r=>{const u=r.request().url();if(/^https?:/.test(u)&&new URL(u).origin!==origin){result.errors.push('rejected');return r.abort();}return r.continue()});
  p.on('pageerror',e=>result.errors.push(e.message));
  await p.addInitScript(()=>{
   const proto=WebGL2RenderingContext.prototype;
   window.k={calls:0,tri:0,glTime:0,upload:0,uniform:0,buffer:0,perShader:{}};
   let program=0,last;
   const d=new Map();
   for(const key of ['drawArrays','drawElements','bufferSubData','bufferData','useProgram','uniformMatrix4fv','uniform1f','uniform3f','bindVertexArray','clear']){
    const fn=proto[key];proto[key]=function(...a){
     if(key==='useProgram'){if(!d.has(a[0]))d.set(a[0],d.size+1);program=d.get(a[0]);}
     const k=window.k;
     if(key.startsWith('draw')){
      k.calls++;
      const n=a[0]===this.TRIANGLES?a[key==='drawElements'?1:2]/3:0;
      k.tri+=n;
      const q=k.perShader[program]??=[0,0];q[0]++;q[1]+=n;
     }
     if(key.startsWith('uniform'))k.uniform++;
     if(key.startsWith('buffer')){
      const buf=a[key==='bufferData'?1:2],size=a[4]??buf?.length??0;k.buffer++;
      k.upload+=size*(buf?.BYTES_PER_ELEMENT||1);
     }
     const t=performance.now();const q=Reflect.apply(fn,this,a);
     k.glTime+=performance.now()-t;return q;
    }
   }
  });
  await p.goto(origin+'/PhysForge/?model=em-3d-magnetic-fields&preset=finite-solenoid-3d',{waitUntil:'networkidle'});
  const gl=p.getByTestId('three-stage-container');
  await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=three-stage-container]')?.dataset.magneticRendered||'null')?.t===0);
  assert.equal(await p.evaluate(()=>[...document.scripts].map(s=>s.src).filter(Boolean).map(s=>new URL(s).pathname).find(s=>s.includes('/assets/index-'))),process.env.PF_SHELL_EXPECTED_ENTRY);
  const view=await gl.evaluate(el=>{
   const cv=el.querySelector('canvas'),g=cv.getContext('webgl2');
   const effects=[...document.querySelectorAll('*')].filter(o=>o.getClientRects().length&&getComputedStyle(o).backdropFilter!=='none').map(o=>[o.dataset.testid||o.tagName,o.getBoundingClientRect().width,o.getBoundingClientRect().height,getComputedStyle(o).backdropFilter]);
   return {w:cv.width,h:cv.height,dpr:devicePixelRatio,msaa:g.getParameter(g.SAMPLES),fields:el.dataset.fieldLineCount,turns:el.dataset.conductorCount,effects}
  });
  assert.equal(view.msaa,4);assert.equal(+view.fields,33);assert.equal(+view.turns,10);
  if(mode==='filterCost')await p.addStyleTag({content:'*{backdrop-filter:none!important}'}); // Negative control ONLY
  const go=p.getByTestId('btn-play-pause');
  await cd.send('Performance.enable');
  if(mode==='mainProfile'){await cd.send('Profiler.enable');await cd.send('Profiler.start')}
  const metrics=async()=>Object.fromEntries((await cd.send("Performance.getMetrics")).metrics.map(x=>[x.name,x.value]));
  const a=await metrics();await go.click();
  const rows=await gl.evaluate(el=>new Promise(ok=>{
   const start=performance.now(),out=[];
   let last=null;
   const snap=()=>{
    const d=el.dataset,h=JSON.parse(d.magneticRendered),v=JSON.parse(d.e10ParticleProjection);
    const k=window.k;
    const now=performance.now(),s=[now-start,h.t,v.visible?'center':'tail',d.e10Raster,h.trailCount,k.calls,k.tri,k.glTime,k.upload,k.uniform,k.buffer,structuredClone(k.perShader),+d.e10RenderArea,+d.e10MaskArea];
    if(last&&h.t>last[1]&&s[5]>last[5]){
     const m=Object.entries(s[11]).map(([name,[n,count]])=>[name,n-(last[11][name]?.[0]||0),count-(last[11][name]?.[1]||0)]).filter(r=>r[1]);
     out.push([s[2]+'-'+s[3],s[0]-last[0],s[1],s[4],...s.slice(5,11).map((v,i)=>v-last[i+5]),m,s[12],s[13]]);
    }
    last=s;if(now-start<11000)requestAnimationFrame(snap);else ok(out)
   };requestAnimationFrame(snap)
  }));
  const b=await metrics();await go.click();
  const delta=Object.fromEntries(['Timestamp','TaskDuration','ScriptDuration','LayoutDuration','RecalcStyleDuration','LayoutCount','RecalcStyleCount'].map(k=>[k,b[k]-a[k]]));
  const tr={mode,view,delta,rows,phases:{}};result.traces.push(tr);
  if(mode==='mainProfile'){
   const {profile}=await cd.send('Profiler.stop');
   tr.top=profile.nodes.sort((a,b)=>b.hitCount-a.hitCount).slice(0,26).map(n=>[n.callFrame.functionName,n.callFrame.url.split('/').pop(),n.callFrame.lineNumber,n.callFrame.columnNumber,n.hitCount]);
   console.log('PF_SCRIPT',JSON.stringify(tr.top));
  }
  for(const phase of [...new Set(rows.map(r=>r[0]))]){
   const q=rows.filter(r=>r[0]===phase);
   const avg=i=>q.reduce((n,r)=>n+r[i],0)/q.length;
   const programs={};
   for(const r of q)for(const [id,draws,tri]of r[10]){const c=programs[id]??=[0,0];c[0]+=draws;c[1]+=tri}
   tr.phases[phase]={n:q.length,ms:avg(1),calls:avg(4),tri:avg(5),apiMs:avg(6),bytes:avg(7),uniforms:avg(8),buffers:avg(9),glArea:avg(11),mask:avg(12),programs:Object.entries(programs).map(([k,v])=>[k,...v.map(n=>Math.round(n/q.length))])};
  }
  console.log('PF_TRACE',JSON.stringify({mode,view,delta,stats:tr.phases}));await c.close()
 }
 assert.deepEqual(result.errors,[]);
}finally{fs.writeFileSync('evidence/cost.json',JSON.stringify(result));await browser.close();server.close()}
