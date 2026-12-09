// E01 scoped audit: only the authored uniform-three-point classroom preset, paused at t=0.
// New coverage is a real non-mouse boundary check, not a normal-vector, charge or dynamics replay.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { launchBrowser,startDistServer } from './visual-audit.mjs';

const source=process.env.GITHUB_SHA;
const only=process.env.PF_E01_HOST;
assert.ok(only===undefined||['web','file'].includes(only));
const hosts=only?[only]:['web','file'];
assert.match(source??'',/^[a-f0-9]{40}$/,'exact public source SHA required');
const model='em-electrostatic-field',preset='uniform-three-point-trisection',fixture='artifacts/e01-boundary-fixture/e01-uniform.html';
const out='artifacts/e01-touch-boundary',vp={width:390,height:844},touchRadius=22;
const sha=b=>createHash('sha256').update(b).digest('hex');
const html=fs.readFileSync(fixture);
const report={source,baseline:'7c15d83a0d898798d590fa0aa914c2d84d22672d',run:process.env.GITHUB_RUN_ID,
  preset,viewport:vp,file:{bytes:html.length,sha256:sha(html)},rows:[],images:{},errors:[],
  scope:'same stock on both hosts, Chromium trusted touch; physical dot vs short/zero fallback vs outside capture; no live time, sign or model change'};
fs.mkdirSync(out,{recursive:true});
const srv=await startDistServer(),browser=await launchBrowser();
report.chromium=browser.version();

