import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const out=process.env.PHYSFORGE_FLAGSHIP_OUT||'artifacts/flagship';
fs.mkdirSync(out,{recursive:true});
const report={source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),rows:[],errors:[]};
if(process.env.GITHUB_ACTIONS==='true'){
  report.dist=JSON.parse(fs.readFileSync('apps/web/dist/t02-build-provenance.json','utf8'));
  assert.equal(report.dist.source,report.source);
  assert.equal(report.dist.indexSha256,createHash('sha256').update(fs.readFileSync('apps/web/dist/index.html')).digest('hex'));
}
const {server,origin}=await startDistServer();
const fixtures=[
  ['E04','em-induction-double-rod','single-rod-battery-drive','inductionRendered'],
  ['B3','builder-optics-ray','tir-water-air','b3Rendered'],
  ['B2','builder-circuit-mna','divider-lamp-measurement','b2Rendered'],
  ['E10','em-3d-magnetic-fields','finite-solenoid-3d','magneticRendered'],
];
const viewport=[[1280,720],[1920,1080],[2560,1440],[3840,2160]];
let browser;
try {
  browser=await launchBrowser();report.browser=browser.version();
  for(const [code,model,preset,marker] of fixtures) {
    const context=await browser.newContext({viewport:{width:1280,height:720},locale:'zh-CN'});
    const page=await context.newPage();page.setDefaultTimeout(22000);
    page.on('pageerror',e=>report.errors.push(e.message));
    page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))report.errors.push('external '+r.url());});
    await page.goto(origin+'/PhysForge/?model='+model);
    await page.getByTestId('preset-select').selectOption(preset);
    assert.equal(await page.getByTestId('preset-select').inputValue(),preset);
    const painted=()=>page.waitForFunction(key=>{
      const owner=key==='magneticRendered'?document.querySelector('[data-testid=three-stage-container]'):document.querySelector('[data-testid=simulation-canvas]');
      return !!owner?.dataset[key] && (key!=='magneticRendered'||!!owner.querySelector('canvas')?.width);
    },marker);
    const sample=async mode=>{
      await painted();
      await page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
      const m=await page.evaluate(({key,mode})=>{
        const q=id=>document.querySelector('[data-testid="'+id+'"]');
        const owner=key==='magneticRendered'?q('three-stage-container'):q('simulation-canvas');
        const canvas=owner instanceof HTMLCanvasElement?owner:owner.querySelector('canvas');
        const r=canvas.getBoundingClientRect();
        const f=q('fullscreen-formula');const t=q('fullscreen-title');const b=t?.firstElementChild;
        const titleFits=!b||b.scrollWidth<=b.clientWidth+2;
        const legend=q('e10-legend-stack')?.getBoundingClientRect(),title=t?.getBoundingClientRect();
        const legendClearsTitle=!legend||!title||legend.y>=title.bottom-1||legend.bottom<=title.top||legend.left>=title.right||legend.right<=title.left;
        const visibleFormula=!!f&&!!f.querySelector('.katex-html');
        return {state:JSON.parse(owner.dataset[key]),canvas:{w:r.width,h:r.height,pxw:canvas.width,pxh:canvas.height},titleFits,legendClearsTitle,visibleFormula,mode,dpr:devicePixelRatio};
      },{key:marker,mode});
      assert.ok(m.canvas.w>200 && m.canvas.h>180);
      if(mode==='fullscreen')assert.ok(m.titleFits&&m.visibleFormula);
      if(code==='E04')assert.equal(m.state.rodMode,'single');
      if(code==='B3'){assert.equal(m.state.mode,'tir-interface');assert.ok(Math.abs(m.state.refractedAngleDeg-59.357550964)<.01);}
      if(code==='B2'){assert.equal(m.state.topology,'divider-lamp');assert.ok(m.state.totalCurrent>0);}
      if(code==='E10'){
        assert.equal(m.state.geometryType,'finite-solenoid');
        if(mode==='fullscreen')assert.ok(m.legendClearsTitle,'finite-solenoid legend overlaps the classroom title');
      }
      return m;
    };
    for(const [width,height] of viewport){
      await page.setViewportSize({width,height});
      const row={code,model,preset,width,height,frames:[]};report.rows.push(row);
      for(const mode of ['studio','fullscreen']){
        if(mode==='fullscreen'){
          await page.getByTestId('btn-fullscreen-speech').click();
          await page.getByTestId('btn-exit-fullscreen-speech').waitFor();
          if(code==='E10'&&!await page.getByTestId('three-stage-container').isVisible())await page.getByTestId('btn-view-3d-fullscreen').click();
        }
        const m=await sample(mode);
        const file=code+'-'+width+'x'+height+'-'+mode+'.png',content=await page.screenshot({path:path.join(out,file)});
        row.frames.push({file,sha256:createHash('sha256').update(content).digest('hex'),metrics:m});
        if(mode==='fullscreen')await page.getByTestId('btn-exit-fullscreen-speech').click();
      }
      console.log('flagship capture',code,width,height);
    }
    await context.close();
  }
  assert.equal(report.rows.length,16);
  assert.deepEqual(report.errors,[]);
} catch(e){report.errors.push(String(e));console.error(e);process.exitCode=1;}
finally{
  if(browser)await browser.close();
  await new Promise(r=>server.close(r));
  fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));
}

