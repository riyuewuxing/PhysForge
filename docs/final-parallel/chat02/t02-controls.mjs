import fs from 'node:fs';
import assert from 'node:assert/strict';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from '../../../scripts/visual-audit.mjs';
const dist='apps/web/dist',out='artifacts/chat02-t02-controls',sha=b=>createHash('sha256').update(b).digest('hex');
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),build=JSON.parse(fs.readFileSync(dist+'/t02-build-provenance.json'));
const walk=p=>fs.readdirSync(p,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{const f=path.join(p,e.name);return e.isDirectory()?walk(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),sha(fs.readFileSync(f))]];});
assert.equal(build.distSha256,sha(JSON.stringify(walk(dist))));assert.equal(build.source,'d244d253466f64122db63addaaaef29c20e833cb');assert.equal(build.distSha256,'8d6f1b47de2025e5910a704a52e9faa7166838ed1276bcf710ba6d69cf06f4b1');
const groups={
 'modern-photoelectric-compton':['photoelectric-sodium-violet','photoelectric-red-below-cutoff','photoelectric-shutter-closed','photoelectric-same-frequency-bright','photoelectric-high-energy-stopped','compton-molybdenum-90deg','compton-forward-zero','compton-backscatter','compton-short-xray'],
 'modern-rutherford-bohr':['rutherford-gold-foil-scatter','bohr-balmer-ensemble-vs-single','bohr-photon-vs-electron-excitation'],
 'stse-tokamak-magnetic-mirror':['mirror-trapped-bounce','mirror-loss-cone-escape','tokamak-helical-confinement']
};

const rows=[],errors=[],external=[];fs.mkdirSync(out,{recursive:true});
const {server,origin}=await startDistServer();let browser;
const save=()=>fs.writeFileSync(out+'/report.json',JSON.stringify({source,build,rows,errors,external},null,2));
try{
 browser=await launchBrowser();
 for(const [model,ids] of Object.entries(groups).filter(([m])=>m!=='stse-tokamak-magnetic-mirror')){
 const ctx=await browser.newContext({viewport:{width:1440,height:900},locale:'zh-CN',serviceWorkers:'block'});
 const page=await ctx.newPage();page.setDefaultTimeout(15000);
 page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))external.push(r.url());});
 const canvas=page.getByTestId('simulation-canvas'),read=()=>canvas.evaluate(c=>JSON.parse(c.dataset.quantumRendered||c.dataset.atomicRendered||'null'));
 const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame)});
 const show=async()=>{if(!await page.getByTestId('right-control-panel').isVisible())await page.getByTestId('rail-btn-parameters').click();};
 const hide=async()=>{if(await page.getByTestId('btn-close-parameter-panel').isVisible())await page.getByTestId('btn-close-parameter-panel').click();await settle();};
 const more=async()=>{const details=page.locator('details').filter({hasText:'更多参数与图层'});if(await details.count()&&!await details.first().evaluate(d=>d.open))await details.first().locator('summary').click();};
 const shot=async(row,tag)=>{await settle();const name=row.id+'--'+tag+'.png',buf=await canvas.screenshot({path:out+'/'+name});row.files.push({name,sha256:sha(buf)});return sha(buf);};
 try{
 for(const id of ids){
 const row={model,id,status:'HOLD',files:[],checks:[]};rows.push(row);
 try{
 await page.goto(origin+'/PhysForge/?model='+model,{waitUntil:'networkidle'});await page.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
 await show();await selectPreset(page,id,true);await settle();const initial=await read();assert.ok(initial);assert.equal(initial.outerTime??initial.t,0);
 const labels=model==='modern-photoelectric-compton'?['光电管电路 / 动量矢量','伏安及动能频率图 / 能量账本']:['真实轨迹 / 能级与光谱'];
 await hide();const before=await shot(row,'initial');
 for(const label of labels){
 await show();await more();const checkbox=page.getByRole('checkbox',{name:label,exact:true});const checked=await checkbox.isChecked();assert.ok(checked);
 await checkbox.uncheck();await hide();const changed=await shot(row,'layer-off-'+row.checks.length);assert.notEqual(changed,before,'layer did not change actual Canvas');
 assert.deepEqual(await read(),initial);
 await show();await more();await checkbox.check();await hide();const restored=await shot(row,'layer-restored-'+row.checks.length);assert.deepEqual(await read(),initial);assert.notEqual(restored,changed);row.checks.push({label,changed:true,statePreserved:true,restored:true});
 }
 const box=await canvas.boundingBox();await page.mouse.move(box.x+box.width*.48,box.y+box.height*.45);await page.mouse.wheel(0,-400);await settle();const zoom=await shot(row,'manual-zoom');assert.notEqual(zoom,before,'wheel did not change rendered canvas');assert.deepEqual(await read(),initial);
 await page.getByTestId('btn-reset-view').click();await settle();const reset=await shot(row,'camera-reset');assert.notEqual(reset,zoom);assert.deepEqual(await read(),initial);row.checks.push({cameraZoom:true,cameraReset:true,statePreserved:true});
 await show();await selectPreset(page,id,true);await settle();assert.deepEqual(await read(),initial);
 row.status='PASS_SCOPED';
 }catch(e){row.error=String(e.stack??e);await page.screenshot({path:out+'/'+id+'--HOLD.png'}).catch(()=>{});}finally{save();}
 }
 }finally{await ctx.close();}
 }
 assert.equal(rows.length,12);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.ok(rows.every(r=>r.status==='PASS_SCOPED'),'control gate HOLD');
}finally{save();await browser?.close();await new Promise(resolve=>server.close(resolve));}
