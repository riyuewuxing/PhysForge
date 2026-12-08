import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer,selectPreset} from '../../../scripts/visual-audit.mjs';
const keys=[
 {model:'em-induction-double-rod',preset:'single-rod-battery-drive',gold:'01_workbench_em.png',mode:'workbench'},
 {model:'builder-optics-ray',preset:'tir-water-air',gold:'02_optics_clean.png',mode:'workbench'},
 {model:'builder-circuit-mna',preset:'divider-lamp-measurement',gold:'03_circuit_mna.png',mode:'workbench'},
 {model:'em-3d-magnetic-fields',preset:'finite-solenoid-3d',gold:'04_fullscreen_3d.png',mode:'fullscreen'},
];
const hash=b=>createHash('sha256').update(b).digest('hex');
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
assert.equal(source,process.env.GITHUB_SHA);assert.ok(!fs.existsSync('simulations/stse-em-launch-regen-brake'));
const ledger=fs.readFileSync('docs/final-parallel/integration/candidate-evidence-ledger.tsv','utf8').trim().split('\n').slice(1).map(s=>s.split('\t'));
for(const k of keys)assert.equal(ledger.filter(r=>r[1]===k.model&&r[2]===k.preset).length,1);
const out='artifacts/ui-reference-t01-gold';fs.mkdirSync(out,{recursive:true});
const root='apps/web/dist',index=fs.readFileSync(root+'/index.html');
const report={source,product:process.env.PF_UI_PRODUCT,servedEntry:process.env.PF_SHELL_EXPECTED_ENTRY,scope:'FOUR_FLAGSHIP_CAPTURE_NOT_GOLD_SIGNOFF',indexSha256:hash(index),viewport:[1024,571],rows:[]};
assert.match(report.product??'',/^[a-f0-9]{40}$/);assert.ok(report.servedEntry);
const save=()=>fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));
const {server,origin}=await startDistServer(),browser=await launchBrowser();report.browser=browser.version();
try{
 for(const k of keys){
  fs.copyFileSync('docs/ui-benchmark/'+k.gold,path.join(out,'reference-'+k.gold));
  const row={...k,referenceSha256:hash(fs.readFileSync('docs/ui-benchmark/'+k.gold)),status:'HOLD',files:[],errors:[],external:[]};report.rows.push(row);
  const ctx=await browser.newContext({viewport:{width:1024,height:571},locale:'zh-CN',deviceScaleFactor:1,serviceWorkers:'block'}),page=await ctx.newPage();
  page.setDefaultTimeout(15000);page.on('pageerror',e=>row.errors.push(e.message));page.on('console',m=>{if(m.type()==='error')row.errors.push(m.text())});
  page.on('response',r=>{if(r.status()>=400)row.errors.push(r.status()+' '+r.url())});
  page.on('request',r=>{if(/^https?:/.test(r.url())&&new URL(r.url()).origin!==new URL(origin).origin)row.external.push(r.url());});
  const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
  const shot=async tag=>{
   await settle();const name=k.gold.replace('.png','')+'-'+tag+'.png';const b=await page.screenshot({path:path.join(out,name)});
   const geometry=await page.evaluate(()=>{
    const result={};for(const id of ['topbar','left-catalog-rail','right-control-panel','formula-card','floating-scope-dock','fullscreen-title','fullscreen-formula','fullscreen-controls','three-stage-container','simulation-canvas']){const n=document.querySelector('[data-testid="'+id+'"]');if(n){const r=n.getBoundingClientRect();result[id]=[r.x,r.y,r.width,r.height];}}
    return {model:document.querySelector('[data-testid=app-shell]')?.dataset.modelId,mode:document.querySelector('[data-testid=app-shell]')?.dataset.appMode,boxes:result,clock:document.querySelector('[data-testid=topbar]')?.textContent??''};
   });
   row.files.push({tag,name,sha256:hash(b),geometry});
  };
  try{
   await page.goto(origin+'/PhysForge/?model='+k.model+'&preset='+k.preset,{waitUntil:'networkidle'});
   await page.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,k.model);
   const panel=page.getByTestId('right-control-panel');
   if(!await panel.isVisible())await page.getByTestId('rail-btn-parameters').click();
   await selectPreset(page,k.preset,true);
   assert.equal(await page.getByTestId('preset-select').inputValue(),k.preset);
   const actualEntry=await page.locator('script[type="module"][src]').first().getAttribute('src');
   assert.equal(new URL(actualEntry, page.url()).pathname,new URL(report.servedEntry,page.url()).pathname,'served entry mismatch');
   if(k.mode==='fullscreen')await page.waitForFunction(()=>{const n=document.querySelector('[data-testid=three-stage-container]');return !!n?.querySelector('canvas')&&!!n.getAttribute('data-magnetic-rendered');});
   await shot('workbench-initial');
   const play=page.getByTestId('topbar').getByTestId('btn-play-pause');
   if(await play.isEnabled()&&await play.isVisible()){
    await play.click();await page.waitForTimeout(1500);
    if(await play.getAttribute('aria-label')==='暂停')await play.click();
    await shot('workbench-after-play');
   }
   if(k.mode==='fullscreen'){
    await page.getByTestId('btn-fullscreen-speech').click();
    await page.getByTestId('btn-exit-fullscreen-speech').waitFor({state:'visible'});
    await page.waitForFunction(()=>{const n=document.querySelector('[data-testid=three-stage-container]');return !!n?.querySelector('canvas')&&!!n.getAttribute('data-magnetic-rendered');});

    await page.getByTestId('e10-frame-body').click();
    await page.waitForFunction(()=>{const n=document.querySelector('[data-testid="three-stage-container"]');const b=JSON.parse(n?.dataset.e10SolenoidBounds??'null');return b?.body?.visible&&b.fitOverlaps===0&&b.mode==='body';});
    const detail=page.getByTestId('e10-formula-detail');
    await detail.waitFor({state:'visible'});
    assert.equal(await detail.evaluate(n=>n.open),false);
    row.hero=await page.evaluate(()=>{
      const card=document.querySelector('[data-testid="fullscreen-formula"]'),bar=document.querySelector('[data-testid="fullscreen-controls"]'),stage=document.querySelector('[data-testid="three-stage-container"]');
      return {card:card.getBoundingClientRect().toJSON(),bar:bar.getBoundingClientRect().toJSON(),stage:stage.getBoundingClientRect().toJSON(),layout:card.dataset.layout,legend:stage.querySelector('[data-testid="e10-legend-stack"]').getBoundingClientRect().toJSON(),bounds:JSON.parse(stage.dataset.e10SolenoidBounds),controls:[...bar.querySelectorAll('button')].map(n=>({id:n.dataset.testid,name:n.getAttribute('aria-label')??n.textContent,width:n.getBoundingClientRect().width,height:n.getBoundingClientRect().height,visible:n.getBoundingClientRect().width>0&&!n.closest('details:not([open])')&&n.checkVisibility({visibilityProperty:true,contentVisibilityAuto:true})}))};
    });
    assert.ok(row.hero.card.height<=215&&Math.abs(row.hero.bar.width-256)<=4,'reference geometry not achieved');
    assert.equal(row.hero.layout,'overlay');assert.ok(Math.abs(row.hero.stage.width-1024)<=2&&Math.abs(row.hero.stage.height-571)<=2,'full stage seam persists');assert.ok(row.hero.legend.right<=row.hero.card.left,'legend/card overlap');
    const visible=row.hero.controls.filter(n=>n.visible);assert.equal(visible.length,4);assert.ok(visible.every(n=>n.name&&n.height>=39),'missing core control');
    await shot('fullscreen');
    const menu=page.getByTestId('e10-more-stage-tools');
    const summary=menu.locator('summary');
    assert.equal(await menu.evaluate(n=>n.open),false);
    assert.equal(await menu.locator('button').evaluateAll(ns=>ns.filter(n=>{const r=n.getBoundingClientRect(),p=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return n.contains(p)}).length),0,'closed tools must not receive pointer hits');
    await summary.click();assert.equal(await menu.evaluate(n=>n.open),true);
    row.menu=await menu.locator('button').evaluateAll(ns=>ns.map(n=>({id:n.dataset.testid,name:n.getAttribute('aria-label')??n.textContent,width:n.getBoundingClientRect().width,height:n.getBoundingClientRect().height})));
    assert.deepEqual(row.menu.map(n=>n.id),['btn-stage-fbd','btn-toggle-story','btn-stage-blackout','btn-presenter']);
    assert.ok(row.menu.every(n=>n.name&&n.width>=40&&n.height>=39));
    assert.equal(await menu.locator('button').evaluateAll(ns=>ns.filter(n=>{const r=n.getBoundingClientRect(),p=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return n.contains(p)}).length),4,'opened tools must receive pointer hits');
    await shot('fullscreen-tools');
    await menu.getByTestId('btn-stage-blackout').click();
    await page.getByTestId('story-blackout').waitFor({state:'visible'});
    await page.getByRole('button',{name:'解除黑屏'}).click();
    await page.getByTestId('story-blackout').waitFor({state:'detached'});
    assert.equal(await menu.evaluate(n=>n.open),false);
    await detail.locator('summary').click();
    assert.equal(await detail.evaluate(n=>n.open),true);
    const token=detail.locator('.pf-live-var').first();await token.waitFor({state:'visible'});await token.scrollIntoViewIfNeeded();
    const readout=detail.locator('[data-readout-id="biot-savart-lorentz"]');await readout.waitFor({state:'visible'});await readout.scrollIntoViewIfNeeded();
    row.details=await readout.evaluate(n=>{const b=n.getBoundingClientRect(),p=n.closest('[data-testid="fullscreen-formula"]').getBoundingClientRect();return {inside:b.top>=p.top-1&&b.bottom<=p.bottom+1,tex:[...n.querySelectorAll('annotation')].map(x=>x.textContent),parseErrors:n.querySelectorAll('.katex-error').length};});
    assert.ok(row.details.inside&&row.details.tex.length&&row.details.parseErrors===0,'readouts not reachable');
    await shot('fullscreen-details');
    await detail.locator('summary').scrollIntoViewIfNeeded();await detail.locator('summary').click();
    assert.equal(await detail.evaluate(n=>n.open),false);
    await page.getByTestId('fullscreen-controls').getByTestId('btn-view-3d-fullscreen').click();
    await page.waitForFunction(()=>!document.querySelector('[data-testid="app-shell"]')?.dataset.e10CompactHero);
    await page.getByTestId('fullscreen-controls').getByTestId('btn-view-3d-fullscreen').click();
    await page.waitForFunction(()=>document.querySelector('[data-testid="app-shell"]')?.dataset.e10CompactHero==='true');
    await page.getByTestId('e10-more-stage-tools').locator('summary').click();
    await page.getByTestId('e10-more-stage-tools').getByTestId('btn-stage-fbd').click();
    await page.waitForFunction(()=>!document.querySelector('[data-testid="app-shell"]')?.dataset.e10CompactHero);
    await page.getByTestId('fullscreen-controls').getByTestId('btn-view-3d-fullscreen').click();
    await page.waitForFunction(()=>document.querySelector('[data-testid="app-shell"]')?.dataset.e10CompactHero==='true');
    await page.getByTestId('e10-more-stage-tools').locator('summary').click();
    await page.getByTestId('e10-more-stage-tools').getByTestId('btn-toggle-story').click();
    await page.waitForFunction(()=>document.querySelector('[data-testid="app-shell"]')?.dataset.appMode==='story');
    await page.getByTestId('fullscreen-controls').getByTestId('btn-exit-fullscreen-speech').click();
    await page.getByTestId('btn-fullscreen-speech').waitFor({state:'visible'});

   }
   assert.deepEqual(row.errors,[]);assert.deepEqual(row.external,[]);
   row.status='CAPTURED_NOT_SIGNED';
  }catch(e){row.errors.push(String(e));try{await shot('failure')}catch{}}
  finally{await ctx.close();save();}
 }
}finally{await browser.close();await new Promise(r=>server.close(r));save();}
assert.equal(report.rows.length,4);assert.ok(report.rows.every(r=>r.status==='CAPTURED_NOT_SIGNED'));
