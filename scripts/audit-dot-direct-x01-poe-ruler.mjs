import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';
const MODEL='exp-mechanics-error-lab',PRESET='af-under-compensated-f-intercept',OUT='artifacts/dot-direct-x01-poe-ruler';
const source=process.env.GITHUB_SHA;assert.match(source||'',/^[a-f0-9]{40}$/);
const sha=b=>createHash('sha256').update(b).digest('hex');
const report={schema:'physforge.dot-direct.x01-ruler-masked.v1',source,scope:'X01 authored classroom stock only. True generic POE mask protects the existing ruler geometry and reveals it again on both hosts. No global wheel policy, formulas, already-proven plot/physics or hardware claim.',rows:[],status:'HOLD'};
await fs.mkdir(OUT,{recursive:true});const {origin,server}=await startDistServer(),browser=await launchBrowser();
const webOnly=process.argv.includes('--web-only');
for(const offline of webOnly?[false]:[false,true]){
 const host=offline?'file':'web',id=offline?'sf-canvas':'simulation-canvas';
 const row={host,status:'HOLD',shots:[],errors:[]};report.rows.push(row);let p,ctx;
 try{
  ctx=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',offline});
  await ctx.route('**/*',route=>{const u=new URL(route.request().url());if(/^https?:$/.test(u.protocol)&&(offline||u.origin!==origin)){row.errors.push(u.href);return route.abort();}return route.continue();});
  p=await ctx.newPage();p.on('pageerror',e=>row.errors.push(String(e)));
  if(offline){
   const file=path.resolve('artifacts/direct-offline-html/x01-poe-ruler.html');const bin=await fs.readFile(file);row.html={path:file,sha256:sha(bin),bytes:bin.length};
   await p.goto(pathToFileURL(file).href,{waitUntil:'domcontentloaded'});assert.equal(new URL(p.url()).protocol,'file:');assert.equal(await p.evaluate(()=>navigator.onLine),false);
  }else{
   const url=new URL(origin);url.searchParams.set('model',MODEL);await p.goto(url.href,{waitUntil:'networkidle'});
   await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,MODEL);
   await selectPreset(p,PRESET,true);
  }
  const c=p.getByTestId(id);await c.waitFor({state:'visible'});
  const read=()=>c.evaluate(el=>({s:JSON.parse(el.dataset.mechanicsErrorRendered||'null'),v:JSON.parse(el.dataset.x01DirectViewport||'null'),r:el.getBoundingClientRect().toJSON()}));
  const base=await read();assert.equal(base.s.t,0);
  const a=base.s.screenBounds[0],z=base.s.screenBounds[1],ppm=(z.x-a.x)/3.5;
  const pt={x:base.r.left+(a.x+(base.s.zeroX+1.75)*ppm)*base.r.width/base.v.width,y:base.r.top+(a.y+.14*ppm)*base.r.height/base.v.height};
  const target=()=>p.evaluate(({x,y})=>document.elementFromPoint(x,y)?.getAttribute('data-testid')??null,pt);
  assert.equal(await target(),id);await p.mouse.move(pt.x,pt.y);
  assert.equal(await c.evaluate(el=>getComputedStyle(el).cursor),'pointer');
  async function shot(k){const file=path.join(OUT,host+'-'+k+'.png'),buf=await p.screenshot({path:file,animations:'disabled'});row.shots.push({path:file,sha256:sha(buf)});}
  await shot('visible-ruler');
  const mask=offline?p.getByRole('button',{name:'POE 遮罩',exact:true}):p.getByTestId('btn-poe-mask');
  if(!offline&&!await mask.isVisible())await p.getByTestId('btn-tools-menu').click();
  await mask.click();
  if(!offline&&await p.getByTestId('tools-menu').isVisible())await p.getByTestId('btn-tools-menu').click();
  const reveal=p.getByRole('button',{name:/点击揭晓观察|揭晓|取消遮罩/}).first();
  await reveal.waitFor({state:'visible'});
  assert.notEqual(await target(),id,'actual shield must intercept the previous ruler location');
  const initialMask=await read();assert.deepEqual(initialMask.s,base.s,'mask is visual only');
  const revealRect=await reveal.boundingBox();assert.ok(revealRect&&!((pt.x>=revealRect.x&&pt.x<=revealRect.x+revealRect.width)&&(pt.y>=revealRect.y&&pt.y<=revealRect.y+revealRect.height)),'masked drag begins outside reveal button');
  await p.mouse.move(pt.x,pt.y);await p.mouse.down();try{await p.mouse.move(pt.x+18,pt.y,{steps:3})}finally{await p.mouse.up();}
  assert.equal(await reveal.isVisible(),true);const masked=await read();assert.deepEqual(masked.s,base.s,'masked genuine drag cannot change ruler or seeded physical readings');
  assert.deepEqual(masked.v,base.v,'masked ruler gesture does not silently pan the model');await shot('masked-unchanged');
  await reveal.click();await reveal.waitFor({state:'hidden'});
  const restored=await read();assert.deepEqual(restored.s,base.s);assert.equal(await target(),id);
  await p.mouse.move(pt.x,pt.y);assert.equal(await c.evaluate(el=>getComputedStyle(el).cursor),'pointer');
  await shot('restored-ruler');assert.deepEqual(row.errors,[]);row.status='PASS_SCOPED_X01_MASKED_RULER';
 }catch(e){row.failure=String(e?.stack||e);if(p)try{const file=path.join(OUT,host+'-HOLD.png'),buf=await p.screenshot({path:file});row.shots.push({path:file,sha256:sha(buf)});}catch{}}
 finally{if(ctx)await ctx.close().catch(()=>{});}
}
await browser.close();await new Promise(resolve=>server.close(resolve));
report.status=report.rows.length===(webOnly?1:2)&&report.rows.every(r=>r.status.startsWith('PASS'))?'PASS_SCOPED_X01_MASKED_RULER_BOTH':'HOLD';
const raw=JSON.stringify(report,null,2)+'\n';await fs.writeFile(path.join(OUT,'report.json'),raw);await fs.writeFile(path.join(OUT,'report.sha256'),sha(Buffer.from(raw))+'  report.json\n');console.log(raw);if(report.status==='HOLD')process.exitCode=1;
