import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const base='8b5d04f9b3f71b4a3cf165b593ed1f9b25b16ab4', staged='3f6ef6c5f28a0ec8caa5207ff564e79e1c3939d4';
const model='mech-spring-separation',stock='incline-spring-sep';
const dir=path.resolve('artifacts/v4-m08-incline-story-fixed'),dist=path.resolve('apps/web/dist');
const id=k=>'[data-testid="'+k+'"]';
const f=name=>path.join(dir,name), raw=f('m08-incline-user-download.json'), svg=f('m08-incline-initial.svg'), html=f('m08-incline-real-user-file.html');
const git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim();
const sha=b=>createHash('sha256').update(b).digest('hex');
const near=(a,b,tol,msg)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<tol,msg+': '+a+' vs '+b);
fs.mkdirSync(dir,{recursive:true});
const report={scope:'only stock classroom 30 degree two-block spring, k=40, no duplicate Sol motion',
  source:git('rev-parse','HEAD'),base,stage:staged,run:process.env.GITHUB_RUN_ID,phases:[],holds:[]};
let browser,server,origin;
const save=()=>fs.writeFileSync(f('report.json'),JSON.stringify(report,null,2)+'\n');
const tid=(p,k)=>p.getByTestId(k);
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const cap=async(p,file)=>{
 const b=await p.screenshot({path:f(file),type:'png'});return {file,sha256:sha(b),bytes:b.length};
};
const spec={mass1:1,mass2:2,springK:40,inclineDeg:30,initialComp:1.2,externalForce:0};
const phi=Math.PI/6,G=9.8*Math.sin(phi),Keq=-(3*G)/40,w0=Math.sqrt(40/3),w1=Math.sqrt(40);
const a0=-1.2-Keq,sep=Math.acos(-Keq/a0)/w0,V=-a0*w0*Math.sin(w0*sep),Keq1=-G/40;
const free=u=>{
 const a=w1*u, s1=Keq1*(1-Math.cos(a))+V*Math.sin(a)/w1, s2=V*u-.5*G*u*u;
 return {s1,s2,v1:Keq1*w1*Math.sin(a)+V*Math.cos(a),v2:V-G*u,gap:s2-s1};
};
let lo=.001,hi=lo;
while(free(hi).gap>0&&hi<3){lo=hi;hi+=.001}
assert.ok(hi<3);
for(let i=0;i<70;i++){const m=(lo+hi)/2;if(free(m).gap>0)lo=m;else hi=m;}
const terminal=sep+hi;
report.oracle={parameters:spec,sep,V,terminal,freeTerminal:free(hi),relativeTerminal:free(hi).v2-free(hi).v1,initialE:11.16};
function oracle(s){
 assert.ok(s&&s.inclineDeg===30&&s.initialComp===1.2&&s.externalForce===0);
 let out,N;
 if(s.separated===0){
  const x=Keq+a0*Math.cos(w0*s.t),v=-a0*w0*Math.sin(w0*s.t);
  out={s1:x,s2:x,v1:v,v2:v,gap:0};N=-80*x/3;
  assert.ok(s.t<=sep+1e-9);
 }else{
  out=free(s.t-sep);N=0;
  near(s.separationTime,sep,1e-10,'true release time for k=40');
  near(s.separationS,0,1e-10,'natural length');
  near(s.separationV,V,1e-9,'same release velocities');
  near(s.a2,-G,1e-8,'free m2 signed acceleration');
  near(s.a1,-40*out.s1-G,1e-8,'spring block signed acceleration');
  if(s.terminal){
   near(s.t,terminal,3e-10,'true first recontact event');
   assert.ok(s.v1>0&&s.v2<0&&s.relativeVelocity<-4.6);
   near(s.gap,0,1e-9,'no penetration or rebound');
  }else assert.ok(s.gap>0);
 }
 for(const k of ['s1','s2','v1','v2','gap'])near(s[k],out[k],3e-8,'solver vs independent '+k);
 near(s.normalForceN,N,1e-8,'force positivity then free zero');
 near(s.energy,11.16,1e-8,'actual mechanical energy');
 near(s.externalWork,0,1e-10,'no along-slope external work');
 return out;
}
const read=(p,name='simulation-canvas')=>tid(p,name).evaluate(e=>JSON.parse(e.dataset.springRendered??'null'));
const wait=(p,q,name='simulation-canvas')=>p.waitForFunction(({q,name})=>{
 const a=document.querySelector('[data-testid="'+name+'"]');
 const s=JSON.parse(a?.dataset.springRendered??'null');
 return s&&s.inclineDeg===30&&(q.t===undefined||Math.abs(s.t-q.t)<1e-9)
   &&(q.min===undefined||s.t>=q.min)&&(q.terminal===undefined||s.terminal===q.terminal);
},{q,name});
async function info(p,name='simulation-canvas'){
 const a=await tid(p,name).evaluate(c=>{
  const rect=e=>{const b=e?.getBoundingClientRect();return b&&b.width&&b.height?{left:b.left,top:b.top,right:b.right,bottom:b.bottom,width:b.width,height:b.height}:null;};
  const target=k=>document.querySelector('[data-testid="'+k+'"]');
  const all=['fullscreen-title','fullscreen-formula','fullscreen-controls','story-hud','right-control-panel','floating-scope-dock','sf-parameter-panel'];
  const formulas=target('fullscreen-formula')??target('formula-card')??document.querySelector('[data-testid=sf-spring-readouts]');
  return {s:JSON.parse(c.dataset.springRendered??'null'),view:JSON.parse(c.dataset.springViewport??'null'),
    autofit:c.dataset.springAutoFit??null,rect:rect(c),outer:[innerWidth,innerHeight,devicePixelRatio],
    boxes:Object.fromEntries(all.map(k=>[k,rect(target(k))])),
    formulaRows:[...(formulas?.querySelectorAll('.pf-katex-row')??[])].map(x=>({rect:rect(x),client:x.clientWidth,scroll:x.scrollWidth,
      text:[...x.querySelectorAll('annotation')].map(y=>y.textContent)})),
    formulaSummary:formulas?.innerText?.slice(0,2200)??''};
 });
 if(a.view&&a.rect){
  const v=a.view,b=a.rect,ppm=.24*Math.min(v.width,v.height)*v.scale,x0=b.left+.45*v.width+v.offsetX,y0=b.top+.5*v.height+v.offsetY;
  const point=(s,h)=>[x0+ppm*(s*Math.cos(phi)-h*Math.sin(phi)), y0-ppm*(s*Math.sin(phi)+h*Math.cos(phi))];
  a.projected=[a.s.s1,a.s.s2+.34].map(s=>{
   const poly=[point(s-.17,0),point(s+.17,0),point(s+.17,.24),point(s-.17,.24)];
   const x=poly.map(q=>q[0]),y=poly.map(q=>q[1]);
   const box={left:Math.min(...x),right:Math.max(...x),top:Math.min(...y),bottom:Math.max(...y)};
   const overlap=(b)=>b?Math.max(0,Math.min(box.right,b.right)-Math.max(box.left,b.left))*Math.max(0,Math.min(box.bottom,b.bottom)-Math.max(box.top,b.top)):0;
   return {poly,box,overlapFormulaBBox:overlap(a.boxes['fullscreen-formula']),overlapHudBBox:overlap(a.boxes['story-hud']),
     canvasContainedX:box.left>=a.rect.left&&box.right<=a.rect.right};
  });
 }
 return a;
}
async function phase(name,viewport,fn,offline=false){
 const row={name,viewport,errors:[],outside:[]};report.phases.push(row);
 const ctx=await browser.newContext({viewport,deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',acceptDownloads:true,offline});
 const p=await ctx.newPage();p.setDefaultTimeout(12000);
 p.on('pageerror',e=>row.errors.push(e.message));p.on('request',r=>{const u=r.url();if(/^https?:/.test(u)&&(offline||!u.startsWith(origin+'/')))row.outside.push(u);});
 await p.addInitScript(()=>{
   window.__m08Input=[];
   for(const kind of ['pointerdown','click','change'])document.addEventListener(kind,e=>{
     const hit=e.target.closest('[data-testid],button');
     if(hit&&window.__m08Input.length<120)window.__m08Input.push({kind,hit:hit.getAttribute('data-testid')??hit.innerText,trusted:e.isTrusted});
   },true);
 });
 try{
  await fn(p,row,ctx);
  assert.deepEqual(row.errors,[]);assert.deepEqual(row.outside,[]);
  row.status='WITNESS_RECORDED';
 }catch(e){
  row.status='HOLD';row.error=String(e.stack??e);report.holds.push(name);
  row.failure=await cap(p,name+'-first-stop.png').catch(()=>null);
 }finally{
  row.input=await p.evaluate(()=>window.__m08Input).catch(()=>[]);
  save();await ctx.close();
 }
}
async function select(p){
 await p.goto(origin+'/PhysForge/?model='+model,{waitUntil:'domcontentloaded'});
 await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
 await tid(p,'preset-select').selectOption(stock);await wait(p,{t:0});await settle(p);oracle(await read(p));
}
async function exportClick(p,key,file){
 const [d]=await Promise.all([p.waitForEvent('download'),tid(p,key).click()]);
 await d.saveAs(file);
 const b=fs.readFileSync(file);return {file:path.basename(file),name:d.suggestedFilename(),sha256:sha(b),bytes:b.length};
}
async function realPrintAndJson(p,r,ctx){
 await select(p);
 if(await tid(p,'btn-export-studio').isVisible())await tid(p,'btn-export-studio').click();
 else{await tid(p,'btn-tools-menu').click();await tid(p,'btn-export-studio-menu').click();}
 await tid(p,'tab-export-media').click();
 await tid(p,'btn-export-preset-json').waitFor({state:'visible'});
 r.userJSON=await exportClick(p,'btn-export-preset-json',raw);
 save();
 let d=JSON.parse(fs.readFileSync(raw,'utf8'));assert.equal(d.modelId,model);
 for(const [k,v] of Object.entries(spec))assert.equal(d.params[k],v,k+' correct selected stock');
 r.scene=d;
 await tid(p,'tab-export-svg').click();
 await tid(p,'svg-preview-box').locator('svg').first().waitFor({state:'visible'});
 r.svg=await exportClick(p,'btn-download-svg',svg);
 const txt=fs.readFileSync(svg,'utf8');assert.match(txt,/<svg[^>]*viewBox="0 0 960 540"/);assert.ok(!/\b(?:NaN|Infinity)\b/.test(txt));
 const svgpage=await ctx.newPage();
 try{
  await svgpage.setViewportSize({width:960,height:540});
  await svgpage.goto(pathToFileURL(svg).href,{waitUntil:'load'});await settle(svgpage);
  r.svgOriginal=await cap(svgpage,'01-incline-real-print-960x540.png');
  r.svgGeometry=await svgpage.evaluate(()=>{
   const el=document.querySelector('svg');const els=[...el.children],attr=(n,k)=>+n.getAttribute(k);
   const texts=els.filter(x=>x.localName==='text').map(x=>{const b=x.getBBox();return {label:x.textContent,x:b.x,y:b.y,w:b.width,h:b.height,anchor:[attr(x,'x'),attr(x,'y')],font:attr(x,'font-size')};});
   const polygons=els.filter(x=>x.localName==='polygon').map(x=>x.getAttribute('points').trim().split(/\s+/).map(s=>s.split(',').map(Number)));
   const forces=els.filter(x=>x.localName==='line'&&x.hasAttribute('marker-end')).map(x=>['x1','y1','x2','y2'].map(k=>attr(x,k)));
   const deg=polygons.map(([a,b])=>Math.atan2(b[1]-a[1],b[0]-a[0])*180/Math.PI);
   return {size:[innerWidth,innerHeight,devicePixelRatio],texts,polygons,forces,deg};
  });
  assert.equal(r.svgGeometry.deg.length,2);
  for(const deg of r.svgGeometry.deg)near(deg,-30,.025,'actual tilted printed box');
 }finally{await svgpage.close();}
}
async function compactStory(p,r){
 await select(p);
 if(!(await tid(p,'btn-fullscreen-speech').isVisible()))await tid(p,'btn-tools-menu').click();
 await tid(p,'btn-fullscreen-speech').click();
 await tid(p,'btn-toggle-story').click();
 const hud=tid(p,'story-hud');
 const current=hud.getByRole('button',{name:/30°\s*光滑斜面上并排接触双块/});
 await current.click();await wait(p,{t:0});await settle(p);
 assert.equal((await tid(p,'story-progress').innerText()).trim(),'2/6');
 const snaps=[];
 const pick=async(name)=>{
  const z=await info(p);oracle(z.s);z.photo=await cap(p,name+'.png');snaps.push(z);r.snaps=snaps;save();return z;
 };
 await pick('02-story2-1024-contact');
 const play=tid(p,'fullscreen-controls').getByTestId('btn-play-pause');
 await play.click();
 await wait(p,{min:.96,terminal:0});await play.click();await settle(p);
 const mid=await pick('03-story2-1024-free-gap');
 assert.equal(mid.s.separated,1);assert.ok(mid.s.gap>.015&&mid.s.t<terminal);
 await play.click();await wait(p,{terminal:1});await settle(p);
 const last=await pick('04-story2-1024-recontact-stop');
 for(const state of snaps){
  assert.ok(state.projected.every(b=>b.canvasContainedX&&b.overlapFormulaBBox===0&&b.overlapHudBBox===0&&b.box.top>=state.rect.top&&b.box.bottom<=state.rect.bottom),JSON.stringify(state.projected));
  assert.deepEqual(state.view,snaps[0].view,'transparent fixed camera through actual contact/free gap/recontact');
 }
 await p.waitForTimeout(100);assert.deepEqual(await read(p),last.s);
 await tid(p,'btn-toggle-story').click();await hud.waitFor({state:'detached'});
 await tid(p,'btn-exit-fullscreen-speech').click();await settle(p);
 r.return={selected:await tid(p,'preset-select').inputValue(),s:await read(p)};
 assert.deepEqual(r.return.s,last.s,'actual exit holds exact physics');
}
async function realFile(p,r){
 assert.ok(fs.existsSync(raw),'no true exported stock bytes');
 const start=Date.now();
 execFileSync('node',['apps/singlefile-exporter/export.mjs','--preset-file',raw,'--out',html],{encoding:'utf8',stdio:'pipe',timeout:120000});
 const b=fs.readFileSync(html);r.file={name:path.basename(html),sha256:sha(b),bytes:b.length,buildMs:Date.now()-start,inputSha256:sha(fs.readFileSync(raw))};
 await p.goto(pathToFileURL(html).href,{waitUntil:'load'});
 await wait(p,{t:0},'sf-canvas');await settle(p);
 r.initial=await info(p,'sf-canvas');oracle(r.initial.s);
 r.first=await cap(p,'05-incline-file-offline-contact.png');
 const step=p.getByRole('button',{name:'单步',exact:true});await step.click();
 await wait(p,{t:1/60},'sf-canvas');await settle(p);
 r.step=await read(p,'sf-canvas');oracle(r.step);
 await tid(p,'sf-play-pause').click();
 await wait(p,{terminal:1},'sf-canvas');await settle(p);
 r.stop=await info(p,'sf-canvas');oracle(r.stop.s);
 const readouts=tid(p,'sf-spring-readouts');
 r.offlineDOM={t:Number(await readouts.getAttribute('data-sample-time')),text:await readouts.innerText(),
   v1:await tid(p,'sf-spring-v1').innerText(),v2:await tid(p,'sf-spring-v2').innerText(),
   contact:await tid(p,'sf-spring-normalForceN').innerText(),readoutTerminal:(await readouts.innerText()).includes('碰撞前停止')};
 r.last=await cap(p,'06-incline-file-offline-terminal.png');
 near(r.offlineDOM.t,r.stop.s.t,1e-9,'terminal DOM and actual Canvas same time');
 assert.match(r.offlineDOM.v1,/^2\.238 /);assert.match(r.offlineDOM.v2,/^-2\.438 /);
 assert.match(r.offlineDOM.contact,/^0\.000 /);assert.ok(r.offlineDOM.readoutTerminal);
 await step.click();await settle(p);assert.deepEqual(await read(p,'sf-canvas'),r.stop.s,'terminal file step cannot invent later motion');
 await p.getByRole('button',{name:'复位',exact:true}).click();await wait(p,{t:0},'sf-canvas');await settle(p);
 r.restored=await read(p,'sf-canvas');assert.deepEqual(r.restored,r.initial.s);
}
try{
 if(process.env.GITHUB_SHA)assert.equal(git('rev-parse','HEAD'),process.env.GITHUB_SHA);
 assert.equal(git('diff','--name-only','cf41aee47c6cac6ccb0b7513a410bfce1ddb6daf','HEAD','--','simulations/mech-spring-separation'),'');
 const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(x=>{
  const n=path.join(d,x.name);return x.isDirectory()?walk(n):[[path.relative(dist,n),sha(fs.readFileSync(n))]];
 });
 const rows=walk(dist);report.dist={files:rows.length,sha256:sha(JSON.stringify(rows)),indexSha256:sha(fs.readFileSync(path.join(dist,'index.html')))};
 const host=await startDistServer();server=host.server;origin=host.origin;
 browser=await launchBrowser();report.browser=browser.version();save();
 await phase('native-compact-generated-story2',{width:1024,height:576},compactStory);
}catch(e){report.failure=String(e.stack??e);report.holds.push('initialization');}
finally{
 report.status=report.holds.length?'SCOPED_RED_OR_PARTIAL':'WITNESSES_READY_NOT_VISUALLY_SIGNED';
 save();await browser?.close();if(server)await new Promise(r=>server.close(r));
 console.log(JSON.stringify(report.phases.map(q=>({name:q.name,status:q.status,error:q.error}))));
 if(report.holds.length)process.exitCode=1;
}
