// E10 direct presentation: reference-height frame, original core actions and
// actual body-fit safety. Gold capture is separate; this is a scoped DOM/3D gate.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';
const source=process.env.GITHUB_SHA,product=process.env.PF_UI_PRODUCT,entry=process.env.PF_SHELL_EXPECTED_ENTRY;
assert.match(source??'',/^[a-f0-9]{40}$/);assert.match(product??'',/^[a-f0-9]{40}$/);assert.ok(entry);
const dims=[[1024,571],[1729,863],[1733,864],[1920,1080],[2560,1440],[3840,2160]];
const model='em-3d-magnetic-fields',preset='finite-solenoid-3d';
const root='artifacts/ui-s04-t01-e10-transport';fs.mkdirSync(root,{recursive:true});
const report={source,product,entry,model,preset,scope:'REFERENCE_TRANSPORT_HEIGHT_AND_ACTUAL_E10_BODY_FIT',rows:[]};
const hash=b=>createHash('sha256').update(b).digest('hex');
const save=()=>fs.writeFileSync(root+'/report.json',JSON.stringify(report,null,2));
const {server,origin}=await startDistServer(),browser=await launchBrowser();
try{
 for(const [width,height] of dims)for(const theme of ['chalkboard','projector']){
  const row={width,height,theme,issues:[],errors:[],external:[],screenshots:[]};report.rows.push(row);
  const ctx=await browser.newContext({viewport:{width,height},locale:'zh-CN',deviceScaleFactor:1,serviceWorkers:'block'}),p=await ctx.newPage();
  p.setDefaultTimeout(20000);
  p.on('pageerror',e=>row.errors.push(e.message));p.on('response',r=>{if(r.status()>=400)row.errors.push(r.status()+' '+r.url());});
  await ctx.route('**/*',r=>{const u=r.request().url();if(/^https?:/.test(u)&&new URL(u).origin!==new URL(origin).origin){row.external.push(u);return r.abort();}return r.continue();});
  const settle=()=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
  const snap=async tag=>{await settle();const file=width+'x'+height+'--'+theme+'--'+tag+'.png';const png=await p.screenshot({path:path.join(root,file)});row.screenshots.push({file,sha256:hash(png)});};
  try{
   await p.goto(origin+'/PhysForge/?model='+model+'&preset='+preset,{waitUntil:'domcontentloaded'});
   await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
   if(!await p.getByTestId('preset-select').isVisible())await p.getByTestId('rail-btn-parameters').click();
   await selectPreset(p,preset,true);assert.equal(await p.getByTestId('preset-select').inputValue(),preset);
   if(await p.locator('html').getAttribute('data-theme')!==theme){await p.getByTestId('btn-tools-menu').click();await p.getByTestId('btn-theme').click();await p.waitForFunction(t=>document.documentElement.dataset.theme===t,theme);}
   if(await p.getByTestId('tools-menu').isVisible())await p.getByTestId('btn-tools-menu').click();
   const actual=await p.evaluate(()=>[...document.scripts].map(e=>e.src).find(s=>/\/assets\/index-[^/]+\.js$/.test(s)));
   assert.equal(new URL(actual).pathname,entry);
   await p.getByTestId('btn-fullscreen-speech').click();
   await p.waitForFunction(()=>document.querySelector('[data-testid="app-shell"]')?.dataset.e10CompactHero==='true');
   await p.getByTestId('e10-frame-body').click();
   await p.waitForFunction(()=>{const n=document.querySelector('[data-testid="three-stage-container"]');const b=JSON.parse(n?.dataset.e10SolenoidBounds??'null');return b?.body?.visible&&b.fitOverlaps===0&&b.mode==='body';});
   await settle();
   row.geometry=await p.evaluate(()=>{
    const bar=document.querySelector('[data-testid="fullscreen-controls"]'),stage=document.querySelector('[data-testid="three-stage-container"]'),card=document.querySelector('[data-testid="fullscreen-formula"]');
    const box=n=>n.getBoundingClientRect().toJSON();
    const hit=n=>{const r=box(n),e=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return {id:n.dataset.testid??'more',name:n.getAttribute('aria-label')??n.textContent,box:r,hit:n.contains(e)};};
    return {bar:box(bar),stage:box(stage),card:box(card),legend:box(stage.querySelector('[data-testid="e10-legend-stack"]')),bounds:JSON.parse(stage.dataset.e10SolenoidBounds),actions:[...bar.querySelectorAll(':scope > button,:scope > details > summary')].map(hit),mode:document.querySelector('[data-testid=app-shell]').dataset.appMode};
   });
   const g=row.geometry,u=Math.min(width/1024,height/571),near=(a,b,t=2)=>Math.abs(a-b)<=t;
   assert.equal(g.mode,'stage');assert.ok(near(g.bar.height,61*u),'frame height '+g.bar.height+' expected '+61*u);
   assert.ok(near(g.bar.width,256*u,4),'qualified width '+g.bar.width+' expected '+256*u);
   assert.ok(near(height-g.bar.bottom,13*u),'bottom anchor');
   assert.ok(near(g.bar.x+g.bar.width/2,width/2),'center anchor');
   assert.ok(near(g.stage.width,width)&&near(g.stage.height,height),'stage seam');
   assert.equal(g.bounds.fitOverlaps,0);assert.ok(g.bounds.body.visible);assert.ok(g.legend.right<=g.card.left+1,'legend/card overlap');
   assert.deepEqual(g.actions.map(a=>a.id),['btn-play-pause','btn-reset','btn-view-3d-fullscreen','more','btn-exit-fullscreen-speech']);
   assert.ok(g.actions.every(a=>a.hit&&a.name&&a.box.height>=39*u-2&&a.box.width>=39*u-2),'missing or blocked core action');
   await snap('body');
   const menu=p.getByTestId('e10-more-stage-tools'),summary=menu.locator('summary');
   await summary.click();assert.equal(await menu.evaluate(n=>n.open),true);
   row.menu=await menu.locator('button').evaluateAll(ns=>ns.map(n=>{const b=n.getBoundingClientRect(),e=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2);return {id:n.dataset.testid,hit:n.contains(e),width:b.width,height:b.height};}));
   assert.deepEqual(row.menu.map(a=>a.id),['btn-stage-fbd','btn-toggle-story','btn-stage-blackout','btn-presenter']);
   assert.ok(row.menu.every(a=>a.hit&&a.width>=40*u-2&&a.height>=39*u-2),'menu hits');
   await snap('menu');
   await summary.click();assert.equal(await menu.evaluate(n=>n.open),false);
   await p.getByTestId('fullscreen-controls').getByTestId('btn-exit-fullscreen-speech').click();
   await p.getByTestId('btn-fullscreen-speech').waitFor({state:'visible'});
   assert.deepEqual(row.errors,[]);assert.deepEqual(row.external,[]);
   row.status='PASS';
  }catch(e){row.issues.push(String(e));row.status='FAIL';try{await snap('failure')}catch{}}
  finally{await ctx.close();save();}
 }
}finally{await browser.close();await new Promise(r=>server.close(r));save();}
assert.equal(report.rows.length,12);assert.ok(report.rows.every(r=>r.status==='PASS'&&r.screenshots.length===2),JSON.stringify(report.rows.filter(r=>r.status!=='PASS').map(r=>({width:r.width,theme:r.theme,issues:r.issues,errors:r.errors}))));
