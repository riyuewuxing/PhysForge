import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser} from './visual-audit.mjs';

const out='artifacts/c013-t01-q02-offline';
const manifest=JSON.parse(fs.readFileSync(out+'/provenance.json','utf8'));
const sha=b=>createHash('sha256').update(b).digest('hex');
const assigned={
  'em-eddy-vortex-field':['betatron-vortex-acceleration','eddy-solid-vs-slotted-pendulum','outer-region-1overr-decay','vortex-negative-charge','vortex-neutral-crossing','vortex-zero-ramp','eddy-zero-damping'],
  'em-wireframe-rotation':['dual-opposite-field-2x-emf','triangle-loop-linear-emf','rotating-rod-cutting','faraday-copper-disk','wireframe-offgrid-flux','disk-driven-power','disk-reverse-drive','circle-gradient-flux']
};
const expectedEddy={
  'betatron-vortex-acceleration':{mode:'betatron-vortex',R:1.2,beta:1.5,q:1.6},
  'eddy-solid-vs-slotted-pendulum':{mode:'eddy-damping-compare',L:1},
  'outer-region-1overr-decay':{mode:'betatron-vortex',R:.8,beta:2,q:1.2},
  'vortex-negative-charge':{mode:'betatron-vortex',q:-1.6},
  'vortex-neutral-crossing':{mode:'betatron-vortex',q:0},
  'vortex-zero-ramp':{mode:'betatron-vortex',R:1.8,beta:0,q:1},
  'eddy-zero-damping':{mode:'eddy-damping-compare',L:1}
};
const expectedWire={
  'dual-opposite-field-2x-emf':{mode:'wireframe-gravity-fall',shape:'square',profile:'dual-opposite',B:1.5,omega:4},
  'triangle-loop-linear-emf':{mode:'wireframe-gravity-fall',shape:'triangle',profile:'single-zone',B:1.8,omega:4},
  'rotating-rod-cutting':{mode:'rotating-rod',shape:'square',profile:'single-zone',B:1.5,omega:4},
  'faraday-copper-disk':{mode:'faraday-disk',shape:'circle',profile:'single-zone',B:1.2,omega:5},
  'wireframe-offgrid-flux':{mode:'wireframe-gravity-fall',shape:'square',profile:'single-zone',B:2,omega:4},
  'disk-driven-power':{mode:'faraday-disk',B:2,omega:3},
  'disk-reverse-drive':{mode:'faraday-disk',B:2,omega:-3},
  'circle-gradient-flux':{mode:'wireframe-gravity-fall',shape:'circle',profile:'linear-gradient',B:1,omega:4}
};
assert.equal(manifest.source,process.env.GITHUB_SHA);
assert.equal(manifest.files.length,2);
const errors=[],httpRequests=[],photos={},rows={};
let browser;
try{
  browser=await launchBrowser();
  for(const [model,ids] of Object.entries(assigned)){
    const file=path.resolve(out,model+'.html');
    const meta=manifest.files.find(f=>f.model===model);
    assert.ok(meta,'missing manifest for '+model);
    const bytes=fs.readFileSync(file);
    assert.equal(sha(bytes),meta.sha256,model+' exported HTML hash');
    assert.ok(bytes.length>100_000,model+' export suspiciously small');
    const page=await browser.newPage({viewport:{width:1280,height:720},locale:'zh-CN',offline:true,serviceWorkers:'block'});
    page.on('pageerror',e=>errors.push(model+':'+e.message));
    page.on('request',r=>{if(/^https?:/.test(r.url()))httpRequests.push(r.url());});
    await page.goto(pathToFileURL(file).href,{waitUntil:'domcontentloaded'});
    assert.equal(await page.evaluate(()=>navigator.onLine),false);
    await page.getByTestId('singlefile-shell').waitFor({state:'visible',timeout:20000});
    const shell=page.getByTestId('singlefile-shell');
    assert.equal(await shell.getAttribute('data-model-id'),model);
    const panelButton=page.getByTestId('sf-toggle-parameters');
    if(await panelButton.getAttribute('aria-expanded')!=='true')await panelButton.click();
    const canvas=page.getByTestId('sf-canvas'),play=page.getByTestId('sf-play-pause');
    const read=()=>canvas.evaluate((c,model)=>JSON.parse(c.dataset[model==='em-eddy-vortex-field'?'eddyRendered':'wireRendered']||'null'),model);
    for(const id of ids){
      const preset=page.locator('[data-testid="sf-preset-list"] [data-preset-id="'+id+'"]');
      await preset.click();
      await page.waitForFunction(id=>{
        const b=document.querySelector('[data-testid="sf-preset-list"] [data-preset-id="'+id+'"]'),
          c=document.querySelector('[data-testid="sf-canvas"]'),
          s=JSON.parse(c?.dataset[document.querySelector('[data-testid="singlefile-shell"]')?.dataset.modelId==='em-eddy-vortex-field'?'eddyRendered':'wireRendered']||'null');
        return b?.getAttribute('aria-pressed')==='true'&&s?.t===0;
      },id,{timeout:8000});
      const initial=await read();
      if(!initial)throw Error('no rendered offline state '+id);
      if(model==='em-eddy-vortex-field'){
        const e=expectedEddy[id];
        assert.equal(initial.mode,e.mode,id+' mode');
        if(e.R!==undefined)assert.equal(initial.cylinderRadiusR,e.R,id+' radius');
        if(e.beta!==undefined)assert.equal(initial.bDotRate,e.beta,id+' dB/dt');
        if(e.q!==undefined)assert.equal(initial.particleChargeRatio,e.q,id+' signed q/m');
        if(e.L!==undefined)assert.equal(initial.pendulumLengthL,e.L,id+' length');
      }else{
        const e=expectedWire[id];
        assert.equal(initial.mode,e.mode,id+' mode');
        if(e.shape)assert.equal(initial.loopShape,e.shape,id+' shape');
        if(e.profile)assert.equal(initial.fieldProfile,e.profile,id+' field');
        if(e.B!==undefined)assert.equal(initial.magneticB,e.B,id+' B');
        if(e.omega!==undefined)assert.equal(initial.omegaRadS,e.omega,id+' omega');
      }
      const rect=await canvas.evaluate(c=>{const r=c.getBoundingClientRect();return {left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height,backingWidth:c.width,backingHeight:c.height};});
      assert.ok(rect.width>0&&rect.height>0&&rect.backingWidth>0&&rect.backingHeight>0,id+' offline canvas');
      await play.click();
      await page.waitForFunction(model=>{
        const c=document.querySelector('[data-testid="sf-canvas"]'),s=JSON.parse(c?.dataset[model==='em-eddy-vortex-field'?'eddyRendered':'wireRendered']||'null');
        return s?.t>.12;
      },model,{timeout:10000});
      await play.click();
      await page.waitForFunction(model=>{
        const c=document.querySelector('[data-testid="sf-canvas"]'),key=model==='em-eddy-vortex-field'?'eddyRendered':'wireRendered',
          s=JSON.parse(c?.dataset[key]||'null'),r=Number(document.querySelector('[data-testid="sf-summary-clock"]')?.dataset.sampleTime),
          p=Number(document.querySelector('[data-testid="sf-uplot"]')?.dataset.lastSampleT);
        return s&&Number.isFinite(r)&&Number.isFinite(p)&&Math.abs(s.t-r)<1e-9&&Math.abs(s.t-p)<1e-9;
      },model,{timeout:6000});
      const state=await read(),image=await page.screenshot({path:out+'/'+model+'--'+id+'--offline.png',fullPage:true});
      assert.ok(image.length>5000,id+' offline screenshot');
      const key=model+'--'+id,expected=await preset.getAttribute('aria-pressed');
      assert.equal(expected,'true');
      photos[key]={sha256:sha(image),bytes:image.length};
      await page.getByRole('button',{name:'复位',exact:true}).click();
      await page.waitForFunction(model=>JSON.parse(document.querySelector('[data-testid="sf-canvas"]').dataset[model==='em-eddy-vortex-field'?'eddyRendered':'wireRendered']).t===0,model);
      assert.deepEqual(await read(),initial,id+' offline reset changed initial state');
      rows[key]={resetExactly:true,offlineContext:true,file:path.basename(file),fileSha256:meta.sha256,selectedPresetId:id,initial,advancedT:state.t,canvas:rect,offlineFileProtocol:page.url().startsWith('file://'),noHttpRequests:true};
    }
    await page.close();
  }
  assert.deepEqual(errors,[]);assert.deepEqual(httpRequests,[]);
  assert.equal(Object.keys(rows).length,15);
  fs.writeFileSync(out+'/offline-report.json',JSON.stringify({source:manifest.source,files:manifest.files,rows,photos,errors,httpRequests},null,2)+'\n');
}finally{await browser?.close();}
