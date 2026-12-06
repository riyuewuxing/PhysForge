// PF-V4-FIXED-P05-C01-20261206. Standalone rolling presets only; no mixed scope.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';

const model='comp-rigid-rolling-slip', caseIds=['solid-sphere-slip-to-roll','bowling-backspin-return','four-rigid-bodies-incline-race'];
const base='453365a4279b215a0aac2802737f8b9ba1d49522';
const baseTree='c2bab72df4534813d8b895f149c7de039f3c5151';
const branch='assist/v4-fixed-20261206-p05-c01';
const shard=process.argv[2];
assert.ok(['motion','views','native'].includes(shard));
const out=path.resolve('artifacts/p05-c01',shard), dist=path.resolve('apps/web/dist');
const file=n=>path.join(out,n), hash=x=>createHash('sha256').update(x).digest('hex');
const git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim();
const head=git('rev-parse','HEAD'), product=process.env.GITHUB_SHA;
fs.mkdirSync(out,{recursive:true});
const report={task:'PF-V4-FIXED-P05-C01-20261206',branch,base,shard,model,product,head,run:process.env.GITHUB_RUN_ID,status:'INCOMPLETE',errors:[],rows:[]};
const save=()=>fs.writeFileSync(file('report.json'),JSON.stringify(report,null,2)+'\n');
const eq=(a,b,eps,detail)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=eps,detail+': '+a+' != '+b);
const prereq=()=>{
 assert.equal(product,head,'browser proof must use the exact GitHub source commit');
 assert.equal(process.env.GITHUB_REF,'refs/heads/'+branch);
 assert.equal(git('merge-base',base,head),base,'task branch must retain the exact assigned base');
 assert.equal(git('rev-parse',base+'^{tree}'),baseTree);
 const diff=git('diff','--name-only',base,head).split('\n').filter(Boolean);
 const only=[
  'simulations/comp-rigid-rolling-slip/geometry.ts',
  'simulations/comp-rigid-rolling-slip/plugin.ts',
  'simulations/comp-rigid-rolling-slip/geometry.test.ts',
  'scripts/requalification-fixed-p05-c01.mjs',
  '.github/workflows/v4-fixed-p05-c01.yml',
  'docs/ui-reference-replica/fixed-luna-20261206/P05-C01-state.json',
  'docs/ui-reference-replica/fixed-luna-20261206/P05-C01-handoff.md'
 ];
 assert.ok(diff.length>0&&diff.every(p=>only.includes(p)),'scope escaped P05-C01: '+JSON.stringify(diff));
 assert.ok(['simulations/comp-rigid-rolling-slip/geometry.ts','simulations/comp-rigid-rolling-slip/plugin.ts','simulations/comp-rigid-rolling-slip/geometry.test.ts'].every(p=>diff.includes(p)));
 const walk=dir=>fs.readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
  const n=path.join(dir,e.name);if(e.isDirectory())return walk(n);
  assert.ok(e.isFile());return [[path.relative(dist,n),hash(fs.readFileSync(n))]];
 });
 const entries=walk(dist);
 assert.ok(entries.length>0&&fs.existsSync(path.join(dist,'index.html')));
 const build={sourceSha:head,sourceTree:git('rev-parse','HEAD^{tree}'),files:entries.length,
  manifestSha:hash(JSON.stringify(entries)),indexSha:hash(fs.readFileSync(path.join(dist,'index.html')))};
 report.build=build;
 fs.writeFileSync(file('build-manifest.json'),JSON.stringify({sourceSha:head,...build,entries},null,2)+'\n');
 report.scopeDelta=diff;
};
let server,browser,origin;
async function serve(){
 const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.woff2':'font/woff2','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.wasm':'application/wasm','.ttf':'font/ttf'};
 server=http.createServer((req,res)=>{
  const u=new URL(req.url,'http://127.0.0.1');let route;
  if(u.pathname==='/PhysForge/'&&u.searchParams.get('model')===model&&caseIds.includes(u.searchParams.get('preset')))route='index.html';
  else if(u.pathname.startsWith('/PhysForge/')&&!u.pathname.includes('%')&&!u.pathname.includes('..'))route=u.pathname.slice('/PhysForge/'.length);
  const n=route?path.resolve(dist,route):null;
  if(!n||!n.startsWith(dist+path.sep)||!fs.existsSync(n)||!fs.statSync(n).isFile()||(n.endsWith('.html')&&route!=='index.html')){
   res.writeHead(404);res.end();return;
  }
  res.setHeader('Content-Type',mime[path.extname(n)]??'application/octet-stream');
  fs.createReadStream(n).pipe(res);
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));origin='http://127.0.0.1:'+server.address().port;
}
const windows={
 hd:[1920,1080,1,'chalkboard'], compact:[1024,571,1,'chalkboard'],
 small:[1280,720,1,'chalkboard'], large:[2560,1440,1,'chalkboard'],
 uhd:[3840,2160,1,'chalkboard'], phone:[390,844,2,'chalkboard'],paper:[1920,1080,1,'projector']
};
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const vis=(p,id)=>p.locator('[data-testid="'+id+'"]:visible');
const read=(p,offline=false)=>p.getByTestId(offline?'sf-canvas':'simulation-canvas').evaluate(c=>JSON.parse(c.dataset.rigidRollingRendered||'null'));
const when=(p,t,offline=false)=>p.waitForFunction(([t,offline])=>{
 const c=document.querySelector('[data-testid="'+(offline?'sf-canvas':'simulation-canvas')+'"]');
 return Number(JSON.parse(c?.dataset.rigidRollingRendered||'null')?.t)>=t;
 },[t,offline],{timeout:15000});
