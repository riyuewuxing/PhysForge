import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const phase=process.argv[2];assert.ok(['before','after'].includes(phase));
const model='mech-spring-separation',stock='horizontal-natural-length-sep';
const base='ee78f3842c3a0b81e32a50369ebac9943d557d67',old='84a7db8422c593cd85748a2c4f38fad6e3549117';
const dist='apps/web/dist',dir=path.resolve('artifacts/v4-m08-horizontal-stock-formula-print-r3'),prev=path.resolve('m08-r2-input');
const git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim();
const h=b=>createHash('sha256').update(b).digest('hex');
const near=(a,b,t=1e-8)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<t,a+' vs '+b);
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(x=>{
 const n=path.join(d,x.name);return x.isDirectory()?walk(n):x.name==='t02-build-provenance.json'?[]:[[path.relative(dist,n),h(fs.readFileSync(n))]];
});
fs.mkdirSync(dir,{recursive:true});
const sheet=(q)=>path.join(dir,q), r2=(q)=>path.join(prev,q), tid=(p,k)=>p.getByTestId(k);
const report={base,source:git('rev-parse','HEAD'),phase,priorR2:[47427619731,15891442756],
 scope:'Only M08 horizontal exact stock worksheet and wrapping mutations; one custom-byte negative. No strict admission.',rows:{},errors:[],outside:[]};
