import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {createHash} from 'node:crypto';
import {launchBrowser} from './visual-audit.mjs';

const out='artifacts/v4-e04-battery-offline', html=path.resolve(out,'em-induction-double-rod.html');
const H=b=>createHash('sha256').update(b).digest('hex'), source=fs.readFileSync(html);
assert.ok(source.length<3*1024*1024,'induction standalone classroom slice must remain below 3 MiB');
const evidence={source:process.env.GITHUB_SHA,size:source.length,htmlSha256:H(source),mode:'actual file origin and offline browser context',network:[],pageErrors:[],originals:{},steps:{}};
let browser;
try{
 browser=await launchBrowser();evidence.browser=browser.version();
 const context=await browser.newContext({viewport:{width:1280,height:720},deviceScaleFactor:1,locale:'zh-CN',offline:true,serviceWorkers:'block'});
 const page=await context.newPage();page.setDefaultTimeout(13000);
 page.on('pageerror',e=>evidence.pageErrors.push(e.message));
 page.on('request',r=>{if(/^https?:/.test(r.url()))evidence.network.push(r.url());});
 await page.addInitScript(()=>{
  window.__events=[];
  document.addEventListener('click',ev=>{const b=ev.target.closest('button');if(b)window.__events.push({text:b.textContent.trim(),preset:b.dataset.presetId??null,trusted:ev.isTrusted});},true);
 });
 await page.goto(pathToFileURL(html).href);
 const preset=page.locator('[data-preset-id=single-rod-battery-drive]');
 if(!await preset.isVisible())await page.getByTestId('sf-toggle-parameters').click();
 await preset.click();
 const canvas=page.getByTestId('sf-canvas'), clock=page.getByTestId('sf-summary-clock');
 const A=page.getByTestId('sf-scope-channel-a'),B=page.getByTestId('sf-scope-channel-b');
 await A.selectOption('current');await B.selectOption('v1');
 const wait=async(t,count)=>{
  await page.waitForFunction(([t,count])=>{
   const read=JSON.parse(document.querySelector('[data-testid=sf-canvas]')?.dataset.inductionRendered||'null');
   const c=document.querySelector('[data-testid=sf-summary-clock]');
   const plot=JSON.parse(document.querySelector('[data-testid=sf-uplot]')?.dataset.e04LastSample||'null');
   return read?.rodMode==='single'&&Math.abs(read.t-t)<1e-12&&Math.abs(Number(c?.dataset.sampleTime)-t)<1e-12&&
   plot?.channelA==='current'&&plot?.channelB==='v1'&&Math.abs(Number(plot?.t)-t)<1e-12&&plot?.count===count;
  },[t,count]);
 };
 const rec=async(name)=>{
  await page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
  const state=JSON.parse(await canvas.getAttribute('data-induction-rendered'));
  const plot=JSON.parse(await page.getByTestId('sf-uplot').getAttribute('data-e04-last-sample'));
  const b=await page.screenshot({path:path.join(out,name+'.png')});
  evidence.originals[name]=H(b);evidence.steps[name]={state,plot,summary:await clock.getAttribute('data-sample-time')};
  return {state,plot};
 };
 await wait(0,1);
 const first=await rec('01-battery-initial');
 assert.equal(first.state.current,3);assert.equal(first.state.v1,0);assert.equal(first.state.x1,1);assert.equal(first.plot.a,3);assert.equal(first.plot.b,0);
 const step=page.getByRole('button',{name:'单步',exact:true});
 await step.click();await wait(1/60,2);await rec('02-battery-step');
 await step.click();await wait(2/60,3);
 const later=await rec('03-battery-two-steps');
 const t=2/60, I=3*Math.exp(-t/4), v=4*(1-Math.exp(-t/4)), x=1+4*t-16*(1-Math.exp(-t/4));
 assert.ok(Math.abs(later.state.current-I)<5e-5&&Math.abs(later.state.v1-v)<5e-5&&Math.abs(later.state.x1-x)<5e-5);
 assert.equal(later.plot.a,later.state.current);assert.equal(later.plot.b,later.state.v1);
 await page.getByRole('button',{name:'复位',exact:true}).click();await wait(0,1);
 assert.deepEqual(await rec('04-battery-reset'),first);
 assert.ok((await page.getByTestId('sf-play-pause').innerText()).includes('运行'));
 evidence.origin=await page.evaluate(()=>location.protocol);evidence.offline=await page.evaluate(()=>!navigator.onLine);
 evidence.events=await page.evaluate(()=>window.__events);
 assert.equal(evidence.origin,'file:');assert.equal(evidence.offline,true);
 assert.equal(evidence.events.filter(e=>e.trusted&&e.text==='单步').length,2);
 assert.ok(evidence.events.some(e=>e.trusted&&e.text==='复位'));
 assert.equal(evidence.network.length,0);assert.equal(evidence.pageErrors.length,0);
 evidence.status='PASS_SINGLE_BATTERY_ACTUAL_LOCAL_FILE_CLOCK_CANVAS_PLOT_AND_RESET';
}catch(e){evidence.error=e.stack;throw e}
finally{
 fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(evidence,null,2)+'\n');
 if(browser)await browser.close();
}
