import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {startDistServer,launchBrowser,selectPreset} from './visual-audit.mjs';

// Supplemental classroom playback evidence, not a replacement for the
// existing full physics/interaction matrices. Raw native JPEG bytes and
// actual frame timestamps are retained; WebM is a derived VFR encoding.
const models={
 m08:{model:'mech-spring-separation',dataset:'springRendered',presets:{
  'horizontal-natural-length-sep':{t:1.6,release:true,sepS:0,sepT:Math.PI/(2*Math.sqrt(10))},
  'incline-spring-sep':{terminal:true,release:true,sepS:0},
  'external-pull-early-sep':{t:1.6,release:true,sepS:-.2,sepT:Math.acos(3/7)/Math.sqrt(10)},
  'spring-recontact':{terminal:true,release:true,sepS:0,sepT:.7375949353217733,hitT:1.6103797957876382},
  'spring-zero-tangent':{t:2.05,release:false},
  'spring-initial-release':{t:1.25,release:true,sepS:-.4,sepT:0}
 }},
};
const [key,id]=process.argv.slice(2),config=models[key],spec=config?.presets[id];
assert.ok(spec,'unknown native motion model/preset');
const out=path.resolve('artifacts/chat-m08-native',key,id),raw=path.join(out,'raw');
fs.mkdirSync(raw,{recursive:true});
const hash=b=>createHash('sha256').update(b).digest('hex');
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const dist='apps/web/dist',build=JSON.parse(fs.readFileSync(dist+'/t02-build-provenance.json','utf8'));
assert.equal(build.source,source);
assert.equal(String(build.run),String(process.env.GITHUB_RUN_ID));
const changed=execFileSync('git',['diff','--name-only',build.source,source],{encoding:'utf8'}).trim().split('\n').filter(Boolean);
assert.deepEqual(changed,[],'runtime source differs');
const walk=p=>fs.readdirSync(p,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
 const f=path.join(p,e.name);return e.isDirectory()?walk(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),hash(fs.readFileSync(f))]];
});
assert.equal(hash(JSON.stringify(walk(dist))),build.distSha256);
assert.equal(hash(fs.readFileSync(dist+'/index.html')),build.indexSha256);
const report={key,id,source,build,changed,spec,frames:[],samples:[],photos:{},errors:[],outside:[],status:'NOT_SIGNED'};
const {server,origin}=await startDistServer();let browser,context,session,stopStatic=false,staticTask;
const near=(a,b,tol,msg)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=tol,msg+' '+JSON.stringify({a,b,tol}));
try{
 browser=await launchBrowser();report.browser=browser.version();
 context=await browser.newContext({viewport:{width:1280,height:720},locale:'zh-CN',serviceWorkers:'block'});
 await context.addInitScript(()=>{
   const original=CanvasRenderingContext2D.prototype.fillText;
   CanvasRenderingContext2D.prototype.fillText=function(value,x,y,maxWidth){
     if(this.canvas.dataset.testid==='simulation-canvas'&&['m₁','m₂'].includes(String(value))){
       (window.pfBlockIdentity??={})[String(value)]={x,y,font:this.font,maxWidth:maxWidth??null};
     }
     return maxWidth===undefined?original.call(this,value,x,y):original.call(this,value,x,y,maxWidth);
   };
 });
 const page=await context.newPage();
 page.on('pageerror',e=>report.errors.push(e.message));
 page.on('request',req=>{if(/^https?:/.test(req.url())&&!req.url().startsWith(origin+'/'))report.outside.push(req.url());});
 const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
 const state=()=>page.evaluate(d=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset[d]||'null'),config.dataset);
 const photo=async name=>{report.photos[name]=hash(await page.screenshot({path:path.join(out,name)}))};
 await page.goto(origin+'/PhysForge/?model='+config.model);
 await page.waitForFunction(model=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===model,config.model);
 await page.getByTestId('preset-select').waitFor();await selectPreset(page,id,true);
 await page.waitForFunction(d=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset[d]||'null')?.t===0,config.dataset);
 assert.equal(await page.getByTestId('preset-select').inputValue(),id);
 await page.getByTestId('btn-fullscreen-speech').click();await settle();
 const play=page.getByTestId('fullscreen-controls').getByTestId('btn-play-pause');
 await play.waitFor();assert.equal((await state()).t,0);
 report.initial=await state();await photo('initial-fullscreen.png');
 session=await context.newCDPSession(page);
 const frames=[];let resolveFirst;const first=new Promise(r=>resolveFirst=r);
 let receiving=true;
 if(spec.static){
   // A genuinely stationary preset may produce no compositor updates.
   // Sample actual native screenshots on a measured wall-clock cadence;
   // never repeat fabricated frames to fill a quiet interval.
   report.captureMethod='CDP captureScreenshot (stationary hold), actual host receipt time';
   staticTask=(async()=>{
     while(!stopStatic){
       const e=await session.send('Page.captureScreenshot',{format:'jpeg',quality:90,fromSurface:true});
       frames.push({ts:Date.now()/1000,metadata:{kind:'host-receipt'},bytes:Buffer.from(e.data,'base64')});
       if(frames.length===1)resolveFirst();
       if(!stopStatic)await new Promise(r=>setTimeout(r,80));
     }
   })();
 }else{
   report.captureMethod='CDP screencast, native compositor timestamps';
   session.on('Page.screencastFrame',e=>{
     void session.send('Page.screencastFrameAck',{sessionId:e.sessionId}).catch(err=>{if(receiving)report.errors.push(String(err))});
     if(!receiving)return;
     const ts=e.metadata.timestamp;
     if(!Number.isFinite(ts)){report.errors.push('missing native timestamp');return;}
     if(frames.length&&ts<=frames.at(-1).ts)return;
     frames.push({ts,metadata:e.metadata,bytes:Buffer.from(e.data,'base64')});
     if(frames.length===1)resolveFirst();
   });
   await session.send('Page.startScreencast',{format:'jpeg',quality:90,maxWidth:1280,maxHeight:720,everyNthFrame:1});
 }
 let timer;try{await Promise.race([first,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('no first frame')),5000)})])}finally{clearTimeout(timer)}
 assert.equal((await state()).t,0,'playback started before capture');
 await page.evaluate(({dataset,model})=>{
   window.pfNativeSamples=[];window.pfNativeRouteErrors=[];
   const tick=()=>{
     const c=document.querySelector('[data-testid=simulation-canvas]'),s=JSON.parse(c?.dataset[dataset]||'null');
     const a=window.pfNativeSamples,m=document.querySelector('[data-testid=app-shell]')?.dataset.modelId;
     if(m!==model||!document.querySelector('[data-testid=fullscreen-controls]'))window.pfNativeRouteErrors.push({model:m,time:performance.now()});
     if(s&&(!a.length||a.at(-1).state.t!==s.t))a.push({state:s,epochMs:performance.timeOrigin+performance.now(),model:m});
     window.pfNativeRAF=requestAnimationFrame(tick);
   };tick();
 },{dataset:config.dataset,model:config.model});
 report.playRequestedEpochMs=Date.now();
 await play.click();
 await page.waitForFunction(({dataset,terminal,t})=>{
   const s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset[dataset]||'null');
   return s&&(terminal?s.terminal===1:s.t>=t);
 },{dataset:config.dataset,terminal:!!spec.terminal,t:spec.t??0},{timeout:30000});
 if(!spec.terminal)await play.click();
 await settle();
 report.final=await state();
 const captured=await page.evaluate(()=>{cancelAnimationFrame(window.pfNativeRAF);return {samples:window.pfNativeSamples,errors:window.pfNativeRouteErrors}});
 report.samples=captured.samples;assert.deepEqual(captured.errors,[]);
 await page.waitForTimeout(180);
 if(spec.static){stopStatic=true;await staticTask;}else{receiving=false;await session.send('Page.stopScreencast');}
 report.stopEpochMs=Date.now();await photo('final-fullscreen.png');
 if(key==='m08'){
   report.identityPaint=await page.evaluate(()=>({labels:window.pfBlockIdentity,viewport:JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.springViewport||'null')}));
   const {labels,viewport:v}=report.identityPaint;
   assert.ok(v&&labels?.['m₁']&&labels?.['m₂'],'missing actual identity paint');
   const ppm=.24*Math.min(v.width,v.height)*v.scale,theta=report.final.inclineDeg*Math.PI/180;
   for(const [id,pos] of [['m₁',report.final.s1],['m₂',report.final.s2+.34]]){
     const text=labels[id],cx=.45*v.width+v.offsetX+ppm*(pos*Math.cos(theta)-.12*Math.sin(theta)),cy=.5*v.height+v.offsetY-ppm*(pos*Math.sin(theta)+.12*Math.cos(theta));
     assert.ok(text.x>=0&&text.x<=v.width&&text.y>=0&&text.y<=v.height,'identity outside view');
     assert.equal(text.maxWidth,null,'identity text must not be squeezed');
     assert.ok(Number.parseFloat(text.font.match(/([\d.]+)px/)?.[1])>=13,'identity font smaller than classroom baseline');
     if(ppm*.24<17&&report.final.gap>2)assert.ok(Math.hypot(text.x-cx,text.y-cy)>20,'tiny body needs detached identity');
   }
 }
 assert.ok(frames.length>=8,'insufficient actual frames');
 assert.ok(report.samples.length>=12,'insufficient physics samples');
 assert.equal(report.samples[0].state.t,0);
 assert.ok(report.samples.every(x=>x.model===config.model));
 assert.ok(report.samples.every((x,i)=>i===0||x.state.t>report.samples[i-1].state.t),'nonmonotonic simulation time');
 if(spec.terminal)assert.equal(report.final.terminal,1);else assert.ok(report.final.t>=spec.t);
 if(key==='m06'){
   for(const {state:s} of report.samples){
     near(s.energy,report.initial.energy,Math.max(1e-8,Math.abs(report.initial.energy)*1e-6),'energy');
     if(s.derailed===1)near(s.normalForceN,0,1e-10,'detached reaction');
   }
   if(spec.release)assert.equal(report.final.derailed,1);
   else assert.ok(report.samples.every(x=>x.state.derailed===0));
   if(spec.side)assert.ok(Math.min(...report.samples.map(x=>x.state.speed))<.2,'missing zero-speed neighborhood');
 }
 if(key==='m08'){
   const samples=report.samples.map(x=>x.state),final=report.final;
   for(const s of samples){
     near(s.energyResidual,0,1e-7,'mechanical energy minus external work');
     assert.ok(s.gap>=-1e-9&&s.normalForceN>=-1e-10,'unilateral contact');
     if(s.separated===1)near(s.normalForceN,0,1e-10,'free phase contact force');
     else{near(s.gap,0,1e-9,'coupled gap');near(s.v2,s.v1,1e-9,'coupled speed');}
   }
   if(spec.release){
     assert.equal(final.separated,1);
     near(final.separationS,spec.sepS,1e-9,'release location');
     if(spec.sepT!==undefined)near(final.separationTime,spec.sepT,1e-9,'analytic release time');
     if(final.separationTime>0){
       const before=samples.findLast(s=>s.separated===0),after=samples.find(s=>s.separated===1);
       assert.ok(before&&after&&before.t<final.separationTime&&after.t>=final.separationTime,'actual event bracket');
       report.releaseBracket={before,after};
     }else assert.equal(report.initial.separated,1);
   }else{
     assert.ok(samples.every(s=>s.separated===0),'zero-force turning point must not release');
     assert.ok(Math.min(...samples.map(s=>s.normalForceN))<.02,'missed zero-force neighborhood');
   }
   if(spec.terminal){
     near(final.gap,0,1e-8,'first closing contact');assert.ok(final.relativeVelocity<0,'must approach at recontact');
     if(spec.hitT!==undefined)near(final.t,spec.hitT,1e-9,'analytic collision time');
     await page.waitForTimeout(150);assert.deepEqual(await state(),final,'terminal state drifted');
   }
 }
 if(key==='m07'&&spec.static){
   for(const {state:s} of report.samples){near(s.xA,report.initial.xA,1e-9,'static cone x');near(s.yA,report.initial.yA,1e-9,'static cone y');near(s.kineticEnergy,0,1e-9,'static cone KE');}
 }
 const t0=frames[0].ts,tn=frames.at(-1).ts;
 assert.ok(t0*1000<=report.playRequestedEpochMs+100,'first capture must precede playback');
 assert.ok(tn*1000>=report.samples.at(-1).epochMs-250,'capture misses last motion state');
 const list=[];let maxGap=0;
 for(const [i,f] of frames.entries()){
   const name=String(i).padStart(5,'0')+'.jpg';
   fs.writeFileSync(path.join(raw,name),f.bytes);
   const duration=i+1<frames.length?frames[i+1].ts-f.ts:.18;
   if(i+1<frames.length)maxGap=Math.max(maxGap,duration);
   report.frames.push({file:'raw/'+name,timestamp:f.ts,relativeSeconds:f.ts-t0,sha256:hash(f.bytes),metadata:f.metadata});
   list.push("file 'raw/"+name+"'","duration "+duration.toFixed(6));
 }
 list.push("file 'raw/"+String(frames.length-1).padStart(5,'0')+".jpg'");
 fs.writeFileSync(path.join(out,'frames.ffconcat'),'ffconcat version 1.0\n'+list.join('\n')+'\n');
 report.native={count:frames.length,spanSeconds:tn-t0,maxGapSeconds:maxGap,firstTs:t0,lastTs:tn};
 assert.ok(maxGap<.5,'native capture gap >500ms');
 const output=path.join(out,'playback.webm');
 execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','concat','-safe','0','-i',path.join(out,'frames.ffconcat'),'-fps_mode','vfr','-c:v','libvpx-vp9','-pix_fmt','yuv420p','-crf','28','-b:v','0',output],{timeout:60000});
 const probe=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-show_format','-of','json',output],{encoding:'utf8',timeout:10000}));
 const vs=probe.streams.find(s=>s.codec_type==='video');assert.equal(vs.width,1280);assert.equal(vs.height,720);
 const duration=Number(probe.format.duration);near(duration,tn-t0+.18,.15,'encoded duration vs measured timestamps');
 report.video={file:'playback.webm',kind:'derived from retained actual timestamped JPEG frames',sha256:hash(fs.readFileSync(output)),duration};
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.outside,[]);
 report.status='VERIFIED_NATIVE_PLAYBACK_CAPTURE_NOT_STRICT';
}finally{
 stopStatic=true;await staticTask?.catch(()=>{});fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
 await session?.detach().catch(()=>{});await context?.close();await browser?.close();await new Promise(r=>server.close(r));
}
