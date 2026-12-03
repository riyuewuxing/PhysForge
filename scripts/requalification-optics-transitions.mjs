import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from './visual-audit.mjs';

const model='builder-optics-ray',out='artifacts/requalification-b3-transitions',dist='apps/web/dist';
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
const errors=[],external=[],images={},data={};
const d2r=Math.PI/180,r2d=180/Math.PI;
const close=(a,b,e)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=e,JSON.stringify({a,b,e}));
let browser;
try{
  browser=await launchBrowser();
  const c=await browser.newContext({viewport:{width:1440,height:900},locale:'zh-CN',serviceWorkers:'block'});
  await c.addInitScript(()=>{
    const p=CanvasRenderingContext2D.prototype,tracked=new WeakMap();
    const colors=new Set(['#f8fafc','#ef4444','#f97316','#eab308','#22c55e','#3b82f6','#a855f7']);
    for(const k of ['clearRect','beginPath','moveTo','lineTo','stroke']){
      const original=p[k];
      p[k]=function(...args){
        if(this.canvas.dataset.testid==='simulation-canvas'){
          if(!tracked.has(this))tracked.set(this,{points:[],segments:[]});
          const t=tracked.get(this);
          if(k==='clearRect'){t.points=[];t.segments=[];delete this.canvas.dataset.prismSegments;}
          if(k==='beginPath')t.points=[];
          if(k==='moveTo'||k==='lineTo')t.points.push(args.slice(0,2));
          if(k==='stroke'&&typeof this.strokeStyle==='string'&&colors.has(this.strokeStyle)&&t.points.length===2){
            const ray={color:this.strokeStyle,a:t.points[0],b:t.points[1]};
            if(!t.segments.some(s=>s.color===ray.color&&String(s.a)===String(ray.a)&&String(s.b)===String(ray.b))){
              t.segments.push(ray);this.canvas.dataset.prismSegments=JSON.stringify(t.segments);
            }
          }
        }
        return original.apply(this,args);
      };
    }
  });
  const page=await c.newPage(),canvas=page.getByTestId('simulation-canvas');
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))external.push(r.url());});
  await page.goto(origin+'/PhysForge/?model='+model);
  await page.waitForFunction(()=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId==='builder-optics-ray'&&document.querySelector('[data-testid=preset-select] option[value=prism-dispersion]'));
  const read=async()=>JSON.parse(await canvas.getAttribute('data-b3-rendered'));
  const choose=async(preset,mode)=>{
    await selectPreset(page,preset,true);
    await page.waitForFunction(mode=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.b3Rendered??'null')?.mode===mode,mode);
  };
  const picture=async name=>{const p=name+'.png';images[p]=digest(await page.screenshot({path:out+'/'+p}));};
  const set=async (name,value)=>{
    const s=page.getByTestId('param-slider-'+name);
    if(!await s.isVisible())await page.locator('details').filter({has:s}).locator('summary').click();
    await s.fill(String(value));await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    close(Number(await s.inputValue()),value,1e-9);
    return read();
  };
  await choose('prism-dispersion','prism-dispersion');
  await page.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.prismSegments??'[]').length>=13);
  const prism=await read(),lines=JSON.parse(await canvas.getAttribute('data-prism-segments'));
  const angle=s=>Math.atan2(s.a[1]-s.b[1],s.b[0]-s.a[0]);
  const white=lines.find(r=>r.color==='#f8fafc'),ain=angle(white);
  const scalar=(lambda)=>{
    const i=45*d2r,A=60*d2r,n=1.52+.016*.52*(1/(lambda/1000)**2-1/.589**2);
    return (i+Math.asin(n*Math.sin(A-Math.asin(Math.sin(i)/n)))-A)*r2d;
  };
  const dispersed=[];
  for(const [color,lambda] of [['#ef4444',650],['#f97316',610],['#eab308',589],['#22c55e',530],['#3b82f6',470],['#a855f7',420]]){
    const ss=lines.filter(r=>r.color===color);
    assert.equal(ss.length,2,'direct internal and outgoing band '+color);
    assert.ok(Math.hypot(ss[0].b[0]-ss[1].a[0],ss[0].b[1]-ss[1].a[1])<.01,'disconnected prism branch '+color);
    const a=angle(ss[1]),observed=Math.abs(Math.atan2(Math.sin(a-ain),Math.cos(a-ain)))*r2d;
    close(observed,scalar(lambda),1e-7);
    if(dispersed.length)assert.ok(observed>dispersed.at(-1).observed);
    dispersed.push({color,lambda,observed,analytical:scalar(lambda)});
  }
  close(prism.prismDeviationDeg,scalar(589),1e-8);await picture('prism-direct-spectrum');
  await set('prismApexDeg',75);await set('n1',2.2);const nonDirect=await set('incidentAngleDeg',5);
  assert.equal(nonDirect.prismDeviationDeg,undefined);await picture('prism-no-direct-yellow');
  data.prism={prism,dispersed,nonDirect};

  await choose('optical-fiber','optical-fiber');
  const guided=await read(),leak=await set('incidentAngleDeg',60);
  close(guided.fiberAcceptanceDeg,Math.asin(Math.sqrt(1.6**2-1.4**2))*r2d,1e-8);
  assert.equal(guided.fiberGuided,1);assert.equal(leak.fiberGuided,0);close(leak.incidentAngleDeg,60,1e-8);
  await picture('fiber-beyond-acceptance');
  const zero=await set('incidentAngleDeg',0);assert.equal(zero.fiberGuided,1);await picture('fiber-axis');
  data.fiber={guided,leak,zero};

  await choose('thin-lens-real-image','thin-lens-imaging');
  const real=await read();close(real.imageDistanceM,1/(1/.65-1/1.5),1e-8);assert.ok(real.magnification<0);
  const infinity=await set('objectDistanceM',.65);assert.equal(infinity.imageAtInfinity,1);assert.equal(infinity.imageDistanceM,undefined);
  await picture('lens-focus-parallel');
  const virtual=await set('objectDistanceM',.4);assert.equal(virtual.imageAtInfinity,0);close(virtual.imageDistanceM,1/(1/.65-1/.4),1e-8);assert.ok(virtual.magnification>0);
  await picture('lens-virtual-image');
  data.lens={real,infinity,virtual};

  await choose('double-slit-interference','double-slit');
  const original=await read();close(original.fringeSpacingMm,1.8,1e-8);
  const red=await set('wavelengthNm',650);close(red.fringeSpacingMm,1.95,1e-8);await picture('slits-longer-wavelength');
  const closer=await set('slitSeparationMm',1);close(closer.fringeSpacingMm,.975,1e-8);await picture('slits-wider-separation');
  data.slits={original,red,closer};

  assert.equal(Object.keys(images).length,8);
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
}finally{
  fs.writeFileSync(out+'/report.json',JSON.stringify({source,build,browser:browser?.version(),data,images,errors,external},null,2));
  if(browser)await browser.close();
  await new Promise(r=>server.close(r));
}
