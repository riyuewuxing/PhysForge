// UI U2 inspector, annotation chrome, existing touch/tablet layouts.
// Baseline descriptive; candidate preserves existing geometry and function and
// gates only explicitly scoped changed UI. Not a formal physics admission.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const phase=process.env.PF_UI_PHASE;
assert.ok(['baseline','candidate'].includes(phase));
const product=process.env.PF_UI_PRODUCT,entry=process.env.PF_SHELL_EXPECTED_ENTRY;
assert.ok(product&&entry);
const strict=phase==='candidate',out=path.resolve('artifacts/ui-t02-inspector-'+phase);
fs.mkdirSync(out,{recursive:true});
const sha=b=>createHash('sha256').update(b).digest('hex');
const rows=[],errors=[];
const models=['builder-optics-ray','em-induction-double-rod','builder-circuit-mna'];
const cases=models.flatMap(model=>[[1024,571,false],[1733,864,false],[3840,2160,false],[1024,571,true]].flatMap(([width,height,touch])=>['chalkboard','projector'].map(theme=>({model,width,height,touch,theme}))));
for(const theme of ['chalkboard','projector'])cases.push({model:'builder-optics-ray',width:820,height:1180,touch:true,theme});
let browser,server;
try{
 browser=await launchBrowser();const s=await startDistServer();server=s.server;
 for(const c of cases){
  const {model,width,height,touch,theme}=c,row={...c,issues:[],errors:[],external:[],screenshots:[],measurements:{}};rows.push(row);
  const ctx=await browser.newContext({viewport:{width,height},hasTouch:touch,locale:'zh-CN',deviceScaleFactor:1,serviceWorkers:'block',acceptDownloads:true});
  try{
   const p=await ctx.newPage();p.setDefaultTimeout(15000);
   p.on('pageerror',e=>row.errors.push(e.message));
   await ctx.route('**/*',r=>{const u=r.request().url();if(/^https?:/.test(u)&&new URL(u).origin!==new URL(s.origin).origin){row.external.push(u);return r.abort();}return r.continue();});
   p.on('response',r=>{if(r.status()>=400)row.errors.push(r.status()+' '+r.url());});
   const shot=async name=>{const file=[model,width+'x'+height,touch?'touch':'pointer',theme,name].join('--')+'.png';const b=await p.screenshot({path:path.join(out,file)});row.screenshots.push({file,sha256:sha(b)});};
   const settle=()=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
   const sample=async l=>l.evaluate(e=>{const r=e.getBoundingClientRect(),c=getComputedStyle(e),n=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return {x:r.x,y:r.y,w:r.width,h:r.height,font:parseFloat(c.fontSize),line:c.lineHeight,color:c.color,background:c.background,scrollWidth:e.scrollWidth,clientWidth:e.clientWidth,scrollHeight:e.scrollHeight,clientHeight:e.clientHeight,hit:n===e||e.contains(n),disabled:e.matches(':disabled')};});
   const gate=(ok,why)=>{if(!ok)row.issues.push(why);};
   const candidate=(ok,why)=>{if(strict)gate(ok,why);};
   const bounds=(r,why)=>gate(r.x>=-2&&r.y>=-2&&r.x+r.w<=width+2&&r.y+r.h<=height+2,why+' outside viewport');
   const u=Math.min(width/1024,height/571),land=width>=1000&&height>=500&&width>height;
   await p.goto(s.origin+'/PhysForge/?model='+encodeURIComponent(model),{waitUntil:'domcontentloaded'});
   await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
   const rail=p.getByTestId('rail-btn-parameters'),panel=p.getByTestId('right-control-panel');
   if(!await panel.isVisible())await rail.click();
   await p.getByTestId('preset-select').waitFor({state:'visible'});
   const tools=p.getByTestId('btn-tools-menu'),menu=p.getByTestId('tools-menu');
   if(await p.locator('html').getAttribute('data-theme')!==theme){await tools.click();await p.getByTestId('btn-theme').click();await p.waitForFunction(t=>document.documentElement.dataset.theme===t,theme);}
   if(await menu.isVisible())await tools.click();
   await settle();
   const actual=await p.evaluate(()=>[...document.scripts].map(e=>e.src).find(s=>/\/assets\/index-[^/]+\.js$/.test(s)));
   gate(!!actual&&new URL(actual).pathname===entry,'exact served entry');row.entry=actual;
   const scroller=panel.locator('.pf-parameter-scroll'),core=panel.locator('.pf-parameter-core'),formula=panel.getByTestId('formula-card'),toggle=panel.getByTestId('btn-toggle-formula-values');
   await scroller.evaluate(e=>e.scrollTop=0);await settle();
   row.measurements.panel=await sample(panel);row.measurements.scroller=await sample(scroller);
   row.measurements.core=await sample(core);row.measurements.formula=await sample(formula);
   bounds(row.measurements.panel,'inspector');
   if(land)gate(Math.abs(row.measurements.panel.w/width-200/1024)<=.003,'R19 inspector width');
   candidate(row.measurements.scroller.scrollWidth<=row.measurements.scroller.clientWidth+2,'inspector horizontal overflow');
   row.measurements.preset=await sample(panel.getByTestId('preset-select'));
   const close=panel.getByTestId('btn-close-parameter-panel');row.measurements.close=await sample(close);
   if(touch&&land)gate(row.measurements.close.w>=43&&row.measurements.close.h>=43&&row.measurements.preset.h>=43,'coarse touch preset/close size');
   await shot('inspector-initial');
   const sliders=core.locator('input[type=range]');row.measurements.sliders=[];
   for(let i=0;i<await sliders.count();i++){
    const e=sliders.nth(i);await e.scrollIntoViewIfNeeded();const q=await sample(e);
    const id=await e.getAttribute('data-testid');row.measurements.sliders.push({id,...q});
    gate(q.hit,id+' blocked');if(land)gate(q.h>=Math.max(touch?44:30,29*u)-1,id+' target shrunk');
    const info=await e.evaluate(el=>{const l=document.querySelector('label[for="'+el.id+'"]'),v=document.querySelector('[data-testid="param-value-'+el.id.slice(6)+'"]');return {label:l?.textContent,value:v?.textContent,fonts:[l,v].map(n=>n?parseFloat(getComputedStyle(n).fontSize):0),labelHeight:l?.clientHeight,overflow:[l,v].some(n=>n&&(n.scrollWidth>n.clientWidth+2||n.scrollHeight>n.clientHeight+2))};});
    if(land)gate(info.fonts.every(f=>Math.abs(f-13*u)<1.5),id+' label/value font changed');
    candidate(!info.overflow,id+' label/value clipped');
   }
   await toggle.scrollIntoViewIfNeeded();const t=await sample(toggle);row.measurements.formulaToggle=t;gate(t.hit,'formula toggle blocked');
   if(touch)candidate(t.h>=43&&t.w>=43,'touch formula toggle undersized');
   else if(land)candidate(t.h>=22*u-1&&Math.abs(t.font-11*u)<1.5,'desktop formula toggle not scaled');
   const ids=()=>formula.locator('[data-formula-id]').evaluateAll(es=>es.map(e=>e.dataset.formulaId));
   const before=await ids();gate(before.length>0,'no formula items');const pressed=await toggle.getAttribute('aria-pressed');
   await toggle.click();gate(await toggle.getAttribute('aria-pressed')!==pressed,'formula toggle did not change');
   gate(JSON.stringify(await ids())===JSON.stringify(before),'formula identity changed');
   gate(await formula.locator('.katex-error').count()===0,'KaTeX error after numeric toggle');
   const fr=await formula.locator('.pf-katex-row').evaluateAll(es=>es.map(e=>{const r=e.getBoundingClientRect(),k=e.querySelector('.katex');return {w:r.width,h:r.height,font:k?parseFloat(getComputedStyle(k).fontSize):null,clientWidth:e.clientWidth,scrollWidth:e.scrollWidth,clientHeight:e.clientHeight,scrollHeight:e.scrollHeight};}));row.measurements.formulaRows=fr;
   for(const q of fr)gate(q.h>0&&q.w>0&&q.font>0,'formula row not laid out');
   await shot('numeric-formula');await toggle.click();gate(await toggle.getAttribute('aria-pressed')===pressed,'formula toggle did not restore');
   const extra=scroller.locator('details').last();
   if(await extra.count()){const summary=extra.locator('summary');if(!await extra.evaluate(e=>e.open)){await summary.scrollIntoViewIfNeeded();await summary.click();}gate(await extra.evaluate(e=>e.open),'extra parameters not reachable');row.measurements.extra=await sample(extra);}
   await scroller.evaluate(e=>e.scrollTop=e.scrollHeight);await settle();const bottom=await sample(scroller);row.measurements.bottom=bottom;
   gate(await scroller.evaluate(e=>e.scrollTop+e.clientHeight>=e.scrollHeight-2),'inspector bottom unreachable');
   await shot('inspector-bottom');await scroller.evaluate(e=>e.scrollTop=0);
   await close.scrollIntoViewIfNeeded();await close.click();await panel.waitFor({state:'hidden'});await rail.click();await panel.waitFor({state:'visible'});
   // Actual overlay only on 2D optics. It is a third-party canvas; adjust
   // application chrome, not the library's internal drawing tool semantics.
   if(model==='builder-optics-ray'){
    await tools.click();await p.getByTestId('btn-annotation').click();
    const overlay=p.getByTestId('excalidraw-overlay');await overlay.waitFor({state:'visible'});
    const bar=overlay.locator('.pf-sec-annotation-bar'),clear=bar.getByRole('button',{name:'清空板书',exact:true}),exit=bar.getByRole('button',{name:'退出板书',exact:true}),exp=bar.getByTestId('export-annotated-png');
    await p.waitForFunction(()=>{const e=document.querySelector('[data-testid="export-annotated-png"]');return e&&!e.disabled;});
    await overlay.locator('.excalidraw canvas').first().waitFor({state:'visible'});await settle();
    row.measurements.annotation={bar:await sample(bar),overlay:await sample(overlay),title:await sample(bar.locator(':scope > div').first()),actions:[]};
    for(const [name,l] of [['clear',clear],['export',exp],['exit',exit]]){
     const q=await sample(l);row.measurements.annotation.actions.push({name,...q});bounds(q,'annotation '+name);gate(q.hit,'annotation '+name+' blocked');
     candidate(q.h>=Math.max(44,land?38*u:44)-1,'annotation '+name+' height '+q.h);
     if(land)candidate(Math.abs(q.font-13*u)<1.5,'annotation '+name+' font '+q.font);
    }
    const canvas=await overlay.locator('.excalidraw canvas').first().boundingBox();
    row.measurements.annotation.canvas=canvas;gate(canvas&&canvas.width>100&&canvas.height>100,'annotation drawing area unusable');
    await shot('annotation');
    await clear.click();
    // Real export on reference-size desktop. Avoid 4K file churn.
    if(width===1024&&!touch){
     const downloadPromise=p.waitForEvent('download');await exp.click();const dl=await downloadPromise;
     const file=[model,theme,'annotated.png'].join('--');await dl.saveAs(path.join(out,file));const bytes=fs.readFileSync(path.join(out,file));
     gate(bytes.subarray(0,8).toString('hex')==='89504e470d0a1a0a','annotation export not PNG');row.export={file,sha256:sha(bytes),bytes:bytes.length,width:bytes.readUInt32BE(16),height:bytes.readUInt32BE(20)};
     gate(row.export.width>0&&row.export.height>0,'annotation export dimensions');
    }
    await exit.click();await overlay.waitFor({state:'hidden'});await shot('annotation-closed');
   }
  }catch(e){row.errors.push(String(e));}
  finally{await ctx.close();}
  console.log(phase,model,width,height,touch,theme,row.issues.length+row.errors.length+row.external.length?JSON.stringify({issues:row.issues,errors:row.errors,external:row.external}):'PASS');
  fs.writeFileSync(path.join(out,'report.json'),JSON.stringify({phase,product,entry,source:process.env.GITHUB_SHA,rows,errors},null,2)+'\n');
 }
}catch(e){errors.push(String(e));}
finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));const status=errors.length||rows.length!==cases.length||rows.some(r=>r.issues.length||r.errors.length||r.external.length)?'FAIL':'PASS';fs.writeFileSync(path.join(out,'report.json'),JSON.stringify({phase,product,entry,source:process.env.GITHUB_SHA,status,rows,errors},null,2)+'\n');if(status!=='PASS')process.exitCode=1;}
