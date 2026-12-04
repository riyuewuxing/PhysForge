import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const out='artifacts/e07-full-wave-story-coil-safe',model='em-ac-generator-rms',preset='full-wave-rectifier-rms';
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
let browser,server;
try{
 const h=await startDistServer();server=h.server;browser=await launchBrowser();
 for(const [width,height] of [[1024,576]]){
  const q={width,height};report.cases.push(q);const ctx=await browser.newContext({viewport:{width,height},locale:'zh-CN',deviceScaleFactor:1}),p=await ctx.newPage();
  p.setDefaultTimeout(12000);p.on('pageerror',x=>report.errors.push(x.message));
  try{
   await p.goto(h.origin+'/PhysForge/?model='+model);await p.waitForFunction(n=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===n,model);
   await p.getByTestId('preset-select').selectOption(preset);await settle(p);
   if(width===1280){
    const tools=p.getByTestId('btn-tools-menu'), menu=p.getByTestId('tools-menu'), btn=p.getByTestId('select-reference-frame');
    const play=p.getByTestId('topbar-transport').getByTestId('btn-play-pause');
    await play.click();
    await p.waitForFunction(()=>{let r=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.generatorRendered||'null');return r?.t>=.318&&r.t<.47;});
    await play.click();await settle(p);q.ground=await cap(p);assert.ok(q.ground.s.t>=.31&&q.ground.s.t<.48);
    await tools.click();await btn.selectOption('coil-frame');if(await menu.isVisible())await tools.click();await settle(p);
    q.coil=await cap(p);q.coil.png=await snap(p,'1280-current-coil-reference-numerical-panel-visible');
    assert.ok(q.coil.right&&gap(q.coil.body,q.coil.right)>12&&gap(q.ground.body,q.ground.right)>12);
    assert.deepEqual(q.coil.s,q.ground.s);assert.equal(q.coil.v.scale,q.ground.v.scale);
    assert.ok(Math.abs(q.coil.v.offsetX-q.ground.v.offsetX-1.45*q.ground.ppm)<.2);
    await tools.click();await btn.selectOption('ground');if(await menu.isVisible())await tools.click();await settle(p);
    q.back=await cap(p);assert.deepEqual(q.back.v,q.ground.v);assert.deepEqual(q.back.s,q.ground.s);
    await p.getByTestId('preset-select').selectOption('sine-ac-neutral-plane');
    await p.getByTestId('preset-select').selectOption(preset);await settle(p);
   }
   await p.getByTestId('btn-fullscreen-speech').click();await p.getByTestId('fullscreen-formula').waitFor();await settle(p);
   q.direct=await cap(p);await p.getByTestId('btn-toggle-story').click();const hud=p.getByTestId('story-hud');await hud.waitFor();
   await hud.getByRole('button',{name:/第 5 镜/}).click();await p.waitForFunction(()=>document.querySelector('[data-testid=story-progress]')?.textContent==='5/6');await settle(p);
   q.story=await cap(p);q.original=await snap(p,width+'-current-fifth-generated-full-wave');
   assert.equal(q.story.v.stockStory,true);assert.equal(q.story.v.automatic,true);assert.deepEqual(q.story.s,q.direct.s);
   q.math=await p.getByTestId('fullscreen-formula').locator('annotation').allTextContents();
   assert.ok(q.math.some(t=>t.replaceAll('\\left','').replaceAll('\\right','').includes('u=|e|')&&t.includes('T_u=\\tfrac{T}{2}')));
   const panel=p.getByTestId('fullscreen-formula'), last=panel.locator('[data-readout-id]').last();
   await last.waitFor({state:'attached'});
   const gauge=async()=>{const box=await panel.boundingBox(),tag=await last.boundingBox();const pos=await panel.evaluate(x=>({top:x.scrollTop,content:x.scrollHeight,view:x.clientHeight}));return {box,tag,pos};};
   const before=await gauge();
   const visible=z=>z.tag&&z.box&&z.tag.y>=z.box.y+2&&z.tag.y+z.tag.height<=z.box.y+z.box.height-2;
   if(!visible(before)&&before.pos.content>before.pos.view){
     await p.mouse.move(before.box.x+before.box.width*.5,before.box.y+before.box.height*.62);
     await p.mouse.wheel(0,430);await settle(p);
   }
   const after=await gauge();q.compactFormula={before,after,visible:visible(after)};
   assert.ok(q.compactFormula.visible,JSON.stringify(q.compactFormula));
   if(!visible(before))assert.ok(after.pos.top>before.pos.top);
   q.lastRow=await snap(p,'1024-native-visible-final-load-readout');
   assert.ok(q.story.body.l>q.story.canvas.l+12&&q.story.body.r<q.story.canvas.r-12);
   for(const z of [q.story.formula,q.story.title,q.story.hud,q.story.controls])if(z)assert.ok(gap(q.story.body,z)>=12,JSON.stringify({actual:q.story.body,obstacle:z}));
   if(width===1280){await hud.getByRole('button',{name:/第 2 镜/}).click();await p.waitForFunction(()=>document.querySelector('[data-testid=story-progress]')?.textContent==='2/6');await settle(p);
    q.neighbor=await cap(p);assert.equal(q.neighbor.v.stockStory,false);assert.equal(q.neighbor.v.automatic,false);assert.notEqual(q.neighbor.s.waveform,'full-wave');}
   q.status='PASS_SCOPED';
  }catch(e){q.status='HOLD';q.error=String(e.stack??e);try{q.stopped=await snap(p,width+'-actual-stopped')}catch{}}
  finally{await ctx.close();}
 }
 assert.deepEqual(report.errors,[]);if(!report.cases.every(s=>s.status==='PASS_SCOPED'))throw new Error('exact native safe fit not closed');report.status='PASS_SCOPED';
}catch(e){report.error=String(e.stack??e);process.exitCode=1;}
finally{await browser?.close();await new Promise(r=>server?.close(r)??r());fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({status:report.status,error:report.error,cases:report.cases.map(q=>[q.width,q.status,q.error])}));}
