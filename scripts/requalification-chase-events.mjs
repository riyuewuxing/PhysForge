import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from './visual-audit.mjs';

const model='mech-kinematics-chase',out='artifacts/requalification-m01-events';
fs.mkdirSync(out,{recursive:true});
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const digest=bytes=>createHash('sha256').update(bytes).digest('hex'),dist='apps/web/dist';
const indexSha256=digest(fs.readFileSync(dist+'/index.html'));
let build=null;
if(process.env.GITHUB_ACTIONS==='true'){
  build=JSON.parse(fs.readFileSync(dist+'/t02-build-provenance.json','utf8'));
  assert.equal(build.source,process.env.PHYSFORGE_PRODUCT_SHA);
  assert.equal(build.indexSha256,indexSha256);
  const walk=p=>fs.readdirSync(p,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
    const f=path.join(p,e.name);return e.isDirectory()?walk(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),digest(fs.readFileSync(f))]];
  });
  assert.equal(build.distSha256,digest(JSON.stringify(walk(dist))));
  assert.equal(execFileSync('git',['merge-base',build.source,source],{encoding:'utf8'}).trim(),build.source);
  const changed=execFileSync('git',['diff','--name-only',build.source,source],{encoding:'utf8'}).trim().split('\n').filter(Boolean);
  assert.ok(changed.every(s=>/^(scripts\/|docs\/|\.github\/workflows\/)/.test(s)));
}
const {server,origin}=await startDistServer();
const meetCatch=4+4*Math.SQRT2,meetBoth=(27-Math.sqrt(6))/6;
const close=(a,b,e=2e-7)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=e,JSON.stringify({a,b,e}));
const cases=[
  {id:'brake-safe-margin',a:[0,20,-4,.4],b:[42,6,0,0],events:[
    ['reaction',.4,(l,r)=>{assert.equal(l.aA,0);assert.equal(r.aA,-4);}],
    ['equal-speed',3.9,(l,r)=>{assert.ok(l.deltaV>0&&r.deltaV<0);close(r.firstCoVelocityTime,3.9);close(r.minGap,11.9);}],
    ['a-stop',5.4,(l,r)=>{assert.equal(l.aStopped,0);assert.equal(r.aStopped,1);close(r.xA,58);assert.equal(r.meetCount,0);}],
  ]},
  {id:'catchup-acceleration',a:[0,0,2,0],b:[16,8,0,0],events:[
    ['equal-speed',4,(l,r)=>{assert.ok(l.deltaV<0&&r.deltaV>0);close(r.firstCoVelocityTime,4);assert.equal(r.meetCount,0);}],
    ['crossing',meetCatch,(l,r)=>{assert.ok(l.deltaX>0&&r.deltaX<0);assert.equal(l.meetCount,0);assert.equal(r.meetCount,1);close(r.firstMeetTime,meetCatch);}],
  ]},
  {id:'both-braking-lock',a:[0,24,-6,.5],b:[35,14,-4,0],events:[
    ['reaction',.5,(l,r)=>{assert.equal(l.aA,0);assert.equal(r.aA,-6);}],
    ['b-stop',3.5,(l,r)=>{assert.equal(l.bStopped,0);assert.equal(r.bStopped,1);close(r.xB,59.5);assert.equal(r.meetCount,0);}],
    ['crossing',meetBoth,(l,r)=>{assert.ok(l.deltaX>0&&r.deltaX<0);assert.equal(l.meetCount,0);assert.equal(r.meetCount,1);close(r.firstMeetTime,meetBoth);}],
    ['a-stop',4.5,(l,r)=>{assert.equal(l.aStopped,0);assert.equal(r.aStopped,1);close(r.xA,60);close(r.vA,0);close(r.vB,0);assert.equal(r.meetCount,1);}],
  ]},
];
function predictions(t,[x,v,a,delay]){
  // Independent hand integration of coast, constant acceleration and stop plateau.
  if(t<delay)return [x+v*t,v];
  if(a<0&&t>=delay-v/a)return [x+v*delay-v*v/(2*a),0];
  return [x+v*t+a*(t-delay)**2/2,v+a*(t-delay)];
}
let browser;const rows=[],errors=[];
try{
  browser=await launchBrowser();
  const c=await browser.newContext({viewport:{width:1440,height:900},locale:'zh-CN',serviceWorkers:'block'});
  const page=await c.newPage(),canvas=page.getByTestId('simulation-canvas');
  const play=page.locator('[data-testid="topbar"] [data-testid="btn-play-pause"]');
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(origin+'/PhysForge/?model='+model);
  await page.waitForFunction(()=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId==='mech-kinematics-chase'&&document.querySelector('[data-testid=preset-select] option[value=both-braking-lock]'));
  for(const c of cases){
    await selectPreset(page,c.id,true);
    await page.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.chaseRendered??'null')?.t===0);
    const stop=async (target,tag)=>{
      // Pause from the same browser frame as threshold observation; do not overshoot via a second RPC.
      await play.click();
      await page.evaluate(target=>new Promise((resolve,reject)=>{
        const deadline=performance.now()+20000;
        const poll=()=>{
          const s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.chaseRendered??'null');
          if(s?.t>=target){
            document.querySelector('[data-testid=topbar] [data-testid=btn-play-pause]').click();
            requestAnimationFrame(()=>requestAnimationFrame(resolve));
          }else if(performance.now()>deadline)reject(Error('No rendered target time '+target));
          else requestAnimationFrame(poll);
        };requestAnimationFrame(poll);
      }),target);
      const s=JSON.parse(await canvas.getAttribute('data-chase-rendered'));
      assert.ok(s.t>=target&&s.t<target+.10,JSON.stringify({t:s.t,target}));
      const [xA,vA]=predictions(s.t,c.a),[xB,vB]=predictions(s.t,c.b);
      close(s.xA,xA);close(s.xB,xB);close(s.vA,vA);close(s.vB,vB);close(s.deltaX,xB-xA);close(s.deltaV,vA-vB);
      const file=c.id+'-'+tag+'.png',png=await page.screenshot({path:out+'/'+file});
      return {file,sha256:createHash('sha256').update(png).digest('hex'),state:s};
    };
    for(const [event,t,assertEvent] of c.events){
      const before=await stop(t-.12,event+'-before'),after=await stop(t+.026,event+'-after');
      assert.ok(before.state.t<t&&after.state.t>t);
      assertEvent(before.state,after.state);
      rows.push({preset:c.id,event,analyticTime:t,before,after});
    }
  }
  assert.equal(rows.length,9);
  assert.deepEqual(errors,[]);
}finally{
  fs.writeFileSync(out+'/report.json',JSON.stringify({source,build,browser:browser?.version(),indexSha256,rows,errors},null,2));
  if(browser)await browser.close();
  await new Promise(r=>server.close(r));
}
