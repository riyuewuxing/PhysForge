import assert from 'node:assert/strict';
import fs from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { launchBrowser,startDistServer,selectPreset } from './visual-audit.mjs';

const host=process.argv[2],offline=host==='offline';
assert.ok(offline||host==='web');
const id=offline?'sf-canvas':'simulation-canvas', model='mech-kinematics-chase', preset='brake-safe-margin';
const source=process.env.GITHUB_SHA, out='artifacts/dot-direct-m01-presentation-'+host, html=process.env.PF_M01_PRESENTATION_HTML;
assert.match(source??'',/^[a-f0-9]{40}$/);
const digest=b=>createHash('sha256').update(b).digest('hex');
const report={source,host,preset,status:'HOLD',rows:[],scope:'Chase stage entry/exit and actual handle reachability only. File-origin measures workbench, not unrelated fullscreen UI. No physical device. No drag or playback replay.'};
fs.mkdirSync(out,{recursive:true});
if(offline){assert.ok(html);const b=fs.readFileSync(html);report.html={path:html,bytes:b.length,sha256:digest(b)};}
const site=offline?null:await startDistServer(), browser=await launchBrowser();
for(const [width,height] of [[1024,768],[1280,720],[1920,1080],[3840,2160]]){
 const row={width,height,status:'HOLD',images:[],errors:[]};report.rows.push(row);
 let ctx,p;
 async function screen(tag){const file=width+'-'+tag+'.png',b=await p.screenshot({path:out+'/'+file});row.images.push({file,bytes:b.length,sha256:digest(b)});}
 try {
  ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,locale:'zh-CN',offline,serviceWorkers:'block'});
  p=await ctx.newPage();p.setDefaultTimeout(12000);p.on('pageerror',e=>row.errors.push(e.message));
  p.on('request',r=>{if(/^https?:/.test(r.url())&&(!site||!r.url().startsWith(site.origin+'/')))row.errors.push(r.url());});
  await p.goto(offline?pathToFileURL(resolve(html)).href:site.origin+'/PhysForge/?model='+model);
  if(!offline){
    await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
    await selectPreset(p,preset,true);
  }
  await p.waitForFunction(id=>JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.chaseRendered||'null')?.xB===42,id);
  const cv=p.getByTestId(id);
  const read=()=>cv.evaluate(c=>({s:JSON.parse(c.dataset.chaseRendered),v:JSON.parse(c.dataset.chaseViewport),r:c.getBoundingClientRect().toJSON(),w:innerWidth,h:innerHeight}));
  const before=await read();assert.equal(before.s.t,0);assert.equal(before.s.xA,0);assert.equal(before.s.xB,42);assert.equal(before.s.vB,6);
  if(!offline){
    await p.getByTestId('btn-fullscreen-speech').click();
    await p.getByTestId('btn-exit-fullscreen-speech').waitFor({state:'visible'});
    await p.waitForFunction(()=>document.querySelector('[data-testid=app-shell]')?.dataset.appMode==='stage');
  }
  const after=await read(), {v,r}=after;assert.deepEqual(after.s,before.s);assert.equal(after.w,width);assert.equal(after.h,height);
  // In the authored classroom case the B car advances monotonically to x=102 m in the ten-second scene envelope.
  const lane=Math.max(30,58,42+6*10)*1.04*.085, ppm=.24*Math.min(v.width,v.height)*v.scale;
  const project=(x,y)=>({x:r.left+(.45*v.width+v.offsetX+x*ppm)*r.width/v.width,y:r.top+(.5*v.height+v.offsetY-y*ppm)*r.height/v.height});
  const a=project(0,lane),b=project(42,-lane);
  const pointHit=pt=>p.evaluate(({x,y})=>document.elementFromPoint(x,y)?.getAttribute('data-testid'),pt);
  row.nativeGeometry={a,b,hitB:await pointHit(b),canvas:r,scale:v.scale};
  assert.ok(a.x>=0&&a.x<width&&a.y>=0&&a.y<height,'model vehicle A is within the actual display');
  assert.ok(b.x>=0&&b.x<width&&b.y>=0&&b.y<height,'model vehicle B is within the actual display');
  assert.equal(await pointHit(b),id,'B car mark not occluded by panel or chrome');
  await p.mouse.move(b.x,b.y);
  await p.waitForFunction(id=>getComputedStyle(document.querySelector('[data-testid="'+id+'"]')).cursor==='pointer',id,{timeout:5000});
  if(!offline)for(const k of ['fullscreen-title','fullscreen-controls']){
    const box=await p.getByTestId(k).boundingBox();
    assert.ok(box&&box.x>=0&&box.y>=0&&box.x+box.width<=width+1&&box.y+box.height<=height+1,k+' on screen');
  }
  await screen(offline?'native-file-hit':'live-stage-hit');
  if(!offline){
    await p.getByTestId('btn-exit-fullscreen-speech').click();
    await p.waitForFunction(()=>document.querySelector('[data-testid=app-shell]')?.dataset.appMode==='studio');
    assert.deepEqual((await read()).s,before.s);await screen('studio-return');
  }
  assert.deepEqual(row.errors,[]);row.status='PASS_SCOPED';
 }catch(e){row.error=String(e.stack??e);if(p)try{await screen('hold')}catch{}}
 finally{if(ctx)await ctx.close();}
}
report.status=report.rows.length===4&&report.rows.every(r=>r.status==='PASS_SCOPED')?'PASS_SCOPED':'HOLD';
fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));
console.log(JSON.stringify(report.rows.map(x=>[x.width,x.status,x.error])));
await browser.close();if(site)await new Promise(r=>site.server.close(r));if(report.status==='HOLD')process.exitCode=1;
