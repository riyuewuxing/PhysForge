import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';import path from 'node:path';import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const out='artifacts/p03-compact',digest=b=>createHash('sha256').update(b).digest('hex');
fs.mkdirSync(out,{recursive:true});
const r={product:process.env.PF_UI_PRODUCT,source:process.env.GITHUB_SHA,run:process.env.GITHUB_RUN_ID,scope:'Exact safe classroom fixtures; genuine keyboard and geometry, no model edit/apply/reset/physics stepping',rows:[]};
const fluid='thermo-cycles-kinetic-md',bohr='modern-rutherford-bohr',cp='carnot-ideal-cycle',bp=['bohr-balmer-ensemble-vs-single','bohr-photon-vs-electron-excitation'];
const fp=(p)=>path.resolve(out,p+'.html');
const ids=h=>h==='web'?{canvas:'simulation-canvas',panel:'right-control-panel',tools:'btn-tools-menu',toggle:'btn-tools-parameter-panel'}:{canvas:'sf-canvas',panel:'sf-parameter-panel',toggle:'sf-toggle-parameters'};
const ready=page=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame)});
const report=()=>fs.writeFileSync(out+'/report.json',JSON.stringify(r,null,2)+'\n');
const {server,origin}=await startDistServer();const browser=await launchBrowser();r.browser=browser.version();
const nav=async(page,target)=>{for(let step=0;step<180;step++){const actual=await page.evaluate(()=>document.activeElement?.getAttribute('data-testid'));if(actual===target)return step;await page.keyboard.press('Tab')}throw Error('Tab never reached '+target)};
const focus=page=>page.evaluate(()=>document.activeElement?.getAttribute('data-testid')??document.activeElement?.tagName);
const geo=async(page,canId,panId,token)=>page.evaluate(([can,pan,id])=>{
 const el=i=>document.querySelector('[data-testid="'+i+'"]'),ct=el(can),pt=el(pan),ot=el(id),pop=document.getElementById(ot?.getAttribute('aria-controls')??''),box=e=>{if(!e)return null;const b=e.getBoundingClientRect();return b.width&&b.height?{x:b.x,y:b.y,w:b.width,h:b.height}:null};
 const area=(a,b)=>a&&b?Math.max(0,Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x))*Math.max(0,Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y)):null;
 const hit=e=>{const b=box(e);if(!b)return null;const target=document.elementFromPoint(b.x+b.w/2,b.y+b.h/2);return {ok:!!target&&(e===target||e.contains(target)),target:target?.closest('[data-testid]')?.getAttribute('data-testid')??target?.tagName}};
 const cs=box(ct),ps=box(pt),os=box(ot),es=box(pop);
 return {canvas:cs,panel:ps,owner:os,editor:es,ownerHit:hit(ot),editorHit:hit(pop),panelOverlap:area(cs,ps),editorOverCanvas:area(cs,es),ownerOverPanel:area(os,ps),focus:document.activeElement?.getAttribute('data-testid')??document.activeElement?.tagName,editorParent:pop?.parentElement?.id??null};
},[canId,panId,token]);
async function shot(page,row,name){const file=row.key+'-'+name+'.png';const b=await page.screenshot({path:path.join(out,file),animations:'disabled'});row.images.push({file,bytes:b.length,sha256:digest(b)});}
const state=(p,id)=>p.getByTestId(id).evaluate(el=>({t:JSON.parse(el.getAttribute('data-thermal-rendered')??'null'),a:JSON.parse(el.getAttribute('data-atomic-rendered')??'null')}));
async function toggle(page,h){const k=ids(h);if(h==='web'){await nav(page,k.tools);await page.keyboard.press('Enter');await page.getByTestId(k.toggle).waitFor({state:'visible'});}await nav(page,k.toggle);await page.keyboard.press('Enter');await ready(page);return focus(page);}
async function test(h,model,stock,w,height,dpr){
 const k=ids(h),row={key:[h,stock,w,height,dpr].join('-'),h,model,stock,w,height,dpr,images:[],external:[],errors:[],geometries:[],status:'OPEN'};r.rows.push(row);
 const ctx=await browser.newContext({viewport:{width:w,height},deviceScaleFactor:dpr,locale:'zh-CN',offline:h==='file',serviceWorkers:'block'}),page=await ctx.newPage();page.setDefaultTimeout(5000);
 await ctx.route('**/*',async route=>{const u=route.request().url();if(/^https?:/.test(u)&&(h==='file'||new URL(u).origin!==origin)){row.external.push(u);return route.abort()}return route.continue()});
 page.on('pageerror',e=>row.errors.push(e.message));
 try{
  await page.goto(h==='web'?origin+'/PhysForge/?model='+model+'&preset='+stock:pathToFileURL(fp(stock)).href,{waitUntil:'load'});
  await page.getByTestId(k.canvas).waitFor({state:'visible'});await ready(page);
  if(model===fluid){
   const owner='direct-scalar-carnot-cycle-scalars',field='direct-scalar-value-compressionRatioV2OverV1';
   await page.waitForFunction(id=>!!JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.thermalRendered??'null'),k.canvas);
   if(await page.getByTestId(k.panel).isVisible())await toggle(page,h);
   await ready(page);const init=await state(page,k.canvas);
   for(const [kk,v] of Object.entries({mode:'cycle-carnot',outerTime:0,tHotK:600,tColdK:300,molesN:1,compressionRatioV2OverV1:2.5,cycleValid:1}))assert.equal(init.t[kk],v,kk);
   row.science=init.t;row.closed=await geo(page,k.canvas,k.panel,owner);await shot(page,row,'closed');assert.ok(row.closed.ownerHit?.ok,'initial owner hit');
   row.openFocus=await toggle(page,h);assert.equal(row.openFocus,h==='web'?k.tools:k.toggle,'toggle focus on opening');
   const g=await geo(page,k.canvas,k.panel,owner);row.geometries.push(g);await shot(page,row,'open-panel');
   assert.ok(g.panel);assert.equal(g.panelOverlap,0,'inspector must not overlap any part of canvas');assert.ok(g.ownerHit?.ok,'visible scene owner topmost');assert.equal(g.ownerOverPanel,0);
   for(const key of ['Enter','Space']){
     const rowkey={key,tabsToOwner:await nav(page,owner)};row.geometries.push(rowkey);
     await page.keyboard.press(key);await page.getByTestId(field).waitFor({state:'visible'});await ready(page);rowkey.open=await geo(page,k.canvas,k.panel,owner);await shot(page,row,key+'-editor');
     assert.equal(await page.getByTestId(field).inputValue(),'2.5');
     rowkey.tabsToInput=await nav(page,field);rowkey.fieldFocus=await focus(page);assert.equal(rowkey.fieldFocus,field);assert.ok(await page.getByTestId(field).evaluate(n=>n.checkValidity()),'stock value must be natively valid');
     if(h==='web'){assert.equal(rowkey.open.editorOverCanvas,0,'docked editor off science canvas');assert.equal(rowkey.open.editorParent,'pf-thermal-direct-editor-dock');}
     const hit=await page.getByTestId(field).evaluate(e=>{const b=e.getBoundingClientRect(),n=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2);return n===e||!!n&&e.contains(n)});assert.ok(hit,'native field center is blocked');
     await page.keyboard.press('Escape');await ready(page);assert.equal(await page.getByTestId(field).count(),0);assert.equal(await focus(page),owner);
   }
   row.closeFocus=await toggle(page,h);assert.equal(row.closeFocus,h==='web'?k.tools:k.toggle);assert.equal(await page.getByTestId(k.panel).isVisible(),false);await shot(page,row,'closed-final');
   assert.deepEqual((await state(page,k.canvas)).t,init.t,'static thermodynamic state changed');
  }else{
   if(h==='web'){await page.getByTestId('btn-fullscreen-speech').click();await page.getByTestId('btn-exit-fullscreen-speech').waitFor({state:'visible'});await ready(page);}
   for(const [owner,field] of [['direct-scalar-n02-bohr-emission','direct-scalar-value-excitedLevelN'],['direct-scalar-n02-bohr-probe-kind','direct-scalar-value-probeKind']]){
     const o=page.getByTestId(owner);await o.waitFor({state:'visible'});const before=await geo(page,k.canvas,k.panel,owner);row.geometries.push(before);assert.ok(before.ownerHit?.ok,'Bohr trigger blocked');
     if(h==='web')await nav(page,owner);else await nav(page,owner);
     await page.keyboard.press('Enter');const input=page.getByTestId(field);await input.waitFor({state:'visible'});await ready(page);
     const g=await geo(page,k.canvas,k.panel,owner);row.geometries.push(g);await shot(page,row,field+'-open');
     if(h==='web'){assert.equal(g.editorParent,'pf-bohr-direct-editor-dock');assert.equal(g.editorOverCanvas,0,'visible Bohr diagram overlapped');}
     await nav(page,field);assert.equal(await focus(page),field);assert.ok(await input.evaluate(n=>{const b=n.getBoundingClientRect();return n===document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)}),'Bohr native field topmost');
     await page.keyboard.press('Escape');await ready(page);assert.equal(await input.count(),0);assert.equal(await focus(page),owner);await shot(page,row,field+'-closed');
   }
  }
  assert.deepEqual(row.external,[]);assert.deepEqual(row.errors,[]);row.status='PASS';
 }catch(e){row.error=String(e);await shot(page,row,'failure').catch(()=>{});}finally{await ctx.close();report();}
}
try{
 for(const [w,h,d] of [[390,640,1],[1023,767,1],[1024,768,2]])for(const host of ['web','file'])await test(host,fluid,cp,w,h,d);
 for(const stock of bp){await test('web',bohr,stock,390,640,1);await test('file',bohr,stock,390,844,1);}
 r.passed=r.rows.filter(x=>x.status==='PASS').length;r.expected=10;report();console.log(JSON.stringify(r.rows.map(x=>({key:x.key,status:x.status,error:x.error}))));
 assert.equal(r.passed,r.expected,'Not all strict joint conditions satisfied');
}finally{await browser.close();await new Promise(ok=>server.close(ok));report();}
