import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from './visual-audit.mjs';
const out='artifacts/requalification-t02/e10-reference';
fs.mkdirSync(out,{recursive:true});
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const build=JSON.parse(fs.readFileSync('apps/web/dist/t02-build-provenance.json','utf8'));
assert.equal(build.source,source);
const report={source,build,rows:[]};
const hash=b=>createHash('sha256').update(b).digest('hex');
const {server,origin}=await startDistServer();
let browser;
const near=(a,b,tol,msg)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=tol,msg+': '+a+' vs '+b);
try{
 browser=await launchBrowser();
 for(const [w,h,theme] of [[1024,571,'chalkboard'],[1920,1080,'chalkboard'],[3840,2160,'chalkboard'],[1920,1080,'projector']]){
  const context=await browser.newContext({viewport:{width:w,height:h},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
  const page=await context.newPage();page.setDefaultTimeout(18000);
  const row={w,h,theme,frames:[],errors:[]};report.rows.push(row);
  page.on('pageerror',e=>row.errors.push(e.message));
  page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))row.errors.push('external '+r.url());});
  const stage=page.getByTestId('three-stage-container');
  const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
  const read=()=>stage.evaluate(n=>JSON.parse(n.dataset.magneticRendered||'null'));
  try{
   await page.goto(origin+'/PhysForge/?model=em-3d-magnetic-fields',{waitUntil:'domcontentloaded'});
   await page.waitForFunction(()=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId==='em-3d-magnetic-fields');
   await page.getByTestId('preset-select').waitFor();
   await selectPreset(page,'finite-solenoid-3d',true);
   if(theme==='projector'&&await page.locator('html').getAttribute('data-theme')!==theme){
    await page.getByTestId('btn-tools-menu').click();await page.getByTestId('btn-theme').click();
    await page.waitForFunction(t=>document.documentElement.dataset.theme===t,theme);
    if(await page.getByTestId('tools-menu').isVisible())await page.getByTestId('btn-tools-menu').click();
   }
   const capture=async(mode,phase,focus='body')=>{
    await stage.waitFor();
    await page.waitForFunction(()=>{const n=document.querySelector('[data-testid="three-stage-container"]');return n?.dataset.e10SolenoidBounds&&JSON.parse(n.dataset.magneticRendered||'null')?.geometryType==='finite-solenoid'&&n.querySelector('.pf-3d-label');});
    await settle();
    const s=await stage.evaluate(n=>{
     const box=e=>{const r=e.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height}};
     const visible=e=>{const r=e.getBoundingClientRect(),style=getComputedStyle(e);return r.width>0&&r.height>0&&style.display!=='none'&&style.visibility!=='hidden';};
     const ids=['right-control-panel','floating-scope-dock','fullscreen-formula','fullscreen-controls','fullscreen-title','e10-legend-stack','three-axis-widget','stage-tool-dock','btn-expand-oscilloscope'];
     const overlays=ids.flatMap(id=>{const e=document.querySelector('[data-testid="'+id+'"]');return e&&visible(e)?[{id,...box(e)}]:[]});
     return {stage:box(n),state:JSON.parse(n.dataset.magneticRendered),bounds:JSON.parse(n.dataset.e10SolenoidBounds),auto:n.dataset.e10AutoFit,
      arrows:{v:n.dataset.renderedVelocityArrow,a:n.dataset.renderedForceArrow,B:n.dataset.renderedFieldArrow},
      labels:[...n.querySelectorAll('.pf-3d-label')].filter(visible).map(e=>({text:e.textContent,font:parseFloat(getComputedStyle(e).fontSize),...box(e)})),overlays};
    });
    const expected=22*Math.min(w/1024,h/571);
    assert.equal(s.state.geometryType,'finite-solenoid');assert.ok(s.state.fieldDefined);
    assert.equal(s.auto,'true','expected automatic view');
    assert.equal(s.bounds.mode,focus);
    assert.equal(s.bounds.fitOverlaps,0,'selected physical fit samples overlap a host panel');
    const legend=s.overlays.find(o=>o.id==='e10-legend-stack');
    const panel=s.overlays.find(o=>o.id==='right-control-panel');
    const dock=s.overlays.find(o=>o.id==='floating-scope-dock');
    const title=s.overlays.find(o=>o.id==='fullscreen-title');
    const bw=s.bounds.body.right-s.bounds.body.left;
    if(focus==='body'){
     assert.ok(bw>=w*(mode==='studio'?.24:.30),'reference coil width too small '+JSON.stringify({w,mode,bw,safe:s.bounds.safe}));
     assert.ok(s.bounds.body.visible,'conductor not visible');
    }
    if(mode==='studio'){
     assert.ok(legend&&legend.top-s.stage.top<=14*w/1024,'legend wastes workbench top lane');
     assert.ok(legend.width>=w*.55&&legend.height<=h*.17,'legend is not a readable responsive strip '+JSON.stringify(legend));
     if(panel)assert.ok(legend.right<=panel.left-1,'legend covers inspector');
     if(dock)assert.ok(legend.bottom<=dock.top-1,'legend covers scope');
    }else if(legend&&title)assert.ok(legend.top>=title.bottom-1,'legend covers title');
    const state=s.state,v=state.velocity,a=state.a,B=state.B,qm=state.qOverM*1e6;
    near(Math.hypot(v.x,v.y,v.z),Math.hypot(state.vPerp,state.vParallel),1e-8,'speed');
    near(v.x*a.x+v.y*a.y+v.z*a.z,0,1e-8,'magnetic work');
    for(const [key,want] of [['x',qm*(v.y*B.z-v.z*B.y)],['y',qm*(v.z*B.x-v.x*B.z)],['z',qm*(v.x*B.y-v.y*B.x)]])near(a[key],want,1e-8*Math.max(1,Math.abs(want)),'acceleration '+key);
    const expectedLabels=[['v','v'],['a','a洛'],['B','B']].filter(([key])=>s.arrows[key]==='true').map(([,name])=>name).sort();
    assert.ok(expectedLabels.length>=2,'stock vector layer absent');
    assert.deepEqual(s.labels.map(l=>l.text).sort(),expectedLabels);
    const overlap=(a,b)=>a.left<b.right-1&&a.right>b.left+1&&a.top<b.bottom-1&&a.bottom>b.top+1;
    for(const [i,l] of s.labels.entries()){
     near(l.font,expected,.15,'computed native font');
     assert.ok(l.left>=s.stage.left-1&&l.right<=s.stage.right+1&&l.top>=s.stage.top-1&&l.bottom<=s.stage.bottom+1,'clipped vector label '+JSON.stringify(l));
     assert.ok(!s.labels.slice(0,i).some(o=>overlap(l,o)),'overlapping vector labels '+JSON.stringify(s.labels));
     assert.ok(!s.overlays.some(o=>overlap(l,o)),'host overlap '+JSON.stringify({label:l,obstacles:s.overlays.filter(o=>overlap(l,o))}));
    }
    const file=w+'x'+h+'-'+theme+'-'+mode+'-'+phase+'.png';
    const bytes=await page.screenshot({path:out+'/'+file,timeout:20000});
    row.frames.push({mode,phase,file,sha256:hash(bytes),...s});
   };
   await capture('studio','initial');
   const initial=await read();
   if(w===1024){
    const initialBody=row.frames.at(-1).bounds;
    await page.getByTestId('e10-frame-domain').click();
    await page.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid="three-stage-container"]')?.dataset.e10SolenoidBounds||'null')?.mode==='domain');
    await capture('studio','domain','domain');
    const domain=row.frames.at(-1).bounds;
    assert.equal(domain.samples,initialBody.samples,'camera removed field geometry');
    assert.equal(domain.bodySamples,initialBody.bodySamples);
    assert.ok(initialBody.body.right-initialBody.body.left>1.25*(domain.body.right-domain.body.left),'close-up did not enlarge real coil');
    assert.deepEqual(await read(),initial,'domain toggle changed simulation');
    await page.getByTestId('e10-frame-body').click();
    await page.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid="three-stage-container"]')?.dataset.e10SolenoidBounds||'null')?.mode==='body');
    await settle();assert.deepEqual(await read(),initial);
   }
   await page.getByTestId('btn-fullscreen-speech').click();
   await page.getByTestId('btn-exit-fullscreen-speech').waitFor();
   if(!await stage.isVisible())await page.getByTestId('btn-view-3d-fullscreen').click();
   await capture('direct','initial');
   assert.deepEqual(await read(),initial,'fullscreen modified physical state');
   if(w===1920&&theme==='chalkboard'){
    const play=page.locator('[data-testid="fullscreen-controls"] [data-testid="btn-play-pause"]');
    await play.click();
    await page.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid="three-stage-container"]')?.dataset.magneticRendered||'null')?.t>=.2,null,{timeout:22000});
    await play.click();await settle();
    const paused=await read();assert.ok(paused.t>=.2&&paused.trailCount>1);
    await capture('direct','motion');assert.deepEqual(await read(),paused);
   }
   const beforeExit=await read();
   await page.getByTestId('btn-exit-fullscreen-speech').click();
   await stage.waitFor();await settle();assert.deepEqual(await read(),beforeExit);
   assert.deepEqual(row.errors,[]);
  }catch(e){row.errors.push(String(e.stack||e));try{await page.screenshot({path:out+'/'+w+'x'+h+'-'+theme+'-HOLD.png'})}catch{}}
  finally{await context.close();fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));console.log('E10_REFERENCE',JSON.stringify({w,h,theme,frames:row.frames.map(f=>({mode:f.mode,phase:f.phase,fonts:f.labels.map(l=>l.font),labels:f.labels.map(l=>l.text),t:f.state.t,body:f.bounds.body})),errors:row.errors}));}
 }
 assert.equal(report.rows.length,4);
 assert.equal(report.rows.reduce((n,r)=>n+r.frames.length,0),10);
 assert.ok(report.rows.every(r=>!r.errors.length),JSON.stringify(report.rows.map(r=>r.errors)));
}finally{fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));await browser?.close();await new Promise(r=>server.close(r));}
