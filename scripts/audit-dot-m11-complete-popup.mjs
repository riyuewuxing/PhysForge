import assert from 'node:assert/strict';
import fs from 'node:fs';import path from 'node:path';
import {execFileSync} from 'node:child_process';import {pathToFileURL} from 'node:url';import {createHash} from 'node:crypto';
import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';
const out='artifacts/m11-complete-popup-diagnostic',html=path.resolve(out,'m11.html'),model='mech-shm-resonance',preset='forced-resonance-peak';
const sha=b=>createHash('sha256').update(b).digest('hex');
const report={source:process.env.GITHUB_SHA,preset,viewport:{width:390,height:640,dpr:1},status:'HOLD',rows:[]};
fs.mkdirSync(out,{recursive:true});let browser,server;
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
 window.__m11Read=()=>{let c=document.querySelector('[data-testid="simulation-canvas"],[data-testid="sf-canvas"]');if(!c)return null;
  let q=c.getBoundingClientRect(),sx=q.width/c.width,sy=q.height/c.height;
  return {canvas:q.toJSON(),frame:JSON.parse(c.dataset.shmRendered||'null'),labels:(rows.get(c)||[]).map(x=>({...x,box:{left:q.left+x.box.left*sx,right:q.left+x.box.right*sx,top:q.top+x.box.top*sy,bottom:q.top+x.box.bottom*sy}}))};
 };
}
const gap=(a,b)=>Math.max(b.left-a.right,a.left-b.right,b.top-a.bottom,a.top-b.bottom);
try{
 assert.equal(execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),report.source);
 execFileSync('node',['apps/singlefile-exporter/export.mjs','--model',model,'--preset',preset,'--out',html],{stdio:'inherit',timeout:300000});
 let b=fs.readFileSync(html);report.html={bytes:b.length,sha256:sha(b)};let st=await startDistServer();server=st.server;browser=await launchBrowser();report.browser=browser.version();
 for(let host of ['web','file']){let row={host,status:'HOLD',shots:[],errors:[]},ctx,page;report.rows.push(row);
  try{
   ctx=await browser.newContext({viewport:{width:390,height:640},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',offline:host==='file'});
   await ctx.addInitScript(instrument);await ctx.route('**/*',r=>{let u=new URL(r.request().url());if(/^https?:$/.test(u.protocol)&&(host==='file'||u.origin!==st.origin)){row.errors.push('external '+u.href);return r.abort()}return r.continue()});
   page=await ctx.newPage();page.setDefaultTimeout(12000);page.on('pageerror',e=>row.errors.push(e.message));
   if(host==='web'){let u=new URL(st.origin);u.searchParams.set('model',model);u.searchParams.set('preset',preset);await page.goto(u.href,{waitUntil:'networkidle'});await page.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);await page.waitForFunction(()=>{let f=JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.shmRendered||'null');return f?.mode==='forced-resonance'&&f.driveOmega===3.065},{timeout:20000})}
   else {await page.goto(pathToFileURL(html).href,{waitUntil:'domcontentloaded'});await page.getByTestId('singlefile-shell').waitFor();}
   await page.waitForFunction(()=>{let c=document.querySelector('[data-testid="simulation-canvas"],[data-testid="sf-canvas"]');let f=JSON.parse(c?.dataset.shmRendered||'null');return f?.mode==='forced-resonance'&&f?.t===0},{timeout:20000});
   await page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame)});
   row.before=await page.evaluate(()=>window.__m11Read());let f=row.before.frame;
   assert.equal(f.mode,'forced-resonance');assert.equal(f.lengthL,1);assert.equal(f.initialAngleDeg,2);assert.equal(f.t,0);assert.ok(Number.isFinite(f.mechanicalEnergy));
   let expected=f.massM*f.gravityG*f.lengthL*(1-Math.cos(f.initialAngleDeg*Math.PI/180));assert.ok(Math.abs(f.mechanicalEnergy-expected)<1e-8);row.initialExpectedEnergy=expected;
   const shot=async n=>{let b=await page.screenshot({animations:'disabled'}),file=host+'-'+n+'.png';fs.writeFileSync(path.join(out,file),b);row.shots.push({file,bytes:b.length,sha256:sha(b)})};
   await shot('initial');
   let group=page.getByTestId('direct-scalar-pendulum-dynamic-inputs');await group.waitFor({state:'visible'});
   row.trigger=await group.evaluate(e=>{let b=e.getBoundingClientRect(),top=document.elementFromPoint(b.left+b.width/2,b.top+b.height/2);return {box:b.toJSON(),reachable:top===e||e.contains(top)}});
   assert.ok(row.trigger.reachable,'scalar control is obscured');
   row.triggerInk=row.before.labels.map(x=>({text:x.text,gap:gap(x.box,row.trigger.box)})).filter(x=>x.gap<0);
   await group.click();
   let input=page.getByTestId('direct-scalar-value-gravityG');await input.waitFor({state:'visible'});
   const popupId=await group.getAttribute('aria-controls');
   let popup=page.locator('[id="'+popupId+'"]');row.popup=await popup.evaluate(e=>{const b=e.getBoundingClientRect(),c=e.closest('[data-testid="simulation-stage"],[data-testid="singlefile-shell"]');return { ...b.toJSON(),scrollHeight:e.scrollHeight,clientHeight:e.clientHeight,scrollTop:e.scrollTop,html:e.outerHTML.slice(0,200),ancestor:c?.getBoundingClientRect().toJSON()||null};});
   row.popupInk=row.before.labels.map(x=>({text:x.text,gap:gap(x.box,row.popup)})).filter(x=>x.gap<0);
   row.afterOpen=await page.evaluate(()=>window.__m11Read());await shot('editor-open');
   row.fieldsBefore=await popup.locator('input').evaluateAll(a=>a.map(e=>({key:e.name,box:e.getBoundingClientRect().toJSON(),value:e.value})));
   const visible={x:Math.max(2,Math.min(388,row.popup.x+row.popup.width/2)),y:Math.max(2,Math.min(638,Math.min(row.popup.bottom,row.before.canvas.bottom)-10))};
   await page.mouse.move(visible.x,visible.y);await page.mouse.wheel(0,500);await page.waitForTimeout(200);
   row.scrollAfter=await popup.evaluate(e=>({scrollTop:e.scrollTop,scrollHeight:e.scrollHeight,clientHeight:e.clientHeight}));
   row.fieldsAfter=await popup.locator('input').evaluateAll(a=>a.map(e=>{const b=e.getBoundingClientRect(),c=document.querySelector('[data-testid="simulation-canvas"],[data-testid="sf-canvas"]').getBoundingClientRect(),hit=document.elementFromPoint(b.left+b.width/2,b.top+b.height/2);return {key:e.name,box:b.toJSON(),withinCanvas:b.top>=c.top&&b.bottom<=c.bottom,centerHit:hit===e};}));
   await shot('editor-scrolled');
   assert.deepEqual(row.afterOpen.frame,row.before.frame,'opening editor must not mutate physics');
   assert.deepEqual(row.errors,[]);
   assert.deepEqual(row.triggerInk,[],'scalar trigger covers scientific text');
   // Diagnostic: preserve actual overlap instead of promoting this to a visual pass.
   row.status='DIAGNOSTIC_RECORDED';
  }catch(e){row.error=String(e?.stack||e);if(page)try{let b=await page.screenshot();let file=host+'-HOLD.png';fs.writeFileSync(path.join(out,file),b);row.shots.push({file,bytes:b.length,sha256:sha(b)})}catch{}}
  finally{await ctx?.close()}
 }
 report.status=report.rows.length===2&&report.rows.every(x=>x.status==='DIAGNOSTIC_RECORDED')?'DIAGNOSTIC_RECORDED':'HOLD';
}catch(e){report.error=String(e?.stack||e)}finally{
 await browser?.close();if(server)await new Promise(r=>server.close(r));
 let raw=JSON.stringify(report,null,2)+'\n';fs.writeFileSync(path.join(out,'report.json'),raw);fs.writeFileSync(path.join(out,'report.sha256'),sha(Buffer.from(raw))+'  report.json\n');console.log(raw);if(report.status!=='DIAGNOSTIC_RECORDED')process.exitCode=1;
}
