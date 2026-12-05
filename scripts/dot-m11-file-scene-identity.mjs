import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';import {pathToFileURL} from 'node:url';import {launchBrowser} from './visual-audit.mjs';
const pth=path.resolve('artifacts/v4-m11-file-scene-identity'),f=n=>path.join(pth,n);
const report={run:process.env.GITHUB_RUN_ID,source:process.env.GITHUB_SHA,cases:[]};
const sha=b=>createHash('sha256').update(b).digest('hex');
const scene=fs.readFileSync('forced-original/forced-user-scene.json');
assert.equal(sha(scene),'c8d8a944034b5eef6115f90f16a4b4174423f08b46715840c6a5f251a91bc2d3');
const browser=await launchBrowser();
try{
 for(const [name,selected] of [['exact-forced-legible.html',[]],['explicit-stock.html',['forced-resonance-peak']]]){
  const c=await browser.newContext({viewport:{width:1280,height:800},offline:true,serviceWorkers:'block',locale:'zh-CN'});
  const p=await c.newPage(),r={name,network:[],errors:[],sha:sha(fs.readFileSync(f(name)))};report.cases.push(r);
  p.on('pageerror',e=>r.errors.push(e.message));p.on('request',e=>{if(/^https?:/.test(e.url()))r.network.push(e.url());});
  await p.goto(pathToFileURL(f(name)).href);await p.getByTestId('sf-canvas').waitFor();
  await p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
  const collect=async()=>({active:await p.locator('[data-preset-id][aria-pressed=true]').evaluateAll(a=>a.map(e=>e.dataset.presetId)),physics:JSON.parse(await p.getByTestId('sf-canvas').getAttribute('data-shm-rendered'))});
  r.initial=await collect();
  r.png={name:name+'.png',sha:sha(await p.screenshot({path:f(name+'.png')}))};
  assert.deepEqual(r.initial.active,selected);assert.equal(r.initial.physics.mode,'forced-resonance');assert.equal(r.initial.physics.driveOmega,3.065);assert.equal(r.initial.physics.t,0);
  if(!selected.length){await p.locator('[data-preset-id="forced-resonance-peak"]').click();r.clicked=await collect();assert.deepEqual(r.clicked.active,['forced-resonance-peak']);assert.deepEqual(r.clicked.physics,r.initial.physics);}
  assert.deepEqual(r.errors,[]);assert.deepEqual(r.network,[]);await c.close();
 }
}finally{fs.writeFileSync(f('report.json'),JSON.stringify(report,null,2)+'\n');await browser.close();}
