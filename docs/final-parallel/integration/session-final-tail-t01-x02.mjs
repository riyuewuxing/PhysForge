import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer,selectPreset} from '../../../scripts/visual-audit.mjs';
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
assert.equal(source,process.env.GITHUB_SHA);
assert.ok(!fs.existsSync('simulations/stse-em-launch-regen-brake'));
const product=process.env.PF_TAIL_PRODUCT;
assert.equal(product,'6927379f0779a70ae9bc485c8b55741b120f7818');
const out='artifacts/final-tail-x02';fs.mkdirSync(out,{recursive:true});
const report={source,product,rows:[]};
const save=()=>fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));
const {server,origin}=await startDistServer(),browser=await launchBrowser();
const model='exp-electrical-error-lab',preset='caliper-micrometer-drill';
try{
 for(const viewport of [{width:1024,height:571},{width:1920,height:1080}]){
  const row={viewport,status:'NOT_RUN',errors:[],external:[],files:[]};report.rows.push(row);
  const ctx=await browser.newContext({viewport,locale:'zh-CN',deviceScaleFactor:1,serviceWorkers:'block'});
  const page=await ctx.newPage();page.setDefaultTimeout(15000);
  page.on('pageerror',e=>row.errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')row.errors.push(m.text())});
  page.on('response',r=>{if(r.status()>=400)row.errors.push(r.status()+' '+r.url())});
  page.on('request',r=>{if(/^https?:/.test(r.url())&&new URL(r.url()).origin!==new URL(origin).origin)row.external.push(r.url())});
  await page.addInitScript(()=>{
   const P=CanvasRenderingContext2D.prototype,clear=P.clearRect,fill=P.fillText;
   const records=new WeakMap();
   P.clearRect=function(...args){if(this.canvas instanceof HTMLCanvasElement&&this.canvas.dataset.testid==='simulation-canvas')records.set(this.canvas,[]);return clear.apply(this,args)};
   P.fillText=function(...args){if(this.canvas instanceof HTMLCanvasElement&&this.canvas.dataset.testid==='simulation-canvas'){
    let list=records.get(this.canvas);if(!list){list=[];records.set(this.canvas,list)}list.push(String(args[0]));if(list.length>10000)list.splice(0,list.length-10000);
   }return fill.apply(this,args)};
   window.__pfX02Text=canvas=>{
    const all=records.get(canvas)??[];
    // Host may repaint by filling the background, not calling clearRect.
    // The exact authored instrument header occurs once per paint. Return only
    // the latest paint suffix (contains both full derivations and handle labels).
    const start=all.findLastIndex(t=>t.startsWith('游标 ')&&t.includes('分度 · 主尺/mm'));
    return start<0?[]:all.slice(start);
   };
  });
  const settle=async()=>{await page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame)});await page.waitForTimeout(150)};
  const cv=page.getByTestId('simulation-canvas');
  const sample=()=>cv.evaluate(e=>({state:JSON.parse(e.dataset.electricalErrorRendered??'null'),texts:window.__pfX02Text(e),rect:{x:e.getBoundingClientRect().x,y:e.getBoundingClientRect().y,width:e.getBoundingClientRect().width,height:e.getBoundingClientRect().height}}));
  const capture=async tag=>{await settle();const name=viewport.width+'--'+tag+'.png';const b=await page.screenshot({path:out+'/'+name});row.files.push({name,sha256:createHash('sha256').update(b).digest('hex')})};
  const checkIdle=s=>{
   assert.equal(s.state.mode,'caliper-micrometer');
   assert.equal(s.texts.filter(t=>t.startsWith('游标 ')&&t.includes('分度 · 主尺/mm')).length,1);
   assert.ok(s.texts.some(t=>t.includes('未模拟估读、零误差或机械间隙')),'incomplete current instrument paint');
   for(const value of [s.state.instrument.vernierReadoutMm,s.state.instrument.microReadoutMm]){
    const num=value.toFixed(2);
    assert.ok(s.texts.some(t=>t.includes(' = '+num+' mm')),'missing dedicated derivation '+num);
    assert.ok(!s.texts.includes(num+'mm'),'redundant idle label '+num);
   }
  };
  try{
   await page.goto(origin+'/PhysForge/?model='+model+'&preset='+preset,{waitUntil:'domcontentloaded'});
   await page.waitForFunction(id=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===id,model);
   if(!await page.getByTestId('right-control-panel').isVisible())await page.getByTestId('rail-btn-parameters').click();
   await selectPreset(page,preset,true);assert.equal(await page.getByTestId('preset-select').inputValue(),preset);
   if(await page.getByTestId('btn-close-parameter-panel').isVisible())await page.getByTestId('btn-close-parameter-panel').click();
   await page.waitForFunction(()=>Boolean(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.electricalErrorRendered));
   await page.mouse.move(5,5);await settle();row.before=await sample();checkIdle(row.before);await capture('studio-idle');
   const {state:s,rect:r}=row.before,point={x:r.x+s.caliperHandle.x,y:r.y+s.caliperHandle.y};
   assert.ok(point.x>=r.x&&point.x<r.x+r.width&&point.y>=r.y&&point.y<r.y+r.height,'handle outside canvas');
   await page.mouse.move(point.x,point.y);await settle();row.hover=await sample();
   assert.ok(row.hover.texts.some(t=>t.includes(s.instrument.vernierReadoutMm.toFixed(2)+'mm')),'hover label missing');
   await capture('hover');
   await page.mouse.down();await page.mouse.move(point.x+2*s.pxPerCaliperMm,point.y,{steps:12});await page.mouse.up();
   await page.waitForFunction(before=>Math.abs(JSON.parse(document.querySelector('[data-testid="simulation-canvas"]').dataset.electricalErrorRendered).targetV-before)>0.5,s.targetV);
   await page.mouse.move(5,5);await settle();row.after=await sample();checkIdle(row.after);
   assert.ok(Math.abs(row.after.state.instrument.vernierReadoutMm-s.instrument.vernierReadoutMm-2)<0.3,'caliper drag quantization');
   assert.equal(row.after.state.targetM,s.targetM);await capture('studio-dragged');
   await page.getByTestId('btn-fullscreen-speech').click();await page.getByTestId('btn-exit-fullscreen-speech').waitFor({state:'visible'});
   await page.mouse.move(5,5);await settle();row.stage=await sample();checkIdle(row.stage);await capture('stage-idle');
   assert.deepEqual(row.errors,[]);assert.deepEqual(row.external,[]);row.status='PASS';
  }catch(e){row.status='FAIL';row.errors.push(String(e));try{await capture('failure')}catch{}}
  finally{await ctx.close();save();console.log(JSON.stringify({viewport,status:row.status,errors:row.errors}))}
 }
}finally{await browser.close();await new Promise(r=>server.close(r));save()}
assert.ok(report.rows.every(r=>r.status==='PASS'),'X02 actual interaction regression');
