import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const input=process.env.PF_DETAIL_VARIANT;
assert.ok(input==='baseline'||input==='candidate');
const product=process.env.PF_UI_PRODUCT, source=process.env.GITHUB_SHA;
const out='artifacts/p03-native-disclosure';
await fs.mkdir(out,{recursive:true});
const report={input,product,source,scope:'Native HTML disclosure activation versus classroom global Space; only approved classroom scenes.',rows:[]};
const {server,origin}=await startDistServer();
const b=await launchBrowser();
try{
for(const [name,model,preset,stage] of [
 ['B4 preset full label','builder-mechanics-lab','elastic-equal-mass',false],
 ['E10 fullscreen detail and overflow','em-3d-magnetic-fields','finite-solenoid-3d',true]
]){
 const row={name,model,preset,stage,checks:[],originals:[],errors:[],external:[],status:'FAIL'};
 report.rows.push(row);
 const ctx=await b.newContext({viewport:{width:1024,height:571},deviceScaleFactor:1,serviceWorkers:'block',locale:'zh-CN'});
 try{
  await ctx.route('**/*',r=>{const u=new URL(r.request().url());if(/^https?:$/.test(u.protocol)&&u.origin!==origin){row.external.push(u.origin);return r.abort();}return r.continue();});
  const p=await ctx.newPage();p.setDefaultTimeout(22000);p.on('pageerror',e=>row.errors.push(e.message));
  await p.goto(origin+'/PhysForge/?model='+model+'&preset='+preset,{waitUntil:'networkidle'});
  await p.waitForFunction(({model,preset})=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===model&&document.querySelector('[data-testid=preset-select]')?.value===preset,{model,preset});
  if(stage){
    await p.getByTestId('btn-fullscreen-speech').click();
    await p.getByTestId('btn-exit-fullscreen-speech').waitFor();
    await p.waitForFunction(()=>!!document.querySelector('[data-testid=three-stage-container] canvas'));
  }
  const playback=p.getByTestId(stage?'fullscreen-controls':'topbar-transport').getByTestId('btn-play-pause');
  const detailIds=stage?['e10-formula-detail','e10-more-stage-tools']:['b4-preset-full-detail'];
  const status=()=>playback.getAttribute('aria-label');
  const waitPlayback=val=>p.waitForFunction(({parent,val})=>document.querySelector('[data-testid='+parent+'] [data-testid=btn-play-pause]')?.getAttribute('aria-label')===val,{parent:stage?'fullscreen-controls':'topbar-transport',val});
  for(const id of detailIds){
    const panel=p.getByTestId(id), summary=panel.locator('summary').first();
    assert.equal(await status(),'运行');
    assert.equal(await panel.evaluate(e=>e.open),false);
    await summary.focus();
    assert.ok(await summary.evaluate(e=>e===document.activeElement));
    await p.keyboard.press('Space');
    if(input==='baseline'){
      await waitPlayback('暂停');
      assert.equal(await panel.evaluate(e=>e.open),false,'stale product should objectively reproduce native activation intercepted');
      row.checks.push({id,verdict:'REPRODUCED_SHORTCUT_INTERCEPTION_NATIVE_CLOSED',playback:await status()});
    }else{
      await p.waitForFunction(id=>document.querySelector('[data-testid="'+id+'"]').open,id);
      assert.equal(await status(),'运行','detail keyboard operation started playback');
      assert.equal(await summary.evaluate(e=>e===document.activeElement),true);
      row.checks.push({id,verdict:'PASS_NATIVE_SPACE_AND_PAUSED',playback:await status()});
    }
    await p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);});
    const file=(stage?'e10':'b4')+'-'+id+'.png';
    const shot=await p.screenshot({path:out+'/'+file});
    row.originals.push({file,sha256:createHash('sha256').update(shot).digest('hex')});
    if(input==='baseline'){
      await playback.click();await waitPlayback('运行');
    }else{
      await p.keyboard.press('Space');
      assert.equal(await panel.evaluate(e=>e.open),false);
      assert.equal(await status(),'运行');
      // Enter remains native, independent of the global shortcut.
      await p.keyboard.press('Enter');
      assert.equal(await panel.evaluate(e=>e.open),true);
      await p.keyboard.press('Enter');
      assert.equal(await panel.evaluate(e=>e.open),false);
    }
  }
  // The classroom still honors Space on the neutral document, and Space on the real button only toggles once.
  if(input==='candidate'){
    await p.locator('body').evaluate(x=>{x.tabIndex=-1;x.focus();});
    await p.keyboard.press('Space');await waitPlayback('暂停');
    await p.keyboard.press('Space');await waitPlayback('运行');
    await playback.focus();await p.keyboard.press('Space');await waitPlayback('暂停');
    await p.keyboard.press('Space');await waitPlayback('运行');
    row.checks.push({verdict:'PASS_BODY_SHORTCUT_AND_BUTTON_ACTIVATION'});
  }
  assert.deepEqual(row.errors,[]);assert.deepEqual(row.external,[]);
  row.status=input==='baseline'?'BASELINE_REPRODUCED':'PASS_NATIVE_AND_CLASSROOM';
 }catch(e){row.error=String(e?.stack??e);}
 finally{await ctx.close();await fs.writeFile(out+'/report.json',JSON.stringify(report,null,2)+'\n');}
}
}finally{await b.close();await new Promise(r=>server.close(r));}
console.log(JSON.stringify(report.rows.map(({name,status,error,checks})=>({name,status,error,checks}))));
assert.deepEqual(report.rows.map(x=>x.status),Array(2).fill(input==='baseline'?'BASELINE_REPRODUCED':'PASS_NATIVE_AND_CLASSROOM'));
