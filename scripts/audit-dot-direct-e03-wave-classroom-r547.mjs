
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';
const model='em-ac-field-oscilloscope',source=process.env.GITHUB_SHA;
const cases=[
 {id:'square-wave-four-phases',mode:'ac-square-wave',A:4},
 {id:'sine-wave-acceleration',mode:'ac-sine-wave',A:5}
];
assert.match(source??'',/^[a-f0-9]{40}$/);
const out=path.resolve('artifacts/dot-direct-e03-classroom-waves');fs.mkdirSync(out,{recursive:true});
const H=b=>createHash('sha256').update(b).digest('hex');
const report={source,scope:'Only ideal classroom square/sine periodic functions and first four native times. No CRT, equipment, high voltage, targeting or unrelated mode.',rows:[],exports:[],status:'HOLD'};
const close=(a,b,k)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<1e-8,k+': '+a+' != '+b);
let browser,site;
try{
 site=await startDistServer();browser=await launchBrowser();
 for(const spec of cases){
  const file=spec.id+'.html',html=path.join(out,file);
  const exp=spawnSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',model,'--preset',spec.id,'--out',html],{encoding:'utf8',timeout:180000,maxBuffer:8*1024*1024});
  assert.ok(!exp.error&&exp.status===0,String(exp.error||exp.stderr).slice(-1600));const f=fs.readFileSync(html);assert.ok(f.length<=2500000);report.exports.push({file,bytes:f.length,sha256:H(f)});
  for(const offline of [false,true]){
   const host=offline?'file':'web',id=offline?'sf-canvas':'simulation-canvas';
   const row={host,preset:spec.id,status:'HOLD',frames:[],errors:[],images:[]};report.rows.push(row);
   const ctx=await browser.newContext({viewport:{width:1440,height:900},locale:'zh-CN',deviceScaleFactor:1,offline,serviceWorkers:'block'});
   const p=await ctx.newPage();p.setDefaultTimeout(10000);
   p.on('pageerror',e=>row.errors.push(e.message));p.on('request',r=>{if(/^https?:/.test(r.url())&&(offline||!r.url().startsWith(site.origin+'/')))row.errors.push(r.url())});
   const cv=p.getByTestId(id),read=()=>cv.evaluate(e=>JSON.parse(e.dataset.acRendered||'null'));
   async function snap(tag){const file=spec.id+'-'+host+'-'+tag+'.png',buf=await p.screenshot({path:path.join(out,file)});row.images.push({file,bytes:buf.length,sha256:H(buf)})}
   try{
    await p.goto(offline?pathToFileURL(html).href:site.origin+'/PhysForge/?model='+model);
    if(!offline){await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);await selectPreset(p,spec.id,true);}
    else{const t=p.getByTestId('sf-toggle-parameters');if(await t.count()&&await t.getAttribute('aria-expanded')==='false')await t.click();}
    await p.waitForFunction(({id,mode})=>JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.acRendered||'null')?.mode===mode,{id,mode:spec.mode});
    const s=await read();row.initial=s;assert.equal(s.t,0);close(s.periodT,2,'authored period');close(s.accelA0,spec.A,'authored acceleration amplitude');
    const ctrl=p.getByTestId('direct-scalar-ac-classroom-wave');await ctrl.waitFor({state:'visible'});
    const b=await ctrl.boundingBox();assert.ok(b&&b.width>=40&&b.height>=30);
    const hit=await p.evaluate(({x,y})=>document.elementFromPoint(x,y)?.closest('[data-testid]')?.getAttribute('data-testid'),{x:b.x+b.width/2,y:b.y+b.height/2});
    assert.equal(hit,'direct-scalar-ac-classroom-wave','the model-local waveform control is a visible real hit');
    await snap('authored');
    await p.evaluate(()=>{window.__pfAcSeed=[];for(const type of ['input','keydown','submit'])document.addEventListener(type,e=>window.__pfAcSeed.push({type,id:e.target?.getAttribute('data-testid'),trusted:e.isTrusted,key:e.key??null}),true)});
    await ctrl.click();const name='direct-scalar-value-periodT',field=p.getByTestId(name);await field.waitFor({state:'visible'});
    close(Number(await field.inputValue()),2,'local period initial value');
    await field.fill('2.2');assert.ok(await field.evaluate(e=>e.type==='number'&&e.checkValidity()));await field.press('Enter');
    await field.waitFor({state:'hidden'});
    const side=(offline?'sf-param-':'param-slider-')+'periodT';
    await p.waitForFunction(id=>Number(document.querySelector('[data-testid="'+id+'"]')?.value)===2.2,side);
    row.events=await p.evaluate(()=>window.__pfAcSeed);
    assert.ok(row.events.some(e=>e.type==='input'&&e.trusted&&e.id===name)&&row.events.some(e=>e.type==='keydown'&&e.trusted&&e.key==='Enter'&&e.id===name));
    const initial=await read();row.edited=initial;assert.equal(initial.t,0);close(initial.periodT,2.2,'actual period synchronization');close(initial.accelA0,spec.A,'unchanged actual amplitude');
    const step=offline?p.getByRole('button',{name:'单步',exact:true}):p.getByTestId('btn-step');
    const sine=spec.mode==='ac-sine-wave',k=2*Math.PI/2.2;let prev=initial;
    for(let j=0;j<4;j++){
     await step.click();await p.waitForFunction(({id,t})=>JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.acRendered||'null')?.t>t,{id,t:prev.t});
     const s=await read(),t=s.t;assert.ok(t<2.2/8&&t<=.08,'bounded educational initial phase only');
     close(s.fieldAcceleration,sine?spec.A*Math.sin(k*t):spec.A,'independent actual waveform sample');
     assert.equal(s.released0,1);for(const phase of ['Eighth','Quarter','ThreeEighths']){assert.equal(s['released'+phase],0);assert.equal(s['x'+phase],undefined);}
     close(s.v0,sine?spec.A*(1-Math.cos(k*t))/k:spec.A*t,'actual analytic first phase v');
     close(s.x0,sine?spec.A/k*(t-Math.sin(k*t)/k):.5*spec.A*t*t,'actual analytic first phase x');
     row.frames.push(s);prev=s;
    }
    await ctrl.waitFor({state:'hidden'});assert.deepEqual(row.errors,[]);await snap('native-period-and-early-wave');row.status='PASS_SCOPED';
   }catch(e){row.error=String(e.stack??e);try{await snap('hold')}catch{}}
   finally{await ctx.close();}
  }
  const [a,b]=report.rows.slice(-2);if(a.status==='PASS_SCOPED'&&b.status==='PASS_SCOPED')assert.deepEqual(a.frames,b.frames,'independent actual native renderer parity');
 }
 if(report.rows.length===4&&report.rows.every(a=>a.status==='PASS_SCOPED'))report.status='PASS_SCOPED';
}catch(e){report.error=String(e.stack??e)}
finally{fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');if(browser)await browser.close();if(site)await new Promise(r=>site.server.close(r))}
console.log(JSON.stringify({status:report.status,rows:report.rows.map(r=>[r.preset,r.host,r.status,r.error]),error:report.error}));
if(report.status!=='PASS_SCOPED')process.exitCode=1;
