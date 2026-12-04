import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { launchBrowser, selectPreset, startDistServer } from './visual-audit.mjs';

const MODEL='mech-constrained-velocity', PRESET='dual-rope-asymmetric';
const OUT=path.resolve('artifacts/v4-m03-luna-a-dual-print'), DIST=path.resolve('apps/web/dist');
const BEFORE=path.resolve('artifacts/dual-print-before');
const sha=(b)=>createHash('sha256').update(b).digest('hex');
const hashFile=(f)=>sha(fs.readFileSync(f));
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
const list=(dir)=>fs.readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(d=>{
  const p=path.join(dir,d.name);return d.isDirectory()?list(p):[[path.relative(DIST,p),hashFile(p)]];
});
const expectedBaseline='6a600e24fd3bc11d3120ac316f2ad7a87b282895';
const r={status:'STARTED',model:MODEL,preset:PRESET,proofHead:process.env.PROOF_HEAD,base:git('rev-parse','HEAD'),
  changedProductPaths:git('diff','--name-only').split('\n'),stageBlob:git('rev-parse','HEAD:apps/web/src/components/SimulationStage.tsx'),
  pluginBlob:git('hash-object','simulations/mech-constrained-velocity/plugin.ts'),
  testBlob:git('hash-object','simulations/mech-constrained-velocity/engine.test.ts'),
  baselineRun:47399239815,baselineArtifact:15874028458,baselineZipSha:'114aaf207708386b594de36ab580a37e3c2e3d9025986baca0ca1f93fcdb4e0a',
  distInventory:list(DIST),buildIndexSha:hashFile(path.join(DIST,'index.html')),cases:[]};
