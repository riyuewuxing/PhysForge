// Post-integration classroom spectroscopy, not the separate narrow-host geometry gate.
// Navigate only to two named Bohr charts. No other regimes, apparatus or time evolution.
import {launchBrowser,startDistServer} from '../../../scripts/visual-audit.mjs';
import {strict as assert} from 'node:assert';import fs from 'node:fs';import path from 'node:path';import {pathToFileURL} from 'node:url';import {createHash} from 'node:crypto';import {execFileSync} from 'node:child_process';
const model='modern-rutherford-bohr',cases=[['bohr-balmer-ensemble-vs-single','ensemble',6,'photon',12.09],['bohr-photon-vs-electron-excitation','single-atom',4,'electron',12.5]];
const src=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),sha=b=>createHash('sha256').update(b).digest('hex');assert.equal(src,process.env.PF_PRODUCT_SHA);
const out=path.resolve('artifacts/p02-gas-spring/bohr'),entry=fs.readFileSync('apps/web/dist/index.html','utf8').match(/src="([^"]*\/assets\/index-[^"]+\.js)"/)?.[1];
fs.mkdirSync(out,{recursive:true});const report={product:src,proofSource:process.env.GITHUB_SHA,entry,sourceScope:'two named static Bohr comparisons only',shotRows:[],rows:[],status:'HOLD',run:process.env.GITHUB_RUN_ID};
let br,sv;const fields=['mode','outerTime','excitedLevelN','populationMode','probeKind','probeEnergyEv','bohrLinesCount','totalCombinationLines','maxSingleAtomLines','hAlphaNm','excitationAccepted','reachedLevel','absorbedEnergyEv'];
const settle=(page,cv,n,pop)=>page.waitForFunction(({cv,n,pop})=>{const d=JSON.parse(document.querySelector('[data-testid="'+cv+'"]')?.dataset.atomicRendered??'null');return d?.mode==='bohr'&&d.outerTime===0&&d.excitedLevelN===n&&d.populationMode===pop;},{cv,n,pop},{timeout:15000});
async function snap(page,cv,n,pop,probe,E){await settle(page,cv,n,pop);const s=await page.getByTestId(cv).evaluate((c,ks)=>{const s=JSON.parse(c.dataset.atomicRendered);return Object.fromEntries(ks.map(k=>[k,s[k]]));},fields);
assert.equal(s.mode,'bohr');assert.equal(s.probeKind,probe);assert.equal(s.probeEnergyEv,E);assert.equal(s.outerTime,0);
assert.equal(s.totalCombinationLines,n*(n-1)/2);assert.equal(s.maxSingleAtomLines,n-1);assert.equal(s.bohrLinesCount,pop==='ensemble'?n*(n-1)/2:n-1);
const e3=13.6*(1-1/9),hAlpha=1239.841984/(13.6*(1/4-1/9));assert.ok(Math.abs(s.hAlphaNm-hAlpha)<.02,'independent ideal Balmer alpha');assert.equal(s.reachedLevel,3);assert.equal(s.excitationAccepted,1);assert.ok(Math.abs(s.absorbedEnergyEv-e3)<1e-8);
return s;}
async function run(host,preset,pop,n,probe,E){const row={host,preset,status:'HOLD',images:[],rejectedRequests:[],errors:[]};report.rows.push(row);const ctx=await br.newContext({viewport:{width:1280,height:800},deviceScaleFactor:1,locale:'zh-CN',offline:host==='file',serviceWorkers:'block'});let p;try{
await ctx.route('**/*',r=>{const u=new URL(r.request().url());if(['https:','http:'].includes(u.protocol)&&(host==='file'||u.origin!==sv.origin)){row.rejectedRequests.push(u.origin);return r.abort();}return r.continue();});
p=await ctx.newPage();p.setDefaultTimeout(14000);p.on('pageerror',e=>row.errors.push(e.message));await p.addInitScript(()=>{window.__p02BohrSubmit=0;document.addEventListener('submit',e=>{if(e.isTrusted)window.__p02BohrSubmit++;},true);});
const file=path.join(out,preset+'.html');row.html=host==='file'?{bytes:fs.statSync(file).size,sha256:sha(fs.readFileSync(file))}:null;
await p.goto(host==='web'?sv.origin+'/PhysForge/?model='+model+'&preset='+preset:pathToFileURL(file).href,{waitUntil:'load'});
if(host==='web'){const sel=p.getByTestId('preset-select');await sel.waitFor({state:'attached'});assert.equal(await sel.inputValue(),preset);assert.ok((await p.locator('script[src]').evaluateAll(ss=>ss.map(x=>new URL(x.src).pathname))).includes(entry));}else{const sh=p.getByTestId('singlefile-shell');await sh.waitFor({state:'visible'});assert.equal(await sh.getAttribute('data-model-id'),model);assert.equal(await p.getByTestId('sf-f04-presets').inputValue(),preset);}
const cv=host==='web'?'simulation-canvas':'sf-canvas';row.initial=await snap(p,cv,n,pop,probe,E);
async function original(tag){const b=await p.screenshot({animations:'disabled'}),f=preset+'-'+host+'-'+tag+'.png';fs.writeFileSync(path.join(out,f),b);row.images.push({file:f,bytes:b.length,sha256:sha(b)});}
await original('stock');
for(const [idx,next] of [pop==='ensemble'?'single-atom':'ensemble',pop].entries()){
const own=p.getByTestId('direct-scalar-n02-bohr-emission');await own.click();const select=p.getByTestId('direct-scalar-value-populationMode');await select.selectOption(next);await select.locator('xpath=..').getByRole('button',{name:'应用'}).click();
row['native'+idx]=await snap(p,cv,n,next,probe,E);assert.equal(await own.getAttribute('aria-expanded'),'false');
if(idx===0)await original('changed');}
assert.equal(await p.evaluate(()=>window.__p02BohrSubmit),2);assert.deepEqual(row.native1,row.initial);assert.deepEqual(row.errors,[]);assert.deepEqual(row.rejectedRequests,[]);row.status='PASS';
}catch(e){row.error=String(e.stack??e);}finally{await ctx.close();}}
try{br=await launchBrowser();report.browser=br.version();sv=await startDistServer();for(const args of cases)for(const host of ['web','file'])await run(host,...args);if(report.rows.length===4&&report.rows.every(r=>r.status==='PASS'))report.status='PASS_SCOPED_TWO_STATIC_BOHR_COMPARISONS';}
finally{if(br)await br.close();if(sv)await new Promise(r=>sv.server.close(r));fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');console.log('P02_BOHR_RESULT '+JSON.stringify(report));if(report.status==='HOLD')process.exitCode=1;}
