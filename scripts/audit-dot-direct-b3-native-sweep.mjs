import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const MODEL='builder-optics-ray',PRESET='parallel-glass-slab',MODE='parallel-slab';
const OUT='artifacts/dot-direct-b3-native-sweep',H='artifacts/direct-offline-html/b3-sweep.html';
const SHA=b=>createHash('sha256').update(b).digest('hex');
const WEB_ONLY=process.argv.includes('--web-only');
const report={scope:'Only genuine B3 animation checkbox/medium layer and simple independent classroom slab optics. Existing geometry, mode and camera scopes reused.',source:process.env.GITHUB_SHA,rows:[],html:WEB_ONLY?{reusedFrom:[48136452559,16201394951],scope:'actual disconnected host sweep and medium both passed; not replayed'}:{path:H,sha256:SHA(await fs.readFile(H))},status:'HOLD'};
assert.match(report.source,/^[a-f0-9]{40}$/);await fs.mkdir(OUT,{recursive:true});
const dist='apps/web/dist',manifest=JSON.parse(await fs.readFile(path.join(dist,'t02-build-provenance.json')));
async function walk(d){const out=[];for(const e of (await fs.readdir(d,{withFileTypes:true})).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0)){const f=path.join(d,e.name),rel=path.relative(dist,f);if(e.isDirectory())out.push(...await walk(f));else if(rel!=='t02-build-provenance.json')out.push([rel,SHA(await fs.readFile(f))]);}return out;}
assert.equal(manifest.source,report.source);assert.equal(manifest.indexSha256,SHA(await fs.readFile(path.join(dist,'index.html'))));assert.equal(manifest.distSha256,SHA(Buffer.from(JSON.stringify(await walk(dist)))));report.build=manifest;
const by=(p,k)=>p.getByTestId(k);
const near=(a,b,t,l)=>assert.ok(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=t,l+': '+a+' vs '+b);
const browser=await launchBrowser(),server=await startDistServer();
async function evidence(host){
 const row={host,status:'HOLD',steps:[],shots:[],errors:[]};report.rows.push(row);
 const file=host==='file',id=file?'sf-canvas':'simulation-canvas';let c,p;
 try{
  c=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,offline:file,serviceWorkers:'block',locale:'zh-CN'});
  await c.route('**/*',route=>{const u=new URL(route.request().url());if(/^https?:$/.test(u.protocol)&&(file||u.origin!==server.origin)){row.errors.push(u.href);return route.abort();}return route.continue();});
  p=await c.newPage();p.on('pageerror',e=>row.errors.push(String(e)));p.on('console',m=>{if(m.type()==='error')row.errors.push(m.text())});
  await p.goto(file?pathToFileURL(path.resolve(H)).href:server.origin+'/PhysForge/?model='+MODEL,{waitUntil:'domcontentloaded'});
  if(file){assert.equal(new URL(p.url()).protocol,'file:');if(await by(p,'sf-parameter-panel').isVisible())await by(p,'sf-toggle-parameters').click();}
  else{await p.waitForFunction(m=>document.querySelector('[data-testid="app-shell"]')?.getAttribute('data-model-id')===m,MODEL);await by(p,'preset-select').selectOption(PRESET);}
  const canvas=by(p,id);await canvas.waitFor({state:'visible'});
  const get=()=>canvas.evaluate(e=>JSON.parse(e.dataset.b3Rendered||'null'));
  const hold=()=>p.waitForFunction(id=>{try{const r=JSON.parse(document.querySelector('[data-testid="'+id+'"]').dataset.b3Rendered);return r.mode==='parallel-slab'&&r.t===0;}catch{return false;}},id);
  await hold();const init=await get();assert.equal(init.mode,MODE);assert.ok(Number.isFinite(init.incidentAngleDeg));
  const finalGroup=by(p,'direct-scalar-slab');
  const expected=u=>42.5+37.5*Math.sin(Math.asin(Math.max(-1,Math.min(1,(init.incidentAngleDeg-42.5)/37.5)))+.65*u);
  const play=file?p.getByRole('button',{name:'运行',exact:true}):by(p,'btn-play-pause');
  const pause=file?p.getByRole('button',{name:'暂停',exact:true}):by(p,'btn-play-pause');
  const reset=file?p.getByRole('button',{name:'复位',exact:true}):by(p,'btn-reset');
  async function snap(x){const f=path.join(OUT,host+'-'+x+'.png'),bytes=await p.screenshot({path:f});row.shots.push({path:f,sha256:SHA(bytes)});}
  async function sweep(on){
   await finalGroup.waitFor({state:'visible'});
   if(!(await by(p,'direct-scalar-value-animateSweep').isVisible()))await finalGroup.click();
   const x=by(p,'direct-scalar-value-animateSweep');await x.waitFor({state:'visible'});
   assert.notEqual(await x.isChecked(),on,'fresh native checkbox before user changes it');
   await x.evaluate(el=>{window.__b3Sweep=[];el.addEventListener('change',e=>window.__b3Sweep.push({value:e.target.checked,trusted:e.isTrusted}));});
   await x.click();const events=await p.evaluate(()=>window.__b3Sweep);assert.deepEqual(events,[{value:on,trusted:true}]);
   await x.locator('xpath=ancestor::form').locator('button[type="submit"]').click();
   await hold();assert.deepEqual(await get(),init,'mode toggle alone does not perturb t=0 optical observations');
   await play.click();
   await p.waitForFunction(id=>{try{return JSON.parse(document.querySelector('[data-testid="'+id+'"]').dataset.b3Rendered).t>=.42;}catch{return false;}},id,{timeout:10000});
   assert.equal(await finalGroup.count(),0,'local initial-only editor is not present during true play');
   const samples=[];for(let i=0;i<3;i++){const f=await get();samples.push(f);await p.waitForTimeout(110);}
   await pause.click();
   const parked=await get();
   for(const {t,incidentAngleDeg} of samples){
    near(incidentAngleDeg,on?expected(t):init.incidentAngleDeg,1e-8,host+' independent swept or frozen incident angle');
   }
   assert.ok(samples.at(-1).t>samples[0].t,'real chronological samples');
   if(on)assert.ok(samples.at(-1).incidentAngleDeg-samples[0].incidentAngleDeg>.5,'actual continuing sweep, not a static frame');
   assert.ok(parked.t>=samples.at(-1).t);row.steps.push({on,events,samples,parked});await snap(on?'actual-sweep-paused':'actual-fixed-paused');
   await reset.click();await hold();assert.deepEqual(await get(),init,'physical reset returns identical authored initial geometry');
  }
  await sweep(true);await sweep(false);
  // Real, model-specific layer and its group both enforce visibility at a previously painted slab.
  if(file){if(!await by(p,'sf-parameter-panel').isVisible())await by(p,'sf-toggle-parameters').click();}
  else if(!await by(p,'right-control-panel').isVisible())await by(p,'btn-tools-parameter-panel').click();
  const layer=file?by(p,'sf-layer-medium'):by(p,'right-control-panel').locator('label').filter({hasText:'光学介质与几何轮廓'}).locator('input[type="checkbox"]');
  if(!file&&!await layer.isVisible()){
   const details=by(p,'right-control-panel').locator('summary').filter({hasText:'更多参数与图层'});
   if(await details.count()===1&&await details.locator('xpath=..').getAttribute('open')===null)await details.click();
  }
  await layer.waitFor({state:'visible'});assert.equal(await layer.isChecked(),true);
  await layer.click();await finalGroup.waitFor({state:'hidden'});assert.equal(await layer.isChecked(),false);
  assert.deepEqual(await get(),init,'hidden medium does not change optics');
  await layer.click();await finalGroup.waitFor({state:'visible'});assert.equal(await layer.isChecked(),true);
  assert.deepEqual(await get(),init,'restoring medium preserves optics');
  row.steps.push({mediumHiddenAndRestored:true});await snap('medium-restored');
  assert.deepEqual(row.errors,[]);row.status='PASS_SCOPED_B3_NATIVE_SWEEP_AND_LAYER';
 }catch(e){row.failure=String(e?.stack||e);}
 finally{if(c)await c.close();}
}
try{await Promise.all(WEB_ONLY?[evidence('web')]:[evidence('web'),evidence('file')]);}finally{await browser.close();await new Promise(r=>server.server.close(r));}
report.status=report.rows.length===(WEB_ONLY?1:2)&&report.rows.every(r=>r.status.startsWith('PASS'))?(WEB_ONLY?'PASS_SCOPED_B3_NATIVE_SWEEP_AND_LAYER_WEB_ONLY':'PASS_SCOPED_B3_NATIVE_SWEEP_AND_LAYER_BOTH'):'HOLD';
const out=JSON.stringify(report,null,2)+'\n';await fs.writeFile(path.join(OUT,'report.json'),out);await fs.writeFile(path.join(OUT,'report.sha256'),SHA(Buffer.from(out))+'  report.json\n');
console.log(JSON.stringify({status:report.status,rows:report.rows.map(r=>[r.host,r.status,r.failure])}));if(report.status==='HOLD')process.exitCode=1;
