import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const out='artifacts/v4-w02-neighbor-true-file-final',model='wave-2d-ripple-fdtd';
const cases=[
 {id:'fdtd-obstacle-shadow-bend',m:'obstacle-diffraction',key:'slitWidthCells',arrow:'ArrowRight',from:5,to:6,f:1.0,late:10.06,caption:'障碍物总宽 a=0.55 m · λ=0.60 m'},
 {id:'fdtd-double-slit-fast',m:'double-slit',key:'waveSpeed',arrow:'ArrowLeft',from:2,to:1.9,f:2.0,late:5.26,caption:'S1 +0.75 m · S2 −0.75 m · d=1.50 m'}
];let host,browser;
const sha=b=>createHash('sha256').update(b).digest('hex'),r={source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),cases:{},errors:[]};
fs.mkdirSync(out,{recursive:true});
const test=(p,id)=>p.getByTestId(id), settle=p=>p.evaluate(async()=>{await document.fonts.ready;for(let i=0;i<3;i++)await new Promise(requestAnimationFrame);});
const stock=(p,c,key)=>p.waitForFunction(({key,c})=>{const s=JSON.parse(document.querySelector('[data-testid="'+key+'"]')?.dataset.rippleRendered??'null');
 return s?.mode===c.m&&s.geometryValid===1&&s[c.key]===c.from;},{key,c});
