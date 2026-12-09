import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const model='modern-nuclear-recoil-decay', preset='half-life-mc-ensemble';
const out='artifacts/dot-direct-n03-layer-terra', source=process.env.GITHUB_SHA;
const sha=x=>createHash('sha256').update(x).digest('hex');
fs.mkdirSync(out,{recursive:true});
const html=path.join(out,'n01-visible.html');
execFileSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',model,'--preset',preset,'--out',html],{stdio:'inherit',timeout:150000});
const bytes=fs.readFileSync(html); assert.ok(bytes.length>0 && bytes.length<=2500000);
const report={source,scope:'single approved synthetic half-life teaching ensemble: native main-view layer hide and restore at t=0 on both hosts; no stepping or other mode',fixture:{bytes:bytes.length,sha256:sha(bytes)},rows:[]};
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
   const snap=()=>canvas.evaluate(el=>{const x=JSON.parse(el.dataset.nuclearRendered||'null');
     if(x?.mode!=='half-life-mc')return null;
     return {mode:x.mode,outerTime:x.outerTime,t:x.t,nucleiCountN0:x.nucleiCountN0,
       seed:x.seed,remainingCount:x.remainingCount,expectedRemainingCount:x.expectedRemainingCount};
   });
   await page.waitForFunction(id=>{const x=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.nuclearRendered||'null');return x?.mode==='half-life-mc'&&x.nucleiCountN0===1600&&x.outerTime===0},canvasId);
   const before=await snap();assert.equal(before.remainingCount,1600);assert.equal(before.expectedRemainingCount,1600);
   const owner=page.getByTestId('direct-scalar-n03-half-life-initial-sample');await owner.waitFor({state:'visible'});await capture('initial');
   const open=async()=>{
     if(offline){const panel=page.getByTestId('sf-parameter-panel');if(!(await panel.isVisible()))await page.getByTestId('sf-toggle-parameters').click();await panel.waitFor({state:'visible'});}
     else {const toggle=page.getByTestId('rail-btn-parameters');if(await toggle.isVisible()&&await toggle.getAttribute('aria-expanded')!=='true')await toggle.click();
       const summary=page.getByText('更多参数与图层',{exact:false}).first();await summary.waitFor({state:'visible'});if(!(await summary.locator('xpath=..').evaluate(e=>e.open)))await summary.click();}
   };
   const close=async()=>{if(offline){const p=page.getByTestId('sf-parameter-panel');if(await p.isVisible())await page.getByTestId('sf-toggle-parameters').click();}
     else{const c=page.getByTestId('btn-close-parameter-panel');if(await c.isVisible())await c.click();}};
   await open();
   const checkbox=offline?page.getByTestId('sf-layer-main'):page.getByRole('checkbox',{name:/半衰期网格/});
   await checkbox.waitFor({state:'visible'});assert.equal(await checkbox.count(),1);assert.equal(await checkbox.isChecked(),true);
   await checkbox.uncheck();assert.equal(await checkbox.isChecked(),false);await owner.waitFor({state:'hidden'});
   assert.deepEqual(await snap(),before);await close();await capture('hidden');
   await open();await checkbox.waitFor({state:'visible'});assert.equal(await checkbox.isChecked(),false);await checkbox.check();assert.equal(await checkbox.isChecked(),true);
   await close();await owner.waitFor({state:'visible'});assert.deepEqual(await snap(),before);await capture('restored');
   assert.deepEqual(row.errors,[]);row.before=before;row.restored=await snap();row.status='PASS_SCOPED_STATIC_LAYER_HIDE_RESTORE';
  }catch(e){row.error=String(e.stack||e);await capture('HOLD').catch(()=>{});}finally{await ctx.close();}
 }
}finally{await browser.close();await new Promise(r=>server.server.close(r));}
report.status=report.rows.length===2&&report.rows.every(r=>r.status.startsWith('PASS'))?'PASS_SCOPED':'HOLD';
fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));console.log('N01_VISIBLE_APPLY',report.status);
if(report.status==='HOLD')process.exitCode=1;
