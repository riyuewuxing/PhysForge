// Exact file-origin side-view extension. No network, injected state, image
// substitution or right-panel edit. Read the submitted frame and local controls.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {chromium} from 'playwright';

const allowed=["em-3d-magnetic-fields/finite-solenoid-3d","em-3d-magnetic-fields/uniform-parallel-only","em-3d-magnetic-fields/uniform-zero-field","em-3d-magnetic-fields/helmholtz-uniform-core-3d","em-3d-magnetic-fields/uniform-negative-charge","em-3d-magnetic-fields/finite-wire-reverse","em-3d-magnetic-fields/single-loop-biot-savart","em-3d-magnetic-fields/uniform-negative-field","em-3d-magnetic-fields/uniform-3d-helical-pitch"];
const {PF_HOST:host,PF_ART_SOURCE:source,PF_UI_PRODUCT:product,GITHUB_SHA:runner}=process.env;
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
assert.equal(host,'native');assert.equal(allowed.length,9);
const canonical=process.env.PF_SIDE_SHARDS==='1';
const root=canonical?'bound/products/':'native/products/';
const manifest=JSON.parse(fs.readFileSync(root+'native.json'));
if(canonical){
 const selected=JSON.parse(process.env.PF_KEYS);
 assert.equal(selected.length,new Set(selected).size);
 assert.deepEqual(manifest.rows.map(x=>x.model+'/'+x.preset).sort(),selected.slice().sort());
}
const receipt=canonical?{...manifest,rows:manifest.rows.filter(x=>x.model==='em-3d-magnetic-fields')}:manifest;
assert.equal(receipt.source,source);assert.equal(receipt.product,product);
assert.deepEqual(receipt.rows.map(x=>x.file).sort(),allowed.map(x=>x+'.html').sort());
const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,headless:true});
const report={host,source,product,runner,browser:browser.version(),rows:[]};
const save=()=>fs.writeFileSync('evidence/side.json',JSON.stringify(report,null,2)+'\n');
async function check(r){
 const f=root+r.file,raw=fs.readFileSync(f);
 assert.equal(r.bytes,raw.length);assert.equal(sha(raw),r.sha256);
 const log={key:r.preset,file:r.file,sha256:r.sha256,changes:[],events:[],images:[],status:'HOLD'};report.rows.push(log);
 const ctx=await browser.newContext({offline:true,serviceWorkers:'block',locale:'zh-CN',viewport:{width:1366,height:768},deviceScaleFactor:1});
 const p=await ctx.newPage();p.setDefaultTimeout(6400);
 const b=k=>p.getByTestId(k);
 const read=()=>b('sf-canvas').evaluate(c=>JSON.parse(c.dataset.magneticRendered));
 const button=b('direct-scalar-e10-side-initial'),shell=b('singlefile-shell');
 const settle=()=>p.evaluate(()=>document.fonts.ready.then(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok(1))))));
 p.on('request',q=>{if(/^https?:/.test(q.url()))log.events.push('outside-file');});
 p.on('pageerror',e=>log.events.push(e.message.slice(0,148)));
 const shot=async name=>{
   const file=r.preset+'-'+name+'.png',data=await p.screenshot({path:'evidence/'+file});
   log.images.push({file,bytes:data.length,sha256:sha(data)});
 };
 const near=(x,y)=>assert.ok(Number.isFinite(x)&&Math.abs(x-y)<2e-9*Math.max(1,Math.abs(x),Math.abs(y)),x+' ≠ '+y);
 const physics=o=>{
   const qm=o.qOverM*(o.geometryType==='uniform-helix'?1:1e6);
   assert.equal(o.fieldDefined,1);assert.equal(o.domainHalted,0);
   near(o.speed,Math.hypot(o.vx,o.vy,o.vz));
   near(o.ax,qm*(o.vy*o.bzT-o.vz*o.byT));near(o.ay,qm*(o.vz*o.bxT-o.vx*o.bzT));near(o.az,qm*(o.vx*o.byT-o.vy*o.bxT));
   near(o.ax*o.vx+o.ay*o.vy+o.az*o.vz,0);
 };
 try{
   await p.goto(pathToFileURL(path.resolve(f)).href,{waitUntil:'load',timeout:24000});await settle();
   assert.ok(await p.evaluate(()=>!navigator.onLine));
   assert.equal(await shell.getAttribute('data-model-id'),r.model);
   assert.equal(await shell.getAttribute('data-active-preset'),r.preset);
   await button.waitFor();log.initial=await read();physics(log.initial);assert.equal(log.initial.t,0);
   await p.getByRole('button',{name:'POE 遮罩',exact:true}).click();assert.ok(!(await button.isVisible()));
   await p.getByRole('button',{name:/点击揭晓观察/}).click();await button.waitFor();
   const values={qOverM:-1.1,vPerp:1.7,vParallel:.8};
   for(const [key,val] of Object.entries(values)){
     await button.click();const field=b('direct-scalar-value-'+key);await field.waitFor();
     const old=Number(await field.inputValue()),wanted=old===val?val-.1:val;
     if(key==='qOverM')await shot('editor');
     await field.fill(wanted.toFixed(1));await field.press('Enter');await settle();
     assert.equal(await button.getAttribute('aria-expanded'),'false');
     assert.equal(await button.evaluate(e=>e===document.activeElement),true);
     const state=await read();assert.equal(state.t,0);near(state[key],wanted);
     near(state.vx,state.vPerp);near(state.vz,state.vParallel);near(state.vy,0);physics(state);
     const panel=Number(await b('sf-param-'+key).inputValue());near(panel,wanted);
     assert.equal(await shell.getAttribute('data-active-preset'),'');
     log.changes.push({key,old,wanted,panel,state});
   }
   await shot('ready');const zero=await read();
   const label=await b('sf-magnetic-qm').innerText();near(parseFloat(label),zero.qOverM*(zero.geometryType==='uniform-helix'?1:1e6));
   await p.getByRole('button',{name:'单步',exact:true}).click();await settle();log.next=await read();
   assert.ok(log.next.t>0);assert.equal(await button.isVisible(),false);
   near(log.next.speed,zero.speed);physics(log.next);
   await p.getByRole('button',{name:'复位',exact:true}).click();await settle();await button.waitFor();
   const reset=await read();assert.equal(reset.t,0);near(reset.vx,zero.vx);near(reset.vz,zero.vz);
   await p.reload({waitUntil:'load'});await settle();await button.waitFor();
   assert.equal(await shell.getAttribute('data-active-preset'),r.preset);assert.deepEqual(await read(),log.initial);
   assert.deepEqual(log.events,[]);log.status='PASS';
 }catch(e){log.why=String(e.stack||e).slice(0,850);if(!p.isClosed())await shot('hold').catch(()=>{});}
 finally{save();await ctx.close();console.log(JSON.stringify([log.key,log.status,log.changes.length,log.why?.slice(0,180)]));}
}
try{for(const r of receipt.rows)await check(r);}finally{await browser.close();save();}
assert.equal(report.rows.filter(r=>r.status==='PASS').length,9);
