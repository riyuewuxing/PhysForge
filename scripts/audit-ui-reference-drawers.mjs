// Measure actual secondary drawers, not guessed reference pixels. No BYOK,
// asset mutation, export/download or permission dialogs. Actual open/tab/close.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const entry=process.env.PF_SHELL_EXPECTED_ENTRY,source=process.env.GITHUB_SHA;
const strict=process.env.PF_UI_DRAWER_GATE==='candidate';
assert.ok(entry&&source);
const out='artifacts/ui-reference-t01-drawers';fs.mkdirSync(out,{recursive:true});
const surfaces=[
 {id:'export-studio-drawer',trigger:'btn-export-studio',close:'关闭导出工坊',tabs:['tab-export-svg','tab-export-tikz','tab-export-media']},
 {id:'analysis-lab-drawer',trigger:'btn-analysis-lab-menu',close:'关闭数据分析实验室',tabs:['tab-lab-phase','tab-lab-csv','tab-lab-fft','tab-lab-sweep','tab-lab-saved']},
 {id:'command-palette-modal',trigger:'btn-command-palette-menu',close:'关闭搜索面板',tabs:[]},
 {id:'teaching-pack-drawer',trigger:'btn-teaching-pack-menu',close:'关闭教研面板',tabs:[]},
 {id:'ai-copilot-drawer',trigger:'btn-ai-copilot-menu',close:'关闭 AI 建模抽屉',tabs:[]}
];
const report={source,entry,strict,product:process.env.PF_UI_PRODUCT,scope:'ACTUAL_DRAWER_AUDIT_NOT_GOLD_SIGNOFF',rows:[],errors:[]};
const sha=b=>createHash('sha256').update(b).digest('hex');
const {server,origin}=await startDistServer(),browser=await launchBrowser();
try{
 for(const [width,height] of [[1024,571],[1733,864],[3840,2160]])for(const theme of ['chalkboard','projector'])for(const surface of surfaces){
  const row={id:surface.id,width,height,theme,measurements:[],screenshots:[],issues:[],errors:[],external:[]};report.rows.push(row);
  const ctx=await browser.newContext({viewport:{width,height},locale:'zh-CN',deviceScaleFactor:1,serviceWorkers:'block'}),p=await ctx.newPage();
  p.setDefaultTimeout(15000);
  p.on('pageerror',e=>row.errors.push(e.message));
  p.on('request',r=>{if(/^https?:/.test(r.url())&&new URL(r.url()).origin!==new URL(origin).origin)row.external.push(r.url());});
  p.on('response',r=>{if(r.status()>=400)row.errors.push(r.status()+' '+r.url());});
  const settle=()=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
  const u=Math.min(width/1024,height/571),hit=Math.max(44,38*u);
  try{
   await p.goto(origin+'/PhysForge/?model=em-induction-double-rod&preset=single-rod-battery-drive',{waitUntil:'domcontentloaded'});
   await p.waitForFunction(()=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId==='em-induction-double-rod');
   await p.getByTestId('preset-select').waitFor({state:'visible'});
   if(await p.locator('html').getAttribute('data-theme')!==theme){
    await p.getByTestId('btn-tools-menu').click();
    await p.getByTestId('btn-theme').click();
    await p.waitForFunction(t=>document.documentElement.dataset.theme===t,theme);
   }
   const actual=await p.evaluate(()=>[...document.scripts].map(e=>e.src).find(s=>/\/assets\/index-[^/]+\.js$/.test(s)));
   assert.equal(new URL(actual).pathname,entry);
   const tools=p.getByTestId('btn-tools-menu'),menu=p.getByTestId('tools-menu');
   if(surface.trigger.endsWith('-menu')){if(!await menu.isVisible())await tools.click();}
   else if(await menu.isVisible())await tools.click();
   const trigger=p.getByTestId(surface.trigger);await trigger.scrollIntoViewIfNeeded();await trigger.click();
   const root=p.getByTestId(surface.id);await root.waitFor({state:'visible'});
   const shell=surface.id==='teaching-pack-drawer'?root:root.locator('.pf-sec-modal-shell,.pf-sec-palette-shell,.pf-sec-drawer-shell').first();
   await shell.waitFor({state:'visible'});
   const close=root.getByRole('button',{name:surface.close,exact:true});
   if(surface.id==='ai-copilot-drawer')assert.equal(await root.getByTestId('byok-enabled').isChecked(),false,'do not test online AI');
   const measure=async tag=>{
    await settle();
    const m=await shell.evaluate(e=>{
     const box=n=>{const r=n.getBoundingClientRect(),c=getComputedStyle(n);return {x:r.x,y:r.y,w:r.width,h:r.height,font:parseFloat(c.fontSize),color:c.color,background:c.backgroundColor,scrollWidth:n.scrollWidth,clientWidth:n.clientWidth,scrollHeight:n.scrollHeight,clientHeight:n.clientHeight}};
     const controls=[...e.querySelectorAll('button,input:not([type=hidden]),select,textarea')].filter(n=>n.checkVisibility({visibilityProperty:true,contentVisibilityAuto:true})).map(n=>({id:n.dataset.testid??n.getAttribute('aria-label')??n.textContent?.trim().slice(0,65)??n.tagName,tag:n.tagName,scaled:n.matches('.pf-sec-btn,.pf-sec-tab,.pf-sec-btn-primary,.pf-sec-btn-cyan,.pf-sec-btn-amber,.pf-sec-btn-danger,.pf-sec-input,.pf-sec-select,[data-testid="command-palette-input"]'),disabled:n.matches(':disabled'),...box(n)}));
     const header=e.querySelector('.pf-sec-header'),title=e.querySelector('.pf-sec-title');
     return {shell:box(e),header:header?box(header):null,title:title?box(title):null,controls};
    });
    m.tag=tag;m.smallControls=m.controls.filter(c=>!c.disabled&&c.h>0&&c.h<hit-1).map(c=>({id:c.id,h:c.h,font:c.font}));
    m.smallScaledControls=m.controls.filter(c=>c.scaled&&!c.disabled&&c.h>0&&c.h<hit-1).map(c=>({id:c.id,h:c.h,font:c.font}));
    if(strict&&m.smallScaledControls.length)row.issues.push(tag+': undersized scaled actions '+JSON.stringify(m.smallScaledControls));
    const b=m.shell;
    if(b.x<-1||b.y<-1||b.x+b.w>width+1||b.y+b.h>height+1)row.issues.push(tag+': shell outside viewport');
    if(b.scrollWidth>b.clientWidth+2)row.issues.push(tag+': shell horizontal overflow '+b.scrollWidth+'/'+b.clientWidth);
    if(m.header&&m.header.scrollWidth>m.header.clientWidth+2)row.issues.push(tag+': header horizontal overflow');
    // Ensure actual close and tab controls are reachable, not only DOM-present.
    for(const loc of [close,...surface.tabs.map(id=>root.getByTestId(id))]){
     if(!await loc.isVisible()||!await loc.isEnabled())continue;
     await loc.scrollIntoViewIfNeeded();
     const h=await loc.evaluate(e=>{const b=e.getBoundingClientRect(),n=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2);return {id:e.dataset.testid??e.getAttribute('aria-label'),hit:n===e||e.contains(n),h:b.height,w:b.width}});
     if(!h.hit)row.issues.push(tag+': blocked '+h.id);
    }
    row.measurements.push(m);
    const file=surface.id+'-'+width+'x'+height+'-'+theme+'-'+tag+'.png';
    const png=await p.screenshot({path:path.join(out,file)});row.screenshots.push({file,sha256:sha(png)});
   };
   await measure('initial');
   for(const id of surface.tabs.slice(1)){await root.getByTestId(id).click();await measure(id);}
   if(surface.id==='command-palette-modal'){const input=root.getByTestId('command-palette-input');await input.fill('电磁');await settle();await measure('query');}
   await close.click();await root.waitFor({state:'hidden'});
  }catch(e){row.errors.push(String(e));try{const file=surface.id+'-'+width+'x'+height+'-'+theme+'-failure.png';const png=await p.screenshot({path:path.join(out,file)});row.screenshots.push({file,sha256:sha(png)})}catch{}}
  finally{await ctx.close();}
  console.log(surface.id,width,height,theme,'issues',row.issues.length,'errors',row.errors.length,'small controls',row.measurements.reduce((s,m)=>s+m.smallControls.length,0));
  fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
 }
}catch(e){report.errors.push(String(e));}
finally{await browser.close();await new Promise(r=>server.close(r));report.status=report.errors.length||report.rows.length!==30||report.rows.some(r=>r.errors.length||r.external.length||r.issues.length)?'FAIL':strict?'PASS':'CAPTURED';fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');if(report.status==='FAIL')process.exitCode=1;}
