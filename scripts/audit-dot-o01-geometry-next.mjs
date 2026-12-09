import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';

const out='artifacts/o01-compact-geometry-next',html=path.resolve(out,'wedge-zero.html');
const sha=b=>createHash('sha256').update(b).digest('hex');
const report={source:process.env.GITHUB_SHA,viewport:{width:1024,height:576,dpr:2},preset:'wedge-zero-angle',rows:[],status:'HOLD'};
fs.mkdirSync(out,{recursive:true});
let browser,server;
function instrument(){
 const p=CanvasRenderingContext2D.prototype,fill=p.fillText,clear=p.clearRect,rect=p.fillRect;
 const data=new WeakMap(), graphics=new WeakMap(), paths=new WeakMap();
 const begin=p.beginPath,move=p.moveTo,line=p.lineTo,stroke=p.stroke,image=p.drawImage;
 const isTarget=c=>['simulation-canvas','sf-canvas'].includes(c?.dataset?.testid);
 const point=(t,x,y)=>({x:t.a*x+t.c*y+t.e,y:t.b*x+t.d*y+t.f});
 const push=(c,x)=>{let a=graphics.get(c);if(!a)graphics.set(c,a=[]);a.push(x);if(a.length>1000)a.splice(0,a.length-500)};
 p.beginPath=function(){if(isTarget(this.canvas))paths.set(this,[]);return begin.apply(this,arguments)};
 p.moveTo=function(x,y){if(isTarget(this.canvas)){let a=paths.get(this);if(a)a.push(point(this.getTransform(),x,y))}return move.apply(this,arguments)};
 p.lineTo=function(x,y){if(isTarget(this.canvas)){let a=paths.get(this);if(a)a.push(point(this.getTransform(),x,y))}return line.apply(this,arguments)};
 p.stroke=function(){let a=paths.get(this);if(isTarget(this.canvas)&&a?.length>=2){push(this.canvas,{kind:'stroke',color:String(this.strokeStyle),width:this.lineWidth,points:a.slice()})}return stroke.apply(this,arguments)};
 p.drawImage=function(img,...a){if(isTarget(this.canvas)&&a.length===4){let t=this.getTransform();push(this.canvas,{kind:'image',source:[img.width,img.height],points:[point(t,a[0],a[1]),point(t,a[0]+a[2],a[1]+a[3])]})}return image.call(this,img,...a)};
 p.clearRect=function(x,y,w,h){if(this.canvas && w>=this.canvas.width*.9 && h>=this.canvas.height*.9){data.set(this.canvas,[]);graphics.set(this.canvas,[])}return clear.apply(this,arguments)};
 p.fillRect=function(x,y,w,h){if(this.canvas){const t=this.getTransform();if(x===0&&y===0&&Math.abs(w*t.a)>=this.canvas.width*.9&&Math.abs(h*t.d)>=this.canvas.height*.9){data.set(this.canvas,[]);graphics.set(this.canvas,[])}}return rect.apply(this,arguments)};
 p.fillText=function(text,x,y){
  if(this.canvas?.dataset?.testid==='simulation-canvas'||this.canvas?.dataset?.testid==='sf-canvas'){
   let rows=data.get(this.canvas);if(!rows)data.set(this.canvas,rows=[]);
   const m=this.measureText(String(text)),t=this.getTransform();
   const box={left:x-m.actualBoundingBoxLeft,right:x+m.actualBoundingBoxRight,top:y-m.actualBoundingBoxAscent,bottom:y+m.actualBoundingBoxDescent};
   rows.push({text:String(text),font:this.font,align:this.textAlign,baseline:this.textBaseline,box:{
     left:t.a*box.left+t.c*box.top+t.e,right:t.a*box.right+t.c*box.bottom+t.e,
     top:t.b*box.left+t.d*box.top+t.f,bottom:t.b*box.right+t.d*box.bottom+t.f}});
   if(rows.length>1000)rows.splice(0,rows.length-500);
  }return fill.apply(this,arguments);
 };
 window.__o01Read=()=>{
  const c=document.querySelector('[data-testid="simulation-canvas"],[data-testid="sf-canvas"]');if(!c)return null;
  const q=c.getBoundingClientRect(),sx=q.width/c.width,sy=q.height/c.height;
  const labels=(data.get(c)||[]).map(x=>({...x,box:{left:q.left+x.box.left*sx,right:q.left+x.box.right*sx,top:q.top+x.box.top*sy,bottom:q.top+x.box.bottom*sy}}));
  const chrome=['fullscreen-title','fullscreen-controls','fullscreen-formula'].map(id=>{const e=document.querySelector('[data-testid="'+id+'"]');if(!e||!e.getClientRects().length)return null;return {id,...e.getBoundingClientRect().toJSON()}}).filter(Boolean);
  const primitives=(graphics.get(c)||[]).filter(g=>g.kind==='image'||g.color==='#67e8f9').map(g=>{
    const v=g.points.map(p=>({x:q.left+p.x*sx,y:q.top+p.y*sy}));
    return {kind:g.kind,color:g.color,width:g.width,source:g.source,n:v.length,box:{left:Math.min(...v.map(p=>p.x)),right:Math.max(...v.map(p=>p.x)),top:Math.min(...v.map(p=>p.y)),bottom:Math.max(...v.map(p=>p.y))}};
  });
  return {canvas:q.toJSON(),labels,chrome,primitives,state:JSON.parse(c.dataset.waveOpticsRendered||'null')};
 };
}
const gap=(a,b)=>Math.max(b.left-a.right,a.left-b.right,b.top-a.bottom,a.top-b.bottom);
try{
 assert.match(report.source||'',/^[a-f0-9]{40}$/);
 assert.equal(execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),report.source);
 execFileSync('node',['apps/singlefile-exporter/export.mjs','--model','optics-wave-interference','--preset','wedge-zero-angle','--out',html],{stdio:'inherit',timeout:300000});
 const bytes=fs.readFileSync(html); report.html={bytes:bytes.length,sha256:sha(bytes)};
 const start=await startDistServer();server=start.server; browser=await launchBrowser();report.browser=browser.version();
 for(const host of ['web','file']){
  let page,ctx;const row={host,status:'HOLD',errors:[],shots:[]};report.rows.push(row);
  try{
   ctx=await browser.newContext({viewport:{width:1024,height:576},deviceScaleFactor:2,locale:'zh-CN',serviceWorkers:'block',offline:host==='file'});
   await ctx.addInitScript(instrument);
   await ctx.route('**/*',route=>{let u=new URL(route.request().url());if(/^https?:$/.test(u.protocol)&&(host==='file'||u.origin!==start.origin)){row.errors.push('external '+u.href);return route.abort()}return route.continue()});
   page=await ctx.newPage();page.on('pageerror',e=>row.errors.push(e.message));
   if(host==='web'){
    const u=new URL(start.origin);u.searchParams.set('model','optics-wave-interference');
    await page.goto(u.href,{waitUntil:'networkidle'});await page.waitForFunction(()=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId==='optics-wave-interference');
    await selectPreset(page,'wedge-zero-angle',true);
    await page.getByTestId('btn-fullscreen-speech').click();await page.getByTestId('btn-exit-fullscreen-speech').waitFor();
   }else{
    await page.goto(pathToFileURL(html).href,{waitUntil:'domcontentloaded'});
    await page.getByTestId('singlefile-shell').waitFor();await page.getByTestId('sf-o01-presets').selectOption('wedge-zero-angle');
   }
   const selector=host==='web'?'simulation-canvas':'sf-canvas';
   await page.waitForFunction(id=>{const s=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.waveOpticsRendered||'null');return s?.wedgeAngleDeg===0&&s?.t===0},selector,{timeout:20000});
   await page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame)});
   row.before=await page.evaluate(()=>window.__o01Read());
   const s=row.before.state;assert.equal(s.mode,'thin-film-wedge');assert.equal(s.defectMode,'flat');assert.equal(s.wedgeAngleDeg,0);assert.equal(s.centerIntensity,0);assert.equal(s.outerTime,0);
   const labels=row.before.labels, find=t=>labels.filter(x=>x.text.includes(t)).at(-1);
   row.actualLabels={contact:find('平行接触'),pattern:find('等厚干涉俯视图'),angle:find('α='),axis:find('x / mm'),ticks:['0.0','5.0','10.0','15.0','20.0'].map(t=>labels.filter(x=>x.text===t).at(-1))};
   row.title=row.before.chrome.find(x=>x.id==='fullscreen-title')||null;
   if(row.title){row.titleGaps=Object.fromEntries(['contact','pattern'].map(k=>[k,row.actualLabels[k]?gap(row.actualLabels[k].box,row.title):null]));}
   const shot=async name=>{let b=await page.screenshot({animations:'disabled'});let file=host+'-'+name+'.png';fs.writeFileSync(path.join(out,file),b);row.shots.push({file,sha256:sha(b),bytes:b.length})};
   await shot('initial');
   const canvas=page.getByTestId(selector),box=await canvas.boundingBox();assert.ok(box&&box.width>0&&box.height>0);
   await page.mouse.move(box.x+box.width*.5,box.y+box.height*.5);await page.mouse.wheel(0,-250);await page.waitForTimeout(300);
   row.afterZoom=await page.evaluate(()=>window.__o01Read());await shot('after-wheel');
   const keys=['mode','wedgeAngleDeg','defectMode','wavelengthNm','refractiveIndexN2','halfWaveLoss','centerIntensity','t','outerTime'];
   row.physicsBefore=Object.fromEntries(keys.map(k=>[k,s[k]]));row.physicsAfter=Object.fromEntries(keys.map(k=>[k,row.afterZoom.state[k]]));
   assert.deepEqual(row.physicsAfter,row.physicsBefore);assert.deepEqual(row.errors,[]);
   if(row.title){
    const z=row.afterZoom,title=z.chrome.find(x=>x.id==='fullscreen-title');
    const findZ=t=>z.labels.filter(x=>x.text.includes(t)).at(-1);
    const labelsZ={contact:findZ('平行接触'),pattern:findZ('等厚干涉俯视图')};
    row.zoomTitleGaps=Object.fromEntries(Object.entries(labelsZ).map(([k,v])=>[k,v?gap(v.box,title):null]));
    row.zoomObservedCollision=Object.values(row.zoomTitleGaps).some(x=>x!==null&&x<0);
   }
   assert.ok(row.actualLabels.pattern&&row.actualLabels.angle,'actual rendered science labels missing');
   if(row.title)assert.ok(Object.values(row.titleGaps).every(x=>x!==null&&x>=0),'actual title overlap or missing contact label');
   row.status='GEOMETRY_OBSERVED_NOT_A_FIX';
  }catch(e){row.error=String(e?.stack||e);if(page){try{let b=await page.screenshot();let file=host+'-HOLD.png';fs.writeFileSync(path.join(out,file),b);row.shots.push({file,sha256:sha(b),bytes:b.length})}catch{}}}
  finally{await ctx?.close()}
 }
 report.status=report.rows.length===2&&report.rows.every(r=>r.status==='GEOMETRY_OBSERVED_NOT_A_FIX')?'GEOMETRY_OBSERVED_NOT_A_FIX':'HOLD';
}catch(e){report.error=String(e?.stack||e)}
finally{
 await browser?.close();if(server)await new Promise(r=>server.close(r));
 let raw=JSON.stringify(report,null,2)+'\n';fs.writeFileSync(path.join(out,'report.json'),raw);fs.writeFileSync(path.join(out,'report.sha256'),sha(Buffer.from(raw))+'  report.json\n');console.log(raw);
 if(report.status==='HOLD')process.exitCode=1;
}
