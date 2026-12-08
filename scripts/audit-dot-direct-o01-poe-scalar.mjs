import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';
const MODEL='optics-wave-interference',PRESET='grating-rational-missing',OUT='artifacts/dot-direct-o01-poe-scalar';
const source=process.env.GITHUB_SHA;assert.match(source||'',/^[a-f0-9]{40}$/);
const sha=b=>createHash('sha256').update(b).digest('hex');
const report={schema:'physforge.dot-direct.x01-scalar group-masked.v1',source,scope:'O01 authored classroom stock only. True generic POE mask protects the existing scalar group geometry and reveals it again on both hosts. No global wheel policy, formulas, already-proven plot/physics or hardware claim.',rows:[],status:'HOLD'};
await fs.mkdir(OUT,{recursive:true});const {origin,server}=await startDistServer(),browser=await launchBrowser();
for(const offline of [false,true]){
 const host=offline?'file':'web',id=offline?'sf-canvas':'simulation-canvas';
 const row={host,status:'HOLD',shots:[],errors:[]};report.rows.push(row);let p,ctx;
 try{
  ctx=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',offline});
  await ctx.route('**/*',route=>{const u=new URL(route.request().url());if(/^https?:$/.test(u.protocol)&&(offline||u.origin!==origin)){row.errors.push(u.href);return route.abort();}return route.continue();});
  p=await ctx.newPage();p.on('pageerror',e=>row.errors.push(String(e)));
  if(offline){
   const file=path.resolve('artifacts/direct-offline-html/o01-poe-scalar.html');const bin=await fs.readFile(file);row.html={path:file,sha256:sha(bin),bytes:bin.length};
   await p.goto(pathToFileURL(file).href,{waitUntil:'domcontentloaded'});assert.equal(new URL(p.url()).protocol,'file:');assert.equal(await p.evaluate(()=>navigator.onLine),false);
  }else{
   const url=new URL(origin);url.searchParams.set('model',MODEL);await p.goto(url.href,{waitUntil:'networkidle'});
   await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,MODEL);
   await selectPreset(p,PRESET,true);
  }
  const c=p.getByTestId(id);await c.waitFor({state:'visible'});
  const read=()=>c.evaluate(el=>({s:JSON.parse(el.dataset.waveOpticsRendered||'null'),v:JSON.parse(el.dataset.o01GratingViewport||'null'),r:el.getBoundingClientRect().toJSON()}));
  const base=await read();assert.equal(base.s.t,0);
  assert.equal(base.s.mode,'single-slit-grating');
  const group=p.getByTestId('direct-scalar-o01-grating-inputs');await group.waitFor({state:'visible'});
  const r=await group.boundingBox();assert.ok(r);
  const pt={x:r.x+r.width/2,y:r.y+r.height/2};
  const target=()=>p.evaluate(({x,y})=>!!document.elementFromPoint(x,y)?.closest('[data-testid=direct-scalar-o01-grating-inputs]'),pt);
  assert.equal(await target(),true);
  async function shot(k){const file=path.join(OUT,host+'-'+k+'.png'),buf=await p.screenshot({path:file,animations:'disabled'});row.shots.push({path:file,sha256:sha(buf)});}
  await shot('visible-scalar group');
  const mask=offline?p.getByRole('button',{name:'POE 遮罩',exact:true}):p.getByTestId('btn-poe-mask');
  if(!offline&&!await mask.isVisible())await p.getByTestId('btn-tools-menu').click();
  await mask.click();
  if(!offline&&await p.getByTestId('tools-menu').isVisible())await p.getByTestId('btn-tools-menu').click();
  const reveal=p.getByRole('button',{name:/点击揭晓观察|揭晓|取消遮罩/}).first();
  await reveal.waitFor({state:'visible'});
  await group.waitFor({state:'hidden'});assert.equal(await target(),false,'actual shield must remove the previous scalar hit');
  const initialMask=await read();assert.deepEqual(initialMask.s,base.s,'mask is visual only');
  const revealRect=await reveal.boundingBox();assert.ok(revealRect&&!((pt.x>=revealRect.x&&pt.x<=revealRect.x+revealRect.width)&&(pt.y>=revealRect.y&&pt.y<=revealRect.y+revealRect.height)),'masked drag begins outside reveal button');
  await p.mouse.move(pt.x,pt.y);await p.mouse.down();try{await p.mouse.move(pt.x+18,pt.y,{steps:3})}finally{await p.mouse.up();}
  assert.equal(await reveal.isVisible(),true);const masked=await read();assert.deepEqual(masked.s,base.s,'masked genuine drag cannot change scalar group or seeded physical readings');
  assert.deepEqual(masked.v,base.v,'masked scalar group gesture does not silently pan the model');await shot('masked-unchanged');
  await reveal.click();await reveal.waitFor({state:'hidden'});
  const restored=await read();assert.deepEqual(restored.s,base.s);await group.waitFor({state:'visible'});assert.equal(await target(),true);
  await group.click();const editor=p.getByTestId('direct-scalar-value-wavelengthNm');await editor.waitFor({state:'visible'});assert.equal(Number(await editor.inputValue()),500);
  await shot('restored-scalar group');assert.deepEqual(row.errors,[]);row.status='PASS_SCOPED_O01_MASKED_SCALAR';
 }catch(e){row.failure=String(e?.stack||e);if(p)try{const file=path.join(OUT,host+'-HOLD.png'),buf=await p.screenshot({path:file});row.shots.push({path:file,sha256:sha(buf)});}catch{}}
 finally{if(ctx)await ctx.close().catch(()=>{});}
}
await browser.close();await new Promise(resolve=>server.close(resolve));
report.status=report.rows.length===2&&report.rows.every(r=>r.status.startsWith('PASS'))?'PASS_SCOPED_O01_MASKED_SCALAR_BOTH':'HOLD';
const raw=JSON.stringify(report,null,2)+'\n';await fs.writeFile(path.join(OUT,'report.json'),raw);await fs.writeFile(path.join(OUT,'report.sha256'),sha(Buffer.from(raw))+'  report.json\n');console.log(raw);if(report.status==='HOLD')process.exitCode=1;
