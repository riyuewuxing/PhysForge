// MIT. Public runner. Synthetic lessons only, actual browser no external origin.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {startSubpathServer,launchBrowser,basePrefix,isAllowedRequest} from '../../../../astra-final-closure-20261213/delivery/a04/qa/server.mjs';
const {PF_UI_PRODUCT:product,PF_ART_SOURCE:build,GITHUB_SHA:runner,PF_HOST:host,PF_LANE:lane,PF_MM_PHASE:phase}=process.env;
const out='artifacts/'+phase+'-'+host+'-'+lane;
fs.mkdirSync(out,{recursive:true});
const report={product,build,runner,host,phase,lane,rows:[]}, save=()=>fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));
const {server,origin}=await startSubpathServer(),browser=await launchBrowser();
const scope=JSON.parse(fs.readFileSync(new URL('../../../../astra-final-closure-20261213/delivery/a04/qa/scope.json',import.meta.url)));
const pause=async p=>{await p.waitForTimeout(300);await p.evaluate(()=>document.fonts.ready.then(()=>true));};
const sha=b=>createHash('sha256').update(b).digest('hex');
const thermal='thermo-cycles-kinetic-md',grid='em-transformer-grid';
const keys=m=>scope.allowed.filter(q=>q.id.startsWith(m+'/')&&q.profile.startsWith('FULL_')).map(q=>q.id);
const shots=(await import('node:path')).default;
const newtrial=async(key,width,height,touch,fn)=>{
 const [model,preset]=key.split('/');
 const approval=scope.allowed.find(v=>v.id===key);
 assert.ok(approval?.profile.startsWith('FULL_'),key);
 const row={key,width,height,touch,approval:approval.profile,errors:[],outside:[],images:[]};report.rows.push(row);
 const ctx=await browser.newContext({viewport:{width,height},hasTouch:touch,deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
 try {
  const p=await ctx.newPage();p.setDefaultTimeout(9000);
  p.on('pageerror',e=>row.errors.push(e.message));
  await p.route('**/*',r=>{if(isAllowedRequest(r.request().url(),origin))return r.continue();row.outside.push('denied');return r.abort()});
  const visible=name=>p.getByTestId(name).filter({visible:true}).first();
  const use=el=>touch?el.tap():el.click();
  const tap=name=>use(visible(name));
  const tools=async name=>{if(!await visible(name).isVisible())await tap('btn-tools-menu');await tap(name);if(await visible('tools-menu').isVisible())await tap('btn-tools-menu')};
  await p.goto(origin+basePrefix+'?model='+model+'&preset='+preset);
  await p.locator('[data-testid=app-shell][data-model-id="'+model+'"][data-active-preset="'+preset+'"]').waitFor();
  assert.equal(await p.evaluate(()=>[...document.scripts].map(n=>n.src).filter(Boolean).map(u=>new URL(u).pathname).find(x=>x.includes('/assets/index-'))),process.env.PF_SHELL_EXPECTED_ENTRY);
  if(!touch){await tools('btn-theme');await p.waitForFunction(()=>document.documentElement.dataset.theme==='projector');}
  const shot=async(label,keep=true)=>{
   await pause(p);
   const cv=await visible('three-stage-container').isVisible()?visible('three-stage-container').locator('canvas').first():visible('simulation-canvas');
   const data=await cv.evaluate(visibleStage);
   const file=report.rows.length+'-'+width+'-'+label+'.png',bytes=keep?await p.screenshot({path:shots.join(out,file)}):null;
   row.images.push({label,...data,...bytes&&{file,sha256:sha(bytes)}});
   assert.equal(data.broken,0);assert.deepEqual(data.overflow,[0,0]);
   return data;
  };
  await fn({p,row,visible,tap,use,tools,shot,model,preset,width,height,touch});
  assert.deepEqual(row.errors,[]);assert.deepEqual(row.outside,[]);
  row.status='CHECKED';
 }catch(e){row.status='FAILED';row.error=String(e.stack).slice(0,1500);console.error(row.key,row.width,row.error)}
 finally{save();await ctx.close()}
};
const finish=async()=>{save();await browser.close();await new Promise(r=>server.close(r))};
function visibleStage(cv){
 const shell=document.querySelector('[data-testid=app-shell]'),W=innerWidth,H=innerHeight;
 const box=el=>{if(!el||!el.getClientRects().length)return null;const b=el.getBoundingClientRect();return [b.left,b.top,b.width,b.height]};
 const get=id=>document.querySelector('[data-testid="'+id+'"]');
 const raw=box(cv),clip=box(get('stage-canvas-box'));
 const intersection=(a,b)=>{
  const x=Math.max(a[0],b[0]),y=Math.max(a[1],b[1]);
  return [x,y,Math.max(0,Math.min(a[0]+a[2],b[0]+b[2])-x),Math.max(0,Math.min(a[1]+a[3],b[1]+b[3])-y)];
 };
 const area=b=>b[2]*b[3],whole=W*H;
 const inner=get('stage-canvas-box'),boundary=[clip[0]+inner.clientLeft,clip[1]+inner.clientTop,inner.clientWidth,inner.clientHeight];
 let stage=intersection(intersection(raw,boundary),[0,0,W,H]);
 const fixed=['topbar','topbar-transport','left-catalog-rail','right-control-panel','stage-tool-dock','b2-component-toolbar',
   'floating-scope-dock','btn-expand-oscilloscope','fullscreen-formula','fullscreen-controls','fullscreen-title','e10-legend-stack','three-axis-widget','three-vector-legend','e10-focus-legend'];
 const candidates=fixed.map(k=>[k,box(get(k))]);
 for(const el of document.querySelectorAll('[data-scalar-group]>button,[data-scalar-group]>div,[data-testid=three-stage-container] .pf-floating-glass'))candidates.push([el.dataset.testid||el.id||el.parentElement.dataset.scalarGroup||'plate',box(el)]);
 const controls=candidates.filter(q=>q[1]&&area(q[1])>0);
 const plates=controls.map(([k,b])=>[k,intersection(b,stage)]).filter(q=>area(q[1])>0);
 const mergeArea=arr=>{
  const xs=[...new Set(arr.flatMap(([k,b])=>[b[0],b[0]+b[2]]))].sort((a,b)=>a-b);
  let sum=0;
  for(let i=1;i<xs.length;i++){
   const left=xs[i-1],right=xs[i];
   const ys=arr.filter(([k,b])=>b[0]<right&&b[0]+b[2]>left).map(([k,b])=>[b[1],b[1]+b[3]]).sort((a,b)=>a[0]-b[0]);
   let end=-Infinity;
   for(const [t,b] of ys){sum+=Math.max(0,b-Math.max(end,t))*(right-left);end=Math.max(end,b);}
  }
  return sum;
 };
 const covered=mergeArea(plates);
 return {raw,boundary,stage,controls,plates,covered,gross:area(raw)/whole,clipped:area(stage)/whole,net:(area(stage)-covered)/whole,
  controlsOnly:(area(stage)-mergeArea(plates.filter(([k])=>!k.startsWith('direct-scalar-'))))/whole,
  inkHash:cv.toDataURL('image/png').slice(-180),buffer:[cv.width,cv.height],preset:shell.dataset.activePreset,theme:document.documentElement.dataset.theme,fullscreen:!!document.fullscreenElement,
  values:[...document.querySelectorAll('[data-testid=right-control-panel] :is(input,select)')].map(e=>[e.dataset.testid||e.id,e.type,e.value,e.checked??null]),
  overflow:[document.documentElement.scrollWidth-W,document.documentElement.scrollHeight-H],broken:document.querySelectorAll('.katex-error').length};
}
const ctrl=(f,id)=>f.controls.find(([k])=>k===id)?.[1];
// Design lab. V0 = unchanged product, V1 and V2 are detached CSS
// experiments, never an acceptance instrument; record actual controls as
// well as net viewport. No inspector/scope collapse or hidden controls.
const variants=['',"/* A06: use the real top row's 44-unit transport as the height budget.\n   Keep all R19 widths, text, usable touch targets and open instruments.\n   Free only the surrounding gaps; clean stage and phone are unchanged. */\n@media (min-width:1000px) and (min-height:500px) and (orientation:landscape) {\n  #root [data-testid=\"app-shell\"][data-app-mode=\"studio\"] {\n    --pf-shell-header: max(48px, calc(48 * var(--pf-ref-unit)));\n  }\n  #root [data-testid=\"app-shell\"][data-app-mode=\"studio\"] [data-testid=\"topbar\"] > div:first-child { padding-top:0; }\n  #root [data-testid=\"app-shell\"][data-app-mode=\"studio\"] [data-testid=\"topbar-transport\"] { top:50%; margin-top:calc(-22 * var(--pf-ref-unit)); }\n  #root [data-testid=\"app-shell\"][data-app-mode=\"studio\"] [data-testid=\"topbar-actions\"] { margin-top:0; }\n  #root [data-testid=\"app-shell\"][data-app-mode=\"studio\"] [data-testid=\"stage-canvas-box\"] {\n    border-width:0; border-radius:0;\n  }\n}\n@media (min-width:1000px) and (max-width:1100px) and (min-height:500px) and (orientation:landscape) {\n  #root [data-testid=\"app-shell\"][data-model-id=\"thermo-cycles-kinetic-md\"][data-app-mode=\"studio\"] > main > [data-testid=\"right-control-panel\"] {\n    margin:4px 0; border-start-end-radius:0; border-end-end-radius:0;\n  }\n}\n","/* A06: use the real top row's 44-unit transport as the height budget.\n   Keep all R19 widths, text, usable touch targets and open instruments.\n   Free only the surrounding gaps; clean stage and phone are unchanged. */\n@media (min-width:1000px) and (min-height:500px) and (orientation:landscape) {\n  #root [data-testid=\"app-shell\"][data-app-mode=\"studio\"] {\n    --pf-shell-header: max(48px, calc(48 * var(--pf-ref-unit)));\n  }\n  #root [data-testid=\"app-shell\"][data-app-mode=\"studio\"] [data-testid=\"topbar\"] > div:first-child { padding-top:0; }\n  #root [data-testid=\"app-shell\"][data-app-mode=\"studio\"] [data-testid=\"topbar-transport\"] { top:50%; margin-top:calc(-22 * var(--pf-ref-unit)); }\n  #root [data-testid=\"app-shell\"][data-app-mode=\"studio\"] [data-testid=\"topbar-actions\"] { margin-top:0; }\n  #root [data-testid=\"app-shell\"][data-app-mode=\"studio\"] [data-testid=\"stage-canvas-box\"] {\n    border-width:0; border-radius:0;\n  }\n}\n@media (min-width:1000px) and (max-width:1100px) and (min-height:500px) and (orientation:landscape) {\n  #root [data-testid=\"app-shell\"][data-model-id=\"thermo-cycles-kinetic-md\"][data-app-mode=\"studio\"] > main > [data-testid=\"right-control-panel\"] {\n    margin:4px 0; border-start-end-radius:0; border-end-end-radius:0;\n  }\n}\n/* Layout lab only. Same visible tools, in redistributed columns. */\n@media (min-width:1000px) and (min-height:500px) and (orientation:landscape) {\n  #root [data-testid=\"app-shell\"][data-app-mode=\"studio\"] > main > [data-testid=\"right-control-panel\"] {\n    position:relative; inset:auto; flex-shrink:0; align-self: flex-start; margin:4px 0; max-height:calc(100% - 8px);\n  }\n  #root [data-testid=\"app-shell\"][data-app-mode=\"studio\"] [data-testid=\"right-control-panel\"] .pf-parameter-scroll {\n    padding-inline: max(10px,calc(10 * var(--pf-ref-unit)));\n    gap:calc(6 * var(--pf-ref-unit));\n  }\n  #root [data-testid=\"app-shell\"][data-app-mode=\"studio\"] [data-testid=\"e10-legend-stack\"] {\n    max-width:calc(100% - 24px);\n  }\n}\n"];
const read=()=>{
 const ids=['left-catalog-rail','right-control-panel','topbar','topbar-transport','stage-tool-dock','floating-scope-dock','three-axis-widget','e10-legend-stack','topbar-actions'];
 const get=k=>document.querySelector('[data-testid="'+k+'"]');
 const rect=el=>{if(!el?.getClientRects().length)return null;const {x,y,width,height}=el.getBoundingClientRect();return [x,y,width,height]};
 const panels=Object.fromEntries(ids.map(k=>[k,rect(get(k))]));
 const buttons=el=>[...(el?.querySelectorAll('button,input,select,summary')||[])].filter(e=>e.getClientRects().length&&e.checkVisibility()).map(e=>{
  let r=rect(e);
  const x=r[0]+r[2]/2,y=r[1]+r[3]/2;
  return [e.getAttribute('data-testid')||e.getAttribute('aria-label')||e.tagName,r,e.contains(document.elementFromPoint(x,y)),e.matches(':disabled')];
 });
 const groups=Object.fromEntries(['topbar-actions','topbar-transport','left-catalog-rail','right-control-panel'].map(k=>[k,buttons(get(k))]));
 const area=a=>a?a[2]*a[3]:0;
 const visibleButtons=k=>groups[k].filter(([name,r,hit])=>hit).reduce((s,b)=>s+area(b[1]),0);
 const title=rect(get('topbar')?.firstElementChild);
 const direct=[...document.querySelectorAll('[data-scalar-group]>button')].filter(e=>e.getClientRects().length&&e.checkVisibility()).map(e=>{const r=rect(e);return [r,e.contains(document.elementFromPoint(r[0]+r[2]/2,r[1]+r[3]/2))]});
 // A conditional packing bound, *not* a general impossibility theorem.
 // Count only tangible, non-overlapping plates; no spare gutters, header
 // strip, separators, extra whitespace around plates, or hidden buttons.
 const components={title:area(title),railButtons:visibleButtons('left-catalog-rail'),actions:visibleButtons('topbar-actions'),transport:area(panels['topbar-transport']),inspector:area(panels['right-control-panel']),scope:area(panels['floating-scope-dock']),tools:area(panels['stage-tool-dock']),axes:area(panels['three-axis-widget']),legend:area(panels['e10-legend-stack']),direct:direct.reduce((s,[r,hit])=>s+(hit?area(r):0),0)};
 const withoutInspector=Object.values(components).reduce((a,b)=>a+b,0)-components.inspector;
 const floor=withoutInspector+components.inspector;
 const cap=1-floor/(innerWidth*innerHeight);
 return {groups,title,panels,components,cap,withoutInspector,direct,realInspectorVisible:visibleButtons('right-control-panel'),dpr:devicePixelRatio};
};
const perform=async({p,row,shot})=>{
 row.layouts=[];
 for(const [i,v] of variants.entries()){
  const style=v?await p.addStyleTag({content:v}):null;
  const data=await shot('V'+i,true);
  const details=await p.evaluate(read);
  row.layouts.push({net:data.net,...details});
  if(style)await style.evaluate(e=>e.remove());
 }
};
try{
 report.browser=browser.version();
 for(const k of [thermal+'/carnot-ideal-cycle',thermal+'/md-400-pollen',grid+'/multi-tap-dual-secondary','em-induction-double-rod/single-rod-battery-drive','builder-optics-ray/tir-water-air','builder-circuit-mna/divider-lamp-measurement','em-3d-magnetic-fields/finite-solenoid-3d'])await newtrial(k,1024,571,true,perform);
}finally{await finish()}
for(const r of report.rows)console.log('PF_LAYOUT',JSON.stringify([r.key,r.status,r.layouts?.map(q=>({net:q.net,cap:q.cap,parts:q.components,direct:q.direct.map(d=>d[1]),clear:q.realInspectorVisible}))]));
assert.ok(report.rows.every(r=>r.status==='CHECKED'));
