import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser} from './visual-audit.mjs';

const MODEL='mech-shm-resonance', ID='zero-angle-equilibrium';
const OUT=path.resolve('artifacts/v4-m11-luna-a-zero-file'),FILE=path.join(OUT,'m11-zero-angle-equilibrium.html');
const git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim();
const sha=b=>createHash('sha256').update(b).digest('hex');
const near=(a,b,tag,e=1e-10)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=e,tag+': '+JSON.stringify({a,b,e}));
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const read=c=>c.evaluate(e=>JSON.parse(e.dataset.shmRendered||'null'));
const backing=async c=>sha(await c.evaluate(e=>e.toDataURL('image/png')));
const deps=[
 ['simulations/mech-shm-resonance/plugin.ts','8699a1797e8151256e9705a87c4dd7202ec06b54'],
 ['simulations/mech-shm-resonance/engine.ts','716bf8e8ee0c98ee42a2ca418c539185c7780699'],
 ['simulations/mech-shm-resonance/presets.ts','a8cd62d11ea7a31cc1c644fda5d01702c74907c4'],
 ['simulations/mech-shm-resonance/diagramGeometry.ts','cb75b424377f7cf6440b1620f64e237634917b69'],
 ['simulations/mech-shm-resonance/bobStudioFit.ts','f22b747612108d5cd10f99d1eeea7f20766768b0'],
 ['apps/singlefile-exporter/src/SingleFileApp.tsx','3a8df5f895209e2e7da85d040cbf241dbacaa0a3'],
 ['apps/singlefile-exporter/export.mjs','95ebdc93b3b0e132f4d81fb29feed30c2842331a'],
 ['pnpm-lock.yaml','6dddf59a57557fb66e040ae4a11099a5794f7b9b']
];
const R={status:'STARTED',phase:'exact source preflight',model:MODEL,preset:ID,source:git('rev-parse','HEAD'),baseline:'68c2f93195fcb504e609f2e543abb6595b34a585',deps,photos:{},errors:[],outside:[],loads:[],states:{},plots:{}};
fs.mkdirSync(OUT,{recursive:true});let b,p;

