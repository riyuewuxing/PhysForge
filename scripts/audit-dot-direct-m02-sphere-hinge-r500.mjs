import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';

const source=process.env.GITHUB_SHA,model='mech-dynamic-equilibrium';
assert.match(source??'',/^[a-f0-9]{40}$/);
const specs=[
 {preset:'hemisphere-suspended-rope',mode:'sphere',before:35,after:45},
 {preset:'hinged-rod-compression-tension',mode:'hinge',before:60,after:100}
],out=path.resolve('artifacts/dot-direct-m02-sphere-hinge'),sha=b=>createHash('sha256').update(b).digest('hex');
fs.mkdirSync(out,{recursive:true});
const report={source,model,scope:'Only two ordinary classroom quasi-static authored poses: smooth hemisphere and ideal hinged rod. No real loads, construction, or structural design, not a motion trajectory.',status:'HOLD',rows:[],exports:[]};
const rad=d=>Math.PI*d/180;
const near=(a,b,l,t=1e-7)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=t,l+': '+a+' != '+b);
function theory(mode,deg){
 const b=rad(deg),W=19.6;
 if(mode==='sphere'){const L=Math.hypot(Math.sin(b),1.6-Math.cos(b));return {force1:W/1.6,force2:W*L/1.6,ropeLengthM:L};}
 const a=rad(30),D=Math.sin(a+b),C=W*Math.cos(b)/D,T=W*Math.cos(a)/D;
 return {force1:Math.abs(C),force2:T,rodAxialForceN:C};
}
const site=await startDistServer(),browser=await launchBrowser();
try {
 for(const q of specs){
  const html=path.join(out,q.preset+'.html'),ex=spawnSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',model,'--preset',q.preset,'--out',html],{encoding:'utf8',timeout:180000,maxBuffer:8*1024*1024});
  assert.ok(!ex.error&&ex.status===0,String(ex.error||ex.stderr||ex.stdout).slice(-2000));
  const bytes=fs.readFileSync(html);report.exports.push({file:path.basename(html),bytes:bytes.length,sha256:sha(bytes)});assert.ok(bytes.length<=2500000);
  for(const offline of [false,true]){
   const host=offline?'file':'web',id=offline?'sf-canvas':'simulation-canvas',row={host,preset:q.preset,case:q.mode,status:'HOLD',errors:[],images:[]};report.rows.push(row);
   const ctx=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,locale:'zh-CN',offline,serviceWorkers:'block'}),p=await ctx.newPage();
   p.setDefaultTimeout(9500);p.on('pageerror',e=>row.errors.push(e.message));
   p.on('request',r=>{if(/^https?:/.test(r.url())&&(offline||!r.url().startsWith(site.origin+'/')))row.errors.push(r.url());});
   const cv=p.getByTestId(id),
    read=()=>cv.evaluate(c=>({s:JSON.parse(c.dataset.equilibriumRendered||'null'),v:JSON.parse(c.dataset.equilibriumViewport||'null'),r:c.getBoundingClientRect().toJSON()}));
   const at=({r,v},deg)=>{const a=rad(deg),x=q.mode==='sphere'?-Math.sin(a):-1.48*Math.cos(a),y=q.mode==='sphere'?Math.cos(a):1.48*Math.sin(a),ppm=Math.min(v.width,v.height)*.24*v.scale;
     return {x:r.left+(.45*v.width+v.offsetX+x*ppm)*r.width/v.width,y:r.top+(.5*v.height+v.offsetY-y*ppm)*r.height/v.height};};
   const exact=(s,d)=>{near(s.angleDeg,d,'actual displayed geometry angle');assert.equal(s.solutionDefined,1);near(s.netResidualN,0,'actual vector closure');for(const [k,v] of Object.entries(theory(q.mode,d)))near(s[k],v,k+' independent');};
   async function snap(tag){const file=[q.mode,host,tag].join('-')+'.png',b=await p.screenshot({path:path.join(out,file)});row.images.push({file,bytes:b.length,sha256:sha(b)});}
   try {
    await p.goto(offline?pathToFileURL(html).href:site.origin+'/PhysForge/?model='+model);
    if(!offline){await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);await selectPreset(p,q.preset,true);}
    await p.waitForFunction(({id,deg})=>{const c=document.querySelector('[data-testid="'+id+'"]');const d=JSON.parse(c?.dataset.equilibriumRendered||'null');return d?.t===0&&d.angleDeg===deg&&!!c.dataset.equilibriumViewport;},{id,deg:q.before});
    const before=await read();exact(before.s,q.before);const from=at(before,q.before),to=at(before,q.after);
    assert.equal(await p.evaluate(({x,y})=>document.elementFromPoint(x,y)?.getAttribute('data-testid'),from),id,'actual equilibrium angle geometry is unobscured');
    await p.mouse.move(from.x,from.y);
    await p.waitForFunction(id=>getComputedStyle(document.querySelector('[data-testid="'+id+'"]')).cursor==='pointer',id,{timeout:4500});
    await p.evaluate(()=>{window.__m02Inputs=[];for(const type of ['pointerdown','pointermove','pointerup','gotpointercapture','lostpointercapture'])document.addEventListener(type,e=>window.__m02Inputs.push({type,trust:e.isTrusted,id:e.target?.getAttribute?.('data-testid'),pid:e.pointerId}),true);});
    await snap('authored-force-geometry');
    await p.mouse.down();try{await p.mouse.move(to.x,to.y,{steps:10})}finally{await p.mouse.up();}
    await p.waitForFunction(({id,target})=>{const d=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.equilibriumRendered||'null');return d?.t===0&&d.angleDeg===target;},{id,target:q.after});
    const after=(await read()).s;exact(after,q.after);assert.equal(after.t,0);
    if(q.mode==='sphere'){near(after.force1,before.s.force1,'normal force not an editable output');assert.ok(after.force2>before.s.force2);}
    else assert.ok(before.s.rodAxialForceN>0&&after.rodAxialForceN<0,'actual signed axial load switches between positive and negative');
    row.native=await p.evaluate(()=>window.__m02Inputs);const down=row.native.find(e=>e.type==='pointerdown'&&e.trust&&e.id===id);assert.ok(down);
    for(const type of ['pointermove','pointerup','gotpointercapture','lostpointercapture'])assert.ok(row.native.some(e=>e.type===type&&e.trust&&e.pid===down.pid));
    row.before=before.s;row.after=after;row.independent={before:theory(q.mode,q.before),after:theory(q.mode,q.after)};
    await snap('native-angle-and-forces');assert.deepEqual(row.errors,[]);row.status='PASS_SCOPED';
   }catch(e){row.error=String(e.stack??e);try{await snap('hold')}catch{}}
   finally{await ctx.close();}
  }
 }
 if(report.rows.length===4&&report.rows.every(r=>r.status==='PASS_SCOPED'))report.status='PASS_SCOPED';
}finally{
 fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report.rows.map(r=>[r.host,r.preset,r.status,r.error])));
 await browser.close();await new Promise(r=>site.server.close(r));if(report.status==='HOLD')process.exitCode=1;
}
