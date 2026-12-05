import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const out='artifacts/e02-closed-capacitor-stock-story',id='em-capacitor-millikan',preset='closed-switch-const-u';
fs.mkdirSync(out,{recursive:true});const report={source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),cases:[],errors:[],status:'HOLD'};
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;for(let n=0;n<5;n++)await new Promise(requestAnimationFrame)});
const cap=p=>p.evaluate(()=>{
 const c=document.querySelector('[data-testid=simulation-canvas]'),b=c.getBoundingClientRect(),v=JSON.parse(c.dataset.capacitorView),s=JSON.parse(c.dataset.capacitorRendered);
 const r=id=>{const t=document.querySelector('[data-testid="'+id+'"]')?.getBoundingClientRect();return t?{l:t.left,r:t.right,t:t.top,b:t.bottom}:null;};
 const x=x=>b.left+x*b.width/v.width,y=y=>b.top+y*b.height/v.height;
 const meter=v.boxes.find(o=>o.id==='meter'),g=meter?{l:x(meter.left),r:x(meter.right),t:y(meter.top),b:y(meter.bottom)}:null;
 return{s,v,meter:g,stage:r('simulation-canvas'),formula:r('fullscreen-formula'),title:r('fullscreen-title'),hud:r('story-hud'),controls:r('fullscreen-controls')};
});
const snap=async(p,n)=>{const file=n+'.png',buf=await p.screenshot();fs.writeFileSync(path.join(out,file),buf);return{file,sha256:createHash('sha256').update(buf).digest('hex')};};
const gap=(a,b)=>Math.max(a.l-b.r,b.l-a.r,a.t-b.b,b.t-a.b);
let browser,server;
try{
 const h=await startDistServer();server=h.server;browser=await launchBrowser();
 for(const [width,height] of [[1920,1080],[2560,1440],[3840,2160]]){
  const q={width,height};report.cases.push(q);const c=await browser.newContext({viewport:{width,height},locale:'zh-CN',deviceScaleFactor:1,serviceWorkers:'block'}),p=await c.newPage();
  p.setDefaultTimeout(12000);p.on('pageerror',e=>report.errors.push(e.message));
  try{
   await p.goto(h.origin+'/PhysForge/?model='+id);await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,id);
   await p.getByTestId('preset-select').selectOption(preset);await settle(p);
   await p.getByTestId('btn-fullscreen-speech').click();await p.getByTestId('fullscreen-formula').waitFor();await settle(p);
   q.direct=await cap(p);assert.equal(q.direct.s.distanceMm,16);assert.equal(q.direct.s.t,0);
   await p.getByTestId('btn-toggle-story').click();const hud=p.getByTestId('story-hud');await hud.waitFor();
   await hud.getByRole('button',{name:/第 2 镜/}).click();await p.waitForFunction(()=>document.querySelector('[data-testid=story-progress]')?.textContent==='2/8');await settle(p);
   q.story=await cap(p);q.original=await snap(p,width+'-actual-closed-stock-story-meter');
   assert.equal(q.story.v.stockStory,true);assert.equal(q.story.v.automatic,true);assert.deepEqual(q.story.s,q.direct.s);
   assert.equal(q.story.s.switchMode,'closed-const-u');assert.ok(Math.abs(q.story.s.voltageV-200)<1e-8);assert.ok(Math.abs(q.story.s.fieldEy+12500)<1e-7);
   q.formulaInk=await p.getByTestId('fullscreen-formula').locator('[data-readout-id] annotation').allTextContents();
   assert.ok(q.story.meter&&q.story.meter.r-q.story.meter.l>=50);
   assert.ok(q.story.meter.l>=q.story.stage.l+8&&q.story.meter.r<=q.story.stage.r-8);
   for(const z of [q.story.formula,q.story.title,q.story.hud,q.story.controls])if(z)assert.ok(gap(q.story.meter,z)>8,JSON.stringify({meter:q.story.meter,z}));
   if(width===1280){
    const b=await p.getByTestId('simulation-canvas').boundingBox();await p.mouse.move(b.x+.42*b.width,b.y+.55*b.height);await p.mouse.wheel(0,95);await settle(p);
    q.own=await cap(p);assert.equal(q.own.v.stockStory,false);assert.equal(q.own.v.automatic,false);assert.notEqual(q.own.v.scale,q.story.v.scale);assert.deepEqual(q.own.s,q.story.s);
    await hud.getByRole('button',{name:/第 4 镜/}).click();await p.waitForFunction(()=>document.querySelector('[data-testid=story-progress]')?.textContent==='4/8');await settle(p);
    q.neighbor=await cap(p);assert.equal(q.neighbor.v.stockStory,false);assert.equal(q.neighbor.v.automatic,false);assert.equal(q.neighbor.s.groundMode,'top');
   }
   q.status='PASS_SCOPED';
  }catch(e){q.status='HOLD';q.error=String(e.stack??e);try{q.stopped=await snap(p,width+'-genuine-stopped')}catch{}}
  finally{await c.close();}
 }
 assert.deepEqual(report.errors,[]);if(!report.cases.every(q=>q.status==='PASS_SCOPED'))throw new Error('native source hold');report.status='PASS_SCOPED';
}catch(e){report.error=String(e.stack??e);process.exitCode=1;}
finally{await browser?.close();await new Promise(r=>server?.close(r)??r());fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({status:report.status,error:report.error,cases:report.cases.map(q=>[q.width,q.status,q.error])}));}
