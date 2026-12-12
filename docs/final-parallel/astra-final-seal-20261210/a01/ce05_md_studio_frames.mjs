import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';import {pathToFileURL} from 'node:url';import {createHash} from 'node:crypto';import {launchBrowser,startDistServer} from '../../../../scripts/visual-audit.mjs';
const model='thermo-cycles-kinetic-md',host=process.env.PF_HOST,offline=host==='file';assert.ok(['web','file'].includes(host));const out='evidence/molecular-ce05-'+host,sha=b=>createHash('sha256').update(b).digest('hex');fs.mkdirSync(out,{recursive:true});
const fixtures=[['kinetic-md-300-maxwell','md',300,true,1],['md-400-pollen','md',400,true,1],['md-fast-sample','md',200,false,2],['carnot-ideal-cycle','carnot'],['carnot-crossed-reservoirs','invalid'],['rect-pv-thermo-cycle','rect'],['rect-pv-wide','rect']];
assert.equal(host,'web');const named={rows:[{"model":"thermo-cycles-kinetic-md","key":"md-400-pollen","file":"thermo-cycles-kinetic-md--md-400-pollen.html","sha256":"65afa91b98f76b04282ce44bb913475ebac5f21b29b6ffca7bbbd0f6f0357be4","bytes":2190118,"shard":1},{"model":"thermo-cycles-kinetic-md","key":"kinetic-md-300-maxwell","file":"thermo-cycles-kinetic-md--kinetic-md-300-maxwell.html","sha256":"045f3d45e231a8961e85539a61e205fe65d2fc404e41954f99ee59e4c409aebb","bytes":2190127,"shard":2},{"model":"thermo-cycles-kinetic-md","key":"md-fast-sample","file":"thermo-cycles-kinetic-md--md-fast-sample.html","sha256":"7d3c4e7a5c20e4b2c54f787d176691cfbc0f8204acdeb7dc84926c00da6c72ea","bytes":2190119,"shard":3}]};const rep={model,host,product:process.env.PF_PRODUCT,source:process.env.GITHUB_SHA,rows:[],scope:'Three named molecular stocks on the exact Pages tree. Independent molecular energy, wall-impulse pressure and macro thermodynamic checks; no separate subject or device.'};
const near=(a,b,t,label)=>assert.ok(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=t,label+': '+a+' vs '+b+' (±'+t+')');
function staticOracle(q,type){
  assert.equal(q.t,0);assert.equal(q.outerTime,0);assert.equal(q.pollenCount,0);assert.deepEqual(q.gasSpeeds,[]);
  const c=q.cycle;
  if(type==='invalid'){
    assert.equal(q.mode,'cycle-carnot');assert.equal(q.cycleValid,0);assert.equal(q.tHotK,400);assert.equal(q.tColdK,450);
    assert.ok(!Object.hasOwn(q,'efficiencyPct')&&!Object.hasOwn(q,'sumWJ'));assert.equal(c.segments.length,0);
    return {valid:false,noEfficiency:true,request:[q.tHotK,q.tColdK]};
  }
  assert.equal(q.cycleValid,1);assert.equal(c.segments.length,4);
  const n=q.molesN,R=8.31446261815324,r=q.compressionRatioV2OverV1,C=q.tColdK,H=q.tHotK,rp=q.rectPressureRatio;
  const expectedWork=type==='carnot'?n*R*(H-C)*Math.log(r):n*R*C*(rp-1)*(r-1);
  const expectedMax=type==='carnot'?H:C*rp*r;
  near(q.minTemperatureK,C,1e-8,'min T');near(q.maxTemperatureK,expectedMax,1e-8,'max T');
  near(q.sumWJ,expectedWork,1e-8,'cycle work');near(q.sumQJ,q.sumWJ,1e-8,'cycle Q=W');near(q.sumDuJ,0,1e-10,'cycle dU');
  near(q.carnotEfficiencyPct,100*(1-C/expectedMax),1e-8,'temperature bound');
  c.segments.forEach((seg,i)=>{
    near(seg.qJ-seg.wJ,seg.duJ,1e-8,'segment first law');
    const first=seg.points[0],last=seg.points.at(-1),next=c.segments[(i+1)%4].points[0];
    near(last.vL,next.vL,1e-8,'closed segment V');near(last.pKPa,next.pKPa,1e-8,'closed segment p');
    near(seg.duJ,1.5*(last.vL*last.pKPa-first.vL*first.pKPa),1e-8,'monatomic segment dU from endpoints');
    if(type==='carnot'){
      const exponent=i%2===0?1:5/3,norm=first.pKPa*first.vL**exponent;
      for(const p of seg.points)near(p.pKPa*p.vL**exponent,norm,Math.max(1,norm)*1e-10,'entire reversible PV curve');
    }
  });
  if(type==='carnot')near(q.efficiencyPct,100*(1-C/H),1e-8,'Carnot efficiency');
  else assert.ok(q.efficiencyPct<q.carnotEfficiencyPct);
  return {valid:true,W:q.sumWJ,Q:q.sumQJ,dU:q.sumDuJ,eta:q.efficiencyPct,minK:q.minTemperatureK,maxK:q.maxTemperatureK,segments:c.segments.length};
}
function mdOracle(samples,initial,N,pollen,speed){
  const E0=initial.kineticEnergy;let impulse=0,maxRelE=0,maxPressureError=0,maxPollenEnergy=0,maxCollision=0;
  for(const s of samples){
    assert.equal(s.mode,'kinetic-md-box');assert.equal(s.n,N);assert.equal(s.pollen,Number(pollen));assert.equal(s.particles,N+Number(pollen));assert.equal(s.physicalSpeed,speed);
    near(s.t,s.outerTime,1e-9,'model versus host time');near(s.gasE/N,s.temperature,1e-9,'gas-only temperature');assert.ok(s.gap>=-1e-10);
    assert.ok(s.impulse>=impulse-1e-9);impulse=s.impulse;
    const rel=Math.abs(E0-s.e)/E0;assert.ok(rel<1e-8);near(s.energyRelativeError,rel,1e-10,'energy report');
    const tracer=s.e-s.gasE;assert.ok(tracer>=-1e-8);if(!pollen){near(tracer,0,1e-8,'no fictitious pollen');assert.equal(s.trails,0);}else assert.ok(s.trails>=1);
    if(s.t>0){const pressureError=Math.abs(s.wall*4*s.L*s.t-s.impulse);assert.ok(pressureError<1e-7);maxPressureError=Math.max(maxPressureError,pressureError);
      assert.ok(Number.isInteger(s.substeps)&&s.substeps>0);}
    else assert.equal(s.wall,undefined,'no pressure at zero time');
    maxRelE=Math.max(maxRelE,rel);maxPollenEnergy=Math.max(maxPollenEnergy,tracer);maxCollision=Math.max(maxCollision,s.collisions);
  }
  assert.ok(maxCollision>0&&impulse>0);if(pollen)assert.ok(maxPollenEnergy>1e-6);
  return {N,pollen,speed,E0,maxRelE,maxPressureError,maxPollenEnergy,maxCollision,impulse};
}

