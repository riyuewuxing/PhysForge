import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer,selectPreset} from '../../../scripts/visual-audit.mjs';
const mode=process.argv[2],theme=process.argv[3],root='apps/web/dist',out='artifacts/chat01-e10-story-'+mode+'-'+theme;
const sizes={phone:{width:390,height:844},compact:{width:1024,height:571},mid:{width:1280,height:720},desktop:{width:1920,height:1080},large:{width:2560,height:1440},uhd:{width:3840,height:2160}};
const cfg=sizes[mode];assert.ok(cfg&&['chalkboard','projector'].includes(theme));
const hash=b=>createHash('sha256').update(b).digest('hex'),source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const build=JSON.parse(fs.readFileSync(root+'/t02-build-provenance.json'));assert.equal(source,process.env.GITHUB_SHA);assert.equal(build.source,'cc5138d2a64fa150b4ea0468875141fde49ede03');
assert.equal(execFileSync('git',['merge-base',build.source,source],{encoding:'utf8'}).trim(),build.source);
assert.ok(execFileSync('git',['diff','--name-only',build.source,source],{encoding:'utf8'}).trim().split('\n').every(p=>p.startsWith('docs/final-parallel/chat01/')||p==='.github/workflows/v4-final-chat01-e10-complement.yml'));
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{const p=path.join(d,e.name);return e.isDirectory()?walk(p):e.name==='t02-build-provenance.json'?[]:[[path.relative(root,p),hash(fs.readFileSync(p))]];});
assert.equal(hash(JSON.stringify(walk(root))),build.distSha256);
const model='em-3d-magnetic-fields';
const specs=[
 ['helmholtz-uniform-core-3d','helmholtz-coil',1.5,2,2,1.2,.7,1],
 ['single-loop-biot-savart','single-loop',1.2,2,2.5,1,.8,1],
 ['finite-solenoid-3d','finite-solenoid',1.5,2,2,.8,.9,.7],
 ['uniform-3d-helical-pitch','uniform-helix',1,2,2,1.5,1,1],
 ['uniform-negative-charge','uniform-helix',-4,4,null,2.4,-.7,null],
 ['uniform-negative-field','uniform-helix',4,-4,null,2.4,-.7,null],
 ['uniform-zero-field','uniform-helix',1,0,null,1.5,1,null],
 ['uniform-parallel-only','uniform-helix',1,2,null,0,1,null],
 ['finite-wire-reverse','straight-wire',1.2,null,-2.5,1,.5,1]
];
const ids=specs.map(s=>s[0]),report={source,build,mode,theme,rows:[],errors:[],external:[],status:'RUNNING'};
fs.mkdirSync(out,{recursive:true});
const site=await startDistServer(),browser=await launchBrowser();
const context=await browser.newContext({viewport:cfg,deviceScaleFactor:mode==='phone'?2:1,locale:'zh-CN',serviceWorkers:'block',acceptDownloads:true});
const page=await context.newPage();page.setDefaultTimeout(15000);
page.on('pageerror',e=>report.errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(site.origin+'/'))report.external.push(r.url());});
const stage=page.getByTestId('three-stage-container'),hud=page.getByTestId('story-hud');
const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const read=async()=>JSON.parse(await stage.getAttribute('data-magnetic-rendered'));
const near=(a,b,t=1e-8)=>Number.isFinite(a)&&Math.abs(a-b)<=t*Math.max(1,Math.abs(b));
const norm=v=>Math.hypot(v.x,v.y,v.z);
const cross=(v,B)=>({x:v.y*B.z-v.z*B.y,y:v.z*B.x-v.x*B.z,z:v.x*B.y-v.y*B.x});
function verify(s,initial){
 assert.ok(s&&s.fieldDefined&&s.B&&s.a&&!s.domainHalted,'unexpected undefined stock field');
 const v=s.velocity,B=s.B,p=s.position,qm=s.qOverM*(s.geometryType==='uniform-helix'?1:1e6),want=cross(v,B);
 for(const k of ['x','y','z'])assert.ok(near(s.a[k],qm*want[k],1e-9),'Lorentz acceleration '+k);
 assert.ok(near(norm(v),Math.hypot(s.vPerp,s.vParallel),1e-8),'speed conservation');
 assert.ok(near(v.x*s.a.x+v.y*s.a.y+v.z*s.a.z,0,1e-8),'magnetic work');
 if(s.geometryType==='uniform-helix'){
   const w=qm*s.uniformBz,t=s.t,c=Math.cos(w*t),sn=Math.sin(w*t);
   for(const [a,b] of [[B.x,0],[B.y,0],[B.z,s.uniformBz],[v.x,s.vPerp*c],[v.y,-s.vPerp*sn],[v.z,s.vParallel],[p.x,.4+(w===0?s.vPerp*t:s.vPerp/w*sn)],[p.y,w===0?0:s.vPerp/w*(c-1)],[p.z,-1.2+s.vParallel*t]])assert.ok(near(a,b,3e-5),'uniform analytic residual '+JSON.stringify({a,b,s}));
 }else if(s.geometryType==='straight-wire'){
   const rho=Math.hypot(p.x,p.y),m=1e-7*s.currentI/rho*((4-p.z)/Math.hypot(rho,4-p.z)+(4+p.z)/Math.hypot(rho,4+p.z));
   for(const [a,b] of [[B.x,-m*p.y/rho],[B.y,m*p.x/rho],[B.z,0]])assert.ok(near(a,b,1e-12),'finite wire independent field');
 }else{
   const R=s.radiusR,zs=s.geometryType==='single-loop'?[0]:s.geometryType==='helmholtz-coil'?[-R/2,R/2]:Array.from({length:10},(_,k)=>-1.2*R+2.4*R*k/9);
   // Independent midpoint quadrature of the ideal continuous filament,
   // not the engine's discretized endpoint integrator.
   const f={x:0,y:0,z:0},n=2048,d=2*Math.PI/n;
   for(const z of zs)for(let j=0;j<n;j++){
     const th=(j+.5)*d,ct=Math.cos(th),st=Math.sin(th),r={x:p.x-R*ct,y:p.y-R*st,z:p.z-z};
     const c=cross({x:-R*st*d,y:R*ct*d,z:0},r),fac=1e-7*s.currentI/norm(r)**3;
     for(const k of ['x','y','z'])f[k]+=c[k]*fac;
   }
   const err=norm({x:f.x-B.x,y:f.y-B.y,z:f.z-B.z})/Math.max(1e-15,norm(f));
   assert.ok(err<.005,'continuous filament quadrature discrepancy '+err);
   return err;
 }
 return 0;
}
const ensurePanel=async()=>{if(!await page.getByTestId('preset-select').isVisible())await page.getByTestId('rail-btn-parameters').click();await page.getByTestId('preset-select').waitFor();};
const hide=async()=>{if(await page.getByTestId('btn-close-parameter-panel').isVisible())await page.getByTestId('btn-close-parameter-panel').click();await settle();};
const photo=async(row,tag,loc=page)=>{const file=row.id+'-'+tag+'.png';const bytes=await loc.screenshot({path:out+'/'+file,animations:'disabled'});row.images.push({file,sha256:hash(bytes)});};
const checkSpec=(s,spec)=>{const [id,g,q,b,I,u,w,R]=spec;assert.equal(s.geometryType,g,id);assert.equal(s.qOverM,q);if(b!==null)assert.equal(s.uniformBz,b);if(I!==null)assert.equal(s.currentI,I);if(R!==null)assert.equal(s.radiusR,R);assert.equal(s.vPerp,u);assert.equal(s.vParallel,w);assert.equal(s.t,0);};
const setTheme=async()=>{if(await page.locator('html').getAttribute('data-theme')!==theme){await page.getByTestId('btn-tools-menu').click();await page.getByTestId('btn-theme').click();await page.waitForFunction(t=>document.documentElement.dataset.theme===t,theme);if(await page.getByTestId('tools-menu').isVisible())await page.getByTestId('btn-tools-menu').click();}};
async function capture(row,tag){
 const s=await read();assert.ok(s);const residual=verify(s);
 const geom=await stage.evaluate(n=>{
   const box=e=>{const r=e.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height}};
   const vis=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>0&&r.height>0&&s.visibility!=='hidden'&&s.display!=='none'};
   const ids=['right-control-panel','floating-scope-dock','fullscreen-formula','fullscreen-controls','fullscreen-title','e10-legend-stack','e10-focus-legend','three-vector-legend','three-axis-widget','stage-tool-dock','story-hud','btn-expand-oscilloscope'];
   return {stage:box(n),canvases:[...n.querySelectorAll('canvas')].map(box),labels:[...n.querySelectorAll('.pf-3d-label')].filter(vis).map(e=>({text:e.textContent,...box(e)})),masks:ids.flatMap(id=>{const e=document.querySelector('[data-testid="'+id+'"]');return e&&vis(e)?[{id,...box(e)}]:[]}),particle:JSON.parse(n.dataset.e10ParticleProjection||'null'),ring:n.querySelector('[data-testid=e10-occlusion-ring]')?.style.display,fieldCount:Number(n.dataset.fieldLineCount),conductorCount:Number(n.dataset.conductorCount),force:n.dataset.renderedForceArrow,field:n.dataset.renderedFieldArrow,velocity:n.dataset.renderedVelocityArrow,morph:Number(n.dataset.morphT),auto:n.dataset.e10AutoFit,solenoid:JSON.parse(n.dataset.e10SolenoidBounds||'null'),bounds:JSON.parse(n.dataset.e10WireBounds||'null')};
 });
 const issues=[],hit=(a,b)=>a.left<b.right-1&&a.right>b.left+1&&a.top<b.bottom-1&&a.bottom>b.top+1;
 const inside=r=>r.left>=geom.stage.left-1&&r.right<=geom.stage.right+1&&r.top>=geom.stage.top-1&&r.bottom<=geom.stage.bottom+1;
 if(!geom.canvases.some(c=>c.width>100&&c.height>100))issues.push('actual WebGL canvas missing');
 if(s.geometryType==='uniform-helix'&&s.uniformBz===0&&(geom.fieldCount!==0||geom.force!=='false'||geom.field!=='false'))issues.push('zero field fabricated geometry');
 if(s.vPerp===0&&s.geometryType==='uniform-helix'&&geom.force!=='false')issues.push('parallel entry fabricated force');
 if(s.geometryType==='straight-wire'&&geom.conductorCount!==1)issues.push('wire conductor count');
 const p=geom.particle;if(!p?.visible)issues.push('initial particle outside camera');
 else{
   const r={left:geom.stage.left+p.x-p.radiusPx,right:geom.stage.left+p.x+p.radiusPx,top:geom.stage.top+p.y-p.radiusPx,bottom:geom.stage.top+p.y+p.radiusPx};
   if(!inside(r)||geom.masks.some(m=>hit(m,r)))issues.push('particle clipped or hidden by host');
   if(p.occluded&&geom.morph<.999&&geom.ring==='none')issues.push('missing honest occlusion ring');
 }
 for(const l of geom.labels){if(!inside(l)||geom.masks.some(m=>hit(l,m)))issues.push('label clip/host '+l.text);}
 for(let i=0;i<geom.labels.length;i++)for(let j=i+1;j<geom.labels.length;j++)if(hit(geom.labels[i],geom.labels[j]))issues.push('label overlap '+geom.labels[i].text+' '+geom.labels[j].text);
 const title=geom.masks.find(m=>m.id==='fullscreen-title');
 if(title)for(const m of geom.masks.filter(m=>['e10-legend-stack','e10-focus-legend','three-vector-legend'].includes(m.id)))if(hit(title,m))issues.push('title overlaps '+m.id);
 if(geom.solenoid&&geom.auto==='true'&&geom.solenoid.fitOverlaps!==0)issues.push('selected solenoid sample cloud intersects host');
 row.checks.push({tag,state:s,residual,geom,issues});await photo(row,tag);return s;
}
async function native(row){
 const before=await read();
 await page.getByTestId('btn-export-studio').click();
 const preview=page.getByTestId('svg-preview-box');await preview.waitFor({state:'visible'});
 const d=page.waitForEvent('download');await page.getByTestId('btn-download-svg').click();const dl=await d,file=row.id+'-native.svg';await dl.saveAs(out+'/'+file);
 const bytes=fs.readFileSync(out+'/'+file),str=bytes.toString();row.native={file,sha256:hash(bytes)};
 assert.ok(str.includes('z-y 侧投影')&&str.includes('t='+before.t.toFixed(5))&&!/NaN|Infinity/.test(str),'actual native stale/invalid output');
 assert.ok(str.includes('虚线：磁感线')&&str.includes('粗实线'));
 if(before.geometryType==='uniform-helix')assert.ok(!str.includes('I=')&&str.includes('Bz='+before.uniformBz));
 if(before.geometryType==='uniform-helix'&&before.uniformBz===0)assert.ok(!str.includes('stroke-dasharray'));
 else assert.ok(str.includes('stroke-dasharray'));
 const nativeGeom=await preview.locator('svg').evaluate(svg=>{
   const vb=svg.viewBox.baseVal,labels=[...svg.querySelectorAll('text')].map(e=>{const b=e.getBBox();return {text:e.textContent,x:b.x,y:b.y,width:b.width,height:b.height,font:Number(e.getAttribute('font-size'))};});
   return {width:svg.getAttribute('width'),height:svg.getAttribute('height'),vb:{x:vb.x,y:vb.y,width:vb.width,height:vb.height},labels};
 });
 row.native.geom=nativeGeom;await photo(row,'native-preview',preview);
 assert.equal(Number(nativeGeom.width),960);assert.equal(Number(nativeGeom.height),680);
 const issues=nativeGeom.labels.filter(l=>l.x<-.5||l.y<-.5||l.x+l.width>960.5||l.y+l.height>680.5||l.font<18);
 row.native.issues=issues;assert.deepEqual(issues,[],'native labels clipped/too small');
 await page.getByTestId('btn-close-export-studio').click();await settle();assert.deepEqual(await read(),before);
}
try{
 await page.goto(site.origin+'/PhysForge/?model='+model,{waitUntil:'networkidle'});
 await page.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
 await stage.waitFor();await setTheme();await hide();
 await page.getByTestId('btn-fullscreen-speech').click();await page.getByTestId('btn-toggle-story').click();await hud.waitFor();
 const beats=hud.getByRole('button',{name:/第 \d+ 镜：/});await beats.first().waitFor();assert.equal(await beats.count(),4,'actual authored four-beat deck');
 const names=['e10-coil','e10-circle','e10-helix','e10-project'];
 for(let i=0;i<4;i++){
  const row={id:names[i],checks:[],images:[],errors:[],status:'HOLD'};report.rows.push(row);
  try{
   await beats.nth(i).click();
   await page.waitForFunction(i=>document.querySelector('[data-testid=story-progress]')?.textContent===(i+1)+'/4',i);
   await page.waitForFunction(i=>{const n=document.querySelector(i===3?'[data-testid=simulation-canvas]':'[data-testid=three-stage-container]'),s=JSON.parse(n?.dataset.magneticRendered||'null');return s&&s.qOverM===1&&s.vPerp===1.5&&s.vParallel===(i<2?0:1)&&s.geometryType===(i===0?'single-loop':'uniform-helix')&&(i===0?s.t===0&&s.currentI===2.5:s.uniformBz===2&&(i===1?s.t>=Math.PI:s.position.z>=.8));},i,{timeout:25000});
   if(i>0)await page.waitForFunction(()=>document.querySelector('[data-testid=fullscreen-controls] [data-testid=btn-play-pause]')?.getAttribute('aria-label')==='运行');
   await settle();await page.waitForTimeout(220);
   let state;
   if(i!==3)state=await capture(row,'authored');
   else {
     const cv=page.getByTestId('simulation-canvas');await cv.waitFor();assert.equal(await stage.count(),0,'actual flat morph must unmount ThreeStage');
     state=JSON.parse(await cv.getAttribute('data-magnetic-rendered'));verify(state);
     const g=await cv.evaluate(n=>({projection:JSON.parse(n.dataset.e10FlatProjection),canvas:n.getBoundingClientRect().toJSON(),masks:['fullscreen-title','fullscreen-formula','fullscreen-controls','story-hud'].flatMap(id=>{const e=document.querySelector('[data-testid="'+id+'"]');return e?[{id,...e.getBoundingClientRect().toJSON()}]:[]})}));
     const {point,radiusPx,width,height}=g.projection;const r=Math.max(radiusPx,4),x=g.canvas.left+point.x,y=g.canvas.top+point.y;
     const issues=[];if(point.x<r||point.x>width-r||point.y<r||point.y>height-r)issues.push('flat actual particle clipped');
     if(g.masks.some(m=>x+r>m.left&&x-r<m.right&&y+r>m.top&&y-r<m.bottom))issues.push('flat actual particle hidden by host');
     row.checks.push({tag:'actual-flat',state,geom:g,issues});await photo(row,'authored');
   }
   if(i===1)assert.ok(state.t<Math.PI+.2,'circle event freeze overshoot');
   if(i>=2)assert.ok(state.position.z>=.8&&state.position.z<.82,'helix event freeze overshoot');
   if(i===3){const prior=report.rows[2].checks[0]?.state;assert.ok(prior,'spatial comparison missing');assert.deepEqual(state,prior,'same physical endpoint in both projections');}
   row.status=row.checks.some(c=>c.issues.length)?'HOLD_VISUAL':'PASS_SCOPED';
  }catch(e){row.errors.push(String(e.stack||e));await photo(row,'HOLD').catch(()=>{});}
  fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));
 }
 await page.getByTestId('btn-toggle-story').click();await hud.waitFor({state:'hidden'});await page.getByTestId('btn-exit-fullscreen-speech').click();
 // Only the previously red phone solenoid and explicit camera switching
 // need another direct profile. All other direct profiles are in R2.
 if(mode==='phone'){
  const row={id:'finite-solenoid-close-body-domain',checks:[],images:[],errors:[],status:'HOLD'};report.rows.push(row);
  try{
   await page.goto(site.origin+'/PhysForge/?model='+model,{waitUntil:'networkidle'});await stage.waitFor();await setTheme();await ensurePanel();await selectPreset(page,'finite-solenoid-3d',true);
   await page.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=three-stage-container]')?.dataset.magneticRendered||'null')?.geometryType==='finite-solenoid');
   await hide();assert.equal(await page.getByTestId('right-control-panel').count(),0);
   await page.waitForFunction(()=>{const d=JSON.parse(document.querySelector('[data-testid=three-stage-container]')?.dataset.e10SolenoidBounds||'null');return d&&d.fitOverlaps===0&&d.mode==='body';});
   const before=await capture(row,'workbench-closed');
   for(const view of ['workbench','classroom']){
    if(view==='classroom'){await page.getByTestId('btn-fullscreen-speech').click();await stage.waitFor();}
    for(const focus of ['body','domain']){
     await page.getByTestId('e10-frame-'+focus).click();
     await page.waitForFunction(f=>{const n=document.querySelector('[data-testid=three-stage-container]'),d=JSON.parse(n?.dataset.e10SolenoidBounds||'null');return d?.mode===f&&n.dataset.e10AutoFit==='true'&&document.querySelector('[data-testid=e10-frame-'+f+']')?.getAttribute('aria-pressed')==='true';},focus);
     await settle();await page.waitForTimeout(200);assert.deepEqual(await capture(row,view+'-'+focus),before);
     const d=row.checks.at(-1).geom.solenoid,fit=focus==='domain'?d.bounds:d.body;
     assert.equal(d.fitSamples,focus==='domain'?d.samples:d.bodySamples);assert.equal(d.fitOverlaps,0);
     assert.ok(fit.visible&&fit.left>=0&&fit.right<=d.viewport.width&&fit.top>=0&&fit.bottom<=d.viewport.height);
     if(focus==='domain')assert.equal(d.overlaps,0);
    }
   }
   row.status=row.checks.some(c=>c.issues.length)?'HOLD_VISUAL':'PASS_SCOPED';
  }catch(e){row.errors.push(String(e.stack||e));await photo(row,'HOLD').catch(()=>{});}
 }
 if(mode==='desktop'&&theme==='chalkboard'){
  await page.goto(site.origin+'/PhysForge/?model='+model,{waitUntil:'networkidle'});await stage.waitFor();await setTheme();
  const counts=()=>stage.evaluate(n=>({field:Number(n.dataset.fieldLineCount),conductor:Number(n.dataset.conductorCount),v:n.dataset.renderedVelocityArrow,a:n.dataset.renderedForceArrow,B:n.dataset.renderedFieldArrow}));
  for(const id of ids){
   const row={id:id+'-controls',checks:[],images:[],errors:[],status:'HOLD'};report.rows.push(row);
   try{
    await ensurePanel();await selectPreset(page,id,true);await settle();await page.waitForTimeout(180);
    const initial=await read();verify(initial);assert.equal(initial.t,0);
    const panel=page.getByTestId('right-control-panel'),detail=panel.locator('details').filter({hasText:'图层'});
    if(!await detail.evaluate(e=>e.open))await detail.locator('summary').click();
    for(const [key,label] of [['conductor','3D 载流线圈/导线'],['field','3D Biot-Savart 空间磁感线'],['vectors','速度、磁场与洛伦兹加速度']]){
      const checkbox=panel.getByRole('checkbox',{name:label,exact:true});await checkbox.scrollIntoViewIfNeeded();await settle();
      const visible=await counts();assert.ok(await checkbox.isChecked());
      if(key==='conductor'&&!visible.conductor||key==='field'&&!visible.field)continue;
      const first=hash(await stage.screenshot({animations:'disabled'}));
      await checkbox.uncheck();await page.waitForFunction(k=>{const n=document.querySelector('[data-testid=three-stage-container]'),d=n?.dataset;return k==='conductor'?Number(d?.conductorCount)===0:k==='field'?Number(d?.fieldLineCount)===0:d?.renderedVelocityArrow==='false'&&d?.renderedFieldArrow==='false'&&d?.renderedForceArrow==='false';},key);
      await settle();assert.deepEqual(await read(),initial);const hidden=await counts();assert.notEqual(hash(await stage.screenshot({animations:'disabled'})),first,'actual layer raster unchanged '+key);
      await checkbox.check();await page.waitForFunction(({v,k})=>{const d=document.querySelector('[data-testid=three-stage-container]')?.dataset;return k==='conductor'?Number(d?.conductorCount)===v.conductor:k==='field'?Number(d?.fieldLineCount)===v.field:d?.renderedVelocityArrow===v.v&&d?.renderedForceArrow===v.a&&d?.renderedFieldArrow===v.B;},{v:visible,k:key});
      await settle();assert.deepEqual(await read(),initial);assert.deepEqual(await counts(),visible);row.checks.push({tag:'layer',key,visible,hidden});
    }
    await hide();await photo(row,'restored');
    if(id==='uniform-3d-helical-pitch'){
      const point=()=>stage.evaluate(n=>JSON.parse(n.dataset.e10ParticleProjection));
      const start=await point(),box=await stage.boundingBox();const x=box.x+box.width*.45,y=box.y+box.height*.5;
      assert.ok(await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.tagName==='CANVAS',{x,y}),'actual orbit hit target');
      await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+70,y+35,{steps:8});await page.mouse.up();await settle();await page.waitForTimeout(250);
      const moved=await point();assert.ok(Math.hypot(moved.x-start.x,moved.y-start.y)>5,'orbit did not change projection');assert.deepEqual(await read(),initial);assert.equal(await stage.getAttribute('data-e10-auto-fit'),'false');
      await page.mouse.wheel(0,-180);await settle();await page.waitForTimeout(220);const zoom=await point();assert.ok(Math.hypot(zoom.x-moved.x,zoom.y-moved.y)>2,'zoom did not change projection');assert.deepEqual(await read(),initial);await photo(row,'manual-orbit');
      await page.getByTestId('btn-reset-view').click();await page.waitForFunction(()=>document.querySelector('[data-testid=three-stage-container]')?.dataset.e10AutoFit==='true');await settle();assert.deepEqual(await read(),initial);
      await page.getByTestId('btn-view-3d').click();const cv=page.getByTestId('simulation-canvas');await cv.waitFor();await page.waitForFunction(()=>!!document.querySelector('[data-testid=simulation-canvas]')?.dataset.magneticRendered);assert.deepEqual(JSON.parse(await cv.getAttribute('data-magnetic-rendered')),initial);await photo(row,'flat');
      await page.getByTestId('btn-view-3d').click();await stage.waitFor();await page.waitForFunction(()=>!!document.querySelector('[data-testid=three-stage-container]')?.dataset.magneticRendered);assert.deepEqual(await read(),initial);await photo(row,'3d-restore');
      row.checks.push({tag:'orbit-and-morph',start,moved,zoom});
    }
    row.status='PASS_SCOPED';
   }catch(e){row.errors.push(String(e.stack||e));await photo(row,'HOLD').catch(()=>{});}
   fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));
  }
 }
 assert.equal(report.rows.length,mode==='phone'?5:mode==='desktop'&&theme==='chalkboard'?13:4);assert.deepEqual(report.errors,[]);assert.deepEqual(report.external,[]);
 assert.ok(report.rows.every(r=>r.status==='PASS_SCOPED'),JSON.stringify(report.rows.map(r=>({id:r.id,status:r.status,errors:r.errors,issues:r.checks.flatMap(c=>c.issues)}))));
 report.status='PASS_SCOPED';
}finally{fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));await context.close();await browser.close();await new Promise(r=>site.server.close(r));}
