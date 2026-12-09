import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const model='modern-photoelectric-compton', preset='photoelectric-shutter-closed';
const out='artifacts/dot-direct-n01-shutter-metal-terra', source=process.env.GITHUB_SHA;
const sha=x=>createHash('sha256').update(x).digest('hex');
fs.mkdirSync(out,{recursive:true});
const html=path.join(out,'n01-visible.html');
execFileSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',model,'--preset',preset,'--out',html],{stdio:'inherit',timeout:150000});
const bytes=fs.readFileSync(html); assert.ok(bytes.length>0 && bytes.length<=2500000);
const report={source,scope:'single preapproved shutter-closed 405nm classroom case: native cathode Na -> Zn -> Na; shutter held closed; initial state only; web and offline',fixture:{bytes:bytes.length,sha256:sha(bytes)},rows:[]};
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
   const canvas=page.getByTestId(offline?'sf-canvas':'simulation-canvas');
   const snap=()=>canvas.evaluate(el=>JSON.parse(el.dataset.quantumRendered||'null'));
   const canvasId=offline?'sf-canvas':'simulation-canvas';
   await page.waitForFunction(id=>{const x=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.quantumRendered||'null');return x?.mode==='photoelectric'&&x.wavelengthNm===405&&x.intensityRel===0&&x.cathodeMetal==='Na'&&x.outerTime===0},canvasId);
   const before=await snap();await capture('initial');
   const verify=(v,metal,work)=>{
    assert.equal(v.mode,'photoelectric');assert.equal(v.wavelengthNm,405);assert.equal(v.intensityRel,0);assert.equal(v.cathodeMetal,metal);assert.equal(v.outerTime,0);
    assert.ok(Math.abs(v.workFunctionEv-work)<1e-12);
    assert.ok(Math.abs(v.photonEnergyEv-1239.841984/405)<1e-7);
    assert.equal(v.currentMa,0);assert.equal(v.emissionActive,0);assert.equal(v.stoppingDefined,0);
    assert.equal(v.thresholdPassed,metal==='Na'?1:0);
   };
   verify(before,'Na',2.36);
   for(const metal of ['Zn','Na']){
    const owner=page.getByTestId('direct-scalar-n01-photo-cathode');await owner.waitFor({state:'visible'});await owner.click();
    const input=page.getByTestId('direct-scalar-value-cathodeMetal');await input.waitFor({state:'visible'});await input.selectOption(metal);
    assert.notEqual((await snap()).cathodeMetal,metal);
    await input.locator('xpath=ancestor::form').getByRole('button',{name:'应用'}).click();
    await page.waitForFunction(({id,metal})=>{const x=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.quantumRendered||'null');return x?.cathodeMetal===metal&&x.wavelengthNm===405&&x.intensityRel===0&&x.outerTime===0},{id:canvasId,metal});
    const current=await snap();verify(current,metal,metal==='Na'?2.36:4.31);row[metal]=current;await capture('applied-'+metal);
   }
   assert.equal((await snap()).cathodeMetal,before.cathodeMetal);assert.deepEqual(row.errors,[]);
   row.status='PASS_SCOPED_VISIBLE_SHUTTER_METAL_APPLY_RESTORE';
  }catch(e){row.error=String(e.stack||e);await capture('HOLD').catch(()=>{});}finally{await ctx.close();}
 }
}finally{await browser.close();await new Promise(r=>server.server.close(r));}
report.status=report.rows.length===2&&report.rows.every(r=>r.status.startsWith('PASS'))?'PASS_SCOPED':'HOLD';
fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));console.log('N01_VISIBLE_APPLY',report.status);
if(report.status==='HOLD')process.exitCode=1;
