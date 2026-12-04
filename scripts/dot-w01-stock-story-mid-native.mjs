import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const model='wave-vibration-coupling', preset='transverse-slope-rule';
const out='artifacts/w01-stock-story-mid';
fs.mkdirSync(out,{recursive:true});
const hash=b=>createHash('sha256').update(b).digest('hex');
const report={source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),status:'INCOMPLETE',cases:[],failures:[],r1:{run:47416060258,artifact:15883602958,correctedRight:true,originalUhdLeftEndpointCss:-18.7116}};
const get=p=>p.evaluate(()=>{
 const c=document.querySelector('[data-testid="simulation-canvas"]'),f=document.querySelector('[data-testid="fullscreen-formula"]');
 if(!c?.dataset.waveRendered)return null;
 const r=e=>{const b=e?.getBoundingClientRect();return b?{l:b.left,r:b.right,t:b.top,b:b.bottom,w:b.width,h:b.height}:null;};
 const s=JSON.parse(c.dataset.waveRendered), v=JSON.parse(c.dataset.waveView), canvas=r(c);
 const m=Math.min(v.width,v.height)*.24*v.scale;
 const point=x=>({x:(v.width*.45+v.offsetX+x*m)*canvas.w/v.width,y:(v.height*.5+v.offsetY-s.amplitude*Math.sin(2*Math.PI*(s.frequency*s.t-x/s.wavelength))*m)*canvas.h/v.height});
 function visible(p){
  const x=canvas.l+p.x,y=canvas.t+p.y;
  const top=document.elementFromPoint(x,y);
  const px=Math.round(p.x*c.width/canvas.w),py=Math.round(p.y*c.height/canvas.h);
  const rgba=c.getContext('2d').getImageData(px-2,py-2,5,5).data;
  let ink=0;
  for(let j=0;j<rgba.length;j+=4){
   const [r,g,b]=rgba.slice(j,j+3);
   if(b>=180&&g>=155&&b>r+55&&g>r+50)ink++;
  }
  return {x,y,ink,hitCanvas:top===c,hitFormula:!!f&&f.contains(top)};
 }
 return {state:s,v,canvas,pane:r(f),layout:f?.dataset.layout??null,css:[innerWidth,innerHeight],points:[-4,-3.9,3.65,3.8,3.9,4].map(x=>({x,...{hit:visible(point(x))}})),
  events:window.__storyTrusted.slice(),selector:document.querySelector('[data-testid="preset-select"]')?.value??null};
});
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
async function metric(p,choice){
 await p.waitForFunction(mode=>JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.waveRendered||'null')?.mode===mode,choice);
 await settle(p);return get(p);
}
let server,browser;
try{
 const site=await startDistServer();server=site.server;browser=await launchBrowser();report.browser=browser.version();
 const dist='apps/web/dist';const walk=dir=>fs.readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name)).flatMap(e=>{
   const p=path.join(dir,e.name);return e.isDirectory()?walk(p):[[path.relative(dist,p),hash(fs.readFileSync(p))]];
 });
 report.indexSHA256=hash(fs.readFileSync(dist+'/index.html'));report.distSHA256=hash(JSON.stringify(walk(dist)));
 for(const [w,h] of [[2560,1440]]){
  const page=await browser.newPage({viewport:{width:w,height:h},deviceScaleFactor:1,serviceWorkers:'block',locale:'zh-CN'});
  const record={w,h,errors:[]};report.cases.push(record);
  page.on('pageerror',e=>record.errors.push(e.message));
  await page.addInitScript(()=>{window.__storyTrusted=[];document.addEventListener('click',e=>{const id=e.target.closest?.('[data-testid]')?.getAttribute('data-testid');if(id)window.__storyTrusted.push({id,trust:e.isTrusted});},true);});
  try{
   await page.goto(site.origin+'/PhysForge/?model='+model,{waitUntil:'domcontentloaded'});
   await page.waitForFunction(m=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===m,model);
   const dropdown=page.getByTestId('preset-select');await dropdown.selectOption(preset);
   const seed=await metric(page,'transverse');
   assert.equal(seed.selector,preset);
   await page.getByTestId('btn-fullscreen-speech').click();
   await page.getByTestId('fullscreen-formula').waitFor();await settle(page);
   const direct=await get(page);assert.equal(direct.layout,'overlay');
   const ordinary=await page.screenshot({type:'png'}), ordinaryName='2560x1440-actual-direct.png';
   fs.writeFileSync(path.join(out,ordinaryName),ordinary);record.directOriginal={file:ordinaryName,sha256:hash(ordinary)};
   assert.deepEqual(direct.state,seed.state);
   const ctrl=page.getByTestId('btn-toggle-story');await ctrl.click();
   await page.getByTestId('story-hud').waitFor();await page.waitForFunction(()=>document.querySelector('[data-testid="story-progress"]')?.textContent==='1/13');
   const story=await metric(page,'transverse');record.direct=direct;record.story=story;
   const fig=await page.screenshot({type:'png'});record.original={file:w+'x'+h+'-true-stock-story.png',sha256:hash(fig)};
   fs.writeFileSync(path.join(out,record.original.file),fig);
   assert.equal(story.layout,'docked'); assert.ok(story.v.automatic,'actual intermediate resized story camera');assert.ok(story.pane.l>=story.canvas.r-2,'formula occupies a separate lane');
   assert.deepEqual(story.state,seed.state);
   assert.equal(story.v.automatic,w>=3840);
   for(const p of story.points){
    assert.ok(p.hit.hitCanvas&&p.hit.ink>=5&&!p.hit.hitFormula,JSON.stringify(p));
    assert.ok(story.pane.l-p.hit.x>12&&p.hit.x-story.canvas.l>12,'proved x point inside the Canvas and clear of formula');
   }
   await ctrl.click();await page.getByTestId('story-hud').waitFor({state:'detached'});
   await page.getByTestId('btn-exit-fullscreen-speech').click();await dropdown.waitFor();
   const exit=await metric(page,'transverse');record.exit={selector:exit.selector,events:exit.events,exactPhysics:JSON.stringify(exit.state)===JSON.stringify(seed.state)};
   assert.equal(exit.selector,preset);assert.deepEqual(exit.state,seed.state);
   assert.deepEqual(exit.events.filter(e=>['btn-fullscreen-speech','btn-toggle-story','btn-exit-fullscreen-speech'].includes(e.id)).map(e=>[e.id,e.trust]),[
    ['btn-fullscreen-speech',true],['btn-toggle-story',true],['btn-toggle-story',true],['btn-exit-fullscreen-speech',true]]);
   assert.deepEqual(record.errors,[]);
  }catch(e){report.failures.push({w,error:String(e.stack??e)});try{await page.screenshot({path:path.join(out,'stopped-'+w+'.png')});}catch{}}
  finally{await page.close();}
 }
 report.status=report.failures.length?'HOLD_RETAINED':'PASS_GENERATED_STOCK_STORY_ACTUAL_FORMULA_CLEAR_AND_ID_RETAINED';
 if(report.failures.length)process.exitCode=1;
}catch(e){report.failures.push({setup:String(e.stack??e)});process.exitCode=1;}
finally{
 await browser?.close();await new Promise(r=>server?.close(r)??r());
 fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify({status:report.status,failures:report.failures}));
}
