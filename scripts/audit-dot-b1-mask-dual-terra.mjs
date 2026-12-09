import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const model='builder-composite-em-field',preset='misconception-lorentz-work',out='artifacts/dot-b1-mask-dual-terra';
fs.mkdirSync(out,{recursive:true});
const html=path.resolve(out,'n02.html');
execFileSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',model,'--preset',preset,'--out',html],{stdio:'inherit',timeout:150000});
const sha=b=>createHash('sha256').update(b).digest('hex'),source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const raw=fs.readFileSync(html);assert.ok(raw.length>0&&raw.length<=2500000);
const report={source,scope:'ONE existing classroom preset. Real POE mask blocks boundary input; restoring mask re-enables actual field-boundary drag in both hosts at t=0. No time stepping, physical trajectory, or other configurations.',file:{bytes:raw.length,sha256:sha(raw)},rows:[]};
const server=await startDistServer(),browser=await launchBrowser();
try { for(const host of ['web','file']) {
 const offline=host==='file',row={host,status:'HOLD',errors:[],images:[]};report.rows.push(row);
 const ctx=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,offline,locale:'zh-CN',serviceWorkers:'block'});
 const page=await ctx.newPage();page.setDefaultTimeout(15000);
 page.on('pageerror',e=>row.errors.push(e.message));
 page.on('request',q=>{if(/^https?:/i.test(q.url())&&(offline||!q.url().startsWith(server.origin+'/')))row.errors.push('external request')});
 await page.route('**/*',q=>/^https?:/i.test(q.request().url())&&(offline||!q.request().url().startsWith(server.origin+'/'))?q.abort():q.continue());
 const capture=async label=>{let name=host+'-'+label+'.png',b=await page.screenshot({path:path.join(out,name),animations:'disabled'});row.images.push({name,sha256:sha(b),bytes:b.length})};
 try {
  await page.goto(offline?pathToFileURL(html).href:server.origin+'/PhysForge/?model='+model+'&preset='+preset,{waitUntil:'domcontentloaded'});
  if(!offline){const sel=page.getByTestId('preset-select');await sel.waitFor();await sel.selectOption(preset);assert.equal(await sel.inputValue(),preset)}
  else assert.equal(new URL(page.url()).protocol,'file:');
  const canvas=page.getByTestId(offline?'sf-canvas':'simulation-canvas');
  const frameId=offline?'sf-canvas':'simulation-canvas',prefix=offline?'sf-param-':'param-slider-';
  const width=async()=>Number(await page.getByTestId(prefix+'fieldScale').inputValue());
  const snap=()=>canvas.evaluate(el=>({view:JSON.parse(el.dataset.b1Viewport||'null'),t:Number(el.dataset.b1Time),rect:el.getBoundingClientRect().toJSON()}));
  await page.waitForFunction(id=>{const el=document.querySelector('[data-testid="'+id+'"]');return !!el?.dataset.b1Viewport&&Number(el.dataset.b1Time)===0},frameId);
  assert.equal(await width(),1.5);const before=await snap();assert.equal(before.t,0);
  const screen=(x,y)=>{const v=before.view,r=before.rect,k=Math.min(v.width,v.height)*.24*v.scale;return {x:r.x+.45*v.width+v.offsetX+x*k,y:r.y+.5*v.height+v.offsetY-y*k}};
  const from=screen(1.5,.65),to=screen(1.9,.85);await capture('before');
  const mask=offline?page.getByRole('button',{name:'POE 遮罩'}):page.getByTestId('btn-poe-mask');
  const toggleMask=async()=>{if(!offline)await page.getByTestId('btn-tools-menu').click();await mask.click();if(!offline&&await page.getByTestId('tools-menu').isVisible())await page.getByTestId('btn-tools-menu').click();};
  await toggleMask();
  const scalar=page.getByTestId('direct-scalar-field-settings');await scalar.waitFor({state:'hidden'});
  await page.mouse.move(from.x,from.y);await page.mouse.down();try{await page.mouse.move(to.x,to.y,{steps:8});}finally{await page.mouse.up();}
  assert.equal(await width(),1.5);assert.equal((await snap()).t,0);await capture('masked-ignored-drag');
  await toggleMask();await scalar.waitFor({state:'visible'});assert.equal(await width(),1.5);
  assert.equal(await page.evaluate(({x,y,id})=>document.elementFromPoint(x,y)?.getAttribute('data-testid'),{...from,id:frameId}),frameId);
  await page.mouse.move(from.x,from.y);await page.waitForFunction(id=>getComputedStyle(document.querySelector('[data-testid="'+id+'"]')).cursor==='pointer',frameId);
  await page.mouse.down();try{await page.mouse.move(to.x,to.y,{steps:8});}finally{await page.mouse.up();}
  await page.waitForFunction(({id})=>Math.abs(Number(document.querySelector('[data-testid="'+id+'"]')?.value)-1.9)<1e-7,{id:prefix+'fieldScale'});
  assert.equal((await snap()).t,0);await capture('unmasked-actual-drag');
  row.before={t:before.t,width:1.5};row.masked={t:0,width:1.5};row.restoredActualDrag={t:0,width:await width()};
  assert.deepEqual(row.errors,[]);row.status='PASS_SCOPED_NATIVE_APPLY_RESTORE';
 }catch(e){row.error=String(e.stack||e);await capture('hold').catch(()=>{})}finally{await ctx.close()}
 }}finally{await browser.close();await new Promise(r=>server.server.close(r))}
report.status=report.rows.length===2&&report.rows.every(r=>r.status==='PASS_SCOPED_NATIVE_APPLY_RESTORE')?'PASS_SCOPED':'HOLD';
fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));if(report.status==='HOLD')process.exitCode=1;
