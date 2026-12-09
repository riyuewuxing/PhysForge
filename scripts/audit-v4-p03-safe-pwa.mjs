import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {startDistServer,launchBrowser} from './visual-audit.mjs';
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
assert.equal(source,process.env.GITHUB_SHA);
assert.ok(!fs.existsSync('simulations/stse-em-launch-regen-brake'));
const base=process.env.VITE_BASE_PATH;
assert.ok(['/', '/PhysForge/'].includes(base));
const out=path.resolve('artifacts/pwa-vault');fs.mkdirSync(out,{recursive:true});
const report={source,product:process.env.PF_UI_PRODUCT,scope:'ISOLATED_SAFE_BROWSER_PWA_VAULT_NOT_FULL_L3',base,checks:[],files:[],errors:[],external:[],failedResponses:[]};
const check=(ok,label,data)=>{report.checks.push({ok:!!ok,label,data});assert.ok(ok,label)};
const save=()=>fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));
const sha=b=>createHash('sha256').update(b).digest('hex');
const {server,origin}=await startDistServer();let browser;
try {
 browser=await launchBrowser();
 const setup=async()=>{
   const ctx=await browser.newContext({viewport:{width:1440,height:900},acceptDownloads:true,serviceWorkers:'allow',locale:'zh-CN'});
   const p=await ctx.newPage();p.setDefaultTimeout(18000);
   p.on('pageerror',e=>report.errors.push(e.message));
   p.on('console',m=>{if(m.type()==='error')report.errors.push(m.text())});
   p.on('response',r=>{if(r.status()>=400)report.failedResponses.push(r.status()+' '+r.url())});
   ctx.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))report.external.push(r.url())});
   return {ctx,p};
 };
 const shot=async(p,name)=>{const bytes=await p.screenshot({path:out+'/'+name});report.files.push({name,sha256:sha(bytes)})};
 const palette=async p=>{await p.keyboard.press('Control+k');await p.getByTestId('command-palette-modal').waitFor({state:'visible'});};
 const closePalette=async p=>{await p.getByRole('button',{name:'关闭搜索面板'}).click();await p.getByTestId('command-palette-modal').waitFor({state:'hidden'});};
 const records=async p=>await p.evaluate(()=>new Promise((resolve,reject)=>{
   const req=indexedDB.open('physforge-workspace-vault-v2');
   req.onerror=()=>reject(req.error);req.onupgradeneeded=()=>{req.transaction.abort();reject(Error('Expected existing database'))};
   req.onsuccess=()=>{const db=req.result;try{const tx=db.transaction('records','readonly'),q=tx.objectStore('records').getAll();q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);tx.oncomplete=()=>db.close();}catch(e){db.close();reject(e)}};
 }));
 const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const {ctx,p}=await setup();
 try {
  await p.goto(origin+base+'?model=em-induction-double-rod&preset=single-rod-battery-drive');
  await p.getByTestId('simulation-canvas').waitFor({state:'visible'});
  await p.evaluate(()=>navigator.serviceWorker.ready);
  await p.reload();await p.getByTestId('simulation-canvas').waitFor({state:'visible'});
  await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
  const sw=await p.evaluate(async()=>({scope:(await navigator.serviceWorker.ready).scope,script:navigator.serviceWorker.controller.scriptURL,cacheKeys:await caches.keys(),entries:(await Promise.all((await caches.keys()).map(async k=>(await (await caches.open(k)).keys()).length))).reduce((a,b)=>a+b,0)}));
  check(sw.scope===origin+base&&sw.entries>0,'real service worker controls route and precache',sw);
  await palette(p);
  await p.getByTestId('btn-vault-save').click();
  await p.getByTestId('vault-status').filter({hasText:'已收藏'}).waitFor();
  const initial=await records(p),user=initial.filter(r=>r.source==='user');check(user.length===1,'real UI saves one IndexedDB record',user.map(r=>({id:r.id,modelId:r.modelId})));
  const record=user[0];report.savedRecord=record;
  await closePalette(p);
  await ctx.setOffline(true);
  await p.reload();await p.getByTestId('simulation-canvas').waitFor({state:'visible'});
  check(await p.evaluate(()=>!navigator.onLine&&!!navigator.serviceWorker.controller),'offline reload still controlled');
  await palette(p);await p.getByTestId('command-palette-input').fill(record.id);
  await p.getByTestId('palette-item-vault:'+record.id).waitFor({state:'visible'});
  check(equal((await records(p)).find(r=>r.id===record.id),record),'IndexedDB exact persisted record after offline reload');
  const backup=out+'/synthetic-vault-backup.zip';
  const [dl]=await Promise.all([p.waitForEvent('download'),p.getByTestId('btn-vault-export-zip').click()]);await dl.saveAs(backup);
  const bytes=fs.readFileSync(backup);check(bytes.subarray(0,2).toString()==='PK'&&bytes.length>100,'actual offline UI ZIP download',{bytes:bytes.length,sha256:sha(bytes)});
  report.files.push({name:'synthetic-vault-backup.zip',sha256:sha(bytes)});
  await shot(p,'offline-vault.png');
  const target=record.modelId==='em-induction-double-rod'?'wave-vibration-coupling':'em-induction-double-rod';
  await p.getByTestId('command-palette-input').fill(target);
  await p.getByTestId('palette-item-model:'+target).click();await p.getByTestId('command-palette-modal').waitFor({state:'hidden'});
  await p.getByTestId('simulation-canvas').waitFor({state:'visible'});
  await palette(p);await p.getByTestId('btn-vault-save').click();await p.getByTestId('vault-status').filter({hasText:'已收藏'}).waitFor();
  const second=(await records(p)).filter(r=>r.source==='user');
  check(second.length===2&&second.some(r=>r.modelId===target&&r.id!==record.id),'offline lazy model switch and new real record',second.map(r=>({id:r.id,modelId:r.modelId})));
  await closePalette(p);await shot(p,'offline-model.png');
  const fresh=await setup();
  try {
   await fresh.p.goto(origin+base+'?model=em-induction-double-rod&preset=single-rod-battery-drive');await fresh.p.getByTestId('simulation-canvas').waitFor({state:'visible'});
   await palette(fresh.p);await fresh.p.locator('input[type=file][accept=".zip"]').setInputFiles(backup);
   await fresh.p.getByTestId('vault-status').filter({hasText:'已从 ZIP 恢复'}).waitFor();
   await fresh.p.getByTestId('command-palette-input').fill(record.id);
   await fresh.p.getByTestId('palette-item-vault:'+record.id).waitFor({state:'visible'});
   check(equal((await records(fresh.p)).find(r=>r.id===record.id),record),'fresh context actual ZIP import restores exact user record');
   await fresh.p.reload();await fresh.p.getByTestId('simulation-canvas').waitFor({state:'visible'});
   check(equal((await records(fresh.p)).find(r=>r.id===record.id),record),'import persisted after fresh reload');
   await palette(fresh.p);await fresh.p.getByTestId('command-palette-input').fill(record.id);
   await fresh.p.getByTestId('palette-item-vault:'+record.id).waitFor({state:'visible'});await shot(fresh.p,'restored-vault.png');
  } finally {await fresh.ctx.close()}
 } finally {await ctx.close()}
 check(!report.errors.length&&!report.external.length&&!report.failedResponses.length,'zero page/console/external/HTTP errors');
} catch(e){report.errors.push(String(e.stack??e));throw e}
finally{save();await browser?.close();await new Promise(r=>server.close(r))}
