import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';

const source=process.env.GITHUB_SHA,model='mech-constrained-velocity';
assert.match(source??'',/^[a-f0-9]{40}$/);
const cases=[
 {preset:'wedge-vertical-rod',mode:'wedge-rod',deg:37,edit:42,D:2,u:2},
 {preset:'dual-rope-asymmetric',mode:'dual-rope-pull',deg:45,edit:49,D:3,u:1.5,right:.9}
];
const out=path.resolve('artifacts/dot-direct-m03-wedge-dual'),sha=b=>createHash('sha256').update(b).digest('hex');
fs.mkdirSync(out,{recursive:true});
const report={source,model,status:'HOLD',scope:'Ordinary classroom wedge plus two ropes initialized with real on-apparatus angle handle. Position, signed velocities and projection constraints verified independent of app. No force claim, hardware or replay of ladder/boat.',rows:[],exports:[]};
const near=(a,b,t,msg)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=t,msg+': '+a+' expected '+b);
const rad=d=>Math.PI*d/180;
const witness=(q,t)=>{const a=rad(q.edit),D=q.D,u=q.u;
 if(q.mode==='wedge-rod'){
  return {xA:u*t,yA:0,xB:.75*D,yB:(D*.25+u*t)*Math.tan(a),vAx:u,vAy:0,vBx:0,vBy:u*Math.tan(a),projection1:u*Math.sin(a),projection2:u*Math.sin(a)};
 }
 const L0=D/(2*Math.cos(a)),r=q.right,l1=L0-u*t,l2=L0-r*t,
  x=(D*D+l1*l1-l2*l2)/(2*D),y=-Math.sqrt(l1*l1-x*x),vx=(-u*l1+r*l2)/D,vy=(-u*l1-x*vx)/y;
 return {xA:x,yA:y,xB:0,yB:0,vAx:vx,vAy:vy,vBx:0,vBy:0,projection1:u,projection2:r};
};
const site=await startDistServer(),browser=await launchBrowser();
try{
 for(const q of cases){
  const html=path.join(out,q.preset+'.html'),c=spawnSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',model,'--preset',q.preset,'--out',html],{encoding:'utf8',timeout:180000,maxBuffer:8*1024*1024});
  assert.ok(!c.error&&c.status===0,String(c.error||c.stderr||c.stdout).slice(-2000));
  const b=fs.readFileSync(html);report.exports.push({file:path.basename(html),bytes:b.length,sha256:sha(b)});assert.ok(b.length<2500000);
  for(const offline of [false,true]){
   const id=offline?'sf-canvas':'simulation-canvas',host=offline?'file':'web',row={host,preset:q.preset,status:'HOLD',images:[],errors:[]};report.rows.push(row);
   const ctx=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,locale:'zh-CN',offline,serviceWorkers:'block'}),p=await ctx.newPage();
   p.setDefaultTimeout(11000);p.on('pageerror',e=>row.errors.push(e.message));
   p.on('request',r=>{if(/^https?:/.test(r.url())&&(offline||!r.url().startsWith(site.origin+'/')))row.errors.push(r.url());});
   const cv=p.getByTestId(id),read=()=>cv.evaluate(c=>({r:c.getBoundingClientRect().toJSON(),v:JSON.parse(c.dataset.constrainedViewport||'null'),s:JSON.parse(c.dataset.constrainedRendered||'null')}));
   const play=p.getByTestId(offline?'sf-play-pause':'btn-play-pause').first();
   const pt=({r,v},x,y)=>{const ppm=Math.min(v.width,v.height)*.24*v.scale;return {x:r.left+(.45*v.width+v.offsetX+x*ppm)*r.width/v.width,y:r.top+(.5*v.height+v.offsetY-y*ppm)*r.height/v.height};};
   async function pic(tag){const file=[q.preset,host,tag].join('-')+'.png',b=await p.screenshot({path:path.join(out,file)});row.images.push({file,bytes:b.length,sha256:sha(b)});}
   const check=(s)=>{const expected=witness(q,s.t);for(const [k,v] of Object.entries(expected))near(s[k],v,1e-6,k+' independent');near(s.projSpeedDiff,0,1e-6,'actual constraints');near(s.geometryResidualM,0,1e-6,'actual geometry');return expected;};
   try{
    await p.goto(offline?pathToFileURL(html).href:site.origin+'/PhysForge/?model='+model);
    if(!offline){await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);await selectPreset(p,q.preset,true);}
    await p.waitForFunction(({id,mode})=>{const c=document.querySelector('[data-testid="'+id+'"]');const d=JSON.parse(c?.dataset.constrainedRendered||'null');return d?.mode===mode&&d.t===0&&!!c.dataset.constrainedViewport;},{id,mode:q.mode});
    const base=await read(),wedge=q.mode==='wedge-rod';
    near(base.s.angleDeg,q.deg,1e-6,'authored angle readback');
    const x=wedge?base.s.xA:q.D/2,y=(wedge?q.D:-q.D/2)*Math.tan(rad(q.deg)),y2=(wedge?q.D:-q.D/2)*Math.tan(rad(q.edit));
    const from=pt(base,x,y),to=pt(base,x,y2);assert.equal(await p.evaluate(({x,y})=>document.elementFromPoint(x,y)?.getAttribute('data-testid'),from),id);
    await p.mouse.move(from.x,from.y);await p.waitForFunction(id=>getComputedStyle(document.querySelector('[data-testid="'+id+'"]')).cursor==='pointer',id);
    await p.evaluate(()=>{window.__m03Angle=[];for(const type of ['pointerdown','pointermove','pointerup','gotpointercapture','lostpointercapture'])document.addEventListener(type,e=>window.__m03Angle.push({type,id:e.target?.getAttribute?.('data-testid'),trust:e.isTrusted,pointer:e.pointerId}),true);});
    await p.mouse.down();try{await p.mouse.move(to.x,to.y,{steps:8});}finally{await p.mouse.up();}
    await p.waitForFunction(({id,edit})=>{const s=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.constrainedRendered||'null');return s?.t===0&&Math.abs(s.angleDeg-edit)<1e-7;},{id,edit:q.edit});
    const edited=(await read()).s;check(edited);
    row.native=await p.evaluate(()=>window.__m03Angle);const down=row.native.find(e=>e.type==='pointerdown'&&e.trust&&e.id===id);assert.ok(down);
    for(const type of ['pointermove','pointerup','gotpointercapture','lostpointercapture'])assert.ok(row.native.some(e=>e.type===type&&e.trust&&e.pointer===down.pointer));
    await pic('true-initial-angle-edited');
    await play.click();const samples=[],deadline=Date.now()+8500;
    while(Date.now()<deadline){
      const a=(await read()).s;if(a?.t>0&&a.t>(samples.at(-1)?.t??-1))samples.push(a);if(a?.t>=.35)break;await p.waitForTimeout(30);
    }
    await play.click();const final=(await read()).s;assert.ok(final.t>=.35&&samples.length>=5&&final.terminal===0);
    await p.waitForTimeout(100);assert.equal((await read()).s.t,final.t);
    for(const d of [...samples,final])check(d);
    row.stock=base.s;row.edited=edited;row.final=final;row.expected=check(final);row.samples=samples;
    await pic('native-rendered-constraint-motion');assert.deepEqual(row.errors,[]);row.status='PASS_SCOPED';
   }catch(e){row.error=String(e.stack??e);try{await pic('hold')}catch{}}
   finally{await ctx.close();}
  }
 }
 if(report.rows.length===4&&report.rows.every(r=>r.status==='PASS_SCOPED'))report.status='PASS_SCOPED';
}finally{
 fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report.rows.map(r=>[r.preset,r.host,r.status,r.error])));
 await browser.close();await new Promise(r=>site.server.close(r));if(report.status==='HOLD')process.exitCode=1;
}
