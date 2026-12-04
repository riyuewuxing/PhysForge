import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { launchBrowser } from './visual-audit.mjs';

const MODEL='mech-conical-turntable', PRESET='turntable-breakout';
const FILE=path.resolve('artifacts/m07-sealed-file/dot-m07-rest-offline/mech-conical-turntable-conical-pendulum-rest.html');
const OUT=path.resolve('artifacts/v4-m07-luna-a-breakout-file');
const hash=b=>createHash('sha256').update(b).digest('hex');
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
const near=(a,b,what,tol=1e-9)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=tol,what+': '+JSON.stringify({a,b,tol}));
const tick=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const read=e=>e.evaluate(c=>JSON.parse(c.dataset.turntableRendered||'null'));
const backing=async e=>hash(await e.evaluate(c=>c.toDataURL('image/png')));
const deps=[
  ['simulations/mech-conical-turntable/plugin.ts','c47114d3b7ac718e9ffd9911628220cd3f365fab'],
  ['simulations/mech-conical-turntable/engine.ts','ad3ee9ea7f677aa238abfbea9b375034755ae83f'],
  ['simulations/mech-conical-turntable/diagram.ts','9e14146824288b448dad51894c5f5b000b2b47ba'],
  ['simulations/mech-conical-turntable/presets.ts','b36fb867aca047ac2641040b9cf430d0a16a912d'],
  ['apps/singlefile-exporter/src/SingleFileApp.tsx','1b9f5c11ffc577c31988890e084d7f470f07a321'],
  ['apps/singlefile-exporter/export.mjs','95ebdc93b3b0e132f4d81fb29feed30c2842331a'],
  ['pnpm-lock.yaml','6dddf59a57557fb66e040ae4a11099a5794f7b9b']
];

const R={status:'STARTED',phase:'sealed file preflight',model:MODEL,preset:PRESET,source:git('rev-parse','HEAD'),deps,
  equivalentProductSource:'00f713eba6f4dffda6f00edb4c61a6280c9ebe5e',
  archivedFileSource:'6ba76fd6a61e3221c1788d75b3cf65ec532df60f',archive:15877911333,run:47401334677,
  archiveSha:'8c5263306ce5e01275cf43abbfc0be3144661cbecb76b61d3d453cf7680e27a1',
  independentStockEdge:{t:1.03331744326271,otherRadius:2.5757195066690546,heat:25.779116693071362,work:31.11955606419061},
  photos:{},graphs:[],errors:[],outside:[],loads:[]};
const channels={
  tensionN:['绳张力 T','N'],frictionAN:['A 向内摩擦分量 fA','N'],frictionBN:['B 向内摩擦分量 fB','N'],
  kineticEnergy:['地面系总动能','J'],heat:['摩擦热 Q','J'],diskWork:['盘面做功 W','J']
};
const theta=Math.sqrt((.3*9.8*3)/2.4);
const K0=.5*(.6**2+2*1.5**2)*3.2**2;
fs.mkdirSync(OUT,{recursive:true});let browser,page;
async function shot(name){
  const bytes=await page.screenshot({path:path.join(OUT,name),timeout:11000});
  R.photos[name]={sha:hash(bytes),size:[bytes.readUInt32BE(16),bytes.readUInt32BE(20)]};
}