const server=await startDistServer(),browser=await launchBrowser();rep.browser=browser.version();
async function one(spec){const [key,type,N,pollen,speed]=spec,q={key,host,kind:type,status:'HOLD',errors:[],images:[]},ctx=await browser.newContext({offline,locale:'zh-CN',viewport:{width:1440,height:900},deviceScaleFactor:1,serviceWorkers:'block'}),p=await ctx.newPage();p.setDefaultTimeout(12000);const cv=p.getByTestId(offline?'sf-canvas':'simulation-canvas'),b=x=>p.getByTestId(x),sel=offline?'[data-testid=sf-canvas]':'[data-testid=simulation-canvas]';p.on('pageerror',e=>q.errors.push(e.message));p.on('request',r=>{if(/^https?:/.test(r.url())&&(offline||!r.url().startsWith(server.origin+'/')))q.errors.push('unexpected HTTP:'+r.url())});const shot=async role=>{const f=key+'-'+role+'.png',buf=await p.screenshot({path:out+'/'+f});q.images.push({file:f,sha256:sha(buf),bytes:buf.length})};const sweep=()=>p.evaluate(async()=>{await document.fonts.ready;for(let k=0;k<3;k++)await new Promise(requestAnimationFrame)});const state=()=>cv.evaluate(e=>JSON.parse(e.dataset.thermalRendered));const direct=()=>cv.evaluate(e=>JSON.parse(e.dataset.thermalDirectTargets));
try{const a=named.rows.find(z=>z.model===model&&z.key===key);assert.ok(a);
 if(offline){const f='offline/'+a.file,buf=fs.readFileSync(f);assert.equal(sha(buf),a.sha256);q.html={bytes:buf.length,sha256:a.sha256};await p.goto(pathToFileURL(path.resolve(f)).href);assert.equal(await p.evaluate(()=>navigator.onLine),false);assert.equal(await b('singlefile-shell').getAttribute('data-model-id'),model);assert.equal(await b('sf-f02-presets').inputValue(),key);}else{await p.goto(server.origin+'/PhysForge/?model='+model+'&preset='+key);await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);if(!await b('preset-select').isVisible())await b('rail-btn-parameters').click();assert.equal(await b('preset-select').inputValue(),key);}
 await p.waitForFunction(s=>JSON.parse(document.querySelector(s)?.dataset.thermalRendered||'null')?.t===0,sel);await sweep();const initial=await state();assert.equal(initial.t,0);assert.equal(initial.outerTime,0);const pa=b(offline?'sf-play-pause':'btn-play-pause'),step=offline?p.getByRole('button',{name:'单步',exact:true}):b('btn-step'),reset=offline?p.getByRole('button',{name:'复位',exact:true}):b('btn-reset'),owner=b('direct-scalar-md-ensemble-inputs');await shot('initial');
 if(type!=='md'){q.analytic=staticOracle(initial,type);assert.ok(await pa.isDisabled()&&await step.isDisabled()&&await p.getByRole('combobox',{name:'播放倍速',exact:true}).isDisabled());const a=sha(await cv.screenshot());await p.waitForTimeout(350);assert.deepEqual(await state(),initial);assert.equal(sha(await cv.screenshot()),a);q.transport='play, step, speed disabled; rendered pixels and physical t unchanged';}
 else{q.initialHandles=(await direct()).handles.map(u=>u.id);assert.ok(q.initialHandles.includes('md-speed-scale'));assert.equal(initial.pressureMeasured,0);assert.ok(!Object.hasOwn(initial,'wallPressure'));assert.equal(initial.gasSpeeds.length,N);
  await cv.evaluate(el=>{const a=[];window.__thermalFrames=a;const read=()=>{const v=JSON.parse(el.dataset.thermalRendered||'null');if(!v||a.at(-1)?.t===v.t||a.length>=1800)return;a.push({t:v.t,outerTime:v.outerTime,mode:v.mode,wall:v.wallPressure,impulse:v.wallImpulseTotal,L:v.boxSize,e:v.kineticEnergy,gasE:v.gasSpeeds.reduce((x,w)=>x+w*w/2,0),temperature:v.temperatureProxy,n:v.gasCount,pollen:v.pollenCount,particles:v.particleCount,trails:v.trailCount,gap:v.wallGap,collisions:v.collisions,substeps:v.substepsLast,energyRelativeError:v.energyRelativeError,physicalSpeed:v.mdSpeedScale})};new MutationObserver(read).observe(el,{attributeFilter:['data-thermal-rendered']});read()});
  await pa.click();await p.waitForFunction(s=>JSON.parse(document.querySelector(s).dataset.thermalRendered).t>=1.25,sel);const running=await direct();assert.ok(running.playing&&!running.handles.some(x=>x.id==='md-speed-scale'));assert.equal(await owner.count(),0);await pa.click();await sweep();const held=await state();const a=sha(await cv.screenshot());await shot('actually-paused');await p.waitForTimeout(250);assert.deepEqual(await state(),held);assert.equal(sha(await cv.screenshot()),a);const frames=await p.evaluate(()=>window.__thermalFrames);assert.ok(frames.length>=12&&frames.every((f,i)=>i===0||f.t>frames[i-1].t));q.analytic=mdOracle(frames,initial,N,pollen,speed);q.frameCount=frames.length;q.lastRealTime=frames.at(-1).t;const fn=key+'-native-frames.json',raw=JSON.stringify(frames,null,2)+'\n';fs.writeFileSync(out+'/'+fn,raw);q.raw={name:fn,sha256:sha(raw)};q.pausedOwner={count:await owner.count(),visible:await owner.isVisible()};assert.ok(!(await direct()).handles.some(x=>x.id==='md-speed-scale'));assert.equal(q.pausedOwner.visible,false,'initial-state ensemble editor must not accept and silently ignore paused edits');
  await reset.click();await sweep();assert.deepEqual(await state(),initial);assert.ok((await direct()).handles.some(x=>x.id==='md-speed-scale'));await shot('reset');}
 assert.deepEqual(q.errors,[]);q.status='PASS';
}catch(e){q.error=String(e.stack||e);await shot('HOLD').catch(()=>{});}finally{rep.rows.push(q);await ctx.close();fs.writeFileSync(out+'/report.json',JSON.stringify(rep,null,2));}}
try{for(const s of fixtures.filter(([k,t])=>t==='md'))await one(s);assert.equal(rep.rows.length,3);assert.ok(rep.rows.every(q=>q.status==='PASS'),rep.rows.filter(q=>q.error).map(x=>[x.key,x.error]).join('\n'));rep.status='PASS_THREE_NAMED_GAS_ON_WEB';}
finally{fs.writeFileSync(out+'/report.json',JSON.stringify(rep,null,2));await browser.close();await new Promise(r=>server.server.close(r));}
