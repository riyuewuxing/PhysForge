import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {startDistServer,launchBrowser} from './visual-audit.mjs';
const out='artifacts/v4-m08-initial-release-combined',r={source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),cases:[],errors:[]};
fs.mkdirSync(out,{recursive:true});let s,b;
try{
 s=await startDistServer();b=await launchBrowser();
 for(const mode of ['story','workbench']){
  const c=await b.newContext({viewport:mode==='story'?{width:1024,height:576}:{width:1280,height:720},locale:'zh-CN',deviceScaleFactor:1});
  const p=await c.newPage(),id=k=>p.getByTestId(k);p.on('pageerror',x=>r.errors.push(x.message));
  await p.goto(s.origin+'/PhysForge/?model=mech-spring-separation');await id('preset-select').selectOption('spring-initial-release');
  if(mode==='story'){
   await id('btn-fullscreen-speech').click();await id('btn-toggle-story').click();await id('story-hud').getByRole('button',{name:/第 6 镜/}).click();
  }else{
   const ex=id('btn-expand-oscilloscope');if(await ex.isVisible())await ex.click();
   const v=id('btn-toggle-formula-values');if(await v.getAttribute('aria-pressed')!=='true')await v.click();
  }
  await p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
  const play=id(mode==='story'?'fullscreen-controls':'topbar-transport').getByTestId('btn-play-pause');await play.click();
  const rows=await p.evaluate(()=>new Promise((ok,no)=>{
   let last=-1,out=[],end=performance.now()+6500;const q=k=>document.querySelector('[data-testid="'+k+'"]');
   function tick(ms){
    const c=q('simulation-canvas'),s=JSON.parse(c?.dataset.springRendered??'null'),v=JSON.parse(c?.dataset.springViewport??'null');
    if(s&&v&&s.t>last){
     last=s.t;const box=c.getBoundingClientRect(),ppm=.24*Math.min(v.width,v.height)*v.scale,xx=box.left+.45*v.width+v.offsetX,yy=box.top+.5*v.height+v.offsetY;
     const a=Math.PI/6,xy=(q,h)=>[xx+ppm*(q*Math.cos(a)-h*Math.sin(a)),yy-ppm*(q*Math.sin(a)+h*Math.cos(a))];
     const A=[s.s1,s.s2+.34].map(q=>{const poly=[xy(q-.17,0),xy(q+.17,0),xy(q+.17,.24),xy(q-.17,.24)];
       return [Math.min(...poly.map(z=>z[0])),Math.min(...poly.map(z=>z[1])),Math.max(...poly.map(z=>z[0])),Math.max(...poly.map(z=>z[1]))];});
     const F=q('fullscreen-formula')?.getBoundingClientRect(),HUD=q('story-hud')?.getBoundingClientRect();
     function hit(a,b){return b&&a[0]<b.right&&a[2]>b.left&&a[1]<b.bottom&&a[3]>b.top;}
     out.push({t:s.t,s,view:v,xBounds:A,intersects:A.some(a=>hit(a,F)||hit(a,HUD)||a[0]<box.left||a[2]>box.right||a[1]<box.top||a[3]>box.bottom),
      dom:Number(q('spring-readouts')?.dataset.sampleTime),plot:Number(q('uplot-container')?.dataset.lastSampleT),a1:parseFloat(q('spring-a1')?.textContent??'')});
    }
    if(last>=1.55)ok(out);else if(ms>end)no(new Error('real immediate-release phase did not advance'));else requestAnimationFrame(tick);
   }requestAnimationFrame(tick);
  }));
  await play.click();const png=await p.screenshot({path:out+'/'+mode+'-native-held-after-opening.png'});
  const q={mode,n:rows.length,first:rows[0],last:rows.at(-1),actuallyStillCompressed:rows.find(x=>x.s.separated===1&&x.s.s1<-.01&&x.s.gap>0),
   picture: createHash('sha256').update(png).digest('hex')};r.cases.push(q);
  fs.writeFileSync(out+'/'+mode+'-same-raf.json',JSON.stringify(rows));
  assert.ok(rows.length>=72&&q.actuallyStillCompressed&&q.last.s.terminal===0);
  assert.ok(rows.every(x=>x.s.normalForceN===0&&x.s.terminal===0&&x.s.separationTime===0));
  assert.ok(rows.every((x,i)=>i===0||x.s.gap>=rows[i-1].s.gap));
  assert.equal(q.actuallyStillCompressed.s.normalForceN,0);
  if(mode==='story'){
   assert.ok(rows.every(x=>x.view.immediateStockStory&&!x.intersects));
   const first=rows[0].view;
   assert.ok(rows.filter(x=>x.t<1.10).every(x=>x.view.scale===first.scale&&x.view.offsetX===first.offsetX&&x.view.offsetY===first.offsetY));
   q.maxStepCameraPx=Math.max(...rows.slice(1).map((x,i)=>Math.hypot(x.view.offsetX-rows[i].view.offsetX,x.view.offsetY-rows[i].view.offsetY)));
   assert.ok(q.maxStepCameraPx<12);
  }else{
   q.domLag=Math.max(...rows.map(x=>Math.abs(x.dom-x.t)));q.plotLag=Math.max(...rows.map(x=>Math.abs(x.plot-x.t)));
   q.numeric=Math.max(...rows.map(x=>Math.abs(x.a1-x.s.a1)));
   assert.ok(q.domLag<1e-8&&q.plotLag<1e-8&&q.numeric<.000501);
  }
  await c.close();
 }
 assert.deepEqual(r.errors,[]);
}catch(e){r.fail=String(e.stack??e);process.exitCode=1;}
finally{await b?.close();if(s)await new Promise(r=>s.server.close(r));fs.writeFileSync(out+'/report.json',JSON.stringify(r,null,2));}
