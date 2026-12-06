import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from './visual-audit.mjs';
const root='apps/web/dist',out='artifacts/c012-t03-e02',mode=process.argv[2],hash=b=>createHash('sha256').update(b).digest('hex');
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),build=JSON.parse(fs.readFileSync(root+'/t02-build-provenance.json'));
assert.equal(build.source,source);
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{const p=path.join(d,e.name);return e.isDirectory()?walk(p):e.name==='t02-build-provenance.json'?[]:[[path.relative(root,p),hash(fs.readFileSync(p))]];});
assert.equal(build.distSha256,hash(JSON.stringify(walk(root))));assert.equal(build.indexSha256,hash(fs.readFileSync(root+'/index.html')));
fs.mkdirSync(out,{recursive:true});
const ids=['open-switch-distance-invariant','closed-switch-const-u','millikan-oil-drop-balance','top-plate-grounded-potential','millikan-free-fall','millikan-rise-contact','capacitor-reversed-polarity','capacitor-reference-double-gap'];
function install(){
 const p=CanvasRenderingContext2D.prototype,F=new WeakMap(),P=new WeakMap(),active=c=>c.canvas.dataset.testid==='simulation-canvas';
 const wrap=(name,fn)=>{const old=p[name];p[name]=function(...a){if(active(this))fn(this,a);return Reflect.apply(old,this,a)}};
 const xy=(c,x,y)=>{const m=c.getTransform(),b=c.canvas.getBoundingClientRect();return {x:(m.a*x+m.c*y+m.e)*b.width/c.canvas.width,y:(m.b*x+m.d*y+m.f)*b.height/c.canvas.height}};
 const reset=(c,[x,y,w,h])=>{const m=c.getTransform();if(x===0&&y===0&&Math.abs(w*m.a-c.canvas.width)<3&&Math.abs(h*m.d-c.canvas.height)<3)F.set(c.canvas,{paths:[],texts:[]})};
 wrap('fillRect',reset);wrap('clearRect',reset);
 wrap('beginPath',c=>P.set(c,[]));
 wrap('roundRect',(c,[x,y,w,h])=>P.get(c)?.push({op:'roundRect',a:xy(c,x,y),b:xy(c,x+w,y+h)}));
 wrap('arc',(c,[x,y,r])=>{const a=xy(c,x,y),b=xy(c,x+r,y);P.get(c)?.push({op:'arc',...a,r:Math.hypot(b.x-a.x,b.y-a.y)})});
 for(const op of ['moveTo','lineTo'])wrap(op,(c,[x,y])=>P.get(c)?.push({op,...xy(c,x,y)}));
 for(const op of ['stroke','fill'])wrap(op,(c,args)=>{const f=F.get(c.canvas),q=P.get(c);if(f&&q?.length&&!args.length)f.paths.push({op,color:op==='stroke'?c.strokeStyle:c.fillStyle,points:q.slice()})});
 wrap('fillText',(c,[text,x,y])=>{const f=F.get(c.canvas);if(!f)return;const m=c.measureText(text),a=xy(c,x-m.actualBoundingBoxLeft,y-m.actualBoundingBoxAscent),b=xy(c,x+m.actualBoundingBoxRight,y+m.actualBoundingBoxDescent);f.texts.push({text:String(text),font:c.font,center:xy(c,x,y),left:a.x,top:a.y,right:b.x,bottom:b.y})});
 window.__capPaint=()=>{const c=document.querySelector('[data-testid=simulation-canvas]'),f=c&&F.get(c),s=JSON.parse(c?.dataset.capacitorRendered||'null'),v=JSON.parse(c?.dataset.capacitorView||'null');if(!f||!s||!v)return null;const b=c.getBoundingClientRect(),ids=['fullscreen-formula','fullscreen-title','fullscreen-controls','floating-scope-dock','right-control-panel','stage-tool-dock','story-hud'];return {s,v,...f,stage:{width:b.width,height:b.height,left:b.left,top:b.top},overlays:ids.flatMap(id=>{const e=document.querySelector('[data-testid='+id+']');if(!e||!e.getClientRects().length||getComputedStyle(e).visibility==='hidden')return [];const r=e.getBoundingClientRect();return r.width&&r.height?[{id,left:r.left-b.left,right:r.right-b.left,top:r.top-b.top,bottom:r.bottom-b.top}]:[]})}};
}
const overlap=(a,b,pad=0)=>a.left<b.right+pad&&a.right>b.left-pad&&a.top<b.bottom+pad&&a.bottom>b.top-pad;
const near=(a,b,t=1.2)=>Math.abs(a-b)<=t;
function check(f,portrait){
 const {s,v,paths,texts,stage,overlays}=f,ppm=.24*Math.min(v.width,v.height)*v.scale,xy=(x,y)=>({x:.45*v.width+v.offsetX+x*ppm,y:.5*v.height+v.offsetY-y*ppm});
 const h=.035*s.distanceMm,shift=3*(1-Math.max(.05,Math.min(1,s.areaRatioS))),a=xy(-1.5+shift,h),b=xy(1.5+shift,h),c=xy(-1.5,-h),d=xy(1.5,-h);
 const platePaths=paths.filter(p=>p.op==='stroke'&&p.points.length===1&&p.points[0].op==='roundRect').map(p=>({...p.points[0],color:p.color})).filter(p=>near(p.a.x,a.x)||near(p.a.x,c.x));
 const top=platePaths.find(p=>near(p.a.x,a.x)&&near(p.b.x,b.x)&&near(p.b.y,a.y)),bottom=platePaths.find(p=>near(p.a.x,c.x)&&near(p.b.x,d.x)&&near(p.a.y,c.y));
 assert.ok(top&&bottom,'actual electrode geometry does not agree with physical gap/area');
 const width=b.x-a.x;
 assert.ok(!portrait||width>=95,'phone electrode too small '+width);
 const byText=t=>texts.find(x=>x.text===t);
 const labels=['上板 φ='+s.phiTopV.toFixed(1)+' V','下板 φ='+s.phiBottomV.toFixed(1)+' V'+(s.groundMode==='none'?' · 中面零势':''),s.fieldEy===0?'Eᵧ=0':'Eᵧ='+s.fieldEy.toExponential(2)+' V/m','● P · '+s.phiPV.toFixed(1)+' V',s.voltageV.toFixed(0)+' V','静电计 · 指针示意',s.switchMode==='open-const-q'?'参考 Q 恒定':'电源 U 恒定'];
 for(const t of labels)assert.ok(byText(t),'actual physical label missing '+t);
 const marks=texts.filter(t=>t.text==='+'||t.text==='−'),upper=s.chargeNC>0?'+':'−';
 if(s.chargeNC!==0){const up=marks.filter(t=>t.text===upper),down=marks.filter(t=>t.text!==upper);assert.ok(up.length>=2&&down.length>=2);
  assert.ok(Math.max(...up.map(t=>t.bottom))<Math.min(...down.map(t=>t.top)),'polarity order');
  if(portrait){assert.ok(up.every(t=>t.bottom<=top.a.y+1)&&down.every(t=>t.top>=bottom.b.y-1),'polarity ink crosses actual electrode');}
 }else assert.equal(marks.length,0);
 const meter=paths.find(p=>p.op==='fill'&&['#0b172b','#f8fafc'].includes(p.color)&&p.points.length===1&&p.points[0].op==='arc')?.points[0];
 assert.ok(meter,'actual meter circle');const needle=paths.find(p=>p.op==='stroke'&&p.points.length===2&&['#fb7185','#be123c'].includes(p.color)&&near(p.points[0].x,meter.x)&&near(p.points[0].y,meter.y));
 assert.ok(needle,'actual gauge needle');const angle=(s.electrometerAngleDeg-90)*Math.PI/180;
 assert.ok(near(needle.points[1].x,meter.x+.72*meter.r*Math.cos(angle))&&near(needle.points[1].y,meter.y+.72*meter.r*Math.sin(angle)),'meter physical needle');
 if(portrait)assert.ok(meter.y-meter.r>bottom.b.y+25,'gauge did not move below plates');
 const probe=paths.find(p=>p.op==='fill'&&['#fb7185','#be123c'].includes(p.color)&&p.points.length===1&&p.points[0].op==='arc')?.points[0];
 if(s.voltageV!==0){const f=(s.phiPV-s.phiBottomV)/s.voltageV,p=xy(-1.5+shift+.25*(3-shift),-h+2*h*f);assert.ok(probe&&near(probe.x,p.x)&&near(probe.y,p.y),'actual probe physical position')}
 if(s.oilDropEnabled){const q=xy(-1.5+shift+.65*(3-shift),-h+.07*s.dropHeightMm);assert.ok(paths.some(p=>p.op==='fill'&&['#fbbf24','#92400e'].includes(p.color)&&p.points.some(p=>p.op==='arc'&&near(p.x,q.x)&&near(p.y,q.y))),'actual droplet position')}
 const relevant=texts.filter(t=>labels.includes(t.text)||t.text==='+'||t.text==='−'||/^(正对 |d=|● 油滴)/.test(t.text));
 const issues=[];
 for(const t of relevant){if(t.left< -1||t.right>stage.width+1||t.top< -1||t.bottom>stage.height+1)issues.push({type:'clipped',t});for(const o of overlays)if(overlap(t,o,-1))issues.push({type:'host',t,o});}
 for(let i=0;i<relevant.length;i++)for(let j=i+1;j<relevant.length;j++)if(overlap(relevant[i],relevant[j],-1))issues.push({type:'glyph-overlap',a:relevant[i],b:relevant[j]});
 if(portrait){assert.ok(v.safe&&v.safe.right-v.safe.left>=220&&v.safe.bottom-v.safe.top>=160,'invalid portrait fit lane');for(const p of v.boxes){if(p.left<v.safe.left-2||p.right>v.safe.right+2||p.top<v.safe.top-2||p.bottom>v.safe.bottom+2)issues.push({type:'layout-outside-lane',p,safe:v.safe});}}
 return {width,top,bottom,meter,needle,marks,issues,state:s,view:v,overlays,relevant};
}
const rows=[],errors=[],external=[],{server,origin}=await startDistServer();let browser;
try{
 browser=await launchBrowser();
 const cfg=mode==='phone'?{width:390,height:844}:{width:3840,height:2160};
 for(const preset of ids){
 const row={preset,status:'HOLD',captures:[],drags:[],errors:[]};rows.push(row);
 const context=await browser.newContext({viewport:cfg,deviceScaleFactor:mode==='phone'?2:1,locale:'zh-CN',serviceWorkers:'block'});
 const page=await context.newPage();page.setDefaultTimeout(12000);
 page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))external.push(r.url())});
 await page.addInitScript(install);
 const cv=page.getByTestId('simulation-canvas'),settle=()=>page.evaluate(async()=>{await document.fonts.ready;for(let i=0;i<4;i++)await new Promise(requestAnimationFrame)});
 const read=()=>page.evaluate(()=>window.__capPaint());
 const capture=async tag=>{await settle();const f=await read(),file=preset+'-'+tag+'.png';const sha256=hash(await page.screenshot({path:out+'/'+file}));let proof;try{proof=check(f,mode==='phone')}catch(e){row.captures.push({file,sha256,tag,raw:f});throw e}row.captures.push({file,sha256,tag,proof});assert.deepEqual(proof.issues,[],'actual glyph/host/lane issues');return f};
 try{
  await page.goto(origin+'/PhysForge/?model=em-capacitor-millikan',{waitUntil:'networkidle'});
  await page.waitForFunction(()=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId==='em-capacitor-millikan');
  if(!await page.getByTestId('preset-select').count())await page.getByTestId('rail-btn-parameters').click();
  await selectPreset(page,preset,true);await settle();const initial=(await read()).s;
  if(await page.getByTestId('btn-close-parameter-panel').isVisible())await page.getByTestId('btn-close-parameter-panel').click();
  for(const theme of ['chalkboard','projector']){
   if(await page.locator('html').getAttribute('data-theme')!==theme){await page.getByTestId('btn-tools-menu').click();await page.getByTestId('btn-theme').click();if(await page.getByTestId('tools-menu').isVisible())await page.getByTestId('btn-tools-menu').click();}
   await capture(theme+'-studio');
   await page.getByTestId('btn-fullscreen-speech').click();await page.getByTestId('fullscreen-controls').waitFor();
   if(mode==='phone')assert.equal(await page.getByTestId('fullscreen-formula').getAttribute('data-layout'),'docked');
   await capture(theme+'-classroom');assert.deepEqual((await read()).s,initial);
   await page.getByTestId('btn-exit-fullscreen-speech').click();await settle();assert.deepEqual((await read()).s,initial);
  }
  if(mode==='phone'){
    for(const value of [initial.distanceMm===16?24:16,initial.distanceMm]){
      const f=await read(),{s,v}=f,ppm=.24*Math.min(v.width,v.height)*v.scale,rect=await cv.boundingBox(),x=.45*v.width+v.offsetX+(1.3+3*(1-s.areaRatioS))*ppm,y=d=>.5*v.height+v.offsetY-.035*d*ppm;
      await page.mouse.move(rect.x+x,rect.y+y(s.distanceMm));await page.waitForFunction(()=>document.querySelector('[data-testid=simulation-canvas]')?.style.cursor==='pointer');
      await page.mouse.down();await page.mouse.move(rect.x+x,rect.y+y(value));await page.mouse.up();await page.mouse.move(1,1);
      await page.waitForFunction(v=>window.__capPaint?.()?.s.distanceMm===v,value);
      const after=await capture('drag-'+value);assert.equal(after.s.t,0);row.drags.push({from:s.distanceMm,to:value});
    }
    assert.deepEqual((await read()).s,initial,'distance drag roundtrip');
  }
  row.status='PASS_SCOPED';
 }catch(e){row.errors.push(String(e.stack||e));try{const file=preset+'-HOLD.png';row.captures.push({file,sha256:hash(await page.screenshot({path:out+'/'+file}))})}catch{}}
 finally{await context.close();fs.writeFileSync(out+'/report.json',JSON.stringify({source,build,mode,rows,errors,external},null,2))}
 }
 assert.equal(rows.length,8);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.ok(rows.every(r=>r.status==='PASS_SCOPED'),JSON.stringify(rows.filter(r=>r.status!=='PASS_SCOPED').map(r=>({preset:r.preset,errors:r.errors}))));
}finally{await browser?.close();await new Promise(r=>server.close(r))}
