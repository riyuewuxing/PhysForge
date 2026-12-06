import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {startDistServer} from '../../scripts/visual-audit.mjs';

const TASK='Q05', BASE='5bcb02b5e8deba05eeeb9695e6283d8534f5cabc';
const BRANCH='assist/v4-final-20261206-q05';
const MODEL_N='modern-photoelectric-compton', MODEL_X='exp-electrical-error-lab';
const NPRESETS=['photoelectric-sodium-violet','photoelectric-red-below-cutoff','compton-molybdenum-90deg',
  'photoelectric-shutter-closed','photoelectric-same-frequency-bright','photoelectric-high-energy-stopped',
  'compton-forward-zero','compton-backscatter','compton-short-xray'];
const XPRESETS=['emf-voltmeter-across-source','half-bias-rg-bias','bulb-divider-vs-limit','caliper-micrometer-drill'];
const ROOT=path.resolve('artifacts/final-luna-20261206/q05'), PARENT=path.resolve('artifacts/final-luna-20261206');
const git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim();
const sha=b=>createHash('sha256').update(b).digest('hex');
fs.mkdirSync(ROOT,{recursive:true});
const report={schema_version:1,task_id:TASK,branch:BRANCH,base_sha:BASE,source_sha:git('rev-parse','HEAD'),
  run_id:process.env.GITHUB_RUN_ID??null,runner:{os:process.env.RUNNER_OS??null,image:process.env.ImageOS??null,browser:null,cjkFallback:null},
  scope:{models:[MODEL_X,MODEL_N],x02_presets:XPRESETS,n01_presets:NPRESETS,product_code_changes:false,strict_acceptance:'NOT_CLAIMED'},
  equivalence:{},direct_tests:{},rows:[],holds:[],issues:[]};
const save=()=>fs.writeFileSync(path.join(ROOT,'report.json'),JSON.stringify(report,null,2)+'\n');
const allowed=['.github/workflows/final-luna-20261206-q05.yml','scripts/final-luna-20261206/q05-audit.mjs',
  'simulations/modern-photoelectric-compton/q05-direct.test.ts','simulations/exp-electrical-error-lab/q05-direct.test.ts',
  'docs/ui-reference-replica/final-luna-20261206/Q05-state.json',
  'docs/ui-reference-replica/final-luna-20261206/Q05-handoff.md',
  'docs/ui-reference-replica/final-luna-20261206/Q05-ag-matrix.tsv'];
const EXPECTED={
  'simulations/modern-photoelectric-compton/engine.ts':'c2924d592167ef34a0301fdd9315ac32c9169b5f',
  'simulations/modern-photoelectric-compton/plugin.ts':'21281adbc20f8e3d57c6d107c02e432cf9184b3e',
  'simulations/modern-photoelectric-compton/sceneGeometry.ts':'cfec59d7b973c46ddf723376d6c621e488c7fc74',
  'simulations/modern-photoelectric-compton/sceneBounds.ts':'fb08953cd2f0b88921f12d13605dcf403e48e886',
  'simulations/modern-photoelectric-compton/classroomLabels.test.ts':'73ec059e06a40779c5bf4d31ab4f75c953670748',
  'simulations/exp-electrical-error-lab/engine.ts':'1d7b2dbbceeea52589ab6e27736857641c92a53b',
  'simulations/exp-electrical-error-lab/geometry.ts':'577d735a0a8b8c38d26e9ed6d3e3ec298205f980',
  'simulations/exp-electrical-error-lab/plugin.ts':'d176350ad50240f0a887f78d2ede3e5dba57567e',
  'simulations/exp-electrical-error-lab/instrument-presentation.test.ts':'b7885fdec8f114a2cda19225466733f25d503226',
  'simulations/exp-electrical-error-lab/engine.test.ts':'b3092c87248d0ce0b51166d48834692eb6c72c88',
  'simulations/exp-electrical-error-lab/parallel-luna-reference.test.ts':'657df97a416a820c6e0e1a6fc75406864c81f422',
  'apps/singlefile-exporter/export.mjs':'95ebdc93b3b0e132f4d81fb29feed30c2842331a',
  'apps/singlefile-exporter/src/SingleFileApp.tsx':'91194dc5e9c3fc80cafe41c15d6a341094186def',
  'apps/web/src/components/ExportStudioDrawer.tsx':'39ce46586a6b83dded92be45231c0133735e76f6'};
