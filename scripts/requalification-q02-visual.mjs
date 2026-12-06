import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {auditE05Wireframe,auditE06Eddy,launchBrowser,selectPreset,startDistServer} from './visual-audit.mjs';

const dist='apps/web/dist',out='artifacts/requalification-q02-visual';
const digest=b=>createHash('sha256').update(b).digest('hex');
const git=args=>execFileSync('git',args,{encoding:'utf8'}).trim();
const source=git(['rev-parse','HEAD']),build=JSON.parse(fs.readFileSync(dist+'/t02-build-provenance.json','utf8'));
const walk=p=>fs.readdirSync(p,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
  const f=path.join(p,e.name);return e.isDirectory()?walk(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),digest(fs.readFileSync(f))]];
});
assert.equal(build.distSha256,digest(JSON.stringify(walk(dist))));
assert.equal(build.indexSha256,digest(fs.readFileSync(dist+'/index.html')));
assert.equal(git(['merge-base',process.env.PHYSFORGE_PRODUCT_SHA,source]),process.env.PHYSFORGE_PRODUCT_SHA);
assert.ok(git(['diff','--name-only',process.env.PHYSFORGE_PRODUCT_SHA,source]).split('\n').filter(Boolean).every(s=>/^(LUNA_RUN_STATE_Q02\.json$|scripts\/|docs\/|\.github\/workflows\/|simulations\/em-(?:wireframe-rotation|eddy-vortex-field)\/q02-final\.test\.ts$|simulations\/em-wireframe-rotation\/plugin\.ts$)/.test(s)));
assert.equal(build.source,source);
fs.mkdirSync(out,{recursive:true});fs.mkdirSync('artifacts/ui-audit',{recursive:true});
const assigned={
  'em-eddy-vortex-field':['betatron-vortex-acceleration','eddy-solid-vs-slotted-pendulum','outer-region-1overr-decay','vortex-negative-charge','vortex-neutral-crossing','vortex-zero-ramp','eddy-zero-damping'],
  'em-wireframe-rotation':['dual-opposite-field-2x-emf','triangle-loop-linear-emf','rotating-rod-cutting','faraday-copper-disk','wireframe-offgrid-flux','disk-driven-power','disk-reverse-drive','circle-gradient-flux']
};
const pending=new Set(['outer-region-1overr-decay','vortex-neutral-crossing','dual-opposite-field-2x-emf','circle-gradient-flux']);
const {server,origin}=await startDistServer();
const errors=[],external=[],photos={},layouts={},auditReports={},controlCycles={};
let browser,phoneContext;
try{
  browser=await launchBrowser();
  const context=await browser.newContext({viewport:{width:1024,height:571},locale:'zh-CN',serviceWorkers:'block'});
  const page=await context.newPage();
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))external.push(r.url());});
  auditReports.E05=await auditE05Wireframe(page,origin);
  auditReports.E06=await auditE06Eddy(page,origin);
  const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
  const save=async(name,extra={})=>{
    const file=out+'/'+name+'.png',data=await page.screenshot({path:file,fullPage:true});
    assert.ok(data.length>5000,name+' screenshot too small');
    const metrics=await page.evaluate(()=>{
      const rect=s=>{const e=document.querySelector(s);if(!e)return null;const r=e.getBoundingClientRect();return {left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height};};
      const c=document.querySelector('[data-testid="simulation-canvas"]'),r=c?.getBoundingClientRect();
      const bg=getComputedStyle(document.documentElement).getPropertyValue('--pf-bg').trim();
      return {viewport:{width:innerWidth,height:innerHeight,dpr:devicePixelRatio,scrollWidth:document.documentElement.scrollWidth,scrollHeight:document.documentElement.scrollHeight},
        canvas:r?{left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height,backingWidth:c.width,backingHeight:c.height}:null,
        topbar:rect('[data-testid="topbar"]'),panel:rect('[data-testid="right-control-panel"]'),rail:rect('[data-testid="left-catalog-rail"]'),
        themeToken:bg,model:document.querySelector('[data-testid="app-shell"]')?.dataset.modelId,preset:document.querySelector('[data-testid="preset-select"]')?.value};
    });
    if(!metrics.canvas||metrics.canvas.width<=0||metrics.canvas.height<=0)throw Error('missing actual canvas '+name);
    layouts[name]={...metrics,...extra};
    photos[name]={sha256:digest(data),bytes:data.length};
  };
  const checkPreset=async(model,id)=>{
    await selectPreset(page,id,true);
    await page.waitForFunction(([id,model])=>{
      const sel=document.querySelector('[data-testid="preset-select"]'),c=document.querySelector('[data-testid="simulation-canvas"]');
      const key=model==='em-eddy-vortex-field'?'eddyRendered':'wireRendered';
      const s=JSON.parse(c?.dataset[key]||'null');
      return sel?.value===id&&s?.t===0;
    },[id,model],{timeout:10000});
    await settle();
  };
  const checkStepAndReset=async(model,id)=>{
    const key=model==='em-eddy-vortex-field'?'eddyRendered':'wireRendered';
    const read=()=>page.evaluate(key=>JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset[key]||'null'),key);
    const initial=await read();
    if(!initial||initial.t!==0)throw Error('step/reset starts from nonzero preset state '+model+'/'+id);
    const step=page.getByTestId('btn-step'),reset=page.getByTestId('btn-reset');
    if(!(await step.isVisible())||await step.isDisabled()||!(await reset.isVisible()))throw Error('single-step/reset control unavailable '+model+'/'+id);
    await step.click();
    await page.waitForFunction(([id,key])=>{
      const state=JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset[key]||'null');
      return state&&state.t>0&&state.t<0.1&&document.querySelector('[data-testid="preset-select"]')?.value===id;
    },[id,key],{timeout:5000});
    const stepped=await read();
    await reset.click();
    await page.waitForFunction(([id,key])=>{
      const state=JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset[key]||'null');
      return state?.t===0&&document.querySelector('[data-testid="preset-select"]')?.value===id;
    },[id,key],{timeout:5000});
    const restored=await read();
    if(JSON.stringify(restored)!==JSON.stringify(initial))throw Error('reset failed to restore exact initial rendered state '+model+'/'+id);
    return {preset:id,initialT:initial.t,stepT:stepped.t,resetT:restored.t,restoredExactState:true};
  };
  const toggleTheme=async()=>{
    const menu=page.getByTestId('tools-menu');
    if(!(await menu.isVisible())){
      await page.getByTestId('btn-tools-menu').click();
      await menu.waitFor({state:'visible'});
    }
    await page.getByTestId('btn-theme').click();
    await settle();
  };
  const checkTheme=async()=>{
    const before=await page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--pf-bg').trim());
    await toggleTheme();
    const after=await page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--pf-bg').trim());
    if(!before||!after||before===after)throw Error('theme toggle did not change rendered theme '+before+'/'+after);
    return {before,after};
  };
  for(const [model,ids] of Object.entries(assigned)){
    await page.setViewportSize({width:1024,height:571});
    await page.goto(origin+'/PhysForge/?model='+model,{waitUntil:'networkidle'});
    await page.waitForFunction(model=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===model,model);
    for(const id of ids){
      await checkPreset(model,id);
      controlCycles[model+'--'+id]=await checkStepAndReset(model,id);
      const a=await page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--pf-bg').trim());
      await save(model+'--'+id+'--1024x571--theme-a',{model,preset:id,themeToken:a});
      const pair=await checkTheme();
      await save(model+'--'+id+'--1024x571--theme-b',{model,preset:id,themeTokens:pair});
      await toggleTheme();
    }
  }
  // Mobile touch viewport at DPR 2: every assigned preset gets a real standalone render.
  phoneContext=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,locale:'zh-CN',serviceWorkers:'block'});
  const phone=await phoneContext.newPage();
  phone.on('pageerror',e=>errors.push('phone:'+e.message));
  phone.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))external.push('phone:'+r.url());});
  for(const [model,ids] of Object.entries(assigned)){
    await phone.goto(origin+'/PhysForge/?model='+model,{waitUntil:'networkidle'});
    await phone.waitForFunction(model=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===model,model);
    const phonePicker=phone.getByTestId('preset-select');
    if(await phonePicker.count()===0){
      await phone.getByTestId('btn-tools-menu').click();
      await phone.getByTestId('tools-menu').waitFor({state:'visible'});
      await phone.getByTestId('btn-tools-parameter-panel').click();
      await phonePicker.waitFor({state:'visible',timeout:10000});
    }
    for(const id of ids){
      await phone.waitForFunction(id=>[...document.querySelectorAll('[data-testid="preset-select"] option')].some(o=>o.value===id),id,{timeout:10000});
      await selectPreset(phone,id,true);
      await phone.waitForFunction(([id,model])=>{
        const sel=document.querySelector('[data-testid="preset-select"]'),c=document.querySelector('[data-testid="simulation-canvas"]');
        const s=JSON.parse(c?.dataset[model==='em-eddy-vortex-field'?'eddyRendered':'wireRendered']||'null');
        return sel?.value===id&&s?.t===0;
      },[id,model],{timeout:10000});
      await phone.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
      const file=out+'/'+model+'--'+id+'--390x844-dpr2.png',data=await phone.screenshot({path:file,fullPage:true});
      assert.ok(data.length>5000,'phone screenshot '+id);
      const m=await phone.evaluate(()=>{const c=document.querySelector('[data-testid="simulation-canvas"]'),r=c?.getBoundingClientRect();return {viewport:{width:innerWidth,height:innerHeight,dpr:devicePixelRatio},canvas:r?{left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height}:null,themeToken:getComputedStyle(document.documentElement).getPropertyValue('--pf-bg').trim()};});
      if(m.viewport.dpr!==2)throw Error('mobile DPR not 2');
      layouts[model+'--'+id+'--390x844-dpr2']={...m,model,preset:id};
      photos[model+'--'+id+'--390x844-dpr2']={sha256:digest(data),bytes:data.length};
    }
  }
  // Full-classroom captures for all four timeline-gap presets at 1920x1080.
  await page.setViewportSize({width:1920,height:1080});
  for(const [model,ids] of Object.entries(assigned)){
    await page.goto(origin+'/PhysForge/?model='+model,{waitUntil:'networkidle'});
    await page.waitForFunction(model=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===model,model);
    for(const id of ids.filter(v=>pending.has(v))){
      await checkPreset(model,id);
      const theme=await page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--pf-bg').trim());
      await page.getByTestId('btn-fullscreen-speech').click();
      await page.getByTestId('fullscreen-controls').waitFor({state:'visible'});
      await settle();
      const n=model+'--'+id+'--1920x1080--classroom';
      const data=await page.screenshot({path:out+'/'+n+'.png',fullPage:true});
      assert.ok(data.length>5000,n);
      photos[n]={sha256:digest(data),bytes:data.length};
      const m=await page.evaluate(()=>{const c=document.querySelector('[data-testid="simulation-canvas"]'),r=c?.getBoundingClientRect();return {viewport:{width:innerWidth,height:innerHeight,dpr:devicePixelRatio},canvas:r?{left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height}:null,model:document.querySelector('[data-testid="app-shell"]')?.dataset.modelId,fullscreen:!!document.querySelector('[data-testid="fullscreen-controls"]')};});
      layouts[n]={...m,preset:id,themeToken:theme};
      if(!m.fullscreen||!m.canvas||m.canvas.width<=0||m.canvas.height<=0)throw Error('classroom screenshot failed '+n);
      await page.getByTestId('btn-exit-fullscreen-speech').click();await settle();
    }
  }
  // The four formerly missing time-series presets receive explicit 2560p/4K
  // workbench views in both live themes; 1024p and DPR2 phone covers all 15.
  for(const size of [{width:2560,height:1440},{width:3840,height:2160}]){
    await page.setViewportSize(size);
    for(const [model,ids] of Object.entries(assigned)){
      await page.goto(origin+'/PhysForge/?model='+model,{waitUntil:'networkidle'});
      await page.waitForFunction(model=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===model,model);
      for(const id of ids.filter(v=>pending.has(v))){
        await checkPreset(model,id);
        const base=model+'--'+id+'--'+size.width+'x'+size.height;
        await save(base+'--theme-a',{model,preset:id});
        const pair=await checkTheme();
        await save(base+'--theme-b',{model,preset:id,themeTokens:pair});
        await toggleTheme();
      }
    }
  }
  assert.equal(Object.keys(layouts).filter(k=>k.includes('1024x571')).length,30);
  assert.equal(Object.keys(layouts).filter(k=>k.includes('390x844')).length,15);
  assert.equal(Object.keys(layouts).filter(k=>k.includes('classroom')).length,4);
  assert.equal(Object.keys(layouts).filter(k=>k.includes('2560x1440')).length,8);
  assert.equal(Object.keys(layouts).filter(k=>k.includes('3840x2160')).length,8);
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  fs.writeFileSync(out+'/report.json',JSON.stringify({source,build,browser:browser.version(),assigned,controlCycles,photos,layouts,auditReports,errors,external},null,2)+'\n');
  await phoneContext.close();phoneContext=null;await context.close();
}finally{
  await phoneContext?.close();await browser?.close();
  await new Promise(resolve=>server.close(resolve));
}
