import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer,auditV3DeviceGeometry} from '../../../scripts/visual-audit.mjs';
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),out='artifacts/recovery-chat02-t2-device-geometry';
assert.equal(source,process.env.GITHUB_SHA);assert.equal(fs.existsSync('simulations/stse-em-launch-regen-brake'),false);
const build=JSON.parse(fs.readFileSync('apps/web/dist/t02-build-provenance.json'));assert.equal(source,build.source);
const hash=b=>createHash('sha256').update(b).digest('hex');
fs.mkdirSync(out,{recursive:true});
const report={source,build,status:'HOLD',geometry:[],files:[],errors:[],external:[]};
const save=()=>fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));
const {server,origin}=await startDistServer(),browser=await launchBrowser(),ctx=await browser.newContext({viewport:{width:1440,height:900},locale:'zh-CN',serviceWorkers:'block'}),page=await ctx.newPage();
page.on('pageerror',e=>report.errors.push(String(e.message)));page.on('request',r=>{if(/^https?:/.test(r.url())&&new URL(r.url()).origin!==new URL(origin).origin)report.external.push(r.url());});
const snap=async name=>{const file=name+'.png',buf=await page.screenshot({path:path.join(out,file)});const state=await page.evaluate(()=>{const c=document.querySelector('[data-testid=simulation-canvas]'),s=document.querySelector('[data-testid=three-stage-container]');return {mode:document.querySelector('[data-testid=app-shell]')?.dataset.appMode,canvas:c&&{...c.dataset},spatial:s&&{...s.dataset},labels:s?[...s.querySelectorAll('[data-device-label]')].map(e=>({text:e.textContent,label:e.dataset.deviceLabel,rect:e.getBoundingClientRect().toJSON()})):[]};});report.files.push({name:file,sha256:hash(buf),state});save();};
try{
 report.geometry=await auditV3DeviceGeometry(page,origin+'/PhysForge/',snap);
 assert.equal(report.geometry.length,8);assert.deepEqual(report.errors,[]);assert.deepEqual(report.external,[]);report.status='PASS_SCOPED';
}catch(e){report.failure=String(e.stack??e);await snap('HOLD').catch(()=>{});throw e;}
finally{save();await ctx.close();await browser.close();await new Promise(r=>server.close(r));}
