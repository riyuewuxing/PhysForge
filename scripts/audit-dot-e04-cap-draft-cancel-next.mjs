import assert from 'node:assert/strict';import fs from 'node:fs';import {createHash} from 'node:crypto';import {pathToFileURL} from 'node:url';import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';
const host=process.argv[2];assert.ok(['web','offline'].includes(host));const offline=host==='offline',id=offline?'sf-canvas':'simulation-canvas',out='artifacts/e04-cap-cancel/'+host;fs.mkdirSync(out,{recursive:true});
const report={source:process.env.GITHUB_SHA,host,scope:'single-rod-capacitor; trusted capacitance draft Escape then deliberate Apply positive control, initial t=0',images:[],errors:[]};
const site=offline?null:await startDistServer(),browser=await launchBrowser(),ctx=await browser.newContext({viewport:{width:1440,height:900},locale:'zh-CN',offline,serviceWorkers:'block'}),p=await ctx.newPage();
p.on('pageerror',e=>report.errors.push(e.message));p.on('request',r=>{if(/^https?:/.test(r.url())&&(!site||!r.url().startsWith(site.origin+'/')))report.errors.push(r.url())});
await p.addInitScript(()=>{window.__events=[];for(const type of ['keydown','input','change'])document.addEventListener(type,e=>{if(e.target instanceof Element&&e.target.getAttribute('data-testid')==='direct-scalar-value-capacitance')window.__events.push({type,key:e.key??null,trusted:e.isTrusted,value:e.target.value})},true)});
const read=()=>p.getByTestId(id).evaluate(e=>JSON.parse(e.dataset.inductionRendered||'null'));const screenshot=async name=>{const b=await p.screenshot({path:out+'/'+name+'.png'});report.images.push({file:name+'.png',sha256:createHash('sha256').update(b).digest('hex')})};
const near=(a,b)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<1e-8,a+' != '+b);
try{
 if(offline){const f=process.env.PF_E04_FILE_HTML;assert.ok(f);const b=fs.readFileSync(f);report.html={bytes:b.length,sha256:createHash('sha256').update(b).digest('hex')};await p.goto(pathToFileURL(f).href)}
 else{await p.goto(site.origin+'/PhysForge/?model=em-induction-double-rod');await p.waitForFunction(()=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId==='em-induction-double-rod');await selectPreset(p,'single-rod-capacitor',true)}
 await p.waitForFunction(id=>{const s=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.inductionRendered||'null');return s?.rodMode==='single'&&s.t===0},id);
 const before=await read(),keys=['t','x1','v1','current','railWidth'];for(const k of keys)assert.ok(Number.isFinite(before[k]),'missing physical '+k);
 const side=p.getByTestId((offline?'sf-param-':'param-slider-')+'capacitance');near(Number(await side.inputValue()),.25);await screenshot('before');
 const owner=p.getByTestId('direct-scalar-single-load-input'),field=p.getByTestId('direct-scalar-value-capacitance');await owner.waitFor({state:'visible'});await owner.click();await field.waitFor({state:'visible'});
 await field.click();await p.keyboard.press('Control+A');await p.keyboard.type('0.30');near(Number(await field.inputValue()),.3);await screenshot('draft');await p.keyboard.press('Escape');await field.waitFor({state:'hidden'});
 near(Number(await side.inputValue()),.25);const cancelled=await read();for(const k of keys)near(cancelled[k],before[k]);await screenshot('cancelled');
 await owner.click();await field.waitFor({state:'visible'});near(Number(await field.inputValue()),.25);await field.click();await p.keyboard.press('Control+A');await p.keyboard.type('0.30');await p.keyboard.press('Enter');
 await p.waitForFunction(id=>Number(document.querySelector('[data-testid="'+id+'"]')?.value)===.3,(offline?'sf-param-':'param-slider-')+'capacitance');
 const applied=await read();for(const k of keys)near(applied[k],before[k]);report.events=await p.evaluate(()=>window.__events);assert.ok(report.events.some(e=>e.type==='input'&&e.trusted));assert.ok(report.events.some(e=>e.type==='keydown'&&e.key==='Escape'&&e.trusted));assert.ok(report.events.some(e=>e.type==='keydown'&&e.key==='Enter'&&e.trusted));await screenshot('committed');
 report.before=before;report.cancelled=cancelled;report.applied=applied;assert.deepEqual(report.errors,[]);report.status='PASS_SCOPED';
}catch(e){report.status='HOLD';report.error=String(e.stack||e);await screenshot('hold').catch(()=>{});process.exitCode=1}
finally{fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));await ctx.close();await browser.close();if(site)await new Promise(r=>site.server.close(r))}
