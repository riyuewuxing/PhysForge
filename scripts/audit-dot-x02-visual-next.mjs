import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';
import {execFileSync} from 'node:child_process';import {pathToFileURL} from 'node:url';import {createHash} from 'node:crypto';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const out='artifacts/x02-visual-next',html=path.resolve(out,'x02.html'),model='exp-electrical-error-lab',preset='emf-voltmeter-across-source';
const sha=b=>createHash('sha256').update(b).digest('hex');
const report={source:process.env.GITHUB_SHA,preset,viewport:{width:390,height:640,dpr:1},status:'HOLD',rows:[]};
fs.mkdirSync(out,{recursive:true});let browser,server;
try{
 assert.equal(execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),report.source);
 execFileSync('node',['apps/singlefile-exporter/export.mjs','--model',model,'--preset',preset,'--out',html],{stdio:'inherit',timeout:300000});
 let b=fs.readFileSync(html);report.html={bytes:b.length,sha256:sha(b)};let st=await startDistServer();server=st.server;browser=await launchBrowser();report.browser=browser.version();
 for(let spec of [{host:'web',width:390,height:640},{host:'file',width:390,height:640},{host:'web',width:1280,height:720},{host:'file',width:1280,height:720}]){let {host,width,height}=spec;let row={host,width,height,status:'HOLD',shots:[],errors:[]},ctx,page;report.rows.push(row);
  try{
   ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',offline:host==='file'});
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
   const shot=async n=>{let b=await page.screenshot({animations:'disabled'}),file=host+'-'+width+'x'+height+'-'+n+'.png';fs.writeFileSync(path.join(out,file),b);row.shots.push({file,bytes:b.length,sha256:sha(b)})};
   await shot('initial'); assert.deepEqual(row.errors,[]); row.status='SCOPED_PASS';
  }catch(e){row.error=String(e?.stack||e);if(page)try{let b=await page.screenshot();let file=host+'-HOLD.png';fs.writeFileSync(path.join(out,file),b);row.shots.push({file,bytes:b.length,sha256:sha(b)})}catch{}}
  finally{await ctx?.close()}
 }
 report.status=report.rows.length===4&&report.rows.every(x=>x.status==='SCOPED_PASS')?'SCOPED_PASS':'HOLD';
}catch(e){report.error=String(e?.stack||e)}finally{
 await browser?.close();if(server)await new Promise(r=>server.close(r));
 let raw=JSON.stringify(report,null,2)+'\n';fs.writeFileSync(path.join(out,'report.json'),raw);fs.writeFileSync(path.join(out,'report.sha256'),sha(Buffer.from(raw))+'  report.json\n');console.log(raw);if(report.status==='HOLD')process.exitCode=1;
}

// Recheck corrected label lanes against the four same host/size controls.
