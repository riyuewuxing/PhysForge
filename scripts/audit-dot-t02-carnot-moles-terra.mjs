import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const model='thermo-cycles-kinetic-md',preset='carnot-ideal-cycle',out='artifacts/dot-t02-carnot-moles-terra';
fs.mkdirSync(out,{recursive:true});
const html=path.resolve(out,'t02.html');
execFileSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',model,'--preset',preset,'--out',html],{stdio:'inherit',timeout:150000});
const sha=b=>createHash('sha256').update(b).digest('hex'),source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const raw=fs.readFileSync(html);assert.ok(raw.length>0&&raw.length<=2500000);
const report={source,scope:'ONE previously approved ideal valid Carnot classroom cycle. Native mole amount apply 1→1.5→1, closed-cycle invariants and energy at t=0; both real Web and disconnected file. No shared UI or other modes.',file:{bytes:raw.length,sha256:sha(raw)},rows:[]};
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
  const snap=async()=>canvas.evaluate(el=>JSON.parse(el.dataset.thermalRendered||'null'));
  const id=offline?'sf-canvas':'simulation-canvas';
  await page.waitForFunction(id=>{const s=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.thermalRendered||'null');return s?.mode==='cycle-carnot'&&s?.molesN===1&&s?.cycle?.valid===true},id);
  const before=await snap();assert.equal(before.outerTime,0);assert.ok(before.tHotK>before.tColdK);await capture('before');
  const change=async n=>{
   const owner=page.getByTestId('direct-scalar-carnot-cycle-scalars');await owner.waitFor({state:'visible'});await owner.click();
   const input=page.getByTestId('direct-scalar-value-molesN');await input.waitFor({state:'visible'});await input.scrollIntoViewIfNeeded();await input.fill(String(n));
   assert.ok(await input.evaluate(el=>el.checkValidity()));
   assert.equal((await snap()).molesN,n===1.5?1:1.5);
   await input.locator('xpath=ancestor::form').locator('button[type="submit"]').click();
   await page.waitForFunction(({id,n})=>{const s=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.thermalRendered||'null');return s?.molesN===n&&s.outerTime===0},{id,n});
   return snap();
  };
  const changed=await change(1.5);await capture('applied');
  assert.equal(changed.outerTime,0);assert.equal(changed.cycle.valid,true);
  const R=8.314462618, qExpected=1.5*R*changed.tHotK*Math.log(changed.compressionRatioV2OverV1);
  const wExpected=1.5*R*(changed.tHotK-changed.tColdK)*Math.log(changed.compressionRatioV2OverV1);
  assert.ok(Math.abs(changed.cycle.qInJ-qExpected)<1e-4);
  assert.ok(Math.abs(changed.cycle.sumWJ-wExpected)<1e-4);
  assert.ok(Math.abs(changed.cycle.efficiency-(1-changed.tColdK/changed.tHotK))<1e-10);
  assert.ok(Math.abs(changed.cycle.sumWJ/before.cycle.sumWJ-1.5)<1e-9);
  assert.ok(Math.abs(changed.cycle.qInJ/before.cycle.qInJ-1.5)<1e-9);
  assert.ok(Math.abs(changed.cycle.efficiency-before.cycle.efficiency)<1e-10);
  assert.ok(Math.abs(changed.cycle.maxTemperatureK-before.cycle.maxTemperatureK)<1e-8);
  assert.ok(Math.abs(changed.cycle.sumDuJ)<1e-8&&Math.abs(changed.cycle.sumQJ-changed.cycle.sumWJ)<1e-8);
  const restored=await change(1);await capture('restored');
  assert.equal(restored.outerTime,0);assert.ok(Math.abs(restored.cycle.sumWJ-before.cycle.sumWJ)<1e-8);
  assert.ok(Math.abs(restored.cycle.efficiency-before.cycle.efficiency)<1e-10);
  assert.deepEqual(row.errors,[]);
  const pick=s=>({molesN:s.molesN,time:s.outerTime,sumWJ:s.cycle.sumWJ,qInJ:s.cycle.qInJ,sumQJ:s.cycle.sumQJ,sumDuJ:s.cycle.sumDuJ,efficiency:s.cycle.efficiency,maxTemperatureK:s.cycle.maxTemperatureK});
  row.before=pick(before);row.applied=pick(changed);row.restored=pick(restored);row.status='PASS_SCOPED_NATIVE_APPLY_RESTORE';
 }catch(e){row.error=String(e.stack||e);await capture('hold').catch(()=>{})}finally{await ctx.close()}
 }}finally{await browser.close();await new Promise(r=>server.server.close(r))}
report.status=report.rows.length===2&&report.rows.every(r=>r.status==='PASS_SCOPED_NATIVE_APPLY_RESTORE')?'PASS_SCOPED':'HOLD';
fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));if(report.status==='HOLD')process.exitCode=1;
