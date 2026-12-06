import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser} from '../../../scripts/visual-audit.mjs';
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();assert.equal(source,process.env.GITHUB_SHA);
const out='artifacts/chat01-n03-offline',hash=b=>createHash('sha256').update(b).digest('hex');fs.mkdirSync(out,{recursive:true});
const html=path.resolve(out,'modern-nuclear-recoil-decay.html');
execFileSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model','modern-nuclear-recoil-decay','--out',html],{stdio:'inherit',timeout:180000});

const ids=['cloud-chamber-alpha-external','cloud-chamber-beta-internal','half-life-mc-ensemble','chain-fission-control-rod'],modes=['cloud-chamber-recoil','cloud-chamber-recoil','half-life-mc','chain-fission'];
let seed=20261122>>>0;const events=Array.from({length:1600},()=>{seed=(seed+0x6d2b79f5)>>>0;let a=Math.imul(seed^(seed>>>15),seed|1);a^=a+Math.imul(a^(a>>>7),a|61);const u=((a^(a>>>14))>>>0)/4294967296;return -2*Math.log1p(-Math.min(1-Number.EPSILON,Math.max(Number.EPSILON,u)))/Math.LN2});
const near=(a,b,t=1e-8)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=t*Math.max(1,Math.abs(b)),JSON.stringify({a,b}));
function verify(q){assert.ok(q&&modes.includes(q.mode));if(q.mode==='half-life-mc'){assert.equal(q.nucleiCountN0,1600);assert.equal(q.seed,20261122);near(q.expectedRemainingCount,1600*2**(-q.t/q.halfLifeS));assert.equal(q.remainingCount,events.filter(x=>x*q.halfLifeS/2>q.t).length);near(q.t,q.outerTime);}else{near(q.t,0);near(q.outerTime,0);if(q.mode==='cloud-chamber-recoil'){near(q.radiusRatio,q.decayKind==='alpha'?43:91,1e-5);near(q.qValueMev,q.emittedKineticMev+q.daughterKineticMev);}}}
const report={source,htmlSha256:hash(fs.readFileSync(html)),rows:[],errors:[],external:[],status:'RUNNING'};
const browser=await launchBrowser(),sizes=[{width:390,height:844},{width:1024,height:571},{width:1280,height:720}];
const physical=q=>q;
try{
 for(const viewport of sizes){const context=await browser.newContext({viewport,deviceScaleFactor:viewport.width===390?2:1,locale:'zh-CN',offline:true,serviceWorkers:'block'});
 const page=await context.newPage();page.setDefaultTimeout(18000);page.on('pageerror',e=>report.errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url()))report.external.push(r.url());});
 const cv=page.getByTestId('sf-canvas'),toggle=page.getByTestId('sf-toggle-parameters'),panel=page.getByTestId('sf-parameter-panel');
 const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
 const read=()=>cv.evaluate(n=>JSON.parse(n.dataset.nuclearRendered||'null'));
 const shot=async(row,tag)=>{const file=viewport.width+'-'+row.theme+'-'+row.id+'-'+tag+'.png';row.images.push({file,sha256:hash(await page.screenshot({path:out+'/'+file,animations:'disabled'}))});};
 try{
 await page.goto(pathToFileURL(html).href,{waitUntil:'domcontentloaded'});assert.equal(await page.evaluate(()=>navigator.onLine),false);
 for(const theme of ['chalkboard','projector']){
 if(theme==='projector'){await page.getByRole('button',{name:'黑板深蓝',exact:true}).click();await page.waitForFunction(()=>document.documentElement.dataset.theme==='projector');}
 for(const id of ids){const row={id,theme,viewport,status:'HOLD',images:[],errors:[],checks:[]};report.rows.push(row);
 try{
 if(await toggle.getAttribute('aria-expanded')!=='true')await toggle.click();const btn=panel.locator('[data-preset-id="'+id+'"]');await btn.click();await settle();assert.equal(await btn.getAttribute('aria-pressed'),'true');
 if(viewport.width===390)await toggle.click();await cv.scrollIntoViewIfNeeded();await settle();const s=await read();verify(s);assert.equal(s.mode,modes[ids.indexOf(id)]);assert.equal(s.t,0);row.initial=s;
 const rect=await cv.boundingBox();assert.ok(rect.y>=-1&&rect.y+rect.height<=viewport.height+1,'canvas inaccessible');await shot(row,'initial');
 let step=s;
 const play=page.getByTestId('sf-play-pause'),one=page.getByRole('button',{name:'单步',exact:true});
 if(id===ids[2]){await one.click();await page.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=sf-canvas]').dataset.nuclearRendered).t>0);await settle();step=await read();verify(step);await play.click();await page.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=sf-canvas]').dataset.nuclearRendered).t>.5);await play.click();await settle();step=await read();verify(step);await cv.scrollIntoViewIfNeeded();await shot(row,'paused');}
 else{assert.ok(await play.isDisabled()&&await one.isDisabled());assert.deepEqual(await read(),s);}
 row.step=step;
 if(await toggle.getAttribute('aria-expanded')!=='true')await toggle.click();const box=page.getByTestId('sf-layer-main');await box.scrollIntoViewIfNeeded();await settle();assert.ok(await box.isChecked());
 const before=await cv.evaluate(c=>c.toDataURL());await box.uncheck();await settle();const hidden=await cv.evaluate(c=>c.toDataURL());assert.notEqual(hidden,before);await box.check();await settle();assert.equal(await cv.evaluate(c=>c.toDataURL()),before);assert.deepEqual(physical(await read()),physical(step));row.layer={before:hash(before),hidden:hash(hidden)};
 if(id===ids[2])await page.getByRole('button',{name:'复位',exact:true}).click();await settle();assert.deepEqual(physical(await read()),physical(s));
 row.status='PASS_SCOPED';
 }catch(e){row.errors.push(String(e.stack||e));await shot(row,'HOLD').catch(()=>{});}fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));
 }}
 }finally{await context.close();}}
 assert.equal(report.rows.length,24);assert.deepEqual(report.errors,[]);assert.deepEqual(report.external,[]);assert.ok(report.rows.every(r=>r.status==='PASS_SCOPED'),JSON.stringify(report.rows.filter(r=>r.status!=='PASS_SCOPED').map(r=>({id:r.id,theme:r.theme,viewport:r.viewport,errors:r.errors}))));report.status='PASS_SCOPED';
}finally{await browser.close();fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));fs.writeFileSync(out+'/SHA256SUMS',fs.readdirSync(out).filter(n=>n!=='SHA256SUMS').sort().map(n=>hash(fs.readFileSync(out+'/'+n))+'  '+n).join('\n')+'\n');}
