import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const model='wave-vibration-coupling',targets=[
 ['supersonic-mach-cone',7,/超音速波源与马赫锥/],
 ['doppler-sonic-boundary',11,/声速边界.*前方周期接收无定义/],
 ['doppler-two-branches',13,/超声速.*双传播分支/],
];
const out='artifacts/v4-w01-sonic-compact';fs.mkdirSync(out,{recursive:true});
const report={source:process.env.GITHUB_SHA,run:process.env.GITHUB_RUN_ID,phases:[],failure:[],priorReport:[47084489600,15707998390]};
const sum=b=>createHash('sha256').update(b).digest('hex'),file=n=>path.join(out,n),tid=(p,x)=>p.getByTestId(x);
const save=()=>fs.writeFileSync(file('report.json'),JSON.stringify(report,null,2)+'\n');
const ready=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const read=p=>p.evaluate(()=>window.__sonicMeasure());
const original=async(p,n)=>({file:n,sha256:sum(await p.screenshot({path:file(n)}))});
function init(){
 const C=CanvasRenderingContext2D.prototype,prev=C.fillText,pText=new WeakMap();
 window.__sonicMeasure=()=>{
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
   if(str.startsWith('运动波源 · 因果波前'))pText.set(c,[]);
   if(/^(运动波源|β=|波前：|发射|固定接收|马赫|sin|α|S\b|P\b)/.test(str)){
    const b=c.getBoundingClientRect(),m=this.getTransform(),px=b.width/c.width,py=b.height/c.height,ix=b.left+(m.a*x+m.c*y+m.e)*px,iy=b.top+(m.b*x+m.d*y+m.f)*py;
    const a=this.measureText(str),f=Number(this.font.match(/([\d.]+)px/)?.[1])*Math.abs(m.d)*py;
    pText.get(c)?.push({str,font:f,ink:[ix-a.actualBoundingBoxLeft*Math.abs(m.a)*px,iy-a.actualBoundingBoxAscent*Math.abs(m.d)*py,ix+a.actualBoundingBoxRight*Math.abs(m.a)*px,iy+a.actualBoundingBoxDescent*Math.abs(m.d)*py]});
   }
  }
  return prev.call(this,t,x,y,...more);
 };
}
function check(s){
 assert.ok(s?.mode==='doppler'&&s.sourceSpeedRatio>=1&&s.receiverY===0);
 const close=(x,y,e=1e-7)=>assert.ok(Number.isFinite(x)&&Math.abs(x-y)<=e,x+' vs '+y);
 const {t,frequency,wavelength,sourceSpeedRatio:beta,amplitude}=s;
 const c=frequency*wavelength,u=beta*c,x=s.probeX+2,pass=x/u,first=x/c;
 close(s.sourceX,-2+u*t);
 // Solve the unsquared 1D retarded equation separately on either side of the receiver.
 if(Math.abs(t-pass)<1e-7){assert.equal(Boolean(s.probeSampleDefined),false);assert.equal(s.localFrequencyHz??null,null);return;}
 const known=[];
 if(beta>1){const front=(t-first)/(1-beta);if(front>=-1e-9&&front<pass-1e-9&&front<=t)known.push({tau:Math.max(front,0),frequency:frequency/(beta-1)});}
 const back=(t+first)/(1+beta);if(back>pass+1e-9&&back<=t+1e-9)known.push({tau:back,frequency:frequency/(1+beta)});
 known.sort((a,b)=>a.tau-b.tau);
 assert.equal(s.retardedTimes.length,known.length);
 for(let i=0;i<known.length;i++){
  close(s.retardedTimes[i],known[i].tau);
  close(c*(t-known[i].tau),Math.abs(x-u*known[i].tau));
 }
 close(s.probeY,known.reduce((v,q)=>v+amplitude*Math.sin(2*Math.PI*frequency*q.tau),0),1e-6);
 if(known.length===1)close(s.localFrequencyHz,known[0].frequency,1e-6);else assert.equal(s.localFrequencyHz??null,null);
}
const intersect=(a,b)=>b?Math.max(0,Math.min(a[2],b[2])-Math.max(a[0],b[0]))*Math.max(0,Math.min(a[3],b[3])-Math.max(a[1],b[1])):0;
const ink=x=>x.paint.map(t=>({...t,chrome:Object.fromEntries(Object.entries(x.boxes).map(([k,b])=>[k,intersect(t.ink,b)]))}));
const settleState=(p,t)=>p.waitForFunction(t=>{const s=window.__sonicMeasure()?.s;return s?.mode==='doppler'&&s.t>=t},t);
const pick=async(p,id)=>{const select=tid(p,'preset-select');await select.waitFor();await select.selectOption(id);await ready(p);};
let browser,server;
try{
 const h=await startDistServer();server=h.server;browser=await launchBrowser();
 for(const width of [1024]){
  const ctx=await browser.newContext({viewport:{width,height:width*9/16},locale:'zh-CN',serviceWorkers:'block',deviceScaleFactor:1});
  for(const [id,n,caption] of targets.filter(t=>t[0]==='doppler-sonic-boundary')){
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
     r.native=await p.evaluate(async end=>{
      const a=[];let last=-1,start=performance.now();
      for(;;){const q=window.__sonicMeasure();
       if(q?.s&&q.s.t>last){last=q.s.t;a.push({s:q.s,dom:q.dom,plot:q.plot});}
       if(last>=end)return a;
       if(performance.now()-start>6500)throw Error('native live transport timed out');
       await new Promise(requestAnimationFrame);
      }
     },(r.ordinary.s.probeX+2)/r.ordinary.s.waveSpeed+.58);
     await play.click();await ready(p);r.native.forEach(q=>check(q.s));
     r.actualArrivalCounts=[...new Set(r.native.map(x=>x.s.retardedTimes.length))];
     r.receivedFrequency=r.native.filter(x=>x.s.retardedTimes.length===1).map(x=>x.s.localFrequencyHz);
     r.clock=r.native.filter(q=>q.s.t>0).map(q=>[q.s.t,q.dom,q.plot]);
     r.maxLag=Math.max(...r.clock.flatMap(t=>[Math.abs(t[0]-t[1]),Math.abs(t[0]-t[2])]));
     assert.ok(r.clock.length>=45&&r.maxLag<1e-9,'real active doppler Canvas, meter, uPlot clocks align');assert.deepEqual(r.actualArrivalCounts,r.ordinary.s.sourceSpeedRatio===1?[0,1]:[0,2,1]);
    }
    await pick(p,id);
    const full=tid(p,'btn-fullscreen-speech');if(!await full.isVisible())await tid(p,'btn-tools-menu').click();
    await full.click();await tid(p,'btn-toggle-story').click();await tid(p,'story-hud').getByRole('button',{name:caption}).click();
    r.formula=(await tid(p,'fullscreen-formula').innerText());
    assert.ok((await tid(p,'fullscreen-formula').locator('.katex').count())>=2,'causal/angle equation and editable wave relation both render');
    await ready(p);const x=await read(p);assert.equal(x.s.t,0);check(x.s);
    assert.equal((await tid(p,'story-progress').innerText()).trim(),n+'/13');
    r.story={...x,glyphs:ink(x),original:await original(p,width+'-'+id+'-story-initial.png')};
    const sp=tid(p,'fullscreen-controls').getByTestId('btn-play-pause');
    await sp.click();await settleState(p,(x.s.probeX+2)/x.s.waveSpeed+.3);await sp.click();await ready(p);
    const y=await read(p);check(y.s);r.storyHeld={...y,glyphs:ink(y),original:await original(p,width+'-'+id+'-story-held.png')};
    for(const item of [r.story,r.storyHeld]){
     assert.ok(item.glyphs.length>=2,'actual native doppler title and regime labels painted');
     assert.ok(item.glyphs.every(a=>Object.values(a.chrome).every(k=>k<.01)),'actual doppler labels are clear of host title, formula and transport');
     if(width===3840)assert.ok(item.glyphs.every(a=>a.font>=20),'UHD real type is 20 CSS px or larger');
    }
    assert.deepEqual(r.errors,[]);assert.deepEqual(r.outside,[]);
   } catch(e){r.error=String(e.stack||e);report.failure.push({id,width,error:r.error});r.failureImage=await original(p,width+'-'+id+'-failure.png').catch(()=>null);}
   finally{await p.close();save();}
  }
  await ctx.close();
 }
}finally{save();await browser?.close();if(server)await new Promise(y=>server.close(y));if(report.failure.length)process.exitCode=1;}
