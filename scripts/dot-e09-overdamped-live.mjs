import fs from 'node:fs';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {startDistServer,launchBrowser} from './visual-audit.mjs';
const out='artifacts/v4-e09-overdamped-live',r={source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),errors:[]};
fs.mkdirSync(out,{recursive:true});let b,sv;
try{
 sv=await startDistServer();b=await launchBrowser();
 const c=await b.newContext({viewport:{width:1280,height:720},locale:'zh-CN',deviceScaleFactor:1}),p=await c.newPage(),id=k=>p.getByTestId(k);
 p.on('pageerror',e=>r.errors.push(e.message));await p.goto(sv.origin+'/PhysForge/?model=em-lc-rlc-oscillation');await id('preset-select').selectOption('rlc-overdamped-decay');
 const scope=id('btn-expand-oscilloscope');if(await scope.isVisible())await scope.click();
 const v=id('btn-toggle-formula-values');if(await v.getAttribute('aria-pressed')!=='true')await v.click();
 const play=id('topbar-transport').getByTestId('btn-play-pause');await p.evaluate(()=>document.fonts.ready);await play.click();
 const rows=await p.evaluate(()=>new Promise((yes,no)=>{
  const q=k=>document.querySelector('[data-testid="'+k+'"]'),rd=k=>parseFloat(q('lc-'+k)?.textContent??'');
  const rows=[];let last=-1,ttl=performance.now()+6500;
  function raf(ms){
   const s=JSON.parse(q('simulation-canvas')?.dataset.lcRendered??'null');
   if(s&&s.t>last){last=s.t;rows.push({s,dom:Number(q('lc-readouts')?.dataset.sampleTime),plot:Number(q('uplot-container')?.dataset.lastSampleT),
      values:[rd('chargeQ'),rd('currentI'),rd('energyElectricJ'),rd('energyMagneticJ'),rd('jouleHeatJ')]});}
   if(last>=1.18)yes(rows);else if(ms>ttl)no(new Error('true active free decay did not reach the requested time'));else requestAnimationFrame(raf);
  }requestAnimationFrame(raf);
 }));
 await play.click();await p.evaluate(async()=>{await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
 fs.writeFileSync(out+'/actual-e09-live-samples.json',JSON.stringify(rows));
 const slow=-6+Math.sqrt(20),fast=-6-Math.sqrt(20),A=-.5*fast/(slow-fast),B=.5-A;let math=0,roundedMisses=0,lastHeat=-1;
 for(const a of rows){
  const s=a.s;
  const q=A*Math.exp(slow*s.t)+B*Math.exp(fast*s.t),i=A*slow*Math.exp(slow*s.t)+B*fast*Math.exp(fast*s.t);
  assert.ok(s.chargeQ>0&&s.currentI<=1e-12&&s.uDriveV===0&&s.sourceWorkJ===0);
  math=Math.max(math,Math.abs(q-s.chargeQ),Math.abs(i-s.currentI));
  const bu=[s.chargeQ,s.currentI,s.energyElectricJ,s.energyMagneticJ,s.jouleHeatJ];
  if(a.values.some((v,i)=>!Number.isFinite(v)||Math.abs(v-bu[i])>.000501))roundedMisses++;
  assert.ok(s.jouleHeatJ>=lastHeat&&Math.abs(s.energyElectricJ+s.energyMagneticJ+s.jouleHeatJ-.5)<1e-7);lastHeat=s.jouleHeatJ;
 }
 r.live={n:rows.length,range:[rows[0].s.t,rows.at(-1).s.t],math,roundedMisses,domLag:Math.max(...rows.map(x=>Math.abs(x.s.t-x.dom))),chartLag:Math.max(...rows.map(x=>Math.abs(x.s.t-x.plot)))};
 const png=await p.screenshot({path:out+'/01-current-real-workbench-held.png'});r.png=createHash('sha256').update(png).digest('hex');
 assert.ok(rows.length>55&&math<1e-8&&roundedMisses===0&&r.live.domLag<1e-8&&r.live.chartLag<1e-8);assert.deepEqual(r.errors,[]);
}catch(e){r.fail=String(e.stack??e);process.exitCode=1;}
finally{await b?.close();if(sv)await new Promise(r=>sv.server.close(r));fs.writeFileSync(out+'/report.json',JSON.stringify(r,null,2));}
