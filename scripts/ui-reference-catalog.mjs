// Diagnostic only: measure rendered foreground, not Canvas DOM area.
// Never infer a physical bounding box or a visual sign-off from a pixel threshold.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {simulationCatalog} from '../simulations/catalog.ts';
import {startDistServer,launchBrowser} from './visual-audit.mjs';
const shard=Number(process.env.SHARD??0),parts=Number(process.env.PARTS??4);
assert.ok(Number.isInteger(shard)&&shard>=0&&shard<parts);
const ids=simulationCatalog.map(p=>p.meta.id);assert.equal(ids.length,43);assert.equal(new Set(ids).size,43);
const out=path.resolve('artifacts/ui-reference-catalog',String(shard));fs.mkdirSync(out,{recursive:true});
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const hash=b=>createHash('sha256').update(b).digest('hex');
const report={source,scope:'default presets only; civilian brake for mixed-use model; not full-preset, motion or visual acceptance',shard,parts,rows:[],errors:[],
 method:'From actual browser screenshot, exclude floating UI rectangles and sample visible stage. Count pixels with luminance >= 66 or saturation spread >= 36 and max RGB >= 65. Report 5–95% foreground coordinate quantiles, projected extent vs available stage, density, and centroid. Labels, axes, grids, filled backgrounds, and unrelated foreground may affect this heuristic; review raw screenshots before any correction.'};
