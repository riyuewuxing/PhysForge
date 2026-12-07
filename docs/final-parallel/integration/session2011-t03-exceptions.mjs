
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser} from '../../../scripts/visual-audit.mjs';
const hash=b=>createHash('sha256').update(b).digest('hex');
assert.ok(!fs.existsSync('simulations/stse-em-launch-regen-brake'));
const base='artifacts/prior-offline/scoped-offline';
const prior=JSON.parse(fs.readFileSync(base+'/report.json','utf8'));
assert.equal(prior.product,'9e9a5532163c12d61942407f549e81013b8937a1');
assert.equal(prior.source,'10c38347997cfd30644160aa9e8bed8e57dadd96');
const out='artifacts/edge-exceptions';fs.mkdirSync(out,{recursive:true});
const cases=[['em-capacitor-millikan','millikan-free-fall'],['em-capacitor-millikan','millikan-rise-contact'],['wave-2d-ripple-fdtd','fdtd-overlap-invalid']];
const report={source:process.env.GITHUB_SHA,product:prior.product,priorArtifact:16064040245,scope:'ORIGINAL_FILE_URL_BUNDLE_PHYSICAL_TERMINATION_AND_INVALID_RECOVERY',rows:[]};
const save=()=>fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));
const browser=await launchBrowser();
try{
for(const [model,preset] of cases){
 const m=prior.models.find(x=>x.model===model);assert.ok(m);assert.ok(m.presets.includes(preset));
 const file=path.resolve(base,m.file);assert.equal(hash(fs.readFileSync(file)),m.htmlSha256);
 const row={model,preset,htmlSha256:m.htmlSha256,checks:[],files:[],errors:[],external:[],status:'FAIL'};report.rows.push(row);
 const ctx=await browser.newContext({viewport:{width:1440,height:900},offline:true,serviceWorkers:'block',locale:'zh-CN'});
 const page=await ctx.newPage();page.setDefaultTimeout(8000);
 page.on('pageerror',e=>row.errors.push(e.message));page.on('console',m=>{if(m.type()==='error')row.errors.push(m.text())});
 page.on('request',r=>{if(/^https?:/.test(r.url()))row.external.push(r.url())});
 const panel=page.getByTestId('sf-parameter-panel'),toggle=page.getByTestId('sf-toggle-parameters'),play=page.getByTestId('sf-play-pause'),step=page.getByRole('button',{name:'单步',exact:true}),reset=page.getByRole('button',{name:'复位',exact:true});
 const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
 const read=()=>page.getByTestId('sf-canvas').evaluate((c,key)=>({clock:Number(document.querySelector('[data-testid="sf-summary-clock"]')?.getAttribute('data-sample-time')),state:JSON.parse(c.dataset[key])}),model==='em-capacitor-millikan'?'capacitorRendered':'rippleRendered');
 const shot=async tag=>{await settle();const name=preset+'-'+tag+'.png';const b=await page.screenshot({path:out+'/'+name});row.files.push({name,sha256:hash(b)});};
 const issue=(ok,label,data)=>row.checks.push({ok:!!ok,label,data});
 const select=async id=>{if(!await panel.isVisible())await toggle.click();const btn=panel.locator('[data-preset-id="'+id+'"]');await btn.click();assert.equal(await btn.getAttribute('aria-pressed'),'true');await toggle.click();await panel.waitFor({state:'hidden'});await page.waitForFunction(()=>Number(document.querySelector('[data-testid="sf-summary-clock"]')?.getAttribute('data-sample-time'))===0);await settle();};
 try{
  await page.goto(pathToFileURL(file).href);await page.getByTestId('sf-canvas').waitFor();assert.equal(await page.getByTestId('singlefile-shell').getAttribute('data-model-id'),model);await select(preset);row.initial=await read();
  if(model==='em-capacitor-millikan'){
   const s=row.initial.state,sign=preset==='millikan-free-fall'?-1:1;
   issue(s.terminal===0&&s.dropHeightMm===10&&s.dropVyMmS===0&&s.dropAcceleration===sign*9.8,'exact analytic initial condition',s);
   const t=Math.sqrt(2*.01/9.8);row.expected={t,velocityMmS:sign*9.8*t*1000,heightMm:sign<0?0:20,contact:sign};
   await play.click();await page.waitForFunction(()=>{const s=document.querySelector('[data-testid="sf-canvas"]')?.dataset.capacitorRendered;return s&&JSON.parse(s).terminal===1;});
   await settle();row.terminal=await read();const v=row.terminal.state;
   issue(Math.abs(v.t-t)<1e-7&&Math.abs(row.terminal.clock-t)<1e-7,'analytic contact time',{actual:v.t,clock:row.terminal.clock,expected:t});
   issue(Math.abs(v.dropVyMmS-row.expected.velocityMmS)<1e-3&&Math.abs(v.dropHeightMm-row.expected.heightMm)<1e-7&&v.dropContact===sign,'analytic contact velocity, height and plate',v);
   issue((await play.innerText()).includes('运行'),'auto halt after first contact');
   await shot('terminal');await step.click();await settle();issue(JSON.stringify(await read())===JSON.stringify(row.terminal),'post-contact single step cannot advance');
   await reset.click();await page.waitForFunction(()=>Number(document.querySelector('[data-testid="sf-summary-clock"]')?.getAttribute('data-sample-time'))===0);await settle();issue(JSON.stringify(await read())===JSON.stringify(row.initial),'actual reset restores state');
  }else{
   const s=row.initial.state;
   issue(s.geometryValid===0&&s.geometry.valid===false&&s.stepsRun===0&&s.fieldTime===0&&s.geometry.requestedWidth>s.geometry.requestedSeparation,'invalid geometry exact',s.geometry);
   await play.click();await page.waitForTimeout(350);await settle();row.afterPlay=await read();
   issue(JSON.stringify(row.afterPlay)===JSON.stringify(row.initial)&&row.afterPlay.clock===0,'invalid run halts without fabricated field');
   issue((await play.innerText()).includes('运行'),'invalid run auto halt');
   await step.click();await settle();issue(JSON.stringify(await read())===JSON.stringify(row.initial),'invalid single step cannot advance');
   await shot('invalid');
   const valid=m.presets.find(x=>x!=='fdtd-overlap-invalid'&&x.includes('double-slit'));assert.ok(valid,'valid double-slit recovery key missing');
   await select(valid);const recovered=await read();issue(recovered.state.geometryValid===1,'actual valid preset selection restores geometry',recovered.state.geometry);
   await play.click();await page.waitForFunction(()=>Number(document.querySelector('[data-testid="sf-summary-clock"]')?.getAttribute('data-sample-time'))>.05);
   if((await play.innerText()).includes('暂停'))await play.click();await settle();row.recovered=await read();issue(row.recovered.clock>.05&&row.recovered.state.stepsRun>0,'valid geometry advances real FDTD solver');
   await shot('recovered');
  }
  row.status=row.checks.every(c=>c.ok)&&!row.errors.length&&!row.external.length?'PASS':'FAIL';
 }catch(e){row.errors.push(String(e));await shot('failure').catch(()=>{});}
 finally{await ctx.close();save();console.log(JSON.stringify({model,preset,status:row.status,errors:row.errors,failed:row.checks.filter(c=>!c.ok)}));}
}
}finally{await browser.close();save();}
assert.equal(report.rows.length,3);assert.ok(report.rows.every(r=>r.status==='PASS'),'physical exceptions failed');
