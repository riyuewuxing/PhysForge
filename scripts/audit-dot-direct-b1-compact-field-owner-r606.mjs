import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';

const model='builder-composite-em-field',preset='misconception-lorentz-work',out='artifacts/dot-direct-b1-compact-field-owner-r606',view={width:390,height:844};
const sha=b=>createHash('sha256').update(b).digest('hex');
fs.mkdirSync(out,{recursive:true});
const report={source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),status:'HOLD',
  scope:'Only previously authorized classroom field rectangle owner on compact Web and disconnected file. Read-only native topmost hit and stationary t=0 framing. No actual parameter edits, owner opening, physics replay, beams, paths, other presets or movement.',rows:[]};
assert.equal(process.env.GITHUB_SHA||report.source,report.source);
const {server,origin}=await startDistServer();
let browser;
try{
  const html=path.resolve(out,'b1-approved-classroom-snapshot.html');
  execFileSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',model,'--preset',preset,'--out',html],{encoding:'utf8',timeout:180000,stdio:'inherit'});
  const src=fs.readFileSync(html);
  assert.ok(src.length>0&&src.length<=2500000);
  report.fixture={file:path.basename(html),bytes:src.length,sha256:sha(src)};
  browser=await launchBrowser();
  for(const [host,file] of [['web',false],['file',true]]){
    const context=await browser.newContext({viewport:file?view:{width:1440,height:900},deviceScaleFactor:1,locale:'zh-CN',offline:file,serviceWorkers:'block'});
    const row={host,status:'HOLD',screenshots:[],errors:[]};report.rows.push(row);
    const page=await context.newPage();
    page.setDefaultTimeout(13000);
    page.on('pageerror',e=>row.errors.push(e.message));
    page.on('request',r=>{if(/^https?:/.test(r.url())&&(file||!r.url().startsWith(origin+'/')))row.errors.push('external '+r.url());});
    const snap=async name=>{const b=await page.screenshot({path:path.join(out,name+'.png'),animations:'disabled'});row.screenshots.push({file:name+'.png',sha256:sha(b)});};
    try{
      if(file){
        await page.goto(pathToFileURL(html).href,{waitUntil:'domcontentloaded'});
        assert.equal(new URL(page.url()).protocol,'file:');
        const drawer=page.getByTestId('sf-toggle-parameters');
        if(await drawer.isVisible()&&(await drawer.getAttribute('aria-expanded'))==='true')await drawer.click();
      }else{
        await page.goto(origin+'/PhysForge/?model='+model+'&preset='+preset,{waitUntil:'domcontentloaded'});
        await page.locator('[data-testid="preset-select"] option[value="'+preset+'"]').waitFor({state:'attached'});
        await selectPreset(page,preset,true);
        const canvas=page.getByTestId('simulation-canvas');
        if(!(await canvas.isVisible())){
          const toggle=page.getByTestId('btn-view-3d');
          if(!(await toggle.isVisible()))await page.getByTestId('btn-tools-menu').click();
          assert.match(await toggle.innerText(),/切回 2D/);await toggle.click();
        }
        await page.setViewportSize(view);
        const close=page.getByTestId('btn-close-parameter-panel');
        if(await close.isVisible())await close.click();
      }
      const id=file?'sf-canvas':'simulation-canvas';
      await page.waitForFunction(id=>{const e=document.querySelector('[data-testid="'+id+'"]');return Boolean(e?.dataset.b1Viewport&&Number(e.dataset.b1Time)===0);},id);
      const canvas=page.getByTestId(id);
      const read=()=>canvas.evaluate(e=>({viewport:JSON.parse(e.dataset.b1Viewport),t:Number(e.dataset.b1Time),rect:e.getBoundingClientRect().toJSON()}));
      const before=await read();
      const input=key=>page.getByTestId((file?'sf-param-':'param-slider-')+key);
      const field=Number(await input('fieldScale').inputValue());
      const magnetic=Number(await input('magneticFieldZ').inputValue());
      assert.equal(field,1.5);
      assert.ok(Number.isFinite(magnetic)&&before.viewport.scale>0&&before.rect.width>0);
      const owner=page.getByTestId('direct-scalar-field-settings');
      await owner.waitFor({state:'visible'});
      assert.equal((await owner.textContent()).trim(),'场区参数');
      assert.equal(await owner.getAttribute('aria-expanded'),'false');
      const box=await owner.boundingBox();
      assert.ok(box?.width>40&&box.height>=28);
      const center={x:box.x+box.width/2,y:box.y+box.height/2};
      const hit=await page.evaluate(({x,y})=>{const t=document.elementFromPoint(x,y);return {tag:t?.tagName??null,id:t?.closest('[data-testid]')?.getAttribute('data-testid')??null};},center);
      assert.equal(hit.id,'direct-scalar-field-settings','compact native owner is the actual topmost target');
      await page.waitForTimeout(130);
      assert.deepEqual(await read(),before,'no camera or initial-time mutation');
      assert.equal(Number(await input('fieldScale').inputValue()),field);
      assert.equal(Number(await input('magneticFieldZ').inputValue()),magnetic);
      assert.deepEqual(row.errors,[]);
      row.proof={t:before.t,canvas:before.rect,viewport:before.viewport,owner:box,center,hit,preset};
      await snap(host+'-compact-read-only-field-owner');
      row.status='PASS_SCOPED_READ_ONLY';
    }catch(e){row.error=String(e.stack||e);await snap(host+'-HOLD').catch(()=>{});}
    finally{await context.close();}
  }
  if(report.rows.length===2&&report.rows.every(x=>x.status==='PASS_SCOPED_READ_ONLY'))report.status='PASS_SCOPED';
}catch(e){report.error=String(e.stack||e);}
finally{
  fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));
  if(browser)await browser.close();
  await new Promise(r=>server.close(r));
  if(report.status!=='PASS_SCOPED')process.exitCode=1;
}
