import fs from 'node:fs';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {startDistServer,launchBrowser} from './visual-audit.mjs';
const folder='artifacts/v4-m02-triangle-live';
const r={head:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),errors:[],photos:[]};
const sha=b=>createHash('sha256').update(b).digest('hex');
fs.mkdirSync(folder,{recursive:true});let sv,b;
try{
 sv=await startDistServer();b=await launchBrowser();
 const c=await b.newContext({viewport:{width:1280,height:720},locale:'zh-CN',deviceScaleFactor:1});
 const p=await c.newPage();p.on('pageerror',e=>r.errors.push(e.message));
 const by=x=>p.getByTestId(x),top=by('topbar-transport'),play=top.getByTestId('btn-play-pause');
 await p.goto(sv.origin+'/PhysForge/?model=mech-dynamic-equilibrium');await by('preset-select').selectOption('similar-triangle-support');await p.evaluate(()=>document.fonts.ready);
 if(await by('btn-expand-oscilloscope').isVisible())await by('btn-expand-oscilloscope').click();
 const enable=by('btn-toggle-formula-values');if(await enable.getAttribute('aria-pressed')!=='true')await enable.click();
 const shot=async(n)=>{const f=n+'.png',b=await p.screenshot({path:folder+'/'+f});r.photos.push([f,sha(b)]);};
 await shot('01-current-sweep-before-play');await play.click();
 const rows=await p.evaluate(()=>new Promise((ok,no)=>{
   const out=[],q=k=>document.querySelector('[data-testid="'+k+'"]'),R=k=>parseFloat(q('equilibrium-'+k)?.textContent??'');
   let prev=-1,dl=performance.now()+7500;
   function raf(ms){
    const s=JSON.parse(q('simulation-canvas')?.dataset.equilibriumRendered??'null');
    if(s&&s.t>prev){prev=s.t;out.push({ms,s,angle:R('angleDeg'),N:R('force1'),F:R('force2'),dom:Number(q('equilibrium-readouts')?.dataset.sampleTime),chart:Number(q('uplot-container')?.dataset.lastSampleT)});}
    if(prev>=2.35)ok(out);else if(ms>dl)no(new Error('trusted sweep did not reach high-angle return'));else requestAnimationFrame(raf);
   }requestAnimationFrame(raf);
 }));
 await play.click();await shot('02-current-sweep-real-high-angle');
 fs.writeFileSync(folder+'/actual-sweep-frames.json',JSON.stringify(rows));r.sweep={n:rows.length,range:[rows[0].s.t,rows.at(-1).s.t]};
 const errors=[0,0,0],rad=Math.PI/180;let high=null;
 for(const x of rows){
  const {s}=x,angle=42.5+32.5*Math.sin(.9*s.t+Math.asin((30-42.5)/32.5));
  const p=angle*rad,N=19.6/Math.cos(p),F=19.6*Math.tan(p);
  errors[0]=Math.max(errors[0],Math.abs(s.angleDeg-angle));errors[1]=Math.max(errors[1],Math.abs(s.force1-N));errors[2]=Math.max(errors[2],Math.abs(s.force2-F));
  assert.equal(s.solutionDefined,1);
  if(!high||s.angleDeg>high.angleDeg)high=s;
 }
 r.sweep={...r.sweep,errors,high,domLag:Math.max(...rows.map(o=>Math.abs(o.s.t-o.dom))),
  plotLag:Math.max(...rows.map(o=>Math.abs(o.s.t-o.chart))),
  mismatchedRoundedDisplays:rows.filter(o=>!Number.isFinite(o.angle)||Math.abs(o.angle-o.s.angleDeg)>.000501||Math.abs(o.N-o.s.force1)>.000501||Math.abs(o.F-o.s.force2)>.000501).length};
 assert.ok(rows.length>75&&high.angleDeg>74.9&&errors.every(e=>e<1e-8));assert.ok(r.sweep.domLag<1e-8&&r.sweep.plotLag<1e-8&&r.sweep.mismatchedRoundedDisplays===0);assert.deepEqual(r.errors,[]);
 r.status='ACTUAL_QUASISTATIC_SWEEP_PROVEN_NOT_HARDWARE';
}catch(e){r.fail=String(e.stack??e);process.exitCode=1;}
finally{await b?.close();if(sv)await new Promise(r=>sv.server.close(r));fs.writeFileSync(folder+'/report.json',JSON.stringify(r,null,2));}
