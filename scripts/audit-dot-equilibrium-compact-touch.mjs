import assert from 'node:assert/strict';
import fs from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';

const source=process.env.GITHUB_SHA;
assert.match(source??'',/^[a-f0-9]{40}$/);
const model='mech-dynamic-equilibrium',preset='hemisphere-suspended-rope';
const html=process.env.PF_M02_SPHERE_HTML;
assert.ok(html&&fs.existsSync(html),'pass exact, independently exported authored ideal classroom sphere fixture');
const out='artifacts/dot-equilibrium-compact-touch';
const digest=b=>createHash('sha256').update(b).digest('hex');
const exportBytes=fs.readFileSync(html),report={source,preset,scope:'One ideal static sphere contact, 390x640 compact native touch cancel, no input changed.',rows:[],html:{bytes:exportBytes.length,sha256:digest(exportBytes)}};
fs.mkdirSync(out,{recursive:true});
const browser=await launchBrowser(),site=await startDistServer();
try {
 for(const offline of [false,true]){
  const id=offline?'sf-canvas':'simulation-canvas', host=offline?'file':'web';
  const row={host,status:'HOLD',images:[],errors:[]};report.rows.push(row);
  const ctx=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,hasTouch:true,locale:'zh-CN',offline,serviceWorkers:'block'});
  const p=await ctx.newPage();p.setDefaultTimeout(10000);
  p.on('pageerror',e=>row.errors.push(e.message));
  p.on('request',r=>{if(/^https?:/.test(r.url())&&(offline||!r.url().startsWith(site.origin+'/')))row.errors.push(r.url());});
  const canvas=p.getByTestId(id);
  const read=()=>canvas.evaluate(c=>({s:JSON.parse(c.dataset.equilibriumRendered),v:JSON.parse(c.dataset.equilibriumViewport),r:c.getBoundingClientRect().toJSON()}));
  const physical=x=>Object.fromEntries(['t','angleDeg','force1','force2','ropeLengthM','netResidualN'].map(k=>[k,x.s[k]]));
  const point=({s,v,r})=>{
   const ppm=Math.min(v.width,v.height)*.24*v.scale,a=s.angleDeg*Math.PI/180,displayX=-Math.sin(a),displayY=Math.cos(a);
   return {x:r.left+(.45*v.width+v.offsetX+displayX*ppm)*r.width/v.width,
           y:r.top+(.50*v.height+v.offsetY-displayY*ppm)*r.height/v.height};
  };
  const screenshot=async tag=>{const file=host+'-'+tag+'.png',bytes=await p.screenshot({path:out+'/'+file});row.images.push({file,bytes:bytes.length,sha256:digest(bytes)});};
  const hover=async (pt,wanted)=>{
   const hit=await p.evaluate(({x,y})=>document.elementFromPoint(x,y)?.getAttribute('data-testid'),pt);
   assert.equal(hit,id,'actual spherical radial geometry point is not obscured');
   await p.mouse.move(pt.x,pt.y);
   await p.waitForFunction(({id,wanted})=>(getComputedStyle(document.querySelector('[data-testid="'+id+'"]')).cursor==='pointer')===wanted,{id,wanted},{timeout:3500});
  };
  try {
   await p.goto(offline?pathToFileURL(resolve(html)).href:site.origin+'/PhysForge/?model='+model);
   if(!offline){
    await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
    await selectPreset(p,preset,true);
    if(!await p.getByTestId('right-control-panel').isVisible().catch(()=>false)){
     await p.getByTestId('btn-tools-menu').click();
     await p.getByTestId('btn-tools-parameter-panel').click();
    }
   }
   await p.setViewportSize({width:390,height:640});
   if(offline){if(await p.getByTestId('sf-layer-ropes').isVisible().catch(()=>false))await p.getByTestId('sf-toggle-parameters').click();}
   else if(await p.getByTestId('right-control-panel').isVisible().catch(()=>false))await p.getByTestId('rail-btn-parameters').click();
   await p.waitForFunction(id=>{const c=document.querySelector('[data-testid="'+id+'"]');const s=JSON.parse(c?.dataset.equilibriumRendered||'null');return s?.solutionDefined===1&&s?.t===0&&s?.angleDeg===35&&!!c.dataset.equilibriumViewport;},id);
   const base=await read();
   const theory=19.6*Math.hypot(Math.sin(35*Math.PI/180),1.6-Math.cos(35*Math.PI/180))/1.6;
   assert.ok(Math.abs(base.s.force1-12.25)<1e-5,'independent normal mgR/(R+h)');
   assert.ok(Math.abs(base.s.force2-theory)<1e-5,'independent rope tension mgL/(R+h)');
   assert.ok(Math.abs(base.s.netResidualN)<1e-6,'force closure');
   row.before=physical(base);await screenshot('initial');
   await p.evaluate(()=>{
    window.__m02SphereEvents=[];
    for(const type of ['pointerdown','gotpointercapture','pointercancel','lostpointercapture','click'])document.addEventListener(type,e=>{
     window.__m02SphereEvents.push({type,pointerId:e.pointerId,pointerType:e.pointerType,trusted:e.isTrusted,id:e.target?.getAttribute?.('data-testid')});
    },true);
   });
   const at=point(base);row.contactPoint=at;
   await hover(at,true);
   const dev=await ctx.newCDPSession(p);
   await dev.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...at,id:1}]});
   await dev.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:at.x+.5,y:at.y+.5,id:1}]});
   await dev.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
   const trace=await p.evaluate(()=>window.__m02SphereEvents||[]);row.trace=trace;
   const begun=trace.find(e=>e.type==='pointerdown'&&e.trusted&&e.pointerType==='touch'&&e.id===id);assert.ok(begun,'capture starts on actual native sphere point');
   for(const type of ['gotpointercapture','pointercancel','lostpointercapture'])assert.ok(trace.some(e=>e.type===type&&e.trusted&&e.pointerId===begun.pointerId),type+' for the active sphere geometry pointer');
   const after=await read();assert.deepEqual(physical(after),physical(base),'horizontal check motion and cancellation preserve initial sphere angle and time');await hover(point(after),true);
   row.restoredEndpoint=point(after);row.physical=physical(after);
   await screenshot('active-cancel-releases-and-restores-sphere');
   assert.deepEqual(row.errors,[]);row.status='PASS_SCOPED';
  }catch(e){row.error=String(e.stack??e);try{await screenshot('hold')}catch{}}
  finally{await ctx.close();}
 }
}finally{
 report.status=report.rows.length===2&&report.rows.every(r=>r.status==='PASS_SCOPED')?'PASS_SCOPED':'HOLD';
 const data=JSON.stringify(report,null,2)+'\n';fs.writeFileSync(out+'/report.json',data);console.log('EQ_REPORT_SHA256 '+digest(data));console.log('EQ_REPORT '+data);
 console.log(JSON.stringify(report.rows.map(({host,status,error})=>({host,status,error}))));
 await browser.close();await new Promise(r=>site.server.close(r));
 if(report.status==='HOLD')process.exitCode=1;
}
