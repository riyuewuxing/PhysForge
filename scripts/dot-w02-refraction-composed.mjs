import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {startDistServer,launchBrowser} from './visual-audit.mjs';
const out='artifacts/w02-refraction-composed',model='wave-2d-ripple-fdtd',preset='fdtd-refraction-snell';
const H=b=>createHash('sha256').update(b).digest('hex');
const r={source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),status:'PENDING',errors:[],http:[],pictures:[]};
fs.mkdirSync(out,{recursive:true});
let b,p,server;
const tid=(p,k)=>p.getByTestId(k);
const st=()=>p.evaluate(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.rippleRendered??'null'));
const ready=t=>p.waitForFunction(t=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.rippleRendered??'null')?.fieldTime>=t,t,{timeout:65000});
const deg=q=>180*q/Math.PI;
const shot=async(n,s)=>{const file=n+'.png',blob=await p.screenshot({path:path.join(out,file)});r.pictures.push({file,sha:H(blob),fieldTime:s.fieldTime});};
const frames=[],hold=(k,n)=>Math.abs(k-n)<1e-8;
let context, video;
const flush=()=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
try{
 const s=await startDistServer();server=s.server;b=await launchBrowser();
 context=await b.newContext({viewport:{width:1280,height:720},locale:'zh-CN',deviceScaleFactor:1,serviceWorkers:'block'});
 p=await context.newPage();video=p.video();p.setDefaultTimeout(12500);
 p.on('pageerror',e=>r.errors.push(e.message));p.on('request',u=>{if(/^https?:/.test(u.url())&&!u.url().startsWith(s.origin+'/'))r.http.push(u.url());});
 await p.goto(s.origin+'/PhysForge/?model='+model,{waitUntil:'domcontentloaded'});await tid(p,'preset-select').selectOption(preset);await ready(0);
 if(await tid(p,'btn-expand-oscilloscope').isVisible())await tid(p,'btn-expand-oscilloscope').click();
 const result=await p.evaluate(()=>{
   const c=document.querySelector('[data-testid=simulation-canvas]');
   const parsed=()=>JSON.parse(c.dataset.rippleRendered??'null');
   let last=-1;const rows=[];window.__refractionR2=rows;
   function frame(){
    const v=parsed();if(!v||v.fieldTime<=last){requestAnimationFrame(frame);return;}last=v.fieldTime;
    const dom=Number(document.querySelector('[data-testid=ripple-readouts]')?.dataset.sampleTime);
    const plot=Number(document.querySelector('[data-testid=uplot-container]')?.dataset.lastSampleT);
    if(v.fieldTime>=14.8)rows.push({wall:performance.now(),t:v.fieldTime,ot:v.outerTime,steps:v.stepsRun,n:v.screenAverageSamples,u:v.centerScreenDisplacement,u2:v.centerScreenIntensity??null,dom,plot});
    if(!window.__refractionStop)requestAnimationFrame(frame);
   }
   requestAnimationFrame(frame);
   return parsed();
 });
 assert.equal(result.mode,'refraction-prism');assert.equal(result.fieldTime,0);assert.equal(result.refractiveIndexN,1.75);
 assert.equal(result.screenAverageSamples,0);assert.equal(result.centerScreenIntensity,undefined);assert.equal(result.screenIntensity.length,150);
 const top=tid(p,'topbar-transport'),play=top.getByTestId('btn-play-pause');
 await top.getByLabel('播放倍速',{exact:true}).selectOption('2');
 await play.click();
 for(const [t,n] of [[.65,'01-native-source-emergence'],[4.85,'02-native-oblique-interface'],[13.3,'03-native-near-receiver-before-average']]){
  await ready(t);const v=await st();assert.equal(v.screenAverageSamples,0);await shot(n,v);
 }
 await ready(17.05);await play.click();await flush();const late=await st();
 const seq=await p.evaluate(()=>{window.__refractionStop=true;return window.__refractionR2;});
 fs.writeFileSync(path.join(out,'actual-native-frame-sequence.json'),JSON.stringify(seq));
 r.late=late;assert.ok(late.screenAverageSamples>290&&late.centerScreenIntensity>0);
 const first=seq.find(f=>f.n>0);const avgStart=late.averageStartTime;const dt=late.solverDt;
 for(const q of seq){assert.ok(hold(q.t,q.steps*dt));assert.equal(q.n,Math.max(0,q.steps-Math.ceil(avgStart/dt)+1));}
 assert.ok(first&&first.t>=avgStart&&first.t-avgStart<.20);
 const maxGap=Math.max(...seq.slice(1).map((a,i)=>a.t-seq[i].t));
 assert.ok(seq.length>24&&maxGap<.25);
 const staticDom=await tid(p,'ripple-readouts').getAttribute('data-sample-time');
 const staticPlot=await tid(p,'uplot-container').getAttribute('data-last-sample-t');
 const txt=await tid(p,'ripple-centerScreenIntensity').innerText();
 r.clocks={frames:seq.length,maxGap,avgStart,first,hold:{canvas:late.outerTime,dom:staticDom,plot:staticPlot},displayedMean:txt,liveLag:{dom:Math.max(...seq.map(a=>Math.abs(a.ot-a.dom))),plot:Math.max(...seq.map(a=>Math.abs(a.ot-a.plot)))}};
 assert.ok(r.clocks.liveLag.dom<1e-8&&r.clocks.liveLag.plot<1e-8,'all actual UI publishes same frame');
 assert.ok(hold(late.outerTime,+staticDom)&&hold(late.outerTime,+staticPlot));
 assert.ok(Math.abs(parseFloat(txt)-late.centerScreenIntensity)<.000006);
 await shot('04-native-actual-mean-after-start',late);
 await p.waitForTimeout(250);assert.deepEqual(await st(),late);

 const panel=tid(p,'right-control-panel'),layer=panel.locator('details').filter({hasText:'右侧接收屏强度'});
 if(!await layer.evaluate(x=>x.open))await layer.locator('summary').click();
 await p.mouse.move(3,3);await flush();
 const bytes=()=>tid(p,'simulation-canvas').evaluate(c=>c.toDataURL());
 const signature=()=>p.evaluate(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]').dataset.rippleRendered));
 const oldCanvas=await bytes();r.layers=[];
 for(const [name,label] of [['field','2D 波面振幅伪彩场 u(x,y)'],['mean','右侧接收屏强度 ⟨u²(y)⟩ 曲线']]){
   const cb=layer.getByRole('checkbox',{name:label,exact:true});assert.ok(await cb.isChecked());await cb.uncheck();await p.mouse.move(3,3);await flush();
   const off=await bytes();assert.notEqual(off,oldCanvas);assert.deepEqual(await signature(),late);
   await shot('08-actual-'+name+'-off',late);
   await cb.check();await p.mouse.move(3,3);await flush();assert.equal(await bytes(),oldCanvas);assert.deepEqual(await signature(),late);r.layers.push({name,restored:true});
 }
 await tid(p,'btn-fullscreen-speech').click();await tid(p,'fullscreen-controls').waitFor();
 await tid(p,'btn-toggle-story').click();const hud=tid(p,'story-hud');await hud.getByRole('button',{name:/第 4 镜/}).click();await flush();
 const own=await st();assert.equal(own.mode,'refraction-prism');assert.equal(own.fieldTime,0);
 const card=tid(p,'fullscreen-formula');r.storyMath=await card.locator('annotation').allTextContents();assert.ok(r.storyMath.some(x=>x.includes('ideal')));
 await shot('09-actual-current-story',own);
 await tid(p,'btn-exit-fullscreen-speech').click();await tid(p,'topbar').waitFor();await flush();
 const index=tid(p,'param-slider-refractiveIndexN');await index.scrollIntoViewIfNeeded();assert.equal(Number(await index.inputValue()),1.75);await index.press('ArrowRight');await flush();
 const edited=await st();assert.ok(edited.refractiveIndexN>1.75);assert.equal(edited.fieldTime,0);assert.equal(edited.screenAverageSamples,0);
 await tid(p,'preset-select').selectOption(preset);await flush();assert.deepEqual(await st(),result);
 r.parameter={before:1.75,actual:edited.refractiveIndexN,exactStockRestored:true};
 assert.deepEqual(r.errors,[]);assert.deepEqual(r.http,[]);r.status='ACTUAL_REFRACTION_LIVE_CLOCK_ALIGNMENT_NOT_STRICT';
}catch(e){r.fail=String(e.stack??e);r.status='HOLD';process.exitCode=1;}
finally{
 await context?.close();
 if(video)try{await video.saveAs(path.join(out,'native-1280x720-real-play-through.webm'));}catch(e){r.videoError=String(e);}
 if(context)fs.rmSync(path.join(out,'video-temp'),{recursive:true,force:true});
 await b?.close();if(server)await new Promise(x=>server.close(x));fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(r,null,2)+'\n');
}
