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
  let legacyCalls=0,diagnosticCalls=0,diagnosticWrong=false;
  const legacyScene={schemaVersion:'2.0',modelId:'modern-photoelectric-compton',params:{mode:'photoelectric',cathodeMetal:'custom',customWorkFunctionEv:2.36,wavelengthNm:405,intensityRel:1,freezeRefEnabled:false}};
  let proposal={schemaVersion:'1.0',status:'candidate',kind:'rc-charge',quantities:{
    emf:{value:12,unit:'V'},internalR:{value:1,unit:'Ω'},r1:{value:9,unit:'Ω'},capacitance:{value:50,unit:'mF'},time:{value:500,unit:'ms'}
  },unresolved:[]};
  await context.route('**/*',async route=>{
    const req=route.request(),url=req.url();
    if(url.startsWith(origin+'/'))return route.continue();
    if(url===fixture&&req.method()==='OPTIONS')return route.fulfill({status:204,headers:{'access-control-allow-origin':origin,'access-control-allow-methods':'POST, OPTIONS','access-control-allow-headers':'authorization, content-type'}});
    if(url===fixture&&req.method()==='POST'){
      const body=req.postDataJSON();
      if(body.messages.at(-1).content.startsWith('【PhysForge 自检 RC-1】')){
        diagnosticCalls++;assert.equal(req.headers().authorization,'Bearer '+key);
        const sample={schemaVersion:'1.0',status:'candidate',kind:'rc-charge',quantities:{
          emf:{value:12,unit:'V'},internalR:{value:1,unit:'Ω'},r1:{value:9,unit:'Ω'},capacitance:{value:50,unit:'mF'},
          time:{value:diagnosticWrong?600:500,unit:'ms'}},unresolved:[]};
        return route.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':origin},body:JSON.stringify({choices:[{finish_reason:'stop',message:{content:JSON.stringify(sample)}}]})});
      }
      if(!body.messages[0].content.includes('禁止输出 confirmed')){
        assert(body.messages[0].content.includes('SceneDSL'));assert.equal(req.headers().authorization,'Bearer '+key);legacyCalls++;
        return route.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':origin},body:JSON.stringify({choices:[{finish_reason:'stop',message:{content:JSON.stringify(legacyScene)}}]})});
      }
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
  await page.getByTestId('intent-event-reference').waitFor();
  await page.getByTestId('intent-verification-result').scrollIntoViewIfNeeded();
  await page.screenshot({path:out+'/pendulum-event.png'});
  // L3 physics subset: finite-angle period and the first upward crossing are distinct.
  await kind.selectOption('pendulum-period');await page.getByTestId('btn-intent-example').click();
  await confirm.check();await verify.click();await valid();
  assert((await page.getByTestId('intent-checks').innerText()).includes('2.1539728'));
  await page.getByTestId('intent-verification-result').scrollIntoViewIfNeeded();await page.screenshot({path:out+'/l3-pendulum-period.png'});
  await kind.selectOption('pendulum-first-upward');await page.getByTestId('btn-intent-example').click();
  await confirm.check();await verify.click();await valid();
  assert((await page.getByTestId('intent-event').innerText()).includes('首次向上穿零'));
  await page.getByTestId('intent-verification-result').scrollIntoViewIfNeeded();await page.screenshot({path:out+'/l3-pendulum-first-upward.png'});
  // New domains: actual Worker verification, not provider claims.
  for(const [template,expected,shot] of [
    ['optics-grating-first-order','0.81056947','l3-optics-grating'],
    ['optics-wedge-spacing','0.0016873607','l3-optics-wedge'],
    ['optics-newton-first-dark','0.0010853570','l3-optics-newton'],
    ['ripple-field-clock','240.00000','l3-ripple-clock'],
    ['cart-force-balance','3.0949231','l3-cart-force'],
    ['synthetic-ticker-tape','0.54000000','l3-synthetic-tape'],
    ['emf-voltmeter-loading','11.952191','l3-emf-loading'],
    ['half-bias-exact','117.60000','l3-half-bias']
  ]){
    await kind.selectOption(template);await page.getByTestId('btn-intent-example').click();
    await confirm.check();await verify.click();await valid();
    assert((await page.getByTestId('intent-checks').innerText()).includes(expected),template+' missing actual result '+expected);
    if(template!=='ripple-field-clock')await page.getByTestId('intent-initial-target').waitFor();
    await page.getByTestId('intent-verification-result').scrollIntoViewIfNeeded();await page.screenshot({path:out+'/'+shot+'.png'});
  }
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
  await kind.selectOption('compton-free-electron');await page.getByTestId('btn-intent-example').click();
  await confirm.check();await verify.click();await valid();
  assert((await page.getByTestId('intent-checks').innerText()).includes('2.4263102'));
  await page.getByTestId('intent-verification-result').scrollIntoViewIfNeeded();await page.screenshot({path:out+'/compton-verified.png'});
  await page.getByTestId('intent-value-scatterAngleDeg').fill('0');await confirm.check();await verify.click();await valid();
  assert((await page.getByTestId('intent-checks').innerText()).includes('未定义'));
  await kind.selectOption('lc-undamped');await page.getByTestId('btn-intent-example').click();
  await confirm.check();await verify.click();await valid();
  assert((await page.getByTestId('intent-checks').innerText()).includes('1.2500000'));
  await page.getByTestId('intent-verification-result').scrollIntoViewIfNeeded();await page.screenshot({path:out+'/lc-verified.png'});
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
  const duplicate=text.replace('"value": 12','"value": 999, "value": 12');assert.notEqual(duplicate,text);
  await importText(duplicate);await page.getByTestId('intent-error').filter({hasText:'重复字段'}).waitFor();
  assert.equal(await page.getByTestId('btn-apply-verified-intent').count(),0);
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
  proposal={schemaVersion:'1.0',status:'ambiguous',reason:'缺少电容初态和开关条件',options:[{kind:'rc-charge',reason:'可能为充电'},{kind:'rc-discharge',reason:'可能为放电'}]};
  await prompt.fill('RC 电路 500 ms，未说明电容初态');
  await page.getByTestId('btn-extract-intent').click();
  await page.getByTestId('intent-ambiguity').waitFor();
  assert.equal(await kind.inputValue(),'');assert.equal(await verify.count(),0);
  await page.getByTestId('intent-ambiguity').scrollIntoViewIfNeeded();await page.screenshot({path:out+'/ambiguous-intent.png'});
  await page.getByTestId('intent-option-rc-discharge').click();
  assert.equal(await page.getByTestId('intent-value-time').inputValue(),'');assert.equal(await confirm.isChecked(),false);
  await page.getByTestId('btn-reject-intent').click();await page.getByTestId('intent-rejected').waitFor();assert.equal(await kind.inputValue(),'');
  assert.equal(await page.getByTestId('btn-apply-verified-intent').count(),0);assert.equal(calls.length,3);
  const userPrompt=await prompt.inputValue(),modelBeforeCheck=await page.getByTestId('app-shell').getAttribute('data-model-id');
  await page.getByTestId('btn-provider-fixture-check').click();
  const diagnostic=page.getByTestId('provider-fixture-result');
  await page.locator('[data-testid=provider-fixture-result][data-check-status=matched]').waitFor();
  assert.equal(diagnosticCalls,1);assert.equal(calls.length,3);assert.equal(await prompt.inputValue(),userPrompt);
  assert.equal(await kind.inputValue(),'');assert.equal(await page.getByTestId('app-shell').getAttribute('data-model-id'),modelBeforeCheck);
  await diagnostic.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/provider-fixture-matched.png'});
  const checkDownload=page.waitForEvent('download');await page.getByTestId('btn-export-provider-check').click();
  const checkText=await readFile(await (await checkDownload).path(),'utf8');
  assert(!checkText.includes(key)&&!checkText.includes('fixture-physforge.example')&&!checkText.includes(userPrompt)&&!checkText.includes('quantities'));
  assert.equal(JSON.parse(checkText).status,'matched');await writeFile(out+'/provider-check-mock-receipt.json',checkText);
  diagnosticWrong=true;await page.getByTestId('btn-provider-fixture-check').click();
  await page.locator('[data-testid=provider-fixture-result][data-check-status=mismatch]').waitFor();
  assert.equal(diagnosticCalls,2);assert.equal(await kind.inputValue(),'');
  await page.getByTestId('byok-model').fill('fixture-next');assert.equal(await diagnostic.count(),0);
  await page.getByTestId('byok-model').fill('fixture');
  // A provider can omit its unresolved list; local review must still show missing g.
  proposal={schemaVersion:'1.0',status:'candidate',kind:'pendulum-period',
    quantities:{lengthL:{value:1,unit:'m'},initialAngleDeg:{value:5,unit:'°'}},unresolved:[]};
  await prompt.fill('我的单摆长 1 m，初角 5°，它的周期是多少？');
  await page.getByTestId('btn-extract-intent').click();
  await page.getByTestId('intent-unresolved').filter({hasText:'缺少 重力加速度'}).waitFor();
  assert.equal(await page.getByTestId('intent-value-gravityG').inputValue(),'');assert(await verify.isDisabled());
  await confirm.check();await verify.click();
  await page.getByTestId('intent-error').filter({hasText:'缺少必要条件'}).waitFor();
  assert.equal(await confirm.isChecked(),false);assert(await verify.isDisabled());
  assert((await page.getByTestId('intent-unresolved').innerText()).includes('须核对和解决'));
  assert.equal(await page.getByTestId('btn-apply-verified-intent').count(),0);assert.equal(calls.length,4);
  await page.getByTestId('intent-unresolved').scrollIntoViewIfNeeded();await page.screenshot({path:out+'/l3-local-missing-review.png'});
  await page.setViewportSize({width:390,height:844});
  await kind.selectOption('rc-charge');await page.getByTestId('btn-intent-example').click();await confirm.check();await verify.click();await valid();
  const panel=page.getByTestId('controlled-intent-panel');const rect=await panel.boundingBox();assert(rect&&rect.x>=0&&rect.x+rect.width<=391);
  await page.getByTestId('btn-apply-verified-intent').scrollIntoViewIfNeeded();await page.screenshot({path:out+'/narrow-verified.png'});
  await confirm.uncheck();assert.equal(await page.getByTestId('btn-apply-verified-intent').count(),0);
  await page.setViewportSize({width:1280,height:900});
  await prompt.fill('光电效应演示');await page.getByTestId('btn-run-ai-copilot').click();
  await page.getByTestId('byok-run-status').filter({hasText:'仅演示候选，未验证题意'}).waitFor({timeout:40000});
  assert.equal(legacyCalls,1);assert.equal(await page.getByTestId('btn-apply-verified-intent').count(),0);
  assert.equal(await page.getByTestId('app-shell').getAttribute('data-model-id'),'mech-block-conveyor');
  await page.getByTestId('btn-apply-ai-scene').click();
  await page.waitForFunction(()=>document.querySelector('[data-testid=app-shell]')?.getAttribute('data-model-id')==='modern-photoelectric-compton');
  // Real IndexedDB write/read, reload, palette route and re-confirmation.
  await open();await kind.selectOption('rc-charge');await page.getByTestId('btn-intent-example').click();
  await page.getByTestId('intent-value-capacitance').fill('50');await page.getByTestId('intent-unit-capacitance').fill('mF');
  await confirm.check();await verify.click();await valid();
  await page.getByTestId('btn-save-intent-vault').click();
  await page.getByTestId('intent-vault-saved').filter({hasText:'已保存至 Vault，并已回读'}).waitFor();
  await page.getByTestId('intent-vault-saved').scrollIntoViewIfNeeded();await page.screenshot({path:out+'/vault-intent-saved.png'});
  // An existing saved evidence must be reused, not duplicated by the lesson handoff.
  await page.getByTestId('btn-intent-create-lesson').click();
  await page.getByTestId('intent-lesson-saved').filter({hasText:'已创建独立课件草稿与源证据并回读'}).waitFor({timeout:40000});
  assert(await page.getByTestId('btn-intent-create-lesson').isDisabled());
  await page.getByTestId('intent-lesson-saved').scrollIntoViewIfNeeded();
  await page.screenshot({path:out+'/intent-lesson-created.png'});
  await page.reload();await page.getByTestId('app-shell').waitFor({timeout:60000});
  const modelBeforeVault=await page.getByTestId('app-shell').getAttribute('data-model-id');
  await page.keyboard.press('Control+k');await page.getByTestId('command-palette-input').fill('AI 验证证据');
  await page.getByTestId('command-palette-input').fill('AI 来源课件草稿');
  const lessonItem=page.locator('[data-testid^="palette-item-vault:lesson:"]').filter({hasText:'AI 来源课件草稿'});
  await lessonItem.click();
  const lessonEditor=page.getByTestId('lesson-draft-panel');await lessonEditor.waitFor();
  await page.getByTestId('lesson-private-scene-notes').locator('summary').click();
  const notes=await page.getByTestId('lesson-private-scene-notes').innerText();
  assert(notes.includes('历史来源，不是课件认证')&&notes.includes('证据 SHA-256'));
  await page.getByTestId('lesson-private-scene-notes').scrollIntoViewIfNeeded();
  await page.screenshot({path:out+'/intent-lesson-teacher-notes.png'});
  await lessonEditor.locator('summary').filter({hasText:'课件分享与备份'}).click();
  const studentPending=page.waitForEvent('download');await page.getByTestId('btn-lesson-share-student').click();
  const studentText=await readFile(await (await studentPending).path(),'utf8');
  assert(!studentText.includes('证据 SHA-256')&&!studentText.includes('intent-evidence:'));
  const studentLesson=JSON.parse(studentText).lesson;
  assert.equal(studentLesson.segments[0].scene.modelId,'builder-circuit-mna');
  assert.equal(studentLesson.segments[0].scene.params.capacitance,.05);
  await page.getByLabel('确认导出私密教师版').check();
  const teacherPending=page.waitForEvent('download');await page.getByTestId('btn-lesson-share-teacher').click();
  const teacherText=await readFile(await (await teacherPending).path(),'utf8');
  assert(teacherText.includes('证据 SHA-256')&&teacherText.includes('intent-evidence:'));
  assert(!teacherText.includes(key)&&!teacherText.includes('fixture-physforge.example'));
  await writeFile(out+'/intent-lesson-student.json',studentText);await writeFile(out+'/intent-lesson-teacher.json',teacherText);
  await page.getByTestId('command-palette-input').fill('AI 验证证据');
  const stored=page.locator('[data-testid^="palette-item-vault:intent-evidence:"]');
  await stored.waitFor();assert.equal(await stored.count(),1);
  const zipPending=page.waitForEvent('download');await page.getByTestId('btn-vault-export-zip').click();
  const zipDownload=await zipPending;const zipBytes=await readFile(await zipDownload.path());
  assert(zipBytes.byteLength>100);await writeFile(out+'/intent-vault-backup.zip',zipBytes);
  await stored.click();await page.getByTestId('intent-replay-state').waitFor();
  assert.equal(await prompt.inputValue(),'');
  assert.equal(await confirm.isChecked(),false);assert(await verify.isDisabled());
  assert.equal(await page.getByTestId('btn-apply-verified-intent').count(),0);
  assert.equal(await page.getByTestId('intent-unit-capacitance').inputValue(),'mF');
  assert.equal(await page.getByTestId('app-shell').getAttribute('data-model-id'),modelBeforeVault);
  await confirm.check();await verify.click();await valid();
  await page.getByTestId('intent-replay-state').filter({hasText:'重放一致'}).waitFor();
  await page.getByTestId('intent-replay-state').scrollIntoViewIfNeeded();await page.screenshot({path:out+'/vault-intent-reopened.png'});
  // A second origin storage context is initially empty; restore actual ZIP then replay.
  const restoredContext=await browser.newContext({viewport:{width:1280,height:900},serviceWorkers:'block'});
  const restoredPage=await restoredContext.newPage();restoredPage.on('pageerror',e=>errors.push(e.message));
  await restoredContext.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
  await restoredPage.goto(root);await restoredPage.getByTestId('app-shell').waitFor({timeout:60000});
  await restoredPage.keyboard.press('Control+k');await restoredPage.getByTestId('command-palette-input').fill('AI 验证证据');
  const restoredItem=restoredPage.locator('[data-testid^="palette-item-vault:intent-evidence:"]');
  assert.equal(await restoredItem.count(),0);
  await restoredPage.locator('input[accept=".zip"]').setInputFiles({name:'backup.zip',mimeType:'application/zip',buffer:zipBytes});
  await restoredPage.getByTestId('vault-status').filter({hasText:'已从 ZIP 恢复'}).waitFor();
  await restoredItem.click();await restoredPage.getByTestId('intent-replay-state').waitFor();
  assert.equal(await restoredPage.getByTestId('intent-confirmed').isChecked(),false);
  assert.equal(await restoredPage.getByTestId('btn-apply-verified-intent').count(),0);
  await restoredPage.getByTestId('intent-confirmed').check();await restoredPage.getByTestId('btn-verify-intent').click();
  await restoredPage.locator('[data-testid=intent-verification-result][data-verification-status=verified]').waitFor({timeout:40000});
  await restoredPage.getByTestId('intent-replay-state').filter({hasText:'重放一致'}).waitFor();
  await restoredPage.getByTestId('intent-replay-state').scrollIntoViewIfNeeded();await restoredPage.screenshot({path:out+'/vault-intent-zip-restored.png'});
  await restoredContext.close();
  // Explicit handoff from the fresh RC verification: no previous telemetry.
  await page.getByTestId('btn-intent-open-analysis').click();
  await page.getByTestId('analysis-lab-drawer').waitFor({timeout:40000});
  assert.equal(await page.getByTestId('app-shell').getAttribute('data-model-id'),'builder-circuit-mna');
  await page.getByTestId('lab-intent-baseline').filter({hasText:'不继承 AI 验证结论'}).waitFor();
  assert.equal(await page.getByTestId('lab-sweep-result').count(),0);
  await page.getByTestId('lab-sweep-param').selectOption('r1');
  await page.getByTestId('lab-sweep-count').fill('3');await page.getByTestId('lab-sweep-steps').fill('60');
  await page.getByTestId('btn-lab-sweep-run').click();
  await page.getByTestId('lab-sweep-result').waitFor({timeout:40000});
  const sweepPending=page.waitForEvent('download');await page.getByTestId('btn-lab-export-sweep').click();
  const sweepText=await readFile(await (await sweepPending).path(),'utf8'),sweep=JSON.parse(sweepText);
  assert.equal(sweep.modelId,'builder-circuit-mna');assert.equal(sweep.baseParams.capacitance,.05);
  assert.equal(sweep.requestedSteps,60);assert.equal(sweep.points.length,3);
  assert(!sweepText.includes(key)&&!sweepText.includes('fixture-physforge.example'));
  await writeFile(out+'/intent-sweep.json',sweepText);
  await page.getByTestId('lab-sweep-source-intent').filter({hasText:'不继承验证状态'}).waitFor();
  await page.screenshot({path:out+'/intent-sweep-handoff.png'});
  await page.getByTestId('lab-asset-title').fill('AI 初态来源 · RC 扫描');
  await page.getByTestId('btn-lab-save-sweep').click();
  const notice=page.getByTestId('lab-asset-notice').filter({hasText:'已保存独立实验快照'});
  await notice.waitFor();
  const linkedId=await notice.getAttribute('data-experiment-id');assert(linkedId);
  await page.getByTestId('tab-lab-saved').click();
  const linked=page.getByTestId('lab-asset-'+linkedId);await linked.waitFor();
  assert((await linked.innerText()).includes('含独立历史 AI 来源'));
  const linkedPending=page.waitForEvent('download');await page.getByTestId('lab-asset-backup-'+linkedId).click();
  const linkedBytes=await readFile(await (await linkedPending).path());await writeFile(out+'/intent-linked-sweep.zip',linkedBytes);
  await page.getByTestId('btn-close-analysis-lab').click();
  // The selective archive contains only the sweep; its source is embedded.
  const linkedContext=await browser.newContext({viewport:{width:1280,height:900},serviceWorkers:'block'});
  const linkedPage=await linkedContext.newPage();linkedPage.on('pageerror',e=>errors.push(e.message));
  await linkedContext.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
  await linkedPage.goto(root);await linkedPage.getByTestId('app-shell').waitFor({timeout:60000});
  const beforeLinked=await linkedPage.getByTestId('app-shell').getAttribute('data-model-id');
  await linkedPage.keyboard.press('Control+k');await linkedPage.getByTestId('command-palette-input').fill('AI 初态来源');
  await linkedPage.locator('input[accept=".zip"]').setInputFiles({name:'linked.zip',mimeType:'application/zip',buffer:linkedBytes});
  await linkedPage.getByTestId('vault-status').filter({hasText:'已从 ZIP 恢复 1 条'}).waitFor();
  await linkedPage.getByTestId('palette-item-vault:experiment:'+linkedId).click();
  await linkedPage.locator('[data-testid=lab-sweep-replay][data-replay-status=success]').waitFor({timeout:40000});
  await linkedPage.getByTestId('lab-sweep-source-intent').waitFor();
  assert.equal(await linkedPage.getByTestId('app-shell').getAttribute('data-model-id'),beforeLinked);
  await linkedPage.getByTestId('lab-sweep-source-intent').scrollIntoViewIfNeeded();
  await linkedPage.screenshot({path:out+'/intent-linked-sweep-restored.png'});
  await linkedPage.getByTestId('btn-lab-reopen-intent-source').click();
  await linkedPage.getByTestId('intent-replay-state').waitFor();
  assert.equal(await linkedPage.getByTestId('intent-confirmed').isChecked(),false);
  assert.equal(await linkedPage.getByTestId('btn-apply-verified-intent').count(),0);
  assert.equal(await linkedPage.getByTestId('intent-unit-capacitance').inputValue(),'mF');
  await linkedPage.getByTestId('intent-confirmed').check();await linkedPage.getByTestId('btn-verify-intent').click();
  await linkedPage.getByTestId('intent-replay-state').filter({hasText:'重放一致'}).waitFor({timeout:40000});
  await linkedPage.screenshot({path:out+'/intent-linked-source-reverified.png'});
  await linkedContext.close();
  await open();
  // Actual SI scene load: do not silently clamp a 10 µF, 1 kΩ + 1 kΩ RC.
  await kind.selectOption('rc-lab-charge');await page.getByTestId('btn-intent-example').click();
  for(const [name,value,unit] of [['internalR','1','kΩ'],['r1','1','kΩ'],['capacitance','10','µF'],['time','10','ms']]){
    await page.getByTestId('intent-value-'+name).fill(value);await page.getByTestId('intent-unit-'+name).fill(unit);
  }
  await confirm.check();await verify.click();await valid();
  assert((await page.getByTestId('intent-checks').innerText()).includes('3.5412241'));
  const labPending=page.waitForEvent('download');await page.getByTestId('btn-export-verified-intent').click();
  const labText=await readFile(await (await labPending).path(),'utf8'),labEvidence=JSON.parse(labText);
  assert.equal(labEvidence.record.scene.params.r1,1000);
  assert.equal(labEvidence.record.scene.params.internalR,1000);
  assert(Math.abs(labEvidence.record.scene.params.capacitance-1e-5)<1e-15);
  assert(Math.abs(labEvidence.record.actualTimeSeconds-.01)<1e-10);
  await writeFile(out+'/l3-rc-evidence.json',labText);
  await page.getByTestId('intent-verification-result').scrollIntoViewIfNeeded();await page.screenshot({path:out+'/l3-rc-verified.png'});
  await page.getByTestId('btn-apply-verified-intent').click();
  await page.waitForFunction(()=>document.querySelector('[data-testid=app-shell]')?.getAttribute('data-model-id')==='builder-circuit-mna');
  const labSlider=page.getByTestId('param-slider-capacitance');
  await labSlider.waitFor();assert(Math.abs(Number(await labSlider.inputValue())-1e-5)<1e-15);
  assert.equal(await labSlider.getAttribute('min'),'0.000001');
  assert.equal(await page.getByTestId('param-slider-r1').inputValue(),'1000');
  assert((await page.getByTestId('param-value-capacitance').innerText()).includes('0.000010'));
  assert.equal(await page.getByTestId('b2-capCurrent').innerText(),'4.500 mA');
  assert.equal(await page.getByTestId('b2-capCharge').innerText(),'0.000 µC');
  await page.screenshot({path:out+'/l3-rc-applied.png'});
  // Apply the newly verified scenes to the real workbench, not just Worker output.
  for(const [template,model] of [['optics-grating-first-order','optics-wave-interference'],['synthetic-ticker-tape','exp-mechanics-error-lab'],['emf-voltmeter-loading','exp-electrical-error-lab']]){
    await open();await kind.selectOption(template);await page.getByTestId('btn-intent-example').click();
    await confirm.check();await verify.click();await valid();
    await page.getByTestId('btn-apply-verified-intent').click();
    await page.waitForFunction(id=>document.querySelector('[data-testid=app-shell]')?.getAttribute('data-model-id')===id,model);
    if(template==='optics-grating-first-order'){
      const a=page.getByTestId('param-slider-slitWidthMicron'),d=page.getByTestId('param-slider-gratingPitchMicron');
      await a.waitFor();assert.equal(Number(await a.inputValue()),50);assert.equal(Number(await d.inputValue()),200);
      assert.equal(Number(await a.getAttribute('max')),50);assert.equal(Number(await d.getAttribute('max')),200);
      await page.screenshot({path:out+'/l3-optics-grating-applied.png'});
    }else if(template==='synthetic-ticker-tape'){
      const a=page.getByTestId('param-slider-syntheticAccelerationMps2');await a.waitFor();assert.equal(Number(await a.inputValue()),2.5);
      const canvas=page.locator('canvas[data-mechanics-error-rendered]');
      await page.waitForFunction(()=>{try{const v=JSON.parse(document.querySelector('canvas[data-mechanics-error-rendered]')?.getAttribute('data-mechanics-error-rendered')||'null');return v?.syntheticTapeOnly===true&&v.rawDots?.length===7;}catch{return false;}});
      const tape=JSON.parse(await canvas.getAttribute('data-mechanics-error-rendered'));
      assert(Math.abs(tape.rawDots[6].posCm-54)<1e-10);assert(!('fitA' in tape)&&!('curve' in tape));
      await page.screenshot({path:out+'/l3-synthetic-tape-applied.png'});
    }else{
      const E=page.getByTestId('param-slider-emfVolts');await E.waitFor();assert.equal(Number(await E.inputValue()),12);
      assert.equal(Number(await E.getAttribute('max')),12);await page.screenshot({path:out+'/l3-emf-applied.png'});
    }
  }
  assert.equal(calls.length,4);assert.equal(legacyCalls,1);assert.equal(diagnosticCalls,2);
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  Object.assign(result,{pass:true,conveyorChecks:checks,rcChecks,missingRejected:true,unitRejected:true,editInvalidated:true,
    actualWorkerCancellation:true,explicitApply:true,periodEvent:true,chaseVerified:true,projectileImpactVerified:true,halfWaveVerified:true,comptonVerified:true,comptonUndefinedZeroAngle:true,lcVerified:true,onlineProposalCalls:4,localMissingReview:true,legacyCalls,diagnosticCalls,providerFixtureMatched:true,providerFixtureMismatch:true,providerFixtureReceiptRedacted:true,ambiguousRejectedUntilChosen:true,explicitReject:true,narrowVerified:true,legacyExplicitApply:true,vaultIndexedDbReadback:true,vaultReloadReplay:true,vaultZipRestoreReplay:true,lessonPairReadback:true,lessonPrivateEvidenceRedaction:true,analysisInitialStateHandoff:true,linkedSweepSelectiveRestore:true,linkedSourceReconfirmed:true,l3PendulumFiniteAngle:true,l3FirstUpwardEvent:true,l3RcExactScene:true,l3OpticsAndExperiments:true,l3SceneApply:true,verificationCalls:0,selfConfirmRejected:true,duplicateEvidenceRejected:true,periodEventReference:true,evidenceExported:true,evidenceReplayed:true,tamperedEvidenceRejected:true,staleVersionRejected:true,reconfirmAfterDiscard:true,errors,external});
  console.log('V4_CONTROLLED_AI_BROWSER PASS');
}catch(error){if(page)await page.screenshot({path:out+'/failure.png'}).catch(()=>{});Object.assign(result,{error:String(error),errors,external});throw error;}
finally{await writeFile(out+'/result.json',JSON.stringify(result,null,2));await browser?.close();if(server.pid&&process.platform!=='win32'){try{process.kill(-server.pid,'SIGTERM')}catch{}}else server.kill();}
