import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from './visual-audit.mjs';

const model='astro-orbital-mechanics',out='artifacts/requalification-m10-events',dist='apps/web/dist';
const digest=b=>createHash('sha256').update(b).digest('hex');
const git=args=>execFileSync('git',args,{encoding:'utf8'}).trim();
const source=git(['rev-parse','HEAD']),build=JSON.parse(fs.readFileSync(dist+'/t02-build-provenance.json','utf8'));
const walk=p=>fs.readdirSync(p,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
  const f=path.join(p,e.name);return e.isDirectory()?walk(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),digest(fs.readFileSync(f))]];
});
assert.equal(build.distSha256,digest(JSON.stringify(walk(dist))));
assert.equal(build.indexSha256,digest(fs.readFileSync(dist+'/index.html')));
assert.equal(git(['merge-base',build.source,source]),build.source);
assert.ok(git(['diff','--name-only',build.source,source]).split('\n').filter(Boolean).every(s=>/^(scripts\/|docs\/|\.github\/workflows\/)/.test(s)));
if(process.env.PHYSFORGE_PRODUCT_SHA)assert.equal(build.source,process.env.PHYSFORGE_PRODUCT_SHA);
fs.mkdirSync(out,{recursive:true});
const {server,origin}=await startDistServer();
const close=(actual,want,tol)=>assert.ok(Number.isFinite(actual)&&Math.abs(actual-want)<=tol,JSON.stringify({actual,want,tol}));
const images={},data={},errors=[],external=[];
let browser;
try{
  browser=await launchBrowser();
  const c=await browser.newContext({viewport:{width:1440,height:900},locale:'zh-CN',serviceWorkers:'block'});
  const page=await c.newPage(),canvas=page.getByTestId('simulation-canvas'),play=page.locator('[data-testid="topbar"] [data-testid="btn-play-pause"]');
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))external.push(r.url());});
  await page.goto(origin+'/PhysForge/?model='+model);
  await page.waitForFunction(()=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId==='astro-orbital-mechanics'&&document.querySelector('[data-testid=preset-select] option[value=binary-lagrange-roche]'));
  const read=async()=>JSON.parse(await canvas.getAttribute('data-m10-rendered'));
  const picture=async name=>{
    const file=name+'.png';images[file]=digest(await page.screenshot({path:out+'/'+file}));
  };
  const choose=async preset=>{
    await selectPreset(page,preset,true);
    await page.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.m10Rendered??'null')?.tNorm===0);
  };
  const pause=async target=>{
    await play.click();
    await page.evaluate(target=>new Promise((ok,no)=>{
      const limit=performance.now()+20000;
      const loop=()=>{
        const s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.m10Rendered??'null');
        if(s?.tNorm>=target){
          document.querySelector('[data-testid=topbar] [data-testid=btn-play-pause]').click();
          requestAnimationFrame(()=>requestAnimationFrame(ok));
        }else if(performance.now()>limit)no(Error('Failed waiting for orbit time '+target));
        else requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
    }),target);
    const s=await read();
    assert.ok(s.tNorm>=target&&s.tNorm<target+.12,JSON.stringify({t:s.tNorm,target}));
    return s;
  };
  const radius=s=>Math.hypot(s.position.x,s.position.y);
  const speed=s=>Math.hypot(s.velocity.x,s.velocity.y);
  const radial=s=>(s.position.x*s.velocity.x+s.position.y*s.velocity.y)/radius(s);
  await choose('hohmann-geo-transfer');
  const first=await read(),ratio=2.4,semimajor=(1+ratio)/2,half=Math.PI*semimajor**1.5;
  assert.equal(first.phase,'transfer');
  assert.equal(first.events.length,1);
  assert.equal(first.events[0].id,'hohmann-burn-1');close(first.events[0].time,0,1e-12);
  close(radius(first),1,1e-10);close(speed(first),Math.sqrt(2-1/semimajor),1e-10);
  await picture('hohmann-first-impulse-initial');
  const pre=await pause(half-.15);await picture('hohmann-before-second');
  const post=await pause(half+.025);await picture('hohmann-after-second');
  const tail=await pause(half+.65);await picture('hohmann-stable-radius');
  assert.equal(pre.phase,'transfer');assert.equal(pre.events.length,1);assert.ok(radial(pre)>0);
  for(const v of [post,tail]){
    assert.equal(v.phase,'circularized');assert.equal(v.events.length,2);
    close(radius(v),ratio,1e-4);close(speed(v),1/Math.sqrt(ratio),2e-5);close(radial(v),0,2e-5);
    close(v.energy,-1/(2*ratio),2e-5);
  }
  const second=post.events[1];assert.match(second.id,/^hohmann-burn-2-/);
  close(second.metrics.tNorm,half,2e-5);close(Math.hypot(second.position.x,second.position.y),ratio,1e-4);
  assert.ok(pre.tNorm<second.metrics.tNorm&&second.metrics.tNorm<post.tNorm);
  const vScale=Math.sqrt(6.6743e-11*5.972e24/7e6);
  close(first.deltaV1SI/vScale,Math.sqrt(2-1/semimajor)-1,1e-6);
  close(post.deltaV2SI/vScale,1/Math.sqrt(ratio)-Math.sqrt(2/ratio-1/semimajor),1e-5);
  data.transfer={first,pre,post,tail,half,initialAlreadyPostImpulse:true};

  await choose('kepler-ellipse-second-law');
  const el0=await read(),early=await pause(1.23);
  await picture('kepler-two-sectors');
  const late=await pause(4.02);await picture('kepler-later-sectors');
  assert.ok(late.historyCount>early.historyCount);
  for(const s of [el0,early,late]){
    close(s.energy,-.28,2e-7);close(s.angularMomentum,1.2,2e-7);close(s.eccentricity,.44,2e-7);
  }
  assert.ok(early.sectors.length>=2&&late.sectors.length>=5);
  assert.notEqual(early.sectors[0].start,late.sectors[0].start);
  for(const s of [early,late])for(const sector of s.sectors){close(sector.end-sector.start,.55,1e-9);close(sector.area,.33,3.3e-5);}
  data.ellipse={el0,early,late};

  await choose('solar-escape-velocity');
  const parabolic=await pause(.80);await picture('escape-critical');
  close(parabolic.energy,0,1e-6);close(parabolic.eccentricity,1,1e-6);
  assert.equal(parabolic.guideClosed,false);assert.ok(radius(parabolic)>1&&radial(parabolic)>0);
  const slider=page.getByTestId('param-slider-v0Ratio');
  if(!await slider.isVisible())await page.locator('details').filter({has:slider}).locator('summary').click();
  const escape={parabolic};
  for(const [name,val,sign] of [['bound','1.40',-1],['unbound','1.44',1]]){
    const before=await slider.inputValue();
    assert.notEqual(before,val); await slider.fill(val);
    await page.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.m10Rendered??'null')?.tNorm===0);
    const start=await read(),state=await pause(.76);await picture('escape-'+name);
    assert.equal(Math.sign(start.energy),sign);assert.equal(Math.sign(state.energy),sign);
    close(state.energy,.5*speed(start)**2-1/radius(start),1e-6);
    assert.equal(Math.sign(state.eccentricity-1),sign);
    escape[name]={start,state};
  }
  data.escape=escape;

  await choose('binary-lagrange-roche');
  const b0=await read(),b1=await pause(1.25);await picture('binary-roche-running');
  const b2=await pause(2.8);await picture('binary-roche-later');
  for(const s of [b0,b1,b2]){
    const q=.03,t=s.tNorm,{x,y}=s.position,{x:vx,y:vy}=s.velocity;
    const cx=Math.cos(t),sy=Math.sin(t);
    const radii=[Math.hypot(x+q*cx,y+q*sy),Math.hypot(x-(1-q)*cx,y-(1-q)*sy)];
    assert.ok(Math.min(...radii)>.001);
    const jacobi=2*((1-q)/radii[0]+q/radii[1])+x*x+y*y-(vx+y)**2-(vy-x)**2;
    close(s.jacobi,jacobi,2e-8);close(s.jacobi,b0.jacobi,1e-6);assert.ok(s.corotating);
  }
  assert.ok(b2.historyCount>b1.historyCount);
  data.binary={b0,b1,b2};
  assert.equal(Object.keys(images).length,11);
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
}finally{
  fs.writeFileSync(out+'/report.json',JSON.stringify({source,build,browser:browser?.version(),errors,external,data,images},null,2));
  if(browser)await browser.close();
  await new Promise(r=>server.close(r));
}
