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
const axes=JSON.parse(read(process.env.KIT+'/rc-visual-axes.json'));
A(host==='pages'&&!file&&/^(?:magnet|size[0-3])$/.test(part));
const iShard=Number(part.at(-1)),bySize=part.startsWith('size');
A.equal(axes.active.length,206);A.equal(new Set(axes.active).size,206);
A.equal(axes.delta.length,41);A.equal(axes.size.length,32);A.equal(axes.rest.length,10);
A(axes.size.every(k=>axes.active.includes(k)));A(axes.delta.every(k=>axes.active.slice(0,191).includes(k)));
const magnetic=axes.active.filter(k=>k.startsWith('em-3d-magnetic-fields/'));A.equal(magnetic.length,9);
const selected=bySize?[...axes.size.filter(k=>magnetic.includes(k)),magnetic.find(k=>k.endsWith('/finite-solenoid-3d'))]:magnetic;
A.equal(selected.length,bySize?2:9);
for(const k of selected){
 A(book.allow[k]);const t=book.allow[k].kind;
 if(axes.rest.includes(k)){A(bySize);A(!axes.active.includes(k));A(['paused-binary','paused-comparison','fixed','event','cart','half','visible','bohr','hall'].includes(t));}
 else A(['whole','classroom-ac','collision'].includes(t));
}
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
// No app model input or time stepping in this composition audit. Passive ten:
 // one new context at its final resolution, zero synthetic input, no theme or mode changes.
