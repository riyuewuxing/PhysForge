import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';

const source=process.env.GITHUB_SHA,model='em-wireframe-rotation';
assert.match(source??'',/^[a-f0-9]{40}$/);
const cases=[
 {preset:'dual-opposite-field-2x-emf',shape:'square',profile:'dual-opposite',B0:1.5,B:1.2,L:.8,H:1,M:.5,R:1,v:2,mark:-.88},
 {preset:'triangle-loop-linear-emf',shape:'triangle',profile:'single-zone',B0:1.8,B:1.5,L:.9,H:1.4,M:.5,R:.8,v:1,mark:.33},
 {preset:'circle-gradient-flux',shape:'circle',profile:'linear-gradient',B0:1,B:.8,L:.8,H:1,M:1,R:2,v:1,mark:.31},
];
const out=path.resolve('artifacts/dot-direct-e05-shape-overlaps'),sha=b=>createHash('sha256').update(b).digest('hex');
fs.mkdirSync(out,{recursive:true});const report={source,model,scope:'Independent ideal flux and area evidence for three classroom closed-loop shapes/field profiles. Native scalar on a field glyph, no physical equipment, release optimization or repeated uniform rectangle case.',status:'HOLD',rows:[],exports:[]};
const near=(a,b,k,tol=1e-7)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=tol,k+': '+a+' vs '+b);
function independent(q,y){
 const r=q.L/2;
 if(q.profile==='dual-opposite'){
  assert.ok(y>-q.H-r+.04&&y<-q.H+r-.04,'actual loop straddles only the interface, not an outer field edge');
  return {flux:2*q.B*q.L*(y+q.H),derivative:2*q.B*q.L};
 }
 assert.ok(y>-r+.04&&y<r-.04,'actual loop has a partial upper overlap');
 if(q.shape==='triangle'){
  const d=r-y;
  return {flux:q.B*(q.L*d-.5*d*d),derivative:-q.B*(q.L-d)};
 }
 let area=0,flux=0;const lo=-Math.PI/2,hi=Math.asin(-y/r),n=4096,d=(hi-lo)/n;
 for(let i=0;i<=n;i++){
  const a=lo+i*d,u=r*Math.sin(a),jac=2*r*r*Math.cos(a)**2,weight=i===0||i===n?1:i%2?4:2;
  area+=weight*jac;flux+=weight*jac*q.B*(1-(y+u)/(2*q.H));
 }
 area*=d/3;flux*=d/3;
 return {flux,derivative:-2*q.B*Math.sqrt(r*r-y*y)-q.B*area/(2*q.H)};
}
const site=await startDistServer(),browser=await launchBrowser();
try{
 for(const q of cases){
  const html=path.join(out,q.preset+'.html'),x=spawnSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',model,'--preset',q.preset,'--out',html],{encoding:'utf8',timeout:180000,maxBuffer:8*1024*1024});
  assert.ok(!x.error&&x.status===0,String(x.error||x.stderr||x.stdout).slice(-2000));const b=fs.readFileSync(html);report.exports.push({file:path.basename(html),bytes:b.length,sha256:sha(b)});
  for(const offline of [false,true]){
   const host=offline?'file':'web',id=offline?'sf-canvas':'simulation-canvas',row={host,preset:q.preset,status:'HOLD',errors:[],images:[]};report.rows.push(row);
   const ctx=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,locale:'zh-CN',offline,serviceWorkers:'block'}),p=await ctx.newPage();
   p.setDefaultTimeout(10500);p.on('pageerror',e=>row.errors.push(e.message));p.on('request',r=>{if(/^https?:/.test(r.url())&&(offline||!r.url().startsWith(site.origin+'/')))row.errors.push(r.url());});
   const read=()=>p.getByTestId(id).evaluate(c=>JSON.parse(c.dataset.wireRendered||'null'));
   const group=p.getByTestId('direct-scalar-field-B'),field=p.getByTestId('direct-scalar-value-magneticB'),pl=p.getByTestId(offline?'sf-play-pause':'btn-play-pause').first();
   async function shot(tag){const file=[q.preset,host,tag].join('-')+'.png',b=await p.screenshot({path:path.join(out,file)});row.images.push({file,bytes:b.length,sha256:sha(b)});}
   try{
    await p.goto(offline?pathToFileURL(html).href:site.origin+'/PhysForge/?model='+model);
    if(!offline){await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);await selectPreset(p,q.preset,true);}
    await p.waitForFunction(({id,q})=>{const d=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.wireRendered||'null');return d?.t===0&&d.loopShape===q.shape&&d.fieldProfile===q.profile&&d.magneticB===q.B0;},{id,q});
    const before=await read();near(before.centerY,q.L/2+.25,'true authored center');near(before.fluxWb,0,'closed loop entirely outside field initially');near(before.vy,-q.v,'initial velocity');
    await p.evaluate(()=>{window.__e05Field=[];for(const type of ['input','keydown','click','submit'])document.addEventListener(type,e=>window.__e05Field.push({type,id:e.target?.getAttribute?.('data-testid'),trust:e.isTrusted,key:e.key}),true);});
    await group.click();await field.waitFor({state:'visible'});near(Number(await field.inputValue()),q.B0,'native authored B');
    await field.fill(String(q.B));await field.press('Enter');await field.waitFor({state:'hidden'});
    await p.waitForFunction(({id,B})=>{const f=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.wireRendered||'null');return f?.t===0&&Math.abs(f.magneticB-B)<1e-9;},{id,B:q.B});
    const edited=await read();near(edited.centerY,before.centerY,'geometry unchanged in new field');near(edited.vy,before.vy,'velocity retained');
    row.native=await p.evaluate(()=>window.__e05Field);assert.ok(row.native.some(e=>e.type==='input'&&e.trust&&e.id==='direct-scalar-value-magneticB'));assert.ok(row.native.some(e=>e.type==='keydown'&&e.trust&&e.key==='Enter'));
    await shot('actual-local-field-change');
    await pl.click();
    await p.waitForFunction(({id,y})=>{const d=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.wireRendered||'null');return d?.t>0&&d.centerY<=y;},{id,y:q.mark},{timeout:11000});
    await pl.click();const frame=await read();await p.waitForTimeout(100);near((await read()).t,frame.t,'real paused sample remains still');
    const ref=independent(q,frame.centerY),v=frame.vy,emf=-ref.derivative*v,I=emf/q.R,F=ref.derivative*I;
    assert.ok(v<0&&F>0,'actual magnetic drag opposes downward laboratory motion');
    near(frame.fluxWb,ref.flux,'independent area/field flux',4e-7);near(frame.cuttingFactorWbPerM,ref.derivative,'independent flux slope',5e-7);near(frame.emfV,emf,'signed induced emf',2e-6);near(frame.currentA,I,'signed virtual resistor current',2e-6);near(frame.ampereForceN,F,'signed magnetic reaction',3e-6);
    const e=0.5*q.M*v*v+q.M*9.8*frame.centerY+frame.jouleHeatJ,E0=.5*q.M*q.v*q.v+q.M*9.8*before.centerY;
    near(e,E0,'independent Joule-heat+potential+kinetic closure',2e-5);
    row.before=before;row.edited=edited;row.final=frame;row.independent={...ref,emf,I,F,e,E0};
    await shot('actual-field-overlap-and-flux');assert.deepEqual(row.errors,[]);row.status='PASS_SCOPED';
   }catch(e){row.error=String(e.stack??e);try{await shot('hold')}catch{}}
   finally{await ctx.close();}
  }
 }
 if(report.rows.length===6&&report.rows.every(r=>r.status==='PASS_SCOPED'))report.status='PASS_SCOPED';
}finally{
 fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report.rows.map(r=>[r.preset,r.host,r.status,r.error])));
 await browser.close();await new Promise(r=>site.server.close(r));if(report.status==='HOLD')process.exitCode=1;
}