let br,server,origin;
const state=(p,k='simulation-canvas')=>tid(p,k).evaluate(e=>JSON.parse(e.dataset.springRendered||'null'));
const wait=(p,t,k='simulation-canvas')=>p.waitForFunction(({t,k})=>Math.abs(JSON.parse(document.querySelector('[data-testid="'+k+'"]')?.dataset.springRendered||'null')?.t-t)<1e-8,{t,k});
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const record=async(p,file,loc)=>{
 const b=loc?await loc.screenshot({type:'png'}):await p.screenshot({type:'png'});
 fs.writeFileSync(sheet(file),b);return {file,bytes:b.length,sha256:h(b)};
};
async function browserPage(viewport,offline=false){
 const ctx=await br.newContext({viewport,deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',acceptDownloads:true,offline});
 const p=await ctx.newPage();p.setDefaultTimeout(12000);
 p.on('pageerror',e=>report.errors.push(e.message));
 p.on('request',q=>{const u=q.url();if(/^https?:/.test(u)&&(offline||!u.startsWith(origin+'/')))report.outside.push(u);});
 await p.addInitScript(()=>{
   window.__trial=[];
   for(const k of ['keydown','pointerdown','click'])document.addEventListener(k,e=>{
     const node=e.target.closest('[data-testid]')?.dataset.testid;
     if(node&&window.__trial.length<200)window.__trial.push([k,node,e.isTrusted,e.key??null]);
   },true);
 });
 return {ctx,p};
}
async function stockPage(viewport={width:1280,height:720}){
 const {ctx,p}=await browserPage(viewport);
 await p.goto(origin+'/PhysForge/?model='+model,{waitUntil:'domcontentloaded'});
 await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
 await tid(p,'preset-select').selectOption(stock);await wait(p,0);await settle(p);
 return {ctx,p};
}
const selectCustomNegative=async p=>{
 const d=tid(p,'right-control-panel').locator('summary').filter({hasText:/更多参数与图层/});
 if(!await d.evaluate(e=>e.parentElement.open))await d.click();
 const range=tid(p,'param-slider-initialComp');await range.waitFor();
 assert.equal(await range.inputValue(),'1');
 for(let i=0;i<3;i++)await range.press('ArrowLeft');
 await p.waitForFunction(()=>Math.abs(JSON.parse(document.querySelector('[data-testid=simulation-canvas]').dataset.springRendered).initialComp-.7)<1e-10);
 await settle(p);const s=await state(p);near(s.normalForceN,14);near(s.energy,7.35);return s;
};
async function actualSvg(p,filename){
 if(await tid(p,'btn-export-studio').isVisible())await tid(p,'btn-export-studio').click();
 else{await tid(p,'btn-tools-menu').click();await tid(p,'btn-export-studio-menu').click();}
 await tid(p,'tab-export-svg').click();await tid(p,'svg-preview-box').locator('svg').first().waitFor();
 const op=p.waitForEvent('download');await tid(p,'btn-download-svg').click();const a=await op, f=sheet(filename);await a.saveAs(f);
 const b=fs.readFileSync(f);assert.ok(!/\b(?:NaN|Infinity)\b/.test(b.toString()));
 const input=await p.evaluate(()=>window.__trial);assert.ok(input.some(x=>x[0]==='click'&&x[1]==='btn-download-svg'&&x[2]===true));
 return {path:filename,sha256:h(b),bytes:b.length,input};
}
const sample=(p,k='simulation-canvas')=>{
 const step=k==='sf-canvas'?p.getByRole('button',{name:'单步',exact:true}):tid(p,'topbar').getByTestId('btn-step');
 return async (a,b)=>{for(let i=a+1;i<=b;i++){await step.press('Enter');await wait(p,i/60,k);}await settle(p);return await state(p,k);};
};
const readContact=async (p,selector,clock,expected)=>{
 const loc=p.locator(selector).last();await loc.waitFor();
 const geometry=await loc.evaluate(e=>{
   const b=e.getBoundingClientRect();const typeset=e.querySelector('.katex-html')?.getBoundingClientRect();
   return {text:e.querySelector('annotation')?.textContent,scroll:e.scrollWidth,width:e.clientWidth,height:e.clientHeight,
     mathWidth:typeset?.width,mathLeft:typeset?.left,mathRight:typeset?.right,rowLeft:b.left,rowRight:b.right,
     font:getComputedStyle(e).fontSize};
 });
 assert.ok(typeof geometry.text==='string'&&geometry.text.includes(expected),JSON.stringify(geometry));
 assert.ok(geometry.scroll<=geometry.width+1&&geometry.mathLeft>=geometry.rowLeft-.5&&geometry.mathRight<=geometry.rowRight+.5,JSON.stringify(geometry));
 const t=Number(await tid(p,clock).getAttribute('data-sample-time'));return {geometry,t};
};
const webFormula='[data-testid=formula-card] [data-formula-id=contact] .pf-katex-row';
const fileFormula='[data-testid=sf-parameter-panel] [data-formula-id=contact] .pf-katex-row';
try{
 const delta=git('diff','--name-only',base,report.source,'--','apps/web','apps/singlefile-exporter','packages/export-studio','packages/sim-sdk','simulations/mech-spring-separation/diagram.ts','simulations/mech-spring-separation/engine.ts','simulations/mech-spring-separation/presets.ts','pnpm-lock.yaml');
 assert.equal(delta,'');
 report.productBlob=git('rev-parse',report.source+':simulations/mech-spring-separation/plugin.ts');
 const af=walk(dist);report.dist={sha256:h(JSON.stringify(af)),entry:h(fs.readFileSync(path.join(dist,'index.html'))),files:af.length};
 const was=r2('m08-horizontal-contact-worksheet.svg'),from=r2('m08-horizontal-user-scene.json');
 assert.equal(h(fs.readFileSync(was)),'aa384783dedf30659426a63f8ee5766e4ec1172333c11c6637dbf26960eee227');
 assert.equal(h(fs.readFileSync(from)),'8e7a544d4dae63c75681fd25c1a10acef2444221865cdb14284dd243532c2b75');
 if(phase==='before'){
   const manifest=JSON.parse(fs.readFileSync(path.join(dist,'t02-build-provenance.json')));
   assert.equal(manifest.source,old);
   assert.equal(report.dist.sha256,'bcde42ebd8ee9f83d19d7109a58a9e75d7afdbf342f84b2697b1286e20133f7b');
   assert.equal(report.dist.entry,manifest.indexSha256);
 }else assert.equal(fs.existsSync(path.join(dist,'t02-build-provenance.json')),false);
 const host=await startDistServer();server=host.server;origin=host.origin;br=await launchBrowser();report.browser=br.version();
 const neg=await stockPage();try{
   const values=await selectCustomNegative(neg.p);
   const output=await actualSvg(neg.p,phase+'-custom-compression-0.7.svg');
   if(phase==='after'){
     const before=fs.readFileSync(sheet('before-custom-compression-0.7.svg'));
     assert.ok(before.equals(fs.readFileSync(sheet(output.path))),'custom .7 m is forbidden to inherit the exact-stock style');
     output.beforeSha256=h(before);output.byteExact=true;
   }
   report.rows.customNegative={values,...output};
 }catch(e){report.rows.stopped=await record(neg.p,phase+'-custom-stopped.png');throw e;}finally{await neg.ctx.close();}
 if(phase==='after'){
   const a=await stockPage();try{
     const d=await actualSvg(a.p,'after-stock-horizontal-contact-worksheet.svg');
     const n=await browserPage({width:960,height:540},true);try{
       const {p}=n;
       await p.goto(pathToFileURL(sheet(d.path)).href,{waitUntil:'domcontentloaded'});await settle(p);
       assert.equal(new URL(p.url()).protocol,'file:');
       const image=await record(p,'after-stock-native-svg-960x540.png');
       const oldSvg=fs.readFileSync(was,'utf8');
       const vec=await p.evaluate(oldSvg=>{
         const mutable=['m₁','m₂','F₂₁','F弹'];
         const before=new DOMParser().parseFromString(oldSvg,'image/svg+xml').documentElement,after=document.querySelector('svg');
         const without=e=>[...e.children].filter(i=>!(i.localName==='text'&&mutable.includes(i.textContent))).map(i=>i.outerHTML);
         const bounds=e=>{const q=e.getBBox();return {x:q.x,r:q.x+q.width,y:q.y,b:q.y+q.height};};
         const boxes=[...after.querySelectorAll('polygon')].map(e=>[e,bounds(e)]).filter(([e])=>e.points.numberOfItems===4).map(([,b])=>b);
         const coil=[...after.querySelectorAll('polyline')].find(e=>e.points.numberOfItems===68);
         const getText=e=>Object.fromEntries([...e.querySelectorAll('text')].filter(i=>mutable.includes(i.textContent)).map(i=>[i.textContent,[Number(i.getAttribute('x')),Number(i.getAttribute('y'))]]));
         const glyphs=Object.fromEntries([...after.querySelectorAll('text')].filter(i=>mutable.includes(i.textContent)).map(i=>[i.textContent,bounds(i)]));
         const shafts=[...after.querySelectorAll('line[marker-end]')].map(x=>['x1','y1','x2','y2'].map(k=>Number(x.getAttribute(k))));
         return {sameApartFromLabels:JSON.stringify(without(before))===JSON.stringify(without(after)),beforeLabels:getText(before),afterLabels:getText(after),
           glyphs,boxes,coil:bounds(coil),shafts};
       },oldSvg);
       report.rows.stockSvg={...d,image,vec,baseEnforcedSha256:h(Buffer.from(oldSvg))};
       assert.equal(vec.sameApartFromLabels,true);
       assert.deepEqual(Object.keys(vec.glyphs).sort(),['F₂₁','F弹','m₁','m₂'].sort());
       for(const [i,key] of ['m₁','m₂'].entries()){
         const x=vec.glyphs[key],box=vec.boxes[i];assert.ok(x.x>box.x+3&&x.r<box.r-3&&x.y>box.y+3&&x.b<box.b-3);
       }
       for(const [key,b] of Object.entries(vec.glyphs)){
         assert.ok(!vec.shafts.some(([x,y,r,t])=>(x===r&&x>b.x&&x<b.r&&Math.max(y,t)>b.y&&Math.min(y,t)<b.b)||
              (y===t&&y>b.y&&y<b.b&&Math.max(x,r)>b.x&&Math.min(x,r)<b.r)),key+': avoids all true shaft centerlines');
       }
       assert.ok(vec.glyphs['F₂₁'].b<vec.coil.y-4);
     }finally{await n.ctx.close();}
   }catch(e){report.rows.stopped=await record(a.p,'stock-export-stopped.png');throw e;}finally{await a.ctx.close();}

   const web=await stockPage();try{
     const p=web.p;await tid(p,'btn-toggle-formula-values').click();
     const x=await readContact(p,webFormula,'spring-readouts','F_N=20.000');near(x.t,0);
     const step=sample(p);
     const at=await step(0,30);
     assert.equal(at.separated,1);near(at.normalForceN,0);near(at.gap,5.53146334849195e-7,1e-12);
     const f=await readContact(p,webFormula,'spring-readouts','d=5.53\\times 10^{-7}');near(f.t,at.t);
     report.rows.workbenchFormula={initial:x,at,final:f,original:await record(p,'after-stock-workbench-compact-formula.png'),
       trusted:await p.evaluate(()=>window.__trial.filter(x=>x[2]&&(x[1]==='btn-toggle-formula-values'||x[1]==='btn-step')).length)};
   }catch(e){report.rows.stopped=await record(web.p,'compact-workbench-stopped.png');throw e;}finally{await web.ctx.close();}
   const small=await stockPage({width:1024,height:768});try{
     const p=small.p;const u=tid(p,'btn-toggle-formula-values');await u.click();
     const r=await readContact(p,webFormula,'spring-readouts','F_N=20.000');near(r.t,0);
     report.rows.compactInitial={...r,original:await record(p,'after-stock-1024-workbench-compact-formula.png')};
   }catch(e){report.rows.stopped=await record(small.p,'small-workbench-stopped.png');throw e;}finally{await small.ctx.close();}
   const offline=await browserPage({width:1280,height:800},true);try{
     const target=sheet('after-stock-authored-file.html'), p=offline.p;
     execFileSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',model,'--preset',stock,'--preset-file',from,'--out',target],{stdio:'inherit'});
     const html=fs.readFileSync(target);assert.ok(html.length<3*1024*1024);
     await p.goto(pathToFileURL(target).href,{waitUntil:'domcontentloaded'});assert.equal(new URL(p.url()).protocol,'file:');
     await wait(p,0,'sf-canvas');await settle(p);
     const at=await sample(p,'sf-canvas')(0,30);
     assert.equal(at.separated,1);near(at.gap,5.53146334849195e-7,1e-12);
     const r=await readContact(p,fileFormula,'sf-spring-readouts','d=5.53\\times 10^{-7}');near(r.t,at.t);
     const loc=p.locator(fileFormula).last();await loc.scrollIntoViewIfNeeded();
     report.rows.changedFileFormula={...r,html:{bytes:html.length,sha256:h(html)},original:await record(p,'after-stock-file-compact-formula.png')};
   }catch(e){report.rows.stopped=await record(offline.p,'authored-file-stopped.png');throw e;}finally{await offline.ctx.close();}
 }
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.outside,[]);
 report.result='PASS_NATIVE_SCOPED_NOT_STRICT';
}catch(e){report.result='HOLD';report.error=String(e.stack??e);process.exitCode=1;}
finally{
 await br?.close();await new Promise(r=>server?.close(r)??r());
 fs.writeFileSync(sheet(phase+'-report.json'),JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify({phase,result:report.result,error:report.error,witnesses:Object.keys(report.rows)}));
}
