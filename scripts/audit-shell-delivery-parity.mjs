// P0 delivery parity: test actual served CSS and interactive geometry.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const external=process.env.PF_SHELL_URL, expected=process.env.PF_SHELL_EXPECTED_ENTRY;
const baseline=process.env.PF_SHELL_LIVE_BASELINE==='1';
const out=path.resolve(process.env.PF_SHELL_OUT||'artifacts/shell-delivery-parity');
fs.mkdirSync(out,{recursive:true});
const sha=b=>createHash('sha256').update(b).digest('hex');
const report={target:external||'isolated dist',rows:[],errors:[],expected};
const sizes=baseline?[[1729,863],[1733,864]]:[[1024,571],[1729,863],[1733,864],[1920,1080],[2560,1440],[3840,2160]];
const models=baseline?['builder-optics-ray','wave-vibration-coupling']:['builder-optics-ray','wave-vibration-coupling','em-induction-double-rod'];
const ratios={'left-catalog-rail':52/1024,'right-control-panel':200/1024,'topbar-transport':208/1024,'stage-tool-dock':176/1024,'floating-scope-dock':369/1024};
let browser,server;
try{
 browser=await launchBrowser();
 const origin=external||await(async()=>{const s=await startDistServer();server=s.server;return s.origin+'/PhysForge/';})();
 for(const model of models)for(const [width,height] of sizes){
  const row={model,width,height,issues:[]};report.rows.push(row);
  const ctx=await browser.newContext({viewport:{width,height},locale:'zh-CN',deviceScaleFactor:1,serviceWorkers:'block'});
  try{
   const p=await ctx.newPage();p.setDefaultTimeout(15000);
   p.on('pageerror',e=>row.issues.push('pageerror: '+e.message));
   const url=new URL(origin);url.searchParams.set('model',model);
   await p.goto(url.toString(),{waitUntil:'domcontentloaded'});
   await p.waitForFunction(m=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===m,model);
   await p.getByTestId('preset-select').waitFor({state:'visible'});
   await p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
   row.geometry=await p.evaluate(ids=>{
    const g=id=>{const e=document.querySelector('[data-testid="'+id+'"]');if(!e)return null;const r=e.getBoundingClientRect();if(!r.width||!r.height)return null;return {x:r.x,y:r.y,w:r.width,h:r.height,ratio:r.width/innerWidth,font:getComputedStyle(e).fontSize};};
    const shell=document.querySelector('[data-testid="app-shell"]');
    return {boxes:Object.fromEntries(ids.map(id=>[id,g(id)])),entry:[...document.scripts].map(e=>e.src).find(s=>/\/assets\/index-[^/]+\.js$/.test(s)),css:[...document.querySelectorAll('link[rel="stylesheet"]')].map(e=>e.href),unit:getComputedStyle(shell).getPropertyValue('--pf-ref-unit').trim()};
   },Object.keys(ratios));
   const {boxes,entry,unit}=row.geometry;
   if(!unit)row.issues.push('served reference scale missing');
   if(expected&&(!entry||new URL(entry).pathname!==expected))row.issues.push('served entry mismatch');
   for(const [id,r] of Object.entries(ratios)){
    const b=boxes[id];if(id==='floating-scope-dock'&&model==='builder-optics-ray'&&!b)continue;
    if(!b){row.issues.push(id+' missing');continue;}
    if(Math.abs(b.ratio-r)>.003)row.issues.push(id+' ratio '+b.ratio+' expected '+r);
    if(b.x<-2||b.y<-2||b.x+b.w>width+2||b.y+b.h>height+2)row.issues.push(id+' clipped');
   }
   const u=Math.min(width/1024,height/571),dock=boxes['stage-tool-dock'];
   if(dock&&Math.abs(dock.h-68*u)>3)row.issues.push('dock height '+dock.h+' expected '+68*u);
   if(boxes['left-catalog-rail']&&Math.abs(boxes['left-catalog-rail'].y)>2)row.issues.push('rail top');
   const overlap=(a,b)=>a&&b&&Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x)>2&&Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y)>2;
   if(overlap(dock,boxes['floating-scope-dock']))row.issues.push('dock overlaps scope');
   if(overlap(boxes['right-control-panel'],boxes['floating-scope-dock']))row.issues.push('scope overlaps inspector');
   const capture=async suffix=>{const file=model+'-'+width+'x'+height+suffix+'.png';return {file,sha256:sha(await p.screenshot({path:path.join(out,file)}))};};
   row.screenshot=await capture('');
   if(!baseline&&dock){
    for(const id of ['btn-tool-ruler','btn-tool-protractor','btn-reset-view']){
     const c=p.getByTestId(id);const hit=await c.evaluate(e=>{const r=e.getBoundingClientRect(),n=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return {h:r.height,hit:n===e||e.contains(n)};});
     if(!hit.hit||hit.h<48*u-2)row.issues.push(id+' undersized or blocked');
     await c.click();
    }
    await p.getByTestId('rail-btn-catalog').click();
    const sidebar=p.getByTestId('left-catalog-sidebar');await sidebar.waitFor({state:'visible'});
    await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    row.catalog=await sidebar.evaluate(e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height};});
    if(Math.abs(row.catalog.x-52*width/1024)>2||Math.abs(row.catalog.y)>2||Math.abs(row.catalog.h-height)>2||Math.abs(row.catalog.w-.32*width)>3)row.issues.push('catalog geometry');
    row.catalogScreenshot=await capture('-catalog');
    await sidebar.getByRole('button',{name:'收起模型目录',exact:true}).click();
    await sidebar.waitFor({state:'hidden'});
    await p.getByTestId('btn-fullscreen-speech').click();
    await p.getByTestId('fullscreen-controls').waitFor({state:'visible'});
    row.fullscreen=await p.getByTestId('fullscreen-controls').evaluate(e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height};});
    const f=row.fullscreen;if(f.x<-2||f.y<-2||f.x+f.w>width+2||f.y+f.h>height+2)row.issues.push('fullscreen controls clipped');
    row.fullscreenScreenshot=await capture('-fullscreen');
    await p.getByTestId('btn-exit-fullscreen-speech').click();
    await p.getByTestId('topbar-transport').waitFor({state:'visible'});
   }
  }catch(e){row.issues.push(String(e));}finally{await ctx.close();}
  console.log(model,width,height,row.issues.length?row.issues.join('; '):'PASS');
 }
}catch(e){report.errors.push(String(e));}finally{
 if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));
 report.status=report.errors.length||report.rows.some(r=>r.issues.length)||report.rows.length!==models.length*sizes.length?'FAIL':'PASS';
 fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
 if(report.status!=='PASS')process.exitCode=1;
}
