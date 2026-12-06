import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {launchBrowser,selectPreset,startDistServer} from '../../../scripts/visual-audit.mjs';
const dist='apps/web/dist',out='artifacts/chat02-clock',sha=b=>createHash('sha256').update(b).digest('hex');
const build=JSON.parse(fs.readFileSync(dist+'/t02-build-provenance.json'));
assert.equal(build.source,'56037d63b0362f2b55cbd8b2a153ba0c0892d1c4');
const walk=p=>fs.readdirSync(p,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{const f=path.join(p,e.name);return e.isDirectory()?walk(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),sha(fs.readFileSync(f))]];});
assert.equal(build.distSha256,sha(JSON.stringify(walk(dist))));
const groups={'modern-photoelectric-compton':['photoelectric-sodium-violet','photoelectric-red-below-cutoff','photoelectric-shutter-closed','photoelectric-same-frequency-bright','photoelectric-high-energy-stopped','compton-molybdenum-90deg','compton-forward-zero','compton-backscatter','compton-short-xray'],'modern-rutherford-bohr':['rutherford-gold-foil-scatter','bohr-balmer-ensemble-vs-single','bohr-photon-vs-electron-excitation']};
const rows=[],errors=[],external=[];fs.mkdirSync(out,{recursive:true});
const save=()=>fs.writeFileSync(out+'/report.json',JSON.stringify({build,rows,errors,external},null,2));
const {server,origin}=await startDistServer();let browser;
try{
browser=await launchBrowser();const ctx=await browser.newContext({viewport:{width:1440,height:900},locale:'zh-CN',serviceWorkers:'block'});const page=await ctx.newPage();page.setDefaultTimeout(15000);
page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))external.push(r.url());});
const canvas=page.getByTestId('simulation-canvas'),read=()=>canvas.evaluate(c=>JSON.parse(c.dataset.quantumRendered||c.dataset.atomicRendered||'null'));
const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame)});
const clock=s=>s.outerTime??s.t;
const shot=async(row,tag)=>{const name=row.id+'--'+tag+'.png',buf=await page.screenshot({path:out+'/'+name});row.files.push({name,sha256:sha(buf)});};
for(const [model,ids] of Object.entries(groups))for(const id of ids){
 const row={model,id,status:'HOLD',files:[]};rows.push(row);
 try{
 await page.goto(origin+'/PhysForge/?model='+model,{waitUntil:'networkidle'});await page.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
 if(!await page.getByTestId('right-control-panel').isVisible())await page.getByTestId('rail-btn-parameters').click();
 await selectPreset(page,id,true);await settle();if(await page.getByTestId('btn-close-parameter-panel').isVisible())await page.getByTestId('btn-close-parameter-panel').click();await settle();
 const play=page.getByTestId('btn-play-pause').filter({visible:true}),step=page.getByTestId('btn-step'),reset=page.getByTestId('btn-reset').filter({visible:true});
 const initial=await read();assert.ok(initial);assert.equal(clock(initial),0);row.initial=initial;
 if(id!=='rutherford-gold-foil-scatter'){
 assert.ok(await play.isDisabled());assert.ok(await step.isDisabled());await page.waitForTimeout(250);assert.deepEqual(await read(),initial);row.staticClockDisabled=true;
 }else{
 assert.ok(await play.isEnabled());assert.ok(await step.isEnabled());await step.click();
 await page.waitForFunction(()=>{const d=JSON.parse(document.querySelector('[data-testid=simulation-canvas]').dataset.atomicRendered);return (d.outerTime??d.t)>0;});
 await settle();const one=await read();assert.ok(clock(one)>0&&clock(one)<.25);await page.waitForTimeout(250);assert.deepEqual(await read(),one);
 await step.click();await page.waitForFunction(t=>{const d=JSON.parse(document.querySelector('[data-testid=simulation-canvas]').dataset.atomicRendered);return (d.outerTime??d.t)>t;},clock(one));await settle();const two=await read();assert.ok(clock(two)>clock(one)&&clock(two)<.5);await page.waitForTimeout(250);assert.deepEqual(await read(),two);
 row.steps=[one,two];await shot(row,'single-step-paused');await reset.click();await settle();assert.deepEqual(await read(),initial);row.reset=true;
 }
 await shot(row,'initial-clock');row.status='PASS_SCOPED';
 }catch(e){row.error=String(e.stack??e);await shot(row,'HOLD').catch(()=>{});}finally{save();}
}
await ctx.close();assert.equal(rows.length,12);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.ok(rows.every(r=>r.status==='PASS_SCOPED'));
}finally{save();await browser?.close();await new Promise(resolve=>server.close(resolve));}
