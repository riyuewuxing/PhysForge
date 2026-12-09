import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const model='mech-vertical-circular',source=process.env.GITHUB_SHA,out=path.resolve('artifacts/astra-a-m06-speed'),sha=b=>createHash('sha256').update(b).digest('hex');
assert.match(source||'',/^[a-f0-9]{40}$/);fs.mkdirSync(out,{recursive:true});
const fixtures=[{id:'smooth-dome-derail',mode:'outer-dome',v:.01},{id:'inner-loop-critical',mode:'inner-loop',v:Math.sqrt(5*9.8*1.6)}];
const report={source,scope:'Two unchanged authored, paused t=0 illustrations only. No motion, release, free trajectory, flight or new modes. The critical speed is observed, not edited; a decimal slider is not exact critical physics.',rows:[],exports:[]};
const browser=await launchBrowser(),site=await startDistServer(),near=(a,b,k,t=2e-7)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<t,k+': '+a+' vs '+b);
try{for(const f of fixtures){
 const html=path.join(out,f.id+'.html');execFileSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',model,'--preset',f.id,'--out',html],{stdio:'inherit',timeout:170000});const b=fs.readFileSync(html);assert.ok(b.length<2500000);report.exports.push({preset:f.id,bytes:b.length,sha256:sha(b)});
 for(const file of [false,true]){const host=file?'file':'web',id=file?'sf-canvas':'simulation-canvas',sid=(file?'sf-param-':'param-slider-')+'vLaunch',ctx=await browser.newContext({viewport:{width:1440,height:900},offline:file,locale:'zh-CN',serviceWorkers:'block'}),p=await ctx.newPage();p.setDefaultTimeout(10000);
  const row={host,preset:f.id,status:'HOLD',images:[],errors:[],states:[]};report.rows.push(row);p.on('pageerror',e=>row.errors.push(String(e)));p.on('request',q=>{if(/^https?:/.test(q.url())&&(file||!q.url().startsWith(site.origin+'/')))row.errors.push(q.url())});
  const slider=p.getByTestId(sid),shot=async tag=>{const name=host+'-'+f.id+'-'+tag+'.png',b=await p.screenshot({path:path.join(out,name)});row.images.push({name,bytes:b.length,sha256:sha(b)})};
  const read=async(label,v)=>{await p.waitForFunction(({id,mode,v})=>{const s=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.verticalRendered||'null');return s?.mode===mode&&s.t===0&&Number.isFinite(s.speed)&&Math.abs(s.speed-v)<1e-7;},{id,mode:f.mode,v});const s=await p.getByTestId(id).evaluate(c=>JSON.parse(c.dataset.verticalRendered));const val=Number(await slider.inputValue()),step=Number(await slider.getAttribute('step'));assert.equal(s.derailed,0);near(Math.hypot(s.x,s.y),1.6,label+' unchanged circle');near(s.kineticEnergy,v*v/2,'initial kinetic energy');near(s.speed,v,'actual model speed');const theta=.5*Math.PI/180;const N=f.mode==='outer-dome'?9.8*Math.cos(theta)-v*v/1.6:9.8+v*v/1.6;near(s.normalForceN,N,'actual signed normal force');const rec={label,v,model:s.speed,native:val,step,t:s.t,x:s.x,y:s.y,N:s.normalForceN,E:s.energy};row.states.push(rec);return rec};
  try{
   await p.goto(file?pathToFileURL(html).href:site.origin+'/PhysForge/?model='+model+'&preset='+f.id,{waitUntil:'domcontentloaded'});
   if(file){assert.equal(new URL(p.url()).protocol,'file:');const toggle=p.getByTestId('sf-toggle-parameters');if(await toggle.getAttribute('aria-expanded')!=='true')await toggle.click();}
   else {await p.waitForFunction(m=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===m,model);if(!await p.getByTestId('right-control-panel').isVisible().catch(()=>false)){await p.getByTestId('btn-tools-menu').click();await p.getByTestId('btn-tools-parameter-panel').click();}if(!await slider.isVisible().catch(()=>false)){const su=p.locator('summary').filter({hasText:'更多参数与图层'});if(await su.count()===1&&!(await su.evaluate(e=>e.parentElement.open)))await su.click();}}
   await slider.waitFor({state:'visible'});const current=await read('authored',f.v);await shot('authored');
   if(f.mode==='outer-dome'){
    near(current.native,f.v,'native control must show authored nonzero perturbation');await slider.focus();await p.keyboard.press('ArrowRight');const next=await read('next-native-tick',.02);near(next.native,.02,'native next');await p.keyboard.press('ArrowLeft');const restored=await read('restored',.01);near(restored.native,.01,'native return');await shot('restored');row.status='PASS_SCOPED_AUTHORED_DECIMAL_SPEED';
   }else{
    // Observe, do not manufacture an exact native value if its decimal grid cannot hold the irrational preset.
    assert.equal(f.id,'inner-loop-critical');const labelled=await slider.evaluate(e=>({id:e.id,label:Array.from(e.labels||[]).map(x=>x.textContent.trim()).join(' '),surrounding:e.parentElement?.innerText||''}));row.exactStockLabel=labelled;assert.ok((labelled.label+' '+labelled.surrounding).includes('√(5gR)'),'exact educational relation is labelled in the authentic native parameter UI');near(current.model**2/(9.8*1.6),5,'exact authored critical ratio');row.nativeResidual=current.native-current.model;row.status=Math.abs(row.nativeResidual)<1e-12?'OBSERVED_NATIVE_EXACT':'HOLD_NATIVE_DECIMAL_RANGE_NOT_EXACT_CRITICAL';}
   assert.deepEqual(row.errors,[]);
  }catch(e){row.error=String(e.stack||e);try{await shot('hold')}catch{}}
  finally{await ctx.close();}
 }
}}finally{report.status=report.rows.length===4&&report.rows.filter(r=>r.preset==='smooth-dome-derail').every(r=>r.status.startsWith('PASS_'))&&report.rows.filter(r=>r.preset==='inner-loop-critical').every(r=>r.status==='HOLD_NATIVE_DECIMAL_RANGE_NOT_EXACT_CRITICAL'||r.status==='OBSERVED_NATIVE_EXACT')?'SCOPED_WITH_SEPARATE_CRITICAL_OBSERVATION':'HOLD';fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));await browser.close();await new Promise(r=>site.server.close(r));if(report.status==='HOLD')process.exitCode=1;}
