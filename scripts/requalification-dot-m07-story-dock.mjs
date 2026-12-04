import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {startDistServer,launchBrowser} from './visual-audit.mjs';

const ids=['turntable-friction-flip','turntable-breakout','conical-pendulum-steady','turntable-a-dominant','turntable-balanced','conical-pendulum-rest'];
const dims=[[1280,720,'chalkboard'],[3840,2160,'projector']];
const out='artifacts/dot-m07-story-dock';fs.mkdirSync(out,{recursive:true});
const dist='apps/web/dist';
const hash=b=>createHash('sha256').update(b).digest('hex');
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
 const p=path.join(d,e.name);return e.isDirectory()?walk(p):[[path.relative(dist,p),hash(fs.readFileSync(p))]];
});
const report={status:'SCOPED_NO_STRICT_SIGNOFF',testCommit:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),indexSha256:hash(fs.readFileSync(dist+'/index.html')),distSha256:hash(JSON.stringify(walk(dist))),cases:[],photos:{}};
const {server,origin}=await startDistServer();let browser,context,page;
try{
 browser=await launchBrowser();report.browser=browser.version();
 for(const [width,height,theme] of dims){
  const q={width,height,theme,beats:[],errors:[],outside:[]};report.cases.push(q);
  context=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
  await context.addInitScript(()=>{
    const proto=CanvasRenderingContext2D.prototype, orig=proto.roundRect;
    proto.roundRect=function(x,y,w,h,...rest){
      const canvas=this.canvas;
      if(canvas?.dataset.testid==='simulation-canvas'&&w>0&&h>0){
        const box=canvas.getBoundingClientRect(),m=this.getTransform();
        const wCss=m.a*w*box.width/canvas.width,hCss=m.d*h*box.height/canvas.height;
        if(wCss>box.width*.16&&hCss>box.height*.24&&wCss<box.width*.72){
          window.pfM07Chart={x:box.x+(m.a*x+m.e)*box.width/canvas.width,y:box.y+(m.d*y+m.f)*box.height/canvas.height,w:wCss,h:hCss};
        }
      }
      return orig.call(this,x,y,w,h,...rest);
    };
  });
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
    const read=async()=>({value:Number(await slider.inputValue()),step:Number(await slider.getAttribute('step')),label:Number((await label.innerText()).split(/\s+/)[0]),state:await data()});
    const before=await read();assert.equal(before.value,1.72);assert.equal(before.label,1.72);assert.equal(before.step,.02);
    assert.ok(Math.abs(before.state.vyA+1.72*before.state.rA)<1e-10);
    await slider.focus();await page.keyboard.press('ArrowRight');await settle();
    const after=await read();assert.equal(after.value,1.74);assert.equal(after.label,1.74);
    assert.ok(Math.abs(after.state.vyA+1.74*after.state.rA)<1e-10);assert.equal(after.state.t,0);
    const file='1280-a-dominant-keyboard-1p74.png';report.photos[file]=hash(await page.screenshot({path:out+'/'+file}));
    await picker.selectOption(id);await settle();
    const reset=await read();assert.equal(reset.value,1.72);assert.deepEqual(reset.state,before.state);
    rangeMismatch={before,after,reset};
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
   const layout=await geo();
   const dock=await t('fullscreen-formula').getAttribute('data-layout');
   const target=width===3840&&now.mode==='turntable-dual';
   let plot, file;
   assert.equal(dock,target?'docked':'overlay');
   if(target){
     plot=await page.evaluate(()=>window.pfM07Chart);
     assert.ok(plot&&plot.x>layout.canvas.x&&plot.y>=layout.canvas.y,'graph must be actual Canvas roundRect');
     assert.ok(plot.x+plot.w<=layout.canvas.x+layout.canvas.w+1,'plot may not run outside Canvas');
     assert.ok(plot.x+plot.w+10<=layout.formula.x,'whole plot before formula card');
     assert.ok(layout.canvas.x+layout.canvas.w<=layout.formula.x+2,'formula card dock must not intersect Canvas');
     file=width+'-'+id+'.png';report.photos[file]=hash(await page.screenshot({path:out+'/'+file}));
   }
   q.beats.push({id,i,caption,state:now,layout,dock,plot,file});
  }
  await t('btn-story-prev').click();await settle();
  assert.equal((await t('story-progress').innerText()).trim(),'5/6');
  assert.deepEqual(await data(),baseline[ids[4]].s);
  await t('btn-toggle-story').click();await settle();await t('story-hud').waitFor({state:'hidden'});
  assert.equal(await t('fullscreen-formula').getAttribute('data-layout'),'overlay','free presentation independent of Story-only dock');
  await t('btn-exit-fullscreen-speech').click();await settle();assert.equal((await data()).t,0);
  q.backAndExit=true;
  assert.deepEqual(q.errors,[]);assert.deepEqual(q.outside,[]);
  await context.close();context=null;page=null;
 }
 report.status='M07_DOCK_AND_OMEGA_SCOPE_PASS_PENDING_EYE_REVIEW';
}catch(e){
 report.failure={message:e.message,stack:e.stack};
 if(page){try{report.photos['unexpected.png']=hash(await page.screenshot({path:out+'/unexpected.png',timeout:2500}));}catch{}}
 throw e;
}finally{
 fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2)+'\n');
 await context?.close();await browser?.close();await new Promise(resolve=>server.close(resolve));
}
