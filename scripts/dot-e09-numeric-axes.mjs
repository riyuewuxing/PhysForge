import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const dir='artifacts/e09-native-numeric-axes',id='em-lc-rlc-oscillation',preset='lc-free-energy-exchange';
fs.mkdirSync(dir,{recursive:true});
const r={source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),status:'HOLD',errors:[]};
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;for(let n=0;n<5;n++)await new Promise(requestAnimationFrame)});
const take=async(p,file)=>{const buf=await p.screenshot();fs.writeFileSync(path.join(dir,file),buf);return{file,sha256:createHash('sha256').update(buf).digest('hex')}};
const read=p=>p.evaluate(()=>({s:JSON.parse(document.querySelector('[data-testid=simulation-canvas]').dataset.lcRendered),plot:{...document.querySelector('[data-testid=uplot-container]').dataset},mode:document.querySelector('[data-testid=floating-scope-dock]').dataset.scopeUnits,ink:window.__axes?.slice(-200)}));
let browser,server,p;
try{
 const srv=await startDistServer();server=srv.server;browser=await launchBrowser();
 const c=await browser.newContext({viewport:{width:1280,height:720},locale:'zh-CN',deviceScaleFactor:1,serviceWorkers:'block'});p=await c.newPage();p.setDefaultTimeout(12000);p.on('pageerror',e=>r.errors.push(e.message));
 await p.addInitScript(()=>{window.__axes=[];const ctx=CanvasRenderingContext2D.prototype,old=ctx.fillText;
 ctx.fillText=function(t,x,y){if(this.canvas.closest('[data-testid=uplot-container]')&&typeof t==='string'&&/^[−+\-]?\d+(?:\.\d+)?$/.test(t)){window.__axes.push({v:t,x,y,ink:this.fillStyle});if(window.__axes.length>1400)window.__axes.splice(0,700);}return old.apply(this,arguments);};});
 await p.goto(srv.origin+'/PhysForge/?model='+id);
 await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,id);
 await p.getByTestId('preset-select').selectOption(preset);
 const exp=p.getByTestId('btn-expand-oscilloscope');if(await exp.isVisible())await exp.click();
 const btn=p.getByTestId('topbar').getByTestId('btn-play-pause');await btn.click();
 await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.lcRendered||'{}').t>=1.03);
 await btn.click();await settle(p);const pre=await read(p);assert.equal(pre.s.mode,'lc-undamped');
 const A=p.getByTestId('scope-channel-a'),B=p.getByTestId('scope-channel-b');
 const choose=async(a,b,mode)=>{
   await p.evaluate(()=>{window.__axes=[]});
   const cycle=async (btn,key)=>{await btn.waitFor();for(let n=0;n<14&&(await btn.getAttribute('data-channel-key'))!==key;n++)await btn.click();assert.equal(await btn.getAttribute('data-channel-key'),key);};
   await cycle(A,a);
   // Always switch B away and back; clearing observations immediately before
   // its final genuine choice guarantees new drawing, even with a fixed dock.
   if((await B.getAttribute('data-channel-key'))===b)await B.click();
   for(let n=0;n<14&&(await B.getAttribute('data-channel-key'))!==b;n++){
    await p.evaluate(()=>{window.__axes=[]});await B.click();
   }
   assert.equal(await B.getAttribute('data-channel-key'),b);
   await p.waitForFunction(({a,b,mode})=>{const u=document.querySelector('[data-testid=uplot-container]');return u?.dataset.plotChannelA===a&&u?.dataset.plotChannelB===b&&document.querySelector('[data-testid=floating-scope-dock]')?.dataset.scopeUnits===mode;},{a,b,mode});
   await settle(p);
   const x=await read(p);assert.deepEqual(x.s,pre.s);return x;};
 r.mixed=await choose('chargeQ','currentI','separate');r.mixed.original=await take(p,'01-true-charge-current-both-axis-values.png');
 const counts=(v,color)=>[...new Set(v.ink.filter(k=>k.ink===color).map(k=>Number(k.v.replace('−','-'))))].filter(n=>Number.isFinite(n)&&n!==0);
 r.mixed.nonzeroCharge=counts(r.mixed,'#38bdf8');r.mixed.nonzeroCurrent=counts(r.mixed,'#f472b6');
 assert.ok(r.mixed.nonzeroCharge.some(n=>n<0)&&r.mixed.nonzeroCharge.some(n=>n>0));assert.ok(r.mixed.nonzeroCurrent.some(n=>n<0)&&r.mixed.nonzeroCurrent.some(n=>n>0));
 r.shared=await choose('energyElectricJ','energyMagneticJ','shared');r.shared.original=await take(p,'02-unchanged-same-unit-joule-control.png');
 r.rev=await choose('currentI','chargeQ','separate');r.rev.original=await take(p,'03-independent-reversed-unit-axes.png');
 assert.ok(counts(r.rev,'#38bdf8').length>=2&&counts(r.rev,'#f472b6').length>=2);
 assert.deepEqual(r.errors,[]);r.status='PASS_SCOPED';
}catch(err){r.error=String(err.stack??err);process.exitCode=1;try{r.stopped=await take(p,'real-unmodified-stopped.png');r.stopState=await read(p);}catch{}}
finally{await browser?.close();await new Promise(x=>server?.close(x)??x());fs.writeFileSync(path.join(dir,'report.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify({status:r.status,error:r.error}));}
