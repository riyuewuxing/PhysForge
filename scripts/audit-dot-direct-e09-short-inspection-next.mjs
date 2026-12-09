import assert from 'node:assert/strict';
import fs from 'node:fs';import path from 'node:path';import {execFileSync} from 'node:child_process';import {createHash} from 'node:crypto';import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const out=path.resolve('artifacts/dot-direct-e09-short-inspection-next'),model='em-lc-rlc-oscillation';
const stocks=['lc-zero-excitation','rlc-detuned-driven'],sha=x=>createHash('sha256').update(x).digest('hex');
const report={source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),scope:'Raw Web/file compact and desktop classroom zero excitation and detuned reference, baseline finite telemetry. Captures only, pending actual visual inspection.',rows:[],files:[]};fs.mkdirSync(out,{recursive:true});
for(const preset of stocks){const html=path.join(out,preset+'.html');execFileSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',model,'--preset',preset,'--out',html],{stdio:'inherit',timeout:150000});const b=fs.readFileSync(html);assert.ok(b.length>0&&b.length<=2500000);report.files.push({preset,bytes:b.length,sha256:sha(b)})}
const server=await startDistServer(),browser=await launchBrowser();
try{
for(const preset of stocks)for(const host of ['web','file'])for(const size of [{width:390,height:640},{width:1024,height:768}]){
 const offline=host==='file',row={preset,host,size,status:'HOLD',errors:[]};report.rows.push(row);
 const ctx=await browser.newContext({viewport:offline?size:{width:1440,height:900},deviceScaleFactor:1,offline,locale:'zh-CN',serviceWorkers:'block'});const page=await ctx.newPage();page.setDefaultTimeout(12000);
 page.on('pageerror',e=>row.errors.push(e.message));page.on('request',q=>{if(/^https?:/i.test(q.url())&&(offline||!q.url().startsWith(server.origin+'/')))row.errors.push('external request')});
 await page.route('**/*',q=>/^https?:/i.test(q.request().url())&&(offline||!q.request().url().startsWith(server.origin+'/'))?q.abort():q.continue());
 const capture=async label=>{const name=host+'-'+preset+'-'+size.width+'-'+label+'.png',b=await page.screenshot({path:path.join(out,name),animations:'disabled'});row.image={name,bytes:b.length,sha256:sha(b)}};
 try{
 await page.goto(offline?pathToFileURL(path.join(out,preset+'.html')).href:server.origin+'/PhysForge/?model='+model+'&preset='+preset,{waitUntil:'domcontentloaded'});
 if(!offline){const p=page.getByTestId('preset-select');await p.waitFor({state:'attached'});assert.equal(await p.inputValue(),preset);await page.setViewportSize(size);const close=page.getByTestId('btn-close-parameter-panel');if(await close.isVisible())await close.click()}
 else assert.equal(new URL(page.url()).protocol,'file:');
 const id=offline?'sf-canvas':'simulation-canvas';await page.waitForFunction(id=>{const f=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.lcRendered||'null');return f?.mode==='rlc-ac-resonance'&&f.t===0},id);
 const f=await page.getByTestId(id).evaluate(e=>JSON.parse(e.dataset.lcRendered));row.frame=f;
 for(const k of ['t','currentI','chargeQ','driveVoltAmpUm','driveOmega'])assert.ok(Number.isFinite(f[k]),k+' finite');
 if(preset==='lc-zero-excitation'){assert.equal(f.driveVoltAmpUm,0);assert.equal(f.currentI,0);assert.equal(f.chargeQ,0)}
 else {assert.equal(f.driveVoltAmpUm,10);assert.equal(f.driveOmega,4);assert.equal(f.currentI,0)}
 const owner=page.getByTestId('direct-scalar-lc-circuit');await owner.waitFor({state:'visible'});const b=await owner.boundingBox();assert.ok(b&&b.x>=0&&b.y>=0&&b.x+b.width<=size.width&&b.y+b.height<=size.height,'owner fits viewport');const hit=await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.closest('[data-testid]')?.dataset.testid,{x:b.x+b.width/2,y:b.y+b.height/2});assert.equal(hit,'direct-scalar-lc-circuit');row.owner=b;await page.evaluate(async()=>{await document.fonts.ready;for(let n=0;n<4;n++)await new Promise(requestAnimationFrame)});await capture('original');const closedImage=row.image;await owner.click();const field=page.getByTestId('direct-scalar-value-capacitanceF');await field.waitFor({state:'visible'});assert.equal(Number(await field.inputValue()),.1);
 const aria=await owner.getAttribute('aria-controls');assert.ok(aria,'owner points to actual editor');const editor=page.locator('[id="'+aria+'"]');await editor.waitFor({state:'visible'});const ed=await editor.boundingBox();assert.ok(ed&&ed.x>=0&&ed.y>=0&&ed.x+ed.width<=size.width+.5&&ed.y+ed.height<=size.height+.5,'whole editor box inside screen');row.editor={id:aria,box:ed,fields:await editor.locator('input').count(),buttons:await editor.locator('button').count()};
 row.editor.ink=await page.getByTestId(id).evaluate((cv,ed)=>{const r=cv.getBoundingClientRect(),x0=Math.max(r.left,ed.x),y0=Math.max(r.top,ed.y),x1=Math.min(r.right,ed.x+ed.width),y1=Math.min(r.bottom,ed.y+ed.height);if(x1<=x0||y1<=y0)return{samples:0,strong:0};const sx=cv.width/r.width,sy=cv.height/r.height,x=Math.max(0,Math.floor((x0-r.left)*sx)),y=Math.max(0,Math.floor((y0-r.top)*sy)),w=Math.max(1,Math.min(cv.width-x,Math.floor((x1-x0)*sx))),h=Math.max(1,Math.min(cv.height-y,Math.floor((y1-y0)*sy)));const p=cv.getContext('2d').getImageData(x,y,w,h).data;let strong=0;for(let i=0;i<p.length;i+=4){const a=p[i],b=p[i+1],c=p[i+2];if(Math.max(a,b,c)>120&&(Math.max(a,b,c)-Math.min(a,b,c)>45||Math.min(a,b,c)>150))strong++}return{samples:w*h,strong}},{...ed});
 await capture('editor-open');row.openImage=row.image;row.image=closedImage;await field.press('Escape');await field.waitFor({state:'hidden'});const after=await page.getByTestId(id).evaluate(e=>JSON.parse(e.dataset.lcRendered));assert.deepEqual(after,f);row.openCancel='PASS unchanged';
 assert.deepEqual(row.errors,[]);row.status='CAPTURED_PENDING_VISUAL_INSPECTION';
 }catch(e){row.error=String(e.stack||e);await capture('HOLD').catch(()=>{})}finally{await ctx.close()}
}
}finally{await browser.close();await new Promise(r=>server.server.close(r))}
report.status=report.rows.length===8&&report.rows.every(r=>r.status==='CAPTURED_PENDING_VISUAL_INSPECTION')?'CAPTURED_PENDING_REVIEW':'HOLD';fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));if(report.status==='HOLD')process.exitCode=1;
