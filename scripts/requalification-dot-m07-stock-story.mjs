import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {startDistServer,launchBrowser} from './visual-audit.mjs';

const ids=['turntable-friction-flip','turntable-breakout','conical-pendulum-steady','turntable-a-dominant','turntable-balanced','conical-pendulum-rest'];
const dims=[[1280,720,'chalkboard'],[3840,2160,'projector']];
const out='artifacts/dot-m07-stock-story';fs.mkdirSync(out,{recursive:true});
const dist='apps/web/dist';
const hash=b=>createHash('sha256').update(b).digest('hex');
const stamp=JSON.parse(fs.readFileSync(dist+'/t02-build-provenance.json','utf8'));
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
 const p=path.join(d,e.name);return e.isDirectory()?walk(p):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,p),hash(fs.readFileSync(p))]];
});
assert.equal(stamp.source,'19b654c1b6c83250784d33595dc4993a26e61a81');
assert.equal(stamp.distSha256,'d9f77ceb77b7a796f8277928c651cc51589392bafdcc7606a020ed3a469c7a5f');
assert.equal(stamp.distSha256,hash(JSON.stringify(walk(dist))));
assert.equal(stamp.indexSha256,hash(fs.readFileSync(dist+'/index.html')));
const report={status:'SCOPED_NO_STRICT_SIGNOFF',testCommit:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),stamp,cases:[],photos:{}};
const {server,origin}=await startDistServer();let browser,context,page;
try{
 browser=await launchBrowser();report.browser=browser.version();
 for(const [width,height,theme] of dims){
  const q={width,height,theme,beats:[],errors:[],outside:[]};report.cases.push(q);
  context=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
  page=await context.newPage();page.on('pageerror',e=>q.errors.push(e.message));
  page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))q.outside.push(r.url())});
  await page.goto(origin+'/PhysForge/?model=mech-conical-turntable');
  const t=id=>page.getByTestId(id), visible=id=>page.locator('[data-testid="'+id+'"]:visible');
  await page.waitForFunction(()=>Boolean(document.querySelector('[data-testid=simulation-canvas]')?.dataset.turntableRendered));
  if(theme==='projector'){
   await t('btn-tools-menu').click();
   await t('btn-theme').click();
   await page.waitForFunction(()=>document.documentElement.dataset.theme==='projector');
   if(await t('tools-menu').isVisible())await t('btn-tools-menu').click();
  }
  const data=()=>t('simulation-canvas').evaluate(e=>JSON.parse(e.dataset.turntableRendered));
  const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame)});
  const picker=t('preset-select');
  if(!await picker.isVisible()){await t('btn-tools-menu').click();await t('btn-tools-parameter-panel').click();}
  const baseline={};let rangeMismatch;
  for(const [i,id] of ids.entries()){
   await picker.selectOption(id);await settle();
   const s=await data();assert.equal(s.t,0);
   const label=(await picker.locator('option[value="'+id+'"]').textContent()).trim();
   assert.match(label,new RegExp('^'+(i+1)+'[.、]'));
   baseline[id]={s,label};
   if(i===3&&width===1280){
    const slider=t('param-slider-omega'), label=t('param-value-omega');
    rangeMismatch={preset:id,value:await slider.inputValue(),step:await slider.getAttribute('step'),visibleLabel:(await label.innerText()).trim()};
   }
  }
  if(rangeMismatch)q.rangeDiagnostic=rangeMismatch;
  await picker.selectOption(ids[0]);await settle();
  await t('btn-fullscreen-speech').click();
  await t('btn-toggle-story').click();await settle();
  await t('story-hud').waitFor({state:'visible'});
  const geo=()=>page.evaluate(()=>{
   const rect=el=>{if(!el)return null;const r=el.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,scrollWidth:el.scrollWidth,clientWidth:el.clientWidth};};
   const a=id=>rect(document.querySelector('[data-testid="'+id+'"]'));
   return {hud:a('story-hud'),caption:a('story-caption'),controls:a('fullscreen-controls'),formula:a('fullscreen-formula'),canvas:a('simulation-canvas')};
  });
  for(const [i,id] of ids.entries()){
   if(i>0)await t('btn-story-next').click();
   await settle();
   assert.equal((await t('story-progress').innerText()).trim(),(i+1)+'/6');
   const caption=(await t('story-caption').innerText()).trim();assert.equal(caption,baseline[id].label);
   const now=await data();assert.deepEqual(now,baseline[id].s,id+' must reset to the exact selected model state and remain paused');
   assert.equal(await t('btn-story-next').isDisabled(),i===5);
   assert.equal(await t('btn-story-prev').isDisabled(),i===0);
   assert.equal(await visible('btn-play-pause').getAttribute('aria-label'),'运行');
   const layout=await geo(),file=width+'-'+id+'.png';
   report.photos[file]=hash(await page.screenshot({path:out+'/'+file}));
   q.beats.push({id,i,caption,state:now,layout,file});
  }
  await t('btn-story-prev').click();await settle();
  assert.equal((await t('story-progress').innerText()).trim(),'5/6');
  assert.deepEqual(await data(),baseline[ids[4]].s);
  await t('btn-toggle-story').click();await settle();await t('story-hud').waitFor({state:'hidden'});
  await t('btn-exit-fullscreen-speech').click();await settle();assert.equal((await data()).t,0);
  q.backAndExit=true;
  assert.deepEqual(q.errors,[]);assert.deepEqual(q.outside,[]);
  await context.close();context=null;page=null;
 }
 report.status='STOCK_STORY_SCOPED_AUTOMATION_PASS_PENDING_EYE_REVIEW';
}catch(e){
 report.failure={message:e.message,stack:e.stack};
 if(page){try{report.photos['unexpected.png']=hash(await page.screenshot({path:out+'/unexpected.png',timeout:2500}));}catch{}}
 throw e;
}finally{
 fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2)+'\n');
 await context?.close();await browser?.close();await new Promise(resolve=>server.close(resolve));
}
