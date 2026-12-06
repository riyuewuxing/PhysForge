import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser} from '../../../scripts/visual-audit.mjs';
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();assert.equal(source,process.env.GITHUB_SHA);
const out='artifacts/chat01-e10-offline',hash=b=>createHash('sha256').update(b).digest('hex');fs.mkdirSync(out,{recursive:true});
const html=path.resolve(out,'em-3d-magnetic-fields.html');
execFileSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model','em-3d-magnetic-fields','--out',html],{stdio:'inherit',timeout:180000});
const ids=['helmholtz-uniform-core-3d','single-loop-biot-savart','finite-solenoid-3d','uniform-3d-helical-pitch','uniform-negative-charge','uniform-negative-field','uniform-zero-field','uniform-parallel-only','finite-wire-reverse'];
const report={source,htmlSha256:hash(fs.readFileSync(html)),rows:[],errors:[],external:[],status:'RUNNING'};
const browser=await launchBrowser(),sizes=[{width:390,height:844},{width:1024,height:571},{width:1280,height:720}];
const near=(a,b,t=1e-8)=>Number.isFinite(a)&&Math.abs(a-b)<=t*Math.max(1,Math.abs(b));
function verify(s){
 assert.equal(s.fieldDefined,1);assert.equal(s.domainHalted,0);
 const q=s.qOverM*(s.geometryType==='uniform-helix'?1:1e6);
 for(const [a,b] of [[s.speed,Math.hypot(s.vPerp,s.vParallel)],[s.ax,q*(s.vy*s.bzT-s.vz*s.byT)],[s.ay,q*(s.vz*s.bxT-s.vx*s.bzT)],[s.az,q*(s.vx*s.byT-s.vy*s.bxT)],[s.vDotF,0]])assert.ok(near(a,b),'physical residual '+JSON.stringify({a,b,s}));
 if(s.geometryType==='uniform-helix'){
 const w=q*s.uniformBz,c=Math.cos(w*s.t),sn=Math.sin(w*s.t);
 for(const [a,b] of [[s.bzT,s.uniformBz],[s.vx,s.vPerp*c],[s.vy,-s.vPerp*sn],[s.vz,s.vParallel],[s.x,.4+(w===0?s.vPerp*s.t:s.vPerp*sn/w)],[s.y,w===0?0:s.vPerp*(c-1)/w],[s.z,-1.2+s.vParallel*s.t]])assert.ok(near(a,b,3e-5),'uniform trajectory residual');
 }
}
function install(){
 const proto=CanvasRenderingContext2D.prototype,frames=new WeakMap(),paths=new WeakMap(),active=c=>c.canvas.dataset.testid==='sf-canvas';
 const wrap=(name,fn)=>{const orig=proto[name];proto[name]=function(...args){if(active(this))fn(this,args);return Reflect.apply(orig,this,args);};};
 const map=(c,x,y)=>{const t=c.getTransform(),r=c.canvas.getBoundingClientRect();return {x:(t.a*x+t.c*y+t.e)*r.width/c.canvas.width,y:(t.b*x+t.d*y+t.f)*r.height/c.canvas.height};};
 wrap('fillRect',(c,[x,y,w,h])=>{const t=c.getTransform();if(x===0&&y===0&&Math.abs(w*t.a-c.canvas.width)<3&&Math.abs(h*t.d-c.canvas.height)<3)frames.set(c.canvas,{paths:[],texts:[]});});
 wrap('beginPath',c=>paths.set(c,[]));
 for(const op of ['moveTo','lineTo'])wrap(op,(c,[x,y])=>paths.get(c)?.push({op,...map(c,x,y)}));
 wrap('arc',(c,[x,y,r])=>{const a=map(c,x,y),b=map(c,x+r,y);paths.get(c)?.push({op:'arc',...a,r:Math.hypot(b.x-a.x,b.y-a.y)});});
 for(const op of ['fill','stroke'])wrap(op,(c,args)=>{const f=frames.get(c.canvas),p=paths.get(c);if(f&&p?.length&&!args.length)f.paths.push({op,color:op==='fill'?c.fillStyle:c.strokeStyle,points:p.slice()});});
 wrap('fillText',(c,[text,x,y])=>{const f=frames.get(c.canvas);if(!f)return;const m=c.measureText(text);f.texts.push({text:String(text),a:map(c,x-m.actualBoundingBoxLeft,y-m.actualBoundingBoxAscent),b:map(c,x+m.actualBoundingBoxRight,y+m.actualBoundingBoxDescent)});});
 window.__magneticPaint=()=>{const c=document.querySelector('[data-testid=sf-canvas]');return c&&frames.get(c)||null;};
}
try{
 for(const viewport of sizes){
  const context=await browser.newContext({viewport,deviceScaleFactor:viewport.width===390?2:1,locale:'zh-CN',offline:true,serviceWorkers:'block'});
  await context.addInitScript(install);const page=await context.newPage();page.setDefaultTimeout(15000);
  page.on('pageerror',e=>report.errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url()))report.external.push(r.url());});
  const cv=page.getByTestId('sf-canvas'),toggle=page.getByTestId('sf-toggle-parameters'),panel=page.getByTestId('sf-parameter-panel');
  const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
  const read=async()=>JSON.parse(await cv.getAttribute('data-magnetic-rendered'));
  const shot=async(row,tag)=>{const file=viewport.width+'-'+row.theme+'-'+row.id+'-'+tag+'.png';row.images.push({file,sha256:hash(await page.screenshot({path:out+'/'+file,animations:'disabled'}))});};
  try{
   await page.goto(pathToFileURL(html).href,{waitUntil:'domcontentloaded'});assert.equal(await page.evaluate(()=>navigator.onLine),false);
   for(const theme of ['chalkboard','projector']){
    if(theme==='projector'){await page.getByRole('button',{name:'黑板深蓝',exact:true}).click();await page.waitForFunction(()=>document.documentElement.dataset.theme==='projector');}
    for(const id of ids){
     const row={id,theme,viewport,status:'HOLD',images:[],errors:[],checks:[]};report.rows.push(row);
     try{
      if(await toggle.getAttribute('aria-expanded')!=='true')await toggle.click();
      const btn=panel.locator('[data-preset-id="'+id+'"]');await btn.click();await settle();assert.equal(await btn.getAttribute('aria-pressed'),'true');
      if(viewport.width===390)await toggle.click();await cv.scrollIntoViewIfNeeded();await settle();
      const s=await read();assert.equal(s.t,0);verify(s);row.initial=s;
      const rect=await cv.boundingBox();assert.ok(rect.y>=-1&&rect.y+rect.height<=viewport.height+1,'actual canvas not fully visible');
      const paint=await page.evaluate(()=>window.__magneticPaint());assert.ok(paint?.paths.length,'missing actual paint');
      const particle=paint.paths.filter(p=>p.op==='fill'&&['#fbbf24','#b45309'].includes(p.color)).flatMap(p=>p.points).find(p=>p.op==='arc');
      assert.ok(particle,'missing actual particle glyph');assert.ok(particle.x>=particle.r&&particle.x<=rect.width-particle.r&&particle.y>=particle.r&&particle.y<=rect.height-particle.r,'particle clipped');
      row.paint={particle,labels:paint.texts,canvas:rect};
      await shot(row,'initial');
      await page.getByRole('button',{name:'单步',exact:true}).click();await page.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=sf-canvas]')?.dataset.magneticRendered||'null')?.t>0);await settle();const step=await read();verify(step);row.step=step;
      const plot=page.getByTestId('sf-uplot');await plot.scrollIntoViewIfNeeded();await settle();row.plot=await plot.evaluate(e=>({rect:e.getBoundingClientRect().toJSON(),t:Number(e.dataset.lastSampleT),samples:Number(e.dataset.sampleCount)}));assert.ok(row.plot.samples>=2&&row.plot.t>0&&row.plot.rect.y>=-1&&row.plot.rect.bottom<=viewport.height+1,'scope inaccessible');await shot(row,'scope');
      if(await toggle.getAttribute('aria-expanded')!=='true')await toggle.click();
      for(const layer of ['conductors','fieldLines3d','handednessTriad']){
       if(layer==='conductors'&&s.geometryType==='uniform-helix'||layer==='fieldLines3d'&&s.geometryType==='uniform-helix'&&s.uniformBz===0)continue;
       const box=page.getByTestId('sf-layer-'+layer);await box.scrollIntoViewIfNeeded();await settle();
       const prev=await read(),raster=await cv.evaluate(c=>c.toDataURL());assert.ok(await box.isChecked());
       await box.uncheck();await settle();assert.deepEqual(await read(),prev);const hidden=await cv.evaluate(c=>c.toDataURL());assert.notEqual(hidden,raster,'applicable layer did not change raster '+layer);
       await box.check();await settle();assert.deepEqual(await read(),prev);assert.equal(await cv.evaluate(c=>c.toDataURL()),raster,'layer restore changed raster '+layer);
       row.checks.push({layer,before:hash(raster),hidden:hash(hidden)});
      }
      await page.getByRole('button',{name:'复位',exact:true}).click();await settle();assert.deepEqual(await read(),s);
      if(viewport.width===1280&&theme==='chalkboard'){
       await page.getByRole('button',{name:'运行',exact:true}).click();await page.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=sf-canvas]')?.dataset.magneticRendered||'null')?.t>=.55);await page.getByRole('button',{name:'暂停',exact:true}).click();await settle();row.late=await read();verify(row.late);await cv.scrollIntoViewIfNeeded();await shot(row,'late');await page.getByRole('button',{name:'复位',exact:true}).click();await settle();assert.deepEqual(await read(),s);
      }
      row.status='PASS_SCOPED';
     }catch(e){row.errors.push(String(e.stack||e));await shot(row,'HOLD').catch(()=>{});}
     fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));
    }
   }
  }finally{await context.close();}
 }
 assert.equal(report.rows.length,54);assert.deepEqual(report.errors,[]);assert.deepEqual(report.external,[]);
 assert.ok(report.rows.every(r=>r.status==='PASS_SCOPED'),JSON.stringify(report.rows.filter(r=>r.status!=='PASS_SCOPED').map(r=>({id:r.id,theme:r.theme,viewport:r.viewport,errors:r.errors}))));
 report.status='PASS_SCOPED';
}finally{await browser.close();fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));fs.writeFileSync(out+'/SHA256SUMS',fs.readdirSync(out).filter(n=>n!=='SHA256SUMS').sort().map(n=>hash(fs.readFileSync(out+'/'+n))+'  '+n).join('\n')+'\n');}
