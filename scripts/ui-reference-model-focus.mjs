import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {startDistServer,launchBrowser} from './visual-audit.mjs';
const product='260f58fc63967db307083a3376bbb4dc6ad6de66',dist='apps/web/dist',out=path.resolve('artifacts/ui-reference-model-focus');
fs.mkdirSync(out,{recursive:true});
const hash=b=>createHash('sha256').update(b).digest('hex');
const build=JSON.parse(fs.readFileSync(path.join(dist,'t02-build-provenance.json'),'utf8'));
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{const f=path.join(d,e.name);return e.isDirectory()?walk(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),hash(fs.readFileSync(f))]];});
assert.equal(build.source,product);assert.equal(build.distSha256,hash(JSON.stringify(walk(dist))));assert.equal(build.indexSha256,hash(fs.readFileSync(path.join(dist,'index.html'))));
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
assert.ok(execFileSync('git',['diff','--name-only',product,source],{encoding:'utf8'}).trim().split('\n').every(p=>/^(scripts\/|docs\/|\.github\/workflows\/|CHAT_SESSION_HANDOFF\.md$)/.test(p)));
const report={source,product,build,rows:[],errors:[],scope:'M08 and M05 default direct fit, physical state and visible moving blocks; not full-preset sign-off'};
const write=()=>fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));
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
const settle=page=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const read=(page,key)=>page.evaluate(key=>{const c=document.querySelector('[data-testid=simulation-canvas]');return {s:JSON.parse(c.dataset[key+'Rendered']),v:JSON.parse(c.dataset[key+'Viewport']),auto:c.dataset[key+'AutoFit'],box:{x:c.getBoundingClientRect().x,y:c.getBoundingClientRect().y,w:c.getBoundingClientRect().width,h:c.getBoundingClientRect().height}}},key);
const cases=[{model:'mech-spring-separation',key:'spring',preset:'horizontal-natural-length-sep',end:1.7,old:{1024:{studio:.4216494845360825,fullscreen:.23362658846529813},1920:{studio:.3913491246138002,fullscreen:.23949169110459434}}},{model:'mech-block-conveyor',key:'contact',preset:'conveyor-horizontal-startup',end:2,old:{1024:{studio:.3319587628865979,fullscreen:.3978494623655914},1920:{studio:.364572605561277,fullscreen:.4555229716520039}}}];
function physical(r,key){const {s,v,box}=r;assert.ok(Number.isFinite(v.scale)&&v.scale>0);const ppm=.24*Math.min(v.width,v.height)*v.scale,ox=.45*v.width+v.offsetX,oy=.5*v.height+v.offsetY;const blocks=key==='spring'?[[s.s1,.34,.24],[s.s2+.34,.34,.24]]:[[s.xBlock,.55,.42]];for(const [x,w,h] of blocks){const b=[ox+(x-w/2)*ppm,ox+(x+w/2)*ppm,oy-h*ppm,oy];assert.ok(b.every(Number.isFinite)&&b[0]>=-1&&b[1]<=v.width+1&&b[2]>=-1&&b[3]<=v.height+1,JSON.stringify({t:s.t,key,b,v,box}));}
 if(key==='spring'){assert.ok(Math.abs(s.energyResidual)<1e-6&&s.gap>=-1e-9&&s.normalForceN>=-1e-9,JSON.stringify(s));}
 else assert.ok(Math.abs(s.totalMechanicalEnergy+s.dissipatedEnergy-s.carrierWork)<1e-6,JSON.stringify(s));
 return ppm;}
let browser,server;
try{
 const served=await startDistServer();server=served.server;browser=await launchBrowser();
 for(const item of cases)for(const [w,h] of [[1024,571],[1920,1080]]){
  const entry={model:item.model,w,h},row={...entry,frames:[],issues:[],samples:[]};report.rows.push(row);
  const ctx=await browser.newContext({viewport:{width:w,height:h},deviceScaleFactor:1,serviceWorkers:'block',locale:'zh-CN'});const page=await ctx.newPage();page.setDefaultTimeout(10000);
  page.on('pageerror',e=>row.issues.push(e.message));page.on('console',m=>{if(m.type()==='error')row.issues.push(m.text())});page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(served.origin+'/'))row.issues.push(r.url())});
  try{
   await page.goto(served.origin+'/PhysForge/?model='+item.model);
   await page.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,item.model);
   await page.getByTestId('preset-select').waitFor();assert.equal(await page.getByTestId('preset-select').inputValue(),item.preset);await settle(page);
   const studio=await read(page,item.key);assert.equal(studio.s.t,0);physical(studio,item.key);row.initialStudio=studio;row.frames.push(await capture(page,entry,'studio'));
   await page.getByTestId('btn-fullscreen-speech').click();await page.getByTestId('btn-exit-fullscreen-speech').waitFor();await settle(page);
   const initial=await read(page,item.key);assert.deepEqual(initial.s,studio.s);assert.equal(initial.auto,'true');physical(initial,item.key);row.initialFullscreen=initial;row.frames.push(await capture(page,entry,'fullscreen'));
   row.gain=Object.fromEntries(row.frames.map(f=>[f.phase,f.metrics.extentX/item.old[w][f.phase]]));
   assert.ok(item.key==='spring'?row.gain.fullscreen>1.15:row.gain.studio>1.03,JSON.stringify(row.gain));
   await page.getByTestId('fullscreen-controls').getByTestId('btn-play-pause').click();
   row.samples=await page.evaluate(async({key,end})=>{const samples=[];const deadline=performance.now()+10000;let last=-1;while(performance.now()<deadline){await new Promise(requestAnimationFrame);const c=document.querySelector('[data-testid=simulation-canvas]');const s=JSON.parse(c.dataset[key+'Rendered']),v=JSON.parse(c.dataset[key+'Viewport']);if(s.t!==last){const q=c.getBoundingClientRect();samples.push({s,v,auto:c.dataset[key+'AutoFit'],box:{x:q.x,y:q.y,w:q.width,h:q.height}});last=s.t;}if(s.t>=end)break;}return samples;},{key:item.key,end:item.end});
   await page.getByTestId('fullscreen-controls').getByTestId('btn-play-pause').click();await settle(page);
   assert.ok(row.samples.length>20&&row.samples.at(-1).s.t>=item.end,JSON.stringify({n:row.samples.length,last:row.samples.at(-1)?.s}));
   for(const r of row.samples)physical(r,item.key);
   const late=await read(page,item.key);physical(late,item.key);row.late=late;
   if(item.key==='spring')assert.ok(late.s.separated&&late.s.gap>0);else assert.ok(late.s.coMovingLocked&&Math.abs(late.s.vBlock-late.s.vCarrier)<1e-8);
   row.frames.push(await capture(page,entry,'fullscreen-late'));await page.getByTestId('btn-exit-fullscreen-speech').click();await settle(page);assert.deepEqual((await read(page,item.key)).s,late.s);
  }catch(e){row.issues.push(String(e));}finally{await ctx.close();write();console.log('FOCUS_ROW',JSON.stringify({model:item.model,w,gain:row.gain,samples:row.samples.length,issues:row.issues}));}
 }
}catch(e){report.errors.push(String(e));}finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));write();}
if(report.errors.length||report.rows.length!==4||report.rows.some(r=>r.issues.length||r.frames.length!==3))process.exitCode=1;
