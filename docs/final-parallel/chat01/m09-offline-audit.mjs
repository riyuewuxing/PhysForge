import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser} from '../../../scripts/visual-audit.mjs';
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();assert.equal(source,process.env.GITHUB_SHA);
const out='artifacts/chat01-m09-offline',hash=b=>createHash('sha256').update(b).digest('hex');fs.mkdirSync(out,{recursive:true});
const html=path.resolve(out,'mech-collision-recoil.html');
execFileSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model','mech-collision-recoil','--out',html],{stdio:'inherit',timeout:180000});
const specs=[
 ['oblique-equal-mass-elastic','collision-2d-oblique',2,2,4,.36,2,.3,.3],
 ['elastic-1d-heavy-hits-light','collision-1d',4,1,3,0,2,.35,.25],
 ['bullet-hits-block','bullet-block',.5,2,8,0,1.8,.14,.35],
 ['boat-person-recoil','boat-recoil',1,3,2,0,3,.25,.35],
 ['oblique-miss','collision-2d-oblique',2,2,4,.66,2,.3,.3],
 ['oblique-grazing','collision-2d-oblique',2,2,4,.6,2,.3,.3],
 ['bullet-exit','bullet-block',.5,2,8,0,1,.14,.35],
 ['block-force-pair','bullet-block',.5,2,8,0,4,.14,.35],
 ['boat-zero-speed','boat-recoil',1,3,0,0,3,.25,.35]
];
const near=(a,b,tol=1e-7)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=tol*Math.max(1,Math.abs(b)),JSON.stringify({a,b}));
function verify(s,spec){
 const [id,m,m1,m2,u,b,L,r1,r2]=spec,M=m1+m2,t=s.t,boat=m==='boat-recoil',bullet=m==='bullet-block';
 assert.equal(s.mode,m);near(s.v10,u);near(s.impactParamB,b);near(s.blockLength,L);
 const p=boat?0:m1*u,x10=boat?-.45*L:bullet?-Math.max(2.4,L/2+.2):-2.6,y10=boat?.35:b;
 for(const [a,z] of [[s.px,p],[s.py,0],[s.xCm,m1*x10/M+p*t/M],[s.yCm,m1*y10/M],[s.px1,m1*s.vx1],[s.px2,m2*s.vx2],[s.py1,m1*s.vy1],[s.py2,m2*s.vy2],[s.ek,.5*m1*(s.vx1**2+s.vy1**2)+.5*m2*(s.vx2**2+s.vy2**2)]])near(a,z);
 if(boat){const T=u?1.8*L/u:Infinity,f=Math.min(1,t/T),d=-.45*L+.9*L*(f-Math.sin(2*Math.PI*f)/(2*Math.PI)),v=f===1?0:u*Math.sin(Math.PI*f)**2;near(s.relativePosition,d);near(s.relativeSpeed,v);assert.ok(!('energyResidual'in s));if(!u)assert.ok(!('walkDuration'in s));}
 else if(bullet){const entry=(-x10-L/2)/u,a=10*(1/m1+1/m2),stop=u/a,exit=L<u*u/(2*a)?2*L/(u+Math.sqrt(u*u-2*a*L)):Infinity,h=Math.max(0,Math.min(t-entry,stop,exit)),d=u*h-.5*a*h*h,v=u-a*h;near(s.penetrationDist,d);near(s.heatLostJ,10*d);near(s.relativeSpeed,v);near(s.ek+s.heatLostJ,.5*m1*u*u);if(t>entry+1e-8)near(s.entryTime,entry);if(t>entry+Math.min(stop,exit)+1e-8){near(s.phaseEndTime,entry+Math.min(stop,exit));assert.equal(s.phase,exit<stop?3:2);}}
 else{const R=r1+r2,hit=b<R-1e-10?(2.6-Math.sqrt(R*R-b*b))/u:Infinity;near(s.ek,.5*m1*u*u);assert.ok(s.gap>=-1e-8);if(t>hit+1e-8){const nx=Math.sqrt(R*R-b*b)/R,ny=-b/R,J=2*m1*m2/M*u*nx;near(s.impactTime,hit);near(s.normalImpulse,J);near(s.vx1,u-J*nx/m1);near(s.vy1,-J*ny/m1);near(s.vx2,J*nx/m2);near(s.vy2,J*ny/m2);if(id==='oblique-equal-mass-elastic')near(s.vDotProduct,0);}else if(t<hit-1e-8){assert.equal(s.collided,0);near(s.vx1,u);near(s.y1,b);}}
}

