import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { launchBrowser, startDistServer } from './visual-audit.mjs';
const out=process.env.PHYSFORGE_S04_OUT||'artifacts/s04';
fs.mkdirSync(out,{recursive:true});
const report={sha:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),
  indexSha256:createHash('sha256').update(fs.readFileSync('apps/web/dist/index.html')).digest('hex'), cases:[], errors:[]};
if(process.env.GITHUB_ACTIONS==='true'){
  const candidate=JSON.parse(fs.readFileSync('apps/web/dist/t02-build-provenance.json','utf8'));
  assert.equal(candidate.source,report.sha);assert.equal(candidate.indexSha256,report.indexSha256);
  report.dist=candidate;
}
const server=await startDistServer();
const get=(p,id)=>p.getByTestId(id);
const state=page=>get(page,'simulation-canvas').evaluate(c=>JSON.parse(c.dataset.orbitCompareRendered));
const canvasLaneCheck=(p)=>p.evaluate(()=>{
  const q=id=>document.querySelector('[data-testid="'+id+'"]')?.getBoundingClientRect();
  const c=q('simulation-canvas');
  const title=q('fullscreen-title'), formula=q('fullscreen-formula');
  return {canvas:[c.x,c.y,c.width,c.height],title:title&&[title.x,title.y,title.width,title.height],formula:formula&&[formula.x,formula.y,formula.width,formula.height]};
});
const presets=['slingshot-trailing-speedup','slingshot-leading-braking','rendezvous-prograde-paradox'];
let browser;
try {
  browser=await launchBrowser();report.browser=browser.version();
  for(const [preset,width,height] of [...presets.map(p=>[p,1920,1080]),[presets[0],3840,2160]]){
    const context=await browser.newContext({viewport:{width,height},locale:'zh-CN'});
    const page=await context.newPage();page.setDefaultTimeout(18000);
    page.on('pageerror',e=>report.errors.push(e.message));
    await context.addInitScript(()=>{
      const samples=[];
      window.__pfS04Samples=samples;
      const tick=()=>{
        const el=document.querySelector('[data-testid=simulation-canvas]');
        const s=el?.dataset.orbitCompareRendered;
        if(s){
          const p=JSON.parse(s);
          const latest=samples.at(-1);
          if(!latest||p.t>latest.t+.015){
            const v=JSON.parse(el.dataset.orbitCompareViewport);
            samples.push({t:p.t,r:p.relativeRadius,ke:p.deltaHelioEnergy,scale:v.scale,phase:p.phaseLagFirstPeriodRad});
          }
        }
        if(samples.length<1350)requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    const row={preset,width,height,frames:[]};report.cases.push(row);
    await page.goto(server.origin+'/PhysForge/?model=stse-gravity-assist-rendezvous');
    await get(page,'preset-select').selectOption(preset);
    await page.getByLabel('播放倍速',{exact:true}).first().selectOption('2');
    const play=get(page,'topbar').getByTestId('btn-play-pause');
    if(preset===presets[0]&&width===3840){
      await get(page,'btn-tools-menu').click();
      await get(page,'select-reference-frame').selectOption('planet-frame');
      await page.keyboard.press('Escape');
    }
    const frame=async phase=>{
      await page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
      const s=await state(page), file=preset+'-'+width+'-'+phase+'.png';
      const pix=await page.screenshot({path:path.join(out,file)});
      row.frames.push({phase,file,sha256:createHash('sha256').update(pix).digest('hex'),state:s});
      return s;
    };
    const timeAtLeast=t=>page.waitForFunction(t=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.orbitCompareRendered||'null')?.t>=t,t);
    const pause=async()=>{if(await play.getAttribute('aria-label')==='暂停')await play.click();};
    const resume=async()=>{if(await play.getAttribute('aria-label')!=='暂停')await play.click();};
    await pause();await frame('initial');
    await resume();await timeAtLeast(1.7);await pause();await frame('approach');
    if(preset!==presets[2]){
      await resume();
      await page.waitForFunction(()=>{
        const a=window.__pfS04Samples;
        return a.length>3&&a.slice(-4).every(s=>s.t>2)&&a.at(-1).r>a.at(-3).r;
      });
      await pause();await frame('near-passage');
      await resume();await timeAtLeast(7);await pause();await frame('departure');
    }
    await resume();await timeAtLeast(preset===presets[2]?6.35:10.68);await pause();
    const late=await frame('late');
    assert.equal(late.trailStart,0);
    assert.ok(late.trailCount>130 && late.trailCount<=420);
    if(preset!==presets[2]){
      assert.ok(late.planetFrameSpeedRelErr<1e-5);
      assert.ok(preset===presets[0]?late.deltaHelioEnergy>.05:late.deltaHelioEnergy<-.05);
    } else assert.ok(late.phaseLagFirstPeriodRad>.1);
    row.sequence=await page.evaluate(()=>window.__pfS04Samples);
    assert.ok(row.sequence.length>=40 && row.sequence.every((s,i,a)=>i===0||s.t>a[i-1].t));
    await get(page,'btn-fullscreen-speech').click();
    const full=await frame('fullscreen');
    assert.equal(full.t,late.t);
    const boxes=await canvasLaneCheck(page);
    row.fullscreenLayout=boxes;
    if(boxes.title&&boxes.title[1]+boxes.title[3]>boxes.canvas[1]){
      assert.ok(full.readoutLane.top>=boxes.title[1]+boxes.title[3]-boxes.canvas[1]-1);
    }
    await get(page,'btn-exit-fullscreen-speech').click();
    await context.close();
    console.log('S04 CASE',preset,width,row.frames[0].state.observationFrame,late.t,late.trailCount);
  }
  assert.deepEqual(report.errors,[]);
} catch(e){report.errors.push(String(e));console.error(e);process.exitCode=1;}
finally{
  if(browser)await browser.close();
  await new Promise(resolve=>server.server.close(resolve));
  fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));
}

