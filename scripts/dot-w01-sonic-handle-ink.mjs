import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const out='artifacts/w01-sonic-handle-ink';fs.mkdirSync(out,{recursive:true});
const cases=[['supersonic-mach-cone',/超音速波源与马赫锥/],['doppler-sonic-boundary',/声速边界.*前方周期接收无定义/],['doppler-two-branches',/超声速.*双传播分支/],['doppler-moving-source',/运动波源多普勒效应/]];
let server,browser;const rows=[];
function paint(){
 const P=CanvasRenderingContext2D.prototype,B=P.beginPath,A=P.arc,F=P.fill,X=P.fillText,S=P.clearRect,R=P.fillRect;
 const map=new WeakMap(),last=new WeakMap();window.nativeProbeInk=()=>{const c=document.querySelector('[data-testid="simulation-canvas"]');return {...map.get(c),state:JSON.parse(c?.dataset.waveRendered??'null')};};
 const match=c=>c.canvas.dataset.testid==='simulation-canvas';
 const get=c=>{let d=map.get(c.canvas);if(!d){d={points:[],texts:[]};map.set(c.canvas,d);}return d;};
 const full=(c,x,y,w,h)=>{if(!match(c)||x!==0||y!==0)return false;const b=c.canvas.getBoundingClientRect();return w>=Math.min(c.canvas.width,b.width)-1&&h>=Math.min(c.canvas.height,b.height)-1;};
 const scr=(c,x,y)=>{const b=c.canvas.getBoundingClientRect(),m=c.getTransform();return [b.left+(x*m.a+y*m.c+m.e)*b.width/c.canvas.width,b.top+(x*m.b+y*m.d+m.f)*b.height/c.canvas.height];};
 P.clearRect=function(...r){if(full(this,...r))map.set(this.canvas,{points:[],texts:[]});return S.apply(this,r);};
 P.fillRect=function(...r){if(full(this,...r))map.set(this.canvas,{points:[],texts:[]});return R.apply(this,r);};
 P.beginPath=function(){if(match(this))last.delete(this.canvas);return B.call(this);};
 P.arc=function(x,y,r,...z){if(match(this))last.set(this.canvas,{xy:scr(this,x,y),r});return A.call(this,x,y,r,...z);};
 P.fill=function(...z){const a=last.get(this.canvas);if(match(this)&&a&&String(this.fillStyle).toLowerCase()==='#4ade80')get(this).points.push(a);return F.apply(this,z);};
 P.fillText=function(t,x,y,...z){if(match(this)&&/^(P ·|探针 Px=)/.test(t)){const a=this.measureText(t),[px,py]=scr(this,x,y),m=this.getTransform(),b=this.canvas.getBoundingClientRect(),sx=Math.abs(m.a)*b.width/this.canvas.width,sy=Math.abs(m.d)*b.height/this.canvas.height;
   get(this).texts.push({t,x:px,y:py,l:px-a.actualBoundingBoxLeft*sx,r:px+a.actualBoundingBoxRight*sx,top:py-a.actualBoundingBoxAscent*sy,b:py+a.actualBoundingBoxDescent*sy});}return X.call(this,t,x,y,...z);};
}
const tid=(p,id)=>p.getByTestId(id),read=p=>p.evaluate(()=>window.nativeProbeInk());
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
try{
 const h=await startDistServer();server=h.server;browser=await launchBrowser();
 for(const width of [1024,3840]){
  const c=await browser.newContext({viewport:{width,height:width*9/16},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
  await c.addInitScript(paint);
  for(const [id,caption] of cases){
   if(width!==1024&&id==='doppler-moving-source')continue;
   const p=await c.newPage(),e={id,width};rows.push(e);
   try{
    await p.goto(h.origin+'/PhysForge/?model=wave-vibration-coupling');await tid(p,'preset-select').selectOption(id);
    const full=tid(p,'btn-fullscreen-speech');if(!await full.isVisible())await tid(p,'btn-tools-menu').click();await full.click();
    await tid(p,'btn-toggle-story').click();await tid(p,'story-hud').getByRole('button',{name:caption}).click();
    await p.mouse.move(18,18);await settle(p);
    const bt=tid(p,'fullscreen-controls').getByTestId('btn-play-pause');await bt.click();
    await p.waitForFunction(()=>{const s=window.nativeProbeInk().state;return s?.t>=(s.probeX+2)/s.waveSpeed+.23;});await bt.click();await settle(p);
    e.idle=await read(p);await p.screenshot({path:path.join(out,width+'-'+id+'-idle.png')});
    const marker=e.idle.points?.at(-1),tag=e.idle.texts?.find(x=>x.t.startsWith('P ·'));
    assert.ok(marker&&tag,'preserve native receiver and physical status label');
    if(id==='doppler-moving-source'){assert.ok(e.idle.texts.some(x=>x.t.startsWith('探针 Px=')),'unmodified subsonic control');continue;}
    assert.ok(!e.idle.texts.some(x=>x.t.startsWith('探针 Px=')));
    await p.mouse.move(...marker.xy);
    await p.waitForFunction(()=>window.nativeProbeInk()?.texts?.some(x=>x.t.startsWith('探针 Px=')));await settle(p);
    e.hover=await read(p);const tip=e.hover.texts.find(x=>x.t.startsWith('探针 Px='));
    assert.ok(tip.top>tag.b+8&&tip.y>marker.xy[1]+12&&tip.x<marker.xy[0]);
    assert.deepEqual(e.hover.state,e.idle.state);await p.screenshot({path:path.join(out,width+'-'+id+'-hover.png')});
    if(width===1024&&id==='supersonic-mach-cone'){
      await p.mouse.move(marker.xy[0],marker.xy[1]);await p.mouse.down();await p.mouse.move(marker.xy[0]-19,marker.xy[1],{steps:5});await p.mouse.up();
      await p.waitForFunction(before=>window.nativeProbeInk().state?.probeX!==before,e.idle.state.probeX);
      e.realProbeDrag=await read(p);assert.ok(e.realProbeDrag.state.probeX<e.idle.state.probeX);
    }
   }catch(err){e.failure=String(err.stack||err);process.exitCode=1;await p.screenshot({path:path.join(out,width+'-'+id+'-red.png')}).catch(()=>null);}
   finally{await p.close();fs.writeFileSync(path.join(out,'report.json'),JSON.stringify({source:process.env.GITHUB_SHA,rows},null,2));}
  }await c.close();
 }
}finally{await browser?.close();if(server)await new Promise(r=>server.close(r));}
