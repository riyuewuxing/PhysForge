import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const OUT='artifacts/dot-direct-n02-short-ink-r20';
const model='modern-rutherford-bohr';
const cases=[
  ['bohr-balmer-ensemble-vs-single',6,'ensemble','photon',12.09],
  ['bohr-photon-vs-electron-excitation',4,'single-atom','electron',12.5]
];
const pins=[
  ['simulations/modern-rutherford-bohr/plugin.ts','40261c2a9b0577eb9a7bb1ebde6c0dbe11506270'],
  ['simulations/modern-rutherford-bohr/sceneGeometry.ts','c8ce65915553539ea1f5c938cb3b5ddb8274bef5'],
  ['apps/web/src/components/DirectScalarControls.tsx','d945bda06657007561fe8df7c890d5403dbf86a3'],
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
      await page.addInitScript(()=>{
        window.__n02Ink=[];const original=CanvasRenderingContext2D.prototype.fillText;
        CanvasRenderingContext2D.prototype.fillText=function(text,x,y,...rest){
          if(this.canvas?.dataset.testid==='simulation-canvas'){
            const c=this.canvas,rect=c.getBoundingClientRect(),m=this.getTransform(),measure=this.measureText(String(text)),sx=rect.width/c.width,sy=rect.height/c.height;
            if(m.b===0&&m.c===0){
              const left=rect.left+(m.a*(x-(measure.actualBoundingBoxLeft||0))+m.e)*sx;
              const right=rect.left+(m.a*(x+(measure.actualBoundingBoxRight||measure.width))+m.e)*sx;
              const top=rect.top+(m.d*(y-(measure.actualBoundingBoxAscent||0))+m.f)*sy;
              const bottom=rect.top+(m.d*(y+(measure.actualBoundingBoxDescent||0))+m.f)*sy;
              window.__n02Ink.push({text:String(text),left,right,top,bottom});if(window.__n02Ink.length>300)window.__n02Ink.shift();
            }
          }
          return original.call(this,text,x,y,...rest);
        };
      });
      await page.goto(site.origin+'/PhysForge/?model='+model+'&preset='+preset,{waitUntil:'domcontentloaded'});
      const select=page.getByTestId('preset-select');await select.waitFor({state:'attached'});assert.equal(await select.inputValue(),preset);
      const canvas=page.getByTestId('simulation-canvas');
      await page.waitForFunction(()=>{const a=JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.atomicRendered||'null');return a?.mode==='bohr'&&a.outerTime===0});
      for(const [width,height] of [[390,640]]){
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
              assert.ok(group.capacity>=50,'native popup capacity must be viable');
              {
                
                await owner.click();
                const popup=page.locator('[id='+JSON.stringify(await owner.getAttribute('aria-controls'))+']');
                await popup.waitFor({state:'visible'});const box=await popup.boundingBox();results.editor=box;
                assert.ok(box&&box.x>=0&&box.y>=0&&box.x+box.width<=width+1&&box.y+box.height<=height+1,'editor outside actual viewport');
                // Observe the actual same-frame underlying canvas pixels even
                // while DOM popup overlays them; no reading other models.
                results.underlying=await canvas.evaluate((c,box)=>{
                  const r=c.getBoundingClientRect(), w=c.width,h=c.height,ctx=c.getContext('2d');
                  const sx=w/r.width,sy=h/r.height;
                  const l=Math.max(0,Math.floor((box.x-r.x)*sx)),t=Math.max(0,Math.floor((box.y-r.y)*sy));
                  const rr=Math.min(w,Math.ceil((box.x+box.width-r.x)*sx)),bb=Math.min(h,Math.ceil((box.y+box.height-r.y)*sy));
                  if(rr<=l||bb<=t)return {pixels:0,meaningful:0,box:null};
                  const data=ctx.getImageData(l,t,rr-l,bb-t).data;
                  let n=0,minX=rr,minY=bb,maxX=-1,maxY=-1;
                  for(let y=0;y<bb-t;y++)for(let x=0;x<rr-l;x++){
                    const j=(y*(rr-l)+x)*4,R=data[j],G=data[j+1],B=data[j+2];
                    if(Math.max(R,G,B)>=100 || (Math.max(R,G,B)>=65&&Math.max(R,G,B)-Math.min(R,G,B)>=30)){
                      n++;minX=Math.min(minX,l+x);maxX=Math.max(maxX,l+x);minY=Math.min(minY,t+y);maxY=Math.max(maxY,t+y);
                    }
                  }
                  return {pixels:(rr-l)*(bb-t),meaningful:n,box:n?{left:r.x+minX/sx,top:r.y+minY/sy,right:r.x+(maxX+1)/sx,bottom:r.y+(maxY+1)/sy}:null,threshold:'max>=100 or max>=65 and chroma>=30'};
                },box);
                results.textHits=(await page.evaluate(()=>window.__n02Ink||[])).filter(m=>m.left<box.x+box.width&&m.right>box.x&&m.top<box.y+box.height&&m.bottom>box.y);

                for(const key of keys){
                  const input=page.getByTestId('direct-scalar-value-'+key);await input.scrollIntoViewIfNeeded();
                  const result=await topHit(input);assert.ok(result.hit,key+' native control blocked');
                  results.fields.push({key,value:await input.inputValue(),...result});
                }
                const file=suffix+'-'+id+'.png';row.images.push(save(file,await page.screenshot({path:path.join(OUT,file)})));
                await page.getByTestId('direct-scalar-value-'+keys.at(-1)).press('Escape');
                await popup.waitFor({state:'hidden'});
                assert.equal(await owner.getAttribute('aria-expanded'),'false');
              }
            }
            const file=suffix+'.png';row.images.push(save(file,await page.screenshot({path:path.join(OUT,file)})));
            assert.deepEqual((await snap(canvas)).state,initial.state,'disclosures cannot change approved static readbacks');
            row.visualStatus=row.groups.some(g=>g.underlying.meaningful>0||g.textHits.length>0)?'HOLD_VISIBLE_INK_OBSCURED':'NO_FOREGROUND_DETECTED_REVIEW_REQUIRED';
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
report.status=report.rows.length===2&&!report.errors.length&&report.rows.every(r=>r.status.startsWith('PASS_'))?'PASS_SCOPED':'HOLD';
fs.writeFileSync(path.join(OUT,'report.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({status:report.status,rows:report.rows.map(r=>[r.preset,r.viewport,r.hostMode,r.status,r.error]),errors:report.errors},null,2));
if(report.status!=='PASS_SCOPED')process.exitCode=1;
