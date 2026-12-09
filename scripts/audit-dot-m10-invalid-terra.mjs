import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const model='astro-orbital-mechanics', preset='binary-lagrange-roche';
const out='artifacts/dot-direct-m10-invalid-terra', source=process.env.GITHUB_SHA;
const sha=x=>createHash('sha256').update(x).digest('hex');
fs.mkdirSync(out,{recursive:true});
const html=path.join(out,'n01-visible.html');
execFileSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',model,'--preset',preset,'--out',html],{stdio:'inherit',timeout:150000});
const bytes=fs.readFileSync(html); assert.ok(bytes.length>0 && bytes.length<=2500000);
const report={source,scope:'one approved normalized static binary classroom image; out-of-range native q draft 0.41 rejected, no model edits; both real Web/file hosts',fixture:{bytes:bytes.length,sha256:sha(bytes)},rows:[]};
const server=await startDistServer(),browser=await launchBrowser();
try{
 for(const host of ['web','file']){
  const offline=host==='file',row={host,status:'HOLD',screenshots:[],errors:[]};report.rows.push(row);
  const ctx=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,offline,locale:'zh-CN',serviceWorkers:'block'});
  const page=await ctx.newPage();page.setDefaultTimeout(15000);
  page.on('pageerror',e=>row.errors.push(e.message));
  page.on('request',q=>{if(/^https?:/i.test(q.url())&&(offline||!q.url().startsWith(server.origin+'/')))row.errors.push('external request')});
  await page.route('**/*',q=>/^https?:/i.test(q.request().url())&&(offline||!q.request().url().startsWith(server.origin+'/'))?q.abort():q.continue());
  const capture=async name=>{const f=host+'-'+name+'.png',b=await page.screenshot({path:path.join(out,f),animations:'disabled'});row.screenshots.push({file:f,bytes:b.length,sha256:sha(b)});};
  try{
   await page.goto(offline?pathToFileURL(path.resolve(html)).href:server.origin+'/PhysForge/?model='+model+'&preset='+preset,{waitUntil:'domcontentloaded'});
   if(!offline){const select=page.getByTestId('preset-select');await select.waitFor({state:'attached'});assert.equal(await select.inputValue(),preset);const close=page.getByTestId('btn-close-parameter-panel');if(await close.isVisible())await close.click();}
   else assert.equal(new URL(page.url()).protocol,'file:');
   const canvasId=offline?'sf-canvas':'simulation-canvas',canvas=page.getByTestId(canvasId);
   const snap=()=>canvas.evaluate(el=>{const x=JSON.parse(el.dataset.m10Rendered||'null');if(x)return {mode:x.mode,tSim:x.tSim,tNorm:x.tNorm,position:x.position,energy:x.energy,pixels:el.toDataURL()};return {pixels:el.toDataURL()}});
   if(!offline)await page.waitForFunction(id=>{const x=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.m10Rendered||'null');return x?.mode==='binary-lagrange'&&x.tNorm===0&&x.tSim===0},canvasId);
   else {const header=page.locator('header').first();await header.waitFor({state:'visible'});assert.match(await header.innerText(),/t\s*=\s*0\.000\s*s/);}
   const before=await snap();await capture('initial');
   const owner=page.getByTestId('direct-scalar-binary-system-inputs');await owner.waitFor({state:'visible'});await owner.click();
   const input=page.getByTestId('direct-scalar-value-massRatioQ');await input.waitFor({state:'visible'});await input.scrollIntoViewIfNeeded();
   assert.equal(Number(await input.inputValue()),.03);
   await page.evaluate(()=>{window.__m10Guard={invalid:0,submit:0};document.addEventListener('invalid',e=>{if(e.target?.dataset?.testid==='direct-scalar-value-massRatioQ')window.__m10Guard.invalid++},true);document.addEventListener('submit',()=>window.__m10Guard.submit++,true)});
   await input.fill('0.41');assert.equal(await input.evaluate(e=>e.validity.rangeOverflow),true);assert.equal(await input.evaluate(e=>e.checkValidity()),false);
   await input.locator('xpath=ancestor::form').getByRole('button',{name:'应用'}).click();assert.equal(await owner.getAttribute('aria-expanded'),'true');
   assert.deepEqual(await snap(),before);await capture('invalid');
   const counts=await page.evaluate(()=>window.__m10Guard);assert.ok(counts.invalid>=1);assert.equal(counts.submit,0);
   await input.fill('0.03');assert.ok(await input.evaluate(e=>e.checkValidity()));await input.press('Escape');await input.waitFor({state:'hidden'});assert.deepEqual(await snap(),before);
   await owner.click();await input.waitFor({state:'visible'});await input.scrollIntoViewIfNeeded();assert.equal(Number(await input.inputValue()),.03);
   await input.press('Escape');await input.waitFor({state:'hidden'});assert.deepEqual(await snap(),before);await capture('restored');
   assert.deepEqual(row.errors,[]);row.staticFrame=before;row.guard=counts;row.status='PASS_SCOPED_REJECT_INVALID_STATIC_DRAFT';
  }catch(e){row.error=String(e.stack||e);await capture('HOLD').catch(()=>{});}finally{await ctx.close();}
 }
}finally{await browser.close();await new Promise(r=>server.server.close(r));}
report.status=report.rows.length===2&&report.rows.every(r=>r.status.startsWith('PASS'))?'PASS_SCOPED':'HOLD';
fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));console.log('N01_VISIBLE_APPLY',report.status);
if(report.status==='HOLD')process.exitCode=1;
