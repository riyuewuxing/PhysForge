import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {startDistServer,launchBrowser} from './visual-audit.mjs';

// Shared-host title-only evidence. The original model geometry, physics and
// strict A-G receipts are separate gates. Never infer them from this report.
const cases=[
 ['C01','comp-rigid-rolling-slip','solid-sphere-slip-to-roll',true],
 ['C01','comp-rigid-rolling-slip','four-rigid-bodies-incline-race',false],
 ['X02','exp-electrical-error-lab','caliper-micrometer-drill',true],
 ['X02','exp-electrical-error-lab','emf-voltmeter-across-source',false],
 ['C03','comp-relativity-quantum-tunneling','tdse-sub-barrier-tunneling',true],
 ['C03','comp-relativity-quantum-tunneling','minkowski-lorentz-twins',false],
 ['E02','em-capacitor-millikan','closed-switch-const-u',true],
 ['E02','em-capacitor-millikan','capacitor-reference-double-gap',false],
 ['M03','mech-constrained-velocity','boat-dock-winch',true],
 ['M03','mech-constrained-velocity','wedge-vertical-rod',false],
 ['N03','modern-nuclear-recoil-decay','half-life-mc-ensemble',true],
 ['S02','stse-em-devices-suite','cyclotron-classic-vs-rel',true],
 ['M11','mech-shm-resonance','small-angle-pendulum-reference',true],
 ['E07','em-ac-generator-rms',null,true],
 ['E08','em-transformer-grid',null,true]
];
const out=path.resolve('artifacts/c011-t01-shared-title');
fs.mkdirSync(out,{recursive:true});
const sha=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
if(process.env.GITHUB_SHA)assert.equal(sha,process.env.GITHUB_SHA);
const hash=b=>createHash('sha256').update(b).digest('hex');
const dist='apps/web/dist';
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
 const p=path.join(d,e.name);return e.isDirectory()?walk(p):[[path.relative(dist,p),hash(fs.readFileSync(p))]];
});
const report={source:sha,run:process.env.GITHUB_RUN_ID??null,distSha256:hash(JSON.stringify(walk(dist))),indexSha256:hash(fs.readFileSync(dist+'/index.html')),rows:[],errors:[],storyUnavailable:[],status:'RUNNING'};
const save=()=>fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));
const settle=page=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const viewports=[
 {tag:'phone-dark',width:390,height:844,dpr:2,theme:'chalkboard',all:true},
 {tag:'phone-projector',width:390,height:844,dpr:2,theme:'projector',all:false},
 {tag:'desktop-dark',width:1920,height:1080,dpr:1,theme:'chalkboard',all:false}
];
const directTexts=new Map(),storyTexts=new Map();
let browser,server;
async function capture(page,row,viewport) {
 await settle(page);
 await page.getByTestId('fullscreen-title').waitFor({state:'visible'});
 const data=await page.evaluate(()=>{
  const root=document.querySelector('[data-testid="fullscreen-title"]');
  const rect=e=>{const r=e.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height};};
  const read=e=>{
   const range=document.createRange();range.selectNodeContents(e);
   const css=getComputedStyle(e);
   return {text:e.textContent,box:rect(e),fontSize:parseFloat(css.fontSize),whiteSpace:css.whiteSpace,overflowX:css.overflowX,
    clientWidth:e.clientWidth,scrollWidth:e.scrollWidth,clientHeight:e.clientHeight,scrollHeight:e.scrollHeight,
    lines:[...range.getClientRects()].map(r=>({left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height})).filter(r=>r.width>0&&r.height>0)};
  };
  const optional=id=>{const e=document.querySelector('[data-testid="'+id+'"]');return e?rect(e):null;};
  return {title:read(root.firstElementChild),caption:read(root.lastElementChild),formula:optional('fullscreen-formula'),controls:optional('fullscreen-controls'),canvas:optional('stage-canvas-box'),storyHud:optional('story-hud'),viewport:{width:innerWidth,height:innerHeight},mode:document.querySelector('[data-testid="app-shell"]').dataset.appMode};
 });
 row.measure=data;
 const file=row.code+'_'+row.preset+'_'+viewport.tag+'_'+row.mode+'.png';
 const bytes=await page.screenshot({path:path.join(out,file),animations:'disabled'});
 row.screenshot={file,sha256:hash(bytes)};
 const isPortrait=viewport.width<viewport.height;
 assert.equal(data.mode,row.mode==='story'?'story':'stage','wrong actual mode');
 assert.ok(data.canvas&&data.canvas.width>0&&data.canvas.height>0,'no visible stage canvas');
 assert.ok(data.title.text?.trim()&&data.caption.text?.trim(),'title or caption missing');
 if(isPortrait){
  assert.equal(data.title.whiteSpace,'normal','portrait title must wrap');
  assert.ok(data.title.fontSize>=24,'portrait title reduced');
  for(const item of [data.title,data.caption]){
   assert.ok(item.lines.length>0,'missing visible text geometry');
   assert.ok(item.scrollWidth<=item.clientWidth+1&&item.scrollHeight<=item.clientHeight+1,'clipped title/caption '+JSON.stringify(item));
   for(const line of item.lines){
    assert.ok(line.left>=item.box.left-1&&line.right<=item.box.right+1&&line.top>=-1&&line.bottom<=data.viewport.height+1&&line.right<=data.viewport.width+1,'line outside visible title lane '+JSON.stringify(line));
    for(const [label,obstacle] of [['formula',data.formula],['controls',data.controls],['story HUD',data.storyHud]]){
     if(obstacle)assert.ok(line.right<=obstacle.left-1||line.left>=obstacle.right+1||line.bottom<=obstacle.top-1||line.top>=obstacle.bottom+1,'title/caption overlaps '+label+' '+JSON.stringify({line,obstacle}));
    }
   }
  }
 }
 const map=row.mode==='story'?storyTexts:directTexts,key=row.model+'|'+row.preset;
 if(map.has(key))assert.equal(data.title.text,map.get(key),'title content changed across theme/viewport');
 else map.set(key,data.title.text);
}
try {
 browser=await launchBrowser();report.browser=browser.version();
 const served=await startDistServer();server=served.server;
 for(const viewport of viewports){
  for(const [code,model,preferred,representative] of cases){
   if(!viewport.all&&!representative)continue;
   const ctx=await browser.newContext({viewport:{width:viewport.width,height:viewport.height},deviceScaleFactor:viewport.dpr,serviceWorkers:'block',locale:'zh-CN'});
   const page=await ctx.newPage();page.setDefaultTimeout(12000);
   const runtimeIssues=[];
   page.on('pageerror',e=>runtimeIssues.push('pageerror:'+e.message));
   page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(served.origin+'/'))runtimeIssues.push('external:'+r.url());});
   let preset=preferred??'first-stock';
   const add=async mode=>{
    const row={code,model,preset,viewport:viewport.tag,theme:viewport.theme,mode,issues:[]};
    report.rows.push(row);
    try{await capture(page,row,viewport);}catch(e){row.issues.push(String(e));}
    row.issues.push(...runtimeIssues);save();
    console.log('TITLE_ROW',JSON.stringify({code,preset,mode,viewport:viewport.tag,issues:row.issues}));
   };
   try{
    const url=new URL('/PhysForge/',served.origin);url.searchParams.set('model',model);
    await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:18000});
    await page.waitForFunction(id=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===id,model);
    if(await page.locator('html').getAttribute('data-theme')!==viewport.theme){
     await page.getByTestId('btn-tools-menu').click();await page.getByTestId('btn-theme').click();
     await page.waitForFunction(t=>document.documentElement.dataset.theme===t,viewport.theme);
     if(await page.getByTestId('tools-menu').isVisible())await page.getByTestId('btn-tools-menu').click();
    }
    const select=page.getByTestId('preset-select');
    if(!await select.isVisible()){await page.getByTestId('btn-tools-menu').click();await page.getByTestId('btn-tools-parameter-panel').click();}
    await select.waitFor({state:'visible'});
    if(!preferred){
     const values=await select.locator('option[value]:not([value=""])').evaluateAll(es=>es.map(e=>e.value));
     assert.ok(values.length,'stock preset inventory missing');preset=values[0];
    }
    await select.selectOption(preset);assert.equal(await select.inputValue(),preset);
    if(viewport.width<900&&await page.getByTestId('btn-close-parameter-panel').isVisible())await page.getByTestId('btn-close-parameter-panel').click();
    await page.getByTestId('btn-fullscreen-speech').click();
    await page.getByTestId('btn-exit-fullscreen-speech').waitFor({state:'visible'});
    await add('direct');
    if(representative){
     const toggle=page.getByTestId('btn-toggle-story');
     if(await toggle.isVisible()&&await toggle.isEnabled()){
      await toggle.click();await page.getByTestId('story-hud').waitFor({state:'visible'});
      await add('story');
      await toggle.click();await page.getByTestId('story-hud').waitFor({state:'detached'});
     }else report.storyUnavailable.push({code,model,preset,viewport:viewport.tag});
    }
    await page.getByTestId('btn-exit-fullscreen-speech').click();
   }catch(e){report.errors.push({code,model,preset,viewport:viewport.tag,error:String(e),runtimeIssues});}
   finally{await ctx.close();save();}
  }
 }
 const expectedDirect=viewports.reduce((n,v)=>n+cases.filter(c=>v.all||c[3]).length,0);
 assert.equal(report.rows.filter(r=>r.mode==='direct').length,expectedDirect,'direct row inventory mismatch');
 const expectedStory=viewports.length*cases.filter(c=>c[3]).length;
 assert.equal(report.rows.filter(r=>r.mode==='story').length+report.storyUnavailable.length,expectedStory,'story inventory mismatch');
}catch(e){report.errors.push(String(e));}
finally{
 if(browser)await browser.close();
 if(server)await new Promise(r=>server.close(r));
 report.status=report.errors.length||report.rows.some(r=>r.issues.length)?'FAIL':'PASS_SCOPED_TITLE_ONLY';
 save();
}
if(report.status!=='PASS_SCOPED_TITLE_ONLY')process.exitCode=1;
