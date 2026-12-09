
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';

const model='em-3d-magnetic-fields',source=process.env.GITHUB_SHA;
assert.match(source??'',/^[a-f0-9]{40}$/);
const fileOnly=false;
const fixtures=[{preset:'finite-wire-reverse',type:'parallel-wires',start:-2.5,end:-2}];
const out=path.resolve('artifacts/dot-direct-e10-custom-parallel-wire-r591');
fs.mkdirSync(out,{recursive:true});const H=b=>createHash('sha256').update(b).digest('hex');
const report={source,scope:'Only previously uncovered non-stock E10 ideal parallel-wire teaching comparison, selected through actual native geometry picker. Real WebGL two conductors; Web projection and disconnected file single keyboard step and orthogonal initial readback. No play, paths, real construction, apparatus, hardware or added preset.',exports:[],rows:[],status:'HOLD'};
const norm=v=>Math.hypot(v.x,v.y,v.z);
const sub=(a,b)=>({x:a.x-b.x,y:a.y-b.y,z:a.z-b.z});
const scale=(v,k)=>({x:k*v.x,y:k*v.y,z:k*v.z});
const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z;
const cross=(a,b)=>({x:a.y*b.z-a.z*b.y,y:a.z*b.x-a.x*b.z,z:a.x*b.y-a.y*b.x});
function verify(s,c,i){
 assert.equal(s.geometryType,c.type);assert.equal(s.t,0);assert.equal(s.currentI,i);
 assert.ok(s.fieldDefined&&!s.domainHalted,'real classroom field sample remains defined');
 assert.ok(norm(s.B)>1e-11,'actual sampled ideal B nonzero');
 assert.ok(Math.abs(dot(s.a,s.velocity))<1e-7*Math.max(1,norm(s.a)*norm(s.velocity)),'real magnetic acceleration does not do work');
 const predicted=scale(cross(s.velocity,s.B),s.qOverM*1e6);
 assert.ok(norm(sub(s.a,predicted))<1e-7*Math.max(1,norm(predicted)),'rendered classroom Lorentz relation');
}
let browser,site;
try{
 site=await startDistServer();browser=await launchBrowser();
 for(const c of fixtures){
  const file=c.preset+'.html',html=path.join(out,file);
  const e=spawnSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',model,'--preset',c.preset,'--out',html],{encoding:'utf8',timeout:180000,maxBuffer:8*1024*1024});
  assert.ok(!e.error&&e.status===0,String(e.error||e.stderr).slice(-1800));
  const raw=fs.readFileSync(html);assert.ok(raw.length<=2500000);report.exports.push({file,bytes:raw.length,sha256:H(raw)});
  for(const offline of (fileOnly?[true]:[false,true])){
   const host=offline?'file':'web',id=offline?'sf-canvas':'simulation-canvas';
   const ctx=await browser.newContext({viewport:{width:1440,height:900},locale:'zh-CN',deviceScaleFactor:1,offline,serviceWorkers:'block'});
   const p=await ctx.newPage();p.setDefaultTimeout(10000);
   const row={preset:c.preset,host,status:'HOLD',errors:[],images:[]};report.rows.push(row);
   p.on('pageerror',e=>row.errors.push(e.message));p.on('request',r=>{if(/^https?:/.test(r.url())&&(offline||!r.url().startsWith(site.origin+'/')))row.errors.push(r.url())});
   const cv=p.getByTestId(id),read=async()=>{
    const d=await cv.evaluate(e=>JSON.parse(e.dataset.magneticRendered||'null'));
    if(!offline||!d)return d;
    return {...d,position:{x:d.x,y:d.y,z:d.z},velocity:{x:d.vx,y:d.vy,z:d.vz},B:{x:d.bxT,y:d.byT,z:d.bzT},a:{x:d.ax,y:d.ay,z:d.az}};
   };
   async function snap(tag){const file=c.preset+'-'+host+'-'+tag+'.png',bytes=await p.screenshot({path:path.join(out,file)});row.images.push({file,bytes:bytes.length,sha256:H(bytes)});}
   try{
    await p.goto(offline?pathToFileURL(html).href:site.origin+'/PhysForge/?model='+model);
    if(!offline){
     await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
     await selectPreset(p,c.preset,true);
     if(!await cv.isVisible().catch(()=>false)){
      const button=p.getByTestId('btn-view-3d');
      if(!await button.isVisible())await p.getByTestId('btn-tools-menu').click();
      await button.waitFor({state:'visible'});assert.match(await button.innerText(),/切回 2D/);
      await button.click();if(await p.getByTestId('tools-menu').isVisible())await p.getByTestId('btn-tools-menu').click();
     }
     if(!await p.getByTestId('right-control-panel').isVisible().catch(()=>false)){
      if(!await p.getByTestId('tools-menu').isVisible())await p.getByTestId('btn-tools-menu').click();
      await p.getByTestId('btn-tools-parameter-panel').click();
     }
    }else{
     const t=p.getByTestId('sf-toggle-parameters');if(await t.getAttribute('aria-expanded')!=='true')await t.click();
    }
    const geometry=p.locator('select').filter({has:p.locator('option[value="parallel-wires"]')});
    if(!await geometry.isVisible()&&!offline)await p.getByText('更多参数与图层',{exact:false}).first().click();
    await geometry.waitFor({state:'visible'});
    await geometry.selectOption('parallel-wires');
    assert.equal(await geometry.inputValue(),'parallel-wires','native geometry selector selected actual custom educational mode');
    if(!offline){
      const toggle=p.getByTestId('btn-view-3d');
      if(!await toggle.isVisible())await p.getByTestId('btn-tools-menu').click();
      await toggle.click();
      await p.waitForFunction(()=>{
        const s=document.querySelector('[data-testid="three-stage-container"]');
        const f=JSON.parse(s?.dataset.magneticRendered||'null');
        return f?.geometryType==='parallel-wires'&&f.t===0&&Number(s.dataset.morphT)===0&&Number(s.dataset.conductorCount)===2;
      });
      row.actualWebGLConductors=Number(await p.getByTestId('three-stage-container').getAttribute('data-conductor-count'));
      await snap('native-two-visible-conductors');
      if(!await toggle.isVisible())await p.getByTestId('btn-tools-menu').click();
      assert.match(await toggle.innerText(),/切回 2D/);
      await toggle.click();
    }
    await p.waitForFunction(({id,type})=>JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.magneticRendered||'null')?.geometryType===type,{id,type:c.type});
    const s=await read();verify(s,c,c.start);row.before=s;
    const sliderId=offline?'sf-param-currentI':'param-slider-currentI',slider=p.getByTestId(sliderId);
    if(!offline&&!await slider.isVisible().catch(()=>false))await p.getByText('更多参数与图层',{exact:false}).first().click();
    await slider.waitFor({state:'visible'});assert.equal(await slider.getAttribute('step'),'0.5');
    await snap('authored-static-field');
    await p.evaluate(id=>{window.__e10Family=[];document.addEventListener('input',e=>{
      if(e.target?.getAttribute('data-testid')===id)window.__e10Family.push({value:Number(e.target.value),trusted:e.isTrusted});
    },true)},sliderId);
    await slider.focus();
    for(let i=0;i<Math.round((c.end-c.start)/.5);i++)await p.keyboard.press('ArrowRight');
    await p.waitForFunction(({id,target})=>JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.magneticRendered||'null')?.currentI===target,{id,target:c.end});
    const a=await read();verify(a,c,c.end);row.after=a;row.native=await p.evaluate(()=>window.__e10Family);
    assert.equal(Number(await slider.inputValue()),c.end);
    assert.ok(row.native.length>=Math.round((c.end-c.start)/.5)&&row.native.every(e=>e.trusted));
    assert.deepEqual(s.position,a.position);assert.deepEqual(s.velocity,a.velocity);
    const ratio=c.end/c.start;row.currentRatio=ratio;
    assert.ok(norm(sub(a.B,scale(s.B,ratio)))<1e-6*norm(s.B),'verified ideal current scaling/sign via two actual rendered B vectors');
    assert.ok(norm(sub(a.a,scale(s.a,ratio)))<1e-6*Math.max(1,norm(s.a)),'verified ideal signed transverse acceleration change');
    assert.deepEqual(row.errors,[]);await snap('native-signed-current');row.status='PASS_SCOPED';
   }catch(e){row.error=String(e.stack??e);try{await snap('hold')}catch{}}
   finally{await ctx.close();}
  }
  const [a,b]=report.rows.slice(-2);
  if(!fileOnly&&a.status==='PASS_SCOPED'&&b.status==='PASS_SCOPED'){
   for(const k of ['position','velocity','B','a','t','currentI']){assert.deepEqual(a.before[k],b.before[k]);assert.deepEqual(a.after[k],b.after[k]);}
  }
 }
 if(report.rows.length===fixtures.length*(fileOnly?1:2)&&report.rows.every(r=>r.status==='PASS_SCOPED'))report.status='PASS_SCOPED';
}catch(e){report.error=String(e.stack??e)}
finally{fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');if(browser)await browser.close();if(site)await new Promise(r=>site.server.close(r))}
console.log(JSON.stringify({status:report.status,rows:report.rows.map(z=>[z.preset,z.host,z.status,z.error]),error:report.error}));
if(report.status!=='PASS_SCOPED')process.exitCode=1;
