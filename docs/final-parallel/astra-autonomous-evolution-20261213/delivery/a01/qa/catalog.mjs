// Offline imports are part of the user-visible product. Do not seed paths
// with page.route(), saved cookies or a prior visit to the model drawer.
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {startSubpathServer,launchBrowser,basePrefix,oppositeIndex,isAllowedRequest} from '../../../../../../scripts/e2e-subpath-and-export.mjs';
const {PF_HOST:host,PF_ART_SOURCE:source,PF_UI_PRODUCT:product,GITHUB_SHA:runner}=process.env;
assert.ok(['root','pages'].includes(host));assert.equal(basePrefix,host==='root'?'/':'/PhysForge/');
const catalog=[["mech-dynamic-equilibrium","equilibrium-readouts"],["mech-kinematics-chase","chase-readouts"],["mech-block-conveyor","contact-readouts"],["mech-vertical-circular","vertical-readouts"],["mech-conical-turntable","turntable-readouts"],["mech-spring-separation","spring-readouts"]];
const {server,origin}=await startSubpathServer();
const browser=await launchBrowser();
const report={host,product,source,runner,basePrefix,browser:browser.version(),runs:[]};
const save=()=>fs.writeFileSync('evidence/catalog.json',JSON.stringify(report,null,2)+'\n');
const base=origin+basePrefix;
assert.equal((await fetch(origin+oppositeIndex)).status,404);
async function run(width,height){
 const ctx=await browser.newContext({viewport:{width,height},locale:'zh-CN',deviceScaleFactor:1,serviceWorkers:'allow'});
 const p=await ctx.newPage();p.setDefaultTimeout(10000);
 const row={width,height,mods:[],photos:[],readings:[],errors:[],status:'HOLD'};report.runs.push(row);
 const b=k=>p.getByTestId(k),card=m=>b('model-card-'+m),shell=b('app-shell');
 const all=p.locator('[data-testid^="model-card-"]');
 const drawer=b('left-catalog-sidebar'),search=p.getByLabel('搜索物理模型',{exact:true});
 const paint=async()=>p.evaluate(()=>document.fonts.ready.then(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok(true))))));
 let dark;
 p.on('pageerror',e=>row.errors.push(e.message.slice(0,180)));
 p.on('request',q=>{if(!isAllowedRequest(q.url(),origin))row.errors.push('outside isolated source');});
 p.on('response',r=>{
   const key=new URL(r.url()).pathname;if(r.status()>=400)row.errors.push(r.status()+':'+key);
   if(/\/(CatalogPage|MechanicsReadouts)-[^/]*\.js$/.test(key))row.mods.push({key,cached:r.fromServiceWorker()});
 });
 async function shot(t){
   const file=width+'-'+t+'.png';await paint();const buf=await p.screenshot({path:'evidence/'+file});
   row.photos.push({file,sha256:createHash('sha256').update(buf).digest('hex'),bytes:buf.length});
 }
 async function open(){
   await b('rail-btn-catalog').click();await drawer.waitFor({state:'visible'});await search.waitFor();
 }
 async function choose(which){
   await search.fill(which);assert.equal(await all.count(),1);await card(which).click();
   await drawer.waitFor({state:'detached'});await p.locator('[data-testid=app-shell][data-model-id="'+which+'"]').waitFor();
   assert.ok(await b('simulation-canvas').isVisible());await paint();
 }
 async function showInspector(){
   if(!(await b('preset-select').isVisible()))await b('rail-btn-parameters').click();
   await b('preset-select').waitFor();
 }
 async function tick(){
   if(await b('btn-step').isVisible())await b('btn-step').click();
   else{await b('btn-tools-menu').click();await b('menu-btn-step').click();if(await b('tools-menu').isVisible())await b('btn-tools-menu').click();}
   await paint();
 }
 try{
   row.phase='cold launch';
   await p.goto(base+'?model=em-induction-double-rod&preset=single-rod-battery-drive',{waitUntil:'load'});
   await p.locator('[data-testid=app-shell][data-model-id="em-induction-double-rod"][data-active-preset="single-rod-battery-drive"]').waitFor();
   await p.waitForFunction(()=>!!navigator.serviceWorker?.controller,null,{timeout:45000});await paint();
   assert.ok(!(await drawer.isVisible()));row.before=[...row.mods];assert.equal(row.before.length,0);
   await ctx.setOffline(true);await p.reload({waitUntil:'load'});await shell.waitFor();await paint();
   row.offline=await p.evaluate(()=>!navigator.onLine);assert.equal(row.offline,true);
   assert.equal(await shell.getAttribute('data-active-preset'),'single-rod-battery-drive');
   row.phase='theme and filtering';
   const theme=()=>p.locator('html').getAttribute('data-theme');
   dark=await theme();await b('btn-rail-settings').click();await b('btn-rail-theme').click();
   row.theme=[dark,await theme()];assert.notEqual(...row.theme);
   await open();row.count=await all.count();assert.equal(row.count,42);
   const filter=p.getByLabel('按教学难度筛选',{exact:true});
   await filter.selectOption({label:'基础新授'});row.filtered=await all.count();
   assert.ok(row.filtered>0&&row.filtered<42);await search.fill('无此目录-000');assert.equal(await all.count(),0);
   await p.getByText('当前筛选条件下暂无匹配模型',{exact:true}).waitFor();
   await drawer.getByLabel('收起模型目录',{exact:true}).click();await drawer.waitFor({state:'detached'});
   await open();assert.equal(await search.inputValue(),'无此目录-000');assert.equal(await filter.inputValue(),'基础新授');
   await filter.selectOption({label:'全部难度'});await search.fill('');assert.equal(await all.count(),42);await shot('drawer');
   // The catalogue is a real focus/selection surface. Sample explicit swatches
   // (including the active entry) on the opened projector, not theme tokens.
   const readPalette=async()=>drawer.evaluate(node=>{
     // Tailwind v4 emits oklch(), not just rgb(). Convert with the same
     // browser's sRGB rasterizer before compositing alpha. Reject a parser
     // that silently retains the previous fill instead of guessing.
     const swatch=document.createElement('canvas');
     swatch.width=swatch.height=1;
     const g=swatch.getContext('2d',{willReadFrequently:true,colorSpace:'srgb'});
     const rgb=css=>{
       if(!CSS.supports('color',css))throw Error('invalid color '+css);
       g.clearRect(0,0,1,1);g.fillStyle='#00ff00';g.fillStyle=css;
       const first=g.fillStyle;g.fillStyle='#ff0000';g.fillStyle=css;
       if(g.fillStyle!==first)throw Error('unsupported raster color '+css);
       g.fillRect(0,0,1,1);
       const [r,b,c,a]=g.getImageData(0,0,1,1).data;return [r,b,c,a/255];
     };
     if(rgb('oklch(100% 0 0)').slice(0,3).some(v=>v!==255)||
        rgb('rgba(0,0,0,0.5)')[3]>.51||rgb('rgba(0,0,0,0.5)')[3]<.49)throw Error('sRGB controls');
     const blend=([a,b,c,o=1],d)=>[a,b,c].map((v,i)=>v*o+d[i]*(1-o));
     const lum=vs=>vs.map(v=>v/255).map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4).reduce((n,x,i)=>n+x*[.2126,.7152,.0722][i],0);
     const swatches=[];
     function read(item,id,pseudo){
       if(!item)throw Error('missing swatch: '+id);
       const parents=[];for(let t=item;t;t=t.parentElement)parents.unshift(t);
       // On chalkboard the card is a #383a41 → #2a2c31 opaque gradient.
       // Use its lightest stop, not a transparent computed backgroundColor.
       const chalk=document.documentElement.dataset.theme==='chalkboard';
       const bg=parents.reduce((base,t)=>{
         const style=getComputedStyle(t);
         if(chalk&&t.dataset.testid?.startsWith('model-card-')&&style.backgroundImage.includes('gradient')){
           if(!style.backgroundImage.includes('56, 58, 65')||!style.backgroundImage.includes('42, 44, 49'))throw Error(style.backgroundImage);
           return [56,58,65];
         }
         return blend(rgb(style.backgroundColor),base);
       },[255,255,255]);
       const style=getComputedStyle(item,pseudo||null);
       const color=rgb(style.color);color[3]=(color[3]??1)*Number(style.opacity);
       const fg=blend(color,bg),a=lum(bg),b=lum(fg);
       swatches.push({id,bg,fg,ratio:(Math.max(a,b)+.05)/(Math.min(a,b)+.05)});
     }
     read(node.querySelector('input'),'entry');read(node.querySelector('input'),'placeholder','::placeholder');
     node.querySelectorAll('select').forEach((el,i)=>read(el,'filter-'+i));
     for(const [model,kind] of [['em-induction-double-rod','active'],['mech-kinematics-chase','unselected']]){
       const card=node.querySelector('[data-testid="model-card-'+model+'"]');
       read(card.children[0],kind+'-title');read(card.children[1],kind+'-book');
       card.querySelectorAll('span').forEach((el,i)=>read(el,kind+'-tag-'+i));
     }
     return swatches;
   });
   row.palette=await readPalette();
   assert.equal(await drawer.locator('[aria-current=true]').count(),1);
   assert.equal(await card('em-induction-double-rod').getAttribute('aria-current'),'true');
   async function swap(expected){
     await drawer.getByLabel('收起模型目录',{exact:true}).click();
     await drawer.waitFor({state:'detached'});
     await b('btn-rail-settings').click();await b('btn-rail-theme').click();
     assert.equal(await theme(),expected);
     await open();await paint();
   }
   await swap('chalkboard');await shot('chalkboard');row.darkPalette=await readPalette();
   await swap('projector');
   for(const [model,inspect] of catalog){
     row.phase=model;if(!(await drawer.isVisible()))await open();await choose(model);await showInspector();
     const read=b(inspect);await read.waitFor();const at=async()=>Number(await read.getAttribute('data-sample-time'));
     const before=await at();assert.equal(before,0);await tick();
     await p.waitForFunction(k=>Number(document.querySelector('[data-testid="'+k+'"]')?.dataset.sampleTime)>0,inspect);
     const after=await at(),active=await shell.getAttribute('data-active-preset'),text=await read.innerText();
     assert.ok(active&&text.length>10&&!/NaN|Infinity/.test(text));
     await shot(model);
     const formulas=await b('right-control-panel').locator('[data-formula-id] .pf-katex-row').evaluateAll(rows=>rows.map(el=>{
       const tex=el.querySelector('.katex-html');if(!tex)throw Error('missing KaTeX');
       const wrap=el.getBoundingClientRect(), range=document.createRange();range.selectNodeContents(tex);
       const box=range.getBoundingClientRect();
       const left=wrap.left+el.clientLeft,right=left+el.clientWidth;
       return {id:el.closest('[data-formula-id]').dataset.formulaId,font:parseFloat(getComputedStyle(tex).fontSize),
         width:el.clientWidth,scroll:el.scrollWidth,height:el.clientHeight,dy:el.scrollHeight-el.clientHeight,
         x:[left-box.left,box.right-right],ink:box.width};
     }));
     row.readings.push({model,active,before,after,text,formulas});
   }
   row.phase='sweep edit undo redo';
   await open();await choose('builder-optics-ray');await showInspector();
   const field=p.locator('[aria-label="实验参数栏"]').getByRole('checkbox',{name:/连续扫描入射角/});
   const play=p.locator('header [data-testid=btn-play-pause]:visible').first();
   // The sweep switch belongs to the authored "more parameters" fold.
   // Respect the real accordion instead of treating a hidden input as absent.
   if(!(await field.isVisible()))await p.locator('[aria-label="实验参数栏"] summary').filter({hasText:'更多参数与图层'}).click();
   await field.waitFor();assert.ok(await field.isChecked());assert.ok(await play.isEnabled());
   await field.uncheck();await paint();assert.equal(await play.isDisabled(),true);
   assert.equal(await shell.getAttribute('data-active-preset'),'');await shot('steady');
   for(const [action,enabled] of [['undo',true],['redo',false]]){
     await b('btn-tools-menu').click();await b('btn-'+action).click();
     if(await b('tools-menu').isVisible())await b('btn-tools-menu').click();await paint();
     assert.equal(await play.isEnabled(),enabled);assert.equal(await field.isChecked(),enabled);
   }
   await field.check();await tick();assert.equal(await play.isEnabled(),true);await shot('resumed');
   assert.equal(row.readings.length,6);assert.ok(row.mods.some(m=>m.key.includes('CatalogPage-')&&m.cached));
   assert.ok(row.mods.some(m=>m.key.includes('MechanicsReadouts-')&&m.cached));
   assert.deepEqual(row.errors,[]);
   row.phase='palette and formula ink';
   assert.equal(row.palette.length,17);assert.equal(row.darkPalette.length,17);
   row.lowContrast=[...row.palette,...row.darkPalette].filter(t=>t.ratio<4.5).map(t=>t.id);
   assert.ok(row.readings.every(t=>t.formulas.length>0));
   row.wide=row.readings.flatMap(t=>t.formulas.filter(f=>f.scroll>f.width+1||Math.max(...f.x)>1).map(f=>f.id));
   assert.deepEqual(row.lowContrast,[]);assert.deepEqual(row.wide,[]);
   row.status='PASS';row.phase='complete';
 }catch(e){row.why=String(e.stack||e).slice(0,1100);if(!p.isClosed())await shot('error').catch(()=>{});}
 finally{save();await ctx.close();console.log(JSON.stringify([row.width,row.status,row.phase,row.why?.slice(0,280),row.errors.slice(0,3)]));}
}
try{for(const [w,h] of [[1024,571],[1729,863]])await run(w,h);}
finally{await browser.close();server.close();save();}
assert.equal(report.runs.filter(x=>x.status==='PASS').length,2);
