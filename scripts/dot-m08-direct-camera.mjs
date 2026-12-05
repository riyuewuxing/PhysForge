import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const out='artifacts/m08-stock-direct-camera',model='mech-spring-separation',preset='horizontal-natural-length-sep';
fs.mkdirSync(out,{recursive:true});const report={source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),cases:[],errors:[],status:'HOLD'};
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;for(let n=0;n<5;n++)await new Promise(requestAnimationFrame)});
const cap=p=>p.evaluate(()=>{
 const c=document.querySelector('[data-testid=simulation-canvas]'),b=c.getBoundingClientRect(),s=JSON.parse(c.dataset.springRendered),v=JSON.parse(c.dataset.springViewport),ppm=.24*Math.min(v.width,v.height)*v.scale;
 const x=x=>b.left+(.45*v.width+v.offsetX+x*ppm)*b.width/v.width;
 const y=y=>b.top+(.5*v.height+v.offsetY-y*ppm)*b.height/v.height;
 const r=id=>{const t=document.querySelector('[data-testid="'+id+'"]')?.getBoundingClientRect();return t?{l:t.left,r:t.right,t:t.top,b:t.bottom}:null;};
 const body=q=>({l:x(q-.17),r:x(q+.17),t:y(.24),b:y(0)});
 return{s,v,auto:c.dataset.springAutoFit,formula:r('fullscreen-formula'),title:r('fullscreen-title'),hud:r('story-hud'),controls:r('fullscreen-controls'),scene:r('simulation-canvas'),body:[body(s.s1),body(s.s2+.34)]};
});
const gap=(a,b)=>Math.max(a.l-b.r,b.l-a.r,a.t-b.b,b.t-a.b);
const safe=q=>{for(const body of q.body){assert.ok(body.l>q.scene.l+5&&body.r<q.scene.r-5&&body.b<q.scene.b-5&&(body.r-body.l)>19);for(const k of [q.formula,q.title,q.hud,q.controls])if(k)assert.ok(gap(body,k)>9,JSON.stringify({body,k,q}));}};
const snap=async(p,n)=>{const file=n+'.png',buf=await p.screenshot();fs.writeFileSync(path.join(out,file),buf);return{file,sha256:createHash('sha256').update(buf).digest('hex')}};
const cam=q=>[q.v.scale,q.v.offsetX,q.v.offsetY];
let browser,server;
try{
 const site=await startDistServer();server=site.server;browser=await launchBrowser();
 for(const [width,height] of [[1280,720]]){
  const C={width,height};report.cases.push(C);const c=await browser.newContext({viewport:{width,height},locale:'zh-CN',deviceScaleFactor:1,serviceWorkers:'block'}),p=await c.newPage();
  p.setDefaultTimeout(12000);p.on('pageerror',e=>report.errors.push(e.message));
  try{
   await p.goto(site.origin+'/PhysForge/?model='+model);await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
   await p.getByTestId('preset-select').selectOption(preset);
   await p.getByTestId('btn-fullscreen-speech').click();await p.getByTestId('fullscreen-formula').waitFor();await settle(p);
   C.before=await cap(p);assert.equal(C.before.v.stockStory,false);assert.equal(C.before.auto,'true');safe(C.before);
   await p.evaluate(()=>{
    const c=document.querySelector('[data-testid=simulation-canvas]');let prev=-1;
    window.__direct=[];const read=()=>{const s=JSON.parse(c.dataset.springRendered),v=JSON.parse(c.dataset.springViewport);if(s.t>prev){prev=s.t;window.__direct.push({t:s.t,s1:s.s1,s2:s.s2,scale:v.scale,offsetX:v.offsetX,offsetY:v.offsetY});}};
    read();new MutationObserver(read).observe(c,{attributes:true,attributeFilter:['data-spring-rendered']});
   });
   C.startPng=await snap(p,width+'-actual-direct-at-rest');
   const play=p.getByTestId('fullscreen-controls').getByTestId('btn-play-pause');
   await play.click();await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]').dataset.springRendered).t>=1.60);await play.click();await settle(p);
   C.after=await cap(p);C.endPng=await snap(p,width+'-actual-direct-free-coast');safe(C.after);
   assert.ok(C.after.s.t<1.75&&C.after.s.s2>C.after.s.s1&&C.after.s.s2>3);
   C.path=await p.evaluate(()=>window.__direct);
   assert.ok(C.path.length>=35);
   for(const x of C.path)assert.deepEqual([x.scale,x.offsetX,x.offsetY],cam(C.before));
   assert.deepEqual(cam(C.after),cam(C.before));
   const cvs=p.getByTestId('simulation-canvas'),box=await cvs.boundingBox();await p.mouse.move(box.x+.40*box.width,box.y+.48*box.height);await p.mouse.wheel(0,95);await settle(p);
   C.manual=await cap(p);assert.equal(C.manual.auto,'false');assert.equal(C.manual.v.stockStory,false);assert.deepEqual(C.manual.s,C.after.s);assert.notDeepEqual(cam(C.manual),cam(C.after));
   C.status='PASS_SCOPED';
  }catch(err){C.status='HOLD';C.error=String(err.stack??err);try{C.stopped=await snap(p,width+'-real-stopped')}catch{}}
  finally{await c.close();}
 }
 assert.deepEqual(report.errors,[]);if(!report.cases.every(c=>c.status==='PASS_SCOPED'))throw new Error('one or more actual views retained hold');report.status='PASS_SCOPED';
}catch(err){report.error=String(err.stack??err);process.exitCode=1;}
finally{await browser?.close();await new Promise(r=>server?.close(r)??r());fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({status:report.status,error:report.error,cases:report.cases.map(c=>[c.width,c.status,c.error])}));}
