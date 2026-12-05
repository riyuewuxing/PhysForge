// S02 native artifacts: exact existing web dist, newly generated offline files.
// Browser-visible state is sampled from the actual Canvas render. No mock scene.
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const presets=['cyclotron-classic-vs-rel','hall-electron-vs-hole','mhd-peak-power','velocity-selector-spectrometer','cyclotron-gap-classroom','flowmeter-open-circuit'];
const preset=process.argv[2];assert.ok(presets.includes(preset));
const product=process.env.PHYSFORGE_PRODUCT_SHA,root='apps/web/dist',hash=b=>createHash('sha256').update(b).digest('hex');
const git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim(),source=git('rev-parse','HEAD');
assert.ok(product);assert.equal(source,product);assert.equal(git('merge-base',product,source),product);
const changed=git('diff','--name-only',product,source).split('\n').filter(Boolean);
assert.ok(changed.every(x=>['apps/singlefile-exporter/src/SingleFileApp.tsx','scripts/requalification-c010-t02-s02-print.mjs','.github/workflows/v4-c010-t02-s02-print-audit.yml','CHAT_SESSION_HANDOFF.md'].includes(x)||x.startsWith('docs/')),JSON.stringify(changed));
const build=JSON.parse(fs.readFileSync(root+'/t02-build-provenance.json'));
const walk=dir=>fs.readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{const p=path.join(dir,e.name);return e.isDirectory()?walk(p):e.name==='t02-build-provenance.json'?[]:[[path.relative(root,p),hash(fs.readFileSync(p))]];});
assert.equal(build.source,product);assert.equal(build.distSha256,hash(JSON.stringify(walk(root))));assert.equal(build.indexSha256,hash(fs.readFileSync(root+'/index.html')));
const out=path.resolve('artifacts/c010-t02-s02-print',preset);fs.mkdirSync(out,{recursive:true});
const report={source,product,build,preset,changed,phases:[],errors:[],scope:'S02 actual offline and native SVG; scoped only; records SVG overlap diagnostics, not strict signoff'};
let browser,server,origin;
const near=(a,b,tol=1e-7)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=tol*Math.max(Math.abs(b),1e-30),JSON.stringify({a,b,tol}));
const settle=page=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame)});
async function photo(page,r,name,state){await settle(page);const file=name+'.png';const entry={file,sha256:hash(await page.screenshot({path:path.join(out,file),animations:'disabled'})),state};r.photos.push(entry);
 if(name==='offline-initial'||name==='offline-compact'){
   const f=JSON.parse(await page.getByTestId('sf-canvas').getAttribute('data-device-framing')),q=f.bounds;
   entry.framing=f;assert.ok(q.left>=30&&q.right<=f.width-30&&q.top>=77&&q.bottom<=f.height-29,JSON.stringify(f));
   const availableW=f.width-2*Math.max(32,.055*f.width),availableH=f.height-Math.max(78,.15*f.height)-Math.max(30,.055*f.height);
   assert.ok(Math.max((q.right-q.left)/availableW,(q.bottom-q.top)/availableH)>.995,'apparatus did not fit limiting safe dimension');
   const ink=await page.getByTestId('sf-canvas').evaluate(c=>{const {width:w,height:h}=c,d=c.getContext('2d').getImageData(0,0,w,h).data;let x0=w,y0=h,x1=-1,y1=-1,n=0;
     const colors=[[217,119,6],[56,189,248],[251,191,36],[74,222,128]];
     for(let y=0;y<h;y++)for(let x=0;x<w;x++){let i=(y*w+x)*4;if(!colors.some(a=>Math.abs(d[i]-a[0])<14&&Math.abs(d[i+1]-a[1])<14&&Math.abs(d[i+2]-a[2])<14))continue;n++;x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)}
     return {w,h,n,x0,x1,y0,y1};
   });entry.ink=ink;assert.ok(ink.n>25&&ink.x0>=3&&ink.x1<=ink.w-4&&ink.y0>=3&&ink.y1<=ink.h-4,'missing or clipped actual apparatus ink '+JSON.stringify(ink));
 }
}
async function read(page){await page.waitForFunction(()=>!!document.querySelector('[data-testid=sf-canvas]')?.dataset.deviceRendered);await settle(page);return JSON.parse(await page.getByTestId('sf-canvas').getAttribute('data-device-rendered'))}
async function waitState(page,fn){await page.waitForFunction(fn,null,{timeout:20000});return read(page)}
function physics(s){
 const q=Math.abs(s.chargeC),m=s.massKg,B=s.bFieldT,v=s.inputSpeedMps;
 if(s.device==='hall-sensor')near(s.hallVoltageMv,(s.carrierType==='hole'?1:-1)*1000*s.hallCurrentA*B/(s.hallDensityPerM3*1.602176634e-19*s.hallThicknessM));
 if(s.device==='mhd-generator'){const emf=B*s.mhdDuctWidthM*v,r=s.mhdPlasmaResOhmM*s.mhdDuctWidthM/s.mhdDuctAreaM2,I=emf/(r+s.mhdLoadOhm);near(s.mhdEmfV,emf);near(s.mhdInternalOhm,r);near(s.mhdLoadCurrentA,I);near(s.mhdTerminalVoltageV,I*s.mhdLoadOhm);near(s.mhdOutputWatt,I*I*s.mhdLoadOhm);near(emf*I,s.mhdInternalLossWatt+s.mhdOutputWatt)}
 if(s.device==='em-flowmeter'){near(s.flowVoltageMv,1000*B*s.flowDiameterM*v);near(s.flowRateM3ps,Math.PI*s.flowDiameterM**2*v/4)}
 if(s.device==='velocity-selector')near(s.selectedSpeed,s.eFieldVPerM/B);
 if(s.device==='mass-spectrometer'){near(s.spectrometerRadiusM,m*Math.hypot(s.flight.velocityMps.x,s.flight.velocityMps.y)/(q*s.bDeflectT));near(Math.hypot(s.flight.velocityMps.x,s.flight.velocityMps.y),200000)}
 if(s.device==='cyclotron'){near(s.cyclotron.energyJ,s.cyclotron.totalWorkJ);if(!s.relativisticDetune)near(s.cyclotron.energyJ,s.cyclotron.gapCount*q*s.cyclotronVoltageV)}
}
async function phase(name,cfg,task){
 const r={name,cfg,photos:[],errors:[],external:[],status:'OPEN'};report.phases.push(r);
 const context=await browser.newContext({viewport:{width:cfg.width,height:cfg.height},offline:!!cfg.offline,serviceWorkers:'block',locale:'zh-CN',acceptDownloads:true});const page=await context.newPage();page.setDefaultTimeout(18000);
 page.on('pageerror',e=>r.errors.push(e.message));page.on('request',q=>{if(/^https?:/.test(q.url())&&(cfg.offline||!q.url().startsWith(origin+'/')))r.external.push(q.url())});
 try{await task(page,r);assert.deepEqual(r.errors,[]);assert.deepEqual(r.external,[]);r.status='SCOPED_PASS'}catch(e){r.status='FAIL';r.errors.push(e.stack??String(e));try{await photo(page,r,name+'-failure',null)}catch{}}
 finally{await context.close();fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2))}
}
async function openPanel(page){const t=page.getByTestId('sf-toggle-parameters');if(await t.getAttribute('aria-expanded')==='false')await t.click()}
async function terminal(page,r,expected){const play=page.getByTestId('sf-play-pause');if((await play.textContent()).includes('运行'))await play.click();await page.waitForFunction(e=>{const s=JSON.parse(document.querySelector('[data-testid=sf-canvas]').dataset.deviceRendered);return (s.flight?.status??s.cyclotron?.status)===e},expected,{timeout:25000});if((await play.textContent()).includes('暂停'))await play.click();const s=await read(page);physics(s);await page.waitForTimeout(150);assert.deepEqual(await read(page),s,'pause failed');await photo(page,r,'offline-'+s.device+'-'+expected,s);return s}
async function svg(page,r,name){await page.getByTestId('btn-export-studio').click();const preview=page.getByTestId('svg-preview-box');await preview.waitFor();const wait=page.waitForEvent('download');await page.getByTestId('btn-download-svg').click();const file=name+'.svg',dl=await wait;await dl.saveAs(path.join(out,file));const raw=fs.readFileSync(path.join(out,file),'utf8');assert.match(raw,/<svg[\s>]/);assert.ok(!/NaN|Infinity|<script\b/.test(raw));
 const metrics=await page.evaluate(raw=>{const doc=new DOMParser().parseFromString(raw,'image/svg+xml'),root=document.importNode(doc.documentElement,true);root.style.cssText='position:fixed;left:-10000px;top:0;visibility:hidden';document.body.append(root);try{const v=root.viewBox.baseVal;return{width:v.width,height:v.height,text:[...root.querySelectorAll('text')].map(e=>{const b=e.getBBox();return {text:e.textContent,x:b.x,y:b.y,w:b.width,h:b.height,size:Number(e.getAttribute('font-size'))}})}}finally{root.remove()}},raw);
 const outside=metrics.text.filter(m=>m.x<0||m.y<0||m.x+m.w>metrics.width||m.y+m.h>metrics.height),overlap=[];
 for(let i=0;i<metrics.text.length;i++)for(let j=i+1;j<metrics.text.length;j++){const a=metrics.text[i],b=metrics.text[j];if(Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x)>1&&Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y)>1)overlap.push([a.text,b.text])}
 const previewFile=name+'-preview.png',previewHash=hash(await preview.screenshot({path:path.join(out,previewFile)}));r.svg??=[];r.svg.push({file,sha256:hash(raw),preview:previewFile,previewSha256:previewHash,metrics,outside,overlap});assert.deepEqual([metrics.width,metrics.height],[580,510]);assert.ok(metrics.text.length>0&&metrics.text.some(m=>m.size===16)&&metrics.text.every(m=>m.size>=13&&m.w>0&&m.h>0),'print glyphs too small or missing');assert.deepEqual(outside,[],'SVG ink outside page');assert.deepEqual(overlap,[],'SVG label overlap');await page.getByTestId('btn-close-export-studio').click();
}
try{browser=await launchBrowser();report.browser=browser.version();const html=path.join(out,preset+'.html');
 const log=execFileSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model','stse-em-devices-suite','--preset',preset,'--out',html],{encoding:'utf8',timeout:120000});const bytes=fs.readFileSync(html);report.export={file:path.basename(html),bytes:bytes.length,sha256:hash(bytes),log:log.slice(-1000)};
 await phase('offline',{width:1280,height:800,offline:true},async(page,r)=>{
 await page.goto(pathToFileURL(html).href,{waitUntil:'domcontentloaded'});assert.equal(await page.getByTestId('singlefile-shell').getAttribute('data-model-id'),'stse-em-devices-suite');
 const s=await read(page);physics(s);near(s.outerTime,0);await photo(page,r,'offline-initial',s);
 await openPanel(page);
 if(s.device==='cyclotron'){const t=await terminal(page,r,'wall');assert.equal(t.cyclotron.gapCount,preset==='cyclotron-gap-classroom'?11:829);if(preset==='cyclotron-classic-vs-rel'){await page.getByLabel('启用相对论质速失谐',{exact:true}).check();await waitState(page,()=>JSON.parse(document.querySelector('[data-testid=sf-canvas]').dataset.deviceRendered).relativisticDetune===true);const d=await terminal(page,r,'detuned');assert.equal(d.cyclotron.gapCount,203);assert.ok(d.cyclotron.phaseSlip>=Math.PI/2)}}
 if(s.device==='velocity-selector'){const t=await terminal(page,r,'transmitted');near(t.flight.velocityMps.x,200000);await page.getByTestId('sf-param-device').selectOption('mass-spectrometer');await waitState(page,()=>JSON.parse(document.querySelector('[data-testid=sf-canvas]').dataset.deviceRendered).device==='mass-spectrometer');const d=await terminal(page,r,'detected');assert.ok(d.flight.position.y<0&&Math.abs(d.flight.position.x)<1e-6)}
 if(s.device==='hall-sensor'){await page.getByTestId('sf-param-carrierType').selectOption('hole');const d=await waitState(page,()=>JSON.parse(document.querySelector('[data-testid=sf-canvas]').dataset.deviceRendered).carrierType==='hole');physics(d);near(d.hallVoltageMv,-s.hallVoltageMv);await photo(page,r,'offline-hole',d)}
 if(s.device==='mhd-generator'){const slider=page.getByTestId('sf-param-mhdLoadOhm');await slider.focus();await slider.press('ArrowRight');const d=await waitState(page,()=>JSON.parse(document.querySelector('[data-testid=sf-canvas]').dataset.deviceRendered).mhdLoadOhm>.8);physics(d);assert.ok(d.mhdOutputWatt<s.mhdOutputWatt);await photo(page,r,'offline-load-change',d)}
 if(s.device==='em-flowmeter'){const slider=page.getByTestId('sf-param-flowDiameterM');await slider.focus();await slider.press('ArrowRight');const d=await waitState(page,()=>JSON.parse(document.querySelector('[data-testid=sf-canvas]').dataset.deviceRendered).flowDiameterM>.2);physics(d);await photo(page,r,'offline-diameter-change',d)}
 await page.getByRole('button',{name:'复位',exact:true}).click();const reset=await waitState(page,()=>JSON.parse(document.querySelector('[data-testid=sf-canvas]').dataset.deviceRendered).outerTime===0);physics(reset);await photo(page,r,'offline-reset',reset);
 });
 await phase('offline-compact',{width:1024,height:800,offline:true},async(page,r)=>{await page.goto(pathToFileURL(html).href,{waitUntil:'domcontentloaded'});const s=await read(page);physics(s);await photo(page,r,'offline-compact',s)});
 const site=await startDistServer();server=site.server;origin=site.origin;
 await phase('web-svg',{width:1920,height:1080},async(page,r)=>{await page.goto(origin+'/PhysForge/?model=stse-em-devices-suite&preset='+preset,{waitUntil:'domcontentloaded'});await page.waitForFunction(p=>document.querySelector('[data-testid=preset-select]')?.value===p,preset);await page.waitForFunction(()=>!!document.querySelector('[data-testid=simulation-canvas]')?.dataset.deviceRendered);await svg(page,r,preset);
 if(preset.startsWith('cyclotron-')){
   const play=page.getByTestId('topbar').getByTestId('btn-play-pause');
   if(await play.getAttribute('aria-label')==='运行')await play.click();
   const expected=preset==='cyclotron-gap-classroom'?11:829;
   await page.waitForFunction(n=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.deviceRendered??'null')?.cyclotronGapCount===n,expected,{timeout:25000});
   if(await play.getAttribute('aria-label')==='暂停')await play.click();
   await settle(page);
   const s=JSON.parse(await page.getByTestId('simulation-canvas').getAttribute('data-device-rendered'));
   near(s.cyclotronEnergyJ,expected*1.602176634e-19*25000);await photo(page,r,'web-terminal',s);await svg(page,r,preset+'-terminal');
 }
 if(preset==='velocity-selector-spectrometer'){const d=page.locator('#param-device');if(!await d.isVisible())await page.getByText('更多参数与图层',{exact:false}).first().click();await d.selectOption('mass-spectrometer');await page.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]').dataset.deviceRendered).device==='mass-spectrometer');await svg(page,r,'mass-spectrometer')}
 });
 report.status=report.phases.length===3&&report.phases.every(p=>p.status==='SCOPED_PASS')?'SCOPED_PASS_NOT_STRICT':'HOLD';
}catch(e){report.errors.push(e.stack??String(e));report.status='HOLD'}
finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));console.log(JSON.stringify({preset,status:report.status,errors:report.errors,phases:report.phases.map(p=>({name:p.name,status:p.status,errors:p.errors,svg:p.svg?.map(s=>({file:s.file,outside:s.outside,overlap:s.overlap}))}))}));if(report.status!=='SCOPED_PASS_NOT_STRICT')process.exitCode=1}
