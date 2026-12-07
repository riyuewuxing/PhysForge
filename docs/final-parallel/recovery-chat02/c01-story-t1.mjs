import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from '../../../scripts/visual-audit.mjs';
import {auditC01Frame,auditC01Spatial} from './c01-oracle.mjs';
const sizes={phone:[390,844],compact:[1024,571],hd:[1280,720],fhd:[1920,1080],qhd:[2560,1440],uhd:[3840,2160]};
const size=process.argv[2];assert.ok(sizes[size]);
const manual=process.argv[3]==='--manual-camera';assert.ok(!manual||size==='uhd','manual ownership gate targets changed QHD/UHD fit domain');
const model='builder-composite-em-field',preset='circle-magnetic-focusing',out='artifacts/recovery-chat02-'+(manual?'t2-c01-camera-':'t1-c01-story-')+size;
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),hash=b=>createHash('sha256').update(b).digest('hex');
assert.equal(source,process.env.GITHUB_SHA);assert.equal(fs.existsSync('simulations/stse-em-launch-regen-brake'),false);
const build=JSON.parse(fs.readFileSync('apps/web/dist/t02-build-provenance.json'));assert.equal(build.source,source);
fs.mkdirSync(out,{recursive:true});
const report={source,build,size,manual,rows:[],errors:[],external:[],status:'HOLD'};
const save=()=>fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));
const {server,origin}=await startDistServer(),browser=await launchBrowser();
const overlap=(a,b)=>a.left<b.right-2&&a.right>b.left+2&&a.top<b.bottom-2&&a.bottom>b.top+2;
const settle=page=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const readFlat=page=>page.getByTestId('simulation-canvas').evaluate(c=>{
 const p=JSON.parse(c.dataset.b1RenderedParticles||'null');
 return {t:Number(c.dataset.b1Time),view:JSON.parse(c.dataset.b1Viewport||'null'),automatic:c.dataset.b1AutoFit,physical:p?.particles?.map(x=>[x.id,x.world,x.velocity,x.entryTime,x.exitTime])};
});
async function manualPan(page,row,tag){
 const c=page.getByTestId('simulation-canvas'),before=await readFlat(page),b=await c.boundingBox();assert.ok(b&&before.view&&before.physical,'manual camera data missing');
 const x=b.x+b.width*.14,y=b.y+b.height*.43;
 assert.equal(await page.evaluate(([x,y])=>document.elementFromPoint(x,y)?.getAttribute('data-testid'),[x,y]),'simulation-canvas','pan must hit real canvas');
 await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+38,y+24,{steps:6});await page.mouse.up();
 await settle(page);const after=await readFlat(page);
 assert.equal(after.automatic,'false','teacher pan must own camera');assert.notDeepEqual(after.view,before.view,'teacher pan must change actual projection');assert.equal(after.t,before.t);assert.deepEqual(after.physical,before.physical);
 await page.waitForTimeout(180);await settle(page);assert.deepEqual(await readFlat(page),after,'paused manual camera/state drift');
 const name=row.id+'-'+tag+'.png',bytes=await page.screenshot({path:path.join(out,name)});row.manualFiles??=[];row.manualFiles.push({name,sha256:hash(bytes)});
 return {before,after};
}
function probe(){
 const proto=CanvasRenderingContext2D.prototype,frames=new WeakMap(),arcs=new WeakMap(),fill=proto.fillRect,txt=proto.fillText,arc=proto.arc;
 proto.fillRect=function(x,y,w,h,...a){const c=this.canvas,m=this.getTransform();if(c.dataset.testid==='simulation-canvas'&&x===0&&y===0&&Math.abs(w*m.a-c.width)<3&&Math.abs(h*m.d-c.height)<3){frames.set(c,[]);arcs.set(c,[]);}return fill.call(this,x,y,w,h,...a)};
 proto.arc=function(x,y,r,...args){const c=this.canvas,rows=arcs.get(c),m=this.getTransform();if(rows){const b=c.getBoundingClientRect();rows.push({x:(m.a*x+m.c*y+m.e)*b.width/c.width,y:(m.b*x+m.d*y+m.f)*b.height/c.height,r:r*Math.hypot(m.a,m.b)*b.width/c.width,color:String(this.fillStyle)});}return arc.call(this,x,y,r,...args);};
 proto.fillText=function(t,x,y,...a){const c=this.canvas,p=frames.get(c),m=this.getTransform();if(p){const b=c.getBoundingClientRect(),q=this.measureText(t),s=Number.isFinite(a[0])?Math.min(1,a[0]/Math.max(q.width,1e-9)):1,map=(x,y)=>[(m.a*x+m.c*y+m.e)*b.width/c.width,(m.b*x+m.d*y+m.f)*b.height/c.height];const l=map(x-q.actualBoundingBoxLeft*s,y-q.actualBoundingBoxAscent),r=map(x+q.actualBoundingBoxRight*s,y+q.actualBoundingBoxDescent);p.push({text:String(t),font:this.font,left:l[0],top:l[1],right:r[0],bottom:r[1]});}return txt.call(this,t,x,y,...a)};
 window.__restFrame=()=>{
  const visible=selector=>[...document.querySelectorAll(selector)].find(node=>{
    const rect=node.getBoundingClientRect();return rect.width>0&&rect.height>0&&getComputedStyle(node).visibility==='visible';
  });
  const c=visible('[data-testid=simulation-canvas]'),s=visible('[data-testid=three-stage-container]'),e=s??c;
  if(!e)return null;
  const data={...e.dataset},raw=Object.entries(data).filter(([k])=>/Rendered$|^b1Render|^b1Time|^b1Viewport|^device|^cyclotron|^s02SpatialBounds/.test(k));
  const r=e.getBoundingClientRect(),masks=['fullscreen-title','fullscreen-formula','fullscreen-controls','story-hud','stage-tool-dock','right-control-panel','floating-scope-dock'].flatMap(id=>{const x=document.querySelector('[data-testid='+id+']');if(!x||!x.getClientRects().length)return [];const q=x.getBoundingClientRect();return [{id,left:q.left-r.left,right:q.right-r.left,top:q.top-r.top,bottom:q.bottom-r.top}];});
  const formula=[...document.querySelectorAll('[data-testid="formula-card"] .katex-display,[data-testid="fullscreen-formula"] .katex-display')].filter(x=>x.getClientRects().length).map(x=>({width:x.clientWidth,scrollWidth:x.scrollWidth,text:x.textContent}));
  const spatial=e===s&&data.cyclotronStatus!==undefined?{
    time:Number(data.cyclotronTime),gaps:Number(data.cyclotronGaps),energy:Number(data.cyclotronEnergy),
    status:data.cyclotronStatus,fit:JSON.parse(data.s02SpatialBounds||'null'),
    readout:e.querySelector('[data-testid=s02-spatial-readout]')?.textContent??'',
    canvas:[...e.querySelectorAll('canvas')].some(c=>c.width>0&&c.height>0)
  }:null;
  return {raw,spatial,stage:e.dataset.testid,width:r.width,height:r.height,texts:frames.get(c)||[],arcs:arcs.get(c)||[],masks,formula};
 };
}

