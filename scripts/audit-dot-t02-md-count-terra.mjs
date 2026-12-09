import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const model='thermo-cycles-kinetic-md',preset='md-400-pollen',out='artifacts/dot-t02-md-count-terra';
fs.mkdirSync(out,{recursive:true});
const html=path.resolve(out,'t02.html');
execFileSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',model,'--preset',preset,'--out',html],{stdio:'inherit',timeout:150000});
const sha=b=>createHash('sha256').update(b).digest('hex'),source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const raw=fs.readFileSync(html);assert.ok(raw.length>0&&raw.length<=2500000);
const report={source,scope:'ONE previously approved 400-particle static classroom microstate, native particle count 400→350→400 and actual sample kinetic-energy identity at t=0; both real Web and disconnected file. No shared UI or other modes.',file:{bytes:raw.length,sha256:sha(raw)},rows:[]};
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
  await page.waitForFunction(id=>{const s=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.thermalRendered||'null');return s?.mode==='kinetic-md-box'&&s?.particleCountN===400&&s?.gasSpeeds?.length===400},id);
  const check=(s,n)=>{
    assert.equal(s.outerTime,0);assert.equal(s.particleCountN,n);assert.equal(s.gasCount,n);
    assert.equal(s.pollenCount,1);assert.equal(s.particleCount,n+1);assert.equal(s.brownianPollen,true);
    assert.equal(s.seed,20261122);assert.equal(s.gasSpeeds.length,n);
    const sum=s.gasSpeeds.reduce((a,v)=>a+v*v,0);
    assert.ok(Math.abs(s.initialKineticEnergy-.5*sum)<1e-8);
    assert.ok(Math.abs(s.kineticEnergy-.5*sum)<1e-8);
    assert.ok(Math.abs(s.temperatureProxy-sum/(2*n))<1e-10);
    assert.ok(Math.abs(s.rmsSpeed-Math.sqrt(sum/n))<1e-10);
    assert.equal(s.pressureMeasured,0);
  };
  const before=await snap();check(before,400);await capture('before');
  const change=async (from,to)=>{
   const owner=page.getByTestId('direct-scalar-md-ensemble-inputs');await owner.waitFor({state:'visible'});await owner.click();
   const input=page.getByTestId('direct-scalar-value-particleCountN');await input.waitFor({state:'visible'});await input.scrollIntoViewIfNeeded();await input.fill(String(to));
   assert.ok(await input.evaluate(el=>el.checkValidity()));assert.equal((await snap()).particleCountN,from);
   await input.locator('xpath=ancestor::form').locator('button[type="submit"]').click();
   await page.waitForFunction(({id,n})=>{const s=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.thermalRendered||'null');return s?.particleCountN===n&&s?.gasSpeeds?.length===n&&s.outerTime===0},{id,n:to});
   return snap();
  };
  const changed=await change(400,350);check(changed,350);await capture('applied');
  const restored=await change(350,400);check(restored,400);await capture('restored');
  assert.deepEqual(restored.gasSpeeds,before.gasSpeeds);
  assert.equal(restored.initialKineticEnergy,before.initialKineticEnergy);
  assert.deepEqual(row.errors,[]);
  const pick=s=>({particleCountN:s.particleCountN,time:s.outerTime,gasCount:s.gasCount,pollenCount:s.pollenCount,particleCount:s.particleCount,energy:s.initialKineticEnergy,rmsSpeed:s.rmsSpeed,temperatureProxy:s.temperatureProxy});
  row.before=pick(before);row.applied=pick(changed);row.restored=pick(restored);row.status='PASS_SCOPED_NATIVE_APPLY_RESTORE';
 }catch(e){row.error=String(e.stack||e);await capture('hold').catch(()=>{})}finally{await ctx.close()}
 }}finally{await browser.close();await new Promise(r=>server.server.close(r))}
report.status=report.rows.length===2&&report.rows.every(r=>r.status==='PASS_SCOPED_NATIVE_APPLY_RESTORE')?'PASS_SCOPED':'HOLD';
fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));if(report.status==='HOLD')process.exitCode=1;
