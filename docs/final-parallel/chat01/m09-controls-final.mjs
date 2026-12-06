import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from '../../../scripts/visual-audit.mjs';
const mode=process.argv[2],theme=process.argv[3],root='apps/web/dist',out='artifacts/chat01-m09-controls-final-'+mode+'-'+theme;
const sizes={phone:{width:390,height:844},compact:{width:1024,height:571},mid:{width:1280,height:720},desktop:{width:1920,height:1080},large:{width:2560,height:1440},uhd:{width:3840,height:2160}};
const cfg=sizes[mode];assert.ok(cfg&&['chalkboard','projector'].includes(theme));
const hash=b=>createHash('sha256').update(b).digest('hex'),auditSource=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const build=JSON.parse(fs.readFileSync(root+'/t02-build-provenance.json'));assert.equal(build.source,process.env.PRODUCT_SHA);
const diff=execFileSync('git',['diff','--name-only',build.source,auditSource],{encoding:'utf8'}).trim().split('\n').filter(Boolean);
assert.ok(diff.every(p=>p.startsWith('docs/final-parallel/chat01/')||p.startsWith('.github/workflows/')),'product differs from exact build');
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{const p=path.join(d,e.name);return e.isDirectory()?walk(p):e.name==='t02-build-provenance.json'?[]:[[path.relative(root,p),hash(fs.readFileSync(p))]];});
assert.equal(hash(JSON.stringify(walk(root))),build.distSha256);
const model='mech-collision-recoil';
const specs=[
 ['oblique-equal-mass-elastic','collision-2d-oblique',2,2,4,.36,2,.3,.3],
 ['elastic-1d-heavy-hits-light','collision-1d',4,1,3,0,2,.35,.25],
 ['bullet-hits-block','bullet-block',.5,2,8,0,1.8,.14,.35],
 ['boat-person-recoil','boat-recoil',1,3,2,0,3,.25,.35],
 ['oblique-miss','collision-2d-oblique',2,2,4,.66,2,.3,.3],
 ['oblique-grazing','collision-2d-oblique',2,2,4,.6,2,.3,.3],
 ['bullet-exit','bullet-block',.5,2,8,0,1,.14,.35],
 ['block-force-pair','bullet-block',.5,2,8,0,4,.14,.35],
 ['boat-zero-speed','boat-recoil',1,3,0,0,3,.25,.35]
];
const near=(a,b,tol=1e-7)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=tol*Math.max(1,Math.abs(b)),JSON.stringify({a,b}));
function verify(s,spec){
 const [id,m,m1,m2,u,b,L,r1,r2]=spec,M=m1+m2,t=s.t,boat=m==='boat-recoil',bullet=m==='bullet-block';
 assert.equal(s.mode,m);near(s.v10,u);near(s.impactParamB,b);near(s.blockLength,L);
 const p=boat?0:m1*u,x10=boat?-.45*L:bullet?-Math.max(2.4,L/2+.2):-2.6,y10=boat?.35:b;
 for(const [a,z] of [[s.px,p],[s.py,0],[s.xCm,m1*x10/M+p*t/M],[s.yCm,m1*y10/M],[s.px1,m1*s.vx1],[s.px2,m2*s.vx2],[s.py1,m1*s.vy1],[s.py2,m2*s.vy2],[s.ek,.5*m1*(s.vx1**2+s.vy1**2)+.5*m2*(s.vx2**2+s.vy2**2)]])near(a,z);
 if(boat){const T=u?1.8*L/u:Infinity,f=Math.min(1,t/T),d=-.45*L+.9*L*(f-Math.sin(2*Math.PI*f)/(2*Math.PI)),v=f===1?0:u*Math.sin(Math.PI*f)**2;near(s.relativePosition,d);near(s.relativeSpeed,v);assert.ok(!('energyResidual'in s));if(!u)assert.ok(!('walkDuration'in s));}
 else if(bullet){const entry=(-x10-L/2)/u,a=10*(1/m1+1/m2),stop=u/a,exit=L<u*u/(2*a)?2*L/(u+Math.sqrt(u*u-2*a*L)):Infinity,h=Math.max(0,Math.min(t-entry,stop,exit)),d=u*h-.5*a*h*h,v=u-a*h;near(s.penetrationDist,d);near(s.heatLostJ,10*d);near(s.relativeSpeed,v);near(s.ek+s.heatLostJ,.5*m1*u*u);if(t>entry+1e-8)near(s.entryTime,entry);if(t>entry+Math.min(stop,exit)+1e-8){near(s.phaseEndTime,entry+Math.min(stop,exit));assert.equal(s.phase,exit<stop?3:2);}}
 else{const R=r1+r2,hit=b<R-1e-10?(2.6-Math.sqrt(R*R-b*b))/u:Infinity;near(s.ek,.5*m1*u*u);assert.ok(s.gap>=-1e-8);if(t>hit+1e-8){const nx=Math.sqrt(R*R-b*b)/R,ny=-b/R,J=2*m1*m2/M*u*nx;near(s.impactTime,hit);near(s.normalImpulse,J);near(s.vx1,u-J*nx/m1);near(s.vy1,-J*ny/m1);near(s.vx2,J*nx/m2);near(s.vy2,J*ny/m2);if(id==='oblique-equal-mass-elastic')near(s.vDotProduct,0);}else if(t<hit-1e-8){assert.equal(s.collided,0);near(s.vx1,u);near(s.y1,b);}}
}
fs.mkdirSync(out,{recursive:true});const report={build,auditSource,mode,theme,rows:[],errors:[],external:[],status:'RUNNING'};
const site=await startDistServer(),browser=await launchBrowser();
const context=await browser.newContext({viewport:cfg,deviceScaleFactor:mode==='phone'?2:1,locale:'zh-CN',serviceWorkers:'block',acceptDownloads:true});
const page=await context.newPage();page.setDefaultTimeout(15000);page.on('pageerror',e=>report.errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(site.origin+'/'))report.external.push(r.url());});
const cv=page.getByTestId('simulation-canvas'),settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const read=()=>cv.evaluate(n=>JSON.parse(n.dataset.collisionRendered||'null'));
const save=async(row,tag,loc=page)=>{const file=row.id+'-'+tag+'.png';row.images.push({file,sha256:hash(await loc.screenshot({path:out+'/'+file,animations:'disabled'}))});};
const hide=async()=>{if(await page.getByTestId('btn-close-parameter-panel').isVisible())await page.getByTestId('btn-close-parameter-panel').click();await settle();};
const check=async(row,spec,tag)=>{const s=await read();verify(s,spec);
 const g=await cv.evaluate(n=>({canvas:n.getBoundingClientRect().toJSON(),vp:JSON.parse(n.dataset.collisionViewport),measured:JSON.parse(n.dataset.measuredMechanics),masks:['fullscreen-title','fullscreen-formula','fullscreen-controls','story-hud','right-control-panel','floating-scope-dock','stage-tool-dock'].flatMap(id=>{const e=document.querySelector('[data-testid="'+id+'"]');if(!e)return[];const r=e.getBoundingClientRect(),style=getComputedStyle(e);return r.width>0&&r.height>0&&style.visibility!=='hidden'?[{id,...r.toJSON()}]:[];})}));
 const v=g.vp,ppm=.24*Math.min(v.width,v.height)*v.scale,ox=.45*v.width+v.offsetX,oy=.5*v.height+v.offsetY;
 assert.ok(ppm>0&&Number.isFinite(ppm));const points=[[s.x1,s.y1],[s.x2,s.y2]].map(([x,y])=>({x:ox+x*ppm,y:oy-y*ppm}));
 for(const a of points){assert.ok(a.x>=0&&a.x<=v.width&&a.y>=0&&a.y<=v.height,'body center outside real canvas '+JSON.stringify({a,v}));const x=a.x+g.canvas.left,y=a.y+g.canvas.top;assert.ok(!g.masks.some(m=>x>m.left+1&&x<m.right-1&&y>m.top+1&&y<m.bottom-1),'body center hidden by host '+JSON.stringify({a,masks:g.masks}));}
 row.checks.push({tag,state:s,geom:g,points});await save(row,tag);return s;};
