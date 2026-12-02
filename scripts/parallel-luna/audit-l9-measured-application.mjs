import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {setTimeout as delay} from 'node:timers/promises';
import {chromium} from 'playwright';

const dir='content/benchmarks/l9-real-pendulum-v1';
const out=process.argv[2]??'artifacts/l9-measured-browser';
const origin='http://127.0.0.1:4173',root=origin+'/PhysForge/';
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
await mkdir(out,{recursive:true});
const provenance=JSON.parse(await readFile(dir+'/source-provenance.json','utf8'));
const reference=JSON.parse(await readFile(dir+'/analysis-reference.json','utf8'));
const source=await readFile(dir+'/source-air-only-len1-rep1.csv');
const normalized=await readFile(dir+'/normalized-air-only-len1-rep1.csv');
for(const f of provenance.files){
  const bytes=await readFile(dir+'/'+f.path);
  assert.equal(bytes.length,f.bytes);assert.equal(hash(bytes),f.sha256);
}
const rawLines=source.toString('utf8').trimEnd().split(/\r?\n/);
const lines=normalized.toString('utf8').trimEnd().split(/\r?\n/);
assert.equal(lines.length,6001);assert.equal(rawLines.length,6001);
assert.equal(lines[0],'source_row,time_s,angle_rad,angular_velocity_rad_s,source_is_peak');
for(let i=1;i<lines.length;i++)assert.equal(lines[i],i+','+rawLines[i]);
const header='source_row,time (s),angle (rad),angular_velocity (rad/s),source_is_peak';
const data=lines.slice(1).map(line=>line.split(',').map(Number));
assert(data.every(row=>row.every(Number.isFinite)));
const windowRows=lines.slice(1).filter(line=>Number(line.split(',')[1])<20);
assert.equal(windowRows.length,2000);
assert.deepEqual(windowRows,lines.slice(1,2001));
const full=header+'\n'+lines.slice(1).join('\n')+'\n';
const subset=header+'\n'+windowRows.join('\n')+'\n';
const manifest={schemaVersion:'physforge-l9-browser-inputs/v1',sourceSha256:hash(source),normalizedSha256:hash(normalized),sourceRows:6000,transformation:'Only unit-bearing header spelling changed; original numerical strings and source_row preserved. LF line endings.',full:{name:'L9-all-6000-observations.csv',sha256:hash(full),rows:6000},subset:{name:'L9-explicit-window-0-to-under-20s-2000-of-6000.csv',sha256:hash(subset),rows:2000,sourceRowsInclusive:[1,2000],timeSeconds:[0,19.99],selection:'Explicit predeclared time window [0,20); not automatic outlier exclusion. 4000 other observations retained in the original and full input.'},referenceFlags:[567,1286],formalUncertainty:'NOT_RUN'};
await writeFile(out+'/'+manifest.full.name,full);
await writeFile(out+'/'+manifest.subset.name,subset);
await writeFile(out+'/input-manifest.json',JSON.stringify(manifest,null,2));
const server=spawn('pnpm',['--filter','@physforge/web','preview','--host','127.0.0.1','--port','4173','--strictPort'],{stdio:'inherit',detached:process.platform!=='win32',env:{...process.env,VITE_BASE_PATH:'/PhysForge/'}});
const report={pass:false,manifest,errors:[],external:[],badResponses:[],formalUncertainty:'NOT_RUN',outlierClassification:'NOT_RUN'};
let browser,page;
try{
  let ready=false;
  for(let i=0;i<120&&!ready;i++){if(server.exitCode!==null)throw Error('preview exited');try{ready=(await fetch(root)).ok;}catch{}if(!ready)await delay(250);}
  assert(ready,'preview unavailable');
  browser=await chromium.launch({headless:true});report.browserVersion=browser.version();
  const context=await browser.newContext({viewport:{width:1440,height:900},acceptDownloads:true,serviceWorkers:'block'});
  await context.route('**/*',r=>{const u=r.request().url();if(/^https?:/.test(u)&&!u.startsWith(origin+'/')){report.external.push(u);return r.abort();}return r.continue();});
  page=await context.newPage();
  page.on('pageerror',e=>report.errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')report.errors.push(m.text());});
  page.on('response',r=>{if(r.status()>=400)report.badResponses.push(r.status()+' '+r.url());});
  await page.goto(root);await page.getByTestId('app-shell').waitFor({timeout:60000});
  const openLab=async()=>{await page.getByTestId('btn-tools-menu').click();await page.getByTestId('btn-analysis-lab-menu').click();await page.getByTestId('analysis-lab-drawer').waitFor();};
  const closeLab=async()=>{await page.getByTestId('btn-close-analysis-lab').click();await page.getByTestId('analysis-lab-drawer').waitFor({state:'hidden'});};
  const downloadText=async id=>{const pending=page.waitForEvent('download');await page.getByTestId(id).click();return readFile(await (await pending).path(),'utf8');};
  const download=async()=>JSON.parse(await downloadText('btn-lab-export-csv-fit'));
  const importCsv=async (name,text)=>{
    await page.getByTestId('lab-csv-file').setInputFiles({name,mimeType:'text/csv',buffer:Buffer.from(text)});
    await page.getByTestId('lab-csv-source').filter({hasText:name}).waitFor();
    await page.getByTestId('lab-csv-x').selectOption('time (s)');
    await page.getByTestId('lab-csv-y').selectOption('angle (rad)');
    assert((await page.getByTestId('lab-csv-source').innerText()).includes('测量来源未核实'));
  };
  const inspect=(record,text,name,count,kind)=>{
    assert.deepEqual(record.source,{kind:'imported',filename:name});
    assert.equal(record.rawCsv,text);
    assert.equal(record.rawRowCount,count);
    assert.deepEqual(record.issues,[]);
    assert.deepEqual(record.excludedRecords,[]);
    assert.deepEqual(record.selection,{x:{header:'time (s)',unit:'s'},y:{header:'angle (rad)',unit:'rad'}});
    assert.equal(record.fit.kind,kind);
    assert.equal(record.fit.samples.length,count);
    let sse=0;
    for(let i=0;i<count;i++){
      const sample=record.fit.samples[i],row=data[i];
      assert.equal(sample.record,i+2);assert(sample.x===row[1]&&sample.y===row[2],'numeric source row mismatch at '+(i+1)); // JSON numeric -0 and +0 are equivalent; rawCsv retains exact text.
      let prediction;
      if(kind==='linear')prediction=record.fit.params[0]*sample.x+record.fit.params[1];
      else{const [A,gamma,omega,phi,offset]=record.fit.params,u=sample.x-record.fit.xOrigin;prediction=A*Math.exp(-gamma*u)*Math.cos(omega*u+phi)+offset;}
      assert(Math.abs(prediction-sample.predicted)<1e-10);
      assert(Math.abs(sample.y-prediction-sample.residual)<1e-10);
      sse+=(sample.y-prediction)**2;
    }
    assert(Math.abs(Math.sqrt(sse/count)-record.fit.rmse)<1e-10);
    for(const sourceRow of manifest.referenceFlags){const sample=record.fit.samples[sourceRow-1];assert.equal(sample.record,sourceRow+1);assert.equal(sample.y,data[sourceRow-1][2]);}
    return {rows:count,excluded:record.excludedRecords.length,params:record.fit.params,units:record.fit.parameterUnits,rmse:record.fit.rmse,rSquared:record.fit.rSquared,rawSha256:hash(record.rawCsv),flaggedSourceRowsRetained:manifest.referenceFlags};
  };
  const save=async(title)=>{
    await page.getByTestId('lab-asset-title').fill(title);
    await page.getByTestId('btn-lab-save-csv').click();
    const notice=page.getByTestId('lab-asset-notice');
    await notice.filter({hasText:'已保存独立实验快照'}).waitFor({timeout:20000});
    const id=await notice.getAttribute('data-experiment-id');assert(id);return id;
  };
  const reopen=async(id,title)=>{
    await page.keyboard.press('Control+k');await page.getByTestId('command-palette-modal').waitFor();
    await page.getByTestId('command-palette-input').fill(title);
    await page.getByTestId('palette-item-vault:experiment:'+id).click();
    await page.getByTestId('analysis-lab-drawer').waitFor();
    await page.getByTestId('lab-asset-notice').filter({hasText:'已重新计算保存的 CSV'}).waitFor({timeout:30000});
    return download();
  };
  await openLab();await page.getByTestId('tab-lab-csv').click();
  await importCsv(manifest.full.name,full);
  await page.getByTestId('lab-fit-error').filter({hasText:'2000 rows'}).waitFor();
  assert((await page.getByTestId('lab-csv-quality').innerText()).includes('6000'));
  assert.equal(await page.getByTestId('btn-lab-export-csv-fit').count(),0);
  assert.equal(await page.getByTestId('csv-input-textarea').inputValue(),full);
  await page.getByTestId('lab-fit-error').scrollIntoViewIfNeeded();
  await page.screenshot({path:out+'/full-nonlinear-explicit-limit.png'});
  report.fullNonlinearLimitPreservesAllRows=true;
  await page.getByTestId('select-fit-kind').selectOption('linear');
  await page.getByTestId('lab-csv-fit').waitFor();
  const allRecord=await download();report.full=inspect(allRecord,full,manifest.full.name,6000,'linear');
  report.full.interpretation='Descriptive linear integrity/control fit only, NOT a pendulum physical model.';
  const fullTitle='L9 6000行完整数据 · 线性完整性对照（非摆模型）';
  const fullId=await save(fullTitle);
  await writeFile(out+'/full-evidence.json',JSON.stringify(allRecord,null,2));
  await importCsv(manifest.subset.name,subset);
  await page.getByTestId('select-fit-kind').selectOption('damped-harmonic');
  await page.getByTestId('lab-csv-fit').waitFor({timeout:30000});
  const fitRecord=await download();report.subset=inspect(fitRecord,subset,manifest.subset.name,2000,'damped-harmonic');
  const [A,gamma,omega]=fitRecord.fit.params;
  assert(A>0&&gamma>=0&&omega>0,'nonphysical damping fit');
  const period=2*Math.PI/omega,independentPeriod=reference.fit.periodSeconds;
  // This is a broad descriptive sanity check, not a metrological acceptance interval.
  assert(Math.abs(period/independentPeriod-1)<.05,'descriptive period differs from independent crossing fit by >=5%');
  report.subset.period=period;report.subset.independentCrossingPeriod=independentPeriod;report.subset.relativeDifference=period/independentPeriod-1;
  report.subset.interpretation='Constant-frequency damped harmonic approximation; not an exact finite-amplitude dissipative model. 5% is an audit sanity bound, not measurement uncertainty.';
  await page.getByTestId('lab-fit-parameters').scrollIntoViewIfNeeded();
  await page.screenshot({path:out+'/subset-damped-fit.png'});
  await page.getByTestId('lab-residual-row-2').click();
  assert((await page.getByTestId('lab-residual-selected').innerText()).includes('记录 2'));
  await page.getByTestId('lab-residual-summary').scrollIntoViewIfNeeded();
  await page.screenshot({path:out+'/subset-residuals.png'});
  const title='L9 显式0至20秒窗口 2000/6000 · 阻尼近似';
  const fitId=await save(title);assert.notEqual(fitId,fullId);
  const html=await downloadText('btn-lab-report-csv');assert(!/<script\b[^>]*\bsrc=/i.test(html));
  const printable=await context.newPage();await printable.setContent(html,{waitUntil:'domcontentloaded'});
  assert.deepEqual(JSON.parse(await printable.locator('#evidence-json').innerText()),fitRecord);await printable.close();
  await writeFile(out+'/subset-report.html',html);
  await writeFile(out+'/subset-evidence.json',JSON.stringify(fitRecord,null,2));
  await closeLab();await page.reload();await page.getByTestId('app-shell').waitFor({timeout:60000});
  assert.deepEqual(await reopen(fullId,fullTitle),allRecord);
  await closeLab();assert.deepEqual(await reopen(fitId,title),fitRecord);
  await page.getByTestId('lab-fit-parameters').scrollIntoViewIfNeeded();
  await page.screenshot({path:out+'/subset-vault-reopened.png'});
  report.vaultReloadRecomputedBoth=true;report.printableReportExact=true;
  assert.deepEqual(report.errors,[]);assert.deepEqual(report.external,[]);assert.deepEqual(report.badResponses,[]);
  report.pass=true;console.log('L9_MEASURED_APPLICATION: PASS',JSON.stringify(report));
}catch(error){report.failure=String(error);if(page)await page.screenshot({path:out+'/failure.png'}).catch(()=>{});throw error;}
finally{await writeFile(out+'/result.json',JSON.stringify(report,null,2));if(browser)await browser.close();try{if(process.platform==='win32')server.kill();else process.kill(-server.pid,'SIGTERM');}catch{}}
