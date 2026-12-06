import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from '../../../scripts/visual-audit.mjs';
const mode=process.argv[2],theme=process.argv[3],root='apps/web/dist',out='artifacts/chat01-m09-r2-'+mode+'-'+theme;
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
 if(await page.locator('html').getAttribute('data-theme')!==theme){await page.getByTestId('btn-tools-menu').click();await page.getByTestId('btn-theme').click();await page.waitForFunction(t=>document.documentElement.dataset.theme===t,theme);if(await page.getByTestId('tools-menu').isVisible())await page.getByTestId('btn-tools-menu').click();}
 const select=page.getByTestId('preset-select');if(!await select.isVisible())await page.getByTestId('rail-btn-parameters').click();await select.selectOption(id);await settle();assert.equal(await select.inputValue(),id);await hide();
 const initial=await check(row,spec,'workbench');assert.equal(initial.t,0);
 await page.getByTestId('btn-fullscreen-speech').click();await settle();const full=await check(row,spec,'classroom');assert.deepEqual(full,initial);
 if(mode==='desktop'&&theme==='chalkboard'){
 const play=page.getByTestId('fullscreen-controls').getByTestId('btn-play-pause');await play.click();
 const target=spec[1]==='boat-recoil'?(spec[4]?1.1:.55):spec[1]==='collision-1d'?.8:spec[0]==='block-force-pair'?.2:.65;
 await page.waitForFunction(t=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.collisionRendered||'null')?.t>=t,target,{timeout:25000});
 if(await play.getAttribute('aria-label')==='暂停')await play.click();await settle();await check(row,spec,'late');
 }
 await page.getByTestId('btn-exit-fullscreen-speech').click();await settle();
 if(mode==='desktop'&&theme==='chalkboard'){
 const s=await read();await page.getByTestId('btn-export-studio').click();const preview=page.getByTestId('svg-preview-box');await preview.waitFor();await settle();await save(row,'native-preview',preview);
 const downloadPromise=page.waitForEvent('download');await page.getByTestId('btn-download-svg').click();const d=await downloadPromise,file=id+'-native.svg';await d.saveAs(out+'/'+file);const xml=fs.readFileSync(out+'/'+file,'utf8');assert.ok(xml.includes('p总')&&xml.includes('t='+s.t.toFixed(5))&&xml.includes('同一标尺'));row.native={file,sha256:hash(xml)};
 const boxes=await preview.locator('svg').evaluate(svg=>{const vb=svg.viewBox.baseVal;return {vb:{x:vb.x,y:vb.y,w:vb.width,h:vb.height},texts:[...svg.querySelectorAll('text')].map(t=>{const b=t.getBBox();return {text:t.textContent,x:b.x,y:b.y,w:b.width,h:b.height};})};});
 assert.ok(boxes.texts.length>4);const bad=boxes.texts.filter(t=>t.x<boxes.vb.x-1||t.y<boxes.vb.y-1||t.x+t.w>boxes.vb.x+boxes.vb.w+1||t.y+t.h>boxes.vb.y+boxes.vb.h+1);row.native.boxes=boxes;assert.deepEqual(bad,[],'native text clipping');
 await page.getByTestId('btn-close-export-studio').click();
 }
 row.status='PASS_SCOPED';
 }catch(e){row.errors.push(String(e.stack||e));await save(row,'HOLD').catch(()=>{});}
 fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));
 }
 // The generated deck is based on the actual preset inventory.
 const story={id:'stock-story',status:'HOLD',images:[],checks:[],errors:[]};report.rows.push(story);
 try{
 await page.goto(site.origin+'/PhysForge/?model='+model,{waitUntil:'networkidle'});await page.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
 if(await page.locator('html').getAttribute('data-theme')!==theme){await page.getByTestId('btn-tools-menu').click();await page.getByTestId('btn-theme').click();await page.waitForFunction(t=>document.documentElement.dataset.theme===t,theme);if(await page.getByTestId('tools-menu').isVisible())await page.getByTestId('btn-tools-menu').click();}
 const menu=page.getByTestId('preset-select');if(!await menu.isVisible())await page.getByTestId('rail-btn-parameters').click();
 const options=await menu.locator('option[value]:not([value=""])').evaluateAll(es=>es.map(e=>e.value));assert.deepEqual([...options].sort(),specs.map(s=>s[0]).sort());const expected={};
 for(const id of options){await menu.selectOption(id);await settle();expected[id]=await read();assert.equal(expected[id].t,0);verify(expected[id],specs.find(s=>s[0]===id));}
 await hide();await page.getByTestId('btn-fullscreen-speech').click();await page.getByTestId('btn-toggle-story').click();const hud=page.getByTestId('story-hud'),beats=hud.getByRole('button',{name:/第 \d+ 镜：/});await hud.waitFor();await beats.first().waitFor();assert.equal(await beats.count(),9);
 for(const [i,id] of options.entries()){await beats.nth(i).click();await page.waitForFunction(({i,s})=>document.querySelector('[data-testid=story-progress]')?.textContent===(i+1)+'/9'&&JSON.stringify(JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.collisionRendered||'null'))===JSON.stringify(s),{i,s:expected[id]});await settle();assert.ok((await page.getByTestId('story-caption').textContent())?.trim());await check(story,specs.find(s=>s[0]===id),'beat-'+id);}
 await beats.first().click();await settle();assert.deepEqual(await read(),expected[options[0]]);await page.getByTestId('btn-toggle-story').click();await hud.waitFor({state:'hidden'});await page.getByTestId('btn-exit-fullscreen-speech').click();story.status='PASS_SCOPED';
 }catch(e){story.errors.push(String(e.stack||e));await save(story,'HOLD').catch(()=>{});}
 assert.equal(report.rows.length,10);assert.deepEqual(report.errors,[]);assert.deepEqual(report.external,[]);assert.ok(report.rows.every(r=>r.status==='PASS_SCOPED'),JSON.stringify(report.rows.filter(r=>r.status!=='PASS_SCOPED').map(r=>({id:r.id,errors:r.errors}))));report.status='PASS_SCOPED';
}finally{fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));await context.close();await browser.close();await new Promise(r=>site.server.close(r));}
