import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const source=process.env.GITHUB_SHA,model='wave-vibration-coupling',preset='interference-in-phase',out=path.resolve('artifacts/astra-a-w01-finite');
assert.match(source||'',/^[0-9a-f]{40}$/);fs.mkdirSync(out,{recursive:true});
const html=path.join(out,preset+'.html'),sha=b=>createHash('sha256').update(b).digest('hex');
execFileSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',model,'--preset',preset,'--out',html],{stdio:'inherit',timeout:180000});
const bytes=fs.readFileSync(html);assert.ok(bytes.length<2500000);
const report={source,scope:'One real two-dimensional measurement probe, both origins. Finite browser drag, correct readout and closure. NaN/Infinity are tested only at the owned unit boundary, not fabricated native events.',model,preset,html:{bytes:bytes.length,sha256:sha(bytes)},rows:[]};
const near=(a,b,l)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<1e-7,l+': '+a+' vs '+b);
const browser=await launchBrowser(),site=await startDistServer();
try {for(const file of [false,true]){
 const host=file?'file':'web',id=file?'sf-canvas':'simulation-canvas',ctx=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,offline:file,locale:'zh-CN',serviceWorkers:'block'});
 const p=await ctx.newPage(),can=p.getByTestId(id),row={host,status:'HOLD',images:[],errors:[],stages:[],actions:[]};report.rows.push(row);p.setDefaultTimeout(9000);
 p.on('pageerror',e=>row.errors.push(String(e)));p.on('request',q=>{if(/^https?:/.test(q.url())&&(file||!q.url().startsWith(site.origin+'/')))row.errors.push(q.url());});
 const read=()=>can.evaluate(c=>({s:JSON.parse(c.dataset.waveRendered),v:JSON.parse(c.dataset.waveView),r:c.getBoundingClientRect().toJSON()}));
 const screen=({v,r},x,y)=>({x:r.left+(.45*v.width+v.offsetX+x*.24*Math.min(v.width,v.height)*v.scale)*r.width/v.width,y:r.top+(.5*v.height+v.offsetY-y*.24*Math.min(v.width,v.height)*v.scale)*r.height/v.height});
 const shot=async phase=>{const name=host+'-'+phase+'.png',b=await p.screenshot({path:path.join(out,name),animations:'disabled'});row.images.push({name,bytes:b.length,sha256:sha(b)});};
 async function state(x,y,tag){
  await p.waitForFunction(({id,x,y})=>{const s=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.waveRendered||'null');return s?.mode==='interference'&&s.t===0&&Math.abs(s.probeX-x)<1e-8&&Math.abs(s.receiverY-y)<1e-8;},{id,x,y},{timeout:9000});
  const q=await read(),s=q.s;assert.equal(s.phaseDiffDeg,0);assert.equal(s.causalFront,false);assert.equal(s.activeCount,2);
  for(const [k,v] of Object.entries({amplitude:.5,sourceSeparation:3.6,wavelength:1.2,frequency:1.5,waveSpeed:1.8}))near(s[k],v,k);
  const r1=Math.hypot(x+1.8,y),r2=Math.hypot(x-1.8,y),k=2*Math.PI/1.2,delta=r2-r1;
  near(s.r1,r1,tag+' r1');near(s.r2,r2,tag+' r2');near(s.signedPathDifference,delta,tag+' signed r2-r1');
  near(s.analyticalAmplitude,Math.abs(Math.cos(k*delta/2)),tag+' envelope');near(s.probeY,.5*(Math.sin(-k*r1)+Math.sin(-k*r2)),tag+' displayed displacement, not detector height');
  row.stages.push({tag,x:s.probeX,y:s.receiverY,t:s.t,r1:s.r1,r2:s.r2,delta:s.signedPathDifference,waveY:s.probeY,envelope:s.analyticalAmplitude,lambda:s.wavelength,Hz:s.frequency,A:s.amplitude});
  return q;
 }
 async function drag(q,x,y){
  const a=screen(q,q.s.probeX,q.s.receiverY),b=screen(q,x,y);
  assert.equal(await p.evaluate(pt=>document.elementFromPoint(pt.x,pt.y)?.getAttribute('data-testid'),a),id,'uncovered genuine probe');
  await p.mouse.move(a.x,a.y);await p.waitForFunction(id=>getComputedStyle(document.querySelector('[data-testid="'+id+'"]')).cursor==='pointer',id,{timeout:6000});await p.mouse.down();
  try {await p.mouse.move(b.x,b.y,{steps:10});}finally{await p.mouse.up();}
  row.actions.push({from:a,to:b}); 
 }
 try{
  await p.goto(file?pathToFileURL(html).href:site.origin+'/PhysForge/?model='+model+'&preset='+preset,{waitUntil:'domcontentloaded'});if(file){assert.equal(new URL(p.url()).protocol,'file:');const panel=p.getByTestId('sf-parameter-panel');if(await panel.isVisible())await p.getByTestId('sf-toggle-parameters').click();}
  else{await p.waitForFunction(m=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===m,model);const open=p.getByTestId('btn-close-parameter-panel');if(await open.isVisible())await open.click();}
  await can.waitFor({state:'visible'});const q=await state(0,1.4,'authored');await shot('initial');
  await can.evaluate(c=>{window.__waveAEvents=[];for(const t of ['pointerdown','pointerup','gotpointercapture','lostpointercapture'])document.addEventListener(t,e=>window.__waveAEvents.push({type:t,id:e.pointerId,trusted:e.isTrusted,canvas:e.target===c}),true)});
  await drag(q,.4,1.1);const q2=await state(.4,1.1,'measured-offset');await shot('offset');
  await drag(q2,0,1.4);await state(0,1.4,'returned');await shot('restored');
  const e=await p.evaluate(()=>window.__waveAEvents);row.events=e;const d=e.filter(e=>e.type==='pointerdown'&&e.trusted&&e.canvas);
  assert.equal(d.length,2,'two native grips');assert.equal(e.filter(e=>e.type==='gotpointercapture'&&e.trusted&&e.canvas).length,2,'two captures');assert.equal(e.filter(e=>e.type==='pointerup'&&e.trusted&&e.canvas).length,2);assert.equal(e.filter(e=>e.type==='lostpointercapture'&&e.trusted&&e.canvas).length,2);
  assert.deepEqual(row.errors,[]);row.status='PASS';
 }catch(e){row.error=String(e.stack||e);try{await shot('hold')}catch{}}
 finally{await ctx.close();}
}}finally{report.status=report.rows.length===2&&report.rows.every(r=>r.status==='PASS')?'PASS_SCOPED':'HOLD';fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));await browser.close();await new Promise(r=>site.server.close(r));if(report.status==='HOLD')process.exitCode=1;}
