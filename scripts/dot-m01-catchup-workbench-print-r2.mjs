import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { launchBrowser,startDistServer } from './visual-audit.mjs';

const base='713e915fc14f38c064599f8a90493be2cc160c35',stage='b149f3a2b5317fb2fbdf9b3a6f08ad043622bef7';
const model='mech-kinematics-chase', stock='catchup-acceleration';
const dir=path.resolve('artifacts/v4-m01-catchup-workbench-print-r2'),dist=path.resolve('apps/web/dist');
fs.mkdirSync(dir,{recursive:true});
const f=n=>path.join(dir,n),json=(n,o)=>fs.writeFileSync(f(n),JSON.stringify(o,null,2)+'\n');
const sha=b=>createHash('sha256').update(b).digest('hex');
const git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim();
const before=4,meet=4+4*Math.SQRT2;
const params={scenario:'accelerate-chase',vA0:0,aA:2,reactionTime:0,xB0:16,vB0:8,aB:0};
const report={base,head:git('rev-parse','HEAD'),stage,run:process.env.GITHUB_RUN_ID,stock,model,phases:[],failure:[],
  oracle:{params,equalSpeed:before,meet,atMeet:{x:meet*meet,vA:2*meet,vB:8}},
  policy:'One-dimensional classroom mathematical point masses, no actual collision or real road advice; only last relevant continuation recorded.'};
