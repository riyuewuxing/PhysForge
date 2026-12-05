import fs from 'node:fs';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {startDistServer,launchBrowser} from './visual-audit.mjs';
const out='artifacts/w01-causal-cycle-extension',r={head:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),frames:[],errors:[],outside:[]};
const hash=b=>createHash('sha256').update(b).digest('hex');
fs.mkdirSync(out,{recursive:true});const file=n=>out+'/'+n;
let b,server;
try{
 const s=await startDistServer();server=s.server;b=await launchBrowser();
 const c=await b.newContext({viewport:{width:1280,height:720},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
 const p=await c.newPage(),cid='simulation-canvas';p.on('pageerror',e=>r.errors.push(e.message));p.on('request',q=>{if(/^https?:/.test(q.url())&&!q.url().startsWith(s.origin+'/'))r.outside.push(q.url());});
 await p.goto(s.origin+'/PhysForge/?model=wave-vibration-coupling');
 const tid=(x)=>p.getByTestId(x);await tid('preset-select').selectOption('causal-wavefront-startup');
 const expand=tid('btn-expand-oscilloscope');if(await expand.isVisible())await expand.click();
 await p.evaluate(()=>document.fonts.ready);
 const cdp=await c.newCDPSession(p),top=tid('topbar-transport'),play=top.getByTestId('btn-play-pause');
 const awaitTime=(t)=>p.waitForFunction(t=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.waveRendered??'null')?.t>=t,t);
 const value=()=>tid(cid).evaluate(e=>JSON.parse(e.dataset.waveRendered));
 await play.click();await awaitTime(1.645);
 cdp.on('Page.screencastFrame',async ({sessionId,data,metadata})=>{
  await cdp.send('Page.screencastFrameAck',{sessionId}).catch(()=>{});
  const bin=Buffer.from(data,'base64'),tag='raw-'+String(r.frames.length+1).padStart(3,'0')+'.jpg';
  fs.writeFileSync(file(tag),bin);r.frames.push({name:tag,sha256:hash(bin),epoch:metadata.timestamp});
 });
 await cdp.send('Page.startScreencast',{format:'jpeg',quality:90,maxWidth:1280,maxHeight:720,everyNthFrame:1});
 const raw=await p.evaluate(()=>new Promise((yes,no)=>{
  let last=-1,seq=[],deadline=performance.now()+6000;
  function f(now){
   const q=(x)=>document.querySelector('[data-testid="'+x+'"]'),s=JSON.parse(q('simulation-canvas')?.dataset.waveRendered??'null');
   if(s&&s.t!==last){last=s.t;seq.push({epoch:(now+performance.timeOrigin)/1000,s,dom:Number(q('wave-readouts')?.dataset.sampleTime),chart:Number(q('uplot-container')?.dataset.lastSampleT)});}
   if(last>=2.42)yes(seq);else if(now>deadline)no(new Error('physical clock did not reach first local cycle exit'));else requestAnimationFrame(f);
  }requestAnimationFrame(f);
 }));
 await cdp.send('Page.stopScreencast');await play.click();
 const hold=await value();assert.ok(hold.t>=2.42&&hold.t<2.7);
 fs.writeFileSync(file('actual-frame-clock-series.json'),JSON.stringify(raw));
 const min=raw.reduce((a,b)=>b.s.probeY<a.s.probeY?b:a),around=raw.find(x=>x.s.t>2.30&&x.s.probeVy>3.9);
 assert.ok(raw[0].s.t<1.77&&min.s.probeY<-.649&&around&&r.frames.length>=20);
 assert.ok(r.frames.every(x=>Number.isFinite(x.epoch)));
 for(const f of raw){const s=f.s,y=.65*Math.sin(2*Math.PI*(s.t-1.30));assert.ok(Math.abs(s.probeY-y)<1e-8&&Math.abs(s.t-f.dom)<1e-8&&Math.abs(s.t-f.chart)<1e-8);}
 r.score={first:raw[0].s.t,last:raw.at(-1).s.t,n:raw.length,minimum:{t:min.s.t,y:min.s.probeY},firstPositivePostCycle:{t:around.s.t,y:around.s.probeY,v:around.s.probeVy},unique:new Set(r.frames.map(x=>x.sha256)).size,native:[1280,720],awaitHold:{t:hold.t,y:hold.probeY}};
 assert.deepEqual(r.errors,[]);assert.deepEqual(r.outside,[]);
}catch(e){r.error=String(e.stack??e);process.exitCode=1;}
finally{await b?.close();if(server)await new Promise(r=>server.close(r));fs.writeFileSync(file('report.json'),JSON.stringify(r,null,2));}
