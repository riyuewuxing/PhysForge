import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from '../../../../scripts/visual-audit.mjs';

const model='wave-vibration-coupling',out='artifacts/w01-disconnected-traces',dist='apps/web/dist';
const digest=b=>createHash('sha256').update(b).digest('hex');
const git=args=>execFileSync('git',args,{encoding:'utf8'}).trim();
import {pathToFileURL} from 'node:url';import http from 'node:http';
const approved=JSON.parse(fs.readFileSync(new URL('./cf3a_19_wave_stocks.json',import.meta.url),'utf8')),named=JSON.parse(fs.readFileSync('waves/waves.json','utf8'));
assert.equal(named.product,process.env.PF_PRODUCT);assert.equal(named.rows.length,19);assert.deepEqual(named.rows.map(x=>x.model+'/'+x.key).sort(),approved.map(x=>x.model+'/'+x.key).sort());const bindings={};
async function offlineContext(browser){const ctx=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});const cal=http.createServer((q,r)=>{r.writeHead(200,{'Content-Type':'text/plain','Cache-Control':'no-store'});r.end('wave-calibration')});await new Promise(f=>cal.listen(0,'127.0.0.1',f));const p=await ctx.newPage(),u='http://127.0.0.1:'+cal.address().port+'/';try{assert.equal((await p.goto(u)).status(),200);await ctx.setOffline(true);let msg='';try{await p.goto(u+'offline');}catch(e){msg=String(e.message)}assert.ok(msg.includes('ERR_INTERNET_DISCONNECTED'),msg);bindings.calibration={online:200,offline:'net::ERR_INTERNET_DISCONNECTED',routes:0};}finally{await p.close();await new Promise(f=>cal.close(f));}return ctx;}
async function namedOpen(page,id){const e=named.rows.find(q=>q.key===id&&q.model===model);assert.ok(e);const physicalFile=path.resolve('waves',e.file),b=fs.readFileSync(physicalFile);assert.equal(b.length,e.bytes);assert.equal(digest(b),e.sha256);await page.goto(pathToFileURL(physicalFile).href);await page.reload();await page.getByTestId('sf-canvas').waitFor({state:'visible'});assert.equal(await page.evaluate(()=>navigator.onLine),false);assert.equal(await page.getByTestId('singlefile-shell').getAttribute('data-model-id'),model);assert.equal(await page.locator('[data-preset-id="'+id+'"]').getAttribute('aria-pressed'),'true');bindings[id]={file:e.file,sha256:e.sha256,bytes:e.bytes,coldReload:true,actualFile:true};}

