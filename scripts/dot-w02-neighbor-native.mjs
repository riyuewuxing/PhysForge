import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const out='artifacts/v4-w02-neighbor-native',model='wave-2d-ripple-fdtd',preset='fdtd-double-slit-interference';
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
const selected=[['fdtd-obstacle-shadow-bend','obstacle-diffraction',3],['fdtd-double-slit-fast','double-slit',5]];
let browser,server;
try{
 const host=await startDistServer();server=host.server;browser=await launchBrowser();
 for(const [preset,mode,beat] of selected){
   for(const [width,height] of [[1024,576],[3840,2160]]){
    const c={preset,mode,beat,width,height};report.cases.push(c);
    const context=await browser.newContext({viewport:{width,height},locale:'zh-CN',deviceScaleFactor:1,serviceWorkers:'block'});
    const p=await context.newPage(),id=n=>p.getByTestId(n);p.on('pageerror',e=>report.errors.push(e.message));
    try{
     await p.goto(host.origin+'/PhysForge/?model='+model);await id('preset-select').selectOption(preset);await settle(p);
     const initial=await measure(p);assert.equal(initial.physics.mode,mode);assert.equal(initial.physics.outerTime,0);
     if(!(await id('btn-fullscreen-speech').isVisible()))await id('btn-tools-menu').click();
     await id('btn-fullscreen-speech').click();await settle(p);
     c.direct=await measure(p);await snap(p,c,preset+'-'+width+'-native-direct');
     await id('btn-toggle-story').click();await id('story-hud').getByRole('button',{name:new RegExp('第 '+beat+' 镜')}).click();await settle(p);
     c.stock=await measure(p);assert.equal(c.stock.physics.outerTime,0);assert.equal(c.stock.physics.mode,mode);
     await snap(p,c,preset+'-'+width+'-native-stock-story');
     const a=c.stock.profile;c.profileChrome=[c.stock.formula,c.stock.controls,c.stock.story].map(q=>q?outside(a,q):null);
     assert.ok(c.stock.v.automatic&&c.profileChrome.every(x=>x!==null&&x>10),JSON.stringify(c.profileChrome));
     if(width===1024){
      const play=id('fullscreen-controls').getByTestId('btn-play-pause');await play.click();
      const first=await p.evaluate(()=>new Promise((yes,no)=>{
       const q=id=>document.querySelector('[data-testid="'+id+'"]');let last=-1,after=0;
       const witness=[],deadline=performance.now()+21000;
       function frame(ms){
        const s=JSON.parse(q('simulation-canvas')?.dataset.rippleRendered??'null');
        if(s&&s.outerTime>last){last=s.outerTime;
          const N=s.screenAverageSamples;if(N>0)after=N;
          if(s.fieldTime>=s.averageStartTime-.8)witness.push({s:{time:s.outerTime, field:s.fieldTime,N, u:s.centerScreenDisplacement, M:s.centerScreenIntensity}, dom:q('ripple-readouts')?.dataset.sampleTime??null,plot:q('uplot-container')?.dataset.lastSampleT??null});
        }
        if(after>=144)yes(witness);else if(ms>deadline)no(Error('No actual receiver onset to inspect'));else requestAnimationFrame(frame);
       }requestAnimationFrame(frame);
      }));
      await play.click();await settle(p);c.liveOnset=first;c.held=await measure(p);
      await snap(p,c,preset+'-compact-native-first-receiver');
      assert.ok(first.length>=15&&first.some(x=>!x.s.N)&&first.some(x=>x.s.N>0));assert.ok(c.held.physics.screenAverageSamples>120);
     }
     c.status='OBSERVED_NOT_SIGNED';
    }catch(e){c.status='HOLD';c.failure=String(e.stack||e);try{await snap(p,c,preset+'-'+width+'-unexpected');}catch{}}
    finally{await context.close();}
   }
 }
 assert.deepEqual(report.errors,[]);report.status=report.cases.some(x=>x.status==='HOLD')?'HOLD':'ACTUAL_PROBE_NOT_SIGNED';
 if(report.status==='HOLD')process.exitCode=1;
}catch(e){report.failure=String(e.stack||e);process.exitCode=1;}
finally{await browser?.close();if(server)await new Promise(r=>server.close(r));fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));}
