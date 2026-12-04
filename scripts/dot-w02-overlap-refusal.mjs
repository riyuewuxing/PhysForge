import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const dir='artifacts/w02-overlap-refusal';
fs.mkdirSync(dir,{recursive:true});
const report={source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),cases:[],errors:[],status:'HOLD'};
const model='wave-2d-ripple-fdtd',invalid='fdtd-overlap-invalid',valid='fdtd-double-slit-interference';
const state=p=>p.getByTestId('simulation-canvas').evaluate(c=>JSON.parse(c.dataset.rippleRendered||'null'));
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;for(let n=0;n<5;n++)await new Promise(requestAnimationFrame);});
const snap=async(p,n)=>{const file=n+'.png',buf=await p.screenshot();fs.writeFileSync(path.join(dir,file),buf);return{file,sha256:createHash('sha256').update(buf).digest('hex')}};
const isInvalid=s=>{assert.equal(s.mode,'double-slit');assert.equal(s.geometry.valid,false);assert.equal(s.geometry.requestedWidth,20);assert.equal(s.geometry.requestedSeparation,14);assert.deepEqual(s.geometry.apertures,[]);assert.equal(s.outerTime,0);assert.equal(s.fieldTime,0);assert.equal(s.screenAverageSamples,0);};
const waitReady=(p,good)=>p.waitForFunction(b=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.rippleRendered||'null')?.geometry?.valid===b,good);
let browser,server;
try{
 const serv=await startDistServer();server=serv.server;browser=await launchBrowser();report.browser=browser.version();
 for(const [width,height] of [[1024,576],[1280,720],[3840,2160]]){
  const c={width,height,originals:[]};report.cases.push(c);
  const ctx=await browser.newContext({viewport:{width,height},locale:'zh-CN',deviceScaleFactor:1,serviceWorkers:'block'});const p=await ctx.newPage();
  p.setDefaultTimeout(12000);p.on('pageerror',e=>report.errors.push(e.message));
  try{
   await p.goto(serv.origin+'/PhysForge/?model='+model,{waitUntil:'domcontentloaded'});
   await p.waitForFunction(n=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===n,model);
   await p.getByTestId('preset-select').selectOption(invalid);await waitReady(p,false);await settle(p);
   c.before=await state(p);isInvalid(c.before);c.originals.push(await snap(p,width+'-invalid-workbench'));
   if(width===1280){
    const bar=p.getByTestId('topbar');const step=bar.getByTestId('btn-step'),play=bar.getByTestId('btn-play-pause');
    for(const [name,btn] of [['Step',step],['Run',play]]){
     await btn.waitFor();const disabled=await btn.isDisabled();if(!disabled)await btn.press('Enter');
     await settle(p);const s=await state(p);isInvalid(s);(c.invalidControls??=[]).push({name,disabled,t:s.outerTime,fieldTime:s.fieldTime,samples:s.screenAverageSamples});
    }
    await p.getByTestId('preset-select').selectOption(valid);await waitReady(p,true);await settle(p);
    const base=await state(p);assert.equal(base.geometry.apertures.length,2);assert.equal(base.outerTime,0);
    await step.press('Enter');await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.rippleRendered||'{}').outerTime>0);await settle(p);
    c.validRecovered=await state(p);assert.ok(Math.abs(c.validRecovered.outerTime-1/60)<1e-8);
    c.originals.push(await snap(p,width+'-valid-recovery-step'));
    await p.getByTestId('preset-select').selectOption(invalid);await waitReady(p,false);await settle(p);isInvalid(await state(p));
   }
   await p.getByTestId('btn-fullscreen-speech').click();const formula=p.getByTestId('fullscreen-formula');await formula.waitFor();await settle(p);
   c.direct=await state(p);isInvalid(c.direct);c.originals.push(await snap(p,width+'-invalid-fullscreen'));
   assert.ok((await formula.getByText(/开口重叠/).count())>0 || (await formula.locator('[data-formula-id="invalid"]').count())>0);
   await p.getByTestId('btn-toggle-story').click();const hud=p.getByTestId('story-hud');await hud.waitFor();
   await hud.getByRole('button',{name:/第 6 镜/}).click();
   await p.waitForFunction(()=>document.querySelector('[data-testid=story-progress]')?.textContent==='6/6');await settle(p);
   c.story=await state(p);isInvalid(c.story);c.originals.push(await snap(p,width+'-invalid-stock-story6'));
   c.storyView=await p.getByTestId('simulation-canvas').evaluate(c=>JSON.parse(c.dataset.rippleView));
   assert.equal(c.storyView.automatic,true);
   assert.equal(await formula.locator('[data-formula-id="fdtd-screen"]').count(),0);
   assert.ok((await formula.getByText(/开口重叠/).count())>0|| (await formula.locator('[data-formula-id="invalid"]').count())>0);
   if(width===1280){
    await hud.getByRole('button',{name:/第 1 镜/}).click();
    await p.waitForFunction(()=>document.querySelector('[data-testid=story-progress]')?.textContent==='1/6');await settle(p);
    c.neighbor=await p.getByTestId('simulation-canvas').evaluate(c=>JSON.parse(c.dataset.rippleView));
    assert.equal(c.neighbor.automatic,false);assert.equal((await state(p)).geometry.valid,true);
   }
   c.status='PASS_SCOPED_NATIVE';
  }catch(e){c.status='HOLD';c.error=String(e.stack??e);try{c.stopped=await snap(p,width+'-real-hold');}catch{}}
  finally{await ctx.close();}
 }
 assert.deepEqual(report.errors,[]);if(!report.cases.every(c=>c.status==='PASS_SCOPED_NATIVE'))throw new Error('one or more exact refusals held');report.status='PASS_SCOPED_NATIVE';
}catch(err){report.error=String(err.stack??err);process.exitCode=1;}
finally{await browser?.close();await new Promise(r=>server?.close(r)??r());fs.writeFileSync(path.join(dir,'report.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({status:report.status,error:report.error,cases:report.cases.map(c=>[c.width,c.status,c.error])}));}
