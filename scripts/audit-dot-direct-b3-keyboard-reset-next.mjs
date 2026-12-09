import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const out=path.resolve('artifacts/dot-direct-b3-keyboard-reset-next');
const model='builder-optics-ray',preset='tir-water-air',viewport={width:1024,height:768};
const sha=x=>createHash('sha256').update(x).digest('hex');
const report={source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),scope:'B3 TIR classroom: native keyboard object-local n1 change and simulation reset retaining edited material in paused t=0. One existing stock, no new preset or full-model acceptance.',rows:[]};
fs.mkdirSync(out,{recursive:true});
const html=path.join(out,'optics-tir.html');
execFileSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',model,'--preset',preset,'--out',html],{stdio:'inherit',timeout:150000});
const file=fs.readFileSync(html);assert.ok(file.length>0&&file.length<=2500000);
report.file={bytes:file.length,sha256:sha(file)};
const server=await startDistServer(),browser=await launchBrowser();
try {
 for(const host of ['web','file']) {
  const offline=host==='file',row={host,status:'HOLD',errors:[],images:[]};report.rows.push(row);
  const ctx=await browser.newContext({viewport,deviceScaleFactor:2,offline,locale:'zh-CN',serviceWorkers:'block'});
  const page=await ctx.newPage();page.setDefaultTimeout(12000);
  page.on('pageerror',e=>row.errors.push(e.message));
  page.on('request',q=>{if(/^https?:/i.test(q.url())&&(offline||!q.url().startsWith(server.origin+'/')))row.errors.push('external request')});
  await page.route('**/*',q=>/^https?:/i.test(q.request().url())&&(offline||!q.request().url().startsWith(server.origin+'/'))?q.abort():q.continue());
  const capture=async label=>{const name=host+'-'+label+'.png',b=await page.screenshot({path:path.join(out,name),animations:'disabled'});row.images.push({name,bytes:b.length,sha256:sha(b)});};
  try {
   await page.goto(offline?pathToFileURL(html).href:server.origin+'/PhysForge/?model='+model+'&preset='+preset,{waitUntil:'domcontentloaded'});
   if(!offline){const p=page.getByTestId('preset-select');await p.waitFor({state:'attached'});assert.equal(await p.inputValue(),preset)}
   else assert.equal(new URL(page.url()).protocol,'file:');
   const canvas=offline?'sf-canvas':'simulation-canvas',param=(offline?'sf-param-':'param-slider-')+'n1';
   const frame=()=>page.getByTestId(canvas).evaluate(e=>JSON.parse(e.dataset.b3Rendered||'null'));
   await page.waitForFunction(id=>{const f=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.b3Rendered||'null');return f?.mode==='tir-interface'&&f.t===0},canvas);
   const initial=await frame();row.initial={criticalAngleDeg:initial.criticalAngleDeg,n1:Number(await page.getByTestId(param).inputValue())};
   const trigger=page.getByTestId('direct-scalar-interface');await trigger.waitFor({state:'visible'});await trigger.focus();
   assert.equal(await trigger.evaluate(e=>document.activeElement===e),true);
   await page.keyboard.press('Enter');const input=page.getByTestId('direct-scalar-value-n1');await input.waitFor({state:'visible'});await input.focus();
   await page.keyboard.press('Control+A');await page.keyboard.type('1.65');
   assert.equal(await input.inputValue(),'1.65');assert.equal(await input.evaluate(e=>e.validity.valid),true);
   await capture('keyboard-draft');await page.keyboard.press('Enter');
   await page.waitForFunction(({canvas,param})=>{const f=JSON.parse(document.querySelector('[data-testid="'+canvas+'"]')?.dataset.b3Rendered||'null');return f?.mode==='tir-interface'&&f.t===0&&Math.abs(f.criticalAngleDeg-Math.asin(1/1.65)*180/Math.PI)<1e-5&&Math.abs(Number(document.querySelector('[data-testid="'+param+'"]')?.value)-1.65)<1e-8},{canvas,param});
   let edited=await frame();row.edited={n1:Number(await page.getByTestId(param).inputValue()),criticalAngleDeg:edited.criticalAngleDeg,expectedDeg:Math.asin(1/1.65)*180/Math.PI};await capture('edited');
   const reset=offline?page.getByRole('button',{name:'复位',exact:true}).first():page.getByTestId('btn-reset').first();await reset.click();
   await page.waitForFunction(({canvas,param})=>{const f=JSON.parse(document.querySelector('[data-testid="'+canvas+'"]')?.dataset.b3Rendered||'null');return f?.mode==='tir-interface'&&f.t===0&&Math.abs(f.criticalAngleDeg-Math.asin(1/1.65)*180/Math.PI)<1e-5&&Math.abs(Number(document.querySelector('[data-testid="'+param+'"]')?.value)-1.65)<1e-8},{canvas,param});
   const after=await frame();row.afterReset={n1:Number(await page.getByTestId(param).inputValue()),criticalAngleDeg:after.criticalAngleDeg,t:after.t};assert.deepEqual(row.errors,[]);await capture('after-reset');row.status='PASS_SCOPED_KEYBOARD_RESET';
  }catch(e){row.error=String(e.stack||e);await capture('HOLD').catch(()=>{})}finally{await ctx.close()}
 }
}finally{await browser.close();await new Promise(r=>server.server.close(r))}
report.status=report.rows.length===2&&report.rows.every(r=>r.status.startsWith('PASS'))?'PASS_SCOPED':'HOLD';
fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));
if(report.status==='HOLD')process.exitCode=1;
