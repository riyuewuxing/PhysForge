import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser} from './visual-audit.mjs';
const MODEL='mech-shm-resonance', ID='small-angle-pendulum-reference';
const dir=path.resolve('artifacts/v4-m11-small-angle-native'),html=path.join(dir,'exact-stock-2deg.html');
const sha=b=>createHash('sha256').update(b).digest('hex'),r={source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),status:'STARTED',captures:{},network:[],errors:[]};
const near=(a,b,e=1e-9)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<e,JSON.stringify({a,b,e}));
fs.mkdirSync(dir,{recursive:true});let b,p;
try{
 execFileSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',MODEL,'--preset',ID,'--out',html],{stdio:'inherit',timeout:120000});
 const data=fs.readFileSync(html);r.html={bytes:data.length,sha256:sha(data)};
 b=await launchBrowser();const c=await b.newContext({viewport:{width:1280,height:800},serviceWorkers:'block',locale:'zh-CN'});p=await c.newPage();
 p.on('pageerror',e=>r.errors.push(e.message));await p.route(/^https?:/,x=>{r.network.push(x.request().url());return x.abort();});
 await p.addInitScript(()=>{window.nativeInputs=[];for(const type of ['click','change'])document.addEventListener(type,e=>{
 const t=e.target.closest('button,input');if(t)window.nativeInputs.push([type,t.dataset.testid??t.textContent.trim(),e.isTrusted]);},true);});
 await p.goto(pathToFileURL(html).href,{waitUntil:'domcontentloaded'});assert.equal(new URL(p.url()).protocol,'file:');
 const t=k=>p.getByTestId(k),stage=t('sf-canvas'),card=t('sf-layer-referenceCircle');
 const settle=()=>p.evaluate(async()=>{await document.fonts.ready;for(let j=0;j<3;j++)await new Promise(requestAnimationFrame);});
 const read=()=>stage.evaluate(e=>JSON.parse(e.dataset.shmRendered||'null'));
 const backing=async()=>sha(await stage.evaluate(e=>e.toDataURL()));
 const shot=async k=>{const x=await p.screenshot({path:path.join(dir,k+'.png')});r.captures[k]=sha(x);};
 if(await t('sf-toggle-parameters').getAttribute('aria-expanded')!=='true')await t('sf-toggle-parameters').click();
 await t('sf-preset-list').locator('[data-preset-id="'+ID+'"]').click();await settle();
 const initial=await read();near(initial.t,0);near(initial.thetaDeg,2);near(initial.referenceCircleRadius,Math.PI/90);near(initial.omega,0);
 const initialPixels=await backing();await shot('file-initial-actual-2deg');
 await p.getByRole('button',{name:'单步',exact:true}).click();await settle();const step=await read();
 near(step.t,1/60);near(step.thetaLinearRad,Math.PI/90*Math.cos(Math.sqrt(9.8)/60));assert.ok(step.thetaRad<initial.thetaRad&&step.omega<0);
 near(Number(await t('sf-summary-clock').getAttribute('data-sample-time')),step.t);
 near(Number(await t('sf-uplot').getAttribute('data-last-sample-t')),step.t);
 const held=await backing();assert.notEqual(held,initialPixels);
 await card.uncheck();await settle();assert.deepEqual(await read(),step);assert.notEqual(await backing(),held);await shot('file-native-reference-layer-off');
 await card.check();await settle();assert.deepEqual(await read(),step);assert.equal(await backing(),held);await shot('file-native-reference-layer-restored');
 await t('sf-param-initialAngleDeg').press('ArrowRight');await settle();const altered=await read();near(altered.t,0);near(altered.initialAngleDeg,3);near(altered.thetaDeg,3);
 await t('sf-preset-list').locator('[data-preset-id="'+ID+'"]').click();await settle();assert.deepEqual(await read(),initial);assert.equal(await backing(),initialPixels);
 r.inputs=await p.evaluate(()=>window.nativeInputs);assert.ok(r.inputs.length>=7&&r.inputs.every(q=>q[2]));r.states={initial,step,altered};assert.deepEqual(r.errors,[]);assert.deepEqual(r.network,[]);
 r.status='ACTUAL_EXACT_OFFLINE_2DEG_G_WITNESS';
}catch(e){r.status='HOLD';r.failure=String(e.stack??e);process.exitCode=1;try{await p?.screenshot({path:path.join(dir,'file-unexpected.png')});}catch{}}
finally{await b?.close();fs.writeFileSync(path.join(dir,'offline-controls-report.json'),JSON.stringify(r,null,2));}
