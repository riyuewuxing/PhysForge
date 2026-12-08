#!/usr/bin/env node
/**
 * R289-pinned E02 Web app-presentation visibility only.
 * Select exact closed stock, click the real presentation button, measure actual
 * E02 layout/painted labels/title/formula/controls at 1920x1080.
 * Trusted wheel is used only if measured formula scrollers clip content.
 * No browser Fullscreen API, build, Actions, or product edits.
 */
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const MODEL='em-capacitor-millikan',PRESET='closed-switch-const-u';
const PRODUCT_PIN='216ce6917fd2e9e381273381a9e50d468b6e952e';
const VIEW={width:1920,height:1080};
const BLOBS={
 'simulations/em-capacitor-millikan/PHYSICS_SPEC.md':'c7177aaf02b46149e5548b956aaada1ecd41e9f0',
 'simulations/em-capacitor-millikan/engine.ts':'92991b2a04611bb118386790b1765b791fcd8434',
 'simulations/em-capacitor-millikan/plugin.ts':'7629f64ef56b6c82073514a016fdafd58e8e5b7a',
 'simulations/em-capacitor-millikan/presets.ts':'c81b4acb19f6079abab95e881b2b390191ae1575',
 'simulations/em-capacitor-millikan/layout.ts':'e363aebcf51ec0a59659438f36b7a40171c44c59',
 'apps/web/src/App.tsx':'474fb402dd40d8d87cb23c1f59dbfb0173e62480',
 'apps/web/src/components/SimulationStage.tsx':'f1f7df16aabd1a8d5e8d9f0312f275704ad9a815',
 'apps/web/src/components/RightControlPanel.tsx':'efac3d0d7d139e90e03513148dd24e8ec9439a62',
 'apps/web/src/components/KatexFormulaCard.tsx':'542c32a70ceb10300e4606b834beef349c880855',
 'apps/web/src/index.css':'a50d601152c5f906aef2a2725f907eb4f9eb9ac1'
};
const STOCK={switchMode:'closed-const-u',groundMode:'bottom',sourceVoltageU0:200,distanceMm:16,
 refDistanceMm:20,areaRatioS:.85,refAreaRatioS:1,dielectricEr:2.5,refDielectricEr:1,
 probeFracP:.5,oilDropEnabled:false};
