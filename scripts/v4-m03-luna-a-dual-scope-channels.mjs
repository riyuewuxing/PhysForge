import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { launchBrowser, selectPreset, startDistServer } from './visual-audit.mjs';

const MODEL='mech-constrained-velocity', PRESET='dual-rope-asymmetric', MODE='dual-rope-pull';
const OUT=path.resolve('artifacts/v4-m03-luna-a-dual-scope-channels'), DIST=path.resolve('apps/web/dist');
const sha=(b)=>createHash('sha256').update(b).digest('hex');
const read=async canvas=>canvas.evaluate(e=>JSON.parse(e.dataset.constrainedRendered||'null'));
const settle=page=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
const list=(d)=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
  const p=path.join(d,e.name);return e.isDirectory()?list(p):[[path.relative(DIST,p),sha(fs.readFileSync(p))]];
});
const SPECS={
  speedA:{label:'物块速率 v物',unit:'m/s'},speedB:{label:'B 端速率',unit:'m/s'},angleDeg:{label:'实际几何角 θ',unit:'°'},
  projection1:{label:'左绳投影 v∥₁',unit:'m/s'},projection2:{label:'右绳投影 v∥₂',unit:'m/s'}
};
const r={status:'STARTED',model:MODEL,preset:PRESET,
  proofHead:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),
  served:{run:47400511541,artifact:15873774796,source:'6a600e24fd3bc11d3120ac316f2ad7a87b282895',
    overlays:{plugin:'0995047ddc2b30e840d93d8511b5322de8167d54',tests:'0b6ad5580fb188c22d5953fcb052cea93d04b1da'},
    stageBlob:'5c9a14bc0055a5c353afc19150d561fc71b65791',
    archiveSha256:'e6ee1f89ef2bba3304667b1ff7cfccdda95d4b23c16f1869c45e5ec20c0868ef'},
  equivalentStage:'8fe71365a3efb66ddbdcba99549e659cf3401333 (canonical cd71021eeaf80e6a6c925af70ce3ba810e2bd582 differs only in rulerRecoveryBounds; not used here)',
  viewport:{width:1280,height:720,dpr:1,locale:'zh-CN'},photos:{},states:[],cases:[],outside:[],errors:[]};
fs.mkdirSync(OUT,{recursive:true});
let browser,server,page;
const nearly=(a,b,tag)=>assert.ok(typeof a==='number'&&Number.isFinite(a)&&Math.abs(a-b)<1e-12,tag+' differs: '+JSON.stringify({a,b}));

// Observe an already attached production uPlot instance, never call setData or
// a physics setter. Physical and scope controls are real pointer input.
function chartFacts(el){
  const root=el.querySelector('.uplot'),canvas=root?.querySelector('canvas');
  const key=Object.getOwnPropertyNames(el).find(k=>k.startsWith('__reactFiber$'));
  const data={channelA:el.dataset.plotChannelA,channelB:el.dataset.plotChannelB,
    count:Number(el.dataset.sampleCount),last:Number(el.dataset.lastSampleT),hasCanvas:!!canvas};
  if(!root||!key)return {tag:'NO_ATTACHED_CHART_OR_FIBER',data};
  let plot=null;
  for(let f=el[key],d=0;f&&d<45&&!plot;f=f.return,d++){
    for(const v of [f,f.alternate]){
      for(let h=v?.memoizedState,i=0;h&&i<380;h=h.next,i++){
        const p=h.memoizedState?.current;
        if(p?.root===root&&p.data&&p.series&&p.axes&&typeof p.setData==='function'){plot=p;break;}
      }
      if(plot)break;
    }
  }
  if(!plot||!canvas?.isConnected)return {tag:'NO_LIVE_PLOT_THROUGH_REF',data};
  const axis=plot.axes[0];
  return {tag:'LIVE_UPlot',data,
    unitTicks:typeof axis.values==='function'?axis.values(plot,[0,.05,.1]):null,
    axes:plot.axes.map(a=>({scale:a.scale,side:a.side,show:a.show!==false})),
    series:plot.series.map(s=>({label:s.label,scale:s.scale??null,show:s.show!==false})),
    rows:plot.data.map(a=>Array.from(a)),image:canvas.toDataURL('image/png')};
}

async function shot(name,scope=page){
  const bytes=await scope.screenshot({path:path.join(OUT,name),timeout:12000});r.photos[name]=sha(bytes);
}

