import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const phase=process.argv[2];assert.ok(['before','after'].includes(phase));
const m='mech-kinematics-chase',id='brake-safe-margin';
const dir=path.resolve('artifacts/v4-m01-stock-brake-worksheet-r2'),prior=path.resolve('m01-r1-input'),dist='apps/web/dist';
const base='fa6a477cb1a75d15d6e8e050466b878eef902527',sealed='84a7db8422c593cd85748a2c4f38fad6e3549117';
const git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim(),h=b=>createHash('sha256').update(b).digest('hex');
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(x=>{
 const f=path.join(d,x.name);return x.isDirectory()?walk(f):x.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),h(fs.readFileSync(f))]];
});
const tid=(p,k)=>p.getByTestId(k),dst=f=>path.join(dir,f),arr=f=>path.join(prior,f);
const r={phase,base,source:git('rev-parse','HEAD'),priorNative:[47429770258,15893166360],
 scope:'Correct only stock worksheet glyphs. Initial and custom controls are real browser downloads; retained stopped fixture uses exact older physical state and the same renderer without repeating playback.',
 rows:{},errors:[],network:[]};
fs.mkdirSync(dir,{recursive:true});
let br,sv,origin;
const mapLabels=s=>s.replaceAll('|\\Delta x|=','d=').replaceAll('x_A=','x(A)=').replaceAll('x_B=','x(B)=').replaceAll('>v_A<','>v(A)<').replaceAll('>v_B<','>v(B)<');
const info=b=>({bytes:b.length,sha256:h(b)});
const state=p=>tid(p,'simulation-canvas').evaluate(e=>JSON.parse(e.dataset.chaseRendered||'null'));
const shot=async(p,f)=>{
 const b=await p.screenshot({type:'png'});fs.writeFileSync(dst(f),b);return {file:f,...info(b)};
};
async function page(view,offline=false){
 const c=await br.newContext({viewport:view,deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',acceptDownloads:true,offline});
 const p=await c.newPage();p.setDefaultTimeout(13000);
 p.on('pageerror',e=>r.errors.push(e.message));p.on('request',q=>{const u=q.url();if(/^https?:/.test(u)&&(offline||!u.startsWith(origin+'/')))r.network.push(u);});
 await p.addInitScript(()=>{
   window.__worksheetInputs=[];
   for(const k of ['keydown','click'])document.addEventListener(k,e=>{
     const n=e.target.closest('[data-testid]')?.dataset.testid;if(n)window.__worksheetInputs.push([k,n,e.isTrusted,e.key??null]);
   },true);
 });
 return {c,p};
}
async function stockPage(){
 const {c,p}=await page({width:1280,height:720});
 await p.goto(origin+'/PhysForge/?model='+m,{waitUntil:'domcontentloaded'});
 await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,m);
 await tid(p,'preset-select').selectOption(id);
 await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.chaseRendered||'null')?.xB===42);
 const s=await state(p);assert.equal(s.t,0);assert.equal(s.vA,20);assert.equal(s.vB,6);return {c,p};
}
async function openDrawer(p){
 if(await tid(p,'btn-export-studio').isVisible())await tid(p,'btn-export-studio').click();
 else{await tid(p,'btn-tools-menu').click();await tid(p,'btn-export-studio-menu').click();}
}
async function download(p,btn,name){
 const op=p.waitForEvent('download');await tid(p,btn).click();const d=await op;
 await d.saveAs(dst(name));const b=fs.readFileSync(dst(name));
 const i=await p.evaluate(()=>window.__worksheetInputs);
 assert.ok(i.some(a=>a[0]==='click'&&a[1]===btn&&a[2]===true));
 return {file:name,...info(b)};
}
async function rawTheater(svgPath,name){
 const view=await page({width:900,height:440},true);
 try{
   const p=view.p;await p.goto(pathToFileURL(svgPath).href,{waitUntil:'domcontentloaded'});assert.equal(new URL(p.url()).protocol,'file:');
   await p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);});
   const vector=await p.locator('svg').evaluate(e=>{
     const coords=e=>['x1','y1','x2','y2'].map(k=>Number(e.getAttribute(k)));
     return {size:[e.width.baseVal.value,e.height.baseVal.value],
        boxes:[...e.querySelectorAll('rect[stroke]')].map(q=>{const b=q.getBBox();return [b.x,b.y,b.width,b.height];}),
        arrows:[...e.querySelectorAll('line[marker-end]')].map(coords),
        labels:[...e.querySelectorAll('text')].map(q=>{const b=q.getBBox();return {text:q.textContent,box:[b.x,b.y,b.x+b.width,b.y+b.height]};})};
   });
   assert.deepEqual(vector.size,[900,440]);assert.equal(vector.boxes.length,2);
   assert.ok(vector.labels.every(x=>x.box[0]>=0&&x.box[1]>=0&&x.box[2]<=900&&x.box[3]<=440));
   return {original:await shot(p,name),vector};
 }finally{await view.c.close();}
}
try{
 const check=git('diff','--name-only',base,r.source,'--','apps/web','apps/singlefile-exporter','packages/export-studio','packages/sim-sdk',
   'simulations/mech-kinematics-chase/engine.ts','simulations/mech-kinematics-chase/presets.ts','pnpm-lock.yaml');
 assert.equal(check,'');r.modelBlob=git('rev-parse',r.source+':simulations/mech-kinematics-chase/plugin.ts');
 const beforeSvg=fs.readFileSync(arr('stock-brake-initial-worksheet.svg'));
 assert.equal(h(beforeSvg),'f02df4c188bd1f7d2939d69be326c6deaafa1de2a806409f12bc0ef3d269cf9c');
 const beforeLate=fs.readFileSync(arr('stock-brake-stopped-worksheet.svg'));
 assert.equal(h(beforeLate),'d79ee8aac96dd86468fa5961ad99dfaf60edcdf3742245cba8b6dbea1ee09b6c');
 const af=walk(dist);r.dist={digest:h(JSON.stringify(af)),index:h(fs.readFileSync(path.join(dist,'index.html'))),count:af.length};
 if(phase==='before'){
   const d=JSON.parse(fs.readFileSync(path.join(dist,'t02-build-provenance.json')));
   assert.equal(d.source,sealed);assert.equal(r.dist.digest,'bcde42ebd8ee9f83d19d7109a58a9e75d7afdbf342f84b2697b1286e20133f7b');assert.equal(d.indexSha256,r.dist.index);
 }else{assert.equal(fs.existsSync(path.join(dist,'t02-build-provenance.json')),false);}
 const host=await startDistServer();sv=host.server;origin=host.origin;br=await launchBrowser();r.browser=br.version();
 // One real unchanged control: edit only the clearance, do not play.
 const neg=await stockPage();try{
   const range=tid(neg.p,'param-slider-xB0');await range.waitFor();assert.equal(await range.inputValue(),'42');
   for(let i=0;i<6;i++)await range.press('ArrowRight');
   await neg.p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]').dataset.chaseRendered).xB===48);
   const s=await state(neg.p);assert.equal(s.t,0);assert.equal(s.minGap,48);
   await openDrawer(neg.p);await tid(neg.p,'tab-export-svg').click();
   const d=await download(neg.p,'btn-download-svg',phase+'-custom-48m.svg');
   r.rows.custom={state:s,...d};
   if(phase==='after'){
     const old=fs.readFileSync(dst('before-custom-48m.svg')), now=fs.readFileSync(dst(d.file));
     assert.ok(old.equals(now));
     r.rows.custom.byteExact=true;r.rows.custom.beforeSha256=h(old);
   }
 }catch(e){try{r.rows.customStopped=await shot(neg.p,phase+'-custom-stopped.png');}catch{}throw e;}finally{await neg.c.close();}
 if(phase==='after'){
   const {c,p}=await stockPage();try{
     await openDrawer(p);await tid(p,'tab-export-svg').click();
     const initial=await download(p,'btn-download-svg','after-stock-brake-initial-worksheet.svg');
     const newSvg=fs.readFileSync(dst(initial.file),'utf8');
     assert.equal(newSvg,mapLabels(beforeSvg.toString()),'all prior SVG bytes except the five known strings are exact');
     await tid(p,'tab-export-tikz').click();
     const tikz=await download(p,'btn-download-tikz','after-stock-brake-initial-worksheet.tex');
     const tex=fs.readFileSync(dst(tikz.file),'utf8');
     assert.match(tex,/\$d=42\.00 m\$/);assert.match(tex,/\$x\(A\)=0\.00 m\$/);assert.match(tex,/\$v\(A\)\$/);assert.ok(!tex.includes('\\Delta'));
     r.rows.stock={initial,tikz,beforeSvgSha256:h(beforeSvg),sameSvgApartFromLabels:true};
   }catch(e){try{r.rows.initialStopped=await shot(p,'after-initial-stopped.png');}catch{}throw e;}finally{await c.close();}
   r.rows.stock.native=await rawTheater(dst(r.rows.stock.initial.file),'after-stock-brake-initial-native-900x440.png');
   const stop=dst('after-retained-stopped-input.svg'), state=JSON.parse(fs.readFileSync(dst('retained-stopped-state-check.json'),'utf8'));
   const raw=fs.readFileSync(stop);
   assert.equal(raw.toString(),mapLabels(beforeLate.toString()),'no fresh playback; exact formerly downloaded stopped SVG geometry');
   assert.equal(state.actualR1.xA,58);assert.equal(state.actualR1.xB,75.875);assert.equal(state.actualR1.vA,0);
   const v=await rawTheater(stop,'after-retained-stopped-native-900x440.png');
   assert.equal(v.vector.arrows.length,1);assert.ok(v.vector.labels.some(x=>x.text==='v(B)'));
   assert.ok(!v.vector.labels.some(x=>x.text==='v(A)'));
   r.rows.retainedStopped={source:state,previous:h(beforeLate),new:info(raw),native:v,sameSvgApartFromLabels:true,noPlayback:true};
 }
 assert.deepEqual(r.errors,[]);assert.deepEqual(r.network,[]);
 r.result='PASS_NATIVE_SCOPED_NOT_STRICT';
}catch(e){r.result='HOLD';r.error=String(e.stack??e);process.exitCode=1;}
finally{
 await br?.close();await new Promise(q=>sv?.close(q)??q());
 fs.writeFileSync(dst(phase+'-report.json'),JSON.stringify(r,null,2)+'\n');
 console.log(JSON.stringify({phase,outcome:r.result,error:r.error,samples:Object.keys(r.rows)}));
}
