
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';
const model='mech-collision-recoil',preset='boat-person-recoil',source=process.env.GITHUB_SHA;
assert.match(source??'',/^[a-f0-9]{40}$/);
const out=path.resolve('artifacts/dot-direct-m08-web-poe-noop');fs.mkdirSync(out,{recursive:true});
const h=b=>createHash('sha256').update(b).digest('hex');
const report={source,preset,model,scope:'Web-only elementary human/boat prediction mask. Native masked wheel/pointer retains physics/camera. No other mode, hardware or replay of successful gestures.',status:'HOLD',images:[],errors:[]};
let site,browser,context;
try{
 site=await startDistServer();browser=await launchBrowser();context=await browser.newContext({viewport:{width:1440,height:900},locale:'zh-CN',deviceScaleFactor:1,serviceWorkers:'block'});
 const page=await context.newPage();page.setDefaultTimeout(10000);page.on('pageerror',e=>report.errors.push(e.message));
 page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(site.origin+'/'))report.errors.push(r.url())});
 await page.goto(site.origin+'/PhysForge/?model='+model);
 await page.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
 await selectPreset(page,preset,true);
 const c=page.getByTestId('simulation-canvas'),mask=page.getByTestId('poe-mask-overlay');
 const snap=()=>c.evaluate(x=>{const p=JSON.parse(x.dataset.collisionRendered);const v=JSON.parse(x.dataset.collisionViewport);return {p,v:{width:v.width,height:v.height,scale:v.scale,offsetX:v.offsetX,offsetY:v.offsetY}}});
 await page.waitForFunction(()=>{const n=document.querySelector('[data-testid=simulation-canvas]');return JSON.parse(n?.dataset.collisionRendered||'null')?.mode==='boat-recoil';});
 const before=await snap();assert.equal(before.p.t,0);assert.equal(before.p.v10,2);
 let toggle=page.getByTestId('btn-poe-mask');
 if(!await toggle.isVisible().catch(()=>false)){
  const menu=page.getByTestId('tools-menu');if(!await menu.isVisible())await page.getByTestId('btn-tools-menu').click();
 }
 await toggle.click();await mask.waitFor({state:'visible'});
 if(await page.getByTestId('tools-menu').isVisible().catch(()=>false))await page.getByTestId('btn-tools-menu').click();
 const point=await mask.evaluate(el=>{
  const r=el.getBoundingClientRect();
  for(const [fx,fy] of [[.15,.15],[.22,.27],[.16,.53],[.8,.18],[.78,.7],[.25,.8],[.65,.82]]){
   const x=r.left+r.width*fx,y=r.top+r.height*fy;
   const hit=document.elementFromPoint(x,y);
   if(hit&&el.contains(hit)&&!hit.closest('button'))return{x,y,testId:hit.closest('[data-testid]')?.getAttribute('data-testid')};
  }
  return null;
 });
 assert.ok(point,'at least one genuinely visible mask-owned non-reveal pointer point');
 const masked=await snap();assert.deepEqual(masked,before,'mask entry cannot change prepared physical state/camera');
 const owner=page.getByTestId('direct-scalar-m08-boat-initial');
 assert.equal(await owner.isVisible().catch(()=>false),false,'model-local edits genuinely hidden by prediction');
 await page.evaluate(()=>{window.__m08MaskNative=[];for(const type of ['pointerdown','pointerup','wheel','dblclick'])
  document.addEventListener(type,e=>window.__m08MaskNative.push({type,trusted:e.isTrusted,mask:!!e.target?.closest?.('[data-testid=poe-mask-overlay]')}),true);});
 await page.mouse.click(point.x,point.y);
 await page.mouse.wheel(0,-125);
 await page.mouse.dblclick(point.x,point.y);
 await page.evaluate(async()=>{for(let i=0;i<5;i++)await new Promise(requestAnimationFrame);});
 const events=await page.evaluate(()=>window.__m08MaskNative);
 for(const type of ['pointerdown','pointerup','wheel','dblclick'])assert.ok(events.some(e=>e.trusted&&e.mask&&e.type===type),'trusted real mask-owned '+type);
 assert.ok(await mask.isVisible(),'no inadvertent reveal during native masked input');
 assert.deepEqual(await snap(),masked,'masked gestures cannot change actual camera or physics');
 assert.deepEqual(report.errors,[]);const file='actual-mask-protected-camera.png',buf=await page.screenshot({path:path.join(out,file)});
 report.images.push({file,bytes:buf.length,sha256:h(buf)});report.point=point;report.events=events;report.status='PASS_SCOPED';
}catch(e){report.error=String(e.stack??e)}
finally{fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');if(context)await context.close();if(browser)await browser.close();if(site)await new Promise(r=>site.server.close(r));}
console.log(JSON.stringify(report));if(report.status!=='PASS_SCOPED')process.exitCode=1;
