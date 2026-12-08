import assert from 'node:assert/strict';
import fs from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { launchBrowser,startDistServer,selectPreset } from './visual-audit.mjs';

const host=process.argv[2],offline=host==='offline';
assert.ok(offline||host==='web');
const id=offline?'sf-canvas':'simulation-canvas', model='em-lc-rlc-oscillation', preset='rlc-detuned-driven';
const source=process.env.GITHUB_SHA, out='artifacts/dot-direct-e09-presentation-'+host, html=process.env.PF_E09_PRESENTATION_HTML;
assert.match(source??'',/^[a-f0-9]{40}$/);
const digest=b=>createHash('sha256').update(b).digest('hex');
const report={source,host,preset,status:'HOLD',rows:[],scope:'Classroom LC stage entry/exit and actual frequency rail reachability. File-origin independent workbench, no playback or stock physics repetition.'};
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
  await p.waitForFunction(id=>JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.lcRendered||'null')?.driveOmega===4,id);
  const cv=p.getByTestId(id);
  const read=()=>cv.evaluate(c=>({s:JSON.parse(c.dataset.lcRendered),v:JSON.parse(c.dataset.lcView),r:c.getBoundingClientRect().toJSON(),w:innerWidth,h:innerHeight}));
  const before=await read();assert.equal(before.s.t,0);assert.equal(before.s.driveOmega,4);assert.equal(before.s.driveVoltAmpUm,10);assert.equal(before.s.currentI,0);
  if(!offline){
    await p.getByTestId('btn-fullscreen-speech').click();
    await p.getByTestId('btn-exit-fullscreen-speech').waitFor({state:'visible'});
    await p.waitForFunction(()=>document.querySelector('[data-testid=app-shell]')?.dataset.appMode==='stage');
  }
  const after=await read(), {v,r}=after;assert.deepEqual(after.s,before.s);assert.equal(after.w,width);assert.equal(after.h,height);
  const ppm=.24*Math.min(v.width,v.height)*v.scale;
  const world={x:-2.6+5.2*(4-1)/34,y:-2.18};
  const b={x:r.left+(.45*v.width+v.offsetX+world.x*ppm)*r.width/v.width,y:r.top+(.5*v.height+v.offsetY-world.y*ppm)*r.height/v.height};
  const hit=await p.evaluate(({x,y})=>document.elementFromPoint(x,y)?.getAttribute('data-testid'),b);
  row.nativeGeometry={point:b,hit,canvas:r,scale:v.scale};
  assert.ok(b.x>=0&&b.x<width&&b.y>=0&&b.y<height,'actual frequency rail point in screen');
  assert.equal(hit,id,'actual frequency rail point unoccluded');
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
