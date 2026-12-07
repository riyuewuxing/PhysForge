import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,auditF11Advanced,auditF12Relativity} from '../../../scripts/visual-audit.mjs';
const groups={
 c01:['builder-composite-em-field','circle-magnetic-focusing','halfspace-rotating-circles','circle-scaling-circles','crossed-eb-cycloid','misconception-lorentz-work'],
 r02:['comp-chaos-normal-coriolis','chaos-double-pendulum','coupled-normal-modes-beat','coriolis-rotating-disk'],
 r03:['comp-relativity-quantum-tunneling','tdse-sub-barrier-tunneling','tdse-double-barrier-resonance','minkowski-lorentz-twins'],
 s02:['stse-em-devices-suite','cyclotron-classic-vs-rel','hall-electron-vs-hole','mhd-peak-power','velocity-selector-spectrometer','cyclotron-gap-classroom','flowmeter-open-circuit'],
};
const key=process.argv[2];
assert.ok(['c01','s02'].includes(key),'outside recovery chat02 scope');
const [model,...allIds]=groups[key],ids=key==='s02'&&process.argv[3]==='--particles-only'?allIds.filter(id=>['cyclotron-classic-vs-rel','velocity-selector-spectrometer','cyclotron-gap-classroom'].includes(id)):allIds,out=path.resolve('artifacts/recovery-chat02-t2-offline-controls-'+key),hash=b=>createHash('sha256').update(b).digest('hex');
fs.mkdirSync(out,{recursive:true});const file=path.join(out,model+'.html'),source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
assert.equal(source,process.env.GITHUB_SHA);
assert.equal(fs.existsSync('simulations/stse-em-launch-regen-brake'),false);
const report={source,run:process.env.GITHUB_RUN_ID,scope:'ISOLATED_R10_SINGLEFILE_NOT_RELEASE',key,model,rows:[],audits:[],errors:[],network:[],files:[],status:'RUNNING'};
const save=()=>{report.files=fs.readdirSync(out).filter(n=>/\.(png|svg|html)$/.test(n)).sort().map(name=>({name,sha256:hash(fs.readFileSync(path.join(out,name)))}));fs.writeFileSync(out+'/report.json',JSON.stringify(report));};
const browser=await launchBrowser();
try{
 execFileSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',model,'--preset',ids[0],'--out',file],{stdio:'inherit'});
 report.htmlBytes=fs.statSync(file).size;report.htmlSha256=hash(fs.readFileSync(file));
 for(const [size,viewport] of [['desktop',{width:1440,height:900}],['phone',{width:390,height:844}]]){
 const context=await browser.newContext({viewport,offline:true,serviceWorkers:'block',acceptDownloads:true}),page=await context.newPage();
 page.setDefaultTimeout(15000);page.on('pageerror',e=>report.errors.push({size,message:e.message}));page.on('request',r=>{if(/^https?:/.test(r.url()))report.network.push(r.url());});
 try{
 await page.goto(pathToFileURL(file).href);
 assert.equal(page.url(),pathToFileURL(file).href);await page.getByTestId('sf-canvas').waitFor();
 const show=async()=>{if(!await page.getByTestId('sf-parameter-panel').isVisible())await page.getByTestId('sf-toggle-parameters').click();};
 const hide=async()=>{if(await page.getByTestId('sf-parameter-panel').isVisible())await page.getByTestId('sf-toggle-parameters').click();await page.getByTestId('sf-parameter-panel').waitFor({state:'hidden'});};
 const select=async id=>{assert.ok(ids.includes(id),'scope violation '+id);await show();const p=page.locator('[data-preset-id="'+id+'"]');await p.click();await p.waitFor();assert.equal(await p.getAttribute('aria-pressed'),'true');};
 const state=()=>page.evaluate(()=>{const c=document.querySelector('[data-testid=sf-canvas]'),t=Number(document.querySelector('[data-testid=sf-summary-clock]')?.dataset.sampleTime);return {t,data:Object.fromEntries(Object.entries(c?.dataset||{}).filter(([k])=>/Rendered$|^b1Render|^b1Time/.test(k))),width:c?.width,height:c?.height};});
 const atZero=()=>page.waitForFunction(()=>Number(document.querySelector('[data-testid=sf-summary-clock]')?.dataset.sampleTime)===0);
 const shot=async(id,tag)=>page.screenshot({path:path.join(out,size+'-'+id+'-'+tag+'.png')});
 for(const id of ids){
 const row={id,size,status:'HOLD',checks:[]};report.rows.push(row);
 try{
 await select(id);await atZero();await hide();await page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
 if(key==='r02'||key==='r03'){await show();const expected=({ 'chaos-double-pendulum':{m1Kg:1,m2Kg:1,theta1Deg:135,theta2Deg:135}, 'coupled-normal-modes-beat':{m1Kg:1,springKw:25,springKc:10}, 'coriolis-rotating-disk':{diskOmegaRadps:1.2,puckSpeedMps:0.9}, 'tdse-sub-barrier-tunneling':{barrierHeightV0:2.45,packetSigma:3.2}, 'tdse-double-barrier-resonance':{barrierHeightV0:2.45,packetSigma:3.2}, 'minkowski-lorentz-twins':{lorentzBeta:0.6,eventX:3,eventCt:5}})[id];const actual={};for(const [k,v] of Object.entries(expected)){const input=page.getByTestId('sf-param-'+k);await input.waitFor();actual[k]=Number(await input.inputValue());assert.equal(actual[k],v,'offline preset range grid '+id+' '+k);}row.controlGrid={expected,actual};await shot(id,'control-grid');await hide();}
 if(key==='s02'){
 await show();const expected=({'cyclotron-classic-vs-rel':[200000,1.67262192369e-27,1e24],'hall-electron-vs-hole':[100000,1.67262192369e-27,2e24],'mhd-peak-power':[1200,1.67262192369e-27,1e24],'velocity-selector-spectrometer':[200000,3.34e-27,1e24],'cyclotron-gap-classroom':[200000,1.67262192369e-27,2e24],'flowmeter-open-circuit':[100,1.67262192369e-27,2e24]})[id];const fields={particleSpeedMps:expected[0],massKg:expected[1],hallDensityPerM3:expected[2],chargeC:1.602176634e-19};const actual={};for(const [k,v] of Object.entries(fields)){actual[k]=Number(await page.getByTestId('sf-param-'+k).inputValue());assert.ok(Math.abs(actual[k]-v)<=Math.abs(v)*1e-12,'offline physical range grid '+id+' '+k+' '+actual[k]+' != '+v);}row.controlGrid={expected:fields,actual};await shot(id,'control-grid');await hide();
 }
 const initial=await state();assert.ok(initial.width>0&&initial.height>0);row.initial=initial;await shot(id,'initial');
 const play=page.getByTestId('sf-play-pause');
 if(await play.isEnabled()){
 await play.click();await page.waitForFunction(()=>Number(document.querySelector('[data-testid=sf-summary-clock]')?.dataset.sampleTime)>.15,{},{timeout:10000});
 if((await play.textContent()).includes('暂停'))await play.click();await page.waitForTimeout(100);const late=await state();row.late=late;assert.ok(late.t>.15);await shot(id,'late');
 await page.getByRole('button',{name:'复位',exact:true}).click();await atZero();await page.waitForTimeout(100);const reset=await state();assert.equal(reset.t,0);row.reset=reset;row.checks.push('actual play/pause/reset');
 }else{assert.equal(id,'minkowski-lorentz-twins','unexpected disabled play');row.checks.push('intentional static control');}
 // Verify real input changes on the actual file:// bundle, not a mock or state injection.
 if(key==='c01'){
   await show();const input=page.getByTestId('sf-param-initialSpeed'),old=Number(await input.inputValue());
   await input.press('ArrowRight');const value=Number(await input.inputValue());assert.ok(Math.abs(value-old-.01)<1e-9,'C01 offline launch step');
   await hide();await page.evaluate(async()=>{await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
   const changed=JSON.parse((await state()).data.b1RenderedParticles);assert.equal(changed.t,0);
   const representative=changed.particles[id==='circle-scaling-circles'?Math.floor(changed.particles.length/2):0];
   const measured=Math.hypot(representative.velocity.x,representative.velocity.y);assert.ok(Math.abs(measured-value)<1e-9,'C01 offline actual launch speed');
   row.physicalControl={parameter:'initialSpeed',before:old,after:value,measured};await shot(id,'speed-change');await select(id);await atZero();await hide();
 }else if(['cyclotron-classic-vs-rel','velocity-selector-spectrometer','cyclotron-gap-classroom'].includes(id)){
   await show();const input=page.getByTestId('sf-param-bFieldT'),old=Number(await input.inputValue());
   await input.press('ArrowRight');const value=Number(await input.inputValue());assert.ok(value>old,'S02 offline magnetic field step');
   await hide();await page.evaluate(async()=>{await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
   const observed=JSON.parse((await state()).data.deviceRendered);
   assert.ok(Math.abs(observed.bFieldT-value)<1e-9,'S02 offline field readback');
   const expected=observed.eFieldVPerM/value;assert.ok(Math.abs(observed.selectedSpeed-expected)<1e-8*Math.max(expected,1),'S02 E/B oracle');
   row.physicalControl={parameter:'bFieldT',before:old,after:value,expected,measured:observed.selectedSpeed};await shot(id,'B-change');await select(id);await atZero();await hide();
 }
 row.status='PASS_SCOPED';
 }catch(e){row.error=String(e.stack??e);await shot(id,'HOLD').catch(()=>{});}finally{save();}
 }
 const audit={r02:auditF11Advanced,r03:auditF12Relativity}[key];
 if(audit){try{await show();const result=await audit(page,true,select);report.audits.push({size,status:'PASS_SCOPED',result});}catch(e){report.audits.push({size,status:'HOLD',error:String(e.stack??e)});}}
 }finally{await context.close();save();}
 }
 report.status=report.rows.every(r=>r.status==='PASS_SCOPED')&&report.audits.every(a=>a.status==='PASS_SCOPED')&&!report.errors.length&&!report.network.length?'PASS_SCOPED':'HOLD';
 assert.equal(report.status,'PASS_SCOPED');
}finally{await browser.close();save();}
