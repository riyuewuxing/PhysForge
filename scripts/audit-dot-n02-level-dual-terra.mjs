import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const model='modern-rutherford-bohr',preset='bohr-balmer-ensemble-vs-single',out='artifacts/dot-n02-level-dual-terra';
fs.mkdirSync(out,{recursive:true});
const html=path.resolve(out,'n02.html');
execFileSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',model,'--preset',preset,'--out',html],{stdio:'inherit',timeout:150000});
const sha=b=>createHash('sha256').update(b).digest('hex'),source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const raw=fs.readFileSync(html);assert.ok(raw.length>0&&raw.length<=2500000);
const report={source,scope:'ONE existing ideal Bohr classroom preset. Native excited-state level apply then restore at paused t=0, both real Web and disconnected file. No shared UI or other modes.',file:{bytes:raw.length,sha256:sha(raw)},rows:[]};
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
  await page.waitForFunction(id=>{let s=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.atomicRendered||'null');return s?.mode==='bohr'&&s.populationMode==='ensemble'&&s.excitedLevelN===6&&s.bohrLinesCount===15},offline?'sf-canvas':'simulation-canvas');
  const assertPhysics=(v,n)=>{
    assert.equal(v.mode,'bohr');assert.equal(v.outerTime,0);assert.equal(v.excitedLevelN,n);assert.equal(v.populationMode,'ensemble');
    assert.equal(v.bohrLinesCount,n*(n-1)/2);assert.equal(v.totalCombinationLines,n*(n-1)/2);assert.equal(v.maxSingleAtomLines,n-1);
    const hAlpha=1239.841984/(13.6*(1/4-1/9));
    assert.ok(Math.abs(v.hAlphaNm-hAlpha)<.03,'independent Balmer 3-to-2 mismatch');
  };
  const before=await snap();assertPhysics(before,6);await capture('before');
  const change=async n=>{
    const owner=page.getByTestId('direct-scalar-n02-bohr-emission');await owner.waitFor({state:'visible'});await owner.click();
    const input=page.getByTestId('direct-scalar-value-excitedLevelN');await input.waitFor({state:'visible'});await input.fill(String(n));
    assert.equal(await input.evaluate(el=>el.checkValidity()),true);
    assert.equal((await snap()).excitedLevelN,n===5?6:5,'draft changed physical state before Apply');
    await input.locator('xpath=ancestor::form').locator('button[type="submit"]').click();
    await page.waitForFunction(({id,n})=>{let s=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.atomicRendered||'null');return s?.excitedLevelN===n&&s.outerTime===0}, {id:offline?'sf-canvas':'simulation-canvas',n});return snap();
  };
  const changed=await change(5);assertPhysics(changed,5);await capture('applied');
  const restored=await change(6);assertPhysics(restored,6);await capture('restored');
  assert.deepEqual(row.errors,[]);row.before={time:before.outerTime,n:before.excitedLevelN,lines:before.bohrLinesCount,hAlphaNm:before.hAlphaNm};row.applied={time:changed.outerTime,n:changed.excitedLevelN,lines:changed.bohrLinesCount,hAlphaNm:changed.hAlphaNm};row.restored={time:restored.outerTime,n:restored.excitedLevelN,lines:restored.bohrLinesCount,hAlphaNm:restored.hAlphaNm};row.status='PASS_SCOPED_NATIVE_APPLY_RESTORE';
 }catch(e){row.error=String(e.stack||e);await capture('hold').catch(()=>{})}finally{await ctx.close()}
 }}finally{await browser.close();await new Promise(r=>server.server.close(r))}
report.status=report.rows.length===2&&report.rows.every(r=>r.status==='PASS_SCOPED_NATIVE_APPLY_RESTORE')?'PASS_SCOPED':'HOLD';
fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));if(report.status==='HOLD')process.exitCode=1;