function close(a,b,eps=1e-8){return Math.abs(a-b)<=eps;}
const nextPaint=page=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
const p=(x,y)=>({x,y});
function posFrom(frame,view,rect){
  const ppm=Math.min(view.width,view.height)*.24*view.scale;
  return {center:p(rect.x+(.45*view.width+view.offsetX+frame.px*ppm)*rect.width/view.width,
                   rect.y+(.5*view.height+view.offsetY-frame.py*ppm)*rect.height/view.height),
      ppx:ppm*rect.width/view.width,ppy:ppm*rect.height/view.height};
}
function physicalDiff(a,b){
  return [...new Set([...Object.keys(a),...Object.keys(b)])].filter(k=>!Object.is(a[k],b[k]));
}
async function capture(r,name){
  const file=r.host+'-'+name+'.png', bytes=await r.page.screenshot({path:path.join(out,file),animations:'disabled'});
  assert.equal(bytes.readUInt32BE(16),vp.width);assert.equal(bytes.readUInt32BE(20),vp.height);
  report.images[file]={bytes:bytes.length,sha256:sha(bytes)};
  return file;
}
async function panel(r,open){
  if(r.file){
    const t=r.page.getByTestId('sf-toggle-parameters');
    if((await t.getAttribute('aria-expanded')==='true')!==open)await t.click();
    assert.equal(await t.getAttribute('aria-expanded'),open?'true':'false');return;
  }
  const mounted=r.page.getByTestId('right-control-panel');
  if(open){
    if(!await mounted.isVisible()){
      await r.page.getByTestId('btn-tools-menu').click();
      await r.page.getByTestId('btn-tools-parameter-panel').click();
    }
    await mounted.waitFor({state:'visible'});
    const disclosure=mounted.locator('details').filter({hasText:'更多参数与图层'}).first();
    if(await disclosure.count()&&!(await disclosure.evaluate(node=>node.open)))await disclosure.locator('summary').click();
  } else if(await mounted.isVisible()) {
    await r.page.getByTestId('btn-close-parameter-panel').click();
    await mounted.waitFor({state:'hidden'});
  }
}
async function set(r,k,value){
  const ctl=r.page.getByTestId((r.file?'sf-param-':'param-slider-')+k);
  await ctl.scrollIntoViewIfNeeded();await ctl.focus();
  const step=Number(await ctl.getAttribute('step')), before=Number(await ctl.inputValue());
  const n=Math.round((value-before)/step);
  assert.ok(step>0&&close(before+n*step,value));
  for(let i=0;i<Math.abs(n);i++)await ctl.press(n>0?'ArrowRight':'ArrowLeft');
  const read=Number(await ctl.inputValue());
  assert.ok(close(read,value),k+' actual keyboard control mismatch: '+read+' != '+value);
  const label=r.file?await ctl.locator('xpath=..').locator('span.font-mono').innerText():
    await r.page.getByTestId('param-value-'+k).innerText();
  const shown=Number(label.match(/[-+]?\d+(?:\.\d+)?/)?.[0]);
  assert.ok(close(shown,value),k+' user-facing readback mismatch: '+label);
}
async function snap(r){
  const {frame,view,rect}=await r.canvas.evaluate(c=>{
    const b=c.getBoundingClientRect();
    return {frame:JSON.parse(c.dataset.electroRendered),view:JSON.parse(c.dataset.electroView),
      rect:{x:b.x,y:b.y,width:b.width,height:b.height}};
  });
  assert.equal(frame.t,0);assert.equal(frame.mode,'uniform-three-point');
  return {frame,view,rect,...posFrom(frame,view,rect)};
}
async function paintAt(r,pos){
  return r.canvas.evaluate((c,q)=>{
    const b=c.getBoundingClientRect(), ctx=c.getContext('2d');
    const x=Math.round((q.x-b.x)*c.width/b.width),y=Math.round((q.y-b.y)*c.height/b.height);
    const seen=new Set();let green=0;
    for(let j=-2;j<=2;j++)for(let i=-2;i<=2;i++){
      const d=ctx.getImageData(x+i,y+j,1,1).data;seen.add(Array.from(d).join(','));
      if(d[3]>=100&&d[1]>75&&d[1]>d[0]*1.25&&d[1]>d[2]*1.08)green++;
    }
    const top=document.elementFromPoint(q.x,q.y);
    return {green,topCanvas:top===c,topTestId:top?.getAttribute('data-testid')??null,palette:seen.size};
  },pos);
}
async function touch(r,a,b){
  await r.page.evaluate(()=>{window.e01TouchBoundary=[];});
  const pt=(x,y)=>({x,y,id:11,radiusX:3,radiusY:3,force:1});
  await r.cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[pt(a.x,a.y)]});
  for(let i=1;i<=8;i++)await r.cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[
    pt(a.x+(b.x-a.x)*i/8,a.y+(b.y-a.y)*i/8)]});
  await r.cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await nextPaint(r.page);
  const es=await r.page.evaluate(()=>window.e01TouchBoundary);
  assert.ok(es.find(e=>e.event==='pointerdown')&&es.find(e=>e.event==='pointerup')&&es.filter(e=>e.event==='pointermove').length>=4,
    'non-mouse input did not reach Canvas');
  assert.ok(es.every(e=>e.trusted&&e.type==='touch'&&e.id===es[0].id),'must be trusted browser touch in one captured gesture');
  assert.ok(Math.hypot(es[0].x-a.x,es[0].y-a.y)<1.5,'touch did not hit measured coordinate');
  return es;
}
async function setFallback(r,target, y0=.5){
  await panel(r,true);await set(r,'v0x',target.x);await set(r,'v0y',target.y);await set(r,'startY',y0);
  await panel(r,false);await r.canvas.scrollIntoViewIfNeeded();await nextPaint(r.page);
  const s=await snap(r);assert.ok(close(s.frame.vx,target.x)&&close(s.frame.vy,target.y)&&close(s.frame.py,y0));
  assert.ok(close(s.frame.ek,.5*(target.x**2+target.y**2)),'live rendered initial kinetic readback');
  return s;
}
async function probe(r,name,pick,positive=null){
  const before=await snap(r),q=pick(before),distance=Math.hypot(q.x-before.center.x,q.y-before.center.y);
  const pixel=await paintAt(r,q);
  assert.ok(pixel.topCanvas,name+' is covered by '+pixel.topTestId);
  const dotRadius=Math.max(3,.04*before.ppx);
  if(name==='inside-dot'){assert.ok(distance<=dotRadius&&pixel.green>0,'inside must have genuine visible dot paint');}
  else {assert.ok(distance>dotRadius+3&&pixel.green===0,'empty-start sample must be beyond dot and unpainted');}
  if(name==='outside-22')assert.ok(distance>touchRadius+3);
  if(name==='empty-touch-annulus')assert.ok(distance<touchRadius-1&&distance>14);
  const target=p(q.x,q.y-Math.max(18,before.ppy*.24)), events=await touch(r,q,target), after=await snap(r);
  const diff=physicalDiff(before.frame,after.frame), viewDelta={x:after.view.offsetX-before.view.offsetX,y:after.view.offsetY-before.view.offsetY};
  const y0Changed=!close(before.frame.py,after.frame.py);
  assert.ok(close(before.frame.vx,after.frame.vx)&&close(before.frame.vy,after.frame.vy),'disappeared arrow changed velocity');
  if(positive===true)assert.ok(y0Changed,'visible origin no longer moves y0');
  if(positive===false)assert.deepEqual(diff,[],'outside capture changed model rather than only pan');
  if(positive===false)assert.ok(Math.hypot(viewDelta.x,viewDelta.y)>1,'empty background native touch did not pan');
  return {name,requestedCss:q,originCss:before.center,distanceCss:distance,physicalDotRadius:dotRadius,pixel,
    before:{x:before.frame.px,y:before.frame.py,vx:before.frame.vx,vy:before.frame.vy,t:0},
    after:{x:after.frame.px,y:after.frame.py,vx:after.frame.vx,vy:after.frame.vy,t:0},
    changedKeys:diff,viewDelta,events,y0Changed};
}
try{
  for(const host of hosts){
    const file=host==='file',id=file?'sf-canvas':'simulation-canvas';
    const ctx=await browser.newContext({viewport:vp,deviceScaleFactor:1,locale:'zh-CN',hasTouch:true,offline:file,serviceWorkers:'block'});
    const page=await ctx.newPage();page.setDefaultTimeout(12500);
    const r={file,host,page,canvas:page.getByTestId(id),cdp:await ctx.newCDPSession(page)};
    const hostErrors=[];page.on('pageerror',e=>hostErrors.push(e.message));
    page.on('request',q=>{if(/^https?:/.test(q.url())&&(file||!q.url().startsWith(srv.origin+'/')))hostErrors.push('external '+q.url());});
    try{
      await page.goto(file?pathToFileURL(path.resolve(fixture)).href:srv.origin+'/PhysForge/?model='+model+'&preset='+preset,{waitUntil:'domcontentloaded'});
      if(file)await page.waitForFunction(k=>document.querySelector('[data-preset-id="'+k+'"]')?.getAttribute('aria-pressed')==='true',preset);
      else assert.equal(new URL(page.url()).searchParams.get('preset'),preset);
      await page.waitForFunction(id=>{const n=document.querySelector('[data-testid="'+id+'"]');const f=JSON.parse(n?.dataset.electroRendered??'null');return f?.t===0&&f?.mode==='uniform-three-point'&&f.vx===1&&f.vy===0&&!!n?.dataset.electroView;},id);
      await page.evaluate(id=>{
        const c=document.querySelector('[data-testid="'+id+'"]');
        window.e01TouchBoundary=[];
        for(const event of ['pointerdown','pointermove','pointerup','pointercancel'])document.addEventListener(event,e=>{
          if(e.target===c)window.e01TouchBoundary.push({event,x:e.clientX,y:e.clientY,tracked:c.hasPointerCapture(e.pointerId),
            type:e.pointerType,trusted:e.isTrusted,id:e.pointerId});
        },true);
      },id);
      for(const [mode,v] of [['zero',p(0,0)],['short',p(.8,.4)]]){
        const result={host,mode,ua:await page.evaluate(()=>navigator.userAgent),velocity:v,probes:[],images:[]};report.rows.push(result);
        try{
          const b=await setFallback(r,v);
          result.images.push(await capture(r,mode+'-before'));
          const orig=s=>s.center;
          const off=(s,gap)=>p(s.center.x+gap,s.center.y);
          result.probes.push(await probe(r,'outside-22',s=>off(s,28),false));
          result.probes.push(await probe(r,'inside-dot',orig,true));
          await setFallback(r,v);
          result.probes.push(await probe(r,'empty-touch-annulus',s=>off(s,18)));
          result.images.push(await capture(r,mode+'-annulus-after'));
          if(mode==='short'){
            await setFallback(r,v);
            const tip=s=>p(s.center.x+v.x*.18*s.ppx,s.center.y-v.y*.18*s.ppy);
            const current=await snap(r);
            result.nominalTipGapCss=Math.hypot(tip(current).x-current.center.x,tip(current).y-current.center.y);
            if(await paintAt(r,tip(current)).then(c=>c.topCanvas&&c.green===0)&&result.nominalTipGapCss>Math.max(3,.04*current.ppx)+3){
              result.probes.push(await probe(r,'hidden-short-tip',tip));
              result.images.push(await capture(r,mode+'-tip-after'));
            } else result.nominalTipHold='nominal endpoint too near actual dot or not exposed; empty annulus measured separately';
          }
          await setFallback(r,p(1,0));
          result.status='MEASURED';
        }catch(err){result.error=String(err.stack??err);result.status='HOLD';}
      }
    } catch(e){report.errors.push(host+': '+String(e.stack??e));}
    finally{report.errors.push(...hostErrors.map(e=>host+': '+e));await ctx.close();}
  }
} finally {await browser.close();await new Promise(r=>srv.server.close(r));}
report.status=report.rows.length===hosts.length*2&&report.rows.every(x=>x.status==='MEASURED')&&report.errors.length===0?'MEASURED':'HOLD';
const serial=JSON.stringify(report,null,2)+'\n';
fs.writeFileSync(path.join(out,'report.json'),serial);
console.log('E01_BOUNDARY_REPORT_SHA256 '+sha(serial));
console.log('E01_BOUNDARY_REPORT_JSON '+JSON.stringify(report));
for(const host of hosts){
  for(const phase of ['before','annulus-after','tip-after']){
  const name=host+'-short-'+phase+'.png';
  // Exact original evidence in the existing public-run log additionally allows normal
  // connector retrieval without involving a branch writer or needing user/device login.
  if(!report.images[name])continue;
  const chunks=fs.readFileSync(path.join(out,name)).toString('base64').match(/.{1,3000}/g);
  chunks.forEach((s,i)=>console.log('E01_REVIEW_PNG '+name+' '+i+' '+chunks.length+' '+s));
  }
}
if(report.status!=='MEASURED')process.exitCode=1;
