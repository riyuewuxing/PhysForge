import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const host=process.argv[2];assert.ok(['web','offline'].includes(host));
const offline=host==='offline',canvasId=offline?'sf-canvas':'simulation-canvas';
const out='artifacts/w01-phase-keyboard/'+host;fs.mkdirSync(out,{recursive:true});
const report={host,source:process.env.GITHUB_SHA,scope:'interference-in-phase; t=0; trusted keyboard phase input and Enter',screenshots:[],errors:[],events:[]};
const site=offline?null:await startDistServer(),browser=await launchBrowser();
const ctx=await browser.newContext({viewport:{width:1440,height:900},locale:'zh-CN',offline,serviceWorkers:'block'}),p=await ctx.newPage();
p.on('pageerror',e=>report.errors.push(e.message));p.on('request',r=>{if(/^https?:/.test(r.url())&&(!site||!r.url().startsWith(site.origin+'/')))report.errors.push(r.url())});
await p.addInitScript(()=>{window.__phaseEvents=[];for(const type of ['keydown','input','change'])document.addEventListener(type,e=>{if(e.target instanceof Element&&e.target.getAttribute('data-testid')==='direct-scalar-value-phaseDiffDeg')window.__phaseEvents.push({type,key:e.key??null,trusted:e.isTrusted,value:e.target.value})},true)});
const frame=()=>p.getByTestId(canvasId).evaluate(e=>JSON.parse(e.dataset.waveRendered||'null'));
const image=async name=>{const b=await p.screenshot({path:out+'/'+name+'.png'});report.screenshots.push({file:name+'.png',sha256:createHash('sha256').update(b).digest('hex')})};
try{
 const file=process.env.PF_W01_FILE_HTML; if(offline){assert.ok(file);const bytes=fs.readFileSync(file);report.html={bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')}}
 await p.goto(offline?pathToFileURL(file).href:site.origin+'/PhysForge/?model=wave-vibration-coupling');
 if(!offline){await p.waitForFunction(()=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId==='wave-vibration-coupling');await p.getByTestId('preset-select').selectOption('interference-in-phase')}
 else await p.locator('[data-preset-id="interference-in-phase"]').click();
 await p.waitForFunction(id=>{const f=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.waveRendered||'null');return f?.mode==='interference'&&f.t===0},canvasId);
 const before=await frame();assert.equal(before.phaseDiffDeg,0);
 const trigger=p.getByTestId('direct-scalar-wave-sources');await trigger.waitFor({state:'visible'});await image('before');
 await trigger.click();const field=p.getByTestId('direct-scalar-value-phaseDiffDeg');await field.waitFor({state:'visible'});await field.click();await p.keyboard.press('Control+A');await p.keyboard.type('180');
 assert.equal(await field.inputValue(),'180');await image('draft');await p.keyboard.press('Enter');
 await p.waitForFunction(id=>{const f=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.waveRendered||'null');return f?.mode==='interference'&&f.t===0&&Math.abs(f.phaseDiffDeg-180)<1e-8},canvasId);
 const after=await frame();const side=p.getByTestId((offline?'sf-param-':'param-slider-')+'phaseDiffDeg');assert.equal(Number(await side.inputValue()),180);
 assert.ok(Math.abs(after.analyticalAmplitude)<1e-5,'equal-path anti-phase amplitude must be zero');
 for(const k of ['frequency','wavelength','amplitude']){assert.ok(Number.isFinite(before[k]) && Number.isFinite(after[k]),k+' missing or non-finite');assert.equal(after[k],before[k],k+' unexpectedly changed');}
 report.events=await p.evaluate(()=>window.__phaseEvents);assert.ok(report.events.some(e=>e.type==='input'&&e.trusted));assert.ok(report.events.some(e=>e.type==='keydown'&&e.key==='Enter'&&e.trusted));
 report.before=before;report.after=after;await image('committed');assert.deepEqual(report.errors,[]);report.status='PASS_SCOPED';
}catch(e){report.status='HOLD';report.error=String(e.stack||e);await image('hold').catch(()=>{});process.exitCode=1}
finally{fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));await ctx.close();await browser.close();if(site)await new Promise(r=>site.server.close(r))}
