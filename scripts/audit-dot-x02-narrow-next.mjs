import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';
import {execFileSync} from 'node:child_process';import {pathToFileURL} from 'node:url';import {createHash} from 'node:crypto';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const out='artifacts/x02-narrow-next',html=path.resolve(out,'x02.html'),model='exp-electrical-error-lab',preset='emf-voltmeter-across-source';
const sha=b=>createHash('sha256').update(b).digest('hex');
const report={source:process.env.GITHUB_SHA,preset,viewport:{width:390,height:640,dpr:1},status:'HOLD',rows:[]};
fs.mkdirSync(out,{recursive:true});let browser,server;
try{
 assert.equal(execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),report.source);
 execFileSync('node',['apps/singlefile-exporter/export.mjs','--model',model,'--preset',preset,'--out',html],{stdio:'inherit',timeout:300000});
 let b=fs.readFileSync(html);report.html={bytes:b.length,sha256:sha(b)};let st=await startDistServer();server=st.server;browser=await launchBrowser();report.browser=browser.version();
 for(let host of ['web','file']){let row={host,status:'HOLD',shots:[],errors:[]},ctx,page;report.rows.push(row);
  try{
   ctx=await browser.newContext({viewport:{width:390,height:640},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',offline:host==='file'});
   await ctx.route('**/*',r=>{let u=new URL(r.request().url());if(/^https?:$/.test(u.protocol)&&(host==='file'||u.origin!==st.origin)){row.errors.push('external '+u.href);return r.abort()}return r.continue()});
   page=await ctx.newPage();page.setDefaultTimeout(15000);page.on('pageerror',e=>row.errors.push(e.message));
   if(host==='web'){let u=new URL(st.origin);u.searchParams.set('model',model);u.searchParams.set('preset',preset);await page.goto(u.href,{waitUntil:'networkidle'});await page.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model)}
   else {await page.goto(pathToFileURL(html).href,{waitUntil:'domcontentloaded'});await page.getByTestId('singlefile-shell').waitFor()}
   const selector=host==='web'?'simulation-canvas':'sf-canvas',canvas=page.getByTestId(selector);
   await page.waitForFunction(id=>{let f=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.electricalErrorRendered||'null');return f?.mode==='emf-inner-outer'&&f?.t===0&&f?.r===1.5},selector,{timeout:20000});
   const read=()=>canvas.evaluate(e=>JSON.parse(e.dataset.electricalErrorRendered||'null'));
   row.before=await read();let d=row.before;
   assert.equal(d.E,3);assert.equal(d.r,1.5);assert.equal(d.rA,.4);assert.equal(d.rV,150);
   let expected={eFittedV:d.E*d.rV/(d.rV+d.r),rFittedOhm:d.r*d.rV/(d.rV+d.r)};
   assert.ok(Math.abs(d.emf.eFittedV-expected.eFittedV)<2e-6);assert.ok(Math.abs(d.emf.rFittedOhm-expected.rFittedOhm)<2e-6);row.oracle=expected;
   const shot=async n=>{let b=await page.screenshot({animations:'disabled'}),file=host+'-'+n+'.png';fs.writeFileSync(path.join(out,file),b);row.shots.push({file,bytes:b.length,sha256:sha(b)})};
   await shot('initial');let trigger=page.getByTestId('direct-scalar-emf-source-parameters');await trigger.waitFor({state:'visible'});await trigger.click();
   let input=page.getByTestId('direct-scalar-value-rInternalOhm');await input.waitFor({state:'visible'});await input.scrollIntoViewIfNeeded();
   let label=page.locator('label').filter({hasText:'电源真内阻'}).first();row.field={value:await input.inputValue(),label:await label.innerText(),min:await input.getAttribute('min'),max:await input.getAttribute('max'),step:await input.getAttribute('step'),rect:await input.boundingBox()};
   assert.ok(row.field.label.includes('Ω'),'visible native unit Ω missing');assert.equal(row.field.value,'1.5');
   const hit=await input.evaluate(e=>{let b=e.getBoundingClientRect(),top=document.elementFromPoint(b.left+b.width/2,b.top+b.height/2);return {inside:b.left>=0&&b.top>=0&&b.right<=innerWidth&&b.bottom<=innerHeight,hit:top===e,rect:b.toJSON()}});
   row.hit=hit;assert.ok(hit.inside&&hit.hit,'inner resistance editor not fully reachable on screen');
   await input.fill('1.8');row.draft=await input.inputValue();assert.equal(row.draft,'1.8');assert.deepEqual(await read(),row.before,'unsubmitted draft must not affect source or meters');
   await shot('draft');await input.press('Escape');assert.equal(await trigger.getAttribute('aria-expanded'),'false');assert.deepEqual(await read(),row.before,'Escape must leave all readbacks unchanged');
   row.focus=await page.evaluate(()=>document.activeElement?.getAttribute('data-testid'));assert.equal(row.focus,'direct-scalar-emf-source-parameters');
   await trigger.click();let restored=page.getByTestId('direct-scalar-value-rInternalOhm');await restored.waitFor({state:'visible'});await restored.scrollIntoViewIfNeeded();
   row.reopened=await restored.inputValue();assert.equal(row.reopened,'1.5','cancelled draft must be discarded');await shot('reopened');
   assert.deepEqual(await read(),row.before);assert.deepEqual(row.errors,[]);row.status='SCOPED_PASS';
  }catch(e){row.error=String(e?.stack||e);if(page)try{let b=await page.screenshot();let file=host+'-HOLD.png';fs.writeFileSync(path.join(out,file),b);row.shots.push({file,bytes:b.length,sha256:sha(b)})}catch{}}
  finally{await ctx?.close()}
 }
 report.status=report.rows.length===2&&report.rows.every(x=>x.status==='SCOPED_PASS')?'SCOPED_PASS':'HOLD';
}catch(e){report.error=String(e?.stack||e)}finally{
 await browser?.close();if(server)await new Promise(r=>server.close(r));
 let raw=JSON.stringify(report,null,2)+'\n';fs.writeFileSync(path.join(out,'report.json'),raw);fs.writeFileSync(path.join(out,'report.sha256'),sha(Buffer.from(raw))+'  report.json\n');console.log(raw);if(report.status==='HOLD')process.exitCode=1;
}
