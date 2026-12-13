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
A.equal(process.env.GITHUB_REF_NAME,'cloud/v4-astra-autonomous-a02-20261213');
A(['root','pages','native'].includes(host));
const file=host==='native',originBase=host==='pages'?'/PhysForge/':'/';
const sha=x=>createHash('sha256').update(x).digest('hex');
const bound='bound/products/', dist=bound+host+'-dist/', out='evidence/';
const read=p=>fs.readFileSync(p);
const book=JSON.parse(read(process.env.KIT+'/lesson-routes.json'));
const selected=book.parts[part]; A(selected&&selected.length>0);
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
function observe(canvasId){
  const P=CanvasRenderingContext2D.prototype,tracked=new WeakMap();
  const fresh=()=>({marks:[],words:[],arc:null,paints:0});
  const is=c=>c.canvas instanceof HTMLCanvasElement&&c.canvas.dataset.testid===canvasId;
  const get=c=>{const e=c.canvas;let a=tracked.get(e);if(!a){a=fresh();tracked.set(e,a)}return a};
  const pos=(m,x,y)=>[x*m.a+y*m.c+m.e,x*m.b+y*m.d+m.f];
  function tap(name,before){
    const f=P[name];P[name]=function(...a){if(is(this))before(this,...a);return Reflect.apply(f,this,a)};
  }
  for(const k of ['clearRect','fillRect'])tap(k,(c,x,y,w,h)=>{
    const m=c.getTransform(),q=pos(m,w,h);
    if(x<=0&&y<=0&&q[0]>=.95*c.canvas.width&&q[1]>=.95*c.canvas.height){
      const a=get(c);a.words=[];a.marks=[];a.arc=null;a.paints++;
    }
  });
  tap('beginPath',c=>{get(c).arc=null});
  tap('arc',(c,x,y,r,s,e)=>{if(r>2.5&&r<25&&Math.abs(e-s)>6.27){const m=c.getTransform();get(c).arc=[...pos(m,x,y),r,m.a]}});
  tap('stroke',c=>{
    const a=get(c);if(!a.arc)return;
    const [x,y,r,u]=a.arc;a.arc=null;
    if(['#ffffff','#334155'].includes(c.strokeStyle)&&[3.5,4.5,2].some(v=>Math.abs(r-v*c.lineWidth)<.001)&&a.marks.length<75)
      a.marks.push([x,y,r*u,String(c.fillStyle)]);
  });
  tap('fillText',(c,t,x,y,mw)=>{
    const a=get(c);if(a.words.length>=350)return;
    const m=c.getTransform(),s=String(t),box=c.measureText(s),k=mw>0&&mw<box.width?mw/box.width:1;
    const corners=[x-box.actualBoundingBoxLeft*k,x+box.actualBoundingBoxRight*k].flatMap(xx=>[y-box.actualBoundingBoxAscent,y+box.actualBoundingBoxDescent].map(yy=>pos(m,xx,yy)));
    let X=corners.map(p=>p[0]),Y=corners.map(p=>p[1]);
    if(s.trim())a.words.push([s.slice(0,104),Math.min(...X),Math.min(...Y),Math.max(...X),Math.max(...Y),String(c.fillStyle),c.font]);
  });
  const ev=[];window.addEventListener('pointerdown',e=>{if(e.isTrusted)ev.push(['d',e.target?.dataset?.testid,e.clientX,e.clientY,e.pointerType])},true);
  window.addEventListener('pointerup',e=>{if(e.isTrusted)ev.push(['u',e.target?.dataset?.testid,e.clientX,e.clientY,e.pointerType])},true);
  window.addEventListener('submit',e=>{if(e.isTrusted)ev.push(['submit',e.target.querySelector('input')?.name??'group'])},true);
  window.__pfRead=el=>{
    const b=el.getBoundingClientRect(),sx=b.width/el.width,sy=b.height/el.height,a=tracked.get(el)??fresh();
    const unique=new Map();
    for(const [s,x,y,r,d,color,font] of a.words)unique.set(s+'|'+[x,y,r,d].map(Math.round).join(),[s,x*sx,y*sy,r*sx,d*sy,color,font]);
    const rounded=x=>Math.round(x*100)/100;
    const words=[...unique.values()].map(([s,x,y,r,d,c,f])=>[s,...[x,y,r,d].map(rounded),c,f]);
    const edge=[],hits=[],chips=[],chipHits=[];
    for(const e of document.querySelectorAll('button[data-testid^="direct-scalar-"]')){
      const z=e.getBoundingClientRect();if(z.width&&z.height)chips.push([e.dataset.testid,z.left-b.left,z.top-b.top,z.right-b.left,z.bottom-b.top])
    }
    const cross=(u,v)=>Math.max(0,Math.min(u[3],v[3])-Math.max(u[1],v[1]))*Math.max(0,Math.min(u[4],v[4])-Math.max(u[2],v[2]));
    for(let i=0;i<words.length;i++){
      const u=words[i];if(u[1]<-.2||u[2]<-.2||u[3]>b.width+.2||u[4]>b.height+.2)edge.push(i);
      for(let j=0;j<i;j++){const area=cross(u,words[j]);if(area>0&&hits.length<80)hits.push([i,j,rounded(area)])}
      for(let j=0;j<chips.length;j++){const area=cross(u,chips[j]);if(area>0)chipHits.push([i,j,rounded(area)])}
    }
    let dots=a.marks.map(([x,y,r,c])=>[x*sx,y*sy,r*sx,c,document.elementFromPoint(b.x+x*sx,b.y+y*sy)===el]);
    const boxId=['left-catalog-rail','right-control-panel','stage-canvas-box','stage-tool-dock','floating-scope-dock','fullscreen-formula','fullscreen-controls','fullscreen-title','three-stage-container','sf-parameter-panel','sf-summary-clock'];
    const decor={};for(const id of boxId){const e=document.querySelector('[data-testid="'+id+'"]');if(e&&e.getClientRects().length){const z=e.getBoundingClientRect();decor[id]=[z.x,z.y,z.width,z.height,getComputedStyle(e).fontSize]}}
    return {dpr:devicePixelRatio,viewport:[innerWidth,innerHeight],overflow:[document.documentElement.scrollWidth-innerWidth,document.documentElement.scrollHeight-innerHeight],
      area:[b.x,b.y,b.width,b.height,el.width,el.height],theme:document.documentElement.dataset.theme,fullscreen:!!document.fullscreenElement,
      direct:dots,chips,words,edge,hits,chipHits,decor,paints:a.paints,events:[...ev]};
  };
}
async function surface(p,r,name,photo=true){
  const v=await p.getByTestId(cvId).evaluate(e=>window.__pfRead(e));
  r.images[name]=v;const [x,y,w,h]=v.area;
  if(w<90||h<80||x<-1||y<-1||x+w>v.viewport[0]+1||y+h>v.viewport[1]+1||v.dpr!==1)reportIssue(r,'stage-extent',name+': '+v.area);
  if(photo){const n=r.seq+'-'+name+'.png';const b=await p.screenshot({path:out+n,timeout:18000});v.image=[n,b.length,sha(b)];}
  return v;
}
async function rendered(p,d){
 return p.getByTestId(cvId).evaluate((e,key)=>{
   const parse=x=>{try{return JSON.parse(x)}catch{return null}};
   const a=key?parse(e.dataset[key]):null;
   const flat=o=>Object.fromEntries(Object.entries(o??{}).filter(([,v])=>typeof v==='number'||typeof v==='boolean'||typeof v==='string'&&v.length<85));
   const v={...flat(a),...flat(a?.physics)};
   if(key==='magneticRendered'&&a?.position){for(const [name,p] of [['',a.position],['v',a.velocity],['b',a.B]])if(p)for(const [i,n]of ['x','y','z'].entries()){
     const k=name+n+(name==='b'?'T':'');const value=p[n]??p[i];if(typeof value==='number')v[k]=value;
   }}
   if(v.outerTime!=null)v.t=v.outerTime;else if(v.demoTime!=null)v.t=v.demoTime;
   const sf=document.querySelector('[data-testid="sf-summary-clock"]')?.dataset.sampleTime;
   return {v,summary:sf==null?null:Number(sf),ink:window.__pfRead(e).words.map(x=>x[0]).slice(0,58)};
 },d.marker);
}
function match(r,tag,value,ref){
 const channels=[],bad=[];const actual=value.v;
 for(const [k,a]of Object.entries(ref.obs)){
   if(k==='t'||!(k in actual)||typeof actual[k]!=='number')continue;
   const b=actual[k];channels.push(k);
   if(k==='rapierActive'&&ref.q===0&&a===1&&b===0&&actual.t===0&&actual.engineUnavailable===0
       && value.ink.some(w=>w.includes('已就绪')&&w.includes('待首步绑定'))){
     (r.coldTransition??=[]).push({tag,preheated:a,bound:b,at:actual.t});continue;
   }
   if(!Number.isFinite(b)||Math.abs(a-b)>1e-9+2e-7*Math.max(Math.abs(a),Math.abs(b)))bad.push([k,a,b]);
 }
 const t=actual.t??value.summary;
 if(t!=null&&Math.abs(t-ref.t)>2e-8)bad.push(['clock',ref.t,t]);
 if(value.summary!=null&&Math.abs(value.summary-ref.t)>2e-8)bad.push(['summary',ref.t,value.summary]);
 r.compare[tag]={q:ref.q,expectedTime:ref.t,channels,bad};
 if(bad.length)reportIssue(r,'mismatch:'+tag,JSON.stringify(bad.slice(0,3)));
}
const changes=(a,b)=>Object.keys(a.v).filter(k=>typeof a.v[k]==='number'&&typeof b.v[k]==='number'&&a.v[k]!==b.v[k]&&!['t','outerTime','demoTime','width','height','offsetX','offsetY','scale','dpr'].includes(k)).map(k=>[k,a.v[k],b.v[k]]);
async function telemetry(p,r,d,ref){
 const permitted=ref.canPlay;
 const paused=await play(p).isDisabled(),frozen=await one(p).isDisabled();
 r.controller={permitted,paused,frozen};
 if(paused===permitted||frozen===permitted)reportIssue(r,'clock-guard',JSON.stringify(r.controller));
 if(!permitted||frozen||paused)return;
 const sample=ref.samples.find(s=>s.q>1&&s.q%4===0&&s.q>=60&&s.q<=180)??ref.samples.at(-1);
 let n=Math.ceil(sample.q/4);if(n>45){reportIssue(r,'late-terminal','requires external observation');n=3;}
 const button=one(p);for(let i=0;i<n;i++)await button.click();
 await nextFrame(p);
 r.step=await rendered(p,d);if(n===Math.ceil(sample.q/4))match(r,'step',r.step,sample);
 r.delta=changes(r.initial,r.step);
 await surface(p,r,'step',true);
 await reset(p).click();await nextFrame(p);r.rewind=await rendered(p,d);match(r,'rewind',r.rewind,ref.samples[0]);
 const ctrl=play(p);
 await p.evaluate(({canvasId,key})=>{
   const e=document.querySelector('[data-testid="'+canvasId+'"]');
   const records=[];
   const f=new MutationObserver(()=>{
     const x=e.dataset[key];if(!x)return;
     const a=JSON.parse(x);const ts=a.outerTime??a.demoTime??a.t;
     if(records.length>=90||ts===records.at(-1)?.[1])return;
     const obs=Object.fromEntries(Object.entries(a.physics??a).filter(([,v])=>typeof v==='number'));
     records.push([performance.now(),ts,obs]);
   });f.observe(e,{attributes:true});window.__endLog=()=>{f.disconnect();return records}
 },{canvasId:cvId,key:d.marker});
 await ctrl.click();await p.waitForTimeout(470);
 const label=await ctrl.evaluate(b=>[b.innerText,b.title,b.ariaLabel].join(' '));
 r.playLabel=label;if(label.includes('暂停'))await ctrl.click();
 await nextFrame(p);r.motion=await p.evaluate(()=>window.__endLog());
 r.live=await rendered(p,d);
 await reset(p).click();await nextFrame(p);r.restored=await rendered(p,d);
 match(r,'afterLive',r.restored,ref.samples[0]);
}
async function edit(p,r,d){
 const cv=p.getByTestId(cvId);const b=await cv.boundingBox();if(!b)throw Error('no painted surface');
 const initial=await rendered(p,d);
 const detail=r.edit={tried:[],opening:initial};
 const marks=await cv.evaluate(e=>window.__pfRead(e).direct);
 for(const [x,y,radius,,reachable]of marks.filter(x=>x[4]).slice(0,6)){
   if(!reachable)continue;
   const X=b.x+x,Y=b.y+y;
   await p.mouse.move(X,Y);await nextFrame(p);
   const cursor=await cv.evaluate(e=>e.style.cursor);
   if(!['pointer','grab','ew-resize','ns-resize','move','crosshair'].includes(cursor)){detail.tried.push({x,y,radius,cursor});continue;}
   for(const sign of [1,-1]){
     const tx=Math.min(b.width-10,Math.max(10,x+sign*29)),ty=Math.min(b.height-10,Math.max(10,y-sign*18));
     await p.mouse.move(X,Y);await p.mouse.down();await p.mouse.move(b.x+tx,b.y+ty,{steps:5});await p.mouse.up();await nextFrame(p);
     const after=await rendered(p,d),delta=changes(initial,after);
     detail.tried.push({kind:'drag',cursor,x,y,tx,ty,delta});
     if(delta.length){detail.after=after;detail.kind='trusted spatial';return;}
     if(initial.ink.join()!==after.ink.join()){
      detail.inkChanged=true;detail.after=after;
      if(r.id.startsWith('exp-mechanics-error-lab/')){
         const zero=z=>Number(z.ink.find(s=>/^零点/.test(s))?.match(/[+-]?[\d.]+/u)?.[0]);
         const dx=zero(after)-zero(initial);
         const xs=z=>z.ink.filter(s=>/^x\d+=/.test(s)).map(s=>Number(s.split('=')[1]));
         const a=xs(initial),b=xs(after);
         if(Number.isFinite(dx)&&dx!==0&&a.length===7&&b.length===7&&a.every((x,n)=>Math.abs(b[n]-x+dx)<.061)){
             detail.kind='trusted 7-point scale translation';detail.zeroShift=dx;return;
         }
      }
     }
   }
 }
 // Fallback only within fully approved models. An on-diagram numeric edit
 // does not substitute for a missing physical handle.
 const chips=p.locator('button[data-testid^="direct-scalar-"]:visible');
 for(let i=0;i<Math.min(await chips.count(),3);i++){
   const trigger=chips.nth(i);const owner=await trigger.getAttribute('data-testid');
   await trigger.click();await nextFrame(p);
   const nums=p.locator('input[type=number][data-testid^="direct-scalar-value-"]:visible');
   const fields=await nums.evaluateAll(a=>a.map(e=>[e.name,e.valueAsNumber,Number(e.min),Number(e.max),Number(e.step)]));
   const select=fields.findIndex(([,x,l,h,s])=>[x,l,h,s].every(Number.isFinite)&&s>0&&x>=l&&x<=h&&h-l>=s);
   if(select<0){await trigger.click();continue;}
   const [field,x,l,h,s]=fields[select],y=Number((x+(x+s<=h?s:-s)).toPrecision(11));
   const f=nums.nth(select);await f.fill(String(y));await f.press('Enter');await nextFrame(p);
   if(await f.isVisible()){detail.tried.push({kind:'invalid',owner,field,x,y});await trigger.click();continue;}
   const after=await rendered(p,d),delta=changes(initial,after);
   await trigger.click();await nextFrame(p);
   const retained=Number(await p.getByTestId('direct-scalar-value-'+field).inputValue());
   await trigger.click();detail.tried.push({kind:'scalar',owner,field,x,y,retained,delta});
   if(retained===y&&x!==y){detail.after=after;detail.kind='trusted on-diagram number';return;}
 }
 detail.kind='unresolved';
}
async function projector(p){
 if(file){await p.getByRole('button',{name:'黑板深蓝',exact:true}).click();await p.getByRole('button',{name:'投影白底',exact:true}).waitFor()}
 else{const button=p.getByTestId('btn-theme'),menu=p.getByTestId('btn-tools-menu');if(!await button.isVisible())await menu.click();
 await button.click();if(await p.getByTestId('tools-menu').isVisible())await menu.click();await p.waitForFunction(()=>document.documentElement.dataset.theme==='projector');}
 await nextFrame(p);
}
async function open(p,r,d,url,reload){
 if(reload)await p.reload({waitUntil:'load',timeout:25000});else await p.goto(url,{waitUntil:'load',timeout:25000});
 const model=r.id.split('/')[0];const shell=p.locator('[data-testid="'+shellId+'"][data-model-id="'+model+'"]');
 await shell.waitFor({state:'visible'});
 await p.waitForFunction(({s,k})=>document.querySelector('[data-testid="'+s+'"]')?.dataset.activePreset===k,{s:shellId,k:r.id.split('/')[1]});
 (r.active??=[]).push(await shell.getAttribute('data-active-preset'));
 const cv=p.getByTestId(cvId);await cv.waitFor({state:'visible'});
 if(model==='builder-mechanics-lab'&&refs.get(r.id)?.samples[0]?.obs.rapierActive===1){
   const wait=await p.evaluate(({i})=>new Promise(resolve=>{
     const t=performance.now(),samples=[];function sample(){
       const e=document.querySelector('[data-testid="'+i+'"]'),v=JSON.parse(e?.dataset.b4Rendered??'null');
       const phrase=e?window.__pfRead(e).words.find(w=>w[0].includes('Rapier2D WASM'))?.[0]:'';
       if(!samples.length||v?.rapierActive!==samples.at(-1)?.[1]||phrase!==samples.at(-1)?.[2])
         samples.push([performance.now()-t,v?.rapierActive,phrase,v?.t,v?.engineUnavailable]);
       if(/已就绪|已绑定/.test(phrase)||performance.now()-t>5500)return resolve(samples);
       requestAnimationFrame(sample);
     }sample();
   }),{i:cvId});(r.engineReadiness??=[]).push(wait);
   const [,active,phrase,t,unavailable]=wait.at(-1);
   A([0,1].includes(active)&&t===0&&unavailable===0&&phrase?.includes(active?'已绑定':'已就绪'),'cold readiness evidence missing');
 }
 if(d.marker)await p.waitForFunction(({i,m})=>{const e=document.querySelector('[data-testid="'+i+'"]');return !!e?.dataset[m]},{i:cvId,m:d.marker},{timeout:3500}).catch(e=>reportIssue(r,'marker',d.marker));
 await nextFrame(p);if(file)A(await p.evaluate(()=>!navigator.onLine&&location.protocol==='file:'));
}
const LIMITED=[
 "astro-orbital-mechanics/binary-lagrange-roche",
 "comp-relativity-quantum-tunneling/minkowski-lorentz-twins",
 "em-ac-field-oscilloscope/square-wave-four-phases",
 "em-ac-field-oscilloscope/oscilloscope-lissajous-2to1",
 "em-ac-field-oscilloscope/equivalent-gravity-tilted",
 "em-ac-field-oscilloscope/sine-wave-acceleration",
 "em-ac-field-oscilloscope/equivalent-gravity-zero",
 "em-ac-field-oscilloscope/equivalent-rod-compression",
 "mech-collision-recoil/oblique-equal-mass-elastic",
 "mech-collision-recoil/elastic-1d-heavy-hits-light",
 "mech-collision-recoil/boat-person-recoil",
 "mech-collision-recoil/oblique-miss",
 "mech-collision-recoil/oblique-grazing",
 "mech-collision-recoil/boat-zero-speed",
 "mech-projectile-coupling/flat-throw-onto-37deg",
 "mech-projectile-coupling/semicircle-trough-hit",
 "modern-nuclear-recoil-decay/half-life-mc-ensemble",
 "modern-photoelectric-compton/photoelectric-sodium-violet",
 "modern-photoelectric-compton/photoelectric-red-below-cutoff",
 "modern-photoelectric-compton/photoelectric-shutter-closed",
 "modern-photoelectric-compton/photoelectric-same-frequency-bright",
 "modern-rutherford-bohr/bohr-balmer-ensemble-vs-single",
 "modern-rutherford-bohr/bohr-photon-vs-electron-excitation",
 "stse-em-devices-suite/hall-electron-vs-hole",
 "stse-em-devices-suite/flowmeter-open-circuit",
 "stse-gravity-assist-rendezvous/rendezvous-prograde-paradox"
];
const PHOTOS={
 'photoelectric-sodium-violet':[405,2.36,1.4,2],
 'photoelectric-red-below-cutoff':[650,4.31,2,2.5],
 'photoelectric-shutter-closed':[405,2.36,0,1],
 'photoelectric-same-frequency-bright':[405,2.36,3,2.5]
};
const near=(a,b,e=1e-8)=>A(Number.isFinite(a)&&Math.abs(a-b)<=e,String(a)+' != '+b+' ± '+e);
const HC=6.62607015e-34*299792458/1.602176634e-19*1e9;
async function atRest(p,r,kind,label,zero=true){
 const v=await p.evaluate(({i,native,kind})=>{
   const shell=document.querySelector('[data-testid="'+(native?'singlefile-shell':'app-shell')+'"]');
   const real=shell.querySelector('[data-testid="'+i+'"]')??shell.querySelector('[data-testid="three-stage-container"] canvas');
   if(!real)return null;
   const txt=shell.innerText,clock=txt.match(/t\s*=\s*([-+]?\d+(?:\.\d+)?)\s*s/i);
   let t=native?Number(shell.querySelector('[data-testid=sf-summary-clock]')?.dataset.sampleTime):clock?Number(clock[1]):null;
   if(!native&&kind==='paused-comparison'){
     const reduced=txt.match(/t\*\s*=\s*([\d.]+)\s*（约化）/);
     if(reduced)t=Number(reduced[1]);
   }
   if(!native&&kind==='paused-binary'){
     const d=txt.match(/演示时间\s*([\d.]+)\s*s/),tau=txt.match(/τ\s*=\s*([\d.]+)/),phys=txt.match(/物理\s*([\d.]+)\s*s/);
     if(d&&tau&&phys&&Number(tau[1])===0&&Number(phys[1])===0)t=Number(d[1]);
   }
   const q=real.getBoundingClientRect();
   return {t,size:[q.width,q.height,real.width,real.height],online:navigator.onLine,selected:shell.dataset.activePreset};
 },{i:cvId,native:file,kind});
 A(v&&v.size.every(n=>n>0));if(zero)A.equal(v.t,0);
 if(file)A.equal(v.online,false);
 r[label]=v;
}
async function readLimited(p,d){
 return p.getByTestId(cvId).evaluate((e,d)=>{
   const x=JSON.parse(e.dataset[d.marker]??'null');if(!x)return null;
   const {kind}=d;
   const only=keys=>Object.fromEntries(keys.split(' ').filter(k=>Object.hasOwn(x,k)).map(k=>[k,x[k]]));
   if(kind==='event')return {mode:x.mode,t:x.t,beta:x.params.lorentzBeta,x:x.params.eventX,ct:x.params.eventCt,
      gamma:x.lorentz.gamma,xPrime:x.lorentz.xPrime,ctPrime:x.lorentz.ctPrime,s2:x.lorentz.s2,err:x.lorentz.err};
   if(kind==='bohr')return only('mode outerTime t excitedLevelN populationMode bohrLinesCount totalCombinationLines maxSingleAtomLines hAlphaNm reachedLevel ionized absorbedEnergyEv resonanceMismatchEv residualElectronEv');
   if(kind==='visible')return only('mode outerTime t intensityRel wavelengthNm cathodeMetal workFunctionEv photonEnergyEv maxKineticEv currentMa stoppingVoltageV emissionActive');
   if(kind==='half')return only('mode t outerTime nucleiCountN0 halfLifeS seed expectedRemainingCount remainingCount remainingFraction');
   if(kind==='hall'||kind==='flow'){
     const ink=window.__pfRead(e).words.map(w=>w[0]);
     return {device:x.device,t:x.outerTime??x.demoTime,readout:ink.find(s=>s.includes('U=V下'))??null,hud:ink.filter(s=>/U=|Q=/.test(s)).slice(-5)};
   }
   if(['classroom-ac','cart','collision'].includes(kind)){
     const safeEntries=Object.entries(x).filter(([k,v])=>(typeof v==='number'||k==='mode')&&!['blockLength','dragForceF'].includes(k));
     return Object.fromEntries(safeEntries);
   }
   throw Error('unmapped observation');
 },d);
}
async function revise(p,r,id,key,from,to){
 const owner=p.getByTestId('direct-scalar-'+id),v=p.getByTestId('direct-scalar-value-'+key);
 await owner.click();await v.waitFor({state:'visible'});
 const old=await v.inputValue();let next=to;
 if(key==='carrierType'){
   A.equal(old,from);await v.selectOption(to);await v.locator('xpath=ancestor::form').getByRole('button',{name:'应用'}).click();
 }else{
   near(Number(old),from);
   if(to==='next')next=await v.evaluate(el=>{const scratch=el.cloneNode(false);scratch.value=el.value;scratch.stepUp();if(!scratch.checkValidity())throw Error('invalid step');return scratch.valueAsNumber;});
   await v.fill(String(next));await v.press('Enter');
 }
 await v.waitFor({state:'hidden'});await nextFrame(p);(r.actions??=[]).push([key,from,next]);return next;
}
async function lesson(p,r,d,url){
 A(LIMITED.includes(r.id));A(!refs.has(r.id));
 const [m,key]=r.id.split('/'),kind=d.kind;
 if(kind.startsWith('paused-')){
   for(const phase of ['initial','reload']){
     if(phase==='initial')await p.goto(url,{waitUntil:'load'});else await p.reload({waitUntil:'load'});
     const sh=p.locator('[data-testid="'+shellId+'"][data-model-id="'+m+'"][data-active-preset="'+key+'"]');
     await sh.waitFor();
     await sh.locator('[data-testid="'+cvId+'"]:visible,[data-testid="three-stage-container"] canvas:visible').first().waitFor();
     await nextFrame(p);await atRest(p,r,kind,phase);
     const fn=r.seq+'-'+phase+'.png',b=await p.screenshot({path:out+fn});
     r.images[phase]={image:[fn,b.length,sha(b)]};
   }
   return;
 }
 const read=()=>readLimited(p,d),view=async name=>surface(p,r,name);
 await open(p,r,d,url,false);r.initial=await read();A(r.initial);await view('start');
 await open(p,r,d,url,true);r.reload=await read();A.deepEqual(r.initial,r.reload);
 r.phases=[];
 if(kind==='visible'){
   const [lambda,w,on,next]=PHOTOS[key];
   for(const [i,f] of [on,next,on].entries()){
     if(i)await revise(p,r,'n01-photo-source','intensityRel',i===1?on:next,f);
     const x=await read();r.phases.push(x);A.equal(x.mode,'photoelectric');A.equal(x.outerTime,0);
     A.equal(x.wavelengthNm,lambda);near(x.photonEnergyEv,HC/lambda,2e-6);near(x.workFunctionEv,w);near(x.intensityRel,f);
     if(f>0&&HC/lambda>w){near(x.stoppingVoltageV,HC/lambda-w,2e-6);near(x.maxKineticEv,HC/lambda-w,2e-6);A(x.currentMa>0)}
     else{near(x.currentMa,0);A(x.stoppingVoltageV==null);}
     if(i===1)await view('intensity');
   }
   if(on>0&&lambda===405)near(r.phases[1].currentMa/r.phases[0].currentMa,next/on,1e-6);
 }else if(kind==='bohr'){
   const ensemble=key==='bohr-balmer-ensemble-vs-single',n=ensemble?6:4;
   for(const [i,k]of [n,n-1,n].entries()){
     if(i)await revise(p,r,'n02-bohr-emission','excitedLevelN',i===1?n:n-1,k);
     const x=await read();r.phases.push(x);A.equal(x.mode,'bohr');A.equal(x.t,0);A.equal(x.outerTime,0);
     A.equal(x.excitedLevelN,k);A.equal(x.bohrLinesCount,ensemble?k*(k-1)/2:k-1);A.equal(x.maxSingleAtomLines,k-1);
     A.equal(x.totalCombinationLines,k*(k-1)/2);near(x.hAlphaNm,HC/(13.6*(.25-1/9)),2e-7);
     near(x.absorbedEnergyEv,13.6*8/9);A.equal(x.ionized,0);A.equal(x.reachedLevel,3);
     near(ensemble?x.resonanceMismatchEv:x.residualElectronEv,(ensemble?12.09:12.5)-13.6*8/9);
     if(i===1)await view('emission');
   }
 }else if(kind==='event'){
   const origin=r.initial;A.equal(origin.mode,'minkowski-relativity');
   for(const beta of [.4,.6]){
     const prior=await read();await revise(p,r,'minkowski-boost-speed','lorentzBeta',prior.beta,beta);
     const x=await read(),g=1/Math.sqrt(1-beta*beta);r.phases.push(x);
     near(x.beta,beta);near(x.t,0);near(x.x,origin.x);near(x.ct,origin.ct);near(x.gamma,g);
     near(x.xPrime,g*(x.x-beta*x.ct));near(x.ctPrime,g*(x.ct-beta*x.x));near(x.s2,16);
     near(x.ctPrime*x.ctPrime-x.xPrime*x.xPrime,x.s2);near(x.err,0,1e-7);
     await view('event-'+Math.round(beta*10));
   }
 }else if(kind==='hall'||kind==='flow'){
   const hall=kind==='hall',group=hall?'hall-material-inputs':'flowmeter-inputs',field=hall?'hallThicknessM':'flowDiameterM';
   const check=async(v,sign=-1)=>{
      const x=await read();r.phases.push(x);A.equal(x.t,0);A.equal(x.device,hall?'hall-sensor':'em-flowmeter');
      const text=x.hud.join(' ').replace(/−/g,'-'),volts=Number(text.match(/U=V下-V上=([+\-]?[\d.]+)/)?.[1]);
      near(volts,hall?sign*1000*3*.8/(2e24*1.602176634e-19*v):100*v,hall?.000051:.00051);
      if(!hall)near(Number(text.match(/Q=([+\-]?[\d.]+e[+\-]?\d+)/)?.[1]),Math.PI*25*v*v,.0005001);
   };
   const initial=hall?.0005:.2;await check(initial);const trial=await revise(p,r,group,field,initial,hall?.0006:'next');
   await check(trial);await view('edit');await revise(p,r,group,field,trial,initial);await check(initial);
   if(hall){await revise(p,r,group,'carrierType','electron','hole');await check(initial,1);await view('positive');
      await revise(p,r,group,'carrierType','hole','electron');await check(initial);}
 }else if(kind==='half'){
   const x=r.initial;A.equal(x.mode,'half-life-mc');A.deepEqual([x.nucleiCountN0,x.halfLifeS,x.seed,x.t],[1600,2,20261122,0]);
   let seed=x.seed;
   const u=Array.from({length:1600},()=>{seed=seed+0x6d2b79f5|0;let t=Math.imul(seed^(seed>>>15),1|seed);t^=t+Math.imul(t^(t>>>7),61|t);return ((t^(t>>>14))>>>0)/4294967296});
   const button=one(p);await button.focus();
   for(let i=0;i<=480;i++){
     if(i){await p.keyboard.press('Enter');await p.waitForFunction(({id,t})=>JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.nuclearRendered??'null')?.t>=t-1e-8,{id:cvId,t:i/60});}
     const z=await read(),survive=2**(-z.t/2);
     near(z.t,i/60);near(z.outerTime,z.t);near(z.expectedRemainingCount,1600*survive);near(z.remainingFraction,z.remainingCount/1600);
     const exact=u.filter(v=>v>1-survive).length;A.equal(z.remainingCount,exact);
     r.phases.push([z.t,z.remainingCount,z.expectedRemainingCount,exact]);
     if(i>0&&i%120===0)await view('half-'+i);
   }
   A.deepEqual([0,120,240,360,480].map(i=>r.phases[i][1]),[1600,786,408,204,100]);
   await reset(p).click();await nextFrame(p);A.deepEqual(await read(),x);
 }else{
   A(['classroom-ac','collision','cart'].includes(kind));A.equal(r.initial.t,0);
   // Stock scenes only, no geometry, material, mode or selector changes.
   const b=one(p);await b.focus();let last=0;
   for(let i=1;i<=60;i++){
     await p.keyboard.press('Enter');await nextFrame(p);const x=await read();
     A.equal(x.mode,r.initial.mode);A(x.t+1e-9>=last&&x.t<=last+1/60+1e-8);r.phases.push(x);
     if(i===15||i===60)await view('step-'+i);
     if(x.t===last)break;last=x.t;
   }
   A(last>0);await reset(p).click();await nextFrame(p);r.restored=await read();A.deepEqual(r.initial,r.restored);
 }
 await open(p,r,d,url,true);await projector(p);await p.setViewportSize({width:1024,height:571});await nextFrame(p);
 await view('small');await enter(p).click();await p.waitForTimeout(280);await nextFrame(p);await view('projector');await exit(p).click();await nextFrame(p);
}