const NREF={run:'47608695767',artifact:'15970840797',product:'2807be05d3e0e0cbfe80ff84b6ff1c663a5616fc'};
const XREF={run:'47607108079',artifact:'15969701773',product:'d38b749f2752716ff4f7436027cff2d82fd240e5'};
function verifyScope(){
  assert.equal(process.env.GITHUB_REF,'refs/heads/'+BRANCH);
  assert.equal(process.env.GITHUB_SHA,report.source_sha);
  assert.equal(git('merge-base',BASE,'HEAD'),BASE,'branch must descend from exact assigned product SHA');
  const changed=git('diff','--name-only',BASE,'HEAD').split('\n').filter(Boolean);
  assert.ok(changed.length>0&&changed.every(p=>allowed.includes(p)),'Q05 path whitelist mismatch: '+JSON.stringify(changed));
  report.scope.changed_paths=changed;
  for(const [p,want] of Object.entries(EXPECTED)){
    const actual=git('rev-parse','HEAD:'+p);assert.equal(actual,want,'equivalence changed: '+p);
    report.equivalence[p]={q05_blob:actual,prior_receipt_exact:true};
  }
  report.equivalence.p03={workflow_run:NREF.run,artifact_id:NREF.artifact,product_sha:NREF.product,
    reused:'Exact N01 renderer/geometry/direct-label blobs and prior nine-preset workbench/direct-speech/control evidence; Q05 adds current-host coverage, per-row SVG, all-nine standalone file:// and remaining control round-trips.'};
  report.equivalence.p04={workflow_run:XREF.run,artifact_id:XREF.artifact,product_sha:XREF.product,
    reused:'Exact X02 local geometry/plugin/presentation/direct-test and standalone/exporter/Export Studio sources. Prior 1280px circuit physics/control, SVG/print, layer/camera, handle drag, calibration-vs-stock and offline file:// evidence reused; Q05 refreshes current-host mobile screenshots.'};
}
const PROBE="(()=>{const p=CanvasRenderingContext2D.prototype,fill=p.fillText,stroke=p.stroke;const box=(ctx,text,x,y)=>{const c=ctx.canvas;if(!c||!['simulation-canvas','sf-canvas'].includes(c.dataset.testid)||!c.width||!c.height)return;const r=c.getBoundingClientRect(),t=ctx.getTransform(),m=ctx.measureText(String(text)),sx=t.a*r.width/c.width,sy=t.d*r.height/c.height;const px=r.left+(t.a*x+t.c*y+t.e)*r.width/c.width,py=r.top+(t.b*x+t.d*y+t.f)*r.height/c.height;const q={text:String(text),font:ctx.font,fontPx:Number((ctx.font.match(/([0-9]+(?:\\.[0-9]+)?)px/)||[])[1]||0),x:Number(px.toFixed(3)),y:Number(py.toFixed(3)),left:Number((px-(m.actualBoundingBoxLeft||0)*sx).toFixed(3)),right:Number((px+(m.actualBoundingBoxRight||m.width||0)*sx).toFixed(3)),top:Number((py-(m.actualBoundingBoxAscent||0)*sy).toFixed(3)),bottom:Number((py+(m.actualBoundingBoxDescent||0)*sy).toFixed(3)),align:ctx.textAlign,color:String(ctx.fillStyle)};q.key=[q.text,q.font,q.x,q.y,q.color].join('|');const a=window.__q05Ink||(window.__q05Ink=[]);if(!a.some(v=>v.key===q.key))a.push(q);};p.fillText=function(text,x,y,...rest){box(this,text,x,y);return fill.call(this,text,x,y,...rest);};p.stroke=function(...args){const c=this.canvas;if(c&&['simulation-canvas','sf-canvas'].includes(c.dataset.testid)){const a=window.__q05Stroke||(window.__q05Stroke=[]),w=Number(this.lineWidth);if(Number.isFinite(w)&&!a.includes(w))a.push(w);}return stroke.apply(this,args);};})();";
function track(page,row,origin){
  page.on('pageerror',e=>row.issues.push('pageerror:'+e.message));
  page.on('console',m=>{if(m.type()==='error')row.issues.push('console:'+m.text());});
  page.on('request',r=>{if(/^https?:/.test(r.url())&&(!origin||!r.url().startsWith(origin+'/')))row.external.push(r.url());});
  page.on('response',r=>{if(r.status()>=400&&origin&&r.url().startsWith(origin+'/'))row.issues.push('http:'+r.status()+':'+r.url());});
}
const settle=page=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
async function redraw(page,w,h){
  await page.evaluate(()=>{window.__q05Ink=[];window.__q05Stroke=[];});
  await page.setViewportSize({width:w+1,height:h});await settle(page);
  await page.evaluate(()=>{window.__q05Ink=[];window.__q05Stroke=[];});
  await page.setViewportSize({width:w,height:h});await settle(page);
  assert.ok(await page.evaluate(()=>window.__q05Ink?.length??0)>0,'real Canvas glyphs were not instrumented at '+w+'x'+h);
}
function inkSummary(raw,rect,overlays){
  const labels=raw.filter(v=>v.text.trim()&&v.fontPx>0);
  const outside=labels.filter(v=>v.left<rect.left-1||v.top<rect.top-1||v.right>rect.right+1||v.bottom>rect.bottom+1);
  const overlaps=[];
  for(let i=0;i<labels.length;i++)for(let j=i+1;j<labels.length;j++){
    const a=labels[i],b=labels[j],w=Math.min(a.right,b.right)-Math.max(a.left,b.left),h=Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top);
    if(w>1.2&&h>1.2)overlaps.push({a:a.text,b:b.text,overlap:[Number(w.toFixed(2)),Number(h.toFixed(2))]});
  }
  const covered=labels.flatMap(v=>overlays.filter(r=>Math.min(v.right,r.right)-Math.max(v.left,r.left)>1.2&&Math.min(v.bottom,r.bottom)-Math.max(v.top,r.top)>1.2).map(r=>({text:v.text,overlay:r.id})));
  const f=labels.map(v=>v.fontPx).sort((a,b)=>a-b);
  return {labels,outside,overlaps,covered,fonts:f.length?{min:f[0],median:f[Math.floor(f.length/2)],max:f.at(-1)}:null,
    ink_count:labels.length,stroke_widths:[]};
}
async function renderData(page,testid){
  const q=await page.locator('[data-testid="'+testid+'"]').evaluate(c=>{
    const r=c.getBoundingClientRect(),round=x=>Number(x.toFixed(2));
    const rect={left:round(r.left),right:round(r.right),top:round(r.top),bottom:round(r.bottom),width:round(r.width),height:round(r.height)};
    const overlays=['right-control-panel','stage-tool-dock','fullscreen-controls','fullscreen-title','fullscreen-formula'].flatMap(id=>{
      const e=document.querySelector('[data-testid="'+id+'"]');if(!e)return [];
      const b=e.getBoundingClientRect();return b.width>0&&b.height>0?[{id,left:round(b.left),right:round(b.right),top:round(b.top),bottom:round(b.bottom)}]:[];
    });
    return {rect,raw:(window.__q05Ink||[]).map(({key,...v})=>v),strokes:window.__q05Stroke||[],
      overlays,state:JSON.parse(c.dataset.quantumRendered||c.dataset.electricalErrorRendered||'null')};
  });
  q.ink=inkSummary(q.raw,q.rect,q.overlays);delete q.raw;
  q.ink.stroke_widths=[...new Set(q.strokes.map(x=>Number(x.toFixed(4))))].sort((a,b)=>a-b);delete q.strokes;
  return q;
}
function anchorSignature(data){return data.ink.labels.map(v=>[v.text,v.x,v.y,v.align]).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)));}
function addLayoutHold(row,view){
  const problems=[];
  if(view.ink.outside.length)problems.push('outside-canvas-ink:'+view.ink.outside.length);
  if(view.ink.overlaps.length)problems.push('canvas-ink-overlap:'+view.ink.overlaps.length);
  if(view.ink.covered.length)problems.push('ink-covered-by-ui:'+view.ink.covered.length);
  if(problems.length){row.holds.push({view:view.name,problems,examples:{outside:view.ink.outside.slice(0,8),overlaps:view.ink.overlaps.slice(0,12),covered:view.ink.covered.slice(0,8)}});}
}
async function shot(page,row,name,testid,w,h){
  await redraw(page,w,h);
  const data=await renderData(page,testid);
  assert.ok(data.state,'missing rendered model state for '+name);
  const dest=path.join(ROOT,name+'.png');fs.mkdirSync(path.dirname(dest),{recursive:true});
  const bytes=await page.screenshot({path:dest,animations:'disabled',timeout:30000});
  const view={name,image:path.relative(path.resolve('artifacts/final-luna-20261206'),dest).replaceAll(path.sep,'/'),
    image_sha256:sha(bytes),png:[bytes.readUInt32BE(16),bytes.readUInt32BE(20)],rect:data.rect,ink:data.ink,overlays:data.overlays,state:data.state};
  row.views.push(view);addLayoutHold(row,view);return view;
}
async function openWeb(browser,origin,model,w,h,dpr=1){
  const context=await browser.newContext({viewport:{width:w,height:h},deviceScaleFactor:dpr,acceptDownloads:true,serviceWorkers:'block',locale:'zh-CN'});
  const page=await context.newPage();page.setDefaultTimeout(15000);await page.addInitScript(PROBE);
  const ev={issues:[],external:[]};track(page,ev,origin);
  const url=new URL('/PhysForge/',origin);url.searchParams.set('model',model);
  await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:30000});
  await page.waitForFunction(id=>document.querySelector('[data-testid="app-shell"]')?.getAttribute('data-model-id')===id,model);
  return {context,page,events:ev};
}
async function ensureParameters(page){
  const s=page.getByTestId('preset-select');
  if(!await s.count()||!await s.isVisible()){
    await page.getByTestId('btn-tools-menu').click();
    await page.getByTestId('btn-tools-parameter-panel').click();
  }
  await page.getByTestId('preset-select').waitFor({state:'visible'});
}
async function chooseWebPreset(page,id){
  await ensureParameters(page);await page.getByTestId('preset-select').selectOption(id);
  await page.waitForFunction(id=>document.querySelector('[data-testid="preset-select"]')?.value===id,id);
  await page.waitForFunction(()=>{const c=document.querySelector('[data-testid="simulation-canvas"]');return Boolean(c&&c.width>0&&c.getBoundingClientRect().width>0&&(c.dataset.quantumRendered||c.dataset.electricalErrorRendered));});
  await settle(page);
}
async function setTheme(page,theme){
  const want=theme==='chalkboard'?'黑板深蓝':'投影白底',menu=page.getByTestId('tools-menu'),toggle=page.getByTestId('btn-tools-menu');
  if(!(await menu.count()&&await menu.isVisible())){await toggle.click();await menu.waitFor({state:'visible'});}
  const button=page.getByTestId('btn-theme');await button.waitFor({state:'visible'});
  if(!(await button.innerText()).includes(want))await button.click();
  await settle(page);
  const text=await button.innerText(),documentTheme=await page.locator('html').getAttribute('data-theme');
  assert.ok(text.includes(want),'theme toggle did not reach '+theme);
  assert.equal(documentTheme,theme,'document theme did not follow the real toolbar toggle');
  if(await menu.isVisible()){await toggle.click();await menu.waitFor({state:'hidden'});}
  return {theme,buttonText:text,documentTheme,menuClosed:true};
}
function checkN01Semantics(preset,labels){
  const all=labels.map(v=>v.text).join('\n');
  if(preset.startsWith('photoelectric-')){
    for(const need of ['I–U','10¹⁴ Hz','h/e','W₀','hν'])assert.ok(all.includes(need),preset+' missing teaching mark '+need);
    assert.ok(/mA\s*\/\s*V/.test(all),preset+' missing mA/V units');
  }else{
    for(const need of ['pγ','p′γ','Eγ','Δλ'])assert.ok(all.includes(need),preset+' missing Compton teaching mark '+need);
    assert.ok(all.includes('θ =')||all.includes('θ='),preset+' missing scattering angle label');
  }
  if(preset==='photoelectric-high-energy-stopped')assert.ok(all.includes('-7.00 V')&&all.includes('遏止电压幅值 5.199 V'),'high-energy stock truth not drawn');
  if(preset==='photoelectric-same-frequency-bright')assert.ok(all.includes('同材料')&&all.includes('遏止电压'),'same-frequency meaning missing');
}
const CONTROL={
  'photoelectric-sodium-violet':['wavelengthNm','ArrowRight'],
  'photoelectric-red-below-cutoff':['intensityRel','ArrowRight'],
  'compton-molybdenum-90deg':['scatterAngleDeg','ArrowRight'],
  'photoelectric-shutter-closed':['intensityRel','ArrowRight'],
  'photoelectric-same-frequency-bright':['intensityRel','ArrowLeft'],
  'photoelectric-high-energy-stopped':['anodeVoltageV','ArrowRight'],
  'compton-forward-zero':['scatterAngleDeg','ArrowRight'],
  'compton-backscatter':['scatterAngleDeg','ArrowLeft'],
  'compton-short-xray':['scatterAngleDeg','ArrowRight']};
