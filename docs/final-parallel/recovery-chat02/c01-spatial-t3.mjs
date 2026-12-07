import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from '../../../scripts/visual-audit.mjs';
import {auditC01Spatial} from './c01-oracle.mjs';
const model='builder-composite-em-field',out='artifacts/recovery-chat02-t3-c01-spatial';
const ids=['circle-magnetic-focusing','halfspace-rotating-circles','circle-scaling-circles','crossed-eb-cycloid','misconception-lorentz-work'];
const sizes={phone:[390,844],compact:[1024,571],hd:[1280,720],fhd:[1920,1080],qhd:[2560,1440],uhd:[3840,2160]};
const size=process.argv[2]??'hd';assert.ok(sizes[size]);
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),hash=b=>createHash('sha256').update(b).digest('hex');
assert.equal(source,process.env.GITHUB_SHA);assert.equal(fs.existsSync('simulations/stse-em-launch-regen-brake'),false);
const build=JSON.parse(fs.readFileSync('apps/web/dist/t02-build-provenance.json'));assert.equal(build.source,source);
const output=out+'-'+size;fs.mkdirSync(output,{recursive:true});
const report={source,build,size,rows:[],story:[],external:[],errors:[],status:'HOLD'};
const save=()=>fs.writeFileSync(output+'/report.json',JSON.stringify(report,null,2));
const {server,origin}=await startDistServer(),browser=await launchBrowser();
const settle=page=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const overlap=(a,b)=>a.left<b.right-2&&a.right>b.left+2&&a.top<b.bottom-2&&a.bottom>b.top+2;
function inspect(){
 const s=document.querySelector('[data-testid=three-stage-container]'),c=s?.querySelector('canvas'),r=c?.getBoundingClientRect();
 if(!s||!r)return null;
 const local=e=>{const b=e.getBoundingClientRect();return {left:b.left-r.left,right:b.right-r.left,top:b.top-r.top,bottom:b.bottom-r.top};};
 const overlays=['fullscreen-title','fullscreen-formula','fullscreen-controls','story-hud','floating-scope-dock','b1-field-caption','three-vector-legend','three-axis-widget'].flatMap(id=>{const e=document.querySelector('[data-testid='+id+']');return e&&e.getClientRects().length?[{id,...local(e)}]:[]});
 const title=document.querySelector('[data-testid=fullscreen-title]'), dockedTitle=title&&!title.classList.contains('absolute');
 const luminance=color=>{
  const ctx=document.createElement('canvas').getContext('2d');ctx.fillStyle=color;
  const rgb=ctx.fillStyle;
  const m=/^#([0-9a-f]{6})$/i.exec(rgb);if(!m)return null;
  return [0,2,4].map(i=>parseInt(m[1].slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
 };
 const bg=luminance(getComputedStyle(document.documentElement).getPropertyValue('--pf-bg').trim());
 const titleInk=dockedTitle&&document.documentElement.dataset.theme==='projector'?[...title.children].slice(0,2).map(el=>{
  const fg=luminance(getComputedStyle(el).color);return fg===null||bg===null?null:(Math.max(fg,bg)+.05)/(Math.min(fg,bg)+.05);
 }):null;
 return {titleInk,t:Number(s.dataset.b1RenderTime),time:Number(s.dataset.b1Time),bounds:JSON.parse(s.dataset.b1ScreenBounds||'null'),particles:JSON.parse(s.dataset.b1MeshParticles||'null'),overlays,morph:Number(s.dataset.morphT),size:{w:r.width,h:r.height},auto:s.dataset.b1AutoFit};
}
try{
 for(const id of ids){
 const row={id,captures:[],issues:[],status:'HOLD'};report.rows.push(row);
 const [width,height]=sizes[size],ctx=await browser.newContext({viewport:{width,height},locale:'zh-CN',serviceWorkers:'block'}),page=await ctx.newPage();page.setDefaultTimeout(15000);
 page.on('pageerror',e=>report.errors.push({id,message:e.message}));page.on('request',r=>{if(/^https?:/.test(r.url())&&new URL(r.url()).origin!==new URL(origin).origin)report.external.push(r.url());});
 const toggle=page.getByTestId('btn-view-3d-fullscreen'),stage=page.getByTestId('three-stage-container');
 const shot=async(tag,checkSpatial=true)=>{
  await settle(page);
  if(checkSpatial)await page.waitForFunction(()=>{const s=document.querySelector('[data-testid=three-stage-container]');return s?.dataset.b1MeshParticles&&Number(s.dataset.morphT)===0&&Math.abs(Number(s.dataset.b1Time)-Number(s.dataset.b1RenderTime))<.02;},null,{timeout:12000});
  const frame=await page.evaluate(inspect),name=id+'-'+tag+'.png',buf=await page.screenshot({path:path.join(output,name)});const issues=[];let physical=null;
  if(checkSpatial){
   const {particles,t,overlays,size}=frame;try{physical=auditC01Spatial(id,t,particles);}catch(e){issues.push({type:'independent-mesh-oracle',error:String(e)});}
   if(frame.titleInk!==null&&(frame.titleInk.length!==2||frame.titleInk.some(r=>r===null||r<4.5)))issues.push({type:'docked-projector-title-contrast',ratios:frame.titleInk});
   const caption=overlays.find(o=>o.id==='b1-field-caption');
   if(!caption)issues.push({type:'missing-caption'});else for(const o of overlays)if(o!==caption&&overlap(caption,o))issues.push({type:'caption-overlap',o,caption});
   for(const p of particles){const b={left:p.screen.x-5,right:p.screen.x+5,top:p.screen.y-5,bottom:p.screen.y+5};
    if(Math.abs(p.depth)>1||b.left<0||b.right>size.w||b.top<0||b.bottom>size.h)issues.push({type:'particle-clip',p,size});
    for(const o of overlays)if(overlap(b,o))issues.push({type:'particle-overlay',p,o});
   }
  }
  row.captures.push({tag,name,sha256:hash(buf),frame,physical,issues});row.issues.push(...issues.map(x=>({tag,...x})));save();
 };
 try{
  await page.goto(origin+'/PhysForge/?model='+model+'&preset='+id,{waitUntil:'networkidle'});
  await page.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
  if(!await page.getByTestId('btn-close-parameter-panel').isVisible())await page.getByTestId('rail-btn-parameters').click();
  await selectPreset(page,id,true);if(await page.getByTestId('btn-close-parameter-panel').isVisible())await page.getByTestId('btn-close-parameter-panel').click();
  for(const t of ['chalkboard','projector']){
   if(await page.locator('html').getAttribute('data-theme')!==t){await page.getByTestId('btn-tools-menu').click();await page.getByTestId('btn-theme').click();await page.waitForFunction(t=>document.documentElement.dataset.theme===t,t);if(await page.getByTestId('tools-menu').isVisible())await page.getByTestId('btn-tools-menu').click();}
   await page.getByTestId('btn-fullscreen-speech').click();await toggle.waitFor();
   if((await toggle.textContent()).includes('3D 空间'))await toggle.click();await stage.waitFor();await shot(t+'-initial');
   const play=page.getByTestId('fullscreen-controls').getByTestId('btn-play-pause');
   if(await play.getAttribute('aria-label')==='运行')await play.click();
   const target=id==='crossed-eb-cycloid'?3.2:2.6;
   await page.waitForFunction(target=>Number(document.querySelector('[data-testid=three-stage-container]')?.dataset.b1RenderTime)>=target,target,{timeout:35000});
   if(await play.getAttribute('aria-label')==='暂停')await play.click();await shot(t+'-late');
   const paused=(await page.evaluate(inspect)).t;await page.waitForTimeout(150);assert.equal((await page.evaluate(inspect)).t,paused);
   await toggle.click();await stage.waitFor({state:'detached',timeout:15000});await page.waitForFunction(t=>Math.abs(Number(document.querySelector('[data-testid=simulation-canvas]')?.dataset.b1Time)-t)<.02,paused);
   await page.getByTestId('fullscreen-controls').getByTestId('btn-reset').click();await page.waitForFunction(()=>Number(document.querySelector('[data-testid=simulation-canvas]')?.dataset.b1Time)===0);
   await page.getByTestId('btn-exit-fullscreen-speech').click();
  }
  row.status=row.issues.length?'HOLD_OBSERVED':'CAPTURED_REVIEW_PENDING';
 }catch(e){row.error=String(e.stack??e);await shot('HOLD',false).catch(()=>{});}finally{await ctx.close();save();}
 }
 report.status=report.rows.length===5&&report.rows.every(r=>r.status==='CAPTURED_REVIEW_PENDING')&&!report.external.length&&!report.errors.length?'CAPTURED_REVIEW_PENDING':'HOLD';assert.equal(report.status,'CAPTURED_REVIEW_PENDING');
}finally{await browser.close();await new Promise(r=>server.close(r));save();}