const noReq=(p,row,off)=>{row.errors=[];row.external=[];p.on('pageerror',e=>row.errors.push(e.message));p.on('request',r=>{if(/^https?:/.test(r.url())&&(off||!r.url().startsWith(origin+'/')))row.external.push(new URL(r.url()).origin)});};
async function context(tag,row,offline=false,video=false){
 const [width,height,deviceScaleFactor,theme]=windows[tag];
 const opts={viewport:{width,height},deviceScaleFactor,offline,locale:'zh-CN',serviceWorkers:'block',acceptDownloads:true};
 if(video)opts.recordVideo={dir:file('video-raw'),size:{width:1280,height:720}};
 const c=await browser.newContext(opts),p=await c.newPage();
 p.setDefaultTimeout(8000);row.env={width,height,deviceScaleFactor,theme,offline};row.photos=[];row.diagnostics=[];noReq(p,row,offline);
 await p.addInitScript(()=>{
  window.pfRollingInk=[];window.pfRollingArcs=[];
  const proto=CanvasRenderingContext2D.prototype, fill=proto.fillText, background=proto.fillRect, arc=proto.arc;
  const isTarget=ctx=>['simulation-canvas','sf-canvas'].includes(ctx?.canvas?.dataset?.testid);
  proto.fillRect=function(x,y,w,h){
    if(isTarget(this)&&x===0&&y===0&&w>0&&h>0){
      const xform=this.getTransform();
      if(Math.abs(w*xform.a-this.canvas.width)<=2&&Math.abs(h*xform.d-this.canvas.height)<=2){
        window.pfRollingInk=[];window.pfRollingArcs=[];
      }
    }
    return background.apply(this,arguments);
  };
  proto.fillText=function(value,x,y){
    if(isTarget(this)&&window.pfRollingInk?.length<70){
      const m=this.measureText(value);window.pfRollingInk.push({text:String(value),font:this.font,ink:[x-m.actualBoundingBoxLeft,y-m.actualBoundingBoxAscent,x+m.actualBoundingBoxRight,y+m.actualBoundingBoxDescent]});
    }
    return fill.apply(this,arguments);
  };
  proto.arc=function(x,y,r){
    if(isTarget(this)&&window.pfRollingArcs?.length<90){
      const m=this.getTransform(),dpr=window.devicePixelRatio||1;
      window.pfRollingArcs.push({x:(m.a*x+m.c*y+m.e)/dpr,y:(m.b*x+m.d*y+m.f)/dpr,r:r*Math.hypot(m.a,m.b)/dpr});
    }
    return arc.apply(this,arguments);
  };
 });
 return {c,p,video:p.video()};
}
async function shot(p,row,name,locator=null){
 const n=row.key+'-'+name+'.png', bytes=await (locator??p).screenshot({path:file(n),animations:'disabled',timeout:16000});
 assert.equal(bytes.subarray(1,4).toString(),'PNG');
 const dims=[bytes.readUInt32BE(16),bytes.readUInt32BE(20)];
 if(!locator)assert.deepEqual(dims,[row.env.width*row.env.deviceScaleFactor,row.env.height*row.env.deviceScaleFactor]);
 row.photos.push({name:n,sha256:hash(bytes),dims});
}
async function online(p,id,row){
 assert.ok(caseIds.includes(id));
 await p.goto(origin+'/PhysForge/?model='+model+'&preset='+id,{waitUntil:'domcontentloaded',timeout:16000});
 await p.waitForFunction(id=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===id,model);
 await when(p,0);
 let select=p.getByTestId('preset-select');
 if(!await select.isVisible()){await p.getByTestId('btn-tools-menu').click();await p.getByTestId('btn-tools-parameter-panel').click();}
 await select.waitFor({state:'visible'});
 // Do not rely on a home/default or the page's catalog. Verify exact direct-entry preset.
 assert.equal(await select.inputValue(),id);
 if(row.env.width<900)await p.getByTestId('btn-close-parameter-panel').click();
 if(await p.getByTestId('tools-menu').isVisible())await p.getByTestId('btn-tools-menu').click();
 if(await p.locator('html').getAttribute('data-theme')!==row.env.theme){
  await p.getByTestId('btn-tools-menu').click();await p.getByTestId('btn-theme').click();
  await p.waitForFunction(x=>document.documentElement.dataset.theme===x,row.env.theme);
  if(await p.getByTestId('tools-menu').isVisible())await p.getByTestId('btn-tools-menu').click();
 }
 await settle(p);
 const s=await read(p);
 assert.equal(s.t,0);assert.equal(s.scenario,id===caseIds[2]?'incline-race':'flat-bowling-slip');
 return s;
}
async function geometry(p,row,key,full){
 const g=await p.getByTestId('simulation-canvas').evaluate((cv,full)=>{
  const box=e=>{const b=e.getBoundingClientRect();return [b.left,b.top,b.right,b.bottom]};
  const view=document.querySelector(full?'[data-testid="fullscreen-formula"]':'[data-testid="right-control-panel"]');
  const title=document.querySelector('[data-testid="fullscreen-title"]')?.firstElementChild;
  const math=view?[...view.querySelectorAll('.katex')].map(k=>({tex:k.querySelector('annotation')?.textContent,ink:k.querySelector('.katex-html')?.textContent})):null;
  const tail=view?[...view.querySelectorAll('.katex')].at(-1):null;
  let formulaTail=null;
  if(tail){
   const ancestors=[];for(let e=tail.parentElement;e&&e!==view.parentElement;e=e.parentElement){
    const style=getComputedStyle(e);if(/scroll|auto/.test(style.overflowY))ancestors.push([e,e.scrollTop,e.scrollLeft]);
   }
   tail.scrollIntoView({block:'nearest',inline:'nearest'});
   const ink=box(tail.querySelector('.katex-html')??tail);formulaTail={ink,scrollers:ancestors.map(([e,old])=>({before:old,after:e.scrollTop,box:box(e),scrollHeight:e.scrollHeight,height:e.clientHeight}))};
   for(const [e,top,left] of ancestors){e.scrollTop=top;e.scrollLeft=left;}
  }
  return {bounds:box(cv),canvasCss:[cv.clientWidth,cv.clientHeight],backing:[cv.width,cv.height],math,mathError:view?.querySelectorAll('.katex-error').length??null,
   formulaTail,title:title?{text:title.textContent,ink:title.scrollWidth,width:title.clientWidth}:null,ink:window.pfRollingInk??[],arcs:window.pfRollingArcs??[]};
 },full);
 const s=await read(p);
 assert.ok(g.backing.every(x=>x>0)&&g.canvasCss.every(x=>x>0)&&s?.bodies?.length>=1);
 assert.ok(g.ink.length>=1,'teaching glyphs were not painted');
 const outside=g.ink.filter(v=>v.ink[0]<-1||v.ink[1]<-1||v.ink[2]>g.canvasCss[0]+1||v.ink[3]>g.canvasCss[1]+1);
 assert.deepEqual(outside,[],'model-owned canvas text left its native bounds: '+JSON.stringify(outside.map(v=>({text:v.text,font:v.font,ink:v.ink}))));
 if(s.scenario==='incline-race'){
  const card=g.ink.filter(v=>['实心球','实心圆柱','空心薄球壳','薄圆环'].includes(v.text)||/^(c=|s=|a=)/.test(v.text));
  assert.equal(card.length,16,'all four race lanes need four actual label/readout glyphs');
  const overlaps=[];
  for(let i=0;i<card.length;i++)for(let j=i+1;j<card.length;j++){
   const a=card[i].ink,b=card[j].ink,iw=Math.min(a[2],b[2])-Math.max(a[0],b[0]),ih=Math.min(a[3],b[3])-Math.max(a[1],b[1]);
   if(iw>.5&&ih>.5)overlaps.push({a:card[i].text,b:card[j].text,overlap:[iw,ih]});
  }
  assert.deepEqual(overlaps,[],'four-race glyph boxes physically overlap: '+JSON.stringify(overlaps));
  const bodyArcs=g.arcs.slice().sort((a,b)=>b.r-a.r).slice(0,4);
  assert.equal(bodyArcs.length,4,'four actual body glyph arcs were not observed');
  assert.ok(bodyArcs.every(a=>a.r>=8&&a.x-a.r>=-1&&a.y-a.r>=-1&&a.x+a.r<=g.canvasCss[0]+1&&a.y+a.r<=g.canvasCss[1]+1),
   'race body icon too small or cropped: '+JSON.stringify(bodyArcs));
  row.raceGlyphAudit={cardGlyphs:card.map(v=>({text:v.text,font:v.font,ink:v.ink})),bodyArcs,canvasCss:g.canvasCss,overlaps};
 }
 if(full){assert.ok(g.math?.some(m=>m.tex&&m.ink),'native KaTeX not present');assert.equal(g.mathError,0);}
 if(g.title?.ink>g.title?.width+1)row.diagnostics.push(key+': title '+g.title.ink+' > '+g.title.width);
 if(g.formulaTail){
  const ink=g.formulaTail.ink;
  for(const a of g.formulaTail.scrollers)if(ink[1]<a.box[1]-1||ink[3]>a.box[3]+1)row.diagnostics.push(key+': math tail not fully exposed in scroll container');
 }
 row.geometry??={};row.geometry[key]={...g,state:s};
}
function metrics(id,s){
 assert.ok(Number.isFinite(s.t)&&Number.isFinite(s.x)&&Number.isFinite(s.v)&&Number.isFinite(s.omega));
 if(id===caseIds[2]){
  const coefficients={'solid-sphere':.4,'solid-cylinder':.5,'hollow-sphere':2/3,'thin-ring':1};
  const g=9.8,theta=s.incline*Math.PI/180,sin=Math.sin(theta),c=coefficients[s.shape],acc=g*sin/(1+c);
  assert.equal(s.bodies.length,4);
  assert.ok(s.bodies.every(b=>Number.isFinite(b.center.x)&&Number.isFinite(b.center.y)&&Number.isFinite(b.contact.x)&&Number.isFinite(b.distance)&&Number.isFinite(b.velocity)));
  eq(s.x,.5*acc*s.t*s.t,1e-7,'independent selected-race distance');
  eq(s.v,acc*s.t,1e-7,'independent selected-race speed');
  eq(s.omega,s.v/s.R,1e-8,'v=ωR for the selected race body');
  eq(s.q.u,s.v-s.omega*s.R,1e-8,'signed race contact speed');
  eq(s.q.acceleration,acc,1e-8,'independent selected-race acceleration');
  eq(s.q.f,-c/(1+c)*s.m*g*sin,1e-7,'static-friction direction and magnitude');
  eq(s.energy,s.q.vEnergy+s.q.wEnergy+s.q.pEnergy,1e-7,'race mechanical-energy readout');
  for(const body of s.bodies){
   const bc=coefficients[body.shape],ba=g*sin/(1+bc);
   eq(body.distance,.5*ba*s.t*s.t,1e-7,body.shape+' distance oracle');
   eq(body.velocity,ba*s.t,1e-7,body.shape+' speed oracle');
   eq(body.angle,-body.distance/s.R,1e-7,body.shape+' rolling angle');
   eq(body.radius,Math.min(.30,Math.max(.25,s.R*1.67)),1e-9,body.shape+' schematic glyph radius');
  }
  return;
 }
 const f=s.t, R=.12, c=.4, mass=2, v0=id===caseIds[0]?7:4,w0=id===caseIds[0]?0:-120,mu=id===caseIds[0]?.25:.30,g=9.8,
  u0=v0-R*w0,tC=u0/(mu*g*(1+1/c)),vC=(v0+c*R*w0)/(1+c),xC=v0*tC-.5*mu*g*tC*tC;
 eq(s.v,f<tC?v0-mu*g*f:vC,1e-6,'stock horizontal velocity');
 eq(s.x,f<tC?v0*f-.5*mu*g*f*f:xC+vC*(f-tC),1e-6,'stock horizontal position');
 eq(s.q.u,s.v-R*s.omega,1e-8,'signed relative contact speed');
 eq(s.q.heat,mass*c*(u0*u0-s.q.u*s.q.u)/(2*(1+c)),1e-6,'stock dissipated energy');
 if(f>tC+1e-5){
  assert.equal(s.mode,'pure-rolling');eq(s.q.u,0,1e-7,'pure roll contact speed');eq(s.q.f,0,1e-8,'level-ground traction');
 }
}