async function shot(n){
  const q=await p.screenshot({path:path.join(OUT,n),timeout:11000});R.photos[n]={sha:sha(q),size:[q.readUInt32BE(16),q.readUInt32BE(20)]};
}
function attached(el){
  const root=el.querySelector('.uplot'),key=Object.getOwnPropertyNames(el).find(a=>a.startsWith('__reactFiber$'));
  for(let f=el[key],i=0;f&&i<45;f=f.return,i++)for(const p of [f,f.alternate])
    for(let h=p?.memoizedState,j=0;h&&j<380;h=h.next,j++){
      const q=h.memoizedState?.current;
      if(root&&q?.root===root&&typeof q.setData==='function')return {rows:q.data.map(c=>Array.from(c)),axes:q.axes.map(a=>[a.scale,a.side]),
        series:q.series.map(a=>[a.label,a.scale]),count:Number(el.dataset.sampleCount),last:Number(el.dataset.lastSampleT),clock:el.dataset.scopeTimeType};
    }
  return null;
}
function uiEvents(el,t){
  const key=Object.getOwnPropertyNames(el).find(a=>a.startsWith('__reactFiber$'));
  for(let f=el[key],i=0;f&&i<45;f=f.return,i++)for(const p of [f,f.alternate])
    for(let h=p?.memoizedState,j=0;h&&j<380;h=h.next,j++){
      const q=h.memoizedState;
      if(Number.isFinite(q?.t)&&Math.abs(q.t-t)<1e-9&&Number.isFinite(q.observables?.thetaRad)&&Array.isArray(q.events)&&Array.isArray(q.formulas))return q.events;
    }
  return null;
}
function staticZero(s){
  assert.equal(s.mode,'pendulum-compare');
  for(const k of ['initialAngleDeg','dampingGamma','driveAccelAmp','thetaRad','thetaDeg','thetaLinearRad','thetaLinearDeg','omega','kineticEnergy',
    'potentialEnergy','mechanicalEnergy','driveWorkJ','heatLostJ','energyResidual','referenceCircleX','referenceCircleY','referenceCircleRadius','measuredPeriod'])
    assert.ok(s[k]===0,k+' must stay exactly zero, actual '+s[k]);
  near(s.tensionN,9.8,'rod reaction R=mg');near(s.lengthL,1,'physical rod');near(s.w0,Math.sqrt(9.8),'natural frequency, not a measured cycle');
  assert.ok(!Object.hasOwn(s,'upwardZeroCrossingTime'),'stationary zero is not a crossing');
}
function probePixels(c,save){
  const ctx=c.getContext('2d'),img=ctx.getImageData(0,0,c.width,c.height);
  if(save){window.__m11PrevPixels={data:img.data,width:img.width,height:img.height};return null;}
  const was=window.__m11PrevPixels;
  if(!was||was.width!==img.width||was.height!==img.height)return {shapeChanged:true};
  let n=0,l=img.width,r=-1,t=img.height,b=-1;
  for(let i=0;i<img.data.length;i+=4)
    if(img.data[i]!==was.data[i]||img.data[i+1]!==was.data[i+1]||img.data[i+2]!==was.data[i+2]||img.data[i+3]!==was.data[i+3]){
      const j=i/4,x=j%img.width,y=Math.floor(j/img.width);n++;l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);
    }
  return {n,l,r,t,b,shapeChanged:false};
}
try{
  for(const [f,h] of deps)assert.equal(git('rev-parse','HEAD:'+f),h,f+' exact controlled dependency');
  execFileSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',MODEL,'--preset',ID,'--out',FILE],{stdio:'inherit',timeout:120000});
  const data=fs.readFileSync(FILE),url=pathToFileURL(FILE).href;R.html={bytes:data.length,sha:sha(data)};
  b=await launchBrowser();R.browser=b.version();
  const c=await b.newContext({viewport:{width:1280,height:800},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
  p=await c.newPage();p.setDefaultTimeout(10000);
  p.on('pageerror',e=>R.errors.push(e.message));p.on('request',x=>{if(x.url().startsWith('file:'))R.loads.push(x.url());});
  await p.route(/^https?:/,x=>{R.outside.push(x.request().url());return x.abort();});
  await p.addInitScript(()=>{
    const hist={trace:[],input:[]},paths=new WeakMap();
    const p=CanvasRenderingContext2D.prototype,old={};
    for(const k of ['beginPath','arc','roundRect','fill','stroke','fillText'])old[k]=p[k];
    const live=c=>c.canvas.dataset.testid==='sf-canvas';
    p.beginPath=function(){if(live(this))paths.delete(this);return old.beginPath.call(this);};
    p.arc=function(x,y,r,...a){
      if(live(this)){const M=this.getTransform(),q=M.transformPoint({x,y});paths.set(this,{kind:'arc',x:q.x,y:q.y,r:r*Math.hypot(M.a,M.b),local:r});}
      return old.arc.call(this,x,y,r,...a);
    };
    p.roundRect=function(x,y,w,h,...a){
      if(live(this)&&w===238&&h===184){
        const M=this.getTransform(),u=M.transformPoint({x,y}),v=M.transformPoint({x:x+w,y:y+h});
        hist.trace.push({kind:'card',l:u.x,t:u.y,r:v.x,b:v.y,scale:Math.hypot(M.a,M.b)});
      }
      return old.roundRect.call(this,x,y,w,h,...a);
    };
    for(const op of ['fill','stroke'])p[op]=function(...args){
      if(live(this)){
        const a=paths.get(this),color=op==='fill'?this.fillStyle:this.strokeStyle;
        if(a&&['#4ade80','#166534','#38bdf8','#0369a1','#f472b6','#be185d'].includes(color))hist.trace.push({...a,op,color});
      }
      return old[op].call(this,...args);
    };
    p.fillText=function(s,x,y,...args){
      if(live(this)&&/^(线性参考圆|A = |X = Lθlin|理想刚性杆)/.test(String(s))){
        const m=this.getTransform(),q=m.transformPoint({x,y}),scale=Math.hypot(m.a,m.b),metric=this.measureText(s),font=Number(this.font.match(/([0-9.]+)px/)?.[1]);
        hist.trace.push({kind:'text',s:String(s),x:q.x,y:q.y,font,scale,cssSize:font*scale,cssInkWidth:metric.width*scale});
      }
      return old.fillText.call(this,s,x,y,...args);
    };
    document.addEventListener('click',e=>{
      const x=e.target.closest?.('button'),k=x?.dataset.presetId??x?.textContent?.trim();
      if(['zero-angle-equilibrium','单步','运行','暂停','复位'].includes(k))hist.input.push(['click',k,null,e.isTrusted]);
    },true);
    document.addEventListener('change',e=>{
      const x=e.target,k=x.dataset?.testid;
      if(k==='sf-param-initialAngleDeg'||k==='sf-layer-referenceCircle'||k==='sf-layer-resonanceCurve')
        hist.input.push(['change',k,x.type==='checkbox'?x.checked:x.value,e.isTrusted]);
    },true);
    window.__m11zeroNative=hist;
  });
  const clear=()=>p.evaluate(()=>{window.__m11zeroNative.trace.length=0;});
  const trace=()=>p.evaluate(()=>window.__m11zeroNative.trace);
  const green=q=>q.color==='#4ade80'||q.color==='#166534';
  const t=id=>p.getByTestId(id);
  await p.goto(url,{waitUntil:'domcontentloaded'});assert.equal(new URL(p.url()).protocol,'file:');
  const shell=t('singlefile-shell'),stage=t('sf-canvas'),readouts=t('sf-shm-readouts'),chart=t('sf-uplot');
  assert.equal(await shell.getAttribute('data-model-id'),MODEL);
  if(await t('sf-toggle-parameters').getAttribute('aria-expanded')!=='true')await t('sf-toggle-parameters').click();
  const preset=t('sf-preset-list').locator('button[data-preset-id="'+ID+'"]'),slider=t('sf-param-initialAngleDeg'),layer=t('sf-layer-referenceCircle');
  const play=t('sf-play-pause'),step=p.getByRole('button',{name:'单步',exact:true}),reset=p.getByRole('button',{name:'复位',exact:true});
  async function settleAt(tT){
    await p.waitForFunction(t=>{
      const a=JSON.parse(document.querySelector('[data-testid="sf-canvas"]')?.dataset.shmRendered||'null');
      return a?.mode==='pendulum-compare'&&Math.abs(t-a.t)<1e-10&&Math.abs(t-Number(document.querySelector('[data-testid="sf-summary-clock"]')?.dataset.sampleTime))<1e-10;
    },tT);
    await settle(p);return read(stage);
  }
  async function graph(tag,s){
    await settle(p);const q=await chart.evaluate(attached);R.plots[tag]=q;
    assert.ok(q,'read actual attached uPlot');near(q.last,s.t,'actual trailing uPlot time');
    assert.equal(q.clock,'elapsed');
    assert.equal(q.rows[0].length,q.count);assert.equal(q.rows[1].length,q.count);assert.equal(q.rows[2].length,q.count);
    assert.ok(q.rows[0].every((t,i)=>i===0||t>q.rows[0][i-1]));
    near(q.rows[0].at(-1),s.t,'plot physical clock');
    near(q.rows[1].at(-1),s.thetaRad,'actual angle in rad');near(q.rows[2].at(-1),s.thetaLinearRad,'actual linear reference in rad');
    return q;
  }
  async function ui(tag,s){
    R.states[tag]=s;
    const heading=await readouts.getAttribute('data-sample-time');near(Number(heading),s.t,'actual measured readout time');
    near(Number(await t('sf-summary-clock').getAttribute('data-sample-time')),s.t,'actual title clock');
    for(const [k,unit] of [['thetaDeg','°'],['thetaLinearDeg','°'],['omega','rad/s'],['tensionN','N'],['mechanicalEnergy','J']]){
      const v=(await t('sf-shm-'+k).textContent())?.trim();
      assert.equal(v,s[k].toFixed(3)+' '+unit,k+' visible readout');
    }
    assert.equal(await t('sf-shm-measuredPeriod').count(),0,'a putative measured oscillation must not appear');
  }
  R.phase='stock zero selected and actual spin-up of sample clock only';
  await clear();await preset.click();const s0=await settleAt(0);staticZero(s0);await ui('initial exact equilibrium',s0);
  R.beforeBacking=await backing(stage);
  assert.equal(await slider.getAttribute('min'),'0');assert.equal(await slider.getAttribute('step'),'1');assert.equal(await slider.inputValue(),'0');
  assert.equal((await graph('initial',s0)).count,1);
  await play.click();
  await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid="sf-canvas"]')?.dataset.shmRendered||'null')?.t>=.20);
  await play.click();await settle(p);const paused=await read(stage);staticZero(paused);
  assert.ok(paused.t>=.20);await ui('actual Pause after positive time',paused);
  assert.equal(await backing(stage),R.beforeBacking,'physical image including degenerate card must remain stationary despite actual clock advancing');
  const freeze=await graph('native positive-time Pause',paused);assert.ok(freeze.count>=4);
  assert.ok(freeze.rows[1].every(x=>x===0)&&freeze.rows[2].every(x=>x===0));
  await p.evaluate(async()=>{for(let i=0;i<8;i++)await new Promise(requestAnimationFrame);});
  assert.deepEqual(await read(stage),paused);
  await step.click();const s1=await settleAt(paused.t+1/60);staticZero(s1);
  await ui('one exact Step from pause',s1);assert.equal((await graph('true Step',s1)).count,freeze.count+1);
  assert.equal(await backing(stage),R.beforeBacking);
  R.events=await shell.evaluate(uiEvents,s1.t);assert.deepEqual(R.events,[],'a stationary exact zero must not create a fictitious event');
  const old=await trace();R.zeroPaint={points:old.filter(x=>x.kind==='arc'&&green(x)).slice(-6),
    texts:old.filter(x=>x.kind==='text').slice(-4),card:old.filter(x=>x.kind==='card').at(-1)};
  assert.ok(R.zeroPaint.points.some(q=>q.op==='fill'&&q.local===4)&&R.zeroPaint.points.every(q=>q.op==='fill'&&q.local===4));
  assert.ok(R.zeroPaint.texts.some(c=>c.s==='A = 0.000 m'));
  await readouts.scrollIntoViewIfNeeded();await shot('m11-zero-paused-native.png');
  R.phase='actual layer toggle independently removes only degenerate reference card';
  await stage.evaluate(probePixels,true);
  await clear();await layer.uncheck();await settle(p);
  assert.deepEqual(await read(stage),s1);const without=await trace();
  assert.ok(!without.some(x=>x.kind==='card'||green(x)));
  R.cardDiff=await stage.evaluate(probePixels,false);
  assert.ok(!R.cardDiff.shapeChanged&&R.cardDiff.n>200);
  const rc=R.zeroPaint.card;assert.ok(rc&&R.cardDiff.l>=rc.l-3&&R.cardDiff.r<=rc.r+3&&R.cardDiff.t>=rc.t-3&&R.cardDiff.b<=rc.b+3);
  await shot('m11-zero-reference-off-native.png');
  await clear();await layer.check();await settle(p);assert.equal(await backing(stage),R.beforeBacking);
  assert.deepEqual(await read(stage),s1);assert.deepEqual((await graph('restore card same history',s1)).rows,R.plots['true Step'].rows);
  R.phase='real minimum angle perturbation uses the existing slider, then optical contrast';
  await clear();await slider.press('ArrowRight');await settle(p);
  const v0=await read(stage);near(v0.initialAngleDeg,1,'true slider changed one degree');near(v0.thetaDeg,1,'stock one-degree release');
  near(v0.t,0,'slider reinitializes');near(v0.omega,0,'release from rest');near(v0.referenceCircleRadius,Math.PI/180,'real amplitude');
  assert.equal(await slider.inputValue(),'1');assert.notEqual(await backing(stage),R.beforeBacking);
  R.rangeReadback=(await slider.locator('..').locator('span.font-mono').textContent())?.trim();assert.equal(R.rangeReadback,'1 °');
  await clear();await step.click();const v1=await settleAt(1/60);
  await ui('small perturbation after measured Step',v1);
  near(v1.thetaLinearRad,Math.PI/180*Math.cos(Math.sqrt(9.8)*v1.t),'independent linear comparison',1e-10);
  near(v1.thetaRad,v1.thetaLinearRad,'small perturbation nonlinear/linear angle agreement over one step',2e-8);
  assert.ok(v1.omega<0&&v1.thetaRad<v0.thetaRad&&v1.mechanicalEnergy>0);
  assert.equal((await graph('perturbed actual rad/rad',v1)).count,2);
  const now=await trace();R.perturbedCard={green:now.filter(x=>x.kind==='arc'&&green(x)),texts:now.filter(x=>x.kind==='text')};
  assert.ok(R.perturbedCard.green.some(q=>q.op==='stroke'&&q.local===48),'real normalized ring returns only after positive-angle input');
  await readouts.scrollIntoViewIfNeeded();await shot('m11-actual-one-degree-reference-native.png');
  R.phase='trusted Reset then original zero preset restore';
  await reset.click();await settle(p);const low=await read(stage);assert.deepEqual(low,v0);
  await preset.click();const restored=await settleAt(0);staticZero(restored);
  assert.equal(await backing(stage),R.beforeBacking);assert.deepEqual(restored,s0);
  assert.equal((await graph('restore exact equilibrium one sample',restored)).count,1);
  R.inputs=await p.evaluate(()=>window.__m11zeroNative.input);
  assert.ok(R.inputs.every(x=>x[3]===true));
  assert.deepEqual(R.inputs.filter(x=>x[0]==='click').map(x=>x[1]),[ID,'运行','暂停','单步','单步','复位',ID]);
  assert.deepEqual(R.inputs.filter(x=>x[0]==='change').map(x=>[x[1],x[2]]),[['sf-layer-referenceCircle',false],['sf-layer-referenceCircle',true],['sf-param-initialAngleDeg','1']]);
  assert.deepEqual(R.errors,[]);assert.deepEqual(R.outside,[]);assert.ok(R.loads.length&&R.loads.every(x=>x===url));R.loads=R.loads.map(()=>path.basename(FILE));
  R.status='ACTUAL_ZERO_FILE_PHYSICAL_CLOCK_CONTROLS_PASS_NATIVE_READABILITY_REVIEW';
}catch(e){
  R.status='ACTUAL_INCOMPLETE_RETAINED';R.failure=String(e.stack||e);process.exitCode=1;
  if(p)try{R.inputs=await p.evaluate(()=>window.__m11zeroNative?.input);await shot('m11-zero-first-failure.png');}catch{}
}finally{
  fs.writeFileSync(path.join(OUT,'report.json'),JSON.stringify(R,null,2)+'\n');console.log(R.status,R.failure??'');await b?.close();
}
