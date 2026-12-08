import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const host=process.argv[2], file=host==='offline';
assert.ok(file||host==='web');
const model='mech-kinematics-chase', preset='brake-safe-margin', id=file?'sf-canvas':'simulation-canvas';
const out='artifacts/dot-direct-m01-camera-layer-'+host;
const html=process.env.PF_M01_CAMERA_HTML;
const sha=b=>createHash('sha256').update(b).digest('hex');
const report={host,preset,source:process.env.GITHUB_SHA,scoped:'Native chase background gesture and owner layer only; reuse complete stock trajectories',screenshots:[],events:[],errors:[],status:'HOLD'};
mkdirSync(out,{recursive:true});
const near=(a,b,d=1e-6)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=d,String(a)+' != '+b);
let site,browser,context,page;
async function snap(name) {
  const f=name+'.png', bytes=await page.screenshot({path:out+'/'+f});
  report.screenshots.push({file:f,sha256:sha(bytes),bytes:bytes.length});
}
async function view(){return page.getByTestId(id).evaluate(x=>JSON.parse(x.dataset.chaseViewport));}
async function phys(){return page.getByTestId(id).evaluate(x=>JSON.parse(x.dataset.chaseRendered));}
const transform=v=>[v.scale,v.offsetX,v.offsetY];
async function waitScale(scale) {
  await page.waitForFunction(({id,scale})=>Math.abs(JSON.parse(document.querySelector('[data-testid="'+id+'"]').dataset.chaseViewport).scale-scale)>1e-5,{id,scale});
}
try {
  assert.match(report.source,/^[a-f0-9]{40}$/);
  if(file){assert.ok(html); const b=readFileSync(html);report.offlineHtml={sha256:sha(b),bytes:b.length,path:html};}
  else site=await startDistServer();
  browser=await launchBrowser();
  context=await browser.newContext({viewport:{width:1440,height:900},offline:file,hasTouch:true,serviceWorkers:'block',locale:'zh-CN'});
  page=await context.newPage();
  page.setDefaultTimeout(12000);
  page.on('pageerror',e=>report.errors.push(e.message));
  page.on('request',r=>{if(/^https?:/.test(r.url())&&(!site||!r.url().startsWith(site.origin+'/')))report.errors.push(r.url());});
  await page.goto(file?pathToFileURL(resolve(html)).href:site.origin+'/PhysForge/?model='+model);
  if(!file){
    await page.waitForFunction(model=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===model,model);
    await page.getByTestId('preset-select').selectOption(preset);
  }
  const cv=page.getByTestId(id);await cv.waitFor({state:'visible'});
  await page.waitForFunction(id=>Boolean(document.querySelector('[data-testid="'+id+'"]')?.dataset.chaseViewport),id);
  const before=await phys(); near(before.t,0);near(before.xB,42);near(before.vB,6);
  const carOwner=file?page.getByTestId('sf-layer-cars'):page.getByRole('checkbox',{name:'A/B 质点示意',exact:true});
  if(!await carOwner.isVisible().catch(()=>false)){
    if(file)await page.getByTestId('sf-toggle-parameters').click();
    else {
      if(!await page.getByTestId('right-control-panel').isVisible().catch(()=>false)){
        const menu=page.getByTestId('tools-menu');
        if(!await menu.isVisible())await page.getByTestId('btn-tools-menu').click();
        await page.getByTestId('btn-tools-parameter-panel').click();
      }
      if(!await carOwner.isVisible())await page.getByText('更多参数与图层',{exact:false}).first().click();
    }
  }
  await carOwner.waitFor({state:'visible'});
  assert.equal(await carOwner.isChecked(),true);
  const a=page.getByTestId('direct-scalar-chase-a-initial-inputs');
  const b=page.getByTestId('direct-scalar-chase-b-initial-inputs');
  await a.waitFor({state:'visible'});await b.waitFor({state:'visible'});
  await page.evaluate(()=>{window.__chaseAuditEvents=[];for(const t of ['click','pointerdown','gotpointercapture','pointermove','pointerup','lostpointercapture','pointercancel','wheel','dblclick'])document.addEventListener(t,e=>{const x=e.target instanceof Element?e.target:null;if(window.__chaseAuditEvents.length<1000)window.__chaseAuditEvents.push({type:t,trust:e.isTrusted,tag:x?.tagName,id:x?.getAttribute('data-testid'),pointer:e.pointerType,pointerId:e.pointerId,checked:x?.checked});},true)});
  await carOwner.uncheck();await a.waitFor({state:'hidden'});await b.waitFor({state:'hidden'});
  assert.deepEqual(await phys(),before);await snap('owner-off');
  const camera=await view();
  const choices=await cv.evaluate(el=>{
    const r=el.getBoundingClientRect();
    return [.12,.22,.33,.43,.54,.66].flatMap(f=>[.18,.26,.32,.44].map(g=>({x:r.left+r.width*f,y:r.top+r.height*g}))).filter(p=>document.elementFromPoint(p.x,p.y)===el&&document.elementFromPoint(p.x+25,p.y+14)===el);
  });
  assert.ok(choices.length>=3);
  const p=choices[0];
  await page.mouse.move(p.x,p.y);await page.mouse.down();await page.mouse.move(p.x+24,p.y+12,{steps:6});await page.mouse.up();
  const panned=await view();near(panned.scale,camera.scale);near(panned.offsetX-camera.offsetX,24,1);near(panned.offsetY-camera.offsetY,12,1);
  await page.mouse.move(p.x,p.y);await page.mouse.wheel(0,-135);await waitScale(panned.scale);
  const wheeled=await view();assert.ok(wheeled.scale>panned.scale);
  if(file)near(wheeled.scale/panned.scale,Math.exp(135*.0015),1e-6); // No inherited .1 floor jump on the wide chase track.
  const rect=await cv.boundingBox(), local={x:p.x-rect.x,y:p.y-rect.y};
  for(const [key,at,fraction] of [['offsetX',local.x,.45],['offsetY',local.y,.50]]){
    const size=key==='offsetX'?'width':'height';
    const ratio=wheeled.scale/panned.scale;
    near(wheeled[key],at-fraction*wheeled[size]-(at-fraction*panned[size]-panned[key])*ratio,2);
  }
  const touching=await cv.evaluate(el=>{const r=el.getBoundingClientRect();return [.24,.30,.42].flatMap(f=>[.16,.23,.30].map(g=>({x:r.left+r.width*f,y:r.top+r.height*g}))).find(v=>[-96,-57,57,96].every(d=>document.elementFromPoint(v.x+d,v.y)===el));});
  assert.ok(touching);
  const cdp=await context.newCDPSession(page);
  const contacts=d=>[{x:touching.x-d,y:touching.y,id:1},{x:touching.x+d,y:touching.y,id:2}];
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:contacts(57)});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:contacts(96)});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await waitScale(wheeled.scale);const pinched=await view();assert.ok(pinched.scale>wheeled.scale);
  assert.deepEqual(await phys(),before);await snap('native-zoom');
  await page.mouse.dblclick(p.x,p.y);
  await page.waitForFunction(({id,scale})=>Math.abs(JSON.parse(document.querySelector('[data-testid="'+id+'"]').dataset.chaseViewport).scale-scale)>1e-5,{id,scale:pinched.scale});
  const reset=await view();transform(reset).forEach((value,i)=>near(value,transform(camera)[i],2));
  await carOwner.check();await a.waitFor({state:'visible'});await b.waitFor({state:'visible'});
  assert.deepEqual(await phys(),before);await snap('owner-on-camera-reset');
  report.events=await page.evaluate(()=>window.__chaseAuditEvents);
  for(const type of ['wheel','dblclick'])assert.ok(report.events.some(e=>e.type===type&&e.trust&&e.id===id));
  assert.ok(new Set(report.events.filter(e=>e.trust&&e.id===id&&e.pointer==='touch'&&e.type==='pointerdown').map(e=>e.pointerId)).size>=2);
  assert.ok(report.events.some(e=>e.trust&&e.type==='click'&&e.tag==='INPUT'&&e.checked===false));
  assert.ok(report.events.some(e=>e.trust&&e.type==='click'&&e.tag==='INPUT'&&e.checked===true));
  report.camera={start:camera,panned,wheeled,pinched,reset};report.physicalState=before;
  assert.deepEqual(report.errors,[]);report.status='PASS_SCOPED';
} catch(e) {
  report.error=String(e.stack??e);
  if(page)try{await snap('hold');}catch{}
  process.exitCode=1;
} finally {
  if(page&&!report.events.length)report.events=await page.evaluate(()=>window.__chaseAuditEvents||[]).catch(()=>[]);
  writeFileSync(out+'/report.json',JSON.stringify(report,null,2));console.log(JSON.stringify({status:report.status,host,error:report.error}));
  if(context)await context.close();
  if(browser)await browser.close();
  if(site)await new Promise(r=>site.server.close(r));
}
