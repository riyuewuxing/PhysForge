// Real pointer movement on the existing T02 crossed-reservoir classroom only.
// No synthetic input, arbitrary model selection or duration playback.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer } from '../../../../scripts/visual-audit.mjs';

const hash=b=>createHash('sha256').update(b).digest('hex');
const product=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
assert.equal(product,process.env.PF_PRODUCT_SHA);
const model='thermo-cycles-kinetic-md',preset='carnot-crossed-reservoirs';
const dist=fs.readFileSync('apps/web/dist/index.html','utf8').match(/src="([^"]*\/assets\/index-[^"]+\.js)"/)?.[1];
assert.ok(dist?.startsWith('/PhysForge/assets/index-'));
const out=path.resolve('artifacts/p02-closure-t02');
const html=path.join(out,preset+'.html');
fs.mkdirSync(out,{recursive:true});
execFileSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',model,'--preset',preset,'--out',html],{stdio:'inherit'});
const binary=fs.readFileSync(html);assert.ok(binary.byteLength<=2500000);
const report={product,driver:process.env.GITHUB_SHA,run:process.env.GITHUB_RUN_ID,dist,model,preset,phase:process.env.PF_CAPTION_PHASE,
 html:{file:path.basename(html),bytes:binary.byteLength,sha256:hash(binary)},rows:[]};
