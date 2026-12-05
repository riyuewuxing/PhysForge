import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const base='9a9ca4ea168411b51c366ca1c49c40ee70361691', staged='40150be06340979d260057ad63b0d2d69785994a';
const model='mech-spring-separation',stock='external-pull-early-sep';
const dir=path.resolve('artifacts/v4-m08-early-pull-worksheet-closure'),dist=path.resolve('apps/web/dist');
const id=k=>'[data-testid="'+k+'"]';
const f=name=>path.join(dir,name), raw=path.resolve('native-early-pull-r1c/m08-early-pull-user-download.json'), html=f('m08-early-pull-real-user-file.html');
const git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim();
const sha=b=>createHash('sha256').update(b).digest('hex');
const near=(a,b,tol,msg)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<tol,msg+': '+a+' vs '+b);
fs.mkdirSync(dir,{recursive:true});
const report={scope:'only the free-state exact stock reference label in the combined product; all motion and formulas reused',
  source:git('rev-parse','HEAD'),base,stage:staged,run:process.env.GITHUB_RUN_ID,reusedNative:[47347270427,15847904046],phases:[],holds:[]};
let browser,server,origin;
const save=()=>fs.writeFileSync(f('report.json'),JSON.stringify(report,null,2)+'\n');
const tid=(p,k)=>p.getByTestId(k);
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const cap=async(p,file)=>{
 const b=await p.screenshot({path:f(file),type:'png'});return {file,sha256:sha(b),bytes:b.length};
};
const spec={mass1:1,mass2:2,springK:30,inclineDeg:0,initialComp:1,externalForce:12};
const phi=0,w0=Math.sqrt(10),w1=Math.sqrt(30),sep=Math.acos(3/7)/w0,V=4,sc=-.2;
const natural=sep+Math.atan(.2*w1/V)/w1;
function free(t){
 const u=t-sep,q=w1*u;
 const s1=-.2*Math.cos(q)+V*Math.sin(q)/w1,s2=sc+V*u+3*u*u;
 return {s1,s2,v1:.2*w1*Math.sin(q)+V*Math.cos(q),v2:V+6*u,gap:s2-s1};
}
report.oracle={parameters:spec,sep,sc,atReleaseSpeed:V,natural,initialE:15,
 proof:'after release, g=.2*((sqrt(30)*u)^2/2-(1-cos(sqrt(30)*u)))+4*(u-sin(sqrt(30)*u)/sqrt(30)), positive for u>0; finite visual witness does not imply stopping'};
