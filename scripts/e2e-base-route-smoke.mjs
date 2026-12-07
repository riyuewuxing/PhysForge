// Narrow route preflight only. Never substitutes for full L2/L3 E2E.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { gzipSync } from 'node:zlib';
import { basePrefix, oppositeIndex, isAllowedRequest, startSubpathServer, launchBrowser } from './e2e-subpath-and-export.mjs';

const forbidden = 'stse-em-launch-regen-brake';
assert.ok(!fs.existsSync(path.join('simulations', forbidden)), 'mixed module must be absent before opening browser');
for (const f of ['simulations/registry.ts','simulations/catalog.ts']) {
  const text=fs.readFileSync(f,'utf8');
  assert.ok(!text.includes(forbidden) && !text.includes('stseEmLaunchRegenBrakePlugin'), 'isolated registry/catalog required');
}
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
assert.equal(source,process.env.GITHUB_SHA,'exact runner source required');
assert.equal(process.env.GITHUB_REPOSITORY,'riyuewuxing/PhysForge','public authorized runner only');
const out=process.env.PF_ROUTE_PREFLIGHT_OUT;
assert.ok(out,'explicit artifact directory required');
fs.mkdirSync(out,{recursive:true});
const hash=b=>createHash('sha256').update(b).digest('hex');
const index=fs.readFileSync('apps/web/dist/index.html');
const entry=index.toString().match(/src="([^"]*\/assets\/index-[^"]+\.js)"/)?.[1];
assert.ok(entry?.startsWith(basePrefix+'assets/'),'entry URL does not match build base: '+entry);
const entryGzipBytes=gzipSync(fs.readFileSync(path.join('apps/web/dist',entry.slice(basePrefix.length)))).length;
assert.ok(entryGzipBytes<350*1024,'entry exceeds gzip gate');
const report={source,run:process.env.GITHUB_RUN_ID,scope:'ISOLATED_ROUTE_PREFLIGHT_NOT_FINAL_E2E',base:basePrefix,indexSha256:hash(index),entry,entryGzipBytes,oppositeIndexStatus:null,rows:[],external:[],errors:[],status:'HOLD'};
const {server,origin}=await startSubpathServer();
let browser;
try {
  report.oppositeIndexStatus=(await fetch(origin+oppositeIndex)).status;
  assert.equal(report.oppositeIndexStatus,404);
  assert.equal((await fetch(origin+basePrefix)).status,200);
  browser=await launchBrowser();
  const context=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:'block'});
  await context.route('**/*',async route=>{
    const url=route.request().url();
    if(!isAllowedRequest(url,origin)){report.external.push(url);await route.abort();return;}
    await route.continue();
  });
  const page=await context.newPage();
  page.on('pageerror',e=>report.errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')report.errors.push(m.text());});
  page.on('response',r=>{if(r.status()>=400)report.errors.push(r.status()+' '+r.url());});
  const cases=[
    {model:'em-induction-double-rod',name:'default-e04'},
    {model:'comp-chaos-normal-coriolis',preset:'chaos-double-pendulum',name:'p04-double-pendulum',key:'advancedMechanicsRendered',mode:'double-pendulum',dynamic:true},
    {model:'comp-relativity-quantum-tunneling',preset:'minkowski-lorentz-twins',name:'p04-minkowski',key:'relativityQuantumRendered',mode:'minkowski-relativity',dynamic:false}
  ];
  for(const c of cases) {
    const url=new URL(origin+basePrefix);
    if(c.preset){url.searchParams.set('model',c.model);url.searchParams.set('preset',c.preset);}
    const response=await page.goto(url.toString(),{waitUntil:'networkidle'});
    assert.equal(response?.status(),200);
    assert.equal(response?.headers()['permissions-policy'],'unload=()');
    await page.waitForFunction(model=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===model,c.model);
    await page.getByTestId('simulation-canvas').waitFor({state:'visible'});
    if(c.preset) {
      if(!await page.getByTestId('preset-select').count())await page.getByTestId('rail-btn-parameters').click();
      await page.getByTestId('preset-select').selectOption(c.preset);
      assert.equal(await page.getByTestId('preset-select').inputValue(),c.preset);
      if(await page.getByTestId('btn-close-parameter-panel').isVisible())await page.getByTestId('btn-close-parameter-panel').click();
      await page.waitForFunction(({key,mode})=>{const v=document.querySelector('[data-testid=simulation-canvas]')?.dataset[key];return v&&JSON.parse(v).mode===mode&&JSON.parse(v).t===0;},c);
    }
    const file=path.join(out,c.name+'.png');
    await page.screenshot({path:file});
    const row={...c,pathname:new URL(page.url()).pathname,file:path.basename(file),sha256:hash(fs.readFileSync(file))};
    assert.equal(row.pathname,basePrefix);
    if(c.key&&c.dynamic) {
      await page.getByTestId('topbar').getByTestId('btn-play-pause').click();
      await page.waitForFunction(key=>{const v=document.querySelector('[data-testid=simulation-canvas]')?.dataset[key];return v&&JSON.parse(v).t>0.1;},c.key);
      await page.getByTestId('topbar').getByTestId('btn-play-pause').click();
      row.advancedTime=await page.getByTestId('simulation-canvas').evaluate((e,key)=>JSON.parse(e.dataset[key]).t,c.key);
      assert.ok(row.advancedTime>0);
    }else if(c.key) {
      assert.ok(await page.getByTestId('topbar').getByTestId('btn-play-pause').isDisabled());
      row.staticClock=await page.getByTestId('simulation-canvas').evaluate((e,key)=>JSON.parse(e.dataset[key]).t,c.key);
      assert.equal(row.staticClock,0);
    }
    report.rows.push(row);
  }
  assert.deepEqual(report.errors,[]);
  assert.deepEqual(report.external,[]);
  report.status='PASS_SCOPED_ROUTE_PREFLIGHT';
  await context.close();
} finally {
  if(browser)await browser.close();
  await new Promise((resolve,reject)=>server.close(e=>e?reject(e):resolve()));
  fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify(report));
}
