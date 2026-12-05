import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const out='artifacts/e07-half-wave-native',model='em-ac-generator-rms',preset='half-wave-rectifier-rms';
fs.mkdirSync(out,{recursive:true});const report={source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),cases:[],errors:[],status:'HOLD'};
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;for(let n=0;n<5;n++)await new Promise(requestAnimationFrame)});
const cap=p=>p.evaluate(()=>{
 const c=document.querySelector('[data-testid=simulation-canvas]'),s=JSON.parse(c.dataset.generatorRendered),v=JSON.parse(c.dataset.generatorView),b=c.getBoundingClientRect(),ppm=.24*Math.min(v.width,v.height)*v.scale;
 const r=id=>{const a=document.querySelector('[data-testid="'+id+'"]')?.getBoundingClientRect();return a?{l:a.left,r:a.right,t:a.top,b:a.bottom}:null;};
 const x=x=>b.left+(.45*v.width+v.offsetX+x*ppm)*b.width/v.width,y=y=>b.top+(.5*v.height+v.offsetY-y*ppm)*b.height/v.height;
 return {s,v,ppm,body:{l:x(v.bounds.minX),r:x(v.bounds.maxX),t:y(v.bounds.maxY),b:y(v.bounds.minY)},canvas:r('simulation-canvas'),formula:r('fullscreen-formula'),title:r('fullscreen-title'),right:r('right-control-panel'),controls:r('fullscreen-controls'),hud:r('story-hud')};
});
const gap=(a,b)=>Math.max(a.l-b.r,b.l-a.r,a.t-b.b,b.t-a.b);
const snap=async(p,n)=>{const file=n+'.png',buf=await p.screenshot();fs.writeFileSync(path.join(out,file),buf);return{file,sha256:createHash('sha256').update(buf).digest('hex')}};
const tId=(p,k)=>p.getByTestId(k);
const check=s=>{
 assert.equal(s.waveform,'half-wave');
 const e=4*Math.PI*Math.sin(4*Math.PI*s.t),u=Math.max(0,e);
 assert.ok(Math.abs(s.sourceEmfV-e)<1e-7&&Math.abs(s.uInstV-u)<1e-7);
 assert.ok(Math.abs(s.uRmsV-2*Math.PI)<1e-7&&Math.abs(s.pAvgW-0.4*Math.PI**2)<1e-7);
 assert.ok(Math.abs(s.pInstW-u*u/10)<1e-7);
};
let browser,server;
try{
 const h=await startDistServer();server=h.server;browser=await launchBrowser();
 const c=await browser.newContext({viewport:{width:1280,height:720},locale:'zh-CN',deviceScaleFactor:1});const p=await c.newPage();
 p.setDefaultTimeout(12000);p.on('pageerror',x=>report.errors.push(x.message));
 await p.goto(h.origin+'/PhysForge/?model='+model);
 await p.waitForFunction(n=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===n,model);
 await tId(p,'preset-select').selectOption(preset);await settle(p);
 const top=tId(p,'topbar-transport'),play=top.getByTestId('btn-play-pause');await top.getByLabel('播放倍速',{exact:true}).selectOption('0.5');
 await play.click();await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.generatorRendered??'null')?.t>=.34);
 await play.click();await settle(p);const held=await cap(p);check(held.s);
 assert.ok(held.s.t<.49&&held.s.sourceEmfV<-2);assert.equal(held.s.uInstV,0);assert.equal(held.s.pInstW,0);report.held=held;
 report.studio=await snap(p,'01-actual-workbench-negative-source-load-zero');
 for(const [width,height] of [[1024,576],[1280,720],[1920,1080],[2560,1440],[3840,2160]]){
  const o={width,height};report.cases.push(o);
  await p.setViewportSize({width,height});await tId(p,'btn-fullscreen-speech').click();await tId(p,'fullscreen-formula').waitFor();await settle(p);
  o.direct=await cap(p);assert.deepEqual(o.direct.s,held.s);
  o.actual=await snap(p,width+'-direct-negative-real-hold');
  await tId(p,'btn-exit-fullscreen-speech').click();await tId(p,'topbar').waitFor();
 }
 await p.setViewportSize({width:1024,height:576});await tId(p,'btn-fullscreen-speech').click();await tId(p,'btn-toggle-story').click();
 const hud=tId(p,'story-hud');await hud.waitFor();await hud.getByRole('button',{name:/第 2 镜/}).click();await settle(p);
 report.story={...await cap(p),shot:await snap(p,'02-1024-actual-generated-half-wave')};check(report.story.s);
 const panel=tId(p,'fullscreen-formula');report.formula=await panel.locator('annotation').allTextContents();
 report.chromeGaps=report.cases.map(({width,direct:q})=>({width,formula:gap(q.body,q.formula),title:gap(q.body,q.title),controls:gap(q.body,q.controls)}));
 report.storyGaps={formula:gap(report.story.body,report.story.formula),title:gap(report.story.body,report.story.title),hud:gap(report.story.body,report.story.hud),controls:gap(report.story.body,report.story.controls)};
 await c.close();assert.deepEqual(report.errors,[]);report.status='NATIVE_BASELINE_NOT_STRICT';
}catch(e){report.error=String(e.stack??e);process.exitCode=1;}
finally{await browser?.close();if(server)await new Promise(r=>server.close(r));fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');}
