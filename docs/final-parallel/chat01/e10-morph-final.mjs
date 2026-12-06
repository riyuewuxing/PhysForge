import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer,selectPreset} from '../../../scripts/visual-audit.mjs';
const root='apps/web/dist',out='artifacts/chat01-e10-morph',hash=b=>createHash('sha256').update(b).digest('hex');
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),build=JSON.parse(fs.readFileSync(root+'/t02-build-provenance.json'));
assert.equal(build.source,'cc5138d2a64fa150b4ea0468875141fde49ede03');
assert.equal(execFileSync('git',['merge-base',build.source,source],{encoding:'utf8'}).trim(),build.source);
assert.ok(execFileSync('git',['diff','--name-only',build.source,source],{encoding:'utf8'}).trim().split('\n').every(p=>p.startsWith('docs/final-parallel/chat01/')||p.startsWith('.github/workflows/v4-final-chat01-e10-')));
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{const p=path.join(d,e.name);return e.isDirectory()?walk(p):e.name==='t02-build-provenance.json'?[]:[[path.relative(root,p),hash(fs.readFileSync(p))]];});
assert.equal(hash(JSON.stringify(walk(root))),build.distSha256);
fs.mkdirSync(out,{recursive:true});
const site=await startDistServer(),browser=await launchBrowser(),report={source,build,status:'RUNNING',rows:[],errors:[],external:[]};
try{
 for(const viewport of [{width:390,height:844},{width:1920,height:1080}]){
 const context=await browser.newContext({viewport,deviceScaleFactor:viewport.width===390?2:1,locale:'zh-CN',serviceWorkers:'block'});
 const page=await context.newPage();page.setDefaultTimeout(18000);
 page.on('pageerror',e=>report.errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(site.origin+'/'))report.external.push(r.url());});
 const stage=page.getByTestId('three-stage-container'),cv=page.getByTestId('simulation-canvas');
 const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
 const read=async loc=>JSON.parse(await loc.getAttribute('data-magnetic-rendered'));
 const shot=async(row,tag)=>{const file=viewport.width+'-'+row.theme+'-'+tag+'.png';row.images.push({file,sha256:hash(await page.screenshot({path:out+'/'+file,animations:'disabled'}))});};
 try{
  for(const theme of ['chalkboard','projector']){
   const row={viewport,theme,images:[],status:'HOLD',errors:[]};report.rows.push(row);
   try{
    await page.goto(site.origin+'/PhysForge/?model=em-3d-magnetic-fields',{waitUntil:'networkidle'});await stage.waitFor();
    if(await page.locator('html').getAttribute('data-theme')!==theme){await page.getByTestId('btn-tools-menu').click();await page.getByTestId('btn-theme').click();await page.waitForFunction(t=>document.documentElement.dataset.theme===t,theme);if(await page.getByTestId('tools-menu').isVisible())await page.getByTestId('btn-tools-menu').click();}
    if(!await page.getByTestId('preset-select').isVisible())await page.getByTestId('rail-btn-parameters').click();
    await selectPreset(page,'uniform-3d-helical-pitch',true);await page.waitForFunction(()=>{const s=JSON.parse(document.querySelector('[data-testid=three-stage-container]')?.dataset.magneticRendered||'null');return s?.geometryType==='uniform-helix'&&s.vParallel===1&&s.t===0;});
    if(await page.getByTestId('btn-close-parameter-panel').isVisible())await page.getByTestId('btn-close-parameter-panel').click();
    await page.getByTestId('btn-fullscreen-speech').click();await stage.waitFor();await settle();const before=await read(stage);row.before=before;await shot(row,'before');
    const button=page.getByTestId('btn-view-3d-fullscreen');await button.click();await cv.waitFor();await page.waitForFunction(()=>!!document.querySelector('[data-testid=simulation-canvas]')?.dataset.magneticRendered);await settle();
    assert.equal(await stage.count(),0);const flat=await read(cv);assert.deepEqual(flat,before);
    row.flat=await cv.evaluate(n=>JSON.parse(n.dataset.e10FlatProjection));const {point,width,height,radiusPx}=row.flat;assert.ok(point.x>=radiusPx&&point.x<=width-radiusPx&&point.y>=radiusPx&&point.y<=height-radiusPx,'flat particle clipped');await shot(row,'flat');
    const controls=page.getByTestId('fullscreen-controls');await controls.getByTestId('btn-play-pause').click();await page.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.magneticRendered||'null')?.t>.38);await controls.getByTestId('btn-play-pause').click();await settle();
    const advanced=await read(cv);row.advanced=advanced;assert.ok(advanced.t>.38&&advanced.position.z>before.position.z&&Math.abs(advanced.position.z+1.2-advanced.t)<1e-8);
    await button.click();await stage.waitFor();await page.waitForFunction(()=>!!document.querySelector('[data-testid=three-stage-container]')?.dataset.magneticRendered);await settle();await page.waitForTimeout(260);assert.deepEqual(await read(stage),advanced);await shot(row,'3d-restored');
    await controls.getByTestId('btn-reset').click();await page.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=three-stage-container]')?.dataset.magneticRendered||'null')?.t===0);await settle();assert.deepEqual(await read(stage),before);await shot(row,'reset');
    await page.getByTestId('btn-exit-fullscreen-speech').click();row.status='PASS_SCOPED';
   }catch(e){row.errors.push(String(e.stack||e));await shot(row,'HOLD').catch(()=>{});}
   fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));
  }
 }finally{await context.close();}
 }
 assert.equal(report.rows.length,4);assert.deepEqual(report.errors,[]);assert.deepEqual(report.external,[]);assert.ok(report.rows.every(r=>r.status==='PASS_SCOPED'),JSON.stringify(report.rows.filter(r=>r.status!=='PASS_SCOPED')));report.status='PASS_SCOPED';
}finally{fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));await browser.close();await new Promise(r=>site.server.close(r));}
