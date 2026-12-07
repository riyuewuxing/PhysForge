import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from '../../../scripts/visual-audit.mjs';
const model='stse-em-devices-suite',out='artifacts/recovery-chat02-t2-s02-grid';
const cases=[
 ['cyclotron-classic-vs-rel',{particleSpeedMps:200000,chargeC:1.602176634e-19,massKg:1.67262192369e-27,hallDensityPerM3:1e24}],
 ['hall-electron-vs-hole',{particleSpeedMps:100000,chargeC:1.602176634e-19,massKg:1.67262192369e-27,hallDensityPerM3:2e24}],
 ['mhd-peak-power',{particleSpeedMps:1200,chargeC:1.602176634e-19,massKg:1.67262192369e-27,hallDensityPerM3:1e24}],
 ['velocity-selector-spectrometer',{particleSpeedMps:200000,chargeC:1.602176634e-19,massKg:3.34e-27,hallDensityPerM3:1e24}],
 ['cyclotron-gap-classroom',{particleSpeedMps:200000,chargeC:1.602176634e-19,massKg:1.67262192369e-27,hallDensityPerM3:2e24}],
 ['flowmeter-open-circuit',{particleSpeedMps:100,chargeC:1.602176634e-19,massKg:1.67262192369e-27,hallDensityPerM3:2e24}]
];
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),hash=b=>createHash('sha256').update(b).digest('hex');
assert.equal(source,process.env.GITHUB_SHA);assert.equal(fs.existsSync('simulations/stse-em-launch-regen-brake'),false);
const build=JSON.parse(fs.readFileSync('apps/web/dist/t02-build-provenance.json'));assert.equal(build.source,source);
fs.mkdirSync(out,{recursive:true});const report={source,build,rows:[],external:[],errors:[],status:'HOLD'};
const save=()=>fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));
const {server,origin}=await startDistServer(),browser=await launchBrowser();
try{
 for(const [id,expected] of cases){
 const row={id,expected,actual:{},status:'HOLD',issues:[]};report.rows.push(row);
 const ctx=await browser.newContext({viewport:{width:1440,height:900},locale:'zh-CN',serviceWorkers:'block'}),page=await ctx.newPage();
 page.on('pageerror',e=>report.errors.push({id,message:e.message}));page.on('request',r=>{if(/^https?:/.test(r.url())&&new URL(r.url()).origin!==new URL(origin).origin)report.external.push(r.url());});
 try{
  await page.goto(origin+'/PhysForge/?model='+model+'&preset='+id,{waitUntil:'networkidle'});
  await page.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
  if(!await page.getByTestId('btn-close-parameter-panel').isVisible())await page.getByTestId('rail-btn-parameters').click();
  await selectPreset(page,id,true);
  const detail=page.locator('details summary').filter({hasText:'更多参数与图层'}).first();
  if(await detail.count()&&!await detail.evaluate(e=>e.parentElement.open))await detail.click();
  for(const [key,value] of Object.entries(expected)){
   const input=page.getByTestId('param-slider-'+key),caption=page.getByTestId('param-value-'+key);
   await input.waitFor({state:'attached'});
   const actual=Number(await input.inputValue()),label=(await caption.textContent()).trim();
   row.actual[key]={actual,label,step:await input.getAttribute('step')};
   if(Math.abs(actual-value)>Math.abs(value)*1e-12)row.issues.push({key,value,actual,reason:'native range rounding'});
   const shown=Number(label.split(/\s/)[0]);
   if(!Number.isFinite(shown)||Math.abs(shown-value)>Math.abs(value)*1e-5)row.issues.push({key,value,label,reason:'caption differs from physical parameter'});
  }
  const name=id+'-grid.png',bytes=await page.screenshot({path:path.join(out,name)});row.file={name,sha256:hash(bytes)};
  row.status=row.issues.length?'HOLD_GRID':'PASS_SCOPED';
 }catch(e){row.error=String(e.stack??e);}finally{await ctx.close();save();}
 }
 report.status=report.rows.length===6&&report.rows.every(r=>r.status==='PASS_SCOPED')&&!report.external.length&&!report.errors.length?'PASS_SCOPED':'HOLD';
 assert.equal(report.status,'PASS_SCOPED');
}finally{await browser.close();await new Promise(r=>server.close(r));save();}
