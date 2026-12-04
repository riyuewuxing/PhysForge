import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { launchBrowser } from './visual-audit.mjs';

const ID='turntable-a-dominant', MODEL='mech-conical-turntable';
const FILE=path.resolve('artifacts/m07-sealed-file/dot-m07-rest-offline/mech-conical-turntable-conical-pendulum-rest.html');
const OUT=path.resolve('artifacts/v4-m07-luna-a-a-dominant-file');
const sha=b=>createHash('sha256').update(b).digest('hex');
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
const near=(a,b,what,tol=1e-9)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=tol,what+': '+JSON.stringify({a,b,tol}));
const tick=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const bbox=e=>e.evaluate(c=>JSON.parse(c.dataset.turntableViewport||'null'));
const read=e=>e.evaluate(c=>JSON.parse(c.dataset.turntableRendered||'null'));
const back=async e=>sha(await e.evaluate(c=>c.toDataURL('image/png')));
const deps=[
  ['simulations/mech-conical-turntable/plugin.ts','c47114d3b7ac718e9ffd9911628220cd3f365fab'],
  ['simulations/mech-conical-turntable/engine.ts','ad3ee9ea7f677aa238abfbea9b375034755ae83f'],
  ['simulations/mech-conical-turntable/diagram.ts','9e14146824288b448dad51894c5f5b000b2b47ba'],
  ['simulations/mech-conical-turntable/presets.ts','b36fb867aca047ac2641040b9cf430d0a16a912d'],
  ['apps/singlefile-exporter/src/SingleFileApp.tsx','1b9f5c11ffc577c31988890e084d7f470f07a321'],
  ['apps/singlefile-exporter/export.mjs','95ebdc93b3b0e132f4d81fb29feed30c2842331a'],
  ['pnpm-lock.yaml','6dddf59a57557fb66e040ae4a11099a5794f7b9b']
];


const R={status:'STARTED',phase:'same sealed file',source:git('rev-parse','HEAD'),model:MODEL,preset:ID,deps,
  equivalentProductSource:'640c5e02a4be5666b09bfbfaa9cf3ac9b86d384c',archivedFileSource:'6ba76fd6a61e3221c1788d75b3cf65ec532df60f',
  archive:15877911333,archiveRun:47401334677,archiveSha:'8c5263306ce5e01275cf43abbfc0be3144661cbecb76b61d3d453cf7680e27a1',
  states:[],graphs:[],photos:{},outside:[],errors:[],loads:[]};