const report={source,htmlSha256:hash(fs.readFileSync(html)),rows:[],errors:[],external:[],status:'RUNNING'};
const browser=await launchBrowser(),sizes=[{width:390,height:844},{width:1024,height:571},{width:1280,height:720}];
try{
 for(const viewport of sizes){
  const context=await browser.newContext({viewport,deviceScaleFactor:viewport.width===390?2:1,locale:'zh-CN',offline:true,serviceWorkers:'block'});
  const page=await context.newPage();page.setDefaultTimeout(15000);page.on('pageerror',e=>report.errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url()))report.external.push(r.url());});
  const cv=page.getByTestId('sf-canvas'),toggle=page.getByTestId('sf-toggle-parameters'),panel=page.getByTestId('sf-parameter-panel');
  const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
  const read=()=>cv.evaluate(n=>JSON.parse(n.dataset.collisionRendered||'null'));
  const shot=async(row,tag)=>{const file=viewport.width+'-'+row.theme+'-'+row.id+'-'+tag+'.png';row.images.push({file,sha256:hash(await page.screenshot({path:out+'/'+file,animations:'disabled'}))});};
  try{
   await page.goto(pathToFileURL(html).href,{waitUntil:'domcontentloaded'});assert.equal(await page.evaluate(()=>navigator.onLine),false);
   for(const theme of ['chalkboard','projector']){
    if(theme==='projector'){await page.getByRole('button',{name:'黑板深蓝',exact:true}).click();await page.waitForFunction(()=>document.documentElement.dataset.theme==='projector');}
    for(const spec of specs){const id=spec[0],row={id,theme,viewport,status:'HOLD',images:[],errors:[],checks:[]};report.rows.push(row);
     try{
      if(await toggle.getAttribute('aria-expanded')!=='true')await toggle.click();
      const btn=panel.locator('[data-preset-id="'+id+'"]');await btn.click();await settle();assert.equal(await btn.getAttribute('aria-pressed'),'true');
      if(viewport.width===390)await toggle.click();await cv.scrollIntoViewIfNeeded();await settle();
      const s=await read();assert.equal(s.t,0);verify(s,spec);row.initial=s;
      const g=await cv.evaluate(n=>({rect:n.getBoundingClientRect().toJSON(),vp:JSON.parse(n.dataset.collisionViewport)}));const v=g.vp,ppm=.24*Math.min(v.width,v.height)*v.scale,ox=.45*v.width+v.offsetX,oy=.5*v.height+v.offsetY;
      for(const [x,y] of [[s.x1,s.y1],[s.x2,s.y2]])assert.ok(ox+x*ppm>=0&&ox+x*ppm<=v.width&&oy-y*ppm>=0&&oy-y*ppm<=v.height,'actual body center clipped');
      assert.ok(g.rect.y>=-1&&g.rect.bottom<=viewport.height+1,'actual canvas inaccessible');row.geometry=g;await shot(row,'initial');
      await page.getByRole('button',{name:'单步',exact:true}).click();await page.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=sf-canvas]')?.dataset.collisionRendered||'null')?.t>0);await settle();const step=await read();verify(step,spec);row.step=step;
      const plot=page.getByTestId('sf-uplot');await plot.scrollIntoViewIfNeeded();await settle();row.plot=await plot.evaluate(e=>({rect:e.getBoundingClientRect().toJSON(),t:Number(e.dataset.lastSampleT),samples:Number(e.dataset.sampleCount)}));assert.ok(row.plot.samples>=2&&row.plot.t>0&&row.plot.rect.y>=-1&&row.plot.rect.bottom<=viewport.height+1,'scope inaccessible');await shot(row,'scope');
      if(await toggle.getAttribute('aria-expanded')!=='true')await toggle.click();
      for(const layer of ['bodies','momentumTriangle','cmLine','construction']){
       const box=page.getByTestId('sf-layer-'+layer);await box.scrollIntoViewIfNeeded();await settle();assert.ok(await box.isChecked());const prev=await read(),raster=await cv.evaluate(c=>c.toDataURL());
       await box.uncheck();await settle();assert.deepEqual(await read(),prev);const hidden=await cv.evaluate(c=>c.toDataURL());assert.notEqual(hidden,raster,'applicable layer raster unchanged '+layer);await box.check();await settle();assert.deepEqual(await read(),prev);assert.equal(await cv.evaluate(c=>c.toDataURL()),raster,'layer restore raster mismatch '+layer);
       row.checks.push({layer,before:hash(raster),hidden:hash(hidden)});
      }
      await page.getByRole('button',{name:'复位',exact:true}).click();await settle();assert.deepEqual(await read(),s);
      if(viewport.width===1280&&theme==='chalkboard'){
       const t=id==='block-force-pair'?.2:spec[1]==='boat-recoil'?1.1:.8;
       await page.getByRole('button',{name:'运行',exact:true}).click();await page.waitForFunction(t=>JSON.parse(document.querySelector('[data-testid=sf-canvas]')?.dataset.collisionRendered||'null')?.t>=t,t,{timeout:20000});await page.getByRole('button',{name:'暂停',exact:true}).click();await settle();row.late=await read();verify(row.late,spec);await cv.scrollIntoViewIfNeeded();await shot(row,'late');
       if(id==='block-force-pair'){assert.equal(row.late.phase,1);if(await toggle.getAttribute('aria-expanded')!=='true')await toggle.click();const box=page.getByTestId('sf-layer-forces');await box.scrollIntoViewIfNeeded();await settle();const checked=await box.isChecked(),before=await cv.evaluate(c=>c.toDataURL());await box.setChecked(!checked);await settle();assert.deepEqual(await read(),row.late);assert.notEqual(await cv.evaluate(c=>c.toDataURL()),before,'actual force layer missing');await box.setChecked(checked);await settle();assert.equal(await cv.evaluate(c=>c.toDataURL()),before);}
       await page.getByRole('button',{name:'复位',exact:true}).click();await settle();assert.deepEqual(await read(),s);
      }
      row.status='PASS_SCOPED';
     }catch(e){row.errors.push(String(e.stack||e));await shot(row,'HOLD').catch(()=>{});}
     fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));
    }
   }
  }finally{await context.close();}
 }
 assert.equal(report.rows.length,54);assert.deepEqual(report.errors,[]);assert.deepEqual(report.external,[]);assert.ok(report.rows.every(r=>r.status==='PASS_SCOPED'),JSON.stringify(report.rows.filter(r=>r.status!=='PASS_SCOPED').map(r=>({id:r.id,theme:r.theme,viewport:r.viewport,errors:r.errors}))));report.status='PASS_SCOPED';
}finally{await browser.close();fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));fs.writeFileSync(out+'/SHA256SUMS',fs.readdirSync(out).filter(n=>n!=='SHA256SUMS').sort().map(n=>hash(fs.readFileSync(out+'/'+n))+'  '+n).join('\n')+'\n');}
