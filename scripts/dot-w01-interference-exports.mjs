import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const model='wave-vibration-coupling',out=path.resolve('artifacts/v4-w01-interference-exports');
const ids=['interference-in-phase','interference-anti-phase-misconception','interference-causal-two-arrivals'];
const report={source:process.env.GITHUB_SHA,run:process.env.GITHUB_RUN_ID,phases:[],failure:[]};
fs.mkdirSync(out,{recursive:true});const file=n=>path.join(out,n),sha=b=>createHash('sha256').update(b).digest('hex');
const save=()=>fs.writeFileSync(file('report.json'),JSON.stringify(report,null,2)+'\n');
const T=(p,n)=>p.getByTestId(n),settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const state=(p,k)=>T(p,k).evaluate(c=>JSON.parse(c.dataset.waveRendered??'null'));
const wait=(p,k,t)=>p.waitForFunction(({k,t})=>JSON.parse(document.querySelector('[data-testid="'+k+'"]')?.dataset.waveRendered??'null')?.t>=t,{k,t});
const shot=async(p,n)=>({name:n,sha:sha(await p.screenshot({path:file(n)}))});
function check(s){
 assert.ok(s?.mode==='interference');
 const c=s.wavelength*s.frequency,w=2*Math.PI*s.frequency,k=2*Math.PI/s.wavelength;
 const rs=[s.probeX+s.sourceSeparation/2,s.probeX-s.sourceSeparation/2].map(x=>Math.hypot(x,s.receiverY));
 if(s.causalFront&&rs.some(r=>Math.abs(r-c*s.t)<1e-8))return;
 const phase=rs.map((r,i)=>w*s.t-k*r+i*s.phaseDiffDeg*Math.PI/180).filter((_,i)=>!s.causalFront||rs[i]<=c*s.t);
 assert.equal(s.activeCount,phase.length);
 assert.ok(Math.abs(s.signedPathDifference-(rs[1]-rs[0]))<1e-7);
 assert.ok(Math.abs(s.probeY-phase.reduce((a,v)=>a+s.amplitude*Math.sin(v),0))<1e-7);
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
 await p.addInitScript(()=>{
  window.__actualAxisText=new Map();const C=CanvasRenderingContext2D.prototype,prev=C.fillText,clear=C.clearRect;
  C.clearRect=function(...x){if(this.canvas.closest?.('[data-testid="uplot-container"],[data-testid="sf-uplot"]'))window.__actualAxisText.set(this.canvas,[]);return clear.apply(this,x);};
  C.fillText=function(x,...rest){if(this.canvas.closest?.('[data-testid="uplot-container"],[data-testid="sf-uplot"]')&&/^[-−]?\\d+(\\.\\d+)?$/.test(String(x))){
   if(!window.__actualAxisText.has(this.canvas))window.__actualAxisText.set(this.canvas,[]);
   window.__actualAxisText.get(this.canvas).push(String(x));}
   return prev.call(this,x,...rest);
  };
 });
 p.on('pageerror',e=>q.errors.push(e.message));p.on('request',r=>{if(/^https?:/.test(r.url())&&(offline||!r.url().startsWith(origin+'/')))q.network.push(r.url());});
 try{await fn(p,c,q);assert.deepEqual(q.errors,[]);assert.deepEqual(q.network,[]);q.status='REAL_WITNESS';}
 catch(e){q.status='HOLD';q.error=String(e.stack||e);report.failure.push([id,name,q.error]);q.red=await shot(p,id+'-'+name+'-red.png').catch(()=>null);}
 finally{await c.close();save();}
}
async function web(p,c,r){
 const k='simulation-canvas';await p.goto(origin+'/PhysForge/?model='+model);await T(p,'preset-select').selectOption(r.id);await settle(p);
 const first=await state(p,k);check(first);assert.equal(first.t,0);
 const expand=T(p,'btn-expand-oscilloscope');if(await expand.isVisible())await expand.click();
 const play=T(p,'topbar-transport').getByTestId('btn-play-pause'),goal=first.causalFront?1.08:.45;
 await play.click();await wait(p,k,goal);await play.click();await settle(p);
 const held=await state(p,k);check(held);assert.ok(held.t>=goal);
 if(r.id==='interference-anti-phase-misconception')await exactNodeAxis(p,r);
 r.held={s:held,png:await shot(p,r.id+'-native-held.png')};
 const layer=p.getByRole('checkbox',{name:'二维干涉波峰波谷强弱场'});
 if(!await layer.isVisible())await p.locator('[data-testid="right-control-panel"] summary').filter({hasText:'更多参数与图层'}).first().click();
 const canvas=T(p,k);
 const capture=async()=>{await p.mouse.move(25,24);await settle(p);return sha(await canvas.evaluate(e=>e.toDataURL('image/png')));};
 const c0=await capture();await layer.uncheck();const c1=await capture();assert.deepEqual(await state(p,k),held);
 await layer.check();const c2=await capture();assert.deepEqual(await state(p,k),held);
 r.layer={before:c0,afterOff:c1,restored:c2};assert.notEqual(c0,c1);assert.equal(c0,c2);
 if(await T(p,'btn-export-studio').isVisible())await T(p,'btn-export-studio').click();
 else{await T(p,'btn-tools-menu').click();await T(p,'btn-export-studio-menu').click();}
 await T(p,'tab-export-svg').click();await T(p,'svg-preview-box').locator('svg').first().waitFor({state:'visible'});
 const [dl]=await Promise.all([p.waitForEvent('download'),T(p,'btn-download-svg').click()]);const nm=r.id+'.svg';await dl.saveAs(file(nm));
 const bytes=fs.readFileSync(file(nm)),doc=await c.newPage();await doc.setViewportSize({width:1000,height:640});await doc.goto(pathToFileURL(file(nm)).href);await settle(doc);
 r.svg={name:nm,sha:sha(bytes),picture:await shot(doc,r.id+'-actual-svg-print.png'),proof:await doc.evaluate(()=>({
  view:document.querySelector('svg')?.getAttribute('viewBox'),poly:document.querySelectorAll('polyline,path').length,raster:document.querySelectorAll('image').length,
  text:[...document.querySelectorAll('text')].map(n=>n.textContent),actualWidths:[...document.querySelectorAll('polyline')].reduce((a,q)=>{const k=q.getAttribute('stroke-width')+(q.hasAttribute('stroke-dasharray')?'_dashed':'_solid');a[k]=(a[k]??0)+1;return a;},{})}))};
 assert.ok(r.svg.proof.view&&r.svg.proof.poly>=4&&!r.svg.proof.raster&&r.svg.proof.text.some(x=>x.startsWith('双波源瞬时位移场')));
 assert.ok(!r.svg.proof.text.some(x=>x.startsWith('屏幕热色')));
 assert.ok(r.svg.proof.actualWidths['0.58_solid']>=2&&r.svg.proof.actualWidths['1.5_solid']>=1&&r.svg.proof.actualWidths['1.5_dashed']>=1,'print visibly distinguishes thin phase, solid reinforced and dashed cancellation lines');
}
async function exactNodeAxis(p,r){
 const plot=T(p,r.name==='zero-network-file'?'sf-uplot':'uplot-container');
 const raw=await plot.getAttribute('data-wave-node-ticks');
 const values=JSON.parse(raw??'[]');r.actualAxis=values;
 assert.ok(values.includes(-1)&&values.includes(0)&&values.includes(1)&&values.every(x=>Math.abs(x)<=1),'actual formatter received the signed meter ticks, not 50/100 m');
 r.axisOriginal=await shot(p,r.id+'-'+r.name+'-native-axis.png');
}
async function offline(p,c,r){
 const k='sf-canvas',n=r.id+'-stock.html',target=file(n);
 execFileSync('node',['apps/singlefile-exporter/export.mjs','--model',model,'--preset',r.id,'--out',target],{stdio:'inherit',timeout:120000});
 const z=fs.readFileSync(target);r.bundle={name:n,bytes:z.length,sha:sha(z)};
 await p.goto(pathToFileURL(target).href);assert.equal(new URL(p.url()).protocol,'file:');await wait(p,k,0);await settle(p);
 const first=await state(p,k);check(first);assert.equal(first.t,0);
 await p.getByRole('button',{name:'单步',exact:true}).press('Enter');await wait(p,k,1/60-1e-9);
 assert.ok(Math.abs((await state(p,k)).t-1/60)<1e-9);
 const t=first.causalFront?.92:.4,play=T(p,'sf-play-pause');await play.click();await wait(p,k,t);await play.click();await settle(p);
 const x=await timed(p,k,'sf-wave-readouts','sf-uplot');check(x.s);assert.ok(Math.abs(x.s.t-x.dom)<1e-9&&Math.abs(x.s.t-x.chart)<1e-9);
 if(r.id==='interference-anti-phase-misconception')await exactNodeAxis(p,r);
 r.after={...x,png:await shot(p,r.id+'-true-offline.png')};
 await p.getByRole('button',{name:'复位',exact:true}).press('Enter');
 await p.waitForFunction(k=>JSON.parse(document.querySelector('[data-testid="'+k+'"]')?.dataset.waveRendered??'null')?.t===0,k);await settle(p);assert.deepEqual(await state(p,k),first);
 const named=p.locator('[data-preset-id="interference-in-phase"]');
 await named.click();await settle(p);assert.equal((await state(p,k)).phaseDiffDeg,0);
 assert.equal(await T(p,'sf-uplot').getAttribute('data-wave-node-ticks'),null,'same-mode neighbor clears exact node scale');
 await p.locator('[data-preset-id="interference-anti-phase-misconception"]').click();await settle(p);
 assert.equal((await state(p,k)).phaseDiffDeg,180);
 await play.click();await wait(p,k,.33);await play.click();await settle(p);
 await exactNodeAxis(p,r);r.reversibleSameMode=true;
}
try{const h=await startDistServer();server=h.server;origin=h.origin;browser=await launchBrowser();
 for(const id of ids)await phase(id,'native-vector',web);
}finally{save();await browser?.close();if(server)await new Promise(y=>server.close(y));if(report.failure.length)process.exitCode=1;}
