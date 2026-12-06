import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from './visual-audit.mjs';

const model='builder-composite-em-field',out='artifacts/requalification-b1-callouts',dist='apps/web/dist';
const digest=b=>createHash('sha256').update(b).digest('hex');
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const stamp=dist+'/t02-build-provenance.json';
const build=fs.existsSync(stamp)?JSON.parse(fs.readFileSync(stamp,'utf8')):null;
if(build){
  const walk=p=>fs.readdirSync(p,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
    const f=path.join(p,e.name);return e.isDirectory()?walk(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),digest(fs.readFileSync(f))]];
  });
  assert.equal(build.distSha256,digest(JSON.stringify(walk(dist))));
  assert.equal(build.indexSha256,digest(fs.readFileSync(dist+'/index.html')));
  assert.equal(build.source,source);
  if(process.env.GITHUB_RUN_ID)assert.equal(build.run,process.env.GITHUB_RUN_ID);
}else assert.equal(process.env.PHYSFORGE_B1_UNSTAMPED_PREFLIGHT,'1','CI requires stamped source');
fs.mkdirSync(out,{recursive:true});
const {server,origin}=await startDistServer();
const rows=[],pageErrors=[],external=[];
const presets=['halfspace-rotating-circles','circle-scaling-circles','misconception-lorentz-work'];
const sizes=[[1024,768],[1440,900],[3840,2160]];
const overlaps=(a,b)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
let browser;
try{
  browser=await launchBrowser();
  for(const [width,height] of sizes)for(const theme of ['chalkboard','projector']){
    const ctx=await browser.newContext({viewport:{width,height},locale:'zh-CN',serviceWorkers:'block'});
    const page=await ctx.newPage();
    page.on('pageerror',e=>pageErrors.push(e.message));
    page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))external.push(r.url());});
    await page.goto(origin+'/PhysForge/?model='+model);
    await page.waitForFunction(()=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId==='builder-composite-em-field'&&document.querySelector('[data-testid=preset-select] option[value=circle-scaling-circles]'));
    if((await page.locator('html').getAttribute('data-theme'))!==theme){
      const toggle=page.getByTestId('btn-theme');
      if(!await toggle.isVisible())await page.getByTestId('btn-tools-menu').click();
      await toggle.click();
    }
    await page.waitForFunction(theme=>document.documentElement.dataset.theme===theme,theme);
    for(const id of presets){
      await selectPreset(page,id,true);
      await page.getByTestId('btn-fullscreen-speech').click();
      const canvas=page.getByTestId('simulation-canvas');
      await canvas.waitFor({state:'visible'});
      const play=page.locator('[data-testid="btn-play-pause"]:visible');
      assert.equal(await play.getAttribute('aria-label'),'运行');
      await play.click();
      await page.waitForFunction(()=>{
        const q=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.b1EventCallouts||'null');
        if(!q||q.pins.length!==2)return false;
        const button=[...document.querySelectorAll('[data-testid=btn-play-pause][aria-label=暂停]')].find(e=>e.getBoundingClientRect().width>0);
        button?.click();
        return !!button;
      },null,{timeout:20000});
      assert.equal(await play.getAttribute('aria-label'),'运行');
      await page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
      const m=await canvas.evaluate(c=>{
        const br=c.getBoundingClientRect();
        const reserved=['fullscreen-title','fullscreen-formula','fullscreen-controls','fullscreen-readouts'].flatMap(id=>{
          const e=document.querySelector('[data-testid="'+id+'"]');if(!e)return [];
          const r=e.getBoundingClientRect();
          if(!r.width||!r.height||getComputedStyle(e).visibility==='hidden')return [];
          return [{id,left:r.left-br.left,top:r.top-br.top,right:r.right-br.left,bottom:r.bottom-br.top}];
        });
        return {width:br.width,height:br.height,t:Number(c.dataset.b1Time),reserved,...JSON.parse(c.dataset.b1EventCallouts)};
      });
      const key=id+'-'+width+'x'+height+'-'+theme;
      const png=key+'.png';
      const sha256=digest(await page.screenshot({path:out+'/'+png}));
      rows.push({id,width,height,theme,png,sha256,metrics:m});
      const context=JSON.stringify({key,m});
      assert.equal(m.pins.length,2,context);
      assert.equal(m.callouts.length,2,context);
      assert.ok(m.t>0,context);
      for(const q of m.callouts){
        assert.ok(m.pins.some(p=>p.x===q.anchor.x&&p.y===q.anchor.y),context);
        const b=q.box;
        assert.ok(b.left>=8&&b.right<=m.width-8&&b.top>=8&&b.bottom<=m.height-8,context);
        assert.equal(q.trackHits,0,context);
        assert.ok(!m.reserved.some(r=>overlaps(b,r)),context);
      }
      assert.ok(!overlaps(m.callouts[0].box,m.callouts[1].box),context);
      await page.getByTestId('btn-exit-fullscreen-speech').click();
    }
    await ctx.close();
  }
  assert.deepEqual(pageErrors,[]);assert.deepEqual(external,[]);
} finally {
  fs.writeFileSync(out+'/report.json',JSON.stringify({source,build,browser:browser?.version(),rows,pageErrors,external},null,2));
  await browser?.close();await new Promise(resolve=>server.close(resolve));
}