const play=p=>vis(p,'btn-play-pause');
async function show(p){await p.getByTestId('btn-fullscreen-speech').click();await p.getByTestId('btn-exit-fullscreen-speech').waitFor();await settle(p);}
async function hold(p){if(await play(p).getAttribute('aria-label')==='暂停')await play(p).click();await settle(p);const a=await read(p);await p.waitForTimeout(140);assert.deepEqual(await read(p),a);return a;}
function same(a,b){for(const k of ['t','x','v','omega','mode','theta','tC','vC'])assert.deepEqual(a[k],b[k],'camera changed rolling state '+k);if(a.scenario==='incline-race'){assert.deepEqual(a.bodies,b.bodies,'race lane geometry/reading changed during a camera or reset operation');assert.deepEqual(a.raceExtent,b.raceExtent);}}
async function audits(id,p,row){
 const s=await online(p,id,row);metrics(id,s);
 await geometry(p,row,'workbench',false);await shot(p,row,'workbench');
 if(shard==='motion'){
  await vis(p,'btn-step').click();await when(p,.001);
  const single=await read(p);assert.ok(single.t>0&&single.t<.06);row.step=single.t;
  await vis(p,'btn-reset').click();await settle(p);same(await read(p),s);
 }
 await show(p);
 await geometry(p,row,'direct',true);await shot(p,row,'direct');
 same(await read(p),s);
 if(shard==='motion'){
  const duration=id===caseIds[0]?1.06:id===caseIds[1]?3.86:2.8;
  await p.evaluate(()=>{
   window.pfTrace=[];
   const f=()=>{const c=document.querySelector('[data-testid="simulation-canvas"]'),d=JSON.parse(c?.dataset.rigidRollingRendered||'null');
    if(d&&d.t>(window.pfTrace.at(-1)?.t??-1))window.pfTrace.push(d);
    if(window.pfTrace.length<450)window.pfRaf=requestAnimationFrame(f);
   };f();
  });
  await play(p).click();await when(p,duration*.38);await shot(p,row,'moving');
  await when(p,duration);
  const end=await hold(p);
  const trace=await p.evaluate(()=>{cancelAnimationFrame(window.pfRaf);return window.pfTrace;});
  assert.ok(trace.length>=Math.max(12,Math.floor(duration*10)),'too few native renders');
  assert.equal(trace[0].t,0);eq(trace.at(-1).t,end.t,1e-9,'paused time is absent from trace');
  for(const r of trace)metrics(id,r);
  const gap=Math.max(...trace.slice(1).map((r,i)=>r.t-trace[i].t));
  assert.ok(gap<.15,'discontinuous model time: '+gap);
  row.trace={count:trace.length,last:end.t,gap,rows:trace};
  if(id!==caseIds[2]){
   assert.ok(trace.some(r=>r.mode==='slipping')&&end.mode==='pure-rolling');
   if(id===caseIds[1])assert.ok(trace.some(r=>r.v<0&&r.x>0)&&end.x<0);
  }
  await geometry(p,row,'direct-late',true);await shot(p,row,'direct-late');
  await p.getByTestId('btn-exit-fullscreen-speech').click();await p.getByTestId('btn-fullscreen-speech').waitFor();await settle(p);
  same(await read(p),end);
  if(id===caseIds[0]){
   const r=await p.getByTestId('simulation-canvas').boundingBox(),z=p.getByTestId('viewport-zoom-badge');
   const initial=await z.innerText();
   await p.mouse.move(r.x+r.width*.39,r.y+r.height*.45);await p.mouse.wheel(0,-180);
   await p.waitForFunction(b=>document.querySelector('[data-testid="viewport-zoom-badge"]')?.textContent!==b,initial);
   const manual=await z.innerText();same(await read(p),end);
   await p.getByTestId('btn-reset-view').click();await settle(p);same(await read(p),end);
   row.view={initial,manual,reset:await z.innerText()};
  }
  await vis(p,'btn-reset').click();await settle(p);same(await read(p),s);
 }else{
  await p.getByTestId('btn-exit-fullscreen-speech').click();await p.getByTestId('btn-fullscreen-speech').waitFor();await settle(p);same(await read(p),s);
 }
 // Only this allowlisted standalone model is loaded. Note availability, not an authored deck assumption.
 row.authoredStory='NOT_APPLICABLE_NO_MODEL_OWNED_DECK';
}
async function dl(p,btn,n){
 const [d]=await Promise.all([p.waitForEvent('download'),p.getByTestId(btn).click()]);
 await d.saveAs(file(n));const b=fs.readFileSync(file(n));assert.ok(b.length>80);return {file:n,sha256:hash(b),size:b.length};
}
async function svgCase(p,id,row){
 const start=await online(p,id,row);await play(p).click();await when(p,id===caseIds[0]?1.02:id===caseIds[1]?2.15:.43);
 const t=await hold(p);metrics(id,t);assert.ok(t.t>0);
 await p.getByTestId('btn-export-studio').click();
 const preview=p.getByTestId('svg-preview-box');await preview.waitFor();
 const svg=await dl(p,'btn-download-svg',row.key+'.svg'),raw=fs.readFileSync(file(svg.file),'utf8');
 assert.match(raw,/<svg[\s>]/);assert.ok(!/NaN|Infinity|<script\b/i.test(raw));
 const structure=await p.evaluate(raw=>{
  const x=new DOMParser().parseFromString(raw,'image/svg+xml');
  return {isSVG:x.documentElement.localName==='svg',circles:x.querySelectorAll('circle').length,paths:x.querySelectorAll('line,path,polyline').length,text:[...x.querySelectorAll('text')].map(x=>x.textContent)};
 },raw);
 assert.ok(structure.isSVG&&structure.paths>3&&structure.circles>=1&&structure.text.length);
 await shot(p,row,'svg-preview',preview);await p.getByTestId('tab-export-media').click();
 const scene=await dl(p,'btn-export-preset-json',row.key+'-scene.json');
 assert.equal(JSON.parse(fs.readFileSync(file(scene.file))).modelId,model);
 await p.getByTestId('btn-close-export-studio').click();same(await read(p),t);
 row.transfer={svg,structure,scene,pausedTime:t.t,initialTime:start.t};
}
async function htmlCase(p,id,row){
 const html=file(id+'.html'),b=fs.readFileSync(html);
 assert.match(b.toString('utf8',0,140),/<!doctype/i);
 row.file={name:path.basename(html),sha256:hash(b),bytes:b.length};
 await p.goto(pathToFileURL(html).href,{waitUntil:'domcontentloaded'});
 assert.equal(await p.getByTestId('singlefile-shell').getAttribute('data-model-id'),model);
 await when(p,0,true);const start=await read(p,true);metrics(id,start);assert.equal(start.t,0);
 const play=p.getByTestId('sf-play-pause');
 await shot(p,row,'initial');await play.click();await when(p,id===caseIds[0]?1.02:id===caseIds[1]?2.15:.43,true);await play.click();await settle(p);
 const end=await read(p,true);metrics(id,end);await p.waitForTimeout(160);same(await read(p,true),end);
 await shot(p,row,'paused');
 await p.getByRole('button',{name:'单步',exact:true}).click();await when(p,end.t+.001,true);
 const step=await read(p,true);assert.ok(step.t-end.t<.06);
 await p.getByRole('button',{name:'复位',exact:true}).click();await settle(p);same(await read(p,true),start);
 row.clock={initial:0,paused:end.t,step:step.t,reset:(await read(p,true)).t};
}
async function rowCase(id,tag,phase){
 const row={key:tag+'-'+id+'-'+phase,case:id,phase,status:'FAIL'};
 report.rows.push(row);
 let ctx;
 try{
  ctx=await context(tag,row,phase==='file',phase==='online'&&shard==='motion'&&id===caseIds[1]);
  if(phase==='online')await audits(id,ctx.p,row);
  else if(phase==='svg')await svgCase(ctx.p,id,row);
  else await htmlCase(ctx.p,id,row);
  assert.deepEqual(row.errors,[]);assert.deepEqual(row.external,[]);
  row.status=row.diagnostics.length?'SCOPED_WITH_OPEN_VISUAL_DIAGNOSTICS':'SCOPED_PASS_NOT_STRICT';
 }catch(e){
  row.error=String(e.stack??e);
  if(ctx)try{await shot(ctx.p,row,'hold');}catch{}
 }finally{
  if(ctx){await ctx.c.close();if(ctx.video)try{
   const n=row.key+'.webm';await ctx.video.saveAs(file(n));
   const b=fs.readFileSync(file(n));assert.equal(b.subarray(0,4).toString('hex'),'1a45dfa3');
   row.video={file:n,sha256:hash(b),bytes:b.length};
  }catch(e){row.status='FAIL';row.videoError=String(e);}}
  console.log('P05C01_ROW '+JSON.stringify({key:row.key,status:row.status,photos:row.photos?.length,frames:row.trace?.count,
   error:row.error?.split('\n').slice(0,5).join('\n'),diagnostics:row.diagnostics,external:row.external,errors:row.errors}));
  save();
 }
}
try{
 prereq();await serve();
 const chrome='/usr/bin/google-chrome';
 browser=await chromium.launch({headless:true,...(fs.existsSync(chrome)?{executablePath:chrome}:{}),args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']});
 report.browser=browser.version();
 if(shard==='motion')for(const id of caseIds)await rowCase(id,'hd','online');
 if(shard==='views')for(const [tag,i] of [['compact',0],['compact',2],['small',1],['large',2],['uhd',0],['uhd',2],['phone',0],['phone',2],['paper',1]])await rowCase(caseIds[i],tag,'online');
 if(shard==='native')for(const id of caseIds){await rowCase(id,'hd','svg');await rowCase(id,'small','file');}
 assert.equal(report.rows.length,{motion:3,views:9,native:6}[shard]);
 assert.ok(report.rows.every(r=>r.status!=='FAIL'),'one or more scoped rows failed');
 report.status=report.rows.some(r=>r.diagnostics.length)?'SCOPED_WITH_OPEN_VISUAL_DIAGNOSTICS':'SCOPED_PASS_NOT_STRICT';
}catch(e){report.errors.push(String(e.stack??e));report.status='FAIL';process.exitCode=1}
finally{
 await browser?.close();if(server)await new Promise(r=>server.close(r));save();
 const files=fs.readdirSync(out,{withFileTypes:true}).filter(x=>x.isFile()&&x.name!=='SHA256SUMS').sort((a,b)=>a.name.localeCompare(b.name));
 fs.writeFileSync(file('SHA256SUMS'),files.map(f=>hash(fs.readFileSync(file(f.name)))+'  '+f.name).join('\n')+'\n');
 console.log('P05C01_SUMMARY '+JSON.stringify({source:head,base,product,run:report.run,shard,status:report.status,rows:report.rows.length,
  failed:report.rows.filter(x=>x.status==='FAIL').map(x=>x.key),details:report.errors.map(x=>x.split('\n').slice(0,7).join('\n')),
  reportSha:hash(fs.readFileSync(file('report.json'))),manifestSha:hash(fs.readFileSync(file('SHA256SUMS')))}));
}
