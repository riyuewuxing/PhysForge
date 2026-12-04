import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser} from './visual-audit.mjs';

const MODEL='mech-conical-turntable',ID='turntable-balanced';
const FILE=path.resolve('artifacts/m07-shared-tk-sealed/turntable-friction-flip.html');
const OUT=path.resolve('artifacts/v4-m07-luna-a-balanced-file');
const sha=b=>createHash('sha256').update(b).digest('hex');
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
const near=(a,b,what)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<1e-9,what+': '+JSON.stringify({a,b}));
const tick=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const read=c=>c.evaluate(e=>JSON.parse(e.dataset.turntableRendered||'null'));
const backing=async c=>sha(await c.evaluate(e=>e.toDataURL('image/png')));
const ds=[
 ['simulations/mech-conical-turntable/plugin.ts','856d5682a830946385ca60fb44429752059053f9'],
 ['simulations/mech-conical-turntable/engine.ts','ad3ee9ea7f677aa238abfbea9b375034755ae83f'],
 ['simulations/mech-conical-turntable/diagram.ts','9e14146824288b448dad51894c5f5b000b2b47ba'],
 ['simulations/mech-conical-turntable/presets.ts','b36fb867aca047ac2641040b9cf430d0a16a912d'],
 ['simulations/mech-conical-turntable/scopeStyle.ts','13b18fd3cd47142b460d2c02043b35d220162d03'],
 ['apps/singlefile-exporter/src/SingleFileApp.tsx','02689189d1696766be3028bec5fecd34ae544a87'],
 ['apps/singlefile-exporter/export.mjs','95ebdc93b3b0e132f4d81fb29feed30c2842331a'],
 ['pnpm-lock.yaml','6dddf59a57557fb66e040ae4a11099a5794f7b9b']
];
const R={status:'STARTED',phase:'sealed file preflight',source:git('rev-parse','HEAD'),id:ID,model:MODEL,
  equivalentProductSource:'384f49e15ce9047dd6114071f59e945d9c86f77f',
  retainedFileSource:'596baac1f91a10de91cf0d2e9ece86efd6a617f8',archiveRun:47410110666,artifact:15880937428,
  archiveSha:'f589c455a68fb3d9da6b459a769e8cc3a6a49049dd84998897c2bbbbadef530d',deps:ds,photos:{},states:[],plots:[],errors:[],outside:[],loads:[]};

function independent(s,t){
  const w=4,mA=2.5,mB=1,rA=.6,rB=1.5,mu=.3,g=9.8,D=mB*rB-mA*rA,phase=w*t;
  const qa=mA*rA*w*w,qb=mB*rB*w*w,fa=mu*mA*g,fb=mu*mB*g,lo=Math.max(0,qa-fa,qb-fb),hi=Math.min(qa+fa,qb+fb);
  assert.equal(D,0);assert.equal(qa,24);assert.equal(qb,24);
  assert.equal(s.mode,'turntable-dual');assert.equal(s.slippingOut,0);assert.equal(s.terminal,0);
  assert.ok(!Object.hasOwn(s,'omega2')&&!Object.hasOwn(s,'omega3'),'no invented finite threshold or sentinel value');
  for(const [k,v] of Object.entries({t,phaseRad:phase,rA,rB,ropeLength:rA+rB,actualSeparation:rA+rB,staticTMin:lo,staticTMax:hi,
    tensionN:lo,frictionAN:qa-lo,frictionBN:qb-lo,frictionAMagnitude:qa-lo,frictionBMagnitude:qb-lo,
    xA:-rA*Math.cos(phase),yA:-rA*Math.sin(phase),xB:rB*Math.cos(phase),yB:rB*Math.sin(phase),
    vxA:rA*w*Math.sin(phase),vyA:-rA*w*Math.cos(phase),vxB:-rB*w*Math.sin(phase),vyB:rB*w*Math.cos(phase),
    omega1:Math.sqrt(mu*g/rB),kineticEnergy:.5*(mA*rA*rA+mB*rB*rB)*w*w,heat:0,diskWork:0,energyResidual:0,relativeSpeed:0
  }))near(s[k],v,k);
}

