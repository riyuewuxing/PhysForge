import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {gzipSync} from 'node:zlib';
import {chromium} from 'playwright';
import {setTimeout as delay} from 'node:timers/promises';
const origin='http://127.0.0.1:4173',root=origin+'/PhysForge/',out='artifacts/controlled-ai';
await mkdir(out,{recursive:true});
const html=await readFile('apps/web/dist/index.html','utf8');
const entry=html.match(/src="[^"]*assets\/(index-[^"]+\.js)"/)?.[1];
assert(entry);
const gzipKB=gzipSync(await readFile('apps/web/dist/assets/'+entry)).length/1024;
assert(gzipKB<350);
const server=spawn('pnpm',['--filter','@physforge/web','preview','--host','127.0.0.1','--port','4173','--strictPort'],{stdio:'inherit',detached:process.platform!=='win32',env:{...process.env,VITE_BASE_PATH:'/PhysForge/'}});
let browser,page;
const errors=[],external=[],calls=[];
const result={pass:false,gzipKB};
try{
  let ready=false;
  for(let i=0;i<120&&!ready;i++){if(server.exitCode!==null)throw Error('Preview exited');try{ready=(await fetch(root)).ok;}catch{}if(!ready)await delay(250);}
  assert(ready);
  browser=await chromium.launch({headless:true});
  const context=await browser.newContext({viewport:{width:1280,height:900},serviceWorkers:'block',acceptDownloads:true});
  const fixture='https://fixture-physforge.example/v1/chat/completions',key='fixture-controlled-intent-not-real';
  let proposal={schemaVersion:'1.0',status:'candidate',kind:'rc-charge',quantities:{
    emf:{value:12,unit:'V'},internalR:{value:1,unit:'Ω'},r1:{value:9,unit:'Ω'},capacitance:{value:50,unit:'mF'},time:{value:500,unit:'ms'}
  },unresolved:[]};
  await context.route('**/*',async route=>{
    const req=route.request(),url=req.url();
    if(url.startsWith(origin+'/'))return route.continue();
    if(url===fixture&&req.method()==='OPTIONS')return route.fulfill({status:204,headers:{'access-control-allow-origin':origin,'access-control-allow-methods':'POST, OPTIONS','access-control-allow-headers':'authorization, content-type'}});
    if(url===fixture&&req.method()==='POST'){
      const body=req.postDataJSON();
      calls.push({model:body.model,prompt:body.messages.at(-1).content,authorization:req.headers().authorization===('Bearer '+key)});
      assert.equal(body.stream,false);
      assert(body.messages[0].content.includes('禁止输出 confirmed'));
      return route.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':origin},body:JSON.stringify({choices:[{finish_reason:'stop',message:{content:JSON.stringify(proposal)}}]})});
    }
    if(/^https?:/.test(url)){external.push(url);return route.abort();}
    return route.continue();
  });
  page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
  await page.goto(root);
  const open=async()=>{
    await page.getByTestId('app-shell').waitFor({timeout:60000});
    await page.getByTestId('btn-tools-menu').click();
    await page.getByTestId('btn-ai-copilot-menu').click();
    await page.getByTestId('controlled-intent-panel').waitFor();
  };
  await open();
  const original=await page.getByTestId('app-shell').getAttribute('data-model-id');
  const prompt=page.getByTestId('ai-prompt-input');
  const kind=page.getByTestId('intent-kind'),confirm=page.getByTestId('intent-confirmed'),verify=page.getByTestId('btn-verify-intent');
  const valid=()=>page.locator('[data-testid=intent-verification-result][data-verification-status=verified]').waitFor({timeout:40000});
  await prompt.fill('kind=horizontal-conveyor\nmassBlock=2 kg\nmuBlockCarrier=0.25 1\nbeltVelocity=4 m/s\nblockInitialV=0 m/s\ntime=250 ms');
  await kind.selectOption('horizontal-conveyor'); // explicit manual draft starts empty
  assert.equal(await page.getByTestId('intent-value-massBlock').inputValue(),'');
  await confirm.check();await verify.click();
  await page.getByTestId('intent-error').filter({hasText:'缺少'}).waitFor();
  await page.getByTestId('btn-extract-intent').click();
  await page.getByTestId('intent-source').filter({hasText:'离线精确提取'}).waitFor();
  assert.equal(await page.getByTestId('intent-unit-time').inputValue(),'ms');
  assert(await verify.isDisabled());
  await page.getByTestId('intent-unit-time').fill('kg');
  await confirm.check();await verify.click();
  await page.getByTestId('intent-error').filter({hasText:'单位不兼容'}).waitFor();
  await page.getByTestId('intent-unit-time').fill('ms');
  await confirm.check();await verify.click();await valid();
  assert.equal(await page.getByTestId('app-shell').getAttribute('data-model-id'),original);
  const checks=await page.getByTestId('intent-checks').innerText();
  assert(checks.includes('0.61250000'));
  assert(checks.includes('0.076562500'));
  await page.getByTestId('intent-verification-result').scrollIntoViewIfNeeded();
  await page.screenshot({path:out+'/conveyor-verified.png'});
  await page.getByTestId('intent-value-time').fill('500');
  assert(await verify.isDisabled());
  assert.equal(await page.getByTestId('btn-apply-verified-intent').count(),0);
  // Real Worker startup cancellation, then a clean retry.
  const workerPattern=/\/assets\/aiAudit\.worker-[^/]+\.js(?:\?.*)?$/;
  let startedResolve,releaseResolve;
  const started=new Promise(resolve=>startedResolve=resolve),release=new Promise(resolve=>releaseResolve=resolve);
  const block=async route=>{startedResolve();await release;await route.continue().catch(()=>{});};
  await context.route(workerPattern,block);
  await confirm.check();await verify.click();
  await Promise.race([started,delay(10000).then(()=>{throw Error('Worker request not observed');})]);
  await page.getByTestId('btn-cancel-ai-task').click();
  releaseResolve();await context.unroute(workerPattern,block);
  await page.getByTestId('byok-run-status').filter({hasText:'任务已取消'}).waitFor();
  assert.equal(await page.getByTestId('btn-apply-verified-intent').count(),0);
  await verify.click();await valid();
  await page.getByTestId('btn-apply-verified-intent').click();
  await page.waitForFunction(()=>document.querySelector('[data-testid=app-shell]')?.getAttribute('data-model-id')==='mech-block-conveyor');
  await open();
  await kind.selectOption('small-angle-pendulum');await page.getByTestId('btn-intent-example').click();
  await confirm.check();await verify.click();await valid();
  await page.getByTestId('intent-event').waitFor();
  await page.getByTestId('intent-verification-result').scrollIntoViewIfNeeded();
  await page.screenshot({path:out+'/pendulum-event.png'});
  // New controlled domains: exact reaction/lock, a real terminal event, and rectified AC.
  await kind.selectOption('two-car-kinematics');await page.getByTestId('btn-intent-example').click();
  await confirm.check();await verify.click();await valid();
  const chaseChecks=await page.getByTestId('intent-checks').innerText();
  assert(chaseChecks.includes('30.000000')&&chaseChecks.includes('25.000000')&&chaseChecks.includes('5.0000000'));
  await page.getByTestId('intent-verification-result').scrollIntoViewIfNeeded();
  await page.screenshot({path:out+'/chase-verified.png'});
  await kind.selectOption('incline-projectile-impact');await page.getByTestId('btn-intent-example').click();
  await confirm.check();await verify.click();await valid();
  assert((await page.getByTestId('intent-event').innerText()).includes('撞击'));
  await page.getByTestId('intent-verification-result').scrollIntoViewIfNeeded();
  await page.screenshot({path:out+'/projectile-impact-verified.png'});
  await kind.selectOption('ac-half-wave-resistive');await page.getByTestId('btn-intent-example').click();
  await confirm.check();await verify.click();await valid();
  const acChecks=await page.getByTestId('intent-checks').innerText();
  assert(acChecks.includes('6.2831853')&&acChecks.includes('1.9739209'));
  await page.getByTestId('intent-verification-result').scrollIntoViewIfNeeded();
  await page.screenshot({path:out+'/ac-half-wave-verified.png'});
  // Online extraction is a single explicitly authorized, intercepted fixture.
  await page.getByTestId('byok-enabled').check();
  await page.getByTestId('byok-base-url').fill('https://fixture-physforge.example/v1');
  await page.getByTestId('byok-api-key').fill(key);
  await page.getByTestId('byok-model').fill('fixture');
  await prompt.fill('12 V 电源，内阻 1 Ω，9 Ω 电阻，50 mF 电容，从零充电 500 ms。');
  await page.getByTestId('btn-extract-intent').click();
  await page.getByTestId('intent-value-capacitance').waitFor();
  assert.equal(await page.getByTestId('intent-unit-capacitance').inputValue(),'mF');
  assert(await verify.isDisabled());
  assert.equal(calls.length,1);
  assert(calls[0].authorization);
  await confirm.check();await verify.click();await valid();
  assert.equal(calls.length,1); // verification does not call an LLM
  const rcChecks=await page.getByTestId('intent-checks').innerText();
  assert(rcChecks.includes('7.5854467'));
  await page.getByTestId('intent-verification-result').scrollIntoViewIfNeeded();
  await page.screenshot({path:out+'/rc-confirmed-verified.png'});
  const pending=page.waitForEvent('download');
  await page.getByTestId('btn-export-verified-intent').click();
  const downloaded=await pending;
  const text=await readFile(await downloaded.path(),'utf8');
  assert(!text.includes(key)&&!text.includes('fixture-physforge.example')&&!text.includes(calls[0].prompt));
  const evidence=JSON.parse(text);
  assert.equal(evidence.record.status,'verified');
  assert.equal(evidence.record.compiled.intent.quantities.capacitance.unit,'mF');
  assert.equal(evidence.record.scene.params.capacitance,.05);
  assert(Math.abs(evidence.record.actualTimeSeconds-.5)<1e-9);
  assert(Math.abs(evidence.record.checks.find(c=>c.observable==='capVoltage').actual-12*(1-Math.exp(-1)))<1e-8);
  await writeFile(out+'/verified-intent.json',text);
  // Import must never certify the file itself; require confirmation and a fresh Worker.
  const importer=page.getByTestId('intent-evidence-import');
  const importText=content=>importer.setInputFiles({name:'evidence.json',mimeType:'application/json',buffer:Buffer.from(content)});
  await importText(text);
  await page.getByTestId('intent-replay-state').waitFor();
  assert.equal(await confirm.isChecked(),false);
  assert(await verify.isDisabled());
  assert.equal(await page.getByTestId('btn-apply-verified-intent').count(),0);
  assert.equal(await page.getByTestId('intent-unit-capacitance').inputValue(),'mF');
  await confirm.check();await verify.click();await valid();
  await page.getByTestId('intent-replay-state').filter({hasText:'重放一致'}).waitFor();
  assert.equal(calls.length,1);
  await page.getByTestId('intent-replay-state').scrollIntoViewIfNeeded();
  await page.screenshot({path:out+'/evidence-replayed.png'});
  const changed=JSON.parse(text);changed.record.checks[0].actual=999;
  await importText(JSON.stringify(changed));await page.getByTestId('intent-replay-state').filter({hasText:'未被信任'}).waitFor();
  await confirm.check();await verify.click();
  await page.getByTestId('intent-error').filter({hasText:'不一致'}).waitFor();
  assert.equal(await page.getByTestId('btn-apply-verified-intent').count(),0);
  assert.equal(await confirm.isChecked(),false);
  const stale=JSON.parse(text);stale.record.modelVersion='different-version';
  await importText(JSON.stringify(stale));await page.getByTestId('intent-replay-state').waitFor();
  await confirm.check();await verify.click();
  await page.getByTestId('intent-error').filter({hasText:'版本已变化'}).waitFor();
  await page.getByTestId('btn-discard-intent-replay').click();
  assert(await verify.isDisabled());
  await confirm.check();await verify.click();await valid();
  assert.equal(calls.length,1);
  proposal={...proposal,confirmed:true};
  await page.getByTestId('btn-extract-intent').click();
  await page.getByTestId('intent-error').filter({hasText:'受控条件格式'}).waitFor();
  assert.equal(await page.getByTestId('btn-apply-verified-intent').count(),0);
  assert.equal(calls.length,2);
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  Object.assign(result,{pass:true,conveyorChecks:checks,rcChecks,missingRejected:true,unitRejected:true,editInvalidated:true,
    actualWorkerCancellation:true,explicitApply:true,periodEvent:true,chaseVerified:true,projectileImpactVerified:true,halfWaveVerified:true,onlineProposalCalls:2,verificationCalls:0,selfConfirmRejected:true,evidenceExported:true,evidenceReplayed:true,tamperedEvidenceRejected:true,staleVersionRejected:true,reconfirmAfterDiscard:true,errors,external});
  console.log('V4_CONTROLLED_AI_BROWSER PASS');
}catch(error){if(page)await page.screenshot({path:out+'/failure.png'}).catch(()=>{});Object.assign(result,{error:String(error),errors,external});throw error;}
finally{await writeFile(out+'/result.json',JSON.stringify(result,null,2));await browser?.close();if(server.pid&&process.platform!=='win32'){try{process.kill(-server.pid,'SIGTERM')}catch{}}else server.kill();}
