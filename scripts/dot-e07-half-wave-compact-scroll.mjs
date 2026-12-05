import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const out='artifacts/e07-half-wave-compact-scroll',model='em-ac-generator-rms',preset='half-wave-rectifier-rms';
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
let b,srv;
try{
 const s=await startDistServer();srv=s.server;b=await launchBrowser();
 const c=await b.newContext({viewport:{width:1024,height:576},locale:'zh-CN',deviceScaleFactor:1}),p=await c.newPage(),id=k=>p.getByTestId(k);
 p.on('pageerror',e=>report.errors.push(e.message));
 await p.goto(s.origin+'/PhysForge/?model='+model);await id('preset-select').selectOption(preset);
 await id('btn-fullscreen-speech').click();await id('btn-toggle-story').click();await id('story-hud').getByRole('button',{name:/第 2 镜/}).click();await settle(p);
 const view=id('fullscreen-formula'),values=id('stage-formula-values'),last=values.locator('[data-readout-id]').last();
 const gate=async()=>p.evaluate(()=>{
  const a=document.querySelector('[data-testid=fullscreen-formula]'),b=a.querySelector('[data-testid=stage-formula-values]'),x=b.querySelector('[data-readout-id]:last-child');
  const r=x.getBoundingClientRect(),t=a.getBoundingClientRect(),q=b.getBoundingClientRect();
  const clip=[Math.max(t.top,q.top),Math.min(t.bottom,q.bottom)];
  return {a:a.scrollTop,b:b.scrollTop,aC:a.clientHeight,aS:a.scrollHeight,bC:b.clientHeight,bS:b.scrollHeight,r:[r.top,r.bottom],clip,within:r.top>=clip[0]-1&&r.bottom<=clip[1]+1,text:x.innerText};
 });
 const before=await gate(),bb=await values.boundingBox(),outer=await view.boundingBox();
 if(!before.within){
  await p.mouse.move(bb.x+bb.width/2,Math.min(outer.y+outer.height-10,bb.y+20));await p.mouse.wheel(0,420);
  await p.waitForFunction(({a,b})=>{const z=document.querySelector('[data-testid=fullscreen-formula]'),w=z.querySelector('[data-testid=stage-formula-values]');return z.scrollTop>a||w.scrollTop>b;},before);await settle(p);
  const first=await gate();if(!first.within){
   await p.mouse.move(outer.x+10,outer.y+outer.height-12);await p.mouse.wheel(0,420);await settle(p);
  }
 }
 const after=await gate();
 report.geometry={before,after,actualLastInk:await last.boundingBox()};
 report.native=await snap(p,'01-actual-current-compact-final-load-row');
 assert.ok(after.within&&after.text.includes('0.00'));
 assert.deepEqual(report.errors,[]);report.status='ACTUAL_SCOPE_ROW_REACHABLE';
 await c.close();
}catch(e){report.error=String(e.stack??e);process.exitCode=1;}
finally{await b?.close();if(srv)await new Promise(r=>srv.close(r));fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));}
