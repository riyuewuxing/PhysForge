import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from './visual-audit.mjs';

const model='mech-dynamic-equilibrium',out='artifacts/requalification-m02-branches',dist='apps/web/dist';
const digest=b=>createHash('sha256').update(b).digest('hex');
const git=args=>execFileSync('git',args,{encoding:'utf8'}).trim();
const source=git(['rev-parse','HEAD']),build=JSON.parse(fs.readFileSync(dist+'/t02-build-provenance.json','utf8'));
const walk=p=>fs.readdirSync(p,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
  const f=path.join(p,e.name);return e.isDirectory()?walk(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),digest(fs.readFileSync(f))]];
});
assert.equal(build.distSha256,digest(JSON.stringify(walk(dist))));
assert.equal(build.indexSha256,digest(fs.readFileSync(dist+'/index.html')));
assert.equal(git(['merge-base',build.source,source]),build.source);
assert.ok(git(['diff','--name-only',build.source,source]).split('\n').filter(Boolean).every(s=>/^(scripts\/|docs\/|\.github\/workflows\/)/.test(s)));
if(process.env.PHYSFORGE_PRODUCT_SHA)assert.equal(build.source,process.env.PHYSFORGE_PRODUCT_SHA);
fs.mkdirSync(out,{recursive:true});
const {server,origin}=await startDistServer();
const close=(actual,want,tol)=>assert.ok(Number.isFinite(actual)&&Math.abs(actual-want)<=tol,JSON.stringify({actual,want,tol}));
// Independent force and moment balances at actual UI-selected geometries.
// These are quasi-static configurations, not a simulated inertial trajectory.
const rad=a=>a*Math.PI/180;
const mg=19.6;
const specs=[
  {id:'dead-knot-triangle',setup:{baseAngleDeg:75},cases:[-16,-15,-14,75].map(angle=>({angle})),
    solve:({angle})=>{
      const a=rad(75),b=rad(angle),D=Math.cos(a-b);
      return D<1e-12?null:{force1:mg*Math.cos(b)/D,force2:mg*Math.sin(a)/D};
    }},
  {id:'active-pulley-symmetry',setup:{},cases:[10,50,85].map(angle=>({angle})),
    solve:({angle})=>({force1:mg/(2*Math.sin(rad(angle))),force2:mg/(2*Math.sin(rad(angle)))})},
  {id:'similar-triangle-support',setup:{mass:3.5},cases:[10,42,75].map(angle=>({angle})),
    solve:({angle})=>({force1:34.3/Math.cos(rad(angle)),force2:34.3*Math.tan(rad(angle))})},
  {id:'hemisphere-suspended-rope',setup:{radiusM:1.5,anchorHeightM:.2},cases:[1,20,28].map(angle=>({angle})),
    solve:({angle})=>{
      const b=rad(angle),R=1.5,H=1.7,L=Math.hypot(R*Math.sin(b),H-R*Math.cos(b));
      assert.ok(H*Math.cos(b)>=R,'rope must stay outside the supporting sphere');
      return {ropeLengthM:L,force1:mg*R/H,force2:mg*L/H};
    }},
  {id:'hinged-rod-compression-tension',setup:{baseAngleDeg:45},cases:[89,90,91,134,135,136].map(angle=>({angle})),
    solve:({angle})=>{
      const a=rad(45),b=rad(angle),D=Math.sin(a+b);
      if(D<1e-12)return null;
      const axial=mg*Math.cos(b)/D;
      return {rodAxialForceN:axial,force1:Math.abs(axial),force2:mg*Math.cos(a)/D,momentResidualNm:0};
    }},
  {id:'fixed-rod-support-moment',setup:{},cases:[{angle:60,pull:16.5},{angle:60,pull:17.5},{angle:110,pull:27}],
    solve:({angle,pull})=>{
      const b=rad(angle),rx=pull*Math.cos(b),ry=mg-pull*Math.sin(b);
      return {force1:Math.hypot(rx,ry),force2:pull,reactionXN:rx,reactionYN:ry,
        supportMomentNm:1.2*(Math.cos(rad(30))*ry-Math.sin(rad(30))*rx),momentResidualNm:0};
    }}
];
const rows={},photos={},pageErrors=[],external=[];
let browser;
try{
  browser=await launchBrowser();
  const page=await browser.newPage({viewport:{width:1440,height:900},locale:'zh-CN',serviceWorkers:'block'});
  page.on('pageerror',e=>pageErrors.push(e.message));
  page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))external.push(r.url());});
  await page.goto(origin+'/PhysForge/?model='+model);
  await page.waitForFunction(()=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId==='mech-dynamic-equilibrium'&&document.querySelector('[data-testid=preset-select] option[value=fixed-rod-support-moment]'));
  const canvas=page.getByTestId('simulation-canvas');
  const read=()=>canvas.evaluate(c=>JSON.parse(c.dataset.equilibriumRendered||'null'));
  const set=async(key,value)=>{
    const input=page.getByTestId('param-slider-'+key);
    if(!await input.isVisible()){
      const details=page.locator('[data-testid="right-control-panel"] details').first();
      if(await details.count()&&!await details.evaluate(e=>e.open))await details.locator('summary').click();
    }
    await input.fill(String(value));assert.equal(Number(await input.inputValue()),value);
  };
  const sync=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
  for(const p of specs){
    const tests=rows[p.id]=[];
    await selectPreset(page,p.id,true);
    for(const [key,v] of Object.entries(p.setup))await set(key,v);
    for(const x of p.cases){
      await set('sweepAngleDeg',x.angle);
      if(x.pull!==undefined)await set('pullForceN',x.pull);
      const expected=p.solve(x);
      await page.waitForFunction(([angle,valid])=>{
        const s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.equilibriumRendered||'null');
        return s?.t===0&&Math.abs(s.angleDeg-angle)<1e-8&&s.solutionDefined===valid;
      },[x.angle,Number(expected!==null)],{timeout:6000});
      await sync();
      const before=await read();
      if(!expected){
        assert.equal(before.solutionDefined,0);
        for(const k of ['force1','force2','rodAxialForceN','supportMomentNm','reactionXN','reactionYN']) assert.ok(!(k in before),k);
        await page.getByTestId('equilibrium-no-solution').waitFor({state:'visible'});
      }else{
        assert.equal(before.solutionDefined,1);close(before.netResidualN,0,1e-9);
        for(const [k,v] of Object.entries(expected))close(before[k],v,1e-7);
      }
      await page.getByTestId('btn-fullscreen-speech').click();await sync();
      const inPresentation=await read();
      assert.deepEqual(inPresentation,before,'presentation should not mutate equilibrium state');
      const name=p.id+'-'+x.angle+(x.pull===undefined?'':'-T-'+x.pull)+'.png';
      photos[name]=digest(await page.screenshot({path:out+'/'+name}));
      tests.push({controls:{...p.setup,...x},expected,actual:before,fullscreen:inPresentation,png:name});
      await page.getByTestId('btn-exit-fullscreen-speech').click();
    }
  }
  assert.deepEqual(pageErrors,[]);assert.deepEqual(external,[]);
} finally {
  fs.writeFileSync(out+'/report.json',JSON.stringify({source,build,browser:browser?.version(),rows,photos,pageErrors,external},null,2));
  await browser?.close();await new Promise(resolve=>server.close(resolve));
}
