import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const out=path.resolve('artifacts/dot-direct-b2-tab-cancel-next');
const model='builder-circuit-mna',preset='series-parallel-branches',viewport={width:560,height:800};
const sha=x=>createHash('sha256').update(x).digest('hex');
const report={source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),scope:'Compact existing series/parallel classroom: keyboard Tab reaches R1 component, native draft cancellation does not alter R1 or adjacent R2 or ideal circuit. No new stock.',rows:[]};
fs.mkdirSync(out,{recursive:true});
const html=path.join(out,'circuit.html');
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
   else {assert.equal(new URL(page.url()).protocol,'file:'); const panel=page.getByTestId('sf-parameter-panel');const toggle=page.getByTestId('sf-toggle-parameters');if(await panel.isVisible()&&await toggle.isVisible())await toggle.click()}
   const canvas=offline?'sf-canvas':'simulation-canvas',prefix=offline?'sf-param-':'param-slider-';
   const frame=()=>page.getByTestId(canvas).evaluate(e=>JSON.parse(e.dataset.b2Rendered||'null'));
   await page.waitForFunction(id=>{const f=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.b2Rendered||'null');return f?.topology==='series-parallel-dynamic'&&f.t===0},canvas);
   const vals=async()=>{if(!offline){const panel=page.getByTestId('right-control-panel');if(!await panel.isVisible()){const rail=page.getByTestId('rail-btn-parameters');if(await rail.isVisible())await rail.click();else {await page.getByTestId('btn-tools-menu').click();await page.getByTestId('btn-tools-parameter-panel').click()}await panel.waitFor({state:'visible'})}}
    const v={r1:Number(await page.getByTestId(prefix+'r1').inputValue()),r2:Number(await page.getByTestId(prefix+'r2').inputValue()),emf:Number(await page.getByTestId(prefix+'emf').inputValue()),r:Number(await page.getByTestId(prefix+'internalR').inputValue()),rp:Number(await page.getByTestId(prefix+'sliderR').inputValue())}; if(!offline)await page.getByTestId('btn-close-parameter-panel').click();return v};
   const before=await vals();assert.deepEqual(before,{r1:4,r2:6,emf:12,r:2,rp:3});
   const beforeFrame=await frame();assert.equal(beforeFrame.solutionDefined,1);assert.ok(Math.abs(beforeFrame.totalCurrent-1.5)<1e-7);
   const target='direct-scalar-circuit-r1',trigger=page.getByTestId(target);await trigger.waitFor({state:'visible'});let reached=false;
   for(let i=0;i<160;i++){await page.keyboard.press('Tab');let f=await page.evaluate(()=>({id:document.activeElement?.getAttribute('data-testid'),text:document.activeElement?.getAttribute('aria-label')||document.activeElement?.textContent?.trim()?.slice(0,80)||''}));row.tabPath.push(f);if(f.id===target){reached=true;break}}
   assert.ok(reached,'native Tab must reach the real R1 owner');row.tabCount=row.tabPath.length;row.ownerLabel=await trigger.innerText();await capture('tab-owner');
   await page.keyboard.press('Enter');const input=page.getByTestId('direct-scalar-value-r1');await input.waitFor({state:'visible'});assert.equal(await input.inputValue(),'4');
   let reachedInput=false;for(let i=0;i<10;i++){if(await input.evaluate(e=>document.activeElement===e)){reachedInput=true;break}await page.keyboard.press('Tab')}
   assert.ok(reachedInput,'Tab must reach corresponding R1 input without programmatic focus');
   await page.keyboard.press('Control+A');await page.keyboard.type('9');assert.equal(await input.inputValue(),'9');await capture('r1-draft');
   await page.keyboard.press('Escape');await input.waitFor({state:'hidden'});assert.equal(await trigger.evaluate(e=>document.activeElement===e),true,'focus returns to the same R1 owner');assert.deepEqual(await vals(),before);
   const after=await frame();for(const k of ['topology','t','solutionDefined','totalCurrent','terminalVoltage','branchCurrent1','branchCurrent2','outputPower'])assert.equal(after[k],beforeFrame[k],k+' unchanged on cancel');
   row.before=before;row.after=await vals();row.current=after.totalCurrent;row.tabFocusReturns=true;assert.deepEqual(row.errors,[]);await capture('cancelled');row.status='PASS_SCOPED_NATIVE_TAB_CANCEL';
  }catch(e){row.error=String(e.stack||e);await capture('HOLD').catch(()=>{})}finally{await ctx.close()}
 }
}finally{await browser.close();await new Promise(r=>server.server.close(r))}
report.status=report.rows.length===2&&report.rows.every(r=>r.status.startsWith('PASS'))?'PASS_SCOPED':'HOLD';fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));if(report.status==='HOLD')process.exitCode=1;
