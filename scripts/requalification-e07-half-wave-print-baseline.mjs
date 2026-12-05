import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const dist='apps/web/dist',out='artifacts/e07-half-wave-original-print';
const prod='8b5d04f9b3f71b4a3cf165b593ed1f9b25b16ab4',preset='half-wave-rectifier-rms',model='em-ac-generator-rms';
const h=b=>createHash('sha256').update(b).digest('hex');
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
 const f=path.join(d,e.name);return e.isDirectory()?walk(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),h(fs.readFileSync(f))]];
});
fs.mkdirSync(out,{recursive:true});
const report={source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),prod,model,preset,raw:{},errors:[],external:[],status:'PENDING'};
let srv, browser;
try {
 const seal=JSON.parse(fs.readFileSync(path.join(dist,'t02-build-provenance.json'),'utf8'));report.seal=seal;
 assert.equal(seal.source,prod);
 assert.equal(seal.indexSha256,'e1da00afca0849b96d4f61aada9cb4edc47d9d478ccfd963b18112144b354f71');
 assert.equal(h(fs.readFileSync(path.join(dist,'index.html'))),seal.indexSha256);
 const inventory=walk(dist);assert.equal(inventory.length,647);
 assert.equal(h(JSON.stringify(inventory)),'46ef84671b5a7ee4788f18f3f23f13f7a09dfd682119f210964db2e4467caa44');
 const {origin,server}=await startDistServer();srv=server;
 browser=await launchBrowser();report.browser=browser.version();
 const c=await browser.newContext({viewport:{width:1280,height:720},deviceScaleFactor:1,acceptDownloads:true,locale:'zh-CN'});
 const p=await c.newPage();p.setDefaultTimeout(10000);
 p.on('pageerror',x=>report.errors.push(x.message));p.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))report.external.push(r.url());});
 const u=new URL(origin+'/PhysForge/');u.searchParams.set('model',model);u.searchParams.set('preset',preset);
 await p.goto(u.href,{waitUntil:'domcontentloaded'});
 await p.waitForFunction(k=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===k,model);
 const select=p.getByTestId('preset-select');if(await select.inputValue()!==preset)await select.selectOption(preset);
 await p.evaluate(()=>document.fonts.ready);await p.getByTestId('btn-export-studio').click();
 const preview=p.getByTestId('svg-preview-box'); const native=preview.locator('svg');await native.waitFor({state:'visible'});
 report.preview=await native.evaluate(n=>[...n.querySelectorAll('text')].map(e=>{const b=e.getBBox();return {text:e.textContent,box:[b.x,b.y,b.x+b.width,b.y+b.height],x:e.getAttribute('x'),y:e.getAttribute('y')};}));
 const file='actual-half-wave-unreadable-print.svg';
 const d=p.waitForEvent('download');await p.getByTestId('btn-download-svg').click();await (await d).saveAs(path.join(out,file));
 const shot='actual-half-wave-unreadable-print-preview.png';await preview.screenshot({path:path.join(out,shot)});
 for(const n of [file,shot]){const b=fs.readFileSync(path.join(out,n));report.raw[n]={bytes:b.length,sha256:h(b)};}
 assert.ok(report.preview.some(x=>x.text==='理想半波整流 · u/V'));
 assert.ok(report.preview.some(x=>x.text==='U_{\\rm rms}=6.28\\,\\mathrm V'));
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.external,[]);
 report.status='ACTUAL_BASELINE_PRINT_LITERAL_HOLD';
 await c.close();
}catch(e){report.status='HARNESS_OR_OTHER_RED';report.error=String(e.stack??e);console.error(e);process.exitCode=1;}
finally{
 if(browser)await browser.close().catch(()=>{});if(srv)await new Promise(r=>srv.close(r));
 fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
}
