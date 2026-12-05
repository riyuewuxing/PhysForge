import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const out='artifacts/m08-combined-formula-story',model='mech-spring-separation',preset='horizontal-natural-length-sep';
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
 for(const [width,height] of [[1024,576]]){
  const C={width,height};report.cases.push(C);const c=await browser.newContext({viewport:{width,height},locale:'zh-CN',deviceScaleFactor:1,serviceWorkers:'block'}),p=await c.newPage();
  p.setDefaultTimeout(12000);p.on('pageerror',e=>report.errors.push(e.message));
  try{
   await p.goto(site.origin+'/PhysForge/?model='+model);await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
   await p.getByTestId('preset-select').selectOption(preset);
   await p.getByTestId('btn-fullscreen-speech').click();await p.getByTestId('fullscreen-formula').waitFor();await settle(p);
   C.direct=await cap(p);assert.equal(C.direct.v.stockStory,false);
   await p.getByTestId('btn-toggle-story').click();const hud=p.getByTestId('story-hud');await hud.waitFor();
   await p.waitForFunction(()=>document.querySelector('[data-testid=story-progress]')?.textContent==='1/6');await settle(p);
   C.before=await cap(p);C.startPng=await snap(p,width+'-stock-spring-story-start');
   assert.equal(C.before.v.stockStory,true);assert.equal(C.before.s.t,0);safe(C.before);
   const play=p.getByTestId('fullscreen-controls').getByTestId('btn-play-pause');
   await play.click();await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]').dataset.springRendered).t>=.54);await play.click();await settle(p);
   C.after=await cap(p);C.endPng=await snap(p,width+'-stock-spring-story-free-coast');
   assert.ok(C.after.s.t<.76&&C.after.s.s2>C.after.s.s1&&C.after.s.separated===1);safe(C.after);assert.deepEqual(cam(C.before),cam(C.after));
   C.contact=await p.getByTestId('fullscreen-formula').evaluate(host=>{
      const rows=[...host.querySelectorAll('.katex')],needle=rows.find(el=>el.textContent.includes('分离后自由运动'));
      const b=needle?.getBoundingClientRect(),r=host.getBoundingClientRect();
      return needle?{t:needle.textContent,w:b.width,l:b.left,r:b.right,box:[r.left,r.right],overflow:host.scrollWidth-host.clientWidth}:null;
   });
   assert.ok(C.contact?.t.includes('分离后自由运动'),JSON.stringify(C.contact));
   assert.ok(C.contact.l>=C.contact.box[0]+4&&C.contact.r<=C.contact.box[1]-4&&C.contact.overflow<=1,JSON.stringify(C.contact));
   if(width===1280){const cv=p.getByTestId('simulation-canvas'),b=await cv.boundingBox();await p.mouse.move(b.x+.34*b.width,b.y+.47*b.height);await p.mouse.wheel(0,95);await settle(p);
    C.manual=await cap(p);assert.equal(C.manual.v.stockStory,false);assert.deepEqual(C.manual.s,C.after.s);assert.notDeepEqual(cam(C.manual),cam(C.after));
    await hud.getByRole('button',{name:/第 2 镜/}).click();await p.waitForFunction(()=>document.querySelector('[data-testid=story-progress]')?.textContent==='2/6');await settle(p);
    C.neighbor=await cap(p);assert.equal(C.neighbor.v.stockStory,false);assert.equal(C.neighbor.auto,'false');}
   C.status='PASS_SCOPED';
  }catch(err){C.status='HOLD';C.error=String(err.stack??err);try{C.stopped=await snap(p,width+'-real-stopped')}catch{}}
  finally{await c.close();}
 }
 assert.deepEqual(report.errors,[]);if(!report.cases.every(c=>c.status==='PASS_SCOPED'))throw new Error('one or more actual views retained hold');report.status='PASS_SCOPED';
}catch(err){report.error=String(err.stack??err);process.exitCode=1;}
finally{await browser?.close();await new Promise(r=>server?.close(r)??r());fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({status:report.status,error:report.error,cases:report.cases.map(c=>[c.width,c.status,c.error])}));}
