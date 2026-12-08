import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { launchBrowser } from './visual-audit.mjs';

// B2: one low-voltage ideal classroom source/load, no unsafe or excluded scope.
const model='builder-circuit-mna';
const preset='closed-circuit-max-power';
const target=path.resolve('artifacts/direct-offline-html/b2-maximum-power.html');
const out='artifacts/dot-direct-b2-power-file';
const report={source:process.env.GITHUB_SHA,model,preset,transport:'disconnected file://',status:'HOLD',images:[],errors:[],checks:[]};
const sha=b=>createHash('sha256').update(b).digest('hex');
fs.mkdirSync(out,{recursive:true});
const browser=await launchBrowser();
const context=await browser.newContext({viewport:{width:1440,height:900},offline:true,locale:'zh-CN',serviceWorkers:'block',hasTouch:true});
const page=await context.newPage(); page.setDefaultTimeout(12000);
page.on('pageerror',x=>report.errors.push(x.message));
page.on('console',x=>{if(x.type()==='error')report.errors.push(x.text());});
page.on('request',req=>{if(/^https?:/.test(req.url()))report.errors.push('external network from disconnected export');});
const field=key=>page.getByTestId('sf-param-'+key);
const anchor=page.getByTestId('direct-scalar-circuit-source');
const read=()=>page.getByTestId('sf-canvas').evaluate(el=>JSON.parse(el.dataset.b2Rendered||'null'));
const close=(a,b,name,t=1e-7)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=t,name+': '+a+' != '+b);
const shot=async name=>{const file=name+'.png';const b=await page.screenshot({path:out+'/'+file});report.images.push({file,sha256:sha(b),bytes:b.length});};
async function waitState(e,r,load){
  const i=e/(r+load),u=load*i,p=u*i,eta=load/(r+load);
  await page.waitForFunction(i=>{
    const state=JSON.parse(document.querySelector('[data-testid="sf-canvas"]')?.dataset.b2Rendered||'null');
    return state&&Math.abs(state.totalCurrent-i)<1e-7;
  },i);
  const state=await read();
  assert.equal(state.topology,'closed-power');
  close(state.totalCurrent,i,'actual rendered I');
  close(state.terminalVoltage,u,'actual terminal voltage');
  close(state.outputPower,p,'actual output power');
  close(state.efficiency,eta,'actual efficiency');
  close(state.t,0,'input edit must not advance time');
  return {inputs:{e,r,load},state,independent:{i,u,p,eta}};
}
async function edit(key,value){
  if(!await page.getByTestId('direct-scalar-value-'+key).count())await anchor.tap();
  const input=page.getByTestId('direct-scalar-value-'+key);
  await input.fill(String(value));
  await input.locator('xpath=..').getByRole('button',{name:'应用'}).tap();
  await page.waitForFunction(({key,value})=>Number(document.querySelector('[data-testid="sf-param-'+key+'"]')?.value)===value,{key,value});
}
try{
  const bytes=fs.readFileSync(target);report.offlineFile={bytes:bytes.length,sha256:sha(bytes)};
  await page.goto(pathToFileURL(target).href);
  close(Number(await field('emf').inputValue()),12,'stock E');
  close(Number(await field('internalR').inputValue()),2,'stock r');
  close(Number(await field('sliderR').inputValue()),2,'stock load');
  report.checks.push(await waitState(12,2,2));
  await edit('emf',14);
  report.checks.push(await waitState(14,2,2));
  await edit('internalR',3);
  report.checks.push(await waitState(14,3,2));
  if(await page.getByTestId('direct-scalar-value-emf').count())await anchor.tap();
  await field('emf').focus();
  await page.keyboard.press('ArrowLeft');
  close(Number(await field('emf').inputValue()),13,'actual inspector keyboard edit of same parameter');
  report.checks.push(await waitState(13,3,2));
  await anchor.tap();
  close(Number(await page.getByTestId('direct-scalar-value-emf').inputValue()),13,'local editor reflects inspector input');
  await shot('offline-source-two-way-physical');
  assert.deepEqual(report.errors,[]);
  report.status='PASS_SCOPED';
}catch(e){report.failure=String(e.stack??e);await shot('failure').catch(()=>{});process.exitCode=1;}
finally{fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));await browser.close();}
