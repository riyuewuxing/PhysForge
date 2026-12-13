// MIT. Adapted from scripts/audit-v4-p03-benign-presenter.mjs (53ecdadfb9c83f96702b67a25518a45719069c36); preserve original assertions. Anonymous local Chrome only.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {launchBrowser,startSubpathServer,basePrefix} from './e2e-subpath-and-export.mjs';

const product=process.env.PF_UI_PRODUCT,source=process.env.GITHUB_SHA,entry=process.env.PF_SHELL_EXPECTED_ENTRY;
assert.match(source??'',/^[a-f0-9]{40}$/);assert.match(product??'',/^[a-f0-9]{40}$/);
assert.ok(entry?.startsWith(basePrefix+'assets/'));
assert.ok(!fs.existsSync('simulations/stse-em-launch-regen-brake'));
const out='artifacts/p03-benign-presenter-'+(basePrefix==='/'?'root':'pages');
const model='em-induction-double-rod',preset='single-rod-battery-drive';
const report={product,source,entry,basePrefix,model,preset,
  scope:'Real two-window BroadcastChannel; E04 approved frictionless double-rod classroom deck only. Software browser, not a projector device or canonical mixed test.',
  checks:[],shots:[],errors:[],external:[]};
const sha=b=>createHash('sha256').update(b).digest('hex'),save=()=>fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2)+'\n');
fs.mkdirSync(out,{recursive:true});
const {server,origin}=await startSubpathServer();
const browser=await launchBrowser();
report.browser=browser.version();
const ctx=await browser.newContext({viewport:{width:1440,height:900},locale:'zh-CN',deviceScaleFactor:1,serviceWorkers:'block'});
const beat=(p,n)=>p.waitForFunction(x=>document.querySelector('[data-testid="presenter-beat"]')?.textContent?.startsWith(x),n+'/3');
const stageBeat=(p,n)=>p.waitForFunction(x=>document.querySelector('[data-testid="story-progress"]')?.textContent===x,n+'/3');
const check=(ok,label,data)=>{report.checks.push({ok:!!ok,label,data});save();assert.ok(ok,label);};
const shot=async(p,name)=>{const file=name+'.png',b=await p.screenshot({path:out+'/'+file});report.shots.push({file,sha256:sha(b),bytes:b.length});save();};
try{
  await ctx.route('**/*',r=>{
    const u=r.request().url();if(/^https?:/.test(u)&&new URL(u).origin!==new URL(origin).origin){report.external.push(u);return r.abort();}
    return r.continue();
  });
  ctx.on('page',p=>{
    p.on('pageerror',e=>report.errors.push(e.message));
    p.on('response',r=>{if(r.status()>=400)report.errors.push(r.status()+' '+r.url());});
  });
  const main=await ctx.newPage();
  main.setDefaultTimeout(12000);
  await main.goto(new URL(basePrefix+'?model='+model+'&preset='+preset,origin).href,{waitUntil:'networkidle'});
  await main.waitForFunction(({model,preset})=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===model&&document.querySelector('[data-testid="preset-select"]')?.value===preset,{model,preset});
  const served=await main.locator('script[type=module][src]').first().getAttribute('src');
  check(new URL(served,main.url()).pathname===entry,'actual base and JS entry confirmed',served);
  await main.getByTestId('btn-fullscreen-speech').click();
  await main.getByTestId('btn-toggle-story').click();
  await main.getByTestId('story-caption').waitFor({state:'visible'});
  await stageBeat(main,1);
  const pending=main.waitForEvent('popup');
  await main.getByTestId('btn-presenter').click();
  const side=await pending;
  side.setDefaultTimeout(12000);
  await side.getByTestId('presenter-view').waitFor();
  await side.waitForFunction(()=>document.querySelector('[data-testid="presenter-connection"]')?.textContent==='主屏已连接');
  await beat(side,1);
  const url=new URL(side.url());
  check(url.pathname===basePrefix&&await side.getByTestId('simulation-canvas').count()===0&&await side.getByTestId('three-stage-container').count()===0,
    'real isolated presenter window contains no second simulation',url.pathname);
  check((await side.getByTestId('presenter-notes').textContent()).includes('水平方向总动量守恒'),'approved actual E04 classroom notes from primary');
  await shot(main,'primary-beat-1');await shot(side,'presenter-beat-1');
  await side.getByTestId('presenter-next').click();
  await Promise.all([stageBeat(main,2),beat(side,2)]);
  const alive=await side.waitForFunction(()=>{const s=document.querySelector('[data-testid="presenter-view"]')?.textContent??'';const t=Number(s.match(/t\s*=\s*([\d.]+)\s*s/)?.[1]);return t>.12&&t<10?t:null;});
  const time=await alive.jsonValue();
  check(time>.12,'actual playing time published by primary to second window',time);
  await side.getByTestId('presenter-blackout').click();
  await main.getByTestId('story-blackout').waitFor({state:'visible'});
  await side.waitForFunction(()=>document.querySelector('[data-testid="presenter-laser-pad"]')?.getAttribute('aria-disabled')==='true');
  await shot(main,'primary-blackout');
  await side.getByTestId('presenter-blackout').click();
  await main.getByTestId('story-blackout').waitFor({state:'detached'});
  await side.waitForFunction(()=>document.querySelector('[data-testid="presenter-laser-pad"]')?.getAttribute('aria-disabled')==='false');
  check(true,'real blackout toggles on/off in primary, synchronizes disabling laser affordance');
  await side.getByTestId('presenter-prev').click();
  await Promise.all([stageBeat(main,1),beat(side,1)]);
  await side.waitForFunction(()=>document.querySelector('[data-testid="presenter-play"]')?.textContent==='播放');
  check((await side.getByTestId('presenter-goto-beat').inputValue())==='0','actual previous beat resets and pauses via approved authored deck');
  await main.close();
  if(!side.isClosed()){
    await side.getByTestId('presenter-stale-snapshot').waitFor({state:'visible'});
    check(await side.getByTestId('presenter-play').isDisabled()&&await side.getByTestId('presenter-blackout').isDisabled()&&await side.getByTestId('presenter-next').isDisabled(),
      'closed primary leaves stale snapshot without active presenter controls');
    await shot(side,'presenter-primary-closed');
  }else check(true,'primary closure closed the controlled presenter too');
  check(!report.errors.length&&!report.external.length,'zero page/HTTP/external errors');
  report.status='PASS_SCOPED_REAL_DUAL_WINDOW';
}catch(e){report.failure=String(e?.stack??e);report.status='UNVERIFIED';throw e;}
finally{save();await ctx.close();await browser.close();await new Promise(r=>server.close(r));}
