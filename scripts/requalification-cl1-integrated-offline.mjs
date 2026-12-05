import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {gzipSync} from 'node:zlib';
import {chromium} from 'playwright';

const models={
  N01:{id:'modern-photoelectric-compton',preset:'photoelectric-sodium-violet',select:'sf-f03-presets',marker:'quantumRendered'},
  N02:{id:'modern-rutherford-bohr',preset:'rutherford-gold-foil-scatter',select:'sf-f04-presets',marker:'atomicRendered'},
  O01:{id:'optics-wave-interference',preset:'wedge-zero-angle',select:'sf-o01-presets',marker:'waveOpticsRendered'},
  S01:{id:'stse-tokamak-magnetic-mirror',preset:'mirror-trapped-bounce'}
};
const code=process.argv[2],spec=models[code];
assert.ok(spec,'select one exactly scoped code');
const source=process.env.CL1_PRODUCT,actual=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8',cwd:'product'}).trim();
assert.equal(source,actual,'single-file must use exact candidate, not audit HEAD');
const out=path.resolve('artifacts/cl1-evidence/offline-'+code),name=spec.id+'.html',file=path.join(out,name);
fs.mkdirSync(out,{recursive:true});
const b=fs.readFileSync(file),hash=v=>createHash('sha256').update(v).digest('hex');
const row={code,model:spec.id,preset:spec.preset,key:code+'-standalone',html:{file:name,bytes:b.length,gzip:gzipSync(b).length,sha256:hash(b)},
  errors:[],images:[],formulas:[],checks:{}};
const report={source,code,kind:'offline',note:'Exact source; genuine local file:// and network disabled in Chromium. Default/default-nearby lesson tests only, no native hardware claim.',
  auditCommit:process.env.GITHUB_SHA,runId:process.env.GITHUB_RUN_ID,runnerImage:process.env.ImageOS,runnerImageVersion:process.env.ImageVersion,rows:[row]};
