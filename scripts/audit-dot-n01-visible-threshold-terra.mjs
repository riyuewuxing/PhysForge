import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const model='modern-photoelectric-compton', preset='photoelectric-sodium-violet';
const out='artifacts/dot-direct-n01-visible-threshold-terra', source=process.env.GITHUB_SHA;
const sha=x=>createHash('sha256').update(x).digest('hex');
fs.mkdirSync(out,{recursive:true});
const html=path.join(out,'n01-visible.html');
execFileSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',model,'--preset',preset,'--out',html],{stdio:'inherit',timeout:150000});
const bytes=fs.readFileSync(html); assert.ok(bytes.length>0 && bytes.length<=2500000);
const report={source,scope:'single already-approved sodium classroom stock: native painted wavelength handle 405 -> 650 -> 405 nm; both wavelengths visible, initial state only, both hosts',fixture:{bytes:bytes.length,sha256:sha(bytes)},rows:[]};
const server=await startDistServer(),browser=await launchBrowser();
try{
 for(const host of ['web','file']){
  const offline=host==='file',row={host,status:'HOLD',screenshots:[],errors:[]};report.rows.push(row);
  const ctx=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,offline,locale:'zh-CN',serviceWorkers:'block'});
  const page=await ctx.newPage();page.setDefaultTimeout(15000);
  page.on('pageerror',e=>row.errors.push(e.message));
  page.on('request',q=>{if(/^https?:/i.test(q.url())&&(offline||!q.url().startsWith(server.origin+'/')))row.errors.push('external request')});
  await page.route('**/*',q=>/^https?:/i.test(q.request().url())&&(offline||!q.request().url().startsWith(server.origin+'/'))?q.abort():q.continue());
  const capture=async name=>{const f=host+'-'+name+'.png',b=await page.screenshot({path:path.join(out,f),animations:'disabled'});row.screenshots.push({file:f,bytes:b.length,sha256:sha(b)});};
  try{
   await page.goto(offline?pathToFileURL(path.resolve(html)).href:server.origin+'/PhysForge/?model='+model+'&preset='+preset,{waitUntil:'domcontentloaded'});
   if(!offline){const select=page.getByTestId('preset-select');await select.waitFor({state:'attached'});assert.equal(await select.inputValue(),preset);const close=page.getByTestId('btn-close-parameter-panel');if(await close.isVisible())await close.click();}
   else assert.equal(new URL(page.url()).protocol,'file:');
   const canvas=page.getByTestId(offline?'sf-canvas':'simulation-canvas');
   const snap=()=>canvas.evaluate(el=>JSON.parse(el.dataset.quantumRendered||'null'));
   await page.waitForFunction(id=>{const x=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.quantumRendered||'null');return x?.mode==='photoelectric'&&x.wavelengthNm===405&&x.intensityRel===1.4&&x.outerTime===0},offline?'sf-canvas':'simulation-canvas');
   const before=await snap();row.before=before;await capture('initial');
   assert.equal(before.cathodeMetal,'Na'); assert.equal(before.outerTime,0);
   assert.ok(before.currentMa>0&&before.maxKineticEv>0&&before.thresholdPassed===1);
   const viewportName=offline?'quantumDirectViewport':'quantumView';
   async function dragWave(fromNm,toNm){
     const snap0=await canvas.evaluate((el,vn)=>({view:JSON.parse(el.dataset[vn]||'null'),rect:el.getBoundingClientRect().toJSON()}),viewportName);
     const v=snap0.view,r=snap0.rect;
     assert.ok(v&&Number.isFinite(v.scale)&&v.scale>0);
     const portrait=v.width<=500&&v.height>=1.25*v.width, a=portrait?{x:1.2,y:1.82}:{x:0,y:0};
     const world=n=>({x:-2.28+a.x,y:-.15+(750-n)/550*.8+a.y});
     const screen=n=>{const p=world(n),ppm=.24*Math.min(v.width,v.height)*v.scale;return {
       x:r.x+(.45*v.width+(v.offsetX||0)+p.x*ppm)*r.width/v.width,
       y:r.y+(.5*v.height+(v.offsetY||0)-p.y*ppm)*r.height/v.height};};
     const from=screen(fromNm),to=screen(toNm);
     assert.ok(await page.evaluate(({x,y,id})=>document.elementFromPoint(x,y)===document.querySelector('[data-testid="'+id+'"]'),{...from,id:offline?'sf-canvas':'simulation-canvas'}));
     await page.mouse.move(from.x,from.y);
     await page.waitForFunction(id=>getComputedStyle(document.querySelector('[data-testid="'+id+'"]')).cursor==='pointer',offline?'sf-canvas':'simulation-canvas',{timeout:6000});
     await page.mouse.down();try{await page.mouse.move(to.x,to.y,{steps:1});}finally{await page.mouse.up();}
     await page.waitForFunction(({id,n})=>{const v=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.quantumRendered||'null');return v?.wavelengthNm===n&&v.outerTime===0},{id:offline?'sf-canvas':'simulation-canvas',n:toNm});
     return {from,to};
   }
   row.dragOut=await dragWave(405,650);
   const red=await snap();assert.equal(red.wavelengthNm,650);assert.equal(red.thresholdPassed,0);assert.equal(red.currentMa,0);assert.equal(red.emissionActive,0);assert.equal(red.outerTime,0);
   row.red=red;await capture('dragged-visible-red');
   row.dragRestore=await dragWave(650,405);
   const restored=await snap();assert.equal(restored.wavelengthNm,405);assert.equal(restored.thresholdPassed,1);assert.ok(restored.currentMa>0);assert.equal(restored.outerTime,0);
   assert.equal(restored.currentMa,before.currentMa);assert.equal(restored.maxKineticEv,before.maxKineticEv);assert.deepEqual(row.errors,[]);
   row.restored=restored;await capture('restored');
   row.status='PASS_SCOPED_VISIBLE_THRESHOLD_HANDLE_RESTORE';
  }catch(e){row.error=String(e.stack||e);await capture('HOLD').catch(()=>{});}finally{await ctx.close();}
 }
}finally{await browser.close();await new Promise(r=>server.server.close(r));}
report.status=report.rows.length===2&&report.rows.every(r=>r.status.startsWith('PASS'))?'PASS_SCOPED':'HOLD';
fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));console.log('N01_VISIBLE_APPLY',report.status);
if(report.status==='HOLD')process.exitCode=1;
