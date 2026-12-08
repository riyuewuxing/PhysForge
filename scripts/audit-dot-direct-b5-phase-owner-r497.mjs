import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';

const source=process.env.GITHUB_SHA,model='builder-custom-ode-lab';
assert.match(source??'',/^[a-f0-9]{40}$/);
const cases=[
 {preset:'nonlinear-duffing-expr',template:'custom-expr',x:1,target:1.2,v0:0},
 {preset:'lagrangian-driven-pendulum',template:'lagrangian-pendulum',x:1.1,target:1.2,v0:0},
 {preset:'kepler-elliptical-orbit',template:'kepler-2d',x:1.4,target:1.5,v0:1.7},
];
const out=path.resolve('artifacts/dot-direct-b5-phase-owner'),sha=b=>createHash('sha256').update(b).digest('hex');
fs.mkdirSync(out,{recursive:true});
const report={source,model,scope:'Authored Duffing, driven pendulum and abstract central-force school plots only; initial-condition geometry and axes ownership. No user code/expression, no real or operational trajectory. Prior paired trajectories are not replayed.',status:'HOLD',rows:[],exports:[]};
const pkey=q=>q.template==='lagrangian-pendulum'?'theta':'x';
const near=(a,b,k,t=1e-7)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=t,k+' '+a+' != '+b);
const site=await startDistServer(),browser=await launchBrowser();
try{
 for(const q of cases){
  const html=path.join(out,q.preset+'.html'),e=spawnSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',model,'--preset',q.preset,'--out',html],{encoding:'utf8',timeout:180000,maxBuffer:8*1024*1024});
  assert.ok(!e.error&&e.status===0,String(e.error||e.stderr||e.stdout).slice(-2000));
  const bytes=fs.readFileSync(html);report.exports.push({file:path.basename(html),bytes:bytes.length,sha256:sha(bytes)});
  for(const offline of [false,true]){
   const host=offline?'file':'web',id=offline?'sf-canvas':'simulation-canvas',row={host,preset:q.preset,status:'HOLD',errors:[],images:[]};report.rows.push(row);
   const ctx=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,locale:'zh-CN',offline,serviceWorkers:'block'}),p=await ctx.newPage();
   p.setDefaultTimeout(9000);p.on('pageerror',e=>row.errors.push(e.message));
   p.on('request',r=>{if(/^https?:/.test(r.url())&&(offline||!r.url().startsWith(site.origin+'/')))row.errors.push(r.url());});
   const cv=p.getByTestId(id),read=()=>cv.evaluate(e=>({r:e.getBoundingClientRect().toJSON(),v:JSON.parse(e.dataset.odeView||'null'),s:JSON.parse(e.dataset.odeRendered||'null')}));
   const pt=({r,v},x)=>{const ppm=Math.min(v.width,v.height)*.24*v.scale;
     return {x:r.left+(.45*v.width+v.offsetX+x*ppm)*r.width/v.width,y:r.top+(.5*v.height+v.offsetY)*r.height/v.height};};
   async function checkPoint(at,expected){
    assert.equal(await p.evaluate(({x,y})=>document.elementFromPoint(x,y)?.getAttribute('data-testid'),at),id,'actual chart point unobscured');
    await p.mouse.move(at.x,at.y);
    await p.waitForFunction(({id,expected})=>(getComputedStyle(document.querySelector('[data-testid="'+id+'"]')).cursor==='pointer')===expected,{id,expected},{timeout:4000});
   }
   async function pic(tag){const file=[host,q.preset,tag].join('-')+'.png',b=await p.screenshot({path:path.join(out,file)});row.images.push({file,bytes:b.length,sha256:sha(b)});}
   try{
    await p.goto(offline?pathToFileURL(html).href:site.origin+'/PhysForge/?model='+model);
    if(!offline){await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);await selectPreset(p,q.preset,true);}
    await p.waitForFunction(({id,mode})=>{const c=document.querySelector('[data-testid="'+id+'"]');const d=JSON.parse(c?.dataset.odeRendered||'null');return d?.template===mode&&d?.t===0&&!!c.dataset.odeView;},{id,mode:q.template});
    const at0=await read();const sk=pkey(q),vk=q.template==='kepler-2d'?'vy':(q.template==='lagrangian-pendulum'?'omega':'v');
    near(at0.s[sk],q.x,'initial chart position');near(at0.s[vk],q.v0,'initial constituent rate');
    if(q.template==='lagrangian-pendulum'){
     if(!offline&&!await p.getByTestId('right-control-panel').isVisible().catch(()=>false)){
      await p.getByTestId('btn-tools-menu').click();await p.getByTestId('btn-tools-parameter-panel').click();
     }
     const axes=offline?p.getByTestId('sf-layer-axes'):p.getByRole('checkbox',{name:'参考坐标与中心质点',exact:true});
     if(!await axes.isVisible().catch(()=>false)){
      if(offline)await p.getByTestId('sf-toggle-parameters').click();
      else await p.getByText('更多参数与图层',{exact:false}).first().click();
     }
     await checkPoint(pt(await read(),q.x),true);
     await axes.uncheck();await checkPoint(pt(await read(),q.x),false);assert.deepEqual((await read()).s,at0.s);await pic('axes-owner-disabled');
     await axes.check();
    }
    const base=await read(),a=pt(base,q.x),b=pt(base,q.target);await checkPoint(a,true);
    await p.evaluate(()=>{window.__classroomPhase=[];for(const type of ['pointerdown','pointermove','pointerup','gotpointercapture','lostpointercapture'])document.addEventListener(type,e=>window.__classroomPhase.push({type,trust:e.isTrusted,id:e.target?.getAttribute?.('data-testid'),pid:e.pointerId}),true);});
    await p.mouse.down();try{await p.mouse.move(b.x,b.y,{steps:6})}finally{await p.mouse.up();}
    await p.waitForFunction(({id,key,w})=>{const d=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.odeRendered||'null');return d?.t===0&&Math.abs(d[key]-w)<1e-8;},{id,key:sk,w:q.target});
    const after=(await read()).s;near(after[vk],q.v0,'unchanged other initial rate');
    if(q.template==='lagrangian-pendulum')near(after.energy,9.8*(1-Math.cos(q.target)),'independent initial pendulum potential');
    if(q.template==='kepler-2d')near(after.angularMomentum,q.target*q.v0,'independent abstract initial angular momentum');
    row.native=await p.evaluate(()=>window.__classroomPhase||[]);const down=row.native.find(e=>e.type==='pointerdown'&&e.id===id&&e.trust);assert.ok(down);
    for(const type of ['pointermove','pointerup','gotpointercapture','lostpointercapture'])assert.ok(row.native.some(e=>e.type===type&&e.trust&&e.pid===down.pid),type+' true captured chart handle');
    row.initial=at0.s;row.edited=after;
    await pic('native-initial-condition');assert.deepEqual(row.errors,[]);row.status='PASS_SCOPED';
   }catch(e){row.error=String(e.stack??e);try{await pic('hold')}catch{}}
   finally{await ctx.close();}
  }
 }
 if(report.rows.length===6&&report.rows.every(r=>r.status==='PASS_SCOPED'))report.status='PASS_SCOPED';
}finally{
 fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report.rows.map(r=>[r.preset,r.host,r.status,r.error])));
 await browser.close();await new Promise(r=>site.server.close(r));if(report.status==='HOLD')process.exitCode=1;
}
