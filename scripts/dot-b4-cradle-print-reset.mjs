import fs from 'node:fs';
import assert from 'node:assert/strict';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const out='artifacts/b4-cradle-print-reset',model='builder-mechanics-lab',preset='newtons-cradle-chain',prior='retained-cradle/real-cradle-stock.html';
fs.mkdirSync(out,{recursive:true});const r={source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),status:'HOLD',requests:[],errors:[]};
const sum=b=>createHash('sha256').update(b).digest('hex');
const snap=async(p,n)=>{const f=n+'.png',buf=await p.screenshot();fs.writeFileSync(path.join(out,f),buf);return{f,sha256:sum(buf)}};
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;for(let n=0;n<4;n++)await new Promise(requestAnimationFrame);});
const state=(p,id)=>p.getByTestId(id).evaluate(c=>JSON.parse(c.dataset.b4Rendered||'null'));
let browser,server;
try{
 const known=fs.readFileSync(prior);assert.equal(sum(known),'6f665f10011583b7c9eb82464d7182485fd8b3afb479c25dd16f84fc65ce5c7a');r.olderFile={bytes:known.length,sha256:sum(known)};
 browser=await launchBrowser();
 const o=await browser.newContext({viewport:{width:1280,height:800},locale:'zh-CN',offline:true,serviceWorkers:'block'}),f=await o.newPage();
 f.on('pageerror',e=>r.errors.push(e.message));await f.route(/^https?:\/\//,z=>{r.requests.push(z.request().url());return z.abort();});
 await f.goto(pathToFileURL(path.resolve(prior)).href);const fc=f.getByTestId('sf-canvas');await fc.waitFor();
 await settle(f);
 const first=await state(f,'sf-canvas');assert.equal(first.t,0);assert.equal(first.scenario,'newtons-cradle');r.file={actualAtRest:await snap(f,'exact-offline-ready-starter')};
 const step=f.getByRole('button',{name:'单步',exact:true});await step.press('Enter');await f.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=sf-canvas]').dataset.b4Rendered).t>0);await settle(f);
 r.file.step=await state(f,'sf-canvas');assert.ok(Math.abs(r.file.step.t-1/60)<1e-8);assert.equal(r.file.step.rapierActive,1);
 const ex=f.getByRole('button',{name:'展开示波器',exact:true});if(await ex.count()&&await ex.isVisible())await ex.click();
 let axes=f.getByTestId('sf-scope-channels');
 if(await axes.isVisible()){
   const a=f.getByTestId('sf-scope-channel-a'),b=f.getByTestId('sf-scope-channel-b');
   const get=async v=>v.locator('option').evaluateAll(x=>x.map(q=>[q.value,q.textContent]));
   r.file.channels={a:await get(a),b:await get(b)};
   const pair=r.file.channels.a.filter(z=>/kineticEnergy|totalMomentumX/.test(z[0]));
   if(pair.length===2){await a.selectOption(pair[0][0]);await b.selectOption(pair[1][0]);await settle(f);assert.deepEqual(await state(f,'sf-canvas'),r.file.step);r.file.axes=await snap(f,'exact-file-mixed-units-hold');}
 }
 await f.getByRole('button',{name:'复位',exact:true}).click();await settle(f);
 r.file.after=await state(f,'sf-canvas');assert.equal(r.file.after.rapierActive,1);const physical=({rapierActive,...rest})=>rest;assert.deepEqual(physical(r.file.after),physical(first));r.file.reset=await snap(f,'exact-old-file-ready-reset');await o.close();
 const h=await startDistServer();server=h.server;const wc=await browser.newContext({viewport:{width:1280,height:720},locale:'zh-CN',acceptDownloads:true}),w=await wc.newPage();w.on('pageerror',e=>r.errors.push(e.message));
 await w.goto(h.origin+'/PhysForge/?model='+model);await w.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
 await w.getByTestId('preset-select').selectOption(preset);
 await w.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]').dataset.b4Rendered||'null')?.scenario==='newtons-cradle');
 const play=w.getByTestId('topbar').getByTestId('btn-play-pause');await play.click();
 await w.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]').dataset.b4Rendered||'null')?.t>=2.15);await play.click();await settle(w);
 r.worksheetState=await state(w,'simulation-canvas');assert.ok(r.worksheetState.lastBallVx>2.9&&r.worksheetState.t>2.13);
 await w.getByTestId('btn-export-studio').click();const box=w.getByTestId('svg-preview-box');await box.locator('svg').waitFor();
 const dl=w.waitForEvent('download');await w.getByTestId('btn-download-svg').click();const dst=path.join(out,'cradle-after-rail-fully-visible.svg');await(await dl).saveAs(dst);const buf=fs.readFileSync(dst);
 r.print=await box.evaluate((b,xml)=>{
  const doc=new DOMParser().parseFromString(xml,'image/svg+xml').documentElement,view=doc.getAttribute('viewBox').split(/\s+/).map(Number);
  const circles=[...doc.querySelectorAll('circle')].map(x=>({x:+x.getAttribute('cx'),y:+x.getAttribute('cy'),rad:+x.getAttribute('r')}));
  return {view,circles,lineCount:doc.querySelectorAll('line').length,preview:b.querySelector('svg')?.querySelectorAll('circle').length};
 },buf.toString('utf8'));
 assert.equal(r.print.circles.length,4);assert.equal(r.print.preview,4);
 for(const x of r.print.circles)assert.ok(x.x-x.rad>=r.print.view[0]+2&&x.x+x.rad<=r.print.view[2]-2&&x.y-x.rad>=r.print.view[1]+2&&x.y+x.rad<=r.print.view[3]-2,JSON.stringify(r.print));
 const last=r.print.circles.at(-1);assert.ok(last.y>r.print.circles[0].y+8);r.print.sha256=sum(buf);r.print.png=await snap(w,'true-svg-all-four-visible-after-rail');
 assert.deepEqual(r.errors,[]);assert.deepEqual(r.requests,[]);r.status='PASS_SCOPED';
}catch(e){r.error=String(e.stack??e);process.exitCode=1;}
finally{await browser?.close();await new Promise(z=>server?.close(z)??z());fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify({status:r.status,error:r.error,file:r.olderFile?.bytes,print:r.print}));}
