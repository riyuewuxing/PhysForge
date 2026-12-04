import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { launchBrowser } from './visual-audit.mjs';

const MODEL='mech-conical-turntable',PRESET='turntable-friction-flip';
const FILE=path.resolve('artifacts/m07-sealed-file/dot-m07-rest-offline/mech-conical-turntable-conical-pendulum-rest.html');
const OUT=path.resolve('artifacts/v4-m07-luna-a-friction-file');
const sha=b=>createHash('sha256').update(b).digest('hex');
const exec=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim();
const expectNear=(a,b,tag,e=1e-10)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<e,tag+': '+JSON.stringify({a,b}));
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const read=canvas=>canvas.evaluate(e=>JSON.parse(e.dataset.turntableRendered||'null'));
const PIXEL=(canvas)=>canvas.evaluate(e=>e.toDataURL('image/png'));
const deps=[
  ['simulations/mech-conical-turntable/plugin.ts','c47114d3b7ac718e9ffd9911628220cd3f365fab'],
  ['simulations/mech-conical-turntable/engine.ts','ad3ee9ea7f677aa238abfbea9b375034755ae83f'],
  ['simulations/mech-conical-turntable/diagram.ts','9e14146824288b448dad51894c5f5b000b2b47ba'],
  ['simulations/mech-conical-turntable/presets.ts','b36fb867aca047ac2641040b9cf430d0a16a912d'],
  ['apps/singlefile-exporter/src/SingleFileApp.tsx','1b9f5c11ffc577c31988890e084d7f470f07a321'],
  ['apps/singlefile-exporter/export.mjs','95ebdc93b3b0e132f4d81fb29feed30c2842331a'],
  ['pnpm-lock.yaml','6dddf59a57557fb66e040ae4a11099a5794f7b9b']
];
const R={status:'STARTED',phase:'sealed file preflight',model:MODEL,preset:PRESET,source:exec('rev-parse','HEAD'),
  equivalentProductSource:'47f7bc84ee5fa8bc3e1dd69ca8cfe7a878854977',
  archivedFileSource:'6ba76fd6a61e3221c1788d75b3cf65ec532df60f',archive:15877911333,run:47401334677,
  archiveSha:'8c5263306ce5e01275cf43abbfc0be3144661cbecb76b61d3d453cf7680e27a1',deps,photos:{},outside:[],errors:[],loads:[]};
const opt={
  tensionN:['绳张力 T','N'],frictionAN:['A 向内摩擦分量 fA','N'],frictionBN:['B 向内摩擦分量 fB','N'],
  kineticEnergy:['地面系总动能','J'],heat:['摩擦热 Q','J'],diskWork:['盘面做功 W','J']
};
fs.mkdirSync(OUT,{recursive:true});let browser,page;

function attached(el){
  const root=el.querySelector('.uplot'),k=Object.getOwnPropertyNames(el).find(a=>a.startsWith('__reactFiber$'));
  for(let p=el[k],i=0;p&&i<45;p=p.return,i++)for(const f of [p,p.alternate])
    for(let h=f?.memoizedState,j=0;h&&j<380;h=h.next,j++){
      const u=h.memoizedState?.current;
      if(root&&u?.root===root&&typeof u.setData==='function'){
        return {rows:u.data.map(x=>Array.from(x)),last:Number(el.dataset.lastSampleT),
          series:u.series.map(x=>[x.label,x.scale]),axes:u.axes.map(x=>[x.scale,x.side]),realCanvas:!!root.querySelector('canvas')};
      }
    }
  return {readerMissing:true,hasRoot:!!root,last:Number(el.dataset.lastSampleT)};
}