try{
  const contents=list(DIST);
  r.served.files=contents.length;r.served.distSha256=sha(JSON.stringify(contents));r.served.indexSha256=sha(fs.readFileSync(path.join(DIST,'index.html')));
  assert.equal(r.served.files,647);
  assert.equal(r.served.distSha256,'d40333d1a0004dc03b98ec55dd381311fb0d4619e6131f232d71298e4a16b08b');
  assert.equal(r.served.indexSha256,'87d025c329002572a47dc1df7299739dc95ef5c0917f7034f323eb25340ffb91');
  const web=await startDistServer();server=web.server;browser=await launchBrowser();r.browser=browser.version();
  const ctx=await browser.newContext({viewport:{width:1280,height:720},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
  page=await ctx.newPage();page.setDefaultTimeout(10000);
  page.on('pageerror',e=>r.errors.push(e.message));
  page.on('request',e=>{if(/^https?:/.test(e.url())&&!e.url().startsWith(web.origin+'/'))r.outside.push(e.url());});
  await page.addInitScript(()=>{
    const evidence=[];Object.defineProperty(window,'__dualChartInputWitness',{value:evidence});
    document.addEventListener('click',e=>{
      const el=e.target?.closest?.('[data-testid="scope-channel-a"],[data-testid="scope-channel-b"],[data-testid="btn-step"]');
      if(el)evidence.push({id:el.getAttribute('data-testid'),beforeKey:el.dataset.channelKey??null,isTrusted:e.isTrusted,detail:e.detail});
    },true);
  });
  await page.goto(web.origin+'/PhysForge/?model='+MODEL,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(model=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===model,MODEL);
  await page.getByTestId('preset-select').waitFor();
  await selectPreset(page,PRESET,true);
  await page.evaluate(()=>document.fonts.ready);
  const stage=page.getByTestId('simulation-canvas'), scope=page.getByTestId('floating-scope-dock'), chart=page.getByTestId('uplot-container');
  const aButton=page.getByTestId('scope-channel-a'),bButton=page.getByTestId('scope-channel-b'),stepButton=page.getByTestId('btn-step');
  if(await page.getByTestId('btn-expand-oscilloscope').isVisible())await page.getByTestId('btn-expand-oscilloscope').click();
  await scope.waitFor({state:'visible'});
  const waitPhysical=t=>page.waitForFunction(t=>{
    const s=JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.constrainedRendered||'null');
    return s?.mode==='dual-rope-pull'&&Math.abs(s.t-t)<1e-12;
  },t);
  async function seed(n){
    await waitPhysical(n/60);const s=await read(stage);
    nearly(s.t,n/60,'paused engine time');
    assert.equal(s.mode,MODE);assert.equal(s.terminal,0);
    nearly(s.projection1,1.5,'actual left rope projection');
    nearly(s.projection2,.9,'actual right rope projection');
    nearly(s.speedB,0,'actual fixed B speed');
    assert.ok(s.speedA>0&&s.angleDeg>0&&s.angleDeg<=45);
    r.states.push(s);
  }
  await seed(0);
  r.initialButtons={a:await aButton.getAttribute('data-channel-key'),b:await bButton.getAttribute('data-channel-key')};
  assert.deepEqual(r.initialButtons,{a:'speedA',b:'speedB'});
  for(let n=1;n<=3;n++){await stepButton.click();await seed(n);}
  let a='speedA',b='speedB';
  async function inspect(name,action=null){
    const desired={a,b,t:r.states.at(-1).t,n:r.states.length};
    await page.waitForFunction(({a,b,t,n})=>{
      const el=document.querySelector('[data-testid="uplot-container"]'),d=el?.dataset;
      return d?.plotChannelA===a&&d?.plotChannelB===b&&Number(d.sampleCount)===n&&Math.abs(Number(d.lastSampleT)-t)<1e-12;
    },desired);
    await settle(page);
    const p=await chart.evaluate(chartFacts);
    const witness={name,action,desired,chartTag:p.tag,chartData:p.data};r.cases.push(witness);
    if(p.tag!=='LIVE_UPlot'){
      const error=new Error('HARNESSED_READER: genuine chart is visible but its current uPlot instance cannot be observed: '+JSON.stringify(witness));error.code='HARNESS_NO_CHART_REF';throw error;
    }
    const state=await read(stage), split=SPECS[a].unit!==SPECS[b].unit;
    const btn=async x=>({key:await x.getAttribute('data-channel-key'),label:(await x.textContent())?.trim().replace(/\s+/g,' '),title:await x.getAttribute('title')});
    witness.buttons={a:await btn(aButton),b:await btn(bButton)};
    witness.axes=p.axes;witness.series=p.series;witness.rows=p.rows;witness.unitTicks=p.unitTicks;witness.backingSha=sha(p.image);
    witness.axisMode=await scope.getAttribute('data-scope-units');
    witness.renderedTime=state?.t;
    assert.deepEqual(state,r.states.at(-1),'channel switch changed the held Canvas physics');
    assert.equal(await page.getByTestId('btn-play-pause').getAttribute('aria-label'),'运行','a channel switch started playback');
    assert.deepEqual(p.rows,[r.states.map(s=>s.t),r.states.map(s=>s[a]),r.states.map(s=>s[b])],'live chart must retain all past samples and use the exact chosen quantity on each axis');
    assert.deepEqual(p.data,{channelA:a,channelB:b,count:r.states.length,last:r.states.at(-1).t,hasCanvas:true});
    assert.equal(witness.axisMode,split?'separate':'shared');
    assert.deepEqual(p.axes.map(x=>[x.scale,x.side,x.show]),split?[['x',2,true],['y',3,true],['y2',1,true]]:[['x',2,true],['y',3,true]]);
    assert.equal(p.series[0].label,'时间 t (s)');
    assert.deepEqual(p.unitTicks,['0s','0.05s','0.1s']);
    for(const [which,k,i] of [['a',a,1],['b',b,2]]){
      const {label,unit}=SPECS[k],bt=witness.buttons[which];
      assert.deepEqual(bt,{key:k,label:label+'-t · '+unit,title:label+' ('+unit+') · 点击切换'});
      assert.equal(p.series[i].label,label+' ('+unit+')');
      assert.equal(p.series[i].scale,(split&&i===2)?'y2':'y');
      assert.ok(p.series[i].show);
    }
    return witness;
  }
  async function toggle(which,next){
    const own=which==='a'?a:b, other=which==='a'?b:a;
    const arm=which==='a'?aButton:bButton, otherButton=which==='a'?bButton:aButton;
    const proofBefore=await page.evaluate(()=>window.__dualChartInputWitness.length);
    await arm.click();
    const event=await page.evaluate(()=>window.__dualChartInputWitness.at(-1));
    assert.deepEqual(event,{id:'scope-channel-'+which,beforeKey:own,isTrusted:true,detail:1});
    assert.equal(await page.evaluate(()=>window.__dualChartInputWitness.length),proofBefore+1);
    await page.waitForFunction(({which,next})=>document.querySelector('[data-testid="scope-channel-'+which+'"]')?.dataset.channelKey===next,{which,next});
    const nextKey=await arm.getAttribute('data-channel-key');
    assert.equal(nextKey,next,'actual channel cycle');
    assert.equal(await otherButton.getAttribute('data-channel-key'),other,'only the selected channel may change');
    if(which==='a')a=next;else b=next;
    return inspect(which+':'+own+'→'+next,event);
  }
  const init=await inspect('default with 4 live samples');
  await shot('01-default-chart.png',scope);
  await toggle('a','speedB');
  const leftDegree=await toggle('a','angleDeg');
  assert.notEqual(leftDegree.backingSha,init.backingSha);
  await shot('02-A-degrees-B-fixed-speed.png',scope);
  await toggle('a','projection1');
  const rightDegree=await toggle('b','angleDeg');
  assert.notEqual(rightDegree.backingSha,leftDegree.backingSha);
  await shot('03-A-left-projection-B-degrees.png',scope);
  await toggle('b','projection1');
  const both=await toggle('b','projection2');
  await shot('04-both-actual-rope-projections.png',scope);
  await stepButton.click();await seed(4);
  const extended=await inspect('one real paused Step with both projection channels active');
  assert.deepEqual(extended.rows.map(a=>a.slice(0,4)),both.rows,'adding a projected sample must not rewrite earlier samples');
  await toggle('a','projection2');
  await toggle('a','speedA');
  await toggle('b','speedA');
  const restored=await toggle('b','speedB');
  assert.deepEqual(restored.rows.map(a=>a.slice(0,4)),init.rows,'restoring defaults must preserve the original history segment');
  await shot('05-default-restored-with-new-sample.png',scope);
  r.trusted=await page.evaluate(()=>window.__dualChartInputWitness.slice());
  assert.equal(r.trusted.length,14);assert.ok(r.trusted.every(e=>e.isTrusted));
  assert.equal(r.trusted.filter(e=>e.id==='scope-channel-a').length,5);
  assert.equal(r.trusted.filter(e=>e.id==='scope-channel-b').length,5);
  assert.equal(r.trusted.filter(e=>e.id==='btn-step').length,4);
  assert.deepEqual(r.errors,[]);assert.deepEqual(r.outside,[]);
  r.status='ACTUAL_M03_DUAL_SCOPE_CHANNEL_A_B_VERIFIED_NOT_LEDGER';
}catch(error){
  r.status=error.code==='HARNESS_NO_CHART_REF'?'HARNESS_READER_FAILED':'ASSERTION_OR_ENVIRONMENT_FAILURE_RETAINED';
  r.failure=String(error.stack||error);process.exitCode=1;
  if(page){try{r.trusted=await page.evaluate(()=>window.__dualChartInputWitness?.slice());await shot('failure-full-original.png');}catch{}}
}finally{
  await browser?.close();
  await new Promise(resolve=>server?.close(resolve)??resolve());
  fs.writeFileSync(path.join(OUT,'report.json'),JSON.stringify(r,null,2)+'\n');
  console.log(r.status);
}
