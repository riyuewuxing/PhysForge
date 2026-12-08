import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { launchBrowser,startDistServer } from './visual-audit.mjs';

const offline=process.argv[2]==='offline',host=offline?'file':'web',model='builder-circuit-mna';
const out='artifacts/dot-direct-b2-loads-'+host, id=offline?'sf-canvas':'simulation-canvas';
const cases=[
  {preset:'divider-lamp-measurement',kind:'divider',top:'divider-lamp',E:12,r:1,R:10,edit:['emf',14]},
  {preset:'nonlinear-diode-iv',kind:'diode',top:'nonlinear-lamp-diode',E:5,r:.5,R:10,edit:['emf',6]},
  {preset:'nonlinear-lamp-iv',kind:'lamp',top:'nonlinear-lamp-diode',E:5,r:.5,R:10,edit:['emf',6]},
  {preset:'closed-power-short-circuit',kind:'undefined-ideal',top:'closed-power',E:12,r:0,R:0,edit:['internalR',1]}
];
const active=process.env.PF_B2_LOADS_FOCUS==='nonlinear-loads'?cases.filter(c=>c.kind==='lamp'||c.kind==='diode'):cases;
const report={source:process.env.GITHUB_SHA,scope:'known ideal classroom circuits only; no hardware',host,errors:[],rows:[],images:[],status:'HOLD'};
const hash=x=>createHash('sha256').update(x).digest('hex');
fs.mkdirSync(out,{recursive:true});
const site=offline?null:await startDistServer(), browser=await launchBrowser();
const close=(x,y,name)=>assert.ok(Number.isFinite(x)&&Math.abs(x-y)<=2e-6*Math.max(1,Math.abs(y)),name+': '+x+' != '+y);
function lamp(v){return .25*Math.pow(v+1e-6,-.35)*v;}
function current(kind,v){return kind==='diode'?1e-12*Math.expm1(v/.026):lamp(v);}
function bisect(E,residual){let low=0,hi=E;for(let i=0;i<75;i++){const mid=(low+hi)/2;if(residual(mid)<0)low=mid;else hi=mid;}return (low+hi)/2;}
function oracle(spec,E,r){
 if(spec.kind==='undefined-ideal')return r===0?null:{I:E/r,U:0,P:0,eta:0};
 if(spec.kind==='divider'){
   const series=20-spec.R+r;
   const U=bisect(E,u=>u+series*(u/spec.R+lamp(u))-E),I=U/spec.R+lamp(U),P=U*lamp(U);
   return {I,U,P,eta:P/(E*I),branch1:U/spec.R,branch2:lamp(U)};
 }
 const series=r+spec.R,U=bisect(E,u=>u+series*current(spec.kind,u)-E),I=current(spec.kind,U),P=U*I;
 return {I,U,P,eta:P/(E*I)};
}
async function run(spec){
 const context=await browser.newContext({offline,hasTouch:true,locale:'zh-CN',viewport:{width:1440,height:900},serviceWorkers:'block'}),page=await context.newPage();
 page.setDefaultTimeout(12000);
 page.on('pageerror',e=>report.errors.push(e.message));
 page.on('console',e=>{if(e.type()==='error')report.errors.push(e.text());});
 page.on('request',r=>{if(/^https?:/.test(r.url())&&(!site||!r.url().startsWith(site.origin+'/')))report.errors.push('out-of-origin network '+host);});
 const take=async tag=>{const filename=spec.preset+'-'+tag+'.png',b=await page.screenshot({path:out+'/'+filename});report.images.push({filename,sha256:hash(b),bytes:b.length});};
 const canvas=page.getByTestId(id),state=()=>canvas.evaluate(el=>JSON.parse(el.dataset.b2Rendered||'null'));
 const name=k=>(offline?'sf-param-':'param-slider-')+k;
 const read=k=>page.getByTestId(name(k)).inputValue().then(Number);
 async function observed(E,r){
  const s=await state(),o=oracle(spec,E,r);
  close(s.t,0,'initial-state exact time');assert.equal(s.topology,spec.top);
  if(o===null){assert.equal(s.solutionDefined,0,'ideal singular classroom topology is undefined');for(const k of ['totalCurrent','terminalVoltage','outputPower','efficiency'])assert.equal(k in s,false,'undefined condition must not publish fake measured '+k);}
  else{
    assert.equal(s.solutionDefined,1);
    close(s.totalCurrent,o.I,'independent KCL total');
    close(s.terminalVoltage,o.U,'independent terminal/load voltage');
    close(s.outputPower,o.P,'independent load power');
    close(s.efficiency,o.eta,'independent efficiency');
    if(spec.kind==='divider'){close(s.branchCurrent1,o.branch1,'lower resistor current');close(s.branchCurrent2,o.branch2,'nonlinear lamp current');}
  }
  return {actual:s,independent:o};
 }
 let exported=null;
 try{
  if(offline){
    const f=path.resolve('artifacts/direct-offline-html/'+spec.preset+'.html'),b=fs.readFileSync(f);exported={bytes:b.length,sha256:hash(b)};
    await page.goto(pathToFileURL(f).href);
    assert.equal(await page.locator('[data-preset-id="'+spec.preset+'"]').getAttribute('aria-pressed'),'true');
  }else{
    await page.goto(site.origin+'/PhysForge/?model='+model);
    await page.getByTestId('preset-select').selectOption(spec.preset);
  }
  await page.waitForFunction(({id,top})=>JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.b2Rendered||'null')?.topology===top,{id,top:spec.top});
  close(await read('emf'),spec.E,'exact stock source lattice');close(await read('internalR'),spec.r,'exact stock r');
  const before=await observed(spec.E,spec.r);await take('stock');
  const [key,target]=spec.edit,trigger=page.getByTestId('direct-scalar-circuit-source');
  await (offline?trigger.tap():trigger.click());
  const input=page.getByTestId('direct-scalar-value-'+key);
  await input.fill(String(target));assert.equal(await input.evaluate(el=>el.validity.valid),true,'valid native numeric input');
  const apply=input.locator('xpath=..').getByRole('button',{name:'应用'});
  await (offline?apply.tap():apply.click());
  await page.waitForFunction(({key:v,w})=>Number(document.querySelector('[data-testid="'+v+'"]')?.value)===w,{key:name(key),w:target});
  const after=await observed(key==='emf'?target:spec.E,key==='internalR'?target:spec.r);
  await take('after-local-source');
  return {preset:spec.preset,status:'PASS_SCOPED',exported,before,after,edit:spec.edit};
 }catch(e){await take('HOLD').catch(()=>{});return {preset:spec.preset,status:'HOLD',error:String(e.stack||e),exported};}
 finally{await context.close();}
}
try{
 for(const spec of active)report.rows.push(await run(spec));
 if(report.errors.length===0&&report.rows.every(x=>x.status==='PASS_SCOPED'))report.status='PASS_SCOPED';else process.exitCode=1;
}finally{
 fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));await browser.close();if(site)await new Promise(resolve=>site.server.close(resolve));
}