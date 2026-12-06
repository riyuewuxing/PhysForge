import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,selectPreset,startDistServer} from './visual-audit.mjs';
const mode=process.argv[2],root='apps/web/dist',out='artifacts/c013-t03-q02-'+mode;
const hash=b=>createHash('sha256').update(b).digest('hex'),git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim(),source=git('rev-parse','HEAD');
assert.equal(source,process.env.GITHUB_SHA);
const model='em-wireframe-rotation',ids=['dual-opposite-field-2x-emf','triangle-loop-linear-emf','wireframe-offgrid-flux','circle-gradient-flux'];
const phases={'dual-opposite-field-2x-emf':[.167,.45,2.6,4.5],'triangle-loop-linear-emf':[.167,.5,1.95,3.5],'wireframe-offgrid-flux':[.167,.65,2.8,5.25],'circle-gradient-flux':[.167,.5,2.5,4.5]};
fs.mkdirSync(out,{recursive:true});
let build=null,site=null,html=null;
if(mode==='offline'){
 html=path.resolve(out,model+'.html');execFileSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',model,'--out',html],{stdio:'inherit',timeout:180000});
}else{
 build=JSON.parse(fs.readFileSync(root+'/t02-build-provenance.json'));assert.equal(build.source,source);
 const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{const p=path.join(d,e.name);return e.isDirectory()?walk(p):e.name==='t02-build-provenance.json'?[]:[[path.relative(root,p),hash(fs.readFileSync(p))]];});
 assert.equal(build.distSha256,hash(JSON.stringify(walk(root))));assert.equal(build.indexSha256,hash(fs.readFileSync(root+'/index.html')));site=await startDistServer();
}
function install(){
 const proto=CanvasRenderingContext2D.prototype,frames=new WeakMap(),paths=new WeakMap(),active=c=>['simulation-canvas','sf-canvas'].includes(c.canvas.dataset.testid);
 const wrap=(name,fn)=>{const original=proto[name];proto[name]=function(...args){if(active(this))fn(this,args);return Reflect.apply(original,this,args)}};
 const map=(c,x,y)=>{const t=c.getTransform(),b=c.canvas.getBoundingClientRect();return {x:(t.a*x+t.c*y+t.e)*b.width/c.canvas.width,y:(t.b*x+t.d*y+t.f)*b.height/c.canvas.height}};
 wrap('fillRect',(c,[x,y,w,h])=>{const t=c.getTransform();if(x===0&&y===0&&Math.abs(w*t.a-c.canvas.width)<3&&Math.abs(h*t.d-c.canvas.height)<3){frames.set(c.canvas,{paths:[],texts:[],rects:[]});return}const f=frames.get(c.canvas);if(f)f.rects.push({a:map(c,x,y),b:map(c,x+w,y+h),color:typeof c.fillStyle==='string'?c.fillStyle:'gradient'})});
 wrap('beginPath',c=>paths.set(c,[]));
 for(const op of ['moveTo','lineTo'])wrap(op,(c,[x,y])=>paths.get(c)?.push({op,...map(c,x,y)}));
 wrap('arc',(c,[x,y,r,a,z])=>{const p=map(c,x,y),q=map(c,x+r,y);paths.get(c)?.push({op:'arc',...p,r:Math.hypot(q.x-p.x,q.y-p.y),a,z})});
 for(const op of ['stroke','fill'])wrap(op,(c,args)=>{const f=frames.get(c.canvas),p=paths.get(c);if(f&&p?.length&&!args.length)f.paths.push({op,color:op==='stroke'?c.strokeStyle:c.fillStyle,width:c.lineWidth,dash:c.getLineDash(),points:p.slice()})});
 wrap('fillText',(c,[text,x,y])=>{const f=frames.get(c.canvas);if(!f)return;const m=c.measureText(text);f.texts.push({text:String(text),fontPx:parseFloat(c.font.match(/(\d+(?:\.\d+)?)px/)?.[1]??'0')*Math.abs(c.getTransform().d)*c.canvas.getBoundingClientRect().height/c.canvas.height,a:map(c,x-m.actualBoundingBoxLeft,y-m.actualBoundingBoxAscent),b:map(c,x+m.actualBoundingBoxRight,y+m.actualBoundingBoxDescent)})});
 window.__q02Paint=()=>{const c=document.querySelector('[data-testid=simulation-canvas],[data-testid=sf-canvas]'),k=c?.dataset.wireRendered?'wire':'eddy',s=JSON.parse(c?.dataset[k+'Rendered']||'null'),v=JSON.parse(c?.dataset[k+'View']||'null'),f=c&&frames.get(c.canvas??c);return s&&v&&f?{s,v,...f}:null};
}
const near=(a,b,tol=1.5)=>Number.isFinite(a)&&Math.abs(a-b)<=tol;
const samePoint=(a,b)=>near(a.x,b.x)&&near(a.y,b.y);
function coords(v){const ppm=.24*Math.min(v.width,v.height)*v.scale;return {ppm,xy:(x,y)=>({x:.45*v.width+v.offsetX+x*ppm,y:.5*v.height+v.offsetY-y*ppm})}}
function check(f){
 const {s,v,paths,texts,rects}=f,{xy,ppm}=coords(v),has=t=>texts.some(p=>p.text.includes(t)),strokes=paths.filter(p=>p.op==='stroke'),fills=paths.filter(p=>p.op==='fill');
 const arc=(p,x,y,r)=>p.points.some(a=>a.op==='arc'&&samePoint(a,xy(x,y))&&near(a.r,r*ppm));
 const line=(p,a,b)=>p.points.length===2&&samePoint(p.points[0],a)&&samePoint(p.points[1],b);
 const proof={mode:s.mode};
 if(s.mode==='wireframe-gravity-fall'){
  const L=s.loopSizeL,h=L/2,cy=s.centerY,gold=strokes.filter(p=>['#fbbf24','#92400e'].includes(p.color));
  const want=s.loopShape==='triangle'?[[0,cy+h],[-h,cy-h],[h,cy-h],[0,cy+h]]:[[-h,cy+h],[h,cy+h],[h,cy-h],[-h,cy-h],[-h,cy+h]];
  const found=gold.find(p=>s.loopShape==='circle'?arc(p,0,cy,h):p.points.length===want.length&&want.every(([x,y],i)=>samePoint(p.points[i],xy(x,y))));
  assert.ok(found,'actual fall conductor geometry '+s.loopShape);assert.ok(has('y='+cy.toFixed(3)+' m')&&has('Φ='+s.fluxWb.toFixed(3)+' Wb')&&has('ℰ='+s.emfV.toFixed(3)+' V'),'physical loop readouts');proof.conductor=found;
  const main=[{a:xy(-h,cy+h),b:xy(h+.16,cy-h)},...rects.filter(r=>r.color==='gradient')];
  const yRead=texts.find(t=>t.text.includes('y='+cy.toFixed(3)+' m')&&t.text.includes('vᵧ='));
  const emfRead=texts.find(t=>t.text.includes('Φ='+s.fluxWb.toFixed(3)+' Wb')&&t.text.includes('ℰ='+s.emfV.toFixed(3)+' V'));
  assert.ok(yRead&&emfRead,'complete actual readout text');
  const gap=(t,m)=>t.b.x<m.a.x-1||t.a.x>m.b.x+1||t.b.y<m.a.y-1||t.a.y>m.b.y+1;
  for(const t of [yRead,emfRead]){
    assert.ok(t.fontPx>=12.9&&t.a.x>=-1&&t.a.y>=-1&&t.b.x<=v.width+1&&t.b.y<=v.height+1,'readout clipped or reduced '+JSON.stringify({t,v}));
    assert.ok(main.every(m=>gap(t,m)),'actual readout intersects physical apparatus '+JSON.stringify({t,main}));
  }
  assert.ok(yRead.b.y<emfRead.a.y-2,'readouts overlap');
  proof.readouts=[yRead,emfRead];proof.main=main;
 }else if(['rotating-rod','faraday-disk'].includes(s.mode)){
  const L=s.loopSizeL,a=s.angleRad,rod=strokes.find(p=>['#fbbf24','#92400e'].includes(p.color)&&line(p,xy(0,0),xy(L*Math.cos(a),L*Math.sin(a))));
  assert.ok(rod,'actual rotating conductor geometry');assert.ok(has('L='+L.toFixed(2)+' m')&&has('ℰ='+s.emfV.toFixed(3)+' V')&&has('τ='+s.emTorqueNm.toFixed(3)+' N·m'),'rotor readouts');
  if(s.mode==='faraday-disk')assert.ok(strokes.some(p=>arc(p,0,0,L)),'actual disk radius');
  proof.conductor=rod;
 }else if(s.mode==='betatron-vortex'){
  const R=s.cylinderRadiusR,particle=fills.find(p=>['#4ade80','#166534'].includes(p.color)&&p.points.some(a=>a.op==='arc'&&samePoint(a,xy(s.px,s.py))));
  assert.ok(particle,'actual trial particle center');assert.ok(has('|E|='+s.eVortexMag.toFixed(3)+' V/m'),'actual local electric field readout');
  if(s.particleRadius<=4*R){assert.ok(strokes.some(p=>['#38bdf8','#0369a1'].includes(p.color)&&arc(p,0,0,R)),'actual cylinder boundary');assert.ok(has('R='+R.toFixed(2)+' m'))}
  if(s.eVortexMag>0){const a=xy(s.px,s.py),b=xy(s.px+.34*R*s.Ex/s.eVortexMag,s.py+.34*R*s.Ey/s.eVortexMag);assert.ok(strokes.some(p=>['#fbbf24','#92400e'].includes(p.color)&&line(p,a,b)),'actual E arrow direction')}
  proof.particle=particle;
 }else{
  const L=s.pendulumLengthL,portrait=v.width<=500&&v.height>=1.25*v.width,rods=[];
  for(const side of [-1,1]){const x=portrait?0:side*1.4*L,y=portrait?(side<0?1.75:-.95)*L:.5*L,theta=(side<0?s.solidAngleDeg:s.slottedAngleDeg)*Math.PI/180,a=xy(x,y),b=xy(x+L*Math.sin(theta),y-L*Math.cos(theta));const rod=strokes.find(p=>['#94a3b8','#475569'].includes(p.color)&&line(p,a,b));assert.ok(rod,'actual pendulum rod '+side);rods.push(rod);
    assert.ok(has('θ='+(theta*180/Math.PI).toFixed(1)+'°')&&has('Q/m='+(side<0?s.solidHeatSpecific:s.slottedHeatSpecific).toFixed(3)+' J/kg'),'actual pendulum values');
    const tl={x:b.x-.22*L*ppm,y:b.y-.15*L*ppm};assert.ok(rects.some(p=>p.color==='gradient'&&samePoint(p.a,tl)),'actual copper plate anchor '+side);
  }proof.rods=rods;
 }
 return {proof,state:s,viewport:v};
}

