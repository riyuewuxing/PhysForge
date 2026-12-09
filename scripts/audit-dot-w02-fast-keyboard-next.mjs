import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const host=process.argv[2];assert.ok(['web','offline'].includes(host));const offline=host==='offline',canvas=offline?'sf-canvas':'simulation-canvas';
const out='artifacts/w02-fast-keyboard/'+host;fs.mkdirSync(out,{recursive:true});
const report={host,source:process.env.GITHUB_SHA,scope:'fdtd-double-slit-fast, t=0, source wavelength trusted keyboard/Enter and neighboring slit invariants',screenshots:[],errors:[]};
const site=offline?null:await startDistServer(),browser=await launchBrowser(),ctx=await browser.newContext({viewport:{width:1440,height:900},locale:'zh-CN',offline,serviceWorkers:'block'}),p=await ctx.newPage();
p.on('pageerror',e=>report.errors.push(e.message));p.on('request',r=>{if(/^https?:/.test(r.url())&&(!site||!r.url().startsWith(site.origin+'/')))report.errors.push(r.url())});
await p.addInitScript(()=>{window.__events=[];for(const type of ['keydown','input','change'])document.addEventListener(type,e=>{if(e.target instanceof Element&&e.target.getAttribute('data-testid')==='direct-scalar-value-wavelengthCells')window.__events.push({type,key:e.key??null,trusted:e.isTrusted,value:e.target.value})},true)});
const read=()=>p.getByTestId(canvas).evaluate(e=>JSON.parse(e.dataset.rippleRendered||'null'));
const shot=async name=>{let b=await p.screenshot({path:out+'/'+name+'.png'});report.screenshots.push({file:name+'.png',sha256:createHash('sha256').update(b).digest('hex')})};
const near=(a,b,t,label)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=t,label+': '+a+' != '+b);
try{
 if(offline){const file=process.env.PF_W02_FILE_HTML;assert.ok(file);const b=fs.readFileSync(file);report.html={bytes:b.length,sha256:createHash('sha256').update(b).digest('hex')};await p.goto(pathToFileURL(file).href)}
 else{await p.goto(site.origin+'/PhysForge/?model=wave-2d-ripple-fdtd');await p.waitForFunction(()=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId==='wave-2d-ripple-fdtd');await p.getByTestId('preset-select').selectOption('fdtd-double-slit-fast')}
 if(offline)await p.locator('[data-preset-id="fdtd-double-slit-fast"]').click();
 await p.waitForFunction(id=>{let s=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.rippleRendered||'null');return s?.mode==='double-slit'&&s.wavelengthCells===10&&s.stepsRun===0},canvas);
 const before=await read();for(const [k,v] of Object.entries({wavelengthCells:10,waveSpeed:2,amplitude:1,slitSepCells:30,slitWidthCells:5,stepsRun:0,fieldTime:0}))near(before[k],v,1e-9,'before '+k);assert.equal(before.geometry?.valid,true);
 await shot('before');const trigger=p.getByTestId('direct-scalar-wave-source');await trigger.waitFor({state:'visible'});await trigger.click();const field=p.getByTestId('direct-scalar-value-wavelengthCells');await field.waitFor({state:'visible'});await field.click();await p.keyboard.press('Control+A');await p.keyboard.type('12');assert.equal(Number(await field.inputValue()),12);await shot('draft');await p.keyboard.press('Enter');
 await p.waitForFunction(id=>{let s=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.rippleRendered||'null');return s?.wavelengthCells===12&&s.stepsRun===0&&s.fieldTime===0},canvas);
 const after=await read();for(const k of ['waveSpeed','amplitude','slitSepCells','slitWidthCells','stepsRun','fieldTime']){assert.ok(Number.isFinite(before[k])&&Number.isFinite(after[k]),'missing '+k);assert.equal(after[k],before[k],k+' changed')};assert.equal(after.geometry?.valid,true);
 near(after.incidentWavelength,12*.05,1e-9,'wavelength in m');near(after.frequency,after.waveSpeed/after.incidentWavelength,1e-9,'f=c/λ');assert.equal(Number(await p.getByTestId((offline?'sf-param-':'param-slider-')+'wavelengthCells').inputValue()),12);
 report.events=await p.evaluate(()=>window.__events);assert.ok(report.events.some(e=>e.type==='input'&&e.trusted));assert.ok(report.events.some(e=>e.type==='keydown'&&e.key==='Enter'&&e.trusted));report.before=before;report.after=after;await shot('committed');assert.deepEqual(report.errors,[]);report.status='PASS_SCOPED';
}catch(e){report.status='HOLD';report.error=String(e.stack||e);await shot('hold').catch(()=>{});process.exitCode=1}
finally{fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));await ctx.close();await browser.close();if(site)await new Promise(r=>site.server.close(r))}
