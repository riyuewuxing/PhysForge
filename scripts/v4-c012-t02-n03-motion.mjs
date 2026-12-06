// Read-only native Canvas paint audit: educational half-life ensemble.
// Independent fixed-seed survival events; no engine or store imports.
import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';import {execFileSync} from 'node:child_process';import {launchBrowser,startDistServer} from './visual-audit.mjs';
const product=process.env.PHYSFORGE_PRODUCT_SHA,root='apps/web/dist',hash=b=>createHash('sha256').update(b).digest('hex'),git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim(),source=git('rev-parse','HEAD');
assert.ok(product);assert.equal(product,source);
const build=JSON.parse(fs.readFileSync(root+'/t02-build-provenance.json'));const walk=dir=>fs.readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{const p=path.join(dir,e.name);return e.isDirectory()?walk(p):e.name==='t02-build-provenance.json'?[]:[[path.relative(root,p),hash(fs.readFileSync(p))]];});assert.equal(build.source,product);assert.equal(build.distSha256,hash(JSON.stringify(walk(root))));assert.equal(build.indexSha256,hash(fs.readFileSync(root+'/index.html')));
const key=process.argv[2],cfg={compact:{width:1024,height:571,dpr:1},phone:{width:390,height:844,dpr:2},projector:{width:1920,height:1080,dpr:1,paper:true}}[key];assert.ok(cfg);
const out=path.resolve('artifacts/c012-t02-n03-motion',key);fs.mkdirSync(out,{recursive:true});
const report={source,product,build,cfg,key,trace:[],images:[],errors:[],external:[],scope:'Real software Chromium Canvas paint, count grid, sample staircase, theoretical curve, pause/reset and formula scroll. No global strict auto-promotion.'};let browser,server,context;
function install(){
 const proto=CanvasRenderingContext2D.prototype,frames=new WeakMap(),paths=new WeakMap(),active=c=>c.canvas.dataset.testid==='simulation-canvas';
 const wrap=(name,observe)=>{const old=proto[name];proto[name]=function(...args){observe(this,args);return old.apply(this,args)}};
 const pt=(c,x,y)=>{const t=c.getTransform();return{x:t.a*x+t.c*y+t.e,y:t.b*x+t.d*y+t.f}};
 wrap('fillRect',(c,[x,y,w,h])=>{
  if(!active(c))return;
  const a=pt(c,x,y),b=pt(c,x+w,y+h);
  if(x===0&&y===0&&Math.abs(b.x-a.x-c.canvas.width)<2&&Math.abs(b.y-a.y-c.canvas.height)<2){frames.set(c.canvas,{alive:0,dead:0,grid:null,curves:[],labels:[]});return}
  const f=frames.get(c.canvas);if(!f)return;
  const color=String(c.fillStyle).toLowerCase(),alive=['#4ade80','#15803d'].includes(color),dead=['#334155','#cbd5e1'].includes(color);
  if((alive||dead)&&Math.abs(b.x-a.x)>0&&Math.abs(b.x-a.x)<30&&Math.abs(b.y-a.y)>0&&Math.abs(b.y-a.y)<30){
   if(alive)f.alive++;else f.dead++;
   const g=f.grid??{left:Infinity,top:Infinity,right:-Infinity,bottom:-Infinity};
   g.left=Math.min(g.left,a.x,b.x);g.top=Math.min(g.top,a.y,b.y);g.right=Math.max(g.right,a.x,b.x);g.bottom=Math.max(g.bottom,a.y,b.y);f.grid=g;
  }
 });
 wrap('beginPath',c=>{if(active(c))paths.set(c,[])});
 for(const op of ['moveTo','lineTo'])wrap(op,(c,[x,y])=>{if(active(c))paths.get(c)?.push(pt(c,x,y))});
 wrap('stroke',c=>{const f=frames.get(c.canvas),p=paths.get(c);if(!active(c)||!f||!p?.length)return;
  const color=String(c.strokeStyle).toLowerCase(),theory=['#f59e0b','#b45309'].includes(color)&&c.getLineDash().length>0,sample=['#38bdf8','#0369a1'].includes(color)&&c.getLineDash().length===0;
  if(theory||sample)f.curves.push({kind:theory?'theory':'sample',points:p.slice()});
 });
 wrap('fillText',(c,[text,x,y])=>{const f=frames.get(c.canvas);if(!active(c)||!f)return;const p=pt(c,x,y),m=c.measureText(String(text)),t=c.getTransform(),size=parseFloat(c.font.match(/[\d.]+px/)?.[0]??'0');
  f.labels.push({text:String(text),x:p.x,y:p.y,w:m.width*Math.abs(t.a),size,align:c.textAlign,ink:{left:p.x-m.actualBoundingBoxLeft*Math.abs(t.a),right:p.x+m.actualBoundingBoxRight*Math.abs(t.a),top:p.y-m.actualBoundingBoxAscent*Math.abs(t.d),bottom:p.y+m.actualBoundingBoxDescent*Math.abs(t.d)}});
 });
 window.__pfHalfPaint=()=>{const c=document.querySelector('[data-testid=simulation-canvas]'),s=JSON.parse(c?.dataset.nuclearRendered??'null'),f=c&&frames.get(c);if(!s||s.mode!=='half-life-mc'||!f)return null;
  const curve=k=>f.curves.filter(x=>x.kind===k).sort((a,b)=>b.points.length-a.points.length)[0]?.points;
  return {s,paint:{alive:f.alive,dead:f.dead,grid:f.grid,expected:curve('theory'),sample:curve('sample'),labels:f.labels},framing:JSON.parse(c.dataset.nuclearFraming??'null'),backing:{width:c.width,height:c.height}};
 };
}
const close=(a,b,tol,label)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=tol,label+': '+JSON.stringify({a,b,tol}));
let z=20261122>>>0;const u=Array.from({length:1600},()=>{z=(z+0x6d2b79f5)>>>0;let a=Math.imul(z^(z>>>15),z|1);a^=a+Math.imul(a^(a>>>7),a|61);return ((a^(a>>>14))>>>0)/4294967296});
const events=u.map(x=>-2*Math.log1p(-Math.min(1-Number.EPSILON,Math.max(Number.EPSILON,x)))/Math.LN2).sort((a,b)=>a-b);
function check(f){
 const {s,paint:p,framing:g,backing}=f;assert.equal(s.mode,'half-life-mc');assert.deepEqual([s.nucleiCountN0,s.halfLifeS,s.seed],[1600,2,20261122]);close(s.t,s.outerTime,1e-8,'host and engine time');
 const count=events.filter(t=>t>s.t).length,decays=1600-count;
 assert.equal(s.remainingCount,count);assert.equal(p.alive,count,'actual green rectangles');assert.equal(p.dead,decays,'actual gray rectangles');
 close(s.expectedRemainingCount,1600*2**(-s.t/2),1e-8,'independent mean');assert.ok(p.grid);
 const q=p.expected,a=p.sample;assert.equal(q.length,121);assert.equal(a.length,s.t===0?1:2*(decays+1)+1,'actual sample event staircase vertex count');
 const maxT=Math.max(8,s.t),x0=q[0].x,y0=q[0].y,width=q.at(-1).x-x0,height=(q.at(-1).y-y0)/(1-2**(-maxT/2));assert.ok(width>50&&height>40);
 const xy=(t,n)=>({x:x0+width*t/maxT,y:y0+height*(1-n/1600)});
 const nearPt=(v,w)=>{close(v.x,w.x,1e-5,'native path x');close(v.y,w.y,1e-5,'native path y')};
 q.forEach((v,i)=>nearPt(v,xy(maxT*i/120,1600*2**(-maxT*i/240))));
 nearPt(a[0],xy(0,1600));
 for(let i=0;i<decays;i++){nearPt(a[2*i+1],xy(events[i],1600-i));nearPt(a[2*i+2],xy(events[i],1599-i))}
 if(s.t>0){nearPt(a.at(-2),xy(s.t,count));nearPt(a.at(-1),xy(s.t,count))}
 const label=p.labels.find(l=>l.text.startsWith('N(t) = '));assert.ok(label?.text.includes(count+'/1600'),'actual count label missing/mismatch');
 for(const name of ['N/N₀','t / s','样本 / 理论（虚线）','绿：未衰变 · 灰：已衰变'])assert.ok(p.labels.some(l=>l.text===name),'missing actual Canvas label '+name);
 const handle=p.labels.find(l=>l.text==='T₁/₂=2.0 s');
 const ticks=p.labels.filter(l=>l.text==='t / s'||(l.y>y0+height&&['0',String(Number((maxT/2).toPrecision(4))),String(Number(maxT.toPrecision(4)))].includes(l.text)));
 assert.ok(handle&&ticks.length>=4,'native handle/tick ink not captured');
 const mark=Math.max(1,Math.min(2.5,g.width/1000,g.height/600));
 assert.ok(handle.size>=Math.round(11*mark)&&handle.size<=Math.round(12*mark),'actual half-life control font does not match responsive mark '+JSON.stringify({size:handle.size,mark}));
 const clearance=Math.min(...ticks.map(t=>Math.max(t.ink.left-handle.ink.right,handle.ink.left-t.ink.right,t.ink.top-handle.ink.bottom,handle.ink.top-t.ink.bottom)));
 assert.ok(clearance>=2,'half-life caption touches time-axis ink: '+JSON.stringify({clearance,handle,ticks}));
 assert.ok(handle.ink.left>=0&&handle.ink.right<=backing.width&&handle.ink.top>=0&&handle.ink.bottom<=backing.height,'handle caption clipped');
 assert.ok(g?.automatic&&g.lane.right-g.lane.left>=160&&g.lane.bottom-g.lane.top>=140,'no effective safe lane');
 const b=g.bounds,l=g.lane;assert.ok(b.left>=l.left-1&&b.right<=l.right+1&&b.top>=l.top-1&&b.bottom<=l.bottom+1,'actual diagram outside lane');
 const sx=backing.width/g.width,sy=backing.height/g.height;for(const r of [p.grid,{left:x0,right:x0+width,top:y0,bottom:y0+height}]){
   assert.ok(r.left>=b.left*sx-2&&r.right<=b.right*sx+2&&r.top>=b.top*sy-2&&r.bottom<=b.bottom*sy+2,'native grid/chart outside projected envelope');
 }
 if(g.width<=500&&g.height>=1.12*g.width){
   assert.ok(p.grid.bottom+8*sy<y0,'portrait grid must be above actual plotted curve');
   assert.ok(width/sx>=100&&(p.grid.right-p.grid.left)/sx>=110,'portrait teaching subjects too small');
   assert.ok((b.bottom-b.top)/(l.bottom-l.top)>=.80,'portrait envelope must use available height');
 }

 return {handleFontPx:handle.size,handleInk:handle.ink,mark,clearance,t:s.t,count,mean:s.expectedRemainingCount,alive:p.alive,dead:p.dead,sampleVertices:a.length,theoryVertices:q.length,maxT,grid:p.grid,graph:{x:x0,y:y0,width,height},framing:g,labels:p.labels.filter(l=>['N/N₀','t / s','样本 / 理论（虚线）','绿：未衰变 · 灰：已衰变'].includes(l.text)||l.text.startsWith('N(t) = '))};
}
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame)});
try{
 browser=await launchBrowser();report.browser=browser.version();const site=await startDistServer();server=site.server;const origin=site.origin;
 context=await browser.newContext({viewport:{width:cfg.width,height:cfg.height},deviceScaleFactor:cfg.dpr,locale:'zh-CN',serviceWorkers:'block'});const page=await context.newPage();page.setDefaultTimeout(18000);
 page.on('pageerror',e=>report.errors.push(e.message));await page.route('**/*',route=>{const url=route.request().url();if(/^https?:/.test(url)&&!url.startsWith(origin+'/')){report.external.push(url);return route.abort()}return route.continue()});
 await page.addInitScript(install);await page.goto(origin+'/PhysForge/?model=modern-nuclear-recoil-decay&preset=half-life-mc-ensemble',{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>window.__pfHalfPaint?.()?.s.t===0);
 if(cfg.paper&&await page.locator('html').getAttribute('data-theme')!=='projector'){await page.getByTestId('btn-tools-menu').click();await page.getByTestId('btn-theme').click();await page.waitForFunction(()=>document.documentElement.dataset.theme==='projector');if(await page.getByTestId('tools-menu').isVisible())await page.getByTestId('btn-tools-menu').click()}
 await page.getByTestId('btn-fullscreen-speech').click();const controls=page.getByTestId('fullscreen-controls'),play=controls.getByTestId('btn-play-pause');await play.waitFor();
 await settle(page);await page.waitForFunction(()=>{const f=window.__pfHalfPaint?.();return f?.framing?.automatic&&f.paint.alive===1600&&f.paint.expected?.length===121&&f.paint.sample?.length===1});
 const read=()=>page.evaluate(()=>window.__pfHalfPaint());const first=await read();report.initial=check(first);
 const screenshot=async(name,state)=>{const file=name+'.png',bytes=await page.screenshot({path:path.join(out,file),animations:'disabled'});report.images.push({file,sha256:hash(bytes),state})};
 await screenshot('fullscreen-initial',report.initial);
 const cv=page.getByTestId('simulation-canvas'),rect=await cv.boundingBox(),px=first.paint.expected[0].x+(first.paint.expected.at(-1).x-first.paint.expected[0].x)/3,py=report.initial.graph.y+report.initial.graph.height*(2.60/1.8);
 await page.mouse.move(rect.x+px/first.backing.width*rect.width,rect.y+py/first.backing.height*rect.height);await settle(page);
 report.hover=check(await read());await screenshot('fullscreen-hover',report.hover);
 await page.mouse.move(1,1);await settle(page);
 // Store each painted frame compactly in the browser; retain original canvas
 // bitmap every 0.5 simulated second, not fabricated or interpolated pictures.
 await page.evaluate(()=>{
   const cv=document.querySelector('[data-testid=simulation-canvas]'),trace={frames:[],pictures:[],next:0,observer:null,invalid:0,errors:[]};
   const capture=()=>{
    try{const f=window.__pfHalfPaint();if(!f?.paint?.expected||!f.paint.sample){trace.invalid++;return}
    if(trace.frames.at(-1)?.s.t===f.s.t)return;
    if(trace.frames.length>=1200)throw Error('trace cap');
    // Retain full actual coordinates for a bounded sample of frames.
    trace.frames.push(f);
    if(f.s.t>=trace.next-1e-9){trace.pictures.push({t:f.s.t,count:f.s.remainingCount,data:cv.toDataURL('image/png')});trace.next+=.5;}
    }catch(e){trace.errors.push(String(e));}
   };
   capture();trace.observer=new MutationObserver(capture);trace.observer.observe(cv,{attributes:true,attributeFilter:['data-nuclear-rendered']});window.__pfHalfMotion=trace;
 });
 await play.click();await page.waitForFunction(()=>window.__pfHalfPaint()?.s.t>=8.25,null,{timeout:40000});
 await play.click();await page.waitForFunction(()=>document.querySelector('[data-testid=fullscreen-controls] [data-testid=btn-play-pause]')?.getAttribute('aria-label')==='运行');
 await settle(page);
 // Process each actual drawn frame in browser-sized chunks to avoid a single
 // oversized Playwright response. Drop raw coordinates only after checking.
 const meta=await page.evaluate(()=>{const t=window.__pfHalfMotion;t.observer.disconnect();return{n:t.frames.length,pics:t.pictures.length,invalid:t.invalid,errors:t.errors}});
 assert.deepEqual(meta.errors,[]);assert.equal(meta.invalid,0);assert.ok(meta.n>=90&&meta.pics>=17);
 for(let i=0;i<meta.n;i+=20){const block=await page.evaluate(({i,n})=>window.__pfHalfMotion.frames.slice(i,i+n),{i,n:20});for(const f of block){const row=check(f),last=report.trace.at(-1);if(last){assert.ok(row.t>last.t&&row.count<=last.count);assert.ok(row.t-last.t<.5,'missing long interval of actual native motion')}report.trace.push(row)}}
 for(let i=0;i<meta.pics;i++){const v=await page.evaluate(i=>window.__pfHalfMotion.pictures[i],i);const b=Buffer.from(v.data.split(',')[1],'base64'),file='canvas-'+String(i).padStart(2,'0')+'.png';fs.writeFileSync(path.join(out,file),b);report.images.push({file,sha256:hash(b),t:v.t,count:v.count});}
 await page.evaluate(()=>{delete window.__pfHalfMotion});
 const final=await read();report.final=check(final);assert.equal(report.trace.at(-1).t,final.s.t);assert.ok(final.s.t>=8.25&&report.final.maxT>8);
 await page.waitForTimeout(200);assert.deepEqual((await read()).s,final.s);
 await screenshot('fullscreen-paused',report.final);
 const formula=page.getByTestId('fullscreen-formula');const metrics=await formula.evaluate(e=>({height:e.clientHeight,content:e.scrollHeight,width:e.clientWidth,scrollWidth:e.scrollWidth,top:e.scrollTop}));
 assert.ok(metrics.scrollWidth<=metrics.width+1,'formula horizontal clipping');
 if(metrics.content>metrics.height+1){await formula.hover();await page.mouse.wheel(0,Math.ceil(metrics.content));await page.waitForFunction(()=>{const e=document.querySelector('[data-testid=fullscreen-formula]');return e.scrollTop>=e.scrollHeight-e.clientHeight-3});assert.deepEqual((await read()).s,final.s);await screenshot('formula-tail',report.final);await page.mouse.wheel(0,-Math.ceil(metrics.content));await page.waitForFunction(()=>document.querySelector('[data-testid=fullscreen-formula]')?.scrollTop<=1)}
 report.formula=metrics;
 await page.getByTestId('btn-exit-fullscreen-speech').click();const top=page.getByTestId('topbar');await top.getByTestId('btn-play-pause').waitFor();await settle(page);
 assert.deepEqual((await read()).s,final.s);await top.getByTestId('btn-reset').click();await page.waitForFunction(()=>window.__pfHalfPaint()?.s.t===0);await settle(page);report.reset=check(await read());assert.equal(report.reset.count,1600);await screenshot('studio-reset',report.reset);
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.external,[]);report.status='SCOPED_NATIVE_MOTION_PASS';
}catch(e){report.errors.push(String(e.stack??e));report.status='HOLD'}finally{if(context)await context.close();if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));console.log(JSON.stringify({key,status:report.status,frames:report.trace.length,images:report.images.length,errors:report.errors}));if(report.status!=='SCOPED_NATIVE_MOTION_PASS')process.exitCode=1}