const source=git(['rev-parse','HEAD']),build=JSON.parse(fs.readFileSync('artifacts/premerge/exact-selected-build.json','utf8'));
const walk=p=>fs.readdirSync(p,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
  const f=path.join(p,e.name);return e.isDirectory()?walk(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),digest(fs.readFileSync(f))]];
});
assert.equal(build.distSha256,digest(JSON.stringify(walk(dist))));
assert.equal(build.indexSha256,digest(fs.readFileSync(dist+'/index.html')));
assert.equal(git(['merge-base',build.source,source]),build.source);
assert.ok(git(['diff','--name-only',build.source,source]).split('\n').filter(Boolean).every(s=>/^(scripts\/|docs\/|\.github\/workflows\/)/.test(s)));
if(process.env.PHYSFORGE_PRODUCT_SHA)assert.equal(build.source,process.env.PHYSFORGE_PRODUCT_SHA);
fs.mkdirSync(out,{recursive:true});
const {server,origin}=await startDistServer();
const close=(actual,want,tol)=>assert.ok(Number.isFinite(actual)&&Math.abs(actual-want)<=tol,JSON.stringify({actual,want,tol}));
// Full sampled traces supplement H40 snapshots. Check observed phase and
// retarded times in the rendered model, with causal arrival windows.
const ids=['transverse-slope-rule','causal-wavefront-startup','causal-wavefront-left','standing-wave-nodes','standing-wave-node','interference-in-phase','interference-anti-phase-misconception','interference-causal-two-arrivals','doppler-moving-source','doppler-offaxis','doppler-sonic-boundary','doppler-two-branches','supersonic-mach-cone'];
const rows={},photos={},pageErrors=[],external=[];
let browser;
function check(s){
 const c=s.frequency*s.wavelength,w=2*Math.PI*s.frequency,k=2*Math.PI/s.wavelength,A=s.amplitude,t=s.t;
 close(s.waveSpeed,c,1e-8);
 let y=0,vy=0;
 if(s.mode==='transverse'){
  const sign=s.direction==='left'?-1:1,d=sign*s.probeX,active=!s.causalFront||(d>=0&&d<=c*t);
  if(s.causalFront&&Math.abs(d-c*t)<1e-8)return; // one-sided discontinuity
  if(active){const z=w*t-k*d;y=A*Math.sin(z);vy=A*w*Math.cos(z);}
  close(s.spatialSlope,-sign*vy/c,1e-7);
 }else if(s.mode==='standing'){
  const a=2*A*Math.sin(k*s.probeX);y=a*Math.cos(w*t);vy=-a*w*Math.sin(w*t);
  close(s.analyticalAmplitude,Math.abs(a),1e-7);
 }else if(s.mode==='interference'){
  const r1=Math.hypot(s.probeX+s.sourceSeparation/2,s.receiverY),r2=Math.hypot(s.probeX-s.sourceSeparation/2,s.receiverY);
  if(s.causalFront&&Math.min(Math.abs(r1-c*t),Math.abs(r2-c*t))<1e-8)return;
  const phases=[w*t-k*r1,w*t-k*r2+s.phaseDiffDeg*Math.PI/180].filter((_,i)=>!s.causalFront||[r1,r2][i]<=c*t);
  close(s.activeCount,phases.length,0);close(s.signedPathDifference,r2-r1,1e-7);
  y=A*phases.reduce((z,q)=>z+Math.sin(q),0);vy=A*w*phases.reduce((z,q)=>z+Math.cos(q),0);
 }else{
  const X=s.probeX+2,Y=s.receiverY,u=c*s.sourceSpeedRatio;
  close(s.sourceX,-2+u*t,1e-8);
  assert.equal(s.arrivalCount,s.retardedTimes.length);
  if(s.probeSampleDefined===0){assert.ok(!('probeY'in s)&&!('localFrequencyHz'in s));return;}
  const times=s.retardedTimes,observed=[];
  const arrival=tau=>tau+Math.hypot(X-u*tau,Y)/c;
  const turn=u>c?(X-c*Math.abs(Y)/Math.sqrt(s.sourceSpeedRatio**2-1))/u:NaN;
  const f0=arrival(0)-t,ft=arrival(t)-t;
  if(Number.isFinite(turn)&&turn>0&&turn<t){
   const drop=arrival(turn)-t;
   if(Math.min(Math.abs(f0),Math.abs(ft),Math.abs(drop))>1e-8){
    assert.equal(times.length,Number(f0*drop<0)+Number(ft*drop<0));
   }
  }else if(Math.min(Math.abs(f0),Math.abs(ft))>1e-8)assert.equal(times.length,Number(f0*ft<0));
  for(let i=0;i<times.length;i++){
   const tau=times[i],D=Math.hypot(X-u*tau,Y);
   assert.ok(tau>=-1e-9&&tau<=t+1e-9&&(i===0||tau>times[i-1]));
   close(arrival(tau),t,1e-7);
   const J=1-u*(X-u*tau)/(c*D);assert.ok(Math.abs(J)>1e-10);
   y+=A*Math.sin(w*tau);vy+=A*w*Math.cos(w*tau)/J;observed.push(Math.abs(s.frequency/J));
  }
  if(times.length===1)close(s.localFrequencyHz,observed[0],1e-6);
  else assert.ok(!('localFrequencyHz'in s));
  if(s.sourceSpeedRatio>=1)assert.ok(!('frontFreq'in s));
  else close(s.frontFreq,s.frequency/(1-s.sourceSpeedRatio),1e-8);
 }
 close(s.probeY,y,1e-6);close(s.probeVy,vy,2e-5);
}
try{
 browser=await launchBrowser();
 const ctx=await offlineContext(browser),page=await ctx.newPage();
 page.on('pageerror',e=>pageErrors.push(e.message));
 page.on('request',r=>{if(/^https?:/.test(r.url())&&true)external.push(r.url());});
 const canvas=page.getByTestId('sf-canvas'),play=page.getByTestId('sf-play-pause');
 const read=()=>canvas.evaluate(c=>JSON.parse(c.dataset.waveRendered||'null'));
 const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
 const shot=async k=>{const f=k+'.png';photos[f]=digest(await page.screenshot({path:out+'/'+f}));};
 async function run(target){
  assert.equal((await play.innerText()).trim(),'运行');await play.click();
  const q=await page.evaluate(async target=>{
   const q=[];let last=-1,start=performance.now();
   for(;;){
    const d=JSON.parse(document.querySelector('[data-testid=sf-canvas]')?.dataset.waveRendered||'null');
    if(d&&d.t!==last){q.push(d);last=d.t;}
    if(d?.t>=target){
     const p=[...document.querySelectorAll('[data-testid=sf-play-pause]')].find(b=>b.getBoundingClientRect().width&&b.innerText.includes('暂停'));
     if(p){p.click();return q;}
    }
    if(performance.now()-start>16000)throw Error('trace timed out');
    await new Promise(requestAnimationFrame);
   }
  },target);
  await settle();return q;
 }
 for(const id of ids){
  await namedOpen(page,id);await settle();
  const initial=await read();assert.equal(initial.t,0);check(initial);
  const c=initial.frequency*initial.wavelength,T=1/initial.frequency;
  const delay=initial.causalFront&&initial.mode==='transverse'?Math.abs(initial.probeX)/c:
    initial.causalFront&&initial.mode==='interference'?Math.max(Math.hypot(initial.probeX+initial.sourceSeparation/2,initial.receiverY),Math.hypot(initial.probeX-initial.sourceSeparation/2,initial.receiverY))/c:0;
  const end=initial.mode==='doppler'?Math.hypot(initial.probeX+2,initial.receiverY)/c+1.25*T:delay+1.25*T;
  // Pupil native file has its own classroom composition, not the Web slide control.
  const frames=[initial,...await run(end)].filter((s,i,a)=>i===0||s.t>a[i-1].t);
  const groups=new Set();
  for(const s of frames){check(s);groups.add(s.mode==='interference'?s.activeCount:s.arrivalCount);}
  const at=await read();check(at);assert.ok(at.t>=end&&frames.length>=16);
  if(id.startsWith('causal-wavefront')){
   assert.ok(frames.some(s=>s.t<delay-.04&&Math.abs(s.probeY)<1e-10));
   assert.ok(frames.some(s=>s.t>delay+.04&&Math.abs(s.probeY)>.1));
  }
  if(id==='interference-causal-two-arrivals')for(const n of [0,1,2])assert.ok(groups.has(n),'missing actual causal stage '+n);
  if(id==='doppler-two-branches')for(const n of [0,1,2])assert.ok(groups.has(n),'missing actual retarded branch count '+n);
  await shot(id);
  rows[id]={mode:initial.mode,window:[0,frames.at(-1).t],arrivalCounts:[...groups].filter(Number.isFinite),frames:frames.map(s=>({t:s.t,y:s.probeY,vy:s.probeVy,activeCount:s.activeCount,arrivalCount:s.arrivalCount,retardedTimes:s.retardedTimes,defined:s.probeSampleDefined}))};
  await page.getByRole('button',{name:'复位',exact:true}).click();await page.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=sf-canvas]').dataset.waveRendered).t===0);
 }
 assert.deepEqual(pageErrors,[]);assert.deepEqual(external,[]);
}finally{
 fs.writeFileSync(out+'/report.json',JSON.stringify({source,build,browser:browser?.version(),bindings,rows,photos,pageErrors,external},null,2));
 await browser?.close();await new Promise(resolve=>server.close(resolve));
}
