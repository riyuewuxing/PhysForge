// Exact product browser and native offline gaps for N03/S02.
// Reports record actual sources and retain all failures; no strict auto-promotion.
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {gzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
import {launchBrowser,startDistServer,selectPreset,auditV3DeviceGeometry} from './visual-audit.mjs';
const target=process.argv[2],root='apps/web/dist';
const cases={
 alpha:{preset:'cloud-chamber-alpha-external',mode:'cloud-chamber-recoil',decayKind:'alpha',ratio:43},
 beta:{preset:'cloud-chamber-beta-internal',mode:'cloud-chamber-recoil',decayKind:'beta-minus',ratio:91},
 half:{preset:'half-life-mc-ensemble',mode:'half-life-mc',N:1600},
 static:{preset:'chain-fission-control-rod',mode:'chain-fission'}
};
assert.ok(target in cases||['story','s02-3d'].includes(target),'unknown target');
const hash=b=>createHash('sha256').update(b).digest('hex'),git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim();
const source=git('rev-parse','HEAD'),build=JSON.parse(fs.readFileSync(root+'/t02-build-provenance.json')),product=build.source;
assert.equal(product,source,'test the exact newly built product');
assert.equal(git('merge-base',product,source),product);
assert.ok(git('diff','--name-only',product,source).split('\n').filter(Boolean).every(x=>x.startsWith('docs/')||x==='CHAT_SESSION_HANDOFF.md'||x==='scripts/requalification-c010-t01-n03-native.mjs'||x==='.github/workflows/v4-c009-t04-n03-native.yml'));
const walk=dir=>fs.readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{const p=path.join(dir,e.name);return e.isDirectory()?walk(p):e.name==='t02-build-provenance.json'?[]:[[path.relative(root,p),hash(fs.readFileSync(p))]];});
assert.equal(build.source,product);assert.equal(hash(JSON.stringify(walk(root))),build.distSha256);assert.equal(hash(fs.readFileSync(root+'/index.html')),build.indexSha256);
const out=path.resolve('artifacts/c010-t04-n03-native',target);fs.mkdirSync(out,{recursive:true});
const report={source,product,build,target,status:'NOT_SIGNED',phases:[],errors:[],scope:'Actual native SVG, file:// or Story/3D checks; not automatic strict acceptance.'};
let browser,server,origin;
const near=(a,b,tol=1e-8)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=tol,JSON.stringify({a,b,tol}));
const settle=page=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
async function read(page,id='simulation-canvas'){
 const c=page.getByTestId(id);await c.waitFor();
 await page.waitForFunction(id=>!!document.querySelector('[data-testid="'+id+'"]')?.dataset.nuclearRendered,id);
 await settle(page);return JSON.parse(await c.getAttribute('data-nuclear-rendered'));
}
function physics(s,c){
 assert.equal(s.mode,c.mode);
 if(c.decayKind){assert.equal(s.decayKind,c.decayKind);near(s.radiusRatio,c.ratio,1e-5);near(s.qValueMev,s.emittedKineticMev+s.daughterKineticMev,1e-9);near(s.outerTime,0);}
 if(c.N){assert.ok(Number.isInteger(s.remainingCount)&&s.remainingCount>=0&&s.remainingCount<=c.N);near(s.expectedRemainingCount,c.N*2**(-s.t/s.halfLifeS),1e-6);}
 if(!c.N){near(s.t,0);near(s.outerTime,0);}
}
async function photo(page,r,name,state){
 await settle(page);const file=name+'.png',sha256=hash(await page.screenshot({path:path.join(out,file),animations:'disabled'}));
 r.photos.push({file,sha256,state});
}
async function phase(name,cfg,task){
 const r={name,cfg,photos:[],errors:[],external:[],status:'OPEN'};report.phases.push(r);
 const context=await browser.newContext({viewport:{width:cfg.width,height:cfg.height},deviceScaleFactor:cfg.dpr??1,offline:!!cfg.offline,serviceWorkers:'block',locale:'zh-CN',acceptDownloads:true});
 const page=await context.newPage();page.setDefaultTimeout(18000);
 page.on('pageerror',e=>r.errors.push(e.message));
 page.on('request',q=>{if(/^https?:/.test(q.url())&&(cfg.offline||!q.url().startsWith(origin+'/')))r.external.push(q.url());});
 try{await task(page,r);assert.deepEqual(r.errors,[]);assert.deepEqual(r.external,[]);r.status='SCOPED_PASS';}
 catch(e){r.status='FAIL';r.errors.push(e.stack??String(e));try{await photo(page,r,name+'-failure',null);}catch{}}
 finally{await context.close();fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));}
}
async function open(page,c){
 await page.goto(origin+'/PhysForge/?model=modern-nuclear-recoil-decay&preset='+c.preset,{waitUntil:'domcontentloaded'});
 await page.waitForFunction(p=>document.querySelector('[data-testid="preset-select"]')?.value===p,c.preset);
 const s=await read(page);physics(s,c);return s;
}
function checkSvg(svg,c){
 assert.match(svg,/<svg[\s>]/);assert.ok(!/NaN|Infinity|<script\b/.test(svg),'invalid SVG geometry or embedded script');
 const required=c.decayKind?['实线：出射粒子；虚线：反冲子核',c.decayKind==='alpha'?'α 二体理想化':'β⁻ 端点理想化','同一比例的轨迹截段']:c.N?['N/N₀','t / s','样本阶梯','理论期望']:['抽象代际期望','G0','G8'];
 for(const t of required)assert.ok(svg.includes(t),'missing native SVG label '+t);
}
async function inspectOfflineInk(page,r,c){
 const data=await page.getByTestId('sf-canvas').evaluate(canvas=>{
   const {width:w,height:h}=canvas,px=canvas.getContext('2d').getImageData(0,0,w,h).data;
   const colors=[[56,189,248],[245,158,11],[74,222,128],[239,68,68]];
   let x0=w,y0=h,x1=-1,y1=-1,count=0;
   for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=(y*w+x)*4;
     if(!colors.some(rgb=>Math.abs(px[i]-rgb[0])<=12&&Math.abs(px[i+1]-rgb[1])<=12&&Math.abs(px[i+2]-rgb[2])<=12))continue;
     count++;x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);
   }
   return {w,h,count,x0,x1,y0,y1,widthRatio:(x1-x0+1)/w,heightRatio:(y1-y0+1)/h};
 });
 r.ink=data;
 assert.ok(data.count>30,'no actual apparatus ink');
 assert.ok(data.x0>=3&&data.x1<=data.w-4&&data.y0>=3&&data.y1<=data.h-4,'actual colored apparatus clipped');
 assert.ok(data.widthRatio>=(c.decayKind?0.34:c.N?0.52:0.61),'actual apparatus remains too small '+JSON.stringify(data));
}
async function inspectSvg(page,r,c,suffix='',snapshot=null){
 await page.getByTestId('btn-export-studio').click();
 const preview=page.getByTestId('svg-preview-box');await preview.waitFor({state:'visible'});
 const wait=page.waitForEvent('download');await page.getByTestId('btn-download-svg').click();const dl=await wait,file=path.join(out,c.preset+suffix+'.svg');await dl.saveAs(file);
 const svg=fs.readFileSync(file,'utf8');checkSvg(svg,c);
 const metrics=await page.evaluate(raw=>{
   const doc=new DOMParser().parseFromString(raw,'image/svg+xml'),root=document.importNode(doc.documentElement,true);
   root.style.cssText='position:fixed;left:-10000px;top:0;width:580px;height:440px;visibility:hidden';document.body.append(root);
   try{return [...root.querySelectorAll('text')].map(e=>{const b=e.getBBox();return {text:e.textContent,size:parseFloat(e.getAttribute('font-size')),x:b.x,y:b.y,w:b.width,h:b.height};});}finally{root.remove();}
 },svg);
 r.svgTextMetrics=metrics;assert.ok(metrics.length>0&&metrics.some(m=>m.size>=18));
 for(const m of metrics)assert.ok(m.size>=14&&m.w>0&&m.h>0&&m.x>=0&&m.y>=0&&m.x+m.w<=580&&m.y+m.h<=440,'SVG text clipped '+JSON.stringify(m));
 for(let i=0;i<metrics.length;i++)for(let j=i+1;j<metrics.length;j++){const a=metrics[i],b=metrics[j];assert.ok(a.x+a.w<=b.x+1||b.x+b.w<=a.x+1||a.y+a.h<=b.y+1||b.y+b.h<=a.y+1,'SVG text overlap '+JSON.stringify({a,b}));}
 const previewName='svg-preview'+suffix+'.png',bytes=await preview.screenshot({path:path.join(out,previewName)});
 const item={file:path.basename(file),sha256:hash(svg),bytes:Buffer.byteLength(svg),preview:previewName,previewSha256:hash(bytes),textMetrics:metrics};
 if(snapshot){
   // Independent event-time oracle and exact downloaded SVG vertices, no engine import.
   let z=snapshot.seed>>>0;const times=Array.from({length:snapshot.nucleiCountN0},()=>{z=(z+0x6d2b79f5)>>>0;let a=Math.imul(z^(z>>>15),z|1);a^=a+Math.imul(a^(a>>>7),a|61);const u=((a^(a>>>14))>>>0)/4294967296;return -snapshot.halfLifeS*Math.log1p(-Math.min(1-Number.EPSILON,Math.max(Number.EPSILON,u)))/Math.LN2;}).sort((a,b)=>a-b);
   const N=snapshot.nucleiCountN0,T=snapshot.halfLifeS,t=snapshot.t,maxT=Math.max(4*T,t),decayed=times.filter(x=>x<=t),count=N-decayed.length;
   assert.equal(count,snapshot.remainingCount);
   const geometry=await page.evaluate(raw=>{
     const doc=new DOMParser().parseFromString(raw,'image/svg+xml');
     return {paths:[...doc.querySelectorAll('polyline')].map(e=>({dashed:e.hasAttribute('stroke-dasharray'),points:e.getAttribute('points').trim().split(/\s+/).map(x=>x.split(',').map(Number))})),circles:[...doc.querySelectorAll('circle')].map(e=>[Number(e.getAttribute('cx')),Number(e.getAttribute('cy'))]),texts:[...doc.querySelectorAll('text')].map(e=>e.textContent)};
   },svg);
   assert.equal(geometry.paths.length,2);
   const scale=524/4.8,xy=(time,n)=>[290+scale*(.15+time/maxT*1.95),220-scale*(-.9+1.8*n/N)];
   const reference=[xy(0,N)];decayed.forEach((time,i)=>reference.push(xy(time,N-i),xy(time,N-i-1)));reference.push(xy(t,count),xy(t,count));
   const theory=Array.from({length:121},(_,i)=>xy(maxT*i/120,N*2**(-maxT*i/(120*T))));
   const check=(got,want)=>{assert.equal(got.length,want.length);got.forEach((v,i)=>{near(v[0],want[i][0],.0011);near(v[1],want[i][1],.0011);});};
   check(geometry.paths.find(x=>!x.dashed).points,reference);check(geometry.paths.find(x=>x.dashed).points,theory);
   assert.equal(geometry.circles.length,1);check(geometry.circles,[xy(t,count)]);
   assert.ok(geometry.texts.includes('N(t) = '+count+' / '+N)&&geometry.texts.includes('t = '+t.toFixed(3)+' s'));
   item.snapshot=snapshot;item.sampleVertices=reference.length;item.theoryVertices=theory.length;item.maxT=maxT;
 }
 if(!suffix)r.svg=item;else (r.lateSvg??=[]).push(item);
 await page.getByTestId('btn-close-export-studio').click();
}
async function checkLayer(page,r,c,initial){
 const panel=page.getByTestId('right-control-panel');
 const check=panel.locator('label').filter({hasText:'云室轨迹 / 半衰期网格 / 链式倍增'}).locator('input[type=checkbox]');
 if(!await check.isVisible()){
   const details=check.locator('xpath=ancestor::details[1]');if(await details.count()===1&&!await details.evaluate(e=>e.open))await details.locator('summary').click();
 }
 await check.waitFor({state:'visible'});
 const bitmap=()=>page.getByTestId('simulation-canvas').evaluate(c=>c.toDataURL());
 const before=await bitmap();await check.uncheck();await settle(page);const off=await bitmap();
 assert.notEqual(off,before,'layer switch did not affect actual Canvas');
 assert.deepEqual(await read(page),initial,'layer switch changed physical state');
 await check.check();await settle(page);assert.equal(await bitmap(),before,'layer restore bitmap mismatch');
 assert.deepEqual(await read(page),initial,'layer restore changed state');r.layer={restored:true,before:hash(before),off:hash(off)};
}
try{
 browser=await launchBrowser();report.browser=browser.version();
 if(target!=='story'&&target!=='s02-3d'){
   const c=cases[target];const html=path.join(out,c.preset+'.html');
   if(process.env.PF_NATIVE_WEB_ONLY!=='1')await phase('offline-export',{width:1280,height:800,offline:true},async(page,r)=>{
     const stdout=execFileSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model','modern-nuclear-recoil-decay','--preset',c.preset,'--out',html],{encoding:'utf8',timeout:120000});
     const bytes=fs.readFileSync(html);r.export={file:path.basename(html),sha256:hash(bytes),bytes:bytes.length,gzipBytes:gzipSync(bytes).length,log:stdout.slice(-1500)};
     await page.goto(pathToFileURL(html).href,{waitUntil:'domcontentloaded'});assert.equal(new URL(page.url()).protocol,'file:');
     assert.equal(await page.getByTestId('singlefile-shell').getAttribute('data-model-id'),'modern-nuclear-recoil-decay');
     const initial=await read(page,'sf-canvas');physics(initial,c);near(initial.t,0);
     await inspectOfflineInk(page,r,c);await photo(page,r,'offline-initial',initial);
     const toggle=page.getByTestId('sf-toggle-parameters'),prior=await toggle.getAttribute('aria-expanded');
     await toggle.click();assert.notEqual(await toggle.getAttribute('aria-expanded'),prior);
     await toggle.click();assert.equal(await toggle.getAttribute('aria-expanded'),prior);
     const play=page.getByTestId('sf-play-pause'),step=page.getByRole('button',{name:'单步',exact:true});
     if(c.N){
       assert.ok(await play.isEnabled());await step.click();
       await page.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=sf-canvas]').dataset.nuclearRendered).t>0);
       const stepped=await read(page,'sf-canvas');physics(stepped,c);near(stepped.t,1/60,1e-8);
       await play.click();await page.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=sf-canvas]').dataset.nuclearRendered).t>.5);
       await play.click();const paused=await read(page,'sf-canvas');physics(paused,c);assert.ok(paused.remainingCount<initial.remainingCount);
       await page.waitForTimeout(200);assert.deepEqual(await read(page,'sf-canvas'),paused);await photo(page,r,'offline-paused',paused);
       await page.getByRole('button',{name:'复位',exact:true}).click();await page.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=sf-canvas]').dataset.nuclearRendered).t===0);
       assert.deepEqual(await read(page,'sf-canvas'),initial);
     }else{
       assert.ok(await play.isDisabled()&&await step.isDisabled(),'static offline play/step should be disabled');
       await page.waitForTimeout(200);assert.deepEqual(await read(page,'sf-canvas'),initial);
     }
     r.fileOffline=true;
   });
   if(fs.existsSync(html))await phase('offline-compact',{width:1024,height:800,offline:true},async(page,r)=>{
     await page.goto(pathToFileURL(html).href,{waitUntil:'domcontentloaded'});const s=await read(page,'sf-canvas');physics(s,c);near(s.t,0);
     await inspectOfflineInk(page,r,c);await photo(page,r,'offline-compact',s);
   });
   // The exported HTML is retained for exact-byte replay. It contains only the scoped educational model.
   const site=await startDistServer();server=site.server;origin=site.origin;
   await phase('web-layer-svg',{width:1920,height:1080},async(page,r)=>{
     const initial=await open(page,c);await checkLayer(page,r,c,initial);await photo(page,r,'web-layer-restored',initial);
     await inspectSvg(page,r,c);assert.deepEqual(await read(page),initial,'export changed state');
     if(c.N){
       const play=page.getByTestId('topbar').getByTestId('btn-play-pause');
       for(const threshold of [2,8.25]){
         await play.click();await page.waitForFunction(t=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]').dataset.nuclearRendered).t>=t,threshold,{timeout:30000});
         await play.click();await page.waitForFunction(()=>document.querySelector('[data-testid=topbar] [data-testid=btn-play-pause]').getAttribute('aria-label')==='运行');
         const paused=await read(page);physics(paused,c);assert.ok(paused.t>=threshold);
         await inspectSvg(page,r,c,'-t'+threshold,paused);assert.deepEqual(await read(page),paused,'actual late SVG changed state');
         await photo(page,r,'web-paused-'+threshold,paused);
       }
       assert.equal(r.lateSvg.length,2);
     }
   });
 }else{
   const site=await startDistServer();server=site.server;origin=site.origin;
   if(target==='s02-3d')await phase('s02-actual-spatial',{width:1920,height:1080},async(page,r)=>{
     r.devices=await auditV3DeviceGeometry(page,origin+'/PhysForge/',async name=>photo(page,r,name,null));
     assert.ok(r.devices.length>=8);r.spatialRoundTrip=true;
   });
   if(target==='story'){
     for(const cfg of [{width:1024,height:571,dpr:1},{width:1920,height:1080,dpr:1},{width:3840,height:2160,dpr:1},{width:390,height:844,dpr:2},{width:1920,height:1080,dpr:1,projector:true}]){
       const tag=cfg.width+'x'+cfg.height+(cfg.projector?'-projector':'');
       await phase('story-'+tag,cfg,async(page,r)=>{
         if(cfg.width<500){
           await page.goto(origin+'/PhysForge/?model=modern-nuclear-recoil-decay&preset='+cases.alpha.preset,{waitUntil:'domcontentloaded'});
           await page.waitForFunction(()=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId==='modern-nuclear-recoil-decay');
         }else await open(page,cases.alpha);
         if(cfg.projector&&await page.locator('html').getAttribute('data-theme')!=='projector'){
           await page.getByTestId('btn-tools-menu').click();await page.getByTestId('btn-theme').click();
           await page.waitForFunction(()=>document.documentElement.dataset.theme==='projector');
           if(await page.getByTestId('tools-menu').isVisible())await page.getByTestId('btn-tools-menu').click();
         }
         await page.getByTestId('btn-fullscreen-speech').click();await page.getByTestId('btn-toggle-story').click();
         const hud=page.getByTestId('story-hud');await hud.waitFor();const progress=hud.getByTestId('story-progress');await progress.waitFor();
         const buttons=hud.getByRole('button',{name:/第 \d+ 镜：/});
         const n=await buttons.count();assert.equal(n,4,'generated N03 four-beat inventory');r.storyButtons=await buttons.evaluateAll(es=>es.map(e=>e.getAttribute('aria-label')??e.textContent));
         for(let i=0;i<n;i++){
           await buttons.nth(i).click();
           const c=Object.values(cases)[i];
           await page.waitForFunction(({i,n,c})=>{const s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.nuclearRendered??'null');return document.querySelector('[data-testid=story-progress]')?.textContent===(i+1)+'/'+n&&s?.mode===c.mode&&(!c.decayKind||s.decayKind===c.decayKind);},{i,n,c});
           const play=page.getByTestId('fullscreen-controls').getByTestId('btn-play-pause');
           if(await play.getAttribute('aria-label')==='暂停')await play.click();
           const s=await read(page);physics(s,c);
           assert.ok((await page.getByTestId('story-caption').textContent())?.trim());
           if(!c.N)assert.ok(await play.isDisabled());
           await page.waitForFunction(()=>{
             const c=document.querySelector('[data-testid=simulation-canvas]');
             const f=JSON.parse(c?.dataset.nuclearFraming??'null');
             if(!f?.automatic||!f.stockStory)return false;
             const b=f.bounds,l=f.lane;
             return b.left>=l.left-1&&b.right<=l.right+1&&b.top>=l.top-1&&b.bottom<=l.bottom+1;
           },null,{timeout:6000});
           const geometry=await page.evaluate(()=>{
             const c=document.querySelector('[data-testid=simulation-canvas]'),cb=c.getBoundingClientRect(),t=document.querySelector('[data-testid=fullscreen-title] > div');
             const f=JSON.parse(c.dataset.nuclearFraming);
             const b={left:cb.left+f.bounds.left*cb.width/f.width,right:cb.left+f.bounds.right*cb.width/f.width,top:cb.top+f.bounds.top*cb.height/f.height,bottom:cb.top+f.bounds.bottom*cb.height/f.height};
             const titleRange=document.createRange();titleRange.selectNodeContents(t);
             return {framing:f,body:b,title:{text:t.textContent,font:getComputedStyle(t).fontSize,scrollWidth:t.scrollWidth,clientWidth:t.clientWidth,scrollHeight:t.scrollHeight,clientHeight:t.clientHeight,rect:t.getBoundingClientRect().toJSON(),ink:Array.from(titleRange.getClientRects(),r=>r.toJSON())},masks:['fullscreen-title','fullscreen-formula','fullscreen-controls','story-hud'].flatMap(id=>{const e=document.querySelector('[data-testid='+id+']');if(!e)return [];const r=e.getBoundingClientRect();return r.width&&r.height?[{id,...r.toJSON()}]:[];})};
           });
           const disjoint=(a,b)=>a.right<=b.left+1||a.left>=b.right-1||a.bottom<=b.top+1||a.top>=b.bottom-1;
           for(const mask of geometry.masks)assert.ok(disjoint(geometry.body,mask),'actual apparatus overlaps '+mask.id);
           assert.ok(geometry.title.scrollWidth<=geometry.title.clientWidth+1&&geometry.title.scrollHeight<=geometry.title.clientHeight+1,'title clipped');
           for(const ink of geometry.title.ink)assert.ok(ink.left>=geometry.title.rect.left-1&&ink.right<=geometry.title.rect.right+1&&ink.top>=geometry.title.rect.top-1&&ink.bottom<=geometry.title.rect.bottom+1,'title ink clipped');
           await photo(page,r,tag+'-beat-'+(i+1),{state:s,geometry});
         }
         await page.getByTestId('btn-story-prev').click();await page.waitForFunction(()=>document.querySelector('[data-testid=story-progress]')?.textContent==='3/4');
         await page.getByTestId('btn-toggle-story').click();await hud.waitFor({state:'detached'});await page.getByTestId('btn-exit-fullscreen-speech').click();
         r.navigation=true;
       });
     }
   }
 }
 report.status=report.phases.length&&report.phases.every(x=>x.status==='SCOPED_PASS')?'SCOPED_PASS_NOT_STRICT':'HOLD';
}catch(e){report.status='HOLD';report.errors.push(e.stack??String(e));}
finally{
 if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));
 fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));console.log(JSON.stringify({target,status:report.status,phases:report.phases.map(r=>({name:r.name,status:r.status,errors:r.errors,external:r.external,photos:r.photos.length})),errors:report.errors}));
 if(report.status!=='SCOPED_PASS_NOT_STRICT')process.exitCode=1;
}
