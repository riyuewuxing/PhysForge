import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';

const source=process.env.GITHUB_SHA,model='em-induction-double-rod';
assert.match(source??'',/^[a-f0-9]{40}$/);
const apparatus=[
 {preset:'single-rod-battery-drive',kind:'battery',mode:'single',lead:1.5,initial:3},
 {preset:'single-rod-ideal-cap-constant-force',kind:'cap',mode:'single',lead:2,initial:1},
 {preset:'double-rod-constant-force',kind:'double',mode:'double',lead:1.5,initial:0}
];
const out=path.resolve('artifacts/dot-direct-e04-driven-width'),digest=b=>createHash('sha256').update(b).digest('hex');
fs.mkdirSync(out,{recursive:true});
const report={source,model,scope:'Three ordinary horizontal ideal classroom presets, real width point acts on initial-condition geometry; compare a new width-dynamics observable, not the already tested mass or force scalar roles.',status:'HOLD',rows:[],exports:[]};
const near=(a,b,label,tol=1e-7)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=tol,label+': expected '+b+', got '+a);
function independent(q,t,L,L2){
 const BL=q.lead*L;
 if(q.kind==='battery'){
  const v1=6/BL*(-Math.expm1(-BL*BL*t/(2*4.5)));
  return {v1,v2:0,current:(6-BL*v1)/2};
 }
 if(q.kind==='cap'){
  const a=4/(1+.25*BL*BL);
  return {v1:a*t,v2:0,current:.25*BL*a};
 }
 const m1=2,m2=1,R=2.5,force=6,B2=q.lead*L2;
 const lambda=(BL*BL/m1+B2*B2/m2)/R;
 const iSteady=BL*force/m1/(lambda*R),current=iSteady*(-Math.expm1(-lambda*t));
 const integralI=BL*force/m1/(lambda*R)*(t+Math.expm1(-lambda*t)/lambda);
 return {v1:(force*t-BL*integralI)/m1,v2:B2*integralI/m2,current};
}
function screenPoint({r,v,s},y){
 const x=s.x1-1.2-Math.max(0,s.x1-1.6),ppm=Math.min(v.width,v.height)*.24*v.scale;
 return {x:r.left+(.45*v.width+v.offsetX+x*ppm)*r.width/v.width,
   y:r.top+(.5*v.height+v.offsetY-y*ppm)*r.height/v.height};
}
const site=await startDistServer(),browser=await launchBrowser();
try{
 for(const q of apparatus){
  const html=path.join(out,q.preset+'.html'),task=spawnSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',model,'--preset',q.preset,'--out',html],{encoding:'utf8',timeout:180000,maxBuffer:8*1024*1024});
  assert.ok(!task.error&&task.status===0,String(task.error||task.stderr||task.stdout).slice(-2200));
  const bytes=fs.readFileSync(html);report.exports.push({file:path.basename(html),bytes:bytes.length,sha256:digest(bytes)});assert.ok(bytes.length<=2500000);
  for(const offline of [false,true]){
   const host=offline?'file':'web',id=offline?'sf-canvas':'simulation-canvas',row={host,preset:q.preset,status:'HOLD',images:[],errors:[]};
   report.rows.push(row);const ctx=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,locale:'zh-CN',offline,serviceWorkers:'block'}),p=await ctx.newPage();
   p.setDefaultTimeout(9500);p.on('pageerror',e=>row.errors.push(e.message));
   p.on('request',r=>{if(/^https?:/.test(r.url())&&(offline||!r.url().startsWith(site.origin+'/')))row.errors.push(r.url());});
   const cv=p.getByTestId(id),read=()=>cv.evaluate(e=>({s:JSON.parse(e.dataset.inductionRendered||'null'),v:JSON.parse(e.dataset.inductionView||'null'),r:e.getBoundingClientRect().toJSON()})),
    play=p.getByTestId(offline?'sf-play-pause':'btn-play-pause').first();
   async function pic(tag){const file=q.preset+'-'+host+'-'+tag+'.png',b=await p.screenshot({path:path.join(out,file)});row.images.push({file,bytes:b.length,sha256:digest(b)});}
   try{
    await p.goto(offline?pathToFileURL(html).href:site.origin+'/PhysForge/?model='+model);
    if(!offline){await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);await selectPreset(p,q.preset,true);}
    await p.waitForFunction(({id,mode,i})=>{const d=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.inductionRendered||'null');return d?.rodMode===mode&&d.t===0&&d.railWidth===1&&Math.abs(d.current-i)<1e-9;},{id,mode:q.mode,i:q.initial});
    await p.evaluate(()=>{window.__widthEvent=[];for(const type of ['pointerdown','pointermove','pointerup'])document.addEventListener(type,e=>window.__widthEvent.push({type,trust:e.isTrusted,id:e.target?.getAttribute?.('data-testid')}),true);});
    const base=await read(),a=screenPoint(base,.5),b=screenPoint(base,.6);
    assert.equal(await p.evaluate(({x,y})=>document.elementFromPoint(x,y)?.getAttribute('data-testid'),a),id,'the browser reaches the physical upper endpoint');
    await p.mouse.move(a.x,a.y);await p.waitForFunction(id=>getComputedStyle(document.querySelector('[data-testid="'+id+'"]')).cursor==='pointer',id);
    await p.mouse.down();try{await p.mouse.move(b.x,b.y,{steps:7})}finally{await p.mouse.up();}
    await p.waitForFunction(id=>{const d=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.inductionRendered||'null');return d?.t===0&&d.railWidth===1.2;},id);
    const ed=await read(),other=ed.s.railWidth2>0?ed.s.railWidth2:1.2;
    for(const k of ['x1','x2','v1','v2','t','magneticB'])near(ed.s[k],base.s[k],'initial '+k+' is invariant');
    near(ed.s.current,independent(q,0,1.2,other).current,'true initial current');
    row.native=await p.evaluate(()=>window.__widthEvent||[]);
    for(const type of ['pointerdown','pointermove','pointerup'])assert.ok(row.native.some(e=>e.type===type&&e.trust&&e.id===id),type+' trusted actual rod endpoint action');
    await pic('native-edited-width');
    await play.click();const samples=[],end=Date.now()+8500;
    while(Date.now()<end){
     const d=(await read()).s;if(d?.t>0&&d.t>(samples.at(-1)?.t??-1))samples.push(d);if(d?.t>=.55)break;await p.waitForTimeout(40);
    }
    await play.click();const last=(await read()).s;assert.ok(last.t>=.55&&samples.length>=5);
    await p.waitForTimeout(110);near((await read()).s.t,last.t,'real pause stable');
    for(const d of [...samples,last]){
     const ref=independent(q,d.t,1.2,other);
     for(const k of ['v1','v2','current'])near(d[k],ref[k],'rendered '+k+' against independent model',8e-4);
    }
    row.initial=base.s;row.edited=ed.s;row.actual=last;row.independent=independent(q,last.t,1.2,other);row.samples=samples;
    await pic('real-dynamics-after-native-width');assert.deepEqual(row.errors,[]);row.status='PASS_SCOPED';
   }catch(e){row.error=String(e.stack??e);try{await pic('hold')}catch{}}
   finally{await ctx.close();}
  }
 }
 if(report.rows.length===6&&report.rows.every(r=>r.status==='PASS_SCOPED'))report.status='PASS_SCOPED';
}finally{
 fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report.rows.map(r=>[r.preset,r.host,r.status,r.error])));
 await browser.close();await new Promise(r=>site.server.close(r));if(report.status==='HOLD')process.exitCode=1;
}
