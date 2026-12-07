import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from '../../../scripts/visual-audit.mjs';
const model='builder-composite-em-field',out='artifacts/recovery-chat02-t2-c01-direct';
const cases=[['circle-magnetic-focusing',2.4,0],['halfspace-rotating-circles',2.2,0],['circle-scaling-circles',2,0],['crossed-eb-cycloid',0,0],['misconception-lorentz-work',2,15]];
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),hash=b=>createHash('sha256').update(b).digest('hex');
assert.equal(source,process.env.GITHUB_SHA);assert.equal(fs.existsSync('simulations/stse-em-launch-regen-brake'),false);
const build=JSON.parse(fs.readFileSync('apps/web/dist/t02-build-provenance.json'));assert.equal(source,build.source);
fs.mkdirSync(out,{recursive:true});const report={source,build,rows:[],external:[],errors:[],status:'HOLD'};
const save=()=>fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));
const {server,origin}=await startDistServer(),browser=await launchBrowser();
try{
 for(const [id,speed,angle] of cases){
 const row={id,speed,angle,status:'HOLD',files:[]};report.rows.push(row);
 const ctx=await browser.newContext({viewport:{width:1440,height:900},locale:'zh-CN',serviceWorkers:'block'}),page=await ctx.newPage();
 page.on('pageerror',e=>report.errors.push({id,message:e.message}));page.on('request',r=>{if(/^https?:/.test(r.url())&&new URL(r.url()).origin!==new URL(origin).origin)report.external.push(r.url());});
 const canvas=page.getByTestId('simulation-canvas');
 const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
 const state=()=>canvas.evaluate(c=>({t:Number(c.dataset.b1Time),v:JSON.parse(c.dataset.b1Viewport),p:JSON.parse(c.dataset.b1RenderedParticles),auto:c.dataset.b1AutoFit}));
 const show=async()=>{if(!await page.getByTestId('btn-close-parameter-panel').isVisible())await page.getByTestId('rail-btn-parameters').click();const detail=page.locator('details summary').filter({hasText:'更多参数与图层'}).first();if(await detail.count()&&!await detail.evaluate(e=>e.parentElement.open))await detail.click();await settle();};
 const hide=async()=>{if(await page.getByTestId('btn-close-parameter-panel').isVisible())await page.getByTestId('btn-close-parameter-panel').click();await settle();};
 const read=async()=>{await show();return {speed:Number(await page.getByTestId('param-slider-initialSpeed').inputValue()),angle:Number(await page.getByTestId('param-slider-launchAngleDeg').inputValue())};};
 const shot=async tag=>{const name=id+'-'+tag+'.png',b=await page.screenshot({path:path.join(out,name)});row.files.push({name,sha256:hash(b)});};
 try{
  await page.goto(origin+'/PhysForge/?model='+model+'&preset='+id,{waitUntil:'networkidle'});
  await page.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
  await show();await selectPreset(page,id,true);
  assert.deepEqual(await read(),{speed,angle});
  await hide();await canvas.waitFor();await settle();const first=await state(),p=first.p.particles[0],v=first.v;
  assert.equal(first.t,0);assert.equal(first.p.t,0);
  const ppm=Math.min(v.width,v.height)*.24*v.scale,box=await canvas.boundingBox();
  const sx=box.x+.45*v.width+v.offsetX+ppm*(p.world.x+.35*speed*Math.cos(angle*Math.PI/180));
  const sy=box.y+.5*v.height+v.offsetY-ppm*(p.world.y+.35*speed*Math.sin(angle*Math.PI/180));
  const hit=await canvas.evaluate((e,{x,y})=>({ok:document.elementFromPoint(x,y)===e}),{x:sx,y:sy});assert.ok(hit.ok,'launch vector handle covered');
  row.before={first,handle:{x:sx,y:sy},hit};
  await shot('before');
  // Move the actual launch handle, with its endpoint independently calculated
  // from the model's explicit launch parameter (not the primary family velocity).
  const a=angle*Math.PI/180,delta=.35*.47;
  await page.mouse.move(sx,sy);await page.mouse.down();await page.mouse.move(sx+delta*ppm*Math.cos(a),sy-delta*ppm*Math.sin(a),{steps:5});await page.mouse.up();
  await settle();const after=await read();assert.ok(after.speed>speed+.15&&after.speed<=Math.min(6,speed+.8),'real launch handle did not change parameter '+JSON.stringify(after));
  assert.ok(Math.abs(after.angle-angle)<=5,'drag changed direction unexpectedly');
  assert.ok(Math.abs(after.speed*100-Math.round(after.speed*100))<1e-7,'native slider did not preserve hundredths');
  row.after={actual:after,expectedDirection:angle};await shot('actual-param');
  await selectPreset(page,id,true);const restored=await read();assert.deepEqual(restored,{speed,angle});await hide();assert.equal((await state()).t,0);await shot('restored');
  row.status='PASS_SCOPED';
 }catch(e){row.error=String(e.stack??e);await shot('HOLD').catch(()=>{});}finally{await ctx.close();save();}
 }
 report.status=report.rows.length===5&&report.rows.every(r=>r.status==='PASS_SCOPED')&&!report.external.length&&!report.errors.length?'PASS_SCOPED':'HOLD';
 assert.equal(report.status,'PASS_SCOPED');
}finally{await browser.close();await new Promise(r=>server.close(r));save();}
