// MIT. Probe the files assembled on this runner, not a dev server.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
const {PF_UI_PRODUCT,PF_QA,GITHUB_SHA,GITHUB_RUN_ID}=process.env;
const ix=JSON.parse(fs.readFileSync('classroom/INDEX.json'));
assert.equal(ix.product,PF_UI_PRODUCT);
const serverPath=pathToFileURL(path.resolve(PF_QA,'server.mjs'));
const browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH});
const row={product:PF_UI_PRODUCT,workflow:GITHUB_SHA,run:GITHUB_RUN_ID,browser:browser.version(),routes:[],errors:[]};
const digest=b=>createHash('sha256').update(b).digest('hex');
const target='thermo-cycles-kinetic-md/md-400-pollen';
const [model,preset]=target.split('/');
const save=()=>fs.writeFileSync('evidence/walk.json', JSON.stringify(row,null,2)+'\n');
try {
 for (const host of ['root','pages','file']) {
  const offline=host==='file',item=ix.web[host],trace={host};
  row.routes.push(trace);
  let server;
  const ctx=await browser.newContext({viewport:{width:1280,height:720},offline,hasTouch:offline,locale:'zh-CN',serviceWorkers:'block'});
  try {
    const p=await ctx.newPage();
    p.setDefaultTimeout(16000);
    p.on('pageerror',e=>row.errors.push(e.message));
    if (!offline) {
      const mount='apps/web/dist';
      fs.symlinkSync(path.resolve('classroom',item.folder),mount,'dir');
      process.env.PF_E2E_BASE_PATH=item.base;
      const {startSubpathServer,isAllowedRequest}=await import(serverPath.href+'?'+host);
      const handle=await startSubpathServer();server=handle.server;
      await p.route('**/*',r=>{if(isAllowedRequest(r.request().url(),handle.origin)) return r.continue();
        row.errors.push('cross-host request');return r.abort()});
      await p.goto(handle.origin+item.base+'?model='+model+'&preset='+preset);
      await p.locator('[data-testid=app-shell][data-model-id="'+model+'"][data-active-preset="'+preset+'"]').waitFor();
      trace.entry=await p.evaluate(()=>[...document.scripts].map(n=>n.src).filter(Boolean).map(s=>new URL(s).pathname).find(x=>x.includes('/assets/index-')));
      assert.equal(trace.entry,item.entry);
    } else {
      const url=pathToFileURL(path.resolve('classroom/START.html')).href;
      await ctx.route(/^https?:/,r=>{row.errors.push('network access');return r.abort()});
      await p.goto(url);
      assert.equal(await p.evaluate(()=>navigator.onLine),false);
      const links=await p.locator('li a').evaluateAll(a=>a.map(v=>v.getAttribute('href')));
      assert.deepEqual(links.sort(),ix.native.map(v=>'native/'+v.file).sort());
      trace.links=links.length;
      await p.locator('#search').fill('400 花粉');
      await p.locator('a[href="native/'+target+'.html"]').tap();
      assert.equal(await p.getByTestId('singlefile-shell').getAttribute('data-active-preset'),preset);
    }
    const play=p.getByTestId(offline?'sf-play-pause':'btn-play-pause').filter({visible:true}).first();
    const canvas=p.getByTestId(offline?'sf-canvas':'simulation-canvas').filter({visible:true}).first();
    const clock=()=>offline?p.getByTestId('sf-summary-clock').getAttribute('data-sample-time'):p.getByTestId('topbar').locator('.tabular-nums').first().textContent();
    await canvas.waitFor(); await p.waitForTimeout(450);
    const step=async()=>({time:await clock(),pixel:digest(await canvas.screenshot())});
    trace.before=await step();
    await play.click();await p.waitForTimeout(650);await play.click();
    trace.after=await step();
    assert.notEqual(trace.before.time,trace.after.time);
    assert.notEqual(trace.before.pixel,trace.after.pixel);
    if(offline){await p.goBack();await p.locator('#search').waitFor();trace.returned=p.url().endsWith('/START.html');assert.ok(trace.returned)}
  } finally {
    await ctx.close();
    if(server)await new Promise(resolve=>server.close(resolve));
    if(!offline)fs.unlinkSync('apps/web/dist');
    save();
  }
 }
 assert.deepEqual(row.errors,[]);assert.equal(row.routes.length,3);
 console.log('PF_JOURNEY', JSON.stringify(row));
} finally {save();await browser.close()}
