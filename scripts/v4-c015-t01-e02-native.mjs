import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from './visual-audit.mjs';
const dist='apps/web/dist',out='artifacts/c015-t01-e02-native-capacitor',sha=b=>createHash('sha256').update(b).digest('hex');
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),build=JSON.parse(fs.readFileSync(dist+'/t02-build-provenance.json','utf8'));
const walk=p=>fs.readdirSync(p,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{const f=path.join(p,e.name);return e.isDirectory()?walk(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),sha(fs.readFileSync(f))]];});
assert.equal(build.distSha256,sha(JSON.stringify(walk(dist))));assert.equal(build.source,source);assert.equal(build.run,process.env.GITHUB_RUN_ID);
const ids=['millikan-oil-drop-balance','top-plate-grounded-potential','millikan-free-fall','millikan-rise-contact','capacitor-reversed-polarity','capacitor-reference-double-gap'];
const errors=[],external=[],rows={};fs.mkdirSync(out,{recursive:true});
const {server,origin}=await startDistServer();let browser;
const save=()=>fs.writeFileSync(out+'/report.json',JSON.stringify({source,build,rows,errors,external},null,2));
try{
 browser=await launchBrowser();
 const page=await browser.newPage({viewport:{width:1280,height:720},locale:'zh-CN',serviceWorkers:'block'});
 page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))external.push(r.url());});
 await page.goto(origin+'/PhysForge/?model=em-capacitor-millikan',{waitUntil:'networkidle'});
 await page.waitForFunction(()=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId==='em-capacitor-millikan');
 const canvas=page.getByTestId('simulation-canvas'),read=()=>canvas.evaluate(c=>JSON.parse(c.dataset.capacitorRendered));
 const play=page.locator('[data-testid="topbar"] [data-testid="btn-play-pause"]');
 for(const id of ids){
  await selectPreset(page,id,true);
  await page.waitForFunction(id=>document.querySelector('[data-testid="preset-select"]')?.value===id&&JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.capacitorRendered||'null')?.t===0,id);
  const capture=async(phase,state)=>{
   const key=id+'--'+phase;
   await page.getByTestId('btn-export-studio').click();
   const preview=page.getByTestId('svg-preview-box');await preview.waitFor({state:'visible'});
   const previewSha=sha(await preview.screenshot({path:out+'/'+key+'--preview.png'}));
   const download=page.waitForEvent('download');await page.getByTestId('btn-download-svg').click();const file=await download;await file.saveAs(out+'/'+key+'.svg');
   const svg=fs.readFileSync(out+'/'+key+'.svg','utf8');assert.doesNotMatch(svg,/NaN|Infinity/);
   const native=await browser.newPage({viewport:{width:960,height:680},deviceScaleFactor:1});
   let structure,nativeSha;
   try{await native.setContent('<style>html,body{margin:0;padding:0}svg{display:block}</style>'+svg);await native.evaluate(()=>document.fonts.ready);
   structure=await native.evaluate(()=>{const root=document.querySelector('svg'),r=root.getBoundingClientRect();return {width:r.width,height:r.height,elements:[...root.children].filter(e=>!['title','defs'].includes(e.localName)).map(e=>{const b=e.getBBox();return {tag:e.localName,attrs:Object.fromEntries([...e.attributes].map(a=>[a.name,a.value])),text:e.textContent,b:{left:b.x,top:b.y,right:b.x+b.width,bottom:b.y+b.height}};})};});
   nativeSha=sha(await native.screenshot({path:out+'/'+key+'--native.png'}));}finally{await native.close();await page.getByTestId('btn-close-export-studio').click();}
   const elems=structure.elements.slice(1),texts=elems.filter(e=>e.tag==='text'),geom=elems.filter(e=>e.tag!=='text'&&!(e.tag==='line'&&e.attrs['stroke-width']==='1'));
   const issues=[],has=t=>texts.some(e=>e.text.includes(t));
   assert.equal(structure.width,960);assert.equal(structure.height,680);
   for(const t of texts)if(Number(t.attrs['font-size'])<18||t.b.left<12||t.b.right>948||t.b.top<12||t.b.bottom>678)issues.push({type:'glyph size/clip',t});
   for(let i=0;i<texts.length;i++)for(let j=i+1;j<texts.length;j++){const a=texts[i].b,b=texts[j].b;if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1)issues.push({type:'glyph overlap',a:texts[i],b:texts[j]});}
   for(const e of geom)if(e.b.top<128||e.b.bottom>492||e.b.left<20||e.b.right>940)issues.push({type:'apparatus lane',e});
   const plates=elems.filter(e=>e.tag==='line'&&e.attrs['stroke-width']==='4');assert.equal(plates.length,2);
   const [top,bottom]=plates,px=Number(bottom.attrs.x2)-Number(bottom.attrs.x1),ppm=px/3,dy=Number(bottom.attrs.y1)-Number(top.attrs.y1),near=(a,b,tol=.01)=>Math.abs(a-b)<tol;
   assert.ok(near(dy,ppm*70*state.distanceMm*.001));assert.ok(near(Number(top.attrs.x1)-Number(bottom.attrs.x1),px*(1-state.areaRatioS)));
   assert.ok(px>=300,'teaching plate span');
   const circles=elems.filter(e=>e.tag==='circle'),probe=circles.find(e=>e.attrs.fill==='none');assert.ok(probe);
   const field=elems.filter(e=>e.tag==='line'&&e.attrs['marker-end']);assert.equal(field.length,state.fieldEy===0?0:5);
   for(const a of field){assert.equal(Math.sign(Number(a.attrs.y2)-Number(a.attrs.y1)),-Math.sign(state.fieldEy));assert.ok(Number(a.attrs.x1)>Number(top.attrs.x1)&&Number(a.attrs.x1)<Number(bottom.attrs.x2));}
   assert.ok(has('上板 φ='+state.phiTopV.toFixed(1))&&has('下板 φ='+state.phiBottomV.toFixed(1))&&has('P '+state.phiPV.toFixed(1))&&has('U='+state.voltageV.toFixed(1))&&has('Eᵧ='+state.fieldEy.toExponential(2))&&has('C='+state.capacitancePF.toFixed(2))&&has('Q='+state.chargeNC.toFixed(2)));
   if(state.oilDropEnabled){const drop=circles.find(e=>e.attrs.fill==='#111827');assert.ok(drop);assert.ok(near(Number(drop.attrs.cy),Number(bottom.attrs.y1)-ppm*70*state.dropHeightMm*.001));assert.ok(has('q=−'+state.dropChargeSteps+'e')&&has('h='+state.dropHeightMm.toFixed(3))&&has('vᵧ='+state.dropVyMmS.toFixed(3)));if(state.terminal)assert.ok(has(state.dropContact>0?'首次触上板':'首次触下板'));}
   assert.deepEqual(await read(),state,'export changed paused physical state');
   rows[key]={id,phase,state,plateWidthCssPx:px,svgFile:key+'.svg',svgSha256:sha(svg),previewFile:key+'--preview.png',previewSha256:previewSha,nativeFile:key+'--native.png',nativeSha256:nativeSha,structure,issues};save();
  };
  await capture('initial',await read());
  if(id.startsWith('millikan-')){
   await play.click();
   const terminal=id!=='millikan-oil-drop-balance';
   await page.waitForFunction(terminal=>{const s=JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.capacitorRendered||'null');return terminal?s?.terminal===1:s?.t>=.7;},terminal,{timeout:15000});
   if(!terminal)await play.click();
   await page.waitForTimeout(150);await capture('late',await read());
  }
 }
 assert.equal(Object.keys(rows).length,9);assert.ok(Object.values(rows).every(r=>!r.issues.length),JSON.stringify(Object.values(rows).filter(r=>r.issues.length)));assert.deepEqual(errors,[]);assert.deepEqual(external,[]);save();
}finally{save();await browser?.close();await new Promise(resolve=>server.close(resolve));}
