import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';

const out='artifacts/dot-direct-m01-stage-formula',source=process.env.GITHUB_SHA;
assert.match(source??'',/^[a-f0-9]{40}$/);
const sha=b=>createHash('sha256').update(b).digest('hex');
fs.mkdirSync(out,{recursive:true});
const model='mech-kinematics-chase',preset='brake-safe-margin', report={source,model,preset,status:'HOLD',rows:[],scope:'Actual stage last formula readout reachability, no rerun of native handle/camera or trajectory scopes.'};
const site=await startDistServer(),browser=await launchBrowser();
const viewports=process.argv.includes('--1920-only')?[[1920,1080]]:[[1024,768],[1280,720],[1920,1080],[3840,2160]];
for(const [width,height] of viewports){
 let ctx,p;const row={width,height,status:'HOLD',errors:[],images:[],wheels:[]};report.rows.push(row);
 async function snap(label){const file=width+'-'+label+'.png',b=await p.screenshot({path:out+'/'+file});row.images.push({file,sha256:sha(b),bytes:b.length});}
 try{
  ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
  p=await ctx.newPage();p.setDefaultTimeout(12000);
  p.on('pageerror',e=>row.errors.push(e.message));
  p.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(site.origin+'/'))row.errors.push(r.url());});
  await p.goto(site.origin+'/PhysForge/?model='+model);
  await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
  await selectPreset(p,preset,true);
  await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.chaseRendered||'null')?.xB===42);
  await p.getByTestId('btn-fullscreen-speech').click();
  await p.getByTestId('btn-exit-fullscreen-speech').waitFor({state:'visible'});
  await p.getByTestId('stage-formula-values').waitFor({state:'visible'});
  await p.evaluate(()=>{window.__m01formula=[];document.addEventListener('wheel',e=>{
   const p=e.composedPath();const f=p.find(x=>x instanceof HTMLElement&&x.dataset.testid==='fullscreen-formula');
   const n=p.find(x=>x instanceof HTMLElement&&x.dataset.testid==='stage-formula-values');
   window.__m01formula.push({t:performance.now(),trust:e.isTrusted,outer:!!f,nested:!!n,canvas:e.target?.getAttribute?.('data-testid')==='simulation-canvas',delta:e.deltaY});
  },true)});
  const read=()=>p.evaluate(()=>{
   const card=document.querySelector('[data-testid=fullscreen-formula]'), n=document.querySelector('[data-testid=stage-formula-values]');
   const c=document.querySelector('[data-testid=simulation-canvas]');
   const h=JSON.parse(c.dataset.chaseRendered), v=JSON.parse(c.dataset.chaseViewport);
   const s=e=>({top:e.scrollTop,max:Math.max(0,e.scrollHeight-e.clientHeight),r:e.getBoundingClientRect().toJSON()});
   const last=[...n.querySelectorAll('[data-readout-id].pf-katex-row')].filter(r=>r.querySelector('.katex-html')).at(-1);
   if(!last)throw Error('No actual rendered dynamic KaTeX formula row');
   const fragments=[...last.querySelectorAll('.katex-html')].flatMap(x=>{const q=document.createRange();q.selectNodeContents(x);return [...q.getClientRects()].filter(a=>a.width>0&&a.height>0).map(a=>a.toJSON());});
   const clips=[{top:0,bottom:innerHeight,left:0,right:innerWidth}];
   for(let e=last;e&&card.contains(e);e=e.parentElement){
    const o=getComputedStyle(e), b=e.getBoundingClientRect();
    const y=['auto','scroll','hidden','clip'].includes(o.overflowY),x=['auto','scroll','hidden','clip'].includes(o.overflowX);
    if(x||y)clips.push({top:y?b.top+e.clientTop:0,bottom:y?b.top+e.clientTop+e.clientHeight:innerHeight,left:x?b.left+e.clientLeft:0,right:x?b.left+e.clientLeft+e.clientWidth:innerWidth});
   }
   const visible=fragments.length>0&&fragments.every(b=>clips.every(q=>b.top>=q.top-1&&b.bottom<=q.bottom+1&&b.left>=q.left-1&&b.right<=q.right+1));
   return {outer:s(card),nested:s(n),last:{id:last.dataset.readoutId,text:[...last.querySelectorAll('.katex-html')].map(e=>e.textContent).join(' '),fragments,visible},clips,physics:h,camera:[v.scale,v.offsetX,v.offsetY]};
  });
  const a=await read();assert.equal(a.physics.t,0);assert.equal(a.physics.xB,42);assert.equal(a.physics.vB,6);row.before=a;
  let b=a;
  for(let i=0;i<9&&!b.last.visible;i++){
   const target= b.nested.top<b.nested.max-1?'stage-formula-values':'fullscreen-formula';
   const loc=await p.evaluate(id=>{
    const e=document.querySelector('[data-testid="'+id+'"]');const r=e.getBoundingClientRect();
    const nested=document.querySelector('[data-testid=stage-formula-values]');
    for(const fy of [.25,.45,.6,.75,.15,.8])for(const fx of [.32,.5,.65,.8,.2]){
     const x=Math.round(r.left+r.width*fx),y=Math.round(r.top+r.height*fy);const hit=document.elementFromPoint(x,y);
     if(hit&&e.contains(hit)&&(id!=='fullscreen-formula'||!nested?.contains(hit)))return{x,y};
    }
    return null;
   },target);
   assert.ok(loc,'visible real native scroll substrate');
   await p.mouse.move(loc.x,loc.y);await p.mouse.wheel(0,60);await p.waitForTimeout(130);
   const events=await p.evaluate(()=>window.__m01formula||[]),ev=events.at(-1);
   assert.ok(ev?.trust&&ev.outer&&!ev.canvas&&(target==='fullscreen-formula'||ev.nested),'scroll event must reach actual stage formula, not canvas');
   row.wheels.push({...ev,target,loc});
   const c=await read();assert.deepEqual(c.camera,a.camera);assert.deepEqual(c.physics,a.physics);
   if(c.outer.top===b.outer.top&&c.nested.top===b.nested.top&&!c.last.visible)throw Error('native scroll made no progress while final painted row is clipped');
   b=c;
  }
  row.after=b;assert.ok(b.last.visible&&b.last.text.trim().length>0,'last visible physical formula fits all actual clips with scrolling');
  assert.equal(b.last.id,a.last.id);assert.equal(b.last.text,a.last.text);assert.deepEqual(b.physics,a.physics);assert.deepEqual(b.camera,a.camera);
  await snap('last-visual-readout');assert.deepEqual(row.errors,[]);row.status='PASS_SCOPED';
 }catch(e){row.error=String(e.stack??e);if(p)try{await snap('hold')}catch{}}
 finally{if(ctx)await ctx.close();}
}
report.status=report.rows.length===viewports.length&&report.rows.every(r=>r.status==='PASS_SCOPED')?'PASS_SCOPED':'HOLD';
fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report.rows.map(r=>[r.width,r.status,r.error])));
await browser.close();await new Promise(r=>site.server.close(r));if(report.status==='HOLD')process.exitCode=1;
