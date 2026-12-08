import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';
const MODEL='exp-mechanics-error-lab',PRESET='af-under-compensated-f-intercept',OUT='artifacts/dot-direct-x01-tape-replay';
const source=process.env.GITHUB_SHA;assert.match(source||'',/^[a-f0-9]{40}$/);
const sha=b=>createHash('sha256').update(b).digest('hex');
const report={schema:'physforge.dot-direct.x01-recorded-tape-replay.v1',source,scope:'Authentic Play and Reset on both classroom hosts. Only replay of seven precomputed readings; no invented physical observations or launcher/device tests.',rows:[],status:'HOLD'};
await fs.mkdir(OUT,{recursive:true});
const {origin,server}=await startDistServer(),browser=await launchBrowser();
const near=(a,b,e,name)=>assert.ok(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=e,name+' actual='+a+' expected='+b);
const fileOnly=process.argv.includes('--file-only');
for(const offline of fileOnly?[true]:[false,true]){
 const host=offline?'file':'web',canvasId=offline?'sf-canvas':'simulation-canvas';
 const row={host,status:'HOLD',shots:[],errors:[]};report.rows.push(row);let ctx,p;
 try{
  ctx=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',offline});
  await ctx.route('**/*',route=>{const u=new URL(route.request().url());if(/^https?:$/.test(u.protocol)&&(offline||u.origin!==origin)){row.errors.push(u.href);return route.abort();}return route.continue();});
  p=await ctx.newPage();p.on('pageerror',e=>row.errors.push(String(e)));p.on('console',m=>{if(m.type()==='error')row.errors.push(m.text());});
  if(offline){
   const file=path.resolve('artifacts/direct-offline-html/x01-tape-replay.html');const bin=await fs.readFile(file);
   row.html={path:file,sha256:sha(bin),bytes:bin.length};await p.goto(pathToFileURL(file).href,{waitUntil:'domcontentloaded'});
   assert.equal(new URL(p.url()).protocol,'file:');assert.equal(await p.evaluate(()=>navigator.onLine),false);
  }else{
   const url=new URL(origin);url.searchParams.set('model',MODEL);
   await p.goto(url.href,{waitUntil:'networkidle'});
   await p.waitForFunction(id=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===id,MODEL);
   await selectPreset(p,PRESET,true);
  }
  const c=p.getByTestId(canvasId);await c.waitFor({state:'visible'});
  const state=()=>c.evaluate(el=>JSON.parse(el.dataset.mechanicsErrorRendered||'null'));
  const baseline=await state();assert.equal(baseline.scenario,'under-compensated');assert.equal(baseline.t,0);assert.equal(baseline.rawDots.length,7);assert.equal(baseline.tapeReplay,undefined);
  const physics=q=>{const {t,tapeReplay,screenBounds,...p}=q;return p;};
  async function snap(k){const file=path.join(OUT,host+'-'+k+'.png'),buf=await p.screenshot({path:file,animations:'disabled'});row.shots.push({path:file,sha256:sha(buf)});}
  await snap('authored-rest');
  await c.evaluate(el=>{
   window.__x01ReplayFrames=[];
   let last=-1;
   function read(){
    const s=JSON.parse(el.dataset.mechanicsErrorRendered||'null');
    if(s?.t!==last){
     last=s?.t;const q=s?.tapeReplay;
     if(q){
      const {x,y}=q.screen,d=el.getContext('2d').getImageData(Math.max(0,Math.floor(x)-9),Math.max(0,Math.floor(y)-9),19,19).data;
      let b=0;for(let i=0;i<d.length;i+=4)if(d[i]===3&&d[i+1]===105&&d[i+2]===161&&d[i+3]>0)b++;
      window.__x01ReplayFrames.push({t:s.t,replay:q,pixels:b,screenBounds:s.screenBounds,rawDots:s.rawDots,aDiff:s.aDiff,fitA:s.fitA});
     }
    }
    if(window.__x01ReplayFrames.length<360)requestAnimationFrame(read);
   }
   requestAnimationFrame(read);
  });
  const play=p.getByTestId(offline?'sf-play-pause':'btn-play-pause');
  await play.click();
  await p.waitForFunction(id=>{
   const q=JSON.parse(document.querySelector('[data-testid='+id+']')?.dataset.mechanicsErrorRendered||'null');
   return q?.tapeReplay?.recordedCount===7&&q.t>=q.rawDots.at(-1).timeS;
  },canvasId,{timeout:10000});
  const end=await state();await p.waitForTimeout(170);
  const stable=await state();near(end.t,.6,1e-9,'finished actual six recorded intervals');assert.deepEqual(stable,end,'halted on final recorded sample');
  assert.deepEqual(physics(end),physics(baseline),'no new observation or changed physical fit');
  const frames=await p.evaluate(()=>window.__x01ReplayFrames);row.frames=frames;
  assert.ok(frames.length>=12,'distinct actual sampled DOM paints: '+frames.length);
  assert.ok(new Set(frames.map(f=>f.replay.recordedCount)).size>=5,'sequential recorded interval checkpoints');
  assert.ok(frames.filter(f=>f.pixels>0).length>=Math.ceil(frames.length*.75),'actual painted blue replay cursor rather than only telemetry');
  for(const f of frames){
   const q=f.replay,l=baseline.rawDots[q.leftIndex],r=baseline.rawDots[q.rightIndex],fraction=(f.t-l.timeS)/(r.timeS-l.timeS);
   near(q.displayPositionCm,l.posCm+(r.posCm-l.posCm)*fraction,1e-8,'sample-interpolated cursor');
   assert.deepEqual(f.rawDots,baseline.rawDots);assert.equal(f.aDiff,baseline.aDiff);assert.equal(f.fitA,baseline.fitA);
   const lpx=baseline.dots[q.leftIndex].x,rpx=baseline.dots[q.rightIndex].x;
   near(q.screen.x,f.screenBounds[0].x+(lpx+(rpx-lpx)*fraction+1.75)*(f.screenBounds[1].x-f.screenBounds[0].x)/3.5,1e-5,'true painted cursor x');
  }
  assert.equal(end.tapeReplay.recordedCount,7);
  await snap('final-actual-cursor');
  await (offline?p.getByRole('button',{name:'复位',exact:true}):p.getByTestId('btn-reset')).click();
  await p.waitForFunction(id=>JSON.parse(document.querySelector('[data-testid='+id+']')?.dataset.mechanicsErrorRendered||'null')?.t===0,canvasId);
  const reset=await state();assert.equal(reset.tapeReplay,undefined);assert.deepEqual(physics(reset),physics(baseline));await snap('real-reset');
  assert.deepEqual(row.errors,[]);row.status='PASS_SCOPED_X01_RECORDED_TAPE_REPLAY';
 }catch(e){row.failure=String(e?.stack||e);if(p)try{const file=path.join(OUT,host+'-HOLD.png'),buf=await p.screenshot({path:file});row.shots.push({path:file,sha256:sha(buf)});}catch{}}
 finally{if(ctx)await ctx.close().catch(()=>{});}
}
await browser.close();await new Promise(resolve=>server.close(resolve));
report.status=report.rows.length===(fileOnly?1:2)&&report.rows.every(r=>r.status.startsWith('PASS'))?'PASS_SCOPED_X01_RECORDED_TAPE_REPLAY_BOTH':'HOLD';
const raw=JSON.stringify(report,null,2)+'\n';await fs.writeFile(path.join(OUT,'report.json'),raw);await fs.writeFile(path.join(OUT,'report.sha256'),sha(Buffer.from(raw))+'  report.json\n');
console.log(JSON.stringify({status:report.status,rows:report.rows.map(r=>({host:r.host,status:r.status,frames:r.frames?.length,failure:r.failure}))}));
if(report.status==='HOLD')process.exitCode=1;