async function exerciseN01Control(page,preset,row){
  const [key]=CONTROL[preset],testid='param-slider-'+key,slider=page.getByTestId(testid);
  await slider.waitFor({state:'visible'});
  const before=Number(await slider.inputValue()),beforeState=(await renderData(page,'simulation-canvas')).state;
  assert.equal(Number(beforeState[key]),before,preset+' input and rendered parameter disagree before pointer drag');
  const min=Number(await slider.getAttribute('min')),max=Number(await slider.getAttribute('max')),step=Number(await slider.getAttribute('step')||0),rect=await slider.boundingBox();
  assert.ok(rect&&max>min,'missing real range-control bounds');
  const ratio=Math.max(.04,Math.min(.96,(before-min)/(max-min)));
  const requestedX=rect.x+rect.width*ratio,requestedY=rect.y+rect.height/2;
  const probe=await page.evaluate(([id,wantX,y])=>{
    const target=document.querySelector('[data-testid="'+id+'"]');
    if(!target)return {found:false,reason:'target-not-in-dom',wantX,y};
    const r=target.getBoundingClientRect(),matches=e=>Boolean(e&&(e===target||target.contains(e)||e.closest('[data-testid="'+id+'"]')));
    const xs=Array.from({length:Math.max(3,Math.ceil(r.width/6))},(_,i)=>r.left+2+(r.width-4)*i/Math.max(2,Math.ceil(r.width/6)-1));
    const hits=xs.map(x=>({x,e:document.elementFromPoint(x,y)})).filter(v=>matches(v.e)).sort((a,b)=>Math.abs(a.x-wantX)-Math.abs(b.x-wantX));
    const e=document.elementFromPoint(wantX,y);
    const describe=q=>q?{tag:q.tagName,testid:q.getAttribute('data-testid'),className:String(q.className).slice(0,180),html:q.outerHTML.slice(0,260)}:null;
    const style=getComputedStyle(target);
    return {found:hits.length>0,x:hits[0]?.x??null,y,wantX,wantHit:describe(e),actualHit:describe(hits[0]?.e??null),
      targetRect:{x:r.x,y:r.y,width:r.width,height:r.height},targetStyle:{pointerEvents:style.pointerEvents,zIndex:style.zIndex,display:style.display,visibility:style.visibility},
      targetHtml:target.outerHTML.slice(0,400),candidateCount:hits.length};
  },[testid,requestedX,requestedY]);
  if(!probe.found){
    const file=path.join(ROOT,'n01',preset,'control-pointer-diagnostic.png');fs.mkdirSync(path.dirname(file),{recursive:true});
    const bytes=await page.screenshot({path:file,animations:'disabled'});
    row.control={key,before,changed:null,restored:before,actual_pointer_drag:false,actual_canvas_hit:false,
      stock_preset_restore:true,status:'HOLD_POINTER_TARGET_NOT_HIT',hit_probe:probe,
      diagnostic_screenshot:{file:path.relative(path.resolve('artifacts/final-luna-20261206'),file).replaceAll(path.sep,'/'),sha256:sha(bytes)}};
    row.holds.push({gate:'F',reason:'No coordinate within the visible range input bounds hit the real input according to document.elementFromPoint; original page screenshot and hit details preserved.',hit_probe:probe});
    return;
  }
  const startX=probe.x,startY=probe.y,direction=before>=max-step?-1:1;
  const endX=Math.max(rect.x+2,Math.min(rect.x+rect.width-2,startX+direction*Math.max(18,Math.min(26,rect.width*.08))));
  await page.mouse.move(startX,startY);await page.mouse.down();await page.mouse.move(endX,startY,{steps:8});await page.mouse.up();await page.waitForTimeout(120);await settle(page);
  const changed=Number(await slider.inputValue()),changedState=(await renderData(page,'simulation-canvas')).state;
  const changedOk=Number.isFinite(changed)&&changed!==before,stateMatch=Number(changedState[key])===changed;
  await chooseWebPreset(page,preset);
  const restored=Number(await slider.inputValue()),restoredState=(await renderData(page,'simulation-canvas')).state;
  const restoreOk=restored===before&&Number(restoredState[key])===before;
  const ok=changedOk&&stateMatch&&restoreOk;
  row.control={key,before,changed,restored,actual_pointer_drag:changedOk,actual_canvas_hit:true,
    changed_state_matches_input:stateMatch,stock_preset_restore:restoreOk,status:ok?'PASS':'HOLD_POINTER_ROUNDTRIP',
    hit_probe:probe};
  if(!ok)row.holds.push({gate:'F',reason:'Actual range pointer roundtrip did not satisfy every change/state/restore check.',control:row.control});
}
async function exportSvg(page,preset,row){
  await page.getByTestId('btn-export-studio').click();await page.getByTestId('svg-preview-box').waitFor({state:'visible'});
  const downloadPromise=page.waitForEvent('download');
  await page.getByTestId('btn-download-svg').click();
  const download=await downloadPromise,filename=path.join(ROOT,'n01','svg',preset+'.svg');
  fs.mkdirSync(path.dirname(filename),{recursive:true});await download.saveAs(filename);
  const body=fs.readFileSync(filename,'utf8');
  assert.match(body,/<svg(?:\s|>)/);assert.ok(body.length>500);assert.ok(!/(?:NaN|Infinity)|<script\b/.test(body));
  const vb=(body.match(/\bviewBox="([^"]+)"/)||[])[1]||null;
  assert.ok(vb,'SVG missing a real viewBox for '+preset);
  row.svg={file:path.relative(path.resolve('artifacts/final-luna-20261206'),filename).replaceAll(path.sep,'/'),
    sha256:sha(body),bytes:Buffer.byteLength(body),viewBox:vb,real_export_studio_download:true,finite_no_script:true};
  await page.getByTestId('btn-close-export-studio').click();await settle(page);
}
async function printPdf(page,preset,row){
  await page.emulateMedia({media:'print'});
  const filename=path.join(ROOT,'n01','print',preset+'.pdf');fs.mkdirSync(path.dirname(filename),{recursive:true});
  const bytes=await page.pdf({path:filename,printBackground:true});
  assert.ok(bytes.length>1500&&bytes.toString('utf8',0,5)==='%PDF-');
  row.print={file:path.relative(path.resolve('artifacts/final-luna-20261206'),filename).replaceAll(path.sep,'/'),sha256:sha(bytes),bytes:bytes.length,media:'browser print'};
  await page.emulateMedia({media:'screen'});
}
async function openPanelCloseOnPhone(page){
  await ensureParameters(page);
  const b=page.getByTestId('btn-close-parameter-panel');
  if(await b.count()&&await b.isVisible())await b.click();
  await page.waitForFunction(()=>!document.querySelector('[data-testid="right-control-panel"]'));
}
async function layerAndCamera(page,preset,row){
  const initial=(await renderData(page,'simulation-canvas')).state;
  const group=page.locator('[data-testid="right-control-panel"]').getByText(/更多参数与图层/).locator('xpath=ancestor::details[1]');
  if(await group.count()&&!(await group.evaluate(el=>el.open)))await group.locator('summary').click();
  const labels=preset.startsWith('compton-')?['光电管电路 / 动量矢量','伏安及动能频率图 / 能量账本']:
    ['光电管电路 / 动量矢量','伏安及动能频率图 / 能量账本'];
  const cb=page.getByRole('checkbox',{name:labels[0],exact:true});
  await cb.waitFor({state:'visible'});
  const canvas=page.getByTestId('simulation-canvas');
  const pixelHash=()=>canvas.evaluate(async el=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',el.getContext('2d').getImageData(0,0,el.width,el.height).data))].map(n=>n.toString(16).padStart(2,'0')).join(''));
  await page.mouse.move(1,1);await settle(page);const before=await pixelHash();
  await cb.uncheck();await page.mouse.move(1,1);await settle(page);const off=await pixelHash();
  await cb.check();await page.mouse.move(1,1);await settle(page);const on=await pixelHash();
  assert.notEqual(off,before,'real apparatus layer toggle did not affect Canvas pixels');
  assert.equal(on,before,'real layer restore did not return Canvas pixels');
  assert.deepEqual((await renderData(page,'simulation-canvas')).state,initial,'layer toggling changed physics state');
  const rect=await canvas.boundingBox();assert.ok(rect);
  const point=[rect.x+rect.width*.37,rect.y+rect.height*.43];
  assert.ok(await page.evaluate(([x,y])=>document.elementFromPoint(x,y)?.dataset.testid==='simulation-canvas',point),'camera drag point misses actual Canvas');
  await page.mouse.move(point[0],point[1]);await page.mouse.down({button:'middle'});
  await page.mouse.move(point[0]+47,point[1]-31,{steps:5});await page.mouse.up({button:'middle'});
  await page.mouse.wheel(0,-170);await settle(page);
  const zoom=await page.getByTestId('viewport-zoom-badge').textContent();
  assert.ok(zoom&&zoom!=='100%','real camera pan/zoom did not change view');
  assert.deepEqual((await renderData(page,'simulation-canvas')).state,initial,'camera action changed static physics state');
  await page.getByTestId('btn-reset-view').click();await settle(page);
  assert.equal(await page.getByTestId('viewport-zoom-badge').textContent(),'100%');
  assert.deepEqual((await renderData(page,'simulation-canvas')).state,initial,'camera reset changed physics state');
  row.layer_camera={layer_pixel_hash:{before,hidden:off,restored:on},camera_zoom_before_reset:zoom,reset:'100%',physics_state_unchanged:true};
}
async function runN01Desktop(browser,origin,rows){
  const {context,page,events}=await openWeb(browser,origin,MODEL_N,1920,1080,1);
  await chooseWebPreset(page,NPRESETS[0]);
  for(const preset of NPRESETS){
    if(preset!==NPRESETS[0])await chooseWebPreset(page,preset);
    const row=rows.get(preset);
    const initial=await renderData(page,'simulation-canvas');
    assert.ok(initial.state,'N01 stock row missing live rendered state: '+preset);
    assert.equal(initial.state.outerTime,0,preset+' static time moved');
    assert.equal(initial.state.mode,preset.startsWith('compton-')?'compton':'photoelectric');
    row.actual_params={mode:initial.state.mode,outerTime:initial.state.outerTime,t:initial.state.t??0};
    await exerciseN01Control(page,preset,row);
    for(const theme of ['chalkboard','projector']){
      row.themes[theme]=await setTheme(page,theme);
      const work=await shot(page,row,'n01/'+preset+'/1920x1080-'+theme+'-workbench','simulation-canvas',1920,1080);
      checkN01Semantics(preset,work.ink.labels);
      const direct=page.getByTestId('btn-fullscreen-speech');
      await direct.click();await page.getByTestId('btn-exit-fullscreen-speech').waitFor({state:'visible'});
      const speech=await shot(page,row,'n01/'+preset+'/1920x1080-'+theme+'-speech','simulation-canvas',1920,1080);
      checkN01Semantics(preset,speech.ink.labels);
      await page.getByTestId('btn-exit-fullscreen-speech').click();await settle(page);
      const workAnchor=anchorSignature(work),speechAnchor=anchorSignature(speech);
      row.anchor_signatures[theme]={workbench_sha:sha(JSON.stringify(workAnchor)),speech_sha:sha(JSON.stringify(speechAnchor)),
        workbench_count:workAnchor.length,speech_count:speechAnchor.length};
    }
    const dark=row.views.find(v=>v.name==='n01/'+preset+'/1920x1080-chalkboard-workbench');
    const light=row.views.find(v=>v.name==='n01/'+preset+'/1920x1080-projector-workbench');
    if(dark&&light){
      assert.deepEqual(anchorSignature(dark),anchorSignature(light),preset+' same-frame workbench anchors differ by theme');
      row.theme_anchor_match=true;
    }
    await setTheme(page,'chalkboard');
    await exportSvg(page,preset,row);
    if(preset==='photoelectric-sodium-violet'||preset==='compton-molybdenum-90deg')await printPdf(page,preset,row);
    if(preset==='photoelectric-sodium-violet'||preset==='compton-molybdenum-90deg')await layerAndCamera(page,preset,row);
    if(events.issues.length||events.external.length){row.holds.push({browser_issues:events.issues,external_requests:events.external});}
  }
  report.runner.browser=browser.version();
  assert.equal(events.issues.length,0,'N01 desktop browser issues: '+JSON.stringify(events.issues));
  assert.equal(events.external.length,0,'N01 desktop external requests: '+JSON.stringify(events.external));
  await context.close();
}
async function captureN01Viewport(browser,origin,rows,preset,w,h,dpr,kind){
  const {context,page,events}=await openWeb(browser,origin,MODEL_N,w,h,dpr);
  await chooseWebPreset(page,preset);if(kind==='phone')await openPanelCloseOnPhone(page);
  const row=rows.get(preset);
  for(const theme of ['chalkboard','projector']){
    await setTheme(page,theme);
    const view=await shot(page,row,'n01/'+preset+'/'+w+'x'+h+'-dpr'+dpr+'-'+theme+'-'+kind,'simulation-canvas',w,h);
    if(events.issues.length||events.external.length)row.holds.push({kind,issues:events.issues,external:events.external});
  }
  assert.equal(events.issues.length,0,'N01 compact/phone browser issues: '+JSON.stringify(events.issues));
  assert.equal(events.external.length,0,'N01 compact/phone external requests: '+JSON.stringify(events.external));
  await context.close();
}
async function captureN01Focus(browser,origin,rows,preset){
  const {context,page,events}=await openWeb(browser,origin,MODEL_N,3840,2160,1);
  await chooseWebPreset(page,preset);
  const row=rows.get(preset);
  for(const theme of ['chalkboard','projector']){
    await setTheme(page,theme);
    await shot(page,row,'n01/'+preset+'/3840x2160-'+theme+'-workbench','simulation-canvas',3840,2160);
    await page.getByTestId('btn-fullscreen-speech').click();await page.getByTestId('btn-exit-fullscreen-speech').waitFor({state:'visible'});
    await shot(page,row,'n01/'+preset+'/3840x2160-'+theme+'-speech','simulation-canvas',3840,2160);
    await page.getByTestId('btn-exit-fullscreen-speech').click();await settle(page);
  }
  if(events.issues.length||events.external.length)row.holds.push({kind:'uhd',issues:events.issues,external:events.external});
  assert.equal(events.issues.length,0,'N01 UHD browser issues: '+JSON.stringify(events.issues));
  assert.equal(events.external.length,0,'N01 UHD external requests: '+JSON.stringify(events.external));
  await context.close();
}
function near(a,b,t=1e-8){assert.ok(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=t*Math.max(1,Math.abs(b)),'expected '+b+', got '+a);}
function checkXEmf(s){
  assert.ok(s.emf.uiCurve.length>1);const outer=s.emfWiring==='voltmeter-across-source';
  near(s.emf.eFittedV,outer?s.E*s.rV/(s.rV+s.r):s.E);
  near(s.emf.rFittedOhm,outer?s.r*s.rV/(s.r+s.rV):s.r+s.rA);
  for(const q of s.emf.uiCurve)near(q.voltageV,outer?s.E-s.r*(q.currentA+q.voltageV/s.rV):s.E-(s.r+s.rA)*q.currentA);
  return {wiring:s.emfWiring,true:[s.E,s.r],measured:[s.emf.eFittedV,s.emf.rFittedOhm],curvePoints:s.emf.uiCurve.length};
}
function checkXHalf(s){
  const q=s.half;near(q.rgMeasuredOhm,q.rgTrueOhm*q.rSeriesR1Ohm/(q.rSeriesR1Ohm+q.rgTrueOhm));
  assert.ok(q.rgMeasuredOhm<q.rgTrueOhm);
  return {rgTrueOhm:q.rgTrueOhm,rgMeasuredOhm:q.rgMeasuredOhm,r1Ohm:q.rSeriesR1Ohm,biasRelativeErr:q.biasRelativeErr};
}
function checkXBbulb(s){
  const q=s.bulb;near(q.currentA,.14*q.voltageV*Math.pow(q.voltageV+1e-6,-.38),1e-7);
  if(s.bulbWiring==='voltage-divider')near((s.E-q.voltageV)/((1-q.tap)*s.R)-q.voltageV/(q.tap*s.R),q.currentA,1e-6);
  else near(s.E-q.voltageV,q.currentA*(1-q.tap)*s.R,1e-6);
  return {wiring:s.bulbWiring,tap:q.tap,voltageV:q.voltageV,currentA:q.currentA,powerW:q.voltageV*q.currentA,curveSamples:s.bulbCurve.length};
}
function checkXInstrument(s){
  const v=Math.round(s.targetV*s.N)/s.N,m=Math.round(s.targetM*100)/100;
  near(s.instrument.vernierReadoutMm,v);near(s.instrument.microReadoutMm,m);
  assert.equal(s.instrument.vernierMainMm,Math.floor(v));assert.equal(s.instrument.microFixedHalfMmCount,Math.floor(m*2));
  return {truthMm:[s.targetV,s.targetM],readoutMm:[v,m],divisions:s.N};
}
async function chooseX(page,id){await chooseWebPreset(page,id);}
async function setXControl(page,key,value){
  if(!await page.getByTestId('preset-select').isVisible())await ensureParameters(page);
  const input=page.locator('#param-'+key);await input.waitFor({state:'visible'});await input.fill(String(value));await settle(page);
  near(Number(await input.inputValue()),value);
}
async function runX02Phone(browser,origin,rows){
  const {context,page,events}=await openWeb(browser,origin,MODEL_X,390,844,2);
  for(const id of XPRESETS){
    await chooseX(page,id);await openPanelCloseOnPhone(page);
    const c=page.getByTestId('simulation-canvas'),state=await c.evaluate(el=>JSON.parse(el.dataset.electricalErrorRendered||'null'));
    assert.ok(state,'X02 missing real electricalErrorRendered state '+id);assert.equal(state.t,0);
    const truth=id===XPRESETS[0]?checkXEmf(state):id===XPRESETS[1]?checkXHalf(state):id===XPRESETS[2]?checkXBbulb(state):checkXInstrument(state);
    const row=rows.get(id);row.actual_truth=truth;
    for(const theme of ['chalkboard','projector']){
      await setTheme(page,theme);
      const view=await shot(page,row,'x02/'+id+'/390x844-dpr2-'+theme,'simulation-canvas',390,844);
      if(view.ink.outside.length||view.ink.overlaps.length||view.ink.covered.length)
        row.holds.push({view:view.name,actual_canvas_glyph_findings:{outside:view.ink.outside.slice(0,8),overlaps:view.ink.overlaps.slice(0,12),covered:view.ink.covered.slice(0,8)}});
    }
    if(id===XPRESETS[3]){
      const initial=await c.evaluate(el=>JSON.parse(el.dataset.electricalErrorRendered||'null'));
      row.pointer_drags=[];
      for(const item of [['caliperHandle','targetV','pxPerCaliperMm','targetM'],['microHandle','targetM','pxPerMicroMm','targetV']]){
        const [handle,key,scaleKey,other]=item,before=await c.evaluate(el=>JSON.parse(el.dataset.electricalErrorRendered||'null')),rect=await c.boundingBox();
        if(!rect||!before[handle]){
          const q={handle,verified:false,reason:'missing canvas bounds or handle'};
          row.pointer_drags.push(q);row.holds.push({gate:'F',pointer_drag:q});continue;
        }
        const point=[rect.x+before[handle].x,rect.y+before[handle].y];
        const probe=await page.evaluate(([x,y])=>{
          const e=document.elementFromPoint(x,y),canvas=document.querySelector('[data-testid="simulation-canvas"]');
          return {hit:Boolean(e&&canvas&&(e===canvas||canvas.contains(e))),actual:e?{tag:e.tagName,testid:e.getAttribute('data-testid'),className:String(e.className).slice(0,160)}:null,
            canvasRect:canvas?(()=>{const r=canvas.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height};})():null};
        },point);
        if(!probe.hit){
          const q={handle,fromMm:before[key],actualPointer:false,verified:false,point,probe};
          row.pointer_drags.push(q);row.holds.push({gate:'F',reason:'hit-test point did not resolve to Canvas',pointer_drag:q});continue;
        }
        let after,actionError=null;
        try{
          await page.mouse.move(point[0],point[1]);await page.mouse.down();
          await page.mouse.move(point[0]+before[scaleKey]*2.4,point[1],{steps:8});await page.mouse.up();await settle(page);
          after=await c.evaluate(el=>JSON.parse(el.dataset.electricalErrorRendered||'null'));
        }catch(e){actionError=String(e?.stack??e);try{await page.mouse.up();}catch{}}
        const moved=Boolean(after&&after[key]>before[key]+2&&after[key]<before[key]+3);
        const otherUnchanged=Boolean(after&&Math.abs(after[other]-before[other])<=1e-8*Math.max(1,Math.abs(before[other])));
        let readoutsValid=false,readoutError=null;
        if(after){try{checkXInstrument(after);readoutsValid=true;}catch(e){readoutError=String(e?.message??e);}}
        const verified=moved&&otherUnchanged&&readoutsValid&&!actionError;
        const q={handle,fromMm:before[key],toMm:after?.[key]??null,actualPointer:true,verified,probe,
          otherUnchanged,readoutsValid,...(actionError?{actionError}:{}),...(readoutError?{readoutError}:{})};
        row.pointer_drags.push(q);
        if(!verified)row.holds.push({gate:'F',reason:'phone handle pointer drag failed one or more measured state/readout checks',pointer_drag:q});
      }
      await ensureParameters(page);
      await setXControl(page,'targetVernierMm',12.991);await setXControl(page,'targetMicrometerMm',5.996);
      const calibrated=await c.evaluate(el=>JSON.parse(el.dataset.electricalErrorRendered||'null'));
      row.calibrated_truth=checkXInstrument(calibrated);assert.deepEqual([calibrated.instrument.vernierReadoutMm,calibrated.instrument.microReadoutMm],[13,6]);
      await chooseX(page,id);
      const restored=await c.evaluate(el=>JSON.parse(el.dataset.electricalErrorRendered||'null'));
      row.stock_restore=checkXInstrument(restored);assert.deepEqual([restored.targetV,restored.targetM],[23.46,5.73]);
      assert.deepEqual([restored.instrument.vernierReadoutMm,restored.instrument.microReadoutMm],[23.46,5.73]);
      row.static_parameter_reset={calibrated:[12.991,5.996],calibratedReadout:[13,6],stock:[23.46,5.73],stockReadout:[23.46,5.73],
        initialTime:initial.t,restoredTime:restored.t};
      row.phone_pointer_roundtrip={status:row.pointer_drags.length===2&&row.pointer_drags.every(x=>x.verified)?'PASS':'HOLD',
        attempted:row.pointer_drags.length,verified:row.pointer_drags.filter(x=>x.verified).length};
      row.F=row.phone_pointer_roundtrip.status==='PASS'
        ?'PASS_REUSED_EXACT_P04_CONTROLS_LAYER_CAMERA_AND_DRAG; Q05_PHONE_CALIPER_MICROMETER_POINTER_ROUNDTRIP_PASS'
        :'HOLD_Q05_PHONE_CALIPER_MICROMETER_POINTER_ROUNDTRIP';
    }else row.F='PASS_REUSED_EXACT_P04_CONTROLS_LAYER_CAMERA_AND_DRAG';
    if(events.issues.length||events.external.length)row.holds.push({browser_issues:events.issues,external_requests:events.external});
  }
  assert.equal(events.issues.length,0,'X02 phone browser issues: '+JSON.stringify(events.issues));
  assert.equal(events.external.length,0,'X02 phone external requests: '+JSON.stringify(events.external));
  await context.close();
}
async function offlineN01(browser,htmlPath,rows){
  const html=fs.readFileSync(htmlPath),r={id:'n01-standalone-file-url',url:null,offline:true,html:{bytes:html.length,sha256:sha(html)},presets:[],issues:[],external:[]};
  const context=await browser.newContext({viewport:{width:1024,height:571},deviceScaleFactor:1,offline:true,serviceWorkers:'block',acceptDownloads:true,locale:'zh-CN'});
  const page=await context.newPage();page.setDefaultTimeout(15000);await page.addInitScript(PROBE);track(page,r,null);
  await page.goto(pathToFileURL(htmlPath).href,{waitUntil:'load',timeout:30000});r.url=page.url();
  assert.ok(r.url.startsWith('file:'));assert.equal(await page.getByTestId('singlefile-shell').getAttribute('data-model-id'),MODEL_N);
  const select=page.getByTestId('sf-f03-presets');await select.waitFor({state:'visible'});
  for(const id of NPRESETS){
    await select.selectOption(id);await page.waitForFunction(id=>document.querySelector('[data-testid="sf-f03-presets"]')?.value===id,id);
    await page.waitForFunction(()=>{const c=document.querySelector('[data-testid="sf-canvas"]');return Boolean(c&&c.width>0&&c.dataset.quantumRendered);});await settle(page);
    await redraw(page,1024,571);const data=await renderData(page,'sf-canvas');
    assert.ok(data.state,'file URL preset lacks live canvas state '+id);assert.equal(data.state.outerTime,0);
    const file=path.join(ROOT,'n01','file-url',id+'.png');fs.mkdirSync(path.dirname(file),{recursive:true});
    const bytes=await page.screenshot({path:file,animations:'disabled'});
    const row=rows.get(id);row.file_url={state:JSON.stringify(data.state),view_sha256:sha(bytes),view_file:path.relative(path.resolve('artifacts/final-luna-20261206'),file).replaceAll(path.sep,'/')};
    if(data.ink.outside.length||data.ink.overlaps.length||data.ink.covered.length)
      row.holds.push({view:'file-url-'+id,findings:{outside:data.ink.outside.slice(0,8),overlaps:data.ink.overlaps.slice(0,12),covered:data.ink.covered.slice(0,8)}});
    r.presets.push({id,outerTime:data.state.outerTime,inkCount:data.ink.ink_count,canvas:data.rect,view_sha256:sha(bytes)});
  }
  assert.equal(r.presets.length,9);
  assert.equal(r.issues.length,0,'file:// console/page/network errors: '+JSON.stringify(r.issues));
  assert.equal(r.external.length,0,'offline file made external requests: '+JSON.stringify(r.external));
  report.file_url=r;await context.close();
}
function fileManifest(dir){
  return fs.readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name)).flatMap(e=>{
    const f=path.join(dir,e.name);return e.isDirectory()?fileManifest(f):[{path:path.relative(PARENT,f).replaceAll(path.sep,'/'),bytes:fs.statSync(f).size,sha256:sha(fs.readFileSync(f))}];
  });
}
function sealBundle(){
  const archive=path.join(PARENT,'Q05-evidence.zip');if(fs.existsSync(archive))fs.rmSync(archive);
  execFileSync('zip',['-X','-r',archive,'q05'],{cwd:PARENT,stdio:'inherit'});
  const bytes=fs.readFileSync(archive),members=fileManifest(ROOT);
  const receipt={task_id:TASK,branch:BRANCH,source_sha:report.source_sha,run_id:report.run_id,
    archive:{file:'Q05-evidence.zip',bytes:bytes.length,sha256:sha(bytes)},member_count:members.length,members};
  fs.writeFileSync(path.join(PARENT,'Q05-bundle-receipt.json'),JSON.stringify(receipt,null,2)+'\n');
  report.bundle=receipt.archive;report.member_count=members.length;save();
}
async function main(){
  verifyScope();
  const testsPath=path.join(ROOT,'targeted-tests.json');
  assert.ok(fs.existsSync(testsPath),'direct-test receipt missing');
  report.direct_tests=JSON.parse(fs.readFileSync(testsPath,'utf8')).testResults.map(t=>({file:path.basename(t.name),status:t.status,assertions:t.assertionResults?.length??0}));
  assert.ok(report.direct_tests.length>=7&&report.direct_tests.every(t=>t.status==='passed'&&t.assertions>0),'not every exact Q05 direct test file passed');
  const cjk=execFileSync('bash',['-lc',"fc-match -s -f '%{family}|%{file};' 'sans-serif:lang=zh' | head -c 3000"],{encoding:'utf8'}).trim();
  report.runner.cjkFallback=cjk;assert.ok(/Noto Sans CJK/.test(cjk),'Noto Sans CJK must be present in actual zh fallback chain');
  const server=await startDistServer(),origin=server.origin,browser=await chromium.launch({headless:true});
  const nRows=new Map(NPRESETS.map(p=>[p,{model:MODEL_N,preset_id:p,A:'PASS_INDEPENDENT_FORMULA_ORACLE',B:'CAPTURED_PENDING_MANUAL_VISUAL_REVIEW',
    C:'PENDING_ACTUAL_CANVAS_COORDINATE_REVIEW',D:'PASS_STATIC_ANALYTIC_TIME_AND_PARAMETER_RESET',E:'PENDING_REAL_SVG',F:'PENDING_REAL_CONTROLS',
    G:'PENDING_FILE_URL_OFFLINE',views:[],holds:[],themes:{},anchor_signatures:{}}]));
  const xRows=new Map(XPRESETS.map(p=>[p,{model:MODEL_X,preset_id:p,A:'PASS_REUSED_PHYSICS_PLUS_Q05_DIRECT_TEST',B:'CAPTURED_PENDING_MANUAL_VISUAL_REVIEW',
    C:'PENDING_CURRENT_HOST_GLYPH_AND_READOUT_REVIEW',D:'PASS_STATIC_MEASUREMENT_STATE',E:'PASS_REUSED_EXACT_P04_SVG_AND_PRINT',
    F:'PASS_REUSED_EXACT_P04_CONTROLS_LAYER_CAMERA_AND_DRAG; Q05_PHONE_DRAG_RECHECK',G:'PASS_REUSED_EXACT_P04_OFFLINE_FILE_URL',
    views:[],holds:[]}]));
  try{
    await runN01Desktop(browser,origin,nRows);
    for(const preset of ['photoelectric-sodium-violet','photoelectric-high-energy-stopped','compton-backscatter'])
      await captureN01Focus(browser,origin,nRows,preset);
    for(const [preset,w,h,dpr,kind] of [
      ['photoelectric-sodium-violet',390,844,2,'phone'],['compton-backscatter',390,844,2,'phone'],
      ['photoelectric-high-energy-stopped',1024,571,1,'compact'],['compton-backscatter',1024,571,1,'compact']])
      await captureN01Viewport(browser,origin,nRows,preset,w,h,dpr,kind);
    await runX02Phone(browser,origin,xRows);
    const htmlPath=path.join(ROOT,'modern-photoelectric-compton.html');
    assert.ok(fs.existsSync(htmlPath),'Q05 standalone N01 build missing');
    await offlineN01(browser,htmlPath,nRows);
    for(const [id,row] of nRows){
      row.B='CAPTURED_PENDING_MANUAL_VISUAL_REVIEW';
      const bad=row.holds.some(h=>h.problems||h.findings||h.actual_canvas_glyph_findings);
      row.C=bad?'HOLD_ACTUAL_CANVAS_LABEL_COLLISION_OR_CLIP':'PASS_MEASURED_CANVAS_INK_AND_MATCHED_THEME_ANCHORS';
      row.E=row.svg?'PASS_ACTUAL_EXPORT_STUDIO_SVG':'HOLD_SVG_NOT_VERIFIED';
      row.F=row.control?.status==='PASS'?'PASS_REAL_CONTROL_ROUNDTRIP':'HOLD_REAL_POINTER_ROUNDTRIP_NOT_VERIFIED';
      row.G=row.file_url?'PASS_REAL_FILE_URL_OFFLINE':'HOLD_FILE_URL_NOT_VERIFIED';
      if(row.B.includes('PENDING'))report.holds.push({model:MODEL_N,preset_id:id,gate:'B',reason:'original PNGs preserved for parent visual inspection; machine glyph boxes are supplementary, not visual sign-off'});
    }
    for(const [id,row] of xRows){
      row.B='CAPTURED_PENDING_MANUAL_VISUAL_REVIEW';
      const bad=row.holds.some(h=>h.actual_canvas_glyph_findings);
      row.C=bad?'HOLD_ACTUAL_PHONE_CANVAS_OVERLAP_OR_CLIP':'PASS_Q05_CURRENT_HOST_PHONE_STATE_AND_GLYPHS';
      if(row.B.includes('PENDING'))report.holds.push({model:MODEL_X,preset_id:id,gate:'B',reason:'original current-host phone PNGs preserved for parent visual inspection; machine glyph boxes are supplementary'});
    }
    report.rows=[...xRows.values(),...nRows.values()];
    report.scope.status='COMPLETE_WITH_HOLDS';
    report.scope.row_count=report.rows.length;
    report.scope.strict_acceptance='NOT_CLAIMED';
    report.status='COMPLETE_WITH_HOLDS';
    save();sealBundle();
    const browserIssues=[...xRows.values(),...nRows.values()].flatMap(r=>r.holds.filter(h=>h.browser_issues||h.external_requests));
    assert.equal(browserIssues.length,0,'unexpected browser errors/network request in scope: '+JSON.stringify(browserIssues));
    console.log('Q05_AUDIT '+JSON.stringify({status:report.status,sourceSha:report.source_sha,rows:report.rows.length,
      n01Svg:[...nRows.values()].filter(r=>r.svg).length,n01FileUrl:[...nRows.values()].filter(r=>r.file_url).length,
      n01Control:[...nRows.values()].filter(r=>r.control).length,x02PhoneRows:[...xRows.values()].filter(r=>r.views.length).length,
      holds:report.holds.length,bundle:report.bundle}));
  }finally{await browser.close();await new Promise((resolve,reject)=>server.server.close(e=>e?reject(e):resolve()));}
}
main().catch(e=>{report.status='FAILED';report.issues.push(String(e?.stack??e));save();console.error(e);process.exitCode=1;});