const LABELS={
 'top-potential':t=>t.startsWith('上板 φ='),
 'overlap':t=>t.startsWith('正对 '),
 'bottom-potential':t=>t.startsWith('下板 φ='),
 'field-label':t=>t.startsWith('Eᵧ='),
 'gap':t=>t.startsWith('d='),
 'probe':t=>t.startsWith('● P · '),
 'meter-title':t=>t==='静电计 · 指针示意',
 'mode':t=>t==='电源 U 恒定'
};
const ARGS=Object.fromEntries(process.argv.slice(2).filter(x=>x.startsWith('--')).map(x=>{const k=x.slice(2).split('=',1)[0];return[k,x.includes('=')?x.slice(x.indexOf('=')+1):'true'];}));
const OUT=path.resolve(ARGS.out||'artifacts/dot-direct-e02-presentation-1920');fs.mkdirSync(OUT,{recursive:true});
const report={schema:'physforge.dot-direct.e02-presentation-1920.v1',
 mission:'Measure one exact authored E02 closed stock in 1920x1080 app presentation, using the real entry button.',
 scope:['Exact static closed-switch stock at t=0; click actual app presentation entry.','Measure canvas objects/labels, title/formula/controls, viewport containment and collisions.','Check live formula values; trusted wheel only when real overflow requires it.'],
 boundaries:['App presentation only; browser Fullscreen API/projector NOT_RUN.','Web only; disconnected export, hardware and complete E02 acceptance NOT_RUN.','No physics edits, mode/ground gestures, oil-drop motion, UI/product/workflow/ledger changes, build or Actions.'],
 reusedPatterns:[
  {receipt:'RECEIPT_R274_W02_PRESENTATION_CANVAS.md (R272)',status:'method only',detail:'1920x1080 canvas/title/control measurement; not E02 evidence.'},
  {receipt:'RECEIPT_R288_W02_FORMULA_SCROLL_PASS.md (R285)',status:'conditional method only',detail:'Hit-test nested scroller; real trusted wheel only for measured clipping; no W02 replay.'}
 ],
 model:MODEL,preset:PRESET,productPin:PRODUCT_PIN,viewport:VIEW,status:'HOLD',completedAt:null,
 presentation:{mode:'app-level',browserFullscreenApi:'NOT_USED',button:'btn-fullscreen-speech'},
 measurement:{},formula:{},errors:{console:[],page:[],http:[],external:[]},
 provenance:{head:null,expectedSourceBlobs:{},sourceFiles:[],webOrigin:ARGS['web-origin']||'existing public Web dist via visual-audit.mjs',buildSha:process.env.PHYSFORGE_BUILD_SHA||null}
};
function git(a){try{return execFileSync('git',a,{encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim();}catch{return null;}}
function sha(b){return createHash('sha256').update(b).digest('hex');}
function info(f){const b=fs.readFileSync(f);return{path:f,bytes:b.length,sha256:sha(b)};}
function must(x,m,d){if(!x)throw Error(m+(d===undefined?'':': '+JSON.stringify(d)));}
function parse(s,n){must(s,'Missing '+n);try{return JSON.parse(s);}catch(e){throw Error('Invalid '+n+': '+String(e));}}
function close(label,a,b,tol=3e-8){must(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=tol*Math.max(1,Math.abs(a),Math.abs(b)),label,{actual:a,expected:b,tol});}
function oracle(p){
 const eps0=8.8541878128e-12,area=.04*Math.max(.05,p.areaRatioS),d=Math.max(.002,p.distanceMm*.001);
 const c=eps0*Math.max(1,p.dielectricEr)*area/d,u=p.sourceVoltageU0,q=c*u,ey=u===0?0:-u/d;
 const cRef=eps0*Math.max(1,p.refDielectricEr)*Math.max(.05,p.refAreaRatioS)*.04/Math.max(.002,p.refDistanceMm*.001);
 return{capacitancePF:c*1e12,chargeNC:q*1e9,voltageV:u,fieldEy:ey,phiTopV:u,phiBottomV:0,
  phiPV:u*Math.max(0,Math.min(1,p.probeFracP)),storedEnergyUJ:.5*c*u*u*1e6,referenceChargeNC:cRef*p.sourceVoltageU0*1e9};
}
function checkPhysics(s){
 must(s.t===0,'Preset must remain exactly at t=0',{t:s.t});
 // Only published runtime source keys; hidden reference inputs belong to the R289 mode-switch gate.
 for(const k of ['switchMode','groundMode','sourceVoltageU0','distanceMm','areaRatioS','dielectricEr','oilDropEnabled'])must(s[k]===STOCK[k],'Presentation changed stock '+k,{key:k,actual:s[k],expected:STOCK[k]});
 const m=oracle(STOCK);for(const k of ['capacitancePF','chargeNC','voltageV','fieldEy','phiTopV','phiBottomV','phiPV','storedEnergyUJ'])close('E02 readback '+k,s[k],m[k]);return m;
}
const instrument=`(() => {
 const proto=CanvasRenderingContext2D.prototype,original=proto.fillText;
 if(proto.__e02Wrapped)return;
 Object.defineProperty(proto,'__e02Wrapped',{value:true});
 proto.fillText=function(text,x,y,...rest){
  if(this.canvas&&this.canvas.getAttribute('data-testid')==='simulation-canvas'){
   const t=this.getTransform(),m=this.measureText(String(text)),rows=window.__e02CanvasText||(window.__e02CanvasText=[]);
   if(rows.length<5000)rows.push({text:String(text),x,y,font:this.font,width:m.width,transform:{a:t.a,b:t.b,c:t.c,d:t.d,e:t.e,f:t.f}});
  }
  return original.call(this,text,x,y,...rest);
 };
})();`;
function rectIntersects(a,b){return a.left<b.right-1&&a.right>b.left+1&&a.top<b.bottom-1&&a.bottom>b.top+1;}
async function actualPreset(page){
 await page.waitForFunction(()=>document.querySelector('[data-testid="app-shell"]')?.getAttribute('data-model-id')==='em-capacitor-millikan',{timeout:20000});
 if(!(await page.getByTestId('right-control-panel').isVisible().catch(()=>false)))await page.getByTestId('btn-tools-parameter-panel').click();
 const select=page.getByTestId('preset-select');must(await select.count()===1,'Web stock preset selector missing');await select.selectOption(PRESET);
 await page.waitForFunction(()=>{try{const s=JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.getAttribute('data-capacitor-rendered')||'null');
  return s&&s.t===0&&s.switchMode==='closed-const-u'&&s.groundMode==='bottom'&&s.sourceVoltageU0===200&&s.distanceMm===16&&s.areaRatioS===.85&&s.dielectricEr===2.5&&!s.oilDropEnabled;}catch{return false;}},{timeout:15000});
}
async function visibleRect(page,id){
 const e=page.getByTestId(id);must(await e.count()===1&&await e.isVisible(),'Missing/invisible surface '+id);
 return e.evaluate(el=>{const r=el.getBoundingClientRect();return{left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height,
  scrollWidth:el.scrollWidth,clientWidth:el.clientWidth,scrollHeight:el.scrollHeight,clientHeight:el.clientHeight,text:el.innerText};});
}
async function formulaAudit(page){
 const panel=page.getByTestId('fullscreen-formula');must(await panel.count()===1&&await panel.isVisible(),'Formula panel invisible in presentation');
 const btn=page.getByTestId('btn-stage-readouts');must(await btn.count()===1,'Live numeric readout toggle absent');
 if(await btn.getAttribute('aria-expanded')==='false')await btn.click();
 await page.waitForFunction(()=>{const e=document.querySelector('[data-testid="stage-formula-values"]');return e&&e.querySelectorAll('[data-readout-id]').length>=3;},{timeout:12000});
 const read=()=>panel.evaluate(el=>{
  const values=el.querySelector('[data-testid="stage-formula-values"]'),rect=n=>{const r=n.getBoundingClientRect();return{left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height};};
  const rows=Array.from(values?.querySelectorAll('[data-readout-id]')||[]).map(row=>({
   id:row.getAttribute('data-readout-id'),text:Array.from(row.querySelectorAll('.katex-html')).map(n=>n.innerText).join(' '),rect:rect(row),
   visibility:getComputedStyle(row).visibility,display:getComputedStyle(row).display,
   lines:Array.from(row.querySelectorAll('.pf-katex-row')).map(n=>({scrollWidth:n.scrollWidth,clientWidth:n.clientWidth,scrollLeft:n.scrollLeft,rect:rect(n)}))
  }));
  const vr=values?.getBoundingClientRect();
  return{panelRect:rect(el),panelScroll:{top:el.scrollTop,height:el.scrollHeight,client:el.clientHeight,max:el.scrollHeight-el.clientHeight},
   valueRect:vr?{left:vr.left,top:vr.top,right:vr.right,bottom:vr.bottom,width:vr.width,height:vr.height}:null,
   valueScroll:values?{top:values.scrollTop,height:values.scrollHeight,client:values.clientHeight,max:values.scrollHeight-values.clientHeight}:null,rows,panelText:el.innerText};
 });
 let snap=await read();const wheels=[];
 const scrollIfNeeded=async(selector,label)=>{
  const loc=page.locator(selector),before=await loc.evaluate(el=>({top:el.scrollTop,left:el.scrollLeft,maxY:el.scrollHeight-el.clientHeight,maxX:el.scrollWidth-el.clientWidth}));
  if(Math.max(before.maxY,before.maxX)<=1)return{needed:false,label,before,after:before};
  const b=await loc.boundingBox();must(b&&b.width>0&&b.height>0,'Overflowing formula scroller not visible',{label,b,before});
  const x=b.x+b.width/2,y=b.y+b.height/2;
  const hit=await page.evaluate(({x,y,selector})=>{const e=document.querySelector(selector),n=document.elementFromPoint(x,y);return{inside:!!e&&!!n&&(e===n||e.contains(n)),tag:n?.tagName||null,testid:n?.getAttribute('data-testid')||null};},{x,y,selector});
  must(hit.inside,'Wheel location does not hit real formula scroller',{label,x,y,hit});
  await loc.evaluate(el=>{window.__e02WheelEvents=window.__e02WheelEvents||[];el.addEventListener('wheel',e=>window.__e02WheelEvents.push({isTrusted:e.isTrusted,deltaX:e.deltaX,deltaY:e.deltaY}),{passive:true});});
  await page.mouse.move(x,y);await page.mouse.wheel(before.maxX>1?Math.max(120,before.maxX+24):0,before.maxY>1?Math.max(120,before.maxY+24):0);await page.waitForTimeout(120);
  const after=await loc.evaluate(el=>({top:el.scrollTop,left:el.scrollLeft,maxY:el.scrollHeight-el.clientHeight,maxX:el.scrollWidth-el.clientWidth}));
  const events=await page.evaluate(()=>window.__e02WheelEvents||[]);
  must(events.some(e=>e.isTrusted),'No trusted wheel for required scroll',{label,events});
  must(after.top>before.top||after.left>before.left,'Trusted wheel failed to move actual scroller',{label,before,after,events});
  return{needed:true,label,selector,x,y,hit,before,after,event:events.at(-1)};
 };
 if(snap.valueScroll?.max>1)wheels.push(await scrollIfNeeded('[data-testid="stage-formula-values"]','nested numeric values'));
 snap=await read();
 if(snap.panelScroll.max>1)wheels.push(await scrollIfNeeded('[data-testid="fullscreen-formula"]','outer formula card'));
 snap=await read();
 const rows=Object.fromEntries(snap.rows.map(r=>[r.id,r])),expected={'cap-main':['47.038'],'cap-mode':['9.408','200.00'],'cap-field':['12500.0','100.00']};
 for(const id of Object.keys(expected)){
  const r=rows[id];must(r,'Expected E02 value row absent: '+id);must(r.visibility==='visible'&&r.display!=='none'&&r.rect.width>0&&r.rect.height>0,'Value row not visibly rendered',{id,r});
  const text=r.text.replace(/\s+/g,'');for(const v of expected[id])must(text.includes(v),'Visible formula lacks expected stock number',{id,v,text:r.text});
  for(const line of r.lines)must(line.scrollWidth<=line.clientWidth+1,'Formula glyph line horizontally clipped',{id,line});
 }
 const last=rows['cap-field'],inside=(a,b)=>a.left>=b.left-1&&a.right<=b.right+1&&a.top>=b.top-1&&a.bottom<=b.bottom+1;
 must(inside(last.rect,snap.panelRect),'Final numeric readout not revealed inside formula card',{last:last.rect,panel:snap.panelRect});
 if(snap.valueRect&&snap.valueScroll?.max>1)must(inside(last.rect,snap.valueRect),'Final readout not revealed inside nested value viewport',{last:last.rect,value:snap.valueRect});
 must(snap.panelText.includes('平行板电容'),'Formula panel lacks E02 context');
 return{panel:snap,scrollRequired:wheels.some(x=>x.needed),wheel:wheels,expectedVisibleNumbers:expected};
}
async function run(){
 let browser=null,server=null,page=null,fatal=null;
 try{
  report.provenance.head=git(['rev-parse','HEAD']);
  for(const [f,want] of Object.entries(BLOBS)){const got=git(['rev-parse','HEAD:'+f]);report.provenance.expectedSourceBlobs[f]={expected:want,actual:got};if(got!==want)throw Error('Pinned R289 source mismatch; HOLD: '+f);}
  report.provenance.sourceFiles=[...Object.keys(BLOBS),'docs/final-parallel/direct-manipulation-dot/MISSION.md','docs/final-parallel/direct-manipulation-dot/HANDOFF.md'].map(f=>({path:f,blob:git(['rev-parse','HEAD:'+f])}));
  if(!ARGS['web-origin']){server=await startDistServer();ARGS['web-origin']=server.origin;}
  const origin=new URL(ARGS['web-origin']);must(['http:','https:'].includes(origin.protocol),'--web-origin must be HTTP(S)');
  browser=await launchBrowser();const ctx=await browser.newContext({viewport:VIEW,deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});await ctx.addInitScript(instrument);
  await ctx.route('**/*',route=>{let u;try{u=new URL(route.request().url());}catch{report.errors.external.push(route.request().url());return route.abort();}if((u.protocol==='http:'||u.protocol==='https:')&&u.origin!==origin.origin){report.errors.external.push(u.href);return route.abort();}return route.continue();});
  page=await ctx.newPage();page.setDefaultTimeout(15000);
  page.on('console',m=>{if(m.type()==='error')report.errors.console.push(m.text());});page.on('pageerror',e=>report.errors.page.push(e.message));page.on('response',r=>{if(r.status()>=400)report.errors.http.push(r.status()+' '+r.url());});
  const url=new URL('/PhysForge/',origin);url.searchParams.set('model',MODEL);url.searchParams.set('audit','direct-e02-presentation-1920');
  await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:30000});await page.waitForFunction(()=>!!document.querySelector('[data-testid="simulation-canvas"]'),{timeout:20000});
  await actualPreset(page);const canvas=page.getByTestId('simulation-canvas'),before=parse(await canvas.getAttribute('data-capacitor-rendered'),'fresh stock');
  report.measurement.stateBefore=before;report.measurement.physicsBefore=checkPhysics(before);
  const entry=page.getByTestId('btn-fullscreen-speech');must(await entry.count()===1&&await entry.isVisible(),'Real app presentation button missing');
  report.presentation.entryButton={testId:'btn-fullscreen-speech',ariaLabel:await entry.getAttribute('aria-label')};await entry.click();
  await page.waitForFunction(()=>{const a=document.querySelector('[data-testid="fullscreen-title"]'),b=document.querySelector('[data-testid="fullscreen-controls"]'),t=document.querySelector('[data-testid="topbar"]');return !!a&&!!b&&getComputedStyle(a).display!=='none'&&getComputedStyle(b).display!=='none'&&getComputedStyle(t).display==='none';},{timeout:12000});
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));await page.waitForTimeout(250);
  const after=parse(await canvas.getAttribute('data-capacitor-rendered'),'presentation state');
  report.measurement.stateAfter=after;report.measurement.physicsAfter=checkPhysics(after);
  const entryShot=path.join(OUT,'e02-presentation-1920x1080-before-assessment.png');await page.screenshot({path:entryShot,fullPage:false});report.measurement.entryScreenshot=info(entryShot);
  report.measurement.physicsInvariant=JSON.stringify(before)===JSON.stringify(after);must(report.measurement.physicsInvariant,'Presentation altered physical state');
  report.presentation.title=await visibleRect(page,'fullscreen-title');report.presentation.formula=await visibleRect(page,'fullscreen-formula');report.presentation.controls=await visibleRect(page,'fullscreen-controls');
  report.presentation.appShell=await visibleRect(page,'app-shell');report.presentation.stageArea=await visibleRect(page,'presentation-stage-area');
  report.presentation.topbar={display:await page.getByTestId('topbar').evaluate(e=>getComputedStyle(e).display),hidden:!(await page.getByTestId('topbar').isVisible())};
  report.presentation.canvas=await canvas.evaluate(el=>{const r=el.getBoundingClientRect();let view=null;try{view=JSON.parse(el.getAttribute('data-capacitor-view')||'null');}catch{}return{rect:{left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height},intrinsic:{width:el.width,height:el.height},view};});
  const c=report.presentation.canvas,v=c.view;must(v&&Array.isArray(v.boxes)&&v.boxes.length>0,'Actual capacitor layout geometry missing');must(v.width>0&&v.height>0&&c.rect.width>0&&c.rect.height>0,'Canvas geometry degenerate');
  const sx=c.rect.width/v.width,sy=c.rect.height/v.height;
  const boxes=Object.fromEntries(v.boxes.map(b=>[b.id,{left:c.rect.left+b.left*sx,top:c.rect.top+b.top*sy,right:c.rect.left+b.right*sx,bottom:c.rect.top+b.bottom*sy,width:(b.right-b.left)*sx,height:(b.bottom-b.top)*sy,local:b}]));
  report.measurement.canvasCssScale={sx,sy,view:{width:v.width,height:v.height},canvasRect:c.rect};report.measurement.modelBoxes=boxes;
  const required=['top-plate','bottom-plate','top-potential','overlap','bottom-potential','field-label','gap','probe-dot','probe','meter','meter-title','mode'];
  for(const id of required)must(boxes[id],'Required actual E02 box absent: '+id,{available:Object.keys(boxes)});
  const allRects=[['appShell',report.presentation.appShell],['stageArea',report.presentation.stageArea],['title',report.presentation.title],['formula',report.presentation.formula],['controls',report.presentation.controls]];
  for(const [name,r] of allRects)must(r.left>=-1&&r.top>=-1&&r.right<=VIEW.width+1.1&&r.bottom<=VIEW.height+1.1,'Outer/presentation surface exceeds viewport',{name,r});
  const overlay=[{id:'title',...report.presentation.title},{id:'formula',...report.presentation.formula},{id:'controls',...report.presentation.controls}],pairs=[];
  for(let i=0;i<overlay.length;i++)for(let j=i+1;j<overlay.length;j++){const hit=rectIntersects(overlay[i],overlay[j]);pairs.push({a:overlay[i].id,b:overlay[j].id,overlap:hit});must(!hit,'Presentation surfaces overlap',{a:overlay[i],b:overlay[j]});}
  report.measurement.overlayPairs=pairs;const collisions=[];
  for(const id of required){const b=boxes[id];must(b.left>=c.rect.left-1&&b.top>=c.rect.top-1&&b.right<=c.rect.right+1&&b.bottom<=c.rect.bottom+1,'Model content outside canvas',{id,b,canvas:c.rect});
   for(const o of overlay){const hit=rectIntersects(b,o);collisions.push({box:id,overlay:o.id,overlap:hit});must(!hit,'Presentation overlay obscures E02 object/label',{id,b,overlay:o.id,overlayRect:o});}}
  report.measurement.modelOverlayChecks=collisions;
  const ptxt=await page.evaluate(()=>({count:(window.__e02CanvasText||[]).length,rows:(window.__e02CanvasText||[]).slice(-1800)}));report.measurement.paintedTextRunCount=ptxt.count;
  const latest=fn=>ptxt.rows.filter(x=>fn(x.text)).at(-1);
  const painted={
   'top-potential':latest(t=>t.startsWith('上板 φ=')),'overlap':latest(t=>t.startsWith('正对 ')),
   'bottom-potential':latest(t=>t.startsWith('下板 φ=')),'field-label':latest(t=>t.startsWith('Eᵧ=')),
   'gap':latest(t=>t.startsWith('d=')),'probe':latest(t=>t.startsWith('● P · ')),
   'meter-title':latest(t=>t==='静电计 · 指针示意'),'mode':latest(t=>t==='电源 U 恒定'),'meter-value':latest(t=>t==='200 V')
  };
  report.measurement.paintedLabels=painted;
  for(const [id,predicate] of Object.entries(LABELS)){const text=painted[id],b=boxes[id];must(text&&b,'Actual canvas label/bounds missing',{id,painted:!!text,bounds:!!b});
   const px=Number(text.font.match(/([0-9]+(?:\.[0-9]+)?)px/)?.[1]||0);must(px>=13,'Painted label under 13px',{id,font:text.font,pixelSize:px});
   must(text.width<=b.local.right-b.local.left+1,'Canvas label wider than authored layout box',{id,text:text.text,textWidth:text.width,boxWidth:b.local.right-b.local.left});
   must(predicate(text.text),'Painted label mismatch',{id,text:text.text});
   const x=(b.local.left+b.local.right)/2,y=(b.local.top+b.local.bottom)/2;must(Math.abs(text.x-x)<=2&&Math.abs(text.y-y)<=2,'Text anchor differs from layout box',{id,anchor:{x:text.x,y:text.y},center:{x,y}});
  }
  const meter=painted['meter-value'];must(meter&&boxes.meter,'Meter value glyph/instrument bounds missing');
  must(meter.width<=boxes.meter.local.right-boxes.meter.local.left,'Meter value exceeds instrument width');
  const mx=(boxes.meter.local.left+boxes.meter.local.right)/2,my=(boxes.meter.local.top+boxes.meter.local.bottom)/2;
  must(Math.abs(meter.x-mx)<=2&&Math.abs(meter.y-my)<(boxes.meter.local.bottom-boxes.meter.local.top)/2,'Meter value not inside gauge box');
  report.formula=await formulaAudit(page);
  must(JSON.stringify(parse(await canvas.getAttribute('data-capacitor-rendered'),'post formula state'))===JSON.stringify(after),'Formula/wheel changed model physics');
  const screenshot=path.join(OUT,'e02-presentation-1920x1080.png'),img=await page.screenshot({path:screenshot,fullPage:false});
  report.measurement.screenshot={path:screenshot,bytes:img.length,sha256:sha(img)};
  report.status=Object.values(report.errors).every(a=>a.length===0)?'SCOPED_PASS':'HOLD';
 }catch(e){
  fatal=e;report.failure=String(e.stack||e);report.status='HOLD';
  if(page)report.failureDiagnostics={model:await page.getByTestId('simulation-canvas').getAttribute('data-capacitor-rendered').catch(x=>String(x)),
   view:await page.getByTestId('simulation-canvas').getAttribute('data-capacitor-view').catch(x=>String(x)),
   titleCount:await page.getByTestId('fullscreen-title').count().catch(()=>0),formulaCount:await page.getByTestId('fullscreen-formula').count().catch(()=>0)};
 }finally{
  report.completedAt=new Date().toISOString();const rfile=path.join(OUT,'direct-e02-presentation-1920.json');
  fs.writeFileSync(rfile,JSON.stringify(report,null,2));report.receipt={path:rfile,...info(rfile)};console.log(JSON.stringify(report,null,2));
  if(browser)await browser.close();if(server?.server)await new Promise(resolve=>server.server.close(resolve));
 }
 if(fatal)process.exitCode=1;
}
await run();
