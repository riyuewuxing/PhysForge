import fs from 'node:fs';
import assert from 'node:assert/strict';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const model='wave-2d-ripple-fdtd',preset='fdtd-overlap-invalid',valid='fdtd-double-slit-interference',out='artifacts/w02-overlap-file';
fs.mkdirSync(out,{recursive:true});
const r={source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),status:'HOLD',errors:[],requests:[]};
const hash=b=>createHash('sha256').update(b).digest('hex');
const read=(p,f)=>p.getByTestId(f?'sf-canvas':'simulation-canvas').evaluate(c=>JSON.parse(c.dataset.rippleRendered));
const good=(s,valid)=>{assert.equal(s.geometry.valid,valid);assert.equal(s.geometry.apertures.length,valid?2:0);if(!valid)assert.deepEqual([s.outerTime,s.fieldTime,s.screenAverageSamples,s.geometry.requestedWidth,s.geometry.requestedSeparation],[0,0,0,20,14]);};
const snap=async(p,name)=>{const bytes=await p.screenshot(),f=name+'.png';fs.writeFileSync(path.join(out,f),bytes);return{f,sha256:hash(bytes)};};
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;for(let n=0;n<4;n++)await new Promise(requestAnimationFrame);});
let browser,server;
try{
 browser=await launchBrowser();
 const origin=await startDistServer();server=origin.server;
 const web=await browser.newContext({viewport:{width:1280,height:720},locale:'zh-CN',acceptDownloads:true});const w=await web.newPage();w.on('pageerror',e=>r.errors.push(e.message));
 await w.goto(origin.origin+'/PhysForge/?model='+model);
 await w.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
 await w.getByTestId('preset-select').selectOption(preset);await settle(w);
 good(await read(w,false),false);
 await w.getByTestId('btn-export-studio').click();const box=w.getByTestId('svg-preview-box');await box.locator('svg').waitFor();
 const dl=w.waitForEvent('download');await w.getByTestId('btn-download-svg').click();const file=path.join(out,'invalid-real-worksheet.svg');await (await dl).saveAs(file);const buf=fs.readFileSync(file);
 const checks=await w.evaluate(xml=>{const root=new DOMParser().parseFromString(xml,'image/svg+xml').documentElement;return {name:root.localName,text:[...root.querySelectorAll('text')].map(x=>x.textContent),polylines:root.querySelectorAll('polyline').length,images:root.querySelectorAll('image,[href],script,foreignObject').length};},buf.toString('utf8'));
 r.worksheet={checks,sha256:hash(buf),raw:await snap(w,'user-download-native-invalid-svg-preview')};
 assert.equal(checks.name,'svg');assert.equal(checks.polylines,0);assert.equal(checks.images,0);assert.ok(checks.text.some(x=>x.includes('未启动求解')));assert.ok(!checks.text.some(x=>/等待 t|屏幕均方/.test(x)));await web.close();
 const fo=path.resolve(out,'wave-2d-ripple-fdtd.html'),bb=fs.readFileSync(fo);
 const fc=await browser.newContext({viewport:{width:1280,height:800},locale:'zh-CN',offline:true,serviceWorkers:'block'}),p=await fc.newPage();
 p.on('pageerror',e=>r.errors.push(e.message));await p.route(/^https?:\/\//,q=>{r.requests.push(q.request().url());return q.abort();});
 await p.goto(pathToFileURL(fo).href);await p.getByTestId('sf-canvas').waitFor();await settle(p);
 const c=p.getByTestId('sf-canvas');const orig=await c.evaluate(c=>c.toDataURL());const initial=await read(p,true);good(initial,false);
 r.file={bytes:bb.length,sha256:hash(bb),initial:await snap(p,'real-offline-invalid-t0'),clicked:[]};
 for(const [key,selector] of [['run',p.getByTestId('sf-play-pause')],['step',p.getByRole('button',{name:'单步',exact:true})]]){
   await selector.waitFor();const enabled=!(await selector.isDisabled());if(enabled)await selector.press('Enter');await settle(p);
   const s=await read(p,true);good(s,false);r.file.clicked.push({key,enabled,time:s.outerTime,screen:s.screenAverageSamples});}
 const validButton=p.getByRole('button',{name:/2D FDTD 双缝干涉/});await validButton.click();await settle(p);good(await read(p,true),true);
 await p.getByRole('button',{name:'单步',exact:true}).press('Enter');
 await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=sf-canvas]').dataset.rippleRendered).outerTime>0);await settle(p);
 const recovered=await read(p,true);assert.ok(Math.abs(recovered.outerTime-1/60)<1e-8);r.file.validRecovery=await snap(p,'real-offline-valid-recovery-step');
 await p.getByRole('button',{name:/反例 · 重叠双缝请求/}).click();await settle(p);good(await read(p,true),false);
 assert.equal(await c.evaluate(c=>c.toDataURL()),orig);
 await p.reload();await c.waitFor();await settle(p);good(await read(p,true),false);assert.equal(await c.evaluate(c=>c.toDataURL()),orig);
 r.file.returned=await snap(p,'real-offline-unchanged-refusal-after-reload');assert.deepEqual(r.requests,[]);assert.deepEqual(r.errors,[]);r.status='PASS_SCOPED_NATIVE';
}catch(err){r.error=String(err.stack??err);process.exitCode=1;}
finally{await browser?.close();await new Promise(x=>server?.close(x)??x());fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify({status:r.status,error:r.error,requests:r.requests.length}));}
