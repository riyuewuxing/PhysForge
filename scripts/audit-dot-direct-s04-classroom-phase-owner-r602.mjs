import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';
const model='stse-gravity-assist-rendezvous',preset='rendezvous-prograde-paradox',
  out='artifacts/dot-direct-s04-classroom-phase-owner-r602',viewport={width:390,height:844};
fs.mkdirSync(out,{recursive:true});
const sha=x=>createHash('sha256').update(x).digest('hex');
const report={source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),status:'HOLD',
  scope:'Read-only initial normalized non-docking classroom phase diagram and native owner visibility only. No field/setting change, motion, time advancement, trajectories, maneuver planning, hardware or other modes.',rows:[]};
assert.equal(process.env.GITHUB_SHA||report.source,report.source);
const {server,origin}=await startDistServer();
let browser;
try{
  const html=path.resolve(out,'static-classroom-phase.html');
  execFileSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',model,'--preset',preset,'--out',html],{encoding:'utf8',timeout:180000,stdio:'inherit'});
  const original=fs.readFileSync(html);
  assert.ok(original.length>0&&original.length<=2500000);
  report.fixture={file:path.basename(html),bytes:original.length,sha256:sha(original)};
  browser=await launchBrowser();
  for(const [host,file] of [['web',false],['file',true]]){
    const ctx=await browser.newContext({viewport:file?viewport:{width:1440,height:900},locale:'zh-CN',deviceScaleFactor:1,offline:file,serviceWorkers:'block'});
    const row={host,status:'HOLD',errors:[],screenshots:[]};report.rows.push(row);
    const page=await ctx.newPage();
    page.setDefaultTimeout(13000);
    page.on('pageerror',e=>row.errors.push(e.message));
    page.on('request',r=>{if(/^https?:/.test(r.url())&&(file||!r.url().startsWith(origin+'/')))row.errors.push('external '+r.url());});
    const snap=async name=>{
      const png=await page.screenshot({path:path.join(out,name+'.png'),animations:'disabled'});
      row.screenshots.push({file:name+'.png',bytes:png.length,sha256:sha(png)});
    };
    try{
      if(file){
        await page.goto(pathToFileURL(html).href,{waitUntil:'domcontentloaded'});
        assert.equal(new URL(page.url()).protocol,'file:');
        const drawer=page.getByTestId('sf-toggle-parameters');
        if(await drawer.isVisible()&&(await drawer.getAttribute('aria-expanded'))==='true')await drawer.click();
      }else{
        await page.goto(origin+'/PhysForge/?model='+model+'&preset='+preset,{waitUntil:'domcontentloaded'});
        const option=page.locator('[data-testid="preset-select"] option[value="'+preset+'"]');
        await option.waitFor({state:'attached'});
        await selectPreset(page,preset,true);
        await page.setViewportSize(viewport);
        const close=page.getByTestId('btn-close-parameter-panel');
        if(await close.isVisible())await close.click();
      }
      const id=file?'sf-canvas':'simulation-canvas';
      const el=page.getByTestId(id);
      await page.waitForFunction(id=>{
        const e=document.querySelector('[data-testid="'+id+'"]');
        const f=JSON.parse(e?.dataset.orbitCompareRendered||'null');
        return f?.mode==='rendezvous'&&f.outerTime===0;
      },id);
      const read=()=>el.evaluate(c=>({frame:JSON.parse(c.dataset.orbitCompareRendered),view:JSON.parse(c.dataset.orbitCompareViewport),rect:c.getBoundingClientRect().toJSON()}));
      const before=await read();
      assert.ok(before.view.scale>0&&before.rect.width>0&&before.rect.height>0);
      // This witness never opens the owner, let alone applies any setting.
      const owner=page.getByTestId('direct-scalar-rendezvous-burn-choice');
      await owner.waitFor({state:'visible'});
      assert.equal(await owner.getAttribute('aria-expanded'),'false');
      const rect=await owner.boundingBox();
      assert.ok(rect&&rect.width>=40&&rect.height>=28);
      const center={x:rect.x+rect.width/2,y:rect.y+rect.height/2};
      assert.ok(center.x>=before.rect.left&&center.x<=before.rect.right&&center.y>=before.rect.top&&center.y<=before.rect.bottom);
      const hit=await page.evaluate(({x,y})=>{const e=document.elementFromPoint(x,y);return {tag:e?.tagName??null,testId:e?.closest('[data-testid]')?.getAttribute('data-testid')??null}},center);
      assert.equal(hit.testId,'direct-scalar-rendezvous-burn-choice','the actual native local control must be topmost');
      await page.waitForTimeout(130);
      assert.deepEqual(await read(),before,'passive compact view keeps the state/time/frame unchanged');
      assert.deepEqual(row.errors,[]);
      row.measured={initialTime:before.frame.outerTime,preset,owner:{label:(await owner.innerText()).trim(),rect,center,hit},canvas:before.rect};
      await snap(host+'-normalized-classroom-phase-static-owner');
      row.status='PASS_SCOPED_READ_ONLY';
    }catch(e){row.error=String(e.stack||e);await snap(host+'-HOLD').catch(()=>{});}
    finally{await ctx.close();}
  }
  if(report.rows.length===2&&report.rows.every(x=>x.status==='PASS_SCOPED_READ_ONLY'))report.status='PASS_SCOPED';
}catch(e){report.error=String(e.stack||e);}
finally{
  fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));
  if(browser)await browser.close();
  await new Promise(r=>server.close(r));
  if(report.status!=='PASS_SCOPED')process.exitCode=1;
}