async function collect(p,r,d){
 const id=r.id,[model,key]=id.split('/');const url=file?pathToFileURL(path.resolve(bound,id+'.html')).href:origin+originBase+'?model='+model+'&preset='+key;
 if(d.kind==='fixed'){
  if(!file&&part==='fix3d'){
    A.equal(r.id,'stse-tokamak-magnetic-mirror/mirror-trapped-bounce');A.equal(book.parts.fix3d.length,1);
    await p.goto(url,{waitUntil:'load'});const shell=p.getByTestId('app-shell');
    await p.locator('[data-testid="app-shell"][data-model-id="'+model+'"][data-active-preset="'+key+'"]').waitFor();
    const cv=p.locator('[data-testid="three-stage-container"] canvas:visible').first();await cv.waitFor();await nextFrame(p);
    const label=await play(p).getAttribute('aria-label');A.match(label,/运行|播放/);
    const initial=(await shell.innerText()).match(/t\s*=\s*0\.00\s*s/i);A(initial);
    const box=await cv.boundingBox();A(box&&box.width>120&&box.height>80);
    const n=r.seq+'-fixed.png',bytes=await p.screenshot({path:out+n});r.images.fixed={image:[n,bytes.length,sha(bytes)],box};
    r.active=[key];r.fixed=0;r.control=label;r.clock=initial[0];return;
  }
  A.equal(part,'native-fixed');A.equal(book.parts[part].length,5);
  await open(p,r,d,url,false);
  const t=await p.getByTestId(cvId).evaluate((e,[webKey,isNative])=> {
    if(isNative)return document.querySelector('[data-testid="sf-summary-clock"]')?.dataset.sampleTime;
    if(webKey==='em-ac-field-oscilloscope')return JSON.parse(e.dataset.acRendered??'null')?.t;
    if(webKey==='builder-composite-em-field')return e.dataset.b1Time;
    if(webKey==='stse-tokamak-magnetic-mirror')return e.dataset.s01Time;
  },[model,file]);
  A(t!=null&&t!==''&&Number(t)===0);r.fixed=0;
  const v=await surface(p,r,'fixed');A.deepEqual(v.events,[]);return;
 }
 if(part==='native-limit'||part==='comparison'){await lesson(p,r,d,url);return}
 const known=refs.get(id);A(known&&d.kind==='whole');
 await open(p,r,d,url,false);
 r.initial=await rendered(p,d);match(r,'initial',r.initial,known.samples[0]);
 await surface(p,r,'start');
 try{await telemetry(p,r,d,known)}catch(e){reportIssue(r,'telemetry',e)}
 await open(p,r,d,url,true);r.reloaded=await rendered(p,d);match(r,'reload',r.reloaded,known.samples[0]);
 if(r.id.endsWith('/newtons-cradle-chain')){
   const button=one(p);await button.focus();
   for(let i=1;i<=180;i++){
     await p.keyboard.press('Enter');
     await p.waitForFunction(({i,id})=>JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.b4Rendered??'null')?.t>=i/60-1e-8,{i,id:cvId},{timeout:1700});
     if(i%15===0){
       const snap=await rendered(p,d),ref=known.samples.find(x=>x.q===4*i);
       A(ref&&snap.v.rapierActive===1&&snap.v.engineUnavailable===0);
       match(r,'cradle-'+i,snap,ref);(r.cradle??=[]).push(snap.v);
       if([15,45,90,120,180].includes(i))await surface(p,r,'cradle-'+i);
     }
   }
   await open(p,r,d,url,true);
 }
 try{await edit(p,r,d);await surface(p,r,'edit')}catch(e){reportIssue(r,'direct',e)}
 await open(p,r,d,url,true);
 try{
   await projector(p);await p.setViewportSize({width:1024,height:571});await nextFrame(p);await surface(p,r,'small');
   await enter(p).click();await nextFrame(p);await p.waitForTimeout(240);await nextFrame(p);
   await surface(p,r,'show');await exit(p).click();await nextFrame(p);await p.waitForTimeout(230);
   await surface(p,r,'return',false);
 }catch(e){reportIssue(r,'projector',e)}
}
try{
 if(file)await verifyNetwork();
 for(const [i,id]of selected.entries()){
  const d=route[id],r={id,seq:String(i).padStart(3,'0'),issues:[],images:{},compare:{}};rep.rows.push(r);
  const context=await browser.newContext({viewport:{width:1729,height:863},deviceScaleFactor:1,locale:'zh-CN',offline:file,serviceWorkers:'block'});
  const p=await context.newPage();p.setDefaultTimeout(4900);
  p.on('pageerror',e=>reportIssue(r,'uncaught',e));
  p.on('request',req=>{const s=req.url();if(/^https?:/.test(s)&&(file||!s.startsWith(origin+originBase)))reportIssue(r,'network',s.split('?')[0])});
  try{await p.addInitScript(observe,cvId);await collect(p,r,d);r.finished=true;}
  catch(e){reportIssue(r,'interruption',e);r.finished=false;}
  finally{await context.close();save();console.log(JSON.stringify([r.seq,id,r.issues,r.images.start?.direct.length,r.edit?.kind,r.motion?.length]));}
 }
 A.equal(rep.rows.length,selected.length);
 A(rep.rows.every(r=>r.finished&&!r.issues.length),'unresolved observations are retained, not passed');
}finally{save();await browser.close();await new Promise(r=>server.close(r));}
