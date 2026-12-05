import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const model='wave-vibration-coupling',out=path.resolve('artifacts/v4-w01-sonic-files');
const ids=['supersonic-mach-cone','doppler-sonic-boundary','doppler-two-branches'];
const report={source:process.env.GITHUB_SHA,distSource:process.env.DIST_SOURCE,run:process.env.GITHUB_RUN_ID,phases:[],failure:[]};
fs.mkdirSync(out,{recursive:true});const file=n=>path.join(out,n),sha=b=>createHash('sha256').update(b).digest('hex');
const save=()=>fs.writeFileSync(file('report.json'),JSON.stringify(report,null,2)+'\n');
const T=(p,n)=>p.getByTestId(n),settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const state=(p,k)=>T(p,k).evaluate(c=>JSON.parse(c.dataset.waveRendered??'null'));
const wait=(p,k,t)=>p.waitForFunction(({k,t})=>JSON.parse(document.querySelector('[data-testid="'+k+'"]')?.dataset.waveRendered??'null')?.t>=t,{k,t});
const shot=async(p,n)=>({name:n,sha:sha(await p.screenshot({path:file(n)}))});
function getArrival(s){return Math.hypot(s.probeX+2,s.receiverY)/s.waveSpeed;}
function check(s){
 assert.ok(s?.mode==='doppler'&&s.sourceSpeedRatio>=1&&s.receiverY===0);
 const close=(x,y,e=1e-7)=>assert.ok(Number.isFinite(x)&&Math.abs(x-y)<=e,x+' vs '+y);
 const {t,frequency,wavelength,sourceSpeedRatio:beta,amplitude}=s;
 const c=frequency*wavelength,u=beta*c,x=s.probeX+2,pass=x/u,first=x/c;
 close(s.sourceX,-2+u*t);
 // Solve the unsquared 1D retarded equation separately on either side of the receiver.
 if(Math.abs(t-pass)<1e-7){assert.equal(Boolean(s.probeSampleDefined),false);assert.equal(s.localFrequencyHz??null,null);return;}
 const known=[];
 if(beta>1){const front=(t-first)/(1-beta);if(front>=-1e-9&&front<pass-1e-9&&front<=t)known.push({tau:Math.max(front,0),frequency:frequency/(beta-1)});}
 const back=(t+first)/(1+beta);if(back>pass+1e-9&&back<=t+1e-9)known.push({tau:back,frequency:frequency/(1+beta)});
 known.sort((a,b)=>a.tau-b.tau);
 assert.equal(s.retardedTimes.length,known.length);
 for(let i=0;i<known.length;i++){
  close(s.retardedTimes[i],known[i].tau);
  close(c*(t-known[i].tau),Math.abs(x-u*known[i].tau));
 }
 close(s.probeY,known.reduce((v,q)=>v+amplitude*Math.sin(2*Math.PI*frequency*q.tau),0),1e-6);
 if(known.length===1)close(s.localFrequencyHz,known[0].frequency,1e-6);else assert.equal(s.localFrequencyHz??null,null);
}
function timed(p,k,d,u){
 return p.evaluate(({k,d,u})=>{const q=x=>document.querySelector('[data-testid="'+x+'"]');const s=JSON.parse(q(k)?.dataset.waveRendered??'null');
 return {s,dom:Number(q(d)?.dataset.sampleTime??NaN),chart:Number(q(u)?.dataset.lastSampleT??NaN)};},{k,d,u});
}
let browser,server,origin;
async function phase(id,name,fn,offline=false){
 const q={id,name,errors:[],network:[]};report.phases.push(q);
 const c=await browser.newContext({viewport:{width:1280,height:offline?800:720},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',offline,acceptDownloads:true});
 const p=await c.newPage();p.setDefaultTimeout(11000);
 p.on('pageerror',e=>q.errors.push(e.message));p.on('request',r=>{if(/^https?:/.test(r.url())&&(offline||!r.url().startsWith(origin+'/')))q.network.push(r.url());});
 try{await fn(p,c,q);assert.deepEqual(q.errors,[]);assert.deepEqual(q.network,[]);q.status='REAL_WITNESS';}
 catch(e){q.status='HOLD';q.error=String(e.stack||e);report.failure.push([id,name,q.error]);q.red=await shot(p,id+'-'+name+'-red.png').catch(()=>null);}
 finally{await c.close();save();}
}
async function web(p,c,r){
 const k='simulation-canvas';await p.goto(origin+'/PhysForge/?model='+model);await T(p,'preset-select').selectOption(r.id);await settle(p);
 const first=await state(p,k);check(first);assert.equal(first.t,0);
 const sub=path.join(out,r.id+'-true-native');fs.mkdirSync(sub,{recursive:true});r.frames=[];
 const d=await c.newCDPSession(p);d.on('Page.screencastFrame',({data,metadata,sessionId})=>{
  void d.send('Page.screencastFrameAck',{sessionId}).catch(()=>{});
  const b=Buffer.from(data,'base64'),n=String(r.frames.length).padStart(3,'0')+'.jpg';
  fs.writeFileSync(path.join(sub,n),b);r.frames.push({name:n,wall:metadata.timestamp,sha:sha(b)});
 });
 const play=T(p,'topbar-transport').getByTestId('btn-play-pause');const end=getArrival(first)+.92/first.frequency;
 await d.send('Page.startScreencast',{format:'jpeg',quality:78,maxWidth:1280,maxHeight:720,everyNthFrame:1});
 try{await play.click();await wait(p,k,end);await play.click();}
 finally{await d.send('Page.stopScreencast').catch(()=>{});await d.detach().catch(()=>{});save();}
 await settle(p);const held=await state(p,k);check(held);
 assert.ok(held.t>=end&&new Set(r.frames.map(x=>x.sha)).size>=28);
 r.held={s:held,png:await shot(p,r.id+'-native-held.png')};
 const layer=p.getByRole('checkbox',{name:'多普勒同心波前族'});
 if(!await layer.isVisible())await p.locator('[data-testid="right-control-panel"] summary').filter({hasText:'更多参数与图层'}).first().click();
 const canvas=T(p,k);
 const capture=async()=>{await p.mouse.move(25,24);await settle(p);return sha(await canvas.evaluate(e=>e.toDataURL('image/png')));};
 const c0=await capture();await layer.uncheck();const c1=await capture();assert.deepEqual(await state(p,k),held);
 await layer.check();const c2=await capture();assert.deepEqual(await state(p,k),held);
 r.layer={before:c0,afterOff:c1,restored:c2};assert.notEqual(c0,c1);assert.equal(c0,c2);
 if(first.sourceSpeedRatio>1){
  await T(p,'preset-select').selectOption(ids.find(id=>id!==r.id));await T(p,'preset-select').selectOption(r.id);await settle(p);
  const mid=(getArrival(first)+getArrival(first)/first.sourceSpeedRatio)/2;
  await play.click();await wait(p,k,mid);await play.click();await settle(p);
  r.worksheetState=await state(p,k);check(r.worksheetState);
  assert.equal(r.worksheetState.retardedTimes.length,2,'real downloaded sheet represents the two-branch window');
  r.twoBranches=await shot(p,r.id+'-two-branches.png');
 }
 if(await T(p,'btn-export-studio').isVisible())await T(p,'btn-export-studio').click();
 else{await T(p,'btn-tools-menu').click();await T(p,'btn-export-studio-menu').click();}
 await T(p,'tab-export-svg').click();await T(p,'svg-preview-box').locator('svg').first().waitFor({state:'visible'});
 const [dl]=await Promise.all([p.waitForEvent('download'),T(p,'btn-download-svg').click()]);const nm=r.id+'.svg';await dl.saveAs(file(nm));
 const bytes=fs.readFileSync(file(nm)),doc=await c.newPage();await doc.setViewportSize({width:1000,height:640});await doc.goto(pathToFileURL(file(nm)).href);await settle(doc);
 r.svg={name:nm,sha:sha(bytes),picture:await shot(doc,r.id+'-actual-svg-print.png'),proof:await doc.evaluate(()=>({
  view:document.querySelector('svg')?.getAttribute('viewBox'),poly:document.querySelectorAll('polyline,path').length,raster:document.querySelectorAll('image').length,
  rays:[...document.querySelectorAll('line[stroke-dasharray]')].map(n=>['x1','y1','x2','y2'].map(k=>Number(n.getAttribute(k)))).filter(([x,y,u,v])=>u<x&&Math.abs(v-y)>.1),
  text:[...document.querySelectorAll('text')].map(n=>n.textContent),dashed:[...document.querySelectorAll('polyline[stroke-dasharray]')].length,openNodes:[...document.querySelectorAll('circle[fill=none]')].length}))};
 assert.ok(r.svg.proof.view&&r.svg.proof.poly>=2&&!r.svg.proof.raster&&r.svg.proof.text.some(x=>x.startsWith('运动波源 · 因果波前')));
 assert.ok(!r.svg.proof.text.some(x=>x.startsWith('屏幕热色')));
 if(first.sourceSpeedRatio>1){
  const angle=Math.asin(1/first.sourceSpeedRatio)*180/Math.PI;
  const actual=r.svg.proof.rays.map(([x,y,u,v])=>Math.atan2(v-y,x-u)*180/Math.PI);
  assert.equal(actual.length,2,'actual dashed finite-time geometric envelope rays');
  assert.ok(actual.reduce((v,a)=>v+Math.sign(a),0)===0&&actual.every(a=>Math.abs(Math.abs(a)-angle)<.15),'captured raw SVG has correct half-angle on either side');
  assert.ok(r.svg.proof.text.some(x=>x.includes('有限历程马赫包络'))&&r.svg.proof.text.some(x=>x.includes('2 支接收')));
 }else{
  assert.equal(r.svg.proof.rays.length,0);assert.ok(r.svg.proof.text.some(x=>x.includes('声速边界'))&&!r.svg.proof.text.some(x=>x.includes('有限历程马赫包络')));
 }
}
async function offline(p,c,r){
 const k='sf-canvas',n=r.id+'-stock.html',target=file(n);
 execFileSync('node',['apps/singlefile-exporter/export.mjs','--model',model,'--preset',r.id,'--out',target],{stdio:'inherit',timeout:120000});
 const z=fs.readFileSync(target);r.bundle={name:n,bytes:z.length,sha:sha(z)};
 await p.goto(pathToFileURL(target).href);assert.equal(new URL(p.url()).protocol,'file:');await wait(p,k,0);await settle(p);
 const first=await state(p,k);check(first);assert.equal(first.t,0);
 r.preArrival={s:first,png:await shot(p,r.id+'-before-any-signal-file.png')};
 await p.getByRole('button',{name:'单步',exact:true}).press('Enter');await wait(p,k,1/60-1e-9);
 assert.ok(Math.abs((await state(p,k)).t-1/60)<1e-9);
 const t=getArrival(first)+.45/first.frequency,play=T(p,'sf-play-pause');await play.click();
 if(first.sourceSpeedRatio>1){
  const mid=(getArrival(first)+getArrival(first)/first.sourceSpeedRatio)/2;
  await wait(p,k,mid);await play.click();await settle(p);
  const m=await timed(p,k,'sf-wave-readouts','sf-uplot');check(m.s);
  assert.equal(m.s.retardedTimes.length,2);assert.equal(m.s.localFrequencyHz??null,null);
  assert.ok(Math.abs(m.s.t-m.dom)<1e-9&&Math.abs(m.s.t-m.chart)<1e-9);
  r.two={...m,png:await shot(p,r.id+'-two-native-file.png')};
  await play.click();
 }
 await wait(p,k,t);await play.click();await settle(p);
 const x=await timed(p,k,'sf-wave-readouts','sf-uplot');check(x.s);assert.ok(Math.abs(x.s.t-x.dom)<1e-9&&Math.abs(x.s.t-x.chart)<1e-9);
  assert.equal(x.s.retardedTimes.length,1);r.after={...x,png:await shot(p,r.id+'-true-offline.png')};
 await p.getByRole('button',{name:'复位',exact:true}).press('Enter');
 await p.waitForFunction(k=>JSON.parse(document.querySelector('[data-testid="'+k+'"]')?.dataset.waveRendered??'null')?.t===0,k);await settle(p);assert.deepEqual(await state(p,k),first);
}
try{const h=await startDistServer();server=h.server;origin=h.origin;browser=await launchBrowser();
 for(const id of ids)await phase(id,'native-vector',web);
 for(const id of ids)await phase(id,'zero-network-file',offline,true);
}finally{save();await browser?.close();if(server)await new Promise(y=>server.close(y));if(report.failure.length)process.exitCode=1;}
