import {chromium} from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
const {PF_HOST:host,PF_UI_PRODUCT:product,PF_ART_SOURCE:source,PF_PRIOR_SOURCE:beforeBuild,PF_PRIOR_PRODUCT:beforeProduct}=process.env;
const base=host==='pages'?'/PhysForge/':'/',sha=b=>createHash('sha256').update(b).digest('hex');
const report={host,base,product,source,beforeProduct,beforeBuild,runner:process.env.GITHUB_SHA,rows:[]};
function bind(kind){
 const root=kind+'/products/',dist=root+host+'-dist/';
 const m=JSON.parse(fs.readFileSync(root+host+'.json'));
 assert.equal(m.product,kind==='bound'?product:beforeProduct);assert.equal(m.source,kind==='bound'?source:beforeBuild);
 const files=fs.readdirSync(dist,{recursive:true,withFileTypes:true}).filter(f=>f.isFile()).map(f=>path.relative(dist,path.join(f.parentPath,f.name))).sort();
 const record=files.map(f=>sha(fs.readFileSync(dist+f))+'  ./'+f+'\n').join('');
 assert.equal(record,fs.readFileSync(root+host+'.SHA256SUMS','utf8'));assert.equal(sha(record),m.manifestSha256);assert.equal(files.length,m.count);
 assert.equal(m.base,base);return {m,dist,files:new Set(files)};
}
const ports={before:bind('before'),bound:bind('bound')};
const mime={js:'text/javascript',css:'text/css',woff2:'font/woff2',json:'application/json',svg:'image/svg+xml',webmanifest:'application/manifest+json',html:'text/html; charset=utf-8'};
const browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
 args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage']});
const lessons=[['em-3d-magnetic-fields','finite-solenoid-3d'],['em-induction-double-rod','single-rod-battery-drive']];
async function inspect(port,[model,preset],width,height){
 const {dist,files,m}=ports[port],hit=new Set(),bad=[];
 const server=http.createServer((req,res)=>{
   const file=new URL(req.url,'http://localhost/').pathname;
   const k=file.slice(base.length)||'index.html';
   if(!file.startsWith(base)||!files.has(k)){res.writeHead(404);res.end();return;}
   hit.add(k);res.writeHead(200,{'Content-Type':mime[k.split('.').at(-1)]??'application/octet-stream'});
   fs.createReadStream(dist+k).pipe(res);
 });
 await new Promise(done=>server.listen(0,'127.0.0.1',done));
 const origin='http://127.0.0.1:'+server.address().port;
 const ctx=await browser.newContext({viewport:{width,height},serviceWorkers:'block',deviceScaleFactor:1,locale:'zh-CN'});
 const p=await ctx.newPage();p.setDefaultTimeout(9000);p.on('pageerror',e=>bad.push(e.message));
 await ctx.route('**/*',route=>{
   const u=route.request().url();if(u.startsWith(origin+base)||/^(data|blob):/.test(u))return route.continue();
   bad.push('unbound request');return route.abort();
 });
 const out={port,bad,entry:m.entry,entryGzip:m.gzip};
 const ready=()=>p.evaluate(()=>document.fonts.ready.then(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok(true))))));
 try{
   await p.goto(origin+base+'?model='+model+'&preset='+preset,{waitUntil:'networkidle'});
   await p.locator('[data-testid=app-shell][data-model-id="'+model+'"][data-active-preset="'+preset+'"]').waitFor();
   await ready();const js=[...hit].filter(k=>k.endsWith('.js')).map(k=>[k,gzipSync(fs.readFileSync(dist+k)).length]);
   out.first={totalJsGzip:js.reduce((a,r)=>a+r[1],0),count:js.length,js};
   const b=x=>p.getByTestId(x);
   const speed=p.locator('header select[aria-label="播放倍速"]:visible').first();
   await speed.selectOption('0.25');await ready();
   out.speeds=await speed.evaluate(s=>Array.from(s.options).map(o=>[o.value,o.textContent]));
   out.select=await speed.evaluate(s=>{
     const cs=getComputedStyle(s),e=s.getBoundingClientRect(),c=document.createElement('canvas').getContext('2d');
     c.font=cs.fontSize+' '+cs.fontFamily;
     return {text:s.selectedOptions[0].textContent,width:e.width,h:e.height,raw:c.measureText(s.selectedOptions[0].textContent).width,
       spare:e.width-parseFloat(cs.paddingLeft)-parseFloat(cs.paddingRight)-c.measureText(s.selectedOptions[0].textContent).width};
   });
   out.boxes=await p.evaluate(()=>{
    const result={};for(const id of ['left-catalog-rail','topbar','topbar-transport','stage-canvas-box','simulation-canvas','right-control-panel']){
      const el=document.querySelector('[data-testid="'+id+'"]');if(!el)continue;
      const {x,y,width,height}=el.getBoundingClientRect();result[id]=[x,y,width,height];
    }return result;
   });
   const capture=async(label,scope)=>{const name=[model,width,port,label].join('-')+'.png';
    const bytes=await scope.screenshot({path:'evidence/'+name});return {name,sha256:sha(bytes)};};
   out.transport=await capture('transport',b('topbar-transport'));
   if(model==='em-3d-magnetic-fields'){
     await b('btn-fullscreen-speech').click();
     const toggle=b('btn-view-3d-fullscreen');await toggle.waitFor();
     if(!await b('three-stage-container').isVisible()&&(await toggle.innerText()).includes('3D'))await toggle.click();
     await p.waitForFunction(()=>document.querySelector('[data-testid=three-stage-container]')?.dataset.e10SolenoidBounds!=null);
     await p.waitForTimeout(880);await ready();
     out.camera=await b('three-stage-container').evaluate(s=>({
       axes:s.querySelector('[data-magnetic-axis-widget]').dataset.axisOrientation,
       pose:JSON.parse(s.dataset.magneticRendered),bounds:JSON.parse(s.dataset.e10SolenoidBounds),
       particle:JSON.parse(s.dataset.e10ParticleProjection),angle:s.querySelector('[data-field-angle]').textContent
     }));
     out.presentation=await capture('camera',p);
   }
   assert.deepEqual(bad,[]);
 }finally{await ctx.close();server.close();}
 return out;
}
try{
 for(const lesson of lessons)for(const [w,h] of [[1280,720],[1920,1080],...(lesson===lessons[1]?[[1024,571]]:[])]){
   const row={lesson,w,h};report.rows.push(row);
   try{
     row.a=await inspect('before',lesson,w,h);row.b=await inspect('bound',lesson,w,h);
     assert.equal(row.a.select.text,'0.3x');assert.equal(row.b.select.text,'0.25x');
     assert.ok(row.b.speeds.every(([key,v])=>Number(key)===Number(v.slice(0,-1))));
     assert.ok(row.b.select.spare>=14);
     assert.deepEqual(row.b.boxes,row.a.boxes);
     if(row.a.camera){
       assert.deepEqual(row.b.camera,row.a.camera);
       row.equalPresentation=row.a.presentation.sha256===row.b.presentation.sha256;
     }
     row.ok=true;
   }catch(e){row.error=String(e.stack??e).slice(0,1200);}
 }
}finally{await browser.close();fs.writeFileSync('evidence/report.json',JSON.stringify(report,null,2));}
assert.ok(report.rows.length===5&&report.rows.every(r=>r.ok));
