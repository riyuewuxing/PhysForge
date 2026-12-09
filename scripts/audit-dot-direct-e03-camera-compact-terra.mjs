// R15: camera-only navigation on the three already-approved classroom CRT frames.
// No electrical parameter edits, play/step/time advancement, hardware simulation or T/4 event.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { launchBrowser,startDistServer } from './visual-audit.mjs';

const mode=process.argv[2]||'both';
if(!['web','offline','both'].includes(mode))throw new Error('Usage: audit-dot-direct-e03-camera-compact-terra.mjs [web|offline|both]');
if(mode==='both'){
 for(const host of ['web','offline'])execFileSync(process.execPath,[path.resolve(process.argv[1]),host],{stdio:'inherit',env:process.env});
 const web=JSON.parse(fs.readFileSync('artifacts/direct-e03-camera-compact-terra-web/report.json','utf8'));
 const file=JSON.parse(fs.readFileSync('artifacts/direct-e03-camera-compact-terra-offline/report.json','utf8'));
 assert.deepEqual(web.errors,[]);assert.deepEqual(file.errors,[]);
 assert.equal(web.rows.length,1);assert.equal(file.rows.length,1);
 assert.ok(web.rows.every(r=>r.cameraNavigation==='PASS_WEB_PAN_ZOOM_DOUBLECLICK_RESET'));
 assert.ok(file.rows.every(r=>r.cameraNavigation==='PASS_FILE_PAN_ZOOM_DOUBLECLICK_RESET'));
 const key=r=>({preset:r.preset,rendered:r.initial.rendered,inputs:r.initial.inputs});
 assert.deepEqual(web.rows.map(key),file.rows.map(key),'both hosts must start from identical authored t=0 state');
 fs.mkdirSync('artifacts/direct-e03-camera-compact-terra',{recursive:true});
 fs.writeFileSync('artifacts/direct-e03-camera-compact-terra/report.json',JSON.stringify({
  source:process.env.GITHUB_SHA||null,result:'PASS_BOTH_HOSTS_VIEW_ONLY',
  scope:'one approved static classroom frame only; no input edits/play/step',
  tQuarterEvent:'NOT_RUN',directModelInputManipulation:'NOT_TESTED',
  web:'artifacts/direct-e03-camera-compact-terra-web/report.json',file:'artifacts/direct-e03-camera-compact-terra-offline/report.json',errors:[]
 },null,2));
 console.log('E03 WEB AND FILE CAMERA NAVIGATION PASS; MODEL STATE UNCHANGED');process.exit(0);
}
const offline=mode==='offline',out='artifacts/direct-e03-camera-compact-terra-'+mode;
const fixture=process.env.PF_E03_CRT_OFFLINE_HTML||'artifacts/direct-offline-html/e03-crt.html';
const model='em-ac-field-oscilloscope',canvasId=offline?'sf-canvas':'simulation-canvas',inputId=k=>(offline?'sf-param-':'param-slider-')+k;
const defs=[
 {preset:'crt-plate-contact',title:'低加速电压 · 偏转触板断光',inputs:{periodT:1.6,uAccelV:400,uXMaxV:110,uYMaxV:200,freqRatioYOverX:2,phaseDeltaDeg:90},status:3,beamOn:0}
];
const eq=(a,b,e=1e-8)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=e;
const same=(a,b)=>['scale','offsetX','offsetY'].every(k=>eq(a[k],b[k],1e-7));
const moved=(a,b)=>!same(a,b),sha=b=>createHash('sha256').update(b).digest('hex');
fs.mkdirSync(out,{recursive:true});
const report={source:process.env.GITHUB_SHA||null,host:offline?'true file:// fixture':'served public build',
 fixture:offline?fixture:null,scope:'camera-only gestures on one authored classroom frame; no model input manipulation',rows:[],images:[],errors:[]};