const write=()=>fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));
let browser,server;
async function capture(page,entry,phase){
  await page.waitForFunction(model=>{
    const three=document.querySelector('[data-testid="three-stage-container"]');
    const c=three?.querySelector('canvas')??document.querySelector('[data-testid="simulation-canvas"]');
    if(!c||!c.width||!c.height||!c.getBoundingClientRect().width)return false;
    if(three&&model==='em-3d-magnetic-fields')return !!three.getAttribute('data-magnetic-rendered');
    if(three&&model==='stse-tokamak-magnetic-mirror')return !!three.getAttribute('data-s01-rendered');
    return true;
  },entry.model,{timeout:20000});
  await page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
  const geometry=await page.evaluate(()=>{
    const rect=e=>{if(!e)return null;const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>0&&r.height>0&&s.display!=='none'&&s.visibility!=='hidden'?{x:r.x,y:r.y,w:r.width,h:r.height}:null};
    const c=[...document.querySelectorAll('[data-testid="stage-canvas-box"] canvas')].find(e=>rect(e));
    const ids=['topbar','left-catalog-rail','right-control-panel','floating-scope-dock','stage-tool-dock','fullscreen-title','fullscreen-formula','fullscreen-controls'];
    return {stage:rect(c),mask:ids.map(id=>({id,...rect(document.querySelector('[data-testid="'+id+'"]'))})).filter(r=>r.w>0),zoom:document.querySelector('[data-testid="viewport-zoom-badge"]')?.textContent??null};
  });
  assert.ok(geometry.stage,'visible canvas missing');
  const name=entry.model+'-'+entry.w+'x'+entry.h+'-'+phase+'.png';
  const bytes=await page.screenshot({path:path.join(out,name),animations:'disabled',timeout:15000});
  const metrics=await page.evaluate(async({png,geometry})=>{
    const blob=new Blob([Uint8Array.from(atob(png),c=>c.charCodeAt(0))],{type:'image/png'});
    const im=await createImageBitmap(blob);
    const {stage,mask}=geometry,scale=Math.min(1,1024/im.width);
    const c=document.createElement('canvas');c.width=Math.round(im.width*scale);c.height=Math.round(im.height*scale);
    const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(im,0,0,c.width,c.height);im.close();
    const pix=ctx.getImageData(0,0,c.width,c.height).data;
    const histX=new Uint32Array(c.width),histY=new Uint32Array(c.height);
    let n=0,available=0,sx=0,sy=0,minX=c.width,maxX=0,minY=c.height,maxY=0;
    const contains=(r,x,y,margin=0)=>x>=r.x-margin&&x<r.x+r.w+margin&&y>=r.y-margin&&y<r.y+r.h+margin;
    for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++){
      const px=(x+.5)/scale,py=(y+.5)/scale;
      if(!contains(stage,px,py)||mask.some(r=>contains(r,px,py,2)))continue;
      available++;minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);
      const k=4*(y*c.width+x),r=pix[k],g=pix[k+1],b=pix[k+2],hi=Math.max(r,g,b),lo=Math.min(r,g,b);
      if((.2126*r+.7152*g+.0722*b)<66&&!(hi-lo>=36&&hi>=65))continue;
      n++;histX[x]++;histY[y]++;sx+=x;sy+=y;
    }
    function q(hist,f){let total=0;for(let i=0;i<hist.length;i++){total+=hist[i];if(total>=n*f)return i}return hist.length-1}
    if(!n||!available)return {foreground:n,available,empty:true};
    const x0=q(histX,.05),x1=q(histX,.95),y0=q(histY,.05),y1=q(histY,.95);
    return {foreground:n,available,density:n/available,extentX:(x1-x0+1)/(maxX-minX+1),extentY:(y1-y0+1)/(maxY-minY+1),
      extentArea:(x1-x0+1)*(y1-y0+1)/((maxX-minX+1)*(maxY-minY+1)),boundsCss:[x0/scale,y0/scale,x1/scale,y1/scale],
      centroidCss:[sx/n/scale,sy/n/scale],sampleScale:scale};
  },{png:bytes.toString('base64'),geometry});
  return {phase,file:name,sha256:hash(bytes),geometry,metrics};
}
try{
 const served=await startDistServer();server=served.server;browser=await launchBrowser();report.browser=browser.version();
 const slate=ids.flatMap(model=>[{model,w:1024,h:571},{model,w:1920,h:1080}]).filter((_,i)=>i%parts===shard);
 for(const entry of slate){
  const row={...entry,preset:null,frames:[],issues:[]};report.rows.push(row);
  const context=await browser.newContext({viewport:{width:entry.w,height:entry.h},deviceScaleFactor:1,serviceWorkers:'block',locale:'zh-CN'});
  const page=await context.newPage();page.setDefaultTimeout(10000);
  page.on('pageerror',e=>row.issues.push('page:'+e.message));
  page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(served.origin+'/'))row.issues.push('external:'+r.url());});
  try{
   const u=new URL('/PhysForge/',served.origin);u.searchParams.set('model',entry.model);
   await page.goto(u.href,{waitUntil:'domcontentloaded',timeout:18000});
   await page.waitForFunction(id=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===id,entry.model);
   const preset=page.getByTestId('preset-select');await preset.waitFor({state:'visible'});
   if(entry.model==='stse-em-launch-regen-brake')await preset.selectOption('ev-pure-em-regen-brake');
   row.preset=await preset.inputValue();assert.ok(row.preset);
   row.frames.push(await capture(page,entry,'studio'));
   await page.getByTestId('btn-fullscreen-speech').click();
   await page.getByTestId('btn-exit-fullscreen-speech').waitFor({state:'visible'});
   row.frames.push(await capture(page,entry,'fullscreen'));
  }catch(e){row.issues.push(String(e));}finally{await context.close();write();console.log('CATALOG_ROW',JSON.stringify({model:row.model,w:row.w,frames:row.frames.map(f=>({phase:f.phase,extent:f.metrics.extentArea,density:f.metrics.density})),issues:row.issues}));}
 }
 report.expected=slate.length;
}catch(e){report.errors.push(String(e));}
finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));write();}
const complete=report.rows.filter(r=>r.frames.length===2&&r.issues.length===0);
console.log('CATALOG_SUMMARY',JSON.stringify({shard,expected:report.expected,complete:complete.length,errors:report.errors}));
if(report.errors.length||complete.length!==report.expected)process.exitCode=1;
