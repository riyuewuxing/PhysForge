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
// Inspect all and only the whole-profile choices exposed by their real native selects.
const ids=Object.keys(allow);assert.equal(ids.length,194);
const groups=[...new Set(ids.map(k=>k.split('/')[0]))];assert.equal(groups.length,30);
const sizes=engine==='chromium'?[[1024,571],[1366,768],[820,1180]]:[[1024,571]];
try{
 for(const [w,h] of sizes){
  await exercise('labels-'+w,{viewport:{width:w,height:h},deviceScaleFactor:w===820?2:1,hasTouch:w===820},async({p,b,r,check,go,photo})=>{
    r.facts.entries=[];r.facts.missing=[];
    for(const m of groups){
      const group=ids.filter(i=>i.startsWith(m+'/'));
      await go(group[0]);const control=b('preset-select');
      if(!await control.isVisible())await b('rail-btn-parameters').click();
      await control.waitFor();await next(p);
      const readings=await control.evaluate((e,group)=>{
        const s=getComputedStyle(e),ctx=document.createElement('canvas').getContext('2d');
        ctx.font=s.fontWeight+' '+s.fontSize+' '+s.fontFamily;
        const width=e.clientWidth-parseFloat(s.paddingLeft)-parseFloat(s.paddingRight);
        return group.map(id=>{
          const option=[...e.options].find(o=>o.value===id.split('/')[1]);
          if(!option)return {id};
          const label=option.innerText||option.textContent, ink=Math.ceil(ctx.measureText(label).width);
          return {id,label,title:option.title,ink,width,margin:width-ink,font:ctx.font};
        });
      },group);
      for(const r0 of readings){
        r.facts.entries.push(r0);
        check(r0.title&&r0.label&&r0.margin>=21&&!r0.label.includes('…'),'insufficient disclosure margin '+r0.id+' '+r0.margin);
      }
      if(['thermo-cycles-kinetic-md','em-induction-double-rod','builder-optics-ray','builder-circuit-mna','em-3d-magnetic-fields'].includes(m))await photo(m);
    }
    check(r.facts.entries.length===194,'incomplete label register');
  });
 }
}finally{await browser.close();server.close();save();}
assert.equal(report.rows.length,sizes.length);assert.ok(report.rows.every(r=>r.ok));
