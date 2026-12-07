import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from '../../../scripts/visual-audit.mjs';
import {auditC01Frame} from './c01-oracle.mjs';
const sizes={phone:[390,844],compact:[1024,571],hd:[1280,720],fhd:[1920,1080],qhd:[2560,1440],uhd:[3840,2160]};
const group=process.argv[2],mode=process.argv[3]??'phone',native=mode==='native';
assert.equal(group,'s02','S02 only');
assert.ok(Object.hasOwn(sizes,mode),'unsupported risk size');
assert.ok(group!=='c01'||mode!=='phone','C01 authored beats use the independent Story audit');
const stockOnly=process.argv[4]==='--stock-only';
const targetId=stockOnly?undefined:process.argv[4];
assert.ok(!targetId||targetId==='flowmeter-open-circuit','sensor risk group or targeted flowmeter only');
const out='artifacts/recovery-chat02-t2-'+(stockOnly?'stock-risk-':'sensor-risk-')+mode;
const groups={
 c01:['builder-composite-em-field','circle-magnetic-focusing','halfspace-rotating-circles','circle-scaling-circles','crossed-eb-cycloid','misconception-lorentz-work'],
 r02:['comp-chaos-normal-coriolis','chaos-double-pendulum','coupled-normal-modes-beat','coriolis-rotating-disk'],
 r03:['comp-relativity-quantum-tunneling','tdse-sub-barrier-tunneling','tdse-double-barrier-resonance','minkowski-lorentz-twins'],
 s02:['stse-em-devices-suite',...(stockOnly?['cyclotron-classic-vs-rel','velocity-selector-spectrometer','cyclotron-gap-classroom']:[]),'hall-electron-vs-hole','mhd-peak-power','flowmeter-open-circuit'],
};
const deviceStory={
 'cyclotron-classic-vs-rel':['s02-particle-devices',4,'相对论失谐对照'],
 'hall-electron-vs-hole':['s02-field-sensors',1,'电子与空穴对照'],
 'mhd-peak-power':['s02-field-sensors',3,'负载匹配'],
 'velocity-selector-spectrometer':['s02-particle-devices',1,'质谱仪：同速不同荷质比'],
 'cyclotron-gap-classroom':['s02-particle-devices',3,'回旋加速器的能量上限'],
 'flowmeter-open-circuit':['s02-field-sensors',4,'电磁流量计'],
};
const hash=b=>createHash('sha256').update(b).digest('hex'),source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),root='apps/web/dist',build=JSON.parse(fs.readFileSync(root+'/t02-build-provenance.json'));
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{const p=path.join(d,e.name);return e.isDirectory()?walk(p):e.name==='t02-build-provenance.json'?[]:[[path.relative(root,p),hash(fs.readFileSync(p))]];});
assert.equal(build.source,source);assert.equal(build.distSha256,hash(JSON.stringify(walk(root))));assert.equal(build.indexSha256,hash(fs.readFileSync(root+'/index.html')));
fs.mkdirSync(out,{recursive:true});
const report={source,build,mode,group,stockOnly,rows:[],errors:[],external:[],status:'RUNNING'};
assert.equal(source,process.env.GITHUB_SHA);
assert.equal(fs.existsSync('simulations/stse-em-launch-regen-brake'),false);
const stockDevice={'cyclotron-classic-vs-rel':'cyclotron','cyclotron-gap-classroom':'cyclotron','velocity-selector-spectrometer':'velocity-selector','hall-electron-vs-hole':'hall-sensor','mhd-peak-power':'mhd-generator','flowmeter-open-circuit':'em-flowmeter'};
const {server,origin}=await startDistServer(),browser=await launchBrowser();
const save=()=>fs.writeFileSync(out+'/report.json',JSON.stringify(report));
const settle=page=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
function probe(){
 const proto=CanvasRenderingContext2D.prototype,frames=new WeakMap(),arcs=new WeakMap(),rects=new WeakMap(),fill=proto.fillRect,txt=proto.fillText,arc=proto.arc,rect=proto.rect;
 proto.fillRect=function(x,y,w,h,...a){const c=this.canvas,m=this.getTransform();if(c.dataset.testid==='simulation-canvas'&&x===0&&y===0&&Math.abs(w*m.a-c.width)<3&&Math.abs(h*m.d-c.height)<3){frames.set(c,[]);arcs.set(c,[]);rects.set(c,[]);}return fill.call(this,x,y,w,h,...a)};
 proto.arc=function(x,y,r,...args){const c=this.canvas,rows=arcs.get(c),m=this.getTransform();if(rows){const b=c.getBoundingClientRect();rows.push({x:(m.a*x+m.c*y+m.e)*b.width/c.width,y:(m.b*x+m.d*y+m.f)*b.height/c.height,r:r*Math.hypot(m.a,m.b)*b.width/c.width,color:String(this.fillStyle)});}return arc.call(this,x,y,r,...args);};
 proto.rect=function(x,y,w,h,...args){
   const c=this.canvas,rows=rects.get(c),m=this.getTransform();
   if(rows){const b=c.getBoundingClientRect(),scaleX=b.width/c.width,scaleY=b.height/c.height,pts=[[x,y],[x+w,y],[x,y+h],[x+w,y+h]].map(([x,y])=>[(m.a*x+m.c*y+m.e)*scaleX,(m.b*x+m.d*y+m.f)*scaleY]);
   rows.push({left:Math.min(...pts.map(p=>p[0])),right:Math.max(...pts.map(p=>p[0])),top:Math.min(...pts.map(p=>p[1])),bottom:Math.max(...pts.map(p=>p[1])),stroke:String(this.strokeStyle),lineWidth:this.lineWidth*Math.hypot(m.c,m.d)*scaleY});}
   return rect.call(this,x,y,w,h,...args);
 };
 proto.fillText=function(t,x,y,...a){const c=this.canvas,p=frames.get(c),m=this.getTransform();if(p){const b=c.getBoundingClientRect(),q=this.measureText(t),s=Number.isFinite(a[0])?Math.min(1,a[0]/Math.max(q.width,1e-9)):1,map=(x,y)=>[(m.a*x+m.c*y+m.e)*b.width/c.width,(m.b*x+m.d*y+m.f)*b.height/c.height];const l=map(x-q.actualBoundingBoxLeft*s,y-q.actualBoundingBoxAscent),r=map(x+q.actualBoundingBoxRight*s,y+q.actualBoundingBoxDescent);p.push({text:String(t),font:this.font,left:l[0],top:l[1],right:r[0],bottom:r[1]});}return txt.call(this,t,x,y,...a)};
 window.__restFrame=()=>{
  const visible=selector=>[...document.querySelectorAll(selector)].find(node=>{
    const rect=node.getBoundingClientRect();return rect.width>0&&rect.height>0&&getComputedStyle(node).visibility==='visible';
  });
  const c=visible('[data-testid=simulation-canvas]'),s=visible('[data-testid=three-stage-container]'),e=s??c;
  if(!e)return null;
  const data={...e.dataset},raw=Object.entries(data).filter(([k])=>/Rendered$|^b1Render|^b1Time|^b1Viewport|^device|^cyclotron|^s02SpatialBounds/.test(k));
  const r=e.getBoundingClientRect(),masks=['fullscreen-title','fullscreen-formula','fullscreen-controls','story-hud','stage-tool-dock','right-control-panel','floating-scope-dock'].flatMap(id=>{const x=document.querySelector('[data-testid='+id+']');if(!x||!x.getClientRects().length)return [];const q=x.getBoundingClientRect();return [{id,left:q.left-r.left,right:q.right-r.left,top:q.top-r.top,bottom:q.bottom-r.top}];});
  const formula=[...document.querySelectorAll('[data-testid="formula-card"] .katex-display,[data-testid="fullscreen-formula"] .katex-display')].filter(x=>x.getClientRects().length).map(x=>({width:x.clientWidth,scrollWidth:x.scrollWidth,text:x.textContent}));
  const spatial=e===s&&data.cyclotronStatus!==undefined?{
    time:Number(data.cyclotronTime),gaps:Number(data.cyclotronGaps),energy:Number(data.cyclotronEnergy),
    status:data.cyclotronStatus,fit:JSON.parse(data.s02SpatialBounds||'null'),
    readout:e.querySelector('[data-testid=s02-spatial-readout]')?.textContent??'',
    canvas:[...e.querySelectorAll('canvas')].some(c=>c.width>0&&c.height>0)
  }:null;
  return {raw,spatial,stage:e.dataset.testid,width:r.width,height:r.height,texts:frames.get(c)||[],arcs:arcs.get(c)||[],rects:rects.get(c)||[],masks,formula};
 };
}
const overlap=(a,b)=>a.left<b.right-1&&a.right>b.left+1&&a.top<b.bottom-1&&a.bottom>b.top+1;
async function snap(page,row,tag){
 if(tag!=='HOLD')await page.waitForFunction(()=>{const frame=window.__restFrame();return frame?.width>0&&frame?.height>0&&frame.raw.length>0&&(!frame.spatial||frame.spatial.canvas&&frame.spatial.fit?.bounds&&!frame.spatial.fit.animating);},null,{timeout:8000});
 await settle(page);const frame=await page.evaluate(()=>window.__restFrame());
 if(tag==='projector-story'&&row.id==='cyclotron-gap-classroom'){
   const colors=await page.evaluate(()=>{
     const fg=e=>getComputedStyle(e).color;
     const bg=e=>getComputedStyle(e).backgroundColor;
     const title=document.querySelector('[data-testid=fullscreen-title]');
     const select=document.querySelector('[data-testid=story-deck-select]');
     const effectiveBg=e=>{for(let n=e;n;n=n.parentElement){
       const col=bg(n);if(col!=='transparent'&&col!=='rgba(0, 0, 0, 0)'&&!col.startsWith('rgba('))return col;
     }return bg(document.body);};
     const l=x=>{const rgb=x.match(/[\d.]+/g).slice(0,3).map(Number).map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);return .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2];};
     const contrast=(a,b)=>{const v=[l(a),l(b)].sort((x,y)=>x-y);return (v[1]+.05)/(v[0]+.05);};
     return [title.children[0],title.children[1],select].map((el,i)=>{
       const a=fg(el),b=effectiveBg(el);return {key:['title','caption','deck-select'][i],foreground:a,background:b,ratio:contrast(a,b)};
     });
   });
   row.projectorContrast=colors;save();
   for(const v of colors)assert.ok(v.ratio>=4.5,'projector contrast below 4.5:1 for '+v.key+' '+JSON.stringify(v));
 }

 if(tag==='HOLD'&&!(frame?.width>0&&frame?.height>0)){
  const name=row.id+'--unavailable-stage.png',buf=await page.screenshot({path:path.join(out,name)});
  row.files.push({name,sha256:hash(buf)});
  row.stageUnavailable=await page.evaluate(()=>[...document.querySelectorAll('[data-testid=simulation-canvas],[data-testid=three-stage-container],[data-testid=story-hud]')].map(e=>({id:e.dataset.testid,rect:e.getBoundingClientRect().toJSON(),visibility:getComputedStyle(e).visibility,dataset:{...e.dataset}})));
  save();return;
 }
 assert.ok(frame?.width>0&&frame?.height>0);
 const name=row.id+'--'+tag+'.png',buf=await page.screenshot({path:path.join(out,name),animations:'disabled'});
 const issues=[];let physical=null;
 if(stockOnly&&tag!=='HOLD'){
   assert.equal(frame.stage,'simulation-canvas','stock flat scene must use Canvas');
   const d=JSON.parse(frame.raw.find(([k])=>k==='deviceRendered')?.[1]??'null');
   assert.ok(d,'stock rendered device missing');assert.equal(d.device,stockDevice[row.id]);assert.equal(d.demoTime??d.t,0,'stock state must be paused at zero');
   if(row.id==='hall-electron-vs-hole')assert.ok(d.hallVoltageMv<0&&Math.abs(d.hallVoltageMv+14.979621778705832)<1e-8,'expected stock electron sign and magnitude');
   if(row.id==='mhd-peak-power')assert.ok(Math.abs(d.mhdOutputWatt-288000)<1e-6,'expected stock matched load power');
   if(row.id==='flowmeter-open-circuit')assert.ok(Math.abs(d.flowVoltageMv-20000)<1e-8&&Math.abs(d.flowRateM3ps-Math.PI)<1e-9,'expected stock open circuit');
   if(row.id==='velocity-selector-spectrometer')assert.ok(Math.abs(d.selectedSpeed-200000)<1e-6,'expected stock selected speed');
   if(row.id.startsWith('cyclotron-'))assert.equal(d.cyclotronGapCount,1,'expected initial gap kick');
   const signature=JSON.stringify(d);if(row.stockSignature)assert.equal(signature,row.stockSignature,'same preset changed across view or theme');else row.stockSignature=signature;
   physical={device:d.device,stockTime:d.demoTime??d.t,stockSignatureSha256:hash(signature)};
 }if(group==='c01'&&mode==='uhd'&&tag.includes('classroom-late')){try{physical=auditC01Frame(row.id,frame);}catch(e){issues.push({type:'independent-physical-anchor',error:String(e.stack??e)});}}if(!frame.raw.length)issues.push({type:'same-frame-observation-missing'});
 for(const t of frame.texts){if(t.right-t.left<1||t.bottom-t.top<1)continue;if(t.left< -1||t.right>frame.width+1||t.top< -1||t.bottom>frame.height+1)issues.push({type:'glyph-clip',t});for(const m of frame.masks)if(overlap(t,m))issues.push({type:'glyph-mask',t,mask:m.id});}
 if(row.id==='flowmeter-open-circuit'&&frame.stage==='simulation-canvas'){
   const lower=frame.rects.filter(r=>['#b45309','#d97706'].includes(r.stroke)).sort((a,b)=>b.bottom-a.bottom)[0];
   const polarity=frame.texts.find(t=>t.text.startsWith('下 '));
   if(!lower||!polarity)issues.push({type:'flowmeter-electrode-or-polarity-missing'});
   else if(polarity.top<lower.bottom+lower.lineWidth/2+1)issues.push({type:'flowmeter-lower-electrode-polarity-clearance',lower,polarity});
 }
 for(const f of frame.formula)if(f.width>0&&f.scrollWidth>f.width+2)issues.push({type:'formula-overflow',f});
 for(let i=0;i<frame.texts.length;i++)for(let j=i+1;j<frame.texts.length;j++){const a=frame.texts[i],b=frame.texts[j];if(a.right-a.left>1&&b.right-b.left>1&&a.bottom-a.top>1&&b.bottom-b.top>1&&overlap(a,b))issues.push({type:'actual-glyph-pair',a,b});}
 if(group==='s02'&&row.id==='cyclotron-gap-classroom'&&tag.includes('story')){
  const d=frame.spatial;
  assert.ok(frame.stage==='three-stage-container'&&d?.canvas&&d.fit?.bounds,'authored 3D beat did not provide a rendered apparatus');
  assert.ok(Number.isFinite(d.time)&&d.time>=0&&Number.isInteger(d.gaps)&&d.gaps>=0&&Number.isFinite(d.energy)&&d.energy>=0,'invalid 3D readout');
  assert.ok(d.readout.includes('过缝')&&d.readout.includes('t='),'visible spatial readout missing');
 }
 if(mode==='uhd'&&tag.includes('classroom')){
   assert.ok(frame.width>=3000&&frame.height>=1500,'4K presentation canvas is unexpectedly small');
   if(group==='c01'){
     const entries=frame.texts.filter(t=>t.text.includes('出纸面')||t.text.includes('入纸面')||/^t=/.test(t.text));
     assert.equal(entries.length,2,'field convention and state HUD missing');
     for(const t of entries)assert.ok(t.bottom-t.top>=20,'4K physical HUD under 20 px: '+JSON.stringify(t));
   }
 }
 if(mode==='phone'&&(tag.includes('classroom')||tag.includes('story'))){const layout=await page.getByTestId('fullscreen-formula').getAttribute('data-layout');const expectedLayout=group==='s02'&&tag.includes('classroom')?'overlay':'docked';assert.equal(layout,expectedLayout);assert.ok(frame.width>=350,'portrait stage width '+frame.width);}
 row.captures.push({name,sha256:hash(buf),frame,issues,physical});save();
}
async function theme(page,t){if(await page.locator('html').getAttribute('data-theme')!==t){await page.getByTestId('btn-tools-menu').click();await page.getByTestId('btn-theme').click();await page.waitForFunction(t=>document.documentElement.dataset.theme===t,t);if(await page.getByTestId('tools-menu').isVisible())await page.getByTestId('btn-tools-menu').click();}await settle(page);}
async function open(page,model,id){await page.goto(origin+'/PhysForge/?model='+model+'&preset='+id,{waitUntil:'networkidle'});await page.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);if(!await page.getByTestId('preset-select').count())await page.getByTestId('rail-btn-parameters').click();await selectPreset(page,id,true);await settle(page);}
async function hide(page){if(await page.getByTestId('btn-close-parameter-panel').isVisible())await page.getByTestId('btn-close-parameter-panel').click();await settle(page);}
async function exportSvg(page,ctx,row,tag){
 const prefix=row.id+'--'+tag;await page.getByTestId('btn-export-studio').click();const preview=page.getByTestId('svg-preview-box');await preview.waitFor();
 const pv=prefix+'-preview.png',pvbuf=await preview.screenshot({path:path.join(out,pv)});row.files.push({name:pv,sha256:hash(pvbuf)});
 const download=page.waitForEvent('download');await page.getByTestId('btn-download-svg').click();const f=await download,svgName=prefix+'.svg';await f.saveAs(path.join(out,svgName));const svg=fs.readFileSync(path.join(out,svgName),'utf8');row.files.push({name:svgName,sha256:hash(svg)});assert.doesNotMatch(svg,/NaN|Infinity/);
 const v=await ctx.newPage();try{await v.setContent('<style>html,body{margin:0;padding:0}svg{display:block}</style>'+svg);await v.evaluate(()=>document.fonts.ready);
 const structure=await v.evaluate(()=>{const s=document.querySelector('svg'),b=s.getBoundingClientRect();return {width:b.width,height:b.height,elements:[...s.querySelectorAll('text,path,line,polyline,polygon,circle,rect')].filter(e=>!e.closest('defs')).map(e=>{const q=e.getBBox();return {tag:e.localName,text:e.textContent,attrs:Object.fromEntries([...e.attributes].map(a=>[a.name,a.value])),b:{left:q.x,top:q.y,right:q.x+q.width,bottom:q.y+q.height}};})};});assert.ok(structure.elements.length>0&&structure.width>0&&structure.height>0);
 await v.setViewportSize({width:Math.ceil(structure.width),height:Math.ceil(structure.height)});const name=prefix+'-native.png',buf=await v.screenshot({path:path.join(out,name)});row.files.push({name,sha256:hash(buf)});const issues=[],texts=structure.elements.filter(e=>e.tag==='text');for(const t of texts){if(t.b.left<0||t.b.top<0||t.b.right>structure.width||t.b.bottom>structure.height)issues.push({type:'text-clip',t});if(Number(t.attrs['font-size'])<16)issues.push({type:'small-print-text',t});}for(let i=0;i<texts.length;i++)for(let j=i+1;j<texts.length;j++){
 const a=texts[i],b=texts[j];if(overlap(a.b,b.b))issues.push({type:'native-glyph-pair',a:a.text,b:b.text});
 }row.exports.push({tag,structure,issues});
 }finally{await v.close();await page.getByTestId('btn-close-export-studio').click();}
}
try{
 for(const [key,[model,...ids]] of Object.entries(groups)){if(group&&key!==group)continue;
 for(const id of ids){if(targetId&&id!==targetId)continue;
  const row={model,id,captures:[],files:[],exports:[],errors:[],status:'HOLD'};report.rows.push(row);
  const [width,height]=native?[1440,900]:sizes[mode];const ctx=await browser.newContext({viewport:{width,height},locale:'zh-CN',deviceScaleFactor:mode==='phone'?2:1,acceptDownloads:true,serviceWorkers:'block'});await ctx.addInitScript(probe);const page=await ctx.newPage();page.setDefaultTimeout(15000);
  page.on('pageerror',e=>report.errors.push({id,message:e.message}));page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))report.external.push(r.url());});
  try{await open(page,model,id);
   if(native){
    const keyName={c01:'b1Time',r02:'advancedMechanicsRendered',r03:'relativityQuantumRendered',s02:'deviceRendered'}[key];
    const read=()=>page.getByTestId('simulation-canvas').evaluate((c,k)=>{const raw=c.dataset[k];return raw==null?null:JSON.parse(raw);},keyName);
    const time=s=>typeof s==='number'?s:s?.outerTime??s?.t??s?.demoTime;
    await page.waitForFunction(k=>{const c=document.querySelector('[data-testid=simulation-canvas]');return c?.dataset[k]!=null;},keyName);
    row.initial=await read();assert.equal(time(row.initial),0);
    await exportSvg(page,ctx,row,'initial');assert.deepEqual(await read(),row.initial,'initial export changed model state');
    const staticModel=id==='minkowski-lorentz-twins';
    const play=page.getByTestId('topbar').getByTestId('btn-play-pause');
    if(staticModel){assert.ok(await play.isDisabled(),'analytic static model must not animate');row.lateNotApplicable='analytic static; actual event parameter comparison separately audited';}
    else{
      // Use actual uninterrupted play and pause; representative full events
      // and independent oracles remain in the original physical receipts.
      await play.click();
      const target=key==='c01'?1.8:key==='r03'?2:1;
      await page.waitForFunction(({keyName,target})=>{const raw=document.querySelector('[data-testid=simulation-canvas]')?.dataset[keyName];if(!raw)return false;const s=JSON.parse(raw);return (typeof s==='number'?s:s.outerTime??s.t??s.demoTime)>=target;},{keyName,target},{timeout:35000});
      if(await play.getAttribute('aria-label')==='暂停')await play.click();await settle(page);
      row.late=await read();assert.ok(time(row.late)>=target);await exportSvg(page,ctx,row,'late');assert.deepEqual(await read(),row.late,'late export changed paused state');
      await page.getByTestId('topbar').getByTestId('btn-reset').click();await page.waitForFunction(k=>{const raw=document.querySelector('[data-testid=simulation-canvas]')?.dataset[k];if(!raw)return false;const s=JSON.parse(raw);return (typeof s==='number'?s:s.outerTime??s.t??s.demoTime)===0;},keyName);
      row.reset=await read();assert.deepEqual(row.reset,row.initial);
    }
    row.status=row.exports.some(e=>e.issues.length)?'HOLD_OBSERVED':'CAPTURED_REVIEW_PENDING';
   }
   else{await hide(page);for(const t of ['chalkboard','projector']){await open(page,model,id);await hide(page);await theme(page,t);await snap(page,row,t+'-workbench');if(mode!=='phone'){await page.getByTestId('rail-btn-parameters').click();await settle(page);await snap(page,row,t+'-workbench-panel');await hide(page);}await page.getByTestId('btn-fullscreen-speech').click();await page.getByTestId('fullscreen-controls').waitFor();await snap(page,row,t+'-classroom');if(stockOnly){await page.getByTestId('btn-exit-fullscreen-speech').click();continue;}if(mode==='uhd'&&key==='c01'){
     if(key==='c01'){
       const play=page.getByTestId('fullscreen-controls').getByTestId('btn-play-pause');
       await play.click();
       await page.waitForFunction(target=>Number(document.querySelector('[data-testid=simulation-canvas]')?.dataset.b1Time)>=target,row.id==='crossed-eb-cycloid'?3.2:2.6,{timeout:35000});
       if(await play.getAttribute('aria-label')==='暂停')await play.click();
       await snap(page,row,t+'-classroom-late');
       await page.getByTestId('fullscreen-controls').getByTestId('btn-reset').click();
       await page.waitForFunction(()=>Number(document.querySelector('[data-testid=simulation-canvas]')?.dataset.b1Time)===0);
     }
     await page.getByTestId('btn-exit-fullscreen-speech').click();continue;
   }await page.getByTestId('btn-toggle-story').click();const hud=page.getByTestId('story-hud');const beats=hud.getByRole('button',{name:/第 \d+ 镜：/});const deck=(key==='s02'?deviceStory[id]:null);if(deck){const picker=page.getByTestId('story-deck-select');await picker.selectOption(deck[0]);assert.equal(await picker.inputValue(),deck[0]);}await beats.first().waitFor();const index=deck?deck[1]:ids.indexOf(id),total=deck?5:ids.length;const target=beats.nth(index);if(deck)assert.equal(await target.getAttribute('aria-label'),`第 ${index+1} 镜：${deck[2]}`);await target.click();await page.waitForFunction(progress=>document.querySelector('[data-testid=story-progress]')?.textContent===progress,`${index+1}/${total}`);await snap(page,row,t+'-story');await page.getByTestId('btn-toggle-story').click();await hud.waitFor({state:'hidden'});await page.getByTestId('btn-exit-fullscreen-speech').click();}
   row.status=row.captures.some(x=>x.issues.length)?'HOLD_OBSERVED':'CAPTURED_REVIEW_PENDING';}
  }catch(e){row.errors.push(String(e.stack??e));await snap(page,row,'HOLD').catch(()=>{});}finally{await ctx.close();save();}
 }
 }
 report.status=report.rows.some(r=>r.errors.length||r.captures.some(c=>c.issues.length))||report.errors.length||report.external.length?'HOLD_CAPTURE_FAILURE':'CAPTURED_REVIEW_PENDING';
 assert.equal(report.status,'CAPTURED_REVIEW_PENDING');
}finally{await browser.close();await new Promise(r=>server.close(r));save();}
