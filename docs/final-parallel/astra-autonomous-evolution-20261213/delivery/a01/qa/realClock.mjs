// Unmodified production bytes. The only classroom is the same E04 battery preset.
// Observe the actual painted time tag, not raw animation callbacks or simulated timers.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {chromium} from 'playwright';
import {startSubpathServer,basePrefix} from '../../../../../../scripts/e2e-subpath-and-export.mjs';

const {PF_HOST:host,PF_UI_PRODUCT:product,PF_ART_SOURCE:source,GITHUB_SHA:runner}=process.env;
assert.ok(['root','pages'].includes(host));
assert.equal(basePrefix,host==='root'?'/':'/PhysForge/');
const prior={product:'a4ba13aa0e565b46b6ed5fdc942627d85a3de003',source:'8e67c3ec47c280fdf1ca4967519672b258e78149',
  run:49010505616,artifact:16632630561,manifest:{root:'7066b4392574042b294ab563e0d2cbaec530413fce3565a29c7a7d19af84ae17',pages:'2d08dd8e0672d04a5ef559e401742acfb3de2381e38cc9371bcb456da62865c4'}};
const digest=x=>createHash('sha256').update(x).digest('hex');
const directory=a=>path.resolve(a==='A'?'before':'bound/products',host+'-dist');
const prev=directory('A'),files=fs.readdirSync(prev,{recursive:true,withFileTypes:true}).filter(e=>e.isFile()).map(e=>path.relative(prev,path.join(e.parentPath,e.name))).sort();
assert.equal(files.length,648);
assert.equal(digest(files.map(f=>digest(fs.readFileSync(path.join(prev,f)))+'  ./'+f+'\n').join('')),prior.manifest[host]);
const mounted=JSON.parse(fs.readFileSync('evidence/mount.json'));assert.equal(mounted.product,product);assert.equal(mounted.source,source);
const rows=[],errors=[],external=[],report={host,product,source,runner,prior,rows,errors,external,
 measured:'E04, real 1366x768 CSS/DPR 1. 1x and 2x, no frame injection. Tag is written by paint path. No physical GPU/display or scan-out claim.'};
const save=()=>fs.writeFileSync('evidence/clock.json',JSON.stringify(report,null,2)+'\n');
const model='em-induction-double-rod',preset='single-rod-battery-drive';
const forced=process.env.PF_CLOCK_BROWSER==='swiftshader';
assert.ok(forced||process.env.PF_CLOCK_BROWSER==='default');
report.renderEnvironment=forced?'explicit ANGLE SwiftShader':'unmodified Chrome default, public cloud, not a hardware claim';
const browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
 args:[...(forced?['--enable-unsafe-swiftshader','--use-angle=swiftshader']:[]),'--disable-dev-shm-usage','--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost']});
report.browser=browser.version();
try{
 for(const speed of [1,2])for(const arm of (speed===1?'ABBA':'BAAB')){
   const row={speed,arm,status:'STARTED'};rows.push(row);
   const dist='apps/web/dist';
   if(fs.existsSync(dist)){assert.ok(fs.lstatSync(dist).isSymbolicLink());fs.unlinkSync(dist);}
   fs.symlinkSync(directory(arm),dist,'dir');
   const {server,origin}=await startSubpathServer();
   const ctx=await browser.newContext({viewport:{width:1366,height:768},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
   try{
     await ctx.route('**/*',r=>{const u=new URL(r.request().url());if(['http:','https:'].includes(u.protocol)&&u.origin!==origin){external.push(u.origin);return r.abort();}return r.continue();});
     const p=await ctx.newPage();
     p.on('pageerror',e=>errors.push(e.message));
     await p.goto(origin+basePrefix+'?model='+model+'&preset='+preset,{waitUntil:'networkidle'});
     await p.locator('canvas[data-induction-rendered]').first().waitFor();
     assert.equal(await p.getByTestId('app-shell').getAttribute('data-model-id'),model);
     assert.equal(await p.getByTestId('preset-select').inputValue(),preset);
     const select=p.locator('select[aria-label="播放倍速"]').first();
     await select.selectOption(String(speed));assert.equal(await select.inputValue(),String(speed));
     row.path=await p.locator('script[type=module][src]').first().getAttribute('src');
     assert.ok(row.path.startsWith(basePrefix+'assets/index-'));if(arm==='B')assert.equal(row.path,mounted.entry);
     await p.evaluate(()=>document.fonts.ready.then(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))));
     const result=await p.evaluate(async ()=>{
       const cvs=document.querySelector('canvas[data-induction-rendered]'),button=document.querySelector('[data-testid=btn-play-pause]');
       const geometry=[cvs.width,cvs.height,devicePixelRatio],frames=[],longs=[];let callbacks=0,last=-1;
       const collect=es=>{for(const e of es)longs.push({at:e.startTime-start,ms:e.duration,blocked:e.blockingDuration,render:e.renderStart?e.startTime+e.duration-e.renderStart:null,script:e.scripts.map(s=>[s.invoker,s.duration,s.forcedStyleAndLayoutDuration])});};
       const observer=PerformanceObserver.supportedEntryTypes.includes('long-animation-frame')?new PerformanceObserver(es=>collect(es.getEntries())):null;
       if(observer)observer.observe({type:'long-animation-frame',buffered:false});
       const start=performance.now();button.click();
       while(performance.now()-start<6200){
         await new Promise(r=>requestAnimationFrame(r));callbacks++;
         const {t,v1,current,x1}=JSON.parse(cvs.dataset.inductionRendered);
         if(t>last){frames.push({ms:performance.now()-start,t,v1,current,x1});last=t;}
       }
       button.click();
       if(observer){collect(observer.takeRecords());observer.disconnect();}
       return {geometry,callbacks,frames,longs};
     });Object.assign(row,result);
     const frames=row.frames;assert.ok(frames.length>=8);
     for(const f of frames){
       assert.ok(Math.abs(f.v1-4*(1-Math.exp(-f.t/4)))<1e-8);
       assert.ok(Math.abs(f.current-3*Math.exp(-f.t/4))<1e-8);
       assert.ok(Math.abs(f.x1-(1+4*f.t-16*(1-Math.exp(-f.t/4))))<1e-8);
     }
     const summary=track=>{
       if(track.length<3)return {count:track.length,hz:null};
       const dt=track.slice(1).map((f,i)=>f.ms-track[i].ms).sort((a,b)=>a-b);
       const elapsed=track.at(-1).ms-track[0].ms,simulated=track.at(-1).t-track[0].t;
       return {count:track.length,elapsed,simulated,hz:1000*dt.length/elapsed,
         p50:dt[Math.ceil(.5*dt.length)-1],p95:dt[Math.ceil(.95*dt.length)-1],max:dt.at(-1),speed:1000*simulated/elapsed};
     };
     row.all=summary(frames);row.steady=summary(frames.filter(f=>f.ms>=1500));
     row.cold=frames.find(f=>f.t>0)?.ms;
     row.status='MEASURED_NOT_A_60HZ_VERDICT';save();
   }finally{await ctx.close();await new Promise(r=>server.close(r));}
 }
 assert.equal(rows.length,8);assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
}catch(e){report.failure=String(e?.stack??e);throw e;}
finally{await browser.close();save();}