function oracle(s){
 assert.ok(s&&s.inclineDeg===0&&s.initialComp===1&&s.externalForce===12);
 let out,N;
 if(!s.separated){
  const x=.4-1.4*Math.cos(w0*s.t),v=1.4*w0*Math.sin(w0*s.t);
  out={s1:x,s2:x,v1:v,v2:v,gap:0};N=-20*x-4;
  assert.ok(s.t<=sep+1e-9);
 }else{
  out=free(s.t);N=0;
  near(s.separationTime,sep,1e-10,'release before natural length');
  near(s.separationS,sc,1e-10,'actual -0.2m compression coordinate');
  near(s.separationV,V,1e-9,'same independent outgoing speeds');
  assert.ok(s.gap>0&&s.t>sep);
 }
 assert.equal(s.terminal,0,'positive pull and outgoing speed give no recontact in stock regime');
 for(const k of ['s1','s2','v1','v2','gap'])near(s[k],out[k],3e-8,'solver vs independent '+k);
 near(s.normalForceN,N,1e-8,'adjacent-block contact force, not the spring force');
 near(s.a1,-30*out.s1-N,1e-8,'signed along-slope acceleration of the spring block');
 near(s.a2,(12+N)/2,1e-8,'signed acceleration of the right pull block');
 near(s.relativeVelocity,out.v2-out.v1,1e-8,'signed gap derivative');
 near(s.energy,.5*out.v1**2+out.v2**2+15*out.s1**2,1e-8,'true mechanical energy');
 near(s.externalWork,12*(out.s2+1),1e-8,'W only from external force');
 near(s.energy-s.externalWork,15,1e-8,'mechanical energy minus work ledger');
 return out;
}
const read=(p,name='simulation-canvas')=>tid(p,name).evaluate(e=>JSON.parse(e.dataset.springRendered??'null'));
const wait=(p,q,name='simulation-canvas')=>p.waitForFunction(({q,name})=>{
 const a=document.querySelector('[data-testid="'+name+'"]');
 const s=JSON.parse(a?.dataset.springRendered??'null');
 return s&&s.inclineDeg===0&&(q.force===undefined||s.externalForce===q.force)&&(q.t===undefined||Math.abs(s.t-q.t)<1e-9)
   &&(q.min===undefined||s.t>=q.min)&&(q.terminal===undefined||s.terminal===q.terminal);
},{q,name});
async function info(p,name='simulation-canvas'){
 const a=await tid(p,name).evaluate(c=>{
  const rect=e=>{const b=e?.getBoundingClientRect();return b&&b.width&&b.height?{left:b.left,top:b.top,right:b.right,bottom:b.bottom,width:b.width,height:b.height}:null;};
  const target=k=>document.querySelector('[data-testid="'+k+'"]');
  const all=['fullscreen-title','fullscreen-formula','fullscreen-controls','story-hud','right-control-panel','floating-scope-dock','sf-parameter-panel'];
  const formulas=target('fullscreen-formula')??target('formula-card')??document.querySelector('[data-testid=sf-spring-readouts]');
  return {s:JSON.parse(c.dataset.springRendered??'null'),view:JSON.parse(c.dataset.springViewport??'null'),ink:window.__springInk??null,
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
   for(const kind of ['keydown','click','pointerdown','pointerup','change'])document.addEventListener(kind,e=>{
     const n=e.target.closest('[data-testid]')?.dataset.testid??e.target.closest('button')?.textContent?.trim();
     if(n&&window.__m08Input.length<260)window.__m08Input.push([kind,n,e.isTrusted,e.key??null]);
   },true);
   const T=CanvasRenderingContext2D.prototype,n={begin:T.beginPath,pt:T.moveTo,line:T.lineTo,fill:T.fill,clear:T.clearRect,bg:T.fillRect,text:T.fillText};
   const tagged=c=>['simulation-canvas','sf-canvas'].includes(c?.dataset?.testid);
   const screen=(s,x,y)=>{const t=s.getTransform(),r=s.canvas.getBoundingClientRect();return {x:(t.a*x+t.c*y+t.e)*r.width/s.canvas.width,y:(t.b*x+t.d*y+t.f)*r.height/s.canvas.height};};
   T.fillRect=function(x,y,w,h){if(tagged(this.canvas)&&x===0&&y===0&&w>=this.canvas.clientWidth-1&&h>=this.canvas.clientHeight-1)window.__springInk={bodies:[],labels:[]};return n.bg.apply(this,arguments);};
   T.clearRect=function(){if(tagged(this.canvas))window.__springInk={bodies:[],labels:[]};return n.clear.apply(this,arguments);};
   T.beginPath=function(){if(tagged(this.canvas))this.__m08Path=[];return n.begin.apply(this,arguments);};
   T.moveTo=function(x,y){if(tagged(this.canvas)&&this.__m08Path)this.__m08Path.push(screen(this,x,y));return n.pt.apply(this,arguments);};
   T.lineTo=function(x,y){if(tagged(this.canvas)&&this.__m08Path)this.__m08Path.push(screen(this,x,y));return n.line.apply(this,arguments);};
   T.fill=function(){
      const ink=window.__springInk, id=(typeof this.fillStyle==='string'?{'#bfdbfe':1,'#fbcfe8':2}[this.fillStyle]:undefined)??{'#38bdf8':1,'#f472b6':2}[this.strokeStyle];
      if(ink&&tagged(this.canvas)&&id&&this.__m08Path?.length===4&&ink.bodies.length<8){
        const pts=this.__m08Path;ink.bodies.push({id,pts,x:Math.min(...pts.map(p=>p.x)),r:Math.max(...pts.map(p=>p.x)),
          y:Math.min(...pts.map(p=>p.y)),b:Math.max(...pts.map(p=>p.y))});
      }
      return n.fill.apply(this,arguments);
   };
   T.fillText=function(t,x,y){
      const ink=window.__springInk;
      if(ink&&tagged(this.canvas)&&ink.labels.length<150){
        const p=screen(this,x,y),b=this.measureText(t);
        ink.labels.push({t:String(t),font:this.font,x:p.x-b.actualBoundingBoxLeft,r:p.x+b.actualBoundingBoxRight,
          y:p.y-b.actualBoundingBoxAscent,b:p.y+b.actualBoundingBoxDescent});
      }
      return n.text.apply(this,arguments);
   };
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
 await tid(p,'preset-select').selectOption(stock);await wait(p,{t:0,force:12});await settle(p);oracle(await read(p));
}
async function exportClick(p,key,file){
 const [d]=await Promise.all([p.waitForEvent('download'),tid(p,key).click()]);
 await d.saveAs(file);
 const b=fs.readFileSync(file);return {file:path.basename(file),name:d.suggestedFilename(),sha256:sha(b),bytes:b.length};
}
async function drawer(p){
 if(await tid(p,'btn-export-studio').isVisible())await tid(p,'btn-export-studio').click();
 else{await tid(p,'btn-tools-menu').click();await tid(p,'btn-export-studio-menu').click();}
}
async function realSVG(p,ctx,file){
 await tid(p,'tab-export-svg').click();
 await tid(p,'svg-preview-box').locator('svg').first().waitFor({state:'visible'});
 const svgPath=f(file+'.svg'), download=await exportClick(p,'btn-download-svg',svgPath);
 const txt=fs.readFileSync(svgPath,'utf8');assert.match(txt,/<svg[^>]*viewBox="0 0 \d+ \d+"/);assert.ok(!/\b(?:NaN|Infinity)\b/.test(txt));
 const pg=await ctx.newPage();
 try{
  const [,w,h]=txt.match(/<svg[^>]*viewBox="0 0 (\d+) (\d+)"/);
  await pg.setViewportSize({width:Number(w),height:Number(h)});
  await pg.goto(pathToFileURL(svgPath).href,{waitUntil:'load'});await settle(pg);
  const original=await cap(pg,file+'-native.png');
  const ink=await pg.evaluate(()=>{
   const el=document.querySelector('svg'),a=(n,k)=>+n.getAttribute(k);
   const texts=[...el.querySelectorAll('text')].map(x=>{const b=x.getBBox();return {label:x.textContent,x:b.x,y:b.y,w:b.width,h:b.height,anchor:[a(x,'x'),a(x,'y')],font:a(x,'font-size')};});
   const polygons=[...el.querySelectorAll('polygon')].map(x=>x.getAttribute('points').trim().split(/\s+/).map(s=>s.split(',').map(Number)));
   const lines=[...el.querySelectorAll('line')].map(x=>({p:['x1','y1','x2','y2'].map(k=>a(x,k)),dash:x.getAttribute('stroke-dasharray'),head:x.hasAttribute('marker-end')}));
   const polylines=[...el.querySelectorAll('polyline')].map(x=>x.getAttribute('points').trim().split(/\s+/).map(s=>s.split(',').map(Number)));
   const deg=polygons.map(([a,b])=>Math.atan2(b[1]-a[1],b[0]-a[0])*180/Math.PI);
   return {size:[innerWidth,innerHeight,devicePixelRatio],texts,polygons,lines,polylines,deg};
  });
  assert.equal(ink.deg.length,2);for(const deg of ink.deg)near(deg,0,.025,'actual horizontal printed box');
  return {download,original,ink};
 }finally{await pg.close();}
}

const prior=()=>JSON.parse(fs.readFileSync('native-early-pull-r1c/report.json','utf8'));
function compareExactSVGGeometry(actual,previous){
 for(const name of ['lines','polylines','polygons','deg'])assert.deepEqual(actual.ink[name],previous.ink[name],name+' is true unchanged SVG geometry');
}
function printedInkClearance(ink,labels){
 const seg=ink.lines.map(l=>[[l.p[0],l.p[1]],[l.p[2],l.p[3]]]);
 for(const q of ink.polylines)for(let j=1;j<q.length;j++)seg.push([q[j-1],q[j]]);
 for(const q of ink.polygons)for(let j=0;j<q.length;j++)seg.push([q[j],q[(j+1)%q.length]]);
 const d=(x,y,r)=>Math.hypot(Math.max(0,r.x-x,x-(r.x+r.w)),Math.max(0,r.y-y,y-(r.y+r.h)));
 return ink.texts.filter(q=>labels.some(l=>q.label.startsWith(l))).map(q=>{
   const g=seg.reduce((g,[a,b])=>{
     const n=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])*4));
     for(let i=0;i<=n;i++)g=Math.min(g,d(a[0]+(b[0]-a[0])*i/n,a[1]+(b[1]-a[1])*i/n,q));
     return g;
   },Infinity);
   const pairs=ink.texts.filter(o=>o!==q).map(o=>{
     const dx=Math.max(0,o.x-(q.x+q.w),q.x-(o.x+o.w));
     const dy=Math.max(0,o.y-(q.y+q.h),q.y-(o.y+o.h));
     return Math.hypot(dx,dy);
   });
   return {label:q.label,geometryMin:g,textMin:Math.min(...pairs)};
 });
}
async function formula(p,r,key,artifact,canvas='simulation-canvas',fullscreen=false){
 const view=await info(p,canvas);oracle(view.s);
 const row=await p.evaluate((fullscreen)=>{
   const host=fullscreen?document.querySelector('[data-testid=fullscreen-formula]'):document.querySelector('[data-formula-id="contact"]');
   const list=[...(host?.querySelectorAll('.pf-katex-row')??[])];
   const n=list.find(x=>[...x.querySelectorAll('annotation')].some(a=>a.textContent.includes('F_N=')&&a.textContent.includes('d=')));
   const a=n?.querySelector('annotation'),b=n?.getBoundingClientRect();
   return n&&a&&b?{ann:a.textContent,client:n.clientWidth,scroll:n.scrollWidth,rect:{x:b.x,y:b.y,w:b.width,h:b.height}}:null;
 },fullscreen);
 assert.ok(row,'actual substituted math row');
 r[key]={view,row,original:await cap(p,artifact)};save();
 assert.ok(row.ann.includes('F_N='+view.s.normalForceN.toFixed(3))&&row.ann.includes('a_1='+view.s.a1.toFixed(3))&&row.ann.includes('a_2='+view.s.a2.toFixed(3))&&row.ann.includes('\\mathrm{m/s^2}'),JSON.stringify(row));
 assert.equal(row.ann.split('\\\\').length,4);
 assert.ok(row.client>0&&row.scroll<=row.client,JSON.stringify(row));
 return view.s;
}
async function printFocal(p,r,ctx){
 await select(p);
 const step=tid(p,'topbar-transport').getByTestId('btn-step');
 for(let i=1;i<=22;i++){await step.press('Enter');await wait(p,{t:i/60});}
 await settle(p);const state=await read(p);oracle(state);assert.ok(state.separated&&state.s1<0&&state.gap>0&&state.normalForceN===0);
 r.state=state;
 const oldFile='prior-m08-early-r2/34-after-actual-free-compressed-worksheet.svg';
 const oldBytes=fs.readFileSync(oldFile,'utf8');
 const previous=JSON.parse(fs.readFileSync('prior-m08-early-r2/report.json','utf8')).phases[0].printCompressed;
 await drawer(p);r.print=await realSVG(p,ctx,'actual-free-worksheet-reference-closure');save();
 compareExactSVGGeometry(r.print,previous);
 const focus='s=0（弹簧原长）';
 const newBytes=fs.readFileSync(f('actual-free-worksheet-reference-closure.svg'),'utf8');
 const line=txt=>txt.split('\n').filter(x=>x.includes('>'+focus+'<'));
 const [before,after]=[line(oldBytes),line(newBytes)];assert.equal(before.length,1);assert.equal(after.length,1);assert.notEqual(after[0],before[0]);
 assert.equal(newBytes.replace(after[0],before[0]),oldBytes,'only the optical coordinates of the existing label may differ');
 r.clear=printedInkClearance(r.print.ink,[focus]);r.oldSvgSha=sha(oldBytes);r.newSvgSha=sha(newBytes);r.referenceLineChange={before,after};save();
 assert.ok(r.clear.length===1&&r.clear[0].geometryMin>5&&r.clear[0].textMin>5,JSON.stringify(r.clear));
}
try{
 const host=await startDistServer();server=host.server;origin=host.origin;
 browser=await launchBrowser();report.browser=browser.version();save();
 await phase('actual-combined-product-worksheet-reference-clearance',{width:1280,height:720},printFocal);
}catch(e){report.failure=String(e.stack??e);report.holds.push('setup');}
finally{report.status=report.holds.length?'HOLD':'ACTUAL_EXACT_LABEL_ONLY_PRINT_FIX';save();await browser?.close();if(server)await new Promise(r=>server.close(r));if(report.holds.length)process.exitCode=1;}
