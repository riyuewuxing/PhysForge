import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from './visual-audit.mjs';
const root='apps/web/dist',out='artifacts/c013-t03-e02-regression-'+process.argv[2],mode=process.argv[2],hash=b=>createHash('sha256').update(b).digest('hex');
const git=a=>execFileSync('git',a,{encoding:'utf8'}).trim();const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),build=JSON.parse(fs.readFileSync(root+'/t02-build-provenance.json'));
assert.equal(build.source,'e8d263462f1a0d53968bdf4478dd15d9f439b492');assert.equal(git(['merge-base',build.source,source]),build.source);assert.ok(git(['diff','--name-only',build.source,source]).split('\n').filter(Boolean).every(p=>p==='scripts/v4-c013-t03-e02-story-regression.mjs'||p==='.github/workflows/v4-c013-t03-e02-story-regression.yml'));assert.equal(source,process.env.GITHUB_SHA);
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
function check(f,portrait,requireSafe=true){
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
 if(portrait&&requireSafe){assert.ok(v.safe&&v.safe.right-v.safe.left>=220&&v.safe.bottom-v.safe.top>=160,'invalid portrait fit lane');for(const p of v.boxes){if(p.left<v.safe.left-2||p.right>v.safe.right+2||p.top<v.safe.top-2||p.bottom>v.safe.bottom+2)issues.push({type:'layout-outside-lane',p,safe:v.safe});}}
 return {width,top,bottom,meter,needle,marks,issues,state:s,view:v,overlays,relevant};
}