function plotted(el,colors){
  const root=el.querySelector('.uplot'),key=Object.getOwnPropertyNames(el).find(a=>a.startsWith('__reactFiber$'));
  for(let f=el[key],i=0;f&&i<45;f=f.return,i++)for(const p of [f,f.alternate])
    for(let h=p?.memoizedState,j=0;h&&j<380;h=h.next,j++){
      const u=h.memoizedState?.current;
      if(!root||u?.root!==root||typeof u.setData!=='function')continue;
      const c=root.querySelector('canvas'),ctx=c.getContext('2d'),b=u.bbox,
        x=Math.max(0,Math.ceil(b.left+4)),y=Math.max(0,Math.ceil(b.top+4)),
        w=Math.min(c.width-x-1,Math.floor(b.width-8)),hPx=Math.min(c.height-y-1,Math.floor(b.height-8));
      const raw=colors.length?ctx.getImageData(x,y,w,hPx).data:null;
      const pixels=colors.map(hex=>{
        const rgb=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));let n=0;const cols=new Set(),rows=new Set();
        for(let k=0;k<raw.length;k+=4)if(raw[k+3]>=180&&rgb.every((v,j)=>Math.abs(v-raw[k+j])<=3)){
          n++;cols.add((k/4)%w+x);rows.add(Math.floor(k/4/w)+y);
        }
        return {hex,n,ncols:cols.size,yPixels:[...rows].sort((a,b)=>a-b)};
      });
      return {rows:u.data.map(x=>Array.from(x)),axes:u.axes.map(a=>[a.scale,a.side]),series:u.series.map(x=>[x.label,x.scale,x.dash??null]),
        last:Number(el.dataset.lastSampleT),count:Number(el.dataset.sampleCount),clock:el.dataset.scopeTimeType,unitType:el.dataset.scopeUnits,pixels};
    }
  return null;
}

