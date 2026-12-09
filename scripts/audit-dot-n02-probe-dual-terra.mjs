import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const model='modern-rutherford-bohr',preset='bohr-photon-vs-electron-excitation',out='artifacts/dot-n02-probe-dual-terra';
fs.mkdirSync(out,{recursive:true});
const html=path.resolve(out,'n02.html');
execFileSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',model,'--preset',preset,'--out',html],{stdio:'inherit',timeout:150000});
const sha=b=>createHash('sha256').update(b).digest('hex'),source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const raw=fs.readFileSync(html);assert.ok(raw.length>0&&raw.length<=2500000);
const report={source,scope:'ONE existing ideal Bohr classroom preset. Native probe-kind apply then restore at paused t=0, both real Web and disconnected file. No shared UI or other modes.',file:{bytes:raw.length,sha256:sha(raw)},rows:[]};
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
  await page.waitForFunction(id=>{let s=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.atomicRendered||'null');return s?.mode==='bohr'&&s.probeKind==='electron'&&s.probeEnergyEv===12.5},offline?'sf-canvas':'simulation-canvas');
  const assertPhysics=(v,kind)=>{
    assert.equal(v.mode,'bohr');assert.equal(v.outerTime,0);assert.equal(v.probeKind,kind);assert.equal(v.probeEnergyEv,12.5);assert.equal(v.ionized,0);
    if(kind==='photon'){assert.equal(v.excitationAccepted,0);assert.equal(v.reachedLevel,1);assert.equal(v.transmittedPhotonEv,12.5)}
    else {const e3=13.6*(1-1/9);assert.equal(v.excitationAccepted,1);assert.equal(v.reachedLevel,3);assert.ok(Math.abs(v.absorbedEnergyEv-e3)<1e-10);assert.ok(Math.abs(v.residualElectronEv-(12.5-e3))<1e-10);}
  };
  const before=await snap();assertPhysics(before,'electron');await capture('before');
  const change=async (from,to)=>{
    const owner=page.getByTestId('direct-scalar-n02-bohr-probe-kind');await owner.waitFor({state:'visible'});await owner.click();
    const input=page.getByTestId('direct-scalar-value-probeKind');await input.waitFor({state:'visible'});assert.equal(await input.inputValue(),from);await input.selectOption(to);
    assert.equal((await snap()).probeKind,from,'draft changed physical state before Apply');
    await input.locator('xpath=ancestor::form').locator('button[type="submit"]').click();
    await page.waitForFunction(({id,to})=>{let s=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.atomicRendered||'null');return s?.probeKind===to&&s.outerTime===0}, {id:offline?'sf-canvas':'simulation-canvas',to});return snap();
  };
  const changed=await change('electron','photon');assertPhysics(changed,'photon');await capture('applied');
  const restored=await change('photon','electron');assertPhysics(restored,'electron');await capture('restored');
  assert.deepEqual(row.errors,[]);row.before={kind:before.probeKind,level:before.reachedLevel,residual:before.residualElectronEv};row.applied={kind:changed.probeKind,level:changed.reachedLevel,transmitted:changed.transmittedPhotonEv};row.restored={kind:restored.probeKind,level:restored.reachedLevel,residual:restored.residualElectronEv};row.status='PASS_SCOPED_NATIVE_APPLY_RESTORE';
 }catch(e){row.error=String(e.stack||e);await capture('hold').catch(()=>{})}finally{await ctx.close()}
 }}finally{await browser.close();await new Promise(r=>server.server.close(r))}
report.status=report.rows.length===2&&report.rows.every(r=>r.status==='PASS_SCOPED_NATIVE_APPLY_RESTORE')?'PASS_SCOPED':'HOLD';
fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));if(report.status==='HOLD')process.exitCode=1;
