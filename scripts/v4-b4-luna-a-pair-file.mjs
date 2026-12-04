import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser} from './visual-audit.mjs';

const MODEL='builder-mechanics-lab';
const CASES=[['elastic-equal-mass',1,1],['inelastic-collision',0,2]];
const OUT=path.resolve('artifacts/v4-b4-luna-a-pair-file');
const FILE=path.resolve('artifacts/b4-approved-file/prior/builder-mechanics-lab.html');
const sha=b=>createHash('sha256').update(b).digest('hex');
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const code=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const report={status:'STARTED',proofHead:code,model:MODEL,servedSource:'ea419bd9f560bd5e0c74346b976f0102e67b4156',
  artifact:15810411836,run:47269767303,archiveSha:'551c28c1a275aacb90b12af69a11e5fa3a4273ebf1b7ec454caef57ac347f196',
  retained:'File package and t=0 presets/font readback already proved elsewhere; here only actual Step, chart and Reset for two stock presets; no build, no no-system-Han claim',
  cases:[]};
const read=canvas=>canvas.evaluate(c=>JSON.parse(c.dataset.b4Rendered||'null'));
function chartReader(el){
  const root=el.querySelector('.uplot'),key=Object.getOwnPropertyNames(el).find(k=>k.startsWith('__reactFiber$'));
  for(let f=el[key],n=0;f&&n<45;f=f.return,n++)for(const v of [f,f.alternate])
    for(let h=v?.memoizedState,i=0;h&&i<380;h=h.next,i++){
      const p=h.memoizedState?.current;
      if(root&&p?.root===root&&p.data&&p.series&&typeof p.setData==='function'){
        return {rows:p.data.map(xs=>Array.from(xs)),series:p.series.map(s=>s.label),last:Number(el.dataset.lastSampleT),rootAttached:root.isConnected};
      }
    }
  return {harnessMissing:true,foundRoot:!!root,last:Number(el.dataset.lastSampleT)};
}
let browser;
fs.mkdirSync(OUT,{recursive:true});
try{
  const bytes=fs.readFileSync(FILE);
  report.htmlBytes=bytes.length;report.htmlSha=sha(bytes);
  assert.equal(report.htmlBytes,2493107);
  assert.equal(report.htmlSha,'4e0beeb96624a61a34ee4b1b73fc17b954ca9a99fbc0d4ee42f472e4eabffba3');
  const url=pathToFileURL(FILE).href;
  browser=await launchBrowser();report.browser=browser.version();
  for(const [id,rest,mass] of CASES){
    const c={id,status:'STARTED',errors:[],outside:[],fileReads:[],photos:{}};report.cases.push(c);
    const ctx=await browser.newContext({viewport:{width:1280,height:800},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
    const p=await ctx.newPage();p.setDefaultTimeout(10000);
    p.on('pageerror',e=>c.errors.push(e.message));
    p.on('request',r=>{if(r.url().startsWith('file:'))c.fileReads.push(r.url());});
    await p.route(/^https?:/,r=>{c.outside.push(r.request().url());return r.abort();});
    const shot=async name=>{c.photos[name]=sha(await p.screenshot({path:path.join(OUT,name),timeout:10000}));};
    try{
      await p.addInitScript(()=>{
        const clicks=[];
        document.addEventListener('click',e=>{
          const target=e.target?.closest?.('button');
          if(!target)return;
          const key=target.dataset.presetId??target.textContent?.trim();
          if(['elastic-equal-mass','inelastic-collision','单步','复位'].includes(key))clicks.push({key,trusted:e.isTrusted,detail:e.detail});
        },true);
        window.__b4FileClicks=clicks;
      });
      await p.goto(url,{waitUntil:'domcontentloaded'});
      assert.equal(new URL(p.url()).protocol,'file:');
      const shell=p.getByTestId('singlefile-shell'),canvas=p.getByTestId('sf-canvas'),chart=p.getByTestId('sf-uplot');
      assert.equal(await shell.getAttribute('data-model-id'),MODEL);
      const panel=p.getByTestId('sf-toggle-parameters');
      if(await panel.getAttribute('aria-expanded')!=='true')await panel.click();
      await p.getByTestId('sf-preset-list').locator('button[data-preset-id="'+id+'"]').click();
      const reset=p.getByRole('button',{name:'复位',exact:true}),step=p.getByRole('button',{name:'单步',exact:true});
      const at=(t,ready)=>p.waitForFunction(({t,ready})=>{
        const d=JSON.parse(document.querySelector('[data-testid="sf-canvas"]')?.dataset.b4Rendered||'null');
        return d?.scenario==='elastic-collision'&&Math.abs(d.t-t)<1e-10&&(!ready||d.rapierActive===1);
      },{t,ready});
      await at(0,false);
      c.warmResets=0;
      for(let i=0;i<10&&(await read(canvas))?.rapierActive!==1;i++){
        await p.waitForTimeout(160);await reset.click();await settle(p);await at(0,false);c.warmResets++;
      }
      await at(0,true);
      const params=async()=>[Number(await p.getByTestId('sf-param-restitution').inputValue()),Number(await p.getByTestId('sf-param-massRatio').inputValue())];
      assert.deepEqual(await params(),[rest,mass]);
      const first=await read(canvas);c.first=first;
      await step.click();await at(1/60,true);await settle(p);
      const second=await read(canvas);c.stepped=second;
      assert.ok(second.primaryX>first.primaryX);
      assert.ok(Math.abs(second.secondaryVx)<1e-5);
      assert.equal((await p.getByTestId('sf-play-pause').textContent())?.trim(),'运行');
      const scopeChannels=p.getByTestId('sf-scope-channels');
      c.screenLabels=(await scopeChannels.innerText()).trim();
      const summary=p.getByTestId('sf-summary-clock');
      assert.ok(Math.abs(Number(await summary.getAttribute('data-sample-time'))-1/60)<1e-10);
      c.chart=await chart.evaluate(chartReader);
      assert.ok(!c.chart.harnessMissing,'harness observation: cannot find the attached native chart');
      assert.equal(c.chart.rootAttached,true);
      assert.deepEqual(c.chart.rows,[[0,second.t],[first.totalMomentumX,second.totalMomentumX],[first.kineticEnergy,second.kineticEnergy]]);
      assert.equal(c.chart.last,second.t);
      await shot(id+'--direct-file-step.png');
      await reset.click();await at(0,true);await settle(p);
      c.reset=await read(canvas);assert.deepEqual(c.reset,first);assert.deepEqual(await params(),[rest,mass]); 
      c.resetChart=await chart.evaluate(chartReader);
      assert.deepEqual(c.resetChart.rows,[[0],[first.totalMomentumX],[first.kineticEnergy]]);
      assert.equal(c.resetChart.last,0);
      c.clicks=await p.evaluate(()=>window.__b4FileClicks);
      assert.ok(c.clicks.some(e=>e.key===id&&e.trusted)&&c.clicks.some(e=>e.key==='单步'&&e.trusted)&&c.clicks.at(-1)?.key==='复位'&&c.clicks.at(-1)?.trusted);
      assert.deepEqual(c.outside,[]);assert.deepEqual(c.errors,[]);
      assert.ok(c.fileReads.length&&c.fileReads.every(x=>x===url));
      c.fileReads=c.fileReads.map(()=>path.basename(FILE));
      c.status='ACTUAL_FILE_STEP_AND_RESET_VERIFIED';
    }catch(e){c.status='FAIL_RETAINED';c.failure=String(e.stack||e);try{await shot(id+'--file-failure.png');}catch{}}
    finally{await ctx.close();}
  }
  report.status=report.cases.every(x=>x.status==='ACTUAL_FILE_STEP_AND_RESET_VERIFIED')?'ACTUAL_STOCK_COLLISIONS_FILE_DELTA_VERIFIED':'PARTIAL_FAILURE_RETAINED';
  if(report.status==='PARTIAL_FAILURE_RETAINED')process.exitCode=1;
}catch(e){report.status='PRECONDITION_FAILURE';report.failure=String(e.stack||e);process.exitCode=1;}
finally{await browser?.close();fs.writeFileSync(path.join(OUT,'report.json'),JSON.stringify(report,null,2)+'\n');console.log(report.status);}
