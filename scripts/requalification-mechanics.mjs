// T04 evidence sweep. Successful capture is NOT full event/physical/visual sign-off.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { simulationCatalog } from '../simulations/catalog.ts';
import { startDistServer, launchBrowser } from './visual-audit.mjs';
const signals={
  'astro-orbital-mechanics':'m10Rendered','mech-block-conveyor':'contactRendered',
  'mech-collision-recoil':'collisionRendered','mech-conical-turntable':'turntableRendered',
  'mech-constrained-velocity':'constrainedRendered','mech-dynamic-equilibrium':'equilibriumRendered',
  'mech-kinematics-chase':'chaseRendered','mech-projectile-coupling':'projectileRendered',
  'mech-shm-resonance':'shmRendered','mech-spring-separation':'springRendered','mech-vertical-circular':'verticalRendered',
};
const inventory=new Map(fs.readFileSync('docs/v4-visual-preset-inventory.tsv','utf8').trim().split('\n').slice(1).map(line=>{
  const [model,ids]=line.split('\t');return [model,ids.split(',')];
}));
const order=Object.keys(signals).flatMap(model=>inventory.get(model).map(preset=>[model,preset]));
assert.equal(order.length,58);
assert.ok(Object.keys(signals).every(id=>simulationCatalog.some(entry=>entry.meta.id===id)));
const shard=Number(process.env.T04_SHARD||'0'), parts=Number(process.env.T04_PARTS||'6');
assert.ok(Number.isInteger(shard)&&Number.isInteger(parts)&&parts>0&&shard>=0&&shard<parts);
const rows=order.filter((_,i)=>i%parts===shard);
const out=process.env.PHYSFORGE_T04_OUT||'artifacts/t04/'+shard;
fs.mkdirSync(out,{recursive:true});
const hash=value=>createHash('sha256').update(value).digest('hex');
const sha=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const report={source:sha,shard,parts,scheduled:rows.length,rows:[],errors:[],visual:'NOT_REVIEWED',status:'EVIDENCE_SWEEP_ONLY'};
if(process.env.GITHUB_ACTIONS==='true'){
  report.dist=JSON.parse(fs.readFileSync('apps/web/dist/t02-build-provenance.json','utf8'));
  assert.equal(report.dist.source,sha);
  assert.equal(report.dist.indexSha256,hash(fs.readFileSync('apps/web/dist/index.html')));
}
const {server,origin}=await startDistServer();
let browser;
try{
  browser=await launchBrowser();report.browser=browser.version();
  const ctx=await browser.newContext({viewport:{width:1920,height:1080},locale:'zh-CN'});
  await ctx.addInitScript(()=>{
    const samples=[];window.__pfMechanicsSequence=samples;
    let previous;
    const tick=()=>{
      const box=document.querySelector('[data-testid=simulation-canvas]');
      const key=window.__pfMechanicsSignal;
      const raw=key&&box?.dataset[key];
      if(raw&&raw!==previous&&samples.length<600){
        const x=JSON.parse(raw);
        samples.push({ms:performance.now(),x});
        previous=raw;
      }
      if(samples.length<600)requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  const page=await ctx.newPage();page.setDefaultTimeout(11000);
  let current;
  page.on('pageerror',e=>current?.errors.push(e.message));
  page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))current?.errors.push('external '+r.url());});
  const test=id=>page.getByTestId(id);
  for(const [model,preset] of rows){
    const row={model,preset,marker:signals[model],frames:[],errors:[],physicalEvents:'NOT_QUALIFIED',visual:'NOT_REVIEWED'};
    current=row;report.rows.push(row);
    try{
      await page.goto(origin+'/PhysForge/?model='+model,{waitUntil:'domcontentloaded'});
      const select=test('preset-select');
      await select.waitFor({state:'visible'});
      const keys=await select.locator('option').evaluateAll(os=>os.filter(x=>x.value&&!x.disabled).map(o=>o.value));
      assert.deepEqual(keys,inventory.get(model));
      await select.selectOption(preset);
      assert.equal(await select.inputValue(),preset);
      await page.evaluate(key=>{window.__pfMechanicsSignal=key;},row.marker);
      const stage=test('simulation-canvas'),top=test('topbar'),play=top.getByTestId('btn-play-pause');
      await page.waitForFunction(key=>!!document.querySelector('[data-testid=simulation-canvas]')?.dataset[key],row.marker);
      const read=()=>stage.evaluate((node,key)=>JSON.parse(node.dataset[key]),row.marker);
      const capture=async phase=>{
        await page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
        const state=await read();
        const file=[model,preset,phase].join('--')+'.png';
        const screenshot=await page.screenshot({path:path.join(out,file)});
        row.frames.push({phase,file,sha256:hash(screenshot),state});
        return state;
      };
      if(await play.getAttribute('aria-label')==='暂停')await play.click();
      await capture('initial');
      const clock=page=>page.evaluate(()=>{
        const s=document.querySelector('[data-testid=topbar]')?.textContent||'';
        const m=s.match(/(?:t\*?\s*=|演示时间)\s*([\d.]+)/);return m?Number(m[1]):null;
      });
      if(await play.isEnabled()){
        await top.getByLabel('播放倍速',{exact:true}).selectOption('2');
        const runUntil=async target=>{
          if(await play.getAttribute('aria-label')!=='暂停')await play.click();
          await page.waitForFunction(target=>{
            const h=document.querySelector('[data-testid=topbar]');const t=h?.textContent?.match(/(?:t\*?\s*=|演示时间)\s*([\d.]+)/);
            const a=document.querySelector('[data-testid=simulation-canvas]');
            const json=a?.dataset[window.__pfMechanicsSignal];
            const now=json&&JSON.parse(json);
            return (t&&Number(t[1])>=target)||now?.terminal===1;
          },target,{timeout:9000});
          if(await play.getAttribute('aria-label')==='暂停')await play.click();
        };
        await runUntil(.7);
        await capture('middle');
        const middle=await read();
        if(middle.terminal!==1)await runUntil(2.8);
        const end=await capture('observed-running-state');
        row.time=await clock(page);
        row.animation=Number(row.time)>0||end.terminal===1?'CAPTURED':'NO_PROGRESS';
        assert.equal(row.animation,'CAPTURED');
        if(model==='mech-block-conveyor'&&end.coMovingLocked===1&&typeof end.vBlock==='number'&&typeof end.vCarrier==='number'){
          assert.ok(Math.abs(end.vBlock-end.vCarrier)<1e-8,'co-moving lock does not share velocity');
          row.observation='co-moving velocities agree in captured state';
        }
        if(model==='mech-spring-separation'&&end.separated===1){
          assert.ok(Math.abs(end.normalForceN)<1e-8,'normal force remains after separation');
          row.observation='no normal force in captured separated state';
        }
      } else {
        row.animation='STATIC_OR_DISABLED_UNCLASSIFIED';
        // Disable play is an observation, not a proof this preset is static.
      }
      row.sequence=await page.evaluate(()=>window.__pfMechanicsSequence);
      if(row.animation==='CAPTURED')assert.ok(row.sequence.length>=2);
      await test('btn-fullscreen-speech').click();await test('btn-exit-fullscreen-speech').waitFor();
      await capture('fullscreen');
      await test('btn-exit-fullscreen-speech').click();
    }catch(e){row.errors.push(String(e));try{
      await page.screenshot({path:path.join(out,[model,preset,'error'].join('--')+'.png')});
    }catch{}}
    finally{
      console.log('T04 EVIDENCE',model,preset,row.frames.length,row.errors.join(' | '));
      fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));
    }
  }
  await ctx.close();
  assert.equal(report.rows.length,rows.length);
  assert.ok(report.rows.every(r=>r.errors.length===0),'one or more presets lack a complete evidence sweep');
}catch(e){report.errors.push(String(e));console.error(e);process.exitCode=1;}
finally{
  if(browser)await browser.close();
  await new Promise(r=>server.close(r));
  fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));
}

