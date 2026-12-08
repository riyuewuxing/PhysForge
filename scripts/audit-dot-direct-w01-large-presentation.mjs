import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const O='artifacts/dot-direct-w01-large-presentation',HTML='artifacts/direct-offline-html/w01-presentation.html';
const FILE_ONLY=process.argv.includes('--file-only');
const model='wave-vibration-coupling',preset='transverse-slope-rule',B='apps/web/dist';
const sha=b=>createHash('sha256').update(b).digest('hex');
const build=FILE_ONLY?null:JSON.parse(await fs.readFile(B+'/t02-build-provenance.json'));if(build){assert.equal(build.source,process.env.GITHUB_SHA);assert.equal(build.indexSha256,sha(await fs.readFile(B+'/index.html')));}
await fs.mkdir(O,{recursive:true});
const report={scope:'Actual W01 representative 1920x1080 app presentation and standalone large mode only; no repeated scalar/physical scenario.',build,fixture:{path:HTML,sha256:sha(await fs.readFile(HTML))},rows:[],status:'HOLD'};
const app=FILE_ONLY?null:await startDistServer(),browser=await launchBrowser();
async function run(host){
 const file=host==='file',cid=file?'sf-canvas':'simulation-canvas';
 const r={host,status:'HOLD',errors:[],shots:[]};report.rows.push(r);
 let ctx;
 try{
  ctx=await browser.newContext({viewport:{width:1920,height:1080},deviceScaleFactor:1,offline:file,serviceWorkers:'block',locale:'zh-CN'});
  await ctx.route('**/*',rt=>{const u=new URL(rt.request().url());if(/^https?:$/.test(u.protocol)&&(file||u.origin!==app.origin)){r.errors.push(u.href);return rt.abort();}return rt.continue();});
  const p=await ctx.newPage();p.on('pageerror',e=>r.errors.push(String(e)));p.on('console',m=>{if(m.type()==='error')r.errors.push(m.text());});
  const by=id=>p.getByTestId(id),c=by(cid);
  await p.goto(file?pathToFileURL(path.resolve(HTML)).href:app.origin+'/PhysForge/?model='+model,{waitUntil:'domcontentloaded'});
  if(file)assert.equal(new URL(p.url()).protocol,'file:');
  else{await p.waitForFunction(model=>document.querySelector('[data-testid="app-shell"]')?.getAttribute('data-model-id')===model,model);await by('preset-select').selectOption(preset);}
  const sample=()=>c.evaluate(el=>({wave:JSON.parse(el.dataset.waveRendered||'null'),view:JSON.parse(el.dataset.waveView||'null'),rect:el.getBoundingClientRect().toJSON()}));
  await p.waitForFunction(id=>{try{const e=document.querySelector('[data-testid="'+id+'"]');return JSON.parse(e.dataset.waveRendered).mode==='transverse'&&JSON.parse(e.dataset.waveView).scale>0;}catch{return false;}},cid);
  const before=await sample();assert.equal(before.wave.t,0);
  const button=file?p.getByRole('button',{name:'大屏模式',exact:true}):by('btn-fullscreen-speech');
  const oldBorder=file?await button.evaluate(el=>getComputedStyle(el).borderTopColor):null;await button.click();
  const exit=file?button:by('btn-exit-fullscreen-speech');
  if(!file)await by('fullscreen-title').waitFor({state:'visible'});
  else await p.waitForFunction(prior=>{const el=[...document.querySelectorAll('button')].find(e=>e.innerText.trim()==='大屏模式');
   return !!el&&getComputedStyle(el).borderTopColor!==prior;},oldBorder);
  await p.waitForTimeout(180);
  const large=await sample();assert.deepEqual(large.wave,before.wave,'presenting never changes the model physical sample');
  const box=large.rect;assert.ok(box.width>=1200&&box.height>=480&&box.left>=-2&&box.top>=-2&&box.right<=1922&&box.bottom<=1082,'actual canvas contained at large size'+JSON.stringify(box));
  if(!file){
   const f=by('fullscreen-formula');await f.waitFor({state:'visible'});
   const h=await f.boundingBox();assert.ok(h.width>200&&h.height>50);
   r.formula={text:(await f.innerText()).slice(0,380),rect:h,visible:true};
  }
  const shot=path.join(O,host+'-actual-large.png'),png=await p.screenshot({path:shot});r.shots.push({path:shot,sha256:sha(png)});
  await exit.click();
  if(!file)await by('fullscreen-title').waitFor({state:'hidden'});
  else await p.waitForFunction(prior=>{const el=[...document.querySelectorAll('button')].find(e=>e.innerText.trim()==='大屏模式');return !!el&&getComputedStyle(el).borderTopColor===prior;},oldBorder);
  const after=await sample();assert.deepEqual(after.wave,before.wave);
  assert.deepEqual(r.errors,[]);r.large={canvas:box,width:large.view.width,height:large.view.height,physicsPreserved:true};r.status='PASS_SCOPED_W01_ACTUAL_LARGE';
 }catch(e){r.failure=String(e?.stack||e);}
 finally{if(ctx)await ctx.close();}
}
try{await Promise.all(FILE_ONLY?[run('file')]:[run('web'),run('file')]);}finally{await browser.close();if(app)await new Promise(r=>app.server.close(r));}
report.status=report.rows.length===(FILE_ONLY?1:2)&&report.rows.every(r=>r.status.startsWith('PASS'))?(FILE_ONLY?'PASS_SCOPED_W01_PRESENTATION_FILE':'PASS_SCOPED_W01_PRESENTATION_BOTH'):'HOLD';
const content=JSON.stringify(report,null,2)+'\n';await fs.writeFile(O+'/report.json',content);await fs.writeFile(O+'/report.sha256',sha(Buffer.from(content))+'  report.json\n');
console.log(JSON.stringify({status:report.status,rows:report.rows.map(r=>[r.host,r.status,r.failure])}));if(report.status==='HOLD')process.exitCode=1;
