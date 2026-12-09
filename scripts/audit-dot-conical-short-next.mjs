import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';
import {execFileSync} from 'node:child_process';import {pathToFileURL} from 'node:url';import {createHash} from 'node:crypto';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const out='artifacts/conical-short-next',html=path.resolve(out,'conical.html'),model='mech-conical-turntable',preset='conical-pendulum-steady';
const sha=b=>createHash('sha256').update(b).digest('hex');
const report={source:process.env.GITHUB_SHA,preset,status:'HOLD',rows:[]};fs.mkdirSync(out,{recursive:true});let browser,server;
function instrument(){
 const p=CanvasRenderingContext2D.prototype,fill=p.fillText,clear=p.clearRect,rect=p.fillRect,rows=new WeakMap();
 p.clearRect=function(x,y,w,h){if(this.canvas&&w>=this.canvas.width*.9&&h>=this.canvas.height*.9)rows.set(this.canvas,[]);return clear.apply(this,arguments)};
 p.fillRect=function(x,y,w,h){let t=this.getTransform();if(this.canvas&&x===0&&y===0&&Math.abs(w*t.a)>=this.canvas.width*.9&&Math.abs(h*t.d)>=this.canvas.height*.9)rows.set(this.canvas,[]);return rect.apply(this,arguments)};
 p.fillText=function(text,x,y){if(['simulation-canvas','sf-canvas'].includes(this.canvas?.dataset?.testid)){
  let a=rows.get(this.canvas);if(!a)rows.set(this.canvas,a=[]);let m=this.measureText(String(text)),t=this.getTransform();
  let b={left:x-m.actualBoundingBoxLeft,right:x+m.actualBoundingBoxRight,top:y-m.actualBoundingBoxAscent,bottom:y+m.actualBoundingBoxDescent};
  a.push({text:String(text),font:this.font,box:{left:t.a*b.left+t.c*b.top+t.e,right:t.a*b.right+t.c*b.bottom+t.e,top:t.b*b.left+t.d*b.top+t.f,bottom:t.b*b.right+t.d*b.bottom+t.f}});if(a.length>1000)a.splice(0,a.length-500);
 }return fill.apply(this,arguments)};
 window.__coneRead=()=>{let c=document.querySelector('[data-testid="simulation-canvas"],[data-testid="sf-canvas"]');if(!c)return null;
  let q=c.getBoundingClientRect(),sx=q.width/c.width,sy=q.height/c.height;
  return {canvas:q.toJSON(),frame:JSON.parse(c.dataset.turntableRendered||'null'),labels:(rows.get(c)||[]).map(x=>({...x,box:{left:q.left+x.box.left*sx,right:q.left+x.box.right*sx,top:q.top+x.box.top*sy,bottom:q.top+x.box.bottom*sy}})),
   title:(()=>{let e=document.querySelector('[data-testid="fullscreen-title"]');return e?.getClientRects().length?e.getBoundingClientRect().toJSON():null})()};
 };
}
const gap=(a,b)=>Math.max(b.left-a.right,a.left-b.right,b.top-a.bottom,a.top-b.bottom);
try{
 assert.equal(execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),report.source);
 execFileSync('node',['apps/singlefile-exporter/export.mjs','--model',model,'--preset',preset,'--out',html],{stdio:'inherit',timeout:300000});
 let b=fs.readFileSync(html);report.html={bytes:b.length,sha256:sha(b)};let st=await startDistServer();server=st.server;browser=await launchBrowser();report.browser=browser.version();
 for(let [width,height] of [[390,640],[1024,768]])for(let host of ['web','file']){let row={host,width,height,status:'HOLD',shots:[],errors:[]},ctx,page;report.rows.push(row);
  try{
   ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',offline:host==='file'});
   await ctx.addInitScript(instrument);await ctx.route('**/*',r=>{let u=new URL(r.request().url());if(/^https?:$/.test(u.protocol)&&(host==='file'||u.origin!==st.origin)){row.errors.push('external '+u.href);return r.abort()}return r.continue()});
   page=await ctx.newPage();page.setDefaultTimeout(15000);page.on('pageerror',e=>row.errors.push(e.message));
   if(host==='web'){let u=new URL(st.origin);u.searchParams.set('model',model);u.searchParams.set('preset',preset);await page.goto(u.href,{waitUntil:'networkidle'});await page.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model)}
   else {await page.goto(pathToFileURL(html).href,{waitUntil:'domcontentloaded'});await page.getByTestId('singlefile-shell').waitFor()}
   await page.waitForFunction(()=>{let c=document.querySelector('[data-testid="simulation-canvas"],[data-testid="sf-canvas"]');let f=JSON.parse(c?.dataset.turntableRendered||'null');return f?.mode==='conical-pendulum'&&f?.t===0&&f?.rotatingCone===1},{timeout:20000});
   await page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame)});
   row.before=await page.evaluate(()=>window.__coneRead());let f=row.before.frame;assert.equal(f.mode,'conical-pendulum');assert.equal(f.t,0);assert.equal(f.rotatingCone,1);
   const g=9.8,L=1.5,omega=3.6,m=1,angle=Math.acos(g/(omega*omega*L)),r=L*Math.sin(angle),t=m*omega*omega*L;
   row.oracle={angleDeg:angle*180/Math.PI,radius:r,tensionN:t};
   assert.ok(Math.abs(f.coneAngleDeg-row.oracle.angleDeg)<1e-7);assert.ok(Math.abs(f.rA-r)<1e-8);assert.ok(Math.abs(f.tensionN-t)<1e-8);
   if(host==='web'){await page.getByTestId('btn-fullscreen-speech').click();await page.getByTestId('btn-exit-fullscreen-speech').waitFor()}
   else {await page.getByRole('button',{name:'大屏模式',exact:true}).click();await page.waitForFunction(()=>document.querySelector('[data-testid="singlefile-shell"]')?.classList.contains('big-screen-mode'))}
   await page.evaluate(async()=>{await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame)});
   row.present=await page.evaluate(()=>window.__coneRead());let group=page.getByTestId('direct-scalar-conical-pendulum-operating-conditions');await group.waitFor({state:'visible'});
   row.group=await group.evaluate(e=>{let b=e.getBoundingClientRect(),top=document.elementFromPoint(b.left+b.width/2,b.top+b.height/2);return {box:b.toJSON(),reachable:top===e||e.contains(top)}});
   let visible=row.present.labels.filter(x=>/T|mg|θ|向心|摆|半径|重力/.test(x.text));row.relevantInk=visible.map(x=>({...x,groupGap:gap(x.box,row.group.box),titleGap:row.present.title?gap(x.box,row.present.title):null}));
   row.physicsPreserved=['t','mode','rA','tensionN','coneAngleDeg'].every(k=>row.before.frame[k]===row.present.frame[k]);assert.ok(row.physicsPreserved);
   const shot=async n=>{let b=await page.screenshot({animations:'disabled'}),file=host+'-'+width+'-'+n+'.png';fs.writeFileSync(path.join(out,file),b);row.shots.push({file,bytes:b.length,sha256:sha(b)})};
   await shot('presentation');await group.click();let input=page.getByTestId('direct-scalar-value-omega');await input.waitFor({state:'visible'});await input.scrollIntoViewIfNeeded();
   row.editor=await input.evaluate(e=>{let b=e.getBoundingClientRect(),top=document.elementFromPoint(b.left+b.width/2,b.top+b.height/2);return {rect:b.toJSON(),value:e.value,hit:top===e,inside:b.left>=0&&b.top>=0&&b.right<=innerWidth&&b.bottom<=innerHeight}});
   row.popup=await input.evaluate(e=>e.closest('form').parentElement.getBoundingClientRect().toJSON());
   row.popupInk=row.present.labels.map(x=>({text:x.text,gap:gap(x.box,row.popup)})).filter(x=>x.gap<0);
   await shot('editor');assert.deepEqual(row.errors,[]);row.status='OBSERVED_NO_VISUAL_PASS';
  }catch(e){row.error=String(e?.stack||e);if(page)try{let b=await page.screenshot();let file=host+'-'+width+'-HOLD.png';fs.writeFileSync(path.join(out,file),b);row.shots.push({file,bytes:b.length,sha256:sha(b)})}catch{}}
  finally{await ctx?.close()}
 }
 report.status=report.rows.length===4&&report.rows.every(x=>x.status==='OBSERVED_NO_VISUAL_PASS')?'OBSERVED_NO_VISUAL_PASS':'HOLD';
}catch(e){report.error=String(e?.stack||e)}finally{
 await browser?.close();if(server)await new Promise(r=>server.close(r));let raw=JSON.stringify(report,null,2)+'\n';fs.writeFileSync(path.join(out,'report.json'),raw);fs.writeFileSync(path.join(out,'report.sha256'),sha(Buffer.from(raw))+'  report.json\n');console.log(raw);if(report.status==='HOLD')process.exitCode=1;
}
