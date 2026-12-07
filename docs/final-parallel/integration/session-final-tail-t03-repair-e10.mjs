import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer,selectPreset} from '../../../scripts/visual-audit.mjs';

const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const product='97229ebbf2223f785ebc0f375100affe52f87bc3';
assert.equal(source,process.env.GITHUB_SHA);
assert.ok(!fs.existsSync('simulations/stse-em-launch-regen-brake'));
const group=process.env.PF_E10_GROUP??'compact';
const matrix={compact:[[1024,571],[1366,768]],wide:[[1920,1080],[3840,2160]],portrait:[[390,844],[768,1024]]};
assert.ok(matrix[group]);
const out='artifacts/final-tail-t03-repair-e10';fs.mkdirSync(out,{recursive:true});
const report={source,product,group,scope:'ACTUAL_FINITE_SOLENOID_STAGE_VIEWPORT_OVERLAY_BODY_DOMAIN_OWNERSHIP',rows:[]};
const save=()=>fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));
const {server,origin}=await startDistServer(),browser=await launchBrowser();
const model='em-3d-magnetic-fields',preset='finite-solenoid-3d';
const hash=b=>createHash('sha256').update(b).digest('hex');
const settle=async p=>{await p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame)});await p.waitForTimeout(350)};
const read=p=>p.evaluate(()=>{
 const el=id=>document.querySelector('[data-testid="'+id+'"]');
 const stage=el('three-stage-container'),panel=el('fullscreen-formula');
 const rect=e=>{if(!e)return null;const r=e.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height}};
 return {state:JSON.parse(stage?.dataset.magneticRendered??'null'),fit:JSON.parse(stage?.dataset.e10SolenoidBounds??'null'),projection:JSON.parse(stage?.dataset.e10ParticleProjection??'null'),automatic:stage?.dataset.e10AutoFit,meridian:Number(stage?.dataset.e10MeridianCount),context:Number(stage?.dataset.e10ContextCount),hero:el('app-shell')?.dataset.e10CompactHero??null,layout:panel?.dataset.layout,stage:rect(stage),canvas:rect(stage?.querySelector('canvas')),panel:rect(panel),legend:rect(el('e10-legend-stack')),dock:rect(el('fullscreen-controls')),title:rect(el('fullscreen-title')),axis:rect(el('three-axis-widget')),theme:document.documentElement.dataset.theme,detailOpen:el('e10-formula-detail')?.open??null,errors:document.querySelectorAll('.katex-error').length};
});
const intersect=(a,b)=>a&&b?Math.max(0,Math.min(a.right,b.right)-Math.max(a.left,b.left))*Math.max(0,Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)):0;
const inside=(b,w,h)=>b.visible&&b.left>=-1&&b.top>=-1&&b.right<=w+1&&b.bottom<=h+1;
async function waitFit(page,mode){
 await page.waitForFunction(mode=>{
  const stage=document.querySelector('[data-testid="three-stage-container"]'),r=stage?.getBoundingClientRect(),f=JSON.parse(stage?.dataset.e10SolenoidBounds??'null');
  if(!f||f.mode!==mode||!r||Math.abs(f.viewport.width-r.width)>2||Math.abs(f.viewport.height-r.height)>2)return false;
  const shell=document.querySelector('[data-testid="app-shell"]'),p=document.querySelector('[data-testid="fullscreen-formula"]')?.getBoundingClientRect();
  if(shell?.dataset.e10CompactHero==='true'){
   if(!p||!f.overlays.some(a=>Math.abs(a.left-(p.left-r.left))<1&&Math.abs(a.bottom-(p.bottom-r.top))<1))return false;
  }
  return true;
 },mode,{timeout:20000});
 await settle(page);
}
try{
 for(const [width,height] of matrix[group])for(const theme of ['chalkboard','projector']){
  const row={width,height,theme,status:'NOT_RUN',checks:[],files:[],errors:[],external:[]};report.rows.push(row);
  const check=(name,condition)=>{row.checks.push({name,pass:!!condition});assert.ok(condition,name)};
  const ctx=await browser.newContext({viewport:{width,height},locale:'zh-CN',deviceScaleFactor:1,serviceWorkers:'block'});
  const page=await ctx.newPage();page.setDefaultTimeout(20000);
  page.on('pageerror',e=>row.errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')row.errors.push(m.text())});
  page.on('response',r=>{if(r.status()>=400)row.errors.push(r.status()+' '+r.url())});
  page.on('request',r=>{if(/^https?:/.test(r.url())&&new URL(r.url()).origin!==new URL(origin).origin)row.external.push(r.url())});
  const shot=async tag=>{await settle(page);const name=width+'x'+height+'--'+theme+'--'+tag+'.png',b=await page.screenshot({path:out+'/'+name,timeout:20000});row.files.push({name,sha256:hash(b)})};
  const mode=async name=>{await page.getByTestId('e10-frame-'+name).click();await waitFit(page,name);return read(page)};
  try{
   await page.goto(origin+'/PhysForge/?model='+model+'&preset='+preset,{waitUntil:'domcontentloaded'});
   await page.waitForFunction(id=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===id,model);
   if(!await page.getByTestId('right-control-panel').isVisible())await page.getByTestId('rail-btn-parameters').click();
   await selectPreset(page,preset,true);assert.equal(await page.getByTestId('preset-select').inputValue(),preset);
   if(await page.evaluate(()=>document.documentElement.dataset.theme)!==theme){
    await page.getByTestId('btn-tools-menu').click();await page.getByTestId('btn-theme').click();
    await page.waitForFunction(t=>document.documentElement.dataset.theme===t,theme);
    if(await page.getByTestId('tools-menu').isVisible())await page.getByTestId('btn-tools-menu').click();
   }
   await page.getByTestId('btn-fullscreen-speech').click();await page.getByTestId('btn-exit-fullscreen-speech').waitFor({state:'visible'});
   await page.waitForFunction(()=>document.querySelector('[data-testid="three-stage-container"]')?.dataset.magneticRendered);
   row.body=await mode('body');await shot('body');
   const hero=group!=='portrait';
   check('exact mode/theme',row.body.state.geometryType==='finite-solenoid'&&row.body.theme===theme);
   check('true body geometry',row.body.fit.bodySamples>0&&row.body.fit.samples>row.body.fit.bodySamples&&row.body.meridian>0&&row.body.context>0);
   check('body inside viewport and measured overlays clear',inside(row.body.fit.body,row.body.fit.viewport.width,row.body.fit.viewport.height)&&row.body.fit.fitOverlaps===0);
   check('formula parse',row.body.errors===0);
   if(hero){
    check('seamless real canvas covers full viewport',row.body.hero==='true'&&row.body.layout==='overlay'&&Math.abs(row.body.stage.width-width)<=2&&Math.abs(row.body.canvas.width-width)<=2&&Math.abs(row.body.stage.height-height)<=2);
    check('legend card and transport clear',intersect(row.body.legend,row.body.panel)===0&&intersect(row.body.dock,row.body.panel)===0&&intersect(row.body.title,row.body.panel)===0);
   }else check('portrait remains real dock',row.body.hero===null&&row.body.layout==='docked'&&intersect(row.body.stage,row.body.panel)===0);
   row.domain=await mode('domain');await shot('domain');
   check('whole physical sample set retained',row.domain.fit.fitSamples===row.domain.fit.samples&&row.domain.fit.samples===row.body.fit.samples);
   check('whole-domain fit inside viewport and overlays clear',inside(row.domain.fit.bounds,row.domain.fit.viewport.width,row.domain.fit.viewport.height)&&row.domain.fit.fitOverlaps===0);
   check('camera mode does not change physics',JSON.stringify(row.domain.state)===JSON.stringify(row.body.state));
   row.bodyReturn=await mode('body');
   check('body mode returned',row.bodyReturn.fit.fitSamples===row.bodyReturn.fit.bodySamples&&row.bodyReturn.fit.fitOverlaps===0);
   if(hero){
    const detail=page.getByTestId('e10-formula-detail');await detail.locator('summary').click();
    await waitFit(page,'body');row.expanded=await read(page);await shot('details');
    check('details remain full-stage overlay',row.expanded.detailOpen&&row.expanded.layout==='overlay'&&row.expanded.stage.width===row.body.stage.width);
    check('expanded fit/legend clear',row.expanded.fit.fitOverlaps===0&&intersect(row.expanded.legend,row.expanded.panel)===0);
    const token=detail.locator('.pf-live-var').first();await token.waitFor({state:'visible'});await token.scrollIntoViewIfNeeded();
    check('live token actual hit',await token.evaluate(e=>{const r=e.getBoundingClientRect(),h=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return e.contains(h)}));
    const readout=detail.locator('[data-readout-id="biot-savart-lorentz"]');await readout.waitFor({state:'visible'});await readout.scrollIntoViewIfNeeded();
    check('actual readout inside formula card',await readout.evaluate(e=>{const r=e.getBoundingClientRect(),p=e.closest('[data-testid="fullscreen-formula"]').getBoundingClientRect();return r.top>=p.top-1&&r.bottom<=p.bottom+1&&e.querySelectorAll('.katex-error').length===0}));
    await detail.locator('summary').scrollIntoViewIfNeeded();await detail.locator('summary').click();await waitFit(page,'body');
    row.closed=await read(page);check('collapsed still real overlay',!row.closed.detailOpen&&row.closed.fit.fitOverlaps===0);
    check('formula disclosure does not change state',JSON.stringify(row.closed.state)===JSON.stringify(row.body.state));
   }
   if(width===1024||width===1920){
    const s=await read(page),point={x:s.stage.left+Math.round(s.stage.width*.48),y:s.stage.top+Math.round(s.stage.height*.47)};
    await page.mouse.move(point.x,point.y);await page.mouse.down();await page.mouse.move(point.x+42,point.y+19,{steps:12});await page.mouse.up();
    await page.waitForFunction(()=>document.querySelector('[data-testid="three-stage-container"]')?.dataset.e10AutoFit==='false');
    row.manual=await read(page);await shot('manual');
    check('manual camera ownership preserved and physical state unchanged',row.manual.automatic==='false'&&JSON.stringify(row.manual.state)===JSON.stringify(s.state));
    row.restored=await mode('body');check('explicit frame regains auto ownership',row.restored.automatic==='true'&&row.restored.fit.fitOverlaps===0);
   }
   check('no runtime or network errors',row.errors.length===0&&row.external.length===0);
   row.status='PASS';
  }catch(e){row.status='FAIL';row.errors.push(String(e));try{row.failure=await read(page);await shot('failure')}catch{}}
  finally{await ctx.close();save();console.log(JSON.stringify({width,height,theme,status:row.status,checks:row.checks.length,errors:row.errors}));}
 }
}finally{await browser.close();await new Promise(r=>server.close(r));save()}
assert.equal(report.rows.length,matrix[group].length*2);
assert.ok(report.rows.every(r=>r.status==='PASS'),'E10 exact overlay/ownership failed');
