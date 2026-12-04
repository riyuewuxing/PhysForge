import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {startDistServer,launchBrowser,selectPreset} from './visual-audit.mjs';

// Unlike the full Playwright navigation recording, this evidence starts at
// the real, settled fullscreen t=0 boundary. No CSS masking, synthetic
// animation, or trimming of the original recording. Keep each actual CDP
// frame and timestamp; the WebM is an explicitly derived VFR playback.
const cases={
 'conveyor-horizontal-startup':{event:4/2.45,v:4,m:2},
 'conveyor-inclined-downward-break':{event:4/(9.8*(Math.sin(37*Math.PI/180)+.25*Math.cos(37*Math.PI/180))),theta:37,v:-4,m:2},
 'conveyor-misconception-positive-friction':{event:5/2.94,v:5,m:1.5},
 'plank-smooth-ground-momentum':{event:6/2.94,v:2,m:2,plank:true}
};
const id=process.argv[2],spec=cases[id];assert.ok(spec,'unknown M05 preset');
const out=path.resolve('artifacts/chat-m05-motion',id),raw=path.join(out,'raw');
fs.mkdirSync(raw,{recursive:true});
const hash=b=>createHash('sha256').update(b).digest('hex');
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const dist='apps/web/dist',build=JSON.parse(fs.readFileSync(dist+'/t02-build-provenance.json','utf8'));
assert.equal(build.source,process.env.PHYSFORGE_M05_MOTION_BASE||source);
const changed=execFileSync('git',['diff','--name-only',build.source,source],{encoding:'utf8'}).trim().split('\n').filter(Boolean);
assert.ok(changed.every(p=>p.startsWith('docs/')||['CHAT_SESSION_HANDOFF.md','scripts/requalification-chat-m05-motion.mjs','.github/workflows/v4-chat-m05-motion.yml'].includes(p)),'runtime source differs: '+changed.join(', '));
const walk=p=>fs.readdirSync(p,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
 const f=path.join(p,e.name);return e.isDirectory()?walk(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),hash(fs.readFileSync(f))]];
});
assert.equal(hash(JSON.stringify(walk(dist))),build.distSha256);
assert.equal(hash(fs.readFileSync(dist+'/index.html')),build.indexSha256);
const report={id,source,build,changed,frames:[],samples:[],photos:{},errors:[],outside:[],status:'NOT_SIGNED'};
const {server,origin}=await startDistServer();let browser,context,session;
const near=(a,b,tol,msg)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=tol,msg+' '+JSON.stringify({a,b,tol}));
try{
 browser=await launchBrowser();report.browser=browser.version();
 context=await browser.newContext({viewport:{width:1280,height:720},locale:'zh-CN',serviceWorkers:'block'});
 const page=await context.newPage();
 page.on('pageerror',e=>report.errors.push(e.message));
 page.on('request',req=>{if(/^https?:/.test(req.url())&&!req.url().startsWith(origin+'/'))report.outside.push(req.url());});
 const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
 const state=()=>page.evaluate(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.contactRendered||'null'));
 const photo=async name=>{report.photos[name]=hash(await page.screenshot({path:path.join(out,name)}))};
 await page.goto(origin+'/PhysForge/?model=mech-block-conveyor');
 await page.waitForFunction(()=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId==='mech-block-conveyor');
 await page.getByTestId('preset-select').waitFor();await selectPreset(page,id,true);
 await page.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.contactRendered||'null')?.t===0);
 assert.equal(await page.getByTestId('preset-select').inputValue(),id);
 await page.getByTestId('btn-fullscreen-speech').click();await settle();
 const play=page.getByTestId('fullscreen-controls').getByTestId('btn-play-pause');
 await play.waitFor();assert.equal((await state()).t,0);
 report.initial=await state();await photo('initial-fullscreen.png');
 session=await context.newCDPSession(page);
 const frames=[];let resolveFirst;const first=new Promise(r=>resolveFirst=r);
 let receiving=true;
 session.on('Page.screencastFrame',e=>{
   void session.send('Page.screencastFrameAck',{sessionId:e.sessionId}).catch(err=>{if(receiving)report.errors.push(String(err))});
   if(!receiving)return;
   const ts=e.metadata.timestamp;
   if(!Number.isFinite(ts)){report.errors.push('screencast frame lacks native timestamp');return;}
   if(frames.length&&ts<=frames.at(-1).ts)return;
   frames.push({ts,metadata:e.metadata,bytes:Buffer.from(e.data,'base64')});
   if(frames.length===1)resolveFirst();
 });
 await session.send('Page.startScreencast',{format:'png',maxWidth:1280,maxHeight:720,everyNthFrame:1});
 let timer;try{await Promise.race([first,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('no initial screencast frame')),5000)})])}finally{clearTimeout(timer)}
 assert.equal((await state()).t,0,'motion started before capture');
 await page.evaluate(()=>{
   window.pfMotionSamples=[];
   const tick=()=>{const c=document.querySelector('[data-testid=simulation-canvas]'),s=JSON.parse(c?.dataset.contactRendered||'null');
   const a=window.pfMotionSamples;
   if(s&&(!a.length||a.at(-1).state.t!==s.t))a.push({state:s,epochMs:performance.timeOrigin+performance.now(),model:document.querySelector('[data-testid=app-shell]')?.dataset.modelId});
   window.pfMotionRAF=requestAnimationFrame(tick);};tick();
 });
 report.playRequestedEpochMs=Date.now();
 await play.click();
 await page.waitForFunction(t=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.contactRendered||'null')?.t>=t,spec.event+.65,{timeout:30000});
 await play.click();await settle();
 report.final=await state();
 report.samples=await page.evaluate(()=>{cancelAnimationFrame(window.pfMotionRAF);return window.pfMotionSamples});
 // Retain a short, actual paused tail before stopping capture, not a
 // fabricated motion frame. No navigation or preset change during recording.
 await page.waitForTimeout(180);
 receiving=false;await session.send('Page.stopScreencast');
 report.stopEpochMs=Date.now();await photo('final-fullscreen.png');
 assert.ok(frames.length>=10,'insufficient native video frames');
 assert.ok(report.samples.length>=12,'insufficient physics samples');
 assert.ok(report.samples.every(x=>x.model==='mech-block-conveyor'),'model changed during capture');
 assert.equal(report.samples[0].state.t,0);
 assert.ok(report.samples.every((x,i)=>i===0||x.state.t>report.samples[i-1].state.t),'nonmonotonic physical clock');
 const before=report.samples.findLast(x=>x.state.t<spec.event),after=report.samples.find(x=>x.state.t>=spec.event);
 assert.ok(before&&after&&after.state.t-before.state.t<.25,'missing event-neighbour samples');
 for(const {state:s} of report.samples){
  near(s.totalMechanicalEnergy-report.initial.totalMechanicalEnergy+s.frictionHeat+s.groundHeat-s.carrierWork,0,1e-6,'work-energy');
  if(spec.plank)near(2*s.vBlock+4*s.vCarrier,12,1e-7,'momentum');
 }
 if(spec.theta){
  assert.ok(before.state.frictionOnBlockN<0&&after.state.frictionOnBlockN>0,'friction reversal missing');
  assert.equal(report.final.coMovingLocked,0);
 }else{
  assert.equal(before.state.coMovingLocked,0);assert.equal(after.state.coMovingLocked,1);
  near(report.final.vBlock,spec.v,1e-7,'final block speed');near(report.final.vCarrier,spec.v,1e-7,'final carrier speed');
 }
 const t0=frames[0].ts,tn=frames.at(-1).ts;
 assert.ok(t0*1000<=report.playRequestedEpochMs+100,'first native frame must precede play');
 assert.ok(tn*1000>=report.samples.at(-1).epochMs-250,'capture misses last motion sample');
 const list=[];let maxGap=0;
 for(const [i,f] of frames.entries()){
   const name=String(i).padStart(5,'0')+'.png',file=path.join(raw,name);
   fs.writeFileSync(file,f.bytes);
   const duration=i+1<frames.length?frames[i+1].ts-f.ts:.18;
   if(i+1<frames.length)maxGap=Math.max(maxGap,duration);
   report.frames.push({file:'raw/'+name,timestamp:f.ts,relativeSeconds:f.ts-t0,sha256:hash(f.bytes),metadata:f.metadata});
   list.push("file 'raw/"+name+"'","duration "+duration.toFixed(6));
 }
 // concat demuxer requires the last file again for the last dwell duration.
 list.push("file 'raw/"+String(frames.length-1).padStart(5,'0')+".png'");
 fs.writeFileSync(path.join(out,'frames.ffconcat'),'ffconcat version 1.0\n'+list.join('\n')+'\n');
 report.native={count:frames.length,spanSeconds:tn-t0,maxGapSeconds:maxGap,firstTs:t0,lastTs:tn};
 assert.ok(maxGap<.5,'native capture gap > 500ms');
 const output=path.join(out,'playback.webm');
 execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','concat','-safe','0','-i',path.join(out,'frames.ffconcat'),'-fps_mode','vfr','-c:v','libvpx-vp9','-pix_fmt','yuv420p','-crf','28','-b:v','0',output],{timeout:60000});
 const probe=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-show_format','-of','json',output],{encoding:'utf8',timeout:10000}));
 const vs=probe.streams.find(s=>s.codec_type==='video');assert.equal(vs.width,1280);assert.equal(vs.height,720);
 const duration=Number(probe.format.duration);near(duration,tn-t0+.18,.15,'encoded duration vs native timestamps');
 report.video={file:'playback.webm',kind:'derived from retained native timestamped frames',sha256:hash(fs.readFileSync(output)),duration};
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.outside,[]);
 report.status='VERIFIED_NATIVE_M05_PLAYBACK_CAPTURE_NOT_STRICT';
}finally{
 fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
 await session?.detach().catch(()=>{});await context?.close();await browser?.close();
 await new Promise(r=>server.close(r));
}
