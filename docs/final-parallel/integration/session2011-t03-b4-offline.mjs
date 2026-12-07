
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';
import {launchBrowser} from '../../../scripts/visual-audit.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex');
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();assert.equal(source,process.env.GITHUB_SHA);
assert.ok(!fs.existsSync('simulations/stse-em-launch-regen-brake'));
const ledger=fs.readFileSync('docs/final-parallel/integration/candidate-evidence-ledger.tsv','utf8').trim().split('\n').slice(1).map(l=>l.split('\t'));
assert.equal(ledger.length,258);
const safe=ledger.filter(r=>r[9]==='INTEGRATED_SOURCE_PENDING_RUNTIME_AND_FINAL_GATES').map(r=>({model:r[1],preset:r[2]}));
assert.equal(safe.length,256);assert.equal(ledger.filter(r=>r[9]==='HOLD_ISOLATION').length,2);
assert.equal(new Set(safe.map(r=>r.model+'/'+r.preset)).size,256);
const models=[...new Set(safe.map(r=>r.model))].sort();assert.equal(models.length,42);
const target='builder-mechanics-lab';assert.ok(models.includes(target));const shards=[{models:[target],count:safe.filter(r=>r.model===target).length}];const shard=0;assert.equal(shards[0].count,6);
const out=path.resolve('artifacts/b4-fixed-offline');fs.mkdirSync(out,{recursive:true});
const report={source,product:'90a6cbf012fb95504eeeb4056f31274ce236bb0b',scope:'B4_ONLY_SIZE_FONT_AND_REAL_FILE_URL_REGRESSION',shard,shards,models:[],rows:[]};
const save=()=>fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));
const staticModels=new Set(['em-transformer-grid','optics-wave-interference','modern-photoelectric-compton','thermo-piston-gas-laws','thermo-cycles-kinetic-md','modern-rutherford-bohr','modern-nuclear-recoil-decay','comp-relativity-quantum-tunneling','exp-mechanics-error-lab']);
const viewport={width:1440,height:900};
const browser=await launchBrowser();
try{
for(const model of shards[shard].models){
 const presets=safe.filter(r=>r.model===model).map(r=>r.preset),file=path.join(out,model+'.html');
 const mr={model,presets,errors:[],external:[],status:'PENDING'};report.models.push(mr);
 let ctx;
 try{
  execFileSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',model,'--preset',[...presets].sort((a,b)=>b.length-a.length)[0],'--out',file],{stdio:'inherit',timeout:180000});
  mr.htmlBytes=fs.statSync(file).size;mr.htmlSha256=sha(fs.readFileSync(file));mr.file=path.basename(file);
  assert.ok(mr.htmlBytes<2500000,'unchanged B4 size threshold');
  const html=fs.readFileSync(file,'utf8'),font=fs.readFileSync('apps/singlefile-exporter/typography/b4-standalone-han.woff2'),license=fs.readFileSync('apps/singlefile-exporter/typography/b4-standalone-han.OFL.txt','utf8');
  assert.ok(html.includes(font.toString('base64')),'exact approved font bytes');
  const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  assert.ok(html.includes(escape(license)),'exact original OFL notice');
  assert.ok(html.includes('pf-b4-standalone-han-sha256')&&html.includes(sha(font)));
  mr.fontSha256=sha(font);mr.licenseSha256=sha(Buffer.from(license));mr.sizeHeadroom=2500000-mr.htmlBytes;
  const require=createRequire(path.resolve('apps/singlefile-exporter/package.json'));
  const katexDir=path.dirname(require.resolve('katex'));
  const css=fs.readFileSync(path.join(katexDir,'katex.min.css'),'utf8');
  const fontFiles=[...css.matchAll(/url\(["']?(fonts\/[^)'"]+\.woff2)["']?\)/g)].map(m=>m[1]);
  assert.equal(fontFiles.length,20,'original KaTeX WOFF2 inventory');
  const expectedHashes=fontFiles.map(f=>sha(fs.readFileSync(path.join(katexDir,f)))).sort();


  ctx=await browser.newContext({viewport,offline:true,serviceWorkers:'block',acceptDownloads:true,locale:'zh-CN'});
  const page=await ctx.newPage();page.setDefaultTimeout(8000);
  let active=null;
  const error=s=>{mr.errors.push(s);if(active)active.errors.push(s)};
  page.on('pageerror',e=>error(e.message));page.on('console',m=>{if(m.type()==='error')error(m.text())});
  page.on('request',r=>{if(/^https?:/.test(r.url())){mr.external.push(r.url());if(active)active.external.push(r.url())}});
  const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
  const shell=page.getByTestId('singlefile-shell'),canvas=page.getByTestId('sf-canvas'),panel=page.getByTestId('sf-parameter-panel'),toggle=page.getByTestId('sf-toggle-parameters');
  const show=async()=>{if(!await panel.isVisible())await toggle.click();await panel.waitFor({state:'visible'});};
  const hide=async()=>{if(await panel.isVisible())await toggle.click();await panel.waitFor({state:'hidden'});};
  const read=()=>page.evaluate(()=>{const clock=document.querySelector('[data-testid="sf-summary-clock"]'),c=document.querySelector('[data-testid="sf-canvas"]');return {t:Number(clock?.getAttribute('data-sample-time')),clock:clock?.textContent??'',width:c?.width,height:c?.height,rendered:Object.fromEntries(Object.entries(c?.dataset??{}).filter(([k])=>/Rendered$/.test(k))),katexErrors:document.querySelectorAll('.katex-error').length};});
  await page.goto(pathToFileURL(file).href);await canvas.waitFor();assert.equal(await shell.getAttribute('data-model-id'),model);
  await page.waitForFunction(()=>!!document.querySelector('[data-testid="sf-canvas"]')?.dataset.b4Rendered);
  const fontInfo=await page.evaluate(async()=>{const faces=await document.fonts.load('bold 13px "PhysForge B4 Standalone Han"','引擎状态');return faces.map(f=>({family:f.family,status:f.status}));});
  assert.ok(fontInfo.some(f=>f.status==='loaded'&&f.family.replace(/["']/g,'')==='PhysForge B4 Standalone Han'));mr.fontInfo=fontInfo;
  const restoredCss=await page.locator('#pf-b4-katex-woff2-style').textContent();
  assert.ok(restoredCss);
  const restoredFaces=[...restoredCss.matchAll(/@font-face\{[^}]+\}/g)].map(m=>m[0]);
  assert.equal(restoredFaces.length,20,'restored font face count');
  const actualHashes=restoredFaces.map(face=>{assert.match(face,/font-family:KaTeX_/);const match=/data:font\/woff2;base64,([A-Za-z0-9+/=]+)/.exec(face);assert.ok(match);return sha(Buffer.from(match[1],'base64'));}).sort();
  assert.deepEqual(actualHashes,expectedHashes,'all original KaTeX WOFF2 bytes recovered in browser');
  mr.katexWoff2={count:20,expectedHashes,actualHashes,byteEquality:true};
  assert.match(await shell.evaluate(n=>getComputedStyle(n).fontFamily),/PhysForge B4 Standalone Han/);


  await show();
  const picker=panel.getByRole('combobox',{name:'课堂预设',exact:true});
  const dropdown=await picker.count()===1;
  const discovered=dropdown?await picker.locator('option').evaluateAll(nodes=>nodes.map(n=>n.value).filter(Boolean)):await panel.locator('[data-preset-id]').evaluateAll(nodes=>nodes.map(n=>n.dataset.presetId));
  assert.deepEqual([...discovered].sort(),[...presets].sort(),'exact preset inventory '+model);
  mr.discovered=discovered;mr.dropdown=dropdown;
  for(const preset of presets){
   const row={model,preset,checks:[],errors:[],external:[],files:[],status:'PENDING'};report.rows.push(row);active=row;
   const issue=(ok,label,data)=>row.checks.push({ok:!!ok,label,data});
   const shot=async tag=>{await settle();const name=model+'--'+preset+'--'+tag+'.png';const b=await page.screenshot({path:path.join(out,name)});row.files.push({name,sha256:sha(b)});};
   try{
    await show();
    if(dropdown){await picker.selectOption(preset);issue(await picker.inputValue()===preset,'exact selected preset');}
    else {const button=panel.locator('[data-preset-id="'+preset+'"]');await button.click();issue(await button.getAttribute('aria-pressed')==='true','exact selected preset');}
    await page.waitForFunction(()=>Number(document.querySelector('[data-testid="sf-summary-clock"]')?.getAttribute('data-sample-time'))===0);
    await hide();await settle();row.initial=await read();
    issue(row.initial.t===0&&row.initial.width>0&&row.initial.height>0,'rendered canvas at reset',row.initial);
    issue(row.initial.katexErrors===0,'KaTeX error-free');
    await shot('initial');
    const play=page.getByTestId('sf-play-pause'),step=page.getByRole('button',{name:'单步',exact:true}),reset=page.getByRole('button',{name:'复位',exact:true});
    if(await play.isEnabled()){
      issue(await step.isEnabled(),'dynamic step available');
      await play.click();
      await page.waitForFunction(()=>Number(document.querySelector('[data-testid="sf-summary-clock"]')?.getAttribute('data-sample-time'))>0.05,null,{timeout:8000});
      if((await play.innerText()).includes('暂停'))await play.click();
      await settle();row.late=await read();issue(row.late.t>0.05,'real runtime clock progressed',row.late.t);
      await shot('running');
      await reset.click();await page.waitForFunction(()=>Number(document.querySelector('[data-testid="sf-summary-clock"]')?.getAttribute('data-sample-time'))===0);await settle();
      issue((await read()).t===0,'actual reset');
      row.mode='DYNAMIC';
    }else{
      issue(staticModels.has(model)&&/静态|稳态|独立合成纸带|独立等温状态/.test(row.initial.clock),'static control has explicit semantics',row.initial.clock);
      issue(await step.isDisabled(),'static step disabled');
      row.mode='STATIC';
    }
    row.status=row.checks.every(c=>c.ok)&&!row.errors.length&&!row.external.length?'PASS_SCOPED':'FAIL';
   }catch(e){row.status='FAIL';row.errors.push(String(e));await shot('failure').catch(()=>{});}
   finally{active=null;save();console.log(JSON.stringify({model,preset,status:row.status,mode:row.mode,failed:row.checks.filter(c=>!c.ok),errors:row.errors}));}
  }
  mr.status=report.rows.filter(r=>r.model===model).length===presets.length&&report.rows.filter(r=>r.model===model).every(r=>r.status==='PASS_SCOPED')&&!mr.errors.length&&!mr.external.length?'PASS_SCOPED':'FAIL';
 }catch(e){mr.status='FAIL';mr.errors.push(String(e));console.log(JSON.stringify({model,status:mr.status,errors:mr.errors}));}
 finally{await ctx?.close();save();}
}
}finally{await browser.close();save();}
assert.equal(report.models.length,shards[shard].models.length);
assert.equal(report.rows.length,shards[shard].count);
assert.ok(report.models.every(r=>r.status==='PASS_SCOPED')&&report.rows.every(r=>r.status==='PASS_SCOPED'),'offline scoped runtime red; inspect original report');
