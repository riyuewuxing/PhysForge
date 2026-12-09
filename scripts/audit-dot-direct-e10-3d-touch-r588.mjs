import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const out='artifacts/dot-direct-e10-3d-touch-r588', sel='[data-testid="three-stage-container"]';
const sha=b=>createHash('sha256').update(b).digest('hex');
fs.mkdirSync(out,{recursive:true});
const report={source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),scope:'One existing ideal uniform-field classroom preset. Trusted native touch ray uses the earlier verified central line anchor, then two real simultaneous native touch contacts zoom the ordinary WebGL camera without changing the initial physical state. No edits, replay, hardware, real apparatus or other scopes.',cases:{},images:[],errors:[]};
assert.equal(process.env.GITHUB_SHA||report.source,report.source);
const {server,origin}=await startDistServer();
let browser,ctx;
const snap=async (page,stem)=>{
  const b=await page.screenshot({path:path.join(out,stem+'.png'),animations:'disabled'});
  report.images.push({name:stem+'.png',sha256:sha(b),size:b.length});
};
try {
  browser=await launchBrowser();
  ctx=await browser.newContext({viewport:{width:1440,height:900},hasTouch:true,deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
  const page=await ctx.newPage();
  page.setDefaultTimeout(13000);
  page.on('pageerror',e=>report.errors.push(e.message));
  page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))report.errors.push('external '+r.url());});
  await page.addInitScript(()=>{
    window.__pfE10Touch=[];
    for(const type of ['pointerdown','pointerup','pointercancel','touchstart','touchend','touchmove']){
      document.addEventListener(type,e=>{
        if(!(e.target instanceof HTMLCanvasElement)||!e.target.closest('[data-testid="three-stage-container"]'))return;
        window.__pfE10Touch.push({type,trusted:e.isTrusted,pointerType:e.pointerType||null,primary:e.isPrimary??null,contacts:e.touches?.length??null,x:e.clientX??null,y:e.clientY??null});
      },true);
    }
  });
  await page.goto(origin+'/PhysForge/?model=em-3d-magnetic-fields',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId==='em-3d-magnetic-fields');
  await page.getByTestId('preset-select').selectOption('uniform-negative-field');
  const stage=page.getByTestId('three-stage-container');
  if(!(await stage.isVisible()))await page.getByTestId('btn-view-3d').click();
  await page.waitForFunction(sel=>{
    const e=document.querySelector(sel),f=JSON.parse(e?.dataset.magneticRendered||'null');
    return Number(e?.dataset.morphT)===0&&f?.geometryType==='uniform-helix'&&f.t===0&&f.uniformBz===-4;
  },sel);
  const read=()=>stage.evaluate(e=>({initial:JSON.parse(e.dataset.magneticRendered),projection:JSON.parse(e.dataset.e10ParticleProjection||'null'),automatic:e.dataset.e10AutoFit,canvas:e.querySelector('canvas').getBoundingClientRect().toJSON()}));
  const baseline=await read();
  const button=page.getByTestId('e10-spatial-pick');
  await button.tap();
  const p={x:757,y:493};
  assert.equal(await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.matches('[data-testid="three-stage-container"] canvas'),p),true,'recorded visible central line has native canvas hit');
  await page.touchscreen.tap(p.x,p.y);
  const owner=page.getByTestId('e10-spatial-selected');
  await owner.waitFor({state:'visible'});
  assert.equal(await owner.getAttribute('aria-label'),'匀强磁场');
  assert.equal(await page.getByTestId('e10-spatial-value-uniformBz').inputValue(),'-4');
  const raw=await page.evaluate(()=>window.__pfE10Touch.slice());
  const hit=raw.find(e=>e.type==='pointerdown'&&e.trusted&&e.pointerType==='touch'&&e.primary&&Math.hypot(e.x-p.x,e.y-p.y)<=1);
  assert.ok(hit,'native trusted touch ray reached the true canvas');
  assert.deepEqual((await read()).initial,baseline.initial);
  report.cases.touch={status:'PASS_SCOPED',hit,inputUnchanged:true};
  await snap(page,'touch-real-central-field-owner');
  await owner.getByRole('button',{name:'关闭',exact:true}).tap();
  assert.equal(await button.getAttribute('aria-pressed'),'false');
  await page.evaluate(()=>{window.__pfE10Touch=[];});
  const before=await read(), box=before.canvas;
  const xy=(x,y,id)=>({x:Math.round(box.left+box.width*x),y:Math.round(box.top+box.height*y),id});
  const start=[xy(.35,.22,5),xy(.52,.22,6)],end=[xy(.25,.22,5),xy(.62,.22,6)];
  assert.ok(await page.evaluate(points=>points.every(p=>document.elementFromPoint(p.x,p.y)?.matches('[data-testid="three-stage-container"] canvas')),[...start,...end]),'all real pinch points are unobstructed canvas positions');
  const target=await ctx.newCDPSession(page);
  const send=(type,touchPoints)=>target.send('Input.dispatchTouchEvent',{type,touchPoints});
  await send('touchStart',[start[0]]);
  await send('touchStart',start);
  await send('touchMove',end);
  await send('touchEnd',[]);
  await target.detach();
  const touch=await page.evaluate(()=>window.__pfE10Touch.slice());
  assert.ok(touch.some(e=>e.type==='touchstart'&&e.trusted&&e.contacts===2),'native browser trace exposes two concurrent contacts');
  await page.waitForFunction(sel=>document.querySelector(sel)?.dataset.e10AutoFit==='false',sel);
  const after=await read();
  assert.deepEqual(after.initial,before.initial);
  assert.ok(before.automatic==='true'&&after.automatic==='false','actual ordinary camera gained manual touch ownership');
  assert.ok(Math.abs(after.projection.radiusPx-before.projection.radiusPx)>.35,'real camera zoom changes painted particle scale instead of pretending to pinch');
  report.cases.pinch={status:'PASS_SCOPED',touch,before:before.projection,after:after.projection};
  await snap(page,'native-two-contact-camera');
  report.status=report.errors.length?'HOLD':'PASS_SCOPED';
}catch(e){
  report.status='HOLD';report.errors.push(String(e.stack||e));
}finally{
  fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));
  if(ctx)await ctx.close();if(browser)await browser.close();
  await new Promise(r=>server.close(r));
  if(report.status!=='PASS_SCOPED')process.exitCode=1;
}
