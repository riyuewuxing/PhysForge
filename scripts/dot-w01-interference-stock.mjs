import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const model='wave-vibration-coupling',targets=[
 ['interference-in-phase',3,/双波源同相/],
 ['interference-anti-phase-misconception',4,/反相波源中垂线/],
 ['interference-causal-two-arrivals',10,/两次抵达/],
];
const out='artifacts/v4-w01-interference-stock';fs.mkdirSync(out,{recursive:true});
const report={source:process.env.GITHUB_SHA,run:process.env.GITHUB_RUN_ID,phases:[],failure:[],priorReport:[47084489600,15707998390]};
const sum=b=>createHash('sha256').update(b).digest('hex'),file=n=>path.join(out,n),tid=(p,x)=>p.getByTestId(x);
const save=()=>fs.writeFileSync(file('report.json'),JSON.stringify(report,null,2)+'\n');
const ready=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const read=p=>p.evaluate(()=>window.__interferenceMeasure());
const original=async(p,n)=>({file:n,sha256:sum(await p.screenshot({path:file(n)}))});
function init(){
 const C=CanvasRenderingContext2D.prototype,prev=C.fillText,pText=new WeakMap();
 window.__interferenceMeasure=()=>{
  const q=x=>document.querySelector('[data-testid="'+x+'"]'),c=q('simulation-canvas');
  if(!c)return null;
  const box=r=>r&&r.width&&r.height?[r.left,r.top,r.right,r.bottom]:null;
  return {s:JSON.parse(c.dataset.waveRendered||'null'),ticks:box(c.getBoundingClientRect()),paint:pText.get(c)??[],
   dom:Number(q('wave-readouts')?.dataset.sampleTime??NaN),plot:Number(q('uplot-container')?.dataset.lastSampleT??NaN),
   boxes:Object.fromEntries(['fullscreen-title','fullscreen-formula','fullscreen-controls','story-hud','right-control-panel','floating-scope-dock']
    .map(x=>[x,box(q(x)?.getBoundingClientRect())]))};
 };
 C.fillText=function(t,x,y,...more){
  if(this.canvas.dataset.testid==='simulation-canvas'){
   const str=String(t),c=this.canvas;
   if(str.startsWith('双波源瞬时位移场'))pText.set(c,[]);
   if(/^(双波源瞬时位移场|实线：加强|屏幕热色|r₂−r₁|P · y|S[12]$)/.test(str)){
    const b=c.getBoundingClientRect(),m=this.getTransform(),px=b.width/c.width,py=b.height/c.height,ix=b.left+(m.a*x+m.c*y+m.e)*px,iy=b.top+(m.b*x+m.d*y+m.f)*py;
    const a=this.measureText(str),f=Number(this.font.match(/([\d.]+)px/)?.[1])*Math.abs(m.d)*py;
    pText.get(c)?.push({str,font:f,ink:[ix-a.actualBoundingBoxLeft*Math.abs(m.a)*px,iy-a.actualBoundingBoxAscent*Math.abs(m.d)*py,ix+a.actualBoundingBoxRight*Math.abs(m.a)*px,iy+a.actualBoundingBoxDescent*Math.abs(m.d)*py]});
   }
  }
  return prev.call(this,t,x,y,...more);
 };
}
function check(s){
 assert.ok(s?.mode==='interference');
 const c=s.wavelength*s.frequency,w=2*Math.PI*s.frequency,k=2*Math.PI/s.wavelength;
 const rs=[s.probeX+s.sourceSeparation/2,s.probeX-s.sourceSeparation/2].map(x=>Math.hypot(x,s.receiverY));
 if(s.causalFront&&rs.some(r=>Math.abs(r-c*s.t)<1e-8))return;
 const phase=rs.map((r,i)=>w*s.t-k*r+i*s.phaseDiffDeg*Math.PI/180).filter((_,i)=>!s.causalFront||rs[i]<=c*s.t);
 assert.equal(s.activeCount,phase.length);
 assert.ok(Math.abs(s.signedPathDifference-(rs[1]-rs[0]))<1e-7);
 assert.ok(Math.abs(s.probeY-phase.reduce((a,v)=>a+s.amplitude*Math.sin(v),0))<1e-7);
}
const intersect=(a,b)=>b?Math.max(0,Math.min(a[2],b[2])-Math.max(a[0],b[0]))*Math.max(0,Math.min(a[3],b[3])-Math.max(a[1],b[1])):0;
const ink=x=>x.paint.map(t=>({...t,chrome:Object.fromEntries(Object.entries(x.boxes).map(([k,b])=>[k,intersect(t.ink,b)]))}));
const settleState=(p,phase,t)=>p.waitForFunction(({phase,t})=>{const s=window.__interferenceMeasure()?.s;return s?.mode==='interference'&&s.phaseDiffDeg===phase&&s.t>=t},{phase,t});
const pick=async(p,id)=>{const select=tid(p,'preset-select');await select.waitFor();await select.selectOption(id);await ready(p);};
let browser,server;
try{
 const h=await startDistServer();server=h.server;browser=await launchBrowser();
 for(const width of [3840]){
  const ctx=await browser.newContext({viewport:{width,height:width*9/16},locale:'zh-CN',serviceWorkers:'block',deviceScaleFactor:1});
  for(const [id,n,caption] of targets){
   const p=await ctx.newPage(),r={id,width,errors:[],outside:[]};report.phases.push(r);
   p.on('pageerror',e=>r.errors.push(String(e)));p.on('request',q=>{if(/^https?:/.test(q.url())&&!q.url().startsWith(h.origin+'/'))r.outside.push(q.url())});
   p.setDefaultTimeout(9000);await p.addInitScript(init);
   try{
    await p.goto(h.origin+'/PhysForge/?model='+model);await pick(p,id);
    r.ordinary=await read(p);check(r.ordinary.s);
    if(width===1024){
     r.ordinary.original=await original(p,width+'-'+id+'-workbench.png');r.ordinary.glyphs=ink(r.ordinary);
     const expand=tid(p,'btn-expand-oscilloscope');if(await expand.isVisible())await expand.click();
     const play=tid(p,'topbar-transport').getByTestId('btn-play-pause');await play.click();
     r.native=await p.evaluate(async causal=>{
      const a=[];let last=-1,start=performance.now();
      for(;;){const q=window.__interferenceMeasure();
       if(q?.s&&q.s.t>last){last=q.s.t;a.push({s:q.s,dom:q.dom,plot:q.plot});}
       if(last>=(causal?1.68:.82))return a;
       if(performance.now()-start>6500)throw Error('native live transport timed out');
       await new Promise(requestAnimationFrame);
      }
     },Boolean(r.ordinary.s.causalFront));
     await play.click();await ready(p);r.native.forEach(q=>check(q.s));
     r.activeCounts=[...new Set(r.native.map(q=>q.s.activeCount))];
     r.clock=r.native.filter(q=>q.s.t>0).map(q=>[q.s.t,q.dom,q.plot]);
     r.maxLag=Math.max(...r.clock.flatMap(t=>[Math.abs(t[0]-t[1]),Math.abs(t[0]-t[2])]));
     assert.ok(r.clock.length>=38&&r.maxLag<1e-9,'actual interference Canvas, DOM and chart clocks must coincide');
     assert.deepEqual(r.activeCounts,r.ordinary.s.causalFront?[0,1,2]:[2]);
    }
    await pick(p,id);
    const full=tid(p,'btn-fullscreen-speech');if(!await full.isVisible())await tid(p,'btn-tools-menu').click();
    await full.click();await tid(p,'btn-toggle-story').click();await tid(p,'story-hud').getByRole('button',{name:caption}).click();
    await ready(p);const x=await read(p);assert.equal(x.s.t,0);check(x.s);
    assert.equal((await tid(p,'story-progress').innerText()).trim(),n+'/13');
    r.story={...x,glyphs:ink(x),original:await original(p,width+'-'+id+'-story-initial.png')};
    const sp=tid(p,'fullscreen-controls').getByTestId('btn-play-pause');
    await sp.click();await settleState(p,x.s.phaseDiffDeg,x.s.causalFront?1.53:.33);await sp.click();await ready(p);
    const y=await read(p);check(y.s);r.storyHeld={...y,glyphs:ink(y),original:await original(p,width+'-'+id+'-story-held.png')};
    for(const item of [r.story,r.storyHeld]){
     assert.ok(item.glyphs.length>=6&&item.glyphs.every(x=>x.font>=20),'actual UHD theory and field labels at least 20 CSS px');
     assert.ok(item.glyphs.every(q=>Object.values(q.chrome).every(i=>i<.01)),'actual interference labels must clear title, formula and controls');
    }
    assert.deepEqual(r.errors,[]);assert.deepEqual(r.outside,[]);
   } catch(e){r.error=String(e.stack||e);report.failure.push({id,width,error:r.error});r.failureImage=await original(p,width+'-'+id+'-failure.png').catch(()=>null);}
   finally{await p.close();save();}
  }
  await ctx.close();
 }
}finally{save();await browser?.close();if(server)await new Promise(y=>server.close(y));if(report.failure.length)process.exitCode=1;}
