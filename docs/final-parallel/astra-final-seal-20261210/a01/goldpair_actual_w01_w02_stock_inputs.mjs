import assert from 'node:assert/strict';import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import {pathToFileURL} from 'node:url';import {createHash} from 'node:crypto';import{launchBrowser,startDistServer}from'../../../../scripts/visual-audit.mjs';
const out='evidence/direct-wave-'+process.env.PF_HOST+'-'+process.env.PF_FAMILY,off=process.env.PF_HOST==='file',family=process.env.PF_FAMILY,model=family==='W01'?'wave-vibration-coupling':'wave-2d-ripple-fdtd';assert.ok(['W01','W02'].includes(family));const sha=b=>createHash('sha256').update(b).digest('hex'),manifest=JSON.parse(fs.readFileSync('offline/waves.json')),allow=JSON.parse(fs.readFileSync(process.env.A01+'/cf3a_19_wave_stocks.json'));assert.equal(manifest.product,process.env.PF_PRODUCT);assert.equal(manifest.product,'6542139db1e63f69b2f04ab92a13ba6e22e2f68e');const rows=allow.filter(x=>x.model===model);assert.equal(rows.length,family==='W01'?13:6);
const {server,origin}=await startDistServer(),browser=await launchBrowser();fs.mkdirSync(out,{recursive:true});const rep={source:process.env.GITHUB_SHA,product:manifest.product,host:off?'file':'web',family,network:null,rows:[]},tim=s=>s.outerTime??s.t,close=(a,b,t)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=t,JSON.stringify({a,b,t}));function check(s){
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
const net=http.createServer((req,res)=>{res.writeHead(req.url==='/network-only'?200:404);res.end('sentinel');});await new Promise(r=>net.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+net.address().port+'/network-only';
try{if(off){const on=await browser.newContext({serviceWorkers:'block'}),u=await on.newPage();assert.equal((await u.goto(url)).status(),200);await on.close();const oc=await browser.newContext({offline:true,serviceWorkers:'block'}),v=await oc.newPage();let reason='';try{await v.goto(url)}catch(e){reason=e.message}assert.match(reason,/ERR_INTERNET_DISCONNECTED/);await oc.close();rep.network={online:200,refusal:reason.split('\n')[0],routes:0};}
for(const {key} of rows){const ar=manifest.rows.find(x=>x.key===key&&x.model===model);const fb=fs.readFileSync('offline/'+ar.file);assert.equal(fb.length,ar.bytes);assert.equal(sha(fb),ar.sha256);const q={key,model,originalFile:ar.sha256,host:rep.host,events:[],photos:[],errors:[]};rep.rows.push(q);const ctx=await browser.newContext({offline:off,hasTouch:off,locale:'zh-CN',viewport:{width:1280,height:720},deviceScaleFactor:1,serviceWorkers:'block'}),p=await ctx.newPage(),B=i=>p.getByTestId(i),id=off?'sf-canvas':'simulation-canvas',cv=B(id),dataset=family==='W01'?'waveRendered':'rippleRendered',get=()=>cv.evaluate((e,k)=>JSON.parse(e.dataset[k]),dataset),step=off?p.getByRole('button',{name:'单步',exact:true}):B('topbar').getByTestId('btn-step'),play=off?B('sf-play-pause'):B('topbar').getByTestId('btn-play-pause');
async function load(){await p.goto(off?pathToFileURL(path.resolve('offline/'+ar.file)).href:origin+'/PhysForge/?model='+model+'&preset='+key);if(off){assert.equal(await p.evaluate(()=>navigator.onLine),false);assert.equal(await B('singlefile-shell').getAttribute('data-model-id'),model);assert.equal(await p.locator('[data-preset-id="'+key+'"]').getAttribute('aria-pressed'),'true');}else{await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);if(!await B('preset-select').isVisible())await B('rail-btn-parameters').click();assert.equal(await B('preset-select').inputValue(),key);}await p.waitForFunction(({id,k})=>{let s=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset[k]||'null');return s&&(s.outerTime??s.t)===0;},{id,k:dataset});}
async function shot(l){const f=key+'-'+l+'.png',b=await p.screenshot({path:out+'/'+f});q.photos.push({f,bytes:b.length,sha256:sha(b)});}
async function first(){await step.focus();await p.keyboard.press('Enter');await p.waitForFunction(({id,k})=>{const s=JSON.parse(document.querySelector('[data-testid="'+id+'"]').dataset[k]);return (s.outerTime??s.t)>0;},{id,k:dataset});return get();}
try{p.on('pageerror',e=>q.errors.push(e.message));p.on('request',x=>{if(/^https?:/.test(x.url())&&(off||!x.url().startsWith(origin+'/')))q.errors.push(x.url());});await load();let s=await get();q.authored={time:tim(s),mode:s.mode,frequency:s.frequency??s.sourceFrequency,amplitude:s.amplitude};if(key==='fdtd-overlap-invalid'){assert.equal(s.geometry.valid,false);assert.equal(s.geometry.requestedWidth,20);assert.equal(s.geometry.requestedSeparation,14);assert.deepEqual(s.geometry.apertures,[]);assert.equal(s.fieldTime,0);assert.equal(s.stepsRun,0);assert.equal(s.screenAverageSamples,0);assert.equal(await B('direct-scalar-wave-source').count(),0);await shot('genuine-refusal');q.trueRunForbidden=true;q.refusal={geometry:s.geometry,fieldTime:s.fieldTime,steps:s.stepsRun,samples:s.screenAverageSamples};}else{const isWave=family==='W01',param=isWave?'frequency':'amplitude',group=isWave?(s.mode==='interference'?'wave-sources':s.mode==='doppler'?'moving-source':'wave-frequency'):'wave-source',from=s[param];let frozen;if(!isWave){frozen=await first();assert.ok(frozen.maxAmplitude>0&&frozen.fieldTime>0);await load();s=await get();assert.equal(tim(s),0);assert.equal(s[param],from);}
const h=B('direct-scalar-'+group);await h.waitFor({state:'visible',timeout:10000});q.handle=await h.boundingBox();assert.ok(q.handle.width>=24&&q.handle.height>=20);await p.evaluate(()=>{window.__waveAudit=[];for(const k of ['click','input','keydown','submit','pointerdown'])document.addEventListener(k,e=>{if(e.target?.closest?.('[data-testid^="direct-scalar-"]')||e.type==='submit')window.__waveAudit.push({type:e.type,target:e.target?.getAttribute?.('data-testid')||null,trusted:e.isTrusted})},true)});if(off)await h.tap();else await h.click();const ed=B('direct-scalar-value-'+param);await ed.waitFor({state:'visible'});assert.equal(Number(await ed.inputValue()),from);const contract=await ed.evaluate(e=>({min:+e.min,max:+e.max,step:+e.step,required:e.required,type:e.type}));const to=Number((from+2*contract.step<=contract.max+1e-10?from+2*contract.step:from-2*contract.step).toFixed(6));assert.ok(contract.required&&contract.type==='number'&&to!==from&&to>=contract.min&&to<=contract.max);await shot('local');await ed.fill(String(to));assert.ok(await ed.evaluate(e=>e.checkValidity()));const apply=ed.locator('xpath=..').getByRole('button',{name:'应用'});if(off)await apply.tap();else await apply.click();await p.waitForFunction(({id,k,param,to})=>JSON.parse(document.querySelector('[data-testid="'+id+'"]').dataset[k])?.[param]===to,{id,k:dataset,param,to});const x=await get();assert.equal(tim(x),0);assert.equal(x[param],to);q.events=await p.evaluate(()=>window.__waveAudit);assert.ok(q.events.some(e=>e.type==='input'&&e.trusted));q.edit={group,param,from,to,contract,mode:x.mode};
if(isWave){check(x);const delay=x.mode==='doppler'?Math.hypot(x.probeX+2,x.receiverY)/x.waveSpeed:x.causalFront?(x.mode==='interference'?Math.max(Math.hypot(x.probeX+x.sourceSeparation/2,x.receiverY),Math.hypot(x.probeX-x.sourceSeparation/2,x.receiverY)):Math.abs(x.probeX))/x.waveSpeed:0,deadline=Math.min(6,Math.max(1.15,delay+1.04/x.frequency));await p.evaluate(({id,k})=>{window.__rawW=[];window.__liveW=true;const loop=()=>{if(!window.__liveW)return;const a=JSON.parse(document.querySelector('[data-testid="'+id+'"]').dataset[k]);if(!window.__rawW.length||a.t!==window.__rawW.at(-1).t)window.__rawW.push(a);requestAnimationFrame(loop)};loop();},{id,k:dataset});await play.click();await p.waitForFunction(({id,k,t})=>JSON.parse(document.querySelector('[data-testid="'+id+'"]').dataset[k]).t>=t,{id,k:dataset,t:deadline},{timeout:18000});await play.click();const frames=await p.evaluate(()=>{window.__liveW=false;return window.__rawW;});assert.ok(frames.length>=16&&frames.at(-1).t>=deadline-.05);for(const v of frames)check(v);const file=key+'-edited-physical-frame-data.json',b=Buffer.from(JSON.stringify(frames));fs.writeFileSync(out+'/'+file,b);q.trace={frames:frames.length,sha256:sha(b),file,first:frames[0].t,last:frames.at(-1).t,arrivalCounts:[...new Set(frames.map(z=>z.arrivalCount).filter(Number.isFinite))]};}else{const changed=await first();assert.equal(changed.stepsRun,frozen.stepsRun);close(changed.fieldTime,frozen.fieldTime,1e-10);close(changed.maxAmplitude/frozen.maxAmplitude,to/from,3e-6);q.firstStep={base:frozen.maxAmplitude,after:changed.maxAmplitude,ratio:changed.maxAmplitude/frozen.maxAmplitude,expected:to/from,fieldTime:changed.fieldTime,steps:changed.stepsRun,courant:changed.courantNumber};}
await shot('edited');await load();const restored=await get();assert.equal(restored[param],from);assert.equal(tim(restored),0);q.restored={time:tim(restored),value:restored[param]};}assert.deepEqual(q.errors,[]);q.status='PASS';}catch(e){q.failure=String(e.stack||e);await shot('HOLD').catch(()=>{});}finally{await ctx.close();fs.writeFileSync(out+'/report.json',JSON.stringify(rep,null,2))}}}finally{await browser.close();await new Promise(y=>server.close(y));await new Promise(y=>net.close(y));}assert.ok(rep.rows.every(k=>k.status==='PASS'),JSON.stringify(rep.rows.filter(k=>k.failure).map(k=>[k.key,k.failure])));
