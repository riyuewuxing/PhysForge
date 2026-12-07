import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from '../../../scripts/visual-audit.mjs';
const model='builder-composite-em-field',out='artifacts/recovery-chat02-t2-c01-layer';
const cases=process.argv.includes('--all-c01')?['circle-magnetic-focusing','halfspace-rotating-circles','circle-scaling-circles','crossed-eb-cycloid','misconception-lorentz-work']:['crossed-eb-cycloid'];
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),hash=b=>createHash('sha256').update(b).digest('hex');
assert.equal(source,process.env.GITHUB_SHA);assert.equal(fs.existsSync('simulations/stse-em-launch-regen-brake'),false);
const build=JSON.parse(fs.readFileSync('apps/web/dist/t02-build-provenance.json'));assert.equal(source,build.source);
fs.mkdirSync(out,{recursive:true});const report={source,build,rows:[],external:[],errors:[],status:'HOLD'};
const save=()=>fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));
const {server,origin}=await startDistServer(),browser=await launchBrowser();
try{
 for(const id of cases){
 const row={id,status:'HOLD',files:[]};report.rows.push(row);
 const ctx=await browser.newContext({viewport:{width:1440,height:900},locale:'zh-CN',serviceWorkers:'block'}),page=await ctx.newPage();
 page.on('pageerror',e=>report.errors.push({id,message:e.message}));page.on('request',r=>{if(/^https?:/.test(r.url())&&new URL(r.url()).origin!==new URL(origin).origin)report.external.push(r.url());});
 const canvas=page.getByTestId('simulation-canvas');
 const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
 const read=()=>canvas.evaluate(c=>({t:Number(c.dataset.b1Time),particles:JSON.parse(c.dataset.b1RenderedParticles),view:JSON.parse(c.dataset.b1Viewport)}));
 const show=async()=>{if(!await page.getByTestId('btn-close-parameter-panel').isVisible())await page.getByTestId('rail-btn-parameters').click();const detail=page.locator('details summary').filter({hasText:'更多参数与图层'}).first();if(await detail.count()&&!await detail.evaluate(e=>e.parentElement.open))await detail.click();await settle();};
 const hide=async()=>{if(await page.getByTestId('btn-close-parameter-panel').isVisible())await page.getByTestId('btn-close-parameter-panel').click();await settle();};
 const shot=async tag=>{const name=id+'-'+tag+'.png',b=await page.screenshot({path:path.join(out,name)});row.files.push({name,sha256:hash(b)});};
 const raster=()=>canvas.evaluate(c=>{const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data,a=[];for(let y=0;y<c.height;y+=4)for(let x=0;x<c.width;x+=4){const i=(y*c.width+x)*4;a.push((d[i]<<16)|(d[i+1]<<8)|d[i+2]);}return {size:[c.width,c.height],a};});
 const delta=(a,b)=>{assert.deepEqual(a.size,b.size);return a.a.reduce((n,v,i)=>n+(v!==b.a[i]),0);};
 const same=(a,b)=>{assert.equal(a.t,b.t);assert.deepEqual(a.particles.particles.map(p=>[p.id,p.world,p.velocity,p.entryTime,p.exitTime]),b.particles.particles.map(p=>[p.id,p.world,p.velocity,p.entryTime,p.exitTime]));};
 try{
  await page.goto(origin+'/PhysForge/?model='+model+'&preset='+id,{waitUntil:'networkidle'});await page.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
  await show();await selectPreset(page,id,true);await show();
  const input=page.getByTestId('param-slider-initialSpeed');await input.scrollIntoViewIfNeeded();
  const old=Number(await input.inputValue());await input.press('ArrowRight');const after=Number(await input.inputValue());assert.ok(Math.abs(after-old-.01)<1e-8,'actual range step mismatch');
  row.range={before:old,after,step:await input.getAttribute('step')};
  await selectPreset(page,id,true);await hide();
  const play=page.getByTestId('topbar').getByTestId('btn-play-pause');await play.click();await page.waitForFunction(()=>Number(document.querySelector('[data-testid=simulation-canvas]')?.dataset.b1Time)>.65);
  if(await play.getAttribute('aria-label')==='暂停')await play.click();await settle();
  const beforeManual=await read();assert.ok(beforeManual.t>.65);await page.waitForTimeout(200);same(beforeManual,await read());
  // A real small pan explicitly requests a fixed camera. Auto framing otherwise
  // recomputes the visible layer bounds, invalidating pixelwise comparison.
  const box=await canvas.boundingBox();assert.ok(box);
  const x=box.x+box.width*.23,y=box.y+box.height*.32;
  assert.equal(await page.evaluate(([x,y])=>document.elementFromPoint(x,y)?.getAttribute('data-testid'),[x,y]),'simulation-canvas');
  await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+14,y+9,{steps:4});await page.mouse.up();await settle();
  const initial=await read();same(beforeManual,initial);assert.notDeepEqual(initial.view,beforeManual.view,'actual manual pan must change view');
  row.manualCamera=initial.view;
  // Preserve exact paused physical state across real layer switches.
  const on=await raster();await shot('trajectory-on');
  await show();const layer=page.locator('label').filter({hasText:'粒子连续轨迹'}).locator('input[type=checkbox]').first();
  await layer.scrollIntoViewIfNeeded();assert.ok(await layer.isChecked());await layer.uncheck();assert.equal(await layer.isChecked(),false);await hide();const off=await raster();same(initial,await read());assert.deepEqual((await read()).view,initial.view,'manual camera changed on layer off');await shot('trajectory-off');
  await show();await layer.check();assert.ok(await layer.isChecked());await hide();const again=await raster();same(initial,await read());assert.deepEqual((await read()).view,initial.view,'manual camera changed on layer restore');await shot('trajectory-restored');
  const disappearance=delta(on,off),restored=delta(on,again);
  assert.ok(disappearance>10,'real trajectory did not change raster');
  // A camera change from layer bounds is allowed; if it occurs, record it,
  // but require restored painted scene to match before after explicit camera reset.
  row.raster={disappearance,restored,sourceSize:on.size};
  assert.ok(restored<=Math.max(4,disappearance*.05),'restored layer raster differs with fixed manual camera');
  await page.getByTestId('topbar').getByTestId('btn-reset').click();await page.waitForFunction(()=>Number(document.querySelector('[data-testid=simulation-canvas]')?.dataset.b1Time)===0);
  row.status='PASS_SCOPED';
 }catch(e){row.error=String(e.stack??e);await shot('HOLD').catch(()=>{});}finally{await ctx.close();save();}
 }
 report.status=report.rows.length===cases.length&&report.rows.every(r=>r.status==='PASS_SCOPED')&&!report.external.length&&!report.errors.length?'PASS_SCOPED':'HOLD';assert.equal(report.status,'PASS_SCOPED');
}finally{await browser.close();await new Promise(r=>server.close(r));save();}
