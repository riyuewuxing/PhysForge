import assert from 'node:assert/strict';
import fs from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { launchBrowser,startDistServer,selectPreset } from './visual-audit.mjs';

const host=process.argv[2],offline=host==='offline';
assert.ok(offline||host==='web');
const id=offline?'sf-canvas':'simulation-canvas', model='mech-block-conveyor', preset='conveyor-horizontal-startup';
const source=process.env.GITHUB_SHA, out='artifacts/dot-direct-m05-presentation-'+host, html=process.env.PF_M05_PRESENTATION_HTML;
assert.match(source??'',/^[a-f0-9]{40}$/);
const digest=b=>createHash('sha256').update(b).digest('hex');
const report={source,host,preset,status:'HOLD',rows:[],scope:'Classroom contact stage entry/exit and actual block/carrier vectors plus independent local scalar triggers. File-origin independent workbench, no playback or stock physics repetition.'};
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
  await p.waitForFunction(id=>JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.contactRendered||'null')?.mode==='conveyor',id);
  const cv=p.getByTestId(id);
  const read=()=>cv.evaluate(c=>({s:JSON.parse(c.dataset.contactRendered),v:JSON.parse(c.dataset.contactViewport),r:c.getBoundingClientRect().toJSON(),w:innerWidth,h:innerHeight}));
  const before=await read();assert.equal(before.s.t,0);assert.equal(before.s.vCarrier,4);assert.equal(before.s.vBlock,0);assert.equal(before.s.xBlock,0);
  if(!offline){
    await p.getByTestId('btn-fullscreen-speech').click();
    await p.getByTestId('btn-exit-fullscreen-speech').waitFor({state:'visible'});
    await p.waitForFunction(()=>document.querySelector('[data-testid=app-shell]')?.dataset.appMode==='stage');
  }
  const after=await read(), {v,r}=after;assert.deepEqual(after.s,before.s);assert.equal(after.w,width);assert.equal(after.h,height);
  const ppm=.24*Math.min(v.width,v.height)*v.scale;
  const project=(x,y)=>({x:r.left+(.45*v.width+v.offsetX+x*ppm)*r.width/v.width,y:r.top+(.5*v.height+v.offsetY-y*ppm)*r.height/v.height});
  const points={blockVelocity:project(0,.63),beltVelocity:project(1.2,-1.14)};
  row.nativeGeometry={points,canvas:r,scale:v.scale};
  for(const [name,pt] of Object.entries(points)){
    assert.ok(pt.x>=0&&pt.x<width&&pt.y>=0&&pt.y<height,name+' actual handle in screen');
    assert.equal(await p.evaluate(({x,y})=>document.elementFromPoint(x,y)?.getAttribute('data-testid'),pt),id,name+' actual canvas is unoccluded');
    await p.mouse.move(pt.x,pt.y);
    await p.waitForFunction(id=>getComputedStyle(document.querySelector('[data-testid="'+id+'"]')).cursor==='pointer',id,{timeout:5000});
  }
  for(const key of ['contact-block-properties','contact-conveyor-properties']){
    const group=p.getByTestId('direct-scalar-'+key);await group.waitFor({state:'visible'});
    const box=await group.boundingBox();assert.ok(box&&box.x>=0&&box.y>=0&&box.x+box.width<=width&&box.y+box.height<=height,'real local scalar trigger within viewport');
    assert.equal(await p.evaluate(({x,y})=>document.elementFromPoint(x,y)?.closest('[data-testid]')?.getAttribute('data-testid'),{x:box.x+box.width/2,y:box.y+box.height/2}),'direct-scalar-'+key);
  }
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
