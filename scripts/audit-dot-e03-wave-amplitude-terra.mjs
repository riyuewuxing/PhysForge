import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const model='em-ac-field-oscilloscope',preset='square-wave-four-phases',out='artifacts/dot-e03-wave-amplitude-terra';
fs.mkdirSync(out,{recursive:true});
const html=path.resolve(out,'n02.html');
execFileSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',model,'--preset',preset,'--out',html],{stdio:'inherit',timeout:150000});
const sha=b=>createHash('sha256').update(b).digest('hex'),source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const raw=fs.readFileSync(html);assert.ok(raw.length>0&&raw.length<=2500000);
const report={source,scope:'ONE approved ideal classroom square-wave stock. Native acceleration amplitude apply/restore at t=0, both real Web and file. No time stepping or other modes.',file:{bytes:raw.length,sha256:sha(raw)},rows:[]};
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
  const snap=async()=>await canvas.evaluate(el=>JSON.parse(el.dataset.acRendered||'null'));
  const frameId=offline?'sf-canvas':'simulation-canvas';
  await page.waitForFunction(id=>{let s=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.acRendered||'null');return s?.mode==='ac-square-wave'&&s.accelA0===4&&s.t===0},frameId);
  const assertPhysics=(v,n)=>{assert.equal(v.mode,'ac-square-wave');assert.equal(v.t,0);assert.equal(v.periodT,2);assert.equal(v.accelA0,n);assert.equal(v.fieldAcceleration,n);assert.equal(v.released0,1);assert.equal(v.releasedEighth,0);assert.equal(v.releasedQuarter,0);assert.equal(v.releasedThreeEighths,0)};
  const before=await snap();assertPhysics(before,4);await capture('before');
  const change=async (from,to)=>{
    const owner=page.getByTestId('direct-scalar-ac-classroom-wave');await owner.waitFor({state:'visible'});await owner.click();
    const input=page.getByTestId('direct-scalar-value-accelA0');await input.waitFor({state:'visible'});assert.equal(Number(await input.inputValue()),from);await input.fill(String(to));assert.equal(await input.evaluate(el=>el.checkValidity()),true);
    assert.equal((await snap()).accelA0,from,'draft changed model before Apply');
    await input.locator('xpath=ancestor::form').locator('button[type="submit"]').click();
    await page.waitForFunction(({id,to})=>{let s=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.acRendered||'null');return s?.accelA0===to&&s.t===0}, {id:frameId,to});return snap();
  };
  const changed=await change(4,6);assertPhysics(changed,6);await capture('applied');
  const restored=await change(6,4);assertPhysics(restored,4);await capture('restored');
  assert.deepEqual(row.errors,[]);row.before={t:before.t,amp:before.accelA0,a:before.fieldAcceleration};row.applied={t:changed.t,amp:changed.accelA0,a:changed.fieldAcceleration};row.restored={t:restored.t,amp:restored.accelA0,a:restored.fieldAcceleration};row.status='PASS_SCOPED_NATIVE_APPLY_RESTORE';
 }catch(e){row.error=String(e.stack||e);await capture('hold').catch(()=>{})}finally{await ctx.close()}
 }}finally{await browser.close();await new Promise(r=>server.server.close(r))}
report.status=report.rows.length===2&&report.rows.every(r=>r.status==='PASS_SCOPED_NATIVE_APPLY_RESTORE')?'PASS_SCOPED':'HOLD';
fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));if(report.status==='HOLD')process.exitCode=1;
