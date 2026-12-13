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
// Screenshots in R4 show a missing character on capacitor energy; U+A700 is a tone, not a C.
const targets=[
 ['em-induction-double-rod/single-rod-capacitor',['e04-energy-capacitorEnergy']],
 ...['bridge-capacitor-polarity','rc-charging-curve','rc-discharging-curve'].map(k=>['builder-circuit-mna/'+k,['b2-capVoltage','b2-capCurrent']])
];
const screens=engine==='chromium'?[[820,1180],[1024,571],[1729,863]]:[[1024,571]];
try{
 for(const [w,h] of screens){
  await exercise('capacitor-'+w,{viewport:{width:w,height:h},deviceScaleFactor:w===820?2:1,hasTouch:w===820},async({p,b,r,check,go,photo})=>{
   r.facts.rows=[];
   // Real pixels plus a passive transcript. U+A700 can also leak from the canvas painter, not just the DOM.
   await p.addInitScript(()=>{
     window.__seenInk=[];
     const proto=CanvasRenderingContext2D.prototype,draw=proto.fillText;
     proto.fillText=function(...args){
       if(this.canvas.dataset.testid==='simulation-canvas'&&window.__seenInk.length<3500)window.__seenInk.push(String(args[0]));
       return Reflect.apply(draw,this,args);
     };
   });
   for(const [id,fields] of targets){
    await go(id);const control=b('preset-select');
    if(!await control.isVisible())await b('rail-btn-parameters').click();
    await control.waitFor();await next(p);
    for(const field of fields){
     const val=b(field);await val.scrollIntoViewIfNeeded();await next(p);
     const data=await val.evaluate(node=>{
      const label=node.previousElementSibling,sub=label.querySelector('sub');
      const a=label.getBoundingClientRect(),b=node.getBoundingClientRect(),range=document.createRange();if(sub)range.selectNodeContents(sub);const c=sub?range.getBoundingClientRect():null;
      return {title:label.textContent,letter:sub?.textContent,val:node.textContent,visible:!!c&&c.width>0&&c.height>0&&c.left>=0&&c.right<=innerWidth&&c.top>=0&&c.bottom<=innerHeight&&label.contains(document.elementFromPoint(c.left+c.width/2,c.top+c.height/2)),separated:a.right<=b.left+.5,below:!!sub&&(getComputedStyle(sub).verticalAlign==='sub'||parseFloat(getComputedStyle(sub).bottom)<0||c.bottom>a.bottom)};
     });
     r.facts.rows.push({id,field,...data});check(data.letter==='C'&&data.visible&&data.separated&&data.below&&!data.title.includes('\ua700')&&/^[+−\-0-9.]+\s+(V|A|J|mA)$/.test(data.val),'reading: '+id+'/'+field+' '+JSON.stringify(data));
    }
    const ink=await p.evaluate(()=>[...new Set(window.__seenInk)]);
    check(ink.length>0&&ink.every(x=>!x.includes('\uA700')),'canvas tone mark or missing transcript: '+id);
    if(id.endsWith('/bridge-capacitor-polarity')){
      const shown=ink.filter(s=>/^[UI]_C /.test(s));r.facts.bridge=shown;
      check(shown.some(s=>s.startsWith('U_C '))&&shown.some(s=>s.startsWith('I_C ')),'missing capacitor pair: '+JSON.stringify(ink.slice(-10)));
    }
    await photo(id.split('/')[1]);
   }
   check(r.facts.rows.length===7,'wrong number of channels');
  });
 }
}finally{await browser.close();server.close();save();}
assert.equal(report.rows.length,screens.length);assert.ok(report.rows.every(r=>r.ok));