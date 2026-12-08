import assert from 'node:assert/strict';
import fs from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { launchBrowser,startDistServer,selectPreset } from './visual-audit.mjs';
const host=process.argv[2],offline=host==='offline';assert.ok(offline||host==='web');
const id=offline?'sf-canvas':'simulation-canvas',model='mech-kinematics-chase',preset='brake-safe-margin';
const source=process.env.GITHUB_SHA,html=process.env.PF_M01_POE_HTML,out='artifacts/dot-direct-m01-poe-'+host;
assert.match(source??'',/^[a-f0-9]{40}$/);const h=b=>createHash('sha256').update(b).digest('hex');
const report={host,source,preset,status:'HOLD',images:[],errors:[],scope:'Real masked wheel and former object group no-op, genuine touch cancellation while captured, initial stock only.'};
fs.mkdirSync(out,{recursive:true});
if(offline){const b=fs.readFileSync(html);report.html={file:html,sha256:h(b),bytes:b.length};}
const site=offline?null:await startDistServer(),browser=await launchBrowser();
const ctx=await browser.newContext({viewport:{width:1440,height:900},offline,hasTouch:true,deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
const p=await ctx.newPage();p.setDefaultTimeout(12000);
p.on('pageerror',e=>report.errors.push(e.message));
p.on('request',r=>{if(/^https?:/.test(r.url())&&(!site||!r.url().startsWith(site.origin+'/')))report.errors.push(r.url());});
const cv=p.getByTestId(id);
const live=()=>cv.evaluate(c=>({state:JSON.parse(c.dataset.chaseRendered),view:JSON.parse(c.dataset.chaseViewport),rect:c.getBoundingClientRect().toJSON()}));
const signature=x=>({state:x.state,camera:[x.view.scale,x.view.offsetX,x.view.offsetY]});
const same=(a,b)=>assert.deepEqual(signature(a),signature(b));
async function snap(name){const file=name+'.png',b=await p.screenshot({path:out+'/'+file});report.images.push({file,sha256:h(b),bytes:b.length});}
try{
 await p.goto(offline?pathToFileURL(resolve(html)).href:site.origin+'/PhysForge/?model='+model);
 if(!offline){
  await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
  await selectPreset(p,preset,true);
 }
 await p.waitForFunction(id=>JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.chaseRendered||'null')?.xB===42,id);
 const before=await live();assert.equal(before.state.t,0);assert.equal(before.state.vB,6);
 const group=p.getByTestId('direct-scalar-chase-b-initial-inputs');await group.waitFor({state:'visible'});
 const r=await group.boundingBox();assert.ok(r);
 const former={x:r.x+r.width/2,y:r.y+r.height/2};
 const reveal=p.getByRole('button',{name:offline?'POE 预测阶段 · 点击揭晓观察':'揭晓观察（Observe）',exact:true});
 if(offline)await p.getByRole('button',{name:'POE 遮罩',exact:true}).click();else {
  await p.getByTestId('btn-tools-menu').click();
  await p.getByTestId('btn-poe-mask').click();
 }
 await reveal.waitFor({state:'visible'});await group.waitFor({state:'hidden'});same(await live(),before);
 const maskTest=await p.evaluate(({file,x,y})=>{
  const b=file?[...document.querySelectorAll('button')].find(e=>e.textContent.trim()==='POE 预测阶段 · 点击揭晓观察')?.parentElement:document.querySelector('[data-testid="poe-mask-overlay"]');
  if(!b)return null;
  const hit=document.elementFromPoint(x,y);return {inside:b.contains(hit)&&!(hit instanceof Element&&Boolean(hit.closest('button'))),testid:hit?.getAttribute('data-testid')};
 },{file:offline,...former});
 assert.equal(maskTest?.inside,true,'former group location is covered by actual prediction overlay, not reveal control');
 await p.evaluate(file=>{
  const b=file?[...document.querySelectorAll('button')].find(e=>e.textContent.trim()==='POE 预测阶段 · 点击揭晓观察')?.parentElement:document.querySelector('[data-testid="poe-mask-overlay"]');
  window.__m01PoeTrace=[];
  for(const type of ['pointerdown','wheel','click','pointermove','gotpointercapture','lostpointercapture','pointercancel'])document.addEventListener(type,e=>{
   if(window.__m01PoeTrace.length<500)window.__m01PoeTrace.push({type,trust:e.isTrusted,masked:b?.contains(e.target),canvas:e.target?.getAttribute?.('data-testid'),pointer:e.pointerType,pid:e.pointerId});
  },true);
 },offline);
 await p.mouse.click(former.x,former.y);
 await p.mouse.wheel(0,-140);
 await p.waitForTimeout(120);same(await live(),before);assert.equal(await group.isVisible(),false);
 await snap('masked-noop');
 await reveal.click();await group.waitFor({state:'visible'});same(await live(),before);
 const {rect,v}= {rect:before.rect,v:before.view},pm=.24*Math.min(v.width,v.height)*v.scale;
 const lane=102*1.04*.085;
 const target={x:rect.left+(.45*v.width+v.offsetX+42*pm)*rect.width/v.width,y:rect.top+(.50*v.height+v.offsetY+lane*pm)*rect.height/v.height,id:1};
 assert.equal(await p.evaluate(({x,y})=>document.elementFromPoint(x,y)?.getAttribute('data-testid'),target),id);
 const dev=await ctx.newCDPSession(p);
 await dev.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[target]});
 await dev.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...target,y:target.y+3}]});
 await dev.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
 const trace=await p.evaluate(()=>window.__m01PoeTrace);
 report.trace=trace;
 assert.ok(trace.some(x=>x.trust&&x.masked&&x.type==='wheel'));
 assert.ok(trace.some(x=>x.trust&&x.masked&&x.type==='pointerdown'));
 const down=trace.find(x=>x.trust&&x.canvas===id&&x.pointer==='touch'&&x.type==='pointerdown');assert.ok(down);
 for(const t of ['gotpointercapture','pointercancel','lostpointercapture'])assert.ok(trace.some(x=>x.trust&&x.pid===down.pid&&x.type===t),'actual active '+t);
 same(await live(),before);
 await snap('revealed-canceled-stable');report.signature=signature(before);
 assert.deepEqual(report.errors,[]);report.status='PASS_SCOPED';
}catch(e){report.error=String(e.stack??e);report.trace=await p.evaluate(()=>window.__m01PoeTrace||[]).catch(()=>[]);try{await snap('hold')}catch{}process.exitCode=1;}
finally{
 fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));console.log(JSON.stringify({host,status:report.status,error:report.error}));
 await ctx.close();await browser.close();if(site)await new Promise(r=>site.server.close(r));
}
