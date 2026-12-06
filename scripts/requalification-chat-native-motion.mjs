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
 m04:{model:'mech-projectile-coupling',dataset:'projectileRendered',presets:{
  'flat-throw-onto-37deg':{terminal:true,event:'incline'},'semicircle-trough-hit':{terminal:true,event:'trough'},
  'oblique-safety-envelope':{terminal:true,event:'floor',drag:true},'oblique-escape-rim':{terminal:true,event:'rim'}
 }},
 m03:{model:'mech-constrained-velocity',dataset:'constrainedRendered',presets:{
  'boat-dock-winch':{terminal:true},'ladder-sliding-wall':{terminal:true},
  'wedge-vertical-rod':{terminal:true},'dual-rope-asymmetric':{terminal:true}
 }},
 m06:{model:'mech-vertical-circular',dataset:'verticalRendered',presets:{
  'smooth-dome-derail':{t:2.8,release:true},'inner-loop-subcritical':{t:1.35,release:true},
  'light-rod-full-loop':{t:4.2},'inner-loop-critical':{t:4.2},
  'outer-launch-release':{t:6,release:true},'inner-loop-side-turn':{t:3.5,side:true}
 }},
 m07:{model:'mech-conical-turntable',dataset:'turntableRendered',presets:{
  'turntable-friction-flip':{t:1.1},'turntable-breakout':{terminal:true},
  'conical-pendulum-steady':{t:2*Math.PI/3.6+.04},'turntable-a-dominant':{t:1.1},
  'turntable-balanced':{t:1.1},'conical-pendulum-rest':{t:1.1,static:true}
 }}
};
const [key,id]=process.argv.slice(2),config=models[key],spec=config?.presets[id];
assert.ok(spec,'unknown native motion model/preset');
const out=path.resolve('artifacts/chat-native-motion',key,id),raw=path.join(out,'raw');
fs.mkdirSync(raw,{recursive:true});
const hash=b=>createHash('sha256').update(b).digest('hex');
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const dist='apps/web/dist',build=JSON.parse(fs.readFileSync(dist+'/t02-build-provenance.json','utf8'));
assert.equal(build.source,process.env.PHYSFORGE_MOTION_BASE);
const changed=execFileSync('git',['diff','--name-only',build.source,source],{encoding:'utf8'}).trim().split('\n').filter(Boolean);
assert.ok(changed.every(p=>p.startsWith('docs/')||['CHAT_SESSION_HANDOFF.md','scripts/requalification-chat-native-motion.mjs','.github/workflows/v4-chat-native-motion.yml','.github/workflows/v4-chat-m04-native.yml'].includes(p)),'runtime source differs: '+changed.join(', '));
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
 assert.ok(frames.length>=8,'insufficient actual frames');
 assert.ok(report.samples.length>=12,'insufficient physics samples');
 assert.equal(report.samples[0].state.t,0);
 assert.ok(report.samples.every(x=>x.model===config.model));
 assert.ok(report.samples.every((x,i)=>i===0||x.state.t>report.samples[i-1].state.t),'nonmonotonic simulation time');
 if(spec.terminal)assert.equal(report.final.terminal,1);else assert.ok(report.final.t>=spec.t);
 if(key==='m04'){
   const q=report.initial,e=report.final,g=9.8;
   const pre=report.samples.findLast(x=>!x.state.terminal&&x.state.t<e.t)?.state;
   assert.ok(pre&&e.t-pre.t<.15,'missing real event neighborhood');
   assert.ok(report.samples.at(-1).state.terminal===1,'last sampled render not terminal');
   assert.ok(report.samples.every(x=>x.state.t>=0&&Number.isFinite(x.state.x)&&Number.isFinite(x.state.y)));
   for(const [i,{state:x}] of report.samples.entries()){
     if(!spec.drag){
       near(x.x,q.vx*x.t,1e-7,'ballistic x');
       near(x.y,q.vy*x.t-g*x.t*x.t/2,1e-7,'ballistic y');
       near(x.vx,q.vx,1e-7,'ballistic vx');
       near(x.vy,q.vy-g*x.t,1e-7,'ballistic vy');
       near(x.totalMechanicalEnergy,q.totalMechanicalEnergy,1e-7,'vacuum energy');
     }else{
       assert.ok(x.y<=q.speed*q.speed/(2*g)-g*x.x*x.x/(2*q.speed*q.speed)+1e-6,'outside vacuum envelope');
       if(i)assert.ok(x.totalMechanicalEnergy<=report.samples[i-1].state.totalMechanicalEnergy+1e-7,'drag energy increase');
     }
   }
   if(spec.event==='incline'){
     const tan=Math.tan(37*Math.PI/180);
     assert.ok(pre.y+tan*pre.x>0);
     near(e.y+tan*e.x,0,1e-7,'incline contact');
     near(e.t,2*q.vx*tan/g,1e-7,'incline event time');
   }else if(spec.event==='trough'){
     const wall=s=>(s.x-2.5)**2+s.y*s.y-2.5**2;
     assert.ok(pre.y<0&&wall(pre)<0&&e.y<0);
     near(wall(e),0,1e-7,'true lower trough contact');
   }else if(spec.event==='floor'){
     assert.ok(pre.y>0);near(e.y,0,1e-7,'floor contact');
   }else{
     assert.ok(pre.x<2&&pre.y>0&&e.y>0);
     near(e.x,2,1e-7,'rim exit');near(e.t,2/q.vx,1e-7,'rim event time');
     assert.equal(e.landed,0);assert.ok(!('impactTime' in e));
   }
   if(spec.event!=='rim'){assert.equal(e.landed,1);near(e.impactTime,e.t,1e-7,'impact time');}
   report.physicalOracle={kind:spec.drag?'drag mechanical energy and envelope':'independent ballistic x,y,vx,vy,energy',event:spec.event,pre,terminal:e,actualStates:report.samples.length};
 }
 if(key==='m06'){
   for(const {state:s} of report.samples){
     near(s.energy,report.initial.energy,Math.max(1e-8,Math.abs(report.initial.energy)*1e-6),'energy');
     if(s.derailed===1)near(s.normalForceN,0,1e-10,'detached reaction');
   }
   if(spec.release)assert.equal(report.final.derailed,1);
   else assert.ok(report.samples.every(x=>x.state.derailed===0));
   if(spec.side)assert.ok(Math.min(...report.samples.map(x=>x.state.speed))<.2,'missing zero-speed neighborhood');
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
