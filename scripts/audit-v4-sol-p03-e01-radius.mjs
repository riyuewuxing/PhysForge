
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const model='em-electrostatic-field',phase=process.env.PF_E01_PHASE,product=process.env.PF_E01_PRODUCT;
assert.ok(['baseline','candidate'].includes(phase));assert.match(product??'',/^[a-f0-9]{40}$/);
const dir='artifacts/p03-e01-radius-'+phase,fixtures='artifacts/p03-e01-radius-file';
fs.mkdirSync(dir,{recursive:true});
const sha=x=>createHash('sha256').update(x).digest('hex');
const cases=[
  {preset:'dipole-opposite-charges',q:1,dest:-.8},
  {preset:'equal-same-sign-charges',q:2,dest:1.6}
];
const {server,origin}=await startDistServer(),browser=await launchBrowser();
const report={source:process.env.GITHUB_SHA,product,phase,browser:browser.version(),scope:'Two admitted classroom point-charge scenes only. Real Chromium trusted CDP touch, no physical touchscreen. Distinct 8px core, 18px annulus and outside 28px, native Web/disconnected HTML. No force to pass, no simulated advancement.',rows:[]};
const save=()=>fs.writeFileSync(dir+'/report.json',JSON.stringify(report,null,2)+'\n');
const ts=id=>'[data-testid="'+id+'"]';
const observe=(canvas)=>canvas.evaluate(el=>({frame:JSON.parse(el.dataset.electroRendered??'null'),view:JSON.parse(el.dataset.electroView??'null'),box:el.getBoundingClientRect().toJSON()}));
function readExpected(f,x1,x2){
  let phi=0,Ex=0,Ey=0;
  for(const [charge,center] of [[f.q1MicroC,x1],[f.q2MicroC,x2]]){
    const x=f.px-center,y=f.py,r2=x*x+y*y+1e-4,r=Math.sqrt(r2);
    phi+=charge/r;Ex+=charge*x/(r2*r);Ey+=charge*y/(r2*r);
  }
  return {phi,Ex,Ey,eMag:Math.hypot(Ex,Ey)};
}
function proveCharges(g,x1,x2){
  assert.ok(g.frame&&g.frame.mode==='dipole-point-charges'&&g.frame.t===0);
  const expected=readExpected(g.frame,x1,x2);
  const residual=Math.max(...Object.entries(expected).map(([k,v])=>Math.abs(v-g.frame[k])));
  assert.ok(residual<=2e-8,'independent point-charge fields at '+x1+'/'+x2+'; residual '+residual);
  return residual;
}
function project(g,x,y){
  const v=g.view,b=g.box, k=0.24 * Math.min(v.width,v.height)*v.scale;
  return {x:b.x+(0.45*v.width+v.offsetX+x*k)*b.width/v.width,y:b.y+(0.50*v.height+v.offsetY-y*k)*b.height/v.height};
}
async function waitPaint(page){await page.evaluate(async()=>{await document.fonts.ready;for(let i=0;i<4;i++)await new Promise(requestAnimationFrame);});}
async function exercise(host,which,radius){
  const {preset,q,dest}=which;
  const row={host,preset,q,radius,trusted:[],errors:[],external:[]};report.rows.push(row);
  const html=path.resolve(fixtures,preset+'.html'),id=host==='web'?'simulation-canvas':'sf-canvas';
  if(host==='file'){
    const b=fs.readFileSync(html);row.html={name:path.basename(html),bytes:b.length,sha256:sha(b)};
    assert.ok(b.length>0&&b.length<2500000);
  }
  const ctx=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:2,locale:'zh-CN',hasTouch:true,offline:host==='file',serviceWorkers:'block'});
  const page=await ctx.newPage();
  page.setDefaultTimeout(10000);
  try{
    await ctx.route('**/*',route=>{
      const u=route.request().url();
      if(/^https?:/.test(u)&&(host==='file'||new URL(u).origin!==origin)){row.external.push(u);return route.abort();}
      return route.continue();
    });
    page.on('pageerror',e=>row.errors.push(e.message));
    await page.addInitScript(id=>{
      const arr=[];window.__p03E01RadiusEvents=arr;
      for(const k of ['pointerdown','pointermove','pointerup','gotpointercapture','lostpointercapture','pointercancel']){
        document.addEventListener(k,e=>{
          if(e.target?.getAttribute('data-testid')===id)arr.push({k,pointerId:e.pointerId,kind:e.pointerType,x:e.clientX,y:e.clientY,trusted:e.isTrusted});
        },true);
      }
    },id);
    const url=host==='web'?origin+'/PhysForge/?model='+model+'&preset='+preset:pathToFileURL(html).href;
    await page.goto(url,{waitUntil:'domcontentloaded'});
    if(host==='web'){
      const entry=await page.evaluate(()=>[...document.scripts].map(n=>n.src).find(x=>/\/assets\/index-[^/]+\.js$/.test(x)));
      assert.equal(new URL(entry).pathname,process.env.PF_SHELL_EXPECTED_ENTRY);
      assert.equal(await page.getByTestId('preset-select').inputValue(),preset);
    }else assert.equal(new URL(page.url()).protocol,'file:');
    const canvas=page.getByTestId(id);
    await page.waitForFunction(id=>JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.electroRendered??'null')?.mode==='dipole-point-charges',id);
    await canvas.scrollIntoViewIfNeeded();await waitPaint(page);
    const cdp=await ctx.newCDPSession(page);
    await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});
    const g=await observe(canvas);row.before=g;
    assert.ok(g.view&&g.box.width>0&&g.box.height>0);
    row.baselineResidual=proveCharges(g,-1.2,1.2);
    const center=project(g,q===1?-1.2:1.2,0),end=project(g,dest,0);
    row.points={center,from:{x:center.x,y:center.y+radius},to:{x:end.x,y:center.y+radius}};
    assert.ok(await canvas.evaluate((el,p)=>[p.from,p.to].every(t=>document.elementFromPoint(t.x,t.y)===el),row.points));
    const touch=(type,point)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:point?[{x:point.x,y:point.y,id:9,radiusX:2,radiusY:2,force:.6}]:[]});
    const {from,to}=row.points;
    await touch('touchStart',from);
    for(let i=1;i<=14;i++)await touch('touchMove',{x:from.x+(to.x-from.x)*i/14,y:from.y});
    await touch('touchEnd');await cdp.detach();await waitPaint(page);
    row.trusted=await page.evaluate(()=>window.__p03E01RadiusEvents);
    const pd=row.trusted.find(e=>e.k==='pointerdown'), pu=row.trusted.find(e=>e.k==='pointerup');
    assert.ok(pd?.trusted&&pu?.trusted&&pd.pointerId===pu.pointerId&&pd.kind==='touch'&&pu.kind==='touch');
    assert.ok(row.trusted.filter(e=>e.k==='pointermove'&&e.trusted&&e.kind==='touch').length>3);
    assert.ok(Math.abs(Math.hypot(pd.x-center.x,pd.y-center.y)-radius)<.9);
    row.after=await observe(canvas);
    const expectOwner=radius===8||(radius===18&&(phase==='candidate'||host==='file'));
    if(expectOwner){
      row.finalResidual=proveCharges(row.after,q===1?dest:-1.2,q===2?dest:1.2);
      assert.deepEqual(row.after.view,g.view,'handle must retain actual viewport');
    }else{
      row.finalResidual=proveCharges(row.after,-1.2,1.2);
      assert.ok(Math.abs(row.after.view.offsetX-g.view.offsetX)>6,'unowned canvas touch pans without silently editing either charge source');
      assert.equal(row.after.view.scale,g.view.scale);
    }
    assert.deepEqual(row.errors,[]);assert.deepEqual(row.external,[]);
    const name=preset+'-'+host+'-'+radius+'.png';
    const img=await page.screenshot({path:dir+'/'+name});
    row.image={name,sha256:sha(img),bytes:img.length};row.status=expectOwner?'DIRECT_SCIENTIFIC_EDIT':'INDEPENDENT_CAMERA_PAN';
  }catch(e){row.error=String(e.stack??e);await page.screenshot({path:dir+'/'+preset+'-'+host+'-'+radius+'-failure.png'}).catch(()=>{});}
  finally{await ctx.close();save();}
}
try{for(const which of cases)for(const host of ['web','file'])for(const r of [8,18,28])await exercise(host,which,r);}
finally{
  report.status=report.rows.length===12&&report.rows.every(r=>r.status&&!r.error)?'MEASURED':'INCOMPLETE';save();
  await browser.close();await new Promise(ok=>server.close(ok));
}
console.log(JSON.stringify(report.rows.map(x=>[x.preset,x.host,x.radius,x.status,x.error])));
assert.equal(report.status,'MEASURED');
