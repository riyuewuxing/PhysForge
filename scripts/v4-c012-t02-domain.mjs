import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from './visual-audit.mjs';
const mode=process.argv[2],out='artifacts/c012-t02-domain',dist='apps/web/dist';
const hash=b=>createHash('sha256').update(b).digest('hex');
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),build=JSON.parse(fs.readFileSync(dist+'/t02-build-provenance.json','utf8'));
assert.equal(build.source,'91b007fb88f0a8139f0c771706110f918eed9fd4');
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{const p=path.join(d,e.name);return e.isDirectory()?walk(p):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,p),hash(fs.readFileSync(p))]];});
assert.equal(build.distSha256,hash(JSON.stringify(walk(dist))));
fs.mkdirSync(out,{recursive:true});
const {server,origin}=await startDistServer();let browser;
const rows=[],errors=[];
const size=mode==='phone'?{width:390,height:844}:mode==='uhd'?{width:3840,height:2160}:{width:1440,height:900};
try{
 browser=await launchBrowser();
 for(const theme of ['chalkboard','projector']){
  const context=await browser.newContext({viewport:size,deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
  const page=await context.newPage();page.setDefaultTimeout(12000);
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))errors.push(r.url());});
  const stage=page.getByTestId('three-stage-container');
  const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
  const read=()=>stage.evaluate(n=>JSON.parse(n.dataset.magneticRendered||'null'));
  const choose=async focus=>{
    await page.getByTestId('e10-frame-'+focus).click();
    await page.waitForFunction(f=>{const n=document.querySelector('[data-testid=three-stage-container]');return JSON.parse(n?.dataset.e10SolenoidBounds||'null')?.mode===f&&document.querySelector('[data-testid=e10-frame-'+f+']')?.getAttribute('aria-pressed')==='true';},focus);
    await settle();
  };
  const capture=async (view,focus)=>{
    const row={theme,view,focus,issues:[]};rows.push(row);
    try{
     await choose(focus);
     const s=await stage.evaluate(n=>{
      const box=e=>{const r=e.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height}};
      const visible=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>0&&r.height>0&&s.visibility!=='hidden'&&s.display!=='none'};
      const ids=['right-control-panel','floating-scope-dock','fullscreen-formula','fullscreen-controls','fullscreen-title','e10-legend-stack','three-axis-widget','stage-tool-dock','btn-expand-oscilloscope'];
      return {stage:box(n),bounds:JSON.parse(n.dataset.e10SolenoidBounds),state:JSON.parse(n.dataset.magneticRendered),auto:n.dataset.e10AutoFit,labels:[...n.querySelectorAll('.pf-3d-label')].filter(visible).map(e=>({text:e.textContent,...box(e)})),overlays:ids.flatMap(id=>{const e=document.querySelector('[data-testid="'+id+'"]');return e&&visible(e)?[{id,...box(e)}]:[]})};
     });
     Object.assign(row,s);const name=theme+'-'+view+'-'+focus+'.png';row.file=name;row.sha256=hash(await page.screenshot({path:out+'/'+name}));
     const b=s.bounds,fit=focus==='domain'?b.bounds:b.body;
     const check=(ok,msg)=>{if(!ok)row.issues.push(msg)};
     check(s.auto==='true','not automatic');check(b.mode===focus,'wrong mode');check(b.samples>b.bodySamples,'no outer field');check(b.fitSamples===(focus==='domain'?b.samples:b.bodySamples),'wrong fit sample set');check(b.fitOverlaps===0,'selected field overlaps host');
     check(fit.visible&&fit.left>=0&&fit.right<=s.stage.width&&fit.top>=0&&fit.bottom<=s.stage.height,'selected sample cloud clipped');
     if(focus==='domain')check(b.overlaps===0,'domain overlaps measured host');
     const hit=(a,b)=>a.left<b.right-1&&a.right>b.left+1&&a.top<b.bottom-1&&a.bottom>b.top+1;
     const abs={left:fit.left+s.stage.left,right:fit.right+s.stage.left,top:fit.top+s.stage.top,bottom:fit.bottom+s.stage.top};
     row.envelopeOverlayHits=s.overlays.filter(o=>hit(abs,o)).map(o=>o.id);
     for(const l of s.labels){check(!s.overlays.some(o=>hit(l,o)),'vector label host overlap '+l.text);check(l.left>=s.stage.left-1&&l.right<=s.stage.right+1&&l.top>=s.stage.top-1&&l.bottom<=s.stage.bottom+1,'label clipped '+l.text);}
    }catch(e){row.issues.push(String(e));}
    fs.writeFileSync(out+'/report.json',JSON.stringify({source,build,mode,rows,errors},null,2));
    return row;
  };
  try{
   await page.goto(origin+'/PhysForge/?model=em-3d-magnetic-fields',{waitUntil:'networkidle'});
   await page.waitForFunction(()=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId==='em-3d-magnetic-fields');
   if(!await page.getByTestId('preset-select').count())await page.getByTestId('rail-btn-parameters').click();
   await selectPreset(page,'finite-solenoid-3d',true);
   if(await page.locator('html').getAttribute('data-theme')!==theme){await page.getByTestId('btn-tools-menu').click();await page.getByTestId('btn-theme').click();if(await page.getByTestId('tools-menu').isVisible())await page.getByTestId('btn-tools-menu').click();}
   if(await page.getByTestId('btn-close-parameter-panel').isVisible())await page.getByTestId('btn-close-parameter-panel').click();
   await stage.waitFor();await settle();const initial=await read();
   for(const view of ['studio','classroom']){
    if(view==='classroom'){await page.getByTestId('btn-fullscreen-speech').click();if(!await stage.isVisible())await page.getByTestId('btn-view-3d-fullscreen').click();await stage.waitFor();}
    const body=await capture(view,'body'),domain=await capture(view,'domain');
    if(body.bounds&&domain.bounds){assert.equal(domain.bounds.samples,body.bounds.samples);assert.equal(domain.bounds.bodySamples,body.bounds.bodySamples);assert.deepEqual(domain.state,body.state);}
    await choose('body');assert.deepEqual(await read(),initial);
   }
  }catch(e){errors.push(String(e));}
  await context.close();
 }
 assert.equal(rows.length,8);assert.deepEqual(errors,[]);assert.ok(rows.every(r=>!r.issues.length),JSON.stringify(rows.map(r=>({theme:r.theme,view:r.view,focus:r.focus,issues:r.issues}))));
}finally{fs.writeFileSync(out+'/report.json',JSON.stringify({source,build,mode,rows,errors},null,2));await browser?.close();await new Promise(r=>server.close(r));}
