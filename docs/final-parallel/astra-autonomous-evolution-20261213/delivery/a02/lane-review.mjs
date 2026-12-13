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
const book=JSON.parse(read(process.env.KIT+'/joint-routes.json'));
const pool=["em-ac-field-oscilloscope/square-wave-four-phases","em-ac-field-oscilloscope/sine-wave-acceleration","em-ac-generator-rms/sine-ac-neutral-plane","em-ac-generator-rms/half-wave-rectifier-rms","em-ac-generator-rms/duty-square-wave-rms","em-ac-generator-rms/dc-ac-superposition","em-ac-generator-rms/full-wave-rectifier-rms","em-ac-generator-rms/sawtooth-wave-rms","em-lc-rlc-oscillation/lc-free-energy-exchange","em-lc-rlc-oscillation/rlc-series-resonance-peak","em-lc-rlc-oscillation/rlc-damped-decay","em-lc-rlc-oscillation/rlc-critical-decay","em-lc-rlc-oscillation/rlc-overdamped-decay","em-lc-rlc-oscillation/rlc-detuned-driven","em-lc-rlc-oscillation/lc-lossless-resonance","em-lc-rlc-oscillation/lc-lossless-detuned","em-lc-rlc-oscillation/lc-zero-excitation","exp-electrical-error-lab/emf-voltmeter-across-source","exp-electrical-error-lab/half-bias-rg-bias","exp-electrical-error-lab/bulb-divider-vs-limit","exp-electrical-error-lab/caliper-micrometer-drill","exp-mechanics-error-lab/af-under-compensated-f-intercept","exp-mechanics-error-lab/af-over-compensated-a-intercept","exp-mechanics-error-lab/af-heavy-hanger-bend","exp-mechanics-error-lab/af-ideal-compensated-origin","mech-block-conveyor/conveyor-horizontal-startup","mech-block-conveyor/conveyor-inclined-downward-break","mech-block-conveyor/conveyor-misconception-positive-friction","mech-block-conveyor/plank-smooth-ground-momentum","mech-constrained-velocity/boat-dock-winch","mech-constrained-velocity/ladder-sliding-wall","mech-constrained-velocity/wedge-vertical-rod","mech-constrained-velocity/dual-rope-asymmetric","mech-projectile-coupling/flat-throw-onto-37deg","wave-vibration-coupling/transverse-slope-rule","wave-vibration-coupling/causal-wavefront-startup","wave-vibration-coupling/interference-in-phase","wave-vibration-coupling/interference-anti-phase-misconception","wave-vibration-coupling/doppler-moving-source","wave-vibration-coupling/standing-wave-nodes","wave-vibration-coupling/supersonic-mach-cone","wave-vibration-coupling/causal-wavefront-left","wave-vibration-coupling/standing-wave-node","wave-vibration-coupling/interference-causal-two-arrivals","wave-vibration-coupling/doppler-sonic-boundary","wave-vibration-coupling/doppler-offaxis","wave-vibration-coupling/doppler-two-branches","builder-circuit-mna/nonlinear-lamp-iv","mech-spring-separation/spring-recontact","builder-circuit-mna/nonlinear-diode-iv","mech-dynamic-equilibrium/hemisphere-suspended-rope","mech-spring-separation/horizontal-natural-length-sep","mech-spring-separation/spring-zero-tangent","thermo-cycles-kinetic-md/carnot-ideal-cycle","mech-spring-separation/incline-spring-sep","mech-spring-separation/spring-initial-release","thermo-piston-gas-laws/cylinder-cooling-hit-pin","builder-circuit-mna/closed-circuit-max-power","mech-spring-separation/external-pull-early-sep","thermo-piston-gas-laws/cylinder-pin-detach"];
const restricted=["em-ac-field-oscilloscope/square-wave-four-phases","em-ac-field-oscilloscope/sine-wave-acceleration","mech-projectile-coupling/flat-throw-onto-37deg"];
A.equal(pool.length,60);A.equal(new Set(pool).size,60);A.equal(restricted.length,3);
const e07=k=>k.startsWith('em-ac-generator-rms/');
const eligible=file?pool.slice(0,47).filter(k=>part==='ohm'?e07(k):!e07(k)):pool;
A(['half0','half1','ohm'].includes(part));A(part!=='ohm'||file);
const selected=eligible.filter((_,i)=>part==='ohm'||i%2===Number(part.slice(-1)));
A(selected.length>0&&selected.every(k=>book.allow[k]?.kind==='whole'||restricted.includes(k)));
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
   const witness=window.__pfRead(e);
   if(!key){
     const lane=parse(e.dataset.referenceLane),el=document.querySelector('[data-testid="topbar"]'),s=el?.innerText?.match(/t(?:\*)?\s*=\s*([0-9.]+)/);
     if(Number.isFinite(lane?.t))v.t=lane.t;
     else if(sf!=null)v.t=Number(sf);
     else if(s) v.roundedClock=Number(s[1]);
   }
   return {v,summary:sf==null?null:Number(sf),paints:witness.paints,ink:witness.words.map(x=>x[0]).slice(0,90)};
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
 if('roundedClock'in actual&&Math.abs(actual.roundedClock-ref.t)>.00501)bad.push(['printed-clock',ref.t,actual.roundedClock]);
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
 if(!permitted||frozen||paused){
   r.staticObservation={canStep:!frozen,canPlay:!paused};
   return;
 }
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
     if(!key){
       const t=e.dataset.referenceLane?JSON.parse(e.dataset.referenceLane).t:document.querySelector('[data-testid="sf-summary-clock"]')?.dataset.sampleTime??document.querySelector('[data-testid="topbar"]')?.innerText?.match(/t\s*=\s*([0-9.]+)/)?.[1];
       const v=window.__pfRead(e);
       if(records.length<65&&Number.isFinite(+t)&&+t!==records.at(-1)?.[1])records.push([performance.now(),+t,v.paints,v.words.slice(-3).map(x=>x[0])]);
       return;
     }
     const x=e.dataset[key];if(!x)return;
     const a=JSON.parse(x);const ts=a.outerTime??a.demoTime??a.t;
     if(records.length>=90||ts===records.at(-1)?.[1])return;
     const obs=Object.fromEntries(Object.entries(a.physics??a).filter(([,v])=>typeof v==='number'));
     records.push([performance.now(),ts,obs]);
   });if(key)f.observe(e,{attributes:true});else f.observe(document.querySelector('[data-testid="singlefile-shell"],[data-testid="app-shell"]'),{attributes:true,childList:true,subtree:true,characterData:true});window.__endLog=()=>{f.disconnect();return records}
 },{canvasId:cvId,key:d.marker});
 await ctrl.click();await p.waitForTimeout(470);
 const label=await ctrl.evaluate(b=>[b.innerText,b.title,b.ariaLabel].join(' '));
 r.playLabel=label;if(label.includes('暂停'))await ctrl.click();
 await nextFrame(p);r.motion=await p.evaluate(()=>window.__endLog());
 r.live=await rendered(p,d);
 r.actualMotion={timestamps:[...new Set(r.motion.map(x=>x[1]))].length,paints:r.live.paints-r.rewind.paints};
 if(ref.advanced>0&&r.actualMotion.paints<1)reportIssue(r,'no-paint','no real canvas refresh between start and pause');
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
      const previous=await p.getByTestId(shellId).getAttribute('data-active-preset');
      if(!previous&&['comp-chaos-normal-coriolis','exp-electrical-error-lab'].includes(r.id.split('/')[0])){
        detail.kind='trusted spatial + detached preset and changed diagram';return;
      }
      if(r.id.startsWith('exp-mechanics-error-lab/')){
         const zero=z=>Number(z.ink.find(s=>/^零点/.test(s))?.match(/[+-]?[\d.]+/u)?.[0]);
         const dx=zero(after)-zero(initial);
         const xs=z=>z.ink.filter(s=>/^x\d+=/.test(s)).map(s=>Number(s.split('=')[1]));
         const a=xs(initial),b=xs(after);
         if(a.length===7&&b.length===7&&Math.abs(a[0]-b[0])>.01&&a.every((x,n)=>Math.abs(b[n]-x+a[0]-b[0])<.021)){
             detail.kind='trusted 7-point scale translation';detail.zeroShift=a[0]-b[0];return;
         }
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
async function collect(p,r,d){
 const id=r.id,[model,key]=id.split('/');const url=file?pathToFileURL(path.resolve(bound,id+'.html')).href:origin+originBase+'?model='+model+'&preset='+key;
 if(restricted.includes(id)){
   A(['classroom-ac','cart'].includes(d.kind));
   await open(p,r,d,url,false);await surface(p,r,'start');
   await projector(p);await p.setViewportSize({width:1024,height:571});await nextFrame(p);
   await surface(p,r,'small');await enter(p).click();await p.waitForTimeout(280);await nextFrame(p);
   await surface(p,r,'show');await exit(p).click();await p.waitForTimeout(280);await nextFrame(p);
   await surface(p,r,'return',false);A(!r.images.return.fullscreen);
   r.displayOnly=true;return;
 }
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
 try{
  if(key==='fdtd-overlap-invalid'){
    A.equal(r.reloaded.v.geometryValid,0);A.equal(r.reloaded.v.stepsRun,0);
    const fix=file?p.getByTestId('sf-param-slitWidthCells'):p.locator('#param-slitWidthCells');
    if(!file&&!await fix.isVisible())await p.locator('summary').filter({hasText:'更多参数与图层'}).click();
    await fix.waitFor();A.equal(Number(await fix.inputValue()),20);
    await fix.press('Home');await nextFrame(p);
    const state=await rendered(p,d);A.equal(state.v.geometryValid,1);r.recoveredFromInvalid={note:'limited to recovery; not spatial evidence',state};
  }
  if(key==='sawtooth-wave-rms'){
    const {area:[u,h],words}=r.images.start;
    const find=re=>{const word=words.find(([s])=>re.test(s));A(word,'missing '+String(re));return word};
    const mid=w=>(w[1]+w[3])*.5;
    const a=mid(find(/^0$/)),b=mid(find(/^1$/)),R=find(/^R=10\s*Ω$/);
    const x=v=>u+a+(b-a)*(.565+.42*(v-2)/28),y=h+(R[2]+R[4])*.5;
    await p.mouse.move(x(10),y);await nextFrame(p);await surface(p,r,'hover');
    await p.mouse.down();await p.mouse.move(x(22),y,{steps:8});await p.mouse.up();await nextFrame(p);
    const after=await rendered(p,d);const v=after.v;r.edit={kind:'resistance ruler',x:x(10),tx:x(22),y,after};
    await surface(p,r,'edit');A.equal(v.loadR,22);A.equal(v.t,0);A(!await p.getByTestId(shellId).getAttribute('data-active-preset'));
    for(const [a,b] of [[v.uRmsV,4*Math.PI/Math.sqrt(3)],[v.pAvgW,(4*Math.PI)**2/(3*22)],[v.pAvgW/r.initial.v.pAvgW,10/22],[v.currentA,-4*Math.PI/22]])A(Math.abs(a-b)<1e-8,JSON.stringify([a,b]));
    A(r.images.edit.words.some(([s])=>/^R=22\s*Ω$/.test(s)));r.edit.kind='trusted spatial + resistance ruler';
  }else if(key==='duty-square-wave-rms'||key==='hemisphere-suspended-rope'){
 const duty=id.endsWith('/duty-square-wave-rms');
 const [x,y,tx,ty]=duty?(file?[488,531,690,531]:[513,567,720,567]):(file?[377,253,397,242]:[568,414,591,401]);
 await p.mouse.move(x,y);await nextFrame(p);await surface(p,r,'hover');
 await p.mouse.down();await p.mouse.move(tx,ty,{steps:6});await p.mouse.up();await nextFrame(p);await surface(p,r,'edit');
 const after=await rendered(p,d),v=after.v,b=r.initial.v;r.edit={kind:'trusted spatial',x,y,tx,ty,after};
 const e=r.images.edit.events;A(e.some(a=>a[0]==='d')&&e.some(a=>a[0]==='u'));
 A(v.t===0);A(Math.abs((duty?v.dutyCycleD:v.initialAngleDeg)-(duty?b.dutyCycleD:b.initialAngleDeg))>.02);
 const err=(a,b)=>A(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<1e-6,[a,b].join());
 if(duty){
   err(v.dutyCycleD,.5);err(v.uRmsV,v.uPeakV*Math.sqrt(v.dutyCycleD));err(v.pAvgW,v.uRmsV**2/v.loadR);
 }else{
   const theta=v.angleDeg*Math.PI/180,h=.6,R=1,L=Math.hypot(R*Math.sin(theta),h+R-R*Math.cos(theta));
   err(v.ropeLengthM,L);err(v.force1,19.6/1.6);err(v.force2,19.6*L/1.6);err(v.netResidualN,0);
 }
  }else{await edit(p,r,d);await surface(p,r,'edit');}
  const ev=r.images.edit.events;r.trusted={pointerDown:ev.filter(e=>e[0]==='d').length,pointerUp:ev.filter(e=>e[0]==='u').length,forms:ev.filter(e=>e[0]==='submit').length};
 }catch(e){reportIssue(r,'direct',e)}
 await open(p,r,d,url,true);
 try{
   await projector(p);await p.setViewportSize({width:1024,height:571});await nextFrame(p);await surface(p,r,'small');
   if(file&&['builder-circuit-mna','wave-vibration-coupling'].includes(model)){
     const sc=p.getByTestId('sf-canvas').locator('xpath=ancestor::section[1]');
     const info=()=>sc.evaluate(e=>[e.scrollTop,e.clientHeight,e.scrollHeight,e.getBoundingClientRect().bottom,e.querySelector('canvas')?.getBoundingClientRect()?.height,(e.querySelector('[data-testid="sf-uplot"]')??e.lastElementChild)?.getBoundingClientRect()?.bottom]);
     const first=await info();r.scroll=[first];A(first[4]>=(model==='builder-circuit-mna'?412:338));
     if(first[2]>first[1]+2){
       const b=await sc.boundingBox();await p.mouse.move(b.x+5,b.y+18);await p.mouse.wheel(0,760);await p.waitForTimeout(200);const down=await info();r.scroll.push(down);
       A(down[0]>0&&down[5]<=down[3]+2);
       await p.mouse.wheel(0,-760);await p.waitForTimeout(200);const up=await info();r.scroll.push(up);A.equal(up[0],0);
     }
   }
   await enter(p).click();await nextFrame(p);await p.waitForTimeout(240);await nextFrame(p);
   await surface(p,r,'show');await exit(p).click();await nextFrame(p);await p.waitForTimeout(230);
   await surface(p,r,'return',false);A(!r.images.return.fullscreen);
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
