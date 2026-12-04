import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const out='artifacts/e04-double-remaining-exact',model='em-induction-double-rod';
const cases=[{id:'double-rod-constant-force',L1:1,L2:1,target:3.2},{id:'unequal-double-rod-momentum',L1:1.2,L2:.6,target:4.3}];
fs.mkdirSync(out,{recursive:true});
const report={source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),cases:[],errors:[],status:'HOLD'};
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;for(let n=0;n<3;n++)await new Promise(requestAnimationFrame)});
const read=p=>p.getByTestId('simulation-canvas').evaluate(c=>({s:JSON.parse(c.dataset.inductionRendered),v:JSON.parse(c.dataset.inductionView)}));
const snap=async(p,n)=>{const file=n+'.png',buf=await p.screenshot({path:path.join(out,file)});return {file,sha:createHash('sha256').update(buf).digest('hex')};};
function analytic(s,c){
 const B=1.5,R=2.5,l1=c.L1,l2=c.L2,lam=B*B/R*(l1*l1/2+l2*l2),equal=l1===l2;
 const D=equal?3/lam*(1-Math.exp(-lam*s.t)):4.8*Math.exp(-lam*s.t),P=equal?6*s.t:4.8;
 return{D,P,I:B*D/R,velocityDifferenceResidual:l1*s.v1-l2*s.v2-D,momentumResidual:2*l2*s.v1+l1*s.v2-P,currentResidual:s.current-B*D/R};
}
let browser,server,p;
try{
 if(process.env.GITHUB_SHA)assert.equal(report.source,process.env.GITHUB_SHA);
 const h=await startDistServer();server=h.server;browser=await launchBrowser();
 for(const c of cases){
  const x={preset:c.id};report.cases.push(x);p=await browser.newPage({viewport:{width:1280,height:720},locale:'zh-CN',deviceScaleFactor:1,serviceWorkers:'block'});
  p.on('pageerror',error=>report.errors.push(error.message));p.setDefaultTimeout(12000);
  try{
    await p.goto(h.origin+'/PhysForge/?model='+model);
    await p.getByTestId('preset-select').selectOption(c.id);await settle(p);
    x.initial=await read(p);assert.equal(x.initial.s.rodMode,'double');assert.equal(x.initial.s.t,0);
    x.initialImage=await snap(p,c.id+'-native-start');
    const play=p.getByTestId('topbar-transport').getByTestId('btn-play-pause');
    await p.evaluate(target=>{window.__actualE04Frames=[];let prior=null;function read(){
      const t=document.querySelector('[data-testid=simulation-canvas]')?.dataset.inductionRendered;
      if(t){const s=JSON.parse(t);if(s.t!==prior){window.__actualE04Frames.push(s);prior=s.t;}}
      if(prior===null||prior<target)requestAnimationFrame(read);
    }requestAnimationFrame(read);},c.target);
    await play.click();
    await p.waitForFunction(t=>{const z=document.querySelector('[data-testid=simulation-canvas]')?.dataset.inductionRendered;return z&&JSON.parse(z).t>=t;},c.target,{timeout:24000});
    await play.click();await settle(p);
    x.held=await read(p);x.heldImage=await snap(p,c.id+'-native-held');
    const motion=await p.evaluate(()=>window.__actualE04Frames);
    assert.ok(motion.length>=65,motion.length);
    assert.ok(motion.every((s,k)=>k===0||s.t>motion[k-1].t));x.count=motion.length;
    x.residuals={d:0,p:0,I:0};
    for(const st of motion){const a=analytic(st,c);x.residuals.d=Math.max(x.residuals.d,Math.abs(a.velocityDifferenceResidual));x.residuals.p=Math.max(x.residuals.p,Math.abs(a.momentumResidual));x.residuals.I=Math.max(x.residuals.I,Math.abs(a.currentResidual));}
    fs.writeFileSync(path.join(out,c.id+'-actual-frame-samples.json'),JSON.stringify(motion));
    x.heldOracle=analytic(x.held.s,c);
    assert.ok(Object.values(x.residuals).every(v=>v<2e-4),JSON.stringify(x.residuals));
    await p.waitForTimeout(120);assert.deepEqual(await read(p),x.held);
    await p.getByTestId('btn-fullscreen-speech').click();await settle(p);
    x.present=await read(p);x.presentImage=await snap(p,c.id+'-native-fullscreen-held');
    assert.deepEqual(x.present.s,x.held.s);
    x.status='ACTUAL_MOTION_ANALYTIC_AND_HELD_PASS';
  }catch(e){x.error=String(e.stack??e);x.status='HOLD';try{x.hold=await snap(p,c.id+'-retained-hold');}catch{}}
  finally {await p.close();p=null;}
 }
 assert.deepEqual(report.errors,[]);assert.ok(report.cases.every(x=>x.status==='ACTUAL_MOTION_ANALYTIC_AND_HELD_PASS'));
 report.status='ACTUAL_NATIVE_AND_PHYSICAL_TARGET_ONLY';
}catch(e){report.error=String(e.stack??e);process.exitCode=1;}
finally{fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');await browser?.close();if(server)await new Promise(r=>server.close(r));}
