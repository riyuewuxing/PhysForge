import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const OUT='artifacts/dot-direct-n02-bohr-web-shelf-active-r641';
const model='modern-rutherford-bohr';
const cases=[
  ['bohr-balmer-ensemble-vs-single',6,'ensemble','photon',12.09],
  ['bohr-photon-vs-electron-excitation',4,'single-atom','electron',12.5]
];
const pins=[
  ['simulations/modern-rutherford-bohr/plugin.ts','7e7752326879d8857244326748234d3f6888c6df'],
  ['simulations/modern-rutherford-bohr/sceneGeometry.ts','c8ce65915553539ea1f5c938cb3b5ddb8274bef5'],
  ['apps/web/src/components/DirectScalarControls.tsx','5096e3086fedef91c110a9499805f7a58e0fc63c'],
  ['apps/web/src/components/SimulationStage.tsx','93f8643189ac67289b023a465b6768d25eb6dd9b']
];
const report={source,scope:'Two existing static Bohr scenes, real Web post-shelf host regression only. Native disclosure buttons and read-only fields, no application of inputs, motion, or unrelated mode.',pins,rows:[],errors:[]};
const sha=b=>createHash('sha256').update(b).digest('hex');
const save=(file,b)=>({file,bytes:b.length,sha256:sha(b)});
const settle=page=>page.evaluate(async()=>{for(let i=0;i<5;i++)await new Promise(requestAnimationFrame)});
const snap=canvas=>canvas.evaluate(el=>{
  const a=JSON.parse(el.dataset.atomicRendered||'null');
  if(!a||a.mode!=='bohr')throw Error('This witness requires the authorized static Bohr scope.');
  return {state:{mode:a.mode,t:a.outerTime,n:a.excitedLevelN,population:a.populationMode,probe:a.probeKind,E:a.probeEnergyEv,lines:a.bohrLinesCount,absorbed:a.absorbedEnergyEv}, view:JSON.parse(el.dataset.atomicView||el.dataset.atomicDirectViewport||'null'),rect:el.getBoundingClientRect().toJSON()};
});
const topHit=(el)=>el.evaluate(node=>{
  const b=node.getBoundingClientRect(),t=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2);
  return {hit:t===node||!!t&&node.contains(t), box:b.toJSON()};
});
for(const [p,h] of pins)assert.equal(execFileSync('git',['rev-parse','HEAD:'+p],{encoding:'utf8'}).trim(),h,p);
fs.mkdirSync(OUT,{recursive:true});
const site=await startDistServer(), browser=await launchBrowser();
try{
  for(const [preset,n,population,probe,E] of cases){
    const ctx=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,hasTouch:true,locale:'zh-CN',serviceWorkers:'block'});
    try{
      const page=await ctx.newPage();page.setDefaultTimeout(12000);
      page.on('pageerror',e=>report.errors.push(preset+': '+e.message));
      page.on('request',r=>{if(/^https?:/i.test(r.url())&&!r.url().startsWith(site.origin+'/'))report.errors.push('external request '+r.url())});
      await page.route('**/*',r=>/^https?:/i.test(r.request().url())&&!r.request().url().startsWith(site.origin+'/')?r.abort():r.continue());
      await page.goto(site.origin+'/PhysForge/?model='+model+'&preset='+preset,{waitUntil:'domcontentloaded'});
      const select=page.getByTestId('preset-select');await select.waitFor({state:'attached'});assert.equal(await select.inputValue(),preset);
      const canvas=page.getByTestId('simulation-canvas');
      await page.waitForFunction(()=>{const a=JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.atomicRendered||'null');return a?.mode==='bohr'&&a.outerTime===0});
      for(const [width,height] of [[390,720],[390,640]]){
        await page.setViewportSize({width,height});
        const close=page.getByTestId('btn-close-parameter-panel');if(await close.isVisible())await close.click();
        for(const hostMode of [height===720?'regular':'stage']){
          const row={preset,viewport:[width,height],hostMode,groups:[],images:[],status:'HOLD'};
          report.rows.push(row);
          try{
            if(hostMode==='stage'){
              await page.getByTestId('btn-fullscreen-speech').click();
              await page.waitForFunction(()=>document.querySelector('[data-testid="app-shell"]')?.dataset.appMode==='stage');
            }
            await settle(page);const initial=await snap(canvas);
            const {lines,absorbed,...v}=initial.state;
            assert.deepEqual(v,{mode:'bohr',t:0,n,population,probe,E});row.canvas=initial.rect;row.view=initial.view;
            const suffix=[preset,width,height,hostMode].join('-');
            for(const [id,keys] of [['n02-bohr-emission',['excitedLevelN','populationMode']],['n02-bohr-probe-kind',['probeKind']]]){
              const owner=page.getByTestId('direct-scalar-'+id);await owner.waitFor({state:'visible'});
              const group=await owner.evaluate(el=>{
                const css=el.parentElement.style;
                return {capacity:parseFloat(css.getPropertyValue('--pf-direct-local-editor-height')),rise:css.getPropertyValue('--pf-direct-local-rise')};
              });
              const trigger=await topHit(owner);assert.ok(trigger.hit,id+' not topmost');
              const results={id,trigger,...group,fields:[]};row.groups.push(results);
              if(group.capacity<185){
                assert.ok(group.capacity>=75,'local compact shelf is too small');
                await owner.click();
                const popup=page.locator('[id='+JSON.stringify(await owner.getAttribute('aria-controls'))+']');
                await popup.waitFor({state:'visible'});const box=await popup.boundingBox();results.editor=box;
                assert.ok(box&&box.x>=0&&box.y>=0&&box.x+box.width<=width+1&&box.y+box.height<=height+1,'editor outside actual viewport');
                for(const key of keys){
                  const input=page.getByTestId('direct-scalar-value-'+key);await input.scrollIntoViewIfNeeded();
                  const result=await topHit(input);assert.ok(result.hit,key+' native control blocked');
                  results.fields.push({key,value:await input.inputValue(),...result});
                }
                const file=suffix+'-'+id+'.png';row.images.push(save(file,await page.screenshot({path:path.join(OUT,file)})));
                await owner.press('Escape');if(await popup.isVisible())await owner.click();
                assert.equal(await owner.getAttribute('aria-expanded'),'false');
              }
            }
            const file=suffix+'.png';row.images.push(save(file,await page.screenshot({path:path.join(OUT,file)})));
            assert.deepEqual((await snap(canvas)).state,initial.state,'disclosures cannot change approved static readbacks');
            row.status=row.groups.some(g=>g.capacity<185)?'PASS_CHANGED_OWNER_LAYOUT_SCOPED':'PASS_UNAFFECTED_FALLBACK_SCOPED';
          }catch(e){
            row.error=String(e.message||e);
            try{const file=[preset,width,height,hostMode,'HOLD.png'].join('-');row.images.push(save(file,await page.screenshot({path:path.join(OUT,file)})))}catch{}
          }finally{
            if(await page.getByTestId('app-shell').getAttribute('data-app-mode')==='stage'){
              const exit=page.getByTestId('btn-exit-fullscreen-speech');
              await exit.waitFor({state:'visible'});await exit.click();
              await page.waitForFunction(()=>document.querySelector('[data-testid="app-shell"]')?.dataset.appMode!=='stage');
            }
          }
        }
      }
    }finally{await ctx.close()}
  }
}catch(e){report.errors.push(String(e.message||e))}
finally{await browser.close();await new Promise(r=>site.server.close(r))}
report.status=report.rows.length===4&&!report.errors.length&&report.rows.every(r=>r.status.startsWith('PASS_'))&&cases.every(([stock])=>report.rows.some(r=>r.preset===stock&&r.status==='PASS_CHANGED_OWNER_LAYOUT_SCOPED'))?'PASS_SCOPED':'HOLD';
fs.writeFileSync(path.join(OUT,'report.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({status:report.status,rows:report.rows.map(r=>[r.preset,r.viewport,r.hostMode,r.status,r.error]),errors:report.errors},null,2));
if(report.status!=='PASS_SCOPED')process.exitCode=1;
