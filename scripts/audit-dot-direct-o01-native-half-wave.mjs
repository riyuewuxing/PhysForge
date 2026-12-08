import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';
const MODEL='optics-wave-interference',PRESET='wedge-zero-angle',OUT='artifacts/dot-direct-o01-native-half-wave';
const source=process.env.GITHUB_SHA;assert.match(source||'',/^[a-f0-9]{40}$/);
const sha=b=>createHash('sha256').update(b).digest('hex');
const report={schema:'physforge.dot-direct.o01.exact-contact-phase.v1',source,scope:'Only native checkbox dark/bright switching in the authored zero-angle contact stock in two environments. Prior wavelength, camera, and apparatus evidence not replayed.',rows:[],status:'HOLD'};
await fs.mkdir(OUT,{recursive:true});
const {origin,server}=await startDistServer(),browser=await launchBrowser();
for(const offline of [false,true]){
 const host=offline?'file':'web',id=offline?'sf-canvas':'simulation-canvas';const row={host,status:'HOLD',shots:[],errors:[]};report.rows.push(row);let ctx,p;
 try{
  ctx=await browser.newContext({viewport:{width:1280,height:800},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',offline});
  await ctx.route('**/*',route=>{const u=new URL(route.request().url());if(/^https?:$/.test(u.protocol)&&(offline||u.origin!==origin)){row.errors.push(u.href);return route.abort();}return route.continue();});
  p=await ctx.newPage();p.on('pageerror',e=>row.errors.push(String(e)));
  if(offline){
   const file=path.resolve('artifacts/direct-offline-html/o01-continuous-contact.html');const bin=await fs.readFile(file);row.html={path:file,sha256:sha(bin),bytes:bin.length};
   await p.goto(pathToFileURL(file).href,{waitUntil:'domcontentloaded'});assert.equal(new URL(p.url()).protocol,'file:');assert.equal(await p.evaluate(()=>navigator.onLine),false);
  }else{
   const url=new URL(origin);url.searchParams.set('model',MODEL);await p.goto(url.href,{waitUntil:'networkidle'});
   await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,MODEL);
   await selectPreset(p,PRESET,true);
  }
  const c=p.getByTestId(id);await c.waitFor({state:'visible'});
  const input=p.getByRole('checkbox',{name:'两反射束相对相移 π',exact:true});
  if(!offline&&!await input.isVisible()){
   const details=p.getByTestId('right-control-panel').locator('summary').filter({hasText:'更多参数与图层'});
   await details.waitFor({state:'visible'});if(!await details.evaluate(el=>el.parentElement?.open===true))await details.click();
  }
  await input.waitFor({state:'visible'});
  await input.evaluate(el=>{
   window.__o01PhaseEvents=[];
   el.addEventListener('change',e=>window.__o01PhaseEvents.push({trusted:e.isTrusted,checked:el.checked}));
  });
  async function read(){return c.evaluate(el=>({s:JSON.parse(el.dataset.waveOpticsRendered||'null'),raw:el.toDataURL('image/png')}));}
  async function shot(k){const file=path.join(OUT,host+'-'+k+'.png'),b=await p.screenshot({path:file,animations:'disabled'});row.shots.push({path:file,sha256:sha(b)});}
  async function observe(want){
   await p.waitForFunction(({id,want})=>{
    const q=JSON.parse(document.querySelector('[data-testid='+id+']')?.dataset.waveOpticsRendered||'null');
    return q?.halfWaveLoss===want&&q.wedgeAngleDeg===0&&q.t===0&&q.outerTime===0&&q.centerIntensity===(want?0:1);
   },{id,want});
   assert.equal(await input.isChecked(),want);
   const q=await read();
   assert.equal(q.s.mode,'thin-film-wedge');assert.equal(q.s.defectMode,'flat');
   assert.equal(q.s.wavelengthNm,589);assert.equal(q.s.refractiveIndexN2,1);
   const phase=want?Math.PI:0;assert.ok(Math.abs(q.s.centerIntensity-Math.cos(phase/2)**2)<1e-9,'independent contact reflectance');
   assert.ok(!Number.isFinite(q.s.wedgeSpacingMm),'parallel contact does not have a finite fringe period');
   return q;
  }
  const base=await observe(true);await shot('contact-dark');
  await input.focus();await p.keyboard.press('Space');
  const bright=await observe(false);assert.notEqual(sha(base.raw),sha(bright.raw),'actual painted bright-field differs');await shot('contact-bright');
  await input.focus();await p.keyboard.press('Space');
  const restore=await observe(true);assert.deepEqual(restore.s,base.s);assert.equal(sha(restore.raw),sha(base.raw));await shot('contact-restored-dark');
  const events=await p.evaluate(()=>window.__o01PhaseEvents);assert.deepEqual(events,[{trusted:true,checked:false},{trusted:true,checked:true}]);
  row.actual={dark:base.s,bright:bright.s,restore:restore.s,canvas:[sha(base.raw),sha(bright.raw),sha(restore.raw)],events};
  assert.deepEqual(row.errors,[]);row.status='PASS_SCOPED_O01_NATIVE_CONTACT_PHASE';
 }catch(e){row.failure=String(e?.stack||e);if(p)try{await (async()=>{const file=path.join(OUT,host+'-HOLD.png'),b=await p.screenshot({path:file});row.shots.push({path:file,sha256:sha(b)});})();}catch{}}
 finally{if(ctx)await ctx.close().catch(()=>{});}
}
await browser.close();await new Promise(resolve=>server.close(resolve));report.status=report.rows.length===2&&report.rows.every(r=>r.status.startsWith('PASS'))?'PASS_SCOPED_O01_NATIVE_CONTACT_PHASE_BOTH':'HOLD';
const raw=JSON.stringify(report,null,2)+'\n';await fs.writeFile(path.join(OUT,'report.json'),raw);await fs.writeFile(path.join(OUT,'report.sha256'),sha(Buffer.from(raw))+'  report.json\n');console.log(raw);if(report.status==='HOLD')process.exitCode=1;