function verifyPhysics(s,t){
  assert.equal(s.mode,'turntable-dual');assert.equal(s.slippingOut,0);assert.equal(s.terminal,0);
  const mA=1,mB=2,rA=.6,rB=1.5,w=1.7,g=9.8,mu=.3,th=w*t;
  const qa=mA*w*w*rA,qb=mB*w*w*rB,fa=mu*mA*g,fb=mu*mB*g;
  const lo=Math.max(0,qa-fa,qb-fb),hi=Math.min(qa+fa,qb+fb),D=mB*rB-mA*rA;
  for(const [k,v] of Object.entries({
    t,phaseRad:th,rA,rB,actualSeparation:rA+rB,tensionN:lo,staticTMin:lo,staticTMax:hi,frictionAN:qa-lo,frictionBN:qb-lo,
    xA:-rA*Math.cos(th),yA:-rA*Math.sin(th),xB:rB*Math.cos(th),yB:rB*Math.sin(th),
    omega1:Math.sqrt(mu*g/rB),omega2:Math.sqrt(fb/D),omega3:Math.sqrt((fa+fb)/D),
    heat:0,diskWork:0,relativeSpeed:0
  }))expectNear(s[k],v,k);
}
async function shot(n){
  const b=await page.screenshot({path:path.join(OUT,n),timeout:11000});
  R.photos[n]={sha:sha(b),size:[b.readUInt32BE(16),b.readUInt32BE(20)]};
}
try{
  for(const [p,blob] of deps)assert.equal(exec('rev-parse','HEAD:'+p),blob,'current model/export dependency: '+p);
  const bytes=fs.readFileSync(FILE);R.html={bytes:bytes.length,sha:sha(bytes)};
  assert.deepEqual(R.html,{bytes:2166401,sha:'d7f90d1d1e51594eed0f08496fa1fa90aaee66e159f3ed008eae0c4076cf5f57'});
  const url=pathToFileURL(FILE).href;
  browser=await launchBrowser();R.browser=browser.version();
  const ctx=await browser.newContext({viewport:{width:1280,height:800},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
  page=await ctx.newPage();page.setDefaultTimeout(10000);
  page.on('pageerror',e=>R.errors.push(e.message));
  page.on('request',e=>{if(e.url().startsWith('file:'))R.loads.push(e.url());});
  await page.route(/^https?:/,r=>{R.outside.push(r.request().url());return r.abort();});
  await page.addInitScript(()=>{
    const v=[];
    document.addEventListener('click',e=>{
      const el=e.target?.closest?.('button'),p=el?.dataset.presetId??el?.textContent?.trim();
      if(['turntable-friction-flip','单步','复位'].includes(p))v.push({kind:'click',key:p,trusted:e.isTrusted});
    },true);
    document.addEventListener('change',e=>{
      const el=e.target, id=el.dataset?.testid;
      if(id==='sf-scope-channel-a'||id==='sf-scope-channel-b')v.push({kind:'change',key:id,value:el.value,trusted:e.isTrusted});
    },true);
    window.__m07DiskFileInputs=v;
  });
  await page.goto(url,{waitUntil:'domcontentloaded'});
  assert.equal(new URL(page.url()).protocol,'file:');
  assert.equal(await page.getByTestId('singlefile-shell').getAttribute('data-model-id'),MODEL);
  const expand=page.getByTestId('sf-toggle-parameters');
  if(await expand.getAttribute('aria-expanded')!=='true')await expand.click();
  const list=page.getByTestId('sf-preset-list');
  R.presetIds=await list.locator('button[data-preset-id]').evaluateAll(bs=>bs.map(b=>b.dataset.presetId));
  assert.deepEqual(R.presetIds,['turntable-friction-flip','turntable-breakout','conical-pendulum-steady','turntable-a-dominant','turntable-balanced','conical-pendulum-rest']);
  R.phase='trusted disk selection';
  await list.locator('button[data-preset-id="'+PRESET+'"]').click();
  const stage=page.getByTestId('sf-canvas'),scope=page.getByTestId('sf-uplot'),readouts=page.getByTestId('sf-turntable-readouts');
  const ca=page.getByTestId('sf-scope-channel-a'),cb=page.getByTestId('sf-scope-channel-b');
  const at=t=>page.waitForFunction(t=>{
    const d=JSON.parse(document.querySelector('[data-testid="sf-canvas"]')?.dataset.turntableRendered||'null');
    return d?.mode==='turntable-dual'&&Math.abs(d.t-t)<1e-10;
  },t);
  await at(0);await settle(page);
  const s0=await read(stage);verifyPhysics(s0,0);R.initial=s0;
  R.beforeBacking=sha(await PIXEL(stage));
  R.channelOptions=await ca.locator('option').evaluateAll(o=>o.map(x=>[x.value,x.textContent?.trim()]));
  assert.deepEqual(R.channelOptions,Object.entries(opt).map(([k,[l,u]])=>[k,l+' ('+u+')']));
  const step=page.getByRole('button',{name:'单步',exact:true}),reset=page.getByRole('button',{name:'复位',exact:true});
  R.phase='exact file-origin paused Step';
  await step.click();await at(1/60);await settle(page);
  const s1=await read(stage);verifyPhysics(s1,1/60);R.stepped=s1;
  R.afterBacking=sha(await PIXEL(stage));assert.notEqual(R.afterBacking,R.beforeBacking);
  expectNear(Number(await page.getByTestId('sf-summary-clock').getAttribute('data-sample-time')),1/60,'summary');
  expectNear(Number(await readouts.getAttribute('data-sample-time')),1/60,'signed readout sample');
  assert.equal((await page.getByTestId('sf-play-pause').textContent())?.trim(),'运行');
  R.readoutText=Object.fromEntries(await Promise.all(['tensionN','frictionAN','frictionBN','actualSeparation'].map(async k=>[k,(await page.getByTestId('sf-turntable-'+k).textContent())?.trim()])));
  assert.deepEqual(R.readoutText,{tensionN:'2.790 N',frictionAN:'-1.056 N',frictionBN:'5.880 N',actualSeparation:'2.100 m'});
  const states=[s0,s1];R.plot=[];
  const graph=async (name,a,b,ss=states)=>{
    await settle(page);
    assert.equal(await ca.inputValue(),a);assert.equal(await cb.inputValue(),b);
    const c=await scope.evaluate(attached);R.plot.push({name,a,b,...c});
    assert.ok(!c.readerMissing,'harness could not observe the attached production uPlot');
    assert.equal(c.realCanvas,true);
    const split=opt[a][1]!==opt[b][1];
    assert.deepEqual(c.axes,split?[['x',2],['y',3],['y2',1]]:[['x',2],['y',3]]);
    assert.deepEqual(c.series.map(x=>x[1]),['x','y',split?'y2':'y']);
    assert.deepEqual(c.rows,[ss.map(s=>s.t),ss.map(s=>s[a]),ss.map(s=>s[b])]);
    expectNear(c.last,ss.at(-1).t,'actual uPlot clock');
    assert.deepEqual(await read(stage),ss.at(-1),'visual controls must not alter the held disk state');
  };
  await graph('default actual N/N','tensionN','frictionAN');
  await shot('friction-disk-file-step.png');
  R.phase='actual independent N and J chart selections';
  await ca.focus();await ca.press('ArrowDown');await graph('A only','frictionAN','frictionAN');
  await ca.press('ArrowUp');await graph('A restored','tensionN','frictionAN');
  await cb.focus();await cb.press('ArrowDown');await graph('B alternate force','tensionN','frictionBN');
  await cb.press('ArrowDown');await graph('real split N/J','tensionN','kineticEnergy');
  await readouts.scrollIntoViewIfNeeded();await settle(page);
  await shot('friction-disk-file-mixed-units-and-signed-readouts.png');
  await cb.focus();await cb.press('ArrowUp');await graph('B returns through force','tensionN','frictionBN');
  await cb.press('ArrowUp');await graph('default restored with history','tensionN','frictionAN');
  R.phase='trusted reset restores stock';
  await reset.click();await at(0);await settle(page);
  const resetState=await read(stage);verifyPhysics(resetState,0);R.reset=resetState;
  await graph('reset preserves first and removes stale second','tensionN','frictionAN',[s0]);
  R.resetBacking=sha(await PIXEL(stage));assert.equal(R.resetBacking,R.beforeBacking);
  R.events=await page.evaluate(()=>window.__m07DiskFileInputs);
  assert.equal(R.events.filter(e=>e.kind==='change'&&e.trusted).length,6);
  assert.ok(R.events.filter(e=>e.kind==='click'&&e.trusted).map(e=>e.key).join('/')===PRESET+'/单步/复位');
  assert.deepEqual(R.errors,[]);assert.deepEqual(R.outside,[]);
  assert.ok(R.loads.length&&R.loads.every(q=>q===url));R.loads=R.loads.map(()=>path.basename(FILE));
  R.status='ACTUAL_M07_FRICTION_DISK_FILE_PASS_NOT_STRICT';
}catch(e){
  R.status='ACTUAL_INCOMPLETE_RETAINED';R.failure=String(e.stack||e);process.exitCode=1;
  if(page)try{R.events=await page.evaluate(()=>window.__m07DiskFileInputs);await shot('friction-disk-file-failure.png');}catch{}
}finally{
  await browser?.close();fs.writeFileSync(path.join(OUT,'report.json'),JSON.stringify(R,null,2)+'\n');console.log(R.status);
}
