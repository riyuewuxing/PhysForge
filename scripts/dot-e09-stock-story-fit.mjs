import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const dir='artifacts/e09-stock-story-fit';
fs.mkdirSync(dir,{recursive:true});
const report={source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),cases:[],errors:[],status:'HOLD'};
const id='em-lc-rlc-oscillation',preset='lc-free-energy-exchange';
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;for(let n=0;n<5;n++)await new Promise(requestAnimationFrame)});
const capture=p=>p.evaluate(()=>{
 const c=document.querySelector('[data-testid=simulation-canvas]'),v=JSON.parse(c.dataset.lcView||'null'),s=JSON.parse(c.dataset.lcRendered||'null'),cb=c.getBoundingClientRect();
 const box=(r)=>r?{l:r.left,r:r.right,t:r.top,b:r.bottom}:null;
 const rect=(id)=>box(document.querySelector('[data-testid="'+id+'"]')?.getBoundingClientRect());
 const ppm=Math.min(v.width,v.height)*.24*v.scale;
 const xx=x=>cb.left+(v.width*.45+v.offsetX+x*ppm)*cb.width/v.width;
 const yy=y=>cb.top+(v.height*.5+v.offsetY-y*ppm)*cb.height/v.height;
 const a={l:xx(v.bounds.minX),r:xx(v.bounds.maxX),t:yy(v.bounds.maxY),b:yy(v.bounds.minY)};
 return{v,s,a,canvas:box(cb),formula:rect('fullscreen-formula'),title:rect('fullscreen-title'),controls:rect('fullscreen-controls'),hud:rect('story-hud')};
});
const gap=(a,c)=>Math.max(c.l-a.r,a.l-c.r,c.t-a.b,a.t-c.b);
const snap=async(p,name)=>{const file=name+'.png',buf=await p.screenshot();fs.writeFileSync(path.join(dir,file),buf);return{file,sha256:createHash('sha256').update(buf).digest('hex')}};
let browser,server;
try{
 const serv=await startDistServer();server=serv.server;browser=await launchBrowser();report.browser=browser.version();
 for(const [width,height] of [[1024,576],[1280,720],[1920,1080],[2560,1440],[3840,2160]]){
  const c={width,height};report.cases.push(c);
  const ctx=await browser.newContext({viewport:{width,height},locale:'zh-CN',deviceScaleFactor:1,serviceWorkers:'block'});const p=await ctx.newPage();
  p.setDefaultTimeout(12000);p.on('pageerror',e=>report.errors.push(e.message));
  try{
   await p.goto(serv.origin+'/PhysForge/?model='+id,{waitUntil:'domcontentloaded'});
   await p.waitForFunction(n=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===n,id);
   await p.getByTestId('preset-select').selectOption(preset);
   await p.getByTestId('btn-fullscreen-speech').click();await p.getByTestId('fullscreen-formula').waitFor();await settle(p);
   c.direct=await capture(p);assert.equal(c.direct.s.mode,'lc-undamped');assert.equal(c.direct.s.t,0);assert.equal(c.direct.v.automatic,true);assert.equal(c.direct.v.stockStory,false);
   await p.getByTestId('btn-toggle-story').click();const hud=p.getByTestId('story-hud');await hud.waitFor();
   await p.waitForFunction(()=>document.querySelector('[data-testid=story-progress]')?.textContent==='1/9');await settle(p);
   c.story=await capture(p);c.original=await snap(p,width+'-stock-LC-first-generated-beat');
   assert.equal(c.story.v.stockStory,true);assert.equal(c.story.v.automatic,true);
   assert.deepEqual(c.story.s,c.direct.s);
   assert.ok(c.story.a.l>c.story.canvas.l+12&&c.story.a.r<c.story.canvas.r-12&&c.story.a.b<c.story.canvas.b-12);
   assert.ok(c.story.a.r-c.story.a.l>160&&c.story.a.b-c.story.a.t>95,'legible physics scene');
   for(const item of [c.story.formula,c.story.title,c.story.hud,c.story.controls])if(item)assert.ok(gap(c.story.a,item)>=12,JSON.stringify({k:item,a:c.story.a}));
   if(width===1280){
    await hud.getByRole('button',{name:/第 2 镜/}).click();
    await p.waitForFunction(()=>document.querySelector('[data-testid=story-progress]')?.textContent==='2/9');await settle(p);
    c.other=await capture(p);assert.equal(c.other.v.stockStory,false);assert.equal(c.other.v.automatic,false);assert.notEqual(c.other.s.mode,'lc-undamped');
    await hud.getByRole('button',{name:/第 1 镜/}).click();
    await p.waitForFunction(()=>document.querySelector('[data-testid=story-progress]')?.textContent==='1/9');await settle(p);
    const re=await capture(p);assert.equal(re.v.stockStory,true);assert.deepEqual(re.s,c.direct.s);
    const cv=p.getByTestId('simulation-canvas'),rect=await cv.boundingBox();await p.mouse.move(rect.x+rect.width*.38,rect.y+rect.height*.5);await p.mouse.wheel(0,95);await settle(p);
    c.manual=await capture(p);assert.equal(c.manual.v.stockStory,false);assert.equal(c.manual.v.automatic,false);assert.notEqual(c.manual.v.scale,re.v.scale);assert.deepEqual(c.manual.s,re.s);
   }
   c.status='PASS_SCOPED';
  }catch(err){c.status='HOLD';c.error=String(err.stack??err);try{c.stopped=await snap(p,width+'-raw-stopped')}catch{}}
  finally{await ctx.close();}
 }
 assert.deepEqual(report.errors,[]);if(!report.cases.every(c=>c.status==='PASS_SCOPED'))throw new Error('native source scope held');report.status='PASS_SCOPED';
}catch(err){report.error=String(err.stack??err);process.exitCode=1;}
finally{await browser?.close();await new Promise(r=>server?.close(r)??r());fs.writeFileSync(path.join(dir,'report.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({status:report.status,error:report.error,cases:report.cases.map(c=>[c.width,c.status,c.error])}));}