const save=()=>json('report.json',report);
const tid=(p,k)=>p.getByTestId(k);
const near=(a,b,d,msg)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<d,msg+': '+a+' vs '+b);
const shot=async(p,file)=>{const b=await p.screenshot({path:f(file)});return {file,sha:sha(b),bytes:b.length};};
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const current=(p,k='simulation-canvas')=>tid(p,k).evaluate(x=>JSON.parse(x.dataset.chaseRendered??'null'));
const ready=(p,q,k='simulation-canvas')=>p.waitForFunction(({k,q})=>{
 const o=document.querySelector('[data-testid="'+k+'"]');const s=JSON.parse(o?.dataset.chaseRendered??'null');
 return s&&(q.t===undefined||Math.abs(s.t-q.t)<1e-9)&&(q.min===undefined||s.t>=q.min)&&(q.meet===undefined||s.meetCount===q.meet)
   &&Math.abs(s.aA-2)<1e-9&&Math.abs(s.vB-8)<1e-9;
},{k,q});
function physics(s){
 const t=s.t,xA=t*t,xB=16+8*t,vA=2*t,vB=8,dx=xB-xA,d=Math.abs(dx);
 for(const [k,value] of Object.entries({xA,xB,vA,vB,deltaX:dx,deltaV:vA-vB,gap:d,minGap:t<meet?Math.min(16,dx):0,aA:2,aB:0}))
   near(s[k],value,1e-7,'equation at actual paint '+k);
 assert.equal(s.meetCount,t>=meet-1e-10?1:0);assert.equal(s.coVelocityCount,t>=4-1e-10?1:0);
 assert.equal(s.aStopped,0);assert.equal(s.bStopped,0);
}
async function measuredView(p,k='simulation-canvas'){
 const v=await tid(p,k).evaluate(canvas=>{
  const rect=el=>{const b=el?.getBoundingClientRect();return b&&b.width&&b.height?{left:b.left,top:b.top,right:b.right,bottom:b.bottom,width:b.width,height:b.height}:null;};
  const el=k=>document.querySelector('[data-testid="'+k+'"]');
  const names=['fullscreen-formula','fullscreen-controls','fullscreen-title','story-hud','right-control-panel','floating-scope-dock'];
  const roles=[...(el('fullscreen-formula')??el('formula-card'))?.querySelectorAll('annotation[encoding="application/x-tex"]')??[]].map(a=>a.textContent);
  return {s:JSON.parse(canvas.dataset.chaseRendered??'null'),view:JSON.parse(canvas.dataset.chaseViewport??'null'),auto:canvas.dataset.chaseAutoFit??null,
    canvas:rect(canvas),boxes:Object.fromEntries(names.map(k=>[k,rect(el(k))])),roles,screen:[innerWidth,innerHeight,devicePixelRatio]};
 });
 if(v.view&&v.canvas){
   const a=v.view,c=v.canvas,s=v.s,range=Math.max(104,s.xA,s.xB),lane=range*.085;
   const ppm=.24*Math.min(a.width,a.height)*a.scale;
   const x0=c.left+.45*a.width+a.offsetX,y0=c.top+.5*a.height+a.offsetY;
   const m=Math.max(1,Math.min(3,a.width/1280,a.height/720));
   const w=Math.max(24*m,Math.min(44*m,104*.065*ppm));
   v.cars=[['A',s.xA,lane],['B',s.xB,-lane]].map(([name,x,y])=>{
     const px=x0+x*ppm,py=y0-y*ppm;const overlap=(r)=>r?Math.max(0,Math.min(px+w*.5,r.right)-Math.max(px-w*.5,r.left))*Math.max(0,Math.min(py+w*.21,r.bottom)-Math.max(py-w*.3,r.top)):0;
     return {name,center:[px,py],width:w,formulaOverlap:overlap(v.boxes['fullscreen-formula']),hudOverlap:overlap(v.boxes['story-hud']),
       visibleCenter:px>c.left&&px<c.right&&py>c.top&&py<c.bottom};
   });
 }
 return v;
}
let browser,server,origin;
async function phase(name,viewport,fn,offline=false){
 const r={name,viewport,errors:[],outside:[]};report.phases.push(r);save();
 const ctx=await browser.newContext({viewport,deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',acceptDownloads:true,offline});
 const p=await ctx.newPage();p.setDefaultTimeout(14000);
 p.on('pageerror',e=>r.errors.push(e.message));
 p.on('request',q=>{const u=q.url();if(/^https?:/.test(u)&&(offline||!u.startsWith(origin+'/')))r.outside.push(u);});
 await p.addInitScript(()=>{
  window.__ui=[];
  for(const k of ['pointerdown','click','change'])document.addEventListener(k,e=>{
   const x=e.target.closest('[data-testid],button,select');
   if(x&&window.__ui.length<150)window.__ui.push({k,control:x.getAttribute('data-testid')??x.getAttribute('aria-label')??x.innerText,t:e.isTrusted,value:x.value??null});
  },true);
 });
 try{await fn(p,r,ctx);assert.deepEqual(r.errors,[]);assert.deepEqual(r.outside,[]);r.status='WITNESSES_RECORDED';}
 catch(e){r.error=String(e.stack??e);r.status='HOLD';report.failure.push({phase:name,error:r.error});r.partial=await shot(p,name+'-first-stop.png').catch(()=>null);}
 finally{r.input=await p.evaluate(()=>window.__ui).catch(()=>[]);save();await ctx.close();}
}
async function stockPage(p){
 await p.goto(origin+'/PhysForge/?model='+model,{waitUntil:'domcontentloaded'});
 await p.waitForFunction(n=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===n,model);
 await tid(p,'preset-select').selectOption(stock);await ready(p,{t:0});await settle(p);physics(await current(p));
}
async function openExport(p){
 if(await tid(p,'btn-export-studio').isVisible())await tid(p,'btn-export-studio').click();
 else{await tid(p,'btn-tools-menu').click();await tid(p,'btn-export-studio-menu').click();}
}
async function download(p,k,name){
 const [d]=await Promise.all([p.waitForEvent('download'),tid(p,k).click()]);
 await d.saveAs(f(name));const b=fs.readFileSync(f(name));return {file:name,bytes:b.length,sha:sha(b)};
}
async function svgNative(p,ctx,name){
 await tid(p,'tab-export-svg').click();
 await tid(p,'svg-preview-box').locator('svg').first().waitFor({state:'visible'});
 const q=await download(p,'btn-download-svg',name+'.svg');
 const a=await ctx.newPage();
 try{
  await a.setViewportSize({width:900,height:440});await a.goto(pathToFileURL(f(q.file)).href,{waitUntil:'load'});await settle(a);
  q.image=await shot(a,name+'-native-900x440.png');
  q.text=await a.evaluate(()=>[...document.querySelectorAll('svg > text')].map(el=>{
   const b=el.getBBox();return {value:el.textContent,box:[b.x,b.y,b.width,b.height]};
  }));
  assert.ok(q.text.some(x=>x.value==='A')&&q.text.some(x=>x.value==='B'));
 }finally{await a.close();}
 return q;
}
async function setChannel(p,key,val){
 const q=tid(p,key);
 // The native Stage channel is a true cycling button, not a select.
 assert.equal(await q.evaluate(a=>a.tagName),'BUTTON');
 let seen=await q.getAttribute('data-channel-key');
 for(let j=0;j<13&&seen!==val;j++){
   await q.click();await settle(p);seen=await q.getAttribute('data-channel-key');
 }
 assert.equal(seen,val,'actual pointer-operated chart channel button');
}
const plot=p=>tid(p,'uplot-container').evaluate(x=>{
 const a=x.closest('[data-testid=floating-scope-dock]');return {a:x.dataset.plotChannelA,b:x.dataset.plotChannelB,n:+x.dataset.sampleCount,t:+x.dataset.lastSampleT,units:a.dataset.scopeUnits,
  titles:['a','b'].map(c=>a.querySelector('[data-testid=scope-channel-'+c+']')?.title),ink:!!x.querySelector('.uplot canvas')};
});
async function actualExit(p,ctx,r){
 const frames=[],d=f('actual-workbench-exit-cdp');fs.mkdirSync(d,{recursive:true});const pending=new Set();
 const c=await ctx.newCDPSession(p);
 c.on('Page.screencastFrame',e=>{
  const ack=c.send('Page.screencastFrameAck',{sessionId:e.sessionId}).catch(()=>null);pending.add(ack);ack.finally(()=>pending.delete(ack));
  const b=Buffer.from(e.data,'base64'),file=String(frames.length).padStart(3,'0')+'.jpg';fs.writeFileSync(path.join(d,file),b);
  frames.push({file,sha:sha(b),bytes:b.length,timestamp:e.metadata.timestamp,viewport:[e.metadata.deviceWidth,e.metadata.deviceHeight]});
 });
 try{
  await c.send('Page.startScreencast',{format:'jpeg',quality:72,maxWidth:1280,maxHeight:720,everyNthFrame:2});
  const a=await p.evaluate(()=>new Promise((resolve,reject)=>{
   const out=[];let t=0;const deadline=performance.now()+6000;
   const frame=(ms)=>{
    const el=document.querySelector('[data-testid=simulation-canvas]');
    const s=JSON.parse(el?.dataset.chaseRendered??'null');
    if(s&&s.t>t){out.push({s,wallMs:performance.timeOrigin+ms});t=s.t;}
    if(t>=11.20)resolve(out);
    else if(ms>deadline)reject(Error('true exit range did not advance: '+t));
    else requestAnimationFrame(frame);
   };requestAnimationFrame(frame);
  }));
  r.clipStates={n:a.length,first:a[0]?.s,last:a.at(-1)?.s};
  json('exact-workbench-exit-states.json',a);
  for(const x of a)physics(x.s);
  assert.ok(a.length>=16&&a[0].s.t<meet&&a.at(-1).s.t>11.18);
 }finally{
  await c.send('Page.stopScreencast').catch(()=>{});await Promise.allSettled([...pending]);await c.detach();
  json('exact-workbench-exit-cdp-index.json',frames);
  r.clip={count:frames.length,unique:new Set(frames.map(x=>x.sha)).size,first:frames[0],last:frames.at(-1),
    gaps:frames.length>1?Math.max(...frames.slice(1).map((q,i)=>q.timestamp-frames[i].timestamp)):null};
  save();
 }
 assert.ok(r.clip.unique>=18);
}
async function studioExit(p,r,ctx){
 await stockPage(p);
 await openExport(p);
 r.initialPrint=await svgNative(p,ctx,'01-catchup-new-initial-print');
 const prior=fs.readFileSync('prior-catchup/01-initial-workbench-print.svg');
 assert.equal(sha(prior),'9aca74934b6f049d9c55e234080eb23e8cad98a112552967466f636d96e37c18');
 fs.writeFileSync(f('actual-before-initial-print.svg'),prior);
 const normalized=prior.toString().replaceAll('x_A=','x(A)=').replaceAll('x_B=','x(B)=')
   .replaceAll('v_A</text>','v(A)</text>').replaceAll('v_B</text>','v(B)</text>')
   .replaceAll('|\\Delta x|=','d=');
 r.nativeByteExceptLabels=normalized===fs.readFileSync(f(r.initialPrint.file),'utf8');
 save();assert.ok(r.nativeByteExceptLabels,'no physical SVG ink or geometry changed');
 await tid(p,'btn-close-export-studio').click();await settle(p);
 const expand=tid(p,'btn-expand-oscilloscope');if(await expand.isVisible())await expand.click();
 await setChannel(p,'scope-channel-a','xA');await setChannel(p,'scope-channel-b','xB');
 await tid(p,'topbar-transport').getByLabel('播放倍速',{exact:true}).selectOption('2');
 const play=tid(p,'topbar-transport').getByTestId('btn-play-pause');
 await play.click();await ready(p,{min:9.03});
 await actualExit(p,ctx,r);
 await play.click();await settle(p);
 r.held=await measuredView(p);physics(r.held.s);assert.ok(r.held.s.t>11.18&&r.held.s.t<11.9&&r.held.s.deltaX<-17);
 r.held.photo=await shot(p,'02-real-post-encounter-workbench.png');
 const o=await plot(p);near(o.t,r.held.s.t,1e-8,'held canvas/plot');
 assert.deepEqual([o.a,o.b,o.units,o.ink],['xA','xB','shared',true]);assert.ok(o.n>100);
 const scopes=[o];const follow=async(a,b,units)=>{
  const c=await plot(p);near(c.t,o.t,1e-10,'actual plot retained time');
  assert.deepEqual([c.a,c.b,c.units,c.n,c.ink],[a,b,units,o.n,true]);
  assert.deepEqual(await current(p),r.held.s);scopes.push(c);
 };
 await setChannel(p,'scope-channel-b','vB');await follow('xA','vB','separate');
 r.mixed=await shot(p,'03-real-fixed-state-mixed-scope.png');
 await setChannel(p,'scope-channel-a','vA');await follow('vA','vB','shared');
 await setChannel(p,'scope-channel-b','xB');await follow('vA','xB','separate');
 await setChannel(p,'scope-channel-a','xA');await follow('xA','xB','shared');
 r.scopeSwitches=scopes;save();
 await openExport(p);
 r.pastPrint=await svgNative(p,ctx,'04-post-encounter-real-print');
 const v=r.held.s,t=r.pastPrint.text.map(u=>u.value);
 const markers=['x(A)='+v.xA.toFixed(2)+' m','x(B)='+v.xB.toFixed(2)+' m',
   'd='+Math.abs(v.deltaX).toFixed(2)+' m','v(A)','v(B)'];
 for(const k of markers)assert.ok(t.includes(k),k+' in actual signed-state worksheet');
 assert.ok(!t.some(s=>s.includes('Delta')));
 r.pastPrint.signedState={deltaX:v.deltaX,d:v.gap,neverCollision:!v.aStopped&&!v.bStopped};
}
async function signedBrakeNegative(p,r){
 const expected='a1768fe4344e4967ad4f436b5c4d1be23c968ad4e82d2c8172cf33c98ad50abe';
 const raw=fs.readFileSync('simulations/mech-kinematics-chase/v4-brake-safe-margin-evidence/after-stock-brake-initial-worksheet.svg');
 assert.equal(sha(raw),expected,'verified exact signed preimage');
 await p.goto(origin+'/PhysForge/?model='+model,{waitUntil:'domcontentloaded'});
 await p.waitForFunction(n=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===n,model);
 await tid(p,'preset-select').selectOption('brake-safe-margin');
 await p.waitForFunction(()=>{
  const s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.chaseRendered??'null');
  return s?.t===0&&s.xB===42&&s.vA===20;
 });
 await openExport(p);await tid(p,'tab-export-svg').click();
 await tid(p,'svg-preview-box').locator('svg').first().waitFor({state:'visible'});
 r.real=await download(p,'btn-download-svg','signed-brake-initial-byte-negative.svg');
 r.byteExact=fs.readFileSync(f(r.real.file)).equals(raw);
 assert.ok(r.byteExact&&r.real.sha===expected);
}

try{
 assert.equal(git('rev-parse','HEAD:apps/web/src/components/SimulationStage.tsx'),stage);
 const md='simulations/mech-kinematics-chase/';
 assert.equal(git('diff','--name-only',base,'HEAD','--','apps','packages',md+'engine.ts',md+'presets.ts',md+'PHYSICS_SPEC.md'),'');
 const old=git('show',base+':'+md+'plugin.ts'),now=git('show','HEAD:'+md+'plugin.ts');
 assert.equal(old.slice(old.indexOf('  formatFormulas:')),now.slice(now.indexOf('  formatFormulas:')));
 report.modelBlob=git('rev-parse','HEAD:'+md+'plugin.ts');
 const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(x=>{
  const n=path.join(d,x.name);return x.isDirectory()?walk(n):[[path.relative(dist,n),sha(fs.readFileSync(n))]];
 });
 const list=walk(dist);report.dist={sha:sha(JSON.stringify(list)),files:list.length,index:sha(fs.readFileSync(path.join(dist,'index.html')))};
 const host=await startDistServer();server=host.server;origin=host.origin;
 browser=await launchBrowser();report.browser=browser.version();
 await phase('native-workbench-exit-chart-print',{width:1280,height:720},studioExit);
 await phase('signed-brake-worksheet-negative',{width:1280,height:720},signedBrakeNegative);
}catch(e){report.failure.push({phase:'setup',error:String(e.stack??e)});}
finally{
 report.status=report.failure.length?'SCOPED_RED_OR_PARTIAL':'ACTUAL_PROOFS_PENDING_VISUAL_REVIEW';
 save();await browser?.close();if(server)await new Promise(r=>server.close(r));
 console.log(JSON.stringify(report.phases.map(a=>({name:a.name,status:a.status,error:a.error}))));
 if(report.failure.length)process.exitCode=1;
}
