import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from './visual-audit.mjs';
const dist='apps/web/dist',out='artifacts/c016-t01-e01-native-electrostatic',sha=b=>createHash('sha256').update(b).digest('hex');
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),build=JSON.parse(fs.readFileSync(dist+'/t02-build-provenance.json','utf8'));
const walk=p=>fs.readdirSync(p,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{const f=path.join(p,e.name);return e.isDirectory()?walk(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),sha(fs.readFileSync(f))]];});
assert.equal(build.distSha256,sha(JSON.stringify(walk(dist))));assert.equal(build.source,source);assert.equal(build.run,process.env.GITHUB_RUN_ID);
const ids=['equal-same-sign-charges','uniform-three-point-trisection','uniform-reordered-potential','uniform-equal-potential','deflection-capacitor-tube','deflection-plate-contact','deflection-negative-charge','deflection-neutral'];
const errors=[],external=[],rows={};fs.mkdirSync(out,{recursive:true});
const {server,origin}=await startDistServer();let browser;
const save=()=>fs.writeFileSync(out+'/report.json',JSON.stringify({source,build,rows,errors,external},null,2));
try{
 browser=await launchBrowser();
 const page=await browser.newPage({viewport:{width:1280,height:720},locale:'zh-CN',serviceWorkers:'block'});
 page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))external.push(r.url());});
 await page.goto(origin+'/PhysForge/?model=em-electrostatic-field',{waitUntil:'networkidle'});
 await page.waitForFunction(()=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId==='em-electrostatic-field');
 const canvas=page.getByTestId('simulation-canvas'),read=()=>canvas.evaluate(c=>JSON.parse(c.dataset.electroRendered));
 const play=page.locator('[data-testid="topbar"] [data-testid="btn-play-pause"]');
 for(const id of ids){
  await selectPreset(page,id,true);
  await page.waitForFunction(id=>document.querySelector('[data-testid="preset-select"]')?.value===id&&JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.electroRendered||'null')?.t===0,id);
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
    nativeSha=sha(await native.screenshot({path:out+'/'+key+'--native.png'}));
   }finally{await native.close();await page.getByTestId('btn-close-export-studio').click();}
   const elems=structure.elements.slice(1),texts=elems.filter(e=>e.tag==='text'),issues=[],has=t=>texts.some(e=>e.text.includes(t));
   assert.equal(structure.width,960);assert.equal(structure.height,680);
   for(const t of texts)if(t.b.left<12||t.b.right>948||t.b.top<12||t.b.bottom>678)issues.push({type:'glyph clip',t});
   for(let i=0;i<texts.length;i++)for(let j=i+1;j<texts.length;j++){const a=texts[i].b,b=texts[j].b;if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1)issues.push({type:'glyph overlap',a:texts[i],b:texts[j]});}
   const rails=texts.filter(e=>e.b.top>=510||e.b.bottom<110);
   for(const t of rails)if(Number(t.attrs['font-size'])<18)issues.push({type:'rail font',t});
   assert.ok(has('t='+state.t.toFixed(5))&&has('x='+state.px.toFixed(3))&&has('y='+state.py.toFixed(3))&&has('vₓ='+state.vx.toFixed(3))&&has('vᵧ='+state.vy.toFixed(3)));
   if(state.mode==='deflection-tube'){
    const plates=elems.filter(e=>e.tag==='line'&&e.attrs['stroke-width']==='3');assert.equal(plates.length,2);
    const [a,b]=plates,dx=Number(a.attrs.x2)-Number(a.attrs.x1),dy=Math.abs(Number(a.attrs.y1)-Number(b.attrs.y1));assert.ok(dx>100&&Math.abs(dx-dy)<.02);
    assert.ok(has('板内 Eᵧ='+(state.uDeflectV/2).toFixed(3)));
    if(state.terminal)assert.ok(has('首次触板'));
    if(state.testChargeRatio===0)assert.ok(has('中性粒子'));
   }
   if(state.mode!=='deflection-tube'&&(state.mode==='dipole-point-charges'||state.Ex!==0||state.Ey!==0)){
    const contours=elems.filter(e=>e.tag==='polyline'&&e.attrs['stroke-dasharray']==='5,4');
    assert.ok(contours.some(e=>e.attrs.points.split(' ').length>10),'continuous dashed equipotential path');
    assert.ok(!elems.some(e=>e.tag==='line'&&e.attrs['stroke-dasharray']),'no per-segment dash restarts');
   }
   if(state.mode==='uniform-three-point'){
    assert.ok(has('Eₓ='+state.Ex.toFixed(3))&&has('Eᵧ='+state.Ey.toFixed(3)));
    if(state.Ex===0&&state.Ey===0)assert.ok(has('全平面等势')&&!elems.some(e=>e.attrs['marker-end']));
   }
   assert.deepEqual(await read(),state,'export changed paused physical state');
   rows[key]={id,phase,state,svgFile:key+'.svg',svgSha256:sha(svg),previewFile:key+'--preview.png',previewSha256:previewSha,nativeFile:key+'--native.png',nativeSha256:nativeSha,structure,issues};save();
  };
  await capture('initial',await read());
  await play.click();
  const contact=id==='deflection-plate-contact';
  await page.waitForFunction(contact=>{const s=JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.electroRendered||'null');return contact?s?.terminal===1:s?.t>=.65;},contact,{timeout:15000});
  if(!contact)await play.click();
  await page.waitForTimeout(150);await capture('late',await read());
 }
 assert.equal(Object.keys(rows).length,16);assert.ok(Object.values(rows).every(r=>!r.issues.length),JSON.stringify(Object.values(rows).filter(r=>r.issues.length).map(r=>({id:r.id,phase:r.phase,issues:r.issues}))));assert.deepEqual(errors,[]);assert.deepEqual(external,[]);save();
}finally{save();await browser?.close();await new Promise(resolve=>server.close(resolve));}
