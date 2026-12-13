// A02: observe shipped pixels, pointer events and the public per-frame diagram record.
// No app imports, stores, clock stubs, test API state injection or duplicate product build.
import {strict as A} from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {chromium} from 'playwright';
const {PF_HOST:host, PF_SUBJECT:product, PF_BUILD:build, GITHUB_SHA:runner, PF_PART:part}=process.env;
A.equal(process.env.GITHUB_REPOSITORY,'riyuewuxing/PhysForge');
A.equal(process.env.GITHUB_REF_NAME,'cloud/v4-astra-cloud-final-acceptance-a03-20261213');
A(['root','pages','native'].includes(host));
const file=host==='native',originBase=host==='pages'?'/PhysForge/':'/';
const sha=x=>createHash('sha256').update(x).digest('hex');
const bound='bound/products/', dist=bound+host+'-dist/', out='evidence/';
const read=p=>fs.readFileSync(p);
const book=JSON.parse(read(process.env.KIT+'/rc-routes.json'));
A(!file&&part==='web-e10');
const selected=Object.keys(book.allow).filter(k=>k.startsWith('em-3d-magnetic-fields/'));
A.equal(selected.length,9);A(selected.every(k=>book.allow[k].kind==='whole')); A(selected&&selected.length>0);
A.equal(new Set(selected).size,selected.length);
const route=Object.fromEntries(selected.map(k=>{A(/^[\w-]+\/[\w-]+$/.test(k));A(book.allow[k]);return [k,book.allow[k]]}));
const manifest=JSON.parse(read(bound+host+'.json'));
A.equal(product,manifest.product);A.equal(build,manifest.source);
const rep={runner,build,product,host,part,profile:book.profile,items:selected.length,byteManifest:sha(read(bound+host+'.json')),files:{},rows:[]};
if(file){
 const m=new Map(manifest.rows.map(r=>[r.model+'/'+r.preset,r]));A.equal(m.size,manifest.rows.length);
 for(const id of selected){
   const r=m.get(id);A(r);A.equal(r.file,id+'.html');const b=read(bound+r.file);
   A.equal(r.bytes,b.length);A.equal(r.sha256,sha(b));
   A.equal(r.authorization,route[id].scope);
   if(r.model==='builder-mechanics-lab')A(b.length<2500000);
   rep.files[id]=[b.length,r.sha256];
 }
}else{
 A.equal(manifest.base,originBase);A(manifest.entry.startsWith(originBase+'assets/'));
 const h=read(bound+host+'.SHA256SUMS');A.equal(sha(h),manifest.manifestSha256);
 const files=fs.readdirSync(dist,{recursive:true,withFileTypes:true}).filter(e=>e.isFile()).map(e=>path.relative(dist,path.join(e.parentPath,e.name))).sort();
 A.equal(files.length,manifest.count);
 const full=files.map(k=>sha(read(dist+k))+'  ./'+k+'\n').join('');A.equal(full,h.toString());
 rep.files={count:files.length,full:sha(h),entry:manifest.entry,gzip:gzipSync(read(dist+manifest.entry.slice(originBase.length))).length};
 A.equal(rep.files.gzip,manifest.gzip);A(manifest.gzip<350000);
}
const refB=read('observed/time.json');A.equal(sha(refB),book.traceSha256);
const ref=JSON.parse(refB);A.equal(ref.source,book.traceSource);A.equal(ref.candidate,book.traceSubject);
const refs=new Map(ref.rows.map(o=>[o.id,o]));A.equal(refs.size,194);
for(const id of selected){if(route[id].kind==='whole')A(refs.has(id));}
rep.observations={sha256:sha(refB),source:ref.source,subject:ref.candidate};
fs.mkdirSync(out,{recursive:true});
const save=()=>fs.writeFileSync(out+'views.json',JSON.stringify(rep)+'\n');
const mime={'.mjs':'text/javascript','.js':'text/javascript','.css':'text/css','.html':'text/html;charset=utf-8','.json':'application/json','.svg':'image/svg+xml','.webmanifest':'application/manifest+json','.wasm':'application/wasm','.woff':'font/woff','.woff2':'font/woff2','.ttf':'font/ttf','.png':'image/png'};
const server=http.createServer((req,res)=>{
 const p=decodeURIComponent(new URL(req.url,'http://127.0.0.1/').pathname);
 if(p==='/sentinel'){res.writeHead(200);res.end('not cached');return}
 if(file||!p.startsWith(originBase)||p.includes('..')||p.includes('\\')){res.writeHead(404);res.end();return}
 const f=dist+(p.slice(originBase.length)||'index.html');
 if(!fs.existsSync(f)||!fs.statSync(f).isFile()){res.writeHead(404);res.end();return;}
 res.writeHead(200,{'Content-Type':mime[path.extname(f)]??'application/octet-stream','Cache-Control':'no-cache'});fs.createReadStream(f).pipe(res);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage']});
rep.chrome=browser.version();
const verifyNetwork=async()=>{
 for(const b of [false,true]){
   const c=await browser.newContext({offline:b,serviceWorkers:'block'});const p=await c.newPage();
   try{if(b)await A.rejects(()=>p.goto(origin+'/sentinel'),/ERR_INTERNET_DISCONNECTED/);else A.equal((await p.goto(origin+'/sentinel')).status(),200);}
   finally{await c.close();}
 }
 rep.calibration='200 / ERR_INTERNET_DISCONNECTED';
};
const cvId=file?'sf-canvas':'simulation-canvas', shellId=file?'singlefile-shell':'app-shell';
const nextFrame=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))});
const play=p=>p.getByTestId(file?'sf-play-pause':'btn-play-pause').filter({visible:true});
const one=p=>file?p.getByRole('button',{name:'单步',exact:true}):p.getByTestId('btn-step').filter({visible:true});
const reset=p=>file?p.getByRole('button',{name:'复位',exact:true}):p.getByTestId('btn-reset').filter({visible:true});
const enter=p=>p.getByTestId(file?'sf-presentation':'btn-fullscreen-speech').filter({visible:true});
const exit=p=>p.getByTestId(file?'sf-presentation':'btn-exit-fullscreen-speech').filter({visible:true});
const reportIssue=(r,tag,why)=>r.issues.push([tag,String(why?.message??why).slice(0,420)]);
async function projector(p){
 if(file){await p.getByRole('button',{name:'黑板深蓝',exact:true}).click();await p.getByRole('button',{name:'投影白底',exact:true}).waitFor()}
 else{const button=p.getByTestId('btn-theme'),menu=p.getByTestId('btn-tools-menu');if(!await button.isVisible())await menu.click();
 await button.click();if(await p.getByTestId('tools-menu').isVisible())await menu.click();await p.waitForFunction(()=>document.documentElement.dataset.theme==='projector');}
 await nextFrame(p);
}
const id='three-stage-container';
function observe(){
 const a=window.__a02={calls:0,indices:0,rays:[],forms:[]};
 for(const key of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']){
   const P=WebGL2RenderingContext.prototype,f=P[key];if(!f)continue;
   P[key]=function(...args){
    const r=Reflect.apply(f,this,args);
    if(this.canvas.closest?.('[data-testid="three-stage-container"]')){a.calls++;a.indices+=args[key.includes('Elements')?1:2]??0}
    return r;
   };
 }
 document.addEventListener('pointerdown',e=>{if(e.target instanceof HTMLCanvasElement&&e.target.closest('[data-testid="three-stage-container"]'))a.rays.push([e.isTrusted,e.clientX,e.clientY,e.pointerType])},true);
 document.addEventListener('submit',e=>a.forms.push([e.isTrusted,e.target.querySelector('input')?.name]),true);
}
async function view(p){
 return p.getByTestId(id).evaluate(e=>{
   const parse=s=>s?JSON.parse(s):undefined;
   const box=e.querySelector('canvas').getBoundingClientRect();const q=parse(e.dataset.e10ParticleProjection),h=e.querySelector('canvas');
   const stage=[box.x,box.y,box.width,box.height,h.width,h.height];
   const ptr=q&&document.elementFromPoint(box.x+q.x,box.y+q.y)===h;
   const overlay=document.querySelector('[data-testid="e10-spatial-overlay"]');
   return {camera:parse(e.dataset.paintedStoryCamera),autofit:e.dataset.e10AutoFit,focus:document.activeElement?.dataset.testid,
     button:[...document.querySelectorAll('[data-testid="e10-find-particle"]')].map(b=>{const r=b.getBoundingClientRect();return [r.x,r.y,r.width,r.height,document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===b]}),
     theme:document.documentElement.dataset.theme,t:parse(e.dataset.magneticRendered),q,stage,ptr,area:Number(e.dataset.e10RenderArea||1),
     fields:[e.dataset.e10MeridianCount,e.dataset.currentArrowCount],gl:[window.__a02.calls,window.__a02.indices],
     shell:document.querySelector('[data-testid="app-shell"]').dataset.activePreset,full:!!document.fullscreenElement,overlap:overlay?.dataset.overlap};
 });
}
async function shot(p,r,name,full=true){
 const a=await view(p);const b=await p.screenshot({path:out+r.seq+'-'+name+'.png',timeout:27000});
 r.images[name]={...a,image:[r.seq+'-'+name+'.png',b.length,sha(b)]};
 A(a.stage[2]>100&&a.stage[3]>100&&a.gl[0]>0&&a.gl[1]>0);return a;
}
function confirm(r,label,raw,ref){
 const o=raw.t;const v={t:o.t,fieldDefined:Number(o.fieldDefined),domainHalted:Number(o.domainHalted)};
 for(const k of ['x','y','z']){v[k]=o.position[k];v['v'+k]=o.velocity[k];v['b'+k+'T']=o.B?.[k]??0;v['a'+k]=o.a?.[k]??0}
 v.speed=Math.hypot(v.vx,v.vy,v.vz);v.ke=v.speed**2/2;v.bMagT=Math.hypot(v.bxT,v.byT,v.bzT);v.bMagMicroT=v.bMagT*1e6;v.vDotF=v.vx*v.ax+v.vy*v.ay+v.vz*v.az;
 const bad=Object.entries(ref.obs).filter(([k,x])=>!Number.isFinite(v[k])||Math.abs(x-v[k])>1e-9+2e-7*Math.max(Math.abs(x),Math.abs(v[k])));
 r.compare[label]={v,q:ref.q,channels:Object.keys(ref.obs),bad};A.deepEqual(bad,[]);
}
async function settle(p){
 await p.waitForFunction(()=>{const e=document.querySelector('[data-testid="three-stage-container"]');return !!(e?.dataset.magneticRendered&&e.dataset.e10ParticleProjection&&window.__a02.calls>0)},undefined,{timeout:14000});
 await nextFrame(p);await p.waitForTimeout(250);
}
async function ray(p,r){
 const c=p.getByTestId('e10-spatial-pick'),editor=p.getByTestId('e10-spatial-selected'),v=p.getByTestId('e10-spatial-value-vPerp');
 r.attempts=[];
 for(let i=0;i<7;i++){
   const before=await view(p);let hit=false;
   if(!before.q?.occluded&&before.q?.visible&&before.ptr){
    if(await c.getAttribute('aria-pressed')!=='true')await c.click();await nextFrame(p);
    const t=await view(p),x=t.stage[0]+t.q.x,y=t.stage[1]+t.q.y;
    if(t.ptr){
     if(host==='root')await p.touchscreen.tap(x,y);else await p.mouse.click(x,y);
     await nextFrame(p);hit=await v.isVisible();
    }
    r.attempts.push({i,x,y,point:t.q,hit});
    if(hit)break;
    if(await editor.isVisible())await editor.getByRole('button',{name:'关闭'}).click();
    if(await c.getAttribute('aria-pressed')==='true')await c.click();
   }else r.attempts.push({i,point:before.q,ptr:before.ptr});
   const [x,y,w,h]=before.stage;
   await p.mouse.move(x+w*.41,y+h*.48);await p.mouse.down();
   await p.mouse.move(x+w*.54,y+h*(i%2?.42:.54),{steps:5});await p.mouse.up();
   await nextFrame(p);await p.waitForTimeout(280);
   // Wait for actual OrbitControls inertia to settle; do not enlarge hit targets.
   let prev=await view(p),n=0,drift=0;
   for(;n<45;n++){await nextFrame(p);const w=await view(p);drift=Math.hypot(w.q.x-prev.q.x,w.q.y-prev.q.y);prev=w;if(drift<.20)break}
   (r.settled??=[]).push([i,n,drift]);
 }
 const selected=await shot(p,r,'pick');A(await v.isVisible(),'particle ray did not expose a local input');
 A.equal(selected.t.t,0);A.equal(await c.getAttribute('aria-pressed'),'false');
 const vv=Number(await v.inputValue()),vz=selected.t.vParallel,y=+(vv<2.9?vv+.1:vv-.1).toFixed(1);
 A.equal(vv,selected.t.vPerp);A.notEqual(y,vv);await v.fill(String(y));
 await v.locator('xpath=..').getByRole('button',{name:'应用'}).click();
 await p.waitForFunction(q=>JSON.parse(document.querySelector('[data-testid="three-stage-container"]').dataset.magneticRendered).vPerp===q,y);
 await nextFrame(p);
 const z=await shot(p,r,'edit');A.equal(z.t.t,0);A.equal(z.t.velocity.x,y);A.equal(z.t.velocity.z,vz);
 const trace=await p.evaluate(()=>window.__a02);A(trace.forms.some(e=>e[0]&&e[1]==='vPerp'));
 const point=r.attempts.at(-1);A(trace.rays.some(e=>e[0]&&Math.hypot(point.x-e[1],point.y-e[2])<2));
 r.edit={kind:'trusted 3D particle ray',old:vv,new:y,trace};
}
async function runLive(p,r,long){
 await p.evaluate(()=>{
  const e=document.querySelector('[data-testid="three-stage-container"]'),pts=[];
  let done=false,prev=-1;
  function loop(now){
    if(done)return;
    const t=JSON.parse(e.dataset.magneticRendered);const q=JSON.parse(e.dataset.e10ParticleProjection);
    if(t.t!==prev){
      prev=t.t;pts.push([now,prev,window.__a02.calls,window.__a02.indices,Number(e.dataset.e10RenderArea||1),q.visible,q.occluded,q.x,q.y,t.trailCount]);
    }
    requestAnimationFrame(loop);
  }
  window.__end=()=>{done=true;return pts};requestAnimationFrame(loop);
 });
 await play(p).click();
 if(long)await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid="three-stage-container"]').dataset.magneticRendered).t>=7.25,undefined,{timeout:60000});
 else await p.waitForTimeout(680);
 if((await play(p).evaluate(e=>e.title+' '+e.innerText+' '+e.ariaLabel)).includes('暂停'))await play(p).click();
 await nextFrame(p);r.motion=await p.evaluate(()=>window.__end());const live=await shot(p,r,long?'tail':'live');
 A(live.t.t>0);A(r.motion.length>=2,'no changed physical poses');
 if(!long){await reset(p).click();await nextFrame(p);}
}
async function collect(p,r,d){
 const [model,key]=r.id.split('/'),known=refs.get(r.id);
 const url=origin+originBase+'?model='+model+'&preset='+key;
 await p.goto(url,{waitUntil:'load'});await settle(p);const t=await shot(p,r,'start');
 A.equal(t.shell,key);confirm(r,'start',t,known.samples[0]);
 try{
   const q=known.samples.find(s=>s.q===60);A(q);
   for(let i=0;i<15;i++)await one(p).click();await nextFrame(p);
   const v=await shot(p,r,'step');confirm(r,'step',v,q);A(v.gl[0]>t.gl[0]);
   await reset(p).click();await nextFrame(p);confirm(r,'reset',await view(p),known.samples[0]);
   await runLive(p,r,false);
 }catch(e){reportIssue(r,'motion',e)}
 await p.reload({waitUntil:'load'});await settle(p);confirm(r,'reload',await view(p),known.samples[0]);
 try{await ray(p,r)}catch(e){reportIssue(r,'ray',e)}
 await p.reload({waitUntil:'load'});await settle(p);
 if(host==='root'){
   for(const theme of ['dark','paper']){
     if(theme==='paper')await projector(p);
     for(const [width,height] of [[1024,571],[1280,720],[1920,1080],[2560,1440],[3840,2160]]){
       await p.setViewportSize({width,height});await nextFrame(p);await p.waitForTimeout(210);
       await shot(p,r,theme+'-'+width);
     }
   }
 }
 const locate=key==='finite-solenoid-3d';
 await p.setViewportSize({width:host==='pages'||locate?1920:1024,height:host==='pages'||locate?1080:571});await enter(p).click();
 await p.waitForTimeout(450);await nextFrame(p);const f=await shot(p,r,'presentation');A(f.full);
 if(locate){
 const seek=p.getByTestId('e10-find-particle'),domain=p.getByTestId('e10-frame-domain'),body=p.getByTestId('e10-frame-body');
 const wait=async()=>{await nextFrame(p);await p.waitForTimeout(300);await nextFrame(p)};
 const past=r.motion;await runLive(p,r,true);r.longTrace=r.motion;r.motion=past;
 const pre=r.images.tail;A(!pre.q.visible,'particle has not crossed frame');
 A(pre.button.length===1&&pre.button[0][4],'locate overlay is not clickable');
 const checks=[];r.checks=checks;
 function verify(name,ok){checks.push([name,!!ok]);if(!ok)reportIssue(r,name,'unexpected observed camera or physics: see frames')}
 function stable(key,t){
   verify(key+' same physics',JSON.stringify(pre.t)===JSON.stringify(t.t)&&t.shell===pre.shell);
   verify(key+' same raster extent',t.stage.join()===pre.stage.join());
 }
 stable('passive',await view(p));
 if(host==='pages')await seek.tap();else await seek.click();
 await wait();const moved=await shot(p,r,'moved');stable('moved',moved);
 verify('recenter',moved.q.visible&&Math.hypot(moved.q.x-moved.stage[2]/2,moved.q.y-moved.stage[3]/2)<1);
 verify('manual',moved.autofit==='false'&&moved.button.length===0&&moved.gl[0]>pre.gl[0]);
 verify('return focus',moved.focus==='e10-frame-body'||moved.focus==='e10-frame-domain');
 const near=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<1e-6;
 verify('scale and directions stable',!!pre.camera&&!!moved.camera&&['azimuthRad','polarRad','visibleHeight','morphT'].every(k=>near(pre.camera[k],moved.camera[k])));
 verify('target changed',!!moved.camera&&moved.camera.target.some((x,i)=>!near(x,pre.camera.target[i])));
 const [lx,ly,w,h]=moved.stage;
 await p.mouse.move(lx+w*.68,ly+h*.53);await p.mouse.down();await p.mouse.move(lx+w*.58,ly+h*.47,{steps:6});await p.mouse.up();await wait();
 const rotated=await shot(p,r,'orbit');stable('orbit',rotated);
 verify('orbit',rotated.autofit==='false'&&rotated.camera&&moved.camera&&!near(moved.camera.azimuthRad,rotated.camera.azimuthRad));
 await play(p).click();await p.waitForFunction(prev=>JSON.parse(document.querySelector('[data-testid="three-stage-container"]').dataset.magneticRendered).t>prev+.2,pre.t.t);await play(p).click();await wait();const continued=await shot(p,r,'next');
 verify('manual pan not tracking during subsequent playback',continued.t.t>pre.t.t+.2&&continued.autofit==='false'&&continued.camera&&rotated.camera&&continued.camera.target.every((x,i)=>near(x,rotated.camera.target[i])));
 for(const [name,button] of [['domain',domain],['body',body]]){
   await button.click();await wait();const f=await shot(p,r,name);
   verify(name+' mode',f.autofit==='true'&&await button.getAttribute('aria-pressed')==='true');
   verify(name+' same state',JSON.stringify(continued.t)===JSON.stringify(f.t)&&f.shell===pre.shell);
 }
 await exit(p).click();await wait();const back=await shot(p,r,'exit');A(!back.full&&back.t.t===continued.t.t);
 await one(p).click();await wait();const step=await shot(p,r,'studio-step');verify('actual studio step',near(step.t.t-back.t.t,1/60));
 await reset(p).click();await wait();const end=await shot(p,r,'resetAfterRestoring');confirm(r,'reset',end,known.samples[0]);A(end.q.visible&&!await seek.isVisible());

 }else{await exit(p).click();await nextFrame(p);await p.waitForTimeout(300);A(!(await view(p)).full);}
}
try{
 if(file)await verifyNetwork();
 for(const [i,id]of selected.entries()){
  const d=route[id],r={id,seq:String(i).padStart(3,'0'),issues:[],images:{},compare:{}};rep.rows.push(r);
  const context=await browser.newContext({viewport:{width:1729,height:863},deviceScaleFactor:1,hasTouch:true,locale:'zh-CN',offline:file,serviceWorkers:'block'});
  const p=await context.newPage();p.setDefaultTimeout(8500);
  p.on('pageerror',e=>reportIssue(r,'uncaught',e));
  p.on('request',req=>{const s=req.url();if(/^https?:/.test(s)&&(file||!s.startsWith(origin+originBase)))reportIssue(r,'network',s.split('?')[0])});
  try{await p.addInitScript(observe);await collect(p,r,d);r.finished=true;}
  catch(e){reportIssue(r,'interruption',e);r.finished=false;}
  finally{await context.close();save();console.log(JSON.stringify([r.seq,id,r.issues,r.images.start?.gl,r.edit?.kind,r.motion?.length]));}
 }
 A.equal(rep.rows.length,selected.length);
 A(rep.rows.every(r=>r.finished&&!r.issues.length),'unresolved observations are retained, not passed');
}finally{save();await browser.close();await new Promise(r=>server.close(r));}
