import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const model='modern-photoelectric-compton', preset='photoelectric-same-frequency-bright';
const out='artifacts/dot-direct-n01-visible-response-terra', source=process.env.GITHUB_SHA;
const sha=x=>createHash('sha256').update(x).digest('hex');
fs.mkdirSync(out,{recursive:true});
const html=path.join(out,'n01-visible.html');
execFileSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',model,'--preset',preset,'--out',html],{stdio:'inherit',timeout:150000});
const bytes=fs.readFileSync(html); assert.ok(bytes.length>0 && bytes.length<=2500000);
const report={source,scope:'single already-approved 405nm visible classroom case: native light intensity 3 -> 2.5 -> 3; initial state only; web and offline',fixture:{bytes:bytes.length,sha256:sha(bytes)},rows:[]};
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
   await page.waitForFunction(id=>{const x=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.quantumRendered||'null');return x?.mode==='photoelectric'&&x.wavelengthNm===405&&x.intensityRel===3&&x.outerTime===0},offline?'sf-canvas':'simulation-canvas');
   const before=await snap();row.before=before;await capture('initial');
   const close=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<1e-9*Math.max(1,Math.abs(a),Math.abs(b));
   for(const key of ['currentMa','saturationCurrentMa','maxKineticEv','stoppingVoltageV'])assert.ok(Number.isFinite(before[key]),'missing actual observable '+key);
   assert.ok(before.currentMa>0&&before.saturationCurrentMa>0&&before.stoppingDefined===1);
   for(const n of [2.5,3]){
    const owner=page.getByTestId('direct-scalar-n01-photo-source'); await owner.waitFor({state:'visible'});await owner.click();
    const input=page.getByTestId('direct-scalar-value-intensityRel');await input.waitFor({state:'visible'});await input.fill(String(n));
    await input.locator('xpath=ancestor::form').getByRole('button',{name:'应用'}).click();
    await page.waitForFunction(({id,v})=>{const x=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.quantumRendered||'null');return x?.intensityRel===v&&x.wavelengthNm===405&&x.outerTime===0},{id:offline?'sf-canvas':'simulation-canvas',v:n});
    const current=await snap();assert.equal(current.mode,'photoelectric');assert.equal(current.wavelengthNm,405);assert.equal(current.intensityRel,n);assert.equal(current.outerTime,0);
    assert.ok(close(current.currentMa / before.currentMa,n/3),'current must scale with intensity');
    assert.ok(close(current.saturationCurrentMa / before.saturationCurrentMa,n/3),'saturation current must scale with intensity');
    assert.ok(close(current.maxKineticEv,before.maxKineticEv),'kinetic energy changed with intensity');
    assert.ok(close(current.stoppingVoltageV,before.stoppingVoltageV),'stopping voltage changed with intensity');
    row['intensity'+n]=current;await capture('applied-'+n);
   }
   assert.equal((await snap()).intensityRel,before.intensityRel);assert.deepEqual(row.errors,[]);
   row.status='PASS_SCOPED_VISIBLE_PHYSICAL_RESPONSE';
  }catch(e){row.error=String(e.stack||e);await capture('HOLD').catch(()=>{});}finally{await ctx.close();}
 }
}finally{await browser.close();await new Promise(r=>server.server.close(r));}
report.status=report.rows.length===2&&report.rows.every(r=>r.status.startsWith('PASS'))?'PASS_SCOPED':'HOLD';
fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));console.log('N01_VISIBLE_APPLY',report.status);
if(report.status==='HOLD')process.exitCode=1;