r.buildDistSha=sha(JSON.stringify(r.distInventory));
fs.mkdirSync(OUT,{recursive:true});
const read=canvas=>canvas.evaluate(e=>JSON.parse(e.dataset.constrainedRendered||'null'));
const facts=s=>({
  geometry:[...s.querySelectorAll('path,line,circle,rect,polygon,polyline')].map(e=>[e.localName,[...e.attributes].map(a=>[a.name,a.value]).sort()]),
  captions:[...s.querySelectorAll('text')].map(e=>[e.textContent,[...e.attributes].map(a=>[a.name,a.value]).sort()]),
  viewBox:s.getAttribute('viewBox')
});
const calc=(s,t)=>{
  const l0=Math.sqrt(4.5),l1=l0-1.5*t,l2=l0-.9*t;
  const x=(9+l1*l1-l2*l2)/6,y=-Math.sqrt(l1*l1-x*x);
  for(const [k,expected] of [['t',t],['xA',x],['yA',y],['ropeLength1M',l1],['ropeLength2M',l2],['projection1',1.5],['projection2',.9]])
    assert.ok(Math.abs(s?.[k]-expected)<1e-10,k+' differs from independent two-circle model: '+JSON.stringify({expected,actual:s?.[k]}));
  assert.equal(s.mode,'dual-rope-pull');assert.equal(s.terminal,0);
};
let browser,server;
try {
  assert.equal(r.base,expectedBaseline);
  assert.equal(r.stageBlob,'5c9a14bc0055a5c353afc19150d561fc71b65791');
  assert.deepEqual(r.changedProductPaths,['simulations/mech-constrained-velocity/engine.test.ts','simulations/mech-constrained-velocity/plugin.ts']);
  const prior=fs.readFileSync(path.join(BEFORE,'dual-user-export.svg'));
  const priorReport=JSON.parse(fs.readFileSync(path.join(BEFORE,'report.json'),'utf8'));
  assert.equal(sha(prior),'e428cf153bb9499a24d5a56fd79c4f0b001e33b4590df13b36b6e3a1e9ca7dc5');
  assert.equal(hashFile(path.join(BEFORE,'report.json')),'816b53fa92c47540e4770ff6e50026f655d77a69b4519490bbdf85bb48cda97f');
  assert.equal(priorReport.cases['instruments-and-svg'].actualLabelOverlaps.length,1);
  const web=await startDistServer();server=web.server;
  browser=await launchBrowser();r.browser=browser.version();
  for(const steps of [0,3]){
    const c={steps,outerErrors:[],pageErrors:[],status:'STARTED'};r.cases.push(c);
    const ctx=await browser.newContext({viewport:{width:1280,height:720},deviceScaleFactor:1,locale:'zh-CN',
      serviceWorkers:'block',acceptDownloads:true});
    const p=await ctx.newPage();p.setDefaultTimeout(10000);
    const stem=steps?'early-t005':'initial-t0';
    p.on('pageerror',e=>c.pageErrors.push(e.message));
    p.on('request',e=>{if(/^https?:/.test(e.url())&&!e.url().startsWith(web.origin+'/'))c.outerErrors.push(e.url());});
    try {
      await p.goto(web.origin+'/PhysForge/?model='+MODEL);
      await p.waitForFunction(id=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===id,MODEL);
      await p.getByTestId('preset-select').waitFor({state:'visible'});
      await selectPreset(p,PRESET,true);
      const canvas=p.getByTestId('simulation-canvas');
      await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.constrainedRendered||'null')?.mode==='dual-rope-pull');
      calc(await read(canvas),0);
      assert.equal(await p.getByTestId('btn-play-pause').getAttribute('aria-label'),'运行');
      for(let i=0;i<steps;i++){
        await p.getByTestId('btn-step').click();
        await p.waitForFunction(t=>Math.abs(JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.constrainedRendered||'null')?.t-t)<1e-9,(i+1)/60);
      }
      const s=await read(canvas);calc(s,steps/60);c.physicalState=s;
      await p.getByTestId('btn-tools-menu').click();
      await p.getByTestId('btn-export-studio').click();
      const preview=p.getByTestId('svg-preview-box').locator('svg');await preview.waitFor();
      await p.evaluate(()=>document.fonts.ready);
      const screenshot=await preview.screenshot({path:path.join(OUT,stem+'-preview.png'),timeout:12000});c.previewSha=sha(screenshot);
      const d=await preview.evaluate(facts);
      c.preview=d;
      const wait=p.waitForEvent('download');await p.getByTestId('btn-download-svg').click();
      const download=await wait;assert.equal(download.suggestedFilename(),MODEL+'-diagram.svg');
      const file=path.join(OUT,stem+'-user-export.svg');await download.saveAs(file);
      const actual=fs.readFileSync(file);c.actualDownloadSha=sha(actual);
      const parse=async bytes=>{
        const handle=await p.evaluateHandle(value=>new DOMParser().parseFromString(value,'image/svg+xml').documentElement,bytes.toString('utf8'));
        try{return await handle.evaluate(facts);}finally{await handle.dispose();}
      };
      assert.deepEqual(await parse(actual),d);
      assert.equal(d.viewBox,'0 0 900 560');
      const labels=d.captions.map(a=>a[0]);
      assert.deepEqual(labels.filter(a=>['v','v∥','v⊥'].includes(a)),['v','v∥','v⊥','v','v∥','v⊥']);
      assert.ok(labels.includes('左绳投影（左收绳速率）')&&labels.includes('右绳投影（右收绳速率）'));
      assert.ok(labels.includes('l₁='+s.ropeLength1M.toFixed(2)+' m')&&labels.includes('l₂='+s.ropeLength2M.toFixed(2)+' m'));
      assert.ok(labels.includes('v∥=1.50 m/s')&&labels.includes('v∥=0.90 m/s'));
      assert.ok(!labels.some(a=>/合力|张力|^vₙ|^vₜ/.test(a)));
      const index=labels.lastIndexOf('v⊥');
      const {bboxes,lines}=await preview.evaluate(el=>({
        bboxes:[...el.querySelectorAll('text')].map(n=>{const b=n.getBBox();return [b.x,b.y,b.x+b.width,b.y+b.height];}),
        lines:[...el.querySelectorAll('line[marker-end]')].map(n=>['x1','y1','x2','y2'].map(k=>+n.getAttribute(k)))
      }));
      assert.equal(lines.length,7);
      const [l,t,right,b]=bboxes[index];const rightPerp=lines.at(-1),rightResult=lines.at(-3);
      assert.equal(rightPerp[2],rightResult[2]);assert.equal(rightPerp[3],rightResult[3]);
      const minGap=Math.min(...bboxes.filter((_,i)=>i!==index).map(([lx,ty,rx,by])=>Math.max(l-rx,lx-right,t-by,ty-b)));
      const dx=rightPerp[2]-rightPerp[0],dy=rightPerp[3]-rightPerp[1];
      const clearance=Math.min(...[[l,t],[l,b],[right,t],[right,b]].map(([x,y])=>(dx*(y-rightPerp[1])-dy*(x-rightPerp[0]))/Math.hypot(dx,dy)));
      c.changedCaption={index,bbox:bboxes[index],attrs:d.captions[index],minGapSvg:minGap,positiveOutsideShaftGapSvg:clearance,sharedTip:rightPerp.slice(2)};
      assert.ok(minGap>=5,'new caption must clear every other text bbox by 5 SVG units');
      assert.ok(clearance>=4,'caption must clear its true outward shaft by 4 SVG units');
      if(steps){
        const old=await parse(prior);
        assert.equal(old.viewBox,d.viewBox);
        assert.deepEqual(old.geometry,d.geometry,'every printed physical primitive stays exact at the same t=.05');
        assert.deepEqual(old.captions.filter((_,i)=>i!==index),d.captions.filter((_,i)=>i!==index),'all other printed labels unchanged');
        assert.deepEqual(old.captions.map(t=>t[0]),labels,'every caption meaning stays exact');
        assert.notDeepEqual(old.captions[index],d.captions[index]);
        c.exactBeforeAfter={remainingCaptions:labels.length-1,physicalElements:d.geometry.length,oldCaption:old.captions[index]};
      }
      assert.deepEqual(await read(canvas),s);
      assert.deepEqual(c.outerErrors,[]);assert.deepEqual(c.pageErrors,[]);
      c.status='VERIFIED';
    }catch(error){
      c.status='FAIL';c.failure=String(error.stack||error);
      try{c.failureScreenshotSha=sha(await p.screenshot({path:path.join(OUT,stem+'-failure.png'),timeout:12000}));}catch{}
      throw error;
    }finally{await ctx.close();}
  }
  r.status='ACTUAL_DUAL_STOCK_SVG_CAPTION_GEOMETRY_VERIFIED';
}catch(error){r.status='FAIL';r.failure=String(error.stack||error);process.exitCode=1;}
finally{await browser?.close();await new Promise(done=>server?.close(done)??done());fs.writeFileSync(path.join(OUT,'report.json'),JSON.stringify(r,null,2)+'\n');console.log(r.status);}
