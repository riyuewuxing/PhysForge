import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const model='stse-em-devices-suite',preset='flowmeter-open-circuit',out='artifacts/dot-s02-flow-speed-terra';
fs.mkdirSync(out,{recursive:true});
const html=path.resolve(out,'n02.html');
execFileSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',model,'--preset',preset,'--out',html],{stdio:'inherit',timeout:150000});
const sha=b=>createHash('sha256').update(b).digest('hex'),source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const raw=fs.readFileSync(html);assert.ok(raw.length>0&&raw.length<=2500000);
const report={source,scope:'ONE approved ideal Flow/open-circuit classroom case. Native speed apply then restore, t=0; both hosts. No shared UI or other device modes.',file:{bytes:raw.length,sha256:sha(raw)},rows:[]};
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
  const snap=async()=>await canvas.evaluate(el=>JSON.parse(el.dataset.deviceRendered||'null'));
  const frameId=offline?'sf-canvas':'simulation-canvas';
  await page.waitForFunction(id=>{let s=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.deviceRendered||'null');return s?.device==='em-flowmeter'&&(s.demoTime??s.outerTime)===0},frameId);
  const value=async(key)=>Number(await page.getByTestId((offline?'sf-param-':'param-slider-')+key).inputValue());
  const assertPhysics=async(v,speed)=>{
    const B=await value('bFieldT'), D=await value('flowDiameterM'), actual=await value('particleSpeedMps');
    assert.equal(actual,speed);assert.equal((v.demoTime??v.outerTime),0);assert.equal(v.device,'em-flowmeter');
    assert.ok(Math.abs(v.flowVoltageMv-B*D*speed*1000)<1e-7);
    assert.ok(Math.abs(v.flowRateM3ps-Math.PI*D*D*speed/4)<1e-9);
    return {time:0,B,D,speed,flowVoltageMv:v.flowVoltageMv,flowRateM3ps:v.flowRateM3ps};
  };
  const before=await snap();row.before=await assertPhysics(before,100);await capture('before');
  const change=async n=>{
    const owner=page.getByTestId('direct-scalar-flowmeter-inputs');await owner.waitFor({state:'visible'});await owner.click();
    const input=page.getByTestId('direct-scalar-value-particleSpeedMps');await input.waitFor({state:'visible'});await input.fill(String(n));
    assert.equal(await input.evaluate(el=>el.checkValidity()),true);
    assert.equal(await value('particleSpeedMps'),n===200?100:200,'draft changed physical state before Apply');
    await input.locator('xpath=ancestor::form').locator('button[type="submit"]').click();
    await page.waitForFunction(({id,n,prefix})=>{
      let s=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.deviceRendered||'null');
      let i=document.querySelector('[data-testid="'+prefix+'particleSpeedMps"]');
      return s?.device==='em-flowmeter'&&(s.demoTime??s.outerTime)===0&&Number(i?.value)===n;
    }, {id:frameId,n,prefix:offline?'sf-param-':'param-slider-'});return snap();
  };
  const changed=await change(200);row.applied=await assertPhysics(changed,200);await capture('applied');
  const restored=await change(100);row.restored=await assertPhysics(restored,100);await capture('restored');
  assert.deepEqual(row.errors,[]);row.status='PASS_SCOPED_NATIVE_APPLY_RESTORE';
 }catch(e){row.error=String(e.stack||e);await capture('hold').catch(()=>{})}finally{await ctx.close()}
 }}finally{await browser.close();await new Promise(r=>server.server.close(r))}
report.status=report.rows.length===2&&report.rows.every(r=>r.status==='PASS_SCOPED_NATIVE_APPLY_RESTORE')?'PASS_SCOPED':'HOLD';
fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));if(report.status==='HOLD')process.exitCode=1;
