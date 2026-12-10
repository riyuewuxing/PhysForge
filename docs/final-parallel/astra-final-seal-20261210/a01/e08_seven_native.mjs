
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { launchBrowser,startDistServer,selectPreset } from '../../../../scripts/visual-audit.mjs';

const model='em-transformer-grid',source=process.env.GITHUB_SHA??'';
assert.match(source,/^[a-f0-9]{40}$/);
const allStock=[
 {id:'primary-resistor-parallel-users',multi:true,U:220,R0:10,n:[2,1,1],loads:[50,40],users:2,key:'parallelUsersCount',group:'e08-secondary2-load',to:3},
 {id:'multi-tap-dual-secondary',multi:true,U:220,R0:0,n:[4,2,1],loads:[55,27.5],users:1,key:'n2Ratio',group:'e08-secondary2-coil',to:3},
 {id:'high-voltage-10x-vs-20x',U:250,k:20,R:20,P:100000,key:'lineResistanceR',group:'e08-grid-line-resistor',to:21},
 {id:'grid-10x-reference',U:250,k:10,R:20,P:100000,key:'lineResistanceR',group:'e08-grid-line-resistor',to:19},
 {id:'grid-infeasible-request',U:100,k:5,R:50,P:200000,key:'genPowerKw',group:'e08-grid-generator',to:5},
 {id:'grid-zero-power',U:250,k:20,R:20,P:0,key:'genPowerKw',group:'e08-grid-generator',to:5},
 {id:'multi-tap-open-load',U:220,n1:2,n2:1,n3:1,key:'n2Ratio',group:'e08-secondary2-coil',to:2}
];
const stock=allStock;assert.equal(stock.length,7);
const out=path.resolve('artifacts/a01-e08-seven');
fs.mkdirSync(out,{recursive:true});
const hash=b=>createHash('sha256').update(b).digest('hex');
const near=(x,y,label,t=1e-7)=>assert.ok(Number.isFinite(x)&&Math.abs(x-y)<=t*Math.max(1,Math.abs(y)),label+': actual='+x+', expected='+y);
const report={source,product:process.env.PF_PRODUCT,scope:'Seven authored classroom ideal circuit teaching scenarios; one native local edit each, steady RMS only, no actual grid design, applied equipment, hardware or transients.',rows:[],exports:[],status:'HOLD'};
function check(s,c,edited){
 assert.equal(s.t,0,'explicit initial-state editing, no artificial time advancement');
 assert.equal(s.sourceU0,c.U,'authored source voltage');
 if(c.multi){
  const N=edited&&c.key==='parallelUsersCount'?c.to:c.users,n2=edited&&c.key==='n2Ratio'?c.to:c.n[1],n1=c.n[0],n3=c.n[2];
  assert.equal(s.parallelUsersCount,N);assert.equal(s.n2Ratio,n2);assert.equal(s.n1Ratio,n1);assert.equal(s.n3Ratio,n3);assert.equal(s.primaryR0,c.R0);assert.equal(s.branch3Closed,true);
  // Reconstruct KVL and true secondary power from measured terminals rather
  // than reusing the transformer's own solver.
  const r2=c.loads[0],r3=c.loads[1];near(s.u2/n2,s.u1/n1,'secondary 2 ratio');near(s.u3/n3,s.u1/n1,'secondary 3 ratio');
  near(s.i2,N*s.u2/r2,'independent parallel branch load');near(s.i3,s.u3/r3,'independent branch 3 Ohm');
  near(s.u1+s.i1*c.R0,c.U,'primary voltage balance');near(s.i1*n1,s.i2*n2+s.i3*n3,'ideal ampere-turn balance');near(s.pInW,c.U*s.i1,'source input');near(s.pLineLossW,s.i1*s.i1*c.R0,'series dissipation');near(s.pUserW,s.u2*s.i2+s.u3*s.i3,'sum of real loads');near(s.pUserW+s.pLineLossW,s.pInW,'complete power balance');assert.equal(s.operatingPointValid,1);
  return {kind:'two actual loaded secondary branches',N,n1,n2,n3,inputW:s.pInW,loadsW:s.pUserW,lossW:s.pLineLossW};
 }
 if(c.id==='multi-tap-open-load'){
  const n2=edited?c.to:c.n2;
  assert.equal(s.mode,'multi-tap-transformer');assert.equal(s.n1Ratio,c.n1);assert.equal(s.n3Ratio,c.n3);assert.equal(s.n2Ratio,n2);
  assert.equal(s.parallelUsersCount,0);assert.equal(s.branch3Closed,false);
  const ideal={u1:c.U,u2:c.U*n2/c.n1,u3:c.U*c.n3/c.n1,i1:0,i2:0,i3:0,pInW:0,pUserW:0,pLineLossW:0};
  for(const [k,v] of Object.entries(ideal))near(s[k],v,k);
  assert.equal(s.operatingPointValid,1);assert.equal(s.efficiencyDefined,0);
  assert.equal(s.efficiency,undefined,'zero source power must not be reported as measured efficiency');
  return {ideal,kind:'open-loaded secondary still has induced voltage'};
 }
 const R=edited&&c.key==='lineResistanceR'?c.to:c.R;
 const P=edited&&c.key==='genPowerKw'?c.to*1000:c.P;
 assert.equal(s.mode,'long-distance-grid');assert.equal(s.stepUpRatioK1,c.k);assert.equal(s.lineResistanceR,R);assert.equal(s.genPowerKw,P/1000);
 const send=c.U*c.k,I=P/send,max=send**2/R,attemptLoss=I**2*R;
 for(const [k,v] of Object.entries({requestedPowerW:P,requestedCurrentA:I,requestedLossW:attemptLoss,maxPowerW:max}))near(s[k],v,k);
 if(P>max){
  assert.equal(s.operatingPointValid,0);assert.equal(s.efficiencyDefined,0);
  for(const k of ['pInW','pUserW','pLineLossW','lineCurrentA','u2','efficiency'])assert.equal(s[k],undefined,'invalid synthetic sentinels must not be emitted as measurements '+k);
  return {kind:'infeasible ideal request',P,max,attemptLoss};
 }
 const drop=I*R,recv=send-drop,pUserW=P-attemptLoss;
 assert.equal(s.operatingPointValid,1);
 for(const [k,v] of Object.entries({lineVoltageV:send,lineCurrentA:I,voltageDropV:drop,u2:recv,pInW:P,pUserW,pLineLossW:attemptLoss}))near(s[k],v,k);
 assert.equal(s.efficiencyDefined,P>0?1:0);
 if(P===0)assert.equal(s.efficiency,undefined,'zero source power has no energy efficiency');
 else near(s.efficiency,pUserW/P,'independent efficiency');
 return {kind:P===0?'zero-power open ideal circuit':recv===0?'exact authored passive limit':'valid ideal RMS power',I,P,max,recv,loss:attemptLoss,pUserW};
}
let site,browser;
try{
 site=await startDistServer();browser=await launchBrowser();
 for(const c of stock){
  const file=c.id+'.html',html=path.join(out,file);
  const ex=spawnSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',model,'--preset',c.id,'--out',html],{encoding:'utf8',timeout:180000,maxBuffer:8*1024*1024});
  assert.ok(!ex.error&&ex.status===0,String(ex.error||ex.stderr).slice(-1200));
  const bytes=fs.readFileSync(html);assert.ok(bytes.length<=2500000,'raw exact HTML cap');
  report.exports.push({file,bytes:bytes.length,sha256:hash(bytes)});
  for(const offline of [false,true]){
   let target=c.to;
   const host=offline?'file':'web',cid=offline?'sf-canvas':'simulation-canvas';
   const row={preset:c.id,host,status:'HOLD',images:[],errors:[]};report.rows.push(row);
   const ctx=await browser.newContext({viewport:{width:1440,height:900},locale:'zh-CN',deviceScaleFactor:1,offline,serviceWorkers:'block'});
   const p=await ctx.newPage();p.setDefaultTimeout(12000);
   p.on('pageerror',e=>row.errors.push(e.message));
   p.on('request',r=>{if(/^https?:/.test(r.url())&&(offline||!r.url().startsWith(site.origin+'/')))row.errors.push(r.url());});
   const canvas=p.getByTestId(cid),frame=()=>canvas.evaluate(e=>JSON.parse(e.dataset.transformerRendered||'null'));
   async function snap(tag){const file=c.id+'-'+host+'-'+tag+'.png',buf=await p.screenshot({path:path.join(out,file)});row.images.push({file,bytes:buf.length,sha256:hash(buf)})}
   const panel=p.getByTestId((offline?'sf-':'')+'transformer-readouts'),status=p.getByTestId((offline?'sf-':'')+'transformer-status');
   try{
    await p.goto(offline?pathToFileURL(html).href:site.origin+'/PhysForge/?model='+model+'&preset='+c.id);if(offline)assert.equal(await p.evaluate(()=>navigator.onLine),false);
    if(!offline){
     await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
     await selectPreset(p,c.id,true);
    }else{
     const shell=p.getByTestId('singlefile-shell');
     assert.equal(await shell.getAttribute('data-model-id'),model);
     const toggle=p.getByTestId('sf-toggle-parameters');
     if(await toggle.count()&&await toggle.getAttribute('aria-expanded')==='false')await toggle.click();
    }
    await p.waitForFunction(id=>JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.transformerRendered||'null')?.t===0,cid);
    await panel.waitFor({state:'visible'});
    row.authored=await frame();row.authoredOracle=check(row.authored,c,false);
    row.visibleBefore=(await status.innerText()).trim();assert.ok(row.visibleBefore.length>0,'visible experiment status');
    await snap('authored');
    await p.evaluate(()=>{window.__pfTransformerNative=[];for(const type of ['input','keydown','submit'])
      document.addEventListener(type,e=>window.__pfTransformerNative.push({type,trusted:e.isTrusted,key:e.key??null,id:e.target?.getAttribute?.('data-testid')}),true)});
    const trig=p.getByTestId('direct-scalar-'+c.group);
    const box=await trig.boundingBox();assert.ok(box&&box.width>=28&&box.height>=18);
    const hit=await p.evaluate(({x,y})=>document.elementFromPoint(x,y)?.closest('[data-testid]')?.getAttribute('data-testid'),{x:box.x+box.width/2,y:box.y+box.height/2});
    assert.equal(hit,'direct-scalar-'+c.group,'model-local control center directly reachable');
    await trig.click();
    const keyId='direct-scalar-value-'+c.key, field=p.getByTestId(keyId);
    await field.waitFor({state:'visible'});
    if(c.key==='lineResistanceR'){
     const grid=await field.evaluate(e=>({min:e.min,max:e.max,step:e.step,value:e.valueAsNumber}));
     const direction=c.to>grid.value?'up':'down';row.nativeGrid=grid;
     const choices=direction==='up'?[21,22,24,25,28,30,35,40,45,50]:[19,18,16,15,12,10,5,0];
     target=undefined;
     for(const x of choices){
      if(direction==='up'?x<=grid.value:x>=grid.value)continue;
      await field.fill(String(x));
      if(await field.evaluate(e=>e.checkValidity())){target=x;break;}
     }
     assert.ok(Number.isFinite(target),'no genuinely valid alternative in the observed native resistance grid '+JSON.stringify(grid));
    }else await field.fill(String(target));
    row.target=target;
    assert.ok(await field.evaluate(e=>e instanceof HTMLInputElement&&e.type==='number'&&e.checkValidity()),'genuine valid native scalar edit');
    await field.press('Enter');await field.waitFor({state:'hidden'});
    const side=(offline?'sf-param-':'param-slider-')+c.key;
    await p.waitForFunction(({id,value})=>Number(document.querySelector('[data-testid="'+id+'"]')?.value)===value,{id:side,value:target});
    row.nativeEvents=await p.evaluate(()=>window.__pfTransformerNative);
    assert.ok(row.nativeEvents.some(e=>e.type==='input'&&e.trusted&&e.id===keyId)&&row.nativeEvents.some(e=>e.type==='keydown'&&e.trusted&&e.key==='Enter'&&e.id===keyId));
    row.edited=await frame();row.editedOracle=check(row.edited,{...c,to:target},true);
    row.visibleAfter=(await status.innerText()).trim();assert.ok(row.visibleAfter.length>0);
    if(c.id==='grid-infeasible-request'){
     assert.notEqual(row.visibleBefore,row.visibleAfter,'true visibly distinct unattainable versus boundary state');
     assert.match(row.visibleBefore,/无.*工作点|超出/);
     assert.ok(!/无.*工作点|超出/.test(row.visibleAfter));
    }
    await snap('true-local-native-edit');assert.deepEqual(row.errors,[]);
    row.status='PASS_SCOPED';
   }catch(e){row.error=String(e.stack??e);try{await snap('hold')}catch{}}
   finally{await ctx.close()}
  }
  const [web,fileRow]=report.rows.slice(-2);
  if(web.status==='PASS_SCOPED'&&fileRow.status==='PASS_SCOPED'){
   assert.deepEqual(web.authored,fileRow.authored,'exact host parity for stock renderer');
   assert.deepEqual(web.edited,fileRow.edited,'exact host parity for edited renderer');
  }
 }
 if(report.rows.length===stock.length*2&&report.rows.every(r=>r.status==='PASS_SCOPED'))report.status='PASS_SCOPED';
}catch(e){report.error=String(e.stack??e)}
finally{
 fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
 if(browser)await browser.close();if(site)await new Promise(r=>site.server.close(r));
}
console.log(JSON.stringify({status:report.status,rows:report.rows.map(r=>[r.preset,r.host,r.status,r.error]),error:report.error}));
if(report.status!=='PASS_SCOPED')process.exitCode=1;
