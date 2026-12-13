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
 const targets=['thermo-cycles-kinetic-md/rect-pv-wide','em-transformer-grid/grid-10x-reference','optics-wave-interference/newtons-rings-standard','thermo-piston-gas-laws/mercury-horizontal-reference'];
 for(const [k,key] of targets.entries()){
  await exercise('entry-'+k,{viewport:{width:1366,height:768}},async({p,b,go,check,r,photo})=>{
   await go(key);const enter=b('btn-fullscreen-speech'),exit=b('btn-exit-fullscreen-speech');
   await p.evaluate(()=>{
    window.trace=[];const id=e=>e.dataset?.testid||e.tagName;
    for(const ev of ['click','keydown','keyup','fullscreenchange','focusin','focusout'])document.addEventListener(ev,e=>window.trace.push([
     Math.round(performance.now()),ev,id(e.target),id(document.activeElement),e.target?.getClientRects?.().length??null,
     document.querySelector('[data-testid=app-shell]')?.dataset.presentationSurface,e.key||'',!!document.fullscreenElement]),true);
   });
   const take=()=>p.evaluate(()=>window.trace.splice(0));r.facts.id=key;r.facts.rounds=[];
   for(let n=0;n<8;n++){
     await enter.waitFor();check(await b('btn-play-pause').isDisabled(),'static clock unlocked');
     if(n%4===1){await enter.focus();await enter.press('Enter');}
     else await enter.click();
     await exit.waitFor();
     if(n%4===2)await next(p);
     const before=await p.evaluate(()=>[document.activeElement.dataset.testid??document.activeElement.tagName,document.activeElement.getClientRects().length]);
     await p.keyboard.press('Space');await next(p);
     const retained=await exit.isVisible(),trace=await take();
     r.facts.rounds.push({n,before,retained,trace});
     if(!retained||before[0]==='btn-fullscreen-speech'){
       check(false,retained?'invisible launch button retains focus':'Space unexpectedly exited a static lesson');
       if(n===0)await photo('fault');
     }
     if(retained)await exit.click();
     await enter.waitFor();await p.waitForFunction(()=>!document.fullscreenElement);
   }
   console.log('TRACE',r.facts.id,JSON.stringify(r.facts.rounds.find(rr=>!rr.retained)||r.facts.rounds[0]));
  });
 }
}finally{await browser.close();server.close();save();}
assert.equal(report.rows.length,4);assert.ok(report.rows.every(r=>r.ok));