const baseline=report.phase==='baseline';
const {server,origin}=await startDistServer(),browser=await launchBrowser();
const abs=(a,b,e)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<e,JSON.stringify([a,b,e]));
const calm=async p=>p.evaluate(async()=>{await document.fonts.ready;for(let i=0;i<3;i++)await new Promise(requestAnimationFrame);});
async function one(host,w,h,dpr){
 const file=host==='file',id=file?'sf-canvas':'simulation-canvas';
 const row={host,w,h,dpr,states:[],trusted:[],shots:[],external:[],errors:[],status:'UNVERIFIED'};
 report.rows.push(row);
 const ctx=await browser.newContext({locale:'zh-CN',viewport:{width:w,height:h},deviceScaleFactor:dpr,offline:file,serviceWorkers:'block'});
 try{
  await ctx.route('**/*',q=>{const u=new URL(q.request().url());if(/^https?:$/.test(u.protocol)&&(file||u.origin!==origin)){row.external.push(u.origin);return q.abort();}return q.continue();});
  await ctx.addInitScript(()=>{
   const a=[];window.__t02Trusted=a;
   for(const event of ['pointerdown','pointermove','pointerup'])document.addEventListener(event,e=>{
    if(e.isTrusted&&e.target instanceof HTMLCanvasElement&&e.target.hasAttribute('data-testid')&&(event!=='pointermove'||e.buttons&1))
     a.push({event,buttons:e.buttons,x:e.clientX,y:e.clientY});
   },true);
  });
  const p=await ctx.newPage();p.on('pageerror',e=>row.errors.push(e.message));p.setDefaultTimeout(12000);
  const url=file?pathToFileURL(html).href:origin+'/PhysForge/?model='+model+'&preset='+preset;
  await p.goto(url,{waitUntil:'load'});assert.equal(p.url(),url);
  const cv=p.getByTestId(id);await cv.waitFor({state:'visible'});await calm(p);
  assert.equal(await p.getByTestId(file?'singlefile-shell':'app-shell').getAttribute('data-model-id'),model);
  if(file)assert.equal(await p.getByTestId('sf-f02-presets').inputValue(),preset);
  else assert.ok((await p.locator('script[src]').evaluateAll(s=>s.map(x=>new URL(x.src).pathname))).includes(dist));
  const read=()=>cv.evaluate(c=>({params:JSON.parse(c.dataset.thermalRendered??'null'),targets:JSON.parse(c.dataset.thermalDirectTargets??'null'),vp:JSON.parse(c.dataset.thermalDirectViewport??'null')}));
  const snap=async (stage,temp,valid)=>{
   await calm(p);const {params:s,targets}=await read();assert.ok(s&&targets);
   assert.equal(s.tHotK,temp);assert.equal(s.tColdK,450);assert.equal(s.t,0);assert.equal(s.outerTime,0);
   assert.equal(s.cycle.valid,valid);assert.equal(s.cycleValid,Number(valid));
   assert.equal(targets.playing,false);assert.equal(targets.time,0);
   let facts={hot:s.tHotK,cold:s.tColdK,time:s.t,valid,segments:s.cycle.segments.length,efficiencyPct:s.efficiencyPct??null};
   if(valid){
    const c=s.cycle;assert.equal(c.segments.length,4);
    const q=c.segments.reduce((v,x)=>v+x.qJ,0),work=c.segments.reduce((v,x)=>v+x.wJ,0),u=c.segments.reduce((v,x)=>v+x.duJ,0);
    abs(q-work-u,0,1e-8);abs(u,0,1e-8);abs(c.efficiency,1-s.tColdK/s.tHotK,1e-10);
    const f=c.segments[0].points[0],end=c.segments.at(-1).points.at(-1);
    abs(f.pKPa,end.pKPa,1e-8);abs(f.vL,end.vL,1e-8);
    facts={...facts,q,work,u};
   }else{
    assert.equal(s.cycle.segments.length,0);assert.ok(!('efficiencyPct' in s));
   }
   assert.equal(await p.locator('.katex-error').count(),0);
   row.states.push({stage,...facts});
   const screenshot=await p.screenshot({animations:'disabled'}),name=[host,w,h,stage].join('-')+'.png';
   fs.writeFileSync(path.join(out,name),screenshot);row.shots.push({file:name,bytes:screenshot.length,sha256:hash(screenshot)});
  };
  const drag=async (next)=>{
   const {params,targets,vp}=await read();assert.ok(params&&targets&&vp);
   const obj=targets.handles.find(a=>a.id==='carnot-t-hot');assert.ok(obj);
   assert.equal(params.cycle.valid,false);
   const ppm=Math.min(vp.width,vp.height)*.24*vp.scale;
   const q=await cv.boundingBox();assert.ok(q);
   const x=q.x+obj.screen.x,y=q.y+obj.screen.y;
   abs(obj.world.x,-1.5+3*params.tHotK/1000,1e-9);abs(obj.world.y,.54,1e-9);
   assert.ok(await p.evaluate(({x,y,id})=>document.elementFromPoint(x,y)?.getAttribute('data-testid')===id,{x,y,id}),'actual hot handle is covered');
   const endX=x+(next-params.tHotK)*3/1000*ppm;
   await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(endX,y+(next===params.tHotK?2:0));await calm(p);await p.mouse.up();await calm(p);
  };
  await snap('before-400',400,false);
  await drag(400);
  if(baseline){
   await snap('old-erroneous-auto-jump-500',500,true);
   row.status='CONFIRMED_BASELINE_DEFECT';
  } else {
   await snap('same-x-400',400,false);await drag(450);await snap('equal-450-no-cycle',450,false);await drag(500);await snap('explicit-500-closed-cycle',500,true);
   row.status='PASS_REAL_NATIVE_STATIC_CARNOT_INVERSE';
  }
  row.trusted=await p.evaluate(()=>window.__t02Trusted);
  assert.equal(row.trusted.filter(x=>x.event==='pointerdown').length,baseline?1:3);
  assert.ok(row.trusted.filter(x=>x.event==='pointermove').length>=(baseline?1:3));
  assert.deepEqual(row.external,[]);assert.deepEqual(row.errors,[]);
 }catch(e){row.status='FAILED';row.issue=String(e.stack??e);}
 finally{await ctx.close();fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');}
}
try{
 for(const [w,h,dpr] of baseline?[[1024,768,2]]:[[1024,768,2],[390,844,1]])for(const host of ['web','file'])await one(host,w,h,dpr);
 for(const r of report.rows)console.log('P02 T02 REAL',JSON.stringify({host:r.host,w:r.w,h:r.h,dpr:r.dpr,status:r.status,states:r.states,issue:r.issue,trusted:r.trusted.length}));
 assert.ok(report.rows.every(r=>r.status===(baseline?'CONFIRMED_BASELINE_DEFECT':'PASS_REAL_NATIVE_STATIC_CARNOT_INVERSE')),'actionable failed T02 rows');
}finally{await browser.close();await new Promise(r=>server.close(r));}
