import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';

const model='mech-vertical-circular', preset='light-rod-full-loop', source=process.env.GITHUB_SHA;
assert.match(source??'',/^[0-9a-f]{40}$/);
const out=path.resolve('artifacts/astra-a-m06-grid'),sha=b=>createHash('sha256').update(b).digest('hex');
fs.mkdirSync(out,{recursive:true});
const html=path.join(out,preset+'.html');
execFileSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',model,'--preset',preset,'--out',html],{stdio:'inherit',timeout:160000});
const exportBytes=fs.readFileSync(html);assert.ok(exportBytes.length<2500000,'native light-rod slice remains below unchanged cap');
const report={source,model,preset,scope:'Static ideal light rod only. Actual panel/handle radius grid and independent initial reaction/energy. No playback, releases, trajectories or hardware claim.',file:{bytes:exportBytes.length,sha256:sha(exportBytes)},rows:[]};
const site=await startDistServer(),browser=await launchBrowser();
const timeout={timeout:9000};
const near=(actual,wanted,name,tol=2e-7)=>assert.ok(Number.isFinite(actual)&&Math.abs(actual-wanted)<tol,name+': '+actual+' vs '+wanted);
try {
 for(const offline of [false,true]){
  const host=offline?'file':'web',id=offline?'sf-canvas':'simulation-canvas',rangeId=(offline?'sf-param-':'param-slider-')+'radius';
  const ctx=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,locale:'zh-CN',offline,serviceWorkers:'block'});
  const page=await ctx.newPage(),canvas=page.getByTestId(id),slider=page.getByTestId(rangeId);
  page.setDefaultTimeout(9500);
  const row={host,status:'HOLD',steps:[],images:[],errors:[]};report.rows.push(row);
  page.on('pageerror',e=>row.errors.push(String(e)));
  page.on('request',r=>{if(/^https?:/.test(r.url())&&(offline||!r.url().startsWith(site.origin+'/')))row.errors.push(r.url());});
  const read=()=>canvas.evaluate(c=>({s:JSON.parse(c.dataset.verticalRendered),v:JSON.parse(c.dataset.verticalViewport),r:c.getBoundingClientRect().toJSON()}));
  const shot=async tag=>{const name=host+'-'+tag+'.png',b=await page.screenshot({path:path.join(out,name),animations:'disabled'});row.images.push({name,bytes:b.length,sha256:sha(b)});};
  async function verify(label,R){
   await page.waitForFunction(({id,rid,R})=>{const s=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.verticalRendered||'null');return s?.mode==='light-rod'&&s.t===0&&Math.abs(Math.hypot(s.x,s.y)-R)<1e-7&&Math.abs(Number(document.querySelector('[data-testid="'+rid+'"]')?.value)-R)<1e-7;},{id,rid:rangeId,R},timeout);
   const {s}=await read(),range=await slider.inputValue();near(s.x,0,label+' x');near(s.y,-R,label+' y');near(s.speed,7.6,label+' unchanged v');near(s.normalForceN,9.8+7.6**2/R,label+' signed support reaction');near(s.energy,.5*7.6**2-9.8*R,label+' signed mechanical energy');near(s.t,0,label+' t');
   row.steps.push({label,R,range:Number(range),x:s.x,y:s.y,v:s.speed,N:s.normalForceN,E:s.energy,t:s.t});
  }
  function point({v,r},x){const ppm=.24*Math.min(v.width,v.height)*v.scale;return {x:r.left+(.45*v.width+v.offsetX+x*ppm)*r.width/v.width,y:r.top+(.5*v.height+v.offsetY)*r.height/v.height};}
  try {
   await page.goto(offline?pathToFileURL(html).href:site.origin+'/PhysForge/?model='+model,{waitUntil:'domcontentloaded'});
   if(offline){const toggle=page.getByTestId('sf-toggle-parameters');if(await toggle.getAttribute('aria-expanded')!=='true')await toggle.click();}
   else {await page.waitForFunction(m=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===m,model);await selectPreset(page,preset,true);
    if(!await page.getByTestId('right-control-panel').isVisible().catch(()=>false)){await page.getByTestId('btn-tools-menu').click();await page.getByTestId('btn-tools-parameter-panel').click();}
    if(!await slider.isVisible().catch(()=>false)){const summary=page.locator('summary').filter({hasText:'更多参数与图层'});if(await summary.count()===1&&!(await summary.evaluate(e=>e.parentElement.open)))await summary.click();}
   }
   await slider.waitFor({state:'visible'});await verify('authored',1.4);
   row.grid=await slider.evaluate(e=>({min:e.min,max:e.max,step:e.step,type:e.type,value:e.value}));
   await page.evaluate(()=>{window.auditAEvents=[];for(const type of ['pointerdown','gotpointercapture','pointerup','lostpointercapture','keydown','input','change'])document.addEventListener(type,e=>window.auditAEvents.push({type,id:e.target?.getAttribute?.('data-testid'),key:e.key,ptr:e.pointerId,trusted:e.isTrusted,value:e.target?.value}),true)});
   // A real native keyboard End must select the declared maximum, including on file origin.
   await slider.focus();await page.keyboard.press('End');await page.waitForTimeout(120);
   const st=await read();row.nativeEnd={slider:await slider.inputValue(),renderedRadius:Math.hypot(st.s.x,st.s.y),t:st.s.t};
   await shot('end');await verify('keyboard-end',2.5);
   await page.keyboard.press('ArrowLeft');await verify('previous-tenth',2.4);
   // Reopen the authored same stock to get the native handle inside both work areas.
   await page.keyboard.press('Home');await verify('keyboard-home',.8);await page.keyboard.press('ArrowRight');await verify('first-tenth',.9);
   // An unobstructed drag of the actual geometry back to 1.51 m must snap to 1.5 m.
   const base=await read(),start=point(base,.9),end=point(base,1.51);
   const target=await page.evaluate(pt=>document.elementFromPoint(pt.x,pt.y)?.getAttribute('data-testid'),start);assert.equal(target,id,'actual track endpoint is exposed');
   await page.mouse.move(start.x,start.y);await page.waitForFunction(id=>getComputedStyle(document.querySelector('[data-testid="'+id+'"]')).cursor==='pointer',id,timeout);
   await page.mouse.down();try{await page.mouse.move(end.x,end.y,{steps:8});}finally{await page.mouse.up();}
   await verify('actual-handle-1.5m',1.5);await shot('direct');
   await slider.focus();await page.keyboard.press('ArrowLeft');await verify('native-restore',1.4);await shot('restored');
   row.trace=await page.evaluate(()=>window.auditAEvents);const key=row.trace.find(e=>e.trusted&&e.type==='keydown'&&e.key==='End'&&e.id===rangeId);assert.ok(key,'trusted key went to native radius field');
   const pd=row.trace.find(e=>e.trusted&&e.type==='pointerdown'&&e.id===id);assert.ok(pd,'real radius capture began');
   assert.ok(row.trace.some(e=>e.trusted&&e.ptr===pd.ptr&&e.type==='pointerup'),'same native pointer released');
   assert.deepEqual(row.errors,[]);row.status='PASS';
  }catch(e){row.failure=String(e.stack||e);try{await shot('failure');}catch{}}
  finally{await ctx.close();}
 }
} finally {report.status=report.rows.length===2&&report.rows.every(x=>x.status==='PASS')?'PASS_SCOPED':'HOLD';fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));await browser.close();await new Promise(r=>site.server.close(r));if(report.status==='HOLD')process.exitCode=1;}