try{
 for(const spec of specs){const id=spec[0],row={id,status:'HOLD',images:[],checks:[],errors:[]};report.rows.push(row);
 try{
 await page.goto(site.origin+'/PhysForge/?model='+model,{waitUntil:'networkidle'});await page.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
 const menu=page.getByTestId('preset-select');if(!await menu.isVisible())await page.getByTestId('rail-btn-parameters').click();await menu.selectOption(id);await settle();const initial=await read();verify(initial,spec);
 const panel=page.getByTestId('right-control-panel'),detail=panel.locator('details').filter({hasText:'图层'});if(!await detail.evaluate(e=>e.open))await detail.locator('summary').click();
 for(const label of ['真实物体与平面几何','同标尺动量矢量图','真实质心轨迹 / 轴线','速度与碰撞法向']){
  const box=panel.getByRole('checkbox',{name:label,exact:true});await box.scrollIntoViewIfNeeded();await page.mouse.move(10,10);await settle();assert.ok(await box.isChecked());
  // Mobile inspector changes the available stage. Compare the actual
  // same closed-panel stage, not transient differently sized layouts.
  const sample=async()=>{await hide();await page.mouse.move(5,5);await page.waitForTimeout(220);await settle();return cv.evaluate(c=>({raster:c.toDataURL(),vp:JSON.parse(c.dataset.collisionViewport)}));};
  const reopen=async()=>{if(!await panel.isVisible())await page.getByTestId('rail-btn-parameters').click();if(!await detail.evaluate(e=>e.open))await detail.locator('summary').click();await box.scrollIntoViewIfNeeded();};
  const before=await sample();await reopen();await box.uncheck();const hidden=await sample();assert.deepEqual(await read(),initial);assert.notEqual(hash(hidden.raster),hash(before.raster),label+' actual raster unchanged');
  await reopen();await box.check();const restored=await sample();assert.deepEqual(await read(),initial);assert.deepEqual(restored.vp,before.vp,'same closed-panel viewport');assert.equal(hash(restored.raster),hash(before.raster),'same closed-panel raster');row.checks.push({label,before:hash(before.raster),hidden:hash(hidden.raster),restored:hash(restored.raster),poses:[before.vp,hidden.vp,restored.vp]});await reopen();
 }
 await hide();await save(row,'layers-restored');
 if(id==='oblique-equal-mass-elastic'){
  const vp=()=>cv.evaluate(c=>JSON.parse(c.dataset.collisionViewport));const base=await vp(),r=await cv.boundingBox();
  let point;for(const [fx,fy] of [[.15,.12],[.75,.15],[.15,.45],[.6,.25],[.25,.6],[.7,.55]]){const x=r.x+r.width*fx,y=r.y+r.height*fy;if(!await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.getAttribute('data-testid')==='simulation-canvas',{x,y}))continue;await page.mouse.move(x,y);await settle();if(await cv.evaluate(c=>c.style.cursor)==='grab'){point={x,y};break;}}
  assert.ok(point,'no real pan hit target');await page.mouse.down();await page.mouse.move(point.x+20,point.y+14,{steps:5});await page.mouse.up();await settle();const pan=await vp();assert.deepEqual(await read(),initial);assert.ok(Math.abs(pan.offsetX-base.offsetX-20)<1.5);
  await page.mouse.wheel(0,-100);await settle();const zoom=await vp();assert.ok(zoom.scale>pan.scale*1.05);assert.deepEqual(await read(),initial);await save(row,'manual-camera');await page.getByTestId('btn-reset-view').click();await settle();const reset=await vp();assert.equal(await cv.getAttribute('data-collision-auto-fit'),'true');assert.deepEqual(await read(),initial);row.checks.push({camera:{base,pan,zoom,reset}});
 }
 await page.getByTestId('btn-fullscreen-speech').click();await settle();const play=page.getByTestId('fullscreen-controls').getByTestId('btn-play-pause');await play.click();
 const target=spec[1]==='boat-recoil'?(spec[4]?2.8:.6):spec[1]==='collision-1d'?.85:.85;
 const trace=await page.evaluate(async target=>{const rows=[];const deadline=performance.now()+26000;while(performance.now()<deadline){const s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.collisionRendered||'null');if(s&&(!rows.length||s.t>rows.at(-1).t+1e-8)){rows.push(s);if(s.t>=target)break;}await new Promise(r=>setTimeout(r,45));}return rows;},target);
 if(await play.getAttribute('aria-label')==='暂停')await play.click();await settle();assert.ok(trace.length>=4&&trace.at(-1).t>=target);for(const state of trace)verify(state,spec);row.trace=trace;await save(row,'dynamic-final');
 await page.getByTestId('btn-exit-fullscreen-speech').click();await settle();assert.ok((await read()).t>=target);row.status='PASS_SCOPED';
 }catch(e){row.errors.push(String(e.stack||e));await save(row,'HOLD').catch(()=>{});}
 fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));
 }
 assert.equal(report.rows.length,9);assert.deepEqual(report.errors,[]);assert.deepEqual(report.external,[]);assert.ok(report.rows.every(r=>r.status==='PASS_SCOPED'),JSON.stringify(report.rows.filter(r=>r.status!=='PASS_SCOPED').map(r=>({id:r.id,errors:r.errors}))));report.status='PASS_SCOPED';
}finally{fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));await context.close();await browser.close();await new Promise(r=>site.server.close(r));}
