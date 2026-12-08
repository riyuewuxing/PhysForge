import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';

const source=process.env.GITHUB_SHA,model='em-3d-magnetic-fields',preset='single-loop-biot-savart';
assert.match(source??'',/^[a-f0-9]{40}$/);
const out=path.resolve('artifacts/dot-direct-e10-singleloop-web'),sha=b=>createHash('sha256').update(b).digest('hex');
fs.mkdirSync(out,{recursive:true});
const report={source,model,preset,scope:'Ordinary ideal authored classroom current loop via actual 2D projection and native static current reversal. Neither 3D ray input, runtime trajectories, nor real apparatus/safety claims.',status:'HOLD',images:[],errors:[]};
const norm=a=>Math.hypot(a.x,a.y,a.z),sub=(a,b)=>({x:a.x-b.x,y:a.y-b.y,z:a.z-b.z}),cross=(a,b)=>({x:a.y*b.z-a.z*b.y,y:a.z*b.x-a.x*b.z,z:a.x*b.y-a.y*b.x}),scale=(a,k)=>({x:a.x*k,y:a.y*k,z:a.z*k});
function field(p,I,R){
 const n=32768,dt=Math.PI*2/n,b={x:0,y:0,z:0};
 for(let i=0;i<n;i++){
  const a=(i+.5)*dt,c=Math.cos(a),s=Math.sin(a),dl={x:-R*s,y:R*c,z:0};
  const d=sub(p,{x:R*c,y:R*s,z:0}),x=scale(cross(dl,d),dt/(norm(d)**3));
  b.x+=x.x;b.y+=x.y;b.z+=x.z;
 }
 return scale(b,1e-7*I);
}
function verify(s,i){
 assert.equal(s.t,0);assert.equal(s.geometryType,'single-loop');assert.equal(s.currentI,i);assert.equal(s.radiusR,1);assert.ok(s.fieldDefined&&!s.domainHalted);
 const B=field(s.position,i,s.radiusR),a=scale(cross(s.velocity,B),s.qOverM*1e6);
 assert.ok(norm(sub(s.B,B))/norm(B)<3e-5,'actual signed B matches independent integral');
 assert.ok(norm(sub(s.a,a))/norm(a)<5e-5,'actual Lorentz acceleration matches independent signed vector');
 return {B,a,actual:s};
}
const site=await startDistServer(),browser=await launchBrowser(),ctx=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'}),p=await ctx.newPage();
p.setDefaultTimeout(9500);p.on('pageerror',e=>report.errors.push(e.message));p.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(site.origin+'/'))report.errors.push(r.url());});
const cv=p.getByTestId('simulation-canvas'), read=()=>cv.evaluate(c=>JSON.parse(c.dataset.magneticRendered||'null'));
async function pic(tag){const file=tag+'.png',b=await p.screenshot({path:path.join(out,file)});report.images.push({file,bytes:b.length,sha256:sha(b)});}
try{
 await p.goto(site.origin+'/PhysForge/?model='+model);
 await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
 await selectPreset(p,preset,true);
 if(!await cv.isVisible().catch(()=>false)){
  const controls=p.getByTestId('btn-view-3d');
  if(!await controls.isVisible())await p.getByTestId('btn-tools-menu').click();
  await controls.waitFor({state:'visible'});
  assert.match(await controls.innerText(),/切回 2D/);
  await controls.click();if(await p.getByTestId('tools-menu').isVisible())await p.getByTestId('btn-tools-menu').click();
 }
 await p.waitForFunction(()=>{const d=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.magneticRendered||'null');return d?.t===0&&d.geometryType==='single-loop'&&d.currentI===2.5;});
 if(!await p.getByTestId('right-control-panel').isVisible().catch(()=>false)){
  if(!await p.getByTestId('tools-menu').isVisible())await p.getByTestId('btn-tools-menu').click();
  await p.getByTestId('btn-tools-parameter-panel').click();
 }
 const slider=p.getByTestId('param-slider-currentI');
 if(!await slider.isVisible().catch(()=>false))await p.getByText('更多参数与图层',{exact:false}).first().click();
 await slider.waitFor({state:'visible'});assert.equal(await slider.getAttribute('step'),'0.5');
 report.before=verify(await read(),2.5);await pic('authored-positive-current');
 await p.evaluate(()=>{window.__e10Web=[];document.addEventListener('input',e=>{if(e.target?.getAttribute?.('data-testid')==='param-slider-currentI')window.__e10Web.push({value:e.target.value,trust:e.isTrusted});},true);});
 await slider.focus();for(let i=0;i<10;i++)await p.keyboard.press('ArrowLeft');
 await p.waitForFunction(()=>{const d=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.magneticRendered||'null');return d?.t===0&&d.currentI===-2.5;});
 report.after=verify(await read(),-2.5);
 assert.deepEqual(report.after.actual.position,report.before.actual.position);assert.deepEqual(report.after.actual.velocity,report.before.actual.velocity);
 assert.ok(norm(sub(report.after.actual.B,scale(report.before.actual.B,-1)))<1e-10);
 assert.ok(norm(sub(report.after.actual.a,scale(report.before.actual.a,-1)))<1e-8);
 report.native=await p.evaluate(()=>window.__e10Web);assert.ok(report.native.filter(e=>e.trust).length>=10);
 assert.equal(Number(await slider.inputValue()),-2.5);await pic('native-negative-current');
 assert.deepEqual(report.errors,[]);report.status='PASS_SCOPED';
}catch(e){report.error=String(e.stack??e);try{await pic('hold')}catch{}}
finally{
 fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2)+'\n');
 await ctx.close();await browser.close();await new Promise(r=>site.server.close(r));if(report.status==='HOLD')process.exitCode=1;
}