const report={source,build,mode,rows:[],errors:[],external:[],status:'RUNNING'},site=await startDistServer(),browser=await launchBrowser();
const settle=page=>page.evaluate(async()=>{await document.fonts.ready;for(let i=0;i<4;i++)await new Promise(requestAnimationFrame)});
const read=page=>page.evaluate(()=>window.__capPaint());
const sizes=mode==='story-compact'?[{width:1024,height:571},{width:1280,height:720}]:mode==='story-large'?[{width:2560,height:1440},{width:3840,height:2160}]:mode==='compact'?[{width:1024,height:571},{width:1280,height:720}]:mode==='desktop'?[{width:1920,height:1080},{width:2560,height:1440}]:[mode==='story-phone'?{width:390,height:844}:{width:1920,height:1080}];
async function setTheme(page,theme){if(await page.locator('html').getAttribute('data-theme')!==theme){await page.getByTestId('btn-tools-menu').click();await page.getByTestId('btn-theme').click();await page.waitForFunction(t=>document.documentElement.dataset.theme===t,theme);if(await page.getByTestId('tools-menu').isVisible())await page.getByTestId('btn-tools-menu').click();}}
async function hidePanel(page){if(await page.getByTestId('btn-close-parameter-panel').isVisible())await page.getByTestId('btn-close-parameter-panel').click();await settle(page);}
async function open(page){await page.goto(site.origin+'/PhysForge/?model=em-capacitor-millikan',{waitUntil:'networkidle'});await page.waitForFunction(()=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId==='em-capacitor-millikan');if(!await page.getByTestId('preset-select').count())await page.getByTestId('rail-btn-parameters').click();}
async function capture(page,row,tag,cfg,story=false){
 await settle(page);const f=await read(page),file=row.width+'-'+row.preset+'-'+tag+'.png';
 row.images.push({file,sha256:hash(await page.screenshot({path:out+'/'+file,animations:'disabled'}))});
 const proof=check(f,cfg.width===390,true);if(story){assert.equal(f.v.stockStory,true,'generated beat did not own fit');assert.equal(f.v.automatic,true);}
 // Check actual plate stroke and meter circle, not just the Canvas outer box.
 const actual=[...['top','bottom'].map(k=>({id:k,left:proof[k].a.x-2,right:proof[k].b.x+2,top:proof[k].a.y-2,bottom:proof[k].b.y+2})),{id:'meter',left:proof.meter.x-proof.meter.r-2,right:proof.meter.x+proof.meter.r+2,top:proof.meter.y-proof.meter.r-2,bottom:proof.meter.y+proof.meter.r+2}];
 for(const a of actual){if(a.left< -1||a.right>f.stage.width+1||a.top< -1||a.bottom>f.stage.height+1)proof.issues.push({type:'actual-geometry-clipped',a});for(const o of f.overlays)if(overlap(a,o,-1))proof.issues.push({type:'actual-geometry-host',a,o});}
 row.checks.push({tag,proof,actual});
 assert.deepEqual(proof.issues,[],'actual glyph or apparatus overlap');
 return f;
}
async function contextCase(cfg,row,task){
 const c=await browser.newContext({viewport:cfg,deviceScaleFactor:cfg.width===390?2:1,locale:'zh-CN',serviceWorkers:'block'});
 await c.addInitScript(install);const page=await c.newPage();page.setDefaultTimeout(18000);
 page.on('pageerror',e=>report.errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(site.origin+'/'))report.external.push(r.url())});
 try{await task(page);row.status='PASS_SCOPED';}catch(e){row.errors.push(String(e.stack||e));const file=row.width+'-'+row.preset+'-HOLD.png';row.images.push({file,sha256:hash(await page.screenshot({path:out+'/'+file}))})}
 finally{await c.close();fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));}
}
try{
 for(const cfg of sizes){
 if(!mode.startsWith('story')){
  for(const preset of ids){
   const row={width:cfg.width,height:cfg.height,preset,status:'HOLD',checks:[],images:[],errors:[]};report.rows.push(row);
   await contextCase(cfg,row,async page=>{
    await open(page);await selectPreset(page,preset,true);await settle(page);const initial=(await read(page)).s;await hidePanel(page);
    for(const theme of ['chalkboard','projector']){
     await setTheme(page,theme);const a=await capture(page,row,theme+'-workbench',cfg);assert.deepEqual(a.s,initial);
     await page.getByTestId('btn-fullscreen-speech').click();await page.getByTestId('fullscreen-controls').waitFor();const b=await capture(page,row,theme+'-classroom',cfg);assert.deepEqual(b.s,initial);
     await page.getByTestId('btn-exit-fullscreen-speech').click();await settle(page);assert.deepEqual((await read(page)).s,initial);
    }
   });
  }
 }else{
  const row={width:cfg.width,height:cfg.height,preset:'stock-deck',status:'HOLD',checks:[],images:[],errors:[]};report.rows.push(row);
  await contextCase(cfg,row,async page=>{
   await open(page);const menu=page.getByTestId('preset-select'),options=await menu.locator('option').evaluateAll(es=>es.filter(e=>e.value).map(e=>({id:e.value,title:e.textContent.trim()})));
   assert.equal(options.length,8);assert.ok(ids.every(id=>options.some(o=>o.id===id)));
   const expected={};for(const option of options){await selectPreset(page,option.id,true);await settle(page);expected[option.id]=(await read(page)).s;}
   row.inventory=options;await hidePanel(page);
   for(const theme of ['chalkboard','projector']){
    await setTheme(page,theme);await page.getByTestId('btn-fullscreen-speech').click();await page.getByTestId('btn-toggle-story').click();
   const hud=page.getByTestId('story-hud'),beats=hud.getByRole('button',{name:/第 \d+ 镜：/});
   await page.getByTestId('story-progress').waitFor({state:'visible'});await beats.first().waitFor({state:'visible'});assert.equal(await beats.count(),8);
   // Keep a per-beat failure record and continue independent scenes instead of
   // letting one visual HOLD mask all remaining stock beats.
    for(let i=0;i<options.length;i++){
     const option=options[i];await beats.nth(i).click();await page.waitForFunction(({i,s})=>document.querySelector('[data-testid=story-progress]')?.textContent===(i+1)+'/8'&&JSON.stringify(window.__capPaint?.()?.s)===JSON.stringify(s),{i,s:expected[option.id]});
     await settle(page);assert.deepEqual((await read(page)).s,expected[option.id]);assert.ok((await page.getByTestId('story-caption').textContent())?.trim());
     try{await capture(page,row,theme+'-beat-'+i+'-'+option.id,cfg,true)}catch(e){row.errors.push(option.id+' '+theme+' '+String(e.message))}
    }
   // Finish automatic coverage in both themes before manually taking ownership.
   if(theme==='projector'){
   // An actual manual wheel in the sixth-new-beat range must revoke fit ownership.
   const before=await read(page),box=await page.getByTestId('simulation-canvas').boundingBox();
   await page.mouse.move(box.x+box.width*.34,box.y+box.height*.52);await page.mouse.wheel(0,95);await settle(page);
   const manual=await read(page);assert.equal(manual.v.stockStory,false);assert.equal(manual.v.automatic,false);assert.notEqual(manual.v.scale,before.v.scale);assert.deepEqual(manual.s,before.s);
   const manualFile=row.width+'-'+theme+'-manual-last-beat.png';row.images.push({file:manualFile,sha256:hash(await page.screenshot({path:out+'/'+manualFile}))});
   await beats.first().click();await page.waitForFunction(s=>JSON.stringify(window.__capPaint?.()?.s)===JSON.stringify(s),expected[options[0].id]);await settle(page);
   const neighbor=await read(page);assert.equal(neighbor.v.stockStory,false);assert.equal(neighbor.v.automatic,false);
   (row.manual??=[]).push({theme,before:before.v,manual:manual.v,neighbor:neighbor.v,samePhysicalState:true});
   }else{await beats.first().click();await page.waitForFunction(s=>JSON.stringify(window.__capPaint?.()?.s)===JSON.stringify(s),expected[options[0].id]);await settle(page);assert.equal((await read(page)).v.stockStory,true);}

   await page.getByTestId('btn-toggle-story').click();await hud.waitFor({state:'hidden'});await page.getByTestId('btn-exit-fullscreen-speech').click();row.returned=true;await settle(page);
   }
   assert.deepEqual(row.errors,[],'one or more actual Story visuals held');
  });
 }
 }
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.external,[]);
 assert.equal(report.rows.length,mode.startsWith('story')?sizes.length:16);
 assert.ok(report.rows.every(r=>r.status==='PASS_SCOPED'),JSON.stringify(report.rows.filter(r=>r.status!=='PASS_SCOPED').map(r=>({preset:r.preset,width:r.width,errors:r.errors}))));
 report.status='PASS_SCOPED';
}finally{await browser.close();await new Promise(r=>site.server.close(r));fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));}
