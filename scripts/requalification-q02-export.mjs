import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from './visual-audit.mjs';

const out='artifacts/requalification-q02-export',dist='apps/web/dist',baselineProductSha=process.env.PHYSFORGE_PRODUCT_SHA;
const sha=b=>createHash('sha256').update(b).digest('hex');
const git=args=>execFileSync('git',args,{encoding:'utf8'}).trim();
const source=git(['rev-parse','HEAD']),build=JSON.parse(fs.readFileSync(dist+'/t02-build-provenance.json','utf8'));
const walk=p=>fs.readdirSync(p,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
  const f=path.join(p,e.name);return e.isDirectory()?walk(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),sha(fs.readFileSync(f))]];
});
assert.equal(build.distSha256,sha(JSON.stringify(walk(dist))));
assert.equal(build.indexSha256,sha(fs.readFileSync(dist+'/index.html')));
assert.equal(git(['merge-base',process.env.PHYSFORGE_PRODUCT_SHA,source]),process.env.PHYSFORGE_PRODUCT_SHA);
assert.ok(git(['diff','--name-only',process.env.PHYSFORGE_PRODUCT_SHA,source]).split('\n').filter(Boolean).every(s=>/^(LUNA_RUN_STATE_Q02\.json$|scripts\/|docs\/|\.github\/workflows\/|simulations\/em-(?:wireframe-rotation|eddy-vortex-field)\/q02-final\.test\.ts$|simulations\/em-wireframe-rotation\/plugin\.ts$)/.test(s)));
assert.equal(build.source,source);
fs.mkdirSync(out,{recursive:true});
const assigned={
  'em-eddy-vortex-field':['betatron-vortex-acceleration','eddy-solid-vs-slotted-pendulum','outer-region-1overr-decay','vortex-negative-charge','vortex-neutral-crossing','vortex-zero-ramp','eddy-zero-damping'],
  'em-wireframe-rotation':['dual-opposite-field-2x-emf','triangle-loop-linear-emf','rotating-rod-cutting','faraday-copper-disk','wireframe-offgrid-flux','disk-driven-power','disk-reverse-drive','circle-gradient-flux']
};
const errors=[],external=[],rows={},photos={};
const {server,origin}=await startDistServer();
let browser;
try{
  browser=await launchBrowser();
  for(const [model,ids] of Object.entries(assigned)){
    const page=await browser.newPage({viewport:{width:1280,height:720},locale:'zh-CN',serviceWorkers:'block'});
    page.on('pageerror',e=>errors.push(model+':'+e.message));
    page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))external.push(r.url());});
    await page.goto(origin+'/PhysForge/?model='+model,{waitUntil:'networkidle'});
    await page.waitForFunction(model=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===model,model);
    const isEddy=model==='em-eddy-vortex-field';
    const dataKey=isEddy?'eddyRendered':'wireRendered';
    const readoutKey=isEddy?'eddy-readouts':'wire-readouts';
    const canvas=page.getByTestId('simulation-canvas');
    const play=page.locator('[data-testid="topbar"] [data-testid="btn-play-pause"]');
    const records=[];
    for(const id of ids){
      await selectPreset(page,id,true);
      await page.waitForFunction(([id,key])=>{
        const c=document.querySelector('[data-testid="simulation-canvas"]'),s=JSON.parse(c?.dataset[key]||'null');
        return document.querySelector('[data-testid="preset-select"]')?.value===id&&s?.t===0;
      },[id,dataKey],{timeout:10000});
      await play.click();
      await page.waitForFunction(key=>JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset[key]||'null')?.t>=.2,dataKey,{timeout:10000});
      await play.click();
      await page.waitForFunction(([key,readoutKey])=>{
        const c=document.querySelector('[data-testid="simulation-canvas"]'),s=JSON.parse(c?.dataset[key]||'null'),
          r=Number(document.querySelector('[data-testid="'+readoutKey+'"]')?.dataset.sampleTime),
          p=Number(document.querySelector('[data-testid="uplot-container"]')?.dataset.lastSampleT);
        return s&&Number.isFinite(r)&&Number.isFinite(p)&&Math.abs(s.t-r)<1e-9&&Math.abs(s.t-p)<1e-9;
      },[dataKey,readoutKey],{timeout:7000});
      const state=await canvas.evaluate((c,key)=>JSON.parse(c.dataset[key]||'null'),dataKey);
      assert.ok(state.t>=.2,'dynamic export state must be late/paused');
      await page.getByTestId('btn-export-studio').click();
      const preview=page.getByTestId('svg-preview-box');
      await preview.waitFor({state:'visible',timeout:7000});
      const previewImage=await preview.screenshot({path:out+'/'+model+'--'+id+'--svg-preview.png'});
      const previewSha=sha(previewImage);
      const download=page.waitForEvent('download');
      await page.getByTestId('btn-download-svg').click();
      const file=await download,svgPath=out+'/'+model+'--'+id+'.svg';
      await file.saveAs(svgPath);
      const svg=fs.readFileSync(svgPath,'utf8');
      assert.match(svg,/<svg[\s>]/i,id+' SVG document');
      assert.ok(Buffer.byteLength(svg)>500,id+' SVG unexpectedly small');
      assert.doesNotMatch(svg,/NaN|Infinity/,id+' invalid numeric SVG');
      records.push({model,preset:id,pausedState:state,filename:file.suggestedFilename(),svgBytes:Buffer.byteLength(svg),svgSha256:sha(svg),previewSha256:previewSha});
      await page.getByTestId('btn-close-export-studio').click();
    }
    for(const r of records)rows[model+'--'+r.preset]=r;
    await page.close();
  }
  assert.equal(Object.keys(rows).length,15);
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  const report={baselineProductSha,source,build,browser:browser.version(),assigned,rows,errors,external};
  fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify({source,buildSource:build.source,rows:Object.keys(rows).length,browser:browser.version(),errors,external},null,2));
}finally{
  await browser?.close();
  await new Promise(resolve=>server.close(resolve));
}
