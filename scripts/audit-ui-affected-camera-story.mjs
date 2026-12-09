// Actual browser camera ownership and generated Story matrix for the 17
// visually affected stock presets. Manual cropping is intentional, not a
// layout failure; reset and generated Story require clear measured ink.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';
const source=process.env.GITHUB_SHA,product=process.env.PF_UI_PRODUCT,entry=process.env.PF_SHELL_EXPECTED_ENTRY;
const model=process.env.PF_CAMERA_MODEL;
const cfg={
 'builder-custom-ode-lab':{read:'odeRendered',view:'odeView',count:4},
 'modern-rutherford-bohr':{read:'atomicRendered',view:'atomicView',count:3},
 'comp-chaos-normal-coriolis':{read:'advancedMechanicsRendered',view:'referenceLane',count:3},
 'stse-gravity-assist-rendezvous':{read:'orbitCompareRendered',view:'orbitCompareViewport',count:3},
 'exp-mechanics-error-lab':{read:'mechanicsErrorRendered',view:'referenceLane',count:4}
}[model];
assert.ok(cfg&&source&&product&&entry);
const keys=JSON.parse(fs.readFileSync('docs/final-parallel/ui-reference-chat/U4_REFERENCE_INVENTORY.json')).keys.filter(k=>k.model===model);
assert.equal(keys.length,cfg.count);
const retry=process.env.PF_CAMERA_STORY_RETRY==='1';
const prior=retry?JSON.parse(fs.readFileSync('artifacts/prior-camera/ui-camera-story-'+model+'/report.json')):null;
if(prior){assert.equal(prior.source,'7701c9e9c0c98132361f758e0f2f201d6629fd15');assert.equal(prior.product,product);assert.equal(prior.entry,entry);assert.equal(prior.model,model);assert.equal(prior.rows.length,4);}
const out=path.resolve('artifacts/ui-camera-story-'+model+(retry?'-retry':''));fs.mkdirSync(out,{recursive:true});
const report={source,product,entry,model,scope:retry?'GENERATED_STORY_RETRY_REUSE_VERIFIED_MANUAL':'ACTUAL_MANUAL_CAMERA_OWNERSHIP_AND_GENERATED_STORY_INK',priorSource:prior?.source??null,rows:[],errors:[]};
const sha=b=>createHash('sha256').update(b).digest('hex');
const {server,origin}=await startDistServer(),browser=await launchBrowser();
const physical=q=>{const {bounds,screenBounds,readoutLane,...values}=q;return values;};
function spy(model){
 const frames=new WeakMap();window.__pfCameraStoryFrames=frames;
 const proto=CanvasRenderingContext2D.prototype,F=proto.fillText,R=proto.fillRect;
 proto.fillRect=function(x,y,w,h){if(this.canvas?.dataset.testid==='simulation-canvas'){
  const t=this.getTransform();if(Math.abs(x)<.1&&Math.abs(y)<.1&&w*t.a>=this.canvas.width-2&&h*t.d>=this.canvas.height-2&&Math.abs(t.e)<1&&Math.abs(t.f)<1)frames.set(this.canvas,[]);
 }return R.apply(this,arguments);};
 proto.fillText=function(text,x,y,maxWidth){
  const frame=frames.get(this.canvas),s=String(text),font=this.font;
  const role=model==='modern-rutherford-bohr'&&/^[0-9.]+px sans-serif$/.test(font)?'model':
   model==='comp-chaos-normal-coriolis'&&/^500 [0-9.]+px system-ui, sans-serif$/.test(font)?'model':
   model==='stse-gravity-assist-rendezvous'&&/^(?:600 )?[0-9.]+px (?:system-ui, "Noto Sans CJK SC", sans-serif|ui-sans-serif, system-ui)$/.test(font)?'model':
   model==='exp-mechanics-error-lab'&&/^(?:bold )?[0-9.]+px ui-sans-serif, system-ui$/.test(font)?'model':
   model==='builder-custom-ode-lab'&&(/ui-monospace/.test(font)||(/system-ui/.test(font)&&/^(x \(m\)|v \(m\/s\)|y \(m\)|θ \(rad\)|ω \(rad\/s\))( · 独立刻度)?$/.test(s)))?'model':
   /^bold [0-9.]+px sans-serif$/.test(font)?'handle':null;
  if(frame&&role){
   const m=this.measureText(s),t=this.getTransform(),r=this.canvas.getBoundingClientRect(),sx=r.width/this.canvas.width,sy=r.height/this.canvas.height;
   const pts=[[x-m.actualBoundingBoxLeft,y-m.actualBoundingBoxAscent],[x+m.actualBoundingBoxRight,y-m.actualBoundingBoxAscent],[x-m.actualBoundingBoxLeft,y+m.actualBoundingBoxDescent],[x+m.actualBoundingBoxRight,y+m.actualBoundingBoxDescent]].map(([a,b])=>({x:(t.a*a+t.c*b+t.e)*sx+r.left,y:(t.b*a+t.d*b+t.f)*sy+r.top}));
   frame.push({text:s,font,role,box:{left:Math.min(...pts.map(p=>p.x)),right:Math.max(...pts.map(p=>p.x)),top:Math.min(...pts.map(p=>p.y)),bottom:Math.max(...pts.map(p=>p.y))}});
  }return F.apply(this,arguments);
 };
}
try{
for(const [width,height] of [[1024,571],[1733,864]])for(const theme of ['chalkboard','projector']){
 const row={width,height,theme,manual:[],story:[],issues:[],errors:[],external:[]};report.rows.push(row);
 const prev=prior?.rows.find(r=>r.width===width&&r.height===height&&r.theme===theme);
 if(retry){assert.ok(prev);assert.equal(prev.manual.length,keys.length);assert.ok(prev.manual.every(m=>m.states.length===4));row.manual=prev.manual;row.manualReused=true;
  if(prev.story.length===keys.length&&!prev.errors.length&&!prev.issues.length&&!prev.external.length){row.story=prev.story;row.storyReused=true;continue;}
 }
 const ctx=await browser.newContext({viewport:{width,height},locale:'zh-CN',deviceScaleFactor:1,serviceWorkers:'block'});
 try{
  await ctx.addInitScript(spy,model);
  const p=await ctx.newPage();p.setDefaultTimeout(20000);
  p.on('pageerror',e=>row.errors.push(e.message));p.on('response',r=>{if(r.status()>=400)row.errors.push(r.status()+' '+r.url());});
  await ctx.route('**/*',r=>{const u=r.request().url();if(/^https?:/.test(u)&&new URL(u).origin!==new URL(origin).origin){row.external.push(u);return r.abort();}return r.continue();});
  await p.goto(origin+'/PhysForge/?model='+model+'&preset='+keys[0].preset,{waitUntil:'domcontentloaded'});
  await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
  await p.getByTestId('preset-select').waitFor({state:'visible'});
  if(await p.locator('html').getAttribute('data-theme')!==theme){await p.getByTestId('btn-tools-menu').click();await p.getByTestId('btn-theme').click();await p.waitForFunction(t=>document.documentElement.dataset.theme===t,theme);}
  if(await p.getByTestId('tools-menu').isVisible())await p.getByTestId('btn-tools-menu').click();
  const actual=await p.evaluate(()=>[...document.scripts].map(e=>e.src).find(s=>/\/assets\/index-[^/]+\.js$/.test(s)));assert.equal(new URL(actual).pathname,entry);
  const canvas=p.getByTestId('simulation-canvas'),badge=p.getByTestId('viewport-zoom-badge');
  const settle=()=>p.evaluate(async()=>{await document.fonts.ready;for(let i=0;i<4;i++)await new Promise(requestAnimationFrame);});
  const capture=async(id,list,absolute)=>{
   await p.waitForFunction(({read})=>{const c=document.querySelector('[data-testid=simulation-canvas]');return c?.dataset[read]&&(window.__pfCameraStoryFrames.get(c)?.filter(x=>x.role==='model').length??0)>=3;},cfg);
   await settle();
   const state={id,...await p.evaluate(({read,view})=>{
    const c=document.querySelector('[data-testid=simulation-canvas]'),r=c.getBoundingClientRect();
    const box=e=>{if(!e||!e.checkVisibility({visibilityProperty:true,contentVisibilityAuto:true}))return null;const q=e.getBoundingClientRect();return q.width>0&&q.height>0?{left:q.left,right:q.right,top:q.top,bottom:q.bottom}:null;};
    const obstacles=Object.fromEntries(['left-catalog-rail','right-control-panel','stage-tool-dock','floating-scope-dock','fullscreen-title','fullscreen-formula','fullscreen-controls','story-hud'].map(id=>[id,box(document.querySelector('[data-testid="'+id+'"]'))]).filter(([,v])=>v));
    const physics=JSON.parse(c.dataset[read]);let camera=JSON.parse(c.dataset[view]??'null');
    // X01 exposes actual projected paper corners, rather than an explicit
    // viewport readback. Invert the SDK's isotropic mapping, not a guessed fit.
    if(read==='mechanicsErrorRendered'){
     const [a,b]=physics.screenBounds,ppm=(b.x-a.x)/3.5;
     camera={width:r.width,height:r.height,scale:ppm/(.24*Math.min(r.width,r.height)),offsetX:a.x+1.75*ppm-.45*r.width,offsetY:a.y+1.34*ppm-.5*r.height};
    }
    return {physics,view:camera,canvas:{left:r.left,right:r.right,top:r.top,bottom:r.bottom},labels:[...window.__pfCameraStoryFrames.get(c)],obstacles,zoom:document.querySelector('[data-testid=viewport-zoom-badge]')?.textContent??null};
   },cfg),defects:[]};list.push(state);
   const overlaps=(a,b)=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1;
   const l=state.labels;for(let i=0;i<l.length;i++){const b=l[i].box,cv=state.canvas;if(b.left<cv.left-1||b.right>cv.right+1||b.top<cv.top-1||b.bottom>cv.bottom+1)state.defects.push('edge:'+l[i].text);
    for(const [k,q] of Object.entries(state.obstacles))if(overlaps(b,q))state.defects.push('host:'+k+':'+l[i].text);
    for(let j=0;j<i;j++)if(overlaps(b,l[j].box))state.defects.push('pair:'+l[j].text+':'+l[i].text);}
   if(absolute&&state.defects.length)row.issues.push(id+':'+state.defects.join('; '));
   const file=[width+'x'+height,theme,id].join('--')+'.png';state.screenshot={file,sha256:sha(await p.screenshot({path:path.join(out,file)}))};return state;
  };
  const viewOf=s=>[s.view?.scale,s.view?.offsetX,s.view?.offsetY];
  const geometryEqual=(a,b)=>viewOf(a).every((n,i)=>Number.isFinite(n)&&Math.abs(n-viewOf(b)[i])<1e-6);
  if(!retry)for(const k of keys){
   await selectPreset(p,k.preset,true);assert.equal(await p.getByTestId('preset-select').inputValue(),k.preset);
   await p.getByTestId('btn-reset-view').click();
   const cases={preset:k.preset,states:[]};row.manual.push(cases);
   const init=await capture(k.preset+'-initial',cases.states,true);
   assert.equal(Number.parseFloat(init.zoom),100);assert.ok(viewOf(init).every(Number.isFinite),'missing real camera readback');
   const point=await canvas.evaluate(e=>{const b=e.getBoundingClientRect();for(const fy of [.45,.35,.55,.25])for(const fx of [.35,.45,.25,.55]){
    const x=b.left+b.width*fx,y=b.top+b.height*fy;if(document.elementFromPoint(x,y)===e&&document.elementFromPoint(x+24,y+18)===e)return {x,y};
   }throw Error('no visible canvas interior');});
   await p.mouse.move(point.x,point.y);await p.mouse.wheel(0,-300);await p.mouse.wheel(0,-300);
   await p.waitForFunction(()=>Number.parseFloat(document.querySelector('[data-testid=viewport-zoom-badge]')?.textContent??'')>115);
   const zoom=await capture(k.preset+'-zoom',cases.states,false);assert.ok(zoom.view.scale>init.view.scale);assert.deepEqual(physical(zoom.physics),physical(init.physics),'zoom changed physics');
   // Choose a real pointer-grab location, not a parameter handle.
   let pan;
   for(const [fx,fy] of [[.25,.25],[.4,.25],[.25,.4],[.5,.3],[.3,.6]]){
    const box=await canvas.boundingBox();const x=box.x+box.width*fx,y=box.y+box.height*fy;await p.mouse.move(x,y);
    if(await canvas.evaluate((e,p)=>document.elementFromPoint(p.x,p.y)===e&&document.elementFromPoint(p.x+24,p.y+18)===e&&e.style.cursor==='grab',{x,y})){pan={x,y};break;}
   }
   assert.ok(pan,'no uncovered non-handle pan target');await p.mouse.move(pan.x,pan.y);await p.mouse.down();await p.mouse.move(pan.x+24,pan.y+18);await p.mouse.up();
   const moved=await capture(k.preset+'-pan',cases.states,false);
   assert.ok(Math.abs(moved.view.offsetX-zoom.view.offsetX-24)<1&&Math.abs(moved.view.offsetY-zoom.view.offsetY-18)<1,'manual pan overwritten');
   assert.deepEqual(physical(moved.physics),physical(init.physics),'pan changed physics');
   await p.getByTestId('btn-reset-view').click();await p.waitForFunction(()=>document.querySelector('[data-testid=viewport-zoom-badge]')?.textContent?.trim()==='100%');
   const reset=await capture(k.preset+'-reset',cases.states,true);assert.deepEqual(physical(reset.physics),physical(init.physics),'view reset changed physics');assert.ok(geometryEqual(reset,init),'reset did not recover initial camera');
  }
  if(retry){await selectPreset(p,keys.at(-1).preset,true);await p.getByTestId('btn-reset-view').click();}
  await p.getByTestId('btn-fullscreen-speech').click();await p.getByTestId('btn-toggle-story').click();const hud=p.getByTestId('story-hud');await hud.waitFor();
  // The lazy HUD can mount before the Story runner has assigned a beat.
  // Wait for the actual progress and expected generated buttons together.
  await p.getByTestId('story-progress').waitFor({state:'visible'});
  await p.waitForFunction(n=>document.querySelectorAll('[data-testid=story-hud] button.pf-story-dot').length===n,keys.length);
  const deck=hud.locator('button.pf-story-dot');assert.equal(await deck.count(),keys.length,'generated Story inventory differs from stock presets');
  for(let i=0;i<keys.length;i++){
   const button=deck.nth(i);await button.click();await p.waitForFunction(({i,n})=>document.querySelector('[data-testid=story-progress]')?.textContent?.trim()===(i+1)+'/'+n,{i,n:keys.length});
   const state=await capture(keys[i].preset+'-story',row.story,true);state.progress=await p.getByTestId('story-progress').textContent();state.caption=await p.getByTestId('story-caption').textContent();
   assert.ok(state.caption?.trim());assert.equal(state.physics.outerTime??state.physics.t,0,'generated Story must reset-pause');
   const studio=row.manual[i].states[0];assert.deepEqual(physical(state.physics),physical(studio.physics),'generated Story changed stock physical state');
  }
 }catch(e){row.errors.push(String(e.stack??e));}finally{await ctx.close();fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');}
 console.log(model,width,theme,row.manual.map(m=>m.states.length),row.story.length,row.errors,row.issues);
}
}catch(e){report.errors.push(String(e.stack??e));}
finally{await browser.close();await new Promise(r=>server.close(r));report.status=report.errors.length||report.rows.length!==4||report.rows.some(r=>r.errors.length||r.external.length||r.issues.length||r.manual.length!==keys.length||r.manual.some(m=>m.states.length!==4)||r.story.length!==keys.length)?'FAIL':'PASS';fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');if(report.status==='FAIL')process.exitCode=1;}