try{
 for(const theme of ['chalkboard','projector']){
 const [width,height]=sizes[size],ctx=await browser.newContext({viewport:{width,height},locale:'zh-CN',serviceWorkers:'block'});await ctx.addInitScript(probe);
 const page=await ctx.newPage();page.setDefaultTimeout(15000);page.on('pageerror',e=>report.errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url())&&new URL(r.url()).origin!==new URL(origin).origin)report.external.push(r.url());});
 const row={id:theme,captures:[],issues:[],status:'HOLD'};report.rows.push(row);
 try{
 await page.goto(origin+'/PhysForge/?model='+model+'&preset='+preset,{waitUntil:'networkidle'});
 await page.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
 if(!await page.getByTestId('btn-close-parameter-panel').isVisible())await page.getByTestId('rail-btn-parameters').click();
 await selectPreset(page,preset,true);if(await page.getByTestId('btn-close-parameter-panel').isVisible())await page.getByTestId('btn-close-parameter-panel').click();
 if(await page.locator('html').getAttribute('data-theme')!==theme){await page.getByTestId('btn-tools-menu').click();await page.getByTestId('btn-theme').click();await page.waitForFunction(t=>document.documentElement.dataset.theme===t,theme);if(await page.getByTestId('tools-menu').isVisible())await page.getByTestId('btn-tools-menu').click();}
 await page.getByTestId('btn-fullscreen-speech').click();await page.getByTestId('btn-toggle-story').click();await page.getByTestId('story-hud').waitFor();
 for(let i=0;i<3;i++){
 const progress=(i+1)+'/3',count=i===0?1:5;
 await page.waitForFunction(v=>document.querySelector('[data-testid=story-progress]')?.textContent===v,progress);
 await page.waitForFunction(({i,count})=>{const s=document.querySelector('[data-testid=three-stage-container]'),c=document.querySelector('[data-testid=simulation-canvas]');if(i===0){const p=JSON.parse(s?.dataset.b1MeshParticles||'null');return p?.length===count&&Number(s.dataset.morphT)===0&&Number(s.dataset.b1RenderTime)>=.8;}const p=JSON.parse(c?.dataset.b1RenderedParticles||'null');return p?.particles?.length===count&&Number(c.dataset.b1Time)>=.8;},{i,count},{timeout:20000});
 const play=page.getByTestId('fullscreen-controls').getByTestId('btn-play-pause');if(await play.getAttribute('aria-label')==='暂停')await play.click();
 await settle(page);
 const frame=await page.evaluate(()=>{
   const f=window.__restFrame(),s=document.querySelector('[data-testid=three-stage-container]'),c=document.querySelector('[data-testid=simulation-canvas]');
   if(!f)return null;
   const caption=s?.querySelector('[data-testid=b1-field-caption]'),axis=s?.querySelector('[data-testid=three-axis-widget]'),r=s?.getBoundingClientRect();
   const local=e=>{const b=e.getBoundingClientRect();return {left:b.left-r.left,right:b.right-r.left,top:b.top-r.top,bottom:b.bottom-r.top};};
   return {...f,mesh:s?JSON.parse(s.dataset.b1MeshParticles||'null'):null,meshTime:s?Number(s.dataset.b1RenderTime):null,caption:caption?local(caption):null,axis:axis?local(axis):null,flat:c?JSON.parse(c.dataset.b1RenderedParticles||'null'):null,storyText:document.querySelector('[data-testid=story-caption]')?.textContent};
 });
 const name=theme+'-beat-'+(i+1)+'.png',buf=await page.screenshot({path:path.join(out,name)});const issues=[];let physics=null;
 try{
 assert.ok(frame&&frame.width>0&&frame.height>0,'active stage missing');
 assert.match(frame.storyText,[/洛伦兹|速率/,/平行入射|磁聚焦/,/不同速率|半径/][i]);
 if(i===0){assert.equal(frame.mesh?.length,1);const p=frame.mesh[0];assert.ok(Math.abs(Math.hypot(p.velocity.x,p.velocity.y,p.velocity.z??0)-2.4)<2e-5,'pure B speed invariant');assert.ok(Math.abs(p.world.z)<2e-5);physics={t:frame.meshTime,speed:Math.hypot(p.velocity.x,p.velocity.y,p.velocity.z??0)};assert.ok(frame.caption&&frame.axis,'missing 3D legend/axis');for(const o of [...frame.masks,frame.axis])if(overlap(frame.caption,o))issues.push({type:'caption-overlay',o});const box={left:p.screen.x-5,right:p.screen.x+5,top:p.screen.y-5,bottom:p.screen.y+5};assert.ok(box.left>=0&&box.right<=frame.width&&box.top>=0&&box.bottom<=frame.height,'particle clip');for(const o of [...frame.masks,frame.caption,frame.axis])if(overlap(box,o))issues.push({type:'physical-particle-overlay',o});}
 else{physics=auditC01Frame(i===1?'circle-magnetic-focusing':'circle-scaling-circles',frame);for(const t of frame.texts){if(t.right-t.left<1||t.bottom-t.top<1)continue;if(t.left< -1||t.right>frame.width+1||t.top< -1||t.bottom>frame.height+1)issues.push({type:'glyph-clip',t});for(const o of frame.masks)if(overlap(t,o))issues.push({type:'glyph-overlay',t,o});}}
 if(i>0&&physics?.particles){const hud=frame.texts.filter(t=>t.text.includes('出纸面')||t.text.includes('入纸面')||t.text.includes('B=0')||/^t=/.test(t.text));for(const p of physics.particles)for(const t of hud)if(overlap(p.box,t))issues.push({type:'actual-particle-hud-overlap',particle:p.id,glyph:t});}
 for(const f of frame.formula)if(f.width>0&&f.scrollWidth>f.width+2)issues.push({type:'formula-overflow',f});
 }catch(e){issues.push({type:'physical-or-geometry-gate',error:String(e)});}
 row.captures.push({name,sha256:hash(buf),progress,frame,physics,issues});row.issues.push(...issues);save();
 if(manual&&i===1)row.storyPan=await manualPan(page,row,'story-manual-pan');
 if(manual&&i===2){const d=await readFlat(page);assert.equal(d.automatic,'true','next authored UHD beat must reacquire stock automatic fit');row.nextAuthoredBeat=d;}
 if(i<2)await page.getByTestId('btn-story-next').click();
 }
 await page.getByTestId('btn-toggle-story').click();await page.getByTestId('story-hud').waitFor({state:'hidden'});await page.getByTestId('btn-exit-fullscreen-speech').click();
 if(!await page.getByTestId('btn-close-parameter-panel').isVisible())await page.getByTestId('rail-btn-parameters').click();
 await selectPreset(page,preset,true);await page.waitForFunction(()=>{const c=document.querySelector('[data-testid=simulation-canvas]'),s=document.querySelector('[data-testid=three-stage-container]');return Number(c?.dataset.b1Time??s?.dataset.b1RenderTime)===0;});
 if(manual){
 if(await page.getByTestId('btn-close-parameter-panel').isVisible())await page.getByTestId('btn-close-parameter-panel').click();
 await page.getByTestId('btn-fullscreen-speech').click();await page.getByTestId('simulation-canvas').waitFor();await settle(page);
 assert.equal((await readFlat(page)).automatic,'true','exiting Story must not leak pending camera ownership into direct stock scene');
 row.directPan=await manualPan(page,row,'direct-manual-pan');
 const toggle=page.getByTestId('btn-view-3d-fullscreen'),stage=page.getByTestId('three-stage-container');await toggle.click();await stage.waitFor();
 await page.waitForFunction(()=>{const e=document.querySelector('[data-testid=three-stage-container]');return Number(e?.dataset.morphT)===0&&JSON.parse(e?.dataset.b1MeshParticles||'null')?.length===5&&Number(e.dataset.b1RenderTime)===0;},null,{timeout:20000});
 await toggle.click();await stage.waitFor({state:'detached',timeout:20000});await page.getByTestId('simulation-canvas').waitFor();await settle(page);const back=await readFlat(page);
 assert.equal(back.automatic,'false','manual ownership lost across direct morph');assert.equal(back.t,row.directPan.after.t);assert.deepEqual(back.physical,row.directPan.after.physical);
 row.directRoundTrip=back;const name=row.id+'-direct-roundtrip.png',bytes=await page.screenshot({path:path.join(out,name)});row.manualFiles.push({name,sha256:hash(bytes)});
 await page.getByTestId('btn-exit-fullscreen-speech').click();
 }
 row.status=row.captures.length===3&&!row.issues.length?'CAPTURED_REVIEW_PENDING':'HOLD';
 }catch(e){row.error=String(e.stack??e);const name=theme+'-HOLD.png',buf=await page.screenshot({path:path.join(out,name)}).catch(()=>null);if(buf)row.captures.push({name,sha256:hash(buf)});}
 finally{await ctx.close();save();}
 }
 report.status=report.rows.length===2&&report.rows.every(r=>r.status==='CAPTURED_REVIEW_PENDING')&&!report.errors.length&&!report.external.length?'CAPTURED_REVIEW_PENDING':'HOLD';assert.equal(report.status,'CAPTURED_REVIEW_PENDING');
}finally{await browser.close();await new Promise(r=>server.close(r));save();}