fs.mkdirSync(OUT,{recursive:true});let browser,page;
async function shot(n){
  const b=await page.screenshot({path:path.join(OUT,n),timeout:11000});R.photos[n]={sha:sha(b),size:[b.readUInt32BE(16),b.readUInt32BE(20)]};
}
try{
  for(const [p,h] of ds)assert.equal(git('rev-parse','HEAD:'+p),h,p+' matches sealed T/K product');
  const f=fs.readFileSync(FILE),url=pathToFileURL(FILE).href;R.html={size:f.length,sha:sha(f)};
  assert.deepEqual(R.html,{size:2166877,sha:'fdce69b65784a338fe3a3aac84edfc7db6afe50ad546bb4b04ff1565737d3fdf'});
  browser=await launchBrowser();R.browser=browser.version();
  const ctx=await browser.newContext({viewport:{width:1280,height:800},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
  page=await ctx.newPage();page.setDefaultTimeout(10000);
  page.on('pageerror',e=>R.errors.push(e.message));
  page.on('request',r=>{if(r.url().startsWith('file:'))R.loads.push(r.url());});
  await page.route(/^https?:/,r=>{R.outside.push(r.request().url());return r.abort();});
  await page.addInitScript(()=>{
    const input=[],ink=[];
    const native=CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText=function(text,x,y,...rest){
      const r=native.call(this,text,x,y,...rest);
      if(this.canvas.dataset.testid==='sf-canvas'&&/^(f_[AB]|[AB]|ω[123]²|无静态解)$/.test(String(text))) {
        ink.push({text:String(text),x,y,font:this.font});if(ink.length>2500)ink.shift();
      }
      return r;
    };
    document.addEventListener('click',e=>{
      const x=e.target.closest?.('button'),key=x?.dataset.presetId??x?.textContent?.trim();
      if(['turntable-balanced','单步','复位'].includes(key))input.push(['click',key,null,e.isTrusted]);
    },true);
    document.addEventListener('change',e=>{
      const x=e.target,id=x.dataset?.testid;
      if(id==='sf-scope-channel-a'||id==='sf-scope-channel-b')input.push(['change',id,x.value,e.isTrusted]);
    },true);
    window.__m07BalancedReadback={input,ink};
  });
  await page.goto(url,{waitUntil:'domcontentloaded'});
  assert.equal(new URL(page.url()).protocol,'file:');
  const t=k=>page.getByTestId(k),stage=t('sf-canvas'),panel=t('sf-turntable-readouts'),scope=t('sf-uplot'),
    a=t('sf-scope-channel-a'),b=t('sf-scope-channel-b');
  assert.equal(await t('singlefile-shell').getAttribute('data-model-id'),MODEL);
  if(await t('sf-toggle-parameters').getAttribute('aria-expanded')!=='true')await t('sf-toggle-parameters').click();
  const stock=t('sf-preset-list').locator('button[data-preset-id="'+ID+'"]');
  const step=page.getByRole('button',{name:'单步',exact:true}),reset=page.getByRole('button',{name:'复位',exact:true});
  R.phase='trusted stock Balanced no finite threshold, but truly evolving';
  await page.evaluate(()=>{window.__m07BalancedReadback.ink.length=0;});
  await stock.click();await tick(page);
  const states=[];
  for(let j=0;j<4;j++){
    if(j>0)await step.click();
    const s=await read(stage);const tt=j/60;independent(s,tt);
    near(Number(await t('sf-summary-clock').getAttribute('data-sample-time')),tt,'visible clock');
    near(Number(await panel.getAttribute('data-sample-time')),tt,'instant readouts');
    assert.equal((await t('sf-play-pause').textContent())?.trim(),'运行');
    states.push(s);R.states.push(s);
    if(j===0)R.startBacking=await backing(stage);
  }
  const s0=states[0];assert.notEqual(R.startBacking,await backing(stage));
  R.params={};
  for(const k of ['omega','massA','massB','radiusA','radiusB','mu']) R.params[k]=Number(await t('sf-param-'+k).inputValue());
  assert.deepEqual(R.params,{omega:4,massA:2.5,massB:1,radiusA:.6,radiusB:1.5,mu:.3});
  R.readouts=Object.fromEntries(await Promise.all(['tensionN','frictionAN','frictionBN','omega1','omega2','omega3','actualSeparation','kineticEnergy'].map(async k=>[k,(await t('sf-turntable-'+k).textContent())?.trim()])));
  assert.deepEqual(R.readouts,{tensionN:'21.060 N',frictionAN:'2.940 N',frictionBN:'2.940 N',omega1:'1.400 rad/s',omega2:'不存在',omega3:'不存在',actualSeparation:'2.100 m',kineticEnergy:'25.200 J'});
  assert.ok((await t('sf-parameter-panel').textContent())?.includes('无有限失稳阈值'));
  assert.equal((await panel.locator(':scope > div').first().textContent())?.trim(),'共转 · 最小可行张力');
  R.ink=await page.evaluate(()=>window.__m07BalancedReadback.ink);
  for(const k of ['A','B','f_A','f_B','ω1²'])assert.ok(R.ink.some(x=>x.text===k),'native label '+k);
  assert.ok(!R.ink.some(x=>x.text==='ω2²'||x.text==='ω3²'||x.text==='无静态解'),'no made-up thresholds or unavailable region painted');
  const guide={tensionN:['绳张力 T','N'],frictionAN:['A 向内摩擦分量 fA','N'],frictionBN:['B 向内摩擦分量 fB','N'],kineticEnergy:['地面系总动能','J']};
  async function graph(tag,left,right,cases=states,colors=[]){
    await tick(page);
    assert.equal(await a.inputValue(),left);assert.equal(await b.inputValue(),right);
    const q=await scope.evaluate(plotted,colors);assert.ok(q,'attached actual uPlot reader unavailable');
    R.plots.push({tag,left,right,...q});
    const split=guide[left][1]!==guide[right][1];
    assert.equal(q.unitType,split?'separate':'shared');assert.equal(q.clock,'elapsed');assert.equal(q.count,cases.length);
    assert.deepEqual(q.axes,split?[['x',2],['y',3],['y2',1]]:[['x',2],['y',3]]);
    assert.deepEqual(q.rows,[cases.map(s=>s.t),cases.map(s=>s[left]),cases.map(s=>s[right])]);
    assert.deepEqual(q.series.slice(1).map(x=>x.slice(0,2)),[[guide[left][0],'y'],[guide[right][0],split?'y2':'y']]);
    assert.equal((await a.locator('option:checked').textContent())?.trim(),guide[left][0]+' ('+guide[left][1]+')');
    assert.equal((await b.locator('option:checked').textContent())?.trim(),guide[right][0]+' ('+guide[right][1]+')');
    near(q.last,cases.at(-1).t,'actual uPlot tail');
    assert.deepEqual(await read(stage),cases.at(-1),'graph never alters evolving state');
    return q;
  }
  await graph('default N/N','tensionN','frictionAN');
  R.phase='both physically equal inward forces share actual N axis';
  await b.press('ArrowDown');await graph('only B into signed B force','tensionN','frictionBN');
  await a.press('ArrowDown');const equal=await graph('equal inward force traces','frictionAN','frictionBN');
  assert.ok(equal.rows[1].every((f,i)=>Math.abs(equal.rows[2][i]-f)<1e-12));
  await panel.scrollIntoViewIfNeeded();await shot('balanced-file-equal-inward-forces.png');
  R.phase='optional constant T/K paths distinguishable without scale or history change';
  await a.press('ArrowUp');
  await b.press('ArrowDown');const mixed=await graph('T N and K J','tensionN','kineticEnergy',states,['#38bdf8','#c084fc']);
  assert.deepEqual(mixed.series[2][2],[7,4]);
  assert.ok(mixed.pixels.every(q=>q.n>70&&q.ncols>50),'raw native backing pixel colours of both true constant traces');
  await shot('balanced-file-split-tension-energy.png');
  await b.press('ArrowUp');await b.press('ArrowUp');await graph('stored default rows restored','tensionN','frictionAN');
  R.phase='trusted Reset erases held samples, not physical model state';
  await reset.click();await tick(page);const r0=await read(stage);assert.deepEqual(r0,s0);independent(r0,0);
  assert.equal(await backing(stage),R.startBacking);
  await graph('reset only t0','tensionN','frictionAN',[r0]);
  R.inputs=await page.evaluate(()=>window.__m07BalancedReadback.input);
  assert.deepEqual(R.inputs.filter(x=>x[0]==='click').map(r=>r[1]),[ID,'单步','单步','单步','复位']);
  assert.deepEqual(R.inputs.filter(x=>x[0]==='change').map(r=>r[2]),['frictionBN','frictionAN','tensionN','kineticEnergy','frictionBN','frictionAN']);
  assert.ok(R.inputs.every(r=>r[3]));assert.deepEqual(R.errors,[]);assert.deepEqual(R.outside,[]);
  assert.ok(R.loads.length&&R.loads.every(x=>x===url));R.loads=R.loads.map(()=>path.basename(FILE));
  R.status='ACTUAL_STOCK_BALANCED_FILE_FORCES_AND_UNDEFINED_THRESHOLDS_PASS_NOT_STRICT';
}catch(e){
  R.failure=String(e.stack||e);R.status='ACTUAL_INCOMPLETE_RETAINED';process.exitCode=1;
  if(page)try{R.inputs=await page.evaluate(()=>window.__m07BalancedReadback?.input);await shot('balanced-file-first-failure.png');}catch{}
}finally{
  await browser?.close();fs.writeFileSync(path.join(OUT,'report.json'),JSON.stringify(R,null,2)+'\n');console.log(R.status,R.failure??'');
}
