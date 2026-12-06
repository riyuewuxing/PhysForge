import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from '../visual-audit.mjs';

const root=process.cwd(),out='artifacts/q03/export-offline',digest=b=>createHash('sha256').update(b).digest('hex');
const git=args=>execFileSync('git',args,{encoding:'utf8'}).trim();
const source=git(['rev-parse','HEAD']),product='5bcb02b5e8deba05eeeb9695e6283d8534f5cabc';
assert.equal(source,process.env.GITHUB_SHA);
assert.equal(git(['merge-base',product,source]),product);
assert.equal(git(['diff','--quiet',product,source,'--','apps/web','simulations']), '');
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
const exports=[],offline=[],pageErrors=[],external=[],downloads=[];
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
  assert.ok(!/<script|https?:\/\//i.test(svgText),model+'/'+preset+' SVG must remain self-contained');
  const downloadPromise=page.waitForEvent('download');
  await page.getByTestId('btn-download-svg').click();
  const download=await downloadPromise,filename=model+'-'+preset+'.svg',dest=path.join(out,'svg',filename);
  fs.mkdirSync(path.dirname(dest),{recursive:true});await download.saveAs(dest);
  const bytes=fs.readFileSync(dest,'utf8');
  assert.ok(bytes.includes('<svg')&&bytes.includes('</svg>')&&/viewBox=['"][^'"]+['"]/.test(bytes),model+'/'+preset+' actual downloaded SVG');
  assert.ok(!/<script|https?:\/\//i.test(bytes),model+'/'+preset+' downloaded SVG contains external or active content');
  downloads.push({model,preset,path:dest,bytes:Buffer.byteLength(bytes),sha256:digest(Buffer.from(bytes)),viewBox:bytes.match(/viewBox=['"]([^'"]+)/)?.[1]??null});
  await page.getByTestId('btn-close-export-studio').click();
 }
 assert.deepEqual(pageErrors,[]);assert.deepEqual(external,[]);
 await web.close();

 // Open every exact exported HTML by file://, intercept any network request,
 // verify the requested preset, run/pause/reset the real Canvas fallback and
 // retain an original screenshot plus content hash.
 for(const x of exports){
  const ctx=await browser.newContext({viewport:{width:1280,height:800},locale:'zh-CN',serviceWorkers:'block'});
  const p=await ctx.newPage();
  const fileURL=pathToFileURL(path.resolve(x.path)).href;
  const net=[];
  p.on('pageerror',e=>pageErrors.push(e.message));
  p.on('request',r=>{if(/^https?:/.test(r.url()))net.push(r.url());});
  await p.route(/^https?:\/\//,route=>route.abort());
  await p.goto(fileURL,{waitUntil:'load',timeout:30000});
  await p.waitForFunction(()=>!!document.querySelector('[data-testid=app-shell]')&&!!document.querySelector('[data-testid=simulation-canvas]'),null,{timeout:20000});
  await selectPreset(p,x.preset,true);
  const active=await p.locator('[data-testid=preset-select]').inputValue();
  assert.equal(active,x.preset,x.model+'/'+x.preset+' standalone initial preset');
  const canvas=p.getByTestId('simulation-canvas');await canvas.waitFor({state:'visible',timeout:10000});
  const before=await canvas.screenshot({path:path.join(out,'offline',x.model+'-'+x.preset+'-initial.png')});
  const play=p.locator('[data-testid=btn-play-pause]:visible');await play.click();
  await p.waitForFunction(()=>{const c=document.querySelector('[data-testid=simulation-canvas]');return Number(c?.dataset.b1Time??c?.dataset.simTime??0)>=0.25;},null,{timeout:12000});
  const pausedAt=await canvas.evaluate(c=>Number(c.dataset.b1Time??c.dataset.simTime??0));
  await play.click();await p.waitForTimeout(80);
  assert.ok(await canvas.evaluate(c=>Number(c.dataset.b1Time??c.dataset.simTime??0))>=pausedAt);
  await p.locator('[data-testid=btn-reset]:visible').click();
  await p.waitForFunction(()=>{const c=document.querySelector('[data-testid=simulation-canvas]');return Number(c?.dataset.b1Time??c?.dataset.simTime??0)===0;},null,{timeout:10000});
  assert.deepEqual(net,[],x.model+'/'+x.preset+' file:// external requests');
  const state={model:x.model,preset:x.preset,fileURL,bytes:x.bytes,htmlSha256:x.sha256,
    initialScreenshotSha256:digest(before),timeAfterPlayPause:pausedAt,networkRequests:net};
  offline.push(state);
  await ctx.close();
 }
 assert.equal(exports.length,14);assert.equal(downloads.length,14);assert.equal(offline.length,14);
 assert.deepEqual(pageErrors,[]);
 fs.writeFileSync(path.join(out,'report.json'),JSON.stringify({source,product,assigned,modelBuilds:[...modelBuilds.values()],exports,downloads,offline,pageErrors,external},null,2)+'\n');
 console.log(JSON.stringify({exports:exports.length,svg:downloads.length,offline:offline.length}));
}finally{
 await browser?.close();
 if(server)await new Promise(resolve=>server.close(resolve));
}