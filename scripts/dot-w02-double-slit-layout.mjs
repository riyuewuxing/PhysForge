import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const out='artifacts/v4-w02-double-slit-layout',model='wave-2d-ripple-fdtd',preset='fdtd-double-slit-interference';
fs.mkdirSync(out,{recursive:true});
const sha=b=>createHash('sha256').update(b).digest('hex');
const report={source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),status:'INCOMPLETE',cases:[],errors:[]};
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;for(let i=0;i<4;i++)await new Promise(requestAnimationFrame);});
const measure=p=>p.evaluate(()=>{
 const c=document.querySelector('[data-testid=simulation-canvas]');
 if(!c?.dataset.rippleView||!c?.dataset.rippleRendered)return null;
 const v=JSON.parse(c.dataset.rippleView),s=JSON.parse(c.dataset.rippleRendered), b=c.getBoundingClientRect();
 const origin=[v.width*.45+v.offsetX,v.height*.5+v.offsetY],m=Math.min(v.width,v.height)*.24*v.scale;
 const pos=(x,y)=>[b.left+(origin[0]+x*m)*b.width/v.width,b.top+(origin[1]-y*m)*b.height/v.height];
 const x=v.bounds.maxX-.35, y=v.bounds.maxY-.88;
 const tl=pos(x-2.07,y),br=pos(x,v.bounds.minY+.7),t=pos((s.screenI-s.wallI)*.05,0);
 const read=(key)=>{const r=document.querySelector('[data-testid="'+key+'"]')?.getBoundingClientRect();return r?.width&&r?.height?{l:r.left,r:r.right,t:r.top,b:r.bottom}:null;};
 return {v,story:read('story-hud'),formula:read('fullscreen-formula'),controls:read('fullscreen-controls'),
    canvas:{l:b.left,r:b.right,t:b.top,b:b.bottom},profile:{l:tl[0],r:br[0],t:tl[1],b:br[1]},screen:t,physics:s};
});
const snap=async(p,record,n)=>{
 const file=n+'.png',b=await p.screenshot({type:'png'});fs.writeFileSync(path.join(out,file),b);
 (record.originals??=[]).push({file,sha:sha(b)});
};
const outside=(a,q)=>Math.max(a.l-q.r,q.l-a.r,a.t-q.b,q.t-a.b);
let browser,server;
try{
  const host=await startDistServer();server=host.server;browser=await launchBrowser();
  for(const [width,height] of [[1024,576],[3840,2160],[1280,720]]){
   const c={width,height};report.cases.push(c);
   const context=await browser.newContext({viewport:{width,height},locale:'zh-CN',deviceScaleFactor:1,serviceWorkers:'block'});
   const p=await context.newPage(),id=n=>p.getByTestId(n);p.on('pageerror',e=>report.errors.push(e.message));
   try{
     await p.goto(host.origin+'/PhysForge/?model='+model);await id('preset-select').selectOption(preset);await settle(p);
     const initial=await measure(p);
     assert.equal(initial.physics.mode,'double-slit');assert.equal(initial.physics.outerTime,0);c.initial=initial;
     if(width!==1280){
       if(!await id('btn-fullscreen-speech').isVisible())await id('btn-tools-menu').click();
       await id('btn-fullscreen-speech').click();await settle(p);
       c.direct=await measure(p);await snap(p,c,width+'-native-direct');
       await id('btn-toggle-story').click();await id('story-hud').getByRole('button',{name:/第 1 镜/}).click();await settle(p);
       c.stock=await measure(p);assert.equal(c.stock.physics.outerTime,0);assert.equal(c.stock.physics.mode,'double-slit');
       await snap(p,c,width+'-native-stock-double-slit');
       const a=c.stock.profile;c.profileChrome=[c.stock.formula,c.stock.controls,c.stock.story].map(q=>q?outside(a,q):null);
       assert.ok(c.stock.v.automatic&&c.profileChrome.every(x=>x!==null&&x>=10),JSON.stringify(c.profileChrome));
       if(width===1024){
         const play=id('fullscreen-controls').getByTestId('btn-play-pause');await play.click();
         await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.rippleRendered??'null')?.screenAverageSamples>=120,{}, {timeout:20000});
         await play.click();await settle(p);c.actualReceiverAfterOnset=await measure(p);
         await snap(p,c,'1024-physical-receiver-after-onset');
         assert.ok(c.actualReceiverAfterOnset.physics.centerScreenIntensity>0);
       }
       c.formula=await id('fullscreen-formula').evaluate(el=>({text:el.innerText,rows:[...el.querySelectorAll('.pf-katex-row')].map(z=>({client:z.clientWidth,scroll:z.scrollWidth,text:z.innerText}))}));
     }else{
       const ex=id('btn-expand-oscilloscope');if(await ex.isVisible())await ex.click();
       const v=id('btn-toggle-formula-values');if(await v.getAttribute('aria-pressed')!=='true')await v.click();
       const play=id('topbar-transport').getByTestId('btn-play-pause');await play.click();
       const raw=await p.evaluate(()=>new Promise((ok,no)=>{
        const select=q=>document.querySelector('[data-testid="'+q+'"]'),samples=[];let last=-1,ttl=performance.now()+29000,finish=null;
        function raf(t){
          const s=JSON.parse(select('simulation-canvas')?.dataset.rippleRendered??'null');
          if(s&&s.outerTime>last){last=s.outerTime;const meter=select('ripple-readouts');
           samples.push({t:last,finiteN:s.sampleCount??s.screenSampleCount??s.samples,fieldKeys:Object.keys(s),dom:meter?.dataset.sampleTime??null,plot:select('uplot-container')?.dataset.lastSampleT??null,
            summary:meter?.innerText?.slice(0,180)??null});}
          if(last>=1.4||t>ttl)ok(samples);else requestAnimationFrame(raf);
        }requestAnimationFrame(raf);
       }));
       await play.click();await settle(p);c.held=await measure(p);
       c.count=raw.length;c.last=raw.at(-1);
       fs.writeFileSync(path.join(out,'actual-finite-screen-clock-samples.json'),JSON.stringify(raw));
       c.clockMax=Math.max(...raw.map(x=>Math.max(Math.abs(+x.dom-x.t),Math.abs(+x.plot-x.t))));
       assert.ok(raw.length>60&&c.held.physics.outerTime>1&&c.clockMax<1e-9,JSON.stringify({n:raw.length,max:c.clockMax}));await snap(p,c,'1280-actual-held-finite-double-slit');
     }
     c.status='OBSERVED';
   }catch(e){c.status='HOLD';c.failure=String(e.stack||e);try{await snap(p,c,width+'-original-unexpected');}catch{}}
   finally{await context.close();}
  }
  assert.deepEqual(report.errors,[]);if(report.cases.some(c=>c.status==='HOLD'))process.exitCode=1;
}catch(e){report.error=String(e.stack||e);process.exitCode=1;}
finally{report.status=process.exitCode?'HOLD':'OBSERVED_NOT_SIGNED';fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));await browser?.close();if(server)await new Promise(r=>server.close(r));}
