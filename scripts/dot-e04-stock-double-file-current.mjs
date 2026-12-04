import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser} from './visual-audit.mjs';
const o=path.resolve('artifacts/v4-e04-stock-double-file'),p=path.join(o,'stock-double.html'),sha=x=>createHash('sha256').update(x).digest('hex');
const r={pin:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),status:'PENDING',network:[],errors:[],images:[]};
fs.mkdirSync(o,{recursive:true});
let browser,page;
const c=()=>page.getByTestId('sf-canvas');
const actual=()=>c().evaluate(e=>JSON.parse(e.dataset.inductionRendered||'null'));
const ur=()=>page.locator('[data-e04-last-sample]').evaluate(e=>JSON.parse(e.dataset.e04LastSample));
const near=(a,b,e,n)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<e,n+': '+a+' vs '+b);
const wait=async t=>{await page.waitForFunction(t=>{const q=JSON.parse(document.querySelector('[data-testid=sf-canvas]')?.dataset.inductionRendered||'null');return q?.rodMode==='double'&&Math.abs(q.t-t)<1e-7;},t);return actual();};
async function shot(name){const f=name+'.png',b=await page.screenshot({type:'png'});fs.writeFileSync(path.join(o,f),b);r.images.push({file:f,sha:sha(b)});}
try{
 const bytes=fs.readFileSync(p);r.file={bytes:bytes.length,sha:sha(bytes)}; assert.ok(bytes.length<3*1024*1024);
 browser=await launchBrowser();r.browser=browser.version();
 const ctx=await browser.newContext({viewport:{width:1280,height:800},deviceScaleFactor:1,locale:'zh-CN',offline:true,serviceWorkers:'block'});
 await ctx.addInitScript(()=>{window.verifiedDouble=[];document.addEventListener('click',e=>{const b=e.target.closest?.('button');if(b)window.verifiedDouble.push([b.innerText.trim(),e.isTrusted]);},true);});
 page=await ctx.newPage();page.setDefaultTimeout(11000);page.on('pageerror',e=>r.errors.push(e.message));page.on('request',e=>{if(/^https?:/.test(e.url()))r.network.push(e.url());});
 await page.goto(pathToFileURL(p).href,{waitUntil:'domcontentloaded'});assert.equal(new URL(page.url()).protocol,'file:');
 const orig=await wait(0);r.initial=orig;near(orig.current,3.6,1e-9,'the current at authentic zero');assert.equal(orig.v1,6);assert.equal(orig.v2,0);
 await page.getByRole('button',{name:'单步',exact:true}).click();
 const state=await wait(1/60),difference=6*Math.exp(-1.35*state.t);r.step=state;
 near(state.current,.6*difference,1e-8,'file current');near(2*state.v1+state.v2,12,1e-8,'momentum');near(state.v1-state.v2,difference,1e-8,'speed difference');
 await page.waitForFunction(()=>Math.abs(JSON.parse(document.querySelector('[data-e04-last-sample]')?.dataset.e04LastSample||'null')?.t-1/60)<1e-7);
 const s0=await ur();assert.ok(s0.count>=2);assert.equal(s0.channelA,'v1');assert.equal(s0.channelB,'v2');near(s0.a,state.v1,1e-9,'actual file plot A');near(s0.b,state.v2,1e-9,'actual file plot B');
 await page.getByTestId('sf-scope-channel-b').selectOption('current');
 await page.waitForFunction(()=>JSON.parse(document.querySelector('[data-e04-last-sample]')?.dataset.e04LastSample||'null')?.channelB==='current');
 const s1=await ur();assert.equal(s1.channelA,'v1');near(s1.a,s0.a,1e-10,'independent A');near(s1.b,state.current,1e-9,'actual file plot I');assert.deepEqual(await actual(),state);
 r.plots=[s0,s1];await shot('01-double-stock-native-file-step');
 await page.getByRole('button',{name:'复位',exact:true}).click();assert.deepEqual(await wait(0),orig);
 await page.reload({waitUntil:'domcontentloaded'});assert.deepEqual(await wait(0),orig);
 assert.deepEqual(r.errors,[]);assert.deepEqual(r.network,[]);r.status='PASS_ACTUAL_DOUBLE_STOCK_FILE_ORIGIN';
}catch(e){r.error=String(e.stack??e);process.exitCode=1;try{if(page)await shot('failed-native');}catch{}}
finally{await browser?.close();fs.writeFileSync(path.join(o,'report.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify({status:r.status,error:r.error}));}
