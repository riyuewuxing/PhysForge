import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser} from '../../../scripts/visual-audit.mjs';
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();assert.equal(source,process.env.GITHUB_SHA);
const out='artifacts/chat01-x02-offline',hash=b=>createHash('sha256').update(b).digest('hex');fs.mkdirSync(out,{recursive:true});
const html=path.resolve(out,'exp-electrical-error-lab.html');
execFileSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model','exp-electrical-error-lab','--out',html],{stdio:'inherit',timeout:180000});
const model='exp-electrical-error-lab',ids=['emf-voltmeter-across-source','half-bias-rg-bias','bulb-divider-vs-limit','caliper-micrometer-drill'];
const modes=['emf-inner-outer','half-bias-rg','bulb-iv-curve','caliper-micrometer'];
const near=(a,b,t=1e-8)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=t*Math.max(1,Math.abs(b)),JSON.stringify({a,b}));
function verify(q){
 assert.ok(q&&modes.includes(q.mode));
 const outer=q.emfWiring==='voltmeter-across-source';
 near(q.emf.eFittedV,outer?q.E*q.rV/(q.rV+q.r):q.E);
 near(q.emf.rFittedOhm,outer?q.r*q.rV/(q.rV+q.r):q.r+q.rA);
 for(const p of q.emf.uiCurve)near(p.voltageV,outer?q.E-q.r*(p.currentA+p.voltageV/q.rV):q.E-(q.r+q.rA)*p.currentA);
 const h=q.half,Rg=h.rgTrueOhm,R1=h.rSeriesR1Ohm,R2=h.rgMeasuredOhm;
 near(R2,R1*Rg/(R1+Rg));const Rp=Rg*R2/(Rg+R2);near(q.halfSupply*Rp/(R1+Rp)/Rg,.5*q.halfSupply/(R1+Rg));
 for(const p of [...q.bulbCurve,q.bulb]){
  const U=p.voltageV,I=p.currentA,f=p.tap;near(I,.14*U*(U+1e-6)**(-.38),1e-7);
  if(f===1)near(U,q.E);else if(f===0&&q.bulbWiring==='voltage-divider')near(U,0);else if(q.bulbWiring==='voltage-divider')near((q.E-U)/((1-f)*q.R)-U/(f*q.R),I,1e-6);else near(q.E-U,I*(1-f)*q.R,1e-6);
 }
 const d=q.instrument,v=Math.round(q.targetV*q.N),m=Math.round(q.targetM*100);
 near(d.vernierReadoutMm,v/q.N);near(d.microReadoutMm,m/100);
 assert.equal(d.vernierMainMm,Math.floor(v/q.N));assert.equal(d.vernierCoincidentIndex,v%q.N);
 assert.equal(d.microFixedHalfMmCount,Math.floor(m/50));assert.equal(d.microThimbleDiv,m%50);
 near(d.vernierQuantErrorMm,Math.abs(v/q.N-q.targetV));near(d.microQuantErrorMm,Math.abs(m/100-q.targetM));
}

