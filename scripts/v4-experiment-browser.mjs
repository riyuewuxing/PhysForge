import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {gzipSync} from 'node:zlib';
import {chromium} from 'playwright';
import {setTimeout as delay} from 'node:timers/promises';

const origin='http://127.0.0.1:4173',root=origin+'/PhysForge/';
const artifacts='artifacts/experiment-impact';
await mkdir(artifacts,{recursive:true});
const html=await readFile('apps/web/dist/index.html','utf8');
const entryName=html.match(/src="[^"]*assets\/(index-[^"]+\.js)"/)?.[1];
assert(entryName,'missing main JS');
const entry=await readFile('apps/web/dist/assets/'+entryName);
const gzipKB=gzipSync(entry).length/1024;
assert(gzipKB<350,'main gzip exceeds 350 KiB');
assert(!entry.toString().includes('papaparse'),'CSV parser eagerly loaded');
const server=spawn('pnpm',['--filter','@physforge/web','preview','--host','127.0.0.1','--port','4173','--strictPort'],
  {stdio:'inherit',detached:process.platform!=='win32',env:{...process.env,VITE_BASE_PATH:'/PhysForge/'}});
let browser,page;
const errors=[],external=[];
try{
  let ready=false;
  for(let i=0;i<120&&!ready;i++){if(server.exitCode!==null)throw Error('Preview exited');try{ready=(await fetch(root)).ok;}catch{}if(!ready)await delay(250);}
  assert(ready,'preview unavailable');
  browser=await chromium.launch({headless:true});
  const context=await browser.newContext({viewport:{width:1280,height:800},acceptDownloads:true,serviceWorkers:'block'});
  context.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))external.push(r.url());});
  await context.route('**/*',route=>/^https?:/.test(route.request().url())&&!route.request().url().startsWith(origin+'/')?route.abort():route.continue());
  page=await context.newPage();
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(root);
  await page.getByTestId('app-shell').waitFor({timeout:60000});
  await page.keyboard.press('Control+k');
  await page.getByTestId('command-palette-input').fill('mech-block-conveyor');
  await page.getByTestId('palette-item-model:mech-block-conveyor').click();
  await page.waitForFunction(()=>document.querySelector('[data-testid=app-shell]')?.getAttribute('data-model-id')==='mech-block-conveyor');
  const openLab=async()=>{await page.getByTestId('btn-tools-menu').click();await page.getByTestId('btn-analysis-lab-menu').click();await page.getByTestId('analysis-lab-drawer').waitFor();};
  const closeLab=async()=>{await page.getByTestId('btn-close-analysis-lab').click();await page.getByTestId('analysis-lab-drawer').waitFor({state:'hidden'});};
  const download=async(id)=>{const pending=page.waitForEvent('download');await page.getByTestId(id).click();const d=await pending;return JSON.parse(await readFile(await d.path(),'utf8'));};
  await openLab();
  await page.getByTestId('tab-lab-csv').click();
  assert((await page.getByTestId('lab-csv-source').innerText()).includes('非实测'));
  await page.getByTestId('lab-csv-fit').waitFor();
  const synthetic=await download('btn-lab-export-csv-fit');
  assert.equal(synthetic.source.kind,'synthetic');
  assert.equal(synthetic.fit.samples.length,80);
  assert(synthetic.fit.rSquared>.999);
  await page.screenshot({path:artifacts+'/synthetic-fit.png'});
  const raw='t (s);x [cm];flag\n0;1,25;0\n1;bad;0\n2;5,25;0\n3;;0\n4;9,25;0';
  await page.getByTestId('lab-csv-file').setInputFiles({name:'local-fixture.csv',mimeType:'text/csv',buffer:Buffer.from(raw)});
  await page.getByTestId('lab-csv-source').filter({hasText:'local-fixture.csv'}).waitFor();
  await page.getByTestId('select-fit-kind').selectOption('linear');
  await page.getByTestId('lab-csv-fit').waitFor();
  assert((await page.getByTestId('lab-fit-sample-count').innerText()).includes('排除 2'));
  const imported=await download('btn-lab-export-csv-fit');
  assert.deepEqual(imported.source,{kind:'imported',filename:'local-fixture.csv'});
  assert.equal(imported.rawCsv,raw);
  assert.equal(imported.selection.x.unit,'s');
  assert.equal(imported.selection.y.unit,'cm');
  assert.deepEqual(imported.excludedRecords,[3,5]);
  assert(Math.abs(imported.fit.params[0]-2)<1e-10);
  assert(Math.abs(imported.fit.params[1]-1.25)<1e-10);
  assert(imported.fit.samples.every(s=>Math.abs(s.residual)<1e-10));
  await page.screenshot({path:artifacts+'/imported-fit.png'});
  await page.getByTestId('csv-input-textarea').fill('t,x\n1,2\n1,3');
  await page.getByTestId('lab-fit-error').waitFor();
  assert((await page.getByTestId('lab-csv-source').innerText()).includes('手动'));
  assert.equal(await page.getByTestId('btn-lab-export-csv-fit').count(),0);
  await page.getByTestId('btn-lab-synthetic-csv').click();
  await page.getByTestId('lab-csv-source').filter({hasText:'非实测'}).waitFor();
  await page.getByTestId('tab-lab-sweep').click();
  await page.getByTestId('lab-sweep-param').selectOption('massBlock');
  await page.getByTestId('lab-sweep-count').fill('3');
  await page.getByTestId('lab-sweep-steps').fill('30');
  // Delay the real worker module request to deterministically exercise cancellation.
  const workerPattern=/\/assets\/sweep\.worker-[^/]+\.js(?:\?.*)?$/;
  let startedResolve,releaseResolve;
  const started=new Promise(resolve=>{startedResolve=resolve;});
  const release=new Promise(resolve=>{releaseResolve=resolve;});
  const blockWorker=async route=>{startedResolve();await release;await route.continue().catch(()=>{});};
  await context.route(workerPattern,blockWorker);
  await page.getByTestId('btn-lab-sweep-run').click();
  await Promise.race([started,delay(10000).then(()=>{throw Error('worker startup request missing');})]);
  await page.getByTestId('btn-lab-sweep-cancel').click();
  await page.getByTestId('lab-sweep-status').filter({hasText:'已取消'}).waitFor();
  assert.equal(await page.getByTestId('lab-sweep-result').count(),0);
  releaseResolve();
  await context.unroute(workerPattern,blockWorker);
  await page.screenshot({path:artifacts+'/sweep-cancelled.png'});
  await page.getByTestId('btn-lab-sweep-run').click();
  await page.getByTestId('lab-sweep-result').waitFor({timeout:40000});
  const sweep=await download('btn-lab-export-sweep');
  assert.equal(sweep.source,'simulation');
  assert.equal(sweep.modelId,'mech-block-conveyor');
  assert.equal(sweep.paramKey,'massBlock');
  assert.equal(sweep.paramUnit,'kg');
  assert.deepEqual(sweep.points.map(p=>p.paramValue),[.5,5.25,10]);
  for(const p of sweep.points){
    assert.equal(p.params.massBlock,p.paramValue);
    assert.equal(p.completedSteps,30);
    assert(Math.abs(p.finalTime-.25)<1e-10);
    assert.equal(p.observableUnits.vBlock,'m/s');
    assert(Number.isFinite(p.finalObservables.vBlock));
  }
  // Horizontal conveyor, initial v=0 and belt v=4; acceleration independent of mass.
  assert.equal(sweep.baseParams.systemMode,'conveyor');
  assert.equal(sweep.baseParams.inclineDeg,0);
  assert.equal(sweep.baseParams.blockInitialV,0);
  const velocities=sweep.points.map(p=>p.finalObservables.vBlock);
  assert(velocities.every(v=>Math.abs(v-velocities[0])<1e-10));
  await page.screenshot({path:artifacts+'/sweep-success.png'});
  await page.getByTestId('lab-sweep-count').fill('0');
  assert(await page.getByTestId('btn-lab-sweep-run').isDisabled());
  await closeLab();
  await openLab();
  await page.getByTestId('tab-lab-sweep').click();
  assert.equal(await page.getByTestId('lab-sweep-result').count(),0);
  await closeLab();
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  await writeFile(artifacts+'/result.json',JSON.stringify({pass:true,gzipKB,syntheticRows:synthetic.fit.samples.length,
    imported:{source:imported.source,units:imported.selection,excluded:imported.excludedRecords,params:imported.fit.params},
    sweep:{modelId:sweep.modelId,paramUnit:sweep.paramUnit,values:sweep.requestedValues,velocities,times:sweep.points.map(p=>p.finalTime)},
    actualWorkerCancellation:true,restart:true,invalidInputRejected:true,errors,external},null,2));
  console.log('V4_EXPERIMENT_BROWSER: PASS');
}catch(error){if(page)await page.screenshot({path:artifacts+'/failure.png'}).catch(()=>{});await writeFile(artifacts+'/result.json',JSON.stringify({pass:false,error:String(error),errors,external},null,2));throw error;}
finally{await browser?.close();if(server.pid&&process.platform!=='win32'){try{process.kill(-server.pid,'SIGTERM')}catch{}}else server.kill();}
