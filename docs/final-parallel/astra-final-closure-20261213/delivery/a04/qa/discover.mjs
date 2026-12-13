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
 await exercise('filter',{viewport:{width:1024,height:600},hasTouch:true,deviceScaleFactor:2},async({p,b,go,check,r,photo})=>{
  await go(circuit);
  const search=p.getByLabel('搜索物理模型',{exact:true}),card=b('model-card-em-induction-double-rod'),all=p.locator('[data-testid^=model-card-]');
  await b('rail-btn-catalog').tap();await search.fill('无法匹配-000');await next(p);check(await all.count()===0,'empty filter');
  const clear=p.getByRole('button',{name:'清除筛选',exact:true});await clear.waitFor();
  const rect=await clear.boundingBox();r.facts.clear=rect;check(rect&&rect.height>=40&&rect.width>=44,'filter reset target below minimum');
  await clear.tap();await next(p);check(await all.count()===42&&await search.inputValue()==='','lost lessons after clearing');
  await search.fill('单杆 反电动势');await card.waitFor();await card.tap();await at(p,rod).waitFor();await next(p);
  check(!await search.isVisible(),'filter not dismissed');await photo('selected');
  await p.reload();await at(p,rod).waitFor();
 });
 await exercise('palette',normal,async({p,b,go,check,r,photo})=>{
  await go(circuit);
  const search=b('command-palette-input'),list=b('command-palette-modal'),stale='uuuu-unmatched-077',card=b('palette-item-preset:'+rod);
  await p.keyboard.press('Control+k');await search.waitFor();await search.fill(stale);await next(p);await photo('zero');
  check(await list.getByText('没有找到匹配结果。',{exact:true}).isVisible(),'global empty state is silent');
  await p.keyboard.press('Escape');await next(p);check(!await list.isVisible(),'Escape cannot close palette');
  if(await list.isVisible())await p.getByLabel('关闭搜索面板').click();
  await p.keyboard.press('Control+k');await search.waitFor();await search.fill('单杆 反电动势');await next(p);await photo('result');
  r.facts.visible=await card.isVisible();check(r.facts.visible,'compound preset not in Ctrl+K');
  await search.fill('single-rod-battery-drive');await card.waitFor();await next(p);
  r.facts.count=await list.locator('[data-testid^=palette-item-]').count();check(r.facts.count===1,'exact-id lookup not unique');
  await search.press('Enter');await next(p);
  check(!await list.isVisible(),'Enter does not open unique built-in search result');
  if(await list.isVisible())await card.click();
  await at(p,rod).waitFor();await next(p);await photo('entered');await p.reload();await at(p,rod).waitFor();
 });
 await exercise('guard',normal,async({p,b,go,check,r,photo})=>{
  await go(rod);await p.keyboard.press('Control+k');await b('command-palette-input').waitFor();
  await b('btn-lesson-new').click();await next(p);
  const form=b('command-palette-modal').locator('input:not([type=file]):not([data-testid=command-palette-input]):visible, textarea:visible');
  await form.first().waitFor();await form.first().fill('尚未保存的实验课');await next(p);await photo('draft');
  await p.keyboard.press('Escape');await next(p);
  check(await b('command-palette-modal').isVisible()&&await form.first().inputValue()==='尚未保存的实验课','Escape destroyed an edited lesson');
  check(await b('vault-error').isVisible(),'no explanation for preserving unsaved text');
 });
}finally{await browser.close();server.close();save()}
assert.equal(report.rows.length,3);assert.ok(report.rows.every(r=>r.ok),'read each discovery verdict in ui.json');
