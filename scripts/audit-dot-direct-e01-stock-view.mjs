import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { launchBrowser,startDistServer } from './visual-audit.mjs';

const offline=process.argv[2]==='offline',host=offline?'file':'web',model='em-electrostatic-field';
const out='artifacts/dot-direct-e01-stock-view-'+host,id=offline?'sf-canvas':'simulation-canvas';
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
const report={source:process.env.GITHUB_SHA,model,host,status:'HOLD',rows:[],images:[],errors:[],reuse:['R77','R82'],scope:'stock static view and lifecycle only; no repeated dynamics; no physical device'};
const sha=x=>createHash('sha256').update(x).digest('hex');
fs.mkdirSync(out,{recursive:true});
const server=offline?null:await startDistServer(), browser=await launchBrowser();
async function run([preset,mode,name]){
 const c=await browser.newContext({offline,hasTouch:true,locale:'zh-CN',viewport:{width:1024,height:768},deviceScaleFactor:2,serviceWorkers:'block'}),page=await c.newPage();
 page.setDefaultTimeout(11000);
 const canvas=page.getByTestId(id),inputGroup=page.getByTestId('direct-scalar-'+name),press=l=>offline?l.tap():l.click();
 const frame=()=>canvas.evaluate(el=>JSON.parse(el.dataset.electroRendered||'null'));
 const shot=async label=>{const filename=preset+'-'+label+'.png';const b=await page.screenshot({path:out+'/'+filename});report.images.push({filename,sha256:sha(b),bytes:b.length});};
 const backing=()=>canvas.evaluate(el=>el.toDataURL('image/png')).then(sha);
 const paint=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
 page.on('pageerror',e=>report.errors.push({preset,error:e.message}));
 page.on('console',e=>{if(e.type()==='error')report.errors.push({preset,error:e.text()});});
 page.on('request',r=>{if(/^https?:/.test(r.url())&&(!server||!r.url().startsWith(server.origin+'/')))report.errors.push({preset,error:'unexpected external request'});});
 async function bound(tag){
   const m=await canvas.evaluate(el=>{const r=el.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,W:el.width,H:el.height,Vw:innerWidth,Vh:innerHeight,dpr:devicePixelRatio};});
   assert.ok(m.w>250&&m.h>225,tag+' visible classroom Canvas');
   assert.ok(m.x>=-1&&m.y>=-1&&m.x+m.w<=m.Vw+1&&m.y+m.h<=m.Vh+1,tag+' true viewport bounds '+JSON.stringify(m));
   assert.equal(m.dpr,2);assert.ok(Math.abs(m.W-2*m.w)<3&&Math.abs(m.H-2*m.h)<3,tag+' DPR2 backing pixels '+JSON.stringify(m));return m;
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
   if(!offline){
     const d=page.getByTestId('right-control-panel').locator('details').filter({hasText:'更多参数与图层'}).first();
     await d.waitFor({state:'visible'});
     if(!await d.evaluate(el=>el.open))await d.locator('summary').click();
   }
   const layer=offline?page.getByTestId('sf-layer-particle'):page.getByRole('checkbox',{name:'试探粒子及轨迹',exact:true});
   assert.equal(await layer.isChecked(),true,'authored layer on initially');
   await inputGroup.waitFor({state:'visible'});
   await page.mouse.move(1,1);await paint();
   const initial=await frame(),initialView=await bound('compact stock'),visible=await backing();
   await shot('1024-stock');
   await layer.uncheck();await paint();
   await inputGroup.waitFor({state:'hidden'});
   const hidden=await backing();
   assert.notEqual(hidden,visible,'native layer change must repaint real physics pixels');
   assert.deepEqual(await frame(),initial,'hiding layer never changes physical state');
   await layer.check();await inputGroup.waitFor({state:'visible'});await page.mouse.move(1,1);await paint();
   const restored=await backing();
   assert.equal(restored,visible,'exact painted state restored after showing native layer');
   assert.deepEqual(await frame(),initial);
   await shot('1024-layer-restored');
   if(offline)await press(page.getByRole('button',{name:'POE 遮罩',exact:true}));
   else {
     await page.getByTestId('btn-tools-menu').click();await page.getByTestId('btn-poe-mask').click();
     if(await page.getByTestId('btn-strobe').isVisible())await page.getByTestId('btn-tools-menu').click();
   }
   await inputGroup.waitFor({state:'hidden'});
   assert.deepEqual(await frame(),initial,'prediction event does not step, relocate, or change truth');
   await shot('1024-prediction');
   if(offline)await press(page.getByRole('button',{name:/POE 预测阶段/}));
   else await page.getByTestId('poe-mask-overlay').getByRole('button',{name:/揭晓观察/}).click();
   await inputGroup.waitFor({state:'visible'});await paint();
   assert.deepEqual(await frame(),initial,'reveal retains exact physical model state');
   if(offline){
     await press(page.getByRole('button',{name:'大屏模式',exact:true}));
     await page.locator('.big-screen-mode').waitFor({state:'visible'});
   }else{
     await page.getByTestId('btn-fullscreen-speech').click();
     await page.getByTestId('fullscreen-controls').waitFor({state:'visible'});
     const title=await page.getByTestId('fullscreen-title').boundingBox();
     assert.ok(title&&title.width>0&&title.height>0,'real presentation has readable title region');
   }
   await paint();const largeView=await bound('compact classroom display');await shot('1024-presentation');
   assert.deepEqual(await frame(),initial,'presentation only changes the view');
   if(offline){await press(page.getByRole('button',{name:'大屏模式',exact:true}));await page.locator('.big-screen-mode').waitFor({state:'detached'});}
   else{await page.getByTestId('btn-exit-fullscreen-speech').click();await page.getByTestId('btn-fullscreen-speech').waitFor({state:'visible'});}
   await page.setViewportSize({width:1440,height:900});await paint();
   const wideView=await bound('wide normal classroom');await shot('1440-restored');
   return {preset,mode,status:'PASS_SCOPED',fixture,layerReadback:{visible,hidden,restored},initialView,largeView,wideView,maskedAndRestored:true,time:initial.t};
 }catch(e){await shot('HOLD').catch(()=>{});return {preset,mode,status:'HOLD',error:String(e.stack||e)};}
 finally{await c.close();}
}
try{
 for(const row of groups)report.rows.push(await run(row));
 if(report.rows.every(x=>x.status==='PASS_SCOPED')&&report.errors.length===0)report.status='PASS_SCOPED';else process.exitCode=1;
}finally{fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));await browser.close();if(server)await new Promise(resolve=>server.server.close(resolve));}
