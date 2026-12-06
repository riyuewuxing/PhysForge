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
assert.equal(source,process.env.GITHUB_SHA);
assert.equal(git(['merge-base',product,source]),product);
assert.equal(git(['diff','--quiet',product,source,'--','apps/web','apps/singlefile-exporter','packages','simulations/builder-composite-em-field','simulations/em-3d-magnetic-fields',':(exclude)apps/singlefile-exporter/b4-standalone-han.d.mts']), '');
const assigned=[
 ['builder-composite-em-field','circle-magnetic-focusing'],
 ['builder-composite-em-field','halfspace-rotating-circles'],
 ['builder-composite-em-field','circle-scaling-circles'],
 ['builder-composite-em-field','crossed-eb-cycloid'],
 ['builder-composite-em-field','misconception-lorentz-work'],
 ['em-3d-magnetic-fields','helmholtz-uniform-core-3d'],
 ['em-3d-magnetic-fields','single-loop-biot-savart'],
 ['em-3d-magnetic-fields','finite-solenoid-3d'],
 ['em-3d-magnetic-fields','uniform-3d-helical-pitch'],
 ['em-3d-magnetic-fields','uniform-negative-charge'],
 ['em-3d-magnetic-fields','uniform-negative-field'],
 ['em-3d-magnetic-fields','uniform-zero-field'],
 ['em-3d-magnetic-fields','uniform-parallel-only'],
 ['em-3d-magnetic-fields','finite-wire-reverse']
];
const exports=[],offline=[],pageErrors=[],external=[],downloads=[],holds=[];
const validateSvg=async(page,svg,identity)=>{
 // Parse both actual preview and downloaded bytes. Standard namespace URIs
 // are metadata, not external loads. Every other URL remains forbidden.
 const proof=await page.evaluate(text=>{
  const doc=new DOMParser().parseFromString(text,'image/svg+xml'),root=doc.documentElement,issues=[];
  if(root.localName!=='svg'||doc.querySelector('parsererror')||!root.getAttribute('viewBox'))issues.push('invalid SVG root/viewBox');
  for(const el of doc.querySelectorAll('*')){
    if(['script','foreignObject'].includes(el.localName))issues.push('active element '+el.localName);
    for(const attr of el.attributes){
      const name=attr.name,val=attr.value;
      if(name.startsWith('on'))issues.push('event '+name);
      if((name==='xmlns'&&val==='http://www.w3.org/2000/svg')||(name==='xmlns:xlink'&&val==='http://www.w3.org/1999/xlink'))continue;
      if(/https?:\/\/|javascript:|(?:^|[(\s])\/\//i.test(val))issues.push(name+': '+val);
      if(/^(href|xlink:href|src)$/i.test(name)&&!/^#|^data:/i.test(val))issues.push('external reference '+val);
    }
  }
  if(Array.from(doc.querySelectorAll('style')).some(e=>/https?:\/\/|@import|javascript:/i.test(e.textContent||'')))issues.push('external CSS');
  return {viewBox:root.getAttribute('viewBox'),elements:doc.querySelectorAll('*').length,issues};
 },svg);
 assert.deepEqual(proof.issues,[],identity+' SVG self-containment');
 assert.ok(proof.elements>2,identity+' nonempty SVG');
 return proof;
};
let browser,server,origin;
try{
 fs.mkdirSync(out,{recursive:true});
 // Build one standalone application per authorized model group, then exercise every
 // assigned preset within that exact model file. This shares the expensive Vite
 // bundle across rows and avoids rebuilding the same model once per preset.
 const modelBuilds=new Map();
 for(const [model,preset] of assigned){
  if(!modelBuilds.has(model)){
   const file=path.join(out,'singlefile',model+'.html');
   fs.mkdirSync(path.dirname(file),{recursive:true});
   execFileSync('pnpm',['export:singlefile','--','--model='+model,'--out='+path.resolve(file)],{cwd:root,stdio:'inherit',env:process.env});
   assert.ok(fs.existsSync(file)&&fs.statSync(file).size>20000,JSON.stringify({model,file}));
   const html=fs.readFileSync(file,'utf8');
   // React mounts the canvas after the inline application script runs; static HTML only needs its shell/script. The file:// browser below verifies the actual rendered canvas.
   assert.ok(/<html[\s>]/i.test(html)&&/<script[\s>]/i.test(html),model+' standalone HTML shell/script');
   assert.ok(!/<script[^>]+src=['"]https?:|<link[^>]+href=['"]https?:|<img[^>]+src=['"]https?:/i.test(html),model+' external reference in standalone HTML');
   const bytes=fs.statSync(file).size,sha256=digest(fs.readFileSync(file));
   modelBuilds.set(model,{model,path:file,bytes,sha256});
  }
  const b=modelBuilds.get(model);
  exports.push({model,preset,path:b.path,bytes:b.bytes,sha256:b.sha256,selectedInStandalone:true});
 }
 // Actual Export Studio SVGs for each of the 14 white-listed scenes.
 ({server,origin}=await startDistServer());
 browser=await launchBrowser();
 const web=await browser.newContext({viewport:{width:1440,height:900},locale:'zh-CN',serviceWorkers:'block',acceptDownloads:true});
 const page=await web.newPage();
 page.on('pageerror',e=>pageErrors.push(e.message));
 page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))external.push(r.url());});
 for(const [model,preset] of assigned){
  await page.goto(origin+'/PhysForge/?model='+model,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(id=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===id,model);
  await selectPreset(page,preset,true);
  await page.getByTestId('btn-export-studio').click();
  const drawer=page.getByTestId('export-studio-drawer');await drawer.waitFor({state:'visible'});
  const preview=page.getByTestId('svg-preview-box').locator('svg');
  await preview.waitFor({state:'visible'});
  const svgText=await preview.evaluate(el=>el.outerHTML);
  assert.ok(svgText.includes('<svg')&&/viewBox=['"][^'"]+['"]/.test(svgText)&&svgText.includes('</svg>'),model+'/'+preset+' actual SVG preview');
  const previewProof=await validateSvg(page,svgText,model+'/'+preset+' preview');
  const downloadPromise=page.waitForEvent('download');
  await page.getByTestId('btn-download-svg').click();
  const download=await downloadPromise,filename=model+'-'+preset+'.svg',dest=path.join(out,'svg',filename);
  fs.mkdirSync(path.dirname(dest),{recursive:true});await download.saveAs(dest);
  const bytes=fs.readFileSync(dest,'utf8');
  assert.ok(bytes.includes('<svg')&&bytes.includes('</svg>')&&/viewBox=['"][^'"]+['"]/.test(bytes),model+'/'+preset+' actual downloaded SVG');
  const downloadedProof=await validateSvg(page,bytes,model+'/'+preset+' download');
  downloads.push({model,preset,path:dest,bytes:Buffer.byteLength(bytes),sha256:digest(Buffer.from(bytes)),viewBox:downloadedProof.viewBox,previewProof,downloadedProof});
  await page.getByTestId('btn-close-export-studio').click();
 }
 assert.deepEqual(pageErrors,[]);assert.deepEqual(external,[]);
 await web.close();

 // Open every exact exported HTML by file://, intercept any network request,
 // verify the requested preset, run/pause/reset the real Canvas fallback and
 // retain an original screenshot plus content hash.
 for(const x of exports){
  const ctx=await browser.newContext({viewport:{width:1280,height:800},locale:'zh-CN',serviceWorkers:'block',offline:true});
  const p=await ctx.newPage(),net=[],errors=[];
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
    const reset=p.getByRole('button',{name:'重置',exact:true});await reset.click();
    await p.waitForFunction(()=>Number(document.querySelector('[data-testid="sf-summary-clock"]')?.getAttribute('data-sample-time'))===0);
    const restored=await snap('reset');
    assert.deepEqual(errors,[]);assert.deepEqual(net,[]);
    offline.push({model:x.model,preset:x.preset,htmlSha256:x.sha256,timeAfterPlayPause:pausedAt,networkRequests:net,initial,paused,restored,rendered,status:'PASS_SCOPED'});
  }catch(err){holds.push({model:x.model,preset:x.preset,issues:String(err),errors,net});await p.screenshot({path:path.join(dir,stem+'-HOLD.png')}).catch(()=>{});}
  finally{await ctx.close();}
 }
 assert.equal(exports.length,14);assert.equal(downloads.length,14);assert.equal(offline.length+holds.length,14);
 assert.deepEqual(pageErrors,[]);
 fs.writeFileSync(path.join(out,'report.json'),JSON.stringify({source,product,assigned,modelBuilds:[...modelBuilds.values()],exports,downloads,offline,holds,pageErrors,external},null,2)+'\n');
 console.log(JSON.stringify({exports:exports.length,svg:downloads.length,offline:offline.length,holds}));
 if(holds.length)process.exitCode=1;
}finally{
 fs.writeFileSync(path.join(out,'report.json'),JSON.stringify({source,product,assigned,exports,downloads,offline,holds,pageErrors,external},null,2)+'\n');
 await browser?.close();
 if(server)await new Promise(resolve=>server.close(resolve));
}