const field=(p,key,t)=>p.waitForFunction(({key,t})=>JSON.parse(document.querySelector('[data-testid="'+key+'"]')?.dataset.rippleRendered??'null')?.fieldTime>=t,{key,t},{timeout:26000});
const data=(p,key)=>test(p,key).evaluate(x=>JSON.parse(x.dataset.rippleRendered));
async function shot(p,dir,name){const b=await p.screenshot({path:path.join(dir,name+'.png')});return {name,sha256:sha(b)};}
function altered(c,b){assert.equal(b[c.key],c.to);assert.equal(b.fieldTime,0);assert.equal(b.screenAverageSamples,0);
 if(c.key==='slitWidthCells')assert.equal(b.geometry.widthCells,13);
 else assert.ok(Math.abs(b.frequency-3.8)<1e-10);
}
async function web(c,x,dir){
 const ctx=await browser.newContext({viewport:{width:1280,height:720},locale:'zh-CN',serviceWorkers:'block',acceptDownloads:true});let p;
 try{
 p=await ctx.newPage();p.on('pageerror',e=>r.errors.push(e.message));const id=k=>test(p,k), key='simulation-canvas';
 await p.goto(host.origin+'/PhysForge/?model='+model);await id('preset-select').selectOption(c.id);await stock(p,c,key);await settle(p);
 const input=id('param-slider-'+c.key);
 if(!await input.isVisible())await input.locator('xpath=ancestor::details[not(@open)][1]').locator('summary').click();
 await input.scrollIntoViewIfNeeded();await input.press(c.arrow);await settle(p);x.changed=await data(p,key);altered(c,x.changed);
 await id('preset-select').selectOption(c.id);await stock(p,c,key);await settle(p);
 const top=id('topbar-transport'),play=top.getByTestId('btn-play-pause'),speed=top.getByLabel('播放倍速',{exact:true});
 const ex=id('btn-expand-oscilloscope');if(await ex.isVisible())await ex.click();
 const f=id('btn-toggle-formula-values');if(await f.getAttribute('aria-pressed')!=='true')await f.click();
 await speed.selectOption('2');await play.click();await field(p,key,c.late);await play.click();await settle(p);await speed.selectOption('1');await settle(p);
 const start=await data(p,key);assert.ok(start.screenAverageSamples>110);
 const session=await ctx.newCDPSession(p),acks=[];x.captures=[];
 session.on('Page.screencastFrame',f=>{
  acks.push(session.send('Page.screencastFrameAck',{sessionId:f.sessionId}).catch(()=>{}));
  const b=Buffer.from(f.data,'base64'),name=String(x.captures.length).padStart(3,'0')+'.png';
  fs.writeFileSync(path.join(dir,'raw-cdp',name),b);x.captures.push({name,t:f.metadata.timestamp,sha256:sha(b),w:b.readUInt32BE(16),h:b.readUInt32BE(20)});
 });
 await session.send('Page.startScreencast',{format:'png',maxWidth:1280,maxHeight:720,everyNthFrame:1});
 await play.click();
 x.samples=await p.evaluate(({key,end})=>new Promise((yes,no)=>{
  const q=i=>document.querySelector('[data-testid="'+i+'"]'),rows=[];let last=-1,ttl=performance.now()+6300;
  function raf(ms){
   const s=JSON.parse(q(key)?.dataset.rippleRendered??'null');
   if(s&&s.outerTime>last){last=s.outerTime;rows.push({t:last,field:s.fieldTime,N:s.screenAverageSamples,u:s.centerScreenDisplacement,dom:Number(q('ripple-readouts')?.dataset.sampleTime),plot:Number(q('uplot-container')?.dataset.lastSampleT)});}
   if(rows.at(-1)?.field>=end)yes(rows);else if(ms>ttl)no(Error('real bounded source motion did not complete'));else requestAnimationFrame(raf);
  }requestAnimationFrame(raf);
 }),{key,end:start.fieldTime+1.31});
 await play.click();await session.send('Page.stopScreencast');await Promise.all(acks);await settle(p);
 x.clockMax=Math.max(...x.samples.flatMap(q=>[Math.abs(q.dom-q.t),Math.abs(q.plot-q.t)]));
 assert.ok(x.samples.length>=50&&new Set(x.captures.map(q=>q.sha256)).size>=37&&x.captures.every(q=>q.w===1280&&q.h===720)&&x.clockMax<1e-9);
 const held=await data(p,key);x.held={t:held.fieldTime,N:held.screenAverageSamples,center:held.centerScreenIntensity,max:held.peakScreenIntensity};assert.ok(x.held.center>0&&x.held.max>=x.held.center);
 x.web=await shot(p,dir,'real-window-plus-scope');
 const layer=p.getByLabel(/右侧接收屏强度/);if(!await layer.isVisible())await p.locator('[data-testid="right-control-panel"] summary').filter({hasText:'更多参数与图层'}).first().click();
 await layer.uncheck();await settle(p);assert.deepEqual(await data(p,key),held);x.layerOff=await shot(p,dir,'true-receiver-layer-off');
 await layer.check();await settle(p);assert.deepEqual(await data(p,key),held);
 await id('btn-export-studio').click();await id('tab-export-svg').click();await id('svg-preview-box').locator('svg').waitFor();
 const [dl]=await Promise.all([p.waitForEvent('download'),id('btn-download-svg').click()]);const svg=path.join(dir,'actual-current-wave.svg');await dl.saveAs(svg);
 const native=await ctx.newPage();await native.setViewportSize({width:1200,height:780});await native.goto(pathToFileURL(svg).href);await settle(native);
 x.svg={sha256:sha(fs.readFileSync(svg)),original:await shot(native,dir,'true-printed-finite-wave'),structure:await native.evaluate(()=>{
  const v=document.querySelector('svg');return {texts:[...v.querySelectorAll('text')].map(n=>n.textContent),counts:[...v.querySelectorAll('polyline')].map(n=>n.getAttribute('points').trim().split(/\s+/).length),valid:!v.querySelector('script,foreignObject,image')};
 })};await native.close();assert.ok(x.svg.structure.valid&&x.svg.structure.counts.includes(118)&&x.svg.structure.texts.includes(c.caption));
 }catch(e){if(p)try{x.failureImage=await shot(p,dir,'first-native-web-hold');}catch{}throw e;}
 finally{await ctx.close();}
}
async function file(c,x,dir){
 const html=path.join(dir,'stock-file.html');
 execFileSync('node',['apps/singlefile-exporter/export.mjs','--model',model,'--preset',c.id,'--out',html],{stdio:'inherit',timeout:120000});
 const ctx=await browser.newContext({viewport:{width:1280,height:800},offline:true,serviceWorkers:'block',locale:'zh-CN'});let p;
 try{
 p=await ctx.newPage();p.on('pageerror',e=>r.errors.push(e.message));x.offline={outside:[],htmlSha256:sha(fs.readFileSync(html))};
 await p.route(/^https?:/,q=>{x.offline.outside.push(q.request().url());return q.abort();});
 await p.goto(pathToFileURL(html).href);assert.equal(new URL(p.url()).protocol,'file:');
 const key='sf-canvas';await stock(p,c,key);await settle(p);const initial=await data(p,key);assert.equal(initial.fieldTime,0);
 const t=test(p,'sf-toggle-parameters');if(await t.getAttribute('aria-expanded')!=='true')await t.click();
 await test(p,'sf-param-'+c.key).press(c.arrow);await settle(p);x.offline.changed=await data(p,key);altered(c,x.offline.changed);
 await test(p,'sf-preset-list').locator('[data-preset-id="'+c.id+'"]').click();await stock(p,c,key);await settle(p);assert.deepEqual(await data(p,key),initial);
 await p.getByRole('button',{name:'单步',exact:true}).press('Enter');await field(p,key,.015);await settle(p);
 x.offline.step=await data(p,key);assert.equal(x.offline.step.stepsRun,4);
 await p.getByLabel('播放倍速').selectOption('2');
 const play=test(p,'sf-play-pause');await play.click();await field(p,key,c.late);await play.click();await settle(p);
 const proved=await data(p,key),dom=Number(await test(p,'sf-ripple-readouts').getAttribute('data-sample-time')),chart=Number(await test(p,'sf-uplot').getAttribute('data-last-sample-t'));
 assert.ok(proved.screenAverageSamples>110&&proved.centerScreenIntensity>0);
 assert.ok(Math.abs(dom-proved.outerTime)<1e-9&&Math.abs(chart-proved.outerTime)<1e-9);
 x.offline.realReceiver={t:proved.fieldTime,N:proved.screenAverageSamples,center:proved.centerScreenIntensity,peak:proved.peakScreenIntensity,clocks:[proved.outerTime,dom,chart],image:await shot(p,dir,'actual-offline-receiver-window')};
 await p.getByRole('button',{name:'复位',exact:true}).press('Enter');await settle(p);assert.deepEqual(await data(p,key),initial);
 assert.deepEqual(x.offline.outside,[]);x.offline.png=await shot(p,dir,'true-offline-stock-and-restored');
 }catch(e){if(p)try{x.offlineFailureImage=await shot(p,dir,'first-native-file-hold');}catch{}throw e;}
 finally{await ctx.close();}
}
try{
 host=await startDistServer();browser=await launchBrowser();
 for(const c of cases){
  const dir=path.resolve(out,c.id),x={};r.cases[c.id]=x;fs.mkdirSync(path.join(dir,'raw-cdp'),{recursive:true});
  for(const [key,fn] of [['file',file]])try{await fn(c,x,dir);x[key+'Status']='OBSERVED';}catch(e){x[key+'Status']='HOLD';x[key+'Error']=String(e.stack??e);process.exitCode=1;}
 }
 assert.deepEqual(r.errors,[]);
}catch(e){r.failure=String(e.stack||e);process.exitCode=1;}
finally{await browser?.close();if(host)await new Promise(q=>host.server.close(q));fs.writeFileSync(out+'/report.json',JSON.stringify(r,null,2));}
