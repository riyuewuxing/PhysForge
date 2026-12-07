
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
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
const shards=Array.from({length:6},()=>({models:[],count:0}));
for(const model of models.sort((a,b)=>safe.filter(r=>r.model===b).length-safe.filter(r=>r.model===a).length||a.localeCompare(b))){
 const n=safe.filter(r=>r.model===model).length;const s=[...shards].sort((a,b)=>a.count-b.count||a.models.length-b.models.length)[0];s.models.push(model);s.count+=n;
}
const shard=0;shards.splice(0,shards.length,{models:['builder-composite-em-field'],count:5});assert.equal(safe.filter(r=>r.model==='builder-composite-em-field').length,5);
const out=path.resolve('artifacts/final-tail-t02-b1-offline');fs.mkdirSync(out,{recursive:true});
const report={source,product:'703fc2fc1628b7c08cf3f6e28198433cca017783',scope:'B1_AFFECTED_FILE_URL_OFFLINE_RUNTIME_AND_HUD_NOT_FULL_L3',shard,shards,models:[],rows:[]};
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
  execFileSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',model,'--preset',presets[0],'--out',file],{stdio:'inherit',timeout:180000});
  mr.htmlBytes=fs.statSync(file).size;assert.ok(mr.htmlBytes<=3*1024*1024,'raw HTML size gate');mr.htmlSha256=sha(fs.readFileSync(file));mr.file=path.basename(file);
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
  const hud=()=>page.evaluate(()=>{const c=document.querySelector('[data-testid="sf-canvas"]');const v=JSON.parse(c.dataset.b1FieldHud??'null');if(!v)return null;return {hud:v.hud,glyphs:v.glyphs.length,overlap:v.glyphs.filter(g=>g.left<v.hud.right&&g.right>v.hud.left&&g.top<v.hud.bottom&&g.bottom>v.hud.top).length};});
  const read=()=>page.evaluate(()=>{const clock=document.querySelector('[data-testid="sf-summary-clock"]'),c=document.querySelector('[data-testid="sf-canvas"]');return {t:Number(clock?.getAttribute('data-sample-time')),clock:clock?.textContent??'',width:c?.width,height:c?.height,rendered:Object.fromEntries(Object.entries(c?.dataset??{}).filter(([k])=>/Rendered$/.test(k))),katexErrors:document.querySelectorAll('.katex-error').length};});
  await page.goto(pathToFileURL(file).href);await canvas.waitFor();assert.equal(await shell.getAttribute('data-model-id'),model);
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
    row.initialHud=await hud();issue(!!row.initialHud&&row.initialHud.glyphs>0&&row.initialHud.overlap===0,'actual B1 initial field glyphs clear measured HUD',row.initialHud);
    await shot('initial');
    const play=page.getByTestId('sf-play-pause'),step=page.getByRole('button',{name:'单步',exact:true}),reset=page.getByRole('button',{name:'复位',exact:true});
    if(await play.isEnabled()){
      issue(await step.isEnabled(),'dynamic step available');
      await play.click();
      await page.waitForFunction(()=>Number(document.querySelector('[data-testid="sf-summary-clock"]')?.getAttribute('data-sample-time'))>0.05,null,{timeout:8000});
      if((await play.innerText()).includes('暂停'))await play.click();
      await settle();row.late=await read();issue(row.late.t>0.05,'real runtime clock progressed',row.late.t);
      row.lateHud=await hud();issue(!!row.lateHud&&row.lateHud.glyphs>0&&row.lateHud.overlap===0,'actual B1 running field glyphs clear measured HUD',row.lateHud);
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
