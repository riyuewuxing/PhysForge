import fs from 'node:fs';
import assert from 'node:assert/strict';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from '../../../scripts/visual-audit.mjs';
const dist='apps/web/dist',out='artifacts/chat02-t03-rutherford-late',sha=b=>createHash('sha256').update(b).digest('hex');
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),build=JSON.parse(fs.readFileSync(dist+'/t02-build-provenance.json'));
const walk=p=>fs.readdirSync(p,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{const f=path.join(p,e.name);return e.isDirectory()?walk(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),sha(fs.readFileSync(f))]];});
assert.equal(build.distSha256,sha(JSON.stringify(walk(dist))));assert.equal(build.source,source);
const groups={
 'modern-photoelectric-compton':['photoelectric-sodium-violet','photoelectric-red-below-cutoff','photoelectric-shutter-closed','photoelectric-same-frequency-bright','photoelectric-high-energy-stopped','compton-molybdenum-90deg','compton-forward-zero','compton-backscatter','compton-short-xray'],
 'modern-rutherford-bohr':['rutherford-gold-foil-scatter','bohr-balmer-ensemble-vs-single','bohr-photon-vs-electron-excitation'],
 'stse-tokamak-magnetic-mirror':['mirror-trapped-bounce','mirror-loss-cone-escape','tokamak-helical-confinement']
};

const rows=[],errors=[],external=[];fs.mkdirSync(out,{recursive:true});
const {server,origin}=await startDistServer();let browser;
const save=()=>fs.writeFileSync(out+'/report.json',JSON.stringify({source,build,rows,errors,external},null,2));
try{
 browser=await launchBrowser();
 for(const [model,ids] of [['modern-rutherford-bohr',['rutherford-gold-foil-scatter']]]){
 const ctx=await browser.newContext({viewport:{width:1440,height:900},locale:'zh-CN',serviceWorkers:'block',acceptDownloads:true});
 const page=await ctx.newPage();page.setDefaultTimeout(15000);
 page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))external.push(r.url());});
 try{
 await page.goto(origin+'/PhysForge/?model='+model,{waitUntil:'networkidle'});
 await page.waitForFunction(m=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===m,model);
 const read=()=>page.evaluate(()=>{const el=document.querySelector('[data-testid=simulation-canvas]');const raw=el?.dataset.quantumRendered||el?.dataset.atomicRendered||el?.dataset.s01Rendered;return raw?JSON.parse(raw):null;});
 for(const id of ids){
 const row={model,id,status:'HOLD',issues:[]};rows.push(row);
 try{
 if(!await page.getByTestId('preset-select').count())await page.getByTestId('rail-btn-parameters').click();
 await selectPreset(page,id,true);
 await page.waitForFunction(()=>{const c=document.querySelector('[data-testid=simulation-canvas]');const r=c?.dataset.quantumRendered||c?.dataset.atomicRendered||c?.dataset.s01Rendered;if(!r)return false;const s=JSON.parse(r);return (s.outerTime??s.t)===0;});
 await page.waitForTimeout(150);const init=await read();row.initial=init;
 const play=page.getByTestId('topbar').getByTestId('btn-play-pause');await play.click();row.samples=[];
 for(const target of [.25,.75,1.5,2.25,3]){await page.waitForFunction(t=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.atomicRendered||'null')?.t>=t,target,{timeout:15000});const q=await read();assert.ok(Math.abs(q.sampleTime22-q.t/3*q.timeOfFlight22)<1e-8);assert.ok(q.energyDriftRel<1e-6&&q.angularMomentumDriftRel<1e-8&&q.maxPositionErrorFm<1e-5);const radius=Math.hypot(q.sampleXfm,q.sampleYfm);assert.ok(Math.abs(radius-q.currentDistanceFm)<1e-8);row.samples.push(q);}
 const state=await read();assert.equal(state.t,3);assert.ok(Math.abs(state.currentDistanceFm-init.currentDistanceFm)<1e-5);assert.ok(Math.hypot(state.sampleXfm-init.sampleXfm,state.sampleYfm-init.sampleYfm)>100);row.state=state;row.lateFile=id+'--late.png';row.lateSha256=sha(await page.screenshot({path:out+'/'+row.lateFile}));
 await page.getByTestId('btn-export-studio').click();const preview=page.getByTestId('svg-preview-box');await preview.waitFor();
 row.previewFile=id+'--preview.png';row.previewSha256=sha(await preview.screenshot({path:out+'/'+row.previewFile}));
 const download=page.waitForEvent('download');await page.getByTestId('btn-download-svg').click();const file=await download;row.svgFile=id+'.svg';await file.saveAs(out+'/'+row.svgFile);
 const svg=fs.readFileSync(out+'/'+row.svgFile,'utf8');row.svgSha256=sha(svg);assert.doesNotMatch(svg,/NaN|Infinity/);
 const native=await ctx.newPage();
 try{
 await native.setContent('<style>html,body{margin:0;padding:0}svg{display:block}</style>'+svg);await native.evaluate(()=>document.fonts.ready);
 const structure=await native.evaluate(()=>{const root=document.querySelector('svg'),r=root.getBoundingClientRect();return {width:r.width,height:r.height,elements:[...root.children].filter(e=>!['title','defs'].includes(e.localName)).map(e=>{const b=e.getBBox();return {tag:e.localName,attrs:Object.fromEntries([...e.attributes].map(a=>[a.name,a.value])),text:e.textContent,b:{left:b.x,top:b.y,right:b.x+b.width,bottom:b.y+b.height}};})};});
 await native.setViewportSize({width:Math.ceil(structure.width),height:Math.ceil(structure.height)});
 row.nativeFile=id+'--native.png';row.nativeSha256=sha(await native.screenshot({path:out+'/'+row.nativeFile}));row.structure=structure;
 const texts=structure.elements.filter(e=>e.tag==='text');assert.ok(texts.length>=8);
 for(const t of texts){if(t.b.left<1||t.b.right>structure.width-1||t.b.top<1||t.b.bottom>structure.height-1)row.issues.push({type:'clip',t});if(Number(t.attrs['font-size'])<16)row.issues.push({type:'small text',t});}
 for(let i=0;i<texts.length;i++)for(let j=i+1;j<texts.length;j++){const a=texts[i].b,b=texts[j].b;if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1)row.issues.push({type:'glyph overlap',a:texts[i].text,b:texts[j].text});}
 }finally{await native.close();await page.getByTestId('btn-close-export-studio').click();}
 assert.deepEqual(await read(),state,'export changed paused physical state');await page.getByTestId('topbar').getByTestId('btn-reset').click();await page.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]').dataset.atomicRendered).t===0);assert.deepEqual(await read(),init);row.status=row.issues.length?'HOLD':'PASS_SCOPED';
 }catch(e){row.issues.push(String(e.stack??e));await page.getByTestId('btn-close-export-studio').click({timeout:1000}).catch(()=>{});}
 finally{save();}
 }
 }finally{await ctx.close();}
 }
 assert.equal(rows.length,1);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.ok(rows.every(r=>r.status==='PASS_SCOPED'),'native visual gate HOLD');
}finally{save();await browser?.close();await new Promise(resolve=>server.close(resolve));}
