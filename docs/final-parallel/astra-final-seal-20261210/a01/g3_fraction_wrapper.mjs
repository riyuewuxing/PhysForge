import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { launchBrowser,startDistServer } from '../../../../scripts/visual-audit.mjs';

const W=Number(process.env.PF_WIDTH),H=({1024:571,1280:720,1729:863,1920:1080,2560:1440,3840:2160})[W],theme=process.env.PF_THEME;assert.ok(H&&['chalkboard','projector'].includes(theme));
const offline=process.argv[2]==='offline',host=offline?'file':'web',model='em-electrostatic-field';
const out='evidence/e01-'+host+'-'+W+'-'+theme,id=offline?'sf-canvas':'simulation-canvas';
const groups=[
 ['dipole-opposite-charges','dipole-point-charges','test-charge-ratio'],
 ['equal-same-sign-charges','dipole-point-charges','test-charge-ratio'],
 ['uniform-three-point-trisection','uniform-three-point','test-charge-ratio'],
 ['uniform-reordered-potential','uniform-three-point','test-charge-ratio'],
 ['uniform-equal-potential','uniform-three-point','test-charge-ratio'],
 ['deflection-capacitor-tube','deflection-tube','tube-entry-inputs'],
 ['deflection-plate-contact','deflection-tube','tube-entry-inputs'],
 ['deflection-negative-charge','deflection-tube','tube-entry-inputs'],
 ['deflection-neutral','deflection-tube','tube-entry-inputs']
];
const report={source:process.env.GITHUB_SHA,model,host,product:process.env.PF_PRODUCT,W,H,theme,status:'HOLD',rows:[],images:[],live:[],errors:[],reuse:['R77','R82','R90','R126','R129','R132'],scope:'G3 supplemental geometry trial, not committed layout. One representative physical classroom per formula family, measured native, overflow-open diagnostic, authored proposal. Native size/presentation/layer/viewport only; no new science claim here.'};
const sha=x=>createHash('sha256').update(x).digest('hex');
fs.mkdirSync(out,{recursive:true});
const server=offline?null:await startDistServer(), browser=await launchBrowser();
async function run([preset,mode,name]){
 const c=await browser.newContext({offline,hasTouch:true,locale:'zh-CN',viewport:{width:W,height:H},deviceScaleFactor:1,serviceWorkers:'block'}),page=await c.newPage();
 page.setDefaultTimeout(11000);
 await page.addInitScript(()=>{const a=CanvasRenderingContext2D.prototype.fillText;window.__e01ink={};CanvasRenderingContext2D.prototype.fillText=function(str,x,y,...rest){if(['simulation-canvas','sf-canvas'].includes(this.canvas.dataset.testid)&&(String(str).includes('0.18 s scale')||String(str).startsWith('E =')||String(str).includes(' V/m'))){const m=this.measureText(str),r=this.canvas.getBoundingClientRect(),t=this.getTransform();const sx=r.width/this.canvas.width,sy=r.height/this.canvas.height;window.__e01ink[str]={left:r.left+(t.a*(x-m.actualBoundingBoxLeft)+t.e)*sx,right:r.left+(t.a*(x+m.actualBoundingBoxRight)+t.e)*sx,top:r.top+(t.d*(y-m.actualBoundingBoxAscent)+t.f)*sy,bottom:r.top+(t.d*(y+m.actualBoundingBoxDescent)+t.f)*sy,at:performance.now()};}return Reflect.apply(a,this,[str,x,y,...rest]);};});

 const canvas=page.getByTestId(id),press=l=>offline?l.tap():l.click();
 const frame=()=>canvas.evaluate(el=>JSON.parse(el.dataset.electroRendered||'null'));
 const shot=async label=>{const filename=preset+'-'+label+'.png';const b=await page.screenshot({path:out+'/'+filename});report.images.push({filename,sha256:sha(b),bytes:b.length});};
 const paint=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
 page.on('pageerror',e=>report.errors.push({preset,error:e.message}));
 page.on('console',e=>{if(e.type()==='error')report.errors.push({preset,error:e.text()});});
 page.on('request',r=>{if(/^https?:/.test(r.url())&&(!server||!r.url().startsWith(server.origin+'/')))report.errors.push({preset,error:'unexpected external request'});});
 async function bound(tag){
   const m=await canvas.evaluate(el=>{const r=el.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,W:el.width,H:el.height,Vw:innerWidth,Vh:innerHeight,dpr:devicePixelRatio};});
   assert.ok(m.w>250&&m.h>225,tag+' visible classroom Canvas');
   assert.ok(m.x>=-1&&m.y>=-1&&m.x+m.w<=m.Vw+1&&m.y+m.h<=m.Vh+1,tag+' true viewport bounds '+JSON.stringify(m));
   assert.equal(m.Vw,W);assert.equal(m.Vh,H);assert.equal(m.dpr,1);
   assert.ok(Math.abs(m.W-m.w)<3&&Math.abs(m.H-m.h)<3,tag+' DPR1 backing pixels '+JSON.stringify(m));return m;
 }
 try{
   let fixture=null;
   if(offline){
     const file=path.resolve('inputs/a01-e01-field-file/'+preset+'.html');const bytes=fs.readFileSync(file);fixture={bytes:bytes.length,sha256:sha(bytes)};
     await page.goto(pathToFileURL(file).href);
     assert.equal(await page.evaluate(()=>navigator.onLine),false);
     assert.equal(await page.locator('[data-preset-id="'+preset+'"]').getAttribute('aria-pressed'),'true');
   }else{
     await page.goto(server.origin+'/PhysForge/?model='+model+'&preset='+preset);
     await page.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);const ps=page.getByTestId('preset-select');if(!await ps.isVisible())await page.getByTestId('rail-btn-parameters').click();assert.equal(await ps.inputValue(),preset);
   }
   await page.waitForFunction(({id,mode})=>{const s=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.electroRendered||'null');return s?.mode===mode&&s?.t===0;},{id,mode});
   if(theme==='projector'){
     if(offline){await press(page.getByRole('button',{name:'黑板深蓝',exact:true}));await page.getByRole('button',{name:'投影白底',exact:true}).waitFor({state:'visible'});}
     else{if(!await page.getByTestId('btn-theme').isVisible())await page.getByTestId('btn-tools-menu').click();await page.getByTestId('btn-theme').click();if(await page.getByTestId('tools-menu').isVisible())await page.getByTestId('btn-tools-menu').click();await page.waitForFunction(()=>document.documentElement.dataset.theme==='projector');}
   }else{if(offline)assert.ok(await page.getByRole('button',{name:'黑板深蓝',exact:true}).isVisible());else assert.equal(await page.locator('html').getAttribute('data-theme'),'chalkboard');}
   await paint();
   const initial=await frame(),initialView=await bound('UHD stock');
   let studioInk=null,nativeGlyph=null;
   if(mode==='uniform-three-point'){
     studioInk=await page.evaluate(()=>{const handles=[...document.querySelectorAll('button[data-testid^="direct-scalar-"][aria-expanded]')].filter(x=>x.offsetWidth&&x.offsetHeight).map(x=>({id:x.dataset.testid,r:x.getBoundingClientRect()}));const pairs=[];for(const [text,ink] of Object.entries(window.__e01ink??{}))for(const {id,r} of handles){const dx=Math.min(ink.right,r.right)-Math.max(ink.left,r.left),dy=Math.min(ink.bottom,r.bottom)-Math.max(ink.top,r.top);if(Math.min(dx,dy)>0)pairs.push({text,id,overlap:dx*dy});}return {recorded:Object.keys(window.__e01ink??{}),handles:handles.map(x=>x.id),intersections:pairs};});assert.ok(studioInk.handles.includes('direct-scalar-test-charge-ratio')&&studioInk.recorded.some(x=>x.includes('0.18 s scale')),'native target and actual recorded legend required');assert.deepEqual(studioInk.intersections,[],'actual label ink under trusted native owner: '+JSON.stringify(studioInk));
   }

   assert.equal(initial.t,0);
   let native=null,heading=null,formula=null;
   if(offline){
     await press(page.getByRole('button',{name:'大屏模式',exact:true}));
     await page.locator('.big-screen-mode').waitFor({state:'visible'});
   }else{
     await page.evaluate(()=>{
       const button=document.querySelector('[data-testid="btn-fullscreen-speech"]');
       if(!button)throw new Error('Missing the real presentation entry');
       button.addEventListener('click',event=>{
         window.__e01NativeFullscreen=event.isTrusted?document.documentElement.requestFullscreen({navigationUI:'hide'})
           .then(()=>({ok:!!document.fullscreenElement,element:document.fullscreenElement?.tagName}))
           .catch(error=>({ok:false,error:String(error)})):Promise.resolve({ok:false,error:'untrusted event'});
       },{capture:true,once:true});
     });
     await press(page.getByTestId('btn-fullscreen-speech'));
     await page.getByTestId('fullscreen-controls').waitFor({state:'visible'});
     native=await page.evaluate(async()=>await window.__e01NativeFullscreen??{ok:false,error:'no trusted browser click'});
     assert.equal(native.ok,true,JSON.stringify(native));
     assert.equal(await page.evaluate(()=>document.fullscreenElement?.tagName),'HTML');
     heading=await page.getByTestId('fullscreen-title').evaluate(el=>{
       const r=el.getBoundingClientRect(),s=getComputedStyle(el);
       return {x:r.x,y:r.y,w:r.width,h:r.height,scrollWidth:el.scrollWidth,clientWidth:el.clientWidth,text:el.innerText,fontsize:s.fontSize};
     });
     assert.ok(heading.text&&heading.w>0&&heading.h>0&&heading.x>=0&&heading.y>=0&&heading.x+heading.w<=W+1&&heading.y+heading.h<=H+1,
       'presentation title visible in native browser fullscreen '+JSON.stringify(heading));
     if(heading.clientWidth>0)assert.ok(heading.scrollWidth<=heading.clientWidth+1,'presentation title ancestor overflows its measured region');
     const f=page.getByTestId('fullscreen-formula');
     if(await f.isVisible())formula=await f.boundingBox();
   }
   assert.equal(host,'web');
   const [formulaId,vars]=({'dipole-point-charges':['two-charge-potential',['q1MicroC','q2MicroC']],'uniform-three-point':['three-point-field',['phiA','phiB','phiC']],'deflection-tube':['deflection-acceleration',['testChargeRatio','uDeflectV']]})[mode];
   const tile=page.getByTestId('live-formula-'+formulaId);
   const first=await page.getByTestId('fullscreen-formula').evaluate(el=>({now:performance.now(),live:!!el.querySelector('[data-testid=live-formula-card]'),tiles:[...el.querySelectorAll('[data-formula-id]')].map(n=>n.dataset.formulaId)}));
   await tile.locator('.katex-html').waitFor({state:'visible'});
   await page.evaluate(async()=>{await document.fonts.ready;const f=()=>new Promise(requestAnimationFrame);await f();await f();await Promise.all(document.getAnimations().filter(a=>a.playState==='running'&&a.effect?.getComputedTiming().endTime<1200).map(a=>a.finished.catch(()=>{})));await f();});
   const readLive=()=>tile.evaluate(el=>{
    const ink=[],risk=[];let glyphs=0;
    for(const x of el.querySelectorAll('.katex-html span')){
     if(x.children.length||!x.textContent.trim()||!x.getBoundingClientRect().width)continue;
     const r=x.getBoundingClientRect();let L=0,T=0,R=innerWidth,B=innerHeight;glyphs++;
     for(let a=x.parentElement;a;a=a.parentElement){const s=getComputedStyle(a),b=a.getBoundingClientRect();if(s.overflowY!=='visible'){T=Math.max(T,b.top);B=Math.min(B,b.bottom);}if(s.overflowX!=='visible'){L=Math.max(L,b.left);R=Math.min(R,b.right);}}
     if(r.left<L-1||r.right>R+1||r.top<T-1||r.bottom>B+1)risk.push({token:x.textContent,clipping:[L-r.left,r.right-R,T-r.top,r.bottom-B]});
    }
    for(const n of el.querySelectorAll('.katex-html [data-param]')){const b=n.getBoundingClientRect();if(!b.width||!b.height)continue;ink.push(n.dataset.param)}
    return {now:performance.now(),glyphs,risk,ink,width:el.clientWidth,scroll:el.scrollWidth,title:el.closest('[data-formula-id]')?.querySelector('div')?.textContent,readout:document.querySelector('[data-testid=stage-formula-values]')?.textContent};
   });
   const source=await readLive();
   const interactiveBox=()=>tile.evaluate(el=>{
     const box=n=>{const b=n.getBoundingClientRect();return {x:b.x,y:b.y,w:b.width,h:b.height,b:b.bottom,r:b.right};};
     return [...el.querySelectorAll('.katex-html [data-param]')].filter(n=>n.offsetWidth).map(n=>({param:n.dataset.param,display:getComputedStyle(n.closest('.pf-live-var')).display,border:getComputedStyle(n.closest('.pf-live-var')).borderBottom,box:box(n.closest('.pf-live-var')),children:[...n.querySelectorAll('span')].filter(t=>!t.children.length&&t.textContent.trim()&&t.offsetWidth).map(t=>{const b=box(t);return {s:t.textContent,position:b,owner:document.elementFromPoint(b.x+b.w/2,b.y+b.h/2)?.closest('[data-param]')?.dataset.param??null};})}));
   });
   const originalTargets=await interactiveBox();
   const original=await tile.boundingBox();const initialInk=await tile.evaluate(el=>({rect:el.querySelector('.katex').getBoundingClientRect().toJSON(),font:getComputedStyle(el.querySelector('.katex')).fontSize}));
   await shot('base');
   const records=[];
   for (const [name,rule] of Object.entries({"block":"/* E01 uses a responsive formula font inside a horizontal scroller.\n   Reserve the actual descent of subscripts and denominator line boxes\n   rather than reducing notation, removing overflow or suppressing inputs. */\n@media(min-width:900px) and (orientation:landscape){\n  [data-model-id=\"em-electrostatic-field\"] [data-testid=\"fullscreen-formula\"] :is([data-testid=\"live-formula-deflection-acceleration\"], [data-testid=\"live-formula-two-charge-potential\"]) .katex-display > .katex { padding-block-end:.25em; }\n  [data-model-id=\"em-electrostatic-field\"] [data-testid=\"fullscreen-formula\"] [data-testid=\"live-formula-deflection-acceleration\"] .katex-html .pf-live-var:has([data-param=\"testChargeRatio\"]) { display:inline-block; }\n}","descend":"/* E01 uses a responsive formula font inside a horizontal scroller.\n   Reserve the actual descent of subscripts and denominator line boxes\n   rather than reducing notation, removing overflow or suppressing inputs. */\n@media(min-width:900px) and (orientation:landscape){\n  [data-model-id=\"em-electrostatic-field\"] [data-testid=\"fullscreen-formula\"] :is([data-testid=\"live-formula-deflection-acceleration\"], [data-testid=\"live-formula-two-charge-potential\"]) .katex-display > .katex { padding-block-end:.25em; }\n  [data-model-id=\"em-electrostatic-field\"] [data-testid=\"fullscreen-formula\"] [data-testid=\"live-formula-deflection-acceleration\"] .katex-html .pf-live-var:has([data-param=\"testChargeRatio\"]) { padding-block-end:.8em; }\n}","paint":"/* E01 uses a responsive formula font inside a horizontal scroller.\n   Reserve the actual descent of subscripts and denominator line boxes\n   rather than reducing notation, removing overflow or suppressing inputs. */\n@media(min-width:900px) and (orientation:landscape){\n  [data-model-id=\"em-electrostatic-field\"] [data-testid=\"fullscreen-formula\"] :is([data-testid=\"live-formula-deflection-acceleration\"], [data-testid=\"live-formula-two-charge-potential\"]) .katex-display > .katex { padding-block-end:.25em; }\n  [data-model-id=\"em-electrostatic-field\"] [data-testid=\"fullscreen-formula\"] [data-testid=\"live-formula-deflection-acceleration\"] .katex-html .pf-live-var:has([data-param=\"testChargeRatio\"]) { position:relative; border-bottom-color:transparent; }\n  [data-model-id=\"em-electrostatic-field\"] [data-testid=\"fullscreen-formula\"] [data-testid=\"live-formula-deflection-acceleration\"] .katex-html .pf-live-var:has([data-param=\"testChargeRatio\"])::after { content:''; position:absolute; left:5%; right:5%; bottom:-.66em; border-bottom:1px dashed currentColor; pointer-events:none; }\n}"})){
    const altered=await page.addStyleTag({content:rule});await paint();
    records.push({name,boxes:await interactiveBox(),live:await readLive()});await shot(name);
    await altered.evaluate(el=>el.remove());await paint();
   }
   await page.addStyleTag({content:"/* E01 uses a responsive formula font inside a horizontal scroller.\n   Reserve the actual descent of subscripts and denominator line boxes\n   rather than reducing notation, removing overflow or suppressing inputs. */\n@media(min-width:900px) and (orientation:landscape){\n  [data-model-id=\"em-electrostatic-field\"] [data-testid=\"fullscreen-formula\"] :is([data-testid=\"live-formula-deflection-acceleration\"], [data-testid=\"live-formula-two-charge-potential\"]) .katex-display > .katex { padding-block-end:.25em; }\n  [data-model-id=\"em-electrostatic-field\"] [data-testid=\"fullscreen-formula\"] [data-testid=\"live-formula-deflection-acceleration\"] .katex-html .pf-live-var:has([data-param=\"testChargeRatio\"]) { display:inline-block; }\n}"});await paint();
   const live=await readLive();
   const finalInk=await tile.evaluate(el=>({rect:el.querySelector('.katex').getBoundingClientRect().toJSON(),font:getComputedStyle(el.querySelector('.katex')).fontSize}));
   const settled={first,source,original,initialInk,finalInk,originalTargets,records,live,formulaId};
   report.live.push({preset,settled});
   assert.equal(finalInk.font,initialInk.font);assert.equal(live.glyphs,source.glyphs);assert.equal(live.readout,source.readout);assert.ok(live.scroll<=live.width+1);assert.deepEqual(await frame(),initial);
   assert.deepEqual([...new Set(live.ink)].sort(),vars.sort(),'interactive variables');assert.ok(live.glyphs>0&&live.readout);assert.deepEqual(live.risk,[],'final authored live formula clipped');
   formula=await page.getByTestId('fullscreen-formula').boundingBox();
   await paint();const largeView=await bound('UHD presentation');await shot('presentation');
   if(!offline){nativeGlyph=await page.evaluate(()=>{const root=document.querySelector('[data-testid=stage-formula-values]');if(!root)return {glyphs:0,clipped:['missing']};const clipped=[];let glyphs=0;for(const x of root.querySelectorAll('.katex-html span')){if(x.children.length||!x.textContent.trim()||!x.getBoundingClientRect().width)continue;glyphs++;const r=x.getBoundingClientRect();let L=0,T=0,R=innerWidth,B=innerHeight;for(let a=x.parentElement;a;a=a.parentElement){const s=getComputedStyle(a),b=a.getBoundingClientRect();if(s.overflowY!=='visible'){T=Math.max(T,b.top);B=Math.min(B,b.bottom);}if(s.overflowX!=='visible'){L=Math.max(L,b.left);R=Math.min(R,b.right);}}if(r.left<L-1||r.right>R+1||r.top<T-1||r.bottom>B+1)clipped.push({row:x.closest('[data-readout-id]')?.dataset.readoutId,glyph:x.textContent,clipPx:[L-r.left,r.right-R,T-r.top,r.bottom-B]});}return {glyphs,clipped};});assert.ok(nativeGlyph.glyphs>0);assert.deepEqual(nativeGlyph.clipped,[],'actual glyph clipping, not just panel bounds: '+JSON.stringify(nativeGlyph));}
   assert.deepEqual(await frame(),initial,'presentation only changes the view');
   if(offline){
     await press(page.getByRole('button',{name:'大屏模式',exact:true}));
     await page.locator('.big-screen-mode').waitFor({state:'detached'});
   }else{
     await press(page.getByTestId('btn-exit-fullscreen-speech'));
     await page.getByTestId('btn-fullscreen-speech').waitFor({state:'visible'});
     await page.evaluate(async()=>{if(document.fullscreenElement)await document.exitFullscreen();});
     await page.waitForFunction(()=>!document.fullscreenElement);
   }
   await paint();
   const exitView=await bound('UHD restored');
   assert.deepEqual(await frame(),initial,'exiting presentation preserves exact physical state');
   await shot('restored');
   return {preset,mode,status:'PASS_SCOPED',fixture,native,heading,formula,initialView,largeView,exitView,studioInk,nativeGlyph,time:initial.t};
 }catch(e){await shot('HOLD').catch(()=>{});return {preset,mode,status:'HOLD',error:String(e.stack||e)};}
 finally{await c.close();}
}
try{
 for(const row of [groups[5]])report.rows.push(await run(row));
 if(report.rows.every(x=>x.status==='PASS_SCOPED')&&report.errors.length===0)report.status='PASS_SCOPED';else process.exitCode=1;
}finally{fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));await browser.close();if(server)await new Promise(resolve=>server.server.close(resolve));}