function getPlot(el,withPixels){
  const root=el.querySelector('.uplot');
  const key=Object.getOwnPropertyNames(el).find(a=>a.startsWith('__reactFiber$'));
  for(let p=el[key],i=0;p&&i<45;p=p.return,i++)for(const f of [p,p.alternate])
    for(let h=f?.memoizedState,j=0;h&&j<380;h=h.next,j++){
      const u=h.memoizedState?.current;
      if(!root||u?.root!==root||typeof u.setData!=='function')continue;
      const pixels=[];
      if(withPixels){
        // Direct uPlot backing pixels, no DOM composite or test painting.
        const {left,top,width,height}=u.bbox;
        const raster=u.ctx.getImageData(left,top,width,height);
        const coords=u.data[0].map((t,j)=>[u.valToPos(t,'x',true),u.valToPos(u.data[1][j],'y',true),u.valToPos(u.data[2][j],'y',true)]);
        for(let j=Math.floor(coords.length*.35);j<Math.floor(coords.length*.90);j++){
          const [x,a,b]=coords[j];
          const at=(y,rgb)=>{
            const ix=Math.round(x-left),iy=Math.round(y-top);
            let exact=0;
            for(let k=Math.max(0,iy-3);k<=Math.min(raster.height-1,iy+3);k++)
              for(let l=Math.max(0,ix-3);l<=Math.min(raster.width-1,ix+3);l++){
                const n=(k*raster.width+l)*4;
                if(raster.data[n]===rgb[0]&&raster.data[n+1]===rgb[1]&&raster.data[n+2]===rgb[2]&&raster.data[n+3]===255)exact++;
              }
            return exact;
          };
          pixels.push({t:u.data[0][j],x,a,b,workViolet:at(a,[167,139,250]),heatAmber:at(b,[251,191,36])});
        }
      }
      return {rows:u.data.map(x=>Array.from(x)), count:Number(el.dataset.sampleCount),last:Number(el.dataset.lastSampleT),
        axes:u.axes.map(x=>[x.scale,x.side]),series:u.series.map(x=>[x.label,x.scale]),
        clockType:el.dataset.scopeTimeType,unitsType:el.dataset.scopeUnits,realCanvas:!!root.querySelector('canvas'),pixels};
    }
  return {readerMissing:true,hasRoot:!!root,last:Number(el.dataset.lastSampleT)};
}
function getSummaryEvents(el,t){
  // The standalone view shows a phase/status heading, not a named event list.
  // This read only identifies events in that same app instance's actual React summary state.
  const key=Object.getOwnPropertyNames(el).find(a=>a.startsWith('__reactFiber$'));
  for(let p=el[key],i=0;p&&i<35;p=p.return,i++)for(const f of [p,p.alternate])
    for(let h=f?.memoizedState,j=0;h&&j<380;h=h.next,j++){
      const q=h.memoizedState;
      if(q?.t===t&&q.observables?.slippingOut===1&&Number.isFinite(q.observables.actualSeparation)&&Array.isArray(q.events)&&Array.isArray(q.formulas))
        return q.events;
    }
  return null;
}

function physics(s,terminal){
  const w=3.2,L=2.1,mu=.3,g=9.8,th=w*s.t;
  assert.equal(s.mode,'turntable-dual');assert.equal(s.slippingOut,1);assert.equal(s.terminal,terminal);
  const t=s.t;
  for(const [k,v] of Object.entries({
    ropeLength:L,actualSeparation:L,rA:Math.hypot(s.xA,s.yA),rB:Math.hypot(s.xB,s.yB),
    frictionAMagnitude:mu*g,frictionBMagnitude:2*mu*g,tensionN:(2/3)*L*w*w,
    staticTMin:24.84,staticTMax:9.084,omega1:1.4,omega2:Math.sqrt(5.88/2.4),omega3:theta,phaseRad:th,
    kineticEnergy:(s.vxA*s.vxA+s.vyA*s.vyA)/2+s.vxB*s.vxB+s.vyB*s.vyB
  }))near(s[k],v,k);
  assert.ok(s.staticTMin>s.staticTMax&&w>s.omega3);
  near(s.xB-s.xA,L*Math.cos(th),'fixed rope rotated projection x');
  near(s.yB-s.yA,L*Math.sin(th),'fixed rope rotated projection y');
  near(s.vxB-s.vxA,-w*L*Math.sin(th),'relative endpoint velocity x');
  near(s.vyB-s.vyA,w*L*Math.cos(th),'relative endpoint velocity y');
  const U=[s.vxA+w*s.yA,s.vyA-w*s.xA];
  near(s.vxB+w*s.yB,U[0],'two bodies same surface slip velocity x');
  near(s.vyB-w*s.xB,U[1],'two bodies same surface slip velocity y');
  near(s.relativeSpeed,Math.hypot(...U),'u_A=|v_A−ω×r_A|');
  const n=t?U.map(v=>v/s.relativeSpeed):[1,0];
  near(s.frictionAN,mu*g*(s.xA*n[0]+s.yA*n[1])/s.rA,'Coulomb signed inward component A');
  near(s.frictionBN,2*mu*g*(s.xB*n[0]+s.yB*n[1])/s.rB,'Coulomb signed inward component B');
  near(s.kineticEnergy-K0,s.diskWork-s.heat,'ΔK=W−Q',3e-8);
  near(s.energyResidual,0,'rendered energy residual',3e-8);
  assert.ok(s.heat>=0&&s.rA<=2.6+1e-9&&s.rB<=2.6+1e-9);
}

