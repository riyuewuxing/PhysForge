import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const d='artifacts/v4-w02-double-slit-motion',mid='wave-2d-ripple-fdtd',stock='fdtd-double-slit-interference';
fs.mkdirSync(path.join(d,'raw-cdp'),{recursive:true});let b,h,p;
const sha=x=>createHash('sha256').update(x).digest('hex'),r={source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),errors:[],captures:[],photos:{}};
const paths=async(name)=>{const buf=await p.screenshot({path:path.join(d,name+'.png')});r.photos[name]=sha(buf);};
async function open(p){
 p.on('pageerror',e=>r.errors.push(e.message));await p.goto(h.origin+'/PhysForge/?model='+mid);await p.getByTestId('preset-select').selectOption(stock);
 await p.evaluate(()=>document.fonts.ready);
}
try{
 h=await startDistServer();b=await launchBrowser();
 const c=await b.newContext({viewport:{width:1280,height:720},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
 p=await c.newPage();await open(p);const id=k=>p.getByTestId(k),top=id('topbar-transport'),play=top.getByTestId('btn-play-pause'),speed=top.getByLabel('播放倍速',{exact:true});
 const real=()=>id('simulation-canvas').evaluate(x=>JSON.parse(x.dataset.rippleRendered));
 const settle=()=>p.evaluate(async()=>{await document.fonts.ready;for(let j=0;j<3;j++)await new Promise(requestAnimationFrame);});
 const wait=target=>p.waitForFunction(t=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.rippleRendered??'null')?.fieldTime>=t,target,{timeout:26000});
 const ex=id('btn-expand-oscilloscope');if(await ex.isVisible())await ex.click();
 const values=id('btn-toggle-formula-values');if(await values.getAttribute('aria-pressed')!=='true')await values.click();
 await speed.selectOption('2');await play.click();await wait(10.01);await play.click();await settle();
 await speed.selectOption('1');await settle();const start=await real();assert.ok(start.screenAverageSamples>100);
 const cdp=await c.newCDPSession(p),pending=[];
 cdp.on('Page.screencastFrame',f=>{
  pending.push(cdp.send('Page.screencastFrameAck',{sessionId:f.sessionId}).catch(()=>{}));
  const png=Buffer.from(f.data,'base64'),name=String(r.captures.length).padStart(3,'0')+'.png';
  fs.writeFileSync(path.join(d,'raw-cdp',name),png);r.captures.push({name,sha256:sha(png),t:f.metadata.timestamp,w:png.readUInt32BE(16),h:png.readUInt32BE(20)});
 });
 await cdp.send('Page.startScreencast',{format:'png',maxWidth:1280,maxHeight:720,everyNthFrame:1});await play.click();
 r.actual=await p.evaluate((start)=>new Promise((good,bad)=>{
  const q=k=>document.querySelector('[data-testid="'+k+'"]'),a=[];let last=-1,ttl=performance.now()+5000;
  function raf(ms){
   const s=JSON.parse(q('simulation-canvas')?.dataset.rippleRendered??'null');
   if(s&&s.outerTime>last){last=s.outerTime;a.push({t:last,field:s.fieldTime,N:s.screenAverageSamples,i:s.centerScreenIntensity,u:s.centerScreenDisplacement,dom:Number(q('ripple-readouts')?.dataset.sampleTime),plot:Number(q('uplot-container')?.dataset.lastSampleT)});}
   if(a.at(-1)?.field>=start+1.08)good(a);else if(ms>ttl)bad(Error('actual changing finite-receiver window did not complete'));else requestAnimationFrame(raf);
  }requestAnimationFrame(raf);
 }),start.fieldTime);
 await play.click();await cdp.send('Page.stopScreencast');await Promise.all(pending);await settle();
 const held=await real();r.held={field:held.fieldTime,N:held.screenAverageSamples,i:held.centerScreenIntensity};
 const motion=r.actual;r.maxLag=Math.max(...motion.flatMap(z=>[Math.abs(z.t-z.dom),Math.abs(z.t-z.plot)]));
 assert.ok(motion.length>=40&&new Set(r.captures.map(z=>z.sha256)).size>=35&&r.captures.every(q=>q.w===1280&&q.h===720));
 assert.ok(motion.some(x=>x.u>0)&&motion.some(x=>x.u<0)&&motion.at(-1).N>motion[0].N&&r.maxLag<1e-9);
 await paths('actual-workbench-held');
 const layer=p.getByLabel(/右侧接收屏强度/);
 if(!await layer.isVisible())await p.locator('[data-testid="right-control-panel"] summary').filter({hasText:'更多参数与图层'}).first().click();
 await layer.uncheck();await settle();assert.deepEqual(await real(),held);await paths('receiver-layer-off-physics-held');
 await layer.check();await settle();assert.deepEqual(await real(),held);await paths('receiver-layer-restored');
 await c.close();
 const c4=await b.newContext({viewport:{width:3840,height:2160},deviceScaleFactor:1,locale:'zh-CN'});p=await c4.newPage();
 await p.addInitScript(()=>{const t=CanvasRenderingContext2D.prototype,f=t.fillText;
 t.fillText=function(s,x,y){if(this.canvas.dataset.testid==='simulation-canvas'&&(/^[−+][0-9]+\.[0-9]+$/.test(s)||s.startsWith('200 × 150 网格'))){
  window.trueWideInk??={};window.trueWideInk[s.split(' · ')[0]]={text:s,font:this.font,x,y};}return f.apply(this,arguments);};});
 await open(p);
 await p.getByTestId('btn-fullscreen-speech').click();await p.getByTestId('btn-toggle-story').click();await p.getByTestId('story-hud').getByRole('button',{name:/第 1 镜/}).click();await settle();
 r.wide=await p.evaluate(()=>({v:JSON.parse(document.querySelector('[data-testid=simulation-canvas]').dataset.rippleView),ink:Object.values(window.trueWideInk??{})}));await paths('true-UHD-first-beat');
 assert.ok(r.wide.v.automatic&&r.wide.ink.filter(x=>x.text.startsWith('200 × 150 网格')).some(x=>Number.parseFloat(x.font)>=19)&&r.wide.ink.some(x=>x.text.startsWith('−'))&&r.wide.ink.some(x=>x.text.startsWith('+')));
 await c4.close();assert.deepEqual(r.errors,[]);r.status='ACTUAL_BOUNDED_DOUBLE_SLIT_MOTION_AND_LAYER_PASS';
}catch(e){r.status='HOLD';r.failure=String(e.stack||e);process.exitCode=1;try{await paths('first-native-unexpected');}catch{}}
finally{await b?.close();if(h)await new Promise(q=>h.server.close(q));fs.writeFileSync(path.join(d,'report.json'),JSON.stringify(r,null,2));}
