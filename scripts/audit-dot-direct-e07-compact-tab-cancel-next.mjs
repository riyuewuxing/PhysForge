import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const out=path.resolve('artifacts/dot-direct-e07-compact-tab-cancel-next');
const model='em-ac-generator-rms',preset='full-wave-rectifier-rms',viewport={width:390,height:640};
const sha=x=>createHash('sha256').update(x).digest('hex');
const report={source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),scope:'Compact existing ideal full-wave classroom source: keyboard Tab frequency draft Escape, initial rendered source/load peak and RMS unchanged. No dynamics or new stock.',rows:[]};
fs.mkdirSync(out,{recursive:true});
const html=path.join(out,'generator.html');
execFileSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',model,'--preset',preset,'--out',html],{stdio:'inherit',timeout:150000});
const file=fs.readFileSync(html);assert.ok(file.length>0&&file.length<=2500000);report.file={bytes:file.length,sha256:sha(file)};
const server=await startDistServer(),browser=await launchBrowser();
try {
 for(const host of ['web','file']) {
  const offline=host==='file',row={host,status:'HOLD',errors:[],images:[],tabPath:[]};report.rows.push(row);
  const ctx=await browser.newContext({viewport:offline?viewport:{width:1440,height:900},deviceScaleFactor:1,offline,locale:'zh-CN',serviceWorkers:'block'});
  const page=await ctx.newPage();page.setDefaultTimeout(12000);
  page.on('pageerror',e=>row.errors.push(e.message));
  page.on('request',q=>{if(/^https?:/i.test(q.url())&&(offline||!q.url().startsWith(server.origin+'/')))row.errors.push('external request')});
  await page.route('**/*',q=>/^https?:/i.test(q.request().url())&&(offline||!q.request().url().startsWith(server.origin+'/'))?q.abort():q.continue());
  const capture=async label=>{const name=host+'-'+label+'.png',b=await page.screenshot({path:path.join(out,name),animations:'disabled'});row.images.push({name,bytes:b.length,sha256:sha(b)});};
  try {
   await page.goto(offline?pathToFileURL(html).href:server.origin+'/PhysForge/?model='+model+'&preset='+preset,{waitUntil:'domcontentloaded'});
   if(!offline){const p=page.getByTestId('preset-select');await p.waitFor({state:'attached'});assert.equal(await p.inputValue(),preset);await page.setViewportSize(viewport);const close=page.getByTestId('btn-close-parameter-panel');if(await close.isVisible())await close.click()}
   else {assert.equal(new URL(page.url()).protocol,'file:');const panel=page.getByTestId('sf-parameter-panel');const toggle=page.getByTestId('sf-toggle-parameters');if(await panel.isVisible()&&await toggle.isVisible())await toggle.click()}
   const canvas=offline?'sf-canvas':'simulation-canvas';
   const frame=()=>page.getByTestId(canvas).evaluate(e=>JSON.parse(e.dataset.generatorRendered||'null'));
   await page.waitForFunction(id=>{const f=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.generatorRendered||'null');return f?.waveform==='full-wave'&&f.t===0&&f.freqHz===2},canvas);
   const before=await frame(),peak=10*.5*.2*2*Math.PI*2,rms=peak/Math.SQRT2;
   for(const k of ['freqHz','t','uPeakV','uRmsV','uInstV','sourceEmfV','currentA','pInstW','pAvgW','fluxWb'])assert.ok(Number.isFinite(before[k]),k+' finite');
   assert.ok(Math.abs(before.uPeakV-peak)<1e-6&&Math.abs(before.uRmsV-rms)<1e-6);
   const target='direct-scalar-generator-source',trigger=page.getByTestId(target);await trigger.waitFor({state:'visible'});let reached=false;
   for(let i=0;i<160;i++){await page.keyboard.press('Tab');let f=await page.evaluate(()=>({id:document.activeElement?.getAttribute('data-testid'),text:document.activeElement?.getAttribute('aria-label')||document.activeElement?.textContent?.trim()?.slice(0,80)||''}));row.tabPath.push(f);if(f.id===target){reached=true;break}}
   assert.ok(reached,'native Tab must reach the real source owner');row.tabCount=row.tabPath.length;row.ownerLabel=await trigger.innerText();await capture('tab-owner');
   await page.keyboard.press('Enter');const input=page.getByTestId('direct-scalar-value-freqHz');await input.waitFor({state:'visible'});assert.equal(Number(await input.inputValue()),2);
   let reachedInput=false;for(let i=0;i<12;i++){if(await input.evaluate(e=>document.activeElement===e)){reachedInput=true;break}await page.keyboard.press('Tab')}
   assert.ok(reachedInput,'native Tab must reach frequency without programmatic focus');
   await page.keyboard.press('Control+A');await page.keyboard.type('0.5');assert.equal(Number(await input.inputValue()),.5);await capture('frequency-draft');
   await page.keyboard.press('Escape');await input.waitFor({state:'hidden'});assert.equal(await trigger.evaluate(e=>document.activeElement===e),true,'focus returns to source owner');
   const after=await frame();for(const k of ['waveform','freqHz','t','uPeakV','uRmsV','uInstV','sourceEmfV','currentA','pInstW','pAvgW','fluxWb'])assert.equal(after[k],before[k],k+' unchanged on cancel');
   row.before=Object.fromEntries(['freqHz','t','uPeakV','uRmsV','uInstV','sourceEmfV','currentA','pInstW','pAvgW','fluxWb'].map(k=>[k,before[k]]));row.expected={peak,rms};row.after=Object.fromEntries(Object.keys(row.before).map(k=>[k,after[k]]));assert.deepEqual(row.errors,[]);await capture('cancelled');row.status='PASS_SCOPED_NATIVE_TAB_CANCEL';
  }catch(e){row.error=String(e.stack||e);await capture('HOLD').catch(()=>{})}finally{await ctx.close()}
 }
}finally{await browser.close();await new Promise(r=>server.server.close(r))}
report.status=report.rows.length===2&&report.rows.every(r=>r.status.startsWith('PASS'))?'PASS_SCOPED':'HOLD';fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));if(report.status==='HOLD')process.exitCode=1;
