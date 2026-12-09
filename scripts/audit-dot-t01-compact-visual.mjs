import assert from 'node:assert/strict';
import fs from 'node:fs';import path from 'node:path';import {execFileSync} from 'node:child_process';import {pathToFileURL} from 'node:url';import {createHash} from 'node:crypto';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const out='artifacts/t01-visual-review',html=path.resolve(out,'t01.html'),model='thermo-piston-gas-laws',preset='cylinder-pin-detach';
const sha=b=>createHash('sha256').update(b).digest('hex'),report={source:process.env.GITHUB_SHA,preset,status:'HOLD',rows:[]};fs.mkdirSync(out,{recursive:true});
function instrument(){
 const p=CanvasRenderingContext2D.prototype,fill=p.fillText,clear=p.clearRect,rect=p.fillRect,rows=new WeakMap();
 p.clearRect=function(x,y,w,h){if(this.canvas&&w>=this.canvas.width*.9&&h>=this.canvas.height*.9)rows.set(this.canvas,[]);return clear.apply(this,arguments)};
 p.fillRect=function(x,y,w,h){const t=this.getTransform();if(this.canvas&&x===0&&y===0&&Math.abs(w*t.a)>=this.canvas.width*.9&&Math.abs(h*t.d)>=this.canvas.height*.9)rows.set(this.canvas,[]);return rect.apply(this,arguments)};
 p.fillText=function(text,x,y){if(['simulation-canvas','sf-canvas'].includes(this.canvas?.dataset?.testid)){
   let a=rows.get(this.canvas);if(!a)rows.set(this.canvas,a=[]);let m=this.measureText(String(text)),t=this.getTransform();
   let b={left:x-m.actualBoundingBoxLeft,right:x+m.actualBoundingBoxRight,top:y-m.actualBoundingBoxAscent,bottom:y+m.actualBoundingBoxDescent};
   a.push({text:String(text),box:{left:t.a*b.left+t.c*b.top+t.e,right:t.a*b.right+t.c*b.bottom+t.e,top:t.b*b.left+t.d*b.top+t.f,bottom:t.b*b.right+t.d*b.bottom+t.f}});
   if(a.length>1000)a.splice(0,a.length-500);
  }return fill.apply(this,arguments)};
 window.__t01Read=()=>{let c=document.querySelector('[data-testid="simulation-canvas"],[data-testid="sf-canvas"]');if(!c)return null;
  let q=c.getBoundingClientRect(),sx=q.width/c.width,sy=q.height/c.height;
  return {canvas:q.toJSON(),frame:JSON.parse(c.dataset.thermoRendered||'null'),labels:(rows.get(c)||[]).map(x=>({...x,box:{left:q.left+x.box.left*sx,right:q.left+x.box.right*sx,top:q.top+x.box.top*sy,bottom:q.top+x.box.bottom*sy}}))};
 };
}

