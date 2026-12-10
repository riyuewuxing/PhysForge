// Exact classroom roll transitions and frame-to-state proof; no other model loaded.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from '../../../../scripts/visual-audit.mjs';
const source=process.env.GITHUB_SHA,product=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),model='comp-rigid-rolling-slip';
assert.equal(product,process.env.PF_PRODUCT_SHA);
const out=path.resolve('artifacts/p02-roll-terminal'),sha=b=>createHash('sha256').update(b).digest('hex');fs.mkdirSync(out,{recursive:true});
const o={product,source,model,scope:'Only C01 stock classroom presets on Chromium pages and a genuine disconnected HTML. Normal software browser, not a GPU/FPS signoff.',html:[],rows:[]};
const near=(x,y,e,key)=>assert.ok(Number.isFinite(x)&&Math.abs(x-y)<=e,key+': '+[x,y,e]);
const ps=['solid-sphere-slip-to-roll','bowling-backspin-return','four-rigid-bodies-incline-race'];
const C={'solid-sphere':.4,'solid-cylinder':.5,'hollow-sphere':2/3,'thin-ring':1},g=9.8;
const {server,origin}=await startDistServer(),browser=await launchBrowser();
const flush=p=>p.evaluate(async()=>{await document.fonts.ready;for(let i=0;i<3;i++)await new Promise(requestAnimationFrame);});
async function execute(host,preset,html){
 const file=host==='file',label=[preset,host].join('-'),key=file?'sf-canvas':'simulation-canvas';
 const row={host,preset,dimension:[1280,720],shots:[],errors:[],external:[],status:'UNVERIFIED'};o.rows.push(row);
 const ctx=await browser.newContext({viewport:{width:1280,height:720},locale:'zh-CN',offline:file,serviceWorkers:'block'});
 try{
  await ctx.route('**/*',r=>{const u=new URL(r.request().url());if(/^https?:$/.test(u.protocol)&&(file||u.origin!==origin)){row.external.push(u.origin);return r.abort();}return r.continue();});
  await ctx.addInitScript(key=>{
   const sample=[];let prev=-1;window.__rollingPaintSamples=sample;
   window.addEventListener('load',()=>{function pull(){
    const cv=document.querySelector('[data-testid="'+key+'"]'),j=cv?.dataset.rigidRollingRendered;
    if(j){const s=JSON.parse(j);if(s.t>=0&&s.t>prev&&sample.length<1000){sample.push({state:s,ms:performance.now()});prev=s.t;}}
    requestAnimationFrame(pull);
   }pull();},{once:true});
  },key);
  const p=await ctx.newPage();p.on('pageerror',e=>row.errors.push(e.message));
  const url=file?pathToFileURL(html).href:origin+'/PhysForge/?model='+model+'&preset='+preset;
  await p.goto(url,{waitUntil:'load'});assert.equal(p.url(),url);
  await p.locator('[data-testid="'+(file?'singlefile-shell':'app-shell')+'"][data-model-id="'+model+'"]').waitFor({state:'visible'});
  assert.equal(await p.getByTestId(file?'singlefile-shell':'app-shell').getAttribute('data-model-id'),model);
  const cv=p.getByTestId(key);await cv.waitFor({state:'visible'});await flush(p);
  const blank=await cv.evaluate(q=>JSON.parse(q.dataset.rigidRollingRendered??'null'));
  assert.ok(blank);assert.equal(blank.t,0);
  const snap=async name=>{
   const f=label+'-'+name+'.png',data=await p.screenshot({animations:'disabled'});
   fs.writeFileSync(path.join(out,f),data);row.shots.push({file:f,bytes:data.length,sha256:sha(data)});
  };
  await snap('initial');const play=p.getByTestId(file?'sf-play-pause':'btn-play-pause');
  await play.click();
  await p.waitForFunction(key=>JSON.parse(document.querySelector('[data-testid="'+key+'"]')?.dataset.rigidRollingRendered??'null')?.t>=2.20,key);
  await play.click();await flush(p);
  const late=await cv.evaluate(q=>JSON.parse(q.dataset.rigidRollingRendered??'null'));
  const series=await p.evaluate(()=>window.__rollingPaintSamples);assert.ok(series.length>=40);assert.equal(series[0].state.t,0);
  assert.equal(late.t,series.at(-1).state.t);
  let maxGap=0,maxOracleError=0,prev=-1,n=0,event=null,reversed=false;
  for(const {state:z} of series){
   assert.ok(z.t>prev);if(prev>=0)maxGap=Math.max(maxGap,z.t-prev);prev=z.t;
   const c=C[z.shape],I=c*z.m*z.R*z.R,u=z.v-z.R*z.omega;
   const kinetic=.5*z.m*z.v*z.v+.5*I*z.omega*z.omega;
   near(z.q.u,u,1e-10,'painted slip quantity');
   if(preset===ps[2]){
    const angle=z.incline*Math.PI/180,acc=g*Math.sin(angle);
    assert.equal(z.mode,'pure-rolling');assert.equal(z.bodies.length,4);
    let dist=Infinity;
    for(const b of z.bodies){
     const k=C[b.shape],a=acc/(1+k),expected=.5*a*z.t*z.t;
     near(b.distance,expected,1e-9,'per-body painted distance');
     near(b.velocity,a*z.t,1e-9,'per-body painted velocity');
     near(Math.hypot(b.center.x-b.contact.x,b.center.y-b.contact.y),b.radius,1e-10,'actual scene contact geometry');
     if(z.t>0)assert.ok(b.distance<dist);dist=b.distance;
     maxOracleError=Math.max(maxOracleError,Math.abs(b.distance-expected));
    }
    near(z.energy,kinetic-z.m*g*z.x*Math.sin(angle),1e-9,'actual energy');
    near(z.energy,0,1e-8,'energy closure');
   }else{
    const u0=z.v0-z.omega0*z.R,k=z.mu*g,tc=Math.abs(u0)/(k*(1+1/c)),sgn=Math.sign(u0);
    const dt=Math.min(tc,z.t),vc=z.v0-sgn*k*tc,w=z.omega0+sgn*k/(c*z.R)*dt;
    const x=z.v0*dt-.5*sgn*k*dt*dt+Math.max(0,z.t-tc)*vc;
    const v=z.v0-sgn*k*dt;
    near(z.x,x,1e-7,'analytic displacement');near(z.v,v,1e-7,'analytic center speed');
    near(z.omega,w,1e-7,'analytic angular speed');
    near(z.m*z.R*z.v+I*z.omega,z.m*z.R*z.v0+I*z.omega0,1e-7,'angular momentum');
    near(z.energy+z.q.heat,z.initialEnergy,1e-7,'heat ledger');
    near(z.energy,kinetic,1e-7,'actual kinetic energy');
    maxOracleError=Math.max(maxOracleError,Math.abs(z.x-x),Math.abs(z.v-v),Math.abs(z.omega-w));
    if(z.t<tc-.0001){assert.equal(z.mode,'slipping');n++;if(z.v<0)reversed=true;}
    if(z.t>tc+.0001){assert.equal(z.mode,'pure-rolling');near(z.tC,tc,2e-8,'actual first physics event time');near(z.vC,vc,1e-7,'actual continuous event speed');near(u,0,1e-9,'no slip after lock');event??={observedAt:z.t,analyticTime:tc,recordedTime:z.tC,eventSpeed:z.vC};}
   }
  }
  if(preset!==ps[2]){assert.ok(n>=8&&event);if(preset===ps[1])assert.ok(reversed&&event.eventSpeed<0);}
  assert.ok(maxGap<=.18,maxGap+' actual simulation-time sample gap');
  // Within the same viewport, even the pixels and handle geometry must remain fixed during Pause.
  const readPaint=()=>cv.evaluate(q=>JSON.parse(q.dataset.rigidRollingRendered??'null'));
  assert.deepEqual(await readPaint(),late);
  const physical=({viewBounds,handles,...state})=>state;
  // Fullscreen deliberately refits the visible camera independently of simulation.
  assert.equal(await p.locator('.katex-error').count(),0);
  if(!file){
   await p.getByTestId('btn-fullscreen-speech').click();
   await p.getByTestId('stage-formula-values').waitFor({state:'visible'});await flush(p);
   const expectedId=preset===ps[2]?'rolling-incline':'rolling-slip';
   await p.locator('[data-readout-id="'+expectedId+'"] .katex').waitFor({state:'visible'});
   const full=await readPaint();
   assert.deepEqual(physical(full),physical(late));
   assert.notDeepEqual(full.viewBounds,late.viewBounds);
   assert.ok(full.viewBounds.right>full.viewBounds.left&&full.viewBounds.bottom>full.viewBounds.top);
   row.refit={original:late.viewBounds,fullscreen:full.viewBounds};
  }
  const formulas=await (file?p:p.getByTestId('stage-formula-values')).locator('.katex annotation[encoding="application/x-tex"]').allTextContents();
  row.renderedTeX=formulas;
  row.formulaCurrent=preset===ps[2]?formulas.some(x=>x.includes('a='+late.q.acceleration.toFixed(3))):formulas.some(x=>x.includes('u='+late.q.u.toFixed(4))||x.includes('f='+late.q.f.toFixed(3)));
  assert.ok(row.formulaCurrent,'rendered readout is missing or stale');
  await snap('paused-physics');
  row.trueFrames=series.length;row.time=late.t;row.maxGap=maxGap;row.maxOracleError=maxOracleError;
  row.event=event;row.reversedWhileSlipping=reversed;
  const fileName=label+'-trace.json',raw=JSON.stringify(series);
  fs.writeFileSync(path.join(out,fileName),raw);row.trace={file:fileName,sha256:sha(raw)};
  assert.deepEqual(physical(await readPaint()),physical(late));
  if(!file){
   await p.getByTestId('btn-exit-fullscreen-speech').click();await flush(p);
   const workbench=await readPaint();assert.deepEqual(physical(workbench),physical(late));
   assert.deepEqual(workbench.viewBounds,late.viewBounds);
  }
  const reset=file?p.getByRole('button',{name:'复位',exact:true}):p.getByTestId('btn-reset');
  await reset.click();await flush(p);
  const start=await cv.evaluate(c=>JSON.parse(c.dataset.rigidRollingRendered??'null'));
  assert.equal(start.t,0);assert.equal(start.x,0);assert.equal(start.v,blank.v);
  assert.deepEqual(row.errors,[]);assert.deepEqual(row.external,[]);
  row.status='PASS_SCOPED_CONTINUOUS_CLASSROOM';
 }catch(e){row.issue=String(e.stack??e);}
 finally{await ctx.close();fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(o,null,2)+'\n');}
}
try{
 for(const preset of ps)await execute('web',preset,'');
 for(const r of o.rows)console.log('P02 ROLL',JSON.stringify({host:r.host,preset:r.preset,frames:r.trueFrames,gap:r.maxGap,err:r.maxOracleError,event:r.event,status:r.status,issue:r.issue}));
 assert.equal(o.rows.length,3);assert.ok(o.rows.every(r=>r.status.startsWith('PASS')),'open rolling telemetry');
}finally{await browser.close();await new Promise(r=>server.close(r));}
