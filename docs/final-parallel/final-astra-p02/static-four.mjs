// Safe, passive initial witnesses only. Each origin lands directly on its one allowlisted
// stock. No click, key, playback, stepping, parameter changes, or scene-owner activation.
import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';import {createHash} from 'node:crypto';import {execFileSync} from 'node:child_process';import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from '../../../scripts/visual-audit.mjs';
const allow=[
  {id:'M10',model:'astro-orbital-mechanics',stock:'binary-lagrange-roche',fileSelect:null},
  {id:'S04',model:'stse-gravity-assist-rendezvous',stock:'rendezvous-prograde-paradox',fileSelect:'sf-f07-presets'},
  {id:'C03',model:'comp-relativity-quantum-tunneling',stock:'minkowski-lorentz-twins',fileSelect:null},
  {id:'N03',model:'modern-nuclear-recoil-decay',stock:'half-life-mc-ensemble',fileSelect:'sf-f05-presets'}
];
const out=path.resolve('artifacts/p02-static-joint'),sha=b=>createHash('sha256').update(b).digest('hex');
const product=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();assert.equal(product,process.env.PF_PRODUCT_SHA);
const entry=fs.readFileSync('apps/web/dist/index.html','utf8').match(/src="([^"]*\/assets\/index-[^"]+\.js)"/)?.[1];assert.ok(entry?.startsWith('/PhysForge/assets/'));
const report={product,driver:process.env.GITHUB_SHA,run:process.env.GITHUB_RUN_ID,entry,scope:'Four classroom initial states, two real origins. No inputs or playback. Not a new stock, full V4, temporal or device acceptance.',rows:[],status:'HOLD'};
function readAtRest({id,host,canvas}) {
 const c=document.querySelector('[data-testid="'+canvas+'"]');if(!c)return null;
 const j=k=>JSON.parse(c.dataset[k]??'null');
 if(id==='M10'){if(host==='web'){const q=j('m10Rendered');return q&&{mode:q.mode,tNormalized:q.tNorm,tSimulation:q.tSim,historyCount:q.historyCount};}
 const el=document.querySelector('[data-testid="sf-summary-clock"]'),owner=document.querySelector('[data-testid="direct-scalar-binary-system-inputs"]');return el&&owner&&{classroomOwner:(owner.textContent??'').trim(),sampleTime:Number(el.getAttribute('data-sample-time'))};}
 if(id==='S04'){const q=j('orbitCompareRendered');return q&&{mode:q.mode,outerTime:q.outerTime};}
 if(id==='C03'){const q=j('relativityQuantumRendered');return q?.params&&{mode:q.mode,t:q.t,beta:q.params.lorentzBeta,x:q.params.eventX,ct:q.params.eventCt};}
 if(id==='N03'){const q=j('nuclearRendered');return q&&{mode:q.mode,outerTime:q.outerTime,t:q.t,N0:q.nucleiCountN0,halfLife:q.halfLifeS,seed:q.seed,remaining:q.remainingCount,expected:q.expectedRemainingCount,fraction:q.remainingFraction};}
 return null;
}
const want=(id,host)=>id==='M10'?(host==='web'?{mode:'binary-lagrange',tNormalized:0,tSimulation:0,historyCount:1}:{classroomOwner:'双星初始参数',sampleTime:0}):id==='S04'?{mode:'rendezvous',outerTime:0}:id==='C03'?{mode:'minkowski-relativity',t:0,beta:.6,x:3,ct:5}:{mode:'half-life-mc',outerTime:0,t:0,N0:1600,halfLife:2,seed:20261122,remaining:1600,expected:1600,fraction:1};
let browser,server;
async function check(a,host){const {id,model,stock,fileSelect}=a;const file=host==='file',canvas=file?'sf-canvas':'simulation-canvas',row={id,host,model,stock,status:'HOLD',networkRejected:[],errors:[],images:[]};report.rows.push(row);
const ctx=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,locale:'zh-CN',offline:file,serviceWorkers:'block'});
try{
 await ctx.route('**/*',r=>{const u=new URL(r.request().url());if(['http:','https:'].includes(u.protocol)&&(file||u.origin!==server.origin)){row.networkRejected.push(u.origin);return r.abort();}return r.continue();});
 const p=await ctx.newPage();p.on('pageerror',e=>row.errors.push(e.message));p.setDefaultTimeout(12000);
 await p.addInitScript(()=>{window.__p02PassiveEvents=[];for(const t of ['pointerdown','keydown','submit'])document.addEventListener(t,e=>{if(e.isTrusted)window.__p02PassiveEvents.push(e.type);},true);});
 const html=path.join(out,stock+'.html');const url=file?pathToFileURL(html).href:server.origin+'/PhysForge/?model='+model+'&preset='+stock;
 await p.goto(url,{waitUntil:'load'});assert.equal(p.url(),url);const cv=p.getByTestId(canvas);await cv.waitFor({state:'visible'});
 if(!file){const sel=p.getByTestId('preset-select');await sel.waitFor({state:'attached'});assert.equal(await sel.inputValue(),stock);assert.ok((await p.locator('script[src]').evaluateAll(ss=>ss.map(s=>new URL(s.src).pathname))).includes(entry));}
 else {const shell=p.getByTestId('singlefile-shell');await shell.waitFor({state:'visible'});assert.equal(await shell.getAttribute('data-model-id'),model);const sized=fs.statSync(html).size;assert.ok(sized>200000&&sized<=2500000);
 row.html={bytes:sized,sha256:sha(fs.readFileSync(html))};if(fileSelect){assert.equal(await p.getByTestId(fileSelect).inputValue(),stock);}else{const b=p.getByTestId('sf-preset-list').locator('button[aria-pressed="true"]');assert.equal(await b.count(),1);assert.equal(await b.getAttribute('data-preset-id'),stock);}}
 const args={id,host,canvas};let actual=null;for(let i=0;i<55;i++){actual=await p.evaluate(readAtRest,args);if(JSON.stringify(actual)===JSON.stringify(want(id,host)))break;await p.waitForTimeout(100);}
 row.actual=actual;assert.deepEqual(actual,want(id,host));await p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
 if(id==='N03'){const prefix=file?'sf-f05-':'f05-';row.visibleCounts={};for(const k of ['remainingCount','expectedRemainingCount']){const text=(await p.getByTestId(prefix+k).innerText()).trim();row.visibleCounts[k]=text;assert.ok(/^1600(?:\.0+)?\s*个$/u.test(text));}}
 if(id==='C03'){row.auditNote='Input witness x=3, ct=5 gives timelike interval 16 in classroom units; not an assertion on an unobserved transformed label.';assert.equal(actual.ct**2-actual.x**2,16);}
 const paint=await cv.evaluate(c=>{const r=c.getBoundingClientRect(),ctx=c.getContext('2d');if(!ctx)return {w:r.width,h:r.height,colors:0};const {data,width,height}=ctx.getImageData(0,0,c.width,c.height);const colors=new Set();let chroma=0;for(let y=0;y<height;y+=2)for(let x=0;x<width;x+=2){const i=(y*width+x)*4;if(data[i+3]<32)continue;const [r,g,b]=data.subarray(i,i+3);colors.add((r>>4)*256+(g>>4)*16+(b>>4));if(Math.max(r,g,b)-Math.min(r,g,b)>40&&Math.max(r,g,b)>100)chroma++;}return {w:r.width,h:r.height,colors:colors.size,coloredSamples:chroma,buffer:[c.width,c.height]};});
 row.paint=paint;assert.ok(paint.w>=300&&paint.h>=150&&paint.colors>=12&&paint.coloredSamples>=45,'nonblank and differentiated original canvas');
 await p.waitForTimeout(350);assert.deepEqual(await p.evaluate(readAtRest,args),actual);assert.deepEqual(await p.evaluate(()=>window.__p02PassiveEvents),[]);
 for(const kind of ['page','canvas']){const b=kind==='page'?await p.screenshot({animations:'disabled'}):await cv.screenshot({animations:'disabled'}),name=id+'-'+host+'-'+kind+'.png';fs.writeFileSync(path.join(out,name),b);row.images.push({file:name,bytes:b.length,sha256:sha(b)});}
 assert.deepEqual(await p.evaluate(readAtRest,args),actual);assert.deepEqual(await p.evaluate(()=>window.__p02PassiveEvents),[]);assert.deepEqual(row.networkRejected,[]);assert.deepEqual(row.errors,[]);row.status='PASS';
}catch(e){row.error=String(e.stack??e);}finally{await ctx.close();}}
try{browser=await launchBrowser();server=await startDistServer();report.browser=browser.version();for(const a of allow)for(const h of ['web','file'])await check(a,h);if(report.rows.length===8&&report.rows.every(r=>r.status==='PASS'))report.status='PASS_FOUR_INITIAL_WITNESSES_ON_BOTH_ORIGINS';}
finally{if(browser)await browser.close();if(server)await new Promise(r=>server.server.close(r));fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');console.log('P02_STATIC4 '+JSON.stringify(report));if(report.status==='HOLD')process.exitCode=1;}