const gap=(a,b)=>Math.max(b.left-a.right,a.left-b.right,b.top-a.bottom,a.top-b.bottom);
let browser,server;
try{
 assert.equal(execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),report.source);
 execFileSync('node',['apps/singlefile-exporter/export.mjs','--model',model,'--preset',preset,'--out',html],{stdio:'inherit',timeout:300000});
 let b=fs.readFileSync(html);report.html={bytes:b.length,sha256:sha(b)};
 let st=await startDistServer();server=st.server;browser=await launchBrowser();report.browser=browser.version();
 for(const [width,height] of [[390,640],[1440,900]])for(const host of ['web','file']){
  let row={host,width,height,status:'HOLD',shots:[],errors:[]},ctx,page;report.rows.push(row);
  try{
   ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',offline:host==='file'});
   await ctx.addInitScript(instrument);await ctx.route('**/*',r=>{let u=new URL(r.request().url());if(/^https?:$/.test(u.protocol)&&(host==='file'||u.origin!==st.origin)){row.errors.push('external '+u.href);return r.abort()}return r.continue()});
   page=await ctx.newPage();page.setDefaultTimeout(12000);page.on('pageerror',e=>row.errors.push(e.message));
   if(host==='web'){let u=new URL(st.origin+'/PhysForge/');u.searchParams.set('model',model);u.searchParams.set('preset',preset);await page.goto(u.href,{waitUntil:'networkidle'});await page.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);}
   else {await page.goto(pathToFileURL(html).href,{waitUntil:'domcontentloaded'});await page.getByTestId('singlefile-shell').waitFor();}
   await page.waitForFunction(()=>{let c=document.querySelector('[data-testid="simulation-canvas"],[data-testid="sf-canvas"]');let f=JSON.parse(c?.dataset.thermoRendered||'null');return f?.outerTime===0&&f?.temperatureK===260&&f?.volumeL===5},{timeout:20000});
   await page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame)});
   row.before=await page.evaluate(()=>window.__t01Read());let f=row.before.frame;
   for(const k of ['outerTime','temperatureK','pressureKPa','volumeL','molesN','pvOverNrt'])assert.ok(Number.isFinite(f[k]),'finite '+k);
   assert.ok(Math.abs(f.pressureKPa-f.molesN*8.314462618*f.temperatureK/f.volumeL)<1e-5,'independent ideal gas p kPa = nRT/V L');assert.ok(Math.abs(f.pvOverNrt-1)<1e-9);
   const shot=async n=>{let b=await page.screenshot({animations:'disabled'}),file=host+'-'+width+'-'+n+'.png';fs.writeFileSync(path.join(out,file),b);row.shots.push({file,bytes:b.length,sha256:sha(b)})};
   await shot('initial');let group=page.getByTestId('direct-scalar-cylinder-gas-load');await group.waitFor({state:'visible'});
   row.trigger=await group.evaluate(e=>{let b=e.getBoundingClientRect(),top=document.elementFromPoint(b.left+b.width/2,b.top+b.height/2);return {box:b.toJSON(),reachable:top===e||e.contains(top)}});
   if(row.trigger.reachable){await group.click();let popupId=await group.getAttribute('aria-controls'),popup=page.locator('[id="'+popupId+'"]');await popup.waitFor({state:'visible'});row.popup=await popup.evaluate(e=>e.getBoundingClientRect().toJSON());row.popupInk=row.before.labels.map(x=>({text:x.text,gap:gap(x.box,row.popup)})).filter(x=>x.gap<0);await shot('editor-open');}
   else {row.popup='NOT_OPEN: actual owner center covered';await shot('owner-covered');}
   row.after=await page.evaluate(()=>window.__t01Read());assert.deepEqual(row.after.frame,row.before.frame,'no physics change');assert.deepEqual(row.errors,[]);row.status='OBSERVED_REQUIRES_VISUAL_REVIEW';
  }catch(e){row.error=String(e?.stack||e);if(page)try{let b=await page.screenshot();let file=host+'-'+width+'-HOLD.png';fs.writeFileSync(path.join(out,file),b);row.shots.push({file,bytes:b.length,sha256:sha(b)})}catch{}}
  finally{await ctx?.close()}
 }
 report.status=report.rows.length===4&&report.rows.every(x=>x.status==='OBSERVED_REQUIRES_VISUAL_REVIEW')?'OBSERVED_REQUIRES_VISUAL_REVIEW':'HOLD';
}catch(e){report.error=String(e?.stack||e)}finally{
 await browser?.close();if(server)await new Promise(r=>server.close(r));let raw=JSON.stringify(report,null,2)+'\n';fs.writeFileSync(path.join(out,'report.json'),raw);fs.writeFileSync(path.join(out,'report.sha256'),sha(Buffer.from(raw))+'  report.json\n');console.log(raw);if(report.status!=='OBSERVED_REQUIRES_VISUAL_REVIEW')process.exitCode=1;
}
