import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { launchBrowser,startDistServer } from './visual-audit.mjs';

const base='8b5d04f9b3f71b4a3cf165b593ed1f9b25b16ab4';
const model='mech-spring-separation',stock='incline-spring-sep',horizontal='horizontal-natural-length-sep';
const dir=path.resolve('artifacts/v4-m08-incline-print-r3'),folder='simulations/'+model+'/',dist=path.resolve('apps/web/dist');
const f=k=>path.join(dir,k), hash=b=>createHash('sha256').update(b).digest('hex');
const git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim();
const targets=['m₁','m₂','F弹','F₁₂','F₂₁'];
const seal={before:'3c67695e1fa511841c6333f7f83aaa5d24d9cad0db3cd1199cb5a840a3fa2474',
  horizontal:'6ec9d9bd278097240faa0985d99051fa71cc41a563d782a7d48e53af5ac1018e'};
const report={head:git('rev-parse','HEAD'),run:process.env.GITHUB_RUN_ID,base,rows:[],errors:[],outside:[],baseline:seal};
fs.mkdirSync(dir,{recursive:true});
const save=()=>fs.writeFileSync(f('report.json'),JSON.stringify(report,null,2)+'\n');
const tid=(p,k)=>p.getByTestId(k);
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const pattern=/<text\b[^>]*>(m₁|m₂|F弹|F₁₂|F₂₁)<\/text>/g;
const copy=(old,name,digest)=>{
 const b=fs.readFileSync(old);assert.equal(hash(b),digest);fs.writeFileSync(f(name),b);return b;
};
let browser,server,origin;
const strokes=(x)=>x.replace(pattern,'');
async function svgImage(context,file,phase){
 const p=await context.newPage();
 try{
  await p.setViewportSize({width:960,height:540});
  await p.goto(pathToFileURL(file).href,{waitUntil:'load'});await settle(p);
  const dest=phase+'-native-960x540.png', png=await p.screenshot({path:f(dest)});
  const rows=await p.evaluate(wanted=>{
   const root=document.querySelector('svg'),kids=[...root.children];
   const attr=(e,k)=>+e.getAttribute(k);
   const xy=e=>e.getAttribute('points').trim().split(/\s+/).map(q=>q.split(',').map(Number));
   const labels=kids.filter(e=>e.localName==='text').map(e=>{const b=e.getBBox();return {
    t:e.textContent,left:b.x,top:b.y,right:b.x+b.width,bottom:b.y+b.height,x:attr(e,'x'),y:attr(e,'y'),font:attr(e,'font-size')};
   });
   const polygon=kids.filter(e=>e.localName==='polygon').map(xy);
   const strokes=kids.flatMap(e=>{
    const kind=e.localName, width=attr(e,'stroke-width')||1.5;
    if(kind==='line')return [{a:[attr(e,'x1'),attr(e,'y1')],b:[attr(e,'x2'),attr(e,'y2')],width,mark:e.hasAttribute('marker-end')}];
    if(kind==='polygon'||kind==='polyline'){
     const pts=xy(e),seq=kind==='polygon'?[...pts,pts[0]]:pts;
     return seq.slice(1).map((b,i)=>({a:seq[i],b,width,mark:false}));
    }
    return [];
   });
   const pointDistance=(p,a,b)=>{
    const d=[b[0]-a[0],b[1]-a[1]], denom=d[0]*d[0]+d[1]*d[1];
    const t=denom?Math.max(0,Math.min(1,((p[0]-a[0])*d[0]+(p[1]-a[1])*d[1])/denom)):0;
    return Math.hypot(p[0]-a[0]-t*d[0],p[1]-a[1]-t*d[1]);
   };
   const margin=(box,{a,b,width})=>{
    let lo=0,hi=1;
    for(const [u,v,L,R] of [[a[0],b[0]-a[0],box.left,box.right],[a[1],b[1]-a[1],box.top,box.bottom]]){
     if(Math.abs(v)<1e-12){if(u<L||u>R){lo=2;break;}continue;}
     const f=(L-u)/v,g=(R-u)/v;lo=Math.max(lo,Math.min(f,g));hi=Math.min(hi,Math.max(f,g));
    }
    if(lo<=hi)return -width/2;
    const dist=p=>Math.hypot(Math.max(0,box.left-p[0],p[0]-box.right),Math.max(0,box.top-p[1],p[1]-box.bottom));
    const corners=[[box.left,box.top],[box.left,box.bottom],[box.right,box.top],[box.right,box.bottom]];
    return Math.min(dist(a),dist(b),...corners.map(p=>pointDistance(p,a,b)))-width/2;
   };
   const overlaps=labels.flatMap((a,i)=>labels.slice(i+1).flatMap(b=>{
    const x=Math.min(a.right,b.right)-Math.max(a.left,b.left),y=Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top);
    return x>0&&y>0&&(wanted.includes(a.t)||wanted.includes(b.t))?[{a:a.t,b:b.t,x,y}]:[];
   }));
   const clearance=labels.filter(l=>wanted.includes(l.t)).map(l=>({
    t:l.t, min:Math.min(...strokes.map(d=>margin(l,d))),font:l.font
   }));
   return {labels,polygon,strokes:strokes.filter(x=>x.mark),overlaps,clearance};
  },targets);
  return {file:dest,sha256:hash(png),bytes:png.length,...rows};
 }finally{await p.close();}
}
async function readBack(context,code,phase,terminal=false){
 const p=await context.newPage();
 try{
  p.setDefaultTimeout(14000);
  p.on('pageerror',e=>report.errors.push(e.message));
  p.on('request',r=>{const u=r.url();if(/^https?:/.test(u)&&!u.startsWith(origin+'/'))report.outside.push(u);});
  await p.addInitScript(()=>{window.__nativeInputs=[];document.addEventListener('click',e=>{
   const k=e.target.closest('[data-testid]')?.dataset.testid;if(k)window.__nativeInputs.push([k,e.isTrusted]);
  },true);});
  await p.goto(origin+'/PhysForge/?model='+model,{waitUntil:'domcontentloaded'});
  await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
  await tid(p,'preset-select').selectOption(code);
  await p.waitForFunction(theta=>{
   const data=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.springRendered??'null');
   return data?.t===0&&data?.inclineDeg===theta;
  },code===stock?30:0);
  if(terminal){
   await tid(p,'topbar-transport').getByTestId('btn-play-pause').click();
   await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.springRendered??'null')?.terminal===1);
   await settle(p);
  }
  const state=await tid(p,'simulation-canvas').evaluate(x=>JSON.parse(x.dataset.springRendered));
  if(code===stock&&terminal){
   assert.ok(Math.abs(state.t-1.6095889700459143)<3e-10&&state.normalForceN===0&&state.v1>0&&state.v2<0);
  }else assert.equal(state.t,0);
  if(await tid(p,'btn-export-studio').isVisible())await tid(p,'btn-export-studio').click();
  else{await tid(p,'btn-tools-menu').click();await tid(p,'btn-export-studio-menu').click();}
  await tid(p,'tab-export-svg').click();
  await tid(p,'svg-preview-box').locator('svg').first().waitFor({state:'visible'});
  const [d]=await Promise.all([p.waitForEvent('download'),tid(p,'btn-download-svg').click()]);
  const result=f(phase+'.svg');await d.saveAs(result);
  const b=fs.readFileSync(result);assert.match(b.toString(),/<svg[^>]*viewBox="0 0 960 540"/);
  assert.ok(!/\b(?:NaN|Infinity)\b/.test(b.toString()));
  const clicks=await p.evaluate(()=>window.__nativeInputs);
  assert.ok(clicks.some(r=>r[0]==='btn-download-svg'&&r[1]===true));
  return {state,file:path.basename(result),byte:b.length,sha:hash(b),input:clicks,raw:b};
 }finally{await p.close();}
}
try{
 assert.equal(git('diff','--name-only',base,'HEAD','--','apps','packages',folder+'diagram.ts',folder+'engine.ts',folder+'presets.ts'),'');
 const old=git('show',base+':'+folder+'plugin.ts'),now=git('show','HEAD:'+folder+'plugin.ts');
 const range=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i+1);assert.ok(i>=0&&j>i);return s.slice(i,j);};
 assert.equal(range(now,'  formatFormulas:','  renderCanvas:'),range(old,'  formatFormulas:','  renderCanvas:'));
 assert.equal(now.slice(now.indexOf('  renderCanvas:')),old.slice(old.indexOf('  renderCanvas:')));
 assert.equal(range(now,'function horizontalStockWorksheetLabels','\n}\n\n'),range(old,'function horizontalStockWorksheetLabels','\n}\n\n'));
 const signed=folder+'horizontalStockPrintFormula.test.ts';
 const ht0=git('show',base+':'+signed),ht1=git('show','HEAD:'+signed);
 const negative="  it('keeps all previous bytes",compact="  it('has separate flexible stock";
 assert.ok(ht0.indexOf(negative)>0&&ht1.indexOf(negative)>0&&ht0.indexOf(compact)>0&&ht1.indexOf(compact)>0);
 assert.equal(ht0.slice(0,ht0.indexOf(negative)),ht1.slice(0,ht1.indexOf(negative)));
 assert.equal(ht0.slice(ht0.indexOf(compact)),ht1.slice(ht1.indexOf(compact)));
 report.plugin=git('rev-parse','HEAD:'+folder+'plugin.ts');
 const before=copy('prior-incline/m08-incline-initial.svg','before-incline.svg',seal.before);
 const hori=copy('prior-horizontal/after-stock-horizontal-contact-worksheet.svg','signed-horizontal-baseline.svg',seal.horizontal);
 const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(x=>{
  const n=path.join(d,x.name);return x.isDirectory()?walk(n):[[path.relative(dist,n),hash(fs.readFileSync(n))]];
 });
 const d=walk(dist);report.dist={sha:hash(JSON.stringify(d)),files:d.length,index:hash(fs.readFileSync(path.join(dist,'index.html')))};
 const host=await startDistServer();server=host.server;origin=host.origin;
 browser=await launchBrowser();report.browser=browser.version();
 const context=await browser.newContext({viewport:{width:1280,height:720},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',acceptDownloads:true});
 report.before=await svgImage(context,f('before-incline.svg'),'before-incline');save();
 const a=await readBack(context,stock,'after-incline');
 const a0={...a};delete a0.raw;report.rows.push(a0);
 report.after=await svgImage(context,f('after-incline.svg'),'after-incline');save();
 report.onlyCaptionElements=strokes(before.toString())===strokes(a.raw.toString());save();
 assert.ok(report.onlyCaptionElements,'some physical drawing changed');
 assert.deepEqual(report.before.polygon,report.after.polygon);assert.deepEqual(report.before.strokes,report.after.strokes);
 assert.equal(report.after.clearance.length,5);assert.equal(report.before.clearance.length,5);
 assert.deepEqual(report.after.overlaps,[]);
 assert.ok(report.after.clearance.every(r=>r.min>2),JSON.stringify(report.after.clearance));
 const h=await readBack(context,horizontal,'actual-horizontal-negative');
 const h0={...h};delete h0.raw;report.rows.push(h0);
 report.horizontalByteExact=h.raw.equals(hori);save();
 assert.ok(report.horizontalByteExact);
 const t=await readBack(context,stock,'after-incline-terminal',true);
 const t0={...t};delete t0.raw;report.rows.push(t0);
 report.terminal=await svgImage(context,f('after-incline-terminal.svg'),'after-incline-terminal');save();
 assert.ok(!/#?F₁₂|F₂₁/.test(t.raw.toString()),'no mutual contact arrows in the frozen previously free frame');
 assert.ok(!report.terminal.overlaps.length&&report.terminal.clearance.every(r=>r.min>2),JSON.stringify(report.terminal.clearance));
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.outside,[]);
 report.status='NATIVE_SCOPED_WORKSHEET_NOT_STRICT';
}catch(e){report.status='SCOPED_PRINT_HOLD';report.failure=String(e.stack??e);process.exitCode=1;}
finally{
 save();await browser?.close();if(server)await new Promise(r=>server.close(r));
 console.log(JSON.stringify({status:report.status, failure:report.failure??null, clearance:report.after?.clearance, terminal:report.terminal?.clearance, horizontal:report.horizontalByteExact}));
}
