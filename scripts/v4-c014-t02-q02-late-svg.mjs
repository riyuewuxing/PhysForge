import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from './visual-audit.mjs';

const mode=process.argv[2],out='artifacts/c014-t02-q02-late-svg-'+mode,dist='apps/web/dist',baselineProductSha='a9871de7ddaef763817803c3d1d9a5c715b89208';assert.ok(['wire','eddy'].includes(mode));
const sha=b=>createHash('sha256').update(b).digest('hex');
const git=args=>execFileSync('git',args,{encoding:'utf8'}).trim();
const source=git(['rev-parse','HEAD']),build=JSON.parse(fs.readFileSync(dist+'/t02-build-provenance.json','utf8'));
const walk=p=>fs.readdirSync(p,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
  const f=path.join(p,e.name);return e.isDirectory()?walk(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),sha(fs.readFileSync(f))]];
});
assert.equal(build.distSha256,sha(JSON.stringify(walk(dist))));
assert.equal(build.indexSha256,sha(fs.readFileSync(dist+'/index.html')));
assert.equal(git(['merge-base',baselineProductSha,source]),baselineProductSha);
assert.ok(git(['diff','--name-only',baselineProductSha,source]).split('\n').filter(Boolean).every(s=>['scripts/v4-c014-t02-q02-late-svg.mjs','.github/workflows/v4-c014-t02-q02-late-svg.yml'].includes(s)));
assert.equal(build.source,'a9871de7ddaef763817803c3d1d9a5c715b89208');
assert.equal(build.run,'47648846007');
assert.equal(build.distSha256,'3d7be2c3fed4ef5ed02136423bd3e7b46caf8f0a387d2c35a061c139d3d81c98');
assert.equal(source,process.env.GITHUB_SHA);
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
  for(const [model,ids] of Object.entries(assigned).filter(([m])=>mode==='wire'?m==='em-wireframe-rotation':m==='em-eddy-vortex-field')){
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
      const targets={'dual-opposite-field-2x-emf':4.5,'triangle-loop-linear-emf':3.5,'rotating-rod-cutting':1.65,'faraday-copper-disk':1.4,'wireframe-offgrid-flux':5.25,'disk-driven-power':2.2,'disk-reverse-drive':2.2,'circle-gradient-flux':4.5,'betatron-vortex-acceleration':2.25,'eddy-solid-vs-slotted-pendulum':3.8,'outer-region-1overr-decay':2.25,'vortex-negative-charge':2.25,'vortex-neutral-crossing':9,'vortex-zero-ramp':3.25,'eddy-zero-damping':3.8};
      const target=targets[id];assert.ok(target);
      // Keep parameter/readout panel mounted for the three-clock audit.
      await play.click();
      await page.waitForFunction(({key,target})=>JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset[key]||'null')?.t>=target,{key:dataKey,target},{timeout:45000});
      await play.click();
      await page.waitForFunction(([key,readoutKey])=>{
        const c=document.querySelector('[data-testid="simulation-canvas"]'),s=JSON.parse(c?.dataset[key]||'null'),
          r=Number(document.querySelector('[data-testid="'+readoutKey+'"]')?.dataset.sampleTime),
          p=Number(document.querySelector('[data-testid="uplot-container"]')?.dataset.lastSampleT);
        return s&&Number.isFinite(r)&&Number.isFinite(p)&&Math.abs(s.t-r)<1e-9&&Math.abs(s.t-p)<1e-9;
      },[dataKey,readoutKey],{timeout:7000}).catch(async e=>{const diagnostic=await page.evaluate(([key,rk])=>({canvas:document.querySelector('[data-testid="simulation-canvas"]')?.dataset[key],readout:document.querySelector('[data-testid="'+rk+'"]')?.dataset.sampleTime,plot:document.querySelector('[data-testid="uplot-container"]')?.dataset.lastSampleT}),[dataKey,readoutKey]);fs.writeFileSync(out+'/clock-failure.json',JSON.stringify({id,target,diagnostic,error:String(e)},null,2));await page.screenshot({path:out+'/clock-failure.png'});throw e;});
      const state=await canvas.evaluate((c,key)=>JSON.parse(c.dataset[key]||'null'),dataKey);
      assert.ok(state.t>=target,'dynamic export state must be physically representative late/paused');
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
      // Parse the actual downloaded SVG, not model metadata or a mock IR.
      const structure=await page.evaluate(svg=>{const doc=new DOMParser().parseFromString(svg,'image/svg+xml'),root=doc.documentElement;return {parseError:!!doc.querySelector('parsererror'),viewBox:root.getAttribute('viewBox'),elements:[...root.children].filter(x=>!['title','defs'].includes(x.localName)).map(e=>({tag:e.localName,attrs:Object.fromEntries([...e.attributes].map(a=>[a.name,a.value])),text:e.textContent}))}},svg);
      assert.equal(structure.parseError,false);
      const elems=structure.elements.slice(1),texts=elems.filter(e=>e.tag==='text').map(e=>e.text);
      if(state.mode==='wireframe-gravity-fall'){
       assert.ok(texts.includes('y='+state.centerY.toFixed(3)+'m'),'late exported position readout incorrect');
       assert.ok(elems.some(e=>e.tag===(state.loopShape==='circle'?'circle':'polyline')),'actual exported conductor missing');
      }else if(state.mode==='faraday-disk'||state.mode==='rotating-rod'){
       assert.ok(elems.some(e=>e.tag==='circle')&&elems.some(e=>e.tag==='line'));
       assert.ok(texts.some(t=>t.includes('ℰ='+state.emfV.toFixed(3)+'V')&&t.includes('τ='+state.emTorqueNm.toFixed(3)+'N·m')),'exported emf/torque signs');
      }else if(state.mode==='eddy-damping-compare'){
       assert.ok(texts.includes('整块铜板')&&texts.includes('开槽铜板'));assert.equal(elems.filter(e=>e.tag==='line').length,2);
      }else{
       assert.ok(elems.some(e=>e.tag==='circle'&&e.attrs.fill==='#111827'),'actual exported particle absent');
       assert.ok(elems.some(e=>e.tag==='polyline'),'actual exported trajectory absent');
      }
      records.push({model,preset:id,target,pausedState:state,filename:file.suggestedFilename(),svgBytes:Buffer.byteLength(svg),svgSha256:sha(svg),previewSha256:previewSha,structure});
      await page.getByTestId('btn-close-export-studio').click();
      assert.deepEqual(await canvas.evaluate((c,key)=>JSON.parse(c.dataset[key]),dataKey),state,id+' export changed paused state');
    }
    for(const r of records)rows[model+'--'+r.preset]=r;
    await page.close();
  }
  assert.equal(Object.keys(rows).length,mode==='wire'?8:7);
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  const report={baselineProductSha,source,build,browser:browser.version(),assigned,rows,errors,external};
  fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify({source,buildSource:build.source,rows:Object.keys(rows).length,browser:browser.version(),errors,external},null,2));
}finally{
  await browser?.close();
  await new Promise(resolve=>server.close(resolve));
}