const server=offline?null:await startDistServer(),browser=await launchBrowser();
try{
 for(const spec of defs){
  const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,locale:'zh-CN',offline,serviceWorkers:'block'});
  const page=await context.newPage();page.setDefaultTimeout(12000);
  page.on('pageerror',e=>report.errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')report.errors.push(m.text());});
  page.on('request',q=>{if(offline&&/^https?:/.test(q.url()))report.errors.push('file network request '+q.url());if(!offline&&server&&/^https?:/.test(q.url())&&!q.url().startsWith(server.origin+'/'))report.errors.push('external request '+q.url());});
  try{
   await page.goto(offline?pathToFileURL(path.resolve(fixture)).href:server.origin+'/PhysForge/?model='+encodeURIComponent(model)+'&preset='+encodeURIComponent(spec.preset),{waitUntil:'domcontentloaded'});
   if(offline){
    const b=page.locator('[data-preset-id="'+spec.preset+'"]');await b.waitFor({state:'visible'});
    assert.ok((await b.innerText()).includes(spec.title));
    await page.waitForFunction(id=>document.querySelector('[data-preset-id="'+id+'"]')?.getAttribute('aria-pressed')==='true',spec.preset);
   }else{
    await page.waitForFunction(id=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===id,model);
    const sel=page.getByTestId('preset-select');await sel.waitFor({state:'attached'});
    assert.equal(await sel.inputValue(),spec.preset);
    assert.ok((await sel.locator('option:checked').innerText()).includes(spec.title));
   }
   const canvas=page.getByTestId(canvasId);
   if(!offline){const c=page.getByTestId('btn-close-parameter-panel');if(await c.isVisible().catch(()=>false))await c.click();}
   await canvas.scrollIntoViewIfNeeded();
   await page.waitForFunction(id=>{try{const c=document.querySelector('[data-testid="'+id+'"]'),s=JSON.parse(c?.dataset.acRendered||'null');return s&&s.t===0&&s.mode==='oscilloscope-lissajous';}catch{return false;}},canvasId);
   await page.waitForTimeout(120);
   const snap=async()=>{
    const c=await canvas.evaluate(n=>{const r=n.getBoundingClientRect();return {rendered:JSON.parse(n.dataset.acRendered||'null'),view:JSON.parse(n.dataset.acView||'null'),rect:{x:r.x,y:r.y,width:r.width,height:r.height},visible:r.width>0&&r.height>0};});
    c.inputs={};for(const[k,v]of Object.entries(spec.inputs)){const el=page.getByTestId(inputId(k));await el.waitFor({state:'attached'});c.inputs[k]=Number(await el.inputValue());assert.ok(eq(c.inputs[k],v),k+' changed from authored value');}
    return c;
   };
   const initial=await snap();assert.ok(initial.visible);assert.equal(initial.rendered.t,0);
   assert.equal(initial.rendered.beamStatus,spec.status);assert.equal(initial.rendered.beamOn,spec.beamOn);
   const row={preset:spec.preset,initial,gestures:[],images:[],cameraNavigation:null};
   const picture=async suffix=>{const file=spec.preset+'-'+suffix+'.png',bytes=await page.screenshot({path:path.join(out,file)});const item={file,sha256:sha(bytes)};report.images.push(item);row.images.push(item);};
   await picture('initial');
   const x=initial.rect.x+22,y=initial.rect.y+32; // empty corner, check actual topmost hit first
   assert.ok(x>=0&&y>=0&&x+58<390&&y+34<844,'gesture outside actual visible viewport');
   assert.ok(await page.evaluate(([x,y,id])=>document.elementFromPoint(x,y)?.getAttribute('data-testid')===id,[x,y,canvasId]),'canvas corner is covered');
   await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+58,y+34,{steps:4});await page.mouse.up();await page.waitForTimeout(100);
   const panned=await snap(),pan=moved(initial.view,panned.view);
   assert.deepEqual(panned.rendered,initial.rendered,'pan changed physical/readout state');
   assert.deepEqual(panned.inputs,initial.inputs,'pan changed model parameters');
   row.gestures.push({action:'empty-canvas drag',resultCameraChanged:pan,before:initial.view,after:panned.view});
   assert.ok(pan,'camera pan did not move');
   await picture('panned');
   await page.mouse.move(x+70,y+60);await page.mouse.wheel(0,-100);await page.waitForTimeout(100);
   const zoomed=await snap();assert.ok(moved(panned.view,zoomed.view)&&zoomed.view.scale>panned.view.scale,'wheel zoom did not increase camera scale');
   assert.deepEqual(zoomed.rendered,initial.rendered);assert.deepEqual(zoomed.inputs,initial.inputs);
   row.gestures.push({action:'mouse wheel zoom',resultScaleChanged:true,before:panned.view,after:zoomed.view});await picture('zoomed');
   await page.mouse.dblclick(x+70,y+60);await page.waitForTimeout(100);
   const reset=await snap();assert.ok(same(initial.view,reset.view),'double-click did not restore initial camera');
   assert.deepEqual(reset.rendered,initial.rendered);assert.deepEqual(reset.inputs,initial.inputs);
   row.gestures.push({action:'canvas double-click camera reset',result:'initial camera restored',after:reset.view});await picture('reset');
   row.cameraNavigation=offline?'PASS_FILE_PAN_ZOOM_DOUBLECLICK_RESET':'PASS_WEB_PAN_ZOOM_DOUBLECLICK_RESET';
   report.rows.push(row);console.log(spec.preset+' '+row.cameraNavigation+' t=0 params unchanged');
  }catch(e){report.errors.push(spec.preset+': '+(e?.message||String(e)));throw e;}
  finally{await context.close();}
 }
 fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));
}finally{await browser.close();if(server?.server)await new Promise(r=>server.server.close(r));}
