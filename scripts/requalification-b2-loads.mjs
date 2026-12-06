import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from './visual-audit.mjs';

const model='builder-circuit-mna',out='artifacts/requalification-b2-loads',dist='apps/web/dist';
const digest=b=>createHash('sha256').update(b).digest('hex');
const git=args=>execFileSync('git',args,{encoding:'utf8'}).trim();
const source=git(['rev-parse','HEAD']),build=JSON.parse(fs.readFileSync(dist+'/t02-build-provenance.json','utf8'));
const walk=p=>fs.readdirSync(p,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
  const f=path.join(p,e.name);return e.isDirectory()?walk(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),digest(fs.readFileSync(f))]];
});
assert.equal(build.distSha256,digest(JSON.stringify(walk(dist))));
assert.equal(build.indexSha256,digest(fs.readFileSync(dist+'/index.html')));
assert.equal(git(['merge-base',build.source,source]),build.source);
assert.ok(git(['diff','--name-only',build.source,source]).split('\n').filter(Boolean).every(s=>/^(scripts\/|docs\/|\.github\/workflows\/)/.test(s)));
if(process.env.PHYSFORGE_PRODUCT_SHA)assert.equal(build.source,process.env.PHYSFORGE_PRODUCT_SHA);
fs.mkdirSync(out,{recursive:true});
const {server,origin}=await startDistServer();
const close=(actual,want,tol)=>assert.ok(Number.isFinite(actual)&&Math.abs(actual-want)<=tol,JSON.stringify({actual,want,tol}));
const rows={},photos={},pageErrors=[],external=[];
const lamp=u=>.25*(Math.abs(u)+1e-6)**(-.35)*u;
const near=(a,b)=>close(a,b,1e-7*Math.max(1,Math.abs(b)));
let browser;
try {
 browser=await launchBrowser();
 const page=await browser.newPage({viewport:{width:1440,height:900},locale:'zh-CN',serviceWorkers:'block'});
 page.on('pageerror',e=>pageErrors.push(e.message));
 page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))external.push(r.url());});
 await page.goto(origin+'/PhysForge/?model='+model);
 await page.waitForFunction(()=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId==='builder-circuit-mna'&&document.querySelector('[data-testid=preset-select] option[value=rc-discharging-curve]'));
 const canvas=page.getByTestId('simulation-canvas'),play=page.locator('[data-testid="btn-play-pause"]:visible');
 const read=()=>canvas.evaluate(c=>JSON.parse(c.dataset.b2Rendered||'null'));
 const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
 const shot=async(id,tag)=>{const k=id+'-'+tag+'.png';photos[k]=digest(await page.screenshot({path:out+'/'+k}));};
 const open=async id=>{await selectPreset(page,id,true);await settle();};
 const control=async(key,v)=>{
  const input=page.getByTestId('param-slider-'+key);await input.fill(String(v));await settle();
  close(Number(await input.inputValue()),v,1e-10);return read();
 };
 const run=async t=>{
  assert.equal(await play.getAttribute('aria-label'),'运行');await play.click();
  await page.waitForFunction(t=>{
   const s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.b2Rendered||'null');
   if(!s||s.t<t)return false;
   const p=[...document.querySelectorAll('[data-testid=btn-play-pause][aria-label=暂停]')].find(x=>x.getBoundingClientRect().width>0);
   if(!p)return false;p.click();return true;
  },t,{timeout:12000});
  await settle();return read();
 };
 async function align(s){
  const q=await page.evaluate(()=>{
   const find=k=>document.querySelector('[data-testid="'+k+'"]');
   return {i:Number(find('b2-topology-readouts')?.dataset.sampleTime),q:Number(find('uplot-container')?.dataset.lastSampleT),n:Number(find('uplot-container')?.dataset.sampleCount)};
  });
  close(q.i,s.t,1e-9);close(q.q,s.t,1e-9);assert.ok(q.n>=5);return q.n;
 }
 for(const [id,charging] of [['rc-charging-curve',true],['rc-discharging-curve',false]]){
  await open(id);
  const d=await control('r1',14);
  assert.equal(d.t,0);
  const R=14+(charging?1:0),tau=R*.05,points=[];
  for(const [f,tag] of [[.5,'half-tau'],[1,'tau'],[3,'three-tau']]){
   const s=await run(f*tau);
   const e=10*Math.exp(-s.t/tau),U=charging?10-e:e,I=(charging?e:-e)/R;
   near(s.capVoltage,U);near(s.capCurrent,I);near(s.capCharge,.05*U);
   near(s.capacitorEnergy,.025*U*U);near(s.timeConstant,tau);
   near(s.sourceCurrent,charging?I:0);near(s.outputPower,I*I*14);
   // Work is found from source charge transfer; integrated Joule heat
   // follows the independent square-current integral.
   const W=charging?10*.05*U:0,J=2.5*(-Math.expm1(-2*s.t/tau)),dU=s.capacitorEnergy-(charging?0:2.5);
   near(W,J+dU);
   points.push({f,scopeSamples:await align(s),sourceWorkJ:W,totalJouleJ:J,deltaStoredJ:dU,...s});await shot(id,tag);
  }
  rows[id]={resistanceOhm:R,tau,points};
 }
 const cases=[
  {id:'divider-lamp-measurement',key:'sliderR',values:[5,15],check:(s,r)=>{
   const U=s.lampVoltage,il=lamp(U),id=U/r,I=(12-U)/(21-r);
   near(s.lampCurrent,il);near(I,il+id);near(s.totalCurrent,I);near(s.sourceTerminalVoltage,12-I);
   near(s.outputPower,U*il);near(s.sourcePower,I*12);
   near(s.sourcePower,s.internalLoss+s.upperLoss+s.lowerLoss+s.outputPower);
  }},
  {id:'closed-circuit-max-power',key:'sliderR',values:[.5,2,8],check:(s,p)=>{
   const I=12/(2+p);near(s.totalCurrent,I);near(s.terminalVoltage,p*I);near(s.outputPower,p*I*I);near(s.efficiency,p/(p+2));
  }},
  {id:'bridge-capacitor-polarity',key:'sliderR',values:[2,4,8],check:(s,p)=>{
   const I=12/(.5+1/(1/10+1/(p+6))),U=12-.5*I;
   const plate=U*(.6-6/(p+6));
   near(s.totalCurrent,I);near(s.capVoltage,plate);near(s.capCharge,.1*plate);near(s.capCurrent,0);near(s.capacitorEnergy,.05*plate*plate);
  }},
  {id:'nonlinear-diode-iv',key:'emf',values:[1,9],check:(s,E)=>{
   const U=s.terminalVoltage,I=1e-12*Math.expm1(U/.026);
   near(s.totalCurrent,I);near(E,10.5*I+U);near(s.outputPower,I*U);
  }},
  {id:'nonlinear-lamp-iv',key:'emf',values:[1,9],check:(s,E)=>{
   const U=s.terminalVoltage,I=lamp(U);
   near(s.totalCurrent,I);near(E,10.5*I+U);near(s.outputPower,I*U);
  }},
  {id:'series-parallel-branches',key:'sliderR',values:[0,6,18],check:(s,p)=>{
   const rp=p===0?0:6*p/(6+p),I=12/(6+rp),Uc=I*rp;
   near(s.totalCurrent,I);near(s.branchCurrent1,Uc/6);near(s.branchCurrent2,I-Uc/6);
   if(p>0)near(s.branchCurrent2,Uc/p);
  }},
  {id:'closed-power-short-circuit',key:'sliderR',values:[0,.5,0],check:(s,p)=>{
   if(p===0){assert.equal(s.solutionDefined,0);assert.ok(!('totalCurrent'in s)&&!('outputPower'in s));}
   else{assert.equal(s.solutionDefined,1);near(s.totalCurrent,12/p);near(s.terminalVoltage,12);}
  }}
 ];
 for(const {id,key,values,check} of cases){
  await open(id);const records=[];
  for(const [j,v] of values.entries()){
   const s=await control(key,v);
   assert.equal(s.t,0);
   if(id!=='closed-power-short-circuit')assert.equal(s.solutionDefined,1);
   check(s,v);
   if(!s.solutionDefined){
    await page.getByTestId('b2-invalid').waitFor({state:'visible'});
    assert.equal(await page.getByTestId('b2-totalCurrent').textContent(),'—');
   }
   records.push({v,...s});await shot(id,key+'-'+j);
  }
  if(id==='closed-circuit-max-power')assert.ok(records[1].outputPower>records[0].outputPower&&records[1].outputPower>records[2].outputPower);
  if(id==='bridge-capacitor-polarity')assert.ok(records[0].capVoltage<0&&Math.abs(records[1].capVoltage)<1e-10&&records[2].capVoltage>0);
  rows[id]={control:key,records};
 }
 assert.deepEqual(pageErrors,[]);assert.deepEqual(external,[]);
} finally {
 fs.writeFileSync(out+'/report.json',JSON.stringify({source,build,browser:browser?.version(),rows,photos,pageErrors,external},null,2));
 await browser?.close();await new Promise(resolve=>server.close(resolve));
}