try{
  for(const [p,blob] of deps)assert.equal(git('rev-parse','HEAD:'+p),blob,'same archived render/physics/export dependency: '+p);
  const file=fs.readFileSync(FILE);R.html={bytes:file.length,sha:hash(file)};
  assert.deepEqual(R.html,{bytes:2166401,sha:'d7f90d1d1e51594eed0f08496fa1fa90aaee66e159f3ed008eae0c4076cf5f57'});
  const url=pathToFileURL(FILE).href;
  browser=await launchBrowser();R.browser=browser.version();
  const ctx=await browser.newContext({viewport:{width:1280,height:800},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
  page=await ctx.newPage();page.setDefaultTimeout(10000);
  page.on('pageerror',e=>R.errors.push(e.message));
  page.on('request',e=>{if(e.url().startsWith('file:'))R.loads.push(e.url());});
  await page.route(/^https?:/,route=>{R.outside.push(route.request().url());return route.abort();});
  await page.addInitScript(()=>{
    const log=[];
    document.addEventListener('click',e=>{
      const x=e.target?.closest?.('button'),k=x?.dataset.presetId??x?.textContent?.trim();
      if(['turntable-breakout','单步','运行','复位'].includes(k))log.push({kind:'click',k,trusted:e.isTrusted});
    },true);
    document.addEventListener('change',e=>{
      const x=e.target,k=x.dataset?.testid;
      if(k==='sf-scope-channel-a'||k==='sf-scope-channel-b')log.push({kind:'change',k,v:x.value,trusted:e.isTrusted});
    },true);
    window.__m07BreakoutTrusted=log;
  });
  await page.goto(url,{waitUntil:'domcontentloaded'});assert.equal(new URL(page.url()).protocol,'file:');
  const shell=page.getByTestId('singlefile-shell'),fold=page.getByTestId('sf-toggle-parameters');
  assert.equal(await shell.getAttribute('data-model-id'),MODEL);
  if(await fold.getAttribute('aria-expanded')!=='true')await fold.click();
  const selected=page.getByTestId('sf-preset-list').locator('button[data-preset-id="'+PRESET+'"]');
  R.phase='trusted stock breakout selection, t0 infeasible static interval';
  await selected.click();
  const stage=page.getByTestId('sf-canvas'),scope=page.getByTestId('sf-uplot'),readouts=page.getByTestId('sf-turntable-readouts');
  const ca=page.getByTestId('sf-scope-channel-a'),cb=page.getByTestId('sf-scope-channel-b');
  const step=page.getByRole('button',{name:'单步',exact:true}),play=page.getByTestId('sf-play-pause'),reset=page.getByRole('button',{name:'复位',exact:true});
  const wait=expect=>page.waitForFunction(({t,terminal})=>{
    const s=JSON.parse(document.querySelector('[data-testid="sf-canvas"]')?.dataset.turntableRendered||'null');
    const clock=Number(document.querySelector('[data-testid="sf-summary-clock"]')?.dataset.sampleTime);
    return s?.mode==='turntable-dual'&&s.slippingOut===1&&s.terminal===terminal&&Math.abs(s.t-clock)<1e-10&&(t===null||Math.abs(t-s.t)<1e-10);
  },expect);
  async function clocks(s,expectedHeading){
    near(Number(await readouts.getAttribute('data-sample-time')),s.t,'readout time');
    near(Number(await page.getByTestId('sf-summary-clock').getAttribute('data-sample-time')),s.t,'visible clock time');
    assert.equal((await readouts.locator(':scope > div').first().textContent())?.trim(),expectedHeading);
    assert.equal((await play.textContent())?.trim(),'运行','must be paused/launched only by trusted Play');
  }
  async function graph(tag,a,b,s,first,pixels=false){
    await tick(page);
    assert.equal(await ca.inputValue(),a);assert.equal(await cb.inputValue(),b);
    const c=await scope.evaluate(getPlot,pixels);R.graphs.push({tag,a,b,...c});
    assert.ok(c.realCanvas&&!c.readerMissing,'attached chart reader is from actual app uPlot');
    const split=channels[a][1]!==channels[b][1];
    assert.equal(c.clockType,'elapsed');assert.equal(c.unitsType,split?'separate':'shared');
    assert.deepEqual(c.axes,split?[['x',2],['y',3],['y2',1]]:[['x',2],['y',3]]);
    assert.deepEqual(c.series.slice(1),[[channels[a][0],'y'],[channels[b][0],split?'y2':'y']]);
    assert.equal(c.rows.length,3);assert.ok(c.rows.every(q=>q.length===c.count));
    assert.ok(c.rows[0].every((t,i)=>Number.isFinite(t)&&(i===0||t>c.rows[0][i-1])));
    near(c.rows[0][0],first.t,'first plotted time');near(c.last,s.t,'actual plot terminal/debounced clock');near(c.rows[0].at(-1),s.t,'true trailing plotted time');
    near(c.rows[1][0],first[a],'A first plotted value');near(c.rows[2][0],first[b],'B first plotted value');
    near(c.rows[1].at(-1),s[a],'A trailing plotted value');near(c.rows[2].at(-1),s[b],'B trailing plotted value');
    assert.deepEqual(await read(stage),s,'chart choices must not advance or change the held physical state');
    return c;
  }
  await wait({t:0,terminal:0});await tick(page);
  const s0=R.initial=await read(stage);physics(s0,0);
  for(const [k,v] of Object.entries({t:0,rA:.6,rB:1.5,xA:-.6,yA:0,xB:1.5,yB:0,relativeSpeed:0,heat:0,diskWork:0}))near(s0[k],v,k);
  await clocks(s0,'二维滑移 · 库仑动摩擦');
  R.backing0=await backing(stage);
  R.options=await ca.locator('option').evaluateAll(o=>o.map(x=>[x.value,x.textContent?.trim()]));
  assert.deepEqual(R.options,Object.entries(channels).map(([k,[l,u]])=>[k,l+' ('+u+')']));
  R.phase='trusted exact 1/60 s Step captures nonzero kinetic release';
  await step.click();await wait({t:1/60,terminal:0});await tick(page);
  const s1=R.afterStep=await read(stage);physics(s1,0);
  const accelLimit=3.2**2*.8-.3*9.8;
  R.releaseSlope={atLimit:accelLimit,mean:s1.relativeSpeed/s1.t};
  near(R.releaseSlope.mean,accelLimit,'first Step approaches independent outward incipient acceleration',.02);
  assert.ok(s1.heat>0&&s1.diskWork>0);
  assert.notEqual(await backing(stage),R.backing0);
  await clocks(s1,'二维滑移 · 库仑动摩擦');
  assert.equal((await graph('actual paused Step','tensionN','frictionAN',s1,s0)).count,2);
  await readouts.scrollIntoViewIfNeeded();
  await shot('breakout-file-release-after-step.png');
  R.eventsAfterRelease=await shell.evaluate(getSummaryEvents,s1.t);
  assert.ok(R.eventsAfterRelease,'app-summary observer could not locate native release events');
  assert.deepEqual(R.eventsAfterRelease.map(e=>e.id),['static-loss-0']);
  near(R.eventsAfterRelease[0].time,0,'release event at t=0 before it is consumed by first Step');
  assert.equal(R.eventsAfterRelease[0].label,'初始共转静摩擦不可行 · 二维滑移开始');
  near(R.eventsAfterRelease[0].metrics.tensionMin,24.84,'event initial T lower');
  near(R.eventsAfterRelease[0].metrics.tensionMax,9.084,'event initial T upper');
  R.phase='real Play auto-pauses at A contact edge, not after it';
  await play.click();await wait({t:null,terminal:1});await tick(page);
  const end=R.terminal=await read(stage);physics(end,1);
  near(end.t,R.independentStockEdge.t,'same physical edge as independent SciPy',2e-8);
  near(end.rA,2.6,'A reaches fixed disk edge',1e-8);
  near(end.rB,R.independentStockEdge.otherRadius,'B still on disk',2e-7);assert.ok(end.rB<2.6);
  near(end.heat,R.independentStockEdge.heat,'independent terminal heat',2e-6);
  near(end.diskWork,R.independentStockEdge.work,'independent terminal plate work',2e-6);
  await clocks(end,'接触模型已到边界');
  const display=Object.fromEntries(await Promise.all(['tensionN','staticTMin','staticTMax','actualSeparation','kineticEnergy','heat','diskWork'].map(async k=>[k,(await page.getByTestId('sf-turntable-'+k).textContent())?.trim()])));
  R.terminalReadouts=display;
  assert.deepEqual(display,{tensionN:'14.336 N',staticTMin:'24.840 N',staticTMax:'9.084 N',actualSeparation:'2.100 m',kineticEnergy:'30.224 J',heat:'25.779 J',diskWork:'31.120 J'});
  await readouts.scrollIntoViewIfNeeded();
  await shot('breakout-file-terminal-native.png');
  R.edgeEvents=await shell.evaluate(getSummaryEvents,end.t);
  assert.ok(R.edgeEvents,'app-summary observer could not locate native edge event');
  assert.equal(R.edgeEvents.length,2);assert.equal(R.edgeEvents[0].id,'static-loss-0');
  const e=R.edgeEvents[1];
  assert.ok(e.id.startsWith('edge-a-'));assert.equal(e.label,'到达圆盘边缘 · 接触模型结束');
  near(e.time,end.t,'exact event time agrees with displayed frame');
  near(e.position.x,end.xA,'edge event location A x');near(e.position.y,end.yA,'edge event location A y');
  near(e.metrics.ropeLength,2.1,'edge event rope length');near(e.metrics.tensionN,14.336,'edge event tension nonzero');
  assert.ok(e.metrics.bracketWidth>0&&e.metrics.bracketWidth<=1.0001e-10,'edge event independently bracketed to registered tolerance');
  const g0=await graph('terminal sample committed before automatic pause','tensionN','frictionAN',end,s0);
  assert.ok(g0.count>=60&&g0.count<=65);near(g0.rows[0][1],1/60,'first Step retained');
  R.maxPlotGap=Math.max(...g0.rows[0].slice(1).map((t,i)=>t-g0.rows[0][i]));assert.ok(R.maxPlotGap<=1/60+1e-10);
  R.terminalBacking=await backing(stage);
  R.phase='no extra samples/physics after actual terminal Step';
  await step.click();await tick(page);
  await clocks(end,'接触模型已到边界');
  assert.deepEqual((await graph('terminal Step no-op','tensionN','frictionAN',end,s0)).rows,g0.rows);
  assert.equal(await backing(stage),R.terminalBacking);
  assert.deepEqual(await shell.evaluate(getSummaryEvents,end.t),R.edgeEvents);
  R.phase='independent W and Q native selections at same halted history';
  await ca.focus();await ca.press('End');
  const split=await graph('change A only to disk work: J/N real distinct axes','diskWork','frictionAN',end,s0);
  assert.deepEqual(split.rows[0],g0.rows[0]);assert.deepEqual(split.rows[2],g0.rows[2]);
  await cb.focus();await cb.press('End');await cb.press('ArrowUp');
  const energy=await graph('change B only to heat: W and Q share a J axis','diskWork','heat',end,s0,true);
  assert.deepEqual(energy.rows[0],g0.rows[0]);assert.deepEqual(energy.rows[1],split.rows[1]);
  assert.ok(energy.rows[2].every((q,i)=>i===0||q>=energy.rows[2][i-1]));
  R.trueSeparatedEnergyColumns=energy.pixels.filter(p=>Math.abs(p.a-p.b)>7&&p.workViolet>0&&p.heatAmber>0).length;
  await shot('breakout-file-terminal-distinct-work-heat.png');
  assert.ok(R.trueSeparatedEnergyColumns>=8,'both actual W/Q curves must be independently colored and separated in at least eight sampled native columns');
  await ca.focus();await ca.press('Home');
  const tq=await graph('restore A only, N/J tension/heat distinct from held T/K pair','tensionN','heat',end,s0);
  assert.deepEqual(tq.rows[0],g0.rows[0]);assert.deepEqual(tq.rows[1],g0.rows[1]);assert.deepEqual(tq.rows[2],energy.rows[2]);
  await cb.focus();await cb.press('Home');await cb.press('ArrowDown');
  assert.deepEqual((await graph('restore B, exact original chart history','tensionN','frictionAN',end,s0)).rows,g0.rows);
  assert.equal(await backing(stage),R.terminalBacking);
  R.phase='trusted Reset clears terminal state, history and events';
  await reset.click();await wait({t:0,terminal:0});await tick(page);
  const sR=R.reset=await read(stage);physics(sR,0);assert.deepEqual(sR,s0);
  await clocks(sR,'二维滑移 · 库仑动摩擦');
  assert.equal((await graph('reset has single t0 sample','tensionN','frictionAN',sR,s0)).count,1);
  assert.deepEqual(await shell.evaluate(getSummaryEvents,0),[]);
  assert.equal(await backing(stage),R.backing0);
  R.inputs=await page.evaluate(()=>window.__m07BreakoutTrusted);
  assert.deepEqual(R.inputs.filter(e=>e.kind==='click').map(e=>[e.k,e.trusted]),[[PRESET,true],['单步',true],['运行',true],['单步',true],['复位',true]]);
  assert.deepEqual(R.inputs.filter(e=>e.kind==='change').map(e=>[e.k.at(-1),e.v,e.trusted]),[
    ['a','diskWork',true],['b','diskWork',true],['b','heat',true],['a','tensionN',true],['b','tensionN',true],['b','frictionAN',true]
  ]);
  assert.deepEqual(R.errors,[]);assert.deepEqual(R.outside,[]);assert.ok(R.loads.length&&R.loads.every(q=>q===url));
  R.loads=R.loads.map(()=>path.basename(FILE));
  R.status='ACTUAL_STOCK_BREAKOUT_FILE_RELEASE_EDGE_PASS_NOT_STRICT';
}catch(e){
  R.status='ACTUAL_INCOMPLETE_RETAINED';R.failure=String(e.stack||e);process.exitCode=1;
  if(page)try{R.inputs=await page.evaluate(()=>window.__m07BreakoutTrusted);await shot('breakout-file-first-failure.png');}catch{}
}finally{
  await browser?.close();fs.writeFileSync(path.join(OUT,'report.json'),JSON.stringify(R,null,2)+'\n');console.log(R.status,R.failure??'');
}