const report={source,mode,build,htmlSha256:html?hash(fs.readFileSync(html)):null,rows:[],errors:[],external:[],status:'RUNNING'};
const browser=await launchBrowser(),settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame)}),read=p=>p.evaluate(()=>window.__q02Paint());
async function snap(page,row,tag){
 await settle(page);const f=await read(page),proof=check(f),file=row.width+'-'+row.theme+'-'+row.preset+'-'+tag+'.png';
 if(mode!=='offline'&&f.v.safe){
  const a=coords(f.v).xy(f.v.bounds.minX,f.v.bounds.maxY),b=coords(f.v).xy(f.v.bounds.maxX,f.v.bounds.minY),q=f.v.safe;
  assert.ok(a.x>=q.left-1&&a.y>=q.top-1&&b.x<=q.right+1&&b.y<=q.bottom+1,'actual moving envelope outside safe area');
 }
 row.checks.push({tag,...proof});row.images.push({file,sha256:hash(await page.screenshot({path:out+'/'+file,animations:'disabled'}))});return f;
}
try{
 const sizes=mode==='offline'?[{width:1280,height:720},{width:390,height:844}]:[mode==='phone'?{width:390,height:844}:mode==='compact'?{width:1024,height:571}:mode==='uhd'?{width:3840,height:2160}:{width:1920,height:1080}];
 for(const cfg of sizes)for(const theme of ['chalkboard','projector']){
 for(const preset of ids){
  const row={width:cfg.width,height:cfg.height,theme,preset,status:'HOLD',checks:[],images:[],errors:[]};report.rows.push(row);
  const context=await browser.newContext({viewport:cfg,deviceScaleFactor:cfg.width===390?2:1,locale:'zh-CN',serviceWorkers:'block',offline:mode==='offline'});
  await context.addInitScript(install);const page=await context.newPage();page.setDefaultTimeout(18000);
  page.on('pageerror',e=>report.errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url())&&(!site||!r.url().startsWith(site.origin+'/')))report.external.push(r.url())});
  try{
   if(mode==='offline'){
    await page.goto(pathToFileURL(html).href,{waitUntil:'domcontentloaded'});assert.equal(await page.evaluate(()=>navigator.onLine),false);
    const toggle=page.getByTestId('sf-toggle-parameters');
    if(await toggle.getAttribute('aria-expanded')!=='true')await toggle.click();
    await page.getByTestId('sf-parameter-panel').locator('[data-preset-id="'+preset+'"]').click();
    if(cfg.width===390)await toggle.click();
    if(theme==='projector'){await page.getByRole('button',{name:'黑板深蓝',exact:true}).click();await page.waitForFunction(()=>document.documentElement.dataset.theme==='projector');}
    const cv=page.getByTestId('sf-canvas');await cv.scrollIntoViewIfNeeded();await settle(page);
    const initial=await snap(page,row,'initial');assert.equal(initial.s.t,0);
    for(let i=0;i<4;i++)await page.getByRole('button',{name:'单步',exact:true}).click();
    await page.waitForFunction(()=>window.__q02Paint?.()?.s.t>0);const later=await snap(page,row,'stepped');
    assert.ok(later.s.t>initial.s.t);
    await page.getByRole('button',{name:'复位',exact:true}).click();await settle(page);assert.deepEqual((await read(page)).s,initial.s);
   }else{
    await page.goto(site.origin+'/PhysForge/?model='+model,{waitUntil:'networkidle'});await page.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
    if(!await page.getByTestId('preset-select').count())await page.getByTestId('rail-btn-parameters').click();
    await selectPreset(page,preset,true);await page.waitForFunction(()=>window.__q02Paint?.()?.s.t===0);
    if(await page.getByTestId('btn-close-parameter-panel').isVisible())await page.getByTestId('btn-close-parameter-panel').click();
    if(theme==='projector'){await page.getByTestId('btn-tools-menu').click();await page.getByTestId('btn-theme').click();await page.waitForFunction(t=>document.documentElement.dataset.theme===t,theme);if(await page.getByTestId('tools-menu').isVisible())await page.getByTestId('btn-tools-menu').click();}
    const initial=await snap(page,row,'initial'),play=page.locator('[data-testid=topbar] [data-testid=btn-play-pause]');
    let last=initial;
    for(const t of phases[preset]){
     await play.click();await page.waitForFunction(t=>window.__q02Paint?.()?.s.t>=t,t,{timeout:30000});await play.click();
     const f=await snap(page,row,'motion-'+t);assert.ok(f.s.t>=t&&f.s.t>last.s.t);last=f;
    }
    await page.getByTestId('btn-fullscreen-speech').click();await page.getByTestId('fullscreen-controls').waitFor();
    const full=await snap(page,row,'late-classroom');assert.deepEqual(full.s,last.s);
    await page.getByTestId('btn-exit-fullscreen-speech').click();await settle(page);assert.deepEqual((await read(page)).s,last.s);
    await page.getByTestId('btn-reset').click();await page.waitForFunction(()=>window.__q02Paint?.()?.s.t===0);await settle(page);assert.deepEqual((await read(page)).s,initial.s);
    await snap(page,row,'reset');
   }
   row.status='PASS_SCOPED';
  }catch(e){row.errors.push(String(e.stack||e));const file=row.width+'-'+theme+'-'+preset+'-HOLD.png';row.images.push({file,sha256:hash(await page.screenshot({path:out+'/'+file}))});}
  finally{await context.close();fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));}
 }
 }
 assert.equal(report.rows.length,mode==='offline'?16:8);assert.deepEqual(report.errors,[]);assert.deepEqual(report.external,[]);assert.ok(report.rows.every(r=>r.status==='PASS_SCOPED'),JSON.stringify(report.rows.filter(r=>r.status!=='PASS_SCOPED').map(r=>({preset:r.preset,width:r.width,theme:r.theme,errors:r.errors}))));
 report.status='PASS_SCOPED';
}finally{await browser.close();if(site)await new Promise(r=>site.server.close(r));fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));fs.writeFileSync(out+'/SHA256SUMS',fs.readdirSync(out).filter(x=>x!=='SHA256SUMS').sort().map(x=>hash(fs.readFileSync(out+'/'+x))+'  '+x).join('\n')+'\n');}
