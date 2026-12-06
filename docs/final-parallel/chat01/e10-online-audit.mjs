import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer,selectPreset} from '../../../scripts/visual-audit.mjs';
const mode=process.argv[2],theme=process.argv[3],root='apps/web/dist',out='artifacts/chat01-e10-'+mode+'-'+theme;
const sizes={phone:{width:390,height:844},compact:{width:1024,height:571},mid:{width:1280,height:720},desktop:{width:1920,height:1080},large:{width:2560,height:1440},uhd:{width:3840,height:2160}};
const cfg=sizes[mode];assert.ok(cfg&&['chalkboard','projector'].includes(theme));
const hash=b=>createHash('sha256').update(b).digest('hex'),source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const build=JSON.parse(fs.readFileSync(root+'/t02-build-provenance.json'));assert.equal(source,process.env.GITHUB_SHA);assert.equal(build.source,source);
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
 await stage.waitFor();await setTheme();
 const initial={};
 for(const spec of specs){
   const id=spec[0],row={id,checks:[],images:[],errors:[],status:'HOLD'};report.rows.push(row);
   try{
     await ensurePanel();await selectPreset(page,id,true);
     await page.waitForFunction(([g,q,u,w])=>{const s=JSON.parse(document.querySelector('[data-testid=three-stage-container]')?.dataset.magneticRendered||'null');return s?.geometryType===g&&s.qOverM===q&&s.vPerp===u&&s.vParallel===w&&s.t===0;},[spec[1],spec[2],spec[5],spec[6]]);
     await settle();checkSpec(await read(),spec);await hide();
     initial[id]=await capture(row,'workbench');
     await page.getByTestId('btn-fullscreen-speech').click();await stage.waitFor();await settle();assert.deepEqual(await read(),initial[id]);await capture(row,'classroom');
     await page.getByTestId('btn-exit-fullscreen-speech').click();await settle();assert.deepEqual(await read(),initial[id]);
     if(mode==='desktop'&&theme==='chalkboard'){
       const play=page.locator('[data-testid=topbar] [data-testid=btn-play-pause]');await play.click();
       const frames=await page.evaluate(async()=>{
         const r=[],start=performance.now();while(performance.now()-start<12000){await new Promise(requestAnimationFrame);const s=JSON.parse(document.querySelector('[data-testid=three-stage-container]')?.dataset.magneticRendered||'null');if(s&&(!r.length||s.t>r.at(-1).t))r.push(s);if(s?.t>=.55)break;}return r;
       });
       await play.click();await settle();assert.ok(frames.length>=3&&frames.at(-1).t>=.55,'not enough actual dynamic samples');
       row.frames=frames.map(s=>({s,residual:verify(s)}));const late=await read();assert.ok(late.t>=.55);verify(late);await photo(row,'late');await native(row);
       await page.getByTestId('btn-reset').click();await page.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=three-stage-container]')?.dataset.magneticRendered||'null')?.t===0);await settle();assert.deepEqual(await read(),initial[id]);
     }
     row.status=row.checks.some(c=>c.issues.length)?'HOLD_VISUAL':'PASS_SCOPED';
   }catch(e){row.errors.push(String(e.stack||e));await photo(row,'HOLD').catch(()=>{});if(await page.getByTestId('btn-close-export-studio').isVisible())await page.getByTestId('btn-close-export-studio').click().catch(()=>{});if(await page.getByTestId('btn-exit-fullscreen-speech').isVisible())await page.getByTestId('btn-exit-fullscreen-speech').click().catch(()=>{});}
   fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));
 }
 const story={id:'stock-story',checks:[],images:[],errors:[],status:'HOLD'};report.rows.push(story);
 try{
   assert.equal(Object.keys(initial).length,9);await hide();await page.getByTestId('btn-fullscreen-speech').click();await page.getByTestId('btn-toggle-story').click();
   const select=page.getByTestId('story-deck-select');await select.waitFor();await select.selectOption(model+':presets');
   await hud.waitFor();const beats=hud.getByRole('button',{name:/第 \d+ 镜：/});await beats.first().waitFor();assert.equal(await beats.count(),9);
   for(let i=0;i<9;i++){await beats.nth(i).click();await page.waitForFunction(({i,s})=>document.querySelector('[data-testid=story-progress]')?.textContent===(i+1)+'/9'&&JSON.stringify(JSON.parse(document.querySelector('[data-testid=three-stage-container]')?.dataset.magneticRendered||'null'))===JSON.stringify(s),{i,s:initial[ids[i]]});await settle();await capture(story,ids[i]);}
   story.status=story.checks.some(c=>c.issues.length)?'HOLD_VISUAL':'PASS_SCOPED';await page.getByTestId('btn-toggle-story').click();await hud.waitFor({state:'hidden'});await page.getByTestId('btn-exit-fullscreen-speech').click();
 }catch(e){story.errors.push(String(e.stack||e));await photo(story,'HOLD').catch(()=>{});}
 assert.equal(report.rows.length,10);assert.deepEqual(report.errors,[]);assert.deepEqual(report.external,[]);
 assert.ok(report.rows.every(r=>r.status==='PASS_SCOPED'),JSON.stringify(report.rows.filter(r=>r.status!=='PASS_SCOPED').map(r=>({id:r.id,status:r.status,errors:r.errors,issues:r.checks.flatMap(c=>c.issues)}))));
 report.status='PASS_SCOPED';
}finally{fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));await context.close();await browser.close();await new Promise(r=>site.server.close(r));}
