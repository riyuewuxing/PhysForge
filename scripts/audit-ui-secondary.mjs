// U2 secondary UI: same viewport, actual browser, before/after artifacts.
// Baseline is descriptive; candidate is a strict gate. No mixed model or BYOK.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const phase=process.env.PF_UI_PHASE;
if(!['baseline','candidate'].includes(phase))throw Error('explicit audit phase required');
const strict=phase==='candidate';
const entry=process.env.PF_SHELL_EXPECTED_ENTRY;
if(!entry)throw Error('exact dist entry required');
const out=path.resolve('artifacts/ui-secondary-'+phase);
fs.mkdirSync(out,{recursive:true});
const sizes=[[1024,571],[1733,864],[3840,2160]];
const models=['builder-optics-ray','em-3d-magnetic-fields'];
const themes=['chalkboard','projector'];
const rows=[],errors=[];
let browser,server;
try{
 browser=await launchBrowser();
 const s=await startDistServer();server=s.server;
 for(const model of models)for(const [width,height] of sizes)for(const theme of themes){
  const row={model,width,height,theme,issues:[],measurements:{},screenshots:[]};rows.push(row);
  const u=Math.min(width/1024,height/571),hit=Math.max(44,38*u);
  const ctx=await browser.newContext({viewport:{width,height},locale:'zh-CN',deviceScaleFactor:1,serviceWorkers:'block'});
  try{
   const p=await ctx.newPage();p.setDefaultTimeout(15000);
   p.on('pageerror',e=>row.issues.push('pageerror '+e.message));
   const url=new URL(s.origin+'/PhysForge/');url.searchParams.set('model',model);
   await p.goto(url.toString(),{waitUntil:'domcontentloaded'});
   await p.waitForFunction(m=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===m,model);
   await p.getByTestId('preset-select').waitFor({state:'visible'});
   if(model==='em-3d-magnetic-fields')await p.locator('[data-testid="three-stage-container"] canvas').waitFor({state:'visible'});
   const tools=p.getByTestId('btn-tools-menu'),menu=p.getByTestId('tools-menu');
   if(await p.locator('html').getAttribute('data-theme')!==theme){
    if(!await menu.isVisible())await tools.click();
    await p.getByTestId('btn-theme').click();
    await p.waitForFunction(t=>document.documentElement.dataset.theme===t,theme);
   }
   if(!await menu.isVisible())await tools.click();
   await p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
   const actual=await p.evaluate(()=>[...document.scripts].map(e=>e.src).find(s=>/\/assets\/index-[^/]+\.js$/.test(s)));
   if(!actual||new URL(actual).pathname!==entry)throw Error('served entry mismatch '+actual);
   row.entry=actual;
   const sample=async l=>l.evaluate(e=>{
    const b=e.getBoundingClientRect(),c=getComputedStyle(e);
    const svg=e.querySelector('svg'),i=svg?.getBoundingClientRect();
    const n=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2);
    const text=e.querySelector(':scope > span');
    return {x:b.x,y:b.y,w:b.width,h:b.height,font:parseFloat(c.fontSize),padding:c.padding,gap:c.gap,color:c.color,background:c.backgroundColor,radius:c.borderRadius,scrollHeight:e.scrollHeight,clientHeight:e.clientHeight,scrollWidth:e.scrollWidth,clientWidth:e.clientWidth,icon:i?{w:i.width,h:i.height}:null,hit:n===e||e.contains(n),textOverflow:text?text.scrollWidth>text.clientWidth+2:false,disabled:e.matches(':disabled')};
   });
   const gate=(ok,message)=>{if(strict&&!ok)row.issues.push(message);};
   const near=(v,t,tol=1.5)=>Math.abs(v-t)<=tol;
   const bounds=(b,n)=>gate(b.x>=-1&&b.y>=-1&&b.x+b.w<=width+1&&b.y+b.h<=height+1,n+' outside viewport');
   const shot=async name=>{
    const file=model+'-'+width+'x'+height+'-'+theme+'-'+name+'.png';
    const b=await p.screenshot({path:path.join(out,file)});
    row.screenshots.push({file,sha256:createHash('sha256').update(b).digest('hex')});
   };
   const controls=async (loc,kind)=>{
    const results=[];
    for(let i=0;i<await loc.count();i++){
     const el=loc.nth(i);if(!await el.isVisible())continue;
     await el.scrollIntoViewIfNeeded();
     const b=await sample(el);
     const name=(await el.getAttribute('data-testid'))||(await el.getAttribute('aria-label'))||kind+'-'+i;
     results.push({name,...b});
     bounds(b,name);
     gate(b.h>=hit-1,name+' target height '+b.h+' < '+hit);
     gate(!b.textOverflow&&b.scrollWidth<=b.clientWidth+2,name+' horizontal overflow');
     gate(b.disabled||b.hit,name+' center blocked');
     gate(near(b.font,13*u),name+' font '+b.font);
     if(b.icon)gate(near(b.icon.w,17*u)&&near(b.icon.h,17*u),name+' icon not scaled');
    }
    return results;
   };
   const mb=await sample(menu),heading=await sample(menu.locator(':scope > div').first());
   row.measurements.menu={box:mb,heading,controls:[]};
   bounds(mb,'tools menu');
   gate(near(heading.font,16*u),'tools heading font');
   gate(near(mb.w,width*.36,3),'tools menu width changed');
   gate(mb.scrollWidth<=mb.clientWidth+2,'tools menu horizontal overflow');
   await shot('tools');
   row.measurements.menu.controls=await controls(menu.locator('button,select'),'tools');
   gate(row.measurements.menu.controls.length>=15,'tools inventory incomplete');
   // Real menu action, then close. Avoid state changes that alter model physics.
   await p.getByTestId('btn-tools-parameter-panel').scrollIntoViewIfNeeded();
   await p.getByTestId('btn-tools-parameter-panel').click();
   await menu.waitFor({state:'hidden'});
   const rail=p.getByTestId('rail-btn-parameters');
   if((await rail.getAttribute('aria-expanded'))!=='true')await rail.click();
   await p.getByTestId('preset-select').waitFor({state:'visible'});
   await p.getByTestId('rail-btn-catalog').click();
   const cat=p.getByTestId('left-catalog-sidebar');await cat.waitFor({state:'visible'});
   const cb=await sample(cat),ch=await sample(cat.locator(':scope > div:first-child > div > div:first-child')),cc=await sample(cat.locator(':scope > div:first-child > div > div:nth-child(2)'));
   row.measurements.catalog={box:cb,heading:ch,caption:cc};
   bounds(cb,'catalog');
   gate(near(cb.x,52*width/1024,2)&&near(cb.w,.32*width,3)&&near(cb.h,height,2),'catalog R19 bounds');
   gate(near(ch.font,16*u)&&near(cc.font,11*u),'catalog header typography');
   row.measurements.catalog.filters=await controls(cat.locator('input,select'),'catalog');
   const close=cat.getByRole('button',{name:'收起模型目录',exact:true});
   const closeBox=await sample(close);
   row.measurements.catalog.close=closeBox;
   gate(closeBox.h>=hit-1&&closeBox.w>=hit-1&&closeBox.hit,'catalog close target');
   const first=cat.locator('[data-testid^="model-card-"]').first();
   await first.scrollIntoViewIfNeeded();
   row.measurements.catalog.firstCard=await sample(first);
   gate(row.measurements.catalog.firstCard.hit,'first model card blocked');
   const list=cat.locator(':scope > div:nth-child(3)');
   const last=cat.locator('[data-testid^="model-card-"]').last();
   await last.scrollIntoViewIfNeeded();
   row.measurements.catalog.lastCard=await sample(last);
   gate(row.measurements.catalog.lastCard.hit,'last model card not reachable');
   await list.evaluate(e=>{e.scrollTop=0});
   await shot('catalog');
   await close.click();await cat.waitFor({state:'hidden'});
   await p.getByTestId('btn-rail-settings').click();
   const themeBtn=p.getByTestId('btn-rail-theme'),settings=themeBtn.locator('..');
   await themeBtn.waitFor({state:'visible'});
   const sb=await sample(settings);
   row.measurements.settings={box:sb,controls:[]};
   bounds(sb,'settings');
   row.measurements.settings.controls=await controls(settings.locator('button'),'settings');
   gate(row.measurements.settings.controls.length===2,'settings inventory');
   await shot('settings');
   await themeBtn.click();
   await settings.waitFor({state:'hidden'});
   await p.waitForFunction(t=>document.documentElement.dataset.theme!==t,theme);
  }catch(e){row.issues.push(String(e));}
  finally{await ctx.close();}
  console.log(phase,model,width,height,theme,row.issues.length?row.issues.join('; '):'PASS');
 }
}catch(e){errors.push(String(e));}
finally{
 if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));
 const status=errors.length||rows.length!==12||rows.some(r=>r.issues.length||r.screenshots.length!==3)?'FAIL':'PASS';
 fs.writeFileSync(path.join(out,'report.json'),JSON.stringify({phase,source:process.env.GITHUB_SHA,entry,status,rows,errors},null,2)+'\n');
 console.log(phase,status,rows.filter(r=>!r.issues.length&&r.screenshots.length===3).length+'/'+rows.length);
 if(status!=='PASS')process.exitCode=1;
}
