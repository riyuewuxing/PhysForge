import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const offline=process.argv[2]==='offline';
const out='artifacts/dot-direct-compound-'+(offline?'offline':'web');
fs.mkdirSync(out,{recursive:true});
const report={source:process.env.GITHUB_SHA,mode:offline?'file:// offline':'web',rows:[],images:[],errors:[]};
const site=offline?null:await startDistServer(),browser=await launchBrowser();
const id=offline?'sf-canvas':'simulation-canvas';
const cases=[
 {model:'comp-rigid-rolling-slip',preset:'solid-sphere-slip-to-roll',file:'c01.html',
  group:'slip-properties',key:'muK',value:.40,ds:'rigidRollingRendered'},
 {model:'comp-chaos-normal-coriolis',preset:'coupled-normal-modes-beat',file:'c02.html',
  group:'normal-mode-inputs',key:'springKc',value:16,ds:'advancedMechanicsRendered'},
];
async function shot(p,index,status){
 const file=cases[index].file.replace('.html','')+'-'+status+'.png';
 const b=await p.screenshot({path:out+'/'+file});
 report.images.push({file,sha256:createHash('sha256').update(b).digest('hex')});
}
async function rendered(p,ds,predicate,args={}){
 const handle=await p.waitForFunction(({id,ds,predicate,args})=>{
  const val=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset[ds]||'null');
  if(!val)return false;
  if(predicate==='before')return val.t===0?val:false;
  if(predicate==='rolling')return val.t===0&&Math.abs(val.mu-args.value)<1e-8?val:false;
  if(predicate==='normal')return val.t===0&&Math.abs(val.params?.springKc-args.value)<1e-8?val:false;
  if(predicate==='rolled')return val.mode==='pure-rolling'&&val.tC>0?val:false;
  return false;
 },{id,ds,predicate,args});
 return await handle.jsonValue();
}
const near=(a,b,eps=1e-7)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=eps,'expected '+b+' got '+a);
async function run(c,i){
 const ctx=await browser.newContext({viewport:{width:1440,height:900},locale:'zh-CN',hasTouch:offline,offline,serviceWorkers:'block'});
 const p=await ctx.newPage();p.setDefaultTimeout(10000);
 p.on('pageerror',e=>report.errors.push({model:c.model,kind:'pageerror',message:e.message}));
 p.on('request',r=>{
  if(/^https?:/.test(r.url())&&(!site||!r.url().startsWith(site.origin+'/')))report.errors.push({model:c.model,kind:'external-request',url:r.url()});
 });
 try{
  await p.goto(offline?pathToFileURL(process.cwd()+'/artifacts/direct-offline-html/'+c.file).href:site.origin+'/PhysForge/?model='+c.model);
  if(!offline){
   await p.waitForFunction(m=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===m,c.model);
   await p.getByTestId('preset-select').selectOption(c.preset);
  }
  const before=await rendered(p,c.ds,'before');
  assert.equal(i===0?before.scenario:before.mode,i===0?'flat-bowling-slip':'normal-modes');
  near(i===0?before.mu:before.params.springKc,i===0?.25:10);
  const group=p.getByTestId('direct-scalar-'+c.group);
  if(offline)await group.tap();else await group.click();
  const field=p.getByTestId('direct-scalar-value-'+c.key);
  await field.fill(String(c.value));
  const apply=field.locator('xpath=..').getByRole('button',{name:'应用'});
  if(offline)await apply.tap();else await apply.click();
  const after=await rendered(p,c.ds,i===0?'rolling':'normal',{value:c.value});
  const row={model:c.model,preset:c.preset,changed:c.key,value:c.value,mode:report.mode,input:offline?'browser-native touch':'mouse'};
  if(i===0){
   assert.equal(after.shape,'solid-sphere');
   near(after.v0,7);near(after.omega0,0);near(after.v,7);near(after.q.u,7);near(after.q.f,-.40*2*9.8);
   const expectedT=2*7/(7*.40*9.8),expectedV=5;
   const play=p.getByTestId(offline?'sf-play-pause':'btn-play-pause').first();
   if(offline)await play.tap();else await play.click();
   const moved=await rendered(p,c.ds,'rolled');
   if(offline)await play.tap();else await play.click();
   await group.waitFor({state:'hidden'});
   near(moved.tC,expectedT,2e-6);near(moved.vC,expectedV,2e-6);
   near(moved.v-moved.omega*moved.R,0,2e-6);
   row.physics={eventTime:moved.tC,expectedT,eventSpeed:moved.vC,expectedV};
  }else{
   const wIn=Math.sqrt(25),wAnti=Math.sqrt(25+2*16);
   near(after.params.springKw,25);near(after.params.m1Kg,1);assert.equal(after.params.normalExcite,'single-beat');
   near(after.q.w1,wIn);near(after.q.w2,wAnti);
   row.physics={modeInPhase:after.q.w1,expectedInPhase:wIn,modeAntiPhase:after.q.w2,expectedAntiPhase:wAnti};
  }
  await shot(p,i,'scoped');
  report.rows.push({...row,status:'PASS_SCOPED'});
 }catch(e){
  report.rows.push({model:c.model,preset:c.preset,status:'HOLD',error:String(e.stack??e)});
  try{await shot(p,i,'HOLD');}catch{}
 }finally{await ctx.close();}
}
try{
 const indices=process.env.PF_DIRECT_COMPOUND_ONLY==='c01'?[0]:[0,1];
 for(const i of indices)await run(cases[i],i);
 assert.equal(report.rows.length,indices.length);
 assert.ok(report.rows.every(r=>r.status==='PASS_SCOPED'),JSON.stringify(report.rows));
 assert.deepEqual(report.errors,[]);
}finally{
 fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));
 await browser.close();
 if(site)await new Promise(r=>site.server.close(r));
}