function oracle(s,w,t){
  const A=5,B=.5,rA=1.2,rB=1.5,mu=.3,g=9.8,FA=mu*A*g,FB=mu*B*g,
    qA=A*rA*w*w,qB=B*rB*w*w,D=B*rB-A*rA,lo=Math.max(0,qA-FA,qB-FB),hi=Math.min(qA+FA,qB+FB);
  assert.equal(s.mode,'turntable-dual');assert.equal(s.slippingOut,0);assert.equal(s.terminal,0);
  assert.ok(0<lo&&lo<hi&&Math.abs(qB-lo)<FB);
  const a=w*t;
  for(const [k,v] of Object.entries({
    t,rA,rB,ropeLength:rA+rB,actualSeparation:rA+rB,staticTMin:lo,staticTMax:hi,tensionN:lo,
    frictionAN:FA,frictionBN:qB-lo,frictionAMagnitude:FA,frictionBMagnitude:Math.abs(qB-lo),
    omega1:Math.sqrt(mu*g/rB),omega2:Math.sqrt(FA/Math.abs(D)),omega3:Math.sqrt((FA+FB)/Math.abs(D)),
    phaseRad:a,xA:-rA*Math.cos(a),yA:-rA*Math.sin(a),xB:rB*Math.cos(a),yB:rB*Math.sin(a),
    vxA:rA*w*Math.sin(a),vyA:-rA*w*Math.cos(a),vxB:-rB*w*Math.sin(a),vyB:rB*w*Math.cos(a),
    kineticEnergy:.5*(A*rA*rA+B*rB*rB)*w*w,heat:0,diskWork:0,relativeSpeed:0,energyResidual:0
  }))near(s[k],v,k);
}
function attachedPlot(el){
  const root=el.querySelector('.uplot'),key=Object.getOwnPropertyNames(el).find(a=>a.startsWith('__reactFiber$'));
  for(let f=el[key],i=0;f&&i<45;f=f.return,i++)for(const p of [f,f.alternate])
    for(let h=p?.memoizedState,j=0;h&&j<380;h=h.next,j++){
      const x=h.memoizedState?.current;
      if(root&&x?.root===root&&typeof x.setData==='function')
        return {rows:x.data.map(a=>Array.from(a)),scales:x.series.map(a=>a.scale),labels:x.series.map(a=>a.label),
          axes:x.axes.map(a=>[a.scale,a.side]),clock:el.dataset.scopeTimeType,units:el.dataset.scopeUnits,
          last:Number(el.dataset.lastSampleT),count:Number(el.dataset.sampleCount),canvas:!!root.querySelector('canvas')};
    }
  return null;
}
fs.mkdirSync(OUT,{recursive:true});let browser,page;
async function shot(name){
  const bytes=await page.screenshot({path:path.join(OUT,name),timeout:11000});
  R.photos[name]={sha:sha(bytes),size:[bytes.readUInt32BE(16),bytes.readUInt32BE(20)]};
}
try{
  for(const [p,hash] of deps)assert.equal(git('rev-parse','HEAD:'+p),hash,p+' equal sealed physics/app/render atom');
  const bytes=fs.readFileSync(FILE),url=pathToFileURL(FILE).href;
  R.html={bytes:bytes.length,sha:sha(bytes)};
  assert.deepEqual(R.html,{bytes:2166401,sha:'d7f90d1d1e51594eed0f08496fa1fa90aaee66e159f3ed008eae0c4076cf5f57'});
  browser=await launchBrowser();R.browser=browser.version();
  const ctx=await browser.newContext({viewport:{width:1280,height:800},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
  page=await ctx.newPage();page.setDefaultTimeout(9000);
  page.on('pageerror',e=>R.errors.push(e.message));
  page.on('request',e=>{if(e.url().startsWith('file:'))R.loads.push(e.url());});
  await page.route(/^https?:/,r=>{R.outside.push(r.request().url());return r.abort();});
  await page.addInitScript(()=>{
    const input=[],ink=[];
    const native=CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText=function(text,x,y,...rest){
      const ret=native.call(this,text,x,y,...rest);
      if(this.canvas.dataset.testid==='sf-canvas'&&/^(f_[AB]|T_[AB]|A|B)$/.test(String(text))){
        ink.push({text:String(text),x,y,font:this.font,color:this.fillStyle});if(ink.length>2500)ink.shift();
      }
      return ret;
    };
    document.addEventListener('click',e=>{
      const b=e.target?.closest?.('button'),k=b?.dataset.presetId??b?.textContent?.trim();
      if(['turntable-a-dominant','单步','复位'].includes(k))input.push(['click',k,null,e.isTrusted]);
    },true);
    document.addEventListener('change',e=>{
      const x=e.target,id=x.dataset?.testid;
      if(['sf-param-omega','sf-scope-channel-a','sf-scope-channel-b'].includes(id))input.push(['change',id,x.value,e.isTrusted]);
    },true);
    window.__aDominantLive={input,ink};
  });
  await page.goto(url,{waitUntil:'domcontentloaded'});
  assert.equal(new URL(page.url()).protocol,'file:');
  assert.equal(await page.getByTestId('singlefile-shell').getAttribute('data-model-id'),MODEL);
  const button=page.getByTestId('sf-toggle-parameters');
  if(await button.getAttribute('aria-expanded')!=='true')await button.click();
  const selector=page.getByTestId('sf-preset-list').locator('button[data-preset-id="'+ID+'"]');
  const stage=page.getByTestId('sf-canvas'),scope=page.getByTestId('sf-uplot'),box=page.getByTestId('sf-turntable-readouts');
  const ca=page.getByTestId('sf-scope-channel-a'),cb=page.getByTestId('sf-scope-channel-b'),slider=page.getByTestId('sf-param-omega');
  const step=page.getByRole('button',{name:'单步',exact:true}),reset=page.getByRole('button',{name:'复位',exact:true});
  async function clear(){await page.evaluate(()=>{window.__aDominantLive.ink.length=0;});}
  async function get(label,w,t,pic){
    const fB=14.7-5.25*w*w;
    await page.waitForFunction(({fB,t})=>{
      const s=JSON.parse(document.querySelector('[data-testid="sf-canvas"]')?.dataset.turntableRendered||'null');
      const q=Number(document.querySelector('[data-testid="sf-summary-clock"]')?.dataset.sampleTime);
      return s?.mode==='turntable-dual'&&Math.abs(s.t-t)<1e-10&&Math.abs(q-t)<1e-10&&Math.abs(s.frictionBN-fB)<1e-9;
    },{fB,t});await tick(page);
    const s=await read(stage),vp=await bbox(stage),ink=await page.evaluate(()=>window.__aDominantLive.ink);
    const measured={label,w,s,vp,ink,observedA:ink.some(x=>x.text==='A'),observedB:ink.some(x=>x.text==='B'),
      fbLabelPainted:ink.some(x=>x.text==='f_B'),
      physicalBbShaftPx:.39*2.6*Math.abs(s.frictionBN)/s.frictionAMagnitude*.24*Math.min(vp.width,vp.height)*vp.scale};
    R.states.push(measured);
    oracle(s,w,t);near(Number(await slider.inputValue()),w,'native range value');
    assert.equal((await slider.locator('..').locator('span.font-mono').textContent())?.trim(),w+' rad/s');
    assert.equal((await box.locator(':scope > div').first().textContent())?.trim(),'共转 · 最小可行张力');
    near(Number(await box.getAttribute('data-sample-time')),t,'same visible readout time');
    const text=Object.fromEntries(await Promise.all(['tensionN','frictionAN','frictionBN','actualSeparation'].map(async k=>[k,(await page.getByTestId('sf-turntable-'+k).textContent())?.trim()])));
    measured.visibleReadout=text;
    assert.deepEqual(text,{tensionN:s.tensionN.toFixed(3)+' N',frictionAN:'14.700 N',frictionBN:s.frictionBN.toFixed(3)+' N',actualSeparation:'2.700 m'});
    assert.equal((await page.getByTestId('sf-play-pause').textContent())?.trim(),'运行');
    assert.ok(measured.observedA&&measured.observedB,'actual Canvas body identity text must paint');
    if(pic){await box.scrollIntoViewIfNeeded();await tick(page);await shot(pic);}
    return s;
  }
  async function graph(tag,a,b,states){
    await tick(page);
    const p=await scope.evaluate(attachedPlot);R.graphs.push({tag,a,b,...p});
    assert.ok(p?.canvas);assert.equal(await ca.inputValue(),a);assert.equal(await cb.inputValue(),b);
    assert.equal(p.count,states.length);assert.equal(p.clock,'elapsed');assert.equal(p.units,'shared');
    assert.deepEqual(p.axes,[['x',2],['y',3]]);assert.deepEqual(p.scales,['x','y','y']);
    assert.deepEqual(p.rows,[states.map(s=>s.t),states.map(s=>s[a]),states.map(s=>s[b])]);
    near(p.last,states.at(-1).t,'actual trailing chart time');
    assert.deepEqual(await read(stage),states.at(-1),'scope changes cannot affect the held body');
  }
  R.phase='native preset and signed negative B stock';
  await clear();await selector.click();const original=await get('stock selected',1.72,0);
  assert.equal(await slider.getAttribute('type'),'range');assert.equal(await slider.getAttribute('step'),'0.02');
  R.initialBacking=await back(stage);
  await cb.press('ArrowDown');await graph('switch B only to signed B force','tensionN','frictionBN',[original]);
  await clear();await step.click();const negative=await get('stock Step negative B',1.72,1/60,'a-dominant-file-stock-negative-B.png');
  await graph('stock actual two negative samples','tensionN','frictionBN',[original,negative]);
  R.phase='native 0.02 rad/s steps bracket B force reversal, no slip';
  await clear();await slider.press('ArrowRight');const hi=await get('high but still static contrast',1.74,0,'a-dominant-file-stronger-outward-B.png');
  assert.ok(hi.frictionBN<negative.frictionBN);
  const targets=[1.72,1.70,1.68,1.66];let low;
  for(const w of targets){await clear();await slider.press('ArrowLeft');low=await get('real native range transition '+w,w,0);}
  assert.ok(low.frictionBN>0&&low.omega2>1.66&&low.omega2<1.68);
  await graph('parameter change is exact t0 with no prior history','tensionN','frictionBN',[low]);
  await clear();await step.click();const positive=await get('low paused Step positive B',1.66,1/60,'a-dominant-file-inward-B-after-crossing.png');
  await graph('actual post-threshold positive B values','tensionN','frictionBN',[low,positive]);
  await ca.press('ArrowDown');await graph('A switches independently to saturated A force','frictionAN','frictionBN',[low,positive]);
  await ca.press('ArrowUp');await graph('restore A exactly','tensionN','frictionBN',[low,positive]);
  R.phase='trusted Reset at live low parameters, then switch back to exact stock';
  await clear();await reset.click();assert.deepEqual(await get('Reset retains live low parameters',1.66,0),low);
  await graph('Reset clears old Step only','tensionN','frictionBN',[low]);
  await clear();await selector.click();const restored=await get('exact stock restored',1.72,0);assert.deepEqual(restored,original);
  await cb.press('ArrowUp');await graph('restore default stock scope & one sample','tensionN','frictionAN',[restored]);
  R.restoredBacking=await back(stage);assert.equal(R.restoredBacking,R.initialBacking);
  R.inputs=await page.evaluate(()=>window.__aDominantLive.input);
  assert.ok(R.inputs.every(q=>q[3]===true));
  assert.deepEqual(R.inputs.filter(q=>q[0]==='click').map(q=>q[1]),[ID,'单步','单步','复位',ID]);
  assert.deepEqual(R.inputs.filter(q=>q[1]==='sf-param-omega').map(q=>Number(q[2])),[1.74,1.72,1.70,1.68,1.66]);
  assert.deepEqual(R.inputs.filter(q=>q[1].startsWith('sf-scope-')).map(q=>q[2]),['frictionBN','frictionAN','tensionN','frictionAN']);
  assert.deepEqual(R.errors,[]);assert.deepEqual(R.outside,[]);assert.ok(R.loads.length&&R.loads.every(q=>q===url));
  R.loads=R.loads.map(()=>path.basename(FILE));
  const gold=R.states.find(x=>x.label==='stock Step negative B');
  const stronger=R.states.find(x=>x.label==='high but still static contrast');
  const flipped=R.states.find(x=>x.label==='low paused Step positive B');
  R.visualDiagnostic={stock:{plottedPx:gold.physicalBbShaftPx,painted:gold.fbLabelPainted},
    stronger:{plottedPx:stronger.physicalBbShaftPx,painted:stronger.fbLabelPainted},
    flipped:{plottedPx:flipped.physicalBbShaftPx,painted:flipped.fbLabelPainted}};
  R.status=gold.fbLabelPainted?'ACTUAL_A_DOMINANT_FILE_RUNTIME_PASS_REVIEW_REQUIRED':'ACTUAL_A_DOMINANT_FILE_PHYSICS_CONTROLS_PASS_FORCE_CUE_MISSING';
}catch(e){
  R.status='ACTUAL_INCOMPLETE_RETAINED';R.failure=String(e.stack||e);process.exitCode=1;
  if(page)try{R.inputs=await page.evaluate(()=>window.__aDominantLive?.input);await shot('a-dominant-file-first-failure.png');}catch{}
}finally{
  await browser?.close();fs.writeFileSync(path.join(OUT,'report.json'),JSON.stringify(R,null,2)+'\n');console.log(R.status,R.failure??'');
}
