import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser} from '../../../scripts/visual-audit.mjs';
const out='artifacts/final-chat01-e01-offline-r3',source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
assert.equal(source,process.env.GITHUB_SHA);fs.mkdirSync(out,{recursive:true});
const html=path.resolve(out,'em-electrostatic-field.html'),hash=b=>createHash('sha256').update(b).digest('hex');
execFileSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model','em-electrostatic-field','--out',html],{stdio:'inherit',timeout:180000});
function install(){
 const proto=CanvasRenderingContext2D.prototype,frames=new WeakMap(),paths=new WeakMap(),active=c=>c.canvas.dataset.testid==='sf-canvas';
 const wrap=(name,fn)=>{const original=proto[name];proto[name]=function(...args){if(active(this))fn(this,args);return Reflect.apply(original,this,args)}};
 const map=(c,x,y)=>{const t=c.getTransform(),b=c.canvas.getBoundingClientRect();return {x:(t.a*x+t.c*y+t.e)*b.width/c.canvas.width,y:(t.b*x+t.d*y+t.f)*b.height/c.canvas.height}};
 wrap('fillRect',(c,[x,y,w,h])=>{const t=c.getTransform();if(x===0&&y===0&&Math.abs(w*t.a-c.canvas.width)<3&&Math.abs(h*t.d-c.canvas.height)<3){frames.set(c.canvas,{paths:[],texts:[],rects:[]});return}const f=frames.get(c.canvas);if(f)f.rects.push({a:map(c,x,y),b:map(c,x+w,y+h),color:typeof c.fillStyle==='string'?c.fillStyle:'gradient'})});
 wrap('beginPath',c=>paths.set(c,[]));
 for(const op of ['moveTo','lineTo'])wrap(op,(c,[x,y])=>paths.get(c)?.push({op,...map(c,x,y)}));
 wrap('roundRect',(c,[x,y,w,h])=>paths.get(c)?.push({op:'roundRect',a:map(c,x,y),b:map(c,x+w,y+h)}));
 wrap('arc',(c,[x,y,r,a,z])=>{const p=map(c,x,y),q=map(c,x+r,y);paths.get(c)?.push({op:'arc',...p,r:Math.hypot(q.x-p.x,q.y-p.y),a,z})});
 for(const op of ['stroke','fill'])wrap(op,(c,args)=>{const f=frames.get(c.canvas),p=paths.get(c);if(f&&p?.length&&!args.length)f.paths.push({op,color:op==='stroke'?c.strokeStyle:c.fillStyle,width:c.lineWidth,dash:c.getLineDash(),points:p.slice()})});
 wrap('fillText',(c,[text,x,y])=>{const f=frames.get(c.canvas);if(!f)return;const m=c.measureText(text);f.texts.push({text:String(text),fontPx:parseFloat(c.font.match(/(\d+(?:\.\d+)?)px/)?.[1]??'0')*Math.abs(c.getTransform().d)*c.canvas.getBoundingClientRect().height/c.canvas.height,a:map(c,x-m.actualBoundingBoxLeft,y-m.actualBoundingBoxAscent),b:map(c,x+m.actualBoundingBoxRight,y+m.actualBoundingBoxDescent)})});
 window.__e01Paint=()=>{const c=document.querySelector('[data-testid=sf-canvas]'),s=JSON.parse(c?.dataset.electroRendered||'null'),v=JSON.parse(c?.dataset.electroView||'null'),f=c&&frames.get(c.canvas??c);return s&&v&&f?{s,v,...f}:null};
}

const near=(a,b,tol=1.5)=>Number.isFinite(a)&&Math.abs(a-b)<=tol;
const same=(a,b)=>near(a.x,b.x)&&near(a.y,b.y);
const coords=v=>{const ppm=.24*Math.min(v.width,v.height)*v.scale;return {ppm,xy:(x,y)=>({x:.45*v.width+v.offsetX+x*ppm,y:.5*v.height+v.offsetY-y*ppm})};};

