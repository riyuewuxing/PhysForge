import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { launchBrowser,startDistServer,selectPreset } from './visual-audit.mjs';
const host=process.argv[2], offline=host==='offline';
assert.ok(offline||host==='web');
const MODEL='exp-electrical-error-lab',PRESET='caliper-micrometer-drill';
const canvasId=offline?'sf-canvas':'simulation-canvas',out='artifacts/dot-direct-x02-presentation-'+host;
const html=process.env.PF_X02_PRESENTATION_HTML, source=process.env.GITHUB_SHA;
assert.match(source??'',/^[a-f0-9]{40}$/);
const digest=b=>createHash('sha256').update(b).digest('hex');
const report={source,host,scope:'Exact X02 caliper preset. App stage entry/exit on Web, normal native file surface measured independently. Reuse existing Web 1920 formula/readout gate; no device or new physics claim.',rows:[],status:'HOLD'};
fs.mkdirSync(out,{recursive:true});
if(offline){assert.ok(html);const b=fs.readFileSync(html);report.offlineHtml={path:html,sha256:digest(b),bytes:b.length};}
const server=offline?null:await startDistServer(),browser=await launchBrowser();
const cases=offline?[[1024,768],[1280,720],[1920,1080],[3840,2160]]:[[1024,768],[1280,720],[3840,2160]];
const pointIn=(b,p)=>p.x>=b.left&&p.x<b.right&&p.y>=b.top&&p.y<b.bottom;
function physical(v) {
  const d=v.state;
  return {mode:d.mode,t:d.t,N:d.N,targetV:d.targetV,targetM:d.targetM,instrument:d.instrument};
}
try {
  for(const [width,height] of cases) {
    let ctx,p;
    const row={viewport:{width,height},screenshots:[],errors:[],status:'HOLD'};
    report.rows.push(row);
    try{
      ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,locale:'zh-CN',offline,serviceWorkers:'block'});
      p=await ctx.newPage();p.setDefaultTimeout(12000);
      p.on('pageerror',e=>row.errors.push(e.message));
      p.on('request',r=>{if(/^https?:/.test(r.url())&&(!server||!r.url().startsWith(server.origin+'/')))row.errors.push(r.url());});
      const url=offline?pathToFileURL(path.resolve(html)).href:server.origin+'/PhysForge/?model='+MODEL;
      await p.goto(url);
      if(!offline){
        await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,MODEL);
        await selectPreset(p,PRESET,true);
      }
      await p.waitForFunction(id=>JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.electricalErrorRendered||'null')?.mode==='caliper-micrometer',canvasId);
      const canvas=p.getByTestId(canvasId);
      const read=()=>canvas.evaluate(c=>({state:JSON.parse(c.dataset.electricalErrorRendered),rect:c.getBoundingClientRect().toJSON(),w:c.width,h:c.height,vw:innerWidth,vh:innerHeight,dpr:devicePixelRatio}));
      const a=await read(), exact=physical(a);
      assert.equal(exact.mode,'caliper-micrometer');assert.equal(exact.t,0);assert.equal(exact.N,50);
      assert.equal(exact.targetV,23.46);assert.equal(exact.targetM,5.73);
      assert.ok(Math.abs(exact.instrument.vernierReadoutMm-Math.round(exact.targetV*50)/50)<1e-9);
      assert.ok(Math.abs(exact.instrument.microReadoutMm-Math.round(exact.targetM*100)/100)<1e-9);
      const snap=async label=>{
        const f=width+'-'+label+'.png',b=await p.screenshot({path:out+'/'+f,animations:'disabled'});
        row.screenshots.push({file:f,bytes:b.length,sha256:digest(b)});
      };
      if(!offline) {
        await p.getByTestId('btn-fullscreen-speech').click();
        await p.getByTestId('btn-exit-fullscreen-speech').waitFor({state:'visible'});
        await p.waitForFunction(()=>document.querySelector('[data-testid=app-shell]')?.dataset.appMode==='stage');
      }
      const b=await read(); assert.deepEqual(physical(b),exact);
      assert.equal(b.vw,width);assert.equal(b.vh,height);assert.equal(b.dpr,1);
      assert.ok(b.w>180&&b.h>180);
      const hit={};
      for(const k of ['caliperHandle','microHandle']){
        const v=b.state[k]; assert.ok(v&&Number.isFinite(v.x)&&Number.isFinite(v.y),k+' actually rendered');
        const pt={x:b.rect.left+v.x*b.rect.width/b.w,y:b.rect.top+v.y*b.rect.height/b.h};
        const on=await p.evaluate(({x,y})=>document.elementFromPoint(x,y)?.getAttribute('data-testid'),pt);
        hit[k]={...pt,on}; row.hits=hit;
        assert.ok(pointIn(b.rect,pt)&&pt.x>=0&&pt.y>=0&&pt.x<width&&pt.y<height,k+' lies on actual display');
        assert.equal(on,canvasId,k+' must not be covered by other UI');
        await p.mouse.move(pt.x,pt.y);
        await p.waitForFunction(id=>getComputedStyle(document.querySelector('[data-testid="'+id+'"]')).cursor==='pointer',canvasId);
      }
      row.capture={rect:b.rect,backing:[b.w,b.h],hits:hit,physics:exact};
      if(!offline){
        for(const id of ['fullscreen-title','fullscreen-controls']){
          const r=await p.getByTestId(id).boundingBox();assert.ok(r&&r.x>=0&&r.y>=0&&r.x+r.width<=width+1&&r.y+r.height<=height+1,id+' must fit the actual browser extent');
        }
      }
      await snap(offline?'actual-file-hit-check':'actual-stage-hit-check');
      if(!offline){
        await p.getByTestId('btn-exit-fullscreen-speech').click();
        await p.getByTestId('btn-fullscreen-speech').waitFor({state:'visible'});
        await p.waitForFunction(()=>document.querySelector('[data-testid=app-shell]')?.dataset.appMode==='studio');
        assert.deepEqual(physical(await read()),exact);await snap('actual-studio-return');
      }
      assert.deepEqual(row.errors,[]);row.status='PASS_SCOPED';
    }catch(e){
      row.failure=String(e.stack??e);
      if(p)try{const f=width+'-HOLD.png',b=await p.screenshot({path:out+'/'+f});row.screenshots.push({file:f,bytes:b.length,sha256:digest(b)});}catch{}
    }finally{if(ctx)await ctx.close();}
  }
}finally {
  report.status=report.rows.length===cases.length&&report.rows.every(x=>x.status==='PASS_SCOPED')?'PASS_SCOPED':'HOLD';
  fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));
  console.log(JSON.stringify(report.rows.map(({viewport,status,failure})=>({viewport,status,failure}))));
  await browser.close();if(server)await new Promise(r=>server.server.close(r));
  if(report.status==='HOLD')process.exitCode=1;
}