const report={source,htmlSha256:hash(fs.readFileSync(html)),rows:[],errors:[],external:[],status:'RUNNING'};
const browser=await launchBrowser(),sizes=[{width:390,height:844},{width:1024,height:571},{width:1280,height:720}];
const physical=q=>Object.fromEntries(Object.entries(q).filter(([k])=>!['caliperHandle','microHandle','pxPerCaliperMm','pxPerMicroMm'].includes(k)));
try{
 for(const viewport of sizes){const context=await browser.newContext({viewport,deviceScaleFactor:viewport.width===390?2:1,locale:'zh-CN',offline:true,serviceWorkers:'block'});
 const page=await context.newPage();page.setDefaultTimeout(18000);page.on('pageerror',e=>report.errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url()))report.external.push(r.url());});
 const cv=page.getByTestId('sf-canvas'),toggle=page.getByTestId('sf-toggle-parameters'),panel=page.getByTestId('sf-parameter-panel');
 const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
 const read=()=>cv.evaluate(n=>JSON.parse(n.dataset.electricalErrorRendered||'null'));
 const shot=async(row,tag)=>{const file=viewport.width+'-'+row.theme+'-'+row.id+'-'+tag+'.png';row.images.push({file,sha256:hash(await page.screenshot({path:out+'/'+file,animations:'disabled'}))});};
 try{
 await page.goto(pathToFileURL(html).href,{waitUntil:'domcontentloaded'});assert.equal(await page.evaluate(()=>navigator.onLine),false);
 for(const theme of ['chalkboard','projector']){
 if(theme==='projector'){await page.getByRole('button',{name:'黑板深蓝',exact:true}).click();await page.waitForFunction(()=>document.documentElement.dataset.theme==='projector');}
 for(const id of ids){const row={id,theme,viewport,status:'HOLD',images:[],errors:[],checks:[]};report.rows.push(row);
 try{
 if(await toggle.getAttribute('aria-expanded')!=='true')await toggle.click();const btn=panel.locator('[data-preset-id="'+id+'"]');await btn.click();await settle();assert.equal(await btn.getAttribute('aria-pressed'),'true');
 if(viewport.width===390)await toggle.click();await cv.scrollIntoViewIfNeeded();await settle();const s=await read();verify(s);assert.equal(s.mode,modes[ids.indexOf(id)]);assert.equal(s.t,0);row.initial=s;
 const rect=await cv.boundingBox();assert.ok(rect.y>=-1&&rect.y+rect.height<=viewport.height+1,'canvas inaccessible');await shot(row,'initial');
 await page.getByRole('button',{name:'单步',exact:true}).click();await page.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=sf-canvas]')?.dataset.electricalErrorRendered||'null')?.t>0);await settle();const step=await read();verify(step);row.step=step;
 const plot=page.getByTestId('sf-uplot');await plot.scrollIntoViewIfNeeded();await settle();row.plot=await plot.evaluate(e=>({rect:e.getBoundingClientRect().toJSON(),t:Number(e.dataset.lastSampleT),samples:Number(e.dataset.sampleCount)}));assert.ok(row.plot.samples>=2&&row.plot.t>0&&row.plot.rect.y>=-1&&row.plot.rect.bottom<=viewport.height+1,'scope inaccessible');await shot(row,'scope');
 if(await toggle.getAttribute('aria-expanded')!=='true')await toggle.click();const box=page.getByTestId('sf-layer-main');await box.scrollIntoViewIfNeeded();await settle();assert.ok(await box.isChecked());
 const before=await cv.evaluate(c=>c.toDataURL());await box.uncheck();await settle();const hidden=await cv.evaluate(c=>c.toDataURL());assert.notEqual(hidden,before);await box.check();await settle();assert.equal(await cv.evaluate(c=>c.toDataURL()),before);assert.deepEqual(physical(await read()),physical(step));row.layer={before:hash(before),hidden:hash(hidden)};
 await page.getByRole('button',{name:'复位',exact:true}).click();await settle();assert.deepEqual(physical(await read()),physical(s));
 if(viewport.width===1280&&theme==='chalkboard'){
 const changes=id===ids[0]?[['emfWiring','ammeter-in-series']]:id===ids[1]?[['halfBiasSupplyV',10.5]]:id===ids[2]?[['rheostatTapFrac',0],['bulbWiring','current-limit']]:[['targetVernierMm',12.991],['targetMicrometerMm',5.996]];
 for(const [key,value] of changes){const input=page.getByTestId('sf-param-'+key);await input.scrollIntoViewIfNeeded();if(typeof value==='number')await input.fill(String(value));else await input.selectOption(value);await settle();const q=await read();verify(q);row.checks.push({key,value,state:q});}
 await cv.scrollIntoViewIfNeeded();await settle();await shot(row,'changed');
 }
 row.status='PASS_SCOPED';
 }catch(e){row.errors.push(String(e.stack||e));await shot(row,'HOLD').catch(()=>{});}fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));
 }}
 }finally{await context.close();}}
 assert.equal(report.rows.length,24);assert.deepEqual(report.errors,[]);assert.deepEqual(report.external,[]);assert.ok(report.rows.every(r=>r.status==='PASS_SCOPED'),JSON.stringify(report.rows.filter(r=>r.status!=='PASS_SCOPED').map(r=>({id:r.id,theme:r.theme,viewport:r.viewport,errors:r.errors}))));report.status='PASS_SCOPED';
}finally{await browser.close();fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));fs.writeFileSync(out+'/SHA256SUMS',fs.readdirSync(out).filter(n=>n!=='SHA256SUMS').sort().map(n=>hash(fs.readFileSync(out+'/'+n))+'  '+n).join('\n')+'\n');}
