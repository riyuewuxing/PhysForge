// MIT. Run only against a hash-checked isolated candidate. Real UI; no private classroom or credential input.
import { chromium, webkit, firefox } from 'playwright';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {startSubpathServer,basePrefix,isAllowedRequest} from './server.mjs';
const {PF_BROWSER:engine,PF_HOST:host,PF_UI_PRODUCT:product,GITHUB_SHA:sha,PF_PHASE:phase}=process.env;
const allow=JSON.parse(fs.readFileSync(new URL('./full.json',import.meta.url)));
assert.equal(Object.keys(allow).length,194);
const rod='em-induction-double-rod/single-rod-battery-drive', ray='builder-optics-ray/tir-water-air', circuit='builder-circuit-mna/divider-lamp-measurement',three='em-3d-magnetic-fields/finite-solenoid-3d';
const {server,origin}=await startSubpathServer();
const browser=await ({chromium,firefox,webkit})[engine].launch(engine==='chromium'?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']}:{headless:true});
const out='evidence/', base=origin+basePrefix;
const report={product,sha,phase,engine,version:browser.version(),host,base:basePrefix,actualDevice:false,rows:[]};
const save=()=>fs.writeFileSync(out+'ui.json',JSON.stringify(report,null,2)+'\n');
const next=p=>p.evaluate(()=>document.fonts.ready.then(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(1))))));
const direct=id=>{assert.ok(allow[id]);const [m,k]=id.split('/');return base+'?model='+m+'&preset='+k;};
const at=(p,id)=>{assert.ok(allow[id]);const [m,k]=id.split('/');return p.locator('[data-testid=app-shell][data-model-id="'+m+'"][data-active-preset="'+k+'"]')};
async function exercise(tag,options,fn) {
 const r={tag,options,errors:[],outside:[],files:[],facts:{},problems:[]};report.rows.push(r);
 const ctx=await browser.newContext({...options,locale:'zh-CN',serviceWorkers:'block'});
 const p=await ctx.newPage();p.setDefaultTimeout(4800);p.setDefaultNavigationTimeout(18000);
 p.on('pageerror',e=>r.errors.push(e.message.slice(0,200)));
 await ctx.route('**/*',q=>{if(isAllowedRequest(q.request().url(),origin))return q.continue();r.outside.push('request refused');return q.abort();});
 const b=k=>p.getByTestId(k), go=async id=>{await p.goto(id?direct(id):base);await at(p,id||rod).waitFor();await next(p)};
 const photo=async name=>{await next(p);const file=tag+'-'+name+'.png';const img=await p.screenshot({path:out+file,timeout:12000});r.files.push({file,sha256:createHash('sha256').update(img).digest('hex')});};
 const check=(v,id)=>{if(!v)r.problems.push(id);};
 try{await fn({ctx,p,r,b,go,photo,check});}
 catch(e){r.thrown=String(e.stack||e).slice(0,960);if(!p.isClosed())try{await photo('error')}catch{}}
 finally{r.ok=!r.thrown&&!r.errors.length&&!r.outside.length&&!r.problems.length;console.log(JSON.stringify([tag,r.ok,r.problems,r.thrown?.slice(0,170),r.errors]));save();await ctx.close();}
}
const normal={viewport:{width:1280,height:720}};
const shape=async p=>p.evaluate(()=>{
 const seen=e=>{const b=e.getBoundingClientRect();return b.width>0&&b.height>0;};
 const box=e=>{const b=e.getBoundingClientRect();return [b.x,b.y,b.width,b.height].map(Math.round)};
 const hit=e=>{const b=e.getBoundingClientRect(),t=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2);return !!t&&e.contains(t)};
 const result={vw:innerWidth,vh:innerHeight,dpr:devicePixelRatio,scroll:[document.documentElement.scrollWidth,document.documentElement.scrollHeight],parts:{},tiny:[],miss:[]};
 for(const id of ['topbar','topbar-transport','topbar-actions','simulation-canvas','left-catalog-rail','preset-select','btn-step','btn-reset','btn-play-pause','btn-tools-menu','btn-fullscreen-speech','btn-export-studio','rail-btn-parameters','rail-btn-catalog']){
 const e=document.querySelector('[data-testid="'+id+'"]');if(!e||!seen(e))continue;
 const r=box(e);result.parts[id]=r;if(!/BUTTON|SELECT/.test(e.tagName)||e.disabled)continue;
 if(!hit(e))result.miss.push(id);if(Math.min(r[2],r[3])<28)result.tiny.push(id);}
 const sel=document.querySelector('#preset-select');
 if(sel&&seen(sel)){const ctx=document.createElement('canvas').getContext('2d');const style=getComputedStyle(sel);ctx.font=style.font||style.fontSize+' '+style.fontFamily;
   const t=sel.selectedOptions[0]?.textContent||'';result.choice=[t,Math.ceil(ctx.measureText(t).width),sel.clientWidth,style.fontSize,sel.title];}
 return result;
});
try{
 await exercise('cold',normal,async({p,b,go,check,r,photo})=>{
  await go();await photo('home');
  const search=p.getByLabel('搜索物理模型',{exact:true});
  await b('rail-btn-catalog').click();await search.fill('单杆 反电动势');await next(p);
  const card=b('model-card-em-induction-double-rod');
  r.facts.search=await card.isVisible();check(r.facts.search,'compound lesson search');await photo('query');
  await search.fill('em-induction-double-rod');await card.waitFor();
  await p.keyboard.press('Escape');await next(p);check(!await search.isVisible(),'Escape cannot close focused filter');
  if(await search.isVisible())await b('catalog-backdrop').click({position:{x:945,y:440}});
  await b('btn-tools-menu').click();await b('tools-menu').waitFor();await p.keyboard.press('Escape');await next(p);
  check(!await b('tools-menu').isVisible(),'Escape cannot close tools');
  if(await b('tools-menu').isVisible())await b('btn-tools-menu').click();
  await b('btn-rail-settings').click();await b('btn-rail-theme').waitFor();await p.keyboard.press('Escape');await next(p);
  check(!await b('btn-rail-theme').isVisible(),'Escape cannot close settings');
  if(await b('btn-rail-theme').isVisible())await b('btn-rail-settings').click();
  await b('btn-tools-menu').click();await b('btn-step').click();await next(p);check(!await b('tools-menu').isVisible(),'tools stale after outside interaction');
 });
 await exercise('link',normal,async({p,b,r,photo,check,go})=>{
  await p.goto(base+'?model=em-induction-double-rod&preset=nonexistent-classroom-a03');
  await p.locator('[data-testid=app-shell],[role=alert]').first().waitFor();await next(p);await photo('bad-preset');
  r.facts.wrongPresetMounted=await b('app-shell').isVisible();check(!r.facts.wrongPresetMounted,'stale link silently opens a different exercise');
  await go(rod);await b('rail-btn-catalog').click();await b('model-card-builder-optics-ray').click();await p.locator('[data-testid=app-shell][data-model-id="builder-optics-ray"]').waitFor();await next(p);
  r.facts.selected=await b('app-shell').getAttribute('data-active-preset');r.facts.query=new URL(p.url()).search;
  await p.reload();await b('app-shell').waitFor();await next(p);r.facts.refreshed=await b('app-shell').getAttribute('data-active-preset');
  check(r.facts.refreshed===r.facts.selected,'reload reopens wrong lesson after in-app switch');
 });
 await exercise('failure',normal,async({p,b,go,r,check,photo,ctx})=>{
  await go();await b('rail-btn-catalog').click();await b('model-card-builder-optics-ray').waitFor();await ctx.setOffline(true);
  await b('model-card-builder-optics-ray').click();await p.waitForTimeout(700);await next(p);r.facts.still=await b('app-shell').getAttribute('data-model-id');
  r.facts.alert=await p.getByRole('alert').count();await photo('dropped');check(r.facts.alert>0&&r.facts.still==='em-induction-double-rod','lost model download has no recovery state');await ctx.setOffline(false);
  if(await b('lesson-retry').isVisible())await b('lesson-retry').click();
  else {if(!await b('model-card-builder-optics-ray').isVisible())await b('rail-btn-catalog').click();await b('model-card-builder-optics-ray').click();}
  await p.locator('[data-testid=app-shell][data-model-id="builder-optics-ray"]').waitFor();await next(p);await photo('recovered');
 });
 for (const [w,h,dpr,touch] of [[1024,571,1,false],[1180,820,2,true],[820,1180,2,true],[768,560,1,true],[1366,768,1,false]]){
  const opts={viewport:{width:w,height:h},deviceScaleFactor:dpr,hasTouch:touch};
  await exercise('class-'+w,opts,async({p,b,r,check,photo,go})=>{
    const press=async q=>touch?q.tap():q.click();
    await go(rod);r.facts.start=await shape(p);await photo('rod');
    check(!r.facts.start.miss.length,'unreachable top or side control');
    check(r.facts.start.scroll[0]<=w&&r.facts.start.scroll[1]<=h,'document overflow');
    if(await b('btn-step').isVisible())await press(b('btn-step'));
    else{await press(b('btn-tools-menu'));await press(b('menu-btn-step'));if(await b('tools-menu').isVisible())await press(b('btn-tools-menu'));}
    await next(p);r.facts.clock=await b('topbar').innerText();check(/0\.02/.test(r.facts.clock),'step clock');
    if(!await b('preset-select').isVisible())await press(b('rail-btn-parameters'));
    const input=p.locator('input[type=range]:visible').first();await input.waitFor();await input.scrollIntoViewIfNeeded();const v=await input.inputValue();
    const rect=await input.boundingBox();const target=rect.width*(Number(v)>4?.22:.82);
    await (touch?p.touchscreen.tap(rect.x+target,rect.y+rect.height/2):p.mouse.click(rect.x+target,rect.y+rect.height/2));await next(p);
    r.facts.slider=[v,await input.inputValue(),await b('app-shell').getAttribute('data-active-preset')];check(v!==r.facts.slider[1],'parameter tap did not update');
    await go(ray);r.facts.ray=await shape(p);await photo('ray');check(await b('btn-play-pause').isEnabled(),'actual optical sweep locked');
    await go(circuit);r.facts.circuit=await shape(p);await photo('circuit');
    check(await b('btn-play-pause').isDisabled()&&await b('btn-step').isDisabled(),'static divider clock not locked');
    if(await b('btn-fullscreen-speech').isVisible()){await press(b('btn-fullscreen-speech'));await b('btn-exit-fullscreen-speech').waitFor();await photo('stage');r.facts.full=await p.evaluate(()=>!!document.fullscreenElement);await press(b('btn-exit-fullscreen-speech'));await b('topbar').waitFor();}
    await press(b('btn-tools-menu'));await b('tools-menu').waitFor();await photo('tools');
  });
 }
}finally{await browser.close();server.close();save()}
assert.equal(report.rows.length,8);assert.ok(report.rows.every(r=>r.ok),'real-browser defects or harness errors: see ui.json');
