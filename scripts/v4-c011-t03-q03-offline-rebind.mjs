import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from './visual-audit.mjs';

const root=process.cwd(),out='artifacts/q03/export-offline',digest=b=>createHash('sha256').update(b).digest('hex');
const git=args=>execFileSync('git',args,{encoding:'utf8'}).trim();
const source=git(['rev-parse','HEAD']),product='45e732961fa21d3b9770d762a37c520d0c687ab3';
assert.equal(source,process.env.PHYSFORGE_PRODUCT_SHA);
assert.equal(git(['merge-base',product,source]),product);
assert.equal(git(['diff','--quiet',product,source,'--','apps/web','apps/singlefile-exporter','packages','simulations/builder-composite-em-field','simulations/em-3d-magnetic-fields',':(exclude)apps/singlefile-exporter/b4-standalone-han.d.mts']), '');

const previous=JSON.parse(fs.readFileSync('artifacts/prior-q03/q03/export-offline/report.json','utf8'));
assert.equal(previous.source,'7e4c8c65225a481527911475710ef00a110e9cc0');
assert.equal(previous.exports.length,14);assert.equal(previous.downloads.length,14);
const offline=[],holds=[],exports=previous.exports.map(x=>({...x,path:path.join('artifacts/prior-q03',x.path.replace(/^artifacts\//,'')))}));
for(const x of exports)assert.equal(digest(fs.readFileSync(x.path)),x.sha256,'exact previous HTML bytes');
for(const x of previous.downloads){const f=path.join('artifacts/prior-q03',x.path.replace(/^artifacts\//,''));assert.equal(digest(fs.readFileSync(f)),x.sha256);assert.deepEqual(x.downloadedProof.issues,[]);}
const browser=await launchBrowser();
try{
 for(const x of exports){
  const ctx=await browser.newContext({viewport:{width:1280,height:800},locale:'zh-CN',serviceWorkers:'block',offline:true});
  const p=await ctx.newPage(),net=[],errors=[];p.setDefaultTimeout(5000);
  const fileURL=pathToFileURL(path.resolve(x.path)).href,stem=x.model+'-'+x.preset;
  p.on('pageerror',err=>errors.push(err.message));p.on('request',r=>{if(/^https?:/.test(r.url()))net.push(r.url());});
  await p.route(/^https?:\/\//,route=>route.abort());
  const dir=path.join(out,'offline');fs.mkdirSync(dir,{recursive:true});
  try{
    await p.goto(fileURL,{waitUntil:'load',timeout:30000});
    const canvas=p.getByTestId('sf-canvas');await canvas.waitFor({state:'visible',timeout:15000});
    const button=p.locator('[data-preset-id="'+x.preset+'"]');
    if(await button.count()){
      if(!await button.isVisible())await p.getByTestId('sf-toggle-parameters').click();
      await button.click();assert.equal(await button.getAttribute('aria-pressed'),'true');
    }else{
      const select=p.locator('select').filter({has:p.locator('option[value="'+x.preset+'"]')});
      if(!await select.isVisible())await p.getByTestId('sf-toggle-parameters').click();
      await select.selectOption(x.preset);assert.equal(await select.inputValue(),x.preset);
    }
    const clock=p.getByTestId('sf-summary-clock'),read=async()=>Number(await clock.getAttribute('data-sample-time'));
    await p.waitForFunction(()=>Number(document.querySelector('[data-testid="sf-summary-clock"]')?.getAttribute('data-sample-time'))===0);
    const snap=async suffix=>{const file=stem+'-'+suffix+'.png',buf=await p.screenshot({path:path.join(dir,file)});return {file,sha256:digest(buf)};};
    const initial=await snap('initial'),play=p.getByTestId('sf-play-pause');
    const start=await read();assert.equal(start,0);
    await play.click();
    await p.waitForFunction(()=>Number(document.querySelector('[data-testid="sf-summary-clock"]')?.getAttribute('data-sample-time'))>=.25,null,{timeout:10000});
    if((await play.innerText()).includes('暂停'))await play.click();
    await p.waitForFunction(()=>document.querySelector('[data-testid="sf-play-pause"]')?.textContent?.includes('运行'));
    const pausedAt=await read(),paused=await snap('paused');
    await p.waitForTimeout(160);assert.equal(await read(),pausedAt,'paused clock advanced');
    const rendered=await canvas.evaluate(c=>({magnetic:c.dataset.magneticRendered??null,width:c.width,height:c.height}));
    if(rendered.magnetic)assert.ok(Math.abs(JSON.parse(rendered.magnetic).t-pausedAt)<1e-9,'canvas/summary sample mismatch');
    const reset=p.getByRole('button',{name:'复位',exact:true});assert.equal(await reset.count(),1);await reset.click();
    await p.waitForFunction(()=>Number(document.querySelector('[data-testid="sf-summary-clock"]')?.getAttribute('data-sample-time'))===0);
    const restored=await snap('reset');
    assert.deepEqual(errors,[]);assert.deepEqual(net,[]);
    offline.push({model:x.model,preset:x.preset,htmlSha256:x.sha256,timeAfterPlayPause:pausedAt,networkRequests:net,initial,paused,restored,rendered,status:'PASS_SCOPED'});
  }catch(err){holds.push({model:x.model,preset:x.preset,issues:String(err),errors,net});await p.screenshot({path:path.join(dir,stem+'-HOLD.png')}).catch(()=>{});}
  finally{await ctx.close();}
 }

 assert.equal(offline.length+holds.length,14);
 console.log(JSON.stringify({offline:offline.length,holds}));
 if(holds.length)process.exitCode=1;
}finally{
 fs.mkdirSync(out,{recursive:true});
 fs.writeFileSync(path.join(out,'report.json'),JSON.stringify({source,product,priorRun:47618649186,priorArtifact:15974104276,offline,holds},null,2)+'\n');
 await browser.close();
}
