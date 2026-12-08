import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';

const source=process.env.GITHUB_SHA,model='comp-chaos-normal-coriolis',preset='chaos-double-pendulum';
assert.match(source??'',/^[a-f0-9]{40}$/);
const out=path.resolve('artifacts/dot-direct-c02-bob-capture'),html=path.join(out,preset+'.html'),h=b=>createHash('sha256').update(b).digest('hex');
fs.mkdirSync(out,{recursive:true});
const report={source,model,preset,scope:'Classroom double pendulum only. Native second rod radius, owner gating and actual active cancellation; no old dynamics, operational scenario, or other modes.',status:'HOLD',rows:[]};
const exp=spawnSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',model,'--preset',preset,'--out',html],{encoding:'utf8',timeout:180000,maxBuffer:8*1024*1024});
assert.ok(!exp.error&&exp.status===0,String(exp.error||exp.stderr||exp.stdout).slice(-2000));
const bytes=fs.readFileSync(html);report.html={file:path.basename(html),bytes:bytes.length,sha256:h(bytes)};
const site=await startDistServer(),browser=await launchBrowser();
try{
 for(const offline of [false,true]){
  const id=offline?'sf-canvas':'simulation-canvas',host=offline?'file':'web',row={host,status:'HOLD',images:[],errors:[]};report.rows.push(row);
  const ctx=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,locale:'zh-CN',offline,hasTouch:true,serviceWorkers:'block'}),p=await ctx.newPage();
  p.setDefaultTimeout(10000);p.on('pageerror',e=>row.errors.push(e.message));
  p.on('request',r=>{if(/^https?:/.test(r.url())&&(offline||!r.url().startsWith(site.origin+'/')))row.errors.push(r.url());});
  const cv=p.getByTestId(id),read=()=>cv.evaluate(c=>({r:c.getBoundingClientRect().toJSON(),s:JSON.parse(c.dataset.advancedMechanicsRendered||'null'),v:JSON.parse(c.dataset.advancedMechanicsView||'null')}));
  const pt=({r,v},b)=>{const ppm=Math.min(v.width,v.height)*.24*v.scale;return {x:r.left+(.45*v.width+v.offsetX+b.x*ppm)*r.width/v.width,y:r.top+(.5*v.height+v.offsetY-b.y*ppm)*r.height/v.height};};
  const near=(a,b,k,t=1e-8)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=t,k+' '+a+' != '+b);
  const state=s=>({t:s.t,params:s.params,bobs:s.bobs,state:s.state,obs:s.obs});
  const snap=async tag=>{const file=host+'-'+tag+'.png',b=await p.screenshot({path:path.join(out,file)});row.images.push({file,bytes:b.length,sha256:h(b)});};
  const settle=()=>p.evaluate(async()=>{for(let i=0;i<4;i++)await new Promise(requestAnimationFrame);});
  async function hover(at,want){
   assert.equal(await p.evaluate(({x,y})=>document.elementFromPoint(x,y)?.getAttribute('data-testid'),at),id,'real rod endpoint unobscured');
   await p.mouse.move(at.x,at.y);await p.waitForFunction(({id,want})=>(getComputedStyle(document.querySelector('[data-testid="'+id+'"]')).cursor==='pointer')===want,{id,want},{timeout:4500});
  }
  try {
   await p.goto(offline?pathToFileURL(html).href:site.origin+'/PhysForge/?model='+model);
   if(!offline){await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);await selectPreset(p,preset,true);}
   await p.waitForFunction(id=>{const c=document.querySelector('[data-testid="'+id+'"]');const s=JSON.parse(c?.dataset.advancedMechanicsRendered||'null');return s?.mode==='double-pendulum'&&s.t===0&&s.params?.l2M===1&&!!c.dataset.advancedMechanicsView;},id);
   if(!offline&&!await p.getByTestId('right-control-panel').isVisible().catch(()=>false)){
    if(!await p.getByTestId('tools-menu').isVisible())await p.getByTestId('btn-tools-menu').click();
    await p.getByTestId('btn-tools-parameter-panel').click();
   }
   const toggle=offline?p.getByTestId('sf-layer-main'):p.getByRole('checkbox',{name:'混沌分叉 / 简正波形 / 双系对照',exact:true});
   if(!await toggle.isVisible().catch(()=>false)){
    if(offline)await p.getByTestId('sf-toggle-parameters').click();
    else await p.getByText('更多参数与图层',{exact:false}).first().click();
   }
   await toggle.waitFor({state:'visible'});
   const before=await read();await hover(pt(before,before.s.bobs[1]),true);
   await toggle.uncheck();await settle();const hidden=await read();await hover(pt(hidden,before.s.bobs[1]),false);
   assert.deepEqual(state(hidden.s),state(before.s));await snap('actual-body-layer-disabled');
   await toggle.check();await settle();const opened=await read(),[a,b]=opened.s.bobs;
   const from=pt(opened,b),to=pt(opened,{x:a.x+1.2*(b.x-a.x),y:a.y+1.2*(b.y-a.y)});
   await hover(from,true);
   await p.evaluate(()=>{window.__c02Rod=[];for(const type of ['pointerdown','pointermove','pointerup','gotpointercapture','pointercancel','lostpointercapture'])document.addEventListener(type,e=>window.__c02Rod.push({type,id:e.target?.getAttribute?.('data-testid'),kind:e.pointerType,trust:e.isTrusted,pid:e.pointerId}),true);});
   await p.mouse.down();try{await p.mouse.move(to.x,to.y,{steps:8})}finally{await p.mouse.up();}
   await p.waitForFunction(id=>{const d=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.advancedMechanicsRendered||'null');return d?.t===0&&d.params?.l2M===1.2;},id);
   const edit=await read(),[aa,bb]=edit.s.bobs;near(Math.hypot(bb.x-aa.x,bb.y-aa.y),1.2,'actual independent second radius');
   near(Math.hypot(aa.x,aa.y),1,'first radius remains drawn');near(edit.s.params.theta1Deg,135,'first angle unchanged');near(edit.s.params.theta2Deg,135,'pure radial second edit');
   row.native=await p.evaluate(()=>window.__c02Rod);assert.ok(row.native.some(e=>e.trust&&e.id===id&&e.kind==='mouse'&&e.type==='pointerdown'));
   await snap('independent-second-rod-size');
   const at=pt(edit,bb);await hover(at,true);
   const dev=await ctx.newCDPSession(p);
   await dev.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...at,id:1}]});
   await dev.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:at.x+.5,y:at.y,id:1}]});
   await settle();
   const lastAccepted=await read();
   near(lastAccepted.s.params.l1M,edit.s.params.l1M,'first rod stays unchanged during contact');
   near(lastAccepted.s.params.l2M,edit.s.params.l2M,'second length unchanged for sub-step motion');
   assert.ok(Math.abs(lastAccepted.s.params.theta2Deg-edit.s.params.theta2Deg)<=.8,'sub-pixel native movement may commit only a small allowed angle step');
   assert.equal(lastAccepted.s.t,0);
   await dev.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
   await settle();
   const trace=await p.evaluate(()=>window.__c02Rod);const down=trace.find(e=>e.kind==='touch'&&e.trust&&e.id===id&&e.type==='pointerdown');assert.ok(down);
   for(const type of ['gotpointercapture','pointercancel','lostpointercapture'])assert.ok(trace.some(e=>e.type===type&&e.trust&&e.pid===down.pid),type+' for real active second rod');
   assert.deepEqual(state((await read()).s),state(lastAccepted.s),'cancel does not roll back the latest actual accepted edit');
   const afterCancel=await read();
   await p.mouse.move(at.x+22,at.y+16);await settle();
   assert.deepEqual(state((await read()).s),state(afterCancel.s),'released contact does not mutate the physical state on later pointer movement');
   row.cancel=trace.filter(e=>e.pid===down.pid);row.after=afterCancel.s;row.lastAccepted=lastAccepted.s;
   await snap('real-cancel-retains-initial-state');assert.deepEqual(row.errors,[]);row.status='PASS_SCOPED';
  }catch(e){row.error=String(e.stack??e);try{await snap('hold')}catch{}}
  finally{await ctx.close();}
 }
 if(report.rows.length===2&&report.rows.every(r=>r.status==='PASS_SCOPED'))report.status='PASS_SCOPED';
}finally{
 fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report.rows.map(r=>[r.host,r.status,r.error])));
 await browser.close();await new Promise(r=>site.server.close(r));if(report.status==='HOLD')process.exitCode=1;
}
