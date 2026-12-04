import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {chromium} from 'playwright';
import {startDistServer} from './visual-audit.mjs';

const out='artifacts/e07-sine-neutral-tail',dist='apps/web/dist',model='em-ac-generator-rms',preset='sine-ac-neutral-plane';
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),product=process.env.PHYSFORGE_PRODUCT_SHA;
const sha=b=>createHash('sha256').update(b).digest('hex');
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
 const p=path.join(d,e.name);return e.isDirectory()?walk(p):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,p),sha(fs.readFileSync(p))]];
});
const report={product,source,model,preset,scope:'real visible load control and one native sine SVG only',phases:{},red:[],errors:[],requests:[],images:{}};
fs.mkdirSync(out,{recursive:true});
let browser,server,origin,failed;
const id=(p,k)=>p.getByTestId(k);
const base=p=>p.evaluate(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]').dataset.generatorRendered));
const stopUI=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
async function photo(p,n,loc){
 const name=n+'.png',opts={path:path.join(out,name),timeout:9000};
 const bytes=loc?await loc.screenshot(opts):await p.screenshot(opts);
 report.images[name]={bytes:bytes.length,sha256:sha(bytes),kind:loc?'native SVG locator grab':'native full viewport original'};
 return name;
}
async function gate(p,n,fn){
 try{await fn();report.phases[n]='SCOPED_ASSERTED_PENDING_ORIGINAL_REVIEW';}
 catch(e){failed??=e;report.phases[n]='RED';report.red.push({name:n,error:String(e.stack??e)});await photo(p,'stopped-'+n).catch(()=>{});}
}
async function selectStock(p){
 await id(p,'preset-select').selectOption(preset);
 await p.locator('[data-testid=topbar] [data-testid=btn-reset]').click();
 await p.waitForFunction(()=>{const s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.generatorRendered??'null');
  return s?.waveform==='sine'&&s.t===0&&s.loadR===10;});
 await stopUI(p);return base(p);
}
async function realLoad(p){
 const old=await selectStock(p),r=id(p,'param-slider-loadR'),details=r.locator('xpath=ancestor::details[1]');
 assert.equal(await details.count(),1);
 const s=details.locator('summary'),initiallyOpen=await details.getAttribute('open')!==null;
 const title=await s.innerText();
 assert.match(title,/更多参数与图层/);
 if(!initiallyOpen)await s.click();
 assert.notEqual(await details.getAttribute('open'),null);
 await r.scrollIntoViewIfNeeded();
 await r.waitFor({state:'visible'});
 await r.focus();
 const initial=await r.evaluate(e=>{
  const b=e.getBoundingClientRect();
  return {input:e.value,min:e.min,max:e.max,step:e.step,active:document.activeElement===e,rect:[b.x,b.y,b.width,b.height],
   hitCenter:document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)===e};
 });
 report.control={initiallyOpen,title,initial,base:old,before:await photo(p,'30-visible-load-control-stock')};
 assert.ok(initial.active&&initial.hitCenter,'real visible input receives keyboard and pointer');
 assert.deepEqual([initial.input,initial.min,initial.max,initial.step],['10','2','30','2']);
 await p.evaluate(()=>{window.__e07ActualInput=[]; const r=document.querySelector('[data-testid=param-slider-loadR]');
  for(const type of ['input','change','keydown','click'])r.addEventListener(type,e=>window.__e07ActualInput.push({type:e.type,trust:e.isTrusted,value:e.target.value,key:e.key??null}));});
 await r.press('ArrowRight');await stopUI(p);
 report.control.afterKeyboard=await r.inputValue();
 // If this browser does not change the keyboard-focused range, try one actual visible click.
 if(report.control.afterKeyboard==='10'){
  const b=await r.boundingBox();
  await p.mouse.click(b.x+b.width*(10/28),b.y+b.height/2);
  await stopUI(p);
 }
 report.control.events=await p.evaluate(()=>window.__e07ActualInput);
 const actual=await base(p);
 report.control.changedInput=await r.inputValue();report.control.actual=actual;report.control.after=await photo(p,'31-visible-load-R12');
 assert.equal(report.control.changedInput,'12');assert.equal(actual.loadR,12);assert.equal(actual.t,0);
 assert.equal(actual.sourceEmfV,0);assert.ok(Math.abs(actual.uRmsV-old.uRmsV)<1e-9);
 assert.ok(Math.abs(actual.pAvgW-old.pAvgW*10/12)<1e-9);
 assert.ok(report.control.events.some(x=>x.type==='input'&&x.trust&&x.value==='12'));
 assert.deepEqual(await selectStock(p),old);
 report.control.restoredExact=true;
}
async function realWorksheet(p){
 const before=await selectStock(p);
 await id(p,'btn-export-studio').click();const prev=id(p,'svg-preview-box');
 await prev.locator('svg').waitFor({state:'visible'});
 const pending=p.waitForEvent('download');await id(p,'btn-download-svg').click();const d=await pending;
 assert.equal(await d.failure(),null);
 const file='sine-neutral-worksheet-readable-rms.svg';
 await d.saveAs(path.join(out,file));const bytes=fs.readFileSync(path.join(out,file));
 const svg=await prev.evaluate((preview,raw)=>{
  const root=new DOMParser().parseFromString(raw,'image/svg+xml').documentElement,prev=preview.querySelector('svg');
  const m=e=>[...e.querySelectorAll('polyline')].map(o=>o.getAttribute('points'));
  const notes=e=>[...e.querySelectorAll('text')].map(t=>({s:t.textContent,x:t.getAttribute('x'),y:t.getAttribute('y'),size:t.getAttribute('font-size')}));
  return {viewBox:root.getAttribute('viewBox'),valid:root.localName==='svg'&&!root.querySelector('parsererror,image,script,foreignObject'),
   polylines:m(root),previewPolylines:m(prev),notes:notes(root),previewNotes:notes(prev)};
 }, bytes.toString('utf8'));
 report.svg={file,byteLength:bytes.length,sha256:sha(bytes),before,svg,photo:await photo(p,'32-native-readable-rms-SVG-preview',prev)};
 assert.ok(svg.valid);assert.equal(svg.viewBox,'0 0 900 520');
 assert.deepEqual(svg.polylines.map(p=>p.trim().split(/\s+/).length),[81,81,5]);
 assert.deepEqual(svg.polylines,svg.previewPolylines);
 const expected='Uᵣₘₛ = '+before.uRmsV.toFixed(2)+' V';
 assert.equal(svg.notes.filter(n=>n.s===expected).length,1);
 assert.equal(svg.previewNotes.filter(n=>n.s===expected).length,1);
 assert.ok(!svg.notes.some(n=>/\\mathrm|\\rm /.test(n.s)));
 assert.ok(svg.notes.some(n=>n.s==='源 e = 0.00 V'));
 await id(p,'btn-close-export-studio').click();await stopUI(p);assert.deepEqual(await base(p),before);
}
try{
 assert.match(product??'',/^[a-f0-9]{40}$/);
 const j=JSON.parse(fs.readFileSync(path.join(dist,'t02-build-provenance.json'),'utf8'));
 assert.equal(j.source,product);assert.equal(j.harness,source);assert.equal(j.run,process.env.GITHUB_RUN_ID);
 assert.equal(j.indexSha256,sha(fs.readFileSync(path.join(dist,'index.html'))));
 assert.equal(j.distSha256,sha(JSON.stringify(walk(dist))));report.build=j;
 ({origin,server}=await startDistServer());
 browser=await chromium.launch({headless:true});report.browser=browser.version();
 const c=await browser.newContext({viewport:{width:1280,height:720},deviceScaleFactor:1,locale:'zh-CN',acceptDownloads:true,serviceWorkers:'block'});
 try{
  const p=await c.newPage();p.setDefaultTimeout(10000);
  p.on('pageerror',e=>report.errors.push(e.message));
  p.on('console',m=>{if(m.type()==='error')report.errors.push(m.text());});
  p.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))report.requests.push(r.url());});
  await p.goto(origin+'/PhysForge/?model='+model);
  await p.waitForFunction(x=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===x,model);
  await gate(p,'real-load-input-details-open',()=>realLoad(p));
  await gate(p,'real-SVG-corrected-rms-only',()=>realWorksheet(p));
 }finally{await c.close();}
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.requests,[]);
}catch(e){failed??=e;report.red.push({name:'outer',error:String(e.stack??e)});}
finally{
 if(browser)await browser.close().catch(()=>{});
 if(server)await new Promise(r=>server.close(r));
 report.status=failed?'RED_PRESERVED':'SCOPED_ASSERTED_NOT_STRICT';
 fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
 if(failed){console.error(failed);process.exitCode=1;}
}