const write=()=>fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
const pick=(p,k)=>p.getByTestId(k);
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
async function snap(p,n){
  await settle(p);
  const nn=code+'-'+n+'.png', image=await p.screenshot({path:path.join(out,nn)});
  row.images.push({file:nn,sha256:hash(image),dims:[image.readUInt32BE(16),image.readUInt32BE(20)]});
}
async function showPanel(p){
  const t=pick(p,'sf-toggle-parameters');
  if(await t.getAttribute('aria-expanded')!=='true')await t.click();
  assert.equal(await t.getAttribute('aria-expanded'),'true');
}
async function formulas(p){
  await settle(p);
  const f=await p.locator('.katex').evaluateAll(rows=>rows.map(e=>e.querySelector('annotation')?.textContent||null));
  assert.ok(f.length>=1&&f.some(x=>x?.trim())&&!await p.locator('.katex-error').count(),'offline formula should have real KaTeX annotation and no error markup');
  row.formulas.push(f);
}
async function frozenMotion(p){
  const b0=Number(await pick(p,'sf-summary-clock').getAttribute('data-sample-time'));
  const play=pick(p,'sf-play-pause'),step=p.getByRole('button',{name:'单步',exact:true});
  assert.equal(b0,0);
  await step.click();
  const wait=t=>p.waitForFunction(n=>Number(document.querySelector('[data-testid="sf-summary-clock"]')?.dataset.sampleTime)>n,t);
  await wait(0);
  const once=Number(await pick(p,'sf-summary-clock').getAttribute('data-sample-time'));
  assert.ok(once>0&&once<.05);
  await play.click();await wait(once+.09);
  await play.click();await settle(p);
  const stable=Number(await pick(p,'sf-summary-clock').getAttribute('data-sample-time'));
  await p.waitForTimeout(160);
  assert.equal(Number(await pick(p,'sf-summary-clock').getAttribute('data-sample-time')),stable);
  await p.getByRole('button',{name:'复位',exact:true}).click();await settle(p);
  assert.equal(Number(await pick(p,'sf-summary-clock').getAttribute('data-sample-time')),0);
  row.checks.motion={oneStep:once,runPause:stable,reset:0};
}
const browser=await chromium.launch({headless:true,...(process.env.CL1_CHROME==='1'?{channel:'chrome'}:{})});
try{
  report.browser=browser.version();
  const ctx=await browser.newContext({offline:true,serviceWorkers:'block',viewport:{width:1024,height:571},locale:'zh-CN'});
  const p=await ctx.newPage();p.setDefaultTimeout(12000);
  p.on('pageerror',e=>row.errors.push('pageerror:'+e.message));
  p.on('console',m=>{if(m.type()==='error')row.errors.push('console:'+m.text());});
  p.on('request',r=>{if(/^https?:/.test(r.url()))row.errors.push('network:'+r.url());});
  await p.goto(pathToFileURL(file).href,{waitUntil:'load'});
  assert.ok(p.url().startsWith('file:'));
  assert.equal(await pick(p,'singlefile-shell').getAttribute('data-model-id'),spec.id);
  const c=pick(p,'sf-canvas');await c.waitFor();
  assert.ok(await c.evaluate(e=>e.width>=100&&e.height>=100));
  await showPanel(p);
  await formulas(p);await snap(p,'initial');
  const read=()=>c.evaluate((el,k)=>JSON.parse(el.dataset[k]||'null'),spec.marker);
  if(code==='N01'){
    const sel=pick(p,spec.select);assert.equal(await sel.inputValue(),spec.preset);
    assert.ok(await pick(p,'sf-play-pause').isDisabled());
    const a=await read();
    const voltage=pick(p,'sf-param-anodeVoltageV');
    await voltage.fill('.1');await settle(p);
    const z=await read();
    assert.equal(z.anodeVoltageV,.1);assert.ok(z.currentMa>a.currentMa&&z.t===0);
    assert.equal(z.stoppingVoltageV,a.stoppingVoltageV);
    row.checks.photoelectric={before:a.currentMa,after:z.currentMa};
    await sel.selectOption('compton-backscatter');await settle(p);
    const s=await read();assert.equal(s.scatterAngleDeg,180);
    assert.ok(Math.abs(s.deltaLambdaPm-4.85262048)<1e-6&&s.recoilAngleDefined===1);
    row.checks.compton={deltaLambdaPm:s.deltaLambdaPm,recoilAngle:s.recoilAngleDeg};
  }else if(code==='N02'){
    const sel=pick(p,spec.select);assert.equal(await sel.inputValue(),spec.preset);
    await frozenMotion(p);
    await sel.selectOption('bohr-balmer-ensemble-vs-single');await settle(p);
    const a=await read();assert.equal(a.populationMode,'ensemble');
    const control=pick(p,'sf-param-populationMode');
    await control.selectOption('single-atom');await settle(p);
    const s=await read();assert.equal(s.populationMode,'single-atom');
    assert.equal(s.bohrLinesCount,s.excitedLevelN-1);assert.ok(s.bohrLinesCount<a.bohrLinesCount);
    assert.ok(await pick(p,'sf-play-pause').isDisabled());
    row.checks.population={from:a.bohrLinesCount,to:s.bohrLinesCount};
  }else if(code==='O01'){
    const sel=pick(p,spec.select);assert.equal(await sel.inputValue(),spec.preset);
    const before=await read();
    assert.equal(before.wedgeAngleDeg,0);assert.equal(before.centerIntensity,0);
    assert.ok(await pick(p,'sf-play-pause').isDisabled());
    const ch=p.getByRole('checkbox',{name:'两反射束相对相移 π',exact:true});
    await ch.uncheck();await settle(p);
    const after=await read();assert.equal(after.centerIntensity,1);
    assert.equal(after.wedgeFringeSpacingMm,undefined);assert.equal(after.outerTime,0);
    row.checks.phase={from:before.centerIntensity,to:after.centerIntensity,periodicSpacing:'undefined'};
  }else{
    // The single-file copy is a 2D teaching view, not a real device or a substitute for online 3D.
    await frozenMotion(p);
    row.checks.projection='2D classroom slice only';
  }
  await formulas(p);await snap(p,'interacted');
  assert.deepEqual(row.errors,[]);
}catch(e){row.errors.push(String(e.stack??e));process.exitCode=1;}
finally{write();await browser.close();}
console.log('CL1_OFFLINE '+JSON.stringify({code,source,html:row.html,checks:row.checks,images:row.images.length,errors:row.errors.map(e=>e.split('\n')[0])}));
