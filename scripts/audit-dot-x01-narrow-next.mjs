import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';
import {execFileSync} from 'node:child_process';import {pathToFileURL} from 'node:url';import {createHash} from 'node:crypto';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const out='artifacts/x01-narrow-next',html=path.resolve(out,'x01.html'),model='exp-mechanics-error-lab',preset='af-under-compensated-f-intercept';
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
   a.push({text:String(text),font:this.font,box:{left:t.a*b.left+t.c*b.top+t.e,right:t.a*b.right+t.c*b.bottom+t.e,top:t.b*b.left+t.d*b.top+t.f,bottom:t.b*b.right+t.d*b.bottom+t.f}});
   if(a.length>1000)a.splice(0,a.length-500);
  }return fill.apply(this,arguments)};
 window.__x01Read=()=>{let c=document.querySelector('[data-testid="simulation-canvas"],[data-testid="sf-canvas"]');if(!c)return null;
  let q=c.getBoundingClientRect(),sx=q.width/c.width,sy=q.height/c.height;
  return {canvas:q.toJSON(),frame:JSON.parse(c.dataset.mechanicsErrorRendered||'null'),labels:(rows.get(c)||[]).map(x=>({...x,box:{left:q.left+x.box.left*sx,right:q.left+x.box.right*sx,top:q.top+x.box.top*sy,bottom:q.top+x.box.bottom*sy}})),
   title:(()=>{let e=document.querySelector('[data-testid="fullscreen-title"]');return e?.getClientRects().length?e.getBoundingClientRect().toJSON():null})()};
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
   page=await ctx.newPage();page.setDefaultTimeout(15000);page.on('pageerror',e=>row.errors.push(e.message));
   if(host==='web'){let u=new URL(st.origin);u.searchParams.set('model',model);u.searchParams.set('preset',preset);await page.goto(u.href,{waitUntil:'networkidle'});await page.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model)}
   else {await page.goto(pathToFileURL(html).href,{waitUntil:'domcontentloaded'});await page.getByTestId('singlefile-shell').waitFor()}
   await page.waitForFunction(()=>{let c=document.querySelector('[data-testid="simulation-canvas"],[data-testid="sf-canvas"]');let f=JSON.parse(c?.dataset.mechanicsErrorRendered||'null');return f?.scenario==='under-compensated'&&f?.t===0},{timeout:20000});
   await page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame)});
   row.initial=await page.evaluate(()=>window.__x01Read());let f=row.initial.frame;
   assert.equal(f.scenario,'under-compensated');assert.equal(f.t,0);assert.equal(f.rawDots.length,7);assert.equal(f.curve.length,6);assert.equal(f.measured.length,6);
   assert.ok(Math.abs(f.analyticF-.06)<1e-9);assert.ok(Number.isFinite(f.fitF)&&f.fitF>0&&f.fitF!==f.analyticF);
   row.semantic={tapeReadings:f.rawDots.length,forceMeasurements:f.curve.length,plottedMeasurements:f.measured.length,theoryF:f.analyticF,olsExtrapolatedF:f.fitF};
   const shot=async n=>{let b=await page.screenshot({animations:'disabled'}),file=host+'-'+n+'.png';fs.writeFileSync(path.join(out,file),b);row.shots.push({file,bytes:b.length,sha256:sha(b)})};
   await shot('initial');let texts=row.initial.labels.filter(x=>/理论|OLS|拟合|逐差|加速度/.test(x.text));
   row.scientificInk=texts.map(x=>({...x,insideCanvas:x.box.left>=row.initial.canvas.left&&x.box.right<=row.initial.canvas.right&&x.box.top>=row.initial.canvas.top&&x.box.bottom<=row.initial.canvas.bottom}));
   assert.ok(texts.length>0,'no science text captured');assert.deepEqual(row.errors,[]);
   if(host==='web'){
    await page.getByTestId('btn-fullscreen-speech').click();await page.getByTestId('btn-exit-fullscreen-speech').waitFor();
    await page.evaluate(async()=>{await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame)});
    row.stage=await page.evaluate(()=>window.__x01Read());await shot('stage');
    const physics=x=>{let {screenBounds,...v}=x;return v};assert.deepEqual(physics(row.stage.frame),physics(row.initial.frame));
    row.stageText=row.stage.labels.filter(x=>/理论|OLS|拟合|逐差|加速度/.test(x.text)).map(x=>({...x,titleGap:row.stage.title?gap(x.box,row.stage.title):null}));
   }
   row.status='OBSERVED_NO_VISUAL_PASS';
  }catch(e){row.error=String(e?.stack||e);if(page)try{let b=await page.screenshot();let file=host+'-HOLD.png';fs.writeFileSync(path.join(out,file),b);row.shots.push({file,bytes:b.length,sha256:sha(b)})}catch{}}
  finally{await ctx?.close()}
 }
 report.status=report.rows.length===2&&report.rows.every(x=>x.status==='OBSERVED_NO_VISUAL_PASS')?'OBSERVED_NO_VISUAL_PASS':'HOLD';
}catch(e){report.error=String(e?.stack||e)}finally{
 await browser?.close();if(server)await new Promise(r=>server.close(r));
 let raw=JSON.stringify(report,null,2)+'\n';fs.writeFileSync(path.join(out,'report.json'),raw);fs.writeFileSync(path.join(out,'report.sha256'),sha(Buffer.from(raw))+'  report.json\n');console.log(raw);if(report.status==='HOLD')process.exitCode=1;
}
