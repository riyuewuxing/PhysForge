import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const model='modern-rutherford-bohr',preset='bohr-balmer-ensemble-vs-single',out='artifacts/dot-n02-apply-restore-terra';
fs.mkdirSync(out,{recursive:true});
const html=path.resolve(out,'n02.html');
execFileSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',model,'--preset',preset,'--out',html],{stdio:'inherit',timeout:150000});
const sha=b=>createHash('sha256').update(b).digest('hex'),source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const raw=fs.readFileSync(html);assert.ok(raw.length>0&&raw.length<=2500000);
const report={source,scope:'ONE existing ideal Bohr classroom preset. Native population mode apply then restore at paused t=0, both real Web and disconnected file. No shared UI or other modes.',file:{bytes:raw.length,sha256:sha(raw)},rows:[]};
const server=await startDistServer(),browser=await launchBrowser();
try { for(const host of ['web','file']) {
 const offline=host==='file',row={host,status:'HOLD',errors:[],images:[]};report.rows.push(row);
 const ctx=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,offline,locale:'zh-CN',serviceWorkers:'block'});
 const page=await ctx.newPage();page.setDefaultTimeout(15000);
 page.on('pageerror',e=>row.errors.push(e.message));
 page.on('request',q=>{if(/^https?:/i.test(q.url())&&(offline||!q.url().startsWith(server.origin+'/')))row.errors.push('external request')});
 await page.route('**/*',q=>/^https?:/i.test(q.request().url())&&(offline||!q.request().url().startsWith(server.origin+'/'))?q.abort():q.continue());
 const capture=async label=>{let name=host+'-'+label+'.png',b=await page.screenshot({path:path.join(out,name),animations:'disabled'});row.images.push({name,sha256:sha(b),bytes:b.length})};
 try {
  await page.goto(offline?pathToFileURL(html).href:server.origin+'/PhysForge/?model='+model+'&preset='+preset,{waitUntil:'domcontentloaded'});
  if(!offline){const sel=page.getByTestId('preset-select');await sel.waitFor();await sel.selectOption(preset);assert.equal(await sel.inputValue(),preset)}
  else assert.equal(new URL(page.url()).protocol,'file:');
  const canvas=page.getByTestId(offline?'sf-canvas':'simulation-canvas');
  const snap=async()=>await canvas.evaluate(el=>JSON.parse(el.dataset.atomicRendered||'null'));
  await page.waitForFunction(id=>{let s=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.atomicRendered||'null');return s?.mode==='bohr'&&s.populationMode==='ensemble'&&s.bohrLinesCount===15},offline?'sf-canvas':'simulation-canvas');
  const before=await snap();assert.equal(before.outerTime,0);assert.equal(before.bohrLinesCount,15);await capture('before');
  const change=async val=>{const owner=page.getByTestId('direct-scalar-n02-bohr-emission');await owner.waitFor({state:'visible'});await owner.click();const select=page.getByTestId('direct-scalar-value-populationMode');await select.waitFor({state:'visible'});await select.selectOption(val);await select.locator('xpath=ancestor::form').locator('button[type="submit"]').click();await page.waitForFunction(({id,val})=>{let s=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.atomicRendered||'null');return s?.populationMode===val}, {id:offline?'sf-canvas':'simulation-canvas',val});return snap()};
  const changed=await change('single-atom');assert.equal(changed.outerTime,0);assert.equal(changed.bohrLinesCount,5);assert.equal(changed.totalCombinationLines,15);assert.ok(Math.abs(changed.hAlphaNm-before.hAlphaNm)<0.02);await capture('applied');
  const restored=await change('ensemble');assert.equal(restored.outerTime,0);assert.equal(restored.bohrLinesCount,15);assert.equal(restored.totalCombinationLines,15);assert.ok(Math.abs(restored.hAlphaNm-before.hAlphaNm)<0.02);await capture('restored');
  assert.deepEqual(row.errors,[]);row.before={time:before.outerTime,lines:before.bohrLinesCount,hAlphaNm:before.hAlphaNm};row.applied={time:changed.outerTime,lines:changed.bohrLinesCount,hAlphaNm:changed.hAlphaNm};row.restored={time:restored.outerTime,lines:restored.bohrLinesCount,hAlphaNm:restored.hAlphaNm};row.status='PASS_SCOPED_NATIVE_APPLY_RESTORE';
 }catch(e){row.error=String(e.stack||e);await capture('hold').catch(()=>{})}finally{await ctx.close()}
 }}finally{await browser.close();await new Promise(r=>server.server.close(r))}
report.status=report.rows.length===2&&report.rows.every(r=>r.status==='PASS_SCOPED_NATIVE_APPLY_RESTORE')?'PASS_SCOPED':'HOLD';
fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));if(report.status==='HOLD')process.exitCode=1;
