import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const part=process.argv[2];assert.ok(['controls','framing'].includes(part));
const out='artifacts/dot-s04-targeted-closure/'+part,dist='apps/web/dist';
fs.mkdirSync(out,{recursive:true});
const hash=b=>createHash('sha256').update(b).digest('hex');
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
 const f=path.join(d,e.name);return e.isDirectory()?walk(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),hash(fs.readFileSync(f))]];
});
const head=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const build={source:head,distSha256:hash(JSON.stringify(walk(dist))),indexSha256:hash(fs.readFileSync(dist+'/index.html'))};
assert.equal(build.distSha256,'cb59ec9c6bdd062c3855d99a95d4002b822f5434946e8f6190c20a70fdf94466','reuse earlier same product behavior; unexpected dist drift must be reconciled');
fs.writeFileSync(dist+'/t02-build-provenance.json',JSON.stringify(build,null,2)+'\n');
const report={scope:'First normalized S04 preset only. Actual scope, zoom, pan, speed and Story navigation, held large landscape framing; no continuous event replay claim',build,photos:{},checks:{},errors:[],external:[],status:'UNSCORED'};
const {server,origin}=await startDistServer();let b,c,p;
try{
 b=await launchBrowser();report.browser=b.version();c=await b.newContext({viewport:{width:1280,height:720},locale:'zh-CN',serviceWorkers:'block'});
 p=await c.newPage();p.on('pageerror',e=>report.errors.push(e.message));p.on('request',q=>{if(/^https?:/.test(q.url())&&!q.url().startsWith(origin+'/'))report.external.push(q.url())});
 await p.goto(origin+'/PhysForge/?model=stse-gravity-assist-rendezvous');
 const t=id=>p.getByTestId(id),vis=id=>p.locator('[data-testid="'+id+'"]:visible');
 const settle=()=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame)});
 const state=()=>t('simulation-canvas').evaluate(e=>({s:JSON.parse(e.dataset.orbitCompareRendered),v:JSON.parse(e.dataset.orbitCompareViewport)}));
 const photo=async name=>{const f=name+'.png';report.photos[f]=hash(await p.screenshot({path:out+'/'+f}));};
 const pick=t('preset-select');
 await p.waitForFunction(()=>Boolean(document.querySelector('[data-testid=simulation-canvas]')?.dataset.orbitCompareRendered));
 if(!await pick.isVisible()){await t('btn-tools-menu').click();await t('btn-tools-parameter-panel').click();}
 await pick.selectOption('slingshot-trailing-speedup');await settle();
 const reset=async()=>{await t('topbar').getByTestId('btn-reset').click();await settle();};
 if(part==='controls'){
 const plot=()=>t('uplot-container').evaluate(e=>({n:Number(e.dataset.sampleCount),time:Number(e.dataset.lastSampleT),a:e.dataset.plotChannelA,b:e.dataset.plotChannelB}));
 if(!await t('floating-scope-dock').isVisible())await t('btn-expand-oscilloscope').click();
 await p.waitForFunction(()=>Number(document.querySelector('[data-testid=uplot-container]')?.dataset.sampleCount)===1);
 const init=await state(),q0=await plot();
 const one=t('topbar').getByTestId('btn-step');await one.click();await settle();
 const st=await state();const q1=await plot();
 assert.ok(Math.abs(st.s.outerTime-1/60)<1e-8);
 assert.equal(q1.n,q0.n+1);assert.ok(Math.abs(q1.time-st.s.outerTime)<1e-8);
 await t('scope-channel-a').click();await settle();
 const q2=await plot();assert.notEqual(q2.a,q1.a);assert.equal(q2.b,q1.b);assert.equal(q2.n,q1.n);assert.equal(q2.time,q1.time);
 report.checks.scope={before:q0,oneStep:q1,alternate:q2};
 await photo('1280-actual-step-and-scope');
 await reset();const v0=await state();assert.equal(v0.s.t,0);
 const canvas=t('simulation-canvas');const rect=await canvas.boundingBox();
 await p.mouse.move(rect.x+rect.width*.40,rect.y+rect.height*.30);await p.mouse.wheel(0,-120);await settle();
 const z=await state();assert.ok(z.v.scale>v0.v.scale);
 await p.mouse.move(rect.x+rect.width*.10,rect.y+rect.height*.52);await p.mouse.down();
 await p.mouse.move(rect.x+rect.width*.10+38,rect.y+rect.height*.52+27,{steps:5});await p.mouse.up();await settle();
 const pan=await state();assert.ok(Math.abs(pan.v.offsetX-z.v.offsetX-38)<2&&Math.abs(pan.v.offsetY-z.v.offsetY-27)<2);
 await t('btn-reset-view').click();await settle();const rv=await state();assert.deepEqual(rv.v,v0.v);assert.deepEqual(rv.s,v0.s);
 report.checks.view={base:v0.v,zoom:z.v,pan:pan.v,reset:rv.v};
 const speed=t('topbar').getByLabel('播放倍速',{exact:true}),play=vis('btn-play-pause');
 const rates=[];
 for(const rate of [1,2]){
   await reset();await speed.selectOption(String(rate));await settle();
   const t0=await p.evaluate(()=>performance.now());await play.click();
   await p.waitForTimeout(530);await play.click();
   const elapsed=(await p.evaluate(()=>performance.now())-t0)/1000;await settle();const reading=await state();
   assert.ok(reading.s.t>.35);rates.push({rate,time:reading.s.t,wall:elapsed});
   await p.waitForTimeout(150);assert.equal((await state()).s.t,reading.s.t);
 }
 const observed=(rates[1].time/rates[1].wall)/(rates[0].time/rates[0].wall);
 assert.ok(observed>1.6&&observed<2.45);
 report.checks.rate={rates,observed};
 } else {
 const play=vis('btn-play-pause');
 await reset();await t('btn-fullscreen-speech').click();await settle();
 await t('btn-toggle-story').click();await t('story-hud').waitFor({state:'visible'});await settle();
 assert.equal((await t('story-progress').innerText()).trim(),'1/3');
 await t('btn-story-next').click();await settle();const l=await state();
 assert.equal((await t('story-progress').innerText()).trim(),'2/3');assert.equal(l.s.flybySide,'leading');assert.equal(l.s.t,0);
 await t('btn-story-prev').click();await settle();assert.equal((await state()).s.flybySide,'trailing');
 await t('btn-toggle-story').click();await t('story-hud').waitFor({state:'hidden'});await settle();
 report.checks.story={actualNext:'2/3',actualReturn:'trailing',timeDuringBeat:0};
 // Hold one genuine early state reached through actual classroom transport.
 await play.click();await p.waitForFunction(()=>Number(JSON.parse(document.querySelector('[data-testid=simulation-canvas]').dataset.orbitCompareRendered).t)>=1.25);
 await play.click();await settle();const held=(await state()).s;
 for(const [width,height] of [[1920,1080],[2560,1440],[3840,2160]]){
  await p.setViewportSize({width,height});await settle();const s=await state();
  for(const k of ['t','posX','posY','bodyX','bodyY','deltaHelioEnergy'])assert.equal(s.s[k],held[k]);
  const boxes=await p.evaluate(()=>{
   const box=id=>{const e=document.querySelector('[data-testid="'+id+'"]'),r=e?.getBoundingClientRect();return r?{x:r.x,y:r.y,w:r.width,h:r.height,client:e.clientHeight,scroll:e.scrollHeight}:null;};
   return {formula:box('fullscreen-formula'),canvas:box('simulation-canvas'),title:box('fullscreen-title'),controls:box('fullscreen-controls')};
  });
  assert.ok(boxes.canvas&&boxes.formula&&boxes.title&&boxes.controls);
  const more={width,height,stateTime:s.s.t,boxes};
  (report.checks.framing??=[]).push(more);
  await photo(width+'-held-demo');
 }
 await t('btn-exit-fullscreen-speech').click();await settle();
 assert.equal((await state()).s.t,held.t);
 }
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.external,[]);
 report.status='TARGETED_CLOSURE_CHECKS_AUTOMATED_PENDING_EYES';
}catch(e){report.failure={name:e.name,message:e.message,stack:e.stack};if(p){try{await photoFallback();}catch{}}
 async function photoFallback(){report.photos['unexpected.png']=hash(await p.screenshot({path:out+'/unexpected.png',timeout:2200}));}
 throw e;
}finally{fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2)+'\n');await c?.close();await b?.close();await new Promise(resolve=>server.close(resolve));}