const screens=[];
async function capture(p,r,name,mode,cc){
 const {width,height}=p.viewportSize(), passive=axes.rest.includes(r.id);
 // The prior correction used the actual diagram clock on these four keys:
 // three hidden clocks and a visible relation T=2S/v, not a readout.
 const useDiagramClock=["comp-relativity-quantum-tunneling/minkowski-lorentz-twins","modern-photoelectric-compton/photoelectric-sodium-violet","modern-rutherford-bohr/bohr-balmer-ensemble-vs-single","mech-collision-recoil/boat-person-recoil"].includes(r.id);
 const marker=useDiagramClock?route[r.id].marker:null;
 if(useDiagramClock)A(marker);
 const v=await p.evaluate(({marker,passive,gl,cvId,shellId})=>{
   const shell=document.querySelector('[data-testid="'+shellId+'"]'),cv=shell.querySelector('[data-testid="'+cvId+'"]')??shell.querySelector('[data-testid="three-stage-container"] canvas');
   const stage=shell.querySelector('[data-testid="three-stage-container"]');
   const rect=e=>{const r=e.getBoundingClientRect();return [r.x,r.y,r.width,r.height,getComputedStyle(e).fontSize]};
   const seen=e=>e&&e.getBoundingClientRect().width&&e.getBoundingClientRect().height;
   const box=rect(cv),data=(!gl&&cv.dataset.testid===cvId)?window.__pfRead(cv):{area:[...box.slice(0,4),cv.width,cv.height],words:[],hits:[],edge:[],chips:[],chipHits:[],events:[],decor:{},dpr:devicePixelRatio,viewport:[innerWidth,innerHeight],theme:document.documentElement.dataset.theme,fullscreen:!!document.fullscreenElement};
   for(const id of ['topbar','formula-card','left-catalog-rail','right-control-panel','stage-canvas-box','stage-tool-dock','floating-scope-dock','fullscreen-formula','fullscreen-controls','fullscreen-title','three-stage-container','e10-spatial-overlay','e10-frame-caption']){
     const b=shell.querySelector('[data-testid="'+id+'"]');
     if(seen(b))data.decor[id]=rect(b);
   }
   const str=shell.innerText,clock=str.match(/t\s*=\s*([-+]?\d+(?:\.\d+)?)\s*s/i)??str.match(/t\*\s*=\s*([\d.]+)\s*（约化）/)??str.match(/演示时间\s*([\d.]+)\s*s/);
   data.clock=clock?Number(clock[1]):null;
   if(marker){
     data.parsedTextClock=data.clock;
     const state=JSON.parse(cv.dataset[marker]);data.clock=state.outerTime??state.demoTime??state.t;data.clockMarker=marker;
   }
   data.preset=shell.dataset.activePreset;data.model=shell.dataset.modelId;data.math=shell.querySelectorAll('.katex-error').length;
   data.badLayout=[...shell.querySelectorAll('[data-testid="fullscreen-title"],[data-testid="fullscreen-formula"],[data-testid="formula-card"],[data-testid="topbar"]')].filter(e=>seen(e)&&e.scrollWidth-e.clientWidth>2).map(e=>[e.dataset.testid,e.clientWidth,e.scrollWidth]);
   const label=shell.querySelector('[data-testid="fullscreen-title"]');
   if(label&&seen(label)){
     const lines=[...label.children].map(x=>{const r=new Range();r.selectNodeContents(x);return {box:rect(x),ink:r.getBoundingClientRect().width,text:x.innerText,width:x.clientWidth,scroll:x.scrollWidth}});
     const before=getComputedStyle(label,'::before');
     data.title={lines,glow:[before.content,before.left,before.right],width:label.clientWidth,scroll:label.scrollWidth};
   }
   if(gl&&!passive){
     // R11: title scrollWidth includes its intentional soft backing and
     // tells us nothing about readable ink. Also inspect sibling overlays
     // after every real speech/inspector transition in the same tab.
     const pick=shell.querySelector('[data-testid="e10-spatial-overlay"]');
     const obstacles=['e10-focus-legend','three-vector-legend','fullscreen-title','right-control-panel','fullscreen-controls','fullscreen-formula','floating-scope-dock','three-axis-widget'];
     data.picker={visible:!!seen(pick),blocked:[]};
     if(seen(pick)){
       const a=pick.getBoundingClientRect();
       for(const id of obstacles){
         const e=shell.querySelector('[data-testid="'+id+'"]');if(!seen(e))continue;
         const b=e.getBoundingClientRect(),area=Math.max(0,Math.min(a.right,b.right)-Math.max(a.left,b.left))*Math.max(0,Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top));
         if(area>0)data.picker.blocked.push([id,area]);
       }
     }
     if(label&&seen(label)&&shell.dataset.e10CompactHero==='true'){
       const g=document.createElement('canvas');g.width=1;g.height=1;
       const px=g.getContext('2d',{willReadFrequently:true});
       function light(css,base){
         px.fillStyle=base;px.fillRect(0,0,1,1);px.fillStyle=css;px.fillRect(0,0,1,1);
         const a=Array.from(px.getImageData(0,0,1,1).data).slice(0,3).map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);
         return a[0]*.2126+a[1]*.7152+a[2]*.0722;
       }
       function ratio(node,bg) {
         const fg=getComputedStyle(node).color, f=light(fg,'#000'), b=light(bg,'#fff');
         return {fg,bg,ratio:(f+.05)/(b+.05)};
       }
       const plate=getComputedStyle(label,'::before').backgroundColor;
       data.title.darkPlate=[...label.children].map(e=>ratio(e,plate));
       if(data.theme==='projector'){
         const vector=shell.querySelector('[data-testid="three-vector-legend"]');
         const legend=getComputedStyle(vector).backgroundColor;
         data.title.angle=ratio(vector.lastElementChild,legend);
         data.title.arrows=[...vector.querySelectorAll('.pf-view-bearing')].map(e=>ratio(e,legend));
       }
     }
     const t=JSON.parse(stage.dataset.magneticRendered),pr=JSON.parse(stage.dataset.e10ParticleProjection);
     data.pose={t:t.t,point:pr,scale:stage.dataset.e10AutoFit};data.clock=t.t;
   }
   if(passive){
    data.events=window.__a02Passive;
    if(data.model==='builder-composite-em-field')data.clock=Number(cv.dataset.b1Time);
   }
   return data;
 },{marker,passive,gl:r.spatial,cvId,shellId});
 const key=name+'-'+mode;
 const n=r.seq+'-'+key+'.png',bytes=await p.screenshot({path:out+n,timeout:27000});
 v.image=[n,bytes.length,sha(bytes)];screens.push([n,width,height]);
 r.images[key]=v;
 A.equal(v.model+'/'+v.preset,r.id);A.equal(v.dpr,1);A.equal(v.math,0);
 A.equal(bytes.readUInt32BE(16),width);A.equal(bytes.readUInt32BE(20),height);
 A.equal(v.fullscreen,mode==='show');A.equal(v.theme,cc);
 if(r.spatial&&!passive){
  A(v.picker.visible,'picker not on screen');A.deepEqual(v.picker.blocked,[]);
  if(mode==='show'&&r.id.endsWith('/finite-solenoid-3d')){
    A.equal(v.title.darkPlate.length,2);A(v.title.darkPlate.every(x=>x.ratio>=4.5),JSON.stringify(v.title.darkPlate));
    if(cc==='projector'){A(v.title.angle.ratio>=4.5);A.equal(v.title.arrows.length,3);A(v.title.arrows.every(x=>x.ratio>=3));}
  }
 }
 if(v.fullscreen){A(v.title);A(v.title.lines.length>=2);A(v.title.lines.every(t=>t.text&&t.scroll<=t.width+1&&t.ink<=t.width+1));}
 for(const error of v.badLayout){A.equal(error[0],'fullscreen-title');A(v.title?.glow[0]!=='none'&&parseFloat(v.title.glow[2])<0);A(error[2]-error[1]<=1-parseFloat(v.title.glow[2]))}
 if(passive){A.deepEqual(v.events,[]);A.equal(v.clock,0)}
 if(useDiagramClock||v.clock!=null)A.equal(v.clock,0);
 const [x,y,w,h]=v.area;A(x>=-1&&y>=-1&&w>100&&h>75&&x+w<=width+1.1&&y+h<=height+1.1,'stage '+v.area.join());
}
async function begin(p,r,d,width,height){
 const [m,key]=r.id.split('/'),url=origin+originBase+'?model='+m+'&preset='+key;
 if(r.spatial||r.passive){
    await p.goto(url,{waitUntil:'load',timeout:23000});
    const sh=p.locator('[data-testid="app-shell"][data-model-id="'+m+'"][data-active-preset="'+key+'"]');
    await sh.waitFor({state:'visible'});
    await sh.locator('[data-testid="simulation-canvas"]:visible,[data-testid="three-stage-container"] canvas:visible').first().waitFor({timeout:18000});
    if(r.spatial&&!r.passive)await p.waitForFunction(()=>!!document.querySelector('[data-testid="three-stage-container"]')?.dataset.e10ParticleProjection,undefined,{timeout:16000});
 }else await open(p,r,d,url,false);
 await nextFrame(p);await p.waitForTimeout(230);await nextFrame(p);
 const cc=await p.evaluate(()=>document.documentElement.dataset.theme);A.equal(cc,'chalkboard');
 if(r.passive){
   await capture(p,r,'chalkboard','still',cc);
 }else{
   for(const theme of ['chalkboard','projector']){
     if(theme==='projector')await projector(p);
     await capture(p,r,theme,'studio',theme);
     await enter(p).click();await p.waitForFunction(()=>!!document.fullscreenElement);await p.waitForTimeout(270);await nextFrame(p);
     await capture(p,r,theme,'show',theme);
     await exit(p).click();await p.waitForFunction(()=>!document.fullscreenElement);await p.waitForTimeout(230);await nextFrame(p);
   }
 }
}
// The contact boards are a human navigation index only. No down-sampled image can replace the raw PNG or its measured boxes.
async function proof(){
 const p=await browser.newPage();rep.gallery=[];
 for(let start=0;start<screens.length;start+=48){
  const a=screens.slice(start,start+48);
  const bytes=await p.evaluate(async count=>{window.sheet=document.createElement('canvas');sheet.width=1920;sheet.height=Math.ceil(count/8)*149;const c=sheet.getContext('2d');c.fillStyle='#141d29';c.fillRect(0,0,sheet.width,sheet.height);return 0},a.length);
  for(let i=0;i<a.length;i+=4)await p.evaluate(async ({cells,i})=>{
    const c=sheet.getContext('2d');c.imageSmoothingQuality='high';c.font='11px monospace';c.textBaseline='top';c.fillStyle='white';
    for(const [k,[n,b]]of cells.entries()){const img=new Image();img.src=b;await img.decode();const x=(k+i)%8*240,y=Math.floor((k+i)/8)*149;
       const scale=Math.min(238/img.width,135/img.height);c.drawImage(img,x,y,img.width*scale,img.height*scale);c.fillText(n,x,y+135);}
  },{cells:a.slice(i,i+4).map(([n])=>[n,'data:image/png;base64,'+read(out+n).toString('base64')]),i});
  const data=Buffer.from(await p.evaluate(()=>sheet.toDataURL('image/png').split(',')[1]),'base64');
  const n='board-'+String(start/48)+'.png';fs.writeFileSync(out+n,data);rep.gallery.push({n,sha:sha(data),members:a.map(q=>q[0])});save();
 }
 await p.close();
}
try{
 const pairs=selected.flatMap((id,i)=>(bySize?[axes.dims[iShard]]:axes.delta.includes(id)?[axes.small,axes.wide]:[axes.small]).map(([width,height])=>({id,width,height})));
 for(const [i,{id,width,height}]of pairs.entries()){
   const d=route[id],r={id,width,height,seq:String(i).padStart(3,'0'),issues:[],images:{},spatial:id.startsWith('em-3d-magnetic-fields/'),passive:axes.rest.includes(id)};
   rep.rows.push(r);
   const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
   const p=await context.newPage();p.setDefaultTimeout(9500);
   p.on('pageerror',e=>reportIssue(r,'uncaught',e));
   p.on('request',req=>{const s=req.url();if(/^https?:/.test(s)&&!s.startsWith(origin+originBase))reportIssue(r,'network',s.split('?')[0])});
   try{
     await p.addInitScript(observe,cvId);
     if(r.passive)await p.addInitScript(()=>{window.__a02Passive=[];for(const x of ['keydown','pointerdown','wheel','input','submit'])window.addEventListener(x,e=>window.__a02Passive.push(x),true)});
     await begin(p,r,d,width,height);r.finished=true;
   }catch(e){reportIssue(r,'interruption',e);r.finished=false;}
   finally{await context.close();save();console.log(JSON.stringify([r.seq,id,width,r.issues]));}
 }
 await proof();
 A.equal(rep.rows.length,pairs.length);A.equal(screens.length,pairs.length*4);
 A(rep.rows.every(r=>r.finished&&!r.issues.length),'rows not visually signed; raw diagnostics retained');
}finally{save();await browser.close();await new Promise(r=>server.close(r));}
