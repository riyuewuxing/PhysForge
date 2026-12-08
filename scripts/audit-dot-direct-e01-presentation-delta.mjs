import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { launchBrowser,startDistServer } from './visual-audit.mjs';

const offline=process.argv[2]==='offline',host=offline?'file':'web',model='em-electrostatic-field';
const out='artifacts/dot-direct-e01-presentation-delta-'+host,id=offline?'sf-canvas':'simulation-canvas';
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
const report={source:process.env.GITHUB_SHA,model,host,status:'HOLD',rows:[],images:[],errors:[],reuse:['R77','R82','R90','R126','R129','R132'],scope:'new 3840x2160 browser presentation or file large-display only; compact/layer/POE/dynamics and generic camera measurements are not repeated'};
const sha=x=>createHash('sha256').update(x).digest('hex');
fs.mkdirSync(out,{recursive:true});
const server=offline?null:await startDistServer(), browser=await launchBrowser();
async function run([preset,mode,name]){
 const c=await browser.newContext({offline,hasTouch:true,locale:'zh-CN',viewport:{width:3840,height:2160},deviceScaleFactor:1,serviceWorkers:'block'}),page=await c.newPage();
 page.setDefaultTimeout(11000);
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
   assert.equal(m.Vw,3840);assert.equal(m.Vh,2160);assert.equal(m.dpr,1);
   assert.ok(Math.abs(m.W-m.w)<3&&Math.abs(m.H-m.h)<3,tag+' DPR1 backing pixels '+JSON.stringify(m));return m;
 }
 try{
   let fixture=null;
   if(offline){
     const file=path.resolve('artifacts/direct-offline-html/e01-stock.html');const bytes=fs.readFileSync(file);fixture={bytes:bytes.length,sha256:sha(bytes)};
     await page.goto(pathToFileURL(file).href);
     await press(page.locator('[data-preset-id="'+preset+'"]'));
     assert.equal(await page.locator('[data-preset-id="'+preset+'"]').getAttribute('aria-pressed'),'true');
   }else{
     await page.goto(server.origin+'/PhysForge/?model='+model);
     await page.getByTestId('preset-select').selectOption(preset);
   }
   await page.waitForFunction(({id,mode})=>{const s=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.electroRendered||'null');return s?.mode===mode&&s?.t===0;},{id,mode});
   await paint();
   const initial=await frame(),initialView=await bound('UHD stock');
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
     assert.ok(heading.text&&heading.w>0&&heading.h>0&&heading.x>=0&&heading.y>=0&&heading.x+heading.w<=3841&&heading.y+heading.h<=2161,
       'presentation title visible in native browser fullscreen '+JSON.stringify(heading));
     if(heading.clientWidth>0)assert.ok(heading.scrollWidth<=heading.clientWidth+1,'presentation title ancestor overflows its measured region');
     const f=page.getByTestId('fullscreen-formula');
     if(await f.isVisible())formula=await f.boundingBox();
   }
   await paint();const largeView=await bound('UHD presentation');await shot('2160-presentation');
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
   await shot('2160-restored');
   return {preset,mode,status:'PASS_SCOPED',fixture,native,heading,formula,initialView,largeView,exitView,time:initial.t};
 }catch(e){await shot('HOLD').catch(()=>{});return {preset,mode,status:'HOLD',error:String(e.stack||e)};}
 finally{await c.close();}
}
try{
 for(const row of groups)report.rows.push(await run(row));
 if(report.rows.every(x=>x.status==='PASS_SCOPED')&&report.errors.length===0)report.status='PASS_SCOPED';else process.exitCode=1;
}finally{fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));await browser.close();if(server)await new Promise(resolve=>server.server.close(resolve));}
