import fs from 'node:fs';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {startDistServer,launchBrowser} from './visual-audit.mjs';
const folder='artifacts/v4-m02-fixed-rod-full-scan';
const r={head:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),errors:[],photos:[]};
const sha=b=>createHash('sha256').update(b).digest('hex');
fs.mkdirSync(folder,{recursive:true});let sv,b;
try{
 sv=await startDistServer();b=await launchBrowser();
 const c=await b.newContext({viewport:{width:1280,height:720},locale:'zh-CN',deviceScaleFactor:1});
 const p=await c.newPage(),cdp=await c.newCDPSession(p);p.on('pageerror',e=>r.errors.push(e.message));
 const by=x=>p.getByTestId(x),top=by('topbar-transport'),play=top.getByTestId('btn-play-pause');
 await p.goto(sv.origin+'/PhysForge/?model=mech-dynamic-equilibrium');await by('preset-select').selectOption('fixed-rod-support-moment');await p.evaluate(()=>document.fonts.ready);
 if(await by('btn-expand-oscilloscope').isVisible())await by('btn-expand-oscilloscope').click();
 const enable=by('btn-toggle-formula-values');if(await enable.getAttribute('aria-pressed')!=='true')await enable.click();
 const shot=async(n)=>{const f=n+'.png',b=await p.screenshot({path:folder+'/'+f});r.photos.push([f,sha(b)]);};
 await shot('01-current-sweep-before-play');r.record=[];
 cdp.on('Page.screencastFrame',async ({sessionId,data,metadata})=>{
  await cdp.send('Page.screencastFrameAck',{sessionId}).catch(()=>{});
  const b=Buffer.from(data,'base64'),f='frame-'+String(r.record.length+1).padStart(3,'0')+'.jpg';
  fs.writeFileSync(folder+'/'+f,b);r.record.push({f,sha256:sha(b),epoch:metadata.timestamp});
 });
 await cdp.send('Page.startScreencast',{format:'jpeg',quality:87,maxWidth:1280,maxHeight:720,everyNthFrame:3});
 await play.click();
 const rows=await p.evaluate(()=>new Promise((ok,no)=>{
   const out=[],q=k=>document.querySelector('[data-testid="'+k+'"]'),R=k=>parseFloat(q('equilibrium-'+k)?.textContent??'');
   let prev=-1,dl=performance.now()+13500;
   function raf(ms){
    const s=JSON.parse(q('simulation-canvas')?.dataset.equilibriumRendered??'null');
    if(s&&s.t>prev){prev=s.t;out.push({ms,s,angle:R('angleDeg'),N:R('force1'),F:R('force2'),M:R('supportMomentNm'),dom:Number(q('equilibrium-readouts')?.dataset.sampleTime),chart:Number(q('uplot-container')?.dataset.lastSampleT)});}
    if(prev>=7.02)ok(out);else if(ms>dl)no(new Error('trusted sweep did not reach high-angle return'));else requestAnimationFrame(raf);
   }requestAnimationFrame(raf);
 }));
 await cdp.send('Page.stopScreencast');await play.click();await shot('02-current-sweep-returned-from-high-and-low');
 fs.writeFileSync(folder+'/actual-sweep-frames.json',JSON.stringify(rows));r.sweep={n:rows.length,range:[rows[0].s.t,rows.at(-1).s.t]};
 const errors=[0,0,0],rad=Math.PI/180;let high=null,low=null;
 for(const x of rows){
  const {s}=x,angle=60+90*Math.sin(.9*s.t),p=angle*rad,rx=8*Math.cos(p),ry=19.6-8*Math.sin(p);
  const M=1.2*(Math.cos(Math.PI/6)*ry-Math.sin(Math.PI/6)*rx);
  errors[0]=Math.max(errors[0],Math.abs(s.angleDeg-angle));errors[1]=Math.max(errors[1],Math.abs(s.force1-Math.hypot(rx,ry)),Math.abs(s.reactionXN-rx),Math.abs(s.reactionYN-ry));errors[2]=Math.max(errors[2],Math.abs(s.force2-8),Math.abs(s.supportMomentNm-M));
  assert.equal(s.solutionDefined,1);
  if(!high||s.angleDeg>high.angleDeg)high=s;if(!low||s.angleDeg<low.angleDeg)low=s;
 }
 r.sweep={...r.sweep,errors,high,low,domLag:Math.max(...rows.map(o=>Math.abs(o.s.t-o.dom))),
  plotLag:Math.max(...rows.map(o=>Math.abs(o.s.t-o.chart))),
  mismatchedRoundedDisplays:rows.filter(o=>!Number.isFinite(o.angle)||Math.abs(o.angle-o.s.angleDeg)>.000501||Math.abs(o.N-o.s.force1)>.000501||Math.abs(o.F-o.s.force2)>.000501||Math.abs(o.M-o.s.supportMomentNm)>.000501).length};
 assert.ok(rows.length>180&&high.angleDeg>149.9&&low.angleDeg<-29.9&&high.t<low.t&&low.t<rows.at(-1).s.t&&errors.every(e=>e<1e-8));assert.ok(new Set(r.record.map(x=>x.sha256)).size>=55);assert.deepEqual(r.errors,[]);
 r.status='ACTUAL_QUASISTATIC_SWEEP_PROVEN_NOT_HARDWARE';
}catch(e){r.fail=String(e.stack??e);process.exitCode=1;}
finally{await b?.close();if(sv)await new Promise(r=>sv.server.close(r));fs.writeFileSync(folder+'/report.json',JSON.stringify(r,null,2));}
