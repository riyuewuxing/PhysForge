import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const out='artifacts/e07-half-wave-coil',model='em-ac-generator-rms',preset='half-wave-rectifier-rms';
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
let b,server;
try{
 const s=await startDistServer();server=s.server;b=await launchBrowser();
 const c=await b.newContext({viewport:{width:1280,height:720},locale:'zh-CN',deviceScaleFactor:1}),p=await c.newPage();
 const id=k=>p.getByTestId(k);p.on('pageerror',e=>report.errors.push(e.message));
 await p.goto(s.origin+'/PhysForge/?model='+model);
 await id('preset-select').selectOption(preset);await settle(p);
 const top=id('topbar-transport'),play=top.getByTestId('btn-play-pause');
 await play.click();await p.waitForFunction(()=>{const s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.generatorRendered??'null');return s?.t>=.32&&s.t<=.44;});
 await play.click();await settle(p);
 const a=await cap(p);assert.equal(a.s.waveform,'half-wave');assert.ok(a.s.t>.31&&a.s.t<.5&&a.s.sourceEmfV<0);assert.equal(a.s.uInstV,0);
 const menu=id('btn-tools-menu'),selector=id('select-reference-frame'),tools=id('tools-menu');
 await menu.click();await selector.selectOption('coil-frame');if(await tools.isVisible())await menu.click();await settle(p);
 const k=await cap(p);report.actual={ground:a,coil:k,coilOriginal:await snap(p,'01-native-coil-half-wave-held')};
 assert.deepEqual(k.s,a.s);assert.equal(k.v.scale,a.v.scale);
 const d=k.v.offsetX-a.v.offsetX;assert.ok(Math.abs(d-1.45*a.ppm)<.2);
 assert.ok(gap(a.body,a.right)>12&&gap(k.body,k.right)>12);
 await menu.click();await selector.selectOption('ground');if(await tools.isVisible())await menu.click();await settle(p);
 const ret=await cap(p);assert.deepEqual(ret.v,a.v);assert.deepEqual(ret.s,a.s);
 report.actual.returned=ret;report.actual.returnOriginal=await snap(p,'02-native-ground-after-coil-return');
 await c.close();assert.deepEqual(report.errors,[]);report.status='ACTUAL_SCOPED_DUAL_FRAME_NO_OCCLUSION';
}catch(e){report.error=String(e.stack??e);process.exitCode=1;}
finally{await b?.close();if(server)await new Promise(r=>server.close(r));fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));}