function check(f){
 const {s,v,paths,texts}=f,{ppm,xy}=coords(v),fills=paths.filter(p=>p.op==='fill'),strokes=paths.filter(p=>p.op==='stroke');
 const arc=(p,x,y)=>p.points.some(a=>a.op==='arc'&&same(a,xy(x,y)));
 const line=(p,a,b)=>p.points.length===2&&same(p.points[0],a)&&same(p.points[1],b);
 const particle=fills.find(p=>['#4ade80','#166534'].includes(p.color)&&arc(p,s.px,s.py));
 assert.ok(particle,'actual trial-particle center mismatch '+JSON.stringify({state:s,expected:xy(s.px,s.py)}));
 const proof={particle:particle.points.find(p=>p.op==='arc'),ppm};
 if(s.mode!=='deflection-tube'){
  const contours=strokes.filter(p=>p.dash.length===2&&p.dash[0]===5&&p.dash[1]===4);
  if(s.mode==='uniform-three-point'&&s.Ex===0&&s.Ey===0)assert.equal(contours.length,0,'zero field must not invent equipotentials');
  else{
   assert.ok(contours.length>0,'missing continuous equipotential paint');
   const runs=contours.flatMap(p=>{const a=[];let n=0;for(const q of p.points){if(q.op==='moveTo'){if(n)a.push(n);n=1;}else if(q.op==='lineTo')n++;}if(n)a.push(n);return a;});
   assert.ok(runs.some(n=>n>10)&&runs.every(n=>n>=2),'short dash subpaths');
   proof.continuousContours={paths:contours.length,longestPoints:Math.max(...runs)};
  }
 }
 if(s.mode==='deflection-tube'){
  const sign=Math.sign(s.uDeflectV),plates=[];
  for(const y of [-1,1]){
   const color=y===sign?['#38bdf8','#0369a1']:y===-sign?['#fbbf24','#92400e']:['#94a3b8','#64748b'];
   const plate=strokes.find(p=>color.includes(p.color)&&line(p,xy(-1,y),xy(1,y)));
   assert.ok(plate,'actual plate stroke/sign '+y);plates.push(plate);
  }
  assert.ok(strokes.some(p=>line(p,xy(-1.6,0),xy(2.7,0))),'actual axis endpoints missing');
  assert.ok(texts.some(x=>x.text.includes('− 极板'))&&texts.some(x=>x.text.includes('+ 极板')),'actual signed plate labels');
  proof.plates=plates;proof.plateWidth=2*ppm;proof.axis=[xy(-1.6,0),xy(2.7,0)];
 }else if(s.mode==='dipole-point-charges'){
  const plot=fills.flatMap(p=>p.points).find(p=>p.op==='roundRect'&&near(p.b.x-p.a.x,200)&&near(p.b.y-p.a.y,114));
  assert.ok(plot,'actual 200x114 profile graph frame not drawn');
  assert.ok(plot.a.x>=6&&plot.a.y>=6&&plot.b.x<=v.width-6&&plot.b.y<=v.height-6,'actual profile clipped '+JSON.stringify({plot,v}));
  const graphText=texts.filter(t=>t.a.x>=plot.a.x-1&&t.b.x<=plot.b.x+1&&t.a.y>=plot.a.y-1&&t.b.y<=plot.b.y+1);
  assert.ok(graphText.some(t=>t.text.includes('2.8')&&t.fontPx>=9.8),'actual readable axis text missing '+JSON.stringify(graphText));
  assert.ok(graphText.length>=5&&graphText.every(t=>t.fontPx>=9.8),'profile text too small or cropped '+JSON.stringify(graphText));
  for(const p of [xy(-1.2,0),xy(1.2,0),xy(s.px,s.py)]){
    assert.ok(p.x>=8&&p.x<=v.width-8&&p.y>=8&&p.y<=v.height-8,'primary physical point outside viewport '+JSON.stringify(p));
    assert.ok(p.x<plot.a.x-8||p.x>plot.b.x+8||p.y<plot.a.y-8||p.y>plot.b.y+8,'profile obscures physical point '+JSON.stringify({p,plot}));
  }
  proof.profile=plot;proof.profileText=graphText;
  for(const [x,q] of [[-1.2,s.q1MicroC],[1.2,s.q2MicroC]]){
    const colors=q>0?['#be123c','#fb7185']:['#0369a1','#38bdf8'];
    assert.ok(fills.some(p=>colors.includes(p.color)&&arc(p,x,0)),'actual source charge center/sign');
  }
 }else{
   for(const [x,y] of [[-1.4,-.9],[.2,1.1],[1.5,-.7]])assert.ok(fills.some(p=>['#0f172a','#e2e8f0'].includes(p.color)&&arc(p,x,y)),'actual three point position');
   if(s.constructionDefined===1)assert.ok(strokes.some(p=>line(p,xy(s.constructionStartX,s.constructionStartY),xy(s.constructionEndX,s.constructionEndY))),'actual equipotential construction mismatch');
   else assert.ok(texts.some(t=>t.text.includes('全平面等势')),'zero-field caption missing');
 }
 
 if(s.mode==='uniform-three-point'){
   const labels=f.texts.filter(t=>/^(?:[ABCD] ?\(|E = )/.test(t.text));
   const markers=[proof.particle,...[[-1.4,-.9],[.2,1.1],[1.5,-.7]].map(([x,y])=>({...xy(x,y),r:Math.max(3,ppm*.025)}))];
   if(s.constructionDefined===1)markers.push({...xy(s.constructionEndX,s.constructionEndY),r:3});
   const overlap=(g,p)=>Math.max(g.a.x,g.b.x)>p.x-p.r+1&&Math.min(g.a.x,g.b.x)<p.x+p.r-1&&Math.max(g.a.y,g.b.y)>p.y-p.r+1&&Math.min(g.a.y,g.b.y)<p.y+p.r-1;
   assert.equal(labels.filter(t=>/^[ABC]\(/.test(t.text)).length,3,'missing point captions');
   assert.ok(labels.some(t=>t.text.startsWith('E = ')),'missing field caption');
   for(const g of labels)for(const p of markers)assert.ok(!overlap(g,p),'caption overlaps physical marker '+JSON.stringify({g,p,s}));
   if(Math.hypot(s.Ex,s.Ey)>1e-8){
     const end=xy(1.1*s.Ex/Math.hypot(s.Ex,s.Ey),1.1*s.Ey/Math.hypot(s.Ex,s.Ey)),start=xy(0,0);
     const shaft=strokes.find(p=>line(p,start,end));assert.ok(shaft,'missing true field-vector shaft');
     const e=labels.find(t=>t.text.startsWith('E = '));assert.ok(e);
     const n=Math.ceil(Math.hypot(end.x-start.x,end.y-start.y)/2);
     for(let i=0;i<=n;i++){const p={x:start.x+(end.x-start.x)*i/n,y:start.y+(end.y-start.y)*i/n,r:1.5};assert.ok(!overlap(e,p),'field-vector shaft intersects caption '+JSON.stringify({e,p}));}
   }
   proof.uniformMarkerClearance={labels,markers};
 }

 return {proof,state:s,viewport:v};
}

const ids=['equal-same-sign-charges','uniform-three-point-trisection','uniform-reordered-potential','uniform-equal-potential','deflection-capacitor-tube','deflection-plate-contact','deflection-negative-charge','deflection-neutral'];
const sizes=[{width:1024,height:571},{width:1280,height:720},{width:390,height:844}],report={source,htmlSha256:hash(fs.readFileSync(html)),run:process.env.GITHUB_RUN_ID,rows:[],errors:[],external:[],status:'RUNNING'};
const browser=await launchBrowser();
const settle=page=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame)});
const read=page=>page.evaluate(()=>window.__e01Paint());
async function snapshot(page,row,tag){const name=row.width+'-'+row.theme+'-'+row.id+'-'+tag+'.png';row.images.push({name,sha256:hash(await page.screenshot({path:out+'/'+name,animations:'disabled'}))})}
try{
for(const viewport of sizes){
 const context=await browser.newContext({viewport,deviceScaleFactor:viewport.width===390?2:1,offline:true,locale:'zh-CN',serviceWorkers:'block'});
 await context.addInitScript(install);
 const page=await context.newPage();page.setDefaultTimeout(18000);
 page.on('pageerror',e=>report.errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url()))report.external.push(r.url())});
 try{
 await page.goto(pathToFileURL(html).href,{waitUntil:'domcontentloaded'});assert.equal(await page.evaluate(()=>navigator.onLine),false);
 const cv=page.getByTestId('sf-canvas'),toggle=page.getByTestId('sf-toggle-parameters'),panel=page.getByTestId('sf-parameter-panel'),plot=page.getByTestId('sf-uplot');
 for(const theme of ['chalkboard','projector']){
 if(theme==='projector'){await page.getByRole('button',{name:'黑板深蓝',exact:true}).click();await page.waitForFunction(()=>document.documentElement.dataset.theme==='projector');}
 for(const id of ids){
 const row={width:viewport.width,height:viewport.height,theme,id,status:'HOLD',images:[],errors:[]};report.rows.push(row);
 try{
 if(await toggle.getAttribute('aria-expanded')!=='true')await toggle.click();
 const btn=panel.locator('[data-preset-id="'+id+'"]');await btn.click();await settle(page);assert.equal(await btn.getAttribute('aria-pressed'),'true');
 if(viewport.width===390)await toggle.click();
 await cv.scrollIntoViewIfNeeded();await settle(page);
 const f=await read(page);assert.equal(f.s.t,0);row.initial=check(f);
 const rect=await cv.boundingBox(),{xy,ppm}=coords(f.v);
 assert.ok(rect.y>=-1&&rect.y+rect.height<=viewport.height+1,'canvas not fully visible '+JSON.stringify(rect));
 await snapshot(page,row,'initial');
 if(f.s.mode==='deflection-tube'){
  const corners=[xy(-1.6,0),xy(2.7,0),xy(-1,1),xy(1,-1)];
  assert.ok(corners.every(p=>p.x>=12&&p.x<=f.v.width-12&&p.y>=20&&p.y<=f.v.height-20),'apparatus out of canvas');
  const colors=[[56,189,248],[3,105,161],[251,191,36],[146,64,14]];
  const span=await cv.evaluate((c,{a,b,colors})=>{const r=c.getBoundingClientRect(),sx=c.width/r.width,sy=c.height/r.height,x=Math.max(0,Math.floor((a.x-4)*sx)),y=Math.max(0,Math.floor((a.y-2)*sy)),w=Math.min(c.width-x,Math.ceil((b.x-a.x+8)*sx)),h=Math.min(c.height-y,Math.ceil(4*sy)),p=c.getContext('2d').getImageData(x,y,w,h).data;let longest=0;for(let yy=0;yy<h;yy++){let run=0;for(let xx=0;xx<w;xx++){const i=(yy*w+xx)*4,hit=colors.some(q=>Math.abs(q[0]-p[i])<6&&Math.abs(q[1]-p[i+1])<6&&Math.abs(q[2]-p[i+2])<6);run=hit?run+1:0;longest=Math.max(longest,run)}}return longest/sx;},{a:xy(-1,1),b:xy(1,1),colors});
  row.plateWidth=span;assert.ok(span>=2*ppm-4&&span<=2*ppm+8&&span>=(viewport.width===390?135:180),'plate span '+span);
  const labels=f.texts.filter(x=>x.text.includes('极板'));assert.equal(labels.length,2);row.labelBounds=labels;
  for(const t of labels)assert.ok(t.a.x>=0&&t.b.x<=f.v.width&&t.a.y>=0&&t.b.y<=f.v.height,'plate label clipped');
 }
 await page.getByRole('button',{name:'单步',exact:true}).click();await page.waitForFunction(()=>window.__e01Paint?.()?.s.t>0);await settle(page);row.step=check(await read(page));
 await plot.scrollIntoViewIfNeeded();await settle(page);row.plot=await plot.evaluate(c=>({rect:c.getBoundingClientRect().toJSON(),scroll:c.closest('section').scrollTop,t:Number(c.dataset.lastSampleT),samples:Number(c.dataset.sampleCount)}));
 assert.ok(row.plot.rect.top>=-1&&row.plot.rect.bottom<=viewport.height+1&&row.plot.t>0&&row.plot.samples>=2,'scope not accessible '+JSON.stringify(row.plot));await snapshot(page,row,'scope');
 // Real layer checkbox and exact physical-state retention.
 if(await toggle.getAttribute('aria-expanded')!=='true')await toggle.click();
 const before=(await read(page)).s;const layer=page.getByTestId('sf-layer-particle');assert.ok(await layer.isChecked());await layer.uncheck();await settle(page);assert.deepEqual((await read(page)).s,before);
 const hidden=await read(page);assert.ok(!hidden.paths.some(p=>p.op==='fill'&&['#4ade80','#166534'].includes(p.color)&&p.points.some(a=>a.op==='arc'&&same(a,coords(hidden.v).xy(before.px,before.py)))),'particle still painted');
 await layer.check();await settle(page);assert.deepEqual((await read(page)).s,before);check(await read(page));

 if(f.s.mode!=='deflection-tube'&&!(f.s.mode==='uniform-three-point'&&f.s.Ex===0&&f.s.Ey===0)){
  const contour=page.getByTestId('sf-layer-equipotentials'),before=(await read(page)).s;
  assert.ok(await contour.isChecked(),'equipotential layer not initially enabled');
  await contour.uncheck();await settle(page);const hidden=await read(page);
  assert.deepEqual(hidden.s,before);assert.ok(!hidden.paths.some(p=>p.op==='stroke'&&p.dash.length===2&&p.dash[0]===5&&p.dash[1]===4),'equipotential still painted');
  await contour.check();await settle(page);assert.deepEqual((await read(page)).s,before);check(await read(page));row.contourHideRestore=true;
 }
 await page.getByRole('button',{name:'复位',exact:true}).click();await settle(page);assert.deepEqual((await read(page)).s,f.s);row.resetExactly=true;
 if(viewport.width===1280&&theme==='chalkboard'){
   const run=page.getByRole('button',{name:'运行',exact:true});await run.click();
   const hit=id==='deflection-plate-contact';await page.waitForFunction(hit=>{const s=window.__e01Paint?.()?.s;return hit?s?.terminal===1:s?.t>=.42},hit);
   const pause=page.getByRole('button',{name:'暂停',exact:true});if(await pause.isVisible())await pause.click();await settle(page);
   const late=await read(page);assert.ok(late.s.t>0);
   // Late particle position may legitimately leave the initial frame; keep
   // the same-frame physical data, not an invented camera constraint.
   assert.ok(Object.values(late.s).filter(v=>typeof v==='number').every(Number.isFinite));row.lateState=late.s;
   await cv.scrollIntoViewIfNeeded();await snapshot(page,row,'late');
   await page.getByRole('button',{name:'复位',exact:true}).click();await settle(page);assert.deepEqual((await read(page)).s,f.s);row.lateResetExactly=true;
 }
 row.status='PASS_SCOPED';
 }catch(e){row.errors.push(String(e.stack||e));await snapshot(page,row,'HOLD').catch(()=>{});}
 fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));
 }
 }
 }finally{await context.close()}
}
assert.equal(report.rows.length,48);assert.deepEqual(report.errors,[]);assert.deepEqual(report.external,[]);
assert.ok(report.rows.every(r=>r.status==='PASS_SCOPED'),JSON.stringify(report.rows.filter(r=>r.status!=='PASS_SCOPED').map(r=>({id:r.id,width:r.width,theme:r.theme,errors:r.errors}))));
report.status='PASS_SCOPED';
}finally{await browser.close();fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));fs.writeFileSync(out+'/SHA256SUMS',fs.readdirSync(out).filter(x=>x!=='SHA256SUMS').sort().map(x=>hash(fs.readFileSync(out+'/'+x))+'  '+x).join('\n')+'\n');}
